/* =====================================================================
   La Casa De Los Trucos - Payroll: SHARED SETTINGS
   ---------------------------------------------------------------------
   Business settings that every device should have (employer details,
   tax settings, vacation policy, filed deadlines). Kept on this device
   and synced through the cloud ("settings" collection) when cloud sync
   is on. Loaded before cloud-sync.js.
   ===================================================================== */
(function () {
'use strict';

const KEY = 'shared.settings.v1';
const listeners = new Set();

function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
}
function write(all) { localStorage.setItem(KEY, JSON.stringify(all)); }
function notify(keys, remote) { listeners.forEach(fn => { try { fn(keys, remote); } catch (e) { console.warn(e); } }); }

const Shared = {
    get(key, fallback) {
        const all = read();
        const v = all[key];
        if (v === undefined) return fallback;
        if (fallback && typeof fallback === 'object' && !Array.isArray(fallback) && v && typeof v === 'object') return { ...fallback, ...v };
        return v;
    },
    set(key, value) {
        const all = read();
        if (value === undefined || value === null) delete all[key]; else all[key] = value;
        write(all);
        notify([key], false);
        window.dispatchEvent(new CustomEvent('shared-settings-local', { detail: { key } }));
    },
    all: read,
    // used by cloud-sync: changes from other devices
    applyRemote(changes) {
        const all = read();
        changes.forEach(({ id, item }) => { if (item && item.key) all[item.key] = item.value; else delete all[id]; });
        write(all);
        notify(changes.map(c => c.id), true);
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
};

// One-time move of the employer details saved by the first W-2 version
try {
    const old = localStorage.getItem('w2.employer');
    if (old && Shared.get('employer') === undefined) Shared.set('employer', JSON.parse(old));
} catch (e) { /* ignore */ }

// Another tab on this device changed settings
window.addEventListener('storage', e => { if (e.key === KEY) notify(Object.keys(read()), true); });

window.Shared = Shared;
})();
