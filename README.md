[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tiel03195-pixel/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/tiel03195-pixel/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube solver

A two-phase (Kociemba) solver for
[make.fun](https://make.fun)'s rubiks-cube-solver-01-run-20261206 bounty.
`main.ts` reads the ten scrambled cubes in `/input/i001..i010/cube.txt`
(54-letter facelet strings, U,R,F,D,L,B order) and writes a solution in
half-turn metric to `/output/<id>/solution.txt` for each.

## How it works

- `cube.mjs` — a cubie model (corner/edge permutation + orientation),
  facelet conversion, move merging (`R R` → `R2`, `R R'` → nothing).
- `solver.mjs` — an original two-phase search. All move tables and four
  pruning tables (twist×slice, flip×slice, corner-permutation×slice,
  edge-permutation×slice with parity) are built at run time from the cubie
  model — nothing is shipped but code. Phase 1 is iterative-deepening over
  its depth; every phase-1 endpoint is completed by a full phase-2 search,
  and the shortest verified solution is kept. Candidates are verified by
  replaying them on the cubie model before they are accepted.
- `views.mjs` — the same cube attacked from four viewpoints: as dealt,
  inverted, and under the two diagonal rotations that cycle the axes
  (rotate the stickers, relabel the colours back). A two-phase split is
  tied to one axis, so a different axis — or the inverse position — often
  admits a shorter split.
- `main.ts` — shares one global budget of search nodes across cubes and
  viewpoints; unspent budget rolls forward. Work is budgeted in counted
  search nodes, never by the clock, so repeated runs produce byte-for-byte
  identical output. Neighbouring same-face turns are merged before
  writing, and every answer is replay-verified one last time.

On the kit's practice set (scrambles of 16–18 moves) the ten solutions are
16–21 moves long and the whole set, table building included, finishes in
about eleven seconds on a modest core — well inside the 60-second budget.

## Run

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=<dir with i001..i010> MAKEFUN_OUTPUT_DIR=out node main.ts
```

Bounty page: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206
Leaderboard: https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard
