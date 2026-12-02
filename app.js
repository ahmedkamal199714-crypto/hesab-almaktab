import { firebaseConfig, OWNER_EMAIL } from './firebase-config.js';
const DEMO = location.hostname === 'localhost' && location.search.includes('demo');
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = n => Math.abs(Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const sar = n => num(n) + ' ر.س';
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const dOnly = iso => (iso || '').slice(0, 10);
const tOnly = iso => (iso || '').length >= 16 ? iso.slice(11, 16) : '';
const isIn = k => k === 'in' || k === 'cr';
const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 2200); };
const ICON = '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>';
const svg = p => `<svg viewBox="0 0 24 24">${p}</svg>`;
const I = {
  dash: svg('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M16 14.6c2.9.4 5.5 2.3 5.5 5.4"/>'),
  table: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 15h18M9.5 9.5V20M16 9.5V20"/>'),
  cash: svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5h.01M18 14.5h.01"/>'),
  bank: svg('<path d="M3 9.5 12 4l9 5.5"/><path d="M4.5 9.5h15M6 9.5V17M10 9.5V17M14 9.5V17M18 9.5V17M3.5 20h17"/>'),
  report: svg('<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3M20 16V6"/>'),
  log: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>')
};
const NAV = [
  ['home', 'لوحة التحكم', 'dash'],
  ['clients', 'العملاء', 'users'],
  ['other', 'عملاء آخرين', 'users'],
  ['table', 'قائمة العملاء', 'table'],
  ['cash', 'الكاش', 'cash'],
  ['bank', 'البنك', 'bank'],
  ['reports', 'التقارير', 'report'],
  ['log', 'السجل', 'log']
];

let clients = [], txs = [], cash = [], bank = [], auditLog = [], user = null, db = null, api = null;
let view = { page: 'home' }, search = '', tblQ = '', tblSort = { by: 'name', dir: 1 }, drawer = false;
let rep = { type: 'balances', clientId: '', from: '', to: '' }, repRows = null, repHead = [], repTitle = '';

/* ---------- computed ---------- */
const clientName = id => (clients.find(c => c.id === id) || {}).name || 'عميل محذوف';
const balOf = id => txs.filter(t => t.clientId === id).reduce((s, t) => s + (isIn(t.kind) ? 1 : -1) * Number(t.amount || 0), 0);
const treasBal = list => list.reduce((s, m) => s + (m.kind === 'add' ? 1 : -1) * Number(m.amount || 0), 0);
const balTag = b => b === 0 ? '<span class="zero">0 ر.س</span>' : `<span class="${b > 0 ? 'pos' : 'neg'}">${sar(b)} ${b > 0 ? 'له' : 'عليه'}</span>`;
const asc = (a, b) => (a.at || '').localeCompare(b.at || '') || (a.createdAt || 0) - (b.createdAt || 0);
const descS = (a, b) => (b.at || '').localeCompare(a.at || '') || (b.createdAt || 0) - (a.createdAt || 0);

