'use strict';
/* English Coach: aplikasi pribadi. Semua data disimpan di HP (localStorage). API key tidak pernah ada di kode. */

const K_STATE = 'ec_state_v1', K_SET = 'ec_settings_v1';
const STEP_SEC = [180, 300, 240, 180];
const STEP_NAME = ['Grammar review', 'Error identification', 'Sentence production', 'Self-correction'];
const CAT_KEYS = Object.keys(CATS);
const DEFAULT_PROFILE = 'Indonesian learner, about B2 (upper-intermediate), aiming for C1 and IELTS 7.5+. Strong reading and spontaneous communication; main weakness is grammatical accuracy in spontaneous writing (auxiliary verbs, verb patterns, word forms, prepositions) and grammatical error identification. Interests: AI, business development, sustainability, academic research, project management, technology.';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function fresh() {
  return {start: today(), days: {}, stats: {}, hist: [], log: [], vocab: [], mats: [], writes: [], weekOrder: null, diagResult: null, quizzes: {}, session: null};
}
let S, SET;
try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(K_STATE) || '{}')); } catch { S = fresh(); }
try { SET = Object.assign({key: '', model: 'gemini-flash-latest', models: [], profile: DEFAULT_PROFILE}, JSON.parse(localStorage.getItem(K_SET) || '{}')); } catch { SET = {key: '', model: 'gemini-flash-latest', models: [], profile: DEFAULT_PROFILE}; }
function save() {
  if (S.hist.length > 3000) S.hist = S.hist.slice(-3000);
  try { localStorage.setItem(K_STATE, JSON.stringify(S)); } catch { toast('Memori HP untuk app ini penuh. Hapus beberapa bacaan lama.'); }
}
const saveSet = () => localStorage.setItem(K_SET, JSON.stringify(SET));
// Buku latihan (diimpor dari file pribadi, hanya di HP ini)
const K_BOOK = 'ec_books_v1';
let BOOKS; try { BOOKS = JSON.parse(localStorage.getItem(K_BOOK) || '[]'); } catch { BOOKS = []; }
const saveBooks = () => { try { localStorage.setItem(K_BOOK, JSON.stringify(BOOKS)); } catch { toast('Memori HP untuk app ini penuh.'); } };
const isDone = a => a.j != null || a.c != null;
// Soal tipe "we": bagian bertanda ditulis [A:teks]
const weParts = s => { const out = []; let last = 0; String(s).replace(/\[([A-D]):([^\]]+)\]/g, (m, L, t, i) => { out.push(s.slice(last, i)); out.push({L, t}); last = i + m.length; }); out.push(s.slice(last)); return out; };
const wePlain = s => weParts(s).map(x => typeof x === 'string' ? x : x.t).join('');
function weHtml(s, mark, good) {
  return weParts(s).map(x => typeof x === 'string' ? esc(x) : `<u class="ul ${x.L === good ? 'good' : x.L === mark ? 'pick' : ''}">${esc(x.t)}<sub>${x.L}</sub></u>`).join('');
}

// UI state yang tidak disimpan
const V = {tab: 'today', view: null, busy: null, error: null, tmp: {}};

/* ---------- Soal ---------- */
const itemFrom = (arr, prefix) => arr.map((r, i) => ({id: prefix + i, cat: r[0], s: r[1], fix: r[2] == null ? null : [].concat(r[2]), why: r[3]}));
const DIAG_ITEMS = itemFrom(DIAG, 'd');
const BANK_ITEMS = itemFrom(BANK, 'b');

function norm(t) {
  return String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
    .replace(/\b(analy|reali|organi|speciali|emphasi|prioriti|summari|recogni|minimi|maximi|optimi|categori|utili)s(e|ed|es|ing)\b/g, '$1z$2')
    .replace(/\bpractis(e|ed|es|ing)\b/g, 'practic$1').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').trim().replace(/[.!]+$/, '');
}

function newQuiz(kind, items, extra) {
  S.quizzes[kind] = Object.assign({kind, items, ans: items.map(it => it.t ? {c: null} : {j: null, t: it.s}), idx: 0, done: false, graded: null, recorded: false}, extra || {});
  save();
  return S.quizzes[kind];
}

function pickBank(cats, n, avoid) {
  avoid = avoid || new Set();
  const pool = BANK_ITEMS.filter(it => cats.includes(it.cat) && !avoid.has(it.id));
  const score = it => { const st = S.stats[it.id]; if (!st) return Math.random(); if (st.last === 0) return 1 + Math.random(); return 2 + st.n + Math.random(); };
  return pool.sort((a, b) => score(a) - score(b)).slice(0, n);
}

function catAccuracy(cat, lastN) {
  let h = S.hist.filter(x => x.cat === cat);
  if (lastN) h = h.slice(-lastN);
  return {ok: h.filter(x => x.ok).length, n: h.length};
}
function weakestCats() {
  return CAT_KEYS.map(c => { const a = catAccuracy(c, 30); return {c, v: a.n ? a.ok / a.n : 0.55}; }).sort((a, b) => a.v - b.v).map(x => x.c);
}

function planInfo() {
  const d = Math.max(0, dayDiff(S.start, today()));
  const w = Math.floor(d / 7);
  const order = S.weekOrder || WEEKS;
  if (w < 4) { const pair = order[w]; return {phase: 2, week: w + 1, day: d % 7 + 1, cat: pair[d % pair.length], pair}; }
  const weak = weakestCats().filter(c => c !== 'cx');
  const rot = [weak[0], weak[1], 'cx'];
  return {phase: 4, week: w + 1, day: d % 7 + 1, cat: rot[d % 3], pair: rot};
}

function streak() {
  let n = 0; const d = new Date();
  if (!S.days[today()]) d.setDate(d.getDate() - 1);
  for (;;) { const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); if (S.days[k]) { n++; d.setDate(d.getDate() - 1); } else break; }
  return n;
}

/* ---------- Gemini ---------- */
function coachSystem() {
  const top = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 12).map(l => `- ${l.pattern} (${CATS[l.cat] || l.cat}, x${l.n}): "${l.wrong}" -> "${l.right}"`).join('\n');
  return `You are an experienced English tutor who helps upper-intermediate learners reach advanced (C1) proficiency and IELTS 7.5+.
Learner profile: ${SET.profile || DEFAULT_PROFILE}
Teaching rules:
1. Be supportive but honest. Do not exaggerate ability or praise automatically.
2. Correct grammar without changing the learner's intended meaning. Always separate real grammatical errors from optional style improvements.
3. Prioritise accuracy, clarity and naturalness over complicated vocabulary. Never push fancy words just to sound intelligent.
4. Keep explanations short and clear (B2-friendly English). If an error probably comes from Indonesian (L1 transfer), say so in a few words.
5. Avoid exercises that are too easy unless they target a demonstrated weakness.
6. Prefer topics: artificial intelligence, business development, sustainability, academic research, project management, technology and innovation, public policy.
7. Never assign a CEFR level based on one exercise.
${top ? 'The learner\'s recurring mistakes (error log):\n' + top : ''}
When a JSON format is requested, reply with valid JSON only.`;
}

function friendlyError(status, msg) {
  msg = msg || '';
  if (status === 400 && /api key/i.test(msg)) return 'API key tidak valid. Cek lagi di Pengaturan (salin ulang dari Google AI Studio).';
  if (status === 403) return 'API key ini tidak diizinkan memakai Gemini API. Buat key baru di Google AI Studio.';
  if (status === 404) return 'Model "' + SET.model + '" tidak ditemukan. Buka Pengaturan, tekan "Tes koneksi", lalu pilih model lain.';
  if (status === 429) return 'Kuota gratis sedang habis. Tunggu 1 menit lalu coba lagi. Kalau kuota harian yang habis, kuota reset sekitar jam 15.00 WIB. Bisa juga coba model lain (yang "lite") di Pengaturan.';
  if (status >= 500) return 'Server Gemini sedang sibuk. Coba lagi sebentar lagi.';
  return 'Gagal (' + status + '): ' + msg.slice(0, 200);
}

