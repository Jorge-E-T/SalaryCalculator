/* =====================================================================
   La Casa De Los Trucos - Payroll: EMPLOYEES (edit + add)
   - "Edit employee" works on the person picked in Pay history
     (before, the form only filled in from the Payroll page, so
     updating an employee did not work from the Employees page)
   - Renaming moves the pay history, pictures and login to the new name
   - "Add new employee" is its own form and never overwrites anyone
   Loaded after script.js and paystubs.js.
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const say = (msg, type = 'info') => (typeof showToast === 'function' ? showToast(msg, type) : alert(msg));
const ask = opts => (window.PayStubs ? window.PayStubs.ask(opts) : Promise.resolve(confirm(opts.title) ? opts.buttons[opts.buttons.length - 1][0] : 'cancel'));
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const editForm = () => $('employeeForm');
const editing = () => (editForm() && editForm().dataset.editing) || '';

/* ---------------------------------------------------------------------
   Picture boxes
   --------------------------------------------------------------------- */
function resetZone(zoneId, inputId) {
    const zone = $(zoneId), input = $(inputId);
    if (!zone) return;
    zone.innerHTML = '<p>Drop or tap to add</p>';
    if (input) zone.appendChild(input);
}
function wireZone(zoneId, inputId) {
    const zone = $(zoneId), input = $(inputId);
    if (!zone || !input) return;
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('over'));
    zone.addEventListener('drop', e => { zone.classList.remove('over'); handleDrop(e, zoneId); });
    zone.addEventListener('click', e => { if (e.target !== input) input.click(); });
    input.addEventListener('change', e => handleFileSelect(e, zoneId));
}
const zoneImage = zoneId => { const img = document.querySelector(`#${zoneId} img`); return img ? img.src : ''; };
// the old code resets the edit boxes with "Drag & Drop Image Here"; keep the new wording
window.resetImageDropZones = function () { resetZone('dropZone1', 'image1'); resetZone('dropZone2', 'image2'); };

/* ---------------------------------------------------------------------
   Direct deposit
   --------------------------------------------------------------------- */
const digits = v => String(v || '').replace(/\D/g, '');
// ABA routing numbers have a built-in check digit
function routingValid(r) {
    const d = digits(r);
    if (d.length !== 9) return false;
    const n = d.split('').map(Number);
    return (3 * (n[0] + n[3] + n[6]) + 7 * (n[1] + n[4] + n[7]) + (n[2] + n[5] + n[8])) % 10 === 0;
}
const last4 = v => { const d = digits(v); return d ? '····' + d.slice(-4) : ''; };
const hasBank = dd => !!(dd && digits(dd.routing).length === 9 && digits(dd.account).length >= 4);
function ddLabel(emp) {
    const dd = emp && emp.directDeposit;
    if (!dd) return '';
    if (dd.method === 'direct') return `Direct deposit · ${dd.bank || 'bank'} ${last4(dd.account)}${dd.type === 'savings' ? ' (savings)' : ''}`;
    return hasBank(dd) ? `Paper check (bank on file: ${dd.bank || 'bank'} ${last4(dd.account)})` : 'Paper check';
}
// The bank details are always kept, whichever way the employee is paid,
// so switching to paper check and back never means typing them again.
function readDD(px) {
    const v = id => ($(px + id).value || '').trim();
    const method = $(px + 'Method').value === 'direct' ? 'direct' : 'check';
    const dd = { method, bank: v('Bank'), type: $(px + 'Type').value, routing: digits(v('Routing')), account: digits(v('Account')) };
    const again = digits(v('Account2'));
    const any = dd.bank || dd.routing || dd.account || again;
    let error = '';
    if (method === 'direct' || any) {
        if (!dd.bank) error = 'Please fill in the bank name.';
        else if (!routingValid(dd.routing)) error = 'The routing number is not valid. It has 9 digits; check it against a check or the bank\'s direct deposit form.';
        else if (dd.account.length < 4 || dd.account.length > 17) error = 'The account number should have 4 to 17 digits.';
        else if (again !== dd.account) error = 'The two account numbers are not the same. Type the account number again.';
    }
    if (!any) { delete dd.bank; delete dd.routing; delete dd.account; delete dd.type; }
    return { dd, error };
}
function fillDD(px, dd) {
    dd = dd || {};
    $(px + 'Method').value = dd.method === 'direct' ? 'direct' : 'check';
    $(px + 'Bank').value = dd.bank || '';
    $(px + 'Type').value = dd.type === 'savings' ? 'savings' : 'checking';
    $(px + 'Routing').value = dd.routing || '';
    $(px + 'Account').value = dd.account || '';
    $(px + 'Account2').value = dd.account || '';
    syncDD(px);
}
function syncDD(px) {
    const box = $(px + 'Box');
    if (!box) return;
    const on = $(px + 'Method').value === 'direct';
    box.classList.toggle('on', on);
    const note = $(px + 'Saved');
    if (note) note.hidden = on;
    const r = digits($(px + 'Routing').value), out = $(px + 'RoutingCheck');
    out.textContent = !r ? '' : r.length < 9 ? `${r.length} of 9 digits` : routingValid(r) ? '✓ Valid routing number' : '✗ Not a valid routing number';
    out.className = 'field-hint dd-check ' + (!r || r.length < 9 ? '' : routingValid(r) ? 'ok' : 'bad');
    box.querySelectorAll('.secret').forEach(i => i.classList.toggle('shown', box.dataset.reveal === '1'));
}
function wireDD(px) {
    const box = $(px + 'Box');
    if (!box) return;
    ['Method', 'Routing'].forEach(k => { $(px + k).addEventListener('input', () => syncDD(px)); $(px + k).addEventListener('change', () => syncDD(px)); });
    ['Routing', 'Account', 'Account2'].forEach(k => $(px + k).addEventListener('input', e => { const d = digits(e.target.value); if (d !== e.target.value) e.target.value = d; }));
    box.querySelector('.secret-eye').addEventListener('click', () => { box.dataset.reveal = box.dataset.reveal === '1' ? '0' : '1'; syncDD(px); });
    syncDD(px);
}
window.DirectDeposit = { routingValid, last4, label: ddLabel, hasBank };

