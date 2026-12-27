// Mental check (PDI-modeled): 24 self-rated statements in four areas, scored to a 0–100 index, saved by date
(() => {
  const CATS = [
    { key: 'focus', name: 'Focus & Routine', action: 'Lack of presence and preparation. Use a "Decision Box" (choose club, target, shot behind the ball) and an "Execution Box" (step in and swing, no new thoughts) on the range and the course.' },
    { key: 'confidence', name: 'Confidence & Belief', action: 'Playing defensively or fixing the swing mid-round. Practice target-only visual drills and ban mechanical thoughts on the course.' },
    { key: 'composure', name: 'Composure & Emotional Control', action: 'Emotional reactions are draining energy. Use the "10-Yard Rule": disappointed for 10 yards after a shot, then the club goes in the bag and the shot is done.' },
    { key: 'resilience', name: 'Resilience & Drive', action: 'Early errors set the tone for the day. Play "Scramble & Save" practice: drop balls in tough spots and try to save par from each.' },
  ];
  const Q = [
    ['focus', 'Pre-shot routine discipline', 'I execute my exact pre-shot routine (practice swing, visualization, target selection) on every shot, however the round is going.'],
    ['focus', 'Clear target selection', 'Before addressing the ball, I commit to a very specific target (a branch, a spot on the green, a patch of fairway), not just "that direction."'],
    ['focus', 'Staying in the present', 'I play one shot at a time and don\'t think about my final score, previous holes or future shots while over the ball.'],
    ['focus', 'Recovery from distractions', 'When a noise, a moving cart, a playing partner or a delay interrupts me, I back off, reset and restart my routine without rushing.'],
    ['focus', 'Full commitment', 'I fully decide on club, target and shot type before stepping in, with no doubt or second-guessing once I start the swing.'],
    ['focus', 'Post-shot routine', 'I have a set point (cleaning the club, putting it in the bag) where I put the shot behind me before walking forward.'],
    ['confidence', 'Swing and stroke trust', 'On tournament days I trust the swing and stroke I brought instead of tinkering with mechanics mid-round.'],
    ['confidence', 'Commitment over fear', 'Facing water, deep bunkers or out of bounds, I focus on where I want the ball to go, not what I want to avoid.'],
    ['confidence', 'Pressure comfort', 'I see first-tee nerves, pressure or a crowd as energy that helps me, not something that hurts me.'],
    ['confidence', 'Constructive self-talk', 'My thoughts during a round are encouraging and coaching, not self-critical or defeated.'],
    ['confidence', 'Decisive to a target', 'When the situation calls for it, I hit shots decisively without steering or playing timidly.'],
    ['confidence', 'Self-reliance', 'I take full ownership of my strategy and decisions instead of looking to my coach, parents or caddie for approval or to blame.'],
    ['composure', 'Post-error neutrality', 'After a bad shot I accept it right away, with no outward anger (throwing clubs, slamming the bag, pouting).'],
    ['composure', 'Bad-break acceptance', 'After an unlucky bounce, a bad lie or a lip-out, I stay level and focus on the next playable shot.'],
    ['composure', 'Preventing big numbers', 'After a bogey or double, I stay calm and make smart, disciplined choices on the next hole instead of taking reckless risks.'],
    ['composure', 'Body language and tempo', 'I keep positive body language (head up, relaxed shoulders, steady walking pace) even when my score isn\'t what I want.'],
    ['composure', 'Calm after missed putts', 'If I miss a short or important putt, I tap in calmly and walk to the next tee with neutral energy.'],
    ['composure', 'Emotional separation', 'My score doesn\'t define who I am or how my family, coach or friends value me.'],
    ['resilience', 'Fighting for every shot', 'When I don\'t have my best game, I still scramble for the lowest possible score instead of giving up.'],
    ['resilience', 'Recovery mindset', 'When a round starts badly (say +4 after 3 holes), I keep grinding instead of letting it spiral.'],
    ['resilience', 'Purposeful practice', 'In practice I use games, targets and scoring drills that add pressure, not aimless ball-hitting.'],
    ['resilience', 'Post-round reflection', 'After tournament rounds I review what went well and what needs work with curiosity, without ignoring mistakes or getting down on myself.'],
    ['resilience', 'Practice ownership', 'I practice on my own without needing my parents or coach to make me go.'],
    ['resilience', 'Long-term perspective', 'I see bad rounds as lessons and setbacks as steps toward becoming a better player.'],
  ];
  const SCALE = ['', '1 · Never / rarely', '2 · Seldom (~25%)', '3 · Sometimes (~50%)', '4 · Usually (~75%)', '5 · Always / almost always'];
  const TIERS = [
    [85, 'Elite Competitor', 'Routines are automatic, emotions disciplined, and performance holds up under pressure. Focus: keep the edge and fine-tune pre-shot tempo.'],
    [70, 'Solid / Emerging', 'Good foundation with specific gaps: plays well when things go well, but 1–2 mental lapses per round. Focus: tighter pre-shot commitment and emotional recovery drills.'],
    [50, 'Developing', 'Score depends on mood and mechanics; routines drop off when tired or frustrated. Focus: a mandatory 10-second post-shot recovery boundary.'],
    [0, 'Foundation Building', 'The mental game is the main obstacle to scoring right now. Focus: a basic pre-shot box routine, positive self-talk and non-negotiable body-language goals.'],
  ];
  // PDI scorecard: Index = (Total ÷ 120) × 100
  const indexOf = (total) => Math.round((total / 120) * 100);
  const tierOf = (ix) => TIERS.find((t) => ix >= t[0]);
  const today = () => new Date().toISOString().slice(0, 10);
  let answers = new Array(24).fill(null);

  const score = (ans) => {
    const sub = {}; CATS.forEach((c) => { sub[c.key] = 0; });
    ans.forEach((v, i) => { if (v) sub[Q[i][0]] += v; });
    const done = ans.filter(Boolean).length, total = Object.values(sub).reduce((a, b) => a + b, 0);
    return { sub, total, done, ix: done === 24 ? indexOf(total) : null };
  };

  const box = document.getElementById('mentalQs');
  const dateEl = document.getElementById('mentalDate');
  const out = document.getElementById('mentalResult');
  const msg = document.getElementById('mentalMsg');

  const render = () => {
    const s = score(answers);
    CATS.forEach((c) => { const e = document.getElementById(`msub-${c.key}`); if (e) e.textContent = `${s.sub[c.key]} / 30`; });
    if (!out) return;
    if (s.ix == null) { out.textContent = `${s.done} of 24 answered. The index appears when all 24 are answered.`; return; }
    const t = tierOf(s.ix);
    const low = CATS.reduce((a, c) => (s.sub[c.key] < s.sub[a.key] ? c : a), CATS[0]);
    out.replaceChildren();
    const h = document.createElement('div'); h.className = 'big'; h.textContent = `${s.ix}`; out.appendChild(h);
    const p1 = document.createElement('p'); p1.innerHTML = `<b>${t[1]}</b> (total ${s.total} / 120). `; p1.appendChild(document.createTextNode(t[2])); out.appendChild(p1);
    const p2 = document.createElement('p'); p2.innerHTML = `<b>Lowest area: ${low.name} (${s.sub[low.key]} / 30).</b> `; p2.appendChild(document.createTextNode(low.action)); out.appendChild(p2);
  };

  if (box) {
    CATS.forEach((c) => {
      const sec = document.createElement('div'); sec.className = 'mcat';
      const h = document.createElement('h3'); h.textContent = c.name + ' ';
      const sub = document.createElement('span'); sub.className = 'muted'; sub.id = `msub-${c.key}`; sub.textContent = '0 / 30'; h.appendChild(sub);
      sec.appendChild(h);
      Q.forEach((q, i) => {
        if (q[0] !== c.key) return;
        const row = document.createElement('label'); row.className = 'mq';
        const txt = document.createElement('span'); txt.innerHTML = `<b>${i + 1}. ${q[1]}.</b> `; txt.appendChild(document.createTextNode(q[2]));
        const sel = document.createElement('select'); sel.className = 'dash-select'; sel.id = `mq${i}`; sel.setAttribute('aria-label', `Question ${i + 1}`);
        SCALE.forEach((lab, v) => { const o = document.createElement('option'); o.value = v ? String(v) : ''; o.textContent = v ? lab : '—'; sel.appendChild(o); });
        sel.addEventListener('change', () => { answers[i] = sel.value ? Number(sel.value) : null; render(); });
        row.append(txt, sel); sec.appendChild(row);
      });
      box.appendChild(sec);
    });
  }
  const fill = (ans) => { answers = ans.slice(); answers.forEach((v, i) => { const s = document.getElementById(`mq${i}`); if (s) s.value = v ? String(v) : ''; }); render(); };
  const saved = () => { const d = dash.data('mental_checks'); return d.status === 'ok' ? d.data : []; };
  if (dateEl) {
    dateEl.value = today();
    dateEl.addEventListener('change', () => { const r = saved().find((x) => x.date === dateEl.value); fill(r && Array.isArray(r.answers) ? r.answers : new Array(24).fill(null)); });
  }
  const save = document.getElementById('mentalSave');
  if (save) save.addEventListener('click', async () => {
    const s = score(answers);
    if (s.done < 24) { if (msg) msg.textContent = `Answer all 24 first (${s.done} done).`; return; }
    const date = (dateEl && dateEl.value) || today();
    const doc = { date, answers, focus: s.sub.focus, confidence: s.sub.confidence, composure: s.sub.composure, resilience: s.sub.resilience, total: s.total, index: s.ix, tier: tierOf(s.ix)[1] };
    try {
      const db = await claude.use('db');
      await db.doc(`data/log/mental/${date}`).set(doc);
      if (msg) msg.textContent = `Saved for ${date}.`;
    } catch (e) { if (msg) msg.textContent = 'That wasn\'t saved. Only editors of this dashboard can save.'; }
  });

  dash.draw('mentalLatest', (el) => {
    const rows = [...saved()].sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!rows.length) { el.textContent = 'No check taken yet. Open "Take the mental check" below.'; return; }
    const r = rows[0];
    const low = CATS.reduce((a, c) => ((r[c.key] ?? 99) < (r[a.key] ?? 99) ? c : a), CATS[0]);
    el.replaceChildren();
    const b = document.createElement('b'); b.textContent = `Latest (${r.date}): index ${r.index}, ${r.tier}. `; el.appendChild(b);
    el.appendChild(document.createTextNode(`Lowest area: ${low.name} (${r[low.key]}/30). ${low.action}`));
  });

  dash.draw('mentalRows', (tb) => {
    tb.replaceChildren();
    const rows = [...saved()].sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!rows.length) { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 7; td.className = 'muted'; td.textContent = 'No checks saved yet.'; tr.appendChild(td); tb.appendChild(tr); return; }
    rows.forEach((r, k) => {
      const prev = rows[k + 1];
      const tr = document.createElement('tr');
      const ch = prev ? r.index - prev.index : null;
      [r.date, r.focus, r.confidence, r.composure, r.resilience, `${r.index}${ch == null ? '' : ` (${ch >= 0 ? '+' : ''}${ch})`}`, r.tier].forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 5 && ch != null) td.className = ch > 0 ? 'good' : ch < 0 ? 'bad' : '';
        tr.appendChild(td);
      });
      tr.style.cursor = 'pointer'; tr.title = 'Load this check above';
      tr.onclick = () => { if (dateEl) dateEl.value = r.date; fill(r.answers || []); };
      tb.appendChild(tr);
    });
  });
  render();
})();
