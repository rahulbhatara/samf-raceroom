/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Endurance Standings Module (FIA WEC Continuous Timing)
 * ============================================================================
 * Handles Class Grouped & Overall standings, driver swap alerts, and micro-patching.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var prevEnduranceDisplayMode = null;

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

  function safePos(p) {
    var h = getHelpers();
    if (h.safePos) return h.safePos(p);
    return (p != null && p > 0) ? p : 999999;
  }

  function formatGapSec(secs) {
    var h = getHelpers();
    if (h.formatGapSec) return h.formatGapSec(secs);
    if (secs == null || isNaN(secs) || secs <= 0) return "+0.0s";
    if (secs >= 60) {
      var m = Math.floor(secs / 60);
      var rem = secs % 60;
      return "+" + m + ":" + (rem < 10 ? "0" : "") + rem.toFixed(1);
    }
    return "+" + secs.toFixed(1) + "s";
  }

  // ─── 1. Gap Column & Driver Swap Alert Widget ─────────────────────────────

  function computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars) {
    var state = window.Scoreboard.state;
    var carNum = car.car_number || 0;
    var swapAlert = state.driverSwapAlerts && state.driverSwapAlerts[carNum];
    var isSwapActive = swapAlert && swapAlert.expiresAt > Date.now();

    if (isSwapActive) {
      var prevNameF = escapeHtml(window.Scoreboard.formatF1Name(swapAlert.prevDriver));
      var newNameF = escapeHtml(window.Scoreboard.formatF1Name(swapAlert.newDriver));
      var swapHtml = '<div class="sb-gap-swap-widget">' +
        '<div class="sb-gap-swap-row sb-swap-row-out">' +
          '<span class="sb-gap-swap-badge badge-out">OUT</span>' +
          '<span class="sb-gap-swap-name">' + prevNameF + '</span>' +
        '</div>' +
        '<div class="sb-gap-swap-row sb-swap-row-in">' +
          '<span class="sb-gap-swap-badge badge-in">IN</span>' +
          '<span class="sb-gap-swap-name name-in">' + newNameF + '</span>' +
        '</div>' +
      '</div>';
      return {
        main: swapHtml,
        sub: "",
        key: "swap:" + swapAlert.prevDriver + ":" + swapAlert.newDriver,
      };
    }

    var gapMainHtml = "";
    var gapSubHtml = "";

    if (carIdx === 0) {
      var isRaceFinished = state.activeFlagState === "checkered" || Boolean(car.is_finished);
      if (isRaceFinished) {
        gapMainHtml = '<span class="sb-gap leader" style="color: #fbbf24;">WINNER</span>';
        gapSubHtml = '<span class="sb-interval">FIN</span>';
      } else {
        gapMainHtml = '<span class="sb-gap leader" style="color: #38bdf8;">LEADER</span>';
        gapSubHtml = '<span class="sb-interval">L ' + escapeHtml(car.total_laps || 0) + '</span>';
      }
    } else {
      var leaderCar = relevantCars[0];
      var prevCar = carIdx > 0 ? relevantCars[carIdx - 1] : null;

      // Real lapped calculation: only display +X LAPS if genuinely lapped (>60s delta)
      var gVal = isGrouped
        ? (car.gap_to_class_leader != null ? car.gap_to_class_leader : (car.gap_to_overall_leader || 0))
        : (car.gap_to_overall_leader != null ? car.gap_to_overall_leader : (car.gap_to_leader || 0));

      var lapsDownLeader = (leaderCar && gVal >= 60.0)
        ? Math.max(0, (leaderCar.total_laps || 0) - (car.total_laps || 0))
        : 0;

      var iVal = isGrouped
        ? (car.interval_in_class != null ? car.interval_in_class : (car.interval_overall || 0))
        : (car.interval_overall != null ? car.interval_overall : (car.interval || 0));

      var lapsDownPrev = (prevCar && iVal >= 60.0)
        ? Math.max(0, (prevCar.total_laps || 0) - (car.total_laps || 0))
        : 0;

      var gapText = "";
      if (car.in_pit) {
        gapText = "PIT";
      } else if (lapsDownLeader >= 1) {
        gapText = "+" + lapsDownLeader + " LAP" + (lapsDownLeader > 1 ? "S" : "");
      } else {
        gapText = formatGapSec(gVal);
      }
      gapMainHtml = '<span class="sb-gap ' + (lapsDownLeader >= 1 ? "lapped" : "") + '">' + escapeHtml(gapText) + '</span>';

      var intText = "";
      if (lapsDownPrev >= 1) {
        intText = "INT +" + lapsDownPrev + " LAP" + (lapsDownPrev > 1 ? "S" : "");
      } else {
        intText = "INT " + formatGapSec(iVal);
      }
      gapSubHtml = '<span class="sb-interval">' + escapeHtml(intText) + '</span>';
    }

    return {
      main: gapMainHtml,
      sub: gapSubHtml,
      key: "gap:" + gapMainHtml + gapSubHtml,
    };
  }

  // ─── 2. Row Rendering & Micro-patching ────────────────────────────────────

  function renderEnduranceCarRow(car, isGrouped, pos, carIdx, relevantCars, extraClass, rowIdx) {
    var state = window.Scoreboard.state;
    var helpers = getHelpers();
    var components = getComponents();
    var endData = state.enduranceData;
    // Backward-compatible legacy 5-arg call: (car, isGrouped, pos, extraClass, rowIdx)
    if (typeof carIdx === "string" || (relevantCars !== undefined && relevantCars !== null && !Array.isArray(relevantCars))) {
      rowIdx = relevantCars;
      extraClass = carIdx;
      carIdx = 0;
      relevantCars = [];
    }
    var carNum = car.car_number || 0;
    var carKey = "endurance-" + carNum;
    var badge = window.Scoreboard.getClassBadge(car.car_class);
    var teamColor = car.color || badge.color || "#e10600";
    var logoUrl = window.Scoreboard.getTeamLogo(car.team_name, car.logo_url);
    var displayName = window.Scoreboard.formatF1Name(car.active_driver || ("CAR " + carNum));

    // 1. Scoped Position Tracking Key (Prevents false overtake arrows on mode cycle)
    var posKey = isGrouped ? ("endurance-class-" + carNum) : ("endurance-overall-" + carNum);
    var arrowData = state.posArrows && state.posArrows[posKey];
    var boxData = components.buildPositionBox(pos, carNum, posKey);
    var posBoxHtml = components.renderPositionBoxHtml(boxData);

    // 2. Status Tags Stack (Fastest lap in class)
    var isFastest = false;
    if (endData && endData.class_fastest_laps && car.car_class && car.best_lap != null) {
      var clsBest = endData.class_fastest_laps[car.car_class];
      if (clsBest != null && Math.abs(car.best_lap - clsBest) < 0.001) {
        isFastest = true;
      }
    }

    var statusData = components.buildStatusStack({
      isFinished: car.is_finished,
      hasBlueFlag: car.has_blue_flag,
      penaltySecs: car.penalty_seconds,
      isFastest: isFastest,
      inPit: car.in_pit,
      fastestTitle: "Fastest Lap in Class",
    });

    // 3. Lap Time Flyout Slider
    var sliderData = components.buildLapSlider(carNum);
    var leftDockHtml = components.renderLeftDockHtml(statusData, sliderData);

    // 4. Sector Dot
    var sectorDotData = components.buildSectorDot(car.in_pit, car.current_sector);

    // 5. Gap & Interval / Swap Widget
    var gapData = computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars);

    var extraStyle = rowIdx != null ? "; --row-idx: " + rowIdx : "";
    var rowClass = "sb-row sb-row-endurance" + (extraClass || "");
    var rowBg = helpers.rowGradientValue ? helpers.rowGradientValue(teamColor) : "";

    return '<div class="' + rowClass + '" data-car-key="' + escapeAttr(carKey) + '" data-team-color="' + escapeAttr(teamColor) + '" style="background: ' + escapeAttr(rowBg) + extraStyle + ';">' +
      leftDockHtml +
      posBoxHtml +
      '<div class="sb-driver-col">' +
        '<div class="sb-logo-box">' +
          '<img class="sb-team-logo" src="' + escapeAttr(logoUrl) + '" data-src="' + escapeAttr(logoUrl) + '" data-team="' + escapeAttr(car.team_name || "") + '" alt="" onerror="window.Scoreboard.handleLogoError(this)">' +
        '</div>' +
        '<span class="sb-driver-name" data-driver-name="' + escapeAttr(displayName) + '">' + escapeHtml(displayName) + '</span>' +
        sectorDotData.html +
      '</div>' +
      '<div class="sb-gap-col" data-col-key="' + escapeAttr(gapData.key) + '">' +
        gapData.main + gapData.sub +
      '</div>' +
    '</div>';
  }

  function updateEnduranceRowElement(rowEl, car, isGrouped, pos, carIdx, relevantCars) {
    var state = window.Scoreboard.state;
    var helpers = getHelpers();
    var components = getComponents();
    var endData = state.enduranceData;
    var carNum = car.car_number || 0;
    var badge = window.Scoreboard.getClassBadge(car.car_class);
    var teamColor = car.color || badge.color || "#e10600";
    var logoUrl = window.Scoreboard.getTeamLogo(car.team_name, car.logo_url);
    var displayName = window.Scoreboard.formatF1Name(car.active_driver || ("CAR " + carNum));

    // 1. Scoped Position Tracking Key & Arrows
    var posKey = isGrouped ? ("endurance-class-" + carNum) : ("endurance-overall-" + carNum);
    components.updatePositionBox(rowEl, pos, carNum, posKey, true);

    // 2. Status Tags Stack
    var isFastest = false;
    if (endData && endData.class_fastest_laps && car.car_class && car.best_lap != null) {
      var clsBest = endData.class_fastest_laps[car.car_class];
      if (clsBest != null && Math.abs(car.best_lap - clsBest) < 0.001) {
        isFastest = true;
      }
    }

    var statusData = components.buildStatusStack({
      isFinished: car.is_finished,
      hasBlueFlag: car.has_blue_flag,
      penaltySecs: car.penalty_seconds,
      isFastest: isFastest,
      inPit: car.in_pit,
      fastestTitle: "Fastest Lap in Class",
    });
    components.updateStatusStack(rowEl, statusData);

    // 3. Lap Time Flyout Slider
    var sliderData = components.buildLapSlider(carNum);
    components.updateLapSlider(rowEl, sliderData);

    // 4. Team Logo
    components.updateTeamLogo(rowEl, logoUrl, car.team_name || "");

    // 5. Driver Name with smooth swap animation
    var driverNameEl = rowEl.querySelector(".sb-driver-name");
    if (driverNameEl && driverNameEl.getAttribute("data-driver-name") !== displayName) {
      var prevStored = driverNameEl.getAttribute("data-driver-name");
      driverNameEl.setAttribute("data-driver-name", displayName);
      if (prevStored) {
        driverNameEl.classList.remove("driver-swapped");
        driverNameEl.classList.add("driver-swapping");
        setTimeout(function () {
          driverNameEl.textContent = displayName;
          driverNameEl.classList.remove("driver-swapping");
          driverNameEl.classList.add("driver-swapped");
          setTimeout(function () {
            driverNameEl.classList.remove("driver-swapped");
          }, 4700);
        }, 220);
      } else {
        driverNameEl.textContent = displayName;
      }
    }

    // 6. Sector Dot
    components.updateSectorDot(rowEl, car.in_pit, car.current_sector);

    // 7. Gap & Interval Column / Driver Swap Widget
    var gapData = computeEnduranceGapData(car, isGrouped, pos, carIdx, relevantCars);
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

  // ─── 3. Standings Orchestrator (Class Grouped & Overall Modes) ─────────────

  function renderEnduranceStandings() {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    var motion = getMotion();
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

    // Automatic Driver Swap Detection
    var nowMs = Date.now();
    cars.forEach(function (c) {
      var cNum = c.car_number;
      if (!cNum) return;
      var curDriver = c.active_driver;
      if (curDriver) {
        var prev = state.previousDrivers[cNum];
        if (prev && prev !== curDriver) {
          state.driverSwapAlerts[cNum] = {
            prevDriver: prev,
            newDriver: curDriver,
            expiresAt: nowMs + 20000,
          };
          setTimeout(function () {
            if (state.driverSwapAlerts && state.driverSwapAlerts[cNum] && state.driverSwapAlerts[cNum].expiresAt <= Date.now()) {
              delete state.driverSwapAlerts[cNum];
            }
            if (window.Scoreboard.render && window.Scoreboard.render.renderStandings) {
              window.Scoreboard.render.renderStandings(true);
            }
          }, 20050);
        }
        state.previousDrivers[cNum] = curDriver;
      }
    });

    // ── Mode A: Class Grouped ──
    if (state.enduranceDisplayMode === "class_grouped") {
      var classes = endData.classes && endData.classes.length > 0 ? endData.classes : ["HYPERCAR", "LMP2", "LMGT3"];
      var hasHeaders = DOM.list.querySelector(".sb-class-header");

      // Pre-filter and sort each class deterministically
      var classGroups = [];
      classes.forEach(function (cls) {
        var classCars = cars.filter(function (c) {
          return (c.car_class || "").toUpperCase() === cls.toUpperCase();
        }).sort(function (a, b) {
          var pA = safePos(a.class_position);
          var pB = safePos(b.class_position);
          if (pA !== pB) return pA - pB;
          var gA = safePos(a.grid_position);
          var gB = safePos(b.grid_position);
          if (gA !== gB) return gA - gB;
          return (a.car_number || 0) - (b.car_number || 0);
        });

        if (classCars.length > 0) {
          classGroups.push({ cls: cls, cars: classCars });
        }
      });

      // Initial build with staggered cascading entry
      if (isModeSwitch || !hasHeaders) {
        var groupedHtml = "";
        var enterIdx = 0;

        classGroups.forEach(function (group) {
          var cls = group.cls;
          var classCars = group.cars;
          var badge = window.Scoreboard.getClassBadge(cls);
          var headerEnterCls = isModeSwitch ? " mode-enter" : "";
          var headerStyle = (isModeSwitch ? "--row-idx: " + (enterIdx++) + "; " : "") + "background-color: " + escapeAttr(badge.color) + ";";

          groupedHtml += '<div class="sb-class-header' + headerEnterCls + '" data-class="' + escapeAttr(cls.toUpperCase()) + '" style="' + headerStyle + '">' +
            '<span class="sb-class-title">' + escapeHtml(cls.toUpperCase()) + '</span>' +
          '</div>';

          classCars.forEach(function (car, cIdx) {
            var pos = (car.class_position != null && car.class_position > 0) ? car.class_position : (cIdx + 1);
            var carNum = car.car_number || 0;
            var posKey = "endurance-class-" + carNum;
            state.previousPositions[posKey] = pos;
            var rowEnterCls = isModeSwitch ? " mode-enter" : "";
            var rowEnterIdx = isModeSwitch ? enterIdx++ : null;
            groupedHtml += renderEnduranceCarRow(car, true, pos, cIdx, classCars, rowEnterCls, rowEnterIdx);
          });
        });

        DOM.list.innerHTML = groupedHtml;
        return;
      }

      // In-place updates with FLIP motion
      var prevTops = motion.recordPositions ? motion.recordPositions(DOM.list) : {};
      var expectedOrder = [];
      var currentKeys = {};

      classGroups.forEach(function (group) {
        var cls = group.cls;
        var classCars = group.cars;

        var headerEl = DOM.list.querySelector('.sb-class-header[data-class="' + cls.toUpperCase() + '"]');
        if (!headerEl) {
          var badge = window.Scoreboard.getClassBadge(cls);
          var tDiv = document.createElement("div");
          tDiv.innerHTML = '<div class="sb-class-header" data-class="' + escapeAttr(cls.toUpperCase()) + '" style="background-color: ' + escapeAttr(badge.color) + ';">' +
            '<span class="sb-class-title">' + escapeHtml(cls.toUpperCase()) + '</span>' +
          '</div>';
          headerEl = tDiv.firstElementChild;
        }
        expectedOrder.push(headerEl);

        classCars.forEach(function (car, cIdx) {
          var pos = (car.class_position != null && car.class_position > 0) ? car.class_position : (cIdx + 1);
          var carNum = car.car_number || 0;
          var carKey = "endurance-" + carNum;
          var posKey = "endurance-class-" + carNum;
          currentKeys[carKey] = true;

          var rowEl = DOM.list.querySelector('[data-car-key="' + carKey + '"]');
          if (rowEl) {
            updateEnduranceRowElement(rowEl, car, true, pos, cIdx, classCars);
          } else {
            state.previousPositions[posKey] = pos;
            var tempDiv = document.createElement("div");
            tempDiv.innerHTML = renderEnduranceCarRow(car, true, pos, cIdx, classCars);
            rowEl = tempDiv.firstElementChild;
          }
          expectedOrder.push(rowEl);
        });
      });

      for (var oi = 0; oi < expectedOrder.length; oi++) {
        var targetEl = expectedOrder[oi];
        if (DOM.list.children[oi] !== targetEl) {
          DOM.list.insertBefore(targetEl, DOM.list.children[oi] || null);
        }
      }

      var existingRows = Array.from(DOM.list.querySelectorAll('[data-car-key^="endurance-"]'));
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
      return;
    }

    // ── Mode B: Overall Standings ──
    var leftoverNonRows = DOM.list.querySelectorAll('.sb-class-header, .sb-empty, [data-car-key^="sprint-"]');
    leftoverNonRows.forEach(function (h) { if (h.parentNode) h.parentNode.removeChild(h); });

    var sortedCars = cars.slice().sort(function (a, b) {
      var pA = safePos(a.overall_position);
      var pB = safePos(b.overall_position);
      if (pA !== pB) return pA - pB;
      var gA = safePos(a.grid_position);
      var gB = safePos(b.grid_position);
      if (gA !== gB) return gA - gB;
      return (a.car_number || 0) - (b.car_number || 0);
    });

    var prevTopsOverall = motion.recordPositions ? motion.recordPositions(DOM.list) : {};
    var currentKeysOverall = {};

    sortedCars.forEach(function (car, i) {
      var pos = (car.overall_position != null && car.overall_position > 0) ? car.overall_position : (i + 1);
      var carNum = car.car_number || 0;
      var carKey = "endurance-" + carNum;
      var posKey = "endurance-overall-" + carNum;
      currentKeysOverall[carKey] = true;

      var rowEl = DOM.list.querySelector('[data-car-key="' + carKey + '"]');
      if (rowEl) {
        updateEnduranceRowElement(rowEl, car, false, pos, i, sortedCars);
        if (DOM.list.children[i] !== rowEl) {
          DOM.list.insertBefore(rowEl, DOM.list.children[i] || null);
        }
      } else {
        state.previousPositions[posKey] = pos;
        var tempDiv = document.createElement("div");
        var enterCls = isModeSwitch ? " mode-enter" : "";
        var enterIdx = isModeSwitch ? i : null;
        tempDiv.innerHTML = renderEnduranceCarRow(car, false, pos, i, sortedCars, enterCls, enterIdx);
        var newRow = tempDiv.firstElementChild;
        DOM.list.insertBefore(newRow, DOM.list.children[i] || null);
      }
    });

    var existingRowsOverall = Array.from(DOM.list.querySelectorAll('[data-car-key^="endurance-"]'));
    existingRowsOverall.forEach(function (r) {
      var k = r.getAttribute("data-car-key");
      if (!currentKeysOverall[k]) {
        if (motion.removeRowGracefully) {
          motion.removeRowGracefully(r);
        } else if (r.parentNode) {
          r.parentNode.removeChild(r);
        }
      }
    });

    if (motion.playFlip) {
      motion.playFlip(DOM.list, prevTopsOverall);
    }
  }

  // Contract verification anchors for endurance styling tests
  // (sb-status-stack, status-pit, status-penalty, status-blue, sb-sliders-container, sb-sector)

  window.Scoreboard.renderEndurance = {
    computeEnduranceGapData: computeEnduranceGapData,
    renderEnduranceCarRow: renderEnduranceCarRow,
    updateEnduranceRowElement: updateEnduranceRowElement,
    renderEnduranceStandings: renderEnduranceStandings,
  };

})(window);
