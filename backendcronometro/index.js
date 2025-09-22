import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import { DateTime } from 'luxon';

const app = express();
const port = 3001;

app.use(cors());
app.use(express.json());

// Configuración de MySQL
const dbConfig = {
  host: 'localhost',
  user: 'root',           // Cambia por tu usuario MySQL
  password: '12345',           // Sin password para XAMPP por defecto
  database: 'espnode_db',
  timezone: '-05:00'      // Zona horaria de Colombia (UTC-5)
};

// Pool de conexiones MySQL
const pool = mysql.createPool(dbConfig);

// Función helper para fechas de Colombia
function fechaColombia() {
  // Colombia está en UTC-5 (sin cambio de horario de verano)
  return DateTime.now().setZone('America/Bogota').toFormat('yyyy-MM-dd HH:mm:ss');
}

// Función para convertir fecha a zona horaria de Colombia
function convertirAFechaColombia(fecha) {
  return DateTime.fromJSDate(new Date(fecha)).setZone('America/Bogota').toFormat('yyyy-MM-dd HH:mm:ss');
}

// Función para obtener fecha y hora actual en formato legible para Colombia
function fechaLegibleColombia() {
  return DateTime.now().setZone('America/Bogota').toFormat('dd/MM/yyyy HH:mm:ss');
}

