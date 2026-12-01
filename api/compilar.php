<?php
/**
 * Compilador Multi-Lenguaje: ejecución pública (sin sesión) de Python, C, C++, Java y PHP.
 * JavaScript no pasa por aquí: corre en el navegador (scripts/compilador.js).
 *
 *   POST api/compilar.php   JSON { lenguaje, codigo, stdin }
 *
 * Es código anónimo ejecutándose en el servidor, así que en local SOLO corre dentro de bubblewrap:
 * sin red, sin ver el disco del sitio ni la base de datos, y con límites de tiempo, memoria,
 * procesos y salida. Si ese aislamiento no funciona, nunca se ejecuta sin él: se usa Piston.
 */
const MAX_CODIGO = 65536;
const MAX_STDIN = 16384;
const MAX_SALIDA = 65536;               // por cada flujo (stdout y stderr)
const SEG_COMPILAR = 10;
const SEG_EJECUTAR = 4;
const MEMORIA_TOTAL_KB = 524288;        // suma de todos los procesos de una ejecución
const SIMULTANEAS = 3;
const PETICIONES_POR_MINUTO = 30;       // por dirección IP

/** Antes de aislar se cierran los descriptores que Apache hereda al proceso (logs, sockets…). */
const CERRAR_DESCRIPTORES = 'for f in /proc/$$/fd/*; do n=${f##*/}; [ "$n" -gt 2 ] && eval "exec $n>&-"; done; exec "$@"';

/** El código HTTP de la respuesta viaja como código de la excepción. */
class Rechazo extends RuntimeException
{
}

/* ------------------------------------------------------------- Lenguajes */

/** Java exige que el archivo se llame como la clase pública. Devuelve [archivo, clase a ejecutar]. */
function clase_java(string $codigo): array
{
    // Sin comentarios ni cadenas, para no confundir un "class" escrito dentro de un texto.
    $limpio = preg_replace('~//[^\n]*|/\*.*?\*/|"(?:\\\\.|[^"\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\n])*\'~s', ' ', $codigo) ?? $codigo;
    $tipos = '(?:class|record|enum|interface)\s+([A-Za-z_]\w{0,63})';
    $nombre = 'Main';
    if (preg_match("~\\bpublic\\s+(?:(?:final|abstract|strictfp)\\s+)*$tipos~", $limpio, $m)) {
        $nombre = $m[1];
    } elseif (preg_match('~\bvoid\s+main\s*\(~', $limpio, $main, PREG_OFFSET_CAPTURE)
        && preg_match_all("~\\b$tipos~", substr($limpio, 0, $main[0][1]), $m)) {
        $nombre = end($m[1]);
    }
    $paquete = preg_match('~^\s*package\s+([\w.]+)\s*;~m', $limpio, $p) ? $p[1] . '.' : '';
    return ["$nombre.java", $paquete . $nombre];
}

/**
 * 'requiere' decide si el lenguaje está instalado. 'memoria' es el límite de espacio de direcciones
 * en MB (null en Java: la JVM reserva mucho más del que usa y se limita con -Xmx).
 */
