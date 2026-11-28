(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var f1AutoCycleTimer = null;
  var wecAutoCycleTimer = null;

  function stopAllCycles() {
    if (f1AutoCycleTimer) {
      clearTimeout(f1AutoCycleTimer);
      f1AutoCycleTimer = null;
    }
    if (wecAutoCycleTimer) {
      clearTimeout(wecAutoCycleTimer);
      wecAutoCycleTimer = null;
    }
  }

  function startF1AutoCycle() {
    if (f1AutoCycleTimer) clearTimeout(f1AutoCycleTimer);
    var state = window.Scoreboard.state;
    state.timeMode = "interval";
  }

  function startWecAutoCycle() {
    if (wecAutoCycleTimer) clearTimeout(wecAutoCycleTimer);
    var state = window.Scoreboard.state;
    if (state.mode !== "endurance") return;

    var isGrouped = true;
    function cycleEndurance() {
      if (!state.autoCycleTimeMode || state.mode !== "endurance") return;
      wecAutoCycleTimer = setTimeout(function () {
        isGrouped = !isGrouped;
        state.enduranceDisplayMode = isGrouped ? "class_grouped" : "overall";
        if (window.Scoreboard.render) {
          window.Scoreboard.render.renderHeader();
          window.Scoreboard.render.renderStandings(true);
        }
        cycleEndurance();
      }, 15000);
    }
    state.enduranceDisplayMode = "class_grouped";
    cycleEndurance();
  }

  window.Scoreboard.autoCycles = {
    startF1AutoCycle: startF1AutoCycle,
    startWecAutoCycle: startWecAutoCycle,
    stopAllCycles: stopAllCycles,
  };

})(window);
