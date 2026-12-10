/* Zooming out past the globe hands the view to a small three.js scene:
   Earth and the Moon, then the solar system, then the Milky Way.
   Textures are drawn on a canvas. Nothing is fetched. */
(function (global) {
  var PLANETS = [
    { name: "Mercury", radius: 0.12, orbit: 6, color: "#b9b3a8", speed: 1.6 },
    { name: "Venus", radius: 0.2, orbit: 8.2, color: "#e6d3a3", speed: 1.2 },
    { name: "Earth", radius: 0.22, orbit: 11, color: "#3d7ec9", speed: 1 },
    { name: "Mars", radius: 0.16, orbit: 14, color: "#c4553a", speed: 0.8 },
    { name: "Jupiter", radius: 0.55, orbit: 19, color: "#d7b48a", speed: 0.45 },
    { name: "Saturn", radius: 0.46, orbit: 24, color: "#ead7a1", speed: 0.34 },
    { name: "Uranus", radius: 0.3, orbit: 29, color: "#9fd6d6", speed: 0.24 },
    { name: "Neptune", radius: 0.3, orbit: 33, color: "#4c6cb3", speed: 0.18 }
  ];

  function canvasTexture(THREE, w, h, draw) {
    var canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    var texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace || texture.colorSpace;
    return texture;
  }

  function earthTexture(THREE) {
    return canvasTexture(THREE, 256, 128, function (g, w, h) {
      g.fillStyle = "#1d4e89";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#2f7d4a";
      [[40, 30, 50, 36], [120, 28, 70, 40], [180, 50, 40, 28], [70, 70, 55, 24], [150, 78, 36, 18]].forEach(function (blob) {
        g.beginPath();
        g.ellipse(blob[0], blob[1], blob[2], blob[3], 0, 0, Math.PI * 2);
        g.fill();
      });
      g.fillStyle = "rgba(255,255,255,0.85)";
      g.fillRect(0, 0, w, 10);
      g.fillRect(0, h - 12, w, 12);
    });
  }

  function moonTexture(THREE) {
    return canvasTexture(THREE, 128, 64, function (g, w, h) {
      g.fillStyle = "#c5c1b8";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#9b978e";
      for (var i = 0; i < 18; i++) {
        g.beginPath();
        g.arc((i * 37) % w, (i * 19) % h, 2 + (i % 4), 0, Math.PI * 2);
        g.fill();
      }
    });
  }

  function spriteLabel(THREE, text) {
    var canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    var g = canvas.getContext("2d");
    g.font = "600 28px sans-serif";
    g.fillStyle = "rgba(255,255,255,0.92)";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 128, 32);
    var material = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false });
    var sprite = new THREE.Sprite(material);
    sprite.scale.set(4, 1, 1);
    return sprite;
  }

  function attach(map) {
    var host = map.getContainer();
    var wrap = document.createElement("div");
    wrap.id = "space";
    wrap.hidden = true;
    wrap.innerHTML = '<p class="space-label" id="space-label"></p><p class="space-here" id="space-here" hidden>You are here</p>';
    host.appendChild(wrap);
    var canvas = document.createElement("canvas");
    wrap.insertBefore(canvas, wrap.firstChild);
    var state = { t: 0, active: false, running: false, renderer: null, scene: null, camera: null, built: false, moon: null, planets: [] };
    var pinch = 0;

    function boot() {
      if (state.built) return Promise.resolve();
      if (global.THREE) return Promise.resolve(build(global.THREE));
      return new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = "/gallery/vendor/three.min.js";
        script.onload = function () { resolve(build(global.THREE)); };
        script.onerror = function () { reject(new Error("The space view couldn’t load.")); };
        document.head.appendChild(script);
      });
    }

    function build(THREE) {
      var small = Math.min(host.clientWidth, host.clientHeight) < 700;
      var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, small ? 1 : 1.25));
      renderer.setSize(host.clientWidth, host.clientHeight, false);
      var scene = new THREE.Scene();
      scene.background = new THREE.Color("#02030a");
      var camera = new THREE.PerspectiveCamera(50, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 800);
      var stars = new THREE.BufferGeometry();
      var count = small ? 700 : 1600;
      var positions = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 400;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 200;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 400;
      }
      stars.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      scene.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: "#d7e4ff", size: 0.35, sizeAttenuation: true })));

      var earthGroup = new THREE.Group();
      var earth = new THREE.Mesh(new THREE.SphereGeometry(1, small ? 24 : 32, small ? 16 : 24), new THREE.MeshBasicMaterial({ map: earthTexture(THREE), transparent: true }));
      earthGroup.add(earth);
      var moon = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), new THREE.MeshBasicMaterial({ map: moonTexture(THREE), transparent: true }));
      earthGroup.add(moon);
      scene.add(earthGroup);

      var solar = new THREE.Group();
      var sunMat = new THREE.SpriteMaterial({
        map: canvasTexture(THREE, 128, 128, function (g) {
          var glow = g.createRadialGradient(64, 64, 8, 64, 64, 64);
          glow.addColorStop(0, "#fff6d0");
          glow.addColorStop(0.4, "#ffb020");
          glow.addColorStop(1, "rgba(255,120,0,0)");
          g.fillStyle = glow;
          g.fillRect(0, 0, 128, 128);
        }),
        transparent: true,
        depthWrite: false
      });
      var sun = new THREE.Sprite(sunMat);
      sun.scale.set(3.2, 3.2, 1);
      solar.add(sun);
      var sunLabel = spriteLabel(THREE, "Sun");
      sunLabel.position.set(0, 2.2, 0);
      solar.add(sunLabel);
      var planets = PLANETS.map(function (planet) {
        var mesh = new THREE.Mesh(new THREE.SphereGeometry(planet.radius, 16, 12), new THREE.MeshBasicMaterial({ color: planet.color }));
        var label = spriteLabel(THREE, planet.name);
        label.scale.set(3.2, 0.8, 1);
        solar.add(mesh);
        solar.add(label);
        var ring = new THREE.Mesh(new THREE.RingGeometry(planet.orbit - 0.02, planet.orbit + 0.02, 64), new THREE.MeshBasicMaterial({ color: "#243044", side: THREE.DoubleSide }));
        ring.rotation.x = Math.PI / 2;
        solar.add(ring);
        return { mesh: mesh, label: label, planet: planet };
      });
      scene.add(solar);

      var galaxy = new THREE.Group();
      var galaxyCount = small ? 3500 : 9000;
      var galaxyPos = new Float32Array(galaxyCount * 3);
      var here = { x: 0, y: 0, z: 0 };
      for (var g = 0; g < galaxyCount; g++) {
        var arm = g % 4;
        var radius = Math.pow(Math.random(), 0.55) * 70 + 4;
        var theta = arm * (Math.PI / 2) + radius * 0.28 + (Math.random() - 0.5) * 0.4;
        var x = Math.cos(theta) * radius;
        var z = Math.sin(theta) * radius;
        var y = (Math.random() - 0.5) * (2.2 - radius / 50);
        galaxyPos[g * 3] = x;
        galaxyPos[g * 3 + 1] = y;
        galaxyPos[g * 3 + 2] = z;
        if (g === 0) here = { x: Math.cos(0.9) * 28, y: 0, z: Math.sin(0.9) * 28 };
      }
      var galaxyGeo = new THREE.BufferGeometry();
      galaxyGeo.setAttribute("position", new THREE.BufferAttribute(galaxyPos, 3));
      galaxy.add(new THREE.Points(galaxyGeo, new THREE.PointsMaterial({ color: "#efe6ff", size: 0.45, sizeAttenuation: true })));
      var hereMark = spriteLabel(THREE, "You are here");
      hereMark.position.set(here.x, 2.4, here.z);
      hereMark.scale.set(14, 3.5, 1);
      galaxy.add(hereMark);
      var hereDot = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshBasicMaterial({ color: "#ffd36a" }));
      hereDot.position.set(here.x, 0, here.z);
      galaxy.add(hereDot);
      scene.add(galaxy);

      state.renderer = renderer;
      state.scene = scene;
      state.camera = camera;
      state.earthGroup = earthGroup;
      state.solar = solar;
      state.galaxy = galaxy;
      state.moon = moon;
      state.planets = planets;
      state.here = here;
      state.built = true;
      resize();
    }

    function resize() {
      if (!state.renderer || !state.camera) return;
      var width = host.clientWidth;
      var height = host.clientHeight;
      state.renderer.setSize(width, height, false);
      state.camera.aspect = width / Math.max(1, height);
      state.camera.updateProjectionMatrix();
    }

    function show(on) {
      state.active = on;
      wrap.hidden = !on;
      if (on && !state.running) loop();
      if (!on && map) map.resize();
    }

    function label() {
      var node = document.getElementById("space-label");
      var here = document.getElementById("space-here");
      if (!node) return;
      if (state.t < 0.34) node.textContent = "Earth";
      else if (state.t < 0.68) node.textContent = "Solar system";
      else node.textContent = "Milky Way";
      if (here) here.hidden = state.t < 0.68;
    }

    function frame() {
      var t = state.t;
      var earthFade = t < 0.28 ? 1 : t < 0.4 ? 1 - (t - 0.28) / 0.12 : 0;
      var solarFade = t < 0.22 ? 0 : t < 0.36 ? (t - 0.22) / 0.14 : t < 0.62 ? 1 : t < 0.74 ? 1 - (t - 0.62) / 0.12 : 0;
      var galaxyFade = t < 0.6 ? 0 : t < 0.74 ? (t - 0.6) / 0.14 : 1;
      state.earthGroup.visible = earthFade > 0.02;
      state.solar.visible = solarFade > 0.02;
      state.galaxy.visible = galaxyFade > 0.02;
      state.earthGroup.traverse(function (obj) { if (obj.material && obj.material.opacity !== undefined && obj.material.transparent) obj.material.opacity = earthFade; });
      state.moon.position.set(Math.cos(performance.now() / 4000) * 2.1, 0.15, Math.sin(performance.now() / 4000) * 2.1);
      var spin = performance.now() / 5000;
      state.planets.forEach(function (entry) {
        var angle = spin * entry.planet.speed;
        entry.mesh.position.set(Math.cos(angle) * entry.planet.orbit, 0, Math.sin(angle) * entry.planet.orbit);
        entry.label.position.set(entry.mesh.position.x, entry.planet.radius + 0.7, entry.mesh.position.z);
      });
      if (t < 0.36) {
        var pull = 4.2 + t / 0.36 * 18;
        state.camera.position.set(pull * 0.35, pull * 0.22, pull);
        state.camera.lookAt(0, 0, 0);
      } else if (t < 0.7) {
        var span = (t - 0.36) / 0.34;
        var dist = 16 + span * 42;
        state.camera.position.set(dist * 0.2, dist * 0.55, dist);
        state.camera.lookAt(0, 0, 0);
      } else {
        var far = 40 + (t - 0.7) / 0.3 * 150;
        state.camera.position.set(state.here.x + far * 0.15, far, state.here.z + far * 0.2);
        state.camera.lookAt(0, 0, 0);
      }
      label();
      state.renderer.render(state.scene, state.camera);
    }

    function loop() {
      state.running = true;
      if (!state.active || !state.built) { state.running = false; return; }
      frame();
      requestAnimationFrame(loop);
    }

    function nudge(delta) {
      var next = Math.max(0, Math.min(1, state.t + delta));
      state.t = next;
      if (next <= 0) { show(false); return; }
      if (!state.active) {
        boot().then(function () { show(true); }, function (err) {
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
      var zoomingOut = next < pinch;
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
      close: function () { state.t = 0; show(false); }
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
