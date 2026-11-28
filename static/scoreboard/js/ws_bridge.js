(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  var wsCef = null;
  var sliderTimers = {};
  var swapTimers = {};
  var hasReceivedInitialFlags = false;

  function getTabId() {
    try {
      var tid = sessionStorage.getItem("raceroom_sb_tab_id");
      if (!tid) {
        tid = "sb_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now();
        sessionStorage.setItem("raceroom_sb_tab_id", tid);
      }
      return tid;
    } catch (e) {
      return "";
    }
  }

  function connectWsCef() {
    if (wsCef && (wsCef.readyState === WebSocket.OPEN || wsCef.readyState === WebSocket.CONNECTING)) {
      return;
    }
    var state = window.Scoreboard.state;
    var protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    var host = window.location.host || "127.0.0.1:6767";
    var wsUrl = protocol + "//" + host + "/ws?role=board";
    var tid = getTabId();
    if (tid) {
      wsUrl += "&tab_id=" + encodeURIComponent(tid);
    }

    try {
      wsCef = new WebSocket(wsUrl);
      wsCef.onmessage = function (e) {
        if (window._scoreboardTestMode) return;
        try {
          var d = JSON.parse(e.data);
          if (!d) return;

          // 1. Session Mode
          if (d.session_mode) {
            var path = window.location.pathname || "";
            var bodyMode = document.body ? document.body.getAttribute("data-mode") : "";
            var isEndurancePage = bodyMode === "endurance" || path.indexOf("/endurance") !== -1;
            var isScoreboardPage = bodyMode === "race" || path.indexOf("/scoreboard") !== -1 || path.indexOf("/cef") !== -1;

            if (isEndurancePage) {
              state.mode = "endurance";
              if (document.body) document.body.setAttribute("data-mode", "endurance");
            } else if (isScoreboardPage) {
              // Scoreboard page is dedicated to sprint / qualifying circuit racing
              var targetMode = d.session_mode === "qualifying" ? "qualifying" : "race";
              if (state.mode !== targetMode && !window._forcedMode) {
                state.mode = targetMode;
                if (document.body) document.body.setAttribute("data-mode", targetMode);
              }
            } else {
              var mappedMode = d.session_mode === "sprint" ? "race" : d.session_mode;
              if (mappedMode === "endurance" || mappedMode === "qualifying" || mappedMode === "race") {
                if (state.mode !== mappedMode && !window._forcedMode) {
                  state.mode = mappedMode;
                  if (document.body) document.body.setAttribute("data-mode", mappedMode);
                }
              }
            }
          }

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
            }
            else if (f.formation_lap) newFlag = "formation";
            else if (f.green) newFlag = "green";

            state.activeSectorsText = secText;

            if (newFlag !== state.activeFlagState && hasReceivedInitialFlags && window.Scoreboard.audio) {
              window.Scoreboard.audio.playFlagAlertSound(newFlag);
            }
            hasReceivedInitialFlags = true;
            state.activeFlagState = newFlag;
            if (window.Scoreboard.timer) {
              if (newFlag === "red") {
                window.Scoreboard.timer.setRunning(false);
              } else if (newFlag === "green") {
                window.Scoreboard.timer.setRunning(true);
              }
            }
          }

          // 3. Lap & Session Time (Sprint / Qualifying / Endurance)
          if (state.mode === "qualifying" && d.qualifying_state && typeof d.qualifying_state.display_time === "number") {
            var qSec = Math.max(0, d.qualifying_state.display_time);
            var qPhase = (d.qualifying_state.phase || "").toLowerCase();
            var qIsRed = state.activeFlagState === "red";
            var qRunning = qPhase !== "ended" && !qIsRed && qSec > 0;
            if (window.Scoreboard.timer) {
              window.Scoreboard.timer.sync(qSec, true, qRunning);
            } else {
              state.sessionTimer = qSec;
            }
            state.qualifyingData = d.qualifying_state;
          } else if (state.mode !== "endurance") {
            if (typeof d.session_time === "number") {
              var rSec = Math.max(0, d.session_time);
              var rIsRed = state.activeFlagState === "red";
              // Sprint displays the RAW FiveM value as-is (no 1200s buffer),
              // counting UP (elapsed). Run while time flows and the race
              // isn't stopped: red pauses, checkered/finish stops.
              // Never gate on green — it auto-clears ~10s after being set,
              // which froze the display mid-race.
              var rIsFinished = state.activeFlagState === "checkered" ||
                (d.race_state === "Finished" || d.race_state === "FINISHED") ||
                ((d.flags && (d.flags.checkered_flag || d.flags.chequered)) ? true : false);
              var rRunning = rSec > 0 && !rIsRed && !rIsFinished;
              if (window.Scoreboard.timer) {
                window.Scoreboard.timer.sync(rSec, false, rRunning);
              } else {
                state.sessionTimer = rSec;
              }
            }
            if (typeof d.leader_lap === "number") state.currentLap = d.leader_lap;
            if (typeof d.total_laps === "number") state.totalLaps = d.total_laps;
          }

          // 3b. Dynamic team logos from database
          if (d.team_logos && window.Scoreboard.setTeamLogos) {
            window.Scoreboard.setTeamLogos(d.team_logos);
          }

          // 4. Standings & Endurance State
          // Map backend drivers_telemetry to entries (authoritative standings & position data)
          if (d.drivers_telemetry && Array.isArray(d.drivers_telemetry) && d.drivers_telemetry.length > 0) {
            state.entries = d.drivers_telemetry.map(function (dt) {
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
            });
            // Track lap time updates for sprint scoreboard (skip in endurance mode)
            if (state.mode !== "endurance") {
              var nowTime = Date.now();
              d.drivers_telemetry.forEach(function (dt) {
                var dId = dt.driver_id;
                if (!dId) return;
                var prevLap = state.previousLapTimes[dId];
                var lastLap = dt.last_lap_time;
                if (lastLap != null && lastLap > 0 && lastLap !== prevLap) {
                  state.previousLapTimes[dId] = lastLap;
                  if (prevLap != null) {
                    var isFastest = Boolean(dt.is_fastest_overall);
                    var isPb = (dt.best_lap != null && Math.abs(lastLap - dt.best_lap) < 0.001);
                    var delta = (dt.best_lap != null && dt.best_lap > 0) ? (lastLap - dt.best_lap) : null;
                    state.lapSliders[dId] = {
                      driverName: dt.driver_name || ("#" + dId),
                      lastLapTime: lastLap,
                      isFastest: isFastest,
                      isPersonalBest: isPb,
                      expiresAt: nowTime + 6000,
                    };
                    if (sliderTimers[dId]) clearTimeout(sliderTimers[dId]);
                    sliderTimers[dId] = setTimeout(function () {
                      delete sliderTimers[dId];
                      if (state.lapSliders) delete state.lapSliders[dId];
                      if (window.Scoreboard.render) {
                        window.Scoreboard.render.renderStandings(true);
                      }
                    }, 6050);
                  }
                }
              });
            }
          } else if (d.scoreboard && Array.isArray(d.scoreboard)) {
            state.entries = d.scoreboard;
          }

          // 4b. Pre-Race Grid Fallback: if no active telemetry entries yet, populate from registered drivers
          if (state.mode !== "endurance") {
            var hasLiveTelemetry = (d.drivers_telemetry && Array.isArray(d.drivers_telemetry) && d.drivers_telemetry.length > 0);
            if (!hasLiveTelemetry && Array.isArray(d.drivers) && d.drivers.length > 0) {
              var gridDrivers = d.drivers.slice().sort(function (a, b) {
                var gA = (a.grid_position != null && a.grid_position > 0) ? a.grid_position : (a.number || 999);
                var gB = (b.grid_position != null && b.grid_position > 0) ? b.grid_position : (b.number || 999);
                if (gA !== gB) return gA - gB;
                return (a.number || 0) - (b.number || 0);
              });
              state.entries = gridDrivers.map(function (drv, idx) {
                var pos = idx + 1;
                return {
                  id: drv.number,
                  car_number: drv.number,
                  name: drv.name || ("#" + drv.number),
                  color: drv.color || "#e10600",
                  team: drv.team || "",
                  photo_url: drv.photo_url || "",
                  logo_url: window.Scoreboard.getTeamLogo ? window.Scoreboard.getTeamLogo(drv.team) : "",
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
                  grid_position: drv.grid_position || pos,
                };
              });
            }
          }
          if (d.endurance_state) {
            state.enduranceData = d.endurance_state;
            // Derive session timer from endurance display_time
            if (typeof d.endurance_state.display_time === "number") {
              var eSec = Math.max(0, d.endurance_state.display_time);
              var ePhase = (d.endurance_state.phase || "").toLowerCase();
              var eIsRed = state.activeFlagState === "red";
              var eIsEnded = ePhase === "ended" || ePhase === "finished";
              var eRunning = (ePhase === "racing" || ePhase === "session" || ePhase === "final_lap") && !eIsRed && !eIsEnded && eSec > 0;
              if (window.Scoreboard.timer) {
                window.Scoreboard.timer.sync(eSec, true, eRunning);
              } else {
                state.sessionTimer = eSec;
              }
              if (state.sessionTimer > 15) {
                state.hasActiveTimerRun = true;
              }
            }

            var endCars = d.endurance_state.cars || [];
            if (endCars.length > 0 && typeof endCars[0].total_laps === "number") {
              state.currentLap = endCars[0].total_laps;
            }

            var hasAnyCarLapped = endCars.some(function (c) {
              return (c.total_laps && c.total_laps > 0) || (c.total_checkpoints && c.total_checkpoints > 0);
            });

            // If session was reset, clear active timer guard
            if ((d.endurance_state.phase || "").toLowerCase() === "racing" && (state.sessionTimer === 0 || !d.endurance_state.display_time) && !hasAnyCarLapped) {
              state.hasActiveTimerRun = false;
              state.lastEnduranceMilestone = null;
              state.enduranceMilestoneShownAt = null;
            }

            var now = Date.now();

            // Endurance milestone banners
            var isFinalLapPhase = (d.endurance_state.phase || "").toLowerCase() === "final_lap";
            var remainingSec = d.endurance_state.display_time;
            var allowFinalLap = isFinalLapPhase && (state.hasActiveTimerRun || hasAnyCarLapped);

            if (allowFinalLap && state.activeFlagState === "none") {
              state.isLapsLeftBannerVisible = true;
              state.lapsLeftMilestone = 1;
              state.milestoneUnit = "LAP";
            } else if (remainingSec != null && remainingSec <= 300 && remainingSec > 0 && state.hasActiveTimerRun && state.activeFlagState === "none") {
              if (state.lastEnduranceMilestone !== 5) {
                state.lastEnduranceMilestone = 5;
                state.enduranceMilestoneShownAt = now;
              }
              if (now - (state.enduranceMilestoneShownAt || 0) < 15000) {
                state.isLapsLeftBannerVisible = true;
                state.lapsLeftMilestone = 5;
                state.milestoneUnit = "MIN";
              } else {
                state.isLapsLeftBannerVisible = false;
              }
            } else if (remainingSec != null && remainingSec <= 600 && remainingSec > 300 && state.hasActiveTimerRun && state.activeFlagState === "none") {
              if (state.lastEnduranceMilestone !== 10) {
                state.lastEnduranceMilestone = 10;
                state.enduranceMilestoneShownAt = now;
              }
              if (now - (state.enduranceMilestoneShownAt || 0) < 15000) {
                state.isLapsLeftBannerVisible = true;
                state.lapsLeftMilestone = 10;
                state.milestoneUnit = "MIN";
              } else {
                state.isLapsLeftBannerVisible = false;
              }
            } else if (remainingSec != null && remainingSec <= 900 && remainingSec > 600 && state.hasActiveTimerRun && state.activeFlagState === "none") {
              if (state.lastEnduranceMilestone !== 15) {
                state.lastEnduranceMilestone = 15;
                state.enduranceMilestoneShownAt = now;
              }
              if (now - (state.enduranceMilestoneShownAt || 0) < 15000) {
                state.isLapsLeftBannerVisible = true;
                state.lapsLeftMilestone = 15;
                state.milestoneUnit = "MIN";
              } else {
                state.isLapsLeftBannerVisible = false;
              }
            } else {
              state.isLapsLeftBannerVisible = false;
              state.lapsLeftMilestone = null;
              state.milestoneUnit = "";
            }

            // Lap Time Sliders
            state.enduranceLapTracker = state.enduranceLapTracker || {};
            endCars.forEach(function (car) {
              var carNum = car.car_number;
              if (!carNum) return;
              var tracker = state.enduranceLapTracker[carNum];

              // Baseline snapshot initialization on first packet
              if (!tracker) {
                state.enduranceLapTracker[carNum] = {
                  lastLapCount: (typeof car.total_laps === "number") ? car.total_laps : 0,
                  lastLapTime: car.last_lap_time || null,
                };
                state.previousLapTimes[carNum] = car.last_lap_time || null;
                return;
              }

              var hasLapAdvanced = (car.total_laps != null && car.total_laps > tracker.lastLapCount);
              var hasTimeChanged = (car.last_lap_time != null && car.last_lap_time > 0 && car.last_lap_time !== tracker.lastLapTime);

              if ((hasLapAdvanced || hasTimeChanged) && car.last_lap_time != null && car.last_lap_time > 0) {
                tracker.lastLapCount = (car.total_laps != null) ? car.total_laps : tracker.lastLapCount;
                tracker.lastLapTime = car.last_lap_time;
                state.previousLapTimes[carNum] = car.last_lap_time;

                var classBest = (d.endurance_state.class_fastest_laps && car.car_class) ? d.endurance_state.class_fastest_laps[car.car_class] : null;
                var isFastest = (classBest != null && Math.abs(car.last_lap_time - classBest) < 0.001);
                var isPb = (car.best_lap != null && Math.abs(car.last_lap_time - car.best_lap) < 0.001);

                state.lapSliders[carNum] = {
                  driverName: car.active_driver || ("CAR #" + carNum),
                  lastLapTime: car.last_lap_time,
                  isFastest: isFastest,
                  isPersonalBest: isPb,
                  expiresAt: now + 5000,
                };

                if (sliderTimers[carNum]) clearTimeout(sliderTimers[carNum]);
                sliderTimers[carNum] = setTimeout(function () {
                  delete sliderTimers[carNum];
                  if (state.lapSliders) delete state.lapSliders[carNum];
                  if (window.Scoreboard.render) {
                    window.Scoreboard.render.renderStandings(true);
                  }
                }, 5050);
              }
            });

            // Driver Swap Detection
            endCars.forEach(function (car) {
              var carNum = car.car_number;
              if (!carNum) return;
              var curDriver = car.active_driver;
              if (curDriver) {
                var prev = state.previousDrivers[carNum];
                if (prev && prev !== curDriver) {
                  state.driverSwapAlerts[carNum] = {
                    prevDriver: prev,
                    newDriver: curDriver,
                    expiresAt: now + 20000,
                  };
                  if (swapTimers[carNum]) clearTimeout(swapTimers[carNum]);
                  swapTimers[carNum] = setTimeout(function () {
                    delete swapTimers[carNum];
                    if (state.driverSwapAlerts) delete state.driverSwapAlerts[carNum];
                    if (window.Scoreboard.render) {
                      window.Scoreboard.render.renderStandings(true);
                    }
                  }, 20050);
                }
                state.previousDrivers[carNum] = curDriver;
              }
            });
          }

          if (window.Scoreboard.render) {
            window.Scoreboard.render.renderHeader();
            window.Scoreboard.render.renderBanners();
            window.Scoreboard.render.renderStandings();
          }
          if (window.Scoreboard.trackMap) {
            window.Scoreboard.trackMap.updateCarMarkers(state.entries);
          }
        } catch (err) {
          console.error("[Scoreboard] WebSocket onmessage error:", err);
        }
      };

      wsCef.onclose = function () {
        if (this !== wsCef) return;
        wsCef = null;
        setTimeout(connectWsCef, 2000);
      };
      wsCef.onerror = function () {
        if (this !== wsCef) return;
        if (wsCef) {
          try { wsCef.close(); } catch (err) {}
        }
      };
    } catch (e) {
      wsCef = null;
      setTimeout(connectWsCef, 2000);
    }
  }

  // ─── WebSocket Relay to Server (/ws_cef) ───────────────────────────
  var wsRelay = null;
  var relayPending = null;
  var relayTimer = null;
  var isFiveM = (typeof window.GetParentResourceName === "function") ||
                (typeof window.invokeNative !== "undefined") ||
                (Array.isArray(window._sbQueue) && window._sbQueue.length > 0);

  function isFiveMEnvironment() {
    if (isFiveM) return true;
    if ((typeof window.GetParentResourceName === "function") ||
        (typeof window.invokeNative !== "undefined") ||
        (Array.isArray(window._sbQueue) && window._sbQueue.length > 0)) {
      isFiveM = true;
      return true;
    }
    return false;
  }

  function connectWsRelay(force) {
    if (wsRelay) return;
    if (!force && !isFiveMEnvironment()) return;

    var protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    var host = window.location.host || "127.0.0.1:6767";

    try {
      wsRelay = new WebSocket(protocol + "//" + host + "/ws_cef");
      wsRelay.onopen = function () {
        flushRelay();
      };
      wsRelay.onclose = function () {
        if (this !== wsRelay) return;
        wsRelay = null;
        if (isFiveMEnvironment() || relayPending) {
          setTimeout(function () { connectWsRelay(true); }, 3000);
        }
      };
      wsRelay.onerror = function () {
        if (this !== wsRelay) return;
        if (wsRelay) {
          try { wsRelay.close(); } catch (err) {}
        }
      };
    } catch (e) {
      wsRelay = null;
      if (isFiveMEnvironment() || relayPending) {
        setTimeout(function () { connectWsRelay(true); }, 3000);
      }
    }
  }

  function queueRelay(patch) {
    if (!patch) return;
    if (patch.scoreboard === undefined && patch.set_time === undefined && patch.total_laps === undefined) return;

    if (!wsRelay) {
      connectWsRelay(true);
    }

    relayPending = relayPending || {};
    if (patch.scoreboard !== undefined) {
      relayPending.scoreboard = patch.scoreboard;
    }
    if (patch.set_time !== undefined) {
      relayPending.set_time = patch.set_time;
    }
    if (patch.total_laps !== undefined) {
      relayPending.total_laps = patch.total_laps;
    }

    if (!relayTimer) {
      relayTimer = setTimeout(function () {
        relayTimer = null;
        flushRelay();
      }, 100);
    }
  }

  function flushRelay() {
    if (!wsRelay || wsRelay.readyState !== WebSocket.OPEN || !relayPending) return;
    try {
      wsRelay.send(JSON.stringify(relayPending));
      relayPending = null;
    } catch (e) {}
  }

  var sbBridge = {
    setTime: function (seconds) {
      // Relay-only: backend stores the RAW FiveM countdown, the visual DOM
      // strictly reads the processed value back from the server
      // (sprint: raw as-is; endurance/qualifying: raw - 1200s buffer).
      // No optimistic local timer.sync here — it fought the server value
      // and froze the display. Skip non-numeric input so a missing
      // argument never relays a spurious 0 that would zero the countdown.
      if (seconds === undefined || seconds === null || isNaN(Number(seconds))) return;
      var s = Math.max(0, Number(seconds));
      queueRelay({ set_time: s });
    },

    setLap: function (currentLap, totalLaps) {
      if (totalLaps !== undefined) {
        var t = parseInt(totalLaps, 10) || 0;
        queueRelay({ total_laps: t });
      }

      // In endurance mode, leader lap comes strictly from backend EnduranceEngine.
      if (window.Scoreboard.state.mode !== "endurance") {
        if (currentLap !== undefined) {
          window.Scoreboard.state.currentLap = parseInt(currentLap, 10) || 0;
        }
        if (totalLaps !== undefined) {
          window.Scoreboard.state.totalLaps = parseInt(totalLaps, 10) || 0;
        }
        if (window.Scoreboard.render) window.Scoreboard.render.renderHeader();
      }
    },

    setRaceMode: function (mode) {
      // If running inside the endurance scoreboard overlay (/endurance), lock mode to endurance.
      var isEndurancePage = (document.body && document.body.getAttribute("data-mode") === "endurance") ||
                            (window.location.pathname || "").indexOf("/endurance") !== -1;
      if (isEndurancePage) {
        window.Scoreboard.state.mode = "endurance";
        window._forcedMode = true;
        return;
      }
      var isScoreboardPage = (document.body && document.body.getAttribute("data-mode") === "race") ||
                             (window.location.pathname || "").indexOf("/scoreboard") !== -1;
      if (isScoreboardPage && mode === "endurance") {
        // /scoreboard is dedicated to sprint/circuit; ignore endurance switch (use /endurance instead)
        return;
      }
      if (mode === "race" || mode === "qualifying" || mode === "endurance" || mode === "sprint") {
        var targetMode = mode === "sprint" ? "race" : mode;
        window.Scoreboard.state.mode = targetMode;
        window._forcedMode = true;
        if (document.body) document.body.setAttribute("data-mode", targetMode);
        if (window.Scoreboard.render) {
          window.Scoreboard.render.renderHeader();
          window.Scoreboard.render.renderStandings();
        }
        if (window.Scoreboard.autoCycles) {
          if (window.Scoreboard.state.mode === "endurance") window.Scoreboard.autoCycles.startWecAutoCycle();
          else if (window.Scoreboard.state.mode === "race") window.Scoreboard.autoCycles.startF1AutoCycle();
        }
      }
    },

    updateScoreboard: function (data) {
      try {
        var entries = typeof data === "string" ? JSON.parse(data) : data;
        if (Array.isArray(entries)) {
          // 1. Update trackmap car markers directly from local FiveM XY coordinates (smooth 60+ FPS LERP)
          if (window.Scoreboard.trackMap) {
            window.Scoreboard.trackMap.updateCarMarkers(entries);
          }

          // 2. Relay raw scoreboard to backend for authoritative timing & standing processing
          queueRelay({ scoreboard: entries });

          // 3. Fallback baseline ONLY if no entries exist yet (cold start before server telemetry arrives)
          var state = window.Scoreboard.state;
          if ((!state.entries || state.entries.length === 0) && state.mode !== "endurance") {
            state.entries = entries.slice().map(function (e, idx) {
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
                is_in_pit: Boolean(e.in_pit),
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
            if (window.Scoreboard.render) {
              window.Scoreboard.render.renderStandings();
            }
          }
        }
      } catch (err) {
        console.error("[Scoreboard] updateScoreboard error:", err);
      }
    },

    setTimeMode: function (mode, autoCycle) {
      if (mode === "leader" || mode === "interval" || mode === "bestlap") {
        window.Scoreboard.state.timeMode = mode;
      }
      if (typeof autoCycle === "boolean") {
        window.Scoreboard.state.autoCycleTimeMode = autoCycle;
      }
      if (window.Scoreboard.render) {
        window.Scoreboard.render.renderHeader();
        window.Scoreboard.render.renderStandings();
      }
    },

    setAutoCycle: function (enabled) {
      window.Scoreboard.state.autoCycleTimeMode = !!enabled;
      if (window.Scoreboard.autoCycles) {
        if (window.Scoreboard.state.mode === "endurance") window.Scoreboard.autoCycles.startWecAutoCycle();
        else if (window.Scoreboard.state.mode === "race") window.Scoreboard.autoCycles.startF1AutoCycle();
      }
    },

    setEnduranceDisplayMode: function (mode) {
      if (mode === "overall" || mode === "class_grouped") {
        window.Scoreboard.state.enduranceDisplayMode = mode;
        if (window.Scoreboard.render) {
          window.Scoreboard.render.renderHeader();
          window.Scoreboard.render.renderStandings();
        }
      }
    },

    getState: function () {
      return window.Scoreboard.state;
    },
  };

  function setupBridge() {
    window._sbBridge = sbBridge;
    window._sbBridgeReady = true;

    window.setTime = sbBridge.setTime;
    window.setLap = sbBridge.setLap;
    window.setRaceMode = sbBridge.setRaceMode;
    window.updateScoreboard = sbBridge.updateScoreboard;
    window.setTimeMode = sbBridge.setTimeMode;
    window.setAutoCycle = sbBridge.setAutoCycle;
    window.setEnduranceDisplayMode = sbBridge.setEnduranceDisplayMode;

    // Flush Frame-0 queue
    if (Array.isArray(window._sbQueue) && window._sbQueue.length > 0) {
      var q = window._sbQueue.splice(0);
      for (var i = 0; i < q.length; i++) {
        var item = q[i];
        if (item && item.fn && typeof sbBridge[item.fn] === "function") {
          try {
            sbBridge[item.fn].apply(null, item.args || []);
          } catch (e) {}
        }
      }
    }

    // Message listener for FiveM NUI & CEF
    window.addEventListener("message", function (e) {
      try {
        var d = e.data;
        if (typeof d === "string") {
          try {
            d = JSON.parse(d);
          } catch (_) {
            return;
          }
        }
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
        } else if (action === "setTime") {
          sbBridge.setTime(d.seconds !== undefined ? d.seconds : d.time);
        } else if (action === "setLap") {
          sbBridge.setLap(d.current_lap !== undefined ? d.current_lap : d.lap, d.total_laps !== undefined ? d.total_laps : d.total);
        } else if (action === "setRaceMode") {
          sbBridge.setRaceMode(d.mode);
        } else if (action === "setTimeMode") {
          sbBridge.setTimeMode(d.mode, d.autoCycle);
        } else if (action === "setAutoCycle") {
          sbBridge.setAutoCycle(d.enabled);
        } else if (action === "setEnduranceDisplayMode") {
          sbBridge.setEnduranceDisplayMode(d.mode);
        }
      } catch (err) {
        console.error("[Scoreboard] window message listener error:", err);
      }
    });

    // Start background relay to server (only if running inside FiveM; web browsers connect lazily on first queueRelay)
    connectWsRelay();
  }

  if (typeof window !== "undefined") {
    var cleanupWs = function () {
      if (wsCef) {
        try {
          wsCef.onclose = null;
          wsCef.onerror = null;
          wsCef.onmessage = null;
          wsCef.close();
        } catch (e) {}
        wsCef = null;
      }
      if (wsRelay) {
        try {
          wsRelay.onclose = null;
          wsRelay.onerror = null;
          wsRelay.onmessage = null;
          wsRelay.close();
        } catch (e) {}
        wsRelay = null;
      }
    };
    window.addEventListener("beforeunload", cleanupWs);
    window.addEventListener("pagehide", cleanupWs);
  }

  window.Scoreboard.wsBridge = {
    connectWsCef: connectWsCef,
    connectWsRelay: connectWsRelay,
    setupBridge: setupBridge,
    sbBridge: sbBridge,
  };

})(window);
