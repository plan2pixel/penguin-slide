// Makes the 40 ice rinks. Run with: npm run levels
// Every level is checked by the solver, and the fewest moves becomes its par.
import { writeFileSync } from "node:fs";
import { SIZE, parse, solve, type Level } from "../src/sim.ts";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Spec = { count: number; par: [number, number]; rocks: [number, number]; cracks: number; balls: number };
// Gentle start for kids, then cracked ice, then snowballs, then everything.
const SPECS: Spec[] = [
  { count: 3, par: [1, 2], rocks: [6, 10], cracks: 0, balls: 0 },
  { count: 3, par: [3, 3], rocks: [8, 12], cracks: 0, balls: 0 },
  { count: 6, par: [4, 5], rocks: [10, 15], cracks: 0, balls: 0 },
  { count: 7, par: [4, 7], rocks: [10, 16], cracks: 3, balls: 0 },
  { count: 7, par: [5, 8], rocks: [10, 16], cracks: 0, balls: 1 },
  { count: 7, par: [6, 9], rocks: [10, 16], cracks: 4, balls: 1 },
  { count: 7, par: [8, 12], rocks: [12, 18], cracks: 5, balls: 2 },
];

const r = rng(20261224);
const levels: Level[] = [];
const seenLayouts = new Set<string>();

function attempt(spec: Spec): Level | null {
  const cells = new Array(SIZE * SIZE).fill(".");
  const free = () => { for (let k = 0; k < 200; k++) { const i = Math.floor(r() * SIZE * SIZE); if (cells[i] === ".") return i; } return -1; };
  const nRocks = spec.rocks[0] + Math.floor(r() * (spec.rocks[1] - spec.rocks[0] + 1));
  for (let k = 0; k < nRocks; k++) { const i = free(); if (i >= 0) cells[i] = "#"; }
  for (let k = 0; k < spec.cracks; k++) { const i = free(); if (i >= 0) cells[i] = "c"; }
  const fish = free(); cells[fish] = "F";
  const start = free(); if (start < 0) return null;
  cells[start] = "S";
  const balls: number[] = [];
  for (let k = 0; k < spec.balls; k++) { const i = free(); if (i >= 0) { balls.push(i); cells[i] = "B"; } }
  const grid = cells.map((c) => (c === "S" || c === "B" ? "." : c));
  const rows = Array.from({ length: SIZE }, (_, y) => grid.slice(y * SIZE, y * SIZE + SIZE).join(""));
  const lv: Level = { rows, start, balls, par: 0 };
  const res = solve(parse(lv), spec.par[1] + 1);
  if (res.par < spec.par[0] || res.par > spec.par[1]) return null;
  // The special pieces must matter.
  if (spec.balls) {
    const without = solve(parse({ ...lv, balls: [] }), spec.par[1] + 3);
    if (without.par !== -1 && without.par <= res.par) return null;
  }
  if (spec.cracks) {
    const plain = solve(parse({ ...lv, rows: rows.map((row) => row.replace(/c/g, ".")) }), spec.par[1] + 3);
    if (plain.par !== -1 && plain.par >= res.par) return null; // cracks should make it trickier
  }
  lv.par = res.par;
  return lv;
}

for (const spec of SPECS) {
  const batch: Level[] = [];
  let tries = 0;
  while (batch.length < spec.count && tries < 40000) {
    tries++;
    const lv = attempt(spec);
    if (!lv) continue;
    const k = lv.rows.join("");
    if (seenLayouts.has(k)) continue;
    seenLayouts.add(k);
    batch.push(lv);
  }
  batch.sort((a, b) => a.par - b.par);
  console.log(`spec par ${spec.par} cracks ${spec.cracks} balls ${spec.balls}: ${batch.length} levels in ${tries} tries, pars ${batch.map((l) => l.par).join(",")}`);
  levels.push(...batch);
}
writeFileSync(new URL("../src/levels.json", import.meta.url), JSON.stringify(levels));
console.log(`wrote ${levels.length} levels`);
