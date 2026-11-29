import type { SceneLayout } from './data';

/*
 * 길찾기: 장면을 0.4m 칸으로 나눠 막힌 칸을 피해 가는 A* 경로를 만들고,
 * 일직선으로 갈 수 있는 중간 점은 건너뛰어 자연스럽게 걷게 함
 */

const CELL = 0.4;

export interface Grid {
  x0: number;
  z0: number;
  w: number;
  h: number;
  blocked: Uint8Array;
}

export const buildGrid = (layout: SceneLayout, extra: { x: number; z: number; r: number }[], radius: number): Grid => {
  const b = layout.bounds;
  const w = Math.ceil((b.maxX - b.minX) / CELL) + 1;
  const h = Math.ceil((b.maxZ - b.minZ) / CELL) + 1;
  const blocked = new Uint8Array(w * h);
  const r = radius + 0.06;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = b.minX + i * CELL;
      const z = b.minZ + j * CELL;
      let bad = false;
      for (const box of layout.boxes) {
        if (x > box.minX - r && x < box.maxX + r && z > box.minZ - r && z < box.maxZ + r) {
          bad = true;
          break;
        }
      }
      if (!bad) {
        for (const c of [...layout.circles, ...extra]) {
          if (Math.hypot(x - c.x, z - c.z) < c.r + r) {
            bad = true;
            break;
          }
        }
      }
      blocked[j * w + i] = bad ? 1 : 0;
    }
  }
  return { x0: b.minX, z0: b.minZ, w, h, blocked };
};

const toCell = (g: Grid, x: number, z: number) => {
  const i = Math.max(0, Math.min(g.w - 1, Math.round((x - g.x0) / CELL)));
  const j = Math.max(0, Math.min(g.h - 1, Math.round((z - g.z0) / CELL)));
  return [i, j] as const;
};

const isFree = (g: Grid, i: number, j: number) => i >= 0 && j >= 0 && i < g.w && j < g.h && !g.blocked[j * g.w + i];

const nearestFree = (g: Grid, i: number, j: number): [number, number] | null => {
  if (isFree(g, i, j)) return [i, j];
  for (let rad = 1; rad < 12; rad++) {
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let dj = -rad; dj <= rad; dj++) {
      for (let di = -rad; di <= rad; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== rad) continue;
        if (isFree(g, i + di, j + dj)) {
          const d = di * di + dj * dj;
          if (d < bd) {
            bd = d;
            best = [i + di, j + dj];
          }
        }
      }
    }
    if (best) return best;
  }
  return null;
};

const lineFree = (g: Grid, ax: number, az: number, bx: number, bz: number) => {
  const d = Math.hypot(bx - ax, bz - az);
  const n = Math.ceil(d / (CELL * 0.5));
  for (let k = 1; k < n; k++) {
    const t = k / n;
    const [i, j] = toCell(g, ax + (bx - ax) * t, az + (bz - az) * t);
    if (!isFree(g, i, j)) return false;
  }
  return true;
};

export const findPath = (g: Grid, from: { x: number; z: number }, to: { x: number; z: number }): { x: number; z: number }[] | null => {
  if (lineFree(g, from.x, from.z, to.x, to.z)) return [to];
  const [si0, sj0] = toCell(g, from.x, from.z);
  const s = nearestFree(g, si0, sj0);
  const [ti0, tj0] = toCell(g, to.x, to.z);
  const t = nearestFree(g, ti0, tj0);
  if (!s || !t) return null;
  const N = g.w * g.h;
  const gScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const start = s[1] * g.w + s[0];
  const goal = t[1] * g.w + t[0];
  gScore[start] = 0;
  // 작은 격자라 단순한 이진 힙으로 충분
  const heap: [number, number][] = [[0, start]];
  const push = (f: number, n: number) => {
    heap.push([f, n]);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (heap[p][0] <= heap[c][0]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  const h = (n: number) => {
    const dx = Math.abs((n % g.w) - t[0]);
    const dz = Math.abs(Math.floor(n / g.w) - t[1]);
    return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
  };
  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414]
  ];
  let found = false;
  let guard = 0;
  while (heap.length && guard++ < 40000) {
    const [, cur] = pop();
    if (cur === goal) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;
    const ci = cur % g.w;
    const cj = Math.floor(cur / g.w);
    for (const [di, dj, cost] of dirs) {
      const ni = ci + di;
      const nj = cj + dj;
      if (!isFree(g, ni, nj)) continue;
      // 모서리를 비스듬히 가로지르지 않게
      if (di && dj && (!isFree(g, ci + di, cj) || !isFree(g, ci, cj + dj))) continue;
      const nn = nj * g.w + ni;
      const ng = gScore[cur] + cost;
      if (ng < gScore[nn]) {
        gScore[nn] = ng;
        came[nn] = cur;
        push(ng + h(nn), nn);
      }
    }
  }
  if (!found) return null;
  const cells: { x: number; z: number }[] = [];
  for (let n = goal; n !== -1; n = came[n]) {
    cells.push({ x: g.x0 + (n % g.w) * CELL, z: g.z0 + Math.floor(n / g.w) * CELL });
    if (n === start) break;
  }
  cells.reverse();
  // 원래 목적지가 막힌 칸이 아니면 정확히 그곳으로
  const [ti, tj] = toCell(g, to.x, to.z);
  if (isFree(g, ti, tj)) cells[cells.length - 1] = { x: to.x, z: to.z };
  // 일직선으로 갈 수 있으면 중간 점 생략
  const out: { x: number; z: number }[] = [];
  let ax = from.x;
  let az = from.z;
  let k = 0;
  while (k < cells.length) {
    let far = k;
    for (let m = cells.length - 1; m > k; m--) {
      if (lineFree(g, ax, az, cells[m].x, cells[m].z)) {
        far = m;
        break;
      }
    }
    out.push(cells[far]);
    ax = cells[far].x;
    az = cells[far].z;
    k = far + 1;
  }
  return out;
};
