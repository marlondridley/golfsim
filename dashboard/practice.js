// PDI practice session log: the five blocks of the 90-minute session, scored against their pass marks, saved by date
(() => {
  // [key, label, max or unit, developmental pass, tournament-ready pass]
  const F = [
    ['jump_in', 'Broad jump, best (in)', 'in', null, null],
    ['bridge_s', 'Hip bridge, weakest side (sec)', 's', 60, 120],
    ['driver', 'Driver corridor (40 yds wide)', 6, 4, 5],
    ['matrix', '9-ball-flight matrix', 9, 3, 5],
    ['wedge', 'Wedge carry ladder (3/10/20 yds)', 12, 7, 9],
    ['putt3', 'Putts made from 3 ft', 4, 4, 4],
    ['putt10', 'Putts made from 10 ft', 4, 2, 3],
    ['lag30', '30-ft lags inside 3 ft', 4, 3, 4],
  ];
  const today = () => new Date().toISOString().slice(0, 10);
  const el = (id) => document.getElementById(id);
  const form = el('pdiForm');
  if (form) {
    F.forEach(([k, label, max]) => {
      const lab = document.createElement('label'); lab.textContent = label;
      const inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.id = `pdi_${k}`; inp.className = 'lognum';
      if (typeof max === 'number') { inp.max = String(max); inp.placeholder = `of ${max}`; } else inp.placeholder = max;
      lab.appendChild(inp); form.appendChild(lab);
    });
  }
  const saved = () => { const d = dash.data('practice_sessions'); return d.status === 'ok' ? d.data : []; };
  const dateEl = el('pdiDate'), fixEl = el('pdiFix'), heightEl = el('pdiHeight'), msg = el('pdiMsg');
  const load = (r) => {
    F.forEach(([k]) => { const i = el(`pdi_${k}`); if (i) i.value = r && r[k] != null ? r[k] : ''; });
    if (fixEl) fixEl.value = (r && r.fix) || '';
    if (heightEl && r && r.height_in) heightEl.value = r.height_in;
  };
  if (dateEl) {
    dateEl.value = today();
    dateEl.addEventListener('change', () => load(saved().find((x) => x.date === dateEl.value) || null));
  }
  // the lowest block, scored as a share of its developmental pass mark
  const weakest = (r) => {
    let worst = null;
    F.forEach(([k, label, , dev]) => {
      if (dev == null || r[k] == null || r[k] === '') return;
      const s = Number(r[k]) / dev;
      if (!worst || s < worst.s) worst = { s, label };
    });
    return worst;
  };
  const save = el('pdiSave');
  if (save) save.addEventListener('click', async () => {
    const date = (dateEl && dateEl.value) || today();
    const doc = { date };
    F.forEach(([k]) => { const i = el(`pdi_${k}`); if (i && i.value !== '') doc[k] = Number(i.value); });
    if (heightEl && heightEl.value) doc.height_in = Number(heightEl.value);
    if (fixEl && fixEl.value.trim()) doc.fix = fixEl.value.trim();
    else { const w = weakest(doc); if (w) doc.fix = w.label; }
    if (Object.keys(doc).length < 2) { if (msg) msg.textContent = 'Enter at least one score first.'; return; }
    try {
      const db = await claude.use('db');
      await db.doc(`data/log/practice/${date}`).set(doc);
      if (msg) msg.textContent = `Saved for ${date}.${doc.fix ? ' Next-session fix: ' + doc.fix + '.' : ''}`;
    } catch (e) { if (msg) msg.textContent = 'That wasn\'t saved. Only editors of this dashboard can save.'; }
  });

  dash.draw('pdiRows', (tb) => {
    tb.replaceChildren();
    const rows = [...saved()].sort((a, b) => (a.date < b.date ? 1 : -1));
    if (!rows.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = F.length + 2; td.className = 'muted';
      td.textContent = 'No sessions saved yet.'; tr.appendChild(td); tb.appendChild(tr); return;
    }
    rows.forEach((r) => {
      const tr = document.createElement('tr');
      const d = document.createElement('td'); d.textContent = r.date; tr.appendChild(d);
      F.forEach(([k, , max, dev, top]) => {
        const td = document.createElement('td');
        const v = r[k];
        if (v == null) { td.textContent = '—'; td.className = 'muted'; }
        else if (k === 'jump_in') {
          const pct = r.height_in ? Math.round((v / r.height_in) * 100) : null;
          td.textContent = pct ? `${v} (${pct}%)` : String(v);
          if (pct) td.className = pct >= 120 ? 'good' : pct >= 100 ? 'warn' : 'bad';
        } else {
          td.textContent = typeof max === 'number' ? `${v}/${max}` : String(v);
          td.className = v >= top ? 'good' : v >= dev ? 'warn' : 'bad';
        }
        tr.appendChild(td);
      });
      const f = document.createElement('td'); f.className = 'wrapcell'; f.textContent = r.fix || ''; tr.appendChild(f);
      tr.style.cursor = 'pointer'; tr.title = 'Load this session above';
      tr.onclick = () => { if (dateEl) dateEl.value = r.date; load(r); };
      tb.appendChild(tr);
    });
  });
})();
