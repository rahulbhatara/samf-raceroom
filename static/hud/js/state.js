/* ==========================================================================
   SAMC RaceRoom - Driver HUD: State, DOM Cache & Pure Formatting Helpers
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var MPS_TO_MPH = 2.236936;
  var MPS_TO_KMH = 3.6;

  var DEFAULT_ALERT_GRADIENT_STOPS = {
    solidUntil: 24,
    fadeStart: 38,
    fadeMid: 54,
    fadeLow: 68,
    reachEnd: 78,
  };

  var FLAG_CONFIG = {
    red: { className: "flag-red-active", color: "#ef4444", rgb: { r: 239, g: 68, b: 68 } },
    sc: { className: "flag-sc-active", color: "#f59e0b", rgb: { r: 245, g: 158, b: 11 } },
    sc_ending: { className: "flag-sc-ending", color: "#fb923c", rgb: { r: 251, g: 146, b: 60 } },
    yellow: { className: "flag-yellow-active", color: "#facc15", rgb: { r: 250, g: 204, b: 21 } },
    green: { className: "flag-green-active", color: "#22c55e", rgb: { r: 34, g: 197, b: 94 } },
    formation: { className: "flag-formation-active", color: "#ffffff", rgb: { r: 39, g: 39, b: 42 } },
    blue: { className: "flag-blue-active", color: "#2563eb", rgb: { r: 37, g: 99, b: 235 } },
    black: { className: "black-flag-border", color: "#ffffff", rgb: { r: 39, g: 39, b: 42 } },
    checkered: { className: "flag-checkered-active", color: "#ffffff", rgb: { r: 39, g: 39, b: 42 } },
  };

  var state = {
    driverId: 0,
    driverName: "",
    speedUnit: "mph",
    gauge: {
      speed: 0,
      rpm: 0,
      gear: 0,
      fuel: 1.0,
      health: 1.0,
      engine: true,
      headlights: 0,
      leftIndicator: false,
      rightIndicator: false,
      seatbelts: false,
      odometer: 0,
      inPit: false,
      pitSpeedWarning: false,
    },
    telemetry: {
      currentLapTime: 0,
      lapRunning: false,
      lastLapTime: 0,
      bestLap: null,
      position: 0,
      currentLap: 0,
      totalLaps: 0,
      timeDiff: 0,
      carClass: null,
      classPosition: null,
      classGap: null,
      classInterval: null,
      mode: "sprint",
    },
    startLights: { active: false, isExiting: false, sequenceStartTime: 0, lightCount: 0 },
    centerFlag: { active: false, type: "none", text: "" },
    activePenalty: null,
    blueFlag: null,
    blackFlags: [],
    yellowAlertQueue: [],
    activeYellowAlert: null,
    giveBack: { active: false, text: "GIVE BACK POSITION", targetNumber: null, remainingSeconds: 0 },
    alertGradientStops: Object.assign({}, DEFAULT_ALERT_GRADIENT_STOPS),
    isTestMode: false,
  };

  var DOM = {};

  function cacheDom() {
    var byId = function (id) { return document.getElementById(id); };
    DOM.speedometer = byId("speedometer");
    DOM.ambientWashA = byId("hud-ambient-wash-a");
    DOM.ambientWashB = byId("hud-ambient-wash-b");
    DOM.haloAlertWrapper = byId("halo-alert-wrapper");
    DOM.dockedAlertContainer = byId("docked-alert-container");

    DOM.rpmSection = byId("rpm-section");
    DOM.rpmBar = byId("rpm-bar");
    DOM.rpmLeds = DOM.rpmBar ? DOM.rpmBar.querySelectorAll(".rpm-led") : [];

    DOM.gearDisplay = byId("gear-display");
    DOM.speedDisplay = byId("speed-display");
    DOM.speedUnitLabel = byId("speed-unit-label");

    DOM.hudCurrentLaptime = byId("hud-current-laptime");
    DOM.hudLastLap = byId("hud-last-lap");
    DOM.hudBestLap = byId("hud-best-lap");
    DOM.hudPosition = byId("hud-position");
    DOM.hudLapCounter = byId("hud-lap-counter");
    DOM.hudTimeDiff = byId("hud-time-diff");

    DOM.fuelFill = byId("fuel-fill");
    DOM.fuelText = byId("fuel-text");
    DOM.fuelIconWrap = byId("fuel-icon-wrap");
    DOM.fuelSvg = DOM.fuelIconWrap ? DOM.fuelIconWrap.querySelector("svg") : null;
    var fuelSegWrap = byId("fuel-bar-segments");
    DOM.fuelSegments = fuelSegWrap ? fuelSegWrap.querySelectorAll(".seg") : [];

    DOM.healthFill = byId("health-fill");
    DOM.healthText = byId("health-text");
    DOM.healthIconWrap = byId("health-icon-wrap");
    DOM.healthSvg = DOM.healthIconWrap ? DOM.healthIconWrap.querySelector("svg") : null;
    var healthSegWrap = byId("health-bar-segments");
    DOM.healthSegments = healthSegWrap ? healthSegWrap.querySelectorAll(".seg") : [];

    DOM.engineContainer = byId("engine-container");
    DOM.engineStatus = byId("engine-status");
    DOM.engineSvg = DOM.engineContainer ? DOM.engineContainer.querySelector("svg") : null;
    DOM.engineInner = DOM.engineSvg ? DOM.engineSvg.querySelector("circle:last-child") : null;

    DOM.seatbeltsContainer = byId("seatbelts-container");
    DOM.seatbeltsStatus = byId("seatbelts-status");
    DOM.seatbeltsSvg = DOM.seatbeltsContainer ? DOM.seatbeltsContainer.querySelector("svg") : null;
    DOM.seatbeltsBuckle = DOM.seatbeltsSvg ? DOM.seatbeltsSvg.querySelector("circle") : null;

    DOM.headlightsContainer = byId("headlights-container");
    DOM.headlightsStatus = byId("headlights-status");
    DOM.headlightsSvg = DOM.headlightsContainer ? DOM.headlightsContainer.querySelector("svg") : null;

    DOM.indicatorLeft = byId("indicator-left");
    DOM.indicatorLeftSvg = DOM.indicatorLeft ? DOM.indicatorLeft.querySelector("svg") : null;
    DOM.indicatorRight = byId("indicator-right");
    DOM.indicatorRightSvg = DOM.indicatorRight ? DOM.indicatorRight.querySelector("svg") : null;
    DOM.odometer = byId("odometer");

    DOM.startLightsWrapper = byId("start-lights-wrapper");
    DOM.startLightUnits = [
      byId("start-light-1"),
      byId("start-light-2"),
      byId("start-light-3"),
      byId("start-light-4"),
      byId("start-light-5"),
    ];
  }

  function normalizeSpeedUnit(unit) {
    var u = String(unit || "").trim().toLowerCase();
    return (u === "kmh" || u === "km/h" || u === "kph") ? "kmh" : "mph";
  }

  function toDisplaySpeed(speedMps, unit) {
    var mps = Math.max(0, Number(speedMps) || 0);
    var u = normalizeSpeedUnit(unit || state.speedUnit);
    return Math.round(mps * (u === "kmh" ? MPS_TO_KMH : MPS_TO_MPH));
  }

  // Early-warning pit speed threshold (15.0 MPH = 6.7056 m/s; backend penalizes at > 7.15264 m/s / 16 MPH)
  function isPitSpeeding(speedMps) {
    return (Number(speedMps) || 0) * MPS_TO_MPH > 15.0;
  }

  function formatHudLapTime(secs, allowZero) {
    if (secs === null || secs === undefined || isNaN(secs)) return "--:--.---";
    var num = Number(secs);
    if (!isFinite(num) || num < 0) return "--:--.---";
    if (num === 0 && !allowZero) return "--:--.---";
    var mins = Math.floor(num / 60);
    var s = num % 60;
    if (s >= 59.9995) {
      mins += 1;
      s = 0;
    }
    return mins > 0 ? mins + ":" + (s < 10 ? "0" : "") + s.toFixed(3) : s.toFixed(3);
  }

  var audio = {
    playTone: function (freq, duration, type) {
      if (window.NUI) window.NUI.playTone(freq, duration || 0.15, type || "sine", 0.15);
    },
    playWarningBeep: function () {
      if (!window.NUI) return;
      window.NUI.playTone(620, 0.12, "triangle", 0.15, 0);
      window.NUI.playTone(840, 0.16, "triangle", 0.15, 0.14);
    },
  };

  window.HUD.state = state;
  window.HUD.DOM = DOM;
  window.HUD.cacheDom = cacheDom;
  window.HUD.normalizeSpeedUnit = normalizeSpeedUnit;
  window.HUD.toDisplaySpeed = toDisplaySpeed;
  window.HUD.isPitSpeeding = isPitSpeeding;
  window.HUD.formatHudLapTime = formatHudLapTime;
  window.HUD.audio = audio;
  window.HUD.FLAG_CONFIG = FLAG_CONFIG;
  window.HUD.DEFAULT_ALERT_GRADIENT_STOPS = DEFAULT_ALERT_GRADIENT_STOPS;
})(window);
