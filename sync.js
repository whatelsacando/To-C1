/* English Coach cloud sync (Firebase). Syncs progress, notes, drafts, learner profile and imported books
   to the signed-in user's own Firestore folder (users/{uid}). Never syncs the Gemini API key or audio files.
   The firebaseConfig below is a public app identifier, not a secret: access is locked by sign-in + Firestore rules. */
import {initializeApp, initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail, connectAuthEmulator, getFirestore, doc, collection, getDoc, getDocs, writeBatch,
  connectFirestoreEmulator} from './firebase.js';

const firebaseConfig = {
  apiKey: 'AIzaSyAihy_OZV36LX5dV-4xJ8-DJ2XJtjNC-J0',
  authDomain: 'to-c1-english-course.firebaseapp.com',
  projectId: 'to-c1-english-course',
  storageBucket: 'to-c1-english-course.firebasestorage.app',
  messagingSenderId: '292060283953',
  appId: '1:292060283953:web:03fb8f47baa3d506c48110'
};

const fb = initializeApp(firebaseConfig);
const auth = initializeAuth(fb, {persistence: [indexedDBLocalPersistence, browserLocalPersistence]});
const db = getFirestore(fb);
if (window.EC_EMU) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true}); connectFirestoreEmulator(db, '127.0.0.1', 8080); }

const K_META = 'ec_sync_meta';
const CHUNK = 300000; // chars per Firestore doc (stays under the 1 MiB doc limit)
const UNITS = {
  state: {key: K_STATE, read: () => localStorage.getItem(K_STATE),
    apply: s => { S = Object.assign(fresh(), JSON.parse(s)); localStorage.setItem(K_STATE, s); },
    trivial: s => { try { const d = JSON.parse(s); return !(d.hist || []).length && !(d.log || []).length && !(d.writes || []).length && !(d.vocab || []).length && !(d.mats || []).length && !d.diagResult; } catch { return true; } }},
  books: {key: K_BOOK, read: () => localStorage.getItem(K_BOOK),
    apply: s => { BOOKS = JSON.parse(s); localStorage.setItem(K_BOOK, s); },
    trivial: s => { try { return !JSON.parse(s).length; } catch { return true; } }},
  prefs: {key: K_SET, read: () => JSON.stringify({profile: SET.profile, model: SET.model}),
    apply: s => { const p = JSON.parse(s); if (p.profile) SET.profile = p.profile; if (p.model) SET.model = p.model; saveSet(); },
    trivial: s => { try { return JSON.parse(s).profile === DEFAULT_PROFILE; } catch { return true; } }},
  drafts: {key: K_DRAFT, read: () => localStorage.getItem(K_DRAFT),
    apply: s => { DRF = Object.assign({wText: '', wKind: 'casual', addTitle: '', addText: ''}, JSON.parse(s)); localStorage.setItem(K_DRAFT, s); },
    trivial: () => true}
};

const hash = str => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36); };
const getMeta = () => { try { return Object.assign({u: {}, ch: {}}, JSON.parse(localStorage.getItem(K_META) || '{}')); } catch { return {u: {}, ch: {}}; } };
const putMeta = m => localStorage.setItem(K_META, JSON.stringify(m));

// Note local edits: remember when each synced key last changed, then push a few seconds later.
let applying = false, pushT = null;
const origSet = Storage.prototype.setItem;
Storage.prototype.setItem = function (k, v) {
  origSet.call(this, k, v);
  if (applying || this !== localStorage) return;
  const name = Object.keys(UNITS).find(n => UNITS[n].key === k);
  if (!name) return;
  const m = getMeta(); m.ch[name] = Date.now(); origSet.call(localStorage, K_META, JSON.stringify(m));
  if (auth.currentUser) { clearTimeout(pushT); pushT = setTimeout(() => sync(), 4000); }
};

let user = null, busy = false, again = false, lastOk = null, lastErr = '';
const base = () => ['users', user.uid];

async function upload(name, str, t) {
  const n = Math.max(1, Math.ceil(str.length / CHUNK));
  const b = writeBatch(db);
  for (let i = 0; i < n; i++) b.set(doc(db, ...base(), 'parts', name + '_' + i), {s: str.slice(i * CHUNK, (i + 1) * CHUNK)});
  const h = hash(str);
  b.set(doc(db, ...base(), 'meta', name), {t, h, n});
  await b.commit();
  return {t, h};
}
async function download(name, r) {
  const ps = await Promise.all(Array.from({length: r.n}, (_, i) => getDoc(doc(db, ...base(), 'parts', name + '_' + i))));
  const str = ps.map(p => (p.data() || {}).s || '').join('');
  if (hash(str) !== r.h) throw new Error('Cloud data for ' + name + ' is incomplete. Try again.');
  return str;
}

