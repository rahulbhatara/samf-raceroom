/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Dynamic Banners Engine
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var lastBannerSignature = "";
  var bannerExitTimer = null;
  var cachedFallbackSvgText = null;
  var fallbackFetchPromise = null;

  function esc(s) {
    return SB.escapeHtml ? SB.escapeHtml(s) : String(s == null ? "" : s);
  }

  function cleanup() {
    if (bannerExitTimer) {
      clearTimeout(bannerExitTimer);
      bannerExitTimer = null;
    }
  }

  function updatePanelFlagClass() {
    var state = SB.state;
    var DOM = SB.DOM;
    if (!DOM || !DOM.panel) return;

    var f = state.activeFlagState;
    var effectiveFlag = (state.mode === "endurance" && f === "blue") ? "none" : f;
    var flagMap = {
      red: "panel-flag-red",
      blue: "panel-flag-blue",
      yellow: "panel-flag-yellow",
      green: "panel-flag-green",
      sc: "panel-flag-sc",
      sc_ending: "panel-flag-sc-ending",
      checkered: "panel-flag-checkered",
      formation: "panel-flag-formation",
    };
    var flagCls = flagMap[effectiveFlag] || (state.isLapsLeftBannerVisible ? "panel-flag-laps" : "");
    var nextCls = (state.mode === "endurance" ? "panel-endurance " : "") + flagCls;
    if (DOM.panel.className !== nextCls) DOM.panel.className = nextCls;
  }

  function layoutBanners() {
    var DOM = SB.DOM;
    if (!DOM || !DOM.banners) return;
    var stackEl = DOM.banners.querySelector(".sb-banner-stack");
    DOM.banners.style.height = (stackEl ? stackEl.offsetHeight : 0) + "px";
    if (SB.autoScale) SB.autoScale.requestRecalculate();
  }

  function getFallbackBannerUrl() {
    var icons = SB.CDN_ICONS || {};
    return icons.EVENT_BANNER || "https://cdn.jsdelivr.net/gh/rahulbhatara/samcjgv-tools@main/assets/zancudo_3hours_banner.svg";
  }

  function stripSvgBackground(svgText) {
    return String(svgText || "")
      .replace(/<(rect|path)\b[^>]*fill=["'](?:#ffffff|white)["'][^>]*>(?:<\/\1>)?/gi, "");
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
      '<img src="' + esc(url) + '" alt="EVENT BANNER" onload="window.Scoreboard.refreshBannerHeight && window.Scoreboard.refreshBannerHeight()" onerror="this.parentNode.style.display=\'none\';var b=document.getElementById(\'sb-banners\');if(b)b.style.height=\'0px\';if(window.Scoreboard.autoScale)window.Scoreboard.autoScale.requestRecalculate();">';
    layoutBanners();
  }

  function isHolderAttached(el) {
    return Boolean(el && (el.isConnected || (el.ownerDocument && el.ownerDocument.body && el.ownerDocument.body.contains(el))));
  }

  function renderFallbackBanner() {
    var DOM = SB.DOM;
    if (!DOM || !DOM.banners) return;
    var url = getFallbackBannerUrl();

    DOM.banners.innerHTML = '<div class="sb-banner-stack"><div class="sb-banner-row sb-banner-fallback" data-fallback-banner></div></div>';
    var holder = DOM.banners.querySelector("[data-fallback-banner]");
    layoutBanners();
    if (!holder) return;

    if (cachedFallbackSvgText) {
      if (injectFallbackSvg(holder, cachedFallbackSvgText)) {
        layoutBanners();
        return;
      }
    }

    if (typeof fetch !== "function") {
      renderFallbackImg(holder, url);
      return;
    }

    if (!fallbackFetchPromise) {
      fallbackFetchPromise = fetch(url, { cache: "force-cache" })
        .then(function (res) {
          if (!res || !res.ok) throw new Error("banner fetch failed");
          return res.text();
        })
        .then(function (text) {
          cachedFallbackSvgText = text;
          fallbackFetchPromise = null;
          return text;
        })
        .catch(function () {
          fallbackFetchPromise = null;
          return null;
        });
    }

    fallbackFetchPromise.then(function (text) {
      if (!isHolderAttached(holder)) return;
      if (text && injectFallbackSvg(holder, text)) layoutBanners();
      else renderFallbackImg(holder, url);
    });
  }

  var FLAG_BANNERS = {
    red: ["sb-banner-red", "RED FLAG", "SESSION SUSPENDED"],
    checkered: ["sb-banner-checkered bg-checkered-pattern", "CHECKERED FLAG", "SESSION ENDED"],
    sc: ["sb-banner-sc", "SAFETY CAR", "DEPLOYED"],
    sc_ending: ["sb-banner-sc-ending", "SAFETY CAR IN THIS LAP", "PREPARE TO RACE"],
    green: ["sb-banner-green", "TRACK CLEAR", "GREEN FLAG"],
    blue: ["sb-banner-blue", "BLUE FLAG", "YIELD TO LEADER"],
    formation: ["sb-banner-formation", "FORMATION LAP", "KEEP POSITION"],
  };

  function bannerRowHtml(cls, title, sub) {
    return '<div class="sb-banner-row ' + cls + '"><span class="sb-banner-title">' + title + '</span><span class="sb-banner-sub">' + sub + "</span></div>";
  }

  function renderBanners() {
    var state = SB.state;
    var DOM = SB.DOM;
    if (!DOM || !DOM.banners) return;

    updatePanelFlagClass();

    var f = state.activeFlagState;
    var isFlagActive = f !== "none" && !(state.mode === "endurance" && f === "blue");
    var qPhase = (state.qualifyingData && state.qualifyingData.phase) || "session";
    var isReturnToPit = state.mode === "qualifying" && qPhase === "return_to_pit";

    var sig = isFlagActive
      ? (f + ":" + (state.activeSectorsText || ""))
      : isReturnToPit
        ? "qualifying:return_to_pit"
        : (state.isLapsLeftBannerVisible ? ("laps:" + state.lapsLeftMilestone + ":" + state.milestoneUnit) : "fallback");

    if (sig === lastBannerSignature) return;
    lastBannerSignature = sig;
    cleanup();

    if (sig === "fallback") {
      var currentRows = DOM.banners.querySelectorAll(".sb-banner-row:not(.sb-banner-fallback)");
      if (currentRows.length > 0) {
        for (var i = 0; i < currentRows.length; i++) currentRows[i].classList.add("banner-exit");
        bannerExitTimer = setTimeout(function () {
          bannerExitTimer = null;
          if (lastBannerSignature === "fallback") renderFallbackBanner();
        }, 180);
        return;
      }
      renderFallbackBanner();
      return;
    }

    var html = '<div class="sb-banner-stack">';

    if (isReturnToPit && !isFlagActive) {
      html += bannerRowHtml("sb-banner-yellow", "RETURN TO PIT", "ENTER PIT LANE WITHIN 3 MINUTES");
    }

    if (state.isLapsLeftBannerVisible && !isFlagActive && state.mode !== "qualifying") {
      if (state.lapsLeftMilestone === 1) {
        html += '<div class="sb-banner-row sb-banner-laps"><span class="sb-banner-final-lap">FINAL LAP</span></div>';
      } else if (state.milestoneUnit === "MIN" && state.lapsLeftMilestone > 0) {
        html += '<div class="sb-banner-row sb-banner-laps sb-banner-milestone-time sb-banner-inline">' +
          '<span class="sb-banner-big">' + esc(state.lapsLeftMilestone) + "</span>" +
          '<div class="sb-banner-unit"><span>MINUTES</span><span>REMAINING</span></div></div>';
      } else if (state.lapsLeftMilestone && state.lapsLeftMilestone > 0) {
        html += '<div class="sb-banner-row sb-banner-laps sb-banner-inline">' +
          '<span class="sb-banner-big">' + esc(state.lapsLeftMilestone) + "</span>" +
          '<div class="sb-banner-unit"><span>' + esc(state.milestoneUnit || "LAPS") + "</span><span>TO GO</span></div></div>";
      }
    }

    if (isFlagActive) {
      if (f === "yellow") {
        var secText = state.activeSectorsText ? " - " + esc(state.activeSectorsText) : "";
        html += bannerRowHtml("sb-banner-yellow", "YELLOW FLAG" + secText, "NO OVERTAKING");
      } else if (FLAG_BANNERS[f]) {
        var cfg = FLAG_BANNERS[f];
        html += bannerRowHtml(cfg[0], cfg[1], cfg[2]);
      }
    }

    html += "</div>";
    DOM.banners.innerHTML = html;
    layoutBanners();
  }

  SB.refreshBannerHeight = layoutBanners;
  SB.banners = {
    updatePanelFlagClass: updatePanelFlagClass,
    renderBanners: renderBanners,
    layoutBanners: layoutBanners,
    renderFallbackBanner: renderFallbackBanner,
    renderFallbackImg: renderFallbackImg,
    stripSvgBackground: stripSvgBackground,
    injectFallbackSvg: injectFallbackSvg,
    getFallbackBannerUrl: getFallbackBannerUrl,
    cleanup: cleanup,
  };
})(window);
