/* =====================================================================
   La Casa De Los Trucos - Payroll: PAY STUBS
   ---------------------------------------------------------------------
   - A pay stub for ANY saved pay entry (not only right after Calculate)
   - Year-to-date totals on every stub
   - Print (one or many), PDF (one or many), Share (phones)
   - Email from your own Gmail with the PDF attached (Google sign-in
     with permission to SEND only; nothing is uploaded anywhere else)
   - "Pay stubs" page: pick a week / employee, then print or email all
   Loaded after script.js, extras.js and cloud-sync.js.
   ===================================================================== */
(function () {
'use strict';

const CO = {
    name: 'La Casa De Los Trucos',
    phone: '(305) 858-5029',
    email: 'lacasadelostrucos@hotmail.com',
    thanks: 'Thank you for being a valued employee!',
    thanksEs: '¡Apreciamos todo lo que haces para el negocio!'
};
const LOGO_URL = 'icons/stub-logo.jpg';                 // still logo: PDF and printing
const SCREEN_LOGO = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? LOGO_URL : 'icons/logo-stub.gif';
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
const CLIENT_ID = (typeof window.GMAIL_CLIENT_ID === 'string' && window.GMAIL_CLIENT_ID && !/PASTE|YOUR_/i.test(window.GMAIL_CLIENT_ID)) ? window.GMAIL_CLIENT_ID.trim() : '';
const FROM_KEY = 'gmailFrom';

/* ---------------------------------------------------------------------
   Helpers
   --------------------------------------------------------------------- */
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const fmt = v => '$' + n(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hrs = v => n(v).toFixed(2);
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function addDays(s, k) { const d = day(s); d.setDate(d.getDate() + k); return ymd(d); }
function mondayOf(s) { const d = day(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }
const nice = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const niceShort = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const period = s => s ? `${niceShort(s)} - ${nice(addDays(s, 6))}` : '';
const sortKey = r => `${r.weekStartDate || ''}|${r.savedAt || ''}|${String(r.id || 0).padStart(10, '0')}`;
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');
const role = () => (typeof currentUser !== 'undefined' && currentUser && currentUser.role) || '';
const say = (msg, type = 'info') => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));
const fileSafe = s => String(s || '').normalize('NFD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function maskSsn(ssn) {
    const d = String(ssn || '').replace(/\D/g, '');
    return d.length >= 4 ? `XXX-XX-${d.slice(-4)}` : '';
}

/* ---------------------------------------------------------------------
   Building a stub from a pay record (+ year-to-date)
   --------------------------------------------------------------------- */
const YTD_FIELDS = ['regularHours', 'overtimeHours', 'regularPay', 'overtimePay', 'bonus', 'grossPay',
    'socialSecurityTax', 'medicareTax', 'deduction', 'bonusTax', 'totalDeductions', 'netPay'];

function sameRecord(a, b) {
    if (a.id != null && b.id != null) return a.id === b.id;
    if (a.uid && b.uid) return a.uid === b.uid;
    return !!(a.savedAt && a.savedAt === b.savedAt && a.name === b.name);
}

function yearToDate(rec, all) {
    const year = String(rec.weekStartDate || '').slice(0, 4);
    const key = sortKey(rec);
    const t = {};
    YTD_FIELDS.forEach(f => { t[f] = 0; });
    all.filter(r => r && r.name === rec.name && String(r.weekStartDate || '').slice(0, 4) === year && !sameRecord(r, rec) && sortKey(r) <= key)
        .forEach(r => YTD_FIELDS.forEach(f => { t[f] += n(r[f]); }));
    YTD_FIELDS.forEach(f => { t[f] += n(rec[f]); });
    return t;
}

function buildModel(rec, all) {
    const emp = (typeof findEmployee === 'function' && findEmployee(rec.name)) || {};
    const y = yearToDate(rec, all);
    const rates = (Array.isArray(rec.hourlyRates) ? rec.hourlyRates : [rec.hourlyRate]).map(Number).filter(x => !isNaN(x) && x > 0);
    const uniq = [...new Set(rates.map(r => r.toFixed(2)))];
    const regRate = uniq.length === 1 ? fmt(uniq[0]) : uniq.length ? 'Varies' : '';
    const otRate = n(rec.overtimeHours) > 0 ? fmt(n(rec.overtimePay) / n(rec.overtimeHours)) : '';
    const earnings = [{ label: rec.isVacationPay ? 'Regular (vacation pay)' : 'Regular', rate: regRate, hours: hrs(rec.regularHours), cur: n(rec.regularPay), ytd: y.regularPay }];
    if (n(rec.overtimeHours) > 0 || y.overtimePay > 0) earnings.push({ label: 'Overtime', rate: otRate, hours: hrs(rec.overtimeHours), cur: n(rec.overtimePay), ytd: y.overtimePay });
    if (n(rec.bonus) > 0 || y.bonus > 0) earnings.push({ label: 'Bonus', rate: '', hours: '', cur: n(rec.bonus), ytd: y.bonus });
    const deductions = [
        { label: 'Social Security (6.2%)', cur: n(rec.socialSecurityTax), ytd: y.socialSecurityTax },
        { label: 'Medicare (1.45%)', cur: n(rec.medicareTax), ytd: y.medicareTax },
        { label: 'Federal income tax (15-T)', cur: n(rec.deduction), ytd: y.deduction }
    ];
    if (n(rec.bonusTax) > 0 || y.bonusTax > 0) deductions.push({ label: 'Federal tax on bonus (22%)', cur: n(rec.bonusTax), ytd: y.bonusTax });
    const deps = rec.dependents ?? emp.dependents ?? 0;
    const status = rec.maritalStatus || emp.maritalStatus || '';
    const issued = rec.savedAt ? ymd(new Date(rec.savedAt)) : addDays(rec.weekStartDate, 6);
    const extras = [rec.isVacationPay ? 'Vacation pay' : '', n(rec.bonus) > 0 ? 'Bonus' : ''].filter(Boolean).join(', ');
    return {
        rec,
        name: rec.name || '',
        email: String(emp.email || '').trim(),
        address: emp.address || '',
        ssn: maskSsn(emp.ssn),
        filing: status ? `${status}, ${deps} dependent${Number(deps) === 1 ? '' : 's'}` : '',
        start: rec.weekStartDate,
        period: period(rec.weekStartDate),
        issued: nice(issued),
        totalHours: hrs(n(rec.regularHours) + n(rec.overtimeHours)),
        extras,
        earnings, deductions,
        gross: n(rec.grossPay), ytdGross: y.grossPay,
        totalDed: n(rec.totalDeductions), ytdDed: y.totalDeductions,
        net: n(rec.netPay), ytdNet: y.netPay,
        emailedAt: rec.stubEmailedAt || '', emailedTo: rec.stubEmailedTo || '',
        fileName: `PayStub-${fileSafe(rec.name)}-${rec.weekStartDate || 'week'}.pdf`
    };
}

async function allRecords() {
    try { return await getAllFromStore('employees'); } catch (e) { return []; }
}
async function modelsFor(recs) {
    const all = await allRecords();
    return recs.map(r => buildModel(r, all));
}

/* ---------------------------------------------------------------------
   Stub on screen / on paper
   --------------------------------------------------------------------- */
function stubHTML(m) {
    const er = m.earnings.map(e => `<tr><td>${h(e.label)}</td><td class="n">${h(e.rate)}</td><td class="n">${h(e.hours)}</td><td class="n">${fmt(e.cur)}</td><td class="n">${fmt(e.ytd)}</td></tr>`).join('');
    const dr = m.deductions.map(d => `<tr><td>${h(d.label)}</td><td class="n">${fmt(d.cur)}</td><td class="n">${fmt(d.ytd)}</td></tr>`).join('');
    const info = (k, v) => v ? `<div><dt>${k}</dt><dd>${h(v)}</dd></div>` : '';
    return `
    <article class="stub">
        <header class="stub-top">
            <div class="stub-co"><img src="${SCREEN_LOGO()}" data-print-src="${LOGO_URL}" alt="">
                <div><b>${h(CO.name)}</b><span>${h(CO.phone)} · ${h(CO.email)}</span></div></div>
            <div class="stub-title"><b>EARNINGS STATEMENT</b><span>Talón de pago</span><br>
                <div class="net"><small>NET PAY · PAGO NETO</small><strong>${fmt(m.net)}</strong></div></div>
        </header>
        <dl class="stub-info">
            ${info('Employee', m.name)}${info('Pay period', m.period)}
            ${info('Address', m.address)}${info('Issued', m.issued)}
            ${info('SSN', m.ssn)}${info('Hours', m.totalHours)}
            ${info('Filing', m.filing)}${info('Includes', m.extras)}
        </dl>
        <table>
            <thead><tr><th>Earnings</th><th class="n">Rate</th><th class="n">Hours</th><th class="n">This period</th><th class="n">Year to date</th></tr></thead>
            <tbody>${er}<tr class="tot"><td>Gross pay</td><td></td><td class="n">${h(m.totalHours)}</td><td class="n">${fmt(m.gross)}</td><td class="n">${fmt(m.ytdGross)}</td></tr></tbody>
        </table>
        <table>
            <thead><tr><th>Taxes &amp; deductions</th><th class="n">This period</th><th class="n">Year to date</th></tr></thead>
            <tbody>${dr}<tr class="tot"><td>Total deductions</td><td class="n">${fmt(m.totalDed)}</td><td class="n">${fmt(m.ytdDed)}</td></tr></tbody>
        </table>
        <div class="stub-sum">
            <div><small>Gross pay</small><b>${fmt(m.gross)}</b><br><span class="muted">YTD ${fmt(m.ytdGross)}</span></div>
            <div><small>Deductions</small><b>${fmt(m.totalDed)}</b><br><span class="muted">YTD ${fmt(m.ytdDed)}</span></div>
            <div class="netbox"><small>Net pay · Pago neto</small><b>${fmt(m.net)}</b><br><span class="muted">YTD ${fmt(m.ytdNet)}</span></div>
        </div>
        <footer class="stub-foot">
            <span><em>${h(CO.thanks)}<br>${h(CO.thanksEs)}</em></span>
            <span>Questions: ${h(CO.phone)} · ${h(CO.email)}<br>Generated ${h(nice(ymd(new Date())))}</span>
        </footer>
    </article>`;
}

function printModels(models) {
    if (!models.length) return;
    const area = $('printArea');
    area.innerHTML = models.map(stubHTML).join('');
    area.querySelectorAll('img[data-print-src]').forEach(i => { i.src = i.dataset.printSrc; });
    document.body.classList.add('printing');
    const imgs = [...area.querySelectorAll('img')];
    const ready = Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.onload = i.onerror = r; })));
    Promise.race([ready, new Promise(r => setTimeout(r, 1500))]).then(() => window.print());
}
window.addEventListener('afterprint', () => document.body.classList.remove('printing'));

