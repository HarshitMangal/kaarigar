// Login: roll number + 4 digit pass, the same two things the voice agent asks for.
(() => {
  const $ = (s) => document.querySelector(s);
  const form = $('#step-roll');
  const roll = $('#roll');
  const pass = $('#pass');
  const err = $('#wa-err');
  const go = $('#go');
  const digits = (s) => s.replace(/\D/g, '');

  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  // The admissions number and, on a demo server, the seeded students.
  fetch('/api/auth/whatsapp').then((r) => r.json()).then((d) => {
    if (d.voice) $('#call').href = 'tel:+' + d.voice;
    const list = d.demo || [];
    $('#demo').hidden = !list.length;
    for (const [n, s] of list.entries()) {
      const li = document.createElement('li');
      li.style.setProperty('--n', n);
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<b></b><span></span><i></i>';
      b.children[0].textContent = s.roll;
      b.children[1].textContent = s.name;
      // Demo students are made up, so their pass is shown: the same roll and pass work on a call with Neha.
      b.children[2].textContent = (s.pass ? 'Pass ' + s.pass + ' \u00b7 ' : '') + s.track + ', week ' + s.week;
      b.addEventListener('click', async () => { b.disabled = true; const r = await post('/api/auth/demo', { roll: s.roll }); if (r.ok) location.href = '/app'; else { b.disabled = false; err.textContent = r.data.error || 'Could not open the demo.'; } });
      li.appendChild(b);
      $('#demo-list').appendChild(li);
    }
  }).catch(() => {});

  // "KG-1003" or "kg 1003" is fine: only the digits are sent.
  for (const el of [roll, pass]) el.addEventListener('input', () => {
    if (el === pass) el.value = digits(el.value).slice(0, 4);
    err.textContent = '';
    el.closest('.field').classList.remove('invalid');
  });

  let busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const r = digits(roll.value);
    const bad = !r ? roll : pass.value.length !== 4 ? pass : null;
    if (bad) {
      err.textContent = bad === roll ? 'Enter your roll number.' : 'Enter your 4 digit pass.';
      bad.closest('.field').classList.add('invalid');
      bad.focus();
      return;
    }
    busy = true;
    go.disabled = true;
    go.textContent = 'Checking...';
    const res = await post('/api/auth/roll', { roll: r, pass: pass.value }).catch(() => ({ ok: false, data: {} }));
    if (res.ok) { go.textContent = 'Logged in'; location.href = '/app'; return; }
    busy = false;
    go.disabled = false;
    go.textContent = 'Log in';
    err.textContent = res.data.error || 'Could not log in. Try again.';
    pass.value = '';
    pass.focus();
  });
})();
