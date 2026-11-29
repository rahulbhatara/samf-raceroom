/* ==========================================================================
   SAMC RaceRoom - Driver HUD: WebSocket Client & Telemetry Stream
   ========================================================================== */
(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var HEARTBEAT_MS = 1000;
  var ws = null;
  var reconnectTimer = null;
  var telemetrySendTimer = null;
  var lastSentTelem = null;
  var lastSentAt = 0;
  var lastHandledSeq = 0;
  var clockSamples = [];
  var clockOffset = 0;
  var lastLapSeq = null;
  var lastLapStart = 0;

  function resetSessionState() {
    lastSentTelem = null;
    lastSentAt = 0;
    lastHandledSeq = 0;
    lastLapSeq = null;
    lastLapStart = 0;
    clockSamples = [];
    clockOffset = 0;
  }

  function updateClockOffset(serverTs) {
    if (typeof serverTs !== "number" || !(serverTs > 0) || !isFinite(serverTs)) return;
    var sample = Date.now() / 1000 - serverTs;
    if (!isFinite(sample)) return;
    clockSamples.push(sample);
    if (clockSamples.length > 20) clockSamples.shift();
    var m = clockSamples[0];
    for (var i = 1; i < clockSamples.length; i++) {
      if (clockSamples[i] < m) m = clockSamples[i];
    }
    clockOffset = m;
  }

  function serverNowEst() {
    return Date.now() / 1000 - clockOffset;
  }

  function transitSecs(serverTs) {
    if (typeof serverTs !== "number" || !(serverTs > 0)) return 0;
    var t = serverNowEst() - serverTs;
    return t > 0 ? Math.min(t, 2.0) : 0;
  }

  function anchorLapTime(base) {
    var st = window.HUD.state;
    st.telemetry.currentLapTime = base;
    st.telemetry.lapRunning = true;
    if (window.HUD.gauges && window.HUD.gauges.setAnchorLapTime) {
      window.HUD.gauges.setAnchorLapTime(base);
    }
  }

  function sendHello() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    var state = window.HUD.state;
    try {
      ws.send(JSON.stringify({
        t: "hello",
        driver_id: state.driverId || 0,
        name: state.driverName || "",
      }));
    } catch (_) { /* ignore */ }
  }

  function buildTelemetryPayload() {
    var state = window.HUD.state;
    var g = state.gauge;
    return {
      t: "tel",
      driver_id: state.driverId,
      odometer_miles: Number(g.odometer) || 0,
      speed_mps: Number(g.speed) || 0,
      health: Number(g.health) || 0,
      engine: Boolean(g.engine),
      fuel: Number(g.fuel) || 0,
      rpm: Number(g.rpm) || 0,
      gear: Number(g.gear) || 0,
    };
  }

  function shouldSendTelemetry(next, now) {
    if (!lastSentTelem) return true;
    if (now - lastSentAt >= HEARTBEAT_MS) return true;
    return (
      Math.abs(lastSentTelem.speed_mps - next.speed_mps) >= 0.2 ||
      Math.abs(lastSentTelem.rpm - next.rpm) >= 0.05 ||
      lastSentTelem.gear !== next.gear ||
      lastSentTelem.engine !== next.engine ||
      Math.abs(lastSentTelem.health - next.health) >= 0.005 ||
      Math.abs(lastSentTelem.fuel - next.fuel) >= 0.005 ||
      Math.abs(lastSentTelem.odometer_miles - next.odometer_miles) >= 0.002
    );
  }

  function sendTelemetryToServer(force) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    var state = window.HUD.state;
    if (!state.driverId || state.driverId <= 0) return false;

    var payload = buildTelemetryPayload();
    var now = Date.now();
    if (!force && !shouldSendTelemetry(payload, now)) return false;

    lastSentTelem = payload;
    lastSentAt = now;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyFlagState(flags) {
    var state = window.HUD.state;
    var newType = "none";
    var newText = "";

    if (flags.red_flag) { newType = "red"; newText = "RED FLAG"; }
    else if (flags.sc_ending) { newType = "sc_ending"; newText = "SC ENDING"; }
    else if (flags.safety_car) { newType = "sc"; newText = "SAFETY CAR"; }
    else if (flags.yellow_flag || flags.sector_1 || flags.sector_2 || flags.sector_3) {
      newType = "yellow";
      var secList = [];
      if (flags.sector_1) secList.push("S1");
      if (flags.sector_2) secList.push("S2");
      if (flags.sector_3) secList.push("S3");
      newText = secList.length > 0 ? "YELLOW " + secList.join(" ") : "YELLOW FLAG";
    } else if (flags.formation_lap) { newType = "formation"; newText = "FORMATION LAP"; }
    else if (flags.green) {
      newType = "green";
      newText = "GREEN FLAG";
      if (state.startLights && state.startLights.active && window.HUD.startLights) {
        window.HUD.startLights.triggerLightsOut();
      }
    } else if (flags.checkered_flag || flags.chequered) {
      newType = "checkered";
      newText = "CHECKERED FLAG";
    }

    if (!state.isTestMode) {
      state.centerFlag = { active: newType !== "none", type: newType, text: newText };
    }
  }

  function handleMessage(data) {
    if (!data || typeof data !== "object") return;
    var state = window.HUD.state;
    if (typeof data.server_ts === "number") updateClockOffset(data.server_ts);
    if (data.flags) applyFlagState(data.flags);

    if (data.t === "hud" || data.pos !== undefined) {
      // Resolve driver_id/name from backend when connected by name
      if (data.driver && typeof data.driver === "object") {
        if ((!state.driverId || state.driverId <= 0) && typeof data.driver.id === "number" && data.driver.id > 0) {
          state.driverId = data.driver.id;
        }
        if (!state.driverName && typeof data.driver.name === "string" && data.driver.name) {
          state.driverName = data.driver.name;
        }
      }

      if (typeof data.pos === "number" && data.pos >= 0) state.telemetry.position = data.pos;
      if (typeof data.lap === "number") state.telemetry.currentLap = data.lap;
      if (typeof data.total_laps === "number") state.telemetry.totalLaps = data.total_laps;
      if (typeof data.gap === "number") state.telemetry.timeDiff = data.gap;
      if (data.car_class !== undefined) state.telemetry.carClass = data.car_class;
      if (data.class_pos !== undefined) state.telemetry.classPosition = data.class_pos;
      if (data.class_gap !== undefined) state.telemetry.classGap = data.class_gap;
      if (data.class_interval !== undefined) state.telemetry.classInterval = data.class_interval;
      if (data.mode !== undefined) state.telemetry.mode = data.mode;
      if (data.best_lap !== undefined) state.telemetry.bestLap = data.best_lap;

      var didFreeze = false;
      if (typeof data.last_lap === "number") {
        var prevLast = state.telemetry.lastLapTime;
        state.telemetry.lastLapTime = data.last_lap;
        if (data.last_lap > 0 && prevLast !== data.last_lap && lastLapStart > 0) {
          didFreeze = true;
          if (window.HUD.gauges) window.HUD.gauges.triggerLapCompleteFreeze(data.last_lap);
        }
      }

      if (typeof data.lap_start === "number" && data.lap_start > 0) {
        var lapSeq = (typeof data.lap_seq === "number" && data.lap_seq >= 0) ? data.lap_seq : null;
        var curT = (typeof data.cur_lap_t === "number" && data.cur_lap_t >= 0) ? data.cur_lap_t : null;
        var anchorChanged = (lastLapStart === 0) || (data.lap_start !== lastLapStart);
        if (lapSeq !== null) lastLapSeq = lapSeq;

        if (!didFreeze && lastLapStart > 0 && data.lap_start !== lastLapStart && typeof data.last_lap === "number" && data.last_lap > 0) {
          if (window.HUD.gauges) window.HUD.gauges.triggerLapCompleteFreeze(data.last_lap);
        }
        lastLapStart = data.lap_start;

        var est;
        if (curT !== null) {
          est = Math.max(0, curT + transitSecs(data.server_ts));
        } else {
          est = anchorChanged ? 0 : Math.max(0, serverNowEst() - data.lap_start);
        }
        anchorLapTime(est);
      } else if (data.lap_start === 0) {
        lastLapSeq = (typeof data.lap_seq === "number") ? data.lap_seq : lastLapSeq;
        lastLapStart = 0;
        state.telemetry.currentLapTime = 0;
        state.telemetry.lapRunning = false;
        if (window.HUD.gauges && window.HUD.gauges.resetTelemetryState) {
          window.HUD.gauges.resetTelemetryState();
        }
      }

      if (data.penalty !== undefined && !state.isTestMode) state.activePenalty = data.penalty;
      if (data.blue_flag !== undefined && !state.isTestMode) {
        if (data.blue_flag && typeof data.blue_flag === "object") {
          state.blueFlag = { number: data.blue_flag.number || "", name: data.blue_flag.name || "" };
        } else {
          state.blueFlag = data.blue_flag ? { number: "", name: "" } : null;
        }
      }
      if (data.give_back && typeof data.give_back === "object") {
        var gb = data.give_back;
        var rem = gb.remaining || 0;
        state.giveBack = {
          active: !!gb.active,
          text: gb.target ? "GIVE BACK TO #" + gb.target + " (" + rem + "s)" : "GIVE BACK POSITION (" + rem + "s)",
          targetNumber: gb.target,
          remainingSeconds: rem,
        };
      }
      if (Array.isArray(data.black_flags) && !state.isTestMode) state.blackFlags = data.black_flags;
      if (Array.isArray(data.yellow_alerts) && !state.isTestMode) {
        state.yellowAlertQueue = data.yellow_alerts;
        state.activeYellowAlert = data.yellow_alerts.length > 0 ? data.yellow_alerts[0] : null;
      }

      if (typeof data.seq_start === "number") {
        var seq = data.seq_start;
        var isGreen = Boolean(data.flags && data.flags.green);
        if (seq > 0 && !isGreen) {
          if (seq !== lastHandledSeq) {
            lastHandledSeq = seq;
            state.startLights.active = true;
            state.startLights.lightCount = 0;
            state.startLights.sequenceStartTime = seq;
            if (window.HUD.startLights) window.HUD.startLights.updateStartLights();
          }
        } else if (seq === 0) {
          lastHandledSeq = 0;
          if (state.startLights.active && window.HUD.startLights) {
            window.HUD.startLights.triggerLightsOut();
          }
        }
      }
    }

    if (window.HUD.gauges && window.HUD.gauges.updateTelemetryDOM) window.HUD.gauges.updateTelemetryDOM();
    if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) window.HUD.alerts.updateDockedAlerts();
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      connect();
    }, 1200);
  }

  function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;

    var state = window.HUD.state;
    var query = "/ws?role=hud&driver_id=" + encodeURIComponent(state.driverId || 0);
    if (state.driverName) query += "&name=" + encodeURIComponent(state.driverName);
    var tid = window.NUI ? window.NUI.getTabId("raceroom_tab_id", "hud") : "";
    if (tid) query += "&tab_id=" + encodeURIComponent(tid);

    var url = window.NUI ? window.NUI.wsUrl(query) : "";
    if (!url) url = "ws://127.0.0.1:6767" + query;

    try {
      ws = new WebSocket(url);
    } catch (_) {
      scheduleReconnect();
      return;
    }

    ws.onopen = function () {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      sendHello();
      sendTelemetryToServer(true);
    };

    ws.onmessage = function (event) {
      try {
        handleMessage(JSON.parse(event.data));
      } catch (_) { /* ignore malformed frame */ }
    };

    ws.onclose = function () {
      if (this !== ws) return;
      ws = null;
      scheduleReconnect();
    };

    ws.onerror = function () {
      if (this !== ws) return;
      if (ws) {
        try { ws.close(); } catch (_) { /* noop */ }
      }
    };
  }

  function initSender() {
    if (telemetrySendTimer) clearInterval(telemetrySendTimer);
    telemetrySendTimer = setInterval(function () { sendTelemetryToServer(false); }, 50);
  }

  function disconnect() {
    if (telemetrySendTimer) { clearInterval(telemetrySendTimer); telemetrySendTimer = null; }
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
      } catch (_) { /* noop */ }
      ws = null;
    }
  }

  function teardownAll() {
    disconnect();
    if (window.HUD.gauges && window.HUD.gauges.stopLiveLapTimer) window.HUD.gauges.stopLiveLapTimer();
    if (window.HUD.alerts && window.HUD.alerts.cleanup) window.HUD.alerts.cleanup();
    if (window.HUD.startLights && window.HUD.startLights.cleanup) window.HUD.startLights.cleanup();
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", teardownAll);
    window.addEventListener("pagehide", teardownAll);
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) {
        if (window.HUD.gauges && window.HUD.gauges.initLiveLapTimer) window.HUD.gauges.initLiveLapTimer();
        connect();
        initSender();
      }
    });
  }

  window.HUD.ws = {
    connect: connect,
    disconnect: disconnect,
    sendHello: sendHello,
    sendTelemetryToServer: sendTelemetryToServer,
    buildTelemetryPayload: buildTelemetryPayload,
    shouldSendTelemetry: shouldSendTelemetry,
    handleMessage: handleMessage,
    resetSessionState: resetSessionState,
    initSender: initSender,
  };
})(window);
