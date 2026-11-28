<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
$pagina_actual = 'home';
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ProgFundamentos | Inicio</title>
<?php include __DIR__ . '/cabeza.php'; ?>
<link rel="stylesheet" href="home.css">
</head>
<body>
<div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>

<?php include 'encabezado.php'; ?>

<main>
    <div class="centrar-proximamente">
        <div class="hero-content hero-glass-card glass-panel anim-on-scroll">
            <span class="badge code-font">&lt; EN DESARROLLO /&gt;</span>
            <h1>Estamos trabajando</h1>
            <h1 class="outline">Próximamente</h1>
            <a href="/AppCurso/home.php" class="btn-action primary">
                <i class="ri-arrow-left-line" aria-hidden="true"></i> Regresar al panel principal
            </a>
        </div>
    </div>
</main>

<?php include 'pie-pagina.php'; ?>

<script src="home.js"></script>
</body>
</html>
