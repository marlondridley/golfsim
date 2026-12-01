// Cloud sync for the Log a round page: signs in with Firebase and keeps rounds in Firestore (collection "rounds").
// Without a config in firebase-config.js, or while signed out, rounds stay in this browser only.
const $ = (id) => document.getElementById(id);
const status = (t) => { const e = $('cloudStatus'); if (e) e.textContent = t; };
const showForm = (on) => { const f = $('cloudForm'), o = $('cloudOut'); if (f) f.hidden = !on; if (o) o.hidden = on; };
const cfg = window.GS_FIREBASE;
if (!cfg) {
  status('Cloud sync is not set up yet: rounds are saved in this browser only.');
  showForm(false); const o = $('cloudOut'); if (o) o.hidden = true;
} else {
  const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
  const [{ initializeApp }, A, F] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const clean = (o) => JSON.parse(JSON.stringify(o));
  const orig = window.claude;
  let pending = 0;
  const syncNote = () => { const u = auth.currentUser; if (u) status(`Signed in as ${u.email}. ${pending ? 'Saving… (will sync when online)' : 'Rounds sync across devices.'}`); };
  const push = (row) => {
    pending++; syncNote();
    F.setDoc(F.doc(db, 'rounds', row.id), clean(row))
      .catch((e) => status(`Couldn't save to the cloud (${e.code || e.message}). It's kept in this browser.`))
      .finally(() => { pending--; syncNote(); });
  };
  // Saves go to this browser first, then to Firestore (queued offline, sent when there is signal).
  window.claude = {
    use: async (name) => {
      if (name !== 'db' || !auth.currentUser) return orig.use(name);
      return { doc: (path) => ({ set: async (row) => { window.gsShim.saveLocal(path, row); push({ ...row, id: row.id || path.split('/').pop() }); } }) };
    },
  };
  let unsub = null;
  A.onAuthStateChanged(auth, (user) => {
    if (unsub) { unsub(); unsub = null; }
    showForm(!user);
    if (!user) { status('Sign in to sync rounds across devices. Until then they are saved in this browser only.'); window.gsShim.setRows('logged_rounds', window.gsShim.localRounds()); return; }
    syncNote();
    let first = true;
    unsub = F.onSnapshot(F.collection(db, 'rounds'), (snap) => {
      const cloud = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (first) { // send rounds that exist only in this browser
        first = false;
        const ids = new Set(cloud.map((r) => r.id));
        window.gsShim.localRounds().filter((r) => !ids.has(r.id)).forEach(push);
      }
      cloud.forEach((r) => window.gsShim.saveLocal(`data/log/rounds/${r.id}`, r));
      window.gsShim.setRows('logged_rounds', window.gsShim.localRounds());
    }, (e) => status(`Couldn't read rounds from the cloud (${e.code || e.message}).`));
  });
  const form = $('cloudForm');
  if (form) form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try { await A.signInWithEmailAndPassword(auth, $('cloudEmail').value.trim(), $('cloudPass').value); $('cloudPass').value = ''; }
    catch (e) { status(`Sign-in failed (${e.code || e.message}).`); }
  });
  const out = $('cloudOut');
  if (out) out.addEventListener('click', () => A.signOut(auth));
  const reset = $('cloudReset');
  if (reset) reset.addEventListener('click', async () => {
    const em = $('cloudEmail').value.trim();
    if (!em) { status('Type your email first, then press Forgot password.'); return; }
    try { await A.sendPasswordResetEmail(auth, em); status(`Password reset email sent to ${em}.`); } catch (e) { status(`Couldn't send the reset email (${e.code || e.message}).`); }
  });
}
