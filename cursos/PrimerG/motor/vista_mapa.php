<?php
/**
 * Mapa 3D de un grado. Lo incluyen mapa1.php, mapa2.php y mapa3.php con $grado definido.
 */
require __DIR__ . '/acceso.php';
$g = GRADOS[$grado];
$motor = '/AppCurso/cursos/PrimerG';
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Mapa <?php echo $grado; ?> · <?php echo $g['nombre']; ?> | ProgFundamentos</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <?php include __DIR__ . '/../../../cabeza.php'; ?>
    <link rel="stylesheet" href="<?php echo $motor; ?>/motor/motor.css">
    <link rel="stylesheet" href="<?php echo $motor; ?>/mapa1.css">
    <script src="/AppCurso/librerias/three.min.js" defer></script>
    <script src="/AppCurso/librerias/OrbitControls.js" defer></script>
    <script type="module" src="<?php echo $motor; ?>/mapa1.js"></script>
</head>
<body class="app mapa"<?php echo atributos_grado($grado); ?>>

    <?php include __DIR__ . '/../../../encabezado.php'; ?>

    <main class="mapa-cuerpo">
        <!-- Escenario 3D: el mismo en escritorio y teléfono -->
        <section id="escenario" class="escenario" aria-hidden="true">
            <canvas id="map-canvas"></canvas>
            <div id="etiquetas" class="capa-etiquetas"></div>
        </section>

        <div class="mapa-info">
            <h1 class="escenario-sello"><i class="ri-route-line" aria-hidden="true"></i> <?php echo "{$g['ordinal']} · {$g['nombre']}"; ?></h1>
            <div class="marcadores">
                <span title="Racha diaria"><i class="ri-fire-fill" aria-hidden="true"></i><b id="racha">0</b></span>
                <span title="Experiencia"><b id="xp">0</b> XP</span>
            </div>
        </div>

        <!-- Esquina superior derecha del mapa -->
        <div class="mapa-herramientas">
            <button id="reset-view-button" class="btn-icono" type="button" title="Vista general" aria-label="Vista general">
                <i class="ri-focus-3-line" aria-hidden="true"></i><span>Vista general</span>
            </button>
            <button id="btn-mostrar-ruta" class="btn-mostrar-ruta panel" type="button" aria-controls="panel-ruta" aria-expanded="false"
                    title="Desplegar la ruta de aprendizaje" hidden>
                <i class="ri-route-line" aria-hidden="true"></i> Desplegar <b id="ruta-avance">0%</b>
            </button>
        </div>

        <aside id="panel-ruta" class="mapa-panel panel" aria-label="Ruta de aprendizaje">
            <div class="panel-cabeza">
                <h2>Ruta de aprendizaje</h2>
                <button id="btn-ocultar-ruta" class="btn-ocultar" type="button" aria-controls="panel-ruta" aria-expanded="true"
                        aria-label="Ocultar la ruta de aprendizaje" title="Ocultar la ruta">
                    <span>Ocultar</span>
                    <i class="ri-arrow-right-s-line al-lado" aria-hidden="true"></i>
                    <i class="ri-arrow-down-s-line abajo" aria-hidden="true"></i>
                </button>
                <div class="avance" title="Tu progreso en el <?php echo $g['ordinal']; ?>">
                    <div class="avance-pista"><div id="avance-relleno"></div></div>
                    <span id="avance-texto">0%</span>
                </div>
                <p id="estado-sync" class="estado-sync"></p>
            </div>
            <ol id="ruta" class="ruta"></ol>
        </aside>

        <!-- Cajón con los niveles de la isla elegida -->
        <aside id="cajon" class="cajon" role="dialog" aria-labelledby="cajon-titulo" hidden></aside>
    </main>

    <?php include __DIR__ . '/../../../pie-pagina.php'; ?>

    <script type="application/json" id="catalogo"><?php echo json_para_html(cargar_catalogo($grado)); ?></script>
</body>
</html>
