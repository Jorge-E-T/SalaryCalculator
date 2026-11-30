/* =====================================================================
   La Casa De Los Trucos - Payroll: LOOK & FEEL
   ---------------------------------------------------------------------
   - Dark mode (Auto / Light / Dark), button in the top bar
   - Settings → Appearance (theme, language, animations)
   - Search (Ctrl+K or the Search button): pages, employees, weeks,
     tax deadlines and actions
   - Welcome screen while the data loads
   ===================================================================== */
(function () {
'use strict';

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const T = s => (window.I18N ? window.I18N.t(s) : s);
const isAdmin = () => !!(typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin');

/* ---------------------------------------------------------------------
   Theme
   --------------------------------------------------------------------- */
const THEME_KEY = 'theme';
const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const themePref = () => localStorage.getItem(THEME_KEY) || 'auto';
function applyTheme() {
    const pref = themePref();
    const dark = pref === 'dark' || (pref === 'auto' && mq && mq.matches);
    document.documentElement.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#151018' : '#241A28';
    const b = document.getElementById('themeToggle');
    if (b) { b.title = dark ? T('Light mode') : T('Dark mode'); b.setAttribute('aria-label', b.title); }
    window.dispatchEvent(new Event('theme-changed'));
}
function setTheme(p) {
    localStorage.setItem(THEME_KEY, p);
    document.documentElement.classList.add('theme-fade');
    applyTheme();
    setTimeout(() => document.documentElement.classList.remove('theme-fade'), 400);
    renderAppearance();
}
const toggleTheme = () => setTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
if (mq) mq.addEventListener('change', () => { if (themePref() === 'auto') applyTheme(); });

/* ---------------------------------------------------------------------
   Settings → Appearance
   --------------------------------------------------------------------- */
function renderAppearance() {
    const card = document.getElementById('appearanceCard');
    if (!card) return;
    const t = themePref();
    const l = window.I18N ? window.I18N.lang : 'en';
    const f = window.Festive ? window.Festive.isOn() : true;
    const F = window.Festive ? window.Festive.current() : null;
    card.innerHTML = `
        <div class="card-head"><h3>Appearance</h3></div>
        <div class="form appearance">
            <div class="field"><span>Theme</span>
                <div class="seg" id="apTheme">
                    <button type="button" data-v="auto" class="${t === 'auto' ? 'on' : ''}">Auto</button>
                    <button type="button" data-v="light" class="${t === 'light' ? 'on' : ''}">Light</button>
                    <button type="button" data-v="dark" class="${t === 'dark' ? 'on' : ''}">Dark</button>
                </div>
                <small class="field-hint">Auto follows your phone or computer.</small>
            </div>
            <div class="field"><span>Language</span>
                <div class="seg" id="apLang">
                    <button type="button" data-v="en" class="${l === 'en' ? 'on' : ''}">English</button>
                    <button type="button" data-v="es" class="${l === 'es' ? 'on' : ''}">Español</button>
                </div>
                <small class="field-hint">Tax forms and IRS worksheets stay in English.</small>
            </div>
            <label class="check"><input type="checkbox" id="apFestive" ${f ? 'checked' : ''}> <span>Season and holiday animations</span></label>
            ${F ? `<small class="field-hint">${h(T('Now showing:'))} <span data-noi18n>${h(F.seasonName)} · ${h(F.holiday.name)} ${F.holiday.emoji}</span></small>` : ''}
        </div>
        <div class="field"><span>Containers</span><div><button type="button" class="btn btn-sm" id="apResetSizes">Reset container sizes</button></div>
            <small class="field-hint">Drag the grip in a container's bottom-right corner to make it taller or shorter. Double-click the grip to reset one.</small></div>
        <p class="field-hint">These choices are saved on this device.</p>`;
    card.querySelector('#apTheme').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setTheme(b.dataset.v); };
    card.querySelector('#apLang').onclick = e => { const b = e.target.closest('[data-v]'); if (b && window.I18N) { window.I18N.set(b.dataset.v); renderAppearance(); } };
    card.querySelector('#apResetSizes').onclick = () => { if (window.Resize) window.Resize.resetAll(); if (typeof showToast === 'function') showToast(T('All containers are back to their normal size.'), 'success'); };
    card.querySelector('#apFestive').onchange = e => { if (window.Festive) window.Festive.setOn(e.target.checked); renderAppearance(); };
}

/* ---------------------------------------------------------------------
   Search
   --------------------------------------------------------------------- */
const ICON = {
    page: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM14 3v5h5"/></svg>',
    person: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    week: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    tax: '<svg viewBox="0 0 24 24"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6"/></svg>',
    act: '<svg viewBox="0 0 24 24"><path d="M13 3L4 14h7l-1 7 9-11h-7z"/></svg>'
};
let box = null, items = [], active = 0, weeksCache = [];

function go(hash) { if (location.hash !== hash) location.hash = hash; else window.dispatchEvent(new HashChangeEvent('hashchange')); }
function pickEmployee(name) {
    go('#/employees');
    setTimeout(() => { const s = document.getElementById('employeeSelector'); if (s) { s.value = name; s.dispatchEvent(new Event('change')); } }, 80);
}
function stubsFor(name) {
    go('#/stubs');
    setTimeout(() => {
        const s = document.getElementById('stubEmployee');
        const y = document.querySelector('#stubScope [data-scope="year"]');
        if (y) y.click();
        if (s) { s.value = name; s.dispatchEvent(new Event('change')); }
    }, 120);
}
function openWeek(w) {
    go('#/stubs');
    setTimeout(() => {
        const b = document.querySelector('#stubScope [data-scope="week"]');
        if (b) b.click();
        const i = document.getElementById('stubWeek');
        if (i) { i.value = w; i.dispatchEvent(new Event('change')); i.dispatchEvent(new Event('input')); }
    }, 120);
}
function sources() {
    const out = [];
    const P = (label, hash, keys = '') => out.push({ type: 'page', label, sub: T('Go to page'), keys, run: () => go(hash) });
    P(T('Home'), '#/home', 'dashboard inicio');
    P(T('Payroll'), '#/payroll', 'calculate new entry nomina');
    P(T('Pay stubs'), '#/stubs', 'talones');
    P(T('Employees'), '#/employees', 'people empleados');
    P(T('Reports'), '#/reports', 'accounting breakdown informes');
    if (isAdmin()) {
        P(T('Tax filings'), '#/taxes/calendar', 'impuestos calendar deadlines');
        P(T('Form 941'), '#/taxes/941', 'quarterly federal');
        P(T('Florida RT-6'), '#/taxes/rt6', 'reemployment unemployment state');
        P(T('Form 940'), '#/taxes/940', 'futa unemployment');
        P(T('W-2 forms'), '#/taxes/w2', 'w2 w-3 ssa');
    }
    P(T('Settings'), '#/settings', 'ajustes backup cloud');
    const A = (label, run, keys = '') => out.push({ type: 'act', label, sub: T('Action'), keys, run });
    A(T('New payroll entry'), () => go('#/payroll'), 'add calculate');
    A(document.documentElement.classList.contains('dark') ? T('Switch to light mode') : T('Switch to dark mode'), toggleTheme, 'theme dark light oscuro claro');
    A(window.I18N && window.I18N.lang === 'es' ? 'Switch to English' : 'Cambiar a español', () => window.I18N && window.I18N.set(window.I18N.lang === 'es' ? 'en' : 'es'), 'language idioma spanish english');
    A(window.Festive && window.Festive.isOn() ? T('Turn off holiday animations') : T('Turn on holiday animations'), () => window.Festive && window.Festive.setOn(!window.Festive.isOn()), 'season holiday animation');
    if (isAdmin()) {
        A(T('Back up now'), () => { go('#/settings'); setTimeout(() => { const b = document.getElementById('backupDataButton'); if (b) b.click(); }, 150); }, 'backup save json');
        A(T('Export all pay records to Excel'), () => { const b = document.getElementById('exportCSVButton'); if (b) b.click(); }, 'excel export xlsx');
    }
    (typeof getEmployees === 'function' ? getEmployees() : []).forEach(e => {
        out.push({ type: 'person', label: e.name, sub: T('Employee') + (e.active === false ? ' · ' + T('inactive') : ''), keys: `${e.email || ''} ${e.phone || ''}`, run: () => pickEmployee(e.name) });
        out.push({ type: 'person', label: `${e.name} · ${T('pay stubs')}`, sub: T('Pay stubs this year'), keys: 'stubs talones', run: () => stubsFor(e.name), secondary: true });
    });
    weeksCache.forEach(w => {
        const d = new Date(w + 'T12:00:00');
        const label = `${T('Week of')} ${d.toLocaleDateString(window.I18N && window.I18N.lang === 'es' ? 'es-US' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
        out.push({ type: 'week', label, sub: T('Pay stubs for this week'), keys: `${w} ${d.toLocaleDateString('en-US', { month: 'long' })} ${d.getMonth() + 1}/${d.getDate()}`, run: () => openWeek(w) });
    });
    return out;
}
function score(item, q) {
    if (!q) return item.secondary || item.type === 'week' ? 0 : (item.type === 'page' ? 3 : item.type === 'act' ? 2 : 1);
    const hay = (item.label + ' ' + item.keys + ' ' + item.sub).toLowerCase();
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.every(w => hay.includes(w))) return 0;
    let s = 1;
    const lab = item.label.toLowerCase();
    if (lab.startsWith(words[0])) s += 4;
    else if (lab.split(/\s+/).some(w => w.startsWith(words[0]))) s += 2;
    if (item.type === 'page' || item.type === 'person') s += 1;
    if (item.secondary) s -= 0.5;
    return s;
}
function renderList() {
    const q = box.querySelector('input').value.trim();
    const all = sources();
    items = all.map(it => ({ it, s: score(it, q) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, q ? 12 : 9).map(x => x.it);
    active = Math.min(active, Math.max(0, items.length - 1));
    const list = box.querySelector('.sp-list');
    list.innerHTML = items.length ? items.map((it, i) => `<li role="option" class="${i === active ? 'on' : ''}" data-i="${i}"><span class="sp-ic ${it.type}">${ICON[it.type]}</span><span class="sp-text"><b>${h(it.label)}</b><small>${h(it.sub)}</small></span><kbd>↵</kbd></li>`).join('')
        : `<li class="sp-empty">${h(T('Nothing found'))}</li>`;
    const on = list.querySelector('li.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
async function open() {
    if (!box) {
        box = document.createElement('div');
        box.className = 'search-palette';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-label', 'Search');
        box.innerHTML = `<div class="sp-card"><div class="sp-input"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><input type="text" autocomplete="off" spellcheck="false"><kbd>Esc</kbd></div><ul class="sp-list" role="listbox"></ul><div class="sp-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>Ctrl K</kbd> search</span></div></div>`;
        document.body.appendChild(box);
        const input = box.querySelector('input');
        input.addEventListener('input', () => { active = 0; renderList(); });
        input.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(items.length - 1, active + 1); renderList(); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(0, active - 1); renderList(); }
            else if (e.key === 'Enter') { e.preventDefault(); run(active); }
            else if (e.key === 'Escape') { e.preventDefault(); close(); }
        });
        box.addEventListener('mousedown', e => { if (e.target === box) close(); });
        box.querySelector('.sp-list').addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) run(Number(li.dataset.i)); });
        box.querySelector('.sp-list').addEventListener('mousemove', e => { const li = e.target.closest('li[data-i]'); if (li && Number(li.dataset.i) !== active) { active = Number(li.dataset.i); box.querySelectorAll('.sp-list li').forEach((x, i) => x.classList.toggle('on', i === active)); } });
    }
    try {
        if (typeof db !== 'undefined' && db) weeksCache = [...new Set((await getAllFromStore('employees')).map(r => r.weekStartDate).filter(Boolean))].sort().reverse();
    } catch (e) { /* ignore */ }
    const input = box.querySelector('input');
    input.placeholder = T('Search employees, weeks, pages, actions…');
    input.value = '';
    active = 0;
    box.classList.add('open');
    renderList();
    setTimeout(() => input.focus(), 10);
}
function close() { if (box) box.classList.remove('open'); }
function run(i) { const it = items[i]; if (!it) return; close(); setTimeout(() => it.run(), 10); }

