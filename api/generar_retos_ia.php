<?php
/**
 * Retos de la Arena 1v1: IA pública gratuita (sin clave) con respaldo local.
 *
 * Como librería:  generar_retos_arena() devuelve 3 retos CON solución (uso exclusivo del servidor).
 * Por consola:    php api/generar_retos_ia.php          (muestra los retos completos)
 * Por HTTP:       diagnóstico con sesión; devuelve los retos SIN soluciones.
 *
 * Orden: 1) text.pollinations.ai  2) Gemini, solo si hay clave en ../config_ia.php
 * 3) banco local. Las dos IA comparten un plazo de 4 segundos: si no llegan retos válidos
 * a tiempo (el servicio gratuito limita las peticiones por IP), responde el banco al instante.
 */
require_once __DIR__ . '/banco_retos.php';

const IA_PLAZO_MS = 4000;                       // presupuesto total, reintento incluido
const IA_TIPOS = ['completar', 'ordenar', 'anomalia', 'salida'];

function config_ia(): array
{
    $archivo = __DIR__ . '/../config_ia.php';
    if (is_file($archivo)) {
        // El archivo puede imprimir algo por error: no debe ensuciar el JSON.
        ob_start();
        require_once $archivo;
        ob_end_clean();
    }
    return [
        // '' desactiva la IA pública.
        'publica' => defined('IA_PUBLICA_URL') ? (string) IA_PUBLICA_URL : 'https://text.pollinations.ai',
        'clave'  => defined('GEMINI_API_KEY') ? trim((string) GEMINI_API_KEY) : '',
        'modelo' => defined('GEMINI_MODEL') ? (string) GEMINI_MODEL : 'gemini-3.8-flash',
        'base'   => defined('GEMINI_BASE_URL') ? rtrim((string) GEMINI_BASE_URL, '/')
                    : 'https://generativelanguage.googleapis.com/v1beta',
    ];
}

function generar_retos_arena(): array
{
    $config = config_ia();
    $inicio = microtime(true);
    $resto = fn() => IA_PLAZO_MS - (int) ((microtime(true) - $inicio) * 1000);

    foreach (['pollinations' => 'retos_pollinations', 'gemini' => 'retos_gemini'] as $fuente => $pedir) {
        try {
            $plazo = $resto();
            $retos = $plazo >= 500 ? $pedir($config, $plazo) : null;
            if ($retos !== null) {
                return ['fuente' => $fuente, 'retos' => array_map('preparar_reto', $retos)];
            }
        } catch (Throwable $e) {
            error_log("arena IA ($fuente): " . $e->getMessage());
        }
    }
    return ['fuente' => 'local', 'retos' => array_map('preparar_reto', generar_retos_locales(3))];
}

/* ------------------------------------------------- IA pública (sin clave) */

/** POST JSON a Pollinations. No viaja ningún dato del alumno: solo las instrucciones. */
function retos_pollinations(array $config, int $plazoMs): ?array
{
    if ($config['publica'] === '' || !function_exists('curl_init')) {
        return null;
    }
    $curl = curl_init($config['publica']);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Expect:'],
        CURLOPT_POSTFIELDS => json_encode([
            'model' => 'openai',
            'jsonMode' => true,
            'private' => true,
            'messages' => [['role' => 'user', 'content' => instrucciones_ia()]],
        ], JSON_UNESCAPED_UNICODE),
        CURLOPT_CONNECTTIMEOUT_MS => min(2000, $plazoMs),
        CURLOPT_TIMEOUT_MS => $plazoMs,
        CURLOPT_NOSIGNAL => true,
    ]);
    $respuesta = curl_exec($curl);
    $codigo = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    $error = curl_error($curl);
    curl_close($curl);

    if ($respuesta === false || $codigo !== 200) {
        error_log("arena IA: Pollinations no disponible (HTTP $codigo $error)");
        return null;
    }
    // Devuelve el texto del modelo tal cual; se admite también el sobre estilo OpenAI.
    $sobre = json_decode((string) $respuesta, true);
    $texto = $sobre['choices'][0]['message']['content'] ?? $respuesta;
    $retos = is_string($texto) ? interpretar_retos($texto) : null;
    if ($retos === null) {
        error_log('arena IA: Pollinations devolvió un formato no válido');
    }
    return $retos;
}

