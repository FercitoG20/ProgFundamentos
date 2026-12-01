<?php
/**
 * Reglas compartidas del jugador: identidad pública, las dos economías y los candados de grado.
 *
 *   XP de mapa  sale SOLO de los núcleos resueltos (en los tres grados) y desbloquea 2do y 3er Grado.
 *   BP          salen SOLO de la Arena 1v1 y son lo único que sirve para canjear licencias.
 *
 * Este archivo solo define constantes y funciones.
 */

/** XP de mapa para abrir cada grado. Completar los 50 núcleos da al menos 500. */
const XP_REQUISITO = [2 => 300, 3 => 500];
// Deben coincidir con motor/progreso.js.
const XP_POR_RETO = 10;
const XP_PRIMER_INTENTO = 5;

// Reglas de la Arena 1v1: las aplica api/arena.php y las explica la portada.
const SEGUNDOS_ONLINE = 20;      // en línea = actividad en este margen
const DURACION_SEGUNDOS = 60;
const TOTAL_RETOS = 3;
// Puntos de Batalla (BP): economía aparte de la XP de mapa. "derrota" premia haber participado.
const BP_ARENA = ['victoria' => 50, 'empate' => 20, 'derrota' => 5];

/** De mayor a menor: el rango es el primero cuyo mínimo alcanzan los BP. */
const RANGOS = [
    ['clave' => 'diamante', 'nombre' => 'Diamante', 'desde' => 2000],
    ['clave' => 'platino',  'nombre' => 'Platino',  'desde' => 1000],
    ['clave' => 'oro',      'nombre' => 'Oro',      'desde' => 500],
    ['clave' => 'plata',    'nombre' => 'Plata',    'desde' => 200],
    ['clave' => 'bronce',   'nombre' => 'Bronce',   'desde' => 0],
];

/** Catálogo de la bóveda. El precio que vale es siempre el de aquí, nunca el del navegador. */
const LICENCIAS = [
    'claude_pro'   => ['nombre' => 'Claude Pro (1 Mes)',             'proveedor' => 'Anthropic', 'costo' => 1500, 'icono' => 'ri-sparkling-2-fill'],
    'chatgpt_plus' => ['nombre' => 'ChatGPT Plus (1 Mes)',           'proveedor' => 'OpenAI',    'costo' => 1500, 'icono' => 'ri-openai-fill'],
    'gemini_pro'   => ['nombre' => 'Gemini Advanced / Pro (1 Mes)',  'proveedor' => 'Google',    'costo' => 1200, 'icono' => 'ri-shining-2-fill'],
];

function rango_de(int $bp): array
{
    foreach (RANGOS as $rango) {
        if ($bp >= $rango['desde']) {
            return $rango;
        }
    }
    return RANGOS[count(RANGOS) - 1];
}

/** Conexión propia que no ensucia la página: devuelve null si la base no responde. */
function abrir_bd(): ?mysqli
{
    ob_start();                 // conexion.php imprime HTML si falla
    try {
        require __DIR__ . '/conexion.php';
        $conexion->set_charset('utf8mb4');
        return $conexion;
    } catch (Throwable $e) {
        error_log('bd: ' . $e->getMessage());
        return null;
    } finally {
        ob_end_clean();
    }
}

/** XP de mapa de cada grado ([grado => xp]), solo con el progreso guardado en el servidor. */
function xp_por_grado(mysqli $db, int $usuario): array
{
    $q = $db->prepare('SELECT grado, SUM(? + IF(intentos = 1, ?, 0)) AS xp
                       FROM progreso_usuario WHERE usuario_id = ? AND grado IN (1, 2, 3) GROUP BY grado');
    $q->execute([XP_POR_RETO, XP_PRIMER_INTENTO, $usuario]);
    $xp = [1 => 0, 2 => 0, 3 => 0];
    foreach ($q->get_result() as $f) {
        $xp[(int) $f['grado']] = (int) $f['xp'];
    }
    return $xp;
}

/** XP de mapa total: la de los tres grados. */
function xp_mapa(mysqli $db, int $usuario): int
{
    return array_sum(xp_por_grado($db, $usuario));
}

/** XP del alumno en sesión; null sin sesión o si la base no responde. */
function xp_de_sesion(): ?int
{
    if (!isset($_SESSION['usuario_id']) || !($db = abrir_bd())) {
        return null;
    }
    try {
        return xp_mapa($db, (int) $_SESSION['usuario_id']);
    } catch (Throwable $e) {
        error_log('xp: ' . $e->getMessage());
        return null;
    } finally {
        $db->close();
    }
}

/** @username y #PF-XXXX del alumno en sesión. Se consultan una vez y quedan en la sesión. */
function perfil_jugador(): ?array
{
    $id = (int) ($_SESSION['usuario_id'] ?? 0);
    if (!$id) {
        return null;
    }
    if (($_SESSION['jugador']['id'] ?? 0) === $id) {
        return $_SESSION['jugador'];
    }
    if (!($db = abrir_bd())) {
        return null;
    }
    try {
        $q = $db->prepare('SELECT username, player_id FROM usuarios WHERE id = ?');
        $q->execute([$id]);
        $f = $q->get_result()->fetch_assoc();
        return $f ? $_SESSION['jugador'] = ['id' => $id] + $f : null;
    } catch (Throwable $e) {
        error_log('perfil: ' . $e->getMessage());
        return null;
    } finally {
        $db->close();
    }
}

/** Candado visible de un grado (home y temario). $xp = null: visitante sin sesión. */
function html_requisito(int $grado, ?int $xp): string
{
    $meta = XP_REQUISITO[$grado];
    $abierto = $xp !== null && $xp >= $meta;
    $avance = $xp === null ? 0 : min(100, (int) floor($xp * 100 / $meta));
    $texto = $abierto ? "Desbloqueado · $meta XP de mapa superados"
        : ($xp === null ? (isset($_SESSION['usuario_id']) ? "Requiere $meta XP de mapa" : "Requiere $meta XP de mapa · inicia sesión")
        : "Requiere $meta XP de mapa · te faltan " . ($meta - $xp));
    $valor = $xp === null ? '' : '<b class="code-font">' . min($xp, $meta) . " / $meta XP</b>";

    return '<div class="requisito' . ($abierto ? ' abierto' : '') . '">'
        . '<p><i class="' . ($abierto ? 'ri-lock-unlock-line' : 'ri-lock-2-line') . '" aria-hidden="true"></i><span>' . $texto . '</span>' . $valor . '</p>'
        . '<div class="requisito-barra" role="progressbar" aria-label="XP para ' . $grado . 'º grado" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' . $avance . '">'
        . '<span style="width:' . $avance . '%"></span></div></div>';
}

function grado_abierto(int $grado, ?int $xp): bool
{
    return !isset(XP_REQUISITO[$grado]) || ($xp !== null && $xp >= XP_REQUISITO[$grado]);
}

/** Guardia de servidor para las entradas de 2do y 3er Grado: no basta con ocultar el botón. */
function exigir_grado(int $grado): void
{
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    if (!isset($_SESSION['usuario_id'])) {
        header('Location: /AppCurso/Navegaciones/login/login.php');
        exit;
    }
    if (!grado_abierto($grado, xp_de_sesion())) {
        header("Location: /AppCurso/Navegaciones/temario/temario.php?bloqueado=$grado");
        exit;
    }
}
