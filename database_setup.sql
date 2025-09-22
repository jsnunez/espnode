-- Script para crear base de datos MySQL para ESP8266 Cronómetro
-- Ejecutar este script en MySQL Workbench o línea de comandos

-- Crear base de datos
CREATE DATABASE IF NOT EXISTS espnode_db 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

-- Usar la base de datos
USE espnode_db;

-- Tabla para almacenar vueltas del cronómetro
CREATE TABLE IF NOT EXISTS vueltas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    serie VARCHAR(50) NOT NULL,
    vuelta INT NOT NULL,
    tiempoTotal INT NOT NULL COMMENT 'Tiempo total en milisegundos',
    tiempoVuelta INT NOT NULL COMMENT 'Tiempo de la vuelta en milisegundos',
    fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_serie (serie),
    INDEX idx_fecha (fecha),
    INDEX idx_serie_fecha (serie, fecha)
) ENGINE=InnoDB COMMENT='Registro de vueltas del cronómetro ESP8266';

-- Tabla para registrar conexiones/desconexiones de dispositivos
CREATE TABLE IF NOT EXISTS dispositivos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    dispositivo VARCHAR(100) NOT NULL,
    ip VARCHAR(45),
    estado ENUM('conectado', 'desconectado') NOT NULL,
    ultimo_heartbeat DATETIME,
    fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dispositivo (dispositivo),
    INDEX idx_estado (estado),
    INDEX idx_heartbeat (ultimo_heartbeat)
) ENGINE=InnoDB COMMENT='Registro de conexiones de dispositivos ESP8266';

-- Insertar datos de ejemplo (opcional)
INSERT INTO vueltas (serie, vuelta, tiempoTotal, tiempoVuelta, fecha) VALUES
('1', 1, 5000, 5000, '2025-09-21 10:00:00'),
('1', 2, 10500, 5500, '2025-09-21 10:00:05'),
('1', 3, 15200, 4700, '2025-09-21 10:00:10'),
('2', 1, 4800, 4800, '2025-09-21 11:00:00'),
('2', 2, 9900, 5100, '2025-09-21 11:00:05');

-- Mostrar estructura de las tablas
DESCRIBE vueltas;
DESCRIBE dispositivos;

-- Consultas útiles
SELECT 'Total de vueltas registradas:' as info, COUNT(*) as cantidad FROM vueltas;
SELECT 'Series únicas:' as info, COUNT(DISTINCT serie) as cantidad FROM vueltas;
SELECT 'Dispositivos registrados:' as info, COUNT(DISTINCT dispositivo) as cantidad FROM dispositivos;