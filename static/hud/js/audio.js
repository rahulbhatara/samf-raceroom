/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: Web Audio API Synthesizer
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var audioCtx = null;

  function getAudioContext() {
    try {
      if (!audioCtx || audioCtx.state === "closed") {
        var AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) audioCtx = new AudioContextClass();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(function () {});
      }
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function isMuted() {
    try {
      var s = window.location.search || "";
      return s.indexOf("sound=0") !== -1 || s.indexOf("mute=1") !== -1;
    } catch (e) {
      return false;
    }
  }

  function playTone(freq, duration, type) {
    if (isMuted()) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = function () {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch (e) {}
      };
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  }

  function playWarningBeep() {
    playTone(880, 0.18, "sine");
  }

  window.HUD.audio = {
    getContext: getAudioContext,
    playTone: playTone,
    playWarningBeep: playWarningBeep,
  };

})(window);
