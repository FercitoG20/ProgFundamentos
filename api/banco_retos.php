<?php
/**
 * Generador local de retos para la Arena 1v1 (sin red y sin dependencias).
 * Cada plantilla sortea nombres y números, y CALCULA su respuesta correcta.
 *
 * Mecánicas: completar | ordenar | anomalia | salida
 * Temas:     variables | condiciones | ciclos | funciones | arreglos
 */

function sortear(array $lista)
{
    return $lista[random_int(0, count($lista) - 1)];
}

/** Opciones de salida: la correcta primero y dos distractores distintos. */
function opciones_salida(string $correcta, array $candidatas): array
{
    $opciones = [$correcta];
    foreach ($candidatas as $c) {
        if (count($opciones) < 3 && !in_array((string) $c, $opciones, true)) {
            $opciones[] = (string) $c;
        }
    }
    // Relleno de seguridad por si dos distractores coinciden.
    for ($i = 1; count($opciones) < 3; $i++) {
        $extra = is_numeric($correcta) ? (string) ($correcta + $i * 3) : "$correcta " . str_repeat('!', $i);
        if (!in_array($extra, $opciones, true)) {
            $opciones[] = $extra;
        }
    }
    return $opciones;
}

function reto_salida(string $titulo, array $codigo, string $correcta, array $distractores, string $explicacion): array
{
    return [
        'titulo' => $titulo,
        'consigna' => '¿Qué aparece en la consola al ejecutar este código?',
        'codigo' => $codigo,
        'opciones' => opciones_salida($correcta, $distractores),
        'correcta' => 0,
        'explicacion' => $explicacion,
    ];
}

