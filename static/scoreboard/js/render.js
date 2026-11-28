/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Render Orchestrator & Public API Facade
 * ============================================================================
 * Coordinates modular render subsystems: helpers, motion, timer, banners,
 * components, sprint & endurance standings.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var lastStandingsSignature = "";

  // ─── Standings Signature Calculation ──────────────────────────────────────

  function computeStandingsSignature(state) {
    var parts = [];
    var nowMs = Date.now();

    if (state.mode === "endurance") {
      var endData = state.enduranceData;
      var cars = (endData && Array.isArray(endData.cars)) ? endData.cars : [];
      parts.push("endurance", state.enduranceDisplayMode, state.activeFlagState || "none", cars.length);
      for (var i = 0; i < cars.length; i++) {
        var c = cars[i];
        parts.push(
          (c.car_number || 0) + "," +
          (c.active_driver || "") + "," +
          (c.class_position || 0) + "," +
          (c.overall_position || 0) + "," +
          (c.car_class || "") + "," +
          (c.in_pit ? 1 : 0) + "," +
          (c.penalty_seconds || 0) + "," +
          (c.has_blue_flag ? 1 : 0) + "," +
          (c.gap_to_class_leader != null ? c.gap_to_class_leader : (c.gap_to_overall_leader || 0)) + "," +
          (c.interval_in_class != null ? c.interval_in_class : (c.interval_overall || 0)) + "," +
          (c.total_laps || 0) + "," +
          (c.best_lap || 0) + "," +
          (c.last_lap_time || 0) + "," +
          (c.current_sector || 0) + "," +
          (c.is_fastest_overall ? 1 : 0) + "," +
          (c.is_finished ? 1 : 0)
        );
      }
      var swapKeys = Object.keys(state.driverSwapAlerts || {});
      var activeSwaps = swapKeys.filter(function (k) {
        return state.driverSwapAlerts[k] && state.driverSwapAlerts[k].expiresAt > nowMs;
      });
      if (activeSwaps.length > 0) parts.push("swaps:" + activeSwaps.sort().join(","));
    } else {
      var entries = state.entries || [];
      parts.push("sprint", state.mode, state.timeMode, state.activeFlagState || "none", entries.length);
      for (var j = 0; j < entries.length; j++) {
        var e = entries[j];
        parts.push(
          (e.car_number || e.id || 0) + "," +
          (e.name || "") + "," +
          (e.delta || 0) + "," +
          (e.interval || 0) + "," +
          (e.best_lap || 0) + "," +
          (e.current_lap || 0) + "," +
          (e.current_sector || 0) + "," +
          (e.is_in_pit ? 1 : 0) + "," +
          (e.has_blue_flag ? 1 : 0) + "," +
          (e.penalty_seconds || 0) + "," +
          (e.is_fastest_overall ? 1 : 0) + "," +
          (e.is_finished ? 1 : 0)
        );
      }
    }

    // Always include active lap sliders in signature to ensure auto-removal on expiry
    var sliderKeys = Object.keys(state.lapSliders || {});
    var activeSliders = sliderKeys.filter(function (k) {
      return state.lapSliders[k] && state.lapSliders[k].expiresAt > nowMs;
    });
    if (activeSliders.length > 0) {
      parts.push("sliders:" + activeSliders.sort().join(","));
    }

    // Always include active overtake arrows in signature to ensure auto-removal on expiry
    var arrowKeys = Object.keys(state.posArrows || {});
    var activeArrows = arrowKeys.filter(function (k) {
      return state.posArrows[k] && state.posArrows[k].expiresAt > nowMs;
    });
    if (activeArrows.length > 0) {
      parts.push("arrows:" + activeArrows.sort().join(","));
    }

    return parts.join("|");
  }

  // ─── Header & Panel Flag Orchestration ────────────────────────────────────

  function updatePanelFlagClass() {
    if (window.Scoreboard.banners && window.Scoreboard.banners.updatePanelFlagClass) {
      window.Scoreboard.banners.updatePanelFlagClass();
    }
  }

  function renderHeader() {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.timer) return;

    var isEndurance = state.mode === "endurance" ||
                      (document.body && document.body.getAttribute("data-mode") === "endurance") ||
                      (DOM.timer && DOM.timer.classList.contains("endurance"));
    var isQualifying = state.mode === "qualifying";

    // 1. Session Timer
    var formattedTime = window.Scoreboard.formatTime(state.sessionTimer, isEndurance || state.sessionTimer >= 3600);
    if (window.Scoreboard.timer && window.Scoreboard.timer.updateTicker) {
      window.Scoreboard.timer.updateTicker(DOM.timer, formattedTime);
    }
    if (isEndurance) DOM.timer.classList.add("endurance");
    else DOM.timer.classList.remove("endurance");

    // 2. Timing Mode Pill (Displays INTERVAL / LEADER during Race auto-cycling)
    if (DOM.timingModePill) {
      if (state.mode === "race") {
        DOM.timingModePill.style.display = "inline-flex";
        DOM.timingModePill.textContent = (state.timeMode || "INTERVAL").toUpperCase();
      } else {
        DOM.timingModePill.style.display = "none";
      }
    }

    // 3. Lap Counter / Badge
    if (DOM.lapPill) {
      if (isQualifying) {
        DOM.lapPill.style.display = "flex";
        DOM.lapPill.className = "qualifying";
        var qPhase = (state.qualifyingData && state.qualifyingData.phase) || "session";
        var isPractice = window._practiceDisplay === true;
        var sessionLabel = isPractice ? "PRACTICE" : "QUALIFYING";
        if (qPhase === "return_to_pit") {
          DOM.lapPill.innerHTML = '<span class="sb-lap-warn">RETURN TO PIT</span>';
        } else if (qPhase === "ended") {
          DOM.lapPill.innerHTML = '<span class="sb-lap-end">ENDED</span>';
        } else {
          DOM.lapPill.innerHTML = "<span>" + sessionLabel + "</span>";
        }
      } else if (isEndurance) {
        DOM.lapPill.style.display = "none";
      } else {
        DOM.lapPill.style.display = "flex";
        DOM.lapPill.className = "";
        var displayCurrentLap = state.totalLaps > 0 ? Math.min(state.currentLap, state.totalLaps) : state.currentLap;
        DOM.lapPill.innerHTML = '<span class="sb-lap-label">LAP</span>' +
          '<span id="sb-lap-current" class="sb-lap-cur">' + displayCurrentLap + '</span>' +
          '<span class="sb-lap-sep">/</span>' +
          '<span id="sb-lap-total" class="sb-lap-tot">' + state.totalLaps + '</span>';
      }
    }

    updatePanelFlagClass();
  }

  function renderBanners() {
    if (window.Scoreboard.banners && window.Scoreboard.banners.renderBanners) {
      window.Scoreboard.banners.renderBanners();
    }
  }

  // ─── Standings Orchestrator ────────────────────────────────────────────────

  function renderStandings(force) {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.list) return;

    var sig = computeStandingsSignature(state);
    if (!force && sig === lastStandingsSignature) {
      return;
    }
    lastStandingsSignature = sig;

    if (state.mode === "endurance") {
      if (window.Scoreboard.renderEndurance && window.Scoreboard.renderEndurance.renderEnduranceStandings) {
        window.Scoreboard.renderEndurance.renderEnduranceStandings();
      }
    } else {
      if (window.Scoreboard.renderSprint && window.Scoreboard.renderSprint.renderSprintStandings) {
        window.Scoreboard.renderSprint.renderSprintStandings();
      }
    }

    if (window.Scoreboard.autoScale) {
      window.Scoreboard.autoScale.requestRecalculate();
    }
  }

  // Delegated helpers for backward-compatible call signatures
  function renderEnduranceCarRow() {
    var endMod = window.Scoreboard.renderEndurance;
    if (endMod && endMod.renderEnduranceCarRow) {
      return endMod.renderEnduranceCarRow.apply(null, arguments);
    }
    return "";
  }

  function renderSprintCarRow() {
    var sprintMod = window.Scoreboard.renderSprint;
    if (sprintMod && sprintMod.renderSprintCarRow) {
      return sprintMod.renderSprintCarRow.apply(null, arguments);
    }
    return "";
  }

  function rowGradientValue(teamColor) {
    var helpers = window.Scoreboard.renderHelpers;
    if (helpers && helpers.rowGradientValue) {
      return helpers.rowGradientValue(teamColor);
    }
    return "";
  }

  // ─── Public API Exports ────────────────────────────────────────────────────

  window.Scoreboard.render = {
    updatePanelFlagClass: updatePanelFlagClass,
    renderHeader: renderHeader,
    renderBanners: renderBanners,
    renderStandings: renderStandings,
    renderEnduranceCarRow: renderEnduranceCarRow,
    renderSprintCarRow: renderSprintCarRow,
    rowGradientValue: rowGradientValue,
  };

})(window);
