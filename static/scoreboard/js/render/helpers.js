/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Render Helpers & DOM Utils
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var escapeHtml = window.Scoreboard.escapeHtml || function (s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  var escapeAttr = window.Scoreboard.escapeAttr || function (s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  };

  function hexToRgb(hex) {
    var h = String(hex || "").replace("#", "");
    if (h.length === 3) {
      h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return { r: 225, g: 6, b: 0 };
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  function rowGradientValue(teamColor) {
    var c = hexToRgb(teamColor);
    return "linear-gradient(90deg, " +
      "rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.70) 0%, " +
      "rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.45) 22%, " +
      "rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.16) 45%, " +
      "#15161b 78%)";
  }

  function applyRowGradient(rowEl, teamColor) {
    if (!rowEl) return;
    if (rowEl.getAttribute("data-team-color") !== teamColor) {
      rowEl.setAttribute("data-team-color", teamColor);
      rowEl.style.background = rowGradientValue(teamColor);
    }
  }

  function formatGapSec(secs) {
    if (secs == null || isNaN(secs) || secs <= 0) return "+0.0s";
    var rounded = Math.round(Number(secs) * 10) / 10;
    if (rounded >= 60) {
      var m = Math.floor(rounded / 60);
      var rem = (rounded % 60).toFixed(1);
      if (Number(rem) >= 60) {
        m += 1;
        rem = "0.0";
      }
      return "+" + m + ":" + (Number(rem) < 10 ? "0" : "") + rem;
    }
    return "+" + rounded.toFixed(1) + "s";
  }

  function safePos(p) {
    var n = Number(p);
    return (!isNaN(n) && n > 0) ? n : 999999;
  }

  window.Scoreboard.escapeHtml = escapeHtml;
  window.Scoreboard.escapeAttr = escapeAttr;
  window.Scoreboard.rowGradientValue = rowGradientValue;

  window.Scoreboard.renderHelpers = {
    escapeHtml: escapeHtml,
    escapeAttr: escapeAttr,
    hexToRgb: hexToRgb,
    rowGradientValue: rowGradientValue,
    applyRowGradient: applyRowGradient,
    formatGapSec: formatGapSec,
    safePos: safePos,
  };

})(window);
