import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();

function readStatic(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, "static", relPath), "utf8");
}

function createFakeEl(tag = "DIV") {
  const attrs: Record<string, string> = {};
  const classes = new Set<string>();
  const children: any[] = [];
  let _innerHTML = "";
  let _textContent = "";

  const el: any = {
    tagName: tag,
    style: {} as Record<string, string>,
    title: "",
    src: "",
    offsetWidth: 100,
    offsetHeight: 200,
    isConnected: true,
    parentNode: null,
    children,
    classList: {
      add: (...c: string[]) => c.forEach((x) => x && classes.add(x)),
      remove: (...c: string[]) => c.forEach((x) => classes.delete(x)),
      contains: (c: string) => classes.has(c),
      toggle: (c: string, force?: boolean) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
      },
    },
    get className() {
      return Array.from(classes).join(" ");
    },
    set className(val: string) {
      classes.clear();
      String(val || "").split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
    },
    get textContent() {
      return _textContent;
    },
    set textContent(v: string) {
      _textContent = String(v == null ? "" : v);
    },
    get firstElementChild() {
      return children[0] || null;
    },
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(v: string) {
      _innerHTML = String(v == null ? "" : v);
      children.length = 0;
      if (_innerHTML.trim().startsWith("<")) {
        const child = createFakeEl("DIV");
        child.parentNode = el;
        const carKeyMatch = _innerHTML.match(/data-car-key="([^"]+)"/);
        if (carKeyMatch) child.setAttribute("data-car-key", carKeyMatch[1]);
        const clsMatch = _innerHTML.match(/data-class-header="([^"]+)"/);
        if (clsMatch) child.setAttribute("data-class-header", clsMatch[1]);
        children.push(child);
      }
    },
    getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
    setAttribute: (k: string, v: string) => {
      attrs[k] = String(v);
    },
    removeAttribute: (k: string) => {
      delete attrs[k];
    },
    hasAttribute: (k: string) => k in attrs,
    querySelector: () => null,
    querySelectorAll: () => [],
    appendChild: (c: any) => {
      c.parentNode = el;
      children.push(c);
      return c;
    },
    removeChild: (c: any) => {
      const idx = children.indexOf(c);
      if (idx >= 0) children.splice(idx, 1);
      c.parentNode = null;
      return c;
    },
    insertBefore: (c: any, ref: any) => {
      const existing = children.indexOf(c);
      if (existing >= 0) children.splice(existing, 1);
      const idx = ref ? children.indexOf(ref) : -1;
      c.parentNode = el;
      if (idx >= 0) children.splice(idx, 0, c);
      else children.push(c);
      return c;
    },
    getBoundingClientRect: () => ({ top: 0, left: 0, width: 100, height: 24 }),
  };
  return el;
}

