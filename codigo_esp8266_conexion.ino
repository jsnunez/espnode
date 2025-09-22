#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClientSecure.h>

// Configuración WiFi
const char* ssid = "SERRANO";
const char* password = "63344592dora";

// URL del servidor Node.js
const char* serverURL = "http://TU_IP_LOCAL:3001/api/conexion"; // Cambia TU_IP_LOCAL por tu IP
const char* heartbeatURL = "http://TU_IP_LOCAL:3001/api/heartbeat"; // Para señales de vida

bool wifiAnterior = false;
unsigned long ultimaVerificacion = 0;
unsigned long ultimoHeartbeat = 0;
const unsigned long intervaloVerificacion = 5000; // Verificar cada 5 segundos
const unsigned long intervaloHeartbeat = 30000; // Heartbeat cada 30 segundos

void setup() {
  Serial.begin(9600);
  
  // Conectar a WiFi
  WiFi.begin(ssid, password);
  Serial.print("Conectando a WiFi");
  
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  
  Serial.println(" Conectado!");
  Serial.print("IP local: ");
  Serial.println(WiFi.localIP());
  
  wifiAnterior = true;
  // Enviar notificación de conexión
  enviarNotificacionConexion("conectado");
}

void enviarNotificacionConexion(String estado) {
  HTTPClient http;
  WiFiClient client;
  
  http.begin(client, serverURL);
  http.addHeader("Content-Type", "application/json");
  
  // Crear JSON con datos de conexión/desconexión
  String json = "{";
  json += "\"dispositivo\":\"ESP8266_Cronometro\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"estado\":\"" + estado + "\"";
  json += "}";
  
  int httpResponseCode = http.POST(json);
  
  if (httpResponseCode > 0) {
    String response = http.getString();
    Serial.println("✅ Notificación " + estado + " enviada exitosamente");
    Serial.println("Respuesta: " + response);
  } else {
    Serial.print("❌ Error al enviar notificación: ");
    Serial.println(httpResponseCode);
  }
  
  http.end();
}

void enviarHeartbeat() {
  if (WiFi.status() != WL_CONNECTED) return;
  
  HTTPClient http;
  WiFiClient client;
  
  http.begin(client, heartbeatURL);
  http.addHeader("Content-Type", "application/json");
  
  // Crear JSON con datos del heartbeat
  String json = "{";
  json += "\"dispositivo\":\"ESP8266_Cronometro\",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\"";
  json += "}";
  
  int httpResponseCode = http.POST(json);
  
  if (httpResponseCode > 0) {
    Serial.println("💚 Heartbeat enviado");
  } else {
    Serial.print("❌ Error en heartbeat: ");
    Serial.println(httpResponseCode);
  }
  
  http.end();
}

void verificarEstadoWiFi() {
  bool wifiActual = (WiFi.status() == WL_CONNECTED);
  
  // Si cambió el estado del WiFi
  if (wifiActual != wifiAnterior) {
    if (wifiActual) {
      Serial.println("🌐 WiFi reconectado!");
      Serial.print("IP: ");
      Serial.println(WiFi.localIP());
      enviarNotificacionConexion("conectado");
    } else {
      Serial.println("🔴 WiFi desconectado!");
      // Intentar enviar notificación de desconexión si es posible
      enviarNotificacionConexion("desconectado");
    }
    wifiAnterior = wifiActual;
  }
}

void loop() {
  // Verificar estado WiFi cada cierto tiempo
  if (millis() - ultimaVerificacion > intervaloVerificacion) {
    verificarEstadoWiFi();
    ultimaVerificacion = millis();
  }
  
  // Enviar heartbeat cada 30 segundos si está conectado
  if (WiFi.status() == WL_CONNECTED && millis() - ultimoHeartbeat > intervaloHeartbeat) {
    enviarHeartbeat();
    ultimoHeartbeat = millis();
  }
  
  // Tu código principal aquí
  delay(1000);
}