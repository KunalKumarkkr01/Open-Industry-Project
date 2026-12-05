# Where a project test's time goes

`npm run test-project` steps a project's world and its programs headless (docs/project-tests.md "The runner").
A predictive-maintenance dataset needs 8,000 to 12,000 simulated hours of the 3-PLC water works, in runs of 3 to 7
days. Before this work the runner ran the works at 20 to 30× real time, and it could not write a CSV longer than about
57 h. This page records where the time went, what was changed, and what is left. Every change keeps results exactly
the same: the same seeds give byte-identical CSVs and identical check results (see "Proof" below).

## How it was measured

- Machine: the shared MacBook (8 cores, Apple silicon, Node 25.8). Another agent was running long simulations
  throughout, with a load average of 6 to 15. Absolute times swing by about 20 % from run to run. The before and after
  numbers in each table were taken back to back under the same conditions.
- Profiles: `node --cpu-prof scripts/test-project.mjs <folder> --only <test> --jobs 1`, aggregated by self time and
  by inclusive time per function. Line ticks inside `runProjectTest` were mapped to the code through vite's SSR
  transform of the file.
- Plants:
  - the water works (WTP-3) from branch `ww-int`, with its `w2-rotation` spec (3700 s, 37 checks) and `perf-2h`, a
    copy of it lasting 7200 s. It has 3 PLCs on 100 ms tasks, 6 parts, and 270 part tags a step (252 from the plant
    part). Its whole sample is 1866 tags.
  - WTP-B (examples/projects/water-treatment): 1 PLC, 21 specs, two of them 24 h long.
- Rates: 60 Hz physics, which is the default and also the minimum (`MIN_SIM_HZ`). The PLC tasks run every 100 ms, so
  they scan on one step in six.

## Before: the water works, `w2-rotation`, 1 h of plant

Without a CSV, the run took 138 s of wall time (26.7× real time). The profile came to 145 s:

| where | s | share |
|---|---:|---:|
| the runner copying tag tables (detail below) | about 62 | 43 % |
| the parts' step (`world.step`), mostly the plant model (`wwPhTick`, `wwPhStep`, transmitters) | 56.6 | 39 % |
| the three PLCs' scans (`TaskScheduler.advance`) | 7.4 | 5 % |
| the checks (`TestEvaluator.sample`) | 0.9 | < 1 % |
| Jolt (wasm) | < 1 | < 1 % |
| garbage collection | 2.2 | 1.5 % |

The runner's copying, per step:

