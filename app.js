import { firebaseConfig, OWNER_EMAIL } from './firebase-config.js';
const DEMO = location.hostname === 'localhost' && location.search.includes('demo');
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 2200); };
const ICON = '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>';

let accounts = [], txs = [], view = { page: 'home' }, search = '', user = null, db = null, api = null;

/* ---------- data layer ---------- */
async function initData() {
  if (DEMO) {
    user = { email: OWNER_EMAIL };
    accounts = [{ id: 'a1', name: 'محمد زمان' }, { id: 'a2', name: 'نعيم' }, { id: 'a3', name: 'شفيق' }];
    txs = [{ id: 't1', accountId: 'a1', date: '2026-12-01', kind: 'cr', amount: 1500, note: 'دفعة تحويل' }, { id: 't2', accountId: 'a1', date: '2026-12-01', kind: 'db', amount: 900, note: 'رسوم تجديد إقامة' }, { id: 't3', accountId: 'a2', date: '2026-11-30', kind: 'db', amount: 450, note: 'تأمين طبي' }];
    api = {
      addAccount: async n => { accounts.push({ id: 'a' + Date.now(), name: n }); },
      renameAccount: async (id, n) => { accounts.find(a => a.id === id).name = n; },
      delAccount: async id => { accounts = accounts.filter(a => a.id !== id); txs = txs.filter(t => t.accountId !== id); },
      saveTx: async (id, d) => { if (id) Object.assign(txs.find(t => t.id === id), d); else txs.push({ id: 't' + Date.now(), ...d }); },
      delTx: async id => { txs = txs.filter(t => t.id !== id); }, signOut: async () => { }
    };
    if (location.hash === '#a1') view = { page: 'acc', id: 'a1' };
    return render();
  }
  const V = '10.12.2';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)]);
  const fa = initializeApp(firebaseConfig, 'office');
  const auth = A.getAuth(fa); db = F.getFirestore(fa);
  const ca = F.collection(db, 'office_accounts'), ct = F.collection(db, 'office_tx');
  let unsubs = [];
  api = {
    login: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    signOut: () => A.signOut(auth),
    addAccount: n => F.addDoc(ca, { name: n, createdAt: Date.now() }),
    renameAccount: (id, n) => F.updateDoc(F.doc(ca, id), { name: n }),
    delAccount: async id => { for (const t of txs.filter(t => t.accountId === id)) await F.deleteDoc(F.doc(ct, t.id)); await F.deleteDoc(F.doc(ca, id)); },
    saveTx: (id, d) => id ? F.updateDoc(F.doc(ct, id), d) : F.addDoc(ct, { ...d, createdAt: Date.now() }),
    delTx: id => F.deleteDoc(F.doc(ct, id))
  };
  A.onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f()); unsubs = []; user = u;
    if (!u) { accounts = []; txs = []; return render(); }
    if (u.email !== OWNER_EMAIL) return render();
    unsubs.push(F.onSnapshot(ca, s => { accounts = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => toast('تعذر تحميل الحسابات')));
    unsubs.push(F.onSnapshot(ct, s => { txs = s.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => toast('تعذر تحميل العمليات')));
    render();
  });
  render();
}

/* ---------- helpers ---------- */
const balOf = id => txs.filter(t => t.accountId === id).reduce((s, t) => s + (t.kind === 'cr' ? 1 : -1) * Number(t.amount || 0), 0);
const balHtml = b => b === 0 ? '<span class="zero">0</span>' : `<span class="${b > 0 ? 'pos' : 'neg'}">${fmt(b)} ${b > 0 ? 'له' : 'عليه'}</span>`;

