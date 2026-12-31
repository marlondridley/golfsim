// The putt make curve follows her latest 4-6-8 game on the Training page (4, 6 and 8 ft); everything else comes from the curves dataset
dash.calc('curves_live', {
  inputs: ['curves', 'practice_sessions'],
  title: 'Putt and green-hit curves the simulator uses',
  description: 'The curves dataset, with the 4, 6 and 8 ft make rates replaced by her latest 4-6-8 game logged on the Training page.',
  fn: (curves, ps) => {
    const latest = [...(ps || [])].filter((r) => r.m4 != null || r.m6 != null || r.m8 != null).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!latest) return curves;
    const pick = { 4: latest.m4, 6: latest.m6, 8: latest.m8 };
    return curves.map((c) => (c.curve === 'make' && pick[Number(c.x)] != null
      ? Object.assign({}, c, { y: String(pick[Number(c.x)] / 100), basis: `Training log ${latest.date}` }) : c));
  },
});

dash.calc('sim_raw', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'Simulation run',
  description: 'Plays the chosen course thousands of times with the chosen drive length, using her wedge matrix and the model assumptions.',
  fn: (courses, wedges, assumptions, curves) => {
    const p = dash.params();
    if (!courses.length || !assumptions.length || !curves.length) return null;
    return window.golfSim(courses, wedges, assumptions, curves, p.course, Number(p.drive));
  },
});

dash.calc('sim_summary', {
  inputs: ['sim_raw'],
  title: 'Simulated round summary',
  description: 'Expected score, spread, greens, putts and doubles per simulated round.',
  fn: (sim) => {
    if (!sim || !sim.holes.length) return [];
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const sorted = [...sim.totals].sort((a, b) => a - b);
    const q = (f) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))];
    const exp = mean(sim.totals);
    return [{
      expected: +exp.toFixed(1), median: q(0.5), p10: q(0.1), p90: q(0.9), par: sim.par,
      vs_par: +(exp - sim.par).toFixed(1), gir: +mean(sim.girs).toFixed(1), putts: +mean(sim.puttT).toFixed(1),
      doubles: +mean(sim.dbls).toFixed(1), gap_to_top5: sim.holes.length === 18 ? +(exp - 79).toFixed(1) : null,
    }];
  },
});

dash.calc('sim_holes', {
  inputs: ['sim_raw', 'rounds_all'],
  title: 'Simulated hole-by-hole',
  description: 'Per-hole averages from the simulation, beside her latest actual score on that course.',
  fn: (sim, rounds) => {
    if (!sim) return [];
    const cid = dash.params().course;
    const mine = rounds.filter((r) => r.course_id === cid);
    const last = mine.reduce((m, r) => (r.date > m ? r.date : m), '');
    return sim.holes.map((h, j) => {
      const a = sim.acc[j], act = mine.find((r) => r.date === last && Number(r.hole) === h.hole);
      const N = sim.N, miss = N - a.gir;
      const conv = a.gir ? a.gir_parb / a.gir : 0, save = miss ? a.ud_made / miss : 0;
      const appr = a.appr / N;
      let why;
      if (a.gir / N < 0.45) why = `Green is hard to hit from ${Math.round(appr)} yds (${Math.round(100 * a.gir / N)}%), and only ${Math.round(100 * save)}% of misses are saved`;
      else if (a.gir_3p / Math.max(1, a.gir) > 0.18) why = `Hits the green ${Math.round(100 * a.gir / N)}% but 3-putts ${Math.round(100 * a.gir_3p / Math.max(1, a.gir))}% of those`;
      else if (a.pen / N > 0.08) why = `Tee or layup trouble ${Math.round(100 * a.pen / N)}% of the time`;
      else why = `Hits the green ${Math.round(100 * a.gir / N)}%; misses saved only ${Math.round(100 * save)}%`;
      return {
        par_from_green_pct: Math.round(100 * a.gir_parb / N), par_from_miss_pct: Math.round(100 * a.ud_made / N),
        convert_pct: Math.round(100 * conv), save_pct: Math.round(100 * save), three_putt_pct: Math.round(100 * a.tp / N),
        why,
        hole: h.hole, par: h.par, yards: h.yards, hcp_w: h.hcp_w,
        approach: Math.round(a.appr / sim.N), gir_pct: Math.round(100 * a.gir / sim.N),
        par_or_better_pct: Math.round(100 * a.parb / sim.N), double_pct: Math.round(100 * a.dbl / sim.N),
        expected: +(a.sum / sim.N).toFixed(2), over_par: +(a.sum / sim.N - h.par).toFixed(2),
        actual: act ? Number(act.score) : null,
      };
    });
  },
});

dash.calc('par_funnel', {
  inputs: ['sim_raw', 'courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'How pars are made',
  description: 'Per round on the chosen course: greens hit and how many become par or better, greens missed and how many are saved. Her line today beside the model scratch player (215-yard drive, every skill at scratch) on the same holes.',
  fn: (sim, courses, wedges, assumptions, curves) => {
    if (!sim || !sim.holes.length) return [];
    const line = (who, x) => {
      const N = x.N, n = x.holes.length;
      const s = (k) => d3.sum(x.acc, (a) => a[k]) / N;
      const greens = s('gir'), fromG = s('gir_parb'), saved = s('ud_made'), g3 = s('gir_3p');
      return {
        who, holes: n, greens: +greens.toFixed(1), par_from_green: +fromG.toFixed(1), green_no_par: +(greens - fromG).toFixed(1),
        three_putts_on_greens: +g3.toFixed(1), missed: +(n - greens).toFixed(1), saved: +saved.toFixed(1), missed_no_par: +(n - greens - saved).toFixed(1),
        par_or_better: +(fromG + saved).toFixed(1), convert_pct: Math.round(100 * fromG / Math.max(greens, 0.01)), save_pct: Math.round(100 * saved / Math.max(n - greens, 0.01)),
      };
    };
    const R = window.gsScRef || { drive: 215, strength: 215 / 190, app: 1, trouble: 1, chip: 1, putt: 1 };
    const ref = window.golfSim(courses, wedges, assumptions, curves, dash.params().course, R.drive, Object.assign({}, R, { N: 2000 }));
    return [line('Nailah today', sim), line('Scratch', ref)];
  },
});

dash.calc('sim_dist', {
  inputs: ['sim_raw'],
  title: 'Simulated score distribution',
  description: 'Share of simulated rounds at each total score.',
  fn: (sim) => {
    if (!sim) return [];
    const c = d3.rollup(sim.totals, (v) => v.length, (d) => d);
    return [...c].sort((a, b) => a[0] - b[0]).map(([score, n]) => ({ score, pct: +(100 * n / sim.N).toFixed(1) }));
  },
});

dash.calc('wedge_latest', {
  inputs: ['wedge_matrix'],
  title: 'Latest wedge matrix',
  description: 'Carry by club and swing length from the most recent TrackMan session.',
  fn: (wedges) => {
    const last = wedges.reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
    const order = ['60°', '56°', '52°', 'GW', 'PW'];
    return order.filter((c) => wedges.some((r) => r.club === c && r.session_date === last)).map((club) => {
      const g = (sw) => { const r = wedges.find((x) => x.session_date === last && x.club === club && x.swing === sw); return r ? Number(r.carry) : null; };
      return { club, waist: g('Waist'), chest: g('Chest'), shoulder: g('Shoulder'), session: last };
    });
  },
});

dash.calc('rounds_summary', {
  inputs: ['rounds_all', 'courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'Rounds logged vs model',
  description: 'Score, counts, greens and putts for each logged round, with the model expectation on the same layout.',
  fn: (rounds, courses, wedges, assumptions, curves) => {
    if (!rounds.length || !courses.length) return [];
    const drive = Number(dash.params().drive ?? 190);
    const groups = d3.groups(rounds, (r) => r.date + '|' + r.course_id);
    return groups.map(([k, rs]) => {
      const [date, cid] = k.split('|');
      const c = courses.filter((x) => x.course_id === cid);
      const name = c.length ? c[0].course.split(' –')[0] : cid;
      const diff = rs.map((x) => Number(x.score) - Number(x.par));
      const score = d3.sum(rs, (x) => Number(x.score)), par = d3.sum(rs, (x) => Number(x.par));
      const hasG = rs.every((x) => x.gir != null && x.gir !== '');
      const sim = window.golfSim(courses, wedges, assumptions, curves, cid, drive);
      const played = new Set(rs.map((x) => Number(x.hole))), partial = c.length > 0 && played.size < c.length;
      const model = !sim.totals.length ? null : partial
        ? +d3.sum(sim.holes.map((h, j) => (played.has(h.hole) ? sim.acc[j].sum / sim.N : 0))).toFixed(1)
        : +(d3.mean(sim.totals)).toFixed(1);
      return {
        round: `${date} ${name}${partial ? ` (${played.size} of ${c.length} holes, not finished)` : ''}`, date, yards: d3.sum(c.filter((x) => played.has(Number(x.hole))), (x) => Number(x.yards)), score, vs_par: score - par, model,
        birdies: diff.filter((d) => d < 0).length, pars: diff.filter((d) => d === 0).length,
        bogeys: diff.filter((d) => d === 1).length, doubles: diff.filter((d) => d >= 2).length,
        gir: hasG ? d3.sum(rs, (x) => Number(x.gir)) : null, putts: hasG ? d3.sum(rs, (x) => Number(x.putts)) : null,
      };
    }).sort((a, b) => (a.date < b.date ? 1 : -1));
  },
});
dash.calc('tour_rank', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live', 'course_info'],
  title: 'Tour courses ranked for Nailah',
  description: 'Every 18-hole course simulated at the chosen driver distance, with expected score against par and the published rating.',
  fn: (courses, wedges, assumptions, curves, info) => {
    if (!courses.length || !assumptions.length || !curves.length) return [];
    const drive = Number(dash.params().drive ?? 190);
    const ids = [...new Set(courses.map((r) => r.course_id))].filter((id) => courses.filter((r) => r.course_id === id).length === 18);
    return ids.map((id) => {
      const sim = window.golfSim(courses, wedges, assumptions, curves, id, drive, { N: 1000 });
      const exp = d3.mean(sim.totals);
      const inf = info.find((r) => r.course_id === id) || {};
      const rating = inf.rating == null || inf.rating === '' ? null : Number(inf.rating);
      const c = courses.find((r) => r.course_id === id);
      return {
        course_id: id, course: c.course + (d3.sum(sim.holes, (h) => h.yards) < 5400 ? ' (no 5,400+ yd tee)' : ''), circuit: inf.circuit || '', yards: d3.sum(sim.holes, (h) => h.yards), par: sim.par, rating,
        slope: inf.slope == null || inf.slope === '' ? null : Number(inf.slope),
        expected: +exp.toFixed(1), vs_par: +(exp - sim.par).toFixed(1),
        gir: +d3.mean(sim.girs).toFixed(1), doubles: +d3.mean(sim.dbls).toFixed(1),
        long_approaches: sim.acc.filter((a) => a.appr / sim.N > 150).length,
      };
    }).sort((a, b) => a.vs_par - b.vs_par);
  },
});

dash.calc('card_sim', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'Lake Monticello simulation',
  description: 'Lake Monticello Gold played at the chosen driver distance.',
  fn: (courses, wedges, assumptions, curves) => {
    if (!courses.length || !assumptions.length || !curves.length) return null;
    return window.golfSim(courses, wedges, assumptions, curves, dash.params().c_course || 'lakemonticello_gold', Number(dash.params().drive ?? 190));
  },
});

window.gsClubs = (bag, wedges) => {
  const list = [];
  bag.forEach((r) => { if (r.club !== 'Driver') { const n = String(r.carry).match(/[0-9.]+/g); if (n) list.push({ name: r.club, carry: d3.mean(n.map(Number)) }); } });
  const last = wedges.reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
  wedges.filter((r) => r.session_date === last).forEach((r) => list.push({ name: `${r.club} ${r.swing.toLowerCase()}`, carry: Number(r.carry) }));
  return list;
};

