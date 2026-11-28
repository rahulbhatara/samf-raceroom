/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: State & DOM Cache Module
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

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
    startLights: {
      active: false,
      sequenceStartTime: 0,
      lightCount: 0,
    },
    centerFlag: {
      active: false,
      type: "none",
      text: "",
    },
    activePenalty: null,
    blueFlag: null,
    blackFlags: [],
    yellowAlertQueue: [],
    activeYellowAlert: null,
    giveBack: {
      active: false,
      text: "GIVE BACK POSITION",
      targetNumber: null,
      remainingSeconds: 0,
    },
    alertGradientStops: Object.assign({}, DEFAULT_ALERT_GRADIENT_STOPS),
    isTestMode: false,
  };

  var DOM = {};

  function cacheDom() {
    DOM.speedometer = document.getElementById("speedometer");
    DOM.ambientWashA = document.getElementById("hud-ambient-wash-a");
    DOM.ambientWashB = document.getElementById("hud-ambient-wash-b");
    DOM.haloAlertWrapper = document.getElementById("halo-alert-wrapper");
    DOM.dockedAlertContainer = document.getElementById("docked-alert-container");

    DOM.rpmSection = document.getElementById("rpm-section");
    DOM.rpmBar = document.getElementById("rpm-bar");
    DOM.rpmLeds = DOM.rpmBar ? DOM.rpmBar.querySelectorAll(".rpm-led") : [];

    DOM.gearDisplay = document.getElementById("gear-display");
    DOM.speedDisplay = document.getElementById("speed-display");
    DOM.speedUnitLabel = document.getElementById("speed-unit-label");

    DOM.hudCurrentLaptime = document.getElementById("hud-current-laptime");
    DOM.hudLastLap = document.getElementById("hud-last-lap");
    DOM.hudBestLap = document.getElementById("hud-best-lap");
    DOM.hudPosition = document.getElementById("hud-position");
    DOM.hudLapCounter = document.getElementById("hud-lap-counter");
    DOM.hudTimeDiff = document.getElementById("hud-time-diff");

    DOM.fuelFill = document.getElementById("fuel-fill");
    DOM.fuelText = document.getElementById("fuel-text");
    DOM.fuelIconWrap = document.getElementById("fuel-icon-wrap");
    var fuelSegWrap = document.getElementById("fuel-bar-segments");
    DOM.fuelSegments = fuelSegWrap ? fuelSegWrap.querySelectorAll(".seg") : [];

    DOM.healthFill = document.getElementById("health-fill");
    DOM.healthText = document.getElementById("health-text");
    DOM.healthIconWrap = document.getElementById("health-icon-wrap");
    var healthSegWrap = document.getElementById("health-bar-segments");
    DOM.healthSegments = healthSegWrap ? healthSegWrap.querySelectorAll(".seg") : [];

    DOM.engineContainer = document.getElementById("engine-container");
    DOM.engineStatus = document.getElementById("engine-status");
    DOM.seatbeltsContainer = document.getElementById("seatbelts-container");
    DOM.seatbeltsStatus = document.getElementById("seatbelts-status");
    DOM.headlightsContainer = document.getElementById("headlights-container");
    DOM.headlightsStatus = document.getElementById("headlights-status");

    DOM.indicatorLeft = document.getElementById("indicator-left");
    DOM.indicatorRight = document.getElementById("indicator-right");
    DOM.odometer = document.getElementById("odometer");

    DOM.startLightsWrapper = document.getElementById("start-lights-wrapper");
    DOM.startLightUnits = [
      document.getElementById("start-light-1"),
      document.getElementById("start-light-2"),
      document.getElementById("start-light-3"),
      document.getElementById("start-light-4"),
      document.getElementById("start-light-5"),
    ];
  }

  function toDisplaySpeed(speed_mps, unit) {
    return Math.round(speed_mps * 2.236936);
  }

  function isPitSpeeding(speed_mps) {
    return (speed_mps * 2.236936) > 15.0;
  }

  function formatHudLapTime(secs) {
    if (secs === null || secs === undefined || isNaN(secs)) return "--:--.---";
    if ((!secs || secs <= 0) && !(window.HUD.state && window.HUD.state.telemetry && window.HUD.state.telemetry.lapRunning)) return "--:--.---";
    var v = Math.max(0, secs || 0);
    var mins = Math.floor(v / 60);
    var s = v % 60;
    if (s >= 59.9995) {
      mins += 1;
      s = 0;
    }
    if (mins > 0) {
      return mins + ":" + (s < 10 ? "0" : "") + s.toFixed(3);
    }
    return s.toFixed(3);
  }

  window.HUD.state = state;
  window.HUD.DOM = DOM;
  window.HUD.cacheDom = cacheDom;
  window.HUD.toDisplaySpeed = toDisplaySpeed;
  window.HUD.isPitSpeeding = isPitSpeeding;
  window.HUD.formatHudLapTime = formatHudLapTime;
  window.HUD.FLAG_CONFIG = FLAG_CONFIG;
  window.HUD.DEFAULT_ALERT_GRADIENT_STOPS = DEFAULT_ALERT_GRADIENT_STOPS;

})(window);
