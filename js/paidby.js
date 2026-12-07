/* =====================================================================
   La Casa De Los Trucos - Payroll: HOW EACH PAYMENT WAS MADE
   ---------------------------------------------------------------------
   Every pay entry records how it was paid: direct deposit (with the
   bank and the last 4 digits at that time), paper check (optional
   check number) or cash. The Payroll form starts with the employee's
   usual method (Employees → Direct deposit) and can be changed for that
   week. Admins can also change it later from the pay stub window.
   Loaded after paystubs.js and employees.js; script.js reads fromForm().
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = v => String(v || '').replace(/\D/g, '');
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');
const say = (m, t) => (typeof showToast === 'function' ? showToast(m, t) : alert(m));

const empDD = name => { const e = name && typeof findEmployee === 'function' ? findEmployee(name) : null; return (e && e.directDeposit) || null; };
const hasBank = dd => !!(dd && digits(dd.routing).length === 9 && digits(dd.account).length >= 4);

// What gets saved on the pay entry
function make(method, name, check) {
    if (method === 'direct') {
        const dd = empDD(name);
        if (!hasBank(dd)) return { method: 'direct' };
        return { method: 'direct', bank: dd.bank || '', type: dd.type || 'checking', last4: digits(dd.account).slice(-4) };
    }
    if (method === 'check') return { method: 'check', check: String(check || '').trim() };
    if (method === 'cash') return { method: 'cash' };
    return null;
}
function label(p) {
    if (!p || !p.method) return '';
    if (p.method === 'direct') return `Direct deposit${p.bank || p.last4 ? ' · ' : ''}${p.bank || ''}${p.last4 ? ' ····' + p.last4 : ''}`.trim();
    if (p.method === 'check') return p.check ? `Check #${p.check}` : 'Paper check';
    if (p.method === 'cash') return 'Cash';
    return '';
}
function short(p) {
    if (!p || !p.method) return '';
    if (p.method === 'direct') return p.last4 ? `Direct ····${p.last4}` : 'Direct';
    if (p.method === 'check') return p.check ? `Check #${p.check}` : 'Check';
    return 'Cash';
}
const icon = p => !p ? '' : p.method === 'direct' ? '🏦' : p.method === 'check' ? '🧾' : '💵';

/* ---------------------------------------------------------------------
   Payroll form
   --------------------------------------------------------------------- */
function syncForm() {
    const sel = $('paidMethod');
    if (!sel) return;
    const name = $('name') ? $('name').value : '';
    const dd = empDD(name);
    const opt = sel.querySelector('option[value="direct"]');
    opt.textContent = hasBank(dd) ? `Direct deposit · ${dd.bank || 'bank'} ····${digits(dd.account).slice(-4)}` : 'Direct deposit (no bank on file)';
    opt.disabled = !hasBank(dd);
    sel.value = hasBank(dd) && dd.method === 'direct' ? 'direct' : 'check';
    toggleCheck();
}
function toggleCheck() {
    const w = $('checkNumberWrap');
    if (w) w.hidden = $('paidMethod').value !== 'check';
}
function fromForm(name) {
    const sel = $('paidMethod');
    if (!sel) return null;
    return make(sel.value, name, $('checkNumber') ? $('checkNumber').value : '');
}

/* ---------------------------------------------------------------------
   Change it later (pay stub window, admins)
   --------------------------------------------------------------------- */
async function setOnRecord(rec, paid) {
    const all = await getAllFromStore('employees');
    const r = all.find(x => x.id === rec.id);
    if (!r) throw new Error('This pay entry is no longer saved.');
    r.paidBy = paid;
    r.paidByChangedAt = new Date().toISOString();
    const tx = db.transaction(['employees'], 'readwrite');
    tx.objectStore('employees').put(r);
    await transactionDone(tx);
    rec.paidBy = paid;
    return r;
}
function editorHTML(rec) {
    const p = rec.paidBy || {};
    const dd = empDD(rec.name);
    return `<span class="paid-edit"><label>Paid by
        <select id="stubPaidMethod">
            <option value="" ${!p.method ? 'selected' : ''}>Not recorded</option>
            <option value="direct" ${p.method === 'direct' ? 'selected' : ''} ${!hasBank(dd) && p.method !== 'direct' ? 'disabled' : ''}>Direct deposit${hasBank(dd) ? '' : ' (no bank on file)'}</option>
            <option value="check" ${p.method === 'check' ? 'selected' : ''}>Paper check</option>
            <option value="cash" ${p.method === 'cash' ? 'selected' : ''}>Cash</option>
        </select></label>
        <input type="text" id="stubCheckNo" placeholder="Check #" value="${h(p.check || '')}" ${p.method === 'check' ? '' : 'hidden'} inputmode="numeric" autocomplete="off">
        <button type="button" class="btn btn-sm" id="stubPaidSave">Save</button></span>`;
}
function wireEditor(rec, reopen) {
    const sel = $('stubPaidMethod');
    if (!sel) return;
    sel.addEventListener('change', () => { $('stubCheckNo').hidden = sel.value !== 'check'; });
    $('stubPaidSave').addEventListener('click', async () => {
        try {
            const keepOld = sel.value === 'direct' && rec.paidBy && rec.paidBy.method === 'direct';
            const paid = sel.value ? (keepOld ? rec.paidBy : make(sel.value, rec.name, $('stubCheckNo').value)) : null;
            await setOnRecord(rec, paid);
            say(`Saved: ${label(paid) || 'not recorded'}.`, 'success');
            if (typeof window.displayWeeklyInfo === 'function') window.displayWeeklyInfo();
            reopen();
        } catch (e) { say(e.message || String(e), 'error'); }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const n = $('name');
    if (n) n.addEventListener('change', () => setTimeout(syncForm, 30));
    const s = $('paidMethod');
    if (s) s.addEventListener('change', toggleCheck);
    syncForm();
    const origRefresh = window.refreshEmployeeDropdowns;
    if (typeof origRefresh === 'function') window.refreshEmployeeDropdowns = function () { const r = origRefresh.apply(this, arguments); setTimeout(syncForm, 30); return r; };
    // after a payroll entry is saved, clear the check number for the next one
    const orig = window.storeData;
    if (typeof orig === 'function') window.storeData = async function (data) { const r = await orig.apply(this, arguments); if ($('checkNumber')) $('checkNumber').value = ''; return r; };
});

window.PaidBy = { fromForm, make, label, short, icon, syncForm, editorHTML, wireEditor, setOnRecord };
})();
