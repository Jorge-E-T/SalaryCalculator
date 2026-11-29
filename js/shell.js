/* =====================================================================
   La Casa De Los Trucos - Payroll: APP SHELL
   Pages and menus, the results panel, who is logged in,
   "install on your phone", and offline support. Loaded last.
   ===================================================================== */
(function () {
'use strict';

const PAGES = {
    home: 'Home',
    payroll: 'Payroll',
    stubs: 'Pay stubs',
    employees: 'Employees',
    reports: 'Reports',
    taxes: 'Tax filings',
    settings: 'Settings'
};
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = v => '$' + (Number(v) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* ---------------- pages ---------------- */
function pageFromHash() {
    const p = (location.hash || '').replace(/^#\/?/, '').split('/')[0];
    if (p === 'w2') return 'taxes';
    return PAGES[p] ? p : 'home';
}
function showPage(p) {
    document.querySelectorAll('.page').forEach(s => s.classList.toggle('on', s.dataset.page === p));
    document.querySelectorAll('[data-go]').forEach(a => a.classList.toggle('on', a.dataset.go === p));
    $('topTitle').textContent = PAGES[p];
    document.title = `${PAGES[p]} · La Casa De Los Trucos`;
    document.body.dataset.page = p;
    if (!document.body.classList.contains('compact')) window.scrollTo({ top: 0 });
    if (p === 'stubs' && window.PayStubs) window.PayStubs.refreshPage(true);
    if (p === 'taxes' && window.Taxes) setTimeout(() => window.Taxes.renderAll(), 0);
    if (p === 'home' && window.Home) setTimeout(() => window.Home.render(), 0);
    if (p === 'settings') setTimeout(() => {
        try { window.W2 && window.W2.renderEmployer(); } catch (e) { /* ignore */ }
        if (/^#\/settings\/business/.test(location.hash)) { const c = $('w2EmployerFold'); if (c) { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); c.classList.add('flash'); setTimeout(() => c.classList.remove('flash'), 1600); } }
    }, 60);
    if (p === 'reports' && typeof ytdChart !== 'undefined' && ytdChart) setTimeout(() => ytdChart.resize(), 30);
}
window.addEventListener('hashchange', () => showPage(pageFromHash()));

/* ---------------- results panel ---------------- */
function renderResults(d, saved) {
    const box = $('results');
    if (!box || !d) return;
    const row = (k, v, cls = '') => `<tr class="${cls}"><td>${k}</td><td>${v}</td></tr>`;
    box.innerHTML = `
        <div class="res-head">
            <div><div class="res-name">${h(d.name)}</div><span class="muted">Week of ${h(d.weekStartDate)}</span></div>
            ${saved ? '<span class="chip ok">Saved</span>' : '<span class="chip warn">Not saved</span>'}
        </div>
        <div class="kpis">
            <div class="kpi"><span>Gross</span><b>${fmt(d.grossPay)}</b></div>
            <div class="kpi ded"><span>Deductions</span><b>${fmt(d.totalDeductions)}</b></div>
            <div class="kpi net"><span>Net pay</span><b>${fmt(d.netPay)}</b></div>
        </div>
        <table class="lines">
            ${row('Hours worked', '', 'sep')}
            ${row('Regular hours', (d.isVacationPay ? 0 : (+d.regularHours || 0)).toFixed(2))}
            ${row('Overtime hours', (+d.overtimeHours || 0).toFixed(2))}
            ${row('Vacation hours', (d.isVacationPay ? (+d.regularHours || 0) : 0).toFixed(2))}
            ${row('Earnings', '', 'sep')}
            ${row(d.isVacationPay ? 'Vacation pay' : 'Regular pay', fmt(d.regularPay))}
            ${row('Overtime pay', fmt(d.overtimePay))}
            ${row('Bonus', fmt(d.bonus))}
            ${row('Taxes &amp; deductions', '', 'sep')}
            ${row('Social Security', fmt(d.socialSecurityTax))}
            ${row('Medicare', fmt(d.medicareTax))}
            ${row(`15-T federal tax${d.deductionWasManual ? ' <em>(typed in)</em>' : ''}`, fmt(d.deduction))}
            ${+d.bonusTax ? row('Bonus tax (22%)', fmt(d.bonusTax)) : ''}
        </table>
        <div class="btn-row res-actions">
            <button type="button" class="btn btn-primary" id="resOpenStub"><svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h4"/></svg>View pay stub</button>
        </div>`;
    $('resOpenStub').addEventListener('click', () => window.PayStubs.openStub(d, { unsaved: !saved }));
    if (window.matchMedia('(max-width: 1080px)').matches && !document.body.classList.contains('compact')) {
        setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
}
const origDisplay = window.displayResults;
window.displayResults = function (data, saved = true) {
    const r = origDisplay.apply(this, arguments);
    try { renderResults(data, saved); } catch (e) { console.warn(e); }
    return r;
};

/* ---------------- reports: tidy numbers and theme colors ---------------- */
function splitLines(container) {
    if (!container) return;
    container.querySelectorAll('p').forEach(p => {
        const t = p.textContent;
        const i = t.lastIndexOf(': $');
        if (i > 0 && !p.querySelector('b')) p.innerHTML = `<span>${h(t.slice(0, i))}</span><b>${h(t.slice(i + 2))}</b>`;
    });
}
function wrapAfter(name, after) {
    const orig = window[name];
    if (typeof orig !== 'function') return;
    window[name] = function () { const r = orig.apply(this, arguments); try { after.apply(this, arguments); } catch (e) { console.warn(e); } return r; };
}
wrapAfter('displayAccountingTotals', () => splitLines($('accountingTotals')));
wrapAfter('renderYTDTotals', (totals) => {
    const box = $('ytdTotals');
    if (!box) return;
    const rows = Object.entries(totals || {}).sort((a, b) => a[0].localeCompare(b[0]));
    if (!rows.length) return;
    box.innerHTML = `<div class="table-wrap"><table class="table"><thead><tr><th>Employee</th><th class="num">Gross</th><th class="num">15-T</th><th class="num">Net pay</th></tr></thead><tbody>${
        rows.map(([n, t]) => `<tr><td><b>${h(n)}</b></td><td class="num">${fmt(t.grossPay)}</td><td class="num">${fmt(t.deduction)}</td><td class="num net-cell">${fmt(t.netPay)}</td></tr>`).join('')}</tbody></table></div>`;
});
wrapAfter('renderYTDGraph', () => {
    if (typeof ytdChart === 'undefined' || !ytdChart) return;
    const [net, ded] = ytdChart.data.datasets;
    if (net) { net.backgroundColor = '#2E7A4F'; net.borderRadius = 4; }
    if (ded) { ded.backgroundColor = '#E8892B'; ded.borderRadius = 4; }
    ytdChart.options.plugins.title.font = { family: "'Source Sans 3', system-ui, sans-serif", size: 14, weight: '600' };
    ytdChart.options.plugins.title.color = '#241D25';
    ytdChart.update();
});

/* ---------------- who is logged in ---------------- */
function applyRole() {
    const u = typeof currentUser !== 'undefined' ? currentUser : null;
    ['admin', 'viewer', 'employee'].forEach(r => document.body.classList.toggle('role-' + r, !!(u && u.role === r)));
    document.body.classList.toggle('logged-in', !!u);
    const chip = $('userChip');
    if (u) {
        const label = { admin: 'Admin', viewer: 'Viewer', employee: 'Employee' }[u.role] || u.role;
        chip.textContent = `${u.username} · ${label}`;
        chip.hidden = false;
        $('whoami').textContent = `Logged in as ${u.username}`;
    } else {
        chip.hidden = true;
        $('whoami').textContent = '';
    }
    // Viewers may look at, print and save pay stubs and reports (not email or change anything)
    if (u && u.role === 'viewer') {
        document.querySelectorAll('#page-stubs input, #page-stubs select, #page-stubs button, #payStubModal button, #accountingPdfButton, #page-reports select, #page-reports input')
            .forEach(el => { if (!el.closest('.admin-only')) el.disabled = false; });
    }
    renderInstallCard();
}

/* ---------------- install on a phone / computer ---------------- */
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; renderInstallCard(); });
window.addEventListener('appinstalled', () => { installEvent = null; renderInstallCard(); });
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function renderInstallCard() {
    const card = $('installCard');
    if (!card) return;
    let body;
    if (standalone()) {
        body = '<div class="status-line"><span class="dot ok"></span>Installed. You are using the app.</div>';
    } else if (installEvent) {
        body = `<p class="field-hint">Put La Casa Payroll on your home screen or desktop with its own icon. It opens full screen, like any other app.</p>
            <button type="button" class="btn btn-primary" id="installBtn">Install the app</button>`;
    } else if (isIOS()) {
        body = `<p class="field-hint">On iPhone or iPad (Safari):</p>
            <ol class="steps"><li>Tap the <b>Share</b> button (square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>`;
    } else {
        body = `<p class="field-hint">On Android (Chrome): menu <b>⋮</b> → <b>Add to Home screen</b> → <b>Install</b>.<br>On a computer (Chrome or Edge): the install icon at the right end of the address bar, or menu → <b>Cast, save and share</b> → <b>Install page as app</b>.</p>`;
    }
    card.innerHTML = `<h3>📱 App on your phone</h3>${body}`;
    const b = $('installBtn');
    if (b) b.addEventListener('click', async () => {
        installEvent.prompt();
        try { await installEvent.userChoice; } catch (e) { /* ignore */ }
        installEvent = null;
        renderInstallCard();
    });
}

/* ---------------- offline support ---------------- */
function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) return;
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline support not available:', e));
}

/* ---------------- start ---------------- */
document.addEventListener('DOMContentLoaded', () => {
    showPage(pageFromHash());
    if (typeof window.initializeRoleBasedUI === 'function') {
        const orig = window.initializeRoleBasedUI;
        window.initializeRoleBasedUI = function () { const r = orig.apply(this, arguments); try { applyRole(); } catch (e) { /* ignore */ } return r; };
    }
    applyRole();
    renderInstallCard();
    registerServiceWorker();
    // the old hint text is no longer needed in the 15-T label
    const ded = $('deduction');
    if (ded) ded.addEventListener('focus', () => { if (!ded.value) ded.placeholder = 'Automatic'; });
});
})();
