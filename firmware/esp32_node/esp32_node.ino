// Bridge SHM node: ESP32 DevKit + MPU6050 (GY-521) -> POST /api/telemetry over the offline LAN.
// Arduino IDE: install "ESP32 by Espressif" boards package; board = "ESP32 Dev Module". No extra libraries needed.
// Flash one board per node, changing only NODE_ID.
//
// Design: a high-priority task samples the sensor at exactly 100 Hz into a queue, while loop() drains the queue and
// uploads batches. A slow or failed POST therefore never causes missed or mis-timestamped samples.

#include <HTTPClient.h>
#include <WiFi.h>
#include <Wire.h>

// ---- EDIT THESE ----
const char *NODE_ID = "NODE-1";             // NODE-1 (left), NODE-2 (mid-span), NODE-3 (right)
const char *WIFI_SSID = "YOUR_ROUTER_SSID";
const char *WIFI_PASS = "YOUR_ROUTER_PASSWORD";
const char *SERVER_URL = "http://10.0.0.2:3000/api/telemetry";  // laptop LAN IP
// --------------------

const int SDA_PIN = 21, SCL_PIN = 22;
uint8_t MPU_ADDR = 0x68;                     // auto-detected: 0x68 (AD0=GND) or 0x69 (AD0=3V3)
const TickType_t SAMPLE_PERIOD_TICKS = pdMS_TO_TICKS(10);  // 100 Hz
const int BATCH = 25;                        // 25 samples per POST = 4 requests/s
const int QUEUE_LEN = 600;                   // ~6 s of buffered samples if the network stalls
const uint16_t HTTP_TIMEOUT_MS = 1500;

struct Sample { uint64_t tMs; float ax, ay, az; };
QueueHandle_t sampleQueue;

// Epoch clock aligned to the laptop: epochMs = millis() + epochBaseMs
volatile int64_t epochBaseMs = 0;
float syncErrMs = 0;  // half round-trip of the best sync exchange = clock offset uncertainty

void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR); Wire.write(reg); Wire.write(val); Wire.endTransmission();
}

void mpuInit() {
  Wire.begin(SDA_PIN, SCL_PIN, 100000);
  Wire.setTimeOut(50);
  for (uint8_t addr : {0x68, 0x69}) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) { MPU_ADDR = addr; Serial.printf("I2C device found at 0x%02X\n", addr); break; }
  }
  mpuWrite(0x6B, 0x00);  // wake up
  delay(100);
  mpuWrite(0x1C, 0x00);  // accel range +-2 g (16384 LSB/g)
  mpuWrite(0x1A, 0x03);  // digital low-pass ~44 Hz
}

uint8_t mpuWhoAmI() {
  Wire.beginTransmission(MPU_ADDR); Wire.write(0x75);
  if (Wire.endTransmission(false) != 0) return 0xFF;
  if (Wire.requestFrom((int)MPU_ADDR, 1) != 1) return 0xFF;
  return Wire.read();
}

bool readAccel(float &ax, float &ay, float &az) {
  Wire.beginTransmission(MPU_ADDR); Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)MPU_ADDR, 6) != 6) return false;
  int16_t x = (Wire.read() << 8) | Wire.read();
  int16_t y = (Wire.read() << 8) | Wire.read();
  int16_t z = (Wire.read() << 8) | Wire.read();
  ax = x / 16384.0f; ay = y / 16384.0f; az = z / 16384.0f;
  return true;
}

// Sampler task (core 0): exact 100 Hz timing via vTaskDelayUntil; only this task touches the I2C bus.
void samplerTask(void *) {
  TickType_t last = xTaskGetTickCount();
  uint32_t lastWarn = 0;
  for (;;) {
    vTaskDelayUntil(&last, SAMPLE_PERIOD_TICKS);
    Sample s;
    if (readAccel(s.ax, s.ay, s.az)) {
      s.tMs = (uint64_t)((int64_t)millis() + epochBaseMs);
      xQueueSend(sampleQueue, &s, 0);  // drop the sample if the queue is full
    } else if (millis() - lastWarn > 2000) {
      lastWarn = millis();
      Serial.println("MPU6050 read failed: no samples. Check wiring.");
    }
  }
}