/* ------------------------------------------------------------------ Gemini */

function instrucciones_ia(): string
{
    $temas = ['variables', 'condiciones', 'ciclos', 'funciones', 'arreglos'];
    shuffle($temas);
    $tipos = IA_TIPOS;
    shuffle($tipos);
    $pedido = '';
    for ($i = 0; $i < 3; $i++) {
        $pedido .= sprintf("%d) tipo \"%s\" sobre %s\n", $i + 1, $tipos[$i], $temas[$i]);
    }

    return <<<TXT
Eres profesor de fundamentos de programación. Crea 3 micro-retos NUEVOS en JavaScript y en español,
para resolver en unos 20 segundos cada uno en un teléfono.

$pedido
Responde SOLO con JSON con esta forma exacta: {"retos":[ ... 3 objetos ... ]}
Campos de todo reto: "tipo", "titulo" (máx. 60), "consigna" (máx. 200), "explicacion" (máx. 200).
Campos según el tipo:
- "completar": "codigo" (2 a 6 líneas, cada hueco escrito ___), "respuestas" (1 a 3 textos, en orden de los huecos),
  "fichas" (4 a 6 textos distintos que incluyen las respuestas). Solo una combinación debe ser correcta.
- "ordenar": "lineas" (4 a 6 líneas distintas en el orden correcto). Debe existir un único orden válido.
- "anomalia": "codigo" (4 a 6 líneas), "linea" (número de la única línea errónea, empezando en 1),
  "correccion" (esa línea ya corregida). La consigna describe qué debería hacer el código.
- "salida": "codigo" (2 a 8 líneas), "opciones" (exactamente 3 salidas distintas, usa \\n entre renglones),
  "correcta" (índice desde 0). Verifica la salida paso a paso.
"codigo" y "lineas" son SIEMPRE arreglos con un texto por línea.
Cada línea de código mide como máximo 60 caracteres. No uses markdown.
TXT;
}

function retos_gemini(array $config, int $plazoMs = IA_PLAZO_MS): ?array
{
    if ($config['clave'] === '' || !function_exists('curl_init')) {
        return null;
    }
    $url = $config['base'] . '/models/' . rawurlencode($config['modelo']) . ':generateContent';
    $inicio = microtime(true);
    $generacion = ['responseMimeType' => 'application/json', 'thinkingConfig' => ['thinkingLevel' => 'low']];
    $texto = instrucciones_ia();

    // Segundo intento sin thinkingConfig: algunos modelos lo rechazan con 400.
    for ($intento = 0; $intento < 2; $intento++) {
        $resto = $plazoMs - (int) ((microtime(true) - $inicio) * 1000);
        if ($resto < 500) {
            break;
        }
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            // La clave viaja en una cabecera: así no queda escrita en registros de URL.
            // "Expect:" vacío evita que cURL espere 1 s un "100 Continue" antes de enviar.
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-goog-api-key: ' . $config['clave'], 'Expect:'],
            CURLOPT_POSTFIELDS => json_encode([
                'contents' => [['role' => 'user', 'parts' => [['text' => $texto]]]],
                'generationConfig' => $generacion,
            ], JSON_UNESCAPED_UNICODE),
            CURLOPT_CONNECTTIMEOUT_MS => min(2000, $resto),
            CURLOPT_TIMEOUT_MS => $resto,
            CURLOPT_NOSIGNAL => true,
        ]);
        $respuesta = curl_exec($curl);
        $codigo = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $error = curl_error($curl);
        curl_close($curl);

        if ($respuesta !== false && $codigo === 200) {
            $retos = interpretar_gemini((string) $respuesta);
            if ($retos === null) {
                error_log('arena IA: Gemini devolvió un formato no válido');
            }
            return $retos;
        }
        error_log("arena IA: Gemini no disponible (HTTP $codigo $error)");
        if ($codigo !== 400) {
            break;
        }
        unset($generacion['thinkingConfig']);
    }
    return null;
}