function definicion(string $lenguaje, string $codigo): ?array
{
    switch ($lenguaje) {
        case 'python':
            return ['nombre' => 'Python 3', 'piston' => 'python', 'archivo' => 'main.py',
                'requiere' => '/usr/bin/python3', 'compilar' => null,
                'ejecutar' => ['/usr/bin/python3', '-I', '-B', 'main.py'], 'memoria' => 384];
        case 'c':
            return ['nombre' => 'C', 'piston' => 'c', 'archivo' => 'main.c',
                'requiere' => '/usr/bin/gcc',
                'compilar' => ['/usr/bin/gcc', '-std=c17', '-Wall', '-o', 'programa', 'main.c', '-lm'],
                'ejecutar' => ['./programa'], 'memoria' => 256, 'memoria_compilar' => 1024];
        case 'cpp':
            return ['nombre' => 'C++', 'piston' => 'c++', 'archivo' => 'main.cpp',
                'requiere' => '/usr/bin/g++',
                'compilar' => ['/usr/bin/g++', '-std=c++17', '-Wall', '-o', 'programa', 'main.cpp'],
                'ejecutar' => ['./programa'], 'memoria' => 256, 'memoria_compilar' => 1024];
        case 'java':
            [$archivo, $clase] = clase_java($codigo);
            // javac y java deben salir del mismo JDK: los enlaces del sistema pueden apuntar a versiones distintas.
            $javac = (string) @realpath('/usr/bin/javac');
            $java = dirname($javac) . '/java';
            return ['nombre' => 'Java', 'piston' => 'java', 'archivo' => $archivo,
                'requiere' => str_starts_with($javac, '/usr/') && is_executable($java) ? $javac : '',
                'compilar' => [$javac, '-J-Xmx256m', '-J-XX:+UseSerialGC', '-J-XX:TieredStopAtLevel=1',
                    '-J-XX:-UsePerfData', '-proc:none', '-encoding', 'UTF-8', '-d', '.', $archivo],
                'ejecutar' => [$java, '-Xmx128m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-XX:-UsePerfData',
                    '-XX:ActiveProcessorCount=2', '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8',
                    '-Dstderr.encoding=UTF-8', '-cp', '.', $clase],
                'memoria' => null, 'memoria_compilar' => null];
        case 'php':
            return ['nombre' => 'PHP', 'piston' => 'php', 'archivo' => 'main.php',
                'requiere' => '/usr/bin/php', 'compilar' => null,
                'ejecutar' => ['/usr/bin/php', '-d', 'opcache.enable_cli=0', '-d', 'display_errors=stderr', '-d', 'log_errors=0',
                    '-d', 'html_errors=0', 'main.php'], 'memoria' => 384];
    }
    return null;
}

/* ------------------------------------------------------ Ejecución aislada */

/** Envuelve un comando: solo ve /usr (lectura), su carpeta en /box y un /tmp propio en memoria. */
function aislar(string $carpeta, bool $escribible, array $comando, int $segundos, ?int $memoriaMb): array
{
    $limites = ['/usr/bin/prlimit', '--nproc=' . ($memoriaMb === null ? 96 : 24), '--nofile=128', '--core=0',
        '--fsize=16777216', '--cpu=' . ($segundos * 2)];
    if ($memoriaMb !== null) {
        $limites[] = '--as=' . ($memoriaMb * 1048576);
    }
    return array_merge(
        ['/usr/bin/bash', '-c', CERRAR_DESCRIPTORES, 'aislar',
            '/usr/bin/bwrap', '--unshare-all', '--unshare-user', '--disable-userns', '--die-with-parent',
            '--new-session', '--clearenv',
            '--ro-bind', '/usr', '/usr',
            '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
            '--ro-bind-try', '/etc/alternatives', '/etc/alternatives',
            '--ro-bind-try', '/etc/ld.so.cache', '/etc/ld.so.cache',
            '--ro-bind-try', '/etc/php.ini', '/etc/php.ini',
            '--ro-bind-try', '/etc/php.d', '/etc/php.d',
            '--ro-bind-try', '/etc/abrt', '/etc/abrt',          // Fedora: sin él Python añade ruido a cada error
            '--proc', '/proc', '--dev', '/dev',
            '--size', '33554432', '--tmpfs', '/tmp',
            $escribible ? '--bind' : '--ro-bind', $carpeta, '/box',
            '--remount-ro', '/dev', '--remount-ro', '/',
            '--chdir', '/box',
            '--setenv', 'PATH', '/usr/bin', '--setenv', 'HOME', '/tmp', '--setenv', 'LANG', 'C.UTF-8'],
        $limites,
        // Respaldo por si PHP muriera antes de cortar el proceso.
        ['/usr/bin/timeout', '--signal=KILL', (string) ($segundos + 2)],
        $comando
    );
}

