-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Linux (x86_64)
--
-- Host: localhost    Database: AppCurso
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `actividad_diaria`
--

DROP TABLE IF EXISTS `actividad_diaria`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `actividad_diaria` (
  `usuario_id` int(11) NOT NULL,
  `dia` date NOT NULL,
  PRIMARY KEY (`usuario_id`,`dia`),
  CONSTRAINT `actividad_diaria_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `actividad_diaria`
--

LOCK TABLES `actividad_diaria` WRITE;
/*!40000 ALTER TABLE `actividad_diaria` DISABLE KEYS */;
INSERT INTO `actividad_diaria` VALUES (28,'2026-11-19'),(28,'2026-11-20'),(28,'2026-11-21'),(28,'2026-11-22'),(28,'2026-11-23'),(28,'2026-11-24'),(28,'2026-11-25'),(28,'2026-11-26'),(28,'2026-11-27'),(28,'2026-11-28');
/*!40000 ALTER TABLE `actividad_diaria` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `batallas_arena`
--

DROP TABLE IF EXISTS `batallas_arena`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `batallas_arena` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `retador_id` int(11) NOT NULL,
  `retado_id` int(11) NOT NULL,
  `estado` enum('pendiente','rechazada','en_curso','finalizada') NOT NULL DEFAULT 'pendiente',
  `retos_json` longtext DEFAULT NULL COMMENT '3 retos CON soluciones: nunca se envía tal cual',
  `progreso_retador` longtext DEFAULT NULL COMMENT 'JSON: respuestas, puntaje y tiempo',
  `progreso_retado` longtext DEFAULT NULL COMMENT 'JSON: respuestas, puntaje y tiempo',
  `inicio_timestamp` bigint(20) unsigned DEFAULT NULL,
  `duracion_segundos` smallint(5) unsigned NOT NULL DEFAULT 60,
  `fuente_retos` varchar(20) DEFAULT NULL COMMENT 'pollinations | gemini | local',
  `creada_ms` bigint(20) unsigned NOT NULL,
  `aceptada_ms` bigint(20) unsigned DEFAULT NULL,
  `finalizada_ms` bigint(20) unsigned DEFAULT NULL,
  `ganador_id` int(11) DEFAULT NULL COMMENT 'NULL en una batalla finalizada = empate',
  `motivo_cierre` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_batalla_retador` (`retador_id`,`estado`),
  KEY `idx_batalla_retado` (`retado_id`,`estado`),
  KEY `idx_batalla_estado` (`estado`,`creada_ms`),
  CONSTRAINT `batallas_arena_ibfk_1` FOREIGN KEY (`retador_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE,
  CONSTRAINT `batallas_arena_ibfk_2` FOREIGN KEY (`retado_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=74 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `batallas_arena`
--

LOCK TABLES `batallas_arena` WRITE;
/*!40000 ALTER TABLE `batallas_arena` DISABLE KEYS */;
INSERT INTO `batallas_arena` VALUES (69,29,28,'finalizada','[{\"tipo\":\"salida\",\"tema\":\"ciclos\",\"titulo\":\"Saltos del contador\",\"consigna\":\"¿Qué aparece en la consola al ejecutar este código?\",\"codigo\":[\"for (let i = 4; i < 10; i += 2) {\",\"  console.log(i);\",\"}\"],\"opciones\":[\"4\\n6\\n8\\n10\",\"4\\n6\\n8\",\"6\\n8\\n10\"],\"correcta\":1,\"explicacion\":\"Con i < límite, el valor del límite ya no entra al ciclo.\"},{\"tipo\":\"ordenar\",\"tema\":\"funciones\",\"titulo\":\"Definir antes de usar\",\"consigna\":\"Crea la función en una constante, llámala y muestra el saludo.\",\"lineas\":[\"const saludar = function (nombre) {\",\"  return \\\"Hola \\\" + nombre;\",\"};\",\"const mensaje = saludar(\\\"Grace\\\");\",\"console.log(mensaje);\"],\"explicacion\":\"Una función guardada en const solo existe después de esa línea.\",\"mezcla\":[\"const mensaje = saludar(\\\"Grace\\\");\",\"console.log(mensaje);\",\"const saludar = function (nombre) {\",\"  return \\\"Hola \\\" + nombre;\",\"};\"]},{\"tipo\":\"completar\",\"tema\":\"arreglos\",\"titulo\":\"Agregar y contar\",\"consigna\":\"Agrega \\\"estudiar\\\" al arreglo y muestra cuántos elementos tiene.\",\"codigo\":[\"const tareas = [];\",\"tareas.___(\\\"estudiar\\\");\",\"console.log(tareas.___);\"],\"fichas\":[\"size\",\"length\",\"pop\",\"push\",\"shift\"],\"respuestas\":[\"push\",\"length\"],\"explicacion\":\"push agrega al final; length indica la cantidad de elementos.\"}]','{\"presente\":true,\"respuestas\":[],\"puntaje\":0,\"tiempo_ms\":0}','{\"presente\":true,\"respuestas\":[],\"puntaje\":0,\"tiempo_ms\":0}',1795875335171,60,'local',1795875320752,1795875326641,1795875396711,NULL,'tiempo'),(73,28,29,'finalizada','[{\"tipo\":\"anomalia\",\"tema\":\"variables\",\"titulo\":\"Acumulador roto\",\"consigna\":\"total debe acumular los dos valores de precio. Toca la línea errónea.\",\"codigo\":[\"let total = 0;\",\"let precio = 13;\",\"total += precio;\",\"precio = 62;\",\"total = precio;\",\"console.log(total);\"],\"linea\":5,\"correccion\":\"total += precio;\",\"explicacion\":\"= reemplaza el valor; += lo acumula.\"},{\"tipo\":\"salida\",\"tema\":\"funciones\",\"titulo\":\"Funciones encadenadas\",\"consigna\":\"¿Qué aparece en la consola al ejecutar este código?\",\"codigo\":[\"function doble(n) {\",\"  return n * 2;\",\"}\",\"console.log(doble(doble(3)) + 1);\"],\"opciones\":[\"13\",\"7\",\"14\"],\"correcta\":0,\"explicacion\":\"La llamada interior se evalúa primero y su resultado entra a la exterior.\"},{\"tipo\":\"ordenar\",\"tema\":\"ciclos\",\"titulo\":\"Sumatoria\",\"consigna\":\"Suma del 1 al 9 e imprime el total una sola vez, al terminar.\",\"lineas\":[\"let suma = 0;\",\"for (let i = 1; i <= 9; i++) {\",\"  suma += i;\",\"}\",\"console.log(suma);\"],\"explicacion\":\"El acumulador va antes del ciclo y la impresión después de cerrarlo.\",\"mezcla\":[\"}\",\"for (let i = 1; i <= 9; i++) {\",\"  suma += i;\",\"let suma = 0;\",\"console.log(suma);\"]}]','{\"presente\":true,\"respuestas\":[],\"puntaje\":0,\"tiempo_ms\":0}','{\"presente\":true,\"respuestas\":[],\"puntaje\":0,\"tiempo_ms\":0}',1795878404682,60,'local',1795878386689,1795878394918,1795878466297,NULL,'tiempo');
/*!40000 ALTER TABLE `batallas_arena` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `canjes_licencias`
--

DROP TABLE IF EXISTS `canjes_licencias`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `canjes_licencias` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `folio` varchar(32) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `licencia` varchar(30) NOT NULL,
  `nombre` varchar(80) NOT NULL,
  `costo_bp` int(10) unsigned NOT NULL,
  `saldo_bp` int(10) unsigned NOT NULL COMMENT 'saldo que quedó tras el canje',
  `solicitud` char(32) NOT NULL COMMENT 'identificador de la petición del navegador',
  `estado` enum('pendiente','entregada','cancelada') NOT NULL DEFAULT 'pendiente',
  `fecha` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_canje_folio` (`folio`),
  UNIQUE KEY `uq_canje_solicitud` (`usuario_id`,`solicitud`),
  CONSTRAINT `canjes_licencias_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=13 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `canjes_licencias`
--

LOCK TABLES `canjes_licencias` WRITE;
/*!40000 ALTER TABLE `canjes_licencias` DISABLE KEYS */;
/*!40000 ALTER TABLE `canjes_licencias` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `progreso_usuario`
--

DROP TABLE IF EXISTS `progreso_usuario`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `progreso_usuario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `nombre_alumno` varchar(100) DEFAULT NULL,
  `grado` int(11) DEFAULT 1,
  `isla_id` int(11) DEFAULT NULL,
  `nombre_isla` varchar(100) DEFAULT NULL,
  `juego_id` int(11) DEFAULT NULL,
  `nombre_juego` varchar(100) DEFAULT NULL,
  `intentos` int(11) DEFAULT 1,
  `fecha_completado` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_progreso_reto` (`usuario_id`,`grado`,`isla_id`,`juego_id`),
  CONSTRAINT `progreso_usuario_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=477 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `progreso_usuario`
--

LOCK TABLES `progreso_usuario` WRITE;
/*!40000 ALTER TABLE `progreso_usuario` DISABLE KEYS */;
INSERT INTO `progreso_usuario` VALUES (159,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,1,'Isla 1 - Secuenciación',1,'Arranque del dron',1,'2026-11-20 00:01:00'),(160,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,1,'Isla 1 - Secuenciación',2,'Abrir la compuerta',1,'2026-11-20 00:02:00'),(161,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,1,'Isla 1 - Secuenciación',3,'Lectura de terminal',1,'2026-11-20 00:03:00'),(162,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,1,'Isla 1 - Secuenciación',4,'Protocolo de higiene',1,'2026-11-20 00:04:00'),(163,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,1,'Isla 1 - Secuenciación',5,'Enlace seguro',1,'2026-11-20 00:05:00'),(164,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,2,'Isla 2 - Variables',1,'Primer contenedor',1,'2026-11-21 00:01:00'),(165,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,2,'Isla 2 - Variables',2,'Sobrescritura',1,'2026-11-21 00:02:00'),(166,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,2,'Isla 2 - Variables',3,'Constante corrompida',1,'2026-11-21 00:03:00'),(167,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,2,'Isla 2 - Variables',4,'Intercambio de núcleos',1,'2026-11-21 00:04:00'),(168,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,2,'Isla 2 - Variables',5,'Copia independiente',1,'2026-11-21 00:05:00'),(169,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,3,'Isla 3 - Condicionales',1,'Bifurcación de energía',1,'2026-11-22 00:01:00'),(170,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,3,'Isla 3 - Condicionales',2,'Límite térmico',1,'2026-11-22 00:02:00'),(171,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,3,'Isla 3 - Condicionales',3,'Acceso invertido',1,'2026-11-22 00:03:00'),(172,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,3,'Isla 3 - Condicionales',4,'Clasificador de notas',1,'2026-11-22 00:04:00'),(173,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,3,'Isla 3 - Condicionales',5,'Compuerta doble',1,'2026-11-22 00:05:00'),(174,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,4,'Isla 4 - Bucles',1,'Tres pulsos',1,'2026-11-23 00:01:00'),(175,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,4,'Isla 4 - Bucles',2,'Contador de señal',1,'2026-11-23 00:02:00'),(176,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,4,'Isla 4 - Bucles',3,'Bucle sin fin',1,'2026-11-23 00:03:00'),(177,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,4,'Isla 4 - Bucles',4,'Amplificador',1,'2026-11-23 00:04:00'),(178,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,4,'Isla 4 - Bucles',5,'Suma de pares',1,'2026-11-23 00:05:00'),(179,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,5,'Isla 5 - Funciones',1,'Definir y llamar',1,'2026-11-24 00:01:00'),(180,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,5,'Isla 5 - Funciones',2,'Definir no es ejecutar',1,'2026-11-24 00:02:00'),(181,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,5,'Isla 5 - Funciones',3,'Retorno perdido',1,'2026-11-24 00:03:00'),(182,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,5,'Isla 5 - Funciones',4,'Llamadas encadenadas',1,'2026-11-24 00:04:00'),(183,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,5,'Isla 5 - Funciones',5,'Parámetro por defecto',1,'2026-11-24 00:05:00'),(184,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,6,'Isla 6 - Arrays',1,'Hangar de naves',1,'2026-11-25 00:01:00'),(185,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,6,'Isla 6 - Arrays',2,'Lectura por índice',1,'2026-11-25 00:02:00'),(186,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,6,'Isla 6 - Arrays',3,'Fuera de rango',1,'2026-11-25 00:03:00'),(187,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,6,'Isla 6 - Arrays',4,'Cola invertida',1,'2026-11-25 00:04:00'),(188,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,6,'Isla 6 - Arrays',5,'Entrar y salir',1,'2026-11-25 00:05:00'),(189,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,7,'Isla 7 - Objetos',1,'Ficha del dron',1,'2026-11-26 00:01:00'),(190,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,7,'Isla 7 - Objetos',2,'Daño recibido',1,'2026-11-26 00:02:00'),(191,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,7,'Isla 7 - Objetos',3,'Señal indefinida',1,'2026-11-26 00:03:00'),(192,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,7,'Isla 7 - Objetos',4,'Perfil de usuario',1,'2026-11-26 00:04:00'),(193,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,7,'Isla 7 - Objetos',5,'Dos nombres, un objeto',1,'2026-11-26 00:05:00'),(194,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,8,'Isla 8 - El DOM',1,'Localizar un nodo',1,'2026-11-27 00:01:00'),(195,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,8,'Isla 8 - El DOM',2,'Selector roto',1,'2026-11-27 00:02:00'),(196,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,8,'Isla 8 - El DOM',3,'Alerta en pantalla',1,'2026-11-27 00:03:00'),(197,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,8,'Isla 8 - El DOM',4,'Interruptor de clase',1,'2026-11-27 00:04:00'),(198,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,8,'Isla 8 - El DOM',5,'Escuchar el toque',1,'2026-11-27 00:05:00'),(199,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,9,'Isla 9 - Asincronía',1,'Temporizador',1,'2026-11-28 00:01:00'),(200,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,9,'Isla 9 - Asincronía',2,'Aviso diferido',1,'2026-11-28 00:02:00'),(201,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,9,'Isla 9 - Asincronía',3,'Espera olvidada',1,'2026-11-28 00:03:00'),(202,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,9,'Isla 9 - Asincronía',4,'Descarga de datos',1,'2026-11-28 00:04:00'),(203,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,9,'Isla 9 - Asincronía',5,'Fila de prioridades',1,'2026-11-28 00:05:00'),(204,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,10,'Isla 10 - Clases (OOP)',1,'Primer molde',1,'2026-11-28 14:01:09'),(205,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,10,'Isla 10 - Clases (OOP)',2,'Instancias propias',1,'2026-11-28 14:02:09'),(206,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,10,'Isla 10 - Clases (OOP)',3,'this olvidado',1,'2026-11-28 14:03:09'),(207,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,10,'Isla 10 - Clases (OOP)',4,'Contador de misiones',1,'2026-11-28 14:04:09'),(208,28,'FERNANDO JAVIER LUNA VAZQUEZ',1,10,'Isla 10 - Clases (OOP)',5,'Herencia',1,'2026-11-28 14:05:09');
/*!40000 ALTER TABLE `progreso_usuario` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `usuarios`
--

DROP TABLE IF EXISTS `usuarios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombres` varchar(100) NOT NULL,
  `apellido_paterno` varchar(100) NOT NULL,
  `apellido_materno` varchar(100) NOT NULL,
  `username` varchar(20) NOT NULL,
  `player_id` varchar(8) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password` varchar(255) NOT NULL,
  `fecha_registro` timestamp NOT NULL DEFAULT current_timestamp(),
  `rol` enum('estudiante','admin') DEFAULT 'estudiante',
  `ultimo_acceso` datetime DEFAULT NULL,
  `puntos_batalla` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `uq_usuarios_username` (`username`),
  UNIQUE KEY `uq_usuarios_player_id` (`player_id`),
  KEY `idx_usuarios_bp` (`puntos_batalla`)
) ENGINE=InnoDB AUTO_INCREMENT=40 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `usuarios`
--

LOCK TABLES `usuarios` WRITE;
/*!40000 ALTER TABLE `usuarios` DISABLE KEYS */;
INSERT INTO `usuarios` VALUES (28,'FERNANDO JAVIER','LUNA','VAZQUEZ','fercitog20','#PF-0778','fernando.luna1404@gmail.com','$2y$10$0og4rKm1IcgVu1lho.a4werJbkD6NWR90rf6cnUOrWXxsM.3rU/ji','2026-11-28 14:01:40','estudiante',NULL,5000),(29,'Brayan','Flores','Vazquez','yaicob','#PF-8116','brayan.flores@gmail.com','$2y$10$iSFJcCS6YTABWE4gTKJ7We2m8YeGMdTCFZI43H1qwPBiHuJhbXcbq','2026-11-28 14:15:04','estudiante',NULL,0);
/*!40000 ALTER TABLE `usuarios` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `usuarios_online`
--

DROP TABLE IF EXISTS `usuarios_online`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios_online` (
  `usuario_id` int(11) NOT NULL,
  `nombre` varchar(160) NOT NULL,
  `estado` enum('disponible','en_batalla') NOT NULL DEFAULT 'disponible',
  `ultima_actividad` datetime NOT NULL,
  PRIMARY KEY (`usuario_id`),
  KEY `idx_online_actividad` (`ultima_actividad`),
  CONSTRAINT `usuarios_online_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `usuarios_online`
--

LOCK TABLES `usuarios_online` WRITE;
/*!40000 ALTER TABLE `usuarios_online` DISABLE KEYS */;
INSERT INTO `usuarios_online` VALUES (28,'FERNANDO JAVIER LUNA','disponible','2026-11-30 04:17:32'),(29,'Brayan Flores','disponible','2026-11-28 09:08:17');
/*!40000 ALTER TABLE `usuarios_online` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `xp_arena`
--

DROP TABLE IF EXISTS `xp_arena`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `xp_arena` (
  `batalla_id` int(10) unsigned NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `resultado` enum('victoria','empate','derrota') NOT NULL,
  `xp` smallint(5) unsigned NOT NULL DEFAULT 0,
  `bp` smallint(5) unsigned NOT NULL DEFAULT 0,
  `fecha` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`batalla_id`,`usuario_id`),
  KEY `idx_xp_usuario` (`usuario_id`),
  CONSTRAINT `xp_arena_ibfk_1` FOREIGN KEY (`batalla_id`) REFERENCES `batallas_arena` (`id`) ON DELETE CASCADE,
  CONSTRAINT `xp_arena_ibfk_2` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `xp_arena`
--

LOCK TABLES `xp_arena` WRITE;
/*!40000 ALTER TABLE `xp_arena` DISABLE KEYS */;
INSERT INTO `xp_arena` VALUES (69,28,'empate',0,0,'2026-11-28 14:16:36'),(69,29,'empate',0,0,'2026-11-28 14:16:36'),(73,28,'empate',0,0,'2026-11-28 15:07:46'),(73,29,'empate',0,0,'2026-11-28 15:07:46');
/*!40000 ALTER TABLE `xp_arena` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-01  3:31:50
