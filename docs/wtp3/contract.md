# Water treatment works (WTP-3): build contract, v2

**Changelog.** v2.6 is the PdM matrix fix: §10.4 caps each run's demand level at what the works sustains at its water and wash schedule (the v2.5 matrix planned × 1.15 where the clear-well ran down, latched LSLL-301 and stopped both P-501 for the rest of the run, so 4 runs never reached health 1, 15 more latched it, and the other 12 raised ALM_LT301_LO for 1–21 h); those 31 runs changed, only in their demand scale. No physics, control or tag changed.

v2.4 is the second scenario pass (`docs/wtp3/fix-scenarios.md` §6): §5.2 states that `TRUTH_<M>_REPLACED` holds on the ticks of the first second, so a 1 Hz dataset shows it on exactly one row (the physics lost it to rounding); §7.3 states that steps 1 and 2 last one scan each when the permits and the flow confirmation already hold, so a 1 Hz dataset shows 0 → 3; §10.2 corrects `p102-diaphragm` (the stroke stays on the flow-paced law, not within 5 % of its pre-fault value: the morning demand moves it 4–6 % on the fault-free day too), `p401a-diaphragm` (the stroke saturates at the trim's +1.0 clamp, 2 r₀ × FT301, about 45–49 %, not 100 %), `lt301-disconnect` (the hold is judged from the first bad row) and `backwash-alternate`'s step order. No control, tag or tuning changed; one physics fix (the REPLACED pulse).

v2.3 is the scenario fixes (`docs/wtp3/fix-scenarios.md`): §5.1 states that the wear crossings are at each machine's reference speed and move with speed (P-101 trips at w 0.81–1.0 over its 70–92 %); §10.2 corrects the rows whose own numbers ruled them out — the normal days' FT101 ≤ 61 (now ≤ 63.6 always and ≤ 61 on 99.95 % of rows), `shortage-dirty-filter` 64800 s (the × 1.3 deficit begins at 27100 s), p101a-bearing's trip window [35500, 37200], `p501a-bearing`'s changeover pressure (> 2.8 bar, as `p501a-trip`), `p101b`/`p501b-bearing`'s running-hours check (before B's first condition alarm), `ait402-drift` (the controller is fooled, against the fault-free day), `backwash-permit-held` (about 59 min: the filters store 7.5 m³ first) and the acceptance mix (W0 0.3). No physics, control or tag changed.

v2.2 is the W1/W2 integration (`docs/wtp3/scenarios-int.md`, `requests/W1.md` and `W2.md`): W1's source
checks applied (MX-102 G, Ten States §4.2.3, EPA Table 3-2, B403, Wagner n = 2, García-Ávila k₂₀, the IESWTR trigger,
the ISO zones and WHO wording confirmed); run feedback and ZSC semantics stated (§7); P5's air law and P23's test
restated; C-01-1's low-level exception; `P102_MAINT` for 5 min is a coagulant failure (C-01-4, R-W2-4); the condition
hold's causes, the wash machines' hold and the gap timers after an aborted wash (R-W2-3.4–3.6); staggered handover ramps
for the VFD pairs (§7.1); r₀ stays fixed (§7.4); `p101a-cavitation` restated (§10.2).

v2.1 applies the coordinator's decisions on the W0 scaffold report (`docs/wtp3/scaffold.md`). The
changes:

- **Links.** Every TX tag that two links read now has a copy per link (`TX_HB_L12`, `TX_HB_L13`, …,
  `PLC02::TX_BW_ACTIVE_L12`, `PLC02::TX_BW_ACTIVE_L23`). A `commsLoss` on one link part forces the tags that part
  reads for every part, so a shared tag let one lost link stale the others.
- **Counts.** §6.2's count is now 24 process and 27 condition channels.
- **INIT_ sentinel.** An `INIT_` input's default is −1, meaning "the compiled default", so 0 is a valid override
  (§5.5, §7.6).
- **P-102.** `ALM_P102_TRIP` is added, and `ALM_COAG_FAIL` uses it.
- **No-flow alarms.**
  - `ALM_<PAIR>_NOFLOW` is now the duty's no-flow trip (C-01-3, C-03-6).
  - The §7.1 second-pump process alarm is renamed `ALM_<PAIR>_LOWFLOW`.
  - P-401 has neither.
- **Filter hand switches.** `PLC02::HS_F201A_OOS` and `PLC02::HS_F201B_OOS` take a filter out of service (step 11).
- **Layout (§9).**
  - The eave is 11 m.
  - The doors and the inside wall faces are as the building code produces them, and the building columns are listed.
  - The P-501 suctions are at z −1.1 and −0.4.
  - CP-02 is at x 0.5 … 4.5.
  - The outgoing main is at z −5.6.
- **§11.** §11.4 lists the scaffold's extra exports, and §11.5 uses `check-st`.

v2 closes the 41 findings of `review-process.md` (R1–R19) and `review-control.md`
(C1–C22). The closure table is `docs/wtp3/closure.md`. The main changes: the average day is 45 m³/h; CT is on the
US EPA peak-hourly basis; the backwash water rate is 20 m/h; the flocculator is a paddle reel on a VFD; the clear-well
has two permit levels and the filters have an overflow limiter; the backwash sequence has eleven steps; the links
use a heartbeat on every scan; wear accrues with running time and carries health and RUL labels; there is one alarm
table; there are start-state and start-condition inputs; and W0 delivers a machine-readable tag table. v1 was the
first issue.

This is the shared contract for building a full multi-stage water treatment works in OIP on three simulated PLCs.
Every work branch for the build starts from the commit that holds this file. Change it only through the coordinator.

It follows the WTP-B contract (`docs/wtp/contract.md`, v2) in structure and rigour. The lessons this one is written
against are:

- that contract's reviews: `docs/wtp/review-hydraulics.md` H1–H10 and `docs/wtp/review-quality-control.md` Q1–Q12
- the last test round, `docs/wtp/fix-scenarios.md`
- the two reviews of v1 of this contract, `docs/wtp3/review-process.md` R1–R19 and `docs/wtp3/review-control.md`
  C1–C22

Where a rule here repeats one of theirs, the reference is given as (H5), (Q7), (F: start state), (R4) or (C7).

Marks used below:

- **[Assumed: …]** a design choice or a number with no source behind it. The coordinator can change each one
  without reopening the physics.
- **[Verify: …]** a number taken from a cited source from memory or from a secondary source. The physics agent
  checks it against the primary source before it goes into code, and corrects this file if it is wrong.
- **P-n** a physics requirement, **C-nn-n** a control requirement, **E-n** an engine change, **Kn** a platform rule
  (§2.3).
- **(Rn)** and **(Cn)** in parentheses cite the review findings this version closes (`closure.md`).
- **G-n** a platform gap (§2.2).

All the numbers in §3 were recomputed for v2 with two throwaway scripts: hand checks, and a 3-day closed-loop balance
of the clear-well with two dynamic filters, the §7.3 sequence, the permits and the limiter. Their results are quoted
where they are used, and the check values are in `closure.md`.

## Contents

1. Purpose and acceptance
2. Platform: three simulated PLCs in OIP (probe results)
3. Process design and sizing
4. Physics requirements (P1–P24)
5. Degradation, health labels and start conditions
6. Instrument and tag list, and the machine-readable tag table
7. Control philosophy per PLC, and the alarm table
8. Inter-PLC interface
9. Layout
10. Scenarios and the PdM dataset matrix
11. Workstreams, file ownership and interfaces
12. References

---

## 1. Purpose and acceptance

The works is the second test bed for the predictive-maintenance (PdM) tool, and the plant for the promo videos. It
must produce repeatable, labelled telemetry in which these kinds of event can be told apart:

- **equipment wear:**
  - bearings on the five centrifugal pumps and the air-scour blower
  - the flocculator gearbox
  - the three metering-pump diaphragms
  - filter media fouling
  - the blower inlet filter
- **instrument faults:** disconnect, stuck, drift, noise
- **control and communication faults:** an actuator that fails, a drive that trips, a lost PLC-to-PLC link
- **normal process changes:** demand over the day, raw turbidity, water temperature, duty/standby changeovers,
  backwashes
- **maintenance:** a part replaced mid-run, after which the machine is healthy again

**"7 pumps".** The approved list names eight pumps: P-101A/B, P-102, P-203, P-401A/B, P-501A/B. [Assumed: bearing
wear is modelled on the five centrifugal pumps (P-101A/B, P-203, P-501A/B) and on the blower B-204. The three metering
pumps (P-102, P-401A/B) wear at the diaphragm, which is how they fail in practice. Their small drive motors carry no
vibration sensors.] That makes six bearing modes rather than eight. The coordinator should confirm this reading with
the user.

**Physics first.** The rule from v2 stands unchanged:

- Physical values are computed inside one part (`ww.plant`) and never travel through a tag.
- A tag is what an instrument reports. Faults, PLCs and links can corrupt the report, never the water.
- The PLC programs never read a `TRUTH_` or a `SIM_` tag. Where a test must set a PLC's start state, it uses that
  PLC's own `INIT_` inputs (§5.5), which stand in for retained memory and HMI entries.

### Acceptance (definition of done)

1. **Normal days.** These 24 h no-fault runs meet P1, P2 and P15:
   - 5 NTU at 15 °C
   - 10 NTU at 15 °C
   - 5 NTU at 5 °C

   In those runs every `PLCnn::ALM_ANY` stays false from 60 s (§7). The status tags (§7) are not alarms.
2. **Invariants.**
   - Each of P2–P24 has a unit test in `src/core/wwPhysics.test.ts`.
   - The closed-loop invariants (mass balances, overflow, CT, fail-safes) have dataset rules in `tests/*.rules.json`.
3. **Scenarios.**
   - Every scenario in §10.2 passes in `npm run test-project -- examples/projects/water-works`.
   - `node scripts/wtp/run-datasets.mjs --project examples/projects/water-works` passes every rules file.
4. **PdM dataset.**
   - Every scenario exports a labelled CSV, either through `test-project --sample-hz 1 --csv <dir>` or through
     `run-datasets.mjs`, which publishes every tag.
   - The CSV carries:
     - every transmitter, feedback, command and alarm tag
     - every `TRUTH_` tag of §6.6, including each machine's wear, health state and RUL (§5.2)
     - the `SIM_` columns of the scenario's faults
     - the runner's `<TAG>__true` columns, `fault:<kind>:<target>` columns and `label` column
   - The datasets use only the runner's existing fault kinds: `sensorStuck`, `sensorDrift`, `sensorNoise`,
     `sensorDisconnect` and `equipmentFault`, plus `commsLoss` for a lost link (§2).
   - The matrix of §10.4 is generated, run, and passes its rules.
   - Rules start at t ≥ 1 s. Row 0 holds every PLC-side tag at 0, because no scan has run yet (§2.3).
5. **Untouched.** WTP-B and its SKAB variant still pass:
   - `test-project` on `examples/projects/water-treatment` gives 21/21.
   - `test-project` on `examples/projects/water-treatment-skab` gives 2/2.
   - No file under `examples/projects/water-treatment*/` changes (§11.3).
   - The WTP-B rules files give the same results through the extended `check-dataset.mjs` (§10.5).
6. **Findings closed.**
   - `docs/wtp3/physics.md` has a closure table that marks each P-n either "met (test name)" or "accepted
     simplification (reason)".
   - `docs/wtp3/control.md` does the same for each C-n.

---

## 2. Platform: three simulated PLCs in OIP

The platform was established by experiment. A throwaway project in `/tmp/wtp3probe*` was built from this branch's
tree and run with `npm run test-project`. Its parts were:

- `probe.plant`: one physics part with tags on all three PLCs
- `probe.link`: a part that copies PLC-03 outputs to PLC-02 inputs and back

It had three controllers (PLC01, PLC02, PLC03), each running one program on its own 100 ms task, and seven specs.
The probe also read `docs/projects.md`, `src/plc/DEVICE-IO.md` ("Several controllers"), `src/core/controller.ts`,
`src/plc/controller.ts`, `src/plc/sceneProgram.ts`, `src/plc/wiring.ts` and
`src/editor/project/projectTestRunner.ts`.

**Verdict: no engine change is needed before the build starts.** Every runtime path the build needs works
headless. The gaps are in the static checkers and in fault granularity. Each has a workaround, listed below, and an
optional engine change (E1–E5).

### 2.1 Answers

| Question | Answer (probe evidence) |
|---|---|
| How is each controller's program stored? | One ST program for the project. It may be split over several files, listed in order in `project.json` `program`. A controller table sits in `project.json` `controller`. Each task names its controller with `"plc": "PLC02"`. Each program instance runs on its task's controller. Every controller compiles the whole source and runs only its own instances, on memory of its own. FUNCTION_BLOCKs and FUNCTIONs are shared like a library. The code outside every POU (the instance with no `type`) belongs to the default controller only. The controllers themselves are listed in `scene.json` `plcs` (`name`, `runsOn: "app"`, `protocol`, `connect`); the first entry is the default. Proved with `plc/lib.st` + `plc02.st` + `plc03.st` + `plc01.st` (top-level code). |
| How are tags named across controllers? | The default controller (PLC01) carries bare names: `LT101`. Another controller's tags carry its name and two colons: `PLC02::DPT201A`, `PLC03::LT301`. A controller that runs exactly one program instance answers to bare names inside its prefix: `PLC02::BW_REQ` and `PLC02::Filtration.BW_REQ` are the same variable. Tag names are matched exactly; the controller name ignores case, but write it as listed. |
| How do two PLCs exchange a value? | **Only through a part.** Each controller has its own memory, and a `VAR_GLOBAL` is a separate copy per controller: PLC-03 wrote `G_SHARED`, and PLC-02 read 0 all run. There is no shared tag either: `PLC02::X` and `PLC03::X` are two tags. A part may read any controller's outputs and write any controller's inputs. So a link part that reads `PLC03::TX_BW_PERMIT` and writes `PLC02::RX03_BW_PERMIT` carries the value with a delay of about one task period (0.1 s). That is the shared-tag mechanism this contract uses (§8). It also models a real PLC-to-PLC link (PROFINET I-Device or S7 PUT/GET) honestly. |
| Do test specs, faults and the CSV export address `PLC02::TAG`? | Yes. Checks on `PLC02::BW_REQ` and `PLC02::Filtration.BW_REQ` work. Test `inputs` reach a named controller's `VAR_INPUT` (`PLC03::FORCE_HOLD`). `sensorDisconnect` on `PLC02::DPT201` drove the value to −0.375 (0 mA on 0–1.5) and `PLC02::DPT201_Q` false. `sensorStuck`, `sensorDrift` and `sensorNoise` on prefixed and bare tags all worked. `equipmentFault` on an unprefixed `SIM_` tag reaches the part; with `rampSeconds` 0.001 it acts as a step. `commsLoss` on the link part worked with `hold` and with `off`. The CSV writes prefixed headers (`PLC02::DPT201`, `PLC02::DPT201__true`, `fault:sensorDisconnect:PLC02::DPT201`), and `scripts/wtp/check-dataset.mjs` reads rules on those columns. **Exception:** a `commsLoss` `statusTag` on a named controller is refused (gap G1). |
| Do check-st, check-wiring and validate-project handle it? | **Partly** (gaps G2–G4). `test-project` is the only tool that compiles and runs all three programs. It refused a syntax error in PLC-02's program with exit 3. |
| Can one part read and write tags on all three controllers? | Yes. `probe.plant` read `P101_RUN`, `PLC02::P202_RUN` and `PLC03::P301_RUN`. It wrote `LT101`, `PLC02::DPT201` (+`_Q`) and `PLC03::LT301` (+`_Q`). Its tag params defaulted to prefixed names. |

### 2.2 Gaps, workarounds and the smallest engine changes

