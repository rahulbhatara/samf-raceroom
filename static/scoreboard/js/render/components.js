/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Shared DOM Components
 * ============================================================================
 * Standardized Left Dock, Position Box, Overtake Arrows & Sector Dots
 * unified between Sprint and Endurance standings.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function getHelpers() {
    return window.Scoreboard.renderHelpers || {};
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

  // ─── 1. Left Dock: Status Badge Stack ──────────────────────────────────────

  function buildStatusStack(opts) {
    var isFinished = Boolean(opts.isFinished);
    var hasBlueFlag = Boolean(opts.hasBlueFlag) && !isFinished;
    var penaltySecs = Number(opts.penaltySecs) || 0;
    var isFastest = Boolean(opts.isFastest);
    var inPit = Boolean(opts.inPit) && !isFinished;
    var cdnIcons = window.Scoreboard.CDN_ICONS || {};
    var fastestTitle = opts.fastestTitle || "Fastest Lap";

    var key = (isFinished ? "fin" : "") +
      (hasBlueFlag ? "blue" : "") +
      (penaltySecs > 0 ? ("pen" + penaltySecs) : "") +
      (isFastest ? "fast" : "") +
      (inPit ? "pit" : "");

    var html = "";
    if (isFinished) {
      html += '<div class="sb-status-tag status-finished" title="Finished"><span>FIN</span></div>';
    }
    if (hasBlueFlag) {
      html += '<div class="sb-status-tag status-blue" title="Blue Flag"><img src="' + escapeAttr(cdnIcons.BLUE_FLAG) + '" alt="BLUE" onerror="this.parentNode.textContent=\'BLUE\'"></div>';
    }
    if (penaltySecs > 0) {
      html += '<div class="sb-status-tag status-penalty" title="Penalty +' + escapeAttr(penaltySecs) + 's">+' + escapeHtml(penaltySecs) + 's</div>';
    }
    if (isFastest) {
      html += '<div class="sb-status-tag status-fastest" title="' + escapeAttr(fastestTitle) + '"><img src="' + escapeAttr(cdnIcons.FASTEST_LAP) + '" alt="FAST" onerror="this.parentNode.textContent=\'FAST\'"></div>';
    }
    if (inPit) {
      html += '<div class="sb-status-tag status-pit" title="In Pit Lane">PIT</div>';
    }

    return { html: html, key: key };
  }

  function updateStatusStack(rowEl, statusData) {
    var stackEl = rowEl.querySelector(".sb-status-stack");
    if (stackEl && stackEl.getAttribute("data-status-key") !== statusData.key) {
      stackEl.setAttribute("data-status-key", statusData.key);
      stackEl.innerHTML = statusData.html;
    }
  }

  // ─── 2. Left Dock: Lap Time Flyout Slider ──────────────────────────────────

  function buildLapSlider(carNum) {
    var state = window.Scoreboard.state;
    var slider = state.lapSliders && state.lapSliders[carNum];
    var isSliderActive = slider && slider.expiresAt > Date.now();
    var key = isSliderActive ? (carNum + ":" + slider.lastLapTime + ":" + slider.isFastest + ":" + slider.isPersonalBest) : "none";
    var html = "";
    if (isSliderActive) {
      var sCls = slider.isFastest ? " is-fastest" : (slider.isPersonalBest ? " is-personal-best" : "");
      html = '<div class="sb-laptime-slider' + sCls + '">' +
        '<span>' + escapeHtml(window.Scoreboard.formatLapTime(slider.lastLapTime)) + '</span>' +
      '</div>';
    }
    return { html: html, key: key, isActive: isSliderActive };
  }

  function updateLapSlider(rowEl, sliderData) {
    var sliderEl = rowEl.querySelector(".sb-sliders-container");
    if (sliderEl && sliderEl.getAttribute("data-slider-key") !== sliderData.key) {
      sliderEl.setAttribute("data-slider-key", sliderData.key);
      sliderEl.innerHTML = sliderData.html;
    }
  }

  function renderLeftDockHtml(statusData, sliderData) {
    return '<div class="sb-left-dock">' +
      '<div class="sb-status-stack" data-status-key="' + escapeAttr(statusData.key) + '">' + statusData.html + '</div>' +
      '<div class="sb-sliders-container" data-slider-key="' + escapeAttr(sliderData.key) + '">' + sliderData.html + '</div>' +
    '</div>';
  }

  // ─── 3. Position Box & Overtake Arrow Indicators ───────────────────────────

  function buildPositionBox(pos, carNum, posKey) {
    var state = window.Scoreboard.state;
    var arrowData = state.posArrows && state.posArrows[posKey];
    var arrowHtml = "";
    if (arrowData && arrowData.expiresAt > Date.now()) {
      if (arrowData.dir === "up") arrowHtml = '<span class="pos-arrow-up">▲</span>';
      else if (arrowData.dir === "down") arrowHtml = '<span class="pos-arrow-down">▼</span>';
    }
    var posNumContent = arrowHtml || escapeHtml(pos);
    var posClass = pos === 1 ? "p1" : pos === 2 ? "p2" : pos === 3 ? "p3" : "";

    return {
      posClass: posClass,
      posNumContent: posNumContent,
      carNumStr: String(carNum),
    };
  }

  function renderPositionBoxHtml(boxData) {
    var posCls = "sb-pos" + (boxData.posClass ? " " + escapeAttr(boxData.posClass) : "");
    return '<div class="' + posCls + '">' +
      '<span class="sb-pos-num">' + boxData.posNumContent + '</span>' +
      '<span class="sb-car-num">' + escapeHtml(boxData.carNumStr) + '</span>' +
    '</div>';
  }

  function updatePositionBox(rowEl, pos, carNum, posKey, shouldAnimate) {
    var state = window.Scoreboard.state;
    var prevPos = state.previousPositions[posKey] != null ? state.previousPositions[posKey] : pos;

    if (shouldAnimate && prevPos !== pos) {
      rowEl.classList.remove("position-down");
      rowEl.classList.remove("position-up");
      void rowEl.offsetWidth;
      if (prevPos > pos) {
        state.posArrows[posKey] = { dir: "up", expiresAt: Date.now() + 2300 };
        rowEl.classList.add("position-up");
      } else if (prevPos < pos) {
        state.posArrows[posKey] = { dir: "down", expiresAt: Date.now() + 2300 };
        rowEl.classList.add("position-down");
      }
      setTimeout(function () {
        rowEl.classList.remove("position-up");
        rowEl.classList.remove("position-down");
      }, 1200);

      setTimeout(function () {
        if (state.posArrows && state.posArrows[posKey] && state.posArrows[posKey].expiresAt <= Date.now()) {
          delete state.posArrows[posKey];
          if (window.Scoreboard.render && window.Scoreboard.render.renderStandings) {
            window.Scoreboard.render.renderStandings(true);
          }
        }
      }, 2350);
    }
    state.previousPositions[posKey] = pos;

    var boxData = buildPositionBox(pos, carNum, posKey);

    var posNumEl = rowEl.querySelector(".sb-pos-num");
    if (posNumEl && posNumEl.innerHTML !== boxData.posNumContent) {
      posNumEl.innerHTML = boxData.posNumContent;
    }

    var posBox = rowEl.querySelector(".sb-pos");
    var expectedPosCls = "sb-pos" + (boxData.posClass ? " " + boxData.posClass : "");
    if (posBox && posBox.className !== expectedPosCls) {
      posBox.className = expectedPosCls;
    }

    var carNumEl = rowEl.querySelector(".sb-car-num");
    if (carNumEl && carNumEl.textContent !== boxData.carNumStr) {
      carNumEl.textContent = boxData.carNumStr;
    }
  }

  // ─── 4. Sector Dot ─────────────────────────────────────────────────────────

  function buildSectorDot(inPit, currentSector) {
    var sectorClass = inPit ? "sector-pit" :
      (currentSector === 1 ? "sector-s1" :
       (currentSector === 2 ? "sector-s2" : "sector-s3"));
    return {
      sectorClass: sectorClass,
      html: '<span class="sb-sector ' + sectorClass + '"></span>',
    };
  }

  function updateSectorDot(rowEl, inPit, currentSector) {
    var dotData = buildSectorDot(inPit, currentSector);
    var secEl = rowEl.querySelector(".sb-sector");
    if (secEl && secEl.className !== "sb-sector " + dotData.sectorClass) {
      secEl.className = "sb-sector " + dotData.sectorClass;
    }
  }

  // ─── 5. Team Logo & Driver Name Details ────────────────────────────────────

  function updateTeamLogo(rowEl, logoUrl, optTeamName) {
    var logoEl = rowEl.querySelector(".sb-team-logo");
    if (!logoEl) return;
    if (logoUrl && logoEl.getAttribute("data-src") !== logoUrl) {
      logoEl.setAttribute("data-src", logoUrl);
      logoEl.src = logoUrl;
      logoEl.style.visibility = "visible";
    }
    if (optTeamName && logoEl.getAttribute("data-team") !== optTeamName) {
      logoEl.setAttribute("data-team", optTeamName);
    }
  }

  window.Scoreboard.renderComponents = {
    buildStatusStack: buildStatusStack,
    updateStatusStack: updateStatusStack,
    buildLapSlider: buildLapSlider,
    updateLapSlider: updateLapSlider,
    renderLeftDockHtml: renderLeftDockHtml,
    buildPositionBox: buildPositionBox,
    renderPositionBoxHtml: renderPositionBoxHtml,
    updatePositionBox: updatePositionBox,
    buildSectorDot: buildSectorDot,
    updateSectorDot: updateSectorDot,
    updateTeamLogo: updateTeamLogo,
  };

})(window);