/** Memoria residente (KB) de un proceso y todos sus descendientes. */
function memoria_kb(int $pid): int
{
    $total = 0;
    $pendientes = [$pid];
    while ($pendientes) {
        $p = array_pop($pendientes);
        if (preg_match('/^VmRSS:\s+(\d+)/m', (string) @file_get_contents("/proc/$p/status"), $m)) {
            $total += (int) $m[1];
        }
        foreach (glob("/proc/$p/task/*/children") ?: [] as $lista) {
            foreach (preg_split('/\s+/', (string) @file_get_contents($lista), -1, PREG_SPLIT_NO_EMPTY) as $hijo) {
                $pendientes[] = (int) $hijo;
            }
        }
    }
    return $total;
}

/** Lanza el proceso (sin shell), le entrega stdin y recoge la salida vigilando tiempo, tamaño y memoria. */
function correr(array $comando, string $entrada, int $segundos): array
{
    // Entorno limpio: el LD_LIBRARY_PATH de XAMPP rompe los programas del sistema.
    $proceso = proc_open($comando, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
        $tubos, '/', ['PATH' => '/usr/bin']);
    if (!is_resource($proceso)) {
        throw new Rechazo('El servidor no pudo iniciar el proceso.', 500);
    }
    foreach ($tubos as $tubo) {
        stream_set_blocking($tubo, false);
    }

    $inicio = hrtime(true);
    $transcurrido = fn() => (hrtime(true) - $inicio) / 1e9;
    $salida = [1 => '', 2 => ''];
    $abiertos = [1 => $tubos[1], 2 => $tubos[2]];
    $porEscribir = $tubos[0];
    $codigo = null;
    $expirado = $sinMemoria = false;

    while (true) {
        if ($porEscribir) {
            $escrito = $entrada === '' ? 0 : @fwrite($porEscribir, $entrada);
            $entrada = $escrito === false ? '' : substr($entrada, $escrito);   // false: el programa no lee
            if ($entrada === '') {
                fclose($porEscribir);
                $porEscribir = null;
            }
        }
        if ($abiertos) {
            $leer = array_values($abiertos);
            $escribir = $otros = null;
            stream_select($leer, $escribir, $otros, 0, 40000);
            foreach ($abiertos as $i => $tubo) {
                $trozo = (string) fread($tubo, 16384);
                $salida[$i] .= $trozo;
                if ($trozo === '' && feof($tubo)) {
                    unset($abiertos[$i]);
                }
            }
        } else {
            usleep(5000);
        }

        $estado = proc_get_status($proceso);
        if (!$estado['running']) {
            $codigo = $estado['signaled'] ? 128 + $estado['termsig'] : $estado['exitcode'];
            foreach ($abiertos as $i => $tubo) {
                $salida[$i] .= (string) stream_get_contents($tubo, MAX_SALIDA);
            }
            break;
        }
        $expirado = $transcurrido() >= $segundos;
        $sinMemoria = !$expirado && memoria_kb($estado['pid']) > MEMORIA_TOTAL_KB;
        if ($expirado || $sinMemoria || max(strlen($salida[1]), strlen($salida[2])) > MAX_SALIDA) {
            proc_terminate($proceso, 9);
            $codigo = $expirado ? 124 : 137;
            break;
        }
    }

    $tiempo = (int) round($transcurrido() * 1000);
    foreach ($tubos as $tubo) {
        if (is_resource($tubo)) {
            fclose($tubo);
        }
    }
    proc_close($proceso);
    // Aviso interno del respaldo `timeout` cuando el programa muere (p. ej. violación de segmento).
    $salida[2] = str_replace("timeout: the monitored command dumped core\n", '', $salida[2]);

    $truncado = max(strlen($salida[1]), strlen($salida[2])) > MAX_SALIDA;
    return [
        'stdout' => substr($salida[1], 0, MAX_SALIDA),
        'stderr' => substr($salida[2], 0, MAX_SALIDA),
        'codigo' => $codigo,
        'tiempo_ms' => $tiempo,
        'expirado' => $expirado,
        'sin_memoria' => $sinMemoria,
        'truncado' => $truncado,
    ];
}

