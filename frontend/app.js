// Configuración del servidor
const API_BASE_URL = 'http://localhost:3001/api';

// Cargar Chart.js dinámicamente
function cargarChartJs(callback) {
  if (window.Chart) return callback();
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/chart.js';
  script.onload = callback;
  document.head.appendChild(script);
}

let vueltasGraficadas = [];
let chartInstance = null;
let pollingInterval = null;
let ultimoConteoVueltas = 0; // Para detectar cambios

function mostrarGrafica() {
  cargarChartJs(() => {
    const ctx = document.getElementById('grafica').getContext('2d');
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: vueltasGraficadas.map(v => `Vuelta ${v.vuelta}`),
        datasets: [{
          label: 'Tiempo de Vuelta (s)',
          data: vueltasGraficadas.map(v => (v.tiempoVuelta / 1000).toFixed(2)),
          borderColor: 'rgb(75, 192, 192)',
          backgroundColor: 'rgba(75, 192, 192, 0.2)',
          tension: 0.1
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { position: 'top' },
          title: { display: true, text: 'Tiempos de Vueltas' }
        },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'Tiempo (s)' } }
        }
      }
    });
  });
}

async function cargarSeries() {
  const res = await fetch(`${API_BASE_URL}/series`);
  const series = await res.json();
  const selectSerie = document.getElementById('serie-select');
  selectSerie.innerHTML = '';
  series.forEach((s, i) => {
    const option = document.createElement('option');
    option.value = s;
    option.textContent = `Serie ${s}`;
    selectSerie.appendChild(option);
  });
  if (series.length) {
    selectSerie.value = series[0];
    cargarFechas(series[0]);
  }
}

async function cargarFechas(serie) {
  const res = await fetch(`${API_BASE_URL}/fechas/${serie}`);
  const fechas = await res.json();
  const selectFecha = document.getElementById('fecha-select');
  selectFecha.innerHTML = '';
  
  fechas.forEach((f, i) => {
    const option = document.createElement('option');
    option.value = f.valor; // Usar el valor original para la consulta
    option.textContent = f.texto; // Mostrar formato legible
    selectFecha.appendChild(option);
  });
  
  if (fechas.length) {
    selectFecha.value = fechas[0].valor; // última fecha como predeterminada
    cargarVueltasPorSerieFecha(document.getElementById('serie-select').value, fechas[0].valor);
  }
}

