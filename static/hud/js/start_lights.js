/* ==========================================================================
   SAMC RaceRoom - Driver HUD: Start Lights Sequence Engine
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var startLightsFrameId = null;
  var slideUpTimeout = null;
  var lightsOutTimeout = null;
  var lastBeepCount = 0;
  var localAnchor = 0;
  var testTriggered = false;

  function ensureDom() {
    var DOM = window.HUD.DOM;
    if (!DOM.startLightsWrapper) DOM.startLightsWrapper = document.getElementById("start-lights-wrapper");
    if (!DOM.startLightUnits || DOM.startLightUnits.length !== 5) {
      DOM.startLightUnits = [
        document.getElementById("start-light-1"),
        document.getElementById("start-light-2"),
        document.getElementById("start-light-3"),
        document.getElementById("start-light-4"),
        document.getElementById("start-light-5"),
      ];
    }
    return DOM;
  }

  function clearTimers() {
    if (startLightsFrameId) {
      cancelAnimationFrame(startLightsFrameId);
      startLightsFrameId = null;
    }
    if (slideUpTimeout) {
      clearTimeout(slideUpTimeout);
      slideUpTimeout = null;
    }
    if (lightsOutTimeout) {
      clearTimeout(lightsOutTimeout);
      lightsOutTimeout = null;
    }
  }

  function triggerLightsOut() {
    var state = window.HUD.state;
    var DOM = ensureDom();
    if (!state.startLights.active || state.startLights.isExiting) return;

    state.startLights.active = false;
    state.startLights.isExiting = true;
    clearTimers();

    if (DOM.startLightUnits) {
      for (var i = 0; i < DOM.startLightUnits.length; i++) {
        if (DOM.startLightUnits[i]) DOM.startLightUnits[i].classList.remove("lit");
      }
    }

    if (window.HUD.audio) window.HUD.audio.playTone(880, 0.25, "sine");

    slideUpTimeout = setTimeout(function () {
      slideUpTimeout = null;
      if (DOM.startLightsWrapper) {
        DOM.startLightsWrapper.classList.remove("gantry-drop-in");
        DOM.startLightsWrapper.classList.add("gantry-slide-up");
      }
    }, 850);

    lightsOutTimeout = setTimeout(function () {
      lightsOutTimeout = null;
      state.startLights.isExiting = false;
      state.startLights.sequenceStartTime = 0;
      state.startLights.lightCount = 0;
      localAnchor = 0;
      lastBeepCount = 0;
      if (testTriggered) {
        testTriggered = false;
        state.isTestMode = false;
      }
      if (DOM.startLightsWrapper) {
        DOM.startLightsWrapper.classList.remove("gantry-slide-up", "gantry-drop-in");
        DOM.startLightsWrapper.style.display = "none";
      }
    }, 1200);
  }

  function updateStartLights() {
    var state = window.HUD.state;
    var DOM = ensureDom();

    if (startLightsFrameId) {
      cancelAnimationFrame(startLightsFrameId);
      startLightsFrameId = null;
    }

    if (!state.startLights.active) {
      if (state.startLights.isExiting) return;
      clearTimers();
      if (DOM.startLightsWrapper) {
        DOM.startLightsWrapper.classList.remove("gantry-drop-in", "gantry-slide-up");
        DOM.startLightsWrapper.style.display = "none";
      }
      lastBeepCount = 0;
      localAnchor = 0;
      return;
    }

    // Cancel any leftover exit timers if a new sequence started during lights-out exit
    if (slideUpTimeout) { clearTimeout(slideUpTimeout); slideUpTimeout = null; }
    if (lightsOutTimeout) { clearTimeout(lightsOutTimeout); lightsOutTimeout = null; }
    state.startLights.isExiting = false;

    if (DOM.startLightsWrapper) {
      DOM.startLightsWrapper.style.display = "flex";
      if (!DOM.startLightsWrapper.classList.contains("gantry-drop-in")) {
        DOM.startLightsWrapper.classList.remove("gantry-slide-up");
        DOM.startLightsWrapper.classList.add("gantry-drop-in");
      }
    }

    var count = 0;
    var now = Date.now();
    var isManualCount =
      typeof state.startLights.lightCount === "number" &&
      state.startLights.lightCount >= 0 &&
      (!state.startLights.sequenceStartTime || state.startLights.sequenceStartTime <= 0);

    if (isManualCount) {
      count = Math.min(5, Math.max(0, state.startLights.lightCount));
    } else {
      var seqStart = state.startLights.sequenceStartTime || now;
      var normStart = (seqStart > 1e8 && seqStart < 1e11 && now > 1e11) ? seqStart * 1000 : seqStart;
      var diffSec = normStart > 0 ? (now - normStart) / 1000 : 0;

      if (!localAnchor) {
        if (normStart > 0 && diffSec >= 10.0 && !state.isTestMode) {
          state.startLights.active = false;
          if (DOM.startLightsWrapper) DOM.startLightsWrapper.style.display = "none";
          return;
        }
        localAnchor = (normStart > 0 && diffSec >= 0 && diffSec < 10.0) ? normStart : now;
      }

      var elapsed = Math.max(0, (now - localAnchor) / 1000);
      if (state.isTestMode && elapsed >= 5.5) {
        triggerLightsOut();
        return;
      }
      if (elapsed >= 20.0) {
        state.startLights.active = false;
        localAnchor = 0;
        lastBeepCount = 0;
        if (DOM.startLightsWrapper) DOM.startLightsWrapper.style.display = "none";
        return;
      }

      count = Math.min(5, Math.floor(elapsed) + 1);
    }

    if (count > 0 && count > lastBeepCount) {
      lastBeepCount = count;
      if (window.HUD.audio) window.HUD.audio.playTone(400, 0.15, "square");
    }

    if (DOM.startLightUnits) {
      for (var i = 0; i < 5; i++) {
        if (DOM.startLightUnits[i]) DOM.startLightUnits[i].classList.toggle("lit", i < count);
      }
    }

    if (state.startLights.active && !isManualCount) {
      startLightsFrameId = requestAnimationFrame(updateStartLights);
    }
  }

  function triggerTest() {
    var state = window.HUD.state;
    clearTimers();
    testTriggered = true;
    state.isTestMode = true;
    localAnchor = 0;
    lastBeepCount = 0;
    state.startLights.active = true;
    state.startLights.isExiting = false;
    state.startLights.lightCount = 0;
    state.startLights.sequenceStartTime = Date.now();
    updateStartLights();
  }

  window.HUD.startLights = {
    updateStartLights: updateStartLights,
    triggerLightsOut: triggerLightsOut,
    triggerTest: triggerTest,
    cleanup: clearTimers,
  };
})(window);
