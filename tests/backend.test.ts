import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { config } from "../src/core/config.js";
import { EnduranceEngine } from "../src/core/enduranceEngine.js";
import { FlagManager } from "../src/core/flagManager.js";
import { LapTimingEngine } from "../src/core/lapTiming.js";
import { PenaltyManager, type CarTrackSnapshot } from "../src/core/penaltyManager.js";
import { QualifyingEngine, QualifyingPhase } from "../src/core/qualifyingEngine.js";
import { RaceControl } from "../src/core/raceControl.js";
import { TrackManager } from "../src/core/trackManager.js";
import { Database, type DbEnduranceCar } from "../src/db/database.js";
import { canClientClaimDriver } from "../src/handlers/ws.js";
import { isAllowedCorsOrigin } from "../src/main.js";
import { createDefaultFlags, createDriver, DriverTelemetry, RaceState } from "../src/models/index.js";

function makeOvalTrackJson(totalLaps = 3): string {
  // Simple rectangular loop: 400m perimeter (0->100, 100->200, 200->300, 300->400)
  // Pit lane runs parallel at y = -20 between x = 20 and x = 80.
  return JSON.stringify({
    format_version: 1,
    track_id: "test_oval",
    track_name: "Test Oval",
    total_length_m: 400,
    total_laps: totalLaps,
    bounding_box: { min_x: 0, max_x: 100, min_y: -25, max_y: 100 },
    centerline: [
      { x: 0, y: 0, z: 0, dist: 0 },
      { x: 50, y: 0, z: 0, dist: 50 },
      { x: 100, y: 0, z: 0, dist: 100 },
      { x: 100, y: 50, z: 0, dist: 150 },
      { x: 100, y: 100, z: 0, dist: 200 },
      { x: 50, y: 100, z: 0, dist: 250 },
      { x: 0, y: 100, z: 0, dist: 300 },
      { x: 0, y: 50, z: 0, dist: 350 },
      { x: 0, y: 0, z: 0, dist: 400 },
    ],
    sectors: [
      { sector: 1, start_dist: 0, end_dist: 133 },
      { sector: 2, start_dist: 133, end_dist: 266 },
      { sector: 3, start_dist: 266, end_dist: 400 },
    ],
    pit_lane: [
      { x: 20, y: -20, z: 0 },
      { x: 50, y: -20, z: 0 },
      { x: 80, y: -20, z: 0 },
    ],
    finish_line: { x: 0, y: 0 },
    svg_path: "M 0 0 L 100 0 L 100 100 L 0 100 Z",
    pit_svg_path: "M 20 -20 L 80 -20",
  });
}

function makeQuietRaceControl(): RaceControl {
  const rc = new RaceControl();
  rc.log = () => {};
  return rc;
}

function makeDbCar(overrides: Partial<DbEnduranceCar> & { car_number: number }): DbEnduranceCar {
  return {
    id: overrides.car_number,
    car_number: overrides.car_number,
    team_name: overrides.team_name ?? `Team ${overrides.car_number}`,
    car_class: overrides.car_class ?? "Hypercar",
    color: overrides.color ?? "#E10600",
    driver_1: overrides.driver_1 ?? `Driver ${overrides.car_number}`,
    driver_2: overrides.driver_2 ?? "",
    driver_3: overrides.driver_3 ?? "",
    grid_position: overrides.grid_position ?? overrides.car_number,
    driver_1_photo: "",
    driver_2_photo: "",
    driver_3_photo: "",
  };
}