async function gemini({prompt, parts = [], json = false, tools = null, sys = true}) {
  if (!SET.key) throw new Error('Fitur ini butuh API key Gemini. Isi dulu di Pengaturan (ikon gir).');
  const body = {contents: [{role: 'user', parts: [...parts, {text: prompt}]}], generationConfig: {}};
  if (sys) body.systemInstruction = {parts: [{text: coachSystem()}]};
  if (json) body.generationConfig.responseMimeType = 'application/json';
  if (tools) body.tools = tools;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 120000);
  let r, d;
  try {
    r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(SET.model) + ':generateContent', {
      method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': SET.key}, body: JSON.stringify(body), signal: ctl.signal});
    d = await r.json().catch(() => ({}));
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'AI terlalu lama menjawab. Coba lagi.' : 'Tidak bisa terhubung. Cek koneksi internet.');
  } finally { clearTimeout(timer); }
  if (!r.ok) throw new Error(friendlyError(r.status, d.error && d.error.message));
  const c = d.candidates && d.candidates[0];
  const text = ((c && c.content && c.content.parts) || []).filter(p => !p.thought && p.text).map(p => p.text).join('');
  if (!text) throw new Error(c && c.finishReason === 'SAFETY' ? 'AI menolak menjawab teks ini. Coba teks lain.' : 'AI tidak memberi jawaban. Coba lagi.');
  if (!json) return text;
  return parseJSON(text);
}
function parseJSON(t) {
  t = t.replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.search(/[\[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  throw new Error('Jawaban AI tidak terbaca. Coba lagi.');
}

const CAT_LIST = 'sva (subject-verb agreement), aux (auxiliary verbs), vf (verb tenses and forms, verb patterns), prep (prepositions), wf (word formation), art (articles and determiners), ss (sentence structure), cx (complex constructions: inversion, conditionals, subjunctive)';

async function aiCorrect(texts, task) {
  const pats = [...new Set(S.log.map(l => l.pattern))].slice(0, 40);
  const prompt = `Task: ${task}
Check each text below. Return JSON:
{"items":[{"original":"the exact original text","ok":true,"corrected":"full text with ONLY grammar errors fixed, keeping the learner's meaning and wording as much as possible","issues":[{"wrong":"exact substring copied from original","fix":"the replacement as it appears in corrected (for style issues: the suggested wording)","kind":"grammar or style","cat":"one of: sva, aux, vf, prep, wf, art, ss, cx, vocab, punct, other","pattern":"short reusable label of the mistake pattern, e.g. missing auxiliary in present perfect","why":"1-2 sentences explaining the rule"}]}],"strengths":"one honest sentence about what was done well, or empty","overall":"1-3 sentences: the single most important thing to work on"}
Rules:
- "ok" is true only when there are no grammar errors. Spelling, wrong word form, wrong collocation and wrong preposition count as grammar errors.
- Style suggestions (more natural, more concise, more formal) go in issues with kind "style" and are NOT applied in "corrected". Give at most 2 style suggestions per text, only if genuinely useful.
- Categories: ${CAT_LIST}.
${pats.length ? '- Reuse one of these existing pattern labels when the mistake matches: ' + pats.join('; ') : ''}
Texts:
${texts.map((t, i) => `${i + 1}. """${t}"""`).join('\n')}`;
  const r = await gemini({prompt, json: true});
  const items = (r.items || []).map((it, i) => ({original: texts[i] ?? it.original, ok: !!it.ok, corrected: it.corrected || texts[i], issues: (it.issues || []).filter(x => x && x.why)}));
  const fb = {items, strengths: r.strengths || '', overall: r.overall || '', at: Date.now()};
  addToLog(fb);
  return fb;
}

function addToLog(fb) {
  let added = 0;
  fb.items.forEach(it => it.issues.forEach(is => {
    if (is.kind !== 'grammar') return;
    const key = String(is.pattern || is.why).toLowerCase().trim();
    const ex = S.log.find(l => l.pattern.toLowerCase().trim() === key);
    if (ex) { ex.n++; ex.last = today(); ex.wrong = is.wrong || ex.wrong; ex.right = is.fix || ex.right; ex.ctx = it.original.slice(0, 300); }
    else S.log.push({id: uid(), pattern: is.pattern || 'Other', cat: CATS[is.cat] ? is.cat : (is.cat || 'other'), wrong: is.wrong || '', right: is.fix || '', why: is.why, n: 1, first: today(), last: today(), ctx: it.original.slice(0, 300)});
    added++;
  }));
  fb.logged = added;
  save();
}

async function aiItems(n, cats, opts = {}) {
  const topics = ['artificial intelligence', 'business development', 'sustainability', 'academic research', 'project management', 'technology and innovation', 'public policy', 'EdTech startups'];
  const pats = opts.patterns || [];
  const prompt = `Create ${n} grammar error-identification sentences at B2-C1 level focusing on: ${cats.map(c => CATS[c] || c).join(', ')}.
${opts.text ? `Base the sentences on this text: reuse its topic, vocabulary and some of its real sentences, modifying some so they contain one error.\nTEXT:\n"""${opts.text.slice(0, 6000)}"""` : `Topic: ${topics[Math.floor(Math.random() * topics.length)]} (vary the context between sentences).`}
${pats.length ? 'Target these recurring mistakes of the learner: ' + pats.join('; ') : ''}
About 40% of the sentences must be completely correct (use sophisticated but correct structures as distractors). The others contain exactly ONE error each. Errors must be plausible mistakes an Indonesian B2 learner makes, not obvious typos. Order from medium to hard.
Return JSON: {"items":[{"sentence":"...","correct":true,"corrected":"full corrected sentence, or empty string if correct","cat":"one of: sva, aux, vf, prep, wf, art, ss, cx","why":"short explanation of the rule (for correct sentences, why it is correct)"}]}`;
  const r = await gemini({prompt, json: true});
  const items = (r.items || []).filter(x => x && x.sentence).map((x, i) => ({id: 'ai' + Date.now().toString(36) + i, cat: CATS[x.cat] ? x.cat : cats[0], s: x.sentence, fix: x.correct || !x.corrected ? null : [x.corrected], why: x.why || ''}));
  if (!items.length) throw new Error('AI tidak membuat soal. Coba lagi.');
  return items;
}

async function aiGrade(rows) {
  const prompt = `The learner corrected sentences that each contained one grammar error. Decide whether each correction is acceptable.
Accept if the error is fixed and the new sentence is grammatical, even if it differs from the key. Reject if the original error remains or a new error was introduced.
Return JSON: {"results":[{"ok":true,"comment":"one short sentence for the learner"}]}
${rows.map((r, i) => `${i + 1}. Original: "${r.s}"\n   Key: "${r.key}"\n   Learner: "${r.ans}"`).join('\n')}`;
  const r = await gemini({prompt, json: true});
  return r.results || [];
}

/* ---------- Penilaian kuis ---------- */
function gradeLocal(q) {
  q.graded = q.items.map((it, i) => {
    const a = q.ans[i];
    if (it.t) { const ok = a.c === it.a; return {spot: ok, fix: null, ok}; }
    if (!it.fix) return {spot: a.j === 'ok', fix: null, ok: a.j === 'ok'};
    if (a.j !== 'bad') return {spot: false, fix: false, ok: false};
    const t = norm(a.t);
    if (t === norm(it.s)) return {spot: true, fix: false, ok: false, comment: 'Kamu bilang ada yang salah, tapi kalimatnya belum diubah.'};
    const hit = it.fix.some(f => norm(f) === t);
    return hit ? {spot: true, fix: true, ok: true} : {spot: true, fix: null, ok: null};
  });
}
const pending = q => q.graded ? q.graded.map((g, i) => g.ok === null ? i : -1).filter(i => i >= 0) : [];

async function finishQuiz(kind) {
  const q = S.quizzes[kind];
  q.done = true; gradeLocal(q); save(); render();
  const p = pending(q);
  if (p.length && SET.key) {
    V.busy = 'Mengecek koreksimu...'; render();
    try {
      const res = await aiGrade(p.map(i => ({s: q.items[i].s, key: q.items[i].fix[0], ans: q.ans[i].t})));
      p.forEach((i, k) => { const r = res[k]; if (r) { q.graded[i].fix = !!r.ok; q.graded[i].ok = !!r.ok; q.graded[i].comment = r.comment; } });
    } catch (e) { V.error = e.message + ' Kamu bisa menilai sendiri di bawah.'; }
    V.busy = null;
  }
  recordQuiz(q); save(); render();
}
function selfMark(kind, i, ok) {
  const q = S.quizzes[kind];
  q.graded[i].fix = ok; q.graded[i].ok = ok; q.graded[i].comment = 'Dinilai sendiri.';
  recordQuiz(q); save(); render();
}
function recordQuiz(q) {
  if (q.recorded || pending(q).length) return;
  q.recorded = true;
  const d = today();
  q.items.forEach((it, i) => {
    const g = q.graded[i];
    S.hist.push({d, cat: it.cat, ok: g.ok ? 1 : 0, k: q.kind});
    if (!/^ai/.test(it.id)) { const st = S.stats[it.id] || (S.stats[it.id] = {n: 0, ok: 0, last: null}); st.n++; st.ok += g.ok ? 1 : 0; st.last = g.ok ? 1 : 0; st.d = d; }
  });
  if (q.kind === 'diag') finishDiag(q);
  if (q.kind === 'book') { S.bookScores = S.bookScores || {}; S.bookScores[q.set] = {ok: q.graded.filter(g => g.ok).length, n: q.items.length, d}; }
}
function finishDiag(q) {
  const by = {};
  q.items.forEach((it, i) => { const b = by[it.cat] || (by[it.cat] = {ok: 0, n: 0}); b.n++; b.ok += q.graded[i].ok ? 1 : 0; });
  const total = q.graded.filter(g => g.ok).length;
  const spot = q.graded.filter(g => g.spot).length;
  const first = !S.diagResult;
  S.diagResult = {date: today(), total, spot, n: q.items.length, by, ai: null};
  const acc = c => by[c] ? by[c].ok / by[c].n : 1;
  S.weekOrder = WEEKS.slice().sort((a, b) => a.reduce((s, c) => s + acc(c), 0) / a.length - b.reduce((s, c) => s + acc(c), 0) / b.length);
  if (first && !Object.keys(S.days).length) S.start = today();
}

/* ---------- File & gambar ---------- */
function fileToB64(file) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); }); }
async function imageToJpegB64(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const max = 1800, sc = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  } finally { URL.revokeObjectURL(url); }
}
async function aiExtract(files) {
  const parts = [];
  for (const f of files) {
    if (f.type === 'application/pdf') {
      if (f.size > 15e6) throw new Error('PDF terlalu besar (maks 15 MB). Pisahkan beberapa halaman saja.');
      parts.push({inline_data: {mime_type: 'application/pdf', data: await fileToB64(f)}});
    } else parts.push({inline_data: {mime_type: 'image/jpeg', data: await imageToJpegB64(f)}});
  }
  const r = await gemini({parts, json: true, sys: false, prompt: 'Transcribe the English text from these book pages or document exactly as written. Keep paragraphs, join words split by line-break hyphens, and skip page numbers, running headers and footers. Do not summarise. Return JSON: {"title":"short title for this passage","text":"the full transcribed text"}'});
  if (!r.text) throw new Error('Tidak ada teks yang terbaca. Coba foto yang lebih terang dan lurus.');
  return r;
}
async function aiFetchUrl(url) {
  const t = await gemini({sys: false, tools: [{url_context: {}}], prompt: `Open this article: ${url}
Return the main article text exactly as written (do not summarise or rewrite). Format: first line "TITLE: <headline>", then a blank line, then the article body with paragraphs. Skip menus, ads, captions and related links. If you cannot access the page or it is behind a paywall, reply exactly: CANNOT_ACCESS`});
  if (/CANNOT_ACCESS/.test(t) && t.length < 200) throw new Error('Halaman ini tidak bisa dibuka AI (mungkin berbayar atau perlu login). Salin teks artikelnya lalu pakai pilihan "Teks".');
  const m = t.match(/^\s*TITLE:\s*(.+)\n/);
  return {title: m ? m[1].trim() : url, text: (m ? t.slice(m[0].length) : t).trim()};
}

/* ---------- Tampilan bantu ---------- */
let toastT;
function toast(m) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); } el.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 2800); }
const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
function hl(text, frags, tag) {
  let out = '', rest = String(text || '');
  const fs = (frags || []).filter(f => f && f.length > 0);
  while (rest) {
    let best = -1, bf = '';
    fs.forEach(f => { const i = rest.indexOf(f); if (i >= 0 && (best < 0 || i < best)) { best = i; bf = f; } });
    if (best < 0) { out += esc(rest); break; }
    out += esc(rest.slice(0, best)) + `<${tag}>` + esc(bf) + `</${tag.split(' ')[0]}>`;
    rest = rest.slice(best + bf.length);
  }
  return out;
}
const catName = c => CATS[c] || (c === 'read' ? 'Reading' : c === 'vocab' ? 'Vocabulary' : c === 'punct' ? 'Punctuation' : 'Other');
const busyHtml = () => V.busy ? `<div class="busy">${esc(V.busy)}</div>` : '';
const errHtml = () => V.error ? `<div class="err">${esc(V.error)}</div>` : '';
const needKey = () => SET.key ? '' : `<div class="card"><b>Fitur AI belum aktif.</b><p class="r">Isi API key Gemini di Pengaturan supaya kalimatmu bisa dikoreksi dan soal bisa dibuat dari bacaan.</p><button class="btn ghost" data-a="go-set">Buka Pengaturan</button></div>`;

const ICON = {
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  read: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h6a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h7z"/></svg>',
  write: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>',
  log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  prog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
};
const TABS = [['today', 'Hari ini'], ['read', 'Bacaan'], ['write', 'Tulis'], ['log', 'Catatan'], ['prog', 'Progres']];
const header = (title, sub) => `<div class="head"><div><h1>${esc(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div><button class="icon" data-a="go-set" aria-label="Pengaturan">${ICON.gear}</button></div>`;
const backBtn = (label) => `<button class="back" data-a="back">‹ ${esc(label || 'Kembali')}</button>`;

