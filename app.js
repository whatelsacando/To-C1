'use strict';
/* English Coach (To-C1): Personal B2->C1 desktop & mobile web app (v12: Option B layout + Listening + Cloud Sync). All data stays in localStorage/IndexedDB. API key is never stored in code. */

const K_STATE = 'ec_state_v1', K_SET = 'ec_settings_v1', K_DRAFT = 'ec_drafts_v1', K_BOOK = 'ec_books_v1';
const STEP_SEC = [180, 300, 240, 180];
const STEP_NAME = ['Grammar review', 'Error identification', 'Sentence production', 'Self-correction'];
const CAT_KEYS = Object.keys(CATS);
const DEFAULT_MODEL = 'gemini-flash-lite-latest';
const DEFAULT_PROFILE = 'Indonesian learner, about B2 (upper-intermediate), aiming for C1 and IELTS 7.5+. Strong reading and spontaneous communication; main weakness is grammatical accuracy in spontaneous writing (auxiliary verbs, verb patterns, word forms, prepositions) and grammatical error identification. Interests: AI, business development, sustainability, academic research, project management, technology.';

// Curated mixed-format questions for Timed Mock Test (works offline even without imported books)
const MOCK_MC = [
  {cat:'vf', t:'mc', q:'By the time the report is published next quarter, the team ______ data from over 1,200 participants.', o:['will collect','will have collected','has collected','is collecting'], a:1, why:'Use the future perfect ("will have collected") for an action completed before a future point ("by the time... next quarter").'},
  {cat:'cx', t:'mc', q:'Not only ______ the new workflow reduce processing errors, but it also cut approval times in half.', o:['the team saw','did','has','was'], a:1, why:'Negative inversion after "Not only" at the start puts the auxiliary before the subject. Because "reduce" is in base form and "cut" is past simple, "did" is needed.'},
  {cat:'prep', t:'mc', q:'The board expressed strong reservations ______ the proposed timeline, citing limited testing capacity.', o:['about','with','to','for'], a:0, why:'The standard collocation is "reservations about something" (or "regarding something").'},
  {cat:'art', t:'mc', q:'______ research conducted across three Southeast Asian universities suggests that structured feedback accelerates writing accuracy.', o:['A','Many','Recent','Those'], a:2, why:'"Research" is uncountable and takes a singular verb ("suggests"), so "a", "many", and "those" do not fit. "Recent research" is natural and grammatical.'},
  {cat:'ss', t:'mc', q:'The pilot succeeded largely because the onboarding checklist was clear; ______, drop-off rates fell by nearly 40%.', o:['despite','as a result','although','whereas'], a:1, why:'After a semicolon, use a conjunctive adverb expressing cause and effect ("as a result") followed by a comma.'}
];
const MOCK_WE = [
  {cat:'sva', t:'we', s:'[A:Neither] the regional directors [B:nor] the project lead [C:have] approved the revised budget [D:yet].', a:2, fix:'has', why:'With "neither... nor", the verb agrees with the nearer subject ("the project lead", singular), so use "has".'},
  {cat:'wf', t:'we', s:'To ensure long-term viability, startups must balance rapid growth with [A:economically] sound planning and [B:transparent] governance [C:that] fosters investor [D:confident].', a:3, fix:'confidence', why:'After the noun modifier "investor", a noun ("confidence") is needed, not the adjective "confident".'},
  {cat:'vf', t:'we', s:'She [A:suggested] [B:to postpone] the product demo [C:until] the mobile layout [D:was] fully tested.', a:1, fix:'postponing', why:'"Suggest" is followed by a gerund (-ing) or a "that"-clause, not a to-infinitive.'},
  {cat:'ss', t:'we', s:'The analyst [A:asked] me [B:where was] the updated forecast [C:stored] on the shared [D:drive].', a:1, fix:'where the updated forecast was', why:'Indirect questions use statement word order (subject + verb), not inverted question order.'},
  {cat:'prep', t:'we', s:'Despite [A:of] repeated warnings from the security team, several staff members continued [B:using] weak passwords [C:across] internal [D:accounts].', a:0, fix:'Despite repeated warnings (remove "of")', why:'"Despite" never takes "of" ("in spite of" does).'}
];

const WRITE_MODES = [
  ['casual', 'Casual', 'Grammar accuracy only — keeps your natural everyday tone (chats, quick opinions, daily journaling).'],
  ['pro', 'Professional', 'Grammar + clarity, conciseness, and polite workplace register (client emails, manager updates, LinkedIn posts).'],
  ['acad', 'Academic', 'Grammar + academic register such as hedging ("tends to", "may suggest"), cohesion, and precise wording (abstracts, research notes).'],
  ['ielts', 'IELTS T2', 'Grammar + feedback across Task Response, Coherence & Cohesion, Lexical Resource, and Grammar. Target 250+ words within 40 minutes.']
];

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const countWords = t => { const s = String(t || '').trim(); return s ? s.split(/\s+/).length : 0; };
const fmtDate = iso => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const d = new Date(iso + 'T00:00');
  return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
};
const fmtTodayFull = () => new Date().toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const fmtT = s => (s < 0 ? '+' : '') + Math.floor(Math.abs(s) / 60) + ':' + String(Math.abs(s) % 60).padStart(2, '0');
const fmtClock = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function trimPassage(text, maxChars) {
  const s = String(text || '').trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, maxChars);
  const lastStop = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '));
  return lastStop > maxChars * 0.65 ? cut.slice(0, lastStop + 1).trim() : cut.trim();
}

function pickPreferredModel(ms) {
  if (!ms || !ms.length) return DEFAULT_MODEL;
  return ms.find(n => /flash-lite-latest/i.test(n))
    || ms.find(n => /2\.5-flash-lite/i.test(n) && !/preview|exp/i.test(n))
    || ms.find(n => /flash-lite/i.test(n) && !/preview|exp/i.test(n))
    || ms.find(n => /flash-lite/i.test(n))
    || ms.find(n => /2\.0-flash/i.test(n) && !/preview|exp/i.test(n))
    || ms.find(n => n === 'gemini-flash-latest')
    || ms.find(n => /flash/i.test(n) && !/preview|exp/i.test(n))
    || ms[0];
}

function fresh() {
  return {start: today(), days: {}, stats: {}, hist: [], log: [], vocab: [], mats: [], writes: [], weekOrder: null, diagResult: null, quizzes: {}, session: null};
}
let S, SET, DRF, BOOKS;
try { S = Object.assign(fresh(), JSON.parse(localStorage.getItem(K_STATE) || '{}')); } catch { S = fresh(); }
try { SET = Object.assign({key: '', model: DEFAULT_MODEL, models: [], profile: DEFAULT_PROFILE}, JSON.parse(localStorage.getItem(K_SET) || '{}')); } catch { SET = {key: '', model: DEFAULT_MODEL, models: [], profile: DEFAULT_PROFILE}; }
try { DRF = Object.assign({wText: '', wKind: 'casual', addTitle: '', addText: ''}, JSON.parse(localStorage.getItem(K_DRAFT) || '{}')); } catch { DRF = {wText: '', wKind: 'casual', addTitle: '', addText: ''}; }
try { BOOKS = JSON.parse(localStorage.getItem(K_BOOK) || '[]'); } catch { BOOKS = []; }

function save() {
  if (S.hist.length > 3000) S.hist = S.hist.slice(-3000);
  try { localStorage.setItem(K_STATE, JSON.stringify(S)); } catch { toast('Browser storage is full. Delete some old readings.'); }
}
const saveSet = () => localStorage.setItem(K_SET, JSON.stringify(SET));
const saveDraft = () => { try { localStorage.setItem(K_DRAFT, JSON.stringify(DRF)); } catch {} };
const saveBooks = () => { try { localStorage.setItem(K_BOOK, JSON.stringify(BOOKS)); } catch { toast('Browser storage is full.'); } };

// Ensure older quiz history entries count as active practice days
(function syncHistoryDays() {
  let changed = false;
  (S.hist || []).forEach(h => {
    if (h.d && !S.days[h.d]) { S.days[h.d] = {done: false, active: true}; changed = true; }
  });
  if (changed) save();
})();

function markActivity(kind, cat) {
  const d = today();
  const cur = S.days[d] || {};
  if (kind === 'session') S.days[d] = Object.assign({}, cur, {done: true, active: true, cat: cat || cur.cat});
  else S.days[d] = Object.assign({done: false}, cur, {active: true, count: (cur.count || 0) + 1});
}

const isDone = a => a.j != null || a.c != null;
const weParts = s => { const out = []; let last = 0; String(s).replace(/\[([A-D]):([^\]]+)\]/g, (m, L, t, i) => { out.push(s.slice(last, i)); out.push({L, t}); last = i + m.length; }); out.push(s.slice(last)); return out; };
function weHtml(s, mark, good) {
  return weParts(s).map(x => typeof x === 'string' ? esc(x) : `<u class="ul ${x.L === good ? 'good' : x.L === mark ? 'pick' : ''}">${esc(x.t)}<sub>${x.L}</sub></u>`).join('');
}

// Word-level LCS diff so eyes lock onto the exact error immediately
function tokenizeDiff(s) {
  return String(s || '').match(/[A-Za-z0-9'’-]+|[.,;:!?()—–"“”]/g) || [];
}
function needsSpaceBefore(tok, prev) {
  if (!prev) return false;
  if (/^[.,;:!?)]$/.test(tok)) return false;
  if (/^[(“]$/.test(prev)) return false;
  return true;
}
function wordDiffHtml(orig, fixed) {
  const a = tokenizeDiff(orig), b = tokenizeDiff(fixed);
  const m = a.length, n = b.length;
  const dp = Array.from({length: m + 1}, () => new Int16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
    }
  }
  const ops = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) { ops.push({t: 'eq', v: b[j]}); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({t: 'del', v: a[i]}); i++; }
    else { ops.push({t: 'ins', v: b[j]}); j++; }
  }
  while (i < m) ops.push({t: 'del', v: a[i++]});
  while (j < n) ops.push({t: 'ins', v: b[j++]});
  let html = '', prev = '';
  ops.forEach(op => {
    const sp = needsSpaceBefore(op.v, prev) ? ' ' : '';
    if (op.t === 'eq') html += sp + esc(op.v);
    else if (op.t === 'del') html += sp + `<del class="wd-del">${esc(op.v)}</del>`;
    else html += sp + `<ins class="wd-ins">${esc(op.v)}</ins>`;
    prev = op.v;
  });
  return html;
}

function diffShortSnippet(orig, fixed) {
  const a = tokenizeDiff(orig), b = tokenizeDiff(fixed);
  const m = a.length, n = b.length;
  const dp = Array.from({length: m + 1}, () => new Int16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  let i = 0, j = 0; const dels = [], ins = [];
  while (i < m && j < n) {
    if (a[i].toLowerCase() === b[j].toLowerCase()) { i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) dels.push(a[i++]);
    else ins.push(b[j++]);
  }
  while (i < m) dels.push(a[i++]);
  while (j < n) ins.push(b[j++]);
  return {wrong: dels.join(' ') || '(missing)', right: ins.join(' ') || '(remove extra word)'};
}

// Ephemeral UI state (includes AbortController, elapsed loading timer, retry closure, IELTS timer, and Option B toggles)
const V = {
  tab: 'home', view: null,
  busy: null, busyAt: 0, error: null,
  ctl: null, cancelled: false, lastRun: null,
  tmp: {
    ieltsSec: 40 * 60, ieltsRun: false, ieltsEnd: null,
    mockLen: 10,
    showAllCats: false,
    planOpen: false
  }
};

function clearRunState() {
  if (V.ctl) { V.cancelled = true; try { V.ctl.abort(); } catch {} V.ctl = null; }
  V.busy = null; V.busyAt = 0; V.error = null; V.lastRun = null;
}

/* ---------- Question Bank Helpers ---------- */
const itemFrom = (arr, prefix) => arr.map((r, i) => ({id: prefix + i, cat: r[0], s: r[1], fix: r[2] == null ? null : [].concat(r[2]), why: r[3]}));
const DIAG_ITEMS = itemFrom(DIAG, 'd');
const BANK_ITEMS = itemFrom(BANK, 'b');

function norm(t) {
  return String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"')
    .replace(/\b(analy|reali|organi|speciali|emphasi|prioriti|summari|recogni|minimi|maximi|optimi|categori|utili)s(e|ed|es|ing)\b/g, '$1z$2')
    .replace(/\bpractis(e|ed|es|ing)\b/g, 'practic$1').replace(/\s+/g, ' ').replace(/\s+([,.;:?!])/g, '$1').trim().replace(/[.!]+$/, '');
}

function newQuiz(kind, items, extra) {
  S.quizzes[kind] = Object.assign({
    kind, items,
    ans: items.map(it => it.t ? {c: null} : {j: null, t: it.s}),
    flags: {},
    idx: 0, done: false, graded: null, recorded: false
  }, extra || {});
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
  if (w < 4) { const pair = order[w]; return {phase: 1, week: w + 1, day: d % 7 + 1, cat: pair[d % pair.length], pair}; }
  const weak = weakestCats().filter(c => c !== 'cx');
  const rot = [weak[0], weak[1], 'cx'];
  return {phase: 2, week: w + 1, day: d % 7 + 1, cat: rot[d % 3], pair: rot};
}

function streak() {
  let n = 0; const d = new Date();
  if (!S.days[today()]) d.setDate(d.getDate() - 1);
  for (;;) {
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (S.days[k]) { n++; d.setDate(d.getDate() - 1); } else break;
  }
  return n;
}

/* ---------- Gemini Integration ---------- */
const TQ = '"'.repeat(3);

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
  if (status === 400 && /api key/i.test(msg)) return 'Invalid API key. Double-check your key in Settings (copy it again from Google AI Studio).';
  if (status === 403) return 'This API key is not permitted to use the Gemini API. Create a new key in Google AI Studio.';
  if (status === 404) return 'Model "' + SET.model + '" was not found. Open Settings, click "Save & test connection", and choose another model.';
  if (status === 429) return 'Free quota reached. Wait a minute and retry, or switch to a "flash-lite" model in Settings.';
  if (status >= 500) return 'Gemini server is busy right now (error ' + status + '). Try again shortly.';
  return 'Request failed (' + status + '): ' + msg.slice(0, 200);
}

function waitAbortable(ms) {
  return new Promise((res, rej) => {
    if (V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; return rej(ce); }
    const ctl = new AbortController();
    V.ctl = ctl;
    const t = setTimeout(() => { if (V.ctl === ctl) V.ctl = null; res(); }, ms);
    ctl.signal.addEventListener('abort', () => {
      clearTimeout(t);
      if (V.ctl === ctl) V.ctl = null;
      const ce = new Error('CANCELLED'); ce.isCancel = true; rej(ce);
    }, {once: true});
  });
}