/* ---------- data layer ---------- */
async function initData() {
  if (DEMO) {
    user = { email: OWNER_EMAIL };
    clients = [
      { id: 'c1', name: 'محمد زمان', phone: '0555000111', createdAt: 1 },
      { id: 'c2', name: 'نعيم عبدالله', phone: '', createdAt: 2 },
      { id: 'c3', name: 'شفيق حسن', phone: '0555111222', createdAt: 3 },
      { id: 'c4', name: 'خليف', phone: '', group: 'other', createdAt: 4 },
      { id: 'c5', name: 'سلطان', phone: '', group: 'other', createdAt: 5 }
    ];
    txs = [
      { id: 't1', clientId: 'c1', kind: 'in', amount: 1000, at: '2026-11-28T10:30', desc: 'إيداع تحويل', notes: '', linkedColl: 'cash', linkedId: 'm1', createdAt: 1 },
      { id: 't2', clientId: 'c1', kind: 'out', amount: 500, at: '2026-11-29T13:00', desc: 'رسوم تجديد إقامة', notes: 'سنة كاملة', createdAt: 2 },
      { id: 't3', clientId: 'c2', kind: 'in', amount: 2000, at: '2026-11-30T09:15', desc: 'دفعة أولى', notes: '', linkedColl: 'bank', linkedId: 'b2', createdAt: 3 },
      { id: 't4', clientId: 'c2', kind: 'out', amount: 750, at: '2026-12-01T16:45', desc: 'تأمين طبي', notes: '', createdAt: 4 },
      { id: 't6', clientId: 'c4', kind: 'out', amount: 150, at: '2026-12-02T00:00', desc: 'رصيد سابق', notes: '', createdAt: 6 },
      { id: 't7', clientId: 'c5', kind: 'in', amount: 250, at: '2026-12-02T00:00', desc: 'رصيد سابق', notes: '', createdAt: 7 },
      { id: 't5', clientId: 'c3', kind: 'out', amount: 300, at: '2026-12-01T18:20', desc: 'رسوم معاملة تعقيب', notes: '', createdAt: 5 }
    ];
    cash = [
      { id: 'm1', kind: 'add', amount: 1000, at: '2026-11-28T10:30', desc: 'محمد زمان — إيداع تحويل', linkedTxId: 't1', createdAt: 1 },
      { id: 'm2', kind: 'spend', amount: 200, at: '2026-11-30T12:00', desc: 'مصاريف مكتب', createdAt: 2 },
      { id: 'm3', kind: 'add', amount: 1500, at: '2026-12-01T11:00', desc: 'إيداع نقدي', createdAt: 3 }
    ];
    bank = [
      { id: 'b1', kind: 'add', amount: 5000, at: '2026-11-25T09:00', desc: 'رصيد افتتاحي', createdAt: 1 },
      { id: 'b2', kind: 'add', amount: 2000, at: '2026-11-30T09:15', desc: 'نعيم عبدالله — دفعة أولى', linkedTxId: 't3', createdAt: 2 },
      { id: 'b3', kind: 'spend', amount: 1200, at: '2026-11-29T14:30', desc: 'تحويل رسوم حكومية', createdAt: 3 }
    ];
    auditLog = [
      { id: 'l1', action: 'add', entity: 'client', label: 'محمد زمان', details: 'إضافة عميل جديد', at: '2026-11-28T10:00', createdAt: 1 },
      { id: 'l2', action: 'add', entity: 'tx', label: 'محمد زمان', details: 'وارد 1,000 ر.س', at: '2026-11-28T10:30', createdAt: 2 },
      { id: 'l3', action: 'add', entity: 'cash', label: 'الكاش', details: 'إضافة 1,000 ر.س', at: '2026-11-28T10:30', createdAt: 3 }
    ];
    api = demoApi();
    const h = location.hash.replace('#', '');
    if (h.startsWith('client/')) view = { page: 'client', id: h.split('/')[1] };
    else if (NAV.some(n => n[0] === h)) view = { page: h };
    const rp = new URLSearchParams(location.search).get('rep');
    if (rp) { rep.type = rp; if (rp === 'client') rep.clientId = 'c1'; view = { page: 'reports' }; render(); genReport(); }
    return render();
  }
  const V = '10.12.2';
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)]);
  const fa = initializeApp(firebaseConfig, 'office');
  const auth = A.getAuth(fa); db = F.getFirestore(fa);
  const cC = F.collection(db, 'office_accounts'), cT = F.collection(db, 'office_tx'),
    cCash = F.collection(db, 'office_cash'), cBank = F.collection(db, 'office_bank'),
    cA = F.collection(db, 'office_audit');
  const collFor = l => l === 'cash' ? cCash : cBank;
  const logA = (b, action, entity, label, details) =>
    b.set(F.doc(cA), { action, entity, label, details: details || '', at: nowLocal(), createdAt: Date.now() });
  const moveFromTx = (d, cname) => ({
    kind: isIn(d.kind) ? 'add' : 'spend', amount: d.amount, at: d.at,
    desc: `${cname} — ${d.desc || (isIn(d.kind) ? 'وارد' : 'صادر')}`
  });
  let unsubs = [];
  api = {
    login: () => A.signInWithPopup(auth, new A.GoogleAuthProvider()),
    signOut: () => A.signOut(auth),
    addClient: async (name, phone, group) => {
      const b = F.writeBatch(db);
      b.set(F.doc(cC), { name, phone: phone || '', ...(group ? { group } : {}), createdAt: Date.now() });
      logA(b, 'add', 'client', name, 'إضافة عميل جديد');
      await b.commit();
    },
    updateClient: async (id, name, phone) => {
      const b = F.writeBatch(db);
      b.update(F.doc(cC, id), { name, phone: phone || '' });
      logA(b, 'edit', 'client', name, 'تعديل بيانات العميل');
      await b.commit();
    },
    delClient: async id => {
      const c = clients.find(x => x.id === id);
      const b = F.writeBatch(db);
      for (const t of txs.filter(t => t.clientId === id)) {
        b.delete(F.doc(cT, t.id));
        if (t.linkedColl && t.linkedId) b.delete(F.doc(collFor(t.linkedColl), t.linkedId));
      }
      b.delete(F.doc(cC, id));
      logA(b, 'delete', 'client', c ? c.name : '', 'حذف العميل وكل عملياته');
      await b.commit();
    },
    saveTx: async (existing, d, link) => {
      const cname = clientName(d.clientId);
      const what = `${isIn(d.kind) ? 'وارد' : 'صادر'} ${num(d.amount)} ر.س`;
      const b = F.writeBatch(db);
      if (existing) {
        const oldC = existing.linkedColl || '', oldI = existing.linkedId || '';
        let linkedColl = '', linkedId = '';
        if (oldC && oldI) {
          if (link === oldC) {
            b.update(F.doc(collFor(oldC), oldI), moveFromTx(d, cname));
            linkedColl = oldC; linkedId = oldI;
          } else {
            b.delete(F.doc(collFor(oldC), oldI));
          }
        }
        if (!linkedId && link) {
          const mref = F.doc(collFor(link));
          b.set(mref, { ...moveFromTx(d, cname), linkedTxId: existing.id, createdAt: Date.now() });
          linkedColl = link; linkedId = mref.id;
        }
        b.update(F.doc(cT, existing.id), { ...d, linkedColl, linkedId, updatedAt: Date.now() });
        logA(b, 'edit', 'tx', cname, what);
      } else {
        const tref = F.doc(cT);
        let linkedColl = '', linkedId = '';
        if (link) {
          const mref = F.doc(collFor(link));
          b.set(mref, { ...moveFromTx(d, cname), linkedTxId: tref.id, createdAt: Date.now() });
          linkedColl = link; linkedId = mref.id;
        }
        b.set(tref, { ...d, linkedColl, linkedId, createdAt: Date.now() });
        logA(b, 'add', 'tx', cname, what);
      }
      await b.commit();
    },
    delTx: async id => {
      const t = txs.find(x => x.id === id);
      const b = F.writeBatch(db);
      if (t && t.linkedColl && t.linkedId) b.delete(F.doc(collFor(t.linkedColl), t.linkedId));
      b.delete(F.doc(cT, id));
      logA(b, 'delete', 'tx', t ? clientName(t.clientId) : '', t ? `${isIn(t.kind) ? 'وارد' : 'صادر'} ${num(t.amount)} ر.س` : '');
      await b.commit();
    },
    saveMove: async (which, existing, d) => {
      const label = which === 'cash' ? 'الكاش' : 'البنك';
      const what = `${d.kind === 'add' ? 'إضافة' : 'صرف'} ${num(d.amount)} ر.س`;
      const b = F.writeBatch(db);
      if (existing) {
        b.update(F.doc(collFor(which), existing.id), { ...d, updatedAt: Date.now() });
        logA(b, 'edit', which, label, what);
      } else {
        b.set(F.doc(collFor(which)), { ...d, createdAt: Date.now() });
        logA(b, 'add', which, label, what);
      }
      await b.commit();
    },
    delMove: async (which, id) => {
      const m = (which === 'cash' ? cash : bank).find(x => x.id === id);
      const b = F.writeBatch(db);
      b.delete(F.doc(collFor(which), id));
      logA(b, 'delete', which, which === 'cash' ? 'الكاش' : 'البنك', m ? `${m.kind === 'add' ? 'إضافة' : 'صرف'} ${num(m.amount)} ر.س` : '');
      await b.commit();
    }
  };
  A.onAuthStateChanged(auth, u => {
    unsubs.forEach(f => f()); unsubs = []; user = u;
    if (!u || u.email !== OWNER_EMAIL) { clients = []; txs = []; cash = []; bank = []; auditLog = []; return render(); }
    const sub = (coll, fn, label) => unsubs.push(F.onSnapshot(coll, s => { fn(s.docs.map(d => ({ id: d.id, ...d.data() }))); render(); }, e => toast('تعذر تحميل ' + label)));
    sub(cC, v => clients = v, 'العملاء');
    sub(cT, v => txs = v, 'العمليات');
    sub(cCash, v => cash = v, 'الكاش');
    sub(cBank, v => bank = v, 'البنك');
    sub(cA, v => auditLog = v, 'السجل');
    render();
  });
  render();
}

