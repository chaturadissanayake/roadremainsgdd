/* ==========================================================================
   cover.js — the cover: cracked asphalt (WebGL), title letters, counters.

   The cracks grow outward from the middle when the page opens, then glow
   signal yellow wherever the pointer goes. On touch screens a light drifts on
   its own. It draws only while the cover is on screen, and a single still
   frame is drawn when the reader prefers reduced motion or WebGL is missing
   (the CSS background still reads fine either way).
   ========================================================================== */

(function () {
    'use strict';
    window.GDD = window.GDD || {};

    const cover = document.querySelector('.cover');
    const canvas = document.getElementById('coverCanvas');
    if (!cover) return;

    const root = document.documentElement;
    const isCalm = () => root.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ---------- Title letters and counters ---------- */

    document.querySelectorAll('.cover-word').forEach(word => {
        const text = word.textContent.trim();
        word.setAttribute('aria-hidden', 'true');
        word.textContent = '';
        [...text].forEach((ch, i) => {
            const span = document.createElement('span');
            span.className = 'ch';
            span.style.setProperty('--i', String(i + (word.dataset.offset ? Number(word.dataset.offset) : 0)));
            span.textContent = ch;
            word.appendChild(span);
        });
    });
    const h1 = cover.querySelector('h1');
    if (h1 && !h1.hasAttribute('aria-label')) h1.setAttribute('aria-label', 'Road Remains');

    function countUp() {
        cover.querySelectorAll('[data-count]').forEach((el, index) => {
            const target = Number(el.dataset.count);
            if (isCalm()) { el.textContent = String(target); return; }
            const start = performance.now() + 1100 + index * 140;
            const duration = 1100;
            el.textContent = '0';
            (function tick(now) {
                const t = Math.min(1, Math.max(0, (now - start) / duration));
                el.textContent = String(Math.round(target * (1 - Math.pow(1 - t, 3))));
                if (t < 1) requestAnimationFrame(tick);
            })(performance.now());
        });
    }
    countUp();

    /* ---------- WebGL cracks ---------- */

    const gl = canvas && (canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }) ||
                          canvas.getContext('experimental-webgl'));
    if (!gl) { GDD.cover = { setActive() {} }; return; }

    const vert = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
    const frag = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uTime;
uniform float uIntro;
uniform float uCalm;

float hash1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 hash2(vec2 p){
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}
float noise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x),
             mix(hash1(i + vec2(0.0, 1.0)), hash1(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5; float s = 0.0;
  for (int i = 0; i < 4; i++){ s += a * noise(p); p *= 2.03; a *= 0.5; }
  return s;
}
vec2 cellPoint(vec2 id){
  vec2 o = hash2(id);
  return 0.5 + 0.42 * sin(uTime * (1.0 - uCalm) * 0.12 + 6.2831 * o);
}
vec2 voronoiEdge(vec2 x){
  vec2 n = floor(x); vec2 f = fract(x);
  vec2 mg = vec2(0.0); vec2 mr = vec2(0.0); float md = 8.0;
  for (int j = -1; j <= 1; j++){
    for (int i = -1; i <= 1; i++){
      vec2 g = vec2(float(i), float(j));
      vec2 r = g + cellPoint(n + g) - f;
      float d = dot(r, r);
      if (d < md){ md = d; mr = r; mg = g; }
    }
  }
  md = 8.0;
  for (int j = -2; j <= 2; j++){
    for (int i = -2; i <= 2; i++){
      vec2 g = mg + vec2(float(i), float(j));
      vec2 r = g + cellPoint(n + g) - f;
      vec2 diff = r - mr;
      if (dot(diff, diff) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(diff)));
    }
  }
  return vec2(md, hash1(n + mg));
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  uv.y = 1.0 - uv.y;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);

  vec2 q = p * 3.0;
  q += (vec2(fbm(p * 2.2), fbm(p * 2.2 + 7.3)) - 0.5) * 0.7;
  vec2 v = voronoiEdge(q);
  float width = 0.018 + 0.03 * v.y;
  float crack = 1.0 - smoothstep(0.0, width, v.x);

  float radius = mix(uIntro * 1.9 * aspect, 9.0, uCalm);
  crack *= 1.0 - smoothstep(radius - 0.35, radius, distance(p, vec2(0.5 * aspect, 0.5)));
  crack *= mix(0.45, 1.0, smoothstep(0.15, 0.85, uv.x));

  vec2 m = vec2(uMouse.x * aspect, uMouse.y);
  float lit = 1.0 - smoothstep(0.0, 0.30, distance(p, m));
  lit *= lit;

  float grain = noise(p * 700.0) * 0.05 + fbm(p * 24.0) * 0.05;
  vec3 base = vec3(0.075, 0.095, 0.108);
  vec3 yellow = vec3(0.961, 0.773, 0.094);
  vec3 col = base + grain;
  col = mix(col, vec3(0.015), crack * 0.75);
  col = mix(col, yellow, clamp(crack * (0.10 + 1.15 * lit), 0.0, 1.0));
  col += yellow * lit * 0.045;
  float vig = distance(uv, vec2(0.5));
  col *= 1.0 - 0.55 * vig * vig * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

    function compile(type, src) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }
    const vs = compile(gl.VERTEX_SHADER, vert);
    const fs = compile(gl.FRAGMENT_SHADER, frag);
    if (!vs || !fs) { GDD.cover = { setActive() {} }; return; }
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { GDD.cover = { setActive() {} }; return; }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U = {};
    ['uRes', 'uMouse', 'uTime', 'uIntro', 'uCalm'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });

    /* Render at a lower resolution: cracks are soft shapes, and phones stay cool */
    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        const w = Math.max(2, Math.round(canvas.clientWidth * dpr * 0.7));
        const h = Math.max(2, Math.round(canvas.clientHeight * dpr * 0.7));
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    }

    let mouse = { x: 0.66, y: 0.46 };
    let target = { x: 0.66, y: 0.46 };
    let lastPointer = -1e9;
    let active = true;
    let raf = 0;
    const born = performance.now();

    cover.addEventListener('pointermove', (e) => {
        const r = cover.getBoundingClientRect();
        target = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        lastPointer = performance.now();
    }, { passive: true });

    function frame(now) {
        raf = 0;
        if (!active) return;
        resize();
        const calm = isCalm();
        const t = (now - born) / 1000;
        if (!calm && now - lastPointer > 2500) {
            target = { x: 0.62 + 0.24 * Math.sin(t * 0.35), y: 0.5 + 0.3 * Math.sin(t * 0.27 + 1.3) };
        }
        mouse.x += (target.x - mouse.x) * 0.08;
        mouse.y += (target.y - mouse.y) * 0.08;
        const intro = calm ? 1 : 1 - Math.pow(1 - Math.min(1, t / 2.4), 4);

        gl.uniform2f(U.uRes, canvas.width, canvas.height);
        gl.uniform2f(U.uMouse, mouse.x, mouse.y);
        gl.uniform1f(U.uTime, t);
        gl.uniform1f(U.uIntro, intro);
        gl.uniform1f(U.uCalm, calm ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (!calm) raf = requestAnimationFrame(frame);
    }

    function start() { if (!raf) raf = requestAnimationFrame(frame); }

    GDD.cover = {
        /* Called by main.js when the cover is shown or hidden */
        setActive(on) {
            active = on;
            if (on) start(); else if (raf) { cancelAnimationFrame(raf); raf = 0; }
        }
    };

    window.addEventListener('resize', () => { if (active) start(); });
    document.addEventListener('visibilitychange', () => GDD.cover.setActive(!document.hidden && document.body.classList.contains('is-cover')));
    start();
})();