async function gemini(opts) {
  let last;
  const lite = (SET.models || []).find(n => /flash-lite/.test(n) && !/preview|exp/.test(n) && n !== SET.model);
  const plan = [[SET.model, 0], [SET.model, 2000], [SET.model, 5000]].concat(lite ? [[lite, 0]] : []);
  for (const [m, wait] of plan) {
    if (V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; throw ce; }
    if (wait) await waitAbortable(wait);
    try { return await gemini1(opts, m); } catch (e) { last = e; if (e.isCancel || !e.retry) throw e; }
  }
  throw last;
}
async function gemini1({prompt, parts = [], json = false, tools = null, sys = true}, model) {
  if (!SET.key) throw new Error('This feature requires a Gemini API key. Add one in Settings.');
  const body = {contents: [{role: 'user', parts: [...parts, {text: prompt}]}], generationConfig: {}};
  if (sys) body.systemInstruction = {parts: [{text: coachSystem()}]};
  if (json) body.generationConfig.responseMimeType = 'application/json';
  if (tools) body.tools = tools;
  const ctl = new AbortController();
  V.ctl = ctl;
  V.cancelled = false;
  const timer = setTimeout(() => ctl.abort(), 75000);
  let r, d;
  try {
    r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
      method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': SET.key}, body: JSON.stringify(body), signal: ctl.signal});
    d = await r.json().catch(() => ({}));
  } catch (e) {
    if (e.name === 'AbortError' && V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; throw ce; }
    throw new Error(e.name === 'AbortError'
      ? 'AI took too long (75s). Try again, or switch to a "flash-lite" model in Settings for faster replies.'
      : 'Could not connect. Check your internet connection.');
  } finally {
    clearTimeout(timer);
    if (V.ctl === ctl) V.ctl = null;
  }
  if (!r.ok) { const er = new Error(friendlyError(r.status, d.error && d.error.message)); er.retry = r.status >= 500; throw er; }
  const c = d.candidates && d.candidates[0];
  const text = ((c && c.content && c.content.parts) || []).filter(p => !p.thought && p.text).map(p => p.text).join('');
  if (!text) throw new Error(c && c.finishReason === 'SAFETY' ? 'AI declined to process this text. Try different text.' : 'AI returned an empty response. Try again.');
  if (!json) return text;
  return parseJSON(text);
}
function parseJSON(t) {
  t = t.replace(/^```(json)?/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch {}
  const a = t.search(/[\[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch {} }
  throw new Error('Could not read AI response. Try again.');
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
${texts.map((t, i) => `${i + 1}. ${TQ}${t}${TQ}`).join('\n')}`;
  const r = await gemini({prompt, json: true});
  const items = (r.items || []).map((it, i) => ({original: texts[i] ?? it.original, ok: !!it.ok, corrected: it.corrected || texts[i], issues: (it.issues || []).filter(x => x && x.why)}));
  const fb = {items, strengths: r.strengths || '', overall: r.overall || '', at: Date.now()};
  addToLog(fb);
  markActivity('practice');
  save();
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
}

async function aiItems(n, cats, opts = {}) {
  const topics = ['artificial intelligence', 'business development', 'sustainability', 'academic research', 'project management', 'technology and innovation', 'public policy', 'EdTech startups'];
  const pats = opts.patterns || [];
  const excerpt = opts.text ? trimPassage(opts.text, 3800) : '';
  const prompt = `Create ${n} grammar error-identification sentences at B2-C1 level focusing on: ${cats.map(c => CATS[c] || c).join(', ')}.
${excerpt ? `Base the sentences on this passage: reuse its topic, vocabulary and some of its real sentences, modifying some so they contain one error.\nTEXT:\n${TQ}${excerpt}${TQ}` : `Topic: ${topics[Math.floor(Math.random() * topics.length)]} (vary the context between sentences).`}
${pats.length ? 'Target these recurring mistakes of the learner: ' + pats.join('; ') : ''}
About 40% of the sentences must be completely correct (use sophisticated but correct structures as distractors). The others contain exactly ONE error each. Errors must be plausible mistakes an Indonesian B2 learner makes, not obvious typos. Order from medium to hard.
Return JSON: {"items":[{"sentence":"...","correct":true,"corrected":"full corrected sentence, or empty string if correct","cat":"one of: sva, aux, vf, prep, wf, art, ss, cx","why":"short explanation of the rule (for correct sentences, why it is correct)"}]}`;
  const r = await gemini({prompt, json: true});
  const items = (r.items || []).filter(x => x && x.sentence).map((x, i) => ({id: 'ai' + Date.now().toString(36) + i, cat: CATS[x.cat] ? x.cat : cats[0], s: x.sentence, fix: x.correct || !x.corrected ? null : [x.corrected], why: x.why || ''}));
  if (!items.length) throw new Error('AI did not generate any questions. Try again.');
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

/* ---------- Grading & Quiz Recording ---------- */
function gradeLocal(q) {
  q.graded = q.items.map((it, i) => {
    const a = q.ans[i];
    if (it.t) { const ok = a.c === it.a; return {spot: ok, fix: null, ok}; }
    if (!it.fix) return {spot: a.j === 'ok', fix: null, ok: a.j === 'ok'};
    if (a.j !== 'bad') return {spot: false, fix: false, ok: false};
    const t = norm(a.t);
    if (t === norm(it.s)) return {spot: true, fix: false, ok: false, comment: 'You flagged an error, but the sentence was not changed.'};
    const hit = it.fix.some(f => norm(f) === t);
    return hit ? {spot: true, fix: true, ok: true} : {spot: true, fix: null, ok: null};
  });
}
const pending = q => q.graded ? q.graded.map((g, i) => g.ok === null ? i : -1).filter(i => i >= 0) : [];

async function finishQuiz(kind, autoSubmitted = false) {
  const q = S.quizzes[kind];
  if (!q || q.done) return;
  q.done = true;
  if (q.isMock) {
    q.timeUsed = Math.max(0, (q.timeLimit || 0) - Math.max(0, mockLeft(q)));
    q.endAt = null;
    q.pausedLeft = null;
    q.autoSubmitted = !!autoSubmitted;
  }
  gradeLocal(q); save(); render();
  const p = pending(q);
  if (p.length && SET.key) {
    await run('Checking your corrections...', async () => {
      const res = await aiGrade(p.map(i => ({s: q.items[i].s, key: q.items[i].fix[0], ans: q.ans[i].t})));
      p.forEach((i, k) => { const r = res[k]; if (r) { q.graded[i].fix = !!r.ok; q.graded[i].ok = !!r.ok; q.graded[i].comment = r.comment; } });
    }, {softErrSuffix: ' You can self-grade below.'});
  }
  recordQuiz(q); save(); render();
}
function selfMark(kind, i, ok) {
  const q = S.quizzes[kind];
  q.graded[i].fix = ok; q.graded[i].ok = ok; q.graded[i].comment = 'Self-graded.';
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
  markActivity('practice');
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
  if (first && !Object.values(S.days).some(x => x && x.done)) S.start = today();
}

function mockLeft(q) {
  if (!q || !q.isMock || q.done) return 0;
  if (q.endAt) return Math.floor((q.endAt - Date.now()) / 1000);
  return q.pausedLeft != null ? q.pausedLeft : (q.timeLimit || 0);
}

/* ---------- File & Image Helpers ---------- */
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
      if (f.size > 15e6) throw new Error('PDF is too large (max 15 MB). Split into fewer pages.');
      parts.push({inline_data: {mime_type: 'application/pdf', data: await fileToB64(f)}});
    } else parts.push({inline_data: {mime_type: 'image/jpeg', data: await imageToJpegB64(f)}});
  }
  const r = await gemini({parts, json: true, sys: false, prompt: 'Transcribe the English text from these book pages or document exactly as written. Keep paragraphs, join words split by line-break hyphens, and skip page numbers, running headers and footers. Do not summarise. Return JSON: {"title":"short title for this passage","text":"the full transcribed text"}'});
  if (!r.text) throw new Error('No text could be read. Try a brighter, straighter photo.');
  return r;
}
async function aiFetchUrl(url) {
  const t = await gemini({sys: false, tools: [{url_context: {}}], prompt: `Open this article: ${url}
Return the main article text exactly as written (do not summarise or rewrite). Format: first line "TITLE: <headline>", then a blank line, then the article body with paragraphs. Skip menus, ads, captions and related links. If you cannot access the page or it is behind a paywall, reply exactly: CANNOT_ACCESS`});
  if (/CANNOT_ACCESS/.test(t) && t.length < 200) throw new Error('AI could not open this page (it may be paywalled or require login). Copy the text and use the "Text" tab.');
  const m = t.match(/^\s*TITLE:\s*(.+)\n/);
  return {title: m ? m[1].trim() : url, text: (m ? t.slice(m[0].length) : t).trim()};
}

/* ---------- UI Helpers ---------- */
let toastT;
function toast(m) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); } el.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 2900); }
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
const catName = c => CATS[c] || (c === 'read' ? 'Reading' : c === 'listen' ? 'Listening' : c === 'vocab' ? 'Vocabulary' : c === 'punct' ? 'Punctuation' : 'Other');

function busyHtml() {
  if (!V.busy) return '';
  const sec = V.busyAt ? Math.max(0, Math.floor((Date.now() - V.busyAt) / 1000)) : 0;
  return `<div class="busy">
    <div class="busy-left"><span>${esc(V.busy)}</span><span class="busy-sec" id="busy-sec">${sec}s</span></div>
    <button type="button" class="btn ghost sm" data-a="ai-cancel">Cancel</button>
  </div>`;
}

function errHtml() {
  if (!V.error) return '';
  const showModelHint = /too long|quota|not found|busy/i.test(V.error) && V.tab !== 'set';
  return `<div class="err">
    <span>${esc(V.error)}</span>
    <div class="err-acts">
      ${V.lastRun ? '<button type="button" class="btn line sm" data-a="ai-retry">↻ Try again</button>' : ''}
      ${showModelHint ? '<button type="button" class="btn ghost sm" data-a="go-set">Switch model</button>' : ''}
    </div>
  </div>`;
}

const needKey = msg => SET.key ? '' : `<div class="card warn"><b>AI features are turned off</b><p class="r">${esc(msg || 'Add a Gemini API key in Settings to unlock AI features.')}</p><div class="row" style="margin-top:10px"><button class="btn ghost sm" data-a="go-set" style="flex:0 0 auto">Open Settings →</button></div></div>`;

const ICON = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/></svg>',
  read: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h6a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h7z"/></svg>',
  write: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>',
  log: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>'
};
const POS_OPTIONS = ['', 'verb', 'noun', 'adjective', 'adverb', 'phrase / idiom', 'collocation', 'preposition'];
function speakWord(word) {
  if (!('speechSynthesis' in window)) return toast('Pronunciation audio is not supported in this browser.');
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(word || ''));
    u.lang = 'en-US'; u.rate = 0.92;
    window.speechSynthesis.speak(u);
  } catch { toast('Could not play pronunciation.'); }
}
const TABS = [['home', 'Home'], ['read', 'Reading'], ['write', 'Write'], ['log', 'Notes']];
const header = (title, sub, brand, rightHtml = '') => `<div class="head"><div class="head-title">${brand ? '<img src="icon-180.png" alt="English Coach" class="brand-ico mob-only">' : ''}<div class="${brand ? 'head-text' : ''}"><h1>${esc(title)}</h1>${sub ? `<p class="sub" style="${brand ? '' : 'margin-bottom:0'}">${esc(sub)}</p>` : ''}</div></div><div class="head-actions">${rightHtml}<button class="icon mob-only" data-a="go-set" aria-label="Settings">${ICON.gear}</button></div></div>`;
const backBtn = label => `<button class="back" data-a="back">‹ ${esc(label || 'Back')}</button>`;

function isInErrorLog(it) {
  const ctx = (it.s || it.q || '').slice(0, 120);
  return S.log.some(l => l.fromQuizId === it.id || (ctx && l.ctx && l.ctx.slice(0, 120) === ctx));
}

/* ---------- Quiz Engine & High-Salience Review UI ---------- */
function psgHtml(ps, title, open) {
  const paras = [];
  String(ps).split('\n').forEach((l, i) => {
    const n = i + 1, t = l.trim(), mark = n % 5 === 0 ? `<sup class="lnm">${n}</sup>` : '';
    if (/^\s{2}/.test(l) || !paras.length) paras.push('');
    const k = paras.length - 1, prev = paras[k];
    paras[k] = prev + (prev && !/-$/.test(prev) ? ' ' : '') + mark + esc(t);
  });
  return `<details class="psg" ${open ? 'open' : ''} data-ps="1"><summary>${esc(title || 'Passage')}</summary><div class="psl">${paras.map(x => `<p>${x}</p>`).join('')}<p class="note" style="margin:6px 0 0">Small numbers indicate line numbers in the book.</p></div></details>`;
}

function trHtml(t, title, open) {
  return `<details class="psg tr" ${open ? 'open' : ''}><summary>${esc(title)}</summary><div class="psl">${String(t).split('\n').map(l => { const m = l.match(/^(Man|Woman|Narrator): ?(.*)$/); return m ? `<p><b class="spk">${esc(m[1])}</b> ${esc(m[2])}</p>` : `<p>${esc(l)}</p>`; }).join('')}<p class="note" style="margin:6px 0 0">Transcript from the scanned book; small typos are possible.</p></div></details>`;
}

function quizHtml(kind, opts = {}) {
  const q = S.quizzes[kind];
  if (!q) return '';
  if (q.done) return resultsHtml(q, opts);
  const it = q.items[q.idx], a = q.ans[q.idx];
  const answered = q.ans.filter(isDone).length;
  const flagged = !!(q.flags && q.flags[q.idx]);
  const L = ['A', 'B', 'C', 'D'];
  const qNum = String(q.idx + 1).padStart(2, '0');
  const mockBar = q.isMock ? (() => {
    const left = mockLeft(q);
    const tCls = left <= 30 ? 'up' : left <= 120 ? 'warn' : '';
    return `<div class="qnav"><span><b>Question #${qNum}</b> of ${q.items.length} · ${answered} answered</span><span class="timer ${tCls}" id="mock-timer">${fmtClock(left)}</span></div>`;
  })() : `<div class="qnav"><span>Question #${qNum} of ${q.items.length}</span><span>${answered}/${q.items.length} answered</span></div>`;

  const navStrip = `<div class="dots">${q.items.map((_, i) => {
    const cls = ['dot-btn'];
    if (i === q.idx) cls.push('c');
    else if (q.flags && q.flags[i]) cls.push('f');
    else if (isDone(q.ans[i])) cls.push('a');
    return `<button type="button" class="${cls.join(' ')}" data-a="q-jump" data-k="${kind}" data-v="${i}" aria-label="Question ${i + 1}">${i + 1}</button>`;
  }).join('')}</div>`;

  const flagControl = q.isMock ? `<button type="button" class="flag-btn" aria-pressed="${flagged}" data-a="q-flag" data-k="${kind}">⚑ ${flagged ? 'Flagged' : 'Flag for review'}</button>` : '';
  const body = it.t === 'mc' && it.cat === 'listen' ? `<div class="meta-row" style="margin-top:0;margin-bottom:6px"><span class="note">${it.n ? 'Book No. ' + esc(it.n) + ' · ' : ''}Listening ${esc(it.rt || '')} · Play the audio, then choose</span>${flagControl}</div>
    <p class="sent">🎧 ${it.tk != null ? 'Question' : 'Conversation'} no. ${esc(it.n || q.idx + 1)}</p>
    <div class="opts">${it.o.map((o, k) => `<button aria-pressed="${a.c === k}" data-a="q-c" data-k="${kind}" data-v="${k}"><b>${L[k]}</b> ${esc(o)}</button>`).join('')}</div>
    ${it.tt || it.tr ? `<div style="margin-top:12px">${it.tt ? trHtml(it.tt, 'Transcript: ' + (it.ttt || 'talk') + ' (if no audio yet)', false) : ''}${it.tk == null && it.tr ? trHtml(it.tr, 'Transcript (if no audio yet)', false) : ''}</div>` : ''}`
    : it.t === 'mc' ? `${it.ps ? psgHtml(it.ps, it.pt, V.tmp.psClosed !== true) : ''}
    <div class="meta-row" style="margin-top:0;margin-bottom:6px"><span class="note">${it.n ? 'Book No. ' + esc(it.n) + ' · ' : ''}${it.ps ? 'Reading comprehension' : 'Sentence completion'}</span>${flagControl}</div>
    <p class="sent">${esc(it.q).replace(/_{2,}/g, '<span class="blank">_______</span>')}</p>
    <div class="opts">${it.o.map((o, k) => `<button aria-pressed="${a.c === k}" data-a="q-c" data-k="${kind}" data-v="${k}"><b>${L[k]}</b> ${esc(o)}</button>`).join('')}</div>`
    : it.t === 'we' ? `<div class="meta-row" style="margin-top:0;margin-bottom:6px"><span class="note">${it.n ? 'Book No. ' + esc(it.n) + ' · ' : ''}Which underlined part must be changed?</span>${flagControl}</div>
    <p class="sent">${weHtml(it.s, L[a.c])}</p>
    <div class="opts four">${L.map((l, k) => `<button aria-pressed="${a.c === k}" data-a="q-c" data-k="${kind}" data-v="${k}"><b>${l}</b></button>`).join('')}</div>` : null;

  const isLast = q.idx === q.items.length - 1;
  const finishBtn = q.isMock
    ? `<button class="btn" data-a="q-finish" data-k="${kind}">Submit Exam</button>`
    : `<button class="btn" data-a="q-finish" data-k="${kind}" ${answered < q.items.length ? 'disabled' : ''}>Finish & review</button>`;

  return `<div data-active-quiz="${kind}">
  ${mockBar}${navStrip}
  ${body ? `<div class="card">${body}</div>` : `<div class="card">
    <div class="meta-row" style="margin-top:0;margin-bottom:6px"><span class="note">Spot & fix · Is this sentence correct?</span>${flagControl}</div>
    <p class="sent">${esc(it.s)}</p>
    <div class="judge">
      <button class="y" aria-pressed="${a.j === 'ok'}" data-a="q-j" data-k="${kind}" data-v="ok">✓ Correct</button>
      <button class="n" aria-pressed="${a.j === 'bad'}" data-a="q-j" data-k="${kind}" data-v="bad">✗ Has an error</button>
    </div>
    ${a.j === 'bad' ? `<label class="f"><span>Fix the sentence (change only the incorrect part):</span><span class="kb-hint"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> next</span></label><textarea data-in="q-t" data-k="${kind}" rows="3" autocapitalize="sentences" spellcheck="false" style="min-height:90px">${esc(a.t)}</textarea>` : ''}
  </div>`}
  <div class="row">
    <button class="btn ghost" data-a="q-prev" data-k="${kind}" ${q.idx === 0 ? 'disabled' : ''}>‹ Previous</button>
    ${!isLast ? `<button class="btn" data-a="q-next" data-k="${kind}">Next ›</button>` : finishBtn}
  </div>
  ${q.isMock && !isLast ? `<div class="row"><button class="btn line sm" data-a="q-finish" data-k="${kind}">Submit Exam (${answered}/${q.items.length} answered)</button></div>` : ''}
  ${!q.isMock && isLast && answered < q.items.length ? `<p class="note" style="margin-top:8px">${q.items.length - answered} question(s) still unanswered.</p>` : ''}
  <div class="meta-row" style="margin-top:12px">
    <span class="note">Answers and word-level diffs are shown once you submit.</span>
    <span class="note kb-hint">Shortcuts: ${it.t ? '<kbd>A</kbd>–<kbd>D</kbd> pick · ' : ''}<kbd>←</kbd> <kbd>→</kbd> navigate</span>
  </div>
  </div>`;
}

