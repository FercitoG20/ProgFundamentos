<?php
// La sesión se abre antes de enviar HTML (encabezado.php la reutiliza).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
$pagina_actual = 'registro';
// Resultado del último envío (lo deja procesar_registro.php) y se muestra una sola vez.
$flash = $_SESSION['registro'] ?? [];
unset($_SESSION['registro']);
$valor = fn(string $campo) => htmlspecialchars($flash['valores'][$campo] ?? '');
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Registro | ProgFundamentos</title>
    
    <?php include '../../cabeza.php'; ?>
    <link rel="stylesheet" href="../../home.css">
    <link rel="stylesheet" href="../login/login.css"> 
    <link rel="stylesheet" href="registro.css"> 
    

</head>
<body>

    <div id="statusModal" class="modal-overlay">
        <div id="modalTypeClass" class="modal-card">
            <div class="modal-icon-circle">
                <i id="modalIcon" class="ri-error-warning-fill"></i>
            </div>
            <h3 id="modalTitle">Título</h3>
            <p id="modalDesc">Descripción del mensaje.</p>
            <button id="modalBtn" class="modal-btn" onclick="closeModal()">Entendido</button>
        </div>
    </div>

    <div class="progress-container"><div class="progress-bar" id="scroll-bar"></div></div>
    
    <?php include '../../encabezado.php'; ?>

    <main class="login-main"> 
        <section class="login-container anim-on-scroll">
            <div class="login-grid glass-panel">
                
                <div class="login-hero">
                    <img class="login-logo" src="/AppCurso/imagenes/iconos/icon-192.png" alt="" width="96" height="96">
                    <h1>Únete a <span class="outline">Nosotros</span></h1>
                    <p>Crea tu cuenta para guardar tu progreso, competir en la Arena y acceder a recursos exclusivos.</p>
                    <div class="login-chips">
                        <span class="chip"><i class="ri-code-s-slash-line" aria-hidden="true"></i> Compilador</span>
                        <span class="chip"><i class="ri-graduation-cap-line" aria-hidden="true"></i> Certificados</span>
                    </div>
                </div>

                <div class="login-form-side">
                    <h2 class="title">Crea tu cuenta</h2>
                    <p class="subtitle">Completa tus datos para comenzar tu viaje.</p>

                    <form id="registerForm" action="procesar_registro.php" method="POST">
                        <div class="form-group">
                            <label for="nombre">Nombre completo</label>
                            <input type="text" id="nombre" name="nombre" value="<?php echo $valor('nombre'); ?>"
                                   placeholder="Nombre(s) y apellidos" autocomplete="name" maxlength="150" required>
                        </div>

                        <div class="form-group">
                            <label for="username">Username</label>
                            <div class="usuario-wrapper">
                                <span aria-hidden="true">@</span>
                                <input type="text" id="username" name="username" value="<?php echo $valor('username'); ?>"
                                       placeholder="fer_dev" autocomplete="username" autocapitalize="none" autocorrect="off"
                                       spellcheck="false" minlength="3" maxlength="20" pattern="[a-z][a-z0-9_]{2,19}"
                                       title="De 3 a 20 caracteres: empieza con letra; solo letras sin acentos, números y guion bajo"
                                       aria-describedby="username-ayuda" required>
                            </div>
                            <small id="username-ayuda" class="ayuda">Sin espacios: letras, números y _. Al registrarte recibes tu ID de jugador <b class="code-font">#PF-XXXX</b>.</small>
                        </div>

                        <div class="form-group">
                            <label for="email">Correo electrónico</label>
                            <input type="email" id="email" name="email" value="<?php echo $valor('email'); ?>"
                                   placeholder="tucorreo@ejemplo.com" autocomplete="email" maxlength="150" required>
                        </div>

                        <div class="form-group">
                            <label for="password">Contraseña</label>
                            <div class="password-wrapper">
                                <input type="password" id="password" name="password" placeholder="••••••••" required minlength="6" maxlength="72" autocomplete="new-password">
                                <button type="button" class="toggle-btn" onclick="toggleView('password')" aria-label="Mostrar u ocultar contraseña">
                                    <i class="ri-eye-line"></i>
                                </button>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="confirmPassword">Confirmar Contraseña</label>
                            <input type="password" id="confirmPassword" name="confirmPassword" placeholder="••••••••" required autocomplete="new-password">
                        </div>

                        <button type="submit" class="login-btn">
                            <span>Crear Cuenta</span>
                            <i class="ri-user-add-line"></i>
                        </button>

                        <p class="register-text">
                            ¿Ya tienes una cuenta? <a href="/AppCurso/Navegaciones/login/login.php">Inicia sesión aquí</a>
                        </p>
                    </form>
                </div>
            </div>
        </section>
    </main>

    <?php include '../../pie-pagina.php'; ?>

    <script src="../../home.js"></script>
    <script>
        const modal = document.getElementById('statusModal');
        const card = document.getElementById('modalTypeClass');
        const mIcon = document.getElementById('modalIcon');
        const mTitle = document.getElementById('modalTitle');
        const mDesc = document.getElementById('modalDesc');
        const mBtn = document.getElementById('modalBtn');

        function showModal(type, title, desc, btnText = "Entendido") {
            card.className = "modal-card " + (type === 'success' ? 'modal-success' : 'modal-error');
            mIcon.className = type === 'success' ? 'ri-checkbox-circle-fill' : 'ri-error-warning-fill';
            mTitle.innerText = title;
            mDesc.innerText = desc;
            mBtn.innerText = btnText;
            modal.style.display = 'flex';
        }

        function closeModal() {
            modal.style.display = 'none';
            if(card.classList.contains('modal-success')) {
                window.location.href = '../login/login.php';
            }
        }

        // Un mensaje por cada problema que devuelve procesar_registro.php.
        const MENSAJES = {
            nombre_invalido: ['nombre', 'Escribe tu nombre completo: al menos nombre y un apellido, solo letras.'],
            username_invalido: ['username', 'El username lleva de 3 a 20 caracteres, empieza con letra y solo admite letras, números y _.'],
            username_existe: ['username', 'Ese @username ya está en uso. Elige otro.'],
            email_invalido: ['email', 'El correo electrónico no es válido.'],
            email_existe: ['email', 'Ese correo ya está registrado. Usa otro o inicia sesión.'],
            password_invalido: ['password', 'La contraseña debe tener entre 6 y 72 caracteres.'],
            password_distinto: ['confirmPassword', 'La contraseña y la confirmación no coinciden.'],
            player_id_existe: [null, 'El ID de jugador generado ya estaba ocupado. Envía el formulario de nuevo.'],
            player_id_agotado: [null, 'Ya no quedan IDs de jugador disponibles. Avisa al administrador.'],
            base_de_datos: [null, 'El servidor no está disponible. Intenta de nuevo en un momento.'],
        };
        const flash = <?php echo json_encode((object) array_intersect_key($flash, ['exito' => 1, 'errores' => 1]), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP); ?>;

        if (flash.exito) {
            const { username, player_id } = flash.exito;
            showModal('success', '¡Registro Exitoso!',
                `Tu jugador es @${username} · ${player_id}\nCompártelo con tus amigos para que te reten en la Arena. Ya puedes iniciar sesión.`, 'Ir al Login');
        } else if (flash.errores) {
            const repetido = flash.errores.some((e) => e.endsWith('_existe'));
            showModal('error', repetido ? 'Dato ya registrado' : 'Revisa tus datos',
                flash.errores.map((e) => MENSAJES[e]?.[1] || 'No se pudo completar el registro.').join('\n'));
            flash.errores.forEach((e) => document.getElementById(MENSAJES[e]?.[0])?.classList.add('con-error'));
        }
        document.getElementById('registerForm').addEventListener('input', (ev) => ev.target.classList.remove('con-error'));

        // El username se normaliza mientras se escribe.
        document.getElementById('username').addEventListener('input', (ev) => {
            const limpio = ev.target.value.toLowerCase().replace(/[\s@]/g, '');
            if (limpio !== ev.target.value) ev.target.value = limpio;
        });

        function toggleView(id) {
            const input = document.getElementById(id);
            const icon = event.currentTarget.querySelector('i');
            input.type = input.type === "password" ? "text" : "password";
            icon.classList.toggle('ri-eye-line');
            icon.classList.toggle('ri-eye-off-line');
        }

        document.getElementById('registerForm').addEventListener('submit', function(e) {
            const pass = document.getElementById('password').value;
            const confirm = document.getElementById('confirmPassword').value;
            if (pass !== confirm) {
                e.preventDefault();
                showModal('error', 'Contraseñas distintas', 'La contraseña y la confirmación no coinciden.');
            }
        });
    </script>
</body>
</html>