window.gsAutoPlan = (h, a, N, drive, clubs, left) => {
  const near = (y) => (clubs.length ? clubs.reduce((b, x) => (Math.abs(x.carry - y) < Math.abs(b.carry - y) ? x : b)).name : '');
  let tee;
  const rem = h.yards - drive;
  if (h.par === 3) tee = `${near(h.yards)} to the fat center`;
  else if (h.par === 4 && rem < 55) tee = `3W or hybrid (driver leaves ${Math.max(0, rem)} yds); lay back to a full wedge`;
  else if (h.par === 4 && rem > 185) tee = `Driver right-center, then 7W or 3W to a wedge number (${rem} yds left after the drive)`;
  else if (h.par === 5 && rem - 180 <= 110) tee = 'Driver to the middle (check the map for the safe side), then lay up to a full wedge';
  else if (h.par === 5) tee = `Driver to the middle (check the map for the safe side), then 3W; ${near(left)} in`;
  else tee = 'Driver to the middle (check the map for the safe side)';
  const notes = [];
  if (h.hcp_w <= 3) notes.push('One of the hardest holes: middle of the green, bogey is fine.');
  if (a.dbl / N >= 0.2) notes.push('Double risk: keep it in play off the tee.');
  if (left > 150) notes.push(`Long approach (${left} yds): aim at the middle of the green.`);
  else if (left <= 90 && h.par > 3) notes.push('Wedge in: attack pin-high, birdie chance.');
  if (h.par === 5 && left <= 100) notes.push('Three-shot par 5.');
  if (!notes.length) notes.push('Stock plan: center of the green, two putts.');
  return { tee, note: notes.slice(0, 2).join(' ') };
};

window.gsShotLegs = (h, teeText, drive, bag, A) => {
  const num = (v) => { const m = String(v).match(/[0-9.]+/g); return m ? d3.mean(m.map(Number)) : null; };
  const all = bag.filter((r) => r.club !== 'Driver').map((r) => ({ n: r.club, c: num(r.carry) })).filter((x) => x.c);
  if (h.par === 3 || !all.length) return { left: h.yards, legs: [] };
  const fwc = A.fairway_wood || 180, layT = A.layup_target || 75;
  const carryOf = (k) => { const r = all.find((x) => x.n.replace(/\s/g, '').toLowerCase().startsWith(k.toLowerCase())); return r ? r.c : null; };
  const pickFor = (y) => all.reduce((b, x) => (Math.abs(x.c - y) < Math.abs(b.c - y) ? x : b), all[0]);
  const m = String(teeText || '').match(/^((?:Hybrid|3W|7W|4H)(?: or (?:hybrid|3W|7W|4H))?)/i);
  let teeName = 'Driver', teeY = drive;
  if (m) { const k = /^3W/i.test(m[1]) ? '3W' : /^7W/i.test(m[1]) ? '7W' : '4H'; teeName = m[1].replace(/ or /, '/'); teeY = carryOf(k) || drive; }
  let d = h.yards - teeY;
  const legs = [{ n: teeName, y: Math.round(teeY), rest: Math.max(0, Math.round(d)) }];
  while (d > fwc + 10) { const adv = Math.min(fwc, d - layT); const c = pickFor(adv); d -= adv; legs.push({ n: c.n, y: Math.round(adv), rest: Math.round(d) }); }
  return { left: Math.max(5, Math.round(d)), legs };
};

dash.calc('card_rows', {
  inputs: ['card_sim', 'caddie_card', 'bag', 'wedge_matrix', 'course_hazards', 'assumptions'],
  title: 'Caddie card vs simulation',
  description: 'Each hole plan beside the average approach distance and club the simulation finds at the chosen drive. Lake Monticello uses the v4 card; other courses use the researched hazards and tee aims where they exist, otherwise an automatic plan.',
  fn: (sim, card, bag, wedges, hazards, assumptions) => {
    if (!sim || !card.length) return [];
    const clubs = window.gsClubs(bag, wedges);
    const A = {}; (assumptions || []).forEach((r) => { A[r.param] = Number(r.value); });
    const cid = dash.params().c_course || 'lakemonticello_gold';
    const lm = cid === 'lakemonticello_gold';
    const drive = Number(dash.params().drive ?? 190);
    return sim.holes.map((h, j) => {
      const a = sim.acc[j], c = (lm && card.find((r) => Number(r.hole) === h.hole)) || {};
      const hz = (hazards || []).find((r) => r.course_id === cid && Number(r.hole) === h.hole) || {};
      const cn = (hazards || []).find((r) => r.course_id === cid && Number(r.hole) === 0);
      if (!hz.hazards && !lm) hz.hazards = cn ? `No guide for this hole. Course: ${cn.hazards}` : 'No public hole guide found: check the 18Birdies hole map';
      const simLeft = Math.round(a.appr / sim.N);
      const auto = window.gsAutoPlan(h, a, sim.N, drive, clubs, simLeft);
      const teeText = c.tee_plan || hz.tee || auto.tee;
      const sp = window.gsShotLegs(h, teeText, drive, bag, A);
      const left = sp.left;
      const best = clubs.length ? clubs.reduce((b, x) => (Math.abs(x.carry - left) < Math.abs(b.carry - left) ? x : b)) : null;
      const bn = best ? best.name : 'Club';
      let aim = String(teeText || '').replace(/^(Driver|(?:Hybrid|3W|7W|4H)(?: or (?:hybrid|3W|7W|4H))?)\b[ ,:]*/i, '').split(/,? then /)[0].trim();
      aim = aim ? aim[0].toUpperCase() + aim.slice(1) : '';
      const inShot = `${bn} ${left}y to the green`;
      let teeShot, after;
      if (h.par === 3) { teeShot = `${inShot}\n${aim}`; after = []; }
      else {
        const t = sp.legs[0];
        teeShot = `${t.n} ${t.y}y \u2192 ${t.rest} left` + (aim ? `\n${aim}` : '');
        after = [...sp.legs.slice(1).map((l) => `${l.n} ${l.y}y \u2192 ${l.rest} left (lay up)`), inShot];
      }
      return {
        hole: h.hole, par: h.par, yards: h.yards, hcp_w: h.hcp_w, hazards: hz.hazards || (lm ? '' : 'Not researched yet'),
        tee_plan: teeText, card_left: c.card_left == null ? null : Number(c.card_left),
        tee_shot: teeShot, shot2: after[0] || '\u2014', shot3: after.slice(1).join('\n') || '\u2014',
        sim_left: left, sim_avg_left: simLeft, club_in: bn, gir_pct: Math.round(100 * a.gir / sim.N), expected: +(a.sum / sim.N).toFixed(2),
        plan_note: c.plan_note || hz.key || auto.note, water: c.water === 'Y' || hz.water === true,
      };
    });
  },
});

dash.calc('card_gap', {
  inputs: ['card_rows', 'card_sim', 'courses'],
  title: 'Caddie card summary',
  description: 'Course name and expected score for the plan; for Lake Monticello, the average extra approach distance versus the printed v4 card.',
  fn: (rows, sim, courses) => {
    if (!rows.length || !sim) return [];
    const id = dash.params().c_course || 'lakemonticello_gold';
    const c = courses.find((r) => r.course_id === id);
    const long = rows.filter((r) => r.par > 3 && r.card_left != null);
    return [{
      course: c ? c.course : id,
      avg_longer: long.length ? Math.round(d3.mean(long, (r) => r.sim_left - r.card_left)) : null,
      holes_longer: long.length ? long.filter((r) => r.sim_left - r.card_left >= 10).length : null,
      expected: +d3.mean(sim.totals).toFixed(1),
    }];
  },
});

window.gsScRef = { drive: 215, strength: 215 / 190, app: 1, trouble: 1, chip: 1, putt: 1 };
window.gsFunnelLine = (who, x) => {
  const N = x.N, n = x.holes.length;
  const s = (k) => d3.sum(x.acc, (a) => a[k]) / N;
  const greens = s('gir'), fromG = s('gir_parb'), saved = s('ud_made'), g3 = s('gir_3p');
  return {
    who, holes: n, greens: +greens.toFixed(1), par_from_green: +fromG.toFixed(1), green_no_par: +(greens - fromG).toFixed(1),
    three_putts_on_greens: +g3.toFixed(1), missed: +(n - greens).toFixed(1), saved: +saved.toFixed(1), missed_no_par: +(n - greens - saved).toFixed(1),
    par_or_better: +(fromG + saved).toFixed(1), convert_pct: Math.round(100 * fromG / Math.max(greens, 0.01)), save_pct: Math.round(100 * saved / Math.max(n - greens, 0.01)),
    three_putts: +s('tp').toFixed(1),
  };
};

dash.calc('card_ref', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'Scratch player on the caddie-card course',
  description: 'The model scratch player (215-yard drive, every skill at scratch) on the caddie card course, as the target for the par plan.',
  fn: (courses, wedges, assumptions, curves) => {
    if (!courses.length || !assumptions.length || !curves.length) return null;
    const R = window.gsScRef;
    return window.golfSim(courses, wedges, assumptions, curves, dash.params().c_course || 'lakemonticello_gold', R.drive, Object.assign({}, R, { N: 2000 }));
  },
});

dash.calc('card_funnel', {
  inputs: ['card_sim', 'card_ref'],
  title: 'How pars are made on the caddie-card course',
  description: 'Per round: greens hit and converted, greens missed and saved, 3-putts. Her today against the scratch player on the same holes.',
  fn: (sim, ref) => (sim && ref ? [window.gsFunnelLine('Nailah today', sim), window.gsFunnelLine('Scratch', ref)] : []),
});

window.gsMissSide = (text, par) => {
  const t = String(text || '');
  const bad = /water|\bOB\b|pond|lake|creek|penalty|ravine|marsh|hazard/i;
  const segs = t.split(/;|\.|,/).filter((s) => bad.test(s) || /bunker/i.test(s));
  const has = (re) => segs.some((s) => re.test(s));
  const parts = [];
  if (has(/behind|long|over the green|back/i)) parts.push('Short');
  else if (has(/short|front|carry|ravine/i)) parts.push('Long');
  const L = segs.some((s) => bad.test(s) && /left/i.test(s)), Rr = segs.some((s) => bad.test(s) && /right/i.test(s));
  if (L && !Rr) parts.push('Right');
  else if (Rr && !L) parts.push('Left');
  return parts.length ? parts.join(' · ') : 'Short';
};

