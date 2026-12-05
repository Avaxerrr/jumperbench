#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <Wire.h>
#include <esp_system.h>

// JB stock v0.1: bounded configuration, no uploaded code or network service.
static const char *VERSION = "0.1.0";
Preferences storage;
JsonDocument project;
String line;
bool running = false;
bool overflow = false;
unsigned long lastTick = 0;
int channels[49];
int outputValues[49];

bool allowedPin(int pin) {
  return (pin >= 4 && pin <= 18) || pin == 21 || (pin >= 38 && pin <= 42) || pin == 47;
}
bool analogPin(int pin) { return pin >= 4 && pin <= 10; }

const char *validateProject(JsonVariantConst config) {
  if (!config.is<JsonObjectConst>() || config["version"].as<int>() != 1 ||
      !config["pins"].is<JsonArrayConst>() || !config["rules"].is<JsonArrayConst>() ||
      !config["autostart"].is<bool>()) return "Invalid project format";
  auto pins = config["pins"].as<JsonArrayConst>();
  auto rules = config["rules"].as<JsonArrayConst>();
  if (pins.size() > 12 || rules.size() > 12) return "Limit is 12 pins and 12 rules";
  int modes[49] = {}; // input=1, analog=2, digital output=3, PWM=4
  int pwmCount = 0;
  for (auto pin : pins) {
    if (!pin["pin"].is<int>()) return "Pin must be an integer";
    int n = pin["pin"];
    if (!allowedPin(n) || modes[n]) return "Reserved, unsupported or duplicate pin";
    String mode = pin["mode"] | "";
    if (mode == "input") {
      String pull = pin["pull"] | "none";
      if (pull != "none" && pull != "up" && pull != "down") return "Invalid input pull";
      modes[n] = 1;
    } else if (mode == "analog") {
      if (!analogPin(n)) return "Analog inputs support GPIO4 through GPIO10";
      modes[n] = 2;
    } else if (mode == "output" || mode == "pwm") {
      if (!pin["value"].is<int>()) return "Output needs an integer initial value";
      int value = pin["value"];
      if (value < 0 || value > (mode == "pwm" ? 255 : 1)) return "Output value out of range";
      modes[n] = mode == "pwm" ? 4 : 3;
      if (mode == "pwm" && ++pwmCount > 8) return "ESP32-S3 supports at most 8 PWM channels";
    } else return "Unsupported pin mode";
  }
  bool targets[49] = {};
  for (auto rule : rules) {
    if (!rule["input"].is<int>() || !rule["output"].is<int>() ||
        !rule["threshold"].is<int>() || !rule["on"].is<int>() || !rule["off"].is<int>()) return "Invalid rule values";
    int in = rule["input"], out = rule["output"];
    if (!allowedPin(in) || !allowedPin(out) || (modes[in] != 1 && modes[in] != 2) ||
        modes[out] < 3 || targets[out]) return "Rules need configured inputs and unique outputs";
    String op = rule["operator"] | "";
    if (op != "eq" && op != "gt" && op != "lt") return "Unsupported rule operator";
    int threshold = rule["threshold"], on = rule["on"], off = rule["off"];
    int maximum = modes[out] == 4 ? 255 : 1;
    if (threshold < 0 || threshold > (modes[in] == 2 ? 4095 : 1) ||
        on < 0 || on > maximum || off < 0 || off > maximum) return "Rule value out of range";
    targets[out] = true;
  }
  return nullptr;
}

