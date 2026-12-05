# WTP-3 scaffold: how the works project is laid out and how each workstream takes it over

The scaffold (W0, contract §11.2) is the project every other workstream forks from. Every interface is in place and
the stubs build and run, so a workstream replaces its own files without touching anyone else's. The spec is
[contract.md](contract.md) (v2).

## The project

`examples/projects/water-works/` ("WTP-3 Water Treatment Works"):

| Path | What it is | Owner after W0 |
|---|---|---|
| `project.json` | The program files in K4 order, the controller table (K1), the parts and the tests list | W0, changed through the coordinator |
| `scene.json` | The controllers `PLC01`, `PLC02`, `PLC03` (K2), the building, the placements and the link channels | W0, changed through the coordinator |
| `wwTags.json` | The tag table (§6.7): every tag, link channel and alarm | the coordinator (`scripts/wtp/make-ww-tags.mjs`) |
| `plc/lib.st` | Shared function blocks. `HEARTBEAT_TX` and `LINK_RX` are complete | W2 lead |
| `plc/plc01.st` | PLC-01, top-level code (instance `Main`, task T01) | W2 |
| `plc/plc02.st` | PLC-02, `PROGRAM Filtration` (task T02 on PLC02) | W2 |
| `plc/plc03.st` | PLC-03, `PROGRAM ClearwellDist` (task T03 on PLC03) | W2 |
| `parts/ww.plant/part.js` | The physics part: every tag param, and the module composition of §11.4 | W1 |
| `parts/ww.hall/part.js` | The hall and the cabinets (an empty stub) | W3 |
| `parts/ww.link/part.js` | The PLC-to-PLC link (complete) | W2 lead |
| `parts/_shared/wwLayout.js` | §9: `WW_HALL`, `WW_ELEV`, `WW_EQUIPMENT`, `WW_NOZZLES`, `WW_LINK_AT`, `WW_DOORS`, `WW_CLEARANCE` | W3, changed through the coordinator |
| `parts/_shared/wwEquipment.js` | Equipment drawing and driving (a stub) | W3 |
| `parts/_shared/wwInstruments.js` | Instruments (a stub) | W4 |
| `parts/_shared/wwPiping.js` | Pipework (a stub) | W4 |
| `tests/startup.test.json` | The scaffold start-up spec | W5 (replace it with §10.2's) |
| `tests/scaffold-link-loss.test.json` | Proves that `LINK_RX` detects a loss and a return, with `hold` and with `off` | W5 may keep it or fold it into the link specs |
| `tests/scaffold-truth-tags.test.json` | Proves that ww.plant publishes every TRUTH_ tag, and gives each TRUTH_ tag a reader so check-wiring stays clean | W5 may fold it into another spec |

Outside the project:

- `src/core/wwTags.test.ts`: the gate (§6.7).
- `scripts/wtp/make-ww-tags.mjs`: writes `wwTags.json`.
- `scripts/wtp/set-project.mjs`: sets `project.json`'s program, controller and tests, and `scene.json`'s `plcs`.
- `src/editor/shippedPrograms.test.ts` now compiles a program split over several files as one program, with
  each controller's share compiled on its own. It used to compile every `.st` file alone, and `plc01.st` cannot
  compile without `lib.st`.

**Placements.** `plant` (ww.plant) and `hall` (ww.hall) stand at the origin, unturned, so their local metres are
wwLayout.js's.

**The links.** `link12`, `link13` and `link23` (ww.link) sit inside the cabinets (`WW_LINK_AT`). Every §8.2 channel
is set on them.

**The building** (`bld_1`):

- 4 × 3 sections (40 × 30 m), `eaveHeight` 12, `roofStyle` portal, no interior columns, centred at the origin.
- At z = −4 (the monorail) the rafters' underside is at +13.16, which leaves 2.4 m over the +10.8 monorail beam.
- The building cuts each door in the middle of a 10 m wall cell, so the doors stand at the nearest cell centre
  (`WW_DOORS`):
  - personnel door: back wall, x 5
  - emergency exit: front wall, x −5
  - west dock door: z 0
  - east dock door: z 10
- **The building's roof lamps and fans cannot be turned off.** No building param controls them. The only way to drop
  them is `roofVisible=false`, which also drops the roof. W3's hall lights therefore hang alongside them.
- The wall panels stand on the footprint edge (`src/render/parts/building.ts`). The real inside faces are therefore
  at about x = ±20 and z = ±15, not the contract's ±19.8 and ±14.8 (`WW_HALL`). The contract's values are 0.2 m
  conservative.

## The tag table and how to add a tag

`wwTags.json` is the single source of truth. Its sections are:

- `tags`: 610 entries, each with name, bare name, PLC, kind, direction, type, range, unit, I/O point, default and
  description.
- `links`: the 18 channels of §8.2.
- `alarms`: the 120 alarms of §7.8, each with its condition, delay, clear condition, latch and action.

Every family in the contract is expanded to concrete names: `SIM_<M>_<X>_LIFE_H`, `ALM_<M>_TRIP` and so on. A
heartbeat travels on a REAL channel, so `TX_HB` is an INT and each `RX<n>_HB` is a REAL.

To add or change a tag:

1. Ask the coordinator. The contract changes first.
2. The coordinator edits the tables in `scripts/wtp/make-ww-tags.mjs`, then runs `node scripts/wtp/make-ww-tags.mjs`.
   `--check` verifies that the committed file is current.
3. The owner of each place the tag appears adds it there:
   - the declaration in its PLC's `.st` (VAR_INPUT for a transmitter, HMI, INIT, TUNE or RX input; VAR_OUTPUT for a
     command, status, alarm or TX output)
   - the param in `ww.plant/part.js` for an AI, QUALITY, DI, AO, DO or TRUTH tag
   - the channel on a link placement (`npm run edit-part -- examples/projects/water-works link23 --params bBtoA3In=...,bBtoA3Out=...`)
     and the line in `CONTRACT_LINKS` in the gate
