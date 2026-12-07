/* =====================================================================
   La Casa De Los Trucos - Payroll: REPORTS
   - Accounting totals: clear table on screen + PDF in the pay stub style
   - Pay breakdown (replaces the old bar chart):
       headline numbers · where the gross pay goes · by employee ·
       earnings by month (regular / overtime / bonus) · full detail table
   Loaded after script.js and paystubs.js.
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const fmt = v => '$' + n(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt0 = v => '$' + Math.round(n(v)).toLocaleString('en-US');
const compact = v => { const a = Math.abs(n(v)); return a >= 1e6 ? '$' + (n(v) / 1e6).toFixed(1) + 'M' : a >= 1e4 ? '$' + Math.round(n(v) / 1e3) + 'K' : a >= 1e3 ? '$' + (n(v) / 1e3).toFixed(1) + 'K' : fmt0(v); };
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 0;
const hrs = v => n(v).toLocaleString('en-US', { maximumFractionDigits: 1 });
const hrs2 = v => n(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
const nice = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const say = (msg, type = 'info') => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));

const FIELDS = ['regularHours', 'overtimeHours', 'regularPay', 'overtimePay', 'bonus', 'grossPay',
    'socialSecurityTax', 'medicareTax', 'deduction', 'bonusTax', 'totalDeductions', 'netPay'];

// where the gross pay goes (fixed order, validated colors)
const PARTS = [
    { key: 'netPay', label: 'Net pay', cls: 'c-net' },
    { key: 'socialSecurityTax', label: 'Social Security', cls: 'c-ss' },
    { key: 'medicareTax', label: 'Medicare', cls: 'c-med' },
    { key: 'deduction', label: 'Federal tax (15-T)', cls: 'c-fed' },
    { key: 'bonusTax', label: 'Bonus tax', cls: 'c-btax' }
];
const EARN = [
    { key: 'regP', label: 'Regular', cls: 'c-reg' },
    { key: 'vacP', label: 'Vacation', cls: 'c-vac' },
    { key: 'otP', label: 'Overtime', cls: 'c-ot' },
    { key: 'bonus', label: 'Bonus', cls: 'c-bonus' }
];
const HOURS = [
    { key: 'regH', label: 'Regular', cls: 'c-reg' },
    { key: 'otH', label: 'Overtime', cls: 'c-ot' },
    { key: 'vacH', label: 'Vacation', cls: 'c-vac' }
];
// regular / overtime / vacation split (same rule as the pay stubs)
function parts(r) {
    if (window.PayStubs && window.PayStubs.parts) return window.PayStubs.parts(r);
    const vac = !!r.isVacationPay, rh = n(r.regularHours), rp = n(r.regularPay);
    return { regH: vac ? 0 : rh, vacH: vac ? rh : 0, otH: n(r.overtimeHours), regP: vac ? 0 : rp, vacP: vac ? rp : 0, otP: n(r.overtimePay), bonus: n(r.bonus) };
}
const PART_KEYS = ['regH', 'vacH', 'otH', 'regP', 'vacP', 'otP'];

/* ---------------------------------------------------------------------
   Accounting totals: same numbers as before, plus hours, overtime,
   vacation, bonus and bonus tax (weeks crossing the dates count in part)
   --------------------------------------------------------------------- */
const ACCT_KEYS = ['grossPay', 'socialSecurityTax', 'medicareTax', 'deductions', 'netPay', 'totalDeductions', 'bonusTax', 'regH', 'otH', 'vacH', 'regP', 'otP', 'vacP', 'bonus'];
function computeTotalsFull(entries, startDate, endDate) {
    const t = { workedDuringRange: false };
    ACCT_KEYS.forEach(k => { t[k] = 0; });
    entries.forEach(entry => {
        if (!(entry.deduction >= 0)) return;
        const ws = new Date(entry.weekStartDate);
        const we = new Date(ws); we.setDate(we.getDate() + 6);
        const os = new Date(Math.max(startDate, ws)), oe = new Date(Math.min(endDate, we));
        const ratio = ((oe - os) / 86400000 + 1) / 7;
        if (ratio <= 0) return;
        t.workedDuringRange = true;
        const p = parts(entry);
        t.grossPay += n(entry.grossPay) * ratio;
        t.socialSecurityTax += n(entry.socialSecurityTax) * ratio;
        t.medicareTax += n(entry.medicareTax) * ratio;
        t.deductions += n(entry.deduction) * ratio;
        t.netPay += n(entry.netPay) * ratio;
        t.totalDeductions += n(entry.totalDeductions) * ratio;
        t.bonusTax += n(entry.bonusTax) * ratio;
        ['regH', 'otH', 'vacH', 'regP', 'otP', 'vacP', 'bonus'].forEach(k => { t[k] += p[k] * ratio; });
    });
    return t;
}
window.getAccountingResults = async function (selectedEmployee, startDate, endDate) {
    const records = await getAllFromStore('employees');
    const names = selectedEmployee === 'all'
        ? [...new Set([...getEmployees().map(e => e.name), ...records.map(r => r.name)])].filter(Boolean).sort((a, b) => a.localeCompare(b))
        : [selectedEmployee];
    const employeeTotals = names.map(name => ({ name, ...computeTotalsFull(records.filter(r => r.name === name), startDate, endDate) })).filter(t => t.workedDuringRange);
    const combinedTotals = employeeTotals.reduce((acc, t) => { ACCT_KEYS.forEach(k => { acc[k] += t[k] || 0; }); return acc; }, Object.fromEntries(ACCT_KEYS.map(k => [k, 0])));
    return { employeeTotals, combinedTotals };
};

