/* =====================================================================
   La Casa De Los Trucos - Payroll: EMPLOYEE PROFILES (PDF)
   ---------------------------------------------------------------------
   Employees page → "Employee profiles": every employee (active and
   inactive) as a tile; pick one or more and download a PDF with one
   page per employee: everything from Edit employee (full SSN, contact,
   filing status, direct deposit) plus their uploaded photos.
   No pay history. Optional "last 4 digits only" for copies that go to
   anyone other than the accountant.
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = v => String(v || '').replace(/\D/g, '');
const say = (m, t) => (typeof showToast === 'function' ? showToast(m, t) : alert(m));
const isActive = e => e.active !== false;
const fileSafe = s => String(s || '').normalize('NFD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
const niceDate = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const niceIso = s => s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

const C = { night: [36, 26, 40], plum: [62, 42, 70], pumpkin: [232, 137, 43], parchment: [246, 236, 217], ink: [36, 29, 37], muted: [108, 98, 112], line: [228, 221, 211], band: [247, 243, 238], green: [46, 122, 79], greenSoft: [226, 241, 231], wine: [142, 47, 67], wineSoft: [247, 227, 231] };

let picked = new Set();
let filter = 'all';
let search = '';
let thumbs = new Map();          // name -> first photo data URL (for the tiles)

/* ---------------------------------------------------------------------
   Data
   --------------------------------------------------------------------- */
const fullSsn = s => { const d = digits(s); return d.length === 9 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : String(s || ''); };
const maskSsn = s => { const d = digits(s); return d.length >= 4 ? `XXX-XX-${d.slice(-4)}` : ''; };
const maskNum = s => { const d = digits(s); return d ? '•'.repeat(Math.max(0, d.length - 4)) + d.slice(-4) : ''; };

async function photosOf(name) {
    const imgs = (await getAllFromStore('images')).filter(i => i.employeeName === name && i.imageData);
    const order = t => (t === 'image1' ? 0 : t === 'image2' ? 1 : 2);
    return imgs.sort((a, b) => order(a.imageType) - order(b.imageType)).map(i => i.imageData);
}
// Turn any picture into a JPEG jsPDF can use, no bigger than needed
function toJpeg(src, max = 900) {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
            const w = Math.max(1, Math.round(img.naturalWidth * k)), hh = Math.max(1, Math.round(img.naturalHeight * k));
            const c = document.createElement('canvas'); c.width = w; c.height = hh;
            const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, hh); x.drawImage(img, 0, 0, w, hh);
            resolve({ data: c.toDataURL('image/jpeg', 0.86), w, h: hh });
        };
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

/* ---------------------------------------------------------------------
   The PDF
   --------------------------------------------------------------------- */
function profileRows(emp, login, mask) {
    const dd = emp.directDeposit || {};
    const hasBank = digits(dd.routing).length === 9 && digits(dd.account).length >= 4;
    const vac = window.Vacation ? window.Vacation.policy() : null;
    const ssn = emp.ssn ? (mask ? maskSsn(emp.ssn) : fullSsn(emp.ssn)) : '';
    return {
        personal: [
            ['Full name', emp.name],
            ['Status', isActive(emp) ? 'Active' : 'Inactive'],
            ['Phone', emp.phone || ''],
            ['Program login', login ? (login.role === 'admin' ? 'Admin' : login.role === 'viewer' ? 'Viewer' : 'Employee') : 'No login'],
            ['Email', emp.email || '', true],
            ['Address', emp.address || '', true]
        ],
        tax: [
            ['Social Security number', ssn || 'Not on file'],
            ['Marital status (W-4)', emp.maritalStatus || ''],
            ['Dependents', emp.dependents != null && emp.dependents !== '' ? String(emp.dependents) : '0'],
            ['W-2 by email', emp.w2Consent && emp.w2Consent.date ? `Agreed ${niceDate(emp.w2Consent.date)}` : 'Not agreed (paper copy)'],
            ['Vacation hours a year', emp.vacationHours != null && emp.vacationHours !== '' ? `${emp.vacationHours} (set for this employee)` : (vac && vac.mode === 'fixed' ? `${vac.hoursPerYear} (company policy)` : vac && vac.mode === 'earned' ? `Earned: 1 h per ${vac.perHours} h worked` : '')]
        ],
        bank: [
            ['How paid', dd.method === 'direct' ? 'Direct deposit' : 'Paper check'],
            ['Bank', hasBank ? (dd.bank || '') : 'None on file'],
            ['Account type', hasBank ? (dd.type === 'savings' ? 'Savings' : 'Checking') : ''],
            ['Routing number', hasBank ? digits(dd.routing) : ''],
            ['Account number', hasBank ? (mask ? maskNum(dd.account) : digits(dd.account)) : ''],
            ['Bank details updated', hasBank && dd.updatedAt ? niceIso(dd.updatedAt) : '']
        ],
    };
}