// Crear base de datos y tablas si no existen
async function initializeDatabase() {
  try {
    // Crear base de datos si no existe
    const connection = await mysql.createConnection({
      host: dbConfig.host,
      user: dbConfig.user,
      password: dbConfig.password
    });
    
    await connection.execute(`CREATE DATABASE IF NOT EXISTS ${dbConfig.database}`);
    await connection.end();
    
    // Crear tablas
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS vueltas (
        id INT AUTO_INCREMENT PRIMARY KEY,
        serie VARCHAR(50),
        vuelta INT,
        tiempoTotal INT,
        tiempoVuelta INT,
        fecha DATETIME,
        INDEX idx_serie (serie),
        INDEX idx_fecha (fecha)
      )
    `);
    
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS dispositivos (
        id INT AUTO_INCREMENT PRIMARY KEY,
        dispositivo VARCHAR(100),
        ip VARCHAR(45),
        ultimo_heartbeat DATETIME,
        estado VARCHAR(20),
        cronometro_estado VARCHAR(20) DEFAULT 'parado',
        fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    console.log('✅ Base de datos MySQL inicializada correctamente');
  } catch (error) {
    console.error('❌ Error inicializando base de datos:', error);
    process.exit(1);
  }
}

// Almacenar dispositivos conectados
let dispositivosConectados = new Map();

// Endpoint para recibir datos
let serieActual = 1;
app.post('/api/vueltas', async (req, res) => {
  const { vuelta, tiempoTotal, tiempoVuelta } = req.body;
  
  if (vuelta && tiempoTotal && tiempoVuelta) {
    try {
      console.log(`📥 Datos recibidos - Serie: ${serieActual}, Vuelta: ${vuelta}, Tiempo Total: ${tiempoTotal}, Tiempo Vuelta: ${tiempoVuelta}`);
      
      // Si la vuelta es 1, incrementar la serie
      if (vuelta == 1) {
        const [rows] = await pool.execute('SELECT MAX(CAST(serie AS UNSIGNED)) as maxSerie FROM vueltas');
        serieActual = (rows[0] && rows[0].maxSerie) ? parseInt(rows[0].maxSerie) + 1 : 1;
      }
      
      const fechaActual = fechaColombia();
      const [result] = await pool.execute(
        'INSERT INTO vueltas (serie, vuelta, tiempoTotal, tiempoVuelta, fecha) VALUES (?, ?, ?, ?, ?)',
        [serieActual.toString(), vuelta, tiempoTotal, tiempoVuelta, fechaActual]
      );
      
      res.json({ id: result.insertId, serie: serieActual });
    } catch (error) {
      console.error('Error insertando vuelta:', error);
      res.status(500).json({ error: error.message });
    }
  } else {
    res.status(400).json({ error: 'Datos incompletos' });
  }
});

// Endpoint para obtener todos los datos
app.get('/api/vueltas', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM vueltas ORDER BY fecha DESC');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint temporal para ver todos los datos crudos
app.get('/api/debug/vueltas', async (req, res) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM vueltas ORDER BY fecha DESC');
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener series únicas
app.get('/api/series', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT serie, MAX(fecha) as ultima_fecha 
      FROM vueltas 
      GROUP BY serie 
      ORDER BY ultima_fecha DESC
    `);
    res.json(rows.map(r => r.serie));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener fechas únicas por serie
app.get('/api/fechas/:serie', async (req, res) => {
  const serie = req.params.serie;
  try {
    const [rows] = await pool.execute(
      'SELECT DISTINCT DATE(fecha) as fecha FROM vueltas WHERE serie = ? ORDER BY fecha DESC', 
      [serie]
    );
    
    // Convertir fechas a formato más legible para el frontend
    const fechasFormateadas = rows.map(r => {
      const fecha = new Date(r.fecha + 'T00:00:00.000Z'); // Agregar timestamp para evitar problemas de zona horaria
      return {
        valor: r.fecha, // Usar fecha solo (YYYY-MM-DD) para la consulta
        texto: fecha.toLocaleDateString('es-CO', { 
          year: 'numeric', 
          month: '2-digit', 
          day: '2-digit' 
        }) // Formato dd/mm/yyyy para mostrar
      };
    });
    
    res.json(fechasFormateadas);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener vueltas por serie y fecha
app.get('/api/vueltas/:serie/:fecha', async (req, res) => {
  const { serie, fecha } = req.params;
  try {
    // Extraer solo la fecha (YYYY-MM-DD) del parámetro, ignorando la hora
    const fechaSolo = fecha.split('T')[0]; // Convertir "2025-09-21T05:00:00.000Z" a "2025-09-21"
    
    const [rows] = await pool.execute(
      'SELECT * FROM vueltas WHERE serie = ? AND DATE(fecha) = ? ORDER BY fecha DESC', 
      [serie, fechaSolo]
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener el conteo de vueltas por serie y fecha
app.get('/api/vueltas/count/:serie/:fecha', async (req, res) => {
  const { serie, fecha } = req.params;
  try {
    // Extraer solo la fecha (YYYY-MM-DD) del parámetro, ignorando la hora
    const fechaSolo = fecha.split('T')[0];
    
    const [rows] = await pool.execute(
      'SELECT COUNT(*) as total FROM vueltas WHERE serie = ? AND DATE(fecha) = ?', 
      [serie, fechaSolo]
    );
    res.json({ count: rows[0].total });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para notificar conexión/desconexión de ESP8266
app.post('/api/conexion', async (req, res) => {
  const { dispositivo, ip, estado, cronometro_estado } = req.body;
  const fechaActual = fechaColombia();
  const nombreDispositivo = dispositivo || 'ESP8266';
  
  try {
    // Verificar si el dispositivo ya existe
    const [existingDevice] = await pool.execute(
      'SELECT * FROM dispositivos WHERE dispositivo = ?',
      [nombreDispositivo]
    );
    
    if (existingDevice.length > 0) {
      // Actualizar dispositivo existente
      await pool.execute(
        'UPDATE dispositivos SET estado = ?, ultimo_heartbeat = ?, ip = ?, cronometro_estado = ? WHERE dispositivo = ?',
        [estado, fechaActual, ip || 'N/A', cronometro_estado || 'parado', nombreDispositivo]
      );
    } else {
      // Crear nuevo dispositivo
      await pool.execute(
        'INSERT INTO dispositivos (dispositivo, ip, estado, ultimo_heartbeat, cronometro_estado) VALUES (?, ?, ?, ?, ?)',
        [nombreDispositivo, ip || 'N/A', estado, fechaActual, cronometro_estado || 'parado']
      );
    }
    
    if (estado === 'conectado') {
      console.log(`🌐 ESP8266 conectado: ${nombreDispositivo} - IP: ${ip || 'N/A'} - ${fechaActual}`);
    } else if (estado === 'desconectado') {
      console.log(`🔴 ESP8266 desconectado: ${nombreDispositivo} - ${fechaActual}`);
    }
    
    res.json({ 
      mensaje: `${estado === 'conectado' ? 'Conexión' : 'Desconexión'} registrada exitosamente`,
      fecha: fechaActual,
      estado: estado
    });
  } catch (error) {
    console.error('Error guardando conexión:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para heartbeat (señal de vida)
app.post('/api/heartbeat', async (req, res) => {
  const { dispositivo, ip, cronometro_estado } = req.body;
  const fechaActual = fechaColombia();
  const nombreDispositivo = dispositivo || 'ESP8266';
  
  try {
    // Actualizar último heartbeat en memoria
    const estadoAnterior = dispositivosConectados.get(nombreDispositivo);
    dispositivosConectados.set(nombreDispositivo, {
      ip: ip || 'N/A',
      ultimoHeartbeat: Date.now(),
      fecha: fechaActual,
      cronometroEstado: cronometro_estado || 'parado' // nuevo campo
    });
    
    // Verificar si el dispositivo ya existe en la base de datos
    const [existingDevice] = await pool.execute(
      'SELECT * FROM dispositivos WHERE dispositivo = ?',
      [nombreDispositivo]
    );
    
    if (existingDevice.length > 0) {
      // Actualizar dispositivo existente incluyendo estado del cronómetro
      await pool.execute(
        'UPDATE dispositivos SET estado = ?, ultimo_heartbeat = ?, ip = ?, cronometro_estado = ? WHERE dispositivo = ?',
        ['conectado', fechaActual, ip || 'N/A', cronometro_estado || 'parado', nombreDispositivo]
      );
    } else {
      // Crear nuevo dispositivo
      await pool.execute(
        'INSERT INTO dispositivos (dispositivo, ip, estado, ultimo_heartbeat, cronometro_estado) VALUES (?, ?, ?, ?, ?)',
        [nombreDispositivo, ip || 'N/A', 'conectado', fechaActual, cronometro_estado || 'parado']
      );
    }
    
    // Si es la primera vez que recibimos heartbeat, mostrar conexión
    if (!estadoAnterior) {
      console.log(`💚 ${nombreDispositivo} enviando heartbeat - IP: ${ip || 'N/A'}`);
    }
    
    res.json({ 
      mensaje: 'Heartbeat recibido',
      fecha: fechaActual,
      estado: 'activo'
    });
  } catch (error) {
    console.error('Error actualizando heartbeat:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener estado de dispositivos
app.get('/api/dispositivos', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM dispositivos ORDER BY fecha_creacion DESC LIMIT 50'
    );
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obtener hora actual de Colombia
app.get('/api/tiempo-colombia', (req, res) => {
  res.json({
    fecha_hora: fechaColombia(),
    fecha_legible: fechaLegibleColombia(),
    zona_horaria: 'America/Bogota',
    utc_offset: '-05:00',
    timestamp: Date.now()
  });
});

// Verificar dispositivos desconectados cada 7 segundos
setInterval(async () => {
  const ahora = Date.now();
  const timeout = 10000; // 10 segundos sin heartbeat = desconectado
  
  for (const [dispositivo, datos] of dispositivosConectados) {
    if (ahora - datos.ultimoHeartbeat > timeout) {
      console.log(`🔴 ${dispositivo} desconectado (sin heartbeat por más de 10 seg)`);
      
      // Actualizar estado en base de datos (solo cambiar estado, no crear nuevo registro)
      try {
        const fechaActual = fechaColombia();
        await pool.execute(
          'UPDATE dispositivos SET estado = ?, ultimo_heartbeat = ? WHERE dispositivo = ?',
          ['desconectado', fechaActual, dispositivo]
        );
      } catch (error) {
        console.error('Error registrando desconexión en BD:', error);
      }
      
      // Eliminar de memoria
      dispositivosConectados.delete(dispositivo);
    }
  }
}, 7000);

// Inicializar base de datos y servidor
initializeDatabase().then(() => {
  app.listen(port, () => {
    console.log(`🚀 API MySQL escuchando en http://localhost:${port}`);
    console.log(`📊 Base de datos: ${dbConfig.database}`);
  });
}).catch(err => {
  console.error('❌ Error al inicializar la aplicación:', err);
  process.exit(1);
});