| what | s |
|---|---:|
| the parts' table: `{ ...plcOut, ...others' outputs, ...overlay, ...faults }`, spread again every step | 24.2 |
| `BehaviorBus.setInputTags` comparing that fresh table with the last one, key by key | 14.0 |
| the PLC's input table: `{ ...worldTags, ...overlay, ...faults }`, every step | 9.1 |
| `named()`: each other controller's outputs renamed (`PLC02::...`) with `Object.fromEntries`, each scan | 7.7 |
| `tagsForController`: each other controller's inputs picked out of every tag of the line, every step | 7.1 |

These copies only happen when the plain path is off: when a test schedules an input (the rotation spec sets
`ROTATE_H` at t = 0), declares a fault, or runs more than one controller. Every multi-PLC run is like that.

With `--sample-hz 1 --csv`, the profile came to 488 s, about 3.4 times the run without a CSV. A dataset of every tag
set the runner's wanted list to null, which turned off the narrow sample. Every step then built the whole 1866-tag
table, although the sampler keeps one row a second:

| what | s |
|---|---:|
| `named(o.link.tagView)` for the two other PLCs, every step | 152 |
| `LocalPlcLink.tagView` / the typed POU's `watchInto` / `blocksInto` (each program's whole watch table) | 96 |
| spreading the whole sample together | about 82 |

The physics step itself is not where the time goes. Jolt has no rigid bodies that matter here, and its wasm frames are
under 1 % of the profile. The brief's "about 22 µs a physics step" fits that, though it was not measured again here.
The plant part's own model (the
hydraulics, the water quality and the instruments, all in `parts/_shared/ww*.js`) runs inside `world.step` on every
60 Hz step. With the runner's copying gone, it is the largest cost left.

## What was changed

All of these changes are in `src/editor/project/projectTestRunner.ts`, unless the item says otherwise.

1. **Build the whole sample only on the steps that keep a row.** `DatasetSampler.due(time)` uses the sampler's own
   test. A dataset of every tag no longer widens the checks' sample, so the checks read their few tags each step,
   just as they do without a CSV. On a due step the whole table is built exactly as before. Rows and verdicts are
   unchanged. The evaluator's narrow sample already gives the same verdict as the whole table once every checked tag
   has appeared; that is `TestEvaluator.needsNames`, and the rule is kept.
2. **Rebuild the parts' table only when one of its inputs changed.** Those inputs are the main PLC's output table (the
   link hands back the same frozen table until an output changes), each other controller's renamed outputs, an
   overlay revision count, and the fault table. Otherwise the bus gets the same object, which it recognises at once
   (`flatRecEq`'s `a === b`). That removed the 14 s of comparing as well.
3. **Write the overlay and the faults over the step's own part table** rather than copying it. The table is fresh each
   step and nothing reads it again once the next step's is taken. The keys, the values and the key order come out as
   the spread gave them.
4. **Look up another controller's inputs by name** (`inputsOf`). The link only reads its own inputs
   (`LocalPlcLink.cycle`), so it gets the same values.
5. **Rename another controller's outputs only when its table changed**, using a cache of the renamed keys.
6. **Hand the faults only the tags they act on.** `FaultInjector.overrides` reads, on the PLC side, the held inputs,
   a value fault's tag and a quality bit, and on the parts' side, the outputs a held fault keeps. A spread of the
   whole line (`{ ...worldTags, ...overlay }`, `{ ...plcOut, ...overlay }`) is no longer built for it each step;
   `picked()` builds just those keys, each with the value the spread would give. A fault table toward the parts that
   holds the same keys, order and values as the step before is kept as the same object (`steady()`), so the parts'
   table is not rebuilt for it.
7. **Copy tables a key at a time** (`layered()`; `BehaviorBus.tagWrites` in `src/sim/behaviorBus.ts`). With a few
   hundred keys in dictionary mode, `Object.assign` and object spread cost about three times as much as a `for...in`
   copy. A micro-benchmark with 252 + 18 tags gave 52 µs for `Object.assign` against 15 µs for `for...in`. The keys,
   the values and the order are the same. This one change took `tagWrites` from 29 % of the run to 9 %.

After these changes, the 1 h run took 32 s (116× real time) and its profile came to 35 s:

| where | s |
|---|---:|
| `world.step` (the plant model, the part wrappers, the tag writes) | 17.5 |
| `BehaviorBus.tagWrites` (the part table, fresh each step) | 3.3 to 3.9 |
| PLC scans | 2.3 |
| `inputsOf`, `named`, the parts' table | about 3.5 |

The rest is the loop, the checks and setup. With a CSV the run took 37 s (99×). The whole sample, built 3700 times,
cost about 6 s.

## The CSV: streamed, with its own columns

`DatasetSampler` used to keep every row as an object and build the CSV as one string at the end. A JavaScript string
holds at most about 2^29 characters (536 M), so that capped a run at roughly 15 simulated hours of the works' 1866
columns at 1 Hz (35 MB an hour); the 57 h in the brief is a narrower CSV. The columns are only known once the run ends, because they are every tag the run
published and every tag a fault touched. So a row is now written as CSV cells when it is taken, with its cells in the
order the tags were first seen. The row goes to a spool (`DatasetSpool`): memory in the unit tests, or a file of JSON
lines beside the CSV in the CLI (`scripts/lib/datasetFile.mjs`). When the run ends, the CSV is written from the spool
a line at a time, mapped to the final column order, under `<test>.csv.part`, and then renamed. Memory stays flat
however long the run.

The output is byte for byte what it was. The cell formatting and the layout (tags by name, or in the given order;
true values after them; then the faults and the label) are the same code, and a test checks the in-memory writer and
the file writer against each other.

- `--columns <tag,tag,...|all>` sets the tag columns apart from `--trace`. Without it, the columns are what they were
  before, so the existing commands, including `scripts/wtp/run-datasets.mjs`, write the same files.
- `--gzip` writes `<test>.csv.gz`, a series of gzip members of about 4 MB of CSV each.
- A run that is killed (Ctrl-C) leaves its spool, `<test>.csv.rows` (or `.csv.gz.rows`), and maybe a `.part`, in the
  output folder. Delete them by hand; they can be large.
- Size: every tag of the works is 35 MB a simulated hour at 1 Hz, or about 830 MB a day. The spool needs as much
  again until the run ends. For 3-to-7-day runs, use `--columns` with the tags the model needs, and `--gzip`.
- Memory, measured with `/usr/bin/time -l` on the works with every column and `--gzip`:

  | run | rows | CSV | max resident |
  |---|---:|---:|---:|
  | 2 h | 7,201 | 9 MB gzipped | 916 MB |
  | 8 h | 28,801 | 38 MB gzipped | 953 MB |
  | 26 h | 93,601 | 123 MB gzipped, 879 MB as text | 929 MB |

  The 26 h file is past the old cap, and `gzip -t` passes on it. Writing it from the spool took about 27 s after a
  16-minute run. Most of the resident set is vite's module graph and the program. `scripts/wtp/check-dataset.mjs`
  still reads a whole CSV into one string, so it cannot check a file past about 500 MB. That is out of scope here.

## Speed-ups

× real time for one test. The before and after figures in each row were taken back to back on the shared Mac.

| run | before | after | how it was run |
|---|---:|---:|---|
| water works `perf-2h` (2 h), 1 job, no CSV | 63.6× | 124.4× | alone, one after the other |
| water works `perf-2h`, 1 job, `--sample-hz 1 --csv` (1866 columns) | 6.0× | 103.4× | beside one other test-project process (the proof runs) |
| water works, 2 copies of `perf-2h`, `--jobs 2`, each | 61.9× | 122.3× | alone, one after the other |
| WTP-B `normal-24h-5ntu` / `-15ntu`, 1 job, no CSV | 269× / 257× | 277× / 277× | beside one other test-project process (the proof runs) |
| WTP-B both `normal-24h` specs, `--jobs 2`, each | 287× / 286× | 279× / 278× | alone, one after the other |
| water works `perf-2h-faults` (1 job, no CSV): `perf-2h` with an `equipmentFault` ramp on `SIM_RAW_TURBIDITY` over the whole run, `sensorNoise` on `LT102`, a `sensorDrift` on `PLC03::LT301`, and a held `commsLoss` of `link13` | 57.1× | 91.8× | beside one other test-project process |
| the same, `--sample-hz 1 --csv` | 8.0× | 78.2× | beside one other test-project process |

- **The water works runs twice as fast with no CSV, and 17 times as fast with one.** A run with a CSV is now close to a
  run without one. At about 120×, a 7-day run takes about 1.4 h, and 10,000 simulated hours take about 80 h of one
  core, or about 40 h with `--jobs 2`, which scales without loss.
- **A fault that ramps every step costs about a quarter of the run.** The parts' table then changes on every step,
  so it is copied (`layered`, 12 % of the faulted profile) and compared by the bus (`flatRecEq`, 6 %) every step. A
  table that changes has to be a new object, because the bus holds the last one by reference and parts wake up when
  it changes. Making this cheaper needs the bus to take the faults as a layer of their own, which is a change to
  `sim/behaviorBus.ts` and to Play's host as well. It is proposed here, not made.
- **WTP-B does not change, within the Mac's noise.** It runs one PLC, and with no fault and no input yet it takes the
  plain path, which never made the copies. Its time is the plant's rig (see below) and the plant model.
- **The 22× and 44× figures in the brief were measured on the scaffold's stub plant, before `ww-int`.** The real works
  started at 6× with a CSV, because each step built its 1866-tag sample.

## Proof that the results did not change

The checks were run with the code before the change (a copy of `wtp/base` at 2bb5b9e) and after it, under the same
seeds:

| what | result |
|---|---|
| `node scripts/wtp/run-datasets.mjs` (WTP-B, 17 specs with rules) | all 17 CSVs byte-identical (`cmp`); the rules output (`datasets.log`) identical; exit 0 both |
| `test-project examples/projects/water-treatment --json` | 21/21 passed both; every check's verdict, detail and `failedAt` identical (the JSON compared with `timing` and the CSV path removed) |
| `test-project examples/projects/water-treatment-skab --json` | 2/2 both, identical |
| water works `perf-2h` with `--sample-hz 1 --csv` | CSV byte-identical (35 MB, 7201 rows, 1866 columns); verdicts identical |
| the water works' 13 specs (`ww-int`, plus `perf-2h`) | 13/13 both, identical |
| water works `perf-2h-faults` (4 faults), with and without `--csv` | CSV byte-identical (68 MB); verdicts identical, the same 2 of 37 checks failing in both |

While the work was in progress, each change was checked against the CSV of `w2-rotation` (1 h, 1866 columns) from
the code before it, with `cmp`.

## What was not changed, and why

- **A coarser physics step.** 60 Hz is the scene's rate, the rate Play runs at, and `MIN_SIM_HZ`. One experiment
  lowered the minimum in a scratch copy and ran `perf-2h` with `--csv` at 30 Hz:
  - It ran at 160× real time against about 100× at 60 Hz (with a CSV), so 1.6 times as fast.
  - Every check still passed, but the CSV changed:
    - 213 of 1865 columns differ.
    - Across the numeric columns, the median of the mean deviation is 0.2 % of each column's span, and the median of
      the largest deviation is 1.3 %.
    - The pressures that track the plant's noise (`PLC02::PT205`, `PT206`) and the dosing setpoint loop
      (`DoseSp`, `PLC03::TrimPi.OUT`) differ by 12 to 14 % of their span on average. This is because the noise is
      drawn once a step, so the sequences differ, and because the loops see their inputs at another phase.
    - `XV101_OPEN`, `ZSO101` and `InletDemand` switch on different steps in 0.6 % of rows.
  - That is a different dataset, not a faster run of the same one. It is not applied. If it is wanted, it should be a
    deliberate per-project `simHz` with the plant's noise defined per second, not per step.
- **Evaluating checks only at their sample times.** An `always` or `eventually` check must see every step, or it
  would miss a value it is about. The evaluator also costs under 1 % of a run.
- **Skipping rig work in headless runs (WTP-B).** In WTP-B the plant's rig (290 links, 10 bodies) is posed every step,
  because its gauges and valves move every step. Forward kinematics (`composeInto`, `writeLocalPose`,
  `rigWorldPosesInto`) is about 30 % of a WTP-B run. The kinematic bodies and the film web
  (`cargoLoads.ts`) read those poses, and the parts read back their measured joints, so it cannot simply be skipped.
  A result-identical saving is possible: compute forward kinematics only for the links whose pose is read (bodied
  links, gripper and beam links, and their ancestors). It would be a change to `core/rig/rigPose.ts`, which the
  renderer shares, so it was left for a change of its own.
- **The plant model.** It is now the largest cost: about half of a water-works step is `wwPh*` in
  `parts/_shared/wwPhysics.js`, plus the 252 tags the plant part writes each step. It belongs to the plant's own
  authors (docs/wtp3).
