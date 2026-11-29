/* ==========================================================================
   SAMC RaceRoom - Scoreboard: FLIP Motion Engine & Shared Row Components
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var posArrowTimers = {};

  function esc(s) {
    return SB.escapeHtml ? SB.escapeHtml(s) : String(s == null ? "" : s);
  }

  // Safe O(N) DOM child map lookup (immune to CSS selector injection)
  function indexChildrenByAttr(container, attrName) {
    var map = Object.create(null);
    if (!container || !container.children) return map;
    for (var i = 0; i < container.children.length; i++) {
      var child = container.children[i];
      var val = child.getAttribute && child.getAttribute(attrName);
      if (val != null) map[val] = child;
    }
    return map;
  }

  // ─── 1. FLIP Motion Engine ────────────────────────────────────────────────

  function recordPositions(container) {
    var map = {};
    if (!container) return map;
    var rows = container.querySelectorAll("[data-car-key]:not(.sb-row-exit)");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = r.getAttribute("data-car-key");
      if (!k) continue;
      var prevTransform = r.style.transform;
      if (prevTransform && prevTransform !== "none") {
        r.style.transform = "";
        map[k] = r.getBoundingClientRect().top;
        r.style.transform = prevTransform;
      } else {
        map[k] = r.getBoundingClientRect().top;
      }
    }
    return map;
  }

  function playFlip(container, prevTops) {
    if (!container || !prevTops) return;
    var rows = container.querySelectorAll("[data-car-key]:not(.sb-row-exit)");
    var moving = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = r.getAttribute("data-car-key");
      if (!k || prevTops[k] === undefined) continue;
      var dy = prevTops[k] - r.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) {
        if (r._flipTimer) { clearTimeout(r._flipTimer); r._flipTimer = null; }
        r.style.transform = "translateY(" + dy + "px)";
        r.style.transition = "none";
        moving.push(r);
      }
    }
    if (!moving.length) return;

    void container.offsetHeight;
    window.requestAnimationFrame(function () {
      for (var j = 0; j < moving.length; j++) {
        (function (row) {
          if (row._flipTimer) clearTimeout(row._flipTimer);
          row.style.transition = "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)";
          row.style.transform = "";
          row._flipTimer = setTimeout(function () {
            row._flipTimer = null;
            row.style.transition = "";
            row.style.transform = "";
          }, 480);
        })(moving[j]);
      }
    });
  }

  function removeRowGracefully(rowEl) {
    if (!rowEl || !rowEl.parentNode) return;
    if (rowEl._exitTimer) return;
    if (rowEl._posFlashTimer) { clearTimeout(rowEl._posFlashTimer); rowEl._posFlashTimer = null; }
    if (rowEl._flipTimer) { clearTimeout(rowEl._flipTimer); rowEl._flipTimer = null; }
    rowEl.classList.add("sb-row-exit");
    rowEl.style.transition = "opacity 200ms ease, transform 200ms ease";
    rowEl.style.opacity = "0";
    rowEl.style.transform = "translateX(16px)";
    rowEl._exitTimer = setTimeout(function () {
      rowEl._exitTimer = null;
      if (rowEl.parentNode) rowEl.parentNode.removeChild(rowEl);
    }, 220);
  }

  // ─── 2. Left Dock: Status Badges & Lap Slider ─────────────────────────────

  function buildStatusStack(opts) {
    var isFinished = Boolean(opts.isFinished);
    var hasBlueFlag = Boolean(opts.hasBlueFlag) && !isFinished;
    var penaltySecs = Number(opts.penaltySecs) || 0;
    var isFastest = Boolean(opts.isFastest);
    var inPit = Boolean(opts.inPit) && !isFinished;
    var icons = SB.CDN_ICONS || {};
    var fastestTitle = opts.fastestTitle || "Fastest Lap";

    var key = (isFinished ? "fin" : "") + (hasBlueFlag ? "blue" : "") +
      (penaltySecs > 0 ? ("pen" + penaltySecs) : "") + (isFastest ? "fast" : "") + (inPit ? "pit" : "");

    var html = "";
    if (isFinished) html += '<div class="sb-status-tag status-finished" title="Finished"><span>FIN</span></div>';
    if (hasBlueFlag) html += '<div class="sb-status-tag status-blue" title="Blue Flag"><img src="' + esc(icons.BLUE_FLAG) + '" alt="BLUE" onerror="this.parentNode.textContent=\'BLUE\'"></div>';
    if (penaltySecs > 0) html += '<div class="sb-status-tag status-penalty" title="Penalty +' + esc(penaltySecs) + 's">+' + esc(penaltySecs) + "s</div>";
    if (isFastest) html += '<div class="sb-status-tag status-fastest" title="' + esc(fastestTitle) + '"><img src="' + esc(icons.FASTEST_LAP) + '" alt="FAST" onerror="this.parentNode.textContent=\'FAST\'"></div>';
    if (inPit) html += '<div class="sb-status-tag status-pit" title="In Pit Lane">PIT</div>';

    return { html: html, key: key };
  }

  function updateStatusStack(rowEl, statusData) {
    var el = rowEl.querySelector(".sb-status-stack");
    if (el && el.getAttribute("data-status-key") !== statusData.key) {
      el.setAttribute("data-status-key", statusData.key);
      el.innerHTML = statusData.html;
    }
  }

  function buildLapSlider(carNum) {
    var slider = SB.state.lapSliders && SB.state.lapSliders[carNum];
    var isActive = Boolean(slider && slider.expiresAt > Date.now());
    var key = isActive ? (carNum + ":" + slider.lastLapTime + ":" + slider.isFastest + ":" + slider.isPersonalBest) : "none";
    var html = "";
    if (isActive) {
      var cls = slider.isFastest ? " is-fastest" : (slider.isPersonalBest ? " is-personal-best" : "");
      html = '<div class="sb-laptime-slider' + cls + '"><span>' + esc(SB.formatLapTime(slider.lastLapTime)) + "</span></div>";
    }
    return { html: html, key: key, isActive: isActive };
  }

  function updateLapSlider(rowEl, sliderData) {
    var el = rowEl.querySelector(".sb-sliders-container");
    if (el && el.getAttribute("data-slider-key") !== sliderData.key) {
      el.setAttribute("data-slider-key", sliderData.key);
      el.innerHTML = sliderData.html;
    }
  }

  function renderLeftDockHtml(statusData, sliderData) {
    return '<div class="sb-left-dock">' +
      '<div class="sb-status-stack" data-status-key="' + esc(statusData.key) + '">' + statusData.html + "</div>" +
      '<div class="sb-sliders-container" data-slider-key="' + esc(sliderData.key) + '">' + sliderData.html + "</div>" +
    "</div>";
  }

  // ─── 3. Position Box & Overtake Arrows ────────────────────────────────────

  function buildPositionBox(pos, carNum, posKey) {
    var arrow = SB.state.posArrows && SB.state.posArrows[posKey];
    var arrowHtml = "";
    if (arrow && arrow.expiresAt > Date.now()) {
      arrowHtml = arrow.dir === "up"
        ? '<span class="pos-arrow-up">▲</span>'
        : arrow.dir === "down"
          ? '<span class="pos-arrow-down">▼</span>'
          : "";
    }
    return {
      posClass: pos === 1 ? "p1" : pos === 2 ? "p2" : pos === 3 ? "p3" : "",
      posNumContent: arrowHtml || esc(pos),
      carNumStr: String(carNum),
    };
  }

  function renderPositionBoxHtml(boxData) {
    var posCls = "sb-pos" + (boxData.posClass ? " " + esc(boxData.posClass) : "");
    return '<div class="' + posCls + '">' +
      '<span class="sb-pos-num">' + boxData.posNumContent + "</span>" +
      '<span class="sb-car-num">' + esc(boxData.carNumStr) + "</span>" +
    "</div>";
  }

  function updatePositionBox(rowEl, pos, carNum, posKey, shouldAnimate) {
    var state = SB.state;
    var prevPos = state.previousPositions[posKey] != null ? state.previousPositions[posKey] : pos;

    if (shouldAnimate && prevPos !== pos) {
      rowEl.classList.remove("position-down", "position-up");
      void rowEl.offsetWidth;
      var dir = prevPos > pos ? "up" : "down";
      state.posArrows[posKey] = { dir: dir, expiresAt: Date.now() + 2300 };
      rowEl.classList.add(dir === "up" ? "position-up" : "position-down");

      if (rowEl._posFlashTimer) clearTimeout(rowEl._posFlashTimer);
      rowEl._posFlashTimer = setTimeout(function () {
        rowEl._posFlashTimer = null;
        rowEl.classList.remove("position-up", "position-down");
      }, 1200);

      if (posArrowTimers[posKey]) clearTimeout(posArrowTimers[posKey]);
      posArrowTimers[posKey] = setTimeout(function () {
        delete posArrowTimers[posKey];
        if (state.posArrows && state.posArrows[posKey] && state.posArrows[posKey].expiresAt <= Date.now()) {
          delete state.posArrows[posKey];
          if (SB.render && SB.render.renderStandings) SB.render.renderStandings(true);
        }
      }, 2350);
    }
    state.previousPositions[posKey] = pos;

    var boxData = buildPositionBox(pos, carNum, posKey);
    var posNumEl = rowEl.querySelector(".sb-pos-num");
    if (posNumEl && posNumEl.innerHTML !== boxData.posNumContent) posNumEl.innerHTML = boxData.posNumContent;

    var posBox = rowEl.querySelector(".sb-pos");
    var expectedCls = "sb-pos" + (boxData.posClass ? " " + boxData.posClass : "");
    if (posBox && posBox.className !== expectedCls) posBox.className = expectedCls;

    var carNumEl = rowEl.querySelector(".sb-car-num");
    if (carNumEl && carNumEl.textContent !== boxData.carNumStr) carNumEl.textContent = boxData.carNumStr;
  }

  // ─── 4. Sector Dot & Team Logo ────────────────────────────────────────────

  function buildSectorDot(inPit, currentSector) {
    var cls = inPit ? "sector-pit" : (currentSector === 1 ? "sector-s1" : currentSector === 2 ? "sector-s2" : "sector-s3");
    return { sectorClass: cls, html: '<span class="sb-sector ' + cls + '"></span>' };
  }

  function updateSectorDot(rowEl, inPit, currentSector) {
    var dot = buildSectorDot(inPit, currentSector);
    var el = rowEl.querySelector(".sb-sector");
    if (el && el.className !== "sb-sector " + dot.sectorClass) el.className = "sb-sector " + dot.sectorClass;
  }

  function updateTeamLogo(rowEl, logoUrl, optTeamName) {
    var el = rowEl.querySelector(".sb-team-logo");
    if (!el) return;
    if (logoUrl && el.getAttribute("data-src") !== logoUrl) {
      el.setAttribute("data-src", logoUrl);
      el.src = logoUrl;
      el.style.visibility = "visible";
    }
    if (optTeamName && el.getAttribute("data-team") !== optTeamName) {
      el.setAttribute("data-team", optTeamName);
    }
  }

  function cleanup() {
    var keys = Object.keys(posArrowTimers);
    for (var i = 0; i < keys.length; i++) clearTimeout(posArrowTimers[keys[i]]);
    posArrowTimers = {};
  }

  SB.renderMotion = {
    recordPositions: recordPositions,
    playFlip: playFlip,
    removeRowGracefully: removeRowGracefully,
  };

  SB.renderComponents = {
    indexChildrenByAttr: indexChildrenByAttr,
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
    cleanup: cleanup,
  };
})(window);
