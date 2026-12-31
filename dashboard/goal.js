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
