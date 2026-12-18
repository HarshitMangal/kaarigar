// Student dashboard. One page: a rail, the day's work hung on the thread, and a side panel.
(async () => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => 'Rs ' + Number(n).toLocaleString('en-IN');
  const flow = $('#flow'), panel = $('#panel');

  const res = await fetch('/api/me', { cache: 'no-store' });
  if (res.status === 401) { location.href = '/login'; return; }
  const me = await res.json();

  const wa = (text) => `https://wa.me/${me.whatsapp}?text=${encodeURIComponent(text)}`;
  const waLink = (text, label, cls = 'link') => `<a class="${cls}" href="${wa(text)}" target="_blank" rel="noopener">${label}</a>`;
  const first = (me.name || '').split(' ')[0];
  const enrolled = me.status === 'enrolled';
  const dot = '<i class="dot"></i>';

  $('#user-line').innerHTML = esc(me.name || 'New student') + (enrolled ? ` ${dot} Batch ${esc(me.batch)}` : '');
  $('#logout').addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    location.href = '/';
  });

  const toastEl = $('#toast');
  let toastT;
  const toast = (msg) => { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (toastEl.hidden = true), 3200); };

  const fmt = (iso, opts) => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...opts }).format(new Date(iso));
  const due = (d) => fmt(d + 'T12:00:00+05:30', { day: 'numeric', month: 'short' });
  const dayKey = (d) => fmt(d, { weekday: 'short' });

  function startsIn(iso) {
    const ms = new Date(iso) - Date.now();
    if (ms <= 0) return 'Live now';
    const h = Math.floor(ms / 3.6e6), m = Math.floor((ms % 3.6e6) / 6e4);
    if (h >= 24) return `On ${fmt(iso, { weekday: 'long', day: 'numeric', month: 'short' })}`;
    return h ? `Starts in ${h} hour${h > 1 ? 's' : ''}${m ? ' ' + m + ' min' : ''}` : `Starts in ${m} min`;
  }
  const classTitle = () => {
    const ms = new Date(me.nextClass) - Date.now();
    const today = dayKey(me.nextClass) === dayKey(new Date());
    return ms <= 0 ? 'Your class is live' : today ? 'Live class at 8 PM' : `Live class ${fmt(me.nextClass, { weekday: 'long' })}, 8 PM`;
  };

  const TAG = { done: ['Completed', ''], 'in review': ['In review', ''], open: ['Open', 'warm'] };
  const tag = (a) => { const [label, cls] = TAG[a.status] || [a.status, '']; return `<span class="tag ${cls}">${esc(label)}${a.status === 'done' && a.note ? ` ${dot} ${esc(a.note)}` : ''}</span>`; };

  const shut = new Set(JSON.parse(localStorage.getItem('kg-shut') || '[]'));
  const slug = (label) => label.replace(/<[^>]+>/g, '').trim().toLowerCase().replace(/\s+\d+$/, '').replace(/[^a-z]+/g, '-');
  const sec = (label, body, i) => {
    const k = slug(label);
    if (i === 0) return `<section class="sec lead-sec" style="--i:0"><h2 class="label">${label}</h2>${body}</section>`;
    const closed = shut.has(k);
    return `<section class="sec${closed ? ' shut' : ''}" data-k="${k}" style="--i:${i}"><h2 class="label"><button class="fold" type="button" aria-expanded="${!closed}"><span>${label}</span><i aria-hidden="true"></i></button></h2><div class="sec-body"><div>${body}</div></div></section>`;
  };
  const page = (...parts) => parts.filter(Boolean).map(([label, body], i) => sec(label, body, i)).join('');

  // ---------- shared pieces ----------
  // The first thing on the page is the next thing to do: when, what, one button.
  const today = () => ['Next up', `
    <p class="when"><span id="countdown">${startsIn(me.nextClass)}</span></p>
    <h1>${classTitle()}</h1>
    <p class="lead">${esc(me.thisWeek[0])}</p>
    <p class="meta">8 - 10 PM ${dot} Mentor: ${esc(me.mentor)} ${dot} The link also comes on WhatsApp</p>
    <div class="btn-row"><button class="btn" type="button" data-join>Join class</button>${waLink('Pichli class ki recording bhejo', 'Last recording')}</div>`];

  // Then whatever is waiting on the student, most urgent first, each with its one action.
  const needs = () => {
    const f = me.fees;
    const items = me.assignments.filter((x) => x.status === 'open').map((x) => ({ at: x.due, kind: 'Assignment', title: x.title, meta: 'Due ' + due(x.due), act: '<a class="link" href="#assignments">Open</a>' }));
    if (f.nextAmount) items.push({ at: f.nextDue, kind: 'Fees', title: inr(f.nextAmount), meta: 'Due ' + due(f.nextDue) + ' ' + dot + ' instalment ' + (f.paidCount + 1) + ' of ' + f.instalments, act: waLink(`Mujhe instalment ${f.paidCount + 1} (${inr(f.nextAmount)}) ka payment link bhejo`, 'Get payment link') });
    items.sort((p, q) => String(p.at).localeCompare(String(q.at)));
    const waiting = me.assignments.filter((x) => x.status === 'in review').length;
    return ['Needs you' + (items.length ? ` <b class="n">${items.length}</b>` : ''), items.length
      ? `<ul class="todo">${items.map((x) => `<li><span class="kind">${x.kind}</span><strong>${esc(x.title)}</strong><span class="meta">${x.meta}</span>${x.act}</li>`).join('')}</ul>${waiting ? `<p class="empty">${waiting} more with your mentor for review. Nothing to do there.</p>` : ''}`
      : '<p class="empty">Nothing is waiting on you. Enjoy the evening.</p>'];
  };

  const week = () => {
    const next = dayKey(me.nextClass);
    const rows = ['Mon', 'Wed', 'Fri'].map((d, i) => ({ d, what: /^assignment/i.test(me.thisWeek[i] || '') ? me.thisWeek[i] : `Live class: ${me.thisWeek[i] || 'Practice and review'}`, at: '8:00 PM' + (d === next ? ` ${dot} Next` : '') }));
    const open = me.assignments.find((a) => a.status === 'open');
    if (open) rows.push({ d: dayKey(open.due + 'T12:00:00+05:30'), what: `Assignment due: ${open.title}`, at: '11:59 PM' });
    return ['This week', `<ul class="rows">${rows.map((r) => `<li class="${/Next/.test(r.at) ? 'next' : ''}"><span class="what"><span class="day">${r.d}</span><i></i>${esc(r.what)}</span><span class="side">${r.at}</span></li>`).join('')}</ul>`];
  };

  const work = (list) => ['Your work', list.length
    ? `<ul class="rows">${list.map((a) => `<li><span class="what">${esc(a.title)}<small>due ${due(a.due)}</small></span>${tag(a)}</li>`).join('')}</ul>`
    : '<p class="empty">Nothing due. Enjoy the evening.</p>'];

  const fees = () => {
    const f = me.fees;
    return ['Fees', f.nextAmount
      ? `<div class="pair"><span>${inr(f.nextAmount)} due ${due(f.nextDue)}</span><a class="link" href="#fees">View payment schedule</a></div>`
      : `<div class="pair"><span>Paid in full. Thank you.</span><a class="link" href="#fees">View payment schedule</a></div>`];
  };

  const asks = (items) => `<section><h2 class="label">Ask on WhatsApp</h2><div class="asks">${items.map(([q, label, hint]) => `<a href="${wa(q)}" target="_blank" rel="noopener">${label}<span>${hint}</span></a>`).join('')}</div></section>`;

  const enrolledPanel = () => `
    <section><h2 class="label">Progress</h2>
      <p class="big"><b>${me.week}</b><span>of ${me.track.weeks} weeks</span></p>
      <p>${esc(me.track.name)} ${dot} Batch ${esc(me.batch)}</p>
      <div class="bar"><i style="width:${Math.round(me.week / me.track.weeks * 100)}%"></i></div>
    </section>
    <section><h2 class="label">Mentor review</h2>
      <p class="sub">Last review</p>
      <blockquote>“${esc(me.lastReview)}”</blockquote>
      <p class="meta">${esc(me.mentor)}, Mentor</p>
    </section>
    ${asks([['Aaj ki class ka link bhejo', 'Class link', '10 min before'], ['Mujhe ek doubt hai, error paste kar raha hoon', 'A doubt', 'paste the error'], ['Mujhe batch change karna hai', 'Switch batch', 'to a counsellor']])}`;

  // ---------- enrolled views ----------
  const ENROLLED = {
    home: { title: 'Home', render: () => page(today(), needs(), week(), work(me.assignments.slice(0, 3))) },
    classes: { title: 'Classes', render: () => page(today(), week(), ['Schedule', `<ul class="rows">
        <li><span class="what">Live classes</span><span class="side">Mon, Wed, Fri ${dot} 8 - 10 PM</span></li>
        <li><span class="what">1:1 code review</span><span class="side">Saturday</span></li>
        <li><span class="what">Recordings</span><span class="side">Up within an hour</span></li></ul>`]) },
    assignments: { title: 'Assignments', render: () => page(['Assignments', `<h1>${me.assignments.filter((a) => a.status !== 'done').length} to finish</h1><p class="lead">Push to GitHub. ${esc(me.mentor)} reviews it by Saturday.</p>`], work(me.assignments)) },
    fees: { title: 'Fees', render: () => {
      const f = me.fees;
      return page(['Fees', f.nextAmount
        ? `<h1>${inr(f.nextAmount)} due ${due(f.nextDue)}</h1><p class="lead">Instalment ${f.paidCount + 1} of ${f.instalments}</p><div class="btn-row">${waLink(`Mujhe instalment ${f.paidCount + 1} (${inr(f.nextAmount)}) ka payment link bhejo`, 'Get payment link', 'btn')}</div>`
        : `<h1>Paid in full</h1><p class="lead">${inr(f.total)}. Thank you.</p>`],
      ['Payment schedule', `<ul class="rows">
        <li><span class="what">Course fee</span><span class="side">${inr(f.total)}</span></li>
        <li><span class="what">Paid so far</span><span class="side">${inr(f.paid)}</span></li>
        <li><span class="what">Remaining</span><span class="side">${inr(f.total - f.paid)}</span></li>
        <li><span class="what">Instalments paid</span><span class="side">${f.paidCount} of ${f.instalments}</span></li></ul>`],
      ['Need a different plan?', `<div class="pair"><span>A counsellor handles plan changes, not the bot.</span>${waLink('Fees ke baare mein counsellor se baat karni hai', 'Talk to a counsellor')}</div>`]);
    } },
    doubts: { title: 'Doubts', render: () => page(['Doubts', `<h1>Ask ${esc(me.mentor.split(' ')[0])} on WhatsApp</h1><p class="lead">Paste the error. You get an answer in Hinglish, usually within the hour.</p><div class="btn-row">${waLink('Mujhe ek doubt hai', 'Ask a doubt', 'btn')}</div>`],
      ['Quick asks', `<ul class="rows">
        <li><span class="what">Has my assignment been reviewed?</span>${waLink('Mera assignment review hua?', 'Ask')}</li>
        <li><span class="what">Send the last class recording</span>${waLink('Pichli class ki recording bhejo', 'Ask')}</li>
        <li><span class="what">I want to switch batch</span>${waLink('Mujhe batch change karna hai', 'Ask')}</li></ul>`]) },
  };

  // ---------- applicant views: booked a class or logged in, not enrolled yet ----------
  const t = me.track;
  const APPLICANT = {
    home: { title: 'Home', render: () => page(
      ['Today', `<h1>Free class, Saturday 11 AM</h1><p class="lead">Write and run your first program, live with a batch.</p><p class="meta">90 minutes ${dot} The link comes on WhatsApp an hour before</p><div class="btn-row">${waLink('Mujhe Saturday ki free class ka reminder bhejo', 'Remind me on WhatsApp', 'btn')}</div>`],
      ['Your steps', `<ul class="rows">
        <li><span class="what">Account created</span><span class="tag">Done</span></li>
        <li><span class="what">Attend a free class</span><span class="tag warm">Now</span></li>
        <li><span class="what">Pick a plan and enrol</span><span class="side">Next</span></li>
        <li><span class="what">Start on ${esc(me.cohort.start)}</span><span class="side">${esc(me.cohort.time)}</span></li></ul>`],
      ['Your course', t
        ? `<div class="pair"><span>${esc(t.name)} ${dot} ${t.weeks} weeks</span><a class="link" href="#courses">Change</a></div>`
        : `<div class="pair"><span>You have not picked one yet.</span><a class="link" href="#courses">See courses</a></div>`],
      t && ['Fees', `<div class="pair"><span>${inr(t.monthly)} a month for ${t.months} months</span>${waLink(`Mujhe ${t.name} mein enrol karna hai`, 'Enrol on WhatsApp')}</div>`]) },
    courses: { title: 'Courses', render: () => page(['Courses', '<h1>Pick your track</h1><p class="lead">Every track: 3 live classes a week, weekly code review, a mentor on WhatsApp.</p>'], ['All tracks', '<ul class="rows" id="course-rows"><li><span class="what">Loading</span></li></ul>']) },
  };
  const applicantPanel = () => `
    <section><h2 class="label">Next cohort</h2>
      <p class="sub">Starts ${esc(me.cohort.start)}</p>
      <p>${esc(me.cohort.time)}</p>
      <p class="meta">${me.cohort.seats} seats</p>
    </section>
    ${asks([['Mere liye kaunsa course sahi rahega?', 'Which course?', 'tell it your level'], ['Fees aur EMI options batao', 'Fees and EMI', 'all options'], ['Scholarship test kab hai?', 'Scholarship', 'up to 50% off'], ['Kya main job ke saath kar sakta hoon?', 'With a job?', '8 - 10 PM']])}`;

  async function fillCourses() {
    const box = $('#course-rows');
    if (!box) return;
    const { tracks } = await (await fetch('/api/tracks')).json();
    box.innerHTML = tracks.map((c) => `<li><span class="what">${esc(c.name)}<small>${c.weeks} weeks ${dot} ${inr(c.monthly)} a month</small></span>${t && t.id === c.id ? '<span class="tag warm">Your pick</span>' : waLink(`Mujhe ${c.name} course ke baare mein jaanna hai`, 'Ask')}</li>`).join('');
  }

  const ICON = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', classes: 'M4 5h16v11H4z M10 8.5l5 2.5-5 2.5z M8 20h8', assignments: 'M6 3h9l4 4v14H6z M9 13l2.5 2.5L15.5 11',
    fees: 'M7 5h10 M7 9h10 M7 5c6 0 6 8 0 8l7 7', doubts: 'M4 5h16v11H10l-5 4v-4H4z', courses: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  };
  // the rail folds to icons, and remembers
  const railBtn = document.createElement('button');
  railBtn.type = 'button'; railBtn.className = 'rail-fold'; railBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>';
  const setSlim = (on) => { document.body.classList.toggle('slim', on); railBtn.setAttribute('aria-label', on ? 'Expand menu' : 'Collapse menu'); railBtn.title = on ? 'Expand menu' : 'Collapse menu'; localStorage.setItem('kg-slim', on ? '1' : ''); };
  $('.rail .logo').after(railBtn);
  railBtn.addEventListener('click', () => setSlim(!document.body.classList.contains('slim')));
  setSlim(localStorage.getItem('kg-slim') === '1');

  // ---------- routing ----------
  const views = enrolled ? ENROLLED : APPLICANT;
  panel.innerHTML = enrolled ? enrolledPanel() : applicantPanel();
  let tick;
  function route() {
    const key = views[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
    const openCount = enrolled ? me.assignments.filter((a) => a.status !== 'done').length : 0;
    const item = (k) => `<a href="#${k}" title="${views[k].title}" ${k === key ? 'aria-current="page"' : ''}><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k] || ICON.home}"/></svg><span>${views[k].title}</span>${k === 'assignments' && openCount ? `<b class="count">${openCount}</b>` : ''}</a>`;
    const groups = enrolled ? [['Learn', ['home', 'classes', 'assignments']], ['Account', ['fees']], ['Help', ['doubts']]] : [['Start', ['home', 'courses']]];
    $('#rail-nav').innerHTML = groups.map(([name, keys]) => `<div class="rail-g"><p class="rail-h">${name}</p>${keys.filter((k) => views[k]).map(item).join('')}</div>`).join('');
    document.title = `${views[key].title} - Kaarigar`;
    flow.innerHTML = views[key].render();
    scrollTo(0, 0);
    if (key === 'courses') fillCourses();
    clearInterval(tick);
    if ($('#countdown')) tick = setInterval(() => { const c = $('#countdown'); if (c) c.textContent = startsIn(me.nextClass); }, 30000);
  }

  flow.addEventListener('click', (e) => {
    if (!e.target.closest('[data-join]')) return;
    const ms = new Date(me.nextClass) - Date.now();
    toast(ms > 10 * 60 * 1000 ? 'The class link opens 10 minutes before 8 PM. We also send it on WhatsApp.' : 'Opening the class...');
  });

  flow.addEventListener('click', (e) => {
    const b = e.target.closest('.fold');
    if (!b) return;
    const sc = b.closest('.sec'), closed = sc.classList.toggle('shut');
    b.setAttribute('aria-expanded', String(!closed));
    closed ? shut.add(sc.dataset.k) : shut.delete(sc.dataset.k);
    localStorage.setItem('kg-shut', JSON.stringify([...shut]));
  });

  addEventListener('hashchange', route);
  route();
})();