/* ---------------------------------------------------------------------
   Reading a form
   --------------------------------------------------------------------- */
function readForm(ids) {
    const v = id => ($(id).value || '').trim();
    const depRaw = v(ids.dependents);
    const data = {
        name: v(ids.name), maritalStatus: $(ids.marital).value, dependents: parseInt(depRaw, 10),
        phone: v(ids.phone), address: v(ids.address), email: v(ids.email), ssn: v(ids.ssn)
    };
    const missing = [];
    if (!data.name) missing.push('name');
    if (!data.maritalStatus) missing.push('marital status');
    if (depRaw === '' || isNaN(data.dependents) || data.dependents < 0) missing.push('number of dependents');
    if (!data.phone) missing.push('phone');
    if (!data.address) missing.push('address');
    if (!data.ssn) missing.push('Social Security number');
    let error = missing.length ? `Please fill in: ${missing.join(', ')}.` : '';
    if (!error && data.email && !EMAIL_RE.test(data.email)) error = 'The email address looks wrong.';
    if (ids.dd) {
        const r = readDD(ids.dd);
        if (!error) error = r.error;
        data.directDeposit = { ...r.dd, updatedAt: new Date().toISOString() };
    }
    return { data, error };
}
const EDIT_IDS = { name: 'newName', marital: 'maritalStatus', dependents: 'dependents', phone: 'phone', address: 'address', email: 'email', ssn: 'ssn', dd: 'dd' };
const ADD_IDS = { name: 'addName', marital: 'addMarital', dependents: 'addDependents', phone: 'addPhone', address: 'addAddress', email: 'addEmail', ssn: 'addSsn', dd: 'addDd' };

/* ---------------------------------------------------------------------
   EDIT
   --------------------------------------------------------------------- */
function fillEditForm(name) {
    const form = editForm();
    if (!form) return;
    const emp = name ? findEmployee(name) : null;
    const fold = $('editEmployeeFold');
    form.dataset.editing = emp ? emp.name : '';
    $('editFoldTitle').textContent = emp ? `Edit employee: ${emp.name}` : 'Edit employee';
    $('editEmptyHint').hidden = !!emp;
    form.hidden = !emp;
    $('renameHint').hidden = true;
    if (!emp) { /* keep the container open: it shows "pick an employee" */ }
    else {
        $('newName').value = emp.name;
        $('maritalStatus').value = emp.maritalStatus || '';
        $('dependents').value = emp.dependents ?? '';
        $('phone').value = emp.phone || '';
        $('address').value = emp.address || '';
        $('email').value = emp.email || '';
        $('ssn').value = emp.ssn || '';
        $('employeeActive').checked = isActive(emp);
        $('ddBox').dataset.reveal = '0';
        fillDD('dd', emp.directDeposit);
    }
    window.resetImageDropZones();
    const btn = $('editEmployeeBtn');
    if (btn) btn.disabled = !emp;
}