describe("RaceControl core fixes", () => {
  it("accepts Sprint count-up ticks and rejects small downward jitter, while countdown rejects upward jitter", () => {
    const rc = makeQuietRaceControl();
    rc.session_mode = "sprint";

    assert.equal(rc.updateRaceTime(10), true);
    assert.equal(rc.race_elapsed_secs, 10);

    // Sprint ticks UP: +1s and +2s must be accepted (previously blocked by countdown guard!)
    assert.equal(rc.updateRaceTime(11), true);
    assert.equal(rc.race_elapsed_secs, 11);
    assert.equal(rc.updateRaceTime(13), true);
    assert.equal(rc.race_elapsed_secs, 13);

    // Small downward jitter in Sprint rejected
    assert.equal(rc.updateRaceTime(11), false);
    assert.equal(rc.race_elapsed_secs, 13);

    // Switch to Qualifying countdown: ticks DOWN accepted, small upward jitter rejected
    rc.session_mode = "qualifying";
    assert.equal(rc.updateRaceTime(600, true), true);
    assert.equal(rc.updateRaceTime(598), true);
    assert.equal(rc.race_elapsed_secs, 598);
    assert.equal(rc.updateRaceTime(600), false);
    assert.equal(rc.race_elapsed_secs, 598);
    rc.close();
  });

  it("keeps finished Sprint cars ahead of unfinished cars on the same lap with sub-second finish gaps", () => {
    const rc = makeQuietRaceControl();
    rc.loadTrackDef(makeOvalTrackJson(2));
    rc.addDriver(1, "Winner", "Team A", "#FF0000", 1);
    rc.addDriver(2, "Second", "Team B", "#00FF00", 2);
    rc.addDriver(3, "StillRacing", "Team C", "#0000FF", 3);

    // Total laps = 2 -> finish at 8 checkpoints.
    rc.processScoreboardEntries(
      [
        { name: "Winner", checkpoints: 8, position: { x: 2, y: 0 } },
        { name: "StillRacing", checkpoints: 7, position: { x: 2, y: 40 } },
      ],
      120,
      2,
      1000.25,
    );
    rc.processScoreboardEntries(
      [{ name: "Second", checkpoints: 8, position: { x: 1, y: 0 } }],
      121,
      2,
      1001.5,
    );

    const data = rc.getRaceData(1002.0);
    const orderedIds = data.drivers_telemetry.map((d) => d.driver_id);
    assert.deepEqual(orderedIds, [1, 2, 3]);

    const t1 = data.drivers_telemetry[0]!;
    const t2 = data.drivers_telemetry[1]!;
    const t3 = data.drivers_telemetry[2]!;
    assert.equal(t1.is_finished, true);
    assert.equal(t2.is_finished, true);
    assert.equal(t3.is_finished, false);
    assert.ok(t1.d_race_m > t3.d_race_m);
    assert.equal(t2.gap_to_leader, 1.25);
    assert.equal(t2.interval, 1.25);
    rc.close();
  });

  it("ignores (0, 0) coordinates without overwriting track_dist or pit status", () => {
    const rc = makeQuietRaceControl();
    rc.loadTrackDef(makeOvalTrackJson(5));
    rc.addDriver(7, "Budi", "Team X", "#FFFFFF", 1);

    rc.updateDriverPosition(7, 50, -20, 0, 100);
    const telem = rc.drivers_telemetry.get(7)!;
    assert.equal(telem.in_pit, true);
    const savedDist = telem.track_dist;

    // Missing coords (0, 0) must NOT clobber pit status or track_dist
    rc.updateDriverPosition(7, 0, 0, 0, 101);
    assert.equal(telem.in_pit, true);
    assert.equal(telem.track_dist, savedDist);
    assert.equal(telem.pos_x, 50);
    assert.equal(telem.pos_y, -20);
    rc.close();
  });

  it("triggers auto yellow on crash down to health=0 and engine_off, and enforces 20Hz pit speeding", () => {
    const rc = makeQuietRaceControl();
    rc.loadTrackDef(makeOvalTrackJson(5));
    rc.race_state = RaceState.RACING;
    rc.addDriver(10, "CrashCar", "Team C", "#FF0000", 1);
    rc.updateDriverPosition(10, 50, 0, 0, 100); // on track in S1

    // Initial packet establishes baseline health = 1.0, engine = true
    rc.processTelemetry(
      {
        driver_id: 10,
        speed_mps: 40,
        health: 1.0,
        engine: true,
        fuel: 0.9,
        odometer_miles: 1,
        rpm: 0.8,
        gear: 4,
      },
      100,
    );
    assert.equal(rc.flags.yellow_flag, false);

    // Fatal impact dropping health to 0.0 must trigger collision yellow!
    const changed = rc.processTelemetry(
      {
        driver_id: 10,
        speed_mps: 2,
        health: 0.0,
        engine: false,
        fuel: 0.9,
        odometer_miles: 1,
        rpm: 0,
        gear: 0,
      },
      100.5,
    );
    assert.equal(changed, true);
    assert.equal(rc.flags.yellow_flag, true);
    assert.equal(rc.flags.sector_1, true);

    // Pit speed limit via 20Hz processTelemetry (in pit lane)
    rc.addDriver(11, "Speeder", "Team S", "#00FF00", 2);
    rc.updateDriverPosition(11, 50, -20, 0, 200);
    const speedChanged = rc.processTelemetry(
      {
        driver_id: 11,
        speed_mps: config.PIT_SPEED_LIMIT_MPS + 10,
        health: 1.0,
        engine: true,
        fuel: 0.9,
        odometer_miles: 1,
        rpm: 0.7,
        gear: 3,
      },
      200.1,
    );
    assert.equal(speedChanged, true);
    assert.equal(rc.drivers.get(11)!.total_penalty_seconds, config.PIT_PENALTY_SECONDS);
    rc.close();
  });

  it("converges endurance penalty sync in one tick and does not leak endurance roster into Sprint mode", () => {
    const rc = makeQuietRaceControl();
    rc.endurance.loadCars([
      makeDbCar({ car_number: 55, driver_1: "Budi Santoso", driver_2: "Andi" }),
    ]);

    // In Sprint mode, Driver #7 "Budi Santoso" must NOT be overwritten by dormant endurance Car #55
    rc.session_mode = "sprint";
    rc.addDriver(7, "Budi Santoso", "Sprint Team", "#00FF00", 1);
    rc.rebuildNameCache();
    assert.equal(rc.matchDriverByName("Budi Santoso"), 7);
    rc.applyPenalty(7, "Track Limits", 5);
    assert.equal(rc.endurance.cars.get(55)!.penalty_seconds, 0);

    // Switch to Endurance mode and verify penalty sync converges without infinite dirty loop
    rc.session_mode = "endurance";
    rc.syncEnduranceCarsToDrivers();
    rc.endurance.cars.get(55)!.penalty_seconds = 10;

    const firstTickDirty = rc.processScoreboardEntries([], null, 0, 300);
    assert.equal(firstTickDirty, true);
    assert.equal(rc.drivers.get(55)!.total_penalty_seconds, 10);
    assert.equal(rc.endurance.cars.get(55)!.penalty_seconds, 10);

    // Second identical tick must NOT report dirty from penalty mismatch
    const secondTickDirty = rc.processScoreboardEntries([], null, 0, 301);
    assert.equal(secondTickDirty, false);
    rc.close();
  });

  it("atomically renumbers driver while preserving telemetry, penalties, and lap timing", () => {
    const rc = makeQuietRaceControl();
    rc.addDriver(12, "Racer Twelve", "Team A", "#FF0000", 1);
    rc.applyPenalty(12, "Speeding", 5);
    rc.lap_timing.anchor(12, 100);
    rc.lap_timing.recordCrossing(12, 165, "Racer Twelve");
    rc.updateDriverPosition(12, 25, 0, 0, 170);

    rc.renumberDriver(12, 21, "Racer TwentyOne", "Team B", "#00FF00", 2);
    assert.equal(rc.drivers.has(12), false);
    assert.equal(rc.drivers.get(21)!.total_penalty_seconds, 5);
    assert.equal(rc.drivers_telemetry.has(12), false);
    assert.equal(rc.drivers_telemetry.get(21)!.pos_x, 25);
    assert.equal(rc.lap_timing.fastest_lap_holder_id, 21);
    assert.equal(rc.lap_timing.fastest_lap_holder_name, "Racer TwentyOne");
    rc.close();
  });
});