dash.calc('card_par', {
  inputs: ['card_sim', 'card_ref', 'card_rows', 'wedge_matrix', 'bag', 'assumptions'],
  title: 'Par plan by hole',
  description: 'Per hole: green-hit, save and 3-putt rates today against the scratch player, fairway-hit chance from her driver corridor against the fairway width, the club plan after the strategy rules, the route to par, the safe miss side and the putt plan.',
  fn: (sim, ref, rows, wedges, bag, assumptions) => {
    if (!sim || !ref || !rows.length) return [];
    const N = sim.N, RN = ref.N;
    const last = wedges.reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
    const stock = wedges.filter((r) => r.session_date === last).map((r) => ({ n: `${r.club} ${String(r.swing).toLowerCase()}`, c: Number(r.carry) })).sort((a, b) => b.c - a.c);
    const full = stock.length ? stock[0] : null;
    const maxW = full ? full.c : 0;
    const A = {}; assumptions.forEach((r) => { A[r.param] = Number(r.value); });
    const num = (v) => { const m = String(v).match(/[0-9.]+/g); return m ? d3.mean(m.map(Number)) : null; };
    const fullClubs = bag.filter((r) => r.club !== 'Driver').map((r) => ({ n: r.club, c: num(r.carry) })).filter((x) => x.c && x.c > maxW).sort((a, b) => a.c - b.c);
    const dRow = bag.find((r) => r.club === 'Driver');
    const disp = Number(dRow && dRow.dispersion_y) || 30;
    const drive = Number(dash.params().drive ?? 190);
    const sigma = disp / 2 / 1.2816;
    const erf = (x) => { const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x)); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
    const pIn = (w) => erf(w / 2 / sigma / Math.SQRT2);
    const wDef = A.fairway_width || 30;
    const widthOf = (txt) => {
      const m = txt.match(/narrows?[^0-9]{0,20}(\d{3})/i);
      if (m) return Number(m[1]) <= drive + 15 ? { w: 22, why: `fairway narrows at ${m[1]} yds, where her drive lands` } : { w: wDef, why: `fairway narrows at ${m[1]} yds, past her drive` };
      if (/narrow|tight/i.test(txt)) return { w: 22, why: 'narrow fairway in the notes' };
      if (/tree-lined|both sides|OB the whole|OB right.*rough left|OB right.*trees left/i.test(txt)) return { w: 26, why: 'trouble on both sides' };
      if (/generous|wide|open/i.test(txt)) return { w: 40, why: 'generous fairway' };
      return { w: wDef, why: 'typical width (no notes)' };
    };
    const next = (c) => fullClubs.find((x) => x.c > c + 1);
    const fwc = A.fairway_wood || 180, layT = A.layup_target || 75;
    const allClubs = bag.filter((r) => r.club !== 'Driver').map((r) => ({ n: r.club, c: num(r.carry) })).filter((x) => x.c);
    const carryOf = (k) => { const r = allClubs.find((x) => x.n.replace(/\s/g, '').toLowerCase().startsWith(k.toLowerCase())); return r ? r.c : null; };
    const pickFor = (y) => allClubs.reduce((b, x) => (Math.abs(x.c - y) < Math.abs(b.c - y) ? x : b), allClubs[0]);
    const shotPlan = (h, row) => {
      if (h.par === 3 || !allClubs.length) return { left: h.yards, legs: [] };
      const m = String(row.tee_plan || '').match(/^(Hybrid or 7W|Hybrid|3W or hybrid|3W|7W|4H)/i);
      let teeName = 'Driver', teeY = drive;
      if (m) { const k = /^3W/i.test(m[1]) ? '3W' : /^7W/i.test(m[1]) ? '7W' : '4H'; teeName = m[1].replace(/ or /, '/'); teeY = carryOf(k) || drive; }
      let d = h.yards - teeY;
      const legs = [{ n: teeName, y: Math.round(teeY), rest: Math.max(0, Math.round(d)) }];
      while (d > fwc + 10) { const adv = Math.min(fwc, d - layT); const c = pickFor(adv); d -= adv; legs.push({ n: c.n, y: Math.round(adv), rest: Math.round(d) }); }
      return { left: Math.max(5, Math.round(d)), legs };
    };
    return sim.holes.map((h, j) => {
      const a = sim.acc[j], b = ref.acc[j], row = rows.find((r) => r.hole === h.hole) || {};
      const gN = a.gir / N, gS = b.gir / RN;
      const sN = a.ud_made / Math.max(1, N - a.gir), sS = b.ud_made / Math.max(1, RN - b.gir);
      const tN = a.tp / N, tS = b.tp / RN;
      const sp = window.gsShotLegs(h, row.tee_plan, drive, bag, A);
      const left = sp.left;
      const txt = `${row.hazards || ''}; ${row.plan_note || ''}`;
      const fwInfo = h.par > 3 ? widthOf(txt) : null;
      const fw = fwInfo ? pIn(fwInfo.w) : null;
      const rough = fwInfo ? (fwInfo.w < 0.8 * disp || fw < 0.75) : false;
      const rules = [];
      let club;
      if (left <= 0.9 * maxW) club = stock.length ? stock.reduce((m, x) => (Math.abs(x.c - left) < Math.abs(m.c - left) ? x : m), stock[0]).n : (row.club_in || '');
      else if (left <= maxW) { const nx = next(maxW); club = nx ? `${nx.n} smooth` : row.club_in; rules.push('CLUB UP: near max wedge'); }
      else { const c = fullClubs.find((x) => x.c >= left) || fullClubs[fullClubs.length - 1]; club = c ? c.n : row.club_in; }
      if (rough && h.par > 3) {
        const base = fullClubs.find((x) => x.n === String(club).replace(' smooth', '')) || (left <= maxW ? { c: maxW } : null);
        const up = base ? next(base.c) : null;
        rules.push(`ROUGH LIKELY: open face, ${up ? up.n : '+1 club'}`);
        if (up) club = `${club} · rough ${up.n}`;
      }
      const buf = Math.max(3, Math.round(0.05 * left));
      let target, light;
      const clubBase = String(club || row.club_in || '').split(' \u00b7 ')[0];
      const shots = [...sp.legs.map((l, i) => `${i + 1}. ${l.n} ${l.y} \u2192 ${l.rest} left`), `${sp.legs.length + 1}. ${clubBase} ${left} to green`];
      if (sp.legs.length > 1) { target = `Lay-up leaves ${left}y, a full ${clubBase}, then 5% rule`; light = 'yellow'; }
      else if (h.par === 5) { target = `Lay up to a full-swing number, then 5% rule`; light = 'yellow'; }
      else if (gN >= 0.55) { target = `Pin if ${buf}y+ from edge, else ${buf}y inside`; light = 'green'; }
      else if (gN >= 0.4) { target = `Fat side, ${buf}y inside edge`; light = 'yellow'; }
      else { target = 'Center of green'; light = 'red'; }
      const notes = [];
      if (/false front/i.test(txt)) notes.push('False front: enough club');
      if (/back-to-front|below/i.test(txt)) notes.push('Back-to-front: stay below pin');
      if (/tier/i.test(txt)) notes.push('Tiered: land on pin tier');
      if (/slopes? away|runs off|rolls off|collection/i.test(txt)) notes.push('Runs off: land short');
      if (/crowned|saucer/i.test(txt)) notes.push('Crowned: aim center');
      if (/uphill green|uphill approach|green runs uphill|uphill par 3|club longer|clubs longer|a club long|plays longer uphill/i.test(txt)) notes.push('Plays up: +1 club');
      if (/downhill par 3|one club less|drops about/i.test(txt)) notes.push('Plays down: -1 club');
      if (/break/i.test(txt)) notes.push('Big break: read low side');
      if (left > 150 || (h.par === 3 && h.yards > 150)) notes.push('Long first putt likely');
      let tee = '—';
      if (h.par > 3) {
        const bad = /water|\bOB\b|pond|lake|creek|penalty|marsh|hazard/i;
        const segs = String(row.hazards || '').split(/;|,/).filter((s) => bad.test(s));
        const L = segs.some((s) => /left/i.test(s)), Rr = segs.some((s) => /right/i.test(s));
        const m = String(row.tee_plan || '').match(/^(Hybrid or 7W|Hybrid|3W or hybrid|3W|7W|4H|Full club)/i);
        const clubT = m ? m[1].replace(/ or /, '/') : 'Driver';
        const planAim = String(row.tee_plan || '').match(/(left|right)[- ]center|left side|left edge|right edge/i);
        tee = `${clubT} · ${planAim ? planAim[0].toLowerCase() : L && Rr ? 'between hazards' : L ? 'right-center' : Rr ? 'center (draw away from R)' : 'center'}`;
      }
      if (/\bOB\b/.test(txt)) rules.push('OB');
      return {
        hole: h.hole, par: h.par, yards: h.yards, sim_left: left, sim_avg_left: Math.round(a.appr / N), club_in: club || row.club_in || '', shots: shots.join('\n'),
        fairway_pct: fw == null ? null : Math.round(100 * fw), rough, rules: rules.join(' | '),
        gir_now: Math.round(100 * gN), gir_scr: Math.round(100 * gS), save_now: Math.round(100 * sN), save_scr: Math.round(100 * sS),
        tp_now: Math.round(100 * tN), tp_scr: Math.round(100 * tS),
        gain_gir: +(gS - gN).toFixed(2), gain_save: +((b.ud_made / RN) - (a.ud_made / N)).toFixed(2), gain_tp: +(tN - tS).toFixed(2),
        tee, exp_now: a.sum / N, exp_scr: b.sum / RN,
        target, light, miss: window.gsMissSide(/^No (guide|public)/.test(row.hazards || '') ? '' : (row.hazards || row.plan_note), h.par),
        green_note: notes.length ? notes.join(' · ') : '—', route: target, putt: notes.join(' · '),
      };
    });
  },
});

dash.calc('card_targets', {
  inputs: ['card_funnel', 'card_par'],
  title: 'Par targets for the caddie card',
  description: 'Per round on this course: greens, saves, missed-and-not-saved and 3-putts, today against scratch, with the holes where each gap is biggest and how the card goes after it.',
  fn: (f, rows) => {
    if (f.length < 2 || !rows.length) return [];
    const t = f[0], s = f[1];
    const top = (k) => [...rows].sort((a, b) => b[k] - a[k]).slice(0, 4).filter((r) => r[k] > 0.02).map((r) => r.hole).sort((a, b) => a - b).join(', ') || '—';
    const lay = rows.filter((r) => r.par === 5 || r.sim_left > 150).map((r) => r.hole).join(', ');
    const g = (x) => (x > 0 ? '+' : '') + x.toFixed(1);
    return [
      { part: 'Greens hit', today: t.greens, scratch: s.greens, gap: g(s.greens - t.greens), holes: top('gain_gir'),
        how: `Aim at the center, not the pin. Lay up to a full-wedge number on holes ${lay || '—'}. With 150+ yds in, take the club that reaches the back half. Skill: speed and approach work.` },
      { part: 'Missed greens saved', today: t.saved, scratch: s.saved, gap: g(s.saved - t.saved), holes: top('gain_save'),
        how: 'Miss on the side the card marks (open, uphill chip, no short-siding). Chip to a landing spot, putt from inside 6 ft. Skill: up-and-down game.' },
      { part: 'Missed and not saved', today: t.missed_no_par, scratch: s.missed_no_par, gap: g(s.missed_no_par - t.missed_no_par), holes: top('gain_save'),
        how: 'Falls as greens and saves rise together: every extra green or save is one less here.' },
      { part: '3-putts', today: t.three_putts, scratch: s.three_putts, gap: g(s.three_putts - t.three_putts), holes: top('gain_tp'),
        how: 'Lag every first putt from 30+ ft to a 3-ft circle; leave it below the hole on sloping greens. Skill: lag ladder and the 3-4 ft gate.' },
    ];
  },
});

// (The retired "Path to scratch" calcs were switched off in the live dashboard and are left out of this copy.)

// ---------- Field scoring (girls' tournament database) ----------
window.gsFieldRows = (rows) => rows.map((r) => ({
  ...r, event_id: Number(r.event_id), hole: Number(r.hole), par: Number(r.par), score: Number(r.score),
  round_no: Number(r.round_no), to_par: Number(r.score) - Number(r.par),
  posn: parseInt(String(r.pos || '').replace('T', ''), 10) || null,
}));
window.gsFsEvent = () => Number(dash.params().t_event) || -1;
window.gsProfile = (rs) => {
  const n = rs.length;
  if (!n) return null;
  const per18 = (k) => +(18 * k / n).toFixed(1);
  const byRound = d3.groups(rs, (r) => r.event_id + '|' + r.round_no);
  let bb = 0, bbN = 0;
  byRound.forEach(([, h]) => {
    const s = [...h].sort((a, b) => a.hole - b.hole);
    for (let i = 1; i < s.length; i++) if (s[i - 1].to_par >= 1 && s[i].hole === s[i - 1].hole + 1) { bbN++; if (s[i].to_par <= 0) bb++; }
  });
  const full = byRound.filter(([, h]) => h.length === 18);
  const fb = full.length ? d3.mean(full, ([, h]) => d3.sum(h.filter((x) => x.hole > 9), (x) => x.to_par) - d3.sum(h.filter((x) => x.hole <= 9), (x) => x.to_par)) : null;
  const cl = full.length ? d3.mean(full, ([, h]) => d3.sum(h.filter((x) => x.hole >= 16), (x) => x.to_par)) : null;
  const pt = (p) => { const x = rs.filter((r) => r.par === p); return x.length ? +d3.mean(x, (r) => r.to_par).toFixed(2) : null; };
  const bog = rs.filter((r) => r.to_par === 1).length, dbl = rs.filter((r) => r.to_par === 2).length, tri = rs.filter((r) => r.to_par >= 3).length;
  const blow = 18 * (dbl + tri) / n, bogs = 18 * bog / n;
  const sd = d3.deviation(rs, (r) => r.to_par);
  return {
    rounds: byRound.length, holes: n, to_par18: per18(d3.sum(rs, (r) => r.to_par)), birdies18: per18(rs.filter((r) => r.to_par < 0).length),
    bogeys18: per18(bog), doubles18: per18(dbl), triples18: per18(tri), par3: pt(3), par4: pt(4), par5: pt(5),
    sd: sd == null ? null : +sd.toFixed(2), bounce: bbN ? Math.round(100 * bb / bbN) : null,
    back_minus_front: fb == null ? null : +fb.toFixed(1), closing3: cl == null ? null : +cl.toFixed(1),
    profile: blow >= 1.5 ? 'Blow-up driven' : bogs >= 6 ? 'Bogey grind (ball-striking)' : (blow < 0.7 && bogs < 4 ? 'Steady' : 'Mixed'),
  };
};

dash.calc('fs_events', {
  inputs: ['field_scores'],
  title: 'Tournaments in the scoring database',
  description: 'Each girls tournament: course, division, players, rounds and holes recorded per round.',
  fn: (fs) => {
    const rows = window.gsFieldRows(fs).filter((r) => r.circuit !== 'Own rounds');
    return d3.groups(rows, (r) => r.event_id).map(([id, rs]) => {
      const r = rs[0];
      return { event_id: id, event: r.event, course: r.course, division: r.division, season: r.season || '', tees: r.tees || '',
        players: new Set(rs.map((x) => x.player)).size, rounds: new Set(rs.map((x) => x.player + '|' + x.round_no)).size,
        holes_per_round: d3.max(d3.rollups(rs, (v) => v.length, (x) => x.player + '|' + x.round_no), (d) => d[1]) };
    }).sort((a, b) => a.event_id - b.event_id);
  },
});

