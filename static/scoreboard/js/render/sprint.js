/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Sprint & Qualifying Standings Module
 * ============================================================================
 * Direct Fast DOM micro-patching and FLIP motion reordering for Sprint/Race/Quali.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function getHelpers() {
    return window.Scoreboard.renderHelpers || {};
  }

  function getComponents() {
    return window.Scoreboard.renderComponents || {};
  }

  function getMotion() {
    return window.Scoreboard.renderMotion || {};
  }

  function escapeHtml(s) {
    var h = getHelpers();
    if (h.escapeHtml) return h.escapeHtml(s);
    if (s == null) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function escapeAttr(s) {
    var h = getHelpers();
    if (h.escapeAttr) return h.escapeAttr(s);
    if (s == null) return "";
    return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function computeSprintGapHtml(entry, pos, entries) {
    var state = window.Scoreboard.state;
    var formatGapSec = getHelpers().formatGapSec || function (s) { return "+" + Number(s || 0).toFixed(1) + "s"; };
    var isLeader = pos === 1;
    var gapMainHtml = "";
    var gapSubHtml = "";

    if (state.mode === "qualifying") {
      var qBest = (entry.best_lap != null && entry.best_lap > 0) ? entry.best_lap : null;
      var formatLapTime = window.Scoreboard.formatLapTime || function (t) { return String(t || ""); };
      if (isLeader) {
        gapMainHtml = '<span class="sb-gap leader" style="color: #c084fc;">' + (qBest != null ? formatLapTime(qBest) : "NO TIME") + '</span>';
        gapSubHtml = '<span class="sb-interval">POLE</span>';
      } else {
        var safeEntries = Array.isArray(entries) ? entries : ((state && state.entries) || []);
        var poleEntry = safeEntries[0];
        var poleBest = (poleEntry && poleEntry.best_lap != null && poleEntry.best_lap > 0) ? poleEntry.best_lap : null;
        var prevEntry = safeEntries[pos - 2];
        var prevBest = (prevEntry && prevEntry.best_lap != null && prevEntry.best_lap > 0) ? prevEntry.best_lap : null;

        if (qBest != null && poleBest != null) {
          var deltaLeader = Number(entry.delta != null && entry.delta > 0 ? entry.delta : Math.max(0, qBest - poleBest));
          gapMainHtml = '<span class="sb-gap">+' + deltaLeader.toFixed(3) + '</span>';
        } else if (qBest != null) {
          gapMainHtml = '<span class="sb-gap">' + formatLapTime(qBest) + '</span>';
        } else {
          gapMainHtml = '<span class="sb-gap">NO TIME</span>';
        }

        if (qBest != null && prevBest != null) {
          var deltaPrev = Number(entry.interval != null && entry.interval > 0 ? entry.interval : Math.max(0, qBest - prevBest));
          gapSubHtml = '<span class="sb-interval">INT +' + deltaPrev.toFixed(3) + '</span>';
        } else {
          gapSubHtml = '<span class="sb-interval">—</span>';
        }
      }
    } else {
      var isRaceFinished = state.activeFlagState === "checkered" || (entry.is_finished && isLeader);
      if (isLeader) {
        var leaderLabel = isRaceFinished ? "WINNER" : "LEADER";
        var leaderColor = isRaceFinished ? "#fbbf24" : "#38bdf8";
        var leaderLap = state.totalLaps > 0 ? Math.min(entry.current_lap || 0, state.totalLaps) : (entry.current_lap || 0);
        var subText = isRaceFinished ? "FIN" : (leaderLap > 0 ? ("L " + escapeHtml(leaderLap)) : "GRID");
        gapMainHtml = '<span class="sb-gap leader" style="color: ' + leaderColor + ';">' + leaderLabel + '</span>';
        gapSubHtml = '<span class="sb-interval">' + subText + '</span>';
      } else {
        if (entry.is_in_pit && !entry.is_finished) {
          gapMainHtml = '<span class="sb-gap">PIT</span>';
          gapSubHtml = '<span class="sb-interval">IN PIT</span>';
        } else if (entry.laps_behind_leader && entry.laps_behind_leader >= 1) {
          gapMainHtml = '<span class="sb-gap lapped">+' + entry.laps_behind_leader + ' LAP' + (entry.laps_behind_leader > 1 ? 'S' : '') + '</span>';
          var intText = (entry.laps_behind_prev && entry.laps_behind_prev >= 1)
            ? "INT +" + entry.laps_behind_prev + " LAP" + (entry.laps_behind_prev > 1 ? "S" : "")
            : (entry.interval != null ? "INT " + formatGapSec(Number(entry.interval)) : "—");
          gapSubHtml = '<span class="sb-interval">' + escapeHtml(intText) + '</span>';
        } else {
          var gSec = (entry.delta != null && !isNaN(entry.delta)) ? Number(entry.delta) : 0;
          var iSec = (entry.interval != null && !isNaN(entry.interval)) ? Number(entry.interval) : 0;

          // Respect timeMode when auto-cycling between Interval and Leader view
          if (state.timeMode === "leader") {
            gapMainHtml = '<span class="sb-gap">' + formatGapSec(gSec) + '</span>';
            gapSubHtml = '<span class="sb-interval">GAP TO P1</span>';
          } else {
            gapMainHtml = '<span class="sb-gap">' + formatGapSec(iSec) + '</span>';
            gapSubHtml = '<span class="sb-interval">TO P1 ' + formatGapSec(gSec) + '</span>';
          }
        }
      }
    }

    return { main: gapMainHtml, sub: gapSubHtml, key: "gap:" + gapMainHtml + gapSubHtml };
  }

  function renderSprintCarRow(entry, pos, entries) {
    var state = window.Scoreboard.state || {};
    var helpers = getHelpers();
    var components = getComponents();
    pos = (pos != null && pos > 0) ? pos : 1;
    entries = Array.isArray(entries) ? entries : (state.entries || []);
    var carNum = (entry.car_number != null && entry.car_number !== "") ? entry.car_number : (entry.id != null ? entry.id : pos);
    var carKey = "sprint-" + String(carNum);
    var teamColor = entry.color || "#e10600";
    var teamName = entry.team || "";
    var logoUrl = window.Scoreboard.getTeamLogo(teamName, entry.logo_url);
    var displayName = window.Scoreboard.formatF1Name(entry.name) || entry.name || "";

    // 1. Unified Status Tags Stack & Slider
    var statusData = components.buildStatusStack({
      isFinished: entry.is_finished,
      hasBlueFlag: entry.has_blue_flag,
      penaltySecs: entry.penalty_seconds,
      isFastest: entry.is_fastest_overall,
      inPit: entry.is_in_pit,
      fastestTitle: "Fastest Lap"
    });
    var sliderData = components.buildLapSlider(carNum);
    var leftDockHtml = components.renderLeftDockHtml(statusData, sliderData);

    // 2. Unified Position Box
    var boxData = components.buildPositionBox(pos, carNum, carKey);
    var posBoxHtml = components.renderPositionBoxHtml(boxData);

    // 3. Unified Sector Dot
    var sectorDotData = components.buildSectorDot(entry.is_in_pit, entry.current_sector);

    // 4. Gap & Interval Column
    var gapData = computeSprintGapHtml(entry, pos, entries);
    var rowBg = helpers.rowGradientValue ? helpers.rowGradientValue(teamColor) : "";

    return '<div class="sb-row" data-car-key="' + escapeAttr(carKey) + '" data-team-color="' + escapeAttr(teamColor) + '" style="background: ' + escapeAttr(rowBg) + ';">' +
      leftDockHtml +
      posBoxHtml +
      '<div class="sb-driver-col">' +
        '<div class="sb-logo-box">' +
          '<img class="sb-team-logo" src="' + escapeAttr(logoUrl) + '" data-src="' + escapeAttr(logoUrl) + '" data-team="' + escapeAttr(teamName) + '" alt="" onerror="window.Scoreboard.handleLogoError(this)">' +
        '</div>' +
        '<span class="sb-driver-name" data-driver-name="' + escapeAttr(displayName) + '">' + escapeHtml(displayName) + '</span>' +
        sectorDotData.html +
      '</div>' +
      '<div class="sb-gap-col" data-col-key="' + escapeAttr(gapData.key) + '">' +
        gapData.main + gapData.sub +
      '</div>' +
    '</div>';
  }

  function updateSprintRowElement(rowEl, entry, pos, entries) {
    var state = window.Scoreboard.state;
    var helpers = getHelpers();
    var components = getComponents();
    var carNum = (entry.car_number != null && entry.car_number !== "") ? entry.car_number : (entry.id != null ? entry.id : pos);
    var carKey = "sprint-" + String(carNum);
    var teamColor = entry.color || "#e10600";
    var teamName = entry.team || "";
    var logoUrl = window.Scoreboard.getTeamLogo(teamName, entry.logo_url);
    var displayName = window.Scoreboard.formatF1Name(entry.name) || entry.name || "";

    // 1. Position Box & Arrows
    components.updatePositionBox(rowEl, pos, carNum, carKey, state.hasInitialSprintStandings);

    // 2. Status Tags Stack
    var statusData = components.buildStatusStack({
      isFinished: entry.is_finished,
      hasBlueFlag: entry.has_blue_flag,
      penaltySecs: entry.penalty_seconds,
      isFastest: entry.is_fastest_overall,
      inPit: entry.is_in_pit,
      fastestTitle: "Fastest Lap"
    });
    components.updateStatusStack(rowEl, statusData);

    // 3. Lap Time Flyout Slider
    var sliderData = components.buildLapSlider(carNum);
    components.updateLapSlider(rowEl, sliderData);

    // 4. Team Logo
    components.updateTeamLogo(rowEl, logoUrl, teamName);

    // 5. Driver Name
    var driverNameEl = rowEl.querySelector(".sb-driver-name");
    if (driverNameEl && driverNameEl.getAttribute("data-driver-name") !== displayName) {
      driverNameEl.setAttribute("data-driver-name", displayName);
      driverNameEl.textContent = displayName;
    }

    // 6. Sector Dot
    components.updateSectorDot(rowEl, entry.is_in_pit, entry.current_sector);

    // 7. Gap & Interval Column
    var gapData = computeSprintGapHtml(entry, pos, entries);
    var gapCol = rowEl.querySelector(".sb-gap-col");
    if (gapCol && gapCol.getAttribute("data-col-key") !== gapData.key) {
      gapCol.setAttribute("data-col-key", gapData.key);
      gapCol.innerHTML = gapData.main + gapData.sub;
    }

    // 8. Row team-color gradient
    if (helpers.applyRowGradient) {
      helpers.applyRowGradient(rowEl, teamColor);
    }
  }

  function renderSprintStandings() {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    var motion = getMotion();
    var entries = state.entries || [];

    if (!DOM.list) return;

    if (entries.length === 0) {
      DOM.list.innerHTML = '<div class="sb-empty">WAITING FOR RACE GRID...</div>';
      return;
    }

    if (DOM.list.querySelector('[data-car-key^="endurance-"]') || (DOM.list.children.length === 1 && !DOM.list.children[0].hasAttribute("data-car-key"))) {
      DOM.list.innerHTML = "";
    }

    var prevTops = motion.recordPositions ? motion.recordPositions(DOM.list) : {};
    var currentKeys = {};

    entries.forEach(function (entry, i) {
      var pos = i + 1;
      var carNum = (entry.car_number != null && entry.car_number !== "") ? entry.car_number : (entry.id != null ? entry.id : pos);
      var carKey = "sprint-" + String(carNum);
      currentKeys[carKey] = true;

      var rowEl = DOM.list.querySelector('[data-car-key="' + carKey + '"]');

      if (rowEl) {
        updateSprintRowElement(rowEl, entry, pos, entries);
        if (DOM.list.children[i] !== rowEl) {
          DOM.list.insertBefore(rowEl, DOM.list.children[i] || null);
        }
      } else {
        state.previousPositions[carKey] = pos;
        var tempDiv = document.createElement("div");
        tempDiv.innerHTML = renderSprintCarRow(entry, pos, entries);
        var newRow = tempDiv.firstElementChild;
        DOM.list.insertBefore(newRow, DOM.list.children[i] || null);
      }
    });

    state.hasInitialSprintStandings = true;

    // Gracefully remove obsolete rows
    var existingRows = Array.from(DOM.list.querySelectorAll('[data-car-key^="sprint-"]'));
    existingRows.forEach(function (r) {
      var k = r.getAttribute("data-car-key");
      if (!currentKeys[k]) {
        if (motion.removeRowGracefully) {
          motion.removeRowGracefully(r);
        } else if (r.parentNode) {
          r.parentNode.removeChild(r);
        }
      }
    });

    if (motion.playFlip) {
      motion.playFlip(DOM.list, prevTops);
    }
  }

  window.Scoreboard.renderSprint = {
    computeSprintGapHtml: computeSprintGapHtml,
    renderSprintCarRow: renderSprintCarRow,
    updateSprintRowElement: updateSprintRowElement,
    renderSprintStandings: renderSprintStandings,
  };

})(window);
