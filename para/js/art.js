// Every picture in the game, drawn here as SVG. Nothing is loaded from outside.
import { COLORS } from './engine.js';

const svg = (body, cls = '', box = '0 0 48 48') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true" focusable="false">${body}</svg>`;
const K = '#14214f', C = '#ffffff';

/* ---------- player tokens: ink drawing on an enamel disc ---------- */
const TOKEN = {
  taxi: `<path fill="${K}" d="M14.5 22c.6-5.4 2-8.6 4-9.4 2.8-1 8.2-1 11 0 2 .8 3.4 4 4 9.4 2.6.8 3.9 2.6 3.9 5.2v6c0 .9-.6 1.5-1.5 1.5H34v1.8c0 .9-.6 1.5-1.5 1.5h-2c-.9 0-1.5-.6-1.5-1.5v-1.8H19v1.8c0 .9-.6 1.5-1.5 1.5h-2c-.9 0-1.5-.6-1.5-1.5v-1.8h-1.9c-.9 0-1.5-.6-1.5-1.5v-6c0-2.6 1.3-4.4 3.9-5.2z"/><path fill="${C}" d="M17.6 21.5c.5-3.8 1.2-5.7 2.2-6.1 2-.7 6.4-.7 8.4 0 1 .4 1.7 2.3 2.2 6.1z"/><circle cx="15.3" cy="28" r="2.5" fill="${C}"/><circle cx="32.7" cy="28" r="2.5" fill="${C}"/><path stroke="${C}" stroke-width="1.5" stroke-linecap="round" d="M20.5 27h7M20.5 30h7"/><rect x="21" y="9" width="6" height="3" rx="1" fill="${K}"/>`,
  tram: `<path fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round" d="M24 12V8.5M19 8.5h10"/><rect x="13" y="11.5" width="22" height="24" rx="4" fill="${K}"/><path fill="${C}" d="M16 17h7v8h-7zM25 17h7v8h-7z"/><rect x="19" y="13.2" width="10" height="2" rx="1" fill="${C}"/><circle cx="24" cy="30" r="2.4" fill="${C}"/><path stroke="${K}" stroke-width="2.5" stroke-linecap="round" d="M17 38.5h14"/>`,
  bhaar: `<path fill="${K}" d="M13.5 19h21l-3.3 16.2c-.3 1.6-1.5 2.8-3.2 2.8h-8c-1.7 0-2.9-1.2-3.2-2.8z"/><ellipse cx="24" cy="19" rx="11" ry="3.6" fill="${K}"/><ellipse cx="24" cy="19" rx="8.4" ry="2" fill="${C}"/><path fill="none" stroke="${C}" stroke-width="1.3" opacity=".55" d="M16 25.5c5 1.5 11 1.5 16 0M17 30.5c4.5 1.3 9.5 1.3 14 0"/><path fill="none" stroke="${K}" stroke-width="2" stroke-linecap="round" d="M20 13c-1.5-2 1.5-3 0-5M26.5 13c-1.5-2 1.5-3 0-5"/>`,
  ilish: `<path fill="${K}" d="M8.5 24.5C13 17 20 14.5 27 17c3.5 1.2 6 3.3 8 5.4l5.5-5.2c-.8 3-1 5-1 7.3s.2 4.3 1 7.3L35 26.6c-2 2.1-4.5 4.2-8 5.4-7 2.5-14 0-18.5-7.5z"/><circle cx="14.5" cy="22.8" r="1.7" fill="${C}"/><path fill="none" stroke="${C}" stroke-width="1.4" stroke-linecap="round" d="M19 19.5c2 3 2 7 0 10M24 20.5c1.5 2.5 1.5 5.5 0 8M28.7 22c.9 1.6.9 3.4 0 5"/>`,
  cat: `<path fill="${K}" d="M12.5 11.5c0-1.3 1.3-1.9 2.3-1.1l5 4.3a17 17 0 0 1 8.4 0l5-4.3c1-.8 2.3-.2 2.3 1.1v13c0 7-4.8 12.5-11.5 12.5S12.5 31.5 12.5 24.5z"/><ellipse cx="19" cy="24" rx="2.3" ry="3" fill="${C}"/><ellipse cx="29" cy="24" rx="2.3" ry="3" fill="${C}"/><path fill="${K}" d="M18.4 21.5h1.2v5h-1.2zM28.4 21.5h1.2v5h-1.2z"/><path fill="${C}" d="M22.3 29.5h3.4L24 31.5z"/><path stroke="${K}" stroke-width="1.5" stroke-linecap="round" d="M9 27l-3-.7M9 30.5l-3 .8M39 27l3-.7M39 30.5l3 .8"/>`,
  rosogolla: `<circle cx="18" cy="20" r="7" fill="${C}" stroke="${K}" stroke-width="2"/><circle cx="30.5" cy="20.5" r="7" fill="${C}" stroke="${K}" stroke-width="2"/><circle cx="24" cy="15" r="6.5" fill="${C}" stroke="${K}" stroke-width="2"/><path fill="${K}" d="M9 23.5h30c0 8-5 13-11 14v1.5h-8V37.5c-6-1-11-6-11-14z"/><path stroke="${C}" stroke-width="1.5" stroke-linecap="round" opacity=".6" d="M14 28c1 3 3 5 6 6"/>`,
  football: `<circle cx="24" cy="24" r="13" fill="${C}" stroke="${K}" stroke-width="2.2"/><path fill="${K}" d="M24 18.2l5.5 4-2.1 6.5h-6.8l-2.1-6.5zM24 11l3.3 2.2L24 15.6l-3.3-2.4zM36.6 21.2l-1.5 4.3-3.2-1.3-.2-3.8zM31.6 34.2l-4.2.9.2-3.6 3.2-1.6zM16.4 34.2l4.2.9-.2-3.6-3.2-1.6zM11.4 21.2l1.5 4.3 3.2-1.3.2-3.8z"/>`,
  ghuri: `<path fill="${K}" d="M24 6.5L38 21 24 35.5 10 21z"/><path fill="${C}" d="M24 10.5L34.2 21H24z" opacity=".95"/><path fill="${C}" d="M24 31.5L13.8 21H24z" opacity=".95"/><path fill="none" stroke="${K}" stroke-width="1.5" d="M24 6.5v29M10.5 21c8-6 19-6 27 0"/><path fill="${K}" d="M24 34l-4.5 6.5h9z"/>`,
};
export const token = (name, cls = 'token') => svg(`<circle cx="24" cy="24" r="22.5" fill="${COLORS[name]}" stroke="#fff" stroke-width="3"/>${TOKEN[name]}`, cls);

