// A two-phase (Kociemba) solver that keeps searching for shorter solutions
// under a deterministic node budget: it never reads the clock, so two runs
// on the same cube always produce the same answer.
//
// Coordinates (all standard two-phase coordinates):
//   twist   2187   corner orientation
//   flip    2048   edge orientation
//   slice   11880  positions+order of the four middle-slice edges FR,FL,BL,BR
//                  (slice1 = slice/24 is the position-set rank, 494 when the
//                  slice edges are home set-wise; slice2 = slice%24 their order)
//   cp      40320  full corner permutation
//   e012    1320   positions+order of edges UR,UF,UL
//   e345    1320   positions+order of edges UB,DR,DF
//   ep6     20160  positions+order of the six U/D edges, inside phase 2
//   parity  2      corner permutation parity
// Phase 1 drives twist, flip and slice1 to the subgroup
// <U, D, R2, F2, L2, B2>; phase 2 finishes inside it. Pruning tables are
// exact distances in the quotient graphs of coordinate pairs, built by BFS
// at start-up (nothing is shipped but code, so the entry stays small).

import { Cubie, QUARTER } from './cube.mjs';

const Cnk = (n, k) => {
  if (k < 0 || n < k) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = n, j = 1; j <= k; i--, j++) { s = (s * i) / j; }
  return s;
};
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

/** Rank of the positions+order of `subset` cubies within permutation array arr. */
function subsetRank(arr, subset) {
  const k = subset.length;
  const member = new Set(subset);
  let a = 0;
  let x = 0;
  const seq = new Array(k);
  for (let j = 0; j < arr.length; j++) {
    if (member.has(arr[j])) {
      a += Cnk(j, x + 1);
      seq[x++] = arr[j];
    }
  }
  let b = 0;
  for (let i = 0; i < k; i++) {
    let smaller = 0;
    for (let j = i + 1; j < k; j++) if (seq[j] < seq[i]) smaller++;
    b = b * (k - i) + smaller;
  }
  return a * FACT[k] + b;
}

/** Inverse of subsetRank: fills arr with the subset cubies placed, -1 elsewhere. */
function subsetPlace(arr, subset, rank) {
  const k = subset.length;
  const fb = FACT[k];
  let a = (rank / fb) | 0;
  let b = rank % fb;
  const pos = new Array(k);
  for (let i = k - 1; i >= 0; i--) {
    let p = i;
    while (Cnk(p + 1, i + 1) <= a) p++;
    pos[i] = p;
    a -= Cnk(p, i + 1);
  }
  const digits = new Array(k);
  for (let i = k - 1; i >= 0; i--) {
    digits[i] = b % (k - i);
    b = (b / (k - i)) | 0;
  }
  const pool = subset.slice();
  const seq = new Array(k);
  for (let i = 0; i < k; i++) {
    seq[i] = pool.splice(digits[i], 1)[0];
  }
  arr.fill(-1);
  for (let i = 0; i < k; i++) arr[pos[i]] = seq[i];
}

function permRank(p) {
  let r = 0;
  for (let i = 0; i < p.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) smaller++;
    r = r * (p.length - i) + smaller;
  }
  return r;
}

function permPlace(p, rank) {
  const n = p.length;
  const digits = new Array(n);
  for (let i = n - 1; i >= 0; i--) {
    digits[i] = rank % (n - i);
    rank = (rank / (n - i)) | 0;
  }
  const pool = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) p[i] = pool.splice(digits[i], 1)[0];
}

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 11880;
const N_SLICE1 = 495;
const SLICE1_HOME = 494;
const N_CP = 40320;
const N_E3 = 1320;
const N_EP6 = 20160;

/** Phase 2's legal moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const MOVES2_QUARTER = new Set([0, 2, 9, 11]);

/** Moves allowed after a move whose face is `last` (6 = start): never the same
 *  face twice, and opposite faces only in the order U<D... i.e. D after U is
 *  allowed, U after D is not (likewise R<L, F<B), which kills duplicates. */
function nextMoves(last, pool) {
  const out = [];
  for (const m of pool) {
    const f = (m / 3) | 0;
    if (last === 6 || (f !== last && !(last >= 3 && f === last - 3))) out.push(m);
  }
  return out;
}
const ALL18 = Array.from({ length: 18 }, (_, m) => m);
const NEXT1 = Array.from({ length: 7 }, (_, last) => nextMoves(last, ALL18));
const NEXT2 = Array.from({ length: 7 }, (_, last) => nextMoves(last, MOVES2));

const T = {};
let ready = false;

