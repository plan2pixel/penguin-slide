// The rules of the ice, shared by the game and the level maker.
// Cells: "." ice, "#" rock, "c" cracked ice, "w" water, "F" fish (on ice).
// Snowballs sit on ice and are tracked separately, so they can move.
export const SIZE = 10;
export type Dir = 0 | 1 | 2 | 3; // up, right, down, left
export const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

export type Level = { rows: string[]; start: number; balls: number[]; par: number };
export type State = { pos: number; grid: string[]; balls: number[] };

export type Step =
  | { kind: "slide"; path: number[] } // cells the penguin passes through, ending where it stops
  | { kind: "push"; ball: number; path: number[] } // a snowball's path after being bumped
  | { kind: "break"; cell: number } // cracked ice behind the penguin turns to water
  | { kind: "fill"; cell: number } // a snowball drops into water and makes new ice
  | { kind: "splash"; cell: number }; // the penguin slid into water

export type Result = { state: State; steps: Step[]; moved: boolean; won: boolean; fell: boolean };

export const parse = (lv: Level): State => ({
  pos: lv.start,
  grid: lv.rows.join("").split(""),
  balls: lv.balls.slice(),
});

const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

export function move(s: State, d: Dir): Result {
  const grid = s.grid.slice();
  const balls = s.balls.slice();
  const steps: Step[] = [];
  let x = s.pos % SIZE, y = Math.floor(s.pos / SIZE);
  const path: number[] = [];
  let fell = false;
  for (;;) {
    const nx = x + DX[d], ny = y + DY[d];
    if (!inside(nx, ny)) break;
    const ni = ny * SIZE + nx;
    if (grid[ni] === "#") break;
    const bi = balls.indexOf(ni);
    if (bi >= 0) {
      // Bump the snowball: it slides on until something stops it.
      let bx = nx, by = ny;
      const bpath: number[] = [];
      for (;;) {
        const mx = bx + DX[d], my = by + DY[d];
        if (!inside(mx, my)) break;
        const mi = my * SIZE + mx;
        if (grid[mi] === "#" || balls.includes(mi)) break;
        bx = mx; by = my; bpath.push(mi);
        if (grid[mi] === "w") break; // drops into the hole
      }
      if (bpath.length) {
        const end = by * SIZE + bx;
        steps.push({ kind: "slide", path: path.slice() });
        steps.push({ kind: "push", ball: bi, path: bpath });
        if (grid[end] === "w") { grid[end] = "."; balls.splice(bi, 1); steps.push({ kind: "fill", cell: end }); }
        else balls[bi] = end;
        path.length = 0;
      }
      break;
    }
    // leaving cracked ice breaks it
    const here = y * SIZE + x;
    if (grid[here] === "c") { grid[here] = "w"; steps.push({ kind: "break", cell: here }); }
    x = nx; y = ny;
    path.push(ni);
    if (grid[ni] === "w") { fell = true; break; }
  }
  if (path.length) steps.push({ kind: "slide", path });
  const pos = y * SIZE + x;
  if (fell) steps.push({ kind: "splash", cell: pos });
  const moved = pos !== s.pos || steps.some((st) => st.kind === "push");
  // Fix the order: breaks happen as the penguin passes, so keep them, but put the main slide first.
  return { state: { pos, grid, balls }, steps, moved, won: !fell && grid[pos] === "F", fell };
}

const key = (s: State) => `${s.pos}|${s.balls.slice().sort((a, b) => a - b).join(",")}|${s.grid.map((c, i) => (c === "w" ? i : "")).filter(Boolean).join(",")}|${s.grid.filter((c) => c === "c").length}`;

// Fewest moves to land on the fish, or -1 if it can't be done.
export function solve(start: State, limit = 30, maxStates = 60000): { par: number; path: Dir[] } {
  const seen = new Set([key(start)]);
  let frontier: { s: State; path: Dir[] }[] = [{ s: start, path: [] }];
  for (let depth = 1; depth <= limit && frontier.length; depth++) {
    const next: typeof frontier = [];
    for (const { s, path } of frontier) {
      for (const d of [0, 1, 2, 3] as Dir[]) {
        const r = move(s, d);
        if (!r.moved || r.fell) continue;
        if (r.won) return { par: depth, path: [...path, d] };
        const k = key(r.state);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ s: r.state, path: [...path, d] });
        if (seen.size > maxStates) return { par: -1, path: [] };
      }
    }
    frontier = next;
  }
  return { par: -1, path: [] };
}
