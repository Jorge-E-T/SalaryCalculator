/* =====================================================================
   La Casa De Los Trucos - Payroll: ENGLISH / ESPAÑOL
   ---------------------------------------------------------------------
   Translates everything on screen when Spanish is chosen, including
   text the app draws later (tables, messages, dialogs). Numbers and
   dates inside sentences are kept and dates are written the Spanish
   way. Pay stubs and tax documents keep their own (bilingual/English)
   wording. The Spanish words live in js/i18n-es.js.
   ===================================================================== */
(function () {
'use strict';

const KEY = 'lang';
let lang = localStorage.getItem(KEY) === 'es' ? 'es' : 'en';
const ES = window.I18N_ES || {};
const SKIP = 'script, style, textarea, code, kbd, [data-noi18n], #printArea, .stub, .w2-doc, .festive-badge, .lang-code';
const ATTRS = ['placeholder', 'title', 'aria-label'];

/* ---------------------------------------------------------------------
   Dates and numbers inside text
   --------------------------------------------------------------------- */
const MON = { Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', May: 'may', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sept', Oct: 'oct', Nov: 'nov', Dec: 'dic' };
const MONTH = { January: 'enero', February: 'febrero', March: 'marzo', April: 'abril', May: 'mayo', June: 'junio', July: 'julio', August: 'agosto', September: 'septiembre', October: 'octubre', November: 'noviembre', December: 'diciembre' };
const DAY = { Sunday: 'domingo', Monday: 'lunes', Tuesday: 'martes', Wednesday: 'miércoles', Thursday: 'jueves', Friday: 'viernes', Saturday: 'sábado' };
const MONTH_RE = Object.keys(MONTH).join('|'), MON_RE = Object.keys(MON).join('|'), DAY_RE = Object.keys(DAY).join('|');
const TOKEN = new RegExp([
    `(?:(?:${DAY_RE}), )?(?:${MONTH_RE}) \\d{1,2}, \\d{4}`,        // Sunday, November 29, 2026
    `(?:${DAY_RE}), (?:${MONTH_RE}) \\d{1,2}`,                      // Monday, November 30
    `(?:${MONTH_RE}) \\d{4}`,                                       // November 2026
    `(?:${MON_RE}) \\d{1,2}, \\d{4}`,                               // Nov 29, 2026
    `(?:${MON_RE}) \\d{1,2}(?![\\d,])`,                             // Nov 29
    `[-+]?\\$[\\d,]+(?:\\.\\d+)?`,                                   // $1,234.56
    `\\d+(?:[.,:/-]\\d+)*`                                          // 12  40.5  2026-01-05
].join('|'), 'g');
const DATE_ONLY = new RegExp(`^(?:${DAY_RE}|${MONTH_RE}|${MON_RE})`);

function esDate(s) {
    let m;
    if ((m = s.match(new RegExp(`^(?:(${DAY_RE}), )?(${MONTH_RE}) (\\d{1,2}), (\\d{4})$`)))) return `${m[1] ? DAY[m[1]] + ', ' : ''}${m[3]} de ${MONTH[m[2]]} de ${m[4]}`;
    if ((m = s.match(new RegExp(`^(${DAY_RE}), (${MONTH_RE}) (\\d{1,2})$`)))) return `${DAY[m[1]]}, ${m[3]} de ${MONTH[m[2]]}`;
    if ((m = s.match(new RegExp(`^(${MONTH_RE}) (\\d{4})$`)))) return `${MONTH[m[1]]} de ${m[2]}`;
    if ((m = s.match(new RegExp(`^(${MON_RE}) (\\d{1,2}), (\\d{4})$`)))) return `${m[2]} ${MON[m[1]]} ${m[3]}`;
    if ((m = s.match(new RegExp(`^(${MON_RE}) (\\d{1,2})$`)))) return `${m[2]} ${MON[m[1]]}`;
    return s;
}
function template(s) {
    const vals = [];
    const key = s.replace(TOKEN, v => { vals.push(v); return `{${vals.length - 1}}`; });
    return { key, vals };
}
const fill = (tpl, vals) => tpl.replace(/\{(\d+)\}/g, (_, i) => { const v = vals[+i]; return v == null ? '' : (DATE_ONLY.test(v) ? esDate(v) : v); });

// Sentences with a name in them
const PATTERNS = [
    [/^Edit employee: (.+)$/, 'Editar empleado: $1'],
    [/^Pay stub · (.+)$/, 'Talón de pago · $1'],
    [/^Earnings summary · (.+)$/, 'Resumen de pagos · $1'],
    [/^Form W-2 (\d{4}) · (.+)$/, 'Formulario W-2 $1 · $2'],
    [/^Email to (.+)$/, 'Enviar a $1'],
    [/^Select (?!all\b|a\b|an\b)(.+)$/, 'Seleccionar a $1'],
    [/^Vacation hours a year for (.+)$/, 'Horas de vacaciones al año para $1'],
    [/^Only mark this after (.+?) replied "I agree" \(or signed a paper consent\) after getting the notice\.$/, 'Marque esto solo después de que $1 responda "I agree" (o firme un consentimiento en papel) tras recibir el aviso.'],
    [/^(.+) agreed\?$/, '¿$1 aceptó?'],
    [/^(.+): consent recorded\.$/, '$1: consentimiento registrado.'],
    [/^(.+): consent withdrawn\. Their W-2 will be printed\.$/, '$1: consentimiento retirado. Su W-2 se imprimirá.'],
    [/^(.+): email consent$/, '$1: consentimiento de correo'],
    [/^(.+): vacation hours saved\.$/, '$1: horas de vacaciones guardadas.'],
    [/^If (.+) withdrew consent, press$/, 'Si $1 retiró su consentimiento, presione'],
    [/^(.+) · pay stubs$/, '$1 · talones de pago'],
    [/^Employee · inactive$/, 'Empleado · inactivo'],
    [/^Paper check \(bank on file: (.+)\)$/, 'Cheque en papel (banco registrado: $1)'],
    [/^Direct deposit · (.+?)( \(savings\))?$/, (m, a, b) => `Depósito directo · ${a}${b ? ' (ahorros)' : ''}`],
    [/^(.+) was (\d+) days? ago$/, '$1 fue hace $2 días'],
    [/^(.+) is in (\d+) days?$/, 'Faltan $2 días para $1'],
    [/^Today is (.+)!$/, '¡Hoy es $1!']
];

/* ---------------------------------------------------------------------
   Translate one string (English -> Spanish)
   --------------------------------------------------------------------- */
const cache = new Map();
function tr(s) {
    if (lang !== 'es' || !s) return s;
    const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
    const core = s.trim();
    if (!core || !/[A-Za-z]/.test(core)) return s;
    if (cache.has(core)) { const c = cache.get(core); return c == null ? s : lead + c + trail; }
    let out = null;
    const norm = core.replace(/\s+/g, ' ');
    if (ES[norm] != null) out = ES[norm];
    else {
        const { key, vals } = template(norm);
        if (key !== norm && ES[key] != null) out = fill(ES[key], vals);
        else if (key !== norm && /^\{0\}$/.test(key)) out = DATE_ONLY.test(vals[0]) ? esDate(vals[0]) : null;
        else {
            // "Something:" / "Something." / "✓ Something" variants
            const m = norm.match(/^([^\w$]*)(.*?)([:.…!?]*)$/);
            if (m && (m[1] || m[3])) {
                const inner = m[2];
                if (ES[inner] != null) out = m[1] + ES[inner] + m[3];
                else { const t2 = template(inner); if (t2.key !== inner && ES[t2.key] != null) out = m[1] + fill(ES[t2.key], t2.vals) + m[3]; }
            }
        }
    }
    if (out == null) for (const [re, rep] of PATTERNS) { if (re.test(norm)) { out = norm.replace(re, rep); break; } }
    if (cache.size > 5000) cache.clear();
    cache.set(core, out);
    return out == null ? s : lead + out + trail;
}

/* ---------------------------------------------------------------------
   The page
   --------------------------------------------------------------------- */
const orig = new WeakMap();          // text node -> { en, out }
const origAttr = new WeakMap();      // element -> { attr: { en, out } }
const skipped = el => !!(el && el.closest && el.closest(SKIP));

function doText(node) {
    const p = node.parentElement;
    if (!p || skipped(p)) return;
    if (p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.textContent);   // keep the value in English
    let rec = orig.get(node);
    const cur = node.nodeValue;
    if (!rec || cur !== rec.out) { rec = { en: cur, out: cur }; orig.set(node, rec); }   // new text from the app
    const want = lang === 'es' ? tr(rec.en) : rec.en;
    rec.out = want;
    if (cur !== want) node.nodeValue = want;
}
function doAttrs(el) {
    if (skipped(el)) return;
    let recs = origAttr.get(el);
    ATTRS.forEach(a => {
        if (!el.hasAttribute(a)) return;
        const cur = el.getAttribute(a);
        recs = recs || {};
        let r = recs[a];
        if (!r || cur !== r.out) r = recs[a] = { en: cur, out: cur };
        const want = lang === 'es' ? tr(r.en) : r.en;
        r.out = want;
        if (cur !== want) el.setAttribute(a, want);
    });
    if (recs) origAttr.set(el, recs);
}
function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1 || skipped(root)) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        acceptNode: n => (n.nodeType === 1 && n.matches(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let n;
    while ((n = tw.nextNode())) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
}
let titleEn = document.title;
function doTitle() {
    if (document.title !== titleOut) titleEn = document.title;
    titleOut = lang === 'es' ? tr(titleEn) : titleEn;
    if (document.title !== titleOut) document.title = titleOut;
}
let titleOut = document.title;

let pending = new Set(), scheduled = false;
const obs = new MutationObserver(muts => {
    muts.forEach(m => {
        if (m.type === 'characterData') pending.add(m.target);
        else if (m.type === 'attributes') pending.add(m.target);
        else m.addedNodes.forEach(x => pending.add(x));
    });
    if (!scheduled) { scheduled = true; queueMicrotask(flush); }
});
function flush() {
    scheduled = false;
    const list = [...pending]; pending = new Set();
    list.forEach(n => { if (n.isConnected) { if (n.nodeType === 3) doText(n); else if (n.nodeType === 1 && pending.size < 1e6) { if (n.matches && ATTRS.some(a => n.hasAttribute(a))) doAttrs(n); walk(n); } } });
    doTitle();
}
function start() {
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    new MutationObserver(doTitle).observe(document.querySelector('title'), { childList: true, characterData: true, subtree: true });
}

function set(l) {
    lang = l === 'es' ? 'es' : 'en';
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang;
    cache.clear();
    walk(document.body);
    doTitle();
    const b = document.getElementById('langToggle');
    if (b) { const c = b.querySelector('.lang-code'); if (c) c.textContent = lang === 'es' ? 'EN' : 'ES'; }
    window.dispatchEvent(new Event('language-changed'));
}

// Native pop-ups from the original program
['alert', 'confirm', 'prompt'].forEach(fn => {
    const o = window[fn];
    if (typeof o !== 'function') return;
    window[fn] = function (msg, ...rest) { return o.call(window, typeof msg === 'string' ? tr(msg) : msg, ...rest); };
});

// The English text of an element, even while it shows Spanish (used for sorting)
function textOf(el) {
    let s = '';
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) { const r = orig.get(n); s += r && n.nodeValue === r.out ? r.en : n.nodeValue; }
    return s;
}

document.documentElement.lang = lang;
document.addEventListener('DOMContentLoaded', () => {
    start();
    set(lang);
    const b = document.getElementById('langToggle');
    if (b) b.addEventListener('click', () => set(lang === 'es' ? 'en' : 'es'));
});

window.I18N = { get lang() { return lang; }, set, t: tr, textOf, _template: template };
})();
