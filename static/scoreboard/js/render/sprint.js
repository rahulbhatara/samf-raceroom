/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Sprint & Qualifying Standings Renderer
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  function esc(s) {
    return SB.escapeHtml ? SB.escapeHtml(s) : String(s == null ? "" : s);
  }

  function computeSprintGapHtml(entry, pos, entries) {
    var state = SB.state;
    var formatGapSec = SB.formatGapSec;
    var isLeader = pos === 1;
    var gapMainHtml = "";
    var gapSubHtml = "";

    if (state.mode === "qualifying") {
      var qBest = (entry.best_lap != null && entry.best_lap > 0) ? entry.best_lap : null;
      if (isLeader) {
        gapMainHtml = '<span class="sb-gap leader" style="color: #c084fc;">' + (qBest != null ? SB.formatLapTime(qBest) : "NO TIME") + "</span>";
        gapSubHtml = '<span class="sb-interval">POLE</span>';
      } else {
        var safeEntries = Array.isArray(entries) ? entries : (state.entries || []);
        var poleBest = (safeEntries[0] && safeEntries[0].best_lap > 0) ? safeEntries[0].best_lap : null;
        var prevBest = (safeEntries[pos - 2] && safeEntries[pos - 2].best_lap > 0) ? safeEntries[pos - 2].best_lap : null;

        if (qBest != null && poleBest != null) {
          var deltaLeader = Number(entry.delta != null && entry.delta > 0 ? entry.delta : Math.max(0, qBest - poleBest));
          gapMainHtml = '<span class="sb-gap">+' + deltaLeader.toFixed(3) + "</span>";
        } else if (qBest != null) {
          gapMainHtml = '<span class="sb-gap">' + SB.formatLapTime(qBest) + "</span>";
        } else {
          gapMainHtml = '<span class="sb-gap">NO TIME</span>';
        }

        if (qBest != null && prevBest != null) {
          var deltaPrev = Number(entry.interval != null && entry.interval > 0 ? entry.interval : Math.max(0, qBest - prevBest));
          gapSubHtml = '<span class="sb-interval">INT +' + deltaPrev.toFixed(3) + "</span>";
        } else {
          gapSubHtml = '<span class="sb-interval">—</span>';
        }
      }
    } else if (state.timeMode === "bestlap") {
      var best = (entry.best_lap != null && entry.best_lap > 0) ? entry.best_lap : null;
      var bestCls = entry.is_fastest_overall ? ' style="color: #c084fc;"' : "";
      gapMainHtml = '<span class="sb-gap"' + bestCls + ">" + (best != null ? SB.formatLapTime(best) : "—") + "</span>";
      gapSubHtml = '<span class="sb-interval">BEST LAP</span>';
    } else if (isLeader) {
      var isRaceFinished = state.activeFlagState === "checkered" || Boolean(entry.is_finished);
      var leaderLap = state.totalLaps > 0 ? Math.min(entry.current_lap || 0, state.totalLaps) : (entry.current_lap || 0);
      gapMainHtml = '<span class="sb-gap leader" style="color: ' + (isRaceFinished ? "#fbbf24" : "#38bdf8") + ';">' + (isRaceFinished ? "WINNER" : "LEADER") + "</span>";
      gapSubHtml = '<span class="sb-interval">' + (isRaceFinished ? "FIN" : (leaderLap > 0 ? ("L " + esc(leaderLap)) : "GRID")) + "</span>";
    } else if (entry.is_in_pit && !entry.is_finished) {
      gapMainHtml = '<span class="sb-gap">PIT</span>';
      gapSubHtml = '<span class="sb-interval">IN PIT</span>';
    } else if (entry.laps_behind_leader && entry.laps_behind_leader >= 1) {
      gapMainHtml = '<span class="sb-gap lapped">+' + entry.laps_behind_leader + " LAP" + (entry.laps_behind_leader > 1 ? "S" : "") + "</span>";
      var intText = (entry.laps_behind_prev && entry.laps_behind_prev >= 1)
        ? "INT +" + entry.laps_behind_prev + " LAP" + (entry.laps_behind_prev > 1 ? "S" : "")
        : (entry.interval != null ? "INT " + formatGapSec(Number(entry.interval)) : "—");
      gapSubHtml = '<span class="sb-interval">' + esc(intText) + "</span>";
    } else {
      var gSec = (entry.delta != null && !isNaN(entry.delta)) ? Number(entry.delta) : 0;
      var iSec = (entry.interval != null && !isNaN(entry.interval)) ? Number(entry.interval) : 0;
      if (state.timeMode === "leader") {
        gapMainHtml = '<span class="sb-gap">' + formatGapSec(gSec) + "</span>";
        gapSubHtml = '<span class="sb-interval">GAP TO P1</span>';
      } else {
        gapMainHtml = '<span class="sb-gap">' + formatGapSec(iSec) + "</span>";
        gapSubHtml = '<span class="sb-interval">TO P1 ' + formatGapSec(gSec) + "</span>";
      }
    }

    return { main: gapMainHtml, sub: gapSubHtml, key: "gap:" + gapMainHtml + gapSubHtml };
  }

  function resolveSprintIdentity(entry, pos) {
    var carNum = (entry.car_number != null && entry.car_number !== "") ? entry.car_number : (entry.id != null ? entry.id : pos);
    return {
      carNum: carNum,
      carKey: "sprint-" + String(carNum),
      teamColor: entry.color || "#e10600",
      teamName: entry.team || "",
      logoUrl: SB.getTeamLogo(entry.team || "", entry.logo_url),
      displayName: SB.formatF1Name(entry.name) || entry.name || "",
    };
  }

  function renderSprintCarRow(entry, pos, entries) {
    var C = SB.renderComponents;
    pos = (pos != null && pos > 0) ? pos : 1;
    entries = Array.isArray(entries) ? entries : (SB.state.entries || []);
    var id = resolveSprintIdentity(entry, pos);

    var statusData = C.buildStatusStack({
      isFinished: entry.is_finished,
      hasBlueFlag: entry.has_blue_flag,
      penaltySecs: entry.penalty_seconds,
      isFastest: entry.is_fastest_overall,
      inPit: entry.is_in_pit,
      fastestTitle: "Fastest Lap",
    });
    var leftDockHtml = C.renderLeftDockHtml(statusData, C.buildLapSlider(id.carNum));
    var posBoxHtml = C.renderPositionBoxHtml(C.buildPositionBox(pos, id.carNum, id.carKey));
    var sectorDotData = C.buildSectorDot(entry.is_in_pit, entry.current_sector);
    var gapData = computeSprintGapHtml(entry, pos, entries);
    var rowBg = SB.rowGradientValue ? SB.rowGradientValue(id.teamColor) : "";

    return '<div class="sb-row" data-car-key="' + esc(id.carKey) + '" data-team-color="' + esc(id.teamColor) + '" style="background: ' + esc(rowBg) + ';">' +
      leftDockHtml +
      posBoxHtml +
      '<div class="sb-driver-col">' +
        '<div class="sb-logo-box">' +
          '<img class="sb-team-logo" src="' + esc(id.logoUrl) + '" data-src="' + esc(id.logoUrl) + '" data-team="' + esc(id.teamName) + '" alt="" onerror="window.Scoreboard.handleLogoError(this)">' +
        "</div>" +
        '<span class="sb-driver-name" data-driver-name="' + esc(id.displayName) + '">' + esc(id.displayName) + "</span>" +
        sectorDotData.html +
      "</div>" +
      '<div class="sb-gap-col" data-col-key="' + esc(gapData.key) + '">' + gapData.main + gapData.sub + "</div>" +
    "</div>";
  }

  function updateSprintRowElement(rowEl, entry, pos, entries) {
    var C = SB.renderComponents;
    var id = resolveSprintIdentity(entry, pos);

    C.updatePositionBox(rowEl, pos, id.carNum, id.carKey, SB.state.hasInitialSprintStandings);
    C.updateStatusStack(rowEl, C.buildStatusStack({
      isFinished: entry.is_finished,
      hasBlueFlag: entry.has_blue_flag,
      penaltySecs: entry.penalty_seconds,
      isFastest: entry.is_fastest_overall,
      inPit: entry.is_in_pit,
      fastestTitle: "Fastest Lap",
    }));
    C.updateLapSlider(rowEl, C.buildLapSlider(id.carNum));
    C.updateTeamLogo(rowEl, id.logoUrl, id.teamName);

    var nameEl = rowEl.querySelector(".sb-driver-name");
    if (nameEl && nameEl.getAttribute("data-driver-name") !== id.displayName) {
      nameEl.setAttribute("data-driver-name", id.displayName);
      nameEl.textContent = id.displayName;
    }

    C.updateSectorDot(rowEl, entry.is_in_pit, entry.current_sector);

    var gapData = computeSprintGapHtml(entry, pos, entries);
    var gapCol = rowEl.querySelector(".sb-gap-col");
    if (gapCol && gapCol.getAttribute("data-col-key") !== gapData.key) {
      gapCol.setAttribute("data-col-key", gapData.key);
      gapCol.innerHTML = gapData.main + gapData.sub;
    }

    if (SB.renderHelpers && SB.renderHelpers.applyRowGradient) {
      SB.renderHelpers.applyRowGradient(rowEl, id.teamColor);
    }
  }

  function renderSprintStandings() {
    var state = SB.state;
    var DOM = SB.DOM;
    var C = SB.renderComponents;
    var motion = SB.renderMotion;
    var entries = state.entries || [];
    if (!DOM.list) return;

    if (entries.length === 0) {
      DOM.list.innerHTML = '<div class="sb-empty">WAITING FOR RACE GRID...</div>';
      return;
    }

    if (DOM.list.querySelector('[data-car-key^="endurance-"]') ||
        (DOM.list.children.length === 1 && !DOM.list.children[0].hasAttribute("data-car-key"))) {
      DOM.list.innerHTML = "";
    }

    var prevTops = motion.recordPositions(DOM.list);
    var existingByKey = C.indexChildrenByAttr(DOM.list, "data-car-key");
    var currentKeys = Object.create(null);

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var pos = i + 1;
      var carNum = (entry.car_number != null && entry.car_number !== "") ? entry.car_number : (entry.id != null ? entry.id : pos);
      var carKey = "sprint-" + String(carNum);
      currentKeys[carKey] = true;

      var rowEl = existingByKey[carKey];
      if (rowEl) {
        updateSprintRowElement(rowEl, entry, pos, entries);
        if (DOM.list.children[i] !== rowEl) DOM.list.insertBefore(rowEl, DOM.list.children[i] || null);
      } else {
        state.previousPositions[carKey] = pos;
        var temp = document.createElement("div");
        temp.innerHTML = renderSprintCarRow(entry, pos, entries);
        DOM.list.insertBefore(temp.firstElementChild, DOM.list.children[i] || null);
      }
    }

    state.hasInitialSprintStandings = true;

    for (var key in existingByKey) {
      if (key.indexOf("sprint-") === 0 && !currentKeys[key]) {
        motion.removeRowGracefully(existingByKey[key]);
      }
    }

    motion.playFlip(DOM.list, prevTops);
  }

  SB.renderSprint = {
    computeSprintGapHtml: computeSprintGapHtml,
    renderSprintCarRow: renderSprintCarRow,
    updateSprintRowElement: updateSprintRowElement,
    renderSprintStandings: renderSprintStandings,
  };
})(window);
