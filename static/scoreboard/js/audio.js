(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var audioCtx = null;
  var pendingSecondToneTimer = null;
  var lastAlertFlag = "";
  var lastAlertTime = 0;
  var ALERT_DEBOUNCE_MS = 2500;

  function isMuted() {
    try {
      var s = window.location.search || "";
      return s.indexOf("sound=0") !== -1 || s.indexOf("mute=1") !== -1;
    } catch (e) {
      return false;
    }
  }

  function cancelPendingTone() {
    if (pendingSecondToneTimer) {
      clearTimeout(pendingSecondToneTimer);
      pendingSecondToneTimer = null;
    }
  }

  function playSound(freq, duration, type) {
    if (isMuted()) return;
    try {
      var AudioClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioClass) return;
      if (!audioCtx || audioCtx.state === "closed") audioCtx = new AudioClass();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});

      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.onended = function () {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {}
  }

  function playFlagAlertSound(flag) {
    if (isMuted() || !flag || flag === "none") return;

    var now = Date.now();
    // Prevent repeated chime triggers for same flag within 2.5s or any alert within 1s
    if (flag === lastAlertFlag && (now - lastAlertTime) < ALERT_DEBOUNCE_MS) {
      return;
    }
    if ((now - lastAlertTime) < 1000) {
      return;
    }

    lastAlertFlag = flag;
    lastAlertTime = now;
    cancelPendingTone();

    if (flag === "red") {
      playSound(330, 0.4, "sawtooth");
    } else if (flag === "sc" || flag === "yellow") {
      playSound(440, 0.25, "sine");
      pendingSecondToneTimer = setTimeout(function () {
        pendingSecondToneTimer = null;
        playSound(440, 0.25, "sine");
      }, 280);
    } else if (flag === "green") {
      playSound(523, 0.2, "sine");
      pendingSecondToneTimer = setTimeout(function () {
        pendingSecondToneTimer = null;
        playSound(659, 0.3, "sine");
      }, 180);
    } else if (flag === "checkered") {
      playSound(587, 0.2, "triangle");
      pendingSecondToneTimer = setTimeout(function () {
        pendingSecondToneTimer = null;
        playSound(880, 0.35, "triangle");
      }, 180);
    } else if (flag === "formation") {
      playSound(523, 0.2, "sine");
      pendingSecondToneTimer = setTimeout(function () {
        pendingSecondToneTimer = null;
        playSound(392, 0.3, "sine");
      }, 180);
    }
  }

  window.Scoreboard.audio = {
    playSound: playSound,
    playFlagAlertSound: playFlagAlertSound,
    cancelPendingTone: cancelPendingTone,
    isMuted: isMuted,
  };

})(window);
