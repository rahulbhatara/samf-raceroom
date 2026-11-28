## [SAMC Spedometer] v1.0.0 (2026-01-16)
```
1. [ADD] Race Control Dashboard with full flag management system
2. [ADD] Driver HUD overlay with Speedometer and Flag indicators
3. [ADD] Penalty System (Time Penalties, Give Back, Black Flag)
4. [ADD] Start Light Sequence (5-lights)
```

## [SAMC Spedometer] v2.0.0 (2026-01-24)
```
1. [ADD] Real-time Telemetry system (Speed, RPM, Gears, Fuel, Health)
2. [ADD] Grid Position system with automatic 2m distance offset
3. [ADD] Pit Mode detection with 15-second validation timer
4. [ADD] Automatic Yellow Flag detection (Collision/Engine Failure)
5. [ADD] Automatic Blue Flag detection for lapped drivers
6. [ADD] Track Selection menu (5 Maps: Zancudo, Vinewood, etc.)
7. [ADD] New Dashboard controls: SET GRID, RESTART, RESET PENALTIES
8. [CHANGE] Driver HUD now displays Odometer in meters
```

## [SAMC Spedometer] v2.1.0 (2026-01-24)
```
1. [ADD] Event Log panel on Dashboard (History of flags & penalties)
2. [CHANGE] Dashboard layout improvements
```

## [SAMC Spedometer] v3.0.0 (2026-01-27)
```
1. [CHANGE] SYSTEM OVERHAUL: Upgraded Telemetry System to WebSocket Protocol (Zero Delay & Instant Sync) - Sistem makin gacor!
2. [ADD] Live Track Map page for visualizing driver positions (Note: Masih kurang seamless karena limitasi data dari server)
3. [ADD] Spectator HUD page for broadcast/streaming
4. [FIX] Green Flag logical improvements
```
### [NOTE]
Sudah koordinasi dengan developer server (Bang Ian) untuk akses Custom Scoreboard API. Besar harapan kami fitur ini bisa segera rilis, sehingga kedepannya visualisasi Track Map dan data Telemetry bisa 100% real-time dan super akurat tanpa delay, menuju JGV jadi server balapan:thumbsup:

## [SAMC Spedometer] v3.1.0 (2026-01-30)
```
1. [IMPROVE] Driver HUD: Fuel & Health bars enlarged 2x + percentage text display (e.g. 100%)
2. [CHANGE] Pit Mode toggle key changed from "P" to "\" (backslash) to prevent accidental triggers
```

## [SAMC Spedometer] v4.0.0 (2026-03-27)
```
1. [ADD] Custom CEF Raceroom Scoreboard: In-game overlay with position, gap time, and badges (PIT/Auto BLUE Flag)
2. [ADD] Live Track Map now REAL-TIME directly from Raceroom API
3. [ADD] Implementation Tracking: Automatic lap counting & sector detection from XY position via Raceroom API
4. [ADD] Pit Auto-Detection: Automatic pit entry/exit detection based on track position
5. [ADD] Pit Speed Warning now automatically shown
6. [FIX] Lap counter now works correctly (was broken in previous version)
```
### [NOTE]
Custom Scoreboard Raceroom API dari server (Bang Ian) sudah berhasil diintegrasikan! Sesuai sebelumnya, sekarang Track Map dan Telemetry sudah 100% real-time dan akurat. Posisi driver di map update langsung dari game engine tanpa perlu lewat server dulu.