/* ---------------------------------------------------------------------
   Welcome screen
   --------------------------------------------------------------------- */
function hideSplash() {
    const s = document.getElementById('splash');
    if (!s || s.classList.contains('out')) return;
    s.classList.add('out');
    setTimeout(() => s.remove(), 600);
}
function watchSplash() {
    const t0 = performance.now();
    const check = () => {
        const ready = typeof db !== 'undefined' && db;
        const waited = performance.now() - t0;
        if ((ready && waited > 900) || waited > 5000) hideSplash();
        else setTimeout(check, 120);
    };
    check();
}

/* ---------------------------------------------------------------------
   Start
   --------------------------------------------------------------------- */
applyTheme();
document.addEventListener('DOMContentLoaded', () => {
    applyTheme();
    watchSplash();
    renderAppearance();
    const tb = document.getElementById('themeToggle'); if (tb) tb.addEventListener('click', toggleTheme);
    const sb = document.getElementById('searchOpen'); if (sb) sb.addEventListener('click', open);
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (box && box.classList.contains('open')) close(); else open(); }
        else if (e.key === '/' && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '') && !document.activeElement.isContentEditable) { e.preventDefault(); open(); }
    });
    window.addEventListener('language-changed', renderAppearance);
    window.addEventListener('festive-changed', renderAppearance);
});

window.AppSearch = { open, close };
window.AppTheme = { set: setTheme, toggle: toggleTheme, pref: themePref };
})();
