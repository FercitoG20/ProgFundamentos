<?php
/**
 * Clasificación por Puntos de Batalla (BP) y bóveda de canje de licencias.
 *
 *   GET  api/clasificacion.php                 podio, tabla, mi posición y mis canjes
 *   POST api/clasificacion.php?accion=canjear  JSON { usuario_id, licencia, solicitud }
 *
 * clasificacion.php lo incluye como librería para pintar la primera carga.
 * El precio y el saldo los decide siempre el servidor. La XP de mapa no interviene.
 */
require_once __DIR__ . '/../jugador.php';

const FILAS_TABLA = 100;

class CanjeRechazado extends RuntimeException
{
}

/** Todos los jugadores ordenados: BP, luego victorias, luego antigüedad. */
function datos_clasificacion(mysqli $db, int $yo): array
{
    $filas = $db->query("SELECT u.id, u.username, u.player_id, u.puntos_batalla AS bp, COALESCE(v.victorias, 0) AS victorias
        FROM usuarios u
        LEFT JOIN (SELECT usuario_id, COUNT(*) AS victorias FROM xp_arena WHERE resultado = 'victoria' GROUP BY usuario_id) v
               ON v.usuario_id = u.id
        ORDER BY bp DESC, victorias DESC, u.id")->fetch_all(MYSQLI_ASSOC);

    $tabla = [];
    $mio = null;
    foreach ($filas as $i => $f) {
        $fila = [
            'posicion' => $i + 1,
            'username' => $f['username'],
            'player_id' => $f['player_id'],
            'bp' => (int) $f['bp'],
            'victorias' => (int) $f['victorias'],
            'rango' => rango_de((int) $f['bp'])['clave'],
            'yo' => (int) $f['id'] === $yo,
        ];
        if ($fila['yo']) {
            $mio = $fila;
        }
        // La fila propia siempre se envía, aunque quede fuera del corte.
        if ($i < FILAS_TABLA || $fila['yo']) {
            $tabla[] = $fila;
        }
    }

    $q = $db->prepare('SELECT folio, licencia, nombre, costo_bp, saldo_bp, estado, UNIX_TIMESTAMP(fecha) AS fecha
                       FROM canjes_licencias WHERE usuario_id = ? ORDER BY id DESC LIMIT 50');
    $q->execute([$yo]);

    return [
        'jugadores' => count($filas),
        'podio' => array_slice($tabla, 0, 3),
        'tabla' => $tabla,
        'yo' => $mio,
        'canjes' => array_map('comprobante', $q->get_result()->fetch_all(MYSQLI_ASSOC)),
    ];
}

function comprobante(array $f): array
{
    return [
        'folio' => $f['folio'], 'licencia' => $f['licencia'], 'nombre' => $f['nombre'],
        'costo' => (int) $f['costo_bp'], 'saldo' => (int) $f['saldo_bp'],
        'estado' => $f['estado'], 'fecha' => (int) $f['fecha'],
    ];
}

/**
 * Descuenta BP y registra el canje en una sola transacción.
 * Repetir la misma "solicitud" (doble toque, reintento sin red) devuelve el mismo folio sin cobrar.
 */
function canjear_licencia(mysqli $db, int $yo, string $clave, string $solicitud): array
{
    $licencia = LICENCIAS[$clave] ?? null;
    if (!$licencia) {
        throw new CanjeRechazado('licencia');
    }
    if (!preg_match('/^[a-f0-9]{32}$/D', $solicitud)) {
        throw new CanjeRechazado('solicitud');
    }
    $leer = function () use ($db, $yo, $solicitud) {
        $q = $db->prepare('SELECT folio, licencia, nombre, costo_bp, saldo_bp, estado, UNIX_TIMESTAMP(fecha) AS fecha
                           FROM canjes_licencias WHERE usuario_id = ? AND solicitud = ?');
        $q->execute([$yo, $solicitud]);
        return $q->get_result()->fetch_assoc();
    };

    $db->begin_transaction();
    try {
        // El bloqueo de la fila pone en fila india los canjes y premios del mismo jugador.
        $q = $db->prepare('SELECT puntos_batalla FROM usuarios WHERE id = ? FOR UPDATE');
        $q->execute([$yo]);
        $saldo = $q->get_result()->fetch_assoc()['puntos_batalla'] ?? null;
        if ($saldo === null) {
            throw new CanjeRechazado('sesion');
        }
        if ($previo = $leer()) {
            $db->commit();
            if ($previo['licencia'] !== $clave) {
                throw new CanjeRechazado('solicitud');
            }
            return comprobante($previo);
        }
        $costo = $licencia['costo'];
        $cobro = $db->prepare('UPDATE usuarios SET puntos_batalla = puntos_batalla - ? WHERE id = ? AND puntos_batalla >= ?');
        $cobro->execute([$costo, $yo, $costo]);
        if ($cobro->affected_rows !== 1) {
            throw new CanjeRechazado('saldo');
        }
        $folio = 'PF-' . date('Ymd') . '-' . strtoupper(bin2hex(random_bytes(5)));
        $db->prepare('INSERT INTO canjes_licencias (folio, usuario_id, licencia, nombre, costo_bp, saldo_bp, solicitud)
                      VALUES (?, ?, ?, ?, ?, ?, ?)')
           ->execute([$folio, $yo, $clave, $licencia['nombre'], $costo, (int) $saldo - $costo, $solicitud]);
        $canje = $leer();
        $db->commit();
        return comprobante($canje);
    } catch (Throwable $e) {
        $db->rollback();
        throw $e;
    }
}

/* ------------------------------------------------------ Acceso directo */

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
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
    $yo = (int) $_SESSION['usuario_id'];
    session_write_close();

    $metodo = $_SERVER['REQUEST_METHOD'];
    $accion = (string) ($_GET['accion'] ?? 'ranking');
    if (!($metodo === 'GET' && $accion === 'ranking') && !($metodo === 'POST' && $accion === 'canjear')) {
        responder(405, ['ok' => false, 'error' => 'metodo']);
    }

    $entrada = [];
    if ($metodo === 'POST') {
        // Exigir JSON impide envíos desde formularios de otros sitios (CSRF).
        if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) {
            responder(415, ['ok' => false, 'error' => 'formato']);
        }
        $entrada = json_decode((string) file_get_contents('php://input', false, null, 0, 2000), true);
        if (!is_array($entrada)) {
            responder(400, ['ok' => false, 'error' => 'json']);
        }
        if ((int) ($entrada['usuario_id'] ?? 0) !== $yo) {
            responder(409, ['ok' => false, 'error' => 'usuario']);
        }
    }

    try {
        $db = abrir_bd() ?? throw new RuntimeException('sin base de datos');
        $db->query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
        $extra = [];
        if ($metodo === 'POST') {
            $texto = fn(string $k) => is_string($entrada[$k] ?? null) ? $entrada[$k] : '';
            $extra['comprobante'] = canjear_licencia($db, $yo, $texto('licencia'), $texto('solicitud'));
        }
        responder(200, ['ok' => true, 'usuario_id' => $yo] + $extra + datos_clasificacion($db, $yo));
    } catch (CanjeRechazado $e) {
        responder(409, ['ok' => false, 'error' => $e->getMessage()]);
    } catch (Throwable $e) {
        error_log('clasificacion: ' . $e->getMessage());
        responder(503, ['ok' => false, 'error' => 'base_de_datos']);
    }
}