function resultsHtml(q, opts) {
  const p = pending(q);
  const ok = q.graded.filter(g => g.ok === true).length;
  const bad = q.graded.filter(g => g.ok === false).length;
  const pendN = p.length;
  const total = q.items.length;
  const spot = q.graded.filter(g => g.spot).length;
  const flagCount = q.flags ? Object.values(q.flags).filter(Boolean).length : 0;
  const L = ['A', 'B', 'C', 'D'];
  const allMC = q.items.every(it => it.t);
  const hasMissed = bad > 0;

  const jumpMap = q.items.map((_, i) => {
    const g = q.graded[i];
    const cls = g.ok === null ? 'pend' : g.ok ? 'ok' : 'bad';
    return `<button type="button" class="jmp ${cls}" data-a="rev-jump" data-i="${i}" aria-label="Jump to question ${i + 1}">${i + 1}</button>`;
  }).join('');

  const rows = q.items.map((it, i) => {
    const g = q.graded[i], a = q.ans[i];
    const cls = g.ok === null ? 'pend' : g.ok ? 'ok' : 'bad';
    const numBadge = `<span class="qnum">#${String(i + 1).padStart(2, '0')}</span>`;
    const statusChip = g.ok === null ? '<span class="chip warn">Needs check</span>' : g.ok ? '<span class="chip ok">✓ Correct</span>' : '<span class="chip bad">✗ Missed</span>';
    const flagChip = q.flags && q.flags[i] ? '<span class="chip warn">⚑ Flagged</span>' : '';
    const bookNote = it.n ? `<span class="note">Book #${esc(it.n)}</span>` : '';
    const head = `<div class="res-head"><div class="res-left">${numBadge}${statusChip}<span class="chip">${esc(catName(it.cat))}</span>${flagChip}</div>${bookNote}</div>`;
    const saved = isInErrorLog(it);
    const saveBtn = g.ok === false ? `<button type="button" class="btn ${saved ? 'saved' : 'line'} sm" data-a="rev-save" data-k="${q.kind}" data-i="${i}" ${saved ? 'disabled' : ''}>${saved ? '✓ Saved to Error Log' : '+ Save to Error Log'}</button>` : '';

    if (it.t === 'mc') {
      const pass = (it.ps && (i === 0 || q.items[i - 1].ps !== it.ps) ? psgHtml(it.ps, it.pt, false) : '') + (it.tt && (i === 0 || q.items[i - 1].tt !== it.tt) ? trHtml(it.tt, 'Transcript: ' + (it.ttt || 'talk'), false) : '');
      const promptHtml = it.q
        ? esc(it.q).replace(/_{2,}/g, `<ins class="wd-ins">${esc(it.o[it.a])}</ins>`)
        : `🎧 ${it.tk != null ? 'Question' : 'Conversation'} no. ${esc(it.n || i + 1)}`;
      return `${pass}<div class="res ${cls}" id="rev-q-${i}">${head}
        <div class="diff-box">${promptHtml}</div>
        <div class="cmp-grid ${g.ok ? '' : 'two'}">
          <div class="cmp ${g.ok ? 'you-ok' : 'you'}"><small>Your answer</small>${a.c == null ? 'Unanswered' : `<b>${L[a.c]}</b> · ${esc(it.o[a.c])}`}</div>
          ${g.ok ? '' : `<div class="cmp key"><small>Correct answer</small><b>${L[it.a]}</b> · ${esc(it.o[it.a])}</div>`}
        </div>
        ${it.why ? `<div class="why-box"><b>Why:</b> ${esc(it.why)}</div>` : ''}
        ${it.tk == null && it.tr ? trHtml(it.tr, 'Transcript', false) : ''}
        ${saveBtn ? `<div class="res-foot">${saveBtn}</div>` : ''}
      </div>`;
    }

    if (it.t === 'we') {
      return `<div class="res ${cls}" id="rev-q-${i}">${head}
        <div class="diff-box">${weHtml(it.s, L[a.c], L[it.a])}</div>
        <div class="cmp-grid ${g.ok ? '' : 'two'}">
          <div class="cmp ${g.ok ? 'you-ok' : 'you'}"><small>Your pick</small>${a.c == null ? 'Unanswered' : `Part <b>${L[a.c]}</b>`}</div>
          ${g.ok ? '' : `<div class="cmp key"><small>Error & fix</small>Part <b>${L[it.a]}</b>${it.fix ? ` → <b>${esc(it.fix)}</b>` : ''}</div>`}
        </div>
        ${it.why ? `<div class="why-box"><b>Why:</b> ${esc(it.why)}</div>` : ''}
        ${saveBtn ? `<div class="res-foot">${saveBtn}</div>` : ''}
      </div>`;
    }

    const hasErr = !!it.fix;
    const diffHtml = hasErr
      ? wordDiffHtml(it.s, it.fix[0])
      : `${esc(it.s)} <span class="chip ok" style="margin-left:6px">No error</span>`;
    const userTxt = a.j == null
      ? 'Unanswered'
      : (hasErr
        ? (a.j === 'bad' ? esc(a.t) : 'Marked "Correct" (sentence had an error)')
        : (a.j === 'ok' ? 'Marked "Correct"' : `Marked "Has an error": ${esc(a.t)}`));
    const keyTxt = hasErr ? esc(it.fix[0]) : 'Sentence is already grammatically correct.';
    const selfBtns = g.ok === null && !V.busy ? `<button class="btn line sm" data-a="q-self" data-k="${q.kind}" data-i="${i}" data-v="1">✓ My fix is right</button><button class="btn line sm" data-a="q-self" data-k="${q.kind}" data-i="${i}" data-v="0">✗ My fix is wrong</button>` : '';

    return `<div class="res ${cls}" id="rev-q-${i}">${head}
      <div class="diff-box">${diffHtml}</div>
      <div class="cmp-grid ${g.ok ? '' : 'two'}">
        <div class="cmp ${g.ok ? 'you-ok' : 'you'}"><small>Your response</small>${userTxt}</div>
        ${g.ok ? '' : `<div class="cmp key"><small>Correct version</small>${keyTxt}</div>`}
      </div>
      ${it.why ? `<div class="why-box"><b>Why:</b> ${esc(it.why)}${g.comment ? `<br><span class="note" style="color:var(--ink)">💬 ${esc(g.comment)}</span>` : ''}</div>` : (g.comment ? `<div class="why-box">💬 ${esc(g.comment)}</div>` : '')}
      ${(selfBtns || saveBtn) ? `<div class="res-foot">${selfBtns}${saveBtn}</div>` : ''}
    </div>`;
  }).join('');

  const redemptionBtn = hasMissed ? `<button type="button" class="btn wide" data-a="rev-retry" data-k="${q.kind}">↻ Redemption Round — Retry ${bad} missed</button>` : '';

  return `
  <div class="rev-hero">
    <div class="rev-top">
      <div>
        <div class="note" style="margin-bottom:4px">${q.autoSubmitted ? 'Time expired · Auto-submitted' : q.isMock ? 'Exam Review' : q.kind === 'redemption' ? 'Redemption Round Review' : 'Answer Review'}</div>
        <div class="rev-score">${ok}<span>/ ${total} correct</span></div>
      </div>
      <div class="rev-pct">${pct(ok, total)}%</div>
    </div>
    <div class="split-bar" aria-label="Accuracy split">
      ${ok ? `<div class="sg-ok" style="width:${ok / total * 100}%"></div>` : ''}
      ${bad ? `<div class="sg-bad" style="width:${bad / total * 100}%"></div>` : ''}
      ${pendN ? `<div class="sg-pend" style="width:${pendN / total * 100}%"></div>` : ''}
    </div>
    <div class="rev-stats">
      ${!allMC ? `<span>Error spotting: <b>${spot}/${total}</b></span>` : ''}
      ${q.isMock && q.timeUsed != null ? `<span>Time used: <b>${fmtClock(q.timeUsed)}</b></span>` : ''}
      ${flagCount ? `<span>Flagged: <b>${flagCount}</b></span>` : ''}
      ${pendN ? `<span>Needs check: <b>${pendN}</b></span>` : ''}
    </div>
    ${redemptionBtn ? `<div style="margin-bottom:10px">${redemptionBtn}</div>` : ''}
    ${opts.after || ''}
    <div class="rev-map-lbl">Jump to question (all ${total} shown)</div>
    <div class="rev-map">${jumpMap}</div>
  </div>
  ${busyHtml()}${errHtml()}
  ${p.length && !SET.key && !V.busy ? '<p class="note">Some corrections differ from the answer key. Compare them and self-grade below (with an API key, AI grades them automatically).</p>' : ''}
  ${rows}
  ${redemptionBtn ? `<div class="row" style="margin-top:16px">${redemptionBtn}</div>` : ''}`;
}

function viewQuizPage() {
  const titles = {
    diag: 'Diagnostic Assessment',
    check: 'Progress Check',
    extra_bank: 'Weakest Categories Drill',
    extra_ai: 'AI Custom Practice',
    mock: 'Timed Mock Test',
    redemption: 'Redemption Round'
  };
  const subs = {
    mock: 'Mixed C1 exam format with live countdown timer.',
    redemption: 'Retrying only the questions you missed — lock in the fixes.'
  };
  return `<div class="shell focus">${backBtn('Home')}<h1 style="font-size:26px">${titles[V.view.k] || 'Practice'}</h1><p class="sub">${subs[V.view.k] || 'Decide if each sentence is correct; if not, fix the error.'}</p>${quizHtml(V.view.k, {after: V.view.k === 'diag' ? diagAfter() : ''})}</div>`;
}

function viewMockSetup() {
  const len = V.tmp.mockLen || 10;
  const presets = [
    [6, 8, 'Quick', '6 mixed Qs · 8 min'],
    [10, 12, 'Standard', '10 mixed Qs · 12 min'],
    [15, 18, 'Full Drill', '15 mixed Qs · 18 min']
  ];
  return `<div class="shell focus">${backBtn('Home')}<h1 style="font-size:26px">Timed Mock Test</h1>
  <p class="sub">Simulate exam pressure with mixed C1 question formats, question flagging, and a live countdown timer.</p>
  <div class="card">
    <h3>Choose exam length</h3>
    <p class="r">Combines Sentence Completion, Underlined Error ID, and Spot & Fix sentences${BOOKS.length ? ' (plus items from your imported books)' : ''}.</p>
    <div class="mock-grid">
      ${presets.map(([n, m, label, sub]) => `<button type="button" class="mock-opt" aria-pressed="${len === n}" data-a="mock-len" data-v="${n}"><b>${label}</b><small>${sub}</small></button>`).join('')}
    </div>
    <div class="row"><button class="btn wide" data-a="mock-start">Start Mock Test →</button></div>
  </div>
  <div class="card soft">
    <h3 style="margin-bottom:4px">Exam rules</h3>
    <ul class="r" style="margin:0;padding-left:18px">
      <li>No feedback until you submit — just like the real test.</li>
      <li>Use <b>Flag for review</b> and the number bar to revisit tricky items.</li>
      <li>When time reaches 00:00, your exam auto-submits into the full Spot-the-Error Review.</li>
    </ul>
  </div></div>`;
}

/* ---------- Screen: Home (Option B — Decluttered 2-Column Dashboard) ---------- */
function renderCatRow(c) {
  const a = catAccuracy(c, 30);
  const p = pct(a.ok, a.n);
  const tone = !a.n ? '' : p === 0 ? 'zero' : p < 60 ? 'low' : p >= 80 ? 'good' : '';
  return `<div class="bar"><div class="bar-top"><span class="bar-name">${esc(CATS[c])}</span><span class="bar-val ${tone === 'zero' ? 'zero' : tone === 'good' ? 'good' : ''}">${a.n ? `${p}% (${a.n} Qs)` : 'Not tried'}</span></div><span class="t"><i class="${tone}" style="width:${a.n ? p : 0}%"></i></span></div>`;
}

function viewHome() {
  if (V.view && V.view.t === 'check') return viewQuizPage();
  if (V.view && V.view.t === 'mock-setup') return viewMockSetup();
  const pl = planInfo();
  const ses = S.session && S.session.date === today() ? S.session : null;
  if (ses && !ses.finished && !V.hideSes) return viewSession(ses);
  const paused = ses && !ses.finished;
  const dayRec = S.days[today()];
  const sesDone = !!(dayRec && dayRec.done);
  const activeToday = !!dayRec;
  const diagQ = S.quizzes.diag;
  const mockQ = S.quizzes.mock;
  const mockPaused = mockQ && mockQ.isMock && !mockQ.done;
  const phaseLabel = pl.phase === 1 ? `Week ${pl.week} of 4 · Core accuracy` : `Phase 2 · Week ${pl.week}`;
  const statusText = sesDone ? '✓ 15-min session done' : activeToday ? '✓ Practised today' : 'Not practised yet today';

  const heroBlock = !S.diagResult ? `
    <div class="hero">
      <div class="hero-top"><small>First step · 20 B2–C1 sentences</small><span class="badge">🔥 ${streak()} day streak</span></div>
      <div class="big">Start with the diagnostic</div>
      <p class="hd">Judge each sentence and fix any errors. Your results automatically prioritise your 4-week study plan.</p>
      <button class="btn" data-a="diag-start">${diagQ && !diagQ.done ? 'Resume diagnostic' : 'Start diagnostic'}</button>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="chip">${phaseLabel}</span>
        <span class="note">${statusText}</span>
      </div>
      <h3 style="margin-top:8px">Today's focus: ${esc(CATS[pl.cat])}</h3>
      <p class="r">4-step daily drill (15 min): grammar review, error spotting, sentence production, and self-correction.</p>
      <div class="row"><button class="btn line sm" data-a="${paused ? 'ses-resume' : 'ses-start'}" style="flex:0 0 auto">${paused ? `Resume session (step ${ses.step + 1}/4)` : 'Start 15-min session'}</button></div>
    </div>` : `
    <div class="hero">
      <div class="hero-top"><small>${phaseLabel}</small><span class="badge">🔥 ${streak()} day streak</span></div>
      <div class="big">Today's focus: ${esc(CATS[pl.cat])}</div>
      ${paused ? `<button class="btn" data-a="ses-resume">Resume session (step ${ses.step + 1} of 4)</button>` : `<button class="btn" data-a="ses-start">${sesDone ? 'Practise again (15 min)' : 'Start 15-min session'}</button>`}
      <div class="meta"><span>${statusText}</span></div>
    </div>`;

  const days = Object.keys(S.days).length;
  const total = S.hist.length, ok = S.hist.filter(h => h.ok).length;
  const cal = [];
  const todayStr = today();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const rec = S.days[k];
    const cls = [rec ? (rec.done ? 'd' : 'a') : '', k === todayStr ? 'now' : ''].filter(Boolean).join(' ');
    cal.push(`<i class="${cls}" title="${fmtDate(k)}" aria-label="${fmtDate(k)}">${d.getDate()}</i>`);
  }

  const dr = S.diagResult, order = S.weekOrder || WEEKS;
  const ranking = dr ? CAT_KEYS.filter(c => dr.by[c]).sort((a, b) => dr.by[a].ok / dr.by[a].n - dr.by[b].ok / dr.by[b].n) : [];
  const topLog = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 2);

  const showAll = !!V.tmp.showAllCats;
  const orderedCats = showAll ? CAT_KEYS : weakestCats().slice(0, 3);

  return `<div class="shell">${header('Home', fmtTodayFull(), true)}
  <div class="home-grid">
    <div class="home-col-main">
      ${heroBlock}
      ${busyHtml()}${errHtml()}

      <h2>Quick practice</h2>
      <div class="quick-grid">
        <div class="card tap" role="button" tabindex="0" data-a="${mockPaused ? 'mock-resume' : 'mock-open'}">
          <div class="tap-body" style="width:100%">
            <div class="q-top"><span class="chip" style="margin:0">Exam sim</span><span class="chev" aria-hidden="true">›</span></div>
            <h3 style="margin-top:8px">${mockPaused ? 'Resume Mock Test' : 'Timed Mock Test'}</h3>
            <p class="r">${mockPaused ? `${fmtClock(mockLeft(mockQ))} left · Q${mockQ.idx + 1}/${mockQ.items.length}` : 'Mixed C1 formats & countdown timer'}</p>
          </div>
        </div>
        <div class="card tap" role="button" tabindex="0" data-a="extra-bank">
          <div class="tap-body" style="width:100%">
            <div class="q-top"><span class="chip" style="margin:0">Offline · 5 Qs</span><span class="chev" aria-hidden="true">›</span></div>
            <h3 style="margin-top:8px">Weakest areas</h3>
            <p class="r">${esc(weakestCats().slice(0, 2).map(c => CATS[c]).join(' & '))}</p>
          </div>
        </div>
        <div class="card tap ${SET.key ? '' : 'locked'}" role="button" tabindex="0" data-a="extra-ai">
          <div class="tap-body" style="width:100%">
            <div class="q-top"><span class="chip ${SET.key ? '' : 'warn'}" style="margin:0">${SET.key ? 'AI · 5 Qs' : 'API key needed'}</span><span class="chev" aria-hidden="true">›</span></div>
            <h3 style="margin-top:8px">AI error drill</h3>
            <p class="r">Generated from your error log patterns</p>
          </div>
        </div>
      </div>

      <h2>Roadmap & checks</h2>
      <details class="card fold" data-plan-fold="1" ${V.tmp.planOpen ? 'open' : ''}>
        <summary>
          <div class="fold-sum-l">
            <span>4-week study plan & diagnostic</span>
            <span class="chip" style="margin:0">${pl.phase === 1 ? `Week ${pl.week}/4` : 'Phase 2'}</span>
            ${dr ? `<span class="chip ok" style="margin:0">Diag ${dr.total}/${dr.n}</span>` : ''}
          </div>
          <span class="fold-caret" aria-hidden="true">▾</span>
        </summary>
        <div class="fold-body">
          <div style="margin-top:12px">
            ${order.map((p, i) => `<div style="padding:5px 0;font-size:14.5px;${pl.phase === 1 && pl.week === i + 1 ? 'font-weight:700;color:var(--acc)' : ''}">Week ${i + 1}: ${p.map(c => esc(CATS[c])).join(' + ')}${pl.phase === 1 && pl.week === i + 1 ? ' ← current' : ''}</div>`).join('')}
            <div style="padding:5px 0;font-size:14.5px;${pl.phase === 2 ? 'font-weight:700;color:var(--acc)' : ''}">Next: Phase 2 Advanced (complex constructions + weakest areas, reading, IELTS)</div>
            <p class="note" style="margin:6px 0 0">Started ${esc(fmtDate(S.start))}. ${S.weekOrder ? 'Ordered by your diagnostic.' : 'Updates automatically once diagnostic is completed.'}</p>
          </div>
          ${dr ? `<hr class="sep">
            <div>
              <b>Last diagnostic: ${dr.total}/${dr.n} correct</b> <span class="note">· ${esc(fmtDate(dr.date))} · error spotting ${dr.spot}/${dr.n}</span>
              <p class="r" style="margin:6px 0 4px">Priority order (weakest first):</p>
              <ol style="margin:0;padding-left:20px;font-size:14px">${ranking.map(c => `<li>${esc(CATS[c])} (${dr.by[c].ok}/${dr.by[c].n})</li>`).join('')}</ol>
              ${dr.ai ? `<div class="lesson" style="margin-top:10px">${md(dr.ai)}</div>` : SET.key ? `<div class="row"><button class="btn line sm" data-a="diag-ai" ${V.busy ? 'disabled' : ''} style="flex:0 0 auto">Run AI analysis</button></div>` : ''}
            </div>` : ''}
          <hr class="sep">
          <div class="row" style="margin-top:0">
            <button class="btn ghost sm" data-a="check-start">Progress check (20 random Qs)</button>
            ${dr ? '<button class="btn ghost sm" data-a="diag-start">Retake diagnostic</button>' : ''}
            <button class="btn line sm" data-a="plan-reset" style="flex:0 0 auto">Restart plan</button>
          </div>
        </div>
      </details>
    </div>

    <aside class="home-col-side">
      <div class="sec-head"><h2>Your progress</h2></div>
      <div class="stat">
        <div><b>${streak()}</b><span>day streak</span></div>
        <div><b>${days}</b><span>active days</span></div>
        <div><b>${total ? pct(ok, total) + '%' : '–'}</b><span>accuracy (${total} Qs)</span></div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px">
          <b>Last 14 days</b>
          <span class="note" style="font-size:12px">${activeToday ? 'Active today' : 'No activity yet'}</span>
        </div>
        <div class="cal">${cal.join('')}</div>
        <div class="cal-leg"><span><em class="d"></em> 15-min session</span><span><em class="a"></em> Quiz / writing</span><span><em></em> None</span></div>
      </div>

      <div class="sec-head">
        <h2>${showAll ? 'All 8 categories' : 'Top 3 focus areas'}</h2>
        <span class="note" style="font-size:12px">Last 30 Qs</span>
      </div>
      <div class="card">
        ${orderedCats.map(renderCatRow).join('')}
        <button type="button" class="cat-toggle" data-a="toggle-cats">${showAll ? 'Show top 3 focus areas ▴' : 'Show all 8 categories ▾'}</button>
      </div>

      ${topLog.length ? `<div class="sec-head"><h2>Recurring mistakes</h2><button type="button" class="link-btn" data-a="tab" data-v="log">View all (${S.log.length}) →</button></div>
      <div class="card">${topLog.map(l => `<div class="mini-err"><div><span class="chip bad">×${l.n}</span> <b style="font-size:14.5px">${esc(l.pattern)}</b></div><p class="r" style="margin:3px 0 0"><span style="color:var(--bad)">✗ ${esc(l.wrong)}</span> → <b class="fx">✓ ${esc(l.right)}</b></p></div>`).join('')}</div>` : ''}
    </aside>
  </div></div>`;
}