/* ---------------------------------------------------------------------
   Accounting totals: table on screen
   --------------------------------------------------------------------- */
const payrollTax = t => (typeof calculateEmployerPayrollTax === 'function'
    ? calculateEmployerPayrollTax(t.socialSecurityTax || 0, t.medicareTax || 0, t.deductions || 0)
    : (n(t.socialSecurityTax) + n(t.medicareTax)) * 2 + n(t.deductions));

window.displayAccountingTotals = function (employeeTotals, combinedTotals, label) {
    const from = $('startDate').value, to = $('endDate').value;
    const name = t => {
        const emp = typeof findEmployee === 'function' ? findEmployee(t.name) : null;
        return `<b>${h(t.name)}</b>${emp && typeof isActive === 'function' && !isActive(emp) ? ' <span class="inactive-badge">Inactive</span>' : ''}`;
    };
    const many = employeeTotals.length > 1;
    const hoursRow = (nm, t, cls = '') => `<tr class="${cls}"><td>${nm}</td><td class="num">${hrs2(t.regH)}</td><td class="num">${hrs2(t.otH)}</td><td class="num">${hrs2(t.vacH)}</td><td class="num">${hrs2(t.regH + t.otH + t.vacH)}</td><td class="num">${fmt(t.regP)}</td><td class="num">${fmt(t.otP)}</td><td class="num">${fmt(t.vacP)}</td><td class="num">${fmt(t.bonus)}</td><td class="num"><b>${fmt(t.grossPay)}</b></td></tr>`;
    const taxRow = (nm, t, cls = '') => `<tr class="${cls}"><td>${nm}</td><td class="num">${fmt(t.socialSecurityTax)}</td><td class="num">${fmt(t.medicareTax)}</td><td class="num">${fmt(t.deductions)}</td><td class="num">${fmt(t.bonusTax)}</td><td class="num">${fmt(t.totalDeductions)}</td><td class="num net-cell">${fmt(t.netPay)}</td><td class="num"><b>${fmt(payrollTax(t))}</b></td></tr>`;
    const empty = cols => `<tr><td colspan="${cols}" class="empty">Nobody was paid in this period.</td></tr>`;
    $('accountingTotals').innerHTML = `
        <div class="acct-head"><h4>${h(label)}</h4><span class="muted">${h(nice(from))} – ${h(nice(to))}</span></div>
        <h5 class="acct-sub">Hours &amp; earnings</h5>
        <div class="table-wrap"><table class="table acct-table">
            <thead><tr><th>Employee</th><th class="num">Reg. hrs</th><th class="num">OT hrs</th><th class="num">Vac. hrs</th><th class="num">Total hrs</th><th class="num">Regular pay</th><th class="num">Overtime pay</th><th class="num">Vacation pay</th><th class="num">Bonus</th><th class="num">Gross</th></tr></thead>
            <tbody>${employeeTotals.map(t => hoursRow(name(t), t)).join('') || empty(10)}${many ? hoursRow('<b>Total</b>', combinedTotals, 'total-row') : ''}</tbody>
        </table></div>
        <h5 class="acct-sub">Taxes &amp; net pay</h5>
        <div class="table-wrap"><table class="table acct-table">
            <thead><tr><th>Employee</th><th class="num">Social Sec.</th><th class="num">Medicare</th><th class="num">15-T</th><th class="num">Bonus tax</th><th class="num">Total ded.</th><th class="num">Net pay</th><th class="num">Payroll tax</th></tr></thead>
            <tbody>${employeeTotals.map(t => taxRow(name(t), t)).join('') || empty(8)}${many ? taxRow('<b>Total</b>', combinedTotals, 'total-row') : ''}</tbody>
        </table></div>
        <p class="field-hint">Payroll tax = Social Security and Medicare (employee + employer shares) + 15-T federal tax withheld. Weeks that cross the start or end date are counted in part.</p>`;
};