/* ---------------------------------------------------------------------
   PDF (drawn as real text: small, sharp, searchable)
   --------------------------------------------------------------------- */
let logoData = null;
async function logoDataUrl() {
    if (logoData !== null) return logoData;
    try {
        const blob = await (await fetch(LOGO_URL)).blob();
        logoData = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(''); fr.readAsDataURL(blob); });
    } catch (e) { logoData = ''; }
    return logoData;
}

const C = { night: [36, 26, 40], ink: [36, 29, 37], muted: [108, 98, 112], line: [231, 225, 234], band: [246, 242, 247], green: [46, 122, 79], greenSoft: [226, 241, 231], pumpkin: [232, 137, 43] };

function drawStub(doc, m, logo) {
    const L = 42, R = 570, W = R - L;
    const col = c => doc.setTextColor(...c);
    let y = 40;
    if (logo) { try { doc.addImage(logo, 'JPEG', L, y, 64, 64); } catch (e) { /* no logo */ } }
    const tx = logo ? L + 76 : L;
    doc.setFont('times', 'normal'); doc.setFontSize(21); col(C.ink); doc.text(CO.name, tx, y + 28);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); col(C.muted); doc.text(`${CO.phone}  |  ${CO.email}`, tx, y + 44);

    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); col(C.night); doc.text('EARNINGS STATEMENT', R, y + 12, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); col(C.muted); doc.text('Talón de pago', R, y + 25, { align: 'right' });
    doc.setFillColor(...C.greenSoft); doc.roundedRect(R - 150, y + 32, 150, 36, 5, 5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(7); col(C.green); doc.text('NET PAY  |  PAGO NETO', R - 10, y + 43, { align: 'right' });
    doc.setFontSize(16); doc.text(fmt(m.net), R - 10, y + 61, { align: 'right' });

    y = 120;
    doc.setDrawColor(...C.night); doc.setLineWidth(2.5); doc.line(L, y, R, y);

    // employee & period
    y += 20;
    const pairsL = [['EMPLOYEE', m.name], ['ADDRESS', m.address], ['SSN', m.ssn], ['FILING STATUS', m.filing]].filter(p => p[1]);
    const pairsR = [['PAY PERIOD', m.period], ['ISSUED', m.issued], ['HOURS', m.totalHours], ['INCLUDES', m.extras]].filter(p => p[1]);
    const rowH = 25;
    const drawPairs = (pairs, x, w) => {
        let yy = y;
        pairs.forEach(([k, v]) => {
            doc.setFont('helvetica', 'bold'); doc.setFontSize(7); col(C.muted); doc.text(k, x, yy);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(10); col(C.ink);
            const lines = doc.splitTextToSize(String(v), w);
            doc.text(lines.slice(0, 2), x, yy + 11);
            yy += rowH + (lines.length > 1 ? 11 : 0);
        });
        return yy;
    };
    const endL = drawPairs(pairsL, L, W * 0.55 - 12);
    const endR = drawPairs(pairsR, L + W * 0.58, W * 0.42);
    y = Math.max(endL, endR) + 4;

    // tables
    const table = (cols, rows, total) => {
        const rh = 19;
        doc.setFillColor(...C.night); doc.rect(L, y, W, rh, 'F');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5); doc.setTextColor(255, 255, 255);
        let x = L;
        cols.forEach(c => { const w = W * c.w; doc.text(c.t.toUpperCase(), c.r ? x + w - 7 : x + 7, y + 12.5, { align: c.r ? 'right' : 'left' }); x += w; });
        y += rh;
        const row = (cells, bold) => {
            if (bold) { doc.setFillColor(...C.band); doc.rect(L, y, W, rh, 'F'); }
            doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(9.5); col(C.ink);
            let xx = L;
            cols.forEach((c, i) => { const w = W * c.w; const v = cells[i] ?? ''; if (v !== '') doc.text(String(v), c.r ? xx + w - 7 : xx + 7, y + 13, { align: c.r ? 'right' : 'left' }); xx += w; });
            if (!bold) { doc.setDrawColor(...C.line); doc.setLineWidth(.7); doc.line(L, y + rh, R, y + rh); }
            y += rh;
        };
        rows.forEach(r => row(r, false));
        row(total, true);
        y += 14;
    };
    table([{ t: 'Earnings', w: .34 }, { t: 'Rate', w: .14, r: 1 }, { t: 'Hours', w: .14, r: 1 }, { t: 'This period', w: .19, r: 1 }, { t: 'Year to date', w: .19, r: 1 }],
        m.earnings.map(e => [e.label, e.rate, e.hours, fmt(e.cur), fmt(e.ytd)]),
        ['Gross pay', '', m.totalHours, fmt(m.gross), fmt(m.ytdGross)]);
    table([{ t: 'Taxes & deductions', w: .62 }, { t: 'This period', w: .19, r: 1 }, { t: 'Year to date', w: .19, r: 1 }],
        m.deductions.map(d => [d.label, fmt(d.cur), fmt(d.ytd)]),
        ['Total deductions', fmt(m.totalDed), fmt(m.ytdDed)]);

    // summary boxes
    const bw = (W - 20) / 3, bh = 50;
    [['GROSS PAY', m.gross, m.ytdGross, false], ['DEDUCTIONS', m.totalDed, m.ytdDed, false], ['NET PAY  |  PAGO NETO', m.net, m.ytdNet, true]].forEach(([k, v, yv, net], i) => {
        const x = L + i * (bw + 10);
        if (net) { doc.setFillColor(...C.greenSoft); doc.roundedRect(x, y, bw, bh, 5, 5, 'F'); }
        else { doc.setDrawColor(...C.line); doc.setLineWidth(.8); doc.roundedRect(x, y, bw, bh, 5, 5, 'S'); }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7); col(net ? C.green : C.muted); doc.text(k, x + 10, y + 13);
        doc.setFontSize(14); col(net ? C.green : C.ink); doc.text(fmt(v), x + 10, y + 31);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); col(C.muted); doc.text(`YTD ${fmt(yv)}`, x + 10, y + 43);
    });
    y += bh + 22;

    // footer
    doc.setDrawColor(...C.line); doc.setLineWidth(.8); doc.line(L, y, R, y);
    y += 14;
    doc.setFont('helvetica', 'italic'); doc.setFontSize(9); col([62, 42, 70]);
    doc.text(CO.thanks, L, y); doc.text(CO.thanksEs, L, y + 12);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); col(C.muted);
    doc.text(`Questions: ${CO.phone}  |  ${CO.email}`, R, y, { align: 'right' });
    doc.text(`Generated ${nice(ymd(new Date()))}`, R, y + 12, { align: 'right' });
}

