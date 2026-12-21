// Tiny DOM helpers. All text goes in as text nodes, never as HTML.
export const $ = (sel, root = document) => root.querySelector(sel);

/** h('button.primary', { onclick, disabled }, 'Label', child, ...) */
export function h(spec, props, ...children) {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (props instanceof Node || typeof props === 'string' || Array.isArray(props)) { children.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c != null && c !== false));
  return el;
}

/** Replace an element's children, skipping null and false like h() does. */
export const fill = (el, ...children) => el.replaceChildren(...children.flat(3).filter((c) => c != null && c !== false && c !== ''));

const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h16', back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18',
  sound: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11', mute: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4',
  book: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11M9 8h6',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', up: 'M6 14l6-6 6 6', down: 'M6 10l6 6 6-6', grip: 'M8 7h8M8 12h8M8 17h8',
  stamp: 'M9 4h6v5l2 4H7l2-4zM5 17h14M5 20h14M5 13h14v4H5z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6',
  hammer: 'M4 8l4-4 6 6-4 4zM12 12l8 8M9 3l3-1M3 9l-1 3', scribe: 'M20 4l-3-1-9 9 4 4 9-9zM8 12l-5 9 9-5M14 6l4 4', brush: 'M14 4l6 6-7 6-5-5zM8 11l5 5c-2 4-6 5-10 5 2-2 1-3 2-5s1-4 3-5M11 8l5 5',
};
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

/** Modal built on <dialog>. Resolves with the chosen value, or null if dismissed. */
export function modal({ title, body, buttons = [{ label: 'Close', value: null }], wide = false, build }) {
  return new Promise((resolve) => {
    let value = null;
    const close = (v) => { value = v; d.close(); };
    const d = h(`dialog.paper${wide ? '.wide' : ''}`, { 'aria-label': title },
      h('h2', title),
      h('div.dialog-body', build ? build(close) : [].concat(body ?? []).map((t) => (typeof t === 'string' ? h('p', t) : t))),
      buttons.length ? h('div.row.end', buttons.map((b) => h(`button.btn${b.kind ? '.' + b.kind : ''}`, { onclick: () => close(b.value) }, b.label))) : null);
    d.addEventListener('close', () => { d.remove(); resolve(value); });
    document.body.append(d);
    d.showModal();
  });
}
export const confirmBox = (title, body, yes = 'Yes', kind = 'primary') =>
  modal({ title, body, buttons: [{ label: 'Cancel', value: false }, { label: yes, value: true, kind }] });

let toastTimer;
export function toast(text, warn = false) {
  const t = $('#toast');
  t.textContent = text;
  t.className = warn ? 'show warn' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, Math.max(2600, text.length * 55));
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Size a canvas to its CSS box. Returns the pixel ratio, capped. */
export function fitCanvas(canvas, cap) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(cap, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), hh = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
  return dpr;
}
