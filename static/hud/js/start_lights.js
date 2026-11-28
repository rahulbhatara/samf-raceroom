/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: Start Lights Sequence Engine
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var startLightsFrameId = null;
  var lightsOutTimeout = null;
  var lastBeepCount = 0;
  var localAnchor = 0;
  var hadFiveLights = false;

  function ensureDom() {
    var DOM = window.HUD.DOM;
    if (!DOM.startLightsWrapper) {
      DOM.startLightsWrapper = document.getElementById("start-lights-wrapper");
    }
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

  function triggerLightsOut() {
    var state = window.HUD.state;
    var DOM = ensureDom();

    // Guard: only trigger once per sequence
    if (!state.startLights.active && !state.startLights.isExiting) {
      return;
    }
    if (state.startLights.isExiting) {
      return;
    }

    // Immediately mark sequence inactive to prevent subsequent WS messages from re-triggering
    state.startLights.active = false;
    state.startLights.isExiting = true;

    if (startLightsFrameId) {
      cancelAnimationFrame(startLightsFrameId);
      startLightsFrameId = null;
    }
    if (lightsOutTimeout) {
      clearTimeout(lightsOutTimeout);
      lightsOutTimeout = null;
    }

    // All lights off (Lights Out!)
    if (DOM.startLightUnits && DOM.startLightUnits.length === 5) {
      for (var i = 0; i < 5; i++) {
        if (DOM.startLightUnits[i]) DOM.startLightUnits[i].classList.remove("lit");
      }
    }

    // Play high go tone once
    if (window.HUD.audio && window.HUD.audio.playTone) {
      window.HUD.audio.playTone(880, 0.25, "sine");
    }

    // Smooth exit animation
    setTimeout(function () {
      if (DOM.startLightsWrapper) {
        DOM.startLightsWrapper.classList.remove("gantry-drop-in");
        DOM.startLightsWrapper.classList.add("gantry-slide-up");
      }
    }, 850);

    // Keep lights-out gantry visible for 1.2s so driver sees lights out
    lightsOutTimeout = setTimeout(function () {
      lightsOutTimeout = null;
      state.startLights.isExiting = false;
      state.startLights.sequenceStartTime = 0;
      state.startLights.lightCount = 0;
      localAnchor = 0;
      lastBeepCount = 0;
      hadFiveLights = false;
      if (DOM.startLightsWrapper) {
        DOM.startLightsWrapper.classList.remove("gantry-slide-up");
        DOM.startLightsWrapper.style.display = "none";
      }
    }, 1200);
  }

  function updateStartLights() {
    var state = window.HUD.state;
    var DOM = ensureDom();

    if (!state.startLights.active) {
      if (state.startLights.isExiting) {
        return;
      }
      if (lightsOutTimeout) {
        clearTimeout(lightsOutTimeout);
        lightsOutTimeout = null;
      }
      if (DOM.startLightsWrapper) DOM.startLightsWrapper.style.display = "none";
      if (startLightsFrameId) {
        cancelAnimationFrame(startLightsFrameId);
        startLightsFrameId = null;
      }
      lastBeepCount = 0;
      localAnchor = 0;
      hadFiveLights = false;
      return;
    }

    if (DOM.startLightsWrapper) {
      DOM.startLightsWrapper.style.display = "flex";
      if (!DOM.startLightsWrapper.classList.contains("gantry-drop-in")) {
        DOM.startLightsWrapper.classList.remove("gantry-slide-up");
        DOM.startLightsWrapper.classList.add("gantry-drop-in");
      }
    }

    var count = 0;
    var now = Date.now();

    // 1. Direct lightCount override mode (e.g. from manual step calls)
    if (
      typeof state.startLights.lightCount === "number" &&
      state.startLights.lightCount >= 0 &&
      (!state.startLights.sequenceStartTime || state.startLights.sequenceStartTime <= 0)
    ) {
      count = Math.min(5, Math.max(0, state.startLights.lightCount));
    } else {
      // 2. High-precision synchronized countdown mode
      var seqStart = state.startLights.sequenceStartTime || now;
      var normStart = (seqStart > 1e8 && seqStart < 1e11 && now > 1e11) ? seqStart * 1000 : seqStart;
      var diffSec = normStart > 0 ? (now - normStart) / 1000 : 0;

      if (!localAnchor) {
        // If sequence started more than 10.0s ago, it has already passed — do NOT restart from 0!
        if (normStart > 0 && diffSec >= 10.0 && !state.isTestMode) {
          state.startLights.active = false;
          if (DOM.startLightsWrapper) DOM.startLightsWrapper.style.display = "none";
          return;
        }

        if (normStart > 0 && diffSec >= 0 && diffSec < 10.0) {
          localAnchor = normStart;
        } else {
          localAnchor = now;
        }
      }

      var elapsed = Math.max(0, (now - localAnchor) / 1000);

      // In test mode: auto-trigger lights out after 5.5s
      if (state.isTestMode && elapsed >= 5.5) {
        triggerLightsOut();
        return;
      }

      // Safety timeout: if live sequence runs longer than 20s without green flag, hide gantry
      if (elapsed >= 20.0) {
        state.startLights.active = false;
        if (DOM.startLightsWrapper) DOM.startLightsWrapper.style.display = "none";
        return;
      }

      // F1 Sequence Progression:
      // 0.0s..1.0s: 1 Light
      // 1.0s..2.0s: 2 Lights
      // 2.0s..3.0s: 3 Lights
      // 3.0s..4.0s: 4 Lights
      // >= 4.0s: 5 Lights (HOLD all 5 red lights on until Green flag / Lights Out!)
      if (elapsed >= 4.0) {
        count = 5;
        hadFiveLights = true;
      } else if (elapsed >= 3.0) {
        count = 4;
      } else if (elapsed >= 2.0) {
        count = 3;
      } else if (elapsed >= 1.0) {
        count = 2;
      } else if (elapsed >= 0.0) {
        count = 1;
      }
    }

    // Audio beeps on light step
    if (count > 0 && count > lastBeepCount) {
      lastBeepCount = count;
      if (window.HUD.audio && window.HUD.audio.playTone) {
        window.HUD.audio.playTone(400, 0.15, "square");
      }
    }

    // Update 5 LED unit classes
    if (DOM.startLightUnits && DOM.startLightUnits.length === 5) {
      for (var i = 0; i < 5; i++) {
        var unit = DOM.startLightUnits[i];
        if (unit) {
          if (i < count) unit.classList.add("lit");
          else unit.classList.remove("lit");
        }
      }
    }

    // Continuous 60fps frame loop while sequence is active
    if (state.startLights.active) {
      startLightsFrameId = requestAnimationFrame(updateStartLights);
    }
  }

  function triggerTest() {
    var state = window.HUD.state;
    state.isTestMode = true;
    localAnchor = 0;
    lastBeepCount = 0;
    hadFiveLights = false;
    state.startLights.active = true;
    state.startLights.lightCount = 0;
    state.startLights.sequenceStartTime = Date.now();
    updateStartLights();
  }

  window.HUD.startLights = {
    updateStartLights: updateStartLights,
    triggerLightsOut: triggerLightsOut,
    triggerTest: triggerTest,
  };

})(window);
