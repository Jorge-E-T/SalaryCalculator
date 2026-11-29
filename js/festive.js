/* =====================================================================
   La Casa De Los Trucos - Payroll: SEASON & HOLIDAY ANIMATIONS
   ---------------------------------------------------------------------
   A light canvas animation behind the cards (it never covers numbers):
   the current season (snow, petals, fireflies, leaves) mixed with the
   closest holiday (fireworks, hearts, shamrocks, eggs, bats, leaves and
   acorns, Christmas snow and lights...). A greeting shows in the menu
   and on Home. Turn it off in Settings → Appearance. Respects
   "reduce motion", pauses when the app is hidden.
   ===================================================================== */
(function () {
'use strict';

const KEY = 'festive.on';
const isOn = () => localStorage.getItem(KEY) !== '0';
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lang = () => (window.I18N && window.I18N.lang === 'es' ? 'es' : 'en');

function ymd(d) { const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function nthWeekday(y, m, wd, k) { const d = new Date(y, m - 1, 1); while (d.getDay() !== wd) d.setDate(d.getDate() + 1); d.setDate(d.getDate() + 7 * (k - 1)); return d; }
function lastWeekday(y, m, wd) { const d = new Date(y, m, 0); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return d; }
function easter(y) {   // Anonymous Gregorian computus
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const hh = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - hh - k) % 7, m = Math.floor((a + 11 * hh + 22 * l) / 451);
    const month = Math.floor((hh + l - 7 * m + 114) / 31), day = ((hh + l - 7 * m + 114) % 31) + 1;
    return new Date(y, month - 1, day);
}

const HOLIDAYS = [
    { id: 'newyear', date: y => new Date(y, 0, 1), name: "New Year's Day", es: 'Año Nuevo', greet: 'Happy New Year!', greetEs: '¡Feliz Año Nuevo!', emoji: '🎆' },
    { id: 'kings', date: y => new Date(y, 0, 6), name: 'Three Kings Day', es: 'Día de Reyes', greet: 'Happy Three Kings Day!', greetEs: '¡Feliz Día de Reyes!', emoji: '👑' },
    { id: 'valentine', date: y => new Date(y, 1, 14), name: "Valentine's Day", es: 'San Valentín', greet: "Happy Valentine's Day!", greetEs: '¡Feliz Día de San Valentín!', emoji: '❤️' },
    { id: 'patrick', date: y => new Date(y, 2, 17), name: "St. Patrick's Day", es: 'San Patricio', greet: "Happy St. Patrick's Day!", greetEs: '¡Feliz Día de San Patricio!', emoji: '☘️' },
    { id: 'easter', date: easter, name: 'Easter', es: 'Pascua', greet: 'Happy Easter!', greetEs: '¡Felices Pascuas!', emoji: '🐣' },
    { id: 'mother', date: y => nthWeekday(y, 5, 0, 2), name: "Mother's Day", es: 'Día de las Madres', greet: "Happy Mother's Day!", greetEs: '¡Feliz Día de las Madres!', emoji: '💐' },
    { id: 'memorial', date: y => lastWeekday(y, 5, 1), name: 'Memorial Day', es: 'Día de los Caídos', greet: 'Honoring those who served', greetEs: 'Honramos a quienes sirvieron', emoji: '🇺🇸' },
    { id: 'father', date: y => nthWeekday(y, 6, 0, 3), name: "Father's Day", es: 'Día de los Padres', greet: "Happy Father's Day!", greetEs: '¡Feliz Día de los Padres!', emoji: '👔' },
    { id: 'july4', date: y => new Date(y, 6, 4), name: 'Independence Day', es: 'Día de la Independencia', greet: 'Happy 4th of July!', greetEs: '¡Feliz 4 de Julio!', emoji: '🎆' },
    { id: 'labor', date: y => nthWeekday(y, 9, 1, 1), name: 'Labor Day', es: 'Día del Trabajo', greet: 'Happy Labor Day!', greetEs: '¡Feliz Día del Trabajo!', emoji: '🛠️' },
    { id: 'halloween', date: y => new Date(y, 9, 31), name: 'Halloween', es: 'Halloween', greet: 'Happy Halloween!', greetEs: '¡Feliz Halloween!', emoji: '🎃' },
    { id: 'thanksgiving', date: y => nthWeekday(y, 11, 4, 4), name: 'Thanksgiving', es: 'Acción de Gracias', greet: 'Happy Thanksgiving!', greetEs: '¡Feliz Día de Acción de Gracias!', emoji: '🦃' },
    { id: 'christmas', date: y => new Date(y, 11, 25), name: 'Christmas', es: 'Navidad', greet: 'Merry Christmas!', greetEs: '¡Feliz Navidad!', emoji: '🎄' }
];
const SEASONS = {
    winter: { en: 'Winter', es: 'Invierno' }, spring: { en: 'Spring', es: 'Primavera' },
    summer: { en: 'Summer', es: 'Verano' }, autumn: { en: 'Fall', es: 'Otoño' }
};
function seasonOf(d) {
    const md = (d.getMonth() + 1) * 100 + d.getDate();
    if (md >= 1221 || md < 320) return 'winter';
    if (md < 621) return 'spring';
    if (md < 922) return 'summer';
    return 'autumn';
}

// The closest holiday (before or after today); ties go to the one coming up
function closestHoliday(now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let best = null;
    HOLIDAYS.forEach(H => [-1, 0, 1].forEach(k => {
        const d = H.date(today.getFullYear() + k);
        const days = Math.round((d - today) / 86400000);
        const score = Math.abs(days) - (days >= 0 ? 0.5 : 0);
        if (!best || score < best.score) best = { H, d, days, score };
    }));
    return best;
}

function current() {
    const now = new Date();
    const c = closestHoliday(now);
    const es = lang() === 'es';
    const season = seasonOf(now);
    const test = new URLSearchParams(location.search).get('holiday');     // ?holiday=halloween to preview
    const H = test ? (HOLIDAYS.find(x => x.id === test) || c.H) : c.H;
    return {
        season, seasonName: SEASONS[season][es ? 'es' : 'en'],
        holiday: { id: H.id, name: es ? H.es : H.name, greeting: es ? H.greetEs : H.greet, emoji: H.emoji, date: ymd(c.d), days: test ? 0 : c.days }
    };
}

/* ---------------------------------------------------------------------
   Shapes
   --------------------------------------------------------------------- */
const TAU = Math.PI * 2;
function star(ctx, r, pts = 5, inner = 0.45) {
    ctx.beginPath();
    for (let i = 0; i < pts * 2; i++) { const a = i * Math.PI / pts - Math.PI / 2, rr = i % 2 ? r * inner : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
}
function heart(ctx, s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.05, 0, -s * 0.45);
    ctx.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
    ctx.fill();
}
const DRAW = {
    snow(ctx, p) {
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, p.size / 5); ctx.lineCap = 'round';
        if (p.size < 5) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, p.size / 2, 0, TAU); ctx.fill(); return; }
        for (let i = 0; i < 6; i++) {
            ctx.rotate(TAU / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, p.size);
            ctx.moveTo(0, p.size * 0.55); ctx.lineTo(p.size * 0.25, p.size * 0.75); ctx.moveTo(0, p.size * 0.55); ctx.lineTo(-p.size * 0.25, p.size * 0.75); ctx.stroke();
        }
    },
    leaf(ctx, p) {
        const s = p.size; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(s * 0.9, -s * 0.5, s * 0.7, s * 0.6, 0, s); ctx.bezierCurveTo(-s * 0.7, s * 0.6, -s * 0.9, -s * 0.5, 0, -s); ctx.fill();
        ctx.strokeStyle = 'rgba(80,40,10,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.lineTo(0, s * 1.25); ctx.stroke();
    },
    petal(ctx, p) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(0, 0, p.size * 0.5, p.size, 0, 0, TAU); ctx.fill(); },
    glow(ctx, p) {
        const a = 0.35 + 0.65 * Math.abs(Math.sin(p.t * 1.7 + p.seed));
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.2);
        g.addColorStop(0, p.color.replace('A', a.toFixed(2))); g.addColorStop(1, p.color.replace('A', '0'));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, p.size * 2.2, 0, TAU); ctx.fill();
    },
    heart(ctx, p) { ctx.fillStyle = p.color; heart(ctx, p.size); },
    star(ctx, p) { ctx.fillStyle = p.color; ctx.globalAlpha *= 0.55 + 0.45 * Math.abs(Math.sin(p.t * 2 + p.seed)); star(ctx, p.size); },
    shamrock(ctx, p) {
        ctx.fillStyle = p.color;
        for (let i = 0; i < 3; i++) { ctx.save(); ctx.rotate(i * TAU / 3); ctx.translate(0, -p.size * 0.42); heart(ctx, p.size * 0.55); ctx.restore(); }
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1.2, p.size / 7); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(p.size * 0.2, p.size * 0.7, p.size * 0.1, p.size * 1.1); ctx.stroke();
    },
    coin(ctx, p) {
        ctx.scale(Math.max(0.15, Math.abs(Math.cos(p.t * 2 + p.seed))), 1);
        ctx.fillStyle = '#E2B13C'; ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#B8861B'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, p.size * 0.7, 0, TAU); ctx.stroke();
    },
    egg(ctx, p) {
        const s = p.size;
        ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, s * 0.72, s, 0, 0, TAU); ctx.fillStyle = p.color; ctx.fill(); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-s, -s * 0.15, s * 2, s * 0.22);
        ctx.fillStyle = p.color2 || 'rgba(255,255,255,.5)'; ctx.fillRect(-s, s * 0.3, s * 2, s * 0.12); ctx.restore();
    },
    flower(ctx, p) {
        ctx.fillStyle = p.color;
        for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.ellipse(0, -p.size * 0.55, p.size * 0.32, p.size * 0.55, 0, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#F2C230'; ctx.beginPath(); ctx.arc(0, 0, p.size * 0.28, 0, TAU); ctx.fill();
    },
    confetti(ctx, p) { ctx.fillStyle = p.color; ctx.scale(1, Math.cos(p.t * 4 + p.seed)); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); },
    bat(ctx, p) {
        const s = p.size, f = Math.sin(p.t * 9 + p.seed);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.15);
        ctx.quadraticCurveTo(-s * 0.5, -s * (0.4 + 0.5 * f), -s * 1.2, -s * (0.1 + 0.6 * f));
        ctx.quadraticCurveTo(-s * 0.9, s * 0.05, -s * 0.75, s * 0.25);
        ctx.quadraticCurveTo(-s * 0.5, s * 0.05, -s * 0.3, s * 0.3);
        ctx.quadraticCurveTo(0, s * 0.15, s * 0.3, s * 0.3);
        ctx.quadraticCurveTo(s * 0.5, s * 0.05, s * 0.75, s * 0.25);
        ctx.quadraticCurveTo(s * 0.9, s * 0.05, s * 1.2, -s * (0.1 + 0.6 * f));
        ctx.quadraticCurveTo(s * 0.5, -s * (0.4 + 0.5 * f), 0, -s * 0.15);
        ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, s * 0.22, 0, TAU); ctx.fill();
    },
    ghost(ctx, p) {
        const s = p.size;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.6, Math.PI, 0);
        ctx.lineTo(s * 0.6, s * 0.7);
        for (let i = 0; i < 4; i++) { const x = s * 0.6 - (i + 1) * s * 0.3; ctx.quadraticCurveTo(x + s * 0.15, s * (i % 2 ? 0.9 : 0.5), x, s * 0.7); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(36,26,40,.8)'; ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.25, s * 0.09, 0, TAU); ctx.arc(s * 0.2, -s * 0.25, s * 0.09, 0, TAU); ctx.fill();
    },
    pumpkin(ctx, p) {
        const s = p.size;
        ctx.fillStyle = '#E8892B';
        [-0.45, 0.45, 0].forEach(dx => { ctx.beginPath(); ctx.ellipse(dx * s, 0, s * 0.5, s * 0.62, 0, 0, TAU); ctx.fill(); });
        ctx.fillStyle = 'rgba(160,70,10,.35)'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.18, s * 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#4F6B2A'; ctx.fillRect(-s * 0.08, -s * 0.85, s * 0.16, s * 0.28);
    },
    acorn(ctx, p) {
        const s = p.size;
        ctx.fillStyle = '#B07A3B'; ctx.beginPath(); ctx.ellipse(0, s * 0.2, s * 0.45, s * 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#6E4A22'; ctx.beginPath(); ctx.ellipse(0, -s * 0.3, s * 0.55, s * 0.3, 0, 0, TAU); ctx.fill();
        ctx.fillRect(-s * 0.05, -s * 0.75, s * 0.1, s * 0.25);
    },
    crown(ctx, p) {
        const s = p.size; ctx.fillStyle = '#E2B13C';
        ctx.beginPath(); ctx.moveTo(-s, s * 0.5); ctx.lineTo(-s, -s * 0.3); ctx.lineTo(-s * 0.5, s * 0.1); ctx.lineTo(0, -s * 0.6); ctx.lineTo(s * 0.5, s * 0.1); ctx.lineTo(s, -s * 0.3); ctx.lineTo(s, s * 0.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#8E2F43'; ctx.beginPath(); ctx.arc(0, s * 0.2, s * 0.13, 0, TAU); ctx.fill();
    },
    spark(ctx, p) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(0, 0, p.size, 0, TAU); ctx.fill(); }
};

