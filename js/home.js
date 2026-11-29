/* =====================================================================
   La Casa De Los Trucos - Payroll: HOME DASHBOARD
   ---------------------------------------------------------------------
   Greeting (with the season/holiday), this month and this year at a
   glance, upcoming tax deadlines with countdowns, payroll by month,
   vacation balances and recent activity.
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const money = v => '$' + r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money0 = v => '$' + Math.round(n(v)).toLocaleString('en-US');
const hrs = v => r2(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function addDays(s, k) { const d = day(s); d.setDate(d.getDate() + k); return ymd(d); }
const nice = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const role = () => (typeof currentUser !== 'undefined' && currentUser ? currentUser.role : null);
const ICON = {
    cost: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/></svg>',
    net: '<svg viewBox="0 0 24 24"><path d="M5 12l4 4L19 6"/></svg>',
    year: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    tax: '<svg viewBox="0 0 24 24"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/></svg>'
};

function ago(iso) {
    const t = new Date(iso).getTime();
    if (!t) return '';
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    const d = Math.round(s / 86400);
    if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
    return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ---------------------------------------------------------------------
   Hero
   --------------------------------------------------------------------- */
function renderHero() {
    const box = $('homeHero');
    if (!box) return;
    const now = new Date();
    const hr = now.getHours();
    const hello = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const who = typeof currentUser !== 'undefined' && currentUser ? (currentUser.username === 'admin' ? '' : String(currentUser.username).split(' ')[0]) : '';
    const today = ymd(now);
    let next = today; while (day(next).getDay() !== 1 || next === today) next = addDays(next, 1);
    const F = window.Festive ? window.Festive.current() : null;
    const hol = F && F.holiday;
    const holLine = hol ? (hol.days === 0 ? `Today is ${hol.name}!` : hol.days > 0 ? `${hol.name} is in ${hol.days} day${hol.days === 1 ? '' : 's'}` : `${hol.name} was ${-hol.days} day${hol.days === -1 ? '' : 's'} ago`) : '';
    box.innerHTML = `
        <div class="hero-text">
            <p class="hero-date">${h(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</p>
            <h2 class="hero-title">${h(hello)}${who ? ', ' + h(who) : ''}</h2>
            ${hol ? `<p class="hero-holiday"><span class="hero-emoji" aria-hidden="true">${hol.emoji}</span> <b>${h(hol.greeting)}</b> <span class="muted">${h(holLine)}</span></p>` : ''}
            <p class="muted">Next payday: <b>${h(day(next).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))}</b>${F ? ` · ${h(F.seasonName)}` : ''}</p>
            <div class="hero-actions">
                <a class="btn btn-primary" href="#/payroll"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>New payroll entry</a>
                <a class="btn" href="#/stubs"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5"/></svg>Pay stubs</a>
                <button type="button" class="btn btn-ghost" id="heroSearch"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>Search</button>
            </div>
        </div>
        <div class="hero-art"><picture><source srcset="icons/logo-mark.png" media="(prefers-reduced-motion: reduce)"><img src="icons/logo-stub.gif" alt=""></picture></div>`;
    const sb = $('heroSearch'); if (sb) sb.onclick = () => window.AppSearch && window.AppSearch.open();
    window.dispatchEvent(new Event('home-hero-drawn'));
}

/* ---------------------------------------------------------------------
   Body
   --------------------------------------------------------------------- */
let rendering = false, again = false;
async function render() {
    const page = $('page-home');
    if (!page || !page.classList.contains('on') || typeof db === 'undefined' || !db) return;
    if (rendering) { again = true; return; }
    rendering = true;
    try { await draw(); } catch (e) { console.error('Home', e); } finally { rendering = false; if (again) { again = false; render(); } }
}

