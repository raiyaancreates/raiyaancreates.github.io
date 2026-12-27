// palao: the page. All the rules live on the server; this only draws what it's told and sends taps back.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const SERVER = LOCAL ? `ws://${location.host}` : ''; // set to the live server's wss:// address

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...kids); return e; };

const COLOURS = ['#7c3aed', '#0f8a4a', '#d9480f', '#c2257f', '#0b7285'];
const LETTER = { taxi: 'T', bus: 'B', metro: 'M', black: '?' };
const WORD = { taxi: 'taxi', bus: 'bus', metro: 'metro', black: 'black ticket' };
const ORDER = Object.keys(LETTER);

let S = null;          // last state from the server
let map = null, stations = {};
let sel = null;        // which of my chasers is selected
let aim = null;        // station I've tapped but not confirmed
let double = false;
let ends = 0;          // when this turn's clock runs out

/* ---------- talking to the server ---------- */
let ws, tries = 0, dead = false, wanted = null; // wanted = what to send as soon as we're connected
const store = (area, k, v) => { try { if (v === undefined) return JSON.parse(area.getItem(k)); if (v === null) area.removeItem(k); else area.setItem(k, JSON.stringify(v)); } catch { return null; } };
const seat = () => store(sessionStorage, 'palao');
const oldSeat = code => { const s = store(localStorage, 'palao'); return s && s.code === code && Date.now() - s.when < 7_200_000 ? s : null; };
const send = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else toast('reconnecting, one second'); };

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
        const bye = { 4001: 'you opened this room somewhere else', 4002: 'the host removed you', 4003: 'that room closed' }[e.code];
        if (bye) { dead = e.code === 4001; forget(); toast(bye, 5000); if (dead) return; }
        if (S) $('sub').textContent = 'reconnecting…';
        connect.again = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++));
    };
}
// phones cut the line when you switch apps, so pick it straight back up
document.addEventListener('visibilitychange', () => { if (!document.hidden && !dead && ws?.readyState > 1) connect(); });

const on = {
    map: m => { if (!map) { map = m.map; drawMap(); if (S) render(true); } },
    in: m => {
        const s = { code: m.code, token: m.token, name: store(localStorage, 'palao-name') ?? '' };
        store(sessionStorage, 'palao', s);
        store(localStorage, 'palao', { ...s, when: Date.now() });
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
    point: m => { ping(m.at); toast(`${m.by}: ${m.at}, ${stations[m.at]?.name.toLowerCase()}`); },
    err: m => { if (m.gone) forget(); toast(m.msg); },
    out: () => forget(),
};

function forget() {
    store(sessionStorage, 'palao', null);
    store(localStorage, 'palao', null);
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
$('name').value = store(localStorage, 'palao-name') ?? '';
$('uninvite').onclick = () => { history.replaceState(null, '', location.pathname); showInvite(); };
addEventListener('hashchange', () => { if (!S) showInvite(); });
$('enter').onsubmit = e => {
    e.preventDefault();
    if (!SERVER) return toast('the game server isn\'t switched on yet');
    const name = $('name').value.trim(), typed = $('code').value.trim().toUpperCase();
    // pressing enter in the code box means join, not make
    const joining = !$('invited').hidden || e.submitter?.value === 'join' || document.activeElement === $('code');
    if (!name) return $('name').focus();
    store(localStorage, 'palao-name', name);
    const code = $('invited').hidden ? typed : invite();
    if (joining && code.length !== 4) { toast('room codes are 4 letters'); return $('code').focus(); }
    const m = joining ? { t: 'join', code, name, token: oldSeat(code)?.token } : { t: 'make', name };
    if (ws?.readyState === 1) send(m); else { wanted = m; toast('waking the server up'); if (dead) { dead = false; connect(); } }
};

/* ---------- lobby ---------- */
$('invite').onclick = async () => {
    const url = `${location.origin}${location.pathname}#${S.code}`;
    try {
        if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'palao', text: `catch me in kolkata. room ${S.code}`, url });
        await navigator.clipboard.writeText(url);
        toast('link copied');
    } catch (e) { if (e.name !== 'AbortError') toast(`tell them the code: ${S.code}`); }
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
        if (host && p.id !== S.you) li.append(el('button', { className: 'link', textContent: 'remove', onclick: () => send({ t: 'kick', id: p.id }) }));
        return li;
    }));
    const rows = [
        ['runner', 'who runs', '', [['random', 'surprise us'], ...S.players.map(p => [p.id, p.name]), ['bot', 'the computer']]],
        ['length', 'length', '', [['quick', 'quick, 14 moves'], ['classic', 'long, 24 moves']]],
        ['pawns', 'chasers', 'shared between you', [[3, '3, easier to run'], [4, '4, even'], [5, '5, harder to run']]],
        ['clues', 'grey shadow', 'shows where the runner could be', [[true, 'on'], [false, 'off, harder']]],
        ['timer', 'turn timer', '60s to run, 90s to chase', [[true, 'on'], [false, 'off']]],
    ];
    $('opts').replaceChildren(...rows.map(([key, label, note, choices]) => {
        const pick = el('select', { disabled: !host, onchange: e => send({ t: 'set', key, value: choices[e.target.selectedIndex][0] }) },
            ...choices.map(([v, text]) => el('option', { textContent: text, selected: S.opts[key] === v })));
        pick.setAttribute('aria-label', label);
        return el('div', { className: 'opt' }, el('div', {}, label, ...(note ? [el('small', { textContent: note })] : [])), pick);
    }));
    $('start').hidden = !host;
    $('waiting').textContent = host
        ? (S.players.length === 1 ? "just you? you'll play against the computer." : '')
        : `waiting for ${S.players.find(p => p.id === S.host)?.name ?? 'the host'} to start.`;
}

