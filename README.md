# SAMC RaceRoom Race Control System

A comprehensive Race Control system for virtual racing (GTA V / RaceRoom) featuring real-time telemetry, flag control, endurance multi-driver stints, qualifying phases, and penalty management.

## Features

- **Live Telemetry & Tracking**: Real-time XY projection to track centerline for lap counting, sector detection, and auto pit-detection.
- **Dynamic In-game Overlay (HUD)**: Custom CEF scoreboard with positions, gap times, badges, and a live SVG track map with zero server delay.
- **Automated Flag System**: Automatic detection for Yellow Flags (collisions/engine failures) and Blue Flags (lapped drivers), plus per-sector manual hazard control.
- **Penalty Management**: Comprehensive penalty system including time penalties, yellow-flag overtake give-back enforcement, black flags, jump-start detection, and automated pit lane speed enforcement.
- **Race Control Dashboard**: Dedicated interface for race directors with a full event log, WEC endurance management, team/sponsor branding, spectator ticketing, and live chat moderation.

## Tech Stack

- **Backend**: TypeScript + Node.js + Express + `ws`
- **Database**: SQLite (via `better-sqlite3` in WAL mode)
- **Validation**: Zod
- **Frontend**: React + TypeScript + Vite + Tailwind CSS
- **Real-time Communication**: WebSocket (`/ws`, `/ws_cef`)

## Development & Running

### Environment Variables

Copy `.env.example` to `.env` and adjust as needed:

- `PORT` — HTTP/WebSocket server port (default: `6767`)
- `ENVIRONMENT` — `development` or `production` (enables `Secure` session cookies in production)
- `DB_PATH` — Path to SQLite database file (default: `raceroom.db`)
- `ADMIN_DEFAULT_PASSWORD` — Initial seeded admin password on first database initialization

### Backend Commands

```bash
npm install
npm run dev        # Development server via tsx
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint check
npm run build      # Compile TypeScript to dist/
npm start          # Run compiled server (node dist/main.js)
```

### Frontend Commands

```bash
cd frontend
npm install
npm run build      # Output production SPA bundle to frontend/dist/
```

## Changelog

### v6.0.0
- **TypeScript Backend Migration**: Migrated the entire backend to strict TypeScript on Node.js (Express, `ws`, `better-sqlite3`, Zod) with full REST/WebSocket contract parity and fixed state synchronization, multi-sector manual yellow flag, endurance reset, team rename persistence, and session-expiry bugs.

### v5.0.0 (2026-04-21)
- **Scoreboard UI Redesign**: Major visual upgrades including stackable detail statuses, dynamic banner borders, F1-style "Laps to go" and Safety Car FIA-style redesign. Added a checkered flag animation slider and "half design" banner.
- **HUD Architecture Refactoring**: Massive modular refactor of `/driver_hud`, `/driver_hud_debug`, and `/live_hud`.
- **Qualifying System**: Introduced `/qualifying_cef` with overhead time and javascript-based frontend logic.
- **Race Logic Improvements**: Backend lap synchronization, advanced lap countdown logic, refined checkered flag rules, and decoupled UI updating from total laps validation.
- **Debugging Capabilities**: Added `/scoreboard_cef_debug` for detailed logging and easier UI testing.
- **Controls & Toggles**: Added UI scale, sector flags toggles, map toggles, and real-time blue flag indicators.

### v4.0.0 (2026-03-27)
- **Implementation Tracking**: Lap counting, sector detection, and pit auto-detection based on XY projection to track centerline.
- **Custom CEF Scoreboard**: In-game overlay scoreboard featuring position, gap time, badges (PIT/BLUE), sector dots, and live SVG track map directly from CEF data.
- **Pit Speed Enforcement**: Automated warning overlay for exceeding 15 MPH in the pit lane, including backend violation tracking.
- **Architecture Overhaul**: Refactored codebase from monolithic to modular structure.
- **CSS/JS Extraction**: Extracted inline styles and scripts to shared static files, reducing template size by 64%.
- **Dead Code Cleanup**: Removed unused assets and logout functionality in HUD templates.
- **HUD Sync**: Synchronized body elements across `driver_hud`, `driver_debug`, and `live_hud`.
- **Bug Fixes**: Resolved session field lap counter issue.

### v3.1.0 (2026-01-30)
- **Driver HUD**: Enlarged Fuel and Health bars with percentage indicators.
- **Dashboard**: Improved 3-column layout with centered header.
- **Visibility**: Enhanced driver number visibility on the dashboard.
- **Pit Mode**: Changed activation key from `P` to `\`.
- **Bug Fixes**: Resolved container build errors.

### v3.0.0 (2026-01-27)
- **System Overhaul**: Upgraded Telemetry System to WebSocket Protocol for zero-delay synchronization.
- **Live Track Map**: Real-time visualization of driver positions.
- **Spectator HUD**: Dedicated interface for broadcasts and streaming.
- **Logic Improvements**: Enhanced Green Flag logic.

### v2.1.0 (2026-01-24)
- **Event Log**: Added history panel for flags and penalties in the Dashboard.
- **Dashboard**: Layout improvements incorporating glassmorphism design.

### v2.0.0 (2026-01-24)
- **Real-time Telemetry**: Added tracking for Speed, RPM, Gears, Fuel, and Health.
- **Grid Position**: Implemented automatic 2m distance offset.
- **Pit Mode**: Added detection with a 15-second validation timer.
- **Auto Yellow Flag**: Introduced collision and engine failure detection.
- **Auto Blue Flag**: Introduced lapped drivers detection.
- **Track Selection**: Added support for 5 maps (Zancudo, Vinewood, etc.).

### v1.0.0 (2026-01-16)
- **Race Control Dashboard**: Introduced full flag management system.
- **Driver HUD Overlay**: Added Speedometer and Flag indicators.
- **Penalty System**: Implemented Time Penalties, Give Back, and Black Flag.
- **Start Light Sequence**: Added 5-lights starting system.
