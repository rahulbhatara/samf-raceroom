import test from "node:test";
import assert from "node:assert/strict";
import {
  sanitizeImageUrl,
  mpsToKmh,
  mpsToMph,
  normalizeRpm,
  normalizeGear,
  sortNonEnduranceDrivers,
  computeStandingGaps,
  filterRosterByMode,
  type SortableDriverEntry,
  type GapComputableDriver,
} from "../frontend/src/utils/telemetry";
import { resolveActiveFlag } from "../frontend/src/utils/flagUtils";
import { formatF1Name, splitDriverName, formatLapTime, formatTime } from "../frontend/src/utils/formatters";
import { getTeamLogo, CDN_ICONS } from "../frontend/src/config/cdn";
import { BaseWebSocket } from "../frontend/src/services/baseWebSocket";

test("sanitizeImageUrl allows safe schemes and blocks XSS/protocol-relative URLs", () => {
  assert.equal(sanitizeImageUrl("https://cdn.example.com/logo.png"), "https://cdn.example.com/logo.png");
  assert.equal(sanitizeImageUrl("http://localhost:3000/img.png"), "http://localhost:3000/img.png");
  assert.equal(sanitizeImageUrl("/uploads/banner.png"), "/uploads/banner.png");

  assert.equal(sanitizeImageUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeImageUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(sanitizeImageUrl("//evil.example/a.png"), "");
  assert.equal(sanitizeImageUrl("blob:http://localhost:3000/abc"), "");
  assert.equal(
    sanitizeImageUrl("blob:http://localhost:3000/abc", { allowBlob: true }),
    "blob:http://localhost:3000/abc"
  );
  assert.equal(sanitizeImageUrl("   "), "");
  assert.equal(sanitizeImageUrl(null), "");
});

test("speed, RPM, and gear conversions honor backend telemetry sentinels", () => {
  // 50 m/s = 180 km/h and ~112 mph
  assert.equal(mpsToKmh(50), 180);
  assert.equal(mpsToMph(50), 112);
  assert.equal(mpsToKmh(-5), 0);
  assert.equal(mpsToKmh(Number.NaN), 0);

  // FiveM normalized RPM (0.0..1.0) -> 0..12000; raw RPM > 1.5 preserved; -1 sentinel -> 0
  assert.equal(normalizeRpm(0.5), 6000);
  assert.equal(normalizeRpm(1.0), 12000);
  assert.equal(normalizeRpm(8450), 8450);
  assert.equal(normalizeRpm(18000), 12000);
  assert.equal(normalizeRpm(-1), 0);
  assert.equal(normalizeRpm(null), 0);

  // Gear sentinel -99 -> null; reverse (-1), neutral (0), forward preserved
  assert.equal(normalizeGear(-99), null);
  assert.equal(normalizeGear(-1), -1);
  assert.equal(normalizeGear(0), 0);
  assert.equal(normalizeGear(6), 6);
  assert.equal(normalizeGear(undefined), null);
});

test("sortNonEnduranceDrivers sorts Sprint by lap, finish order, and distance (lapped cars stay behind)", () => {
  const entries: SortableDriverEntry[] = [
    { driverNumber: 7, gridPosition: 3, currentLap: 4, dRaceM: 2900, isFinished: false, finishOrderIdx: null, bestLap: null },
    { driverNumber: 1, gridPosition: 2, currentLap: 5, dRaceM: 100, isFinished: true, finishOrderIdx: 2, bestLap: null },
    { driverNumber: 44, gridPosition: 1, currentLap: 5, dRaceM: 50, isFinished: true, finishOrderIdx: 1, bestLap: null },
    { driverNumber: 16, gridPosition: 4, currentLap: 5, dRaceM: 900, isFinished: false, finishOrderIdx: null, bestLap: null },
  ];

  const sorted = sortNonEnduranceDrivers(entries, "sprint");
  assert.deepEqual(
    sorted.map((d) => d.driverNumber),
    [44, 1, 16, 7]
  );
});

test("sortNonEnduranceDrivers sorts Qualifying by bestLap with tie-break and grid fallback", () => {
  const entries: SortableDriverEntry[] = [
    { driverNumber: 10, gridPosition: 1, currentLap: 1, dRaceM: 500, isFinished: false, finishOrderIdx: null, bestLap: null },
    { driverNumber: 16, gridPosition: 3, currentLap: 2, dRaceM: 200, isFinished: false, finishOrderIdx: null, bestLap: 82.5, lastLapRecordedAt: 200 },
    { driverNumber: 1, gridPosition: 2, currentLap: 2, dRaceM: 100, isFinished: false, finishOrderIdx: null, bestLap: 82.5, lastLapRecordedAt: 100 },
    { driverNumber: 4, gridPosition: 4, currentLap: 2, dRaceM: 300, isFinished: false, finishOrderIdx: null, bestLap: 81.9, lastLapRecordedAt: 150 },
  ];

  const sorted = sortNonEnduranceDrivers(entries, "qualifying");
  assert.deepEqual(
    sorted.map((d) => d.driverNumber),
    [4, 1, 16, 10]
  );
});

test("sortNonEnduranceDrivers sorts PreRace by gridPosition when no live progress exists", () => {
  const entries: SortableDriverEntry[] = [
    { driverNumber: 99, gridPosition: 0, currentLap: 0, dRaceM: 0, isFinished: false, finishOrderIdx: null, bestLap: null },
    { driverNumber: 5, gridPosition: 2, currentLap: 0, dRaceM: 0, isFinished: false, finishOrderIdx: null, bestLap: null },
    { driverNumber: 12, gridPosition: 1, currentLap: 0, dRaceM: 0, isFinished: false, finishOrderIdx: null, bestLap: null },
  ];

  const sorted = sortNonEnduranceDrivers(entries, "sprint");
  assert.deepEqual(
    sorted.map((d) => d.driverNumber),
    [12, 5, 99]
  );
});

test("computeStandingGaps calculates Qualifying deltas and Sprint lapped/distance gaps", () => {
  const qSorted: GapComputableDriver[] = [
    { driverNumber: 4, gridPosition: 1, currentLap: 2, dRaceM: 100, isFinished: false, finishOrderIdx: null, bestLap: 80.0, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
    { driverNumber: 1, gridPosition: 2, currentLap: 2, dRaceM: 100, isFinished: false, finishOrderIdx: null, bestLap: 80.25, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
    { driverNumber: 16, gridPosition: 3, currentLap: 2, dRaceM: 100, isFinished: false, finishOrderIdx: null, bestLap: 81.0, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
  ];
  const qGaps = computeStandingGaps(qSorted, "qualifying");
  assert.equal(qGaps[0].gapToLeader, 0);
  assert.equal(qGaps[1].gapToLeader, 0.25);
  assert.equal(qGaps[1].interval, 0.25);
  assert.equal(qGaps[2].gapToLeader, 1.0);
  assert.equal(qGaps[2].interval, 0.75);

  const sSorted: GapComputableDriver[] = [
    { driverNumber: 1, gridPosition: 1, currentLap: 5, dRaceM: 1000, isFinished: false, finishOrderIdx: null, bestLap: null, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
    { driverNumber: 2, gridPosition: 2, currentLap: 5, dRaceM: 900, isFinished: false, finishOrderIdx: null, bestLap: null, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
    { driverNumber: 3, gridPosition: 3, currentLap: 3, dRaceM: 800, isFinished: false, finishOrderIdx: null, bestLap: null, speedMps: 50, gapToLeader: 0, interval: 0, lapsBehindLeader: 0, lapsBehindPrev: 0 },
  ];
  const sGaps = computeStandingGaps(sSorted, "sprint");
  assert.equal(sGaps[1].gapToLeader, 2); // 100m / 50 m/s = 2s
  assert.equal(sGaps[1].interval, 2);
  assert.equal(sGaps[2].lapsBehindLeader, 2);
  assert.equal(sGaps[2].gapToLeader, 2);
});

test("filterRosterByMode separates Sprint and WEC Endurance rosters cleanly", () => {
  const drivers = [
    { number: 1, name: "Sprint Driver", team: "Harmony Autoworks", color: "#fff", grid_position: 1, total_penalty_seconds: 0, penalty_log: [], blue_flag: false, black_flag: false, give_back_warning: false },
    { number: 50, name: "WEC Driver", team: "Ferrari [HYPERCAR]", color: "#e10600", grid_position: 1, total_penalty_seconds: 0, penalty_log: [], blue_flag: false, black_flag: false, give_back_warning: false },
  ];
  const enduranceCars = [
    { car_number: 50, active_driver: "WEC Driver", team_name: "Ferrari", car_class: "HYPERCAR" },
    { car_number: 99, active_driver: "Reserve Driver", team_name: "Porsche", car_class: "LMGT3" },
  ];

  const sprintList = filterRosterByMode(drivers, "sprint", enduranceCars);
  assert.deepEqual(sprintList.map((d) => d.number), [1]);

  const wecList = filterRosterByMode(drivers, "endurance", enduranceCars);
  assert.deepEqual(wecList.map((d) => d.number), [50, 99]);
  assert.equal(wecList[1].team, "Porsche [LMGT3]");
});

test("resolveActiveFlag enforces FIA priority hierarchy and endurance blue-flag suppression", () => {
  const baseFlags = {
    green: false,
    yellow_flag: false,
    sector_1: false,
    sector_2: false,
    sector_3: false,
    safety_car: false,
    sc_ending: false,
    red_flag: false,
    formation_lap: false,
    checkered_flag: false,
    blue_flag: false,
  };

  assert.equal(resolveActiveFlag({ ...baseFlags, red_flag: true, safety_car: true, green: true }).type, "red");
  assert.equal(resolveActiveFlag({ ...baseFlags, safety_car: true, yellow_flag: true }).type, "sc");
  assert.equal(resolveActiveFlag({ ...baseFlags, sector_1: true, sector_3: true }).label, "YELLOW S1 S3");
  assert.equal(resolveActiveFlag(baseFlags, { blueFlagActive: true, mode: "sprint" }).type, "blue");
  assert.equal(resolveActiveFlag(baseFlags, { blueFlagActive: true, mode: "endurance" }).type, "none");
});

test("formatters handle F1 names, lap times, and race clocks safely", () => {
  assert.equal(formatF1Name("Max Verstappen"), "VER");
  assert.equal(formatF1Name("Alonso"), "ALO");
  assert.deepEqual(splitDriverName("Lewis Hamilton"), { firstName: "Lewis", lastName: "HAMILTON" });
  assert.equal(formatLapTime(83.456), "1:23.456");
  assert.equal(formatLapTime(0), "—");
  assert.equal(formatTime(65), "01:05");
  assert.equal(formatTime(3665), "61:05");
  assert.equal(formatTime(-10), "00:00");
});

test("getTeamLogo rejects unsafe custom URLs and maps legacy /static/team paths", () => {
  assert.equal(getTeamLogo("SAMF", "javascript:alert(1)"), CDN_ICONS.DEFAULT_LOGO);
  assert.equal(getTeamLogo("Custom", "/static/team/foo.png"), CDN_ICONS.DEFAULT_LOGO);
  assert.equal(getTeamLogo("Custom", "https://example.com/team.png"), "https://example.com/team.png");
  assert.equal(getTeamLogo(null, null), CDN_ICONS.DEFAULT_LOGO);
});

test("BaseWebSocket ignores stale socket close/message events and cancels reconnect on disconnect", () => {
  class MockWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    static CLOSED = 3;
    static instances: MockWebSocket[] = [];
    readyState = MockWebSocket.CONNECTING;
    url: string;
    onopen: (() => void) | null = null;
    onmessage: ((ev: { data: string }) => void) | null = null;
    onclose: ((ev: { code: number }) => void) | null = null;
    onerror: ((err: unknown) => void) | null = null;
    closed = false;
    constructor(url: string) {
      this.url = url;
      MockWebSocket.instances.push(this);
    }
    close() {
      this.closed = true;
    }
    send() {}
  }

  const prevWS = (globalThis as any).WebSocket;
  (globalThis as any).WebSocket = MockWebSocket;
  try {
    const statuses: string[] = [];
    const messages: unknown[] = [];
    const svc = new BaseWebSocket({
      role: "live",
      onMessage: (d) => messages.push(d),
      onStatusChange: (s) => statuses.push(s),
    });

    svc.connect();
    const first = MockWebSocket.instances[0];
    assert.ok(first.url.includes("role=live"));

    // Simulate reconnect creating a second socket before first's close fires
    svc.disconnect();
    svc.connect();
    const second = MockWebSocket.instances[1];
    second.readyState = MockWebSocket.OPEN;
    second.onopen?.();

    // Late message & close from detached/stale first socket must be ignored
    first.onmessage?.({ data: JSON.stringify({ stale: true }) });
    first.onclose?.({ code: 1006 });

    assert.equal(messages.length, 0);
    assert.equal(statuses[statuses.length - 1], "connected");

    // Clean disconnect
    svc.disconnect();
    assert.equal(second.closed, true);
    assert.equal(statuses[statuses.length - 1], "disconnected");
  } finally {
    (globalThis as any).WebSocket = prevWS;
  }
});