// NTP-style clock alignment against the laptop: GET /api/telemetry returns serverTimeMs.
// The exchange with the smallest round trip wins; half of it is the residual clock error (clockOffsetMs).
void syncClock() {
  HTTPClient http;
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.begin(SERVER_URL);
  uint32_t t0 = millis();
  int code = http.GET();
  uint32_t t1 = millis();
  Serial.printf("sync GET %s -> code %d (%s)\n", SERVER_URL, code, code > 0 ? "ok" : HTTPClient::errorToString(code).c_str());
  if (code == 200) {
    String r = http.getString();
    int i = r.indexOf("\"serverTimeMs\":");
    if (i >= 0) {
      int64_t server = atoll(r.c_str() + i + 15);
      float err = (t1 - t0) / 2.0f;
      if (syncErrMs == 0 || err < syncErrMs) {
        epochBaseMs = server - (int64_t)(t0 + err);
        syncErrMs = err;
      }
    }
  }
  http.end();
}

uint32_t postsOk = 0, postsFailed = 0;

bool post(const String &body) {
  HTTPClient http;
  http.setConnectTimeout(HTTP_TIMEOUT_MS);
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(body);
  if (code != 202) {
    postsFailed++;
    Serial.printf("POST failed: code %d (%s)\n", code, code > 0 ? http.getString().c_str() : HTTPClient::errorToString(code).c_str());
  } else if (++postsOk % 20 == 1) {
    Serial.printf("POST ok (%u sent, %u failed), queued %u, clock err %.1f ms\n", postsOk, postsFailed,
                  (unsigned)uxQueueMessagesWaiting(sampleQueue), syncErrMs);
  }
  http.end();
  return code == 202;
}

void setup() {
  Serial.begin(115200);
  delay(300);
  mpuInit();
  uint8_t who = mpuWhoAmI();
  if (who == 0xFF) Serial.println("MPU6050 NOT FOUND on I2C. Check SDA=GPIO21, SCL=GPIO22, 3V3, GND, AD0->GND.");
  else Serial.printf("MPU WHO_AM_I = 0x%02X (0x68 expected; clones may differ)\n", who);

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);  // disable modem power-save: lower latency, fewer timeouts
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  Serial.printf("Connecting to '%s'", WIFI_SSID);
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print('.'); }
  Serial.printf("\nWiFi OK, IP %s\n", WiFi.localIP().toString().c_str());

  for (int i = 0; i < 10; i++) { syncClock(); delay(50); }

  sampleQueue = xQueueCreate(QUEUE_LEN, sizeof(Sample));
  xTaskCreatePinnedToCore(samplerTask, "sampler", 4096, nullptr, 3, nullptr, 0);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(500);
    return;
  }
  if (uxQueueMessagesWaiting(sampleQueue) >= BATCH) {
    String body = "[";
    for (int i = 0; i < BATCH; i++) {
      Sample s;
      if (xQueueReceive(sampleQueue, &s, 0) != pdTRUE) break;
      if (i) body += ",";
      body += "{\"nodeId\":\"" + String(NODE_ID) + "\",\"timestampMs\":" + String((unsigned long long)s.tMs) +
              ",\"clockOffsetMs\":" + String(syncErrMs, 3) + ",\"ax\":" + String(s.ax, 4) +
              ",\"ay\":" + String(s.ay, 4) + ",\"az\":" + String(s.az, 4) + "}";
    }
    body += "]";
    post(body);
  } else {
    delay(5);
  }
  static uint32_t lastSync = 0;
  if (millis() - lastSync > 60000) { lastSync = millis(); syncClock(); }  // re-sync every minute
}
