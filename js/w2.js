/* =====================================================================
   La Casa De Los Trucos - Payroll: FORM W-2 (employee copies)
   ---------------------------------------------------------------------
   - Copies B and C for each employee (IRS Publication 1141 layout rules:
     boxes 1-6 upper right, boxes a, b, c, e, f, form title + year +
     "Department of the Treasury - Internal Revenue Service" + OMB number,
     copy legends, black on white, instructions for the employee)
   - Tax year = year the wages were PAID (paid the following Monday)
   - Email only to employees who agreed (IRS consent rules); everyone
     else gets the printed copies
   - "SSA W-2 Online worksheet": the numbers to type into the SSA's free
     W-2 Online site, which files Copy A (Copy A is not printed here)
   Loaded after paystubs.js.
   ===================================================================== */
(function () {
'use strict';

const P = () => window.PayStubs;
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const amt = v => r2(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = v => '$' + amt(v);
function day(s) { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function addDays(s, k) { const d = day(s); d.setDate(d.getDate() + k); return ymd(d); }
const nice = s => s ? day(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const say = (msg, type = 'info') => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));
const fileSafe = s => String(s || '').normalize('NFD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');

// Social Security wage base (box 3 limit), from the SSA
const WAGE_BASE = { 2024: 168600, 2025: 176100, 2026: 184500 };
const wageBase = y => WAGE_BASE[y] || WAGE_BASE[Math.max(...Object.keys(WAGE_BASE).map(Number))];

const EMPLOYER_KEY = 'w2.employer';
const DEFAULT_EMPLOYER = { name: 'LA CASA DE LOS TRUCOS, INC.', ein: '59-1536632', street: '', city: 'Miami', state: 'FL', zip: '' };
function employer() {
    return window.Shared ? window.Shared.get('employer', { ...DEFAULT_EMPLOYER }) : { ...DEFAULT_EMPLOYER };
}
const employerReady = e => !!(e.name && /^\d{2}-\d{7}$/.test(e.ein) && e.street && e.city && e.state && e.zip);
const CONTACT = { phone: '(305) 858-5029', email: 'lacasadelostrucos@hotmail.com' };

// Wages are paid the Monday after the week: the W-2 year is the year of that Monday
const payDate = r => addDays(r.weekStartDate, 7);
const taxYear = r => payDate(r).slice(0, 4);

function maskSsn(ssn) { const d = String(ssn || '').replace(/\D/g, ''); return d.length >= 4 ? `XXX-XX-${d.slice(-4)}` : ''; }
function fullSsn(ssn) { const d = String(ssn || '').replace(/\D/g, ''); return d.length === 9 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : String(ssn || ''); }

// W-2 deadline: January 31, moved to the next business day
function deadline(year) {
    const d = new Date(Number(year) + 1, 0, 31);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
    return ymd(d);
}

/* ---------------------------------------------------------------------
   The numbers
   --------------------------------------------------------------------- */
function buildW2(name, recs, year) {
    const emp = (typeof findEmployee === 'function' && findEmployee(name)) || {};
    const wages = recs.reduce((a, r) => a + n(r.grossPay), 0);
    const fed = recs.reduce((a, r) => a + n(r.deduction) + n(r.bonusTax), 0);
    const ss = recs.reduce((a, r) => a + n(r.socialSecurityTax), 0);
    const med = recs.reduce((a, r) => a + n(r.medicareTax), 0);
    const base = wageBase(Number(year));
    const dates = recs.map(payDate).sort();
    return {
        kind: 'w2', name, year: String(year), label: `${year}`, period: `${year}`,
        email: String(emp.email || '').trim(), address: emp.address || '',
        ssnMasked: maskSsn(emp.ssn), ssnFull: fullSsn(emp.ssn), hasSsn: String(emp.ssn || '').replace(/\D/g, '').length === 9,
        consent: emp.w2Consent || null,
        emailedAt: (emp.w2Sent || {})[year] || '', emailedTo: emp.email || '',
        weeks: recs.length, firstPay: dates[0] || '', lastPay: dates[dates.length - 1] || '',
        box1: r2(wages), box2: r2(fed), box3: r2(Math.min(wages, base)), box4: r2(ss), box5: r2(wages), box6: r2(med),
        overBase: wages > base, over200k: wages > 200000,
        er: employer(),
        fileName: `W-2-${year}-${fileSafe(name)}.pdf`
    };
}

async function w2sFor(year) {
    const all = (await getAllFromStore('employees')).filter(r => r && r.name && r.weekStartDate && taxYear(r) === String(year));
    const by = new Map();
    all.forEach(r => { if (!by.has(r.name)) by.set(r.name, []); by.get(r.name).push(r); });
    return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([nm, rs]) => buildW2(nm, rs, year));
}

/* ---------------------------------------------------------------------
   The form on screen / printed
   --------------------------------------------------------------------- */
const COPY = {
    B: "Copy B, To Be Filed With Employee's FEDERAL Tax Return.",
    C: "Copy C, For EMPLOYEE'S RECORDS."
};
const NOTE_B = 'This information is being furnished to the Internal Revenue Service.';
const NOTE_C = 'This information is being furnished to the Internal Revenue Service. If you are required to file a tax return, a negligence penalty or other sanction may be imposed on you if this income is taxable and you fail to report it.';

function erLines(e) { return [e.name, e.street, `${e.city}${e.city ? ', ' : ''}${e.state} ${e.zip}`.trim()].filter(Boolean); }

function formHTML(m, copy) {
    const box = (num, label, val, key) => `<div class="bx num${key ? ' key' : ''}"><span class="lb"><i>${num}</i> ${label}</span><b>${amt(val)}</b></div>`;
    return `<section class="w2form ${copy === 'B' ? 'copyB' : ''}">
        <div class="w2-grid">
            <div class="w2-left">
                <div class="bx"><span class="lb"><i>a</i> Employee's social security number</span><b>${h(m.ssnMasked || '—')}</b></div>
                <div class="bx"><span class="lb"><i>b</i> Employer identification number (EIN)</span><b>${h(m.er.ein)}</b></div>
                <div class="bx tall"><span class="lb"><i>c</i> Employer's name, address, and ZIP code</span><b>${erLines(m.er).map(h).join('<br>')}</b></div>
                <div class="bx"><span class="lb"><i>e</i> Employee's name</span><b>${h(m.name)}</b></div>
                <div class="bx tall"><span class="lb"><i>f</i> Employee's address and ZIP code</span><b>${h(m.address || '—')}</b></div>
            </div>
            <div class="w2-right">
                <div class="pair">${box(1, 'Wages, tips, other compensation', m.box1, copy === 'B')}${box(2, 'Federal income tax withheld', m.box2, copy === 'B')}</div>
                <div class="pair">${box(3, 'Social security wages', m.box3)}${box(4, 'Social security tax withheld', m.box4)}</div>
                <div class="pair">${box(5, 'Medicare wages and tips', m.box5)}${box(6, 'Medicare tax withheld', m.box6)}</div>
                <p class="w2-note">${copy === 'B' ? NOTE_B : NOTE_C}</p>
                <p class="w2-small">Boxes 7–20 do not apply and are not shown (no tips, benefits or state income tax; Florida has no state income tax).</p>
            </div>
        </div>
        <div class="w2-foot">
            <span class="w2-title"><b>Form W-2</b> Wage and Tax Statement</span>
            <span class="w2-year">${h(m.year)}</span>
            <span class="w2-dept">Department of the Treasury—Internal Revenue Service<br>OMB No. 1545-0029</span>
        </div>
        <div class="w2-copy">${COPY[copy]}</div>
    </section>`;
}

function instructions(m) {
    return [
        ['Notice to employee', `Keep Copy C for your records. File Copy B with your federal income tax return if you are required to file one. If your name, social security number (SSN) or address is wrong, tell your employer (${CONTACT.phone}, ${CONTACT.email}) so a corrected Form W-2c can be issued. Make sure your name and SSN match your social security card.`],
        ['Earned income credit (EIC)', m.box2 <= 0
            ? 'No federal income tax was withheld from your pay. You may still be able to get a refund of the earned income credit (EIC) if you qualify, but you must file a tax return to get it, even if you do not otherwise have to file. See IRS Notice 797 or visit IRS.gov/EITC.'
            : 'You may be able to claim the earned income credit (EIC) for this year if your income was below a certain amount. You must file a tax return to claim it, even if you do not otherwise have to file. See IRS Notice 797 or visit IRS.gov/EITC.'],
        ['Box 1', 'Your total taxable wages for the year, including bonuses and vacation pay. Report this amount on your tax return as wages.'],
        ['Box 2', 'Federal income tax withheld from your pay, including tax withheld from bonuses. Claim it as tax already paid on your tax return.'],
        ['Boxes 3 and 4', `Wages subject to social security tax (up to the ${m.year} limit of $${wageBase(Number(m.year)).toLocaleString('en-US')}) and the social security tax withheld (6.2%).`],
        ['Boxes 5 and 6', 'Wages subject to Medicare tax and the Medicare tax withheld (1.45%). If your wages are over $200,000, additional Medicare tax may apply on your tax return.'],
        ['Your social security record', 'The SSA uses these wages to figure your future benefits. You can check your earnings record at ssa.gov/myaccount.'],
        ['State income tax', 'Florida has no state income tax, so no state or local copy is needed.'],
        ['Aviso al empleado (español)', 'Guarde la Copia C para sus registros. Presente la Copia B con su declaración federal de impuestos si está obligado a presentarla. Si su nombre, número de seguro social o dirección están incorrectos, avísenos para emitir un Formulario W-2c corregido. Casilla 1: salarios del año (incluye bonos y vacaciones). Casilla 2: impuesto federal retenido. Casillas 3–6: salarios y retenciones de seguro social y Medicare.']
    ];
}

function w2HTML(m) {
    const ins = instructions(m).map(([t, p]) => `<h5>${h(t)}</h5><p>${h(p)}</p>`).join('');
    return `<article class="w2-doc">
        <div class="w2-page">${formHTML(m, 'B')}<div class="w2-cut">cut here · corte aquí</div>${formHTML(m, 'C')}</div>
        <div class="w2-page w2-instr"><h4>Instructions for Employee — Form W-2 (${h(m.year)}), Copies B and C</h4>${ins}</div>
    </article>`;
}

/* ---------------------------------------------------------------------
   PDF (black on white, two copies per letter page + instructions page)
   --------------------------------------------------------------------- */
function drawForm(doc, m, copy, top) {
    const L = 36, W = 540, colW = 270, H = 262;
    const lb = (t, x, y, w) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(0, 0, 0); doc.text(doc.splitTextToSize(t, w), x, y); };
    const ltr = (t, x, y) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.text(t, x, y); };
    doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.7);
    doc.rect(L, top, W, H);
    // left column: a, b, c, e, f
    const rows = [['a', "Employee's social security number", m.ssnMasked || '-', 34], ['b', 'Employer identification number (EIN)', m.er.ein, 34],
        ['c', "Employer's name, address, and ZIP code", erLines(m.er), 80], ['e', "Employee's name", m.name, 34], ['f', "Employee's address and ZIP code", m.address || '-', 80]];
    let y = top;
    rows.forEach(([k, t, v, hh], i) => {
        if (i) doc.line(L, y, L + colW, y);
        ltr(k, L + 4, y + 9); lb(t, L + 14, y + 9, colW - 20);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
        const lines = Array.isArray(v) ? v : doc.splitTextToSize(String(v), colW - 20);
        doc.text(lines.slice(0, 4), L + 14, y + 22);
        y += hh;
    });
    doc.line(L + colW, top, L + colW, top + H);
    // right column: boxes 1-6
    const bw = colW / 2, bh = 44, x0 = L + colW;
    const boxes = [[1, 'Wages, tips, other compensation', m.box1], [2, 'Federal income tax withheld', m.box2], [3, 'Social security wages', m.box3],
        [4, 'Social security tax withheld', m.box4], [5, 'Medicare wages and tips', m.box5], [6, 'Medicare tax withheld', m.box6]];
    boxes.forEach(([k, t, v], i) => {
        const bx = x0 + (i % 2) * bw, by = top + Math.floor(i / 2) * bh;
        doc.setLineWidth(0.7); doc.rect(bx, by, bw, bh);
        ltr(String(k), bx + 4, by + 9); lb(t, bx + 13, by + 9, bw - 18);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.text(amt(v), bx + bw - 6, by + 36, { align: 'right' });
    });
    if (copy === 'B') { doc.setLineWidth(2); doc.rect(x0 + 1, top + 1, bw - 2, bh - 2); doc.rect(x0 + bw + 1, top + 1, bw - 2, bh - 2); }
    doc.setLineWidth(0.7);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    doc.text(doc.splitTextToSize(copy === 'B' ? NOTE_B : NOTE_C, colW - 16), x0 + 8, top + 3 * bh + 16);
    doc.setFontSize(6.5); doc.setTextColor(70, 70, 70);
    doc.text(doc.splitTextToSize('Boxes 7-20 do not apply and are not shown (no tips, benefits or state income tax; Florida has no state income tax).', colW - 16), x0 + 8, top + H - 18);
    doc.setTextColor(0, 0, 0);
    // title, year, department, OMB number (together, under the form)
    const fy = top + H + 22;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text('Form W-2', L, fy);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.text('Wage and Tax Statement', L + 66, fy);
    doc.setFont('courier', 'bold'); doc.setFontSize(24); doc.text(m.year, L + W / 2, fy + 2, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    doc.text('Department of the Treasury - Internal Revenue Service', L + W, fy - 6, { align: 'right' });
    doc.text('OMB No. 1545-0029', L + W, fy + 4, { align: 'right' });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(COPY[copy], L, fy + 18);
}