/* ---------------------------------------------------------------------
   Accounting totals: PDF
   --------------------------------------------------------------------- */
async function accountingPdf() {
    const sel = typeof readAccountingSelection === 'function' ? readAccountingSelection() : null;
    if (!sel) return;
    const P = window.PayStubs;
    if (!P || !window.jspdf) return say('The PDF tool did not load. Reload the page and try again.', 'error');
    try {
        const { employeeTotals, combinedTotals } = await getAccountingResults(sel.selectedEmployee, sel.startDate, sel.endDate);
        if (!employeeTotals.length) return say('Nobody was paid in the selected period.', 'error');
        const label = sel.selectedEmployee === 'all' ? 'All employees' : sel.selectedEmployee;
        const totals = sel.selectedEmployee === 'all' ? combinedTotals : employeeTotals[0];
        const tax = payrollTax(totals);
        const logo = await P.logoDataUrl();
        const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
        doc.setProperties({ title: `Accounting totals - ${label} - ${sel.startRaw} to ${sel.endRaw}`, author: 'La Casa De Los Trucos' });
        const st = { y: P.pdfHeader(doc, logo, 'ACCOUNTING TOTALS', 'Totales contables', 'PAYROLL TAX', fmt(tax)) };
        P.pdfPairs(doc, st,
            [['EMPLOYEES', label], ['PERIOD', `${nice(sel.startRaw)} - ${nice(sel.endRaw)}`]],
            [['PEOPLE PAID', String(employeeTotals.length)], ['PREPARED', nice(ymd(new Date()))]]);
        P.pdfBoxes(doc, st, [['HOURS', hrs2(totals.regH + totals.otH + totals.vacH)], ['OVERTIME', `${hrs2(totals.otH)} h`], ['BONUS', fmt(totals.bonus)], ['GROSS PAY', fmt(totals.grossPay)]]);
        P.pdfBoxes(doc, st, [['DEDUCTIONS', fmt(totals.totalDeductions)], ['NET PAY', fmt(totals.netPay), true], ['PAYROLL TAX', fmt(tax)]]);
        const cont = () => { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(36, 29, 37); doc.text(`Accounting totals - ${label} (continued)`, 42, 50); return 64; };
        const many = employeeTotals.length > 1;
        P.pdfTable(doc, st,
            [{ t: 'Hours & earnings', w: .19 }, { t: 'Reg. hrs', w: .085, r: 1 }, { t: 'OT hrs', w: .075, r: 1 }, { t: 'Vac. hrs', w: .08, r: 1 }, { t: 'Regular', w: .115, r: 1 }, { t: 'Overtime', w: .11, r: 1 }, { t: 'Vacation', w: .1, r: 1 }, { t: 'Bonus', w: .1, r: 1 }, { t: 'Gross', w: .145, r: 1 }],
            employeeTotals.map(t => [t.name, hrs2(t.regH), hrs2(t.otH), hrs2(t.vacH), fmt(t.regP), fmt(t.otP), fmt(t.vacP), fmt(t.bonus), fmt(t.grossPay)]),
            many ? ['Total', hrs2(combinedTotals.regH), hrs2(combinedTotals.otH), hrs2(combinedTotals.vacH), fmt(combinedTotals.regP), fmt(combinedTotals.otP), fmt(combinedTotals.vacP), fmt(combinedTotals.bonus), fmt(combinedTotals.grossPay)] : null,
            { onNewPage: cont, fontSize: 8.5 });
        P.pdfTable(doc, st,
            [{ t: 'Taxes & net pay', w: .19 }, { t: 'Soc. Sec.', w: .11, r: 1 }, { t: 'Medicare', w: .1, r: 1 }, { t: '15-T', w: .1, r: 1 }, { t: 'Bonus tax', w: .1, r: 1 }, { t: 'Total ded.', w: .12, r: 1 }, { t: 'Net pay', w: .14, r: 1 }, { t: 'Payroll tax', w: .14, r: 1 }],
            employeeTotals.map(t => [t.name, fmt(t.socialSecurityTax), fmt(t.medicareTax), fmt(t.deductions), fmt(t.bonusTax), fmt(t.totalDeductions), fmt(t.netPay), fmt(payrollTax(t))]),
            many ? ['Total', fmt(combinedTotals.socialSecurityTax), fmt(combinedTotals.medicareTax), fmt(combinedTotals.deductions), fmt(combinedTotals.bonusTax), fmt(combinedTotals.totalDeductions), fmt(combinedTotals.netPay), fmt(tax)] : null,
            { onNewPage: cont, fontSize: 8.5 });
        P.pdfTable(doc, st, [{ t: 'Payroll tax detail', w: .7 }, { t: 'Amount', w: .3, r: 1 }], [
            ['Social Security withheld from employees (6.2%)', fmt(totals.socialSecurityTax)],
            ['Social Security, employer share (6.2%)', fmt(totals.socialSecurityTax)],
            ['Medicare withheld from employees (1.45%)', fmt(totals.medicareTax)],
            ['Medicare, employer share (1.45%)', fmt(totals.medicareTax)],
            ['Federal income tax withheld (15-T)', fmt(totals.deductions)]
        ], ['Total payroll tax', fmt(tax)], { onNewPage: cont });
        P.pdfFooter(doc, st, ['Weeks that cross the start or end date are counted in part.', 'Prepared with La Casa Payroll.']);
        P.pageNumbers(doc, 1, `Accounting totals - ${label}`);
        doc.save(`Accounting-Totals-${String(label).replace(/[^\w-]+/g, '-')}-${sel.startRaw}-to-${sel.endRaw}.pdf`);
    } catch (e) {
        console.error(e);
        say('Could not make the PDF: ' + (e.message || e), 'error');
    }
}