// Move pay history, pictures and the login from one name to another
async function renameEverywhere(oldName, newName) {
    const [pay, imgs, users] = await Promise.all([getAllFromStore('employees'), getAllFromStore('images'), getAllFromStore('users')]);
    const tx = db.transaction(['employees', 'images', 'users'], 'readwrite');
    pay.filter(r => r.name === oldName).forEach(r => { r.name = newName; tx.objectStore('employees').put(r); });
    imgs.filter(i => i.employeeName === oldName).forEach(i => { i.employeeName = newName; tx.objectStore('images').put(i); });
    const login = users.find(u => u.username === oldName);
    if (login && !users.some(u => u.username === newName)) {
        tx.objectStore('users').delete(oldName);
        tx.objectStore('users').put({ ...login, username: newName });
    }
    await transactionDone(tx);
    if (typeof currentUser !== 'undefined' && currentUser && currentUser.username === oldName && login) {
        currentUser.username = newName;
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
    }
    return pay.filter(r => r.name === newName).length;
}

async function saveEdit() {
    const oldName = editing();
    if (!oldName) return say('Pick an employee in Pay history first.', 'error');
    const { data, error } = readForm(EDIT_IDS);
    if (error) return say(error, 'error');
    const list = getEmployees();
    const idx = list.findIndex(e => e.name === oldName);
    if (idx < 0) return say(`"${oldName}" is no longer in the employee list.`, 'error');

    const btn = $('addUpdateEmployeeButton');
    btn.disabled = true;
    try {
        let moved = 0;
        if (data.name !== oldName) {
            if (list.some(e => e.name === data.name)) return say(`There is already an employee named "${data.name}".`, 'error');
            const v = await ask({
                title: 'Rename this employee?',
                html: `<b>${h(oldName)}</b> → <b>${h(data.name)}</b><br><br>Their pay history, pictures and login move to the new name on every device.`,
                buttons: [['cancel', 'Cancel'], ['ok', 'Rename']]
            });
            if (v !== 'ok') return;
            moved = await renameEverywhere(oldName, data.name);
        }
        const fresh = getEmployees();
        const i = fresh.findIndex(e => e.name === oldName);
        const before = i > -1 ? fresh[i] : {};
        const same = JSON.stringify({ ...(before.directDeposit || {}), updatedAt: 0 }) === JSON.stringify({ ...data.directDeposit, updatedAt: 0 });
        if (same && before.directDeposit) data.directDeposit = before.directDeposit;
        const updated = { ...before, ...data, active: $('employeeActive').checked };
        if (i > -1) fresh[i] = updated; else fresh.push(updated);
        saveEmployees(fresh);

        const img1 = zoneImage('dropZone1'), img2 = zoneImage('dropZone2');
        if (img1) await saveImageToIndexedDB(data.name, 'image1', img1);
        if (img2) await saveImageToIndexedDB(data.name, 'image2', img2);

        refreshEmployeeDropdowns();
        $('employeeSelector').value = data.name;
        await window.displayWeeklyInfo();
        fillEditForm(data.name);
        $('editEmployeeFold').open = true;
        say(data.name !== oldName ? `✅ Renamed to ${data.name}${moved ? ` (${moved} pay entries moved)` : ''}. Changes saved.` : `✅ Changes saved for ${data.name}.`, 'success');
    } catch (e) {
        console.error(e);
        say('Could not save the changes: ' + (e.message || e), 'error');
    } finally {
        btn.disabled = false;
    }
}

// Delete always uses the employee being edited (not a half-typed new name)
const origDelete = window.deleteEmployee;
window.deleteEmployee = async function () {
    const name = editing();
    if (!name) return say('Pick an employee in Pay history first.', 'error');
    $('newName').value = name;
    await origDelete.apply(this, arguments);
    fillEditForm($('employeeSelector').value);
};
window.addOrUpdateEmployee = saveEdit;
// The Payroll page no longer drives this form; it follows Pay history
window.populateEmployeeForm = () => fillEditForm($('employeeSelector') ? $('employeeSelector').value : '');
window.clearEmployeeForm = () => fillEditForm($('employeeSelector') ? $('employeeSelector').value : '');