/* ---------- Daily 15-min Session ---------- */
function stepLeft(s) {
  const base = (s.elapsed && s.elapsed[s.step]) || 0;
  const ref = s.resumedAt || s.stepAt;
  const runSec = ref ? Math.floor((Date.now() - ref) / 1000) : 0;
  return STEP_SEC[s.step] - (base + runSec);
}
function conceptPeekHtml(s) {
  const c = CONCEPTS[s.cat][s.ci % CONCEPTS[s.cat].length];
  return `<details class="psg"><summary>Peek at rule: ${esc(c.t)}</summary><div class="psl"><p class="no-ind">${esc(c.rule)}</p><div class="ex">${c.ex.map(e => `<div>${e[0] ? '<b class="fx">✓</b>' : '<b style="color:var(--bad)">✗</b>'} ${esc(e[1])}</div>`).join('')}</div><p class="note">💡 ${esc(c.tip)}</p></div></details>`;
}

function viewSession(s) {
  const step = s.step;
  const left = stepLeft(s);
  const timer = `<span class="timer ${left < 0 ? 'up' : ''}" id="timer">${fmtT(left)}</span>`;
  let body = '';
  if (step === 0) {
    const c = CONCEPTS[s.cat][s.ci % CONCEPTS[s.cat].length];
    body = `<div class="card"><span class="chip">${esc(CATS[s.cat])}</span><h3 style="margin-top:8px">${esc(c.t)}</h3>
      <p style="margin-top:8px">${esc(c.rule)}</p>
      <div class="ex">${c.ex.map(e => `<div>${e[0] ? '<b class="fx">✓</b>' : '<b style="color:var(--bad)">✗</b>'} ${esc(e[1])}</div>`).join('')}</div>
      <p class="r">💡 ${esc(c.tip)}</p></div>
      ${s.lesson ? `<div class="card lesson"><span class="chip">AI Explanation</span><div style="margin-top:8px">${md(s.lesson)}</div></div>` : SET.key ? `<button class="btn ghost wide" data-a="ses-lesson">Explain with my real mistakes (AI)</button>` : ''}
      ${busyHtml()}${errHtml()}
      <div class="row"><button class="btn" data-a="ses-next">Continue to error identification ›</button></div>`;
  } else if (step === 1) {
    const q = S.quizzes.daily;
    body = `${!q.done && q.idx === 0 && !q.ans.some(a => a.j) && SET.key ? `<button class="btn line wide" data-a="ses-aiq" style="margin-bottom:12px">Swap with 5 fresh AI questions</button>` : ''}
      ${!q.done ? busyHtml() + errHtml() : ''}
      ${quizHtml('daily', {after: '<button class="btn wide" data-a="ses-next" style="margin-top:10px">Continue to sentence production ›</button>'})}`;
  } else if (step === 2) {
    body = `${conceptPeekHtml(s)}
      <div class="card"><p>Write <b>3 original sentences</b> using:</p><p><b>${esc(TARGETS[s.cat])}</b></p><p class="r">Pick topics you enjoy (AI, business, research, sustainability). Do not check a dictionary or AI yet.</p></div>
      ${[0, 1, 2].map(i => `<label class="f">Sentence ${i + 1}</label><textarea data-in="ses-sent" data-i="${i}" rows="2" style="min-height:76px" spellcheck="false" autocapitalize="sentences">${esc(s.sents[i])}</textarea>`).join('')}
      <div class="row"><button class="btn" data-a="ses-next">Continue to self-correction ›</button></div>`;
  } else if (step === 3) {
    const cats = ['Is an auxiliary (has/have/is/does) present where needed?', 'Do subject and verb agree (singular/plural)?', 'Is the verb pattern right (to + verb vs -ing)?', 'Is the preposition the right collocation?', 'Is the word form accurate (noun/adj/adv)?', 'Does every singular countable noun have an article/determiner?'];
    body = `${!s.fb ? `${conceptPeekHtml(s)}<div class="card"><p><b>Review your sentences before requesting feedback.</b> Edit directly in the boxes if you spot an issue.</p><ul class="r" style="padding-left:20px;margin:6px 0 0">${cats.map(c => `<li>${c}</li>`).join('')}</ul></div>
      ${[0, 1, 2].map(i => `<label class="f">Sentence ${i + 1}</label><textarea data-in="ses-sent" data-i="${i}" rows="2" style="min-height:76px" spellcheck="false">${esc(s.sents[i])}</textarea>`).join('')}
      ${busyHtml()}${errHtml()}
      ${SET.key ? `<div class="row"><button class="btn" data-a="ses-fb" ${V.busy ? 'disabled' : ''}>Get AI feedback</button></div>` : `<p class="note" style="margin-top:10px">Without an API key, automatic feedback is off. Use the checklist above to self-check.</p><div class="row"><button class="btn" data-a="ses-end">Complete session</button></div>`}`
      : `${fbHtml(s.fb)}<div class="row"><button class="btn" data-a="ses-end">Finish for today</button></div>`}`;
  }
  return `<div class="shell focus">${backBtn('Save & exit')}
  <div class="head"><div><div class="note">Step ${step + 1} of 4 · ${esc(CATS[s.cat])}</div><h1 style="font-size:25px">${STEP_NAME[step]}</h1></div>${timer}</div>
  <div class="steps">${[0, 1, 2, 3].map(i => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
  ${body}</div>`;
}

function fbHtml(fb) {
  return `${fb.items.map(it => {
    const g = it.issues.filter(x => x.kind === 'grammar'), st = it.issues.filter(x => x.kind !== 'grammar');
    return `<div class="card">
      <div>${it.ok ? '<span class="chip ok">Grammar looks solid</span>' : `<span class="chip bad">${g.length} grammar issue(s)</span>`}${st.length ? `<span class="chip sty">${st.length} style tip(s)</span>` : ''}</div>
      <p style="margin-top:10px"><span class="note">Your text</span><br>${hl(it.original, g.map(x => x.wrong), 'mark')}</p>
      ${!it.ok ? `<p><span class="note">Corrected</span><br>${hl(it.corrected, g.map(x => x.fix), 'b class="fx"')}</p>` : ''}
      ${g.map(x => `<div class="iss g"><b>${esc(x.wrong)} → ${esc(x.fix)}</b> <span class="chip">${esc(catName(x.cat))}</span><br>${esc(x.why)}</div>`).join('')}
      ${st.map(x => `<div class="iss st"><b>Style tip (optional):</b> ${esc(x.wrong)} → ${esc(x.fix)}<br>${esc(x.why)}</div>`).join('')}
    </div>`;
  }).join('')}
  ${fb.strengths ? `<div class="card"><b>What went well</b><p style="margin:4px 0 0">${esc(fb.strengths)}</p></div>` : ''}
  ${fb.overall ? `<div class="card"><b>Top priority to work on</b><p style="margin:4px 0 0">${esc(fb.overall)}</p></div>` : ''}
  ${fb.logged ? `<p class="note">${fb.logged} grammar mistake(s) added to your Error Log.</p>` : ''}`;
}

