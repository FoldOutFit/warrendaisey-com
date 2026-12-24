/* Flight-map recap: the camera rides each route, arcs draw with a glow,
   city labels pop in, and the distance counter ticks up. */
(function (global) {
  function ease(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function gc(a, b, t) {
    var lat1 = a.lat * Math.PI / 180;
    var lon1 = a.lon * Math.PI / 180;
    var lat2 = b.lat * Math.PI / 180;
    var lon2 = b.lon * Math.PI / 180;
    var d = 2 * Math.asin(Math.sqrt(
      Math.pow(Math.sin((lat2 - lat1) / 2), 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.pow(Math.sin((lon2 - lon1) / 2), 2)
    ));
    if (d < 1e-6) return { lat: a.lat, lon: a.lon };
    var A = Math.sin((1 - t) * d) / Math.sin(d);
    var B = Math.sin(t * d) / Math.sin(d);
    var x = A * Math.cos(lat1) * Math.cos(lon1) + B * Math.cos(lat2) * Math.cos(lon2);
    var y = A * Math.cos(lat1) * Math.sin(lon1) + B * Math.cos(lat2) * Math.sin(lon2);
    var z = A * Math.sin(lat1) + B * Math.sin(lat2);
    return {
      lat: Math.atan2(z, Math.sqrt(x * x + y * y)) * 180 / Math.PI,
      lon: Math.atan2(y, x) * 180 / Math.PI
    };
  }

  function arcLine(a, b, steps) {
    var coords = [];
    var count = steps || 72;
    for (var i = 0; i <= count; i++) {
      var p = gc(a, b, i / count);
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

  function kmText(n) {
    return "+" + Math.max(0, Math.round(n)) + " km";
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
    var view = { label: "", km: "+0 km", phase: "idle" };
    var listeners = [];
    var markerEl = document.createElement("div");
    markerEl.className = "pulse-mark";
    markerEl.innerHTML = '<span class="pulse-dot"></span>';
    var marker = new maplibregl.Marker({ element: markerEl, anchor: "center" });
    var recording = null;
    var drawnKey = null;
    var reduced = global.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

    function emit() {
      listeners.forEach(function (fn) { fn(view); });
    }

    function setArcs(parts) {
      var source = map.getSource("arcs");
      if (!source) return;
      source.setData({
        type: "FeatureCollection",
        features: parts.map(function (line) {
          return { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } };
        })
      });
    }

    function camera(center, zoom, pitch) {
      map.jumpTo({ center: center, zoom: zoom, pitch: pitch || 0, bearing: 0 });
    }

    function placeMarker(lat, lon) {
      if (lat == null) { marker.remove(); return; }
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
        if (!leg.arc) leg.arc = arcLine(leg.from, leg.to, 72);
        leg.arc.forEach(function (part) {
          var cut = Math.max(2, Math.round(part.length * (count / 73)));
          lines.push(part.slice(0, cut));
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
        placeMarker(plan.home.lat, plan.home.lon);
        view.label = labelFor(plan.home);
        view.km = "+0 km";
      } else if (seg.type === "leg") {
        var leg = plan.legs[seg.index];
        var along = ease(local);
        var cam = gc(leg.from, leg.to, Math.min(1, along * 0.92));
        var head = gc(leg.from, leg.to, along);
        var base = leg.km > 7000 ? 2.35 : leg.km > 1800 ? 3.15 : 4.05;
        camera([cam.lon, cam.lat], base + Math.sin(along * Math.PI) * 0.55, 22 + Math.sin(along * Math.PI) * 16);
        placeMarker(head.lat, head.lon);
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
        placeMarker(plan.home.lat, plan.home.lon);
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
      var distance = 0;
      var before = routeLegs.map(function (leg) {
        var at = distance;
        distance += leg.km;
        return at;
      });
      var segments = [{ type: "intro", dur: reduced ? 1 : 1500 }];
      routeLegs.forEach(function (leg, index) {
        segments.push({ type: "leg", dur: reduced ? 1 : 3200, index: index });
      });
      segments.push({ type: "outro", dur: reduced ? 1 : 1800 });
      var total = segments.reduce(function (sum, seg) { return sum + seg.dur; }, 0);
      var bounds = new maplibregl.LngLatBounds();
      bounds.extend([home.lon, home.lat]);
      routeLegs.forEach(function (leg) {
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
        legs: routeLegs,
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

  global.TravelRecap = { create: create, arcLine: arcLine, gc: gc };
})(window);
