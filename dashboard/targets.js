(() => {
  // ---------- Targets (DECADE) tab ----------
  const rowsAll = () => { const d = dash.data('green_targets'); return d.status === 'ok' ? d.data : []; };
  const J = (s) => { try { return typeof s === 'string' ? JSON.parse(s) : (s || []); } catch { return []; } };
  const courseList = () => { const m = new Map(); rowsAll().forEach((r) => { if (!m.has(r.course_id)) m.set(r.course_id, r.course); }); return m; };
  const curCourse = () => {
    const m = courseList(), p = dash.params();
    if (p.tg_course && m.has(p.tg_course)) return p.tg_course;
    if (p.c_course && m.has(p.c_course)) return p.c_course;
    return m.size ? [...m.keys()][0] : '';
  };
  const holes = () => rowsAll().filter((r) => r.course_id === curCourse()).sort((a, b) => a.hole - b.hole);
  const band = (D) => [75, 100, 125, 150, 175].reduce((b, x) => (Math.abs(x - D) < Math.abs(b - D) ? x : b), 75);

  dash.draw('tgCourseSel', (el) => {
    const m = courseList();
    el.replaceChildren(...[...m].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => new Option(n, id)));
    el.value = curCourse();
    el.onchange = () => dash.setParams({ tg_course: el.value });
  });

  dash.draw('tgLede', (el) => {
    const hs = holes();
    if (!hs.length) { el.textContent = rowsAll().length ? '—' : 'No green data loaded yet.'; return; }
    const gl = d3.mean(hs, (r) => r.green_light), sv = d3.sum(hs, (r) => r.saves);
    const attack = hs.filter((r) => r.green_light >= 70).map((r) => r.hole), careful = hs.filter((r) => r.green_light < 25).map((r) => r.hole);
    el.textContent = `${hs[0].course}: she can go at the flag on about ${Math.round(gl)}% of pin positions; the rest of the time she aims the buffer distance in from the edge. ` +
      (attack.length ? `Green-light holes (a wedge in, fire at most pins): ${attack.join(', ')}. ` : '') +
      (careful.length ? `Safe-spot holes (long approach, aim away from almost every pin): ${careful.join(', ')}. ` : '') +
      `Playing the targets instead of every flag saves about ${sv.toFixed(1)} strokes a round here.`;
  });

  dash.draw('tgChart', (tb) => {
    // her buffers by approach distance, from every mapped hole, beside the tour chart (5% of the yardage)
    const all = rowsAll();
    tb.replaceChildren();
    [75, 100, 125, 150, 175].forEach((D) => {
      const hs = all.filter((r) => band(r.approach) === D);
      const her = hs.length ? Math.round(d3.median(hs.flatMap((r) => [r.buf_short, r.buf_long, r.buf_left, r.buf_right]))) : null;
      const big = hs.length ? Math.round(d3.median(hs, (r) => Math.max(r.buf_short, r.buf_long, r.buf_left, r.buf_right))) : null;
      const tr = document.createElement('tr');
      [`${D} yds`, `${Math.round(D * 0.05)} yds`, her == null ? '—' : `${her} yds`, big == null ? '—' : `${big} yds`, hs.length ? Math.round(d3.mean(hs, (r) => r.green_light)) + '%' : '—', String(hs.length)].forEach((v) => {
        const td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  const SV = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => { const e = document.createElementNS(SV, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (parent) parent.appendChild(e); return e; };
  const pip = (pt, poly) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) ins = !ins; } return ins; };

  const greenSvg = (r) => {
    const outline = J(r.outline), drops = J(r.edge_drop), bunkers = J(r.bunkers), water = J(r.water), arrows = J(r.arrows);
    const pad = 12;
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
    const S = 6, W = (x1 - x0) * S, H = (y1 - y0) * S;
    const X = (x) => (x - x0) * S, Y = (y) => (y1 - y) * S; // approach from the bottom
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', 'aria-label': `Hole ${r.hole} green: slopes, trouble and the safe target` });
    svg.style.maxHeight = '300px';
    const clip = (p) => p.map(([x, y]) => [Math.max(x0, Math.min(x1, x)), Math.max(y0, Math.min(y1, y))]);
    const path = (p) => 'M' + p.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L') + 'Z';
    el('rect', { x: 0, y: 0, width: W, height: H, fill: 'color-mix(in srgb, #6b9a4a 18%, var(--color-panel))' }, svg);
    water.forEach((p) => el('path', { d: path(clip(p)), fill: '#5b9bd5', opacity: 0.75 }, svg));
    bunkers.forEach((p) => el('path', { d: path(clip(p)), fill: '#e6d3a3', stroke: '#c9b17a', 'stroke-width': 1 }, svg));
    el('path', { d: path(outline), fill: '#8fc46b', stroke: '#4f7d32', 'stroke-width': 1.5 }, svg);
    // go zone: pins far enough from every edge to aim straight at
    const inG = (x, y) => pip([x, y], outline);
    const dist = (x, y, u, v) => { let k = 0; while (inG(x + (k + 1) * u, y + (k + 1) * v) && k < 80) k++; return k + 1; };
    for (let y = Math.ceil(y0); y <= y1; y += 2) for (let x = Math.ceil(x0); x <= x1; x += 2) {
      if (!inG(x, y)) continue;
      if (dist(x, y, 0, -1) >= r.buf_short && dist(x, y, 0, 1) >= r.buf_long && dist(x, y, -1, 0) >= r.buf_left && dist(x, y, 1, 0) >= r.buf_right)
        el('rect', { x: X(x - 1), y: Y(y + 1), width: 2 * S, height: 2 * S, fill: '#2e7d32', opacity: 0.28 }, svg);
    }
    // edges that fall off (red) or have a bank behind them (blue)
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length], d = drops[i];
      if (d == null || (d < 1.5 && d > -1.2)) return;
      el('line', { x1: X(p[0]), y1: Y(p[1]), x2: X(q[0]), y2: Y(q[1]), stroke: d >= 1.5 ? '#c62828' : '#1565c0', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.85 }, svg);
    });
    // slope arrows point downhill; darker = steeper
    const A = new Map(arrows.map((a) => [a[0] + ',' + a[1], a]));
    const smooth = [];
    arrows.forEach(([x, y]) => {
      if (x % 6 !== 0 || y % 6 !== 0) return;
      let sx = 0, sy = 0, n = 0;
      for (let dx = -3; dx <= 3; dx += 3) for (let dy = -3; dy <= 3; dy += 3) { const a = A.get((x + dx) + ',' + (y + dy)); if (a) { sx += a[2]; sy += a[3]; n++; } }
      if (n >= 3) smooth.push([x, y, sx / n, sy / n]);
    });
    smooth.forEach(([x, y, gx, gy]) => {
      if (!inG(x, y)) return;
      const s = Math.hypot(gx, gy); if (s < 0.6) return;
      const L = Math.min(4.5, 1.8 + s * 0.6), ux = -gx / s, uy = -gy / s;
      const ax = X(x), ay = Y(y), bx = X(x + ux * L), by = Y(y + uy * L);
      const col = s >= 4 ? '#7f1d1d' : s >= 2.5 ? '#b45309' : '#3f3f3f';
      el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: col, 'stroke-width': 2 }, svg);
      const ang = Math.atan2(by - ay, bx - ax), h = 6;
      el('path', { d: `M${bx},${by}L${bx - h * Math.cos(ang - 0.5)},${by - h * Math.sin(ang - 0.5)}L${bx - h * Math.cos(ang + 0.5)},${by - h * Math.sin(ang + 0.5)}Z`, fill: col }, svg);
    });
    // safe target
    const tx = X(r.safe_x), ty = Y(r.safe_y);
    el('circle', { cx: tx, cy: ty, r: 9, fill: 'none', stroke: '#111', 'stroke-width': 2 }, svg);
    el('circle', { cx: tx, cy: ty, r: 3, fill: '#111' }, svg);
    // approach direction
    el('path', { d: `M${W / 2 - 7},${H - 4}L${W / 2 + 7},${H - 4}L${W / 2},${H - 16}Z`, fill: 'var(--color-fg-muted)' }, svg);
    return svg;
  };

  dash.draw('tgHoles', (box) => {
    box.replaceChildren();
    holes().forEach((r) => {
      const c = document.createElement('div'); c.className = 'plancard'; c.id = `tg-h${r.hole}`;
      const h3 = document.createElement('h3'); h3.textContent = `Hole ${r.hole} · par ${r.par} · ${r.yards} yds · approach about ${r.approach} yds`; c.appendChild(h3);
      const pills = document.createElement('div'); pills.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:4px 0';
      const pill = (t, cls) => { const s = document.createElement('span'); s.textContent = t; s.style.cssText = 'padding:1px 8px;border-radius:999px;border:1px solid var(--color-border-line);font-size:11px;white-space:nowrap'; if (cls) s.className = cls; pills.appendChild(s); };
      pill(`Go at the flag: ${r.green_light}% of pins`, r.green_light >= 70 ? 'good' : r.green_light < 25 ? 'warn' : '');
      pill(`Safe spot holds ${Math.round(100 * r.p_green)}%`);
      pill(`Buffers (yds): short ${r.buf_short} · long ${r.buf_long} · left ${r.buf_left} · right ${r.buf_right}`);
      c.appendChild(pills);
      c.appendChild(greenSvg(r));
      const p1 = document.createElement('p'); const b1 = document.createElement('b'); b1.textContent = 'Target: '; p1.append(b1, document.createTextNode(r.target)); c.appendChild(p1);
      const p2 = document.createElement('p'); const b2 = document.createElement('b'); b2.textContent = 'Green: '; p2.append(b2, document.createTextNode(r.read)); c.appendChild(p2);
      box.appendChild(c);
    });
  });

  // compact green for the caddie card: outline, go zone, fall-offs, the safe spot, the overall slope and the four buffers
  window.gsGreenMini = (cid, hole) => {
    const r = rowsAll().find((x) => x.course_id === cid && Number(x.hole) === Number(hole));
    if (!r) return null;
    const outline = J(r.outline), drops = J(r.edge_drop);
    if (outline.length < 3) return null;
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const gx0 = Math.min(...xs), gx1 = Math.max(...xs), gy0 = Math.min(...ys), gy1 = Math.max(...ys);
    const span = Math.max(gx1 - gx0, gy1 - gy0), S = 70 / span, M = 16;
    const W = (gx1 - gx0) * S + 2 * M, H = (gy1 - gy0) * S + 2 * M;
    const X = (x) => M + (x - gx0) * S, Y = (y) => M + (gy1 - y) * S;
    const svg = el('svg', { viewBox: `0 0 ${W.toFixed(0)} ${H.toFixed(0)}`, width: W.toFixed(0), height: H.toFixed(0), role: 'img', 'aria-label': `Hole ${r.hole} green target` });
    svg.style.display = 'block';
    const path = (p) => 'M' + p.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L') + 'Z';
    el('path', { d: path(outline), fill: '#8fc46b', stroke: '#4f7d32', 'stroke-width': 1 }, svg);
    const inG = (x, y) => pip([x, y], outline);
    const dist = (x, y, u, v) => { let k = 0; while (inG(x + (k + 1) * u, y + (k + 1) * v) && k < 80) k++; return k + 1; };
    for (let y = Math.ceil(gy0); y <= gy1; y += 2) for (let x = Math.ceil(gx0); x <= gx1; x += 2) {
      if (!inG(x, y)) continue;
      if (dist(x, y, 0, -1) >= r.buf_short && dist(x, y, 0, 1) >= r.buf_long && dist(x, y, -1, 0) >= r.buf_left && dist(x, y, 1, 0) >= r.buf_right)
        el('rect', { x: X(x - 1), y: Y(y + 1), width: 2 * S, height: 2 * S, fill: '#2e7d32', opacity: 0.35 }, svg);
    }
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length], d = drops[i];
      if (d == null || (d < 1.5 && d > -1.2)) return;
      el('line', { x1: X(p[0]), y1: Y(p[1]), x2: X(q[0]), y2: Y(q[1]), stroke: d >= 1.5 ? '#c62828' : '#1565c0', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, svg);
    });
    // overall slope: tilt_fb > 0 falls toward the front, tilt_lr > 0 is higher on the right (falls left)
    const fb = Number(r.tilt_fb) || 0, lr = Number(r.tilt_lr) || 0, s = Math.hypot(fb, lr);
    if (s >= 1.2) {
      const ux = -lr / s, uy = -fb / s, cx = X((gx0 + gx1) / 2), cy = Y((gy0 + gy1) / 2), L = 14;
      const ax = cx - ux * L / 2, ay = cy + uy * L / 2, bx = cx + ux * L / 2, by = cy - uy * L / 2, ang = Math.atan2(by - ay, bx - ax);
      el('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: '#333', 'stroke-width': 1.5 }, svg);
      el('path', { d: `M${bx},${by}L${bx - 5 * Math.cos(ang - 0.5)},${by - 5 * Math.sin(ang - 0.5)}L${bx - 5 * Math.cos(ang + 0.5)},${by - 5 * Math.sin(ang + 0.5)}Z`, fill: '#333' }, svg);
    }
    el('circle', { cx: X(r.safe_x), cy: Y(r.safe_y), r: 5, fill: 'none', stroke: '#111', 'stroke-width': 1.5 }, svg);
    el('circle', { cx: X(r.safe_x), cy: Y(r.safe_y), r: 1.6, fill: '#111' }, svg);
    const lab = (x, y, t, anchor) => { const e = el('text', { x, y, 'font-size': 9, 'text-anchor': anchor || 'middle', 'dominant-baseline': 'middle', fill: 'currentColor' }, svg); e.textContent = t; };
    lab(W / 2, H - 6, String(r.buf_short)); lab(W / 2, 7, String(r.buf_long)); lab(3, H / 2, String(r.buf_left), 'start'); lab(W - 3, H / 2, String(r.buf_right), 'end');
    const box = document.createElement('div');
    box.className = 'greenmini';
    box.title = `Hole ${r.hole}: ring = safe spot; shaded = fire at the flag; numbers = buffers in yds (short, long, left, right); arrow = downhill. Click for the full green on the Targets tab.`;
    box.style.cssText = 'display:inline-flex;flex-direction:column;align-items:center;gap:2px;cursor:pointer;color:var(--color-fg-muted)';
    box.appendChild(svg);
    const cap = document.createElement('span');
    cap.style.cssText = 'font-size:10px;white-space:nowrap';
    cap.textContent = `Flag ${r.green_light}%${s >= 1.2 ? ` · ${s.toFixed(1)}% slope` : ' · flat'}`;
    box.appendChild(cap);
    box.onclick = () => window.gsOpenGreen(cid, r.hole);
    return box;
  };

  // the greens page has no tab of its own: the caddie card opens it at a course and hole
  window.gsOpenGreen = (cid, hole) => {
    dash.setParams({ tg_course: cid });
    if (window.gsShowTab) window.gsShowTab('targets');
    setTimeout(() => {
      const t = hole ? document.getElementById(`tg-h${hole}`) : document.getElementById('targets');
      if (!t) return;
      t.scrollIntoView({ block: 'start' });
      if (hole) { t.style.outline = '2px solid var(--color-fg)'; setTimeout(() => { t.style.outline = ''; }, 2500); }
    }, 300);
  };
  dash.draw('tGreensBtn', (b) => {
    const cid = dash.params().c_course || 'lakemonticello_gold';
    b.hidden = !rowsAll().some((r) => r.course_id === cid);
    b.onclick = () => window.gsOpenGreen(cid, 0);
  });
  const back = document.getElementById('tgBack');
  if (back) back.addEventListener('click', () => { if (window.gsShowTab) window.gsShowTab('card'); });

  // one-line green note for the caddie card, from the lidar read
  window.gsGreenNote = (cid, hole) => {
    const r = rowsAll().find((x) => x.course_id === cid && Number(x.hole) === Number(hole));
    if (!r) return '';
    const fb = Number(r.tilt_fb) || 0, lr = Number(r.tilt_lr) || 0, parts = [];
    if (Math.abs(fb) >= 1.2) parts.push(`${fb > 0 ? 'back-to-front' : 'away from her'} ${Math.abs(fb).toFixed(1)}%`);
    if (Math.abs(lr) >= 1.2) parts.push(`${lr > 0 ? 'right-to-left' : 'left-to-right'} ${Math.abs(lr).toFixed(1)}%`);
    let t = `Green ${r.deep}×${r.wide} yds, ${parts.length ? 'falls ' + parts.join(' and ') : 'fairly flat'}.`;
    const read = String(r.read || '');
    const dm = read.match(/Drops off the edge: (.*?)\.(?:\s|$)/);
    if (dm) t += ` Falls away ${dm[1].replace(/[\d.]+ ft /g, '').replace(/, ([^,]*)$/, ' and $1')}.`;
    if (/False front/.test(read)) t += ' False front.';
    const bm = read.match(/Bank ([a-z ]+?) that feeds/);
    if (bm) t += ` Bank ${bm[1]} feeds back.`;
    return t;
  };

  dash.draw('tgPinRows', (tb) => {
    tb.replaceChildren();
    holes().forEach((r) => {
      const tr = document.createElement('tr');
      const where = String(r.target_short || '').replace(/^Safe spot: /, '').split(' · ')[0];
      [r.hole, r.par, `${r.approach} yds`, where, `${r.buf_short} yds`, `${r.buf_long} yds`, `${r.buf_left} yds`, `${r.buf_right} yds`, r.green_light + '%'].forEach((v, i) => {
        const td = document.createElement('td'); td.textContent = String(v); if (i === 3) td.className = 'wrapcell'; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  });

  const pr = document.getElementById('tgPrint');
  if (pr) pr.addEventListener('click', () => {
    const root = document.querySelector('.gs');
    if (root) { root.classList.remove('print-table'); root.classList.add('print-targets'); }
    const n = document.getElementById('tgPrintNote'); if (n) n.hidden = false;
    try { window.print(); } catch (e) { /* Share > Export > PDF */ }
  });
  window.addEventListener('afterprint', () => { const root = document.querySelector('.gs'); if (root) root.classList.remove('print-targets'); });
})();