async function buildPdf(models) {
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('The PDF tool did not load. Reload the page and try again.');
    const logo = await logoDataUrl();
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
    doc.setProperties({ title: models.length === 1 ? `Pay stub - ${models[0].name} - ${models[0].period}` : 'Pay stubs', author: CO.name });
    models.forEach((m, i) => { if (i) doc.addPage(); drawStub(doc, m, logo); });
    return doc;
}

function bundleName(models) {
    if (models.length === 1) return models[0].fileName;
    const weeks = [...new Set(models.map(m => m.start))];
    return weeks.length === 1 ? `PayStubs-week-${weeks[0]}.pdf` : `PayStubs-${ymd(new Date())}.pdf`;
}

async function downloadModels(models) {
    if (!models.length) return;
    try {
        const doc = await buildPdf(models);
        doc.save(bundleName(models));
    } catch (e) { console.error(e); say('Could not make the PDF: ' + (e.message || e), 'error'); }
}

function canShareFiles() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })); }
    catch (e) { return false; }
}
async function shareModels(models) {
    try {
        const doc = await buildPdf(models);
        const file = new File([doc.output('blob')], bundleName(models), { type: 'application/pdf' });
        await navigator.share({ files: [file], title: 'Pay stub', text: models.length === 1 ? `Pay stub - ${models[0].name} - ${models[0].period}` : 'Pay stubs' });
    } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.error(e); say('Could not share: ' + (e.message || e), 'error');
    }
}

