// Kaarigar landing page.
(async () => {
  const WA = '919785671635';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const waUrl = (text) => `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;

  // WhatsApp links: the message is typed in, the person presses send.
  const wireWa = (root = document) => $$('[data-wa]', root).forEach((a) => {
    a.href = waUrl(a.dataset.wa);
    a.target = '_blank';
    a.rel = 'noopener';
  });

  // Split text nodes of an element into spans, one per piece.
  const split = (el, re, make) => [...el.childNodes].forEach((node) => {
    if (node.nodeType !== 3) return;
    const frag = document.createDocumentFragment();
    node.textContent.split(re).forEach((part) => {
      if (!part) return;
      frag.append(/^\s+$/.test(part) ? ' ' : make(part));
    });
    node.replaceWith(frag);
  });
  const span = (cls, text) => Object.assign(document.createElement('span'), { className: cls, textContent: text });

  // Headline: every letter gets its own small 'first draft' tilt. They settle
  // on load, and go back to the draft while a line is hovered.
  const h1 = $('.display');
  h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
  let ci = 0;
  $$('.ln > span', h1).forEach((line) => split(line, /(\s+)/, (word) => {
    const w = span('wd', '');
    [...word].forEach((c) => {
      const s = span('ch', c);
      s.style.setProperty('--i', ci++);
      w.append(s);
    });
    return w;
  }));
  // First visit: the hero sky starts as a flickering pixel mosaic and resolves in a wave.
  const intro = { at: null };
  const reveal = () => {
    intro.at = performance.now();
    setTimeout(() => document.body.classList.remove('loading'), 350);
    setTimeout(() => h1.classList.add('ready'), 2900);
  };
  // Device tier. Weak or data-saving devices get the photo without the water
  // and the normal cursor; everything else gets the full treatment. A device
  // that looked strong but drops frames is moved down while the page runs.
  const nav = navigator;
  const LITE = (nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory || 8) <= 2 || Boolean(nav.connection && nav.connection.saveData);
  if (LITE) document.documentElement.classList.add('lite');
  // Loader: the mark rolls through a craftsman's tools (hammer, pencil,
  // prompt, set square) while small icons circle it, lands on the K, and the
  // K grows until it is the screen.
  (() => {
    const ld = $('#loader');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ld.remove(); reveal(); return; }
    const strip = $('.ld-m', ld);
    const SHAPES = ["polygon(18% 8.33%, 38% 8.33%, 38% 48.33%, 68% 8.33%, 92% 8.33%, 56% 55.00%, 94% 91.67%, 70% 91.67%, 46% 61.67%, 38% 70.00%, 38% 91.67%, 18% 91.67%)","polygon(12% 8.33%, 50% 8.33%, 88% 8.33%, 88% 36.67%, 58% 36.67%, 58% 65.00%, 58% 91.67%, 42% 91.67%, 42% 65.00%, 42% 36.67%, 12% 36.67%, 12% 22.50%)","polygon(36% 8.33%, 50% 8.33%, 64% 8.33%, 64% 25.00%, 64% 48.33%, 64% 68.33%, 50% 91.67%, 50% 91.67%, 36% 68.33%, 36% 48.33%, 36% 25.00%, 36% 16.67%)","polygon(16% 16.67%, 27% 16.67%, 38% 16.67%, 56% 33.33%, 74% 50.00%, 56% 66.67%, 38% 83.33%, 27% 83.33%, 16% 83.33%, 33% 66.67%, 50% 50.00%, 33% 33.33%)","polygon(12% 8.33%, 32% 29.17%, 52% 50.00%, 72% 70.83%, 92% 91.67%, 66% 91.67%, 40% 91.67%, 12% 91.67%, 12% 70.83%, 12% 50.00%, 12% 29.17%, 12% 18.33%)","polygon(18% 8.33%, 38% 8.33%, 38% 48.33%, 68% 8.33%, 92% 8.33%, 56% 55.00%, 94% 91.67%, 70% 91.67%, 46% 61.67%, 38% 70.00%, 38% 91.67%, 18% 91.67%)"];
    const ics = $$('.ld-ring svg', ld);
    let fonts = false;
    Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1800))]).then(() => { fonts = true; });
    let n = 0;
    const tick = setInterval(() => {
      n++;
      ics.forEach((s, i) => {
        const a = (i / ics.length) * Math.PI * 2 + n * 0.09;
        const rad = 30 + ((i * 7 + n) % 3) * 6;
        s.style.left = 50 + Math.cos(a) * rad * 0.62 + '%';
        s.style.top = 50 + Math.sin(a) * rad + '%';
        s.style.opacity = (i * 5 + n) % 7 < 5 ? 1 : 0;
        s.style.transform = 'translate(-50%,-50%) rotate(' + ((i * 40 + n * 12) % 360) + 'deg) scale(' + [0.8, 1, 1.35][(i + n) % 3] + ')';
      });
      $('#ld-n').textContent = pad(Math.min(100, n * 4));
    }, 120);
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const show = (i) => { strip.style.clipPath = SHAPES[i]; };
    show(0);
    (async () => {
      ld.classList.add('in');
      await sleep(900);
      for (let round = 0; ; round++) {
        for (let i = 1; i <= 5; i++) {
          show(i); await sleep(i === 5 ? 760 : 640);
          if (i === 1) { // the hammer taps once before it becomes the next tool
            strip.classList.add('tap'); await sleep(290);
            for (let s = 0; s < 9; s++) {
              const sp = document.createElement('i');
              sp.className = 'spark';
              sp.style.setProperty('--a', (-170 + Math.random() * 160).toFixed(0) + 'deg');
              sp.style.setProperty('--l', (40 + Math.random() * 110).toFixed(0) + 'px');
              ld.append(sp); setTimeout(() => sp.remove(), 700);
            }
            ld.classList.remove('hit'); void ld.offsetWidth; ld.classList.add('hit');
            await sleep(470); strip.classList.remove('tap'); ld.classList.remove('hit');
          }
        }
        if (fonts || LITE || round >= 2) break;
      }
      clearInterval(tick);
      ld.classList.add('out');
      await sleep(1180);
      reveal(); ld.classList.add('open');
      await sleep(900); ld.remove();
    })();
  })();

  // Headline follows the pointer: letters near it get heavier, lift and warm up.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const chs = $$('.ch', h1);
    let pts = [];
    let raf = 0;
    const measure = () => { pts = chs.map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 + scrollY]; }); };
    const paint = (x, y) => chs.forEach((c, i) => {
      const f = x === null ? 0 : Math.max(0, 1 - Math.hypot(pts[i][0] - x, pts[i][1] - y) / 240);
      c.style.setProperty('--f', (f * f * (3 - 2 * f)).toFixed(3));
    });
    h1.addEventListener('pointerenter', () => { if (!pts.length) measure(); });
    addEventListener('resize', () => { pts = []; });
    h1.addEventListener('pointermove', (e) => {
      if (!h1.classList.contains('ready') || !pts.length) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => paint(e.clientX, e.clientY + scrollY));
    });
    h1.addEventListener('pointerleave', () => { cancelAnimationFrame(raf); paint(null); });
  }

  // The sky photos sit under a sheet of water. A small height-field simulation
  // runs on the GPU: the pointer and clicks drop into it, the waves spread and
  // die out, and the photo is drawn through the surface, bent by the slopes and
  // lit where a wave faces the light.
  const VERT = 'attribute vec2 p; varying vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
  const SIM = `precision highp float;
varying vec2 uv; uniform sampler2D uState; uniform vec2 uTexel; uniform vec3 uDrop; uniform float uRadius, uAspect;
void main(){
  vec4 s = texture2D(uState, uv);
  float sum = texture2D(uState, uv + vec2(uTexel.x, 0.)).r + texture2D(uState, uv - vec2(uTexel.x, 0.)).r
            + texture2D(uState, uv + vec2(0., uTexel.y)).r + texture2D(uState, uv - vec2(0., uTexel.y)).r;
  float next = (sum * .5 - s.g) * .962;
  float d = length((uv - uDrop.xy) * vec2(uAspect, 1.));
  next += uDrop.z * (.5 - .5 * cos(3.14159 * max(0., 1. - d / uRadius)));
  gl_FragColor = vec4(next, s.r, 0., 1.);
}`;
  const DRAW = `precision highp float;
varying vec2 uv; uniform sampler2D uState, uTex; uniform vec2 uTexel, uRes, uImg; uniform float uIntro, uDim;
vec2 cover(vec2 q){ float rs = uRes.x / uRes.y, ri = uImg.x / uImg.y; vec2 s = rs > ri ? vec2(1., ri / rs) : vec2(rs / ri, 1.); return (q - .5) * s + .5; }
void main(){
  float dx = texture2D(uState, uv + vec2(uTexel.x, 0.)).r - texture2D(uState, uv - vec2(uTexel.x, 0.)).r;
  float dy = texture2D(uState, uv + vec2(0., uTexel.y)).r - texture2D(uState, uv - vec2(0., uTexel.y)).r;
  vec2 bend = vec2(dx, dy) * .42;
  vec2 q = cover(vec2(uv.x, 1. - uv.y) + vec2(bend.x, -bend.y));
  vec3 c = vec3(texture2D(uTex, q + bend * .12).r, texture2D(uTex, q).g, texture2D(uTex, q - bend * .12).b);
  vec3 n = normalize(vec3(-dx * 14., -dy * 14., 1.));
  float slope = length(vec2(dx, dy));
  vec3 mirror = texture2D(uTex, cover(vec2(uv.x, uv.y) + bend * 2.2)).rgb;
  c = mix(c, mirror * 1.1, clamp(slope * 5., 0., .3));
  float lit = dot(n, normalize(vec3(-.45, .62, .64)));
  c *= 1. - clamp((.64 - lit) * 2.2, 0., .3);
  c += pow(max(lit, 0.), 30.) * vec3(1., .88, .72) * 1.2;
  float y = 1. - uv.y;
  float scrim = mix(mix(.62, .28, smoothstep(0., .46, y)), .66, smoothstep(.46, 1., y));
  c = mix(c, vec3(.03, .047, .14), scrim * uDim);
  float open = smoothstep(0., .3, uIntro * 2.4 - length((uv - vec2(.5, .0)) * vec2(uRes.x / uRes.y, 1.)));
  c = mix(vec3(.039, .059, .173), c, open);
  gl_FragColor = vec4(c, 1.);
}`;
  const mountSky = (host, src, opt) => {
    let cv = $('canvas.scene', host);
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'scene'; cv.setAttribute('aria-hidden', 'true'); host.prepend(cv); }
    const gl = cv.getContext('webgl', { antialias: false, alpha: false });
    const bail = () => cv.remove();
    if (!gl) return bail();
    // a render target that can hold signed heights
    const hf = gl.getExtension('OES_texture_half_float');
    const fl = gl.getExtension('OES_texture_float');
    gl.getExtension('WEBGL_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    const lin = (t) => (t === gl.FLOAT ? gl.getExtension('OES_texture_float_linear') : gl.getExtension('OES_texture_half_float_linear'));
    const SW = 256, SH = 160;
    const target = (type) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      const f = lin(type) ? gl.LINEAR : gl.NEAREST;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SW, SH, 0, gl.RGBA, type, null);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      return ok ? { tex, fb } : null;
    };
    let type = hf ? hf.HALF_FLOAT_OES : null;
    let A = type && target(type);
    if (!A && fl) { type = gl.FLOAT; A = target(type); }
    if (!A) return bail();
    let B = target(type);
    const prog = (frag) => {
      const p = gl.createProgram();
      for (const [t, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(t); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
    };
    const sim = prog(SIM), drawP = prog(DRAW);
    if (!sim || !drawP) return bail();
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (p, n) => gl.getUniformLocation(p, n);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    const drops = [];
    let ready = false, seen = false, running = false, imgTex = null, iw = 1, ih = 1, lx = -1, ly = -1, lt = 0, calm = 0, opened = !opt.intro, lastRain = 0;
    const fit = () => { cv.width = Math.round(host.clientWidth * dpr); cv.height = Math.round(host.clientHeight * dpr); };
    const img = new Image();
    img.onload = () => {
      imgTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      iw = img.naturalWidth; ih = img.naturalHeight; ready = true; go();
    };
    img.src = src;
    const step = (drop) => {
      gl.useProgram(sim);
      gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb);
      gl.viewport(0, 0, SW, SH);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex);
      gl.uniform1i(U(sim, 'uState'), 0);
      gl.uniform2f(U(sim, 'uTexel'), 1 / SW, 1 / SH);
      gl.uniform1f(U(sim, 'uAspect'), cv.width / cv.height);
      gl.uniform3f(U(sim, 'uDrop'), drop ? drop[0] : -9, drop ? drop[1] : -9, drop ? drop[2] : 0);
      gl.uniform1f(U(sim, 'uRadius'), drop ? drop[3] : 0.01);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      [A, B] = [B, A];
    };
    // The water runs on its own clock: 120 steps a second whatever the screen's
    // refresh rate, so it moves the same on a 60 Hz laptop and a 240 Hz monitor.
    const STEP = 1000 / 120;
    let lastT = 0, slow = 0, owed = 0;
    const frame = (now) => {
      if (!ready || !seen) { running = false; lastT = 0; return; }
      const dt = lastT ? now - lastT : 16.7; lastT = now;
      owed = Math.min(owed + Math.min(dt, 100), STEP * 6);
      slow = dt > 40 && dt < 250 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 45) { running = false; document.documentElement.classList.add('lite'); return bail(); }
      let it = 1;
      if (opt.intro) {
        it = intro.at === null ? 0 : Math.min(1, (now - intro.at) / 2400);
        if (!opened && intro.at !== null) { opened = true; drops.push([0.5, 0.3, 0.5, 0.14]); }
      }
      // a stray drop now and then keeps the surface alive
      const had = drops.length;
      let did = 0;
      if (!still) while (owed >= STEP) { step(drops.shift()); owed -= STEP; did += 1; }
      calm = had ? 0 : calm + did; // rest only after a long flat spell, and wake fully on any touch
      gl.useProgram(drawP);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.uniform1i(U(drawP, 'uState'), 0); gl.uniform1i(U(drawP, 'uTex'), 1);
      gl.uniform2f(U(drawP, 'uTexel'), 1 / SW, 1 / SH);
      gl.uniform2f(U(drawP, 'uRes'), cv.width, cv.height);
      gl.uniform2f(U(drawP, 'uImg'), iw, ih);
      gl.uniform1f(U(drawP, 'uIntro'), still ? 1 : 1 - Math.pow(1 - it, 3));
      gl.uniform1f(U(drawP, 'uDim'), opt.dim);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (still || (calm > 840 && it >= 1)) { running = false; lastT = 0; return; }
      requestAnimationFrame(frame);
    };
    const go = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
    fit();
    addEventListener('resize', () => { fit(); go(); });
    const at = (e) => { const r = host.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; };
    host.addEventListener('pointermove', (e) => {
      const [x, y] = at(e);
      // Measured from the last drop, not the last event: a fast mouse reports
      // hundreds of tiny moves a second and none of them is big on its own.
      if (lx < 0) { lx = x; ly = y; lt = e.timeStamp; return; }
      const sp = Math.hypot(x - lx, y - ly);
      if (sp < 0.01 || drops.length > 5) return;
      const v = sp / Math.max(8, e.timeStamp - lt) * 16.7; // travel per 60 Hz frame
      lx = x; ly = y; lt = e.timeStamp;
      drops.push([x, y, Math.min(0.13, 0.045 + v * 1.6), 0.034]); go();
    });
    host.addEventListener('pointerleave', () => { lx = ly = -1; });
    host.addEventListener('pointerdown', (e) => { if (e.target.closest('form, button')) return; const [x, y] = at(e); drops.push([x, y, 0.32, 0.06]); go(); });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }).observe(host);
  };
  if (!LITE) {
    mountSky($('.open'), '/img/sky.jpg', { intro: true, dim: 1 });
    mountSky($('.foot'), '/img/sky2.jpg', { intro: false, dim: 1.25 });
  }

  // Cursor: a gooey blob. A head follows the pointer and a few smaller drops
  // trail behind it; a blur-and-threshold filter makes them melt into one
  // another. Over anything clickable the head flows out to that element's
  // shape, and small controls lean towards the pointer.
  if (!LITE && matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.body.insertAdjacentHTML('beforeend', '<svg class="goo-defs" width="0" height="0" aria-hidden="true"><filter id="goo"><feGaussianBlur in="SourceGraphic" stdDeviation="10"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -13"/></filter></svg>');
    const goo = Object.assign(document.createElement('div'), { className: 'goo' });
    const tag = Object.assign(document.createElement('div'), { className: 'goo-tag' });
    const SIZES = [30, 22, 16, 11, 7];
    const EASE = [0.34, 0.2, 0.14, 0.1, 0.075];
    const blobs = SIZES.map(() => { const b = document.createElement('i'); goo.append(b); return { el: b, x: -200, y: -200 }; });
    // a drop that stays behind on whatever the blob just let go of, so the goo
    // stretches between the two and then snaps
    const stay = document.createElement('i');
    goo.append(stay);
    let sx = 0, sy = 0, ss = 0, lastHit = null, lastBox = null;
    const pt = Object.assign(document.createElement('div'), { className: 'goo-pt' });
    let hvx = 0, hvy = 0, wv = 0, hv = 0;
    document.body.append(goo, tag, pt);
    document.documentElement.classList.add('has-cur');
    const WRAP = 'a, button, summary, .row-head, [data-pick]';
    const MAGNET = '.btn, .menu-btn, .top-book, .brand, .link, .submit';
    let mx = -200, my = -200, w = 30, h = 30, r = 15, held = null, shown = false, down = false;
    let pEl = null, pDirty = true;
    let mHit = null, mAt = 0, mBox = null, mText = null;
    let keep = null, keepAt = 0;
    const meta = new WeakMap();
    const range = document.createRange();
    const release = () => { if (held) { held.style.transform = ''; held = null; } };
    let live = false, moved = 0;
    const wake = () => { moved = performance.now(); pDirty = true; if (!live) { live = true; requestAnimationFrame(loop); } };
    addEventListener('scroll', () => { mAt = 0; wake(); }, { passive: true });
    addEventListener('pointermove', (e) => {
      mx = e.clientX; my = e.clientY; wake();
      if (!shown) { shown = true; blobs.forEach((b) => { b.x = mx; b.y = my; }); document.documentElement.classList.add('cur-on'); }
    }, { passive: true });
    addEventListener('pointerdown', () => { down = true; wake(); });
    addEventListener('pointerup', () => { down = false; wake(); });
    document.addEventListener('pointerleave', () => { document.documentElement.classList.remove('cur-on'); shown = false; release(); });
    let gT = 0; // eases by a fixed share per tick, so hold it near 60 ticks a second on faster screens
    const loop = (now) => {
      if (now - gT < 12) { requestAnimationFrame(loop); return; } gT = now;
      if (pDirty) { pEl = document.elementFromPoint(mx, my); pDirty = false; }
      const el = pEl && pEl.isConnected ? pEl : null;
      const field = el && el.closest('input, select, textarea');
      const hit = !field && el && el.closest(WRAP);
      const shot = el && el.closest('.reel figure');
      let tx = mx, ty = my, tw = 30, th = 30, tr = 15, text = '';
      if (shot) { tw = th = 96; tr = 48; text = shot.querySelector('figcaption').textContent; }
      else if (hit) {
        // Snap to what the eye reads as the item: a filled button keeps its own
        // box, anything else is measured by its text, then both get the same
        // even gap all round, scaled to the type size.
        let info = meta.get(hit);
        if (!info) {
          const cs = getComputedStyle(hit);
          info = { solid: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent', fs: parseFloat(cs.fontSize) || 16 };
          meta.set(hit, info);
        }
        const nowT = performance.now();
        if (hit !== mHit || nowT - mAt > 120) { mHit = hit; mAt = nowT; mBox = hit.getBoundingClientRect(); mText = null; if (!info.solid) { range.selectNodeContents(hit); mText = range.getBoundingClientRect(); } }
        let b = mBox;
        let cx = b.left + b.width / 2, cy = b.top + b.height / 2, bw0 = b.width, bh0 = b.height;
        if (mText) {
          const t = mText;
          if (t.width) { cx = t.left + t.width / 2; cy = t.top + t.height / 2; bw0 = t.width; bh0 = Math.min(t.height, info.fs * 1.02 * Math.max(1, Math.round(t.height / (info.fs * 1.3)))); }
        }
        if (bh0 < 260 && bw0 < innerWidth * 0.6) {
          const gap = info.solid ? 6 : Math.max(8, info.fs * 0.16);
          tx = cx; ty = cy;
          tw = bw0 + gap * (info.solid ? 2 : 3.2); th = bh0 + gap * 2; tr = Math.min(th / 2, info.solid ? 4 + gap : th * 0.32);
        } else { tw = th = 56; tr = 28; }
        const m = hit.closest(MAGNET);
        if (m !== held) release();
        if (m && b.width < 240) { held = m; m.style.transform = 'translate(' + ((mx - (b.left + b.width / 2)) * 0.2).toFixed(1) + 'px,' + ((my - (b.top + b.height / 2)) * 0.28).toFixed(1) + 'px)'; }
      }
      if (!hit) release();
      // Crossing the gap between two rows, the pointer is over nothing for a few
      // frames. Hold the last shape through that, so the blob glides from row to
      // row instead of collapsing to a dot and growing back.
      let on = hit;
      if (hit) { keep = [tx, ty, tw, th, tr]; keepAt = now; }
      else if (!shot && !field && keep && now - keepAt < 150) { [tx, ty, tw, th, tr] = keep; on = lastHit; }
      else keep = null;
      if (hit) { lastBox = mBox; }
      if (lastHit && on !== lastHit && lastBox) { sx = Math.min(lastBox.right - 12, Math.max(lastBox.left + 12, mx)); sy = lastBox.top + lastBox.height / 2; ss = Math.min(40, lastBox.height + 10); }
      lastHit = on;
      ss *= 0.9;
      stay.style.transform = 'translate3d(' + (sx - ss / 2).toFixed(1) + 'px,' + (sy - ss / 2).toFixed(1) + 'px,0)';
      stay.style.width = stay.style.height = (ss < 1 ? 0 : ss).toFixed(1) + 'px';
      if (down) { tw *= 0.8; th *= 0.8; }
      const head = blobs[0];
      // the head stretches a little along the way it is moving
      const vx = tx - head.x, vy = ty - head.y;
      const sp = Math.min(1, Math.hypot(vx, vy) / 120);
      wv = (wv + (tw - w) * 0.16) * 0.7; hv = (hv + (th - h) * 0.16) * 0.7; w = Math.max(4, w + wv); h = Math.max(4, h + hv); r += (tr - r) * 0.2;
      let px = tx, py = ty;
      blobs.forEach((b, i) => {
        if (!i) { // the head springs to its target; the tail always chases the real pointer
          const damp = on ? 0.5 : 0.66; // a wide bar settles on its row without bouncing past it
          hvx = (hvx + (tx - b.x) * 0.2) * damp; hvy = (hvy + (ty - b.y) * 0.2) * damp;
          b.x += hvx; b.y += hvy; px = mx; py = my;
        } else { b.x += (px - b.x) * (EASE[i] + 0.1); b.y += (py - b.y) * (EASE[i] + 0.1); px = b.x; py = b.y; }
        const bw = i ? SIZES[i] : w, bh = i ? SIZES[i] : h;
        // lean into the movement only while it is a small round drop; a wide bar that is still shrinking must not swing round
        const sq = i || on || shot || w > 46 || h > 46 ? '' : ' rotate(' + Math.atan2(vy, vx).toFixed(3) + 'rad) scale(' + (1 + sp * 0.5).toFixed(3) + ',' + (1 - sp * 0.28).toFixed(3) + ')';
        b.el.style.transform = 'translate3d(' + (b.x - bw / 2).toFixed(1) + 'px,' + (b.y - bh / 2).toFixed(1) + 'px,0)' + sq;
        if (!i) { b.el.style.width = bw.toFixed(1) + 'px'; b.el.style.height = bh.toFixed(1) + 'px'; b.el.style.borderRadius = r.toFixed(1) + 'px'; }
      });
      goo.classList.toggle('gone', Boolean(field));
      pt.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
      pt.classList.toggle('on', Boolean(hit) && !shot);
      tag.style.transform = 'translate3d(' + head.x.toFixed(1) + 'px,' + head.y.toFixed(1) + 'px,0) translate(-50%,-50%)';
      if (tag.textContent !== text) tag.textContent = text;
      tag.classList.toggle('on', Boolean(text));
      if (performance.now() - moved > 1600) { live = false; return; }
      requestAnimationFrame(loop);
    };
  }

  // Smooth scrolling for mouse wheels: the page eases towards where the wheel
  // asked it to go. Touch, trackpads' own momentum and keyboards stay native.
  if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    let target = scrollY, moving = false;
    const max = () => root.scrollHeight - innerHeight;
    let sT = 0;
    const step = (now) => {
      if (now - sT < 12) { requestAnimationFrame(step); return; } sT = now;
      const d = target - scrollY;
      if (Math.abs(d) < 0.6) { moving = false; return; }
      scrollTo(0, scrollY + d * 0.11);
      requestAnimationFrame(step);
    };
    const run = () => { if (!moving) { moving = true; requestAnimationFrame(step); } };
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || root.classList.contains('menu-open')) return;
      e.preventDefault();
      if (!moving) target = scrollY;
      target = Math.max(0, Math.min(max(), target + e.deltaY * (e.deltaMode === 1 ? 32 : 1)));
      run();
    }, { passive: false });
    addEventListener('scroll', () => { if (!moving) target = scrollY; }, { passive: true });
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      const to = link && link.getAttribute('href').length > 1 && document.querySelector(link.getAttribute('href'));
      if (!to) return;
      e.preventDefault();
      target = Math.max(0, Math.min(max(), to.getBoundingClientRect().top + scrollY - (to.id === 'book' ? 90 : 0)));
      run();
    });
  }

  // Header: clear over the hero, a solid strip once the page text starts,
  // and out of the way while scrolling down.
  const top = $('#top');
  let lastY = 0;
  const headState = () => {
    const y = scrollY;
    const past = y > 80;
    top.classList.toggle('solid', past);
    top.classList.toggle('away', past && y > lastY && !document.documentElement.classList.contains('menu-open'));
    lastY = y;
  };
  addEventListener('scroll', headState, { passive: true });
  headState();

  // Story: words light up as the paragraph moves up the screen.
  const big = $('#story-big');
  split(big, /(\s+)/, (word) => span('w', word));
  const words = $$('.w', big);
  const storyEl = $('#story');
  const scrub = () => {
    const r = storyEl.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.55 - r.top) / Math.max(1, r.height - innerHeight * 0.7)));
    const k = Math.round(p * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < k));
  };

  // Showreel: two rows drift in opposite directions and get pushed by scroll.
  const rows = $$('.reel-row');
  rows.forEach((r) => { const t = $('.reel-track', r); t.innerHTML += t.innerHTML; $$('figure', t).slice(t.children.length / 2).forEach((f) => f.setAttribute('aria-hidden', 'true')); });
  const reel = $('#reel');

  // The 24 weeks: the section locks in place and vertical scroll walks a
  // straight line sideways. The saffron line fills up to the "You" cursor, each
  // week's panel wakes as it reaches the cursor, and its skills light up.
  // Phones and weak devices get the plain week list.
  const lc = $('#lc');
  const flat = LITE || matchMedia('(max-width: 900px), (max-height: 560px)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches;
  lc.classList.toggle('flat', flat);
  const hzTrack = $('#hz-track'), hzFill = $('#hz-fill'), stops = $$('.hz-wk', hzTrack), chips = $$('#cv-skills li');
  const GOT = [2, 3, 4, 6, 8];
  // The week number is drawn, not typed, and there is only one of it. Each digit
  // is a single stroke. On a jump the strokes unfold and join end to end into ONE
  // arc that springs from the checkpoint being left to the checkpoint ahead, then
  // the arc folds down into the next number as that checkpoint arrives.
  const DIG = {
    0: 'M50 10 C 22 10, 12 38, 12 70 C 12 102, 22 130, 50 130 C 78 130, 88 102, 88 70 C 88 38, 78 10, 50 10',
    1: 'M20 36 L54 10 L54 130',
    2: 'M14 44 C 14 2, 86 2, 86 42 C 86 68, 48 90, 14 130 L 88 130',
    4: 'M70 130 L70 10 L12 96 L92 96',
    6: 'M78 22 C 58 2, 14 14, 14 80 C 14 142, 86 142, 86 92 C 86 50, 30 48, 16 84',
    8: 'M50 66 C 22 66, 22 10, 50 10 C 78 10, 78 66, 50 66 C 16 66, 16 130, 50 130 C 84 130, 84 66, 50 66',
  };
  const NP = 64, SVGNS = 'http://www.w3.org/2000/svg';
  const labels = stops.map((st) => $('.hz-num', st).textContent.trim());
  let ink = null, inkP = [], geo = null, arcFrom = 0, arcTo = 0, arcT0 = 0, arcOn = false;
  const digPts = {};
  if (!flat) {
    const probe = document.createElementNS(SVGNS, 'svg');
    probe.setAttribute('width', '0'); probe.setAttribute('height', '0'); probe.style.position = 'absolute';
    const pp = document.createElementNS(SVGNS, 'path'); probe.append(pp); document.body.append(probe);
    [...new Set(labels.join(''))].forEach((c) => { pp.setAttribute('d', DIG[c] || DIG[0]); const L = pp.getTotalLength(); digPts[c] = Array.from({ length: NP }, (_, i) => { const p = pp.getPointAtLength(L * i / (NP - 1)); return [p.x, p.y]; }); });
    probe.remove();
    // the typed numbers stay as invisible spacers so the layout and screen readers keep them
    stops.forEach((st, i) => { const el = $('.hz-num', st); el.setAttribute('aria-label', labels[i]); el.innerHTML = '<i class="hz-slot"></i>'; });
    ink = document.createElementNS(SVGNS, 'svg'); ink.setAttribute('class', 'hz-ink'); ink.setAttribute('aria-hidden', 'true');
    hzTrack.append(ink);
  }
  const arcGeo = () => {
    const o = ink.getBoundingClientRect();
    geo = stops.map((st) => { const r = $('.hz-slot', st).getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, s: r.height / 140 }; });
  };
  const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep: no kink at either end
  // one digit of week w, as points in track space
  const numPt = (w, d, n) => { const g = geo[w], p = digPts[labels[w][d]][n]; return [g.x + (d * 104 + p[0]) * g.s, g.y + p[1] * g.s]; };
  // The strokes of the number open out and join into ONE arc that reaches from the
  // checkpoint being left to the one ahead, then the arc closes down into the next
  // number. The change travels along the stroke as a soft wave, and the line is
  // drawn as a curve through its points so it never shows a corner.
  // Everything is a pure function of one number, pos: 0 is the first checkpoint, 1 the
  // second, 1.5 is mid-air between the second and third. Nothing runs on a clock, so a fast
  // scroll just moves pos through several checkpoints, and scrolling back plays the same
  // film in reverse.
  // The number is set in the site's own typeface, on an SVG path. At a checkpoint the
  // path under it is flat. Between checkpoints the path is one arc, and the number rides
  // it: it lifts, leans into the curve, opens up a little in the air, becomes the next
  // number at the top and lands flat. A thin line of the arc trails behind it.
  let arcEls = null, arcW = [], arcSeg = -1, arcLen = 0;
  const arcBuild = () => {
    const cs = getComputedStyle($('.hz-num', stops[0]));
    ink.innerHTML = '<path id="hz-arc" fill="none"/><path class="hz-trail" fill="none"/><text><textPath href="#hz-arc"></textPath></text><text><textPath href="#hz-arc"></textPath></text>';
    const tx = $$('text', ink), tp = $$('textPath', ink);
    tx.forEach((x) => { x.style.fontFamily = cs.fontFamily; x.style.fontWeight = cs.fontWeight; x.style.fontSize = cs.fontSize; x.style.letterSpacing = cs.letterSpacing; });
    arcEls = { path: $('#hz-arc', ink), trail: $('.hz-trail', ink), tx, tp, fs: parseFloat(cs.fontSize) };
    arcW = labels.map((l) => { tp[0].textContent = l; return tx[0].getComputedTextLength(); });
    arcSeg = -1;
  };
  const arcDraw = (pos) => {
    if (!ink) return;
    if (!geo) { arcGeo(); arcBuild(); }
    const i = Math.max(0, Math.min(stops.length - 2, Math.floor(pos))), t = Math.max(0, Math.min(1, pos - i)), E = arcEls;
    if (i !== arcSeg) {
      arcSeg = i;
      const A = geo[i], B = geo[i + 1], y = A.y + 134 * A.s, x0 = A.x, xa = A.x + arcW[i], x1 = B.x, xb = B.x + arcW[i + 1], mid = (xa + x1) / 2, top = y - E.fs * 0.4, c = (x1 - xa) * 0.22;
      const d = 'M' + x0 + ' ' + y + 'L' + xa + ' ' + y + 'C' + (xa + c) + ' ' + y + ' ' + (mid - c) + ' ' + top + ' ' + mid + ' ' + top + 'C' + (mid + c) + ' ' + top + ' ' + (x1 - c) + ' ' + y + ' ' + x1 + ' ' + y;
      // The number is set a little wider in the air than when it was measured, and text on a path
      // drops any digit that does not fit. So the path runs on past the landing spot (the trail does not),
      // and the travel is still measured to the landing spot.
      E.trail.setAttribute('d', d + 'L' + xb + ' ' + y);
      E.path.setAttribute('d', d + 'L' + (xb + E.fs * 2) + ' ' + y);
      arcLen = E.trail.getTotalLength();
      E.tp[0].textContent = labels[i]; E.tp[1].textContent = labels[i + 1];
    }
    const k = ease(t), air = Math.sin(Math.PI * k), off = k * (arcLen - arcW[i + 1]), mix = ease(Math.max(0, Math.min(1, (t - 0.38) / 0.24)));
    E.tp[0].setAttribute('startOffset', off.toFixed(1)); E.tp[1].setAttribute('startOffset', off.toFixed(1));
    E.tx[0].style.opacity = (1 - mix).toFixed(3); E.tx[1].style.opacity = mix.toFixed(3);
    const sp = (parseFloat(E.tx[0].style.letterSpacing) || 0);
    E.tp[0].style.letterSpacing = E.tp[1].style.letterSpacing = (air * E.fs * 0.06).toFixed(2) + 'px';
    const tail = air * arcLen * 0.3;
    E.trail.style.strokeDasharray = tail.toFixed(1) + ' ' + (arcLen + 10).toFixed(1);
    E.trail.style.strokeDashoffset = (-(Math.max(0, off - tail))).toFixed(1);
    E.trail.style.opacity = air.toFixed(3);
  };
  let cvWeek = -1, cvMile = -1, cP = 0, cTo = 0, cOn = false, hzSpan = 0, hzW = 1, hzStep = -1;
  let hzPos = null, hzVel = 0, hzOn = false, hzLast = 0;
  const hzMeasure = () => { hzSpan = stops[stops.length - 1].offsetLeft - stops[0].offsetLeft; hzW = hzTrack.scrollWidth; const you = $('#cv-dot'); you.style.top = (hzTrack.offsetTop + $('.hz-line', hzTrack).offsetTop) + 'px'; you.style.left = (hzTrack.offsetLeft + stops[0].offsetLeft) + 'px'; };
  const hzRender = (pos) => {
    const off = pos * hzSpan / (stops.length - 1);
    hzTrack.style.setProperty('--off', off.toFixed(1));
    hzFill.style.transform = 'scaleX(' + ((stops[0].offsetLeft + off) / hzW).toFixed(4) + ')';
    arcDraw(pos);
    const i = Math.max(0, Math.min(stops.length - 2, Math.floor(pos)));
    const wa = Number(stops[i].dataset.w), wb = Number(stops[i + 1].dataset.w);
    const week = Math.round(wa + (wb - wa) * ease(Math.max(0, Math.min(1, pos - i))));
    if (week !== cvWeek) { cvWeek = week; $('#cv-n').textContent = pad(week); $('#cv-tag').textContent = 'Week ' + pad(week); }
    const m = Math.max(0, Math.min(stops.length - 1, Math.round(pos)));
    if (m !== cvMile) {
      cvMile = m;
      stops.forEach((st, k) => { st.classList.toggle('on', k <= m); st.classList.toggle('now', k === m); });
      chips.forEach((c, k) => c.classList.toggle('got', k < GOT[m])); $('#cv-k').textContent = GOT[m];
      lc.classList.toggle('done', m === stops.length - 1);
    }
  };
  // a critically damped spring carries pos to the checkpoint: it starts gently, never overshoots, and
  // takes a change of target in its stride without restarting anything
  const hzTick = (now) => {
    const dt = Math.min(0.032, (now - hzLast) / 1000 || 0.016), W = 4.2; hzLast = now;
    hzVel += (-2 * W * hzVel - W * W * (hzPos - hzStep)) * dt;
    hzPos += hzVel * dt;
    if (Math.abs(hzPos - hzStep) < 0.0006 && Math.abs(hzVel) < 0.004) { hzPos = hzStep; hzVel = 0; hzOn = false; hzRender(hzPos); return; }
    hzRender(hzPos);
    requestAnimationFrame(hzTick);
  };
  const curve = (p) => {
    if (!hzSpan) hzMeasure();
    const step = Math.round(p * (stops.length - 1));   // one jump per checkpoint
    if (step === hzStep && hzPos !== null) return;
    hzStep = step;
    if (hzPos === null) { hzPos = step; hzVel = 0; hzRender(hzPos); return; }
    if (!hzOn) { hzOn = true; hzLast = performance.now(); requestAnimationFrame(hzTick); }
  };
  addEventListener('resize', () => { hzSpan = 0; hzPos = null; geo = null; arcSeg = -1; cvMile = -1; if (!flat) curve(cP); });
  let cT = 0;
  const cLoop = (now) => {
    if (now - cT < 12) { requestAnimationFrame(cLoop); return; } cT = now;
    cP += (cTo - cP) * 0.1; curve(cP);
    if (Math.abs(cTo - cP) < 0.0008) { cOn = false; return; }
    requestAnimationFrame(cLoop);
  };
  if (!flat) curve(0);
  const push = () => {
    const r = reel.getBoundingClientRect();
    const p = (innerHeight - r.top) / (innerHeight + r.height);
    if (p < 0 || p > 1) return;
    rows.forEach((row) => { row.style.transform = 'translate3d(' + (p - 0.5) * -260 * Number(row.dataset.dir) + 'px,0,0)'; });
    if (flat) return;
    const q = lc.getBoundingClientRect();
    cTo = Math.max(0, Math.min(1, -q.top / Math.max(1, q.height - innerHeight)));
    if (!cOn && Math.abs(cTo - cP) > 0.0008) { cOn = true; requestAnimationFrame(cLoop); }
  };
  const onScroll = () => { scrub(); push(); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  // Full page menu.
  const menu = $('#menu');
  const menuBtn = $('#menu-btn');
  const setMenu = (open) => {
    document.documentElement.classList.toggle('menu-open', open);
    menu.inert = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  menuBtn.addEventListener('click', () => setMenu(menu.inert));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.inert) { setMenu(false); menuBtn.focus(); } });


  // Blocks marked .io rise as they come into view. If the observer never
  // fires (a background tab), everything is shown after a moment anyway.
  // Mark what should arrive on scroll, with a small stagger between siblings.
  [['.head h2', 'io-line'], ['.reel-head h2', 'io-line'], ['.reel-head p', 'io'], ['.wk > li', 'io'], ['.week > li', 'io'], ['.faq details', 'io'],
    ['.fee', 'io'], ['.doubts > *', 'io'], ['.facts-strip .facts > div', 'io'], ['.foot-cta', 'io-line'], ['.note', 'io']].forEach(([sel, cls]) => {
    $$(sel).forEach((el) => { el.classList.add('io', cls); el.style.setProperty('--d', [...el.parentElement.children].indexOf(el) % 8); });
  });
  if ('IntersectionObserver' in window) {
    document.documentElement.classList.add('can-io');
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
    $$('.io').forEach((el) => io.observe(el));
  }

  let tracks = [];
  try { tracks = (await (await fetch('/api/tracks')).json()).tracks; } catch { tracks = []; }
  const upfront = (t) => Math.round(t.fee * 0.9 / 100) * 100;

  // FAQ: answers open and close with the row growing, the text sliding up into
  // place, and only one answer open at a time.
  const faqs = $$('.faq details');
  const faqSet = (d, open) => {
    if (d._a) d._a.cancel();
    const body = d.querySelector('div'), from = d.offsetHeight;
    if (open) d.open = true;
    const sum = d.querySelector('summary').offsetHeight;
    const to = open ? sum + body.offsetHeight : sum;
    d.classList.toggle('is-open', open);
    d.style.overflow = 'hidden';
    const a = d._a = d.animate({ height: [from + 'px', to + 'px'] }, { duration: open ? 620 : 460, easing: 'cubic-bezier(.3, 0, .1, 1)' });
    if (open) body.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)', delay: 80, fill: 'backwards' });
    else body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then((x) => x.cancel(), () => {});
    a.onfinish = () => { if (!open) d.open = false; d.style.overflow = ''; d._a = null; };
  };
  faqs.forEach((d) => d.querySelector('summary').addEventListener('click', (e) => {
    if (!d.animate) return;
    e.preventDefault();
    const open = !d.classList.contains('is-open');
    if (open) faqs.forEach((o) => { if (o !== d && o.classList.contains('is-open')) faqSet(o, false); });
    faqSet(d, open);
  }));

  // ---------- course index ----------
  const list = $('#course-list');
  list.innerHTML = tracks.map((t, i) => `
    <article class="row" data-id="${t.id}">
      <button class="row-head g" type="button" aria-expanded="false" aria-controls="rb-${t.id}">
        <span>${pad(i + 1)}</span>
        <span>${esc(t.name)}</span>
        <span>${t.weeks} weeks</span>
        <span>${inr(t.monthly)} / month</span>
        <span aria-hidden="true">+</span>
      </button>
      <div class="row-body" id="rb-${t.id}"><div class="row-in"><div class="row-grid g">
        <p class="blurb">${esc(t.blurb)}</p>
        <div class="col-a">
          <p class="lab">You build</p>
          ${t.builds.map((b) => `<p>${esc(b)}</p>`).join('')}
        </div>
        <div class="col-b">
          <p class="lab">Tools</p>
          <p>${esc(t.stack)}</p>
          <p class="lab">Level</p>
          <p>${esc(t.level)}</p>
          <p class="lab">Fee</p>
          <p>${inr(t.monthly)} × ${t.months} months, or ${inr(upfront(t))} once</p>
        </div>
        <div class="cta">
          <a class="btn" href="#book" data-pick="${t.id}">Book free class</a>
          <a class="link" href="tel:+912264233269">Ask Neha on a call</a>
        </div>
      </div></div></div>
    </article>`).join('');

  const setRow = (row, open) => {
    row.classList.toggle('open', open);
    $('.row-head', row).setAttribute('aria-expanded', String(open));
    $('.row-body', row).inert = !open;
  };
  $$('.row', list).forEach((r) => setRow(r, false));
  list.addEventListener('click', (e) => {
    const head = e.target.closest('.row-head');
    if (!head) return;
    const row = head.parentElement;
    const willOpen = !row.classList.contains('open');
    $$('.row.open', list).forEach((r) => setRow(r, false));
    setRow(row, willOpen);
  });

  // ---------- fees table ----------
  const feeList = $('#fee-list');
  if (feeList) feeList.innerHTML = `
    <div class="fee fee-head g"><span></span><span>Track</span><span>Monthly</span><span>Pay once, 10% off</span></div>` +
    tracks.map((t, i) => `
    <div class="fee g"><span>${pad(i + 1)}</span><span>${esc(t.name)}</span><span>${inr(t.monthly)} × ${t.months}</span><span>${inr(upfront(t))}</span></div>`).join('');

  // ---------- booking form ----------
  const form = $('#lead-form');
  const select = $('#f-track');
  select.insertAdjacentHTML('beforeend', tracks.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join(''));
  // Custom select. The native <select> stays in the form (hidden) as the value
  // holder; this is the visible, styled control with full keyboard support.
  const pick = document.createElement('div');
  pick.className = 'pick';
  pick.innerHTML = '<button type="button" class="pick-btn" id="f-track-btn" aria-haspopup="listbox" aria-expanded="false"><span class="pick-val">Select a track</span><i aria-hidden="true"></i></button><ul class="pick-list" role="listbox" tabindex="-1">' +
    tracks.map((t, i) => '<li role="option" id="pick-' + i + '" data-v="' + t.id + '" style="--i:' + i + '"><b>' + pad(i + 1) + '</b><span>' + esc(t.name) + '</span></li>').join('') + '</ul>';
  select.hidden = true; select.after(pick);
  const pBtn = $('.pick-btn', pick), pList = $('.pick-list', pick), pOpts = $$('li', pList), pVal = $('.pick-val', pick);
  let pAt = -1;
  const pSync = () => {
    const t = tracks.find((x) => x.id === select.value);
    pVal.textContent = t ? t.name : 'Select a track';
    pick.classList.toggle('has', Boolean(t));
    pOpts.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.v === select.value)));
  };
  const pMark = (i) => { pAt = (i + pOpts.length) % pOpts.length; pOpts.forEach((o, k) => o.classList.toggle('at', k === pAt)); pList.setAttribute('aria-activedescendant', pOpts[pAt].id); pOpts[pAt].scrollIntoView({ block: 'nearest' }); };
  const pOpen = (on) => {
    if (on === pick.classList.contains('is-open')) return;
    if (on) { const r = pBtn.getBoundingClientRect(); pick.classList.toggle('up', r.bottom + Math.min(320, pOpts.length * 46 + 12) > innerHeight - 8); pMark(Math.max(0, pOpts.findIndex((o) => o.dataset.v === select.value))); }
    pick.classList.toggle('is-open', on); pBtn.setAttribute('aria-expanded', String(on));
  };
  const pChoose = (i) => { select.value = pOpts[i].dataset.v; select.dispatchEvent(new Event('change', { bubbles: true })); select.dispatchEvent(new Event('input', { bubbles: true })); pOpen(false); pBtn.focus(); };
  select.addEventListener('change', pSync);
  pBtn.addEventListener('click', () => pOpen(!pick.classList.contains('is-open')));
  pOpts.forEach((o, i) => { o.addEventListener('click', () => pChoose(i)); o.addEventListener('pointermove', () => { if (pAt !== i) pMark(i); }); });
  pBtn.addEventListener('keydown', (e) => {
    const open = pick.classList.contains('is-open');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) pOpen(true); else pMark(pAt + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pChoose(pAt); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); pOpen(false); }
    else if (e.key === 'Tab') pOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) { const k = pOpts.findIndex((o) => o.textContent.slice(2).toLowerCase().startsWith(e.key.toLowerCase())); if (k >= 0) { if (!open) pOpen(true); pMark(k); } }
  });
  document.addEventListener('pointerdown', (e) => { if (!pick.contains(e.target)) pOpen(false); });
  const pLab = $('label[for="f-track"]'); if (pLab) { pLab.htmlFor = 'f-track-btn'; }
  pSync();

  // "Book free class" from a track pre-selects it.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-pick]');
    if (!a) return;
    select.value = a.dataset.pick; pSync();
    showError('track', '');
    setTimeout(() => $('#f-name').focus({ preventScroll: true }), 450);
  });

  const digits = (s) => s.replace(/\D/g, '');
  form.phone.addEventListener('input', () => {
    const d = digits(form.phone.value).replace(/^(91|0)(?=\d{10})/, '').slice(0, 10);
    form.phone.value = d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
  });

  const rules = {
    name: () => (form.name.value.trim().length >= 2 ? '' : 'Enter your name.'),
    phone: () => (/^[6-9]\d{9}$/.test(digits(form.phone.value)) ? '' : 'Enter a 10-digit mobile number.'),
    track: () => (form.track.value ? '' : 'Select a track.'),
  };
  function showError(k, msg) {
    const p = $(`.err[data-for="${k}"]`, form);
    if (p) p.textContent = msg;
  }
  form.addEventListener('input', (e) => {
    const k = e.target.name;
    if (rules[k] && $(`.err[data-for="${k}"]`, form)?.textContent) showError(k, rules[k]());
  });

  const status = $('.form-status', form);
  const button = $('.submit', form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    status.textContent = '';
    let first = null;
    for (const [k, rule] of Object.entries(rules)) {
      const m = rule();
      showError(k, m);
      if (m && !first) first = k;
    }
    if (first) { form[first]?.focus?.(); return; }

    // The form says to call Neha and that she may call back; submitting is the consent.
    const payload = {
      name: form.name.value.trim(), phone: digits(form.phone.value), track: form.track.value,
      level: 'new', language: 'hinglish', consent: true,
      source: new URLSearchParams(location.search).get('utm_source') || 'website',
    };
    button.disabled = true;
    button.textContent = 'Booking';
    try {
      const res = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not book. Try again.');
      const firstName = esc(payload.name.split(/\s+/)[0]);
      const t = tracks.find((x) => x.id === payload.track);
      // The person rings Neha: a call-back from Kipps can take long, so the page does not promise one.
      $('#booked-line').innerHTML = `Your seat for <b>${esc(t ? t.name : 'the free class')}</b> is held. Call Neha on <b>+91 22 6423 3269</b> to confirm it.`;
      $('#preview-text').innerHTML = `Namaste <span class="fill">${firstName}</span>! Kaarigar se Neha.\nShe asks what you want to build, how much you have coded and when you want to start. About two minutes.`;
      form.hidden = true;
      $('#booked').hidden = false;
    } catch (err) {
      status.textContent = err.message;
      button.disabled = false;
      button.textContent = 'Claim free slot';
    }
  });

  wireWa();
})();
