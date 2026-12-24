import LEVELS_JSON from "./levels.json";
import { SIZE, DX, DY, parse, move, type Dir, type Level, type State, type Step } from "./sim";
import { store } from "./store";
import { sfx, unlockAudio, isMuted, setMuted } from "./sound";

const LEVELS = LEVELS_JSON as Level[];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const cv = $("cv") as HTMLCanvasElement;
const g = cv.getContext("2d")!;

let best: Record<number, number> = store.get("best", {}); // level index -> fewest moves
let idx = 0;
let state: State = parse(LEVELS[0]);
let history: State[] = [];
let moves = 0;
let mode: "menu" | "play" | "paused" | "won" = "menu";
let facing: Dir = 2;

// Animation of the last move
type Anim = { from: State; to: State; steps: Step[]; t: number; dur: number; won: boolean; fell: boolean };
let anim: Anim | null = null;

const unlocked = () => Math.min(LEVELS.length - 1, Object.keys(best).length);
const starsFor = (i: number, m: number) => (m <= LEVELS[i].par ? 3 : m <= LEVELS[i].par + 2 ? 2 : 1);
const totalStars = () => Object.entries(best).reduce((s, [i, m]) => s + starsFor(Number(i), m), 0);

function show(id: "start" | "game" | "map") { for (const s of ["start", "game", "map"]) $(s).hidden = s !== id; }

function load(i: number) {
  idx = i;
  state = parse(LEVELS[i]);
  history = [];
  moves = 0;
  anim = null;
  facing = 2;
  mode = "play";
  $("win").hidden = true; $("pause").hidden = true; $("toast").hidden = true;
  show("game");
  resize();
  paintHud();
  if (i === 0) toastMsg("Swipe, or use the arrows, to slide to the fish", 3500);
  else if (LEVELS[i].rows.join("").includes("c") && !LEVELS.slice(0, i).some((l) => l.rows.join("").includes("c"))) toastMsg("Cracked ice breaks once you've slid over it!", 3500);
  else if (LEVELS[i].balls.length && !LEVELS.slice(0, i).some((l) => l.balls.length)) toastMsg("Bump a snowball to push it. It can fill a hole!", 3500);
}

function paintHud() {
  $("h-level").textContent = `Level ${idx + 1} of ${LEVELS.length}`;
  $("h-moves").textContent = `Moves ${moves} · best possible ${LEVELS[idx].par}`;
}

let toastTimer = 0;
function toastMsg(msg: string, ms = 2200) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, ms);
}

function go(d: Dir) {
  if (mode !== "play" || anim) return;
  unlockAudio();
  facing = d;
  const r = move(state, d);
  if (!r.moved) { sfx.bump(); shake = 6; return; }
  history.push(state);
  moves++;
  const cells = r.steps.reduce((n, s) => n + (s.kind === "slide" || s.kind === "push" ? s.path.length : 0), 0);
  anim = { from: state, to: r.state, steps: r.steps, t: 0, dur: Math.max(0.18, cells * 0.065), won: r.won, fell: r.fell };
  sfx.slide();
  if (r.steps.some((s) => s.kind === "break")) setTimeout(() => sfx.crack(), 120);
  paintHud();
}

function finishAnim() {
  if (!anim) return;
  const a = anim;
  anim = null;
  state = a.to;
  if (a.steps.some((s) => s.kind === "push")) sfx.push();
  if (a.steps.some((s) => s.kind === "fill")) { sfx.fill(); toastMsg("Plop! The snowball filled the hole."); }
  if (a.fell) { sfx.splash(); toastMsg("Splash! Tap Undo to hop back out.", 3000); return; }
  if (!a.won) { sfx.bump(); shake = 3; }
  if (a.won) win();
}

