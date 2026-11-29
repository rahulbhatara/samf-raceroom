/* ==========================================================================
   SAMC RaceRoom - Driver HUD: Gauges & Direct DOM Updater (60 FPS CEF)
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var prevGear = null;
  var prevHealth = null;
  var prevLap = 0;
  var prevPitState = false;
  var prevPitWarning = false;
  var anchorBaseLapTime = 0;
  var anchorBaseTimestamp = Date.now();
  var liveTimerRafId = null;
  var freezeUntilTimestamp = 0;
  var freezeLapTimeDisplay = "";

  function setText(el, txt) {
    if (el && el.textContent !== txt) el.textContent = txt;
  }

  function setClass(el, cls) {
    if (el && el.className !== cls) el.className = cls;
  }

  function setAttr(el, name, val) {
    if (el && el.getAttribute(name) !== val) el.setAttribute(name, val);
  }

  function resetGaugesState() {
    prevHealth = null;
    prevGear = null;
    var DOM = window.HUD.DOM;
    if (DOM && DOM.healthIconWrap) DOM.healthIconWrap.classList.remove("animate-impact-shake");
    if (DOM && DOM.gearDisplay) DOM.gearDisplay.classList.remove("animate-gear-punch");
  }

  function resetTelemetryState() {
    prevLap = 0;
    anchorBaseLapTime = 0;
    anchorBaseTimestamp = Date.now();
    freezeUntilTimestamp = 0;
    freezeLapTimeDisplay = "";
    var DOM = window.HUD.DOM;
    if (DOM && DOM.hudCurrentLaptime) {
      DOM.hudCurrentLaptime.classList.remove("lap-freeze");
      setText(DOM.hudCurrentLaptime, "--:--.---");
    }
  }

  function updateSegmentedBar(segments, activeCount, activeClass) {
    if (!segments || segments.length !== 10) return;
    for (var i = 0; i < 10; i++) {
      setClass(segments[i], i < activeCount ? "seg " + activeClass : "seg");
    }
  }

  function updateSpeedometerDOM() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;
    var g = state.gauge;
    var unit = window.HUD.normalizeSpeedUnit(state.speedUnit);

    // 1. Gear readout + punch animation
    if (DOM.gearDisplay) {
      var gearStr = g.gear === 0 ? "N" : g.gear === -1 ? "R" : String(g.gear);
      setText(DOM.gearDisplay, gearStr);
      if (prevGear !== null && prevGear !== g.gear) {
        DOM.gearDisplay.classList.remove("animate-gear-punch");
        void DOM.gearDisplay.offsetWidth;
        DOM.gearDisplay.classList.add("animate-gear-punch");
      }
      prevGear = g.gear;
    }

    // 2. Speed readout & unit label
    setText(DOM.speedDisplay, String(window.HUD.toDisplaySpeed(g.speed, unit)));
    setText(DOM.speedUnitLabel, unit === "kmh" ? "KM/H" : "MPH");

    // 3. F1 RPM Shift Lights (15 LEDs)
    var activeLeds = Math.round(g.rpm * 15);
    if (DOM.rpmSection) DOM.rpmSection.classList.toggle("animate-shift-blink", g.rpm >= 0.92);
    if (DOM.rpmLeds && DOM.rpmLeds.length === 15) {
      for (var i = 0; i < 15; i++) {
        var band = i < 5 ? "green" : i < 10 ? "red" : "blue";
        setClass(DOM.rpmLeds[i], "rpm-led led-" + band + "-" + (i < activeLeds ? "on" : "off"));
      }
    }

    // 4. Fuel Cell
    var fuelPct = Math.round(g.fuel * 100);
    var fuelColor = fuelPct <= 15 ? "#ef4444" : fuelPct <= 35 ? "#f59e0b" : "#22c55e";
    var fuelSegClass = fuelPct <= 15 ? "active-red" : fuelPct <= 35 ? "active-amber" : "active-green";
    updateSegmentedBar(DOM.fuelSegments, Math.round((fuelPct / 100) * 10), fuelSegClass);
    if (DOM.fuelFill) {
      DOM.fuelFill.style.width = fuelPct + "%";
      DOM.fuelFill.style.backgroundColor = fuelColor;
    }
    setText(DOM.fuelText, fuelPct + "%");
    setAttr(DOM.fuelSvg, "stroke", fuelColor);
    if (DOM.fuelIconWrap) DOM.fuelIconWrap.classList.toggle("animate-hazard-pulse", fuelPct <= 15);

    // 5. Car Integrity / Health + Impact Shake
    var healthPct = Math.round(g.health * 100);
    var healthColor = healthPct <= 30 ? "#ef4444" : healthPct <= 60 ? "#f59e0b" : "#22c55e";
    var healthSegClass = healthPct <= 30 ? "active-red" : healthPct <= 60 ? "active-amber" : "active-green";
    if (g.health <= 0) {
      prevHealth = null;
      prevGear = null;
      if (DOM.healthIconWrap) DOM.healthIconWrap.classList.remove("animate-impact-shake");
    } else {
      if (prevHealth !== null && (prevHealth - g.health) >= 0.08 && DOM.healthIconWrap) {
        DOM.healthIconWrap.classList.remove("animate-impact-shake");
        void DOM.healthIconWrap.offsetWidth;
        DOM.healthIconWrap.classList.add("animate-impact-shake");
      }
      prevHealth = g.health;
    }
    updateSegmentedBar(DOM.healthSegments, Math.round((healthPct / 100) * 10), healthSegClass);
    if (DOM.healthFill) {
      DOM.healthFill.style.width = healthPct + "%";
      DOM.healthFill.style.backgroundColor = healthColor;
    }
    setText(DOM.healthText, healthPct + "%");
    setAttr(DOM.healthSvg, "fill", healthColor);
    if (DOM.healthIconWrap) DOM.healthIconWrap.classList.toggle("animate-hazard-pulse", healthPct <= 30);

    // 6. Power Unit Icon
    var engColor = g.engine ? "#22c55e" : "#ef4444";
    if (DOM.engineContainer) DOM.engineContainer.title = "Power Unit: " + (g.engine ? "On" : "Off");
    setAttr(DOM.engineSvg, "stroke", engColor);
    setAttr(DOM.engineInner, "fill", engColor);
    setText(DOM.engineStatus, g.engine ? "On" : "Off");

    // 7. 6-Point Harness Icon
    if (DOM.seatbeltsContainer) {
      DOM.seatbeltsContainer.title = "Harness: " + (g.seatbelts ? "Secured" : "Unbuckled");
      DOM.seatbeltsContainer.style.opacity = g.seatbelts ? "0.35" : "1.0";
      DOM.seatbeltsContainer.classList.toggle("animate-hazard-pulse", !g.seatbelts);
    }
    setAttr(DOM.seatbeltsSvg, "stroke", g.seatbelts ? "#22c55e" : "#f59e0b");
    setAttr(DOM.seatbeltsBuckle, "fill", g.seatbelts ? "#16a34a" : "#3f3f46");
    setText(DOM.seatbeltsStatus, g.seatbelts ? "On" : "Off");

    // 8. Headlights Icon
    var hlText = g.headlights === 2 ? "High" : g.headlights === 1 ? "On" : "Off";
    var hlColor = g.headlights === 2 ? "#38bdf8" : g.headlights === 1 ? "#22c55e" : "#71717a";
    if (DOM.headlightsContainer) {
      DOM.headlightsContainer.title = "Beam: " + hlText;
      DOM.headlightsContainer.style.opacity = g.headlights > 0 ? "1.0" : "0.45";
    }
    setAttr(DOM.headlightsSvg, "stroke", hlColor);
    setText(DOM.headlightsStatus, hlText);

    // 9. Turn Indicators
    if (DOM.indicatorLeft) {
      DOM.indicatorLeft.classList.toggle("on", g.leftIndicator);
      DOM.indicatorLeft.classList.toggle("animate-blink-indicator", g.leftIndicator);
    }
    setAttr(DOM.indicatorLeftSvg, "stroke", g.leftIndicator ? "#f59e0b" : "#52525b");
    if (DOM.indicatorRight) {
      DOM.indicatorRight.classList.toggle("on", g.rightIndicator);
      DOM.indicatorRight.classList.toggle("animate-blink-indicator", g.rightIndicator);
    }
    setAttr(DOM.indicatorRightSvg, "stroke", g.rightIndicator ? "#f59e0b" : "#52525b");

    // 10. Odometer
    setText(DOM.odometer, Math.round(g.odometer * 1609.34) + " m");

    // Notify alert engine only when pit state/warning changed
    if (g.inPit !== prevPitState || g.pitSpeedWarning !== prevPitWarning) {
      prevPitState = g.inPit;
      prevPitWarning = g.pitSpeedWarning;
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    }
  }

  function resolveClassPrefix(carClass) {
    var cNorm = String(carClass || "").toUpperCase().replace(/[\s_-]+/g, "");
    if (cNorm.indexOf("HYPER") !== -1 || cNorm === "HY") return "HY";
    if (cNorm.indexOf("GTPRO") !== -1 || cNorm.indexOf("GTE") !== -1) return "PRO";
    if (cNorm.indexOf("GT4") !== -1) return "GT4";
    if (cNorm.indexOf("GT3") !== -1 || cNorm.indexOf("LMGT3") !== -1) return "GT";
    if (cNorm.indexOf("LMP2") !== -1 || cNorm === "P2") return "P2";
    return String(carClass).substring(0, 3).toUpperCase();
  }

  function updateTelemetryDOM() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;
    var t = state.telemetry;

    // LAST and BEST always show "--:--.---" when <= 0 even while a lap is running
    setText(DOM.hudLastLap, window.HUD.formatHudLapTime(t.lastLapTime, false));
    setText(DOM.hudBestLap, window.HUD.formatHudLapTime(t.bestLap, false));

    // Position Readout
    if (DOM.hudPosition) {
      var isEndurance = t.mode === "endurance" && t.classPosition != null && t.classPosition > 0;
      var displayPos = isEndurance ? t.classPosition : t.position;
      if (displayPos > 0) {
        var prefix = isEndurance && t.carClass ? resolveClassPrefix(t.carClass) : "P";
        setText(DOM.hudPosition, prefix + displayPos);
        DOM.hudPosition.style.color =
          displayPos === 1 ? "#fbbf24" : displayPos === 2 ? "#e2e8f0" : displayPos === 3 ? "#d97706" : "#94a3b8";
        DOM.hudPosition.title = isEndurance && t.carClass
          ? t.carClass + " P" + displayPos + " (Overall P" + t.position + ")"
          : "";
      } else {
        setText(DOM.hudPosition, "--");
        DOM.hudPosition.style.color = "#71717a";
        DOM.hudPosition.title = "";
      }
    }

    // Lap Counter
    if (DOM.hudLapCounter) {
      var lapStr = t.totalLaps > 0 ? t.currentLap + "/" + t.totalLaps : "L" + t.currentLap;
      setText(DOM.hudLapCounter, lapStr);
      if (prevLap > 0 && t.currentLap > prevLap) {
        DOM.hudLapCounter.classList.remove("animate-lap-bump");
        void DOM.hudLapCounter.offsetWidth;
        DOM.hudLapCounter.classList.add("animate-lap-bump");
      }
      prevLap = t.currentLap;
    }

    // Race Delta Timing (backend always sends gap in seconds)
    if (DOM.hudTimeDiff) {
      var isLeader = (t.mode === "endurance" && t.classPosition != null)
        ? t.classPosition === 1
        : t.position === 1;
      var effectiveGap = (t.mode === "endurance" && t.classGap != null) ? t.classGap : t.timeDiff;
      var diffSec = Number(effectiveGap) || 0;

      if (isLeader) {
        setText(DOM.hudTimeDiff, "LEADER");
        DOM.hudTimeDiff.style.color = "#fbbf24";
      } else if (diffSec < 0) {
        setText(DOM.hudTimeDiff, diffSec.toFixed(3));
        DOM.hudTimeDiff.style.color = "#22c55e";
      } else if (diffSec > 0) {
        setText(DOM.hudTimeDiff, "+" + diffSec.toFixed(3));
        DOM.hudTimeDiff.style.color = "#f87171";
      } else {
        setText(DOM.hudTimeDiff, "+0.000");
        DOM.hudTimeDiff.style.color = "#f4f4f5";
      }
    }
  }

  function setAnchorLapTime(lapTime) {
    anchorBaseLapTime = Math.max(0, Number(lapTime) || 0);
    anchorBaseTimestamp = Date.now();
  }

  function triggerLapCompleteFreeze(lastLapSec) {
    if (typeof lastLapSec !== "number" || lastLapSec <= 0) return;
    freezeUntilTimestamp = Date.now() + 1500;
    freezeLapTimeDisplay = window.HUD.formatHudLapTime(lastLapSec, false);
    var DOM = window.HUD.DOM;
    if (DOM && DOM.hudCurrentLaptime) {
      DOM.hudCurrentLaptime.classList.add("lap-freeze");
      setText(DOM.hudCurrentLaptime, freezeLapTimeDisplay);
    }
  }

  function stopLiveLapTimer() {
    if (liveTimerRafId) {
      cancelAnimationFrame(liveTimerRafId);
      liveTimerRafId = null;
    }
  }

  function initLiveLapTimer() {
    stopLiveLapTimer();

    function tick() {
      var DOM = window.HUD.DOM;
      var state = window.HUD.state;
      if (DOM && DOM.hudCurrentLaptime) {
        var now = Date.now();
        if (now < freezeUntilTimestamp && freezeLapTimeDisplay) {
          setText(DOM.hudCurrentLaptime, freezeLapTimeDisplay);
        } else {
          if (freezeUntilTimestamp > 0) {
            freezeUntilTimestamp = 0;
            freezeLapTimeDisplay = "";
            DOM.hudCurrentLaptime.classList.remove("lap-freeze");
          }
          if (state && state.telemetry && state.telemetry.lapRunning) {
            var liveTime = Math.max(0, anchorBaseLapTime + (now - anchorBaseTimestamp) / 1000);
            setText(DOM.hudCurrentLaptime, window.HUD.formatHudLapTime(liveTime, true));
          } else {
            setText(DOM.hudCurrentLaptime, "--:--.---");
          }
        }
      }
      liveTimerRafId = requestAnimationFrame(tick);
    }

    liveTimerRafId = requestAnimationFrame(tick);
  }

  window.HUD.gauges = {
    updateSpeedometerDOM: updateSpeedometerDOM,
    updateTelemetryDOM: updateTelemetryDOM,
    setAnchorLapTime: setAnchorLapTime,
    triggerLapCompleteFreeze: triggerLapCompleteFreeze,
    initLiveLapTimer: initLiveLapTimer,
    stopLiveLapTimer: stopLiveLapTimer,
    resetGaugesState: resetGaugesState,
    resetTelemetryState: resetTelemetryState,
  };
})(window);
