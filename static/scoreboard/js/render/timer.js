/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Timer & Ticker Engine
 * ============================================================================
 * High precision decoupled local ticker with segmented rolling digit animations.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  function updateTimerTicker(container, timeStr) {
    if (!container) return;
    var str = String(timeStr || "00:00:00");
    if (container.getAttribute("data-time") === str) return;
    var parts = str.split(":");
    var segmented = container.querySelector(".sb-timer-segmented");

    if (!segmented || segmented.getAttribute("data-parts") !== String(parts.length)) {
      var colonHtml = '<span class="sb-time-colon"><span style="display:none">:</span>' +
        '<svg viewBox="0 0 8 26" width="6" height="20" class="sb-colon-svg">' +
          '<rect x="2" y="7" width="4" height="4" rx="1" fill="#ffffff"/>' +
          '<rect x="2" y="15" width="4" height="4" rx="1" fill="#ffffff"/>' +
        '</svg></span>';

      var html = '<div class="sb-timer-segmented" data-parts="' + parts.length + '">';
      parts.forEach(function (part, idx) {
        if (idx > 0) html += colonHtml;
        html += '<div class="sb-time-block" data-idx="' + idx + '">' +
          '<span class="sb-time-val">' + part + '</span>' +
        '</div>';
      });
      html += '</div>';

      container.innerHTML = html;
      container.setAttribute("data-time", str);
      return;
    }

    container.setAttribute("data-time", str);
    var blocks = segmented.querySelectorAll(".sb-time-block");

    parts.forEach(function (part, idx) {
      var block = blocks[idx];
      if (!block) return;

      var currentVal = block.querySelector(".sb-time-val:not(.roll-out)");
      if (!currentVal) {
        block.innerHTML = '<span class="sb-time-val">' + part + '</span>';
        return;
      }

      if (currentVal.textContent !== part) {
        currentVal.classList.add("roll-out");
        setTimeout(function () {
          if (currentVal.parentNode) {
            currentVal.parentNode.removeChild(currentVal);
          }
        }, 250);

        var newVal = document.createElement("span");
        newVal.className = "sb-time-val roll-in";
        newVal.textContent = part;
        block.appendChild(newVal);
      }
    });
  }

  // ─── Local Ticker & Anchor Engine (Anti-Stutter Decoupled Sync) ────────────

  var timerState = {
    anchorBase: 0,
    anchorTs: 0,
    isCountdown: true,
    isRunning: false,
    intervalId: null,
  };

  function updateTimerDisplay(sec) {
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.timer) return;
    var state = window.Scoreboard.state;
    var isEndurance = state && (state.mode === "endurance" ||
                      (document.body && document.body.getAttribute("data-mode") === "endurance") ||
                      (DOM.timer && DOM.timer.classList.contains("endurance")));
    var intSec = Math.floor(Math.max(0, sec));
    var formatTime = window.Scoreboard.formatTime || function (s, fh) { return (fh ? "00:00:00" : "00:00"); };
    var formattedTime = formatTime(intSec, isEndurance || intSec >= 3600);
    updateTimerTicker(DOM.timer, formattedTime);
    if (isEndurance) DOM.timer.classList.add("endurance");
    else DOM.timer.classList.remove("endurance");
  }

  function tickTimer() {
    if (!timerState.isRunning || timerState.anchorTs === 0) return;
    var now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    var elapsed = (now - timerState.anchorTs) / 1000;
    var currentSec = timerState.isCountdown
      ? Math.max(0, timerState.anchorBase - elapsed)
      : timerState.anchorBase + elapsed;

    if (window.Scoreboard.state) {
      window.Scoreboard.state.sessionTimer = currentSec;
    }
    updateTimerDisplay(currentSec);

    if (timerState.isCountdown && currentSec <= 0) {
      timerState.isRunning = false;
      stopTimerTicker();
    }
  }

  function startTimerTicker() {
    if (timerState.intervalId) return;
    timerState.intervalId = setInterval(tickTimer, 200);
  }

  function stopTimerTicker() {
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
  }

  function syncTimer(serverSeconds, isCountdown, isRunning) {
    if (serverSeconds == null || isNaN(serverSeconds)) return;
    var now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    var sec = Number(serverSeconds);

    if (timerState.anchorTs === 0) {
      timerState.anchorBase = sec;
      timerState.anchorTs = now;
      timerState.isCountdown = Boolean(isCountdown);
      timerState.isRunning = Boolean(isRunning);
      if (window.Scoreboard.state) {
        window.Scoreboard.state.sessionTimer = sec;
      }
      updateTimerDisplay(sec);
      startTimerTicker();
      return;
    }

    var elapsed = timerState.isRunning ? ((now - timerState.anchorTs) / 1000) : 0;
    var currentEstimated = timerState.isCountdown
      ? Math.max(0, timerState.anchorBase - elapsed)
      : timerState.anchorBase + elapsed;
    var drift = Math.abs(currentEstimated - sec);

    // Only resynchronize anchor timestamp if drift is significant (> 1.2s)
    // or run/countdown state changed, preventing high-frequency packet stutter!
    if (drift > 1.2 || timerState.isRunning !== Boolean(isRunning) || timerState.isCountdown !== Boolean(isCountdown)) {
      timerState.anchorBase = sec;
      timerState.anchorTs = now;
      timerState.isCountdown = Boolean(isCountdown);
      timerState.isRunning = Boolean(isRunning);
      if (window.Scoreboard.state) {
        window.Scoreboard.state.sessionTimer = sec;
      }
      updateTimerDisplay(sec);
    } else {
      timerState.isRunning = Boolean(isRunning);
      timerState.isCountdown = Boolean(isCountdown);
    }

    startTimerTicker();
  }

  function setTimerRunning(running) {
    var wasRunning = timerState.isRunning;
    timerState.isRunning = Boolean(running);
    var now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    if (!timerState.isRunning && wasRunning) {
      var elapsed = (now - timerState.anchorTs) / 1000;
      var currentSec = timerState.isCountdown
        ? Math.max(0, timerState.anchorBase - elapsed)
        : timerState.anchorBase + elapsed;
      timerState.anchorBase = currentSec;
      timerState.anchorTs = now;
      if (window.Scoreboard.state) {
        window.Scoreboard.state.sessionTimer = currentSec;
      }
      updateTimerDisplay(currentSec);
    } else if (timerState.isRunning && !wasRunning) {
      timerState.anchorTs = now;
      startTimerTicker();
    }
  }

  window.Scoreboard.timer = {
    sync: syncTimer,
    tick: tickTimer,
    setRunning: setTimerRunning,
    startTicker: startTimerTicker,
    stopTicker: stopTimerTicker,
    updateDisplay: updateTimerDisplay,
    updateTicker: updateTimerTicker,
  };

})(window);
