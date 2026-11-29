/* ==========================================================================
   SAMC RaceRoom - Driver HUD: Halo Dynamic Alerts & Smart Carousel Engine
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var activeWashLayer = "A";
  var prevWashBg = "";
  var lastAlertSignature = "";
  var carouselIndex = 0;
  var carouselTimer = null;
  var carouselStepTimer = null;
  var hideTimeout = null;

  function esc(s) {
    return window.NUI ? window.NUI.escapeHtml(s) : String(s == null ? "" : s);
  }

  function clearCarouselTimers() {
    if (carouselTimer) {
      clearInterval(carouselTimer);
      carouselTimer = null;
    }
    if (carouselStepTimer) {
      clearTimeout(carouselStepTimer);
      carouselStepTimer = null;
    }
  }

  function cleanup() {
    clearCarouselTimers();
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
    }
  }

  function updateAmbientWash(theme) {
    var DOM = window.HUD.DOM;
    if (!DOM.speedometer) return;

    if (!theme.hasAlert) {
      if (DOM.ambientWashA) DOM.ambientWashA.style.opacity = "0";
      if (DOM.ambientWashB) DOM.ambientWashB.style.opacity = "0";
      DOM.speedometer.style.backgroundImage = "none";
      DOM.speedometer.style.borderColor = "rgba(255, 255, 255, 0.12)";
      DOM.speedometer.style.boxShadow = "0 -4px 30px rgba(0, 0, 0, 0.85)";
      prevWashBg = "";
      return;
    }

    DOM.speedometer.style.borderColor = theme.speedometerBorderColor;
    DOM.speedometer.style.boxShadow = theme.speedometerGlow;
    if (theme.speedometerBackground === prevWashBg) return;
    prevWashBg = theme.speedometerBackground;

    var nextEl = activeWashLayer === "A" ? DOM.ambientWashB : DOM.ambientWashA;
    var prevEl = activeWashLayer === "A" ? DOM.ambientWashA : DOM.ambientWashB;
    if (nextEl) {
      nextEl.style.backgroundImage = prevWashBg;
      nextEl.style.opacity = "1";
    }
    if (prevEl) prevEl.style.opacity = "0";
    activeWashLayer = activeWashLayer === "A" ? "B" : "A";
  }

  function getActiveAlertCandidates() {
    var state = window.HUD.state;
    var isDupBlue = state.blueFlag !== null && state.centerFlag.type === "blue";
    var isDupBlack = state.blackFlags.length > 0 && state.centerFlag.type === "black";
    var showCenterFlag = state.centerFlag.active && state.centerFlag.type !== "none" && !isDupBlue && !isDupBlack;
    var out = [];

    if (state.gauge.pitSpeedWarning) out.push({ id: "pit-speed-warning", priority: 1, color: { r: 239, g: 68, b: 68 } });
    if (state.giveBack.active && !state.gauge.inPit) out.push({ id: "give-back-popup", priority: 2, color: { r: 250, g: 204, b: 21 } });
    if (state.blackFlags.length > 0) out.push({ id: "black-flag-popup", priority: 3, color: { r: 39, g: 39, b: 42 } });
    if (state.activePenalty) out.push({ id: "penalty-popup", priority: 4, color: { r: 190, g: 18, b: 60 } });
    if (showCenterFlag) {
      var flagCfg = window.HUD.FLAG_CONFIG[state.centerFlag.type] || { rgb: { r: 250, g: 204, b: 21 } };
      out.push({ id: "center-flag", priority: 5, color: flagCfg.rgb });
    }
    if (state.activeYellowAlert) out.push({ id: "yellow-alert-popup", priority: 6, color: { r: 250, g: 204, b: 21 } });
    if (state.blueFlag && !state.gauge.inPit) out.push({ id: "blue-flag-popup", priority: 7, color: { r: 37, g: 99, b: 235 } });
    if (state.gauge.inPit) out.push({ id: "in-pit", priority: 8, color: { r: 245, g: 158, b: 11 } });

    return out;
  }

  function resolveActiveAlertTheme(customCandidates) {
    var state = window.HUD.state;
    var candidates = customCandidates || getActiveAlertCandidates();
    if (!candidates.length) {
      return {
        hasAlert: false,
        colors: [],
        speedometerBackground: "none",
        speedometerBorderColor: "rgba(255, 255, 255, 0.12)",
        speedometerGlow: "0 -4px 30px rgba(0, 0, 0, 0.85)",
      };
    }

    var stops = state.alertGradientStops || window.HUD.DEFAULT_ALERT_GRADIENT_STOPS;
    var c1 = candidates[0].color;

    if (candidates.length === 1) {
      var rgb1 = c1.r + ", " + c1.g + ", " + c1.b;
      return {
        hasAlert: true,
        colors: [c1],
        speedometerBackground:
          "linear-gradient(180deg, rgba(" + rgb1 + ", 0.95) 0%, rgba(" + rgb1 + ", 0.70) " + stops.solidUntil + "%, rgba(" + rgb1 + ", 0.35) " + stops.fadeStart + "%, rgba(" + rgb1 + ", 0.12) " + stops.fadeMid + "%, rgba(0, 0, 0, 0) " + stops.reachEnd + "%, rgba(0, 0, 0, 0) 100%)",
        speedometerBorderColor: "rgba(" + rgb1 + ", 0.75)",
        speedometerGlow: "0 -4px 32px rgba(" + rgb1 + ", 0.45)",
      };
    }

    var c2 = candidates[1].color;
    var mix = Math.round((c1.r + c2.r) / 2) + ", " + Math.round((c1.g + c2.g) / 2) + ", " + Math.round((c1.b + c2.b) / 2);
    var rgbA = c1.r + ", " + c1.g + ", " + c1.b;
    var rgbB = c2.r + ", " + c2.g + ", " + c2.b;
    return {
      hasAlert: true,
      colors: [c1, c2],
      speedometerBackground:
        "linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) " + stops.solidUntil + "%, rgba(0, 0, 0, 0.30) " + stops.fadeStart + "%, rgba(0, 0, 0, 0.65) " + stops.fadeMid + "%, rgba(0, 0, 0, 0.90) " + stops.fadeLow + "%, rgba(0, 0, 0, 1) " + stops.reachEnd + "%, rgba(0, 0, 0, 1) 100%), linear-gradient(90deg, rgba(" + rgbA + ", 0.95) 0%, rgba(" + rgbA + ", 0.90) 25%, rgba(" + mix + ", 0.85) 50%, rgba(" + rgbB + ", 0.90) 75%, rgba(" + rgbB + ", 0.95) 100%)",
      speedometerBorderColor: "rgba(" + mix + ", 0.75)",
      speedometerGlow: "0 -4px 32px rgba(" + mix + ", 0.45)",
    };
  }

  function renderCarouselNav(total, current) {
    if (total <= 1) return "";
    var pills = "";
    for (var i = 0; i < total; i++) {
      pills += '<span class="halo-pill ' + (i === current ? "active" : "") + '"></span>';
    }
    return '<div class="halo-carousel-nav">' + pills + '<span class="halo-counter">' + (current + 1) + "/" + total + "</span></div>";
  }

  function alertCard(id, extraCls, badgeCls, badgeText, titleHtml, subtitleText, navHtml) {
    return (
      '<div id="' + id + '" class="halo-alert-card' + (extraCls ? " " + extraCls : "") + ' animate-alert-in">' +
        '<div class="halo-alert-badge ' + badgeCls + '">' + badgeText + "</div>" +
        '<div class="halo-alert-body">' +
          '<div class="halo-alert-title">' + titleHtml + "</div>" +
          '<div class="halo-alert-subtitle">' + subtitleText + "</div>" +
        "</div>" +
        navHtml +
      "</div>"
    );
  }

  function renderAlertItemHTML(candidate, totalCount, activeIndex) {
    var state = window.HUD.state;
    var nav = renderCarouselNav(totalCount || 1, activeIndex || 0);

    switch (candidate.id) {
      case "pit-speed-warning":
        return alertCard("pit-speed-warning", "docked-alert-pit-speeding", "badge-pit", "SLOW DOWN", "PIT LANE SPEED LIMIT EXCEEDED", "REDUCE SPEED IMMEDIATELY", nav);

      case "give-back-popup":
        return alertCard("give-back-popup", "", "badge-yellow", "POSITION ORDER", esc(state.giveBack.text || "GIVE BACK POSITION"), "ILLEGAL OVERTAKE - YIELD POSITION", nav);

      case "black-flag-popup":
        return alertCard("black-flag-popup", "", "badge-black", "BLACK FLAG", "DISQUALIFIED #" + esc(state.blackFlags.join(", ")), "REPORT TO PIT LANE IMMEDIATELY", nav);

      case "penalty-popup": {
        var p = state.activePenalty || {};
        return alertCard("penalty-popup", "", "badge-penalty", "PENALTY " + esc(p.penalty_type || "+5s"), "#" + esc(p.number || "") + " " + esc(p.driver_name || ""), esc(p.infringement || "Rule Infringement"), nav);
      }

      case "center-flag": {
        var flag = state.centerFlag;
        var ft = (flag.type || "").toLowerCase();
        var badgeCls = ft === "red" ? "badge-red" : ft === "green" ? "badge-green" : ft === "blue" ? "badge-blue" : (ft === "sc" || ft === "sc_ending") ? "badge-sc" : "badge-yellow";
        var sub = ft === "sc_ending" ? "PREPARE FOR RESTART - MAINTAIN DELTA"
          : ft === "sc" ? "FULL COURSE CAUTION - NO OVERTAKING"
          : ft === "red" ? "SESSION SUSPENDED - RETURN TO PIT"
          : ft === "green" ? "TRACK CLEAR - RACING RESUMED"
          : "TRACK HAZARD - REDUCE SPEED";
        var label = esc(flag.text || ft.toUpperCase() + " FLAG");
        return (
          '<div id="center-flag-display" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge ' + badgeCls + '">' + label + "</div>" +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title animate-flag-breathe"><span id="flag-text">' + label + "</span></div>" +
              '<div class="halo-alert-subtitle">' + sub + "</div>" +
            "</div>" +
            nav +
          "</div>"
        );
      }

      case "yellow-alert-popup": {
        var y = state.activeYellowAlert || {};
        return alertCard("yellow-alert-popup", "", "badge-yellow", "YELLOW S" + esc(y.sector || "1"), "INCIDENT #" + esc(y.driver_id || "") + " " + esc(y.driver_name || ""), "SECTOR " + esc(y.sector || "") + " - " + esc(y.reason || "Incident"), nav);
      }

      case "blue-flag-popup": {
        var b = state.blueFlag || {};
        var hasTarget = Boolean(b.number || b.name);
        var blueTitle = hasTarget
          ? ("APPROACHED BY " + (b.number ? "#" + esc(b.number) + " " : "") + esc(b.name || "")).trim()
          : "FASTER CAR APPROACHING";
        return (
          '<div id="blue-flag-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-blue">BLUE FLAG</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title animate-flag-breathe">' + blueTitle + "</div>" +
              '<div class="halo-alert-subtitle">YIELD TO FASTER CAR WITHIN 3 SECTORS</div>' +
            "</div>" +
            nav +
          "</div>"
        );
      }

      case "in-pit": {
        var unit = window.HUD.normalizeSpeedUnit(state.speedUnit);
        var limitText = unit === "kmh" ? "24 KM/H LIMIT" : "15 MPH LIMIT";
        return alertCard("pit-indicator", "", "badge-sc", "PIT LANE", "PIT SPEED LIMITER ACTIVE", limitText + " - OBSERVE PIT DELAY", nav);
      }

      default:
        return "";
    }
  }

  function startCarouselTimer(candidates) {
    clearCarouselTimers();
    if (candidates.length <= 1) return;

    carouselTimer = setInterval(function () {
      var DOM = window.HUD.DOM;
      if (!DOM.dockedAlertContainer) return;

      var live = getActiveAlertCandidates();
      if (live.length <= 1) {
        clearCarouselTimers();
        return;
      }

      var card = DOM.dockedAlertContainer.querySelector(".halo-alert-card");
      if (card) {
        card.classList.remove("animate-alert-in", "animate-carousel-in");
        card.classList.add("animate-carousel-out");
      }

      if (carouselStepTimer) clearTimeout(carouselStepTimer);
      carouselStepTimer = setTimeout(function () {
        carouselStepTimer = null;
        var current = getActiveAlertCandidates();
        if (!current.length || !DOM.dockedAlertContainer) return;
        carouselIndex = (carouselIndex + 1) % current.length;
        var cand = current[carouselIndex] || current[0];
        DOM.dockedAlertContainer.innerHTML = renderAlertItemHTML(cand, current.length, carouselIndex);
        var newCard = DOM.dockedAlertContainer.querySelector(".halo-alert-card");
        if (newCard) {
          newCard.classList.remove("animate-alert-in");
          newCard.classList.add("animate-carousel-in");
        }
        updateAmbientWash(resolveActiveAlertTheme([cand]));
      }, 190);
    }, 3200);
  }

  function updateDockedAlerts() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;

    if (!DOM.haloAlertWrapper) DOM.haloAlertWrapper = document.getElementById("halo-alert-wrapper");
    if (!DOM.dockedAlertContainer) DOM.dockedAlertContainer = document.getElementById("docked-alert-container");

    var candidates = getActiveAlertCandidates();
    updateAmbientWash(resolveActiveAlertTheme(candidates));
    if (!DOM.dockedAlertContainer || !DOM.haloAlertWrapper) return;

    if (candidates.length === 0) {
      clearCarouselTimers();
      carouselIndex = 0;
      if (lastAlertSignature !== "") {
        lastAlertSignature = "";
        if (hideTimeout) clearTimeout(hideTimeout);
        DOM.haloAlertWrapper.classList.add("animate-alert-out");
        hideTimeout = setTimeout(function () {
          DOM.haloAlertWrapper.classList.add("is-hidden");
          DOM.haloAlertWrapper.classList.remove("animate-alert-out");
          DOM.dockedAlertContainer.innerHTML = "";
          hideTimeout = null;
        }, 230);
      }
      return;
    }

    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
      DOM.haloAlertWrapper.classList.remove("animate-alert-out");
    }

    var unit = window.HUD.normalizeSpeedUnit(state.speedUnit);
    var sig = candidates.map(function (c) {
      if (c.id === "center-flag") return c.id + ":" + state.centerFlag.type + ":" + state.centerFlag.text;
      if (c.id === "penalty-popup" && state.activePenalty) return c.id + ":" + state.activePenalty.number + ":" + state.activePenalty.penalty_type;
      if (c.id === "yellow-alert-popup" && state.activeYellowAlert) return c.id + ":" + state.activeYellowAlert.driver_id + ":" + state.activeYellowAlert.sector;
      if (c.id === "blue-flag-popup" && state.blueFlag) return c.id + ":" + state.blueFlag.number + ":" + state.blueFlag.name;
      if (c.id === "give-back-popup") return c.id + ":" + state.giveBack.text;
      if (c.id === "in-pit") return c.id + ":" + unit;
      return c.id;
    }).join("|");

    if (sig === lastAlertSignature) return;
    lastAlertSignature = sig;

    DOM.haloAlertWrapper.classList.remove("is-hidden");
    if (carouselIndex >= candidates.length || candidates[0].id === "pit-speed-warning") {
      carouselIndex = 0;
    }

    var activeCand = candidates[carouselIndex] || candidates[0];
    DOM.dockedAlertContainer.innerHTML = renderAlertItemHTML(activeCand, candidates.length, carouselIndex);
    startCarouselTimer(candidates);
  }

  window.HUD.alerts = {
    getActiveAlertCandidates: getActiveAlertCandidates,
    resolveActiveAlertTheme: resolveActiveAlertTheme,
    updateAmbientWash: updateAmbientWash,
    updateDockedAlerts: updateDockedAlerts,
    renderAlertItemHTML: renderAlertItemHTML,
    cleanup: cleanup,
  };
})(window);
