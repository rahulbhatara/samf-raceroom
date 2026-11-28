(function (window) {
  "use strict";

  window.Scoreboard = window.Scoreboard || {};

  // ─── Internal State ────────────────────────────────────────────────────────
  var trackDef = null;
  var bb = null;
  var corners = [];
  var pollTimer = null;
  var animFrameId = null;
  var lastFrameTime = performance.now();

  // Container bounds in 1080p base px (the container is scaled by --ui-scale).
  // The actual box is sized to the track's aspect ratio so the circuit fills it.
  var MAP_MAX_W = 325;
  var MAP_MAX_H = 234;
  var MAP_MIN_SIDE = 140;
  var SVG_PADDING = 16;
  var ROTATE_GAIN = 1.12; // rotate 90° only if it enlarges the drawing by >= 12%

  var SVG_WIDTH = MAP_MAX_W;
  var SVG_HEIGHT = MAP_MAX_H;
  var scale = 1;
  var offX = 0;
  var offY = 0;
  var rotated = false;

  // Active car tracking for smooth LERP interpolation
  // Map of carNum (string) -> CarState
  var activeCars = {};

  // ─── Projections & Geometry Helpers ────────────────────────────────────────

  function fitScale(w, h) {
    var availW = MAP_MAX_W - SVG_PADDING * 2;
    var availH = MAP_MAX_H - SVG_PADDING * 2;
    return Math.min(availW / w, availH / h);
  }

  function updateTransformMetrics() {
    if (!bb) return;
    var rangeX = (bb.max_x - bb.min_x) || 1;
    var rangeY = (bb.max_y - bb.min_y) || 1;

    // Pick the orientation that draws the circuit largest inside the max box
    var sNormal = fitScale(rangeX, rangeY);
    var sRotated = fitScale(rangeY, rangeX);
    rotated = sRotated > sNormal * ROTATE_GAIN;

    var drawW = rotated ? rangeY : rangeX;
    var drawH = rotated ? rangeX : rangeY;
    scale = rotated ? sRotated : sNormal;

    // Shrink-wrap the container around the drawing (no dead letterbox space)
    SVG_WIDTH = Math.max(MAP_MIN_SIDE, Math.round(drawW * scale + SVG_PADDING * 2));
    SVG_HEIGHT = Math.max(MAP_MIN_SIDE, Math.round(drawH * scale + SVG_PADDING * 2));

    offX = (SVG_WIDTH - drawW * scale) / 2;
    offY = (SVG_HEIGHT - drawH * scale) / 2;
  }

  function worldToSvg(wx, wy) {
    if (!bb) return { x: 0, y: 0 };
    if (rotated) {
      // 90° clockwise: world north points right
      return {
        x: offX + (wy - bb.min_y) * scale,
        y: offY + (wx - bb.min_x) * scale,
      };
    }
    return {
      x: offX + (wx - bb.min_x) * scale,
      y: offY + (bb.max_y - wy) * scale,
    };
  }

  function worldDirToSvg(dx, dy) {
    return rotated ? { x: dy, y: dx } : { x: dx, y: -dy };
  }

  function angleDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  }

  /**
   * Catmull-Rom to Cubic Bezier converter for silky-smooth SVG track paths.
   * Handles both closed circuits (wrapping modulo) and open paths (linear endpoint extrapolation).
   */
  function pointsToSmoothPath(pts, closed) {
    if (!pts || pts.length < 2) return "";
    var n = pts.length;
    if (n === 2) {
      return "M " + pts[0].x.toFixed(1) + "," + pts[0].y.toFixed(1) + " L " + pts[1].x.toFixed(1) + "," + pts[1].y.toFixed(1);
    }

    var d = "M " + pts[0].x.toFixed(1) + "," + pts[0].y.toFixed(1);
    for (var i = 0; i < n; i++) {
      if (!closed && i === n - 1) break;

      var p0, p1, p2, p3;
      if (closed) {
        p0 = pts[(i - 1 + n) % n];
        p1 = pts[i];
        p2 = pts[(i + 1) % n];
        p3 = pts[(i + 2) % n];
      } else {
        p1 = pts[i];
        p2 = pts[i + 1];
        p0 = (i === 0) ? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y } : pts[i - 1];
        p3 = (i + 2 >= n) ? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y } : pts[i + 2];
      }

      var cp1x = p1.x + (p2.x - p0.x) / 6;
      var cp1y = p1.y + (p2.y - p0.y) / 6;
      var cp2x = p2.x - (p3.x - p1.x) / 6;
      var cp2y = p2.y - (p3.y - p1.y) / 6;

      d += " C " + cp1x.toFixed(1) + "," + cp1y.toFixed(1) + " " + cp2x.toFixed(1) + "," + cp2y.toFixed(1) + " " + p2.x.toFixed(1) + "," + p2.y.toFixed(1);
    }

    if (closed) d += " Z";
    return d;
  }

  // ─── Centerline Spatial Resampler & Smoothing Helper ───────────────────────

  /**
   * Adaptive spatial resampler: converts dense 1m centerline points to uniform ~8.5m
   * steps for silky-smooth Bezier generation and robust corner detection without jitter.
   */
  function resampleCenterline(pts, targetStepM) {
    if (!pts || pts.length < 10) return pts;
    targetStepM = typeof targetStepM === "number" ? targetStepM : 8.5;

    // Check if points are already coarse (e.g. >= 12m spacing)
    var sampleCount = Math.min(pts.length - 1, 40);
    var sampleDist = 0;
    for (var s = 0; s < sampleCount; s++) {
      var dx = pts[s + 1].x - pts[s].x;
      var dy = pts[s + 1].y - pts[s].y;
      sampleDist += Math.sqrt(dx * dx + dy * dy);
    }
    var avgStep = sampleDist / (sampleCount || 1);
    if (avgStep >= 12.0) {
      return pts;
    }

    var resampled = [pts[0]];
    var accum = 0;
    for (var i = 1; i < pts.length; i++) {
      var p0 = pts[i - 1];
      var p1 = pts[i];
      var step = Math.sqrt((p1.x - p0.x) * (p1.x - p0.x) + (p1.y - p0.y) * (p1.y - p0.y));
      accum += step;
      if (accum >= targetStepM) {
        resampled.push(p1);
        accum -= targetStepM;
      }
    }
    return resampled;
  }

  // ─── Frontend Turn / Corner Detection Algorithm ────────────────────────────

  /**
   * Detects turns along the track centerline purely in frontend:
   * 1. Evaluates curvature & heading deltas on spatially uniform points (~8.5m).
   * 2. Detects local curvature peaks (apexes) across a sliding window.
   * 3. Enforces minimum physical separation (~24m) between successive apexes.
   * 4. Positions turn labels outward with SVG collision avoidance.
   */
  function detectCorners(pts, minTurnAngleDeg) {
    if (!pts || pts.length < 10) return [];
    var smoothPts = resampleCenterline(pts, 8.5);
    var n = smoothPts.length;
    var span = 2; // Tangent smoothing over ~17m baseline

    var curvatures = [];
    for (var i = 0; i < n; i++) {
      var pPrev = smoothPts[(i - span + n) % n];
      var pCurr = smoothPts[i];
      var pNext = smoothPts[(i + span) % n];

      var headingIn = Math.atan2(pCurr.y - pPrev.y, pCurr.x - pPrev.x);
      var headingOut = Math.atan2(pNext.y - pCurr.y, pNext.x - pCurr.x);
      var diff = angleDiff(headingIn, headingOut);

      var midHeading = headingIn + diff / 2;
      var normX = -Math.sin(midHeading);
      var normY = Math.cos(midHeading);

      curvatures.push({
        index: i,
        point: pCurr,
        diffDeg: diff * 180 / Math.PI,
        normX: normX,
        normY: normY,
      });
    }

    var minPeakCurv = 9.0; // Minimum degrees heading change to qualify as corner peak
    var minApexDistMeters = 28.0; // Minimum physical separation between corner apexes
    var peaks = [];

    for (var j = 0; j < n; j++) {
      var c = Math.abs(curvatures[j].diffDeg);
      if (c >= minPeakCurv) {
        var isMax = true;
        for (var w = -2; w <= 2; w++) {
          if (w !== 0 && Math.abs(curvatures[(j + w + n) % n].diffDeg) > c) {
            isMax = false;
            break;
          }
        }
        if (isMax) {
          var item = curvatures[j];
          var pt = item.point;
          if (peaks.length > 0) {
            var lastPt = peaks[peaks.length - 1].point;
            var ddx = pt.x - lastPt.x;
            var ddy = pt.y - lastPt.y;
            var distSq = ddx * ddx + ddy * ddy;
            if (distSq < minApexDistMeters * minApexDistMeters) {
              if (c > Math.abs(peaks[peaks.length - 1].diffDeg)) {
                peaks[peaks.length - 1] = item;
              }
              continue;
            }
          }
          peaks.push(item);
        }
      }
    }

    // Wrap-around suppression at track seam
    if (peaks.length > 1) {
      var firstPt = peaks[0].point;
      var lastPeakPt = peaks[peaks.length - 1].point;
      var wrapDistSq = (firstPt.x - lastPeakPt.x) * (firstPt.x - lastPeakPt.x) + (firstPt.y - lastPeakPt.y) * (firstPt.y - lastPeakPt.y);
      if (wrapDistSq < minApexDistMeters * minApexDistMeters) {
        if (Math.abs(peaks[peaks.length - 1].diffDeg) > Math.abs(peaks[0].diffDeg)) {
          peaks.shift();
        } else {
          peaks.pop();
        }
      }
    }

    // Map turns with projected outward SVG positions and label collision avoidance
    var placedLabels = [];
    var minSvgLabelDist = 11.0; // pixels

    return peaks.map(function (t, order) {
      var sApex = worldToSvg(t.point.x, t.point.y);
      var dirSign = t.diffDeg > 0 ? 1 : -1;
      var labelOffset = 9; // pixels offset away from track ribbon
      var sNorm = worldDirToSvg(t.normX, t.normY);

      var labelX = sApex.x + dirSign * sNorm.x * labelOffset;
      var labelY = sApex.y + dirSign * sNorm.y * labelOffset;

      for (var it = 0; it < 3; it++) {
        for (var l = 0; l < placedLabels.length; l++) {
          var prev = placedLabels[l];
          var lx = labelX - prev.x;
          var ly = labelY - prev.y;
          var d = Math.sqrt(lx * lx + ly * ly);
          if (d < minSvgLabelDist) {
            if (d > 0.5) {
              labelX += (lx / d) * (minSvgLabelDist - d + 2);
              labelY += (ly / d) * (minSvgLabelDist - d + 2);
            } else {
              labelX += dirSign * sNorm.x * 7;
              labelY += dirSign * sNorm.y * 7;
            }
          }
        }
      }
      placedLabels.push({ x: labelX, y: labelY });

      return {
        number: order + 1,
        apex: t.point,
        sApex: sApex,
        labelX: labelX,
        labelY: labelY,
        direction: t.diffDeg > 0 ? "L" : "R",
        angleDeg: t.diffDeg,
      };
    });
  }

  // ─── Data Ingestion ────────────────────────────────────────────────────────

  function fetchTrackDef() {
    fetch("/api/race/trackdef")
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.centerline && data.centerline.length > 2) {
          loadTrackData(data);
          return;
        }
        fetchFallbackCdn();
      })
      .catch(function () {
        fetchFallbackCdn();
      });
  }

  function fetchFallbackCdn() {
    fetch("/static/trackdef.json")
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data && data.centerline && data.centerline.length > 2) {
          loadTrackData(data);
        }
      })
      .catch(function () {});
  }

  function loadTrackData(data) {
    trackDef = data;
    bb = data.bounding_box;

    if (!bb && data.centerline && data.centerline.length > 0) {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      data.centerline.forEach(function (pt) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      });
      bb = { min_x: minX, max_x: maxX, min_y: minY, max_y: maxY };
    }

    updateTransformMetrics();
    corners = detectCorners(data.centerline, 20);

    renderTrackPath();
    startAnimLoop();
  }

  // ─── Track Path & SVG Visual Layer Rendering ───────────────────────────────

  function renderTrackPath() {
    var DOM = window.Scoreboard.DOM;
    var container = (DOM && DOM.trackMapContainer) || document.getElementById("sb-track-map-container");
    if (!trackDef || !bb || !trackDef.centerline || trackDef.centerline.length < 2) {
      if (container) container.style.display = "none";
      return;
    }

    var state = window.Scoreboard.state || {};
    var centerline = resampleCenterline(trackDef.centerline, 8.5);
    var sectors = trackDef.sectors;

    var baseGroup = document.getElementById("track-base-group");
    var sectorsGroup = document.getElementById("track-sectors-group");
    var featuresGroup = document.getElementById("track-features-group");
    var cornersGroup = document.getElementById("track-corners-group");
    var svg = document.getElementById("sb-track-map-svg");

    if (svg) {
      svg.setAttribute("viewBox", "0 0 " + SVG_WIDTH + " " + SVG_HEIGHT);
    }
    if (container) {
      container.style.width = SVG_WIDTH + "px";
      container.style.height = SVG_HEIGHT + "px";
    }

    // Convert full centerline to SVG points
    var n = centerline.length;
    var svgCenterline = centerline.map(function (pt) {
      return worldToSvg(pt.x, pt.y);
    });

    // Precompute smooth closed Bezier segments for the entire track loop
    var segs = [];
    for (var i = 0; i < n; i++) {
      var p0 = svgCenterline[(i - 1 + n) % n];
      var p1 = svgCenterline[i];
      var p2 = svgCenterline[(i + 1) % n];
      var p3 = svgCenterline[(i + 2) % n];

      var cp1x = p1.x + (p2.x - p0.x) / 6;
      var cp1y = p1.y + (p2.y - p0.y) / 6;
      var cp2x = p2.x - (p3.x - p1.x) / 6;
      var cp2y = p2.y - (p3.y - p1.y) / 6;

      segs.push("C " + cp1x.toFixed(1) + "," + cp1y.toFixed(1) + " " + cp2x.toFixed(1) + "," + cp2y.toFixed(1) + " " + p2.x.toFixed(1) + "," + p2.y.toFixed(1));
    }

    var fullClosedD = "M " + svgCenterline[0].x.toFixed(1) + "," + svgCenterline[0].y.toFixed(1) + " " + segs.join(" ") + " Z";

    // 1. Base Ribbon Layers (Dark asphalt foundation & casing silhouette)
    if (baseGroup) {
      baseGroup.innerHTML =
        '<path class="track-ribbon-casing" d="' + fullClosedD + '" />' +
        '<path class="track-ribbon-halo" d="' + fullClosedD + '" />' +
        '<path class="track-ribbon-base" d="' + fullClosedD + '" />';
    }

    // 2. Sector Lines (Support live Yellow/Red Flag dynamic states without gaps or kinks)
    if (sectorsGroup) {
      var sectorsHtml = "";
      if (sectors && sectors.length >= 2) {
        var k1 = -1, k2 = -1;
        for (var si = 0; si < n; si++) {
          var dist = centerline[si].dist;
          if (sectors[1] && dist >= sectors[1].start_dist && k1 === -1) k1 = si;
          if (sectors[2] && dist >= sectors[2].start_dist && k2 === -1) k2 = si;
        }
        if (k1 === -1) k1 = Math.floor(n / 3);
        if (k2 === -1) k2 = Math.floor(2 * n / 3);

        function buildSectorPathD(startIdx, endIdx) {
          var d = "M " + svgCenterline[startIdx].x.toFixed(1) + "," + svgCenterline[startIdx].y.toFixed(1);
          var cur = startIdx;
          while (cur !== endIdx) {
            d += " " + segs[cur];
            cur = (cur + 1) % n;
          }
          return d;
        }

        var secDefs = [
          { num: 1, d: buildSectorPathD(0, k1) },
          { num: 2, d: buildSectorPathD(k1, k2) },
          { num: 3, d: buildSectorPathD(k2, 0) },
        ];

        secDefs.forEach(function (sec) {
          var isYellow = state.activeSectorsText && state.activeSectorsText.indexOf("S" + sec.num) !== -1;
          var isRed = state.activeFlagState === "red";
          var secClass = "track-sector-line" + (isRed ? " sector-red" : (isYellow ? " sector-yellow" : ""));
          sectorsHtml += '<path id="sector-path-' + sec.num + '" class="' + secClass + '" d="' + sec.d + '" />';
        });
      } else {
        sectorsHtml = '<path class="track-sector-line" d="' + fullClosedD + '" />';
      }
      sectorsGroup.innerHTML = sectorsHtml;
    }

    // 3. Features: Pit Lane & Finish Line
    if (featuresGroup) {
      var featHtml = "";
      // Pit lane
      if (trackDef.pit_lane && trackDef.pit_lane.length > 1) {
        var smoothPit = resampleCenterline(trackDef.pit_lane, 8.5);
        var pitSvgPts = smoothPit.map(function (p) {
          return worldToSvg(p.x, p.y);
        });
        var pitD = pointsToSmoothPath(pitSvgPts, false);
        featHtml += '<path class="track-pit-lane" d="' + pitD + '" />';
      }

      // Finish Line Marker (white perpendicular bar across track)
      if (trackDef.finish_line) {
        var sFin = worldToSvg(trackDef.finish_line.x, trackDef.finish_line.y);
        featHtml += '<g transform="translate(' + sFin.x.toFixed(1) + ',' + sFin.y.toFixed(1) + ')">' +
          '<line x1="-4" y1="-4" x2="4" y2="4" class="track-finish-line" />' +
          '<circle cx="0" cy="0" r="1.5" fill="#ffffff" />' +
        '</g>';
      }
      featuresGroup.innerHTML = featHtml;
    }

    // 4. Algorithmic Turn / Corner Numbers (T1, T2... T22)
    if (cornersGroup) {
      var turnsHtml = "";
      corners.forEach(function (t) {
        turnsHtml += '<g class="track-turn-group">' +
          '<circle cx="' + t.sApex.x.toFixed(1) + '" cy="' + t.sApex.y.toFixed(1) + '" r="1.8" class="track-turn-apex" />' +
          '<text x="' + t.labelX.toFixed(1) + '" y="' + t.labelY.toFixed(1) + '" class="track-turn-label">' + t.number + '</text>' +
        '</g>';
      });
      cornersGroup.innerHTML = turnsHtml;
    }

    if (container) {
      container.style.display = "flex";
    }
  }

  function updateSectorHighlights() {
    var state = window.Scoreboard.state || {};
    for (var num = 1; num <= 3; num++) {
      var el = document.getElementById("sector-path-" + num);
      if (!el) continue;
      var isYellow = state.activeSectorsText && state.activeSectorsText.indexOf("S" + num) !== -1;
      var isRed = state.activeFlagState === "red";
      var secClass = "track-sector-line" + (isRed ? " sector-red" : (isYellow ? " sector-yellow" : ""));
      if (el.getAttribute("class") !== secClass) {
        el.setAttribute("class", secClass);
      }
    }
  }

  // ─── Car Marker Class Styling Resolution ───────────────────────────────────

  function resolveCarClassColor(carClass) {
    if (!carClass) return "#3b82f6";
    var uc = String(carClass).toUpperCase().trim();
    if (uc.indexOf("HYPER") !== -1) return "#e10600";
    if (uc.indexOf("GT PRO") !== -1 || uc.indexOf("PRO") !== -1 || uc.indexOf("LMGT3") !== -1) return "#f97316";
    if (uc.indexOf("GT4") !== -1) return "#10b981";
    return "#3b82f6";
  }

  // ─── Telemetry Ingestion & LERP Target Updating ─────────────────────────────

  /**
   * Receives incoming low-frequency car updates from WebSocket / CEF
   * and sets LERP targets for the 60+ FPS animation engine.
   */
  function updateCarMarkers(customEntries) {
    updateSectorHighlights();
    if (!trackDef || !bb) return;
    var state = window.Scoreboard.state || {};
    var entries = customEntries || state.entries || [];
    var enduranceData = state.enduranceData;
    var now = performance.now();

    var seenCars = {};

    // 1. WEC Endurance Mode: Direct telemetry ingestion
    if (state.mode === "endurance" && enduranceData && Array.isArray(enduranceData.cars) && enduranceData.cars.length > 0) {
      var hasEndurancePos = false;
      enduranceData.cars.forEach(function (car) {
        if (typeof car.pos_x === "number" && typeof car.pos_y === "number" && (car.pos_x !== 0 || car.pos_y !== 0)) {
          hasEndurancePos = true;
          var numStr = String(car.car_number || 0);
          seenCars[numStr] = true;

          var classColor = resolveCarClassColor(car.car_class);
          var badgeColor = car.color || classColor;

          upsertCarTarget(numStr, {
            targetX: car.pos_x,
            targetY: car.pos_y,
            carNumber: car.car_number,
            carClass: car.car_class,
            color: badgeColor,
            inPit: Boolean(car.in_pit),
            activeDriver: car.active_driver,
            overallPosition: car.overall_position || 1,
            now: now,
          });
        }
      });

      if (hasEndurancePos) {
        pruneInactiveCars(now, seenCars);
        return;
      }
    }

    // 2. Sprint / Standard entries matching
    entries.forEach(function (entry) {
      var pos = entry.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) return;

      var nameLower = (entry.name || "").toLowerCase().trim();
      var nameSpaced = nameLower.replace(/_/g, " ");

      var enduranceMatch = null;
      if (enduranceData && Array.isArray(enduranceData.cars)) {
        enduranceMatch = enduranceData.cars.find(function (c) {
          return c.car_number === entry.car_number ||
            (c.active_driver && (
              c.active_driver.toLowerCase().trim() === nameLower ||
              c.active_driver.toLowerCase().trim() === nameSpaced
            ));
        });
      }

      if (enduranceMatch && enduranceMatch.active_driver) {
        var activeDriverNorm = enduranceMatch.active_driver.toLowerCase().trim();
        var isActive = nameLower === activeDriverNorm || nameSpaced === activeDriverNorm;
        if (!isActive) return;
      }

      var carNum = enduranceMatch ? enduranceMatch.car_number : (entry.car_number || entry.id || 0);
      var numStr = String(carNum);
      seenCars[numStr] = true;

      var carClass = enduranceMatch ? enduranceMatch.car_class : (entry.class || "SPRINT");
      var color = (enduranceMatch && enduranceMatch.color) || entry.color || resolveCarClassColor(carClass);
      var inPit = enduranceMatch ? Boolean(enduranceMatch.in_pit) : Boolean(entry.in_pit);

      upsertCarTarget(numStr, {
        targetX: pos.x,
        targetY: pos.y,
        carNumber: carNum,
        carClass: carClass,
        color: color,
        inPit: inPit,
        activeDriver: entry.name,
        overallPosition: entry.position_index || 1,
        now: now,
      });
    });

    pruneInactiveCars(now, seenCars);
  }

  function upsertCarTarget(numStr, data) {
    if (!activeCars[numStr]) {
      // First sighting: snap immediately to coordinate
      activeCars[numStr] = {
        numStr: numStr,
        carNumber: data.carNumber,
        carClass: data.carClass,
        color: data.color,
        inPit: data.inPit,
        x: data.targetX,
        y: data.targetY,
        targetX: data.targetX,
        targetY: data.targetY,
        lastUpdated: data.now,
        active: true,
        domNode: null,
      };
    } else {
      var car = activeCars[numStr];
      car.targetX = data.targetX;
      car.targetY = data.targetY;
      car.color = data.color || car.color;
      car.carClass = data.carClass || car.carClass;
      car.inPit = data.inPit !== undefined ? data.inPit : car.inPit;
      car.lastUpdated = data.now;
      car.active = true;

      // Anti-teleport snap: if coordinate jump is > 260m, snap directly without flying
      var dx = data.targetX - car.x;
      var dy = data.targetY - car.y;
      if (dx * dx + dy * dy > 260 * 260) {
        car.x = data.targetX;
        car.y = data.targetY;
      }
    }
  }

  function pruneInactiveCars(now, seenCars) {
    for (var key in activeCars) {
      if (activeCars.hasOwnProperty(key)) {
        var car = activeCars[key];
        // If not seen in 20 seconds, mark inactive and remove DOM node
        if (!seenCars[key] && now - car.lastUpdated > 20000) {
          if (car.domNode && car.domNode.parentNode) {
            car.domNode.parentNode.removeChild(car.domNode);
          }
          delete activeCars[key];
        }
      }
    }
  }

  // ─── 60+ FPS Exponential Damping LERP Animation Engine ─────────────────────

  function startAnimLoop() {
    if (animFrameId) return;
    lastFrameTime = performance.now();
    animLoop(lastFrameTime);
  }

  function animLoop(now) {
    var dt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    if (dt > 0.1) dt = 0.1; // clamp delta time if tab paused

    // Exponential smoothing factor: curr += (target - curr) * (1 - e^(-decayRate * dt))
    var decayRate = 8.5; // Tuned for buttery gliding motion without noticeable lag
    var factor = 1 - Math.exp(-decayRate * dt);

    var carsGroup = document.getElementById("track-cars-group");
    if (carsGroup && bb) {
      for (var key in activeCars) {
        if (activeCars.hasOwnProperty(key)) {
          var car = activeCars[key];
          if (!car.active) continue;

          // Smooth interpolation towards latest target
          car.x += (car.targetX - car.x) * factor;
          car.y += (car.targetY - car.y) * factor;

          var svgPos = worldToSvg(car.x, car.y);
          renderCarMarkerNode(carsGroup, car, svgPos);
        }
      }
    }

    animFrameId = requestAnimationFrame(animLoop);
  }

  /**
   * High performance DOM node updater - avoids string concatenation & GC thrashing.
   */
  function renderCarMarkerNode(parentGroup, car, pos) {
    if (!car.domNode) {
      var g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("id", "car-marker-" + car.numStr);
      g.setAttribute("class", "track-car-marker");

      var core = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      core.setAttribute("cx", "0");
      core.setAttribute("cy", "0");
      core.setAttribute("r", "5.5");
      core.setAttribute("fill", car.color);
      core.setAttribute("stroke", "rgba(0,0,0,0.75)");
      core.setAttribute("stroke-width", "1");
      g.appendChild(core);

      // Car number text
      var text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", "0");
      text.setAttribute("y", "0");
      text.setAttribute("dy", "0.32em");
      text.setAttribute("class", "car-num-text");
      text.textContent = String(car.carNumber);
      g.appendChild(text);

      // Pit indicator badge
      var pit = document.createElementNS("http://www.w3.org/2000/svg", "text");
      pit.setAttribute("x", "5.5");
      pit.setAttribute("y", "-3.5");
      pit.setAttribute("class", "car-pit-badge");
      pit.textContent = "P";
      pit.style.display = car.inPit ? "block" : "none";
      g.appendChild(pit);

      parentGroup.appendChild(g);
      car.domNode = g;
      car._coreEl = core;
      car._pitEl = pit;
    }

    // Sub-pixel transform for smooth gliding; skip DOM writes when nothing moved
    var tf = "translate(" + pos.x.toFixed(2) + "," + pos.y.toFixed(2) + ")";
    if (car._tf !== tf) {
      car._tf = tf;
      car.domNode.setAttribute("transform", tf);
    }

    if (car._coreEl && car._color !== car.color) {
      car._color = car.color;
      car._coreEl.setAttribute("fill", car.color);
    }

    var pitDisplay = car.inPit ? "block" : "none";
    if (car._pitEl && car._pitDisplay !== pitDisplay) {
      car._pitDisplay = pitDisplay;
      car._pitEl.style.display = pitDisplay;
    }
  }

  // Background polling for track definition changes
  pollTimer = setInterval(fetchTrackDef, 12000);

  // ─── Public API Exports ────────────────────────────────────────────────────
  window.Scoreboard.trackMap = {
    fetchTrackDef: fetchTrackDef,
    loadTrackData: loadTrackData,
    renderTrackPath: renderTrackPath,
    updateSectorHighlights: updateSectorHighlights,
    updateCarMarkers: updateCarMarkers,
    detectCorners: detectCorners,
    resampleCenterline: resampleCenterline,
    worldToSvg: worldToSvg,
    getActiveCars: function () { return activeCars; },
  };

})(window);