describe("QualifyingEngine fixes", () => {
  it("transitions to RETURN_TO_PIT when cefSeconds hits 0 after session started and anchors manual return_to_pit", () => {
    const q = new QualifyingEngine();
    q.activate();

    // Initial zero before session starts does NOT immediately end session
    const preStart = q.processTimer(0);
    assert.equal(preStart.phase, QualifyingPhase.SESSION);
    assert.equal(preStart.transition, null);

    // Running session
    const running = q.processTimer(q.BUFFER_SECONDS + 30);
    assert.equal(running.phase, QualifyingPhase.SESSION);
    assert.equal(running.display_time, 30);

    // Reaches 0 directly -> transitions to RETURN_TO_PIT
    const ended = q.processTimer(0);
    assert.equal(ended.phase, QualifyingPhase.RETURN_TO_PIT);
    assert.equal(ended.transition, "session_ended");

    // Manual RETURN_TO_PIT with return_pit_start_time = 0 anchors on first positive tick
    const q2 = new QualifyingEngine();
    q2.activate();
    q2.phase = QualifyingPhase.RETURN_TO_PIT;
    q2.return_pit_start_time = 0;

    const first = q2.processTimer(250);
    assert.equal(first.display_time, q2.RETURN_PIT_SECS);
    assert.equal(q2.return_pit_start_time, 250);

    const later = q2.processTimer(200);
    assert.equal(later.display_time, q2.RETURN_PIT_SECS - 50);
  });
});

