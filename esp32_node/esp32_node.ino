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
const char *NODE_ID = "NODE-3";             // NODE-1 (left), NODE-2 (mid-span), NODE-3 (right)
const char *WIFI_SSID = "NETGEAR52";
const char *WIFI_PASS = "excitedstreet379";
const char *SERVER_URL = "http://10.0.0.2:3000/api/telemetry";  // laptop LAN IP
// --------------------

const int SDA_PIN = 21, SCL_PIN = 22;
uint8_t MPU_ADDR = 0x68;                     // auto-detected: 0x68 (AD0=GND) or 0x69 (AD0=3V3)
const TickType_t SAMPLE_PERIOD_TICKS = pdMS_TO_TICKS(10);  // 100 Hz
const int BATCH = 25;                        // 25 samples per POST = 4 requests/s
const int QUEUE_LEN = 3000;                  // ~30 s of buffered samples (72 KB) to ride out Wi-Fi stalls
const uint16_t HTTP_TIMEOUT_MS = 5000;       // 1.5 s was too short for laptop Wi-Fi power-save wakeups
const int MAX_BATCH = 100;                   // after an outage, drain the backlog 100 samples per POST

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
  bool found = false;
  for (uint8_t addr : {0x68, 0x69}) {
    Wire.beginTransmission(addr);
    if (Wire.endTransmission() == 0) { MPU_ADDR = addr; found = true; Serial.printf("I2C device found at 0x%02X\n", addr); break; }
  }
  if (!found) {
    // Nothing answered at 0x68/0x69: scan the whole bus so the log shows whether ANY device is wired up.
    Serial.printf("No MPU6050 at 0x68/0x69 on SDA=GPIO%d SCL=GPIO%d. Full I2C scan:", SDA_PIN, SCL_PIN);
    int n = 0;
    for (uint8_t a = 1; a < 127; a++) {
      Wire.beginTransmission(a);
      if (Wire.endTransmission() == 0) { Serial.printf(" 0x%02X", a); n++; }
    }
    Serial.println(n ? "" : " nothing found -> no power to sensor, SDA/SCL swapped or loose, or headers not soldered");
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
  uint32_t lastWarn = 0, failStreak = 0;
  for (;;) {
    vTaskDelayUntil(&last, SAMPLE_PERIOD_TICKS);
    Sample s;
    if (readAccel(s.ax, s.ay, s.az)) {
      s.tMs = (uint64_t)((int64_t)millis() + epochBaseMs);
      xQueueSend(sampleQueue, &s, 0);  // drop the sample if the queue is full
      failStreak = 0;
    } else {
      failStreak++;
      if (failStreak % 100 == 0) {  // 1 s without a reading: restart the I2C bus and re-wake the sensor
        Serial.println("MPU6050 not answering: resetting I2C bus");
        Wire.end();
        mpuInit();
      }
      if (failStreak >= 1000) {  // 10 s and bus resets did not help: full reboot (same as pressing EN)
        Serial.println("MPU6050 still not answering: rebooting");
        delay(100);
        ESP.restart();
      }
      if (millis() - lastWarn > 2000) {
        lastWarn = millis();
        Serial.println("MPU6050 read failed: no samples. Check wiring.");
      }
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

uint32_t postsOk = 0, postsFailed = 0, consecutiveFailures = 0;
volatile uint32_t lastPostOkMs = 0;  // watchdog: reboot if nothing has been delivered for NO_DATA_REBOOT_MS
const uint32_t NO_DATA_REBOOT_MS = 60000;
HTTPClient postClient;  // global + setReuse: one keep-alive TCP connection instead of ~4 new sockets per second
bool postClientReady = false;

bool post(const String &body) {
  if (!postClientReady) {
    postClient.setReuse(true);
    postClient.setConnectTimeout(HTTP_TIMEOUT_MS);
    postClient.setTimeout(HTTP_TIMEOUT_MS);
    postClientReady = true;
  }
  postClient.begin(SERVER_URL);
  postClient.addHeader("Content-Type", "application/json");
  int code = postClient.POST(body);
  if (code != 202) {
    postsFailed++;
    consecutiveFailures++;
    Serial.printf("POST failed: code %d (%s) | wifi %s rssi %d dBm | free heap %u\n", code,
                  code > 0 ? postClient.getString().c_str() : HTTPClient::errorToString(code).c_str(),
                  WiFi.status() == WL_CONNECTED ? "ok" : "DOWN", WiFi.RSSI(), (unsigned)ESP.getFreeHeap());
    postClient.end();
    postClient.setReuse(false);  // drop the connection so the next attempt opens a fresh one
    postClient.begin(SERVER_URL);
    postClient.end();
    postClient.setReuse(true);
    if (consecutiveFailures >= 4) {
      // Link is "up" but replies never arrive (laptop sees SYN, ESP32 never gets SYN-ACK): force a fresh association.
      Serial.println("Too many failures: re-associating Wi-Fi");
      WiFi.disconnect(false, false);
      delay(200);
      WiFi.begin(WIFI_SSID, WIFI_PASS);
      for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);
      Serial.printf("Wi-Fi %s, IP %s, rssi %d dBm\n", WiFi.status() == WL_CONNECTED ? "back" : "still down",
                    WiFi.localIP().toString().c_str(), WiFi.RSSI());
      consecutiveFailures = 0;
    } else if (consecutiveFailures >= 2) {
      delay(1000);  // back off instead of hammering a server that is down
    }
  } else {
    consecutiveFailures = 0;
    lastPostOkMs = millis();
    if (++postsOk % 20 == 1) {
      Serial.printf("POST ok (%u sent, %u failed), queued %u, clock err %.1f ms, rssi %d dBm\n", postsOk, postsFailed,
                    (unsigned)uxQueueMessagesWaiting(sampleQueue), syncErrMs, WiFi.RSSI());
    }
    postClient.end();  // with setReuse(true) this keeps the connection open
  }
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
  while (WiFi.status() != WL_CONNECTED) {
    delay(300);
    Serial.print('.');
    if (millis() > 30000) { Serial.println("\nWi-Fi not found in 30 s: rebooting"); ESP.restart(); }
  }
  Serial.printf("\nWiFi OK, IP %s\n", WiFi.localIP().toString().c_str());

  for (int i = 0; i < 10; i++) { syncClock(); delay(50); }

  sampleQueue = xQueueCreate(QUEUE_LEN, sizeof(Sample));
  lastPostOkMs = millis();  // start the watchdog window now that Wi-Fi and the clock are ready
  xTaskCreatePinnedToCore(samplerTask, "sampler", 4096, nullptr, 3, nullptr, 0);
}

void loop() {
  if (millis() - lastPostOkMs > NO_DATA_REBOOT_MS) {  // self-heal: same effect as pressing EN, no human needed
    Serial.printf("No data delivered for %u s: rebooting\n", (unsigned)(NO_DATA_REBOOT_MS / 1000));
    delay(100);
    ESP.restart();
  }
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(500);
    return;
  }
  if (uxQueueMessagesWaiting(sampleQueue) >= BATCH) {
    String body = "[";
    int n = min((int)uxQueueMessagesWaiting(sampleQueue), MAX_BATCH);
    for (int i = 0; i < n; i++) {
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
