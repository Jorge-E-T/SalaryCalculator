/* =====================================================================
   La Casa De Los Trucos - Payroll: TAX FILINGS
   ---------------------------------------------------------------------
   Calendar of every payroll tax deadline (with "done" marks that sync),
   and worksheets for:
     - Form 941  (federal, quarterly)
     - Form RT-6 (Florida reemployment tax, quarterly)
     - Form 940  (federal unemployment, yearly)
   Wages count on the PAY date (the Monday after the work week).
   Loaded after w2.js.
   ===================================================================== */
(function () {
'use strict';

const P = () => window.PayStubs;
const S = () => window.Shared;
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const amt = v => r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = v => '$' + amt(v);
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function addDays(s, k) { const d = day(s); d.setDate(d.getDate() + k); return ymd(d); }
const nice = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const todayStr = () => ymd(new Date());
const daysUntil = s => Math.round((day(s) - day(todayStr())) / 86400000);
const say = (msg, type = 'info') => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');
const fileSafe = s => String(s || '').replace(/[^\w.-]+/g, '-');

const SS_BASE = { 2024: 168600, 2025: 176100, 2026: 184500 };
const ssBase = y => SS_BASE[y] || SS_BASE[Math.max(...Object.keys(SS_BASE).map(Number))];
const FUTA_BASE = 7000, FUTA_RATE = 0.006, FL_BASE = 7000, ADDL_MED = 200000;
const QM = { 1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12] };
const MONTH = m => new Date(2000, m - 1, 1).toLocaleDateString('en-US', { month: 'long' });

function taxSettings() { return S() ? S().get('tax', { deposit: 'monthly', rtAccount: '', rtRate: 2.7 }) : { deposit: 'monthly', rtAccount: '', rtRate: 2.7 }; }
const employer = () => (window.W2 ? window.W2.employer() : { name: 'LA CASA DE LOS TRUCOS, INC.', ein: '59-1536632' });

/* ---------------------------------------------------------------------
   Due dates: weekends and federal holidays move to the next business day
   --------------------------------------------------------------------- */
function nthWeekday(y, m, wd, k) { const d = new Date(y, m - 1, 1); while (d.getDay() !== wd) d.setDate(d.getDate() + 1); d.setDate(d.getDate() + 7 * (k - 1)); return ymd(d); }
function lastWeekday(y, m, wd) { const d = new Date(y, m, 0); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return ymd(d); }
function observed(s) { const d = day(s); if (d.getDay() === 6) d.setDate(d.getDate() - 1); else if (d.getDay() === 0) d.setDate(d.getDate() + 1); return ymd(d); }
const holidayCache = {};
function fedHolidays(y) {
    if (holidayCache[y]) return holidayCache[y];
    const p = m => String(m).padStart(2, '0');
    return (holidayCache[y] = new Set([
        observed(`${y}-01-01`), nthWeekday(y, 1, 1, 3), nthWeekday(y, 2, 1, 3), lastWeekday(y, 5, 1), observed(`${y}-06-19`),
        observed(`${y}-07-04`), nthWeekday(y, 9, 1, 1), nthWeekday(y, 10, 1, 2), observed(`${y}-11-11`), nthWeekday(y, 11, 4, 4),
        observed(`${y}-12-25`), observed(`${y + 1}-01-01`),
        observed(`${y}-04-16`)   // DC Emancipation Day (moves IRS deadlines)
    ].map(String)));
}
function businessDay(s) {
    let d = s;
    for (let i = 0; i < 10; i++) {
        const w = day(d).getDay();
        if (w !== 0 && w !== 6 && !fedHolidays(day(d).getFullYear()).has(d)) return d;
        d = addDays(d, 1);
    }
    return d;
}
const lastOfMonth = (y, m) => ymd(new Date(y, m, 0));        // m = 1..12
// Semiweekly: paid Wed–Fri -> deposit by the next Wednesday; paid Sat–Tue -> by the next Friday
function semiweeklyDue(pay) {
    const wd = day(pay).getDay();
    const target = (wd >= 3 && wd <= 5) ? 3 : 5;
    let d = addDays(pay, 1);
    while (day(d).getDay() !== target) d = addDays(d, 1);
    return businessDay(d);
}
const DEP_LABEL = { monthly: 'Monthly', semiweekly: 'Twice a week (semiweekly)', quarterly: 'With the 941' };
function quarterDue(y, q) { return q === 4 ? businessDay(`${y + 1}-01-31`) : businessDay(lastOfMonth(y, q * 3 + 1)); }

/* ---------------------------------------------------------------------
   The ledger: every pay record with its pay date and taxable parts
   --------------------------------------------------------------------- */
const payDate = r => addDays(r.weekStartDate, 7);
let ledgerCache = null, ledgerStamp = 0;

async function ledger() {
    if (ledgerCache && Date.now() - ledgerStamp < 1500) return ledgerCache;
    const recs = (await getAllFromStore('employees')).filter(r => r && r.name && r.weekStartDate);
    const rows = recs.map(r => ({ r, name: r.name, week: r.weekStartDate, pay: payDate(r), gross: n(r.grossPay), fed: n(r.deduction) + n(r.bonusTax), ss: n(r.socialSecurityTax), med: n(r.medicareTax) }))
        .sort((a, b) => a.pay.localeCompare(b.pay) || a.name.localeCompare(b.name));
    const cum = {};
    rows.forEach(x => {
        const y = x.pay.slice(0, 4), k = x.name + '|' + y;
        const before = cum[k] || 0, after = before + x.gross;
        cum[k] = after;
        const cap = (base) => Math.max(0, Math.min(after, base) - Math.min(before, base));
        x.year = Number(y);
        x.month = Number(x.pay.slice(5, 7));
        x.q = Math.ceil(x.month / 3);
        x.ssWages = cap(ssBase(x.year));
        x.futa = cap(FUTA_BASE);
        x.flTax = cap(FL_BASE);
        x.addl = Math.max(0, after - Math.max(before, ADDL_MED));
        if (after <= ADDL_MED) x.addl = 0;
        x.erShare = r2(x.ssWages * 0.062) + r2(x.gross * 0.0145);
    });
    ledgerCache = rows; ledgerStamp = Date.now();
    return rows;
}
const sum = (a, f) => r2(a.reduce((t, x) => t + f(x), 0));
async function years() {
    const ys = new Set((await ledger()).map(x => x.year));
    ys.add(new Date().getFullYear());
    return [...ys].sort((a, b) => b - a);
}
// employees who worked in (or were paid for) the pay period that includes a date
function countFor(rows, dateStr) {
    const names = new Set();
    rows.forEach(x => { if (x.week <= dateStr && dateStr <= addDays(x.week, 6) && x.gross > 0) names.add(x.name); });
    return names.size;
}

/* ---------------------------------------------------------------------
   Form 941
   --------------------------------------------------------------------- */
async function f941(y, q) {
    const all = await ledger();
    const rows = all.filter(x => x.year === y && x.q === q);
    const L = {};
    L.l1 = countFor(all, `${y}-${String(q * 3).padStart(2, '0')}-12`);
    L.l2 = sum(rows, x => x.gross);
    L.l3 = sum(rows, x => x.fed);
    L.l5a1 = sum(rows, x => x.ssWages); L.l5a2 = r2(L.l5a1 * 0.124);
    L.l5c1 = sum(rows, x => x.gross); L.l5c2 = r2(L.l5c1 * 0.029);
    L.l5d1 = sum(rows, x => x.addl); L.l5d2 = r2(L.l5d1 * 0.009);
    L.l5e = r2(L.l5a2 + L.l5c2 + L.l5d2);
    L.l6 = r2(L.l3 + L.l5e);
    const empWithheld = sum(rows, x => x.ss + x.med);
    const erShare = r2(r2(L.l5a1 * 0.062) + r2(L.l5c1 * 0.0145));
    L.l10 = r2(L.l3 + empWithheld + erShare + L.l5d2);
    L.l7 = r2(L.l10 - L.l6);
    L.l12 = L.l10;
    const dep = (S() ? S().get('deposits', {}) : {})[`941-${y}Q${q}`];
    const ts = taxSettings();
    L.depositsEntered = dep != null && dep !== '';
    L.l13 = L.depositsEntered ? r2(dep) : (ts.deposit !== 'quarterly' ? L.l12 : 0);
    L.l14 = r2(Math.max(0, L.l12 - L.l13));
    L.l15 = r2(Math.max(0, L.l13 - L.l12));
    // Part 2: tax liability for each month (by pay date)
    const months = QM[q].map(m => r2(rows.filter(x => x.month === m).reduce((t, x) => t + x.fed + x.ss + x.med + x.erShare, 0)));
    const diff = r2(L.l12 - months.reduce((a, b) => a + b, 0));
    if (diff && L.l12) { let i = 2; while (i > 0 && !months[i]) i--; months[i] = r2(months[i] + diff); }
    L.months = months;
    L.small = L.l12 < 2500;
    // Schedule B (semiweekly): tax liability for each payday
    const byDay = new Map();
    rows.forEach(x => byDay.set(x.pay, r2((byDay.get(x.pay) || 0) + x.fed + x.ss + x.med + x.erShare)));
    L.daily = [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, v]) => ({ date: d, amount: v }));
    const dd = r2(L.l12 - L.daily.reduce((a, b) => a + b.amount, 0));
    if (dd && L.daily.length) L.daily[L.daily.length - 1].amount = r2(L.daily[L.daily.length - 1].amount + dd);
    L.semi = ts.deposit === 'semiweekly';
    // per employee
    const by = new Map();
    rows.forEach(x => { const e = by.get(x.name) || { name: x.name, gross: 0, fed: 0, ss: 0, med: 0, weeks: 0 }; e.gross += x.gross; e.fed += x.fed; e.ss += x.ss; e.med += x.med; e.weeks++; by.set(x.name, e); });
    L.employees = [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
    L.paydays = [...new Set(rows.map(x => x.pay))].sort();
    L.year = y; L.q = q; L.due = quarterDue(y, q);
    L.complete = todayStr() > lastOfMonth(y, q * 3);
    return L;
}