// A titled box with the details in two columns (wide items take the full row)
function section(doc, x, y, w, title, rows) {
    rows = rows.filter(r => r[1] !== '' && r[1] != null);
    const pad = 12, gap = 14, lineH = 12, colW = (w - pad * 2 - gap) / 2;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
    // lay out
    const cells = [];
    let col = 0, rowY = 0, rowH = 0;
    rows.forEach(([k, v, wide]) => {
        const ww = wide ? w - pad * 2 : colW;
        const lines = doc.splitTextToSize(String(v), ww);
        const hh = 11 + lines.length * lineH + 8;
        if (wide && col === 1) { rowY += rowH; rowH = 0; col = 0; }
        cells.push({ k, lines, x: x + pad + (col ? colW + gap : 0), y: rowY });
        rowH = Math.max(rowH, hh);
        if (wide || col === 1) { rowY += rowH; rowH = 0; col = 0; } else col = 1;
    });
    rowY += rowH;
    const H = 22 + 12 + rowY;
    doc.setFillColor(255, 255, 255); doc.setDrawColor(...C.line); doc.setLineWidth(.9);
    doc.roundedRect(x, y, w, H, 7, 7, 'FD');
    doc.setFillColor(...C.band); doc.roundedRect(x, y, w, 22, 7, 7, 'F'); doc.rect(x, y + 12, w, 10, 'F');
    doc.setDrawColor(...C.line); doc.line(x, y + 22, x + w, y + 22);
    doc.setFillColor(...C.pumpkin); doc.rect(x, y + 6, 3, 10, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...C.plum); doc.text(title.toUpperCase(), x + pad, y + 14.5);
    cells.forEach(c => {
        const yy = y + 22 + 14 + c.y;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...C.muted); doc.text(c.k.toUpperCase(), c.x, yy);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...C.ink); doc.text(c.lines, c.x, yy + 12);
    });
    return y + H;
}

function photoFrame(doc, pic, x, y, w, hh, label) {
    doc.setFillColor(...C.band); doc.setDrawColor(...C.line); doc.setLineWidth(.9);
    doc.roundedRect(x, y, w, hh, 8, 8, 'FD');
    if (pic) {
        const k = Math.min((w - 12) / pic.w, (hh - 12) / pic.h);
        const iw = pic.w * k, ih = pic.h * k;
        doc.addImage(pic.data, 'JPEG', x + (w - iw) / 2, y + (hh - ih) / 2, iw, ih);
    } else {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...C.muted);
        doc.text('No photo', x + w / 2, y + hh / 2 + 3, { align: 'center' });
    }
    if (label) { doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...C.muted); doc.text(label.toUpperCase(), x + w / 2, y + hh + 11, { align: 'center' }); }
}

