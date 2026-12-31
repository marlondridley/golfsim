(() => {
  // ---------- Log a round ----------
  const LIES = ['', 'Fairway', 'Rough', 'Fringe', 'Green', 'Bunker', 'Trees', 'Penalty area', 'Out of bounds', 'Holed'];
  const today = () => new Date().toISOString().slice(0, 10);
  const S = window.gsLog = { meta: null, holes: {}, cur: 1, shots: [], rev: 0 };
  const $ = (id) => document.getElementById(id);
  const val = (id) => { const e = $(id); return e ? e.value : ''; };
  const setVal = (id, v) => { const e = $(id); if (e && document.activeElement !== e) e.value = v == null ? '' : String(v); };
  const show = (id, on) => document.querySelectorAll('#' + id).forEach((e) => { e.hidden = !on; });
  const courseRows = () => { const d = dash.data('courses'); return d.status === 'ok' ? d.data : []; };
  const courseHoles = (cid) => courseRows().filter((r) => r.course_id === cid).map((r) => ({ hole: Number(r.hole), par: Number(r.par), yards: Number(r.yards) })).sort((a, b) => a.hole - b.hole);
  const holeList = () => { const h = courseHoles(S.meta.course_id); return h.length ? h : Array.from({ length: 18 }, (_, i) => ({ hole: i + 1, par: 4, yards: null })); };

  const newMeta = () => ({ id: null, date: today(), course_id: dash.params().c_course || '', course: '', tee: '', rating: '', slope: '', golfer: 'Nailah', mode: 'live', status: 'in progress' });
  const fillMeta = () => {
    const m = S.meta;
    setVal('logDate', m.date); setVal('logTee', m.tee); setVal('logRating', m.rating); setVal('logSlope', m.slope);
    setVal('logGolfer', m.golfer); setVal('logMode', m.mode); setVal('logOther', m.course_id ? '' : m.course);
    show('logOtherWrap', !m.course_id);
  };
  const courseDefaults = (cid) => {
    const c = courseRows().find((r) => r.course_id === cid);
    const i = dash.data('course_info'); const info = i.status === 'ok' ? i.data.find((r) => r.course_id === cid) : null;
    S.meta.course_id = cid; S.meta.course = c ? c.course : S.meta.course; S.meta.tee = c ? c.tee : S.meta.tee;
    S.meta.rating = info && info.rating ? info.rating : ''; S.meta.slope = info && info.slope ? info.slope : '';
  };

  const defaultType = (i) => {
    if (i === 0) return (Number(val('logPar')) || 4) === 3 ? 'Iron / approach' : 'Drive';
    const p = S.shots[i - 1];
    if (p.type === 'Putt' || p.lie === 'Green' || p.lie === 'Fringe') return 'Putt';
    if (p.lie === 'Bunker') return 'Bunker';
    const a = p.after === '' || p.after == null ? null : Number(p.after);
    if (a != null && (p.after_unit === 'ft' || a <= 25)) return 'Chip';
    if (a != null && a <= 60) return 'Pitch';
    if (a != null && a > 170) return 'Fairway wood';
    return 'Iron / approach';
  };
  // shots whose type was guessed (not picked) are guessed again when an earlier shot changes
  const reguess = (i) => {
    let changed = false;
    for (let j = i + 1; j < S.shots.length; j++) {
      const sj = S.shots[j];
      if (!sj.auto) continue;
      const t = defaultType(j);
      if (t !== sj.type) { sj.type = t; sj.after_unit = afterUnit(t); if (t === 'Putt' && !sj.lie) sj.lie = 'Green'; changed = true; }
    }
    return changed;
  };
  const afterUnit = (type) => (['Putt', 'Chip', 'Pitch', 'Bunker'].includes(type) ? 'ft' : 'yds');

  const loadHole = (n) => {
    S.cur = n;
    const base = holeList().find((x) => x.hole === n) || { hole: n, par: 4, yards: null };
    const h = S.holes[n] || {};
    setVal('logPar', h.par ?? base.par); setVal('logYards', h.yards ?? base.yards ?? '');
    setVal('logScore', h.score ?? ''); setVal('logPutts', h.putts ?? ''); setVal('logFirstPutt', h.first_putt ?? ''); setVal('logNote', h.note ?? '');
    if ($('logWedge')) $('logWedge').checked = h.wedge === true; if ($('logDblChip')) $('logDblChip').checked = h.dbl_chip === true;
    S.shots = (h.shots || []).map((s) => ({ ...s }));
    S.rev++;
    show('logUnsaved', false); show('logSaved', false);
    ['logHoleNo', 'logShotRows', 'logAuto', 'logHoleChips', 'logSumRows', 'logTotal'].forEach((d) => dash.draw(d));
  };
  const loadRound = (row) => {
    S.meta = row ? { ...newMeta(), ...row, holes: undefined } : newMeta();
    delete S.meta.holes;
    S.holes = {};
    if (row) (window.gsLogParse(row.holes) || []).forEach((h) => { S.holes[Number(h.hole)] = h; });
    else if (S.meta.course_id) courseDefaults(S.meta.course_id);
    fillMeta();
    const done = Object.keys(S.holes).map(Number);
    const next = holeList().find((x) => !done.includes(x.hole));
    loadHole(next ? next.hole : 1);
    dash.draw('logCourseSel'); dash.draw('logRoundSel');
  };

  const holeFromForm = () => ({
    hole: S.cur, par: Number(val('logPar')) || null, yards: val('logYards') === '' ? null : Number(val('logYards')),
    score: val('logScore') === '' ? null : Number(val('logScore')), putts: val('logPutts') === '' ? null : Number(val('logPutts')),
    first_putt: val('logFirstPutt') === '' ? null : Number(val('logFirstPutt')),
    wedge: $('logWedge') ? $('logWedge').checked : null, dbl_chip: $('logDblChip') ? $('logDblChip').checked : null,
    note: val('logNote'), shots: S.shots.map((s) => ({ ...s })),
  });
  const save = async () => {
    const m = S.meta;
    m.date = val('logDate') || today(); m.tee = val('logTee'); m.rating = val('logRating'); m.slope = val('logSlope');
    m.golfer = val('logGolfer') || 'Nailah'; m.mode = val('logMode') || 'live';
    if (!m.course_id) m.course = val('logOther') || 'Other course';
    if (!m.id) m.id = `${m.date}_${(m.course_id || 'other').replace(/[^A-Za-z0-9_-]/g, '')}_${Date.now().toString(36)}`;
    const doc = { ...m, holes: Object.values(S.holes).sort((a, b) => a.hole - b.hole), updated: new Date().toISOString() };
    let ok = true;
    try {
      const db = await claude.use('db');
      await db.doc(`data/log/rounds/${m.id}`).set(doc);
    } catch { ok = false; }
    show('logUnsaved', !ok); show('logSaved', ok);
    return ok;
  };

  // drawings
  dash.draw('logRoundSel', (sel) => {
    const d = dash.data('logged_rounds');
    const rows = d.status === 'ok' ? [...d.data].sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
    sel.replaceChildren(new Option('New round', ''), ...rows.map((r) => {
      const n = (window.gsLogParse(r.holes) || []).length;
      return new Option(`${r.date} · ${r.course || r.course_id} · ${n} hole${n === 1 ? '' : 's'}${r.status === 'finished' ? '' : ' (in progress)'}`, r.id);
    }));
    sel.value = S.meta && S.meta.id ? S.meta.id : '';
    sel.onchange = () => loadRound(rows.find((r) => r.id === sel.value) || null);
  });
  dash.draw('logCourseSel', (sel) => {
    const seen = new Map(); courseRows().forEach((r) => { if (!seen.has(r.course_id)) seen.set(r.course_id, r.course); });
    sel.replaceChildren(...[...seen].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => new Option(n, id)), new Option('Other course (type the name)', ''));
    if (!S.meta) { if (!seen.size) return; S.meta = newMeta(); if (!seen.has(S.meta.course_id)) S.meta.course_id = [...seen.keys()][0]; courseDefaults(S.meta.course_id); fillMeta(); loadHole(1); }
    sel.value = S.meta.course_id || '';
    sel.onchange = () => {
      if (sel.value) courseDefaults(sel.value); else { S.meta.course_id = ''; S.meta.course = ''; }
      fillMeta(); loadHole(S.cur);
    };
  });
  dash.draw('logHoleChips', (el) => {
    el.replaceChildren();
    if (!S.meta) return;
    holeList().forEach((x) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'logchip';
      const h = S.holes[x.hole];
      const d = h ? window.gsDeriveHole(h) : null;
      b.textContent = d && d.score != null ? `${x.hole} · ${d.score}` : String(x.hole);
      if (d && d.score != null) b.classList.add(d.score < d.par ? 'under' : d.score === d.par ? 'even' : 'over');
      if (x.hole === S.cur) b.classList.add('cur');
      b.title = `Hole ${x.hole}, par ${x.par}${x.yards ? `, ${x.yards} yds` : ''}`;
      b.onclick = () => loadHole(x.hole);
      el.appendChild(b);
    });
  });
  dash.draw('logHoleNo', (el) => { el.textContent = S.meta ? String(S.cur) : '—'; });
  dash.draw('logShotRows', {
    mount: () => ({ rev: -1 }),
    update: (tb, made) => {
      if (made.rev === S.rev) return;
      made.rev = S.rev;
      tb.replaceChildren();
      S.shots.forEach((s, i) => {
        const tr = document.createElement('tr');
        const td = () => { const c = document.createElement('td'); tr.appendChild(c); return c; };
        td().textContent = String(i + 1);
        const tsel = document.createElement('select'); tsel.className = 'dash-select'; tsel.setAttribute('aria-label', `Shot ${i + 1} type`);
        window.gsLogTypes.forEach((t) => tsel.appendChild(new Option(t)));
        tsel.value = s.type; td().appendChild(tsel);
        const tv = document.createElement('input'); tv.type = 'number'; tv.min = '0'; tv.inputMode = 'numeric'; tv.className = 'lognum';
        tv.value = s.traveled ?? ''; tv.disabled = s.type === 'Penalty'; tv.setAttribute('aria-label', `Shot ${i + 1} distance traveled`);
        const c2 = td(); c2.appendChild(tv); const u1 = document.createElement('span'); u1.className = 'logunit'; u1.textContent = window.gsLogUnit(s.type); c2.appendChild(u1);
        const av = document.createElement('input'); av.type = 'number'; av.min = '0'; av.inputMode = 'numeric'; av.className = 'lognum';
        av.value = s.after ?? ''; av.disabled = s.type === 'Penalty' || s.lie === 'Holed'; av.setAttribute('aria-label', `Shot ${i + 1} distance to the hole after`);
        const au = document.createElement('select'); au.className = 'dash-select logunitsel'; au.setAttribute('aria-label', `Shot ${i + 1} unit`);
        au.append(new Option('yds', 'yds'), new Option('ft', 'ft')); au.value = s.after_unit || afterUnit(s.type);
        const c3 = td(); c3.append(av, au);
        const ls = document.createElement('select'); ls.className = 'dash-select'; ls.setAttribute('aria-label', `Shot ${i + 1} result`);
        LIES.forEach((l) => ls.appendChild(new Option(l || '—', l))); ls.value = s.lie || ''; td().appendChild(ls);
        tsel.onchange = () => { s.type = tsel.value; s.auto = false; s.after_unit = afterUnit(s.type); if (s.type === 'Putt' && !s.lie) s.lie = 'Green'; reguess(i); S.rev++; dash.draw('logShotRows'); dash.draw('logAuto'); };
        tv.oninput = () => { s.traveled = tv.value === '' ? null : Number(tv.value); };
        av.oninput = () => { s.after = av.value === '' ? null : Number(av.value); };
        av.onchange = () => { if (reguess(i)) { S.rev++; dash.draw('logShotRows'); dash.draw('logAuto'); } };
        au.onchange = () => { s.after_unit = au.value; if (reguess(i)) { S.rev++; dash.draw('logShotRows'); dash.draw('logAuto'); } };
        ls.onchange = () => { s.lie = ls.value; if (s.lie === 'Holed') { s.after = 0; } reguess(i); S.rev++; dash.draw('logShotRows'); dash.draw('logAuto'); };
        tb.appendChild(tr);
      });
    },
  });
  dash.draw('logAuto', (el) => {
    if (!S.meta) { el.textContent = '—'; return; }
    const d = window.gsDeriveHole({ par: Number(val('logPar')), shots: S.shots, score: val('logScore'), putts: val('logPutts'), first_putt: val('logFirstPutt') });
    if (!S.shots.length) { el.textContent = 'no shots recorded: type the score (and putts if you know them)'; return; }
    const parts = [`${d.auto} shot${d.auto === 1 ? '' : 's'}`, `${S.shots.filter((s) => s.type === 'Putt').length} putts`];
    if (d.gir != null) parts.push(d.gir ? 'green in regulation' : 'missed the green in regulation');
    if (d.fir != null) parts.push(d.fir ? 'fairway hit' : 'fairway missed');
    if (d.penalties) parts.push(`${d.penalties} penalty`);
    if (d.first_putt != null) parts.push(`first putt ${Math.round(d.first_putt)} ft`);
    if (d.sg_putt != null) parts.push(`putting ${d.sg_putt > 0 ? '+' : d.sg_putt < 0 ? '−' : ''}${Math.abs(d.sg_putt).toFixed(2)} vs PGA Tour`);
    if (d.mismatch) parts.push(`the score typed (${val('logScore')}) differs from the shots recorded`);
    el.textContent = parts.join(' · ');
  });
  dash.draw('logSumRows', (tb) => {
    tb.replaceChildren();
    if (!S.meta) return;
    Object.values(S.holes).sort((a, b) => a.hole - b.hole).forEach((h) => {
      const d = window.gsDeriveHole(h);
      const tr = document.createElement('tr');
      [h.hole, d.par, h.yards ?? '—', d.score ?? '—', d.score != null && d.par ? (d.score - d.par > 0 ? '+' : '') + (d.score - d.par) : '—',
        d.putts ?? '—', d.first_putt == null ? '—' : Math.round(d.first_putt), d.sg_putt == null ? '—' : (d.sg_putt > 0 ? '+' : d.sg_putt < 0 ? '−' : '') + Math.abs(d.sg_putt).toFixed(2),
        d.gir == null ? '—' : d.gir ? 'Yes' : 'No', d.fir == null ? '—' : d.fir ? 'Yes' : 'No', d.penalties || 0, d.shots || '—', h.note || ''].forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v); if (i === 12) td.className = 'wrapcell'; tr.appendChild(td);
      });
      tr.onclick = () => loadHole(h.hole); tr.style.cursor = 'pointer';
      tb.appendChild(tr);
    });
  });
  dash.draw('logTotal', (el) => {
    if (!S.meta) { el.textContent = '—'; return; }
    const hs = Object.values(S.holes).map((h) => window.gsDeriveHole(h)).filter((d) => d.score != null);
    if (!hs.length) { el.textContent = 'No holes saved yet.'; return; }
    const sc = d3.sum(hs, (d) => d.score), par = d3.sum(hs, (d) => d.par || 0), sp = hs.filter((d) => d.sg_putt != null);
    const g = hs.filter((d) => d.gir != null), f = hs.filter((d) => d.fir != null), pen = d3.sum(hs, (d) => d.penalties || 0);
    const sgv = +d3.sum(sp, (d) => d.sg_putt).toFixed(1);
    el.textContent = `${sc} through ${hs.length} hole${hs.length === 1 ? '' : 's'} (${sc - par > 0 ? '+' : ''}${sc - par})` +
      (f.length ? ` · ${f.filter((d) => d.fir).length} of ${f.length} fairways` : '') + (g.length ? ` · ${g.filter((d) => d.gir).length} of ${g.length} greens` : '') +
      (sp.length ? ` · putting ${sgv > 0 ? '+' : sgv < 0 ? '−' : ''}${Math.abs(sgv).toFixed(1)} strokes vs PGA Tour${sp.length < hs.length ? ` (${sp.length} holes with a first putt)` : ''}` : ' · add first putt distances for strokes gained putting') +
      ` · ${pen} penalt${pen === 1 ? 'y' : 'ies'}` +
      (S.meta.status === 'finished' ? ' · finished' : ' · in progress');
  });

  // listeners on the static controls
  const on = (id, ev, fn) => document.querySelectorAll('#' + id).forEach((e) => e.addEventListener(ev, fn));
  ['logDate', 'logTee', 'logRating', 'logSlope', 'logGolfer', 'logMode', 'logOther'].forEach((id) => on(id, 'change', () => {
    if (!S.meta) return;
    const k = { logDate: 'date', logTee: 'tee', logRating: 'rating', logSlope: 'slope', logGolfer: 'golfer', logMode: 'mode', logOther: 'course' }[id];
    S.meta[k] = val(id);
  }));
  on('logPar', 'change', () => dash.draw('logAuto'));
  on('logScore', 'input', () => dash.draw('logAuto'));
  on('logPutts', 'input', () => dash.draw('logAuto'));
  on('logFirstPutt', 'input', () => dash.draw('logAuto'));
  on('logAddShot', 'click', () => {
    if (!S.meta) return;
    const i = S.shots.length;
    const prev = S.shots[i - 1];
    if (prev && (prev.lie === 'Holed')) return;
    const type = defaultType(i);
    S.shots.push({ type, auto: true, traveled: null, after: null, after_unit: afterUnit(type), lie: type === 'Putt' ? 'Green' : '' });
    S.rev++; dash.draw('logShotRows'); dash.draw('logAuto');
  });
  on('logDelShot', 'click', () => { S.shots.pop(); S.rev++; dash.draw('logShotRows'); dash.draw('logAuto'); });
  const saveHole = async (next) => {
    if (!S.meta) return;
    const h = holeFromForm();
    const d = window.gsDeriveHole(h);
    show('logNeedScore', d.score == null);
    if (d.score == null) return;
    S.holes[S.cur] = h;
    const ok = await save();
    dash.draw('logHoleChips'); dash.draw('logSumRows'); dash.draw('logTotal');
    if (ok && next) {
      const list = holeList(), i = list.findIndex((x) => x.hole === S.cur);
      if (i >= 0 && i < list.length - 1) { loadHole(list[i + 1].hole); show('logSaved', true); }
    }
  };
  on('logSaveHole', 'click', () => saveHole(false));
  on('logSaveNext', 'click', () => saveHole(true));
  on('logFinish', 'click', async () => { if (!S.meta) return; S.meta.status = 'finished'; await save(); dash.draw('logTotal'); dash.draw('logRoundSel'); });
  on('logNewRound', 'click', () => loadRound(null));
})();