/* ---------------------------------------------------------------------
   Florida RT-6
   --------------------------------------------------------------------- */
async function rt6(y, q) {
    const all = await ledger();
    const rows = all.filter(x => x.year === y && x.q === q);
    const ts = taxSettings();
    const rate = n(ts.rtRate != null ? ts.rtRate : 2.7);
    const R = { year: y, q, rate, account: ts.rtAccount || '', due: quarterDue(y, q), complete: todayStr() > lastOfMonth(y, q * 3) };
    R.counts = QM[q].map(m => countFor(all, `${y}-${String(m).padStart(2, '0')}-12`));
    R.l2 = sum(rows, x => x.gross);
    R.l4 = sum(rows, x => x.flTax);
    R.l3 = r2(R.l2 - R.l4);
    R.l5 = r2(R.l4 * rate / 100);
    const by = new Map();
    rows.forEach(x => { const e = by.get(x.name) || { name: x.name, gross: 0, taxable: 0 }; e.gross += x.gross; e.taxable += x.flTax; by.set(x.name, e); });
    R.employees = [...by.values()].map(e => ({ ...e, gross: r2(e.gross), taxable: r2(e.taxable), ssn: (findEmployee(e.name) || {}).ssn || '' })).sort((a, b) => a.name.localeCompare(b.name));
    return R;
}

/* ---------------------------------------------------------------------
   Form 940
   --------------------------------------------------------------------- */
async function f940(y) {
    const all = await ledger();
    const rows = all.filter(x => x.year === y);
    const F = { year: y, due: businessDay(`${y + 1}-01-31`), complete: todayStr() > `${y}-12-31` };
    F.l3 = sum(rows, x => x.gross);
    F.l4 = 0;
    const byEmp = new Map();
    rows.forEach(x => byEmp.set(x.name, (byEmp.get(x.name) || 0) + x.gross));
    F.l5 = r2([...byEmp.values()].reduce((t, g) => t + Math.max(0, g - FUTA_BASE), 0));
    F.l6 = r2(F.l4 + F.l5);
    F.l7 = r2(F.l3 - F.l6);
    F.l8 = r2(F.l7 * FUTA_RATE);
    F.l12 = F.l8;
    const dep = (S() ? S().get('deposits', {}) : {})[`940-${y}`];
    F.depositsEntered = dep != null && dep !== '';
    F.l13 = F.depositsEntered ? r2(dep) : 0;
    F.l14 = r2(Math.max(0, F.l12 - F.l13));
    F.l15 = r2(Math.max(0, F.l13 - F.l12));
    F.quarters = [1, 2, 3, 4].map(q => r2(rows.filter(x => x.q === q).reduce((t, x) => t + x.futa, 0) * FUTA_RATE));
    const diff = r2(F.l12 - F.quarters.reduce((a, b) => a + b, 0));
    if (diff) { let i = 3; while (i > 0 && !F.quarters[i]) i--; F.quarters[i] = r2(F.quarters[i] + diff); }
    F.employees = [...byEmp.entries()].map(([name, g]) => ({ name, gross: r2(g), excess: r2(Math.max(0, g - FUTA_BASE)), taxable: r2(Math.min(g, FUTA_BASE)) })).sort((a, b) => a.name.localeCompare(b.name));
    F.count = byEmp.size;
    return F;
}

/* ---------------------------------------------------------------------
   Calendar of deadlines
   --------------------------------------------------------------------- */
