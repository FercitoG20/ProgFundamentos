<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/jugador.php';
$pagina_actual = 'home';
$xp = xp_de_sesion();
?>
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ProgFundamentos | Inicio</title>
  <link rel="manifest" href="/AppCurso/manifest.json">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black">
  <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
  <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
  <?php include __DIR__ . '/cabeza.php'; ?>
  <link rel="stylesheet" href="home.css">
</head>
<body>
<div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>

<?php include 'encabezado.php'; ?>

<main>
    <section id="hero" class="hero">
        <div class="hero-grid">
            <div class="hero-content hero-glass-card glass-panel anim-on-scroll">
                <span class="badge code-font">&lt; INGENIERÍA EN SOFTWARE /&gt;</span>
                <h1>Desbloquea tu</h1>
                <h1 class="outline">Futuro Digital.</h1>
                <p>Una aventura de 3 años diseñada para convertir tu curiosidad en una carrera profesional. Domina la lógica, la estructura y la creación de código desde cero.</p>
                <div>
                    <a href="#cursos" class="btn-action primary scroll-to">
                        Comenzar Aventura <i class="ri-rocket-line"></i>
                    </a>
                </div>
            </div>

            <div class="hero-visual anim-on-scroll" style="animation-delay: 0.2s;">
                <div class="glass-panel visual-container">
                    <canvas id="constellation-canvas"></canvas>
                </div>
            </div>
        </div>

        <div id="hero-gif-carousel" class="anim-on-scroll" style="animation-delay: 0.4s;">
            <div class="gif-container small"><img src="gifs/gif1.gif" alt="Animación 1"></div>
            <div class="gif-container large"><img src="gifs/gif2.gif" alt="Animación 2"></div>
            <div class="gif-container large"><img src="gifs/gif3.gif" alt="Animación 3"></div>
            <div class="gif-container small"><img src="gifs/gif4.gif" alt="Animación 4"></div>
        </div>
    </section>

    <section id="cursos" class="section-container">
        <h2 class="section-title anim-on-scroll">Ruta de Aprendizaje</h2>
        <div class="services-grid">
            <article class="course-card glass-panel anim-on-scroll">
                <div class="card-img-bg" style="background-image: url('imagenes/Bachiller1.png');"></div>
                <div class="card-content">
                    <span class="card-year code-font">1ER GRADO</span>
                    <h3>Lógica y Algoritmos</h3>
                    <p>Los cimientos. Aprende a estructurar tus ideas y descubre cómo piensan las computadoras resolviendo problemas con pseudocódigo.</p>
                    <button class="btn-info" data-link="cursos/PrimerG/mapa1.php">Ver Módulo <i class="ri-arrow-right-line"></i></button>
                </div>
            </article>

            <article class="course-card glass-panel anim-on-scroll">
                <div class="card-img-bg" style="background-image: url('imagenes/Bachiller2.png');"></div>
                <div class="card-content">
                    <span class="card-year code-font">2DO GRADO</span>
                    <h3>Estructuras y Datos</h3>
                    <p>Toma el control. Domina arreglos, matrices, pilas, colas, diccionarios y conjuntos, y aprende a buscar y ordenar datos.</p>
                    <?php echo html_requisito(2, $xp); ?>
                    <?php if (grado_abierto(2, $xp)): ?>
                        <button class="btn-info" data-link="cursos/SegundoG/mapa2.php">Ver Módulo <i class="ri-arrow-right-line"></i></button>
                    <?php else: ?>
                        <button class="btn-info" type="button" disabled><i class="ri-lock-2-line" aria-hidden="true"></i> Bloqueado</button>
                    <?php endif; ?>
                </div>
            </article>

            <article class="course-card glass-panel anim-on-scroll">
                <div class="card-img-bg" style="background-image: url('imagenes/Bachiller3.png');"></div>
                <div class="card-content">
                    <span class="card-year code-font">3ER GRADO</span>
                    <h3>P.O.O. y Proyectos</h3>
                    <p>Construye el futuro. Domina clases, herencia, polimorfismo y patrones de diseño hasta armar la arquitectura de un proyecto.</p>
                    <?php echo html_requisito(3, $xp); ?>
                    <?php if (grado_abierto(3, $xp)): ?>
                        <button class="btn-info" data-link="cursos/TercerG/mapa3.php">Ver Módulo <i class="ri-arrow-right-line"></i></button>
                    <?php else: ?>
                        <button class="btn-info" type="button" disabled><i class="ri-lock-2-line" aria-hidden="true"></i> Bloqueado</button>
                    <?php endif; ?>
                </div>
            </article>
        </div>
    </section>
</main>

<?php include 'pie-pagina.php'; ?>

<script src="librerias/three.min.js"></script>
<script src="librerias/OrbitControls.js"></script>
<script src="home.js"></script>
<script>
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/AppCurso/sw.js')
    .then(reg => {
      console.log('✅ Service Worker registrado con éxito en:', reg.scope);
    })
    .catch(err => {
      console.error('❌ Error al registrar el Service Worker:', err);
    });
}
</script>
</body>
</html>