| # | Gap (evidence) | Workaround used by this contract | Smallest engine change (optional) |
|---|---|---|---|
| G1 | A `commsLoss` fault's `statusTag` must be an input of the **default** program. `resolveFaults` gets `plc?.inputs` only, so `PLC02::LINK_FAULT` is refused with exit 3. | Link loss is detected by heartbeats in ST (§8.3), as a real PLC does. Proved under `commsLoss` `hold` and `off`. No spec uses `statusTag` on PLC-02 or PLC-03. | **E1:** in `projectTestRunner.ts`, pass `resolveFaults` the union of the default program's inputs and each named controller's inputs, the latter prefixed with `controllerTag(name, …)`. |
| G2 | `check-st` ignores `project.json`'s `controller`. With three PROGRAMs it asks for a CONFIGURATION. With top-level code beside PROGRAMs it says "'VAR_INPUT' is outside every POU". It fails both layouts that run. | `check-st` is not a gate for this project. The compile gate is `test-project` (a startup spec of 60 s compiles all three programs). | **E2:** when `check-st` is given a project folder, read the manifest's `controller` and check `runnableSource(src, controllerFor(src, controller, stScanMs))`, as `check-wiring.mjs` already does. |
| G3 | `check-wiring` does not check a named controller's tags. Code: `wiring.ts` "another controller's tag is that controller's to drive and read". A typo `PLC02::CW_ROMM` on the link part passed, and the run then failed for lack of the value. A PLC-02 program with a syntax error also passed `check-wiring` and `validate-project`. | (a) Every exchanged signal has an end-to-end check in `link-interface.test.json` (§10): each `TX_` value set at its source must arrive at its `RX` input. (b) The machine-readable tag table `wwTags.json` (§6.6) is the single source of tag names and link channels. Every part's tag params, every scene placement's tag param values (the link parts' channels are set there, which is where the probe's typo was), every `VAR_INPUT`/`VAR_OUTPUT` and every test tag must match it. The gate `src/core/wwTags.test.ts`, written by W0 before any other workstream forks (§11.2), checks that by reading `plc/*.st`, the parts' manifests, `scene.json`'s placement params and `tests/*.json`. | **E3:** in `wiring.ts`, check each simulated controller's tags against its own compiled program, with the same undriven, unread and contested rules. `validate-project` compiles each controller's program and reports the error. |
| G4 | The bare-name warning in `sceneProgram.ts` (`wrappedProgramWarning`) and `check-wiring`'s unread/undriven rows count PROGRAM declarations across every controller, not instances per controller. An all-PROGRAM layout (PLC01 with one PROGRAM) runs correctly, since `P101_RUN` reached the part, but both tools warn falsely. | **PLC-01's code is top-level code** (no PROGRAM; the default controller's `Main` instance). PLC-02 and PLC-03 are one PROGRAM each. With that layout `validate-project` and `check-wiring` are clean (probe 2). | **E4:** count instances per controller from the controller table in `wrappedProgramWarning` and in the alias step of `check-wiring`. |
| G5 | Fault granularity. `actuatorDead` acts on **all** of a part's `dir:'in'` tags, and BOOL `sensorStuck` on **all** of its BOOL outputs. With one physics part, "P-101A fails to start" or "ZSC212A stuck" cannot be expressed as an `actuatorDead` or `sensorStuck` on one signal. v2 worked round this by overriding a command with a test `input`. That leaves the CSV `label` reading `normal`, which mislabels the dataset. | Single-actuator and single-switch failures are `SIM_` tags honoured by the physics part, set by `equipmentFault` with `rampSeconds: 0.001` (a step) and no `until` (§5.6). The CSV labels them `equipmentFault`, and the column `fault:equipmentFault:SIM_P101A_TRIP` names the device. The dataset reader maps the `SIM_*_TRIP` / `SIM_*_STUCK` columns to "control fault". | **E5:** let `actuatorDead` and BOOL `sensorStuck` take `tag` (or `tags`) instead of `part`, forcing only those signals. The label is then `actuatorDead`. |

Also learned, not gaps:

- **REAL precision.** A PLC sees a REAL as float32; a `TRUTH_` tag is float64. `TRUTH_LT301 ≤ PLC03::LT301` failed
  by 0.02. Rules that compare a transmitter with its truth need a tolerance.
- **First scan.** No scan runs before the world's first step. Row t = 0 of a CSV has every PLC output at 0, and every
  part sees all commands false at step 0. The physics must not do anything abrupt at step 0. Pumps simply ramp from
  their start state (§7.6).
- **Test inputs at t = 0.** A spec's `inputs` entry with `"at": 0` enters the runner's overlay before the world's
  first step (`projectTestRunner.ts`: the queue is drained, then `setBehaviorInputTags`, then `world.step()`). So the
  physics part sees it on step 0, and every PLC sees it on its first scan (step 1). The overlay persists for the whole
  run. That is how specs set start conditions, since a TestSpec has no params and no seed (§5.5).
- **`equipmentFault` outside its window.** The `SIM_` tag is absent before `at` and from `until` on, so the part
  reads 0 there (`docs/project-tests.md`). A maintenance window (§5.2) relies on this.
- **Bare names need one instance.** Each controller must run exactly one program instance, or its bare names
  disappear (DEVICE-IO.md, "A program wholly inside one PROGRAM"). This is a hard rule (K1).
- **The `_Q` quality bit.** `sensorDisconnect` forces `<TAG>_Q` only when the program declares it as an input or a
  part writes it. The physics part writes every `_Q` (P21).
- **Link parts.** A part can only read PLC outputs, so a link part must read the source controller's `VAR_OUTPUT`
  and write the destination's `VAR_INPUT`.
- **Speed.** The probe ran at 800–1800× real time. The full plant's 24 h runs are expected near WTP-B's ~500×. The
  tests workstream measures this and reports it.

### 2.3 Platform rules for this build

- **K1.** One program instance per controller.
  - PLC-01: top-level code, instance `Main` with no type, on task `T01`.
  - PLC-02: `PROGRAM Filtration`, instance `Filtration`, task `T02` (`plc: "PLC02"`).
  - PLC-03: `PROGRAM ClearwellDist`, instance `ClearwellDist`, task `T03` (`plc: "PLC03"`).
  - Every task is 100 ms, priority 10.
- **K2.** Controllers in `scene.json` `plcs`, in this order: `PLC01` (default), `PLC02`, `PLC03`. All three run in
  the app (`runsOn: "app"`).
- **K3.** A `VAR_GLOBAL` is never used to pass data. `VAR_GLOBAL CONSTANT` in `plc/lib.st` may hold shared design
  constants, since each controller reads its own identical copy.
- **K4.** Program files, in this `project.json` order: `plc/lib.st` (function blocks and constants), `plc/plc02.st`,
  `plc/plc03.st`, `plc/plc01.st` (PLC-01's top-level code last).
- **K5.** Command tags are `VAR_OUTPUT` and transmitter tags `VAR_INPUT`, so a wrong wiring direction is a
  `contested` error rather than a silent overwrite (DEVICE-IO.md).

---

## 3. Process design and sizing

### 3.1 Design basis

| Item | Value | Basis |
|---|---|---|
| Rated filtered output (gross) | **60 m³/h = 1.44 ML/d** | The filters are sized on it (Ten States §4.3.1): 6 m/h on 10 m². "Gross" means that it includes the water each wash uses (R6). |
| Net output capacity, flat out | **about 1.33 ML/d at 5 NTU, 1.23 ML/d at 10 NTU, 1.11 ML/d at 15 NTU** | 1.44 ML/d less the waste of each wash (drain-down 7.8 m³, wash water up to 17.7 m³, filter-to-waste 7–14 m³), less the production lost while a filter is out (about 22 min at the 36 m³/h limit per wash). Washes a day come from the run lengths at 6 m/h (§3.4). |
| Average-day demand | **45 m³/h = 1.08 ML/d** | At 150–250 L per person per day it serves about 4,300–7,200 people [Assumed: per-capita figure]. It sits 19 % below the net capacity at 5 NTU and 12 % below it at 10 NTU. v1 used 50 m³/h, which left about 4 % margin at 10 NTU: its 10 NTU day reached the 30 % low alarm and its cold days collapsed in the balance (R6, §3.6). |
| Peak-hour demand | **58.5 m³/h** | Demand pattern ±30 % about the average (§3.8) [Assumed]. |
| CT design flow | **70 m³/h** | It sizes the CT low-low level (§3.6). Kept from v1 as a conservative value: 20 % over the peak hour. |
| Raw water | Lowland surface water from an upstream raw reservoir, delivered under gravity through XV-101. Design turbidity **5 NTU** (range 2–10 NTU, events to 20 NTU), temperature **15 °C** (range 4–25 °C), alkalinity **50 mg/L as CaCO₃**, pH 7.2 | [Assumed: source]. Direct filtration (no clarifier) suits low-turbidity water, typically below about 10–15 NTU (MWH 2012 ch. 11) [Verify: the exact limit cited there]. Ten States §4.3.5 requires pilot studies before direct filtration is approved. **In a real works this choice would need a pilot study; here it is assumed** [Assumed: direct filtration without a pilot study]. |
| Process | Raw tank → intake pumps → in-line static mixer with alum → paddle flocculator → twin rapid gravity sand filters (air scour then water backwash, filter-to-waste) → baffled clear-well with hypochlorite at its inlet → high-lift pumps holding a set pressure on the outgoing main | The approved design. With a flocculator and no clarifier, this is **direct filtration**. |

**The gravity cascade (why the clear-well is under the filters).** The floc tank, the filters and the clear-well run
by gravity. Each water level must therefore sit above the next one downstream:

    floc WL > filter inlet weir > filter max WL > outlet weir box > clear-well top WL

The clear-well needs 3 m of water, and its pumps need a flooded suction. So the treatment block stands on the
clear-well: the filters and the flocculator sit on its roof slab at +3.6 m. Filters built over the clear-well are a
common arrangement (Kawamura 2000, ch. 5) [Verify: chapter]. Datum: hall floor y = 0.

| Level | Elevation (m) |
|---|---|
| T-103 overflow (to drain) | +8.25 |
| Flocculator water level (T-103 outlet weir) | +8.1 |
| Filter inlet weirs (influent splitting box) | +7.7 |
| Filter overflow / maximum water level | +7.5 |
| Filter level high-high alarm (LT201 91 %) | +7.42 |
| Filter limiter band (LT201 88–92 %) | +7.30 … +7.46 |
| Filter level backup trigger (LT201 86 %) | +7.21 |
| Filter level at terminal head loss and 5 m/h | +7.14 |
| Filter clean-bed level at 4.8 m/h, 15 °C | about +5.8 |
| Washwater trough lip | +5.6 |
| Outlet weir box crest, and filter-to-waste weir crest (0.2 m above the sand) | +5.2 |
| Sand surface | +5.0 |
| Clear-well roof slab, top (filter floor) | +3.6 |
| Clear-well overflow weir | +3.0 |
| Clear-well normal level (75 %) | +2.25 |
| Clear-well floor | 0.0 |
| Pump sump floor | −1.0 |
| T-101 raw tank overflow | +3.0 |

**Structure (R13).** The roof carries about 48 kPa under the filters and 45 kPa under the flocculator. The four
baffle walls of the clear-well are structural reinforced-concrete walls that run up to the roof, and the roof slab
is at least 0.35 m thick (underside +3.25, top +3.6) [Assumed: structural layout; it is not modelled, only drawn].

### 3.2 Stage 1: intake (PLC-01)

- **Raw supply.**
  - 80 m³/h ± 5 % (a slow daily swing) flows through XV-101 into T-101 while XV-101 is open.
  - It exceeds the intake's full-speed flow at every T-101 level, so T-101 never limits the intake while XV-101 is
    open. This is v2's lesson (F: LT101 drained to 15 %).
- **T-101 raw-water tank.**
  - Vertical, Ø 3.0 m, overflow weir at 3.0 m: 21.2 m³ to overflow, about 21 min at 60 m³/h.
  - DN150 side outlet with a vortex breaker, centreline 0.25 m above the tank floor, reducing to DN100 at the pump.
    The pump eye is 0.3 m above the floor.
  - Minimum submergence (ANSI/HI 9.8, S = D(1 + 2.3 Fr)) at 66 m³/h: S = 0.45 m above the outlet centreline. Air is
    therefore drawn in below a 0.70 m water level (23 %). The intake's low-level stop sits above that, at 25 %
    (restart 30 %). A DN100 outlet would need 0.64 m (30 %), which is why the outlet is DN150.
  - LT-101 span 0–3.0 m (0–100 %). LSHH-101 at 95 %.
- **P-101A/B intake pumps.** Duty/standby.
  - End-suction, 4-pole, 1450 rpm at 50 Hz, each on its own VFD (VFD-101A/B). 4 kW 400 V motor, I_rated 8.2 A
    [Assumed: catalogue value for a 4 kW 4-pole IE3 motor].
  - Pump curve at speed fraction s: **H = 15.0 s² − 7.14·10⁻⁴ Q² (m, m³/h)**. Shut-off over duty head at full speed
    is 1.25 (typical 1.1–1.3, Karassik 2008 §2.1).
  - System curve: H_sys = (8.3 − z_T101) + 9.1·10⁻⁴ Q².
    - 8.3 m is the floc inlet.
    - z_T101 is the T-101 water level in metres above the floor.
    - The friction term includes the static mixer (0.45 m at 62 m³/h), the magmeter, the check valve and 25 m of
      DN100.
  - Results:

    | Case | Value |
    |---|---|
    | Full speed, T-101 at 1.5 m | 71.1 m³/h |
    | Full speed, T-101 at 0.5 m | 66.6 m³/h |
    | Speed at 60 m³/h, T-101 at 1.8 m (60 %) / 0.75 m (25 %) | 91 % / 95 % |
    | Speed at 32.2 m³/h (the t = 0 demand, §7.6), T-101 at 60 % | 74 % |
    | Speed at 30 m³/h | 73 % |
    | Discharge pressure PT-101 at 48 m³/h | about 1.0 bar g |
    | Shaft power at 60 m³/h | 2.4 kW |
    | NPSHa at 62 m³/h, 15 °C, 0.5 m of submergence | 10.4 m, against an NPSHr of about 2–3 m [Assumed: NPSHr of a 65-160 class pump at 1450 rpm] |

    Cavitation is therefore not reachable from the supply side in normal service (H5). It can come only from dry
    running when T-101 is drained, which is the submergence model (P5).
  - Headroom is lower than v2's 1.3×. That is deliberate: the gravity filters do not sit on this pump's system
    curve, so their clogging does not eat the pump's margin.
  - Minimum speed 70 %. At 70 % the shut-off head is 7.35 m, so the pump delivers nothing while T-101 is below about
    32 %. The no-flow check (C-01-3) accounts for that.
- **Instruments.**
  - FT-101: magmeter on the common discharge, 0–100 m³/h.
  - PT-101: discharge header pressure, 0–2.5 bar.
  - AIT-101: raw turbidity, 0–100 NTU.
  - TT-101: raw water temperature, 0–40 °C.

### 3.3 Stage 2: coagulation and flocculation (PLC-01)

- **Coagulant.**
  - Liquid aluminium sulphate, 48 % w/w as Al₂(SO₄)₃·14H₂O, density 1.33 kg/L, so 640 g of dry alum per litre.
    ANSI/AWWA B403-16 (Foreword I.A) gives liquid alum up to 48.5 % as dry product, at a specific gravity of typically
    1.335: 647 g/L, so 640 g/L is within 1 % (checked v2.2).
  - T-102 day tank: 1000 L IBC in a bund.
- **Dose model (P10).**
  - The jar-test optimum is **D_opt = 5 + 1.0 × NTU_raw mg/L**, clamped to 8–40 mg/L [Assumed: a linear jar-test
    fit. Direct-filtration alum doses are roughly 5–30 mg/L, MWH ch. 9]. The PLC's dose table uses the same line.
  - At 5 NTU and 48 m³/h that is 10 mg/L, or 0.75 L/h of product.
- **P-102 coagulant metering pump.**
  - Single, diaphragm, 5.0 L/h at 100 % stroke rate. The PLC sets the stroke rate (P102_SPEED_SP, %):
    stroke % = dose × flow / 32.
  - Normal: 15 % stroke at 5 NTU and 48 m³/h. At 20 NTU and 60 m³/h: 47 %.
  - FT-102: dosing-line flowmeter, 0–6 L/h (a small-flow meter of the kind used to verify metering pumps). It makes
    diaphragm wear observable: the stroke rate holds while FT-102 falls (§5).
- **MX-102 static mixer.**
  - DN100, six elements, 0.9 m long, on the rising main after FT-101. Loss coefficient K = 2.0 on the pipe velocity
    head.
  - At 62 m³/h: 2.1 m/s, t = 0.43 s, h_L = 0.45 m, **G = √(g·h_L / (ν·t)) ≈ 3000 s⁻¹** at 15 °C.
  - G is 2040 s⁻¹ at 48 m³/h and 1330 s⁻¹ at 36 m³/h (G ∝ Q^1.5; v2.1 said 2100 at 48 m³/h). That is within the in-line rapid-mix range of about
    1000–5000 s⁻¹ (MWH ch. 9).
- **T-103 flocculator** (R7, R18).
  - **Ø 3.0 m**, 4.5 m water depth: **31.8 m³**. Tank height 4.8 m. Overflow at +8.25 to the works drain.
  - Detention: **31.8 min at the rated 60 m³/h** and 40 min at 48 m³/h. Ten States §4.2.3 b asks for at least 30 min
    (v1's Ø 2.8 m tank gave 28 min). Ten States also recommends compartments in series. This is one compartment
    [Assumed: deviation from Ten States §4.2.3, a single compartment].
  - **Inlet at the base, outlet at the top.** The flocculated water leaves over a weir at +8.1 into the influent
    channel (R18). An inlet at the top beside a top outlet would short-circuit.
  - **M-103 paddle flocculator on a VFD.** Ten States §4.2.3 c asks for variable-speed drives with a paddle tip speed
    of 0.5–3.0 ft/s (**0.15–0.9 m/s**). v1's hydrofoil on a fixed-speed motor had a 2.0 m/s tip, so it is replaced:
    - A vertical-shaft paddle reel, Ø 2.2 m (tip radius 1.1 m), with two arms each carrying two blades 0.15 m wide
      over 3.6 m of height: paddle area A_p = 1.10 m², 8 % of the tank's vertical section (below the usual 15–20 %
      limit) (MWH ch. 9).
    - Power (Camp 1955): **P = ½ C_d ρ A_p (k·v_tip)³** with C_d = 1.8 and k = 0.75 (the water turns at about a
      quarter of the paddle speed).
    - **Design tip speed 0.6 m/s** (5.2 rpm): P = 90 W, **G = √(P/(μV)) = 50 s⁻¹** at 15 °C (43.5 at 5 °C, 56.5 at
      25 °C).
    - Gt = 1.2·10⁵ at 48 m³/h and 9.5·10⁴ at 60 m³/h. Both are within MWH's 20–80 s⁻¹ and Gt 2·10⁴–2·10⁵ (Camp and
      Stein 1943).
    - Drive: 0.37 kW 4-pole motor on VFD-103, I_rated 1.0 A [Assumed: catalogue], through a three-stage
      helical-bevel gearbox of ratio **186:1**. At 50 Hz that gives the 0.9 m/s maximum tip speed (7.8 rpm). The
      0.6 m/s design point is 67 % speed (33 Hz, motor 967 rpm). The 0.15 m/s minimum is 17 % (8 Hz).
    - The first stage has a 15-tooth pinion on the motor shaft. Its mesh frequency is 15 × 16.1 Hz = **242 Hz** at
      the design speed (R9).
    - **The PLC holds a fixed speed setpoint** (`FLOC_SPEED_SP`, default 67 %). It does not compensate for
      temperature, so G falls in cold water, as it really does at fixed speed. P9 models that.
- **Chemistry.**
  - Alum consumes about 0.5 mg/L of alkalinity as CaCO₃ per mg/L of alum, and adds the equivalent CO₂ (MWH ch. 9).
  - With the carbonate model (v2 P14): pH 7.20 raw → 6.92 after 10 mg/L alum → 6.98 after 1.6 mg/L of NaOCl.
  - At 35 mg/L alum: 6.47.

### 3.4 Stage 3: filtration (PLC-02)

- **F-201A/B rapid gravity sand filters.** Twin units, each a 2.5 × 2.0 m steel box: **5.0 m²**, 4.2 m tall.
  - Bed: 0.4 m underdrain plenum with nozzle floor, 0.3 m support gravel, **0.7 m of 0.55 mm sand** (ε 0.42,
    ψ 0.8, ρ_s 2650). The media is WTP-B's, so its head-loss constants carry over.
  - Washwater troughs along x, lip at +5.6 (0.6 m over the sand), **at most 0.35 m deep**, so their bottoms clear the
    expanded bed (Ten States §4.3.1.5.a; R16).
- **Filtration rates.**

  | Condition | Rate |
  |---|---|
  | Average production (48 m³/h, both filters in service) | 4.8 m/h |
  | Rated (60 m³/h) | 6.0 m/h |
  | One filter out, intake limited to 36 m³/h | 7.2 m/h |

  - Ten States §4.3.1.3 says: "Where only two units are provided, each shall be capable of meeting the plant design
    capacity." These filters are not. PLC-02 instead asks PLC-01 to limit the intake to 36 m³/h while a filter is
    out (§7.3), and the clear-well covers the shortfall (§3.6) [Assumed: deviation from Ten States §4.3.1.3]. v1
    cited "≤ 3 gpm/ft² with one filter out", which Ten States does not say (R7). Ten States §4.3.1.2 gives typical
    rates of 2–4 gpm/ft² (4.9–9.8 m/h); every rate in the table is inside that.
- **Flow control: influent flow splitting, variable level** (MWH ch. 11).
  - Each filter's inlet weir takes an equal share of the flow. The filtered water leaves through the filter's outlet
    valve into a common full-bore header and over the outlet weir box crest at +5.2, 0.2 m above the sand, so no
    filter runs under negative head (§9.2).
  - **Filter-to-waste** leaves through XV-215x over its own weir at +5.2 into the drain (R11). It therefore has the
    same control elevation as service, and its rate is set by the bed like the service rate.
  - Each filter's water level rises as its bed clogs. Level and head loss are both measured:
    - LT-201A/B: 0–4.2 m above the filter floor (+3.6), so 0–100 % is +3.6 … +7.8.
    - DPT-202A/B: water above the bed to the underdrain plenum, 0–0.4 bar.
  - With one inlet shut, the other filter takes the whole flow.
  - **The level above the outlet weir equals the total head loss.** The DPT trigger is therefore in effect a level
    trigger: 0.19 bar means a level of +7.14 at any rate (R2).
- **Head loss** (P11):
  - The Carman–Kozeny clean media term is 0.42 m at 5 m/h and 20 °C (0.475 m at 15 °C, 0.63 m at 5 °C).
  - Underdrain and nozzles: 0.10 m at 5 m/h, in Q².
  - The deposit term multiplies the media term by (1 + β σ), with WTP-B's β = 2.2·10⁻³ m²/g.
  - The captured solids are raw TSS (1.5 mg/L per NTU) **plus the alum floc, 0.44 mg/L per mg/L of alum** (Cornwell
    sludge formula, AWWA 1987; MWH ch. 21). The 0.44 counts the hydroxide as Al(OH)₃·3H₂O (checked v2.2 through a
    paper citing Cornwell et al. 1987; the AWWARF handbook itself was not reachable).
  - Terminal head loss: **0.19 bar (1.94 m)** across the bed and underdrain at 5 m/h and 15 °C. That is a deposit of
    **σ_T = 1306 g/m²** (β σ_T = 2.87). The space from the outlet weir (+5.2) to the overflow (+7.5) is 2.3 m.
- **Level of a filter at deposit fraction f = σ/σ_T** (15 °C): z = 5.2 + 0.475 (1 + 2.87 f)(v/5) + 0.10 (v/5)².

  | f | 5 m/h | 6 m/h | 7.2 m/h |
  |---|---|---|---|
  | 0.40 | +6.32 | +6.57 | +6.88 |
  | 0.60 | +6.59 | +6.90 | +7.27 |
  | 0.80 | +6.87 | +7.22 | +7.66 (overflows) |
  | 1.00 | +7.14 | +7.55 (overflows) | +8.06 (overflows) |

  A filter carrying the whole N-1 flow overflows when f > 0.72 (C6, R2). At 6 m/h it reaches the DPT trigger at
  f = 0.75. A held request therefore needs protection. The protection is the level limiter of §7.3: while any filter
  in service stands above 88 % (+7.30), the intake limit falls in proportion, reaching 0 at 92 % (+7.46). In the
  3-day balance (§3.6) no filter rose above 90 % (+7.38) in any case, and none overflowed. A companion at f = 0.95,
  carrying the N-1 flow at 1.6 × demand, peaked at +7.33 with the limiter, and overflowed without it.
- **Run lengths** to terminal head loss at 5 m/h and 15 °C (σ_T over the solids load):

  | Raw NTU | Alum mg/L | Solids g/m³ | Run (h) |
  |---|---|---|---|
  | 2 | 7 | 6.1 | 43 |
  | 5 | 10 | 11.9 | 22 |
  | 10 | 15 | 21.6 | 12 |
  | 15 | 20 | 31.3 | 8.3 |
  | 20 | 25 | 41.0 | 6.4 |
  | 30 | 35 | 60.4 | 4.3 |

  At 5 °C and 5 NTU the run is 14.6 h. Practice is 24–72 h at low turbidity (MWH ch. 11). Short runs at 15–30 NTU are
  the high-turbidity event scenario, not a normal day.
- **Backwash** (P13): drain-down, air scour, then a water wash at a sub-fluidising-to-low-expansion rate.
  - **Drain-down** (R4): with the influent and outlet shut, the washwater drain XV-214 (DN250) is opened. The water
    above the trough lip (about 7.8 m³) runs to drain through the drain line. The flow is the smaller of the weir
    over the trough lips and the orifice flow through the drain line: **Q = min(C_w L h^1.5, C_d A √(2 g h))** with
    C_d A = 0.0119 m². That is 240 m³/h at h = 1.6 m over the lip, and the drain-down to 5 cm over the lip takes
    **about 200 s**. v1's weir equation alone emptied the filter in 4 s at a peak of 65,600 m³/h.
  - Filtering down to the outlet weir instead would take over an hour, since the bed is at terminal head loss.
  - **Air scour:** 55 m/h (275 m³/h, 3.0 scfm/ft², inside Ten States §4.3.1.9.a's 3–5) for 3 min. The water stands
    5 cm over the trough lip, and **the drain XV-214 is shut during the air scour**, so the scour does not carry media
    over the troughs (Ten States §4.3.1.9.b; R16) [Assumed: media loss not modelled].
  - **Water wash** (R7): **20 m/h (100 m³/h) for 10 min**, so **16.7 m³ per wash** at the 75 % clear-well level.
    - Ten States §4.3.1.9.i: after air scour the water rate "should not exceed 8 gpm/ft² (20 m/hr) unless operating
      experience shows that a higher rate is necessary". v1's 36 m/h is not kept.
    - 20 m/h is 1.7–2.9 × the minimum fluidisation velocity of the 0.55 mm sand (Wen–Yu: 7.0 m/h at 5 °C,
      9.2 m/h at 15 °C, 11.6 m/h at 25 °C), so the bed expands by roughly 8–12 % [Assumed: Richardson–Zaki estimate].
    - The air scour has already broken the deposit. The water carries it up to the troughs: the water above the bed
      is displaced about every 1.8 min, five to six times per wash.
  - Fluidised-bed loss: (ρ_s − ρ)(1 − ε)L = 0.67 m (0.066 bar).
  - **Filter-to-waste** follows: at least 10 min, at most 30 min. It ends when AIT-203x has been for 120 s **either
    below 0.30 NTU or no more than 0.10 NTU above the other filter's AIT-203** (US EPA IESWTR; Ten States). The
    second, relative test lets it end during a turbidity event, when even a ripe filter delivers 0.30 NTU (R14, C15).
    With the P12 ripening spike (+0.6 NTU, τ 900 s) it ends after about 17 min at 5 NTU, 23 min at 10 NTU and
    29 min at 20 NTU.
- **P-203 backwash pump** (re-selected for 100 m³/h; R5).
  - End-suction, 1450 rpm, **4 kW** 400 V, DOL; I_rated 8.2 A [Assumed: catalogue].
  - Curve: **H = 10.0 − 3.0·10⁻⁴ Q² (m, m³/h)**. Shaft power at 100 m³/h and 7.0 m at η 0.70 is 2.7 kW.
  - Static lift from the clear-well level to the trough lip (+5.6 m), plus 0.67 m of fluidised bed, plus the
    underdrain, gravel and pipework.
  - HV-203, a balancing valve set at commissioning, sets 100 m³/h at the 75 % clear-well level. The rate then
    follows the clear-well level:

    | Clear-well level | 100 % | 75 % | 50 % | 35 % | 28 % | 10 % |
    |---|---|---|---|---|---|---|
    | Wash rate (m³/h) | 106 | 100 | 94 | 89 | 87 | 82 |

    That is **+6 / −13 %** over 28–100 %. v1 stated ±6 % for a curve that really gave +7/−15 % (R5). The wash volume
    is 14.5–17.7 m³. The physics agent derives the valve K.
  - **Start** (R19): P-203 starts against the shut XV-212. XV-212 has a slow-opening actuator with a **30 s stroke**,
    so the flow into the underdrain ramps up without a surge.
  - FT-204: backwash water flow, 0–150 m³/h.
- **B-204 air-scour blower.**
  - Rotary-lobe (Roots) positive-displacement blower, 275 m³/h free air at about **0.31 bar g**: 1.6 m of water
    over the nozzle plate at the trough lip (0.157 bar), plus about 0.15 bar of nozzle and pipe loss.
  - Shaft power ≈ Q·Δp/η = 4.5 kW, so a 7.5 kW motor, DOL, I_rated 14.7 A [Assumed].
  - It has an inlet filter-silencer. PT-206 measures the inlet pressure after the filter (−100 to +20 mbar g).
    PT-205 measures the discharge pressure (0–1 bar g).
  - Because it is a positive-displacement machine, a clogged inlet filter **lowers the inlet pressure, so the
    pressure ratio rises. The shaft power and current rise, the delivered mass flow falls with the inlet density,
    and the discharge pressure is unchanged** (set by the water depth). At −50 mbar inlet the sizing gives mass flow
    × 0.95 and power × 1.14. This is the opposite of a centrifugal blower, where a clog lowers the current.
  - It must never run against a shut XV-213 (§7.3 step 4).

### 3.5 Raw-turbidity design envelope

| Raw NTU | Status | What the plant does |
|---|---|---|
| ≤ 10 (at ≥ 10 °C); ≤ 5 (below 10 °C) | Normal | Runs ≥ 12 h, ≤ 4 washes a day, clear-well within 37–82 % (§3.6). No alarm. |
| 10–30, or 10 NTU below 10 °C | Event | Runs 4–12 h, up to 7 washes a day. Waste rises to about 20 % of demand, and the clear-well falls to about 28 %, which raises ALM_LT301_LO. Allowed for hours, not days. |
| > 30 for 10 min | Stop | PLC-01 stops the intake (ALM_AIT101_HH). Direct filtration cannot treat it [Assumed: 30 NTU stop limit]. Restart when below 25 NTU for 10 min. |

Demand above about 1.2 × the pattern while turbidity is at 10 NTU or more exceeds the net capacity. The clear-well
then falls without limit: a real shortage. The plant signals it (ALM_LT301_LO, ALM_CT_LOW, finally LSLL301) and
protects its machines. It does not hide it (§3.6, scenario `shortage-dirty-filter`).

### 3.6 Stage 4: clear-well and disinfection (PLC-03)

- **T-301 clear-well.**
  - Reinforced concrete, **12.0 × 8.0 m** inside, overflow weir at 3.0 m: **288 m³**. The roof slab carries the
    filters and the flocculator (§3.1).
  - **Five compartments in series** (R12). Four baffle walls run along x, so each compartment is a 12.0 × 1.6 m pass,
    with the openings at alternate ends (a serpentine).
    - Compartment 1 is at the back (inside z −8.0 … −6.4) and receives the filtered water.
    - Compartment 5 is at the front (z −1.6 … 0.0) and holds the pump sump.
  - The five-tanks-in-series model gives T10/T = 0.487, a baffling factor of about 0.5. That is more conservative
    than the US EPA's "superior" (0.7) for serpentine baffling (EPA 815-R-99-013 §3.2.4.1, Table 3-2; Table 4-2 in the
    2020 edition, EPA 815-R-20-003, with the same values).
  - LT-301 span 0–3.0 m above the clear-well floor (0–100 %).
- **Pump suction sump.** A 1.5 × 1.5 m sump, 1.0 m deep below the clear-well floor, in the front-east corner of
  compartment 5 (inside x 4.5 … 6.0, z −1.5 … 0.0).
  - P-501A/B draw through downturned DN250 bellmouths and P-203 through a DN300 bellmouth. Each bellmouth face is
    0.2 m off the sump floor (−0.8 m).
  - Minimum submergence above the bellmouth face (ANSI/HI 9.8):
    - 0.40 m for P-501 at 70 m³/h, so air is drawn in below **−0.40 m**
    - 0.46 m for P-203 at 106 m³/h, so air is drawn in below **−0.34 m**

    Both lie below the clear-well floor. LSLL-301 at 0.3 m keeps a margin of 0.64 m.
  - The suction pipes leave through the walls at y = 0.15 m: P-501's through the east wall (at z −1.1 for
    P-501A and −0.4 for P-501B, the sump's quarter points), P-203's through the front wall (at x 5.2).
  - **Volume accounting.** The physics follows the level down to −1.0 m through the 2.25 m² sump.
    - LT-301 reads 0 % at and below the floor.
    - TRUTH_T301_VOLUME is the total stored water, the sump included: 2.25 (h + 1.0) m³ below the floor, and
      2.25 + 96 h m³ above it.
    - The CT volume counts only the water above the floor (96 h m³) (R10).
  - Compartment 5's outflow is the high-lift draw plus the backwash draw.
- **Levels.**

  | Level | % (m) | Meaning |
  |---|---|---|
  | LSHH-301 | 97 % (2.91 m) | Independent switch, hardwired to PLC-01 (stops the intake) as well as wired to PLC-03 |
  | High alarm | 90 % | |
  | Level setpoint | **75 %** (216 m³) | |
  | **Backwash permit** | **≥ 47 %** (off below 45 %) | The worst case starts a wash at the permit at peak demand: 58.5 m³/h with a 10 % margin, so 64.4 m³/h. It loses up to 17.7 m³ of wash water. It also loses 21.6 min of production at the 36 m³/h limit (steps 2–7: 3 + 3.3 + 3 + 0.3 + 10 + 2 min), which is 10.2 m³. Finally it loses up to 30 min of filter-to-waste with half the 60 m³/h inflow going to drain, which is 17.2 m³. In all that is **45.1 m³ (15.7 %)**, so the level ends at ≥ 31.3 %, above the 30 % low alarm. A normal wash therefore never raises an alarm. |
  | **Urgent backwash permit** | **≥ 37 %** (off below 35 %) | Used only for a filter at or above 88 % (+7.30), which the limiter is already throttling (§7.3). The same worst case ends at ≥ 21.3 %. The CT on the §3.6 basis is then still ≥ 19.6 mg·min/L. It breaks the deadlock in which a held filter throttles production, so the clear-well never refills to the normal permit. That deadlock was found in the v2 balance. |
  | Low alarm | 30 % | |
  | **CT low-low** | **25 %** (72 m³) | T10 = 30 min at the 70 m³/h design flow |
  | LSLL-301 | 10 % (0.3 m) | Independent switch protecting the pumps, hardwired to PLC-02 (P-203) and wired to PLC-03 (P-501) |

- **CT basis** (R1, C3). The coordinator chose the **US EPA peak-hourly-flow basis** (EPA 815-R-99-013): T10 is taken
  at the peak hourly flow through the contact tank and at its minimum volume over that hour. Exactly:

  **TRUTH_CT = C₅ × T10, with T10 = 0.487 × V_min,60 / Q̄₆₀ (min)**, where:

  - C₅ is the free chlorine in compartment 5 (mg/L).
  - Q̄₆₀ is the running mean over the last 60 min of compartment 5's total outflow: the high-lift flow plus the
    backwash draw (m³/h).
  - V_min,60 is the minimum, over the same 60 min, of the volume above the clear-well floor (m³).
  - Both windows are pre-filled with the start state at t = 0, so the value is defined from step 0.
  - The physics also publishes **TRUTH_CT_INST** = C₅ × 0.487 × V/Q_out, on the instantaneous outflow. It is for
    information only, and no pass criterion uses it.
- **CT criterion.** Free chlorine ≥ 0.5 mg/L after ≥ 30 min of contact at pH < 8, which is **CT ≥ 15 mg·min/L** (WHO
  GDWQ 4th ed. with the 1st addendum, 2017, Table 8.16: "a residual concentration of free chlorine of ≥ 0.5 mg/l after
  at least 30 min contact time at pH < 8.0"). Every "TRUTH_CT ≥ 15" in this contract uses the basis above.
  - At the 25 % CT low-low level and the 70 m³/h design flow: T10 = 30 min, so CT = 30 at the 1.0 mg/L target.
  - **Worst-case wash at the normal permit:** the level ends at 31.3 % (90 m³). Q̄₆₀ = 64.4 + 17.7 = 82 m³/h, so
    T10 = 32 min and CT ≥ 29 at C₅ ≥ 0.9.
  - **The same wash on the instantaneous basis:** at the end of the water wash V = 108 m³ and Q = 156 m³/h, so
    T10 = 20 min and CT_INST ≥ 18. Even the instantaneous value passes now that the wash rate is 100 m³/h. At v1's
    180 m³/h it was 12–15 (R1).
- **The 3-day balance** (throwaway script). Its inputs:
  - demand from §3.8
  - the level PI with Kp 3 m³/h per % and Ti 3600 s
  - production 30–60 m³/h
  - the §7.3 sequence with its real durations, including the 200 s drain-down
  - the wash rate from the HV-203 table
  - filter-to-waste ending by the §3.4 rule, with half the inflow to drain
  - both permits
  - the filter level limiter
  - dynamic filter levels from P11
  - C₅ held at 0.9 mg/L for the CT figures

  | Case | Washes a day | Waste, % of demand | Clear-well range (after 1 h) | Min TRUTH_CT (EPA basis) | Min CT_INST | Longest wait for a wash | Highest filter level |
  |---|---|---|---|---|---|---|---|
  | 5 NTU, 15 °C | 2.0 | 5.7 | 54–80 % | 49 | 29 | 42 min | 89 % |
  | 10 NTU, 15 °C | 4.0 | 13.0 | 37–82 % | 42 | 21 | 94 min | 89 % |
  | 5 NTU, 5 °C | 4.0 | 11.1 | 53–81 % | 58 | 29 | 146 min | 88 % |
  | 5 NTU, 25 °C | 1.7 | 4.8 | 63–80 % | 64 | 32 | 0 | 84 % |
  | 5 NTU, a wash forced at the daily peak | 2.3 | 6.5 | 47–81 % | 48 | 25 | 140 min | 89 % |
  | 5 NTU, demand × 1.15 | 3.0 | 7.3 | 37–80 % | 40 | 21 | 48 min | 86 % |
  | 5 NTU, demand × 0.8 | 1.3 | 4.7 | 53–86 % | 53 | 29 | 122 min | 89 % |
  | 5 NTU, demand × 1.2 (event) | 3.0 | 7.0 | 27–79 % | 29 | 16 | 248 min | 88 % |
  | 10 NTU, 5 °C (event) | 7.0 | 21.2 | 29–80 % | 32 | 17 | 90 min | 88 % |
  | 15 NTU, 15 °C (event) | 6.7 | 22.2 | 28–79 % | 33 | 17 | 97 min | 88 % |
  | 10 NTU, 5 °C, demand × 1.2 (beyond capacity) | — | — | falls without limit | — | — | — | 91 % |

  - No case overflowed a filter or the clear-well.
  - The normal days stay ≥ 37 %, seven points or more above the low alarm.
  - The waits are held by the 2 h gap and 4 h own-filter rules and by the permit. They stay under the 4 h
    `ALM_BW_HELD` limit.
  - The physics and control agents confirm these figures on the real plant (P1). Any normal day that cannot stay
    alarm-free is reported to the coordinator, not loosened.
- **Hypochlorite.**
  - NaOCl 10 % as available chlorine (100 g/L) [Assumed: delivered at 12–14 % and decayed in store].
  - T-401: 300 L, about 16 days at 0.8 L/h. LT-401.
  - **P-401A/B metering pumps:** duty/standby, diaphragm, 3.0 L/h at 100 %. Stroke % = (C_inlet + 0.12) × FT301 / 3.
  - The dose point is the outlet weir box's drop into compartment 1 (the turbulent drop is the mixer), after FT-301
    (filtered water into the clear-well, 0–100 m³/h).
- **Chlorine model** (P15, P16).
  - Each compartment is a CSTR. Arrhenius bulk decay with k₂₀ 0.15/h and θ 1.08 (v2), so k = 0.10/h at 15 °C and
    0.22/h at 25 °C. Source for k₂₀: García-Ávila et al., MethodsX 7 (2020) 101002, a measured mean of 0.154 h⁻¹ at
    16–19 °C (WTP-B's "Rossman 1994" attribution does not hold: Rossman's quoted bulk value is 0.023 h⁻¹). The filtered turbidity adds an instant demand of 0.1 + 0.3 × NTU mg/L (v2), about 0.12 mg/L.
  - Outlet over inlet residual at 75 %:

    | Flow | 5 °C | 15 °C | 25 °C |
    |---|---|---|---|
    | 32.2 m³/h (night) | 0.73 | 0.53 | 0.27 |
    | 48 m³/h | 0.81 | 0.64 | 0.40 |
    | 58.5 m³/h (peak) | 0.84 | 0.70 | 0.47 |

  - The outer loop's inlet setpoint `CL_IN_SP` is clamped to **1.0–4.0 mg/L** (R17). A warm night needs 3.7 mg/L at
    the inlet for 1.0 mg/L out. v1's 2.5 mg/L clamp would have left 0.68 mg/L. At 4.0 mg/L the stroke is 44 % at
    32 m³/h.
- **Analysers.**
  - AIT-401: free chlorine in compartment 1 after the drop, 0–5 mg/L. 60 s sample line plus a 30 s amperometric
    cell lag.
  - AIT-402: free chlorine in the final water (the high-lift discharge), 0–5 mg/L, with the same dead times.
  - AIT-403: pH of the final water, 0–14.

### 3.7 Stage 5: distribution (PLC-03)

- **P-501A/B high-lift pumps.** Duty/standby.
  - End-suction, 2-pole, 2900 rpm, each on its own VFD (VFD-501A/B). 15 kW 400 V motor, I_rated 27.5 A [Assumed:
    catalogue].
  - Curve: **H = 60 s² − 1.6·10⁻³ Q² (m, m³/h)**.
  - Flooded suction from the clear-well's last compartment.
- **Works outlet.** PT-501 (0–10 bar) and FT-502 (0–120 m³/h), on the outgoing DN150 main, 1.0 m above the floor.
  The pressure setpoint is **4.0 bar g** [Assumed: a small network with no service reservoir, direct pumping].
- **System curve seen by the pumps:** H = p_set/ρg + 1.0 − z_CW + 3.0·(Q/70)² m. The last term is the works pipework.
- **Network model** (P17): **Q = D(t) · (p_out/4.0 bar)^0.5**. Demand is pressure-dependent with the orifice
  exponent 0.5 (leakage and open taps): Wagner, Shamir and Marks 1988, q/q_req = ((H − H_min)/(H_des − H_min))^(1/n)
  with n = 2 and H_min = 0 (Tanyimboh et al. 2003). Germanopoulos's demand term is exponential, not a 0.5 power, so
  he is no longer cited for it.
- **Results.**

  | Case | Value |
  |---|---|
  | Speed at 70 m³/h, clear-well 0.8 m | 93 % |
  | Speed at 58.5 m³/h, 2.25 m | 89 % |
  | Speed at 32.2 m³/h, 2.25 m (t = 0, §7.6) | 83.5 % |
  | Full-speed flow at 4.0 bar | 92.6 m³/h (1.58 × the peak hour) |
  | Shaft power at 70 m³/h | 11.7 kW |

  The speed range is narrow because the static head dominates, which is normal for constant-pressure pumping. The
  minimum flow is about 31 m³/h at night, above about 30 % of the BEP flow (HI 9.6.3).

### 3.8 Demand

- **D(t) = 45 × (1 + 0.30 × sin(2π(t/86400 − 0.30))) × SIM_DEMAND_SCALE m³/h.** That is 31.5–58.5 m³/h, with the
  peak near 13:00 sim time.
- **D(0) = 45 × (1 + 0.30 sin(−0.6π)) = 32.16 m³/h** per unit of SIM_DEMAND_SCALE. Every start state uses this value
  (§7.6, C1).
- A slow random wander of ±2 % (τ 15 min) is added. It starts at 0 at t = 0 [Assumed: one sinusoid stands in for the
  usual morning and evening peaks; WTP-B's daily-factor form].

### 3.9 Equipment list

| Tag | Equipment | Stage | PLC | Rating |
|---|---|---|---|---|
| T-101 | Raw-water tank | 1 | 01 | Ø 3.0 × 3.2 m, 21 m³ |
| XV-101 | Raw supply inlet valve (on/off) | 1 | 01 | DN100 butterfly |
| P-101A/B | Intake pumps, duty/standby | 1 | 01 | 4 kW, VFD-101A/B |
| T-102 | Coagulant day tank | 2 | 01 | 1000 L IBC, bunded |
| P-102 | Coagulant metering pump | 2 | 01 | 5 L/h diaphragm |
| MX-102 | Static mixer | 2 | — | DN100, 6 elements |
| T-103 | Flocculation tank | 2 | 01 | Ø 3.0 × 4.8 m, 31.8 m³ working |
| M-103 | Flocculator paddle reel, gearbox and motor | 2 | 01 | Reel Ø 2.2 m, 186:1, 0.37 kW, VFD-103 |
| F-201A/B | Rapid gravity sand filters | 3 | 02 | 2.5 × 2.0 m each |
| XV-210..215A/B | Filter valves: influent, outlet, backwash water, air, washwater drain, filter-to-waste | 3 | 02 | pneumatic, on/off; XV-212 with a 30 s stroke, the others 5 s |
| P-203 | Backwash pump | 3 | 02 | 4 kW, DOL |
| HV-203 | Backwash balancing valve | 3 | — | manual, set at commissioning |
| B-204 | Air-scour blower | 3 | 02 | 7.5 kW Roots, DOL |
| T-301 | Clear-well, 5 compartments | 4 | 03 | 12 × 8 × 3.6 m |
| T-401 | Hypochlorite tank | 4 | 03 | 300 L, bunded |
| P-401A/B | Hypochlorite metering pumps, duty/standby | 4 | 03 | 3 L/h diaphragm |
| P-501A/B | High-lift pumps, duty/standby | 5 | 03 | 15 kW, VFD-501A/B |

---

## 4. Physics requirements

Each requirement needs a cited source in a code comment and an invariant test in `src/core/wwPhysics.test.ts`. The
tests are named `P<n> › <what>`. The module is `parts/_shared/wwPhysics.js` (§11.3).

| # | Requirement | Invariant test (at least) | From |
|---|---|---|---|
| P1 | **Sizing.** The plant meets the numbers in §3. The three normal days (5 NTU at 15 °C, 10 NTU at 15 °C, 5 NTU at 5 °C) keep: LT-301 within 30–85 % after the first hour; TRUTH_CT ≥ 15 mg·min/L always (§3.6 basis); LT-101 within 35–90 %; the duty P-101 speed below 95 % for ≥ 95 % of the time; production ≤ 60 m³/h; no overflow on any tank. | Closed-loop specs `normal-24h-5ntu`, `normal-24h-10ntu`, `normal-24h-cold` and their rules (§10). Unit: the full-speed intake flow at z_T101 = 0.5 m is ≥ 63 m³/h; the P-501 full-speed flow at 4.0 bar is ≥ 1.3 × 58.5 m³/h. | Q1, F, R6 |
| P2 | **Mass balance** for every vessel: T-101, T-102, T-103, F-201A/B (water above the bed), the five clear-well compartments with the sump, T-401. ΔV = ∫(Q_in − Q_out − Q_overflow)dt within 0.1 %. **Works balance:** raw in = demand + overflows + washwater (drain-down and wash) + filter-to-waste + ΔΣV, within 0.1 % over 24 h. Every overflow is reported as TRUTH_<TANK>_OVERFLOW (m³/h). | A unit test per vessel, plus `massBalance` rules on the TRUTH_ volumes and flows, with `flowUnit: "m3/h"` and volume `unit: "m3"` (§10.5). | H6, Q2, Q3, C10 |
| P3 | **Gravity cascade.** Floc to filters: free fall over the inlet weirs. Influent splitting: equal shares to the open inlets, all of it to one when the other is shut, none when both are shut (the floc tank then rises to its +8.25 overflow). Filter outflow follows its level above the +5.2 weir crest through the bed's resistance (P11), with filter storage (A dh/dt). The service outflow passes the outlet valve to the common header and outlet weir box; the filter-to-waste outflow passes XV-215x over its own +5.2 weir to drain (R11). A filter with its outlet and filter-to-waste valves shut passes nothing. | Unit: two filters at equal deposit split 50/50; a shut inlet sends 100 % to the other; the level rises with deposit at constant flow; zero flow with both outlets shut; the filter-to-waste rate at a given level equals the service rate. | H6, R11 |
| P4 | **One consistent operating point** for every centrifugal pump: flow, head, discharge pressure, shaft power and current come from one solved point on H = H0 s² − K Q² against its system curve. Two pumps in parallel during a changeover share one header, each at its own speed; a pump whose shut-off head is below the header head delivers nothing (its non-return valve shuts). Cavitation and air act by cutting the head and re-solving. | Unit, per pump: the discharge is on the system curve within 0.01 bar. In parallel at equal speed, the combined Q is greater than one pump's and less than twice it; at 70 % and 85 % on P-101 the slower pump delivers 0. | H2, C2 |
| P5 | **NPSH and submergence.** NPSHa comes from the tank level, p_v(T) (Antoine) and the suction loss; each pump has its own NPSHr. Minimum submergence is S = D(1 + 2.3 Fr) (ANSI/HI 9.8). A pump drawing T-101 or the clear-well below S entrains air: the air share rises from 0 at S to 1 at half a submergence below S (v2.2 [Assumed: an air-core vortex draws air hard once formed]; WTP-B's share, linear to 1 at the suction, gives only 0.25 at the test point below). It then loses prime: its current falls to no-load, and its vibration and temperature rise. The clear-well level is followed down to the sump floor (−1.0 m) through the 2.25 m² sump. | Unit: NPSHa of P-101 at 0.5 m and 62 m³/h is 10.4 ± 0.5 m. P-501 drawing at −0.5 m (bellmouth face −0.8 m, S 0.40 m at 70 m³/h, the flow S is stated at) shows air > 0.3 and current ≤ 1.1 × no-load; at +0.3 m (LSLL) it shows air = 0. | H1, H5, R10 |
| P6 | **Shaft power rises with flow** for radial pumps: P = s³ P₀ + s² c Q, with a shut-off power about 35–45 % of duty (Karassik §2.1). | Unit: dI/dQ > 0 at fixed speed for P-101, P-203 and P-501. | H3 |
| P7 | **Motors.** VFD motors (P-101A/B, P-501A/B, M-103): V = V_n s (V/f); I = √(I_mag² + I_torque²) with I_mag 30–40 % of rated; √3 V I PF = P_el within 1 %; a VFD ramps 0 → 100 % in 10 s. DOL motors (P-203, B-204, and the dosing pumps, whose current is not published): s = 1 when running, the same current model at V_n, plus a starting transient of 6 × I_rated decaying with τ 0.3 s, so it has gone within 2 s [Assumed]. Motor data are per-machine spec objects (IEC 60034-1). | Unit: the power identity; the VFD ramp time; the DOL current within 2 % of its running value 2 s after the start. | H7, R3 |
| P8 | **Static mixer.** h_L = K v²/2g with K = 2.0; G = √(g h_L/(ν t)) (MWH ch. 9). The loss is in the intake system curve. | Unit: G at 62 m³/h and 15 °C is 3000 ± 150 s⁻¹. | new |
| P9 | **Flocculator.** Paddle drag: P = ½ C_d ρ A_p (k π D N)³ with C_d 1.8, A_p 1.10 m², k 0.75, D 2.2 m; G = √(P/(μ(T)V)); Gt = G·V/Q. The floc factor is **f_floc = max(0.3, min(1, Gt/6·10⁴))**. A stopped mixer gives the floor 0.3: in-line coagulation still forms some floc, so the coagulated pass rises by m_floc = 1 + (1 − f_floc) = 1.7 (P10), and the works keeps running (C-01-6). The gearbox efficiency η_g (P20 wear) sets the motor's shaft load P/η_g. | Unit: at 67 % speed (tip 0.6 m/s), P is 90 ± 5 W, and G is 50 ± 2 s⁻¹ at 15 °C and 43.5 ± 2 at 5 °C; f_floc with the mixer stopped is 0.30, and the filtered turbidity rises by 0.0255/0.015 = 1.7. | new, R8 |
| P10 | **Coagulation (jar-test relation).** The delivered dose is D (mg/L) = 640 g/L × Q_P102 (L/h) / Q_FT101 (m³/h). Coagulation efficiency: e(D) = (1 − exp(−3 D/D_opt))/(1 − exp(−3)), clamped 0–1, with D_opt = 5 + 1.0 × NTU_raw. The ripe-bed pass fraction is **pass = 0.50 − (0.50 − 0.015 × m_floc) × e(D)**, with m_floc from P9. That gives 1.5 % at the optimum with good flocculation, 2.55 % with the mixer stopped (v2 P12, direct filtration 0.1–0.25 NTU), and 50 % with no coagulant (plain sand removes 20–60 % of uncoagulated turbidity: Q6, MWH ch. 11). Over-dosing is not modelled (accepted simplification; restabilisation is a charge-neutralisation effect, Amirtharajah and Mills 1982). Alum consumes 0.5 mg/L of alkalinity as CaCO₃ per mg/L. | Unit: at D_opt the pass is 0.015 ± 0.001 (0.0255 ± 0.001 with the mixer stopped); at D = 0 it is 0.50; it is monotonic in D; pH falls 0.25–0.35 for 10 mg/L at an alkalinity of 50. | Q6, new |
| P11 | **Filter head loss** per filter: a Carman–Kozeny laminar media term ∝ μ(T)·v, plus a nozzle term ∝ Q², with (1 + β σ_eff) on the media term. The deposit is the captured raw TSS plus the alum floc (0.44 g per g of alum). σ is in g/m². | Unit: ΔP(Q/2)/ΔP(Q) in 0.40–0.50 at a fixed deposit; the run length at 5 NTU, 5 m/h, 15 °C is 22 ± 2 h; ΔP(5 °C)/ΔP(25 °C) on the media term is 1.6 ± 0.1; the level at f = 0.97 and 7.2 m/h matches §3.4 (+8.00 ± 0.05) when nothing limits it. | Q5, Q8, R2 |
| P12 | **Turbidity removal and ripening** per filter: filtered NTU = raw × pass(D, f_floc, σ) + ripening. The ripening spike is +0.6 NTU with τ 900 s after each wash (v2), with breakthrough past σ_break = 1.3 σ_T [Assumed], so breakthrough comes only to a filter held well beyond terminal. AIT-203A/B read each filter's effluent before the outlet / filter-to-waste split, with a 30 s cell lag. | Unit: a 5 → 15 NTU raw step moves the filtered value in proportion; ripening τ 900 ± 50 s. | Q6, Q7 |
| P13 | **Backwash with air scour.** *Drain-down*: influent and outlet shut, XV-214 open. Q = min(C_w L h^1.5, C_d A √(2 g h)) with C_w 1.8, L 5 m, C_d A 0.0119 m², and h over the +5.6 lip; the drained water is TRUTH_F201x_WASHWATER. *Air scour*: 55 m/h for 3 min with XV-214 shut. It breaks the deposit: the lift time constant of the following water wash falls from 216 s (water only) to 144 s at 20 m/h [Assumed]. *Water wash* at the HV-203 rate. The fluidised-bed DPT is (ρ_s − ρ)(1 − ε)gL = 0.066 bar. DPT reads negative while the flow is reversed, and saturates per NE43. The washwater goes over the troughs to drain (TRUTH_F201x_WASHWATER). Fouling leaves the irrecoverable residual of v2. XV-212's opening ramps over its 30 s stroke. | Unit: drain-down from +7.2 to +5.65 takes 150–240 s with a peak flow ≤ 250 m³/h; ≥ 98 % of the deposit lifted after the air scour plus 10 min of water at fouling 0; with fouling 0.5 the post-wash clean ΔP rises run to run; FT-204 rises from 0 to its rate over 25–35 s after XV-212 opens. | Q7, R4, R7, R19 |
| P14 | **Air-scour blower (Roots).** Volumetric flow = displacement × N × (1 − slip), with slip ∝ √(Δp) (2–5 % at duty). Inlet pressure = atm − K_f (1 + 9·clog)·Q². Discharge pressure = the water depth over the nozzles + K_n Q². Mass flow ∝ p_in/T_in. Shaft power = Q (p_out − p_in)/η_v + friction. Running with XV-213 shut is a dead head: the relief valve lifts at 0.6 bar g and the current rises to 1.5 × rated. | Unit: inlet clog 0 → 1 lowers PT-206 and raises B204_CUR and the shaft power (sign test); the mass flow falls; PT-205 changes < 2 %. | new, C7 |
| P15 | **Clear-well and CT.** Five CSTR compartments in series, each holding a fifth of the volume above the floor at the common level; the sump belongs to compartment 5. Chlorine: dose and demand in compartment 1, Arrhenius decay in every compartment. **TRUTH_CT = C₅ × 0.487 × V_min,60 / Q̄₆₀**, and TRUTH_CT_INST = C₅ × 0.487 × V/Q_out, exactly as defined in §3.6. | Unit: the T10/T of the five-tank model's residence-time distribution is 0.487 ± 0.01; the chlorine mass balance closes to 0.1 %; TRUTH_CT matches the hand value at 75 % and 48 m³/h; an 8 min draw of 100 m³/h raises Q̄₆₀ by 13.3 ± 0.3 m³/h. | Q10, Q11, R1, C3 |
| P16 | **Analysers and pH.** Chlorine sample lines: 60 s dead time and a 30 s cell lag (AIT-401, AIT-402). pH by the carbonate system from the raw alkalinity, less the alum's consumption, plus the NaOCl base (v2 P14). No artificial pH lag beyond the analyser's 30 s. Turbidimeters: 30 s. | Unit: a dose step reaches AIT-401 after 60 s; the pH after alum and NaOCl matches §3.3 ± 0.05. | Q10, Q11 |
| P17 | **Distribution.** The duty P-501 solves against H_sys with the network's pressure-dependent demand Q = D(t)(p/p_ref)^0.5. With both pumps stopped, p_out decays to the network's static head (1.5 bar [Assumed]) with τ 30 s, standing in for the main's elasticity. The works outlet has a non-return valve per pump. | Unit: at a constant speed, raising D raises Q and lowers p; at 0 speed, Q = 0 and p falls to the static head. | new |
| P18 | **Temperature** (TT-101 or SIM_WATER_TEMP) drives μ (filters, mixer G, floc G), p_v (NPSH) and the decay constant k. | Unit: all three move the documented way between 5 °C and 25 °C. | Q12 |
| P19 | **Metering pumps.** Delivered = capacity × stroke % × (1 − wear) (P20). It is zero when the pump is stopped or its tank is below 2 %. Their electrical current is not published. | Unit: the delivered fraction at wear 0.3 is 0.70 ± 0.01. | new |
| P20 | **Degradation** follows §5. Wear accrues only while its machine runs, or for a filter only while it is in service. Each wear state moves the listed observables the listed way, and nothing else. A maintenance window resets it. | One unit test per row of §5.1 (a sign test on each listed tag; a no-change test on one unlisted tag); wear does not advance while the machine is stopped; a maintenance window resets the wear to 0 at its end. | new, C20 |
| P21 | **Instruments.** The industrial profile of v2 applies: a calibration error within half the accuracy per run, and white repeatability noise. NAMUR NE43 saturation at 3.8–20.5 mA. Every REAL transmitter's `<TAG>_Q` is written true every step. There is no skab profile in this plant. Condition channels are 1 s RMS values (§5.4). | Unit: saturation limits per tag; `_Q` written for every transmitter; the healthy condition baselines sit inside the §7.7 zones. | H9 |
| P22 | **Integration and determinism.** Exact exponential lags and OU steps; results within 1 % between dt = 1/60 and 1/240 s. Two random streams (physics, instruments) and a third (wear jumps) come from `SIM_SEED`, or from the `seed` param when SIM_SEED is 0 or absent. | Unit: dt independence on a 600 s run; the same seed gives identical traces; a different SIM_SEED changes the noise and leaves the start state alone. | H10, C9 |
| P23 | **Start state** (C1). On step 0 the physics computes the steady state for the start conditions (§5.5, §7.6). The demand is D(0) × SIM_DEMAND_SCALE. The production is max(30, that demand), split equally between the filters. The filter levels are at equilibrium for their start deposits. The clear-well chlorine profile is at steady state for 1.0 mg/L in compartment 5. The motors start stopped and follow the first scan's commands (§2.3). Start-condition inputs are read on step 0 only; later values are ignored. | Unit: with every command held at its §7.6 value, no state moves more than 1 % in the first 600 s at scale 1.0, at 15 °C, 5 °C and 10 NTU. Two states are exempt (v2.2): T-101, which is on an on/off loop and can never be steady under a fixed XV-101 command, so the test runs it on its 40/85 % hysteresis with the intake on its flow PI; and the filter deposits, which are the run's clock (about 2 % of filter A's in 600 s). | C1, C9, F |
| P24 | **Health labels.** For every machine, the physics publishes its wear per mode, its health state and its RUL, exactly as defined in §5.2. | Unit: the health state follows the thresholds; the RUL equals the forward-computed running hours to failure within 1 %; maintenance gives state 4, then 0. | C18 |

**Accepted simplifications** (state them in `docs/wtp3/physics.md`):

- the flow is algebraic in every pipe
- the filter bed's expansion is not modelled beyond the fluidised-bed ΔP
- media carry-over in a wash is not modelled
- the pH constants are at 25 °C
- the flocculator is one CSTR for G, with no floc-size model
- motor starting is a fixed transient, not a dynamic model
- the network is a single pressure-dependent demand with no hydraulic model of the mains

---

## 5. Degradation, health labels and start conditions

### 5.1 Wear modes and their signatures

The signatures follow the P-F interval of rolling-bearing failure (Moubray 1997; Randall 2011, ch. 5–6): **high-
frequency acceleration first, then velocity, then temperature, then current**. Each signature is stated as the change
at wear w (0 healthy, 1 failed) at the machine's duty point. The thresholds are calibrated so that the fixed limits of
§7.7 are crossed at the stated wear.

v2.3: "the duty point" is the machine's reference speed sRef (P-101 80 %, the 45 m³/h average day; P-501 86 %; P-203
and B-204 100 %). The bearing content grows with speed (HF ∝ w^1.5 × s; the velocity's bearing tones ∝ (w − 0.4)^0.78
× s), so at another speed the same limit is crossed at another wear. P-101 follows the day's demand from 70 to 92 %
speed, so it crosses the HF alarm (on the trough of its 10 % modulation, which the 60 s on-delay waits for) at w
0.39–0.47, VIB_HI at w 0.60–0.70 and the trip at w 0.81–1.0 (exactly as `wwPhBearingVelocity` gives; checked on the
integrated plant: the trip at 90.9 % speed came at w 0.821, the law gives 0.820). P-501 runs at 83–88 % and stays inside
§5.1's windows. A spec whose machine runs away from sRef derives its windows at the speeds it sees
(`docs/wtp3/fix-scenarios.md`).

| Mode (M_X) | Machine | Physical change | Observable signature (direction, onset) | Source |
|---|---|---|---|---|
| P101A_BEARING, P101B_BEARING, P203_BEARING, P501A_BEARING, P501B_BEARING | Pump DE bearing | Outer-race defect growing | `_VIB_HF` (g RMS, 0.5–10 kHz band): rises from w 0.1, ∝ w^1.5 × speed; it crosses the 1.0 g alarm at **w 0.35–0.45**. `_VIB_VEL` (mm/s RMS, 10–1000 Hz): rises from w 0.4 (bearing tones and harmonics entering the band); it crosses the zone B/C alarm at **w 0.60–0.70** and the C/D trip at **w 0.85–0.95**. `_TBRG` (bearing housing °C): + up to 25 K at w 1, from w 0.5, with τ 20 min. `_CUR`: + up to 3 % from w 0.6 (friction). Flow and pressure unchanged. | Randall 2011; Harris and Kotzalas 2006; v2 P10 form |
| B204_BEARING | Blower bearing | As above | B204_VIB_HF, B204_VIB_VEL and B204_CUR in that order, with the same calibration. **Seen only while the blower runs** (3 min per wash). B204_TBRG is left out of the ordering: with τ 20 min it reaches only 14 % of its rise in a 3 min run (R15). | as above |
| M103_GEARBOX | Flocculator gearbox | Tooth wear and backlash | **M103_VIB_GMF** (velocity RMS in the 200–280 Hz band around the 242 Hz first-stage mesh at the design speed): rises ∝ w from w 0.1, and crosses its 1.5 mm/s alarm at **w 0.5–0.6**. M103_VIB_VEL: rises gently (a quarter of the GMF rise). M103_CUR: **+9 %** at w 1 from the efficiency loss (η_g 0.94 → 0.80; 0.51 → 0.55 A at 67 % speed). The motor is lightly loaded (about 96 W of shaft load on 0.37 kW), so the change is small, which is realistic. The impeller speed and G are unchanged until w 0.9; above that come intermittent tooth-skip bursts (a 1 s spike on GMF and VEL). | Randall 2011, ch. 4 (gear diagnostics); AGMA 6000-B96 [Verify]; R9 |
| P102_DIAPHRAGM | Coagulant metering pump | Diaphragm fatigue and check-valve leakage | **FT-102 falls at the same P102_SPEED_SP**: delivered = command × (1 − w). The effective dose falls, so the pass fraction rises (P10). AIT-203A/B rise after the floc and filter lag (about 30–40 min); then filter runs lengthen (less alum floc). | ANSI/HI 7.1–7.5; P10 |
| P401A_DIAPHRAGM, P401B_DIAPHRAGM | Hypochlorite metering pump | as above | The compound loop compensates: **P401x_SPEED_SP rises over the ramp at a steady AIT-401 and AIT-402**, and the ratio of the stroke rate to FT-301 creeps up. Past about w 0.70 (the stroke saturates at 100 % at peak flow at 15 °C) the residuals fall, giving ALM_AIT401_LO. | v2 p302-wear-saturates |
| F201A_FOULING, F201B_FOULING | Filter media | Mudballs and an irrecoverable residual | The post-wash clean DPT-202x and LT-201x rise run to run, and runs shorten. The other filter is unchanged. Wear accrues per hour in service (step 0). | v2 P13; MWH ch. 11 |
| B204_FILTER | Blower inlet filter-silencer | Dust loading | PT-206 falls (more vacuum, to about −50 mbar at w 1; past the −35 mbar alarm at about w 0.7). B204_CUR rises (+10–15 %). The air mass flow (TRUTH_B204_AIRFLOW) falls about 5 %. PT-205 is unchanged. Seen only while running. | P14; Roots blower theory (Bloch 2006, ch. 8) [Verify] |

### 5.2 How wear is driven, labelled and reset

v1 drove wear with an `equipmentFault` ramp in sim time. That labelled the machine faulty from the ramp's start,
gave each mode one realisation, and advanced wear on machines that were stopped (C17–C20). v2 replaces it.

**Inputs per wear mode `<M>_<X>`** (bare `SIM_` tags, physics only):

| Input | Set by | Meaning |
|---|---|---|
| `SIM_<M>_<X>` | `equipmentFault`, `from` 1, `to` 1, `rampSeconds` 0.001, normally no `until` | **The wear enable.** While it is 1 and the machine runs, wear accrues on the machine's running hours. The runner labels the rows `equipmentFault`, and the column `fault:equipmentFault:SIM_<M>_<X>` names the mode. An `until` stops further accrual; it does not heal the machine. |
| `SIM_<M>_<X>_LIFE_H` | spec `inputs` at t = 0 | Running hours from the onset to w = 1. 0 means the default: 12 h for the continuously running machines and pairs, 3 h for P-203 (about 18 washes), 1 h for B-204 (20 washes), 48 h in service for the filters. |
| `SIM_<M>_<X>_ONSET_H` | spec `inputs` at t = 0 | Healthy running hours after the enable before wear starts. Default 0. |
| `SIM_<M>_<X>_SHAPE` | spec `inputs` at t = 0 | 0 linear (default); 1 exponential, w ∝ (e^{3u} − 1)/(e³ − 1) with u the fraction of the life; 2 linear with 2–4 seeded step jumps of 0.05–0.15, the slope scaled so that w reaches 1 at the stated life. |
| `SIM_<M>_<X>_W0` | spec `inputs` at t = 0 | The wear at step 0 (0–0.95). Default 0. |
| `SIM_<M>_MAINT` | `equipmentFault` step with an `until` | **A maintenance window.** While it is 1 the machine is isolated: it cannot run, and its `_RUNNING` is false. At the window's end every wear of that machine is 0 (the bearing, diaphragm, gearbox, filter element or media has been replaced), its running hours since replacement restart at 0, and a new onset counts from there if the enable is still 1. The spec sets the matching PLC HMI input `<M>_MAINT` over the same window (§7.1). For a filter (F201A, F201B) the PLC side is the hand switch `PLC02::HS_F201x_OOS` (§7.3). |

Wear is a function of the machine's **running hours since the enable**, τ (in-service hours for a filter):
w = W0 for τ < ONSET_H, then follows the shape over LIFE_H. The path, jumps included, is drawn on step 0 from the
seed, so the physics knows the whole future path. That makes the RUL exact.

**Labels the physics publishes** (bare `TRUTH_` tags, one set per machine; for B-204 the health and RUL are the worst
of its two modes):

| Tag | Values | Definition |
|---|---|---|
| `TRUTH_<M>_<X>` | 0–1 | The true wear of the mode |
| `TRUTH_<M>_RUNH` | h | Running hours since the last maintenance (in-service hours for a filter) |
| `TRUTH_<M>_HEALTH` | INT 0–4 | **0 healthy** (w < 0.10); **1 degrading** (0.10 ≤ w < 0.60); **2 warning** (0.60 ≤ w < 1.0); **3 failed** (w ≥ 1.0. For a motor-driven machine the physics then trips it as `SIM_<M>_TRIP` would, and it cannot restart. For filter media, the irrecoverable residual stays at its maximum and the filter keeps working with short runs. For the B-204 inlet filter, the clog stays at 1 and the blower keeps running at its maximum clog. Wear stops at 1.0 in every case); **4 maintenance** (inside a maintenance window, whatever w is). **Onset** is the first time w exceeds W_ONSET = 0.10, so the first row with the value 1. |
| `TRUTH_<M>_RUL_H` | h | Running hours left until w reaches 1.0 on the drawn path. −1 while no wear process is active (enable 0, or before the onset). A machine that the PLC trips on its vibration limit before w = 1 keeps a positive RUL. That is correct: protection stopped it before functional failure. |
| `TRUTH_<M>_REPLACED` | BOOL | True for the first second after a maintenance window ends: on the 1 s of physics ticks from the first tick out of the window, that tick included, so a 1 Hz dataset shows it on exactly one row (v2.4) |

The runner's `label` column marks the rows where a wear enable or another fault is active. The **ground truth for
PdM is `TRUTH_<M>_HEALTH` and `TRUTH_<M>_RUL_H`** (C18). The dataset reader should use them, not `label`, for wear.

Machines with health labels: P101A, P101B, P203, P501A, P501B, B204, M103, P102, P401A, P401B, F201A, F201B.

### 5.3 Process inputs (`SIM_`, written by test `inputs` or `equipmentFault`, live)

| SIM_ tag | Range | Effect |
|---|---|---|
| SIM_RAW_TURBIDITY | NTU (0 = use the param) | Raw turbidity |
| SIM_WATER_TEMP | °C (0 = use the param) | Water temperature |
| SIM_DEMAND_SCALE | 0–2 (0 = 1) | Scales D(t). Read live; its value at step 0 also sets the start state (P23). |

### 5.4 What a 1 Hz dataset can and cannot show (C20)

The CSV is sampled at 1 Hz, and every condition channel is a **1 s RMS scalar**. The features that exist per
monitored machine are:

| Feature | Channels | Note |
|---|---|---|
| Overall velocity RMS, 10–1000 Hz | `<M>_VIB_VEL` | ISO 10816 measure |
| High-frequency acceleration RMS, 0.5–10 kHz | `<M>_VIB_HF` | Band energy, a separate channel |
| Gear-mesh band velocity RMS, 200–280 Hz | `M103_VIB_GMF` | Band energy, a separate channel |
| Bearing housing temperature | `<M>_TBRG` | Continuous machines only, for the PdM labels |
| Motor current RMS | `<M>_CUR` | |
| Process context | flows, pressures, speeds, levels, run states | |

**Not available and not promised:** spectra, envelope spectra, bearing defect frequencies, gear-mesh sidebands,
kurtosis and crest factor. A 1 Hz scalar cannot carry them. A sideband or defect-frequency signature can appear only
as energy in a band channel. v1 promised "gear-mesh at 15× with sidebands", which a scalar cannot show (R9, C20).

### 5.5 Start conditions (C1, C8, C9)

A TestSpec has no params and no seed. Every start condition is therefore an input that the spec sets at `"at": 0`.
It reaches the physics on step 0 and each PLC on its first scan (§2.2), and **it is read once, on step 0 or the first
scan; later values are ignored**.

- **A SIM_ input that is absent reads 0** (the runner writes no value), so for a SIM_ input 0 means "the default".
- **An `INIT_` input that no test writes keeps its declared initial value, −1.** For an `INIT_` input, any negative
  value means "the compiled default", the scale-1.0 value of §7.6. Any value ≥ 0 is an override, 0 included, so a
  run timer or a rotation timer can start at 0 (v2.1).

| Input | Side | Default (SIM_: 0 or absent; INIT_: −1 or absent) | Use |
|---|---|---|---|
| `SIM_SEED` | physics | the `seed` param | A different noise realisation per run |
| `SIM_T101_0` | physics | 60 % | T-101 start level |
| `SIM_T301_0` | physics | 75 % | Clear-well start level |
| `SIM_DEPOSIT_A0`, `SIM_DEPOSIT_B0` | physics | 0.25, 0.65 | Filter start deposits as a fraction of σ_T (0.001 for a clean bed) |
| `SIM_<M>_<X>_W0`, `_LIFE_H`, `_ONSET_H`, `_SHAPE` | physics | §5.2 | The wear path |
| `INIT_*` | PLC `VAR_INPUT`s, declared `:= -1.0` | the scale-1.0 values of §7.6 | The PLC's start state: PI integrators, run timers, rotation timers. They stand in for retained memory. |

The physics and PLC halves of one start condition are always set together by the spec: for example
`SIM_DEPOSIT_A0` with `PLC02::INIT_BW_RUN_H_A`. §7.6 gives the matching values per scenario family.

### 5.6 Single-device control faults (`SIM_`, a step by `equipmentFault`, `rampSeconds: 0.001`)

These are the workaround for G5. The CSV labels them `equipmentFault`, and the column name tells them apart from
wear.

| SIM_ tag | Effect in the physics |
|---|---|
| SIM_<MOTOR>_TRIP, for P101A, P101B, P203, B204, M103, P102, P401A, P401B, P501A, P501B | The drive or overload trips. The motor coasts down, `<MOTOR>_RUNNING` goes false, and for a VFD `<MOTOR>_FLT` goes true. It holds until the value returns to 0 and the PLC removes and reapplies the run command. |
| SIM_<VALVE>_STUCK, for XV101 and XV210A..XV215B | The valve stays where it is, and its limit switch reports the true position. |

### 5.7 Instrument faults

These are unchanged from v2 (the runner's kinds): `sensorDisconnect` (−25 % of span, `_Q` false), `sensorStuck`,
`sensorDrift` and `sensorNoise`. They act on the PLC side after the physics, on any REAL transmitter of §6.2, prefixed
or not (§2.1).

---

## 6. Instrument and tag list, and the machine-readable tag table

### 6.1 Naming

- **ISA-5.1 instrument tag → OIP tag.** Drop the hyphen: LT-101 → `LT101`, AIT-203A → `AIT203A`.
- **Machine condition signals:** `<MACHINE>_<SIGNAL>`, with signal one of:
  - `CUR`: motor current, A
  - `VIB_VEL`: vibration velocity, mm/s RMS, 10–1000 Hz (ISO 10816)
  - `VIB_HF`: acceleration, g RMS, 0.5–10 kHz
  - `VIB_GMF`: velocity RMS in the gear-mesh band, mm/s (M-103 only)
  - `TBRG`: DE bearing housing temperature, °C
- **Owning PLC prefix:** none for PLC-01, `PLC02::` and `PLC03::` for the others. The tables below give the bare
  name and the owner, and the full tag is `<prefix><bare name>`.
- **Quality bit:** every REAL transmitter has `<TAG>_Q` (BOOL, true = good), written by the physics part and
  declared as a `VAR_INPUT` on its owning PLC. Diagnostics come from the AI channel (wire break, out of range); the
  bit has no I/O point of its own.
- **Never wired to a PLC:** `TRUTH_` and `SIM_` tags are bare (no prefix). No program declares them.

### 6.2 Analog transmitters (part → PLC). 51 channels

**I/O point** format: `<station> AI-<slot>.<ch>`. PN means read from the drive over PROFINET; MCC means a current
transducer in the MCC, wired to AI.

| Tag | Description | Range | Unit | PLC | I/O point |
|---|---|---|---|---|---|
| LT101 | T-101 level | 0–100 (0–3.0 m) | % | 01 | PLC-01 AI-4.0 |
| FT101 | Intake flow (magmeter, reads low in two-phase flow) | 0–100 | m³/h | 01 | RIO-01 AI-1.0 |
| PT101 | Intake discharge header pressure | 0–2.5 | bar g | 01 | RIO-01 AI-1.1 |
| AIT101 | Raw turbidity | 0–100 | NTU | 01 | RIO-01 AI-1.2 |
| TT101 | Raw water temperature | 0–40 | °C | 01 | PLC-01 AI-4.1 |
| FT102 | Coagulant dosing flow | 0–6 | L/h | 01 | RIO-01 AI-1.3 |
| LT102 | T-102 coagulant level | 0–100 | % | 01 | RIO-01 AI-1.4 |
| P101A_CUR, P101B_CUR | Intake pump motor current | 0–15 | A | 01 | VFD-101A/B PN |
| P101A_VIB_VEL, P101B_VIB_VEL | Intake pump vibration velocity | 0–20 | mm/s | 01 | RIO-01 AI-2.0 / 2.3 |
| P101A_VIB_HF, P101B_VIB_HF | Intake pump HF acceleration | 0–5 | g | 01 | RIO-01 AI-2.1 / 2.4 |
| P101A_TBRG, P101B_TBRG | Intake pump bearing temperature (PT100 via transmitter) | 0–150 | °C | 01 | RIO-01 AI-2.2 / 2.5 |
| M103_CUR | Flocculator motor current | 0–2 | A | 01 | VFD-103 PN |
| M103_VIB_VEL | Flocculator gearbox vibration velocity | 0–20 | mm/s | 01 | PLC-01 AI-4.3 |
| M103_VIB_GMF | Flocculator gear-mesh band velocity (200–280 Hz) | 0–10 | mm/s | 01 | PLC-01 AI-4.2 |
| PLC02:: LT201A, LT201B | Filter water level above the filter floor | 0–100 (0–4.2 m) | % | 02 | RIO-02 AI-1.0 / 1.1 |
| PLC02:: DPT202A, DPT202B | Filter head loss (above bed → plenum) | 0–0.4 | bar | 02 | RIO-02 AI-1.2 / 1.3 |
| PLC02:: AIT203A, AIT203B | Filter effluent turbidity (per filter) | 0–5 | NTU | 02 | RIO-02 AI-1.4 / 1.5 |
| PLC02:: FT204 | Backwash water flow | 0–150 | m³/h | 02 | PLC-02 AI-4.0 |
| PLC02:: PT205 | Blower discharge pressure | 0–1.0 | bar g | 02 | PLC-02 AI-4.1 |
| PLC02:: PT206 | Blower inlet pressure (after the filter) | −100–20 | mbar g | 02 | PLC-02 AI-4.2 |
| PLC02:: P203_CUR | Backwash pump current | 0–15 | A | 02 | PLC-02 AI-4.3 (MCC CT) |
| PLC02:: P203_VIB_VEL, P203_VIB_HF, P203_TBRG | Backwash pump condition | as P101 | | 02 | PLC-02 AI-5.0 / 5.1 / 5.2 |
| PLC02:: B204_CUR | Blower current | 0–30 | A | 02 | PLC-02 AI-4.4 (MCC CT) |
| PLC02:: B204_VIB_VEL, B204_VIB_HF, B204_TBRG | Blower condition | as P101 | | 02 | PLC-02 AI-5.3 / 5.4 / 5.5 |
| PLC03:: LT301 | Clear-well level | 0–100 (0–3.0 m) | % | 03 | PLC-03 AI-4.0 |
| PLC03:: FT301 | Filtered water into the clear-well | 0–100 | m³/h | 03 | PLC-03 AI-4.1 |
| PLC03:: AIT401 | Free chlorine, clear-well inlet | 0–5 | mg/L | 03 | RIO-03 AI-1.0 |
| PLC03:: AIT402 | Free chlorine, final water | 0–5 | mg/L | 03 | RIO-03 AI-1.1 |
| PLC03:: AIT403 | pH, final water | 0–14 | pH | 03 | RIO-03 AI-1.2 |
| PLC03:: LT401 | T-401 hypochlorite level | 0–100 | % | 03 | RIO-03 AI-1.3 |
| PLC03:: PT501 | Works outlet pressure | 0–10 | bar g | 03 | PLC-03 AI-4.2 |
| PLC03:: FT502 | Works outlet flow | 0–120 | m³/h | 03 | PLC-03 AI-4.3 |
| PLC03:: P501A_CUR, P501B_CUR | High-lift motor current | 0–40 | A | 03 | VFD-501A/B PN |
| PLC03:: P501A_VIB_VEL, P501A_VIB_HF, P501A_TBRG | High-lift A condition | as P101 | | 03 | PLC-03 AI-5.0 / 5.1 / 5.2 |
| PLC03:: P501B_VIB_VEL, P501B_VIB_HF, P501B_TBRG | High-lift B condition | as P101 | | 03 | PLC-03 AI-5.3 / 5.4 / 5.5 |

**The count against the brief's "about 45 signals".**

- Counting rule: a signal is an analog measurement channel.
- 24 are process measurements and 27 are machine-condition channels (v2.1: the table's own count; v2 said 25 and 26).
- The condition channels are three per monitored rotating machine (HF acceleration, velocity, bearing temperature,
  per ISO 13373-1's monitoring of rolling-element machines), on five pumps and the blower. Current is also read from
  the drives and MCC on those six machines and on the flocculator, which has three channels (current, velocity,
  gear-mesh band). That is 18 + 6 + 3 = 27.
- Most of the six over 45 are the second bearing channel set on the standby pumps. Without it a duty/standby changeover
  would hide a machine from the dataset half the time.

### 6.3 Discrete feedbacks and switches (part → PLC, DI 24 V)

| Tag | Meaning | PLC | I/O point |
|---|---|---|---|
| ZSO101 | XV-101 open limit | 01 | PLC-01 DI-2.0 |
| LSHH101 | T-101 high-high (95 %) | 01 | PLC-01 DI-2.1 |
| P101A_RUNNING, P101B_RUNNING | Drive run relay | 01 | PLC-01 DI-2.2 / 2.3 |
| P101A_FLT, P101B_FLT | Drive fault relay | 01 | PLC-01 DI-2.4 / 2.5 |
| M103_FLT | VFD-103 fault | 01 | VFD-103 PN |
| P102_RUNNING | Coagulant pump running | 01 | RIO-01 DI-3.0 |
| M103_RUNNING | VFD-103 run relay | 01 | PLC-01 DI-2.6 |
| LSHH301_HW | Clear-well high-high, **hardwired copy** to PLC-01 (stops the intake without the network) | 01 | PLC-01 DI-2.7 |
| PLC02:: ZSC210A..ZSC215A, ZSC210B..ZSC215B | Filter valve closed limits (12) | 02 | RIO-02 DI-2.0..2.5 (A), DI-3.0..3.5 (B) |
| PLC02:: P203_RUNNING | Backwash pump contactor auxiliary | 02 | PLC-02 DI-2.0 |
| PLC02:: B204_RUNNING | Blower contactor auxiliary | 02 | PLC-02 DI-2.1 |
| PLC02:: LSLL301_HW | Clear-well low-low, **hardwired copy** to PLC-02 (protects P-203) | 02 | PLC-02 DI-2.2 |
| PLC03:: LSHH301 | Clear-well high-high (97 %) | 03 | PLC-03 DI-2.0 |
| PLC03:: LSLL301 | Clear-well low-low (10 %) | 03 | PLC-03 DI-2.1 |
| PLC03:: P401A_RUNNING, P401B_RUNNING | Hypochlorite pump running | 03 | RIO-03 DI-2.0 / 2.1 |
| PLC03:: P501A_RUNNING, P501B_RUNNING | Drive run relay | 03 | PLC-03 DI-2.2 / 2.3 |
| PLC03:: P501A_FLT, P501B_FLT | Drive fault relay | 03 | PLC-03 DI-2.4 / 2.5 |

### 6.4 Commands (PLC → part)

| Tag | Type | Meaning | PLC | I/O point |
|---|---|---|---|---|
| XV101_OPEN | BOOL | Raw inlet valve | 01 | PLC-01 DO-3.0 |
| P101A_RUN, P101B_RUN | BOOL | Drive run | 01 | PLC-01 DO-3.1 / 3.2 |
| P101A_SPEED_SP, P101B_SPEED_SP | REAL % | Drive speed reference | 01 | PLC-01 AO-5.0 / 5.1 |
| P102_RUN | BOOL | Coagulant pump enable | 01 | RIO-01 DO-4.0 |
| P102_SPEED_SP | REAL % | Coagulant stroke rate | 01 | RIO-01 AO-5.0 |
| M103_RUN | BOOL | VFD-103 run | 01 | PLC-01 DO-3.3 |
| M103_SPEED_SP | REAL % | VFD-103 speed reference | 01 | VFD-103 PN |
| PLC02:: XV210A_OPEN..XV215B_OPEN | BOOL | Filter valve solenoids (12) | 02 | RIO-02 DO-4.0..4.5 (A), DO-5.0..5.5 (B) |
| PLC02:: P203_RUN | BOOL | Backwash pump contactor | 02 | PLC-02 DO-3.0 |
| PLC02:: B204_RUN | BOOL | Blower contactor | 02 | PLC-02 DO-3.1 |
| PLC03:: P401A_RUN, P401B_RUN | BOOL | Hypochlorite pump enable | 03 | RIO-03 DO-3.0 / 3.1 |
| PLC03:: P401A_SPEED_SP, P401B_SPEED_SP | REAL % | Stroke rate | 03 | RIO-03 AO-4.0 / 4.1 |
| PLC03:: P501A_RUN, P501B_RUN | BOOL | Drive run | 03 | PLC-03 DO-3.0 / 3.1 |
| PLC03:: P501A_SPEED_SP, P501B_SPEED_SP | REAL % | Drive speed reference | 03 | PLC-03 AO-5.0 / 5.1 |


### 6.5 HMI, start-state and tuning inputs, and status outputs

Each of these is a `VAR_INPUT` (inputs) or `VAR_OUTPUT` (status) of its PLC. None has an I/O point except the filter hand
switches. Defaults are the values when no test writes them. Every `INIT_` input is declared `:= -1.0`: −1 (or any
negative value) means the compiled default given here, and any value ≥ 0 overrides it (§5.5).

| PLC | HMI inputs (BOOL) | Start-state inputs (`INIT_`, REAL, read on the first scan; §5.5, §7.6) | Tuning inputs (REAL, default) |
|---|---|---|---|
| 01 | `RESET`; `P101A_MAINT`, `P101B_MAINT`, `M103_MAINT`, `P102_MAINT` | `INIT_FLOW_SP` 32.2 m³/h (the stored RX03_PROD_SP and FLOW_SP); `INIT_P101_SPEED` 73.8 %; `INIT_ROT_H_P101` stagger (§7.1) | `ROTATE_H` 8; `CHANGEOVER_S` 20; `FLOC_SPEED_SP` 67 %; `LINK_STALE_S` 1.0 |
| 02 | `PLC02::RESET`; `PLC02::BW_FORCE_A`, `PLC02::BW_FORCE_B` (a rising edge requests a wash); `PLC02::P203_MAINT`, `PLC02::B204_MAINT`; `PLC02::HS_F201A_OOS`, `PLC02::HS_F201B_OOS` (hand switch on the filter's local panel, RIO-02 DI-2.6 / DI-3.6: takes the filter out of service, §7.3) | `INIT_BW_RUN_H_A` 5.7 h; `INIT_BW_RUN_H_B` 14.9 h (in-service hours since each filter's last wash); `INIT_BW_SINCE_H` 5.7 h (since either filter's last wash) | `RUN_MAX_H` 72; `BW_GAP_H` 2; `BW_OWN_GAP_H` 4; `BW_HELD_H` 4; `AIR_S` 180; `BW_WATER_S` 600; `FTW_MIN_S` 600; `FTW_MAX_S` 1800; `LINK_STALE_S` 1.0 |
| 03 | `PLC03::RESET`; `PLC03::P501A_MAINT`, `PLC03::P501B_MAINT`, `PLC03::P401A_MAINT`, `PLC03::P401B_MAINT` | `INIT_PROD_SP` 32.2 m³/h; `INIT_P501_SPEED` 83.5 %; `INIT_CL_IN_SP` 1.90 mg/L; `INIT_ROT_H_P501` stagger; `INIT_ROT_H_P401` stagger | `ROTATE_H` 8; `CHANGEOVER_S` 20; `LINK_STALE_S` 1.0 |

`<M>_MAINT` true means the machine is locked out for maintenance (§7.1). Its falling edge means "maintenance done".

**Status outputs** (not alarms):

- PLC-01: `P101_DUTY_IS_A`, `P101_ROTATING`, `WORKS_STOP`, `FLOW_SP`, `<M>_CM_HOLD` (P101A, P101B, M103), `ALM_ANY`
- PLC-02: `BW_ACTIVE`, `BW_STEP_A`, `BW_STEP_B` (INT, 0–11), `BW_REQ_A`, `BW_REQ_B`, `FILTER_LIMITING`, `TX_FLOW_LIMIT`,
  `<M>_CM_HOLD` (P203, B204), `ALM_ANY`
- PLC-03: `P401_DUTY_IS_A`, `P501_DUTY_IS_A`, `P401_ROTATING`, `P501_ROTATING`, `TX_PROD_SP`, `CL_IN_SP`,
  `<M>_CM_HOLD` (P501A, P501B), `ALM_ANY`

`ALM_ANY` is the OR of every `ALM_` output of that PLC. Normal-day checks use it instead of a per-spec list of alarms
(C22).

The link tags (`TX_`, `RX`) are listed in §8.2.

### 6.6 TRUTH_ tags (part → dataset only; bare names; never declared in a program)

| Group | Tags (unit) |
|---|---|
| Flows | TRUTH_RAW_IN, TRUTH_FT101, TRUTH_FLOC_OUT, TRUTH_F201A_OUT, TRUTH_F201B_OUT, TRUTH_F201A_TO_WASTE, TRUTH_F201B_TO_WASTE, TRUTH_F201A_WASHWATER, TRUTH_F201B_WASHWATER, TRUTH_P203_FLOW, TRUTH_FT301, TRUTH_DEMAND, TRUTH_FT502 (m³/h); TRUTH_P102_DELIVERY, TRUTH_P401_DELIVERY (L/h) |
| Volumes (mass balance) | TRUTH_T101_VOLUME, TRUTH_T103_VOLUME, TRUTH_F201A_VOLUME, TRUTH_F201B_VOLUME, TRUTH_T301_VOLUME (m³; the clear-well includes its sump, §3.6); TRUTH_T102_VOLUME, TRUTH_T401_VOLUME (L) |
| Overflows | TRUTH_T101_OVERFLOW, TRUTH_T103_OVERFLOW, TRUTH_F201A_OVERFLOW, TRUTH_F201B_OVERFLOW, TRUTH_T301_OVERFLOW (m³/h) |
| Water quality | TRUTH_RAW_NTU, TRUTH_COAG_DOSE (mg/L), TRUTH_COAG_EFF (0–1), TRUTH_FLOC_G (s⁻¹), TRUTH_FLOC_GT, TRUTH_F201A_NTU, TRUTH_F201B_NTU, TRUTH_CL_INLET, TRUTH_CL_FINAL (mg/L), TRUTH_PH_FINAL, TRUTH_CT, TRUTH_CT_INST (mg·min/L, §3.6), TRUTH_WATER_TEMP (°C) |
| Filter state | TRUTH_F201A_SIGMA, TRUTH_F201B_SIGMA, TRUTH_F201A_SIGMA_IRR, TRUTH_F201B_SIGMA_IRR (g/m²) |
| Machine state | TRUTH_<PUMP>_CAVITATION, TRUTH_<PUMP>_AIR (0–1) for P101A, P101B, P203, P501A, P501B; TRUTH_B204_AIRFLOW (Nm³/h); TRUTH_M103_GEAR_EFF (0–1) |
| Wear (§5.2) | TRUTH_P101A_BEARING, TRUTH_P101B_BEARING, TRUTH_P203_BEARING, TRUTH_P501A_BEARING, TRUTH_P501B_BEARING, TRUTH_B204_BEARING, TRUTH_M103_GEARBOX, TRUTH_P102_DIAPHRAGM, TRUTH_P401A_DIAPHRAGM, TRUTH_P401B_DIAPHRAGM, TRUTH_F201A_FOULING, TRUTH_F201B_FOULING, TRUTH_B204_FILTER (0–1) |
| Health (§5.2), per machine M of the 12 | TRUTH_<M>_HEALTH (INT 0–4), TRUTH_<M>_RUL_H (h), TRUTH_<M>_RUNH (h), TRUTH_<M>_REPLACED (BOOL) |

### 6.7 The machine-readable tag table (`wwTags.json`, C11)

W0 writes `examples/projects/water-works/wwTags.json` from §6, §7 and §8 **before any other workstream forks**
(§11.2). It is the one source that the parts, the PLC programs, the specs and the gate read. Its format:

```jsonc
{
  "version": 2,                      // the contract version it was made from
  "tags": [
    {
      "name": "PLC02::DPT202A",      // the full tag as programs, parts and specs write it
      "bare": "DPT202A",
      "plc": "PLC02",                // "PLC01" | "PLC02" | "PLC03" | null for SIM_/TRUTH_
      "kind": "AI",                  // AI | DI | AO | DO | QUALITY | HMI | INIT | TUNE | STATUS | ALARM | TX | RX | SIM | TRUTH
      "dir": "partToPlc",            // partToPlc (VAR_INPUT written by a part) | plcToPart (VAR_OUTPUT read by a part)
                                     // | testToPlc (VAR_INPUT written only by tests/HMI) | plcOut (VAR_OUTPUT, status/alarm/TX)
                                     // | linkToPlc (RX VAR_INPUT written by a link part) | testToPart (SIM_) | partOut (TRUTH_)
      "type": "REAL",                // BOOL | INT | REAL
      "min": 0, "max": 0.4, "unit": "bar",
      "io": "RIO-02 AI-1.2",         // or null
      "default": null,               // for inputs: the value when nothing writes it
      "desc": "Filter A head loss"
    }
  ],
  "links": [
    { "part": "link23", "channel": "bBtoA1", "from": "PLC03::TX_BW_PERMIT", "to": "PLC02::RX03_BW_PERMIT",
      "type": "BOOL", "initial": false, "stale": "false: no new wash starts" }
  ],
  "alarms": [
    { "name": "PLC02::ALM_LT201A_HH", "condition": "LT201A > 91 %", "delayS": 10, "deadband": "2 %",
      "latch": false, "action": "none (the limiter acts first)" }
  ]
}
```

- A tag that a pattern defines (for example `SIM_<M>_<X>_LIFE_H`) is listed once per concrete name.
- `src/core/wwTags.test.ts` (W0 writes it; every workstream keeps it green) checks:
  - every `VAR_INPUT`/`VAR_OUTPUT` in `plc/*.st` is in the table with the same PLC, direction and type, and every
    table tag of kind AI/DI/AO/DO/QUALITY/HMI/INIT/TUNE/STATUS/ALARM/TX/RX is declared in its PLC's program
  - every tag param of every part manifest, and every tag value in `scene.json`'s placements (the link channels
    included), names a table tag
  - every `tag` in `tests/*.test.json` (inputs, faults, checks) and every column in `tests/*.rules.json` is a table tag
    or a runner column (`<tag>__true`, `fault:…`, `label`)
  - no rules file under `examples/projects/water-works/` uses `skipIfMissing`
  - the link channel assignments equal §8.2's, and every TX tag is read by exactly one link channel (§8.1)

---

## 7. Control philosophy

The common rules below apply to all three programs. They carry over from WTP-B's control-v2.md, where they are
proven, except where v2 of this contract changes them.

- **Function blocks** in `plc/lib.st`, shared by all three controllers:
  - `ALARM_LIMIT`: on-delay, and a deadband on the clear side, not latched.
  - `SIGNAL_FAULT`: `_Q` false, or more than 2 % outside the span, for 2 s, latches until RESET with a good signal.
    It keeps the last good value. Input `INHIBIT` (BOOL): while it is true the over-range test is skipped, but `_Q`
    is still honoured. Every `*_CUR` signal on a DOL motor (P203_CUR, B204_CUR) gets `INHIBIT` for 5 s after its run
    command rises. The 6 × I_rated starting current saturates NE43 at 20.5 mA (3.1 % over span) and would otherwise
    latch `ALM_<M>_CM_FAULT` on every start (R3).
  - `PI_AW`: clamping anti-windup; holds its output while `RUN` is false; bumpless; `TRACK` input for initialising
    the integrator. **All loops are reverse-acting:** error = SP − PV, positive gains, and the output rises when the
    PV falls (C22).
  - `DUTY_STANDBY` (§7.1).
  - `HEARTBEAT_TX`, `LINK_RX` (§8.3).
  - `MOTOR_MON`: command/feedback discrepancy (5 s), drive fault, condition alarms and trips per §7.7. **Run feedback
    (v2.2):** `<M>_RUNNING` rises with the run command (the drive's run relay closes when it starts modulating, at
    0 Hz), so the 5 s check never trips a 10 s VFD start. On a commanded stop or a trip it drops at once in the physics;
    the check still allows a further 10 s on a VFD (5 s + the ramp-down) for a drive set to hold its relay through a
    ramped stop. A filter valve's `ZSC` (closed limit) clears as soon as the valve leaves its seat (2 % of travel). It has the
    **start inhibit**: the condition alarms (`_VIB_HI`, `_HF_HI`, `_TBRG_HI`, `_GMF_HI`) are inhibited for 30 s after
    `_RUNNING` rises, and every trip needs its condition to hold for 10 s (C15).
- **Latches.** Faults and trips latch until that PLC's RESET. In each latch the reset is evaluated before the set, so
  a standing cause re-latches on the same scan.
- **Alarm practice.** ISA-18.2 on-delays and deadbands, with EEMUA 191 starting values: level 60 s, pressure 15 s,
  analysers 60 s. Every alarm's delay, deadband, latch and action is in the alarm table, §7.8. That table is the
  contract; the prose in §7.1–§7.5 explains it.
- **Normal-day alarms.** A normal day raises none. `ALM_ANY` stays false.
- **Tuning inputs.** Every tuning value a test may need to shorten is a `VAR_INPUT` with a default (§6.5).
- **First scan.** Each program has a first-scan bit. On the first scan it loads its `INIT_` inputs (a negative value,
  the declared −1, means "use the compiled default"; 0 is a valid value) into its PI integrators, run timers and rotation timers. It never reads them again.

### 7.1 Duty/standby (P-101A/B, P-401A/B, P-501A/B)

- **Start state:** A is duty, B is standby (stopped).
- **Rotation stagger** (C16). Each pair's "running time since the last change" starts at a fraction of `ROTATE_H`,
  so the three pairs never rotate together:
  - P-101: 0
  - P-501: 1/3
  - P-401: 2/3

  So with the default 8 h, P-401 first rotates at 2.7 h, P-501 at 5.3 h and P-101 at 8 h. An `INIT_ROT_H_<pair>` ≥ 0
  (0 included) overrides the stagger; its default −1 keeps it. [Assumed: 8 h rather than the usual 24–168 h, so every 24 h dataset holds at least two
  planned changeovers per pair, even when a wash defers one.]
- **Planned rotation** (C2). When the duty's running time since the last change reaches `ROTATE_H`, and all of these
  hold:
  - no backwash is active (`RX02_BW_ACTIVE` false, for P-101 and P-501; P-401 does not wait)
  - no alarm stands on either machine
  - the standby is available and not in condition hold

  then:
  1. Start the standby at its **minimum speed** (P-101 70 %, P-501 60 %) or at **0 % stroke** (P-401).
  2. Wait until the standby's `_RUNNING` has been true for 2 s.
  3. Over `CHANGEOVER_S` (20 s), ramp a handover fraction λ from 0 to 1. **The PI stays active** throughout, on the
     total, with its output u (the speed or stroke that one pump would need):
     - VFD pumps (v2.2, staggered ramps): incoming = s_min + min(1, λ/w)(u − s_min); outgoing = u − max(0,
       (λ − 1 + w)/w)(u − s_min), with w = 0.75 for P-101 and 0.5 for P-501 (w = 1 is the v2.1 form). The v2.1 form
       slows the outgoing before the incoming's shut-off head reaches the header, so the PI saturates at 100 %: on the
       integrated plant P-501's outlet fell to 3.27 bar and P-101's flow by 12 % at 60 m³/h. P-501, whose head is nearly
       all static, needs the incoming at u before the outgoing moves (w 0.5: within +0.24/−0.04 bar). P-101 at w 0.5
       overshoots 10–13 % with both pumps at u in parallel; w 0.75 keeps it within about ±5 % at 32 and 60 m³/h
       (docs/wtp3/scenarios-int.md §3).
     - metering pumps: incoming = λu; outgoing = (1 − λ)u (their delivery is linear in stroke)
  4. At λ = 1, stop the old duty. The PI owns the new duty from there, bumpless.

  Check (v2.1, plain form), on P-101 at 32 m³/h: midway, both pumps at 74 % give 38 m³/h before the PI corrects (+6 %). v1 started the
  standby at the duty's speed with the integrators frozen, which gave +22 % at 85 % (63.1 against 51.7 m³/h) (C2).
  A planned rotation raises **no alarm**. The status `<PAIR>_ROTATING` is true from step 1 to step 4.
- **Changeover on fault.**
  - A duty fault is any of these:
    - `_FLT`
    - a command/feedback discrepancy for 5 s
    - a vibration or bearing-temperature trip (§7.7)
    - a no-flow trip (C-01-3, C-03-6)
    - a dosing pump with its run feedback lost
  - The standby starts at once at the **PI's present output u**. The PI keeps running, so the VFD ramp is the only
    delay. The failed machine's trip latches (`ALM_<M>_TRIP`).
  - `ALM_<PAIR>_CHANGEOVER`: not latched, on for 60 s. A planned rotation does not raise it.
  - If the standby is not available either: `ALM_<PAIR>_BOTH_FAILED` latches, and the action in §7.8 applies.
- **Availability:** not tripped (latched), not locked out (`<M>_MAINT` false). A machine in condition hold is still
  available as an emergency standby on a duty fault, but never for a planned rotation.
- **Condition hold** (C16). `<M>_CM_HOLD` latches when any condition alarm of §7.8 (`_VIB_HI`, `_HF_HI`, `_TBRG_HI`,
  `_GMF_HI`; v2.2, R-W2-3.4) or a condition trip has
  occurred on that machine. RESET does not clear it. Only the falling edge of `<M>_MAINT` clears it (maintenance done),
  and that edge also zeroes the machine's run hours. Without the hold, a worn pump would rotate back in after RESET
  and trip again, because vibration is not measured on a stopped machine.
- **Lockout for maintenance.** While `<M>_MAINT` is true the machine is never started. If it is the duty, a planned
  rotation runs at once, regardless of the run time and the deferral, and raises no alarm.
- **A process no-flow is not a machine fault** (C16). If the new duty also shows no-flow within 10 min of a no-flow
  changeover, the cause is the process (for example a blocked suction), not the pumps. Then:
  - the second pump's trip is not latched
  - `ALM_<PAIR>_LOWFLOW` latches (the process alarm; v2.1 renamed it so that `ALM_<PAIR>_NOFLOW` is only the duty's
    no-flow trip of C-01-3 and C-03-6)
  - for P-101 the intake stops (a works stop) until RESET
  - for P-501 the duty holds at minimum speed, and supply continuity comes first

### 7.2 PLC-01: intake, coagulation, flocculation (top-level code, task T01)

**Loops**

| Loop | Measured | Manipulated | Setpoint | Tuning (starting values; the control agent tunes against the real plant and documents the result) |
|---|---|---|---|---|
| T-101 level (on/off) | LT101 | XV101_OPEN | Open below 40 %, close above 85 % | Hysteresis, as v2 |
| Intake flow (PI, reverse) | FT101 | Duty P101x_SPEED_SP, 70–100 % | **`FLOW_SP = min(clamp(RX03_PROD_SP, 30, 60), RX02_FLOW_LIMIT)`** m³/h, with the fresh-or-fallback values of §8.3. A limit below 20 m³/h stops the intake (C-01-2). | Kp 0.4 %/(m³/h), Ti 15 s. The flow follows the speed within the 10 s VFD ramp, so the PI is ramp-limited. SIMC (Skogestad 2003) for a first-order process with τ ≈ 5 s gives Ti ≈ 15–20 s. The integrator starts at `INIT_P101_SPEED` (73.8 %, §7.6) and is held for the first 20 s while the VFD ramps up. |
| Coagulant (flow-paced, open loop) | FT101, AIT101 | P102_SPEED_SP | `stroke % = DOSE_SP × FT101 / 32`, with `DOSE_SP = clamp(5 + 1.0 × AIT101, 8, 40)` mg/L | Feed-forward only; FT102 verifies it (C-01-4). A bad AIT101 holds the last good dose; a bad FT101 uses `FLOW_SP`. |
| Flocculator speed | — | M103_SPEED_SP | `FLOC_SPEED_SP` (67 %, tip 0.6 m/s) | Fixed setpoint (§3.3) |

**Interlocks and protection**

| # | Trigger | Action |
|---|---|---|
| C-01-1 | LT101 bad, LSHH101, or no intake pump running for 60 s, except while the intake is stopped on low level (C-01-2), when T-101 must refill for it to restart (v2.2, R-W2-3.1) | Close XV-101 (fail-safe inlet, Q3). LSHH101 latches until RESET. |
| C-01-2 | Intake permissive | All of these must hold: LT101 > 25 % (restart > 30 %; air is drawn in below 23 %, §3.2); not `HW_HIGH` (below); not `ALM_AIT101_HH`; `FLOW_SP` ≥ 20 m³/h (restart ≥ 25); no works stop. Without it, stop the duty and hold the PI. |
| C-01-2a | Clear-well high-high, hardwired (C15) | LSHH301_HW sets the latch `HW_HIGH`. The latch clears on RESET, or automatically when `RX03_LT301` is fresh and below 90 %. While link 13 is stale, only RESET clears it. v1 restarted the intake as soon as the switch dropped, so the intake cycled at 97 %. |
| C-01-3 | No-flow | The duty has run ≥ 20 s, its speed is ≥ 80 %, FT101 is good, and for 10 s FT101 < 20 % of the model flow **Q_exp = √(max(0, 15 s² − 8.3 + 0.03·LT101) / 1.624·10⁻³)** (s as a fraction, LT101 in %; the pump and system curves of §3.2) (C22). Action: `ALM_P101_NOFLOW` (latched), duty trip (`ALM_P101x_TRIP`) and changeover (dry run, HI 9.6.1); a second no-flow is a process fault, `ALM_P101_LOWFLOW` (§7.1). |
| C-01-4 | Coagulant | FT102 < 80 % of the expected flow (stroke × 5.0 L/h) for 5 min while P-102 runs: `ALM_P102_DOSE_LO`. FT102 < 50 % for 15 min, or LT102 < 5 %, or P-102 tripped (`ALM_P102_TRIP`: run feedback lost, or the command/feedback discrepancy, for 5 s), or P-102 locked out (`P102_MAINT`) for 5 min (v2.2, R-W2-4: P-102 has no standby; T-103's 0.5–1 h residence time carries the dose for that long with the filtered water under 0.3 NTU up to 10 NTU raw at the peak flow): `ALM_COAG_FAIL`, a **works stop**. The intake stops, and restarts after RESET once the condition has cleared. Untreated water must not reach direct filters [Assumed: plant practice]. A bad FT102 (`_Q`) alarms only. |
| C-01-5 | Raw turbidity | AIT101 > 30 NTU for 10 min (good): `ALM_AIT101_HH`, and the intake stops. It clears below 25 NTU for 10 min. A bad AIT101 alarms (`ALM_AIT101_FAULT`) and holds the last dose. |
| C-01-6 | Flocculator | M-103 runs whenever an intake pump runs, and for 10 min after. A trip (`M103_FLT`, or the discrepancy) gives `ALM_M103_TRIP`; the intake keeps running (in-line coagulation still works, P9). M-103 has no standby. |
| C-01-7 | Disinfection failed | `RX03_DISINF_FAIL` true: a works stop. The intake stops, so no unchlorinated water enters the clear-well, and restarts after RESET on both PLCs. |
| C-01-8 | Link stale | §8.3 |

`WORKS_STOP` = C-01-4 or C-01-7 or the P-101 process no-flow (`ALM_P101_LOWFLOW`).

### 7.3 PLC-02: filtration (PROGRAM Filtration, task T02)

**Backwash triggers** per filter x (A, B). Each latches a request `BW_REQ_x`.

| Trigger | Condition | Source |
|---|---|---|
| Head loss | DPT202x > 0.19 bar for 60 s (DPT202x good), or LT201x > 86 % (+7.21) for 60 s (LT201x good). Both read the same level (§3.4), so the level is the backup. | MWH ch. 11 terminal head loss |
| Effluent turbidity | AIT203x > 0.5 NTU for 5 min, in service | Plant practice, tighter than the US EPA IESWTR: its individual-filter triggers are 1.0 NTU at any time and 0.5 NTU at the 4 h check after a backwash (40 CFR 141.175(b)) |
| Run time | `RUN_MAX_H` (default 72 h) in service since the last wash | Ten States; also the fallback with both head-loss signals bad |
| Forced | Rising edge of `BW_FORCE_x` (HMI; tests force washes at known times) (C8) | |

**Urgent.** A filter is urgent when its request stands and its LT201x ≥ 88 % (+7.30). At that level the limiter is
already throttling the works. v2.2: urgency latches until the wash starts (step 3) or the request clears. Asserting the
limit in step 2 lowers the level below 88 %; judged live, the filter then lost its urgent permit, went back to step 1
and released the limit, and cycled for hours (a 349 min wait and `ALM_BW_HELD` on the integrated 15 NTU day).

**Start permissive** (all must hold to leave step 2 for step 3; all but the flow confirmation to leave step 1):

- the other filter is in service (step 0 or 1)
- at least `BW_GAP_H` (2 h) since the last wash of either filter, **waived when the filter is urgent**. The just-washed
  companion is clean and carries the N-1 flow easily; the gap exists only to let the clear-well recover, and the
  permit already covers that (R2).
- at least `BW_OWN_GAP_H` (4 h) since this filter's last wash
- `RX03_BW_PERMIT` fresh and true; or, **when the filter is urgent**, `RX03_BW_PERMIT_URGENT` fresh and true (§3.6)
- no valve fault; P-203 and B-204 not tripped, not locked out and not held by a condition trip (a condition alarm
  alone does not block a wash, since these machines have no standby; v2.2, R-W2-3.5); LSLL301_HW false
- intake flow confirmed at or under the limit: `RX01_FT101` ≤ 38 m³/h; or 180 s since the limit was asserted when
  link 12 is stale

If both filters ask, the one with the higher DPT goes first.

**Filter limiter** (R2, C6). PLC-02 computes **`TX_FLOW_LIMIT = BASE × clamp((92 − LT_max)/4, 0, 1)`** m³/h, where:

- BASE is 60 with both filters accepting water, 36 with one filter in steps 2–7, 10 or 11, and 0 with none.
- LT_max is the highest good LT201 of the filters in steps 0, 1, 2, 8 and 9.

The limit is therefore unchanged below 88 % and reaches 0 at 92 % (+7.46), short of the +7.5 overflow. The status
`FILTER_LIMITING` is true while the limiter cuts BASE by more than 1 %.

**Sequence** (`BW_STEP_x`). `BW_ACTIVE` is true while either filter is in steps 2–9. The filter limit (BASE 36) is
asserted in steps 2–7, 10 and 11.

| Step | Outputs (filter x) | Ends when | Why |
|---|---|---|---|
| 0 In service | XV210 and XV211 open, the rest shut | A request → 1 | |
| 1 Wait | As 0; `TX_BW_REQ` true. **No flow limit.** | Every permissive except the flow confirmation holds → 2 | v1's single step cut production while it waited for a level-based permit, so the level fell and the permit never came (C5) |
| 2 Limit | As 1; BASE 36 asserted | Flow confirmed and every permissive still holds → 3. A permissive drops → 1 (the limit is released). No confirmation in 300 s → 1, with a retry after 10 min. v2.4: when the permissives and the confirmation already hold (RX01_FT101 ≤ 38, as at night or on a forced wash below 38 m³/h), steps 1 and 2 last one 100 ms scan each, so a 1 Hz dataset shows 0 → 3. | N-1 filtration rate (§3.4) |
| 3 Drain down | XV210 and XV211 shut, then XV214 open | LT201x ≤ 49 % (+5.65, 5 cm over the lip) → 4. Not reached in 480 s → 10 (`ALM_F201x_DRAIN`). | Lower the water for the air scour (P13: about 200 s) |
| 4 Air scour | XV214 shut, XV213 open. B-204 starts only when ZSC214x is made (drain shut) and ZSC213x has been clear for 5 s (air valve open). B-204 is a PD blower and must never start against a shut valve (C7). | `AIR_S` (180 s) of B204_RUNNING → 5. B-204 not running 5 s after its command, or tripped → 10. | Break the deposit (MWH ch. 11) with no media carried over (R16) |
| 5 Air off | B-204 off; XV213 shut 5 s later | 20 s → 6 | Let the air clear |
| 6 Water wash | XV214 opens. When ZSC214x has been clear for 5 s, and ZSC210x, ZSC211x and ZSC213x are made, P-203 starts against the shut XV212. When P203_RUNNING has held 2 s, XV212 opens (30 s stroke) (C7, R19). | `BW_WATER_S` (600 s) from ZSC212x clearing → 7. Aborts: a valve fault, a P-203 trip, or FT204 < 70 m³/h for 30 s (monitored from 45 s after the XV212 command) → 10. **LSLL301_HW → 7**, keeping BW_REQ_x and suppressing the post-wash DPT plausibility check. | 20 m/h (§3.4) |
| 7 Settle | P-203 off and XV212 shut; then XV214 shut when ZSC212x is made | 120 s → 8 | Restratify |
| 8 Filter-to-waste | XV210 open, XV215 open; BASE back to 60 (both filters accept water) | ≥ `FTW_MIN_S` (600 s), and for 120 s AIT203x < 0.30 NTU **or** AIT203x ≤ AIT203(other) + 0.10 NTU; or `FTW_MAX_S` (1800 s) → 9 | Ripening to waste (IESWTR; R14, C15) |
| 9 Return | XV215 shut, then XV211 open | ZSC215x made and ZSC211x clear → 0. Clear BW_REQ_x unless it was kept, and zero the filter's run timer. The two gap timers restart only after a completed wash, not after one whose request is kept (v2.2, R-W2-3.6). | |
| 10 Out of service | All six valves of x shut; B-204 and P-203 off if they serve x; BASE 36. Latched. | RESET with no standing fault → 8 (filter-to-waste, so the disturbed bed ripens to waste), BW_REQ_x kept | Every abort but LSLL ends here (C7) |
| 11 Out of service by hand (v2.1) | `HS_F201x_OOS` true: all six valves of x shut; B-204 and P-203 off if they serve x; BASE 36. A request still latches, but no wash of x starts. Entered from any step; a wash in progress is abandoned. No alarm: the operator chose it. | `HS_F201x_OOS` false → 8 (filter-to-waste, so the bed ripens to waste after the maintenance), BW_REQ_x kept | Filter maintenance lockout; the physics side is `SIM_F201x_MAINT` (§5.2), set over the same window |

- **Valve faults.**
  - Command open with ZSC still made after 15 s, or command shut with ZSC not made after 15 s (40 s for XV212):
    `ALM_XV2nnx_FAIL`, latched.
  - In steps 2–9 the fault sends the filter to step 10.
  - **For a stuck-shut XV212 the valve fault comes first**, at 15 s after the open command. The FT204 low monitor
    only starts at 45 s, so `ALM_BW_FLOW_LO` is not raised (C7).
- **Both filters out** (a filter in step 10 or 11 while the other is in steps 3–7, 10 or 11, or both inlets shut): BASE = 0,
  so PLC-01 stops the intake, and `ALM_FILTERS_OUT` is raised.
- **Signal faults.**
  - A bad DPT202x: `ALM_DPT202x_FAULT`; the level and run-time triggers cover it.
  - DPT202x above 0.19 bar within 30 min of a wash (plausibility; v2): `ALM_DPT202x_FAULT`, latched. It is suppressed
    after a step 6 LSLL abort.
  - A bad AIT203x: alarm only; filter-to-waste runs to `FTW_MAX_S`.
  - A bad LT201x: alarm; that filter leaves the limiter's LT_max, and DPT covers the trigger.

### 7.4 PLC-03: clear-well, disinfection, distribution (PROGRAM ClearwellDist, task T03)

**Loops**

| Loop | Measured | Manipulated | Setpoint | Tuning |
|---|---|---|---|---|
| Clear-well level (PI, reverse) | LT301 | `TX_PROD_SP`, 30–60 m³/h, to PLC-01 | 75 % | Kp 3 m³/h per %, Ti 3600 s (§3.6). The integrator starts at `INIT_PROD_SP`. It holds while `RX01_INTAKE_RUN` is false or link 13 is stale. Its upper clamp is max(30, min(60, `RX01_FLOW_LIMIT`)), so it does not wind up during a wash, and the clamp never inverts when the limiter takes the limit below 30 (PLC-01's own min with the limit then governs). |
| Chlorine inner (compound) | AIT401 | Duty P401x_SPEED_SP | `CL_IN_SP` | stroke % = r × FT301, with r = r₀ (1 + trim). r₀ = (CL_IN_SP + 0.12)/3.0 %/(m³/h) is set on the first scan from `INIT_CL_IN_SP`. v2.2 keeps r₀ fixed (R-W2-3.3): on the integrated plant's normal days (5 and 10 NTU, 5 °C and 25 °C) CL_IN_SP moved 3.65 → 3.01 mg/L at most and the trim stayed within −0.17 … +0.02, leaving ≥ 0.33 below and 0.98 above for pump wear, so a live r₀ is not needed. The trim is a PI on (CL_IN_SP − AIT401): Kp 0.3 per mg/L (dimensionless trim), Ti 600 s, clamped −0.5 … +1.0 (v2's compound loop on a 90 s dead time) (C22). |
| Chlorine outer (slow) | AIT402 | `CL_IN_SP`, clamped **1.0–4.0 mg/L** | 1.0 mg/L | PI, Kp 0.3 (mg/L per mg/L), Ti 4 h. The clear-well's residence time is 3–5 h. The integrator starts at `INIT_CL_IN_SP`. |
| Outlet pressure (PI, reverse) | PT501 | Duty P501x_SPEED_SP, 60–100 % | 4.0 bar | Kp 4 %/bar, Ti 10 s [Assumed; the control agent tunes it]. The integrator starts at `INIT_P501_SPEED` and is held for the first 20 s. |

**Interlocks and protection**

| # | Trigger | Action |
|---|---|---|
| C-03-1 | LT301 bad | `ALM_LT301_FAULT`. `TX_PROD_SP` holds its last value for 10 min, then goes to 45 m³/h. LSHH301 and LSHH301_HW still protect against overflow. The permits go false. |
| C-03-2 | LSLL301 | Stop the high-lift pumps (dry-run protection) and latch `ALM_LT301_LL_SW` until RESET. LSLL301_HW stops P-203 on PLC-02 independently. |
| C-03-3 | CT and level | LT301 < 25 % for 60 s: `ALM_CT_LOW` (below the CT volume at the design flow). LT301 < 30 % for 60 s: `ALM_LT301_LO`. No trip: supply continuity comes first, and the alarm tells the operator that disinfection credit is at risk (WHO GDWQ). |
| C-03-4 | Chlorine | AIT402 < 0.5 mg/L for 5 min: `ALM_AIT402_LO`. AIT402 > 4.0 mg/L for 60 s: `ALM_AIT402_HI` (US EPA MRDL). AIT401 < 0.8 or > 4.5 mg/L for 60 s: `ALM_AIT401_LO`/`_HI` (R17: the high limit sits above the 4.0 ceiling). A bad analyser freezes its loop's output (flow-paced at the last good ratio, Q9). |
| C-03-5 | Dosing permissive | LT401 > 5 % (restart 8 %), and FT301 good and > 5 m³/h (no dosing into a still clear-well) |
| C-03-6 | High-lift | PT501 < 3.5 bar for 30 s: `ALM_PT501_LO`. PT501 > 5.0 bar for 15 s: `ALM_PT501_HI`, **alarm only**: v1's "speed held at minimum" made it cycle (C15). The PI handles a closed network; at 60 % speed the shut-off head is about 2.1 bar. With the duty running ≥ 20 s and FT502 < 5 m³/h for 60 s: `ALM_P501_NOFLOW` (latched), duty trip (`ALM_P501x_TRIP`) and changeover, then §7.1's process rule (`ALM_P501_LOWFLOW`). P-401 has no no-flow trip: a metering pump's failure shows as its run feedback lost (`ALM_P401x_TRIP`) and in the chlorine alarms (C-03-4), so it has neither `ALM_P401_NOFLOW` nor `ALM_P401_LOWFLOW`. |
| C-03-7 | Backwash permits | `TX_BW_PERMIT` = LT301 good AND NOT LSLL301 AND LT301 ≥ 47 % (it drops below 45 %). `TX_BW_PERMIT_URGENT` = the same with 37 % (drops below 35 %). Derivation in §3.6. |
| C-03-8 | PT501 bad | The duty holds its last good speed. `ALM_PT501_FAULT`. The standby is not started. [Assumed: hold-last is safer than full speed against a closed network.] |
| C-03-9 | Disinfection failed (C16) | `ALM_P401_BOTH_FAILED`, or LT401 < 2 %: `TX_DISINF_FAIL` true, so PLC-01 stops the intake. The high-lift pumps keep supplying the chlorinated water already in the clear-well while AIT402 ≥ 0.3 mg/L. AIT402 < 0.3 mg/L for 5 min (good signal): `ALM_DISINFECTION_LOST`, latched, and both P-501 stop: no undisinfected water to supply [Assumed: plant practice]. RESET with a P-401 available clears both. |

### 7.5 What each PLC does when a link is lost

A lost link never trips the works by itself. Each PLC goes to the predefined fallback of §8.2 for every value it
receives over that link, and alarms (§8.3). PLC-03, for example, treats a stale `RX01_INTAKE_RUN` as true with the
level integrator held, and a stale `RX01_FLOW_LIMIT` as 36 m³/h.

### 7.6 Start-up and the scenario start state (C1; the lesson of F)

Every scenario starts at a steady operating point derived from **the t = 0 demand of its own demand pattern**:
D(0) = 32.16 × SIM_DEMAND_SCALE m³/h (§3.8). No loop has an error to work off in the first hour. The physics derives
its own half from the start conditions (P23). The PLC half is the `INIT_` inputs, whose defaults are the 1.0-family
values. A spec of another family sets them at `"at": 0` from this table.

**The INIT_ sentinel** (v2.1). Every `INIT_` input is declared with the initial value −1. On the first scan, a negative
value means "use the compiled default", the 1.0-family value in this table. Any value ≥ 0 is used as given, so
`INIT_BW_RUN_H_A` 0 (a filter just washed) and `INIT_ROT_H_P501` 0 (no running time since the last change) can be
set. SIM_ inputs keep 0 as their default, because the runner reads an absent SIM_ tag as 0.

**Start values per scenario family** (T-101 at 60 %, clear-well at 75 %, deposits 0.25/0.65, at 5 NTU unless stated):

| Family | SIM_ inputs at t = 0 | D(0) m³/h | `INIT_FLOW_SP`, `INIT_PROD_SP` | `INIT_P101_SPEED` % | `INIT_P501_SPEED` % | `INIT_CL_IN_SP` mg/L | P-401 stroke at t = 0 % | P-102 stroke % | Note |
|---|---|---|---|---|---|---|---|---|---|
| **Normal, 15 °C (defaults)** | none | 32.2 | 32.2 | 73.8 | 83.5 | 1.90 | 21.7 | 10.1 | Used by every spec that sets nothing |
| Normal, 10 NTU | SIM_RAW_TURBIDITY 10 | 32.2 | 32.2 | 73.8 | 83.5 | 1.90 | 21.9 | 15.1 | The dose follows AIT101 from the first scan |
| Cold, 5 °C | SIM_WATER_TEMP 5 | 32.2 | 32.2 | 73.8 | 83.5 | 1.36 | 15.9 | 10.1 | |
| Warm, 25 °C | SIM_WATER_TEMP 25 | 32.2 | 32.2 | 73.8 | 83.5 | 3.64 | 40.4 | 10.1 | CL_IN_SP within the 4.0 ceiling (R17) |
| Demand × 0.8 | SIM_DEMAND_SCALE 0.8 | 25.7 | 30.0 | 72.9 | 82.7 | 2.21 | 20.0 | 9.4 | **Not steady:** production is clamped at its 30 m³/h minimum, so the clear-well rises about 1.5 %/h until the PI settles. Checks on this family start at 3600 s. |
| Demand × 1.15 | SIM_DEMAND_SCALE 1.15 | 37.0 | 37.0 | 76.3 | 84.2 | 1.76 | 23.2 | 11.6 | |
| Demand × 1.3 | SIM_DEMAND_SCALE 1.3 | 41.8 | 41.8 | 78.9 | 85.0 | 1.65 | 24.7 | 13.1 | |
| Demand × 1.6 | SIM_DEMAND_SCALE 1.6 | 51.5 | 51.5 | 84.9 | 87.0 | 1.51 | 28.0 | 16.1 | |

How the columns follow:

- The intake speed solves §3.2's curves at T-101 1.8 m.
- The P-501 speed solves §3.7's at the 2.25 m clear-well level.
- `INIT_CL_IN_SP` is 1/(outlet ÷ inlet) for 1.0 mg/L out at D(0) (§3.6).
- The P-401 stroke is (CL_IN_SP + 0.12) × D(0)/3.
- The P-102 stroke is dose × production/32.
- The matrix runs (§10.4) use the same formulas for their own factor values. The generator computes them.

**Other start values:**

| Item | Start value | Where it is set |
|---|---|---|
| T-101 | 60 % | `SIM_T101_0` (default) |
| T-102, T-401 | 80 % | params |
| T-103 | full to its outlet weir (+8.1) | physics init |
| Clear-well | 75 %; chlorine profile at steady state for 1.0 mg/L out | `SIM_T301_0` (default); physics init |
| F-201A, F-201B deposits | **0.25** and **0.65** × σ_T (330 and 850 g/m²), staggered so that the first washes fall about 9 h apart at 5 NTU and never together | `SIM_DEPOSIT_A0`, `SIM_DEPOSIT_B0` (defaults) |
| Filter run timers | **5.7 h** (A) and **14.9 h** (B): the deposit-equivalent hours at 4.8 m/h and 5 NTU. Since either wash: 5.7 h. | `INIT_BW_RUN_H_A`, `INIT_BW_RUN_H_B`, `INIT_BW_SINCE_H` |
| Filter levels | equilibrium for their deposits at half the start production each | physics init |
| P-101A, P-501A, P-401A | duty, at the table's values; they are also the PI integrators' start values | `INIT_` inputs |
| P-101B, P-501B, P-401B | standby, stopped | |
| M-103, P-102 | running, M-103 at 67 % | PLC |
| Backwash steps | 0, both filters in service | PLC |
| Rotation timers | the stagger of §7.1 | PLC (`INIT_ROT_H_*` overrides) |
| Link stored values | the initial values of §8.2 | PLC |
| Link monitors | not stale for the first 10 s (grace) | PLC |

- **Step 0.** The physics part's motors start stopped. They ramp up when the first scan commands them (VFD 10 s).
  The intake and pressure PIs hold their outputs at their `INIT_` values for the first 20 s.
- **Normal checks** start at 600 s. Clear-well and production checks start at 3600 s.
- **Fault onsets.** No fault spec injects before 600 s. The exception is a start-condition fault that the scenario
  states as such (`backwash-cw-lowlow`).

### 7.7 Condition limits (fixed; C14)

v1 had control derive these from W5's baselines after W2 merged, which was circular (C14). They are now fixed here.
The physics agent calibrates the healthy baselines to sit inside zone A at every normal operating point, and the wear
crossings to §5.1's.

| Machine | Standard and class | Zone A/B | `_VIB_HI` alarm (zone B/C) | Trip (zone C/D) | `_HF_HI` alarm | `_TBRG_HI` alarm / trip |
|---|---|---|---|---|---|---|
| P-101A/B, P-501A/B | ISO 10816-7, **category I** (water supply: high availability), ≤ 200 kW | 2.5 mm/s | **4.0 mm/s**, 60 s | **6.6 mm/s**, 10 s | 1.0 g, 60 s | 85 / 95 °C |
| P-203 | ISO 10816-7, **category II** (intermittent duty), ≤ 200 kW | 3.2 mm/s | **5.1 mm/s**, 10 s | **8.5 mm/s**, 10 s | 1.0 g, 10 s | 85 / 95 °C |
| B-204 | ISO 10816-3, group 2 (15–300 kW), rigid foundation, as the nearest class for a 7.5 kW blower [Assumed: below the standard's power range] | 1.4 mm/s | **2.8 mm/s**, 10 s | **4.5 mm/s**, 10 s | 1.0 g, 10 s | 85 / 95 °C |
| M-103 | No ISO 10816 class for a 0.37 kW gear unit; AGMA 6000-B96 practice | — | **4.5 mm/s** (VEL), 60 s; `_GMF_HI` **1.5 mm/s**, 300 s | none (alarm only) | — | — |

The ISO zone values are confirmed (v2.2): ISO 10816-7 Annex A, category I ≤ 200 kW 2.5 / 4.0 / 6.6 mm/s and category II
≤ 200 kW 3.2 / 5.1 / 8.5 (Europump, *Pump Vibration Standards Guidelines*, 2013, secondary); ISO 10816-3 group 2 rigid
1.4 / 2.8 / 4.5 (Beckhoff TF3600 documentation of DIN ISO 10816-3:2009, secondary). The 7.6 mm/s the process reviewer
quoted is category I above 200 kW.

- Healthy baseline targets for the physics: VIB_VEL 1.0–2.0 mm/s on the category I pumps, 1.5–2.5 on P-203, 0.8–1.2
  on B-204 and 1.0–2.0 on M-103; VIB_HF 0.1–0.3 g; M103_VIB_GMF 0.3–0.6 mm/s; TBRG 45–65 °C.
- The wash-only machines' short delays (10 s) suit their 3–10 min runs. They are judged only while running, after the
  30 s start inhibit (R15).
- A trip needs the signal's `_Q` good. A bad condition signal never trips a machine; it raises `ALM_<M>_CM_FAULT`.
- Bearing temperature: alarm at 85 °C, trip at 95 °C [Assumed: rolling-bearing practice; ambient 25 °C, normal
  45–65 °C]. Wear alone adds at most 25 K, so it reaches the alarm but not the trip; the velocity trip comes first.
- M-103 has no ALM_M103_CUR_HI. Wear raises its current by about 9 %, so v1's +15 % alarm could never fire from wear
  (R9). The VFD's own overload protection gives M103_FLT.

### 7.8 Alarm table (C15)

Every alarm: its condition, its on-delay, its clear condition (the deadband), whether it latches, and its action.
"Latch" alarms clear on that PLC's RESET only once the condition has gone. A family row (`<M>`, `<X>`) stands for
each listed member. Every `ALM_` tag is an output of the PLC named in its row.

**All PLCs**

| Alarm | Condition | Delay | Clears | Latch | Action |
|---|---|---|---|---|---|
| ALM_<TAG>_FAULT, for every REAL transmitter the PLC uses for control or protection: LT101, FT101, AIT101, FT102, LT102 (01); LT201x, DPT202x, AIT203x, FT204, PT205, PT206 (02); LT301, FT301, AIT401, AIT402, AIT403, LT401, PT501, FT502 (03) | `_Q` false, or > 2 % outside the span | 2 s | good signal and RESET | yes | Per the loop: hold last good / fallback (§7.2–§7.4) |
| ALM_<M>_CM_FAULT, for every machine with condition channels: P101A/B, M103 (01); P203, B204 (02); P501A/B (03) | Any of the machine's `_CUR`, `_VIB_VEL`, `_VIB_HF`, `_VIB_GMF`, `_TBRG` bad. The over-range test is inhibited for 5 s after the run command rises on DOL motors (R3). | 2 s | good and RESET | yes | None: it never trips the machine |
| ALM_<M>_VIB_HI, ALM_<M>_HF_HI, ALM_<M>_TBRG_HI, ALM_M103_GMF_HI | Over its §7.7 alarm limit while running, after the 30 s start inhibit | §7.7 | 10 % below the limit, or the machine stopped | no | Sets `<M>_CM_HOLD` (§7.1) |
| ALM_<M>_TRIP, for P101A/B, M103, P102 (01); P203, B204 (02); P401A/B, P501A/B (03) | `_FLT`; command/feedback discrepancy 5 s; VIB_VEL over its §7.7 trip for 10 s; TBRG ≥ 95 °C for 10 s; no-flow (C-01-3, C-03-6); dosing run feedback lost 5 s | as stated | RESET | yes | Stop; changeover (pairs); sets `<M>_CM_HOLD` if the cause was a condition trip |
| ALM_<PAIR>_CHANGEOVER, for P101 (01); P401, P501 (03) | A changeover on fault | 0 | after 60 s | no | — |
| ALM_<PAIR>_BOTH_FAILED | Duty fault with no standby available | 0 | RESET | yes | P101: works stop. P401: C-03-9. P501: none left to run. |
| ALM_<PAIR>_NOFLOW, for P101 (01), P501 (03) | The duty's no-flow trip (C-01-3, C-03-6) | as stated | RESET | yes | Duty trip and changeover |
| ALM_<PAIR>_LOWFLOW, for P101 (01), P501 (03) | The process no-flow of §7.1: the new duty also shows no-flow within 10 min | 0 | RESET | yes | §7.1 (P101: works stop; P501: duty holds at minimum speed) |
| ALM_LINKnm, for 12 and 13 (01); 12 and 23 (02); 13 and 23 (03) | Link stale (§8.3) | 5 s | 3 s fresh | no | Fallbacks of §8.2 |

**PLC-01**

| Alarm | Condition | Delay | Clears | Latch | Action |
|---|---|---|---|---|---|
| ALM_LT101_LL | LT101 < 25 % | 60 s | > 27 % | no | Intake stop by C-01-2 |
| ALM_LT101_HH | LT101 > 90 %, or LSHH101 | 10 s | < 88 % and LSHH101 clear, then RESET | yes | Close XV-101 (C-01-1) |
| ALM_AIT101_HH | AIT101 > 30 NTU | 600 s | < 25 NTU for 600 s | no | Intake stop |
| ALM_P102_DOSE_LO | FT102 < 80 % of expected, P-102 running | 300 s | > 85 % for 60 s | no | — |
| ALM_COAG_FAIL | FT102 < 50 % for 15 min; or LT102 < 5 %; or `ALM_P102_TRIP`; or `P102_MAINT` for 5 min (v2.2) | as stated | RESET with the cause gone | yes | Works stop |
| ALM_LT102_LO | LT102 < 15 % | 60 s | > 17 % | no | — |
| ALM_CW_HH_HW | LSHH301_HW | 2 s | §7.2 C-01-2a | yes | Intake stop (`HW_HIGH`) |

**PLC-02**

| Alarm | Condition | Delay | Clears | Latch | Action |
|---|---|---|---|---|---|
| ALM_DPT202x_HI | Over the trigger while the request is held (steps 1–2) | `BW_HELD_H` (4 h): a hold of up to 146 min is normal (§3.6) | step ≥ 3, or below 0.18 bar | no | — |
| ALM_LT201x_HH | LT201x > 91 % (+7.42) | 10 s | < 89 % | no | (The limiter has acted from 88 %) |
| ALM_AIT203x_HI | AIT203x > **0.5 NTU**, in service (step 0 or 1) | 60 s | < 0.45 NTU | no | A request after 5 min (trigger). v1's 0.3 NTU equalled the 20 NTU effluent (R14, C15). |
| ALM_XV21nx_FAIL (12) | §7.3 valve fault | 15 s (40 s for XV212 shutting) | RESET | yes | Step 10 |
| ALM_F201x_DRAIN | Step 3 not done in 480 s | 0 | RESET | yes | Step 10 |
| ALM_BW_FLOW_LO | FT204 < 70 m³/h, from 45 s after the XV212 command | 30 s | RESET | yes | Step 10 |
| ALM_B204_INLET_LO | PT206 < −35 mbar while running, after the start inhibit | 10 s | > −30 mbar or stopped | no | — |
| ALM_FILTERS_OUT | BASE = 0 | 0 | BASE > 0 | no | Intake stop (limit 0) |
| ALM_BW_HELD | A request held in steps 1–2 longer than `BW_HELD_H` (4 h) | 0 | step ≥ 3 | no | — |
| ALM_BW_ABORT_x | Filter x in step 10 | 0 | leaves step 10 | no | — |

**PLC-03**

| Alarm | Condition | Delay | Clears | Latch | Action |
|---|---|---|---|---|---|
| ALM_LT301_HI | LT301 > 90 % | 60 s | < 88 % | no | — |
| ALM_LT301_HH | LSHH301 | 2 s | switch clear and RESET | yes | (PLC-01 stops the intake by the hardwired copy) |
| ALM_LT301_LO | LT301 < 30 % | 60 s | > 32 % | no | — |
| ALM_CT_LOW | LT301 < 25 % | 60 s | > 27 % | no | — |
| ALM_LT301_LL_SW | LSLL301 | 1 s | switch clear and RESET | yes | Stop the high-lift pumps |
| ALM_AIT401_LO / _HI | AIT401 < 0.8 / > 4.5 mg/L | 60 s | 0.1 mg/L inside | no | — |
| ALM_AIT402_LO | AIT402 < 0.5 mg/L | 300 s | > 0.6 | no | — |
| ALM_AIT402_HI | AIT402 > 4.0 mg/L | 60 s | < 3.8 | no | — |
| ALM_AIT403_LO / _HI | pH < 6.5 / > 8.5 (WHO range) | 60 s | 0.1 inside | no | — |
| ALM_LT401_LO | LT401 < 15 % | 60 s | > 17 % | no | — |
| ALM_PT501_LO | PT501 < 3.5 bar | 30 s | > 3.7 | no | — |
| ALM_PT501_HI | PT501 > 5.0 bar | 15 s | < 4.8 | no | Alarm only (C15) |
| ALM_DISINFECTION_LOST | C-03-9 | 300 s | RESET with a P-401 available | yes | Stop the high-lift pumps |

Status tags are never alarms, and `ALM_ANY` excludes nothing that starts with `ALM_`.

---

## 8. Inter-PLC interface

### 8.1 Mechanism

- **Link parts.** Three placements of one part type, `ww.link`: **LINK-12**, **LINK-13** and **LINK-23**, with part
  ids `link12`, `link13`, `link23`. In each, side A is the lower-numbered PLC.
- **Channels.** Each link part has eight BOOL and eight REAL channels per direction, as tag params: `bAtoB1..8`,
  `bBtoA1..8`, `rAtoB1..8`, `rBtoA1..8`. Each channel has an `In` tag (the source PLC's `VAR_OUTPUT`) and an `Out`
  tag (the destination's `VAR_INPUT`). Unused channels are blank. The assignments are fixed in §8.2 and copied into
  `wwTags.json`.
- **Copying.** The part copies every channel every physics step. A value therefore crosses in one source scan plus
  one step, about 0.1 s. That stands in for a 100 ms PROFINET I-Device exchange or S7 PUT/GET [Assumed: the real
  link type].
- **Link loss.** `commsLoss` with `part: "link23"` drops one link. `outputs` and `inputs` (hold or off) say what the
  receiving inputs see.
- **One reader per TX tag** (v2.1). The runner applies a `commsLoss` fault's `outputs` side by tag name, to every part
  that reads the tag, not only the lost link part. A TX tag read by two links would therefore make a loss of one
  link stale the other. So every TX tag is read by exactly one link channel. A value two links carry has a copy per
  link, suffixed with the link (`_L12`, `_L13`, `_L23`), and the source PLC writes all its copies with the same
  value on every scan. `src/core/wwTags.test.ts` checks the rule.
- **Naming.**
  - The source PLC's output is `TX_<NAME>`.
  - The destination's input is `RX<src>_<NAME>`, for example `PLC03::RX02_BW_REQ`.
  - Heartbeats: each PLC publishes one heartbeat per link it is on, `TX_HB_L<nm>` (PLC-01: `TX_HB_L12`, `TX_HB_L13`;
    PLC-02: `TX_HB_L12`, `TX_HB_L23`; PLC-03: `TX_HB_L13`, `TX_HB_L23`), from one counter. The receiver's input stays
    `RX<src>_HB`.
- **The heartbeat** (C4, C12). Each `TX_HB_L<nm>` is an INT that counts **1, 2, … 9999, 1, …: +1 on every scan, never 0**. It
  travels on a REAL channel, which holds every integer up to 2²⁴ exactly in float32. The receiver compares it as an
  integer.

### 8.2 Exchanged signals

The initial value is both the source's `TX_` value before its first scan logic runs and the receiver's stored value
until the first fresh heartbeat. "If stale" is the value the receiver's logic uses while the link is stale (§8.3).

| Link | Channel | From → to | Source tag | Destination tag | Type | Initial | Meaning | If stale |
|---|---|---|---|---|---|---|---|---|
| 12 | rAtoB1 | 01 → 02 | TX_HB_L12 | PLC02::RX01_HB | INT on REAL | 0 | Heartbeat | — |
| 12 | rAtoB2 | 01 → 02 | TX_FT101 | PLC02::RX01_FT101 | REAL | 0 | Intake flow; confirms the flow limit before a wash | The confirmation is replaced by 180 s after the limit was asserted |
| 12 | rBtoA1 | 02 → 01 | PLC02::TX_HB_L12 | RX02_HB | INT on REAL | 0 | Heartbeat | — |
| 12 | rBtoA2 | 02 → 01 | PLC02::TX_FLOW_LIMIT | RX02_FLOW_LIMIT | REAL | 60 | Maximum intake flow the filters accept (§7.3 limiter) | 36: assume a filter may be out |
| 12 | bBtoA1 | 02 → 01 | PLC02::TX_BW_ACTIVE_L12 | RX02_BW_ACTIVE | BOOL | false | A filter is in wash steps 2–9; P-101's planned rotation waits (C12) | true: defer the rotation |
| 13 | rAtoB1 | 01 → 03 | TX_HB_L13 | PLC03::RX01_HB | INT on REAL | 0 | Heartbeat | — |
| 13 | rAtoB2 | 01 → 03 | TX_FLOW_LIMIT | PLC03::RX01_FLOW_LIMIT | REAL | 60 | PLC-01's effective limit (its fresh-or-fallback RX02_FLOW_LIMIT) | 36 |
| 13 | bAtoB1 | 01 → 03 | TX_INTAKE_RUN | PLC03::RX01_INTAKE_RUN | BOOL | true | An intake pump runs | true, with the level integrator held |
| 13 | rBtoA1 | 03 → 01 | PLC03::TX_HB_L13 | RX03_HB | INT on REAL | 0 | Heartbeat | — |
| 13 | rBtoA2 | 03 → 01 | PLC03::TX_PROD_SP | RX03_PROD_SP | REAL | `INIT_PROD_SP` (source), `INIT_FLOW_SP` (receiver) | Production flow setpoint, m³/h | The last fresh value for 10 min, then 45 m³/h |
| 13 | rBtoA3 | 03 → 01 | PLC03::TX_LT301 | RX03_LT301 | REAL | 75 | Clear-well level, for clearing `HW_HIGH` (C15) | Not used: only RESET clears `HW_HIGH` |
| 13 | bBtoA1 | 03 → 01 | PLC03::TX_DISINF_FAIL | RX03_DISINF_FAIL | BOOL | false | Disinfection has failed: works stop (C16) | The last fresh value |
| 23 | rAtoB1 | 02 → 03 | PLC02::TX_HB_L23 | PLC03::RX02_HB | INT on REAL | 0 | Heartbeat | — |
| 23 | bAtoB1 | 02 → 03 | PLC02::TX_BW_REQ | PLC03::RX02_BW_REQ | BOOL | false | A wash waits for the permit (HMI and dataset) | false |
| 23 | bAtoB2 | 02 → 03 | PLC02::TX_BW_ACTIVE_L23 | PLC03::RX02_BW_ACTIVE | BOOL | false | A filter is in steps 2–9; P-501's planned rotation waits | true: defer the rotation |
| 23 | rBtoA1 | 03 → 02 | PLC03::TX_HB_L23 | PLC02::RX03_HB | INT on REAL | 0 | Heartbeat | — |
| 23 | bBtoA1 | 03 → 02 | PLC03::TX_BW_PERMIT | PLC02::RX03_BW_PERMIT | BOOL | false | Normal permit (§3.6) | **false**: no new wash starts. A wash already past step 3 completes; LSLL301_HW protects P-203. |
| 23 | bBtoA2 | 03 → 02 | PLC03::TX_BW_PERMIT_URGENT | PLC02::RX03_BW_PERMIT_URGENT | BOOL | false | Urgent permit (§3.6) | false |

Every TX value updates on every scan of its source (100 ms). These hardwired signals do not depend on any link:
LSHH301_HW (→ PLC-01) and LSLL301_HW (→ PLC-02).

The step ranges are the same everywhere: `BW_ACTIVE` covers steps 2–9, and the filter limit covers steps 2–7, 10
and 11 (§7.3). v1 used 2–8, 2–7 and 2–6 in different places (C12).

### 8.3 Freshness and staleness (`LINK_RX`)

One `LINK_RX` instance per link end. On every scan:

1. **Fresh scan.** The scan is fresh when `RX<src>_HB` ≠ 0 **and** it differs from the value stored on the last
   fresh scan.
2. **Store only when fresh.** On a fresh scan, and only then, copy every RX value of that link into its stored set.
   Under `commsLoss off` the inputs read 0, and the heartbeat 0 is never fresh, so zeros are never stored. v1 stored
   them for 5 s and then held them (C4). Under `hold` the heartbeat freezes, so nothing new is stored.
3. **Stale** when no fresh scan has occurred for `LINK_STALE_S` = **1.0 s** (10 scans). That tolerates a missed
   copy between unsynchronised scans. The link is healthy again after **3 s** of continuous freshness.
4. **Selector.** The logic uses the stored value while the link is healthy, and the "If stale" value of §8.2 while
   it is stale. The fallback acts at once on going stale. `ALM_LINKnm` follows 5 s later (§7.8).
5. **Start.** For the first 10 s after the first scan, a link counts as healthy, with the stored initial values of
   §8.2 (grace).

- **Whole-network loss** (all three links):
  - PLC-01 runs at its fallbacks: a 36 m³/h limit, and production held then 45 m³/h, so 36.
  - PLC-02 starts no wash.
  - PLC-03 controls chlorine and pressure locally.
  - Overflow and dry-run protection remain on the hardwired switches.
- **A lost link never trips the works by itself.** Each PLC goes to its fallback, and alarms.

---

## 9. Layout

The hall is laid out in world metres. +X is downstream (west → east), +Y is up, and +Z is the front, the camera
side, where tag plates face. The building is OIP's built-in building, **4 × 3 sections: 40 × 30 m, an 11 m eave and a
portal roof** (`roofStyle` portal, 6°, ridge along x at z = 0), centred at (0, 0, 0), with no interior columns.

- **Why 11 m** (v2.1; v2 had 12 m). The highest fixed item is the mixer monorail beam at +10.8 (top about +11.1).
  The monorail must lift the M-103 drive (top about +9.3) clear of the bridge: hook about +10.1 plus the hoist's
  headroom. The roof sits higher where the beam is, at z = −4: the rafters' underside is at eave + 11 × tan 6° =
  eave + 1.16. But the building hangs a lamp and a fan in every 10 m cell, the fan's bottom 1.3 m under the purlins
  (`src/render/parts/building.ts` PORTAL_FAN_DROP), and the purlins sit 0.45 m on the rafters. The fan's bottom is
  therefore at eave + 0.31 at z = −4.
  - 11 m puts it at +11.3, above the beam.
  - 10 m would put it at +10.3, into the hoist's path.

  A lower monorail does not work: the drive must clear its bridge. A mobile gantry would have to stand on the
  +3.6 roof and reach +10, so it does not work either. 11 m is therefore the lowest eave that works; the
  building's lamps and fans cannot be switched off (scaffold.md).
- **Inside faces, measured from the building's wall modules** (`public/models/building/Wall_*.glb`, placed by
  `rebuildTiled` with their exterior face on the footprint edge):
  - **The cladding's inner face** is 0.017 m inside the footprint: **x = ±19.98, z = ±14.98**.
  - **The wall columns** stand on every 10 m grid line: x = −20, −10, 0, 10, 20 on the ±z walls, and z = −15, −5, 5,
    15 on the ±x walls. Each is 0.4 m wide (0.2 m each side of the line). Each projects **1.0 m inward**, to
    z = ±13.98 and x = ±18.98. Between +8 and +9 a bracket projects 2.43 m.
  - Nothing may stand within those column envelopes.
- **Doors.** The building cuts each door in the middle of a 10 m wall cell, so the doors stand at the cell centres
  (the rule cells are in `scene.json`). See the Doors row below.

These positions are the contract. `parts/_shared/wwLayout.js` exports them (§11). A change goes through the
coordinator, so the visuals, piping and instruments agents never move each other's equipment.

### 9.1 Plan (top view, x →, z ↓ toward the front)

```
 z=-15 ┌──────────────────────────────── back wall ─────────────────────────────────────┐
       │ [CP-01+VFD-101A/B,103+MCC-01]      [CP-02 + MCC-02]      [CP-03 + VFD-501A/B]    │  cabinets, fronts at z=-14.2
 z=-12 │ ══════════════ 2.5 m aisle ═══════════════════════════════════════════════════  │
 z=-11 │ ─────────────── pipe rack (top of steel +4.5 m, cable trays +3.2/+3.6) ─────────── │  x -18 .. +18
       │  RIO-01 (-12,1.4,-10.6)        stair ▲             RIO-03 (12,1.4,-10.6)        │
 z=-8  │  ( T-101 )   P-101A ▭          ┌─────────── T-301 clear-well 12×8 (roof +3.6) ─┐  P-501A ▭     │
       │  (-15,-6)    P-101B ▭          │  (T-103)    [F-201A] [F-201B]  gallery+RIO-02 │  P-501B ▭     │
 z=0   │                                └─────────────────────────────────────────────────┘  FT-502 PT-501 ═► main (x=20)
       │  [coag bund T-102/P-102]        B-204 ▭    P-203 ▭              [hypo bund T-401 P-401A/B] │
 z=+6  │                                                                                     │
 z=+9  │ ═══════════════════════ main walkway / camera side, 6 m ═══════════════════════════ │
 z=+15 └──────────── front wall (emergency exit) ──────────────────────────────────────────┘
        x=-20                                                                          x=+20
```

### 9.2 Equipment positions

The position is the centre of the footprint at its base; y is the base elevation. Footprints are x × z.

| Item | Position (x, y, z) | Footprint / size | Notes |
|---|---|---|---|
| T-101 raw tank | (−15.0, 0, −6.0) | Ø 3.0, h 3.2 | Raw inlet from the west wall at z = −6, XV-101 at (−17.2, 2.9, −6.0) |
| P-101A | (−10.5, 0, −7.2) | 1.6 × 0.7, plinth 0.2 | Suction from T-101's east nozzle, shaft along x |
| P-101B | (−10.5, 0, −4.8) | 1.6 × 0.7, plinth 0.2 | |
| Intake header, FT-101, PT-101, MX-102 | Riser at (−8.5, 0→8.3, −6.0) | DN100 | Vertical rising main up the clear-well's west face to the floc inlet; FT-101 at y 1.2, MX-102 at y 2.5–3.4, PT-101 at y 1.0 |
| T-102 IBC in bund | (−15.0, 0, 4.0) | bund 3.0 × 2.5 × 0.6 | Delivery from the west door |
| P-102 + FT-102 | (−13.3, 0.8, 4.0) | on the bund wall panel | Dosing line along the rack to MX-102's dosing quill |
| T-301 clear-well | (0.0, 0, −4.0) | 12.6 × 8.6 outside (walls 0.3), roof top +3.6 | x −6.3 … 6.3, z −8.3 … 0.3 |
| T-103 flocculator | (−4.0, 3.6, −4.0) | Ø 3.0, h 4.8 | Inlet at the base from the rising main; outlet weir at +8.1 into the influent channel; overflow at +8.25 to drain. Paddle-reel bridge and drive on top, drive top about +9.3 |
| Mixer monorail (R13) | beam at y +10.8, x −4.0 … −7.6, z −4.0 | 0.5 t SWL | Lifts the M-103 drive off the bridge and lowers it to the floor at x −7.6 (between the clear-well and the intake pumps) |
| Influent channel and splitter box | (−1.6, 7.3, −4.0) | 1.0 × 2.0 | Weirs at +7.7 to each filter |
| Outlet weir box (filtered water) | (−1.6, 3.6, −7.2) | 1.0 × 1.0, top +5.6 | Crest +5.2; drops into compartment 1 at z −7.2 through the roof; the hypochlorite dose point (§3.6) |
| Filter-to-waste weir box | (−1.6, 3.6, −2.9) | 0.8 × 0.8, top +5.6 | Crest +5.2; to drain (R11) |
| F-201A | (0.6, 3.6, −5.0) | 2.5 × 2.0, h 4.2 | Troughs along x |
| F-201B | (3.6, 3.6, −5.0) | 2.5 × 2.0, h 4.2 | 0.5 m between the boxes |
| Filter pipe gallery (valves XV-210..215A/B) | z −3.6 … −2.4 on the roof, x −0.6 … 4.8 | | Valves at y 3.9–5.5. The full-bore filtered-water header runs along it at y 4.2, then turns back at x −1.0 to the outlet weir box (R12). |
| FT-301 | in the filtered-water header, (0.0, 4.2, −3.0) | DN150 | Full bore: the header lies below the +5.2 weir crest (R12) |
| Roof walkway | z −2.2 … −0.6 on the roof, handrail at +4.7 | 1.6 m | Over the gallery front |
| Filter top platform | +7.8 over the filters, z −6.3 … −3.7, x −0.8 … 6.0 | grating, handrail +8.9 | Lights at ≥ +10.5 |
| Stair, roof to filter platform (R13) | x 4.9 … 6.0, from the roof walkway to the platform's east end | 1.0 m clear width, two flights of 2.1 m with a landing at +5.7, 38° | ISO 14122-3 [Verify: pitch limits]; W3 details it |
| Stair to the roof | x 6.8 … 8.0, z −1.0 … +4.0, rising to +3.6 | 1.2 m wide | Pitch about 36° (3.6 m over 5.0 m) |
| Clear-well compartments and sump | inside x −6.0 … 6.0; compartment k at z −8.0 + 1.6(k−1) … −8.0 + 1.6k | baffle walls 0.2 m, structural, up to the roof | Compartment 1 at the back, 5 at the front; serpentine openings at alternate ends; sump inside x 4.5 … 6.0, z −1.5 … 0.0, floor −1.0 (R12) |
| P-203 backwash pump | (5.2, 0, 2.0) | 1.6 × 0.7 | Suction from the compartment-5 sump through the front wall (z = 0.3) at x 5.2, y 0.15; riser to the roof gallery at x 4.6 |
| B-204 blower in acoustic hood | (−2.5, 0, 2.2) | 1.8 × 1.3 × 1.6 h | Inlet filter on the hood's west face; air main up to the gallery |
| P-501A | (9.5, 0, −6.6) | 2.0 × 0.8, plinth 0.25 | Suction from the compartment-5 sump through the east wall (x = 6.3) at y 0.15, **z −1.1** (§3.6). P-501B's leaves at **z −0.4**. Both suction lines run north to the pumps in a covered floor trench along the clear-well's east wall (x 6.4 … 7.2; it passes under the foot of the roof stair), so the 2.2 m gap between the clear-well and the skid stays walkable [Assumed: trench] |
| P-501B | (9.5, 0, −4.0) | 2.0 × 0.8, plinth 0.25 | |
| Outgoing main, FT-502, PT-501, NRVs | x 11.5 … 20, y 1.0, z −5.6 | DN150 | Leaves through the east wall at z = −5.6. v2's z −5.3 grazed the wall column at z −5 ± 0.2. |
| AIT-402/403 sample panel | (13.0, 0, −2.0) | 1.0 × 0.4 wall panel | Fed from the outgoing main |
| T-401 hypochlorite tank in bund | (14.0, 0, 6.0) | Ø 0.8, h 1.0; bund 2.5 × 2.0 | Dock door on the east wall at z = 10 |
| P-401A/B + panel | (12.4, 0.8, 5.4) / (12.4, 0.8, 6.6) | on the bund wall | Dosing line to the clear-well inlet on the roof |
| AIT-401 sample panel | on the roof, (−0.4, 3.6, −7.6) | 0.8 × 0.4 | Samples compartment 1 after the drop |
| CP-01 + VFD-101A/B + VFD-103 + MCC-01 | front face at z = −14.2 (0.6 deep, back at −14.8), x −17.0 … −12.0 | line-up 5.0 m (PLC 1.2, 3 VFDs 0.6 each, MCC 2.0) | HMI-01 on the PLC door |
| CP-02 + MCC-02 | front at z = −14.2, x 0.5 … 4.5 (v2's −2.0 … 2.0 stood in the wall column at x 0) | PLC 1.2, MCC 2.8 (P-203, B-204 starters) | HMI-02 on the PLC door |
| CP-03 + VFD-501A/B | front at z = −14.2, x 12.0 … 16.0 | PLC 1.2, 2 VFDs 0.8 each, MCC 1.2 | HMI-03 on the PLC door |
| RIO-01 | (−12.0, 1.4, −10.6), on a rack post | 0.6 × 0.6 box | |
| RIO-02 | on the roof gallery rail, (4.9, 5.0, −2.4) | 0.6 × 0.6 | |
| RIO-03 | (12.0, 1.4, −10.6), on a rack post | 0.6 × 0.6 | |
| Pipe rack | z −11.0, x −18 … 18, posts every 6 m | steel top +4.5 | Cable ladders: instrument +3.2, power +3.6 |
| LINK-12/13/23 parts | Inside the cabinets: CP-01 (link12), CP-03 (link13, link23) | no geometry beyond a small network switch | |
| Overflow routes (R18) | T-103 (+8.25), each filter (+7.5) and T-301 (+3.0) overflow to the works drain; T-101's (+3.0) too | | W4 draws each route and lists it in `docs/wtp3/piping.md` |
| Doors (at the cell centres, v2.1) | Personnel: back wall, x = 5, z = −15. West dock door: x = −20, z = 0 (coagulant delivery). East dock door: x = 20, z = 10 (hypochlorite delivery). Emergency exit: front wall, x = −5, z = 15. | | |

### 9.3 Walkways and clearances

- Main walkway: z 9 … 15 (6 m).
- Cabinet aisle: z −14.2 … −11.6 (2.6 m). IEC 61439 / national wiring rules ask for ≥ 1 m in front of panels plus
  the door swing [Verify].
- Between the intake pumps and the clear-well: x −9.6 … −6.3 (3.3 m).
- Between the clear-well and the P-501 skid: x 6.3 … 8.5 (2.2 m).
- Around every vessel: ≥ 1.5 m.
- No pipe crosses a walkway below 2.2 m.
- Chemical bunds: 110 % of the tank volume (UK Oil Storage Regulations practice) [Verify], with the two chemicals at
  opposite ends of the hall (alum and hypochlorite kept apart).

---

## 10. Scenarios

### 10.1 Common rules

- **Files and timing.**
  - Each scenario is `tests/<name>.test.json`, plus a `tests/<name>.rules.json` where a check is dataset-shaped.
  - Rules start at t ≥ 1 s.
  - Instrument and process faults start at ≥ 600 s, except a stated start-condition fault.
  - Wear enables have no `until` unless the row says so.
- **Start state.** Each spec sets the `SIM_` and `INIT_` inputs of its family (§7.6) at `"at": 0`. A spec of the
  default family sets none.
- **Tag names.** Use the full tag (`PLC02::DPT202A`). Compare a transmitter with its truth only with a tolerance
  (§2.2).
- **Alarms.** "No alarm" means `ALM_ANY == false` on the three PLCs, `PLC02::ALM_ANY` and `PLC03::ALM_ANY` included.
  An expected alarm is checked by name; the `ALM_ANY` check then excludes that PLC, and the PLC's other alarms are
  listed as false.
- **Every fault needs a recovery check** (docs/project-tests.md): after `until`, or after RESET, the plant returns to
  normal.
- **Tolerances** (C21). Each band in a check is 3σ of the windowed mean, plus half the instrument's calibration
  accuracy, plus a model margin. W5 writes the derivation of each band into `docs/wtp3/scenarios.md` before the spec
  is merged. The bands below are the contract's starting values; a tighter derived band may replace one, and a wider
  one goes to the coordinator.
- **Ownership.** The tests workstream writes the specs. The values here are the contract. A tests agent that finds one
  physically impossible reports it rather than loosening it silently (the F lesson on P7).

### 10.2 List

The **Checks and rules** column lists the key checks only; the tests agent adds the obvious ones. Abbreviations:
`always[a,b]` is an always-check over the window a–b s, `ev[a,b]` an eventually-check, and `@t` a check at time t.

**Normal operation**

| Name | Duration | Stimulus | Checks and rules |
|---|---|---|---|
| startup | 1800 s | none | @600: FT101 within D(0) ± 10 % (29.0–35.4), PLC03::PT501 3.8–4.2, PLC03::AIT402 0.8–1.3; always[60,1800]: every `ALM_ANY` false; TRUTH_CT ≥ 15 always; filter levels within 0.05 m of their t = 0 values at 600 s (C1) |
| normal-24h-5ntu | 86400 | SIM_RAW_TURBIDITY 5 | always[3600,…]: PLC03::LT301 30–85; LT101 35–90; FT101 ≤ 63.6 (v2.3: 60 × 1.05, §7.1's handover allowance, + 0.54 3σ noise), and ≤ 61 on ≥ 99.95 % of rows (`fractionOfTime`); TRUTH_CT ≥ 15; every TRUTH_*_OVERFLOW = 0; every `ALM_ANY` false. Rules: P101x_SPEED_SP < 95 on ≥ 95 % of rows (`fractionOfTime`); `massBalance` per vessel and for the works (m³/h, m³); `order`: each BW_STEP_x = 3 is preceded by RX03_BW_PERMIT or RX03_BW_PERMIT_URGENT true; ≥ 1 wash of each filter (`countStarts` BW_STEP_x == 3, min 1); never both out (`whileThen` BW_STEP_A ∈ 3..7 → BW_STEP_B ∈ {0,1}); at least two planned changeovers per pair (`countStarts` P101_ROTATING, min 2); no `ALM_*_CHANGEOVER`. |
| normal-24h-10ntu | 86400 | SIM_RAW_TURBIDITY 10 | As above; `countStarts` of washes 3–5 |
| normal-24h-cold | 86400 | SIM_WATER_TEMP 5 (cold family) | As 5 NTU; TRUTH_FLOC_G 40–47; more washes than at 15 °C (`countStarts` ≥ 3) |
| turbidity-event | 43200 | SIM_RAW_TURBIDITY 5 → 20 at 3600, back to 5 at 25200 | ALM_AIT101_HH false; P102_SPEED_SP rises with AIT101 within 60 s; more washes during the event (`countStarts` in [3600, 28800] ≥ 2); TRUTH_CT ≥ 15 always; **ALM_AIT203x_HI false** (effluent 0.30 NTU < 0.5); every filter-to-waste ends before FTW_MAX (the relative end, §3.4); ALM_LT301_LO and ALM_CT_LOW allowed only in [3600, 36000] (R14, C15) |
| turbidity-stop | 7200 | SIM_RAW_TURBIDITY 40 at 600, 5 at 3000 | ev[1200,1300] ALM_AIT101_HH; P101A_RUN false within 5 s of it; restart ev[3600,4200]; no TRUTH_*_OVERFLOW |
| demand-high | 86400 | SIM_DEMAND_SCALE 1.15 (× 1.15 family) | PLC03::PT501 3.8–4.2 on ≥ 99 % of rows; LT301 ≥ 32 % after 3600 s; TRUTH_CT ≥ 15 always; every `ALM_ANY` false; production at 60 for ≥ 50 % of rows (`fractionOfTime`) (R6: 37–80 % in the balance) |
| shortage-dirty-filter | 64800 (v2.3) | 10 NTU, SIM_WATER_TEMP 5, SIM_DEMAND_SCALE 1.3 (× 1.3 family), SIM_DEPOSIT_A0 0.97, SIM_DEPOSIT_B0 0.90, with the matching INIT_BW_RUN_H | Beyond capacity (§3.5). No TRUTH_F201x_OVERFLOW ever (the limiter holds the filters); PLC02::FILTER_LIMITING true at some time; ALM_LT301_LO and ALM_CT_LOW expected; when LSLL301 trips, both P-501 stop within 2 s and P-203 never runs with LSLL301_HW true; LT101 never overflows. It proves the plant signals a real shortage and protects its machines. v2.3: the × 1.3 demand starts at the night trough (41.8 m³/h) and passes the 60 m³/h capacity only from about 27100 s (§3.8: D > 60 for t in 27100–68000 s, peak 76 m³/h at 47520 s), so the clear-well is still at 33 % at 43200 s; 64800 s covers the peak. The alarms are false before 27000 s. |

**Degradation** (§5.2 model: the enable is an `equipmentFault` step at 600 s; the life is in running hours; run
86400 s unless noted)

| Name | Wear set-up | Checks and rules (signature, from §5.1; crossing times from the running hours) |
|---|---|---|
| p101a-bearing | SIM_P101A_BEARING; LIFE_H 12; ROTATE_H 1000 so A stays duty | Rules: `risesAcross` P101A_VIB_HF at 10800, 21600, 32400 (window 600); the first crossing of 1.0 g by P101A_VIB_HF precedes the first crossing of 4.0 mm/s by P101A_VIB_VEL (`order`); P101A_TBRG rises only after TRUTH_P101A_BEARING ≥ 0.5; FT101 within ±3 % of the pre-fault mean up to the trip. TRUTH_P101A_HEALTH goes 0 → 1 → 2 (`order`). Checks: ev ALM_P101A_HF_HI in [15500, 20500]; ev ALM_P101A_VIB_HI in [26000, 31500]; ev ALM_P101A_TRIP in [35500, 37200] (v2.3: w 0.81–0.84, the trip's wear at the 88–92 % speed the duty runs at by then; [37000, 42000] is w 0.85–0.95 at sRef 80 %, §5.1), then P101_DUTY_IS_A false within 5 s, FT101 recovers within 120 s, P101A_CM_HOLD true. |
| p101a-wear-replace | As p101a-bearing, then at 45000 SIM_P101A_MAINT 1 until 48600, with P101A_MAINT true over the same window; ROTATE_H 2 from 48600; run 64800 | TRUTH_P101A_HEALTH = 4 in the window, then 0; TRUTH_P101A_BEARING = 0 after 48600; P101A_CM_HOLD false after 48600; A back in rotation (P101_DUTY_IS_A true again by 57000); TRUTH_P101A_REPLACED pulses once (C19) |
| p101b-bearing | SIM_P101B_BEARING; LIFE_H 12; ROTATE_H 2; run 172800 | Wear grows only while B runs: TRUTH_P101B_BEARING is flat while P101_DUTY_IS_A (`whileThen` on a differenced column, or `withinAcross` at A-duty windows); the signature appears only while B is duty; TRUTH_P101B_RUNH ≈ half the elapsed time ± 10 % at the end of B's second duty run (v2.3: 4.0 h at 28800 s for P-101, 26400 s for P-501 with its 1/3 stagger). Only until B's first condition alarm: §7.1 then blocks the planned rotation, so the worn duty runs on to its trip (P-101B: HF_HI 38501 s, trip 56762 s; RUNH 9.77 h at 57000 s) |
| p203-bearing | SIM_P203_BEARING; LIFE_H 3; RUN_MAX_H 4, BW_GAP_H 1, BW_OWN_GAP_H 2; run 172800 | **Wash-only:** about 12 washes a day, so 18 washes reach w 1. Signature rows only while PLC02::P203_RUNNING. `risesAcrossStarts` P203_VIB_HF anchored on P203_RUNNING, offset 300 s (window 60); TRUTH_P203_RUL_H falls only while P-203 runs. If P-203 trips on vibration, the filter goes to step 10 (ALM_BW_ABORT_x), and no wash runs after that until P203_MAINT (R15). |
| p501a-bearing, p501b-bearing | SIM_P501x_BEARING; as p101a (b: ROTATE_H 2, run 172800) | As p101a; PT501 > 2.8 through the trip changeover and back in 3.8–4.2 within 60 s, as p501a-trip (v2.3: a trip stops A at once, so the outlet decays for the VFD ramp of B whatever caused the trip; 3.43 bar was measured at 88 % speed), and 3.5–4.5 outside the trip gap |
| b204-bearing | SIM_B204_BEARING; LIFE_H 1; wash-only as p203-bearing | Signature only while PLC02::B204_RUNNING; `risesAcrossStarts` B204_VIB_HF on B204_RUNNING, offset 120 s. TBRG is not in the ordering (R15). |
| m103-gearbox | SIM_M103_GEARBOX; LIFE_H 12 | M103_VIB_GMF rises (`risesAcross`); ev ALM_M103_GMF_HI after w 0.5; M103_CUR rises 6–12 % by w 1 at 67 % speed; TRUTH_FLOC_G unchanged (± 2 %) until w 0.9 |
| p102-diaphragm | SIM_P102_DIAPHRAGM; LIFE_H 6; run 18000 | Up to 10800 s (w = 0.47 there, before the works stop): P102_SPEED_SP on the flow-paced law (v2.4: `DOSE_SP × FT101 / 32`, 0.3125 × FT101 at 5 NTU, within 3 % for AIT101's 2 % calibration and 3σ noise; the stroke is not held at its pre-fault value, since it follows FT101 and the morning demand moves it 4–6 % on the fault-free day too); FT102 falls ≥ 35 % (`fallsBetween` 1200 → 10800); ALM_P102_DOSE_LO true by w 0.3; PLC02::AIT203A rises after FT102 falls (`order`). Then ALM_COAG_FAIL by about 12500 s (FT102 < 50 % for 15 min), and the intake stops within 5 s: a works stop. |
| p401a-diaphragm | SIM_P401A_DIAPHRAGM; LIFE_H 6; ROTATE_H 1000 | P401A_SPEED_SP rises ≥ 30 % while AIT401 stays within CL_IN_SP ± 0.3 to w 0.5; ALM_AIT401_LO only after the stroke saturates (v2.4: at the trim's +1.0 clamp of §7.4, 2 r₀ × FT301 ≈ 1.35 × FT301, about 45–49 % here; 100 % stroke needs FT301 ≥ 74 m³/h and is never reached) |
| f201a-fouling | SIM_F201A_FOULING; LIFE_H 48 (in service); wash-only as p203-bearing | `risesAcrossStarts` DPT202A anchored on BW_STEP_A leaving 9, offset 3000 s (window 60); `withinAcrossStarts` DPT202B on BW_STEP_B, ±5 % |
| b204-filter | SIM_B204_FILTER; LIFE_H 1; wash-only | While running: PT206 falls wash to wash (`risesAcrossStarts` on −PT206, or `fallsBetween` across anchors); B204_CUR rises; PT205 within ±2 %; ev ALM_B204_INLET_LO |

**Confounders** (C19). Each must leave the health labels at what is true.

| Name | Stimulus | Checks |
|---|---|---|
| p101b-vibdrift-healthy | sensorDrift P101B_VIB_VEL +1·10⁻⁴ mm/s per s on a healthy machine, 600–43200; ROTATE_H 2 | TRUTH_P101B_HEALTH = 0 always; P101B_VIB_VEL__true flat; ALM_P101B_VIB_HI is allowed (the instrument is fooled; that is the signature) |
| p203-tbrg-stuck | sensorStuck PLC02::P203_TBRG at 40 °C, 600–86400; RUN_MAX_H 4 | No ALM_P203_TBRG_HI; TRUTH_P203_HEALTH = 0; the washes run normally |
| p501a-cur-drift | sensorDrift PLC03::P501A_CUR +5·10⁻⁵ A/s, 600–43200 | No trip, no changeover on CUR; TRUTH_P501A_HEALTH = 0 |
| p501a-wear-b-noise | SIM_P501A_BEARING (LIFE_H 12, ROTATE_H 2) together with sensorNoise PLC03::P501B_VIB_HF σ 0.2 g, 600–86400 | TRUTH_P501B_HEALTH = 0 always; A's labels as p501a-bearing |
| p101a-wear-turbidity | SIM_P101A_BEARING (LIFE_H 24) with SIM_RAW_TURBIDITY 5 → 15 at 21600, back at 43200 | The bearing signature is unchanged by the event: P101A_VIB_HF tracks TRUTH_P101A_BEARING (`fractionOfTime` of a rule pair), and the washes rise during the event |
| p101a-cavitation | v2.2: SIM_XV101_STUCK at a time when XV-101 is shut, **with sensorStuck LT101 over the same window**, so T-101 drains through the air point while the PLC cannot see it (by §3.2's design the 25 % stop otherwise acts before any air is drawn); both removed and RESET 3600 s later; run 10800 | TRUTH_P101A_AIR > 0.3; P101A_VIB_VEL rises with no wear (TRUTH_P101A_BEARING = 0, HEALTH = 0); FT101 falls (the magmeter reads low in two-phase flow); ALM_P101_NOFLOW trips P-101A and changes over; P-101B also runs dry and trips on its vibration (dry running) before its no-flow is judged, giving ALM_P101_BOTH_FAILED and a works stop; after RESET T-101 refills and the intake restarts above 30 %. INT's trial (faults 600–4200 s): air 0.3 at 2074 s, NOFLOW at 2084 s, B's trip at 2112 s, restart at about 4400 s |

**Instrument faults** (from 600 s, until 3600 s unless noted, run 7200 s, RESET at until + 60). A fault whose effect
runs through a slow part of the plant gets a window sized to it: the clear-well's residence time is 4.5 h and a filter
run is 22 h.

| Name | Fault | Checks |
|---|---|---|
| lt301-disconnect | sensorDisconnect PLC03::LT301 (0–100) | ALM_LT301_FAULT within 3 s; TX_PROD_SP held for 600 s at its value on the last good scan (v2.4: judged from the first bad row; the row before moves with the PI on LT301's noise), then 45; the permits go false; no TRUTH_T301_OVERFLOW; recovery after RESET |
| pt501-stuck | sensorStuck PLC03::PT501 at 4.0, 600–21600, run 25200 | The speed holds; the true pressure (PLC03::PT501__true) drifts with demand within 3–5 bar; no trip |
| ait402-drift | sensorDrift PLC03::AIT402 +1·10⁻⁵ mg/L/s, 600–43200, run 50400 | The analyser is fooled (TRUTH_CL_FINAL ≤ AIT402 − 0.25 on [28800, 43200]); the controller is fooled: CL_IN_SP falls 15–50 % from 3600 to 42900 s (−8.3 % on the fault-free day) and is ≤ 1.62 at 43100 s (the fault-free 1.75 less the drift's proportional part 0.13); ALM_AIT402_HI never; recovery. v2.3: "TRUTH_CL_FINAL below 0.8 after 28800 s" cannot happen with §7.4's outer loop (Kp 0.3, Ti 4 h, plant gain 0.53: a closed-loop time constant of about 25 h) and §3.8's demand, whose daytime rise alone lifts the final residual 1.0 → 1.28 mg/L at a fixed inlet: the drifted run ends at 1.17 mg/L against the fault-free 1.28 |
| ft101-noise | sensorNoise FT101 σ 3 m³/h | The duty speed's standard deviation stays < 3 % (`stdev` P101A_SPEED_SP over [900, 3600], max 3); no NOFLOW trip |
| dpt202a-drift | sensorDrift PLC02::DPT202A +2·10⁻⁶ bar/s, 600–86400, run 86400 | C21: a positive drift makes DPT read high, so **A's first wash comes earlier than in normal-24h-5ntu** (on DPT, by 1–3 h). Once the offset exceeds about 0.14 bar (≈ 70000 s), the post-wash plausibility check latches ALM_DPT202A_FAULT, and from then on the level and run-time triggers take over. Never two washes of A within 4 h. |
| ait101-disconnect | sensorDisconnect AIT101 (0–100) | ALM_AIT101_FAULT; P102_SPEED_SP flow-paced at the last good dose (within ±5 %); no works stop |
| lt101-disconnect | sensorDisconnect LT101 (0–100) | XV101 closes within 5 s; the intake stops; no TRUTH_T101_OVERFLOW |
| ft301-stuck | sensorStuck PLC03::FT301, 600–14400, run 18000 | The chlorine trim compensates within 30 min; AIT402 within 0.5–1.5 |
| p501a-vib-disconnect | sensorDisconnect PLC03::P501A_VIB_VEL (0–20) | ALM_P501A_CM_FAULT; **no** trip and no changeover |
| p203-cur-start | none: a normal wash forced by BW_FORCE_A at 900 | No ALM_P203_CM_FAULT and no ALM_B204_CM_FAULT across the DOL starts (R3) |

**Duty/standby**

| Name | Stimulus | Checks |
|---|---|---|
| rotation-planned | `ROTATE_H` 1 on PLC-01 and PLC-03 (inputs at 0); 4 h | With the stagger: P-401 changes duty at 20 min, P-501 at 40 min, P-101 at 60 min (each ± 2 min), then every 60 min. During each handover both machines run for `CHANGEOVER_S` + 2 s ± 2 s. FT101 within ±10 % of FLOW_SP and PT501 within ±0.3 bar of 4.0 through each changeover. No ALM_*_CHANGEOVER. |
| p101a-trip | equipmentFault SIM_P101A_TRIP step at 1800 | ALM_P101A_TRIP; P101B_RUNNING within 5 s; FT101 back within ±5 % in 120 s; RESET at 3600 clears it; A becomes standby |
| p501a-trip | SIM_P501A_TRIP at 1800, until 3590 | **PT501 > 2.8 always** (C21: the outlet decays toward 1.5 bar with τ 30 s over a gap of about 13–15 s, to 3.0–3.1 bar, less calibration and noise); P501B_RUNNING within 5 s; PT501 back to 3.8–4.2 within 60 s |
| p401a-trip | SIM_P401A_TRIP at 1800 | P401B takes over within 5 s; AIT401 > 1.0 always |
| both-intake-failed | SIM_P101A_TRIP at 1800, SIM_P101B_TRIP at 1900; **run 23400** (C22) | ALM_P101_BOTH_FAILED; XV101 closes after 60 s; LT301 falls; ev[15000, 18500] ALM_CT_LOW (25 % at about 17400 s); LSLL301 at about 21400 s stops the high-lift pumps; no overflow |
| both-p401-failed | SIM_P401A_TRIP at 1800, SIM_P401B_TRIP at 1900; run 28800 | ALM_P401_BOTH_FAILED; RX03_DISINF_FAIL true on PLC-01 and the intake stops within 5 s; the high-lift pumps keep supplying while AIT402 ≥ 0.3; ALM_DISINFECTION_LOST when it is not (C16) |
| p101-noflow-process | sensorStuck FT101 at 0 from 1800 to 5400, RESET at 5460: to the PLC, both pumps show no flow, as with a blocked main | The first no-flow (A) changes over and trips A; the second (B, within 10 min) raises ALM_P101_LOWFLOW, latches no trip on P-101B and stops the intake (C16); recovery after RESET |

**Links**

| Name | Stimulus | Checks |
|---|---|---|
| link-interface | Test `inputs` drive each `TX_` source tag in turn. A test input on a PLC output wins over the program for what the parts read; probed: an input on `PLC03::BW_PERMIT` reached `PLC02::CW_ROOM` through the link part. | Each `RX` tag in §8.2 takes the driven value within 0.5 s (`at` checks after each input). This covers G3. |
| link23-loss-bw | commsLoss link23 (inputs hold) from 3600 to 7200; `PLC02::BW_FORCE_A` at 3700 (C8) | ALM_LINK23 on both ends within 7 s; no BW_STEP_A ≥ 2 in [3600, 7200]; ALM_BW_HELD not raised; the wash starts within 300 s after the link returns |
| link13-loss | commsLoss link13 (off) 3600–7200 | ALM_LINK13; FLOW_SP holds its last fresh value (not 0 and not 30) for 600 s, then 45, clamped by the limit; LT301 within 30–90 %; recovery |
| link12-loss | commsLoss link12 (hold) 3600–7200 | RX02_FLOW_LIMIT treated as 36: FT101 ≤ 38 after 60 s; no intake trip |
| link12-off | commsLoss link12 (off) 3600–3700 | The intake never stops (the zeros are never stored, C4); FT101 ≤ 38 after 60 s |
| network-loss | commsLoss on all three links 3600–7200 | All link alarms; the works keeps supplying: PT501 3.8–4.2; no overflow, no dry run |

**Backwash coordination**

| Name | Stimulus | Checks |
|---|---|---|
| backwash-alternate | SIM_DEPOSIT_A0 0.97, SIM_DEPOSIT_B0 0.60 (R2, C6), the matching INIT_BW_RUN_H; BW_FORCE_A and BW_FORCE_B at 600; 21600 s | A goes first (higher DPT); B waits (`whileThen` BW_STEP_A ∈ 2..9 → BW_STEP_B ∈ {0,1}); B starts ≥ 2 h after A ends; FT101 ≤ 38 in steps 4–7 of each wash; each sequence runs 1, 2, 3, 4, 5, 6, 7, 8, 9, 0 (v2.4: steps 1 and 2 pass in one scan each when the flow is already under 38 m³/h, so the spec checks them at full rate and the 1 Hz rules check 3 … 9, 0 with no step skipped and the step-3 entry with the flow confirmed and the permit); no TRUTH_F201x_OVERFLOW |
| backwash-dirty-companion | SIM_DEPOSIT_A0 0.97, SIM_DEPOSIT_B0 0.95, SIM_DEMAND_SCALE 1.6 (× 1.6 family); BW_FORCE_A at 600; 7200 s | The R2 test: the companion stays below +7.5 (LT201B < 92.9 %, and TRUTH_F201B_OVERFLOW = 0) through the whole wash; FILTER_LIMITING true; FT101 falls below 36 while the limiter acts (balance: a peak of +7.33 m and a minimum production of 28 m³/h) |
| backwash-permit-held | SIM_T301_0 40 %; INIT_PROD_SP and INIT_FLOW_SP 60, INIT_P101_SPEED 91 (the PI would ask for 60 at once); BW_FORCE_A at 600; 10800 s | TX_BW_PERMIT false while LT301 < 45; BW_STEP_A ≤ 1 until the permit rises (at about 47 %, after about 59 min: v2.3, the 20.2 m³ of the clear-well plus the 7.5 m³ the two filters store as their levels rise to the 60 m³/h equilibrium, at 60 − 32 = 28 m³/h; the permit in [3300, 3800] s); the wash starts within 300 s of the permit; no flow limit while waiting in step 1 (FT101 > 38 then) (C5) |
| backwash-valve-stuck | SIM_XV212A_STUCK (shut) from 900; BW_FORCE_A at 900 | ALM_XV212A_FAIL within 20 s of the XV212A command; **ALM_BW_FLOW_LO stays false** (C7); filter A in step 10 until RESET; the flow limit stays 36 while A is out; B keeps producing; after RESET (with the stuck removed) A runs filter-to-waste and returns |
| backwash-cw-lowlow | Start conditions: SIM_T301_0 16 %, SIM_DEMAND_SCALE 1.6 (× 1.6 family); **a start-condition fault**: sensorStuck PLC03::LT301 at 60 % from 1 s to 3600 s (so the permit is given while the real level is low; C9); BW_FORCE_A at 600; commsLoss link23 (hold) from 900; 3600 s | The water wash starts at about 1190 s. The real level reaches LSLL (10 %) about 8 min into the wash (it falls at about 107 m³/h). P-203 stops by LSLL301_HW within 1 s, with link 23 lost; the filter goes to step 7 with BW_REQ_A kept; no ALM_DPT202A_FAULT afterwards. |

**Acceptance** (the v2-style mix, 7200 s)

- 0–600 s: normal.
- 600 s: LT101 disconnect. XV101 shuts within 5 s; no overflow.
- 660 s: restore and RESET.
- 900 s: P-101A bearing wear with W0 0.3 and LIFE_H 0.5. ALM_P101A_HF_HI and then ALM_P101A_VIB_HI eventually. v2.3: W0 is the wear at step 0 (§5.2), so v2.2's W0 0.5 put P-101A past its 0.40 HF crossing from t = 0 and raised ALM_P101A_HF_HI at 90 s, against "0–600 s: normal". With W0 0.3 the wear runs w = 0.3 + 0.7 (t − 900)/1800 (§5.2: the path goes from W0 to 1 over LIFE_H), HF_HI comes at about 1340 s and VIB_HI at about 1940 s (at P-101's 72–76 % speed), and P-101A trips at about 2600 s.
- 2400 s: link23 loss for 600 s.
- 3600 s: SIM_P501A_TRIP.

The CSV at 1 Hz carries the labels and the TRUTH_ columns.

### 10.3 Example specs, in the repository's style

```jsonc
// tests/p501a-trip.test.json
{
  "name": "P-501A trips: P-501B takes over within 5 s and the outlet pressure recovers",
  "duration": 5400,
  "inputs": [ { "at": 3600, "tag": "PLC03::RESET", "value": true }, { "at": 3601, "tag": "PLC03::RESET", "value": false } ],
  "faults": [ { "at": 1800, "until": 3590, "kind": "equipmentFault", "tag": "SIM_P501A_TRIP", "from": 1, "to": 1, "rampSeconds": 0.001 } ],
  "checks": [
    { "always": true, "from": 600, "until": 1799, "tag": "PLC03::P501_DUTY_IS_A", "equals": true },
    { "eventually": true, "from": 1800, "until": 1805, "tag": "PLC03::P501B_RUNNING", "equals": true },
    { "eventually": true, "from": 1800, "until": 1805, "tag": "PLC03::ALM_P501A_TRIP", "equals": true },
    { "always": true, "from": 1800, "tag": "PLC03::PT501", "min": 2.8 },
    { "always": true, "from": 1860, "tag": "PLC03::PT501", "min": 3.8, "max": 4.2 },
    { "always": true, "from": 3610, "tag": "PLC03::ALM_P501A_TRIP", "equals": false }
  ]
}
```

```jsonc
// tests/demand-high.test.json (start state of the × 1.15 family, §7.6)
{
  "name": "Demand x1.15: pressure held, clear-well above 32 %, CT kept, no alarm",
  "duration": 86400,
  "inputs": [
    { "at": 0, "tag": "SIM_DEMAND_SCALE", "value": 1.15 },
    { "at": 0, "tag": "INIT_FLOW_SP", "value": 37.0 },
    { "at": 0, "tag": "INIT_P101_SPEED", "value": 76.3 },
    { "at": 0, "tag": "PLC03::INIT_PROD_SP", "value": 37.0 },
    { "at": 0, "tag": "PLC03::INIT_P501_SPEED", "value": 84.2 },
    { "at": 0, "tag": "PLC03::INIT_CL_IN_SP", "value": 1.76 }
  ],
  "checks": [
    { "always": true, "from": 3600, "tag": "PLC03::LT301", "min": 32 },
    { "always": true, "from": 60, "tag": "TRUTH_CT", "min": 15 },
    { "always": true, "from": 60, "tag": "PLC03::ALM_ANY", "equals": false }
  ]
}
```

```jsonc
// tests/link23-loss-bw.rules.json
{ "rules": [
  { "name": "no backwash leaves the wait while link 23 is down", "kind": "whileThen", "from": 3610, "to": 7200,
    "when": { "tag": "PLC02::ALM_LINK23", "op": "==", "value": true },
    "then": { "tag": "PLC02::BW_STEP_A", "op": "<=", "value": 1 } },
  { "name": "a drain-down only follows a fresh permit", "kind": "order", "from": 1,
    "first": { "tag": "PLC02::RX03_BW_PERMIT", "op": "==", "value": true },
    "then": { "tag": "PLC02::BW_STEP_A", "op": "==", "value": 3 } }
] }
```

```jsonc
// tests/normal-24h-5ntu.rules.json (excerpt: units on massBalance, counts)
{ "rules": [
  { "name": "clear-well mass balance", "kind": "massBalance", "flowUnit": "m3/h",
    "volumes": [ { "tag": "TRUTH_T301_VOLUME", "unit": "m3" } ],
    "inflows": [ "TRUTH_FT301" ], "outflows": [ "TRUTH_FT502", "TRUTH_P203_FLOW", "TRUTH_T301_OVERFLOW" ],
    "from": 1, "tolerance": 0.001 },
  { "name": "each filter washes at least once", "kind": "countStarts",
    "when": { "tag": "PLC02::BW_STEP_A", "op": "==", "value": 3 }, "min": 1 },
  { "name": "P-101 rotates at least twice", "kind": "countStarts",
    "when": { "tag": "P101_ROTATING", "op": "==", "value": true }, "min": 2 }
] }
```

### 10.4 The PdM dataset matrix (C17)

A scripted matrix gives each wear mode many realisations.

- **Generator.** W5 writes `scripts/wtp/make-pdm-matrix.mjs`. It writes the specs to
  `examples/projects/water-works/datasets/pdm/<mode>-<k>.test.json`. They are **not** listed in `project.json`
  `tests`, so `test-project` on the project does not run them. `run-datasets.mjs --specs <dir>` runs them, detached
  on the Mac.
- **Sampling.** The matrix seed is fixed at 2026. For each of the 13 modes, **10 runs** are drawn by Latin hypercube
  over the factors below, with at least 5 distinct seeds per mode.

  | Factor | Levels |
  |---|---|
  | `SIM_SEED` | 1–1000 |
  | Raw turbidity | 5, 10 NTU (10 NTU only at ≥ 10 °C) |
  | Water temperature | 5, 15, 25 °C |
  | Demand scale | 0.8, 1.0, 1.15 |
  | Shape | linear, exponential, linear with jumps |
  | Life (running hours) | continuous machines and pairs: 12, 24, 48; P-203: 3, 5; B-204: 1, 1.5; filters (in service): 48, 96 |
  | Onset | uniform 6–24 running hours (wash-only machines: 1–3 h of running; filters: 6–24 h in service) |
  | W0 | 0 in 80 % of the runs; uniform 0.2–0.5 in 20 % |

- **Maintenance.** 30 % of the runs carry a maintenance window of 1 h, placed at the time the generator predicts for
  w ≈ 0.8 from the duty fraction (1 for continuous machines, 0.5 for pairs at ROTATE_H 8, the wash count for wash-only
  machines). The spec sets `SIM_<M>_MAINT` and the PLC's `<M>_MAINT` together. The prediction need not be exact,
  because the TRUTH_ labels are.
- **Overlapping sensor faults.** 30 % of the runs carry one instrument fault, drawn from drift, noise, stuck and
  disconnect. It lies on one of the worn machine's own condition channels or its partner's, starts inside the
  degrading window, and lasts 2–8 h with an `until`.
- **Start state.** The generator writes the family's `SIM_` and `INIT_` inputs from §7.6's formulas.
- **Sustainable demand (v2.6).** A drawn demand level is capped at the highest level the works sustains at the run's
  water and wash schedule; the cap changes nothing else in the draw. The net capacity is 60 m³/h less the washes the
  two filters' head loss calls for flat out (§3.4's run, × 5/6 at 6 m/h; the run scales with the deposit the bed holds,
  (1.94 − 0.10) / (0.475 μ(T)/μ(15 °C)) − 1, which gives §3.4's 14.6 h at 5 °C) times the cost of a wash: the 7.8 m³
  drain-down, the 16.7 m³ wash, half the inflow to waste for 17 min (5 NTU) or 23 min (10 NTU), and 21.6 min at the
  36 m³/h limit, about 41.6 and 44.6 m³. That reproduces §3.1's 1.33 and 1.23 ML/d. A level is sustained when
  - its average demand (45 × scale) is at least 3 % under the net capacity (§3.6: × 1.2 at 5 NTU, 2.6 % under, is an
    event; × 1.15, 6.7 % under, a normal day), and
  - its daily peak (§3.8) above the net capacity draws the clear-well no further than from its working level to the
    30 % low alarm: from the 75 % setpoint, or on the wash-only schedule from the 47 % permit, since a wash is always
    waiting and starts as soon as the level allows (130 and 49 m³).
  × 1.15 is therefore planned only at 5 NTU and 15–25 °C, and at 10 NTU and 25 °C, and never on the wash-only schedule.
  In the v2.5 matrix every × 1.15 run outside that set raised `ALM_LT301_LO` for an hour or more, and 19 of those 31
  latched LSLL-301, which stops both P-501 until a RESET the spec does not send (two of them, P-102 runs, after
  their own coagulant failure had stopped the works); inside it none latched.
- **Duration.** It covers the onset plus 1.1 × the life, converted to sim time by the duty fraction, plus 2 h, and
  is capped at 7 days. Wash-only modes use RUN_MAX_H 4, BW_GAP_H 1 and BW_OWN_GAP_H 2.
- **Checks.** Each spec carries the checks every run must meet: TRUTH_<M>_HEALTH reaches ≥ 1; no TRUTH_*_OVERFLOW;
  the run completes.
- **Budget.** The total is at most **12,000 sim hours** (v2.5; 8,000 before): the 130 runs come to 11,752 h. At the
  measured 80–100× real time a job, four jobs take about 1.5 days of wall time. The generator prints the total and
  refuses to exceed the budget. Each run's CSV is streamed gzipped with the dataset columns (`datasetColumns`, about
  440 tags), as a 7-day CSV of every tag would not fit one string.

### 10.5 Dataset rules: the units and the new kinds in `check-dataset.mjs` (C10)

The tests workstream (W5) implements these in `scripts/wtp/check-dataset.mjs`. **Backward compatible:** every
existing WTP-B rules file gives the same result.

- **`massBalance` units.**
  - New rule field **`flowUnit`**: `"L/min"` (the default, WTP-B's), `"L/h"` or `"m3/h"`. It applies to every
    inflow and outflow.
  - An entry may override it: `{ "tag": "...", "unit": "L/h" }`.
  - Volume entries take **`unit`**: `"L"` (the default) or `"m3"`, as well as today's `capacityL` for a level in %.
  - Internally everything is converted to litres and litres per minute: m³/h × 1000/60, L/h ÷ 60, m³ × 1000.
  - `toleranceL` stays in litres.
  - v1's TRUTH_ tags in m³/h integrated as L/min would have been out by a factor of 60.
- **`countStarts`** `{ when, from?, to?, min?, max? }`: counts the rows where `when` starts to hold. It passes when
  the count is within [min, max].
- **`stdev`** `{ tag, from?, to?, when?, max?, min? }`: the population standard deviation of the rows.
- **`risesAcrossStarts`** `{ tag, anchor, offset, window?, strictly?, minStarts? }`: samples `tag` at `offset` s after
  each start of the condition `anchor` (averaged over `window`). It passes when the samples rise from start to start
  and there are at least `minStarts` (default 3) starts.
- **`withinAcrossStarts`** `{ tag, anchor, offset, window?, relTolerance, minStarts? }`: as above, with each sample
  within `relTolerance` of the first.
- **`skipIfMissing`** stays in the script for WTP-B, but is **banned** in `examples/projects/water-works/`
  (`wwTags.test.ts`).
- Unit tests for each new kind and for the unit conversion, in the script's existing test file or a new
  `scripts/wtp/check-dataset.test.mjs` run by vitest.

---

## 11. Workstreams, file ownership and interfaces

### 11.1 Project location

`examples/projects/water-works/` (project name "WTP-3 Water Treatment Works"). WTP-B (`water-treatment`) and its SKAB
variant (`water-treatment-skab`) are not touched.

### 11.2 Order of work and ownership

**W0 delivers first, and the others fork from W0's merged commit** (C11, C13, C14).

| # | Workstream | Starts | Owns |
|---|---|---|---|
| W0 | **Scaffold** (one agent, first, short) | after this contract | **`project.json` and `scene.json`, for the whole build.** Other workstreams ask the coordinator for changes, and the coordinator applies them with the repo's tools: `add-part`, `edit-part`, `duplicate-parts`, the building part, `set_controller`/`assign_controller` through the agent tools, or a script on the `src/core` codecs. Never by hand. W0 delivers: **(1)** the project folder, `project.json` (the controller table K1, the program files K4, the `tests` list), `scene.json` (`plcs` K2, the placements, the link parts with **every channel of §8.2 assigned**, the start params). **(2) `wwTags.json`** (§6.7), complete for v2. **(3) `src/core/wwTags.test.ts`**, the gate (§6.7). **(4) Stub sources that build and run:** `ww.plant/part.js` with every tag param, writing every transmitter at its §7.6 start value with `_Q` true and every TRUTH_ at a constant; `ww.hall/part.js` empty; `ww.link/part.js` complete (it is small); `plc/lib.st` with `HEARTBEAT_TX` and `LINK_RX` working; `plc/plc01.st`, `plc02.st`, `plc03.st` with every declared `VAR_INPUT`/`VAR_OUTPUT`, **driving their heartbeats and their initial TX values** (§8.2), the duty pumps running at their `INIT_` speeds, M-103 and P-102 running, and the filters in service (step 0); `wwLayout.js` with §9's table; a `tests/startup.test.json` that runs. **Exit check:** `validate-project` and `check-wiring` clean; `test-project` runs the stub startup spec with no link stale (the `ALM_LINK*` tags false); `wwTags.test.ts` green. |
| W1 | **Physics** | after W0 | `parts/_shared/wwPhysics.js`, `parts/ww.plant/part.js`, `src/core/wwPhysics.test.ts`, `docs/wtp3/physics.md` |
| W2 | **Control**: one lead plus up to three agents, one per PLC | after W0 | Lead: `plc/lib.st`, `docs/wtp3/control.md`. PLC agents: `plc/plc01.st`, `plc/plc02.st`, `plc/plc03.st` (one each). `parts/ww.link/*` changes go to the lead. The controller table belongs to W0 (via the coordinator). |
| W3 | **Visuals**: equipment and hall | after W0 | `parts/_shared/wwLayout.js` (holds §9; changes via the coordinator), `parts/_shared/wwEquipment.js`, `parts/_shared/wwHall.js`, `parts/_shared/wwCabinets.js`, `parts/ww.hall/part.js`, `ASSETS.md`, the project's asset files, `THIRD_PARTY_NOTICES.md` entries, `docs/wtp3/layout.md` |
| W4 | **Piping and instruments** | after W0 (reads wwLayout) | `parts/_shared/wwPiping.js`, `parts/_shared/wwInstruments.js`, `src/core/wwPiping.test.ts`, `docs/wtp3/piping.md` (the line list, the overflow routes and the inline-item table, in the style of `docs/wtp/piping.md`) |
| W5 | **Tests and datasets** | specs after W0; runs after W1 and W2 merge | `tests/*.test.json`, `tests/*.rules.json`, `datasets/pdm/` (generated), `scripts/wtp/make-pdm-matrix.mjs`, the §10.5 changes to `scripts/wtp/check-dataset.mjs` and their tests, `docs/wtp3/scenarios.md` (band derivations, run times, dataset notes). The `tests` list in `project.json` is changed through the coordinator. `wwTags.test.ts` is W0's; W5 may extend it. |

- **The vibration and temperature limits are fixed in §7.7.** No workstream derives them later. W5 reports the
  measured healthy baselines in `scenarios.md`. If a baseline falls outside zone A, that is a physics defect for W1,
  not a reason to move a limit.
- The built files `parts/*/behavior.js` and `parts/*/manifest.json` are rebuilt after each merge
  (`npm run build-parts -- <folder> --force`) and **never merged by hand**. On a conflict, take either side and
  rebuild.
- `wwTags.json` changes only with a contract change, through the coordinator. A workstream that needs a new tag asks
  for it.


### 11.3 Sharing code with WTP-B

- **WTP-B's `_shared/*.js` files are read-only for this build.** The new modules import WTP-B's pure functions by
  relative path, so there is one copy and no drift. The probe proved such an import builds:
  `import { waterViscosity, … } from '../../../water-treatment/parts/_shared/wtpPhysics.js'`.
- **What may be imported:** functions that read no plant constant. From `wtpPhysics.js`: `gauss`, `seededRng`,
  `wtpClamp`, `wander`, `dailyFactor`, `slew`, `lag`, `waterViscosity`, `vapourPressureKpa`, `tankStep`,
  `chlorineStep`, `delayStep`, `phFromAlkalinity`, `rawCarbonate` (the last two use the carbonate pK constants,
  which are chemistry, not plant). From `wtpVisuals.js` and `wtpPiping.js`: generic drawing helpers (`circle`,
  `bendPath`, flange and bolt helpers, materials) only if they take their sizes as arguments.
- **What may not be imported:** anything that reads WTP-B's layout or equipment (`WTP.P101_*`, `FILTER_AREA_M2`,
  `pumpOperatingPoint`, `motorElectrical`, `vibration`, `filterDp`, …). Those are rewritten in `wwPhysics.js` as
  **parameterised functions that take an equipment spec object**, with the same formulae and sources.
- **Equivalence test.** `wwPhysics.test.ts › equivalence` feeds the new pump, motor, vibration and filter functions
  WTP-B's constants and checks that they reproduce `wtpPhysics.js`'s outputs within 1e-9. The physics stays one
  physics.
- **One scope.** A part's modules are joined into one scope when it is built (docs/wtp/piping.md). Every top-level
  name in a new module therefore starts with `ww` or `WW_` and must not repeat a name of an imported WTP-B module.
- **Changes to WTP-B.** If a WTP-B file must change (a bug found through reuse), it goes through the coordinator, and
  WTP-B's 21/21, the SKAB variant's 2/2 and `node scripts/wtp/sync-skab-project.mjs --check` must pass.


### 11.4 Interfaces between workstreams

| Between | Interface (owner) |
|---|---|
| All ↔ all | `wwTags.json` (W0, §6.7) for every tag name, direction, type, range and link channel; the gate `wwTags.test.ts`. |
| Physics ↔ control | The tag table §6, the start values §7.6, the limits §7.7, the alarm table §7.8, the link table §8. Neither reads the other's code. |
| Physics ↔ visuals | `wwEquipment.js` (W3) exports `wwEquipmentRig()` → `{ links, joints, lamps }`, `wwEquipmentGeometry(g)` → meshes, `WW_EQUIPMENT_MATERIALS`, `WW_EQUIPMENT_ASSETS`, and `wwDriveEquipment(ctx, view)`. **`view`** is built by the physics each step (W1) and frozen in shape here: `{ levelsM: { T101, T102, T103, F201A, F201B, T301, T401 }, speeds: { P101A, P101B, P102, M103, P203, B204, P401A, P401B, P501A, P501B } (0–1; M103 is the reel's speed fraction of its 7.8 rpm maximum), valves: { XV101, XV210A … XV215B } (0–1 open, following each actuator's stroke: XV-212 30 s, the others 5 s), running: { …same keys } (bool), airScour: { F201A, F201B } (0–1), backwashing: { F201A, F201B } (0–1) }`. The visuals drive water columns, impeller and coupling rotation, valve indicators, bubbles in a scouring filter and running lamps from it. |
| Physics ↔ instruments | `wwInstruments.js` (W4) exports `WW_INSTRUMENT_PARAMS`, `WW_INSTRUMENT_ASSETS`, `WW_INSTRUMENT_JOINTS`, `WW_INSTRUMENT_LAMPS`, `wwInstrumentGeometry(g)`, and `wwCreateInstrumentDriver(site).drive(ctx, tx, view)`. `tx` maps each §6.2 bare tag to its reported value (what the PLC sees, before test faults). |
| Visuals ↔ piping | `wwLayout.js` (W3) exports every equipment origin from §9.2 and every nozzle as `WW_NOZZLES[<name>] = { at: [x, y, z], dir: [x, y, z], dn }`. Piping draws from nozzle to nozzle and owns every flange at a nozzle (the WTP-B rule). Instruments seat on the anchors that `docs/wtp3/piping.md` lists. |
| Scaffold additions (v2.1) | So that no workstream edits another's file:<br>• `wwInstruments.js` also exports `wwInstrumentRig()` → `{ links, joints }` (the joints named in `WW_INSTRUMENT_JOINTS`) and `WW_INSTRUMENT_MATERIALS`.<br>• `wwPiping.js` (W4) exports `wwPipingRig()` → `{ links }` and `wwPipingGeometry(g)` → meshes. ww.plant draws the pipework.<br>• The instrument driver's `site` is `{ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }` from `wwLayout.js`.<br>• `src/editor/shippedPrograms.test.ts` compiles a program split over several files as one program, each controller's share on its own.<br>• `tests/scaffold-truth-tags.test.json` stays in the tests list: it reads every TRUTH_ tag, which keeps check-wiring clean. |
| Part.js composition | `ww.plant/part.js` (W1) imports `wwEquipment.js`, `wwInstruments.js`, `wwPiping.js` and `wwLayout.js` and only calls them. Visual changes never need a part.js edit, except to add an asset id, which W1 adds on request. |
| Hall ↔ control | `ww.hall` (W3) reads only PLC outputs (alarms, commands, status) for cabinet lamps and HMI text. Its tag list is in `docs/wtp3/layout.md`. |
| Tests ↔ all | Scenario names and checks in §10. A failing check means a reasoned report to the coordinator, not a silent loosening. |

### 11.5 Verification per workstream before merging

- `npx tsc -b`
- `npx vitest run` (only the six known failures; `wwTags.test.ts` green)
- `npm run build-parts -- --check examples/projects/water-works/parts/<folder>`
- `npm run check-st -- examples/projects/water-works`
- `npm run validate-project -- examples/projects/water-works`
- `npm run check-wiring -- examples/projects/water-works`
- `npm run test-project -- examples/projects/water-works` (the specs that exist)
- WTP-B 21/21 and SKAB 2/2; WTP-B's rules files unchanged through `check-dataset.mjs`

`check-st` checks this project since E2 landed (`docs/wtp3/platform-gaps.md`): it compiles each controller's share of
the program on its own.

---

## 12. References

Numbers marked [Verify] are to be checked against these sources by the physics agent.

- ANSI/HI 9.6.1 (NPSH margin), 9.6.3 (allowable operating region), 9.8 (pump intake design, minimum submergence), HI
  7.1–7.5 (controlled-volume metering pumps). Hydraulic Institute.
- AGMA 6000-B96, *Specification for Measurement of Linear Vibration on Gear Units*.
- Amirtharajah, A. and Mills, K. M. (1982), "Rapid-mix design for mechanisms of alum coagulation", *JAWWA* 74(4),
  210–216.
- Amirtharajah, A. (1988), "Some theoretical and conceptual views of filtration", *JAWWA* 80(12), 36–46.
- AWWA B403, *Aluminum Sulfate: Liquid, Ground or Lump*. AWWA Manual M20, *Water Chlorination/Chloramination
  Practices and Principles*.
- Bloch, H. P. (2006), *A Practical Guide to Compressor Technology*, 2nd ed., Wiley (rotary-lobe blowers).
- Camp, T. R. (1955), "Flocculation and flocculation basins", *Trans. ASCE* 120, 1–16 (paddle power).
- Camp, T. R. and Stein, P. C. (1943), "Velocity gradients and internal work in fluid motion", *J. Boston Soc. Civ.
  Eng.* 30, 219–237.
- Cornwell, D. A. et al. (1987), *Water Treatment Plant Waste Management*, AWWARF (sludge production formula).
- EEMUA 191, *Alarm Systems*. ISA-18.2-2016, *Management of Alarm Systems*.
- Wagner, J. M., Shamir, U., Marks, D. H. (1988), "Water distribution reliability: simulation methods", *J. Water
  Resour. Plann. Manage.* 114(3). Tanyimboh, T. T. et al. (2003), Eq. 1, for its pressure-dependent demand form.
- García-Ávila, F. et al. (2020), *MethodsX* 7, 101002 (a measured bulk chlorine decay constant).
- Harris, T. A. and Kotzalas, M. N. (2006), *Rolling Bearing Analysis*, 5th ed., CRC.
- IEC 60034-1 (rotating electrical machines). IEC 61131-3 (PLC languages). IEC 61511-1 (independent high-high
  protection). ISA-5.1-2009 (instrumentation symbols and identification).
- ISO 10816-3:2009, *Mechanical vibration: industrial machines with nominal power above 15 kW* (B-204 stand-in class).
  ISO 10816-7:2009, *Mechanical vibration: rotodynamic pumps for industrial applications* (Annex A zones).
  ISO 14122-3, *Safety of machinery: permanent means of access* (stairs). ISO 13373-1, *Condition
  monitoring and diagnostics of machines: vibration condition monitoring*. ISO 20816-1.
- Karassik, I. J. et al. (2008), *Pump Handbook*, 4th ed., McGraw-Hill.
- Kawamura, S. (2000), *Integrated Design and Operation of Water Treatment Facilities*, 2nd ed., Wiley.
- Levenspiel, O. (1999), *Chemical Reaction Engineering*, 3rd ed., ch. 14 (tanks-in-series model).
- MWH (Crittenden, J. C. et al.) (2012), *Water Treatment: Principles and Design*, 3rd ed., Wiley. Ch. 9
  (coagulation and flocculation), ch. 11 (rapid granular filtration), ch. 21 (residuals).
- Moubray, J. (1997), *Reliability-Centred Maintenance*, 2nd ed. (P-F interval).
- NAMUR NE 43 (signal levels for failure information).
- Randall, R. B. (2011), *Vibration-based Condition Monitoring*, Wiley.
- Recommended Standards for Water Works ("Ten States Standards"), 2018 ed., Great Lakes–Upper Mississippi River
  Board. §4.2.3 b/c (flocculation: detention, paddle peripheral speed, variable-speed drives), §4.3.1.2–4.3.1.3 (rates;
  two units each capable of the design capacity), §4.3.1.5.a (troughs), §4.3.1.9 (backwash: air scour 3–5 scfm/ft²,
  water rate after air scour ≤ 8 gpm/ft²), §4.3.5 (direct filtration: pilot studies).
- Skogestad, S. (2003), "Simple analytic rules for model reduction and PID controller tuning", *J. Process Control*
  13, 291–309.
- Stumm, W. and Morgan, J. J. (1996), *Aquatic Chemistry*, 3rd ed.
- Twort, A. C. et al. (2017), *Twort's Water Supply*, 7th ed., Butterworth-Heinemann.
- US EPA (1999), *Disinfection Profiling and Benchmarking Guidance Manual*, EPA 815-R-99-013 (baffling factors, T10
  at the peak hourly flow and the minimum operating volume).
  US EPA Interim Enhanced Surface Water Treatment Rule (filter effluent turbidity). Stage 1 D/DBP Rule (MRDL
  4.0 mg/L).
- Wen, C. Y. and Yu, Y. H. (1966), "A generalized method for predicting the minimum fluidization velocity", *AIChE J.*
  12(3), 610–612.
- WHO (2017), *Guidelines for Drinking-water Quality*, 4th ed. incorporating the 1st addendum (free chlorine CT,
  pH 6.5–8.5).
- WTP-3 reviews: `docs/wtp3/review-process.md`, `docs/wtp3/review-control.md`; closure `docs/wtp3/closure.md`.
- WTP-B: `docs/wtp/contract.md`, `physics-v2.md`, `control-v2.md`, `review-hydraulics.md`,
  `review-quality-control.md`, `fix-scenarios.md`, `plant-layout.md`, `piping.md`.