/** Borra la carpeta temporal sin seguir enlaces simbólicos. */
function borrar(string $ruta): void
{
    if (is_dir($ruta) && !is_link($ruta)) {
        foreach (array_diff(scandir($ruta) ?: [], ['.', '..']) as $nombre) {
            borrar("$ruta/$nombre");
        }
        @rmdir($ruta);
    } elseif (file_exists($ruta) || is_link($ruta)) {
        @unlink($ruta);
    }
}

/** null = en este servidor no se puede ejecutar de forma aislada este lenguaje. */
function ejecutar_local(array $def, string $codigo, string $stdin): ?array
{
    $necesarios = [$def['requiere'], '/usr/bin/bwrap', '/usr/bin/prlimit', '/usr/bin/timeout', '/usr/bin/bash'];
    if (PHP_OS_FAMILY !== 'Linux' || !function_exists('proc_open')
        || array_filter($necesarios, fn($ruta) => $ruta === '' || !@is_executable($ruta))) {
        return null;
    }
    $carpeta = sys_get_temp_dir() . '/pfcomp-' . bin2hex(random_bytes(8));
    if (!mkdir($carpeta, 0700)) {
        throw new Rechazo('El servidor no pudo crear el directorio temporal.', 500);
    }
    register_shutdown_function('borrar', $carpeta);
    try {
        // Algunos sistemas (Ubuntu con AppArmor, contenedores) impiden crear el aislamiento.
        $prueba = correr(aislar($carpeta, false, ['/usr/bin/true'], 3, null), '', 3);
        if ($prueba['codigo'] !== 0) {
            error_log('compilador: bubblewrap no funciona: ' . trim($prueba['stderr']));
            return null;
        }
        if (file_put_contents("$carpeta/{$def['archivo']}", $codigo) === false) {
            throw new Rechazo('El servidor no pudo guardar el código.', 500);
        }

        $avisos = '';
        if ($def['compilar']) {
            $c = correr(aislar($carpeta, true, $def['compilar'], SEG_COMPILAR, $def['memoria_compilar']), '', SEG_COMPILAR);
            $avisos = trim($c['stderr'] . "\n" . $c['stdout']);
            if ($c['codigo'] !== 0) {
                return ['motor' => 'local', 'fase' => 'compilacion', 'compilacion' => '',
                    'stdout' => '', 'stderr' => $avisos] + $c;
            }
        }
        // Al ejecutar, la carpeta queda en solo lectura.
        $r = correr(aislar($carpeta, false, $def['ejecutar'], SEG_EJECUTAR, $def['memoria']), $stdin, SEG_EJECUTAR);
        return ['motor' => 'local', 'fase' => 'ejecucion', 'compilacion' => $avisos, 'limite_s' => SEG_EJECUTAR] + $r;
    } finally {
        borrar($carpeta);
    }
}

/* ------------------------------------------------------- Respaldo Piston */

function config_piston(): array
{
    $archivo = __DIR__ . '/../config_compilador.php';
    if (is_file($archivo)) {
        // El archivo puede imprimir algo por error: no debe ensuciar el JSON.
        ob_start();
        require_once $archivo;
        ob_end_clean();
    }
    return [
        'url' => defined('PISTON_URL') ? (string) PISTON_URL : 'https://emkc.org/api/v2/piston/execute',
        'token' => defined('PISTON_TOKEN') ? trim((string) PISTON_TOKEN) : '',
    ];
}

