// Real dice odds: attacker rolls up to 3, defender up to 2, ties go to the defender.
const ROLL = {};
for (const a of [1, 2, 3]) for (const d of [1, 2]) {
  const n = a + d, total = 6 ** n, seen = new Map();
  for (let i = 0; i < total; i++) {
    let v = i; const dice = [];
    for (let k = 0; k < n; k++) { dice.push(v % 6); v = (v / 6) | 0; }
    const [al, dl] = compare(dice.slice(0, a), dice.slice(a));
    const key = al * 3 + dl;
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  ROLL[a * 10 + d] = [...seen].map(([k, c]) => [(k / 3) | 0, k % 3, c / total]);
}

export function compare(att, def) {
  att.sort((x, y) => y - x); def.sort((x, y) => y - x);
  let al = 0, dl = 0;
  for (let i = 0; i < Math.min(att.length, def.length); i++) att[i] > def[i] ? dl++ : al++;
  return [al, dl];
}

const SIZE = 61, table = new Float64Array(SIZE * SIZE).fill(-1);

// Chance that `a` attacking troops (not counting the one that stays home) beat `d` defenders.
export function winChance(a, d) {
  if (d <= 0) return 1;
  if (a <= 0) return 0;
  const big = Math.max(a, d);
  if (big >= SIZE) { const s = (SIZE - 1) / big; a = Math.max(1, Math.round(a * s)); d = Math.max(1, Math.round(d * s)); }
  const i = a * SIZE + d;
  if (table[i] >= 0) return table[i];
  let p = 0;
  for (const [al, dl, q] of ROLL[Math.min(a, 3) * 10 + Math.min(d, 2)]) p += q * winChance(a - al, d - dl);
  return (table[i] = p);
}