function drawW2(doc, m) {
    drawForm(doc, m, 'B', 36);
    doc.setLineDashPattern([3, 3], 0); doc.setDrawColor(120, 120, 120); doc.line(36, 396, 576, 396); doc.setLineDashPattern([], 0);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(120, 120, 120); doc.text('cut here  |  corte aqui', 306, 393, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    drawForm(doc, m, 'C', 410);
    // instructions
    doc.addPage();
    let y = 54;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text(`Instructions for Employee - Form W-2 (${m.year}), Copies B and C`, 42, y);
    y += 22;
    instructions(m).forEach(([t, p]) => {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(t.replace('—', '-'), 42, y); y += 13;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
        const lines = doc.splitTextToSize(p.replace(/[–—]/g, '-'), 528);
        doc.text(lines, 42, y); y += lines.length * 12 + 10;
    });
}

/* ---------------------------------------------------------------------
   Email (only with consent)
   --------------------------------------------------------------------- */
function canEmail(m) {
    if (!m.consent || !m.consent.date) return 'has not agreed to get the W-2 by email; print it instead';
    return true;
}
function w2Body(m) {
    const first = String(m.name).split(' ')[0];
    return `<div style="font-family:Arial,Helvetica,sans-serif;color:#241D25;max-width:560px;font-size:15px;line-height:1.5">
<p>Hola ${h(first)},</p>
<p>Your <b>Form W-2 (Wage and Tax Statement) for ${h(m.year)}</b> is attached as a PDF, as you agreed on ${h(nice(m.consent.date))}. Please print it: Copy B is for your federal tax return and Copy C is for your records. Instructions are on page 2.<br>
<span style="color:#6C6270">Su <b>Formulario W-2 de ${h(m.year)}</b> está adjunto en PDF. Imprímalo: la Copia B es para su declaración federal y la Copia C para sus registros.</span></p>
<table style="border-collapse:collapse;margin:14px 0;min-width:300px">
<tr><td style="padding:5px 12px 5px 0;color:#6C6270">Box 1 · Wages</td><td style="padding:5px 0;text-align:right">${money(m.box1)}</td></tr>
<tr><td style="padding:5px 12px 5px 0;color:#6C6270">Box 2 · Federal tax withheld</td><td style="padding:5px 0;text-align:right">${money(m.box2)}</td></tr>
</table>
<p style="font-size:13px;color:#6C6270">You can ask for a paper copy at any time, and you can withdraw your consent to electronic delivery by replying to this email or writing to us. Puede pedir una copia en papel en cualquier momento.</p>
<p style="color:#6C6270;font-size:13px">${h(m.er.name)} · ${h(CONTACT.phone)} · ${h(CONTACT.email)}</p>
</div>`;
}
async function onEmailed(m, to) {
    const list = getEmployees();
    const e = list.find(x => x.name === m.name);
    if (!e) return;
    e.w2Sent = { ...(e.w2Sent || {}), [m.year]: new Date().toISOString() };
    saveEmployees(list);
    m.emailedAt = e.w2Sent[m.year];
}

function register() {
    P().registerKind('w2', {
        html: w2HTML,
        draw: (doc, m) => drawW2(doc, m),
        title: 'W-2',
        heading: m => `Form W-2 ${m.year}`,
        subject: m => `Form W-2 ${m.year} / Formulario W-2 ${m.year} - ${m.er.name}`,
        body: w2Body,
        canEmail,
        onEmailed,
        bundleName: ms => ms.length === 1 ? ms[0].fileName : `W-2-${ms[0].year}-employee-copies.pdf`,
        notes: m => [
            m.consent && m.consent.date ? `<span class="chip ok">Agreed to email delivery on ${h(nice(m.consent.date))}</span>` : '<span class="chip">No email consent: print and hand it out</span>',
            m.emailedAt ? `<span class="chip ok">Emailed ${h(nice(ymd(new Date(m.emailedAt))))}</span>` : '',
            !m.hasSsn ? '<span class="chip warn">No full SSN on file for this employee</span>' : '',
            !employerReady(m.er) ? '<span class="chip warn">Employer address missing: fill in Employer details</span>' : ''
        ].filter(Boolean)
    });
}

/* ---------------------------------------------------------------------
   Consent: the IRS notice, sent by email with a sample PDF
   --------------------------------------------------------------------- */
function consentBody(name, year, er) {
    const first = String(name).split(' ')[0];
    const li = a => `<ol style="padding-left:20px;margin:8px 0">${a.map(x => `<li style="margin:4px 0">${x}</li>`).join('')}</ol>`;
    const en = [
        'If you do not agree, you will receive your Form W-2 on paper, as always.',
        `Your consent covers every Form W-2 (and any corrected Form W-2c) we issue to you, starting with tax year ${h(year)}, until you withdraw it.`,
        `You can ask for a paper copy at any time by contacting us (${h(CONTACT.phone)}, ${h(CONTACT.email)}). Asking for a paper copy does not withdraw your consent.`,
        'You can withdraw your consent at any time by email or in writing to us. We will confirm the withdrawal in writing and tell you the date it takes effect. Withdrawing does not apply to W-2s we already sent.',
        'We will stop sending your W-2 by email if you withdraw your consent, if your email stops working, or if we stop offering electronic delivery; you will then get it on paper. If your job with us ends, you will keep getting your W-2 by email unless you ask for paper.',
        'Please tell us right away if your email address or mailing address changes. We will tell you if our contact information changes.',
        'You need a phone or computer with internet and email, and a program that opens PDF files (built into most phones and computers, or the free Adobe Acrobat Reader). A printer is needed if you want a paper copy.',
        'You may need to print your W-2 and attach it to your federal, state or local tax return.'
    ];
    const es = [
        'Si no acepta, recibirá su Formulario W-2 en papel, como siempre.',
        `Su consentimiento cubre todos los Formularios W-2 (y W-2c corregidos) que le emitamos, a partir del año fiscal ${h(year)}, hasta que lo retire.`,
        'Puede pedir una copia en papel en cualquier momento. Pedir una copia en papel no retira su consentimiento.',
        'Puede retirar su consentimiento en cualquier momento por correo electrónico o por escrito. Le confirmaremos por escrito la fecha en que entra en vigor. No aplica a los W-2 ya enviados.',
        'Dejaremos de enviarlo por correo electrónico si retira su consentimiento, si su correo deja de funcionar o si dejamos de ofrecer este servicio; entonces lo recibirá en papel. Si deja de trabajar con nosotros, lo seguirá recibiendo por correo electrónico salvo que pida papel.',
        'Avísenos de inmediato si cambia su correo electrónico o su dirección. Le avisaremos si cambian nuestros datos de contacto.',
        'Necesita un teléfono o computadora con internet y correo electrónico, y un programa que abra archivos PDF. Necesita una impresora si quiere una copia en papel.',
        'Es posible que deba imprimir su W-2 y adjuntarlo a su declaración de impuestos.'
    ];
    return `<div style="font-family:Arial,Helvetica,sans-serif;color:#241D25;max-width:600px;font-size:14.5px;line-height:1.5">
<p>Hola ${h(first)},</p>
<p>We would like to send your <b>Form W-2 (Wage and Tax Statement)</b> to you by email as a PDF file, instead of on paper. The IRS requires your consent first, and requires us to tell you the following:</p>
${li(en)}
<p style="background:#F6ECD9;padding:10px 12px;border-radius:6px"><b>To agree:</b> open the attached sample PDF to make sure you can read it, then reply to this email with:<br><b>"I agree to receive my Form W-2 electronically."</b></p>
<hr style="border:0;border-top:1px solid #ddd;margin:18px 0">
<p>Nos gustaría enviarle su <b>Formulario W-2</b> por correo electrónico en PDF, en lugar de en papel. El IRS requiere primero su consentimiento y que le informemos lo siguiente:</p>
${li(es)}
<p style="background:#F6ECD9;padding:10px 12px;border-radius:6px"><b>Para aceptar:</b> abra el PDF de muestra adjunto para confirmar que puede leerlo y responda a este correo con:<br><b>"Acepto recibir mi Formulario W-2 electrónicamente."</b></p>
<p style="color:#6C6270;font-size:13px">${h(er.name)} · ${h(CONTACT.phone)} · ${h(CONTACT.email)}</p>
</div>`;
}

async function samplePdfBytes(year) {
    const sample = { ...buildW2('SAMPLE EMPLOYEE', [], year), ssnMasked: 'XXX-XX-0000', address: '123 Sample St, Miami, FL 33100', box1: 1234.56, box2: 12.34, box3: 1234.56, box4: 76.54, box5: 1234.56, box6: 17.90 };
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
    drawForm(doc, sample, 'C', 120);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(30); doc.setTextColor(200, 40, 40);
    doc.text('SAMPLE - NOT A TAX FORM', 306, 80, { align: 'center' });
    doc.setFontSize(12); doc.setTextColor(0, 0, 0);
    doc.text('If you can read this page, you can open your W-2 PDF.', 306, 480, { align: 'center' });
    doc.text('Si puede leer esta pagina, puede abrir su W-2 en PDF.', 306, 498, { align: 'center' });
    return new Uint8Array(doc.output('arraybuffer'));
}

async function askConsent(names, year) {
    const ps = P();
    const list = getEmployees();
    const targets = names.map(nm => list.find(e => e.name === nm)).filter(e => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e.email || '').trim()));
    const skipped = names.filter(nm => !targets.some(t => t.name === nm));
    if (!targets.length) return say('None of the selected employees has an email address.', 'error');
    if (!ps.gmailConfigured()) return say('Email is not set up yet (Settings → Email pay stubs).', 'error');
    let tokenP = null;
    const v = await ps.ask({
        title: `Ask ${targets.length} employee${targets.length === 1 ? '' : 's'} to agree?`,
        html: `Each one gets the IRS consent notice (English and Spanish) and a sample PDF, and is asked to reply "I agree".<br><br>${h(targets.map(t => t.name).join(', '))}${skipped.length ? `<p class="field-hint">No email address, skipped: ${h(skipped.join(', '))}</p>` : ''}<p class="field-hint">When someone replies "I agree", come back here and press <b>Mark agreed</b> for them.</p>`,
        buttons: [['cancel', 'Cancel'], ['send', 'Send']],
        onClick: x => { if (x === 'send') tokenP = ps.requestToken(); }
    });
    if (v !== 'send') return;
    try { await tokenP; } catch (e) { if (e.message !== 'cancelled') say(e.message, 'error'); return; }
    const er = employer();
    const pdfBytes = await samplePdfBytes(year);
    let sent = 0; const failed = [];
    for (const t of targets) {
        try {
            await ps.gmailSend({ to: t.email.trim(), toName: t.name, subject: `Your consent: Form W-2 by email / Su consentimiento: W-2 por correo - ${er.name}`, html: consentBody(t.name, year, er), pdfBytes, fileName: 'Sample-W-2-check-you-can-open-it.pdf' });
            sent++;
            t.w2ConsentAsked = new Date().toISOString();
        } catch (e) { failed.push(`${t.name}: ${e.message}`); }
    }
    saveEmployees(list);
    refresh();
    if (failed.length) ps.ask({ title: `Sent ${sent}, ${failed.length} not sent`, html: `<ul class="steps">${failed.map(f => `<li>${h(f)}</li>`).join('')}</ul>`, buttons: [['ok', 'OK']] });
    else say(`✅ Consent request sent to ${sent} employee${sent === 1 ? '' : 's'}.`, 'success');
}