/* ---------- demo data layer ---------- */
function demoApi() {
  const dLog = (action, entity, label, details) => auditLog.push({ id: 'l' + Date.now() + Math.random(), action, entity, label, details, at: nowLocal(), createdAt: Date.now() });
  const arrFor = l => l === 'cash' ? cash : bank;
  const moveFromTx = (d, cname) => ({
    kind: isIn(d.kind) ? 'add' : 'spend', amount: d.amount, at: d.at,
    desc: `${cname} — ${d.desc || (isIn(d.kind) ? 'وارد' : 'صادر')}`
  });
  const cut = (arr, id) => { const i = arr.findIndex(x => x.id === id); if (i > -1) arr.splice(i, 1); };
  return {
    login: async () => { }, signOut: async () => { },
    addClient: async (name, phone, group) => { clients.push({ id: 'c' + Date.now(), name, phone, ...(group ? { group } : {}), createdAt: Date.now() }); dLog('add', 'client', name, 'إضافة عميل جديد'); render(); },
    updateClient: async (id, name, phone) => { Object.assign(clients.find(c => c.id === id), { name, phone }); dLog('edit', 'client', name, 'تعديل بيانات العميل'); render(); },
    delClient: async id => {
      for (const t of txs.filter(t => t.clientId === id)) if (t.linkedColl && t.linkedId) cut(arrFor(t.linkedColl), t.linkedId);
      txs = txs.filter(t => t.clientId !== id);
      const c = clients.find(x => x.id === id); clients = clients.filter(x => x.id !== id);
      dLog('delete', 'client', c ? c.name : '', 'حذف العميل وكل عملياته'); render();
    },
    saveTx: async (existing, d, link) => {
      const cname = clientName(d.clientId);
      const what = `${isIn(d.kind) ? 'وارد' : 'صادر'} ${num(d.amount)} ر.س`;
      if (existing) {
        const oldC = existing.linkedColl || '', oldI = existing.linkedId || '';
        let linkedColl = '', linkedId = '';
        if (oldC && oldI) {
          if (link === oldC) { Object.assign(arrFor(oldC).find(m => m.id === oldI), moveFromTx(d, cname)); linkedColl = oldC; linkedId = oldI; }
          else cut(arrFor(oldC), oldI);
        }
        if (!linkedId && link) {
          linkedId = 'm' + Date.now(); linkedColl = link;
          arrFor(link).push({ id: linkedId, ...moveFromTx(d, cname), linkedTxId: existing.id, createdAt: Date.now() });
        }
        Object.assign(existing, d, { linkedColl, linkedId, updatedAt: Date.now() });
        dLog('edit', 'tx', cname, what);
      } else {
        const id = 't' + Date.now();
        let linkedColl = '', linkedId = '';
        if (link) { linkedId = 'm' + Date.now(); linkedColl = link; arrFor(link).push({ id: linkedId, ...moveFromTx(d, cname), linkedTxId: id, createdAt: Date.now() }); }
        txs.push({ id, ...d, linkedColl, linkedId, createdAt: Date.now() });
        dLog('add', 'tx', cname, what);
      }
      render();
    },
    delTx: async id => {
      const t = txs.find(x => x.id === id);
      if (t && t.linkedColl && t.linkedId) cut(arrFor(t.linkedColl), t.linkedId);
      txs = txs.filter(x => x.id !== id);
      dLog('delete', 'tx', t ? clientName(t.clientId) : '', t ? `${isIn(t.kind) ? 'وارد' : 'صادر'} ${num(t.amount)} ر.س` : '');
      render();
    },
    saveMove: async (which, existing, d) => {
      const label = which === 'cash' ? 'الكاش' : 'البنك';
      const what = `${d.kind === 'add' ? 'إضافة' : 'صرف'} ${num(d.amount)} ر.س`;
      if (existing) Object.assign(arrFor(which).find(m => m.id === existing.id), d, { updatedAt: Date.now() });
      else arrFor(which).push({ id: 'm' + Date.now(), ...d, createdAt: Date.now() });
      dLog(existing ? 'edit' : 'add', which, label, what); render();
    },
    delMove: async (which, id) => {
      const m = arrFor(which).find(x => x.id === id);
      cut(arrFor(which), id);
      dLog('delete', which, which === 'cash' ? 'الكاش' : 'البنك', m ? `${m.kind === 'add' ? 'إضافة' : 'صرف'} ${num(m.amount)} ر.س` : '');
      render();
    }
  };
}