describe("LapTimingEngine fixes", () => {
  it("records anchored Lap 1 even when jumping from CP 0 to CP 4 and recomputes fastest lap on resetDriver", () => {
    const lt = new LapTimingEngine();
    lt.initializeGridLapAnchors([1, 2], 100);

    // Jump straight from CP 0 to CP 4 at t = 160 -> 60s Lap 1 must be recorded
    const recorded = lt.processLapTiming(1, 4, 5, "Fast Driver", 160);
    assert.equal(recorded, true);
    assert.equal(lt.getTiming(1)!.best_lap, 60);
    assert.equal(lt.fastest_lap_holder_id, 1);

    lt.processLapTiming(2, 4, 5, "Second Driver", 165);
    assert.equal(lt.fastest_lap_holder_id, 1);

    // Removing fastest lap holder recomputes overall fastest to driver #2
    lt.resetDriver(1);
    assert.equal(lt.fastest_lap_holder_id, 2);
    assert.equal(lt.overall_fastest_lap, 65);
    assert.equal(lt.fastest_lap_holder_name, "Second Driver");
  });
});

describe("EnduranceEngine fixes", () => {
  it("uses transitive sorting with hysteresis stability, preserves runtime stint in loadCars, and avoids ambiguous surname collisions", () => {
    const tm = new TrackManager();
    tm.loadTrackDef(makeOvalTrackJson(0));
    const eng = new EnduranceEngine();
    eng.setLogger(() => {});
    eng.loadCars([
      makeDbCar({ car_number: 1, driver_1: "Alex Smith", grid_position: 1 }),
      makeDbCar({ car_number: 2, driver_1: "Ben Smith", grid_position: 2 }),
      makeDbCar({ car_number: 3, driver_1: "Carlos Sainz", grid_position: 3 }),
    ]);

    // Ambiguous surname "Smith" must NOT match either car
    assert.equal(eng.matchCarByDriverName("Chris Smith"), null);
    assert.equal(eng.matchCarByDriverName("Alex Smith"), 1);
    assert.equal(eng.matchCarByDriverName("Ben Smith"), 2);
    assert.equal(eng.matchCarByDriverName("Sainz"), 3);

    // Transitive sort check with 0.8m gaps (previously caused cyclic non-transitive comparator!)
    const c1 = eng.cars.get(1)!;
    const c2 = eng.cars.get(2)!;
    const c3 = eng.cars.get(3)!;
    c1.total_checkpoints = 4;
    c2.total_checkpoints = 4;
    c3.total_checkpoints = 4;
    c1.overall_position = 1;
    c2.overall_position = 2;
    c3.overall_position = 3;
    c1.d_race_m = 100.0;
    c2.d_race_m = 100.8; // within 1.2m hysteresis of c1
    c3.d_race_m = 101.6; // >1.2m ahead of c1

    eng.updateStandingsAndGaps(tm);
    // Positions must be a clean permutation {1, 2, 3} with c3 ahead of c1
    const posSet = new Set([c1.overall_position, c2.overall_position, c3.overall_position]);
    assert.deepEqual(posSet, new Set([1, 2, 3]));
    assert.ok(c3.overall_position < c1.overall_position);

    // loadCars must preserve runtime stint state when editing team color/name
    c1.total_laps = 5;
    c1.cumulative_prior_cps = 12;
    c1.driver_last_cps.set("alex smith", 8);
    c1.pos_x = 50;
    c1.pos_y = 0;

    eng.loadCars([
      makeDbCar({ car_number: 1, team_name: "Renamed Team", color: "#00FF87", driver_1: "Alex Smith", grid_position: 1 }),
    ]);
    const reloaded = eng.cars.get(1)!;
    assert.equal(reloaded.team_name, "Renamed Team");
    assert.equal(reloaded.color, "#00FF87");
    assert.equal(reloaded.total_laps, 5);
    assert.equal(reloaded.cumulative_prior_cps, 12);
    assert.equal(reloaded.driver_last_cps.get("alex smith"), 8);
    assert.equal(reloaded.pos_x, 50);
  });

  it("normalizes driver_last_cps keys across casing/tag changes and ignores (0, 0) coordinates", () => {
    const tm = new TrackManager();
    tm.loadTrackDef(makeOvalTrackJson(0));
    const eng = new EnduranceEngine();
    eng.setLogger(() => {});
    eng.loadCars([makeDbCar({ car_number: 10, driver_1: "John Doe" })]);

    const flags = createDefaultFlags();
    eng.processScoreboardEntries(
      [{ name: "[TAG] John Doe", checkpoints: 4, position: { x: 50, y: -20 } }],
      null,
      tm,
      flags,
      100,
    );
    const car = eng.cars.get(10)!;
    assert.equal(car.in_pit, true);
    assert.equal(car.total_checkpoints, 4);

    // Same driver with different casing and (0, 0) coords must keep normalized key & pit status
    eng.processScoreboardEntries(
      [{ name: "JOHN DOE", checkpoints: 5, position: { x: 0, y: 0 } }],
      null,
      tm,
      flags,
      101,
    );
    assert.equal(car.total_checkpoints, 5);
    assert.equal(car.in_pit, true);
    assert.equal(car.driver_last_cps.size, 1);
    assert.equal(car.driver_last_cps.get("john doe"), 5);
  });
});

