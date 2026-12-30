window.golfSim = function (courseRows, wedgeRows, assumptionRows, curveRows, courseId, drive, opts) {
  const o = Object.assign({ app: 0, trouble: 0, chip: 0, putt: 0, strength: 1, N: null, seed: 20260817, wedge: null }, opts || {});
  const A = {};
  assumptionRows.forEach((r) => { A[r.param] = Number(r.value); });
  const S = (k) => (A[k + '_scratch'] == null || isNaN(A[k + '_scratch']) ? A[k] : A[k + '_scratch']);
  const mix = (k, t) => A[k] + (S(k) - A[k]) * t;
  const curve = (name) => curveRows.filter((r) => r.curve === name).map((r) => [Number(r.x), Number(r.y)]).sort((a, b) => a[0] - b[0]);
  const make = curve('make'), girC = curve('gir'), makeS = curve('make_scratch'), girS = curve('gir_scratch');
  const interp = (x, pts) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
    }
    return pts[pts.length - 1][1];
  };
  const girP = (d) => {
    const dd = d / o.strength, p = interp(dd, girC);
    return girS.length && o.app > 0 ? p + (interp(dd, girS) - p) * o.app : p;
  };
  const makeP = (ft) => (makeS.length && o.putt > 0 ? (1 - o.putt) * interp(ft, make) + o.putt * interp(ft, makeS) : interp(ft, make));
  const latest = wedgeRows.reduce((m, r) => (r.session_date > m ? r.session_date : m), '');
  const stock = wedgeRows.filter((r) => r.session_date === latest).map((r) => Number(r.carry) * o.strength);
  const w100 = { att: 0, gir: 0, in12: 0 };
  let s = o.seed;
  const rnd = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = (m, sd) => m + sd * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const uni = (a, b) => a + (b - a) * rnd();
  const lagF = A.lag_frac * (1 - 0.5 * o.putt);
  const teeT = mix('tee_trouble', o.trouble), layT = mix('layup_trouble', o.trouble);
  const prox = mix('prox_ft_per_yd', o.app);
  const chipLo = mix('chip_lo_ft', o.chip), chipHi = mix('chip_hi_ft', o.chip), chipFail = mix('chip_fail', o.chip);
  const putts = (ft) => {
    let n = 0;
    for (;;) {
      n++;
      if (rnd() < makeP(ft)) return n;
      ft = ft > 15 ? Math.max(1.5, ft * lagF + A.lag_base + uni(-1, 1)) : uni(1.0, 2.5);
    }
  };
  const fw = A.fairway_wood * o.strength;
  const playHole = (par, yds) => {
    let st = 0, d = yds, pen = 0;
    if (par > 3) {
      st++;
      if (rnd() < teeT) { st++; pen++; d -= drive * 0.6; } else d -= drive * gauss(1, 0.06);
      while (d > fw + 10) {
        st++;
        let adv = Math.min(fw * gauss(1, 0.07), d - A.layup_target);
        if (rnd() < layT) { st++; pen++; adv *= 0.6; }
        d -= adv;
      }
    }
    d = Math.max(d, 5);
    const appr = d;
    st++;
    let gir = false, ft;
    const W = o.wedge && d <= o.wedge.max ? o.wedge : null;
    if (rnd() < (W && W.gir != null ? Math.max(W.gir, W.in12 || 0) : girP(d))) {
      gir = true;
      const bonus = stock.some((c) => Math.abs(c - d) <= 4) ? A.stock_bonus : 1;
      ft = Math.max(3, prox * d / o.strength * bonus * Math.exp(gauss(0, 0.45)));
      if (W && W.in12 != null) ft = rnd() < W.in12 / Math.max(W.gir, W.in12) ? uni(2, 12) : Math.max(12, ft);
    } else {
      st++;
      if (rnd() < chipFail) st++;
      ft = uni(chipLo, chipHi);
    }
    if (d <= 100) { w100.att++; if (gir) { w100.gir++; if (ft <= 12) w100.in12++; } }
    const p = putts(ft);
    return { score: st + p, gir, putts: p, appr, pen };
  };
  const holes = courseRows.filter((r) => r.course_id === courseId)
    .map((r) => ({ hole: Number(r.hole), par: Number(r.par), yards: Number(r.yards), hcp_w: Number(r.hcp_w) }))
    .sort((a, b) => a.hole - b.hole);
  const N = o.N || A.sims || 4000;
  const acc = holes.map(() => ({ sum: 0, gir: 0, putts: 0, parb: 0, dbl: 0, appr: 0, gir_parb: 0, gir_3p: 0, ud_made: 0, pen: 0, tp: 0 }));
  const totals = [], girs = [], puttT = [], dbls = [];
  const k = { birdies: 0, pars: 0, bogeys: 0, doubles: 0, birdie_strokes: 0, bogey_strokes: 0, double_strokes: 0, ud_att: 0, ud_made: 0, pens: 0, three_putts: 0 };
  for (let i = 0; i < N; i++) {
    let t = 0, g = 0, pt = 0, db = 0;
    holes.forEach((h, j) => {
      const r = playHole(h.par, h.yards), a = acc[j], diff = r.score - h.par;
      a.sum += r.score; a.gir += r.gir; a.putts += r.putts; a.appr += r.appr;
      if (r.score <= h.par) a.parb++;
      if (diff >= 2) { a.dbl++; db++; k.doubles++; k.double_strokes += diff; }
      else if (diff === 1) { k.bogeys++; k.bogey_strokes++; }
      else if (diff === 0) k.pars++;
      else { k.birdies++; k.birdie_strokes += -diff; }
      if (!r.gir) { k.ud_att++; if (diff <= 0) k.ud_made++; }
      if (r.putts >= 3) k.three_putts++;
      if (r.gir) { if (diff <= 0) a.gir_parb++; if (r.putts >= 3) a.gir_3p++; }
      else { if (diff <= 0) a.ud_made++; if (r.pen) a.pen++; }
      if (r.putts >= 3) a.tp++;
      k.pens += r.pen;
      t += r.score; g += r.gir; pt += r.putts;
    });
    totals.push(t); girs.push(g); puttT.push(pt); dbls.push(db);
  }
  const per = {}; Object.keys(k).forEach((x) => { per[x] = k[x] / N; });
  per.ud_pct = k.ud_att ? k.ud_made / k.ud_att : null;
  per.w100_per_round = w100.att / N;
  per.w100_gir = w100.att ? w100.gir / w100.att : null;
  per.w100_in12 = w100.att ? w100.in12 / w100.att : null;
  return { holes, acc, totals, girs, puttT, dbls, N, par: holes.reduce((x, h) => x + h.par, 0), per };
};
window.gsFmtVs = (v) => (v === 0 ? 'E' : (v > 0 ? '+' : '') + d3.format('.1f')(v));
