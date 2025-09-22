#include <stdio.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>
#include <EEPROM.h>

// Configuración WiFi
const char* ssid = "SERRANO";
const char* password = "63344592dora";

// API en Node.js
const char* serverPath = "http://192.168.1.26:3001/api/vueltas";  
const char* serverPathConexion = "http://192.168.1.26:3001/api/conexion";
const char* heartbeatURL = "http://192.168.1.26:3001/api/heartbeat";

// Control WiFi y heartbeat
bool wifiAnterior = false;
unsigned long ultimaVerificacion = 0;
unsigned long ultimoHeartbeat = 0;
const unsigned long intervaloVerificacion = 5000;
const unsigned long intervaloHeartbeat = 5000;

// Botón y cronómetro
#define BUTTON_PIN 5      // Botón principal (iniciar/vuelta)
#define STOP_BUTTON_PIN 4 // Botón para parar cronómetro (D2 en NodeMCU)
int salida = 2;           // LED indicador
unsigned long startTime = 0;
unsigned long lastLapTime = 0;
bool running = false;
bool paused = false;
int lapCount = 0;

// Estados del LED
unsigned long lastLedUpdate = 0;
bool ledState = false;

// Debounce para ambos botones
unsigned long lastDebounceTime = 0;
unsigned long lastStopDebounceTime = 0;
unsigned long debounceDelay = 50;
bool lastButtonState = HIGH;
bool lastStopButtonState = HIGH;
bool buttonState = HIGH;
bool stopButtonState = HIGH;

// Estructura para guardar vueltas offline
struct VueltaOffline {
  int vuelta;
  unsigned long tiempoTotal;
  unsigned long tiempoVuelta;
  bool valido;
};

const int MAX_VUELTAS_OFFLINE = 50; // Máximo 50 vueltas guardadas offline
const int EEPROM_START = 0;
const int EEPROM_COUNT_ADDR = EEPROM_START;
const int EEPROM_DATA_ADDR = EEPROM_START + sizeof(int);
const int EEPROM_MAGIC = 0xABCD; // Número mágico para verificar si EEPROM está inicializada
const int EEPROM_MAGIC_ADDR = EEPROM_START + sizeof(int) + (MAX_VUELTAS_OFFLINE * sizeof(VueltaOffline));

void inicializarEEPROM() {
  // Verificar si la EEPROM ya está inicializada
  int magic = 0;
  EEPROM.get(EEPROM_MAGIC_ADDR, magic);
  
  if (magic != EEPROM_MAGIC) {
    Serial.println("🔧 Inicializando EEPROM por primera vez...");
    
    // Limpiar contador
    int count = 0;
    EEPROM.put(EEPROM_COUNT_ADDR, count);
    
    // Marcar como inicializada
    EEPROM.put(EEPROM_MAGIC_ADDR, EEPROM_MAGIC);
    EEPROM.commit();
    
    Serial.println("✅ EEPROM inicializada correctamente");
  } else {
    // Verificar que el contador sea válido
    int count = 0;
    EEPROM.get(EEPROM_COUNT_ADDR, count);
    
    if (count < 0 || count > MAX_VUELTAS_OFFLINE) {
      Serial.println("⚠️ Datos EEPROM corruptos, limpiando...");
      count = 0;
      EEPROM.put(EEPROM_COUNT_ADDR, count);
      EEPROM.commit();
    } else {
      Serial.println("📊 EEPROM OK - " + String(count) + " vueltas guardadas");
    }
  }
}

void setup() {
  Serial.begin(9600);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(STOP_BUTTON_PIN, INPUT_PULLUP);
  pinMode(salida, OUTPUT);
  
   // Inicializar EEPROM
  EEPROM.begin(512);
  
  // Verificar e inicializar EEPROM si es necesario
  inicializarEEPROM();
  
  Serial.println("🚀 Iniciando ESP8266 Cronómetro con almacenamiento offline...");
  Serial.println("🔘 Botón GPIO5: Iniciar/Vuelta");
  Serial.println("🛑 Botón GPIO4: Parar cronómetro");
  
  conectarWiFi();
}void conectarWiFi() {
  WiFi.begin(ssid, password);
  Serial.print("Conectando a WiFi");
  
  int intentos = 0;
  while (WiFi.status() != WL_CONNECTED && intentos < 20) {
    delay(500);
    Serial.print(".");
    intentos++;
  }
  
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ Conectado a WiFi");
    Serial.print("IP: ");
    Serial.println(WiFi.localIP());
    
    wifiAnterior = true;
    enviarNotificacionConexion("conectado");
    
    // Enviar datos guardados offline
    enviarDatosOffline();
  } else {
    Serial.println("\n❌ No se pudo conectar a WiFi - Modo offline");
    wifiAnterior = false;
  }
}