describe("FlagManager & PenaltyManager fixes", () => {
  it("sets flags.green = true when safety car timer expires", () => {
    const fm = new FlagManager();
    fm.flags.safety_car = true;
    fm.flags.sc_ending = true;
    fm.safety_car_end_time = 100;

    const [changed] = fm.monitorFlags(101, 0, null, new Map(), new Map());
    assert.equal(changed, true);
    assert.equal(fm.flags.safety_car, false);
    assert.equal(fm.flags.sc_ending, false);
    assert.equal(fm.flags.green, true);
    assert.ok(fm.green_flag_end_time > 101);
  });

  it("catches yellow-flag overtakes when victim is in yellow sector even if overtaker just exited", () => {
    const pm = new PenaltyManager();
    const flags = createDefaultFlags();
    flags.sector_1 = true;
    flags.yellow_flag = true;

    const tick1 = new Map<number, CarTrackSnapshot>([
      [1, { number: 1, name: "Victim", d_race_m: 150, current_sector: 1, in_pit: false, speed_mps: 30, engine: true, is_finished: false }],
      [2, { number: 2, name: "Overtaker", d_race_m: 145, current_sector: 1, in_pit: false, speed_mps: 35, engine: true, is_finished: false }],
    ]);
    pm.checkYellowFlagOvertakes(100, flags, tick1);

    // Overtaker crosses into S2 while passing victim who is still in S1
    const tick2 = new Map<number, CarTrackSnapshot>([
      [1, { number: 1, name: "Victim", d_race_m: 160, current_sector: 1, in_pit: false, speed_mps: 30, engine: true, is_finished: false }],
      [2, { number: 2, name: "Overtaker", d_race_m: 165, current_sector: 2, in_pit: false, speed_mps: 35, engine: true, is_finished: false }],
    ]);
    const triggered = pm.checkYellowFlagOvertakes(101, flags, tick2);
    assert.equal(triggered, true);
    assert.equal(pm.active_give_backs.has(2), true);
    assert.deepEqual(pm.active_give_backs.get(2)!.victim_numbers, [1]);
  });

  it("applies pit speed penalty immediately when PIT_VIOLATION_GRACE_SECS is 0", () => {
    const pm = new PenaltyManager();
    const drv = createDriver(9, "PitSpeeder", "Team P", "#FF0000", 1);
    const telem = new DriverTelemetry();
    telem.in_pit = true;
    telem.speed_mps = config.PIT_SPEED_LIMIT_MPS + 5;

    pm.checkPitSpeedLimit(9, drv, telem, 500);
    assert.equal(drv.total_penalty_seconds, config.PIT_PENALTY_SECONDS);
  });
});

