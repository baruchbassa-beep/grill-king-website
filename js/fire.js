/* ============================================================
   GRILL KING – live fire engine
   FireShader : WebGL procedural flames (fbm noise, domain warp)
   Embers     : 2D canvas rising sparks with glow
   ============================================================ */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try { var m = localStorage.getItem('gk-motion'); if (m) reduce = m === 'off'; } catch (e) {}
  if (reduce) document.documentElement.classList.add('no-motion');
  var all = [];

  /* ---------------- WebGL flames ---------------- */
  var VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FRAG = [
    'precision mediump float;',
    'uniform vec2 res;uniform float t;uniform vec2 mouse;uniform float power;uniform float scale;',
    'float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);',
    ' return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<5;i++){v+=a*n(p);p=m*p;a*=.5;}return v;}',
    'void main(){',
    ' vec2 uv=gl_FragCoord.xy/res;',
    ' vec2 q=vec2(uv.x*res.x/res.y,uv.y)*scale;',
    ' float tt=t*1.15;',
    ' vec2 w=vec2(fbm(q*1.4+vec2(0.,-tt*1.3)),fbm(q*1.4+vec2(5.2,-tt*1.1)));',
    ' float f=fbm(q*vec2(2.2,1.6)+w*1.6-vec2(0.,tt*1.9));',
    ' float tongues=.55+.45*sin(q.x*5.5+w.x*7.+tt*.6);',
    ' float md=distance(uv*vec2(res.x/res.y,1.),mouse*vec2(res.x/res.y,1.));',
    ' float boost=smoothstep(.35,0.,md)*.35*step(0.,mouse.x);',
    ' float y=uv.y/(power+boost);',
    ' float fl=(1.-y*1.25)*(.65+tongues*.55)+ (f-.5)*1.25;',
    ' fl=clamp(fl,0.,1.);',
    ' fl=pow(fl,1.6);',
    ' float base=smoothstep(.22,0.,uv.y)*(.55+.45*f);',
    ' fl=max(fl,base*.9);',
    ' vec3 c=vec3(1.6,.55,.12)*fl;',
    ' c+=vec3(1.,.75,.25)*pow(fl,2.4)*1.2;',
    ' c+=vec3(1.,.95,.8)*pow(fl,5.)*1.4;',
    ' c*=smoothstep(0.,.08,fl);',
    ' gl_FragColor=vec4(c,1.);',
    '}'
  ].join('\n');

  function FireShader(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.power = opts.power || 0.85;
    this.scale = opts.scale || 2.0;
    this.res = opts.resolution || 0.5;
    this.mouse = [-1, -1];
    this.visible = true;
    this.t0 = performance.now();
    var gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) { canvas.classList.add('no-webgl'); return; }
    this.gl = gl;
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].forEach(function (s) {
      var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog); gl.useProgram(prog);
    var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {
      res: gl.getUniformLocation(prog, 'res'), t: gl.getUniformLocation(prog, 't'),
      mouse: gl.getUniformLocation(prog, 'mouse'), power: gl.getUniformLocation(prog, 'power'),
      scale: gl.getUniformLocation(prog, 'scale')
    };
    var self = this;
    this.resize = function () {
      var r = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2) * self.res;
      canvas.width = Math.max(2, Math.round(r.width * dpr));
      canvas.height = Math.max(2, Math.round(r.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    this.resize();
    window.addEventListener('resize', this.resize);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { self.visible = e[0].isIntersecting; if (self.visible) self.loop(); }, { rootMargin: '100px' }).observe(canvas);
    }
    if (opts.trackMouse) {
      var host = opts.trackMouse;
      host.addEventListener('pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        self.mouse = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
      });
      host.addEventListener('pointerleave', function () { self.mouse = [-1, -1]; });
    }
    this.running = false;
    all.push(this);
    this.loop();
  }
  FireShader.prototype.draw = function () {
    var gl = this.gl, t = (performance.now() - this.t0) / 1000;
    gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.t, reduce ? 14.0 : t);
    gl.uniform2f(this.u.mouse, this.mouse[0], this.mouse[1]);
    gl.uniform1f(this.u.power, this.power);
    gl.uniform1f(this.u.scale, this.scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  FireShader.prototype.loop = function () {
    if (!this.gl || this.running) return;
    this.running = true;
    var self = this;
    (function f() {
      if (!self.visible) { self.running = false; return; }
      self.draw();
      if (reduce) { self.running = false; return; }
      requestAnimationFrame(f);
    })();
  };

  /* ---------------- Embers ---------------- */
  function Embers(canvas, opts) {
    opts = opts || {};
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.max = opts.count || 90;
    this.spawnY = opts.spawnY || 1.0;
    this.p = []; this.visible = true; this.extra = [];
    var self = this;
    this.resize = function () {
      var r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      self.w = r.width; self.h = r.height;
      canvas.width = r.width * d; canvas.height = r.height * d;
      self.ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    this.resize(); window.addEventListener('resize', this.resize);
    for (var i = 0; i < this.max; i++) this.p.push(this.make(true));
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { self.visible = e[0].isIntersecting; if (self.visible) self.loop(); }).observe(canvas);
    }
    this.running = false;
    all.push(this);
    this.loop();
  }
  Embers.prototype.make = function (initial, x, y, burst) {
    var big = Math.random() < 0.12;
    return {
      x: x != null ? x : Math.random() * this.w,
      y: y != null ? y : (initial ? Math.random() * this.h : this.h * this.spawnY + Math.random() * 20),
      vx: burst ? (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 0.4,
      vy: burst ? -(1 + Math.random() * 2.5) : -(0.4 + Math.random() * 1.4),
      r: big ? 1.6 + Math.random() * 1.8 : 0.6 + Math.random() * 1.3,
      life: 1, decay: burst ? 0.012 + Math.random() * 0.02 : 0.0025 + Math.random() * 0.005,
      ph: Math.random() * 6.28, hue: 18 + Math.random() * 28
    };
  };
  Embers.prototype.burst = function (x, y, n) {
    for (var i = 0; i < (n || 3); i++) this.extra.push(this.make(false, x, y, true));
    if (this.extra.length > 160) this.extra.splice(0, this.extra.length - 160);
  };
  Embers.prototype.step = function (arr, respawn) {
    var ctx = this.ctx, t = performance.now() / 1000;
    for (var i = arr.length - 1; i >= 0; i--) {
      var e = arr[i];
      e.ph += 0.03;
      e.x += e.vx + Math.sin(e.ph + t) * 0.35;
      e.y += e.vy; e.vy *= 0.999; e.life -= e.decay;
      if (e.life <= 0 || e.y < -20) { if (respawn) arr[i] = this.make(false); else arr.splice(i, 1); continue; }
      var a = Math.max(0, e.life) * (0.6 + 0.4 * Math.sin(e.ph * 3));
      var g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r * 5);
      g.addColorStop(0, 'hsla(' + (e.hue + 15) + ',100%,75%,' + a + ')');
      g.addColorStop(0.3, 'hsla(' + e.hue + ',100%,55%,' + a * 0.6 + ')');
      g.addColorStop(1, 'hsla(' + e.hue + ',100%,45%,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 5, 0, 6.283); ctx.fill();
    }
  };
  Embers.prototype.loop = function () {
    if (this.running || reduce) return; this.running = true;
    var self = this;
    (function f() {
      if (!self.visible) { self.running = false; return; }
      self.ctx.clearRect(0, 0, self.w, self.h);
      if (reduce) { self.running = false; self.extra = []; return; }
      self.ctx.globalCompositeOperation = 'lighter';
      self.step(self.p, true);
      self.step(self.extra, false);
      requestAnimationFrame(f);
    })();
  };

  window.GK = { FireShader: FireShader, Embers: Embers, reduce: reduce,
    setReduce: function (v) { reduce = GK.reduce = v; all.forEach(function (x) { x.loop(); }); } };
})();