window.gsFsAlias = { laurelhill_qual: 'laurelhill_gr', richmondcc: 'richmondcc_gold', argyle_white: 'argyle_green' };
window.gsFsCourse = (rows, courses) => {
  const id = rows.length ? (window.gsFsAlias[rows[0].course_id] || rows[0].course_id) : '';
  const holes = (courses || []).filter((c) => c.course_id === id);
  return { id, holes, total: d3.sum(holes, (c) => Number(c.yards)), event_yds: Number(rows.length && rows[0].yardage) || null, tee: holes.length ? holes[0].course : '' };
};

dash.calc('fs_difficulty', {
  inputs: ['field_scores', 'courses', 'course_hazards'],
  title: 'Hole difficulty index',
  description: 'For the chosen tournament: hole length (from her tee on the course list), average score to par on each hole for the whole field, the winner and the top 3, with birdie and double-or-worse rates, a rank from hardest to easiest and the hazards where they have been researched.',
  fn: (fs, courses, hazards) => {
    const ev = window.gsFsEvent();
    const rows = window.gsFieldRows(fs).filter((r) => r.event_id === ev);
    if (!rows.length) return [];
    const C = window.gsFsCourse(rows, courses);
    const hz = (h) => { const x = (hazards || []).find((r) => r.course_id === C.id && Number(r.hole) === h); return x ? x.hazards : ''; };
    const yd = (h) => { const x = C.holes.find((c) => Number(c.hole) === h); return x ? Number(x.yards) : null; };
    const best = d3.min(rows, (r) => r.posn);
    const out = d3.groups(rows, (r) => r.hole).map(([h, rs]) => {
      const w = rs.filter((r) => r.posn === best), t3 = rs.filter((r) => r.posn != null && r.posn <= 3);
      return { hole: h, par: rs[0].par, yards: Number(rs[0].hole_yds) || yd(h), hazards: hz(h) || '—', n: rs.length, field: +d3.mean(rs, (r) => r.to_par).toFixed(2),
        winner: w.length ? +d3.mean(w, (r) => r.to_par).toFixed(2) : null, top3: t3.length ? +d3.mean(t3, (r) => r.to_par).toFixed(2) : null,
        birdie_pct: Math.round(100 * rs.filter((r) => r.to_par < 0).length / rs.length),
        double_pct: Math.round(100 * rs.filter((r) => r.to_par >= 2).length / rs.length) };
    });
    [...out].sort((a, b) => b.field - a.field).forEach((r, i) => { r.rank = i + 1; });
    out.forEach((r) => {
      r.plan = r.rank <= 3 ? 'Hardest: center of green, bogey is fine' : r.rank > out.length - 3 ? 'Easiest: attack, birdie chance'
        : r.double_pct >= 15 ? 'Blow-up risk: play to the safe side' : '—';
    });
    return out.sort((a, b) => a.hole - b.hole);
  },
});

dash.calc('fs_distance', {
  inputs: ['fs_difficulty', 'field_scores', 'courses'],
  title: 'Distance and difficulty',
  description: 'For the chosen tournament, by par: shortest and longest hole, the field score to par on each, and how many strokes harder the field found a hole for every 25 yards of length (a straight-line fit across that par). Also the tee the yardages come from against the tee the event was played from.',
  fn: (diff, fs, courses) => {
    if (!diff.length) return [];
    const ev = window.gsFsEvent();
    const C = window.gsFsCourse(window.gsFieldRows(fs).filter((r) => r.event_id === ev), courses);
    const out = [3, 4, 5].map((p) => {
      const h = diff.filter((r) => r.par === p && r.yards != null);
      if (!h.length) return null;
      const s = [...h].sort((a, b) => a.yards - b.yards), lo = s[0], hi = s[s.length - 1];
      let per25 = null, r = null;
      if (h.length >= 3) {
        const mx = d3.mean(h, (d) => d.yards), my = d3.mean(h, (d) => d.field);
        const sxy = d3.sum(h, (d) => (d.yards - mx) * (d.field - my)), sxx = d3.sum(h, (d) => (d.yards - mx) ** 2), syy = d3.sum(h, (d) => (d.field - my) ** 2);
        if (sxx > 0) per25 = +(25 * sxy / sxx).toFixed(2);
        if (sxx > 0 && syy > 0) r = +(sxy / Math.sqrt(sxx * syy)).toFixed(2);
      }
      const strength = r == null ? 'too few holes' : Math.abs(r) >= 0.6 ? 'strong' : Math.abs(r) >= 0.3 ? 'moderate' : 'weak: something other than length decides it';
      return { par: p, holes: h.length, shortest: `#${lo.hole} ${lo.yards} yds (${lo.field >= 0 ? '+' : ''}${lo.field})`, longest: `#${hi.hole} ${hi.yards} yds (${hi.field >= 0 ? '+' : ''}${hi.field})`, per25, r, strength };
    }).filter(Boolean);
    const evRows = window.gsFieldRows(fs).filter((r) => r.event_id === ev);
    const own = evRows.length && Number(evRows[0].hole_yds) > 0;
    return out.map((o) => Object.assign(o, { tee: own ? 'the event card' : C.tee, tee_yds: own ? C.event_yds : (C.total || null), event_yds: own ? null : C.event_yds, own }));
  },
});

dash.calc('fs_champ', {
  inputs: ['field_scores'],
  title: 'Champion scoring profile',
  description: 'How the winner of the chosen tournament beat the rest of the field: strokes per round gained on par 3s, 4s and 5s and on each nine, with birdies and doubles.',
  fn: (fs) => {
    const ev = window.gsFsEvent();
    const rows = window.gsFieldRows(fs).filter((r) => r.event_id === ev);
    if (!rows.length) return [];
    const best = d3.min(rows, (r) => r.posn);
    const w = rows.filter((r) => r.posn === best), rest = rows.filter((r) => r.posn !== best);
    if (!w.length) return [];
    const rounds = new Set(w.map((r) => r.round_no)).size, perRound = w.length / rounds;
    const gain = (f) => {
      const a = w.filter(f), b = rest.filter(f);
      if (!a.length || !b.length) return null;
      return +((d3.mean(b, (r) => r.to_par) - d3.mean(a, (r) => r.to_par)) * a.length / rounds).toFixed(1);
    };
    return [{ event: w[0].event, course: w[0].course, winner: w[0].player, rounds, holes_per_round: perRound, total_to_par: d3.sum(w, (r) => r.to_par),
      field_size: new Set(rows.map((r) => r.player)).size, par3: gain((r) => r.par === 3), par4: gain((r) => r.par === 4), par5: gain((r) => r.par === 5),
      front: gain((r) => r.hole <= 9), back: gain((r) => r.hole > 9),
      birdies: +(w.filter((r) => r.to_par < 0).length / rounds).toFixed(1), doubles: +(w.filter((r) => r.to_par >= 2).length / rounds).toFixed(1) }];
  },
});

dash.calc('fs_bench', {
  inputs: ['field_scores'],
  title: 'Performance benchmarks',
  description: 'Nailah against VSGA event winners, top-3 finishers and every girl in the database: score to par, par-3/4/5 scoring, birdies, bogeys and blow-ups per 18 holes, bounce-back after a bogey and back-nine scoring. Her par-3 course rounds (Burke Lake) are left out.',
  fn: (fs) => {
    const rows = window.gsFieldRows(fs);
    const vs = rows.filter((r) => r.circuit !== 'Own rounds');
    const groups = [
      ['Nailah (her logged rounds)', rows.filter((r) => r.circuit === 'Own rounds' && r.course_id !== 'burkelake_red_f9')],
      ['Event winners', vs.filter((r) => r.posn === 1)],
      ['Top 3 finishers', vs.filter((r) => r.posn != null && r.posn <= 3)],
      ['All girls in the database', vs],
    ];
    return groups.map(([group, rs]) => ({ group, ...(window.gsProfile(rs) || {}) })).filter((r) => r.holes);
  },
});

dash.calc('fs_levels', {
  inputs: ['field_scores', 'national_benchmarks', 'tour_rank'],
  title: 'State, regional and national leaders vs course rating',
  description: 'Score per 18-hole round minus the course rating, so courses of different difficulty compare fairly: VSGA (state) and Mid-Atlantic (regional) winners and top 3 from the scoring database, AJGA (national) winners and 10th place, and Nailah from the simulator averaged over her rated tour courses. The gap column is how many strokes per round she would need to drop to reach each level.',
  fn: (fs, nat, rank) => {
    const rows = window.gsFieldRows(fs).filter((r) => r.circuit !== 'Own rounds' && Number(r.rating) > 0);
    const rounds = d3.groups(rows, (r) => r.event_id + '|' + r.player + '|' + r.round_no).filter(([, h]) => h.length === 18)
      .map(([, h]) => ({ vsga: /VSGA/.test(h[0].circuit), posn: h[0].posn, d: d3.sum(h, (x) => x.score) - Number(h[0].rating) }));
    const grp = (level, group, rs) => (rs.length ? { level, group, vs_rating: +d3.mean(rs, (r) => r.d).toFixed(1), rounds: rs.length, source: 'Scoring database (rated 18-hole rounds)' } : null);
    const ms = rank.filter((r) => r.rating != null);
    const me = ms.length ? { level: 'Nailah', group: `Nailah (simulated, ${ms.length} rated tour courses)`, vs_rating: +d3.mean(ms, (r) => r.expected - r.rating).toFixed(1), rounds: null, source: 'Simulator at her driver distance' } : null;
    const out = [
      ...nat.map((r) => ({ level: r.level, group: r.group, vs_rating: +(Number(r.score_per_round) - Number(r.course_rating)).toFixed(1), rounds: null, source: r.source })),
      grp('State (VSGA)', 'VSGA event winners', rounds.filter((r) => r.vsga && r.posn === 1)),
      grp('State (VSGA)', 'VSGA top 3', rounds.filter((r) => r.vsga && r.posn != null && r.posn <= 3)),
      grp('State (VSGA)', 'VSGA girls listed', rounds.filter((r) => r.vsga)),
      grp('Regional', 'Mid-Atlantic event winners (MAPGA and others)', rounds.filter((r) => !r.vsga && r.posn === 1)),
      grp('Regional', 'Mid-Atlantic girls listed', rounds.filter((r) => !r.vsga)),
      me,
    ].filter(Boolean).sort((a, b) => a.vs_rating - b.vs_rating);
    out.forEach((r) => { r.gap = me && r !== me ? +(me.vs_rating - r.vs_rating).toFixed(1) : null; });
    return out;
  },
});

dash.calc('fs_players', {
  inputs: ['field_scores'],
  title: 'Blow-up and volatility tracker',
  description: 'Every player in the database across all her rounds: bogeys, doubles and triples per 18, hole-score spread, bounce-back rate and front/back splits, with a profile label.',
  fn: (fs) => {
    const rows = window.gsFieldRows(fs).filter((r) => r.course_id !== 'burkelake_red_f9');
    return d3.groups(rows, (r) => r.player).map(([player, rs]) => {
      const vs = rs.filter((r) => r.circuit !== 'Own rounds');
      const fin = vs.filter((r) => r.posn != null);
      return { player, grad_year: rs[0].grad_year || '', events: new Set(rs.map((r) => r.event_id)).size,
        best_finish: fin.length ? d3.min(fin, (r) => r.posn) : null, ...window.gsProfile(rs) };
    }).sort((a, b) => a.to_par18 - b.to_par18);
  },
});

dash.calc('fs_momentum', {
  inputs: ['field_scores'],
  title: 'Front-nine vs back-nine momentum',
  description: 'For the chosen tournament, each 18-hole round: score to par on each nine, the last three holes, and how often a bogey or worse was followed by par or better.',
  fn: (fs) => {
    const ev = window.gsFsEvent();
    const rows = window.gsFieldRows(fs).filter((r) => r.event_id === ev);
    return d3.groups(rows, (r) => r.player + '|' + r.round_no).filter(([, h]) => h.length === 18).map(([, h]) => {
      const s = [...h].sort((a, b) => a.hole - b.hole);
      let bb = 0, bbN = 0;
      for (let i = 1; i < 18; i++) if (s[i - 1].to_par >= 1) { bbN++; if (s[i].to_par <= 0) bb++; }
      const front = d3.sum(s.filter((x) => x.hole <= 9), (x) => x.to_par), back = d3.sum(s.filter((x) => x.hole > 9), (x) => x.to_par);
      return { key: s[0].player + ' R' + s[0].round_no, player: s[0].player, pos: s[0].pos, round: s[0].round_no, front, back, swing: back - front,
        closing3: d3.sum(s.filter((x) => x.hole >= 16), (x) => x.to_par), bounce: bbN ? Math.round(100 * bb / bbN) + '% (' + bb + '/' + bbN + ')' : '—' };
    }).sort((a, b) => (a.player === b.player ? a.round - b.round : (parseInt(String(a.pos).replace('T', ''), 10) || 99) - (parseInt(String(b.pos).replace('T', ''), 10) || 99)));
  },
});

