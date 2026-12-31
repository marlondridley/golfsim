// Goal tracker on the Log a round page: checkpoints toward her goal score, measured against the course rating
(() => {
  const DAY = 864e5;
  const START = '2026-12-01';
  // checkpoints between now and the goal date, tied to events on her 2027 schedule where we know the date
  const MARKS = [
    { date: '2027-03-01', label: 'Season opens' },
    { date: '2027-04-10', label: 'Kiln Creek' },
    { date: '2027-05-27', label: "Marsh Hawk (AJGA qualifier)" },
    { date: '2027-07-01', label: 'Summer events' },
  ];
  const goalParams = () => {
    const p = dash.params();
    return { score: Number(p.g_score ?? 74), date: String(p.g_date || '2027-08-31') };
  };
  const t = (d) => new Date(d + 'T12:00:00Z').getTime();
  const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const sg = (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1));

  dash.calc('goal_rounds', {
    inputs: ['rounds_all', 'log_holes', 'logged_rounds', 'course_info', 'courses'],
    title: 'Her rounds against the goal',
    description: 'Each of her rounds with its score against the course rating (score minus rating), so rounds on easier and harder courses compare fairly. Only finished 18-hole rounds with a rating count toward the goal; 9-hole rounds are listed but not counted.',
    fn: (rounds, logH, logged, info, courses) => {
      const rate = new Map((info || []).map((r) => [r.course_id, Number(r.rating) || null]));
      const own = new Map((logged || []).map((r) => [`${r.date}|${r.course_id}`, Number(r.rating) || null]));
      const name = new Map((courses || []).map((c) => [c.course_id, String(c.course).split(' –')[0]]));
      const pen = d3.rollup(logH || [], (v) => d3.sum(v, (h) => h.penalties || 0), (h) => `${h.date}|${h.course_id}`);
      const sgp = d3.rollup((logH || []).filter((h) => h.sg_putt != null), (v) => ({ sg: +d3.sum(v, (h) => h.sg_putt).toFixed(1), n: v.length }), (h) => `${h.date}|${h.course_id}`);
      return d3.groups(rounds || [], (r) => `${r.date}|${r.course_id}`).map(([k, rs]) => {
        const [date, cid] = k.split('|');
        const holes = new Set(rs.map((r) => Number(r.hole))).size;
        const score = d3.sum(rs, (r) => Number(r.score)), par = d3.sum(rs, (r) => Number(r.par));
        const rating = own.get(k) || rate.get(cid) || null;
        const counts = holes === 18 && rating != null;
        const hasG = rs.every((r) => r.gir != null && r.gir !== '');
        return {
          date, course: name.get(cid) || cid, holes, score, vs_par: score - par, rating,
          vs_rating: counts ? +(score - rating).toFixed(1) : null, counts,
          putts: hasG ? d3.sum(rs, (r) => Number(r.putts)) : null, gir: hasG ? d3.sum(rs, (r) => Number(r.gir)) : null,
          penalties: pen.has(k) ? pen.get(k) : null,
          sg_putt: sgp.has(k) ? sgp.get(k).sg : null, sg_holes: sgp.has(k) ? sgp.get(k).n : 0,
        };
      }).sort((a, b) => (a.date < b.date ? -1 : 1));
    },
  });

  dash.calc('goal_plan', {
    inputs: ['goal_rounds', 'fs_levels', 'course_info'],
    title: 'Checkpoints to the goal score',
    description: 'A straight path from where the simulator puts her today to the goal score, in strokes over the course rating. The goal score is turned into strokes over rating using the average rating of her rated tour courses. Each checkpoint compares the counted rounds since the previous checkpoint with the target.',
    fn: (rounds, levels, info) => {
      const g = goalParams();
      const ratings = (info || []).map((r) => Number(r.rating)).filter((v) => v >= 69 && v <= 76.5);
      const typ = ratings.length ? +d3.mean(ratings).toFixed(1) : 72.5;
      const me = (levels || []).find((r) => r.level === 'Nailah');
      const start = me ? me.vs_rating : 12.5, end = +(g.score - typ).toFixed(1);
      const at = (d) => {
        const f = Math.max(0, Math.min(1, (t(d) - t(START)) / (t(g.date) - t(START))));
        return +(start + (end - start) * f).toFixed(1);
      };
      const marks = MARKS.filter((m) => t(m.date) < t(g.date)).concat([{ date: g.date, label: `Goal: ${g.score}` }]);
      const today = new Date().toISOString().slice(0, 10);
      let prev = START;
      return [{ date: START, label: 'Today (simulator)', target: start, typ, start, end }].concat(marks.map((m) => {
        const tgt = at(m.date);
        const rs = rounds.filter((r) => r.counts && r.date > prev && r.date <= m.date);
        const avg = rs.length ? +d3.mean(rs, (r) => r.vs_rating).toFixed(1) : null;
        let status;
        if (avg != null) status = avg <= tgt - 1 ? 'Ahead' : avg <= tgt + 1 ? 'On track' : avg <= tgt + 3 ? 'Close' : 'Behind';
        else status = m.date < today ? 'No 18-hole rounds logged' : prev <= today ? 'In progress' : 'Upcoming';
        const row = { date: m.date, label: m.label, target: tgt, typ, start, end, rounds: rs.length, avg, status };
        prev = m.date;
        return row;
      }));
    },
  });

  dash.draw('goalLede', (el) => {
    const p = dash.data('goal_plan'), r = dash.data('goal_rounds');
    if (p.status !== 'ok' || !p.data.length) { el.textContent = ''; return; }
    const g = goalParams(), a = p.data[0];
    const counted = r.status === 'ok' ? r.data.filter((x) => x.counts) : [];
    const today = new Date().toISOString().slice(0, 10);
    const nowT = (() => { const f = Math.max(0, Math.min(1, (t(today) - t(START)) / (t(g.date) - t(START)))); return +(a.start + (a.end - a.start) * f).toFixed(1); })();
    let txt = `Goal: ${g.score} by ${fmt(g.date)}. On a typical tour course (rating ${a.typ}) that is ${sg(a.end)} against the rating. The simulator puts her at ${sg(a.start)} today, about ${(a.typ + a.start).toFixed(0)}, so the plan takes off ${(a.start - a.end).toFixed(1)} strokes. `;
    if (!counted.length) txt += 'No finished 18-hole rounds with a rating are logged yet, so there is nothing to measure against the checkpoints. Log every 18-hole round below, with the tee and rating.';
    else {
      const last = counted.slice(-3), avg = d3.mean(last, (x) => x.vs_rating);
      const gap = avg - nowT;
      txt += `Her last ${last.length === 1 ? 'counted round is' : `${last.length} counted rounds average`} ${sg(+avg.toFixed(1))} against the rating; today's checkpoint is ${sg(nowT)}, so she is ${Math.abs(gap) <= 1 ? 'on track' : gap < 0 ? `${Math.abs(gap).toFixed(1)} strokes ahead` : `${gap.toFixed(1)} strokes behind`}.`;
    }
    el.textContent = txt;
  });

  dash.draw('goalChart', (el) => {
    const p = dash.data('goal_plan'), r = dash.data('goal_rounds');
    el.replaceChildren();
    if (p.status !== 'ok' || !p.data.length) return;
    const g = goalParams(), a = p.data[0];
    const pts = r.status === 'ok' ? r.data.filter((x) => x.counts) : [];
    const W = Math.max(320, el.clientWidth || 640), H = 230, m = { l: 44, r: 16, t: 14, b: 34 };
    const x = d3.scaleUtc().domain([t(START), t(g.date) + 10 * DAY]).range([m.l, W - m.r]);
    const vals = [a.start, a.end, ...pts.map((q) => q.vs_rating)];
    const y = d3.scaleLinear().domain([Math.min(...vals) - 2, Math.max(...vals) + 2]).nice().range([m.t, H - m.b]);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', '100%');
    const add = (tag, at, txt) => { const e = document.createElementNS(NS, tag); Object.entries(at).forEach(([k, v]) => e.setAttribute(k, v)); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
    y.ticks(6).forEach((v) => {
      add('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: 'var(--color-border-line)' });
      add('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, `${v > 0 ? '+' : ''}${v}`);
    });
    // a band of ±1 stroke around the path reads as "on track"
    const path = [[t(START), a.start], [t(g.date), a.end]];
    add('path', { d: `M${x(path[0][0])},${y(path[0][1] - 1)}L${x(path[1][0])},${y(path[1][1] - 1)}L${x(path[1][0])},${y(path[1][1] + 1)}L${x(path[0][0])},${y(path[0][1] + 1)}Z`, fill: 'var(--color-ok)', opacity: 0.15 });
    add('line', { x1: x(path[0][0]), y1: y(path[0][1]), x2: x(path[1][0]), y2: y(path[1][1]), stroke: 'var(--color-ok)', 'stroke-width': 2, 'stroke-dasharray': '6 4' });
    p.data.slice(1).forEach((c) => {
      add('line', { x1: x(t(c.date)), x2: x(t(c.date)), y1: m.t, y2: H - m.b, stroke: 'var(--color-border-line)', 'stroke-dasharray': '2 3' });
      add('circle', { cx: x(t(c.date)), cy: y(c.target), r: 4, fill: 'var(--color-ok)' });
      add('text', { x: x(t(c.date)), y: H - m.b + 14, 'text-anchor': 'middle' }, new Date(t(c.date)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }));
    });
    add('rect', { x: x(t(START)) - 5, y: y(a.start) - 5, width: 10, height: 10, fill: 'none', stroke: 'var(--color-fg)', 'stroke-width': 1.5 });
    add('text', { x: x(t(START)) + 9, y: y(a.start) - 7 }, 'simulator today');
    pts.forEach((q) => {
      const c = add('circle', { cx: x(t(q.date)), cy: y(q.vs_rating), r: 5, fill: 'var(--color-fg)' });
      const tt = document.createElementNS(NS, 'title'); tt.textContent = `${q.date} ${q.course}: ${q.score} (${sg(q.vs_rating)} vs rating ${q.rating})`; c.appendChild(tt);
    });
    add('text', { x: m.l, y: H - 4 }, 'Strokes over the course rating (lower is better). Dashed line: the path to the goal; shaded band: on track (±1).');
    el.appendChild(svg);
  });

  dash.draw('goalRows', (tb) => {
    const p = dash.data('goal_plan');
    tb.replaceChildren();
    if (p.status !== 'ok') return;
    p.data.slice(1).forEach((c) => {
      const tr = document.createElement('tr');
      const vals = [`${fmt(c.date)} · ${c.label}`, sg(c.target), String(Math.round(c.typ + c.target)), c.rounds ? String(c.rounds) : '—', sg(c.avg), c.status];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = v;
        if (i === 0) td.className = 'wrapcell';
        if (i === 5) td.className = c.status === 'Ahead' || c.status === 'On track' ? 'good' : c.status === 'Close' ? 'warn' : c.status === 'Behind' ? 'bad' : 'muted';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  dash.draw('goalRoundRows', (tb) => {
    const d = dash.data('goal_rounds'), p = dash.data('goal_plan');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    const plan = p.status === 'ok' && p.data.length ? p.data[0] : null, g = goalParams();
    const at = (date) => (plan ? +(plan.start + (plan.end - plan.start) * Math.max(0, Math.min(1, (t(date) - t(START)) / (t(g.date) - t(START))))).toFixed(1) : null);
    [...d.data].reverse().forEach((r) => {
      const tr = document.createElement('tr');
      const tgt = r.counts ? at(r.date) : null;
      const vals = [fmt(r.date), r.course, r.holes, r.score, r.rating ?? '—', r.counts ? sg(r.vs_rating) : `${r.holes} holes: not counted`, tgt == null ? '—' : sg(tgt),
        r.gir ?? '—', r.sg_putt == null ? '—' : `${sg(r.sg_putt)}${r.sg_holes < r.holes ? ` (${r.sg_holes} holes)` : ''}`, r.penalties ?? '—'];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 1) td.className = 'wrapcell';
        if (i === 5 && r.counts && tgt != null) td.className = r.vs_rating <= tgt + 1 ? 'good' : r.vs_rating <= tgt + 3 ? 'warn' : 'bad';
        if (i === 5 && !r.counts) td.className = 'muted';
        if (i === 8 && r.sg_putt != null) td.className = r.sg_putt >= 0 ? 'good' : r.sg_putt >= -2 ? 'warn' : 'bad';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  dash.draw('goalScoreTxt', (el) => { el.textContent = String(goalParams().score); });

  // goal controls
  const gs = document.getElementById('goalScore'), gd = document.getElementById('goalDate');
  if (gs) { gs.value = String(goalParams().score); gs.addEventListener('change', () => dash.setParams({ g_score: Number(gs.value) })); }
  if (gd) { gd.value = goalParams().date; gd.addEventListener('change', () => { if (gd.value) dash.setParams({ g_date: gd.value }); }); }
})();

// ---------- Get better: the Tiger 5 (Scott Fawcett / DECADE) ----------
(() => {
  const WEDGE_YDS = 100; // her scoring-club range: a wedge in hand
  const WEDGE_CLUBS = /^(PW|GW|AW|SW|LW|Wedge|5[0-9]°?|6[0-4]°?)$/i;
  const TARGET9 = 2; // her target: 2 or fewer Tiger 5 mistakes per 9 holes (Tiger's own target was 6 or fewer per 72)
  const fmt = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const sgn = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const KEYS = ['p5', 'dbl', 'putt3', 'wedge', 'chip2'];
  const INFO = {
    p5: {
      name: 'Bogey on a par 5', short: 'Par-5 bogeys',
      why: 'Par 5s are the easiest holes on the card. Tiger\'s rule was no 6s on par 5s.',
      rule: 'Play every par 5 as three shots: tee shot in play, second shot to her favourite full-wedge distance, wedge onto the green. Only go for it in two when a miss is safe.',
      drill: 'Know her full-wedge numbers cold: 10 balls each with PW, GW and SW to a flag at her stock carry (wedge matrix).',
    },
    dbl: {
      name: 'Double bogey or worse', short: 'Doubles',
      why: 'One double undoes two birdies. Most doubles start with one bad shot followed by a hero shot.',
      rule: 'After any bad shot, take the easiest shot back to the fairway, even sideways. Then bogey is the worst she can make.',
      drill: 'Punch-out game: 5 balls from behind a tree or in deep rough; the only goal is the fairway. Tee aims from the caddie card so the miss stays in play.',
    },
    putt3: {
      name: 'Three-putt', short: '3-putts',
      why: 'Every 3-putt is a stroke handed away on a hole she already reached.',
      rule: 'On long putts, speed first: roll it to stop inside a circle about one tenth of the putt\'s length (3 ft from 30 ft). Never charge a long putt.',
      drill: 'Lag ladder: putts from 20, 30 and 40 ft that must finish inside a putter length; then the 3-ft circle so the second putt always drops.',
    },
    wedge: {
      name: 'Bogey with a wedge in hand', short: 'Wedge bogeys',
      why: `From ${WEDGE_YDS} yds and in (or a short par 3) she should make par. Bogeys from there usually come from chasing the flag and short-siding.`,
      rule: 'With a wedge, aim for the middle of the green, not the flag, unless the flag is in the middle. A 25-footer on the green beats a chip from the short side.',
      drill: '9-ball wedge matrix to the centre of a green; score how many finish on the green, not how close.',
    },
    chip2: {
      name: 'Double chip', short: 'Double chips',
      why: 'An easy chip that does not reach the green, or two chips on one hole, turns a bogey save into a double.',
      rule: 'Pick the shot that is sure to land on the green: putt if she can, chip if she can\'t putt, pitch only if she must.',
      drill: 'Up-and-down game: 10 balls from 10 to 20 yds off the green; every first chip must land on the green.',
    },
  };

  dash.calc('tiger5_rounds', {
    inputs: ['rounds_all', 'log_holes', 'shots', 'courses'],
    title: 'Tiger 5 mistakes, round by round',
    description: 'Each of her rounds checked for the five mistakes Tiger Woods tracked (Scott Fawcett, DECADE): bogey or worse on a par 5, double bogey or worse, three-putts, bogey with a wedge in hand (approach from 100 yds or less, or a par 3 of 120 yds or less) and double chips. Par-5 bogeys and doubles come from the score; three-putts need putts; wedge bogeys need the approach distance or club; double chips are ticked in Log a round. Also splits her score to par into the holes with a mistake and the rest.',
    fn: (rounds, logH, shots, courses) => {
      const yds = new Map((courses || []).map((c) => [`${c.course_id}|${Number(c.hole)}`, Number(c.yards) || null]));
      const lg = new Map((logH || []).map((h) => [`${h.date}|${h.course_id}|${Number(h.hole)}`, h]));
      const sh = new Map((shots || []).map((s) => [`${s.date}|${Number(s.hole)}`, s]));
      return d3.groups(rounds || [], (r) => `${r.date}|${r.course_id}`).map(([k, rs]) => {
        const [date, cid] = k.split('|');
        const c = { p5: 0, dbl: 0, putt3: 0, wedge: 0, chip2: 0 }, known = { putt3: 0, wedge: 0, chip2: 0 };
        let inT5 = 0, rest = 0, score = 0, par = 0;
        const holes = [];
        rs.forEach((r) => {
          const hole = Number(r.hole), p = Number(r.par), s = Number(r.score);
          if (!p || !s) return;
          score += s; par += p;
          const L = lg.get(`${date}|${cid}|${hole}`), S = sh.get(`${date}|${hole}`);
          let putts = r.putts === '' || r.putts == null ? null : Number(r.putts);
          if (putts == null && S && S.putts !== '' && S.putts != null) putts = Number(S.putts);
          const y = (L && L.yards) || yds.get(`${cid}|${hole}`);
          let wedge = null;
          if (L && L.wedge != null) wedge = !!L.wedge;
          else if (S && ((S.approach_yds !== '' && S.approach_yds != null && Number(S.approach_yds) <= WEDGE_YDS) || WEDGE_CLUBS.test(String(S.club || '').trim()))) wedge = true;
          if (wedge == null && p === 3 && y && y <= 120) wedge = true;
          const chip2 = L && L.dbl_chip != null ? !!L.dbl_chip : null;
          const m = [];
          if (p === 5 && s >= 6) m.push('p5');
          if (s >= p + 2) m.push('dbl');
          if (putts != null) { known.putt3++; if (putts >= 3) m.push('putt3'); }
          if (wedge != null) { known.wedge++; if (wedge && s >= p + 1) m.push('wedge'); }
          if (chip2 != null) { known.chip2++; if (chip2) m.push('chip2'); }
          m.forEach((x) => { c[x]++; });
          if (m.length) inT5 += s - p; else rest += s - p;
          holes.push({ hole, par: p, score: s, mistakes: m });
        });
        const n = holes.length, total = KEYS.reduce((a, x) => a + c[x], 0);
        const holesHit = holes.filter((h) => h.mistakes.length).length;
        return { date, course_id: cid, holes: n, score, vs_par: score - par, ...c, total, holes_hit: holesHit, per9: n ? +(total * 9 / n).toFixed(1) : null,
          in_t5: inT5, rest, known_putt3: known.putt3, known_wedge: known.wedge, known_chip2: known.chip2, detail: holes };
      }).filter((r) => r.holes >= 5).sort((a, b) => (a.date < b.date ? -1 : 1));
    },
  });

  dash.calc('tiger5_summary', {
    inputs: ['tiger5_rounds'],
    title: 'Tiger 5: her biggest leaks',
    description: 'Her last five rounds added up: each Tiger 5 mistake per 9 holes played (3-putts, wedge bogeys and double chips only over rounds where they were recorded), ranked so the biggest leak comes first, plus how much of her score to par came on holes with a mistake.',
    fn: (rs) => {
      const last = (rs || []).slice(-5), holes = d3.sum(last, (r) => r.holes);
      const seen = (k) => d3.sum(last.filter((r) => r[k] > 0), (r) => r.holes); // holes played in rounds where it was recorded
      const base = { p5: holes, dbl: holes, putt3: seen('known_putt3'), wedge: seen('known_wedge'), chip2: seen('known_chip2') };
      const per = KEYS.map((k) => {
        const n = d3.sum(last, (r) => r[k]);
        return { key: k, count: n, checked: base[k], per9: base[k] >= 9 ? +(n * 9 / base[k]).toFixed(1) : null };
      });
      const ranked = per.filter((p) => p.per9 != null).sort((a, b) => b.per9 - a.per9 || b.count - a.count);
      return [{ rounds: last.length, holes, total: d3.sum(last, (r) => r.total), per9: holes ? +(d3.sum(last, (r) => r.total) * 9 / holes).toFixed(1) : null,
        in_t5: d3.sum(last, (r) => r.in_t5), rest: d3.sum(last, (r) => r.rest), per, ranked: ranked.map((p) => p.key), untracked: per.filter((p) => p.per9 == null).map((p) => p.key) }];
    },
  });

  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  dash.draw('t5Headline', (el) => {
    const d = dash.data('tiger5_summary'), r = dash.data('tiger5_rounds');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data.length || r.status !== 'ok') { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    const s = d.data[0], last = r.data[r.data.length - 1];
    if (!s.holes) { el.textContent = 'Log a round hole by hole to see her Tiger 5.'; return; }
    const top = s.ranked[0];
    const p1 = mk('p', 'lede');
    p1.append(`Her last ${s.rounds} rounds: `, mk('b', null, `${s.per9} Tiger 5 mistakes per 9 holes`), ` (target ${TARGET9} or fewer). `,
      `On the holes with a mistake she was ${sgn(s.in_t5)}; on every other hole ${sgn(s.rest)}. `,
      s.in_t5 > 0 && s.in_t5 >= s.rest ? 'Her score is the mistakes. Cut them and the scores drop without a new swing.' : 'Cutting these mistakes is the quickest way to lower scores.');
    el.appendChild(p1);
    if (last) {
      const p2 = mk('p');
      p2.append(mk('b', null, `Latest: ${fmt(last.date)}, ${last.score} (${sgn(last.vs_par)}). `),
        `${last.total} Tiger 5 mistake${last.total === 1 ? '' : 's'} on ${last.holes_hit} hole${last.holes_hit === 1 ? '' : 's'}, worth ${sgn(last.in_t5)}; the other ${last.holes - last.holes_hit} holes ${sgn(last.rest)}.`);
      el.appendChild(p2);
    }
    if (top) {
      const box = mk('div', 'card t5focus');
      box.appendChild(mk('div', 'tlabel', 'This week\'s focus'));
      box.appendChild(mk('h3', null, INFO[top].name));
      const pr = (label, txt) => { const p = mk('p'); p.append(mk('b', null, label + ' '), txt); box.appendChild(p); };
      pr('On the course:', INFO[top].rule);
      pr('Practice:', INFO[top].drill);
      el.appendChild(box);
    }
  });

  dash.draw('t5Cards', (el) => {
    const d = dash.data('tiger5_summary');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data.length) return;
    const s = d.data[0];
    const order = [...s.ranked, ...s.untracked];
    order.forEach((k, i) => {
      const p = s.per.find((x) => x.key === k), I = INFO[k];
      const card = mk('div', 'card t5card');
      const head = mk('div', 't5head');
      head.append(mk('span', 't5rank', String(i + 1)), mk('b', null, I.name));
      card.appendChild(head);
      const big = mk('div', 'big ' + (p.per9 == null ? 'muted' : p.per9 <= 0.25 ? 'good' : p.per9 <= 0.75 ? 'warn' : 'bad'), p.per9 == null ? 'not tracked yet' : `${p.per9} per 9`);
      card.appendChild(big);
      card.appendChild(mk('div', 'tlabel', p.per9 == null ? (k === 'chip2' ? 'Tick "Double chip" in Log a round' : k === 'putt3' ? 'Enter putts in Log a round' : 'Tick "Wedge in hand" in Log a round') : `${p.count} in her last ${p.checked} holes`));
      card.appendChild(mk('p', 'muted', I.why));
      const r = mk('p'); r.append(mk('b', null, 'Rule: '), I.rule); card.appendChild(r);
      const dr = mk('p'); dr.append(mk('b', null, 'Practice: '), I.drill); card.appendChild(dr);
      el.appendChild(card);
    });
  });

  dash.draw('t5Rows', (tb) => {
    const d = dash.data('tiger5_rounds'), cs = dash.data('courses');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    const name = new Map((cs.status === 'ok' ? cs.data : []).map((c) => [c.course_id, String(c.course)]));
    [...d.data].reverse().forEach((r) => {
      const tr = document.createElement('tr');
      const q = (k, kn) => (kn === 0 ? '—' : kn < r.holes ? `${r[k]} (${kn} holes)` : String(r[k]));
      const vals = [fmt(r.date), name.get(r.course_id) || r.course_id, r.holes, `${r.score} (${sgn(r.vs_par)})`,
        r.p5, r.dbl, q('putt3', r.known_putt3), q('wedge', r.known_wedge), q('chip2', r.known_chip2), r.total, sgn(r.in_t5), sgn(r.rest)];
      vals.forEach((v, i) => {
        const td = mk('td', null, String(v));
        if (i === 1) td.className = 'wrapcell';
        if (i === 9) td.className = r.per9 <= TARGET9 ? 'good' : r.per9 <= TARGET9 * 2 ? 'warn' : 'bad';
        tr.appendChild(td);
      });
      tr.title = r.detail.filter((h) => h.mistakes.length).map((h) => `Hole ${h.hole} (par ${h.par}): ${h.score}, ${h.mistakes.map((m) => INFO[m].short.replace(/s$/, '')).join(', ')}`).join('\n');
      tb.appendChild(tr);
    });
  });
})();
