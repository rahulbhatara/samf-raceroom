/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Main Boot Orchestrator
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function fetchTeams() {
    fetch("/api/teams")
      .then(function (res) { return res.json(); })
      .then(function (teams) {
        if (Array.isArray(teams)) {
          window.Scoreboard.state.teams = teams;
          teams.forEach(function (t) {
            if (t.name && t.logo_url) {
              window.Scoreboard.registerTeamLogo(t.name, t.logo_url);
            }
          });
          if (window.Scoreboard.render) {
            window.Scoreboard.render.renderStandings(true);
          }
        }
      })
      .catch(function () {});
  }

  function init() {
    window.Scoreboard.cacheDom();

    var path = window.location.pathname || "";
    var search = window.location.search || "";
    var bodyMode = document.body ? document.body.getAttribute("data-mode") : "";

    if (bodyMode === "endurance" || path.indexOf("/endurance") !== -1 || search.indexOf("endurance") !== -1) {
      window.Scoreboard.state.mode = "endurance";
      window.Scoreboard.state.enduranceDisplayMode = "class_grouped";
      window._forcedMode = true;
      if (document.body) document.body.setAttribute("data-mode", "endurance");
    } else if (path.indexOf("/qualifying") !== -1 || search.indexOf("qualifying") !== -1) {
      window.Scoreboard.state.mode = "qualifying";
      window._forcedMode = true;
      window._practiceDisplay = false;
      if (document.body) document.body.setAttribute("data-mode", "qualifying");
    } else if (path.indexOf("/practice") !== -1 || path.indexOf("/pratice") !== -1 || search.indexOf("practice") !== -1 || search.indexOf("pratice") !== -1) {
      window.Scoreboard.state.mode = "qualifying";
      window._forcedMode = true;
      window._practiceDisplay = true;
      if (document.body) document.body.setAttribute("data-mode", "qualifying");
    } else {
      window.Scoreboard.state.mode = "race";
      if (document.body && !document.body.getAttribute("data-mode")) {
        document.body.setAttribute("data-mode", "race");
      }
    }

    // Dynamic teams & logos from database
    fetchTeams();
    setInterval(fetchTeams, 30000);

    if (window.Scoreboard.timer) {
      window.Scoreboard.timer.startTicker();
    }

    if (window.Scoreboard.wsBridge) {
      window.Scoreboard.wsBridge.setupBridge();
    }

    if (window.Scoreboard.render) {
      window.Scoreboard.render.renderHeader();
      window.Scoreboard.render.renderBanners();
      window.Scoreboard.render.renderStandings(true);
    }

    if (window.Scoreboard.autoCycles) {
      if (window.Scoreboard.state.mode === "endurance") {
        window.Scoreboard.autoCycles.startWecAutoCycle();
      } else if (window.Scoreboard.state.mode === "race") {
        window.Scoreboard.autoCycles.startF1AutoCycle();
      }
    }

    if (window.Scoreboard.trackMap) {
      window.Scoreboard.trackMap.fetchTrackDef();
    }

    if (window.Scoreboard.wsBridge) {
      window.Scoreboard.wsBridge.connectWsCef();
    }
  }

  window.Scoreboard.init = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})(window);
