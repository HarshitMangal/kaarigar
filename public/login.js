// Login: phone -> WhatsApp code -> session.
(() => {
  const $ = (s) => document.querySelector(s);
  const stepPhone = $('#step-phone');
  const stepCode = $('#step-code');
  const phoneIn = $('#phone');
  const otpBox = $('#otp');
  const boxes = [...otpBox.querySelectorAll('input')];
  const psBody = $('#ps-body');
  let phone = '';
  let timer = null;

  // Text motion: every heading is cut into words that rise out of their own line.
  let wi = 0;
  const words = (el) => {
    const parts = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    parts.forEach((word, i) => {
      const w = document.createElement('span'); w.className = 'w';
      const c = document.createElement('span'); c.className = 'c'; c.textContent = word; c.style.setProperty('--i', wi++);
      w.appendChild(c);
      el.append(w, i < parts.length - 1 ? ' ' : '');
    });
  };
  document.querySelectorAll('.auth-title').forEach((t) => { wi = 0; words(t); });
  wi = 0;
  document.querySelectorAll('.side-line > span').forEach(words);
  // Show a step again with its entrance replayed, without the page-load delay.
  const show = (on, off) => { off.hidden = true; on.classList.add('again'); on.hidden = false; };

  // WhatsApp link login: one message out, one link back.
  const stepWa = $('#step-wa');
  const stepWait = $('#step-wait');
  fetch('/api/auth/whatsapp').then((r) => r.json()).then((d) => {
    if (d.url) { $('#wa-go').href = d.url; $('#wa-again').href = d.url; }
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
      b.children[2].textContent = s.track + ', week ' + s.week;
      b.addEventListener('click', async () => { b.disabled = true; const r = await post('/api/auth/demo', { roll: s.roll }); if (r.ok) location.href = '/app'; else { b.disabled = false; $('#wa-err').textContent = r.data.error || 'Could not open the demo.'; } });
      li.appendChild(b);
      $('#demo-list').appendChild(li);
    }
  }).catch(() => {});
  if (new URLSearchParams(location.search).get('link') === 'bad') {
    $('#wa-err').textContent = 'That login link has expired or was already used. Ask for a new one.';
    history.replaceState(null, '', '/login');
  }
  $('#wa-go').addEventListener('click', () => {
    setTimeout(() => { show(stepWait, stepWa); $('#wa-err').textContent = ''; }, 400);
    const w = $('#ps-wait');
    if (w) w.textContent = 'Waiting for your link';
  });
  $('#wa-back').addEventListener('click', () => show(stepWa, stepWait));
  // The link may open in another tab. When this one is looked at again, move on if we are logged in.
  const arrived = () => { if (!document.hidden) fetch('/api/me').then((r) => { if (r.ok) location.href = '/app'; }).catch(() => {}); };
  document.addEventListener('visibilitychange', arrived);
  addEventListener('focus', arrived);

  const digits = (s) => s.replace(/\D/g, '');
  const pretty = (d) => `+91 ${d.slice(0, 5)} ${d.slice(5)}`;

  phoneIn.addEventListener('input', () => {
    const d = digits(phoneIn.value).replace(/^(91|0)(?=\d{10})/, '').slice(0, 10);
    phoneIn.value = d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
    $('#phone-err').textContent = '';
    phoneIn.closest('.field').classList.remove('invalid');
  });

  async function post(url, body) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  // The phone on the right shows the WhatsApp message as it would arrive.
  function showCodeOnPhone(code) {
    psBody.querySelectorAll('.code-msg, .ps-wait').forEach((n) => n.remove());
    const p = document.createElement('p');
    p.className = 'b bot code-msg';
    const shown = code ? `${code.slice(0, 3)} ${code.slice(3)}` : '••• •••';
    p.innerHTML = `Your Kaarigar login code is<span class="big">${shown}</span><small>Valid for 5 minutes. Do not share it with anyone.</small><i>now</i>`;
    psBody.appendChild(p);
  }

  function startResendTimer(sec) {
    const btn = $('#resend');
    const label = $('#resend-in');
    btn.disabled = true;
    clearInterval(timer);
    let left = sec;
    label.textContent = `in ${left}s`;
    timer = setInterval(() => {
      left -= 1;
      label.textContent = left > 0 ? `in ${left}s` : '';
      if (left <= 0) { clearInterval(timer); btn.disabled = false; }
    }, 1000);
  }

  async function sendCode() {
    const btn = $('#send');
    btn.disabled = true;
    btn.textContent = 'Sending...';
    const r = await post('/api/auth/otp', { phone });
    btn.disabled = false;
    btn.textContent = 'Send code';
    if (!r.ok) {
      if (stepCode.hidden) {
        $('#phone-err').textContent = r.data.error || 'Could not send the code.';
        phoneIn.closest('.field').classList.add('invalid');
      } else {
        $('#code-err').textContent = r.data.error || 'Could not send the code.';
      }
      if (r.data.retryIn) startResendTimer(r.data.retryIn);
      return false;
    }
    $('#dev-note').hidden = !r.data.devCode;
    showCodeOnPhone(r.data.devCode);
    startResendTimer(30);
    return true;
  }

  stepPhone.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = digits(phoneIn.value);
    if (!/^[6-9]\d{9}$/.test(d)) {
      $('#phone-err').textContent = 'Enter a 10-digit Indian mobile number.';
      phoneIn.closest('.field').classList.add('invalid');
      phoneIn.focus();
      return;
    }
    phone = d;
    if (!(await sendCode())) return;
    $('#sent-to').textContent = pretty(d);
    show(stepCode, stepPhone);
    boxes.forEach((b) => { b.value = ''; b.classList.remove('filled'); });
    boxes[0].focus();
  });

  $('#change').addEventListener('click', () => {
    show(stepPhone, stepCode);
    $('#code-err').textContent = '';
    phoneIn.focus();
  });

  $('#resend').addEventListener('click', async () => {
    $('#code-err').textContent = '';
    if (await sendCode()) boxes[0].focus();
  });

  // OTP boxes: type, paste, backspace and arrows behave like one field.
  const code = () => boxes.map((b) => b.value).join('');
  function fillFrom(i, str) {
    const ds = digits(str).split('');
    let k = i;
    for (const d of ds) { if (k >= boxes.length) break; boxes[k].value = d; k += 1; }
    boxes.forEach((b) => b.classList.toggle('filled', Boolean(b.value)));
    (boxes[Math.min(k, boxes.length - 1)]).focus();
    if (code().length === 6) stepCode.requestSubmit();
  }
  boxes.forEach((b, i) => {
    b.addEventListener('input', () => {
      const v = b.value;
      b.value = '';
      otpBox.classList.remove('bad');
      $('#code-err').textContent = '';
      if (v) fillFrom(i, v); else b.classList.remove('filled');
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !b.value && i > 0) { boxes[i - 1].value = ''; boxes[i - 1].classList.remove('filled'); boxes[i - 1].focus(); e.preventDefault(); }
      if (e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
      if (e.key === 'ArrowRight' && i < 5) boxes[i + 1].focus();
    });
    b.addEventListener('paste', (e) => { e.preventDefault(); fillFrom(i, e.clipboardData.getData('text')); });
    b.addEventListener('focus', () => b.select());
  });

  let verifying = false;
  stepCode.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (verifying) return;
    const c = code();
    if (c.length !== 6) { $('#code-err').textContent = 'Enter all 6 digits.'; return; }
    verifying = true;
    const btn = $('#verify');
    btn.disabled = true;
    btn.textContent = 'Checking...';
    const r = await post('/api/auth/verify', { phone, code: c });
    verifying = false;
    if (r.ok) {
      otpBox.classList.add('good');
      btn.textContent = 'Logged in';
      location.href = '/app';
      return;
    }
    btn.disabled = false;
    btn.textContent = 'Log in';
    otpBox.classList.add('bad');
    $('#code-err').textContent = r.data.error || 'That did not work.';
    boxes.forEach((b) => { b.value = ''; b.classList.remove('filled'); });
    boxes[0].focus();
  });
})();