/* ---------------------------------------------------------------------
   Pay breakdown
   --------------------------------------------------------------------- */
function sumInto(t, r) { FIELDS.forEach(f => { t[f] = (t[f] || 0) + n(r[f]); }); const p = parts(r); PART_KEYS.forEach(k => { t[k] = (t[k] || 0) + p[k]; }); t.weeks = (t.weeks || 0) + 1; return t; }

window.calculateYTDTotals = async function (nameFilter = null) {
    const box = $('ytdTotals');
    if (!nameFilter) { box.innerHTML = ''; return; }
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'employee' && nameFilter !== currentUser.username) return;
    const from = $('ytdStartDate').value, to = $('ytdEndDate').value;
    let data = (await getAllFromStore('employees')).filter(r => r && r.name && r.weekStartDate);
    if (nameFilter !== 'all') data = data.filter(r => r.name === nameFilter);
    if (from) data = data.filter(r => r.weekStartDate >= from);
    if (to) data = data.filter(r => r.weekStartDate <= to);
    if (!data.length) { box.innerHTML = '<p class="empty-note">No pay saved for this selection.</p>'; return; }

    const T = {}, byEmp = new Map(), byMonth = new Map();
    data.forEach(r => {
        sumInto(T, r);
        if (!byEmp.has(r.name)) byEmp.set(r.name, {});
        sumInto(byEmp.get(r.name), r);
        const m = r.weekStartDate.slice(0, 7);
        if (!byMonth.has(m)) byMonth.set(m, {});
        sumInto(byMonth.get(m), r);
    });
    const emps = [...byEmp.entries()].sort((a, b) => b[1].grossPay - a[1].grossPay);
    const months = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const span = `${nice(data.map(r => r.weekStartDate).sort()[0])} – ${nice(data.map(r => r.weekStartDate).sort().pop())}`;

    box.innerHTML = `
        <p class="field-hint bd-span">${data.length} pay week${data.length === 1 ? '' : 's'} · ${h(span)}${nameFilter === 'all' ? ` · ${emps.length} employee${emps.length === 1 ? '' : 's'}` : ''}</p>
        ${kpis(T)}
        <section class="bd-sec"><h4>Hours worked</h4>${hoursBar(T)}</section>
        <section class="bd-sec"><h4>Where the gross pay goes</h4>${splitBar(T)}</section>
        ${emps.length > 1 ? `<section class="bd-sec"><h4>By employee</h4>${empBars(emps)}</section>` : ''}
        ${months.length > 1 ? `<section class="bd-sec"><h4>Earnings by month</h4>${monthChart(months)}</section>` : ''}
        <section class="bd-sec"><h4>Details</h4>${detailTable(emps, T)}</section>`;
    box.style.opacity = 1;
};
window.renderYTDGraph = () => {};
window.clearYTD = () => { $('ytdTotals').innerHTML = ''; };