/* ---------- drawing the map ---------- */
const board = $('board');
let world, layer = {}, view = { x: 0, y: 0, k: 1 }, touched = false, edgeEls = [], pins = [], runnerPin;

// A gentle bend that keeps each line clear of stations it doesn't stop at.
function bend(e, used) {
    const a = stations[e.a], b = stations[e.b], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
    const key = `${e.a}-${e.b}`, base = used.get(key) ?? 0;
    used.set(key, base + 1);
    const near = map.stations.filter(s => s.n !== e.a && s.n !== e.b && s.x > Math.min(a.x, b.x) - 110 && s.x < Math.max(a.x, b.x) + 110 && s.y > Math.min(a.y, b.y) - 110 && s.y < Math.max(a.y, b.y) + 110);
    let best = null;
    for (const o of [0, 14, -14, 28, -28, 45, -45, 65, -65, 90, -90, 120, -120]) {
        if (base && Math.abs(o) < 14 * base) continue; // two lines between the same pair sit side by side
        const c = { x: (a.x + b.x) / 2 + nx * o * 2, y: (a.y + b.y) / 2 + ny * o * 2 };
        let gap = 99;
        for (let t = .08; t < .95; t += .06) {
            const x = (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y = (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y;
            for (const s of near) gap = Math.min(gap, Math.hypot(s.x - x, s.y - y));
        }
        const score = Math.min(gap, 40) * 3 - Math.abs(o);
        if (!best || score > best.score) best = { score, c };
    }
    return `M${a.x} ${a.y}Q${best.c.x.toFixed(1)} ${best.c.y.toFixed(1)} ${b.x} ${b.y}`;
}

const pinShape = 'M0 -20C-9 -34 -25 -42 -25 -61A25 25 0 1 1 25 -61C25 -42 9 -34 0 -20Z';
const makePin = (fill, text) => svg('g', { class: 'pin' }, svg('path', { d: pinShape, fill }), Object.assign(svg('text', { y: -52 }), { textContent: text }));

function drawMap() {
    for (const s of map.stations) stations[s.n] = s;
    const root = svg('svg'), r = map.river;
    world = svg('g');
    let d = `M${r[0]}`;
    for (let i = 0; i < r.length - 1; i++) { // smooth curve through the river's points
        const [p0, p1, p2, p3] = [r[i - 1] ?? r[i], r[i], r[i + 1], r[i + 2] ?? r[i + 1]];
        d += `C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
    }
    world.append(svg('path', { d, class: 'river', id: 'hooghly' }));
    const water = svg('textPath', { href: '#hooghly', startOffset: 890 });
    water.textContent = 'hooghly';
    world.append(svg('text', { class: 'water', dy: 6 }, water));
    for (const k of ['edges', 'shade', 'route', 'stations', 'points', 'pins']) world.append(layer[k] = svg('g'));

    const used = new Map();
    for (const type of ['taxi', 'bus', 'metro', 'ferry']) for (const e of map.edges) if (e.type === type) {
        const path = svg('path', { d: bend(e, used), class: `e e-${type}` });
        layer.edges.append(path);
        edgeEls.push({ ...e, path });
    }
    for (const s of map.stations) {
        const kinds = new Set(map.edges.filter(e => e.a === s.n || e.b === s.n).map(e => e.type));
        const kind = kinds.has('metro') ? 'metro' : kinds.has('bus') ? 'bus' : 'taxi';
        layer.shade.append(s.shade = svg('circle', { cx: s.x, cy: s.y, r: 44, class: 'shade' }));
        s.g = svg('g', { class: `s k-${kind}`, transform: `translate(${s.x} ${s.y})` }, svg('circle', { r: 24 }), svg('circle', { r: 31, class: 'ring' }),
            Object.assign(svg('text', { y: 7.5 }), { textContent: s.n }), Object.assign(svg('text', { y: 42, class: 'nm' }), { textContent: s.name.toLowerCase() }));
        s.g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(s.n); } });
        layer.stations.append(s.g);
    }
    root.append(world);
    board.append(root);
    new ResizeObserver(() => { if (!touched) fit(); else place(); }).observe(board);
    fit();
}

/* ---------- moving around the map ---------- */
const size = () => ({ w: board.clientWidth, h: board.clientHeight });
const least = () => { const { w, h } = size(); return Math.min(w / (map.width + 40), h / (map.height + 90)); };
function place() {
    const { w, h } = size(), min = least();
    view.k = Math.max(min, Math.min(2.4, view.k));
    // keep the city on screen
    const clamp = (v, span, room) => (span * view.k <= room ? (room - span * view.k) / 2 : Math.min(40, Math.max(room - span * view.k - 40, v)));
    view.x = clamp(view.x, map.width, w);
    view.y = clamp(view.y, map.height + 20, h);
    world.setAttribute('transform', `translate(${view.x.toFixed(1)} ${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
    world.classList.toggle('names', view.k > .6);
}
function fit() { if (!map) return; touched = false; const { w, h } = size(); view.k = least(); view.x = (w - map.width * view.k) / 2; view.y = (h - map.height * view.k) / 2 + 24 * view.k; place(); }
function zoom(k, cx, cy) { const f = Math.max(least(), Math.min(2.4, k)) / view.k; view.x = cx - (cx - view.x) * f; view.y = cy - (cy - view.y) * f; view.k *= f; touched = true; place(); }
function glide(nums) {
    const at = nums.map(n => stations[n]), xs = at.map(s => s.x), ys = at.map(s => s.y), { w, h } = size();
    const to = { k: Math.max(least(), Math.min(1.1, w / (Math.max(...xs) - Math.min(...xs) + 190), h / (Math.max(...ys) - Math.min(...ys) + 230))) };
    to.x = w / 2 - (Math.max(...xs) + Math.min(...xs)) / 2 * to.k; to.y = h / 2 - ((Math.max(...ys) + Math.min(...ys)) / 2 - 20) * to.k;
    const from = { ...view }, t0 = performance.now(), run = ++glide.id;
    const step = t => {
        if (run !== glide.id) return;
        const p = Math.min(1, Math.max(0, (t - t0) / 350)), q = 1 - (1 - p) ** 3;
        for (const c of ['x', 'y', 'k']) view[c] = from[c] + (to[c] - from[c]) * q;
        place();
        if (p < 1) requestAnimationFrame(step);
    };
    touched = true;
    requestAnimationFrame(step);
}
glide.id = 0;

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
    if (hit.d < Math.max(24, 26 * view.k)) tap(hit.s.n);
    else if (aim) { aim = null; render(); }
};
board.addEventListener('pointerup', lift);
board.addEventListener('pointercancel', lift);
board.addEventListener('wheel', e => { e.preventDefault(); const p = spot(e); zoom(view.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), p.x, p.y); }, { passive: false });
$('fit').onclick = fit;
$('me').onclick = () => {
    const g = S?.game;
    if (!g) return;
    const mine = isRunner() ? [g.runner.at] : g.can.length ? [g.pawns[sel ?? g.can[0].pawn].at] : g.pawns.map(p => p.at);
    glide([...mine, ...moves().keys()]);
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
    if (moves().has(n)) { aim = aim === n ? null : n; return render(); }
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
const where = n => `${n}, ${stations[n].name.toLowerCase()}`;

function render(fresh = false) {
    const g = S?.game;
    document.body.className = !S ? 'home' : g ? 'play' : 'lobby';
    $('home').hidden = !!S; $('lobby').hidden = !S || !!g;
    for (const id of ['top', 'tray', 'tools']) $(id).hidden = !g;
    if (!S) { showInvite(); clearBoard(); document.title = 'palao'; return; }
    if (!g) { renderLobby(); clearBoard(); document.title = `palao, room ${S.code}`; return; }
    if (!map) return;

    if (fresh) { sel = null; pins.forEach(p => p.remove()); pins = []; requestAnimationFrame(fit); }
    const ready = g.can.filter(c => c.moves.length);
    if (!isRunner() && !ready.some(c => c.pawn === sel)) { sel = ready[0]?.pawn ?? null; aim = null; }
    if (aim && !moves().has(aim)) aim = null;
    renderBoard(g);
    renderTop(g, ready);
    renderTray(g);
    document.title = ready.length ? 'your move! palao' : 'palao';
}

function clearBoard() {
    if (!map) return;
    for (const s of map.stations) { s.shade.classList.remove('in'); s.g.classList.remove('can', 'aim', 'here'); }
    world.classList.remove('turn');
    layer.route.replaceChildren(); layer.pins.replaceChildren(); pins = []; runnerPin = null;
    edgeEls.forEach(e => e.path.classList.remove('lit'));
}

function renderBoard(g) {
    const can = moves(), over = g.phase === 'over', from = isRunner() ? g.runner.at : g.pawns[sel]?.at;
    const maybe = new Set(over ? [] : g.possible ?? []);
    world.classList.toggle('turn', can.size > 0);
    for (const s of map.stations) {
        s.shade.classList.toggle('in', maybe.has(s.n));
        s.g.classList.toggle('can', can.has(s.n));
        s.g.classList.toggle('aim', aim === s.n);
        s.g.classList.toggle('here', from === s.n || g.pawns.some(p => p.at === s.n));
        if (can.has(s.n)) { s.g.setAttribute('tabindex', 0); s.g.setAttribute('role', 'button'); s.g.setAttribute('aria-label', `go to ${where(s.n)}`); }
        else s.g.removeAttribute('tabindex');
    }
    for (const e of edgeEls) {
        const to = e.a === from ? e.b : e.b === from ? e.a : null, t = can.get(to);
        e.path.classList.toggle('lit', !!t && (t.includes(e.type) || (e.type === 'ferry' && t.includes('black'))));
    }
    g.pawns.forEach((p, i) => {
        pins[i] ??= layer.pins.appendChild(makePin(COLOURS[i], i + 1));
        const s = stations[p.at];
        pins[i].style.transform = `translate(${s.x}px, ${s.y}px)`;
        pins[i].classList.toggle('sel', can.size > 0 && i === sel);
    });
    const seen = g.log.findLastIndex(e => e.at), spotted = g.runner?.at ?? g.log[seen]?.at;
    if (!spotted) { runnerPin?.remove(); runnerPin = null; }
    else {
        if (!runnerPin) layer.pins.append(runnerPin = makePin('#111', ''));
        const s = stations[spotted], stale = !g.runner && seen < g.log.length - 1;
        runnerPin.style.transform = `translate(${s.x}px, ${s.y}px)`;
        runnerPin.classList.toggle('old', stale);
        runnerPin.querySelector('text').textContent = isRunner() ? 'me' : stale ? '?' : '!';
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
    if (g.phase === 'over') { status = 'game over'; sub = ''; }
    else if (run) {
        status = ready.length ? (g.doubling ? 'go again' : 'your move') : "they're moving";
        sub = nextUp ? `you surface ${soon}${nextUp === n + 1 ? '. pick a good spot' : ''}` : 'last stretch';
    } else {
        const last = g.log.findLastIndex(e => e.at);
        status = ready.length ? (ready.length > 1 ? `your move, ${ready.length} to go` : 'your move')
            : g.phase === 'runner' ? `${g.cast.runner === null ? 'the runner' : who} is moving` : 'your team is moving';
        sub = last < 0 ? `unseen so far. surfaces ${soon}` : last === n - 1 && g.phase === 'chasers' ? `spotted at ${where(g.log[last].at)}`
            : `last seen at ${where(g.log[last].at)}${soon ? `. surfaces ${soon}` : ''}`;
        if (!g.can.length) sub = `watching. ${sub}`;
    }
    $('status').textContent = status; $('sub').textContent = sub;
    $('log').style.setProperty('--cols', g.moves > 14 ? 12 : g.moves);
    $('log').replaceChildren(...Array.from({ length: g.moves }, (_, i) => {
        const e = g.log[i], surface = g.reveals.includes(i + 1);
        const li = el('li', { textContent: e ? e.at ?? LETTER[e.ticket] : i + 1, className: [surface && !e && 'surface', e?.ticket, e?.double && 'dbl'].filter(Boolean).join(' ') });
        li.setAttribute('aria-label', e ? `move ${i + 1}: ${WORD[e.ticket]}${e.at ? `, surfaced at ${where(e.at)}` : ''}` : `move ${i + 1}${surface ? ', surfaces' : ''}`);
        return li;
    }));
    tick();
}

function renderTray(g) {
    const over = g.phase === 'over', run = isRunner(), pick = $('pick'), end = $('end');
    $('cards').replaceChildren(...g.pawns.map((p, i) => {
        const mine = g.cast.pawns[i] === S.you, movable = !over && g.can.some(c => c.pawn === i && c.moves.length);
        const dot = el('i', { className: 'dot', textContent: i + 1 });
        dot.style.background = COLOURS[i];
        const card = el(movable ? 'button' : 'div', { className: `card${i === sel && movable ? ' on' : ''}${!over && g.phase === 'chasers' && !movable && (p.moved || p.out) ? ' done' : ''}` },
            el('b', {}, dot, el('span', { textContent: p.out && !over ? 'stuck' : mine ? 'you' : nameOf(g.cast.pawns[i]) })),
            el('div', { className: 'tix' }, ...['taxi', 'bus', 'metro'].map(t => el('i', { className: `${t}${p.tickets[t] ? '' : ' none'}`, textContent: p.tickets[t], title: `${WORD[t]} tickets` }))));
        if (movable) card.onclick = () => { sel = i; aim = null; render(); };
        return card;
    }));

    $('key').replaceChildren(...(run && !over
        ? [el('b', { textContent: `${g.black} black, ${g.doubles} double` })]
        : ['taxi', 'bus', 'metro'].map(t => el('span', { className: t, textContent: t }))));

    pick.hidden = over || !aim;
    if (!pick.hidden) {
        const go = t => { send({ t: 'move', pawn: run ? null : sel, to: aim, ticket: t, double }); aim = null; double = false; };
        const kids = [el('p', {}, `go to ${where(aim)}?`, el('button', { textContent: 'cancel', onclick: () => { aim = null; render(); } })),
            el('div', { className: 'go' }, ...[...moves().get(aim)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map(t => el('button', { className: t, textContent: t, onclick: () => go(t) })))];
        if (run && g.doubles && !g.doubling && g.moves - g.log.length >= 2)
            kids.push(el('label', {}, el('input', { type: 'checkbox', checked: double, onchange: e => { double = e.target.checked; } }), 'move twice this turn'));
        pick.replaceChildren(...kids);
    }

    end.hidden = !over;
    if (over) {
        const last = g.runner.at, n = g.log.length, won = run === (g.winner === 'runner'), who = run ? 'you' : g.cast.runner === null ? 'the runner' : nameOf(g.cast.runner);
        const told = {
            caught: `${who} got caught at ${where(last)}, on move ${n}.`,
            cornered: `${who} had nowhere left to go at ${where(last)}.`,
            escaped: `${who} got away. ${n} moves, last at ${where(last)}.`,
            stranded: `the chasers ran out of tickets. ${who} walked off from ${where(last)}.`,
        }[g.why];
        const host = S.you === S.host;
        end.replaceChildren(el('h2', { textContent: !g.can.length ? 'that\'s that.' : won ? 'you win.' : 'you lose.' }), el('p', { textContent: told }),
            el('p', { className: 'small', textContent: `so far: runners ${S.wins.runner}, chasers ${S.wins.chasers}` }),
            ...(host ? [el('div', { className: 'go' }, el('button', { className: 'main', textContent: 'play again', onclick: () => send({ t: 'start' }) }), el('button', { textContent: 'change rules', onclick: () => send({ t: 'lobby' }) }))]
                : [el('p', { className: 'small', textContent: `waiting for ${nameOf(S.host)} to go again.` })]));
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
if (!seat() && invite().length === 4) { const s = oldSeat(invite()); if (s) store(sessionStorage, 'palao', { code: s.code, token: s.token, name: s.name }); }
showInvite();
connect();
