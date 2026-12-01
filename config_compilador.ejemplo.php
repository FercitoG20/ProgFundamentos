<?php
/**
 * Opcional. Copia este archivo como config_compilador.php (no se sube a git).
 *
 * Solo hace falta cuando el servidor no puede ejecutar un lenguaje por sí mismo.
 * La API pública de Piston es de lista blanca desde el 15/02/2026: usa una instancia
 * propia (https://github.com/engineer-man/piston) o el token que te hayan autorizado.
 */

// Instancia propia, p. ej. 'http://localhost:2000/api/v2/execute'. Deja '' para desactivar el respaldo.
const PISTON_URL = 'https://emkc.org/api/v2/piston/execute';

// Valor de la cabecera Authorization. Vacío si tu instancia no la exige.
const PISTON_TOKEN = '';