function win() {
  mode = "won";
  sfx.win();
  const prev = best[idx];
  if (prev === undefined || moves < prev) { best[idx] = moves; store.set("best", best); }
  const s = starsFor(idx, moves);
  $("w-title").textContent = `Level ${idx + 1}`;
  $("w-stars").textContent = "★".repeat(s) + "☆".repeat(3 - s);
  $("w-moves").textContent = String(moves);
  $("w-par").textContent = String(LEVELS[idx].par);
  $("w-total").textContent = `${totalStars()} / ${LEVELS.length * 3}`;
  $("w-tip").textContent = s === 3 ? (moves < LEVELS[idx].par ? "Fewer moves than we thought possible!" : "Perfect: the fewest moves possible.") : `It can be done in ${LEVELS[idx].par}. Try again for three stars?`;
  const last = idx === LEVELS.length - 1;
  $("w-kicker").textContent = last ? "You finished every rink!" : "Fish caught!";
  $("btn-next").hidden = last;
  setTimeout(() => { if (mode === "won") $("win").hidden = false; }, 550);
}

function undo() {
  if (mode !== "play" || anim || !history.length) return;
  state = history.pop()!;
  moves = Math.max(0, moves - 1);
  sfx.undo();
  $("toast").hidden = true;
  paintHud();
}

// ---------- Input ----------
const stage = cv.parentElement!;
let swipe: { x: number; y: number; id: number } | null = null;
stage.addEventListener("pointerdown", (e) => { swipe = { x: e.clientX, y: e.clientY, id: e.pointerId }; stage.setPointerCapture(e.pointerId); });
stage.addEventListener("pointerup", (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
  go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
});
stage.addEventListener("pointercancel", () => { swipe = null; });
document.querySelectorAll<HTMLButtonElement>(".arr").forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.d) as Dir)));
addEventListener("keydown", (e) => {
  if ($("game").hidden) return;
  const map: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, w: 0, d: 1, s: 2, a: 3 };
  if (e.key in map) { go(map[e.key]); e.preventDefault(); }
  else if (e.key === "z" || e.key === "u" || e.key === "Backspace") undo();
  else if (e.key === "r") load(idx);
  else if (e.key === "p" || e.key === "P" || e.key === "Escape") setPaused(mode === "play");
});
$("btn-undo").addEventListener("click", undo);
$("btn-reset").addEventListener("click", () => { if (mode === "play") load(idx); });

// ---------- Drawing ----------
let dpr = 1, cell = 30, ox = 0, oy = 0, shake = 0;
function resize() {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  cell = Math.floor(Math.min(r.width - 16, r.height - 16) / SIZE);
  ox = Math.round((r.width - cell * SIZE) / 2);
  oy = Math.round((r.height - cell * SIZE) / 2);
}
addEventListener("resize", resize);
new ResizeObserver(resize).observe(cv);

const snow = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.2, s: 8 + Math.random() * 18 }));

