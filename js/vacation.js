/* =====================================================================
   La Casa De Los Trucos - Payroll: VACATION TRACKING
   ---------------------------------------------------------------------
   Hours earned vs. used per employee and year (not printed on stubs).
   - Policy (Settings, synced): fixed hours per year, or earned by hours
     worked, plus how many unused hours carry over to the next year.
   - Per-employee override of the yearly hours (fixed policy).
   - Used hours = the regular hours of weeks paid as vacation.
   Loaded after paystubs.js and employees.js.
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => Number(v) || 0;
const r2 = v => Math.round(n(v) * 100) / 100;
const hrs = v => r2(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');
const say = (m, t) => (typeof showToast === 'function' ? showToast(m, t) : alert(m));
const nice = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };

const DEFAULT = { mode: 'fixed', hoursPerYear: 40, perHours: 40, maxPerYear: 0, maxCarry: 0 };
const policy = () => (window.Shared ? window.Shared.get('vacation', { ...DEFAULT }) : { ...DEFAULT });

/* ---------------------------------------------------------------------
   The numbers
   --------------------------------------------------------------------- */
function balance(name, year, recs, emp) {
    const pol = policy();
    if (pol.mode === 'off') return null;
    const parts = window.PayStubs.parts;
    const mine = recs.filter(r => r.name === name && r.weekStartDate);
    const byYear = {};
    mine.forEach(r => {
        const y = Number(r.weekStartDate.slice(0, 4));
        const p = parts(r);
        const b = byYear[y] || (byYear[y] = { worked: 0, used: 0, weeks: [] });
        b.worked += n(p.regH) + n(p.otH);
        if (n(p.vacH) > 0) { b.used += n(p.vacH); b.weeks.push({ week: r.weekStartDate, hours: r2(p.vacH), id: r.id }); }
    });
    const own = emp && emp.vacationHours != null && emp.vacationHours !== '' ? n(emp.vacationHours) : null;
    const earnedIn = y => {
        if (pol.mode === 'fixed') return own != null ? own : n(pol.hoursPerYear);
        const per = n(pol.perHours) || 40;
        let e = r2(((byYear[y] || {}).worked || 0) / per);
        if (n(pol.maxPerYear) > 0) e = Math.min(e, n(pol.maxPerYear));
        return e;
    };
    const years = Object.keys(byYear).map(Number);
    const first = years.length ? Math.min(...years, year) : year;
    let carry = 0, out = null;
    for (let y = first; y <= year; y++) {
        const earned = earnedIn(y), used = r2((byYear[y] || {}).used || 0);
        const available = r2(carry + earned);
        const remaining = r2(available - used);
        out = { year: y, carry, earned, available, used, remaining, weeks: ((byYear[y] || {}).weeks || []).sort((a, b) => a.week.localeCompare(b.week)), worked: r2((byYear[y] || {}).worked || 0), mode: pol.mode, own };
        carry = r2(Math.min(Math.max(0, remaining), n(pol.maxCarry)));
    }
    return out;
}
async function balances(year) {
    const recs = await getAllFromStore('employees');
    return getEmployees().filter(e => e.active !== false).map(e => ({ name: e.name, ...(balance(e.name, year, recs, e) || {}) }))
        .filter(b => b.year != null).sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------------------------------------------------------------------
   Employees page card
   --------------------------------------------------------------------- */
let shownYear = new Date().getFullYear();
let shownFor = '';
async function renderCard() {
    const card = $('vacationCard');
    if (!card || !db) return;
    const name = $('employeeSelector') ? $('employeeSelector').value : '';
    if (!name || policy().mode === 'off') { card.hidden = true; return; }
    if (name !== shownFor) { shownFor = name; shownYear = new Date().getFullYear(); }
    const recs = await getAllFromStore('employees');
    const emp = findEmployee(name) || {};
    const b = balance(name, shownYear, recs, emp);
    if (!b) { card.hidden = true; return; }
    card.hidden = false;
    const pct = b.available > 0 ? Math.min(100, Math.round(b.used / b.available * 100)) : (b.used ? 100 : 0);
    const pol = policy();
    const how = b.mode === 'fixed'
        ? `${hrs(b.earned)} hours a year${b.own != null ? ' (set for this employee)' : ' (company policy)'}`
        : `1 hour for every ${hrs(pol.perHours)} hours worked (${hrs(b.worked)} worked)${n(pol.maxPerYear) ? `, up to ${hrs(pol.maxPerYear)} a year` : ''}`;
    card.innerHTML = `
        <div class="card-head"><h3>Vacation</h3>
            <div class="year-step"><button type="button" class="btn-icon" id="vacPrev" aria-label="Previous year"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><b>${shownYear}</b><button type="button" class="btn-icon" id="vacNext" aria-label="Next year"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div>
        </div>
        <div class="vac-kpis">
            <div><span>${b.mode === 'fixed' ? 'Allowed' : 'Earned'}</span><b>${hrs(b.earned)}</b></div>
            <div><span>Carried over</span><b>${hrs(b.carry)}</b></div>
            <div><span>Used</span><b>${hrs(b.used)}</b></div>
            <div class="${b.remaining < 0 ? 'bad' : 'ok'}"><span>Remaining</span><b>${hrs(b.remaining)}</b></div>
        </div>
        <div class="vac-bar" role="img" aria-label="${hrs(b.used)} of ${hrs(b.available)} hours used"><i style="width:${pct}%"></i></div>
        <p class="field-hint">${h(how)}</p>
        ${b.weeks.length ? `<div class="vac-weeks">${b.weeks.map(w => `<button type="button" class="chip" data-week="${h(w.week)}">Week of ${h(nice(w.week))} · ${hrs(w.hours)} h</button>`).join('')}</div>` : '<p class="muted">No vacation weeks this year.</p>'}
        ${isAdmin() && b.mode === 'fixed' ? `<div class="vac-own"><label class="field"><span>Vacation hours a year for ${h(name.split(' ')[0])}</span><input type="number" id="vacOwn" min="0" step="1" value="${b.own != null ? b.own : ''}" placeholder="${hrs(pol.hoursPerYear)} (company policy)"></label><button type="button" class="btn btn-sm" id="vacOwnSave">Save</button></div>` : ''}
    `;
    $('vacPrev').onclick = () => { shownYear--; renderCard(); };
    $('vacNext').onclick = () => { shownYear++; renderCard(); };
    card.querySelectorAll('[data-week]').forEach(c => c.addEventListener('click', async () => {
        const r = (await getAllFromStore('employees')).find(x => x.name === name && x.weekStartDate === c.dataset.week);
        if (r && window.PayStubs) window.PayStubs.openStub(r);
    }));
    const save = $('vacOwnSave');
    if (save) save.onclick = () => {
        const v = $('vacOwn').value;
        const list = getEmployees();
        const e = list.find(x => x.name === name);
        if (!e) return;
        if (v === '') delete e.vacationHours; else e.vacationHours = Math.max(0, n(v));
        saveEmployees(list);
        say(`${name}: vacation hours saved.`, 'success');
        renderCard();
        if (window.Home) window.Home.render();
    };
}

/* ---------------------------------------------------------------------
   Settings card: the policy
   --------------------------------------------------------------------- */
function renderPolicy() {
    const card = $('vacationPolicyCard');
    if (!card) return;
    const p = policy();
    card.innerHTML = `
        <div class="card-head"><h3>Vacation policy</h3></div>
        <p class="field-hint">Used to show each employee's vacation hours on the Employees page and Home. Not printed on pay stubs.</p>
        <div class="form">
            <div class="seg" id="vacMode" role="tablist">
                <button type="button" data-mode="fixed" class="${p.mode === 'fixed' ? 'on' : ''}">Hours per year</button>
                <button type="button" data-mode="earned" class="${p.mode === 'earned' ? 'on' : ''}">Earned by hours worked</button>
                <button type="button" data-mode="off" class="${p.mode === 'off' ? 'on' : ''}">Off</button>
            </div>
            <div class="row2" data-show="fixed" ${p.mode === 'fixed' ? '' : 'hidden'}>
                <label class="field"><span>Vacation hours each year</span><input type="number" id="vacHours" min="0" step="1" value="${h(p.hoursPerYear)}"></label>
            </div>
            <div class="row2" data-show="earned" ${p.mode === 'earned' ? '' : 'hidden'}>
                <label class="field"><span>Earn 1 hour for every … hours worked</span><input type="number" id="vacPer" min="1" step="1" value="${h(p.perHours)}"></label>
                <label class="field"><span>Most hours earned in a year (0 = no limit)</span><input type="number" id="vacMax" min="0" step="1" value="${h(p.maxPerYear)}"></label>
            </div>
            <div class="row2" data-show="fixed earned" ${p.mode === 'off' ? 'hidden' : ''}>
                <label class="field"><span>Unused hours that carry over to next year</span><input type="number" id="vacCarry" min="0" step="1" value="${h(p.maxCarry)}"></label>
            </div>
            <div><button type="button" class="btn btn-primary" id="vacPolicySave">Save policy</button></div>
        </div>`;
    let mode = p.mode;
    $('vacMode').onclick = e => {
        const b = e.target.closest('button[data-mode]'); if (!b) return;
        mode = b.dataset.mode;
        card.querySelectorAll('#vacMode button').forEach(x => x.classList.toggle('on', x === b));
        card.querySelectorAll('[data-show]').forEach(x => { x.hidden = !x.dataset.show.split(' ').includes(mode); });
    };
    $('vacPolicySave').onclick = () => {
        window.Shared.set('vacation', { mode, hoursPerYear: n($('vacHours').value), perHours: Math.max(1, n($('vacPer').value) || 40), maxPerYear: n($('vacMax').value), maxCarry: n($('vacCarry').value) });
        say('Vacation policy saved.', 'success');
        renderCard();
        if (window.Home) window.Home.render();
    };
}

const origWeekly = window.displayWeeklyInfo;
if (typeof origWeekly === 'function') {
    window.displayWeeklyInfo = function () { const r = origWeekly.apply(this, arguments); Promise.resolve(r).then(() => renderCard()); return r; };
}
document.addEventListener('DOMContentLoaded', () => {
    const sel = $('employeeSelector');
    if (sel) sel.addEventListener('change', () => setTimeout(renderCard, 50));
    renderPolicy();
    if (window.Shared) window.Shared.onChange(keys => { if (!keys || keys.includes('vacation')) { renderPolicy(); renderCard(); } });
});

window.Vacation = { balance, balances, policy, renderCard, renderPolicy };
})();