/* ---------- views ---------- */
function render() {
  if (!user) return renderLogin();
  if (user.email !== OWNER_EMAIL) return renderDenied();
  app.innerHTML = `<div class="wrap">${top()}${view.page === 'acc' ? accView() : homeView()}</div>`;
  bind();
}
function top() {
  return `<div class="top"><div class="brand"><div class="logo">${ICON}</div>حساب المكتب</div><button class="btn sm" data-a="out">خروج</button></div>`;
}
function renderLogin() {
  app.innerHTML = `<div class="login"><div class="ic">${ICON}</div><h1>حساب المكتب</h1><p>حسابات عملاء المكتب وعملياتهم وأرصدتهم في مكان واحد.</p><button class="btn gold" data-a="login">تسجيل الدخول بجوجل</button><div class="note">الدخول لصاحب الحساب فقط.</div></div>`;
  bind();
}
function renderDenied() {
  app.innerHTML = `<div class="login"><h1 style="font-size:26px">غير مصرّح</h1><p>هذا الحساب غير مسموح له بالدخول.</p><button class="btn" data-a="out">تسجيل خروج</button></div>`;
  bind();
}
function homeView() {
  const q = search.trim();
  const list = accounts.filter(a => !q || a.name.includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const bals = accounts.map(a => balOf(a.id));
  const owedToUs = bals.filter(b => b < 0).reduce((s, b) => s - b, 0), weOwe = bals.filter(b => b > 0).reduce((s, b) => s + b, 0);
  return `<div class="stats"><div class="stat"><small>الحسابات</small><b>${accounts.length}</b></div><div class="stat"><small>عليهم</small><b class="neg">${fmt(owedToUs)}</b></div><div class="stat"><small>لهم</small><b class="pos">${fmt(weOwe)}</b></div></div>
  <div class="bar"><input id="q" placeholder="ابحث باسم الحساب" value="${esc(search)}"><button class="btn gold" data-a="newacc">+ حساب</button></div>
  <div class="list">${list.length ? list.map(a => `<div class="row" data-a="open" data-id="${a.id}"><div><div class="name">${esc(a.name)}</div><div class="sub">${txs.filter(t => t.accountId === a.id).length} عملية</div></div><div class="amt">${balHtml(balOf(a.id))}</div></div>`).join('') : `<div class="empty">${accounts.length ? 'لا نتائج' : 'لا توجد حسابات بعد.<br>اضغط «+ حساب» لإضافة أول حساب.'}</div>`}</div>`;
}
function accView() {
  const a = accounts.find(x => x.id === view.id);
  if (!a) { view = { page: 'home' }; return homeView(); }
  const list = txs.filter(t => t.accountId === a.id).sort((x, y) => (y.date || '').localeCompare(x.date || '') || (y.createdAt || 0) - (x.createdAt || 0));
  return `<div class="head"><button class="back" data-a="home">→</button><div class="h1">${esc(a.name)}</div><button class="btn sm" data-a="rename">تعديل الاسم</button></div>
  <div class="card bal"><small>الرصيد</small><div class="big">${balHtml(balOf(a.id))}</div></div>
  <div class="bar"><button class="btn gold" style="flex:1" data-a="newtx">+ عملية</button><button class="btn sm danger" data-a="delacc">حذف الحساب</button></div>
  <div class="card">${list.length ? list.map(t => `<div class="tx"><div><div class="name" style="font-size:16px">${esc(t.note || (t.kind === 'cr' ? 'له' : 'عليه'))}</div><div class="sub">${esc(t.date)}</div><div class="acts"><button data-a="edittx" data-id="${t.id}">تعديل</button><button data-a="deltx" data-id="${t.id}">حذف</button></div></div><div class="amt ${t.kind === 'cr' ? 'pos' : 'neg'}">${t.kind === 'cr' ? '+' : '−'}${fmt(Number(t.amount))}</div></div>`).join('') : '<div class="empty">لا توجد عمليات</div>'}</div>`;
}

/* ---------- modals ---------- */
function modal(html) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="sheet">${html}</div>`; m.addEventListener('click', e => { if (e.target === m) m.remove(); }); document.body.appendChild(m); return m; }
function nameModal(title, val, onSave) {
  const m = modal(`<h3>${title}</h3><label>اسم الحساب</label><input id="nm" value="${esc(val)}"><div class="two"><button class="btn" data-x="c">إلغاء</button><button class="btn gold" data-x="s">حفظ</button></div>`);
  $('#nm', m).focus();
  m.onclick = async e => { const x = e.target.dataset.x; if (e.target === m || x === 'c') m.remove(); if (x === 's') { const v = $('#nm', m).value.trim(); if (!v) return toast('اكتب الاسم'); m.remove(); await onSave(v); } };
}
function txModal(t) {
  let kind = t ? t.kind : 'db';
  const m = modal(`<h3>${t ? 'تعديل عملية' : 'عملية جديدة'}</h3><label>النوع</label><div class="seg"><button data-k="db" class="db">عليه</button><button data-k="cr" class="cr">له</button></div><label>المبلغ</label><input id="am" type="number" inputmode="decimal" min="0" step="any" value="${t ? t.amount : ''}"><label>التاريخ</label><input id="dt" type="date" value="${t ? t.date : today()}"><label>البيان</label><input id="nt" value="${esc(t ? t.note : '')}"><div class="two"><button class="btn" data-x="c">إلغاء</button><button class="btn gold" data-x="s">حفظ</button></div>`);
  const setk = () => m.querySelectorAll('[data-k]').forEach(b => b.className = (b.dataset.k === 'cr' ? 'cr' : 'db') + (b.dataset.k === kind ? ' on' : ''));
  setk();
  m.onclick = async e => {
    if (e.target === m || e.target.dataset.x === 'c') return m.remove();
    if (e.target.dataset.k) { kind = e.target.dataset.k; return setk(); }
    if (e.target.dataset.x === 's') {
      const amount = parseFloat($('#am', m).value);
      if (!(amount > 0)) return toast('اكتب مبلغ صحيح');
      const d = { accountId: view.id, kind, amount, date: $('#dt', m).value || today(), note: $('#nt', m).value.trim() };
      m.remove(); try { await api.saveTx(t && t.id, d); if (DEMO) render(); toast('تم الحفظ'); } catch (er) { toast('تعذر الحفظ'); }
    }
  };
}

/* ---------- events ---------- */
function bind() {
  const q = $('#q'); if (q) q.oninput = e => { search = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  app.onclick = async e => {
    const el = e.target.closest('[data-a]'); if (!el) return;
    const a = el.dataset.a, id = el.dataset.id;
    try {
      if (a === 'login') await api.login();
      else if (a === 'out') { await api.signOut(); user = null; render(); }
      else if (a === 'open') { view = { page: 'acc', id }; render(); scrollTo(0, 0); }
      else if (a === 'home') { view = { page: 'home' }; render(); }
      else if (a === 'newacc') nameModal('حساب جديد', '', async n => { await api.addAccount(n); if (DEMO) render(); toast('تمت الإضافة'); });
      else if (a === 'rename') nameModal('تعديل الاسم', accounts.find(x => x.id === view.id).name, async n => { await api.renameAccount(view.id, n); if (DEMO) render(); });
      else if (a === 'delacc') { if (confirm('حذف الحساب وكل عملياته؟')) { await api.delAccount(view.id); view = { page: 'home' }; render(); } }
      else if (a === 'newtx') txModal(null);
      else if (a === 'edittx') txModal(txs.find(t => t.id === id));
      else if (a === 'deltx') { if (confirm('حذف العملية؟')) { await api.delTx(id); if (DEMO) render(); } }
    } catch (er) { toast('حصل خطأ، حاول تاني'); }
  };
}
initData().catch(() => { app.innerHTML = '<div class="login"><p>تعذر تحميل الموقع. تأكد من الإنترنت وحدّث الصفحة.</p></div>'; });
