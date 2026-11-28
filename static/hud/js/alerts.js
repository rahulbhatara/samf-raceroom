/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: Halo Dynamic Alerts & Smart Carousel Engine
 * CEF Compatible (Solid Hex / RGBA / Hardware-Accelerated 60 FPS)
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var activeWashLayer = "A";
  var prevWashBg = "";
  var lastAlertSignature = "";
  var carouselIndex = 0;
  var carouselTimer = null;
  var hideTimeout = null;

  function escapeHtml(s) {
    if (s == null) return "";
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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

    var targetBg = theme.speedometerBackground;
    DOM.speedometer.style.borderColor = theme.speedometerBorderColor;
    DOM.speedometer.style.boxShadow = theme.speedometerGlow;

    if (targetBg === prevWashBg) return;
    prevWashBg = targetBg;

    if (activeWashLayer === "A") {
      if (DOM.ambientWashB) {
        DOM.ambientWashB.style.backgroundImage = targetBg;
        DOM.ambientWashB.style.opacity = "1";
      }
      if (DOM.ambientWashA) DOM.ambientWashA.style.opacity = "0";
      activeWashLayer = "B";
    } else {
      if (DOM.ambientWashA) {
        DOM.ambientWashA.style.backgroundImage = targetBg;
        DOM.ambientWashA.style.opacity = "1";
      }
      if (DOM.ambientWashB) DOM.ambientWashB.style.opacity = "0";
      activeWashLayer = "A";
    }
  }

  function getActiveAlertCandidates() {
    var state = window.HUD.state;
    var isDuplicateBlue = state.blueFlag !== null && state.centerFlag.type === "blue";
    var isDuplicateBlack = state.blackFlags.length > 0 && state.centerFlag.type === "black";
    var showCenterFlag =
      state.centerFlag.active && state.centerFlag.type !== "none" && !isDuplicateBlue && !isDuplicateBlack;

    var candidates = [];

    if (state.gauge.pitSpeedWarning) {
      candidates.push({ id: "pit-speed-warning", priority: 1, color: { r: 239, g: 68, b: 68 } });
    }
    if (state.giveBack.active && !state.gauge.inPit) {
      candidates.push({ id: "give-back-popup", priority: 2, color: { r: 250, g: 204, b: 21 } });
    }
    if (state.blackFlags.length > 0) {
      candidates.push({ id: "black-flag-popup", priority: 3, color: { r: 39, g: 39, b: 42 } });
    }
    if (state.activePenalty) {
      candidates.push({ id: "penalty-popup", priority: 4, color: { r: 190, g: 18, b: 60 } });
    }
    if (showCenterFlag) {
      var flagCfg = window.HUD.FLAG_CONFIG[state.centerFlag.type] || { rgb: { r: 250, g: 204, b: 21 } };
      candidates.push({ id: "center-flag", priority: 5, color: flagCfg.rgb });
    }
    if (state.activeYellowAlert) {
      candidates.push({ id: "yellow-alert-popup", priority: 6, color: { r: 250, g: 204, b: 21 } });
    }
    if (state.blueFlag && !state.gauge.inPit) {
      candidates.push({ id: "blue-flag-popup", priority: 7, color: { r: 37, g: 99, b: 235 } });
    }
    if (state.gauge.inPit) {
      candidates.push({ id: "in-pit", priority: 8, color: { r: 245, g: 158, b: 11 } });
    }

    return candidates.sort(function (a, b) { return a.priority - b.priority; });
  }

  function resolveActiveAlertTheme(customCandidates) {
    var state = window.HUD.state;
    var candidates = customCandidates || getActiveAlertCandidates();
    var activeColors = candidates.slice(0, 2).map(function (c) { return c.color; });

    if (activeColors.length === 0) {
      return {
        hasAlert: false,
        colors: [],
        speedometerBackground: "none",
        speedometerBorderColor: "rgba(255, 255, 255, 0.12)",
        speedometerGlow: "0 -4px 30px rgba(0, 0, 0, 0.85)",
      };
    }

    var stops = state.alertGradientStops || window.HUD.DEFAULT_ALERT_GRADIENT_STOPS;

    if (activeColors.length === 1) {
      var c = activeColors[0];
      return {
        hasAlert: true,
        colors: activeColors,
        speedometerBackground:
          "linear-gradient(180deg, rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.95) 0%, rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.70) " + stops.solidUntil + "%, rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.35) " + stops.fadeStart + "%, rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.12) " + stops.fadeMid + "%, rgba(0, 0, 0, 0) " + stops.reachEnd + "%, rgba(0, 0, 0, 0) 100%)",
        speedometerBorderColor: "rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.75)",
        speedometerGlow: "0 -4px 32px rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0.45)",
      };
    }

    var c1 = activeColors[0];
    var c2 = activeColors[1];
    var mixR = Math.round((c1.r + c2.r) / 2);
    var mixG = Math.round((c1.g + c2.g) / 2);
    var mixB = Math.round((c1.b + c2.b) / 2);

    return {
      hasAlert: true,
      colors: activeColors,
      speedometerBackground:
        "linear-gradient(180deg, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) " + stops.solidUntil + "%, rgba(0, 0, 0, 0.30) " + stops.fadeStart + "%, rgba(0, 0, 0, 0.65) " + stops.fadeMid + "%, rgba(0, 0, 0, 0.90) " + stops.fadeLow + "%, rgba(0, 0, 0, 1) " + stops.reachEnd + "%, rgba(0, 0, 0, 1) 100%), linear-gradient(90deg, rgba(" + c1.r + ", " + c1.g + ", " + c1.b + ", 0.95) 0%, rgba(" + c1.r + ", " + c1.g + ", " + c1.b + ", 0.90) 25%, rgba(" + mixR + ", " + mixG + ", " + mixB + ", 0.85) 50%, rgba(" + c2.r + ", " + c2.g + ", " + c2.b + ", 0.90) 75%, rgba(" + c2.r + ", " + c2.g + ", " + c2.b + ", 0.95) 100%)",
      speedometerBorderColor: "rgba(" + mixR + ", " + mixG + ", " + mixB + ", 0.75)",
      speedometerGlow: "0 -4px 32px rgba(" + mixR + ", " + mixG + ", " + mixB + ", 0.45)",
    };
  }

  function renderCarouselNav(total, current) {
    if (total <= 1) return "";
    var pills = "";
    for (var i = 0; i < total; i++) {
      pills += '<span class="halo-pill ' + (i === current ? 'active' : '') + '"></span>';
    }
    return (
      '<div class="halo-carousel-nav">' +
        pills +
        '<span class="halo-counter">' + (current + 1) + '/' + total + '</span>' +
      '</div>'
    );
  }

  function renderAlertItemHTML(candidate, totalCount, activeIndex) {
    var state = window.HUD.state;
    var navHtml = renderCarouselNav(totalCount || 1, activeIndex || 0);

    switch (candidate.id) {
      case "pit-speed-warning":
        return (
          '<div id="pit-speed-warning" class="halo-alert-card docked-alert-pit-speeding animate-alert-in">' +
            '<div class="halo-alert-badge badge-pit">SLOW DOWN</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">PIT LANE SPEED LIMIT EXCEEDED</div>' +
              '<div class="halo-alert-subtitle">REDUCE SPEED IMMEDIATELY</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "give-back-popup":
        return (
          '<div id="give-back-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-yellow">POSITION ORDER</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">' + escapeHtml(state.giveBack.text || "GIVE BACK POSITION") + '</div>' +
              '<div class="halo-alert-subtitle">ILLEGAL OVERTAKE - YIELD POSITION</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "black-flag-popup":
        return (
          '<div id="black-flag-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-black">BLACK FLAG</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">DISQUALIFIED #' + escapeHtml(state.blackFlags.join(", ")) + '</div>' +
              '<div class="halo-alert-subtitle">REPORT TO PIT LANE IMMEDIATELY</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "penalty-popup":
        var p = state.activePenalty || {};
        return (
          '<div id="penalty-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-penalty">PENALTY ' + escapeHtml(p.penalty_type || "+5s") + '</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">#' + escapeHtml(p.number || "") + ' ' + escapeHtml(p.driver_name || "") + '</div>' +
              '<div class="halo-alert-subtitle">' + escapeHtml(p.infringement || "Rule Infringement") + '</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "center-flag":
        var flag = state.centerFlag;
        var flagType = (flag.type || "").toLowerCase();
        var badgeClass =
          flagType === "red" ? "badge-red" :
          flagType === "green" ? "badge-green" :
          flagType === "blue" ? "badge-blue" :
          flagType === "sc" || flagType === "sc_ending" ? "badge-sc" : "badge-yellow";

        var subtitle =
          flag.type === "sc_ending" ? "PREPARE FOR RESTART - MAINTAIN DELTA" :
          flag.type === "sc" ? "FULL COURSE CAUTION - NO OVERTAKING" :
          flag.type === "red" ? "SESSION SUSPENDED - RETURN TO PIT" :
          flag.type === "green" ? "TRACK CLEAR - RACING RESUMED" : "TRACK HAZARD - REDUCE SPEED";

        return (
          '<div id="center-flag-display" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge ' + badgeClass + '">' + escapeHtml(flag.text || flagType.toUpperCase() + " FLAG") + '</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title animate-flag-breathe"><span id="flag-text">' + escapeHtml(flag.text || flagType.toUpperCase() + " FLAG") + '</span></div>' +
              '<div class="halo-alert-subtitle">' + subtitle + '</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "yellow-alert-popup":
        var y = state.activeYellowAlert || {};
        return (
          '<div id="yellow-alert-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-yellow">YELLOW S' + escapeHtml(y.sector || "1") + '</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">INCIDENT #' + escapeHtml(y.driver_id || "") + ' ' + escapeHtml(y.driver_name || "") + '</div>' +
              '<div class="halo-alert-subtitle">SECTOR ' + escapeHtml(y.sector || "") + ' - ' + escapeHtml(y.reason || "Incident") + '</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "blue-flag-popup":
        var b = state.blueFlag || {};
        return (
          '<div id="blue-flag-popup" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-blue">BLUE FLAG</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title animate-flag-breathe">APPROACHED BY #' + escapeHtml(b.number || "") + ' ' + escapeHtml(b.name || "") + '</div>' +
              '<div class="halo-alert-subtitle">YIELD TO FASTER CAR WITHIN 3 SECTORS</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      case "in-pit":
        var limit = "15 MPH LIMIT";
        return (
          '<div id="pit-indicator" class="halo-alert-card animate-alert-in">' +
            '<div class="halo-alert-badge badge-sc">PIT LANE</div>' +
            '<div class="halo-alert-body">' +
              '<div class="halo-alert-title">PIT SPEED LIMITER ACTIVE</div>' +
              '<div class="halo-alert-subtitle">' + limit + ' - OBSERVE PIT DELAY</div>' +
            '</div>' +
            navHtml +
          '</div>'
        );

      default:
        return "";
    }
  }

  function startCarouselTimer(candidates) {
    if (carouselTimer) {
      clearInterval(carouselTimer);
      carouselTimer = null;
    }

    if (candidates.length <= 1) return;

    carouselTimer = setInterval(function () {
      var DOM = window.HUD.DOM;
      if (!DOM.dockedAlertContainer) return;

      var currentCandidates = getActiveAlertCandidates();
      if (currentCandidates.length <= 1) {
        clearInterval(carouselTimer);
        carouselTimer = null;
        return;
      }

      // Step out animation
      var card = DOM.dockedAlertContainer.querySelector(".halo-alert-card");
      if (card) {
        card.classList.remove("animate-alert-in", "animate-carousel-in");
        card.classList.add("animate-carousel-out");
      }

      setTimeout(function () {
        carouselIndex = (carouselIndex + 1) % currentCandidates.length;
        var cand = currentCandidates[carouselIndex] || currentCandidates[0];
        DOM.dockedAlertContainer.innerHTML = renderAlertItemHTML(cand, currentCandidates.length, carouselIndex);
        var newCard = DOM.dockedAlertContainer.querySelector(".halo-alert-card");
        if (newCard) {
          newCard.classList.remove("animate-alert-in");
          newCard.classList.add("animate-carousel-in");
        }
        // Update ambient wash for active carousel candidate
        updateAmbientWash(resolveActiveAlertTheme([cand]));
      }, 190);
    }, 3200);
  }

  function updateDockedAlerts() {
    var state = window.HUD.state;
    var DOM = window.HUD.DOM;

    if (!DOM.haloAlertWrapper) {
      DOM.haloAlertWrapper = document.getElementById("halo-alert-wrapper");
    }
    if (!DOM.dockedAlertContainer) {
      DOM.dockedAlertContainer = document.getElementById("docked-alert-container");
    }

    var candidates = getActiveAlertCandidates();
    var theme = resolveActiveAlertTheme(candidates);

    updateAmbientWash(theme);

    if (!DOM.dockedAlertContainer || !DOM.haloAlertWrapper) return;

    // 1. No active alerts: Graceful Exit Animation
    if (candidates.length === 0) {
      if (carouselTimer) {
        clearInterval(carouselTimer);
        carouselTimer = null;
      }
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

    // Cancel pending exit hide
    if (hideTimeout) {
      clearTimeout(hideTimeout);
      hideTimeout = null;
      DOM.haloAlertWrapper.classList.remove("animate-alert-out");
    }

    // 2. Build alert signature
    var sig = candidates.map(function (c) {
      if (c.id === "center-flag") return c.id + ":" + state.centerFlag.type + ":" + state.centerFlag.text;
      if (c.id === "penalty-popup" && state.activePenalty) return c.id + ":" + state.activePenalty.number + ":" + state.activePenalty.penalty_type;
      if (c.id === "yellow-alert-popup" && state.activeYellowAlert) return c.id + ":" + state.activeYellowAlert.driver_id + ":" + state.activeYellowAlert.sector;
      if (c.id === "blue-flag-popup" && state.blueFlag) return c.id + ":" + state.blueFlag.number;
      if (c.id === "give-back-popup") return c.id + ":" + state.giveBack.text;
      if (c.id === "in-pit") return c.id + ":mph";
      return c.id;
    }).join("|");

    if (sig === lastAlertSignature) {
      return;
    }
    lastAlertSignature = sig;

    // 3. Render initial alert and manage carousel
    DOM.haloAlertWrapper.classList.remove("is-hidden");

    if (carouselIndex >= candidates.length) {
      carouselIndex = 0;
    }

    // Critical priority check: Pit Speeding immediately locks index 0
    if (candidates[0].id === "pit-speed-warning") {
      carouselIndex = 0;
    }

    var activeCand = candidates[carouselIndex] || candidates[0];
    DOM.dockedAlertContainer.innerHTML = renderAlertItemHTML(activeCand, candidates.length, carouselIndex);

    // Start rotation if there are 2 or more alerts
    startCarouselTimer(candidates);
  }

  window.HUD.alerts = {
    getActiveAlertCandidates: getActiveAlertCandidates,
    resolveActiveAlertTheme: resolveActiveAlertTheme,
    updateAmbientWash: updateAmbientWash,
    updateDockedAlerts: updateDockedAlerts,
    renderAlertItemHTML: renderAlertItemHTML,
  };

})(window);