/* ---------- tile icons ---------- */
const o = (d, a = 1) => `<path fill="currentColor" opacity="${a}" d="${d}"/>`;
const l = (d, w = 2.4, a = 1) => `<path fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${a}" d="${d}"/>`;
const c = (x, y, r, a = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" opacity="${a}"/>`;
const ICON = {
  train: o('M12 8c0-2 1.5-3.5 4-4 5-.9 11-.9 16 0 2.5.5 4 2 4 4v24c0 3-2 5-5 5H17c-3 0-5-2-5-5z', .55) + o('M15.5 11h17v9h-17z') + c(18, 29, 2.6) + c(30, 29, 2.6) + l('M17 38l-4 6M31 38l4 6M14 42h20', 2.4),
  metro: o('M8 12c0-4 3-6 7-6h18c4 0 7 2 7 6v28H8z', .4) + o('M13 15h9v11h-9zM26 15h9v11h-9z') + c(15.5, 33, 2.4) + c(32.5, 33, 2.4) + l('M20 33h8M5 43h38', 2.4),
  plane: o('M24 3c2.2 0 3.5 3 3.5 7v7L43 27v4.5l-15.5-4.7V36l5 4v3.5L24 41l-8.5 2.5V40l5-4v-9.2L5 31.5V27l15.5-10v-7c0-4 1.3-7 3.5-7z'),
  bridge: l('M2 35h44', 3) + l('M4 34l3-6 5-17 5 11 7 3 7-3 5-11 5 17 3 6', 2.8) + l('M12 42V11M36 42V11', 3.2) + l('M7 28v7M17 22v13M24 25v10M31 22v13M41 28v7M12 20l5 15M36 20l-5 15M17 24l7 11M31 24l-7 11', 1.4, .6),
  stadium: l('M5 25c0-6 8.5-10 19-10s19 4 19 10v7c0 6-8.5 10-19 10S5 38 5 32z', 2.8) + `<ellipse cx="24" cy="26" rx="12" ry="4.5" fill="currentColor"/>` + l('M9 17V6M39 17V6M5.5 6h7M35.5 6h7', 2.4),
  dome: o('M14 24a10 10 0 0 1 20 0z') + l('M24 13V6', 2.4) + c(24, 5, 1.8) + o('M12 25h24v3H12zM4 29h40v3H4zM6 33h5v8H6zM14 33h5v8h-5zM29 33h5v8h-5zM37 33h5v8h-5zM22 33h4v8h-4zM3 42h42v3H3z'),
  adda: o('M12 20h24l-3.7 18.5c-.4 2-1.8 3.5-4 3.5h-8.6c-2.2 0-3.6-1.5-4-3.5z') + `<ellipse cx="24" cy="20" rx="12" ry="4" fill="currentColor"/><ellipse cx="24" cy="20" rx="9" ry="2.3" fill="#14214f" opacity=".55"/>` + l('M19 13c-2-2.5 2-4 0-7M26 13c-2-2.5 2-4 0-7', 2.4, .6),
  chithi: o('M13 14c0-6 5-10 11-10s11 4 11 10v22H13z') + o('M11 36h26v4H11zM16 40h4v5h-4zM28 40h4v5h-4z', .6) + `<path stroke="#14214f" stroke-width="2.4" stroke-linecap="round" opacity=".6" d="M18 17h12"/><path fill="#14214f" opacity=".3" d="M18 23h12v7H18z"/>`,
  drum: o('M10 16c0-3 6-5.5 14-5.5S38 13 38 16v16c0 3-6 5.5-14 5.5S10 35 10 32z', .5) + `<ellipse cx="24" cy="16" rx="14" ry="5.5" fill="currentColor"/>` + l('M10 18l7 18 7-15 7 15 7-18', 1.8) + l('M30 13L42 4M33 15l11-5', 2.4),
  stamp: o('M20 4h8c2.5 0 4 2 3.5 4.5L30 17c-.4 3 1 5 4 6h4c2 0 3 1 3 3v6H7v-6c0-2 1-3 3-3h4c3-1 4.4-3 4-6l-1.5-8.5C16 6 17.5 4 20 4z') + o('M9 35h30v3H9z', .5) + l('M8 43h32', 2.4, .8),
  start: l('M1 35h46', 3.2) + l('M3 34l3-7L12 8l5 12 7 3 7-3 5-12 6 19 3 7', 3) + l('M12 43V8M36 43V8', 3.4) + l('M6 27v8M17 20v15M24 23v12M31 20v15M42 27v8M12 18l5 17M36 18l-5 17M17 22l7 13M31 22l-7 13', 1.5, .6),
  lockup: l('M8 6h32v36H8z', 3) + l('M16 6v36M24 6v36M32 6v36', 2.6) + l('M8 24h32', 2.6, .5),
  rest: o('M23 26h3.5v16H23z', .6) + c(24, 15, 10) + c(14.5, 21, 7) + c(34, 21, 7) + l('M4 42h40', 2.4) + l('M8 42v-4M12 42v-5M38 42v-4', 2, .6),
  sergeant: o('M8 21C9 11 15 6 24 6s15 5 16 15z') + o('M5 21h38v4H5z', .6) + o('M14 27h20v4c0 6-4 11-10 11s-10-5-10-11z', .5) + `<path fill="#14214f" d="M16 28h7v3.5c0 1-1 2-3.5 2S16 32.5 16 31.5zM25 28h7v3.5c0 1-1 2-3.5 2S25 32.5 25 31.5z"/>` + c(24, 13.5, 2.6, 1) + `<circle cx="24" cy="13.5" r="2.4" fill="#14214f" opacity=".5"/>`,
  rajbari: o('M24 5l19 9v4H5v-4z') + o('M8 20h5v18H8zM17 20h5v18h-5zM26 20h5v18h-5zM35 20h5v18h-5z') + o('M4 39h40v4H4z'),
};
export const icon = (name, cls = 'ico') => svg(ICON[name] || '', cls);
export const tileIcon = (t) => (t.kind === 'card' ? t.deck : t.icon || t.kind);

/* ---------- small interface glyphs ---------- */
const GLYPH = {
  link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17',
  chat: 'M4 5h16v11H10l-5 4v-4H4z', trade: 'M4 8h14l-4-4M20 16H6l4 4', home: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  sound: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mute: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5',
  close: 'M6 6l12 12M18 6L6 18', back: 'M14 5l-7 7 7 7', more: 'M5 12h.01M12 12h.01M19 12h.01', send: 'M4 12l16-7-6 15-3-6z', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', list: 'M5 7h14M5 12h14M5 17h9',
};
export const glyph = (n) => `<svg class="glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === 'more' ? 3.6 : 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${GLYPH[n]}"/></svg>`;

/* ---------- home scene: the Hooghly at night ---------- */
export function scene() {
  const win = (x, y, w, h, n, seed) => Array.from({ length: n }, (_, i) => ((i * 7 + seed) % 5 < 2 ? `<rect x="${x + (i % w) * 11}" y="${y + Math.floor(i / w) * 15}" width="5" height="8" rx=".8"/>` : '')).join('');
  const house = (x, w, h, f, seed) => `<path fill="${f}" d="M${x} 420V${420 - h}h${w}v${h}z"/><path fill="${f}" d="M${x - 3} ${420 - h - 5}h${w + 6}v7h-${w + 6}z"/><g fill="#ffffff" opacity=".3">${win(x + 8, 420 - h + 12, Math.floor((w - 8) / 11), h, Math.floor((w - 8) / 11) * Math.floor((h - 22) / 15), seed)}</g>`;
  // Howrah Bridge is a cantilever: straight steel chords stepping down from two towers, no cables.
  const half = [[90, 330], [150, 318], [210, 290], [270, 238], [330, 150], [390, 232], [450, 276], [510, 294], [555, 299], [600, 300]];
  const chord = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [1200 - x, y])];
  const top = 'M' + chord.map((q) => q.join(' ')).join('L');
  const y = (x) => { const i = chord.findIndex((q, k) => k && x <= q[0]), [m, n] = [chord[i - 1], chord[i]]; return m[1] + ((n[1] - m[1]) * (x - m[0])) / (n[0] - m[0]); };
  let truss = '';
  for (let x = 90; x <= 1110; x += 30) truss += `M${x} ${y(x).toFixed(0)}V382`;
  for (let x = 90; x < 1110; x += 30) {
    const mid = (382 + y(x)) / 2, tower = x < 330 || (x >= 600 && x < 870);
    truss += tower ? `M${x + 30} ${y(x + 30).toFixed(0)}L${x} ${mid.toFixed(0)}L${x + 30} 382` : `M${x} ${y(x).toFixed(0)}L${x + 30} ${((382 + y(x + 30)) / 2).toFixed(0)}L${x} 382`;
  }
  return `<svg class="scene" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2343ad"/><stop offset="1" stop-color="#2343ad"/></linearGradient><clipPath id="deck"><path d="M0 300h1200v83H0z"/></clipPath></defs>
    <circle cx="905" cy="92" r="38" fill="#ffffff"/><circle cx="893" cy="84" r="7" fill="#d5e0ff" opacity=".6"/><circle cx="915" cy="104" r="4.5" fill="#d5e0ff" opacity=".6"/>
    <g>${house(20, 74, 92, '#2648b8', 1)}${house(100, 52, 126, '#2648b8', 3)}${house(158, 90, 78, '#2445b1', 2)}${house(960, 64, 110, '#2648b8', 4)}${house(1030, 88, 84, '#2445b1', 1)}${house(1124, 60, 132, '#2648b8', 2)}
    <path fill="#2648b8" d="M430 420v-44h26v-22c0-10 6-16 14-20l2-14 2 14c8 4 14 10 14 20v22h26v44zM700 420v-70h12v-40l8-16 8 16v40h30v70z"/></g>
    <g fill="none" stroke="#ffffff" stroke-linejoin="round" stroke-linecap="round"><path stroke-width="2.4" opacity=".7" d="${truss}"/><path stroke-width="8" d="${top}"/><g stroke="#ffffff"><path stroke-width="9" d="M318 430L327 146M342 430L333 146M858 430L867 146M882 430L873 146"/><path stroke-width="3" d="M326 190h8M325 225h10M324 260h12M323 295h14M322 330h16M866 190h8M865 225h10M864 260h12M863 295h14M862 330h16"/></g></g>
    <path fill="#ffffff" d="M0 380h1200v14H0z"/>
    <g clip-path="url(#deck)"><g class="drive a"><g transform="translate(0 350)"><path fill="#ffd147" d="M2 27V17c0-3 2-5 5-5.5l9-1L24 3c1.5-1.5 3-2 5-2h16c2.5 0 4 .7 5.5 2.5l6 7 8 1.5c3 .6 4.5 2.5 4.5 5v10z"/><path fill="#14214f" d="M20 11l6.5-6.3c.8-.8 1.6-1 2.7-1H35v7.3zM38 3.7h6.5c1.5 0 2.5.4 3.4 1.5l4.6 5.8H38z"/><path fill="#14214f" d="M2 18.5h67v2.6H2z"/><circle cx="16" cy="27" r="6" fill="#14214f"/><circle cx="54" cy="27" r="6" fill="#14214f"/><circle cx="16" cy="27" r="2.3" fill="#ffffff"/><circle cx="54" cy="27" r="2.3" fill="#ffffff"/><path fill="#ffffff" d="M66 14h3v4h-3z"/></g></g>
    <g class="drive b"><g transform="translate(0 322)"><path fill="none" stroke="#ffffff" stroke-width="2" d="M60 6l16-14"/><rect y="6" width="132" height="50" rx="6" fill="#ffffff"/><path fill="#8fb0ff" d="M0 34h132v16c0 3.3-2.7 6-6 6H6c-3.3 0-6-2.7-6-6z"/><g fill="#2343ad">${[8, 30, 52, 74, 96].map((x) => `<rect x="${x}" y="13" width="17" height="16" rx="2"/>`).join('')}</g><rect x="117" y="13" width="9" height="32" rx="2" fill="#2343ad"/><circle cx="26" cy="57" r="5" fill="#14214f"/><circle cx="106" cy="57" r="5" fill="#14214f"/></g></g></g>
    <path fill="url(#w)" d="M0 418h1200v142H0z"/>
    <g stroke="#ffd147" stroke-width="3" stroke-linecap="round" class="ripple"><path opacity=".35" d="M880 446h52M888 462h34M876 482h60M894 502h22"/><path opacity=".16" d="M60 440h30M130 456h42M1020 444h36M1090 468h28M250 452h20"/></g>
    <g fill="#14214f"><path d="M470 474c30 12 110 12 140 0-8 20-28 26-70 26s-62-6-70-26z"/><path d="M505 470c4-20 14-26 36-26s32 6 36 26z" opacity=".9"/><path d="M596 474l6-44 2 .4-3 44z"/></g><circle cx="541" cy="463" r="3.5" fill="#ffd147"/>
  </svg>`;
}