4. Run `npx vitest run src/core/wwTags.test.ts`. It fails until every place agrees.

A SIM_ tag is read by its fixed name inside ww.plant and is not a param, as in WTP-B.

**What the gate checks:**

- every VAR_INPUT and VAR_OUTPUT, both ways, on the right PLC, with the right direction and type
- every tag param default of every built part, and every tag value on every placement
- that ww.plant writes every AI, QUALITY, DI and TRUTH tag and reads every AO and DO tag
- that the links equal §8.2 (an independent copy in the test), both in the table and on the placements
- that every input, fault and check tag of every spec, and every rules column, is a table tag or a runner column
- that no rules file uses `skipIfMissing`

## How each workstream replaces its stub

- **W1 (physics).**
  - Write `parts/_shared/wwPhysics.js`.
  - In `ww.plant/part.js`, replace the sections marked `STUB (W1 replaces)`: the constant `tx`, the echoed
    feedbacks, `WW_STUB_TRUTH`, `wwStubView` and `WW_STUB_LEVELS_M`.
  - Keep the tag params, the `view` and `tx` shapes, and the calls to `wwEquipment`, `wwPiping` and `wwInstruments`.
  - The plant's own params (`seed`, `rawTurbidityNtu`, `waterTempC`, `t102StartPct`, `t401StartPct`) are W1's to
    extend.
- **W2 (control).**
  - Replace everything below the declarations in `plc01.st`, `plc02.st` and `plc03.st`.
  - The declarations are generated from the table. Keep them in step with it: the gate checks them.
  - The lead adds the remaining function blocks to `lib.st` and keeps `HEARTBEAT_TX` and `LINK_RX`.
  - The stub's `ALM_ANY` is already the OR of every alarm of its PLC.
  - An `INIT_` input of 0 (absent) means the compiled default. The declared initial values hold when no test writes
    the input: a VAR_INPUT nothing writes keeps its initialiser.
- **W3 (visuals).**
  - Replace `wwEquipment.js`. Every export is already called from ww.plant, so no part.js edit is needed.
  - Write `wwHall.js` and `wwCabinets.js`, and replace `ww.hall/part.js`.
  - Fill the TODO nozzles in `wwLayout.js` through the coordinator.
- **W4 (piping and instruments).**
  - Replace `wwPiping.js` and `wwInstruments.js`.
  - `wwInstrumentRig()`, `WW_INSTRUMENT_MATERIALS`, `wwPipingRig()` and `wwPipingGeometry(g)` are the scaffold's
    additions to §11.4's list, so that joints, materials and pipes need no part.js edit.
  - `site` is `{ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }`.
- **W5 (tests).**
  - Replace `tests/startup.test.json` with §10.2's spec.
  - Ask the coordinator to change the `tests` list (`node scripts/wtp/set-project.mjs <folder> <settings.json>` with
    `{ "tests": [...] }`).

After any merge, rebuild the parts. Never merge `behavior.js` or `manifest.json` by hand:

    npm run build-parts -- examples/projects/water-works/parts/ww.plant --force
    npm run build-parts -- examples/projects/water-works/parts/ww.hall --force
    npm run build-parts -- examples/projects/water-works/parts/ww.link --force

## A platform limit found while scaffolding: a link loss reaches every link that reads the same TX tag

A `commsLoss` fault on one part forces its outputs side by tag name, for every part
(`projectTestRunner.ts` `resolveFaults`, then `setBehaviorInputTags`).

Four TX tags are read by two links each:

- `TX_HB` (link12, link13), `PLC02::TX_HB` (link12, link23) and `PLC03::TX_HB` (link13, link23)
- `PLC02::TX_BW_ACTIVE` (link12, link23)

Dropping one link therefore freezes (with `hold`) or zeroes (with `off`) those tags on the other link as well. The
measured effects:

- Dropping `link23` also makes `ALM_LINK12` and `ALM_LINK13` true on PLC-01.
- Dropping `link12` with `off` also makes `PLC03::ALM_LINK23` true.

The scaffold's link-loss spec therefore checks only the lost link's own alarms. Either fix closes the gap:

- a TX tag per link, which is a contract change
- an engine change that applies a part's `commsLoss` outputs to that part only

The coordinator decides which.

## Build and test

Run from the worktree, with `export PATH=/opt/homebrew/bin:$PATH` on the Mac.

    npm run build-parts -- --check examples/projects/water-works/parts/ww.plant   # and ww.hall, ww.link
    npm run check-st -- examples/projects/water-works
    npm run check-wiring -- examples/projects/water-works
    npm run validate-project -- examples/projects/water-works
    npm run test-project -- examples/projects/water-works
    npx vitest run src/core/wwTags.test.ts
    node scripts/wtp/make-ww-tags.mjs --check

Then run the shared verification:

- `npx tsc -b`
- `npx vitest run`: only the six known failures
- WTP-B: `npm run test-project -- examples/projects/water-treatment` (21/21)
- SKAB: `npm run test-project -- examples/projects/water-treatment-skab` (2/2)

`check-st` works on this project since the multi-PLC checkers were fixed ([platform-gaps.md](platform-gaps.md)), so
the note in contract §11.5 that it is not used is out of date.
