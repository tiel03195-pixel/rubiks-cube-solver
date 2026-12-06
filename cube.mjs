// Cubie model of the 3x3x3 cube, written for this entry.
//
// A position is four arrays: cp/co hold the eight corners (which cubie sits
// in each corner slot, and its twist), ep/eo the twelve edges. Corner slots
// are ordered URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edge slots UR, UF,
// UL, UB, DR, DF, DL, DB, FR, FL, BL, BR. A move is a number face*3+power
// with face in U,R,F,D,L,B order and power 0,1,2 for a quarter, half and
// counter-quarter turn; every move counts one in the half-turn metric.
//
// The facelet string is Kociemba's: faces U,R,F,D,L,B, nine stickers each,
// row by row as the face is seen from outside (U on top for the side faces,
// F at the bottom of U's picture and at the top of D's).

export const FACE_NAMES = 'URFDLB';

/** The six clockwise quarter turns as cubie permutations with orientation deltas. */
export const QUARTER = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export class Cubie {
  constructor(cp, co, ep, eo) {
    this.cp = cp ? cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = co ? co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = ep ? ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = eo ? eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cubie(this.cp, this.co, this.ep, this.eo);
  }

  /** this := this * m on the corners only. */
  mulCorners(m) {
    const { cp, co } = this;
    const ncp = new Array(8);
    const nco = new Array(8);
    for (let i = 0; i < 8; i++) {
      const s = m.cp[i];
      ncp[i] = cp[s];
      nco[i] = (co[s] + m.co[i]) % 3;
    }
    this.cp = ncp;
    this.co = nco;
    return this;
  }

  /** this := this * m on the edges only. */
  mulEdges(m) {
    const { ep, eo } = this;
    const nep = new Array(12);
    const neo = new Array(12);
    for (let i = 0; i < 12; i++) {
      const s = m.ep[i];
      nep[i] = ep[s];
      neo[i] = (eo[s] + m.eo[i]) & 1;
    }
    this.ep = nep;
    this.eo = neo;
    return this;
  }

  mul(m) {
    return this.mulCorners(m).mulEdges(m);
  }

  /** Apply move number mv (face*3 + power). */
  turn(mv) {
    const q = QUARTER[(mv / 3) | 0];
    for (let k = 0, n = (mv % 3) + 1; k < n; k++) this.mul(q);
    return this;
  }

  apply(moves) {
    for (const mv of moves) this.turn(mv);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The inverse position: the cube that undoes this one. */
  inverse() {
    const r = new Cubie();
    for (let i = 0; i < 8; i++) {
      r.cp[this.cp[i]] = i;
    }
    for (let i = 0; i < 8; i++) {
      r.co[i] = (3 - this.co[r.cp[i]]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      r.ep[this.ep[i]] = i;
    }
    for (let i = 0; i < 12; i++) {
      r.eo[i] = this.eo[r.ep[i]];
    }
    return r;
  }
}

// Facelet layout: for each cubie slot, the string indices of its stickers,
// primary (U/D-facing for corners, U/D- or F/B-facing for edges) first.
const CORNER_STICKERS = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_STICKERS = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_HOME = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_HOME = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** The 54-letter facelet string of a cubie position. */
export { CORNER_STICKERS, EDGE_STICKERS };

export function toFacelets(c) {
  const out = new Array(54);
  for (let f = 0; f < 6; f++) out[9 * f + 4] = FACE_NAMES[f];
  for (let i = 0; i < 8; i++) {
    const home = CORNER_HOME[c.cp[i]];
    for (let n = 0; n < 3; n++) out[CORNER_STICKERS[i][(n + c.co[i]) % 3]] = home[n];
  }
  for (let i = 0; i < 12; i++) {
    const home = EDGE_HOME[c.ep[i]];
    for (let n = 0; n < 2; n++) out[EDGE_STICKERS[i][(n + c.eo[i]) % 2]] = home[n];
  }
  return out.join('');
}

/** The cubie position a facelet string names, or null when it names none. */
export function fromFacelets(s) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  const c = new Cubie();
  const seenC = new Set();
  const seenE = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_STICKERS[i][ori]] !== 'U' && s[CORNER_STICKERS[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const want = s[CORNER_STICKERS[i][ori]] + s[CORNER_STICKERS[i][(ori + 1) % 3]] + s[CORNER_STICKERS[i][(ori + 2) % 3]];
    const j = CORNER_HOME.indexOf(want);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_STICKERS[i][0]];
    const b = s[EDGE_STICKERS[i][1]];
    let j = EDGE_HOME.indexOf(a + b);
    let o = 0;
    if (j < 0) {
      j = EDGE_HOME.indexOf(b + a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return toFacelets(c) === s ? c : null;
}

/** Move number -> text ("U", "U2", "U'", ...). */
export const moveText = (mv) => FACE_NAMES[(mv / 3) | 0] + ['', '2', "'"][mv % 3];

/** The inverse of a move sequence: reversed, each move inverted. */
export function invertMoves(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[moves.length - 1 - i];
    out[i] = ((mv / 3) | 0) * 3 + (2 - (mv % 3));
  }
  return out;
}

/**
 * Merge neighbouring turns of the same face (R R -> R2, R2 R -> R',
 * R R' -> nothing, ...). Always semantics-preserving; run to a fixpoint
 * because a merge can bring two more turns of one face together.
 */
export function mergeMoves(moves) {
  const out = [];
  for (const mv of moves) {
    const face = (mv / 3) | 0;
    const top = out[out.length - 1];
    if (top !== undefined && ((top / 3) | 0) === face) {
      const q = ((top % 3) + 1 + ((mv % 3) + 1)) % 4;
      out.pop();
      if (q !== 0) out.push(face * 3 + (q - 1));
    } else {
      out.push(mv);
    }
  }
  return out;
}
