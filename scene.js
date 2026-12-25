/* AquaTruth 3D scene.
   Every public water system in EPA's UCMR 5 occurrence data becomes one point, placed at the centre of its
   postcodes. Height is the screening score. Coral points have at least one PFOA or PFOS sample above 4.0 ng/L
   on record: a screening flag, not a compliance finding (EPA judges compliance on running annual averages).
   Alaska, Hawaii and the territories are drawn in insets below the contiguous states. */
(function (global) {
  'use strict';

  var INSETS = { AK: [42, -49], HI: [24, -5], PR: [-6, -4], VI: [-6.5, -4.6], GU: [-262.8, -5.4], AS: [70.7, 20.3], MP: [-247.7, -9.2] };
  var CX = -96, CY = 38, KX = 0.8, HEIGHT = 15;
  var TEAL = [0.30, 0.95, 0.92], CORAL = [1.0, 0.50, 0.40], DIM = [0.2, 0.29, 0.36], DIM_CORAL = [0.5, 0.25, 0.22];

  function reducedMotion() {
    var forced = /[?&]motion=1(&|$)/.test(global.location.search);
    return !forced && global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function dotTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.25)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    var t = new THREE.Texture(c);
    t.needsUpdate = true;
    return t;
  }

  function ringTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var g = c.getContext('2d');
    g.strokeStyle = 'rgba(255,255,255,1)';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(64, 64, 48, 0, Math.PI * 2);
    g.stroke();
    var t = new THREE.Texture(c);
    t.needsUpdate = true;
    return t;
  }

  function glowTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(44,196,190,0.32)');
    grad.addColorStop(0.6, 'rgba(44,196,190,0.08)');
    grad.addColorStop(1, 'rgba(44,196,190,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    var t = new THREE.Texture(c);
    t.needsUpdate = true;
    return t;
  }

  function Scene(el, opts) {
    this.el = el;
    this.opts = opts || {};
    this.interactive = !!this.opts.interactive;
    this.shiftX = this.opts.shiftX || 0;
    this.reduced = reducedMotion();
    this.ready = false;
    this.rows = null;
    this.selected = -1;
    this.state = '';
    this.onSelect = this.opts.onSelect || null;
    this.onHover = this.opts.onHover || null;
    this.pending = -1;
    this.view = { theta: 0, phi: 1.02, radius: 66, tx: this.shiftX, ty: 0, tz: 8 };
    this.goal = { theta: 0, phi: 1.02, radius: 66, tx: this.shiftX, ty: 0, tz: 8 };
  }

  Scene.prototype.load = function () {
    var self = this;
    if (this.ready) return Promise.resolve(this);
    if (!global.THREE) return Promise.reject(new Error('3D engine not loaded'));
    return fetch('data/systems.json').then(function (r) { return r.json(); }).then(function (d) {
      self.rows = d.rows;
      self.meta = d.meta;
      self.build();
      self.ready = true;
      return self;
    });
  };

  Scene.prototype.position = function (r) {
    var lat = r[5], lon = r[6], o = INSETS[r[2]];
    if (o) { lon += o[0]; lat += o[1]; }
    return [(lon - CX) * KX, -(lat - CY)];
  };

  Scene.prototype.color = function (r, out) {
    var flagged = r[8] === 1;
    var base = flagged ? CORAL : TEAL;
    var k = flagged ? 1 : 0.5 + 0.5 * Math.min(1, r[7] * 2.2);
    if (this.state && r[2] !== this.state) base = flagged ? DIM_CORAL : DIM;
    out[0] = base[0] * k; out[1] = base[1] * k; out[2] = base[2] * k;
  };

  Scene.prototype.build = function () {
    var T = global.THREE, self = this;
    var w = this.el.clientWidth || 600, h = this.el.clientHeight || 400;
    // a tall, narrow window sees less from side to side, so the camera starts further back there
    this.baseRadius = 66 * Math.max(1, 1.15 / (w / h));
    this.view.radius = this.goal.radius = this.baseRadius;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.el.appendChild(this.renderer.domElement);
    this.scene = new T.Scene();
    this.scene.fog = new T.FogExp2(0x04121f, 0.0055);
    this.camera = new T.PerspectiveCamera(38, w / h, 0.1, 500);

    var rows = this.rows, n = rows.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var order = [], flagged = [];
    var c = [0, 0, 0];
    for (var i = 0; i < n; i++) {
      var r = rows[i];
      if (!r[11]) continue;                       // not placed on the map
      var p = this.position(r);
      pos[i * 3] = p[0]; pos[i * 3 + 1] = Math.max(0.25, r[7]) * HEIGHT; pos[i * 3 + 2] = p[1];
      this.color(r, c);
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      (r[8] === 1 ? flagged : order).push(i);
    }
    this.mapped = order.length + flagged.length;
    this.points = this.makePoints(order, pos, col, 0.62);
    this.hot = this.makePoints(flagged, pos, col, 0.9);
    this.pos = pos;

    var glow = new T.Mesh(new T.PlaneGeometry(70, 60), new T.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, -0.2, 8);
    this.scene.add(glow);

    this.ring = new T.Sprite(new T.SpriteMaterial({ map: ringTexture(), color: 0xffffff, transparent: true, depthTest: false }));
    this.ring.scale.set(2.6, 2.6, 1);
    this.ring.visible = false;
    this.scene.add(this.ring);
    var lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3));
    this.stem = new T.Line(lineGeo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.stem.visible = false;
    this.scene.add(this.stem);

    this.raycaster = new T.Raycaster();
    this.raycaster.params.Points.threshold = 0.6;
    this.pointer = new T.Vector2();
    this.hovered = -1;
    this.lastInput = 0;

    if (this.interactive) this.wire();
    this.onResize = function () { self.resize(); };
    global.addEventListener('resize', this.onResize);
    this.resize();
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);      // one frame at once, whatever the browser does with the loop
    if (this.pending >= 0) this.select(this.pending, this.pendingFocus);
    if (this.reduced) return;
    this.loop();
  };

  Scene.prototype.makePoints = function (idx, pos, col, size) {
    var T = global.THREE;
    var p = new Float32Array(idx.length * 3), c = new Float32Array(idx.length * 3);
    for (var k = 0; k < idx.length; k++) {
      var i = idx[k];
      p[k * 3] = pos[i * 3]; p[k * 3 + 1] = pos[i * 3 + 1]; p[k * 3 + 2] = pos[i * 3 + 2];
      c[k * 3] = col[i * 3]; c[k * 3 + 1] = col[i * 3 + 1]; c[k * 3 + 2] = col[i * 3 + 2];
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('color', new T.BufferAttribute(c, 3));
    var cloud = new T.Points(g, new T.PointsMaterial({ size: size, map: dotTexture(), vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, alphaTest: 0.04, blending: T.AdditiveBlending }));
    cloud.userData.rows = idx;
    this.scene.add(cloud);
    return cloud;
  };

  Scene.prototype.wire = function () {
    var self = this, el = this.renderer.domElement, down = null, moved = 0;
    el.addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY, theta: self.goal.theta, phi: self.goal.phi }; moved = 0; el.setPointerCapture(e.pointerId); self.lastInput = Date.now(); });
    el.addEventListener('pointermove', function (e) {
      self.ndc(e);
      if (down) {
        var dx = e.clientX - down.x, dy = e.clientY - down.y;
        moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
        self.goal.theta = down.theta - dx * 0.006;
        self.goal.phi = Math.min(1.42, Math.max(0.35, down.phi - dy * 0.005));
        self.lastInput = Date.now();
        if (self.reduced) { self.view.theta = self.goal.theta; self.view.phi = self.goal.phi; self.applyCamera(); self.renderer.render(self.scene, self.camera); }
      } else if (!self.reduced) {
        self.hover();
      }
    });
    el.addEventListener('pointerup', function (e) {
      if (down && moved < 6) self.pick();
      down = null;
    });
    el.addEventListener('pointerleave', function () { down = null; self.setHover(-1); });
    el.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.goal.radius = Math.min(150, Math.max(34, self.goal.radius * (e.deltaY > 0 ? 1.1 : 0.9)));
      self.lastInput = Date.now();
      if (self.reduced) { self.view.radius = self.goal.radius; self.applyCamera(); self.renderer.render(self.scene, self.camera); }
    }, { passive: false });
  };

  Scene.prototype.ndc = function (e) {
    var b = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - b.left) / b.width) * 2 - 1;
    this.pointer.y = -((e.clientY - b.top) / b.height) * 2 + 1;
    this.px = e.clientX - b.left;
    this.py = e.clientY - b.top;
  };

  Scene.prototype.hit = function () {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    var best = -1, dist = Infinity;
    [this.hot, this.points].forEach(function (cloud) {
      var hits = this.raycaster.intersectObject(cloud);
      if (hits.length && hits[0].distance < dist) { dist = hits[0].distance; best = cloud.userData.rows[hits[0].index]; }
    }, this);
    return best;
  };

  Scene.prototype.hover = function () {
    var i = this.hit();
    if (i !== this.hovered) this.setHover(i);
    if (i >= 0 && this.onHover) this.onHover(i, this.px, this.py);
  };

  Scene.prototype.setHover = function (i) {
    this.hovered = i;
    this.renderer.domElement.style.cursor = i >= 0 ? 'pointer' : 'grab';
    if (this.onHover) this.onHover(i, this.px, this.py);
  };

  Scene.prototype.pick = function () {
    var i = this.hit();
    if (i >= 0 && this.onSelect) this.onSelect(i);
  };

  Scene.prototype.applyCamera = function () {
    var v = this.view, t = new THREE.Vector3(v.tx, v.ty, v.tz);
    this.camera.position.set(
      t.x + v.radius * Math.sin(v.phi) * Math.sin(v.theta),
      t.y + v.radius * Math.cos(v.phi),
      t.z + v.radius * Math.sin(v.phi) * Math.cos(v.theta));
    this.camera.lookAt(t);
  };

  Scene.prototype.loop = function () {
    var self = this, T = global.THREE;
    var clock = new T.Clock();
    var frame = function () {
      if (!self.ready) return;
      self.raf = requestAnimationFrame(frame);
      var t = clock.getElapsedTime();
      var idle = !self.interactive || Date.now() - self.lastInput > 4000;
      if (idle && !self.selectedLock) self.goal.theta += self.interactive ? 0.0007 : 0.0011;
      var v = self.view, g = self.goal;
      ['theta', 'phi', 'radius', 'tx', 'ty', 'tz'].forEach(function (k) { v[k] += (g[k] - v[k]) * 0.06; });
      if (!self.interactive) v.ty = Math.sin(t * 0.5) * 0.6;
      self.applyCamera();
      var s = 0.9 + Math.sin(t * 2.2) * 0.12;
      self.hot.material.size = s;
      if (self.ring.visible) { var k = 2.4 + Math.sin(t * 3) * 0.35; self.ring.scale.set(k, k, 1); }
      self.renderer.render(self.scene, self.camera);
    };
    frame();
  };

  Scene.prototype.resize = function () {
    var w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.applyCamera();
    this.renderer.render(this.scene, this.camera);     // a resized canvas is blank until the next frame: draw one now
  };

  /* Put the marker on one system and, when asked, ease the view towards it. A request that arrives before
     the map is built is kept and carried out when the build ends. */
  Scene.prototype.select = function (i, focus) {
    this.selected = i;
    this.pendingFocus = !!focus;
    if (!this.ready) { this.pending = i; return; }
    this.pending = -1;
    this.selectedLock = false;
    var r = this.rows[i];
    if (!r[11]) { this.ring.visible = false; this.stem.visible = false; return; }
    var x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
    this.ring.position.set(x, y + 0.3, z);
    this.ring.visible = true;
    var a = this.stem.geometry.attributes.position.array;
    a[0] = x; a[1] = 0; a[2] = z; a[3] = x; a[4] = y; a[5] = z;
    this.stem.geometry.attributes.position.needsUpdate = true;
    this.stem.visible = true;
    if (focus && this.interactive) {
      this.goal.tx = x * 0.7; this.goal.tz = z * 0.7 + 3; this.goal.ty = 0; this.goal.radius = Math.min(this.goal.radius, 52);
    }
    if (this.reduced) { this.applyCamera(); this.renderer.render(this.scene, this.camera); }
  };

  Scene.prototype.setState = function (code) {
    this.state = code || '';
    if (!this.ready) return;
    var c = [0, 0, 0], col = new Float32Array(this.rows.length * 3);
    for (var i = 0; i < this.rows.length; i++) { this.color(this.rows[i], c); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
    [this.hot, this.points].forEach(function (cloud) {
      var a = cloud.geometry.attributes.color.array, idx = cloud.userData.rows;
      for (var k = 0; k < idx.length; k++) { a[k * 3] = col[idx[k] * 3]; a[k * 3 + 1] = col[idx[k] * 3 + 1]; a[k * 3 + 2] = col[idx[k] * 3 + 2]; }
      cloud.geometry.attributes.color.needsUpdate = true;
    });
    if (this.reduced) this.renderer.render(this.scene, this.camera);
  };

  Scene.prototype.resetView = function () {
    this.goal.theta = 0; this.goal.phi = 1.02; this.goal.radius = this.baseRadius || 66; this.goal.tx = this.shiftX; this.goal.ty = 0; this.goal.tz = 8;
    this.ring.visible = false; this.stem.visible = false; this.selected = -1;
    this.lastInput = Date.now();
    if (this.reduced) { this.view = Object.assign({}, this.goal); this.applyCamera(); this.renderer.render(this.scene, this.camera); }
  };

  Scene.prototype.destroy = function () {
    this.ready = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    global.removeEventListener('resize', this.onResize);
    this.renderer.dispose();
  };

  global.AquaScene = Scene;
  global.aquaReducedMotion = reducedMotion;
})(window);