async function markConsent(name) {
    const ps = P();
    const list = getEmployees();
    const e = list.find(x => x.name === name);
    if (!e) return;
    const has = e.w2Consent && e.w2Consent.date;
    const box = document.createElement('div');
    const today = ymd(new Date());
    const v = await ps.ask({
        title: has ? `${name}: email consent` : `${name} agreed?`,
        html: has
            ? `Agreed on <b>${h(nice(e.w2Consent.date))}</b> (${h(e.w2Consent.how || 'email reply')}).<br><br>If ${h(name.split(' ')[0])} withdrew consent, press <b>Withdraw</b>. Send them a written confirmation with the date it takes effect.`
            : `Only mark this after ${h(name.split(' ')[0])} replied "I agree" (or signed a paper consent) after getting the notice.<br><br><label class="field"><span>Date they agreed</span><input type="date" id="w2ConsentDate" value="${today}" max="${today}"></label>`,
        buttons: has ? [['cancel', 'Close'], ['withdraw', 'Withdraw consent']] : [['cancel', 'Cancel'], ['ok', 'Mark agreed']],
        onClick: x => { const i = document.getElementById('w2ConsentDate'); if (i) box.dataset.date = i.value; }
    });
    if (v === 'ok') e.w2Consent = { date: box.dataset.date || today, how: 'email reply', recorded: new Date().toISOString() };
    else if (v === 'withdraw') { e.w2ConsentWithdrawn = { date: today, previous: e.w2Consent }; e.w2Consent = null; }
    else return;
    saveEmployees(list);
    refresh();
    say(v === 'ok' ? `${name}: consent recorded.` : `${name}: consent withdrawn. Their W-2 will be printed.`, 'success');
}

