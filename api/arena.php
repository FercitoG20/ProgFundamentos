<?php
/**
 * API en tiempo real de la Arena 1v1 (polling cada 2 s, sin WebSockets).
 *
 * POST api/arena.php?accion=...   con cuerpo JSON { usuario_id, ... }
 *   heartbeat             presencia + invitaciones entrantes y salientes
 *   listar_online         otros alumnos conectados
 *   buscar_jugadores      { q }  por @username o #PF-XXXX
 *   invitar               { rival_id }
 *   responder_invitacion  { batalla_id, respuesta: aceptar|rechazar|expirar|cancelar }
 *   estado_batalla        { batalla_id? }
 *   enviar_respuesta      { batalla_id, indice, respuesta }
 *
 * El servidor es la autoridad: guarda las soluciones, califica y mide el tiempo.
 * NIEBLA DE GUERRA: mientras la batalla está "en_curso" no sale de aquí ninguna
 * respuesta, puntaje ni tiempo del rival; solo su avance.
 */
ini_set('display_errors', '0');
session_start();

const SEGUNDOS_ONLINE = 20;
const DURACION_SEGUNDOS = 60;
const TOTAL_RETOS = 3;
const VIGENCIA_INVITACION_MS = 19000;   // 15 s en pantalla + margen del polling
const VIGENCIA_PREPARACION_MS = 30000;  // aceptada pero sin retos: algo falló
const ESPERA_MAXIMA_INICIO_MS = 10000;  // por si el rival tarda en abrir la arena
const CUENTA_REGRESIVA_MS = 3500;       // desde que ambos están presentes
const GRACIA_MS = 1500;                 // respuestas enviadas justo al límite
// Puntos de Batalla (BP): economía aparte de la XP de mapa. "derrota" premia haber participado.
const BP_ARENA = ['victoria' => 50, 'empate' => 20, 'derrota' => 5];

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

/** Error esperado: se convierte en respuesta JSON (y deshace la transacción en curso). */
class Rechazo extends RuntimeException
{
    public function __construct(public string $clave, public int $http = 409)
    {
        parent::__construct($clave);
    }
}

function ahora_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

function consultar(mysqli $db, string $sql, array $valores = []): mysqli_stmt
{
    $q = $db->prepare($sql);
    $q->execute($valores);
    return $q;
}

function fila(mysqli $db, string $sql, array $valores = []): ?array
{
    return consultar($db, $sql, $valores)->get_result()->fetch_assoc();
}

function filas(mysqli $db, string $sql, array $valores = []): array
{
    return consultar($db, $sql, $valores)->get_result()->fetch_all(MYSQLI_ASSOC);
}

function transaccion(mysqli $db, callable $trabajo)
{
    // Ante un interbloqueo InnoDB cancela una de las transacciones: se repite.
    for ($intento = 1; ; $intento++) {
        $db->begin_transaction();
        try {
            $resultado = $trabajo();
            $db->commit();
            return $resultado;
        } catch (Throwable $e) {
            $db->rollback();
            if (!($e instanceof mysqli_sql_exception && $e->getCode() === 1213 && $intento < 3)) {
                throw $e;
            }
        }
    }
}

/* ------------------------------------------------------------ Presencia */

function batalla_en_curso(mysqli $db, int $usuario): ?int
{
    $f = fila($db, "SELECT id FROM batallas_arena WHERE estado = 'en_curso' AND (retador_id = ? OR retado_id = ?)
                    ORDER BY id DESC LIMIT 1", [$usuario, $usuario]);
    return $f ? (int) $f['id'] : null;
}

function marcar_presencia(mysqli $db, int $usuario, string $nombre): void
{
    $estado = batalla_en_curso($db, $usuario) ? 'en_batalla' : 'disponible';
    consultar($db, 'INSERT INTO usuarios_online (usuario_id, nombre, estado, ultima_actividad) VALUES (?, ?, ?, NOW())
                    ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), estado = VALUES(estado), ultima_actividad = NOW()',
              [$usuario, $nombre, $estado]);
}