function kpis(T) {
    const ot = n(T.otP);
    return `<div class="bd-kpis five">
        <div class="bd-kpi"><span>Gross pay</span><b>${fmt(T.grossPay)}</b><small>${hrs(T.regH + T.otH + T.vacH)} hours</small></div>
        <div class="bd-kpi net"><span>Net pay</span><b>${fmt(T.netPay)}</b><small>${pct(T.netPay, T.grossPay)}% of gross</small></div>
        <div class="bd-kpi"><span>Taxes &amp; deductions</span><b>${fmt(T.totalDeductions)}</b><small>${pct(T.totalDeductions, T.grossPay)}% of gross</small></div>
        <div class="bd-kpi"><span>Overtime</span><b>${fmt(ot)}</b><small>${hrs(T.otH)} hours · ${pct(ot, T.grossPay)}% of gross</small></div>
        <div class="bd-kpi"><span>Bonus</span><b>${fmt(T.bonus)}</b><small>${pct(T.bonus, T.grossPay)}% of gross</small></div>
    </div>`;
}

function hoursBar(T) {
    const total = n(T.regH) + n(T.otH) + n(T.vacH);
    const items = HOURS.map(x => ({ ...x, v: n(T[x.key]) }));
    const segs = items.filter(x => x.v > 0).map(x => {
        const share = pct(x.v, total);
        return `<div class="seg-block ${x.cls}" style="flex:${x.v}" data-tip="${tip([`${x.label} hours`, `${hrs2(x.v)} h · ${share}% of all hours`])}">${share >= 7 ? `<span>${share}%</span>` : ''}</div>`;
    }).join('');
    const legend = items.map(x => `<li><i class="sw ${x.cls}"></i><span>${x.label}</span><b>${hrs2(x.v)} h</b><em>${pct(x.v, total)}%</em></li>`).join('');
    return `<div class="segbar" role="img" aria-label="${hrs2(total)} hours: regular, overtime and vacation">${segs}</div><ul class="bd-legend">${legend}<li class="tot"><span>Total</span><b>${hrs2(total)} h</b><em></em></li></ul>`;
}

function tip(lines) { return h(lines.join('\n')); }

function splitBar(T) {
    const parts = PARTS.map(p => ({ ...p, v: n(T[p.key]) })).filter(p => p.v > 0);
    const total = n(T.grossPay) || parts.reduce((a, p) => a + p.v, 0);
    const segs = parts.map(p => {
        const share = pct(p.v, total);
        return `<div class="seg-block ${p.cls}" style="flex:${p.v}" data-tip="${tip([p.label, `${fmt(p.v)} · ${share}% of gross`])}">${share >= 7 ? `<span>${share}%</span>` : ''}</div>`;
    }).join('');
    const legend = parts.map(p => `<li><i class="sw ${p.cls}"></i><span>${p.label}</span><b>${fmt(p.v)}</b><em>${pct(p.v, total)}%</em></li>`).join('');
    return `<div class="segbar" role="img" aria-label="Gross pay ${fmt(total)} split into net pay and deductions">${segs}</div><ul class="bd-legend">${legend}</ul>`;
}

function empBars(emps) {
    const max = Math.max(...emps.map(([, t]) => n(t.grossPay)), 1);
    const rows = emps.map(([name, t]) => {
        const segs = PARTS.map(p => ({ ...p, v: n(t[p.key]) })).filter(p => p.v > 0)
            .map(p => `<div class="${p.cls}" style="width:${p.v / max * 100}%"></div>`).join('');
        const lines = [name, `Gross ${fmt(t.grossPay)} (${t.weeks} week${t.weeks === 1 ? '' : 's'})`,
            ...PARTS.filter(p => n(t[p.key]) > 0).map(p => `${p.label}: ${fmt(t[p.key])}`),
            `Hours: ${hrs2(t.regH)} regular · ${hrs2(t.otH)} overtime · ${hrs2(t.vacH)} vacation`,
            `Overtime pay: ${fmt(t.otP)}`, `Vacation pay: ${fmt(t.vacP)}`, `Bonus: ${fmt(t.bonus)}`];
        return `<div class="emp-row" data-tip="${tip(lines)}">
            <span class="emp-name">${h(name)}</span>
            <div class="emp-track">${segs}</div>
            <span class="emp-fig"><b>${compact(t.grossPay)}</b><small>${n(t.otH) ? `OT ${hrs(t.otH)} h` : 'no OT'}${n(t.bonus) ? ` · bonus ${compact(t.bonus)}` : ''}</small></span>
        </div>`;
    }).join('');
    const legend = PARTS.map(p => `<li><i class="sw ${p.cls}"></i><span>${p.label}</span></li>`).join('');
    return `<div class="emp-bars">${rows}</div><ul class="bd-legend inline">${legend}</ul><p class="field-hint">Bar length = gross pay, on the same scale for everyone. Point at a bar for the amounts.</p>`;
}