/* ---------------------------------------------------------------------
   Gmail: send from your own Gmail with the PDF attached
   --------------------------------------------------------------------- */
const G = { token: null, exp: 0, loading: null };
const gmailConfigured = () => !!CLIENT_ID;
const gisReady = () => !!(window.google && google.accounts && google.accounts.oauth2);
const haveToken = () => !!(G.token && Date.now() < G.exp - 60000);

function loadGis() {
    if (gisReady()) return Promise.resolve();
    if (G.loading) return G.loading;
    G.loading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client';
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => { G.loading = null; reject(new Error('Could not reach Google. Check the internet connection.')); };
        document.head.appendChild(s);
    });
    return G.loading;
}

// Must start from a tap/click (Google opens a small window).
function requestToken() {
    return new Promise((resolve, reject) => {
        if (haveToken()) return resolve(G.token);
        if (!gmailConfigured()) return reject(new Error('Email is not set up yet (Settings → Email).'));
        const open = () => {
            try {
                const hint = localStorage.getItem(FROM_KEY) || '';
                const client = google.accounts.oauth2.initTokenClient({
                    client_id: CLIENT_ID,
                    scope: GMAIL_SCOPE,
                    ...(hint ? { login_hint: hint } : {}),
                    callback: r => {
                        if (r && r.access_token) {
                            G.token = r.access_token;
                            G.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
                            renderGmailCard();
                            resolve(G.token);
                        } else reject(new Error((r && (r.error_description || r.error)) || 'Gmail permission was not given.'));
                    },
                    error_callback: e => reject(new Error(
                        e && e.type === 'popup_closed' ? 'The Google window was closed before finishing.' :
                            e && e.type === 'popup_failed_to_open' ? 'The browser blocked the Google window. Allow pop-ups for this site and try again.' :
                                (e && e.message) || 'Google sign-in failed.'))
                });
                client.requestAccessToken();
            } catch (e) { reject(e); }
        };
        if (gisReady()) open();
        else loadGis().then(() => ask({ title: 'Connect Gmail', html: 'Press <b>Continue</b> to open the Google window and allow sending.', buttons: [['cancel', 'Cancel'], ['go', 'Continue']] })
            .then(v => v === 'go' ? open() : reject(new Error('cancelled'))), reject);
    });
}

const utf8b64 = s => btoa(unescape(encodeURIComponent(s)));
function bytesB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
}
const wrap76 = s => s.replace(/.{1,76}/g, '$&\r\n');
const encWord = s => /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${utf8b64(s)}?=`;

function gmailError(status, msg) {
    const m = String(msg || '');
    if (status === 401) return new Error('Google permission expired. Press Email again.');
    if (status === 403 && /has not been used|disabled|not enabled|accessNotConfigured/i.test(m)) return new Error('The Gmail API is not turned on in your Google Cloud project. See Settings → Email.');
    if (status === 403 && /insufficient|scope/i.test(m)) return new Error('Google did not give permission to send. Press Email again and tick "Send email on your behalf".');
    if (status === 400 && /recipient|address|invalid to/i.test(m)) return new Error('The email address looks wrong.');
    if (status === 429) return new Error('Gmail says too many emails right now. Wait a minute and try again.');
    return new Error(`Gmail error ${status}${m ? ': ' + m : ''}`);
}

async function gmailSend({ to, toName, subject, html, pdfBytes, fileName }) {
    const b = 'lcdt_' + Math.random().toString(36).slice(2);
    const parts = [
        `To: ${toName ? encWord(`"${toName.replace(/"/g, '')}"`) + ' ' : ''}<${to}>`,
        `Subject: ${encWord(subject)}`,
        'MIME-Version: 1.0',
        `Content-Type: multipart/mixed; boundary="${b}"`,
        '',
        `--${b}`,
        'Content-Type: text/html; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        wrap76(utf8b64(html)),
        `--${b}`,
        `Content-Type: application/pdf; name="${fileName}"`,
        `Content-Disposition: attachment; filename="${fileName}"`,
        'Content-Transfer-Encoding: base64',
        '',
        wrap76(bytesB64(pdfBytes)),
        `--${b}--`,
        ''
    ];
    const raw = btoa(parts.join('\r\n')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + G.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw })
    });
    if (!res.ok) {
        let msg = '';
        try { const j = await res.json(); msg = (j.error && (j.error.message || j.error.status)) || ''; } catch (e) { /* no body */ }
        if (res.status === 401) { G.token = null; renderGmailCard(); }
        throw gmailError(res.status, msg);
    }
    return res.json();
}

function emailBody(m) {
    const first = String(m.name).split(' ')[0];
    return `<div style="font-family:Arial,Helvetica,sans-serif;color:#241D25;max-width:560px;font-size:15px;line-height:1.5">