async function draw() {
    renderHero();
    const body = $('homeBody');
    if (role() !== 'admin') {
        body.innerHTML = `<div class="card"><p class="muted">Use the menu to see your pay stubs.</p></div>`;
        return;
    }
    const recs = (await getAllFromStore('employees')).filter(r => r && r.name && r.weekStartDate);
    const pay = r => addDays(r.weekStartDate, 7);
    const today = ymd(new Date());
    const ym = today.slice(0, 7), y = today.slice(0, 4);
    const lastYm = (() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return ymd(d).slice(0, 7); })();
    const tot = list => list.reduce((t, r) => {
        const g = n(r.grossPay), ss = n(r.socialSecurityTax), med = n(r.medicareTax), fed = n(r.deduction) + n(r.bonusTax);
        t.gross += g; t.net += n(r.netPay); t.er += r2(g * 0.062) + r2(g * 0.0145); t.withheld += ss + med + fed; t.days.add(pay(r)); return t;
    }, { gross: 0, net: 0, er: 0, withheld: 0, days: new Set() });
    const paidIn = pre => recs.filter(r => pay(r).startsWith(pre) && pay(r) <= today);
    const M = tot(paidIn(ym)), LM = tot(paidIn(lastYm)), Y = tot(paidIn(y));
    const delta = (a, b) => {
        if (!b) return '';
        const p = Math.round((a - b) / b * 100);
        return `<small class="delta ${p > 0 ? 'up' : p < 0 ? 'down' : ''}">${p > 0 ? '▲' : p < 0 ? '▼' : '='} ${Math.abs(p)}% vs last month</small>`;
    };
    const monthName = new Date().toLocaleDateString('en-US', { month: 'long' });

    // deadlines
    const dls = window.Taxes ? await window.Taxes.deadlines() : [];
    const open = dls.filter(d => !d.done && d.days <= 120).slice(0, 6);
    const dlItem = d => `<li class="dl ${d.status}">
        <div class="dl-date"><b>${h(day(d.due).toLocaleDateString('en-US', { month: 'short' }))}</b><span>${day(d.due).getDate()}</span></div>
        <div class="dl-main"><b>${h(d.title)}</b><span class="muted">${h(d.what)}</span>${d.amount != null ? `<span class="dl-amt">${money(d.amount)}</span>` : ''}</div>
        <div class="dl-side">${window.Taxes.countdown(d)}</div></li>`;

    // months chart (last 12 months by pay date)
    const months = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(ymd(d).slice(0, 7)); }
    const mt = months.map(m => ({ m, ...tot(paidIn(m)) }));

    // vacation
    const vac = window.Vacation && window.Vacation.policy().mode !== 'off' ? await window.Vacation.balances(new Date().getFullYear()) : [];

    // activity
    const act = [];
    recs.forEach(r => {
        if (r.savedAt) act.push({ t: r.savedAt, icon: 'pay', text: `Pay entry saved · <b>${h(r.name)}</b> · week of ${h(nice(r.weekStartDate))}`, rec: r });
        if (r.stubEmailedAt) act.push({ t: r.stubEmailedAt, icon: 'mail', text: `Pay stub emailed · <b>${h(r.name)}</b> · week of ${h(nice(r.weekStartDate))}`, rec: r });
    });
    getEmployees().forEach(e => {
        Object.entries(e.w2Sent || {}).forEach(([yr, t]) => act.push({ t, icon: 'mail', text: `W-2 ${h(yr)} emailed · <b>${h(e.name)}</b>` }));
        if (e.w2Consent && e.w2Consent.recorded) act.push({ t: e.w2Consent.recorded, icon: 'ok', text: `Agreed to W-2 by email · <b>${h(e.name)}</b>` });
    });
    const filed = window.Shared ? window.Shared.get('filed', {}) : {};
    Object.entries(filed).forEach(([id, f]) => { const d = dls.find(x => x.id === id); if (f && f.at) act.push({ t: f.at, icon: 'ok', text: `Marked done · <b>${h(d ? d.title : id)}</b>${d ? ' · ' + h(d.what) : ''}` }); });
    act.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    const actIcon = { pay: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>', mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>', ok: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg>' };

    body.innerHTML = `
        <div class="home-kpis">
            <div class="hk"><span class="hk-ic">${ICON.cost}</span><div><span>Payroll cost · ${h(monthName)}</span><b>${money0(M.gross + M.er)}</b>${delta(M.gross + M.er, LM.gross + LM.er)}<small>gross pay + employer taxes · ${M.days.size} payday${M.days.size === 1 ? '' : 's'}</small></div></div>
            <div class="hk"><span class="hk-ic net">${ICON.net}</span><div><span>Net paid · ${h(monthName)}</span><b>${money0(M.net)}</b>${delta(M.net, LM.net)}<small>take-home pay to employees</small></div></div>
            <div class="hk"><span class="hk-ic">${ICON.year}</span><div><span>Gross pay · ${h(y)}</span><b>${money0(Y.gross)}</b><small>${Y.days.size} paydays so far</small></div></div>
            <div class="hk"><span class="hk-ic tax">${ICON.tax}</span><div><span>Payroll taxes · ${h(y)}</span><b>${money0(Y.withheld + Y.er)}</b><small>withheld ${money0(Y.withheld)} + employer ${money0(Y.er)}</small></div></div>
        </div>
        <div class="home-grid">
            <div class="stack">
                <div class="card">
                    <div class="card-head"><h3>Upcoming deadlines</h3><a class="btn btn-sm" href="#/taxes/calendar">Tax calendar</a></div>
                    ${open.length ? `<ul class="dl-list compact">${open.map(dlItem).join('')}</ul>` : '<p class="muted">Nothing due in the next few months. 🎉</p>'}
                </div>
                <div class="card">
                    <div class="card-head"><h3>Gross pay by month</h3><span class="field-hint">last 12 months, by payday</span></div>
                    ${chart(mt)}
                </div>
            </div>
            <div class="stack">
                ${vac.length ? `<div class="card">
                    <div class="card-head"><h3>Vacation · ${new Date().getFullYear()}</h3><a class="btn btn-sm" href="#/settings">Policy</a></div>
                    <div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th class="num">Available</th><th class="num">Used</th><th class="num">Remaining</th></tr></thead><tbody>
                    ${vac.map(v => `<tr class="clickable" data-emp="${h(v.name)}"><td><b>${h(v.name)}</b><div class="mini-bar"><i style="width:${v.available > 0 ? Math.min(100, Math.round(v.used / v.available * 100)) : 0}%"></i></div></td><td class="num">${hrs(v.available)} h</td><td class="num">${hrs(v.used)} h</td><td class="num ${v.remaining < 0 ? 'neg' : ''}"><b>${hrs(v.remaining)} h</b></td></tr>`).join('')}
                    </tbody></table></div></div>` : ''}
                <div class="card">
                    <div class="card-head"><h3>Recent activity</h3></div>
                    ${act.length ? `<ul class="activity">${act.slice(0, 8).map(a => `<li><span class="act-ic ${a.icon}">${actIcon[a.icon]}</span><span class="act-text">${a.text}</span><span class="act-time">${h(ago(a.t))}</span></li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}
                </div>
            </div>
        </div>`;
    body.querySelectorAll('tr[data-emp]').forEach(tr => tr.addEventListener('click', () => {
        location.hash = '#/employees';
        setTimeout(() => { const s = $('employeeSelector'); if (s) { s.value = tr.dataset.emp; s.dispatchEvent(new Event('change')); } }, 60);
    }));
}

function chart(mt) {
    const W = 640, H = 230, padL = 52, padR = 10, padT = 14, padB = 28;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const max = Math.max(1, ...mt.map(x => x.gross));
    const stepRaw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(stepRaw))), step = Math.ceil(stepRaw / mag) * mag;
    const top = step * 4;
    const yOf = v => padT + plotH - v / top * plotH;
    const slot = plotW / mt.length, bw = Math.min(26, slot * 0.56);
    let grid = '';
    for (let i = 0; i <= 4; i++) {
        const v = step * i, yy = yOf(v);
        grid += `<line class="grid ${i ? '' : 'base'}" x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}"/><text class="ax" x="${padL - 8}" y="${yy + 4}" text-anchor="end">${v >= 1000 ? '$' + Math.round(v / 1000) + 'k' : '$' + v}</text>`;
    }
    const cols = mt.map((x, i) => {
        const bx = padL + slot * i + (slot - bw) / 2;
        const hh = x.gross / top * plotH, yt = yOf(x.gross), r = Math.min(4, bw / 2, hh);
        const d = day(x.m + '-01');
        const tip = [d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), `Gross pay: ${money(x.gross)}`, `Net pay: ${money(x.net)}`, `Employer taxes: ${money(x.er)}`, `${x.days.size} payday${x.days.size === 1 ? '' : 's'}`].join('\n');
        const bar = x.gross > 0 ? `<path class="bar" d="M${bx},${yOf(0)} V${yt + r} Q${bx},${yt} ${bx + r},${yt} H${bx + bw - r} Q${bx + bw},${yt} ${bx + bw},${yt + r} V${yOf(0)} Z"/>` : '';
        return `<g class="col" data-tip="${h(tip)}"><rect class="hit" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${plotH}"/>${bar}<text class="ax" x="${bx + bw / 2}" y="${H - 9}" text-anchor="middle">${h(d.toLocaleDateString('en-US', { month: 'short' }))}</text></g>`;
    }).join('');
    return `<div class="chart-scroll"><svg class="month-chart home-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gross pay by month for the last 12 months">${grid}${cols}</svg></div>`;
}