async function cargarVueltasPorSerieFecha(serie, fecha, iniciar = true) {
  const res = await fetch(`${API_BASE_URL}/vueltas/${serie}/${fecha}`);
  const vueltas = await res.json();
  const tbody = document.querySelector('#vueltas-table tbody');
  tbody.innerHTML = '';
  vueltasGraficadas = vueltas;
  
  // Actualizar el conteo para el polling inteligente
  ultimoConteoVueltas = vueltas.length;
  
  // Solo limpiar el polling si vamos a iniciar uno nuevo
  if (iniciar && pollingInterval) {
    clearInterval(pollingInterval);
  }
  
  vueltas.forEach((v, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${index + 1}</td>
      <td>${v.vuelta}</td>
      <td>${(v.tiempoTotal / 1000).toFixed(2)}s</td>
      <td>${(v.tiempoVuelta / 1000).toFixed(2)}s</td>
      <td>${new Date(v.fecha).toLocaleString()}</td>
    `;
    tbody.appendChild(tr);
  });
  mostrarGrafica();
  if (iniciar) iniciarPolling(serie, fecha);
}

async function verificarNuevosDatos(serie, fecha) {
  try {
    const res = await fetch(`${API_BASE_URL}/vueltas/count/${serie}/${fecha}`);
    const data = await res.json();
    const nuevoConteo = data.count;
    
    if (nuevoConteo !== ultimoConteoVueltas) {
      console.log(`🆕 Nuevos datos detectados! Conteo anterior: ${ultimoConteoVueltas}, nuevo: ${nuevoConteo}`);
      ultimoConteoVueltas = nuevoConteo;
      await cargarVueltasPorSerieFecha(serie, fecha, false);
      return true; // Hubo cambios
    }
    return false; // No hubo cambios
  } catch (error) {
    console.error('Error verificando nuevos datos:', error);
    return false;
  }
}

function iniciarPolling(serie, fecha) {
  // Limpiar cualquier polling anterior
  if (pollingInterval) {
    clearInterval(pollingInterval);
  }
  
  console.log(`🔄 Iniciando polling inteligente para serie ${serie}, fecha ${fecha}`);
  
  pollingInterval = setInterval(async () => {
    try {
      const huboCambios = await verificarNuevosDatos(serie, fecha);
      if (!huboCambios) {
        console.log(`✅ Sin cambios - datos actualizados`);
      }
    } catch (error) {
      console.error('Error en polling:', error);
    }
  }, 2000); // Verificar cada 2 segundos en lugar de 5
}

document.addEventListener('DOMContentLoaded', () => {
  cargarSeries();
  cargarEstadoDispositivos(); // Cargar estado inicial
  iniciarMonitoreoDispositivos(); // Iniciar monitoreo continuo
  
  document.getElementById('serie-select').addEventListener('change', (e) => {
    // Limpiar polling actual
    if (pollingInterval) {
      clearInterval(pollingInterval);
      console.log('🛑 Polling detenido por cambio de serie');
    }
    cargarFechas(e.target.value);
  });
  document.getElementById('fecha-select').addEventListener('change', (e) => {
    // Limpiar polling actual
    if (pollingInterval) {
      clearInterval(pollingInterval);
      console.log('🛑 Polling detenido por cambio de fecha');
    }
    const serie = document.getElementById('serie-select').value;
    cargarVueltasPorSerieFecha(serie, e.target.value);
  });
});

// Funciones para manejo de estado de dispositivos
async function cargarEstadoDispositivos() {
  try {
    const res = await fetch(`${API_BASE_URL}/dispositivos`);
    const dispositivos = await res.json();
    mostrarEstadoDispositivos(dispositivos);
  } catch (error) {
    console.error('Error cargando estado de dispositivos:', error);
    mostrarErrorDispositivos();
  }
}

function mostrarEstadoDispositivos(dispositivos) {
  const container = document.getElementById('dispositivos-container');
  
  if (dispositivos.length === 0) {
    container.innerHTML = `
      <div class="device-item">
        <span class="device-name">Sin dispositivos</span>
        <span class="device-status-indicator unknown">●</span>
        <span class="device-info">No hay dispositivos registrados</span>
      </div>
    `;
    return;
  }
  
  container.innerHTML = dispositivos.map(dispositivo => {
    const estado = dispositivo.estado || 'unknown';
    const cronometroEstado = dispositivo.cronometro_estado || 'parado';
    const ultimoHeartbeat = dispositivo.ultimo_heartbeat ? 
      new Date(dispositivo.ultimo_heartbeat).toLocaleString() : 'N/A';
    const ip = dispositivo.ip || 'N/A';
    
    let estadoTexto = '';
    let cronometroInfo = '';
    
    // Determinar texto del estado de conexión
    switch(estado) {
      case 'conectado':
        estadoTexto = `Conectado - IP: ${ip}`;
        break;
      case 'desconectado':
        estadoTexto = `Desconectado - Último: ${ultimoHeartbeat}`;
        break;
      default:
        estadoTexto = 'Estado desconocido';
    }
    
    // Crear indicador del cronómetro solo si está conectado
    if (estado === 'conectado') {
      let cronometroTexto = '';
      switch(cronometroEstado) {
        case 'corriendo':
          cronometroTexto = '⏱️ Corriendo';
          break;
        case 'pausado':
          cronometroTexto = '⏸️ Pausado';
          break;
        case 'parado':
        default:
          cronometroTexto = '⏹️ Parado';
          break;
      }
      cronometroInfo = `<span class="cronometro-status ${cronometroEstado}">${cronometroTexto}</span>`;
    }
    
    return `
      <div class="device-item">
        <span class="device-name">${dispositivo.dispositivo}</span>
        <span class="device-status-indicator ${estado}">●</span>
        <span class="device-info">${estadoTexto}</span>
        ${cronometroInfo}
      </div>
    `;
  }).join('');
}

function mostrarErrorDispositivos() {
  const container = document.getElementById('dispositivos-container');
  container.innerHTML = `
    <div class="device-item">
      <span class="device-name">Error</span>
      <span class="device-status-indicator unknown">●</span>
      <span class="device-info">Error conectando al servidor</span>
    </div>
  `;
}

function iniciarMonitoreoDispositivos() {
  // Actualizar estado cada 5 segundos
  setInterval(cargarEstadoDispositivos, 5000);
}