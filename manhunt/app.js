// Manhunt: the page. All the rules live on the server; this only draws what it's told and sends taps back.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const SERVER = LOCAL ? `ws://${location.host}` : ''; // set to the live server's wss:// address

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };

// detective pawns: fill, and the colour of the number on it
const PAWNS = [['#d8232f', '#fff'], ['#f3b700', '#1c1408'], ['#1f5fbf', '#fff'], ['#159a55', '#fff'], ['#2a2a2a', '#fff']];
const WORD = { taxi: 'Taxi', bus: 'Bus', metro: 'Underground', black: 'Black' };
const ORDER = Object.keys(WORD);
const ticket = (tag, kind, text, props = {}) => {
    const t = el(tag, { ...props, className: `tk ${kind} ${props.className ?? ''}` });
    if (props.icon !== false) t.append(svg('svg', {}, svg('use', { href: `#i-${kind}` })));
    if (text !== undefined) t.append(String(text));
    return t;
};

let S = null;          // last state from the server
let map = null, stations = {};
let sel = null;        // which of my chasers is selected
let aim = null;        // station I've tapped but not confirmed
let double = false;
let ends = 0;          // when this turn's clock runs out

/* ---------- talking to the server ---------- */
let ws, tries = 0, dead = false, wanted = null; // wanted = what to send as soon as we're connected
const store = (area, k, v) => { try { if (v === undefined) return JSON.parse(area.getItem(k)); if (v === null) area.removeItem(k); else area.setItem(k, JSON.stringify(v)); } catch { return null; } };
const seat = () => store(sessionStorage, 'manhunt');
const oldSeat = code => { const s = store(localStorage, 'manhunt'); return s && s.code === code && Date.now() - s.when < 7_200_000 ? s : null; };
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else toast('Reconnecting, one second'); };

function connect() {
    if (!SERVER) return;
    clearTimeout(connect.again);
    const mine = ws = new WebSocket(SERVER);
    mine.onopen = () => {
        tries = 0;
        const s = seat();
        if (wanted) { send(wanted); wanted = null; }
        else if (s) send({ t: 'join', ...s });
    };
    mine.onmessage = e => { const m = JSON.parse(e.data); on[m.t]?.(m); };
    mine.onclose = e => {
        if (mine !== ws) return;
        const bye = { 4001: 'You opened this room somewhere else', 4002: 'The host removed you', 4003: 'That room closed' }[e.code];
        if (bye) { dead = e.code === 4001; forget(); toast(bye, 5000); if (dead) return; }
        if (S) $('sub').textContent = 'Reconnecting…';
        connect.again = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++));
    };
}
// phones cut the line when you switch apps, so pick it straight back up
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && ws?.readyState > 1) connect(); });

const on = {
    map: m => { if (!map) { map = m.map; drawMap(); if (S) render(true); } },
    in: m => {
        const s = { code: m.code, token: m.token, name: store(localStorage, 'manhunt-name') ?? '' };
        store(sessionStorage, 'manhunt', s);
        store(localStorage, 'manhunt', { ...s, when: Date.now() });
        history.replaceState(null, '', `#${m.code}`);
    },
    state: m => {
        const was = S;
        S = m;
        if (m.game?.left != null) ends = Date.now() + m.game.left; else ends = 0;
        const turn = g => g && `${g.phase}${g.log.length}`;
        if (turn(was?.game) !== turn(m.game)) { aim = null; double = false; }
        render(!was?.game);
    },
    point: m => { ping(m.at); toast(`${m.by}: look at ${where(m.at)}`); },
    err: m => { if (m.gone) forget(); toast(m.msg); },
    out: () => forget(),
};

function forget() {
    store(sessionStorage, 'manhunt', null);
    store(localStorage, 'manhunt', null);
    S = null; aim = sel = null;
    history.replaceState(null, '', location.pathname);
    render();
}