/* ---------------------------------------------------------------------
   SSA W-2 Online worksheet (confidential: full SSNs)
   --------------------------------------------------------------------- */
async function worksheet(models) {
    const ps = P();
    if (!models.length) return;
    const er = employer();
    const year = models[0].year;
    const t = k => r2(models.reduce((a, m) => a + n(m[k]), 0));
    const logo = await ps.logoDataUrl();
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'letter', compress: true });
    const st = { y: ps.pdfHeader(doc, logo, `W-2 ONLINE WORKSHEET ${year}`, 'CONFIDENTIAL - contains full SSNs', 'W-3 BOX 1 WAGES', money(t('box1'))) };
    ps.pdfPairs(doc, st,
        [['EMPLOYER (BOX C)', erLines(er).join(', ')], ['EIN (BOX B)', er.ein]],
        [['TAX YEAR', year], ['FORMS W-2', String(models.length)], ['FILE BY', nice(deadline(year))]]);
    ps.pdfTable(doc, st,
        [{ t: 'Employee', w: .2 }, { t: 'SSN', w: .12 }, { t: 'Box 1', w: .115, r: 1 }, { t: 'Box 2', w: .1, r: 1 }, { t: 'Box 3', w: .12, r: 1 }, { t: 'Box 4', w: .11, r: 1 }, { t: 'Box 5', w: .12, r: 1 }, { t: 'Box 6', w: .115, r: 1 }],
        models.map(m => [m.name, m.ssnFull || 'MISSING', amt(m.box1), amt(m.box2), amt(m.box3), amt(m.box4), amt(m.box5), amt(m.box6)]),
        ['W-3 totals', '', amt(t('box1')), amt(t('box2')), amt(t('box3')), amt(t('box4')), amt(t('box5')), amt(t('box6'))],
        { fontSize: 8.5 });
    ps.pdfTable(doc, st, [{ t: 'Employee', w: .3 }, { t: 'Address (box f)', w: .7 }], models.map(m => [m.name, m.address || 'MISSING']), null, { fontSize: 8.5 });
    ps.pdfTable(doc, st, [{ t: 'Type into SSA W-2 Online (ssa.gov/bso)', w: 1 }], [
        ['W-3 Kind of Payer: 941.  Kind of Employer: None apply (for-profit corporation).'],
        ['Boxes 7-20: leave blank (no tips, benefits; Florida has no state income tax).'],
        ['Check each SSN and name against the social security card before submitting.'],
        ['Keep this sheet private: shred it or store it safely after filing.']
    ], null, { fontSize: 9 });
    ps.pdfFooter(doc, st, ['Prepared with La Casa Payroll. Have your accountant review before filing.', 'Copy A is filed electronically through SSA W-2 Online, not printed here.']);
    // page 2: how to file Copy A
    doc.addPage();
    let y = 54;
    const head = t => { if (y > 700) { doc.addPage(); y = 54; } doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(36, 26, 40); doc.text(t, 42, y); y += 16; };
    const steps = list => list.forEach((t, i) => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(36, 29, 37);
        const lines = doc.splitTextToSize(t, 506);
        if (y + lines.length * 12 > 750) { doc.addPage(); y = 54; }
        doc.setFont('helvetica', 'bold'); doc.text(`${i + 1}.`, 46, y);
        doc.setFont('helvetica', 'normal'); doc.text(lines, 62, y); y += lines.length * 12 + 4;
    });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(36, 26, 40);
    doc.text(`How to file Copy A and Form W-3 for ${year}`, 42, y); y += 16;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(108, 98, 112);
    doc.text(doc.splitTextToSize(`Deadline: ${nice(deadline(year))}. Copy A goes to the Social Security Administration (SSA) with Form W-3 (the totals). File online (free, recommended) or on official red paper forms.`, 528), 42, y); y += 30;
    head('Online: SSA W-2 Online. One-time registration (allow 15-20 days for the mailed code)');
    steps([
        'Go to www.ssa.gov/bso. In the Employers section choose Sign in / Create account to Electronic Wage Reporting.',
        'Sign in or create an account with Login.gov or ID.me and verify your identity.',
        'Accept the terms, then choose "Register as REO with Your Organization/EIN". Enter EIN ' + er.ein + ', business name and type, work email, the mailing address the IRS has for the EIN, and the business phone.',
        'Wait for the registration code letter (15-20 days). Sign in, choose "Complete Registration" and enter the code.'
    ]);
    y += 6; head('Online: each year');
    steps([
        'Sign in at www.ssa.gov/bso, choose Report Wages, then Forms W-2/W-3 Online. Start a new report for tax year ' + year + '.',
        'Employer: EIN, name and address as on page 1. Kind of Payer: 941. Kind of Employer: None apply. Third-party sick pay: no.',
        'One W-2 per employee: SSN, name exactly as on the Social Security card, address, and boxes 1-6 from the table on page 1. Leave boxes 7-20 blank.',
        'Check that the W-3 totals the site shows match the "W-3 totals" row on page 1.',
        'Submit. Save or print the confirmation with the Wage File ID (WFID) and download the PDF copies.',
        'A few days later, check Submission Status in BSO to make sure it was accepted. Mistakes are fixed with W-2c Online.'
    ]);
    y += 6; head('Or on paper (fewer than 10 information returns a year only)');
    steps([
        'Do not print Copy A from this app or from irs.gov. It must be the official scannable red-ink form; filing a printed copy can bring a penalty.',
        'Order a Form W-2 packet for each employee (plus a spare) and one Form W-3 from irs.gov/orderforms or 1-800-829-3676, or buy an official kit at an office-supply store.',
        'Type or use black ink, no corrections. Copy A: a = SSN, b = EIN, c = employer name/address, e/f = employee name/address, boxes 1-6 from page 1. No dollar signs.',
        'Form W-3: the W-3 totals row; Kind of Payer 941; Kind of Employer None apply; box c = number of W-2s. Sign and date it.',
        'Mail all Copy A pages with the W-3, flat and unstapled, to the SSA address in the IRS General Instructions for Forms W-2 and W-3. Keep proof of mailing.'
    ]);
    y += 6; head('Help');
    steps(['SSA employer help: 1-800-772-6270, Monday-Friday 7:00 am-5:30 pm Eastern, employerinfo@ssa.gov.', 'Keep this worksheet and your copies for at least 4 years. It contains full SSNs: store it safely.']);
    doc.save(`W-2-Online-worksheet-${year}-CONFIDENTIAL.pdf`);
}

