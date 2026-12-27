// Offline stand-in for the Claude dashboard runtime, so the saved copy of the app runs from this folder.
// It provides the parts of `dash` the app uses: data, calc, draw, onData, params, setParams, resetParams, setLink, colors.
(function () {
  const D = window.GS_DATA || {};
  const defaults = Object.assign({}, window.GS_PARAMS || {});
  let params = Object.assign({}, defaults);
  try { const saved = JSON.parse(localStorage.getItem('gs_params') || 'null'); if (saved) params = Object.assign(params, saved); } catch (e) { /* no storage */ }
  const calcs = {}, draws = [], onDataFns = [];
  // Saved rows (the Log a round page) live in this browser's storage when the app runs offline.
  const LS = 'gs_store';
  const store = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  const fromStore = (s, pre) => Object.keys(s).filter((k) => k.startsWith(pre)).map((k) => Object.assign({ id: k.split('/').pop() }, s[k]));
  const loadStore = () => { const s = store(); D.logged_rounds = fromStore(s, 'data/log/rounds/'); D.mental_checks = fromStore(s, 'data/log/mental/'); D.practice_sessions = fromStore(s, 'data/log/practice/'); };
  loadStore();
  // Hook for cloud.js: replace a dataset's rows (the logged rounds when signed in) and redraw.
  window.gsShim = {
    setRows: (id, rows) => { D[id] = rows; cache = {}; schedule(); },
    localRounds: () => { const s = store(); return Object.keys(s).filter((k) => k.startsWith('data/log/rounds/')).map((k) => Object.assign({ id: k.split('/').pop() }, s[k])); },
    saveLocal: (path, row) => { const s = store(); s[path] = row; try { localStorage.setItem(LS, JSON.stringify(s)); } catch (e) { /* full */ } },
  };
  window.claude = window.claude || {
    use: async (name) => {
      if (name === 'db') return { doc: (path) => ({ set: async (row) => { const s = store(); s[path] = row; localStorage.setItem(LS, JSON.stringify(s)); loadStore(); cache = {}; schedule(); } }) };
      if (name === 'user') return { id: async () => 'local' };
      throw new Error('Not available offline: ' + name);
    },
  };
  let cache = {}, pending = false, started = false;

  const data = (id) => {
    if (Object.prototype.hasOwnProperty.call(D, id)) {
      const v = D[id];
      return { status: 'ok', data: v, columns: Array.isArray(v) && v.length ? Object.keys(v[0]) : [], refreshing: false, truncated: false };
    }
    const c = calcs[id];
    if (!c) return { status: 'missing', data: [], message: 'No source called ' + id };
    if (!(id in cache)) {
      cache[id] = { busy: true };
      try { cache[id] = { v: c.fn(...c.inputs.map((i) => { const d = data(i); return d.status === 'ok' ? d.data : (calcs[i] ? null : []); })) }; }
      catch (e) { console.error('calc ' + id + ' failed:', e); cache[id] = { err: e }; }
    }
    const r = cache[id];
    if (r.err) return { status: 'error', data: null, message: String(r.err) };
    if (r.busy) return { status: 'loading', data: null };
    return { status: 'ok', data: r.v, refreshing: false, truncated: false };
  };

  const render = () => {
    pending = false;
    draws.forEach(([name, fn]) => {
      document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => {
        try { fn(el); } catch (e) { console.error('draw ' + name + ' failed:', e); }
      });
    });
    onDataFns.forEach((fn) => { try { fn(); } catch (e) { console.error('onData failed:', e); } });
  };
  const schedule = () => { if (started && !pending) { pending = true; setTimeout(render, 0); } };

  window.dash = {
    data,
    calc: (id, opts) => { calcs[id] = opts; },
    loader: () => {},
    draw: (name, fn) => {
      if (fn === undefined) {
        draws.filter(([n]) => n === name).forEach(([, f]) => document.querySelectorAll('[data-draw="' + name + '"]').forEach((el) => { try { f(el); } catch (e) { console.error('draw ' + name + ' failed:', e); } }));
        return;
      }
      if (typeof fn === 'object') {
        const o = fn, made = new WeakMap();
        fn = (el) => { if (!made.has(el)) { el.replaceChildren(); made.set(el, o.mount ? o.mount(el) : undefined); } if (o.update) o.update(el, made.get(el)); };
      }
      draws.push([name, fn]);
    },
    onData: (fn) => { onDataFns.push(fn); if (started) { try { fn(); } catch (e) { console.error(e); } } },
    params: () => params,
    setParams: (p) => {
      params = Object.assign({}, params, p); cache = {};
      try { localStorage.setItem('gs_params', JSON.stringify(params)); } catch (e) { /* no storage */ }
      schedule();
    },
    resetParams: () => { params = Object.assign({}, defaults); cache = {}; try { localStorage.removeItem('gs_params'); } catch (e) { /* */ } schedule(); },
    setLink: (name) => { try { history.replaceState(null, '', '#' + name); } catch (e) { location.hash = name; } },
    refresh: () => { cache = {}; schedule(); },
    colors: ['#3b6fd8', '#e08a2e', '#2a9d74', '#b4518a', '#7a5bd6', '#c9a227'],
  };

  window.addEventListener('load', () => { started = true; render(); });
  let rt = null;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 200); });
})();