/* ---------- home ---------- */
const invite = () => location.hash.slice(1).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
function showInvite() {
    const code = invite(), yes = code.length === 4;
    $('fresh').hidden = yes; $('invited').hidden = !yes; $('invcode').textContent = code;
}
$('name').value = store(localStorage, 'manhunt-name') ?? '';
$('uninvite').onclick = () => { history.replaceState(null, '', location.pathname); showInvite(); };
addEventListener('hashchange', () => { if (!S) showInvite(); });
$('enter').onsubmit = e => {
    e.preventDefault();
    if (!SERVER) return toast('The game server isn\'t switched on yet');
    const name = $('name').value.trim(), typed = $('code').value.trim().toUpperCase();
    // pressing enter in the code box means join, not make
    const joining = !$('invited').hidden || e.submitter?.value === 'join' || document.activeElement === $('code');
    if (!name) return $('name').focus();
    store(localStorage, 'manhunt-name', name);
    const code = $('invited').hidden ? typed : invite();
    if (joining && code.length !== 4) { toast('Room codes are 4 letters'); return $('code').focus(); }
    const m = joining ? { t: 'join', code, name, token: oldSeat(code)?.token } : { t: 'make', name };
    if (ws?.readyState === 1) send(m); else { wanted = m; toast('Connecting…'); if (dead) { dead = false; connect(); } }
};

/* ---------- lobby ---------- */
$('invite').onclick = async () => {
    const url = `${location.origin}${location.pathname}#${S.code}`;
    try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Manhunt', text: `Mr. X is loose in London. Room ${S.code}`, url });
        await navigator.clipboard.writeText(url);
        toast('Link copied');
    } catch (e) { if (e.name !== 'AbortError') toast(`Tell them the code: ${S.code}`); }
};
$('start').onclick = () => send({ t: 'start' });
document.querySelectorAll('[data-leave]').forEach(b => { b.onclick = () => { $('help').close(); if (ws?.readyState === 1) send({ t: 'leave' }); else forget(); }; });
document.querySelectorAll('[data-help]').forEach(b => { b.onclick = () => { $('quit').hidden = !S?.game; $('help').showModal(); $('help').scrollTop = 0; }; });
$('gotit').onclick = () => $('help').close();
$('help').onclick = e => { if (e.target === $('help')) $('help').close(); };

function renderLobby() {
    const host = S.you === S.host;
    $('bigcode').textContent = S.code;
    $('people').replaceChildren(...S.players.map(p => {
        const li = el('li', { className: p.on ? '' : 'off' }, p.name);
        const tag = [p.id === S.you && 'you', p.id === S.host && 'host', !p.on && 'away'].filter(Boolean).join(', ');
        if (tag) li.append(el('span', { textContent: tag }));
        if (host && p.id !== S.you) li.append(el('button', { className: 'link', textContent: 'Remove', onclick: () => send({ t: 'kick', id: p.id }) }));
        return li;
    }));
    const rows = [
        ['runner', 'Mr. X', '', [['random', 'Picked at random'], ...S.players.map(p => [p.id, p.name]), ['bot', 'The computer']]],
        ['length', 'Length', '', [['classic', 'Classic, 24 moves'], ['quick', 'Quick, 14 moves']]],
        ['pawns', 'Detectives', 'shared between you', [[5, '5, classic'], [4, '4, closer game'], [3, '3, best for Mr. X']]],
        ['clues', 'Hints', 'shade where Mr. X could be', [[false, 'Off, classic'], [true, 'On, easier']]],
        ['timer', 'Turn timer', '60s Mr. X, 90s detectives', [[true, 'On'], [false, 'Off']]],
    ];
    $('opts').replaceChildren(...rows.map(([key, label, note, choices]) => {
        const pick = el('select', { disabled: !host, onchange: e => send({ t: 'set', key, value: choices[e.target.selectedIndex][0] }) },
            ...choices.map(([v, text]) => el('option', { textContent: text, selected: S.opts[key] === v })));
        pick.setAttribute('aria-label', label);
        return el('div', { className: 'opt' }, el('div', {}, label, ...(note ? [el('small', { textContent: note })] : [])), pick);
    }));
    $('start').hidden = !host;
    $('waiting').textContent = host
        ? (S.players.length === 1 ? "Just you? You'll play against the computer." : '')
        : `Waiting for ${S.players.find(p => p.id === S.host)?.name ?? 'the host'} to start.`;
}