function buildMoveTables() {
  const c = new Cubie();
  const scratch = new Cubie();

  const coordTable = (size, set, get, corners) => {
    const table = new Uint16Array(size * 18);
    for (let i = 0; i < size; i++) {
      set(c, i);
      for (let f = 0; f < 6; f++) {
        for (let k = 0; k < 3; k++) {
          if (corners) c.mulCorners(QUARTER[f]); else c.mulEdges(QUARTER[f]);
          table[i * 18 + f * 3 + k] = get(c);
        }
        if (corners) c.mulCorners(QUARTER[f]); else c.mulEdges(QUARTER[f]);
      }
    }
    return table;
  };

  const setTwist = (cube, v) => {
    let parity = 0;
    for (let i = 6; i >= 0; i--) { const o = v % 3; v = (v / 3) | 0; cube.co[i] = o; parity += o; }
    cube.co[7] = (3 - (parity % 3)) % 3;
  };
  const getTwist = (cube) => { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i]; return v; };
  const setFlip = (cube, v) => {
    let parity = 0;
    for (let i = 10; i >= 0; i--) { const o = v & 1; v >>= 1; cube.eo[i] = o; parity += o; }
    cube.eo[11] = parity & 1;
  };
  const getFlip = (cube) => { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i]; return v; };

  T.twistMove = coordTable(N_TWIST, setTwist, getTwist, true);
  T.flipMove = coordTable(N_FLIP, setFlip, getFlip, false);
  T.sliceMove = coordTable(N_SLICE,
    (cube, v) => subsetPlace(cube.ep, [8, 9, 10, 11], v),
    (cube) => subsetRank(cube.ep, [8, 9, 10, 11]), false);
  T.cpMove = coordTable(N_CP,
    (cube, v) => permPlace(cube.cp, v),
    (cube) => permRank(cube.cp), true);
  T.e012Move = coordTable(N_E3,
    (cube, v) => subsetPlace(cube.ep, [0, 1, 2], v),
    (cube) => subsetRank(cube.ep, [0, 1, 2]), false);
  T.e345Move = coordTable(N_E3,
    (cube, v) => subsetPlace(cube.ep, [3, 4, 5], v),
    (cube) => subsetRank(cube.ep, [3, 4, 5]), false);

  // Phase-2-only move table for ep6 (its values stay under N_EP6 inside G1).
  T.ep6Move = new Uint16Array(N_EP6 * MOVES2.length);
  for (let i = 0; i < N_EP6; i++) {
    subsetPlace(scratch.ep, [0, 1, 2, 3, 4, 5], i);
    MOVES2.forEach((m, mi) => {
      const cc = new Cubie(undefined, undefined, scratch.ep, undefined);
      cc.turn(m);
      T.ep6Move[i * MOVES2.length + mi] = subsetRank(cc.ep, [0, 1, 2, 3, 4, 5]);
    });
  }

  // slice1 (position-set) and slice2 (order) transitions from the full table.
  T.slice1Move = new Uint16Array(N_SLICE1 * 18);
  for (let s = 0; s < N_SLICE1; s++) {
    for (let m = 0; m < 18; m++) T.slice1Move[s * 18 + m] = (T.sliceMove[(s * 24) * 18 + m] / 24) | 0;
  }
  T.slice2Move = new Uint16Array(24 * 18);
  for (let s = 0; s < 24; s++) {
    for (let m = 0; m < 18; m++) T.slice2Move[s * 18 + m] = T.sliceMove[(SLICE1_HOME * 24 + s) * 18 + m] % 24;
  }

  // Merge the two 3-edge coordinates into ep6, for states inside G1
  // (both coordinates are < 336 there); -1 where the placements clash.
  T.merge = new Int32Array(336 * 336).fill(-1);
  const ea = new Array(12);
  const eb = new Array(12);
  for (let x = 0; x < 336; x++) {
    subsetPlace(ea, [0, 1, 2], x);
    for (let y = 0; y < 336; y++) {
      subsetPlace(eb, [3, 4, 5], y);
      const joined = new Array(12).fill(-1);
      let clash = false;
      for (let i = 0; i < 12; i++) {
        if (ea[i] >= 0 && eb[i] >= 0) { clash = true; break; }
        joined[i] = ea[i] >= 0 ? ea[i] : eb[i];
      }
      if (clash) continue;
      const v = subsetRank(joined, [0, 1, 2, 3, 4, 5]);
      if (v < N_EP6) T.merge[x * 336 + y] = v;
    }
  }
}

