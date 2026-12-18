// Impact reveal. The panel is dark. A small ring closes on one point, like a
// click, and the photo bursts out of it: a flash, a thin shock ring racing
// outward, the image arriving as fine pixels of itself that sharpen behind the
// ring, and a slight zoom that settles. The host gets --r / --ox / --oy so its
// text can be clipped to the same circle and appear with the image. A click on
// the finished photo sends a smaller burst. Nothing runs between bursts except
// a soft pixel dot under the pointer.
(() => {
  const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FRAG = `precision highp float;
uniform sampler2D uTex; uniform vec2 uRes, uImg, uOrigin, uMouse;
uniform float uT, uP, uCell, uReveal, uHover, uZoom, uClick, uReach, uBand;
vec2 cover(vec2 px){
  px = uOrigin + (px - uOrigin) / uZoom;
  vec2 uv = px / uRes; float ra = uRes.x / uRes.y, ia = uImg.x / uImg.y;
  vec2 s = ra > ia ? vec2(1., ia / ra) : vec2(ra / ia, 1.);
  uv = (uv - .5) * s + .5; return vec2(uv.x, 1. - uv.y);
}
vec3 mosaic(vec2 px, float size){ return texture2D(uTex, cover((floor(px / size) + .5) * size)).rgb; }
void main(){
  vec2 fp = gl_FragCoord.xy;
  float front = uT * uReach;
  float live = 1. - uP;                                   // 1 at the moment of impact, 0 when the burst is over
  // depth: the wave is a raised ring. Its slope bends the picture like a lens,
  // lifts the pixels riding it, and takes light on one side and shadow on the other.
  vec2 dir = normalize(fp - uOrigin + .0001);
  float wide = uCell * 20.;
  float x = (length(fp - uOrigin) - front) / wide;
  float crest = exp(-x * x) * live * step(.0001, uT);
  float slope = -2. * x * crest;
  if (uReveal > .5) crest += .5 * exp(-pow((length(fp - uOrigin) - front * .66) / wide, 2.)) * live;   // echo
  float amp = uReveal > .5 ? .3 : .22;
  vec2 px = fp - dir * slope * wide * .55 * amp;                // refraction through the swell
  px = uOrigin + (px - uOrigin) / (1. + crest * .1 * amp);      // the crest magnifies what is under it
  float fine = uCell * 2.;
  vec2 bc = (floor(px / fine) + .5) * fine;
  float dist = length(fp - uOrigin);
  float k = (front - length(bc - uOrigin)) / uBand;     // <0 not reached, 0..1 resolving, >1 done
  float kk = clamp(k, 0., 1.);
  float shade = mix(.5, .82, smoothstep(0., .45, px.y / uRes.y)) * mix(1., .72, smoothstep(.6, 1., px.y / uRes.y));
  float q = uReveal > .5 ? crest * .9 : 1. - kk;
  float h = uReveal > .5 && uHover > .01 ? smoothstep(0., 1., clamp(1. - length(bc - uMouse) / (uCell * 46. * uHover), 0., 1.)) : 0.;
  q = max(q, h * .9);
  float size = q > .77 ? uCell * 6. : q > .52 ? uCell * 4. : q > .27 ? uCell * 2. : uCell;
  vec3 c = texture2D(uTex, cover(q > .02 ? (floor(px / size) + .5) * size : px)).rgb;
  float fresh = uReveal > .5 ? crest * .55 : smoothstep(0., .22, k) * (1. - smoothstep(.22, .8, k)) * .3;
  fresh += h * h * .5;
  c = c * (1. + fresh * 1.9) + vec3(1., .55, .2) * fresh * .45;
  c *= shade;
  // lit from the upper left; the far side of the swell falls into shadow
  float lit = dot(dir, normalize(vec2(-.6, .8))) * slope;
  c *= 1. + lit * 1.1 * amp;
  c *= 1. - .38 * amp * exp(-pow(x + 1.5, 2.)) * live * step(.0001, uT);
  c += vec3(1., .9, .75) * pow(max(lit, 0.), 3.) * 1.4 * amp;
  if (uReveal < .5) c = mix(vec3(.039, .059, .172), c, smoothstep(-.05, .3, k));
  // the shock ring, thin and hot, just ahead of the image
  float halo = exp(-pow((dist - front) / (uCell * (uReveal > .5 ? 14. : 34.)), 2.)) * live * live * smoothstep(0., .12, uP);
  c += vec3(1., .72, .42) * halo * (uReveal > .5 ? .5 : .2);
  // the flash at the point of impact
  float bloom = uReveal > .5 ? exp(-uP * 4.) * step(.0001, uP) : smoothstep(0., .22, uP) * live * live * live;
  c += vec3(1., .78, .5) * bloom * exp(-dist / (uCell * 12. + front * .45)) * (uReveal > .5 ? .9 : .95);
  c += vec3(1., .95, .85) * bloom * exp(-dist / (uCell * 4. + front * .08)) * (uReveal > .5 ? .8 : .7);
  // before the burst: a ring closing on the point, then a spark
  if (uClick >= 0.) {
    float rc = mix(uCell * 26., uCell * 2., uClick * uClick);
    c += vec3(1., .78, .5) * exp(-pow((dist - rc) / (uCell * 1.1), 2.)) * smoothstep(0., .25, uClick) * .9;
    c += vec3(1., .9, .7) * exp(-dist / (uCell * 3.)) * uClick * uClick;
  }
  gl_FragColor = vec4(c, 1.);
}`;
  window.kPixels = (host, src) => {
    const nav = navigator;
    if ((nav.hardwareConcurrency || 8) <= 2 || (nav.deviceMemory || 8) <= 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const cv = document.createElement('canvas');
    cv.className = 'scene';
    cv.setAttribute('aria-hidden', 'true');
    const gl = cv.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [t, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(prog, s); }
    gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    host.classList.add('px');
    const root = document.documentElement;
    root.classList.add('fx');
    const shock = { remove() {} };
    setTimeout(() => root.classList.add('hit'), 2500);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(prog, n);
    const dpr = 1; // the picture is soft pixels; the browser scales the canvas up for free
    const cell = Math.max(2, Math.round(2 * dpr));
    const band = cell * 34;
    gl.uniform1f(U('uCell'), cell); gl.uniform1f(U('uBand'), band);
    const loc = {}; const UU = (n) => loc[n] || (loc[n] = gl.getUniformLocation(prog, n));
    let iw = 1, ih = 1, start = 0, revealed = 0, ox = 0, oy = 0, running = false, dur = 1300, cue = 0, reach = 1;
    let prev = 0, waving = false, hov = 0, hovTo = 0, hx = 0, hy = 0, tx = 0, ty = 0;
    const fit = () => { cv.width = Math.round(host.clientWidth * dpr); cv.height = Math.round(host.clientHeight * dpr); gl.viewport(0, 0, cv.width, cv.height); };
    const expo = (t) => (1 - Math.pow(2, -9 * t)) / (1 - Math.pow(2, -9));
    const draw = (p, click) => {
      const e = revealed ? 1 - Math.pow(1 - p, 2.6) : 1 - Math.pow(1 - Math.pow(p, 1.9), 2.6);
      gl.uniform2f(UU('uRes'), cv.width, cv.height);
      gl.uniform2f(UU('uImg'), iw, ih);
      gl.uniform2f(UU('uOrigin'), ox, oy);
      gl.uniform2f(UU('uMouse'), hx * dpr, cv.height - hy * dpr);
      gl.uniform1f(UU('uReach'), reach);
      gl.uniform1f(UU('uReveal'), revealed);
      gl.uniform1f(UU('uT'), e);
      gl.uniform1f(UU('uP'), p);
      gl.uniform1f(UU('uClick'), click);
      gl.uniform1f(UU('uHover'), hov);
      gl.uniform1f(UU('uZoom'), 1 + (revealed ? 0 : 0.14) * (1 - e) * (p > 0 ? 1 : 0) + (revealed ? 0 : 0));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // the text is clipped to the part of the circle where the photo is already sharp
    };
    // one loop for the burst and the hover dot; it stops when both are still
    const frame = (now) => {
      let p = 1, click = -1;
      if (waving) {
        if (!start) start = now;
        const el = now - start;
        if (el < cue) { p = 0; click = el / cue; }
        else { p = Math.min(1, (el - cue) / dur); if (p >= 1) { waving = false; revealed = 1; host.classList.add('lit'); root.classList.add('lit'); shock.remove(); } }
      }
      // eased by elapsed time, so the hover dot moves the same at 60 Hz and 240 Hz
      const fr = Math.min(3, (prev ? now - prev : 16.7) / 16.7); prev = now;
      const k1 = 1 - Math.pow(0.91, fr), k2 = 1 - Math.pow(0.8, fr);
      hov += (hovTo - hov) * k1; hx += (tx - hx) * k2; hy += (ty - hy) * k2;
      draw(p, click);
      const still = !waving && Math.abs(hovTo - hov) < 0.004 && Math.abs(tx - hx) + Math.abs(ty - hy) < 0.3;
      if (still && hovTo === 0) hov = 0;
      if (still) { running = false; prev = 0; if (hov === 0) draw(1, -1); return; }
      requestAnimationFrame(frame);
    };
    const go = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
    const burst = (x, y, ms, lead) => {
      ox = x * dpr; oy = cv.height - y * dpr; dur = ms; cue = lead;
      reach = Math.hypot(Math.max(ox, cv.width - ox), Math.max(oy, cv.height - oy)) + band * 1.15;
      if (!revealed) root.classList.add('hit');
      start = 0; waving = true; go();
    };
    const local = (e) => { const r = host.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    host.addEventListener('pointermove', (e) => { if (!cv.isConnected) return; [tx, ty] = local(e); if (hovTo === 0 && hov < 0.02) { hx = tx; hy = ty; } hovTo = 1; go(); });
    host.addEventListener('pointerleave', () => { hovTo = 0; go(); });
    host.addEventListener('pointerdown', (e) => { if (!cv.isConnected || !revealed) return; const [x, y] = local(e); burst(x, y, 1900, 0); });
    const fail = () => { host.classList.remove('px'); host.classList.add('nofx'); root.classList.remove('fx'); };
    const ready = (pic, w, h) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, pic);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      iw = w; ih = h;
      host.prepend(cv); fit(); draw(0, -1);
      // two idle frames so the upload is finished before anything moves
      requestAnimationFrame(() => requestAnimationFrame(() => burst(host.clientWidth * 0.5, host.clientHeight * 0.46, 3400, 0)));
    };
    const viaImg = () => { const img = new Image(); img.onload = () => ready(img, img.naturalWidth, img.naturalHeight); img.onerror = fail; img.src = src; };
    if (window.createImageBitmap && window.fetch) {
      fetch(src).then((r) => r.blob()).then((bl) => createImageBitmap(bl, { resizeWidth: 1440, resizeQuality: 'medium' })).then((bm) => ready(bm, bm.width, bm.height)).catch(viaImg);
    } else viaImg();
    // a click also nudges the text: each line is pushed away from the point as the ring passes, then settles
    const lines = [...host.querySelectorAll('.side-line > span, .side-steps li, .side-msg')];
    host.addEventListener('pointerdown', (e) => {
      if (!revealed || !host.animate) return;
      for (const el of lines) {
        const r = el.getBoundingClientRect();
        const dx = r.left + r.width / 2 - e.clientX, dy = r.top + r.height / 2 - e.clientY, d = Math.hypot(dx, dy) || 1;
        const push = Math.max(4, 22 - d * 0.03);
        el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + (dx / d * push).toFixed(1) + 'px,' + (dy / d * push).toFixed(1) + 'px) skewX(' + (dx / d * -3).toFixed(1) + 'deg)', opacity: .72, offset: .22 }, { transform: 'none', opacity: 1 }],
          { duration: 1500, delay: d * 1.1, easing: 'cubic-bezier(.3, 1.5, .4, 1)' });
      }
    });
    addEventListener('resize', () => { if (cv.isConnected) { fit(); if (!waving) draw(1, -1); } });
    return true;
  };
})();
