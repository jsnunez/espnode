# ESP8266 Cronómetro - Node.js Application

Una aplicación completa para gestión de datos de cronómetro con ESP8266, almacenamiento offline y visualización web en tiempo real.

## Características

- ✅ Backend Node.js con Express y MySQL
- ✅ Frontend web con Chart.js para visualización de datos
- ✅ Integración ESP8266 con almacenamiento offline en EEPROM
- ✅ Sistema de heartbeat para detección de conexión/desconexión
- ✅ Indicadores LED para estados del cronómetro
- ✅ Control dual con botones para start/stop y pause/resume
- ✅ Manejo de zona horaria de Colombia
- ✅ Filtros por fecha y serie

## Requisitos Previos

### 1. Node.js
- Descargar e instalar desde: https://nodejs.org/
- Versión recomendada: LTS (16.x o superior)

### 2. MySQL Server
- **Opción 1 (Recomendada):** XAMPP
  - Descargar desde: https://www.apachefriends.org/
  - Incluye MySQL, phpMyAdmin y Apache
  - Fácil de instalar y gestionar

- **Opción 2:** MySQL Community Server
  - Descargar desde: https://dev.mysql.com/downloads/mysql/
  - Instalación independiente

### 3. Arduino IDE (para ESP8266)
- Descargar desde: https://www.arduino.cc/en/software
- Instalar board manager para ESP8266

## Instalación

### 1. Clonar/Descargar el proyecto
```bash
# Si tienes el proyecto en un repositorio
git clone <url-del-repositorio>

# O simplemente descargar los archivos
```

### 2. Instalar dependencias del backend
```bash
cd backend
npm install
```

### 3. Configurar MySQL

#### Opción A: Usando XAMPP (Recomendado)
1. Instalar XAMPP
2. Abrir XAMPP Control Panel
3. Iniciar "MySQL" 
4. Hacer clic en "Admin" para abrir phpMyAdmin
5. Ejecutar el script `database_setup.sql`

#### Opción B: MySQL Command Line
```bash
# Conectar a MySQL
mysql -u root -p

# Ejecutar script de base de datos
source database_setup.sql
```

#### Opción C: MySQL Workbench
1. Abrir MySQL Workbench
2. Conectar al servidor local
3. Abrir y ejecutar `database_setup.sql`

### 4. Configurar credenciales de MySQL
Editar `index_mysql.js` si es necesario:
```javascript
const pool = mysql.createPool({
  host: 'localhost',
  user: 'root',          // Cambiar si es necesario
  password: '',          // Agregar password si es necesario
  database: 'espnode_db',
  port: 3306
});
```

## Uso

### 1. Iniciar el servidor backend
```bash
cd backend
node index_mysql.js
```

El servidor estará disponible en: http://localhost:3000

### 2. Abrir la interfaz web
Abrir en navegador: `frontend/index.html` o configurar un servidor web local.

### 3. Configurar ESP8266
1. Abrir `esp8266_offline_storage.ino` en Arduino IDE
2. Modificar credenciales WiFi:
```cpp
const char* ssid = "TU_WIFI";
const char* password = "TU_PASSWORD";
```
3. Modificar IP del servidor:
```cpp
const char* serverURL = "http://192.168.1.100:3000"; // IP de tu PC
```
4. Cargar el código al ESP8266

## Estructura del Proyecto

```
espnode/
├── backend/
│   ├── package.json         # Dependencias Node.js
│   ├── index.js            # Backend original (SQLite)
│   └── index_mysql.js      # Backend MySQL (NUEVO)
├── frontend/
│   ├── index.html          # Interfaz web principal
│   ├── app.js             # JavaScript del frontend
│   └── style.css          # Estilos CSS
├── esp8266_offline_storage.ino  # Código ESP8266
├── database_setup.sql      # Script de base de datos
└── README.md              # Este archivo
```

## API Endpoints

### Datos del Cronómetro
- `GET /api/vueltas` - Obtener todas las vueltas
- `POST /api/vueltas` - Registrar nueva vuelta
- `GET /api/series` - Obtener lista de series

### Control de Dispositivos
- `POST /api/conectado` - Notificar conexión
- `POST /api/heartbeat` - Enviar señal de vida
- `GET /api/dispositivos` - Estado de dispositivos

### Filtros
- `GET /api/vueltas?serie=X` - Filtrar por serie
- `GET /api/vueltas?fecha=YYYY-MM-DD` - Filtrar por fecha

## Características del ESP8266

### Estados LED
- **Encendido fijo:** Conectado WiFi, cronómetro detenido
- **Parpadeo lento:** Cronómetro corriendo
- **Parpadeo rápido:** Cronómetro en pausa
- **Apagado:** Sin conexión WiFi

### Control de Botones
- **Botón 1 (Pin 0):** Start/Stop cronómetro
- **Botón 2 (Pin 2):** Pause/Resume cronómetro

### Almacenamiento Offline
- Los datos se guardan en EEPROM cuando no hay WiFi
- Al reconectarse, envía automáticamente los datos almacenados
- Capacidad para ~100 vueltas offline

## Solución de Problemas

### Backend no inicia
1. Verificar que MySQL esté corriendo
2. Verificar credenciales en `index_mysql.js`
3. Verificar que la base de datos `espnode_db` exista

### ESP8266 no conecta
1. Verificar credenciales WiFi
2. Verificar IP del servidor en el código
3. Verificar que el puerto 3000 no esté bloqueado

### No se ven datos en la web
1. Verificar que el backend esté corriendo
2. Abrir consola del navegador para ver errores
3. Verificar CORS si se accede desde diferente origen

## Desarrollo

### Cambiar a SQLite (desarrollo local)
Si prefieres usar SQLite para desarrollo:
```bash
# En backend/
node index.js  # En lugar de index_mysql.js
```

### Logs y Debug
El servidor muestra logs detallados en consola:
- Conexiones de dispositivos
- Registros de vueltas
- Estado de heartbeat

## Créditos

Aplicación desarrollada para gestión de cronómetro con ESP8266, incluyendo:
- Almacenamiento offline con EEPROM
- Interfaz web en tiempo real
- Sistema de monitoreo con heartbeat
- Base de datos MySQL para producción