// ---------- Tour hole-by-hole detail ----------
window.gsErf = (x) => { const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x)); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
window.gsGreenPct = (disp, width) => { const s = Math.max(1, disp) / 2 / 1.2816; return Math.round(100 * window.gsErf((width || 28) / 2 / s / Math.SQRT2)); };

dash.calc('tour_events', {
  inputs: ['field_scores'],
  title: 'Tournaments by course',
  description: 'Girls tournaments in the scoring database, keyed to the course-list course they were played on.',
  fn: (fs) => d3.groups(window.gsFieldRows(fs).filter((r) => r.circuit !== 'Own rounds'), (r) => r.event_id).map(([id, rs]) => ({
    event_id: id, event: rs[0].event, course_id: window.gsFsAlias[rs[0].course_id] || rs[0].course_id, players: new Set(rs.map((r) => r.player)).size,
    rows: rs.length, holes: d3.max(d3.rollups(rs, (v) => v.length, (r) => r.player + '|' + r.round_no), (d) => d[1]) })),
});

dash.calc('tour_detail', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live', 'bag', 'field_scores', 'course_hazards', 'tour_events'],
  title: 'Hole-by-hole: winner, field and Nailah',
  description: 'For the chosen tour course: each hole with how the field and the winner scored it (from the chosen tournament), her simulated score at her driver distance, the course-management plan her distances call for (go for it or lay up to a full wedge), the green-hit chance if she goes for it, and what it would take to make birdie.',
  fn: (courses, wedges, assumptions, curves, bag, fs, hazards, evs) => {
    const p = dash.params();
    const cid = p.t_course || 'danville_white', drive = Number(p.drive ?? 190);
    const holes = courses.filter((c) => c.course_id === cid);
    if (!holes.length || !assumptions.length || !curves.length) return [];
    const sim = window.golfSim(courses, wedges, assumptions, curves, cid, drive);
    const num = (v) => { const m = String(v).match(/[0-9.]+/g); return m ? d3.mean(m.map(Number)) : null; };
    const full = bag.filter((r) => r.club !== 'Driver').map((r) => ({ n: r.club, c: Math.round(num(r.carry)), d: Number(r.dispersion_y) || 20 })).filter((x) => x.c).sort((a, b) => b.c - a.c);
    const last = wedges.reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
    const wl = wedges.filter((r) => r.session_date === last).map((r) => ({ n: `${r.club} ${String(r.swing).toLowerCase()}`, c: Number(r.carry), d: 12 })).sort((a, b) => b.c - a.c);
    const maxW = wl.length ? wl[0].c : 100, wName = wl.length ? wl[0].n : 'full wedge';
    const all = [...full, ...wl];
    const longest = full[0] || { n: '3W', c: 170, d: 30 };
    const near = (y) => all.reduce((b, x) => (Math.abs(x.c - y) < Math.abs(b.c - y) ? x : b), all[0]);
    const R5 = (x) => Math.round(x / 5) * 5;
    const G = curves.filter((r) => r.curve === 'gir').map((r) => [Number(r.x), Number(r.y)]).sort((a, b) => a[0] - b[0]);
    const gir = (y) => { if (!G.length) return 50; if (y <= G[0][0]) return Math.round(100 * G[0][1]); for (let i = 1; i < G.length; i++) if (y <= G[i][0]) { const [x0, y0] = G[i - 1], [x1, y1] = G[i]; return Math.round(100 * (y0 + (y1 - y0) * (y - x0) / (x1 - x0))); } return Math.round(100 * G[G.length - 1][1]); };
    // field
    const mine = evs.filter((e) => e.course_id === cid);
    const ev = mine.find((e) => e.event_id === Number(p.t_event)) || [...mine].sort((a, b) => b.rows - a.rows)[0];
    const er = ev ? window.gsFieldRows(fs).filter((r) => r.event_id === ev.event_id) : [];
    const best = er.length ? d3.min(er, (r) => r.posn) : null;
    const win = er.filter((r) => r.posn === best);
    return sim.holes.map((h, j) => {
      const a = sim.acc[j], N = sim.N, Y = h.yards;
      const fr = er.filter((r) => r.hole === h.hole), wr = win.filter((r) => r.hole === h.hole);
      const hz = (hazards || []).find((r) => r.course_id === cid && Number(r.hole) === h.hole);
      let plan, birdie, shots, go = null;
      if (h.par === 3) {
        const c = near(Y); go = gir(Y);
        shots = [[c.n, Y]];
        plan = `${c.n} to the fat side of the green (about ${go}% to hit it). A miss short and in the middle leaves an easy chip; never short-side her.${go < 35 ? ' A long par 3 for her: middle of the green, and a chip-and-putt par is the realistic goal.' : ''}`;
        birdie = `Green hit, then a 15–20 ft putt. Tighter ${c.n} spread (${c.d} yds today) is the lever.`;
      } else if (h.par === 4) {
        const R = Math.max(0, Y - drive);
        if (R <= maxW + 5) {
          const c = near(R); shots = [['Driver', drive], [c.n, R]];
          plan = `Driver, then ${c.n} from ${R} yds: a scoring hole, attack the pin.`;
          birdie = `Already a wedge in: hit it inside 15 ft.`;
        } else if (R <= longest.c + 5) {
          const c = near(R); go = gir(R);
          shots = [['Driver', drive], [c.n, R]];
          plan = go >= 40
            ? `Go for it: ${c.n} from ${R} yds hits the green about ${go}% of the time. Aim at the fat side; a miss should leave a simple chip.`
            : `${c.n} from ${R} yds to the front-center, not the pin: about ${go}% to hit the green. Play the miss short and in front (no bunker, no OB side) so it's a chip-and-putt par and bogey at worst. Laying up from here gains little: a wedge from ${maxW} still leaves a putt.`;
          birdie = `Drive ${Y - maxW} yds (+${Y - maxW - drive}) to have a full wedge in, or a ${c.n} that holds the green from ${R}.`;
        } else {
          const gapL = R - longest.c;
          if (gapL <= 30) {
            shots = [['Driver', drive], [longest.n, longest.c], ['Pitch', gapL]];
            plan = `Three-shot hole for her: ${R} yds left is past her ${longest.n} (${longest.c}). Hit it to the safe side short of the green to leave a ${gapL}-yd pitch, then pitch and one putt for par. Stay out of the front bunkers: a short-sided pitch is the score-killer here.`;
          } else {
            let lay = R5(R - maxW); if (lay > longest.c) lay = longest.c;
            const lc = near(lay), left = R - lay, ac = near(left);
            shots = [['Driver', drive], [lc.n, lay], [ac.n, left]];
            plan = `Three-shot hole for her: she can't reach from ${R} yds (her ${longest.n} carries ${longest.c}). Lay up with ${lc.n} ${lay} yds to leave a full ${ac.n} (${left} yds), then wedge close for a one-putt par. Don't hit ${longest.n} flat out: it leaves ${gapL} yds, an awkward half shot that brings bunkers and a hard chip into play.`;
          }
          birdie = `Needs a ${Y - maxW}-yd drive (+${Y - maxW - drive}) for a wedge in; or, from today's drive, a ${R}-yd second shot (${gapL} more than her ${longest.n}).`;
        }
      } else {
        const R = Math.max(0, Y - drive);
        if (R <= longest.c + 10) {
          const c = near(R); go = gir(R);
          shots = [['Driver', drive], [c.n, R]];
          plan = `Reachable in two: ${c.n} from ${R} yds (about ${go}% to hit the green). Only go with a clear front; otherwise lay up to ${wName}.`;
          birdie = `Two shots to the green and two putts.`;
        } else {
          let sec = R5(R - maxW); if (sec > longest.c) sec = longest.c;
          if (R - longest.c <= 30) sec = longest.c;
          const sc = near(sec), left = R - sec, ac = left <= 30 ? { n: 'Pitch' } : near(left);
          shots = [['Driver', drive], [sc.n, sec], [ac.n, left]];
          plan = `Three-shot par 5: driver, ${sc.n} ${sec} yds, then ${ac.n} from ${left} yds. Pick the lay-up that leaves her favourite full number, not the longest club.`;
          birdie = (left > maxW + 5 ? `Get the third to a full wedge: ${left - maxW} more yds from the drive and second shot. ` : 'Wedge third inside 10 ft. ') + `Reaching in two needs a ${R}-yd second shot (her ${longest.n}: ${longest.c}) or a ${Y - longest.c}-yd drive.`;
        }
      }
      const exp = a.sum / N, field = fr.length ? d3.mean(fr, (r) => r.to_par) : null;
      return {
        hole: h.hole, par: h.par, yards: Y, hcp: h.hcp_w, exp: +exp.toFixed(2), exp_to_par: +(exp - h.par).toFixed(2),
        par_pct: Math.round(100 * a.parb / N), dbl_pct: Math.round(100 * a.dbl / N), gir_pct: Math.round(100 * a.gir / N),
        field: field == null ? null : +field.toFixed(2), winner: wr.length ? +d3.mean(wr, (r) => r.score).toFixed(1) : null,
        winner_name: win.length ? win[0].player : '', field_birdie: fr.length ? Math.round(100 * fr.filter((r) => r.to_par < 0).length / fr.length) : null,
        field_double: fr.length ? Math.round(100 * fr.filter((r) => r.to_par >= 2).length / fr.length) : null, n: fr.length,
        vs_field: field == null ? null : +(exp - h.par - field).toFixed(2), go, plan, birdie,
        shots: shots.map(([n, d]) => `${n}:${Math.round(d)}`).join('|'), hazards: hz ? hz.hazards : '', event: ev ? ev.event : '', drive,
        ev_yards: fr.length && Number(fr[0].hole_yds) ? Number(fr[0].hole_yds) : Y,
        winner_tp: wr.length ? +(d3.mean(wr, (r) => r.to_par)).toFixed(2) : null,
        field_triple: fr.length ? Math.round(100 * fr.filter((r) => r.to_par >= 3).length / fr.length) : null,
      };
    });
  },
});

dash.calc('tour_holes_cmp', {
  inputs: ['tour_detail'],
  title: 'Winner vs field by hole',
  description: 'For the chosen tournament: each hole the field played, the field average and the winner\'s average to par, strokes the winner gained there, birdie, double and triple rates, and Nailah\'s expected score and double chance with her course-management plan, with where that plan beats the field.',
  fn: (det) => det.filter((h) => h.field != null).map((h) => {
    const gain = h.winner_tp == null ? null : +(h.field - h.winner_tp).toFixed(2);
    let edge;
    if (h.field_double >= 20 && h.dbl_pct <= h.field_double - 5) edge = `Blow-up hole for the field (${h.field_double}% double+). Her plan keeps double to ${h.dbl_pct}%: take the safe line, bogey is a good score.`;
    else if (h.vs_field <= 0) edge = 'She is expected to match or beat the field here: play the plan and attack if it gives a wedge.';
    else if (h.par === 3) edge = `Par 3 at ${h.yards} yds: fat side of the green, two putts. Every par here gains on the field.`;
    else if (/Three-shot|Lay up/.test(h.plan)) edge = 'Too long to reach in two: a smart lay-up to a full wedge limits the damage.';
    else edge = `Trails the field by ${h.vs_field.toFixed(2)}: front-center target, avoid the short side.`;
    return { hole: h.hole, par: h.par, yards: h.ev_yards, field: h.field, winner: h.winner_tp, gain, birdie: h.field_birdie, dbl: h.field_double, triple: h.field_triple,
      nailah: h.exp_to_par, n_dbl: h.dbl_pct, vs_field: h.vs_field, edge, winner_name: h.winner_name, event: h.event };
  }).map((r, i, a) => ({ ...r, rank: 1 + a.filter((x) => x.field > r.field).length })),
});