function niceStep(max) {
    const raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    const step = [1, 2, 2.5, 5, 10].map(k => k * p).find(s => s >= raw) || raw;
    return step;
}

function monthChart(months) {
    const W = 760, H = 250, padL = 52, padR = 8, padT = 10, padB = 28;
    const totals = months.map(([, t]) => EARN.reduce((a, e) => a + n(t[e.key]), 0));
    const step = niceStep(Math.max(...totals, 1));
    const top = step * Math.ceil(Math.max(...totals, 1) / step);
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const slot = plotW / months.length;
    const bw = Math.max(6, Math.min(44, slot * 0.62));
    const multiYear = new Set(months.map(([m]) => m.slice(0, 4))).size > 1;
    const yOf = v => padT + plotH - v / top * plotH;
    let grid = '';
    for (let v = 0; v <= top + 1e-6; v += step) {
        grid += `<line x1="${padL}" x2="${W - padR}" y1="${yOf(v)}" y2="${yOf(v)}" class="grid${v === 0 ? ' base' : ''}"/>
                 <text x="${padL - 8}" y="${yOf(v) + 4}" class="ax" text-anchor="end">${compact(v)}</text>`;
    }
    const every = Math.ceil(months.length / 12);
    const cols = months.map(([m, t], i) => {
        const x = padL + slot * i + (slot - bw) / 2;
        let cursor = yOf(0);
        const parts = EARN.map(e => ({ ...e, v: n(t[e.key]) })).filter(e => e.v > 0);
        const rects = parts.map((e, k) => {
            const segH = e.v / top * plotH;
            const yTop = cursor - segH;
            cursor = yTop;
            const hgt = Math.max(0.5, segH - (k ? 2 : 0));          // 2px gap between parts
            if (k === parts.length - 1) {                             // rounded top on the last part
                const r = Math.min(4, bw / 2, hgt);
                return `<path class="${e.cls}" d="M${x},${yTop + hgt} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + bw - r} Q${x + bw},${yTop} ${x + bw},${yTop + r} V${yTop + hgt} Z"/>`;
            }
            return `<rect class="${e.cls}" x="${x}" y="${yTop}" width="${bw}" height="${hgt}"/>`;
        }).join('');
        const d = day(m + '-01');
        const lab = d.toLocaleDateString('en-US', { month: 'short' }) + (multiYear ? ` ’${String(d.getFullYear()).slice(2)}` : '');
        const lines = [d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            ...EARN.map(e => `${e.label}: ${fmt(t[e.key])}`), `Gross: ${fmt(t.grossPay)}`, `Hours: ${hrs(t.regH)} regular · ${hrs(t.otH)} overtime · ${hrs(t.vacH)} vacation`];
        return `<g class="col" data-tip="${tip(lines)}"><rect class="hit" x="${padL + slot * i}" y="${padT}" width="${slot}" height="${plotH}"/>${rects}
            ${i % every === 0 ? `<text x="${x + bw / 2}" y="${H - 8}" class="ax" text-anchor="middle">${lab}</text>` : ''}</g>`;
    }).join('');
    const legend = EARN.map(e => `<li><i class="sw ${e.cls}"></i><span>${e.label}</span></li>`).join('');
    return `<ul class="bd-legend inline">${legend}</ul>
        <div class="chart-scroll"><svg class="month-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Earnings by month, split into regular, overtime and bonus">${grid}${cols}</svg></div>`;
}

function detailTable(emps, T) {
    const row = (name, t, cls = '') => `<tr class="${cls}"><td>${name}</td><td class="num">${t.weeks}</td><td class="num">${hrs2(t.regH)}</td><td class="num">${hrs2(t.otH)}</td><td class="num">${hrs2(t.vacH)}</td>
        <td class="num">${fmt(t.regP)}</td><td class="num">${fmt(t.otP)}</td><td class="num">${fmt(t.vacP)}</td><td class="num">${fmt(t.bonus)}</td><td class="num"><b>${fmt(t.grossPay)}</b></td>
        <td class="num">${fmt(t.socialSecurityTax)}</td><td class="num">${fmt(t.medicareTax)}</td><td class="num">${fmt(t.deduction)}</td><td class="num">${fmt(t.bonusTax)}</td>
        <td class="num">${fmt(t.totalDeductions)}</td><td class="num net-cell">${fmt(t.netPay)}</td></tr>`;
    return `<div class="table-wrap"><table class="table detail-table">
        <thead><tr><th>Employee</th><th class="num">Weeks</th><th class="num">Reg. hrs</th><th class="num">OT hrs</th><th class="num">Vac. hrs</th><th class="num">Regular</th><th class="num">Overtime</th><th class="num">Vacation</th><th class="num">Bonus</th><th class="num">Gross</th><th class="num">Soc. Sec.</th><th class="num">Medicare</th><th class="num">15-T</th><th class="num">Bonus tax</th><th class="num">Total ded.</th><th class="num">Net pay</th></tr></thead>
        <tbody>${emps.map(([nm, t]) => row(`<b>${h(nm)}</b>`, t)).join('')}${emps.length > 1 ? row('<b>Total</b>', T, 'total-row') : ''}</tbody>
    </table></div>`;
}

