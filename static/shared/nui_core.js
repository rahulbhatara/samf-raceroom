/* ==========================================================================
   SAMC RaceRoom - Shared FiveM NUI Primitives (Vanilla JS)
   ========================================================================== */
(function (global) {
  "use strict";

  var audioCtx = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isMuted() {
    try {
      var p = new URLSearchParams(global.location ? global.location.search : "");
      return (
        p.get("mute") === "1" ||
        p.get("muted") === "1" ||
        p.get("audio") === "0" ||
        p.get("sound") === "0" ||
        p.get("silent") === "1"
      );
    } catch (_) {
      return false;
    }
  }

  function getAudioContext() {
    var Ctx = global.AudioContext || global.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
      try { audioCtx.resume(); } catch (_) { /* autoplay policy */ }
    }
    return audioCtx;
  }

  function playTone(freq, durationSec, type, gainVol, delaySec) {
    if (isMuted()) return;
    try {
      var ctx = getAudioContext();
      if (!ctx) return;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var startAt = ctx.currentTime + (delaySec || 0);
      var dur = Math.max(0.02, durationSec || 0.12);
      var vol = gainVol != null ? gainVol : 0.12;

      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(vol, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = function () {
        try { osc.disconnect(); gain.disconnect(); } catch (_) { /* noop */ }
      };
      osc.start(startAt);
      osc.stop(startAt + dur + 0.01);
    } catch (_) {
      /* Audio playback optional in CEF */
    }
  }

  function wsUrl(pathAndQuery) {
    if (!global.location || !global.location.host) return "";
    var proto = global.location.protocol === "https:" ? "wss:" : "ws:";
    return proto + "//" + global.location.host + pathAndQuery;
  }

  function getTabId(storageKey, prefix) {
    var fallback = (prefix || "nui") + "-" + Math.random().toString(36).slice(2, 10);
    try {
      var existing = global.sessionStorage.getItem(storageKey);
      if (existing) return existing;
      global.sessionStorage.setItem(storageKey, fallback);
      return fallback;
    } catch (_) {
      return fallback;
    }
  }

  function isFiveM() {
    if (typeof global.GetParentResourceName === "function" || typeof global.invokeNative === "function") {
      return true;
    }
    var ua = (global.navigator && global.navigator.userAgent) || "";
    return /CitizenFX|CFX/i.test(ua);
  }

  function bindWindowBridge(bridge, fnNames, queueKey, readyKey, bridgeKey) {
    global[bridgeKey] = bridge;
    for (var i = 0; i < fnNames.length; i++) {
      var name = fnNames[i];
      if (typeof bridge[name] === "function") {
        global[name] = bridge[name];
      }
    }
    global[readyKey] = true;
    var queue = global[queueKey];
    if (Array.isArray(queue) && queue.length) {
      var pending = queue.slice();
      global[queueKey] = [];
      for (var j = 0; j < pending.length; j++) {
        var item = pending[j];
        if (item && typeof bridge[item.fn] === "function") {
          try {
            bridge[item.fn].apply(null, item.args || []);
          } catch (_) {
            /* isolate bad queued FiveM call */
          }
        }
      }
    }
  }

  global.NUI = {
    escapeHtml: escapeHtml,
    isMuted: isMuted,
    getAudioContext: getAudioContext,
    playTone: playTone,
    wsUrl: wsUrl,
    getTabId: getTabId,
    isFiveM: isFiveM,
    bindWindowBridge: bindWindowBridge
  };
})(window);
