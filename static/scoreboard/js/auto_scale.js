(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var BASE_W = 1920;
  var BASE_H = 1080;
  var MIN_UI_SCALE = 0.55;
  var MAX_UI_SCALE = 2.5;
  var MIN_TOWER_SCALE = 0.42;
  var EDGE_MARGIN_BASE = 14;

  var scheduled = false;
  var lastUiScale = -1;
  var lastTowerScale = -1;

  function compute() {
    scheduled = false;
    var vw = window.innerWidth || document.documentElement.clientWidth || BASE_W;
    var vh = window.innerHeight || document.documentElement.clientHeight || BASE_H;

    // 1. Base resolution scale (1080p reference)
    var rawScale = Math.min(vw / BASE_W, vh / BASE_H);
    var uiScale = Math.max(MIN_UI_SCALE, Math.min(MAX_UI_SCALE, rawScale));

    // 2. Tower height-fit calculation
    var panel = document.getElementById("scoreboard-panel");
    var towerScale = uiScale;

    if (panel) {
      // Measure panel at scale(1)
      var unscaledH = panel.offsetHeight;
      if (unscaledH > 0) {
        var edge = EDGE_MARGIN_BASE * uiScale;
        var availH = vh - (edge * 2);
        if (availH > 50) {
          var fitScale = availH / unscaledH;
          if (fitScale < uiScale) {
            towerScale = Math.max(MIN_TOWER_SCALE, fitScale);
          }
        }
      }
    }

    // 3. Apply to documentElement CSS custom properties
    var root = document.documentElement;
    if (Math.abs(uiScale - lastUiScale) > 0.002) {
      lastUiScale = uiScale;
      root.style.setProperty("--ui-scale", uiScale.toFixed(4));
    }
    if (Math.abs(towerScale - lastTowerScale) > 0.002) {
      lastTowerScale = towerScale;
      root.style.setProperty("--tower-scale", towerScale.toFixed(4));
    }
  }

  function requestRecalculate() {
    if (scheduled) return;
    scheduled = true;
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(compute);
    } else {
      setTimeout(compute, 16);
    }
  }

  function init() {
    compute();
    window.addEventListener("resize", requestRecalculate, { passive: true });

    // Observe panel height changes (e.g. cars added/removed, banners, etc.)
    var panel = document.getElementById("scoreboard-panel");
    if (window.ResizeObserver && panel) {
      var ro = new ResizeObserver(function () {
        requestRecalculate();
      });
      ro.observe(panel);
    }
  }

  window.Scoreboard.autoScale = {
    compute: compute,
    requestRecalculate: requestRecalculate,
    init: init,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})(window);
