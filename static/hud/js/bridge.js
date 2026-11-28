/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: FiveM NUI & Window Bridge Module
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var hudBridge = {
    updateSpeedometer: function (speed, rpm, gear, fuel, engine) {
      var state = window.HUD.state;
      var cleanSpeed = Math.max(0, Number(speed) || 0);
      var cleanRpm = Math.max(0, Math.min(1, Number(rpm) || 0));
      var cleanGear = typeof gear === "number" ? gear : parseInt(gear, 10) || 0;

      state.gauge.speed = cleanSpeed;
      state.gauge.rpm = cleanRpm;
      state.gauge.gear = cleanGear;
      if (typeof fuel === "number") state.gauge.fuel = Math.max(0, Math.min(1, fuel));
      if (typeof engine === "boolean") state.gauge.engine = engine;
      state.gauge.pitSpeedWarning = state.gauge.inPit && window.HUD.isPitSpeeding(cleanSpeed);

      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
      if (window.HUD.ws && window.HUD.ws.sendTelemetryToServer) {
        window.HUD.ws.sendTelemetryToServer();
      }
    },

    setSpeed: function (speed_mps) {
      var state = window.HUD.state;
      state.gauge.speed = Math.max(0, Number(speed_mps) || 0);
      state.gauge.pitSpeedWarning = state.gauge.inPit && window.HUD.isPitSpeeding(state.gauge.speed);
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setRPM: function (rpm) {
      var state = window.HUD.state;
      state.gauge.rpm = Math.max(0, Math.min(1, Number(rpm) || 0));
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setGear: function (gear) {
      var state = window.HUD.state;
      state.gauge.gear = typeof gear === "number" ? gear : parseInt(gear, 10) || 0;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setFuel: function (fuel) {
      var state = window.HUD.state;
      state.gauge.fuel = Math.max(0, Math.min(1, Number(fuel) || 0));
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setHealth: function (health) {
      var state = window.HUD.state;
      state.gauge.health = Math.max(0, Math.min(1, Number(health) || 0));
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setEngine: function (engState) {
      var state = window.HUD.state;
      state.gauge.engine = !!engState;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setHeadlights: function (hlState) {
      var state = window.HUD.state;
      state.gauge.headlights = parseInt(hlState, 10) || 0;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setLeftIndicator: function (indState) {
      var state = window.HUD.state;
      state.gauge.leftIndicator = !!indState;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setRightIndicator: function (indState) {
      var state = window.HUD.state;
      state.gauge.rightIndicator = !!indState;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setSeatbelts: function (sbState) {
      var state = window.HUD.state;
      state.gauge.seatbelts = !!sbState;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setOdometer: function (miles) {
      var state = window.HUD.state;
      state.gauge.odometer = Number(miles) || 0;
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setPitMode: function (inPit) {
      var state = window.HUD.state;
      state.gauge.inPit = !!inPit;
      state.gauge.pitSpeedWarning = state.gauge.inPit && window.HUD.isPitSpeeding(state.gauge.speed);
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setDriverId: function (id) {
      var state = window.HUD.state;
      var newId = parseInt(id, 10) || 0;
      if (state.driverId !== newId) {
        state.driverId = newId;
        if (window.HUD.gauges && window.HUD.gauges.resetGaugesState) {
          window.HUD.gauges.resetGaugesState();
        }
        if (window.HUD.ws) {
          window.HUD.ws.disconnect();
          window.HUD.ws.connect();
          window.HUD.ws.initSender();
        }
      }
    },

    resetVehicleState: function () {
      if (window.HUD.gauges && window.HUD.gauges.resetGaugesState) {
        window.HUD.gauges.resetGaugesState();
      }
    },

    setDriverName: function (name) {
      window.HUD.state.driverName = String(name || "");
    },

    setName: function (name) {
      window.HUD.state.driverName = String(name || "");
    },

    setSpeedMode: function (unit) {
      window.HUD.state.speedUnit = "mph";
      if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
        window.HUD.gauges.updateSpeedometerDOM();
      }
    },

    setFlag: function (type, text) {
      var state = window.HUD.state;
      state.isTestMode = true;
      state.centerFlag = {
        active: type !== "none" && !!type,
        type: type || "none",
        text: text || ((type || "").toUpperCase() + " FLAG"),
      };
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setCenterFlag: function (flag) {
      var state = window.HUD.state;
      state.isTestMode = true;
      if (typeof flag === "string") {
        state.centerFlag = {
          active: flag !== "none",
          type: flag,
          text: flag.toUpperCase() + " FLAG",
        };
      } else if (flag && typeof flag === "object") {
        state.centerFlag = flag;
      }
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    clearFlag: function () {
      var state = window.HUD.state;
      state.centerFlag = { active: false, type: "none", text: "" };
      state.blueFlag = null;
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setPenalty: function (p) {
      var state = window.HUD.state;
      state.isTestMode = true;
      state.activePenalty = p;
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setGiveBack: function (active, text) {
      var state = window.HUD.state;
      var wasActive = state.giveBack && state.giveBack.active;
      state.giveBack = {
        active: !!active,
        text: text || "GIVE BACK POSITION",
      };
      if (active && !wasActive && window.HUD.audio && window.HUD.audio.playWarningBeep) {
        window.HUD.audio.playWarningBeep();
      }
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setYellowAlert: function (driver_name, driver_id, sector, reason) {
      var state = window.HUD.state;
      state.isTestMode = true;
      state.activeYellowAlert = {
        driver_name: driver_name,
        driver_id: driver_id,
        sector: sector,
        reason: reason || "Incident",
      };
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setBlueFlag: function (name, number) {
      var state = window.HUD.state;
      state.isTestMode = true;
      state.blueFlag = {
        name: name || "",
        number: number || 0,
      };
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setBlackFlag: function (textOrArray) {
      var state = window.HUD.state;
      state.isTestMode = true;
      if (Array.isArray(textOrArray)) {
        state.blackFlags = textOrArray;
      } else if (typeof textOrArray === "string") {
        state.blackFlags = [textOrArray];
      } else {
        state.blackFlags = [];
      }
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    },

    setTelemetry: function (telem) {
      var state = window.HUD.state;
      if (telem && typeof telem === "object") {
        // Strip out any lap timing fields injected by external CEF/game Lua:
        // Lap timing is strictly server-authoritative via backend WebSocket.
        var safeTelem = Object.assign({}, telem);
        delete safeTelem.currentLapTime;
        delete safeTelem.lastLapTime;
        delete safeTelem.bestLap;
        delete safeTelem.lap_time;
        delete safeTelem.lap_start;
        delete safeTelem.lapRunning;

        Object.assign(state.telemetry, safeTelem);

        if (window.HUD.gauges && window.HUD.gauges.updateTelemetryDOM) {
          window.HUD.gauges.updateTelemetryDOM();
        }
      }
    },
    setStartLights: function (lightsOrActive, optLightCount, optSeqStart) {
      var state = window.HUD.state;
      if (typeof lightsOrActive === "object" && lightsOrActive !== null) {
        state.startLights.active = !!lightsOrActive.active;
        if (lightsOrActive.sequenceStartTime !== undefined) {
          state.startLights.sequenceStartTime = Number(lightsOrActive.sequenceStartTime) || 0;
        }
        if (lightsOrActive.lightCount !== undefined) {
          state.startLights.lightCount = Number(lightsOrActive.lightCount) || 0;
        }
      } else {
        state.startLights.active = !!lightsOrActive;
        if (optLightCount !== undefined) {
          state.startLights.lightCount = Number(optLightCount) || 0;
        }
        if (optSeqStart !== undefined) {
          state.startLights.sequenceStartTime = Number(optSeqStart) || 0;
        }
      }
      if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
        window.HUD.startLights.updateStartLights();
      }
    },

    testStartLights: function () {
      if (window.HUD.startLights && window.HUD.startLights.triggerTest) {
        window.HUD.startLights.triggerTest();
      }
    },

    triggerLightsOut: function () {
      if (window.HUD.startLights && window.HUD.startLights.triggerLightsOut) {
        window.HUD.startLights.triggerLightsOut();
      }
    },

    getState: function () {
      return window.HUD.state;
    },

    setState: function (partial) {
      var state = window.HUD.state;
      if (typeof partial === "function") {
        partial = partial(state);
      }
      if (partial && typeof partial === "object") {
        Object.assign(state, partial);
        if (window.HUD.gauges && window.HUD.gauges.updateSpeedometerDOM) {
          window.HUD.gauges.updateSpeedometerDOM();
        }
        if (window.HUD.gauges && window.HUD.gauges.updateTelemetryDOM) {
          window.HUD.gauges.updateTelemetryDOM();
        }
        if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
          window.HUD.alerts.updateDockedAlerts();
        }
        if (partial.startLights && window.HUD.startLights && window.HUD.startLights.updateStartLights) {
          window.HUD.startLights.updateStartLights();
        }
      }
    },
  };

  function setupBridge() {
    window._hudBridge = hudBridge;
    window._hudBridgeReady = true;

    window.updateSpeedometer = hudBridge.updateSpeedometer;
    window.setSpeed = hudBridge.setSpeed;
    window.setRPM = hudBridge.setRPM;
    window.setGear = hudBridge.setGear;
    window.setFuel = hudBridge.setFuel;
    window.setHealth = hudBridge.setHealth;
    window.setEngine = hudBridge.setEngine;
    window.setHeadlights = hudBridge.setHeadlights;
    window.setLeftIndicator = hudBridge.setLeftIndicator;
    window.setRightIndicator = hudBridge.setRightIndicator;
    window.setSeatbelts = hudBridge.setSeatbelts;
    window.setOdometer = hudBridge.setOdometer;
    window.setPitMode = hudBridge.setPitMode;
    window.setDriverId = hudBridge.setDriverId;
    window.setDriverName = hudBridge.setDriverName;
    window.setName = hudBridge.setName;
    window.setSpeedMode = hudBridge.setSpeedMode;
    window.setFlag = hudBridge.setFlag;
    window.setCenterFlag = hudBridge.setCenterFlag;
    window.clearFlag = hudBridge.clearFlag;
    window.setPenalty = hudBridge.setPenalty;
    window.setGiveBack = hudBridge.setGiveBack;
    window.setYellowAlert = hudBridge.setYellowAlert;
    window.setBlueFlag = hudBridge.setBlueFlag;
    window.setBlackFlag = hudBridge.setBlackFlag;
    window.setTelemetry = hudBridge.setTelemetry;
    window.setStartLights = hudBridge.setStartLights;
    window.testStartLights = hudBridge.testStartLights;
    window.triggerLightsOut = hudBridge.triggerLightsOut;
    window.resetVehicleState = hudBridge.resetVehicleState;

    window.driverHudStore = hudBridge;
    window._driverHudStore = hudBridge;

    // Flush Frame-0 queue
    if (Array.isArray(window._hudQueue) && window._hudQueue.length > 0) {
      var q = window._hudQueue.splice(0);
      for (var i = 0; i < q.length; i++) {
        var item = q[i];
        if (item && item.fn && typeof hudBridge[item.fn] === "function") {
          try {
            hudBridge[item.fn].apply(null, item.args || []);
          } catch (e) {}
        }
      }
    }

    // Message listener for FiveM NUI & CEF
    window.addEventListener("message", function (e) {
      try {
        var d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (!d) return;

        if (d.functionName && typeof hudBridge[d.functionName] === "function") {
          hudBridge[d.functionName].apply(null, d.arguments || []);
          return;
        }

        var action = d.action || d.type;
        if (action === "updateSpeedometer") {
          hudBridge.updateSpeedometer(d.speed, d.rpm, d.gear, d.fuel, d.engine);
        } else if (action === "setSpeed") {
          hudBridge.setSpeed(d.speed);
        } else if (action === "setRPM") {
          hudBridge.setRPM(d.rpm);
        } else if (action === "setGear") {
          hudBridge.setGear(d.gear);
        } else if (action === "setPitMode") {
          hudBridge.setPitMode(d.inPit);
        } else if (action === "setDriverId") {
          hudBridge.setDriverId(d.driverId || d.id);
        } else if (action === "setStartLights" || action === "startLights") {
          hudBridge.setStartLights(d.data !== undefined ? d.data : d);
        } else if (action === "testStartLights") {
          hudBridge.testStartLights();
        } else if (action === "triggerLightsOut" || action === "lightsOut") {
          hudBridge.triggerLightsOut();
        } else if (action === "resetVehicleState" || action === "resetVehicle") {
          hudBridge.resetVehicleState();
        }
      } catch (err) {}
    });
  }

  window.HUD.bridge = hudBridge;
  window.HUD.setupBridge = setupBridge;

})(window);
