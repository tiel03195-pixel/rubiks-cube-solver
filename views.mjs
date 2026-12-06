// Extra viewpoints for the two-phase search.
//
// A two-phase decomposition is tied to one axis of the cube (the U/D axis
// whose quarter turns leave the first phase). Rotating the whole cube so a
// different axis plays that role — or solving the inverse position — gives
// genuinely different decompositions, and the shortest one wins.
//
// The rotations are built from 3D coordinates of the 54 stickers, taken
// from the sticker tables in cube.mjs (already cross-checked against the
// contest checker). The move map of a rotation is not derived by hand: it
// is measured, by rotating a one-move cube and seeing which move of the
// rotated frame reproduces it. If a map were wrong, the caller's replay
// verification of every candidate would reject the view's answers.
import { Cubie, CORNER_STICKERS, EDGE_STICKERS, fromFacelets, toFacelets } from './cube.mjs';

const CORNER_POS = [
  [1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1],
  [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1],
];
const EDGE_POS = [
  [1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1],
  [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1],
  [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1],
];
const FACE_NORMAL = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];

const POS = new Array(54);
const NOR = new Array(54);
for (let f = 0; f < 6; f++) {
  POS[9 * f + 4] = FACE_NORMAL[f];
  NOR[9 * f + 4] = FACE_NORMAL[f];
}
CORNER_STICKERS.forEach((sts, i) => sts.forEach((s) => {
  POS[s] = CORNER_POS[i];
  NOR[s] = FACE_NORMAL[(s / 9) | 0];
}));
EDGE_STICKERS.forEach((sts, i) => sts.forEach((s) => {
  POS[s] = EDGE_POS[i];
  NOR[s] = FACE_NORMAL[(s / 9) | 0];
}));

const keyOf = (p, n) => p.join(',') + '|' + n.join(',');
const BY_KEY = new Map();
for (let s = 0; s < 54; s++) BY_KEY.set(keyOf(POS[s], NOR[s]), s);

/** perm[s] = the index the sticker at s moves to under rotation R. */
function rotationPerm(R) {
  const perm = new Array(54);
  for (let s = 0; s < 54; s++) perm[s] = BY_KEY.get(keyOf(R(POS[s]), R(NOR[s])));
  return perm;
}

/** The facelet string of the rotated cube. */
export function rotateString(s, perm) {
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = s[i];
  return out.join('');
}

// The two 120-degree rotations about a body diagonal: each cycles the
// three axes, so each makes a different original axis the vertical one.
const ROTA = ([x, y, z]) => [y, z, x];
const ROTB = ([x, y, z]) => [z, x, y];

/**
 * A view: rotate every sticker by R, then relabel the colours so the
 * centres are standard again (the rotated cube alone has permuted
 * centres and names no ordinary position; relabelled, it is exactly the
 * conjugate position). The view's move map is measured, not derived:
 * rho[m] is the move that, in the view's frame, does what m does at home.
 */
function makeView(R) {
  const perm = rotationPerm(R);
  const letterMap = FACE_NORMAL.map((n) => {
    const t = R(n);
    return FACE_NORMAL.findIndex((m) => m[0] === t[0] && m[1] === t[1] && m[2] === t[2]);
  });
  const transform = (s) => {
    const rotated = rotateString(s, perm);
    let out = '';
    for (const ch of rotated) out += 'URFDLB'[letterMap['URFDLB'.indexOf(ch)]];
    return out;
  };
  const base = fromFacelets(transform(toFacelets(new Cubie())));
  const rho = new Array(18).fill(-1);
  for (let m = 0; m < 18; m++) {
    const target = transform(toFacelets(new Cubie().apply([m])));
    for (let mp = 0; mp < 18; mp++) {
      if (toFacelets(base.clone().apply([mp])) === target) {
        rho[m] = mp;
        break;
      }
    }
  }
  return { transform, rho, rhoInv: invertMap(rho) };
}

/** The inverse of a move map: solution moves of a rotated cube are mapped
 *  back through it. */
export function invertMap(rho) {
  const inv = new Array(18).fill(-1);
  rho.forEach((v, i) => {
    inv[v] = i;
  });
  return inv;
}

export const VIEW_A = makeView(ROTA);
export const VIEW_B = makeView(ROTB);