async function sync(manual) {
  if (!user) return;
  if (busy) { again = true; return; }
  busy = true; again = false; lastErr = ''; drawUI();
  let pulled = false, pushed = false;
  try {
    const snap = await getDocs(collection(db, ...base(), 'meta'));
    const R = {}; snap.forEach(d => { R[d.id] = d.data(); });
    const m = getMeta();
    const plan = {};
    let askNames = [];
    for (const name of Object.keys(UNITS)) {
      const local = UNITS[name].read(); const hl = local == null ? null : hash(local);
      const last = m.u[name]; const r = R[name];
      if (r && r.h === hl) { m.u[name] = {t: r.t, h: r.h}; continue; }
      const localChanged = hl != null && (!last || hl !== last.h);
      const remoteChanged = !!r && (!last || r.t > last.t);
      if (remoteChanged && localChanged) {
        if (local == null || UNITS[name].trivial(local)) plan[name] = 'pull';
        else if (!last) { plan[name] = 'ask'; askNames.push(name); }
        else plan[name] = (m.ch[name] || 0) > r.t ? 'push' : 'pull';
      } else if (remoteChanged) plan[name] = 'pull';
      else if (localChanged) plan[name] = 'push';
    }
    if (askNames.length) {
      const useCloud = confirm('This device and your cloud account both have data (' + askNames.join(', ') + ').\n\nOK = use the CLOUD data (replaces this device).\nCancel = keep THIS DEVICE\'s data (replaces the cloud).');
      askNames.forEach(n => { plan[n] = useCloud ? 'pull' : 'push'; });
    }
    for (const [name, act] of Object.entries(plan)) {
      if (act === 'pull') {
        const str = await download(name, R[name]);
        applying = true; try { UNITS[name].apply(str); } finally { applying = false; }
        m.u[name] = {t: R[name].t, h: R[name].h}; pulled = true;
      } else {
        const str = UNITS[name].read();
        m.u[name] = await upload(name, str, Date.now()); pushed = true;
      }
      putMeta(m);
    }
    putMeta(m);
    lastOk = new Date();
    if (pulled) { render(); toast('☁️ Updated from the cloud.'); }
    else if (manual) toast(pushed ? '☁️ Saved to the cloud.' : '☁️ Everything is up to date.');
  } catch (e) {
    lastErr = (e && e.code === 'permission-denied') ? 'Permission denied: check the Firestore rules.' : (navigator.onLine ? (e.message || String(e)) : 'Offline. Will sync when you are back online.');
    if (manual) toast('Sync failed: ' + lastErr);
  } finally {
    busy = false; drawUI();
    if (again) setTimeout(() => sync(), 500);
  }
}

/* ---------- Settings UI (fills #sync-box on the Settings page) ---------- */
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function drawUI() {
  const box = document.getElementById('sync-box'); if (!box) return;
  if (!user) {
    if (box.dataset.mode === 'out') return; // keep what the user is typing
    box.dataset.mode = 'out';
    box.innerHTML = `<p class="note">Sign in to keep your progress, notes, profile and imported books the same on your phone and laptop. Your API key and audio files stay on each device.</p>
      <input id="sync-email" type="email" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="Email">
      <input id="sync-pass" type="password" autocomplete="current-password" placeholder="Password" style="margin-top:8px">
      <div class="row"><button class="btn" id="sync-in">Sign in</button><button class="btn ghost" id="sync-reset">Forgot password</button></div>`;
    return;
  }
  box.dataset.mode = 'in';
  const when = lastOk ? lastOk.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}) : 'not yet';
  box.innerHTML = `<p class="note">Signed in as <b>${escH(user.email)}</b>. ${busy ? 'Syncing…' : 'Last sync: ' + when + '.'}${lastErr ? `<br><span style="color:#b3261e">${escH(lastErr)}</span>` : ''}</p>
    <div class="row"><button class="btn ghost" id="sync-now" ${busy ? 'disabled' : ''}>Sync now</button><button class="btn ghost" id="sync-out">Sign out</button></div>`;
}
window.syncUI = drawUI;

document.addEventListener('click', async e => {
  const id = e.target && e.target.id;
  if (id === 'sync-in') {
    const em = (document.getElementById('sync-email').value || '').trim(), pw = document.getElementById('sync-pass').value || '';
    if (!em || !pw) return toast('Enter your email and password.');
    e.target.disabled = true;
    try { await signInWithEmailAndPassword(auth, em, pw); }
    catch (err) { e.target.disabled = false; toast(/invalid|wrong|not-found|credential/.test(err.code || '') ? 'Wrong email or password.' : 'Sign-in failed: ' + (err.code || err.message)); }
  }
  if (id === 'sync-reset') {
    const em = (document.getElementById('sync-email').value || '').trim();
    if (!em) return toast('Type your email first.');
    try { await sendPasswordResetEmail(auth, em); toast('Reset link sent. Check your email.'); } catch (err) { toast('Could not send: ' + (err.code || err.message)); }
  }
  if (id === 'sync-now') sync(true);
  if (id === 'sync-out') { if (!confirm('Sign out? Data already on this device stays here.')) return; await signOut(auth); }
});

onAuthStateChanged(auth, u => {
  const was = user; user = u || null;
  const box = document.getElementById('sync-box'); if (box) delete box.dataset.mode;
  if (!user) { lastOk = null; drawUI(); return; }
  drawUI();
  if (!was || was.uid !== user.uid) { const m = getMeta(); if (m.uid !== user.uid) { putMeta({uid: user.uid, u: {}, ch: m.ch || {}}); } sync(); }
});
document.addEventListener('visibilitychange', () => {
  if (!user) return;
  if (document.visibilityState === 'visible') sync();
  else if (pushT) { clearTimeout(pushT); pushT = null; sync(); }
});
window.addEventListener('online', () => { if (user) sync(); });