function tileAt(grid: string[], i: number, t: number) {
  const x = ox + (i % SIZE) * cell, y = oy + Math.floor(i / SIZE) * cell;
  const c = grid[i];
  if (c === "w") {
    g.fillStyle = "#2f74b5";
    g.beginPath(); g.roundRect(x + 1, y + 1, cell - 2, cell - 2, cell * 0.2); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1.5;
    const k = (t * 0.8 + i) % 1;
    g.beginPath(); g.ellipse(x + cell / 2, y + cell / 2, cell * 0.15 + k * cell * 0.25, cell * 0.07 + k * cell * 0.12, 0, 0, 6.28); g.globalAlpha = 1 - k; g.stroke(); g.globalAlpha = 1;
    return;
  }
  g.fillStyle = (Math.floor(i / SIZE) + i) % 2 ? "#d9f2ff" : "#cdeeff";
  g.fillRect(x, y, cell, cell);
  if (c === "c") {
    g.strokeStyle = "#5e9cc4"; g.lineWidth = Math.max(1.2, cell * 0.04);
    g.beginPath();
    g.moveTo(x + cell * 0.15, y + cell * 0.3); g.lineTo(x + cell * 0.45, y + cell * 0.5); g.lineTo(x + cell * 0.4, y + cell * 0.85);
    g.moveTo(x + cell * 0.45, y + cell * 0.5); g.lineTo(x + cell * 0.85, y + cell * 0.35);
    g.moveTo(x + cell * 0.6, y + cell * 0.42); g.lineTo(x + cell * 0.7, y + cell * 0.75);
    g.stroke();
  }
  if (c === "#") {
    g.fillStyle = "#7d93a8";
    g.beginPath(); g.roundRect(x + cell * 0.08, y + cell * 0.14, cell * 0.84, cell * 0.78, cell * 0.3); g.fill();
    g.fillStyle = "#97abbf";
    g.beginPath(); g.roundRect(x + cell * 0.16, y + cell * 0.18, cell * 0.5, cell * 0.3, cell * 0.15); g.fill();
    g.fillStyle = "#fff";
    g.beginPath(); g.roundRect(x + cell * 0.12, y + cell * 0.1, cell * 0.6, cell * 0.16, cell * 0.08); g.fill(); // snow cap
  }
  if (c === "F") {
    const bob = Math.sin(t * 3) * cell * 0.04;
    g.save(); g.translate(x + cell / 2, y + cell / 2 + bob);
    g.fillStyle = "rgba(255,159,28,0.18)"; g.beginPath(); g.arc(0, 0, cell * 0.45, 0, 6.28); g.fill();
    g.fillStyle = "#ff9f1c";
    g.beginPath(); g.ellipse(-cell * 0.04, 0, cell * 0.26, cell * 0.15, 0, 0, 6.28); g.fill();
    g.beginPath(); g.moveTo(cell * 0.18, 0); g.lineTo(cell * 0.36, -cell * 0.14); g.lineTo(cell * 0.36, cell * 0.14); g.closePath(); g.fill();
    g.fillStyle = "#173049"; g.beginPath(); g.arc(-cell * 0.18, -cell * 0.03, cell * 0.035, 0, 6.28); g.fill();
    g.restore();
  }
}

function ball(px: number, py: number) {
  g.fillStyle = "#ffffff";
  g.beginPath(); g.arc(px, py, cell * 0.36, 0, 6.28); g.fill();
  g.fillStyle = "#d5e6f1";
  g.beginPath(); g.arc(px + cell * 0.08, py + cell * 0.1, cell * 0.24, 0, 6.28); g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath(); g.arc(px - cell * 0.05, py - cell * 0.06, cell * 0.26, 0, 6.28); g.fill();
  g.strokeStyle = "#a9c7da"; g.lineWidth = 1.5;
  g.beginPath(); g.arc(px, py, cell * 0.36, 0, 6.28); g.stroke();
}

function penguin(px: number, py: number, d: Dir, t: number, sliding: boolean, sink = 0) {
  g.save();
  g.translate(px, py + sink * cell * 0.3);
  g.globalAlpha = 1 - sink;
  const s = cell / 40;
  g.scale(s, s);
  const lean = sliding ? (d === 1 ? 0.25 : d === 3 ? -0.25 : 0) : Math.sin(t * 2) * 0.04;
  g.rotate(lean);
  g.fillStyle = "rgba(23,48,73,0.18)"; g.beginPath(); g.ellipse(0, 16, 12, 4, 0, 0, 6.28); g.fill();
  g.fillStyle = "#ff9f1c"; g.beginPath(); g.ellipse(-5, 15, 4, 2.5, 0, 0, 6.28); g.ellipse(5, 15, 4, 2.5, 0, 0, 6.28); g.fill();
  g.fillStyle = "#1d2b3a"; g.beginPath(); g.ellipse(0, 0, 12, 16, 0, 0, 6.28); g.fill();
  if (d !== 0) { g.fillStyle = "#fff"; g.beginPath(); g.ellipse(d === 1 ? 2 : d === 3 ? -2 : 0, 3, 8, 11, 0, 0, 6.28); g.fill(); }
  const ex = d === 1 ? 4 : d === 3 ? -4 : 0;
  if (d !== 0) {
    g.fillStyle = "#fff"; g.beginPath(); g.arc(ex - 4, -7, 2.6, 0, 6.28); g.arc(ex + 4, -7, 2.6, 0, 6.28); g.fill();
    g.fillStyle = "#1d2b3a"; g.beginPath(); g.arc(ex - 4 + (d === 1 ? 1 : d === 3 ? -1 : 0), -7, 1.3, 0, 6.28); g.arc(ex + 4 + (d === 1 ? 1 : d === 3 ? -1 : 0), -7, 1.3, 0, 6.28); g.fill();
    g.fillStyle = "#ff9f1c"; g.beginPath(); g.moveTo(ex - 3, -3); g.lineTo(ex + 3, -3); g.lineTo(ex + (d === 1 ? 6 : d === 3 ? -6 : 0), d === 2 ? 2 : -1); g.closePath(); g.fill();
  }
  g.fillStyle = "#e84855"; g.fillRect(-10, -1, 20, 3); // scarf
  g.restore();
}