dash.calc('tour_trend', {
  inputs: ['tour_holes_cmp'],
  title: 'Tournament trends by par',
  description: 'For the chosen tournament, by par: field and winner average to par, strokes the winner gained per round, the double-or-worse rate, the hole with the most blow-ups, and how much the double rate rises for every 25 yards of length (a straight-line fit across holes of that par).',
  fn: (rows) => {
    if (!rows.length) return [];
    const by = [3, 4, 5].map((p) => {
      const h = rows.filter((r) => r.par === p);
      if (!h.length) return null;
      let per25 = null;
      if (h.length >= 3) {
        const mx = d3.mean(h, (d) => d.yards), my = d3.mean(h, (d) => d.dbl);
        const sxx = d3.sum(h, (d) => (d.yards - mx) ** 2);
        if (sxx > 0) per25 = +(25 * d3.sum(h, (d) => (d.yards - mx) * (d.dbl - my)) / sxx).toFixed(1);
      }
      const worst = [...h].sort((a, b) => b.dbl - a.dbl)[0];
      return { group: 'Par ' + p, holes: h.length, field: +d3.mean(h, (r) => r.field).toFixed(2), winner: h.every((r) => r.winner != null) ? +d3.mean(h, (r) => r.winner).toFixed(2) : null,
        gain_round: h.every((r) => r.gain != null) ? +d3.sum(h, (r) => r.gain).toFixed(1) : null, dbl: Math.round(d3.mean(h, (r) => r.dbl)),
        worst: `#${worst.hole} (${worst.yards} yds, ${worst.dbl}%)`, per25, nailah: +d3.mean(h, (r) => r.nailah).toFixed(2) };
    }).filter(Boolean);
    const all = rows;
    by.push({ group: 'All holes', holes: all.length, field: +d3.mean(all, (r) => r.field).toFixed(2), winner: all.every((r) => r.winner != null) ? +d3.mean(all, (r) => r.winner).toFixed(2) : null,
      gain_round: all.every((r) => r.gain != null) ? +d3.sum(all, (r) => r.gain).toFixed(1) : null, dbl: Math.round(d3.mean(all, (r) => r.dbl)),
      worst: (() => { const w = [...all].sort((a, b) => b.dbl - a.dbl)[0]; return `#${w.hole} (${w.yards} yds, ${w.dbl}%)`; })(), per25: null, nailah: +d3.mean(all, (r) => r.nailah).toFixed(2) });
    return by;
  },
});

dash.calc('tour_tiles', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves_live', 'tour_board'],
  title: 'Tournament board headline numbers',
  description: 'For the course of the chosen tournament at her driver distance: expected score, greens in regulation, putts and doubles or worse per round from the simulator, and her projected gap to the tournament winner and to the top-5 average on the same holes.',
  fn: (courses, wedges, assumptions, curves, board) => {
    const p = dash.params(), cid = p.t_course || 'danville_white';
    if (!courses.some((c) => c.course_id === cid) || !assumptions.length || !curves.length) return [];
    const sim = window.golfSim(courses, wedges, assumptions, curves, cid, Number(p.drive ?? 190));
    if (!sim.totals.length) return [];
    const me = board.find((r) => r.me), win = board.find((r) => r.posn === 1), t5 = board.filter((r) => !r.me && r.posn != null && r.posn <= 5);
    const t5avg = t5.length ? d3.mean(t5, (r) => r.per_round) : null;
    return [{
      expected: +d3.mean(sim.totals).toFixed(1), par: sim.par, vs_par: +(d3.mean(sim.totals) - sim.par).toFixed(1),
      gir: +d3.mean(sim.girs).toFixed(1), putts: +d3.mean(sim.puttT).toFixed(1), doubles: +d3.mean(sim.dbls).toFixed(1), holes: sim.holes.length,
      winner: win ? win.per_round : null, winner_name: win ? win.player : '', top5: t5avg == null ? null : +t5avg.toFixed(1), top5_n: t5.length,
      gap_win: me && win ? +(me.per_round - win.per_round).toFixed(1) : null, gap_top5: me && t5avg != null ? +(me.per_round - t5avg).toFixed(1) : null,
      board_holes: me ? me.holes : null,
    }];
  },
});

dash.calc('tour_board', {
  inputs: ['field_scores', 'tour_detail', 'tour_events'],
  title: 'Tournament leaderboard with Nailah projected',
  description: 'The chosen tournament: every listed player with her score per round and to par, and Nailah\'s simulated score per round on the same holes at her driver distance, placed where it would finish.',
  fn: (fs, det, evs) => {
    const p = dash.params(), cid = p.t_course || 'danville_white';
    const mine = evs.filter((e) => e.course_id === cid);
    const ev = mine.find((e) => e.event_id === Number(p.t_event)) || [...mine].sort((a, b) => b.rows - a.rows)[0];
    if (!ev) return [];
    const rows = window.gsFieldRows(fs).filter((r) => r.event_id === ev.event_id);
    const out = d3.groups(rows, (r) => r.player).map(([player, rs]) => {
      const rounds = d3.groups(rs, (r) => r.round_no);
      const per = d3.mean(rounds, ([, h]) => d3.sum(h, (x) => x.score));
      return { player, pos: rs[0].pos || '', posn: rs[0].posn, rounds: rounds.length, holes: d3.max(rounds, ([, h]) => h.length),
        per_round: +per.toFixed(1), to_par: d3.sum(rs, (r) => r.to_par), to_par_round: +(d3.sum(rs, (r) => r.to_par) / rounds.length).toFixed(1), me: false };
    });
    const played = new Set(rows.map((r) => r.hole));
    const dh = det.filter((h) => played.has(h.hole));
    if (dh.length) {
      const e = d3.sum(dh, (h) => h.exp), par = d3.sum(dh, (h) => h.par);
      out.push({ player: 'Nailah (projected)', pos: '', posn: null, rounds: 1, holes: dh.length, per_round: +e.toFixed(1), to_par: null, to_par_round: +(e - par).toFixed(1), me: true });
    }
    out.sort((a, b) => a.to_par_round - b.to_par_round);
    let k = 0; out.forEach((r) => { if (!r.me) k++; else r.pos = `would be ${k + 1} of ${out.length}`; });
    return out;
  },
});

// ---------- Distance performance (approach-distance heatmap and course fit) ----------
window.gsBands = [[0, 80, '<80'], [80, 100, '80–100'], [100, 120, '100–120'], [120, 140, '120–140'], [140, 160, '140–160'], [160, 180, '160–180'], [180, 9999, '180+']];
window.gsLay = 150;
window.gsApproach = (yards, par, drive) => (par === 3 ? yards : par === 4 ? Math.max(30, yards - drive) : Math.max(30, yards - drive - window.gsLay));
window.gsBandOf = (y) => window.gsBands.findIndex((b) => y >= b[0] && y < b[1]);
window.gsNailah = 'Nailah (self)';

dash.calc('fs_dist_rows', {
  inputs: ['field_scores', 'courses'],
  title: 'Hole scores by approach distance',
  description: 'Every hole in the database with its estimated approach distance (par 3: hole length; par 4: length minus the drive; par 5: length minus the drive and a 150-yd second shot) and the strokes gained or lost against the average girl on holes of the same par and approach band. Field players use the field drive setting, Nailah her own driver distance.',
  fn: (fs, courses) => {
    const rows = window.gsFieldRows(fs);
    const Y = new Map(courses.map((c) => [c.course_id + '|' + c.hole, Number(c.yards)]));
    const fd = Number(dash.params().fs_drive ?? 220), md = Number(dash.params().drive ?? 190);
    const out = [];
    rows.forEach((r) => {
      const cid = window.gsFsAlias[r.course_id] || r.course_id;
      const y = Number(r.hole_yds) || Y.get(cid + '|' + r.hole);
      if (!y || !r.par) return;
      const me = r.player === window.gsNailah;
      const a = window.gsApproach(y, r.par, me ? md : fd), b = window.gsBandOf(a);
      out.push({ player: r.player, me, posn: r.posn, event_id: r.event_id, par: r.par, yards: y, approach: a, band: b, to_par: r.to_par });
    });
    const base = d3.rollup(out.filter((r) => !r.me), (v) => d3.mean(v, (r) => r.to_par), (r) => r.par + '|' + r.band);
    const parBase = d3.rollup(out.filter((r) => !r.me), (v) => d3.mean(v, (r) => r.to_par), (r) => r.par);
    out.forEach((r) => { const b = base.get(r.par + '|' + r.band); r.sv = +(r.to_par - (b ?? parBase.get(r.par) ?? 0)).toFixed(3); });
    return out;
  },
});

window.gsBandStats = (rs) => window.gsBands.map((b, i) => { const x = rs.filter((r) => r.band === i); return { sv: x.length ? d3.mean(x, (r) => r.sv) : null, n: x.length }; });

dash.calc('fs_heat', {
  inputs: ['fs_dist_rows'],
  title: 'Distance performance heatmap',
  description: 'Strokes per hole gained (negative) or lost (positive) against the average girl on holes of the same par and approach band, for Nailah, the top-3 and winner groups, and every player in the database.',
  fn: (rows) => {
    if (!rows.length) return [];
    const field = rows.filter((r) => !r.me);
    const groups = [
      ['Nailah', rows.filter((r) => r.me), 'me'],
      ['Event winners', field.filter((r) => r.posn === 1), 'group'],
      ['Top 3 finishers', field.filter((r) => r.posn != null && r.posn <= 3), 'group'],
      ['All girls', field, 'group'],
    ];
    const players = d3.groups(field, (r) => r.player).map(([p, rs]) => [p, rs, 'player', d3.mean(rs, (r) => r.sv)]).sort((a, b) => a[3] - b[3]);
    return [...groups, ...players].map(([who, rs, kind]) => {
      const st = window.gsBandStats(rs), o = { who, kind, holes: rs.length, overall: rs.length ? +d3.mean(rs, (r) => r.sv).toFixed(2) : null };
      st.forEach((s, i) => { o['b' + i] = s.sv == null ? null : +s.sv.toFixed(2); o['n' + i] = s.n; });
      return o;
    });
  },
});

window.gsVerdict = (me, ref, n) => (n < 3 ? 'Too few holes' : me - ref <= 0.25 ? 'Strong' : me - ref <= 0.5 ? 'Average' : 'Weak');

dash.calc('fs_profile', {
  inputs: ['fs_dist_rows'],
  title: 'Distance performance profile',
  description: 'For the chosen player, strokes per hole against comparable holes in each approach band, beside the top-3 finishers, with a verdict: Strong when within 0.25 of the top 3, Average within 0.5, Weak beyond that.',
  fn: (rows) => {
    if (!rows.length) return [];
    const who = dash.params().fs_player || window.gsNailah;
    const me = window.gsBandStats(rows.filter((r) => r.player === who));
    const t3 = window.gsBandStats(rows.filter((r) => !r.me && r.posn != null && r.posn <= 3));
    return window.gsBands.map((b, i) => ({ band: b[2], player: me[i].sv == null ? null : +me[i].sv.toFixed(2), n: me[i].n, top3: t3[i].sv == null ? null : +t3[i].sv.toFixed(2), n_top3: t3[i].n,
      verdict: me[i].sv == null || t3[i].sv == null ? 'No holes' : window.gsVerdict(me[i].sv, t3[i].sv, me[i].n) }));
  },
});

dash.calc('fs_fit', {
  inputs: ['fs_dist_rows', 'courses', 'course_info'],
  title: 'Course fit for Nailah by approach distance',
  description: 'Each 18-hole course: the approach distances it leaves her at her driver distance, and the strokes per round she would give up to the top-3 finishers from that mix, using her strokes-by-band against theirs (bands where she has under 3 holes use her overall gap).',
  fn: (rows, courses, info) => {
    if (!rows.length || !courses.length) return [];
    const md = Number(dash.params().drive ?? 190);
    const me = window.gsBandStats(rows.filter((r) => r.me)), t3 = window.gsBandStats(rows.filter((r) => !r.me && r.posn != null && r.posn <= 3));
    const meAll = d3.mean(rows.filter((r) => r.me), (r) => r.sv) ?? 0, t3All = d3.mean(rows.filter((r) => !r.me && r.posn != null && r.posn <= 3), (r) => r.sv) ?? 0;
    const gap = (i) => (me[i].n >= 3 && t3[i].sv != null ? me[i].sv - t3[i].sv : meAll - t3All);
    return d3.groups(courses, (c) => c.course_id).filter(([, hs]) => hs.length === 18).map(([id, hs]) => {
      const ap = hs.map((h) => window.gsApproach(Number(h.yards), Number(h.par), md));
      const bands = ap.map(window.gsBandOf);
      const inf = info.find((r) => r.course_id === id) || {};
      const cnt = (lo, hi) => ap.filter((a) => a >= lo && a < hi).length;
      const byBand = d3.rollups(bands, (v) => v.length, (b) => b).sort((a, b) => b[1] - a[1]);
      return { course_id: id, course: hs[0].course, circuit: inf.circuit || '', yards: d3.sum(hs, (h) => Number(h.yards)),
        short: cnt(0, 110), mid: cnt(110, 140), long: cnt(140, 9999), avg_approach: Math.round(d3.mean(ap)),
        common: byBand.slice(0, 2).map(([b, n]) => `${window.gsBands[b][2]} (${n})`).join(', '),
        gap: +d3.sum(bands, (b) => gap(b)).toFixed(1) };
    }).sort((a, b) => a.gap - b.gap);
  },
});

