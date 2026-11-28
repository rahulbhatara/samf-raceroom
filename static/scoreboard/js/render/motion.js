/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: FLIP Motion Engine
 * ============================================================================
 * Silky-smooth 60fps row reordering and exit animations without layout shudder.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function recordPositions(container) {
    var map = {};
    if (!container) return map;
    var rows = container.querySelectorAll("[data-car-key]:not(.sb-row-exit)");
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = r.getAttribute("data-car-key");
      if (k) {
        // If row is mid-flight in FLIP animation, temporarily clear transform to measure layout top accurately
        var prevTransform = r.style.transform;
        if (prevTransform && prevTransform !== "none") {
          r.style.transform = "";
          map[k] = r.getBoundingClientRect().top;
          r.style.transform = prevTransform;
        } else {
          map[k] = r.getBoundingClientRect().top;
        }
      }
    }
    return map;
  }

  function playFlip(container, prevTops) {
    if (!container || !prevTops) return;
    var rows = container.querySelectorAll("[data-car-key]:not(.sb-row-exit)");
    var movingRows = [];

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var k = r.getAttribute("data-car-key");
      if (!k || prevTops[k] === undefined) continue;
      var newTop = r.getBoundingClientRect().top;
      var dy = prevTops[k] - newTop;
      if (Math.abs(dy) > 1) {
        if (r._flipTimer) {
          clearTimeout(r._flipTimer);
          r._flipTimer = null;
        }
        r.style.transform = "translateY(" + dy + "px)";
        r.style.transition = "none";
        movingRows.push(r);
      }
    }

    if (movingRows.length === 0) return;

    void container.offsetHeight; // Force reflow

    window.requestAnimationFrame(function () {
      movingRows.forEach(function (r) {
        if (r._flipTimer) {
          clearTimeout(r._flipTimer);
          r._flipTimer = null;
        }
        r.style.transition = "transform 460ms cubic-bezier(0.22, 1, 0.36, 1)";
        r.style.transform = "";
        r._flipTimer = setTimeout(function () {
          r._flipTimer = null;
          r.style.transition = "";
          r.style.transform = "";
        }, 480);
      });
    });
  }

  function removeRowGracefully(rowEl) {
    if (!rowEl || !rowEl.parentNode) return;
    rowEl.classList.add("sb-row-exit");
    rowEl.style.transition = "opacity 200ms ease, transform 200ms ease";
    rowEl.style.opacity = "0";
    rowEl.style.transform = "translateX(16px)";
    setTimeout(function () {
      if (rowEl.parentNode) {
        rowEl.parentNode.removeChild(rowEl);
      }
    }, 220);
  }

  window.Scoreboard.renderMotion = {
    recordPositions: recordPositions,
    playFlip: playFlip,
    removeRowGracefully: removeRowGracefully,
  };

})(window);
