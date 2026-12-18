/* The week's timeline: a thin stepped line joining the step dots, dashed out to the last faded dot. */
(() => {
  const svg = document.getElementById('thread');
  if (!svg) return;
  const NS = 'http://www.w3.org/2000/svg';
  const line = document.createElementNS(NS, 'path'), tail = document.createElementNS(NS, 'path');
  line.setAttribute('class', 'steps-line'); tail.setAttribute('class', 'steps-tail');
  svg.append(line, tail);

  function draw() {
    const W = document.documentElement.clientWidth, H = document.documentElement.scrollHeight;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    line.setAttribute('d', ''); tail.setAttribute('d', '');
    if (innerWidth < 900) return;
    const dots = [...document.querySelectorAll('.step-dot')].map((n) => {
      const r = n.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + scrollY + r.height / 2 };
    });
    if (dots.length < 3) return;
    const f = (n) => n.toFixed(1), c = 12;
    const leg = (a, b) => {
      if (Math.abs(a.y - b.y) < 2 * c) return `L${f(b.x)} ${f(b.y)}`;
      const x = b.x - 60, up = b.y < a.y ? -1 : 1;
      return `L${f(x - c)} ${f(a.y)}Q${f(x)} ${f(a.y)} ${f(x)} ${f(a.y + up * c)}L${f(x)} ${f(b.y - up * c)}Q${f(x)} ${f(b.y)} ${f(x + c)} ${f(b.y)}L${f(b.x)} ${f(b.y)}`;
    };
    const solid = dots.slice(0, -1), ghost = dots[dots.length - 1];
    let d = `M${f(solid[0].x)} ${f(solid[0].y)}`;
    for (let i = 1; i < solid.length; i++) d += leg(solid[i - 1], solid[i]);
    line.setAttribute('d', d);
    const last = solid[solid.length - 1];
    tail.setAttribute('d', `M${f(last.x)} ${f(last.y)}L${f(ghost.x)} ${f(ghost.y)}`);
  }

  let t = 0;
  const redraw = () => { clearTimeout(t); t = setTimeout(draw, 60); };
  addEventListener('resize', redraw);
  addEventListener('load', draw);
  document.fonts?.ready.then(draw);
  new ResizeObserver(redraw).observe(document.querySelector('main'));
  draw();
})();
