/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Decoupled Timer & Rolling Digit Ticker
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var timerState = {
    anchorBase: 0,
    anchorTs: 0,
    isCountdown: true,
    isRunning: false,
    intervalId: null,
  };

  function nowMs() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }

  function updateTimerTicker(container, timeStr) {
    if (!container) return;
    var str = String(timeStr || "00:00:00");
    if (container.getAttribute("data-time") === str) return;

    var parts = str.split(":");
    var segmented = container.querySelector(".sb-timer-segmented");

    if (!segmented || segmented.getAttribute("data-parts") !== String(parts.length)) {
      var colonHtml =
        '<span class="sb-time-colon"><span style="display:none">:</span>' +
        '<svg viewBox="0 0 8 26" width="6" height="20" class="sb-colon-svg">' +
          '<rect x="2" y="7" width="4" height="4" rx="1" fill="#ffffff"/>' +
          '<rect x="2" y="15" width="4" height="4" rx="1" fill="#ffffff"/>' +
        "</svg></span>";

      var html = '<div class="sb-timer-segmented" data-parts="' + parts.length + '">';
      for (var i = 0; i < parts.length; i++) {
        if (i > 0) html += colonHtml;
        html += '<div class="sb-time-block" data-idx="' + i + '"><span class="sb-time-val">' + parts[i] + "</span></div>";
      }
      html += "</div>";
      container.innerHTML = html;
      container.setAttribute("data-time", str);
      return;
    }

    container.setAttribute("data-time", str);
    var blocks = segmented.querySelectorAll(".sb-time-block");
    for (var b = 0; b < parts.length; b++) {
      var block = blocks[b];
      if (!block) continue;
      var currentVal = block.querySelector(".sb-time-val:not(.roll-out)");
      if (!currentVal) {
        block.innerHTML = '<span class="sb-time-val">' + parts[b] + "</span>";
        continue;
      }
      if (currentVal.textContent !== parts[b]) {
        (function (oldEl) {
          oldEl.classList.add("roll-out");
          setTimeout(function () {
            if (oldEl.parentNode) oldEl.parentNode.removeChild(oldEl);
          }, 250);
        })(currentVal);

        var newVal = document.createElement("span");
        newVal.className = "sb-time-val roll-in";
        newVal.textContent = parts[b];
        block.appendChild(newVal);
      }
    }
  }

  function updateTimerDisplay(sec) {
    var DOM = SB.DOM;
    if (!DOM || !DOM.timer) return;
    var state = SB.state;
    var isEndurance = (state && state.mode === "endurance") ||
      (document.body && document.body.getAttribute("data-mode") === "endurance") ||
      DOM.timer.classList.contains("endurance");
    var intSec = Math.floor(Math.max(0, sec));
    var formatted = SB.formatTime ? SB.formatTime(intSec, isEndurance || intSec >= 3600) : (isEndurance ? "00:00:00" : "00:00");
    updateTimerTicker(DOM.timer, formatted);
    DOM.timer.classList.toggle("endurance", isEndurance);
  }

  function startTimerTicker() {
    if (!timerState.isRunning || timerState.intervalId) return;
    timerState.intervalId = setInterval(tickTimer, 200);
  }

  function stopTimerTicker() {
    if (timerState.intervalId) {
      clearInterval(timerState.intervalId);
      timerState.intervalId = null;
    }
  }

  function computeCurrentSec(now) {
    var elapsed = timerState.isRunning ? ((now - timerState.anchorTs) / 1000) : 0;
    return timerState.isCountdown
      ? Math.max(0, timerState.anchorBase - elapsed)
      : timerState.anchorBase + elapsed;
  }

  function tickTimer() {
    if (!timerState.isRunning || timerState.anchorTs === 0) {
      stopTimerTicker();
      return;
    }
    var currentSec = computeCurrentSec(nowMs());
    if (SB.state) SB.state.sessionTimer = currentSec;
    updateTimerDisplay(currentSec);

    if (timerState.isCountdown && currentSec <= 0) {
      timerState.isRunning = false;
      stopTimerTicker();
    }
  }

  function syncTimer(serverSeconds, isCountdown, isRunning) {
    if (serverSeconds == null || isNaN(serverSeconds)) return;
    var now = nowMs();
    var sec = Math.max(0, Number(serverSeconds));
    var countdown = Boolean(isCountdown);
    var running = Boolean(isRunning);

    if (timerState.anchorTs === 0) {
      timerState.anchorBase = sec;
      timerState.anchorTs = now;
      timerState.isCountdown = countdown;
      timerState.isRunning = running;
      if (SB.state) SB.state.sessionTimer = sec;
      updateTimerDisplay(sec);
    } else {
      var drift = Math.abs(computeCurrentSec(now) - sec);
      if (drift > 1.2 || timerState.isRunning !== running || timerState.isCountdown !== countdown) {
        timerState.anchorBase = sec;
        timerState.anchorTs = now;
        timerState.isCountdown = countdown;
        timerState.isRunning = running;
        if (SB.state) SB.state.sessionTimer = sec;
        updateTimerDisplay(sec);
      } else {
        timerState.isRunning = running;
        timerState.isCountdown = countdown;
      }
    }

    if (timerState.isRunning) startTimerTicker();
    else stopTimerTicker();
  }

  function setTimerRunning(running) {
    var next = Boolean(running);
    var prev = timerState.isRunning;
    var now = nowMs();
    if (!next && prev) {
      var cur = computeCurrentSec(now);
      timerState.isRunning = false;
      timerState.anchorBase = cur;
      timerState.anchorTs = now;
      if (SB.state) SB.state.sessionTimer = cur;
      updateTimerDisplay(cur);
      stopTimerTicker();
    } else if (next && !prev) {
      timerState.isRunning = true;
      timerState.anchorTs = now;
      startTimerTicker();
    }
  }

  SB.timer = {
    sync: syncTimer,
    tick: tickTimer,
    setRunning: setTimerRunning,
    startTicker: startTimerTicker,
    stopTicker: stopTimerTicker,
    updateDisplay: updateTimerDisplay,
    updateTicker: updateTimerTicker,
  };
})(window);