async function drawProfile(doc, emp, login, logo, mask) {
    const ps = window.PayStubs;
    const y0 = ps.pdfHeader(doc, logo, 'EMPLOYEE PROFILE', mask ? 'Numbers shortened to the last 4 digits' : 'CONFIDENTIAL - contains SSN and bank numbers', '', '');
    const L = 42, W = 528;
    // name band
    let y = y0;
    doc.setFillColor(...C.night); doc.roundedRect(L, y, W, 58, 8, 8, 'F');
    doc.setFont('times', 'normal'); doc.setFontSize(24); doc.setTextColor(255, 255, 255); doc.text(emp.name, L + 18, y + 26);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(239, 231, 238);
    const sub = [emp.maritalStatus ? `${emp.maritalStatus}, ${emp.dependents || 0} dependent${String(emp.dependents) === '1' ? '' : 's'}` : '', emp.phone || '', emp.email || ''].filter(Boolean).join('   |   ');
    doc.text(sub, L + 18, y + 44);
    const st = isActive(emp) ? ['ACTIVE', C.greenSoft, C.green] : ['INACTIVE', C.wineSoft, C.wine];
    doc.setFillColor(...st[1]); doc.roundedRect(L + W - 92, y + 18, 76, 22, 11, 11, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...st[2]); doc.text(st[0], L + W - 54, y + 32.5, { align: 'center' });
    y += 74;
    // photos (left) + sections (right)
    const pics = await Promise.all((await photosOf(emp.name)).slice(0, 2).map(p => toJpeg(p)));
    const PW = 170, PH = 200;
    photoFrame(doc, pics[0], L, y, PW, PH, 'Photo 1');
    photoFrame(doc, pics[1], L, y + PH + 24, PW, PH, 'Photo 2');
    const R = profileRows(emp, login, mask);
    const sx = L + PW + 16, sw = W - PW - 16;
    let yy = section(doc, sx, y, sw, 'Personal & contact', R.personal) + 12;
    yy = section(doc, sx, yy, sw, 'Tax information', R.tax) + 12;
    yy = section(doc, sx, yy, sw, 'Direct deposit', R.bank) + 12;
    // footer
    const fy = 752;
    doc.setDrawColor(...C.line); doc.setLineWidth(.8); doc.line(L, fy, L + W, fy);
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8); doc.setTextColor(...C.plum);
    doc.text(mask ? 'Prepared for internal use.' : 'Confidential: contains Social Security and bank account numbers. Share only with your accountant.', L, fy + 13);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...C.muted);
    doc.text(`Generated ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`, L + W, fy + 13, { align: 'right' });
}

async function buildPdf(names, mask) {
    const ps = window.PayStubs;
    const logo = await ps.logoDataUrl();
    const users = await getAllFromStore('users');
    const list = getEmployees();
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
    doc.setProperties({ title: names.length === 1 ? `Employee profile - ${names[0]}` : `Employee profiles (${names.length})`, author: 'La Casa De Los Trucos' });
    for (let i = 0; i < names.length; i++) {
        const emp = list.find(e => e.name === names[i]);
        if (!emp) continue;
        if (i) doc.addPage();
        await drawProfile(doc, emp, users.find(u => u.username === emp.name), logo, mask);
    }
    // page numbers
    const total = doc.getNumberOfPages();
    if (total > 1) for (let p = 1; p <= total; p++) {
        doc.setPage(p); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...C.muted);
        doc.text(`Page ${p} of ${total}`, 306, 778, { align: 'center' });
    }
    return doc;
}
async function download() {
    const names = [...picked];
    if (!names.length) return say('Pick at least one employee.', 'error');
    const btn = $('profPdf');
    btn.disabled = true;
    try {
        const doc = await buildPdf(names, $('profMask').checked);
        const stamp = new Date().toISOString().slice(0, 10);
        doc.save(names.length === 1 ? `Employee-profile-${fileSafe(names[0])}.pdf` : `Employee-profiles-${names.length}-${stamp}${$('profMask').checked ? '' : '-CONFIDENTIAL'}.pdf`);
        say(`✅ PDF ready: ${names.length} employee profile${names.length === 1 ? '' : 's'}.`, 'success');
    } catch (e) { console.error(e); say('Could not make the PDF: ' + (e.message || e), 'error'); }
    finally { btn.disabled = false; updateBar(); }
}
async function openPdf() {
    const names = [...picked];
    if (!names.length) return say('Pick at least one employee.', 'error');
    const w = window.open('', '_blank');
    try {
        const doc = await buildPdf(names, $('profMask').checked);
        const url = URL.createObjectURL(doc.output('blob'));
        if (w) w.location.href = url; else window.location.href = url;
    } catch (e) { if (w) w.close(); say('Could not make the PDF: ' + (e.message || e), 'error'); }
}

/* ---------------------------------------------------------------------
   The container on the Employees page
   --------------------------------------------------------------------- */