const filedMap = () => (S() ? S().get('filed', {}) : {});
async function deadlines() {
    const all = await ledger();
    const ts = taxSettings();
    const today = todayStr();
    const cy = new Date().getFullYear();
    const ys = new Set(all.map(x => x.year)); ys.add(cy);
    const filed = filedMap();
    const firstPay = all.length ? all[0].pay : today;
    let from = S() ? S().get('taxTrackFrom') : null;
    if (!from && S() && isAdmin()) { from = today; S().set('taxTrackFrom', from); }
    from = from || today;
    const out = [];
    const add = d => {
        d.done = filed[d.id] || null;
        if (!d.done && d.due < from) return;                       // before you started tracking here
        out.push(d);
    };
    [...ys].forEach(y => {
        for (let q = 1; q <= 4; q++) {
            if (y === cy && `${y}-${String((q - 1) * 3 + 1).padStart(2, '0')}-01` > today) continue;      // quarter hasn't started
            if (lastOfMonth(y, q * 3) < firstPay) continue;                                                // before the first payday in the app
            const rows = all.filter(x => x.year === y && x.q === q);
            const liab = sum(rows, x => x.fed + x.ss + x.med + x.erShare);
            const fl = sum(rows, x => x.flTax) * n(ts.rtRate != null ? ts.rtRate : 2.7) / 100;
            add({ id: `941-${y}Q${q}`, kind: '941', tab: '941', y, q, title: 'Form 941', what: `Federal payroll tax return · Q${q} ${y}`, due: quarterDue(y, q), amount: liab, amountNote: 'total tax for the quarter' });
            add({ id: `rt6-${y}Q${q}`, kind: 'rt6', tab: 'rt6', y, q, title: 'Florida RT-6', what: `Reemployment tax report · Q${q} ${y}`, due: quarterDue(y, q), amount: r2(fl), amountNote: 'tax due' });
        }
        if (ts.deposit === 'semiweekly') {
            const days = [...new Set(all.filter(x => x.year === y && x.pay <= addDays(today, 7)).map(x => x.pay))].sort();
            days.forEach(pd => {
                const rows = all.filter(x => x.pay === pd);
                const liab = sum(rows, x => x.fed + x.ss + x.med + x.erShare);
                if (!liab) return;
                add({ id: `dep-${pd}`, kind: 'deposit', tab: '941', y, q: Math.ceil(Number(pd.slice(5, 7)) / 3), title: 'Federal tax deposit', what: `Payday ${nice(pd)} payroll taxes · pay on EFTPS`, due: semiweeklyDue(pd), amount: liab, amountNote: 'to deposit' });
            });
        }
        if (ts.deposit === 'monthly') {
            for (let m = 1; m <= 12; m++) {
                if (`${y}-${String(m).padStart(2, '0')}-01` > today) break;
                const rows = all.filter(x => x.year === y && x.month === m);
                const liab = sum(rows, x => x.fed + x.ss + x.med + x.erShare);
                if (!liab) continue;
                add({ id: `dep-${y}-${String(m).padStart(2, '0')}`, kind: 'deposit', tab: '941', y, q: Math.ceil(m / 3), title: 'Federal tax deposit', what: `${MONTH(m)} ${y} payroll taxes · pay on EFTPS`, due: businessDay(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-15`), amount: liab, amountNote: 'to deposit' });
            }
        }
        // FUTA deposits only when more than $500 has built up
        let carry = 0;
        for (let q = 1; q <= 3; q++) {
            carry += sum(all.filter(x => x.year === y && x.q === q), x => x.futa) * FUTA_RATE;
            if (carry > 500) { add({ id: `futa-${y}Q${q}`, kind: 'deposit', tab: '940', y, q, title: 'FUTA deposit', what: `Federal unemployment tax · Q${q} ${y}`, due: quarterDue(y, q), amount: r2(carry), amountNote: 'to deposit' }); carry = 0; }
        }
        if (y <= cy && `${y}-12-31` >= firstPay) {
            const yr = all.filter(x => x.year === y);
            add({ id: `940-${y}`, kind: '940', tab: '940', y, title: 'Form 940', what: `Federal unemployment tax return · ${y}`, due: businessDay(`${y + 1}-01-31`), amount: r2(sum(yr, x => x.futa) * FUTA_RATE), amountNote: 'FUTA tax' });
            add({ id: `w2-${y}`, kind: 'w2', tab: 'w2', y, title: 'W-2s and W-3', what: `Give employees their W-2s and file with the SSA · ${y}`, due: businessDay(`${y + 1}-01-31`), amount: null });
        }
    });
    out.forEach(d => {
        d.days = daysUntil(d.due);
        d.status = d.done ? 'done' : d.days < 0 ? 'overdue' : d.days <= 14 ? 'soon' : 'later';
    });
    return out.sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
}
function countdown(d) {
    if (d.done) return `<span class="chip ok">✓ Done ${h(nice(d.done.date))}</span>`;
    if (d.days < 0) return `<span class="chip bad">${-d.days} day${d.days === -1 ? '' : 's'} late</span>`;
    if (d.days === 0) return '<span class="chip warn">Due today</span>';
    if (d.days === 1) return '<span class="chip warn">Due tomorrow</span>';
    return `<span class="chip ${d.days <= 14 ? 'warn' : ''}">In ${d.days} days</span>`;
}
async function setDone(id, on) {
    const f = { ...filedMap() };
    if (on) f[id] = { date: todayStr(), at: new Date().toISOString() }; else delete f[id];
    S().set('filed', f);
    await renderAll();
    window.dispatchEvent(new Event('tax-deadlines-changed'));
}

/* ---------------------------------------------------------------------
   Page
   --------------------------------------------------------------------- */
let tab = 'calendar';
const sel = { y: new Date().getFullYear(), q: Math.ceil((new Date().getMonth() + 1) / 3), y940: new Date().getFullYear() - (new Date().getMonth() < 2 ? 1 : 0) };
const pageOn = () => { const p = $('page-taxes'); return !!(p && p.classList.contains('on')); };

function setTab(t, fromHash) {
    tab = ['calendar', '941', 'rt6', '940', 'w2'].includes(t) ? t : 'calendar';
    document.querySelectorAll('#taxTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    document.querySelectorAll('#page-taxes .tax-panel').forEach(p => { p.hidden = p.dataset.tab !== tab; });
    if (!fromHash) { const want = `#/taxes/${tab}`; if (location.hash !== want) history.replaceState(null, '', want); }
    renderAll();
}
async function renderAll() {
    if (!pageOn() || !db) return;
    if (!isAdmin()) { $('taxCalendarPanel').innerHTML = '<div class="card"><p class="muted">Only an admin can see tax filings.</p></div>'; return; }
    try { window.W2 && window.W2.renderEmployer(); } catch (e) { /* ignore */ }
    ledgerCache = null;
    if (tab === 'calendar') await renderCalendar();
    else if (tab === '941') await render941();
    else if (tab === 'rt6') await renderRt6();
    else if (tab === '940') await render940();
    else if (tab === 'w2' && window.W2) await window.W2.refresh(true);
}

function periodPicker(id, years, y, q, withQ = true) {
    return `<div class="filters tax-period">
        <label class="field"><span>Year</span><select id="${id}Y">${years.map(v => `<option value="${v}" ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        ${withQ ? `<div class="field"><span>Quarter</span><div class="seg" id="${id}Q">${[1, 2, 3, 4].map(v => `<button type="button" data-q="${v}" class="${v === q ? 'on' : ''}">Q${v}</button>`).join('')}</div></div>` : ''}
    </div>`;
}
function wirePicker(id, onPick) {
    $(id + 'Y').addEventListener('change', e => onPick({ y: Number(e.target.value) }));
    const qs = $(id + 'Q');
    if (qs) qs.addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (b) onPick({ q: Number(b.dataset.q) }); });
}
function lineRows(lines) {
    return lines.map(([no, label, val, cls]) => `<tr class="${cls || ''}"><td class="ln">${h(no)}</td><td>${label}</td><td class="num">${val}</td></tr>`).join('');
}
function statusLine(id, due, complete, extra = '') {
    const d = { due, days: daysUntil(due), done: filedMap()[id] };
    const chip = countdown(d);
    return `<div class="tax-status">
        <span>Due <b>${h(nice(due))}</b> ${chip}</span>
        ${!complete ? '<span class="chip warn">Period still in progress: numbers will grow</span>' : ''}
        ${extra}
        <span class="grow"></span>
        <button type="button" class="btn btn-sm" data-done="${h(id)}" data-on="${d.done ? 0 : 1}">${d.done ? 'Undo “filed”' : '✓ Mark as filed'}</button>
    </div>`;
}
function wireDone(box) {
    box.querySelectorAll('[data-done]').forEach(b => b.addEventListener('click', () => setDone(b.dataset.done, b.dataset.on === '1')));
}
function stepsCard(title, sections) {
    return `<details class="card fold tax-steps" open><summary><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg><span>${h(title)}</span><svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary><div class="fold-body">
        ${sections.map(([t, items, note]) => `<h4>${t}</h4><ol class="steps">${items.map(i => `<li>${i}</li>`).join('')}</ol>${note ? `<p class="field-hint">${note}</p>` : ''}`).join('')}
    </div></details>`;
}
const ext = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

/* ---------- calendar ---------- */
async function renderCalendar() {
    const list = await deadlines();
    const box = $('taxCalendarPanel');
    const open = list.filter(d => !d.done);
    const overdue = open.filter(d => d.days < 0);
    const soon = open.filter(d => d.days >= 0 && d.days <= 14);
    const upcoming = open.filter(d => d.days >= 0 && d.days <= 400);
    const done = list.filter(d => d.done).sort((a, b) => b.due.localeCompare(a.due));
    const item = d => `<li class="dl ${d.status}">
        <div class="dl-date"><b>${h(day(d.due).toLocaleDateString('en-US', { month: 'short' }))}</b><span>${day(d.due).getDate()}</span></div>
        <div class="dl-main"><b>${h(d.title)}</b><span class="muted">${h(d.what)}</span>${d.amount != null ? `<span class="dl-amt">${money(d.amount)} <small>${h(d.amountNote || '')}</small></span>` : ''}</div>
        <div class="dl-side">${countdown(d)}
            <div class="btn-row"><button type="button" class="btn btn-sm" data-open="${h(d.tab)}" data-y="${d.y}" data-q="${d.q || ''}">Open</button>
            <button type="button" class="btn btn-sm ${d.done ? '' : 'btn-primary'}" data-done="${h(d.id)}" data-on="${d.done ? 0 : 1}">${d.done ? 'Undo' : '✓ Done'}</button></div></div>
    </li>`;
    const group = arr => {
        const by = new Map();
        arr.forEach(d => { const k = d.due.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(d); });
        return [...by.entries()].map(([k, ds]) => `<h4 class="dl-month">${h(day(k + '-01').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }))}</h4><ul class="dl-list">${ds.map(item).join('')}</ul>`).join('');
    };
    const ts = taxSettings();
    box.innerHTML = `
        <div class="bd-kpis tax-kpis">
            <div class="kpi ${overdue.length ? 'bad' : ''}"><span>Overdue</span><b>${overdue.length}</b></div>
            <div class="kpi ${soon.length ? 'warn' : ''}"><span>Due in the next 14 days</span><b>${soon.length}</b></div>
            <div class="kpi"><span>Next deadline</span><b>${upcoming[0] ? h(nice(upcoming[0].due)) : '—'}</b><small>${upcoming[0] ? h(upcoming[0].title) : ''}</small></div>
            <div class="kpi"><span>Deposit schedule</span><b>${DEP_LABEL[ts.deposit] || 'Monthly'}</b><small>change in Settings → Business &amp; tax settings</small></div>
        </div>
        <div class="card">
            <div class="card-head"><h3>Deadlines</h3><p class="field-hint">Mark each one done after you file or pay. The marks sync to your other devices.</p></div>
            ${overdue.length ? `<h4 class="dl-month bad">Overdue</h4><ul class="dl-list">${overdue.map(item).join('')}</ul>` : ''}
            ${group(upcoming) || '<p class="muted">Nothing due. 🎉</p>'}
        </div>
        ${done.length ? `<details class="card fold" open><summary><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg><span>Done (${done.length})</span><svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary><div class="fold-body"><ul class="dl-list">${done.map(item).join('')}</ul></div></details>` : ''}
        <div class="card tax-track"><label class="field"><span>Track deadlines from</span><input type="date" id="taxTrackFrom" value="${h(S().get('taxTrackFrom') || '')}"></label>
            <p class="field-hint">Deadlines before this date are not listed (you handled them before using this calendar). Due dates already move past weekends and federal holidays. Amounts are estimates from your payroll entries; check them before you pay.</p></div>`;
    wireDone(box);
    $('taxTrackFrom').addEventListener('change', e => { if (e.target.value) { S().set('taxTrackFrom', e.target.value); renderAll(); updateBadge(); } });
    box.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.y) { sel.y = Number(b.dataset.y); sel.y940 = Number(b.dataset.y); }
        if (b.dataset.q) sel.q = Number(b.dataset.q);
        setTab(b.dataset.open);
    }));
    updateBadge(list);
}

/* ---------- 941 ---------- */
async function render941() {
    const box = $('tax941Panel');
    const L = await f941(sel.y, sel.q);
    const ys = await years();
    const ts = taxSettings();
    const er = employer();
    box.innerHTML = `
        <div class="card">
            ${periodPicker('t941', ys, sel.y, sel.q)}
            ${statusLine(`941-${sel.y}Q${sel.q}`, L.due, L.complete)}
        </div>
        <div class="grid-2 tax-grid">
            <div class="card">
                <div class="card-head"><h3>Form 941 · Q${sel.q} ${sel.y}</h3><button type="button" class="btn btn-sm btn-primary" id="t941Pdf"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>PDF worksheet</button></div>
                <p class="field-hint">EIN ${h(er.ein)} · ${h(er.name)} · ${L.paydays.length} paydays (${h(nice(L.paydays[0]))}${L.paydays.length > 1 ? ' – ' + h(nice(L.paydays[L.paydays.length - 1])) : ''})</p>
                <table class="form-lines"><tbody>${lineRows([
                    ['1', 'Number of employees paid for the pay period including ' + MONTH(sel.q * 3) + ' 12', String(L.l1)],
                    ['2', 'Wages, tips, and other compensation', money(L.l2)],
                    ['3', 'Federal income tax withheld', money(L.l3)],
                    ['5a', `Taxable social security wages ${money(L.l5a1)} × 0.124`, money(L.l5a2)],
                    ['5b', 'Taxable social security tips', money(0)],
                    ['5c', `Taxable Medicare wages ${money(L.l5c1)} × 0.029`, money(L.l5c2)],
                    ['5d', `Wages subject to Additional Medicare ${money(L.l5d1)} × 0.009`, money(L.l5d2)],
                    ['5e', 'Total social security and Medicare taxes', money(L.l5e), 'sub'],
                    ['6', 'Total taxes before adjustments', money(L.l6), 'sub'],
                    ['7', 'Current quarter’s adjustment for fractions of cents', money(L.l7)],
                    ['10', 'Total taxes after adjustments', money(L.l10), 'sub'],
                    ['12', 'Total taxes after adjustments and credits', money(L.l12), 'key'],
                    ['13', `Total deposits for this quarter ${L.depositsEntered ? '' : '<small>(assumed)</small>'}`, money(L.l13)],
                    ['14', 'Balance due', money(L.l14), L.l14 ? 'key' : ''],
                    ['15', 'Overpayment', money(L.l15)]
                ])}</tbody></table>
                <label class="field tax-dep"><span>Deposits you made for this quarter (from EFTPS)</span><input type="number" step="0.01" min="0" id="t941Dep" value="${L.depositsEntered ? L.l13 : ''}" placeholder="${ts.deposit !== 'quarterly' ? amt(L.l12) + ' if every deposit was made' : '0.00'}"></label>
            </div>
            <div class="stack">
                <div class="card">
                    <div class="card-head"><h3>Part 2 · Deposit schedule</h3></div>
                    ${L.semi ? `<p>Check <b>“You were a semiweekly schedule depositor”</b> (third box on line 16) and attach <b>Schedule B (Form 941)</b> with the tax liability for each payday:</p>
                    <table class="table"><thead><tr><th>Payday</th><th>Deposit due</th><th class="num">Tax liability</th></tr></thead><tbody>
                        ${L.daily.map(d => `<tr><td>${h(nice(d.date))}</td><td>${h(nice(semiweeklyDue(d.date)))}</td><td class="num">${money(d.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">No paydays in this quarter.</td></tr>'}
                        <tr class="total-row"><td>Total (must equal line 12)</td><td></td><td class="num">${money(L.daily.reduce((a, b) => a + b.amount, 0))}</td></tr>
                    </tbody></table>
                    <p class="field-hint">On Schedule B, write each amount on the line for that payday’s day of the month. Paydays on Monday are due the Friday of the same week.</p>`
                    : `${L.small ? `<p>Line 12 is less than $2,500: check the <b>first box</b> on line 16. You may pay this with the return.</p>` : `<p>Check <b>“You were a monthly schedule depositor”</b> and enter each month’s tax liability (line 16):</p>`}
                    <table class="table"><thead><tr><th>Month</th><th class="num">Tax liability</th></tr></thead><tbody>
                        ${QM[sel.q].map((m, i) => `<tr><td>Month ${i + 1} · ${h(MONTH(m))}</td><td class="num">${money(L.months[i])}</td></tr>`).join('')}
                        <tr class="total-row"><td>Total (must equal line 12)</td><td class="num">${money(L.months.reduce((a, b) => a + b, 0))}</td></tr>
                    </tbody></table>`}
                    <p class="field-hint">Tax liability is the federal tax withheld plus both halves of social security and Medicare for the paydays.</p>
                </div>
                <div class="card">
                    <div class="card-head"><h3>By employee</h3></div>
                    <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th class="num">Weeks</th><th class="num">Wages</th><th class="num">Fed. tax</th><th class="num">SS withheld</th><th class="num">Medicare withheld</th></tr></thead><tbody>
                        ${L.employees.map(e => `<tr><td><b>${h(e.name)}</b></td><td class="num">${e.weeks}</td><td class="num">${money(e.gross)}</td><td class="num">${money(e.fed)}</td><td class="num">${money(e.ss)}</td><td class="num">${money(e.med)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No paydays in this quarter.</td></tr>'}
                    </tbody></table></div>
                </div>
            </div>
        </div>
        ${stepsCard('How to file Form 941 and pay', STEPS941(L, ts))}`;
    wirePicker('t941', v => { Object.assign(sel, v); render941(); });
    wireDone(box);
    $('t941Dep').addEventListener('change', e => saveDeposit(`941-${sel.y}Q${sel.q}`, e.target.value).then(render941));
    $('t941Pdf').addEventListener('click', () => pdf941(L));
}
function STEPS941(L, ts) {
    return [
        ['Pay the tax (deposits)', [
            `Federal payroll taxes must be paid electronically. Enroll once in ${ext('https://www.eftps.gov', 'EFTPS')} (free; the PIN comes by mail).`,
            ts.deposit === 'semiweekly' ? 'Semiweekly schedule: pay each payday’s tax within days. Wages paid Wednesday–Friday are due the next <b>Wednesday</b>; wages paid Saturday–Tuesday (your Monday paydays) are due the next <b>Friday</b>. The Calendar tab lists each one.'
                : ts.deposit === 'monthly' ? 'Monthly schedule: pay each month’s tax (Part 2 amounts) by the <b>15th of the next month</b>. The Calendar tab reminds you.' : 'If line 12 is under $2,500 for the quarter, you may pay it with the return instead of depositing.',
            'In EFTPS choose Form 941, the tax period (quarter), and the amount.'
        ]],
        ['File the return (by ' + h(nice(L.due)) + ')', [
            'Download the PDF worksheet. It has every line you need.',
            `<b>Online:</b> e-file with IRS-approved tax software or an e-file provider, or have your accountant e-file it.`,
            `<b>Paper:</b> get Form 941 for ${L.year} from ${ext('https://www.irs.gov/forms-pubs/about-form-941', 'irs.gov/form941')}, fill it in from the worksheet, sign it, and mail it to the Florida address in “Where Should You File?” in the Instructions for Form 941 (one address without payment, another with payment).`,
            'Lines not shown here (tips, sick pay, credits) are zero for your business.',
            'Come back and press <b>Mark as filed</b>.'
        ], 'Wages count in the quarter they were paid (the Monday after the work week). Have your accountant review the numbers.']
    ];
}

/* ---------- RT-6 ---------- */
async function renderRt6() {
    const box = $('taxRt6Panel');
    const R = await rt6(sel.y, sel.q);
    const ys = await years();
    const er = employer();
    box.innerHTML = `
        <div class="card">
            ${periodPicker('trt', ys, sel.y, sel.q)}
            ${statusLine(`rt6-${sel.y}Q${sel.q}`, R.due, R.complete, !R.account ? '<span class="chip warn">Add your RT account number in Business &amp; tax settings</span>' : '')}
        </div>
        <div class="grid-2 tax-grid">
            <div class="card">
                <div class="card-head"><h3>Florida RT-6 · Q${sel.q} ${sel.y}</h3><button type="button" class="btn btn-sm btn-primary" id="trtPdf"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>PDF worksheet</button></div>
                <p class="field-hint">RT account ${h(R.account || '—')} · FEIN ${h(er.ein)} · tax rate ${R.rate.toFixed(2)}%</p>
                <table class="form-lines"><tbody>${lineRows([
                    ['1', 'Covered employees (pay period including the 12th): ' + QM[sel.q].map((m, i) => `${h(MONTH(m).slice(0, 3))} <b>${R.counts[i]}</b>`).join(' · '), ''],
                    ['2', 'Gross wages paid this quarter', money(R.l2)],
                    ['3', 'Excess wages (over $7,000 per employee this year)', money(R.l3)],
                    ['4', 'Taxable wages paid this quarter', money(R.l4), 'sub'],
                    ['5', `Tax due (line 4 × ${R.rate.toFixed(2)}%)`, money(R.l5), 'key']
                ])}</tbody></table>
                <p class="field-hint">The report must be filed every quarter, even when no tax is due.</p>
            </div>
            <div class="card">
                <div class="card-head"><h3>Employee wages (lines 10–12)</h3></div>
                <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th>SSN</th><th class="num">12a Gross wages</th><th class="num">12b Taxable wages</th></tr></thead><tbody>
                    ${R.employees.map(e => `<tr><td><b>${h(e.name)}</b></td><td>${h(window.W2 ? window.W2.maskSsn(e.ssn) : '')}</td><td class="num">${money(e.gross)}</td><td class="num">${money(e.taxable)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No paydays in this quarter.</td></tr>'}
                    ${R.employees.length > 1 ? `<tr class="total-row"><td>Total</td><td></td><td class="num">${money(R.l2)}</td><td class="num">${money(R.l4)}</td></tr>` : ''}
                </tbody></table></div>
                <p class="field-hint">The PDF worksheet shows full SSNs; keep it private.</p>
            </div>
        </div>
        ${stepsCard('How to file the RT-6 and pay', [
            ['Online (recommended), by ' + h(nice(R.due)), [
                `Go to ${ext('https://floridarevenue.com/taxes/taxesfees/Pages/rt_return_pay.aspx', 'floridarevenue.com → Reemployment Tax → File and pay')} and log in with your RT account number.`,
                'Choose <b>Quarterly RT-6</b> and the quarter.',
                'Enter line 1 (employees each month), then each employee’s gross and taxable wages from the worksheet. The site adds the totals and the tax.',
                'Pay by e-check (debit) in the same session, then save the confirmation.'
            ]],
            ['Or on paper', [
                'Fill in Form RT-6 from the worksheet and sign it.',
                'Make the check payable to <b>Florida U.C. Fund</b> and write your RT account number on it.',
                'Mail the report and payment coupon to the Florida Department of Revenue address on the form.'
            ], 'Only the first $7,000 paid to each employee per year is taxable. Your rate is on Form RT-20, mailed each December.']
        ])}`;
    wirePicker('trt', v => { Object.assign(sel, v); renderRt6(); });
    wireDone(box);
    $('trtPdf').addEventListener('click', () => pdfRt6(R));
}

/* ---------- 940 ---------- */
async function render940() {
    const box = $('tax940Panel');
    const F = await f940(sel.y940);
    const ys = await years();
    const er = employer();
    box.innerHTML = `
        <div class="card">
            ${periodPicker('t940', ys, sel.y940, 0, false)}
            ${statusLine(`940-${sel.y940}`, F.due, F.complete)}
        </div>
        <div class="grid-2 tax-grid">
            <div class="card">
                <div class="card-head"><h3>Form 940 · ${sel.y940}</h3><button type="button" class="btn btn-sm btn-primary" id="t940Pdf"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>PDF worksheet</button></div>
                <p class="field-hint">EIN ${h(er.ein)} · ${h(er.name)} · ${F.count} employee${F.count === 1 ? '' : 's'}</p>
                <table class="form-lines"><tbody>${lineRows([
                    ['1a', 'State where you paid state unemployment tax', 'FL'],
                    ['2', 'Credit reduction state?', 'No'],
                    ['3', 'Total payments to all employees', money(F.l3)],
                    ['4', 'Payments exempt from FUTA tax', money(F.l4)],
                    ['5', 'Payments over $7,000 to each employee', money(F.l5)],
                    ['6', 'Subtotal (line 4 + line 5)', money(F.l6), 'sub'],
                    ['7', 'Total taxable FUTA wages', money(F.l7), 'sub'],
                    ['8', 'FUTA tax before adjustments (line 7 × 0.006)', money(F.l8)],
                    ['12', 'Total FUTA tax after adjustments', money(F.l12), 'key'],
                    ['13', 'FUTA tax deposited for the year', money(F.l13)],
                    ['14', 'Balance due', money(F.l14), F.l14 ? 'key' : ''],
                    ['15', 'Overpayment', money(F.l15)]
                ])}</tbody></table>
                <label class="field tax-dep"><span>FUTA you already deposited for ${sel.y940}</span><input type="number" step="0.01" min="0" id="t940Dep" value="${F.depositsEntered ? F.l13 : ''}" placeholder="0.00"></label>
            </div>
            <div class="stack">
                <div class="card">
                    <div class="card-head"><h3>Part 5 · Liability by quarter</h3></div>
                    ${F.l12 <= 500 ? '<p>Line 12 is $500 or less: you can skip Part 5 and pay the balance with the return (or by EFTPS).</p>' : '<p>Line 12 is over $500: fill in line 16 with these amounts.</p>'}
                    <table class="table"><thead><tr><th>Quarter</th><th class="num">FUTA liability</th></tr></thead><tbody>
                        ${F.quarters.map((v, i) => `<tr><td>16${'abcd'[i]} · Q${i + 1}</td><td class="num">${money(v)}</td></tr>`).join('')}
                        <tr class="total-row"><td>Total (line 17 = line 12)</td><td class="num">${money(F.quarters.reduce((a, b) => a + b, 0))}</td></tr>
                    </tbody></table>
                </div>
                <div class="card">
                    <div class="card-head"><h3>By employee</h3></div>
                    <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th class="num">Paid</th><th class="num">Over $7,000</th><th class="num">FUTA wages</th></tr></thead><tbody>
                        ${F.employees.map(e => `<tr><td><b>${h(e.name)}</b></td><td class="num">${money(e.gross)}</td><td class="num">${money(e.excess)}</td><td class="num">${money(e.taxable)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No wages this year.</td></tr>'}
                    </tbody></table></div>
                </div>
            </div>
        </div>
        ${stepsCard('How to file Form 940 and pay', [
            ['File by ' + h(nice(F.due)), [
                'Download the PDF worksheet.',
                '<b>Online:</b> e-file with IRS-approved tax software or an e-file provider, or have your accountant do it.',
                `<b>Paper:</b> get Form 940 for ${sel.y940} from ${ext('https://www.irs.gov/forms-pubs/about-form-940', 'irs.gov/form940')}, fill it in from the worksheet, sign it, and mail it to the address for Florida in the Instructions for Form 940.`,
                'Line 1a: FL. Leave line 2 unchecked: Florida is not a credit reduction state. Lines 9–11 are blank because you paid Florida reemployment tax on time.',
                'Come back and press <b>Mark as filed</b>.'
            ]],
            ['Pay', [
                'If the FUTA tax ever builds up to more than $500, deposit it through EFTPS by the end of the month after that quarter. The Calendar shows when.',
                'Otherwise pay the balance with the return, by EFTPS, or with Form 940-V.'
            ], 'If all FUTA tax was deposited on time, you get until February 10 to file.']
        ])}`;
    wirePicker('t940', v => { if (v.y) sel.y940 = v.y; render940(); });
    wireDone(box);
    $('t940Dep').addEventListener('change', e => saveDeposit(`940-${sel.y940}`, e.target.value).then(render940));
    $('t940Pdf').addEventListener('click', () => pdf940(F));
}

async function saveDeposit(key, val) {
    const d = { ...(S().get('deposits', {}) || {}) };
    if (val === '' || val == null) delete d[key]; else d[key] = r2(val);
    S().set('deposits', d);
}

/* ---------------------------------------------------------------------
   PDF worksheets
   --------------------------------------------------------------------- */
async function startPdf(title, sub, boxLabel, boxValue) {
    const ps = P();
    const logo = await ps.logoDataUrl();
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
    const st = { y: ps.pdfHeader(doc, logo, title, sub, boxLabel, boxValue) };
    return { doc, st, ps };
}
function pdfSteps(doc, title, sections) {
    doc.addPage();
    let y = 54;
    const strip = t => String(t).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/[“”]/g, '"').replace(/[’]/g, "'").replace(/[–—]/g, '-').replace(/→/g, '>');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(36, 26, 40); doc.text(strip(title), 42, y); y += 22;
    sections.forEach(([head, items, note]) => {
        if (y > 700) { doc.addPage(); y = 54; }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(36, 26, 40); doc.text(strip(head), 42, y); y += 16;
        items.forEach((t, i) => {
            const lines = doc.splitTextToSize(strip(t), 506);
            if (y + lines.length * 12 > 750) { doc.addPage(); y = 54; }
            doc.setFontSize(9.5); doc.setTextColor(36, 29, 37);
            doc.setFont('helvetica', 'bold'); doc.text(`${i + 1}.`, 46, y);
            doc.setFont('helvetica', 'normal'); doc.text(lines, 62, y); y += lines.length * 12 + 4;
        });
        if (note) { doc.setFont('helvetica', 'italic'); doc.setFontSize(9); doc.setTextColor(108, 98, 112); const l = doc.splitTextToSize(strip(note), 520); doc.text(l, 42, y + 2); y += l.length * 11 + 6; }
        y += 8;
    });
}
const lineCols = [{ t: 'Line', w: .1 }, { t: 'Description', w: .68 }, { t: 'Amount', w: .22, r: 1 }];
const strip = t => String(t).replace(/<[^>]+>/g, '').replace(/[’]/g, "'").replace(/[×]/g, 'x');

async function pdf941(L) {
    const er = employer(), ts = taxSettings();
    const { doc, st, ps } = await startPdf(`FORM 941 WORKSHEET · Q${L.q} ${L.year}`, `Due ${nice(L.due)}`, 'LINE 12 TOTAL TAX', money(L.l12));
    ps.pdfPairs(doc, st, [['EMPLOYER', er.name], ['EIN', er.ein]], [['QUARTER', `Q${L.q} ${L.year}`], ['PAYDAYS', String(L.paydays.length)], ['DEPOSITS', ts.deposit === 'semiweekly' ? 'Semiweekly' : ts.deposit === 'monthly' ? 'Monthly' : 'With return']]);
    ps.pdfTable(doc, st, lineCols, [
        ['1', 'Employees paid for the pay period including ' + MONTH(L.q * 3) + ' 12', String(L.l1)],
        ['2', 'Wages, tips, and other compensation', amt(L.l2)],
        ['3', 'Federal income tax withheld', amt(L.l3)],
        ['5a', `Taxable social security wages (col. 1: ${amt(L.l5a1)}) x 0.124`, amt(L.l5a2)],
        ['5b', 'Taxable social security tips', '0.00'],
        ['5c', `Taxable Medicare wages (col. 1: ${amt(L.l5c1)}) x 0.029`, amt(L.l5c2)],
        ['5d', `Additional Medicare wages (col. 1: ${amt(L.l5d1)}) x 0.009`, amt(L.l5d2)],
        ['5e', 'Total social security and Medicare taxes', amt(L.l5e)],
        ['6', 'Total taxes before adjustments', amt(L.l6)],
        ['7', "Current quarter's adjustment for fractions of cents", amt(L.l7)],
        ['10', 'Total taxes after adjustments', amt(L.l10)],
        ['12', 'Total taxes after adjustments and credits', amt(L.l12)],
        ['13', 'Total deposits for this quarter' + (L.depositsEntered ? '' : ' (assumed - check EFTPS)'), amt(L.l13)],
        ['14', 'Balance due', amt(L.l14)],
        ['15', 'Overpayment', amt(L.l15)]
    ], null, { fontSize: 9 });
    if (L.semi) ps.pdfTable(doc, st, [{ t: 'Line 16: semiweekly depositor - Schedule B (Form 941), by payday', w: .5 }, { t: 'Deposit due', w: .25 }, { t: 'Liability', w: .25, r: 1 }],
        L.daily.map(d => [nice(d.date), nice(semiweeklyDue(d.date)), amt(d.amount)]), ['Total liability for quarter', '', amt(L.daily.reduce((a, b) => a + b.amount, 0))], { fontSize: 9 });
    else ps.pdfTable(doc, st, [{ t: L.small ? 'Line 16: check box 1 (line 12 under $2,500)' : 'Line 16: monthly schedule depositor', w: .7 }, { t: 'Liability', w: .3, r: 1 }],
        QM[L.q].map((m, i) => [`Month ${i + 1} (${MONTH(m)})`, amt(L.months[i])]), ['Total liability for quarter', amt(L.months.reduce((a, b) => a + b, 0))], { fontSize: 9 });
    ps.pdfTable(doc, st, [{ t: 'Employee', w: .3 }, { t: 'Weeks', w: .1, r: 1 }, { t: 'Wages', w: .15, r: 1 }, { t: 'Fed. tax', w: .15, r: 1 }, { t: 'SS w/h', w: .15, r: 1 }, { t: 'Medicare w/h', w: .15, r: 1 }],
        L.employees.map(e => [e.name, String(e.weeks), amt(e.gross), amt(e.fed), amt(e.ss), amt(e.med)]), null, { fontSize: 8.5 });
    ps.pdfFooter(doc, st, ['Prepared with La Casa Payroll. Have your accountant review before filing.', 'Wages count in the quarter they were paid (the Monday after the work week).']);
    pdfSteps(doc, `How to file Form 941 for Q${L.q} ${L.year}`, STEPS941(L, ts));
    doc.save(`Form-941-worksheet-${L.year}-Q${L.q}.pdf`);
}
async function pdfRt6(R) {
    const er = employer();
    const { doc, st, ps } = await startPdf(`FLORIDA RT-6 WORKSHEET · Q${R.q} ${R.year}`, 'CONFIDENTIAL - contains full SSNs', 'LINE 5 TAX DUE', money(R.l5));
    ps.pdfPairs(doc, st, [['EMPLOYER', er.name], ['FEIN', er.ein], ['RT ACCOUNT', R.account || '(add in settings)']], [['QUARTER', `Q${R.q} ${R.year}`], ['TAX RATE', R.rate.toFixed(2) + '%'], ['DUE', nice(R.due)]]);
    ps.pdfTable(doc, st, lineCols, [
        ['1', 'Covered employees, pay period including the 12th: ' + QM[R.q].map((m, i) => `${MONTH(m)} ${R.counts[i]}`).join(', '), ''],
        ['2', 'Gross wages paid this quarter', amt(R.l2)],
        ['3', 'Excess wages paid this quarter (over $7,000 per employee per year)', amt(R.l3)],
        ['4', 'Taxable wages paid this quarter', amt(R.l4)],
        ['5', `Tax due (line 4 x ${R.rate.toFixed(2)}%)`, amt(R.l5)]
    ], null, { fontSize: 9 });
    ps.pdfTable(doc, st, [{ t: '10. SSN', w: .2 }, { t: '11. Employee name', w: .4 }, { t: '12a. Gross wages', w: .2, r: 1 }, { t: '12b. Taxable wages', w: .2, r: 1 }],
        R.employees.map(e => [window.W2 ? window.W2.fullSsn(e.ssn) || 'MISSING' : e.ssn, e.name, amt(e.gross), amt(e.taxable)]), ['13. Totals', '', amt(R.l2), amt(R.l4)], { fontSize: 9 });
    ps.pdfFooter(doc, st, ['Prepared with La Casa Payroll. Keep private: contains full SSNs.', 'File every quarter, even when no tax is due.']);
    pdfSteps(doc, `How to file the Florida RT-6 for Q${R.q} ${R.year}`, [
        ['Online (recommended), by ' + nice(R.due), ['Go to floridarevenue.com > Reemployment Tax > File and pay, and log in with your RT account number.', 'Choose Quarterly RT-6 and the quarter.', 'Enter line 1, then each employee\'s gross and taxable wages from this worksheet.', 'Pay by e-check (debit) and save the confirmation.']],
        ['Or on paper', ['Fill in Form RT-6 from this worksheet and sign it.', 'Make the check payable to Florida U.C. Fund and write your RT account number on it.', 'Mail the report and payment coupon to the Florida Department of Revenue address on the form.']]
    ]);
    doc.save(`RT-6-worksheet-${R.year}-Q${R.q}-CONFIDENTIAL.pdf`);
}
async function pdf940(F) {
    const er = employer();
    const { doc, st, ps } = await startPdf(`FORM 940 WORKSHEET · ${F.year}`, `Due ${nice(F.due)}`, 'LINE 12 FUTA TAX', money(F.l12));
    ps.pdfPairs(doc, st, [['EMPLOYER', er.name], ['EIN', er.ein]], [['YEAR', String(F.year)], ['EMPLOYEES', String(F.count)], ['STATE', 'FL']]);
    ps.pdfTable(doc, st, lineCols, [
        ['1a', 'State where you paid state unemployment tax', 'FL'],
        ['2', 'Paid wages in a credit reduction state?', 'No'],
        ['3', 'Total payments to all employees', amt(F.l3)],
        ['4', 'Payments exempt from FUTA tax', amt(F.l4)],
        ['5', 'Total of payments made to each employee in excess of $7,000', amt(F.l5)],
        ['6', 'Subtotal (line 4 + line 5)', amt(F.l6)],
        ['7', 'Total taxable FUTA wages (line 3 - line 6)', amt(F.l7)],
        ['8', 'FUTA tax before adjustments (line 7 x 0.006)', amt(F.l8)],
        ['9-11', 'Adjustments (none: Florida tax paid on time, no credit reduction)', '0.00'],
        ['12', 'Total FUTA tax after adjustments', amt(F.l12)],
        ['13', 'FUTA tax deposited for the year', amt(F.l13)],
        ['14', 'Balance due', amt(F.l14)],
        ['15', 'Overpayment', amt(F.l15)]
    ], null, { fontSize: 9 });
    ps.pdfTable(doc, st, [{ t: F.l12 > 500 ? 'Part 5, line 16 (required)' : 'Part 5, line 16 (not required: line 12 is $500 or less)', w: .7 }, { t: 'Liability', w: .3, r: 1 }],
        F.quarters.map((v, i) => [`16${'abcd'[i]}. Quarter ${i + 1}`, amt(v)]), ['17. Total for the year', amt(F.quarters.reduce((a, b) => a + b, 0))], { fontSize: 9 });
    ps.pdfTable(doc, st, [{ t: 'Employee', w: .4 }, { t: 'Paid', w: .2, r: 1 }, { t: 'Over $7,000', w: .2, r: 1 }, { t: 'FUTA wages', w: .2, r: 1 }],
        F.employees.map(e => [e.name, amt(e.gross), amt(e.excess), amt(e.taxable)]), null, { fontSize: 9 });
    ps.pdfFooter(doc, st, ['Prepared with La Casa Payroll. Have your accountant review before filing.', 'Wages count in the year they were paid.']);
    pdfSteps(doc, `How to file Form 940 for ${F.year}`, [
        ['File by ' + nice(F.due), ['E-file with IRS-approved tax software or an e-file provider, or have your accountant do it.', `Or get Form 940 for ${F.year} from irs.gov/form940, fill it in from this worksheet, sign it, and mail it to the address for Florida in the Instructions for Form 940.`, 'Line 1a: FL. Leave line 2 unchecked. Lines 9-11 blank.']],
        ['Pay', ['If FUTA tax builds up to more than $500, deposit it through EFTPS by the end of the month after that quarter.', 'Otherwise pay the balance with the return, by EFTPS, or with Form 940-V.']]
    ]);
    doc.save(`Form-940-worksheet-${F.year}.pdf`);
}

/* ---------------------------------------------------------------------
   Badge in the menu: how many deadlines need attention
   --------------------------------------------------------------------- */
async function updateBadge(list) {
    const b = $('taxBadge');
    if (!b) return;
    if (!isAdmin() || !db) { b.hidden = true; return; }
    list = list || await deadlines();
    const c = list.filter(d => d.status === 'overdue' || d.status === 'soon').length;
    b.hidden = !c;
    b.textContent = c;
    b.classList.toggle('bad', list.some(d => d.status === 'overdue'));
}

/* ---------------------------------------------------------------------
   Wiring
   --------------------------------------------------------------------- */
function fromHash() {
    const m = (location.hash || '').match(/^#\/?(?:taxes|w2)(?:\/(\w+))?/);
    if (!m) return;
    if (/^#\/?w2/.test(location.hash)) { history.replaceState(null, '', '#/taxes/w2'); window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    setTab(m[1] || tab, true);
}
document.addEventListener('DOMContentLoaded', () => {
    $('taxTabs').addEventListener('click', e => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); });
    window.addEventListener('hashchange', () => setTimeout(fromHash, 0));
    setTimeout(fromHash, 0);
    window.addEventListener('tax-settings-saved', () => renderAll());
    if (S()) S().onChange(() => { ledgerCache = null; renderAll(); updateBadge(); });
    const tryBadge = () => { if (db && typeof currentUser !== 'undefined' && currentUser) updateBadge(); else setTimeout(tryBadge, 800); };
    tryBadge();
    // pay records changed (new entry, cloud update)
    const orig = window.refreshEmployeeDropdowns;
    window.refreshEmployeeDropdowns = function () { const r = orig.apply(this, arguments); ledgerCache = null; try { renderAll(); updateBadge(); } catch (e) { /* ignore */ } return r; };
});

window.Taxes = { semiweeklyDue, deadlines, f941, rt6, f940, ledger, countdown, updateBadge, renderAll, setTab, businessDay, quarterDue, nice };
})();