void guardarVueltaOffline(int vuelta, unsigned long tiempoTotal, unsigned long tiempoVuelta) {
  // Leer cantidad actual de vueltas guardadas
  int count = 0;
  EEPROM.get(EEPROM_COUNT_ADDR, count);
  
  // Verificar que el contador sea válido
  if (count < 0 || count >= MAX_VUELTAS_OFFLINE) {
    if (count < 0 || count > MAX_VUELTAS_OFFLINE) {
      Serial.println("⚠️ Contador EEPROM corrupto, reiniciando...");
      count = 0;
      EEPROM.put(EEPROM_COUNT_ADDR, count);
      EEPROM.commit();
    }
    
    if (count >= MAX_VUELTAS_OFFLINE) {
      Serial.println("⚠️ Almacenamiento offline lleno!");
      return;
    }
  }
  
  // Guardar nueva vuelta
  VueltaOffline nuevaVuelta = {vuelta, tiempoTotal, tiempoVuelta, true};
  int addr = EEPROM_DATA_ADDR + (count * sizeof(VueltaOffline));
  EEPROM.put(addr, nuevaVuelta);
  
  // Actualizar contador
  count++;
  EEPROM.put(EEPROM_COUNT_ADDR, count);
  EEPROM.commit();
  
  Serial.println("💾 Vuelta guardada offline (" + String(count) + "/" + String(MAX_VUELTAS_OFFLINE) + ")");
}

void enviarDatosOffline() {
  if (WiFi.status() != WL_CONNECTED) return;
  
  // Leer cantidad de vueltas guardadas
  int count = 0;
  EEPROM.get(EEPROM_COUNT_ADDR, count);
  
  // Verificar que el contador sea válido
  if (count < 0 || count > MAX_VUELTAS_OFFLINE) {
    Serial.println("⚠️ Contador EEPROM inválido: " + String(count) + " - Limpiando...");
    count = 0;
    EEPROM.put(EEPROM_COUNT_ADDR, count);
    EEPROM.commit();
    return;
  }
  
  if (count == 0) {
    Serial.println("📤 No hay datos offline para enviar");
    return;
  }
  
  Serial.println("📤 Enviando " + String(count) + " vueltas guardadas offline...");
  
  int exitosos = 0;
  for (int i = 0; i < count; i++) {
    VueltaOffline vuelta;
    int addr = EEPROM_DATA_ADDR + (i * sizeof(VueltaOffline));
    EEPROM.get(addr, vuelta);
    
    if (vuelta.valido && vuelta.vuelta > 0 && vuelta.vuelta < 1000) { // Validar datos
      if (enviarDatos(vuelta.vuelta, vuelta.tiempoTotal, vuelta.tiempoVuelta)) {
        exitosos++;
        delay(100); // Pequeña pausa entre envíos
      }
    } else {
      Serial.println("⚠️ Datos corruptos en posición " + String(i) + " - Saltando...");
    }
  }
  
  // Limpiar datos enviados exitosamente
  if (exitosos == count) {
    EEPROM.put(EEPROM_COUNT_ADDR, 0);
    EEPROM.commit();
    Serial.println("✅ Todos los datos offline enviados y limpiados (" + String(exitosos) + "/" + String(count) + ")");
  } else {
    Serial.println("⚠️ Algunos datos no se pudieron enviar (" + String(exitosos) + "/" + String(count) + ")");
  }
}

void enviarNotificacionConexion(String estado) {
  if (WiFi.status() != WL_CONNECTED) return;
  
  HTTPClient http;
  WiFiClient client;
  
  http.begin(client, serverPathConexion);
  http.addHeader("Content-Type", "application/json");
  
  String json = "{";
  json += "\"dispositivo\":\"ESP8266_Cronometro\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"estado\":\"" + estado + "\"";
  json += "}";
  
  int httpResponseCode = http.POST(json);
  
  if (httpResponseCode > 0) {
    Serial.println("✅ Notificación " + estado + " enviada");
  } else {
    Serial.println("❌ Error en notificación: " + String(httpResponseCode));
  }
  
  http.end();
}

void enviarHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;
  
  HTTPClient http;
  WiFiClient client;
  
  http.begin(client, heartbeatURL);
  http.addHeader("Content-Type", "application/json");
  
  // Determinar estado del cronómetro
  String cronometroEstado = "parado";
  if (running && !paused) {
    cronometroEstado = "corriendo";
  } else if (running && paused) {
    cronometroEstado = "pausado";
  }
  
  String json = "{";
  json += "\"dispositivo\":\"ESP8266_Cronometro\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"cronometro_estado\":\"" + cronometroEstado + "\"";
  json += "}";
  
  int httpResponseCode = http.POST(json);
  
  if (httpResponseCode > 0) {
    Serial.println("💚 Heartbeat enviado - Cronómetro: " + cronometroEstado);
  } else {
    Serial.println("❌ Error heartbeat: " + String(httpResponseCode));
  }
  
  http.end();
}