void stopProject() {
  for (auto pin : project["pins"].as<JsonArrayConst>()) {
    int n = pin["pin"];
    if (!allowedPin(n)) continue;
    if (channels[n] >= 0) { ledcWrite(channels[n], 0); ledcDetachPin(n); channels[n] = -1; }
    // Release configured pins; electrical off-state depends on the connected circuit.
    pinMode(n, INPUT);
  }
  running = false;
}
void writeOutput(int n, int value) {
  if (channels[n] >= 0) ledcWrite(channels[n], value);
  else digitalWrite(n, value ? HIGH : LOW);
  outputValues[n] = value;
}
void startProject() {
  stopProject();
  int channel = 0;
  for (auto pin : project["pins"].as<JsonArrayConst>()) {
    int n = pin["pin"];
    String mode = pin["mode"];
    if (mode == "input") {
      String pull = pin["pull"] | "none";
      pinMode(n, pull == "up" ? INPUT_PULLUP : pull == "down" ? INPUT_PULLDOWN : INPUT);
    } else if (mode == "analog") { pinMode(n, INPUT); analogSetPinAttenuation(n, ADC_11db); }
    else if (mode == "pwm") {
      channels[n] = channel++; ledcSetup(channels[n], 1000, 8); ledcAttachPin(n, channels[n]); writeOutput(n, pin["value"]);
    } else { digitalWrite(n, pin["value"].as<int>() ? HIGH : LOW); pinMode(n, OUTPUT); outputValues[n] = pin["value"]; }
  }
  running = true;
}
void tick() {
  if (!running || millis() - lastTick < 20) return;
  lastTick = millis();
  for (auto rule : project["rules"].as<JsonArrayConst>()) {
    int in = rule["input"], out = rule["output"], value = 0;
    for (auto pin : project["pins"].as<JsonArrayConst>()) if (pin["pin"] == in)
      value = pin["mode"] == "analog" ? analogRead(in) : digitalRead(in);
    int threshold = rule["threshold"];
    String op = rule["operator"];
    bool match = op == "eq" ? value == threshold : op == "gt" ? value > threshold : value < threshold;
    writeOutput(out, match ? rule["on"].as<int>() : rule["off"].as<int>());
  }
}
void state(JsonDocument &reply) {
  reply["running"] = running; reply["uptimeMs"] = millis(); reply["freeHeap"] = ESP.getFreeHeap();
  reply["resetReason"] = (int)esp_reset_reason();
  reply["project"] = project;
  auto values = reply["values"].to<JsonArray>();
  if (!running) return;
  for (auto pin : project["pins"].as<JsonArrayConst>()) {
    int n = pin["pin"]; String mode = pin["mode"];
    auto value = values.add<JsonObject>(); value["pin"] = n; value["mode"] = mode;
    value["value"] = mode == "analog" ? analogRead(n) : mode == "input" ? digitalRead(n) : outputValues[n];
  }
}
void handleLine() {
  JsonDocument request, reply;
  if (deserializeJson(request, line)) return;
  if (request["protocol"] != "jb/1" || !request["id"].is<String>()) return;
  reply["protocol"] = "jb/1"; reply["id"] = request["id"]; reply["ok"] = true;
  String cmd = request["command"] | "";
  const char *error = nullptr;
  if (cmd == "hello") {
    reply["firmware"] = "jb-stock"; reply["version"] = VERSION; reply["chip"] = "esp32s3";
    uint8_t mac[6]; esp_read_mac(mac, ESP_MAC_WIFI_STA); char text[18];
    snprintf(text, sizeof(text), "%02x:%02x:%02x:%02x:%02x:%02x", mac[0], mac[1], mac[2], mac[3], mac[4], mac[5]); reply["mac"] = text;
    auto capabilities = reply["capabilities"].to<JsonArray>();
    for (const char *c : {"digital", "analog", "pwm", "rules", "persistent-project", "i2c-scan"}) capabilities.add(c);
    state(reply);
  } else if (cmd == "status") state(reply);
  else if (cmd == "configure") {
    error = validateProject(request["project"]);
    if (!error) {
      // Store successfully before disturbing the current configuration.
      String saved; serializeJson(request["project"], saved);
      if (storage.putString("project", saved) != saved.length()) error = "Could not save project";
      else { stopProject(); project.set(request["project"]); state(reply); }
    }
  } else if (cmd == "start") { startProject(); state(reply); }
  else if (cmd == "stop") { stopProject(); state(reply); }
  else if (cmd == "write") {
    int n = request["pin"] | -1, value = request["value"] | -1; bool found = false;
    if (!running) error = "Start the project first";
    else {
      for (auto rule : project["rules"].as<JsonArrayConst>()) if (rule["output"] == n) error = "Output is controlled by a rule";
      if (!error) for (auto pin : project["pins"].as<JsonArrayConst>()) if (pin["pin"] == n) {
        String mode = pin["mode"];
        if ((mode == "output" || mode == "pwm") && value >= 0 && value <= (mode == "pwm" ? 255 : 1)) { writeOutput(n, value); found = true; }
      }
      if (!error && !found) error = "Choose a configured output and valid value";
    }
    if (!error) state(reply);
  } else if (cmd == "i2c-scan") {
    int sda = request["sda"] | -1, scl = request["scl"] | -1;
    if (running) error = "Stop the project before scanning I2C";
    else if (!allowedPin(sda) || !allowedPin(scl) || sda == scl) error = "Choose two supported I2C pins";
    else {
      Wire.begin(sda, scl, 100000); Wire.setTimeOut(20);
      auto addresses = reply["addresses"].to<JsonArray>();
      for (int address = 8; address < 120; address++) { Wire.beginTransmission(address); if (Wire.endTransmission() == 0) addresses.add(address); }
      Wire.end(); pinMode(sda, INPUT); pinMode(scl, INPUT);
    }
  } else error = "Unsupported command";
  if (error) { reply["ok"] = false; reply["error"] = error; }
  serializeJson(reply, Serial); Serial.println();
}
void setup() {
  for (int n = 0; n < 49; n++) channels[n] = -1;
  Serial.begin(115200); line.reserve(8192); analogReadResolution(12);
  storage.begin("jumperbench", false);
  String saved = storage.getString("project", "");
  if (deserializeJson(project, saved) || validateProject(project.as<JsonVariantConst>()))
    deserializeJson(project, "{\"version\":1,\"autostart\":false,\"pins\":[],\"rules\":[]}");
  if (project["autostart"] == true) startProject();
}
void loop() {
  tick();
  // Bounded work per loop keeps rules responsive even on malformed serial traffic.
  for (int n = 0; n < 256 && Serial.available(); n++) {
    char c = Serial.read();
    if (c == '\n') { if (!overflow) handleLine(); line = ""; overflow = false; }
    else if (c != '\r' && !overflow) { if (line.length() < 8192) line += c; else { line = ""; overflow = true; } }
  }
  delay(1);
}
