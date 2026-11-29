/* =====================================================================
   La Casa De Los Trucos - Payroll: SORTABLE TABLES
   ---------------------------------------------------------------------
   Click (or press Enter on) any column header in any table to sort it;
   click again to reverse. Works on every table in the app, including
   ones that are redrawn later (the sort is re-applied automatically).
   Total rows and "no data" rows stay at the bottom. Remembered per
   table on this device.
   ===================================================================== */
(function () {
'use strict';

const KEY = 'sort.v1';
let state = {};
try { state = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { state = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } };

const SELECTOR = 'main table.table';
const txt = el => (window.I18N ? window.I18N.textOf(el) : el.textContent) || '';
const label = th => txt(th).replace(/\s+/g, ' ').trim();
const sortableTh = th => th && !th.classList.contains('w-check') && !th.querySelector('input') && label(th) !== '' && !th.hasAttribute('data-nosort');

function tableKey(t) {
    if (t.id) return t.id;
    const host = t.closest('[id]');
    const all = host ? [...host.querySelectorAll('table.table')] : [];
    return (host ? host.id : 'page') + ':' + Math.max(0, all.indexOf(t));
}

/* ---- reading a cell's value ---- */
const BLANK = /^(—|-|–|n\/a|none|no email)?$/i;
function value(td) {
    if (!td) return { blank: true };
    if (td.dataset.sort != null) {
        const v = td.dataset.sort, n = Number(v);
        return v === '' ? { blank: true } : Number.isFinite(n) ? { n } : { s: v };
    }
    const raw = txt(td).replace(/\s+/g, ' ').trim();
    if (BLANK.test(raw)) return { blank: true };
    // numbers: $1,234.56  -12.5  40 hrs  6.2%  (1,000.00)
    const num = raw.replace(/[$,\s]/g, '').replace(/(hrs?|h|%)$/i, '');
    if (/^\(?[-+]?\d*\.?\d+\)?$/.test(num)) {
        let n = parseFloat(num.replace(/[()]/g, ''));
        if (/^\(.*\)$/.test(num)) n = -n;
        return { n };
    }
    // dates: Nov 29, 2026 · 2026-01-05 · 11/29/2026 (also after a ✓ mark)
    const d = raw.replace(/^[^\w]+/, '');
    if (/\b\d{4}\b/.test(d) && /([A-Za-z]{3,}\.? \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4})/.test(d)) {
        const m = d.match(/[A-Za-z]{3,}\.? \d{1,2},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/)[0];
        const t = /^\d{4}-\d{2}-\d{2}$/.test(m) ? new Date(m + 'T12:00:00').getTime() : Date.parse(m);
        if (!isNaN(t)) return { n: t, date: true };
    }
    return { s: raw };
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
function compare(a, b) {
    if (a.blank || b.blank) return a.blank === b.blank ? 0 : a.blank ? 1 : -1;   // blanks last, always
    if (a.n != null && b.n != null) return a.n - b.n;
    if (a.n != null) return -1;
    if (b.n != null) return 1;
    return collator.compare(a.s, b.s);
}
const pinned = tr => tr.classList.contains('total-row') || tr.querySelector('td.empty, td[colspan]') || tr.dataset.pin != null;

/* ---- sorting ---- */
let busy = false;
function apply(t) {
    const s = state[tableKey(t)];
    const ths = [...t.querySelectorAll('thead th')];
    ths.forEach(th => {
        const ok = sortableTh(th);
        th.classList.toggle('sortable', ok);
        if (ok) { if (!th.hasAttribute('tabindex')) th.tabIndex = 0; } else th.removeAttribute('tabindex');
        th.classList.remove('sort-asc', 'sort-desc');
        th.removeAttribute('aria-sort');
    });
    if (!s) return;
    const idx = ths.findIndex(th => sortableTh(th) && label(th) === s.label);
    if (idx < 0) return;
    const th = ths[idx];
    th.classList.add(s.dir === 1 ? 'sort-asc' : 'sort-desc');
    th.setAttribute('aria-sort', s.dir === 1 ? 'ascending' : 'descending');
    // header cells may span columns: find the body column for this header
    let col = 0;
    for (let i = 0; i < idx; i++) col += ths[i].colSpan || 1;
    busy = true;
    try {
        [...t.tBodies].forEach(tb => {
            const rows = [...tb.rows];
            const free = rows.filter(r => !pinned(r));
            const pins = rows.filter(r => pinned(r));
            if (free.length < 2) return;
            const keyed = free.map((r, i) => ({ r, i, v: value(r.cells[col]) }));
            keyed.sort((a, b) => {
                const c = compare(a.v, b.v);
                if (a.v.blank || b.v.blank) return c || a.i - b.i;
                return c * s.dir || a.i - b.i;
            });
            const order = keyed.map(k => k.r).concat(pins);
            if (order.every((r, i) => rows[i] === r)) return;
            order.forEach(r => tb.appendChild(r));
        });
    } finally { busy = false; }
}

function sortBy(th) {
    const t = th.closest('table');
    const k = tableKey(t);
    const cur = state[k];
    const lab = label(th);
    let dir;
    if (cur && cur.label === lab) dir = -cur.dir;
    else {
        // numbers and dates start biggest/newest first; names start A-Z
        const ths = [...th.parentElement.children];
        let col = 0;
        for (const x of ths) { if (x === th) break; col += x.colSpan || 1; }
        const sample = [...(t.tBodies[0] ? t.tBodies[0].rows : [])].filter(r => !pinned(r)).map(r => value(r.cells[col])).find(v => !v.blank);
        dir = sample && sample.n != null ? -1 : 1;
    }
    state[k] = { label: lab, dir };
    save();
    apply(t);
}

/* ---- wiring ---- */
document.addEventListener('click', e => {
    const th = e.target.closest('th');
    if (!th || !th.closest(SELECTOR) || !sortableTh(th) || e.target.closest('input, button, a, select')) return;
    sortBy(th);
});
document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const th = e.target.closest && e.target.closest('th.sortable');
    if (!th || !th.closest(SELECTOR)) return;
    e.preventDefault();
    sortBy(th);
});

// Re-apply after any table is redrawn
let queued = false;
function applyAll() {
    queued = false;
    document.querySelectorAll(SELECTOR).forEach(apply);
}
const obs = new MutationObserver(muts => {
    if (busy || queued) return;
    if (!muts.some(m => m.target.closest && (m.target.closest(SELECTOR) || (m.target.querySelector && m.target.querySelector(SELECTOR))))) return;
    queued = true;
    requestAnimationFrame(applyAll);
});
document.addEventListener('DOMContentLoaded', () => {
    const main = document.querySelector('main') || document.body;
    obs.observe(main, { childList: true, subtree: true });
    applyAll();
});

window.TableSort = { applyAll, reset: () => { state = {}; save(); applyAll(); } };
})();
