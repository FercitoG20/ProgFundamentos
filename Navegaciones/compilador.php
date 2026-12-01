<?php
// Página pública: la sesión se abre solo para que la barra muestre quién entró; no se exige.
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
$pagina_actual = 'compilador';
$lenguajes = [
    'javascript' => ['JavaScript', 'ri-javascript-line'],
    'python'     => ['Python 3',   'ri-terminal-box-line'],
    'c'          => ['C',          'ri-cpu-line'],
    'cpp'        => ['C++',        'ri-braces-line'],
    'java'       => ['Java',       'ri-cup-line'],
    'php'        => ['PHP',        'ri-server-line'],
];
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <title>Compilador Multi-Lenguaje | ProgFundamentos</title>
    <meta name="description" content="Compilador en línea de JavaScript, Python, C, C++, Java y PHP. Sin registro.">
    <?php include __DIR__ . '/../cabeza.php'; ?>
    <link rel="stylesheet" href="/AppCurso/home.css">
    <link rel="stylesheet" href="/AppCurso/estilos/compilador.css">
    <script type="module" src="/AppCurso/scripts/compilador.js"></script>
</head>
<body class="compilador">
    <?php include __DIR__ . '/../encabezado.php'; ?>

    <main class="comp">
        <header class="comp-titulo">
            <h1>Compilador <span class="outline">Multi-Lenguaje</span></h1>
            <p>Escribe, ejecuta y experimenta sin crear una cuenta. JavaScript funciona incluso sin conexión.</p>
        </header>

        <div class="comp-lenguajes glass-panel" role="tablist" aria-label="Lenguaje">
            <?php foreach ($lenguajes as $clave => [$nombre, $icono]): ?>
                <button type="button" role="tab" id="tab-<?php echo $clave; ?>" data-lenguaje="<?php echo $clave; ?>"
                        aria-selected="false" aria-controls="comp-editor" tabindex="-1">
                    <i class="<?php echo $icono; ?>" aria-hidden="true"></i><?php echo $nombre; ?>
                </button>
            <?php endforeach; ?>
        </div>

        <div class="comp-taller">
            <section class="comp-editor glass-panel" id="comp-editor" role="tabpanel" aria-label="Editor de código">
                <header class="comp-barra">
                    <strong class="code-font"><i class="ri-file-code-line" aria-hidden="true"></i> <span id="comp-archivo">main.js</span></strong>
                    <div>
                        <button type="button" class="comp-boton" id="comp-ejemplo"><i class="ri-magic-line" aria-hidden="true"></i><span>Cargar ejemplo</span></button>
                        <!-- scripts/navegacion.js copia lo que haya en data-copiar. -->
                        <button type="button" class="comp-boton" id="comp-copiar" data-copiar=""><i class="ri-file-copy-line" aria-hidden="true"></i><span>Copiar código</span></button>
                        <button type="button" class="comp-boton" id="comp-descargar"><i class="ri-download-2-line" aria-hidden="true"></i><span>Descargar archivo</span></button>
                    </div>
                </header>

                <div class="comp-codigo">
                    <pre id="comp-numeros" aria-hidden="true">1</pre>
                    <textarea id="comp-fuente" wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"
                              aria-label="Código fuente" aria-describedby="comp-ayuda"></textarea>
                </div>

                <footer class="comp-acciones">
                    <button type="button" class="btn-action primary" id="comp-ejecutar" disabled>▶ Compilar y Ejecutar</button>
                    <small id="comp-ayuda"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> ejecuta · <kbd>Tab</kbd> indenta · <kbd>Esc</kbd> y luego <kbd>Tab</kbd> sale del editor</small>
                </footer>
            </section>

            <div class="comp-lateral">
                <section class="comp-entrada glass-panel">
                    <header class="comp-barra">
                        <label for="comp-stdin"><i class="ri-keyboard-line" aria-hidden="true"></i> Entrada (stdin)</label>
                    </header>
                    <textarea id="comp-stdin" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"
                              placeholder="Escribe aquí, antes de ejecutar, los datos que leerá tu programa (una línea por dato)."></textarea>
                </section>

                <section class="comp-consola glass-panel" aria-labelledby="comp-consola-titulo">
                    <header class="comp-barra">
                        <h2 id="comp-consola-titulo"><i class="ri-terminal-line" aria-hidden="true"></i> Consola <small class="code-font">stdout / stderr</small></h2>
                        <button type="button" class="comp-boton" id="comp-limpiar"><i class="ri-delete-bin-line" aria-hidden="true"></i><span>Limpiar consola</span></button>
                    </header>
                    <pre id="comp-salida" class="code-font" tabindex="0" aria-live="polite" data-vacia="La salida de tu programa aparecerá aquí."></pre>
                    <footer class="comp-estado code-font" role="status">
                        <span id="comp-resultado">Listo</span>
                        <span id="comp-tiempo" hidden></span>
                        <span id="comp-motor" hidden></span>
                    </footer>
                </section>
            </div>
        </div>

        <noscript><p class="comp-nota">El compilador necesita JavaScript activado.</p></noscript>
        <p class="comp-nota"><i class="ri-shield-check-line" aria-hidden="true"></i>
            JavaScript se ejecuta en tu navegador. Los demás lenguajes se envían al servidor (o a un servicio externo si le falta el compilador):
            no incluyas contraseñas ni datos personales en tu código.</p>
    </main>

    <?php include __DIR__ . '/../pie-pagina.php'; ?>
</body>
</html>