/* ---------- Screen: Reading (Practice Books + Saved Articles 2-Col Grid) ---------- */
function viewRead() {
  if (V.view && V.view.t === 'mat') return viewMat();
  if (V.view && V.view.t === 'add') return viewAdd();
  if (V.view && V.view.t === 'book') return viewBook();
  if (V.view && V.view.t === 'bookq') return `<div class="shell focus"><button class="back" data-a="book-back">‹ ${esc((BOOKS.find(b => b.id === V.view.book) || {}).short || 'Book')}</button><h1 style="font-size:24px">${esc(V.view.title)}</h1><p class="sub">${esc(V.view.note || '')}</p>${quizHtml('book', {after: '<button class="btn line wide" data-a="book-back" style="margin-top:10px">Back to practice sets</button>'})}</div>`;
  return `<div class="shell">${header('Reading', 'News articles and book pages for active C1 practice', false, '<button class="btn sm" data-a="mat-add">+ Add reading</button>')}
  ${BOOKS.length ? `<h2 style="margin-top:0">Practice books</h2><div class="cards-grid">${BOOKS.map(b => `<div class="card tap" role="button" tabindex="0" data-a="book-open" data-id="${esc(b.id)}"><div class="tap-body"><span class="chip">Practice book</span><h3 style="margin-top:8px">${esc(b.title)}</h3><p class="r">${b.sets.length} sets · ${b.sets.reduce((n, x) => n + x.items.length, 0)} Qs · ${b.sets.filter(x => S.bookScores && S.bookScores[x.id]).length} completed</p></div><span class="chev" aria-hidden="true">›</span></div>`).join('')}</div>` : ''}
  ${BOOKS.length ? '<h2>Saved articles</h2>' : ''}
  <div>${S.mats.length ? `<div class="cards-grid">${S.mats.slice().reverse().map(m => {
    const words = countWords(m.text);
    const mins = Math.max(1, Math.round(words / 220));
    const srcLabel = m.src === 'link' ? (m.url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : m.src === 'file' ? 'Book / document' : 'Pasted text';
    return `<div class="card tap" role="button" tabindex="0" data-a="mat-open" data-id="${m.id}"><div class="tap-body"><h3>${esc(m.title)}</h3><p class="r">${esc(srcLabel)} · ${words.toLocaleString('en-US')} words (~${mins} min) · ${esc(fmtDate(m.date))}</p></div><span class="chev" aria-hidden="true">›</span></div>`;
  }).join('')}</div>` : '<div class="empty">No readings saved yet. Click <b>+ Add reading</b> to paste a news article or upload a book page.</div>'}</div></div>`;
}

function cdCard(b) {
  const ls = b.sets.filter(x => x.audio && x.cd);
  if (!ls.length) return '';
  const ix = AIDX(), cds = [...new Set(ls.map(x => x.cd))].sort();
  return `<div class="card"><h3>🎧 Listening audio</h3><p class="r">Import a whole CD at once: open the CD folder, select all its tracks, and the app sorts them into the right sets. Stored on this device only.</p>
  <div class="cdg">${cds.map(c => { const st = ls.filter(x => x.cd === c), done = st.filter(x => ix[x.id]).length;
    return `<label class="btn ${done === st.length ? 'saved' : 'line'} sm">${done === st.length ? '✓ ' : ''}CD ${c} <span class="note" style="font-weight:600">${done}/${st.length} sets</span><input class="cd-file" data-cd="${c}" type="file" accept="audio/*,.mp3,.m4a,.wav" multiple style="display:none"></label>`; }).join('')}</div>
  <p class="note" style="margin:8px 0 0">CD 5–7 hold the Complete Tests and Appendix, which are not in the app yet.</p></div>`;
}

function viewBook() {
  const b = BOOKS.find(x => x.id === V.view.id);
  if (!b) { V.view = null; return viewRead(); }
  const sc = S.bookScores || {};
  let lastSec = null;
  let sectionsHtml = '';
  let inGrid = false;
  b.sets.forEach(x => {
    if (x.sec !== lastSec) {
      if (inGrid) sectionsHtml += '</div>';
      sectionsHtml += `<h2>${esc(x.sec || '')}</h2><div class="cards-grid">`;
      inGrid = true;
      lastSec = x.sec;
    }
    const r = sc[x.id];
    sectionsHtml += `<div class="card tap" role="button" tabindex="0" data-a="book-set" data-id="${esc(x.id)}"><div class="tap-body"><h3>${esc(x.title)}</h3><p class="r">${x.items.length} Qs${x.page ? ' · p. ' + esc(x.page) : ''}${r ? ` · last ${r.ok}/${r.n} (${esc(fmtDate(r.d))})` : ''}</p></div><span class="chev" aria-hidden="true">›</span></div>`;
  });
  if (inGrid) sectionsHtml += '</div>';
  return `<div class="shell wide-sub">${backBtn('Reading')}<h1 style="font-size:26px">${esc(b.title)}</h1><p class="sub">Questions from your imported book. Listening uses the book's official answer key; Structure and Reading keys are custom-made, so double-check if anything looks unusual.</p>
  ${cdCard(b)}
  ${sectionsHtml}
  <div class="row" style="margin-top:20px"><button class="btn danger" data-a="book-del" data-id="${esc(b.id)}" style="flex:0 0 auto">Remove book from device</button></div></div>`;
}

function viewAdd() {
  const m = V.tmp.addMode || 'text';
  const prev = V.tmp.extract;
  const wc = countWords(DRF.addText);
  return `<div class="shell focus">${backBtn('Reading')}<h1>Add reading</h1><p class="sub">Choose your source text</p>
  <div class="seg"><button aria-pressed="${m === 'text'}" data-a="add-mode" data-v="text">Text</button><button aria-pressed="${m === 'link'}" data-a="add-mode" data-v="link">Link</button><button aria-pressed="${m === 'file'}" data-a="add-mode" data-v="file">Photo / PDF</button></div>
  ${m === 'text' ? `<p class="note">Copy an article from your browser and paste it below. Drafts autosave if you switch pages.</p>
    <label class="f">Title</label><input id="add-title" data-in="add-title" placeholder="e.g. The AI paradox (WEF)" value="${esc(DRF.addTitle)}">
    <label class="f"><span>Article text</span><button type="button" class="btn ghost sm" data-a="add-paste">Paste clipboard</button></label>
    <textarea id="add-text" data-in="add-text" style="min-height:240px" placeholder="Paste the article text here">${esc(DRF.addText)}</textarea>
    <div class="meta-row"><span class="note" id="add-wc">${wc ? wc.toLocaleString('en-US') + ' words' : 'No text yet'}</span></div>
    <div class="row"><button class="btn" data-a="add-save-text">Save reading</button></div>` : ''}
  ${m === 'link' ? `${needKey('Add a Gemini API key in Settings so AI can extract text directly from public links.')}<p class="note">Paste a public article link. Paywalled or login-protected pages cannot be fetched automatically — use the Text tab for those.</p>
    <label class="f">Article URL</label><input id="add-url" type="url" inputmode="url" placeholder="https://..." value="${esc(V.tmp.url || '')}" ${!SET.key ? 'disabled' : ''}>
    <div class="row"><button class="btn" data-a="add-fetch" ${!SET.key || V.busy ? 'disabled' : ''}>Fetch article</button></div>` : ''}
  ${m === 'file' ? `${needKey('Add a Gemini API key in Settings so AI can transcribe photos of book pages or PDFs.')}<p class="note">Upload photos of book pages (multiple allowed) or a PDF. Only the extracted text is stored to keep storage light.</p>
    <label class="f">Select photo or PDF</label>
    <label class="filebox"><b>Click to choose photo / PDF</b><small id="add-file-info">Supports JPG, PNG, and PDF (max 15 MB)</small><input id="add-file" type="file" accept="image/*,application/pdf" multiple ${!SET.key ? 'disabled' : ''}></label>
    <div class="row"><button class="btn" data-a="add-ocr" ${!SET.key || V.busy ? 'disabled' : ''}>Extract text</button></div>` : ''}
  ${busyHtml()}${errHtml()}
  ${prev ? `<div class="card" style="margin-top:14px"><b>Review extracted text before saving</b>
    <label class="f">Title</label><input id="ex-title" value="${esc(prev.title)}">
    <label class="f">Text</label><textarea id="ex-text" style="min-height:260px">${esc(prev.text)}</textarea>
    <div class="row"><button class="btn" data-a="add-save-ex">Save reading</button></div></div>` : ''}</div>`;
}

function viewMat() {
  const m = S.mats.find(x => x.id === V.view.id);
  if (!m) { V.view = null; return viewRead(); }
  const mode = V.tmp.matMode || 'read';
  const qk = 'mat_' + m.id;
  const words = countWords(m.text);
  const mins = Math.max(1, Math.round(words / 220));
  const wideCls = (mode === 'vocab' || mode === 'para' || mode === 'resp') ? 'wide-sub' : '';
  let body = '';
  if (mode === 'read') {
    const sel = (V.tmp.sel || '').trim();
    const selShort = sel.length > 22 ? sel.slice(0, 22) + '…' : sel;
    body = `<p class="note" style="margin-bottom:10px">Highlight any word or short phrase in the article to save it to Vocabulary.</p>
      <div class="reading" id="reading">${esc(m.text)}</div>
      <button id="float-vocab" class="btn float ${sel ? '' : 'idle'}" data-a="vocab-sel">${sel ? '+ Save "' + esc(selShort) + '"' : '+ Save word'}</button>`;
  } else if (mode === 'quiz') {
    body = S.quizzes[qk] && !V.busy ? quizHtml(qk, {after: '<button class="btn line wide" data-a="mat-mode" data-v="quiz" data-force="1" style="margin-top:10px">Generate new questions from this text</button>'}) : busyHtml() + errHtml();
  } else if (mode === 'vocab') {
    const list = V.tmp.vlist;
    body = `${busyHtml()}${errHtml()}${list ? `<div class="cards-grid">${list.map((v, i) => `<div class="card"><h3>${esc(v.term)}</h3><p class="r" style="margin:4px 0">${esc(v.meaning)}${v.id ? ' · <i>' + esc(v.id) + '</i>' : ''}</p><p style="font-size:14.5px;margin:4px 0">“${esc(v.example)}”</p>${v.note ? `<p class="note" style="margin:6px 0 0">${esc(v.note)}</p>` : ''}<div class="row" style="margin-top:auto;padding-top:10px"><button class="btn ${v.saved ? 'saved' : 'line'} sm" data-a="vlist-save" data-i="${i}" ${v.saved ? 'disabled' : ''}>${v.saved ? '✓ Saved' : 'Save to vocabulary'}</button></div></div>`).join('')}</div>` : ''}`;
  } else if (mode === 'para') {
    const P = V.tmp.para;
    body = `${busyHtml()}${errHtml()}${P ? P.sents.map((s, i) => `<div class="card"><div class="para-grid">
      <div><span class="note">Original sentence #${i + 1}</span><p style="margin:6px 0 0;font-size:16px;line-height:1.55">${esc(s)}</p></div>
      <div>
        <textarea data-in="para" data-i="${i}" rows="3" style="min-height:96px" placeholder="Rewrite in your own words while preserving the meaning">${esc(P.ans[i] || '')}</textarea>
        ${P.fb[i] ? '' : `<div class="row"><button class="btn line sm" data-a="para-check" data-i="${i}" ${V.busy ? 'disabled' : ''} style="flex:0 0 auto">Check paraphrase</button></div>`}
      </div>
    </div>${P.fb[i] ? `<div style="margin-top:12px">${fbHtml(P.fb[i])}</div>` : ''}</div>`).join('') : ''}`;
  } else if (mode === 'resp') {
    const R = V.tmp.resp || {};
    const rw = countWords(R.text);
    body = `<div class="split-pane">
      <div class="split-left">
        <div class="card"><p style="margin:0"><b>Write 80–150 words:</b> summarise the main argument and share your own opinion (agree/disagree and why).</p></div>
        <textarea class="write-area" data-in="resp" style="min-height:220px" spellcheck="false" placeholder="Write your summary and opinion in English...">${esc(R.text || '')}</textarea>
        <div class="meta-row"><span class="note ${rw >= 80 ? 'wc-ok' : ''}" id="resp-wc">${rw} / 80–150 words</span><span class="note kb-hint"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> to submit</span></div>
        <div class="row"><button class="btn" data-a="resp-check" ${V.busy || !SET.key ? 'disabled' : ''}>Get AI feedback</button></div>
      </div>
      <div class="split-right">
        ${busyHtml()}${errHtml()}
        ${R.fb ? `<h2>Feedback</h2>${fbHtml(R.fb)}` : (!V.busy && !V.error ? '<div class="empty-guide"><b>AI feedback appears here</b>Write your summary and opinion on the left. AI will check grammar accuracy, argument coverage, and coherence without changing your intent.</div>' : '')}
      </div>
    </div>`;
  }
  return `<div class="shell ${wideCls}">${backBtn('Reading')}<h1 style="font-size:25px">${esc(m.title)}</h1>
  <p class="sub">${m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener">Open source</a> · ` : ''}${words.toLocaleString('en-US')} words · ~${mins} min read</p>
  <div class="seg"><button aria-pressed="${mode === 'read'}" data-a="mat-mode" data-v="read">Read</button><button aria-pressed="${mode === 'quiz'}" data-a="mat-mode" data-v="quiz">Quiz</button><button aria-pressed="${mode === 'vocab'}" data-a="mat-mode" data-v="vocab">Vocab</button><button aria-pressed="${mode === 'para'}" data-a="mat-mode" data-v="para">Paraphrase</button><button aria-pressed="${mode === 'resp'}" data-a="mat-mode" data-v="resp">Opinion</button></div>
  ${mode !== 'read' ? needKey('Add a Gemini API key in Settings to use Quiz, Vocab, Paraphrase, and Opinion.') : ''}
  ${body}
  ${mode === 'read' ? `<div class="row" style="margin-top:24px"><button class="btn danger" data-a="mat-del" style="flex:0 0 auto">Delete reading</button></div>` : ''}</div>`;
}

/* ---------- Screen: Write (Desktop Side-by-Side Split Pane) ---------- */
function writeWcText(text, kind) {
  const n = countWords(text);
  return kind === 'ielts' ? `${n} / 250 words` : `${n} words`;
}

function viewWrite() {
  const W = V.tmp.w || (V.tmp.w = {text: DRF.wText || '', kind: DRF.wKind || 'casual', fb: null});
  const activeMode = WRITE_MODES.find(k => k[0] === W.kind) || WRITE_MODES[0];
  const wc = countWords(W.text);
  const tSec = V.tmp.ieltsRun && V.tmp.ieltsEnd ? Math.max(0, Math.floor((V.tmp.ieltsEnd - Date.now()) / 1000)) : V.tmp.ieltsSec;
  const tCls = tSec <= 300 ? 'up' : tSec <= 600 ? 'warn' : '';
  const placeholders = {
    casual: 'e.g. a message to a friend, short opinion, daily journal entry...',
    pro: 'e.g. a client email, update for your manager, LinkedIn post...',
    acad: 'e.g. background paragraph, abstract, research argument...',
    ielts: 'Write your IELTS Task 2 essay (aim for 250+ words)...'
  };

  return `<div class="shell">${header('Write', 'Write freely — AI corrects grammar without altering your meaning')}
  ${needKey('Add a Gemini API key in Settings so AI can review and correct your writing.')}
  <div class="split-pane">
    <div class="split-left">
      <div class="seg">${WRITE_MODES.map(k => `<button aria-pressed="${W.kind === k[0]}" data-a="w-kind" data-v="${k[0]}">${k[1]}</button>`).join('')}</div>
      <div class="mode-info"><b>${activeMode[1]} mode:</b> ${esc(activeMode[2])}</div>
      ${W.kind === 'ielts' ? `
        <div class="ielts-bar">
          <div><div class="note" style="font-size:12px">Exam Timer</div><div class="ielts-time ${tCls}" id="ielts-clock">${fmtClock(tSec)}</div></div>
          <div class="ielts-acts">
            <button type="button" class="btn line sm" id="ielts-toggle" data-a="ielts-toggle">${V.tmp.ieltsRun ? 'Pause' : 'Start'}</button>
            <button type="button" class="btn ghost sm" data-a="ielts-reset">Reset</button>
          </div>
        </div>
        <div class="card">${W.topic ? `<b>IELTS Task 2 Prompt</b><p style="margin:6px 0 0">${md(W.topic)}</p>` : '<p class="r" style="margin:0">Generate a realistic IELTS Writing Task 2 prompt, or paste your own.</p>'}<div class="row"><button class="btn line sm" data-a="w-topic" ${!SET.key || V.busy ? 'disabled' : ''} style="flex:0 0 auto">${W.topic ? 'New prompt' : 'Generate prompt'}</button></div></div>` : ''}
      <textarea class="write-area" data-in="w-text" spellcheck="false" autocapitalize="sentences" placeholder="${placeholders[W.kind]}">${esc(W.text)}</textarea>
      <div class="meta-row">
        <span class="note ${W.kind === 'ielts' && wc >= 250 ? 'wc-ok' : ''}" id="w-wc">${writeWcText(W.text, W.kind)} · Draft autosaved</span>
        <span class="note kb-hint"><kbd>Ctrl</kbd>+<kbd>Enter</kbd> to check</span>
      </div>
      <div class="row"><button class="btn" data-a="w-check" ${!SET.key || V.busy || !W.text.trim() ? 'disabled' : ''}>Check my writing</button></div>
      <p class="note" style="margin-top:8px">Do not paste confidential work data.</p>
    </div>

    <div class="split-right">
      ${busyHtml()}${errHtml()}
      ${W.fb ? `<h2>Feedback</h2>${fbHtml(W.fb)}` : (!V.busy && !V.error ? `<div class="empty-guide"><b>Live Feedback Panel</b>Write on the left and press <b>Check my writing</b> (or <kbd>Ctrl</kbd>+<kbd>Enter</kbd>). Grammar errors will be separated from optional style tips and logged automatically to <b>Notes › Errors</b>.</div>` : '')}
      ${S.writes.length ? `<h2>Previous entries</h2>${S.writes.slice().reverse().slice(0, 10).map(w => `<details class="card"><summary>${esc(fmtDate(w.d))} · ${esc(w.text.slice(0, 52))}…</summary>${fbHtml(w.fb)}</details>`).join('')}` : ''}
    </div>
  </div></div>`;
}

/* ---------- Screen: Notes (Error Log + Bing/Word Dictionary Vocabulary) ---------- */
const vocabSenses = v => (Array.isArray(v.senses) && v.senses.length) ? v.senses : (v.meaning ? [v.meaning] : []);
const vocabUsage = v => v.usage || v.note || '';

function renderDictForm(prefix, data, isInline) {
  const v = data || {term: '', syllables: '', pos: '', ipa: '', usage: '', forms: '', senses: [], example: '', idn: ''};
  const sensesText = vocabSenses(v).join('\n');
  const usageVal = vocabUsage(v);
  return `<div class="${isInline ? 'inline-box' : 'form-panel'}">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px">
      <b style="font-size:15px">${isInline ? 'Edit dictionary entry' : 'Add word with manual definition'}</b>
      ${isInline && SET.key ? `<button type="button" class="btn ghost sm" data-a="v-fill" data-id="${v.id}" ${V.busy ? 'disabled' : ''}>Auto-fill AI</button>` : ''}
    </div>
    <div class="form-grid-2">
      <div><label class="fl" for="${prefix}-term">Word / phrase *</label><input id="${prefix}-term" placeholder="e.g. declutter" value="${esc(v.term)}"></div>
      <div><label class="fl" for="${prefix}-syl">Syllables (optional)</label><input id="${prefix}-syl" placeholder="e.g. de·clut·ter" value="${esc(v.syllables || '')}"></div>
    </div>
    <div class="form-grid-2">
      <div><label class="fl" for="${prefix}-pos">Part of speech</label><select id="${prefix}-pos">${POS_OPTIONS.map(p => `<option value="${esc(p)}" ${(v.pos || '') === p ? 'selected' : ''}>${p ? p : '— Select —'}</option>`).join('')}</select></div>
      <div><label class="fl" for="${prefix}-ipa">Phonetic / IPA</label><input id="${prefix}-ipa" placeholder="e.g. /ˌdiːˈklʌt.ər/" value="${esc(v.ipa || '')}"></div>
    </div>
    <div class="form-field"><label class="fl" for="${prefix}-usage">Often used with / usage note</label><input id="${prefix}-usage" placeholder="e.g. often used with: home, workspace · neutral" value="${esc(usageVal)}"></div>
    <div class="form-field"><label class="fl" for="${prefix}-forms">Word forms (optional)</label><input id="${prefix}-forms" placeholder="e.g. decluttered (past tense) · decluttered (past participle)" value="${esc(v.forms || '')}"></div>
    <div class="form-field"><label class="fl" for="${prefix}-senses">Definition (1 sense per line)</label><textarea id="${prefix}-senses" placeholder="remove unnecessary items from (an untidy or overcrowded place)">${esc(sensesText)}</textarea></div>
    <div class="form-field"><label class="fl" for="${prefix}-ex">Example sentence</label><input id="${prefix}-ex" placeholder="e.g. There's no better time to declutter your home." value="${esc(v.example || '')}"></div>
    <div class="form-field" style="margin-bottom:0"><label class="fl" for="${prefix}-idn">Indonesian meaning (optional)</label><input id="${prefix}-idn" placeholder="e.g. merapikan dengan menyingkirkan barang tak perlu" value="${esc(v.idn || '')}"></div>
    <div class="form-actions">
      <button type="button" class="btn sm" data-a="${isInline ? 'v-edit-save' : 'v-add-full-save'}" ${isInline ? `data-id="${v.id}"` : ''}>Save</button>
      <button type="button" class="btn ghost sm" data-a="${isInline ? 'v-edit-cancel' : 'v-add-full-cancel'}">Cancel</button>
    </div>
  </div>`;
}

function readDictForm(prefix) {
  const term = ($('#' + prefix + '-term')?.value || '').trim();
  const syllables = ($('#' + prefix + '-syl')?.value || '').trim();
  const pos = ($('#' + prefix + '-pos')?.value || '').trim();
  const ipa = ($('#' + prefix + '-ipa')?.value || '').trim();
  const usage = ($('#' + prefix + '-usage')?.value || '').trim();
  const forms = ($('#' + prefix + '-forms')?.value || '').trim();
  const sensesRaw = ($('#' + prefix + '-senses')?.value || '').trim();
  const senses = sensesRaw ? sensesRaw.split(/\n+/).map(x => x.trim()).filter(Boolean) : [];
  const example = ($('#' + prefix + '-ex')?.value || '').trim();
  const idn = ($('#' + prefix + '-idn')?.value || '').trim();
  return {term, syllables, pos, ipa, usage, forms, senses, meaning: senses[0] || '', note: usage, example, idn};
}

function renderVocabCard(v) {
  const senses = vocabSenses(v);
  const usage = vocabUsage(v);
  const hasDef = senses.length > 0 || !!v.pos || !!v.idn;
  const isEditing = V.tmp.vedit === v.id;
  const isUsing = V.tmp.vuse === v.id;
  const showCtx = v.ctx && (v.mat || v.ctx !== v.example);

  return `<article class="dict-card">
    <h3 class="dict-headword">${esc(v.syllables || v.term)}</h3>
    <div class="dict-pron">
      <button type="button" class="spk-btn" data-a="v-speak" data-w="${esc(v.term)}" aria-label="Pronounce ${esc(v.term)}" title="Listen">${ICON.speaker}</button>
      <span class="dict-ipa">${v.ipa ? esc(v.ipa) : 'Listen'}</span>
    </div>
    ${!isEditing && hasDef ? `
      ${(v.pos || usage) ? `<div class="dict-pos-row">
        ${v.pos ? `<span class="dict-pos">${esc(v.pos)}</span>` : ''}
        ${usage ? `<span class="dict-usage-pill">${esc(usage)}</span>` : ''}
      </div>` : ''}
      ${v.forms ? `<div class="dict-forms">${esc(v.forms)}</div>` : ''}
      ${senses.length ? `<ol class="dict-senses">${senses.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${v.example ? `<blockquote class="dict-example">“${esc(v.example)}”</blockquote>` : ''}
      ${showCtx ? `<div class="dict-ctx"><small>From reading${v.mat ? ' (' + esc(v.mat.slice(0, 34)) + (v.mat.length > 34 ? '…' : '') + ')' : ''}:</small>“${esc(v.ctx)}”</div>` : ''}
      ${v.idn ? `<div class="dict-id"><span class="id-tag">ID</span><span>${esc(v.idn)}</span></div>` : ''}
    ` : ''}
    ${!isEditing && !hasDef ? `<div class="dict-empty-note">No definition yet — add your own or fill with AI below.${showCtx ? `<div class="dict-ctx" style="font-style:normal;margin-top:10px"><small>From reading${v.mat ? ' (' + esc(v.mat.slice(0, 34)) + (v.mat.length > 34 ? '…' : '') + ')' : ''}:</small>“${esc(v.ctx)}”</div>` : ''}</div>` : ''}
    ${isEditing ? renderDictForm('ed', v, true) : ''}
    ${isUsing ? `<div class="inline-box">
      <label class="fl" for="vuse-ta">Write your own sentence using "${esc(v.term)}"</label>
      <textarea id="vuse-ta" data-in="vuse" rows="2" style="min-height:76px" placeholder="Try using it in a work, tech, or IELTS context...">${esc(V.tmp.vuseText || '')}</textarea>
      <div class="form-actions" style="margin-top:10px;padding-top:10px">
        <button type="button" class="btn sm" data-a="v-use-check" data-id="${v.id}" ${V.busy ? 'disabled' : ''}>Check sentence</button>
        <button type="button" class="btn ghost sm" data-a="v-use-close">Close</button>
      </div>
      ${V.tmp.vuseFb ? `<div style="margin-top:10px">${fbHtml(V.tmp.vuseFb)}</div>` : ''}
    </div>` : ''}
    ${!isEditing ? `<div class="dict-foot">
      ${hasDef
        ? `<button type="button" class="btn ghost sm" data-a="v-edit" data-id="${v.id}">Edit</button>
           ${SET.key ? `<button type="button" class="btn line sm" data-a="v-use" data-id="${v.id}">Use in a sentence</button>` : ''}`
        : `<button type="button" class="btn sm" data-a="v-edit" data-id="${v.id}">Add definition</button>
           <button type="button" class="btn line sm" data-a="v-fill" data-id="${v.id}" ${!SET.key || V.busy ? 'disabled' : ''}>Fill with AI</button>`}
      <button type="button" class="btn danger sm" data-a="v-del" data-id="${v.id}">Delete</button>
    </div>` : ''}
  </article>`;
}

function viewLog() {
  const m = V.tmp.logMode || 'err';
  const q = S.quizzes.log;
  if (m === 'err' && V.tmp.logQuiz && q) return `<div class="shell focus">${backBtn('Error log')}<h1 style="font-size:25px">Error log drill</h1><p class="sub">Focused practice from your recurring mistakes</p>${quizHtml('log')}</div>`;
  let toolbarActs = '';
  let body = '';
  if (m === 'err') {
    const list = S.log.slice().sort((a, b) => b.n - a.n || (b.last > a.last ? 1 : -1));
    toolbarActs = list.length
      ? `<button class="btn sm" data-a="log-practice">Practice from log</button><button class="btn ghost sm" data-a="log-add">+ Add manually</button>`
      : `<button class="btn sm" data-a="log-add">+ Add manually</button><button class="btn ghost sm" disabled>Practice from log</button>`;
    body = `${V.tmp.logAdd ? `<div class="card"><div class="para-grid">
        <div><label class="f" style="margin-top:0">Incorrect sentence / phrase</label><input id="la-wrong"></div>
        <div><label class="f" style="margin-top:0">Correct version</label><input id="la-right"></div>
      </div><div class="para-grid" style="margin-top:8px">
        <div><label class="f" style="margin-top:0">Category</label><select id="la-cat">${CAT_KEYS.map(c => `<option value="${c}">${esc(CATS[c])}</option>`).join('')}</select></div>
        <div><label class="f" style="margin-top:0">Why / rule note</label><input id="la-why"></div>
      </div><div class="row"><button class="btn" data-a="log-add-save" style="flex:0 0 auto">Save entry</button></div></div>` : ''}
    ${busyHtml()}${errHtml()}
    ${list.length ? `<div class="cards-grid">${list.map(l => `<div class="card"><div><span class="chip">${esc(catName(l.cat))}</span><span class="chip ${l.n > 1 ? 'bad' : ''}">×${l.n}</span></div>
      <h3 style="margin-top:8px">${esc(l.pattern)}</h3>
      <p style="margin:6px 0 0"><span style="color:var(--bad)">✗ ${esc(l.wrong)}</span><br><b class="fx">✓ ${esc(l.right)}</b></p>
      ${l.why ? `<p class="r" style="margin:6px 0 0">${esc(l.why)}</p>` : ''}
      <div class="meta-row" style="margin-top:auto;padding-top:10px"><span class="note">Last seen ${esc(fmtDate(l.last))}</span><button class="btn danger sm" data-a="log-del" data-id="${l.id}">Delete</button></div></div>`).join('')}</div>` : '<div class="empty">Your error log is empty. Save missed questions from any Quiz Review, or get AI feedback in Write, Opinion, Paraphrase, or the daily session.</div>'}`;
  } else {
    toolbarActs = `<button type="button" class="btn sm" data-a="v-add-full-toggle">${V.tmp.vaddForm ? 'Close form' : '+ Add with definition'}</button>`;
    body = `<div class="quick-add-card"><div class="quick-add-row"><input id="v-new" placeholder="e.g. declutter, sought-after, nuance"><button type="button" class="btn ghost" data-a="v-add" style="flex:none">Quick save</button></div></div>
    ${V.tmp.vaddForm ? renderDictForm('add', null, false) : ''}
    ${busyHtml()}${errHtml()}
    ${S.vocab.length ? `<div class="vocab-grid">${S.vocab.slice().reverse().map(renderVocabCard).join('')}</div>` : '<div class="empty">No vocabulary saved yet. Highlight words while reading an article, quick save a word above, or add a full dictionary entry.</div>'}`;
  }
  return `<div class="shell">${header('Notes', 'Your personal error log and dictionary-style vocabulary bank')}
  <div class="toolbar-row">
    <div class="seg"><button aria-pressed="${m === 'err'}" data-a="log-mode" data-v="err">Errors (${S.log.length})</button><button aria-pressed="${m === 'voc'}" data-a="log-mode" data-v="voc">Vocabulary (${S.vocab.length})</button></div>
    ${toolbarActs ? `<div class="toolbar-acts">${toolbarActs}</div>` : ''}
  </div>
  ${body}</div>`;
}

function diagAfter() {
  const dr = S.diagResult;
  if (!dr || !S.quizzes.diag || !S.quizzes.diag.recorded) return '';
  const order = S.weekOrder || WEEKS;
  return `<div style="margin:12px 0 8px"><p style="margin:0 0 6px;font-size:14.5px"><b>Your 4-week plan has been re-ordered (weakest first):</b></p><ol style="margin:0;padding-left:20px;font-size:14.5px">${order.map(p => `<li>${p.map(c => esc(CATS[c])).join(' + ')}</li>`).join('')}</ol></div>
  ${SET.key ? `<div class="row"><button class="btn line sm" data-a="diag-ai" ${V.busy ? 'disabled' : ''} style="flex:0 0 auto">${dr.ai ? 'Refresh AI analysis' : 'Get AI analysis'}</button></div>` : ''}${dr.ai ? `<div class="lesson" style="margin-top:12px">${md(dr.ai)}</div>` : ''}`;
}

/* ---------- Screen: Settings ---------- */
function viewSet() {
  const models = SET.models.length ? SET.models : [SET.model];
  const keyVal = V.tmp.keyInput != null ? V.tmp.keyInput : SET.key;
  return `<div class="shell focus">${backBtn()}<h1>Settings</h1><p class="sub">All data stays locally in this browser</p>
  <h2>Gemini API key</h2>
  <details class="card" ${SET.key ? '' : 'open'}><summary>How to get a free API key</summary>
    <ol class="howto">
      <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with Google.</li>
      <li>Accept the terms if prompted, then click <b>Create API key</b>.</li>
      <li>Copy the key (starts with "AIza...") and paste it below.</li>
    </ol>
    <p class="note">A Gemini Pro app subscription is separate from this API key. The free tier has daily limits sufficient for regular practice. Avoid pasting confidential work data.</p>
  </details>
  <input id="set-key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste your API key here" value="${esc(keyVal)}">
  <div class="row"><button class="btn" data-a="set-key-save" ${V.busy ? 'disabled' : ''}>Save & test connection</button>${SET.key ? '<button class="btn ghost" data-a="set-key-del">Remove key</button>' : ''}</div>
  ${busyHtml()}${errHtml()}
  <label class="f">AI Model</label>
  <select id="set-model">${models.map(m => `<option ${m === SET.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select>
  <p class="note"><b>Recommended:</b> models with <b>"flash-lite"</b> respond in a few seconds and avoid timeouts when generating quizzes from long articles.</p>
  <h2>Learner profile</h2>
  <p class="note">Included in AI prompts whenever your writing is checked or custom questions are generated.</p>
  <textarea id="set-profile" style="min-height:170px">${esc(SET.profile)}</textarea>
  <div class="row"><button class="btn ghost" data-a="set-profile-save" style="flex:0 0 auto">Save profile</button></div>
  <h2>Cloud sync</h2>
  <div id="sync-box"></div>
  <h2>Data backup</h2>
  <p class="note">Export a backup once a month. Your API key is never included in backups.</p>
  <div class="row"><button class="btn ghost" data-a="export">Export backup</button><label class="btn ghost" style="cursor:pointer">Restore / import<input id="import" type="file" accept="application/json,.json" style="display:none"></label></div>
  <h2>Danger zone</h2>
  <div class="row"><button class="btn danger" data-a="reset" style="flex:0 0 auto">Reset all practice data</button></div>
  <p class="note" style="margin-top:20px">English Coach · Offline bank: 20 diagnostic Qs, ${BANK.length} practice Qs, ${MOCK_MC.length + MOCK_WE.length} exam items, ${Object.values(CONCEPTS).flat().length} concept cards.</p></div>`;
}

/* ---------- Render & Sub-flow Detection ---------- */
function isSubFlow() {
  const ses = S.session && S.session.date === today() ? S.session : null;
  if (V.tab === 'set') return true;
  if (V.tab === 'home' && ses && !ses.finished && !V.hideSes) return true;
  if (V.view) return true;
  if (V.tab === 'log' && V.tmp.logQuiz) return true;
  return false;
}

/* ---------- Listening audio (stored on this phone only, IndexedDB) ---------- */
const ADB = () => new Promise((res, rej) => { const r = indexedDB.open('ec-audio', 1); r.onupgradeneeded = () => r.result.createObjectStore('tracks'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function audGet(id) { const db = await ADB(); return new Promise(res => { const r = db.transaction('tracks').objectStore('tracks').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); }
const AIDX = () => { try { return JSON.parse(localStorage.getItem('ec_audio_idx') || '{}'); } catch { return {}; } };
async function audPut(id, v) { const ix = AIDX(); if (v == null) delete ix[id]; else ix[id] = v.length; localStorage.setItem('ec_audio_idx', JSON.stringify(ix)); return audPut0(id, v); }
async function audPut0(id, v) { const db = await ADB(); return new Promise((res, rej) => { const t = db.transaction('tracks', 'readwrite'); v == null ? t.objectStore('tracks').delete(id) : t.objectStore('tracks').put(v, id); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
const PL = {set: null, tracks: null, url: null, i: 0};
function curListenSet() {
  let sid = null;
  if (V.tab === 'read' && V.view && V.view.t === 'bookq') sid = V.view.set;
  else if (V.view && V.view.t === 'check' && V.view.k === 'redemption') {
    const q = S.quizzes.redemption, it = q && q.items[q.idx || 0];
    const m = it && it.cat === 'listen' && String(it.id || '').match(/^k(.+)_\d+$/); sid = m ? m[1] : null;
  }
  if (!sid) return null;
  for (const b of BOOKS) { const st = b.sets.find(x => x.id === sid); if (st) return st.audio ? st : null; }
  return null;
}
function plDraw() {
  const el = $('#player'), st = PL.set; if (!el || !st) return;
  const tr = PL.tracks;
  el.innerHTML = tr && tr.length ? `<div class="plr">${tr.length > 1 ? `<select id="pl-sel" aria-label="Track">${tr.map((t, k) => `<option value="${k}" ${k === PL.i ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : `<div class="note" style="margin:0 0 4px">🎧 ${esc(tr[0].name)}</div>`}<audio id="pl-a" controls preload="metadata" playsinline></audio>
    <div class="plb"><button class="btn line sm" data-a="pl-back">⟲ 5s</button><label class="btn line sm">Replace<input id="pl-file" type="file" accept="audio/*,.mp3,.m4a,.wav" multiple style="display:none"></label><button class="btn line sm" data-a="pl-del">Remove</button></div></div>`
    : `<div class="plr plx"><div class="note" style="margin:0">🎧 No audio yet. ${esc(st.track || '')} You can pick several files at once. Stored on this device only.</div><label class="btn line sm">Import MP3<input id="pl-file" type="file" accept="audio/*,.mp3,.m4a,.wav" multiple style="display:none"></label></div>`;
  el.classList.toggle('stk', !!(tr && tr.length));
  if (tr && tr.length) { const a = $('#pl-a'); if (PL.url) URL.revokeObjectURL(PL.url); PL.url = URL.createObjectURL(new Blob([tr[PL.i].buf], {type: tr[PL.i].type || 'audio/mpeg'})); a.src = PL.url; a.onended = () => { if (!PL.tracks || PL.i >= PL.tracks.length - 1) return; PL.i++; const t = PL.tracks[PL.i]; if (PL.url) URL.revokeObjectURL(PL.url); PL.url = URL.createObjectURL(new Blob([t.buf], {type: t.type || 'audio/mpeg'})); a.src = PL.url; a.play().catch(() => {}); const sel = $('#pl-sel'); if (sel) sel.value = PL.i; }; }
}
async function syncPlayer() {
  const el = $('#player'); if (!el) return;
  const st = curListenSet();
  if (!st) {
    if (PL.set) {
      const a = $('#pl-a'); if (a) a.pause();
      if (PL.url) { URL.revokeObjectURL(PL.url); PL.url = null; }
      PL.set = null; PL.tracks = null; el.innerHTML = ''; el.classList.remove('stk');
    }
    el.hidden = true; return;
  }
  el.hidden = false;
  if (PL.set === st) return;
  PL.set = st; PL.i = 0; PL.tracks = null; el.innerHTML = '<div class="plr note">Loading audio...</div>';
  try { const v = await audGet(st.id); if (PL.set === st) { PL.tracks = v; plDraw(); } } catch { if (PL.set === st) plDraw(); }
}

function shortModelName(m) {
  return String(m || '').replace(/^gemini-/, '').replace(/-latest$/, '');
}

function render() {
  const t = V.tab;
  const html = t === 'set' ? viewSet() : t === 'home' ? viewHome() : t === 'read' ? viewRead() : t === 'write' ? viewWrite() : viewLog();
  $('#app').innerHTML = html;
  const counts = {read: S.mats.length + BOOKS.length, log: S.log.length + S.vocab.length};
  $('#tabs').innerHTML = `
    <div class="side-brand">
      <img src="icon-180.png" alt="English Coach">
      <div><b>English Coach</b><small>B2 → C1 Studio</small></div>
    </div>
    <div class="tabbar-in">${TABS.map(([k, l]) => `<button data-a="tab" data-v="${k}" ${t === k ? 'aria-current="page"' : ''}>${ICON[k]}<span>${l}</span>${counts[k] ? `<span class="nav-cnt">${counts[k]}</span>` : ''}</button>`).join('')}</div>
    <div class="side-foot">
      <div class="side-pill"><span>🔥 Streak</span><b>${streak()} day(s)</b></div>
      <div class="side-pill"><span style="display:inline-flex;align-items:center;gap:6px"><i class="ai-dot ${SET.key ? 'on' : ''}"></i>AI</span><b title="${esc(SET.key ? SET.model : 'Not connected')}">${esc(SET.key ? shortModelName(SET.model) : 'Off')}</b></div>
      <button type="button" class="side-set" data-a="go-set">${ICON.gear}<span>Settings</span></button>
    </div>`;
  document.body.classList.toggle('hide-tabs', isSubFlow());
  syncPlayer();
  if (window.syncUI) window.syncUI();
}

function go(tab) {
  clearRunState();
  V.tab = tab; V.view = null; V.tmp.logQuiz = false; V.prevTab = tab === 'set' ? V.prevTab : tab;
  render(); window.scrollTo(0, 0);
}

async function run(label, fn, opts = {}) {
  if (V.busy) return;
  V.busy = label;
  V.busyAt = Date.now();
  V.error = null;
  V.cancelled = false;
  V.lastRun = {label, fn, opts};
  render();
  try {
    await fn();
    V.lastRun = null;
  } catch (e) {
    if (e && e.isCancel) {
      V.error = null;
    } else {
      V.error = (e && e.message ? e.message : String(e)) + (opts.softErrSuffix || '');
    }
  }
  V.busy = null;
  V.busyAt = 0;
  render();
}

function startSession() {
  const pl = planInfo();
  const avoid = new Set();
  const main = pickBank([pl.cat], 3, avoid); main.forEach(i => avoid.add(i.id));
  const others = weakestCats().filter(c => c !== pl.cat).slice(0, 3);
  const rest = pickBank(others, 2, avoid);
  newQuiz('daily', shuffle(main.concat(rest)));
  S.session = {date: today(), cat: pl.cat, ci: Object.keys(S.days).length, step: 0, elapsed: [0, 0, 0, 0], resumedAt: Date.now(), sents: ['', '', ''], fb: null, lesson: null, finished: false};
  save(); render(); window.scrollTo(0, 0);
}

function buildMockItems(totalLen) {
  const bookItems = [];
  BOOKS.forEach(b => b.sets.forEach(st => {
    const P = st.passages || {};
    st.items.forEach((it, i) => {
      if (it.cat === 'listen') return; // needs audio, so not used in the mock test
      if ((it.t === 'mc' || it.t === 'we') && !it.p) {
        bookItems.push(Object.assign({id: 'mk_' + st.id + '_' + i}, it));
      } else if (it.t === 'mc' && it.p && P[it.p]) {
        bookItems.push(Object.assign({id: 'mk_' + st.id + '_' + i, ps: P[it.p].text, pt: P[it.p].title}, it));
      }
    });
  }));
  const mcPool = shuffle(MOCK_MC.map((x, i) => Object.assign({id: 'mmc_' + i}, x)));
  const wePool = shuffle(MOCK_WE.map((x, i) => Object.assign({id: 'mwe_' + i}, x)));
  const sfPool = shuffle(BANK_ITEMS.concat(DIAG_ITEMS));

  let picked = [];
  if (totalLen <= 6) {
    picked = mcPool.slice(0, 2).concat(wePool.slice(0, 2), sfPool.slice(0, 2));
  } else if (totalLen <= 10) {
    picked = mcPool.slice(0, 3).concat(wePool.slice(0, 3), sfPool.slice(0, 4));
  } else {
    const extraBook = shuffle(bookItems).slice(0, Math.min(2, bookItems.length));
    const rem = Math.max(0, 15 - (5 + 5 + extraBook.length));
    picked = mcPool.slice(0, 5).concat(wePool.slice(0, 5), extraBook, sfPool.slice(0, rem));
  }
  return shuffle(picked).slice(0, totalLen);
}

function pulsePop(el) {
  if (!el) return;
  el.classList.remove('pop-hit');
  void el.offsetWidth;
  el.classList.add('pop-hit');
}

/* ---------- Actions ---------- */
const A = {
  tab: el => go(el.dataset.v),
  'go-set': () => { clearRunState(); V.prevTab = V.tab === 'set' ? V.prevTab : V.tab; V.tab = 'set'; V.tmp.keyInput = null; render(); window.scrollTo(0, 0); },
  'toggle-cats': () => { V.tmp.showAllCats = !V.tmp.showAllCats; render(); },
  'ai-cancel': () => {
    if (V.ctl) { V.cancelled = true; try { V.ctl.abort(); } catch {} V.ctl = null; }
    V.busy = null; V.busyAt = 0; V.error = null;
    render(); toast('Request cancelled.');
  },
  'ai-retry': () => {
    if (!V.lastRun) return;
    const {label, fn, opts} = V.lastRun;
    run(label, fn, opts);
  },
  back: () => {
    clearRunState();
    if (V.tab === 'set') return go(V.prevTab || 'home');
    if (V.tab === 'home' && S.session && !S.session.finished && !V.hideSes) {
      const s = S.session;
      s.elapsed = s.elapsed || [0, 0, 0, 0];
      const ref = s.resumedAt || s.stepAt;
      if (ref) s.elapsed[s.step] += Math.max(0, Math.floor((Date.now() - ref) / 1000));
      s.resumedAt = null; s.stepAt = null;
      V.hideSes = true; save(); render();
      return toast('Session saved & timer paused.');
    }
    if (V.view && V.view.k === 'mock' && S.quizzes.mock && !S.quizzes.mock.done) {
      const mq = S.quizzes.mock;
      mq.pausedLeft = Math.max(0, mockLeft(mq));
      mq.endAt = null;
      save();
      toast('Mock test paused. Resume anytime from Home.');
    }
    if (V.tab === 'log' && V.tmp.logQuiz) { V.tmp.logQuiz = false; return render(); }
    V.view = null; render(); window.scrollTo(0, 0);
  },
  // Quiz navigation
  'q-j': el => { const q = S.quizzes[el.dataset.k]; const a = q.ans[q.idx]; a.j = el.dataset.v; if (a.j === 'bad' && !a.t) a.t = q.items[q.idx].s; save(); render(); },
  'q-c': el => { const q = S.quizzes[el.dataset.k]; q.ans[q.idx].c = +el.dataset.v; save(); render(); },
  'q-jump': el => { const q = S.quizzes[el.dataset.k]; q.idx = +el.dataset.v; save(); render(); },
  'q-flag': el => { const q = S.quizzes[el.dataset.k]; q.flags = q.flags || {}; q.flags[q.idx] = !q.flags[q.idx]; save(); render(); },
  'q-prev': el => { const q = S.quizzes[el.dataset.k]; q.idx = Math.max(0, q.idx - 1); save(); render(); },
  'q-next': el => {
    const q = S.quizzes[el.dataset.k];
    if (!q.isMock && !isDone(q.ans[q.idx])) return toast('Choose an answer first.');
    q.idx = Math.min(q.items.length - 1, q.idx + 1); save(); render();
  },
  'q-finish': el => {
    const q = S.quizzes[el.dataset.k];
    const missIdx = q.ans.findIndex(a => !isDone(a));
    if (q.isMock) {
      const un = q.ans.filter(a => !isDone(a)).length;
      if (un && !confirm(`You still have ${un} unanswered question(s). Submit exam now?`)) return;
    } else if (missIdx >= 0) {
      q.idx = missIdx; render(); return toast('Question #' + (missIdx + 1) + ' is still unanswered.');
    }
    finishQuiz(el.dataset.k, false); window.scrollTo(0, 0);
  },
  'q-self': el => selfMark(el.dataset.k, +el.dataset.i, el.dataset.v === '1'),
  // High-salience Review actions
  'rev-jump': el => {
    const card = $('#rev-q-' + el.dataset.i);
    if (!card) return;
    card.scrollIntoView({behavior: 'smooth', block: 'center'});
    card.classList.remove('pulse-hit'); void card.offsetWidth; card.classList.add('pulse-hit');
  },
  'rev-save': el => {
    const q = S.quizzes[el.dataset.k], i = +el.dataset.i, it = q.items[i];
    if (isInErrorLog(it)) return toast('Already saved to Error Log.');
    let wrong = '', right = '', pattern = CATS[it.cat] || 'Grammar mistake', ctx = '';
    if (it.t === 'mc') {
      const a = q.ans[i];
      wrong = a.c != null ? it.o[a.c] : '(unanswered)';
      right = it.o[it.a];
      ctx = String(it.q || it.tr || (it.cat === 'listen' ? 'Listening #' + (it.n || i + 1) : '')).slice(0, 220);
      pattern = `${catName(it.cat)}: "${right}"`;
    } else if (it.t === 'we') {
      const L = ['A', 'B', 'C', 'D'];
      const m = String(it.s).match(new RegExp('\\[' + L[it.a] + ':([^\\]]+)\\]'));
      wrong = m ? m[1] : `Part ${L[it.a]}`;
      right = it.fix || 'Correction required';
      ctx = it.s.replace(/\[[A-D]:([^\]]+)\]/g, '$1').slice(0, 220);
      pattern = `${catName(it.cat)}: "${wrong}"`;
    } else if (it.fix) {
      const d = diffShortSnippet(it.s, it.fix[0]);
      wrong = d.wrong; right = d.right; ctx = it.s.slice(0, 220);
      pattern = `${catName(it.cat)}: ${d.wrong} → ${d.right}`;
    } else {
      wrong = 'False alarm (marked sentence wrong)';
      right = 'Sentence is already correct';
      ctx = it.s.slice(0, 220);
      pattern = `${catName(it.cat)}: false positive`;
    }
    S.log.push({id: uid(), fromQuizId: it.id, pattern, cat: CATS[it.cat] ? it.cat : 'other', wrong, right, why: it.why || '', n: 1, first: today(), last: today(), ctx});
    save(); render();
    toast('Saved to Notes › Errors.');
  },
  'rev-retry': el => {
    const q = S.quizzes[el.dataset.k];
    const missed = q.items.filter((_, i) => q.graded[i] && q.graded[i].ok === false).map(it => Object.assign({}, it));
    if (!missed.length) return toast('No missed questions to retry!');
    newQuiz('redemption', missed);
    V.view = {t: 'check', k: 'redemption', from: 'home'};
    V.tab = 'home'; render(); window.scrollTo(0, 0);
  },
  // Mock Test
  'mock-open': () => { clearRunState(); V.view = {t: 'mock-setup'}; render(); window.scrollTo(0, 0); },
  'mock-len': el => { V.tmp.mockLen = +el.dataset.v; render(); },
  'mock-start': () => {
    const len = V.tmp.mockLen || 10;
    const mins = len <= 6 ? 8 : len <= 10 ? 12 : 18;
    const items = buildMockItems(len);
    newQuiz('mock', items, {isMock: true, timeLimit: mins * 60, endAt: Date.now() + mins * 60 * 1000, pausedLeft: null});
    V.view = {t: 'check', k: 'mock', from: 'home'};
    clearRunState(); render(); window.scrollTo(0, 0);
  },
  'mock-resume': () => {
    const mq = S.quizzes.mock;
    if (!mq || mq.done) return A['mock-open']();
    const left = mq.pausedLeft != null ? mq.pausedLeft : mq.timeLimit;
    mq.endAt = Date.now() + left * 1000;
    mq.pausedLeft = null;
    save();
    V.view = {t: 'check', k: 'mock', from: 'home'};
    render(); window.scrollTo(0, 0);
  },
  // Diagnostic & progress check
  'diag-start': () => {
    clearRunState();
    if (!S.quizzes.diag || S.quizzes.diag.done) newQuiz('diag', DIAG_ITEMS.slice());
    V.view = {t: 'check', k: 'diag', from: 'home'}; render(); window.scrollTo(0, 0);
  },
  'check-start': () => {
    clearRunState();
    const seen = new Set(Object.keys(S.stats));
    let items = [];
    CAT_KEYS.forEach(c => { const pool = shuffle(BANK_ITEMS.filter(i => i.cat === c)); pool.sort((a, b) => seen.has(a.id) - seen.has(b.id)); items = items.concat(pool.slice(0, c === 'cx' || c === 'ss' || c === 'art' || c === 'wf' ? 2 : 3)); });
    newQuiz('check', shuffle(items).slice(0, 20));
    V.view = {t: 'check', k: 'check', from: 'home'}; render(); window.scrollTo(0, 0);
  },
  'diag-ai': () => run('Analysing diagnostic results...', async () => {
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
  // Daily session
  'ses-start': () => { clearRunState(); V.hideSes = false; startSession(); },
  'ses-resume': () => { clearRunState(); V.hideSes = false; if (S.session) { S.session.resumedAt = Date.now(); save(); } render(); window.scrollTo(0, 0); },
  'ses-next': () => {
    const s = S.session;
    if (s.step === 2 && s.sents.filter(x => x.trim()).length < 3) return toast('Write all 3 sentences first.');
    if (s.step === 1 && !S.quizzes.daily.done) return toast('Finish all 5 questions first.');
    s.elapsed = s.elapsed || [0, 0, 0, 0];
    const ref = s.resumedAt || s.stepAt;
    if (ref) s.elapsed[s.step] += Math.max(0, Math.floor((Date.now() - ref) / 1000));
    s.step++; s.resumedAt = Date.now(); s.stepAt = null; clearRunState(); save(); render(); window.scrollTo(0, 0);
  },
  'ses-lesson': () => run('Preparing mini-lesson...', async () => {
    const s = S.session, c = CONCEPTS[s.cat][s.ci % CONCEPTS[s.cat].length];
    const mine = S.log.filter(l => l.cat === s.cat).slice(0, 5).map(l => `"${l.wrong}" -> "${l.right}"`).join('; ');
    s.lesson = await gemini({prompt: `Teach a 3-minute mini-lesson on "${c.t}" (${CATS[s.cat]}). Include: the rule in plain words; 3 correct example sentences about AI, business or sustainability; 2 typical wrong -> right pairs${mine ? ' (use these real mistakes of the learner where relevant: ' + mine + ')' : ''}; and one memory tip. Plain text with short lines, no tables, no headings with #, max 180 words. Use **bold** sparingly.`});
    save();
  }),
  'ses-aiq': () => run('Generating 5 fresh questions...', async () => {
    const s = S.session;
    const pats = S.log.filter(l => l.cat === s.cat).slice(0, 5).map(l => l.pattern);
    const items = await aiItems(5, [s.cat, weakestCats().find(c => c !== s.cat)], {patterns: pats});
    newQuiz('daily', items.slice(0, 5));
  }),
  'ses-fb': () => run('Checking your sentences...', async () => {
    const s = S.session;
    s.fb = await aiCorrect(s.sents.map(x => x.trim()).filter(Boolean), `The learner wrote 3 original sentences to practise: ${TARGETS[s.cat]} (${CATS[s.cat]}). Check grammar, and in "overall" say whether they used the target structure correctly.`);
    save();
  }),
  'ses-end': () => { const s = S.session; s.finished = true; markActivity('session', s.cat); save(); render(); window.scrollTo(0, 0); toast('Session logged for today!'); },
  // Extra drills
  'extra-bank': () => { clearRunState(); const cats = weakestCats().slice(0, 2); newQuiz('extra_bank', shuffle(pickBank(cats, 5))); V.view = {t: 'check', k: 'extra_bank', from: 'home'}; render(); window.scrollTo(0, 0); },
  'extra-ai': () => {
    if (!SET.key) { toast('Add a Gemini API key in Settings first.'); return A['go-set'](); }
    run('Generating 5 questions from your error log...', async () => {
      const top = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 6);
      const cats = top.length ? [...new Set(top.map(l => l.cat).filter(c => CATS[c]))] : weakestCats().slice(0, 2);
      const items = await aiItems(5, cats.length ? cats : weakestCats().slice(0, 2), {patterns: top.map(l => l.pattern)});
      newQuiz('extra_ai', items);
      V.view = {t: 'check', k: 'extra_ai', from: 'home'};
    });
  },
  // Reading
  'book-open': el => { clearRunState(); V.view = {t: 'book', id: el.dataset.id}; render(); window.scrollTo(0, 0); },
  'book-set': el => {
    clearRunState();
    const b = BOOKS.find(x => x.id === V.view.id), set = b.sets.find(x => x.id === el.dataset.id);
    const P = set.passages || {};
    const T = set.talks || [];
    const items = set.items.map((it, i) => Object.assign({id: 'k' + set.id + '_' + i}, it, it.p && P[it.p] ? {ps: P[it.p].text, pt: P[it.p].title} : {}, it.tk != null && T[it.tk] ? {tt: T[it.tk].text, ttt: T[it.tk].title} : {}));
    const cur = S.quizzes.book;
    if (!(cur && cur.set === set.id && !cur.done)) newQuiz('book', items, {set: set.id});
    V.view = {t: 'bookq', book: b.id, set: set.id, title: set.title, note: set.note}; render(); window.scrollTo(0, 0);
  },
  'pl-back': () => { const a = $('#pl-a'); if (a) a.currentTime = Math.max(0, a.currentTime - 5); },
  'pl-del': async () => { if (!PL.set || !confirm('Remove the audio for this set from this phone?')) return; await audPut(PL.set.id, null); PL.tracks = null; plDraw(); },
  'book-back': () => { clearRunState(); V.view = {t: 'book', id: V.view.book}; render(); window.scrollTo(0, 0); },
  'book-del': el => { if (!confirm('Remove this book from this device? You can re-import it anytime.')) return; BOOKS = BOOKS.filter(b => b.id !== el.dataset.id); saveBooks(); V.view = null; render(); },
  'mat-add': () => { clearRunState(); V.view = {t: 'add'}; V.tmp.extract = null; render(); window.scrollTo(0, 0); },
  'add-mode': el => { clearRunState(); V.tmp.addMode = el.dataset.v; V.tmp.extract = null; render(); },
  'add-paste': async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) return toast('Clipboard is empty.');
      DRF.addText = t; saveDraft();
      const ta = $('#add-text'); if (ta) ta.value = t;
      const wcEl = $('#add-wc'); if (wcEl) wcEl.textContent = countWords(t).toLocaleString('en-US') + ' words';
      toast('Text pasted.');
    } catch { toast('Browser blocked clipboard access. Paste manually (Ctrl+V / long press).'); }
  },
  'add-save-text': () => {
    const text = $('#add-text').value.trim(); if (!text) return toast('Paste the article text first.');
    const title = $('#add-title').value.trim() || text.split(/\s+/).slice(0, 6).join(' ') + '…';
    DRF.addTitle = ''; DRF.addText = ''; saveDraft();
    addMat({title, text, src: 'text'});
  },
  'add-fetch': () => {
    const url = $('#add-url').value.trim(); V.tmp.url = url;
    if (!/^https?:\/\//.test(url)) return toast('Enter a valid URL starting with https://');
    run('Fetching article...', async () => { const r = await aiFetchUrl(url); V.tmp.extract = {title: r.title, text: r.text, src: 'link', url}; });
  },
  'add-ocr': () => {
    const files = [...($('#add-file').files || [])]; if (!files.length) return toast('Select a photo or PDF first.');
    run('Extracting text from ' + files.length + ' file(s)...', async () => { const r = await aiExtract(files); V.tmp.extract = {title: r.title || 'Book page', text: r.text, src: 'file'}; });
  },
  'add-save-ex': () => { const e = V.tmp.extract; addMat({title: $('#ex-title').value.trim() || e.title, text: $('#ex-text').value.trim(), src: e.src, url: e.url}); },
  'mat-open': el => { clearRunState(); V.view = {t: 'mat', id: el.dataset.id}; V.tmp.matMode = 'read'; V.tmp.sel = ''; V.tmp.vlist = null; V.tmp.para = null; V.tmp.resp = null; render(); window.scrollTo(0, 0); },
  'mat-mode': el => {
    clearRunState();
    const mode = el.dataset.v; const force = el.dataset.force === '1';
    V.tmp.matMode = mode;
    const m = S.mats.find(x => x.id === V.view.id);
    const qk = 'mat_' + m.id;
    if (!SET.key || mode === 'read' || mode === 'resp') return render();
    if (mode === 'quiz' && (force || !(S.quizzes[qk] && !S.quizzes[qk].done))) {
      return run('Generating questions from reading...', async () => { newQuiz(qk, await aiItems(6, weakestCats().slice(0, 4), {text: m.text}), {mat: m.id}); });
    }
    if (mode === 'vocab' && !V.tmp.vlist) return run('Selecting high-value vocabulary...', async () => {
      const r = await gemini({json: true, prompt: `From the text below, pick 8 words, phrases or collocations that are worth learning to use actively at B2+/C1 level (useful in academic, professional or IELTS writing; not rare jargon or names). Return JSON: {"items":[{"term":"...","meaning":"simple English definition","id":"Indonesian equivalent","example":"the sentence from the text where it appears","note":"collocation, preposition or register tip"}]}\nTEXT:\n${TQ}${trimPassage(m.text, 4500)}${TQ}`});
      V.tmp.vlist = r.items || [];
    });
    if (mode === 'para' && !V.tmp.para) return run('Picking sentences to paraphrase...', async () => {
      const r = await gemini({json: true, prompt: `From the text below, choose 3 sentences that are good for paraphrasing practice (rich in structure, 15-35 words, meaningful on their own). Copy them exactly. Return JSON: {"sentences":["...","...","..."]}\nTEXT:\n${TQ}${trimPassage(m.text, 4500)}${TQ}`});
      V.tmp.para = {sents: (r.sentences || []).slice(0, 3), ans: [], fb: []};
    });
    render();
  },
  'vlist-save': el => { const v = V.tmp.vlist[+el.dataset.i]; const m = S.mats.find(x => x.id === V.view.id); S.vocab.push({id: uid(), term: v.term, senses: v.meaning ? [v.meaning] : [], meaning: v.meaning || '', idn: v.id || '', example: v.example || '', ctx: v.example || '', usage: v.note || '', note: v.note || '', date: today(), mat: m && m.title}); v.saved = true; save(); render(); },
  'para-check': el => {
    const i = +el.dataset.i, P = V.tmp.para, ans = (P.ans[i] || '').trim();
    if (!ans) return toast('Write your paraphrase first.');
    run('Checking paraphrase...', async () => { P.fb[i] = await aiCorrect([ans], `Paraphrase practice. Original sentence: "${P.sents[i]}". Check the learner's paraphrase for grammar. In "overall", say whether the meaning is preserved and whether the wording and structure are different enough from the original (paraphrasing, not copying). Suggest one better paraphrase as a style issue if useful.`); });
  },
  'resp-check': () => {
    const R = V.tmp.resp || {}; const m = S.mats.find(x => x.id === V.view.id);
    if (!(R.text || '').trim()) return toast('Write your response first.');
    run('Checking your response...', async () => { R.fb = await aiCorrect([R.text.trim()], `The learner read an article titled "${m.title}" and wrote a short summary and opinion (80-150 words). Check grammar. In "overall", also comment briefly on coherence: is the main argument summarised accurately and is the opinion clearly supported?`); V.tmp.resp = R; });
  },
  'vocab-sel': () => {
    const t = (V.tmp.sel || '').trim().replace(/\s+/g, ' ');
    if (!t) return toast('Highlight a word or phrase in the article first.');
    if (t.split(' ').length > 8) return toast('Select a shorter word or phrase (max 8 words).');
    const m = S.mats.find(x => x.id === V.view.id);
    const sents = m.text.split(/(?<=[.!?])\s+(?=[A-Z"“])|\n+/);
    const sent = sents.find(s => s.includes(t)) || '';
    if (S.vocab.some(v => v.term.toLowerCase() === t.toLowerCase())) return toast('"' + t + '" is already in your vocabulary.');
    S.vocab.push({id: uid(), term: t, ctx: sent.trim().slice(0, 260), meaning: '', date: today(), mat: m.title}); save();
    V.tmp.sel = '';
    const fb = $('#float-vocab'); if (fb) { fb.textContent = '+ Save word'; fb.classList.add('idle'); }
    toast('Saved "' + t + '" to Notes › Vocabulary.');
  },
  'mat-del': () => { if (!confirm('Delete this reading?')) return; S.mats = S.mats.filter(x => x.id !== V.view.id); V.view = null; save(); render(); },
  // Write + IELTS 40:00 timer
  'w-kind': el => { clearRunState(); V.tmp.w.kind = el.dataset.v; V.tmp.w.fb = null; DRF.wKind = el.dataset.v; saveDraft(); render(); },
  'ielts-toggle': () => {
    if (V.tmp.ieltsRun) {
      V.tmp.ieltsSec = V.tmp.ieltsEnd ? Math.max(0, Math.floor((V.tmp.ieltsEnd - Date.now()) / 1000)) : V.tmp.ieltsSec;
      V.tmp.ieltsRun = false; V.tmp.ieltsEnd = null;
    } else {
      if (V.tmp.ieltsSec <= 0) V.tmp.ieltsSec = 40 * 60;
      V.tmp.ieltsRun = true; V.tmp.ieltsEnd = Date.now() + V.tmp.ieltsSec * 1000;
    }
    const btn = $('#ielts-toggle'); if (btn) btn.textContent = V.tmp.ieltsRun ? 'Pause' : 'Start';
    updateIeltsClock();
  },
  'ielts-reset': () => {
    V.tmp.ieltsRun = false; V.tmp.ieltsEnd = null; V.tmp.ieltsSec = 40 * 60;
    const btn = $('#ielts-toggle'); if (btn) btn.textContent = 'Start';
    updateIeltsClock();
  },
  'w-topic': () => run('Generating IELTS prompt...', async () => { V.tmp.w.topic = await gemini({prompt: 'Give one realistic IELTS Writing Task 2 question (like the real exam), preferably related to technology, education, work, environment or society. Output only the question text, no intro.'}); }),
  'w-check': () => {
    const W = V.tmp.w; const text = W.text.trim(); if (!text) return;
    const task = {casual: 'Casual writing (message or personal opinion). Keep the casual tone; only fix grammar.', pro: 'Professional writing (email or work message). Check grammar, and suggest style improvements for a clear, polite professional tone.', acad: 'Academic writing. Check grammar, and suggest style improvements for academic register (hedging, cohesion, precise wording) without making it unnecessarily complicated.', ielts: `IELTS Writing Task 2 essay${W.topic ? ' answering: "' + W.topic + '"' : ''}. Check grammar. In "overall", give brief, honest comments on task response, coherence and cohesion, lexical resource and grammatical range and accuracy, and say what would most raise the score. Do not give an exact band score from one essay; at most an approximate band range with a clear caveat.`}[W.kind];
    run('Reviewing your writing...', async () => { W.fb = await aiCorrect([text], task); S.writes.push({d: today(), text: text.slice(0, 3000), fb: W.fb}); if (S.writes.length > 30) S.writes.shift(); save(); });
  },
  // Notes
  'log-mode': el => { clearRunState(); V.tmp.logMode = el.dataset.v; V.tmp.logQuiz = false; V.tmp.vaddForm = false; V.tmp.vedit = null; V.tmp.vuse = null; render(); },
  'log-add': () => { V.tmp.logAdd = !V.tmp.logAdd; render(); },
  'log-add-save': () => {
    const w = $('#la-wrong').value.trim(), r = $('#la-right').value.trim(); if (!w || !r) return toast('Enter both incorrect and correct versions.');
    S.log.push({id: uid(), pattern: $('#la-why').value.trim() || 'Manual: ' + CATS[$('#la-cat').value], cat: $('#la-cat').value, wrong: w, right: r, why: $('#la-why').value.trim(), n: 1, first: today(), last: today()});
    V.tmp.logAdd = false; save(); render();
  },
  'log-del': el => { if (!confirm('Delete this error log entry?')) return; S.log = S.log.filter(l => l.id !== el.dataset.id); save(); render(); },
  'log-practice': () => {
    const top = S.log.slice().sort((a, b) => b.n - a.n).slice(0, 6);
    const cats = [...new Set(top.map(l => l.cat).filter(c => CATS[c]))];
    if (!SET.key) { newQuiz('log', shuffle(pickBank(cats.length ? cats : weakestCats().slice(0, 2), 5))); V.tmp.logQuiz = true; return render(); }
    run('Generating drill from error log...', async () => { newQuiz('log', await aiItems(5, cats.length ? cats : weakestCats().slice(0, 2), {patterns: top.map(l => `${l.pattern} (e.g. "${l.wrong}" -> "${l.right}")`)})); V.tmp.logQuiz = true; });
  },
  'v-add': () => {
    const t = $('#v-new').value.trim(); if (!t) return toast('Type a word or phrase first.');
    S.vocab.push({id: uid(), term: t, syllables: '', ipa: '', pos: '', usage: '', forms: '', senses: [], meaning: '', example: '', ctx: '', note: '', idn: '', date: today()});
    save(); render(); toast('Added "' + t + '" — add your own definition or fill with AI.');
  },
  'v-add-full-toggle': () => { V.tmp.vaddForm = !V.tmp.vaddForm; V.tmp.vedit = null; render(); },
  'v-add-full-cancel': () => { V.tmp.vaddForm = false; render(); },
  'v-add-full-save': () => {
    const f = readDictForm('add');
    if (!f.term) return toast('Word / phrase is required.');
    S.vocab.push(Object.assign({id: uid(), ctx: '', mat: '', date: today()}, f));
    V.tmp.vaddForm = false; save(); render(); toast('Saved "' + f.term + '" to Vocabulary.');
  },
  'v-edit': el => { V.tmp.vedit = el.dataset.id; V.tmp.vuse = null; V.tmp.vaddForm = false; render(); },
  'v-edit-cancel': () => { V.tmp.vedit = null; render(); },
  'v-edit-save': el => {
    const v = S.vocab.find(x => x.id === el.dataset.id); if (!v) return;
    const f = readDictForm('ed');
    if (!f.term) return toast('Word / phrase cannot be empty.');
    Object.assign(v, f);
    V.tmp.vedit = null; save(); render(); toast('Updated "' + v.term + '".');
  },
  'v-speak': el => speakWord(el.dataset.w),
  'v-del': el => {
    S.vocab = S.vocab.filter(v => v.id !== el.dataset.id);
    if (V.tmp.vedit === el.dataset.id) V.tmp.vedit = null;
    if (V.tmp.vuse === el.dataset.id) V.tmp.vuse = null;
    save(); render();
  },
  'v-fill': el => run('Looking up dictionary entry...', async () => {
    const v = S.vocab.find(x => x.id === el.dataset.id); if (!v) return;
    const r = await gemini({json: true, prompt: `Create a concise learner's dictionary entry for the English word or phrase "${v.term}"${v.ctx ? ' as used in: "' + v.ctx + '"' : ''}.
Return JSON: {"syllables":"syllable-dotted headword like de·clut·ter (or same as term if phrase)","ipa":"IPA pronunciation like /ˌdiːˈklʌt.ər/","pos":"one of: verb, noun, adjective, adverb, phrase / idiom, collocation, preposition","usage":"short collocation and register pill like: often used with: risk, impact · formal","forms":"key inflections if helpful like: mitigated (past) · mitigating (present participle), or empty string","senses":["clear B2/C1 English definition 1","optional definition 2 if distinct"],"example":"one natural example sentence about work, research, technology or everyday life","id":"natural Indonesian equivalent"}`});
    const senses = Array.isArray(r.senses) ? r.senses.map(x => String(x || '').trim()).filter(Boolean) : (r.meaning ? [String(r.meaning).trim()] : []);
    const usage = r.usage || r.note || '';
    Object.assign(v, {
      syllables: r.syllables || v.syllables || '',
      ipa: r.ipa || v.ipa || '',
      pos: r.pos || v.pos || '',
      usage,
      forms: r.forms || '',
      senses,
      meaning: senses[0] || v.meaning || '',
      note: usage,
      example: r.example || v.example || '',
      idn: r.id || v.idn || ''
    });
    V.tmp.vedit = null;
    save(); toast('Dictionary card filled.');
  }),
  'v-use': el => { V.tmp.vuse = V.tmp.vuse === el.dataset.id ? null : el.dataset.id; V.tmp.vedit = null; V.tmp.vuseText = ''; V.tmp.vuseFb = null; render(); },
  'v-use-close': () => { V.tmp.vuse = null; V.tmp.vuseFb = null; render(); },
  'v-use-check': el => {
    const v = S.vocab.find(x => x.id === el.dataset.id), t = (V.tmp.vuseText || '').trim(); if (!t) return toast('Write your sentence first.');
    run('Checking your sentence...', async () => { V.tmp.vuseFb = await aiCorrect([t], `Vocabulary practice: the learner used "${v.term}" in an original sentence. Check grammar, and in "overall" say whether "${v.term}" is used naturally and correctly (meaning, collocation, register).`); });
  },
  // Plan reset
  'plan-reset': () => { if (!confirm('Restart the 4-week plan from today?')) return; S.start = today(); save(); render(); },
  // Settings (validate API key before saving; combines v11 multi-model test + v8 flash-lite default & Cancel support)
  'set-key-save': () => {
    const candidateKey = $('#set-key').value.trim();
    const candidateModel = $('#set-model').value || SET.model;
    const hadList = SET.models && SET.models.length > 0;
    V.tmp.keyInput = candidateKey;
    if (!candidateKey) { SET.key = ''; saveSet(); V.tmp.keyInput = null; return render(); }
    run('Testing connection...', async () => {
      const ctl0 = new AbortController(); V.ctl = ctl0; V.cancelled = false;
      const tm0 = setTimeout(() => ctl0.abort(), 30000);
      let r, d;
      try {
        r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {headers: {'x-goog-api-key': candidateKey}, signal: ctl0.signal});
        d = await r.json().catch(() => ({}));
      } catch (e) {
        if (e.name === 'AbortError' && V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; throw ce; }
        throw new Error(e.name === 'AbortError' ? 'Connection test timed out. Check your internet and try again.' : 'Could not connect. Check your internet connection.');
      } finally { clearTimeout(tm0); if (V.ctl === ctl0) V.ctl = null; }
      if (!r.ok) throw new Error(friendlyError(r.status, d.error && d.error.message));
      const ms = (d.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''))
        .filter(n => /^gemini/.test(n) && !/(tts|image|live|audio|embed|transcribe|robotics|computer|native)/i.test(n));
      let chosen = (hadList && ms.includes(candidateModel)) ? candidateModel : pickPreferredModel(ms);
      SET.key = candidateKey; SET.model = chosen; if (ms.length) SET.models = ms;
      V.tmp.keyInput = null; saveSet();
      const tries = [chosen, ...ms.filter(n => n !== chosen && /lite/.test(n) && !/preview|exp/.test(n)).slice(0, 2), ...ms.filter(n => n !== chosen && /flash/.test(n) && !/lite|preview|exp/.test(n)).slice(0, 1)];
      let lastMsg = '';
      for (const m of [...new Set(tries)]) {
        if (V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; throw ce; }
        V.busy = 'Testing ' + m + '...'; render();
        const ctl = new AbortController(); V.ctl = ctl; const tm = setTimeout(() => ctl.abort(), 30000);
        try {
          const tr = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(m) + ':generateContent', {
            method: 'POST', headers: {'content-type': 'application/json', 'x-goog-api-key': candidateKey}, signal: ctl.signal,
            body: JSON.stringify({contents: [{role: 'user', parts: [{text: 'Reply with OK.'}]}]})});
          const td = await tr.json().catch(() => ({}));
          if (tr.ok) { SET.model = m; saveSet(); toast('Connected! Model: ' + m); return; }
          lastMsg = friendlyError(tr.status, td.error && td.error.message) + (td.error && td.error.message ? ' (' + td.error.message.slice(0, 120) + ')' : '');
          if (tr.status === 400 || tr.status === 403) { SET.key = ''; saveSet(); throw new Error(lastMsg); }
        } catch (e) {
          if (e.name === 'AbortError' && V.cancelled) { const ce = new Error('CANCELLED'); ce.isCancel = true; throw ce; }
          if (!SET.key) throw e;
          lastMsg = lastMsg || (e.name === 'AbortError' ? 'The model took too long to answer.' : 'Could not connect.');
        } finally { clearTimeout(tm); if (V.ctl === ctl) V.ctl = null; }
      }
      throw new Error('Your key is valid and saved ✓. But Gemini could not answer the test right now: ' + lastMsg + ' AI features will work once Google\'s servers recover. Try again later, or pick a "lite" model below.');
    });
  },
  'set-key-del': () => { if (!confirm('Remove API key from this device?')) return; SET.key = ''; V.tmp.keyInput = null; saveSet(); render(); },
  'set-profile-save': () => { SET.profile = $('#set-profile').value.trim() || DEFAULT_PROFILE; saveSet(); toast('Profile saved.'); },
  export: () => {
    const data = JSON.stringify({app: 'english-coach', v: 1, at: new Date().toISOString(), profile: SET.profile, state: S});
    const name = 'english-coach-backup-' + today() + '.json';
    try { const file = new File([data], name, {type: 'application/json'}); if (navigator.canShare && navigator.canShare({files: [file]})) { navigator.share({files: [file]}).catch(() => {}); return; } } catch {}
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type: 'application/json'})); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  },
  reset: () => { if (!confirm('Delete ALL practice data, error log, vocabulary, and readings? This cannot be undone.')) return; S = fresh(); save(); toast('All data cleared.'); go('home'); }
};

