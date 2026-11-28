/**
 * ============================================================================
 * SAMC RaceRoom - Driver HUD: WebSocket Client & Telemetry Stream
 * ============================================================================
 */

(function (window) {
  "use strict";

  window.HUD = window.HUD || {};

  var ws = null;
  var reconnectTimer = null;
  var telemetrySendTimer = null;
  var lastSentTelem = null;
  var lastHandledSeq = 0;
  // Opsi 1: estimasi offset jam client vs server (NTP sederhana pakai server_ts).
  // offset = clientClock - serverClock; diestimasi dari min sampel agar delay
  // jaringan tidak ikut menggelembungkan koreksi.
  var clockSamples = [];
  var clockOffset = 0;
  // Opsi 2: pelacakan anchor lap otoritatif untuk reset instan + guard rollback.
  var lastLapSeq = null;
  var lastLapStart = 0; // 0 = belum ada anchor; anchor valid selalu epoch > 0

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
    if (!(t > 0)) return 0;
    return Math.min(t, 2.0);
  }

  function anchorLapTime(base) {
    var st = window.HUD.state;
    st.telemetry.currentLapTime = base;
    // 0.000 dianggap lap baru yang sedang jalan (jangan tampil "--:--.---").
    st.telemetry.lapRunning = true;
    if (window.HUD.gauges && window.HUD.gauges.setAnchorLapTime) {
      window.HUD.gauges.setAnchorLapTime(base);
    }
  }

  function getTabId() {
    try {
      var tid = sessionStorage.getItem("raceroom_tab_id");
      if (!tid) {
        tid = "tab_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now();
        sessionStorage.setItem("raceroom_tab_id", tid);
      }
      return tid;
    } catch (e) {
      return "";
    }
  }

  function connect() {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    var state = window.HUD.state;
    var protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    var host = window.location.host || "127.0.0.1:6767";
    var wsUrl = protocol + "//" + host + "/ws?role=hud&driver_id=" + encodeURIComponent(state.driverId);
    var tid = getTabId();
    if (tid) {
      wsUrl += "&tab_id=" + encodeURIComponent(tid);
    }

    try {
      ws = new WebSocket(wsUrl);
    } catch (e) {
      scheduleReconnect();
      return;
    }

    ws.onopen = function () {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      sendTelemetryToServer();
    };

    ws.onmessage = function (event) {
      try {
        var data = JSON.parse(event.data);
        if (!data) return;
        if (typeof data.server_ts === "number") updateClockOffset(data.server_ts);

        // 1. Process flags
        if (data.flags) {
          var flags = data.flags;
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
          }
          else if (flags.formation_lap) { newType = "formation"; newText = "FORMATION LAP"; }
          else if (flags.green) {
            newType = "green";
            newText = "GREEN FLAG";
            if (state.startLights && state.startLights.active) {
              if (window.HUD.startLights && window.HUD.startLights.triggerLightsOut) {
                window.HUD.startLights.triggerLightsOut();
              } else {
                state.startLights.active = false;
                if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
                  window.HUD.startLights.updateStartLights();
                }
              }
            }
          }
          else if (flags.checkered_flag || flags.chequered) { newType = "checkered"; newText = "CHECKERED FLAG"; }

          if (!state.isTestMode) {
            state.centerFlag = {
              active: newType !== "none",
              type: newType,
              text: newText,
            };
          }
        }

        // 2. Compact HUD payload format (role=hud from realtime broadcaster)
        if (data.t === "hud" || data.pos !== undefined) {
          if (typeof data.pos === "number" && data.pos > 0) {
            state.telemetry.position = data.pos;
          }
          if (typeof data.lap === "number") {
            state.telemetry.currentLap = data.lap;
          }
          if (typeof data.total_laps === "number") {
            state.telemetry.totalLaps = data.total_laps;
          }
          if (typeof data.gap === "number") {
            state.telemetry.timeDiff = data.gap;
          }
          if (data.car_class !== undefined) {
            state.telemetry.carClass = data.car_class;
          }
          if (data.class_pos !== undefined) {
            state.telemetry.classPosition = data.class_pos;
          }
          if (data.class_gap !== undefined) {
            state.telemetry.classGap = data.class_gap;
          }
          if (data.class_interval !== undefined) {
            state.telemetry.classInterval = data.class_interval;
          }
          if (data.mode !== undefined) {
            state.telemetry.mode = data.mode;
          }
          if (typeof data.last_lap === "number") {
            var prevLast = state.telemetry.lastLapTime;
            state.telemetry.lastLapTime = data.last_lap;
            if (data.last_lap > 0 && prevLast !== data.last_lap && lastLapStart > 0) {
              if (window.HUD.gauges && window.HUD.gauges.triggerLapCompleteFreeze) {
                window.HUD.gauges.triggerLapCompleteFreeze(data.last_lap);
              }
            }
          }
          if (data.best_lap !== undefined) {
            state.telemetry.bestLap = data.best_lap;
          }
          if (typeof data.lap_start === "number" && data.lap_start > 0) {
            // Opsi 2: identifikasi event lap baru dari otoritas server (lap_seq naik
            // atau anchor lap_start berubah). Reset instan ke ~0 agar tidak menunggu
            // paket anchor berikutnya (telat 1-2 dtk).
            var lapSeq = (typeof data.lap_seq === "number" && data.lap_seq >= 0) ? data.lap_seq : null;
            var curT = (typeof data.cur_lap_t === "number" && data.cur_lap_t >= 0) ? data.cur_lap_t : null;
            // Anchor baru = lap_start berubah (lap baru / init / rollback / reset).
            // lap_start hanya ditulis ulang server pada momen-momen itu, jadi
            // perbandingan langsung cukup; lap_seq hanya dicatat untuk debug.
            var anchorChanged = (lastLapStart === 0) || (data.lap_start !== lastLapStart);
            if (lapSeq !== null) lastLapSeq = lapSeq;

            if (lastLapStart > 0 && data.lap_start !== lastLapStart && typeof data.last_lap === "number" && data.last_lap > 0) {
              if (window.HUD.gauges && window.HUD.gauges.triggerLapCompleteFreeze) {
                window.HUD.gauges.triggerLapCompleteFreeze(data.last_lap);
              }
            }
            lastLapStart = data.lap_start;

            if (anchorChanged) {
              var base = 0;
              if (curT !== null) {
                base = Math.max(0, curT + transitSecs(data.server_ts));
              }
              anchorLapTime(base);
            } else {
              var est;
              if (curT !== null) {
                // Paket kontinu: pakai angka otoritatif server + transit time,
                // bukan jam lokal mentah (menghilangkan skew jam CEF).
                // cur_lap_t dibulatkan 3 desimal oleh server; free-run 60fps di
                // gauges mengisi celah antar paket agar tetap mulus.
                est = Math.max(0, curT + transitSecs(data.server_ts));
              } else {
                est = Math.max(0, serverNowEst() - data.lap_start);
              }
              anchorLapTime(est);
            }
          } else if (data.lap_start === 0) {
            // Finish / reset dari server: hentikan stopwatch di 0.
            lastLapSeq = (typeof data.lap_seq === "number") ? data.lap_seq : lastLapSeq;
            lastLapStart = 0;
            state.telemetry.currentLapTime = 0;
            state.telemetry.lapRunning = false;
          }
          if (data.penalty !== undefined && !state.isTestMode) {
            state.activePenalty = data.penalty;
          }
          if (data.blue_flag !== undefined) {
            state.blueFlag = data.blue_flag ? { number: state.driverId, name: state.driverName } : null;
          }
          if (data.give_back && typeof data.give_back === "object") {
            var gb = data.give_back;
            state.giveBack = {
              active: !!gb.active,
              text: gb.target ? "GIVE BACK TO P" + gb.target + " (" + gb.remaining + "s)" : "GIVE BACK POSITION (" + gb.remaining + "s)",
              targetNumber: gb.target,
              remainingSeconds: gb.remaining || 0,
            };
          }
          if (Array.isArray(data.black_flags)) {
            state.blackFlags = data.black_flags;
          }
          if (Array.isArray(data.yellow_alerts)) {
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
                if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
                  window.HUD.startLights.updateStartLights();
                }
              }
            } else if (seq === 0) {
              lastHandledSeq = 0;
              if (state.startLights.active) {
                if (window.HUD.startLights && window.HUD.startLights.triggerLightsOut) {
                  window.HUD.startLights.triggerLightsOut();
                } else {
                  state.startLights.active = false;
                  if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
                    window.HUD.startLights.updateStartLights();
                  }
                }
              }
            }
          }
        }

        // 3. Fallback: Full RaceDataResponse payload format
        if (data.driver_lap_timings && Array.isArray(data.driver_lap_timings)) {
          var myTiming = data.driver_lap_timings.find(function (d) {
            return d.driver_id === state.driverId || d.number === state.driverId;
          });
          if (myTiming) {
            state.telemetry.lastLapTime = myTiming.last_lap_time || 0;
            state.telemetry.bestLap = myTiming.best_lap || null;
            if (myTiming.current_lap_time && Math.abs(myTiming.current_lap_time - state.telemetry.currentLapTime) > 0.5) {
              state.telemetry.lapRunning = myTiming.current_lap_time > 0;
              anchorLapTime(myTiming.current_lap_time);
            }
          }
        }

        if (data.scoreboard && Array.isArray(data.scoreboard)) {
          for (var sIdx = 0; sIdx < data.scoreboard.length; sIdx++) {
            var row = data.scoreboard[sIdx];
            if (row.car_number === state.driverId || row.number === state.driverId || row.id === state.driverId) {
              state.telemetry.position = row.position || (sIdx + 1);
              state.telemetry.currentLap = row.current_lap || state.telemetry.currentLap;
              state.telemetry.timeDiff = Number(row.delta) || 0;
              break;
            }
          }
          state.telemetry.totalLaps = data.total_laps || state.telemetry.totalLaps;
        }

        if (data.active_penalty && !state.isTestMode) {
          if (data.active_penalty.number === state.driverId || data.active_penalty.driver_id === state.driverId) {
            state.activePenalty = data.active_penalty;
          }
        }

        if (data.flag_events && typeof data.flag_events.sequence_start_time === "number") {
          var seqFull = data.flag_events.sequence_start_time;
          var isGreenFull = Boolean(data.flags && data.flags.green);
          if (seqFull > 0 && !isGreenFull) {
            if (seqFull !== lastHandledSeq) {
              lastHandledSeq = seqFull;
              state.startLights.active = true;
              state.startLights.lightCount = 0;
              state.startLights.sequenceStartTime = seqFull;
              if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
                window.HUD.startLights.updateStartLights();
              }
            }
          } else if (seqFull === 0) {
            lastHandledSeq = 0;
            if (state.startLights.active) {
              if (window.HUD.startLights && window.HUD.startLights.triggerLightsOut) {
                window.HUD.startLights.triggerLightsOut();
              } else {
                state.startLights.active = false;
                if (window.HUD.startLights && window.HUD.startLights.updateStartLights) {
                  window.HUD.startLights.updateStartLights();
                }
              }
            }
          }
        }

        if (window.HUD.gauges && window.HUD.gauges.updateTelemetryDOM) {
          window.HUD.gauges.updateTelemetryDOM();
        }
        if (window.HUD.alerts && window.HUD.alerts.updateDockedAlerts) {
          window.HUD.alerts.updateDockedAlerts();
        }
      } catch (err) {}
    };

    ws.onclose = function () {
      if (this !== ws) return;
      ws = null;
      scheduleReconnect();
    };

    ws.onerror = function () {
      if (this !== ws) return;
      if (ws) {
        try { ws.close(); } catch (e) {}
      }
    };
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(function () {
      reconnectTimer = null;
      connect();
    }, 1200);
  }

  function sendTelemetryToServer() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    var state = window.HUD.state;
    var g = state.gauge;

    if (
      lastSentTelem &&
      Math.abs(lastSentTelem.speed_mps - g.speed) < 0.2 &&
      Math.abs(lastSentTelem.rpm - g.rpm) < 0.05 &&
      lastSentTelem.gear === g.gear &&
      lastSentTelem.in_pit === g.inPit &&
      lastSentTelem.engine === g.engine
    ) {
      return;
    }

    lastSentTelem = {
      speed_mps: g.speed,
      rpm: g.rpm,
      gear: g.gear,
      fuel: g.fuel,
      health: g.health,
      engine: g.engine,
      in_pit: g.inPit,
    };

    var payload = {
      type: "telemetry",
      driver_id: state.driverId,
      speed_mps: g.speed,
      rpm: g.rpm,
      gear: g.gear,
      fuel: g.fuel,
      health: g.health,
      engine: g.engine,
      in_pit: g.inPit,
      headlights: g.headlights,
      left_indicator: g.leftIndicator,
      right_indicator: g.rightIndicator,
      seatbelts: g.seatbelts,
      odometer: g.odometer,
    };

    try {
      ws.send(JSON.stringify(payload));
    } catch (e) {}
  }

  function initSender() {
    if (telemetrySendTimer) clearInterval(telemetrySendTimer);
    telemetrySendTimer = setInterval(sendTelemetryToServer, 50);
  }

  function disconnect() {
    if (telemetrySendTimer) {
      clearInterval(telemetrySendTimer);
      telemetrySendTimer = null;
    }
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.onerror = null;
        ws.close();
      } catch (e) {}
      ws = null;
    }
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", function () {
      disconnect();
    });
    window.addEventListener("pagehide", function () {
      disconnect();
    });
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) {
        connect();
        initSender();
      }
    });
  }

  window.HUD.ws = {
    connect: connect,
    disconnect: disconnect,
    sendTelemetryToServer: sendTelemetryToServer,
    initSender: initSender,
  };

})(window);
