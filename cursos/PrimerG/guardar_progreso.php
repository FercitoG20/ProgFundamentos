<?php
/**
 * Sincronización de progreso de los tres grados: guardar_progreso.php?grado=N (sin él, 1er Grado).
 *
 *   GET  -> estado guardado del usuario en sesión.
 *   POST -> JSON { usuario_id, completados:[{isla,reto,intentos,ts}], dias:["AAAA-MM-DD"] }
 *
 * 2do y 3er Grado solo aceptan avances si el alumno ya tiene la XP de mapa que los abre.
 *
 * Es idempotente: reenviar la misma cola no duplica registros.
 * La XP y la racha se calculan a partir de estos datos.
 * La Arena 1v1 no suma XP de mapa: otorga Puntos de Batalla (ver api/arena.php).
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
require __DIR__ . '/../../jugador.php';

$grado = filter_var($_GET['grado'] ?? 1, FILTER_VALIDATE_INT);
if (!isset(GRADOS[$grado])) {
    responder(400, ['ok' => false, 'error' => 'grado']);
}

/** Lee el progreso del usuario en un grado (["isla-reto" => intentos]), sus días activos y la XP por grado. */
function leer_estado(mysqli $db, int $usuario_id, int $grado): array
{
    $completados = [];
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

    return ['completados' => (object) $completados, 'dias' => $dias,
            'xp_grados' => (object) xp_por_grado($db, $usuario_id)];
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

        if (isset(XP_REQUISITO[$grado]) && !grado_abierto($grado, xp_mapa($conexion, $usuario_id))) {
            responder(403, ['ok' => false, 'error' => 'grado_bloqueado']);
        }

        $catalogo = [];
        foreach (cargar_catalogo($grado) as $isla) {
            $catalogo[$isla['id']] = $isla;
        }

        $estado = (array) leer_estado($conexion, $usuario_id, $grado)['completados'];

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
            $alumno       = mb_substr($nombre_alumno, 0, 100);
            // En 2do y 3er Grado el sector indica el grado: las estadísticas no mezclan islas homónimas.
            $prefijo      = $grado > 1 ? "G$grado · " : '';
            $nombre_isla  = mb_substr("{$prefijo}Isla $isla - {$catalogo[$isla]['titulo']}", 0, 100);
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
                   + leer_estado($conexion, $usuario_id, $grado));
} catch (Throwable $e) {
    if (ob_get_level() > 0) {
        ob_end_clean();
    }
    error_log('guardar_progreso: ' . $e->getMessage());
    responder(503, ['ok' => false, 'error' => 'base_de_datos']);
}