function addMat(m) {
  if (!m.text) return toast('Text is empty.');
  if (m.text.length > 40000) { m.text = m.text.slice(0, 40000); toast('Text trimmed to 40,000 characters.'); }
  m.id = uid(); m.date = today(); S.mats.push(m); save();
  V.tmp.extract = null; V.tmp.url = ''; V.view = {t: 'mat', id: m.id}; V.tmp.matMode = 'read'; render(); window.scrollTo(0, 0);
}

function updateIeltsClock() {
  const el = $('#ielts-clock');
  if (!el) return;
  const s = V.tmp.ieltsRun && V.tmp.ieltsEnd ? Math.max(0, Math.floor((V.tmp.ieltsEnd - Date.now()) / 1000)) : V.tmp.ieltsSec;
  el.textContent = fmtClock(s);
  el.classList.toggle('warn', s <= 600 && s > 300);
  el.classList.toggle('up', s <= 300);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el || el.disabled) return;
  const f = A[el.dataset.a];
  if (f) { e.preventDefault(); pulsePop(el); f(el); }
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-a]')) {
    e.preventDefault(); const f = A[e.target.dataset.a]; if (f) { pulsePop(e.target); f(e.target); }
    return;
  }
  // Ctrl/Cmd + Enter shortcuts inside editors
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const k = e.target.dataset && e.target.dataset.in;
    if (k === 'w-text') { const b = $('[data-a="w-check"]'); if (b && !b.disabled) { e.preventDefault(); A['w-check'](); } return; }
    if (k === 'resp') { const b = $('[data-a="resp-check"]'); if (b && !b.disabled) { e.preventDefault(); A['resp-check'](); } return; }
    if (k === 'q-t') {
      const kind = e.target.dataset.k; const q = S.quizzes[kind];
      if (q) { e.preventDefault(); if (q.idx < q.items.length - 1) A['q-next']({dataset: {k: kind}}); else A['q-finish']({dataset: {k: kind}}); }
      return;
    }
  }
  if (e.key === 'Enter') {
    if (e.target.id === 'v-new') { e.preventDefault(); A['v-add'](); return; }
    if (e.target.id === 'add-url') { e.preventDefault(); A['add-fetch'](); return; }
    if (e.target.id === 'set-key') { e.preventDefault(); A['set-key-save'](); return; }
  }
  // Desktop quiz keyboard navigation when not typing in an input/textarea
  if (!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const qEl = $('[data-active-quiz]');
    if (qEl) {
      const kind = qEl.dataset.activeQuiz, q = S.quizzes[kind];
      if (q && !q.done) {
        const it = q.items[q.idx];
        if (e.key === 'ArrowLeft' && q.idx > 0) { e.preventDefault(); A['q-prev']({dataset: {k: kind}}); }
        else if (e.key === 'ArrowRight' && q.idx < q.items.length - 1) { e.preventDefault(); A['q-next']({dataset: {k: kind}}); }
        else if (it && it.t) {
          const map = {a: 0, b: 1, c: 2, d: 3, '1': 0, '2': 1, '3': 2, '4': 3};
          const pick = map[e.key.toLowerCase()];
          if (pick != null && (!it.o || pick < it.o.length)) { e.preventDefault(); A['q-c']({dataset: {k: kind, v: String(pick)}}); }
        }
      }
    }
  }
});
document.addEventListener('toggle', e => {
  const d = e.target;
  if (d.dataset && d.dataset.ps && d.closest('.card')) V.tmp.psClosed = !d.open;
  if (d.dataset && d.dataset.planFold) V.tmp.planOpen = d.open;
}, true);
document.addEventListener('input', e => {
  const el = e.target, k = el.dataset && el.dataset.in;
  if (!k) return;
  if (k === 'q-t') { const q = S.quizzes[el.dataset.k]; q.ans[q.idx].t = el.value; save(); }
  else if (k === 'ses-sent') { S.session.sents[+el.dataset.i] = el.value; save(); }
  else if (k === 'w-text') {
    V.tmp.w.text = el.value; DRF.wText = el.value; saveDraft();
    const b = $('[data-a="w-check"]'); if (b) b.disabled = !SET.key || !!V.busy || !el.value.trim();
    const wc = $('#w-wc');
    if (wc) {
      wc.textContent = writeWcText(el.value, V.tmp.w.kind) + ' · Draft autosaved';
      wc.classList.toggle('wc-ok', V.tmp.w.kind === 'ielts' && countWords(el.value) >= 250);
    }
  }
  else if (k === 'add-title') { DRF.addTitle = el.value; saveDraft(); }
  else if (k === 'add-text') {
    DRF.addText = el.value; saveDraft();
    const wc = $('#add-wc'); if (wc) wc.textContent = countWords(el.value) ? countWords(el.value).toLocaleString('en-US') + ' words' : 'No text yet';
  }
  else if (k === 'para') V.tmp.para.ans[+el.dataset.i] = el.value;
  else if (k === 'resp') {
    V.tmp.resp = V.tmp.resp || {}; V.tmp.resp.text = el.value;
    const wc = $('#resp-wc');
    if (wc) { const n = countWords(el.value); wc.textContent = `${n} / 80–150 words`; wc.classList.toggle('wc-ok', n >= 80); }
  }
  else if (k === 'vuse') V.tmp.vuseText = el.value;
});
document.addEventListener('change', async e => {
  if (e.target.classList && e.target.classList.contains('cd-file')) {
    const cd = +e.target.dataset.cd, fs = [...e.target.files]; if (!fs.length) return;
    const num = f => { const m = f.name.replace(/\.[^.]+$/, '').match(/(\d+)(?!.*\d)/); return m ? +m[1] : null; };
    const b = BOOKS.find(x => V.view && x.id === V.view.id) || BOOKS[0];
    const sets = b.sets.filter(x => x.audio && x.cd === cd);
    let n = 0, miss = [];
    toast('Saving CD ' + cd + ' audio...');
    try {
      for (const st of sets) {
        const pick = st.cdt.map(t => fs.find(f => num(f) === t)).filter(Boolean);
        if (pick.length !== st.cdt.length) { miss.push(st.title); continue; }
        const tr = []; for (const f of pick) tr.push({name: 'CD ' + cd + ' · ' + f.name.replace(/\.[^.]+$/, ''), type: f.type, buf: await f.arrayBuffer()});
        await audPut(st.id, tr); n++;
      }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      PL.set = null; render();
      toast(miss.length ? `CD ${cd}: ${n} sets saved. Missing tracks for ${miss.length} set(s) — select all tracks in the folder.` : `CD ${cd}: audio saved for ${n} sets.`);
    } catch (err) { toast('Could not save audio: ' + (err.message || err)); }
    return;
  }
  if (e.target.id === 'pl-sel') { PL.i = +e.target.value; plDraw(); return; }
  if (e.target.id === 'pl-file') {
    const fs = [...e.target.files].sort((x, y) => x.name.localeCompare(y.name, undefined, {numeric: true})); if (!fs.length || !PL.set) return;
    const st = PL.set;
    try {
      const tr = []; for (const f of fs) tr.push({name: f.name.replace(/\.[^.]+$/, ''), type: f.type, buf: await f.arrayBuffer()});
      await audPut(st.id, tr); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      if (PL.set === st) { PL.tracks = tr; PL.i = 0; plDraw(); } toast('Audio saved on this phone.');
    } catch (err) { toast('Could not save audio: ' + (err.message || err)); }
    return;
  }
  if (e.target.id === 'set-model') { SET.model = e.target.value; saveSet(); toast('Model: ' + SET.model); }
  if (e.target.id === 'add-file') {
    const fs = [...(e.target.files || [])];
    const info = $('#add-file-info');
    if (info) info.textContent = fs.length ? fs.length + ' file(s) selected: ' + fs.map(f => f.name).join(', ').slice(0, 80) : 'Supports JPG, PNG, and PDF (max 15 MB)';
  }
  if (e.target.id === 'import') {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'english-coach') throw new Error();
      if (d.state) { if (!confirm('Replace all data on this device with the backup file?')) return; S = Object.assign(fresh(), d.state); }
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
      saveSet(); save(); toast('Data imported successfully.'); render();
    } catch { toast('Unrecognised file. Choose an English Coach backup (.json).'); }
  }
});
document.addEventListener('selectionchange', () => {
  const s = window.getSelection(); const r = $('#reading');
  if (!r) return;
  if (s && s.rangeCount && r.contains(s.anchorNode) && s.toString().trim()) {
    const clean = s.toString().trim().replace(/\s+/g, ' ');
    V.tmp.sel = clean;
    const fb = $('#float-vocab');
    if (fb) {
      fb.textContent = '+ Save "' + (clean.length > 22 ? clean.slice(0, 22) + '…' : clean) + '"';
      fb.classList.remove('idle');
    }
  }
});