/** Junta el texto de la respuesta de Gemini y lo interpreta. */
function interpretar_gemini(string $cuerpo): ?array
{
    $datos = json_decode($cuerpo, true);
    $partes = $datos['candidates'][0]['content']['parts'] ?? null;
    if (!is_array($partes)) {
        return null;
    }
    $texto = '';
    foreach ($partes as $parte) {
        if (empty($parte['thought']) && is_string($parte['text'] ?? null)) {
            $texto .= $parte['text'];
        }
    }
    return interpretar_retos($texto);
}

/** Extrae y valida los 3 retos. Cualquier defecto descarta la respuesta completa. */
function interpretar_retos(string $texto): ?array
{
    // Algunos modelos envuelven el JSON en un bloque ```json.
    $json = json_decode((string) preg_replace('/^\s*```(?:json)?\s*|\s*```\s*$/', '', trim($texto)), true);
    if (!is_array($json) || !is_array($json['retos'] ?? null) || count($json['retos']) !== 3) {
        return null;
    }
    $validos = [];
    foreach ($json['retos'] as $reto) {
        $limpio = validar_reto($reto);
        if ($limpio === null) {
            return null;
        }
        $validos[] = $limpio;
    }
    return $validos;
}

/** Lista (no vacía) de textos de una sola línea, o null. */
function lista_textos($valor, int $min, int $max, int $largo, bool $multilinea = false): ?array
{
    if (!is_array($valor) || !array_is_list($valor) || count($valor) < $min || count($valor) > $max) {
        return null;
    }
    foreach ($valor as $t) {
        if (!is_string($t) || trim($t) === '' || mb_strlen($t) > $largo || (!$multilinea && str_contains($t, "\n"))) {
            return null;
        }
    }
    return $valor;
}

function texto_corto($valor, int $largo): ?string
{
    if (!is_string($valor)) {
        return null;
    }
    $valor = trim($valor);
    return $valor !== '' && mb_strlen($valor) <= $largo ? $valor : null;
}

function validar_reto($r): ?array
{
    if (!is_array($r) || !in_array($r['tipo'] ?? '', IA_TIPOS, true)) {
        return null;
    }
    // Algunos modelos entregan el código como un solo texto con saltos de línea.
    if (is_string($r['codigo'] ?? null)) {
        $r['codigo'] = explode("\n", rtrim(str_replace("\r", '', $r['codigo'])));
    }
    $limpio = [
        'tipo' => $r['tipo'],
        'tema' => 'ia',
        'titulo' => texto_corto($r['titulo'] ?? null, 80),
        'consigna' => texto_corto($r['consigna'] ?? null, 300),
        'explicacion' => texto_corto($r['explicacion'] ?? null, 300) ?? '',
    ];
    if ($limpio['titulo'] === null || $limpio['consigna'] === null) {
        return null;
    }

    switch ($r['tipo']) {
        case 'completar':
            $codigo = lista_textos($r['codigo'] ?? null, 1, 8, 90);
            $respuestas = lista_textos($r['respuestas'] ?? null, 1, 4, 30);
            $fichas = lista_textos($r['fichas'] ?? null, 2, 8, 30);
            if (!$codigo || !$respuestas || !$fichas
                || substr_count(implode("\n", $codigo), '___') !== count($respuestas)
                || count($fichas) !== count(array_unique($fichas))) {
                return null;
            }
            // Cada ficha se usa una vez: debe haber suficientes para cada respuesta.
            $disponibles = array_count_values($fichas);
            foreach ($respuestas as $res) {
                if (empty($disponibles[$res])) {
                    return null;
                }
                $disponibles[$res]--;
            }
            return $limpio + compact('codigo', 'fichas', 'respuestas');

        case 'ordenar':
            $lineas = lista_textos($r['lineas'] ?? null, 3, 7, 90);
            if (!$lineas || count(array_unique($lineas)) < 3) {
                return null;
            }
            return $limpio + compact('lineas');

        case 'anomalia':
            $codigo = lista_textos($r['codigo'] ?? null, 3, 8, 90);
            $linea = $r['linea'] ?? null;
            if (!$codigo || !is_int($linea) || $linea < 1 || $linea > count($codigo)) {
                return null;
            }
            $correccion = texto_corto($r['correccion'] ?? null, 90) ?? '';
            // Si la "corrección" es la misma línea, no hay ningún error que encontrar.
            if ($correccion === trim($codigo[$linea - 1])) {
                return null;
            }
            return $limpio + compact('codigo', 'linea', 'correccion');

        default: // salida
            $codigo = lista_textos($r['codigo'] ?? null, 1, 10, 90);
            $opciones = lista_textos($r['opciones'] ?? null, 3, 4, 80, true);
            $correcta = $r['correcta'] ?? null;
            if (!$codigo || !$opciones || count($opciones) !== count(array_unique($opciones))
                || !is_int($correcta) || $correcta < 0 || $correcta >= count($opciones)) {
                return null;
            }
            return $limpio + compact('codigo', 'opciones', 'correcta');
    }
}

