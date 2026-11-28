<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
$pagina_actual = 'login';
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Ingresar | ProgFundamentos</title>
    
    <?php include '../../cabeza.php'; ?>
    <link rel="stylesheet" href="../../home.css">
    <link rel="stylesheet" href="login.css">
</head>
<body>
    <div id="modalError" class="modal-error-overlay">
        <div class="modal-error-card">
            <div class="modal-icon"><i class="ri-shield-user-fill"></i></div>
            <h3 id="modalTitle">Error de Acceso</h3>
            <p id="modalDesc"></p>
            <button class="modal-btn" onclick="closeModal()">Intentar de nuevo</button>
        </div>
    </div>

    <div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>
    
    <?php include '../../encabezado.php'; ?>

    <main class="login-main">
        <section class="login-container anim-on-scroll">
            <div class="login-grid glass-panel">
                
                <div class="login-hero">
                    <img class="login-logo" src="/AppCurso/imagenes/iconos/icon-192.png" alt="" width="96" height="96">
                    <h1>Prog<span class="outline">Fundamentos</span></h1>
                    <p>Inicia sesión para acceder al contenido de tu curso: temario, proyectos y recursos interactivos.</p>
                    <div class="login-chips">
                        <span class="chip"><i class="ri-lightbulb-line" aria-hidden="true"></i> Lógica</span>
                        <span class="chip"><i class="ri-book-open-line" aria-hidden="true"></i> Recursos</span>
                        <span class="chip"><i class="ri-flask-line" aria-hidden="true"></i> Prácticas</span>
                    </div>
                </div>

                <div class="login-form-side">
                    <h2 class="title">Bienvenido de nuevo</h2>
                    <p class="subtitle">Ingresa tus credenciales para continuar.</p>

                    <form id="loginForm" action="logueo.php" method="POST">
                        <div class="form-group">
                            <label for="email">Correo electrónico</label>
                            <input type="email" id="email" name="email" placeholder="tucorreo@ejemplo.com" required>
                        </div>

                        <div class="form-group">
                            <label for="password">Contraseña</label>
                            <div class="password-wrapper">
                                <input type="password" id="password" name="password" placeholder="••••••••" required>
                                <button type="button" id="togglePassword" class="toggle-btn" aria-label="Mostrar u ocultar contraseña">
                                    <i class="ri-eye-line"></i>
                                </button>
                            </div>
                        </div>

                        <div class="form-options">
                            <label class="checkbox-custom">
                                <input type="checkbox" name="remember">
                                <span>Recordarme</span>
                            </label>
                            <a href="#" class="forgot-link">¿Olvidaste tu contraseña?</a>
                        </div>

                        <button type="submit" class="login-btn">
                            <span>Entrar</span>
                            <i class="ri-arrow-right-line"></i>
                        </button>

                        <p class="register-text">
                            ¿No tienes cuenta? <a href="../registro/registro.php">Regístrate aquí</a>
                        </p>
                    </form>
                </div>

            </div>
        </section>
    </main>

    <?php include '../../pie-pagina.php'; ?>
    
    <script src="../../home.js"></script>
    <script>
        function closeModal() {
            document.getElementById('modalError').style.display = 'none';
            const cleanUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
            window.history.replaceState({}, '', cleanUrl);
        }

        window.onload = () => {
            const params = new URLSearchParams(window.location.search);
            const error = params.get('error');
            const modal = document.getElementById('modalError');
            const mDesc = document.getElementById('modalDesc');

            if (error) {
                modal.style.display = 'flex';
                if (error === 'password_incorrecto') {
                    mDesc.innerText = "La contraseña que ingresaste no es correcta. Verifica e intenta de nuevo.";
                } else if (error === 'no_existe') {
                    mDesc.innerText = "No encontramos ninguna cuenta asociada a este correo electrónico.";
                }
            }
        };
        document.getElementById('togglePassword').addEventListener('click', function() {
            const passInput = document.getElementById('password');
            const icon = this.querySelector('i');
            if (passInput.type === 'password') {
                passInput.type = 'text';
                icon.classList.replace('ri-eye-line', 'ri-eye-off-line');
            } else {
                passInput.type = 'password';
                icon.classList.replace('ri-eye-off-line', 'ri-eye-line');
            }
        });
    </script>
</body>
</html>