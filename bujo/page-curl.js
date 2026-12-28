/* Apple Books–style curved page-curl engine (self-contained, zero dependencies).
 * Exposes window.PageCurl.start(opts) -> job with:
 *   job.setProgress(p, pointerLocal)
 *   job.setPointer(clientX, clientY)
 *   job.finish(commit, opts)
 *   job.cancel()
 *   job.progress()
 */
(function () {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function stripIds(html) {
    return String(html || "")
      .replace(/\sid="[^"]*"/g, "")
      .replace(/\sfor="[^"]*"/g, "");
  }

  /* Sutherland-Hodgman polygon clip against half-plane:
   *   keepSide <= 0: keep (Q - M) . n <= 0
   *   keepSide >= 0: keep (Q - M) . n >= 0
   */
  function clipPolyHalfPlane(poly, mx, my, nx, ny, keepPositive) {
    var out = [];
    var len = poly.length;
    if (!len) return out;
    function signedDist(pt) {
      var d = (pt[0] - mx) * nx + (pt[1] - my) * ny;
      return keepPositive ? d : -d;
    }
    var prev = poly[len - 1];
    var prevD = signedDist(prev);
    for (var i = 0; i < len; i++) {
      var curr = poly[i];
      var currD = signedDist(curr);
      var currIn = currD >= -1e-4;
      var prevIn = prevD >= -1e-4;
      if (currIn) {
        if (!prevIn) {
          var denom = prevD - currD;
          var t = Math.abs(denom) > 1e-7 ? prevD / denom : 0.5;
          out.push([prev[0] + (curr[0] - prev[0]) * t, prev[1] + (curr[1] - prev[1]) * t]);
        }
        out.push(curr);
      } else if (prevIn) {
        var denom2 = prevD - currD;
        var t2 = Math.abs(denom2) > 1e-7 ? prevD / denom2 : 0.5;
        out.push([prev[0] + (curr[0] - prev[0]) * t2, prev[1] + (curr[1] - prev[1]) * t2]);
      }
      prev = curr;
      prevD = currD;
    }
    return out;
  }

  function polyToClipPath(pts) {
    if (!pts || pts.length < 3) return "polygon(0px 0px, 0px 0px, 0px 0px)";
    var parts = new Array(pts.length);
    for (var i = 0; i < pts.length; i++) {
      parts[i] = pts[i][0].toFixed(2) + "px " + pts[i][1].toFixed(2) + "px";
    }
    return "polygon(" + parts.join(", ") + ")";
  }

  function constrainPoint(px, py, W, H, hinge, cornerY) {
    var spineX = hinge === "left" ? 0 : W;
    var sameY = cornerY;
    var oppY = cornerY === 0 ? H : 0;

    // Constraint 1: distance to same-edge spine corner <= W
    var dx1 = px - spineX;
    var dy1 = py - sameY;
    var d1 = Math.hypot(dx1, dy1);
    if (d1 > W) {
      var s1 = W / d1;
      px = spineX + dx1 * s1;
      py = sameY + dy1 * s1;
    }

    // Constraint 2: distance to opposite spine corner <= hypot(W, H)
    var maxOpp = Math.hypot(W, H);
    var dx2 = px - spineX;
    var dy2 = py - oppY;
    var d2 = Math.hypot(dx2, dy2);
    if (d2 > maxOpp) {
      var s2 = maxOpp / d2;
      px = spineX + dx2 * s2;
      py = oppY + dy2 * s2;
    }

    return [px, py];
  }

  function arcPointForProgress(p, W, H, hinge, cornerY, liftFactor) {
    var t = clamp(p, 0, 1);
    var px = hinge === "left" ? W - 2 * W * t : 2 * W * t;
    var arch = Math.pow(Math.sin(t * Math.PI), 0.85) * H * (liftFactor != null ? liftFactor : 0.2);
    var py = cornerY === 0 ? arch : H - arch;
    return constrainPoint(px, py, W, H, hinge, cornerY);
  }

  function createStage(opts) {
    var book = opts.book;
    var coverEl = opts.coverEl;
    var underEl = opts.underEl;
    if (!book || !coverEl || !underEl) return null;

    var hostRect = book.getBoundingClientRect();
    var rect = coverEl.getBoundingClientRect();
    var W = Math.max(1, rect.width);
    var H = Math.max(1, rect.height);
    var leafLeft = rect.left - hostRect.left;
    var leafTop = rect.top - hostRect.top;

    var hinge = opts.hinge === "right" ? "right" : "left";
    var corner = opts.corner === "top" ? "top" : "bottom";
    var cornerY = corner === "top" ? 0 : H;
    var reverse = !!opts.reverse; // true for single-page prev turn (uncurling in from left)
    var clipped = !!opts.clip;
    var originalUnder = underEl.innerHTML;
    var keptUnder = !!opts.keepUnder;

    if (!keptUnder && opts.underHTML != null) {
      underEl.innerHTML = opts.underHTML;
    }

    var stage = document.createElement("div");
    stage.className = "pc-stage" + (clipped ? " is-clipped" : "") + (opts.coverFlip ? " is-cover-stage" : "");
    stage.inert = true;

    var leaf = document.createElement("div");
    leaf.className = "pc-leaf";
    leaf.style.left = leafLeft.toFixed(2) + "px";
    leaf.style.top = leafTop.toFixed(2) + "px";
    leaf.style.width = W.toFixed(2) + "px";
    leaf.style.height = H.toFixed(2) + "px";

    // 1. Cast shadow onto the revealed underneath page (clipped to peeled region)
    var underShadow = document.createElement("div");
    underShadow.className = "pc-under-shadow";
    var castBand = document.createElement("div");
    castBand.className = "pc-cast-band";
    underShadow.appendChild(castBand);

    // 2. Front face (clipped to unpeeled region)
    var front = document.createElement("div");
    front.className = "pc-front";
    if (opts.frontNode) {
      front.appendChild(opts.frontNode);
    } else {
      front.innerHTML = stripIds(opts.frontHTML || "");
    }
    var frontShade = document.createElement("div");
    frontShade.className = "pc-front-shade";
    front.appendChild(frontShade);

    // 3. Back face (curled-over underside, wrapped for drop-shadow)
    var backWrap = document.createElement("div");
    backWrap.className = "pc-back-wrap";
    var back = document.createElement("div");
    back.className = "pc-back" + (opts.coverFlip ? " is-cover-back" : "") + (opts.darkPaper ? " is-dark-paper" : "");
    back.style.width = W.toFixed(2) + "px";
    back.style.height = H.toFixed(2) + "px";

    if (opts.backNode) {
      back.appendChild(opts.backNode);
    } else if (opts.backHTML) {
      back.innerHTML = stripIds(opts.backHTML);
    } else if (opts.bleedFront) {
      var bleed = document.createElement("div");
      bleed.className = "pc-bleed";
      if (opts.frontNode) {
        bleed.appendChild(opts.frontNode.cloneNode(true));
      } else {
        bleed.innerHTML = stripIds(opts.frontHTML || "");
      }
      back.appendChild(bleed);
    }

    var backCurl = document.createElement("div");
    backCurl.className = "pc-back-curl";
    back.appendChild(backCurl);

    var backEdge = document.createElement("div");
    backEdge.className = "pc-back-edge";
    back.appendChild(backEdge);

    backWrap.appendChild(back);

    leaf.appendChild(underShadow);
    leaf.appendChild(front);
    leaf.appendChild(backWrap);
    stage.appendChild(leaf);
    book.appendChild(stage);

    var diag = Math.hypot(W, H) * 2.2;
    var baseRect = [[0, 0], [W, 0], [W, H], [0, H]];
    var cx = hinge === "left" ? W : 0;
    var cy = cornerY;

    var state = {
      p: reverse ? 1 : 0, // visual curl progress: 0 = flat front, 1 = fully turned
      userP: 0,           // logical gesture progress: 0 = start, 1 = committed
      px: hinge === "left" ? (reverse ? -W : W) : (reverse ? 2 * W : 0),
      py: cornerY,
      settling: false,
      dead: false,
      raf: 0,
      corner: corner,
      cornerY: cornerY,
      liftFactor: opts.liftFactor != null ? opts.liftFactor : (opts.coverFlip ? 0.14 : 0.21),
    };

    function paintAt(px, py, visualP) {
      if (state.dead) return;
      var constrained = constrainPoint(px, py, W, H, hinge, state.cornerY);
      px = constrained[0];
      py = constrained[1];
      state.px = px;
      state.py = py;
      state.p = clamp(visualP, 0, 1);

      var dx = cx - px;
      var dy = cy - py;
      var dist = Math.hypot(dx, dy);

      if (dist < 1.2) {
        // Completely flat front page
        front.style.clipPath = "none";
        frontShade.style.opacity = "0";
        underShadow.style.clipPath = "polygon(0px 0px, 0px 0px, 0px 0px)";
        castBand.style.opacity = "0";
        back.style.clipPath = "polygon(0px 0px, 0px 0px, 0px 0px)";
        backWrap.style.filter = "none";
        return;
      }

      if (state.p >= 0.999) {
        // Completely turned
        front.style.clipPath = "polygon(0px 0px, 0px 0px, 0px 0px)";
        frontShade.style.opacity = "0";
        underShadow.style.clipPath = "none";
        castBand.style.opacity = "0";
        var txEnd = hinge === "left" ? -W : W;
        back.style.transform = "translate3d(" + txEnd.toFixed(2) + "px, 0px, 0)";
        back.style.clipPath = "none";
        backCurl.style.opacity = "0";
        backEdge.style.opacity = "0";
        backWrap.style.filter = "none";
        return;
      }

      var nx = dx / dist;
      var ny = dy / dist;
      var mx = (cx + px) * 0.5;
      var my = (cy + py) * 0.5;

      // Clip polygons in front-leaf coordinates
      var unpeeled = clipPolyHalfPlane(baseRect, mx, my, nx, ny, false);
      var peeled = clipPolyHalfPlane(baseRect, mx, my, nx, ny, true);

      // Front face (unpeeled portion)
      front.style.clipPath = polyToClipPath(unpeeled);

      // Envelope: peaks smoothly in mid-turn, fades cleanly to 0 at rest & settle
      var env = Math.sin(state.p * Math.PI);
      var softEnv = Math.pow(clamp(env, 0, 1), 0.72);
      var foldAngleRad = Math.atan2(ny, nx);
      var foldAngleDeg = (foldAngleRad * 180) / Math.PI;

      // Subtle pre-fold shading on unpeeled front page (right before fold line)
      var preW = clamp(dist * 0.12, 14, 34);
      frontShade.style.width = preW.toFixed(1) + "px";
      frontShade.style.height = diag.toFixed(1) + "px";
      frontShade.style.transformOrigin = "0 50%";
      frontShade.style.transform =
        "translate3d(" + (mx - preW * nx).toFixed(2) + "px, " + (my - preW * ny - diag * 0.5).toFixed(2) + "px, 0) rotate(" + foldAngleDeg.toFixed(3) + "deg)";
      frontShade.style.background =
        "linear-gradient(90deg, rgba(35, 22, 10, 0) 0%, rgba(35, 22, 10, 0.04) 55%, rgba(35, 22, 10, 0.13) 100%)";
      frontShade.style.opacity = (softEnv * 0.95).toFixed(3);

      // Cast drop shadow onto revealed underneath page (clipped to peeled region)
      underShadow.style.clipPath = polyToClipPath(peeled);
      var shadowW = clamp(dist * 0.34, 28, Math.min(W * 0.52, 175));
      castBand.style.width = shadowW.toFixed(1) + "px";
      castBand.style.height = diag.toFixed(1) + "px";
      castBand.style.transformOrigin = "0 50%";
      castBand.style.transform =
        "translate3d(" + mx.toFixed(2) + "px, " + (my - diag * 0.5).toFixed(2) + "px, 0) rotate(" + foldAngleDeg.toFixed(3) + "deg)";
      castBand.style.background =
        "linear-gradient(90deg, rgba(26, 16, 6, 0.44) 0%, rgba(26, 16, 6, 0.25) 18%, rgba(26, 16, 6, 0.10) 46%, rgba(26, 16, 6, 0.025) 76%, rgba(26, 16, 6, 0) 100%)";
      castBand.style.opacity = (softEnv * 0.96).toFixed(3);

      // Back face (curled-over underside): exact rigid transform = reflection across fold line
      var d0 = (W - mx) * nx + (0 - my) * ny;
      var ox = W - 2 * d0 * nx;
      var oy = 0 - 2 * d0 * ny;
      var rot2 = 2 * foldAngleRad;
      back.style.transform =
        "translate3d(" + ox.toFixed(2) + "px, " + oy.toFixed(2) + "px, 0) rotate(" + rot2.toFixed(5) + "rad)";

      // Back face clip polygon in back-page local coords (u = W - x, v = y)
      var backPoly = new Array(peeled.length);
      for (var i = 0; i < peeled.length; i++) {
        backPoly[i] = [W - peeled[i][0], peeled[i][1]];
      }
      back.style.clipPath = polyToClipPath(backPoly);

      // Cylindrical Apple Books paper curl highlight + crease band on curled underside
      var mbx = W - mx;
      var mby = my;
      var nbx = -nx;
      var nby = ny;
      var backAngleDeg = (Math.atan2(nby, nbx) * 180) / Math.PI;
      var curlBandW = clamp(dist * 0.42, 34, Math.min(W * 0.56, 195));

      backCurl.style.width = curlBandW.toFixed(1) + "px";
      backCurl.style.height = diag.toFixed(1) + "px";
      backCurl.style.transformOrigin = "0 50%";
      backCurl.style.transform =
        "translate3d(" + mbx.toFixed(2) + "px, " + (mby - diag * 0.5).toFixed(2) + "px, 0) rotate(" + backAngleDeg.toFixed(3) + "deg)";
      backCurl.style.background =
        "linear-gradient(90deg, " +
        "rgba(36, 22, 10, 0.30) 0%, " +
        "rgba(36, 22, 10, 0.10) 5%, " +
        "rgba(255, 253, 248, 0.78) 17%, " +
        "rgba(255, 251, 244, 0.42) 30%, " +
        "rgba(42, 28, 14, 0.13) 54%, " +
        "rgba(42, 28, 14, 0.04) 80%, " +
        "rgba(42, 28, 14, 0) 100%)";
      backCurl.style.opacity = (0.35 + softEnv * 0.65).toFixed(3);

      // Crisp 2px tactile paper edge highlight right on the fold crease
      backEdge.style.width = "2.5px";
      backEdge.style.height = diag.toFixed(1) + "px";
      backEdge.style.transformOrigin = "0 50%";
      backEdge.style.transform =
        "translate3d(" + mbx.toFixed(2) + "px, " + (mby - diag * 0.5).toFixed(2) + "px, 0) rotate(" + backAngleDeg.toFixed(3) + "deg)";
      backEdge.style.background =
        "linear-gradient(90deg, rgba(255, 252, 245, 0.65) 0%, rgba(255, 252, 245, 0) 100%)";
      backEdge.style.opacity = (softEnv * 0.85).toFixed(3);

      // Soft ambient drop shadow cast by the lifted curled flap onto the book
      var dsBlur = 8 + env * 22;
      var dsX = (hinge === "left" ? -1 : 1) * (2 + env * 10);
      var dsY = 3 + env * 8;
      var dsAlpha = (0.10 + env * 0.20).toFixed(3);
      backWrap.style.filter =
        "drop-shadow(" + dsX.toFixed(1) + "px " + dsY.toFixed(1) + "px " + dsBlur.toFixed(1) + "px rgba(28, 18, 8, " + dsAlpha + "))";
    }

    function setProgress(userP) {
      if (state.dead) return;
      state.userP = clamp(userP, 0, 1);
      var visualP = reverse ? 1 - state.userP : state.userP;
      var pt = arcPointForProgress(visualP, W, H, hinge, state.cornerY, state.liftFactor);
      paintAt(pt[0], pt[1], visualP);
    }

    function setPointer(clientX, clientY) {
      if (state.dead) return;
      var lx = clientX - rect.left;
      var ly = clientY - rect.top;
      var rawVisualP = hinge === "left" ? (W - lx) / (2 * W) : lx / (2 * W);
      var visualP = clamp(rawVisualP, 0, 1);
      state.userP = reverse ? 1 - visualP : visualP;
      // Blend user vertical drag smoothly with natural curl arch so mid-edge drags still look gracefully curved
      var archPt = arcPointForProgress(visualP, W, H, hinge, state.cornerY, state.liftFactor);
      var targetY = clamp(ly, -H * 0.18, H * 1.18);
      var blendedY = archPt[1] * 0.35 + targetY * 0.65;
      var targetX = clamp(lx, hinge === "left" ? -W : 0, hinge === "left" ? W : 2 * W);
      paintAt(targetX, blendedY, visualP);
    }

    function cleanup(commit) {
      if (state.dead) return;
      state.dead = true;
      if (state.raf) cancelAnimationFrame(state.raf);
      stage.remove();
      if (commit) {
        if (typeof opts.onCommit === "function") opts.onCommit();
      } else {
        if (!keptUnder) underEl.innerHTML = originalUnder;
        if (typeof opts.onCancel === "function") opts.onCancel();
      }
    }

    function finish(commit, finishOpts) {
      if (state.dead || state.settling) return;
      state.settling = true;
      var fromVisualP = state.p;
      var fromX = state.px;
      var fromY = state.py;
      var targetUserP = commit ? 1 : 0;
      var targetVisualP = reverse ? 1 - targetUserP : targetUserP;
      var distP = Math.abs(targetVisualP - fromVisualP);
      if (distP < 0.008) {
        cleanup(commit);
        return;
      }

      var baseMs = (finishOpts && finishOpts.duration) || (opts.duration || 540);
      var ms = Math.max(220, Math.round(baseMs * (0.42 + 0.58 * distP)));
      var startTime = performance.now();

      function tick(now) {
        if (state.dead) return;
        var t = clamp((now - startTime) / ms, 0, 1);
        // Smooth Apple Books spring-like ease-out (fast natural lift, silky landing)
        var e = t < 0.5
          ? 2 * t * t
          : 1 - Math.pow(-2 * t + 2, 2.6) / 2;
        var curVisualP = fromVisualP + (targetVisualP - fromVisualP) * e;
        var arcPt = arcPointForProgress(curVisualP, W, H, hinge, state.cornerY, state.liftFactor);
        // Smoothly blend from the user's current dragged point onto the natural landing arc
        var blend = Math.min(1, t * 2.2);
        var curX = fromX + (arcPt[0] - fromX) * (blend * (1 - e) + e);
        var curY = fromY + (arcPt[1] - fromY) * (blend * (1 - e) + e);
        // For tap animations (starting near 0 or 1), follow the pure arc cleanly
        if (distP > 0.92) {
          curX = arcPt[0];
          curY = arcPt[1];
        }
        state.userP = reverse ? 1 - curVisualP : curVisualP;
        paintAt(curX, curY, curVisualP);

        if (t < 1) {
          state.raf = requestAnimationFrame(tick);
        } else {
          cleanup(commit);
        }
      }
      state.raf = requestAnimationFrame(tick);
    }

    // Initial paint
    setProgress(0);

    return {
      setProgress: setProgress,
      setPointer: setPointer,
      finish: finish,
      cancel: function () { cleanup(false); },
      progress: function () { return state.userP; },
      visualProgress: function () { return state.p; },
      isSettling: function () { return state.settling; },
      isDead: function () { return state.dead; },
      width: W,
      height: H,
      stage: stage
    };
  }

  window.PageCurl = {
    start: createStage
  };
})();
