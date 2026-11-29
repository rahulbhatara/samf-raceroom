/* ==========================================================================
   SAMC RaceRoom - Scoreboard: Vector Track Mini-Map & 60 FPS LERP Markers
   ========================================================================== */
(function (window) {
  "use strict";

  var SB = (window.Scoreboard = window.Scoreboard || {});

  var trackDef = null;
  var trackFingerprint = "";
  var bb = null;
  var corners = [];
  var pollTimer = null;
  var animFrameId = null;
  var lastFrameTime = 0;

  var MAP_MAX_W = 325;
  var MAP_MAX_H = 234;
  var MAP_MIN_SIDE = 140;
  var SVG_PADDING = 16;
  var ROTATE_GAIN = 1.12;

  var SVG_WIDTH = MAP_MAX_W;
  var SVG_HEIGHT = MAP_MAX_H;
  var scale = 1;
  var offX = 0;
  var offY = 0;
  var rotated = false;

  var activeCars = {};

  function nowMs() {
    return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
  }

  function fitScale(w, h) {
    return Math.min((MAP_MAX_W - SVG_PADDING * 2) / w, (MAP_MAX_H - SVG_PADDING * 2) / h);
  }

  function updateTransformMetrics() {
    if (!bb) return;
    var rangeX = (bb.max_x - bb.min_x) || 1;
    var rangeY = (bb.max_y - bb.min_y) || 1;
    var sNormal = fitScale(rangeX, rangeY);
    var sRotated = fitScale(rangeY, rangeX);
    rotated = sRotated > sNormal * ROTATE_GAIN;

    var drawW = rotated ? rangeY : rangeX;
    var drawH = rotated ? rangeX : rangeY;
    scale = rotated ? sRotated : sNormal;

    SVG_WIDTH = Math.max(MAP_MIN_SIDE, Math.round(drawW * scale + SVG_PADDING * 2));
    SVG_HEIGHT = Math.max(MAP_MIN_SIDE, Math.round(drawH * scale + SVG_PADDING * 2));
    offX = (SVG_WIDTH - drawW * scale) / 2;
    offY = (SVG_HEIGHT - drawH * scale) / 2;
  }

  function worldToSvg(wx, wy) {
    if (!bb) return { x: 0, y: 0 };
    if (rotated) return { x: offX + (wy - bb.min_y) * scale, y: offY + (wx - bb.min_x) * scale };
    return { x: offX + (wx - bb.min_x) * scale, y: offY + (bb.max_y - wy) * scale };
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

  function buildBezierSegments(pts, closed) {
    var segs = [];
    var n = pts.length;
    for (var i = 0; i < n; i++) {
      if (!closed && i === n - 1) break;
      var p1 = pts[i];
      var p2 = closed ? pts[(i + 1) % n] : pts[i + 1];
      var p0 = closed
        ? pts[(i - 1 + n) % n]
        : (i === 0 ? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y } : pts[i - 1]);
      var p3 = closed
        ? pts[(i + 2) % n]
        : (i + 2 >= n ? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y } : pts[i + 2]);

      var cp1x = p1.x + (p2.x - p0.x) / 6;
      var cp1y = p1.y + (p2.y - p0.y) / 6;
      var cp2x = p2.x - (p3.x - p1.x) / 6;
      var cp2y = p2.y - (p3.y - p1.y) / 6;
      segs.push("C " + cp1x.toFixed(1) + "," + cp1y.toFixed(1) + " " + cp2x.toFixed(1) + "," + cp2y.toFixed(1) + " " + p2.x.toFixed(1) + "," + p2.y.toFixed(1));
    }
    return segs;
  }

  function pointsToSmoothPath(pts, closed) {
    if (!pts || pts.length < 2) return "";
    if (pts.length === 2) {
      return "M " + pts[0].x.toFixed(1) + "," + pts[0].y.toFixed(1) + " L " + pts[1].x.toFixed(1) + "," + pts[1].y.toFixed(1);
    }
    return "M " + pts[0].x.toFixed(1) + "," + pts[0].y.toFixed(1) + " " +
      buildBezierSegments(pts, closed).join(" ") + (closed ? " Z" : "");
  }

  function resampleCenterline(pts, targetStepM) {
    if (!pts || pts.length < 10) return pts;
    var stepM = typeof targetStepM === "number" ? targetStepM : 8.5;
    var sampleCount = Math.min(pts.length - 1, 40);
    var sampleDist = 0;
    for (var s = 0; s < sampleCount; s++) {
      var dx = pts[s + 1].x - pts[s].x;
      var dy = pts[s + 1].y - pts[s].y;
      sampleDist += Math.sqrt(dx * dx + dy * dy);
    }
    if (sampleDist / (sampleCount || 1) >= 12.0) return pts;

    var resampled = [pts[0]];
    var accum = 0;
    for (var i = 1; i < pts.length; i++) {
      var ddx = pts[i].x - pts[i - 1].x;
      var ddy = pts[i].y - pts[i - 1].y;
      accum += Math.sqrt(ddx * ddx + ddy * ddy);
      if (accum >= stepM) {
        resampled.push(pts[i]);
        accum -= stepM;
      }
    }
    return resampled;
  }

  function detectCorners(pts, minTurnAngleDeg) {
    if (!pts || pts.length < 10) return [];
    var smoothPts = resampleCenterline(pts, 8.5);
    var n = smoothPts.length;
    var span = 2;
    var curvatures = [];

    for (var i = 0; i < n; i++) {
      var pPrev = smoothPts[(i - span + n) % n];
      var pCurr = smoothPts[i];
      var pNext = smoothPts[(i + span) % n];
      var hIn = Math.atan2(pCurr.y - pPrev.y, pCurr.x - pPrev.x);
      var hOut = Math.atan2(pNext.y - pCurr.y, pNext.x - pCurr.x);
      var diff = angleDiff(hIn, hOut);
      var mid = hIn + diff / 2;
      curvatures.push({
        index: i,
        point: pCurr,
        diffDeg: diff * 180 / Math.PI,
        normX: -Math.sin(mid),
        normY: Math.cos(mid),
      });
    }

    var minPeakCurv = typeof minTurnAngleDeg === "number" && minTurnAngleDeg > 0 ? minTurnAngleDeg : 9.0;
    var minApexDistSq = 28.0 * 28.0;
    var peaks = [];

    for (var j = 0; j < n; j++) {
      var c = Math.abs(curvatures[j].diffDeg);
      if (c < minPeakCurv) continue;
      var isMax = true;
      for (var w = -2; w <= 2; w++) {
        if (w !== 0 && Math.abs(curvatures[(j + w + n) % n].diffDeg) > c) { isMax = false; break; }
      }
      if (!isMax) continue;

      var item = curvatures[j];
      if (peaks.length > 0) {
        var lastPt = peaks[peaks.length - 1].point;
        var ddx = item.point.x - lastPt.x;
        var ddy = item.point.y - lastPt.y;
        if (ddx * ddx + ddy * ddy < minApexDistSq) {
          if (c > Math.abs(peaks[peaks.length - 1].diffDeg)) peaks[peaks.length - 1] = item;
          continue;
        }
      }
      peaks.push(item);
    }

    if (peaks.length > 1) {
      var firstPt = peaks[0].point;
      var lastPeakPt = peaks[peaks.length - 1].point;
      var wx = firstPt.x - lastPeakPt.x;
      var wy = firstPt.y - lastPeakPt.y;
      if (wx * wx + wy * wy < minApexDistSq) {
        if (Math.abs(peaks[peaks.length - 1].diffDeg) > Math.abs(peaks[0].diffDeg)) peaks.shift();
        else peaks.pop();
      }
    }

    var placedLabels = [];
    var minSvgLabelDist = 11.0;

    return peaks.map(function (t, order) {
      var sApex = worldToSvg(t.point.x, t.point.y);
      var dirSign = t.diffDeg > 0 ? 1 : -1;
      var sNorm = worldDirToSvg(t.normX, t.normY);
      var labelX = sApex.x + dirSign * sNorm.x * 9;
      var labelY = sApex.y + dirSign * sNorm.y * 9;

      for (var it = 0; it < 3; it++) {
        for (var l = 0; l < placedLabels.length; l++) {
          var lx = labelX - placedLabels[l].x;
          var ly = labelY - placedLabels[l].y;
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

  function computeTrackFingerprint(data) {
    if (!data || !Array.isArray(data.centerline) || data.centerline.length < 2) return "";
    var cl = data.centerline;
    var first = cl[0];
    var mid = cl[Math.floor(cl.length / 2)];
    var last = cl[cl.length - 1];
    return [
      data.track_name || "",
      cl.length,
      Math.round(first.x), Math.round(first.y),
      Math.round(mid.x), Math.round(mid.y),
      Math.round(last.x), Math.round(last.y),
      Array.isArray(data.sectors) ? data.sectors.length : 0,
      Array.isArray(data.pit_lane) ? data.pit_lane.length : 0,
    ].join("|");
  }

  function fetchFallbackTrackDef() {
    fetch("/static/trackdef.json")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.centerline && data.centerline.length > 2) loadTrackData(data);
      })
      .catch(function () {});
  }

  function fetchTrackDef() {
    fetch("/api/race/trackdef")
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.centerline && data.centerline.length > 2) loadTrackData(data);
        else fetchFallbackTrackDef();
      })
      .catch(fetchFallbackTrackDef);
  }

  function loadTrackData(data) {
    var fp = computeTrackFingerprint(data);
    if (fp && fp === trackFingerprint) return false;
    trackFingerprint = fp;
    trackDef = data;
    bb = data.bounding_box;

    if (!bb && data.centerline && data.centerline.length > 0) {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (var i = 0; i < data.centerline.length; i++) {
        var pt = data.centerline[i];
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
      }
      bb = { min_x: minX, max_x: maxX, min_y: minY, max_y: maxY };
    }

    updateTransformMetrics();
    corners = detectCorners(data.centerline, 9.0);
    renderTrackPath();
    if (Object.keys(activeCars).length > 0) startAnimLoop();
    return true;
  }

  function renderTrackPath() {
    var DOM = SB.DOM;
    var container = (DOM && DOM.trackMapContainer) || document.getElementById("sb-track-map-container");
    if (!trackDef || !bb || !trackDef.centerline || trackDef.centerline.length < 2) {
      if (container) container.style.display = "none";
      return;
    }

    var state = SB.state || {};
    var centerline = resampleCenterline(trackDef.centerline, 8.5);
    var sectors = trackDef.sectors;
    var n = centerline.length;
    var svgPts = centerline.map(function (pt) { return worldToSvg(pt.x, pt.y); });
    var segs = buildBezierSegments(svgPts, true);
    var fullClosedD = "M " + svgPts[0].x.toFixed(1) + "," + svgPts[0].y.toFixed(1) + " " + segs.join(" ") + " Z";

    var svg = document.getElementById("sb-track-map-svg");
    if (svg) svg.setAttribute("viewBox", "0 0 " + SVG_WIDTH + " " + SVG_HEIGHT);
    if (container) {
      container.style.width = SVG_WIDTH + "px";
      container.style.height = SVG_HEIGHT + "px";
    }

    var baseGroup = document.getElementById("track-base-group");
    if (baseGroup) {
      baseGroup.innerHTML =
        '<path class="track-ribbon-casing" d="' + fullClosedD + '" />' +
        '<path class="track-ribbon-halo" d="' + fullClosedD + '" />' +
        '<path class="track-ribbon-base" d="' + fullClosedD + '" />';
    }

    var sectorsGroup = document.getElementById("track-sectors-group");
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
        if (k2 === -1) k2 = Math.floor((2 * n) / 3);

        var buildSectorD = function (startIdx, endIdx) {
          var d = "M " + svgPts[startIdx].x.toFixed(1) + "," + svgPts[startIdx].y.toFixed(1);
          var cur = startIdx;
          while (cur !== endIdx) {
            d += " " + segs[cur];
            cur = (cur + 1) % n;
          }
          return d;
        };

        var secDefs = [
          { num: 1, d: buildSectorD(0, k1) },
          { num: 2, d: buildSectorD(k1, k2) },
          { num: 3, d: buildSectorD(k2, 0) },
        ];
        for (var s = 0; s < secDefs.length; s++) {
          var isYellow = state.activeSectorsText && state.activeSectorsText.indexOf("S" + secDefs[s].num) !== -1;
          var isRed = state.activeFlagState === "red";
          var cls = "track-sector-line" + (isRed ? " sector-red" : (isYellow ? " sector-yellow" : ""));
          sectorsHtml += '<path id="sector-path-' + secDefs[s].num + '" class="' + cls + '" d="' + secDefs[s].d + '" />';
        }
      } else {
        sectorsHtml = '<path class="track-sector-line" d="' + fullClosedD + '" />';
      }
      sectorsGroup.innerHTML = sectorsHtml;
    }

    var featuresGroup = document.getElementById("track-features-group");
    if (featuresGroup) {
      var featHtml = "";
      if (trackDef.pit_lane && trackDef.pit_lane.length > 1) {
        var pitSvgPts = resampleCenterline(trackDef.pit_lane, 8.5).map(function (p) { return worldToSvg(p.x, p.y); });
        featHtml += '<path class="track-pit-lane" d="' + pointsToSmoothPath(pitSvgPts, false) + '" />';
      }
      if (trackDef.finish_line) {
        var sFin = worldToSvg(trackDef.finish_line.x, trackDef.finish_line.y);
        featHtml += '<g transform="translate(' + sFin.x.toFixed(1) + "," + sFin.y.toFixed(1) + ')">' +
          '<line x1="-4" y1="-4" x2="4" y2="4" class="track-finish-line" /><circle cx="0" cy="0" r="1.5" fill="#ffffff" /></g>';
      }
      featuresGroup.innerHTML = featHtml;
    }

    var cornersGroup = document.getElementById("track-corners-group");
    if (cornersGroup) {
      var turnsHtml = "";
      for (var c = 0; c < corners.length; c++) {
        var t = corners[c];
        turnsHtml += '<g class="track-turn-group">' +
          '<circle cx="' + t.sApex.x.toFixed(1) + '" cy="' + t.sApex.y.toFixed(1) + '" r="1.8" class="track-turn-apex" />' +
          '<text x="' + t.labelX.toFixed(1) + '" y="' + t.labelY.toFixed(1) + '" class="track-turn-label">' + t.number + "</text></g>";
      }
      cornersGroup.innerHTML = turnsHtml;
    }

    if (container) container.style.display = "flex";
  }

  function updateSectorHighlights() {
    var state = SB.state || {};
    for (var num = 1; num <= 3; num++) {
      var el = document.getElementById("sector-path-" + num);
      if (!el) continue;
      var isYellow = state.activeSectorsText && state.activeSectorsText.indexOf("S" + num) !== -1;
      var isRed = state.activeFlagState === "red";
      var cls = "track-sector-line" + (isRed ? " sector-red" : (isYellow ? " sector-yellow" : ""));
      if (el.getAttribute("class") !== cls) el.setAttribute("class", cls);
    }
  }

  function resolveCarClassColor(carClass) {
    if (!carClass) return "#3b82f6";
    var uc = String(carClass).toUpperCase().trim();
    if (uc.indexOf("HYPER") !== -1) return "#e10600";
    if (uc.indexOf("GT PRO") !== -1 || uc.indexOf("PRO") !== -1 || uc.indexOf("LMGT3") !== -1) return "#f97316";
    if (uc.indexOf("GT4") !== -1) return "#10b981";
    return "#3b82f6";
  }

  function upsertCarTarget(numStr, data) {
    if (!activeCars[numStr]) {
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
        dirty: true,
        domNode: null,
      };
      return;
    }

    var car = activeCars[numStr];
    car.targetX = data.targetX;
    car.targetY = data.targetY;
    car.color = data.color || car.color;
    car.carClass = data.carClass || car.carClass;
    car.inPit = data.inPit !== undefined ? data.inPit : car.inPit;
    car.lastUpdated = data.now;
    car.active = true;
    car.dirty = true;

    var dx = data.targetX - car.x;
    var dy = data.targetY - car.y;
    if (dx * dx + dy * dy > 260 * 260) {
      car.x = data.targetX;
      car.y = data.targetY;
    }
  }

  function pruneInactiveCars(now, seenCars) {
    var keys = Object.keys(activeCars);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var car = activeCars[key];
      if (!seenCars[key] && now - car.lastUpdated > 20000) {
        if (car.domNode && car.domNode.parentNode) car.domNode.parentNode.removeChild(car.domNode);
        delete activeCars[key];
      }
    }
  }

  function updateCarMarkers(customEntries) {
    updateSectorHighlights();
    if (!trackDef || !bb) return;
    var state = SB.state || {};
    var entries = customEntries || state.entries || [];
    var enduranceData = state.enduranceData;
    var now = nowMs();
    var seenCars = Object.create(null);

    if (state.mode === "endurance" && enduranceData && Array.isArray(enduranceData.cars) && enduranceData.cars.length > 0) {
      var hasPos = false;
      for (var i = 0; i < enduranceData.cars.length; i++) {
        var car = enduranceData.cars[i];
        if (typeof car.pos_x === "number" && typeof car.pos_y === "number" && (car.pos_x !== 0 || car.pos_y !== 0)) {
          hasPos = true;
          var numStr = String(car.car_number || 0);
          seenCars[numStr] = true;
          upsertCarTarget(numStr, {
            targetX: car.pos_x,
            targetY: car.pos_y,
            carNumber: car.car_number,
            carClass: car.car_class,
            color: car.color || resolveCarClassColor(car.car_class),
            inPit: Boolean(car.in_pit),
            now: now,
          });
        }
      }
      if (hasPos) {
        pruneInactiveCars(now, seenCars);
        startAnimLoop();
        return;
      }
    }

    for (var j = 0; j < entries.length; j++) {
      var entry = entries[j];
      var pos = entry.position;
      if (!pos || (pos.x === 0 && pos.y === 0)) continue;

      var nameLower = (entry.name || "").toLowerCase().trim();
      var nameSpaced = nameLower.replace(/_/g, " ");
      var endMatch = null;
      if (enduranceData && Array.isArray(enduranceData.cars)) {
        endMatch = enduranceData.cars.find(function (c) {
          return c.car_number === entry.car_number ||
            (c.active_driver && (c.active_driver.toLowerCase().trim() === nameLower || c.active_driver.toLowerCase().trim() === nameSpaced));
        });
      }
      if (endMatch && endMatch.active_driver) {
        var activeNorm = endMatch.active_driver.toLowerCase().trim();
        if (nameLower !== activeNorm && nameSpaced !== activeNorm) continue;
      }

      var carNum = endMatch ? endMatch.car_number : (entry.car_number || entry.id || 0);
      var keyStr = String(carNum);
      seenCars[keyStr] = true;
      var carClass = endMatch ? endMatch.car_class : (entry.class || "SPRINT");
      upsertCarTarget(keyStr, {
        targetX: pos.x,
        targetY: pos.y,
        carNumber: carNum,
        carClass: carClass,
        color: (endMatch && endMatch.color) || entry.color || resolveCarClassColor(carClass),
        inPit: endMatch ? Boolean(endMatch.in_pit) : Boolean(entry.is_in_pit || entry.in_pit),
        now: now,
      });
    }

    pruneInactiveCars(now, seenCars);
    if (Object.keys(activeCars).length > 0) startAnimLoop();
  }

  function renderCarMarkerNode(parentGroup, car, pos) {
    if (!car.domNode) {
      var ns = "http://www.w3.org/2000/svg";
      var g = document.createElementNS(ns, "g");
      g.setAttribute("id", "car-marker-" + car.numStr);
      g.setAttribute("class", "track-car-marker");

      var core = document.createElementNS(ns, "circle");
      core.setAttribute("cx", "0");
      core.setAttribute("cy", "0");
      core.setAttribute("r", "5.5");
      core.setAttribute("fill", car.color);
      core.setAttribute("stroke", "rgba(0,0,0,0.75)");
      core.setAttribute("stroke-width", "1");
      g.appendChild(core);

      var text = document.createElementNS(ns, "text");
      text.setAttribute("x", "0");
      text.setAttribute("y", "0");
      text.setAttribute("dy", "0.32em");
      text.setAttribute("class", "car-num-text");
      text.textContent = String(car.carNumber);
      g.appendChild(text);

      var pit = document.createElementNS(ns, "text");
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

  function startAnimLoop() {
    if (animFrameId) return;
    lastFrameTime = nowMs();
    animFrameId = requestAnimationFrame(animLoop);
  }

  function stopAnimLoop() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function animLoop(now) {
    animFrameId = null;
    var dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;
    var factor = 1 - Math.exp(-8.5 * dt);
    var carsGroup = (SB.DOM && SB.DOM.trackCarsGroup) || document.getElementById("track-cars-group");
    var stillMoving = false;

    if (carsGroup && bb) {
      var keys = Object.keys(activeCars);
      for (var i = 0; i < keys.length; i++) {
        var car = activeCars[keys[i]];
        if (!car.active) continue;
        var dx = car.targetX - car.x;
        var dy = car.targetY - car.y;
        if (dx * dx + dy * dy > 0.0025) {
          car.x += dx * factor;
          car.y += dy * factor;
          stillMoving = true;
        } else {
          car.x = car.targetX;
          car.y = car.targetY;
        }
        renderCarMarkerNode(carsGroup, car, worldToSvg(car.x, car.y));
        car.dirty = false;
      }
    }

    if (stillMoving) {
      animFrameId = requestAnimationFrame(animLoop);
    }
  }

  function startPolling() {
    if (pollTimer) return;
    pollTimer = setInterval(fetchTrackDef, 12000);
  }

  function cleanup() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    stopAnimLoop();
  }

  SB.trackMap = {
    fetchTrackDef: fetchTrackDef,
    loadTrackData: loadTrackData,
    renderTrackPath: renderTrackPath,
    updateSectorHighlights: updateSectorHighlights,
    updateCarMarkers: updateCarMarkers,
    detectCorners: detectCorners,
    resampleCenterline: resampleCenterline,
    worldToSvg: worldToSvg,
    computeTrackFingerprint: computeTrackFingerprint,
    startPolling: startPolling,
    cleanup: cleanup,
    getActiveCars: function () { return activeCars; },
  };
})(window);