bool enviarDatos(int vuelta, unsigned long tiempoTotal, unsigned long tiempoVuelta) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("📶 Sin WiFi - Guardando offline...");
    guardarVueltaOffline(vuelta, tiempoTotal, tiempoVuelta);
    return false;
  }
  
  WiFiClient client;
  HTTPClient http;
  http.begin(client, serverPath);
  http.addHeader("Content-Type", "application/json");

  String json = "{\"vuelta\":" + String(vuelta) +
                ",\"tiempoTotal\":" + String(tiempoTotal) +
                ",\"tiempoVuelta\":" + String(tiempoVuelta) + "}";

  int httpResponseCode = http.POST(json);

  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.println("📩 Enviado online: " + response);
    http.end();
    return true;
  } else {
    Serial.println("⚠️ Error POST: " + String(httpResponseCode));
    Serial.println("📶 Guardando offline...");
    guardarVueltaOffline(vuelta, tiempoTotal, tiempoVuelta);
    http.end();
    return false;
  }
}

void verificarEstadoWiFi() {
  bool wifiActual = (WiFi.status() == WL_CONNECTED);
  
  if (wifiActual != wifiAnterior) {
    if (wifiActual) {
      Serial.println("🌐 WiFi reconectado!");
      Serial.print("IP: ");
      Serial.println(WiFi.localIP());
      enviarNotificacionConexion("conectado");
      enviarDatosOffline(); // Enviar datos guardados
    } else {
      Serial.println("🔴 WiFi desconectado - Modo offline activado");
    }
    wifiAnterior = wifiActual;
  }
}

// Función para manejar los estados del LED
void actualizarLED() {
  unsigned long ahora = millis();
  
  if (WiFi.status() != WL_CONNECTED) {
    // Sin WiFi: Parpadeo rápido (200ms)
    if (ahora - lastLedUpdate > 200) {
      ledState = !ledState;
      digitalWrite(salida, ledState);
      lastLedUpdate = ahora;
    }
  } else if (running && !paused) {
    // Cronómetro corriendo: Parpadeo medio (500ms)
    if (ahora - lastLedUpdate > 500) {
      ledState = !ledState;
      digitalWrite(salida, ledState);
      lastLedUpdate = ahora;
    }
  } else if (paused) {
    // Cronómetro en pausa: Parpadeo lento (1000ms)
    if (ahora - lastLedUpdate > 1000) {
      ledState = !ledState;
      digitalWrite(salida, ledState);
      lastLedUpdate = ahora;
    }
  } else {
    // Conectado y parado: LED encendido fijo
    digitalWrite(salida, HIGH);
  }
}

void loop() {
  // Verificar estado WiFi
  if (millis() - ultimaVerificacion > intervaloVerificacion) {
    verificarEstadoWiFi();
    ultimaVerificacion = millis();
  }
  
  // Enviar heartbeat si está conectado
  if (WiFi.status() == WL_CONNECTED && millis() - ultimoHeartbeat > intervaloHeartbeat) {
    enviarHeartbeat();
    ultimoHeartbeat = millis();
  }
  
  // Actualizar LED según el estado
  actualizarLED();
  
  // Lógica del botón principal (iniciar/vuelta)
  int reading = digitalRead(BUTTON_PIN);
  if (reading != lastButtonState) {
    lastDebounceTime = millis();
  }

  if ((millis() - lastDebounceTime) > debounceDelay) {
    if (reading != buttonState) {
      buttonState = reading;

      if (buttonState == LOW) {
        if (!running) {
          // Iniciar cronómetro
          startTime = millis();
          lastLapTime = startTime;
          lapCount = 1;
          running = true;
          paused = false;
          Serial.println("🚀 Cronómetro iniciado");
        } else if (!paused) {
          // Registrar vuelta
          unsigned long now = millis();
          unsigned long tiempoTotal = now - startTime;
          unsigned long tiempoVuelta = now - lastLapTime;
          lastLapTime = now;
    
          Serial.print("🏁 Vuelta ");
          Serial.print(lapCount);
          Serial.print(": Total=");
          Serial.print(tiempoTotal);
          Serial.print("ms | Lap=");
          Serial.print(tiempoVuelta);
          Serial.println("ms");

          enviarDatos(lapCount, tiempoTotal, tiempoVuelta);
          lapCount++;
        } else {
          // Reanudar desde pausa
          paused = false;
          Serial.println("▶️ Cronómetro reanudado");
        }
      }
    }
  }
  lastButtonState = reading;
  
  // Lógica del botón de parar
  int stopReading = digitalRead(STOP_BUTTON_PIN);
  if (stopReading != lastStopButtonState) {
    lastStopDebounceTime = millis();
  }

  if ((millis() - lastStopDebounceTime) > debounceDelay) {
    if (stopReading != stopButtonState) {
      stopButtonState = stopReading;

      if (stopButtonState == LOW && running) {
        if (!paused) {
          // Pausar cronómetro
          paused = true;
          Serial.println("⏸️ Cronómetro pausado - Presiona GPIO5 para reanudar o GPIO4 para parar");
        } else {
          // Parar completamente
          running = false;
          paused = false;
          lapCount = 0;
          Serial.println("🛑 Cronómetro parado");
        }
      }
    }
  }
  lastStopButtonState = stopReading;
}