/* tooltips for the chart */
function wireTips() {
    const tipEl = document.createElement('div');
    tipEl.className = 'viz-tip';
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    const show = (el, x, y) => {
        tipEl.innerHTML = el.getAttribute('data-tip').split('\n').map((l, i) => i ? `<div>${h(l)}</div>` : `<b>${h(l)}</b>`).join('');
        tipEl.hidden = false;
        const r = tipEl.getBoundingClientRect();
        tipEl.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 14)) + 'px';
        tipEl.style.top = Math.min(window.innerHeight - r.height - 8, Math.max(8, y + 14)) + 'px';
    };
    const root = $('homeBody');
    root.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tipEl.hidden = true; });
    root.addEventListener('mouseleave', () => { tipEl.hidden = true; });
    root.addEventListener('click', e => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); });
    document.addEventListener('scroll', () => { tipEl.hidden = true; }, true);
}

document.addEventListener('DOMContentLoaded', () => {
    wireTips();
    const orig = window.refreshEmployeeDropdowns;
    window.refreshEmployeeDropdowns = function () { const r = orig.apply(this, arguments); setTimeout(render, 50); return r; };
    if (window.Shared) window.Shared.onChange(() => render());
    window.addEventListener('tax-deadlines-changed', render);
    const tryFirst = () => { if (typeof db !== 'undefined' && db && typeof currentUser !== 'undefined' && currentUser) render(); else setTimeout(tryFirst, 400); };
    tryFirst();
    setInterval(() => { if (document.visibilityState === 'visible') renderHero(); }, 10 * 60 * 1000);
});

window.Home = { render, renderHero };
})();