function createSandbox(pathname = "/driver_hud", search = "", bodyMode = "") {
  const listeners: Record<string, ((...args: any[]) => void)[]> = {};
  const elements: Record<string, any> = {};
  const sentFrames: any[] = [];
  let wsInstance: any = null;

  class MockWebSocket {
    static OPEN = 1;
    static CONNECTING = 0;
    static CLOSED = 3;
    url: string;
    readyState = 1;
    onopen: any = null;
    onmessage: any = null;
    onclose: any = null;
    onerror: any = null;
    constructor(url: string) {
      this.url = url;
      wsInstance = this;
    }
    send(payload: string) {
      sentFrames.push(JSON.parse(payload));
    }
    close() {
      this.readyState = 3;
    }
  }

  const body = createFakeEl("BODY");
  if (bodyMode) body.setAttribute("data-mode", bodyMode);

  const document: any = {
    readyState: "loading",
    body,
    documentElement: {
      clientWidth: 1920,
      clientHeight: 1080,
      style: { setProperty: () => {} },
    },
    getElementById: (id: string) => elements[id] || null,
    createElement: (tag: string) => createFakeEl(tag.toUpperCase()),
    createElementNS: (_ns: string, tag: string) => createFakeEl(tag.toUpperCase()),
    addEventListener: () => {},
  };

  const sandbox: any = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    isNaN,
    isFinite,
    parseInt,
    parseFloat,
    encodeURIComponent,
    URLSearchParams,
    performance: { now: () => Date.now() },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    WebSocket: MockWebSocket,
    document,
    navigator: { userAgent: "Mozilla/5.0" },
    location: {
      protocol: "http:",
      host: "127.0.0.1:3000",
      pathname,
      search,
    },
    sessionStorage: {
      _map: {} as Record<string, string>,
      getItem(k: string) {
        return this._map[k] ?? null;
      },
      setItem(k: string, v: string) {
        this._map[k] = String(v);
      },
    },
    fetch: () => Promise.resolve({ ok: false, json: () => Promise.resolve(null), text: () => Promise.resolve("") }),
    addEventListener: (ev: string, fn: any) => {
      listeners[ev] = listeners[ev] || [];
      listeners[ev].push(fn);
    },
    removeEventListener: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const load = (relPath: string) => vm.runInContext(readStatic(relPath), ctx, { filename: relPath });

  return { sandbox, ctx, load, elements, sentFrames, getWs: () => wsInstance, listeners };
}

describe("Shared NUI Core", () => {
  it("escapes HTML/attributes and replays frame-0 bridge queue", () => {
    const { sandbox, load } = createSandbox();
    load("shared/nui_core.js");

    assert.equal(
      sandbox.NUI.escapeHtml(`<script>"a"&'b'</script>`),
      "&lt;script&gt;&quot;a&quot;&amp;&#39;b&#39;&lt;/script&gt;"
    );

    const calls: any[] = [];
    sandbox._testQueue = [{ fn: "setSpeed", args: [42] }];
    sandbox.NUI.bindWindowBridge(
      { setSpeed: (v: number) => calls.push(v) },
      ["setSpeed"],
      "_testQueue",
      "_testReady",
      "_testBridge"
    );
    assert.equal(sandbox._testReady, true);
    assert.deepEqual(calls, [42]);
    assert.equal(sandbox._testQueue.length, 0);
    sandbox.setSpeed(55);
    assert.deepEqual(calls, [42, 55]);
  });
});