/* ---------- drawing the map ---------- */
const board = $('board');
let world, layer = {}, view = { x: 0, y: 0, k: 1 }, touched = false, pins = [], runnerPin;

const PAWN = 'M-15 -14Q-15 -20 -9 -21Q-5 -32 -6 -40A11.5 11.5 0 1 1 6 -40Q5 -32 9 -21Q15 -20 15 -14Q15 -8 0 -8Q-15 -8 -15 -14Z';
const pawnIcon = i => svg('svg', { viewBox: '-16 -63 32 56' }, svg('path', { d: PAWN, fill: PAWNS[i][0], stroke: '#1a1208', 'stroke-width': 2 }));
function makePin([fill, ink], text) {
    return svg('g', { class: 'pin' }, svg('g', { transform: 'scale(1.18)' }, svg('ellipse', { cy: -9, cx: 4, rx: 18, ry: 5, fill: '#000', opacity: .28 }), svg('path', { d: PAWN, class: 'halo' }), svg('path', { d: PAWN, fill, class: 'body' }),
        svg('path', { d: 'M-6 -54Q-3 -58 1 -57', fill: 'none', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .7 }), Object.assign(svg('text', { y: -44, fill: ink }), { textContent: text })));
}

function drawMap() {
    for (const s of map.stations) stations[s.n] = s;
    const root = svg('svg');
    world = svg('g', {}, svg('image', { href: 'board.webp', width: map.width, height: map.height }));
    for (const k of ['lit', 'shade', 'route', 'stations', 'points', 'pins']) world.append(layer[k] = svg('g'));
    for (const s of map.stations) {
        const kinds = new Set(map.edges.filter(e => e.a === s.n || e.b === s.n).map(e => e.type));
        const kind = kinds.has('metro') ? 'metro' : kinds.has('bus') ? 'bus' : 'taxi', w = s.n > 99 ? 31 : s.n > 9 ? 25 : 19;
        layer.shade.append(s.shade = svg('circle', { cx: s.x, cy: s.y, r: 37, class: 'shade' }));
        s.g = svg('g', { class: `s k-${kind}`, transform: `translate(${s.x} ${s.y})` }, svg('circle', { r: 28, class: 'ring' }), svg('circle', { r: 28, class: 'ring2' }), svg('circle', { r: 20.5, class: 'rim' }),
            svg('path', { d: 'M-18 0A18 18 0 0 1 18 0Z', class: 'hi' }), svg('path', { d: 'M-18 0A18 18 0 0 0 18 0Z', class: 'lo' }), svg('rect', { x: -w / 2, y: -8.5, width: w, height: 17, rx: 1.5, class: 'no' }),
            Object.assign(svg('text', { y: 6 }), { textContent: s.n }));
        if (s.name) s.g.append(Object.assign(svg('title'), { textContent: s.name }));
        s.g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(s.n); } });
        layer.stations.append(s.g);
    }
    root.append(world);
    board.append(root);
    new ResizeObserver(() => { if (touched) place(); else home(); }).observe(board);
    home();
}

