/**
 * ============================================================================
 * SAMC RaceRoom - Scoreboard: Dynamic Banners Engine
 * ============================================================================
 * Flags, qualifying return-to-pit banners, laps-left milestones & SVG fallbacks.
 */

(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var lastBannerSignature = "";
  var bannerExitTimer = null;
  var cachedFallbackSvgText = null;
  var isFetchingFallbackSvg = false;

  function escapeAttr(s) {
    if (window.Scoreboard.renderHelpers && window.Scoreboard.renderHelpers.escapeAttr) {
      return window.Scoreboard.renderHelpers.escapeAttr(s);
    }
    if (window.Scoreboard.escapeAttr) return window.Scoreboard.escapeAttr(s);
    if (s == null) return "";
    return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function updatePanelFlagClass() {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.panel) return;

    var f = state.activeFlagState;
    var effectiveFlag = (state.mode === "endurance" && f === "blue") ? "none" : f;

    DOM.panel.className =
      (state.mode === "endurance" ? "panel-endurance " : "") +
      (effectiveFlag === "red" ? "panel-flag-red" :
       effectiveFlag === "blue" ? "panel-flag-blue" :
       effectiveFlag === "yellow" ? "panel-flag-yellow" :
       effectiveFlag === "green" ? "panel-flag-green" :
       effectiveFlag === "sc" ? "panel-flag-sc" :
       effectiveFlag === "sc_ending" ? "panel-flag-sc-ending" :
       effectiveFlag === "checkered" ? "panel-flag-checkered" :
       effectiveFlag === "formation" ? "panel-flag-formation" :
       state.isLapsLeftBannerVisible ? "panel-flag-laps" : "");
  }

  function layoutBanners() {
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.banners) return;
    var stackEl = DOM.banners.querySelector(".sb-banner-stack");
    var targetH = stackEl ? stackEl.offsetHeight : 0;
    DOM.banners.style.height = targetH + "px";
    if (window.Scoreboard.autoScale) {
      window.Scoreboard.autoScale.requestRecalculate();
    }
  }

  function getFallbackBannerUrl() {
    var icons = window.Scoreboard.CDN_ICONS || {};
    return icons.EVENT_BANNER || "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/zancudo_3hours_banner.svg";
  }

  function stripSvgBackground(svgText) {
    var out = String(svgText || "");
    out = out.replace(/<(rect|path)\b[^>]*fill="#ffffff"[^>]*>(?:<\/\1>)?/gi, "");
    out = out.replace(/<(rect|path)\b[^>]*fill='#ffffff'[^>]*>(?:<\/\1>)?/gi, "");
    out = out.replace(/<(rect|path)\b[^>]*fill="white"[^>]*>(?:<\/\1>)?/gi, "");
    out = out.replace(/<(rect|path)\b[^>]*fill='white'[^>]*>(?:<\/\1>)?/gi, "");
    return out;
  }

  function injectFallbackSvg(container, svgText) {
    if (!container) return false;
    container.innerHTML = stripSvgBackground(svgText);
    var svg = container.querySelector ? container.querySelector("svg") : null;
    if (!svg) return false;
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.setAttribute("width", "100%");
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.style.display = "block";
    svg.style.width = "100%";
    svg.style.height = "auto";
    svg.style.background = "transparent";
    return true;
  }

  function renderFallbackImg(container, url) {
    container.innerHTML =
      '<img src="' + escapeAttr(url) + '" alt="EVENT BANNER" onload="window.Scoreboard.refreshBannerHeight && window.Scoreboard.refreshBannerHeight()" onerror="this.parentNode.style.display=\'none\';if(document.getElementById(\'sb-banners\'))document.getElementById(\'sb-banners\').style.height=\'0px\';if(window.Scoreboard.autoScale)window.Scoreboard.autoScale.requestRecalculate();">';
    layoutBanners();
  }

  function renderFallbackBanner() {
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.banners) return;
    var url = getFallbackBannerUrl();

    DOM.banners.innerHTML = '<div class="sb-banner-stack">' +
      '<div class="sb-banner-row sb-banner-fallback" data-fallback-banner></div>' +
    '</div>';
    var holder = DOM.banners.querySelector("[data-fallback-banner]");
    layoutBanners();

    // If SVG content is already cached in memory, directly inject without network overhead
    if (cachedFallbackSvgText && holder) {
      if (injectFallbackSvg(holder, cachedFallbackSvgText)) {
        layoutBanners();
        return;
      }
    }

    function isHolderAttached(el) {
      return Boolean(el && (el.isConnected !== false && (el.isConnected || (el.ownerDocument && el.ownerDocument.body && el.ownerDocument.body.contains(el)))));
    }

    if (typeof fetch === "function" && holder && !isFetchingFallbackSvg) {
      isFetchingFallbackSvg = true;
      fetch(url, { cache: "force-cache" })
        .then(function (res) {
          if (!res || !res.ok) throw new Error("banner fetch failed");
          return res.text();
        })
        .then(function (text) {
          isFetchingFallbackSvg = false;
          cachedFallbackSvgText = text;
          if (isHolderAttached(holder) && injectFallbackSvg(holder, text)) {
            layoutBanners();
          } else if (isHolderAttached(holder)) {
            renderFallbackImg(holder, url);
          }
        })
        .catch(function () {
          isFetchingFallbackSvg = false;
          if (holder && isHolderAttached(holder)) renderFallbackImg(holder, url);
        });
    } else if (holder) {
      renderFallbackImg(holder, url);
    }
  }

  function renderBanners() {
    var state = window.Scoreboard.state;
    var DOM = window.Scoreboard.DOM;
    if (!DOM || !DOM.banners) return;

    updatePanelFlagClass();

    var f = state.activeFlagState;
    var isFlagActive = f !== "none" && !(state.mode === "endurance" && f === "blue");
    var qPhase = (state.qualifyingData && state.qualifyingData.phase) || "session";
    var isReturnToPit = (state.mode === "qualifying" && qPhase === "return_to_pit");

    var sig = isFlagActive ? (f + ":" + (state.activeSectorsText || "")) :
      (isReturnToPit ? "qualifying:return_to_pit" :
      (state.isLapsLeftBannerVisible ? ("laps:" + state.lapsLeftMilestone + ":" + state.milestoneUnit) : "none"));

    if (sig === "none") {
      sig = "fallback";
    }

    if (sig === lastBannerSignature) {
      return;
    }
    lastBannerSignature = sig;

    if (bannerExitTimer) {
      clearTimeout(bannerExitTimer);
      bannerExitTimer = null;
    }

    if (sig === "fallback") {
      var currentRows = DOM.banners.querySelectorAll(".sb-banner-row:not(.sb-banner-fallback)");
      if (currentRows.length > 0) {
        currentRows.forEach(function (r) {
          r.classList.add("banner-exit");
        });
        bannerExitTimer = setTimeout(function () {
          bannerExitTimer = null;
          if (lastBannerSignature === "fallback") {
            renderFallbackBanner();
          }
        }, 180);
        return;
      }
      renderFallbackBanner();
      return;
    }

    var html = '<div class="sb-banner-stack">';

    // Return to Pit in Qualifying
    if (isReturnToPit && !isFlagActive) {
      html += '<div class="sb-banner-row sb-banner-yellow">' +
        '<span class="sb-banner-title">RETURN TO PIT</span>' +
        '<span class="sb-banner-sub">ENTER PIT LANE WITHIN 3 MINUTES</span>' +
      '</div>';
    }

    // Laps Left / Final Lap / Endurance time milestone banner
    if (state.isLapsLeftBannerVisible && !isFlagActive && state.mode !== "qualifying") {
      if (state.lapsLeftMilestone === 1) {
        html += '<div class="sb-banner-row sb-banner-laps">' +
          '<span class="sb-banner-final-lap">FINAL LAP</span>' +
        '</div>';
      } else if (state.milestoneUnit === "MIN" && state.lapsLeftMilestone > 0) {
        html += '<div class="sb-banner-row sb-banner-laps sb-banner-milestone-time sb-banner-inline">' +
          '<span class="sb-banner-big">' + state.lapsLeftMilestone + '</span>' +
          '<div class="sb-banner-unit">' +
            '<span>MINUTES</span>' +
            '<span>REMAINING</span>' +
          '</div>' +
        '</div>';
      } else if (state.lapsLeftMilestone && state.lapsLeftMilestone > 0) {
        html += '<div class="sb-banner-row sb-banner-laps sb-banner-inline">' +
          '<span class="sb-banner-big">' + state.lapsLeftMilestone + '</span>' +
          '<div class="sb-banner-unit">' +
            '<span>' + (state.milestoneUnit || "LAPS") + '</span>' +
            '<span>TO GO</span>' +
          '</div>' +
        '</div>';
      }
    }

    // Flag Banners
    if (isFlagActive) {
      if (f === "red") {
        html += '<div class="sb-banner-row sb-banner-red">' +
          '<span class="sb-banner-title">RED FLAG</span>' +
          '<span class="sb-banner-sub">SESSION SUSPENDED</span>' +
        '</div>';
      } else if (f === "checkered") {
        html += '<div class="sb-banner-row sb-banner-checkered bg-checkered-pattern">' +
          '<span class="sb-banner-title">CHECKERED FLAG</span>' +
          '<span class="sb-banner-sub">SESSION ENDED</span>' +
        '</div>';
      } else if (f === "sc") {
        html += '<div class="sb-banner-row sb-banner-sc">' +
          '<span class="sb-banner-title">SAFETY CAR</span>' +
          '<span class="sb-banner-sub">DEPLOYED</span>' +
        '</div>';
      } else if (f === "sc_ending") {
        html += '<div class="sb-banner-row sb-banner-sc-ending">' +
          '<span class="sb-banner-title">SAFETY CAR IN THIS LAP</span>' +
          '<span class="sb-banner-sub">PREPARE TO RACE</span>' +
        '</div>';
      } else if (f === "yellow") {
        var secText = state.activeSectorsText ? " - " + state.activeSectorsText : "";
        html += '<div class="sb-banner-row sb-banner-yellow">' +
          '<span class="sb-banner-title">YELLOW FLAG' + secText + '</span>' +
          '<span class="sb-banner-sub">NO OVERTAKING</span>' +
        '</div>';
      } else if (f === "green") {
        html += '<div class="sb-banner-row sb-banner-green">' +
          '<span class="sb-banner-title">TRACK CLEAR</span>' +
          '<span class="sb-banner-sub">GREEN FLAG</span>' +
        '</div>';
      } else if (f === "blue") {
        html += '<div class="sb-banner-row sb-banner-blue">' +
          '<span class="sb-banner-title">BLUE FLAG</span>' +
          '<span class="sb-banner-sub">YIELD TO LEADER</span>' +
        '</div>';
      } else if (f === "formation") {
        html += '<div class="sb-banner-row sb-banner-formation">' +
          '<span class="sb-banner-title">FORMATION LAP</span>' +
          '<span class="sb-banner-sub">KEEP POSITION</span>' +
        '</div>';
      }
    }

    html += '</div>';
    DOM.banners.innerHTML = html;

    updatePanelFlagClass();
    layoutBanners();
  }

  window.Scoreboard.refreshBannerHeight = layoutBanners;

  window.Scoreboard.banners = {
    updatePanelFlagClass: updatePanelFlagClass,
    renderBanners: renderBanners,
    layoutBanners: layoutBanners,
    renderFallbackBanner: renderFallbackBanner,
    renderFallbackImg: renderFallbackImg,
    stripSvgBackground: stripSvgBackground,
    injectFallbackSvg: injectFallbackSvg,
    getFallbackBannerUrl: getFallbackBannerUrl,
  };

})(window);