describe("Database fixes", () => {
  it("avoids chat history duplicates, returns true upsert IDs, avoids LIKE wildcards, and syncs teams/renumbers atomically", () => {
    const db = new Database(":memory:");
    db.connect();
    db.init();
    try {
      // 1. Multiple spectators with same name must NOT duplicate chat history rows
      db.createSpectator("TOK-1", "SharedFan");
      db.createSpectator("TOK-2", "SharedFan");
      db.saveChatMessage("SharedFan", "Hello race!", 1000);
      const history = db.getChatHistory(50);
      assert.equal(history.length, 1);
      assert.equal(history[0]!.message, "Hello race!");

      // 2. Upsert RETURNING id returns actual existing row id on conflict
      const firstId = db.insertOrUpdateDriver(44, "Lewis", "Merc", "#00D2BE", 1);
      const updatedId = db.insertOrUpdateDriver(44, "Lewis H.", "Ferrari", "#E10600", 1);
      assert.equal(updatedId, firstId);
      assert.ok(firstId > 0);

      const carId1 = db.createEnduranceCar({
        car_number: 50,
        team_name: "AF Corse",
        car_class: "Hypercar",
        color: "#E10600",
        driver_1: "Antonio",
      });
      const carId2 = db.createEnduranceCar({
        car_number: 50,
        team_name: "AF Corse Updated",
        car_class: "Hypercar",
        color: "#FF0000",
        driver_1: "Antonio",
      });
      assert.equal(carId2, carId1);

      // 3. countDriversAndCarsByTeam must NOT treat % or _ as SQL LIKE wildcards
      db.insertOrUpdateDriver(1, "Alpha", "100% Racing [GT3]", "#FFFFFF", 2);
      db.insertOrUpdateDriver(2, "Beta", "100X Racing [GT3]", "#FFFFFF", 3);
      const [driverCount] = db.countDriversAndCarsByTeam("100% Racing");
      assert.equal(driverCount, 1);

      // 4. syncTeamReferences updates color-only edits and renames across drivers & endurance cars
      db.syncTeamReferences("AF Corse Updated", "AF Corse Updated", "#00FF87");
      assert.equal(db.getEnduranceCarByNumber(50)!.color, "#00FF87");

      // 5. renumberDriver replaces old number atomically
      db.renumberDriver(44, 16, "Charles", "Ferrari", "#E10600", 1, "");
      const numbers = db.getAllDrivers().map((d) => d.number);
      assert.equal(numbers.includes(44), false);
      assert.equal(numbers.includes(16), true);
    } finally {
      db.close();
    }
  });
});

describe("Security boundary guards", () => {
  it("restricts WebSocket driver claiming to non-spectator HUD connections", () => {
    assert.equal(canClientClaimDriver("hud", false), true);
    assert.equal(canClientClaimDriver("hud", true), false);
    assert.equal(canClientClaimDriver("board", false), false);
    assert.equal(canClientClaimDriver("live", false), false);
    assert.equal(canClientClaimDriver("chat", false), false);
    assert.equal(canClientClaimDriver("admin", false), false);
  });

  it("allows only trusted origins for credentialed CORS", () => {
    assert.equal(isAllowedCorsOrigin("http://localhost:5173", "localhost:6767"), true);
    assert.equal(isAllowedCorsOrigin("http://127.0.0.1:3000", "localhost:6767"), true);
    assert.equal(isAllowedCorsOrigin("https://race.example.com", "race.example.com"), true);
    assert.equal(isAllowedCorsOrigin("nui://samc-hud", "race.example.com"), true);
    assert.equal(isAllowedCorsOrigin("https://cfx-nui-samc-hud", "race.example.com"), true);
    assert.equal(isAllowedCorsOrigin("https://evil.example.net", "race.example.com"), false);
    assert.equal(isAllowedCorsOrigin("not-a-url", "race.example.com"), false);
  });
});