/* ---------- moving around the map ---------- */
const size = () => ({ w: board.clientWidth, h: board.clientHeight });
const least = () => { const { w, h } = size(); return S?.game ? Math.min(w / map.width, h / map.height) : Math.max(w / map.width, h / map.height); };
function place() {
    const { w, h } = size(), min = least();
    view.k = Math.max(min, Math.min(2.4, view.k));
    // keep the city on screen
    const clamp = (v, span, room) => (span * view.k <= room ? (room - span * view.k) / 2 : Math.min(0, Math.max(room - span * view.k, v)));
    view.x = clamp(view.x, map.width, w);
    view.y = clamp(view.y, map.height, h);
    world.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
}
function fit() { if (!map) return; const { w, h } = size(); view.k = least(); view.x = (w - map.width * view.k) / 2; view.y = (h - map.height * view.k) / 2; place(); }
// Opening view: everything on a big screen, and on a phone the board fills the height, centred on you.
function home() {
    if (!map) return;
    touched = false;
    fit();
    const { w, h } = size(), g = S?.game;
    if (!g || w > h * 1.1) return;
    const s = stations[g.runner?.at ?? g.pawns[g.can[0]?.pawn ?? 0].at];
    view.k = Math.max(least(), h / map.height); view.x = w / 2 - s.x * view.k; view.y = h / 2 - s.y * view.k;
    place();
}
function zoom(k, cx, cy) { const f = Math.max(least(), Math.min(2.4, k)) / view.k; view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.k *= f; touched = true; place(); }
function glide(nums, most = .95) {
    const at = nums.map(n => stations[n]), xs = at.map(s => s.x), ys = at.map(s => s.y), { w, h } = size();
    const to = { k: Math.max(least(), Math.min(most, w / (Math.max(...xs) - Math.min(...xs) + 190), h / (Math.max(...ys) - Math.min(...ys) + 230))) };
    to.x = w / 2 - (Math.max(...xs) + Math.min(...xs)) / 2 * to.k; to.y = h / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2 - 20) * to.k;
    const from = { ...view }, t0 = performance.now(), run = ++glide.id;
    const step = t => {
        if (run !== glide.id) return;
        const p = Math.min(1, Math.max(0, (t - t0) / (calm.matches ? 1 : 350))), q = 1 - (1 - p) ** 3;
        for (const c of ['x', 'y', 'k']) view[c] = from[c] + (to[c] - from[c]) * q;
        place();
        if (p < 1) requestAnimationFrame(step);
    };
    touched = true;
    requestAnimationFrame(step);
}
glide.id = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let shown = '';       // the turn and pawn the map was last moved for
// On a phone part of the map is off screen. If you or anywhere you can go is out there, move just enough to see it all.
function show() {
    const nums = here().concat([...moves().keys()]), { w, h } = size();
    const out = nums.some(n => { const x = stations[n].x * view.k + view.x, y = stations[n].y * view.k + view.y; return x < 24 || y < 24 || x > w - 24 || y > h - 24; });
    if (out) glide(nums, view.k);
}
const here = () => { const g = S.game; return g.phase === 'over' ? [g.runner.start, ...g.runner.path.map(m => m.to)] : isRunner() ? [g.runner.at] : g.can.length ? [g.pawns[sel ?? g.can[0].pawn].at] : g.pawns.map(p => p.at); };