function esta_en_linea(mysqli $db, int $usuario): bool
{
    return (bool) fila($db, 'SELECT 1 AS si FROM usuarios_online
        WHERE usuario_id = ? AND ultima_actividad >= NOW() - INTERVAL ' . SEGUNDOS_ONLINE . ' SECOND', [$usuario]);
}

/**
 * Serializa las operaciones que involucran a dos alumnos (siempre en el mismo orden).
 * Debe ser lo primero que se bloquea dentro de la transacción.
 */
function bloquear_alumnos(mysqli $db, int $a, int $b): void
{
    filas($db, 'SELECT usuario_id FROM usuarios_online WHERE usuario_id IN (?, ?) ORDER BY usuario_id FOR UPDATE', [$a, $b]);
}

/* ------------------------------------------------------------- Batallas */

function leer_batalla(mysqli $db, int $id, int $usuario, bool $bloquear = false): array
{
    $b = fila($db, 'SELECT * FROM batallas_arena WHERE id = ?' . ($bloquear ? ' FOR UPDATE' : ''), [$id]);
    if (!$b || ($usuario !== (int) $b['retador_id'] && $usuario !== (int) $b['retado_id'])) {
        throw new Rechazo('no_existe', 404);
    }
    return $b;
}

function progreso_vacio(): array
{
    return ['presente' => false, 'respuestas' => [], 'puntaje' => 0, 'tiempo_ms' => 0];
}

function progreso(array $batalla, string $lado): array
{
    return (json_decode((string) $batalla["progreso_$lado"], true) ?: []) + progreso_vacio();
}

function fin_ms(array $batalla): int
{
    return (int) $batalla['inicio_timestamp'] + (int) $batalla['duracion_segundos'] * 1000;
}

function caducar_invitaciones(mysqli $db): void
{
    $ahora = ahora_ms();
    consultar($db, "UPDATE batallas_arena SET estado = 'rechazada', motivo_cierre = 'expirada'
                    WHERE estado = 'pendiente' AND (
                        (aceptada_ms IS NULL AND creada_ms < ?) OR (aceptada_ms IS NOT NULL AND aceptada_ms < ?))",
              [$ahora - VIGENCIA_INVITACION_MS, $ahora - VIGENCIA_PREPARACION_MS]);
}

/** Gana quien acierta más; con empate de aciertos decide la velocidad (mínimo 1 s de ventaja). */
function decidir_ganador(array $b, array $retador, array $retado): ?int
{
    $aciertos = fn(array $p) => count(array_filter(array_column($p['respuestas'], 'correcto')));
    $a = $aciertos($retador);
    $c = $aciertos($retado);
    if ($a !== $c) {
        return (int) $b[$a > $c ? 'retador_id' : 'retado_id'];
    }
    if ($a > 0 && abs($retador['tiempo_ms'] - $retado['tiempo_ms']) >= 1000) {
        return (int) $b[$retador['tiempo_ms'] < $retado['tiempo_ms'] ? 'retador_id' : 'retado_id'];
    }
    return null;
}

/** Cierra la batalla si se agotó el tiempo o ambos terminaron, y reparte los BP una sola vez. */
function finalizar_si_corresponde(mysqli $db, int $id): void
{
    transaccion($db, function () use ($db, $id) {
        $b = fila($db, 'SELECT * FROM batallas_arena WHERE id = ? FOR UPDATE', [$id]);
        if (!$b || $b['estado'] !== 'en_curso') {
            return;
        }
        $lados = ['retador' => progreso($b, 'retador'), 'retado' => progreso($b, 'retado')];
        $terminaron = count($lados['retador']['respuestas']) >= TOTAL_RETOS
                   && count($lados['retado']['respuestas']) >= TOTAL_RETOS;
        if (!$terminaron && ahora_ms() <= fin_ms($b) + GRACIA_MS) {
            return;
        }
        $ganador = decidir_ganador($b, $lados['retador'], $lados['retado']);
        consultar($db, "UPDATE batallas_arena SET estado = 'finalizada', ganador_id = ?, finalizada_ms = ?, motivo_cierre = ?
                        WHERE id = ?", [$ganador, ahora_ms(), $terminaron ? 'completada' : 'tiempo', $id]);

        // Mismo orden de bloqueo que un canje: primero las filas de los jugadores.
        filas($db, 'SELECT id FROM usuarios WHERE id IN (?, ?) ORDER BY id FOR UPDATE',
              [(int) $b['retador_id'], (int) $b['retado_id']]);
        foreach ($lados as $lado => $p) {
            $usuario = (int) $b["{$lado}_id"];
            $resultado = $ganador === null ? 'empate' : ($ganador === $usuario ? 'victoria' : 'derrota');
            // Los BP premian participar: sin ninguna respuesta no se otorgan.
            $bp = $p['respuestas'] ? BP_ARENA[$resultado] : 0;
            $premio = consultar($db, 'INSERT IGNORE INTO xp_arena (batalla_id, usuario_id, resultado, bp) VALUES (?, ?, ?, ?)',
                                [$id, $usuario, $resultado, $bp]);
            // El saldo solo sube si esta batalla no se había premiado (clave primaria).
            if ($premio->affected_rows === 1 && $bp > 0) {
                consultar($db, 'UPDATE usuarios SET puntos_batalla = puntos_batalla + ? WHERE id = ?', [$bp, $usuario]);
            }
        }
        consultar($db, "UPDATE usuarios_online SET estado = 'disponible' WHERE usuario_id IN (?, ?)",
                  [(int) $b['retador_id'], (int) $b['retado_id']]);
    });
}

/** Cierra las batallas vencidas de un alumno (por si ambos abandonaron la pantalla). */
function barrer(mysqli $db, int $usuario): void
{
    $vencidas = filas($db, "SELECT id FROM batallas_arena WHERE estado = 'en_curso' AND (retador_id = ? OR retado_id = ?)
                            AND inicio_timestamp + duracion_segundos * 1000 + ? < ?",
                      [$usuario, $usuario, GRACIA_MS, ahora_ms()]);
    foreach ($vencidas as $v) {
        finalizar_si_corresponde($db, (int) $v['id']);
    }
}

/* ------------------------------------------------------------ Respuestas */

/** Valida la forma de la respuesta y devuelve [valor normalizado, es correcta]. */
function calificar(array $reto, $valor): array
{
    $esListaDeTextos = fn($v, int $n) => is_array($v) && array_is_list($v) && count($v) === $n
        && count(array_filter($v, fn($t) => is_string($t) && mb_strlen($t) <= 120)) === $n;

    switch ($reto['tipo']) {
        case 'completar':
            if (!$esListaDeTextos($valor, count($reto['respuestas']))) {
                break;
            }
            return [$valor, $valor === $reto['respuestas']];
        case 'ordenar':
            if (!$esListaDeTextos($valor, count($reto['lineas']))) {
                break;
            }
            return [$valor, $valor === $reto['lineas']];
        case 'anomalia':
            if (!is_int($valor) || $valor < 0 || $valor >= count($reto['codigo'])) {
                break;
            }
            return [$valor, $valor === $reto['linea'] - 1];
        case 'salida':
            if (!is_int($valor) || $valor < 0 || $valor >= count($reto['opciones'])) {
                break;
            }
            return [$valor, $valor === $reto['correcta']];
    }
    throw new Rechazo('respuesta_invalida', 400);
}

function rellenar_huecos(array $codigo, array $piezas): string
{
    $i = 0;
    return implode("\n", array_map(
        function ($linea) use ($piezas, &$i) {
            return preg_replace_callback('/___/', function () use ($piezas, &$i) {
                return $piezas[$i++] ?? '___';
            }, $linea);
        }, $codigo));
}

function texto_respuesta(array $reto, $valor): string
{
    return match ($reto['tipo']) {
        'completar' => rellenar_huecos($reto['codigo'], $valor),
        'ordenar'   => implode("\n", $valor),
        'anomalia'  => 'Línea ' . ($valor + 1) . ': ' . trim($reto['codigo'][$valor]),
        'salida'    => $reto['opciones'][$valor],
    };
}

function texto_solucion(array $reto): string
{
    $texto = match ($reto['tipo']) {
        'completar' => rellenar_huecos($reto['codigo'], $reto['respuestas']),
        'ordenar'   => implode("\n", $reto['lineas']),
        'anomalia'  => texto_respuesta($reto, $reto['linea'] - 1),
        'salida'    => $reto['opciones'][$reto['correcta']],
    };
    if ($reto['tipo'] === 'anomalia' && ($reto['correccion'] ?? '') !== '') {
        $texto .= "\nCorrección:  " . trim($reto['correccion']);
    }
    return $texto;
}

/* ---------------------------------------------------------------- Vistas */

function vista_batalla(mysqli $db, array $b, int $yo): array
{
    $soyRetador = $yo === (int) $b['retador_id'];
    [$miLado, $suLado] = $soyRetador ? ['retador', 'retado'] : ['retado', 'retador'];
    $rivalId = (int) $b["{$suLado}_id"];
    $nombres = [];
    foreach (filas($db, 'SELECT id, nombres, apellido_paterno FROM usuarios WHERE id IN (?, ?)', [$yo, $rivalId]) as $u) {
        $nombres[(int) $u['id']] = trim($u['nombres'] . ' ' . $u['apellido_paterno']);
    }

    $vista = [
        'id' => (int) $b['id'],
        'estado' => $b['estado'],
        'total' => TOTAL_RETOS,
        'duracion' => (int) $b['duracion_segundos'],
        'ahora_ms' => ahora_ms(),
        'yo' => ['id' => $yo, 'nombre' => $nombres[$yo] ?? ''],
        'rival' => ['id' => $rivalId, 'nombre' => $nombres[$rivalId] ?? ''],
    ];
    if ($b['estado'] !== 'en_curso' && $b['estado'] !== 'finalizada') {
        return $vista;
    }

    $mio = progreso($b, $miLado);
    $suyo = progreso($b, $suLado);
    $retos = json_decode((string) $b['retos_json'], true) ?: [];
    $vista['inicio_ms'] = (int) $b['inicio_timestamp'];
    $vista['fin_ms'] = fin_ms($b);

    if ($b['estado'] === 'en_curso') {
        $respondidos = count($mio['respuestas']);
        $suyos = count($suyo['respuestas']);
        $actual = min($respondidos, TOTAL_RETOS - 1);
        $vista['yo'] += ['respondidos' => $respondidos, 'terminado' => $respondidos >= TOTAL_RETOS];
        // Lista cerrada de campos del rival: aquí nunca entran respuestas, puntaje ni tiempo.
        $vista['rival'] += [
            'respondido' => $suyos > $actual,
            'reto_actual' => min($suyos + 1, TOTAL_RETOS) . '/' . TOTAL_RETOS,
            'terminado' => $suyos >= TOTAL_RETOS,
            'presente' => (bool) $suyo['presente'],
            'conectado' => esta_en_linea($db, $rivalId),
        ];
        // Solo el reto en curso, y solo cuando el reloj ya arrancó.
        $enJuego = $vista['ahora_ms'] >= $vista['inicio_ms'] && $vista['ahora_ms'] <= $vista['fin_ms']
                   && $respondidos < TOTAL_RETOS;
        $vista['reto'] = $enJuego ? reto_publico($retos[$respondidos]) + ['indice' => $respondidos] : null;
        return $vista;
    }

    // Finalizada: se libera todo.
    $premios = [];
    foreach (filas($db, 'SELECT usuario_id, resultado, bp FROM xp_arena WHERE batalla_id = ?', [(int) $b['id']]) as $p) {
        $premios[(int) $p['usuario_id']] = $p;
    }
    $ganador = $b['ganador_id'] === null ? null : (int) $b['ganador_id'];
    $detalle = function (array $reto, array $p, int $i): array {
        $r = $p['respuestas'][$i] ?? null;
        return $r === null
            ? ['respondido' => false, 'correcto' => false, 'texto' => '', 'ms' => null]
            : ['respondido' => true, 'correcto' => $r['correcto'], 'texto' => texto_respuesta($reto, $r['valor']), 'ms' => $r['ms']];
    };
    $total = fn(array $p) => [
        'aciertos' => count(array_filter(array_column($p['respuestas'], 'correcto'))),
        'respondidos' => count($p['respuestas']),
        'puntaje' => $p['puntaje'],
        'tiempo_ms' => $p['tiempo_ms'],
    ];
    $vista['yo'] += $total($mio) + ['bp' => (int) ($premios[$yo]['bp'] ?? 0)];
    $vista['rival'] += $total($suyo) + ['bp' => (int) ($premios[$rivalId]['bp'] ?? 0)];
    $vista['resultado'] = [
        'desenlace' => $ganador === null ? 'empate' : ($ganador === $yo ? 'victoria' : 'derrota'),
        'ganador_id' => $ganador,
        'cierre' => $b['motivo_cierre'],
        'retos' => array_map(fn(array $reto, int $i) => [
            'tipo' => $reto['tipo'],
            'titulo' => $reto['titulo'],
            'consigna' => $reto['consigna'],
            'codigo' => $reto['tipo'] === 'ordenar' ? null : $reto['codigo'],
            'solucion' => texto_solucion($reto),
            'explicacion' => $reto['explicacion'] ?? '',
            'yo' => $detalle($reto, $mio, $i),
            'rival' => $detalle($reto, $suyo, $i),
        ], $retos, array_keys($retos)),
    ];
    return $vista;
}

/* -------------------------------------------------------------- Acciones */

function accion_heartbeat(mysqli $db, int $yo, string $nombre): array
{
    barrer($db, $yo);
    marcar_presencia($db, $yo, $nombre);
    caducar_invitaciones($db);
    $ahora = ahora_ms();
    $restante = fn(array $b) => max(0, (int) ceil(((int) $b['creada_ms'] + VIGENCIA_INVITACION_MS - $ahora) / 1000));

    $conectados = (int) fila($db, 'SELECT COUNT(*) AS n FROM usuarios_online
        WHERE usuario_id <> ? AND ultima_actividad >= NOW() - INTERVAL ' . SEGUNDOS_ONLINE . ' SECOND', [$yo])['n'];

    $entrante = fila($db, "SELECT b.id, b.retador_id, b.creada_ms, o.nombre FROM batallas_arena b
        JOIN usuarios_online o ON o.usuario_id = b.retador_id
        WHERE b.retado_id = ? AND b.estado = 'pendiente' AND b.aceptada_ms IS NULL
        ORDER BY b.id DESC LIMIT 1", [$yo]);

    $enviada = fila($db, 'SELECT b.id, b.retado_id, b.estado, b.motivo_cierre, b.aceptada_ms, b.creada_ms, o.nombre
        FROM batallas_arena b LEFT JOIN usuarios_online o ON o.usuario_id = b.retado_id
        WHERE b.retador_id = ? AND b.creada_ms > ? ORDER BY b.id DESC LIMIT 1', [$yo, $ahora - 60000]);

    $activa = batalla_en_curso($db, $yo);
    $entrar = null;
    if ($activa) {
        // Se redirige solo mientras el alumno no haya entrado todavía a la arena.
        $b = leer_batalla($db, $activa, $yo);
        $lado = $yo === (int) $b['retador_id'] ? 'retador' : 'retado';
        if (!progreso($b, $lado)['presente']) {
            $entrar = $activa;
        }
    }

    return [
        'conectados' => $conectados,
        'invitacion' => $entrante ? [
            'batalla_id' => (int) $entrante['id'],
            'retador' => ['id' => (int) $entrante['retador_id'], 'nombre' => $entrante['nombre']],
            'expira_en' => $restante($entrante),
        ] : null,
        'enviada' => $enviada ? [
            'batalla_id' => (int) $enviada['id'],
            'retado' => ['id' => (int) $enviada['retado_id'], 'nombre' => (string) $enviada['nombre']],
            'estado' => $enviada['estado'] === 'pendiente' && $enviada['aceptada_ms'] ? 'preparando' : $enviada['estado'],
            'motivo' => $enviada['motivo_cierre'],
            'expira_en' => $restante($enviada),
        ] : null,
        'batalla_activa' => $activa,
        'entrar_a' => $entrar,
    ];
}

function accion_listar_online(mysqli $db, int $yo): array
{
    $lista = filas($db, 'SELECT o.usuario_id, o.nombre, o.estado, u.username, u.player_id
        FROM usuarios_online o JOIN usuarios u ON u.id = o.usuario_id
        WHERE o.usuario_id <> ? AND o.ultima_actividad >= NOW() - INTERVAL ' . SEGUNDOS_ONLINE . ' SECOND
        ORDER BY o.estado, o.nombre LIMIT 100', [$yo]);
    return ['usuarios' => array_map(fn($u) => [
        'id' => (int) $u['usuario_id'], 'nombre' => $u['nombre'], 'estado' => $u['estado'],
        'username' => $u['username'], 'player_id' => $u['player_id'],
    ], $lista)];
}

/** Busca por @username (fragmento) o por #PF-XXXX (completo o sus primeros dígitos). */
function accion_buscar_jugadores(mysqli $db, int $yo, array $entrada): array
{
    $texto = is_string($entrada['q'] ?? null) ? $entrada['q'] : '';
    $texto = strtolower(ltrim(mb_substr(trim($texto), 0, 24), '@'));
    // "_" y "%" son comodines de LIKE: se buscan literalmente.
    $literal = fn(string $t) => addcslashes($t, '%_\\');

    $condiciones = [];
    $valores = [];
    $exactoId = '';
    if (preg_match('/^(#?\s*pf\s*-?\s*|#)?(\d{1,4})$/D', $texto, $m)) {
        $exactoId = '#PF-' . $m[2];
        $condiciones[] = 'u.player_id LIKE ?';
        $valores[] = $exactoId . '%';
    }
    // Con "#" solo se busca por ID; el resto puede ser además parte de un username.
    if (strlen($texto) >= 2 && preg_match('/^[a-z0-9_]+$/D', $texto)) {
        $condiciones[] = 'u.username LIKE ?';
        $valores[] = '%' . $literal($texto) . '%';
    }
    if (!$condiciones) {
        return ['jugadores' => []];
    }

    $encontrados = filas($db, 'SELECT u.id, u.username, u.player_id, u.nombres, u.apellido_paterno,
            o.usuario_id IS NOT NULL AS en_linea,
            EXISTS (SELECT 1 FROM batallas_arena b WHERE b.estado = \'en_curso\' AND (b.retador_id = u.id OR b.retado_id = u.id)
                    AND b.inicio_timestamp + b.duracion_segundos * 1000 + ? >= ?) AS en_batalla
        FROM usuarios u
        LEFT JOIN usuarios_online o ON o.usuario_id = u.id
             AND o.ultima_actividad >= NOW() - INTERVAL ' . SEGUNDOS_ONLINE . ' SECOND
        WHERE u.id <> ? AND (' . implode(' OR ', $condiciones) . ')
        ORDER BY (u.username = ? OR u.player_id = ?) DESC, en_linea DESC, (u.username LIKE ?) DESC, u.username
        LIMIT 10',
        [GRACIA_MS, ahora_ms(), $yo, ...$valores, $texto, $exactoId, $literal($texto) . '%']);

    return ['jugadores' => array_map(fn($u) => [
        'id' => (int) $u['id'],
        'nombre' => trim($u['nombres'] . ' ' . $u['apellido_paterno']),
        'username' => $u['username'],
        'player_id' => $u['player_id'],
        'estado' => $u['en_batalla'] ? 'en_batalla' : ($u['en_linea'] ? 'disponible' : 'desconectado'),
    ], $encontrados)];
}

function accion_invitar(mysqli $db, int $yo, string $nombre, array $entrada): array
{
    $rival = (int) ($entrada['rival_id'] ?? 0);
    if ($rival < 1 || $rival === $yo) {
        throw new Rechazo('rival_invalido', 400);
    }
    barrer($db, $yo);
    barrer($db, $rival);
    marcar_presencia($db, $yo, $nombre);

    return transaccion($db, function () use ($db, $yo, $rival) {
        bloquear_alumnos($db, $yo, $rival);
        caducar_invitaciones($db);
        if (!esta_en_linea($db, $rival)) {
            throw new Rechazo('desconectado');
        }
        if (batalla_en_curso($db, $yo)) {
            throw new Rechazo('ya_en_batalla');
        }
        if (batalla_en_curso($db, $rival)) {
            throw new Rechazo('ocupado');
        }
        if (fila($db, "SELECT id FROM batallas_arena WHERE retador_id = ? AND retado_id = ? AND estado = 'pendiente'",
                 [$rival, $yo])) {
            throw new Rechazo('te_retaron');
        }
        $previa = fila($db, "SELECT id FROM batallas_arena WHERE retador_id = ? AND retado_id = ? AND estado = 'pendiente'",
                       [$yo, $rival]);
        if ($previa) {
            return ['batalla_id' => (int) $previa['id']];
        }
        // Un solo reto saliente a la vez (no se cancela uno que ya están aceptando).
        consultar($db, "UPDATE batallas_arena SET estado = 'rechazada', motivo_cierre = 'cancelada'
                        WHERE retador_id = ? AND estado = 'pendiente' AND aceptada_ms IS NULL", [$yo]);
        consultar($db, 'INSERT INTO batallas_arena (retador_id, retado_id, duracion_segundos, creada_ms) VALUES (?, ?, ?, ?)',
                  [$yo, $rival, DURACION_SEGUNDOS, ahora_ms()]);
        return ['batalla_id' => (int) $db->insert_id];
    });
}

function accion_responder_invitacion(mysqli $db, int $yo, string $nombre, array $entrada): array
{
    $id = (int) ($entrada['batalla_id'] ?? 0);
    $respuesta = (string) ($entrada['respuesta'] ?? '');
    if (!in_array($respuesta, ['aceptar', 'rechazar', 'expirar', 'cancelar'], true)) {
        throw new Rechazo('respuesta_invalida', 400);
    }
    $b = leer_batalla($db, $id, $yo);
    if ($yo !== (int) $b[$respuesta === 'cancelar' ? 'retador_id' : 'retado_id']) {
        throw new Rechazo('no_permitido', 403);
    }

    if ($respuesta !== 'aceptar') {
        $motivo = ['rechazar' => 'rechazada', 'expirar' => 'expirada', 'cancelar' => 'cancelada'][$respuesta];
        $solo = $respuesta === 'cancelar' ? '' : ' AND aceptada_ms IS NULL';
        consultar($db, "UPDATE batallas_arena SET estado = 'rechazada', motivo_cierre = ?
                        WHERE id = ? AND estado = 'pendiente'$solo", [$motivo, $id]);
        return ['batalla_id' => $id];
    }

    if ($b['estado'] === 'en_curso') {
        return ['batalla_id' => $id];                       // doble toque en "Aceptar"
    }
    $retador = (int) $b['retador_id'];
    barrer($db, $yo);
    barrer($db, $retador);
    marcar_presencia($db, $yo, $nombre);
    $activa = batalla_en_curso($db, $yo);
    if ($activa === $id) {
        return ['batalla_id' => $id];                       // otra petición idéntica acaba de iniciarla
    }
    if ($activa) {
        throw new Rechazo('ya_en_batalla');
    }
    if (!esta_en_linea($db, $retador)) {
        throw new Rechazo('desconectado');
    }
    // Reserva atómica: solo una petición puede preparar esta batalla.
    $reserva = consultar($db, "UPDATE batallas_arena SET aceptada_ms = ?
        WHERE id = ? AND estado = 'pendiente' AND aceptada_ms IS NULL AND creada_ms >= ?",
        [ahora_ms(), $id, ahora_ms() - VIGENCIA_INVITACION_MS]);
    if ($reserva->affected_rows !== 1) {
        throw new Rechazo('no_disponible');
    }

    // La IA puede tardar unos segundos: se genera fuera de cualquier transacción.
    $lote = generar_retos_arena();

    transaccion($db, function () use ($db, $id, $yo, $retador, $lote) {
        bloquear_alumnos($db, $yo, $retador);
        $actual = leer_batalla($db, $id, $yo, true);
        if ($actual['estado'] !== 'pendiente') {
            throw new Rechazo('no_disponible');             // el retador canceló mientras tanto
        }
        if (batalla_en_curso($db, $yo) || batalla_en_curso($db, $retador)) {
            throw new Rechazo('ocupado');
        }
        $vacio = json_encode(progreso_vacio());
        consultar($db, "UPDATE batallas_arena SET estado = 'en_curso', retos_json = ?, fuente_retos = ?,
                        progreso_retador = ?, progreso_retado = ?, inicio_timestamp = ? WHERE id = ?",
                  [json_encode($lote['retos'], JSON_UNESCAPED_UNICODE), $lote['fuente'], $vacio, $vacio,
                   ahora_ms() + ESPERA_MAXIMA_INICIO_MS, $id]);
        // Las demás invitaciones de ambos dejan de tener sentido.
        consultar($db, "UPDATE batallas_arena SET estado = 'rechazada', motivo_cierre = 'ocupado'
                        WHERE estado = 'pendiente' AND (retador_id IN (?, ?) OR retado_id IN (?, ?))",
                  [$yo, $retador, $yo, $retador]);
        consultar($db, "UPDATE usuarios_online SET estado = 'en_batalla' WHERE usuario_id IN (?, ?)", [$yo, $retador]);
    });
    return ['batalla_id' => $id];
}

function accion_estado_batalla(mysqli $db, int $yo, string $nombre, array $entrada): array
{
    $id = (int) ($entrada['batalla_id'] ?? 0);
    if ($id === 0) {
        barrer($db, $yo);
        $id = batalla_en_curso($db, $yo) ?? 0;
        if ($id === 0) {
            return ['batalla' => null];
        }
    }
    $b = leer_batalla($db, $id, $yo);
    marcar_presencia($db, $yo, $nombre);

    if ($b['estado'] === 'en_curso') {
        $lado = $yo === (int) $b['retador_id'] ? 'retador' : 'retado';
        if (!progreso($b, $lado)['presente']) {
            transaccion($db, function () use ($db, $id, $yo, $lado) {
                $b = leer_batalla($db, $id, $yo, true);
                if ($b['estado'] !== 'en_curso') {
                    return;
                }
                $mio = progreso($b, $lado);
                $mio['presente'] = true;
                $inicio = (int) $b['inicio_timestamp'];
                // Cuando ambos están dentro, la cuenta regresiva se acorta.
                if (progreso($b, $lado === 'retador' ? 'retado' : 'retador')['presente']) {
                    $inicio = min($inicio, ahora_ms() + CUENTA_REGRESIVA_MS);
                }
                consultar($db, "UPDATE batallas_arena SET progreso_$lado = ?, inicio_timestamp = ? WHERE id = ?",
                          [json_encode($mio, JSON_UNESCAPED_UNICODE), $inicio, $id]);
            });
        }
        finalizar_si_corresponde($db, $id);
        $b = leer_batalla($db, $id, $yo);
    }
    return ['batalla' => vista_batalla($db, $b, $yo)];
}

function accion_enviar_respuesta(mysqli $db, int $yo, string $nombre, array $entrada): array
{
    $id = (int) ($entrada['batalla_id'] ?? 0);
    $indice = $entrada['indice'] ?? null;
    if (!is_int($indice) || $indice < 0 || $indice >= TOTAL_RETOS) {
        throw new Rechazo('indice_invalido', 400);
    }
    $recibida = ahora_ms();
    marcar_presencia($db, $yo, $nombre);

    transaccion($db, function () use ($db, $id, $yo, $indice, $entrada, $recibida) {
        $b = leer_batalla($db, $id, $yo, true);
        $lado = $yo === (int) $b['retador_id'] ? 'retador' : 'retado';
        $mio = progreso($b, $lado);
        $hechos = count($mio['respuestas']);
        if ($indice < $hechos) {
            return;                          // reenvío: la primera respuesta es la que cuenta
        }
        if ($b['estado'] !== 'en_curso' || $recibida > fin_ms($b) + GRACIA_MS) {
            throw new Rechazo('tiempo');
        }
        if ($recibida < (int) $b['inicio_timestamp']) {
            throw new Rechazo('aun_no');
        }
        if ($indice !== $hechos) {
            throw new Rechazo('fuera_de_orden');
        }
        $retos = json_decode((string) $b['retos_json'], true);
        [$valor, $correcto] = calificar($retos[$indice], $entrada['respuesta'] ?? null);
        $ms = min($recibida - (int) $b['inicio_timestamp'], (int) $b['duracion_segundos'] * 1000);

        $mio['respuestas'][] = ['valor' => $valor, 'correcto' => $correcto, 'ms' => $ms];
        $mio['puntaje'] += $correcto ? 100 : 0;
        $mio['tiempo_ms'] = $ms;
        consultar($db, "UPDATE batallas_arena SET progreso_$lado = ? WHERE id = ?",
                  [json_encode($mio, JSON_UNESCAPED_UNICODE), $id]);
    });

    finalizar_si_corresponde($db, $id);
    return ['batalla' => vista_batalla($db, leer_batalla($db, $id, $yo), $yo)];
}

/* ---------------------------------------------------------------- Entrada */

if (!isset($_SESSION['usuario_id'])) {
    responder(401, ['ok' => false, 'error' => 'sesion']);
}
$usuario_id = (int) $_SESSION['usuario_id'];
$nombre = mb_substr(trim(($_SESSION['usuario_nombre'] ?? '') . ' ' . ($_SESSION['usuario_paterno'] ?? '')), 0, 160);
// Libera el candado de la sesión: las peticiones del mismo alumno no se encolan.
session_write_close();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    responder(405, ['ok' => false, 'error' => 'metodo']);
}
// Exigir JSON impide envíos desde formularios de otros sitios (CSRF).
if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
    responder(415, ['ok' => false, 'error' => 'formato']);
}
$entrada = json_decode((string) file_get_contents('php://input', false, null, 0, 20000), true);
if (!is_array($entrada)) {
    responder(400, ['ok' => false, 'error' => 'json']);
}
if ((int) ($entrada['usuario_id'] ?? 0) !== $usuario_id) {
    responder(409, ['ok' => false, 'error' => 'usuario']);
}

$accion = (string) ($_GET['accion'] ?? '');
require __DIR__ . '/generar_retos_ia.php';

try {
    ob_start();                 // conexion.php imprime HTML si falla
    require __DIR__ . '/../conexion.php';
    ob_end_clean();
    $conexion->set_charset('utf8mb4');
    // Cada sentencia ve lo ya confirmado y se evitan bloqueos por rangos.
    $conexion->query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');

    $datos = match ($accion) {
        'heartbeat'            => accion_heartbeat($conexion, $usuario_id, $nombre),
        'listar_online'        => accion_listar_online($conexion, $usuario_id),
        'buscar_jugadores'     => accion_buscar_jugadores($conexion, $usuario_id, $entrada),
        'invitar'              => accion_invitar($conexion, $usuario_id, $nombre, $entrada),
        'responder_invitacion' => accion_responder_invitacion($conexion, $usuario_id, $nombre, $entrada),
        'estado_batalla'       => accion_estado_batalla($conexion, $usuario_id, $nombre, $entrada),
        'enviar_respuesta'     => accion_enviar_respuesta($conexion, $usuario_id, $nombre, $entrada),
        default                => throw new Rechazo('accion', 400),
    };
    responder(200, ['ok' => true, 'usuario_id' => $usuario_id] + $datos);
} catch (Rechazo $e) {
    responder($e->http, ['ok' => false, 'error' => $e->clave]);
} catch (Throwable $e) {
    if (ob_get_level() > 0) {
        ob_end_clean();
    }
    error_log('arena: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    responder(503, ['ok' => false, 'error' => 'base_de_datos']);
}