function banco_retos(): array
{
    return [

        /* ====================== PREDICCIÓN DE SALIDA ====================== */

        ['salida', 'variables', function () {
            $v = sortear(['puntos', 'saldo', 'energia', 'monedas']);
            $a = random_int(3, 12); $b = random_int(2, 9); $c = random_int(2, 4);
            return reto_salida('Registro en memoria', [
                "let $v = $a;",
                "$v = $v + $b;",
                "$v = $v * $c;",
                "console.log($v);",
            ], (string) (($a + $b) * $c), [$a + $b * $c, $a * $c + $b, $a + $b],
                'Cada asignación usa el valor que la variable tenía en la línea anterior.');
        }],

        ['salida', 'variables', function () {
            $a = random_int(2, 9); do { $b = random_int(2, 9); } while ($b === $a);
            return reto_salida('Intercambio de valores', [
                "let x = $a;",
                "let y = $b;",
                "x = y;",
                "y = x;",
                'console.log(x + " " + y);',
            ], "$b $b", ["$b $a", "$a $b", "$a $a"],
                'Al ejecutar x = y se pierde el valor original de x: no hubo intercambio.');
        }],

        ['salida', 'condiciones', function () {
            $limite = sortear([60, 70, 80]);
            $nota = $limite + sortear([-5, -1, 0, 4]);
            $ok = $nota >= $limite;
            return reto_salida('Filtro de acceso', [
                "let nota = $nota;",
                "if (nota >= $limite) {",
                '  console.log("Aprobado");',
                '} else {',
                '  console.log("Repasar");',
                '}',
            ], $ok ? 'Aprobado' : 'Repasar', [$ok ? 'Repasar' : 'Aprobado', "Aprobado\nRepasar"],
                'if y else son caminos excluyentes; >= incluye el valor límite.');
        }],

        ['salida', 'condiciones', function () {
            $n = random_int(11, 39);
            $res = $n % 3 === 0 ? 'Tres' : ($n % 2 === 0 ? 'Par' : 'Otro');
            return reto_salida('Cadena de decisiones', [
                "const n = $n;",
                'if (n % 3 === 0) {',
                '  console.log("Tres");',
                '} else if (n % 2 === 0) {',
                '  console.log("Par");',
                '} else {',
                '  console.log("Otro");',
                '}',
            ], $res, ['Tres', 'Par', 'Otro'],
                'Se ejecuta solo la primera condición verdadera; % da el residuo de la división.');
        }],

        ['salida', 'ciclos', function () {
            $n = random_int(3, 6);
            $suma = intdiv($n * ($n + 1), 2);
            return reto_salida('Acumulador', [
                'let suma = 0;',
                "for (let i = 1; i <= $n; i++) {",
                '  suma += i;',
                '}',
                'console.log(suma);',
            ], (string) $suma, [$suma - $n, $suma + $n + 1, $n],
                "El ciclo suma desde 1 hasta $n, ambos incluidos.");
        }],

        ['salida', 'ciclos', function () {
            $inicio = random_int(1, 4); $paso = random_int(2, 3); $fin = $inicio + $paso * 3;
            $serie = [$inicio, $inicio + $paso, $inicio + 2 * $paso];
            return reto_salida('Saltos del contador', [
                "for (let i = $inicio; i < $fin; i += $paso) {",
                '  console.log(i);',
                '}',
            ], implode("\n", $serie), [
                implode("\n", [...$serie, $fin]),
                implode("\n", [$inicio + $paso, $inicio + 2 * $paso, $fin]),
            ], 'Con i < límite, el valor del límite ya no entra al ciclo.');
        }],

        ['salida', 'ciclos', function () {
            $n = sortear([20, 24, 40, 50, 70]);
            $v = $n; $pasos = 0;
            while ($v > 1) { $v = intdiv($v, 2); $pasos++; }
            return reto_salida('Mitades sucesivas', [
                "let n = $n;",
                'let pasos = 0;',
                'while (n > 1) {',
                '  n = Math.floor(n / 2);',
                '  pasos++;',
                '}',
                'console.log(pasos);',
            ], (string) $pasos, [$pasos + 1, $pasos - 1, intdiv($n, 2)],
                'Cada vuelta parte n a la mitad (redondeando hacia abajo) hasta llegar a 1.');
        }],

        ['salida', 'funciones', function () {
            $f = sortear(['calcular', 'procesar', 'combinar']);
            $a = random_int(2, 6); $b = random_int(3, 8); $k = random_int(1, 5);
            return reto_salida('Llamada a función', [
                "function $f(a, b) {",
                "  return a * b + $k;",
                '}',
                "console.log($f($a, $b));",
            ], (string) ($a * $b + $k), [$a * ($b + $k), $a + $b + $k, $a * $b],
                'La multiplicación se resuelve antes que la suma.');
        }],

        ['salida', 'funciones', function () {
            $a = random_int(2, 7);
            return reto_salida('Funciones encadenadas', [
                'function doble(n) {',
                '  return n * 2;',
                '}',
                "console.log(doble(doble($a)) + 1);",
            ], (string) ($a * 4 + 1), [$a * 2 + 1, ($a * 2 + 1) * 2, $a * 4],
                'La llamada interior se evalúa primero y su resultado entra a la exterior.');
        }],

        ['salida', 'arreglos', function () {
            $datos = [random_int(2, 9), random_int(10, 19), random_int(20, 29), random_int(30, 39)];
            $i = random_int(1, 2);
            return reto_salida('Lectura por índice', [
                'const datos = [' . implode(', ', $datos) . '];',
                "console.log(datos[$i] + datos.length);",
            ], (string) ($datos[$i] + 4), [$datos[$i - 1] + 4, $datos[$i] + 3, $datos[$i + 1] + 4],
                'Los índices empiezan en 0 y length cuenta cuántos elementos hay.');
        }],

        ['salida', 'arreglos', function () {
            $a = random_int(1, 9); $b = random_int(10, 19); $c = random_int(20, 29);
            return reto_salida('Pila de datos', [
                "const pila = [$a, $b];",
                "pila.push($c);",
                'pila.shift();',
                'console.log(pila[0] + " " + pila.length);',
            ], "$b 2", ["$a 2", "$b 3", "$c 2"],
                'push agrega al final y shift retira el primer elemento.');
        }],

        /* ====================== ENSAMBLAJE DE SINTAXIS ====================== */

        ['completar', 'variables', function () {
            $v = sortear(['puntos', 'saldo', 'vidas', 'goles']);
            $a = random_int(5, 20); $b = random_int(2, 9);
            return [
                'titulo' => 'Declarar y actualizar',
                'consigna' => "Crea una variable que pueda cambiar, súmale $b e imprímela.",
                'codigo' => ["___ $v = $a;", "$v = $v ___ $b;", 'console.log(___);'],
                'fichas' => ['let', '+', $v, 'const', '-', 'total'],
                'respuestas' => ['let', '+', $v],
                'explicacion' => 'let permite reasignar; const no.',
            ];
        }],

        ['completar', 'condiciones', function () {
            $edad = sortear([13, 15, 16, 18]);
            return [
                'titulo' => 'Control de edad',
                'consigna' => "Deben pasar quienes tengan $edad años o más; el resto espera.",
                'codigo' => [
                    'const edad = ' . random_int($edad - 3, $edad + 3) . ';',
                    "___ (edad ___ $edad) {", '  console.log("Pasa");', '} ___ {', '  console.log("Espera");', '}',
                ],
                'fichas' => ['if', '>=', 'else', 'while', '>', '<='],
                'respuestas' => ['if', '>=', 'else'],
                'explicacion' => '"o más" incluye el valor exacto, por eso es >=.',
            ];
        }],

        ['completar', 'ciclos', function () {
            [$lista, $acum] = sortear([['precios', 'total'], ['notas', 'suma'], ['pasos', 'conteo']]);
            return [
                'titulo' => 'Recorrido completo',
                'consigna' => "Suma todos los elementos de $lista, desde el primero hasta el último.",
                'codigo' => [
                    "const $lista = [" . random_int(2, 9) . ', ' . random_int(10, 19) . ', ' . random_int(2, 9) . '];',
                    "let $acum = 0;", "for (let i = 0; i ___ $lista.length; i___) {", "  $acum ___ {$lista}[i];", '}',
                    "console.log($acum);",
                ],
                'fichas' => ['<', '++', '+=', '<=', '--', '='],
                'respuestas' => ['<', '++', '+='],
                'explicacion' => 'El último índice válido es length - 1, así que la condición es i < length.',
            ];
        }],

        ['completar', 'funciones', function () {
            [$f, $factor] = sortear([['doble', 2], ['triple', 3], ['decuplo', 10]]);
            $k = random_int(3, 12);
            return [
                'titulo' => 'Construir una función',
                'consigna' => "Define $f, haz que devuelva el resultado y úsala con $k.",
                'codigo' => ["___ $f(n) {", "  ___ n * $factor;", '}', "console.log(___($k));"],
                'fichas' => ['function', 'return', $f, 'let', 'console.log', 'n'],
                'respuestas' => ['function', 'return', $f],
                'explicacion' => 'return entrega el valor a quien llamó a la función.',
            ];
        }],

        ['completar', 'arreglos', function () {
            [$lista, $item] = sortear([['tareas', 'estudiar'], ['equipo', 'Ana'], ['carrito', 'mouse']]);
            return [
                'titulo' => 'Agregar y contar',
                'consigna' => "Agrega \"$item\" al arreglo y muestra cuántos elementos tiene.",
                'codigo' => ["const $lista = [];", "$lista.___(\"$item\");", "console.log($lista.___);"],
                'fichas' => ['push', 'length', 'pop', 'size', 'shift'],
                'respuestas' => ['push', 'length'],
                'explicacion' => 'push agrega al final; length indica la cantidad de elementos.',
            ];
        }],

        /* ====================== ORDENAMIENTO DE ALGORITMO ====================== */

        ['ordenar', 'variables', function () {
            $a = random_int(4, 15); $b = random_int(2, 9);
            return [
                'titulo' => 'Cadena de cálculo',
                'consigna' => "Parte de $a, duplícalo, súmale $b y muestra el resultado.",
                'lineas' => ["let base = $a;", 'let doble = base * 2;', "let total = doble + $b;", 'console.log(total);'],
                'explicacion' => 'Cada variable necesita que la anterior ya exista.',
            ];
        }],

        ['ordenar', 'condiciones', function () {
            [$var, $limite, $si, $no] = sortear([
                ['temperatura', 30, 'Calor', 'Normal'],
                ['velocidad', 80, 'Frena', 'Avanza'],
                ['bateria', 20, 'Bien', 'Cargar'],
            ]);
            $valor = random_int($limite - 9, $limite + 9);
            return [
                'titulo' => 'Bifurcación',
                'consigna' => "Si $var supera $limite muestra \"$si\"; en caso contrario, \"$no\".",
                'lineas' => ["let $var = $valor;", "if ($var > $limite) {", "  console.log(\"$si\");", '} else {', "  console.log(\"$no\");", '}'],
                'explicacion' => 'El dato se declara antes de evaluarlo; else cubre el caso contrario.',
            ];
        }],

        ['ordenar', 'ciclos', function () {
            $n = random_int(3, 9);
            return [
                'titulo' => 'Sumatoria',
                'consigna' => "Suma del 1 al $n e imprime el total una sola vez, al terminar.",
                'lineas' => ['let suma = 0;', "for (let i = 1; i <= $n; i++) {", '  suma += i;', '}', 'console.log(suma);'],
                'explicacion' => 'El acumulador va antes del ciclo y la impresión después de cerrarlo.',
            ];
        }],

        ['ordenar', 'funciones', function () {
            $nombre = sortear(['Ada', 'Alan', 'Grace', 'Linus']);
            return [
                'titulo' => 'Definir antes de usar',
                'consigna' => 'Crea la función en una constante, llámala y muestra el saludo.',
                'lineas' => [
                    'const saludar = function (nombre) {', '  return "Hola " + nombre;', '};',
                    "const mensaje = saludar(\"$nombre\");", 'console.log(mensaje);',
                ],
                'explicacion' => 'Una función guardada en const solo existe después de esa línea.',
            ];
        }],

        ['ordenar', 'arreglos', function () {
            $a = random_int(6, 8); $b = random_int(9, 10); $c = random_int(5, 10);
            return [
                'titulo' => 'Nuevo registro',
                'consigna' => 'Registra la nueva nota antes de contar cuántas hay y muestra el conteo.',
                'lineas' => ["const notas = [$a, $b];", "notas.push($c);", 'const cantidad = notas.length;', 'console.log(cantidad);'],
                'explicacion' => 'Si cuentas antes de agregar, la nota nueva no se incluye.',
            ];
        }],

        /* ====================== DETECTOR DE ANOMALÍA ====================== */

        ['anomalia', 'variables', function () {
            [$acum, $item] = sortear([['total', 'precio'], ['puntaje', 'premio'], ['distancia', 'tramo']]);
            $a = random_int(10, 40); $b = random_int(50, 90);
            return [
                'titulo' => 'Acumulador roto',
                'consigna' => "$acum debe acumular los dos valores de $item. Toca la línea errónea.",
                'codigo' => ["let $acum = 0;", "let $item = $a;", "$acum += $item;", "$item = $b;", "$acum = $item;", "console.log($acum);"],
                'linea' => 5,
                'correccion' => "$acum += $item;",
                'explicacion' => '= reemplaza el valor; += lo acumula.',
            ];
        }],

        ['anomalia', 'condiciones', function () {
            $clave = random_int(1000, 9999);
            return [
                'titulo' => 'Comparación sospechosa',
                'consigna' => "Solo el código $clave debe abrir. Toca la línea errónea.",
                'codigo' => ['let codigo = 0;', "if (codigo = $clave) {", '  console.log("Abierto");', '}'],
                'linea' => 2,
                'correccion' => "if (codigo === $clave) {",
                'explicacion' => '= asigna un valor; para comparar se usa ===.',
            ];
        }],

        ['anomalia', 'ciclos', function () {
            $n = random_int(3, 8);
            return [
                'titulo' => 'Bucle sin salida',
                'consigna' => "Debe imprimir del 1 al $n y detenerse. Toca la línea errónea.",
                'codigo' => ['let i = 1;', "while (i <= $n) {", '  console.log(i);', '  i--;', '}'],
                'linea' => 4,
                'correccion' => '  i++;',
                'explicacion' => 'Si i disminuye, la condición nunca deja de cumplirse.',
            ];
        }],

        ['anomalia', 'ciclos', function () {
            $lista = sortear(['datos', 'alumnos', 'precios']);
            return [
                'titulo' => 'Fuera de rango',
                'consigna' => 'Debe mostrar cada elemento, sin pasarse del último. Toca la línea errónea.',
                'codigo' => ["const $lista = [4, 8, 15];", "for (let i = 0; i <= $lista.length; i++) {", "  console.log({$lista}[i]);", '}'],
                'linea' => 2,
                'correccion' => "for (let i = 0; i < $lista.length; i++) {",
                'explicacion' => 'Con <= se visita un índice que no existe.',
            ];
        }],

        ['anomalia', 'funciones', function () {
            $n = random_int(3, 9);
            return [
                'titulo' => 'Resultado perdido',
                'consigna' => 'La función debe devolver el cuadrado para poder sumarle 1. Toca la línea errónea.',
                'codigo' => ['function cuadrado(n) {', '  const r = n * n;', '  console.log(r);', '}', "console.log(cuadrado($n) + 1);"],
                'linea' => 3,
                'correccion' => '  return r;',
                'explicacion' => 'Mostrar un valor no lo devuelve: hace falta return.',
            ];
        }],

        ['anomalia', 'arreglos', function () {
            $lista = sortear(['nombres', 'colores', 'ciudades']);
            return [
                'titulo' => 'El último elemento',
                'consigna' => 'Debe mostrarse el último elemento del arreglo. Toca la línea errónea.',
                'codigo' => ["const $lista = [\"a\", \"b\", \"c\"];", "const ultimo = {$lista}[$lista.length];", 'console.log(ultimo);'],
                'linea' => 2,
                'correccion' => "const ultimo = {$lista}[$lista.length - 1];",
                'explicacion' => 'El último índice es length - 1.',
            ];
        }],
    ];
}

/** 3 retos nuevos: tres mecánicas y tres temas distintos. */
function generar_retos_locales(int $cantidad = 3): array
{
    $banco = banco_retos();
    shuffle($banco);

    $elegidos = [];
    $tipos = $temas = [];
    foreach ($banco as [$tipo, $tema, $crear]) {
        if (count($elegidos) === $cantidad) {
            break;
        }
        if (isset($tipos[$tipo]) || isset($temas[$tema])) {
            continue;
        }
        $tipos[$tipo] = $temas[$tema] = true;
        $elegidos[] = ['tipo' => $tipo, 'tema' => $tema] + $crear();
    }
    return $elegidos;
}