function ejecutar_piston(array $def, string $codigo, string $stdin): array
{
    $config = config_piston();
    $sinLocal = "{$def['nombre']} no se puede ejecutar de forma aislada en este servidor";
    if ($config['url'] === '' || !function_exists('curl_init')) {
        throw new Rechazo("$sinLocal y el respaldo Piston está desactivado.", 503);
    }
    $cabeceras = ['Content-Type: application/json', 'Expect:'];
    if ($config['token'] !== '') {
        $cabeceras[] = 'Authorization: ' . $config['token'];
    }
    $curl = curl_init($config['url']);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $cabeceras,
        CURLOPT_POSTFIELDS => json_encode([
            'language' => $def['piston'],
            'version' => '*',
            'files' => [['name' => $def['archivo'], 'content' => $codigo]],
            'stdin' => $stdin,
            'compile_timeout' => SEG_COMPILAR * 1000,
            'run_timeout' => 3000,                  // máximo que admite una instancia por defecto
        ], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE),
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 20,
    ]);
    $inicio = hrtime(true);
    $cuerpo = curl_exec($curl);
    $estado = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $ida = (int) round((hrtime(true) - $inicio) / 1e6);
    curl_close($curl);

    if ($cuerpo === false) {
        throw new Rechazo("$sinLocal y no hubo conexión con el respaldo Piston.", 502);
    }
    if ($estado === 401 || $estado === 403) {
        throw new Rechazo("$sinLocal y el respaldo Piston rechazó la petición (HTTP $estado). Su API pública solo "
            . 'admite clientes autorizados desde el 15/02/2026: configura una instancia propia o un token en config_compilador.php.', 503);
    }
    $datos = json_decode($cuerpo, true);
    if ($estado !== 200 || !is_array($datos['run'] ?? null)) {
        error_log("compilador: Piston HTTP $estado: " . substr($cuerpo, 0, 300));
        throw new Rechazo("$sinLocal y el respaldo Piston respondió con un error (HTTP $estado).", 502);
    }

    $compilado = $datos['compile'] ?? null;
    $fallo = $compilado && (($compilado['code'] ?? 0) !== 0 || !empty($compilado['signal']));
    $paso = $fallo ? $compilado : $datos['run'];
    $matado = ($paso['signal'] ?? null) === 'SIGKILL';
    return [
        'motor' => 'piston',
        'fase' => $fallo ? 'compilacion' : 'ejecucion',
        'compilacion' => $fallo ? '' : trim((string) ($compilado['stderr'] ?? '')),
        'stdout' => substr((string) ($paso['stdout'] ?? ''), 0, MAX_SALIDA),
        'stderr' => substr((string) ($paso['stderr'] ?? ''), 0, MAX_SALIDA),
        'codigo' => $paso['code'] ?? ($matado ? 137 : 1),
        'tiempo_ms' => (int) ($paso['wall_time'] ?? $ida),      // sin wall_time se informa el viaje completo
        'expirado' => $matado,
        'limite_s' => 3,
        'sin_memoria' => false,
        'truncado' => strlen((string) ($paso['stdout'] ?? '')) > MAX_SALIDA,
    ];
}

/* ---------------------------------------------------------------- Abusos */

function carpeta_control(): string
{
    $carpeta = sys_get_temp_dir() . '/pfcomp-control';
    if (!is_dir($carpeta)) {
        @mkdir($carpeta, 0700);
    }
    return $carpeta;
}