const center = (i: number) => [ox + (i % SIZE) * cell + cell / 2, oy + Math.floor(i / SIZE) * cell + cell / 2];

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (!$("game").hidden) {
    if (anim && mode !== "paused") { anim.t += dt; if (anim.t >= anim.dur) finishAnim(); }
    const W = cv.width / dpr, H = cv.height / dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#fff";
    for (const f of snow) { f.y += (f.s * dt) / H; if (f.y > 1) { f.y = 0; f.x = Math.random(); } g.globalAlpha = 0.7; g.beginPath(); g.arc(f.x * W + Math.sin(t + f.s) * 5, f.y * H, f.r, 0, 6.28); g.fill(); }
    g.globalAlpha = 1;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    shake = Math.max(0, shake - dt * 30);
    g.save(); g.translate(sx, 0);
    // rink edge
    g.fillStyle = "#ffffff";
    g.beginPath(); g.roundRect(ox - 8, oy - 8, cell * SIZE + 16, cell * SIZE + 16, 18); g.fill();
    g.strokeStyle = "#9fc9e0"; g.lineWidth = 3; g.stroke();
    const shownGrid = anim ? anim.from.grid : state.grid;
    for (let i = 0; i < SIZE * SIZE; i++) tileAt(shownGrid, i, t);
    // what moves where during the animation
    let pp = center(state.pos), sliding = false, sink = 0;
    let balls = state.balls.map((b) => center(b));
    if (anim) {
      const a = anim;
      const slides = a.steps.filter((s): s is Extract<Step, { kind: "slide" }> => s.kind === "slide");
      const push = a.steps.find((s): s is Extract<Step, { kind: "push" }> => s.kind === "push");
      const pPath = [a.from.pos, ...slides.flatMap((s) => s.path)];
      const bPath = push ? [a.from.balls[push.ball], ...push.path] : [];
      const total = pPath.length - 1 + Math.max(0, bPath.length - 1);
      const f = Math.min(1, a.t / a.dur) * total;
      const pf = Math.min(f, pPath.length - 1);
      const k = Math.floor(pf), fr = pf - k;
      const [x0, y0] = center(pPath[k]), [x1, y1] = center(pPath[Math.min(k + 1, pPath.length - 1)]);
      pp = [x0 + (x1 - x0) * fr, y0 + (y1 - y0) * fr];
      sliding = true;
      balls = a.from.balls.map((b) => center(b));
      if (push) {
        const bf = Math.max(0, f - (pPath.length - 1));
        const bk = Math.min(Math.floor(bf), bPath.length - 1), bfr = bf - bk;
        const [bx0, by0] = center(bPath[bk]), [bx1, by1] = center(bPath[Math.min(bk + 1, bPath.length - 1)]);
        balls[push.ball] = [bx0 + (bx1 - bx0) * bfr, by0 + (by1 - by0) * bfr];
      }
      // cracked ice turns to water as the penguin leaves it
      for (const s of a.steps) if (s.kind === "break") {
        const at = pPath.indexOf(s.cell);
        if (at >= 0 && pf > at + 0.5) tileAt(a.to.grid, s.cell, t);
      }
    } else if (state.grid[state.pos] === "w") sink = 0.6;
    for (const [bx, by] of balls) ball(bx, by);
    penguin(pp[0], pp[1] - cell * 0.05, facing, t, sliding, sink);
    // direction hint on the first level
    if (idx === 0 && moves === 0 && !anim) {
      g.fillStyle = "rgba(255,159,28,0.8)";
      const [fx, fy] = center(LEVELS[0].rows.join("").indexOf("F"));
      g.beginPath(); g.arc(fx, fy, cell * (0.45 + Math.sin(t * 4) * 0.05), 0, 6.28); g.strokeStyle = "rgba(255,159,28,0.9)"; g.lineWidth = 3; g.stroke();
    }
    g.restore();
    void DX; void DY;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Menus ----------
function setPaused(p: boolean) {
  if (mode !== "play" && mode !== "paused") return;
  mode = p ? "paused" : "play";
  $("pause").hidden = !p;
}
function openMap() {
  mode = "menu";
  const grid = $("map-grid");
  grid.innerHTML = "";
  const open = unlocked();
  LEVELS.forEach((lv, i) => {
    const b = document.createElement("button");
    b.type = "button";
    const done = best[i] !== undefined;
    b.className = "lvl" + (i > open ? " locked" : "") + (i === open && !done ? " next" : "");
    b.innerHTML = `${i + 1}<small>${done ? "★".repeat(starsFor(i, best[i])) : i > open ? "🔒" : ""}</small>`;
    b.setAttribute("aria-label", `Level ${i + 1}${i > open ? ", locked" : ""}`);
    if (i <= open) b.addEventListener("click", () => load(i));
    void lv;
    grid.appendChild(b);
  });
  $("map-stars").textContent = `★ ${totalStars()} / ${LEVELS.length * 3}`;
  show("map");
}
function home() {
  mode = "menu";
  const n = unlocked();
  $("play-note").textContent = Object.keys(best).length ? `Carry on at level ${n + 1}` : "40 rinks, starting easy";
  show("start");
}
$("btn-play").addEventListener("click", () => { unlockAudio(); load(unlocked()); });
$("btn-open-map").addEventListener("click", openMap);
$("btn-map-back").addEventListener("click", home);
$("btn-levels").addEventListener("click", openMap);
$("btn-pause").addEventListener("click", () => setPaused(mode === "play"));
$("btn-resume").addEventListener("click", () => setPaused(false));
$("btn-restart").addEventListener("click", () => load(idx));
$("btn-quit").addEventListener("click", openMap);
$("btn-next").addEventListener("click", () => load(Math.min(idx + 1, LEVELS.length - 1)));
$("btn-again").addEventListener("click", () => load(idx));
$("btn-map").addEventListener("click", openMap);
addEventListener("blur", () => setPaused(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) setPaused(true); });

const muteBtns = document.querySelectorAll<HTMLButtonElement>(".mute");
const paintMute = () => muteBtns.forEach((b) => { b.textContent = isMuted() ? "🔇" : "🔊"; b.setAttribute("aria-label", isMuted() ? "Sound off" : "Sound on"); });
muteBtns.forEach((b) => b.addEventListener("click", () => { unlockAudio(); setMuted(!isMuted()); paintMute(); }));
paintMute();
home();

declare global { interface Window { __game: unknown } }
window.__game = {
  get mode() { return mode; },
  get idx() { return idx; },
  get moves() { return moves; },
  get busy() { return !!anim; },
  load,
  go,
  levels: LEVELS,
};