<p>Hola ${h(first)},</p>
<p>Your pay stub for <b>${h(m.period)}</b> is attached as a PDF.<br>
<span style="color:#6C6270">Su talón de pago de la semana <b>${h(m.period)}</b> está adjunto en PDF.</span></p>
<table style="border-collapse:collapse;margin:14px 0;min-width:280px">
<tr><td style="padding:6px 12px 6px 0;color:#6C6270">Gross pay · Pago bruto</td><td style="padding:6px 0;text-align:right">${fmt(m.gross)}</td></tr>
<tr><td style="padding:6px 12px 6px 0;color:#6C6270">Deductions · Deducciones</td><td style="padding:6px 0;text-align:right">${fmt(m.totalDed)}</td></tr>
<tr><td style="padding:8px 12px 8px 0;font-weight:bold;border-top:2px solid #241A28">Net pay · Pago neto</td><td style="padding:8px 0;text-align:right;font-weight:bold;color:#2E7A4F;border-top:2px solid #241A28">${fmt(m.net)}</td></tr>
</table>
<p>${h(CO.thanks)}<br>${h(CO.thanksEs)}</p>
<p style="color:#6C6270;font-size:13px">${h(CO.name)} · ${h(CO.phone)} · ${h(CO.email)}</p>
</div>`;
}

async function markEmailed(m, to) {
    try {
        const all = await allRecords();
        const rec = all.find(r => sameRecord(r, m.rec));
        if (!rec) return;
        rec.stubEmailedAt = new Date().toISOString();
        rec.stubEmailedTo = to;
        const tx = db.transaction(['employees'], 'readwrite');
        tx.objectStore('employees').put(rec);
        await transactionDone(tx);
        m.rec.stubEmailedAt = rec.stubEmailedAt; m.rec.stubEmailedTo = to;
        m.emailedAt = rec.stubEmailedAt; m.emailedTo = to;
    } catch (e) { console.warn('Could not mark as emailed', e); }
}

// Called from a click. Sends each stub as its own email.
async function emailModels(models, { confirmFirst = true } = {}) {
    if (!isAdmin()) return say('Only an admin can email pay stubs.', 'error');
    if (!gmailConfigured()) {
        return ask({
            title: 'Email is not set up yet',
            html: 'To send pay stubs from your Gmail, finish <b>Part 11 – Email pay stubs from Gmail</b> in the setup guide and put your Client ID in <code>firebase-config.js</code>.<br><br>Meanwhile you can <b>Print</b> or save a <b>PDF</b>.',
            buttons: [['ok', 'OK']]
        });
    }
    const ok = models.filter(m => EMAIL_RE.test(m.email));
    const missing = models.filter(m => !EMAIL_RE.test(m.email));
    if (!ok.length) return say(models.length === 1 ? `${models[0].name} has no email address. Add it under Employees.` : 'None of the selected employees has an email address.', 'error');

    let tokenPromise = null;
    if (confirmFirst) {
        const list = ok.map(m => `<li>${h(m.name)} → ${h(m.email)}${m.emailedAt ? ` <span class="muted">(already sent ${h(nice(ymd(new Date(m.emailedAt))))})</span>` : ''}</li>`).join('');
        const v = await ask({
            title: ok.length === 1 ? 'Email this pay stub?' : `Email ${ok.length} pay stubs?`,
            html: `<ul class="steps">${list}</ul>${missing.length ? `<p class="field-hint">No email on file, skipped: ${h(missing.map(m => m.name).join(', '))}</p>` : ''}<p class="field-hint">Sent from your Gmail with the PDF attached. It will appear in your Sent folder.</p>`,
            buttons: [['cancel', 'Cancel'], ['send', ok.length === 1 ? 'Send' : `Send ${ok.length}`]],
            onClick: v2 => { if (v2 === 'send') tokenPromise = requestToken(); }   // opens Google's window inside the tap
        });
        if (v !== 'send') return;
    }
    try { await (tokenPromise || requestToken()); }
    catch (e) { if (e.message !== 'cancelled') say(e.message, 'error'); return; }

    if (typeof showGlobalLoading === 'function') showGlobalLoading(`Sending 1 of ${ok.length}…`);
    let sent = 0;
    const failed = [];
    try {
        for (let i = 0; i < ok.length; i++) {
            const m = ok[i];
            const txt = document.querySelector('#loadingOverlay .loading-text');
            if (txt) txt.textContent = `Sending ${i + 1} of ${ok.length}… (${m.name})`;
            try {
                const doc = await buildPdf([m]);
                await gmailSend({
                    to: m.email, toName: m.name,
                    subject: `Pay stub / Talón de pago - ${m.period}`,
                    html: emailBody(m),
                    pdfBytes: new Uint8Array(doc.output('arraybuffer')),
                    fileName: m.fileName
                });
                sent++;
                await markEmailed(m, m.email);
            } catch (e) {
                console.error(e);
                failed.push(`${m.name}: ${e.message}`);
                if (/expired|not turned on|permission/i.test(e.message)) break;
            }
        }
    } finally {
        if (typeof hideGlobalLoading === 'function') hideGlobalLoading();
    }
    refreshAfterChange();
    if (failed.length) {
        ask({ title: sent ? `Sent ${sent}, ${failed.length} not sent` : 'Not sent', html: `<ul class="steps">${failed.map(f => `<li>${h(f)}</li>`).join('')}</ul>`, buttons: [['ok', 'OK']] });
    } else {
        say(`✅ ${sent} pay stub${sent === 1 ? '' : 's'} emailed${missing.length ? ` (${missing.length} skipped: no email)` : ''}.`, 'success');
    }
}

/* ---------------------------------------------------------------------
   Small window (same look as the rest of the app)
   --------------------------------------------------------------------- */
function ask({ title, html, buttons, onClick }) {
    return new Promise(resolve => {
        const box = document.createElement('div');
        box.className = 'x-modal stub-ask';
        box.setAttribute('role', 'dialog');
        box.innerHTML = `<div class="x-modal-content"><h3>${h(title)}</h3><div class="x-message">${html}</div>
            <div class="x-actions">${buttons.map(([v, t], i) => `<button type="button" data-v="${h(v)}" class="btn ${i === buttons.length - 1 ? 'btn-primary' : ''}">${h(t)}</button>`).join('')}</div></div>`;
        document.body.appendChild(box);
        box.addEventListener('click', e => {
            const b = e.target.closest('button[data-v]');
            if (!b) return;
            if (onClick) onClick(b.dataset.v);
            box.remove();
            resolve(b.dataset.v);
        });
        setTimeout(() => { const last = box.querySelector('.x-actions button:last-child'); if (last) last.focus(); }, 30);
    });
}

/* ---------------------------------------------------------------------
   The pay stub window
   --------------------------------------------------------------------- */
let current = null;      // { model, unsaved }
let lastResult = null;   // the last Calculate result

async function openStub(rec, { unsaved = false } = {}) {
    const [m] = await modelsFor([rec]);
    current = { model: m, unsaved };
    $('stubTitle').textContent = `Pay stub · ${m.name}`;
    $('payStub').innerHTML = stubHTML(m);
    const notes = [];
    if (unsaved) notes.push('<span class="chip warn">Not saved. This stub is only for viewing or printing.</span>');
    if (m.emailedAt) notes.push(`<span class="chip ok">Emailed to ${h(m.emailedTo || m.email)} on ${h(nice(ymd(new Date(m.emailedAt))))}</span>`);
    else if (!m.email && isAdmin()) notes.push('<span class="chip">No email on file. Add one under Employees to email this stub.</span>');
    $('stubNote').innerHTML = notes.join(' ');
    const emailBtn = $('emailStubButton');
    emailBtn.disabled = !m.email;
    emailBtn.title = m.email ? `Email to ${m.email}` : 'This employee has no email address';
    emailBtn.lastChild.textContent = m.emailedAt ? 'Email again' : 'Email';
    $('shareStubButton').hidden = !canShareFiles();
    $('deleteStubEntryButton').hidden = !(isAdmin() && rec.id != null && !unsaved);
    $('payStubModal').style.display = 'flex';
    $('payStubModal').querySelector('.modal-body').scrollTop = 0;
}
function closeStub() { $('payStubModal').style.display = 'none'; current = null; }

async function currentModel() {
    if (!current) return null;
    // re-read: the entry may have been saved (or emailed) since the window opened
    if (current.model.rec) {
        const all = await allRecords();
        const fresh = all.find(r => sameRecord(r, current.model.rec));
        if (fresh) current.model = buildModel(fresh, all);
    }
    return current.model;
}

// Replace the old functions in script.js (the window buttons call these)
window.printPayStub = async () => { const m = await currentModel(); if (m) printModels([m]); };
window.downloadPayStubPdf = async () => { const m = await currentModel(); if (m) downloadModels([m]); };
window.emailPayStub = () => {
    if (!current) return;
    // no "await" before the email step: Google's window must open from this tap
    emailModels([current.model]).then(() => { if (current) openStub(current.model.rec, { unsaved: current.unsaved }); });
};
window.generatePayStub = function () {
    if (lastResult) openStub(lastResult.data, { unsaved: !lastResult.saved });
};
const origDisplayResults = window.displayResults;
window.displayResults = function (data, saved = true) {
    lastResult = { data, saved };
    return origDisplayResults.apply(this, arguments);
};

/* ---------------------------------------------------------------------
   Employee pay history: tap a week -> its pay stub
   --------------------------------------------------------------------- */
window.displayWeeklyInfo = async function () {
    const sel = $('employeeSelector');
    const body = $('weeklyInfoBody');
    if (!sel || !body) return;
    const name = sel.value;
    let strip = $('empContact');
    if (!strip) {
        strip = document.createElement('div');
        strip.id = 'empContact';
        strip.className = 'contact-strip';
        const wrapEl = document.querySelector('#weeklyInfoSection .table-wrap');
        if (wrapEl) wrapEl.parentNode.insertBefore(strip, wrapEl);
    }
    refreshStubsPage();
    if (!name) {
        strip.innerHTML = '';
        body.innerHTML = '<tr><td colspan="7" class="empty">Pick an employee to see their pay history.</td></tr>';
        if (typeof displayEmployeeImages === 'function') displayEmployeeImages(null);
        return;
    }
    if (!db) return;
    try {
        const records = (await getPayRecordsFor(name)).filter(r => r && !isNaN(parseFloat(r.grossPay)) && !isNaN(parseFloat(r.netPay)));
        records.sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
        const emp = findEmployee(name);
        strip.innerHTML = `
            <span>📞 <b>${h(emp?.phone || '—')}</b></span>
            <span>✉️ <b>${h(emp?.email || 'no email')}</b></span>
            <span>🏠 <b>${h(emp?.address || '—')}</b></span>
            ${emp && !isActive(emp) ? '<span class="inactive-badge">Inactive</span>' : ''}`;
        if (!records.length) {
            body.innerHTML = '<tr><td colspan="7" class="empty">No pay saved for this employee yet.</td></tr>';
        } else {
            body.innerHTML = records.map(r => `
                <tr class="clickable" data-id="${h(r.id)}" title="Open the pay stub">
                    <td>${h(nice(r.weekStartDate))}${r.stubEmailedAt ? ' <span class="sent" title="Pay stub emailed">✓</span>' : ''}</td>
                    <td class="num">${hrs(r.regularHours)}</td>
                    <td class="num">${hrs(r.overtimeHours)}</td>
                    <td class="num">${fmt(r.grossPay)}</td>
                    <td class="num">${fmt(r.totalDeductions)}</td>
                    <td class="num net-cell">${fmt(r.netPay)}</td>
                    <td>${h(supplementalLabel(r))}</td>
                </tr>`).join('');
            body.querySelectorAll('tr[data-id]').forEach(row => {
                row.addEventListener('click', () => {
                    const rec = records.find(r => String(r.id) === row.dataset.id);
                    if (rec) openStub(rec);
                });
            });
        }
        displayEmployeeImages(name);
    } catch (e) {
        console.error(e);
        body.innerHTML = '<tr><td colspan="7" class="empty">Could not load the pay history.</td></tr>';
    }
};

/* ---------------------------------------------------------------------
   "Pay stubs" page
   --------------------------------------------------------------------- */
let scope = 'week';
let shown = [];          // records on screen
const picked = new Set();

function pageVisible() {
    const p = $('page-stubs');
    return !!(p && p.classList.contains('on'));
}

async function refreshStubsPage(force) {
    if (!force && !pageVisible()) return;
    if (!db) return;
    const all = await allRecords();
    const me = role() === 'employee' ? currentUser.username : null;
    const recs = all.filter(r => r && r.name && r.weekStartDate && (!me || r.name === me));

    // employee filter options
    const empSel = $('stubEmployee');
    const names = [...new Set(recs.map(r => r.name))].sort((a, b) => a.localeCompare(b));
    const prev = empSel.value;
    empSel.innerHTML = (me ? '' : '<option value="">All employees</option>') + names.map(nm => `<option value="${h(nm)}">${h(nm)}</option>`).join('');
    if ([...empSel.options].some(o => o.value === prev)) empSel.value = prev;

    // default week: the latest week that has pay saved
    const weekIn = $('stubWeek');
    if (!weekIn.value) {
        const latest = recs.map(r => r.weekStartDate).sort().pop();
        weekIn.value = latest || mondayOf(ymd(new Date()));
    }
    $('stubWeekWrap').hidden = scope !== 'week';

    const who = empSel.value;
    shown = recs.filter(r => (!who || r.name === who) && (scope !== 'week' || r.weekStartDate === weekIn.value))
        .sort((a, b) => scope === 'week' ? a.name.localeCompare(b.name) : sortKey(b).localeCompare(sortKey(a)));
    [...picked].forEach(id => { if (!shown.some(r => String(r.id) === id)) picked.delete(id); });

    const body = $('stubsBody');
    if (!shown.length) {
        body.innerHTML = `<tr><td colspan="9" class="empty">${scope === 'week' ? `No pay saved for the week of ${h(nice(weekIn.value))}.` : 'No pay saved yet.'}</td></tr>`;
    } else {
        body.innerHTML = shown.map(r => {
            const emp = findEmployee(r.name) || {};
            const sent = r.stubEmailedAt
                ? `<span class="sent" title="${h(r.stubEmailedTo || '')}"><svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>${h(niceShort(ymd(new Date(r.stubEmailedAt))))}</span>`
                : (emp.email ? '<span class="noemail">Not yet</span>' : '<span class="noemail">No email</span>');
            return `<tr class="clickable" data-id="${h(r.id)}">
                <td class="w-check"><input type="checkbox" data-pick="${h(r.id)}" ${picked.has(String(r.id)) ? 'checked' : ''} aria-label="Select ${h(r.name)}"></td>
                <td><b>${h(r.name)}</b></td>
                <td>${h(nice(r.weekStartDate))}</td>
                <td class="num">${hrs(n(r.regularHours) + n(r.overtimeHours))}</td>
                <td class="num">${fmt(r.grossPay)}</td>
                <td class="num">${fmt(r.totalDeductions)}</td>
                <td class="num net-cell">${fmt(r.netPay)}</td>
                <td>${sent}</td>
                <td class="num"><button type="button" class="btn btn-sm" data-open="${h(r.id)}">View</button></td>
            </tr>`;
        }).join('');
    }
    updateBulk();
}

function updateBulk() {
    const count = picked.size;
    $('stubCount').textContent = count ? `${count} selected` : (shown.length ? `Select all (${shown.length})` : 'Select all');
    $('stubAll').checked = !!shown.length && count === shown.length;
    $('stubAll').indeterminate = count > 0 && count < shown.length;
    ['stubPrintSel', 'stubPdfSel', 'stubEmailSel'].forEach(id => { $(id).disabled = !count; });
}

function pickedRecords() { return shown.filter(r => picked.has(String(r.id))); }

function wireStubsPage() {
    const body = $('stubsBody');
    body.addEventListener('click', e => {
        const cb = e.target.closest('input[data-pick]');
        if (cb) { if (cb.checked) picked.add(cb.dataset.pick); else picked.delete(cb.dataset.pick); updateBulk(); return; }
        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        const rec = shown.find(r => String(r.id) === row.dataset.id);
        if (rec) openStub(rec);
    });
    $('stubAll').addEventListener('change', e => {
        picked.clear();
        if (e.target.checked) shown.forEach(r => picked.add(String(r.id)));
        refreshStubsPage(true);
    });
    $('stubScope').addEventListener('click', e => {
        const b = e.target.closest('button[data-scope]');
        if (!b) return;
        scope = b.dataset.scope;
        $('stubScope').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
        picked.clear();
        refreshStubsPage(true);
    });
    const shift = k => { const w = $('stubWeek'); w.value = addDays(mondayOf(w.value || ymd(new Date())), 7 * k); picked.clear(); refreshStubsPage(true); };
    $('stubPrevWeek').addEventListener('click', () => shift(-1));
    $('stubNextWeek').addEventListener('click', () => shift(1));
    $('stubWeek').addEventListener('change', e => { if (e.target.value) e.target.value = mondayOf(e.target.value); picked.clear(); refreshStubsPage(true); });
    $('stubEmployee').addEventListener('change', () => { picked.clear(); refreshStubsPage(true); });
    $('stubPrintSel').addEventListener('click', async () => printModels(await modelsFor(pickedRecords())));
    $('stubPdfSel').addEventListener('click', async () => downloadModels(await modelsFor(pickedRecords())));
    $('stubEmailSel').addEventListener('click', () => {
        // models are built without waiting on anything slow, so Google's window can open from this tap
        allRecords().then(all => emailModels(pickedRecords().map(r => buildModel(r, all))));
    });

    // pay stub window buttons that script.js doesn't know about
    $('shareStubButton').addEventListener('click', async () => { const m = await currentModel(); if (m) shareModels([m]); });
    $('deleteStubEntryButton').addEventListener('click', async () => {
        if (!current || current.model.rec.id == null) return;
        const m = current.model;
        const v = await ask({ title: 'Delete this pay entry?', html: `${h(m.name)}, ${h(m.period)}, net ${fmt(m.net)}.<br>This removes it from every device and from reports.`, buttons: [['cancel', 'Cancel'], ['delete', 'Delete']] });
        if (v !== 'delete') return;
        deleteEntry(m.rec.id);
        closeStub();
    });
    $('payStubModal').addEventListener('click', e => { if (e.target.id === 'payStubModal') closeStub(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('payStubModal').style.display !== 'none') closeStub(); });
}

function refreshAfterChange() {
    refreshStubsPage();
    if ($('employeeSelector') && $('employeeSelector').value) window.displayWeeklyInfo();
}

/* ---------------------------------------------------------------------
   Settings → Email card
   --------------------------------------------------------------------- */
function renderGmailCard() {
    const card = $('gmailCard');
    if (!card) return;
    if (!isAdmin()) { card.hidden = true; return; }
    card.hidden = false;
    if (!gmailConfigured()) {
        card.innerHTML = `<h3>✉️ Email pay stubs</h3>
            <div class="status-line"><span class="dot"></span>Not set up yet</div>
            <p class="field-hint">To send pay stubs from your Gmail with the PDF attached, follow <b>Part 11 – Email pay stubs from Gmail</b> in the setup guide, then paste the Client ID into <code>firebase-config.js</code>. Printing and PDFs already work.</p>`;
        return;
    }
    const connected = haveToken();
    const from = localStorage.getItem(FROM_KEY) || '';
    card.innerHTML = `<h3>✉️ Email pay stubs</h3>
        <div class="status-line"><span class="dot ${connected ? 'ok' : 'warn'}"></span>${connected ? 'Gmail connected for this session' : 'Ready. The first email asks Google for permission.'}</div>
        <label class="field"><span>Your Gmail address (picks the account for you)</span><input type="email" id="gmailFromInput" value="${h(from)}" placeholder="you@gmail.com"></label>
        <div class="btn-row" style="margin-top:10px">
            ${connected ? '<button type="button" class="btn" id="gmailDisconnect">Disconnect</button>' : '<button type="button" class="btn" id="gmailConnect">Connect Gmail</button>'}
            <button type="button" class="btn btn-primary" id="gmailTest">Send me a test email</button>
        </div>
        <p class="field-hint">Each email goes out from your Gmail with the pay stub as a PDF and is saved in your Sent folder. Google asks again about once an hour.</p>`;
    $('gmailFromInput').addEventListener('change', e => { const v = e.target.value.trim(); if (v) localStorage.setItem(FROM_KEY, v); else localStorage.removeItem(FROM_KEY); });
    const c = $('gmailConnect');
    if (c) c.addEventListener('click', () => requestToken().then(() => say('✅ Gmail connected.', 'success'), e => { if (e.message !== 'cancelled') say(e.message, 'error'); }));
    const d = $('gmailDisconnect');
    if (d) d.addEventListener('click', () => {
        try { if (gisReady() && G.token) google.accounts.oauth2.revoke(G.token, () => {}); } catch (e) { /* ignore */ }
        G.token = null; G.exp = 0; renderGmailCard(); say('Gmail disconnected on this device.', 'info');
    });
    $('gmailTest').addEventListener('click', () => {
        const to = ($('gmailFromInput').value || '').trim();
        if (!EMAIL_RE.test(to)) return say('Type your Gmail address first.', 'error');
        localStorage.setItem(FROM_KEY, to);
        requestToken().then(async () => {
            try {
                const sample = buildModel({ name: 'Test Employee', weekStartDate: mondayOf(ymd(new Date())), regularHours: 40, overtimeHours: 2, regularPay: 600, overtimePay: 45, bonus: 0, grossPay: 645, socialSecurityTax: 39.99, medicareTax: 9.35, deduction: 41.4, bonusTax: 0, totalDeductions: 90.74, netPay: 554.26, hourlyRates: [15], maritalStatus: 'Single', dependents: 0 }, []);
                sample.email = to;
                const doc = await buildPdf([sample]);
                await gmailSend({ to, toName: '', subject: 'Test: pay stub email works', html: emailBody(sample), pdfBytes: new Uint8Array(doc.output('arraybuffer')), fileName: 'PayStub-TEST.pdf' });
                say(`✅ Test email sent to ${to}. Check your inbox.`, 'success');
            } catch (e) { say(e.message, 'error'); }
        }, e => { if (e.message !== 'cancelled') say(e.message, 'error'); });
    });
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    wireStubsPage();
    renderGmailCard();
    if (gmailConfigured()) setTimeout(() => loadGis().catch(() => {}), 1500);   // ready before the first tap
    if (typeof window.initializeRoleBasedUI === 'function') {
        const orig = window.initializeRoleBasedUI;
        window.initializeRoleBasedUI = function () { const r = orig.apply(this, arguments); try { renderGmailCard(); } catch (e) { /* ignore */ } return r; };
    }
});

window.PayStubs = { openStub, closeStub, refreshPage: refreshStubsPage, printModels, downloadModels, emailModels, modelsFor, buildModel, stubHTML, buildPdf, renderGmailCard, ask, _gmail: G };
})();