// Unified 1-second timer tick (Busy elapsed, Daily Session, Timed Mock Test, IELTS 40:00 Timer)
setInterval(() => {
  if (V.busy && V.busyAt) {
    const bs = $('#busy-sec');
    if (bs) bs.textContent = Math.max(0, Math.floor((Date.now() - V.busyAt) / 1000)) + 's';
  }
  const st = $('#timer'); const s = S.session;
  if (st && s && !s.finished && !V.hideSes) {
    const left = stepLeft(s);
    st.textContent = fmtT(left); st.classList.toggle('up', left < 0);
  }
  if (V.view && V.view.k === 'mock' && S.quizzes.mock && !S.quizzes.mock.done) {
    const mq = S.quizzes.mock;
    const left = mockLeft(mq);
    const mt = $('#mock-timer');
    if (mt) {
      mt.textContent = fmtClock(left);
      mt.classList.toggle('warn', left <= 120 && left > 30);
      mt.classList.toggle('up', left <= 30);
    }
    if (left <= 0 && mq.endAt) finishQuiz('mock', true);
  }
  if (V.tmp.ieltsRun && V.tmp.ieltsEnd) {
    const left = Math.max(0, Math.floor((V.tmp.ieltsEnd - Date.now()) / 1000));
    V.tmp.ieltsSec = left;
    updateIeltsClock();
    if (left <= 0) {
      V.tmp.ieltsRun = false; V.tmp.ieltsEnd = null;
      const btn = $('#ielts-toggle'); if (btn) btn.textContent = 'Start';
      toast('40 minutes up! Wrap up and check your essay.');
    }
  }
}, 1000);

render();