// ---------- Practice round plan (Caddie card course) ----------
dash.calc('practice_plan', {
  inputs: ['card_par', 'card_rows'],
  title: 'Practice round plan',
  description: 'For the caddie-card course at her driver distance: one scored mission per hole built from the shot plan (lay-up number, tee hazard, par-3 green, hardest and easiest holes, missed-green risk), plus a green-reading bonus where the green has a quirk.',
  fn: (par, rows) => {
    if (!par.length || !rows.length) return [];
    const diff = par.map((h) => ({ hole: h.hole, d: h.exp_now - h.par }));
    const hard = new Set([...diff].sort((a, b) => b.d - a.d).slice(0, 3).map((x) => x.hole));
    const easy = new Set([...diff].sort((a, b) => a.d - b.d).slice(0, 3).map((x) => x.hole));
    return par.map((h) => {
      const r = rows.find((x) => x.hole === h.hole) || {};
      const club = String(h.club_in || '').split(' · ')[0];
      const lay = r.shot3 && r.shot3 !== '—';
      const tz = r.water || /water|\bOB\b|pond|lake|creek|out of bounds/i.test(r.hazards || '');
      const teeClub = String(h.tee || 'Driver').split(' · ')[0];
      const aim = String(h.tee || '').split(' · ')[1] || 'center';
      let type, mission, score;
      if (h.par === 3) {
        type = 'Green finder';
        mission = `Two tee balls with ${club} at the center of the green (${h.yards} yds). ${hard.has(h.hole) ? 'One of the hardest holes: the fat side is the win.' : ''}`.trim();
        score = '2 pts if both finish on the green, 1 pt for one; +1 if you make par with the better ball';
      } else if (hard.has(h.hole)) {
        type = 'Bogey-proof (worst ball)';
        mission = `Play two balls and always hit the next shot from the WORSE one, following the plan: ${String(h.shots || '').split('\n').map((s) => s.replace(/^\d+\.\s*/, '')).join(' → ')}.`;
        score = '2 pts for bogey or better with the worst ball, 1 pt for double; one of the 3 hardest holes, so bogey is a good score';
      } else if (lay) {
        type = 'Hit your number';
        mission = `Lay up so the shot into the green is exactly ${h.sim_left} yds (a full ${club}). Pace off where it finished, then hit the approach.`;
        score = '1 pt if the lay-up leaves 10 yds or less from your number, 1 pt if the approach finishes on the green';
      } else if (tz) {
        type = 'Safe-side tee shot';
        mission = `Name the side that costs a stroke out loud, then ${teeClub} aimed ${aim}. Miss? Re-tee once and note which side it went.`;
        score = '2 pts for a first ball in play on the free side, 1 pt if the re-tee is safe, 0 if both find trouble';
      } else if (easy.has(h.hole)) {
        type = 'Birdie hunt (best ball)';
        mission = `Play two balls and always take the BETTER one. Attack: ${h.sim_left} yds in with ${club}, pin-high.`;
        score = '1 pt for a birdie putt inside 15 ft, 3 pts for a birdie';
      } else if (h.gir_now < 45) {
        type = 'Up and down';
        mission = `After your approach, drop a ball on the safe-miss side (${h.miss}) and get it up and down.`;
        score = '2 pts for up and down, 1 pt for a chip inside 6 ft that misses';
      } else {
        type = 'Stock shot';
        mission = `${club} from ${h.sim_left} yds to the fat side of the green. Hit a second ball with one more club and compare.`;
        score = '1 pt per ball on the green; +1 if you make par with the first ball';
      }
      const green = String(h.green_note || '').split(' · ').filter((x) => x && x !== '—' && !/Long first putt/.test(x)).join(', ');
      return { hole: h.hole, par: h.par, yards: h.yards, type, mission, score, max: type === 'Birdie hunt (best ball)' ? 3 : type === 'Green finder' || type === 'Stock shot' ? 3 : 2,
        bonus: green ? `Green read (${green}): 3 putts from below, above and across the hole; +1 if all three are 2-putts or better` : '', bonus_max: green ? 1 : 0 };
    });
  },
});

dash.calc('practice_warmup', {
  inputs: ['card_par', 'card_rows'],
  title: 'Warm-up yardages',
  description: 'The full-swing numbers this course asks of her at her driver distance: every shot into a green and every lay-up from the shot plan, grouped by club, with how many balls to hit to each before the round.',
  fn: (par, rows) => {
    if (!par.length) return [];
    const m = new Map();
    const add = (club, y, hole, kind) => { if (!club || !y) return; const k = club; if (!m.has(k)) m.set(k, { club, ys: [], holes: [], kind: new Set() }); const o = m.get(k); o.ys.push(y); o.holes.push(hole); o.kind.add(kind); };
    par.forEach((h) => {
      const club = String(h.club_in || '').split(' · ')[0];
      add(club, h.sim_left, h.hole, h.par === 3 ? 'tee shot' : 'into the green');
      const r = rows.find((x) => x.hole === h.hole) || {};
      if (r.shot3 && r.shot3 !== '—') { const mm = String(r.shot2).match(/^(.+?) (\d+)y/); if (mm) add(mm[1], Number(mm[2]), h.hole, 'lay-up'); }
    });
    return [...m.values()].map((o) => ({ club: o.club, yards: [...new Set(o.ys)].sort((a, b) => a - b).join(', '), lo: d3.min(o.ys), holes: o.holes.sort((a, b) => a - b).join(', '),
      uses: o.holes.length, kind: [...o.kind].join(' and '), balls: Math.min(10, 3 + 2 * o.holes.length) })).sort((a, b) => b.lo - a.lo);
  },
});

dash.calc('practice_finish', {
  inputs: ['card_par', 'card_rows', 'practice_drills'],
  title: 'After-round drills for this course',
  description: 'The two drills from her practice plan this course needs most: trouble avoidance where many tee shots carry water or OB, approach where many shots in are 140+ or lay-ups, putting where many greens have a quirk, short game where her green-hit chance is low.',
  fn: (par, rows, drills) => {
    if (!par.length || !drills.length) return [];
    const n = par.length;
    const water = rows.filter((r) => r.water || /water|\bOB\b|pond|lake|creek/i.test(r.hazards || '')).length;
    const long = par.filter((h) => h.sim_left >= 140).length + rows.filter((r) => r.shot3 && r.shot3 !== '—').length;
    const greens = par.filter((h) => String(h.green_note || '').split(' · ').some((x) => x && x !== '—' && !/Long first putt/.test(x))).length;
    const gir = d3.mean(par, (h) => h.gir_now);
    const need = [
      ['trouble', water / n, `${water} of ${n} holes have water or OB in play`],
      ['approach', long / n, `${long} long approaches or lay-ups`],
      ['putting', greens / n + 0.1, `${greens} greens with a slope, tier or false front`],
      ['short_game', (60 - gir) / 60, `she hits about ${Math.round(gir)}% of greens here, so many chips`],
    ].sort((a, b) => b[1] - a[1]).slice(0, 2);
    return need.map(([k, , why]) => { const d = drills.find((x) => x.key === k); return d ? { skill: d.skill, why, drill: d.prescription[0], pass: d.pass, cue: d.cue } : null; }).filter(Boolean);
  },
});