/* ---------- Kuis (dipakai diagnostic, latihan harian, soal dari bacaan) ---------- */
function psgHtml(ps, title, open) {
  const paras = [];
  String(ps).split('\n').forEach((l, i) => {
    const n = i + 1, t = l.trim(), mark = n % 5 === 0 ? `<sup class="lnm">${n}</sup>` : '';
    if (/^\s{2}/.test(l) || !paras.length) paras.push('');
    const k = paras.length - 1, prev = paras[k];
    paras[k] = prev + (prev && !/-$/.test(prev) ? ' ' : '') + mark + esc(t);
  });
  return `<details class="psg" ${open ? 'open' : ''} data-ps="1"><summary>${esc(title || 'Bacaan')}</summary><div class="psl">${paras.map(x => `<p>${x}</p>`).join('')}<p class="note" style="margin:6px 0 0">Angka kecil = nomor baris di buku.</p></div></details>`;
}
function quizHtml(kind, opts = {}) {
  const q = S.quizzes[kind];
  if (!q) return '';
  if (q.done) return resultsHtml(q, opts);
  const it = q.items[q.idx], a = q.ans[q.idx];
  const answered = q.ans.filter(isDone).length;
  const L = ['A', 'B', 'C', 'D'];
  const body = it.t === 'mc' ? `${it.ps ? psgHtml(it.ps, it.pt, V.tmp.psClosed !== true) : ''}<div class="note">${it.n ? 'No. ' + esc(it.n) + ' · ' : ''}${it.ps ? 'Choose the best answer.' : 'Choose the answer that completes the sentence.'}</div>
    <p class="sent">${esc(it.q).replace(/_{2,}/g, '<span class="blank">_______</span>')}</p>
    <div class="opts">${it.o.map((o, k) => `<button aria-pressed="${a.c === k}" data-a="q-c" data-k="${kind}" data-v="${k}"><b>${L[k]}</b> ${esc(o)}</button>`).join('')}</div>`
    : it.t === 'we' ? `<div class="note">${it.n ? 'No. ' + esc(it.n) + ' · ' : ''}Which underlined part must be changed?</div>
    <p class="sent">${weHtml(it.s, L[a.c])}</p>
    <div class="opts four">${L.map((l, k) => `<button aria-pressed="${a.c === k}" data-a="q-c" data-k="${kind}" data-v="${k}"><b>${l}</b></button>`).join('')}</div>` : null;
  return `
  <div class="qnav"><span>Soal ${q.idx + 1} dari ${q.items.length}</span><span>${answered} dijawab</span></div>
  <div class="dots">${q.items.map((_, i) => `<i class="${isDone(q.ans[i]) ? 'a' : ''} ${i === q.idx ? 'c' : ''}"></i>`).join('')}</div>
  ${body ? `<div class="card">${body}</div>` : `<div class="card">
    <div class="note">Is this sentence correct?</div>
    <p class="sent">${esc(it.s)}</p>
    <div class="judge">
      <button class="y" aria-pressed="${a.j === 'ok'}" data-a="q-j" data-k="${kind}" data-v="ok">✓ Correct</button>
      <button class="n" aria-pressed="${a.j === 'bad'}" data-a="q-j" data-k="${kind}" data-v="bad">✗ Has an error</button>
    </div>
    ${a.j === 'bad' ? `<label class="f">Perbaiki kalimatnya (ubah bagian yang salah saja):</label><textarea data-in="q-t" data-k="${kind}" rows="3" autocapitalize="sentences" spellcheck="false" style="min-height:90px">${esc(a.t)}</textarea>` : ''}
  </div>`}
  <div class="row">
    <button class="btn ghost" data-a="q-prev" data-k="${kind}" ${q.idx === 0 ? 'disabled' : ''}>‹ Sebelumnya</button>
    ${q.idx < q.items.length - 1 ? `<button class="btn" data-a="q-next" data-k="${kind}">Berikutnya ›</button>` : `<button class="btn" data-a="q-finish" data-k="${kind}" ${answered < q.items.length ? 'disabled' : ''}>Selesai, lihat hasil</button>`}
  </div>
  ${q.idx === q.items.length - 1 && answered < q.items.length ? `<p class="note" style="margin-top:8px">Masih ada ${q.items.length - answered} soal yang belum dijawab.</p>` : ''}
  <p class="note" style="margin-top:14px">Jawaban baru ditunjukkan setelah semua soal selesai.</p>`;
}

function resultsHtml(q, opts) {
  const p = pending(q);
  const ok = q.graded.filter(g => g.ok).length;
  const spot = q.graded.filter(g => g.spot).length;
  const rows = q.items.map((it, i) => {
    const g = q.graded[i], a = q.ans[i];
    const cls = g.ok === null ? '' : g.ok ? 'ok' : 'bad';
    const L = ['A', 'B', 'C', 'D'];
    const chips = `<div><span class="chip">${esc(catName(it.cat))}${it.rt ? ' · ' + esc(it.rt) : ''}</span>${g.ok ? '<span class="chip ok">tepat</span>' : '<span class="chip bad">belum tepat</span>'}${it.n ? `<span class="note">No. ${esc(it.n)}</span>` : ''}</div>`;
    if (it.t === 'mc') return `${it.ps && (i === 0 || q.items[i - 1].ps !== it.ps) ? psgHtml(it.ps, it.pt, false) : ''}<div class="res ${cls}">${chips}
      <div class="s" style="margin-top:6px">${esc(it.q)}</div>
      <div class="w">Jawabanmu: ${a.c == null ? '-' : L[a.c] + ' ' + esc(it.o[a.c])}</div>
      <div class="k">Kunci: <b class="fx">${L[it.a]} ${esc(it.o[it.a])}</b></div>
      ${it.why ? `<div class="w">${esc(it.why)}</div>` : ''}</div>`;
    if (it.t === 'we') return `<div class="res ${cls}">${chips}
      <div class="s" style="margin-top:6px">${weHtml(it.s, L[a.c], L[it.a])}</div>
      <div class="w">Jawabanmu: ${a.c == null ? '-' : L[a.c]} · Kunci: <b class="fx">${L[it.a]}</b></div>
      ${it.fix ? `<div class="k">Benarnya: <b class="fx">${esc(it.fix)}</b></div>` : ''}
      ${it.why ? `<div class="w">${esc(it.why)}</div>` : ''}</div>`;
    let you = it.fix ? (a.j === 'bad' ? `Koreksimu: ${esc(a.t)}` : 'Kamu jawab: benar (padahal ada error)') : (a.j === 'ok' ? 'Kamu jawab: benar' : 'Kamu jawab: ada error (padahal kalimatnya benar)');
    return `<div class="res ${cls}">
      <div><span class="chip">${esc(catName(it.cat))}</span>${g.ok === null ? '<span class="chip">perlu dicek</span>' : g.ok ? '<span class="chip ok">tepat</span>' : '<span class="chip bad">belum tepat</span>'}</div>
      <div class="s" style="margin-top:6px">${esc(it.s)}</div>
      <div class="w">${you}</div>
      <div class="k">${it.fix ? `Kunci: <b class="fx">${esc(it.fix[0])}</b>` : '<b class="fx">Kalimat ini sudah benar.</b>'}</div>
      <div class="w">${esc(it.why)}</div>
      ${g.comment ? `<div class="w">💬 ${esc(g.comment)}</div>` : ''}
      ${g.ok === null && !V.busy ? `<div class="row"><button class="btn line" data-a="q-self" data-k="${q.kind}" data-i="${i}" data-v="1">Koreksiku benar</button><button class="btn line" data-a="q-self" data-k="${q.kind}" data-i="${i}" data-v="0">Koreksiku salah</button></div>` : ''}
    </div>`;
  }).join('');
  return `
  <div class="card">
    <h3>Hasil: ${ok} dari ${q.items.length} tepat</h3>
    ${q.items.every(it => it.t) ? '' : `<p class="r" style="margin-top:4px">Menilai benar/salah dengan tepat: ${spot}/${q.items.length}. ${p.length ? p.length + ' koreksi masih perlu dicek.' : ''}</p>`}
    ${opts.after || ''}
  </div>
  ${busyHtml()}${errHtml()}
  ${p.length && !SET.key && !V.busy ? '<p class="note">Koreksimu beda dengan kunci. Bandingkan sendiri lalu nilai dengan tombol di bawahnya (dengan API key, AI yang menilai).</p>' : ''}
  ${rows}`;
}

/* ---------- Layar: Hari ini ---------- */
function viewToday() {
  const pl = planInfo();
  const ses = S.session && S.session.date === today() ? S.session : null;
  if (ses && !ses.finished && !V.hideSes) return viewSession(ses);
  const paused = ses && !ses.finished;
  const done = !!S.days[today()];
  const diagQ = S.quizzes.diag;
  return `${header('Hari ini', new Date().toLocaleDateString('id-ID', {weekday: 'long', day: 'numeric', month: 'long'}))}
  ${!S.diagResult ? `<div class="card"><h3>Mulai dari diagnostic</h3><p class="r" style="margin-top:4px">20 soal B2–C1: tentukan tiap kalimat benar atau salah, lalu perbaiki yang salah. Hasilnya dipakai untuk mengurutkan rencana 4 minggumu.</p><button class="btn wide" data-a="diag-start">${diagQ && !diagQ.done ? 'Lanjutkan diagnostic' : 'Mulai diagnostic'}</button></div>` : ''}
  <div class="hero">
    <small>${pl.phase === 2 ? `Minggu ${pl.week} dari 4 · Fase 2: akurasi dasar` : `Fase 4: lanjutan · minggu ke-${pl.week}`}</small>
    <div class="big">Fokus hari ini: ${esc(CATS[pl.cat])}</div>
    ${paused ? `<button class="btn" data-a="ses-resume">Lanjutkan latihan (langkah ${ses.step + 1} dari 4)</button>` : `<button class="btn" data-a="ses-start">${done ? 'Latihan lagi (15 menit)' : 'Mulai latihan 15 menit'}</button>`}
    <div class="meta"><span>🔥 ${streak()} hari berturut-turut</span><span>${done ? '✓ Hari ini selesai' : 'Belum latihan hari ini'}</span></div>
  </div>
  <h2>Latihan tambahan</h2>
  <div class="card tap" data-a="extra-bank"><h3>5 soal dari kategori terlemahmu</h3><p class="r">${esc(weakestCats().slice(0, 2).map(c => CATS[c]).join(' dan '))} · offline</p></div>
  <div class="card tap" data-a="extra-ai"><h3>5 soal baru dari AI</h3><p class="r">Dibuat dari pola kesalahan di error log-mu${SET.key ? '' : ' · butuh API key'}</p></div>
  <div class="card tap" data-a="tab" data-v="read"><h3>Belajar dari bacaan</h3><p class="r">Tempel artikel berita atau foto halaman buku</p></div>
  ${busyHtml()}${errHtml()}`;
}