/* ---------- views ---------- */
function render() {
  if (!user) return renderLogin();
  if (user.email !== OWNER_EMAIL) return renderDenied();
  let content = '';
  if (view.page === 'home') content = homeView();
  else if (view.page === 'clients') content = clientsView();
  else if (view.page === 'other') content = otherView();
  else if (view.page === 'client') content = clientView();
  else if (view.page === 'table') content = tableView();
  else if (view.page === 'cash') content = treasView('cash');
  else if (view.page === 'bank') content = treasView('bank');
  else if (view.page === 'reports') content = reportsView();
  else if (view.page === 'log') content = logView();
  app.innerHTML = shell(content);
  bindInputs();
}
function shell(content) {
  const title = view.page === 'client' ? 'حساب العميل' : (NAV.find(n => n[0] === view.page) || [])[1] || 'حساب المكتب';
  return `<div class="shell">
  <div class="scrim${drawer ? ' on' : ''}" data-a="drawer"></div>
  <aside class="side${drawer ? ' open' : ''}">
    <div class="brand"><div class="logo">${ICON}</div><div>حساب المكتب</div></div>
    <nav>${NAV.map(([k, l, ic]) => `<button class="navi${view.page === k || ((view.page === 'client') && k === (curClientOther() ? 'other' : 'clients')) ? ' on' : ''}" data-nav="${k}">${I[ic]}<span>${l}</span></button>`).join('')}</nav>
    <button class="btn sm logout" data-a="out">تسجيل خروج</button>
  </aside>
  <main class="main">
    <div class="topbar"><button class="mnu" data-a="drawer" aria-label="القائمة">☰</button><div class="tbt">${title}</div></div>
    ${content}
  </main>
</div>`;
}
function renderLogin() {
  app.innerHTML = `<div class="login"><div class="ic">${ICON}</div><h1>حساب المكتب</h1><p>نظام حسابات المكتب والعملاء: أرصدة، وارد وصادر، خزينة وبنك، وتقارير.</p><button class="btn gold" data-a="login">تسجيل الدخول بجوجل</button><div class="note">الدخول لصاحب الحساب فقط.</div></div>`;
}
function renderDenied() {
  app.innerHTML = `<div class="login"><h1 style="font-size:26px">غير مصرّح</h1><p>هذا الحساب غير مسموح له بالدخول.</p><button class="btn" data-a="out">تسجيل خروج</button></div>`;
}
function homeView() {
  const owedOffice = clients.reduce((s, c) => { const b = balOf(c.id); return b < 0 ? s - b : s; }, 0);
  const owedClients = clients.reduce((s, c) => { const b = balOf(c.id); return b > 0 ? s + b : s; }, 0);
  const net = owedOffice - owedClients;
  const cb = treasBal(cash), bb = treasBal(bank);
  const tIn = txs.filter(t => isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
  const tOut = txs.filter(t => !isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
  const recent = [
    ...txs.map(t => ({ ...t, _t: 'tx' })),
    ...cash.map(m => ({ ...m, _t: 'cash' })),
    ...bank.map(m => ({ ...m, _t: 'bank' }))
  ].sort(descS).slice(0, 8);
  return `<div class="card moqaf">
  <div class="moqaf-t">الموقف المالي للمكتب</div>
  <div class="moqaf-g">
    <div class="mq"><small>للمكتب على العملاء</small><b class="pos">${sar(owedOffice)}</b></div>
    <div class="mq"><small>للعملاء عند المكتب</small><b class="neg">${sar(owedClients)}</b></div>
    <div class="mq net"><small>صافي الفرق</small><b class="${net >= 0 ? 'pos' : 'neg'}">${sar(net)}</b><span class="mq-s">${net === 0 ? 'متعادل' : net > 0 ? 'لصالح المكتب' : 'على المكتب'}</span></div>
  </div>
  <div class="liq">
    <div class="lq"><span>رصيد الكاش الفعلي</span><b>${sar(cb)}</b></div>
    <div class="lq"><span>رصيد البنك</span><b>${sar(bb)}</b></div>
  </div>
</div>
<div class="stats">
  <div class="stat"><small>إجمالي الوارد</small><b class="pos">${sar(tIn)}</b></div>
  <div class="stat"><small>إجمالي الصادر</small><b class="neg">${sar(tOut)}</b></div>
  <div class="stat"><small>عدد العملاء</small><b>${clients.length}</b></div>
</div>
<div class="sec-t">آخر العمليات</div>
<div class="card pad0">${recent.length ? recent.map(recentRow).join('') : '<div class="empty">لا توجد عمليات بعد</div>'}</div>
<div class="card summary"><small>الملخص المالي</small><div>عدد العملاء ${clients.length} · إجمالي الوارد ${sar(tIn)} · إجمالي الصادر ${sar(tOut)} · الكاش ${sar(cb)} · البنك ${sar(bb)} · صافي الموقف ${sar(net)} ${net >= 0 ? 'للمكتب' : 'على المكتب'}</div></div>`;
}
function recentRow(r) {
  let label, signed, cls;
  if (r._t === 'tx') { label = clientName(r.clientId); signed = (isIn(r.kind) ? '+' : '−') + num(r.amount); cls = isIn(r.kind) ? 'pos' : 'neg'; }
  else { label = (r._t === 'cash' ? 'الكاش' : 'البنك') + ' — ' + (r.desc || ''); signed = (r.kind === 'add' ? '+' : '−') + num(r.amount); cls = r.kind === 'add' ? 'pos' : 'neg'; }
  const sub = r._t === 'tx' ? `${isIn(r.kind) ? 'وارد' : 'صادر'}${r.desc ? ' · ' + r.desc : ''}` : (r.kind === 'add' ? 'إضافة' : 'صرف');
  return `<div class="tx"><div><div class="name" style="font-size:15px">${esc(label)}</div><div class="sub">${esc(sub)} · ${dOnly(r.at)} ${tOnly(r.at)}</div></div><div class="amt ${cls}">${signed}</div></div>`;
}
function clientsView() {
  const q = search.trim();
  const list = clients.filter(c => c.group !== 'other').filter(c => !q || c.name.includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  return `<div class="bar"><input id="q" placeholder="ابحث باسم العميل" value="${esc(search)}"><button class="btn gold" data-a="newclient">+ عميل</button></div>
<div class="list">${list.length ? list.map(c => `<div class="row" data-a="open" data-id="${c.id}">
  <div><div class="name">${esc(c.name)}</div><div class="sub">${c.phone ? esc(c.phone) + ' · ' : ''}${txs.filter(t => t.clientId === c.id).length} عملية</div></div>
  <div class="amt">${balTag(balOf(c.id))}</div></div>`).join('') :
    `<div class="empty">${clients.length ? 'لا نتائج' : 'لا يوجد عملاء بعد.<br>اضغط «+ عميل» لإضافة أول عميل.'}</div>`}</div>`;
}
const isOther = c => c && c.group === 'other';
const curClientOther = () => isOther(clients.find(x => x.id === view.id));
function otherView() {
  const q = search.trim();
  const all = clients.filter(isOther);
  const list = all.filter(c => !q || c.name.includes(q)).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  const owedOffice = all.reduce((s, c) => { const b = balOf(c.id); return b < 0 ? s - b : s; }, 0);
  const owedClients = all.reduce((s, c) => { const b = balOf(c.id); return b > 0 ? s + b : s; }, 0);
  return `<div class="card"><small class="sub">قائمة منفصلة للعملاء غير المستمرين، وأرصدتها محسوبة ضمن حساب المكتب</small>
  <div class="moqaf-g" style="margin-top:10px"><div class="mq"><small>لنا عندهم</small><b class="pos">${sar(owedOffice)}</b></div><div class="mq"><small>لهم عندنا</small><b class="neg">${sar(owedClients)}</b></div></div></div>
<div class="bar"><input id="q" placeholder="ابحث باسم العميل" value="${esc(search)}"><button class="btn gold" data-a="newother">+ عميل</button></div>
<div class="list">${list.length ? list.map(c => `<div class="row" data-a="open" data-id="${c.id}">
  <div><div class="name">${esc(c.name)}</div><div class="sub">${txs.filter(t => t.clientId === c.id).length} عملية</div></div>
  <div class="amt">${balTag(balOf(c.id))}</div></div>`).join('') : '<div class="empty">لا يوجد عملاء</div>'}</div>`;
}
function sideCol(title, cls, kind, list) {
  const total = list.reduce((s, t) => s + Number(t.amount || 0), 0);
  return `<div class="oc"><div class="oc-h ${cls}">${title}<b>${sar(total)}</b></div>
  <button class="btn sm ${cls === 'neg' ? 'danger' : 'gold'}" style="width:100%;margin:8px 0" data-a="newtxk" data-k="${kind}">+ ${title}</button>
  ${list.length ? list.map(t => `<div class="tx"><div><div class="name" style="font-size:14px">${esc(t.desc || title)}</div>
  <div class="sub">${dOnly(t.at)}${t.notes ? ' · ' + esc(t.notes) : ''}</div>
  <div class="acts"><button data-a="edittx" data-id="${t.id}">تعديل</button><button data-a="deltx" data-id="${t.id}">حذف</button></div></div>
  <div class="amt ${cls}">${num(t.amount)}</div></div>`).join('') : '<div class="empty">لا شيء</div>'}</div>`;
}
function clientView() {
  const c = clients.find(x => x.id === view.id);
  if (!c) { view = { page: 'clients' }; return clientsView(); }
  const list = txs.filter(t => t.clientId === c.id).sort(descS);
  const oth = isOther(c);
  return `<div class="head"><button class="back" data-nav="${oth ? 'other' : 'clients'}">→</button><div class="h1">${esc(c.name)}</div>
  <button class="btn sm" data-a="editclient">تعديل</button><button class="btn sm danger" data-a="delclient">حذف</button></div>
<div class="card bal"><small>الرصيد الحالي</small><div class="big">${balTag(balOf(c.id))}</div>${c.phone ? `<div class="sub" style="margin-top:6px">${esc(c.phone)}</div>` : ''}</div>
${oth ? `<div class="ocols">${sideCol('صادر', 'neg', 'out', list.filter(t => !isIn(t.kind)))}${sideCol('وارد', 'pos', 'in', list.filter(t => isIn(t.kind)))}</div>` : `<div class="bar"><button class="btn gold" style="flex:1" data-a="newtx">+ عملية (وارد / صادر)</button></div>
<div class="card pad0">${list.length ? list.map(txRow).join('') : '<div class="empty">لا توجد عمليات</div>'}</div>`}`;
}
function txRow(t) {
  const linked = t.linkedColl ? `<span class="badge lnk">مرتبطة ب${t.linkedColl === 'cash' ? 'الكاش' : 'البنك'}</span>` : '';
  return `<div class="tx"><div>
  <div class="name" style="font-size:16px">${esc(t.desc || (isIn(t.kind) ? 'وارد' : 'صادر'))}${linked}</div>
  <div class="sub">${dOnly(t.at)} ${tOnly(t.at)}${t.notes ? ' · ' + esc(t.notes) : ''}</div>
  <div class="acts"><button data-a="edittx" data-id="${t.id}">تعديل</button><button data-a="deltx" data-id="${t.id}">حذف</button></div></div>
  <div class="amt ${isIn(t.kind) ? 'pos' : 'neg'}">${isIn(t.kind) ? '+' : '−'}${num(t.amount)}</div></div>`;
}
function arrow(k) { return tblSort.by === k ? (tblSort.dir === 1 ? '▲' : '▼') : ''; }
function tableView() {
  const q = tblQ.trim();
  const rows = clients.map(c => {
    const ct = txs.filter(t => t.clientId === c.id);
    const din = ct.filter(t => isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
    const dout = ct.filter(t => !isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
    const last = ct.reduce((m, t) => (t.at || '') > m ? (t.at || '') : m, '');
    return { c, din, dout, b: din - dout, last };
  }).filter(r => !q || r.c.name.includes(q));
  const s = tblSort;
  rows.sort((a, b) => s.by === 'name' ? s.dir * a.c.name.localeCompare(b.c.name, 'ar')
    : s.by === 'bal' ? s.dir * (a.b - b.b)
      : s.dir * (a.last || '').localeCompare(b.last || ''));
  return `<div class="bar"><input id="tq" placeholder="ابحث بالاسم" value="${esc(tblQ)}"></div>
<div class="card pad0 tblwrap"><table class="tbl"><thead><tr>
  <th data-a="sort" data-k="name">العميل ${arrow('name')}</th>
  <th>إجمالي الإيداعات</th><th>إجمالي المصروفات</th>
  <th data-a="sort" data-k="bal">الرصيد ${arrow('bal')}</th>
  <th data-a="sort" data-k="last">آخر تعامل ${arrow('last')}</th>
</tr></thead><tbody>${rows.length ? rows.map(r => `<tr data-a="open" data-id="${r.c.id}">
  <td class="name">${esc(r.c.name)}</td><td class="pos">${sar(r.din)}</td><td class="neg">${sar(r.dout)}</td>
  <td>${balTag(r.b)}</td><td class="sub">${r.last ? dOnly(r.last) : '—'}</td></tr>`).join('') :
    '<tr><td colspan="5" class="empty">لا يوجد عملاء</td></tr>'}</tbody></table></div>`;
}
function treasView(which) {
  const isCash = which === 'cash';
  const list = (isCash ? cash : bank).slice().sort(asc);
  let run = 0;
  const withBal = list.map(m => { run += (m.kind === 'add' ? 1 : -1) * Number(m.amount || 0); return { ...m, run }; });
  const descL = withBal.slice().reverse();
  return `<div class="card bal"><small>الرصيد الحالي — ${isCash ? 'الكاش (الخزينة)' : 'البنك'}</small><div class="big">${sar(run)}</div></div>
<div class="bar">
  <button class="btn gold" style="flex:1" data-a="addmove" data-k="add">+ إضافة ${isCash ? 'للخزينة' : 'للبنك'}</button>
  <button class="btn danger" style="flex:1" data-a="addmove" data-k="spend">− صرف ${isCash ? 'من الخزينة' : 'من البنك'}</button>
</div>
<div class="card pad0">${descL.length ? descL.map(m => moveRow(m)).join('') : '<div class="empty">لا توجد حركات بعد</div>'}</div>`;
}
function moveRow(m) {
  const linked = m.linkedTxId;
  return `<div class="tx"><div>
  <div class="name" style="font-size:15px">${esc(m.desc || (m.kind === 'add' ? 'إضافة' : 'صرف'))}${linked ? '<span class="badge lnk">مرتبطة بحساب عميل</span>' : ''}</div>
  <div class="sub">${dOnly(m.at)} ${tOnly(m.at)} · الرصيد بعد الحركة: ${sar(m.run)}</div>
  ${linked ? '<div class="sub">تُعدَّل من صفحة العميل</div>' : `<div class="acts"><button data-a="editmove" data-id="${m.id}">تعديل</button><button data-a="delmove" data-id="${m.id}">حذف</button></div>`}</div>
  <div class="amt ${m.kind === 'add' ? 'pos' : 'neg'}">${m.kind === 'add' ? '+' : '−'}${num(m.amount)}</div></div>`;
}
function reportsView() {
  const typeOpts = [['balances', 'الأرصدة الحالية للعملاء'], ['client', 'كشف حساب عميل'], ['inout', 'الوارد والصادر'], ['cash', 'حركة الخزينة'], ['bank', 'حركة البنك']];
  return `<div class="card">
  <label>نوع التقرير</label><select id="rtype">${typeOpts.map(([v, l]) => `<option value="${v}"${rep.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
  ${rep.type === 'client' ? `<label>العميل</label><select id="rclient">${clients.map(c => `<option value="${c.id}"${rep.clientId === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}
  <div class="two-col"><div><label>من تاريخ</label><input id="rfrom" type="date" value="${rep.from}"></div>
  <div><label>إلى تاريخ</label><input id="rto" type="date" value="${rep.to}"></div></div>
  <div class="two"><button class="btn gold" style="flex:1" data-a="genrep">عرض التقرير</button></div>
  ${repRows ? `<div class="two" style="margin-top:10px"><button class="btn" data-a="exlx">تصدير Excel</button><button class="btn" data-a="expdf">تصدير PDF</button></div>` : ''}
</div>
${repRows ? `<div class="sec-t">${esc(repTitle)} <span class="sub">${esc(rangeText())}</span></div>
<div class="card pad0 tblwrap"><table class="tbl"><thead><tr>${repHead.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${repRows.length ? repRows.map(r => `<tr>${r.map(c => `<td${c.c ? ` class="${c.c}"` : ''}>${esc(c.t)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${repHead.length}" class="empty">لا توجد بيانات في هذه الفترة</td></tr>`}</tbody></table></div>` : ''}`;
}
function logView() {
  const actL = { add: 'إضافة', edit: 'تعديل', delete: 'حذف' };
  const entL = { client: 'عميل', tx: 'عملية عميل', cash: 'حركة كاش', bank: 'حركة بنك' };
  const list = auditLog.slice().sort(descS).slice(0, 200);
  return `<div class="card pad0">${list.length ? list.map(a => `<div class="tx"><div>
  <div class="name" style="font-size:15px">${actL[a.action] || esc(a.action)} — ${entL[a.entity] || esc(a.entity)}</div>
  <div class="sub">${esc(a.label || '')}${a.details ? ' · ' + esc(a.details) : ''}</div>
  <div class="sub">${dOnly(a.at)} ${tOnly(a.at)}</div></div></div>`).join('') : '<div class="empty">لا يوجد سجل بعد</div>'}</div>`;
}

/* ---------- reports ---------- */
const inR = at => { const d = dOnly(at); return (!rep.from || d >= rep.from) && (!rep.to || d <= rep.to); };
const rangeText = () => rep.from || rep.to ? `الفترة: ${rep.from || 'البداية'} — ${rep.to || 'اليوم'}` : 'كل الفترات';
function genReport() {
  rep.type = $('#rtype').value;
  if (rep.type === 'client') rep.clientId = ($('#rclient') || {}).value || rep.clientId;
  rep.from = $('#rfrom').value; rep.to = $('#rto').value;
  const T = (t, c) => ({ t: String(t ?? ''), c: c || '' });
  let rows = [];
  if (rep.type === 'client') {
    const c = clients.find(x => x.id === rep.clientId) || clients[0];
    if (!c) { repRows = null; return; }
    rep.clientId = c.id;
    const list = txs.filter(t => t.clientId === c.id && inR(t.at)).sort(asc);
    let run = 0, tin = 0, tout = 0;
    rows = list.map(t => {
      const amt = Number(t.amount || 0); run += isIn(t.kind) ? amt : -amt;
      if (isIn(t.kind)) tin += amt; else tout += amt;
      return [T(dOnly(t.at)), T(tOnly(t.at)), T(isIn(t.kind) ? 'وارد' : 'صادر'), T(t.desc || '—'), T(t.notes || ''),
      T(isIn(t.kind) ? num(amt) : '', 'pos'), T(!isIn(t.kind) ? num(amt) : '', 'neg'), T(num(run), run >= 0 ? 'pos' : 'neg')];
    });
    rows.push([T(''), T(''), T(''), T('الإجمالي'), T(''), T(num(tin), 'pos'), T(num(tout), 'neg'), T(num(run), run >= 0 ? 'pos' : 'neg')]);
    repHead = ['التاريخ', 'الوقت', 'النوع', 'البيان', 'ملاحظات', 'وارد', 'صادر', 'الرصيد'];
    repTitle = `كشف حساب: ${c.name}`;
  } else if (rep.type === 'inout') {
    const list = txs.filter(t => inR(t.at)).sort(asc);
    let tin = 0, tout = 0;
    rows = list.map(t => {
      const amt = Number(t.amount || 0); if (isIn(t.kind)) tin += amt; else tout += amt;
      return [T(dOnly(t.at)), T(clientName(t.clientId)), T(isIn(t.kind) ? 'وارد' : 'صادر', isIn(t.kind) ? 'pos' : 'neg'), T(t.desc || '—'), T(num(amt), isIn(t.kind) ? 'pos' : 'neg')];
    });
    rows.push([T(''), T('الإجمالي'), T(''), T(`وارد ${num(tin)}`, 'pos'), T(`صادر ${num(tout)}`, 'neg')]);
    repHead = ['التاريخ', 'العميل', 'النوع', 'البيان', 'المبلغ'];
    repTitle = 'تقرير الوارد والصادر';
  } else if (rep.type === 'cash' || rep.type === 'bank') {
    const arr = (rep.type === 'cash' ? cash : bank).filter(m => inR(m.at)).sort(asc);
    let run = 0;
    rows = arr.map(m => {
      run += (m.kind === 'add' ? 1 : -1) * Number(m.amount || 0);
      return [T(dOnly(m.at)), T(tOnly(m.at)), T(m.kind === 'add' ? 'إضافة' : 'صرف', m.kind === 'add' ? 'pos' : 'neg'), T(m.desc || '—'), T(num(m.amount), m.kind === 'add' ? 'pos' : 'neg'), T(num(run))];
    });
    repHead = ['التاريخ', 'الوقت', 'النوع', 'البيان', 'المبلغ', 'الرصيد بعد الحركة'];
    repTitle = rep.type === 'cash' ? 'تقرير حركة الخزينة' : 'تقرير حركة البنك';
  } else {
    rows = clients.map(c => {
      const ct = txs.filter(t => t.clientId === c.id && inR(t.at));
      const din = ct.filter(t => isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
      const dout = ct.filter(t => !isIn(t.kind)).reduce((s, t) => s + Number(t.amount || 0), 0);
      const b = din - dout;
      const last = ct.reduce((m, t) => (t.at || '') > m ? (t.at || '') : m, '');
      return [T(c.name), T(num(din), 'pos'), T(num(dout), 'neg'), T(num(b), b > 0 ? 'pos' : b < 0 ? 'neg' : ''), T(last ? dOnly(last) : '—')];
    }).sort((a, b) => a[0].t.localeCompare(b[0].t, 'ar'));
    repHead = ['العميل', 'إجمالي الإيداعات', 'إجمالي المصروفات', 'الرصيد', 'آخر تعامل'];
    repTitle = 'تقرير الأرصدة الحالية للعملاء';
  }
  repRows = rows;
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
async function exportXlsx() {
  try {
    if (!window.XLSX) { toast('جاري تحميل أداة التصدير'); await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'); }
    const aoa = [repHead, ...repRows.map(r => r.map(c => c.t))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = repHead.map(() => ({ wch: 20 }));
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, 'تقرير');
    XLSX.writeFile(wb, repTitle.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx');
  } catch (e) { toast('تعذر تصدير Excel'); }
}
function exportPdf() {
  const w = window.open('', '_blank');
  if (!w) return toast('اسمح بالنوافذ المنبثقة للتصدير');
  const rows = repRows.map(r => `<tr>${r.map(c => `<td>${esc(c.t)}</td>`).join('')}</tr>`).join('');
  w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(repTitle)}</title>
<link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;800&display=swap" rel="stylesheet">
<style>body{font-family:Tajawal,sans-serif;padding:24px;color:#111}h2{margin:0 0 4px;font-size:20px}p{margin:0 0 14px;color:#555;font-size:13px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #bbb;padding:7px 9px;text-align:right}th{background:#eef3ef}</style></head>
<body><h2>${esc(repTitle)}</h2><p>حساب المكتب · ${esc(rangeText())}</p>
<table><thead><tr>${repHead.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
<script>window.onload=function(){window.print()}<\/script></body></html>`);
  w.document.close();
}

/* ---------- modals ---------- */
function modal(html) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="sheet">${html}</div>`;
  document.body.appendChild(m); return m;
}
function clientModal(existing, group) {
  const m = modal(`<h3>${existing ? 'تعديل عميل' : 'عميل جديد'}</h3>
  <label>اسم العميل</label><input id="cn" value="${esc(existing ? existing.name : '')}">
  <label>رقم الهاتف (اختياري)</label><input id="cp" type="tel" inputmode="tel" value="${esc(existing ? existing.phone || '' : '')}">
  <div class="two"><button class="btn" data-x="c">إلغاء</button><button class="btn gold" data-x="s">حفظ</button></div>`);
  $('#cn', m).focus();
  m.onclick = async e => {
    const x = e.target.dataset.x;
    if (e.target === m || x === 'c') return m.remove();
    if (x === 's') {
      const name = $('#cn', m).value.trim(), phone = $('#cp', m).value.trim();
      if (!name) return toast('اكتب اسم العميل');
      m.remove();
      try {
        if (existing) await api.updateClient(existing.id, name, phone);
        else await api.addClient(name, phone, group);
        toast('تم الحفظ');
      } catch (er) { toast('تعذر الحفظ'); }
    }
  };
}
function txModal(existing, preset) {
  let kind = existing ? existing.kind : (preset || 'in');
  const m = modal(`<h3>${existing ? 'تعديل عملية' : 'عملية جديدة'}</h3>
  <label>النوع</label><div class="seg"><button data-k="in" class="cr">وارد</button><button data-k="out" class="db">صادر</button></div>
  <label>المبلغ (ر.س)</label><input id="am" type="number" inputmode="decimal" min="0" step="any" value="${existing ? existing.amount : ''}">
  <label>التاريخ والوقت</label><input id="dt" type="datetime-local" value="${existing ? existing.at : nowLocal()}">
  <label>وصف العملية / السبب</label><input id="ds" value="${esc(existing ? existing.desc || '' : '')}">
  <label>ملاحظات إضافية (اختياري)</label><input id="nt" value="${esc(existing ? existing.notes || '' : '')}">
  <label>ربط بحركة خزينة (اختياري)</label><select id="lk">
    <option value="">بدون ربط</option>
    <option value="cash"${existing && existing.linkedColl === 'cash' ? ' selected' : ''}>الكاش</option>
    <option value="bank"${existing && existing.linkedColl === 'bank' ? ' selected' : ''}>البنك</option>
  </select>
  <div class="two"><button class="btn" data-x="c">إلغاء</button><button class="btn gold" data-x="s">حفظ</button></div>`);
  const setk = () => m.querySelectorAll('[data-k]').forEach(b => b.className = (b.dataset.k === 'in' ? 'cr' : 'db') + (b.dataset.k === kind ? ' on' : ''));
  setk();
  m.onclick = async e => {
    if (e.target === m || e.target.dataset.x === 'c') return m.remove();
    if (e.target.dataset.k) { kind = e.target.dataset.k; return setk(); }
    if (e.target.dataset.x === 's') {
      const amount = parseFloat($('#am', m).value);
      if (!(amount > 0)) return toast('اكتب مبلغ صحيح');
      const d = { clientId: view.id, kind, amount, at: $('#dt', m).value || nowLocal(), desc: $('#ds', m).value.trim(), notes: $('#nt', m).value.trim() };
      const link = $('#lk', m).value;
      m.remove();
      try { await api.saveTx(existing || null, d, link); toast('تم الحفظ'); } catch (er) { toast('تعذر الحفظ'); }
    }
  };
}
function moveModal(which, kind, existing) {
  const isCash = which === 'cash';
  const m = modal(`<h3>${existing ? 'تعديل حركة' : (kind === 'add' ? `إضافة ${isCash ? 'للخزينة' : 'للبنك'}` : `صرف ${isCash ? 'من الخزينة' : 'من البنك'}`)}</h3>
  <label>المبلغ (ر.س)</label><input id="am" type="number" inputmode="decimal" min="0" step="any" value="${existing ? existing.amount : ''}">
  <label>التاريخ والوقت</label><input id="dt" type="datetime-local" value="${existing ? existing.at : nowLocal()}">
  <label>الوصف</label><input id="ds" value="${esc(existing ? existing.desc || '' : '')}">
  <div class="two"><button class="btn" data-x="c">إلغاء</button><button class="btn gold" data-x="s">حفظ</button></div>`);
  m.onclick = async e => {
    const x = e.target.dataset.x;
    if (e.target === m || x === 'c') return m.remove();
    if (x === 's') {
      const amount = parseFloat($('#am', m).value);
      if (!(amount > 0)) return toast('اكتب مبلغ صحيح');
      const d = { kind: existing ? existing.kind : kind, amount, at: $('#dt', m).value || nowLocal(), desc: $('#ds', m).value.trim() };
      m.remove();
      try { await api.saveMove(which, existing || null, d); toast('تم الحفظ'); } catch (er) { toast('تعذر الحفظ'); }
    }
  };
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) { view = { page: nav.dataset.nav }; drawer = false; render(); scrollTo(0, 0); return; }
  const el = e.target.closest('[data-a]'); if (!el) return;
  const a = el.dataset.a, id = el.dataset.id;
  try {
    if (a === 'login') await api.login();
    else if (a === 'out') { await api.signOut(); if (DEMO) { user = null; render(); } }
    else if (a === 'drawer') { drawer = !drawer; render(); }
    else if (a === 'open') { view = { page: 'client', id }; render(); scrollTo(0, 0); }
    else if (a === 'newclient') clientModal(null);
    else if (a === 'editclient') clientModal(clients.find(c => c.id === view.id));
    else if (a === 'delclient') { if (confirm('حذف العميل وكل عملياته وحركاته المرتبطة؟')) { await api.delClient(view.id); view = { page: 'clients' }; if (DEMO) render(); } }
    else if (a === 'newtx') txModal(null);
    else if (a === 'newtxk') txModal(null, el.dataset.k);
    else if (a === 'newother') clientModal(null, 'other');
    else if (a === 'edittx') txModal(txs.find(t => t.id === id));
    else if (a === 'deltx') { const t = txs.find(x => x.id === id); if (confirm('حذف العملية؟' + (t && t.linkedId ? '\nستُحذف حركة الخزينة/البنك المرتبطة بها أيضاً.' : ''))) { await api.delTx(id); if (DEMO) render(); } }
    else if (a === 'addmove') moveModal(view.page, el.dataset.k, null);
    else if (a === 'editmove') moveModal(view.page, null, (view.page === 'cash' ? cash : bank).find(x => x.id === id));
    else if (a === 'delmove') { if (confirm('حذف الحركة؟')) { await api.delMove(view.page, id); if (DEMO) render(); } }
    else if (a === 'sort') { const k = el.dataset.k; tblSort = tblSort.by === k ? { by: k, dir: -tblSort.dir } : { by: k, dir: k === 'name' ? 1 : -1 }; render(); }
    else if (a === 'genrep') { genReport(); render(); }
    else if (a === 'exlx') exportXlsx();
    else if (a === 'expdf') exportPdf();
  } catch (er) { toast('حصل خطأ، حاول تاني'); }
});
function bindInputs() {
  const q = $('#q');
  if (q) q.oninput = e => { search = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#q'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  const tq = $('#tq');
  if (tq) tq.oninput = e => { tblQ = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#tq'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  const rt = $('#rtype');
  if (rt) rt.onchange = () => { rep.type = rt.value; repRows = null; render(); };
  const rc = $('#rclient');
  if (rc) rc.onchange = () => { rep.clientId = rc.value; };
  const rf = $('#rfrom');
  if (rf) rf.onchange = () => { rep.from = rf.value; };
  const rto = $('#rto');
  if (rto) rto.onchange = () => { rep.to = rto.value; };
}
initData().catch(() => { app.innerHTML = '<div class="login"><p>تعذر تحميل الموقع. تأكد من الإنترنت وحدّث الصفحة.</p></div>'; });