/* ---------------------------------------------------------------------
   The W-2 page
   --------------------------------------------------------------------- */
let shown = [];
const picked = new Set();

function pageOn() { const p = $('page-taxes'), w = $('page-w2'); return !!(p && p.classList.contains('on') && w && !w.hidden); }

async function refresh(force) {
    if (!force && !pageOn()) return;
    if (!db) return;
    if (!isAdmin()) { $('w2Body').innerHTML = '<tr><td colspan="9" class="empty">Only an admin can see W-2 forms.</td></tr>'; return; }
    renderEmployer();
    const all = (await getAllFromStore('employees')).filter(r => r && r.name && r.weekStartDate);
    const years = [...new Set(all.map(taxYear))].sort().reverse();
    const sel = $('w2Year');
    const prev = sel.value;
    const thisYear = String(new Date().getFullYear());
    if (!years.includes(thisYear)) years.unshift(thisYear);
    sel.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    sel.value = years.includes(prev) ? prev : thisYear;
    const year = sel.value;
    shown = await w2sFor(year);
    [...picked].forEach(k => { if (!shown.some(m => m.name === k)) picked.delete(k); });
    const dates = shown.flatMap(m => [m.firstPay, m.lastPay]).filter(Boolean).sort();
    if ($('w2DeadlineText')) $('w2DeadlineText').textContent = nice(deadline(year));
    $('w2Info').innerHTML = shown.length
        ? `Pay dates ${h(nice(dates[0]))} – ${h(nice(dates[dates.length - 1]))} (each week is paid the following Monday). Give employees their W-2 and file with the SSA by <b>${h(nice(deadline(year)))}</b>.`
        : `No wages paid in ${h(year)}.`;
    const body = $('w2Body');
    if (!shown.length) body.innerHTML = `<tr><td colspan="10" class="empty">No wages paid in ${h(year)}.</td></tr>`;
    else body.innerHTML = shown.map(m => {
        const consent = m.consent && m.consent.date
            ? `<button type="button" class="linkish ok" data-consent="${h(m.name)}">✓ Agreed ${h(nice(m.consent.date))}</button>`
            : `<button type="button" class="linkish" data-consent="${h(m.name)}">${(findEmployee(m.name) || {}).w2ConsentAsked ? 'Asked · Mark agreed' : 'Mark agreed'}</button>`;
        const sent = m.emailedAt ? `<span class="sent">✓ ${h(nice(ymd(new Date(m.emailedAt))))}</span>` : '<span class="noemail">—</span>';
        return `<tr class="clickable" data-key="${h(m.name)}">
            <td class="w-check"><input type="checkbox" data-pick="${h(m.name)}" ${picked.has(m.name) ? 'checked' : ''} aria-label="Select ${h(m.name)}"></td>
            <td><b>${h(m.name)}</b>${!m.hasSsn ? ' <span class="chip warn">SSN?</span>' : ''}${m.overBase ? ' <span class="chip">SS limit</span>' : ''}</td>
            <td>${h(m.ssnMasked || '—')}</td>
            <td class="num">${money(m.box1)}</td><td class="num">${money(m.box2)}</td><td class="num">${money(m.box4)}</td><td class="num">${money(m.box6)}</td>
            <td>${m.email ? consent : '<span class="noemail">No email</span>'}</td>
            <td>${sent}</td>
            <td class="num"><button type="button" class="btn btn-sm">View</button></td>
        </tr>`;
    }).join('') + (shown.length > 1 ? `<tr class="total-row"><td></td><td>Total (W-3)</td><td></td>${['box1', 'box2', 'box4', 'box6'].map(k => `<td class="num">${money(shown.reduce((a, m) => a + m[k], 0))}</td>`).join('')}<td></td><td></td><td></td></tr>` : '');
    updateBulk();
}

