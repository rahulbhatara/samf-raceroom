/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: Gauges & Direct DOM Updater
 * CEF Compatible (Solid Hex / RGBA / Hardware-Accelerated 60 FPS)
 * ============================================================================
 */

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

  function resetGaugesState() {
    prevHealth = null;
    prevGear = null;
    if (window.HUD.DOM && window.HUD.DOM.healthIconWrap) {
      window.HUD.DOM.healthIconWrap.classList.remove("animate-impact-shake");
    }
    if (window.HUD.DOM && window.HUD.DOM.gearDisplay) {
      window.HUD.DOM.gearDisplay.classList.remove("animate-gear-punch");
    }
  }

  function updateSpeedometerDOM() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;
    var g = state.gauge;
    var unit = state.speedUnit;

    // 1. Gear Readout with Dynamic Punch Animation
    if (DOM.gearDisplay) {
      var currentGearStr = g.gear === 0 ? "N" : g.gear === -1 ? "R" : String(g.gear);
      if (DOM.gearDisplay.textContent !== currentGearStr) {
        DOM.gearDisplay.textContent = currentGearStr;
      }
      if (prevGear !== null && prevGear !== g.gear) {
        DOM.gearDisplay.classList.remove("animate-gear-punch");
        // Force reflow for CEF animation restart
        void DOM.gearDisplay.offsetWidth;
        DOM.gearDisplay.classList.add("animate-gear-punch");
      }
      prevGear = g.gear;
    }

    // 2. Speed Readout & Unit Label
    if (DOM.speedDisplay) {
      DOM.speedDisplay.textContent = String(window.HUD.toDisplaySpeed(g.speed, "mph"));
    }
    if (DOM.speedUnitLabel) {
      DOM.speedUnitLabel.textContent = "MPH";
    }

    // 3. F1 RPM Shift Lights (15 LEDs with Jewel Gloss Bloom)
    var activeLeds = Math.round(g.rpm * 15);
    var isRedline = g.rpm >= 0.92;

    if (DOM.rpmSection) {
      if (isRedline) {
        DOM.rpmSection.classList.add("animate-shift-blink");
      } else {
        DOM.rpmSection.classList.remove("animate-shift-blink");
      }
    }

    if (DOM.rpmLeds && DOM.rpmLeds.length === 15) {
      for (var i = 0; i < 15; i++) {
        var led = DOM.rpmLeds[i];
        var isLit = i < activeLeds;
        if (i < 5) {
          led.className = "rpm-led " + (isLit ? "led-green-on" : "led-green-off");
        } else if (i < 10) {
          led.className = "rpm-led " + (isLit ? "led-red-on" : "led-red-off");
        } else {
          led.className = "rpm-led " + (isLit ? "led-blue-on" : "led-blue-off");
        }
      }
    }

    // 4. Fuel Cell (10-Segment Angled Micro-Blocks)
    var fuelPct = Math.round(g.fuel * 100);
    var fuelColor = fuelPct <= 15 ? "#ef4444" : fuelPct <= 35 ? "#f59e0b" : "#22c55e";
    var fuelSegClass = fuelPct <= 15 ? "active-red" : fuelPct <= 35 ? "active-amber" : "active-green";
    var activeFuelSegs = Math.round((fuelPct / 100) * 10);

    // Update 10 Segment Elements
    if (DOM.fuelSegments && DOM.fuelSegments.length === 10) {
      for (var f = 0; f < 10; f++) {
        var fSeg = DOM.fuelSegments[f];
        if (f < activeFuelSegs) {
          fSeg.className = "seg " + fuelSegClass;
        } else {
          fSeg.className = "seg";
        }
      }
    }

    if (DOM.fuelFill) {
      DOM.fuelFill.style.width = fuelPct + "%";
      DOM.fuelFill.style.backgroundColor = fuelColor;
    }
    if (DOM.fuelText) {
      DOM.fuelText.textContent = fuelPct + "%";
    }
    if (DOM.fuelIconWrap) {
      var fuelSvg = DOM.fuelIconWrap.querySelector("svg");
      if (fuelSvg) {
        fuelSvg.setAttribute("stroke", fuelColor);
      }
      if (fuelPct <= 15) {
        DOM.fuelIconWrap.classList.add("animate-hazard-pulse");
      } else {
        DOM.fuelIconWrap.classList.remove("animate-hazard-pulse");
      }
    }

    // 5. Car Integrity / Health (10-Segment Angled Micro-Blocks + Impact Shake)
    var healthPct = Math.round(g.health * 100);
    var healthColor = healthPct <= 30 ? "#ef4444" : healthPct <= 60 ? "#f59e0b" : "#22c55e";
    var healthSegClass = healthPct <= 30 ? "active-red" : healthPct <= 60 ? "active-amber" : "active-green";
    var activeHealthSegs = Math.round((healthPct / 100) * 10);

    // Detect sudden impact / health drop (only if baseline was previously established)
    if (g.health <= 0) {
      // Driver exited vehicle or ped on foot
      prevHealth = null;
      prevGear = null;
      if (DOM.healthIconWrap) {
        DOM.healthIconWrap.classList.remove("animate-impact-shake");
      }
    } else {
      if (prevHealth !== null && (prevHealth - g.health) >= 0.08 && DOM.healthIconWrap) {
        DOM.healthIconWrap.classList.remove("animate-impact-shake");
        void DOM.healthIconWrap.offsetWidth;
        DOM.healthIconWrap.classList.add("animate-impact-shake");
      }
      prevHealth = g.health;
    }

    // Update 10 Segment Elements
    if (DOM.healthSegments && DOM.healthSegments.length === 10) {
      for (var h = 0; h < 10; h++) {
        var hSeg = DOM.healthSegments[h];
        if (h < activeHealthSegs) {
          hSeg.className = "seg " + healthSegClass;
        } else {
          hSeg.className = "seg";
        }
      }
    }

    if (DOM.healthFill) {
      DOM.healthFill.style.width = healthPct + "%";
      DOM.healthFill.style.backgroundColor = healthColor;
    }
    if (DOM.healthText) {
      DOM.healthText.textContent = healthPct + "%";
    }
    if (DOM.healthIconWrap) {
      var healthSvg = DOM.healthIconWrap.querySelector("svg");
      if (healthSvg) {
        healthSvg.setAttribute("fill", healthColor);
      }
      if (healthPct <= 30) {
        DOM.healthIconWrap.classList.add("animate-hazard-pulse");
      } else {
        DOM.healthIconWrap.classList.remove("animate-hazard-pulse");
      }
    }

    // 6. Power Unit (PU Engine) Icon
    if (DOM.engineContainer) {
      DOM.engineContainer.title = "Power Unit: " + (g.engine ? "On" : "Off");
      var engineSvg = DOM.engineContainer.querySelector("svg");
      if (engineSvg) {
        engineSvg.setAttribute("stroke", g.engine ? "#22c55e" : "#ef4444");
        var engInner = engineSvg.querySelector("circle:last-child");
        if (engInner) {
          engInner.setAttribute("fill", g.engine ? "#22c55e" : "#ef4444");
        }
      }
    }
    if (DOM.engineStatus) {
      DOM.engineStatus.textContent = g.engine ? "On" : "Off";
    }

    // 7. 6-Point Harness (Seatbelt) Icon
    if (DOM.seatbeltsContainer) {
      DOM.seatbeltsContainer.title = "Harness: " + (g.seatbelts ? "Secured" : "Unbuckled");
      var seatbeltsSvg = DOM.seatbeltsContainer.querySelector("svg");
      if (seatbeltsSvg) {
        seatbeltsSvg.setAttribute("stroke", g.seatbelts ? "#22c55e" : "#f59e0b");
        var sbBuckle = seatbeltsSvg.querySelector("circle");
        if (sbBuckle) {
          sbBuckle.setAttribute("fill", g.seatbelts ? "#16a34a" : "#3f3f46");
        }
      }
      // Dims out when buckled to keep screen clean
      DOM.seatbeltsContainer.style.opacity = g.seatbelts ? "0.35" : "1.0";
      if (!g.seatbelts) {
        DOM.seatbeltsContainer.classList.add("animate-hazard-pulse");
      } else {
        DOM.seatbeltsContainer.classList.remove("animate-hazard-pulse");
      }
    }
    if (DOM.seatbeltsStatus) {
      DOM.seatbeltsStatus.textContent = g.seatbelts ? "On" : "Off";
    }

    // 8. Headlights Icon
    if (DOM.headlightsContainer) {
      var hlText = g.headlights === 2 ? "High" : g.headlights === 1 ? "On" : "Off";
      DOM.headlightsContainer.title = "Beam: " + hlText;
      var hlColor = g.headlights === 2 ? "#38bdf8" : g.headlights === 1 ? "#22c55e" : "#71717a";
      var hlSvg = DOM.headlightsContainer.querySelector("svg");
      if (hlSvg) {
        hlSvg.setAttribute("stroke", hlColor);
      }
      DOM.headlightsContainer.style.opacity = g.headlights > 0 ? "1.0" : "0.45";
    }
    if (DOM.headlightsStatus) {
      DOM.headlightsStatus.textContent = g.headlights === 2 ? "High" : g.headlights === 1 ? "On" : "Off";
    }

    // 9. Dynamic Chevron Turn Indicators
    if (DOM.indicatorLeft) {
      if (g.leftIndicator) {
        DOM.indicatorLeft.classList.add("on", "animate-blink-indicator");
      } else {
        DOM.indicatorLeft.classList.remove("on", "animate-blink-indicator");
      }
      var lSvg = DOM.indicatorLeft.querySelector("svg");
      if (lSvg) lSvg.setAttribute("stroke", g.leftIndicator ? "#f59e0b" : "#52525b");
    }
    if (DOM.indicatorRight) {
      if (g.rightIndicator) {
        DOM.indicatorRight.classList.add("on", "animate-blink-indicator");
      } else {
        DOM.indicatorRight.classList.remove("on", "animate-blink-indicator");
      }
      var rSvg = DOM.indicatorRight.querySelector("svg");
      if (rSvg) rSvg.setAttribute("stroke", g.rightIndicator ? "#f59e0b" : "#52525b");
    }

    // 10. Odometer
    if (DOM.odometer) {
      DOM.odometer.textContent = Math.round(g.odometer * 1609.34) + " m";
    }

    // Update alert engine if pit mode changed
    if (g.inPit !== prevPitState || g.pitSpeedWarning !== prevPitWarning) {
      prevPitState = g.inPit;
      prevPitWarning = g.pitSpeedWarning;
      if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
        window.HUD.alerts.updateDockedAlerts();
      }
    }
  }

  function updateTelemetryDOM() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;
    var t = state.telemetry;

    if (DOM.hudLastLap) DOM.hudLastLap.textContent = window.HUD.formatHudLapTime(t.lastLapTime);
    if (DOM.hudBestLap) DOM.hudBestLap.textContent = window.HUD.formatHudLapTime(t.bestLap);

    // Position Readout & Coloring
    if (DOM.hudPosition) {
      var isEndurance = t.mode === "endurance" && t.classPosition != null && t.classPosition > 0;
      var displayPos = isEndurance ? t.classPosition : t.position;

      if (displayPos > 0) {
        var prefix = "P";
        if (isEndurance && t.carClass) {
          var cNorm = t.carClass.toUpperCase().replace(/[\s_-]+/g, "");
          if (cNorm.indexOf("HYPER") !== -1 || cNorm === "HY") prefix = "HY";
          else if (cNorm.indexOf("GTPRO") !== -1 || cNorm.indexOf("GTE") !== -1) prefix = "PRO";
          else if (cNorm.indexOf("GT4") !== -1) prefix = "GT4";
          else if (cNorm.indexOf("GT3") !== -1 || cNorm.indexOf("LMGT3") !== -1) prefix = "GT";
          else if (cNorm.indexOf("LMP2") !== -1 || cNorm === "P2") prefix = "P2";
          else prefix = t.carClass.substring(0, 3).toUpperCase();
        }
        DOM.hudPosition.textContent = prefix + displayPos;
        DOM.hudPosition.style.color =
          displayPos === 1 ? "#fbbf24" : displayPos === 2 ? "#e2e8f0" : displayPos === 3 ? "#d97706" : "#94a3b8";
        if (isEndurance && t.carClass) {
          DOM.hudPosition.title = t.carClass + " P" + displayPos + " (Overall P" + t.position + ")";
        }
      } else {
        DOM.hudPosition.textContent = "--";
        DOM.hudPosition.style.color = "#71717a";
      }
    }

    // Lap Counter with Bump Animation on Lap Increment
    if (DOM.hudLapCounter) {
      var lapStr = t.totalLaps > 0 ? t.currentLap + "/" + t.totalLaps : "L" + t.currentLap;
      DOM.hudLapCounter.textContent = lapStr;
      if (prevLap > 0 && t.currentLap > prevLap) {
        DOM.hudLapCounter.classList.remove("animate-lap-bump");
        void DOM.hudLapCounter.offsetWidth;
        DOM.hudLapCounter.classList.add("animate-lap-bump");
      }
      prevLap = t.currentLap;
    }

    // Race Delta Timing (Color-Coded: Gold Leader, Green Faster, Red Slower)
    if (DOM.hudTimeDiff) {
      var isLeader = (t.mode === "endurance" && t.classPosition != null)
        ? (t.classPosition === 1)
        : (t.position === 1);

      var effectiveGap = (t.mode === "endurance" && t.classGap != null)
        ? t.classGap
        : t.timeDiff;

      if (isLeader) {
        DOM.hudTimeDiff.textContent = "LEADER";
        DOM.hudTimeDiff.style.color = "#fbbf24";
      } else if (effectiveGap !== 0) {
        var rawGap = Number(effectiveGap) || 0;
        // Handle legacy millisecond payloads if absolute value > 100
        var diffSec = Math.abs(rawGap) > 100 ? (rawGap / 1000) : rawGap;
        if (diffSec < 0) {
          DOM.hudTimeDiff.textContent = diffSec.toFixed(3);
          DOM.hudTimeDiff.style.color = "#22c55e"; // Gaining - Green
        } else {
          DOM.hudTimeDiff.textContent = "+" + diffSec.toFixed(3);
          DOM.hudTimeDiff.style.color = "#f87171"; // Losing - Red
        }
      } else {
        DOM.hudTimeDiff.textContent = "+0.000";
        DOM.hudTimeDiff.style.color = "#f4f4f5";
      }
    }
  }

  function setAnchorLapTime(lapTime) {
    anchorBaseLapTime = lapTime;
    anchorBaseTimestamp = Date.now();
  }

  function triggerLapCompleteFreeze(lastLapSec) {
    if (typeof lastLapSec !== "number" || lastLapSec <= 0) return;
    freezeUntilTimestamp = Date.now() + 1500;
    freezeLapTimeDisplay = window.HUD.formatHudLapTime(lastLapSec);
    var DOM = window.HUD.DOM;
    if (DOM && DOM.hudCurrentLaptime) {
      DOM.hudCurrentLaptime.classList.add("lap-freeze");
    }
  }

  function initLiveLapTimer() {
    if (liveTimerRafId) cancelAnimationFrame(liveTimerRafId);

    function tick() {
      var DOM = window.HUD.DOM;
      var state = window.HUD.state;
      if (DOM && DOM.hudCurrentLaptime) {
        var now = Date.now();
        if (now < freezeUntilTimestamp && freezeLapTimeDisplay) {
          DOM.hudCurrentLaptime.textContent = freezeLapTimeDisplay;
        } else {
          if (freezeUntilTimestamp > 0) {
            freezeUntilTimestamp = 0;
            freezeLapTimeDisplay = "";
            DOM.hudCurrentLaptime.classList.remove("lap-freeze");
          }
          if (state && state.telemetry && state.telemetry.lapRunning) {
            var elapsed = (now - anchorBaseTimestamp) / 1000;
            var liveTime = anchorBaseLapTime + elapsed;
            DOM.hudCurrentLaptime.textContent = window.HUD.formatHudLapTime(Math.max(0, liveTime));
          } else {
            DOM.hudCurrentLaptime.textContent = "--:--.---";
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
    resetGaugesState: resetGaugesState,
  };

})(window);
