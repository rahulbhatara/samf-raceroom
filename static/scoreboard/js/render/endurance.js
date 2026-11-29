/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Endurance Standings Renderer (FIA WEC)
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});
  var prevEnduranceDisplayMode = null;

  function esc(s) {
    return SB.escapeHtml ? SB.escapeHtml(s) : String(s == null ? "" : s);
  }

  function isClassFastest(endData, car) {
    if (!endData || !endData.class_fastest_laps || !car.car_class || car.best_lap == null) return false;
    var clsBest = endData.class_fastest_laps[car.car_class];
    return clsBest != null && Math.abs(car.best_lap - clsBest) < 0.001;
  }

  function computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars) {
    var state = SB.state;
    var carNum = car.car_number || 0;
    var swapAlert = state.driverSwapAlerts && state.driverSwapAlerts[carNum];

    if (swapAlert && swapAlert.expiresAt > Date.now()) {
      var swapHtml = '<div class="sb-gap-swap-widget">' +
        '<div class="sb-gap-swap-row sb-swap-row-out"><span class="sb-gap-swap-badge badge-out">OUT</span><span class="sb-gap-swap-name">' + esc(SB.formatF1Name(swapAlert.prevDriver)) + "</span></div>" +
        '<div class="sb-gap-swap-row sb-swap-row-in"><span class="sb-gap-swap-badge badge-in">IN</span><span class="sb-gap-swap-name name-in">' + esc(SB.formatF1Name(swapAlert.newDriver)) + "</span></div>" +
      "</div>";
      return { main: swapHtml, sub: "", key: "swap:" + swapAlert.prevDriver + ":" + swapAlert.newDriver };
    }

    var gapMainHtml = "";
    var gapSubHtml = "";

    if (carIdx === 0) {
      var isRaceFinished = state.activeFlagState === "checkered" || Boolean(car.is_finished);
      gapMainHtml = '<span class="sb-gap leader" style="color: ' + (isRaceFinished ? "#fbbf24" : "#38bdf8") + ';">' + (isRaceFinished ? "WINNER" : "LEADER") + "</span>";
      gapSubHtml = '<span class="sb-interval">' + (isRaceFinished ? "FIN" : ("L " + esc(car.total_laps || 0))) + "</span>";
    } else {
      var leaderCar = relevantCars[0];
      var prevCar = carIdx > 0 ? relevantCars[carIdx - 1] : null;
      var gVal = isGrouped
        ? (car.gap_to_class_leader != null ? car.gap_to_class_leader : (car.gap_to_overall_leader || 0))
        : (car.gap_to_overall_leader != null ? car.gap_to_overall_leader : (car.gap_to_leader || 0));
      var lapsDownLeader = (leaderCar && gVal >= 60.0) ? Math.max(0, (leaderCar.total_laps || 0) - (car.total_laps || 0)) : 0;

      var iVal = isGrouped
        ? (car.interval_in_class != null ? car.interval_in_class : (car.interval_overall || 0))
        : (car.interval_overall != null ? car.interval_overall : (car.interval || 0));
      var lapsDownPrev = (prevCar && iVal >= 60.0) ? Math.max(0, (prevCar.total_laps || 0) - (car.total_laps || 0)) : 0;

      var gapText = (car.in_pit && !car.is_finished)
        ? "PIT"
        : lapsDownLeader >= 1
          ? ("+" + lapsDownLeader + " LAP" + (lapsDownLeader > 1 ? "S" : ""))
          : SB.formatGapSec(gVal);
      gapMainHtml = '<span class="sb-gap ' + (lapsDownLeader >= 1 ? "lapped" : "") + '">' + esc(gapText) + "</span>";

      var intText = lapsDownPrev >= 1
        ? ("INT +" + lapsDownPrev + " LAP" + (lapsDownPrev > 1 ? "S" : ""))
        : ("INT " + SB.formatGapSec(iVal));
      gapSubHtml = '<span class="sb-interval">' + esc(intText) + "</span>";
    }

    return { main: gapMainHtml, sub: gapSubHtml, key: "gap:" + gapMainHtml + gapSubHtml };
  }

  function renderEnduranceCarRow(car, isGrouped, pos, carIdx, relevantCars, extraClass, rowIdx) {
    var C = SB.renderComponents;
    var endData = SB.state.enduranceData;
    // Backward-compatible legacy 5-arg call: (car, isGrouped, pos, extraClass, rowIdx)
    if (typeof carIdx === "string" || (relevantCars != null && !Array.isArray(relevantCars))) {
      rowIdx = relevantCars;
      extraClass = carIdx;
      carIdx = 0;
      relevantCars = [];
    }

    var carNum = car.car_number || 0;
    var carKey = "endurance-" + carNum;
    var posKey = (isGrouped ? "endurance-class-" : "endurance-overall-") + carNum;
    var badge = SB.getClassBadge(car.car_class);
    var teamColor = car.color || badge.color || "#e10600";
    var logoUrl = SB.getTeamLogo(car.team_name, car.logo_url);
    var displayName = SB.formatF1Name(car.active_driver || ("CAR " + carNum));

    var statusData = C.buildStatusStack({
      isFinished: car.is_finished,
      hasBlueFlag: car.has_blue_flag,
      penaltySecs: car.penalty_seconds,
      isFastest: isClassFastest(endData, car),
      inPit: car.in_pit,
      fastestTitle: "Fastest Lap in Class",
    });
    var leftDockHtml = C.renderLeftDockHtml(statusData, C.buildLapSlider(carNum));
    var posBoxHtml = C.renderPositionBoxHtml(C.buildPositionBox(pos, carNum, posKey));
    var sectorDot = C.buildSectorDot(car.in_pit, car.current_sector);
    var gapData = computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars);
    var extraStyle = rowIdx != null ? "; --row-idx: " + rowIdx : "";
    var rowBg = SB.rowGradientValue ? SB.rowGradientValue(teamColor) : "";

    return '<div class="sb-row sb-row-endurance' + (extraClass || "") + '" data-car-key="' + esc(carKey) + '" data-team-color="' + esc(teamColor) + '" style="background: ' + esc(rowBg) + extraStyle + ';">' +
      leftDockHtml +
      posBoxHtml +
      '<div class="sb-driver-col">' +
        '<div class="sb-logo-box">' +
          '<img class="sb-team-logo" src="' + esc(logoUrl) + '" data-src="' + esc(logoUrl) + '" data-team="' + esc(car.team_name || "") + '" alt="" onerror="window.Scoreboard.handleLogoError(this)">' +
        "</div>" +
        '<span class="sb-driver-name" data-driver-name="' + esc(displayName) + '">' + esc(displayName) + "</span>" +
        sectorDot.html +
      "</div>" +
      '<div class="sb-gap-col" data-col-key="' + esc(gapData.key) + '">' + gapData.main + gapData.sub + "</div>" +
    "</div>";
  }

  function updateEnduranceRowElement(rowEl, car, isGrouped, pos, carIdx, relevantCars) {
    var C = SB.renderComponents;
    var endData = SB.state.enduranceData;
    var carNum = car.car_number || 0;
    var posKey = (isGrouped ? "endurance-class-" : "endurance-overall-") + carNum;
    var badge = SB.getClassBadge(car.car_class);
    var teamColor = car.color || badge.color || "#e10600";
    var logoUrl = SB.getTeamLogo(car.team_name, car.logo_url);
    var displayName = SB.formatF1Name(car.active_driver || ("CAR " + carNum));

    C.updatePositionBox(rowEl, pos, carNum, posKey, true);
    C.updateStatusStack(rowEl, C.buildStatusStack({
      isFinished: car.is_finished,
      hasBlueFlag: car.has_blue_flag,
      penaltySecs: car.penalty_seconds,
      isFastest: isClassFastest(endData, car),
      inPit: car.in_pit,
      fastestTitle: "Fastest Lap in Class",
    }));
    C.updateLapSlider(rowEl, C.buildLapSlider(carNum));
    C.updateTeamLogo(rowEl, logoUrl, car.team_name || "");

    // Driver Name with tracked swap animation timers
    var nameEl = rowEl.querySelector(".sb-driver-name");
    if (nameEl && nameEl.getAttribute("data-driver-name") !== displayName) {
      var prevStored = nameEl.getAttribute("data-driver-name");
      nameEl.setAttribute("data-driver-name", displayName);
      if (nameEl._swapT1) { clearTimeout(nameEl._swapT1); nameEl._swapT1 = null; }
      if (nameEl._swapT2) { clearTimeout(nameEl._swapT2); nameEl._swapT2 = null; }
      if (prevStored) {
        nameEl.classList.remove("driver-swapped");
        nameEl.classList.add("driver-swapping");
        nameEl._swapT1 = setTimeout(function () {
          nameEl._swapT1 = null;
          nameEl.textContent = displayName;
          nameEl.classList.remove("driver-swapping");
          nameEl.classList.add("driver-swapped");
          nameEl._swapT2 = setTimeout(function () {
            nameEl._swapT2 = null;
            nameEl.classList.remove("driver-swapped");
          }, 4700);
        }, 220);
      } else {
        nameEl.textContent = displayName;
      }
    }

    C.updateSectorDot(rowEl, car.in_pit, car.current_sector);

    var gapData = computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars);
    var gapCol = rowEl.querySelector(".sb-gap-col");
    if (gapCol && gapCol.getAttribute("data-col-key") !== gapData.key) {
      gapCol.setAttribute("data-col-key", gapData.key);
      gapCol.innerHTML = gapData.main + gapData.sub;
    }

    if (SB.renderHelpers && SB.renderHelpers.applyRowGradient) {
      SB.renderHelpers.applyRowGradient(rowEl, teamColor);
    }
  }

  function sortCarsBy(cars, posField) {
    return cars.slice().sort(function (a, b) {
      var pA = SB.safePos(a[posField]);
      var pB = SB.safePos(b[posField]);
      if (pA !== pB) return pA - pB;
      var gA = SB.safePos(a.grid_position);
      var gB = SB.safePos(b.grid_position);
      if (gA !== gB) return gA - gB;
      return (a.car_number || 0) - (b.car_number || 0);
    });
  }

  function renderEnduranceStandings() {
    var state = SB.state;
    var DOM = SB.DOM;
    var C = SB.renderComponents;
    var motion = SB.renderMotion;
    var endData = state.enduranceData;
    var cars = (endData && Array.isArray(endData.cars)) ? endData.cars : [];
    if (!DOM.list) return;

    if (cars.length === 0) {
      DOM.list.innerHTML = '<div class="sb-empty">WAITING FOR ENDURANCE ROSTER...</div>';
      return;
    }

    var isModeSwitch = false;
    if (prevEnduranceDisplayMode !== state.enduranceDisplayMode ||
        DOM.list.querySelector('[data-car-key^="sprint-"]') ||
        (DOM.list.children.length > 0 && !DOM.list.querySelector('[data-car-key^="endurance-"]'))) {
      prevEnduranceDisplayMode = state.enduranceDisplayMode;
      DOM.list.innerHTML = "";
      isModeSwitch = true;
      state.posArrows = {};
    }

    // ── Mode A: Class Grouped ──
    if (state.enduranceDisplayMode === "class_grouped") {
      var classes = (endData.classes && endData.classes.length > 0) ? endData.classes : ["HYPERCAR", "LMP2", "LMGT3"];
      var classGroups = [];
      for (var ci = 0; ci < classes.length; ci++) {
        var clsUpper = String(classes[ci]).toUpperCase();
        var classCars = sortCarsBy(cars.filter(function (c) {
          return String(c.car_class || "").toUpperCase() === clsUpper;
        }), "class_position");
        if (classCars.length > 0) classGroups.push({ cls: clsUpper, cars: classCars });
      }

      if (isModeSwitch || !DOM.list.querySelector(".sb-class-header")) {
        var html = "";
        var enterIdx = 0;
        for (var gi = 0; gi < classGroups.length; gi++) {
          var grp = classGroups[gi];
          var badge = SB.getClassBadge(grp.cls);
          var hdrCls = isModeSwitch ? " mode-enter" : "";
          var hdrStyle = (isModeSwitch ? "--row-idx: " + (enterIdx++) + "; " : "") + "background-color: " + esc(badge.color) + ";";
          html += '<div class="sb-class-header' + hdrCls + '" data-class="' + esc(grp.cls) + '" style="' + hdrStyle + '"><span class="sb-class-title">' + esc(grp.cls) + "</span></div>";
          for (var ri = 0; ri < grp.cars.length; ri++) {
            var c = grp.cars[ri];
            var pos = (c.class_position != null && c.class_position > 0) ? c.class_position : (ri + 1);
            state.previousPositions["endurance-class-" + (c.car_number || 0)] = pos;
            html += renderEnduranceCarRow(c, true, pos, ri, grp.cars, isModeSwitch ? " mode-enter" : "", isModeSwitch ? enterIdx++ : null);
          }
        }
        DOM.list.innerHTML = html;
        return;
      }

      var prevTops = motion.recordPositions(DOM.list);
      var existingRows = C.indexChildrenByAttr(DOM.list, "data-car-key");
      var existingHeaders = C.indexChildrenByAttr(DOM.list, "data-class");
      var expectedOrder = [];
      var currentKeys = Object.create(null);
      var currentClasses = Object.create(null);

      for (var g2 = 0; g2 < classGroups.length; g2++) {
        var gItem = classGroups[g2];
        currentClasses[gItem.cls] = true;
        var headerEl = existingHeaders[gItem.cls];
        if (!headerEl) {
          var b2 = SB.getClassBadge(gItem.cls);
          var tDiv = document.createElement("div");
          tDiv.innerHTML = '<div class="sb-class-header" data-class="' + esc(gItem.cls) + '" style="background-color: ' + esc(b2.color) + ';"><span class="sb-class-title">' + esc(gItem.cls) + "</span></div>";
          headerEl = tDiv.firstElementChild;
        }
        expectedOrder.push(headerEl);

        for (var r2 = 0; r2 < gItem.cars.length; r2++) {
          var car = gItem.cars[r2];
          var cPos = (car.class_position != null && car.class_position > 0) ? car.class_position : (r2 + 1);
          var cKey = "endurance-" + (car.car_number || 0);
          currentKeys[cKey] = true;

          var rowEl = existingRows[cKey];
          if (rowEl) {
            updateEnduranceRowElement(rowEl, car, true, cPos, r2, gItem.cars);
          } else {
            state.previousPositions["endurance-class-" + (car.car_number || 0)] = cPos;
            var tmp = document.createElement("div");
            tmp.innerHTML = renderEnduranceCarRow(car, true, cPos, r2, gItem.cars);
            rowEl = tmp.firstElementChild;
          }
          expectedOrder.push(rowEl);
        }
      }

      for (var oi = 0; oi < expectedOrder.length; oi++) {
        if (DOM.list.children[oi] !== expectedOrder[oi]) {
          DOM.list.insertBefore(expectedOrder[oi], DOM.list.children[oi] || null);
        }
      }

      // Remove orphan class headers and departed cars
      for (var clsKey in existingHeaders) {
        if (!currentClasses[clsKey] && existingHeaders[clsKey].parentNode) {
          existingHeaders[clsKey].parentNode.removeChild(existingHeaders[clsKey]);
        }
      }
      for (var rk in existingRows) {
        if (rk.indexOf("endurance-") === 0 && !currentKeys[rk]) {
          motion.removeRowGracefully(existingRows[rk]);
        }
      }

      motion.playFlip(DOM.list, prevTops);
      return;
    }

    // ── Mode B: Overall Standings ──
    var leftovers = DOM.list.querySelectorAll('.sb-class-header, .sb-empty, [data-car-key^="sprint-"]');
    for (var li = 0; li < leftovers.length; li++) {
      if (leftovers[li].parentNode) leftovers[li].parentNode.removeChild(leftovers[li]);
    }

    var sortedCars = sortCarsBy(cars, "overall_position");
    var prevTopsOverall = motion.recordPositions(DOM.list);
    var existingOverall = C.indexChildrenByAttr(DOM.list, "data-car-key");
    var currentKeysOverall = Object.create(null);

    for (var i = 0; i < sortedCars.length; i++) {
      var oCar = sortedCars[i];
      var oPos = (oCar.overall_position != null && oCar.overall_position > 0) ? oCar.overall_position : (i + 1);
      var oKey = "endurance-" + (oCar.car_number || 0);
      currentKeysOverall[oKey] = true;

      var oRow = existingOverall[oKey];
      if (oRow) {
        updateEnduranceRowElement(oRow, oCar, false, oPos, i, sortedCars);
        if (DOM.list.children[i] !== oRow) DOM.list.insertBefore(oRow, DOM.list.children[i] || null);
      } else {
        state.previousPositions["endurance-overall-" + (oCar.car_number || 0)] = oPos;
        var tempDiv = document.createElement("div");
        tempDiv.innerHTML = renderEnduranceCarRow(oCar, false, oPos, i, sortedCars, isModeSwitch ? " mode-enter" : "", isModeSwitch ? i : null);
        DOM.list.insertBefore(tempDiv.firstElementChild, DOM.list.children[i] || null);
      }
    }

    for (var ok in existingOverall) {
      if (ok.indexOf("endurance-") === 0 && !currentKeysOverall[ok]) {
        motion.removeRowGracefully(existingOverall[ok]);
      }
    }

    motion.playFlip(DOM.list, prevTopsOverall);
  }

  SB.renderEndurance = {
    computeEnduranceGapData: computeEnduranceGapData,
    renderEnduranceCarRow: renderEnduranceCarRow,
    updateEnduranceRowElement: updateEnduranceRowElement,
    renderEnduranceStandings: renderEnduranceStandings,
  };
})(window);
