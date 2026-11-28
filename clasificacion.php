<?php
/** Ranking & Premios: podio 3D, tabla global por BP y bóveda de licencias IA. */
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header('Location: Navegaciones/login/login.php');
    exit();
}
require_once __DIR__ . '/api/clasificacion.php';
$pagina_actual = 'clasificacion';

$datos = null;
if ($db = abrir_bd()) {
    try {
        $datos = datos_clasificacion($db, (int) $_SESSION['usuario_id']);
    } catch (Throwable $e) {
        error_log('clasificacion: ' . $e->getMessage());
    }
    $db->close();
}
$json = fn($v) => json_encode($v, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP);
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Ranking &amp; Premios | ProgFundamentos</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <?php include __DIR__ . '/cabeza.php'; ?>
    <link rel="stylesheet" href="/AppCurso/home.css">
    <link rel="stylesheet" href="/AppCurso/estilos/rangos.css">
    <link rel="stylesheet" href="/AppCurso/estilos/clasificacion.css">
    <script src="/AppCurso/librerias/three.min.js" defer></script>
    <script type="module" src="/AppCurso/scripts/clasificacion.js"></script>
</head>
<body class="clasificacion" data-usuario="<?php echo (int) $_SESSION['usuario_id']; ?>">

    <?php include __DIR__ . '/encabezado.php'; ?>

    <main class="rk">
        <section class="rk-heroe glass-panel" aria-labelledby="rk-titulo">
            <header class="rk-cabeza">
                <div>
                    <span class="badge code-font">TEMPORADA ARENA 1V1</span>
                    <h1 id="rk-titulo">Ranking <span class="outline">&amp; Premios</span></h1>
                </div>
                <dl id="mis-datos" class="rk-mis-datos"></dl>
            </header>
            <div id="podio" class="podio">
                <canvas id="podio-canvas" aria-hidden="true"></canvas>
                <ol id="podio-nombres" class="podio-nombres" aria-label="Los tres primeros lugares" aria-live="polite"></ol>
            </div>
            <p class="rk-pista"><i class="ri-drag-move-2-line" aria-hidden="true"></i> Arrastra para girar el podio</p>
        </section>

        <p id="rk-aviso" class="rk-aviso glass-panel" role="status" <?php echo $datos ? 'hidden' : ''; ?>>
            No se pudo leer la clasificación. Se reintentará en unos segundos.</p>

        <div class="rk-cuerpo">
            <section class="rk-tabla glass-panel" aria-labelledby="tabla-titulo">
                <div class="rk-seccion-cabeza">
                    <h2 id="tabla-titulo"><i class="ri-bar-chart-box-line" aria-hidden="true"></i> Clasificación global</h2>
                    <span id="total-jugadores" class="code-font"></span>
                </div>
                <div class="rk-desplazable">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">#</th><th scope="col">Rango</th><th scope="col">Jugador</th>
                                <th scope="col" class="col-id">ID</th><th scope="col" class="num">Victorias</th><th scope="col" class="num">BP</th>
                            </tr>
                        </thead>
                        <tbody id="tabla-cuerpo"></tbody>
                    </table>
                </div>
                <ul class="rk-rangos" aria-label="Puntos de Batalla de cada rango">
                    <?php foreach (array_reverse(RANGOS) as $r): ?>
                        <li class="insignia <?php echo $r['clave']; ?>"><i class="ri-shield-star-fill" aria-hidden="true"></i><?php echo $r['nombre']; ?> <small><?php echo number_format($r['desde']); ?>+</small></li>
                    <?php endforeach; ?>
                </ul>
            </section>

            <section class="rk-boveda" aria-labelledby="boveda-titulo">
                <div class="rk-seccion-cabeza">
                    <h2 id="boveda-titulo"><i class="ri-safe-2-line" aria-hidden="true"></i> Bóveda de licencias IA</h2>
                </div>
                <p class="rk-regla glass-panel">
                    <i class="ri-sword-fill" aria-hidden="true"></i>
                    <span>Se canjea <strong>únicamente con Puntos de Batalla (BP)</strong> ganados en la Arena 1v1.
                    <strong>La XP de mapa no es válida aquí.</strong> Canjear resta BP y puede cambiar tu posición.</span>
                </p>
                <div class="rk-licencias">
                    <?php foreach (LICENCIAS as $clave => $l): ?>
                        <article class="licencia glass-panel <?php echo $clave; ?>" data-licencia="<?php echo $clave; ?>">
                            <header>
                                <span class="licencia-icono"><i class="<?php echo $l['icono']; ?>" aria-hidden="true"></i></span>
                                <div>
                                    <h3><?php echo $l['nombre']; ?></h3>
                                    <small><?php echo $l['proveedor']; ?></small>
                                </div>
                                <b class="licencia-costo code-font"><?php echo number_format($l['costo']); ?> BP</b>
                            </header>
                            <div class="licencia-barra" role="progressbar" aria-label="Avance hacia <?php echo $l['nombre']; ?>" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
                            <p class="licencia-avance code-font"></p>
                            <button type="button" class="btn-action primary" disabled><i class="ri-gift-2-line" aria-hidden="true"></i> Canjear Licencia</button>
                        </article>
                    <?php endforeach; ?>
                </div>
                <div id="mis-canjes" class="rk-canjes glass-panel" hidden>
                    <h3><i class="ri-receipt-line" aria-hidden="true"></i> Mis comprobantes</h3>
                    <ul></ul>
                </div>
            </section>
        </div>
    </main>

    <dialog id="dialogo" class="rk-dialogo" aria-labelledby="dialogo-titulo"></dialog>

    <?php include __DIR__ . '/pie-pagina.php'; ?>

    <script type="application/json" id="rk-datos"><?php echo $json($datos); ?></script>
    <script type="application/json" id="rk-catalogo"><?php echo $json(['licencias' => LICENCIAS, 'rangos' => RANGOS]); ?></script>
</body>
</html>
