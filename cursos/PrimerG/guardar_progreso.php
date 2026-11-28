<?php
/**
 * Sincronización de progreso de los Núcleos de Lógica (Primer Grado).
 *
 *   GET  -> estado guardado del usuario en sesión.
 *   POST -> JSON { usuario_id, completados:[{isla,reto,intentos,ts}], dias:["AAAA-MM-DD"] }
 *
 * Es idempotente: reenviar la misma cola no duplica registros.
 * La XP y la racha se calculan a partir de estos datos.
 */
ini_set('display_errors', '0');
session_start();

function responder(int $codigo, array $datos): void
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

if (!isset($_SESSION['usuario_id'])) {
    responder(401, ['ok' => false, 'error' => 'sesion']);
}

$usuario_id    = (int) $_SESSION['usuario_id'];
$nombre_alumno = trim(
    ($_SESSION['usuario_nombre'] ?? '') . ' ' .
    ($_SESSION['usuario_paterno'] ?? '') . ' ' .
    ($_SESSION['usuario_materno'] ?? '')
);
session_write_close();

$metodo = $_SERVER['REQUEST_METHOD'];
if ($metodo !== 'GET' && $metodo !== 'POST') {
    responder(405, ['ok' => false, 'error' => 'metodo']);
}

require __DIR__ . '/motor/catalogo.php';
const GRADO = 1;

/** Lee todo el progreso del usuario: ["isla-reto" => intentos] y días activos. */
function leer_estado(mysqli $db, int $usuario_id): array
{
    $completados = [];
    $grado = GRADO;
    $q = $db->prepare('SELECT isla_id, juego_id, intentos FROM progreso_usuario WHERE usuario_id = ? AND grado = ?');
    $q->bind_param('ii', $usuario_id, $grado);
    $q->execute();
    foreach ($q->get_result() as $f) {
        $completados[$f['isla_id'] . '-' . $f['juego_id']] = (int) $f['intentos'];
    }

    $dias = [];
    $q = $db->prepare('SELECT dia FROM actividad_diaria WHERE usuario_id = ? ORDER BY dia DESC LIMIT 400');
    $q->bind_param('i', $usuario_id);
    $q->execute();
    foreach ($q->get_result() as $f) {
        $dias[] = $f['dia'];
    }

    return ['completados' => (object) $completados, 'dias' => $dias];
}

/** Acepta fechas reales de los últimos 60 días (margen de 1 día por zona horaria). */
function dia_valido($dia): bool
{
    if (!is_string($dia) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $dia, $m)) {
        return false;
    }
    if (!checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
        return false;
    }
    return $dia >= gmdate('Y-m-d', time() - 60 * 86400) && $dia <= gmdate('Y-m-d', time() + 86400);
}

try {
    ob_start();                 // conexion.php imprime HTML si falla
    require __DIR__ . '/../../conexion.php';
    ob_end_clean();
    $conexion->set_charset('utf8mb4');

    $rechazados = [];

    if ($metodo === 'POST') {
        // Exigir JSON impide envíos desde formularios de otros sitios (CSRF).
        if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
            responder(415, ['ok' => false, 'error' => 'formato']);
        }
        $entrada = json_decode((string) file_get_contents('php://input'), true);
        if (!is_array($entrada)) {
            responder(400, ['ok' => false, 'error' => 'json']);
        }
        if ((int) ($entrada['usuario_id'] ?? 0) !== $usuario_id) {
            responder(409, ['ok' => false, 'error' => 'usuario']);
        }

        $catalogo = [];
        foreach (cargar_catalogo() as $isla) {
            $catalogo[$isla['id']] = $isla;
        }

        $estado = (array) leer_estado($conexion, $usuario_id)['completados'];

        $envios = array_slice(array_filter((array) ($entrada['completados'] ?? []), 'is_array'), 0, 200);
        usort($envios, fn($a, $b) =>
            [(int) ($a['isla'] ?? 0), (int) ($a['reto'] ?? 0)] <=> [(int) ($b['isla'] ?? 0), (int) ($b['reto'] ?? 0)]);

        $insertar = $conexion->prepare(
            'INSERT INTO progreso_usuario
               (usuario_id, nombre_alumno, grado, isla_id, nombre_isla, juego_id, nombre_juego, intentos, fecha_completado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, FROM_UNIXTIME(?))
             ON DUPLICATE KEY UPDATE id = id'
        );

        foreach ($envios as $envio) {
            $isla  = (int) ($envio['isla'] ?? 0);
            $reto  = (int) ($envio['reto'] ?? 0);
            $clave = "$isla-$reto";
            if (isset($estado[$clave])) {
                continue;
            }

            $titulos = array_column($catalogo[$isla]['retos'] ?? [], 'titulo', 'id');

            // Orden obligatorio: reto anterior hecho, o isla anterior completa.
            $permitido = isset($titulos[$reto]);
            if ($permitido) {
                $ids = array_keys($titulos);
                $pos = array_search($reto, $ids, true);
                if ($pos > 0) {
                    $permitido = isset($estado["$isla-{$ids[$pos - 1]}"]);
                } elseif ($isla > 1) {
                    $previos = $catalogo[$isla - 1]['retos'] ?? [];
                    $permitido = count($previos) > 0;
                    foreach ($previos as $p) {
                        $permitido = $permitido && isset($estado[($isla - 1) . '-' . $p['id']]);
                    }
                }
            }
            if (!$permitido) {
                $rechazados[] = $clave;
                continue;
            }

            $intentos     = max(1, min(99, (int) ($envio['intentos'] ?? 1)));
            $ahora        = time();
            $ts           = max($ahora - 60 * 86400, min($ahora, (int) ($envio['ts'] ?? $ahora)));
            $grado        = GRADO;
            $alumno       = mb_substr($nombre_alumno, 0, 100);
            $nombre_isla  = mb_substr("Isla $isla - {$catalogo[$isla]['titulo']}", 0, 100);
            $nombre_juego = mb_substr($titulos[$reto], 0, 100);

            $insertar->bind_param('isiisisii', $usuario_id, $alumno, $grado, $isla, $nombre_isla,
                                  $reto, $nombre_juego, $intentos, $ts);
            $insertar->execute();
            $estado[$clave] = $intentos;
        }

        $marcar = $conexion->prepare('INSERT IGNORE INTO actividad_diaria (usuario_id, dia) VALUES (?, ?)');
        foreach (array_slice((array) ($entrada['dias'] ?? []), 0, 100) as $dia) {
            if (dia_valido($dia)) {
                $marcar->bind_param('is', $usuario_id, $dia);
                $marcar->execute();
            }
        }
    }

    responder(200, ['ok' => true, 'usuario_id' => $usuario_id, 'rechazados' => $rechazados]
                   + leer_estado($conexion, $usuario_id));
} catch (Throwable $e) {
    if (ob_get_level() > 0) {
        ob_end_clean();
    }
    error_log('guardar_progreso: ' . $e->getMessage());
    responder(503, ['ok' => false, 'error' => 'base_de_datos']);
}
