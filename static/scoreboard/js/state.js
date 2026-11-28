(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var isEndurancePage = (typeof document !== "undefined" && document.body && document.body.getAttribute("data-mode") === "endurance") ||
                        (typeof window !== "undefined" && window.location && (window.location.pathname || "").indexOf("/endurance") !== -1);

  var state = {
    mode: isEndurancePage ? "endurance" : "race", // "race" | "qualifying" | "endurance"
    sessionTimer: 0,
    currentLap: 0,
    totalLaps: 0,
    timeMode: "interval", // "interval" | "leader" | "bestlap"
    autoCycleTimeMode: true,
    enduranceDisplayMode: "class_grouped", // "overall" | "class_grouped"
    activeFlagState: "none",
    activeSectorsText: "",
    blueFlagText: "",
    isLapsLeftBannerVisible: false,
    lapsLeftMilestone: null,
    milestoneUnit: "",
    entries: [],
    enduranceData: null,
    qualifyingData: null,
    driverTelemetry: {},
    previousPositions: {},
    posArrows: {},
    lapSliders: {},
    previousLapTimes: {},
    enduranceLapTracker: {},
    previousDrivers: {},
    driverSwapAlerts: {},
    activeSwapBanner: null,
    lastEnduranceMilestone: null,
    enduranceMilestoneShownAt: null,
    hasActiveTimerRun: false,
    hasInitialSprintStandings: false,
    drivers: [],
    teams: [],
    teamLogos: {},
  };

  var DOM = {};

  function cacheDom() {
    DOM.panel = document.getElementById("scoreboard-panel");
    DOM.timer = document.getElementById("sb-timer");
    DOM.timingModePill = document.getElementById("sb-timing-mode-pill");
    DOM.lapPill = document.getElementById("sb-lap");
    DOM.lapCurrent = document.getElementById("sb-lap-current");
    DOM.lapTotal = document.getElementById("sb-lap-total");
    DOM.banners = document.getElementById("sb-banners");
    DOM.list = document.getElementById("sb-list");
    DOM.trackMapContainer = document.getElementById("sb-track-map-container");
    DOM.trackCarsGroup = document.getElementById("track-cars-group");
  }

  window.Scoreboard.state = state;
  window.Scoreboard.DOM = DOM;
  window.Scoreboard.cacheDom = cacheDom;

})(window);
