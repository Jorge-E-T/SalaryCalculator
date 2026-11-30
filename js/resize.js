/* =====================================================================
   La Casa De Los Trucos - Payroll: RESIZABLE, OPEN CONTAINERS
   ---------------------------------------------------------------------
   - Every collapsible container starts OPEN.
   - Every container (card) gets a grip in its bottom-right corner:
     drag it up or down to make the container shorter or taller.
     Double-click (or double-tap) the grip to go back to normal size.
   - Sizes are remembered on this device (Settings → Appearance →
     Reset container sizes puts them all back).
   ===================================================================== */
(function () {
'use strict';

const KEY = 'sizes.v1';
const MIN = 90;
const SEL = 'main .card';
const SKIP = '.home-hero, .hk, .kpi, .tax-bizbar, .login-card, .stub, .w2-doc, .modal .card';
let sizes = {};
try { sizes = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { sizes = {}; }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sizes)); } catch (e) { /* ignore */ } };
const txt = el => ((window.I18N ? window.I18N.textOf(el) : el.textContent) || '').replace(/\s+/g, ' ').trim();

// A stable name for a container, even after the app redraws it
function keyOf(el) {
    const page = el.closest('section.page');
    const where = page ? page.id : 'main';
    if (el.id) return `${where}#${el.id}`;
    const head = el.querySelector(':scope > summary span, :scope > .card-head h3, :scope > h3, :scope > .card-head h2, :scope h3, :scope h4');
    const label = head ? txt(head).replace(/[\d$,.]+/g, '#').slice(0, 60) : '';
    if (label) return `${where}:${label}`;
    const all = page ? [...page.querySelectorAll(SEL)] : [];
    return `${where}:${all.indexOf(el)}`;
}
const eligible = el => !el.matches(SKIP) && !el.closest('.stub, .w2-doc') && (el.children.length > 0 || el.textContent.trim() !== '');

function applySize(el) {
    const k = keyOf(el);
    el.dataset.rzKey = k;
    if (sizes[k]) { el.style.height = sizes[k] + 'px'; el.classList.add('rz-sized'); }
    else if (el.classList.contains('rz-sized')) { el.style.height = ''; el.classList.remove('rz-sized'); }
}
function addGrip(el) {
    if (el.querySelector(':scope > .rz-grip')) return;
    const g = document.createElement('span');
    g.className = 'rz-grip';
    g.setAttribute('role', 'separator');
    g.setAttribute('aria-orientation', 'horizontal');
    g.setAttribute('aria-label', 'Drag to resize');
    g.title = 'Drag to resize · double-click to reset';
    g.tabIndex = 0;
    el.appendChild(g);
}

/* ---- dragging ---- */
let drag = null, lastTap = 0;
document.addEventListener('pointerdown', e => {
    const g = e.target.closest('.rz-grip');
    if (!g) return;
    const el = g.parentElement;
    e.preventDefault();
    const now = Date.now();
    if (now - lastTap < 350) { reset(el); lastTap = 0; return; }       // double-tap
    lastTap = now;
    drag = { el, g, y: e.clientY, h: el.getBoundingClientRect().height, id: e.pointerId };
    g.setPointerCapture(e.pointerId);
    document.body.classList.add('rz-dragging');
});
document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const h = Math.max(MIN, Math.round(drag.h + (e.clientY - drag.y)));
    drag.el.style.height = h + 'px';
    drag.el.classList.add('rz-sized');
    drag.moved = true;
});
function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const { el, moved } = drag;
    drag = null;
    document.body.classList.remove('rz-dragging');
    if (!moved) return;
    sizes[el.dataset.rzKey || keyOf(el)] = Math.round(el.getBoundingClientRect().height);
    save();
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
document.addEventListener('dblclick', e => { const g = e.target.closest('.rz-grip'); if (g) reset(g.parentElement); });
// keyboard: arrow keys on a focused grip
document.addEventListener('keydown', e => {
    const g = e.target.closest && e.target.closest('.rz-grip');
    if (!g || !['ArrowUp', 'ArrowDown', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    const el = g.parentElement;
    if (e.key === 'Escape') { reset(el); return; }
    const h = Math.max(MIN, Math.round(el.getBoundingClientRect().height + (e.key === 'ArrowDown' ? 40 : -40)));
    el.style.height = h + 'px'; el.classList.add('rz-sized');
    sizes[el.dataset.rzKey || keyOf(el)] = h; save();
});
function reset(el) {
    delete sizes[el.dataset.rzKey || keyOf(el)];
    save();
    el.style.height = '';
    el.classList.remove('rz-sized');
}
function resetAll() {
    sizes = {}; save();
    document.querySelectorAll('.rz-sized').forEach(el => { el.style.height = ''; el.classList.remove('rz-sized'); });
}

/* ---- open every collapsible container ---- */
function openFolds(root) {
    (root.matches && root.matches('details') ? [root] : []).concat([...(root.querySelectorAll ? root.querySelectorAll('details') : [])])
        .forEach(d => { if (!d.dataset.rzOpened) { d.dataset.rzOpened = '1'; d.open = true; } });
}

/* ---- keep everything current as the app redraws ---- */
let queued = false;
function scan() {
    queued = false;
    const main = document.querySelector('main');
    if (!main) return;
    openFolds(main);
    main.querySelectorAll(SEL).forEach(el => {
        if (!eligible(el)) return;
        addGrip(el);
        if (!drag || drag.el !== el) applySize(el);
    });
}
const obs = new MutationObserver(muts => {
    if (queued) return;
    if (muts.every(m => [...m.addedNodes].every(n => n.nodeType === 1 && n.classList.contains('rz-grip')) && !m.removedNodes.length)) return;
    queued = true;
    requestAnimationFrame(scan);
});
document.addEventListener('DOMContentLoaded', () => {
    openFolds(document);
    obs.observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
    scan();
    window.addEventListener('language-changed', () => setTimeout(scan, 50));
});

window.Resize = { resetAll, scan };
})();