describe("Static Driver HUD", () => {
  function bootHud(search = "") {
    const env = createSandbox("/driver_hud", search);
    [
      "speedometer",
      "hud-ambient-wash-a",
      "hud-ambient-wash-b",
      "halo-alert-wrapper",
      "docked-alert-container",
      "speed-display",
      "speed-unit-label",
      "gear-display",
      "hud-current-laptime",
      "hud-last-lap",
      "hud-best-lap",
      "hud-position",
      "hud-lap-counter",
      "hud-time-diff",
      "odometer",
    ].forEach((id) => {
      env.elements[id] = createFakeEl("DIV");
    });

    env.load("shared/nui_core.js");
    env.load("hud/js/state.js");
    env.load("hud/js/gauges.js");
    env.load("hud/js/alerts.js");
    env.load("hud/js/start_lights.js");
    env.load("hud/js/ws.js");
    env.load("hud/js/bridge.js");
    env.sandbox.HUD.cacheDom();
    env.sandbox.HUD.setupBridge();
    return env;
  }

  it("honors speed unit (mph & kmh) across gauges and pit alert", () => {
    const { sandbox, elements } = bootHud();
    assert.equal(sandbox.HUD.toDisplaySpeed(10, "mph"), 22);
    assert.equal(sandbox.HUD.toDisplaySpeed(10, "kmh"), 36);
    assert.equal(sandbox.HUD.isPitSpeeding(6.5), false);
    assert.equal(sandbox.HUD.isPitSpeeding(7.2), true);

    sandbox.setSpeed(20);
    sandbox.setSpeedMode("kmh");
    assert.equal(elements["speed-display"].textContent, "72");
    assert.equal(elements["speed-unit-label"].textContent, "KM/H");

    sandbox.setPitMode(true);
    const pitHtml = sandbox.HUD.alerts.renderAlertItemHTML({ id: "in-pit" }, 1, 0);
    assert.match(pitHtml, /24 KM\/H LIMIT/);

    sandbox.setSpeedMode("mph");
    assert.equal(elements["speed-display"].textContent, "45");
    assert.equal(elements["speed-unit-label"].textContent, "MPH");
    const pitMphHtml = sandbox.HUD.alerts.renderAlertItemHTML({ id: "in-pit" }, 1, 0);
    assert.match(pitMphHtml, /15 MPH LIMIT/);

    sandbox.HUD.alerts.cleanup();
  });

  it("keeps LAST and BEST as --:--.--- when 0 even while lapRunning is true", () => {
    const { sandbox, elements } = bootHud();
    sandbox.HUD.state.telemetry.lapRunning = true;
    sandbox.HUD.state.telemetry.lastLapTime = 0;
    sandbox.HUD.state.telemetry.bestLap = 0;
    sandbox.HUD.gauges.updateTelemetryDOM();

    assert.equal(sandbox.HUD.formatHudLapTime(0, false), "--:--.---");
    assert.equal(sandbox.HUD.formatHudLapTime(0, true), "0.000");
    assert.equal(elements["hud-last-lap"].textContent, "--:--.---");
    assert.equal(elements["hud-best-lap"].textContent, "--:--.---");
  });

  it("displays gaps > 100s accurately without dividing by 1000", () => {
    const { sandbox, elements } = bootHud();
    sandbox.HUD.state.telemetry.position = 4;
    sandbox.HUD.state.telemetry.timeDiff = 125.432;
    sandbox.HUD.gauges.updateTelemetryDOM();
    assert.equal(elements["hud-time-diff"].textContent, "+125.432");
  });

  it("matches backend TelemetryInputSchema (t:'tel', odometer_miles) and detects fuel/health/heartbeat", () => {
    const { sandbox, sentFrames, getWs } = bootHud();
    sandbox.HUD.state.driverId = 7;
    sandbox.HUD.state.gauge.speed = 30;
    sandbox.HUD.state.gauge.fuel = 0.85;
    sandbox.HUD.state.gauge.health = 0.95;
    sandbox.HUD.state.gauge.odometer = 12.5;

    sandbox.HUD.ws.connect();
    getWs().onopen();

    // Expect hello + initial tel frame
    assert.equal(sentFrames[0].t, "hello");
    assert.equal(sentFrames[0].driver_id, 7);
    assert.equal(sentFrames[1].t, "tel");
    assert.equal(sentFrames[1].odometer_miles, 12.5);
    assert.equal("odometer" in sentFrames[1], false);
    assert.equal("in_pit" in sentFrames[1], false);

    // Unchanged telemetry within heartbeat should NOT send
    assert.equal(sandbox.HUD.ws.sendTelemetryToServer(false), false);

    // Health drop on stationary car MUST trigger send
    sandbox.HUD.state.gauge.health = 0.7;
    assert.equal(sandbox.HUD.ws.sendTelemetryToServer(false), true);
    assert.equal(sentFrames.at(-1).health, 0.7);

    // Fuel change MUST trigger send
    sandbox.HUD.state.gauge.fuel = 0.6;
    assert.equal(sandbox.HUD.ws.sendTelemetryToServer(false), true);
    assert.equal(sentFrames.at(-1).fuel, 0.6);

    sandbox.HUD.ws.disconnect();
  });

  it("handles HUD WS payload resets, give_back car #, blue_flag text, and clearFlag test-mode exit", () => {
    const { sandbox, elements } = bootHud();

    // Name resolution from backend data.driver
    sandbox.HUD.ws.handleMessage({
      t: "hud",
      driver: { id: 12, name: "Alex" },
      pos: 3,
      lap: 5,
      total_laps: 20,
      gap: 4.5,
      blue_flag: true,
      give_back: { active: true, target: 44, remaining: 12 },
    });

    assert.equal(sandbox.HUD.state.driverId, 12);
    assert.equal(sandbox.HUD.state.driverName, "Alex");
    assert.equal(elements["hud-position"].textContent, "P3");
    assert.equal(sandbox.HUD.state.giveBack.text, "GIVE BACK TO #44 (12s)");

    const blueHtml = sandbox.HUD.alerts.renderAlertItemHTML({ id: "blue-flag-popup" }, 1, 0);
    assert.match(blueHtml, /FASTER CAR APPROACHING/);
    assert.doesNotMatch(blueHtml, /Alex/);

    // Reset pos === 0 must clear stale position
    sandbox.HUD.ws.handleMessage({ t: "hud", pos: 0, lap: 0, lap_start: 0, blue_flag: false });
    assert.equal(elements["hud-position"].textContent, "--");
    assert.equal(sandbox.HUD.state.telemetry.lapRunning, false);

    // clearFlag must exit isTestMode so WS flags work again
    sandbox.setFlag("yellow", "TEST YELLOW");
    assert.equal(sandbox.HUD.state.isTestMode, true);
    sandbox.clearFlag();
    assert.equal(sandbox.HUD.state.isTestMode, false);

    sandbox.HUD.alerts.cleanup();
  });
});