/** BFS exact distances in a quotient graph. next(idx, move) -> idx. */
function bfsPrune(size, start, moves, next) {
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur] + 1;
    for (const m of moves) {
      const j = next(cur, m);
      if (dist[j] === 255) {
        dist[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return dist;
}

function buildPruning() {
  T.pruneTS = bfsPrune(N_TWIST * N_SLICE1, SLICE1_HOME, ALL18, (i, m) => {
    const twist = (i / N_SLICE1) | 0;
    const slice1 = i % N_SLICE1;
    return T.twistMove[twist * 18 + m] * N_SLICE1 + T.slice1Move[slice1 * 18 + m];
  });
  T.pruneFS = bfsPrune(N_FLIP * N_SLICE1, SLICE1_HOME, ALL18, (i, m) => {
    const flip = (i / N_SLICE1) | 0;
    const slice1 = i % N_SLICE1;
    return T.flipMove[flip * 18 + m] * N_SLICE1 + T.slice1Move[slice1 * 18 + m];
  });
  T.pruneCPS = bfsPrune(N_CP * 24, 0, MOVES2, (i, m) => {
    const cp = (i / 24) | 0;
    const s2 = i % 24;
    return T.cpMove[cp * 18 + m] * 24 + T.slice2Move[s2 * 18 + m];
  });
  T.pruneEPS = bfsPrune(N_EP6 * 24 * 2, 0, MOVES2, (i, m) => {
    const parity = i & 1;
    const rest = (i / 2) | 0;
    const s2 = rest % 24;
    const ep6 = (rest / 24) | 0;
    const mi = MOVES2.indexOf(m);
    const nep6 = T.ep6Move[ep6 * MOVES2.length + mi];
    const ns2 = T.slice2Move[s2 * 18 + m];
    const np = MOVES2_QUARTER.has(m) ? parity ^ 1 : parity;
    return (nep6 * 24 + ns2) * 2 + np;
  });
}

export function initSolver() {
  if (ready) return;
  buildMoveTables();
  buildPruning();
  ready = true;
}

const cornerParityOf = (cp) => {
  let s = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (cp[j] < cp[i]) s++;
  return s & 1;
};

/**
 * Solve one cubie position, searching until `nodeBudget` search nodes are
 * spent (counted, never timed) and returning the shortest solution found:
 * { moves, nodes }. moves is null only when no solution of at most 24 moves
 * was found, which does not happen for reachable cubes.
 */
export function solveCube(cube, nodeBudget) {
  initSolver();
  const twist0 = (() => { let v = 0; for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i]; return v; })();
  const flip0 = (() => { let v = 0; for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i]; return v; })();
  const slice0 = subsetRank(cube.ep, [8, 9, 10, 11]);
  const cp0 = permRank(cube.cp);
  const e0120 = subsetRank(cube.ep, [0, 1, 2]);
  const e3450 = subsetRank(cube.ep, [3, 4, 5]);
  const parity0 = cornerParityOf(cube.cp);

  const path = new Int8Array(32);
  let best = null;
  let bestLen = 25;
  let spent = 0;
  let aborted = false;

  const spend = () => {
    if (++spent > nodeBudget) { aborted = true; return true; }
    return false;
  };

  const dist1 = (twist, flip, slice1) =>
    Math.max(T.pruneTS[twist * N_SLICE1 + slice1], T.pruneFS[flip * N_SLICE1 + slice1]);
  const dist2 = (cp, ep6, s2, parity) =>
    Math.max(T.pruneCPS[cp * 24 + s2], T.pruneEPS[(ep6 * 24 + s2) * 2 + parity]);

  function phase2(depth, togo, cp, ep6, s2, parity, last) {
    if (spend()) return false;
    if (togo === 0) return cp === 0 && ep6 === 0 && s2 === 0;
    if (dist2(cp, ep6, s2, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      const mi = MOVES2.indexOf(m);
      if (phase2(depth + 1, togo - 1,
        T.cpMove[cp * 18 + m],
        T.ep6Move[ep6 * MOVES2.length + mi],
        T.slice2Move[s2 * 18 + m],
        MOVES2_QUARTER.has(m) ? parity ^ 1 : parity,
        (m / 3) | 0)) return true;
      if (aborted) return false;
    }
    return false;
  }

  /** At a phase-1 endpoint inside G1: complete with phase 2, recording any
   *  solution that beats the incumbent. */
  function startPhase2(d1, cp, e012, e345, sliceFull, parity) {
    const ep6 = T.merge[e012 * 336 + e345];
    if (ep6 < 0) return;
    const s2 = sliceFull % 24;
    const lo = dist2(cp, ep6, s2, parity);
    for (let d2 = lo; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, cp, ep6, s2, parity, d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0)) {
        const cand = Array.from(path.subarray(0, d1 + d2));
        // Verify before trusting: replay on the real cubie cube.
        if (cube.clone().apply(cand).isSolved()) {
          best = cand;
          bestLen = cand.length;
        }
        return;
      }
      if (aborted) return;
    }
  }

  function phase1(depth, togo, twist, flip, slice, cp, e012, e345, parity, last) {
    if (spend()) return;
    if (togo === 0) {
      if (twist === 0 && flip === 0 && ((slice / 24) | 0) === SLICE1_HOME) {
        startPhase2(depth, cp, e012, e345, slice, parity);
      }
      return;
    }
    if (dist1(twist, flip, (slice / 24) | 0) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.twistMove[twist * 18 + m],
        T.flipMove[flip * 18 + m],
        T.sliceMove[slice * 18 + m],
        T.cpMove[cp * 18 + m],
        T.e012Move[e012 * 18 + m],
        T.e345Move[e345 * 18 + m],
        (m % 3 !== 1) ? parity ^ 1 : parity,
        (m / 3) | 0);
      if (aborted) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !aborted; d1++) {
    phase1(0, d1, twist0, flip0, slice0, cp0, e0120, e3450, parity0, 6);
  }
  return { moves: best, nodes: spent };
}