function viewSession(s) {
  const step = s.step;
  const left = STEP_SEC[step] - Math.floor((Date.now() - s.stepAt) / 1000);
  const timer = `<span class="timer ${left < 0 ? 'up' : ''}" id="timer">${fmtT(left)}</span>`;
  let body = '';
  if (step === 0) {
    const c = CONCEPTS[s.cat][s.ci % CONCEPTS[s.cat].length];
    body = `<div class="card"><span class="chip">${esc(CATS[s.cat])}</span><h3 style="margin-top:8px">${esc(c.t)}</h3>
      <p style="margin-top:8px">${esc(c.rule)}</p>
      <div class="ex">${c.ex.map(e => `<div>${e[0] ? '<b class="fx">✓</b>' : '<b style="color:var(--bad)">✗</b>'} ${esc(e[1])}</div>`).join('')}</div>
      <p class="r">💡 ${esc(c.tip)}</p></div>
      ${s.lesson ? `<div class="card lesson"><span class="chip">Penjelasan AI</span><div style="margin-top:8px">${md(s.lesson)}</div></div>` : SET.key ? `<button class="btn ghost wide" data-a="ses-lesson">Jelaskan dengan contoh dari kesalahanku (AI)</button>` : ''}
      ${busyHtml()}${errHtml()}
      <div class="row"><button class="btn" data-a="ses-next">Lanjut ke error identification ›</button></div>`;
  } else if (step === 1) {
    const q = S.quizzes.daily;
    body = `${!q.done && q.idx === 0 && !q.ans.some(a => a.j) && SET.key ? `<button class="btn line wide" data-a="ses-aiq" style="margin-bottom:12px">Ganti dengan 5 soal baru dari AI</button>` : ''}
      ${!q.done ? busyHtml() + errHtml() : ''}
      ${quizHtml('daily', {after: '<button class="btn wide" data-a="ses-next" style="margin-top:10px">Lanjut ke sentence production ›</button>'})}`;
  } else if (step === 2) {
    body = `<div class="card"><p>Tulis <b>3 kalimat buatanmu sendiri</b> yang memakai:</p><p><b>${esc(TARGETS[s.cat])}</b></p><p class="r">Pakai topik yang kamu suka (AI, bisnis, riset, sustainability). Jangan cek kamus atau AI dulu.</p></div>
      ${[0, 1, 2].map(i => `<label class="f">Kalimat ${i + 1}</label><textarea data-in="ses-sent" data-i="${i}" rows="2" style="min-height:76px" spellcheck="false" autocapitalize="sentences">${esc(s.sents[i])}</textarea>`).join('')}
      <div class="row"><button class="btn" data-a="ses-next">Lanjut ke self-correction ›</button></div>`;
  } else if (step === 3) {
    const cats = ['Ada auxiliary (has/have/is/does) di tempat yang perlu?', 'Subject dan verb sudah cocok (singular/plural)?', 'Pola verb benar (to + verb atau -ing)?', 'Preposition sudah pasangan yang benar?', 'Bentuk kata tepat (noun/adjective/adverb)?', 'Article (a/an/the) sudah ada di depan noun tunggal?'];
    body = `${!s.fb ? `<div class="card"><p><b>Baca ulang kalimatmu sebelum minta feedback.</b> Perbaiki langsung di kotaknya kalau menemukan kesalahan.</p><ul class="r" style="padding-left:20px;margin:6px 0 0">${cats.map(c => `<li>${c}</li>`).join('')}</ul></div>
      ${[0, 1, 2].map(i => `<label class="f">Kalimat ${i + 1}</label><textarea data-in="ses-sent" data-i="${i}" rows="2" style="min-height:76px" spellcheck="false">${esc(s.sents[i])}</textarea>`).join('')}
      ${busyHtml()}${errHtml()}
      ${SET.key ? `<div class="row"><button class="btn" data-a="ses-fb" ${V.busy ? 'disabled' : ''}>Minta feedback</button></div>` : `<p class="note" style="margin-top:10px">Tanpa API key, feedback otomatis tidak tersedia. Pakai checklist di atas sebagai panduan.</p><div class="row"><button class="btn" data-a="ses-end">Selesai</button></div>`}`
      : `${fbHtml(s.fb)}<div class="row"><button class="btn" data-a="ses-end">Selesai untuk hari ini</button></div>`}`;
  }
  return `${backBtn('Keluar')}
  <div class="head"><div><div class="note">Langkah ${step + 1} dari 4 · ${esc(CATS[s.cat])}</div><h1 style="font-size:26px">${STEP_NAME[step]}</h1></div>${timer}</div>
  <div class="steps">${[0, 1, 2, 3].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
  ${body}`;
}
const fmtT = s => (s < 0 ? '+' : '') + Math.floor(Math.abs(s) / 60) + ':' + String(Math.abs(s) % 60).padStart(2, '0');

function fbHtml(fb) {
  return `${fb.items.map(it => {
    const g = it.issues.filter(x => x.kind === 'grammar'), st = it.issues.filter(x => x.kind !== 'grammar');
    return `<div class="card">
      <div>${it.ok ? '<span class="chip ok">Grammar sudah benar</span>' : `<span class="chip bad">${g.length} kesalahan grammar</span>`}${st.length ? `<span class="chip sty">${st.length} saran gaya (opsional)</span>` : ''}</div>
      <p style="margin-top:10px"><span class="note">Tulisanmu</span><br>${hl(it.original, g.map(x => x.wrong), 'mark')}</p>
      ${!it.ok ? `<p><span class="note">Versi benar</span><br>${hl(it.corrected, g.map(x => x.fix), 'b class="fx"')}</p>` : ''}
      ${g.map(x => `<div class="iss g"><b>${esc(x.wrong)} → ${esc(x.fix)}</b> <span class="chip">${esc(catName(x.cat))}</span><br>${esc(x.why)}</div>`).join('')}
      ${st.map(x => `<div class="iss st"><b>Saran gaya (opsional):</b> ${esc(x.wrong)} → ${esc(x.fix)}<br>${esc(x.why)}</div>`).join('')}
    </div>`;
  }).join('')}
  ${fb.strengths ? `<div class="card"><b>Yang sudah bagus</b><p style="margin:4px 0 0">${esc(fb.strengths)}</p></div>` : ''}
  ${fb.overall ? `<div class="card"><b>Paling penting untuk dilatih</b><p style="margin:4px 0 0">${esc(fb.overall)}</p></div>` : ''}
  ${fb.logged ? `<p class="note">${fb.logged} kesalahan grammar masuk ke error log.</p>` : ''}`;
}

