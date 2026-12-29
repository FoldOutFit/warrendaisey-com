/* Travel-map recap: the camera rides each chained route sequentially,
   arcs draw with a mode-styled glow and back-and-forth curve separation,
   city labels pop in, and the distance counter ticks up. */
(function (global) {
  var MODE_ICONS = {
    plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
    car:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14v-5l-2-5H7l-2 5v5z"/><path d="M3 17h18"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/><path d="M6.5 12h11"/></svg>',
    train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14"/><path d="M9 17l-2 4M15 17l2 4"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/></svg>',
    boat:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0"/><path d="M4 15l2-6h12l2 6"/><path d="M9 9V5h6v4"/></svg>'
  };

  function ease(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function toVec(p) {
    var lat = p.lat * Math.PI / 180;
    var lon = p.lon * Math.PI / 180;
    var cl = Math.cos(lat);
    return [cl * Math.cos(lon), cl * Math.sin(lon), Math.sin(lat)];
  }

  /* Spherical great-circle interpolation with optional lateral curve offset
     (offsetRad) perpendicular to the great circle via v1 x v2.
     Reversing (a, b) -> (b, a) flips v1 x v2 automatically, so outbound and
     return legs bow cleanly to opposite sides of the great circle. */
  function gc(a, b, t, offsetRad) {
    var v1 = toVec(a);
    var v2 = toVec(b);
    var dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]));
    var d = Math.acos(dot);
    if (d < 1e-6) return { lat: a.lat, lon: a.lon };
    var sinD = Math.sin(d);
    var A = Math.sin((1 - t) * d) / sinD;
    var B = Math.sin(t * d) / sinD;
    var x = A * v1[0] + B * v2[0];
    var y = A * v1[1] + B * v2[1];
    var z = A * v1[2] + B * v2[2];
    if (offsetRad && Math.abs(offsetRad) > 1e-6) {
      var nx = v1[1] * v2[2] - v1[2] * v2[1];
      var ny = v1[2] * v2[0] - v1[0] * v2[2];
      var nz = v1[0] * v2[1] - v1[1] * v2[0];
      var nLen = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (nLen > 1e-6) {
        var s = offsetRad * Math.sin(Math.PI * t) / nLen;
        x += nx * s;
        y += ny * s;
        z += nz * s;
      }
    }
    var r = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= r;
    y /= r;
    z /= r;
    return {
      lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * 180 / Math.PI,
      lon: Math.atan2(y, x) * 180 / Math.PI
    };
  }

  function arcLine(a, b, steps, offsetRad) {
    var coords = [];
    var count = steps || 72;
    for (var i = 0; i <= count; i++) {
      var p = gc(a, b, i / count, offsetRad || 0);
      coords.push([p.lon, p.lat]);
    }
    var parts = [];
    var cur = [coords[0]];
    for (var j = 1; j < coords.length; j++) {
      if (Math.abs(coords[j][0] - cur[cur.length - 1][0]) > 180) {
        if (cur.length > 1) parts.push(cur);
        cur = [coords[j]];
      } else cur.push(coords[j]);
    }
    if (cur.length > 1) parts.push(cur);
    return parts;
  }

  function ptKey(p) {
    return Math.round(p.lat * 20) + "," + Math.round(p.lon * 20);
  }

  /* Assigns lateral curve offsets (in radians) so back-and-forth and repeated
     legs bow cleanly apart instead of overlapping on the exact same line. */
  function computeOffsets(legs) {
    var undirTotal = {};
    var dirTotal = {};
    var dirSeen = {};
    legs.forEach(function (leg) {
      var ak = ptKey(leg.from);
      var bk = ptKey(leg.to);
      var uk = ak < bk ? (ak + "|" + bk) : (bk + "|" + ak);
      var dk = ak + "->" + bk;
      undirTotal[uk] = (undirTotal[uk] || 0) + 1;
      dirTotal[dk] = (dirTotal[dk] || 0) + 1;
    });
    return legs.map(function (leg) {
      var ak = ptKey(leg.from);
      var bk = ptKey(leg.to);
      var uk = ak < bk ? (ak + "|" + bk) : (bk + "|" + ak);
      var dk = ak + "->" + bk;
      var rk = bk + "->" + ak;
      if ((undirTotal[uk] || 0) <= 1) return 0;
      var km = leg.km != null ? leg.km : (global.TravelGeo ? global.TravelGeo.haversine(leg.from, leg.to) : 1000);
      var d = km / 6371;
      var base = Math.min(0.095, Math.max(0.015, d * 0.095));
      var idx = dirSeen[dk] || 0;
      dirSeen[dk] = idx + 1;
      if ((dirTotal[rk] || 0) > 0) {
        return Math.min(0.22, base * (1 + idx * 0.7));
      }
      var sign = (idx % 2 === 0) ? 1 : -1;
      var tier = Math.floor(idx / 2) + 1;
      return sign * Math.min(0.22, base * tier * 0.85);
    });
  }

  function kmText(n) {
    var mi = Math.max(0, Math.round(n * 0.621371));
    return "+" + mi.toLocaleString("en-US") + " mi";
  }

  function labelFor(place) {
    var flag = global.TravelGeo.flag(place.country);
    return (flag ? flag + " " : "") + (place.name || "Somewhere");
  }

  function create(map) {
    var playing = false;
    var raf = 0;
    var acc = 0;
    var last = 0;
    var plan = null;
    var view = { label: "", km: "+0 mi", phase: "idle" };
    var listeners = [];
    var markerEl = document.createElement("div");
    markerEl.className = "pulse-mark";
    markerEl.innerHTML = '<span class="pulse-dot"></span>';
    var activeMarkerMode = "";
    var marker = new maplibregl.Marker({ element: markerEl, anchor: "center" });
    var recording = null;
    var drawnKey = null;
    var reduced = global.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    function setMarkerMode(mode) {
      var key = mode && MODE_ICONS[mode] ? mode : "";
      if (key === activeMarkerMode) return;
      activeMarkerMode = key;
      if (key) {
        markerEl.className = "pulse-mark has-icon mode-" + key;
        markerEl.innerHTML = '<span class="pulse-ico">' + MODE_ICONS[key] + '</span>';
      } else {
        markerEl.className = "pulse-mark";
        markerEl.innerHTML = '<span class="pulse-dot"></span>';
      }
    }

    function emit() {
      listeners.forEach(function (fn) { fn(view); });
    }

    function setArcs(items) {
      var source = map.getSource("arcs");
      if (!source) return;
      source.setData({
        type: "FeatureCollection",
        features: items.map(function (item) {
          return {
            type: "Feature",
            properties: { mode: item.mode || "plane" },
            geometry: { type: "LineString", coordinates: item.coords }
          };
        })
      });
    }

    function camera(center, zoom, pitch) {
      map.jumpTo({ center: center, zoom: zoom, pitch: pitch || 0, bearing: 0 });
    }

    function placeMarker(lat, lon, mode) {
      if (lat == null) { marker.remove(); return; }
      setMarkerMode(mode || "");
      marker.setLngLat([lon, lat]).addTo(map);
    }

    function renderAt(ms) {
      if (!plan) return;
      var total = plan.total;
      var t = Math.max(0, Math.min(ms, total));
      var cursor = 0;
      var seg = plan.segments[plan.segments.length - 1];
      for (var i = 0; i < plan.segments.length; i++) {
        if (t <= cursor + plan.segments[i].dur || i === plan.segments.length - 1) {
          seg = plan.segments[i];
          break;
        }
        cursor += plan.segments[i].dur;
      }
      var local = seg.dur ? Math.max(0, Math.min(1, (t - cursor) / seg.dur)) : 1;
      /* Arcs are computed once per leg, and the map source is only
         updated when the drawn length actually changes. */
      var lines = [];
      var shape = [];
      plan.legs.forEach(function (leg, index) {
        var reveal = 1;
        if (seg.type === "intro") reveal = 0;
        else if (seg.type === "leg" && index > seg.index) reveal = 0;
        else if (seg.type === "leg" && index === seg.index) reveal = ease(local);
        if (reveal <= 0) return;
        var count = Math.max(2, Math.round(reveal * 72));
        shape.push(count);
        if (!leg.arc) leg.arc = arcLine(leg.from, leg.to, 72, leg.offsetRad || 0);
        leg.arc.forEach(function (part) {
          var cut = Math.max(2, Math.round(part.length * (count / 73)));
          lines.push({ coords: part.slice(0, cut), mode: leg.mode || "plane" });
        });
      });
      var shapeKey = shape.join(",");
      if (shapeKey !== drawnKey) {
        drawnKey = shapeKey;
        setArcs(lines);
      }

      if (seg.type === "intro") {
        var z = 3.15 + ease(local) * 0.25;
        camera([plan.home.lon, plan.home.lat], z, 18 + local * 8);
        placeMarker(plan.home.lat, plan.home.lon, "");
        view.label = labelFor(plan.home);
        view.km = "+0 mi";
      } else if (seg.type === "leg") {
        var leg = plan.legs[seg.index];
        var along = ease(local);
        var off = leg.offsetRad || 0;
        var cam = gc(leg.from, leg.to, Math.min(1, along * 0.92), off);
        var head = gc(leg.from, leg.to, along, off);
        var base = leg.km > 7000 ? 2.35 : leg.km > 1800 ? 3.15 : 4.05;
        camera([cam.lon, cam.lat], base + Math.sin(along * Math.PI) * 0.55, 22 + Math.sin(along * Math.PI) * 16);
        placeMarker(head.lat, head.lon, leg.mode || "plane");
        view.label = local > 0.62 ? labelFor(leg.to) : labelFor(leg.from);
        view.km = kmText(plan.before[seg.index] + leg.km * along);
      } else {
        var end = plan.endCam;
        var from = plan.outroFrom;
        var u = ease(local);
        var center = [
          from.center[0] + (end.center[0] - from.center[0]) * u,
          from.center[1] + (end.center[1] - from.center[1]) * u
        ];
        camera(center, from.zoom + (end.zoom - from.zoom) * u, from.pitch * (1 - u));
        placeMarker(plan.home.lat, plan.home.lon, "");
        view.label = labelFor(plan.home);
        view.km = kmText(plan.distance);
      }
      view.phase = playing ? "play" : "pause";
      if (t >= total) view.phase = "done";
      emit();
      if (recording) recording.draw();
    }

    function frame(now) {
      if (!playing) return;
      if (!last) last = now;
      acc += Math.min(120, now - last);
      last = now;
      renderAt(acc);
      if (plan && acc >= plan.total) {
        playing = false;
        last = 0;
        view.phase = "done";
        emit();
        if (recording) recording.finish();
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function build(home, routeLegs) {
      drawnKey = null;
      var offsets = computeOffsets(routeLegs);
      var prepared = routeLegs.map(function (leg, i) {
        return Object.assign({}, leg, { offsetRad: offsets[i], arc: null });
      });
      var distance = 0;
      var before = prepared.map(function (leg) {
        var at = distance;
        distance += leg.km;
        return at;
      });
      var segments = [{ type: "intro", dur: reduced ? 1 : 1500 }];
      prepared.forEach(function (leg, index) {
        segments.push({ type: "leg", dur: reduced ? 1 : 2600, index: index });
      });
      segments.push({ type: "outro", dur: reduced ? 1 : 1800 });
      var total = segments.reduce(function (sum, seg) { return sum + seg.dur; }, 0);
      var bounds = new maplibregl.LngLatBounds();
      bounds.extend([home.lon, home.lat]);
      prepared.forEach(function (leg) {
        bounds.extend([leg.from.lon, leg.from.lat]);
        bounds.extend([leg.to.lon, leg.to.lat]);
      });
      var fitted = { center: [home.lon, home.lat], zoom: 1.8 };
      try {
        var cam = map.cameraForBounds(bounds, { padding: 56, maxZoom: 3.4 });
        if (cam && cam.center) {
          var center = typeof cam.center.toArray === "function" ? cam.center.toArray() : [cam.center.lng, cam.center.lat];
          fitted = { center: center, zoom: cam.zoom };
        }
      } catch (err) {}
      plan = {
        home: home,
        legs: prepared,
        before: before,
        distance: distance,
        segments: segments,
        total: total,
        endCam: { center: fitted.center, zoom: fitted.zoom, pitch: 0 },
        outroFrom: { center: [home.lon, home.lat], zoom: 3.4, pitch: 24 }
      };
      acc = 0;
      renderAt(0);
    }

    function play() {
      if (!plan) return;
      if (reduced) {
        acc = plan.total;
        renderAt(acc);
        view.phase = "done";
        emit();
        return;
      }
      if (acc >= plan.total) acc = 0;
      playing = true;
      last = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    }

    function pause() {
      playing = false;
      last = 0;
      cancelAnimationFrame(raf);
      view.phase = acc > 0 ? "pause" : "idle";
      emit();
    }

    function replay() {
      acc = 0;
      pause();
      play();
    }

    function drawFrame(ctx, width, height) {
      ctx.fillStyle = "#05070c";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(map.getCanvas(), 0, 0, width, height);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,0.65)";
      ctx.shadowBlur = 18;
      ctx.font = "800 " + Math.round(width * 0.075) + "px sans-serif";
      ctx.fillText(view.label || "", width / 2, height * 0.16);
      ctx.font = "700 " + Math.round(width * 0.09) + "px sans-serif";
      ctx.fillText(view.km || "", width / 2, height * 0.9);
      ctx.shadowBlur = 0;
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.fillText("© Esri, Maxar, Earthstar Geographics", width / 2, height - 28);
    }

    function exportVideo() {
      if (!plan || !plan.legs.length) return Promise.reject(new Error("Add a trip before saving a recap."));
      if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
        return Promise.reject(new Error("This browser can’t save a video. Use full screen and screen recording."));
      }
      var types = ["video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
      var mime = "";
      for (var i = 0; i < types.length; i++) {
        if (MediaRecorder.isTypeSupported(types[i])) { mime = types[i]; break; }
      }
      if (!mime) return Promise.reject(new Error("This browser can’t save a video. Use full screen and screen recording."));
      pause();
      acc = 0;
      renderAt(0);
      var canvas = document.createElement("canvas");
      var source = map.getCanvas();
      canvas.width = source.width || 720;
      canvas.height = source.height || 1280;
      var ctx = canvas.getContext("2d");
      try { drawFrame(ctx, canvas.width, canvas.height); }
      catch (err) {
        return Promise.reject(new Error("The map can’t be copied into a video here. Use full screen and screen recording."));
      }
      var stream = canvas.captureStream(30);
      var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5000000 });
      var chunks = [];
      return new Promise(function (resolve, reject) {
        rec.ondataavailable = function (event) { if (event.data && event.data.size) chunks.push(event.data); };
        rec.onerror = function () { recording = null; reject(new Error("Recording stopped.")); };
        rec.onstop = function () {
          recording = null;
          var blob = new Blob(chunks, { type: mime.split(";")[0] });
          var ext = mime.indexOf("mp4") >= 0 ? "mp4" : "webm";
          var link = document.createElement("a");
          var recapUrl = URL.createObjectURL(blob);
          link.href = recapUrl;
          link.download = "flight-recap." + ext;
          link.click();
          setTimeout(function () { URL.revokeObjectURL(recapUrl); }, 4000);
          resolve();
        };
        recording = {
          draw: function () {
            try { drawFrame(ctx, canvas.width, canvas.height); }
            catch (err) {
              recording = null;
              try { rec.stop(); } catch (e) {}
              reject(new Error("The map can’t be copied into a video here. Use full screen and screen recording."));
            }
          },
          finish: function () {
            if (rec.state !== "inactive") rec.stop();
          }
        };
        rec.start(100);
        play();
      });
    }

    function destroy() {
      pause();
      recording = null;
      marker.remove();
      setArcs([]);
      drawnKey = null;
    }

    return {
      build: build,
      play: play,
      pause: pause,
      replay: replay,
      exportVideo: exportVideo,
      destroy: destroy,
      onChange: function (fn) { listeners.push(fn); },
      snapshot: function () { return view; }
    };
  }

  global.TravelRecap = { create: create, arcLine: arcLine, gc: gc, computeOffsets: computeOffsets };
})(window);
