/* ==========================================================================
   SAMC RaceRoom - Scoreboard Core: State, Formatters, Audio, Scale & Cycles
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var CDN_BASE = "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets";
  var DEFAULT_LOGO = CDN_BASE + "/logo_samc.png";
  var CDN_ICONS = {
    COLLISION: CDN_BASE + "/collision_icon.svg",
    BLUE_FLAG: CDN_BASE + "/blue_flag_icon.svg",
    FASTEST_LAP: CDN_BASE + "/fastes_lap_icon.svg",
    CHEQUERED_FLAG: CDN_BASE + "/checkere_flag_scoreboard.svg",
    SAFETY_CAR: CDN_BASE + "/safety_car.svg",
    EVENT_BANNER: CDN_BASE + "/zancudo_3hours_banner.svg",
    DEFAULT_LOGO: DEFAULT_LOGO,
  };

  function escapeHtml(s) {
    return window.NUI ? window.NUI.escapeHtml(s) : String(s == null ? "" : s);
  }

  function isEndurancePage() {
    var bodyMode = (typeof document !== "undefined" && document.body) ? document.body.getAttribute("data-mode") : "";
    var path = (window.location && window.location.pathname) || "";
    var search = (window.location && window.location.search) || "";
    return bodyMode === "endurance" || path.indexOf("/endurance") !== -1 || search.indexOf("endurance") !== -1;
  }

  function isScoreboardPage() {
    if (isEndurancePage()) return false;
    var path = (window.location && window.location.pathname) || "";
    return path.indexOf("/scoreboard") !== -1 || path.indexOf("/cef") !== -1;
  }

  // ─── State & DOM Cache ────────────────────────────────────────────────────

  var state = {
    mode: isEndurancePage() ? "endurance" : "race",
    sessionTimer: 0,
    currentLap: 0,
    totalLaps: 0,
    timeMode: "interval",
    autoCycleTimeMode: true,
    enduranceDisplayMode: "class_grouped",
    activeFlagState: "none",
    activeSectorsText: "",
    blueFlagText: "",
    isLapsLeftBannerVisible: false,
    lapsLeftMilestone: null,
    milestoneUnit: "",
    entries: [],
    enduranceData: null,
    qualifyingData: null,
    previousPositions: {},
    posArrows: {},
    lapSliders: {},
    previousLapTimes: {},
    enduranceLapTracker: {},
    previousDrivers: {},
    driverSwapAlerts: {},
    lastEnduranceMilestone: null,
    enduranceMilestoneShownAt: null,
    hasActiveTimerRun: false,
    hasInitialSprintStandings: false,
    teams: [],
    teamLogos: {},
  };

  var DOM = {};

  function cacheDom() {
    var byId = function (id) { return document.getElementById(id); };
    DOM.panel = byId("scoreboard-panel");
    DOM.timer = byId("sb-timer");
    DOM.timingModePill = byId("sb-timing-mode-pill");
    DOM.lapPill = byId("sb-lap");
    DOM.lapCurrent = byId("sb-lap-current");
    DOM.lapTotal = byId("sb-lap-total");
    DOM.banners = byId("sb-banners");
    DOM.list = byId("sb-list");
    DOM.trackMapContainer = byId("sb-track-map-container");
    DOM.trackCarsGroup = byId("track-cars-group");
  }

  // ─── Formatters & Style Helpers ───────────────────────────────────────────

  function formatF1Name(fullName) {
    if (!fullName) return "";
    var sanitized = String(fullName).replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, " ").trim();
    var parts = sanitized.split(/[\s_]+/).filter(Boolean);
    var lastName = parts.length > 0 ? parts[parts.length - 1] : String(fullName);
    var cleanName = lastName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleanName.length >= 3) return cleanName.substring(0, 3);
    if (cleanName.length > 0) return cleanName;
    return sanitized.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().substring(0, 3);
  }

  function normalizeKey(str) {
    if (!str) return "";
    return String(str).toLowerCase().replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "").replace(/[\s_-]+/g, " ").trim();
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatTime(secs, forceHours) {
    if (secs == null || secs <= 0 || isNaN(secs)) return forceHours ? "00:00:00" : "00:00";
    var s = Math.floor(secs % 60);
    if (forceHours || secs >= 3600) {
      return pad2(Math.floor(secs / 3600)) + ":" + pad2(Math.floor((secs % 3600) / 60)) + ":" + pad2(s);
    }
    return pad2(Math.floor(secs / 60)) + ":" + pad2(s);
  }

  function formatLapTime(secs) {
    if (secs == null || secs <= 0 || isNaN(secs) || !isFinite(secs)) return "—";
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    if (s >= 59.9995) { m += 1; s = 0; }
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(3);
  }

  function formatGapSec(secs) {
    if (secs == null || isNaN(secs) || secs <= 0) return "+0.0s";
    var rounded = Math.round(Number(secs) * 10) / 10;
    if (rounded >= 60) {
      var m = Math.floor(rounded / 60);
      var rem = (rounded % 60).toFixed(1);
      if (Number(rem) >= 60) { m += 1; rem = "0.0"; }
      return "+" + m + ":" + (Number(rem) < 10 ? "0" : "") + rem;
    }
    return "+" + rounded.toFixed(1) + "s";
  }

  function safePos(p) {
    var n = Number(p);
    return (!isNaN(n) && n > 0) ? n : 999999;
  }

  function getClassBadge(className) {
    var c = (className || "").toUpperCase().replace(/[\s_-]+/g, "");
    if (c.indexOf("HYPER") !== -1 || c === "HY") return { label: "HY", className: "badge-hypercar", color: "#e10600" };
    if (c.indexOf("GTPRO") !== -1 || c.indexOf("GTE") !== -1) return { label: "GT PRO", className: "badge-gtpro", color: "#10b981" };
    if (c.indexOf("GT4") !== -1) return { label: "GT4", className: "badge-gt4", color: "#06b6d4" };
    if (c.indexOf("GT3") !== -1 || c.indexOf("LMGT3") !== -1) return { label: "LMGT3", className: "badge-lmgt3", color: "#ff8000" };
    if (c.indexOf("LMP2") !== -1 || c === "P2") return { label: "LMP2", className: "badge-lmp2", color: "#0090ff" };
    return { label: (className || "").slice(0, 4).toUpperCase(), className: "badge-hypercar", color: "#71717a" };
  }

  function hexToRgb(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 225, g: 6, b: 0 };
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }

  function rowGradientValue(teamColor) {
    var c = hexToRgb(teamColor);
    var rgb = c.r + ", " + c.g + ", " + c.b;
    return "linear-gradient(90deg, rgba(" + rgb + ", 0.70) 0%, rgba(" + rgb + ", 0.45) 22%, rgba(" + rgb + ", 0.16) 45%, #15161b 78%)";
  }

  function applyRowGradient(rowEl, teamColor) {
    if (!rowEl || rowEl.getAttribute("data-team-color") === teamColor) return;
    rowEl.setAttribute("data-team-color", teamColor);
    rowEl.style.background = rowGradientValue(teamColor);
  }

  // ─── Team Logo Registry ───────────────────────────────────────────────────

  var dynamicTeamLogos = {};
  var failedTeamLogos = {};

  function registerTeamLogo(teamName, logoUrl) {
    if (!teamName || !logoUrl) return;
    var clean = normalizeKey(teamName);
    var trimmed = String(logoUrl).trim();
    dynamicTeamLogos[clean] = trimmed;
    state.teamLogos[clean] = trimmed;
  }

  function setTeamLogos(logosObj) {
    if (!logosObj || typeof logosObj !== "object") return;
    var keys = Object.keys(logosObj);
    for (var i = 0; i < keys.length; i++) {
      if (logosObj[keys[i]]) registerTeamLogo(keys[i], logosObj[keys[i]]);
    }
  }

  function getTeamLogo(teamName, customLogo) {
    var clean = teamName ? normalizeKey(teamName) : "";
    if (clean && failedTeamLogos[clean]) return DEFAULT_LOGO;

    if (customLogo && typeof customLogo === "string" && customLogo.trim() && customLogo !== "/static/team/logo_samc.png") {
      var trimmed = customLogo.trim();
      var resolved = (trimmed.indexOf("http://") === 0 || trimmed.indexOf("https://") === 0)
        ? trimmed
        : (trimmed.indexOf("/static/team/") === 0 ? CDN_BASE + "/" + trimmed.slice(13) : trimmed);
      return failedTeamLogos[normalizeKey(resolved)] ? DEFAULT_LOGO : resolved;
    }

    if (clean) {
      if (dynamicTeamLogos[clean]) return dynamicTeamLogos[clean];
      if (state.teamLogos[clean]) return state.teamLogos[clean];
      for (var i = 0; i < state.teams.length; i++) {
        if (normalizeKey(state.teams[i].name) === clean && state.teams[i].logo_url) {
          dynamicTeamLogos[clean] = state.teams[i].logo_url;
          return state.teams[i].logo_url;
        }
      }
    }
    return DEFAULT_LOGO;
  }

  function handleLogoError(imgEl, optTeamName) {
    if (!imgEl) return;
    var teamName = optTeamName || imgEl.getAttribute("data-team");
    if (teamName) failedTeamLogos[normalizeKey(teamName)] = true;
    if (imgEl.src !== DEFAULT_LOGO) imgEl.src = DEFAULT_LOGO;
    else imgEl.style.visibility = "hidden";
  }

  // ─── Flag Chime Audio (delegates to window.NUI.playTone) ──────────────────

  var pendingSecondToneTimer = null;
  var lastAlertFlag = "";
  var lastAlertTime = 0;

  function cancelPendingTone() {
    if (pendingSecondToneTimer) {
      clearTimeout(pendingSecondToneTimer);
      pendingSecondToneTimer = null;
    }
  }

  function playSound(freq, duration, type) {
    if (window.NUI) window.NUI.playTone(freq, duration, type, 0.12);
  }

  function playFlagAlertSound(flag) {
    if ((window.NUI && window.NUI.isMuted()) || !flag || flag === "none") return;
    var now = Date.now();
    if ((flag === lastAlertFlag && now - lastAlertTime < 2500) || now - lastAlertTime < 1000) return;
    lastAlertFlag = flag;
    lastAlertTime = now;
    cancelPendingTone();

    var patterns = {
      red: [[330, 0.4, "sawtooth", 0]],
      sc: [[440, 0.25, "sine", 0], [440, 0.25, "sine", 280]],
      yellow: [[440, 0.25, "sine", 0], [440, 0.25, "sine", 280]],
      green: [[523, 0.2, "sine", 0], [659, 0.3, "sine", 180]],
      checkered: [[587, 0.2, "triangle", 0], [880, 0.35, "triangle", 180]],
      formation: [[523, 0.2, "sine", 0], [392, 0.3, "sine", 180]],
    };
    var seq = patterns[flag];
    if (!seq) return;
    playSound(seq[0][0], seq[0][1], seq[0][2]);
    if (seq[1]) {
      pendingSecondToneTimer = setTimeout(function () {
        pendingSecondToneTimer = null;
        playSound(seq[1][0], seq[1][1], seq[1][2]);
      }, seq[1][3]);
    }
  }

  // ─── Auto-Scale (1080p Reference + Height Fit) ────────────────────────────

  var scaleRafId = null;
  var scaleObserver = null;
  var lastUiScale = -1;
  var lastTowerScale = -1;

  function computeScale() {
    scaleRafId = null;
    var vw = window.innerWidth || document.documentElement.clientWidth || 1920;
    var vh = window.innerHeight || document.documentElement.clientHeight || 1080;
    var uiScale = Math.max(0.55, Math.min(2.5, Math.min(vw / 1920, vh / 1080)));
    var towerScale = uiScale;

    var panel = DOM.panel || document.getElementById("scoreboard-panel");
    if (panel && panel.offsetHeight > 0) {
      var availH = vh - (14 * uiScale * 2);
      if (availH > 50) {
        var fitScale = availH / panel.offsetHeight;
        if (fitScale < uiScale) towerScale = Math.max(0.42, fitScale);
      }
    }

    var root = document.documentElement;
    if (Math.abs(uiScale - lastUiScale) > 0.002) {
      lastUiScale = uiScale;
      root.style.setProperty("--ui-scale", uiScale.toFixed(4));
    }
    if (Math.abs(towerScale - lastTowerScale) > 0.002) {
      lastTowerScale = towerScale;
      root.style.setProperty("--tower-scale", towerScale.toFixed(4));
    }
  }

  function requestRecalculateScale() {
    if (scaleRafId) return;
    scaleRafId = window.requestAnimationFrame
      ? window.requestAnimationFrame(computeScale)
      : setTimeout(computeScale, 16);
  }

  function initAutoScale() {
    computeScale();
    window.addEventListener("resize", requestRecalculateScale, { passive: true });
    var panel = DOM.panel || document.getElementById("scoreboard-panel");
    if (window.ResizeObserver && panel && !scaleObserver) {
      scaleObserver = new ResizeObserver(requestRecalculateScale);
      scaleObserver.observe(panel);
    }
  }

  function cleanupAutoScale() {
    if (scaleRafId) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(scaleRafId);
      else clearTimeout(scaleRafId);
      scaleRafId = null;
    }
    window.removeEventListener("resize", requestRecalculateScale);
    if (scaleObserver) {
      scaleObserver.disconnect();
      scaleObserver = null;
    }
  }

  // ─── Auto-Cycle Engine ────────────────────────────────────────────────────

  var wecAutoCycleTimer = null;

  function stopAllCycles() {
    if (wecAutoCycleTimer) {
      clearTimeout(wecAutoCycleTimer);
      wecAutoCycleTimer = null;
    }
  }

  function startF1AutoCycle() {
    stopAllCycles();
    state.timeMode = "interval";
  }

  function startWecAutoCycle() {
    stopAllCycles();
    if (state.mode !== "endurance" || !state.autoCycleTimeMode) return;

    var isGrouped = true;
    state.enduranceDisplayMode = "class_grouped";

    function scheduleNext() {
      if (!state.autoCycleTimeMode || state.mode !== "endurance") return;
      wecAutoCycleTimer = setTimeout(function () {
        wecAutoCycleTimer = null;
        if (!state.autoCycleTimeMode || state.mode !== "endurance") return;
        isGrouped = !isGrouped;
        state.enduranceDisplayMode = isGrouped ? "class_grouped" : "overall";
        if (SB.render) {
          SB.render.renderHeader();
          SB.render.renderStandings(true);
        }
        scheduleNext();
      }, 15000);
    }
    scheduleNext();
  }

  // ─── Public Exports (preserves full backward compatibility) ───────────────

  SB.state = state;
  SB.DOM = DOM;
  SB.cacheDom = cacheDom;
  SB.isEndurancePage = isEndurancePage;
  SB.isScoreboardPage = isScoreboardPage;
  SB.escapeHtml = escapeHtml;
  SB.escapeAttr = escapeHtml;
  SB.DEFAULT_LOGO = DEFAULT_LOGO;
  SB.CDN_ICONS = CDN_ICONS;
  SB.handleLogoError = handleLogoError;
  SB.registerTeamLogo = registerTeamLogo;
  SB.setTeamLogos = setTeamLogos;
  SB.dynamicLogos = dynamicTeamLogos;
  SB.formatF1Name = formatF1Name;
  SB.formatDriverDisplayName = formatF1Name;
  SB.normalizeKey = normalizeKey;
  SB.formatTime = formatTime;
  SB.formatLapTime = formatLapTime;
  SB.formatGapSec = formatGapSec;
  SB.safePos = safePos;
  SB.getClassBadge = getClassBadge;
  SB.getTeamLogo = getTeamLogo;
  SB.rowGradientValue = rowGradientValue;

  SB.renderHelpers = {
    escapeHtml: escapeHtml,
    escapeAttr: escapeHtml,
    hexToRgb: hexToRgb,
    rowGradientValue: rowGradientValue,
    applyRowGradient: applyRowGradient,
    formatGapSec: formatGapSec,
    safePos: safePos,
  };

  SB.audio = {
    playSound: playSound,
    playFlagAlertSound: playFlagAlertSound,
    cancelPendingTone: cancelPendingTone,
    isMuted: function () { return window.NUI ? window.NUI.isMuted() : false; },
  };

  SB.autoScale = {
    compute: computeScale,
    requestRecalculate: requestRecalculateScale,
    init: initAutoScale,
    cleanup: cleanupAutoScale,
  };

  SB.autoCycles = {
    startF1AutoCycle: startF1AutoCycle,
    startWecAutoCycle: startWecAutoCycle,
    stopAllCycles: stopAllCycles,
  };
})(window);
