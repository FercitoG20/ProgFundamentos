<?php /* Recursos comunes del <head>: tema, tipografías e iconos. Todo es local para funcionar sin conexión. */ ?>
<meta name="theme-color" content="#030712">
<!-- Transición suave entre pantallas. Va en línea: el navegador la necesita antes de cargar las hojas de estilo. -->
<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>
<link rel="icon" type="image/png" sizes="32x32" href="/AppCurso/imagenes/iconos/favicon-32.png">
<!-- Instalación como app (PWA): Android, iOS, Windows y Linux. -->
<link rel="manifest" href="/AppCurso/manifest.json">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<meta name="apple-mobile-web-app-title" content="ProgFundamentos">
<link rel="apple-touch-icon" sizes="180x180" href="/AppCurso/imagenes/iconos/apple-touch-icon.png">
<script src="/AppCurso/scripts/tema.js"></script>
<script src="/AppCurso/scripts/pwa.js" defer></script>
<link rel="preload" href="/AppCurso/librerias/fuentes/plus-jakarta-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/AppCurso/librerias/fuentes/fuentes.css">
<link rel="stylesheet" href="/AppCurso/librerias/remixicon/remixicon.css">
<link rel="stylesheet" href="/AppCurso/estilos/tema.css">
<link rel="stylesheet" href="/AppCurso/estilos/encabezado.css">