/* ---------------------------------------------------------------------
   Themes: which shapes, how they move, colours
   --------------------------------------------------------------------- */
const dark = () => document.documentElement.classList.contains('dark');
const pick = a => a[Math.floor(Math.random() * a.length)];
function THEME(id) {
    const snowC = () => dark() ? 'rgba(255,255,255,.85)' : 'rgba(120,150,185,.55)';
    const T = {
        winter: [{ k: 'snow', n: 14, move: 'fall', size: [2.5, 7], speed: [14, 30], color: snowC }],
        spring: [{ k: 'petal', n: 12, move: 'fall', size: [4, 7], speed: [14, 26], color: () => pick(['rgba(240,150,180,.7)', 'rgba(250,190,210,.75)', 'rgba(255,255,255,.8)']) }],
        summer: [{ k: 'glow', n: 12, move: 'drift', size: [2.5, 4.5], speed: [6, 14], color: () => pick(['rgba(255,200,60,A)', 'rgba(255,170,40,A)', 'rgba(180,230,90,A)']) }],
        autumn: [{ k: 'leaf', n: 10, move: 'fall', size: [7, 12], speed: [16, 30], color: () => pick(['rgba(214,110,40,.75)', 'rgba(190,70,40,.7)', 'rgba(220,160,50,.75)', 'rgba(150,90,40,.7)']) }],
        newyear: [{ k: 'confetti', n: 22, move: 'fall', size: [6, 10], speed: [30, 60], color: () => pick(['#E2B13C', '#C0C0C8', '#E8892B', '#8E5AA8', '#2F5D8C']) }, { k: 'fireworks', palette: ['#E2B13C', '#F4E4B0', '#E8892B', '#B57AD0'] }],
        kings: [{ k: 'star', n: 14, move: 'fall', size: [4, 8], speed: [8, 16], color: () => pick(['#E2B13C', '#F0CF6A']) }, { k: 'crown', n: 3, move: 'fall', size: [9, 12], speed: [10, 16] }],
        valentine: [{ k: 'heart', n: 18, move: 'rise', size: [6, 12], speed: [16, 34], color: () => pick(['rgba(214,40,80,.7)', 'rgba(240,110,150,.75)', 'rgba(190,30,60,.65)']) }],
        patrick: [{ k: 'shamrock', n: 14, move: 'fall', size: [8, 13], speed: [14, 26], color: () => pick(['rgba(46,140,70,.75)', 'rgba(70,170,90,.7)', 'rgba(30,110,60,.75)']) }, { k: 'coin', n: 5, move: 'fall', size: [5, 7], speed: [20, 30] }],
        easter: [{ k: 'egg', n: 12, move: 'fall', size: [8, 12], speed: [14, 24], color: () => pick(['#F6B3C8', '#A8D8F0', '#F8E08E', '#B9E3A8', '#D3B8F0']), color2: () => pick(['#E8892B', '#8E5AA8', '#2F5D8C']) }, { k: 'flower', n: 5, move: 'fall', size: [6, 9], speed: [12, 20], color: () => pick(['#F6B3C8', '#fff']) }],
        mother: [{ k: 'flower', n: 14, move: 'fall', size: [7, 11], speed: [12, 22], color: () => pick(['rgba(240,120,160,.75)', 'rgba(200,130,220,.7)', 'rgba(250,180,90,.75)']) }, { k: 'heart', n: 6, move: 'rise', size: [5, 8], speed: [14, 22], color: () => 'rgba(214,40,80,.6)' }],
        memorial: [{ k: 'star', n: 16, move: 'fall', size: [4, 8], speed: [8, 14], color: () => pick(['#B22234', '#3C3B6E', dark() ? '#fff' : '#9AA3B5']) }],
        father: [{ k: 'confetti', n: 16, move: 'fall', size: [6, 9], speed: [24, 44], color: () => pick(['#2F5D8C', '#3C3B6E', '#5C8FC2', '#E8892B']) }, { k: 'star', n: 6, move: 'fall', size: [4, 7], speed: [10, 16], color: () => '#2F5D8C' }],
        july4: [{ k: 'star', n: 12, move: 'fall', size: [4, 8], speed: [10, 18], color: () => pick(['#B22234', '#3C3B6E', dark() ? '#fff' : '#9AA3B5']) }, { k: 'fireworks', palette: ['#B22234', '#E8EEF5', '#3C6EB4', '#F4E4B0'] }],
        labor: [{ k: 'confetti', n: 18, move: 'fall', size: [6, 9], speed: [24, 44], color: () => pick(['#E8892B', '#2F5D8C', '#2E7A4F', '#E2B13C']) }],
        halloween: [{ k: 'bat', n: 7, move: 'fly', size: [10, 16], speed: [40, 80], color: () => dark() ? 'rgba(10,6,14,.9)' : 'rgba(36,26,40,.8)' }, { k: 'ghost', n: 4, move: 'rise', size: [10, 14], speed: [10, 18], color: () => dark() ? 'rgba(255,255,255,.75)' : 'rgba(200,200,215,.75)' }, { k: 'pumpkin', n: 4, move: 'fall', size: [9, 13], speed: [14, 22] }],
        thanksgiving: [{ k: 'leaf', n: 14, move: 'fall', size: [8, 13], speed: [16, 30], color: () => pick(['rgba(190,70,30,.8)', 'rgba(214,120,40,.8)', 'rgba(160,50,40,.75)', 'rgba(220,170,60,.8)']) }, { k: 'acorn', n: 5, move: 'fall', size: [7, 9], speed: [22, 32] }],
        christmas: [{ k: 'snow', n: 20, move: 'fall', size: [2.5, 8], speed: [14, 32], color: snowC }, { k: 'star', n: 5, move: 'fall', size: [5, 8], speed: [8, 14], color: () => '#E2B13C' }]
    };
    return T[id] || [];
}