/* ---------- Layar: Bacaan ---------- */
function viewRead() {
  if (V.view && V.view.t === 'mat') return viewMat();
  if (V.view && V.view.t === 'add') return viewAdd();
  if (V.view && V.view.t === 'book') return viewBook();
  if (V.view && V.view.t === 'bookq') return `<button class="back" data-a="book-back">‹ ${esc((BOOKS.find(b => b.id === V.view.book) || {}).short || 'Buku')}</button><h1 style="font-size:24px">${esc(V.view.title)}</h1><p class="sub">${esc(V.view.note || '')}</p>${quizHtml('book', {after: '<button class="btn line wide" data-a="book-back" style="margin-top:10px">Kembali ke daftar latihan</button>'})}`;
  return `${header('Bacaan', 'Artikel berita dan halaman buku untuk bahan latihan')}
  ${BOOKS.map(b => `<div class="card tap" data-a="book-open" data-id="${esc(b.id)}"><span class="chip">Buku latihan</span><h3 style="margin-top:8px">${esc(b.title)}</h3><p class="r">${b.sets.length} set · ${b.sets.reduce((n, x) => n + x.items.length, 0)} soal · ${b.sets.filter(x => S.bookScores && S.bookScores[x.id]).length} set sudah dikerjakan</p></div>`).join('')}
  <button class="btn wide" data-a="mat-add">+ Tambah bacaan</button>
  <div style="margin-top:16px">${S.mats.length ? S.mats.slice().reverse().map(m => `<div class="card tap" data-a="mat-open" data-id="${m.id}"><h3>${esc(m.title)}</h3><p class="r">${esc(m.src === 'link' ? (m.url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : m.src === 'file' ? 'Buku / dokumen' : 'Teks ditempel')} · ${m.text.split(/\s+/).length} kata · ${esc(m.date)}</p></div>`).join('') : '<div class="empty">Belum ada bacaan. Tambahkan artikel atau foto halaman buku.</div>'}</div>`;
}

function viewBook() {
  const b = BOOKS.find(x => x.id === V.view.id);
  if (!b) { V.view = null; return viewRead(); }
  const sc = S.bookScores || {};
  let lastSec = null;
  return `${backBtn('Bacaan')}<h1 style="font-size:26px">${esc(b.title)}</h1><p class="sub">Soal dan urutan dari buku. Kunci jawaban dibuat sendiri (buku ini tidak menyertakannya), jadi kalau ada yang janggal, cek lagi.</p>
  ${b.sets.map(x => { const h = x.sec !== lastSec ? `<h2>${esc(x.sec || '')}</h2>` : ''; lastSec = x.sec; const r = sc[x.id];
    return h + `<div class="card tap" data-a="book-set" data-id="${esc(x.id)}"><h3>${esc(x.title)}</h3><p class="r">${x.items.length} soal${x.page ? ' · hal. ' + esc(x.page) : ''}${r ? ` · terakhir ${r.ok}/${r.n} (${esc(r.d)})` : ''}</p></div>`; }).join('')}
  <div class="row" style="margin-top:20px"><button class="btn danger" data-a="book-del" data-id="${esc(b.id)}">Hapus buku ini dari HP</button></div>`;
}

function viewAdd() {
  const m = V.tmp.addMode || 'text';
  const prev = V.tmp.extract;
  return `${backBtn('Bacaan')}<h1>Tambah bacaan</h1><p class="sub">Pilih sumbernya</p>
  <div class="seg"><button aria-pressed="${m === 'text'}" data-a="add-mode" data-v="text">Teks</button><button aria-pressed="${m === 'link'}" data-a="add-mode" data-v="link">Link</button><button aria-pressed="${m === 'file'}" data-a="add-mode" data-v="file">Foto / PDF</button></div>
  ${m === 'text' ? `<p class="note">Di Safari, tekan lama teks artikel, pilih semua bagian yang mau dipakai, Salin, lalu tempel di sini.</p>
    <label class="f">Judul</label><input id="add-title" placeholder="Misal: The AI paradox (WEF)">
    <label class="f">Teks</label><textarea id="add-text" style="min-height:220px" placeholder="Tempel teks artikel di sini"></textarea>
    <div class="row"><button class="btn" data-a="add-save-text">Simpan</button></div>` : ''}
  ${m === 'link' ? `${needKey()}<p class="note">Di Safari: tombol Share › Copy, lalu tempel link di sini. AI akan mengambil isi artikelnya. Artikel berbayar atau yang perlu login tidak bisa dibuka; pakai pilihan Teks untuk itu.</p>
    <label class="f">Link artikel</label><input id="add-url" type="url" inputmode="url" placeholder="https://..." value="${esc(V.tmp.url || '')}">
    <div class="row"><button class="btn" data-a="add-fetch" ${!SET.key || V.busy ? 'disabled' : ''}>Ambil artikel</button></div>` : ''}
  ${m === 'file' ? `${needKey()}<p class="note">Foto halaman buku (bisa beberapa sekaligus) atau PDF. Foto lurus dan terang supaya terbaca rapi. Gambar tidak disimpan, hanya teksnya.</p>
    <label class="f">Pilih foto atau PDF</label><input id="add-file" type="file" accept="image/*,application/pdf" multiple>
    <div class="row"><button class="btn" data-a="add-ocr" ${!SET.key || V.busy ? 'disabled' : ''}>Baca teksnya</button></div>` : ''}
  ${busyHtml()}${errHtml()}
  ${prev ? `<div class="card" style="margin-top:14px"><b>Cek dulu hasilnya, edit kalau perlu</b>
    <label class="f">Judul</label><input id="ex-title" value="${esc(prev.title)}">
    <label class="f">Teks</label><textarea id="ex-text" style="min-height:260px">${esc(prev.text)}</textarea>
    <div class="row"><button class="btn" data-a="add-save-ex">Simpan bacaan</button></div></div>` : ''}`;
}

function viewMat() {
  const m = S.mats.find(x => x.id === V.view.id);
  if (!m) { V.view = null; return viewRead(); }
  const mode = V.tmp.matMode || 'read';
  let body = '';
  if (mode === 'read') {
    body = `<div class="reading" id="reading">${esc(m.text)}</div>
      <button class="btn float" data-a="vocab-sel">+ Simpan kata</button>`;
  } else if (mode === 'quiz') {
    body = S.quizzes.extra && S.quizzes.extra.mat === m.id && !V.busy ? quizHtml('extra', {after: '<button class="btn line wide" data-a="mat-mode" data-v="quiz" style="margin-top:10px">Buat soal baru dari bacaan ini</button>'}) : busyHtml() + errHtml();
  } else if (mode === 'vocab') {
    const list = V.tmp.vlist;
    body = `${busyHtml()}${errHtml()}${list ? list.map((v, i) => `<div class="card"><h3>${esc(v.term)}</h3><p class="r" style="margin:4px 0">${esc(v.meaning)}${v.id ? ' · <i>' + esc(v.id) + '</i>' : ''}</p><p style="font-size:15px;margin:0">“${esc(v.example)}”</p>${v.note ? `<p class="note" style="margin:6px 0 0">${esc(v.note)}</p>` : ''}<div class="row"><button class="btn line" data-a="vlist-save" data-i="${i}" ${v.saved ? 'disabled' : ''}>${v.saved ? '✓ Tersimpan' : 'Simpan ke kosakata'}</button></div></div>`).join('') : ''}`;
  } else if (mode === 'para') {
    const P = V.tmp.para;
    body = `${busyHtml()}${errHtml()}${P ? P.sents.map((s, i) => `<div class="card"><span class="note">Kalimat asli</span><p style="margin:4px 0 8px">${esc(s)}</p>
      <textarea data-in="para" data-i="${i}" rows="3" style="min-height:90px" placeholder="Tulis ulang dengan kata-katamu sendiri, makna tetap sama">${esc(P.ans[i] || '')}</textarea>
      ${P.fb[i] ? fbHtml(P.fb[i]) : `<div class="row"><button class="btn line" data-a="para-check" data-i="${i}" ${V.busy ? 'disabled' : ''}>Cek parafrase</button></div>`}</div>`).join('') : ''}`;
  } else if (mode === 'resp') {
    const R = V.tmp.resp || {};
    body = `<div class="card"><p><b>Tulis 80–150 kata:</b> ringkas argumen utama bacaan ini, lalu beri pendapatmu sendiri (setuju/tidak, kenapa).</p></div>
      <textarea data-in="resp" style="min-height:200px" spellcheck="false">${esc(R.text || '')}</textarea>
      <p class="note">${(R.text || '').trim() ? (R.text.trim().split(/\s+/).length + ' kata') : ''}</p>
      ${busyHtml()}${errHtml()}${R.fb ? fbHtml(R.fb) : `<div class="row"><button class="btn" data-a="resp-check" ${V.busy || !SET.key ? 'disabled' : ''}>Minta feedback</button></div>`}`;
  }
  return `${backBtn('Bacaan')}<h1 style="font-size:26px">${esc(m.title)}</h1>
  <p class="sub">${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">Buka sumber</a> · ` : ''}${m.text.split(/\s+/).length} kata</p>
  <div class="seg"><button aria-pressed="${mode === 'read'}" data-a="mat-mode" data-v="read">Baca</button><button aria-pressed="${mode === 'quiz'}" data-a="mat-mode" data-v="quiz">Soal</button><button aria-pressed="${mode === 'vocab'}" data-a="mat-mode" data-v="vocab">Kata</button><button aria-pressed="${mode === 'para'}" data-a="mat-mode" data-v="para">Parafrase</button><button aria-pressed="${mode === 'resp'}" data-a="mat-mode" data-v="resp">Opini</button></div>
  ${mode !== 'read' ? needKey() : ''}
  ${body}
  ${mode === 'read' ? `<div class="row" style="margin-top:24px"><button class="btn danger" data-a="mat-del">Hapus bacaan ini</button></div>` : ''}`;
}

/* ---------- Layar: Tulis ---------- */
function viewWrite() {
  const W = V.tmp.w || (V.tmp.w = {text: '', kind: 'casual', fb: null});
  const kinds = [['casual', 'Santai'], ['pro', 'Profesional'], ['acad', 'Akademik'], ['ielts', 'IELTS T2']];
  return `${header('Tulis', 'Tulis bebas, AI koreksi tanpa mengubah maksudmu')}
  ${needKey()}
  <div class="seg">${kinds.map(k => `<button aria-pressed="${W.kind === k[0]}" data-a="w-kind" data-v="${k[0]}">${k[1]}</button>`).join('')}</div>
  ${W.kind === 'ielts' ? `<div class="card">${W.topic ? `<b>Topik</b><p style="margin:4px 0 0">${md(W.topic)}</p>` : '<p class="r" style="margin:0">Minta topik IELTS Writing Task 2, atau tulis dengan topikmu sendiri.</p>'}<div class="row"><button class="btn line" data-a="w-topic" ${!SET.key || V.busy ? 'disabled' : ''}>${W.topic ? 'Topik lain' : 'Minta topik'}</button></div></div>` : ''}
  <textarea data-in="w-text" style="min-height:220px" spellcheck="false" autocapitalize="sentences" placeholder="${W.kind === 'casual' ? 'Misal: pesan ke teman, opini singkat, jurnal harian...' : W.kind === 'pro' ? 'Misal: email ke klien, update ke atasan, pesan LinkedIn...' : W.kind === 'acad' ? 'Misal: paragraf latar belakang, abstrak, argumen...' : 'Tulis esai (minimal 250 kata untuk IELTS)'}">${esc(W.text)}</textarea>
  <p class="note">${W.text.trim() ? W.text.trim().split(/\s+/).length + ' kata · ' : ''}Jangan tempel data rahasia kerja di sini.</p>
  ${busyHtml()}${errHtml()}
  <div class="row"><button class="btn" data-a="w-check" ${!SET.key || V.busy || !W.text.trim() ? 'disabled' : ''}>Koreksi tulisanku</button></div>
  ${W.fb ? `<h2>Feedback</h2>${fbHtml(W.fb)}` : ''}
  ${S.writes.length ? `<h2>Tulisan sebelumnya</h2>${S.writes.slice().reverse().slice(0, 10).map((w, i) => `<details class="card"><summary>${esc(w.d)} · ${esc(w.text.slice(0, 50))}…</summary>${fbHtml(w.fb)}</details>`).join('')}` : ''}`;
}

/* ---------- Layar: Catatan (error log & kosakata) ---------- */
function viewLog() {
  const m = V.tmp.logMode || 'err';
  let body = '';
  if (m === 'err') {
    const list = S.log.slice().sort((a, b) => b.n - a.n || (b.last > a.last ? 1 : -1));
    body = `<div class="row" style="margin:0 0 14px"><button class="btn" data-a="log-practice" ${!S.log.length ? 'disabled' : ''}>Latihan dari log</button><button class="btn ghost" data-a="log-add">+ Tambah</button></div>
    ${V.tmp.logAdd ? `<div class="card"><label class="f">Kalimat salah</label><input id="la-wrong"><label class="f">Yang benar</label><input id="la-right"><label class="f">Kategori</label><select id="la-cat">${CAT_KEYS.map(c => `<option value="${c}">${esc(CATS[c])}</option>`).join('')}</select><label class="f">Penjelasan</label><input id="la-why"><div class="row"><button class="btn" data-a="log-add-save">Simpan</button></div></div>` : ''}
    ${busyHtml()}${errHtml()}
    ${list.length ? list.map(l => `<div class="card"><div><span class="chip">${esc(catName(l.cat))}</span><span class="chip ${l.n > 1 ? 'bad' : ''}">×${l.n}</span></div>
      <h3 style="margin-top:8px">${esc(l.pattern)}</h3>
      <p style="margin:6px 0 0"><span style="color:var(--bad)">✗ ${esc(l.wrong)}</span><br><b class="fx">✓ ${esc(l.right)}</b></p>
      <p class="r" style="margin:6px 0 0">${esc(l.why)}</p>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px"><span class="note">Terakhir ${esc(l.last)}</span><button class="btn danger" data-a="log-del" data-id="${l.id}">Hapus</button></div></div>`).join('') : '<div class="empty">Error log masih kosong. Kesalahan dari latihan menulis akan otomatis masuk ke sini.</div>'}`;
  } else {
    body = `<div class="card"><label class="f" style="margin-top:0">Tambah kata/frasa</label><div style="display:flex;gap:8px"><input id="v-new" placeholder="misal: sought-after"><button class="btn" data-a="v-add">Simpan</button></div></div>
    ${busyHtml()}${errHtml()}
    ${S.vocab.length ? S.vocab.slice().reverse().map(v => `<div class="card"><h3>${esc(v.term)}</h3>
      ${v.meaning ? `<p class="r" style="margin:4px 0">${esc(v.meaning)}${v.idn ? ' · <i>' + esc(v.idn) + '</i>' : ''}</p>` : ''}
      ${v.ctx ? `<p style="font-size:15px;margin:4px 0">“${esc(v.ctx)}”</p>` : ''}
      ${v.example && v.example !== v.ctx ? `<p style="font-size:15px;margin:4px 0">“${esc(v.example)}”</p>` : ''}
      ${v.note ? `<p class="note" style="margin:4px 0">${esc(v.note)}</p>` : ''}
      ${V.tmp.vuse === v.id ? `<label class="f">Buat kalimatmu sendiri dengan "${esc(v.term)}"</label><textarea data-in="vuse" rows="2" style="min-height:76px">${esc(V.tmp.vuseText || '')}</textarea>${V.tmp.vuseFb ? fbHtml(V.tmp.vuseFb) : `<div class="row"><button class="btn" data-a="v-use-check" data-id="${v.id}" ${V.busy ? 'disabled' : ''}>Cek kalimatku</button></div>`}` : ''}
      <div class="row">${!v.meaning ? `<button class="btn line" data-a="v-fill" data-id="${v.id}" ${!SET.key || V.busy ? 'disabled' : ''}>Isi arti (AI)</button>` : ''}${SET.key && V.tmp.vuse !== v.id ? `<button class="btn line" data-a="v-use" data-id="${v.id}">Pakai dalam kalimat</button>` : ''}<button class="btn danger" data-a="v-del" data-id="${v.id}">Hapus</button></div></div>`).join('') : '<div class="empty">Belum ada kosakata. Simpan dari bacaan (tandai kata lalu tekan "+ Simpan kata") atau ketik di atas.</div>'}`;
  }
  const q = S.quizzes.extra;
  if (m === 'err' && V.tmp.logQuiz && q && q.from === 'log') body = `<button class="back" data-a="log-quiz-close">‹ Error log</button>` + quizHtml('extra');
  return `${header('Catatan', 'Error log dan kosakata pribadimu')}
  <div class="seg"><button aria-pressed="${m === 'err'}" data-a="log-mode" data-v="err">Kesalahan (${S.log.length})</button><button aria-pressed="${m === 'voc'}" data-a="log-mode" data-v="voc">Kosakata (${S.vocab.length})</button></div>
  ${body}`;
}

/* ---------- Layar: Progres ---------- */
function viewProg() {
  const days = Object.keys(S.days).length;
  const total = S.hist.length, ok = S.hist.filter(h => h.ok).length;
  const cal = [];
  for (let i = 13; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); cal.push(`<i class="${S.days[k] ? 'd' : ''}" title="${k}"></i>`); }
  const dr = S.diagResult, pl = planInfo(), order = S.weekOrder || WEEKS;
  const ranking = dr ? CAT_KEYS.filter(c => dr.by[c]).sort((a, b) => dr.by[a].ok / dr.by[a].n - dr.by[b].ok / dr.by[b].n) : [];
  const topLog = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 3);
  if (V.view && V.view.t === 'check') return `${backBtn(V.view.from === 'today' ? 'Hari ini' : 'Progres')}<h1 style="font-size:26px">${({diag: 'Diagnostic', check: 'Cek progres', extra: 'Latihan tambahan'})[V.view.k]}</h1><p class="sub">Benar atau salah? Kalau salah, perbaiki.</p>${quizHtml(V.view.k, {after: V.view.k === 'diag' ? diagAfter() : ''})}`;
  return `${header('Progres', 'Diukur dari semua soal yang sudah kamu kerjakan')}
  <div class="stat"><div><b>${streak()}</b><span>hari berturut-turut</span></div><div><b>${days}</b><span>hari latihan</span></div><div><b>${pct(ok, total)}%</b><span>akurasi (${total} soal)</span></div></div>
  <div class="card"><b>14 hari terakhir</b><div class="cal">${cal.join('')}</div></div>
  <h2>Akurasi per kategori</h2>
  <div class="card">${CAT_KEYS.map(c => { const a = catAccuracy(c, 30); return `<div class="bar"><span>${esc(CATS[c])}</span><span class="t"><i style="width:${a.n ? pct(a.ok, a.n) : 0}%"></i></span><span class="v">${a.n ? pct(a.ok, a.n) + '%' : '–'}</span></div>`; }).join('')}
  <p class="note" style="margin:8px 0 0">Dari 30 soal terakhir per kategori. Angka ini latihan informal, bukan level CEFR.</p></div>
  <h2>Diagnostic</h2>
  ${dr ? `<div class="card"><b>${dr.total}/${dr.n} tepat</b> <span class="r">· ${esc(dr.date)} · menilai benar/salah tepat ${dr.spot}/${dr.n}</span>
    <p class="r" style="margin:8px 0 4px">Prioritas (paling lemah dulu):</p><ol style="margin:0;padding-left:22px">${ranking.map(c => `<li>${esc(CATS[c])} (${dr.by[c].ok}/${dr.by[c].n})</li>`).join('')}</ol>
    ${dr.ai ? `<div class="lesson" style="margin-top:12px">${md(dr.ai)}</div>` : SET.key ? `<div class="row"><button class="btn line" data-a="diag-ai" ${V.busy ? 'disabled' : ''}>Analisis AI dari hasilku</button></div>` : ''}
    ${busyHtml()}${errHtml()}</div>` : '<div class="card"><p class="r" style="margin:0">Belum ada. Mulai diagnostic dari tab Hari ini.</p></div>'}
  <div class="row"><button class="btn ghost" data-a="diag-start">${dr ? 'Ulangi diagnostic' : 'Mulai diagnostic'}</button><button class="btn ghost" data-a="check-start">Cek progres (20 soal acak)</button></div>
  <h2>Rencana 4 minggu</h2>
  <div class="card">${order.map((p, i) => `<div style="padding:6px 0;${pl.phase === 2 && pl.week === i + 1 ? 'font-weight:700;color:var(--acc)' : ''}">Minggu ${i + 1}: ${p.map(c => esc(CATS[c])).join(' + ')}${pl.phase === 2 && pl.week === i + 1 ? ' ← sekarang' : ''}</div>`).join('')}
    <div style="padding:6px 0;${pl.phase === 4 ? 'font-weight:700;color:var(--acc)' : ''}">Setelah itu: Fase 4 lanjutan (complex constructions + kategori terlemah, bacaan, parafrase, IELTS)</div>
    <p class="note" style="margin:8px 0 0">Mulai ${esc(S.start)}. ${S.weekOrder ? 'Urutan disesuaikan dengan hasil diagnostic.' : 'Urutan default, akan disesuaikan setelah diagnostic.'}</p>
    <div class="row"><button class="btn line" data-a="plan-reset">Mulai ulang rencana dari hari ini</button></div></div>
  ${topLog.length ? `<h2>Kesalahan paling sering</h2>${topLog.map(l => `<div class="card"><span class="chip bad">×${l.n}</span> <b>${esc(l.pattern)}</b><p class="r" style="margin:4px 0 0">✗ ${esc(l.wrong)} → ✓ ${esc(l.right)}</p></div>`).join('')}` : ''}`;
}
function diagAfter() {
  const dr = S.diagResult;
  if (!dr || !S.quizzes.diag || !S.quizzes.diag.recorded) return '';
  const order = S.weekOrder || WEEKS;
  return `<p style="margin:10px 0 4px">Rencana 4 minggumu sudah diurutkan ulang (paling lemah dulu):</p><ol style="margin:0;padding-left:22px">${order.map(p => `<li>${p.map(c => esc(CATS[c])).join(' + ')}</li>`).join('')}</ol>
  ${SET.key ? `<div class="row"><button class="btn line" data-a="diag-ai" ${V.busy ? 'disabled' : ''}>${dr.ai ? 'Lihat analisis AI di Progres' : 'Analisis AI dari hasilku'}</button></div>` : ''}${dr.ai ? `<div class="lesson" style="margin-top:12px">${md(dr.ai)}</div>` : ''}`;
}

/* ---------- Layar: Pengaturan ---------- */
function viewSet() {
  const models = SET.models.length ? SET.models : [SET.model];
  return `${backBtn()}<h1>Pengaturan</h1><p class="sub">Semua tersimpan hanya di HP ini</p>
  <h2>API key Gemini</h2>
  <details class="card" ${SET.key ? '' : 'open'}><summary>Cara dapat API key (gratis)</summary>
    <ol class="howto">
      <li>Buka <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> dan login dengan akun Google-mu.</li>
      <li>Setujui syaratnya kalau diminta, lalu tekan <b>Create API key</b>.</li>
      <li>Salin key-nya (diawali "AIza..."), lalu tempel di bawah.</li>
    </ol>
    <p class="note">Langganan Gemini Pro di aplikasi Gemini terpisah dari API key ini. Key gratis punya batas harian, cukup untuk latihan rutin. Di kuota gratis, Google boleh memakai teks yang dikirim untuk melatih model, jadi jangan tempel data rahasia kerja.</p>
  </details>
  <input id="set-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tempel API key di sini" value="${esc(SET.key)}">
  <div class="row"><button class="btn" data-a="set-key-save">Simpan & tes koneksi</button>${SET.key ? '<button class="btn ghost" data-a="set-key-del">Hapus key</button>' : ''}</div>
  ${busyHtml()}${errHtml()}
  <label class="f">Model AI</label>
  <select id="set-model">${models.map(m => `<option ${m === SET.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
  <p class="note">"gemini-flash-latest" cocok untuk dipakai sehari-hari. Kalau kuota habis, coba model yang berakhiran "lite".</p>
  <h2>Profil belajarmu</h2>
  <p class="note">Dibaca AI setiap kali mengoreksi atau membuat soal. Tulis kelebihan, kelemahan, dan targetmu.</p>
  <textarea id="set-profile" style="min-height:180px">${esc(SET.profile)}</textarea>
  <div class="row"><button class="btn ghost" data-a="set-profile-save">Simpan profil</button></div>
  <h2>Cadangan data</h2>
  <p class="note">Data hanya ada di HP ini. Buat cadangan sebulan sekali. API key tidak ikut dicadangkan.</p>
  <div class="row"><button class="btn ghost" data-a="export">Simpan cadangan</button><label class="btn ghost" style="cursor:pointer">Pulihkan / impor<input id="import" type="file" accept="application/json,.json" style="display:none"></label></div>
  <h2>Lainnya</h2>
  <div class="row"><button class="btn danger" data-a="reset">Hapus semua data latihan</button></div>
  <p class="note" style="margin-top:20px">English Coach · bank offline: 20 soal diagnostic, ${BANK.length} soal latihan, ${Object.values(CONCEPTS).flat().length} kartu konsep.</p>`;
}

/* ---------- Render ---------- */
function render() {
  const t = V.tab;
  const html = t === 'set' ? viewSet() : t === 'today' ? viewToday() : t === 'read' ? viewRead() : t === 'write' ? viewWrite() : t === 'log' ? viewLog() : viewProg();
  $('#app').innerHTML = html;
  $('#tabs').innerHTML = TABS.map(([k, l]) => `<button data-a="tab" data-v="${k}" ${t === k ? 'aria-current="page"' : ''}>${ICON[k]}<span>${l}</span></button>`).join('');
}

function go(tab) { V.tab = tab; V.view = null; V.error = null; V.prevTab = tab === 'set' ? V.prevTab : tab; render(); window.scrollTo(0, 0); }

/* ---------- Aksi ---------- */
async function run(label, fn) {
  if (V.busy) return;
  V.busy = label; V.error = null; render();
  try { await fn(); } catch (e) { V.error = e.message || String(e); }
  V.busy = null; render();
}

function startSession() {
  const pl = planInfo();
  const avoid = new Set();
  const main = pickBank([pl.cat], 3, avoid); main.forEach(i => avoid.add(i.id));
  const others = weakestCats().filter(c => c !== pl.cat).slice(0, 3);
  const rest = pickBank(others, 2, avoid);
  newQuiz('daily', shuffle(main.concat(rest)));
  S.session = {date: today(), cat: pl.cat, ci: Object.keys(S.days).length, step: 0, stepAt: Date.now(), sents: ['', '', ''], fb: null, lesson: null, finished: false};
  save(); render(); window.scrollTo(0, 0);
}

const A = {
  tab: el => go(el.dataset.v),
  'go-set': () => { V.prevTab = V.tab === 'set' ? V.prevTab : V.tab; V.tab = 'set'; V.error = null; render(); window.scrollTo(0, 0); },
  back: () => {
    if (V.tab === 'set') return go(V.prevTab || 'today');
    if (V.tab === 'today' && S.session && !S.session.finished && !V.hideSes) { V.hideSes = true; V.error = null; render(); return toast('Latihan disimpan. Bisa dilanjutkan kapan saja hari ini.'); }
    if (V.view && V.view.from) return go(V.view.from);
    if (V.tab === 'log' && V.tmp.logQuiz) { V.tmp.logQuiz = false; return render(); }
    if (V.tab === 'today' && V.view) { V.view = null; return render(); }
    V.view = null; V.error = null; render(); window.scrollTo(0, 0);
  },
  // kuis
  'q-j': el => { const q = S.quizzes[el.dataset.k]; const a = q.ans[q.idx]; a.j = el.dataset.v; if (a.j === 'bad' && !a.t) a.t = q.items[q.idx].s; save(); render(); },
  'q-c': el => { const q = S.quizzes[el.dataset.k]; q.ans[q.idx].c = +el.dataset.v; save(); render(); },
  'q-prev': el => { const q = S.quizzes[el.dataset.k]; q.idx = Math.max(0, q.idx - 1); save(); render(); },
  'q-next': el => { const q = S.quizzes[el.dataset.k]; if (!isDone(q.ans[q.idx])) return toast('Pilih jawaban dulu.'); q.idx++; save(); render(); },
  'q-finish': el => { const q = S.quizzes[el.dataset.k]; const miss = q.ans.findIndex(a => !isDone(a)); if (miss >= 0) { q.idx = miss; render(); return toast('Soal ' + (miss + 1) + ' belum dijawab.'); } finishQuiz(el.dataset.k); window.scrollTo(0, 0); },
  'q-self': el => selfMark(el.dataset.k, +el.dataset.i, el.dataset.v === '1'),
  // diagnostic & cek
  'diag-start': () => {
    if (!S.quizzes.diag || S.quizzes.diag.done) newQuiz('diag', DIAG_ITEMS.slice());
    V.view = {t: 'check', k: 'diag', from: V.tab === 'today' ? 'today' : null}; V.tab = 'prog'; V.error = null; render(); window.scrollTo(0, 0);
  },
  'check-start': () => {
    const seen = new Set(Object.keys(S.stats));
    let items = [];
    CAT_KEYS.forEach(c => { const pool = shuffle(BANK_ITEMS.filter(i => i.cat === c)); pool.sort((a, b) => seen.has(a.id) - seen.has(b.id)); items = items.concat(pool.slice(0, c === 'cx' || c === 'ss' || c === 'art' || c === 'wf' ? 2 : 3)); });
    newQuiz('check', shuffle(items).slice(0, 20));
    V.view = {t: 'check', k: 'check'}; V.error = null; render(); window.scrollTo(0, 0);
  },
  'diag-ai': () => run('Menganalisis hasil diagnostic...', async () => {
    const q = S.quizzes.diag, dr = S.diagResult;
    const by = CAT_KEYS.filter(c => dr.by[c]).map(c => `${CATS[c]}: ${dr.by[c].ok}/${dr.by[c].n}`).join('; ');
    const missed = q ? q.items.map((it, i) => q.graded[i].ok ? null : `- [${CATS[it.cat]}] "${it.s}" | learner: ${q.ans[i].j === 'ok' ? 'said correct' : '"' + q.ans[i].t + '"'} | key: ${it.fix ? it.fix[0] : 'correct as is'}`).filter(Boolean).join('\n') : '';
    dr.ai = await gemini({prompt: `The learner finished a 20-item B2-C1 grammar error-identification diagnostic. Score ${dr.total}/${dr.n}; judged correct/incorrect accurately in ${dr.spot}/${dr.n}.
By category: ${by}
Missed items:
${missed}
Write in English, plain text, max 230 words: (1) an honest analysis of the error patterns (what they notice vs. miss, and whether the problem is spotting errors or fixing them); (2) the top 3 weaknesses ranked, each with one concrete thing to practise; (3) one sentence noting this is one informal test, not a CEFR level. Use **bold** for the 3 weakness names only.`});
    save();
  }),
  // latihan harian
  'ses-start': () => { V.hideSes = false; startSession(); },
  'ses-resume': () => { V.hideSes = false; render(); window.scrollTo(0, 0); },
  'ses-next': () => {
    const s = S.session;
    if (s.step === 2 && s.sents.filter(x => x.trim()).length < 3) return toast('Tulis 3 kalimat dulu ya.');
    if (s.step === 1 && !S.quizzes.daily.done) return toast('Selesaikan 5 soal dulu.');
    s.step++; s.stepAt = Date.now(); V.error = null; save(); render(); window.scrollTo(0, 0);
  },
  'ses-lesson': () => run('Menyiapkan penjelasan...', async () => {
    const s = S.session, c = CONCEPTS[s.cat][s.ci % CONCEPTS[s.cat].length];
    const mine = S.log.filter(l => l.cat === s.cat).slice(0, 5).map(l => `"${l.wrong}" -> "${l.right}"`).join('; ');
    s.lesson = await gemini({prompt: `Teach a 3-minute mini-lesson on "${c.t}" (${CATS[s.cat]}). Include: the rule in plain words; 3 correct example sentences about AI, business or sustainability; 2 typical wrong -> right pairs${mine ? ' (use these real mistakes of the learner where relevant: ' + mine + ')' : ''}; and one memory tip. Plain text with short lines, no tables, no headings with #, max 180 words. Use **bold** sparingly.`});
    save();
  }),
  'ses-aiq': () => run('Membuat 5 soal baru...', async () => {
    const s = S.session;
    const pats = S.log.filter(l => l.cat === s.cat).slice(0, 5).map(l => l.pattern);
    const items = await aiItems(5, [s.cat, weakestCats().find(c => c !== s.cat)], {patterns: pats});
    newQuiz('daily', items.slice(0, 5));
  }),
  'ses-fb': () => run('Mengoreksi kalimatmu...', async () => {
    const s = S.session;
    s.fb = await aiCorrect(s.sents.map(x => x.trim()).filter(Boolean), `The learner wrote 3 original sentences to practise: ${TARGETS[s.cat]} (${CATS[s.cat]}). Check grammar, and in "overall" say whether they used the target structure correctly.`);
    save();
  }),
  'ses-end': () => { const s = S.session; s.finished = true; S.days[today()] = {done: true, cat: s.cat}; save(); render(); window.scrollTo(0, 0); toast('Mantap! Latihan hari ini tercatat.'); },
  // tambahan
  'extra-bank': () => { const cats = weakestCats().slice(0, 2); newQuiz('extra', shuffle(pickBank(cats, 5)), {from: 'today'}); V.tab = 'prog'; V.view = {t: 'check', k: 'extra', from: 'today'}; render(); window.scrollTo(0, 0); },
  'extra-ai': () => {
    if (!SET.key) return toast('Butuh API key. Isi di Pengaturan.');
    run('Membuat 5 soal dari error log-mu...', async () => {
      const top = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 6);
      const cats = top.length ? [...new Set(top.map(l => l.cat).filter(c => CATS[c]))] : weakestCats().slice(0, 2);
      const items = await aiItems(5, cats.length ? cats : weakestCats().slice(0, 2), {patterns: top.map(l => l.pattern)});
      newQuiz('extra', items, {from: 'today'});
      V.tab = 'prog'; V.view = {t: 'check', k: 'extra', from: 'today'};
    });
  },
  // bacaan
  'book-open': el => { V.view = {t: 'book', id: el.dataset.id}; V.error = null; render(); window.scrollTo(0, 0); },
  'book-set': el => {
    const b = BOOKS.find(x => x.id === V.view.id), set = b.sets.find(x => x.id === el.dataset.id);
    const P = set.passages || {};
    const items = set.items.map((it, i) => Object.assign({id: 'k' + set.id + '_' + i}, it, it.p && P[it.p] ? {ps: P[it.p].text, pt: P[it.p].title} : {}));
    const cur = S.quizzes.book;
    if (!(cur && cur.set === set.id && !cur.done)) newQuiz('book', items, {set: set.id});
    V.view = {t: 'bookq', book: b.id, set: set.id, title: set.title, note: set.note}; render(); window.scrollTo(0, 0);
  },
  'book-back': () => { V.view = {t: 'book', id: V.view.book}; render(); window.scrollTo(0, 0); },
  'book-del': el => { if (!confirm('Hapus buku ini dari HP? Bisa diimpor lagi nanti.')) return; BOOKS = BOOKS.filter(b => b.id !== el.dataset.id); saveBooks(); V.view = null; render(); },
  'mat-add': () => { V.view = {t: 'add'}; V.tmp.extract = null; V.error = null; render(); },
  'add-mode': el => { V.tmp.addMode = el.dataset.v; V.tmp.extract = null; V.error = null; render(); },
  'add-save-text': () => {
    const text = $('#add-text').value.trim(); if (!text) return toast('Tempel teksnya dulu.');
    addMat({title: $('#add-title').value.trim() || text.split(/\s+/).slice(0, 6).join(' ') + '…', text, src: 'text'});
  },
  'add-fetch': () => {
    const url = $('#add-url').value.trim(); V.tmp.url = url;
    if (!/^https?:\/\//.test(url)) return toast('Tempel link yang diawali https://');
    run('Mengambil artikel...', async () => { const r = await aiFetchUrl(url); V.tmp.extract = {title: r.title, text: r.text, src: 'link', url}; });
  },
  'add-ocr': () => {
    const files = [...($('#add-file').files || [])]; if (!files.length) return toast('Pilih foto atau PDF dulu.');
    run('Membaca teks dari ' + files.length + ' file...', async () => { const r = await aiExtract(files); V.tmp.extract = {title: r.title || 'Halaman buku', text: r.text, src: 'file'}; });
  },
  'add-save-ex': () => { const e = V.tmp.extract; addMat({title: $('#ex-title').value.trim() || e.title, text: $('#ex-text').value.trim(), src: e.src, url: e.url}); },
  'mat-open': el => { V.view = {t: 'mat', id: el.dataset.id}; V.tmp.matMode = 'read'; V.tmp.vlist = null; V.tmp.para = null; V.tmp.resp = null; V.error = null; render(); window.scrollTo(0, 0); },
  'mat-mode': el => {
    const mode = el.dataset.v; V.tmp.matMode = mode; V.error = null;
    const m = S.mats.find(x => x.id === V.view.id);
    if (!SET.key || mode === 'read' || mode === 'resp') return render();
    if (mode === 'quiz' && !(S.quizzes.extra && S.quizzes.extra.mat === m.id && !S.quizzes.extra.done)) return run('Membuat soal dari bacaan ini...', async () => { newQuiz('extra', await aiItems(6, weakestCats().slice(0, 4), {text: m.text}), {mat: m.id}); });
    if (mode === 'vocab' && !V.tmp.vlist) return run('Memilih kosakata penting...', async () => {
      const r = await gemini({json: true, prompt: `From the text below, pick 8 words, phrases or collocations that are worth learning to use actively at B2+/C1 level (useful in academic, professional or IELTS writing; not rare jargon or names). Return JSON: {"items":[{"term":"...","meaning":"simple English definition","id":"Indonesian equivalent","example":"the sentence from the text where it appears","note":"collocation, preposition or register tip"}]}\nTEXT:\n"""${m.text.slice(0, 8000)}"""`});
      V.tmp.vlist = r.items || [];
    });
    if (mode === 'para' && !V.tmp.para) return run('Memilih kalimat untuk parafrase...', async () => {
      const r = await gemini({json: true, prompt: `From the text below, choose 3 sentences that are good for paraphrasing practice (rich in structure, 15-35 words, meaningful on their own). Copy them exactly. Return JSON: {"sentences":["...","...","..."]}\nTEXT:\n"""${m.text.slice(0, 8000)}"""`});
      V.tmp.para = {sents: (r.sentences || []).slice(0, 3), ans: [], fb: []};
    });
    render();
  },
  'vlist-save': el => { const v = V.tmp.vlist[+el.dataset.i]; const m = S.mats.find(x => x.id === V.view.id); S.vocab.push({id: uid(), term: v.term, meaning: v.meaning, idn: v.id, example: v.example, ctx: v.example, note: v.note, date: today(), mat: m && m.title}); v.saved = true; save(); render(); },
  'para-check': el => {
    const i = +el.dataset.i, P = V.tmp.para, ans = (P.ans[i] || '').trim();
    if (!ans) return toast('Tulis parafrasenya dulu.');
    run('Mengecek parafrase...', async () => { P.fb[i] = await aiCorrect([ans], `Paraphrase practice. Original sentence: "${P.sents[i]}". Check the learner's paraphrase for grammar. In "overall", say whether the meaning is preserved and whether the wording and structure are different enough from the original (paraphrasing, not copying). Suggest one better paraphrase as a style issue if useful.`); });
  },
  'resp-check': () => {
    const R = V.tmp.resp || {}; const m = S.mats.find(x => x.id === V.view.id);
    if (!(R.text || '').trim()) return toast('Tulis tanggapanmu dulu.');
    run('Mengoreksi tanggapanmu...', async () => { R.fb = await aiCorrect([R.text.trim()], `The learner read an article titled "${m.title}" and wrote a short summary and opinion (80-150 words). Check grammar. In "overall", also comment briefly on coherence: is the main argument summarised accurately and is the opinion clearly supported?`); V.tmp.resp = R; });
  },
  'vocab-sel': () => {
    const t = (V.tmp.sel || '').trim().replace(/\s+/g, ' ');
    if (!t) return toast('Tekan lama sebuah kata di teks untuk menandainya, lalu tekan tombol ini.');
    if (t.split(' ').length > 8) return toast('Pilih kata atau frasa pendek saja (maks 8 kata).');
    const m = S.mats.find(x => x.id === V.view.id);
    const sent = (m.text.match(/[^.!?\n]+[.!?]?/g) || []).find(s => s.includes(t)) || '';
    if (S.vocab.some(v => v.term.toLowerCase() === t.toLowerCase())) return toast('"' + t + '" sudah ada di kosakata.');
    S.vocab.push({id: uid(), term: t, ctx: sent.trim(), meaning: '', date: today(), mat: m.title}); save();
    V.tmp.sel = ''; toast('Tersimpan: ' + t + '. Lihat di tab Catatan › Kosakata.');
  },
  'mat-del': () => { if (!confirm('Hapus bacaan ini?')) return; S.mats = S.mats.filter(x => x.id !== V.view.id); V.view = null; save(); render(); },
  // tulis
  'w-kind': el => { V.tmp.w.kind = el.dataset.v; V.tmp.w.fb = null; render(); },
  'w-topic': () => run('Membuat topik...', async () => { V.tmp.w.topic = await gemini({prompt: 'Give one realistic IELTS Writing Task 2 question (like the real exam), preferably related to technology, education, work, environment or society. Output only the question text, no intro.'}); }),
  'w-check': () => {
    const W = V.tmp.w; const text = W.text.trim(); if (!text) return;
    const task = {casual: 'Casual writing (message or personal opinion). Keep the casual tone; only fix grammar.', pro: 'Professional writing (email or work message). Check grammar, and suggest style improvements for a clear, polite professional tone.', acad: 'Academic writing. Check grammar, and suggest style improvements for academic register (hedging, cohesion, precise wording) without making it unnecessarily complicated.', ielts: `IELTS Writing Task 2 essay${W.topic ? ' answering: "' + W.topic + '"' : ''}. Check grammar. In "overall", give brief, honest comments on task response, coherence and cohesion, lexical resource and grammatical range and accuracy, and say what would most raise the score. Do not give an exact band score from one essay; at most an approximate band range with a clear caveat.`}[W.kind];
    run('Mengoreksi tulisanmu...', async () => { W.fb = await aiCorrect([text], task); S.writes.push({d: today(), text: text.slice(0, 3000), fb: W.fb}); if (S.writes.length > 30) S.writes.shift(); save(); });
  },
  // catatan
  'log-mode': el => { V.tmp.logMode = el.dataset.v; V.tmp.logQuiz = false; V.error = null; render(); },
  'log-quiz-close': () => { V.tmp.logQuiz = false; render(); },
  'log-add': () => { V.tmp.logAdd = !V.tmp.logAdd; render(); },
  'log-add-save': () => {
    const w = $('#la-wrong').value.trim(), r = $('#la-right').value.trim(); if (!w || !r) return toast('Isi kalimat salah dan yang benar.');
    S.log.push({id: uid(), pattern: $('#la-why').value.trim() || 'Manual: ' + CATS[$('#la-cat').value], cat: $('#la-cat').value, wrong: w, right: r, why: $('#la-why').value.trim(), n: 1, first: today(), last: today()});
    V.tmp.logAdd = false; save(); render();
  },
  'log-del': el => { if (!confirm('Hapus catatan kesalahan ini?')) return; S.log = S.log.filter(l => l.id !== el.dataset.id); save(); render(); },
  'log-practice': () => {
    const top = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 6);
    const cats = [...new Set(top.map(l => l.cat).filter(c => CATS[c]))];
    if (!SET.key) { newQuiz('extra', shuffle(pickBank(cats.length ? cats : weakestCats().slice(0, 2), 5)), {from: 'log'}); V.tmp.logQuiz = true; return render(); }
    run('Membuat soal dari error log-mu...', async () => { newQuiz('extra', await aiItems(5, cats.length ? cats : weakestCats().slice(0, 2), {patterns: top.map(l => `${l.pattern} (e.g. "${l.wrong}" -> "${l.right}")`)}), {from: 'log'}); V.tmp.logQuiz = true; });
  },
  'v-add': () => { const t = $('#v-new').value.trim(); if (!t) return; S.vocab.push({id: uid(), term: t, ctx: '', meaning: '', date: today()}); save(); render(); },
  'v-del': el => { S.vocab = S.vocab.filter(v => v.id !== el.dataset.id); save(); render(); },
  'v-fill': el => run('Mencari arti...', async () => {
    const v = S.vocab.find(x => x.id === el.dataset.id);
    const r = await gemini({json: true, prompt: `Explain the English word/phrase "${v.term}"${v.ctx ? ' as used in: "' + v.ctx + '"' : ''}. Return JSON: {"meaning":"simple English definition","id":"Indonesian equivalent","example":"one natural example sentence about work, research or technology","note":"common collocations, preposition, or register (formal/informal)"}`});
    Object.assign(v, {meaning: r.meaning || '', idn: r.id || '', example: r.example || '', note: r.note || ''}); save();
  }),
  'v-use': el => { V.tmp.vuse = el.dataset.id; V.tmp.vuseText = ''; V.tmp.vuseFb = null; render(); },
  'v-use-check': el => {
    const v = S.vocab.find(x => x.id === el.dataset.id), t = (V.tmp.vuseText || '').trim(); if (!t) return toast('Tulis kalimatnya dulu.');
    run('Mengecek kalimatmu...', async () => { V.tmp.vuseFb = await aiCorrect([t], `Vocabulary practice: the learner used "${v.term}" in an original sentence. Check grammar, and in "overall" say whether "${v.term}" is used naturally and correctly (meaning, collocation, register).`); });
  },
  // progres
  'plan-reset': () => { if (!confirm('Mulai ulang rencana 4 minggu dari hari ini?')) return; S.start = today(); save(); render(); },
  // pengaturan
  'set-key-save': () => {
    SET.key = $('#set-key').value.trim(); SET.model = $('#set-model').value || SET.model; saveSet();
    if (!SET.key) return render();
    run('Mengetes koneksi...', async () => {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {headers: {'x-goog-api-key': SET.key}}).catch(() => { throw new Error('Tidak bisa terhubung. Cek internet.'); });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(friendlyError(r.status, d.error && d.error.message));
      const ms = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''))
        .filter(n => /^gemini/.test(n) && !/(tts|image|live|audio|embed|transcribe|robotics|computer|native)/i.test(n));
      if (ms.length) { SET.models = ms; if (!ms.includes(SET.model)) SET.model = ms.find(n => n === 'gemini-flash-latest') || ms.find(n => /flash/.test(n) && !/lite|preview|exp/.test(n)) || ms[0]; }
      saveSet();
      await gemini({prompt: 'Reply with the single word OK.', sys: false});
      toast('Terhubung! Model: ' + SET.model);
    });
  },
  'set-key-del': () => { if (!confirm('Hapus API key dari HP ini?')) return; SET.key = ''; saveSet(); render(); },
  'set-profile-save': () => { SET.profile = $('#set-profile').value.trim() || DEFAULT_PROFILE; saveSet(); toast('Profil disimpan.'); },
  export: () => {
    const data = JSON.stringify({app: 'english-coach', v: 1, at: new Date().toISOString(), profile: SET.profile, state: S});
    const name = 'english-coach-cadangan-' + today() + '.json';
    try { const file = new File([data], name, {type: 'application/json'}); if (navigator.canShare && navigator.canShare({files: [file]})) { navigator.share({files: [file]}).catch(() => {}); return; } } catch {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type: 'application/json'})); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  },
  reset: () => { if (!confirm('Hapus SEMUA data latihan, error log, kosakata dan bacaan? Tidak bisa dibatalkan.')) return; S = fresh(); save(); toast('Data dihapus.'); go('today'); }
};