function updateBulk() {
    const c = picked.size;
    $('w2Count').textContent = c ? `${c} selected` : (shown.length ? `Select all (${shown.length})` : 'Select all');
    $('w2All').checked = !!shown.length && c === shown.length;
    $('w2All').indeterminate = c > 0 && c < shown.length;
    ['w2Print', 'w2Pdf', 'w2Email', 'w2Ask', 'w2Sheet'].forEach(id => { $(id).disabled = !c; });
}
const pickedModels = () => shown.filter(m => picked.has(m.name));

function guardEmployer() {
    const e = employer();
    if (employerReady(e)) return true;
    location.hash = '#/settings/business';
    say('Fill in the employer address first (Box c).', 'error');
    return false;
}

function renderEmployer() {
    const e = employer();
    ['name', 'ein', 'street', 'city', 'state', 'zip'].forEach(k => { const i = $('w2Er_' + k); if (i && document.activeElement !== i) i.value = e[k] || ''; });
    const tx = window.Shared ? window.Shared.get('tax', { deposit: 'monthly', rtAccount: '', rtRate: 2.7 }) : {};
    if ($('txDeposit') && document.activeElement !== $('txDeposit')) $('txDeposit').value = tx.deposit || 'monthly';
    if ($('txRtAccount') && document.activeElement !== $('txRtAccount')) $('txRtAccount').value = tx.rtAccount || '';
    if ($('txRtRate') && document.activeElement !== $('txRtRate')) $('txRtRate').value = tx.rtRate != null ? tx.rtRate : 2.7;
    const ok = employerReady(e);
    const chip = ok ? '<span class="chip ok">Complete</span>' : '<span class="chip warn">Address needed</span>';
    ['w2ErStatus', 'w2ErStatus2'].forEach(id => { if ($(id)) $(id).innerHTML = chip; });
    if ($('taxBizLine')) {
        const t = tx.deposit === 'semiweekly' ? 'semiweekly deposits' : tx.deposit === 'monthly' ? 'monthly deposits' : 'deposits with the 941';
        $('taxBizName').textContent = e.name || 'Business & tax settings';
        $('taxBizLine').textContent = `EIN ${e.ein || '—'} · ${[e.street, e.city, e.state, e.zip].filter(Boolean).join(', ') || 'no address yet'} · ${t} · Florida rate ${Number(tx.rtRate != null ? tx.rtRate : 2.7).toFixed(2)}%`;
    }
}