const fingers = new Map();
let moved = 0, pinch = 0;
const spot = e => { const b = board.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
board.addEventListener('pointerdown', e => {
    if (!map) return;
    glide.id++;
    fingers.set(e.pointerId, spot(e));
    try { board.setPointerCapture(e.pointerId); } catch { /* already gone */ }
    if (fingers.size === 1) moved = 0; else { moved = 99; const [a, b] = [...fingers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
});
board.addEventListener('pointermove', e => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = spot(e);
    fingers.set(e.pointerId, now);
    if (fingers.size === 1) {
        moved += Math.hypot(now.x - was.x, now.y - was.y);
        if (moved > 8) { view.x += now.x - was.x; view.y += now.y - was.y; touched = true; place(); }
    } else if (fingers.size === 2) {
        const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        view.x += (now.x - was.x) / 2; view.y += (now.y - was.y) / 2;
        zoom(view.k * d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinch = d;
    }
});
const lift = e => {
    const p = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (e.type !== 'pointerup' || !p || moved > 8) return;
    const x = (p.x - view.x) / view.k, y = (p.y - view.y) / view.k, legal = moves();
    // a fingertip covers a few stations, so lean towards ones you can actually go to
    const hit = map.stations.map(s => ({ s, d: Math.hypot(s.x - x, s.y - y) * view.k - (legal.has(s.n) ? 9 : 0) })).sort((a, b) => a.d - b.d)[0];
    if (hit.d < Math.max(23, 28 * view.k)) tap(hit.s.n);
    else if (aim) { aim = null; render(); }
};
board.addEventListener('pointerup', lift);
board.addEventListener('pointercancel', lift);
// The ticket panel can open right under the finger. Without these, the tap that opened it (or a double tap) would also buy a ticket.
board.addEventListener('touchend', e => e.preventDefault(), { passive: false });
let opened = 0;
$('pick').addEventListener('click', e => { if (performance.now() - opened < 350) { e.preventDefault(); e.stopPropagation(); } }, true);
board.addEventListener('wheel', e => { e.preventDefault(); const p = spot(e); zoom(view.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), p.x, p.y); }, { passive: false });
$('fit').onclick = () => { glide.id++; touched = true; fit(); };
$('me').onclick = () => {
    if (S?.game) glide([...here(), ...moves().keys()]);
};

/* ---------- playing ---------- */
const isRunner = () => S?.game?.cast.runner === S?.you;
const nameOf = id => (id === null ? 'computer' : S.players.find(p => p.id === id)?.name ?? 'computer');
function moves() { // station -> tickets, for whoever I'm moving right now
    const g = S?.game, c = g?.can.find(c => c.pawn === (isRunner() ? null : sel));
    return new Map((c?.moves ?? []).map(m => [m.to, m.tickets]));
}
function tap(n) {
    const g = S?.game;
    if (!g || g.phase === 'over') return;
    if (moves().has(n)) { aim = n; return render(); }
    const mine = g.can.find(c => c.pawn !== null && g.pawns[c.pawn].at === n && c.moves.length);
    if (mine) { sel = mine.pawn; aim = null; return render(); }
    aim = null;
    render();
    if (!isRunner()) send({ t: 'point', at: n });
}
function ping(n) {
    const s = stations[n], c = svg('circle', { cx: s.x, cy: s.y, r: 24, class: 'pt' });
    layer.points.append(c);
    setTimeout(() => c.remove(), 3100);
}
const where = n => (stations[n].name ? `${n}, ${stations[n].name}` : `station ${n}`);

function render(fresh = false) {
    const g = S?.game;
    document.body.className = !S ? 'home' : g ? 'play' : 'lobby';
    $('home').hidden = !!S; $('lobby').hidden = !S || !!g;
    for (const id of ['top', 'travel', 'tray', 'tools']) $(id).hidden = !g;
    if (!S) { showInvite(); clearBoard(); document.title = 'Manhunt'; return; }
    if (!g) { renderLobby(); clearBoard(); document.title = `Manhunt, room ${S.code}`; return; }
    if (!map) return;

    if (fresh) { sel = null; pins.forEach(p => p.remove()); pins = []; requestAnimationFrame(home); }
    const ready = g.can.filter(c => c.moves.length);
    if (!isRunner() && !ready.some(c => c.pawn === sel)) { sel = ready[0]?.pawn ?? null; aim = null; }
    if (aim && !moves().has(aim)) aim = null;
    renderBoard(g);
    renderTop(g, ready);
    renderTray(g);
    const now = [g.log.length, g.phase, sel].join();
    if (now !== shown && (ready.length || g.phase === 'over')) requestAnimationFrame(show);
    shown = now;
    document.title = ready.length ? 'Your move! Manhunt' : 'Manhunt';
}

function clearBoard() {
    if (!map) return;
    for (const s of map.stations) { s.shade.classList.remove('in'); s.g.classList.remove('can', 'aim'); }
    for (const k of ['lit', 'route', 'pins']) layer[k].replaceChildren();
    pins = []; runnerPin = null;
    requestAnimationFrame(home);
}

function renderBoard(g) {
    const can = moves(), over = g.phase === 'over', from = isRunner() ? g.runner.at : g.pawns[sel]?.at;
    const maybe = new Set(over ? [] : g.possible ?? []);
    for (const s of map.stations) {
        s.shade.classList.toggle('in', maybe.has(s.n));
        s.g.classList.toggle('can', can.has(s.n));
        s.g.classList.toggle('aim', aim === s.n);
        if (can.has(s.n)) { s.g.setAttribute('tabindex', 0); s.g.setAttribute('role', 'button'); s.g.setAttribute('aria-label', `Go to ${where(s.n)}`); }
        else for (const a of ['tabindex', 'role', 'aria-label']) s.g.removeAttribute(a);
    }
    const open = map.edges.filter(e => {
        const t = can.get(e.a === from ? e.b : e.b === from ? e.a : null);
        return t && t.includes(e.type === 'ferry' ? 'black' : e.type);
    });
    layer.lit.replaceChildren(...open.map(e => svg('path', { d: e.d, class: 'lit under' })), ...open.map(e => svg('path', { d: e.d, class: `lit ${e.type}` })));
    g.pawns.forEach((p, i) => {
        pins[i] ??= layer.pins.appendChild(makePin(PAWNS[i], i + 1));
        const s = stations[p.at];
        pins[i].style.transform = `translate(${s.x}px, ${s.y}px)`;
        pins[i].classList.toggle('sel', can.size > 0 && i === sel);
    });
    const seen = g.log.findLastIndex(e => e.at), spotted = g.runner?.at ?? g.log[seen]?.at;
    if (!spotted) { runnerPin?.remove(); runnerPin = null; }
    else {
        if (!runnerPin) layer.pins.append(runnerPin = makePin(['#fdfbf4', '#1c1408'], 'X'));
        const s = stations[spotted];
        runnerPin.style.transform = `translate(${s.x}px, ${s.y}px)`;
        runnerPin.classList.toggle('old', !g.runner && seen < g.log.length - 1);
    }
    layer.route.replaceChildren();
    if (over && g.runner) {
        const d = [g.runner.start, ...g.runner.path.map(m => m.to)].map((n, i) => `${i ? 'L' : 'M'}${stations[n].x} ${stations[n].y}`).join('');
        layer.route.append(svg('path', { d, class: 'route', pathLength: 1 }));
    }
}

function renderTop(g, ready) {
    const run = isRunner(), n = g.log.length, nextUp = g.reveals.find(r => r > n), who = nameOf(g.cast.runner);
    let status, sub;
    const soon = nextUp ? (nextUp === n + 1 ? 'next move' : `in ${nextUp - n} moves`) : null;
    if (g.phase === 'over') { status = 'Case closed'; sub = ''; }
    else if (run) {
        status = ready.length ? (g.doubling ? 'Move again' : 'Your move, Mr. X') : 'Detectives are moving';
        sub = nextUp ? `You surface ${soon}` : 'Last stretch';
    } else {
        const last = g.log.findLastIndex(e => e.at);
        status = ready.length ? (ready.length > 1 ? `Your move, ${ready.length} to go` : 'Your move') : g.phase === 'runner' ? 'Mr. X is moving' : 'Detectives are moving';
        sub = last < 0 ? `Not seen yet. Surfaces ${soon}` : last === n - 1 && g.phase === 'chasers' ? `Spotted at ${where(g.log[last].at)}`
            : `Last seen at ${where(g.log[last].at)}${soon ? `. Surfaces ${soon}` : ''}`;
        if (!g.can.length) sub = `Watching. ${sub}`;
        else if (n === 0) sub = `${who === 'computer' ? 'The computer' : who} is Mr. X. ${sub}`;
    }
    $('status').textContent = status; $('sub').textContent = sub;
    $('log').style.setProperty('--cols', g.moves > 14 ? 12 : g.moves);
    $('log').replaceChildren(...Array.from({ length: g.moves }, (_, i) => {
        const e = g.log[i], surface = g.reveals.includes(i + 1);
        const li = el('li', { className: [surface && 'surface', e?.double && 'dbl'].filter(Boolean).join(' ') }, el('b', { textContent: i + 1 }));
        if (e) li.append(e.at ? ticket('i', e.ticket, e.at, { icon: false, className: 'at' }) : ticket('i', e.ticket));
        li.setAttribute('aria-label', e ? `Move ${i + 1}: ${WORD[e.ticket]}${e.at ? `, surfaced at ${where(e.at)}` : ''}` : `Move ${i + 1}${surface ? ', surfaces' : ''}`);
        return li;
    }));
    tick();
}

function renderTray(g) {
    const over = g.phase === 'over', run = isRunner(), pick = $('pick'), end = $('end');
    $('cards').replaceChildren(...g.pawns.map((p, i) => {
        const mine = g.cast.pawns[i] === S.you, movable = !over && g.can.some(c => c.pawn === i && c.moves.length);
        const card = el(movable ? 'button' : 'div', { className: `card${i === sel && movable ? ' on' : ''}${!over && g.phase === 'chasers' && !movable && (p.moved || p.out) ? ' done' : ''}` },
            el('div', { className: 'who' }, pawnIcon(i), el('span', { textContent: p.out && !over ? 'Stuck' : mine ? 'You' : nameOf(g.cast.pawns[i]) })),
            el('div', { className: 'tix' }, ...['taxi', 'bus', 'metro'].map(t => ticket('i', t, p.tickets[t], { icon: false, title: `${WORD[t]} tickets`, className: p.tickets[t] ? '' : 'none' }))));
        if (movable) card.onclick = () => { sel = i; aim = null; render(); };
        return card;
    }));
    $('key').replaceChildren(...(run && !over ? [ticket('i', 'black', g.black, { title: 'Black tickets left' }), ticket('i', 'two', `2x: ${g.doubles}`, { icon: false, title: 'Double moves left' })] : []));

    if (pick.hidden && aim) opened = performance.now();
    pick.hidden = over || !aim;
    if (!pick.hidden) {
        const go = t => { send({ t: 'move', pawn: run ? null : sel, to: aim, ticket: t, double }); aim = null; double = false; };
        const kids = [el('p', {}, `Go to ${where(aim)}?`, el('button', { textContent: 'Cancel', onclick: () => { aim = null; render(); } })),
            el('div', { className: 'go' }, ...[...moves().get(aim)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map(t => ticket('button', t, WORD[t], { onclick: () => go(t) })))];
        if (run && g.doubles && !g.doubling && g.moves - g.log.length >= 2)
            kids.push(el('label', {}, el('input', { type: 'checkbox', checked: double, onchange: e => { double = e.target.checked; } }), 'Double move: go twice this turn'));
        pick.replaceChildren(...kids);
    }

    end.hidden = !over;
    if (over) {
        const last = g.runner.at, n = g.log.length, won = run === (g.winner === 'runner'), who = run ? 'You' : g.cast.runner === null ? 'Mr. X' : `${nameOf(g.cast.runner)} (Mr. X)`;
        const told = {
            caught: `${who} got caught at ${where(last)} on move ${n}.`,
            cornered: `${who} had nowhere left to go at ${where(last)}.`,
            escaped: `${who} got away, last at ${where(last)}.`,
            stranded: `The detectives ran out of tickets. ${who} walked away from ${where(last)}.`,
        }[g.why];
        end.replaceChildren(el('h2', { textContent: !g.can.length ? 'The hunt is over.' : won ? 'You win.' : 'You lose.' }), el('p', { textContent: told }),
            el('p', { textContent: `So far: Mr. X ${S.wins.runner}, detectives ${S.wins.chasers}` }),
            ...(S.you === S.host ? [el('div', { className: 'go' }, el('button', { className: 'main', textContent: 'Play again', onclick: () => send({ t: 'start' }) }), el('button', { textContent: 'Change rules', onclick: () => send({ t: 'lobby' }) }))]
                : [el('p', { textContent: `Waiting for ${nameOf(S.host)} to go again.` })]));
    }
}

function tick() {
    const g = S?.game, left = ends && g && g.phase !== 'over' ? Math.max(0, Math.ceil((ends - Date.now()) / 1000)) : null;
    $('time').textContent = left === null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    $('time').classList.toggle('hurry', left !== null && left <= 10);
}
setInterval(tick, 250);

function toast(text, ms = 2600) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => $('toast').classList.remove('show'), ms);
}

// Came back through the link after closing the tab? Take the same seat.
if (!seat() && invite().length === 4) { const s = oldSeat(invite()); if (s) store(sessionStorage, 'manhunt', { code: s.code, token: s.token, name: s.name }); }
showInvite();
connect();