/* ---------------------------------------------------------------------
   Engine: one or more "stages" (the full page behind the cards, and
   the Home welcome card), drawn by one animation loop
   --------------------------------------------------------------------- */
const rnd = (a, b) => a + Math.random() * (b - a);
let stages = [], raf = 0, last = 0, running = false;

function makeStage(canvas, sizeOf, density) {
    return { canvas, ctx: canvas.getContext('2d'), sizeOf, density, W: 0, H: 0, dpr: 1, parts: [], bursts: [], fw: null, fwTimer: 0.4 };
}
function spawn(st, spec, initial) {
    const { W, H } = st;
    const p = { k: spec.k, move: spec.move, size: rnd(...spec.size), speed: rnd(...spec.speed), color: spec.color ? spec.color() : null, color2: spec.color2 ? spec.color2() : null, seed: Math.random() * 10, t: 0, rot: rnd(0, TAU), vr: rnd(-1, 1), spec };
    if (p.move === 'fall') { p.x = rnd(0, W); p.y = initial ? rnd(-H, H) : rnd(-60, -20); }
    else if (p.move === 'rise') { p.x = rnd(0, W); p.y = initial ? rnd(0, H * 1.5) : H + rnd(20, 60); }
    else if (p.move === 'fly') { p.dir = Math.random() < 0.5 ? 1 : -1; p.x = initial ? rnd(0, W) : (p.dir > 0 ? -40 : W + 40); p.y = rnd(H * 0.08, H * 0.75); p.rot = 0; p.vr = 0; }
    else { p.x = rnd(0, W); p.y = rnd(0, H); p.vx = rnd(-1, 1); p.vy = rnd(-1, 1); }
    return p;
}
function resizeStage(st) {
    const r = st.sizeOf();
    st.dpr = Math.min(2, window.devicePixelRatio || 1);
    st.W = Math.max(1, r.w); st.H = Math.max(1, r.h);
    st.canvas.width = Math.round(st.W * st.dpr); st.canvas.height = Math.round(st.H * st.dpr);
    st.canvas.style.width = st.W + 'px'; st.canvas.style.height = st.H + 'px';
}
function buildStage(st) {
    st.parts = []; st.bursts = []; st.fw = null;
    const F = current();
    const scale = Math.max(0.35, Math.min(1.4, (st.W * st.H) / (1400 * 900))) * st.density;
    const specs = [...THEME(F.season).map(x => ({ ...x, n: Math.round(x.n * 0.6) })), ...THEME(F.holiday.id)];
    specs.forEach(x => {
        if (x.k === 'fireworks') { st.fw = x.palette; return; }
        const count = Math.max(1, Math.round(x.n * scale));
        for (let i = 0; i < count; i++) st.parts.push(spawn(st, x, true));
    });
}
function burst(st) {
    const x = rnd(st.W * 0.15, st.W * 0.85), y = rnd(st.H * 0.15, st.H * 0.55), col = pick(st.fw);
    const N = st.W < 900 ? 26 : 34;
    for (let i = 0; i < N; i++) { const a = i / N * TAU, v = rnd(50, 110); st.bursts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, color: col, size: rnd(1.6, 2.6) }); }
}
function step(st, dt) {
    const { ctx, W, H, dpr } = st;
    if (!st.canvas.isConnected || st.canvas.offsetParent === null && st.canvas.style.position !== 'fixed') return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < st.parts.length; i++) {
        const p = st.parts[i];
        p.t += dt;
        if (p.move === 'fall') { p.y += p.speed * dt; p.x += Math.sin(p.t * 0.9 + p.seed) * 18 * dt; p.rot += p.vr * dt; if (p.y > H + 40) st.parts[i] = spawn(st, p.spec, false); }
        else if (p.move === 'rise') { p.y -= p.speed * dt; p.x += Math.sin(p.t * 1.1 + p.seed) * 16 * dt; p.rot = Math.sin(p.t + p.seed) * 0.3; if (p.y < -40) st.parts[i] = spawn(st, p.spec, false); }
        else if (p.move === 'fly') { p.x += p.dir * p.speed * dt; p.y += Math.sin(p.t * 2.2 + p.seed) * 22 * dt; if (p.x < -60 || p.x > W + 60) st.parts[i] = spawn(st, p.spec, false); }
        else { p.vx += rnd(-8, 8) * dt; p.vy += rnd(-8, 8) * dt; p.vx *= 0.98; p.vy *= 0.98; p.x += p.vx * p.speed * dt; p.y += (p.vy * p.speed - 3) * dt; if (p.x < -20) p.x = W + 20; if (p.x > W + 20) p.x = -20; if (p.y < -20) p.y = H + 20; if (p.y > H + 20) p.y = -20; }
        const q = st.parts[i];
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.globalAlpha = 0.9;
        (DRAW[q.k] || DRAW.spark)(ctx, q);
        ctx.restore();
    }
    if (st.fw) {
        st.fwTimer -= dt;
        if (st.fwTimer <= 0) { burst(st); st.fwTimer = rnd(1.4, 2.8); }
        for (let i = st.bursts.length - 1; i >= 0; i--) {
            const b = st.bursts[i];
            b.vy += 40 * dt; b.vx *= 0.985; b.vy *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt * 0.7;
            if (b.life <= 0) { st.bursts.splice(i, 1); continue; }
            ctx.globalAlpha = Math.max(0, b.life) * 0.85; ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.size, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
    }
}
function frame(ts) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (ts - last < 30) return;          // ~30 fps is plenty
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;
    stages.forEach(st => step(st, dt));
}
function shouldRun() { return isOn() && !reduced() && document.visibilityState === 'visible' && !document.body.classList.contains('compact') && !document.body.classList.contains('printing'); }
function pageStage() {
    let st = stages.find(x => x.id === 'page');
    if (!st) {
        const c = document.createElement('canvas');
        c.className = 'festive-canvas';
        c.setAttribute('aria-hidden', 'true');
        document.body.prepend(c);
        st = makeStage(c, () => ({ w: window.innerWidth, h: window.innerHeight }), 1);
        st.id = 'page';
        stages.push(st);
    }
    return st;
}
// The Home welcome card gets its own, livelier stage
function heroStage() {
    const hero = document.getElementById('homeHero');
    stages = stages.filter(x => x.id !== 'hero' || (x.canvas.isConnected && x.canvas.parentElement === hero));
    if (!hero || !shouldRun()) return;
    if (stages.some(x => x.id === 'hero')) return;
    const c = document.createElement('canvas');
    c.className = 'festive-hero';
    c.setAttribute('aria-hidden', 'true');
    hero.prepend(c);
    const st = makeStage(c, () => ({ w: hero.clientWidth, h: hero.clientHeight }), 2.6);
    st.id = 'hero';
    resizeStage(st); buildStage(st);
    stages.push(st);
}
function start() {
    if (running || !shouldRun()) return;
    const st = pageStage();
    st.canvas.hidden = false;
    stages.forEach(x => { x.canvas.hidden = false; resizeStage(x); buildStage(x); });
    heroStage();
    running = true; last = 0;
    raf = requestAnimationFrame(frame);
}
function stop() {
    running = false; cancelAnimationFrame(raf);
    stages.forEach(x => { x.ctx.setTransform(1, 0, 0, 1, 0, 0); x.ctx.clearRect(0, 0, x.canvas.width, x.canvas.height); x.canvas.hidden = true; });
}
function refresh() { stop(); start(); decorate(); }
function rebuild() { stages.forEach(x => { resizeStage(x); buildStage(x); }); }