/* ---------------------------------------------------------------------
   Excel: every export has hours (regular / overtime / vacation),
   overtime pay, vacation pay and bonus
   --------------------------------------------------------------------- */
const r2 = v => Math.round(n(v) * 100) / 100;
const WEEK_HEAD = ['Employee', 'Week start', 'Week end', 'Regular hours', 'Overtime hours', 'Vacation hours', 'Total hours', 'Regular pay', 'Overtime pay', 'Vacation pay', 'Bonus',
    'Gross pay', 'Social Security', 'Medicare', '15-T federal tax', 'Bonus tax', 'Total deductions', 'Net pay', 'Paid by'];
function weekEnd(s) { const d = day(s); d.setDate(d.getDate() + 6); return ymd(d); }
function weekRow(r) {
    const p = parts(r);
    return [r.name, r.weekStartDate, weekEnd(r.weekStartDate), r2(p.regH), r2(p.otH), r2(p.vacH), r2(p.regH + p.otH + p.vacH), r2(p.regP), r2(p.otP), r2(p.vacP), r2(p.bonus),
        r2(r.grossPay), r2(r.socialSecurityTax), r2(r.medicareTax), r2(r.deduction), r2(r.bonusTax), r2(r.totalDeductions), r2(r.netPay), window.PaidBy ? window.PaidBy.label(r.paidBy) : ''];
}
function totalRow(label, rows) {
    const out = [label, '', ''];
    for (let i = 3; i < WEEK_HEAD.length; i++) out.push(WEEK_HEAD[i] === 'Paid by' ? '' : r2(rows.reduce((a, r) => a + n(r[i]), 0)));
    return out;
}
const colsWide = () => WEEK_HEAD.map((hd, i) => ({ width: i === 0 ? 24 : i < 3 ? 12 : 15 }));

window.exportEmployeeInfoToExcel = async function () {
    const name = $('employeeSelector').value;
    if (!name) return alert('Please select an employee to export information.');
    const emp = findEmployee(name) || { name };
    const recs = (await getPayRecordsFor(name)).filter(r => r.weekStartDate).sort((a, b) => String(a.weekStartDate).localeCompare(String(b.weekStartDate)));
    if (!recs.length) return alert('No data available to export.');
    const rows = recs.map(weekRow);
    const sheet = XLSX.utils.aoa_to_sheet([
        ['Name', emp.name || ''], ['Status', isActive(emp) ? 'Active' : 'Inactive'], ['Marital status', emp.maritalStatus || ''], ['Dependents', emp.dependents ?? ''],
        ['Phone', emp.phone || ''], ['Address', emp.address || ''], ['Email', emp.email || ''], ['SSN', emp.ssn || ''], ['Paid by', window.DirectDeposit ? (window.DirectDeposit.label(emp) || 'Paper check') : ''], [],
        WEEK_HEAD, ...rows, [], totalRow('Totals', rows)
    ]);
    sheet['!cols'] = colsWide();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Employee Info');
    XLSX.writeFile(wb, `${name}_info.xlsx`);
};