// ---------- Logged rounds (Log a round page) ----------
window.gsLogTypes = ['Drive', 'Fairway wood', 'Iron / approach', 'Pitch', 'Chip', 'Bunker', 'Putt', 'Penalty'];
window.gsLogUnit = (type) => (type === 'Putt' ? 'ft' : type === 'Penalty' ? '' : 'yds');
window.gsLogParse = (v) => { if (typeof v === 'string') { try { return JSON.parse(v); } catch { return null; } } return v; };
// PGA Tour expected putts by first-putt distance (feet), Mark Broadie's strokes-gained baseline (approx.)
window.gsPgaPuttBase = [[0, 1.0], [2, 1.01], [3, 1.04], [4, 1.13], [5, 1.23], [6, 1.34], [7, 1.42], [8, 1.5], [9, 1.56], [10, 1.61], [15, 1.78], [20, 1.87], [30, 1.98], [40, 2.06], [50, 2.14], [60, 2.21], [90, 2.4]];
window.gsPgaPutts = (ft) => {
  const b = window.gsPgaPuttBase, x = Math.max(0, Number(ft));
  if (x >= b[b.length - 1][0]) return b[b.length - 1][1];
  for (let i = 1; i < b.length; i++) if (x <= b[i][0]) { const [x0, y0] = b[i - 1], [x1, y1] = b[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return 1;
};
window.gsDeriveHole = (h) => {
  const par = Number(h.par) || null, shots = Array.isArray(h.shots) ? h.shots : [];
  const n = shots.length, auto = n || null;
  const entered = h.score === '' || h.score == null ? null : Number(h.score);
  const score = entered ?? auto;
  const puttsShots = shots.filter((s) => s.type === 'Putt').length;
  const putts = h.putts === '' || h.putts == null ? (n ? puttsShots : null) : Number(h.putts);
  let g = null;
  for (let i = 0; i < n; i++) {
    if (shots[i].type === 'Putt') { g = i; break; }
    if (shots[i].lie === 'Green' || shots[i].lie === 'Holed') { g = i + 1; break; }
  }
  const gir = par == null ? null : g != null ? g <= par - 2 : score != null && putts != null ? score - putts <= par - 2 : null;
  const fir = par >= 4 && shots[0] && shots[0].lie ? shots[0].lie === 'Fairway' : null;
  let first = h.first_putt === '' || h.first_putt == null ? null : Number(h.first_putt);
  if (first == null) {
    const pi = shots.findIndex((s) => s.type === 'Putt');
    const prev = pi > 0 ? shots[pi - 1] : null;
    if (prev && prev.after !== '' && prev.after != null) first = Number(prev.after) * ((prev.after_unit || 'yds') === 'ft' ? 1 : 3);
  }
  const sgPutt = first != null && putts != null && putts > 0 ? +(window.gsPgaPutts(first) - putts).toFixed(2) : null;
  // Tiger 5: a wedge in hand (approach from 100 yds or less) and double chips; ticked in the form, or read from the shots
  let wedge = h.wedge === true || h.wedge === false ? h.wedge : null;
  if (wedge == null && n) wedge = shots.some((s, i) => i > 0 && !['Putt', 'Chip', 'Penalty'].includes(s.type) && (shots[i - 1].after_unit || 'yds') === 'yds' && shots[i - 1].after !== '' && shots[i - 1].after != null && Number(shots[i - 1].after) <= 100);
  let dblChip = h.dbl_chip === true || h.dbl_chip === false ? h.dbl_chip : null;
  if (dblChip == null && n) dblChip = shots.filter((s) => s.type === 'Chip' || s.type === 'Pitch' || s.type === 'Bunker').length >= 2;
  return { par, score, auto, mismatch: entered != null && auto != null && entered !== auto, putts, gir, fir,
    penalties: shots.filter((s) => s.type === 'Penalty').length, shots: n, first_putt: first, sg_putt: sgPutt, wedge, dbl_chip: dblChip };
};

dash.calc('log_holes', {
  inputs: ['logged_rounds'],
  title: 'Logged holes',
  description: 'One row per hole from rounds entered on the Log a round page. Score is the final score typed, or the number of shots recorded if none was typed; putts count the Putt shots; first putt distance is typed or taken from the shot before the first putt; strokes gained putting = PGA Tour expected putts from that distance (Broadie baseline) minus her putts; a green is hit when the shots reach the green in par minus 2 or fewer; a fairway is hit when the tee shot on a par 4 or 5 finished in the fairway.',
  fn: (logged) => {
    const out = [];
    (logged || []).forEach((r) => {
      const holes = window.gsLogParse(r.holes) || [];
      holes.forEach((h) => {
        const d = window.gsDeriveHole(h);
        if (d.score == null) return;
        out.push({ round_id: r.id, date: r.date, course_id: r.course_id, course: r.course, golfer: r.golfer || '', status: r.status || '',
          hole: Number(h.hole), yards: h.yards === '' || h.yards == null ? null : Number(h.yards), par: d.par, score: d.score, putts: d.putts,
          gir: d.gir == null ? null : d.gir ? 1 : 0, fir: d.fir == null ? null : d.fir ? 1 : 0, penalties: d.penalties, shots: d.shots,
          first_putt: d.first_putt, sg_putt: d.sg_putt, wedge: d.wedge, dbl_chip: d.dbl_chip, note: h.note || '' });
      });
    });
    return out.sort((a, b) => (a.date === b.date ? a.hole - b.hole : a.date < b.date ? 1 : -1));
  },
});

dash.calc('log_shots', {
  inputs: ['logged_rounds'],
  title: 'Logged shots',
  description: 'One row per shot from rounds entered on the Log a round page: shot type, distance traveled, distance to the hole after it, where it finished. Start distance is the hole length for the first shot and the previous shot\'s distance to the hole after that, when those were recorded.',
  fn: (logged) => {
    const out = [];
    (logged || []).forEach((r) => (window.gsLogParse(r.holes) || []).forEach((h) => {
      let start = h.yards === '' || h.yards == null ? null : Number(h.yards), su = 'yds';
      (h.shots || []).forEach((s, i) => {
        out.push({ round_id: r.id, date: r.date, course_id: r.course_id, hole: Number(h.hole), n: i + 1, type: s.type,
          start, start_unit: start == null ? '' : su, traveled: s.traveled === '' || s.traveled == null ? null : Number(s.traveled), traveled_unit: window.gsLogUnit(s.type),
          after: s.after === '' || s.after == null ? null : Number(s.after), after_unit: s.after_unit || '', lie: s.lie || '' });
        if (s.after !== '' && s.after != null) { start = Number(s.after); su = s.after_unit || 'yds'; } else start = null;
      });
    }));
    return out;
  },
});

dash.calc('rounds_all', {
  inputs: ['rounds', 'log_holes'],
  title: 'All her rounds',
  description: 'Her earlier rounds plus those entered on the Log a round page. Where a logged round has the same date and course as an earlier one, the logged round replaces it.',
  fn: (rounds, logged) => {
    const keys = new Set((logged || []).map((h) => `${h.date}|${h.course_id}`));
    const old = (rounds || []).filter((r) => !keys.has(`${r.date}|${r.course_id}`));
    const add = (logged || []).filter((h) => h.course_id).map((h) => ({ date: h.date, course_id: h.course_id, hole: String(h.hole), par: String(h.par), score: String(h.score),
      gir: h.gir == null ? '' : String(h.gir), putts: h.putts == null ? '' : String(h.putts), app_score: String(h.score), note: h.note || 'Logged on the page' }));
    return [...old, ...add];
  },
});

dash.calc('improve_plan', {
  inputs: ['courses', 'wedge_matrix', 'assumptions', 'curves', 'curves_live', 'wedge_setups'],
  title: 'What practice is worth',
  description: 'Plays the chosen course with one skill improved at a time and shows how many strokes each saves per round: wedges inside 100 yards finishing within 12 ft (1 in 4, 1 in 2, every time), putting halfway to a scratch player, short game, trouble and 10 more yards. Also measures what the latest putting test changed, and flags wedge numbers that look off.',
  fn: (courses, wedges, assumptions, curves, live, setups) => {
    if (!courses.length || !assumptions.length || !curves.length) return null;
    const p = dash.params(), cid = p.course, drive = Number(p.drive);
    const c = courses.find((r) => r.course_id === cid);
    if (!c) return null;
    const cur = live && live.length ? live : curves;
    const sim = (cv, x) => window.golfSim(courses, wedges, assumptions, cv, cid, (x && x.drive) || drive, Object.assign({ N: 3000 }, x));
    const mean = (r) => d3.mean(r.totals);
    const b = sim(cur, {}), base = mean(b);
    const saved = (x) => +(base - mean(sim(cur, x))).toFixed(1);
    const W25 = { max: 100, gir: 0.72, in12: 0.25 }, W50 = { max: 100, gir: 0.8, in12: 0.5 }, WALL = { max: 100, gir: 1, in12: 1 };
    const mk = (cv, name) => { const o = {}; cv.filter((r) => r.curve === name).forEach((r) => { o[Number(r.x)] = Number(r.y); }); return o; };
    const her = mk(cur, 'make'), scr = mk(cur, 'make_scratch');
    const half = [4, 6, 8].map((ft) => `${ft} ft ${Math.round(100 * her[ft])}→${Math.round(100 * (her[ft] + (scr[ft] - her[ft]) / 2))}%`).join(', ');
    const L = [
      { key: 'wedge', label: 'Wedges inside 100 yds', how: 'Land 1 in 4 wedges within 4 yds (12 ft) of the hole', drill: 'Wedge matrix stock swings to a 4-yd circle; PDI 9-ball matrix', retest: 'PDI session: 9-ball matrix + 3/10/20-yd wedges', x: { wedge: W25 },
        ladder: [{ label: '1 in 4 inside 12 ft', saved: null }, { label: '1 in 2', saved: saved({ wedge: W50 }) }, { label: 'every wedge', saved: saved({ wedge: WALL }) }],
        today_in12: b.per.w100_in12 == null ? null : Math.round(100 * b.per.w100_in12), per_round: +b.per.w100_per_round.toFixed(1) },
      { key: 'putt', label: 'Putting', how: `Halfway to a scratch player: ${half}`, drill: '4-6-8 game and the 3-ft circle', retest: '4-6-8 game on the Training page', x: { putt: 0.5 } },
      { key: 'chip', label: 'Short game', how: 'Get up and down more often after missing a green (halfway to scratch)', drill: 'Up-and-down game from 10–20 yds', retest: 'PDI session: 3/10/20-yd wedges', x: { chip: 0.5 } },
      { key: 'trouble', label: 'Avoiding trouble', how: 'Half as many penalty shots and punch-outs', drill: 'Caddie-card tee aims; PDI 6-ball driver fairway test', retest: 'PDI session: driver /6', x: { trouble: 0.5 } },
      { key: 'drive', label: 'Distance', how: '10 more yards off the tee', drill: 'Speed training (Rypstick) and med-ball work', retest: 'Rypstick / MLM2PRO driver speed', x: { drive: drive + 10 } },
    ].map((l) => { const out = Object.assign({}, l, { saved: saved(l.x) }); delete out.x; if (out.ladder) out.ladder[0].saved = out.saved; return out; })
      .sort((a2, b2) => b2.saved - a2.saved);
    const wedge = L.find((l) => l.key === 'wedge');
    const others = L.filter((l) => l.key !== 'wedge');
    const both = saved({ wedge: W25, putt: 0.5 });
    let putt = null;
    const pct = (cv) => { const o = {}; cv.filter((r) => r.curve === 'make').forEach((r) => { o[Number(r.x)] = Math.round(Number(r.y) * 100); }); return o; };
    if (live && live.length) {
      const a1 = pct(curves), b1 = pct(live);
      if ([4, 6, 8].some((ft) => a1[ft] != null && b1[ft] != null && a1[ft] !== b1[ft])) {
        const row = live.find((r) => r.curve === 'make' && String(r.basis || '').startsWith('Training log'));
        const old = mean(sim(curves, {}));
        putt = { date: row ? String(row.basis).replace('Training log ', '') : null, rows: [4, 6, 8].map((ft) => ({ ft, before: a1[ft], after: b1[ft] })), before: +old.toFixed(1), after: +base.toFixed(1), saved: +(old - base).toFixed(1) };
      }
    }
    const issues = [];
    const clubs = ['PW', '52°', '56°', '60°'];
    const v = (r) => (r.carry_hi != null && r.carry_hi !== '' ? (Number(r.carry) + Number(r.carry_hi)) / 2 : Number(r.carry));
    const last = (setups || []).reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
    [...new Set((setups || []).filter((r) => r.session_date === last).map((r) => r.matrix))].forEach((m) => {
      const rows = setups.filter((r) => r.matrix === m && r.session_date === last);
      ['Hip', 'Chest', 'Shoulder'].forEach((s2) => {
        const seq = clubs.map((cl) => rows.find((r) => r.club === cl && r.swing === s2)).filter(Boolean);
        for (let i = 1; i < seq.length; i++) if (v(seq[i]) > v(seq[i - 1])) { issues.push(`${m}: ${seq[i].club} ${s2.toLowerCase()} (${seq[i].carry}) goes farther than ${seq[i - 1].club} (${seq[i - 1].carry}). More loft should go shorter, so retest it.`); break; }
      });
    });
    return { course: c.course, drive, base: +base.toFixed(1), wedge, levers: others, both, putt_lever: others.find((l) => l.key === 'putt'), putt, issues };
  },
});

dash.calc('top3_profile', {
  inputs: ['field_scores', 'courses', 'wedge_matrix', 'assumptions', 'curves_live'],
  title: 'How the top 3 score, by hole type',
  description: 'Hole-by-hole scores of the top 3 finishers in every tournament on file, grouped by par and length, next to the simulator playing Nailah on the same holes (190-yd drive is replaced by the chosen drive). Gap per round = strokes per hole she gives away times how many holes of that type a typical tournament course has.',
  fn: (fsRows, courses, wedges, assumptions, curves) => {
    if (!fsRows.length || !courses.length || !assumptions.length || !curves.length) return null;
    const drive = Number(dash.params().drive);
    const yds = {}; courses.forEach((r) => { yds[r.course_id + '|' + r.hole] = Number(r.yards); });
    const B = [
      ['p3a', 3, 0, 120, 'Par 3 · up to 120 yds'], ['p3b', 3, 121, 145, 'Par 3 · 121–145 yds'], ['p3c', 3, 146, 170, 'Par 3 · 146–170 yds'], ['p3d', 3, 171, 999, 'Par 3 · 171+ yds'],
      ['p4a', 4, 0, 300, 'Par 4 · up to 300 yds'], ['p4b', 4, 301, 340, 'Par 4 · 301–340 yds'], ['p4c', 4, 341, 380, 'Par 4 · 341–380 yds'], ['p4d', 4, 381, 999, 'Par 4 · 381+ yds'],
      ['p5a', 5, 0, 440, 'Par 5 · up to 440 yds'], ['p5b', 5, 441, 999, 'Par 5 · 441+ yds'],
    ];
    const bucket = (par, y) => (B.find((b) => b[1] === par && y >= b[2] && y <= b[3]) || [])[0];
    const top = fsRows.filter((r) => r.circuit !== 'Own rounds' && Number(r.pos) >= 1 && Number(r.pos) <= 3)
      .map((r) => { const y = Number(r.hole_yds) || yds[r.course_id + '|' + r.hole]; return y ? { c: r.course_id, h: Number(r.hole), par: Number(r.par), d: Number(r.score) - Number(r.par), k: bucket(Number(r.par), y), ev: r.event_id, pl: r.player } : null; })
      .filter((r) => r && r.k);
    const hs = {};
    [...new Set(top.map((r) => r.c))].forEach((c) => {
      if (!courses.some((r) => r.course_id === c)) return;
      const s = window.golfSim(courses, wedges, assumptions, curves, c, drive, { N: 1500 });
      s.holes.forEach((h, j) => { const a = s.acc[j]; hs[c + '|' + h.hole] = { avg: a.sum / s.N - h.par, parb: a.parb / s.N, dbl: a.dbl / s.N }; });
    });
    const tc = [...new Set(top.map((r) => r.c))];
    const perRound = {}; B.forEach((b) => { perRound[b[0]] = 0; });
    let nc = 0;
    tc.forEach((c) => { const hh = courses.filter((r) => r.course_id === c); if (hh.length < 18) return; nc++; hh.forEach((r) => { const k = bucket(Number(r.par), Number(r.yards)); if (k) perRound[k]++; }); });
    const rows = B.map(([k, par, , , label]) => {
      const t = top.filter((r) => r.k === k);
      if (t.length < 8) return null;
      const n = t.length, cnt = (f) => t.filter(f).length / n;
      const her = t.map((r) => hs[r.c + '|' + r.h]).filter(Boolean);
      const m = (f) => (her.length ? d3.mean(her, f) : null);
      const tAvg = d3.mean(t, (r) => r.d), hAvg = m((x) => x.avg);
      const perR = nc ? perRound[k] / nc : 0;
      const tPar = cnt((r) => r.d <= 0);
      const row = { key: k, type: label, par, n, holes: new Set(t.map((r) => r.c + '|' + r.h)).size, per_round: +perR.toFixed(1),
        top_avg: +tAvg.toFixed(2), top_birdie: Math.round(100 * cnt((r) => r.d < 0)), top_parb: Math.round(100 * tPar), top_dbl: Math.round(100 * cnt((r) => r.d >= 2)),
        her_avg: hAvg == null ? null : +hAvg.toFixed(2), her_parb: hAvg == null ? null : Math.round(100 * m((x) => x.parb)), her_dbl: hAvg == null ? null : Math.round(100 * m((x) => x.dbl)) };
      row.gap_hole = hAvg == null ? null : +(hAvg - tAvg).toFixed(2);
      row.gap_round = hAvg == null ? null : +((hAvg - tAvg) * perR).toFixed(1);
      if (par === 3) row.top_green = Math.round(100 * Math.min(1, Math.max(0, (tPar - 0.5) / (0.95 - 0.5))));
      return row;
    }).filter(Boolean);
    return { rows, players: new Set(top.map((r) => r.pl)).size, events: new Set(top.map((r) => r.ev)).size, scores: top.length, courses: nc, drive };
  },
});