describe("Static Scoreboard & Endurance", () => {
  function bootScoreboard(pathname = "/scoreboard", bodyMode = "race") {
    const env = createSandbox(pathname, "", bodyMode);
    [
      "scoreboard-panel",
      "sb-timer",
      "sb-timing-mode-pill",
      "sb-lap",
      "sb-lap-current",
      "sb-lap-total",
      "sb-banners",
      "sb-list",
      "sb-track-map-container",
      "sb-track-map-svg",
      "track-base-group",
      "track-sectors-group",
      "track-features-group",
      "track-corners-group",
      "track-cars-group",
    ].forEach((id) => {
      env.elements[id] = createFakeEl("DIV");
    });

    env.load("shared/nui_core.js");
    env.load("scoreboard/js/core.js");
    env.load("scoreboard/js/timer.js");
    env.load("scoreboard/js/banners.js");
    env.load("scoreboard/js/render/components.js");
    env.load("scoreboard/js/render/sprint.js");
    env.load("scoreboard/js/render/endurance.js");
    env.load("scoreboard/js/render.js");
    env.load("scoreboard/js/track_map.js");
    env.load("scoreboard/js/ws_bridge.js");
    env.sandbox.Scoreboard.cacheDom();
    env.sandbox.Scoreboard.wsBridge.setupBridge();
    return env;
  }

  it("formats F1 names, lap times, gaps, and supports sprint bestlap mode", () => {
    const { sandbox } = bootScoreboard();
    const SB = sandbox.Scoreboard;

    assert.equal(SB.formatF1Name("[SAMC] Max Verstappen"), "VER");
    assert.equal(SB.formatTime(3661, false), "01:01:01");
    assert.equal(SB.formatTime(95, true), "00:01:35");
    assert.equal(SB.formatLapTime(91.234), "1:31.234");
    assert.equal(SB.formatGapSec(65.44), "+1:05.4");
    assert.equal(SB.getClassBadge("LMGT3").label, "LMGT3");

    SB.state.mode = "race";
    SB.state.timeMode = "bestlap";
    const gap = SB.renderSprint.computeSprintGapHtml(
      { car_number: 1, best_lap: 84.321, is_fastest_overall: true },
      2,
      []
    );
    assert.match(gap.main, /1:24\.321/);
    assert.match(gap.sub, /BEST LAP/);
  });

  it("does not overwrite finished endurance car in pit with PIT and detects class_fastest_laps signature change", () => {
    const { sandbox } = bootScoreboard("/endurance", "endurance");
    const SB = sandbox.Scoreboard;
    SB.state.mode = "endurance";

    const leader = { car_number: 1, total_laps: 30, is_finished: true, in_pit: false };
    const p2FinishedInPit = {
      car_number: 2,
      total_laps: 30,
      is_finished: true,
      in_pit: true,
      gap_to_class_leader: 12.4,
      interval_in_class: 12.4,
    };
    const gap = SB.renderEndurance.computeEnduranceGapData(p2FinishedInPit, true, 2, 1, [leader, p2FinishedInPit]);
    assert.doesNotMatch(gap.main, />PIT</);
    assert.match(gap.main, /\+12\.4s/);

    SB.state.enduranceData = {
      cars: [{ car_number: 2, car_class: "HYPERCAR", best_lap: 90.0 }],
      class_fastest_laps: { HYPERCAR: 89.0 },
    };
    const sig1 = SB.render.computeStandingsSignature(SB.state);
    SB.state.enduranceData.class_fastest_laps = { HYPERCAR: 90.0 };
    const sig2 = SB.render.computeStandingsSignature(SB.state);
    assert.notEqual(sig1, sig2);

    SB.wsBridge.teardownAll();
  });

  it("clears sprint entries on empty telemetry reset and tracks sprint is_in_pit on track map", () => {
    const { sandbox } = bootScoreboard("/scoreboard", "race");
    const SB = sandbox.Scoreboard;

    // Load minimal valid track
    const pts = Array.from({ length: 12 }, (_, i) => ({
      x: Math.cos((i / 12) * Math.PI * 2) * 100,
      y: Math.sin((i / 12) * Math.PI * 2) * 100,
      dist: i * 50,
    }));
    assert.equal(SB.trackMap.loadTrackData({ track_name: "TestCircuit", centerline: pts }), true);
    // Identical track data should be skipped by fingerprint
    assert.equal(SB.trackMap.loadTrackData({ track_name: "TestCircuit", centerline: pts }), false);

    SB.wsBridge.handleMessage({
      session_mode: "sprint",
      drivers_telemetry: [
        { driver_id: 5, driver_name: "Lando Norris", pos_x: 10, pos_y: 20, in_pit: true },
      ],
    });
    assert.equal(SB.state.entries.length, 1);
    assert.equal(SB.trackMap.getActiveCars()["5"].inPit, true);

    // Reset with empty telemetry & empty drivers clears stale entries
    SB.wsBridge.handleMessage({
      session_mode: "sprint",
      drivers_telemetry: [],
      drivers: [],
    });
    assert.equal(SB.state.entries.length, 0);

    SB.wsBridge.teardownAll();
  });

  it("triggers driver swap alert once and stops endurance cycle on setAutoCycle(false)", () => {
    const { sandbox } = bootScoreboard("/endurance", "endurance");
    const SB = sandbox.Scoreboard;

    SB.wsBridge.handleMessage({
      session_mode: "endurance",
      endurance_state: {
        phase: "racing",
        display_time: 1800,
        cars: [{ car_number: 51, car_class: "HYPERCAR", active_driver: "Driver A" }],
      },
    });
    assert.equal(SB.state.driverSwapAlerts[51], undefined);

    SB.wsBridge.handleMessage({
      session_mode: "endurance",
      endurance_state: {
        phase: "racing",
        display_time: 1795,
        cars: [{ car_number: 51, car_class: "HYPERCAR", active_driver: "Driver B" }],
      },
    });
    assert.equal(SB.state.driverSwapAlerts[51].prevDriver, "Driver A");
    assert.equal(SB.state.driverSwapAlerts[51].newDriver, "Driver B");

    sandbox.setAutoCycle(false);
    assert.equal(SB.state.autoCycleTimeMode, false);

    SB.wsBridge.teardownAll();
  });
});