/* ---------------------------------------------------------------------
   ADD
   --------------------------------------------------------------------- */
function clearAdd() {
    $('addEmployeeForm').reset();
    $('addDependents').value = '0';
    resetZone('addDrop1', 'addImage1');
    resetZone('addDrop2', 'addImage2');
    fillDD('addDd', null);
}

async function addNew() {
    const { data, error } = readForm(ADD_IDS);
    if (error) return say(error, 'error');
    const list = getEmployees();
    const same = list.find(e => e.name.toLowerCase() === data.name.toLowerCase());
    if (same) return say(`"${same.name}" already exists. Pick them in Pay history and use Edit employee instead.`, 'error');
    const btn = $('addEmployeeButton');
    btn.disabled = true;
    try {
        const img1 = zoneImage('addDrop1'), img2 = zoneImage('addDrop2');
        if (img1) await saveImageToIndexedDB(data.name, 'image1', img1);
        if (img2) await saveImageToIndexedDB(data.name, 'image2', img2);
        list.push({ ...data, active: true });
        saveEmployees(list);
        refreshEmployeeDropdowns();
        clearAdd();
        $('employeeSelector').value = data.name;
        await window.displayWeeklyInfo();
        fillEditForm(data.name);
        $('weeklyInfoSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
        say(`✅ ${data.name} added.`, 'success');
    } catch (e) {
        console.error(e);
        say('Could not add the employee: ' + (e.message || e), 'error');
    } finally {
        btn.disabled = false;
    }
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    wireDD('dd'); wireDD('addDd');
    // "Edit" button next to the employee picker
    const head = document.querySelector('#weeklyInfoSection .card-head');
    if (head && !$('editEmployeeBtn')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'editEmployeeBtn';
        b.className = 'btn btn-sm admin-only';
        b.disabled = true;
        b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>Edit';
        b.addEventListener('click', () => {
            const fold = $('editEmployeeFold');
            fold.open = true;
            fold.scrollIntoView({ behavior: 'smooth', block: 'start' });
            setTimeout(() => $('phone').focus({ preventScroll: true }), 350);
        });
        const wrap = document.createElement('div');
        wrap.className = 'btn-row';
        head.appendChild(wrap);
        wrap.appendChild(b);
        wrap.appendChild($('exportEmployeeInfoToExcel'));
    }
    $('employeeSelector').addEventListener('change', e => fillEditForm(e.target.value));
    $('newName').addEventListener('input', e => { $('renameHint').hidden = !editing() || e.target.value.trim() === editing(); });
    $('cancelEditButton').addEventListener('click', () => { fillEditForm(editing()); say('Changes undone.', 'info'); });
    $('addEmployeeButton').addEventListener('click', addNew);
    $('clearAddButton').addEventListener('click', clearAdd);
    wireZone('addDrop1', 'addImage1');
    wireZone('addDrop2', 'addImage2');
    $('addEmployeeForm').addEventListener('submit', e => e.preventDefault());
    fillEditForm('');
    // tap a picture to see it full size
    $('employeeImages').addEventListener('click', e => {
        const img = e.target.closest('img');
        if (!img) return;
        const view = document.createElement('div');
        view.className = 'pic-view';
        view.innerHTML = `<img src="${img.src}" alt=""><button type="button" aria-label="Close">×</button>`;
        const close = () => { view.remove(); document.removeEventListener('keydown', onKey); };
        const onKey = ev => { if (ev.key === 'Escape') close(); };
        view.addEventListener('click', close);
        document.addEventListener('keydown', onKey);
        document.body.appendChild(view);
    });
    // after the employee list loads (and after cloud updates), keep the form in step
    const origRefresh = window.refreshEmployeeDropdowns;
    window.refreshEmployeeDropdowns = function () {
        const r = origRefresh.apply(this, arguments);
        try {
            const sel = $('employeeSelector') ? $('employeeSelector').value : '';
            if (editing() && sel !== editing()) fillEditForm(sel);
            else if (!editing() && sel) fillEditForm(sel);
            else { const btn = $('editEmployeeBtn'); if (btn) btn.disabled = !sel; }
        } catch (e) { /* ignore */ }
        return r;
    };
});

window.EmployeesUI = { fillEditForm, saveEdit, addNew };
})();
