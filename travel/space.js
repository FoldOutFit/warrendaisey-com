/* Zooming out past the globe continues into space. Planets are drawn here,
   not downloaded. Sizes and orbits are compressed so the system stays readable. */
(function (global) {
  var PLANETS = [
    { name: "Mercury", real: 0.38, orbit: 5.2, speed: 0.32, fact: "Smallest planet. A year there is 88 Earth days.", bands: ["#8d8680", "#c4b8a8", "#6e675f"] },
    { name: "Venus", real: 0.95, orbit: 7.4, speed: 0.22, fact: "Hottest surface in the solar system, under a thick cloudy sky.", bands: ["#e6d2a2", "#c9a86a", "#f3e6c4"] },
    { name: "Earth", real: 1, orbit: 9.6, speed: 0.16, fact: "The only world known to have life, oceans, and a breathable sky.", earth: true },
    { name: "Mars", real: 0.53, orbit: 12.2, speed: 0.12, fact: "Olympus Mons, its volcano, is the tallest mountain on any planet.", bands: ["#c4553a", "#a33b28", "#e7b089"] },
    { name: "Jupiter", real: 11.2, orbit: 18.5, speed: 0.055, fact: "The Great Red Spot is a storm wider than Earth.", bands: ["#e6d2b0", "#c48a5a", "#f4efe4", "#a85a42"] },
    { name: "Saturn", real: 9.4, orbit: 23.2, speed: 0.04, fact: "Its rings are ice and rock, only a few dozen meters thick.", rings: true, bands: ["#ead7a1", "#d7c08a", "#f6edd4"] },
    { name: "Uranus", real: 4, orbit: 27.4, speed: 0.028, fact: "It spins on its side, so its seasons last a generation.", bands: ["#b7ecec", "#7ec8c8", "#e7ffff"] },
    { name: "Neptune", real: 3.9, orbit: 31.2, speed: 0.02, fact: "The windiest planet. Storms there outrun a jet.", bands: ["#3d5fad", "#27448a", "#8eb4e8"] }
  ];

  function canvasTexture(THREE, w, h, draw) {
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    var texture = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function bandTexture(THREE, colors, mottled) {
    return canvasTexture(THREE, 256, 128, function (g, w, h) {
      var i;
      for (i = 0; i < colors.length; i++) {
        g.fillStyle = colors[i];
        g.fillRect(0, Math.floor(i * h / colors.length), w, Math.ceil(h / colors.length) + 1);
      }
      if (!mottled) return;
      g.globalAlpha = 0.35;
      for (i = 0; i < 40; i++) {
        g.fillStyle = i % 2 ? "#fff" : "#000";
        g.fillRect((i * 47) % w, (i * 13) % h, 30 + (i % 5) * 8, 3);
      }
      g.globalAlpha = 1;
    });
  }

  function earthTexture(THREE) {
    return canvasTexture(THREE, 256, 128, function (g, w, h) {
      var sea = g.createLinearGradient(0, 0, 0, h);
      sea.addColorStop(0, "#d8e8f4");
      sea.addColorStop(0.15, "#1a4f86");
      sea.addColorStop(0.5, "#1d6aa8");
      sea.addColorStop(0.85, "#1a4f86");
      sea.addColorStop(1, "#eef4f8");
      g.fillStyle = sea;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#2f8f4e";
      [[30, 38, 28, 18], [78, 42, 34, 22], [150, 36, 42, 20], [200, 48, 22, 16], [60, 70, 26, 14], [170, 78, 30, 12], [110, 88, 18, 8]].forEach(function (blob) {
        g.beginPath();
        g.ellipse(blob[0], blob[1], blob[2], blob[3], 0.2, 0, Math.PI * 2);
        g.fill();
      });
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.beginPath();
      g.ellipse(90, 30, 22, 6, 0.4, 0, Math.PI * 2);
      g.fill();
    });
  }

  function moonTexture(THREE) {
    return canvasTexture(THREE, 128, 64, function (g, w, h) {
      g.fillStyle = "#c9c3b8";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#9a948a";
      var i;
      for (i = 0; i < 28; i++) {
        g.beginPath();
        g.arc((i * 41) % w, (i * 17) % h, 1.5 + (i % 5), 0, Math.PI * 2);
        g.fill();
      }
    });
  }

  function coronaTexture(THREE) {
    return canvasTexture(THREE, 128, 128, function (g) {
      var glow = g.createRadialGradient(64, 64, 6, 64, 64, 64);
      glow.addColorStop(0, "#fff8e4");
      glow.addColorStop(0.25, "#ffd36a");
      glow.addColorStop(0.55, "rgba(255,120,20,0.55)");
      glow.addColorStop(1, "rgba(255,80,0,0)");
      g.fillStyle = glow;
      g.fillRect(0, 0, 128, 128);
    });
  }

  function ringTexture(THREE) {
    return canvasTexture(THREE, 256, 16, function (g, w, h) {
      var bands = ["rgba(0,0,0,0)", "#d9c7a2", "rgba(0,0,0,0)", "#f4ead4", "#b89b72", "rgba(0,0,0,0)", "#efe2c8"];
      var i;
      for (i = 0; i < bands.length; i++) {
        g.fillStyle = bands[i];
        g.fillRect(Math.floor(i * w / bands.length), 0, Math.ceil(w / bands.length) + 1, h);
      }
    });
  }

  function spriteText(THREE, text, width) {
    var canvas = document.createElement("canvas");
    canvas.width = width || 256;
    canvas.height = 64;
    var g = canvas.getContext("2d");
    g.font = "600 28px sans-serif";
    g.fillStyle = "rgba(255,255,255,0.94)";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, canvas.width / 2, 32);
    var material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
    var sprite = new THREE.Sprite(material);
    sprite.scale.set(text.length > 10 ? 6 : 3.4, 0.9, 1);
    return sprite;
  }

  function faintLabel(THREE, text) {
    var canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 80;
    var g = canvas.getContext("2d");
    g.font = "500 28px sans-serif";
    g.fillStyle = "rgba(232, 226, 214, 0.8)";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, canvas.width / 2, 40);
    var material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, opacity: 0 });
    var sprite = new THREE.Sprite(material);
    sprite.scale.set(72, 7.2, 1);
    return sprite;
  }

  function attach(map) {
    var host = map.getContainer();
    var wrap = document.createElement("div");
    wrap.id = "space";
    wrap.hidden = true;
    wrap.innerHTML = '<p class="space-label" id="space-label"></p><p class="space-here" id="space-here" hidden>You are here</p><p class="space-fact" id="space-fact" hidden></p><p class="space-credit">Planets drawn in the browser</p>';
    host.appendChild(wrap);
    var canvas = document.createElement("canvas");
    wrap.insertBefore(canvas, wrap.firstChild);
    var state = { t: 0, active: false, running: false, built: false, planets: [], pick: [] };
    var pinch = 0;
    var look = null;

    var bootJob = null;
    function boot() {
      if (state.built) return Promise.resolve();
      if (bootJob) return bootJob;
      if (global.THREE) {
        bootJob = Promise.resolve(build(global.THREE));
        return bootJob;
      }
      bootJob = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = "/gallery/vendor/three.min.js";
        script.onload = function () { resolve(build(global.THREE)); };
        script.onerror = function () { bootJob = null; reject(new Error("The space view couldn’t load.")); };
        document.head.appendChild(script);
      });
      return bootJob;
    }

    function build(THREE) {
      var small = Math.min(host.clientWidth, host.clientHeight) < 800;
      var seg = small ? 20 : 28;
      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
      } catch (err) {
        throw new Error("The space view isn’t available in this browser.");
      }
      if (!renderer.getContext()) throw new Error("The space view isn’t available in this browser.");
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, small ? 1 : 1.25));
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      var scene = new THREE.Scene();
      scene.background = new THREE.Color("#02030a");
      var camera = new THREE.PerspectiveCamera(48, host.clientWidth / Math.max(1, host.clientHeight), 0.08, 900);
      look = new THREE.Vector3();

      var starCount = small ? 900 : 2200;
      var starPos = new Float32Array(starCount * 3);
      var starCol = new Float32Array(starCount * 3);
      var s;
      for (s = 0; s < starCount; s++) {
        var radius = 40 + Math.random() * 280;
        var phi = Math.acos(2 * Math.random() - 1);
        var theta = Math.random() * Math.PI * 2;
        starPos[s * 3] = radius * Math.sin(phi) * Math.cos(theta);
        starPos[s * 3 + 1] = radius * Math.cos(phi) * 0.55;
        starPos[s * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
        var tint = 0.75 + Math.random() * 0.25;
        starCol[s * 3] = tint;
        starCol[s * 3 + 1] = tint * (0.9 + Math.random() * 0.1);
        starCol[s * 3 + 2] = tint;
      }
      var starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
      starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
      scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, sizeAttenuation: true })));

      var solar = new THREE.Group();
      var sun = new THREE.Mesh(new THREE.SphereGeometry(1.15, seg, seg), new THREE.MeshBasicMaterial({ color: "#fff4d2" }));
      sun.userData = { name: "Sun", fact: "A star. About 109 Earths would fit across its face." };
      solar.add(sun);
      var corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: coronaTexture(THREE), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      corona.scale.set(7.5, 7.5, 1);
      solar.add(corona);
      var sunLabel = spriteText(THREE, "Sun");
      sunLabel.position.set(0, 2.4, 0);
      solar.add(sunLabel);
      var pick = [sun];

      var planets = PLANETS.map(function (planet) {
        var size = 0.18 + Math.pow(planet.real, 0.42) * 0.42;
        var mapTex = planet.earth ? earthTexture(THREE) : bandTexture(THREE, planet.bands, planet.name === "Jupiter");
        var mesh = new THREE.Mesh(new THREE.SphereGeometry(size, seg, Math.max(12, seg - 6)), new THREE.MeshBasicMaterial({ map: mapTex }));
        mesh.userData = { name: planet.name, fact: planet.fact };
        var label = spriteText(THREE, planet.name);
        var orbit = new THREE.Mesh(
          new THREE.RingGeometry(planet.orbit - 0.015, planet.orbit + 0.015, small ? 48 : 80),
          new THREE.MeshBasicMaterial({ color: "#31445f", side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
        );
        orbit.rotation.x = Math.PI / 2;
        solar.add(orbit);
        solar.add(mesh);
        solar.add(label);
        pick.push(mesh);
        var extra = null;
        if (planet.earth) {
          extra = new THREE.Mesh(
            new THREE.SphereGeometry(size * 1.14, seg, 16),
            new THREE.MeshBasicMaterial({ color: "#8fd4ff", transparent: true, opacity: 0.22, side: THREE.BackSide, depthWrite: false })
          );
          solar.add(extra);
          var moon = new THREE.Mesh(new THREE.SphereGeometry(size * 0.27, 14, 10), new THREE.MeshBasicMaterial({ map: moonTexture(THREE) }));
          moon.userData = { name: "Moon", fact: "About a quarter of Earth’s width, and the reason we have tides." };
          solar.add(moon);
          pick.push(moon);
          planet.moon = moon;
          planet.atmo = extra;
        }
        if (planet.rings) {
          var ring = new THREE.Mesh(
            new THREE.RingGeometry(size * 1.35, size * 2.25, 48),
            new THREE.MeshBasicMaterial({ map: ringTexture(THREE), transparent: true, side: THREE.DoubleSide, depthWrite: false })
          );
          ring.rotation.x = Math.PI / 2.4;
          solar.add(ring);
          planet.ring = ring;
        }
        return { mesh: mesh, label: label, planet: planet, size: size };
      });

      var beltCount = small ? 220 : 480;
      var beltPos = new Float32Array(beltCount * 3);
      var b;
      for (b = 0; b < beltCount; b++) {
        var br = 14.2 + Math.random() * 2.4;
        var ba = Math.random() * Math.PI * 2;
        beltPos[b * 3] = Math.cos(ba) * br;
        beltPos[b * 3 + 1] = (Math.random() - 0.5) * 0.35;
        beltPos[b * 3 + 2] = Math.sin(ba) * br;
      }
      var beltGeo = new THREE.BufferGeometry();
      beltGeo.setAttribute("position", new THREE.BufferAttribute(beltPos, 3));
      var belt = new THREE.Points(beltGeo, new THREE.PointsMaterial({ color: "#c8b49a", size: 0.08, sizeAttenuation: true }));
      solar.add(belt);
      scene.add(solar);

      var galaxy = new THREE.Group();
      var diskR = 62;
      var sunR = (26000 / 50000) * diskR;
      var sunY = ((20 * 3.261563777) / 50000) * diskR;
      var sunA = -Math.PI / 2;
      var here = { x: Math.cos(sunA) * sunR, y: sunY, z: Math.sin(sunA) * sunR };
      var galaxyCount = small ? 5200 : 11000;
      var galaxyPos = new Float32Array(galaxyCount * 3);
      var galaxyCol = new Float32Array(galaxyCount * 3);
      var arms = [
        { name: "Scutum–Centaurus", at: sunR * 0.92, angle: sunA + Math.PI, pitch: 0.62, r0: 12, r1: diskR, scatter: 0.22, weight: 0.24, rgb: [0.98, 0.84, 0.6] },
        { name: "Perseus", at: sunR + 11, angle: sunA, pitch: 0.58, r0: 16, r1: diskR, scatter: 0.2, weight: 0.22, rgb: [0.7, 0.82, 1] },
        { name: "Sagittarius–Carina", at: sunR - 9, angle: sunA, pitch: 0.55, r0: 12, r1: diskR * 0.9, scatter: 0.2, weight: 0.16, rgb: [0.78, 0.68, 0.96] },
        { name: "Orion–Cygnus", at: sunR + 3.4, angle: sunA, pitch: 0.2, r0: sunR, r1: sunR + 11, scatter: 0.11, weight: 0.1, rgb: [1, 0.94, 0.72] }
      ];
      var gi = 0;
      function putStar(x, y, z, r, g, b) {
        if (gi >= galaxyCount) return;
        galaxyPos[gi * 3] = x;
        galaxyPos[gi * 3 + 1] = y;
        galaxyPos[gi * 3 + 2] = z;
        galaxyCol[gi * 3] = r;
        galaxyCol[gi * 3 + 1] = g;
        galaxyCol[gi * 3 + 2] = b;
        gi += 1;
      }
      var bulgeN = Math.floor(galaxyCount * 0.16);
      var barN = Math.floor(galaxyCount * 0.08);
      var g;
      for (g = 0; g < bulgeN; g++) {
        var br = Math.pow(Math.random(), 0.45) * 9;
        var ba = Math.random() * Math.PI * 2;
        putStar(Math.cos(ba) * br, (Math.random() - 0.5) * 2.2, Math.sin(ba) * br, 1, 0.9, 0.72);
      }
      for (g = 0; g < barN; g++) {
        var bx = (Math.random() - 0.5) * 28;
        putStar(bx, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 4 * (1 - Math.min(1, Math.abs(bx) / 16)), 1, 0.86, 0.62);
      }
      var armBudget = galaxyCount - bulgeN - barN;
      var weightSum = arms.reduce(function (sum, arm) { return sum + arm.weight; }, 0);
      arms.forEach(function (arm) {
        var count = Math.floor(armBudget * arm.weight / weightSum);
        var phase = arm.angle - Math.log(Math.max(arm.at, arm.r0) / arm.r0) * arm.pitch;
        var n;
        for (n = 0; n < count; n++) {
          var u = Math.pow(Math.random(), 0.72);
          var rad = arm.r0 + u * (arm.r1 - arm.r0);
          var ang = phase + Math.log(Math.max(rad, arm.r0) / arm.r0) * arm.pitch + (Math.random() - 0.5) * arm.scatter;
          var thick = (Math.random() - 0.5) * (0.85 + u);
          putStar(
            Math.cos(ang) * rad + Math.cos(ang + Math.PI / 2) * thick,
            (Math.random() - 0.5) * 0.5,
            Math.sin(ang) * rad + Math.sin(ang + Math.PI / 2) * thick,
            arm.rgb[0], arm.rgb[1], arm.rgb[2]
          );
        }
      });
      while (gi < galaxyCount) {
        var hazeR = Math.sqrt(Math.random()) * diskR;
        var hazeA = Math.random() * Math.PI * 2;
        putStar(Math.cos(hazeA) * hazeR, (Math.random() - 0.5) * 0.7, Math.sin(hazeA) * hazeR, 0.62, 0.68, 0.9);
      }
      var galaxyGeo = new THREE.BufferGeometry();
      galaxyGeo.setAttribute("position", new THREE.BufferAttribute(galaxyPos, 3));
      galaxyGeo.setAttribute("color", new THREE.BufferAttribute(galaxyCol, 3));
      galaxy.add(new THREE.Points(galaxyGeo, new THREE.PointsMaterial({ size: small ? 0.72 : 1.05, vertexColors: true, sizeAttenuation: true })));
      var faint = [];
      arms.forEach(function (arm) {
        var rad = arm.at;
        var ang = arm.angle;
        if (arm.name === "Orion–Cygnus") { rad = sunR + 6; ang = sunA + 0.48; }
        if (arm.name === "Scutum–Centaurus") { rad = sunR * 0.78; ang = sunA + Math.PI * 0.72; }
        var sprite = faintLabel(THREE, arm.name);
        sprite.position.set(Math.cos(ang) * rad, 8, Math.sin(ang) * rad);
        galaxy.add(sprite);
        faint.push(sprite);
      });
      var centerLabel = faintLabel(THREE, "Galactic center");
      centerLabel.position.set(0, 11, 0);
      galaxy.add(centerLabel);
      faint.push(centerLabel);
      var hereMark = spriteText(THREE, "You are here", 320);
      hereMark.position.set(here.x, here.y + 4.2, here.z);
      hereMark.scale.set(16, 3.2, 1);
      galaxy.add(hereMark);
      var hereDot = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshBasicMaterial({ color: "#ffd36a" }));
      hereDot.position.set(here.x, here.y, here.z);
      galaxy.add(hereDot);
      scene.add(galaxy);

      state.renderer = renderer;
      state.scene = scene;
      state.camera = camera;
      state.solar = solar;
      state.galaxy = galaxy;
      state.planets = planets;
      state.sunLabel = sunLabel;
      state.belt = belt;
      state.here = here;
      state.hereMark = hereMark;
      state.faintLabels = faint;
      state.earthWorld = new THREE.Vector3();
      state.pick = pick;
      state.ray = new THREE.Raycaster();
      state.built = true;
      resize();
    }

    function resize() {
      if (!state.renderer || !state.camera) return;
      var width = Math.max(1, host.clientWidth);
      var height = Math.max(1, host.clientHeight);
      state.renderer.setSize(width, height, false);
      state.camera.aspect = width / height;
      state.camera.updateProjectionMatrix();
    }

    function show(on) {
      state.active = on;
      wrap.hidden = !on;
      if (!on) {
        var fact = document.getElementById("space-fact");
        if (fact) fact.hidden = true;
      }
      if (on && !state.running) loop();
      if (!on && map) map.resize();
    }

    function label() {
      var node = document.getElementById("space-label");
      var here = document.getElementById("space-here");
      if (!node) return;
      if (state.t < 0.22) node.textContent = "Earth";
      else if (state.t < 0.4) node.textContent = "The Moon";
      else if (state.t < 0.72) node.textContent = "Solar system";
      else node.textContent = "Milky Way";
      if (here) {
        here.hidden = state.t < 0.72;
        here.textContent = "You are here · Orion–Cygnus Arm";
      }
    }

    function lerp(a, b, u) { return a + (b - a) * u; }

    function frame() {
      var t = state.t;
      var time = performance.now() / 1000;
      var solarFade = t < 0.62 ? 1 : t < 0.78 ? 1 - (t - 0.62) / 0.16 : 0;
      var galaxyFade = t < 0.58 ? 0 : t < 0.74 ? (t - 0.58) / 0.16 : 1;
      var tiltMix = t < 0.22 ? 0 : t < 0.7 ? (t - 0.22) / 0.48 : 1;
      state.solar.rotation.x = (Math.PI / 180) * 60 * tiltMix;
      state.solar.visible = solarFade > 0.02;
      state.galaxy.visible = galaxyFade > 0.02;
      if (state.faintLabels) state.faintLabels.forEach(function (sprite) { sprite.material.opacity = galaxyFade * 0.82; });
      if (state.hereMark) state.hereMark.material.opacity = galaxyFade;
      var earthEntry = null;
      state.planets.forEach(function (entry) {
        var angle = time * entry.planet.speed + entry.planet.orbit;
        var x = Math.cos(angle) * entry.planet.orbit;
        var z = Math.sin(angle) * entry.planet.orbit;
        entry.mesh.position.set(x, 0, z);
        entry.mesh.rotation.y = time * 0.15;
        entry.label.position.set(x, entry.size + 0.85, z);
        if (entry.planet.moon) {
          var moonAngle = time * 0.7;
          entry.planet.moon.position.set(x + Math.cos(moonAngle) * (entry.size + 0.85), 0.05, z + Math.sin(moonAngle) * (entry.size + 0.85));
        }
        if (entry.planet.ring) entry.planet.ring.position.set(x, 0, z);
        if (entry.planet.atmo) entry.planet.atmo.position.set(x, 0, z);
        if (entry.planet.earth) earthEntry = entry;
        entry.mesh.getWorldPosition(state.earthWorld);
        var dist = state.camera.position.distanceTo(state.earthWorld);
        entry.label.material.opacity = Math.max(0, Math.min(1, 1 - (dist - 6) / 26));
      });
      state.sunLabel.material.opacity = Math.max(0, Math.min(1, 1 - (state.camera.position.length() - 10) / 30));
      state.belt.rotation.y = time * 0.01;

      var earth = earthEntry ? earthEntry.mesh.getWorldPosition(state.earthWorld) : look;
      var cam;
      if (t < 0.28) {
        var close = lerp(2.4, 7.5, t / 0.28);
        cam = { x: earth.x + close * 0.45, y: close * 0.28, z: earth.z + close };
        look.copy(earth);
      } else if (t < 0.7) {
        var span = (t - 0.28) / 0.42;
        var dist = lerp(14, 48, span);
        var from = { x: earth.x + 6, y: 4, z: earth.z + 10 };
        cam = { x: lerp(from.x, dist * 0.25, span), y: lerp(from.y, dist * 0.62, span), z: lerp(from.z, dist, span) };
        look.set(lerp(earth.x, 0, span), 0, lerp(earth.z, 0, span));
      } else {
        var far = lerp(36, 190, (t - 0.7) / 0.3);
        var mid = { x: 12, y: 30, z: 36 };
        cam = { x: lerp(mid.x, state.here.x + far * 0.12, (t - 0.7) / 0.3), y: lerp(mid.y, far, (t - 0.7) / 0.3), z: lerp(mid.z, state.here.z + far * 0.16, (t - 0.7) / 0.3) };
        look.set(lerp(0, 0, 1), 0, lerp(0, 0, 1));
      }
      state.camera.position.set(cam.x, cam.y, cam.z);
      state.camera.lookAt(look);
      label();
      state.renderer.render(state.scene, state.camera);
    }

    function loop() {
      state.running = true;
      if (!state.active || !state.built) { state.running = false; return; }
      frame();
      requestAnimationFrame(loop);
    }

    function showFact(data) {
      var node = document.getElementById("space-fact");
      if (!node || !data) return;
      node.hidden = false;
      node.textContent = data.name + " — " + data.fact;
    }

    wrap.addEventListener("click", function (event) {
      if (!state.active || !state.ray || !state.camera) return;
      if (event.target && event.target.id === "space-fact") return;
      var rect = canvas.getBoundingClientRect();
      var pointer = {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((event.clientY - rect.top) / rect.height) * 2 + 1
      };
      state.ray.setFromCamera(pointer, state.camera);
      var hits = state.ray.intersectObjects(state.pick, false);
      if (hits[0] && hits[0].object.userData && hits[0].object.userData.name) showFact(hits[0].object.userData);
    });

    function showWrap(on) { show(on); }

    function nudge(delta) {
      state.t = Math.max(0, Math.min(1, state.t + delta));
      if (state.t <= 0) { showWrap(false); return; }
      if (!state.active) {
        boot().then(function () { showWrap(true); }, function (err) {
          var node = document.getElementById("status");
          if (node) { node.hidden = false; node.textContent = err.message; }
        });
      }
    }

    host.addEventListener("wheel", function (event) {
      var zoomedOut = map.getZoom() <= map.getMinZoom() + 0.05;
      var leaving = event.deltaY > 0 && (state.active || zoomedOut);
      var returning = state.active && event.deltaY < 0;
      if (!leaving && !returning) return;
      event.preventDefault();
      event.stopPropagation();
      nudge(event.deltaY * 0.00045);
    }, { capture: true, passive: false });

    host.addEventListener("touchstart", function (event) {
      if (event.touches.length === 2) pinch = touchDistance(event);
    }, { passive: true });
    host.addEventListener("touchmove", function (event) {
      if (event.touches.length !== 2) return;
      var next = touchDistance(event);
      var zoomedOut = map.getZoom() <= map.getMinZoom() + 0.05;
      if ((state.active || zoomedOut) && Math.abs(next - pinch) > 2) {
        event.preventDefault();
        nudge((pinch - next) * 0.0022);
      }
      pinch = next;
    }, { capture: true, passive: false });

    global.addEventListener("resize", resize);
    return {
      nudge: nudge,
      resize: resize,
      active: function () { return state.active; },
      close: function () { state.t = 0; showWrap(false); }
    };
  }

  function touchDistance(event) {
    var a = event.touches[0];
    var b = event.touches[1];
    var dx = a.clientX - b.clientX;
    var dy = a.clientY - b.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  }

  global.TravelSpace = { attach: attach };
})(window);
