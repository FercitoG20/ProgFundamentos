<?php
/**
 * Arena 1v1: arena.php?id=N
 * El HTML es igual para todas las batallas; los datos llegan por api/arena.php,
 * que decide qué puede ver cada jugador.
 */
session_start();
if (!isset($_SESSION['usuario_id'])) {
    header('Location: Navegaciones/login/login.php');
    exit();
}
$pagina_actual = 'arena';
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Arena 1v1 | ProgFundamentos</title>
    <link rel="manifest" href="/AppCurso/manifest.json">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black">
    <meta name="apple-mobile-web-app-title" content="ProgFundamentos">
    <link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
    <?php include __DIR__ . '/cabeza.php'; ?>
    <link rel="stylesheet" href="/AppCurso/cursos/PrimerG/motor/motor.css">
    <link rel="stylesheet" href="/AppCurso/estilos/arena.css">
    <script src="/AppCurso/librerias/three.min.js" defer></script>
    <script type="module" src="/AppCurso/cursos/PrimerG/motor/arena.js"></script>
</head>
<body class="app arena" data-usuario="<?php echo (int) $_SESSION['usuario_id']; ?>">

    <?php include __DIR__ . '/encabezado.php'; ?>

    <main class="arena-main">
        <h1 class="solo-lectores">Arena 1v1</h1>

        <!-- Carga, sala de espera y errores -->
        <section id="aviso" class="arena-estado panel" role="status">
            <span class="pantalla-icono"><i id="aviso-icono" class="ri-sword-line" aria-hidden="true"></i></span>
            <h2 id="aviso-titulo">Entrando a la Arena…</h2>
            <p id="aviso-texto">Sincronizando con el servidor.</p>
            <div id="aviso-botones" class="arena-botones"></div>
            <!-- Audio propio de este dispositivo. arena.js la mueve a la vista que esté activa. -->
            <div id="herramientas" class="arena-herramientas" role="toolbar" aria-label="Audio del duelo">
                <span class="voz-barras" aria-hidden="true"><?php echo str_repeat('<i></i>', 7); ?></span>
                <span class="voz-estado" aria-hidden="true">Narrando</span>
                <button id="btn-escuchar" class="voz-invitacion" type="button" hidden><i class="ri-volume-up-line" aria-hidden="true"></i> <span></span></button>
                <button id="btn-silencio" class="btn-icono" type="button"><i class="ri-volume-up-line" aria-hidden="true"></i></button>
                <button id="btn-repetir" class="btn-icono" type="button" aria-label="Repetir lectura" title="Repetir lectura" disabled><i class="ri-repeat-line" aria-hidden="true"></i></button>
                <button id="btn-musica" class="btn-icono btn-musica" type="button"><i class="ri-music-2-fill" aria-hidden="true"></i><span>ON</span></button>
                <input id="musica-volumen" class="musica-volumen" type="range" min="0" step="1" aria-label="Volumen de la música">
            </div>
        </section>

        <div id="duelo" class="duelo" hidden>
            <!-- Tu panel táctil -->
            <section class="lado lado-yo panel" aria-label="Tu panel">
                <header class="lado-cabeza">
                    <span id="yo-avatar" class="arena-avatar" aria-hidden="true"></span>
                    <div class="lado-nombre"><strong id="yo-nombre">Tú</strong><small>Tu panel táctil</small></div>
                    <span id="yo-reto" class="marca-reto">Reto 1/3</span>
                </header>
                <div id="yo-pasos" class="pasos" aria-hidden="true"></div>
                <div id="escena" class="lado-escena"></div>
                <div class="lado-pie">
                    <p id="yo-mensaje" class="lado-mensaje" role="status"></p>
                    <div id="acciones" class="acciones" hidden>
                        <button id="btn-limpiar" class="btn secundario" type="button">Limpiar</button>
                        <button id="btn-sellar" class="btn primario" type="button" disabled><i class="ri-lock-2-line" aria-hidden="true"></i> Sellar respuesta</button>
                    </div>
                </div>
            </section>

            <!-- Núcleo 3D divisor con el reloj global -->
            <section id="centro" class="centro panel" data-estado="espera" aria-label="Marcador de la batalla">
                <canvas id="arena-canvas" aria-hidden="true"></canvas>
                <div class="reloj" role="timer" aria-label="Tiempo restante">
                    <svg viewBox="0 0 120 120" aria-hidden="true">
                        <circle class="reloj-pista" cx="60" cy="60" r="54" />
                        <circle id="reloj-arco" class="reloj-arco" cx="60" cy="60" r="54" pathLength="100" />
                    </svg>
                    <div class="reloj-numero"><b id="reloj-valor">60</b><small id="reloj-unidad">seg</small></div>
                </div>
                <p id="centro-estado" class="centro-estado" aria-live="polite">Preparando duelo</p>
            </section>

            <!-- Rival: avance visible, respuestas ocultas -->
            <section class="lado lado-rival panel" aria-label="Panel del rival">
                <header class="lado-cabeza">
                    <span id="rival-avatar" class="arena-avatar rival" aria-hidden="true"></span>
                    <div class="lado-nombre"><strong id="rival-nombre">Rival</strong><small id="rival-conexion">Conectando…</small></div>
                    <span id="rival-reto" class="marca-reto">Reto 1/3</span>
                </header>
                <ol id="rival-tarjetas" class="cifradas"></ol>
                <p class="niebla"><i class="ri-lock-2-line" aria-hidden="true"></i> <span class="niebla-larga">Niebla de guerra: sus respuestas se revelan al terminar.</span><span class="niebla-corta">[ Respuestas encriptadas hasta finalizar ]</span></p>
            </section>
        </div>

        <section id="veredicto" class="veredicto" hidden tabindex="-1"></section>
    </main>

    <?php include __DIR__ . '/pie-pagina.php'; ?>
</body>
</html>