window.exportToExcel = async function () {
    let data = (await getAllFromStore('employees')).filter(r => r.name && r.weekStartDate);
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'employee') data = data.filter(r => r.name === currentUser.username);
    if (!data.length) return alert('No data available to export.');
    data.sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.weekStartDate).localeCompare(String(b.weekStartDate)));
    const rows = data.map(weekRow);
    const weekly = XLSX.utils.aoa_to_sheet([WEEK_HEAD, ...rows, [], totalRow('Totals', rows)]);
    weekly['!cols'] = colsWide();
    const names = [...new Set(data.map(r => r.name))];
    const head2 = ['Employee', 'Pay weeks', ...WEEK_HEAD.slice(3)];
    const grouped = names.map(nm => { const rs = rows.filter(r => r[0] === nm); const t = totalRow(nm, rs); return [nm, rs.length, ...t.slice(3)]; });
    const g = XLSX.utils.aoa_to_sheet([head2, ...grouped, [], ['Totals', rows.length, ...totalRow('', rows).slice(3)]]);
    g['!cols'] = head2.map((x, i) => ({ width: i === 0 ? 24 : 15 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, weekly, 'Weekly Salaries');
    XLSX.utils.book_append_sheet(wb, g, 'Grouped by Employee');
    XLSX.writeFile(wb, 'employees_data.xlsx');
};

window.exportAccountingTotals = async function () {
    const sel = readAccountingSelection();
    if (!sel) return;
    const { employeeTotals, combinedTotals } = await window.getAccountingResults(sel.selectedEmployee, sel.startDate, sel.endDate);
    if (!employeeTotals.length) return alert('Nobody worked during the selected date range.');
    const head = ['Employee', 'Regular hours', 'Overtime hours', 'Vacation hours', 'Total hours', 'Regular pay', 'Overtime pay', 'Vacation pay', 'Bonus', 'Gross pay',
        'Social Security', 'Medicare', '15-T federal tax', 'Bonus tax', 'Total deductions', 'Net pay', 'Payroll tax'];
    const row = (nm, t) => [nm, r2(t.regH), r2(t.otH), r2(t.vacH), r2(t.regH + t.otH + t.vacH), r2(t.regP), r2(t.otP), r2(t.vacP), r2(t.bonus), r2(t.grossPay),
        r2(t.socialSecurityTax), r2(t.medicareTax), r2(t.deductions), r2(t.bonusTax), r2(t.totalDeductions), r2(t.netPay), r2(payrollTax(t))];
    const out = [['Accounting totals', sel.selectedEmployee === 'all' ? 'All employees' : sel.selectedEmployee], ['From', sel.startRaw], ['To', sel.endRaw], [], head, ...employeeTotals.map(t => row(t.name, t))];
    if (employeeTotals.length > 1) out.push([], row('Total', combinedTotals));
    const sheet = XLSX.utils.aoa_to_sheet(out);
    sheet['!cols'] = head.map((x, i) => ({ width: i === 0 ? 24 : 15 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'Accounting Totals');
    XLSX.writeFile(wb, `accounting_totals_${sel.selectedEmployee}_${sel.startRaw}_to_${sel.endRaw}.xlsx`);
};

/* ---------------------------------------------------------------------
   Hover / tap details for the bars
   --------------------------------------------------------------------- */
function wireTips() {
    const tipEl = document.createElement('div');
    tipEl.className = 'viz-tip';
    tipEl.hidden = true;
    document.body.appendChild(tipEl);
    let pinned = null;
    const show = (el, x, y) => {
        tipEl.innerHTML = el.getAttribute('data-tip').split('\n').map((l, i) => i ? `<div>${h(l)}</div>` : `<b>${h(l)}</b>`).join('');
        tipEl.hidden = false;
        const r = tipEl.getBoundingClientRect();
        tipEl.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x + 14)) + 'px';
        tipEl.style.top = Math.min(window.innerHeight - r.height - 8, Math.max(8, y + 14)) + 'px';
    };
    const root = $('ytdTotals');
    root.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else if (!pinned) tipEl.hidden = true; });
    root.addEventListener('mouseleave', () => { if (!pinned) tipEl.hidden = true; });
    root.addEventListener('click', e => {
        const el = e.target.closest('[data-tip]');
        if (!el) { pinned = null; tipEl.hidden = true; return; }
        pinned = el; show(el, e.clientX, e.clientY);
    });
    document.addEventListener('scroll', () => { pinned = null; tipEl.hidden = true; }, true);
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
function defaults() {
    const y = new Date().getFullYear();
    if (!$('ytdStartDate').value && !$('ytdEndDate').value) { $('ytdStartDate').value = `${y}-01-01`; $('ytdEndDate').value = ymd(new Date()); }
    if (!$('startDate').value && !$('endDate').value) { $('startDate').value = `${y}-01-01`; $('endDate').value = ymd(new Date()); }
}
function onReportsShown() {
    defaults();
    const sel = $('ytdEmployeeSelector');
    if (!sel.value && [...sel.options].some(o => o.value === 'all') && !(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'employee')) {
        sel.value = 'all';
    }
    if (sel.value) window.calculateYTDTotals(sel.value);
}

document.addEventListener('DOMContentLoaded', () => {
    const b = $('accountingPdfButton');
    if (b) b.addEventListener('click', accountingPdf);
    wireTips();
    window.addEventListener('hashchange', () => { if (location.hash.startsWith('#/reports')) setTimeout(onReportsShown, 50); });
    if (location.hash.startsWith('#/reports')) setTimeout(onReportsShown, 1200);
});

window.Reports = { accountingPdf, refresh: onReportsShown };
})();
