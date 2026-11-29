/* ==========================================================================
   SAMC RaceRoom - Scoreboard: WebSocket Client, FiveM NUI Bridge & Boot
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var BRIDGE_METHODS = [
    "setTime", "setLap", "setRaceMode", "updateScoreboard",
    "setTimeMode", "setAutoCycle", "setEnduranceDisplayMode",
  ];

  var wsCef = null;
  var cefReconnectTimer = null;
  var wsRelay = null;
  var relayReconnectTimer = null;
  var relayPending = null;
  var relayTimer = null;
  var relayFailCount = 0;
  var teamsPollTimer = null;
  var sliderTimers = {};
  var swapTimers = {};
  var hasReceivedInitialFlags = false;
  var detectedFiveM = false;

  function isFiveMEnvironment() {
    if (detectedFiveM) return true;
    if ((window.NUI && window.NUI.isFiveM()) || (Array.isArray(window._sbQueue) && window._sbQueue.length > 0)) {
      detectedFiveM = true;
      return true;
    }
    return false;
  }

  function clearTimerMap(map) {
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) clearTimeout(map[keys[i]]);
    return {};
  }

  function scheduleLapSlider(carKey, sliderObj, durationMs) {
    var state = SB.state;
    state.lapSliders[carKey] = sliderObj;
    if (sliderTimers[carKey]) clearTimeout(sliderTimers[carKey]);
    sliderTimers[carKey] = setTimeout(function () {
      delete sliderTimers[carKey];
      if (state.lapSliders && state.lapSliders[carKey] && state.lapSliders[carKey].expiresAt <= Date.now()) {
        delete state.lapSliders[carKey];
      }
      if (SB.render) SB.render.renderStandings(true);
    }, durationMs + 50);
  }

  function scheduleSwapAlert(carNum, prevDriver, newDriver, nowMs) {
    var state = SB.state;
    state.driverSwapAlerts[carNum] = { prevDriver: prevDriver, newDriver: newDriver, expiresAt: nowMs + 20000 };
    if (swapTimers[carNum]) clearTimeout(swapTimers[carNum]);
    swapTimers[carNum] = setTimeout(function () {
      delete swapTimers[carNum];
      if (state.driverSwapAlerts && state.driverSwapAlerts[carNum] && state.driverSwapAlerts[carNum].expiresAt <= Date.now()) {
        delete state.driverSwapAlerts[carNum];
      }
      if (SB.render) SB.render.renderStandings(true);
    }, 20050);
  }

  function applySessionMode(sessionMode) {
    var state = SB.state;
    if (SB.isEndurancePage()) {
      state.mode = "endurance";
      if (document.body) document.body.setAttribute("data-mode", "endurance");
      return;
    }
    if (window._forcedMode) return;
    var target = SB.isScoreboardPage()
      ? (sessionMode === "qualifying" ? "qualifying" : "race")
      : (sessionMode === "sprint" ? "race" : sessionMode);
    if ((target === "race" || target === "qualifying" || target === "endurance") && state.mode !== target) {
      state.mode = target;
      if (document.body) document.body.setAttribute("data-mode", target);
    }
  }

  function mapTelemetryEntry(dt) {
    return {
      id: dt.driver_id,
      car_number: dt.driver_id,
      name: dt.driver_name || "",
      color: dt.team_color || "#e10600",
      team: dt.team || "",
      logo_url: dt.logo_url || "",
      position: { x: dt.pos_x || 0, y: dt.pos_y || 0, z: 0 },
      delta: dt.gap_to_leader != null ? dt.gap_to_leader : (dt.time_diff || 0),
      interval: dt.interval != null ? dt.interval : (dt.time_diff || 0),
      laps_behind_leader: dt.laps_behind_leader || 0,
      laps_behind_prev: dt.laps_behind_prev || 0,
      best_lap: dt.best_lap || null,
      is_in_pit: Boolean(dt.in_pit),
      current_lap: dt.current_lap || 0,
      current_sector: dt.current_sector || 1,
      has_blue_flag: Boolean(dt.has_blue_flag),
      penalty_seconds: dt.penalty_seconds || 0,
      is_fastest_overall: Boolean(dt.is_fastest_overall),
      is_finished: Boolean(dt.is_finished),
      finish_order_idx: dt.finish_order_idx != null ? dt.finish_order_idx : null,
      d_race_m: dt.d_race_m || 0,
      speed_mps: dt.speed_mps || 0,
      current_lap_time: dt.current_lap_time || 0,
      last_lap_time: dt.last_lap_time || 0,
    };
  }

  function mapGridDrivers(drivers) {
    var sorted = drivers.slice().sort(function (a, b) {
      var gA = (a.grid_position != null && a.grid_position > 0) ? a.grid_position : (a.number || 999);
      var gB = (b.grid_position != null && b.grid_position > 0) ? b.grid_position : (b.number || 999);
      return gA !== gB ? gA - gB : ((a.number || 0) - (b.number || 0));
    });
    return sorted.map(function (drv, idx) {
      return {
        id: drv.number,
        car_number: drv.number,
        name: drv.name || ("#" + drv.number),
        color: drv.color || "#e10600",
        team: drv.team || "",
        photo_url: drv.photo_url || "",
        logo_url: SB.getTeamLogo ? SB.getTeamLogo(drv.team) : "",
        position: { x: 0, y: 0, z: 0 },
        delta: 0,
        interval: 0,
        laps_behind_leader: 0,
        laps_behind_prev: 0,
        best_lap: null,
        is_in_pit: false,
        current_lap: 0,
        current_sector: 1,
        has_blue_flag: Boolean(drv.blue_flag),
        penalty_seconds: drv.total_penalty_seconds || 0,
        is_fastest_overall: false,
        is_finished: false,
        d_race_m: 0,
        current_lap_time: 0,
        last_lap_time: 0,
        grid_position: drv.grid_position || (idx + 1),
      };
    });
  }

  function updateEnduranceMilestones(endState, hasAnyCarLapped, nowMs) {
    var state = SB.state;
    var isFinalLapPhase = String(endState.phase || "").toLowerCase() === "final_lap";
    var rem = endState.display_time;
    var allowFinal = isFinalLapPhase && (state.hasActiveTimerRun || hasAnyCarLapped);

    if (allowFinal && state.activeFlagState === "none") {
      state.isLapsLeftBannerVisible = true;
      state.lapsLeftMilestone = 1;
      state.milestoneUnit = "LAP";
      return;
    }

    if (rem != null && rem > 0 && state.hasActiveTimerRun && state.activeFlagState === "none") {
      var milestone = rem <= 300 ? 5 : rem <= 600 ? 10 : rem <= 900 ? 15 : null;
      if (milestone !== null) {
        if (state.lastEnduranceMilestone !== milestone) {
          state.lastEnduranceMilestone = milestone;
          state.enduranceMilestoneShownAt = nowMs;
        }
        state.isLapsLeftBannerVisible = (nowMs - (state.enduranceMilestoneShownAt || 0)) < 15000;
        state.lapsLeftMilestone = milestone;
        state.milestoneUnit = "MIN";
        return;
      }
    }

    state.isLapsLeftBannerVisible = false;
    state.lapsLeftMilestone = null;
    state.milestoneUnit = "";
  }

  function processEnduranceState(endState) {
    var state = SB.state;
    state.enduranceData = endState;

    if (typeof endState.display_time === "number") {
      var eSec = Math.max(0, endState.display_time);
      var ePhase = String(endState.phase || "").toLowerCase();
      var eEnded = ePhase === "ended" || ePhase === "finished";
      var eRunning = (ePhase === "racing" || ePhase === "session" || ePhase === "final_lap") &&
        state.activeFlagState !== "red" && !eEnded && eSec > 0;
      if (SB.timer) SB.timer.sync(eSec, true, eRunning);
      else state.sessionTimer = eSec;
      if (state.sessionTimer > 15) state.hasActiveTimerRun = true;
    }

    var endCars = Array.isArray(endState.cars) ? endState.cars : [];
    if (endCars.length > 0 && typeof endCars[0].total_laps === "number") {
      state.currentLap = endCars[0].total_laps;
    }

    var hasAnyCarLapped = endCars.some(function (c) {
      return (c.total_laps && c.total_laps > 0) || (c.total_checkpoints && c.total_checkpoints > 0);
    });

    if (String(endState.phase || "").toLowerCase() === "racing" && (state.sessionTimer === 0 || !endState.display_time) && !hasAnyCarLapped) {
      state.hasActiveTimerRun = false;
      state.lastEnduranceMilestone = null;
      state.enduranceMilestoneShownAt = null;
    }

    var now = Date.now();
    updateEnduranceMilestones(endState, hasAnyCarLapped, now);

    var seenCarNums = Object.create(null);
    for (var i = 0; i < endCars.length; i++) {
      var car = endCars[i];
      var carNum = car.car_number;
      if (!carNum) continue;
      seenCarNums[carNum] = true;

      // Lap time sliders
      var tracker = state.enduranceLapTracker[carNum];
      if (!tracker) {
        state.enduranceLapTracker[carNum] = {
          lastLapCount: typeof car.total_laps === "number" ? car.total_laps : 0,
          lastLapTime: car.last_lap_time || null,
        };
        state.previousLapTimes[carNum] = car.last_lap_time || null;
      } else {
        var lapAdv = car.total_laps != null && car.total_laps > tracker.lastLapCount;
        var timeChg = car.last_lap_time != null && car.last_lap_time > 0 && car.last_lap_time !== tracker.lastLapTime;
        if ((lapAdv || timeChg) && car.last_lap_time > 0) {
          tracker.lastLapCount = car.total_laps != null ? car.total_laps : tracker.lastLapCount;
          tracker.lastLapTime = car.last_lap_time;
          state.previousLapTimes[carNum] = car.last_lap_time;

          var classBest = (endState.class_fastest_laps && car.car_class) ? endState.class_fastest_laps[car.car_class] : null;
          scheduleLapSlider(carNum, {
            driverName: car.active_driver || ("CAR #" + carNum),
            lastLapTime: car.last_lap_time,
            isFastest: classBest != null && Math.abs(car.last_lap_time - classBest) < 0.001,
            isPersonalBest: car.best_lap != null && Math.abs(car.last_lap_time - car.best_lap) < 0.001,
            expiresAt: now + 5000,
          }, 5000);
        }
      }

      // Single source of truth for Driver Swap detection
      var curDriver = car.active_driver;
      if (curDriver) {
        var prev = state.previousDrivers[carNum];
        if (prev && prev !== curDriver) {
          scheduleSwapAlert(carNum, prev, curDriver, now);
        }
        state.previousDrivers[carNum] = curDriver;
      }
    }

    // Prune trackers for cars removed from roster
    var trackedKeys = Object.keys(state.enduranceLapTracker);
    for (var k = 0; k < trackedKeys.length; k++) {
      if (!seenCarNums[trackedKeys[k]]) {
        delete state.enduranceLapTracker[trackedKeys[k]];
        delete state.previousDrivers[trackedKeys[k]];
      }
    }
  }

  function handleMessage(d) {
    if (!d || typeof d !== "object") return;
    var state = SB.state;

    // 1. Session Mode
    if (d.session_mode) applySessionMode(d.session_mode);

    // 2. Flags
    if (d.flags) {
      var f = d.flags;
      var newFlag = "none";
      var secText = "";
      if (f.red_flag) newFlag = "red";
      else if (f.checkered_flag || f.chequered) newFlag = "checkered";
      else if (f.sc_ending) newFlag = "sc_ending";
      else if (f.safety_car) newFlag = "sc";
      else if (f.yellow_flag || f.sector_1 || f.sector_2 || f.sector_3) {
        newFlag = "yellow";
        var secs = [];
        if (f.sector_1) secs.push("S1");
        if (f.sector_2) secs.push("S2");
        if (f.sector_3) secs.push("S3");
        secText = secs.length > 0 ? "SECTOR " + secs.join(" & ") : "";
      } else if (f.formation_lap) newFlag = "formation";
      else if (f.green) newFlag = "green";

      state.activeSectorsText = secText;
      if (newFlag !== state.activeFlagState && hasReceivedInitialFlags && SB.audio) {
        SB.audio.playFlagAlertSound(newFlag);
      }
      hasReceivedInitialFlags = true;
      state.activeFlagState = newFlag;
      if (newFlag === "red" && SB.timer) SB.timer.setRunning(false);
    }

    // 3. Lap & Session Timer (Sprint / Qualifying)
    if (state.mode === "qualifying" && d.qualifying_state && typeof d.qualifying_state.display_time === "number") {
      var qSec = Math.max(0, d.qualifying_state.display_time);
      var qPhase = String(d.qualifying_state.phase || "").toLowerCase();
      var qRunning = qPhase !== "ended" && state.activeFlagState !== "red" && qSec > 0;
      if (SB.timer) SB.timer.sync(qSec, true, qRunning);
      else state.sessionTimer = qSec;
      state.qualifyingData = d.qualifying_state;
    } else if (state.mode !== "endurance") {
      if (typeof d.session_time === "number") {
        var rSec = Math.max(0, d.session_time);
        var rFinished = state.activeFlagState === "checkered" ||
          d.race_state === "Finished" || d.race_state === "FINISHED" ||
          Boolean(d.flags && (d.flags.checkered_flag || d.flags.chequered));
        var rRunning = rSec > 0 && state.activeFlagState !== "red" && !rFinished;
        if (SB.timer) SB.timer.sync(rSec, false, rRunning);
        else state.sessionTimer = rSec;
      }
      if (typeof d.leader_lap === "number") state.currentLap = d.leader_lap;
      if (typeof d.total_laps === "number") state.totalLaps = d.total_laps;
    }

    if (d.team_logos && SB.setTeamLogos) SB.setTeamLogos(d.team_logos);

    // 4. Standings (Sprint / Qualifying)
    var hasLiveTelem = Array.isArray(d.drivers_telemetry) && d.drivers_telemetry.length > 0;
    if (hasLiveTelem) {
      state.entries = d.drivers_telemetry.map(mapTelemetryEntry);
      if (state.mode !== "endurance") {
        var nowTime = Date.now();
        var seenSprint = Object.create(null);
        for (var i = 0; i < d.drivers_telemetry.length; i++) {
          var dt = d.drivers_telemetry[i];
          var dId = dt.driver_id;
          if (!dId) continue;
          seenSprint[dId] = true;
          var prevLap = state.previousLapTimes[dId];
          var lastLap = dt.last_lap_time;
          if (lastLap != null && lastLap > 0 && lastLap !== prevLap) {
            state.previousLapTimes[dId] = lastLap;
            if (prevLap != null) {
              scheduleLapSlider(dId, {
                driverName: dt.driver_name || ("#" + dId),
                lastLapTime: lastLap,
                isFastest: Boolean(dt.is_fastest_overall),
                isPersonalBest: dt.best_lap != null && Math.abs(lastLap - dt.best_lap) < 0.001,
                expiresAt: nowTime + 6000,
              }, 6000);
            }
          }
        }
        var oldLapKeys = Object.keys(state.previousLapTimes);
        for (var oi = 0; oi < oldLapKeys.length; oi++) {
          if (!seenSprint[oldLapKeys[oi]]) delete state.previousLapTimes[oldLapKeys[oi]];
        }
      }
    } else if (Array.isArray(d.scoreboard) && d.scoreboard.length > 0) {
      state.entries = d.scoreboard;
    } else if (state.mode !== "endurance") {
      if (Array.isArray(d.drivers) && d.drivers.length > 0) {
        state.entries = mapGridDrivers(d.drivers);
      } else if (Array.isArray(d.drivers_telemetry) || Array.isArray(d.drivers)) {
        state.entries = [];
        state.previousLapTimes = {};
        state.previousPositions = {};
        state.hasInitialSprintStandings = false;
      }
    }

    // 5. Endurance State
    if (d.endurance_state) processEnduranceState(d.endurance_state);

    if (SB.render) {
      SB.render.renderHeader();
      SB.render.renderBanners();
      SB.render.renderStandings();
    }
    if (SB.trackMap) SB.trackMap.updateCarMarkers(state.entries);
  }

  // ─── WebSocket Connections (/ws?role=board & /ws_cef relay) ───────────────

  function scheduleCefReconnect() {
    if (cefReconnectTimer) return;
    cefReconnectTimer = setTimeout(function () {
      cefReconnectTimer = null;
      connectWsCef();
    }, 2000);
  }

  function connectWsCef() {
    if (wsCef && (wsCef.readyState === WebSocket.OPEN || wsCef.readyState === WebSocket.CONNECTING)) return;
    var query = "/ws?role=board";
    var tid = window.NUI ? window.NUI.getTabId("raceroom_sb_tab_id", "sb") : "";
    if (tid) query += "&tab_id=" + encodeURIComponent(tid);
    var url = (window.NUI && window.NUI.wsUrl(query)) || ("ws://127.0.0.1:6767" + query);

    try {
      wsCef = new WebSocket(url);
    } catch (_) {
      wsCef = null;
      scheduleCefReconnect();
      return;
    }

    wsCef.onmessage = function (e) {
      if (window._scoreboardTestMode) return;
      try { handleMessage(JSON.parse(e.data)); } catch (_) { /* ignore */ }
    };
    wsCef.onclose = function () {
      if (this !== wsCef) return;
      wsCef = null;
      scheduleCefReconnect();
    };
    wsCef.onerror = function () {
      if (this !== wsCef) return;
      if (wsCef) { try { wsCef.close(); } catch (_) {} }
    };
  }

  function scheduleRelayReconnect() {
    if (relayReconnectTimer) return;
    if (!isFiveMEnvironment() && (!relayPending || relayFailCount >= 3)) return;
    relayReconnectTimer = setTimeout(function () {
      relayReconnectTimer = null;
      connectWsRelay(true);
    }, 3000);
  }

  function flushRelay() {
    if (!wsRelay || wsRelay.readyState !== WebSocket.OPEN || !relayPending) return;
    try {
      wsRelay.send(JSON.stringify(relayPending));
      relayPending = null;
    } catch (_) { /* keep pending for retry */ }
  }

  function connectWsRelay(force) {
    if (wsRelay) return;
    if (!force && !isFiveMEnvironment()) return;
    var url = (window.NUI && window.NUI.wsUrl("/ws_cef")) || "ws://127.0.0.1:6767/ws_cef";

    try {
      wsRelay = new WebSocket(url);
    } catch (_) {
      wsRelay = null;
      relayFailCount += 1;
      scheduleRelayReconnect();
      return;
    }

    wsRelay.onopen = function () {
      relayFailCount = 0;
      flushRelay();
    };
    wsRelay.onclose = function () {
      if (this !== wsRelay) return;
      wsRelay = null;
      relayFailCount += 1;
      scheduleRelayReconnect();
    };
    wsRelay.onerror = function () {
      if (this !== wsRelay) return;
      if (wsRelay) { try { wsRelay.close(); } catch (_) {} }
    };
  }

  function queueRelay(patch) {
    if (!patch) return;
    if (patch.scoreboard === undefined && patch.set_time === undefined && patch.total_laps === undefined) return;
    if (!wsRelay) connectWsRelay(true);

    relayPending = relayPending || {};
    if (patch.scoreboard !== undefined) relayPending.scoreboard = patch.scoreboard;
    if (patch.set_time !== undefined) relayPending.set_time = patch.set_time;
    if (patch.total_laps !== undefined) relayPending.total_laps = patch.total_laps;

    if (!relayTimer) {
      relayTimer = setTimeout(function () {
        relayTimer = null;
        flushRelay();
      }, 100);
    }
  }

  // ─── FiveM NUI Window Bridge ──────────────────────────────────────────────

  var sbBridge = {
    setTime: function (seconds) {
      if (seconds === undefined || seconds === null || seconds === "" || isNaN(Number(seconds))) return;
      queueRelay({ set_time: Math.max(0, Number(seconds)) });
    },

    setLap: function (currentLap, totalLaps) {
      if (totalLaps !== undefined && totalLaps !== null && totalLaps !== "" && !isNaN(Number(totalLaps))) {
        var t = Math.max(0, parseInt(totalLaps, 10) || 0);
        queueRelay({ total_laps: t });
        if (SB.state.mode !== "endurance") SB.state.totalLaps = t;
      }
      if (SB.state.mode !== "endurance") {
        if (currentLap !== undefined && currentLap !== null && currentLap !== "" && !isNaN(Number(currentLap))) {
          SB.state.currentLap = Math.max(0, parseInt(currentLap, 10) || 0);
        }
        if (SB.render) SB.render.renderHeader();
      }
    },

    setRaceMode: function (mode) {
      if (SB.isEndurancePage()) {
        SB.state.mode = "endurance";
        window._forcedMode = true;
        return;
      }
      if (SB.isScoreboardPage() && mode === "endurance") return;
      if (mode === "race" || mode === "qualifying" || mode === "endurance" || mode === "sprint") {
        var target = mode === "sprint" ? "race" : mode;
        SB.state.mode = target;
        window._forcedMode = true;
        if (document.body) document.body.setAttribute("data-mode", target);
        if (SB.render) {
          SB.render.renderHeader();
          SB.render.renderStandings(true);
        }
        if (SB.autoCycles) {
          if (target === "endurance") SB.autoCycles.startWecAutoCycle();
          else if (target === "race") SB.autoCycles.startF1AutoCycle();
          else SB.autoCycles.stopAllCycles();
        }
      }
    },

    updateScoreboard: function (data) {
      try {
        var entries = typeof data === "string" ? JSON.parse(data) : data;
        if (!Array.isArray(entries)) return;
        if (SB.trackMap) SB.trackMap.updateCarMarkers(entries);
        queueRelay({ scoreboard: entries });

        var state = SB.state;
        if ((!state.entries || state.entries.length === 0) && state.mode !== "endurance") {
          state.entries = entries.map(function (e, idx) {
            var cNum = e.car_number != null ? e.car_number : (e.id != null ? e.id : idx + 1);
            return {
              id: cNum,
              car_number: cNum,
              name: e.name || "",
              color: e.color || "#e10600",
              team: e.team || "",
              logo_url: e.logo_url || "",
              position: e.position || { x: 0, y: 0, z: 0 },
              delta: e.time_diff || 0,
              interval: e.time_diff || 0,
              best_lap: e.best_lap || null,
              is_in_pit: Boolean(e.in_pit || e.is_in_pit),
              current_lap: e.current_lap || 0,
              current_sector: e.current_sector || 1,
              has_blue_flag: Boolean(e.has_blue_flag),
              penalty_seconds: e.penalty_seconds || 0,
              is_fastest_overall: Boolean(e.is_fastest_overall),
              is_finished: Boolean(e.is_finished),
              d_race_m: e.d_race_m || 0,
              current_lap_time: e.current_lap_time || 0,
              last_lap_time: e.last_lap_time || 0,
            };
          });
          if (SB.render) SB.render.renderStandings();
        }
      } catch (_) { /* ignore malformed FiveM payload */ }
    },

    setTimeMode: function (mode, autoCycle) {
      if (mode === "leader" || mode === "interval" || mode === "bestlap") SB.state.timeMode = mode;
      if (typeof autoCycle === "boolean") SB.state.autoCycleTimeMode = autoCycle;
      if (SB.render) {
        SB.render.renderHeader();
        SB.render.renderStandings();
      }
    },

    setAutoCycle: function (enabled) {
      SB.state.autoCycleTimeMode = !!enabled;
      if (!SB.autoCycles) return;
      if (!SB.state.autoCycleTimeMode) {
        SB.autoCycles.stopAllCycles();
      } else if (SB.state.mode === "endurance") {
        SB.autoCycles.startWecAutoCycle();
      } else if (SB.state.mode === "race") {
        SB.autoCycles.startF1AutoCycle();
      }
    },

    setEnduranceDisplayMode: function (mode) {
      if (mode === "overall" || mode === "class_grouped") {
        SB.state.enduranceDisplayMode = mode;
        if (SB.render) {
          SB.render.renderHeader();
          SB.render.renderStandings(true);
        }
      }
    },

    getState: function () { return SB.state; },
  };

  function handleWindowMessage(e) {
    try {
      var d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      if (!d || typeof d !== "object") return;
      if (d.functionName && typeof sbBridge[d.functionName] === "function") {
        sbBridge[d.functionName].apply(null, d.arguments || []);
        return;
      }
      var action = d.action || d.type;
      if (action === "updateScoreboard" || action === "scoreboard") {
        var payload = d.data !== undefined ? d.data : d.entries !== undefined ? d.entries : d.scoreboard !== undefined ? d.scoreboard : d.arguments ? d.arguments[0] : null;
        if (payload) sbBridge.updateScoreboard(payload);
        if (d.set_time !== undefined) sbBridge.setTime(d.set_time);
        if (d.current_lap !== undefined) sbBridge.setLap(d.current_lap, d.total_laps);
      } else if (action === "setTime") sbBridge.setTime(d.seconds !== undefined ? d.seconds : d.time);
      else if (action === "setLap") sbBridge.setLap(d.current_lap !== undefined ? d.current_lap : d.lap, d.total_laps !== undefined ? d.total_laps : d.total);
      else if (action === "setRaceMode") sbBridge.setRaceMode(d.mode);
      else if (action === "setTimeMode") sbBridge.setTimeMode(d.mode, d.autoCycle);
      else if (action === "setAutoCycle") sbBridge.setAutoCycle(d.enabled);
      else if (action === "setEnduranceDisplayMode") sbBridge.setEnduranceDisplayMode(d.mode);
    } catch (_) { /* ignore malformed postMessage */ }
  }

  function setupBridge() {
    if (window.NUI) {
      window.NUI.bindWindowBridge(sbBridge, BRIDGE_METHODS, "_sbQueue", "_sbBridgeReady", "_sbBridge");
    }
    window.addEventListener("message", handleWindowMessage);
    connectWsRelay(false);
  }

  // ─── Teams Registry Poll & Teardown ───────────────────────────────────────

  function fetchTeams() {
    fetch("/api/teams")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (teams) {
        if (!Array.isArray(teams)) return;
        SB.state.teams = teams;
        for (var i = 0; i < teams.length; i++) {
          if (teams[i].name && teams[i].logo_url) SB.registerTeamLogo(teams[i].name, teams[i].logo_url);
        }
        if (SB.render) SB.render.renderStandings(true);
      })
      .catch(function () {});
  }

  function closeSocket(sock) {
    if (!sock) return;
    try {
      sock.onopen = null;
      sock.onmessage = null;
      sock.onclose = null;
      sock.onerror = null;
      sock.close();
    } catch (_) { /* noop */ }
  }

  function teardownAll() {
    if (cefReconnectTimer) { clearTimeout(cefReconnectTimer); cefReconnectTimer = null; }
    if (relayReconnectTimer) { clearTimeout(relayReconnectTimer); relayReconnectTimer = null; }
    if (relayTimer) { clearTimeout(relayTimer); relayTimer = null; }
    if (teamsPollTimer) { clearInterval(teamsPollTimer); teamsPollTimer = null; }
    sliderTimers = clearTimerMap(sliderTimers);
    swapTimers = clearTimerMap(swapTimers);
    closeSocket(wsCef); wsCef = null;
    closeSocket(wsRelay); wsRelay = null;

    if (SB.autoCycles) SB.autoCycles.stopAllCycles();
    if (SB.timer) SB.timer.stopTicker();
    if (SB.banners && SB.banners.cleanup) SB.banners.cleanup();
    if (SB.renderComponents && SB.renderComponents.cleanup) SB.renderComponents.cleanup();
    if (SB.trackMap && SB.trackMap.cleanup) SB.trackMap.cleanup();
    if (SB.autoScale && SB.autoScale.cleanup) SB.autoScale.cleanup();
    if (SB.audio && SB.audio.cancelPendingTone) SB.audio.cancelPendingTone();
  }

  function init() {
    SB.cacheDom();
    if (SB.autoScale) SB.autoScale.init();

    var path = (window.location && window.location.pathname) || "";
    var search = (window.location && window.location.search) || "";

    if (SB.isEndurancePage()) {
      SB.state.mode = "endurance";
      SB.state.enduranceDisplayMode = "class_grouped";
      window._forcedMode = true;
      if (document.body) document.body.setAttribute("data-mode", "endurance");
    } else if (path.indexOf("/qualifying") !== -1 || search.indexOf("qualifying") !== -1) {
      SB.state.mode = "qualifying";
      window._forcedMode = true;
      window._practiceDisplay = false;
      if (document.body) document.body.setAttribute("data-mode", "qualifying");
    } else if (path.indexOf("/practice") !== -1 || path.indexOf("/pratice") !== -1 || search.indexOf("practice") !== -1 || search.indexOf("pratice") !== -1) {
      SB.state.mode = "qualifying";
      window._forcedMode = true;
      window._practiceDisplay = true;
      if (document.body) document.body.setAttribute("data-mode", "qualifying");
    } else {
      SB.state.mode = "race";
      if (document.body && !document.body.getAttribute("data-mode")) {
        document.body.setAttribute("data-mode", "race");
      }
    }

    fetchTeams();
    if (!teamsPollTimer) teamsPollTimer = setInterval(fetchTeams, 30000);

    setupBridge();

    if (SB.render) {
      SB.render.renderHeader();
      SB.render.renderBanners();
      SB.render.renderStandings(true);
    }

    if (SB.autoCycles) {
      if (SB.state.mode === "endurance") SB.autoCycles.startWecAutoCycle();
      else if (SB.state.mode === "race") SB.autoCycles.startF1AutoCycle();
    }

    if (SB.trackMap) {
      SB.trackMap.fetchTrackDef();
      SB.trackMap.startPolling();
    }

    connectWsCef();
  }

  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", teardownAll);
    window.addEventListener("pagehide", teardownAll);
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) {
        if (SB.autoScale) SB.autoScale.init();
        if (!teamsPollTimer) teamsPollTimer = setInterval(fetchTeams, 30000);
        if (SB.trackMap) SB.trackMap.startPolling();
        if (SB.autoCycles && SB.state.mode === "endurance" && SB.state.autoCycleTimeMode) {
          SB.autoCycles.startWecAutoCycle();
        }
        connectWsCef();
        connectWsRelay(false);
      }
    });
  }

  SB.wsBridge = {
    connectWsCef: connectWsCef,
    connectWsRelay: connectWsRelay,
    handleMessage: handleMessage,
    setupBridge: setupBridge,
    teardownAll: teardownAll,
    sbBridge: sbBridge,
  };
  SB.init = init;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