async function loadThumbs() {
    try {
        const imgs = await getAllFromStore('images');
        thumbs = new Map();
        imgs.sort((a, b) => (a.imageType === 'image1' ? -1 : 1)).forEach(i => { if (i.imageData && !thumbs.has(i.employeeName)) thumbs.set(i.employeeName, i.imageData); });
    } catch (e) { /* ignore */ }
}
function initials(n) { return String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join(''); }
function render() {
    const box = $('profList');
    if (!box) return;
    const list = getEmployees().slice().sort((a, b) => a.name.localeCompare(b.name));
    [...picked].forEach(n => { if (!list.some(e => e.name === n)) picked.delete(n); });
    const shown = list.filter(e => (filter === 'all' || (filter === 'active' ? isActive(e) : !isActive(e))) && (!search || e.name.toLowerCase().includes(search)));
    box.innerHTML = shown.map(e => {
        const t = thumbs.get(e.name);
        const dd = e.directDeposit || {};
        return `<button type="button" class="prof-tile ${picked.has(e.name) ? 'on' : ''} ${isActive(e) ? '' : 'inactive'}" data-name="${h(e.name)}" aria-pressed="${picked.has(e.name)}">
            <span class="prof-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></span>
            <span class="prof-photo">${t ? `<img src="${t}" alt="">` : `<span>${h(initials(e.name))}</span>`}</span>
            <span class="prof-info"><b>${h(e.name)}</b>
                <small>${isActive(e) ? '<span class="chip ok">Active</span>' : '<span class="chip">Inactive</span>'} ${dd.method === 'direct' ? '🏦' : '🧾'}</small>
                <small class="muted">${h(e.phone || e.email || '')}</small></span>
        </button>`;
    }).join('') || '<p class="muted">No employees match.</p>';
    const counts = { all: list.length, active: list.filter(isActive).length, inactive: list.filter(e => !isActive(e)).length };
    document.querySelectorAll('#profFilter button').forEach(b => { b.classList.toggle('on', b.dataset.f === filter); const c = b.querySelector('i'); if (c) c.textContent = counts[b.dataset.f]; });
    updateBar(shown);
}
function updateBar(shown) {
    shown = shown || [...document.querySelectorAll('#profList .prof-tile')].map(t => ({ name: t.dataset.name }));
    const c = picked.size;
    $('profCount').textContent = c ? `${c} selected` : 'None selected';
    const all = $('profAll');
    all.checked = shown.length > 0 && shown.every(e => picked.has(e.name));
    all.indeterminate = !all.checked && shown.some(e => picked.has(e.name));
    $('profPdf').disabled = !c; $('profOpen').disabled = !c;
}

document.addEventListener('DOMContentLoaded', () => {
    const list = $('profList');
    if (!list) return;
    list.addEventListener('click', e => {
        const t = e.target.closest('.prof-tile');
        if (!t) return;
        const n = t.dataset.name;
        if (picked.has(n)) picked.delete(n); else picked.add(n);
        t.classList.toggle('on', picked.has(n)); t.setAttribute('aria-pressed', picked.has(n));
        updateBar();
    });
    $('profAll').addEventListener('change', e => {
        document.querySelectorAll('#profList .prof-tile').forEach(t => { if (e.target.checked) picked.add(t.dataset.name); else picked.delete(t.dataset.name); });
        render();
    });
    $('profFilter').addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (b) { filter = b.dataset.f; render(); } });
    $('profSearch').addEventListener('input', e => { search = e.target.value.trim().toLowerCase(); render(); });
    $('profPdf').addEventListener('click', download);
    $('profOpen').addEventListener('click', openPdf);
    const refresh = async () => { if (typeof db !== 'undefined' && db) { await loadThumbs(); render(); } };
    const orig = window.refreshEmployeeDropdowns;
    if (typeof orig === 'function') window.refreshEmployeeDropdowns = function () { const r = orig.apply(this, arguments); setTimeout(refresh, 80); return r; };
    window.addEventListener('hashchange', () => { if (location.hash.startsWith('#/employees')) setTimeout(refresh, 80); });
    const first = () => { if (typeof db !== 'undefined' && db) refresh(); else setTimeout(first, 500); };
    first();
});

window.Profiles = { buildPdf, render };
})();