function wire() {
    $('w2Year').addEventListener('change', () => { picked.clear(); refresh(true); });
    $('w2All').addEventListener('change', e => { picked.clear(); if (e.target.checked) shown.forEach(m => picked.add(m.name)); refresh(true); });
    $('w2Body').addEventListener('click', e => {
        const cb = e.target.closest('input[data-pick]');
        if (cb) { if (cb.checked) picked.add(cb.dataset.pick); else picked.delete(cb.dataset.pick); updateBulk(); return; }
        const c = e.target.closest('[data-consent]');
        if (c) { markConsent(c.dataset.consent); return; }
        const row = e.target.closest('tr[data-key]');
        if (!row) return;
        const m = shown.find(x => x.name === row.dataset.key);
        if (m) { if (!employerReady(m.er)) say('Employer address is missing: the form is incomplete until you fill it in.', 'warning'); P().openModel(m); }
    });
    $('w2Print').addEventListener('click', () => { if (guardEmployer()) P().printModels(pickedModels()); });
    $('w2Pdf').addEventListener('click', () => { if (guardEmployer()) P().downloadModels(pickedModels()); });
    $('w2Email').addEventListener('click', () => { if (guardEmployer()) P().emailModels(pickedModels()); });
    $('w2Ask').addEventListener('click', () => askConsent(pickedModels().map(m => m.name), $('w2Year').value));
    $('w2Sheet').addEventListener('click', () => { if (guardEmployer()) worksheet(pickedModels()); });
    $('w2ErSave').addEventListener('click', () => {
        const v = k => ($('w2Er_' + k).value || '').trim();
        const e = { name: v('name').toUpperCase(), ein: v('ein'), street: v('street'), city: v('city'), state: v('state').toUpperCase(), zip: v('zip') };
        if (!/^\d{2}-\d{7}$/.test(e.ein)) return say('EIN must look like 12-3456789.', 'error');
        const rate = parseFloat($('txRtRate').value);
        const tax = { deposit: $('txDeposit').value, rtAccount: ($('txRtAccount').value || '').trim(), rtRate: isFinite(rate) ? rate : 2.7 };   // read everything before saving
        window.Shared.set('tax', tax);
        window.Shared.set('employer', e);
        window.dispatchEvent(new Event('tax-settings-saved'));
        refresh(true);
        say('Business & tax settings saved' + (window.cloudSync && window.cloudSync.status !== 'off' ? ' and synced to your other devices.' : '.'), 'success');
    });
    if (window.Shared) window.Shared.onChange(() => { try { renderEmployer(); refresh(); } catch (e) { /* ignore */ } });
    // keep the list current after edits / cloud updates
    const orig = window.refreshEmployeeDropdowns;
    window.refreshEmployeeDropdowns = function () { const r = orig.apply(this, arguments); try { refresh(); } catch (e) { /* ignore */ } return r; };
}

document.addEventListener('DOMContentLoaded', () => { register(); wire(); });
document.addEventListener('DOMContentLoaded', () => setTimeout(() => { try { renderEmployer(); } catch (e) { /* ignore */ } }, 500));
window.W2 = { employer, employerReady, renderEmployer, maskSsn, fullSsn, erLines, buildW2, w2sFor, refresh, worksheet, taxYear, deadline };
})();
