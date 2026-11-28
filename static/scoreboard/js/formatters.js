/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Formatters & Helpers Module
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function formatF1Name(fullName) {
    if (!fullName) return "";
    var sanitized = fullName.replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, " ").trim();
    var parts = sanitized.split(/[\s_]+/).filter(Boolean);
    var lastName = parts.length > 0 ? parts[parts.length - 1] : fullName;
    var cleanName = lastName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleanName.length >= 3) {
      return cleanName.substring(0, 3);
    }
    var fullClean = sanitized.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
    if (cleanName.length > 0) return cleanName;
    return fullClean.substring(0, 3);
  }

  function normalizeKey(str) {
    if (!str) return "";
    return String(str).toLowerCase().replace(/\[.*?\]|\(.*?\)|<.*?>|\{.*?\}/g, "").replace(/[\s_-]+/g, " ").trim();
  }

  function formatTime(secs, forceHours) {
    if (secs === null || secs === undefined || secs <= 0 || isNaN(secs)) {
      return forceHours ? "00:00:00" : "00:00";
    }
    var s = Math.floor(secs % 60);
    if (forceHours || secs >= 3600) {
      var h = Math.floor(secs / 3600);
      var m = Math.floor((secs % 3600) / 60);
      return (h < 10 ? "0" + h : h) + ":" + (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
    }
    var totalM = Math.floor(secs / 60);
    return (totalM < 10 ? "0" + totalM : totalM) + ":" + (s < 10 ? "0" + s : s);
  }

  function formatLapTime(secs) {
    if (secs === null || secs === undefined || secs <= 0 || isNaN(secs) || secs === Infinity) {
      return "—";
    }
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    if (s >= 59.9995) {
      m += 1;
      s = 0;
    }
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(3);
  }

  function formatBroadcastGap(gapSeconds, isLeader, inPit) {
    if (inPit) return "PIT";
    if (isLeader) return "LEADER";
    if (gapSeconds <= 0 || isNaN(gapSeconds)) return "--.---";
    if (gapSeconds >= 60) {
      var mins = Math.floor(gapSeconds / 60);
      var secs = gapSeconds % 60;
      return "+" + mins + ":" + (secs < 10 ? "0" : "") + secs.toFixed(3);
    }
    return "+" + gapSeconds.toFixed(3);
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

  function getClassPriority(className) {
    var c = (className || "").toUpperCase().replace(/[\s_-]+/g, "");
    if (c.indexOf("HYPER") !== -1 || c === "HY") return 1;
    if (c.indexOf("GTPRO") !== -1 || c.indexOf("GTE") !== -1) return 2;
    if (c.indexOf("GT4") !== -1) return 3;
    if (c.indexOf("GT3") !== -1 || c.indexOf("LMGT3") !== -1) return 4;
    if (c.indexOf("LMP2") !== -1 || c === "P2") return 5;
    return 99;
  }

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

  function formatDriverDisplayName(fullName) {
    return formatF1Name(fullName);
  }

  // Dynamic team logos registry populated from Database (/api/teams or WebSocket team_logos)
  var dynamicTeamLogos = {};
  var failedTeamLogos = {};

  function registerTeamLogo(teamName, logoUrl) {
    if (!teamName || !logoUrl) return;
    var clean = normalizeKey(teamName);
    dynamicTeamLogos[clean] = logoUrl.trim();
    if (window.Scoreboard.state) {
      window.Scoreboard.state.teamLogos[clean] = logoUrl.trim();
    }
  }

  function setTeamLogos(logosObj) {
    if (!logosObj || typeof logosObj !== "object") return;
    for (var k in logosObj) {
      if (logosObj.hasOwnProperty(k) && logosObj[k]) {
        registerTeamLogo(k, logosObj[k]);
      }
    }
  }

  function getTeamLogo(teamName, customLogo) {
    var clean = teamName ? normalizeKey(teamName) : "";
    if (clean && failedTeamLogos[clean]) return DEFAULT_LOGO;

    // 1. Direct custom logo from car / entry object
    if (customLogo && typeof customLogo === "string" && customLogo.trim() && customLogo !== "/static/team/logo_samc.png") {
      var trimmed = customLogo.trim();
      var resolvedCustom = "";
      if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) resolvedCustom = trimmed;
      else if (trimmed.startsWith("/static/team/")) resolvedCustom = CDN_BASE + "/" + trimmed.replace("/static/team/", "");
      else resolvedCustom = trimmed;

      if (failedTeamLogos[normalizeKey(resolvedCustom)]) return DEFAULT_LOGO;
      return resolvedCustom;
    }

    // 2. Resolve dynamically from database registry
    if (teamName) {
      var clean = normalizeKey(teamName);
      if (failedTeamLogos[clean]) return DEFAULT_LOGO;

      // Check dynamic cache
      if (dynamicTeamLogos[clean]) return dynamicTeamLogos[clean];
      if (window.Scoreboard.state && window.Scoreboard.state.teamLogos && window.Scoreboard.state.teamLogos[clean]) {
        return window.Scoreboard.state.teamLogos[clean];
      }

      // Check state.teams array
      if (window.Scoreboard.state && Array.isArray(window.Scoreboard.state.teams)) {
        var match = window.Scoreboard.state.teams.find(function (t) {
          return normalizeKey(t.name) === clean;
        });
        if (match && match.logo_url) {
          dynamicTeamLogos[clean] = match.logo_url;
          return match.logo_url;
        }
      }
    }

    return DEFAULT_LOGO;
  }

  function escapeHtml(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function handleLogoError(imgEl, optTeamName) {
    if (!imgEl) return;
    var teamName = optTeamName || imgEl.getAttribute("data-team");
    if (teamName) {
      var clean = normalizeKey(teamName);
      failedTeamLogos[clean] = true;
    }
    if (imgEl.src !== DEFAULT_LOGO) {
      imgEl.src = DEFAULT_LOGO;
    } else {
      imgEl.style.visibility = "hidden";
    }
  }

  window.Scoreboard.escapeHtml = escapeHtml;
  window.Scoreboard.escapeAttr = escapeAttr;
  window.Scoreboard.DEFAULT_LOGO = DEFAULT_LOGO;
  window.Scoreboard.CDN_ICONS = CDN_ICONS;
  window.Scoreboard.handleLogoError = handleLogoError;
  window.Scoreboard.registerTeamLogo = registerTeamLogo;
  window.Scoreboard.setTeamLogos = setTeamLogos;
  window.Scoreboard.dynamicLogos = dynamicTeamLogos;
  window.Scoreboard.formatF1Name = formatF1Name;
  window.Scoreboard.formatDriverDisplayName = formatDriverDisplayName;
  window.Scoreboard.normalizeKey = normalizeKey;
  window.Scoreboard.formatTime = formatTime;
  window.Scoreboard.formatLapTime = formatLapTime;
  window.Scoreboard.formatBroadcastGap = formatBroadcastGap;
  window.Scoreboard.getClassBadge = getClassBadge;
  window.Scoreboard.getClassPriority = getClassPriority;
  window.Scoreboard.getTeamLogo = getTeamLogo;

})(window);
