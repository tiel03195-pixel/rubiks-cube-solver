// Build the best Rubik's Cube solver — entry point.
//
// Reads every instance under the input directory (i001..i010, cube.txt with
// the 54-letter facelet string) and writes the shortest solution found to
// <output>/<id>/solution.txt.
//
// Each cube is attacked from four viewpoints — as dealt, inverted, and
// under the two diagonal rotations that cycle the axes — because a
// two-phase decomposition is tied to one axis and a different axis often
// admits a shorter split. Viewpoints share one global budget of search
// nodes; whatever a cube does not spend rolls forward to the next. Work is
// budgeted in counted search nodes, never by the clock, so repeated runs
// of this program answer byte for byte the same.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets, invertMoves, mergeMoves, moveText } from './cube.mjs';
import { initSolver, solveCube } from './solver.mjs';
import { VIEW_A, VIEW_B } from './views.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Total search nodes for the whole set, table building excluded. Sized so
 *  the set finishes in a fraction of the grading budget even on a much
 *  slower machine than this one. */
const TOTAL_NODES = 180000000;

initSolver();
let pool = TOTAL_NODES;
const ids = readdirSync(I).sort();
ids.forEach((id, idx) => {
  const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(text);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let best = cube.isSolved() ? [] : null;
  if (best === null) {
    const share = Math.floor(pool / (ids.length - idx));
    let left = share;
    const views = [
      { cube, back: (ms) => ms, weight: 0.34 },
      { cube: cube.inverse(), back: invertMoves, weight: 0.22 },
      { cube: fromFacelets(VIEW_A.transform(text)), back: (ms) => ms.map((m) => VIEW_A.rhoInv[m]), weight: 0.22 },
      { cube: fromFacelets(VIEW_B.transform(text)), back: (ms) => ms.map((m) => VIEW_B.rhoInv[m]), weight: 0.22 },
    ];
    for (const view of views) {
      if (best !== null && best.length <= 17) break;
      const budget = Math.min(left, Math.max(2000000, Math.round(share * view.weight)));
      if (budget <= 0) break;
      const found = solveCube(view.cube, budget);
      left -= found.nodes;
      if (found.moves !== null) {
        const cand = mergeMoves(view.back(found.moves));
        // Never trust a view's bookkeeping: replay on the dealt cube.
        if ((best === null || cand.length < best.length) && cube.clone().apply(cand).isSolved()) {
          best = cand;
        }
      }
    }
    if (best === null && left > 0) {
      // No viewpoint produced a solution inside its slice (not expected for
      // scrambles of this size): give the dealt cube the whole remainder
      // before conceding the instance.
      const found = solveCube(cube, left);
      left -= found.nodes;
      if (found.moves !== null) {
        const cand = mergeMoves(found.moves);
        if (cube.clone().apply(cand).isSolved()) best = cand;
      }
    }
    pool -= share - left;
  }
  if (best === null || !cube.clone().apply(best).isSolved()) {
    throw new Error(`${id}: no verified solution found`);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), best.map(moveText).join(' ') + '\n');
});