function addMat(m) {
  if (!m.text) return toast('Teksnya kosong.');
  if (m.text.length > 40000) { m.text = m.text.slice(0, 40000); toast('Teks dipotong ke 40.000 karakter.'); }
  m.id = uid(); m.date = today(); S.mats.push(m); save();
  V.tmp.extract = null; V.tmp.url = ''; V.view = {t: 'mat', id: m.id}; V.tmp.matMode = 'read'; render(); window.scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const f = A[el.dataset.a];
  if (f) { e.preventDefault(); f(el); }
});
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.ps && d.closest('.card')) V.tmp.psClosed = !d.open; }, true);
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.in;
  if (!k) return;
  if (k === 'q-t') { const q = S.quizzes[el.dataset.k]; q.ans[q.idx].t = el.value; save(); }
  else if (k === 'ses-sent') { S.session.sents[+el.dataset.i] = el.value; save(); }
  else if (k === 'w-text') { V.tmp.w.text = el.value; const b = document.querySelector('[data-a="w-check"]'); if (b) b.disabled = !SET.key || !!V.busy || !el.value.trim(); }
  else if (k === 'para') V.tmp.para.ans[+el.dataset.i] = el.value;
  else if (k === 'resp') { V.tmp.resp = V.tmp.resp || {}; V.tmp.resp.text = el.value; }
  else if (k === 'vuse') V.tmp.vuseText = el.value;
});
document.addEventListener('change', async e => {
  if (e.target.id === 'set-model') { SET.model = e.target.value; saveSet(); toast('Model: ' + SET.model); }
  if (e.target.id === 'import') {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'english-coach') throw new Error();
      if (d.state) { if (!confirm('Ganti semua data di HP ini dengan isi cadangan?')) return; S = Object.assign(fresh(), d.state); }
      if (d.profile) SET.profile = d.profile;
      if (d.book && Array.isArray(d.book.sets)) {
        let b = BOOKS.find(x => x.id === d.book.id);
        if (!b) { b = {id: d.book.id, title: d.book.title, short: d.book.short, sets: []}; BOOKS.push(b); }
        d.book.sets.forEach(st => { const i = b.sets.findIndex(x => x.id === st.id); if (i >= 0) b.sets[i] = st; else b.sets.push(st); });
        if (d.book.order) b.sets.sort((x, y) => d.book.order.indexOf(x.id) - d.book.order.indexOf(y.id));
        saveBooks();
      }
      if (Array.isArray(d.log)) d.log.forEach(l => { if (!S.log.some(x => x.pattern === l.pattern)) S.log.push(Object.assign({id: uid(), n: 1, first: today(), last: today()}, l)); });
      if (Array.isArray(d.vocab)) d.vocab.forEach(v => { if (!S.vocab.some(x => x.term === v.term)) S.vocab.push(Object.assign({id: uid(), date: today()}, v)); });
      saveSet(); save(); toast('Data berhasil diimpor.'); render();
    } catch { toast('File tidak dikenali. Pilih file cadangan English Coach (.json).'); }
  }
});
document.addEventListener('selectionchange', () => {
  const s = window.getSelection(); const r = $('#reading');
  if (s && r && s.rangeCount && r.contains(s.anchorNode) && s.toString().trim()) V.tmp.sel = s.toString();
});
setInterval(() => {
  const t = $('#timer'); const s = S.session;
  if (!t || !s || s.finished) return;
  const left = STEP_SEC[s.step] - Math.floor((Date.now() - s.stepAt) / 1000);
  t.textContent = fmtT(left); t.classList.toggle('up', left < 0);
}, 1000);

render();