/* ---------------------------------------------------------------------
   Greeting in the menu + Christmas lights
   --------------------------------------------------------------------- */
function decorate() {
    const F = current();
    document.body.dataset.season = F.season;
    document.body.dataset.holiday = F.holiday.id;
    const side = document.querySelector('.side-brand');
    let badge = document.getElementById('festiveBadge');
    if (side && !badge) {
        badge = document.createElement('div');
        badge.id = 'festiveBadge';
        badge.className = 'festive-badge';
        side.insertAdjacentElement('afterend', badge);
    }
    if (badge) {
        const d = F.holiday.days;
        const when = d === 0 ? (lang() === 'es' ? 'hoy' : 'today') : d > 0 ? (lang() === 'es' ? `en ${d} día${d === 1 ? '' : 's'}` : `in ${d} day${d === 1 ? '' : 's'}`) : (lang() === 'es' ? `hace ${-d} día${d === -1 ? '' : 's'}` : `${-d} day${d === -1 ? '' : 's'} ago`);
        badge.innerHTML = `<span class="fb-emoji" aria-hidden="true">${F.holiday.emoji}</span><span><b>${F.holiday.greeting}</b><small>${F.holiday.name} · ${when}</small></span>`;
        badge.title = F.seasonName;
        badge.hidden = !isOn();
    }
    let lights = document.getElementById('festiveLights');
    const want = isOn() && F.holiday.id === 'christmas';
    if (want && !lights) {
        lights = document.createElement('div');
        lights.id = 'festiveLights';
        lights.className = 'festive-lights';
        lights.setAttribute('aria-hidden', 'true');
        lights.innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="--i:${i}"></i>`).join('');
        const top = document.querySelector('.topbar');
        if (top) top.appendChild(lights);
    } else if (!want && lights) lights.remove();
}

function setOn(on) { localStorage.setItem(KEY, on ? '1' : '0'); refresh(); window.dispatchEvent(new Event('festive-changed')); }

document.addEventListener('DOMContentLoaded', () => {
    decorate();
    setTimeout(start, 600);
    let rz = 0;
    window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (running) rebuild(); }, 200); });
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? start() : stop()));
    window.addEventListener('beforeprint', stop);
    window.addEventListener('afterprint', () => setTimeout(start, 300));
    if (window.matchMedia) window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', refresh);
    window.addEventListener('theme-changed', () => { if (running) rebuild(); });
    window.addEventListener('home-hero-drawn', () => { if (running) heroStage(); });
    window.addEventListener('language-changed', decorate);
    // midnight: holiday may change
    setInterval(() => decorate(), 60 * 60 * 1000);
});

window.Festive = { current, closestHoliday, setOn, isOn, refresh, HOLIDAYS, heroStage };
})();