function limitar_frecuencia(string $ip): void
{
    $archivo = fopen(carpeta_control() . '/frecuencia.json', 'c+');
    if (!$archivo || !flock($archivo, LOCK_EX)) {
        throw new Rechazo('El servidor no pudo registrar la petición.', 500);
    }
    $ahora = time();
    $registro = [];
    foreach (json_decode((string) stream_get_contents($archivo), true) ?: [] as $clave => $momentos) {
        $recientes = array_values(array_filter($momentos, fn($t) => $t > $ahora - 60));
        if ($recientes) {
            $registro[$clave] = $recientes;
        }
    }
    $clave = hash('sha256', $ip);
    $permitido = count($registro[$clave] ?? []) < PETICIONES_POR_MINUTO;
    if ($permitido) {
        $registro[$clave][] = $ahora;
    }
    rewind($archivo);
    ftruncate($archivo, 0);
    fwrite($archivo, json_encode($registro));
    fclose($archivo);
    if (!$permitido) {
        header('Retry-After: 60');
        throw new Rechazo('Demasiadas ejecuciones seguidas. Espera un minuto.', 429);
    }
}

/** Reserva uno de los turnos de ejecución; se libera al terminar la petición. */
function tomar_turno()
{
    $limite = microtime(true) + 6;
    do {
        for ($i = 0; $i < SIMULTANEAS; $i++) {
            $turno = fopen(carpeta_control() . "/turno$i", 'c');
            if ($turno && flock($turno, LOCK_EX | LOCK_NB)) {
                return $turno;
            }
        }
        usleep(150000);
    } while (microtime(true) < $limite);
    throw new Rechazo('El compilador está ocupado. Intenta de nuevo en unos segundos.', 503);
}

/* --------------------------------------------------------------- Petición */

function atender(): array
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Allow: POST');
        throw new Rechazo('Usa POST.', 405);
    }
    // Exigir JSON y mismo origen impide que otro sitio lance ejecuciones desde el navegador del visitante.
    if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
        throw new Rechazo('Se esperaba JSON.', 415);
    }
    $origen = $_SERVER['HTTP_ORIGIN'] ?? '';
    $partes = parse_url($origen) ?: [];
    $anfitrion = ($partes['host'] ?? '') . (isset($partes['port']) ? ':' . $partes['port'] : '');
    if ($origen !== '' && strcasecmp($anfitrion, $_SERVER['HTTP_HOST'] ?? '') !== 0) {
        throw new Rechazo('Origen no permitido.', 403);
    }

    $cuerpo = (string) file_get_contents('php://input', false, null, 0, 600001);
    $datos = strlen($cuerpo) > 600000 ? null : json_decode($cuerpo, true);
    $lenguaje = $datos['lenguaje'] ?? null;
    $codigo = $datos['codigo'] ?? null;
    $stdin = $datos['stdin'] ?? '';
    if (!is_string($lenguaje) || !is_string($codigo) || !is_string($stdin)) {
        throw new Rechazo('Petición incompleta o demasiado grande.', 400);
    }
    if (trim($codigo) === '') {
        throw new Rechazo('Escribe algo de código antes de ejecutar.', 400);
    }
    if (strlen($codigo) > MAX_CODIGO || strlen($stdin) > MAX_STDIN) {
        throw new Rechazo('El código admite hasta 64 KB y la entrada hasta 16 KB.', 413);
    }
    $def = definicion($lenguaje, $codigo);
    if (!$def) {
        throw new Rechazo('Lenguaje no admitido.', 400);
    }

    limitar_frecuencia($_SERVER['REMOTE_ADDR'] ?? '');
    $turno = tomar_turno();
    try {
        return ejecutar_local($def, $codigo, $stdin) ?? ejecutar_piston($def, $codigo, $stdin);
    } finally {
        fclose($turno);
    }
}

ini_set('display_errors', '0');
ignore_user_abort(true);                // aunque el visitante se vaya, hay que limpiar
set_time_limit(60);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

try {
    $respuesta = ['ok' => true] + atender();
} catch (Rechazo $e) {
    http_response_code($e->getCode());
    $respuesta = ['ok' => false, 'error' => $e->getMessage()];
} catch (Throwable $e) {
    error_log('compilador: ' . $e);
    http_response_code(500);
    $respuesta = ['ok' => false, 'error' => 'Error interno del compilador.'];
}
echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
