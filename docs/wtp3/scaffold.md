# WTP-3 scaffold: how the works project is laid out and how each workstream takes it over

The scaffold (W0, contract §11.2) is the project every other workstream forks from. Every interface is in place and
the stubs build and run, so a workstream replaces its own files without touching anyone else's. The spec is
[contract.md](contract.md) (v2.1, which takes in the coordinator's decisions on this scaffold).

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
| `tests/scaffold-link-loss.test.json` | Proves that each link (12, 13, 23), lost with `hold` and with `off`, alarms on its own two ends and on no other link, and clears after it returns | W5 may keep it or fold it into the link specs |
| `tests/scaffold-truth-tags.test.json` | Proves that ww.plant publishes every TRUTH_ tag. It is also each TRUTH_ tag's reader, which keeps check-wiring clean | Stays in the tests list (coordinator decision, contract §11.4). W5 may fold its checks into another listed spec, but every TRUTH_ tag must keep a reader, or check-wiring gives 117 warnings |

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

- 4 × 3 sections (40 × 30 m), `eaveHeight` 11, `roofStyle` portal, no interior columns, centred at the origin.
- **Why an 11 m eave:** it is the lowest that clears the +10.8 mixer monorail (contract §9).
  - At z = −4 the rafters' underside is at +12.16.
  - The building's fans hang down to +11.3 there. A 10 m eave would bring them to +10.3, into the hoist's path.
- The building cuts each door in the middle of a 10 m wall cell, so the doors stand at the cell centres (`WW_DOORS`,
  contract §9.2):
  - personnel door: back wall, x 5
  - emergency exit: front wall, x −5
  - west dock door: z 0
  - east dock door: z 10
- **For W3: the building's roof lamps and fans cannot be turned off.** No building param controls them. The only
  way to drop them is `roofVisible=false`, which also drops the roof. Every 10 m cell has one lamp and one fan,
  hung 1.0 m and 1.3 m below the nearest purlin. Plan the hall's own lighting alongside them, not instead of them.
- **The inside faces, measured from the wall modules** (`public/models/building/Wall_*.glb`), are in `WW_HALL` and
  `WW_WALL_COLUMNS`:
  - The cladding's inner face is at x = ±19.98 and z = ±14.98.
  - A 0.4 m column stands on every 10 m grid line and projects 1.0 m inward, with a 2.43 m bracket between y 8 and 9.
  - CP-02 and the outgoing main were moved off the columns (contract §9.2).

## The tag table and how to add a tag

`wwTags.json` is the single source of truth. Its sections are:

- `tags`: 619 entries, each with name, bare name, PLC, kind, direction, type, range, unit, I/O point, default and
  description.
- `links`: the 18 channels of §8.2.
- `alarms`: the 123 alarms of §7.8, each with its condition, delay, clear condition, latch and action.

Every family in the contract is expanded to concrete names: `SIM_<M>_<X>_LIFE_H`, `ALM_<M>_TRIP` and so on. A
heartbeat travels on a REAL channel, so each `TX_HB_L<nm>` is an INT and each `RX<n>_HB` is a REAL. **Every TX tag is
read by exactly one link channel** (contract §8.1). A value two links carry has a copy per link (`TX_HB_L12`,
`TX_HB_L13`, `PLC02::TX_BW_ACTIVE_L12`, …), and the source PLC writes every copy. A new link signal follows the same
rule, and the gate enforces it.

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
- that the links equal §8.2 (an independent copy in the test), both in the table and on the placements, with one
  reader per TX tag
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
  - Every `INIT_` input is declared `:= -1.0`. A negative value means the compiled default (§7.6), and any value
    ≥ 0 is used as given, 0 included. A VAR_INPUT that nothing writes keeps its initialiser: this was measured under
    `test-project`.
  - PLC-02 also has the filter hand switches `HS_F201A_OOS` and `HS_F201B_OOS`. They give step 11, "out of service by
    hand" (§7.3).
  - `ALM_<PAIR>_NOFLOW` is the duty's no-flow trip. `ALM_<PAIR>_LOWFLOW` is the §7.1 process alarm. Both exist for
    P101 and P501 only. `ALM_P102_TRIP` feeds `ALM_COAG_FAIL`.
- **W3 (visuals).**
  - Replace `wwEquipment.js`. Every export is already called from ww.plant, so no part.js edit is needed.
  - Write `wwHall.js` and `wwCabinets.js`, and replace `ww.hall/part.js`.
  - Fill the TODO nozzles in `wwLayout.js` through the coordinator.
- **W4 (piping and instruments).**
  - Replace `wwPiping.js` and `wwInstruments.js`.
  - `wwInstrumentRig()`, `WW_INSTRUMENT_MATERIALS`, `wwPipingRig()` and `wwPipingGeometry(g)` are the scaffold's
    additions, now recorded in contract §11.4. With them, joints, materials and pipes need no part.js edit.
  - The P-501 suctions leave the sump through the east wall at z −1.1 and −0.4. They run north to the pumps in a
    covered floor trench (contract §9.2, `WW_NOZZLES`).
  - `site` is `{ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }`.
- **W5 (tests).**
  - Replace `tests/startup.test.json` with §10.2's spec.
  - Ask the coordinator to change the `tests` list (`node scripts/wtp/set-project.mjs <folder> <settings.json>` with
    `{ "tests": [...] }`).

After any merge, rebuild the parts. Never merge `behavior.js` or `manifest.json` by hand:

    npm run build-parts -- examples/projects/water-works/parts/ww.plant --force
    npm run build-parts -- examples/projects/water-works/parts/ww.hall --force
    npm run build-parts -- examples/projects/water-works/parts/ww.link --force

## Why every TX tag has one reader

A `commsLoss` fault on one part forces the outputs side by tag name, for every part that reads the tag
(`projectTestRunner.ts` `resolveFaults`, then `setBehaviorInputTags`). The scaffold first shared the heartbeat
and `PLC02::TX_BW_ACTIVE` between two links. Dropping `link23` then also raised `ALM_LINK12` and `ALM_LINK13` on
PLC-01.

Contract v2.1 gives each link its own copy of those tags. `tests/scaffold-link-loss.test.json` proves isolation:

- It drops each link, with `hold` and then with `off`.
- Each loss raises only that link's two alarms, 6 s after the drop, and they clear after the link returns.
- No other link alarm changes.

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
