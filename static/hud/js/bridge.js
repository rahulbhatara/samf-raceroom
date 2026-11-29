/* ==========================================================================
   SAMC RaceRoom - Driver HUD: FiveM NUI Bridge & Boot Orchestrator
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var BRIDGE_METHODS = [
    "updateSpeedometer", "setSpeed", "setRPM", "setGear", "setFuel", "setHealth",
    "setEngine", "setHeadlights", "setLeftIndicator", "setRightIndicator",
    "setSeatbelts", "setOdometer", "setPitMode", "setDriverId", "setDriverName",
    "setName", "setSpeedMode", "setFlag", "setCenterFlag", "clearFlag",
    "setPenalty", "setGiveBack", "setYellowAlert", "setBlueFlag", "setBlackFlag",
    "setTelemetry", "setStartLights", "testStartLights", "triggerLightsOut",
    "resetVehicleState",
  ];

  function refreshGauge() {
    if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
      window.HUD.gauges.updateSpeedometerDOM();
    }
  }

  function refreshAlerts() {
    if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
      window.HUD.alerts.updateDockedAlerts();
    }
  }

  function clamp01(v) {
    return Math.max(0, Math.min(1, Number(v) || 0));
  }

  function setDriverNameValue(name) {
    var clean = String(name || "").trim();
    if (window.HUD.state.driverName !== clean) {
      window.HUD.state.driverName = clean;
      if (window.HUD.ws && window.HUD.ws.sendHello) window.HUD.ws.sendHello();
    }
  }

  var hudBridge = {
    updateSpeedometer: function (speed, rpm, gear, fuel, engine) {
      var g = window.HUD.state.gauge;
      g.speed = Math.max(0, Number(speed) || 0);
      g.rpm = clamp01(rpm);
      g.gear = typeof gear === "number" ? gear : parseInt(gear, 10) || 0;
      if (typeof fuel === "number") g.fuel = clamp01(fuel);
      if (typeof engine === "boolean") g.engine = engine;
      g.pitSpeedWarning = g.inPit && window.HUD.isPitSpeeding(g.speed);
      refreshGauge();
      if (window.HUD.ws) window.HUD.ws.sendTelemetryToServer(false);
    },

    setSpeed: function (speedMps) {
      var g = window.HUD.state.gauge;
      g.speed = Math.max(0, Number(speedMps) || 0);
      g.pitSpeedWarning = g.inPit && window.HUD.isPitSpeeding(g.speed);
      refreshGauge();
    },

    setRPM: function (rpm) { window.HUD.state.gauge.rpm = clamp01(rpm); refreshGauge(); },
    setGear: function (gear) { window.HUD.state.gauge.gear = typeof gear === "number" ? gear : parseInt(gear, 10) || 0; refreshGauge(); },
    setFuel: function (fuel) { window.HUD.state.gauge.fuel = clamp01(fuel); refreshGauge(); },
    setHealth: function (health) { window.HUD.state.gauge.health = clamp01(health); refreshGauge(); },
    setEngine: function (v) { window.HUD.state.gauge.engine = !!v; refreshGauge(); },
    setHeadlights: function (v) { window.HUD.state.gauge.headlights = parseInt(v, 10) || 0; refreshGauge(); },
    setLeftIndicator: function (v) { window.HUD.state.gauge.leftIndicator = !!v; refreshGauge(); },
    setRightIndicator: function (v) { window.HUD.state.gauge.rightIndicator = !!v; refreshGauge(); },
    setSeatbelts: function (v) { window.HUD.state.gauge.seatbelts = !!v; refreshGauge(); },
    setOdometer: function (miles) { window.HUD.state.gauge.odometer = Math.max(0, Number(miles) || 0); refreshGauge(); },

    setPitMode: function (inPit) {
      var g = window.HUD.state.gauge;
      g.inPit = !!inPit;
      g.pitSpeedWarning = g.inPit && window.HUD.isPitSpeeding(g.speed);
      refreshGauge();
    },

    setDriverId: function (id) {
      var state = window.HUD.state;
      var newId = parseInt(id, 10) || 0;
      if (state.driverId !== newId) {
        state.driverId = newId;
        if (window.HUD.gauges) {
          window.HUD.gauges.resetGaugesState();
          if (window.HUD.gauges.resetTelemetryState) window.HUD.gauges.resetTelemetryState();
        }
        if (window.HUD.ws) {
          window.HUD.ws.resetSessionState();
          window.HUD.ws.disconnect();
          window.HUD.ws.connect();
          window.HUD.ws.initSender();
        }
      }
    },

    resetVehicleState: function () {
      if (window.HUD.gauges) window.HUD.gauges.resetGaugesState();
    },

    setDriverName: setDriverNameValue,
    setName: setDriverNameValue,

    setSpeedMode: function (unit) {
      window.HUD.state.speedUnit = window.HUD.normalizeSpeedUnit(unit);
      refreshGauge();
      refreshAlerts();
    },

    setFlag: function (type, text) {
      var state = window.HUD.state;
      state.isTestMode = true;
      state.centerFlag = {
        active: type !== "none" && !!type,
        type: type || "none",
        text: text || ((type || "").toUpperCase() + " FLAG"),
      };
      refreshAlerts();
    },

    setCenterFlag: function (flag) {
      var state = window.HUD.state;
      state.isTestMode = true;
      if (typeof flag === "string") {
        state.centerFlag = { active: flag !== "none", type: flag, text: flag.toUpperCase() + " FLAG" };
      } else if (flag && typeof flag === "object") {
        state.centerFlag = flag;
      }
      refreshAlerts();
    },

    clearFlag: function () {
      var state = window.HUD.state;
      state.isTestMode = false;
      state.centerFlag = { active: false, type: "none", text: "" };
      state.blueFlag = null;
      refreshAlerts();
    },

    setPenalty: function (p) {
      window.HUD.state.isTestMode = true;
      window.HUD.state.activePenalty = p;
      refreshAlerts();
    },

    setGiveBack: function (active, text) {
      var state = window.HUD.state;
      var wasActive = state.giveBack && state.giveBack.active;
      state.giveBack = { active: !!active, text: text || "GIVE BACK POSITION" };
      if (active && !wasActive && window.HUD.audio) window.HUD.audio.playWarningBeep();
      refreshAlerts();
    },

    setYellowAlert: function (driverName, driverId, sector, reason) {
      window.HUD.state.isTestMode = true;
      window.HUD.state.activeYellowAlert = {
        driver_name: driverName,
        driver_id: driverId,
        sector: sector,
        reason: reason || "Incident",
      };
      refreshAlerts();
    },

    setBlueFlag: function (name, number) {
      window.HUD.state.isTestMode = true;
      window.HUD.state.blueFlag = { name: name || "", number: number || 0 };
      refreshAlerts();
    },

    setBlackFlag: function (textOrArray) {
      window.HUD.state.isTestMode = true;
      window.HUD.state.blackFlags = Array.isArray(textOrArray)
        ? textOrArray
        : (typeof textOrArray === "string" && textOrArray ? [textOrArray] : []);
      refreshAlerts();
    },

    setTelemetry: function (telem) {
      if (!telem || typeof telem !== "object") return;
      // Strip lap timing fields: strictly server-authoritative via backend WebSocket
      var safe = Object.assign({}, telem);
      delete safe.currentLapTime;
      delete safe.lastLapTime;
      delete safe.bestLap;
      delete safe.lap_time;
      delete safe.lap_start;
      delete safe.lapRunning;
      Object.assign(window.HUD.state.telemetry, safe);
      if (window.HUD.gauges) window.HUD.gauges.updateTelemetryDOM();
    },

    setStartLights: function (lightsOrActive, optLightCount, optSeqStart) {
      var sl = window.HUD.state.startLights;
      if (typeof lightsOrActive === "object" && lightsOrActive !== null) {
        sl.active = !!lightsOrActive.active;
        if (lightsOrActive.sequenceStartTime !== undefined) sl.sequenceStartTime = Number(lightsOrActive.sequenceStartTime) || 0;
        if (lightsOrActive.lightCount !== undefined) sl.lightCount = Number(lightsOrActive.lightCount) || 0;
      } else {
        sl.active = !!lightsOrActive;
        if (optLightCount !== undefined) sl.lightCount = Number(optLightCount) || 0;
        if (optSeqStart !== undefined) sl.sequenceStartTime = Number(optSeqStart) || 0;
      }
      if (window.HUD.startLights) window.HUD.startLights.updateStartLights();
    },

    testStartLights: function () { if (window.HUD.startLights) window.HUD.startLights.triggerTest(); },
    triggerLightsOut: function () { if (window.HUD.startLights) window.HUD.startLights.triggerLightsOut(); },

    getState: function () { return window.HUD.state; },

    setState: function (partial) {
      var state = window.HUD.state;
      if (typeof partial === "function") partial = partial(state);
      if (!partial || typeof partial !== "object") return;
      Object.assign(state, partial);
      refreshGauge();
      if (window.HUD.gauges) window.HUD.gauges.updateTelemetryDOM();
      refreshAlerts();
      if (partial.startLights && window.HUD.startLights) window.HUD.startLights.updateStartLights();
    },
  };

  function handleWindowMessage(e) {
    try {
      var d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      if (!d || typeof d !== "object") return;

      if (d.functionName && typeof hudBridge[d.functionName] === "function") {
        hudBridge[d.functionName].apply(null, d.arguments || []);
        return;
      }

      var action = d.action || d.type;
      switch (action) {
        case "updateSpeedometer": hudBridge.updateSpeedometer(d.speed, d.rpm, d.gear, d.fuel, d.engine); break;
        case "setSpeed": hudBridge.setSpeed(d.speed); break;
        case "setRPM": hudBridge.setRPM(d.rpm); break;
        case "setGear": hudBridge.setGear(d.gear); break;
        case "setFuel": hudBridge.setFuel(d.fuel); break;
        case "setHealth": hudBridge.setHealth(d.health); break;
        case "setEngine": hudBridge.setEngine(d.engine); break;
        case "setHeadlights": hudBridge.setHeadlights(d.headlights); break;
        case "setLeftIndicator": hudBridge.setLeftIndicator(d.leftIndicator !== undefined ? d.leftIndicator : d.state); break;
        case "setRightIndicator": hudBridge.setRightIndicator(d.rightIndicator !== undefined ? d.rightIndicator : d.state); break;
        case "setSeatbelts": hudBridge.setSeatbelts(d.seatbelts); break;
        case "setOdometer": hudBridge.setOdometer(d.odometer); break;
        case "setPitMode": hudBridge.setPitMode(d.inPit); break;
        case "setDriverId": hudBridge.setDriverId(d.driverId !== undefined ? d.driverId : d.id); break;
        case "setDriverName":
        case "setName": hudBridge.setDriverName(d.name || d.driverName); break;
        case "setSpeedMode": hudBridge.setSpeedMode(d.unit || d.speedUnit); break;
        case "setFlag": hudBridge.setFlag(d.flagType || d.flag, d.text); break;
        case "setCenterFlag": hudBridge.setCenterFlag(d.flag); break;
        case "clearFlag": hudBridge.clearFlag(); break;
        case "setPenalty": hudBridge.setPenalty(d.penalty); break;
        case "setGiveBack": hudBridge.setGiveBack(d.active, d.text); break;
        case "setYellowAlert": hudBridge.setYellowAlert(d.driver_name, d.driver_id, d.sector, d.reason); break;
        case "setBlueFlag": hudBridge.setBlueFlag(d.name, d.number); break;
        case "setBlackFlag": hudBridge.setBlackFlag(d.blackFlags || d.text); break;
        case "setTelemetry": hudBridge.setTelemetry(d.telemetry || d.data); break;
        case "setStartLights":
        case "startLights": hudBridge.setStartLights(d.data !== undefined ? d.data : d); break;
        case "testStartLights": hudBridge.testStartLights(); break;
        case "triggerLightsOut":
        case "lightsOut": hudBridge.triggerLightsOut(); break;
        case "resetVehicleState":
        case "resetVehicle": hudBridge.resetVehicleState(); break;
      }
    } catch (_) { /* ignore invalid postMessage */ }
  }

  function setupBridge() {
    window.driverHudStore = hudBridge;
    window._driverHudStore = hudBridge;
    if (window.NUI) {
      window.NUI.bindWindowBridge(hudBridge, BRIDGE_METHODS, "_hudQueue", "_hudBridgeReady", "_hudBridge");
    }
    window.addEventListener("message", handleWindowMessage);
  }

  function init() {
    window.HUD.cacheDom();

    var params = new URLSearchParams(window.location.search);
    var qId = parseInt(params.get("driver_id") || params.get("id") || "0", 10) || 0;
    if (qId > 0) window.HUD.state.driverId = qId;

    var qName = params.get("name") || params.get("driver_name");
    if (qName) window.HUD.state.driverName = qName.trim();

    var qUnit = params.get("unit") || params.get("speed_unit");
    window.HUD.state.speedUnit = window.HUD.normalizeSpeedUnit(qUnit);

    setupBridge();

    if (window.HUD.gauges) {
      window.HUD.gauges.updateSpeedometerDOM();
      window.HUD.gauges.updateTelemetryDOM();
      window.HUD.gauges.initLiveLapTimer();
    }
    if (window.HUD.ws) {
      window.HUD.ws.connect();
      window.HUD.ws.initSender();
    }
  }

  window.HUD.bridge = hudBridge;
  window.HUD.setupBridge = setupBridge;
  window.HUD.init = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
