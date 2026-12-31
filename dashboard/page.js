(() => {
  const sel = document.getElementById('driveSel');
  if (sel) {
    sel.value = String(dash.params().drive ?? 190);
    sel.addEventListener('change', () => dash.setParams({ drive: Number(sel.value) }));
  }
  dash.onData(() => {
    document.querySelectorAll('#driveSel').forEach((s) => { if (document.activeElement !== s) s.value = String(dash.params().drive ?? 190); });
    const bench = document.querySelectorAll('#t-bench');
    const sum = dash.data('sim_summary');
    const show = sum.status === 'ok' && sum.data.length && sum.data[0].gap_to_top5 != null && dash.params().course === 'lakemonticello_gold';
    bench.forEach((b) => { b.hidden = !show; });
  });

  const one = (id, field, fmt) => (el) => {
    const d = dash.data(id);
    if (d.status !== 'ok' || !d.data || !d.data.length || d.data[0][field] == null) { el.textContent = '—'; return; }
    el.textContent = fmt ? fmt(d.data[0][field]) : String(d.data[0][field]);
  };
  const f1 = d3.format('.1f');
  dash.draw('expected', one('sim_summary', 'expected', f1));
  dash.draw('expected2', one('sim_summary', 'expected', f1));
  dash.draw('vsPar', (el) => {
    one('sim_summary', 'vs_par', window.gsFmtVs)(el);
  });
  dash.draw('p10', one('sim_summary', 'p10'));
  dash.draw('p90', one('sim_summary', 'p90'));
  dash.draw('par', one('sim_summary', 'par'));
  dash.draw('gir', one('sim_summary', 'gir', f1));
  dash.draw('putts', one('sim_summary', 'putts', f1));
  dash.draw('dbl', one('sim_summary', 'doubles', f1));
  dash.draw('gap', (el) => {
    one('sim_summary', 'gap_to_top5', (v) => (v > 0 ? '+' : '') + f1(v))(el);
  });
  dash.draw('driveTxt', (el) => { el.textContent = String(dash.params().drive ?? 190); });
  dash.draw('courseName', (el) => {
    const c = dash.data('courses');
    if (c.status !== 'ok') { el.textContent = '—'; return; }
    const r = c.data.find((x) => x.course_id === dash.params().course);
    el.textContent = r ? r.course : '—';
  });
  dash.draw('courseSel', (el) => {
    const c = dash.data('courses');
    const seen = new Map();
    (c.status === 'ok' ? c.data : []).forEach((r) => { if (!seen.has(r.course_id)) seen.set(r.course_id, r.course); });
    el.replaceChildren(...[...seen].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => new Option(name, id)));
    el.value = dash.params().course ?? '';
    el.onchange = () => dash.setParams({ course: el.value });
  });

  dash.draw('wedgeDate', one('wedge_latest', 'session', (v) => d3.utcFormat('%b %-d, %Y')(new Date(v))));
  dash.draw('wedgeRows', (tb) => {
    const d = dash.data('wedge_latest');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.club;
      [r.club, r.waist, r.chest, r.shoulder].forEach((v) => { const td = document.createElement('td'); td.textContent = v == null ? '—' : String(v); tr.appendChild(td); });
      tb.appendChild(tr);
    });
  });

  dash.draw('wedgeStairs', (el) => {
    const d = dash.data('wedge_setups');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    const clubs = ['PW', '52°', '56°', '60°'];
    const swings = [['Shoulder', dash.colors[0], null, -8], ['Chest', dash.colors[1], '7 3', -8], ['Hip', dash.colors[2], '2 3', 15]];
    const mats = [...new Set(d.data.map((r) => r.matrix))];
    const val = (r) => (r.carry_hi != null && r.carry_hi !== '' ? (Number(r.carry) + Number(r.carry_hi)) / 2 : Number(r.carry));
    const txt = (r) => (r.carry_hi != null && r.carry_hi !== '' ? `${r.carry}–${r.carry_hi}` : String(r.carry));
    const legend = document.createElement('div');
    legend.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;font-size:12px;color:var(--color-fg-muted);margin-bottom:10px';
    swings.forEach(([s, c, dash_]) => { const sp = document.createElement('span'); sp.style.cssText = 'display:flex;align-items:center;gap:6px'; sp.innerHTML = `<svg width="22" height="8" aria-hidden="true"><line x1="0" y1="4" x2="22" y2="4" stroke="${c}" stroke-width="2.5" ${dash_ ? `stroke-dasharray="${dash_}"` : ''}/></svg>`; sp.append(s); legend.appendChild(sp); });
    el.appendChild(legend);
    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px';
    el.appendChild(grid);
    const tip = d3.select(el).style('position', 'relative').append('div').attr('class', 'tip').style('opacity', 0);
    mats.forEach((m) => {
      const rows = d.data.filter((r) => r.matrix === m);
      let issue = null;
      swings.forEach(([s]) => {
        const seq = clubs.map((c) => rows.find((r) => r.club === c && r.swing === s)).filter(Boolean);
        for (let i = 1; i < seq.length && !issue; i++) if (val(seq[i]) > val(seq[i - 1])) issue = `${seq[i].club} ${s.toLowerCase()} goes back up (${txt(seq[i - 1])} → ${txt(seq[i])})`;
      });
      const card = document.createElement('div');
      card.style.cssText = `border:1px solid ${issue ? 'var(--color-bad)' : 'var(--color-border-line)'};border-radius:10px;padding:10px 12px`;
      const h = document.createElement('div'); h.style.cssText = 'font-weight:500;font-size:14px'; h.textContent = m;
      const b = document.createElement('div'); b.style.cssText = `font-size:12px;margin:2px 0 4px;color:${issue ? 'var(--color-bad)' : 'var(--color-ok)'}`;
      b.textContent = issue ? `✗ ${issue}` : '✓ Stairs go down';
      card.append(h, b); grid.appendChild(card);
      const W = 260, H = 170, mg = { t: 16, r: 14, b: 22, l: 14 };
      const x = d3.scalePoint().domain(clubs).range([mg.l, W - mg.r]).padding(0.3);
      const y = d3.scaleLinear().domain([0, 115]).range([H - mg.b, mg.t]);
      const svg = d3.select(card).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
        .attr('aria-label', `${m}: ` + swings.map(([s]) => s + ' ' + clubs.map((c) => { const r = rows.find((q) => q.club === c && q.swing === s); return r ? txt(r) : '—'; }).join(', ')).join('; '));
      svg.append('g').attr('transform', `translate(0,${H - mg.b})`).call(d3.axisBottom(x).tickSize(0)).call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('text').attr('dy', '1em'));
      [50, 100].forEach((v) => svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', y(v)).attr('y2', y(v)).style('stroke', 'var(--cds-chart-grid)'));
      swings.forEach(([s, c, dash_, dy]) => {
        const pts = clubs.map((cl) => rows.find((r) => r.club === cl && r.swing === s)).filter(Boolean);
        if (!pts.length) return;
        svg.append('path').attr('d', d3.line().x((r) => x(r.club)).y((r) => y(val(r)))(pts)).attr('fill', 'none').attr('stroke', c).attr('stroke-width', 2.5).attr('stroke-dasharray', dash_);
        const g = svg.append('g').selectAll('g').data(pts).join('g').attr('transform', (r) => `translate(${x(r.club)},${y(val(r))})`);
        g.append('circle').attr('r', 4).attr('fill', c).attr('stroke', 'var(--color-panel)').attr('stroke-width', 1.5)
          .on('pointerenter pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.style('opacity', 1).text(`${r.club} / ${r.swing} / ${m} / ${txt(r)} yds`).style('left', Math.max(0, px - 80) + 'px').style('top', Math.max(0, py - 34) + 'px'); })
          .on('pointerleave', () => tip.style('opacity', 0));
        g.append('text').attr('y', (r) => { if (s !== 'Chest') return dy; const sh = rows.find((q) => q.club === r.club && q.swing === 'Shoulder'); return sh && Math.abs(val(sh) - val(r)) < 12 ? 15 : dy; }).attr('text-anchor', 'middle').style('font-size', '11px').style('font-weight', 500).style('fill', 'var(--color-fg)')
          .style('paint-order', 'stroke').style('stroke', 'var(--color-panel)').style('stroke-width', 3).text(txt);
      });
    });
  });

  dash.draw('improvePlan', (el) => {
    const d = dash.data('improve_plan');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data) { el.textContent = d.status === 'error' ? 'Failed to load' : 'Working it out…'; return; }
    const P = d.data;
    const mkEl = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
    const strokes = (v) => `${v > 0 ? '−' : v < 0 ? '+' : ''}${Math.abs(v).toFixed(1)} strokes`;
    const n1 = (v) => Math.abs(v).toFixed(1);
    const steps = [['1', 'Test', 'Wedge matrix, putting game, PDI session, rounds'], ['2', 'Simulate', `The app plays ${P.course} thousands of times with her numbers`], ['3', 'Practice', 'Spend the most time where the strokes are'], ['4', 'Retest', 'Log the new numbers and watch the score move']];
    const strip = mkEl('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:4px 0 14px');
    steps.forEach(([n, t, s2], i) => {
      const bx = mkEl('div', 'border:1px solid var(--color-border-line);border-radius:10px;padding:8px 10px');
      const h = mkEl('div', 'font-weight:600;font-size:14px;display:flex;align-items:center;gap:8px');
      h.append(mkEl('span', `display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:${dash.colors[0]};color:#fff;font-size:12px`, n), t + (i === 3 ? ' ↺' : ' →'));
      bx.append(h, mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:3px;line-height:1.35', s2));
      strip.appendChild(bx);
    });
    el.appendChild(strip);

    const W = P.wedge;
    if (W) {
      const z = mkEl('div', `border:2px solid ${dash.colors[1]};border-radius:12px;padding:12px 14px;margin-bottom:14px`);
      z.appendChild(mkEl('div', 'font-weight:600;font-size:16px', 'Scoring zone: wedges inside 100 yards'));
      z.appendChild(mkEl('div', 'font-size:13px;margin:3px 0 10px;line-height:1.45', `She gets about ${W.per_round} approach shots from 100 yards or closer per round at ${P.course}. Right now the model has ${W.today_in12 == null ? 'few' : `about ${W.today_in12}%`} of them finishing within 4 yards (12 ft). Each wedge that finishes inside 12 ft turns a likely two-putt into a real birdie or par putt.`));
      const max = Math.max(0.1, ...W.ladder.map((r) => r.saved));
      W.ladder.forEach((r, i) => {
        const row = mkEl('div', 'display:grid;grid-template-columns:minmax(130px,170px) 1fr auto;gap:10px;align-items:center;margin:4px 0');
        row.appendChild(mkEl('div', 'font-size:13px;font-weight:600', i === 0 ? 'Land 1 in 4 inside 12 ft' : i === 1 ? '1 in 2 inside 12 ft' : 'Every wedge inside 12 ft'));
        const track = mkEl('div', 'height:14px;border-radius:3px;background:var(--cds-chart-grid)');
        track.appendChild(mkEl('div', `height:100%;width:${Math.max(2, (Math.max(0, r.saved) / max) * 100)}%;border-radius:3px;background:${dash.colors[1]};opacity:${i === 0 ? 1 : i === 1 ? 0.75 : 0.5}`));
        row.append(track, mkEl('div', 'font-size:14px;font-weight:600;min-width:86px;text-align:right', strokes(r.saved)));
        z.appendChild(row);
      });
      if (P.putt_lever) z.appendChild(mkEl('div', 'font-size:13px;margin-top:10px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb, var(--color-ok) 10%, transparent)', `Wedges and putting work together: 1 in 4 wedges inside 12 ft plus putting halfway to scratch saves ${n1(P.both)} strokes a round, more than either alone (${n1(W.saved)} and ${n1(P.putt_lever.saved)}). Closer wedges only pay off if the 6–12 footers drop.`));
      z.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:8px;line-height:1.45', 'How good is good (Shot Scope, from 100 yds, all shots): scratch averages 31 ft from the hole and hits 70% of greens; a 10-handicap 49 ft and 49%. Even 5-handicaps put only about 1 in 9 wedges from 50–100 yds inside 15 ft, and PGA Tour players average about 18 ft from 75–100 yds (Arccos). So 1 in 4 inside 12 ft is an elite target.'));
      z.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:4px', `Practice: ${W.drill} · Retest: ${W.retest}`));
      el.appendChild(z);
    }

    if (P.putt) {
      const box = mkEl('div', 'border-left:4px solid var(--color-ok);background:color-mix(in srgb, var(--color-ok) 8%, transparent);padding:8px 12px;margin:0 0 14px');
      box.appendChild(mkEl('div', 'font-weight:600;font-size:14px', `Proof it works: the ${P.putt.date ? d3.utcFormat('%b %-d')(new Date(P.putt.date)) + ' ' : ''}putting test`));
      const parts = P.putt.rows.map((r) => `${r.ft} ft ${r.before}% → ${r.after}%`).join(' · ');
      const msg = P.putt.saved > 0 ? `The simulator now expects ${P.putt.after} instead of ${P.putt.before}: about ${P.putt.saved} strokes saved every round, just from these putts.` : (P.putt.saved < 0 ? `Overall the simulator expects ${P.putt.after} instead of ${P.putt.before} (${-P.putt.saved} more), because the 8-footers dropped.` : 'Overall the expected score barely moved.');
      box.appendChild(mkEl('div', 'font-size:13px;margin-top:2px', `${parts}. ${msg}`));
      el.appendChild(box);
    }

    el.appendChild(mkEl('div', 'font-weight:600;font-size:15px;margin:2px 0 2px', 'The other skills'));
    el.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-bottom:8px', `Strokes saved per round at ${P.course} with a ${P.drive}-yd drive, each skill on its own. Change the course or drive above and this re-ranks.`));
    const max2 = Math.max(0.1, ...P.levers.map((l) => l.saved));
    P.levers.forEach((l) => {
      const row = mkEl('div', 'display:grid;grid-template-columns:minmax(120px,160px) 1fr;gap:10px;align-items:start;padding:8px 10px;border-radius:10px;margin-bottom:6px;border:1px solid var(--color-border-line)');
      row.appendChild(mkEl('div', 'font-weight:600;font-size:14px', l.label));
      const right = mkEl('div', '');
      const barRow = mkEl('div', 'display:flex;align-items:center;gap:8px');
      const track = mkEl('div', 'flex:1;height:14px;border-radius:3px;background:var(--cds-chart-grid)');
      track.appendChild(mkEl('div', `height:100%;width:${Math.max(2, (Math.max(0, l.saved) / max2) * 100)}%;border-radius:3px;background:${dash.colors[0]}`));
      barRow.append(track, mkEl('div', 'font-weight:600;font-size:14px;min-width:86px;text-align:right', strokes(l.saved)));
      right.append(barRow, mkEl('div', 'font-size:12.5px;margin-top:4px', l.how), mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:2px', `Practice: ${l.drill} · Retest: ${l.retest}`));
      row.appendChild(right);
      el.appendChild(row);
    });

    if (P.issues.length) {
      const box = mkEl('div', 'border-left:4px solid var(--color-warn);background:color-mix(in srgb, var(--color-warn) 8%, transparent);padding:8px 12px;margin-top:10px');
      box.appendChild(mkEl('div', 'font-weight:600;font-size:14px', 'Check this data before trusting it'));
      P.issues.forEach((t) => box.appendChild(mkEl('div', 'font-size:13px;margin-top:2px', t)));
      box.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:4px', 'Bad numbers in = bad advice out. See the stairs check further down.'));
      el.appendChild(box);
    }
  });

  dash.draw('top3Profile', (el) => {
    const d = dash.data('top3_profile');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data) { el.textContent = d.status === 'error' ? 'Failed to load' : 'Working it out…'; return; }
    const P = d.data;
    const mkEl = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
    const vs = (v) => (v == null ? '—' : v === 0 ? 'E' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2));
    const frac = (p) => { const n = Math.round(p / 10); return `${n} in 10`; };
    el.appendChild(mkEl('div', 'font-size:13px;color:var(--color-fg-muted);margin-bottom:10px;line-height:1.45', `${P.scores} hole scores from ${P.players} top-3 finishers in ${P.events} junior girls' tournaments on file, grouped by par and length. Nailah's numbers are the simulator playing the same holes with a ${P.drive}-yd drive.`));
    const big = P.rows.filter((r) => r.gap_round != null).sort((a, b) => b.gap_round - a.gap_round).slice(0, 3);
    const p3 = P.rows.filter((r) => r.par === 3 && r.key !== 'p3d');
    const ins = mkEl('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:12px');
    if (p3.length) {
      const n = d3.sum(p3, (r) => r.n), tp = d3.sum(p3, (r) => r.top_parb * r.n) / n, hp = d3.sum(p3, (r) => (r.her_parb || 0) * r.n) / n, tg = d3.sum(p3, (r) => r.top_green * r.n) / n, td = d3.sum(p3, (r) => r.top_dbl * r.n) / n;
      const c = mkEl('div', `border:2px solid ${dash.colors[1]};border-radius:10px;padding:10px 12px`);
      c.append(mkEl('div', 'font-weight:600;font-size:14px', 'Par 3s up to 170 yds: pure ball control'),
        mkEl('div', 'font-size:13px;margin-top:4px;line-height:1.45', `No driver, no trouble off the tee, just one swing at the green. The top 3 make par or better ${frac(tp)} times (${Math.round(tp)}%) and make double only ${Math.round(td)}% of the time. That means they hit the green about ${frac(tg)} times and get up and down when they miss. The simulator has Nailah at par or better ${frac(hp)} times (${Math.round(hp)}%).`));
      ins.appendChild(c);
    }
    if (big.length) {
      const c = mkEl('div', 'border:1px solid var(--color-border-line);border-radius:10px;padding:10px 12px');
      c.appendChild(mkEl('div', 'font-weight:600;font-size:14px', 'Where she gives away the most to the top 3'));
      big.forEach((r) => c.appendChild(mkEl('div', 'font-size:13px;margin-top:4px', `${r.type}: ${r.gap_round.toFixed(1)} strokes a round (${vs(r.gap_hole)} a hole × ${r.per_round} holes)`)));
      ins.appendChild(c);
    }
    el.appendChild(ins);
    const wrap = mkEl('div', 'overflow-x:auto');
    const tb = document.createElement('table'); tb.className = 'data'; tb.style.cssText = 'width:100%;font-size:13px';
    const th = ['Hole type', 'Per round', 'Top 3: avg', 'Birdie', 'Par or better', 'Double+', 'Nailah: avg', 'Par or better', 'Double+', 'Strokes a round'];
    const thead = document.createElement('thead'); const hr = document.createElement('tr');
    th.forEach((t, i) => { const x = mkEl('th', i ? 'text-align:right' : '', t); hr.appendChild(x); }); thead.appendChild(hr); tb.appendChild(thead);
    const body = document.createElement('tbody');
    P.rows.forEach((r) => {
      const tr = document.createElement('tr');
      const cells = [r.type, r.per_round, vs(r.top_avg), r.top_birdie + '%', r.top_parb + '%', r.top_dbl + '%', vs(r.her_avg), r.her_parb == null ? '—' : r.her_parb + '%', r.her_dbl == null ? '—' : r.her_dbl + '%', r.gap_round == null ? '—' : (r.gap_round > 0 ? '−' : '+') + Math.abs(r.gap_round).toFixed(1)];
      cells.forEach((v, i) => {
        const td = mkEl('td', i ? 'text-align:right' : '', String(v));
        if (i === 9 && r.gap_round != null && r.gap_round >= 0.5) td.style.color = 'var(--color-bad)';
        if (i === 9 && r.gap_round != null && r.gap_round >= 0.5) td.style.fontWeight = '600';
        if (i === 0) td.title = `${r.n} top-3 scores on ${r.holes} different holes`;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    tb.appendChild(body); wrap.appendChild(tb); el.appendChild(wrap);
    el.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:6px;line-height:1.45', `"Per round" is how many holes of that type an average tournament course on file has (${P.courses} courses). "Strokes a round" is what she gives away to the top 3 on those holes; red is half a stroke or more. The top-3 green-hit estimate assumes they two-putt 95% of greens and get up and down half the time. Only 3 tournament courses have green maps so far, too few to split this by green size or slope yet.`));
  });

  dash.draw('gameReport', (el) => {
    const a = dash.data('improve_plan'), b = dash.data('top3_profile');
    el.replaceChildren();
    if (a.status === 'error' || b.status === 'error') { el.textContent = 'Failed to load'; return; }
    if (a.status !== 'ok' || b.status !== 'ok' || !a.data || !b.data) { el.textContent = 'Working it out…'; return; }
    const P = a.data, T = b.data;
    const mkEl = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
    const n1 = (v) => Math.abs(v).toFixed(1);
    const vp = (v) => (Math.abs(v) < 0.05 ? 'even' : (v > 0 ? '+' : '−') + n1(v));
    const row = (k) => T.rows.find((r) => r.key === k);
    const sumGap = (keys) => d3.sum(keys.map(row).filter(Boolean), (r) => r.gap_round || 0);
    const topTot = d3.sum(T.rows, (r) => r.top_avg * r.per_round), herTot = d3.sum(T.rows, (r) => (r.her_avg || 0) * r.per_round);
    const sec = (title) => { const s = mkEl('div', 'margin-top:14px'); s.appendChild(mkEl('div', 'font-weight:600;font-size:15px;margin-bottom:6px', title)); el.appendChild(s); return s; };
    const p = (parent, text, css) => parent.appendChild(mkEl('div', 'font-size:14px;line-height:1.5;' + (css || ''), text));

    const head = mkEl('div', 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px');
    [['Nailah (simulated)', vp(herTot), 'on a typical tournament course'], ['Top 3 finishers', vp(topTot), 'same holes, real scores'], ['The gap', n1(herTot - topTot) + ' strokes', 'a round']].forEach(([l, v, s2], i) => {
      const t = mkEl('div', `border-radius:10px;padding:10px 12px;background:var(--cds-chart-grid)${i === 2 ? `;outline:2px solid ${dash.colors[1]}` : ''}`);
      t.append(mkEl('div', 'font-size:12px;color:var(--color-fg-muted)', l), mkEl('div', 'font-size:24px;font-weight:600', v), mkEl('div', 'font-size:12px;color:var(--color-fg-muted)', s2));
      head.appendChild(t);
    });
    el.appendChild(head);

    const s1 = sec('Where the strokes go');
    const lost = T.rows.filter((r) => r.gap_round != null && r.gap_round > 0).sort((x, y) => y.gap_round - x.gap_round).slice(0, 4);
    const mx = Math.max(0.1, ...lost.map((r) => r.gap_round));
    lost.forEach((r) => {
      const g = mkEl('div', 'display:grid;grid-template-columns:minmax(150px,190px) 1fr auto;gap:10px;align-items:center;margin:3px 0');
      const tr = mkEl('div', 'height:12px;border-radius:3px;background:var(--cds-chart-grid)');
      tr.appendChild(mkEl('div', `height:100%;width:${(r.gap_round / mx) * 100}%;border-radius:3px;background:var(--color-bad)`));
      g.append(mkEl('div', 'font-size:13px', r.type.replace(' · ', ', ')), tr, mkEl('div', 'font-size:13px;font-weight:600;min-width:70px;text-align:right', n1(r.gap_round) + ' a round'));
      s1.appendChild(g);
    });
    const p3 = ['p3b', 'p3c'].map(row).filter(Boolean);
    if (p3.length) {
      const n = d3.sum(p3, (r) => r.n), tp = Math.round(d3.sum(p3, (r) => r.top_parb * r.n) / n), hp = Math.round(d3.sum(p3, (r) => (r.her_parb || 0) * r.n) / n);
      p(s1, `Par 3s of 121–170 yds show ball control best: one swing, no driver. The top 3 make par or better ${tp}% of the time; Nailah ${hp}%.`, 'margin-top:6px');
    }

    const s2 = sec('What to practice, in this order');
    const W = P.wedge, PL = P.putt_lever, TR = P.levers.find((l) => l.key === 'trouble'), DR = P.levers.find((l) => l.key === 'drive');
    const items = [];
    if (W) items.push(['Wedges and short irons into the green', `Target: 1 in 4 shots from 100 yds and in, and on short par 3s, finishing within 4 yds (12 ft). Worth about ${n1(W.saved)} strokes a round by itself (she has ${W.per_round} wedges a round; ${W.today_in12 == null ? 'few' : W.today_in12 + '%'} finish that close now), and par 3s of 121–170 yds cost her ${n1(sumGap(['p3b', 'p3c']))} a round against the top 3.`, `Drill: wedge matrix stock swings to a 4-yd circle; 9-ball matrix. Retest: new wedge matrix + PDI session.`]);
    if (PL) items.push(['Putts from 4 to 10 ft', `${PL.how.replace('Halfway to a scratch player: ', 'Target: ')}. Worth about ${n1(PL.saved)} strokes a round. Together with the wedge target: ${n1(P.both)}, because closer wedges only pay off when those putts drop.`, 'Drill: 4-6-8 game and the 3-ft circle. Retest: 4-6-8 game on the Training page.']);
    if (TR || DR) items.push(['No doubles on long holes', `The top 3 double only ${row('p4d') ? row('p4d').top_dbl : '—'}% of long par 4s; the simulator has her at ${row('p4d') && row('p4d').her_dbl != null ? row('p4d').her_dbl : '—'}%. Play to the safe side and lay up to a full wedge instead of forcing it. Half as much trouble is worth about ${TR ? n1(TR.saved) : '—'} strokes; 10 more yards off the tee about ${DR ? n1(DR.saved) : '—'}.`, 'Drill: caddie-card tee aims; PDI 6-ball driver test; speed training. Retest: PDI driver /6, Rypstick.']);
    items.forEach(([t, body, drill], i) => {
      const c = mkEl('div', `display:grid;grid-template-columns:30px 1fr;gap:8px;padding:9px 10px;border-radius:10px;margin-bottom:6px;border:${i === 0 ? `2px solid ${dash.colors[1]}` : '1px solid var(--color-border-line)'}`);
      c.appendChild(mkEl('div', `width:24px;height:24px;border-radius:50%;background:${i === 0 ? dash.colors[1] : dash.colors[0]};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px`, String(i + 1)));
      const r = mkEl('div', '');
      r.append(mkEl('div', 'font-weight:600;font-size:14px', t), mkEl('div', 'font-size:13.5px;line-height:1.5;margin-top:2px', body), mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:3px', drill));
      c.appendChild(r); s2.appendChild(c);
    });

    if (P.putt) {
      const s3 = sec('Proof the practice shows up');
      p(s3, `Putting test ${P.putt.date ? d3.utcFormat('%b %-d')(new Date(P.putt.date)) : ''}: ${P.putt.rows.map((r) => `${r.ft} ft ${r.before}→${r.after}%`).join(', ')}. The simulator's score at ${P.course} moved from ${P.putt.before.toFixed(1)} to ${P.putt.after.toFixed(1)}${P.putt.saved > 0 ? `, about ${n1(P.putt.saved)} strokes a round` : ''}. Every new test you log on the Training page updates this report.`);
    }
    if (P.issues.length) {
      const s4 = sec('Check before trusting');
      P.issues.forEach((t) => p(s4, t, 'color:var(--color-warn)'));
    }
    el.appendChild(mkEl('div', 'font-size:12px;color:var(--color-fg-muted);margin-top:12px;line-height:1.45', `Top-3 numbers: ${T.scores} real hole scores from ${T.players} top-3 finishers in ${T.events} junior girls' tournaments. Nailah's numbers come from the simulator (her wedge matrix, putting test and estimates), not her own tournament scores yet; log rounds hole by hole to replace them. Benchmarks for "good": Shot Scope says scratch players average 31 ft from 100 yds and hit 70% of greens.`));
  });

  dash.draw('holeRows', (tb) => {
    const d = dash.data('sim_holes');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = String(r.hole);
      const vals = [r.hole, r.par, r.yards, r.approach + 'y', r.gir_pct + '%', r.par_or_better_pct + '%', r.convert_pct + '%', r.save_pct + '%', r.three_putt_pct + '%', r.double_pct + '%', r.expected.toFixed(2), r.actual == null ? '—' : r.actual, r.why];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 11 && r.actual != null) td.className = r.actual <= r.par ? 'good' : (r.actual >= r.par + 2 ? 'bad' : '');
        if (i === 7) td.className = r.save_pct < 25 ? 'bad' : (r.save_pct < 40 ? 'warn' : '');
        if (i === 6) td.className = r.convert_pct < 75 ? 'warn' : '';
        if (i === 12) td.className = 'wrapcell';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  dash.draw('holeTotal', (tf) => {
    const d = dash.data('sim_holes'), s = dash.data('sim_summary'), f = dash.data('par_funnel');
    tf.replaceChildren();
    if (d.status !== 'ok' || !d.data.length || s.status !== 'ok' || !s.data.length) return;
    const rs = d.data, sm = s.data[0], fn = f.status === 'ok' && f.data.length ? f.data[0] : null, n = rs.length;
    const acts = rs.filter((r) => r.actual != null);
    const cnt = (k) => f1(d3.sum(rs, (r) => r[k]) / 100);
    const tr = document.createElement('tr');
    tr.dataset.key = 'total';
    const vals = ['Total', sm.par, d3.sum(rs, (r) => r.yards), '', '',
      `${f1(sm.gir)} of ${n}`, `${fn ? f1(fn.par_or_better) : cnt('par_or_better_pct')} of ${n}`,
      fn ? fn.convert_pct + '%' : '', fn ? fn.save_pct + '%' : '', `${cnt('three_putt_pct')}`, `${f1(sm.doubles)}`,
      `${f1(sm.expected)} (${window.gsFmtVs(sm.vs_par)})`, acts.length === n ? String(d3.sum(acts, (r) => r.actual)) : '—',
      fn ? `${f1(fn.par_from_green)} pars from greens hit + ${f1(fn.saved)} saves = ${f1(fn.par_or_better)}; see below` : ''];
    vals.forEach((v, i) => {
      const td = document.createElement('th'); td.textContent = String(v);
      td.style.borderTop = '2px solid var(--color-border-line)';
      if (i === 13) td.className = 'wrapcell';
      if (i === 11) td.style.color = 'var(--color-fg)';
      tr.appendChild(td);
    });
    tf.appendChild(tr);
  });

  dash.draw('parWhyTxt', (el) => {
    const d = dash.data('par_funnel');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const t = d.data[0], s = d.data[1];
    let txt = `Per ${t.holes} holes she hits ${t.greens} greens and turns ${t.par_from_green} of them into par or better (${t.convert_pct}%); the other ${t.green_no_par} are 3-putts. She misses ${t.missed} greens and saves only ${t.saved} (${t.save_pct}%). That adds up to ${t.par_or_better} pars or better.`;
    if (s) {
      const gGap = s.par_from_green - t.par_from_green, sGap = s.saved - t.saved;
      txt += ` The scratch player makes ${s.par_or_better}: ${f1(gGap)} more from greens hit and ${f1(sGap)} more from saves. ` +
        (sGap >= gGap ? 'So the biggest gap is getting up and down after a missed green, then lag putting.' : 'So the biggest gap is hitting and converting greens, then saving the misses.');
    }
    el.textContent = txt;
  });

  const legend = (svg, parts, x0, maxX) => {
    let lx = x0, ly = 6;
    parts.forEach((p) => {
      const g = svg.append('g');
      g.append('rect').attr('width', 10).attr('height', 10).attr('rx', 2).style('fill', p.color);
      const t = g.append('text').attr('x', 14).attr('y', 9).text(p.label);
      const w = 14 + (t.node().getComputedTextLength() || p.label.length * 6) + 14;
      if (lx > x0 && lx + w - 14 > maxX) { lx = x0; ly += 16; }
      g.attr('transform', `translate(${lx},${ly})`);
      lx += w;
    });
    return ly + 18;
  };
  const textW = (svg, s) => { const t = svg.append('text').text(s); const w = t.node().getComputedTextLength() || s.length * 6; t.remove(); return w; };
  const funnel = (id) => (el) => {
    const d = dash.data(id);
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    el.replaceChildren();
    const rows = d.data, n = rows[0].holes;
    const W = Math.max(280, el.clientWidth), rowH = 30;
    const parts = [
      { key: 'par_from_green', label: 'Green hit, par', color: 'var(--color-ok)' },
      { key: 'saved', label: 'Missed, saved', color: 'color-mix(in srgb, var(--color-ok) 55%, var(--color-panel))' },
      { key: 'green_no_par', label: 'Green hit, 3-putt', color: 'var(--color-warn)' },
      { key: 'missed_no_par', label: 'Missed, not saved', color: 'var(--color-bad)' },
    ];
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('role', 'img').attr('aria-label', 'How each hole ends, per round, today and scratch');
    const labW = Math.max(...rows.map((r) => textW(svg, r.who))) + 10;
    const x = d3.scaleLinear().domain([0, n]).range([labW, W - 8]);
    const top = legend(svg, parts, 0, W);
    const H = top + rows.length * rowH + 20;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${top + i * rowH})`);
    g.append('text').attr('x', 0).attr('y', rowH / 2 + 4).text((r) => r.who);
    parts.forEach((p, k) => {
      const x0 = (r) => x(parts.slice(0, k).reduce((s, q) => s + r[q.key], 0));
      g.append('rect').attr('x', x0).attr('width', (r) => Math.max(0, x(r[p.key]) - x(0))).attr('y', 4).attr('height', rowH - 8).style('fill', p.color)
        .on('pointerenter pointermove', (ev, r) => {
          const [px, py] = d3.pointer(ev, el);
          tip.style('opacity', 1).text(`${r.who} · ${p.label}: ${r[p.key]} holes`).style('left', Math.min(px + 10, W - 200) + 'px').style('top', Math.max(0, py - 30) + 'px');
        })
        .on('pointerleave', () => tip.style('opacity', 0));
      g.append('text').attr('x', (r) => x0(r) + (x(r[p.key]) - x(0)) / 2).attr('y', rowH / 2 + 4).attr('text-anchor', 'middle')
        .style('fill', 'var(--color-bg)').style('pointer-events', 'none').text((r) => (x(r[p.key]) - x(0) > 26 ? r[p.key] : ''));
    });
    svg.append('text').attr('x', 0).attr('y', H - 4).text(`Bars = ${n} holes; green = par or better`);
  };
  dash.draw('parFunnel', funnel('par_funnel'));
  dash.draw('cParFunnel', funnel('card_funnel'));
  dash.draw('cParTxt', (el) => {
    const d = dash.data('card_funnel');
    if (d.status !== 'ok' || d.data.length < 2) { el.textContent = ''; return; }
    const t = d.data[0], s = d.data[1];
    el.textContent = `She makes about ${f1(t.par_or_better)} pars or better a round here; the scratch player makes ${f1(s.par_or_better)}. ` +
      `To close that gap the card goes after four numbers: greens hit ${f1(t.greens)} → ${f1(s.greens)}, missed greens saved ${f1(t.saved)} → ${f1(s.saved)}, ` +
      `missed and not saved ${f1(t.missed_no_par)} → ${f1(s.missed_no_par)}, and 3-putts ${f1(t.three_putts)} → ${f1(s.three_putts)}.`;
  });
  dash.draw('cParTargets', (tb) => {
    const d = dash.data('card_targets');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = r.part;
      [r.part, f1(r.today), f1(r.scratch), r.gap, r.holes, r.how].forEach((v, i) => { const td = document.createElement('td'); td.textContent = String(v); if (i >= 4) td.className = 'wrapcell'; tr.appendChild(td); });
      tb.appendChild(tr);
    });
  });
  dash.draw('cParRows', (tb) => {
    const d = dash.data('card_par');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = String(r.hole);
      const dot = { green: 'var(--color-ok)', yellow: 'var(--color-warn)', red: 'var(--color-bad)' }[r.light] || 'var(--color-fg-muted)';
      const vals = [r.hole, r.par, r.tee, r.shots || `${r.sim_left}y (${r.club_in})`, r.fairway_pct == null ? '—' : r.fairway_pct + '%', `${r.gir_now}% → ${r.gir_scr}%`, `${r.save_now}% → ${r.save_scr}%`, `${r.tp_now}% → ${r.tp_scr}%`, null, r.green_note, null];
      vals.forEach((v, j) => {
        const td = document.createElement('td');
        const i = j === 2 ? -1 : j > 2 ? j - 1 : j;
        if (i === -1) { td.textContent = String(v); td.style.textAlign = 'left'; tr.appendChild(td); return; }
        if (i === 7) {
          const s = document.createElement('span'); s.textContent = '● '; s.style.color = dot;
          td.append(s, document.createTextNode(`${r.target} (Safe miss: ${r.miss})`)); td.className = 'wrapcell';
        } else if (i === 9) {
          (r.rules ? r.rules.split(' | ') : []).forEach((t) => {
            const tag = document.createElement('span'); tag.textContent = t;
            tag.style.cssText = 'display:inline-block;margin:1px 4px 1px 0;padding:1px 6px;border-radius:999px;border:1px solid var(--color-border-line);font-size:11px;white-space:nowrap';
            if (/WATER|OB/.test(t)) tag.style.color = 'var(--color-bad)';
            else if (/ROUGH|CLUB UP/.test(t)) tag.style.color = 'var(--color-warn)';
            td.appendChild(tag);
          });
          td.style.textAlign = 'left';
        } else td.textContent = String(v);
        if (i === 8) td.className = 'wrapcell';
        if (i === 3 && r.rough) td.className = 'warn';
        if (i === 2) { td.style.whiteSpace = 'pre-line'; td.style.textAlign = 'left'; td.style.minWidth = '170px'; }
        if (i === 4 && r.gir_scr - r.gir_now >= 15) td.className = 'warn';
        if (i === 5 && r.save_now < 20) td.className = 'bad';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
      const nine = (from, to, name) => {
        const hs = d.data.filter((x) => x.hole >= from && x.hole <= to);
        if (!hs.length || r.hole !== to) return;
        const par = d3.sum(hs, (x) => x.par), now = d3.sum(hs, (x) => x.exp_now), scr = d3.sum(hs, (x) => x.exp_scr);
        const st = document.createElement('tr'); st.dataset.key = name;
        const th = document.createElement('th'); th.colSpan = 11; th.style.textAlign = 'left'; th.style.borderTop = '2px solid var(--color-border-line)';
        th.textContent = `${name} · par ${par} · today ${f1(now)} · scratch ${f1(scr)} · target ${Math.round((now + scr) / 2)} (halfway)`;
        st.appendChild(th); tb.appendChild(st);
      };
      nine(1, 9, 'Out'); nine(10, 18, 'In');
    });
  });
  const pb = document.getElementById('cPrint');
  const gsRoot = document.querySelector('.gs');
  const openCard = () => { document.querySelectorAll('#cardholes details').forEach((x) => { x.open = true; }); };
  // 3×5 index cards: 18 holes on 4 cards (9 holes on 2). Shots share one line, the green is a picture plus one line,
  // and nothing prints as "—"
  const ixShot = (s) => String(s).split('\n').filter((l) => !/^To the middle \(check the map/.test(l)).join(' · ')
    .replace(/ to the green/g, ' in').replace(/ → (\d+) left \(lay up\)/g, ' → lay up $1').replace(/ → (\d+) left/g, ' → $1 in');
  const ixSafe = (k) => String(k).replace(/\s*\(Targets tab\)\.?$/, '').replace(/ · biggest buffer.*$/, '')
    .replace(/^Safe spot:? /, 'Safe: ').replace(/(\d+) yds onto the green/, '$1 on').replace(/land (\d+) yds from the tee/, 'land $1')
    .replace(/(\d+) yds (left|right) of center/, (m, n, s) => `${n} ${s === 'left' ? 'L' : 'R'}`).replace(/, center$/, ', middle');
  const buildIndexCards = () => {
    const box = document.getElementById('cardIndex');
    const d = dash.data('card_rows');
    if (!box || d.status !== 'ok' || !d.data.length) return;
    box.replaceChildren();
    const cid = dash.params().c_course || 'lakemonticello_gold';
    const g = dash.data('card_gap');
    const name = g.status === 'ok' && g.data.length ? g.data[0].course : cid;
    const ok = (v) => v != null && String(v).trim() !== '' && String(v).trim() !== '—';
    const gt = dash.data('green_targets');
    const rows = d.data.map((r) => {
      const mini = window.gsGreenMini ? window.gsGreenMini(cid, r.hole) : null;
      const plan = [r.tee_shot || r.tee_plan, r.shot2, r.shot3].filter(ok).map(ixShot).filter(Boolean).join(' · ');
      let note;
      if (mini) {
        const other = String(r.hazards || '').replace(/\s*Green read \(lidar\):.*$/s, '').replace(' (see the Targets map)', '').trim();
        const gr = gt.status === 'ok' ? gt.data.find((x) => x.course_id === cid && Number(x.hole) === Number(r.hole)) : null;
        note = [other, window.gsGreenNote(cid, r.hole), ok(r.plan_note) ? ixSafe(r.plan_note) + '.' : '', gr ? `Flag ${gr.green_light}%.` : ''].filter(Boolean).join(' ');
      } else note = [r.hazards, r.plan_note].filter(ok).join(' ');
      return { r, mini, plan, note };
    });
    const hasNote = rows.some((x) => x.note), hasMini = rows.some((x) => x.mini);
    const nCards = rows.length > 9 ? 4 : 2;
    const sizes = Array.from({ length: nCards }, (_, i) => Math.floor(rows.length / nCards) + (i < rows.length % nCards ? 1 : 0));
    let k = 0;
    sizes.forEach((n, ci) => {
      const part = rows.slice(k, k + n); k += n;
      const page = document.createElement('div'); page.className = 'ixpage';
      const head = document.createElement('div'); head.className = 'ixhead';
      head.textContent = `${name} · holes ${part[0].r.hole}–${part[part.length - 1].r.hole} · ${dash.params().drive ?? 190}-yd drive · card ${ci + 1} of ${nCards}`;
      const tbl = document.createElement('table'); tbl.className = 'ixtable';
      part.forEach(({ r, mini, plan, note }) => {
        const tr = document.createElement('tr'); if (r.water) tr.className = 'water';
        const td = (cls) => { const c = document.createElement('td'); c.className = cls; tr.appendChild(c); return c; };
        const h = td('ixhole');
        const b = document.createElement('b'); b.textContent = String(r.hole); h.appendChild(b);
        h.appendChild(document.createTextNode(`P${r.par} · ${r.yards}`));
        h.appendChild(document.createElement('br'));
        h.appendChild(document.createTextNode(`GIR ${r.gir_pct}% · exp ${Number(r.expected).toFixed(1)}`));
        td('ixplan').textContent = plan;
        if (hasNote) td('ixnote').textContent = note;
        if (hasMini) { const c = td('ixmini'); if (mini) c.appendChild(mini); }
        tbl.appendChild(tr);
      });
      page.append(head, tbl); box.appendChild(page);
    });
  };
  window.gsBuildIndexCards = buildIndexCards;
  const tp = document.getElementById('tPrint');
  if (tp) tp.addEventListener('click', () => {
    buildIndexCards();
    if (gsRoot) gsRoot.classList.add('print-table');
    const n = document.getElementById('tPrintNote');
    if (n) n.hidden = false;
    try { window.print(); } catch (e) { /* blocked in the dashboard: Share > Export > PDF */ }
  });
  const ts = document.getElementById('tShot');
  if (ts) ts.addEventListener('click', async () => {
    const src = document.getElementById('cardtable');
    const box = document.getElementById('tShotBox'), img = document.getElementById('tShotImg'), msg = document.getElementById('tShotMsg');
    ts.disabled = true; ts.textContent = 'Taking screenshot…';
    try {
      const clone = src.cloneNode(true);
      ['tShot', 'tPrint', 'tPrintNote', 'tShotBox'].forEach((id) => { const e = clone.querySelector('#' + id); if (e) e.remove(); });
      const skip = new Set(['tShot', 'tPrint', 'tPrintNote', 'tShotBox']);
      const a = [src, ...src.querySelectorAll('*')].filter((e) => !e.closest || ![...skip].some((id) => e.closest('#' + id)));
      const b = [clone, ...clone.querySelectorAll('*')];
      a.forEach((e, i) => {
        const t = b[i]; if (!t) return;
        const cs = getComputedStyle(e); let s = '';
        for (let k = 0; k < cs.length; k++) { const p = cs[k]; s += `${p}:${cs.getPropertyValue(p)};`; }
        t.setAttribute('style', s);
      });
      const hd = clone.querySelector('h2'); const cs0 = document.querySelector('[data-draw="cCourseSel"]');
      if (hd) hd.textContent = `Caddie Card \u00b7 ${cs0 && cs0.selectedOptions[0] ? cs0.selectedOptions[0].text : ''} \u00b7 driver ${dash.params().drive ?? 190} yds`;
      const wrap = clone.querySelector('.wrap'); if (wrap) { wrap.style.overflow = 'visible'; wrap.style.maxHeight = 'none'; }
      const tbl = src.querySelector('table');
      const W = Math.ceil(Math.max(src.scrollWidth, tbl ? tbl.scrollWidth + 40 : 0));
      clone.style.width = W + 'px'; clone.style.margin = '0'; clone.style.background = getComputedStyle(document.body).backgroundColor === 'rgba(0, 0, 0, 0)' ? '#ffffff' : getComputedStyle(document.body).backgroundColor;
      const holder = document.createElement('div'); holder.style.cssText = 'position:fixed;left:-99999px;top:0'; holder.appendChild(clone.cloneNode(true)); document.body.appendChild(holder);
      const H = Math.ceil(holder.firstChild.getBoundingClientRect().height) + 4; holder.remove();
      const xml = new XMLSerializer().serializeToString(clone);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">${xml}</div></foreignObject></svg>`;
      const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      const im = new Image();
      await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = url; });
      const scale = 2, cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
      const ctx = cv.getContext('2d'); ctx.scale(scale, scale); ctx.drawImage(im, 0, 0);
      const course = (document.querySelector('[data-draw="cCourseSel"]') || {}).selectedOptions?.[0]?.text || 'course';
      const name = `Caddie card - ${course.replace(/[^\w\- ]+/g, '').trim()}.png`;
      const png = cv.toDataURL('image/png');
      img.src = png; box.hidden = false; msg.textContent = 'Screenshot ready. If the download didn\'t start, right-click the image and choose Save image or Copy image.';
      const dl = document.createElement('a'); dl.href = png; dl.download = name; document.body.appendChild(dl);
      try { dl.click(); } catch (e) { /* the preview below stays */ }
      dl.remove();
    } catch (e) {
      box.hidden = false; img.removeAttribute('src'); msg.textContent = 'This browser blocked the screenshot. Use Print / save as PDF instead.';
    } finally { ts.disabled = false; ts.textContent = 'Screenshot (PNG)'; }
  });
  const tc = document.getElementById('tShotClose');
  if (tc) tc.addEventListener('click', () => { document.getElementById('tShotBox').hidden = true; });
  if (pb) pb.addEventListener('click', () => {
    if (gsRoot) gsRoot.classList.remove('print-table');
    const tn = document.getElementById('tPrintNote'); if (tn) tn.hidden = true;
    openCard();
    const n = document.getElementById('cPrintNote');
    if (n) n.hidden = false;
    try { window.print(); } catch (e) { /* the dashboard blocks the print dialog; Share > Export > PDF prints this card */ }
  });
  window.addEventListener('beforeprint', openCard);

  const barChart = (el, rows, xKey, yKey, opts) => {
    el.replaceChildren();
    const W = Math.max(260, el.clientWidth), H = 220, m = { t: 10, r: 8, b: 26, l: 34 };
    const x = d3.scaleBand().domain(rows.map((r) => r[xKey])).range([m.l, W - m.r]).padding(0.15);
    const ymax = d3.max(rows, (r) => r[yKey]) || 1;
    const y = d3.scaleLinear().domain([Math.min(0, d3.min(rows, (r) => r[yKey])), ymax]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', opts.label);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(x.domain().filter((_, i) => x.domain().length <= 18 || i % 2 === 0)).tickSizeOuter(0))
      .call((g) => g.select('.domain').style('stroke', 'var(--cds-chart-axis)')).call((g) => g.selectAll('line').style('stroke', 'var(--cds-chart-axis)'));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(opts.yfmt || null))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').attr('x2', W - m.l - m.r).style('stroke', 'var(--cds-chart-grid)'));
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(r[xKey])).attr('width', x.bandwidth())
      .attr('y', (r) => y(Math.max(0, r[yKey]))).attr('height', (r) => Math.abs(y(r[yKey]) - y(0)))
      .attr('rx', 2).style('fill', (r) => (opts.color ? opts.color(r) : dash.colors[0]))
      .on('pointerenter pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.style('opacity', 1).text(opts.tip(r)).style('left', Math.min(px + 10, W - 150) + 'px').style('top', Math.max(0, py - 30) + 'px');
      })
      .on('pointerleave', () => tip.style('opacity', 0));
  };

  dash.draw('leakChart', (el) => {
    const d = dash.data('sim_holes');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    el.replaceChildren();
    const rows = [...d.data].map((r) => ({ ...r, bogey_pct: Math.max(0, 100 - r.par_or_better_pct - r.double_pct) })).sort((a, b) => b.over_par - a.over_par);
    const W = Math.max(280, el.clientWidth), rowH = 22, valW = 44;
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('role', 'img')
      .attr('aria-label', 'For each hole, share of par or better, bogey and double or worse, sorted by strokes lost');
    const lab = (r) => `#${r.hole} · par ${r.par} · ${r.yards}y`;
    const labW = Math.max(...rows.map((r) => textW(svg, lab(r)))) + 10;
    const x = d3.scaleLinear().domain([0, 100]).range([labW, W - valW]);
    const parts = [
      { key: 'par_or_better_pct', label: 'Par or better', color: 'var(--color-ok)' },
      { key: 'bogey_pct', label: 'Bogey', color: 'var(--color-warn)' },
      { key: 'double_pct', label: 'Double+', color: 'var(--color-bad)' },
    ];
    const lt = legend(svg, parts, labW, W - valW - 8);
    svg.append('text').attr('x', W).attr('y', lt - 6).attr('text-anchor', 'end').text('Lost');
    const top = lt + 4, H = top + rows.length * rowH + 4;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${top + i * rowH})`);
    g.append('text').attr('x', 0).attr('y', rowH / 2 + 4).text(lab);
    parts.forEach((p, k) => {
      g.append('rect')
        .attr('x', (r) => x(parts.slice(0, k).reduce((s, q) => s + r[q.key], 0)))
        .attr('width', (r) => Math.max(0, x(r[p.key]) - x(0)))
        .attr('y', 3).attr('height', rowH - 6).style('fill', p.color);
    });
    g.append('text').attr('x', W).attr('y', rowH / 2 + 4).attr('text-anchor', 'end').text((r) => '+' + r.over_par.toFixed(1));
    g.append('rect').attr('x', 0).attr('y', 0).attr('width', W).attr('height', rowH).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.style('opacity', 1).text(`Hole ${r.hole}: par or better ${r.par_or_better_pct}%, bogey ${r.bogey_pct}%, double+ ${r.double_pct}% · loses ${r.over_par.toFixed(2)} strokes · approach ${r.approach}y`)
          .style('left', Math.min(px + 10, W - 260) + 'px').style('top', Math.max(0, py - 30) + 'px');
      })
      .on('pointerleave', () => tip.style('opacity', 0));
  });
  dash.draw('puttChart', (el) => {
    const d = dash.data('curves_live');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    const at = (curve, x) => { const c = d.data.find((r) => r.curve === curve && Number(r.x) === x); return c ? Math.round(Number(c.y) * 100) : null; };
    const rows = [3, 4, 6, 8, 10].map((x) => ({ key: `${x} ft`, her: at('make', x), scratch: at('make_scratch', x) }));
    barChart(el, rows.map((r) => ({ key: r.key, score: r.her })), 'key', 'score', {
      label: 'Her make rate by distance (%)',
      color: () => dash.colors[0],
      tip: (r) => { const s = rows.find((x) => x.key === r.key); return `${r.key}: ${r.score}% (scratch about ${s.scratch}%)`; },
    });
  });

  dash.draw('roundRows', (tb) => {
    const d = dash.data('rounds_summary');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.round;
      const vals = [r.round, r.yards, r.score, (r.vs_par > 0 ? '+' : '') + r.vs_par, r.model == null ? '—' : r.model.toFixed(1), r.birdies, r.pars, r.bogeys, r.doubles, r.gir ?? '—', r.putts ?? '—'];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 2 && r.model != null) td.className = r.score <= r.model ? 'good' : 'warn';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  const simpleRows = (id, cols) => (tb) => {
    const d = dash.data(id);
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r[cols[0]];
      cols.forEach((c) => { const td = document.createElement('td'); td.textContent = r[c] == null ? '—' : String(r[c]); tr.appendChild(td); });
      tb.appendChild(tr);
    });
  };
  dash.draw('driverRows', simpleRows('driver', ['metric', 'value', 'note']));
  dash.draw('bagRows', simpleRows('bag', ['club', 'carry', 'dispersion_y']));

  dash.draw('noteList', (ul) => {
    const d = dash.data('notes');
    ul.replaceChildren();
    if (d.status !== 'ok') return;
    [...d.data].sort((a, b) => (a.date < b.date ? 1 : -1)).forEach((r) => {
      const li = document.createElement('li');
      const b = document.createElement('b'); b.textContent = `${d3.utcFormat('%b %-d')(new Date(r.date))} · ${r.course}: `;
      li.append(b, document.createTextNode(r.observation));
      ul.appendChild(li);
    });
  });

  dash.draw('proxChart', (el) => {
    const d = dash.data('shots'), a = dash.data('assumptions');
    if (d.status !== 'ok' || a.status !== 'ok') { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    const rows = d.data.filter((r) => r.approach_yds != null && r.approach_yds !== '').map((r) => ({ ...r, x: Number(r.approach_yds), y: Number(r.proximity_ft) }));
    const k = Number((a.data.find((r) => r.param === 'prox_ft_per_yd') || {}).value || 0.3);
    el.replaceChildren();
    const W = Math.max(260, el.clientWidth), H = 220, m = { t: 10, r: 10, b: 30, l: 34 };
    const x = d3.scaleLinear().domain([50, 180]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([0, Math.max(60, d3.max(rows, (r) => r.y) || 0)]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Approach distance versus proximity to the hole, with the model line');
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat((v) => v + 'y')).call((g) => g.selectAll('line,.domain').style('stroke', 'var(--cds-chart-axis)'));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => v + "'"))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').attr('x2', W - m.l - m.r).style('stroke', 'var(--cds-chart-grid)'));
    svg.append('line').attr('x1', x(50)).attr('x2', x(180)).attr('y1', y(50 * k)).attr('y2', y(180 * k)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 3');
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.x)).attr('cy', (r) => y(r.y)).attr('r', 5).style('fill', dash.colors[0])
      .on('pointerenter pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.style('opacity', 1).text(`${r.course} #${r.hole}: ${r.club} ${r.x}y to ${r.y} ft (${r.putts} putts)`).style('left', Math.min(px + 10, W - 200) + 'px').style('top', Math.max(0, py - 30) + 'px');
      })
      .on('pointerleave', () => tip.style('opacity', 0));
  });
  // tabs
  let lastSub = 'tour';
  const showTab = (id) => {
    document.querySelectorAll('.gs .page').forEach((p) => { p.hidden = p.id !== id; });
    if (id === 'tour' || id === 'field') lastSub = id;
    const top = id === 'field' ? 'tour' : id === 'targets' ? 'card' : id;
    document.querySelectorAll('.gs .tab').forEach((t) => { t.setAttribute('aria-selected', t.dataset.tab === top ? 'true' : 'false'); });
    document.querySelectorAll('.gs .subtab').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.sub === id ? 'true' : 'false'); });
    dash.setLink(id);
  };
  document.querySelectorAll('.gs .tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab === 'tour' ? lastSub : t.dataset.tab)));
  document.querySelectorAll('.gs .subtab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.sub)));
  window.gsShowTab = showTab;
  const h = (location.hash || '').replace('#', '');
  if (['better', 'sim', 'card', 'targets', 'tour', 'field', 'scratch', 'log', 'train'].includes(h)) showTab(h);

  // scratch controls
  const sMap = { sDrive: 's_drive', sDisp: 's_disp', sPutt: 's_putt', sChip: 's_chip' };
  const sDef = { s_drive: 190, s_disp: 1, s_putt: 0, s_chip: 1 };
  const syncS = () => Object.entries(sMap).forEach(([id, k]) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = String(dash.params()[k] ?? sDef[k]);
  });
  Object.entries(sMap).forEach(([id, k]) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => dash.setParams({ [k]: Number(el.value) }));
  });
  syncS();
  dash.onData(syncS);
  const ap = document.getElementById('sApply');
  if (ap) ap.addEventListener('click', () => {
    const r = dash.data('scratch_recipe');
    if (r.status === 'ok' && r.data.length) { const x = r.data[0]; dash.setParams({ s_drive: x.s_drive, s_disp: x.s_disp, s_putt: x.s_putt, s_chip: x.s_chip }); }
  });
  const rs = document.getElementById('sReset');
  if (rs) rs.addEventListener('click', () => dash.setParams(sDef));

  // caddie card page
  dash.onData(() => {
    const lm = (dash.params().c_course || 'lakemonticello_gold') === 'lakemonticello_gold';
    document.querySelectorAll('#cardv4, #carddiscuss').forEach((e) => { e.hidden = !lm; });
  });
  dash.draw('cCourseName', one('card_gap', 'course'));
  dash.draw('cCourseSel', (el) => {
    const d = dash.data('course_info'), c = dash.data('courses');
    const names = new Map();
    (c.status === 'ok' ? c.data : []).forEach((r) => { if (!names.has(r.course_id)) names.set(r.course_id, r.course); });
    const ids = (d.status === 'ok' ? d.data : []).map((r) => r.course_id).filter((id) => names.has(id));
    el.replaceChildren(...ids.sort((a, b) => names.get(a).localeCompare(names.get(b))).map((id) => new Option(names.get(id), id)));
    el.value = dash.params().c_course || 'lakemonticello_gold';
    el.onchange = () => dash.setParams({ c_course: el.value });
  });
  dash.draw('cDrive', (el) => { el.textContent = String(dash.params().drive ?? 190); });
  dash.draw('cGap', one('card_gap', 'avg_longer'));
  dash.draw('cMore', one('card_gap', 'holes_longer'));
  dash.draw('cExp', one('card_gap', 'expected', f1));
  dash.draw('cardRows', (tb) => {
    const d = dash.data('card_rows');
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = String(r.hole);
      if (r.water) tr.className = 'water';
      const cid = dash.params().c_course || 'lakemonticello_gold';
      const mini = window.gsGreenMini ? window.gsGreenMini(cid, r.hole) : null;
      // lidar-mapped holes: the green read shrinks to one line and the key becomes the green picture
      const hz = mini ? [String(r.hazards || '').replace(/\s*Green read \(lidar\):.*$/s, '').trim(), window.gsGreenNote(cid, r.hole)].filter(Boolean).join(' ') : r.hazards;
      const key = mini ? String(r.plan_note || '').replace(/\s*\(Targets tab\)\.?$/, '').replace(/^Safe spot: /, 'Safe spot ') : r.plan_note;
      const vals = [r.hole, r.par, r.yards, hz || '—', r.tee_shot || r.tee_plan, r.shot2 || '—', r.shot3 || '—', r.gir_pct + '%', r.expected.toFixed(2), key];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 9 || i === 3) td.className = 'wrapcell';
        if (i >= 4 && i <= 6) { td.className = 'shotcell'; if (v === '—') td.classList.add('muted'); }
        if (i === 9 && mini) { td.classList.add('keycell'); const p = document.createElement('div'); p.textContent = String(v); td.replaceChildren(mini, p); }
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    // hide any column that is empty for every hole on this course (e.g. no researched hazards)
    const ths = [...tb.closest('table').querySelectorAll('thead th')];
    ths.forEach((th, i) => {
      const empty = [...tb.rows].every((tr) => { const s = ((tr.cells[i] || {}).textContent || '').trim(); return !s || s === '—'; });
      th.hidden = empty;
      [...tb.rows].forEach((tr) => { if (tr.cells[i]) tr.cells[i].hidden = empty; });
    });
    if (window.gsBuildIndexCards) window.gsBuildIndexCards();
  });

  // tour courses page
  dash.draw('tDrive', (el) => { el.textContent = String(dash.params().drive ?? 190); });
  dash.draw('tDrive2', (el) => { el.textContent = String(dash.params().drive ?? 190); });
  // one course pick drives every tournament view: open the course's biggest tournament
  window.gsPickCourse = (cid) => {
    const ev = dash.data('tour_events');
    const here = ev.status === 'ok' ? ev.data.filter((e) => e.course_id === cid).sort((a, b) => b.rows - a.rows) : [];
    dash.setParams({ t_course: cid, t_event: here.length ? here[0].event_id : 0 });
  };
  dash.draw('tourRows', (tb) => {
    const d = dash.data('tour_rank'), fd = dash.data('fs_fit');
    const fit = fd.status === 'ok' ? fd.data : [];
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = r.course;
      const f = fit.find((x) => x.course_id === r.course_id);
      const vals = [r.course, r.circuit || '—', r.yards, r.par, r.rating == null ? '—' : r.rating.toFixed(1), r.slope ?? '—', r.expected.toFixed(1), '+' + r.vs_par.toFixed(1), r.gir.toFixed(1), r.doubles.toFixed(1),
        f ? `${f.short} / ${f.mid} / ${f.long}` : '—', f ? sgn(f.gap, 1) : '—'];
      vals.forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v);
        if (i === 0) td.className = 'wrapcell';
        if (i === 11 && f) { td.style.color = f.gap <= 3 ? 'var(--color-ok)' : f.gap <= 6 ? 'var(--color-warn)' : 'var(--color-bad)'; td.style.fontWeight = '600'; }
        tr.appendChild(td);
      });
      tr.style.cursor = 'pointer';
      tr.title = 'Open this course on the Tournament view';
      tr.onclick = () => { window.gsPickCourse(r.course_id); window.gsShowTab('tour'); document.getElementById('tour').scrollIntoView(); };
      tb.appendChild(tr);
    });
  });

  // hole-number labels beside scatter dots: try right, left, above, below; skip a label (or merge it) when every spot is taken
  window.gsDotLabels = (svg, rows, fx, fy, W) => {
    const boxes = rows.map((r) => ({ x0: fx(r) - 7, x1: fx(r) + 7, y0: fy(r) - 7, y1: fy(r) + 7 }));
    const hit = (b) => boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
    const groups = d3.groups(rows, (r) => Math.round(fx(r)) + '|' + Math.round(fy(r)));
    const g = svg.append('g').style('pointer-events', 'none');
    groups.forEach(([, rs]) => {
      const t = rs.map((r) => r.hole).join(','), w = 6 * t.length + 2, cx = fx(rs[0]), cy = fy(rs[0]);
      const spots = [[cx + 9, cy + 4, 'start'], [cx - 9, cy + 4, 'end'], [cx, cy - 10, 'middle'], [cx, cy + 18, 'middle']];
      for (const [lx, ly, a] of spots) {
        const x0 = a === 'start' ? lx : a === 'end' ? lx - w : lx - w / 2;
        const b = { x0, x1: x0 + w, y0: ly - 10, y1: ly + 1 };
        if (b.x0 < 0 || b.x1 > W || hit(b)) continue;
        boxes.push(b);
        g.append('text').attr('x', lx).attr('y', ly).attr('text-anchor', a).style('font-size', '10px').text(t);
        break;
      }
    });
  };
  const sgn = (v, dp) => (v == null ? '—' : (v > 0 ? '+' : '') + Number(v).toFixed(dp ?? 1));
  const tableRows = (id, cols, opts) => (tb) => {
    const d = dash.data(id);
    tb.replaceChildren();
    if (d.status !== 'ok') return;
    d.data.forEach((r) => {
      const tr = document.createElement('tr');
      tr.dataset.key = String(r[opts.key]);
      if (opts.rowClass) { const c = opts.rowClass(r); if (c) tr.className = c; }
      cols.forEach((c) => {
        const td = document.createElement('td');
        const v = typeof c === 'function' ? c(r) : r[c];
        td.textContent = v == null || v === '' ? '—' : String(v);
        if (opts.cls) { const k = opts.cls(c, r); if (k) td.className = k; }
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  };

  // practice round
  dash.draw('ppTxt', (el) => {
    const d = dash.data('practice_plan');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const tot = d3.sum(d.data, (r) => r.max + r.bonus_max), main = d3.sum(d.data, (r) => r.max);
    const cnt = d3.rollups(d.data, (v) => v.length, (r) => r.type).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${n} ${t.toLowerCase()}`).join(', ');
    const sel = document.querySelector('[data-draw="cCourseSel"]');
    const course = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].text : 'this course';
    el.textContent = `A practice round for ${course} at a ${dash.params().drive ?? 190}-yd drive: ${cnt}. ${main} mission points${tot > main ? ` plus ${tot - main} green-read bonus` : ''}. Target: ${Math.round(0.6 * main)} points is tournament-ready; ${Math.round(0.8 * main)} is a great day.`;
  });
  dash.draw('ppWarmRows', tableRows('practice_warmup', ['club', 'yards', 'kind', 'holes', 'balls'], { key: 'club' }));
  dash.draw('ppRows', tableRows('practice_plan', ['hole', 'par', 'type', 'mission', 'score', 'bonus', (r) => (r.bonus_max ? `${r.max} + ${r.bonus_max}` : String(r.max)), () => '____'],
    { key: 'hole', cls: (c) => (c === 'mission' || c === 'score' || c === 'bonus' ? 'wrapcell' : '') }));
  dash.draw('ppFinishRows', tableRows('practice_finish', ['skill', 'why', 'drill', 'pass', 'cue'], { key: 'skill', cls: (c) => (c === 'skill' ? '' : 'wrapcell') }));

  // tour hole-by-hole detail
  dash.draw('tCourseSel', (el) => {
    const c = dash.data('courses');
    const g = d3.groups(c.status === 'ok' ? c.data : [], (r) => r.course_id).filter(([, hs]) => hs.length === 18);
    el.replaceChildren(...g.sort((a, b) => a[1][0].course.localeCompare(b[1][0].course)).map(([id, hs]) => new Option(hs[0].course, id)));
    el.value = dash.params().t_course || 'danville_white';
    el.onchange = () => window.gsPickCourse(el.value);
  });
  dash.draw('tEventSel', (el) => {
    const d = dash.data('tour_events');
    const cid = dash.params().t_course || 'danville_white';
    const rows = d.status === 'ok' ? d.data.filter((e) => e.course_id === cid) : [];
    el.replaceChildren(...(rows.length ? rows.map((e) => new Option(`${e.event} (${e.players} players)`, String(e.event_id))) : [new Option('No girls tournament here yet', '0')]));
    const want = Number(dash.params().t_event);
    el.value = rows.some((e) => e.event_id === want) ? String(want) : (rows.length ? String([...rows].sort((a, b) => b.rows - a.rows)[0].event_id) : '0');
    if (Number(el.value) !== want) setTimeout(() => dash.setParams({ t_event: Number(el.value) }), 0);
    el.disabled = !rows.length;
    el.onchange = () => dash.setParams({ t_event: Number(el.value) });
  });
  dash.draw('tEventChips', (el) => {
    const d = dash.data('tour_events'), c = dash.data('courses');
    el.replaceChildren();
    if (d.status !== 'ok' || c.status !== 'ok') return;
    const ids = new Set(c.data.map((r) => r.course_id));
    const cid = dash.params().t_course || 'danville_white', cur = Number(dash.params().t_event);
    const here = d.data.filter((e) => e.course_id === cid);
    const active = here.find((e) => e.event_id === cur) || [...here].sort((a, b) => b.rows - a.rows)[0];
    d.data.filter((e) => ids.has(e.course_id)).sort((a, b) => a.event.localeCompare(b.event)).forEach((e) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn';
      b.textContent = e.event; b.title = `${e.players} players · ${e.holes} holes`;
      if (active && active.event_id === e.event_id) { b.style.background = 'var(--color-fg)'; b.style.color = 'var(--color-bg)'; b.setAttribute('aria-pressed', 'true'); }
      b.onclick = () => dash.setParams({ t_course: e.course_id, t_event: e.event_id });
      el.appendChild(b);
    });
  });
  dash.draw('ttExp', one('tour_tiles', 'expected', f1));
  dash.draw('ttPar', (el) => { const d = dash.data('tour_tiles'); el.textContent = d.status === 'ok' && d.data.length ? `Par ${d.data[0].par} (${window.gsFmtVs(d.data[0].vs_par)})` : '—'; });
  dash.draw('ttGir', one('tour_tiles', 'gir', f1));
  dash.draw('ttPutts', one('tour_tiles', 'putts', f1));
  dash.draw('ttDbl', one('tour_tiles', 'doubles', f1));
  dash.draw('ttGapWin', one('tour_tiles', 'gap_win', (v) => (v > 0 ? '+' : '') + f1(v)));
  dash.draw('ttGapWinLbl', (el) => { const d = dash.data('tour_tiles'); const r = d.status === 'ok' && d.data.length ? d.data[0] : null; el.textContent = r && r.winner != null ? `vs ${r.winner_name} (${r.winner} per ${r.board_holes} holes)` : r && r.board_holes ? 'no finishing positions in this event\'s data' : 'no tournament at this course yet'; });
  dash.draw('ttGapT5', one('tour_tiles', 'gap_top5', (v) => (v > 0 ? '+' : '') + f1(v)));
  dash.draw('ttGapT5Lbl', (el) => { const d = dash.data('tour_tiles'); const r = d.status === 'ok' && d.data.length ? d.data[0] : null; el.textContent = r && r.top5 != null ? `vs top-${r.top5_n} average ${r.top5}` : r && r.board_holes ? 'no finishing positions in this event\'s data' : 'no tournament at this course yet'; });
  const parCol = { 3: dash.colors[2], 4: dash.colors[0], 5: dash.colors[1] };
  dash.draw('tCmpChart', (el) => {
    const d = dash.data('tour_holes_cmp');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : 'No girls tournament for this course yet.'; return; }
    el.replaceChildren();
    const rows = d.data, W = Math.max(300, el.clientWidth), H = 276, m = { t: 50, r: 10, b: 40, l: 38 };
    const x = d3.scaleBand().domain(rows.map((r) => String(r.hole))).range([m.l, W - m.r]).padding(0.2);
    const xi = d3.scaleBand().domain(['field', 'winner']).range([0, x.bandwidth()]).padding(0.08);
    const vals = rows.flatMap((r) => [r.field, r.winner ?? 0]);
    const y = d3.scaleLinear().domain([Math.min(-0.5, d3.min(vals)), Math.max(0.5, d3.max(vals))]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Winner and field average score to par on each hole');
    legend(svg, [{ label: 'Field average', color: 'var(--cds-chart-axis)' }, { label: rows[0].winner_name ? `Winner (${rows[0].winner_name})` : 'Winner', color: dash.colors[0] }, { label: 'Double+ rate, red when 20%+', color: 'var(--color-bad)' }], m.l, W);
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((v) => (v > 0 ? '+' : '') + v))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').attr('x2', W - m.l - m.r).style('stroke', 'var(--cds-chart-grid)'));
    svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(0)).attr('y2', y(0)).style('stroke', 'var(--cds-chart-axis)');
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r) => `translate(${x(String(r.hole))},0)`);
    const bar = (key, fill) => g.append('rect').attr('x', xi(key)).attr('width', xi.bandwidth())
      .attr('y', (r) => y(Math.max(0, r[key] ?? 0))).attr('height', (r) => Math.abs(y(r[key] ?? 0) - y(0))).attr('rx', 1).style('fill', fill);
    bar('field', 'var(--cds-chart-axis)'); bar('winner', dash.colors[0]);
    g.append('text').attr('x', x.bandwidth() / 2).attr('y', H - m.b + 14).attr('text-anchor', 'middle').text((r) => r.hole);
    g.append('text').attr('x', x.bandwidth() / 2).attr('y', H - m.b + 26).attr('text-anchor', 'middle').style('font-size', '9px').style('fill', (r) => parCol[r.par]).text((r) => 'P' + r.par);
    g.append('text').attr('x', x.bandwidth() / 2).attr('y', m.t - 4).attr('text-anchor', 'middle').style('font-size', '9px')
      .style('fill', (r) => (r.dbl >= 20 ? 'var(--color-bad)' : 'var(--cds-text-secondary)')).style('font-weight', (r) => (r.dbl >= 20 ? 700 : 400)).text((r) => (x.step() < 26 ? String(r.dbl) : r.dbl + '%'));
    g.append('rect').attr('x', 0).attr('y', m.t).attr('width', x.bandwidth()).attr('height', H - m.t - m.b).style('fill', 'transparent')
      .on('pointerenter pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.style('opacity', 1).text(`Hole ${r.hole} · par ${r.par} · ${r.yards} yds: field ${sgn(r.field, 2)}, winner ${sgn(r.winner, 2)}, double+ ${r.dbl}%, Nailah ${sgn(r.nailah, 2)}`)
          .style('left', Math.min(px + 10, W - 280) + 'px').style('top', Math.max(0, py - 30) + 'px');
      }).on('pointerleave', () => tip.style('opacity', 0));
  });
  dash.draw('tBlowChart', (el) => {
    const d = dash.data('tour_holes_cmp');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    el.replaceChildren();
    const rows = d.data, W = Math.max(280, el.clientWidth), H = 240, m = { t: 26, r: 12, b: 30, l: 40 };
    const x = d3.scaleLinear().domain(d3.extent(rows, (r) => r.yards)).nice().range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([0, Math.max(30, d3.max(rows, (r) => r.dbl))]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Hole length against the field double-or-worse rate, by par');
    legend(svg, [3, 4, 5].filter((p) => rows.some((r) => r.par === p)).map((p) => ({ label: 'Par ' + p, color: parCol[p] })), m.l, W);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => v + 'y')).call((g) => g.selectAll('line,.domain').style('stroke', 'var(--cds-chart-axis)'));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => v + '%'))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').attr('x2', W - m.l - m.r).style('stroke', 'var(--cds-chart-grid)'));
    [3, 4, 5].forEach((p) => {
      const h = rows.filter((r) => r.par === p); if (h.length < 3) return;
      const mx = d3.mean(h, (r) => r.yards), my = d3.mean(h, (r) => r.dbl), sxx = d3.sum(h, (r) => (r.yards - mx) ** 2); if (!sxx) return;
      const b = d3.sum(h, (r) => (r.yards - mx) * (r.dbl - my)) / sxx, [lo, hi] = d3.extent(h, (r) => r.yards);
      svg.append('line').attr('x1', x(lo)).attr('x2', x(hi)).attr('y1', y(Math.max(0, my + b * (lo - mx)))).attr('y2', y(Math.max(0, my + b * (hi - mx)))).style('stroke', parCol[p]).style('stroke-dasharray', '4 3');
    });
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.yards)).attr('cy', (r) => y(r.dbl)).attr('r', 6).style('fill', (r) => parCol[r.par])
      .on('pointerenter pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.style('opacity', 1).text(`Hole ${r.hole} · par ${r.par} · ${r.yards} yds: double+ ${r.dbl}% (triple+ ${r.triple}%), field ${sgn(r.field, 2)}`).style('left', Math.min(px + 10, W - 260) + 'px').style('top', Math.max(0, py - 30) + 'px'); })
      .on('pointerleave', () => tip.style('opacity', 0));
    window.gsDotLabels(svg, rows, (r) => x(r.yards), (r) => y(r.dbl), W);
  });
  dash.draw('tTrendRows', tableRows('tour_trend', ['group', 'holes', (r) => sgn(r.field, 2), (r) => sgn(r.winner, 2), (r) => (r.gain_round == null ? '—' : r.gain_round.toFixed(1)), (r) => r.dbl + '%', 'worst', (r) => (r.per25 == null ? '—' : sgn(r.per25, 1) + ' pts'), (r) => sgn(r.nailah, 2)],
    { key: 'group', rowClass: (r) => (r.group === 'All holes' ? 'water' : '') }));
  dash.draw('tTrendTxt', (el) => {
    const d = dash.data('tour_trend'), c = dash.data('tour_holes_cmp');
    if (d.status !== 'ok' || !d.data.length || c.status !== 'ok') { el.textContent = 'No girls tournament from this course is in the database yet: click one of the tournaments above.'; return; }
    const pars = d.data.filter((r) => r.group !== 'All holes' && r.gain_round != null).sort((a, b) => b.gain_round - a.gain_round);
    const blow = [...c.data].filter((r) => r.dbl >= 20).sort((a, b) => b.dbl - a.dbl);
    const lenUp = d.data.filter((r) => r.per25 != null && r.per25 >= 3).map((r) => `${r.group.toLowerCase()}s (+${r.per25} pts per 25 yds)`);
    const edge = c.data.filter((r) => r.dbl >= 20 && r.n_dbl <= r.dbl - 5).map((r) => r.hole);
    let t = c.data[0].winner_name ? `${c.data[0].winner_name} won ${c.data[0].event}` : `${c.data[0].event}: finishing positions aren't in this data, so there is no winner line`;
    t += pars.length ? ` mostly on the ${pars[0].group.toLowerCase()}s (${pars[0].gain_round.toFixed(1)} strokes a round better than the field)` : '';
    t += '. ';
    t += blow.length ? `Blow-up holes (20%+ of the field made double or worse): ${blow.map((r) => `#${r.hole} (${r.dbl}%)`).join(', ')}. ` : 'No hole gave 20% of the field a double or worse. ';
    t += lenUp.length ? `Longer holes produce more blow-ups on the ${lenUp.join(' and ')}. ` : 'Length alone does not drive the blow-ups here, so hazards and greens matter more. ';
    t += edge.length ? `Where Nailah can beat expectations: on ${edge.map((h) => '#' + h).join(', ')} her lay-up plan keeps her double chance below the field's, so a steady bogey there gains strokes on most of the field.` : '';
    el.textContent = t;
  });
  const cmpRows = tableRows('tour_holes_cmp', ['hole', 'par', 'yards', 'rank', (r) => sgn(r.field, 2), (r) => sgn(r.winner, 2), (r) => (r.gain == null ? '—' : sgn(r.gain, 2)), (r) => r.birdie + '%', (r) => r.dbl + '%', (r) => sgn(r.nailah, 2), (r) => r.n_dbl + '%', 'edge'],
    { key: 'hole', rowClass: (r) => (r.dbl >= 20 ? 'water' : ''), cls: (c, r) => (c === 'edge' ? 'wrapcell' : '') });
  dash.draw('tCmpRows', (tb) => {
    cmpRows(tb);
    tb.querySelectorAll('tr').forEach((tr) => {
      const td = tr.firstElementChild, h = Number(tr.dataset.key);
      if (!td || !h) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.style.padding = '1px 8px'; b.textContent = String(h);
      b.title = 'Open this hole on the Caddie card';
      b.onclick = () => { dash.setParams({ c_course: dash.params().t_course, c_hole: h }); window.gsShowTab('card'); };
      td.replaceChildren(b);
    });
  });
  dash.draw('tBoardRows', tableRows('tour_board', [(r) => r.pos || '—', 'player', 'rounds', 'holes', (r) => r.per_round, (r) => sgn(r.to_par_round, 1), (r) => (r.to_par == null ? '—' : sgn(r.to_par, 0))],
    { key: 'player', rowClass: (r) => (r.me ? 'water' : '') }));
  dash.draw('tBoardTxt', (el) => {
    const d = dash.data('tour_board');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = 'No girls tournament from this course is in the database yet.'; return; }
    const me = d.data.find((r) => r.me), worse = me ? d.data.filter((r) => !r.me && r.to_par_round > me.to_par_round).length : 0;
    el.textContent = me ? `Projected per round at her driver distance: ${me.per_round} (${sgn(me.to_par_round, 1)}), ${me.pos}. ${worse ? worse + ' listed player' + (worse > 1 ? 's' : '') + ' scored worse.' : 'Every listed player scored better: this leaderboard shows only the leaders, so paste the full field to see where she really lands.'}` : '';
  });
  dash.draw('tDetailTxt', (el) => {
    const d = dash.data('tour_detail');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const r = d.data, par = d3.sum(r, (x) => x.par), exp = d3.sum(r, (x) => x.exp);
    const three = r.filter((x) => x.par === 4 && /Three-shot|Lay up/.test(x.plan)).map((x) => x.hole);
    const scoring = r.filter((x) => /attack|Already a wedge/.test(x.plan + x.birdie)).map((x) => x.hole);
    let t = `At a ${r[0].drive}-yd drive she is expected to shoot ${f1(exp)} (${window.gsFmtVs(exp - par)}) here with smart course management. `;
    if (three.length) t += `Par 4s she should play as three-shot holes or lay up on: ${three.join(', ')}. `;
    if (scoring.length) t += `Scoring holes where she has a wedge in: ${scoring.join(', ')}. `;
    if (r[0].event) {
      const f = r.filter((x) => x.field != null), fld = d3.sum(f, (x) => x.field), win = f.every((x) => x.winner != null) ? d3.sum(f, (x) => x.winner) : null;
      const better = f.filter((x) => x.vs_field <= 0).map((x) => x.hole);
      t += `In ${r[0].event} the listed field averaged ${window.gsFmtVs(fld)} over these ${f.length} holes` + (win != null ? ` and ${r[0].winner_name} shot ${win}` : '') + '. ';
      t += better.length ? `She is expected to match or beat the field average on hole${better.length > 1 ? 's' : ''} ${better.join(', ')}.` : 'She is expected to trail the field on every hole, so the plan is to limit doubles and take par where the wedge holes give it.';
    } else t += 'No girls tournament from this course is in the database yet, so the field and winner columns are empty.';
    el.textContent = t;
  });
  const holeStrip = (r, W) => {
    const H = 44, m = 8, x = d3.scaleLinear().domain([0, r.yards]).range([m, W - m - 10]);
    const svg = d3.create('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', `Hole ${r.hole} plan: ${r.shots.replace(/\|/g, ', ')}`);
    svg.append('line').attr('x1', x(0)).attr('x2', x(r.yards)).attr('y1', 18).attr('y2', 18).style('stroke', 'var(--color-border-line)').style('stroke-width', 6).style('stroke-linecap', 'round');
    const cols = [dash.colors[0], dash.colors[1], dash.colors[2]];
    let at = 0;
    r.shots.split('|').forEach((s, i) => {
      const [n, d] = s.split(':'); const dd = Number(d);
      svg.append('line').attr('x1', x(at)).attr('x2', x(Math.min(r.yards, at + dd))).attr('y1', 18).attr('y2', 18).style('stroke', cols[i % 3]).style('stroke-width', 6);
      svg.append('circle').attr('cx', x(Math.min(r.yards, at + dd))).attr('cy', 18).attr('r', 4).style('fill', cols[i % 3]);
      svg.append('text').attr('x', x(at + dd / 2)).attr('y', 38).attr('text-anchor', 'middle').style('font-size', '10px').style('fill', 'var(--cds-text-secondary)').text(`${n} ${dd}`);
      at += dd;
    });
    svg.append('circle').attr('cx', x(r.yards)).attr('cy', 18).attr('r', 8).style('fill', 'none').style('stroke', 'var(--color-ok)').style('stroke-width', 2);
    return svg.node();
  };
  dash.draw('tHoles', (el) => {
    const d = dash.data('tour_detail');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    el.replaceChildren();
    const W = 300;
    d.data.forEach((r) => {
      const c = document.createElement('div'); c.className = 'plancard';
      const h3 = document.createElement('h3'); h3.textContent = `Hole ${r.hole} · par ${r.par} · ${r.yards} yds` + (r.hcp ? ` · HCP ${r.hcp}` : ''); c.appendChild(h3);
      const stats = document.createElement('div'); stats.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0';
      const pill = (label, v, cls) => { const s = document.createElement('span'); s.textContent = `${label} ${v}`; s.style.cssText = 'padding:1px 8px;border-radius:999px;border:1px solid var(--color-border-line);font-size:11px;white-space:nowrap'; if (cls) s.className = cls; stats.appendChild(s); };
      if (r.winner != null) pill('Winner', `${r.winner} (${sgn(r.winner - r.par, 1)})`, r.winner < r.par ? 'good' : r.winner > r.par ? 'bad' : '');
      if (r.field != null) pill('Field', sgn(r.field, 2), r.field >= 0.75 ? 'bad' : r.field <= 0.1 ? 'good' : '');
      if (r.field_double != null) pill('Field double+', r.field_double + '%');
      pill('Nailah', `${r.exp.toFixed(1)} (${sgn(r.exp_to_par, 1)})`, r.vs_field != null && r.vs_field <= 0 ? 'good' : '');
      pill('Par+', r.par_pct + '%'); pill('Double+', r.dbl_pct + '%', r.dbl_pct >= 25 ? 'bad' : '');
      if (r.go != null) pill('Green if going for it', r.go + '%', r.go < 40 ? 'warn' : 'good');
      c.appendChild(stats);
      c.appendChild(holeStrip(r, W));
      const pl = document.createElement('p'); const b1 = document.createElement('b'); b1.textContent = 'Plan: '; pl.append(b1, document.createTextNode(r.plan)); c.appendChild(pl);
      const bp = document.createElement('p'); const b2 = document.createElement('b'); b2.textContent = 'For birdie: '; bp.append(b2, document.createTextNode(r.birdie)); c.appendChild(bp);
      if (r.hazards) { const hp = document.createElement('p'); hp.className = 'muted'; hp.textContent = 'Hazards: ' + r.hazards; c.appendChild(hp); }
      el.appendChild(c);
    });
  });

  // (The retired "Path to scratch" page draws are left out of this copy: that page is switched off in the live dashboard.)

  // field scoring page
  dash.draw('fsEventSel', (el) => {
    const d = dash.data('fs_events');
    const rows = d.status === 'ok' ? d.data : [];
    el.replaceChildren(...[...rows].sort((a, b) => a.event.localeCompare(b.event)).map((r) => new Option(`${r.event} · ${r.course}${r.season ? ' · ' + r.season : ''} (${r.players} players, ${r.holes_per_round} holes)`, String(r.event_id))));
    el.value = String(dash.params().fs_event ?? 5);
    el.onchange = () => dash.setParams({ fs_event: Number(el.value) });
  });
  dash.draw('fsEventRows', tableRows('fs_events', ['event', 'course', 'division', (r) => r.tees || '—', (r) => r.season || '—', 'players', 'rounds', 'holes_per_round'], { key: 'event_id' }));
  dash.draw('fsDiffChart', (el) => {
    const d = dash.data('fs_difficulty');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    const n = d.data.length;
    barChart(el, d.data.map((r) => ({ ...r, key: String(r.hole) })), 'key', 'field', {
      label: 'Average score to par on each hole for the field',
      yfmt: (v) => (v > 0 ? '+' : '') + v,
      color: (r) => (r.rank <= 3 ? 'var(--color-bad)' : r.rank > n - 3 ? 'var(--color-ok)' : dash.colors[0]),
      tip: (r) => `Hole ${r.hole} (par ${r.par}${r.yards ? ', ' + r.yards + ' yds' : ''}): field ${sgn(r.field, 2)}, winner ${sgn(r.winner, 2)}, birdies ${r.birdie_pct}%, double+ ${r.double_pct}% · rank ${r.rank} of ${n}`,
    });
  });
  dash.draw('fsDiffRows', tableRows('fs_difficulty', ['hole', 'par', (r) => r.yards ?? '—', 'rank', (r) => sgn(r.field, 2), (r) => sgn(r.top3, 2), (r) => sgn(r.winner, 2), (r) => r.birdie_pct + '%', (r) => r.double_pct + '%', 'plan'],
    { key: 'hole', cls: (c, r) => (c === 'plan' ? 'wrapcell' : (c === 'rank' ? (r.rank <= 3 ? 'bad' : '') : '')) }));
  dash.draw('fsDistRows', tableRows('fs_distance', [(r) => 'Par ' + r.par, 'holes', 'shortest', 'longest', (r) => (r.per25 == null ? '—' : sgn(r.per25, 2)), (r) => r.r ?? '—', 'strength'],
    { key: 'par', cls: (c, r) => (c === 'strength' ? 'wrapcell' : '') }));
  dash.draw('fsDistTxt', (el) => {
    const d = dash.data('fs_distance');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = 'No hole yardages for this course yet (it is not on the course list).'; return; }
    const x = d.data[0];
    if (x.own) { el.textContent = `Yardages are from the event's own card (${x.tee_yds} yds), so they are the holes exactly as the girls played them. Per 25 yds is the extra strokes the field gave up for each 25 yards of length within that par; r near 1 means length explains most of the difficulty, near 0 means hazards, greens or shape matter more.`; return; }
    const tee = x.tee ? `Yardages are from ${x.tee} (${x.tee_yds} yds), the tee on her course list` : 'Yardages are from her course list';
    const ev = x.event_yds ? `; this event was played at ${x.event_yds} yds${Math.abs(x.event_yds - x.tee_yds) > 100 ? ', so holes played noticeably ' + (x.event_yds < x.tee_yds ? 'shorter' : 'longer') + ' than listed' : ', close to the same'}` : '; the event tee yardage was not published';
    el.textContent = tee + ev + '. Per 25 yds is the extra strokes the field gave up for each 25 yards of length within that par; r near 1 means length explains most of the difficulty, near 0 means hazards, greens or shape matter more.';
  });
  dash.draw('fsDistChart', (el) => {
    const d = dash.data('fs_difficulty');
    const rows = d.status === 'ok' ? d.data.filter((r) => r.yards != null) : [];
    if (!rows.length) { el.textContent = d.status === 'error' ? 'Failed to load' : 'No hole yardages for this course yet.'; return; }
    el.replaceChildren();
    const W = Math.max(260, el.clientWidth), H = 240, m = { t: 26, r: 10, b: 30, l: 40 };
    const x = d3.scaleLinear().domain(d3.extent(rows, (r) => r.yards)).nice().range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain(d3.extent(rows, (r) => r.field)).nice().range([H - m.b, m.t]);
    const col = { 3: dash.colors[0], 4: dash.colors[1], 5: dash.colors[2] };
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Hole length against field score to par, by par');
    legend(svg, [3, 4, 5].filter((p) => rows.some((r) => r.par === p)).map((p) => ({ label: 'Par ' + p, color: col[p] })), m.l, W);
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat((v) => v + 'y')).call((g) => g.selectAll('line,.domain').style('stroke', 'var(--cds-chart-axis)'));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((v) => (v > 0 ? '+' : '') + v))
      .call((g) => g.select('.domain').remove()).call((g) => g.selectAll('line').attr('x2', W - m.l - m.r).style('stroke', 'var(--cds-chart-grid)'));
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.yards)).attr('cy', (r) => y(r.field)).attr('r', 6).style('fill', (r) => col[r.par])
      .on('pointerenter pointermove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.style('opacity', 1).text(`Hole ${r.hole} · par ${r.par} · ${r.yards} yds: field ${sgn(r.field, 2)}, double+ ${r.double_pct}%${r.hazards !== '—' ? ' · ' + r.hazards : ''}`).style('left', Math.min(px + 10, W - 240) + 'px').style('top', Math.max(0, py - 30) + 'px');
      })
      .on('pointerleave', () => tip.style('opacity', 0));
    window.gsDotLabels(svg, rows, (r) => x(r.yards), (r) => y(r.field), W);
  });
  dash.draw('fsChampTxt', (el) => {
    const d = dash.data('fs_champ');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const c = d.data[0];
    const parts = [['par 3s', c.par3], ['par 4s', c.par4], ['par 5s', c.par5]].filter((p) => p[1] != null).sort((a, b) => b[1] - a[1]);
    const nines = c.holes_per_round === 18 ? ` By nine: ${sgn(c.front)} on the front and ${sgn(c.back)} on the back.` : '';
    el.textContent = `${c.winner} won at ${sgn(c.total_to_par, 0)} over ${c.rounds} round${c.rounds > 1 ? 's' : ''} against ${c.field_size - 1} other players listed. ` +
      `Per round she beat the rest of the field by ${parts.map((p) => `${p[1].toFixed(1)} on the ${p[0]}`).join(', ')}.${nines} ` +
      `She averaged ${c.birdies} birdies and ${c.doubles} doubles or worse a round. The biggest number (${parts[0][0]}) is where this course is won.`;
  });
  dash.draw('fsBenchRows', tableRows('fs_bench', ['group', 'rounds', (r) => sgn(r.to_par18), (r) => sgn(r.par3, 2), (r) => sgn(r.par4, 2), (r) => sgn(r.par5, 2), 'birdies18', 'bogeys18', 'doubles18', 'triples18', (r) => (r.bounce == null ? '—' : r.bounce + '%'), (r) => sgn(r.back_minus_front)],
    { key: 'group', rowClass: (r) => (/Nailah/.test(r.group) ? 'water' : '') }));
  dash.draw('fsBenchTxt', (el) => {
    const d = dash.data('fs_bench');
    if (d.status !== 'ok' || d.data.length < 2) { el.textContent = ''; return; }
    const me = d.data.find((r) => /Nailah/.test(r.group)), w = d.data.find((r) => r.group === 'Event winners');
    if (!me || !w) { el.textContent = ''; return; }
    const gaps = [
      ['par 3s', 18 * 4 / 18 * ((me.par3 ?? 0) - (w.par3 ?? 0)), 'iron play into par 3s (hit the fat side, two-putt)'],
      ['par 4s', 10 * ((me.par4 ?? 0) - (w.par4 ?? 0)), 'driving and the approach into par 4s'],
      ['par 5s', 4 * ((me.par5 ?? 0) - (w.par5 ?? 0)), 'lay-up and wedge play on par 5s'],
      ['blow-ups', (me.doubles18 + 2 * me.triples18) - (w.doubles18 + 2 * w.triples18), 'avoiding doubles: safe-side targets and one-shot recoveries'],
    ].sort((a, b) => b[1] - a[1]);
    el.textContent = `Against VSGA event winners, her biggest gaps per 18 holes are ${gaps.slice(0, 3).map((g) => `${g[0]} (${g[1].toFixed(1)} strokes)`).join(', ')}. ` +
      `Practice priority: ${gaps[0][2]}, then ${gaps[1][2]}. Her rounds are mostly 9-hole rounds on shorter tees, so read these as direction, not exact gaps.`;
  });
  dash.draw('fsLevelRows', tableRows('fs_levels', ['level', 'group', (r) => sgn(r.vs_rating, 1), (r) => r.rounds ?? '—', (r) => (r.gap == null ? '—' : (r.gap > 0 ? r.gap.toFixed(1) + ' better needed' : 'already ahead'))],
    { key: 'group', rowClass: (r) => (r.level === 'Nailah' ? 'water' : '') }));
  dash.draw('fsLevelTxt', (el) => {
    const d = dash.data('fs_levels');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const me = d.data.find((r) => r.level === 'Nailah');
    if (!me) { el.textContent = ''; return; }
    const pick = (re) => d.data.find((r) => re.test(r.group));
    const parts = [[pick(/^VSGA girls listed/), 'the listed VSGA girls'], [pick(/^VSGA event winners/), 'a VSGA winner'], [pick(/Preview winners/), 'an AJGA Preview winner'], [pick(/All-Star winners/), 'an AJGA Junior All-Star winner']]
      .filter(([r]) => r && r.gap > 0).map(([r, n]) => `${r.gap.toFixed(1)} strokes a round to score like ${n}`);
    el.textContent = `Against the course rating, the simulator has her at ${sgn(me.vs_rating, 1)} a round. She needs ${parts.join(', ')}. The per-hole benchmarks below show where those strokes are.`;
  });
  dash.draw('fsVolChart', (el) => {
    const d = dash.data('fs_bench');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = d.status === 'error' ? 'Failed to load' : '—'; return; }
    el.replaceChildren();
    const rows = d.data.map((r) => ({ who: r.group, bog: r.bogeys18, dbl: 2 * r.doubles18, tri: 3 * r.triples18, bir: r.birdies18 }));
    const W = Math.max(300, el.clientWidth), rowH = 28;
    const parts = [{ key: 'bog', label: 'Bogeys (ball-striking)', color: 'var(--color-warn)' }, { key: 'dbl', label: 'Doubles ×2', color: 'color-mix(in srgb, var(--color-bad) 65%, var(--color-panel))' }, { key: 'tri', label: 'Triple+ ×3 (compounding errors)', color: 'var(--color-bad)' }];
    const svg = d3.select(el).append('svg').attr('width', '100%').attr('role', 'img').attr('aria-label', 'Strokes over par per 18 holes from bogeys, doubles and triples, by group');
    const labW = Math.max(...rows.map((r) => textW(svg, r.who))) + 10;
    const mx = d3.max(rows, (r) => r.bog + r.dbl + r.tri) || 1;
    const x = d3.scaleLinear().domain([0, mx]).range([labW, W - 40]);
    const top = legend(svg, parts, 0, W);
    const H = top + rows.length * rowH + 22;
    svg.attr('viewBox', `0 0 ${W} ${H}`);
    const tip = d3.select(el).append('div').attr('class', 'tip').style('opacity', 0);
    const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (r, i) => `translate(0,${top + i * rowH})`);
    g.append('text').attr('x', 0).attr('y', rowH / 2 + 4).text((r) => r.who);
    parts.forEach((p, k) => {
      g.append('rect').attr('x', (r) => x(parts.slice(0, k).reduce((s, q) => s + r[q.key], 0))).attr('width', (r) => Math.max(0, x(r[p.key]) - x(0))).attr('y', 4).attr('height', rowH - 8).style('fill', p.color)
        .on('pointerenter pointermove', (ev, r) => { const [px, py] = d3.pointer(ev, el); tip.style('opacity', 1).text(`${r.who} · ${p.label}: ${r[p.key].toFixed(1)} strokes per 18`).style('left', Math.min(px + 10, W - 240) + 'px').style('top', Math.max(0, py - 30) + 'px'); })
        .on('pointerleave', () => tip.style('opacity', 0));
    });
    g.append('text').attr('x', (r) => x(r.bog + r.dbl + r.tri) + 4).attr('y', rowH / 2 + 4).text((r) => (r.bog + r.dbl + r.tri).toFixed(1));
    svg.append('text').attr('x', 0).attr('y', H - 4).text('Strokes over par per 18 holes from each kind of hole (birdies not netted out)');
  });
  dash.draw('fsPlayerRows', tableRows('fs_players', ['player', (r) => r.grad_year || '—', 'rounds', (r) => (r.best_finish == null ? '—' : r.best_finish), (r) => sgn(r.to_par18), 'birdies18', 'bogeys18', 'doubles18', 'triples18', (r) => r.sd ?? '—', (r) => (r.bounce == null ? '—' : r.bounce + '%'), (r) => sgn(r.back_minus_front), 'profile'],
    { key: 'player', rowClass: (r) => (/Nailah/.test(r.player) ? 'water' : ''), cls: (c, r) => (c === 'profile' ? (/Blow-up/.test(r.profile) ? 'bad' : /grind/.test(r.profile) ? 'warn' : /Steady/.test(r.profile) ? 'good' : '') : '') }));
  // distance performance
  const heatBg = (v, n) => {
    if (v == null || !n) return '';
    const k = Math.min(1, Math.abs(v) / 1.0), pct = Math.round(15 + 55 * k);
    return `color-mix(in srgb, ${v <= 0 ? 'var(--color-ok)' : 'var(--color-bad)'} ${n < 3 ? Math.round(pct / 2) : pct}%, var(--color-panel))`;
  };
  const fdSel = document.getElementById('fsDriveSel');
  if (fdSel) {
    fdSel.value = String(dash.params().fs_drive ?? 220);
    fdSel.addEventListener('change', () => dash.setParams({ fs_drive: Number(fdSel.value) }));
    dash.onData(() => { if (document.activeElement !== fdSel) fdSel.value = String(dash.params().fs_drive ?? 220); });
  }
  dash.draw('fsPlayerSel', (el) => {
    const d = dash.data('fs_heat');
    const names = d.status === 'ok' ? d.data.filter((r) => r.kind !== 'group').map((r) => (r.kind === 'me' ? window.gsNailah : r.who)) : [];
    el.replaceChildren(...names.map((n) => new Option(n === window.gsNailah ? 'Nailah' : n, n)));
    el.value = dash.params().fs_player || window.gsNailah;
    el.onchange = () => dash.setParams({ fs_player: el.value });
  });
  dash.draw('fsDots', (el) => {
    const d = dash.data('fs_heat');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data.length) return;
    const who = dash.params().fs_player || window.gsNailah;
    const me = d.data.find((r) => (who === window.gsNailah ? r.kind === 'me' : r.who === who));
    const t3 = d.data.find((r) => r.who === 'Top 3 finishers'), w = d.data.find((r) => r.who === 'Event winners');
    if (!me || !t3 || !w) return;
    const name = who === window.gsNailah ? 'Nailah' : who;
    const vals = [];
    window.gsBands.forEach((b, i) => [me, t3, w].forEach((r) => { if (r['b' + i] != null) vals.push(Math.abs(r['b' + i])); }));
    const M = Math.min(1.5, Math.max(0.5, Math.ceil((d3.max(vals) || 0.5) * 4) / 4));
    const x = (v) => ((Math.max(-M, Math.min(M, v)) + M) / (2 * M)) * 100;
    const C = { me: '#2a78d6', t3: '#eb6834', w: '#6250d6' };
    const mk = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
    const lg = mk('div', 'display:flex;flex-wrap:wrap;gap:16px;font-size:12px;color:var(--color-fg-muted);margin:0 0 8px');
    [[name, `width:11px;height:11px;border-radius:50%;background:${C.me}`], ['Top 3 finishers', `width:9px;height:9px;transform:rotate(45deg);background:${C.t3}`], ['Event winners', `width:10px;height:10px;border-radius:2px;background:${C.w}`], [`Open circle = ${name}, under 3 holes`, `width:9px;height:9px;border-radius:50%;border:2px solid ${C.me}`]]
      .forEach(([t, css]) => { const s = mk('span', 'display:flex;align-items:center;gap:5px'); s.append(mk('span', css), mk('span', '', t)); lg.appendChild(s); });
    el.appendChild(lg);
    const grid = 'display:grid;grid-template-columns:80px minmax(0,1fr) 180px;align-items:center;gap:12px';
    const hd = mk('div', grid + ';font-size:12px;color:var(--color-fg-muted);margin-bottom:2px');
    const ax = mk('div', 'display:flex;justify-content:space-between');
    ax.append(mk('span', '', `\u2190 better (${sgn(-M, 2)})`), mk('span', '', '0 = database average'), mk('span', '', `worse (${sgn(M, 2)}) \u2192`));
    hd.append(mk('span', '', 'Approach (yds)'), ax, mk('span', '', `${name} vs winners`));
    el.appendChild(hd);
    const dot = (v, css, tip) => { const s = mk('span', `position:absolute;left:${x(v)}%;top:50%;${css}`); s.title = tip; return s; };
    window.gsBands.forEach((b, i) => {
      const nv = me['b' + i], nn = me['n' + i], tv = t3['b' + i], wv = w['b' + i];
      const row = mk('div', grid + ';height:36px;font-size:13px;border-bottom:1px solid var(--color-border-line)');
      const lane = mk('div', 'position:relative;height:24px');
      lane.append(mk('div', 'position:absolute;left:0;right:0;top:50%;height:1px;background:var(--color-border-line)'), mk('div', 'position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--color-fg-muted);opacity:.6'));
      if (nv != null && wv != null) lane.appendChild(mk('div', `position:absolute;left:${Math.min(x(nv), x(wv))}%;width:${Math.abs(x(nv) - x(wv))}%;top:50%;height:2px;margin-top:-1px;background:var(--color-fg-muted);opacity:.45`));
      if (wv != null) lane.appendChild(dot(wv, `width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:2px;background:${C.w}`, `Event winners \u00b7 ${b[2]} yds: ${sgn(wv, 2)} per hole over ${w['n' + i]} holes`));
      if (tv != null) lane.appendChild(dot(tv, `width:9px;height:9px;margin:-4.5px 0 0 -4.5px;transform:rotate(45deg);background:${C.t3}`, `Top 3 \u00b7 ${b[2]} yds: ${sgn(tv, 2)} per hole over ${t3['n' + i]} holes`));
      if (nv != null) lane.appendChild(dot(nv, `width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%;box-sizing:border-box;${nn < 3 ? `background:var(--color-panel);border:2px solid ${C.me}` : `background:${C.me}`}`, `${name} \u00b7 ${b[2]} yds: ${sgn(nv, 2)} per hole over ${nn} holes`));
      const g = nv != null && wv != null ? nv - wv : null;
      const gap = mk('span', `font-variant-numeric:tabular-nums;color:${g == null || nn < 3 ? 'var(--color-fg-muted)' : g <= 0 ? 'var(--color-ok)' : g >= 0.5 ? 'var(--color-bad)' : 'var(--color-fg)'}`,
        g == null ? `no holes` : `${sgn(g, 2)} \u00b7 ${nn} hole${nn === 1 ? '' : 's'}${nn < 3 ? ' (too few)' : ''}`);
      row.append(mk('span', 'color:var(--color-fg-muted)', b[2]), lane, gap);
      el.appendChild(row);
    });
  });
  dash.draw('fsProfileRows', tableRows('fs_profile', ['band', (r) => (r.player == null ? '—' : sgn(r.player, 2)), 'n', (r) => (r.top3 == null ? '—' : sgn(r.top3, 2)), 'n_top3', 'verdict'],
    { key: 'band', cls: (c, r) => (c === 'verdict' ? (r.verdict === 'Strong' ? 'good' : r.verdict === 'Weak' ? 'bad' : r.verdict === 'Average' ? 'warn' : '') : '') }));
  dash.draw('fsProfileTxt', (el) => {
    const d = dash.data('fs_profile');
    if (d.status !== 'ok' || !d.data.length) { el.textContent = ''; return; }
    const who = dash.params().fs_player || window.gsNailah, name = who === window.gsNailah ? 'Nailah' : who;
    const ok = d.data.filter((r) => r.n >= 3 && r.top3 != null);
    if (!ok.length) { el.textContent = `${name} has fewer than 3 holes in every band so far: log more rounds (with hole lengths) to fill this in.`; return; }
    const s = [...ok].sort((a, b) => (a.player - a.top3) - (b.player - b.top3));
    el.textContent = `${name} is closest to the top 3 from ${s[0].band} yds (${sgn(s[0].player - s[0].top3, 2)} per hole) and furthest from ${s[s.length - 1].band} yds (${sgn(s[s.length - 1].player - s[s.length - 1].top3, 2)}). Holes that leave her in her strong bands are where a course suits her.`;
  });
  dash.draw('fsFitChart', (el) => {
    const d = dash.data('fs_fit');
    el.replaceChildren();
    if (d.status !== 'ok' || !d.data.length) return;
    const rows = d.data;
    const mk = (tag, css, txt) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
    const C = { short: '#1baf7a', mid: '#eda100', long: '#eb6834' };
    const maxG = Math.max(1, d3.max(rows, (r) => Math.abs(r.gap)));
    const tier = (g) => (g <= 3 ? ['Best fit', 'var(--color-ok)'] : g <= 6 ? ['OK fit', 'var(--color-warn)'] : ['Tough fit', 'var(--color-bad)']);
    const lg = mk('div', 'display:flex;flex-wrap:wrap;gap:16px;font-size:12px;color:var(--color-fg-muted);margin:0 0 8px');
    [['Short (<110 yds in)', C.short], ['Mid (110\u2013140)', C.mid], ['Long (140+)', C.long]].forEach(([t, c]) => { const s = mk('span', 'display:flex;align-items:center;gap:5px'); s.append(mk('span', `width:10px;height:10px;border-radius:2px;background:${c}`), mk('span', '', t)); lg.appendChild(s); });
    el.appendChild(lg);
    const grid = 'display:grid;grid-template-columns:minmax(0,1.4fr) 190px minmax(0,1fr) 64px;align-items:center;gap:12px';
    const hd = mk('div', grid + ';font-size:12px;color:var(--color-fg-muted);padding-bottom:4px;border-bottom:1px solid var(--color-border-line)');
    hd.append(mk('span', '', 'Course \u00b7 tee (circuit, yards)'), mk('span', '', 'Her 18 shots into the green'), mk('span', '', 'Strokes per round given up to the top 3'), mk('span', 'text-align:right', 'vs top 3'));
    el.appendChild(hd);
    rows.forEach((r) => {
      const [tn, tc] = tier(r.gap);
      const row = mk('div', grid + ';min-height:40px;font-size:13px;border-bottom:1px solid var(--color-border-line);padding:4px 0');
      if (/Lake Monticello|Bull Run/.test(r.course)) row.style.background = 'color-mix(in srgb, var(--color-fg) 4%, transparent)';
      const nm = mk('div', 'min-width:0');
      nm.append(mk('div', 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis', r.course), mk('div', 'font-size:12px;color:var(--color-fg-muted)', `${r.circuit || '\u2014'} \u00b7 ${Number(r.yards).toLocaleString()} yds \u00b7 avg ${r.avg_approach} in`));
      nm.title = `${r.course}: most common ${r.common}`;
      const mix = mk('div', 'display:flex;gap:2px;height:16px');
      [['short', r.short], ['mid', r.mid], ['long', r.long]].forEach(([k, n]) => { if (n > 0) { const s = mk('div', `flex:${n};background:${C[k]};border-radius:3px;display:flex;align-items:center;justify-content:center;font-size:11px;color:#fff;min-width:14px`, String(n)); s.title = `${n} ${k} approaches`; mix.appendChild(s); } });
      const lane = mk('div', 'position:relative;height:16px;background:var(--color-border-line);border-radius:3px;opacity:1');
      const bar = mk('div', `position:absolute;left:0;top:0;bottom:0;width:${Math.max(2, (Math.max(0, r.gap) / maxG) * 100)}%;background:${tc};border-radius:3px`);
      bar.title = `${tn}: ${sgn(r.gap, 1)} strokes per round vs the top 3. Most common approaches: ${r.common}`;
      lane.appendChild(bar);
      row.append(nm, mix, lane, mk('span', `text-align:right;font-variant-numeric:tabular-nums;color:${tc}`, sgn(r.gap, 1)));
      el.appendChild(row);
    });
  });

  // hole maps on the caddie card
  dash.draw('cMapSel', (el) => {
    el.replaceChildren(...d3.range(1, 19).map((h) => new Option('Hole ' + h, String(h))));
    el.value = String(dash.params().c_hole ?? 1);
    el.onchange = () => dash.setParams({ c_hole: Number(el.value) });
  });
  dash.draw('cMap', (el) => {
    const d = dash.data('hole_maps');
    const cid = dash.params().c_course || 'lakemonticello_gold', h = Number(dash.params().c_hole ?? 1);
    const card = document.getElementById('cardmaps');
    const rows = d.status === 'ok' ? d.data.filter((r) => r.course_id === cid) : [];
    if (card) card.hidden = !rows.length;
    el.replaceChildren();
    const r = rows.find((x) => Number(x.hole) === h);
    if (!r) return;
    const img = document.createElement('img'); img.src = r.url; img.alt = `Satellite map of hole ${h}`; img.style.cssText = 'max-width:100%;max-height:720px;border-radius:6px;display:block;margin:0 auto';
    el.appendChild(img);
  });

  dash.draw('fsMomRows', tableRows('fs_momentum', ['player', (r) => r.pos || '—', 'round', (r) => sgn(r.front, 0), (r) => sgn(r.back, 0), (r) => sgn(r.swing, 0), (r) => sgn(r.closing3, 0), 'bounce'],
    { key: 'key', cls: (c, r) => (typeof c === 'function' && String(c).includes('swing') ? (r.swing >= 3 ? 'bad' : r.swing <= -2 ? 'good' : '') : '') }));
})();
