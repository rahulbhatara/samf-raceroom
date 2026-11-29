/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Render Orchestrator & Public API Facade
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var lastStandingsSignature = "";
  var lastLapPillSignature = "";

  function computeStandingsSignature(state) {
    var parts = [];
    var nowMs = Date.now();

    if (state.mode === "endurance") {
      var endData = state.enduranceData;
      var cars = (endData && Array.isArray(endData.cars)) ? endData.cars : [];
      var cfl = (endData && endData.class_fastest_laps) || {};
      parts.push("endurance", state.enduranceDisplayMode, state.activeFlagState || "none", cars.length);
      var cflKeys = Object.keys(cfl).sort();
      for (var k = 0; k < cflKeys.length; k++) {
        parts.push("cfl:" + cflKeys[k] + "=" + (cfl[cflKeys[k]] || 0));
      }
      for (var i = 0; i < cars.length; i++) {
        var c = cars[i];
        parts.push(
          (c.car_number || 0) + "," + (c.active_driver || "") + "," +
          (c.class_position || 0) + "," + (c.overall_position || 0) + "," +
          (c.car_class || "") + "," + (c.team_name || "") + "," + (c.color || "") + "," + (c.logo_url || "") + "," +
          (c.in_pit ? 1 : 0) + "," + (c.penalty_seconds || 0) + "," + (c.has_blue_flag ? 1 : 0) + "," +
          (c.gap_to_class_leader != null ? c.gap_to_class_leader : (c.gap_to_overall_leader || 0)) + "," +
          (c.interval_in_class != null ? c.interval_in_class : (c.interval_overall || 0)) + "," +
          (c.total_laps || 0) + "," + (c.best_lap || 0) + "," + (c.last_lap_time || 0) + "," +
          (c.current_sector || 0) + "," + (c.is_finished ? 1 : 0)
        );
      }
      var activeSwaps = Object.keys(state.driverSwapAlerts || {}).filter(function (sk) {
        return state.driverSwapAlerts[sk] && state.driverSwapAlerts[sk].expiresAt > nowMs;
      });
      if (activeSwaps.length > 0) parts.push("swaps:" + activeSwaps.sort().join(","));
    } else {
      var entries = state.entries || [];
      parts.push("sprint", state.mode, state.timeMode, state.activeFlagState || "none", entries.length);
      for (var j = 0; j < entries.length; j++) {
        var e = entries[j];
        parts.push(
          (e.car_number || e.id || 0) + "," + (e.name || "") + "," +
          (e.team || "") + "," + (e.color || "") + "," + (e.logo_url || "") + "," +
          (e.delta || 0) + "," + (e.interval || 0) + "," +
          (e.laps_behind_leader || 0) + "," + (e.laps_behind_prev || 0) + "," +
          (e.best_lap || 0) + "," + (e.current_lap || 0) + "," + (e.current_sector || 0) + "," +
          (e.is_in_pit ? 1 : 0) + "," + (e.has_blue_flag ? 1 : 0) + "," +
          (e.penalty_seconds || 0) + "," + (e.is_fastest_overall ? 1 : 0) + "," + (e.is_finished ? 1 : 0)
        );
      }
    }

    var activeSliders = Object.keys(state.lapSliders || {}).filter(function (sk) {
      return state.lapSliders[sk] && state.lapSliders[sk].expiresAt > nowMs;
    });
    if (activeSliders.length > 0) parts.push("sliders:" + activeSliders.sort().join(","));

    var activeArrows = Object.keys(state.posArrows || {}).filter(function (ak) {
      return state.posArrows[ak] && state.posArrows[ak].expiresAt > nowMs;
    });
    if (activeArrows.length > 0) parts.push("arrows:" + activeArrows.sort().join(","));

    return parts.join("|");
  }

  function updatePanelFlagClass() {
    if (SB.banners && SB.banners.updatePanelFlagClass) SB.banners.updatePanelFlagClass();
  }

  function renderHeader() {
    var state = SB.state;
    var DOM = SB.DOM;
    if (!DOM || !DOM.timer) return;

    var isEndurance = state.mode === "endurance" ||
      (document.body && document.body.getAttribute("data-mode") === "endurance") ||
      DOM.timer.classList.contains("endurance");
    var isQualifying = state.mode === "qualifying";

    var formattedTime = SB.formatTime(state.sessionTimer, isEndurance || state.sessionTimer >= 3600);
    if (SB.timer && SB.timer.updateTicker) SB.timer.updateTicker(DOM.timer, formattedTime);
    DOM.timer.classList.toggle("endurance", isEndurance);

    if (DOM.timingModePill) {
      if (state.mode === "race") {
        DOM.timingModePill.style.display = "inline-flex";
        var pillText = (state.timeMode || "INTERVAL").toUpperCase();
        if (DOM.timingModePill.textContent !== pillText) DOM.timingModePill.textContent = pillText;
      } else {
        DOM.timingModePill.style.display = "none";
      }
    }

    if (DOM.lapPill) {
      var lapSig;
      if (isQualifying) {
        var qPhase = (state.qualifyingData && state.qualifyingData.phase) || "session";
        var label = window._practiceDisplay === true ? "PRACTICE" : "QUALIFYING";
        lapSig = "q:" + qPhase + ":" + label;
        if (lapSig !== lastLapPillSignature) {
          lastLapPillSignature = lapSig;
          DOM.lapPill.style.display = "flex";
          DOM.lapPill.className = "qualifying";
          DOM.lapPill.innerHTML = qPhase === "return_to_pit"
            ? '<span class="sb-lap-warn">RETURN TO PIT</span>'
            : qPhase === "ended"
              ? '<span class="sb-lap-end">ENDED</span>'
              : "<span>" + label + "</span>";
        }
      } else if (isEndurance) {
        lapSig = "end";
        if (lapSig !== lastLapPillSignature) {
          lastLapPillSignature = lapSig;
          DOM.lapPill.style.display = "none";
        }
      } else {
        var curLap = state.totalLaps > 0 ? Math.min(state.currentLap, state.totalLaps) : state.currentLap;
        lapSig = "r:" + curLap + "/" + state.totalLaps;
        if (lapSig !== lastLapPillSignature) {
          lastLapPillSignature = lapSig;
          DOM.lapPill.style.display = "flex";
          DOM.lapPill.className = "";
          DOM.lapPill.innerHTML =
            '<span class="sb-lap-label">LAP</span>' +
            '<span id="sb-lap-current" data-testid="sb-lap-current" class="sb-lap-cur">' + curLap + "</span>" +
            '<span class="sb-lap-sep">/</span>' +
            '<span id="sb-lap-total" data-testid="sb-lap-total" class="sb-lap-tot">' + state.totalLaps + "</span>";
        }
      }
    }

    updatePanelFlagClass();
  }

  function renderBanners() {
    if (SB.banners && SB.banners.renderBanners) SB.banners.renderBanners();
  }

  function renderStandings(force) {
    var state = SB.state;
    var DOM = SB.DOM;
    if (!DOM || !DOM.list) return;

    var sig = computeStandingsSignature(state);
    if (!force && sig === lastStandingsSignature) return;
    lastStandingsSignature = sig;

    if (state.mode === "endurance") {
      if (SB.renderEndurance) SB.renderEndurance.renderEnduranceStandings();
    } else if (SB.renderSprint) {
      SB.renderSprint.renderSprintStandings();
    }

    if (SB.autoScale) SB.autoScale.requestRecalculate();
  }

  SB.render = {
    computeStandingsSignature: computeStandingsSignature,
    updatePanelFlagClass: updatePanelFlagClass,
    renderHeader: renderHeader,
    renderBanners: renderBanners,
    renderStandings: renderStandings,
    renderEnduranceCarRow: function () {
      return SB.renderEndurance ? SB.renderEndurance.renderEnduranceCarRow.apply(null, arguments) : "";
    },
    renderSprintCarRow: function () {
      return SB.renderSprint ? SB.renderSprint.renderSprintCarRow.apply(null, arguments) : "";
    },
    rowGradientValue: function (c) {
      return SB.rowGradientValue ? SB.rowGradientValue(c) : "";
    },
  };
})(window);