/* ------------------------------------------------------ Presentación segura */

/** Baraja evitando devolver el orden original. */
function barajar(array $lista): array
{
    $copia = $lista;
    $distintos = count(array_unique($lista)) > 1;
    do {
        shuffle($copia);
    } while ($distintos && $copia === $lista);
    return $copia;
}

/** Se baraja una sola vez en el servidor: ambos jugadores ven exactamente lo mismo. */
function preparar_reto(array $r): array
{
    if ($r['tipo'] === 'completar') {
        shuffle($r['fichas']);
    } elseif ($r['tipo'] === 'ordenar') {
        $r['mezcla'] = barajar($r['lineas']);
    } elseif ($r['tipo'] === 'salida') {
        $buena = $r['opciones'][$r['correcta']];
        shuffle($r['opciones']);
        $r['correcta'] = array_search($buena, $r['opciones'], true);
    }
    return $r;
}

/** Lo único que el navegador recibe mientras se juega: sin ninguna solución. */
function reto_publico(array $r): array
{
    $publico = [
        'tipo' => $r['tipo'], 'titulo' => $r['titulo'], 'consigna' => $r['consigna'], 'barajado' => true,
    ];
    if ($r['tipo'] === 'ordenar') {
        return $publico + ['lineas' => $r['mezcla']];
    }
    $publico['codigo'] = $r['codigo'];
    if ($r['tipo'] === 'completar') {
        $publico['fichas'] = $r['fichas'];
    }
    if ($r['tipo'] === 'salida') {
        $publico['opciones'] = $r['opciones'];
    }
    return $publico;
}

/* ------------------------------------------------------ Acceso directo */

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    if (PHP_SAPI === 'cli') {
        echo json_encode(generar_retos_arena(), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), "\n";
        exit;
    }
    ini_set('display_errors', '0');
    session_start();
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');

    if (!isset($_SESSION['usuario_id'])) {
        http_response_code(401);
        exit(json_encode(['ok' => false, 'error' => 'sesion']));
    }
    // Freno para no gastar la cuota de la API recargando esta dirección.
    if (time() - ($_SESSION['ia_diagnostico'] ?? 0) < 15) {
        http_response_code(429);
        exit(json_encode(['ok' => false, 'error' => 'espera']));
    }
    $_SESSION['ia_diagnostico'] = time();
    session_write_close();

    $lote = generar_retos_arena();
    exit(json_encode([
        'ok' => true,
        'fuente' => $lote['fuente'],
        'retos' => array_map('reto_publico', $lote['retos']),
    ], JSON_UNESCAPED_UNICODE));
}
