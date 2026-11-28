<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/jugador.php';
$pagina_actual = $pagina_actual ?? '';
$enlaces = [
    'home'         => ['/AppCurso/home.php', 'Inicio'],
    'temario'      => ['/AppCurso/Navegaciones/temario/temario.php', 'Temario'],
    'proyectos'    => ['/AppCurso/Navegaciones/proyectos/proyectos.php', 'Proyectos'],
    'estadisticas' => ['/AppCurso/Navegaciones/estadisticas/estadisticas.php', 'Estadísticas'],
    'clasificacion' => ['/AppCurso/clasificacion.php', 'Clasificación'],
    'contacto'     => ['/AppCurso/Navegaciones/contacto/contacto.php', 'Contacto'],
];
$nombre_barra = isset($_SESSION['usuario_nombre']) ? trim(
    $_SESSION['usuario_nombre'] . ' ' .
    ($_SESSION['usuario_paterno'] ?? '') . ' ' .
    ($_SESSION['usuario_materno'] ?? '')
) : '';
// Identidad pública que el alumno comparte para que lo reten.
$jugador = perfil_jugador();
$chip_jugador = '';
if ($jugador) {
    $arroba = htmlspecialchars('@' . $jugador['username']);
    $codigo = htmlspecialchars($jugador['player_id']);
    $chip_jugador = '<button type="button" class="id-jugador" data-copiar="' . "$arroba $codigo" . '"'
        . ' title="Copiar para compartir" aria-label="Copiar tu usuario ' . "$arroba $codigo" . '">'
        . "<span class=\"id-arroba\">$arroba</span><b>$codigo</b><i class=\"ri-file-copy-line\" aria-hidden=\"true\"></i></button>";
}
?>
<link rel="stylesheet" href="/AppCurso/estilos/estado-red.css">
<script type="module" src="/AppCurso/scripts/estado-red.js"></script>
<script src="/AppCurso/scripts/navegacion.js" defer></script>
<?php if (isset($_SESSION['usuario_id'])): ?>
<link rel="stylesheet" href="/AppCurso/estilos/arena-presencia.css">
<script type="module" src="/AppCurso/scripts/arena-presencia.js"></script>
<?php endif; ?>
<nav class="navbar glass-panel" aria-label="Principal">
    <a class="brand" href="/AppCurso/home.php" aria-label="ProgFundamentos, inicio">
        <img class="brand-mark" src="/AppCurso/imagenes/iconos/icon-192.png" alt="" width="40" height="40">
        <span class="main-title">PROG<span class="highlight">FUNDAMENTOS</span></span>
    </a>

    <div class="nav-user" title="<?php echo htmlspecialchars($nombre_barra); ?>">
        <span class="nav-user-nombre"><?php echo htmlspecialchars($nombre_barra); ?></span>
        <?php echo $chip_jugador; ?>
    </div>

    <div id="estado-red" class="estado-red" role="status" hidden
         data-usuario="<?php echo (int) ($_SESSION['usuario_id'] ?? 0); ?>"></div>

    <?php if (isset($_SESSION['usuario_id'])): ?>
        <button type="button" id="arena-boton" class="arena-boton" title="Arena 1v1"
                aria-haspopup="dialog" aria-expanded="false" aria-controls="arena-panel" aria-label="Arena 1v1"
                data-usuario="<?php echo (int) $_SESSION['usuario_id']; ?>">
            <i class="ri-sword-line" aria-hidden="true"></i>
            <span class="arena-boton-texto">Arena 1v1</span>
            <span class="arena-badge vacio" aria-hidden="true">● <b>0</b></span>
        </button>
    <?php endif; ?>

    <button type="button" class="mobile-menu-btn" id="mobile-menu-btn"
            aria-label="Abrir menú" aria-expanded="false" aria-controls="nav-menu">
        <i class="ri-menu-line" aria-hidden="true"></i>
    </button>

    <div class="nav-menu" id="nav-menu">
        <span class="nav-menu-usuario"><?php echo htmlspecialchars($nombre_barra); ?></span>
        <?php if ($chip_jugador): ?><div class="nav-menu-id"><?php echo $chip_jugador; ?></div><?php endif; ?>
        <?php foreach ($enlaces as $clave => [$ruta, $texto]): ?>
            <a href="<?php echo $ruta; ?>" class="nav-link<?php echo $pagina_actual === $clave ? ' active-page' : ''; ?>"<?php echo $pagina_actual === $clave ? ' aria-current="page"' : ''; ?>><?php echo $texto; ?></a>
        <?php endforeach; ?>

        <button type="button" class="btn-theme" data-cambiar-tema>
            <i class="ri-sun-line" aria-hidden="true"></i><span>Modo claro</span>
        </button>

        <?php if (isset($_SESSION['usuario_nombre'])): ?>
            <a href="/AppCurso/Navegaciones/login/logout.php" class="btn-action salir">
                <i class="ri-logout-box-r-line" aria-hidden="true"></i> Salir
            </a>
        <?php else: ?>
            <a href="/AppCurso/Navegaciones/login/login.php" class="btn-action primary">
                <i class="ri-login-box-line" aria-hidden="true"></i> Entrar
            </a>
        <?php endif; ?>
    </div>
</nav>
