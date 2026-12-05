# Water treatment works (WTP-3): build contract, v1

This is the shared contract for building a full multi-stage water treatment works in OIP on three simulated PLCs.
Every work branch for the build starts from the commit that holds this file. Change it only through the coordinator.

It follows the WTP-B contract (`docs/wtp/contract.md`, v2) in structure and rigour. That contract's reviews
(`docs/wtp/review-hydraulics.md` H1–H10, `docs/wtp/review-quality-control.md` Q1–Q12) and the last test round
(`docs/wtp/fix-scenarios.md`) are the lessons this one is written against. Where a rule here repeats one of
theirs, the reference is given as (H5), (Q7) or (F: start state).

Marks used below:

- **[Assumed: …]** a design choice or a number with no source behind it. Each one can be changed by the coordinator
  without reopening the physics.
- **[Verify: …]** a number taken from a cited source from memory. The physics agent checks it against the source
  before it goes into code, and corrects this file if it is wrong.
- **P-n** a physics requirement, **C-n** a control requirement, **E-n** an engine change.

## Contents

1. Purpose and acceptance
2. Platform: three simulated PLCs in OIP (probe results)
3. Process design and sizing
4. Physics requirements (P1–P22)
5. Degradation models (SIM_ inputs) and their signatures
6. Instrument and tag list
7. Control philosophy per PLC
8. Inter-PLC interface
9. Layout
10. Scenarios
11. Workstreams, file ownership and interfaces
12. References

---

## 1. Purpose and acceptance

The works is the second test bed for the predictive-maintenance (PdM) tool, and the plant for the promo videos. It
must produce repeatable, labelled telemetry in which these kinds of event can be told apart:

- equipment wear: bearings on the five centrifugal pumps and the air-scour blower, the flocculator gearbox, the
  three metering pump diaphragms, filter media fouling, the blower inlet filter
- instrument faults: disconnect, stuck, drift, noise
- control and communication faults: an actuator that fails, a drive that trips, a lost PLC-to-PLC link
- normal process changes: demand over the day, raw turbidity, water temperature, duty/standby changeovers,
  backwashes

**"7 pumps".** The approved list names eight pumps: P-101A/B, P-102, P-203, P-401A/B, P-501A/B. [Assumed: bearing
wear is modelled on the five centrifugal pumps (P-101A/B, P-203, P-501A/B) and the blower B-204. The three metering
pumps (P-102, P-401A/B) wear at the diaphragm, which is how they fail in practice. Their small drive motors carry no
vibration sensors.] That is six bearing modes rather than eight. The coordinator should confirm this reading with
the user.

**Physics first.** The rule from v2 stands unchanged. Physical values are computed inside one part (`ww.plant`) and
never travel through a tag. A tag is what an instrument reports. Faults, PLCs and links can corrupt the report,
never the water. The PLC programs never read a `TRUTH_` or a `SIM_` tag.

### Acceptance (definition of done)

1. **Normal days.** 24 h no-fault runs at 5 NTU (15 °C), at 10 NTU (15 °C) and at 5 NTU in cold water (5 °C) meet
   P1, P2 and P15. In those runs no `ALM_` tag is true, apart from the status tags listed in §7.
2. **Invariants.** Each of P2–P22 has a unit test in `src/core/wwPhysics.test.ts`. The closed-loop invariants
   (mass balances, overflow, CT, fail-safes) have dataset rules in `tests/*.rules.json`.
3. **Scenarios.** Every scenario in §10 passes in `npm run test-project -- examples/projects/water-works`, and
   `node scripts/wtp/run-datasets.mjs --project examples/projects/water-works` passes every rules file.
4. **PdM dataset.**
   - Every scenario exports a labelled CSV: `test-project --sample-hz 1 --csv <dir>`, or `run-datasets.mjs`, which
     publishes every tag.
   - The CSV carries:
     - every transmitter, feedback, command and alarm tag
     - every `TRUTH_` tag in §6.5, including the true value of every degradation state
     - the `SIM_` columns of the scenario's equipment faults
     - the runner's `<TAG>__true` columns, `fault:<kind>:<target>` columns and `label` column
   - The fault kinds the datasets use are the ones that already exist: `sensorStuck`, `sensorDrift`,
     `sensorNoise`, `sensorDisconnect`, `equipmentFault`, plus `commsLoss` for link loss (§2).
   - Rules start at t ≥ 1 s. Row 0 holds every PLC-side tag at 0, because no scan has run yet (§2.3).
5. **Untouched.** WTP-B and its SKAB variant still pass: `test-project` on `examples/projects/water-treatment` gives
   21/21, and on `examples/projects/water-treatment-skab` gives 2/2. No file under
   `examples/projects/water-treatment*/` changes (§11.3).
6. **Findings closed.** `docs/wtp3/physics.md` has a closure table that marks each P-n "met (test name)" or
   "accepted simplification (reason)". `docs/wtp3/control.md` does the same for each C-n.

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
| G3 | `check-wiring` does not check a named controller's tags. Code: `wiring.ts` "another controller's tag is that controller's to drive and read". A typo `PLC02::CW_ROMM` on the link part passed, and the run then failed for lack of the value. A PLC-02 program with a syntax error also passed `check-wiring` and `validate-project`. | (a) Every exchanged signal has an end-to-end check in `link-interface.test.json` (§10): each `TX_` value set at its source must arrive at its `RX` input. (b) The tag table in §6 is the single source of tag names. Every part's tag params, every scene placement's tag param values (the link parts' channels are set there, which is where the probe's typo was) and every `VAR_INPUT`/`VAR_OUTPUT` must match it. A vitest (`src/core/wwTags.test.ts`, tests workstream) checks that by reading `plc/*.st`, the parts' manifests and `scene.json`'s placement params. | **E3:** in `wiring.ts`, check each simulated controller's tags against its own compiled program, with the same undriven, unread and contested rules. `validate-project` compiles each controller's program and reports the error. |
| G4 | The bare-name warning in `sceneProgram.ts` (`wrappedProgramWarning`) and `check-wiring`'s unread/undriven rows count PROGRAM declarations across every controller, not instances per controller. An all-PROGRAM layout (PLC01 with one PROGRAM) runs correctly, since `P101_RUN` reached the part, but both tools warn falsely. | **PLC-01's code is top-level code** (no PROGRAM; the default controller's `Main` instance). PLC-02 and PLC-03 are one PROGRAM each. With that layout `validate-project` and `check-wiring` are clean (probe 2). | **E4:** count instances per controller from the controller table in `wrappedProgramWarning` and in the alias step of `check-wiring`. |
| G5 | Fault granularity. `actuatorDead` acts on **all** of a part's `dir:'in'` tags, and BOOL `sensorStuck` on **all** of its BOOL outputs. With one physics part, "P-101A fails to start" or "ZSC212A stuck" cannot be expressed as an `actuatorDead` or `sensorStuck` on one signal. v2 worked round this by overriding a command with a test `input`. That leaves the CSV `label` reading `normal`, which mislabels the dataset. | Single-actuator and single-switch failures are `SIM_` tags honoured by the physics part, set by `equipmentFault` with `rampSeconds: 0.001` (a step) and no `until` (§5.3). The CSV labels them `equipmentFault`, and the column `fault:equipmentFault:SIM_P101A_TRIP` names the device. The dataset reader maps the `SIM_*_TRIP` / `SIM_*_STUCK` columns to "control fault". | **E5:** let `actuatorDead` and BOOL `sensorStuck` take `tag` (or `tags`) instead of `part`, forcing only those signals. The label is then `actuatorDead`. |

Also learned, not gaps:

- **REAL precision.** A PLC sees a REAL as float32; a `TRUTH_` tag is float64. `TRUTH_LT301 ≤ PLC03::LT301` failed
  by 0.02. Rules that compare a transmitter with its truth need a tolerance.
- **First scan.** No scan runs before the world's first step. Row t = 0 of a CSV has every PLC output at 0, and every
  part sees all commands false at step 0. The physics must not do anything abrupt at step 0. Pumps simply ramp from
  their start state (§7.6).
- **Bare names need one instance.** Each controller must run exactly one program instance, or its bare names
  disappear (DEVICE-IO.md, "A program wholly inside one PROGRAM"). This is a hard rule (C1).
- **The `_Q` quality bit.** `sensorDisconnect` forces `<TAG>_Q` only when the program declares it as an input or a
  part writes it. The physics part writes every `_Q` (P21).
- **Link parts.** A part can only read PLC outputs, so a link part must read the source controller's `VAR_OUTPUT`
  and write the destination's `VAR_INPUT`.
- **Speed.** The probe ran at 800–1800× real time. The full plant's 24 h runs are expected near WTP-B's ~500×. The
  tests workstream measures this and reports it.

### 2.3 Platform rules for this build

- **C1.** One program instance per controller.
  - PLC-01: top-level code, instance `Main` with no type, on task `T01`.
  - PLC-02: `PROGRAM Filtration`, instance `Filtration`, task `T02` (`plc: "PLC02"`).
  - PLC-03: `PROGRAM ClearwellDist`, instance `ClearwellDist`, task `T03` (`plc: "PLC03"`).
  - Every task is 100 ms, priority 10.
- **C2.** Controllers in `scene.json` `plcs`, in this order: `PLC01` (default), `PLC02`, `PLC03`. All three run in
  the app (`runsOn: "app"`).
- **C3.** A `VAR_GLOBAL` is never used to pass data. `VAR_GLOBAL CONSTANT` in `plc/lib.st` may hold shared design
  constants, since each controller reads its own identical copy.
- **C4.** Program files, in this `project.json` order: `plc/lib.st` (function blocks and constants), `plc/plc02.st`,
  `plc/plc03.st`, `plc/plc01.st` (PLC-01's top-level code last).
- **C5.** Command tags are `VAR_OUTPUT` and transmitter tags `VAR_INPUT`, so a wrong wiring direction is a
  `contested` error rather than a silent overwrite (DEVICE-IO.md).

---

## 3. Process design and sizing

### 3.1 Design basis

| Item | Value | Basis |
|---|---|---|
| Average-day treated output | **1.2 ML/d = 50 m³/h** | A small works. At 150–250 L per person per day it serves about 5,000–8,000 people [Assumed: per-capita figure]. |
| Rated (maximum-day) output | **1.44 ML/d = 60 m³/h** | Maximum day / average day = 1.2 [Assumed; typical 1.2–1.5, Twort's Water Supply ch. 1]. Filtration is sized on this (Ten States §4.3.1). |
| Peak-hour flow out of the works | **65 m³/h** | Demand pattern ±30 % about the average (§3.8) [Assumed]. |
| CT design flow | **70 m³/h** | Peak hour plus about 8 % margin [Assumed]. |
| Raw water | Lowland surface water from an upstream raw reservoir, delivered under gravity through XV-101. Design turbidity **5 NTU** (range 2–10 NTU, events to 20 NTU), temperature **15 °C** (range 4–25 °C), alkalinity **50 mg/L as CaCO₃**, pH 7.2 | [Assumed: source]. Direct filtration (no clarifier) suits low-turbidity water, typically below about 10–15 NTU (MWH 2012 ch. 11) [Verify: the exact limit cited there]. At 20 NTU and above, runs shorten to a few hours (§3.5). A raw-turbidity high-high stops the intake (C-PLC01). |
| Process | Raw tank → intake pumps → in-line static mixer with alum → mechanical flocculator → twin rapid gravity sand filters (air scour then water backwash, filter-to-waste) → baffled clear-well with hypochlorite at the inlet → high-lift pumps holding a set pressure on the outgoing main | The approved design. With a flocculator and no clarifier, this is **direct filtration**. |

**The gravity cascade (why the clear-well is under the filters).** Floc tank → filters → clear-well run by gravity.
Each water level must therefore sit above the next one downstream:

    floc WL > filter inlet weir > filter max WL > filter outlet weir > clear-well top WL

The clear-well needs 3 m of water. Its pumps need a flooded suction. So the treatment block stands on the
clear-well: the filters and the flocculator sit on its roof slab at +3.6 m. Filters built over the clear-well are a
common arrangement (Kawamura 2000, ch. 5) [Verify: chapter]. Datum: hall floor y = 0.

| Level | Elevation (m) |
|---|---|
| Flocculator water level (T-103) | +8.1 |
| Filter inlet weirs (influent splitting box) | +7.7 |
| Filter overflow / maximum water level | +7.5 |
| Filter terminal water level (backwash trigger) | about +7.2 |
| Filter clean-bed water level at 5 m/h | about +5.8 |
| Filter outlet control weir (0.2 m above the sand) | +5.2 |
| Sand surface | +5.0 |
| Clear-well roof slab (filter floor) | +3.6 |
| Clear-well overflow weir | +3.0 |
| Clear-well normal level (75 %) | +2.25 |
| T-101 raw tank overflow | +3.0 |

### 3.2 Stage 1: intake (PLC-01)

- **Raw supply.**
  - 80 m³/h ± 5 % (a slow daily swing) through XV-101 into T-101 while XV-101 is open.
  - It exceeds the intake's full-speed flow at every T-101 level, so T-101 never limits the intake while XV-101 is
    open. This is v2's lesson (F: LT101 drained to 15 %).
- **T-101 raw-water tank.**
  - Vertical, Ø 3.0 m, overflow weir at 3.0 m, so 21.2 m³ to overflow; about 21 min at 60 m³/h.
  - DN150 side outlet with a vortex breaker, centreline 0.25 m above the tank floor, reducing to DN100 at the pump.
    The pump eye is 0.3 m above the floor.
  - Minimum submergence (ANSI/HI 9.8, S = D(1 + 2.3 Fr)) at 66 m³/h: S = 0.45 m above the outlet centreline. Air is
    therefore drawn in below a 0.70 m water level (23 %). The intake's low-level stop sits above that, at 25 %
    (restart 30 %). A DN100 outlet would need 0.64 m (30 %), which is why the outlet is DN150.
  - LT-101 span 0–3.0 m (0–100 %). LSHH-101 at 95 %.
- **P-101A/B intake pumps.** Duty/standby.
  - End-suction, 4-pole, 1450 rpm at 50 Hz, each on its own VFD (VFD-101A/B). 4 kW 400 V motor, I_rated 8.2 A
    [Assumed: catalogue value for a 4 kW 4-pole IE3 motor].
  - Pump curve at speed fraction s: **H = 15.0 s² − 7.14·10⁻⁴ Q² (m, m³/h)**. Shut-off / duty at full speed is 1.25
    (typical 1.1–1.3, Karassik 2008 §2.1).
  - System curve: H_sys = (8.3 − z_T101) + 9.1·10⁻⁴ Q². Here 8.3 m is the floc inlet, z_T101 is the T-101 water level
    in metres above the floor, and the friction term includes the static mixer (0.45 m at 62 m³/h), the magmeter,
    the check valve and 25 m of DN100.
  - Results:

    | Case | Value |
    |---|---|
    | Full speed, T-101 at 1.5 m | 71.1 m³/h |
    | Full speed, T-101 at 0.5 m | 66.6 m³/h |
    | Headroom over rated 60 m³/h + 4 % for backwash and filter-to-waste | 1.06–1.13× |
    | Normal speed at 50 m³/h | 85 % |
    | Speed at 36 m³/h | 77 % |
    | Speed at 30 m³/h | 74 % |
    | Discharge pressure PT-101 at 50 m³/h | about 1.0 bar g |
    | Shaft power at 60 m³/h | 2.4 kW |
    | NPSHa at 62 m³/h, 15 °C, 0.5 m of submergence | 10.4 m, against an NPSHr of about 2–3 m [Assumed: NPSHr of a 65-160 class pump at 1450 rpm] |

    Cavitation is therefore not reachable from the supply side in normal service (H5). It can only come from dry
    running when T-101 is drained, which is the submergence model (P5).
  - Headroom is lower than v2's 1.3×. That is deliberate: the gravity filters do not sit on this pump's system
    curve, so their clogging does not eat the pump's margin.
- **Instruments.**
  - FT-101: magmeter on the common discharge, 0–100 m³/h.
  - PT-101: discharge header pressure, 0–2.5 bar.
  - AIT-101: raw turbidity, 0–100 NTU.
  - TT-101: raw water temperature, 0–40 °C.

### 3.3 Stage 2: coagulation (PLC-01)

- **Coagulant.**
  - Liquid aluminium sulphate, 48 % w/w as Al₂(SO₄)₃·14H₂O, density 1.33 kg/L, so 640 g of dry alum per litre
    [Verify: AWWA B403 product strength].
  - T-102 day tank: 1000 L IBC in a bund.
- **Dose model (P10).**
  - The jar-test optimum is **D_opt = 5 + 1.0 × NTU_raw mg/L**, clamped to 8–40 mg/L [Assumed: a linear jar-test
    fit. Direct-filtration alum doses of roughly 5–30 mg/L, MWH ch. 9]. The PLC's dose table uses the same line.
  - At 5 NTU and 50 m³/h that is 10 mg/L, or 0.78 L/h of product.
- **P-102 coagulant metering pump.**
  - Single, diaphragm, 5.0 L/h at 100 % stroke rate; the PLC sets the stroke rate (P102_SPEED_SP, %).
  - Normal: 16 % stroke at 5 NTU and 50 m³/h. At 20 NTU and 60 m³/h: 47 %.
  - FT-102: dosing-line flowmeter, 0–6 L/h (a small-flow meter of the kind used to verify metering pumps). This makes
    diaphragm wear observable: the stroke rate holds while FT-102 falls (§5).
- **MX-102 static mixer.**
  - DN100, six elements, 0.9 m long, on the rising main after FT-101. Loss coefficient K = 2.0 on the pipe velocity
    head.
  - At 62 m³/h: 2.1 m/s, t = 0.43 s, h_L = 0.45 m, **G = √(g·h_L / (ν·t)) ≈ 3000 s⁻¹** at 15 °C.
  - G is 2170 s⁻¹ at 50 m³/h and 1330 s⁻¹ at 36 m³/h. That is within the in-line rapid-mix range of about
    1000–5000 s⁻¹ (MWH ch. 9).
- **T-103 flocculator.**
  - Ø 2.8 m, 4.5 m water depth: 27.7 m³.
  - Detention: 33 min at 50 m³/h, 28 min at 60 m³/h. Practice is 20–30 min (MWH ch. 9); Ten States asks
    30 min for conventional plants [Verify: Ten States §4.2.2].
  - M-103 geared mixer:
    - Hydrofoil impeller, Ø 1.0 m, power number N_p = 0.3.
    - 38 rpm through a 38:1 helical-bevel gearbox from a 0.37 kW 4-pole motor (DOL, fixed speed).
    - Power into the water: **P = N_p ρ N³ D⁵ = 79 W**, giving **G = √(P/(μV)) = 50 s⁻¹** at 15 °C (43.5 at 5 °C,
      56.5 at 25 °C).
    - Gt ≈ 1.0·10⁵ at 50 m³/h. Tip speed 2.0 m/s.
    - All within MWH's 20–80 s⁻¹ and Gt of 2·10⁴–2·10⁵ (Camp and Stein 1943).
  - G falls in cold water at fixed speed, because μ rises. That is real, and P9 models it.
- **Chemistry.**
  - Alum consumes about 0.5 mg/L of alkalinity as CaCO₃ per mg/L of alum, and adds the equivalent CO₂ (MWH ch. 9).
  - With the carbonate model (v2 P14): pH 7.20 raw → 6.92 after 10 mg/L alum → 6.98 after 1.6 mg/L of NaOCl.
  - At 35 mg/L alum: 6.47.

### 3.4 Stage 3: filtration (PLC-02)

- **F-201A/B rapid gravity sand filters.** Twin units, each a 2.5 × 2.0 m steel box: **5.0 m²**, 4.2 m tall.
  - Bed: 0.4 m underdrain plenum with nozzle floor, 0.3 m support gravel, **0.7 m of 0.55 mm sand** (ε 0.42,
    ψ 0.8, ρ_s 2650). The media is WTP-B's, so its head-loss constants carry over.
- **Filtration rates.**

  | Condition | Rate |
  |---|---|
  | Average (50 m³/h, both filters in service) | 5.0 m/h |
  | Rated (60 m³/h) | 6.0 m/h |
  | One filter out, intake limited to 36 m³/h | 7.2 m/h |

  - Ten States Standards ask that the plant can meet design capacity with one filter out of service at ≤ 3 gpm/ft²
    (7.3 m/h) unless piloted (§4.3.1) [Verify]. Rather than size each filter for the full flow alone, PLC-02 asks
    PLC-01 to limit the intake to 36 m³/h while a filter is out (§7.3). The clear-well covers the shortfall (§3.6).
- **Flow control: influent flow splitting, variable level** (MWH ch. 11).
  - Each filter's inlet weir takes half the flow, and its outlet control weir sits 0.2 m above the sand, so no
    filter runs under negative head.
  - Each filter's water level rises as its bed clogs. Level and head loss are both measured:
    - LT-201A/B: 0–4.2 m above the filter floor.
    - DPT-202A/B: water above the bed to the underdrain plenum, 0–0.4 bar.
  - With one inlet shut, the other filter takes the whole flow.
- **Head loss** (P11):
  - The Carman–Kozeny clean media term is 0.42 m at 5 m/h and 20 °C (0.48 m at 15 °C, 0.63 m at 5 °C).
  - Underdrain and nozzles: 0.10 m at 5 m/h, in Q².
  - The deposit term grows with captured mass, using WTP-B's β = 2.2·10⁻³ m²/g.
  - The captured solids are raw TSS (1.5 mg/L per NTU) **plus the alum floc, 0.44 mg/L per mg/L of alum** (Cornwell
    sludge formula, AWWA 1987; MWH ch. 21) [Verify].
  - Terminal head loss: **0.19 bar (1.94 m)** across the bed and underdrain, out of the 2.3 m available between the
    outlet weir (+5.2) and the overflow (+7.5).
- **Run lengths** to terminal head loss at 5 m/h and 15 °C (sizing script):

  | Raw NTU | Alum mg/L | Solids g/m³ | Run (h) |
  |---|---|---|---|
  | 2 | 7 | 6.1 | 45 |
  | 5 | 10 | 11.9 | 23 |
  | 10 | 15 | 21.6 | 13 |
  | 15 | 20 | 31.3 | 9 |
  | 30 | 35 | 60.4 | 5 |

  At 5 °C and 5 NTU the run is 16 h. Practice is 24–72 h at low turbidity (MWH ch. 11). Short runs at 15–30 NTU are
  the high-turbidity event scenario. They are not a normal day.
- **Backwash** (P13): air scour, then a water wash.
  - **Drain-down:** with the influent and outlet shut, the washwater drain is opened, and the water above the
    trough lip runs off over the troughs in about 2–3 min. That is about 8 m³ to drain.
  - Filtering down to the outlet weir instead would take over an hour. The bed is at terminal head loss, so the time
    constant is A·Δh/Q = 5 × 1.94/(25/3600) s, about 23 min.
  - **Air:** 55 m/h (275 m³/h) for 3 min, with the water at the trough lip (0.6 m over the sand)
    [Assumed: air scour without a further filter-down].
  - **Water:** 36 m/h (180 m³/h) for 8 min, so **24 m³ per wash**, drawn from the clear-well. That is about 3.5× the
    minimum fluidisation velocity of the 0.55 mm sand (10.4 m/h at 20 °C by Wen–Yu), giving about 20–30 % expansion
    (Kawamura; MWH ch. 11).
  - Ten States asks for at least 15 gpm/ft² (37 m/h) of water [Verify]. With air scour, 36 m/h is the usual rate.
  - Fluidised-bed loss: (ρ_s − ρ)(1 − ε)L = 0.67 m.
  - Filter-to-waste follows: at least 10 min, at most 30 min, ending when AIT-203 is below 0.3 NTU for 2 min (US EPA
    IESWTR; Ten States).
- **P-203 backwash pump.**
  - End-suction, 1450 rpm, 7.5 kW 400 V, DOL; I_rated 14.7 A [Assumed: catalogue].
  - Curve: H = 9.6 − 4.94·10⁻⁵ Q² (m, m³/h).
  - Static lift from the clear-well level to the trough lip (+5.6 m), plus 0.67 m of fluidised bed, plus about
    0.5 m of underdrain and gravel, plus pipework.
  - HV-203, a balancing valve set at commissioning, sets 180 m³/h at the 75 % clear-well level. Across the 35–100 %
    band the rate stays within about ±6 %. The physics agent derives the valve K.
  - FT-204: backwash water flow, 0–300 m³/h.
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

### 3.5 Raw-turbidity design envelope

| Raw NTU | Status | What the plant does |
|---|---|---|
| ≤ 10 | Normal | Runs ≥ 13 h, ≤ 4 backwashes a day, clear-well within its band (§3.6) |
| 10–30 | Event | Runs 5–13 h. Backwash water rises to about 10–15 % of output and the clear-well falls toward its low alarm. Allowed for hours, not days. |
| > 30 for 10 min | Stop | PLC-01 stops the intake (ALM_AIT101_HH). Direct filtration cannot treat it [Assumed: 30 NTU stop limit]. Restart when below 25 NTU for 10 min. |

### 3.6 Stage 4: clear-well and disinfection (PLC-03)

- **T-301 clear-well.**
  - Reinforced concrete, **12.0 × 8.0 m** inside, overflow weir at 3.0 m: **288 m³**. Roof slab at +3.6 m carries
    the filters and the flocculator.
  - Serpentine baffles in **five compartments in series**. For N tanks in series, T10/T = 0.487, so the baffling
    factor is about 0.5 ("average" in the US EPA 1999 baffling-factor table [Verify: table number]).
  - LT-301 span 0–3.0 m (0–100 %).
- **Pump suction sump.** A 1.5 × 1.5 m sump, 1.0 m deep below the clear-well floor, in **compartment 5** (the last).
  - P-501A/B draw through downturned DN250 bellmouths, and P-203 through a DN300 bellmouth, each 0.2 m off the sump
    floor (−0.8 m).
  - Minimum submergence above the bellmouth (ANSI/HI 9.8): 0.40 m for P-501 at 70 m³/h and 0.58 m for P-203 at
    180 m³/h. Air entrainment therefore needs a level below −0.22 m, which is under the clear-well floor. Every
    alarm and switch level below sits well above it: LSLL-301 at 0.3 m keeps a margin of more than 0.5 m.
  - The suction pipes leave the clear-well through its walls at y = 0.15 m: P-501's through the east wall, P-203's
    through the front wall.
  - P-203 draws from compartment 5. In P15, compartment 5's outflow is demand plus backwash.
  - The sump's 2.25 m³ is not counted in the clear-well volume.
- **Levels.**

  | Level | % (m) | Meaning |
  |---|---|---|
  | LSHH-301 | 97 % (2.91 m) | Independent switch, hardwired to PLC-01 (stops the intake) as well as wired to PLC-03 |
  | High alarm | 90 % | |
  | Level setpoint | **75 %** (216 m³) | |
  | Backwash permit | **≥ 45 %** | The worst case starts a wash at the permit level at peak demand (65 m³/h). It takes 24 m³ of wash water, plus 16.5 min of the intake at its 36 m³/h limit, plus up to 30 min of filter-to-waste with half the inflow going to drain: **49.5 m³ (17.2 %)**. The level ends at 27.8 %, above CT low-low. |
  | Low alarm | 30 % | |
  | **CT low-low** | **25 %** (72 m³) | |
  | LSLL-301 | 10 % (0.3 m) | Independent switch protecting the pumps, hardwired to PLC-02 (P-203) and wired to PLC-03 (P-501) |

- **CT check.**
  - Criterion: free chlorine ≥ 0.5 mg/L after ≥ 30 min of contact at pH < 8, which is CT ≥ 15 mg·min/L
    (WHO GDWQ 4th ed.) [Verify: wording].
  - At the 25 % CT low-low level (72 m³) and the 70 m³/h CT design flow: T10 = 72/70 h × 0.487 × 60 = **30 min**.
    At the 1.0 mg/L outlet target, CT = 30 mg·min/L, twice the criterion.
  - The physics publishes `TRUTH_CT` = C_out × T10(V, Q_out) every step (P15).
- **Balancing.**
  - A 3-day simulation (throwaway sizing script) used the real wash outage:
    - the level PI with Kp 3 m³/h per % and Ti 3600 s
    - production 30–60 m³/h, limited to 36 m³/h for the 16.5 min of steps 2–6
    - 24 m³ of wash water
    - filter-to-waste for 20–30 min, with half the inflow to drain
    - a 45 % permit
    - demand 50 ± 30 %

    | Washes a day | Raw turbidity equivalent | Filter-to-waste | Clear-well range | Longest wait for the permit |
    |---|---|---|---|---|
    | 2 | 5 NTU | 20 min | 51–79 % | 0 |
    | 3.75 | 10 NTU | 20 min | 38–79 % | 0 |
    | 3.75 | 10 NTU | 30 min | 34–79 % | 0 |
    | 5 | 15 NTU | 20 min | 34–79 % | 84 min |
    | 1, forced to start at peak demand | | 30 min | 51–79 % | 0 |

  - Production is at the 60 m³/h limit for about half of each day. The plant runs at rated capacity through the
    demand peak.
  - At 10 NTU the minimum (34–38 %) is only 4–8 points above the 30 % low alarm. The physics and control agents
    confirm it on the real plant (P1). **If 10 NTU cannot stay alarm-free, it moves from the normal days to the
    event list**, and the coordinator records the change here.
- **Hypochlorite.**
  - NaOCl 10 % as available chlorine (100 g/L) [Assumed: delivered at 12–14 % and decayed in store].
  - T-401: 300 L, about 15 days at 0.8 L/h. LT-401.
  - **P-401A/B metering pumps:** duty/standby, diaphragm, 3.0 L/h at 100 % (6 mg/L at 50 m³/h).
  - The dose point is the clear-well inlet channel, after FT-301 (filtered water into the clear-well, 0–100 m³/h).
- **Chlorine model** (P15, P16).
  - Each compartment is a CSTR. Arrhenius bulk decay with k₂₀ 0.15/h and θ 1.08 (v2), so k = 0.10/h at 15 °C. The
    filtered turbidity adds an instant demand of 0.1 + 0.3 × NTU mg/L (v2).
  - At 50 m³/h and 75 % the mean residence is 4.3 h, and the outlet carries **0.66 of the inlet residual** at 15 °C.
    So a 1.5 mg/L inlet gives 1.0 mg/L final.
- **Analysers.**
  - AIT-401: free chlorine at the clear-well inlet after a mixing chamber, 0–5 mg/L. 60 s sample line plus a 30 s
    amperometric cell lag.
  - AIT-402: free chlorine in the final water (the high-lift discharge), 0–5 mg/L, same dead times.
  - AIT-403: pH of the final water, 0–14.

### 3.7 Stage 5: distribution (PLC-03)

- **P-501A/B high-lift pumps.** Duty/standby.
  - End-suction, 2 pole, 2900 rpm, each on its own VFD (VFD-501A/B). 15 kW 400 V motor, I_rated 27.5 A [Assumed:
    catalogue].
  - Curve: **H = 60 s² − 1.6·10⁻³ Q² (m, m³/h)**.
  - Flooded suction from the clear-well's last compartment.
- **Works outlet.** PT-501 (0–10 bar) and FT-502 (0–120 m³/h), on the outgoing DN150 main, 1.0 m above the floor.
  The pressure setpoint is **4.0 bar g** [Assumed: a small network with no service reservoir, direct pumping].
- **System curve seen by the pumps:** H = p_set/ρg + 1.0 − z_CW + 3.0·(Q/70)² m. The last term is the works pipework.
- **Network model** (P17): **Q = D(t) · (p_out/4.0 bar)^0.5**. Demand is pressure-dependent with the orifice
  exponent 0.5 (leakage and open taps; Wagner et al. 1988; Germanopoulos 1985) [Verify].
- **Results.**

  | Case | Value |
  |---|---|
  | Speed at 70 m³/h, clear-well 0.8 m | 93 % |
  | Speed at 50 m³/h, 2.2 m | 87 % |
  | Speed at 35 m³/h, 3.0 m | 83 % |
  | Full-speed flow at 4.0 bar | 92.6 m³/h (1.32× peak hour) |
  | Shaft power at 70 m³/h | 11.7 kW |

  The speed range is narrow because the static head dominates. That is normal for constant-pressure pumping.
  Minimum flow is about 30 m³/h at night, above about 30 % of BEP flow (HI 9.6.3).

### 3.8 Demand

- **D(t) = 50 × (1 + 0.30 × sin(2π(t/86400 − 0.30))) × SIM_DEMAND_SCALE m³/h.** That is 35–65 m³/h, with the peak
  near 13:00 sim time.
- A slow random wander of ±2 % (τ 15 min) is added [Assumed: one sinusoid stands in for the usual morning and
  evening peaks; WTP-B's daily-factor form].

### 3.9 Equipment list

| Tag | Equipment | Stage | PLC | Rating |
|---|---|---|---|---|
| T-101 | Raw-water tank | 1 | 01 | Ø 3.0 × 3.2 m, 21 m³ |
| XV-101 | Raw supply inlet valve (on/off) | 1 | 01 | DN100 butterfly |
| P-101A/B | Intake pumps, duty/standby | 1 | 01 | 4 kW, VFD-101A/B |
| T-102 | Coagulant day tank | 2 | 01 | 1000 L IBC, bunded |
| P-102 | Coagulant metering pump | 2 | 01 | 5 L/h diaphragm |
| MX-102 | Static mixer | 2 | — | DN100, 6 elements |
| T-103 | Flocculation tank | 2 | 01 | Ø 2.8 × 4.8 m |
| M-103 | Flocculator mixer and gearbox | 2 | 01 | 0.37 kW, 38:1, DOL |
| F-201A/B | Rapid gravity sand filters | 3 | 02 | 2.5 × 2.0 m each |
| XV-210..215A/B | Filter valves: influent, outlet, backwash water, air, washwater drain, filter-to-waste | 3 | 02 | pneumatic, on/off |
| P-203 | Backwash pump | 3 | 02 | 7.5 kW, DOL |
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
| P1 | **Sizing.** The plant meets the numbers in §3. A no-fault 24 h run at 5 NTU and one at 10 NTU keep: LT-301 within 30–85 % after the first hour, with TRUTH_CT ≥ 15 mg·min/L always; LT-101 within 35–90 %; the duty P-101 speed below 95 % for ≥ 95 % of the time; production ≤ 60 m³/h; no overflow on any tank. | Closed-loop specs `normal-24h-5ntu`, `normal-24h-10ntu`, `normal-24h-cold` and their rules (§10). Unit: the full-speed intake flow at z_T101 = 0.5 m is ≥ 63 m³/h; the P-501 full-speed flow at 4.0 bar is ≥ 1.3 × 65 m³/h. | Q1, F |
| P2 | **Mass balance** for every vessel: T-101, T-102, T-103, F-201A/B (water above the bed), the five clear-well compartments, T-401. ΔV = ∫(Q_in − Q_out − Q_overflow)dt within 0.1 %. **Works balance:** raw in = demand + overflows + washwater + filter-to-waste + ΔΣV, within 0.1 % over 24 h. Every overflow is reported as TRUTH_<TANK>_OVERFLOW (m³/h). | A unit test per vessel, plus rules `massBalance` on the TRUTH_ volumes and flows. | H6, Q2, Q3 |
| P3 | **Gravity cascade.** Floc to filters: free fall over the inlet weirs. Influent splitting: equal shares to the open inlets, all of it to one when the other is shut, and none when both are shut (the floc tank then rises to its overflow). Filter outflow follows its level above the outlet weir through the bed's resistance (P11), with filter storage (A dh/dt). A filter with its outlet and filter-to-waste valves shut passes nothing. Filter outflow reaches the clear-well only while the outlet valve is open. | Unit: two filters at equal deposit split 50/50; a shut inlet sends 100 % to the other; level rises with deposit at constant flow; zero flow with both outlets shut. | H6 |
| P4 | **One consistent operating point** for every centrifugal pump: flow, head, discharge pressure, shaft power and current from one solved point on H = H0 s² − K Q² against its system curve. Two pumps in parallel during a changeover share one header. Cavitation and air act by cutting the head and re-solving. | Unit, per pump: the discharge is on the system curve within 0.01 bar. In parallel, the combined Q is greater than one pump's and less than twice it. | H2 |
| P5 | **NPSH and submergence.** NPSHa from the tank level, p_v(T) (Antoine) and the suction loss; NPSHr per pump; minimum submergence S = D(1 + 2.3 Fr) (ANSI/HI 9.8). A pump drawing T-101 or the clear-well below S entrains air and loses prime; its current falls to no-load and its vibration and temperature rise. | Unit: NPSHa of P-101 at 0.5 m and 62 m³/h is 10.4 ± 0.5 m; P-501 drawing at 0.05 m shows air > 0.3 and current ≤ 1.1 × no-load. | H1, H5 |
| P6 | **Shaft power rises with flow** for radial pumps: P = s³ P₀ + s² c Q, with a shut-off power about 35–45 % of duty (Karassik §2.1). | Unit: dI/dQ > 0 at fixed speed for P-101, P-203 and P-501. | H3 |
| P7 | **Motors.** VFD motors (P-101A/B, P-501A/B): V = V_n s (V/f), I = √(I_mag² + I_torque²) with I_mag 30–40 % of rated, √3 V I PF = P_el within 1 %. A VFD ramps 0 → 100 % in 10 s. DOL motors (P-203, B-204, M-103, the dosing pumps): s = 1 when running, the same current model at V_n, plus a starting transient of 6 × I_rated decaying over 1 s [Assumed]. Motor data are per-machine spec objects (IEC 60034-1). | Unit: the power identity; the VFD ramp time; the DOL current settles within 2 s. | H7 |
| P8 | **Static mixer.** h_L = K v²/2g with K = 2.0; G = √(g h_L/(ν t)) (MWH ch. 9). The loss is in the intake system curve. | Unit: G at 62 m³/h and 15 °C is 3000 ± 150 s⁻¹. | new |
| P9 | **Flocculator.** P = N_p ρ N³ D⁵ at the impeller, G = √(P/(μ(T)V)), Gt = G·V/Q. The floc factor on removal is f_floc = min(1, Gt/Gt_design) with Gt_design = 6·10⁴. A stopped mixer gives f_floc = 0.3: in-line coagulation still forms some floc, so the coagulated pass rises by the factor m_floc = 1 + (1 − f_floc) = 1.7 (P10), and the works keeps running (C-01-6). The gearbox efficiency η_g (P20 wear) sets the motor's shaft load P/η_g. | Unit: G at 15 °C is 50 ± 2 s⁻¹, at 5 °C 43.5 ± 2; with the mixer stopped, filtered turbidity rises by the documented factor. | new |
| P10 | **Coagulation (jar-test relation).** The delivered dose D (mg/L) = 640 g/L × Q_P102 (L/h) / Q_FT101 (m³/h). Coagulation efficiency e(D) = (1 − exp(−3 D/D_opt))/(1 − exp(−3)), clamped 0–1, with D_opt = 5 + 1.0 × NTU_raw. The ripe-bed pass fraction is **pass = 0.50 − (0.50 − 0.015 × m_floc) × e(D)**, with m_floc from P9. That is 1.5 % at the optimum with good flocculation, 2.6 % with the mixer stopped (v2 P12, direct filtration 0.1–0.25 NTU), and 50 % with no coagulant (plain sand removes 20–60 % of uncoagulated turbidity: Q6, MWH ch. 11). Over-dosing is not modelled (accepted simplification; restabilisation is a charge-neutralisation effect, Amirtharajah and Mills 1982). Alum consumes 0.5 mg/L of alkalinity as CaCO₃ per mg/L. | Unit: at D_opt the pass is 0.015 ± 0.001 (0.0255 with the mixer stopped); at D = 0 it is 0.50; it is monotonic in D; pH falls 0.25–0.35 for 10 mg/L at an alkalinity of 50. | Q6, new |
| P11 | **Filter head loss** per filter: Carman–Kozeny laminar media term ∝ μ(T)·v, plus a nozzle term ∝ Q², times (1 + β σ_eff) on the media term. The deposit is the captured raw TSS plus the alum floc (0.44 g per g of alum). σ is in g/m². | Unit: ΔP(Q/2)/ΔP(Q) in 0.40–0.50 at a fixed deposit; run length at 5 NTU, 5 m/h, 15 °C is 23 ± 3 h; ΔP(5 °C)/ΔP(25 °C) on the media term is 1.6 ± 0.1. | Q5, Q8 |
| P12 | **Turbidity removal and ripening** per filter: filtered NTU = raw × pass(D, f_floc, σ) + ripening. The ripening spike is +0.6 NTU with τ 900 s after each wash (v2); breakthrough past σ_break. AIT-203A/B reads each filter's effluent, before the outlet / filter-to-waste split, with a 30 s cell lag. | Unit: a 5 → 15 NTU raw step moves the filtered value in proportion; ripening τ 900 ± 50 s. | Q6, Q7 |
| P13 | **Backwash with air scour.** Drain-down: influent and outlet shut, washwater drain open; the level falls over the trough lips by the weir equation Q = C_w L h^1.5 (C_w ≈ 1.8, L = 5 m of lip) to the trough lip, and the drained water is TRUTH_F201x_WASHWATER. Air scour at 55 m/h for 3 min breaks the deposit: the lift time constant during the following water wash falls from 120 s (water only) to 80 s [Assumed]. Water wash at 36 m/h; fluidised-bed DPT = (ρ_s − ρ)(1 − ε)gL = 0.066 bar (DPT reads negative while the flow is reversed and saturates per NE43). Washwater goes over the troughs to drain (TRUTH_F201x_WASHWATER). Fouling leaves the irrecoverable residual of v2. | Unit: 98 % of the deposit lifted after air + 8 min of water at fouling 0; with fouling 0.5, the post-wash clean ΔP rises run to run. | Q7 |
| P14 | **Air-scour blower (Roots).** Volumetric flow = displacement × N × (1 − slip), with slip ∝ √(Δp) (2–5 % at duty). Inlet pressure = atm − K_f (1 + 9·clog)·Q². Discharge pressure = the water depth over the nozzles + K_n Q². Mass flow ∝ p_in/T_in. Shaft power = Q (p_out − p_in)/η_v + friction. | Unit: inlet clog 0 → 1 lowers PT-206 and raises B204_CUR and shaft power (sign test); the mass flow falls; PT-205 changes < 2 %. | new |
| P15 | **Clear-well and CT.** Five CSTR compartments in series, each holding V/5 at the common level. Chlorine: dose and demand in compartment 1, Arrhenius decay in every compartment. TRUTH_CT = C_5 × T10 with T10 = 0.487 × V/Q_out. | Unit: the T10/T of the five-tank model's residence-time distribution is 0.487 ± 0.01; the chlorine mass balance closes to 0.1 %; TRUTH_CT matches the hand value at 75 % and 50 m³/h. | Q10, Q11 |
| P16 | **Analysers and pH.** Chlorine sample lines: 60 s dead time and 30 s cell lag (AIT-401, AIT-402). pH by the carbonate system from the raw alkalinity, less the alum's consumption, plus the NaOCl base (v2 P14). No artificial pH lag beyond the analyser's 30 s. Turbidimeters: 30 s. | Unit: a dose step reaches AIT-401 after 60 s; pH after alum and NaOCl matches §3.3 ± 0.05. | Q10, Q11 |
| P17 | **Distribution.** The duty P-501 solves against H_sys with the network's pressure-dependent demand Q = D(t)(p/p_ref)^0.5. With both pumps stopped, p_out decays to the network's static head (1.5 bar [Assumed]) with τ 30 s, standing in for the main's elasticity. The works outlet has a non-return valve per pump. | Unit: at a constant speed, raising D raises Q and lowers p; at 0 speed, Q = 0 and p falls to the static head. | new |
| P18 | **Temperature** (TT-101 or SIM_WATER_TEMP) drives μ (filters, mixer G, floc G), p_v (NPSH) and the decay constant k. | Unit: all three move the documented way between 5 °C and 25 °C. | Q12 |
| P19 | **Metering pumps.** Delivered = capacity × stroke% × (1 − wear) (P20); zero when stopped or the tank is below 2 %. Their electrical current is not published. | Unit: the delivered fraction at wear 0.3 is 0.70 ± 0.01. | new |
| P20 | **Degradation** follows §5: each SIM_ input moves the listed observables the listed way, and nothing else. | One unit test per row of §5.1 (a sign test on each listed tag; a no-change test on one unlisted tag). | new |
| P21 | **Instruments.** The industrial profile of v2 (a calibration error within half the accuracy per run, white repeatability noise), NAMUR NE43 saturation at 3.8–20.5 mA, and every REAL transmitter's `<TAG>_Q` written true every step. There is no skab profile in this plant. | Unit: saturation limits per tag; `_Q` written for every transmitter. | H9 |
| P22 | **Integration and determinism.** Exact exponential lags and OU steps; results within 1 % between dt = 1/60 and 1/240 s; two random streams from the `seed` param (physics, instruments), as v2. | Unit: dt independence on a 600 s run; the same seed gives identical traces. | H10 |

**Accepted simplifications** (state them in `docs/wtp3/physics.md`):

- the flow is algebraic in every pipe
- the filter bed's expansion is not modelled beyond the fluidised-bed ΔP
- the pH constants are at 25 °C
- the flocculator is one CSTR for G, with no floc-size model
- motor starting is a fixed transient, not a dynamic model
- the network is a single pressure-dependent demand with no hydraulic model of the mains

---

## 5. Degradation models and signatures

### 5.1 Wear-out modes (`SIM_` inputs written by `equipmentFault`)

Each one ramps 0 → 1. A wear fault has no `until`, because equipment does not heal when a window ends. The physics
also publishes the state it applied as `TRUTH_<same name without SIM_>` (for example `TRUTH_P101A_BEARING`), so a
dataset always has the label as a value.

The signatures follow the P-F interval of rolling-bearing failure (Moubray 1997; Randall 2011, ch. 5–6): **high-
frequency acceleration first, then velocity, then temperature, then current**.

| SIM_ tag | Machine | Physical change | Observable signature (direction, onset) | Source |
|---|---|---|---|---|
| SIM_P101A_BEARING, SIM_P101B_BEARING, SIM_P203_BEARING, SIM_P501A_BEARING, SIM_P501B_BEARING | Pump DE bearing | Outer-race defect growing | `_VIB_HF` (g RMS, 0.5–10 kHz band): rises from wear 0.1, ∝ wear^1.5 × speed. `_VIB_VEL` (mm/s RMS, 10–1000 Hz): rises from about 0.4 (bearing tones and harmonics entering the band). `_TBRG` (bearing housing °C): + up to 25 K at wear 1, from 0.5, with τ 20 min. `_CUR`: + up to 3 % from 0.6 (friction). Flow and pressure unchanged. | Randall 2011; Harris and Kotzalas 2006; v2 P10 form |
| SIM_B204_BEARING | Blower bearing | As above | B204_VIB_HF, B204_VIB_VEL, B204_TBRG, B204_CUR, with the same ordering. **Seen only while the blower runs** (3 min per backwash). | as above |
| SIM_M103_GEARBOX | Flocculator gearbox | Tooth wear and backlash | M103_VIB_VEL: gear-mesh component at 15 × shaft rate [Assumed: 15-tooth pinion] with sidebands, rising ∝ wear. M103_CUR: + up to 8 % from the efficiency loss (η_g 0.94 → 0.80). The motor is lightly loaded (79 W into the water on a 0.37 kW motor), so the current change is small, which is realistic. Impeller speed and G unchanged until wear 0.9; above it, intermittent tooth-skip bursts. | Randall 2011, ch. 4 (gear diagnostics); AGMA 6000-B96 [Verify] |
| SIM_P102_DIAPHRAGM | Coagulant metering pump | Diaphragm fatigue and check-valve leakage | **FT-102 falls at the same P102_SPEED_SP**. Delivered = command × (1 − wear). The effective dose falls, so the pass fraction rises (P10): AIT-203A/B rise after the floc and filter lag (about 30–40 min), then filter runs lengthen (less alum floc). | ANSI/HI 7.1–7.5; P10 |
| SIM_P401A_DIAPHRAGM, SIM_P401B_DIAPHRAGM | Hypochlorite metering pump | as above | The compound loop compensates. **P401x_SPEED_SP rises over the ramp at a steady AIT-401 and AIT-402.** The ratio of stroke rate to FT-301 creeps up. Past about wear 0.65 (stroke saturates at 100 % at peak flow) residuals fall, giving ALM_AIT401_LO. | v2 p302-wear-saturates |
| SIM_F201A_FOULING, SIM_F201B_FOULING | Filter media | Mudballs and an irrecoverable residual | Post-backwash clean DPT-202x and LT-201x rise run to run. Runs shorten. The other filter is unchanged. | v2 P13; MWH ch. 11 |
| SIM_B204_FILTER | Blower inlet filter-silencer | Dust loading | PT-206 falls (more vacuum, to about −50 mbar at 1). B204_CUR rises (+10–15 %). The air mass flow (TRUTH_B204_AIRFLOW) falls about 5 %. PT-205 is unchanged. Seen only while running. | P14; Roots blower theory (Bloch 2006, ch. 8) [Verify] |

### 5.2 Process inputs (`SIM_`, written by test `inputs` or `equipmentFault`)

| SIM_ tag | Range | Effect |
|---|---|---|
| SIM_RAW_TURBIDITY | NTU (0 = use the param) | Raw turbidity |
| SIM_WATER_TEMP | °C (0 = use the param) | Water temperature |
| SIM_DEMAND_SCALE | 0–2 (0 = 1) | Scales D(t) |

### 5.3 Single-device control faults (`SIM_`, a step by `equipmentFault`, `rampSeconds: 0.001`)

These are the workaround for G5. The CSV labels them `equipmentFault`. The column name tells them apart from wear.

| SIM_ tag | Effect in the physics |
|---|---|
| SIM_<MOTOR>_TRIP, for P101A, P101B, P203, B204, M103, P102, P401A, P401B, P501A, P501B | The drive or overload trips: the motor coasts down, `<MOTOR>_RUNNING` goes false, and for a VFD `<MOTOR>_FLT` goes true. It holds until the value returns to 0 and the PLC removes and reapplies the run command. |
| SIM_<VALVE>_STUCK, for XV101 and XV210A..XV215B | The valve stays where it is, and its limit switch reports the true position. |

### 5.4 Instrument faults

These are unchanged from v2 (the runner's kinds): `sensorDisconnect` (−25 % of span, `_Q` false), `sensorStuck`,
`sensorDrift`, `sensorNoise`. They act on the PLC side after the physics, on any REAL transmitter of §6.2, prefixed
or not (§2.1).

---

## 6. Instrument and tag list

### 6.1 Naming

- **ISA-5.1 instrument tag → OIP tag.** Drop the hyphen: LT-101 → `LT101`, AIT-203A → `AIT203A`.
- **Machine condition signals:** `<MACHINE>_<SIGNAL>`, with signal one of:
  - `CUR`: motor current, A
  - `VIB_VEL`: vibration velocity, mm/s RMS, 10–1000 Hz (ISO 10816)
  - `VIB_HF`: acceleration, g RMS, 0.5–10 kHz
  - `TBRG`: DE bearing housing temperature, °C
- **Owning PLC prefix:** none for PLC-01, `PLC02::` and `PLC03::` for the others. The tables below give the bare
  name and the owner, and the full tag is `<prefix><bare name>`.
- **Quality bit:** every REAL transmitter has `<TAG>_Q` (BOOL, true = good), written by the physics part and
  declared as a `VAR_INPUT` on its owning PLC. Diagnostics come from the AI channel (wire break, out of range); the
  bit has no I/O point of its own.
- **Never wired to a PLC:** `TRUTH_` and `SIM_` tags are bare (no prefix). No program declares them.

### 6.2 Analog transmitters (part → PLC). 50 channels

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
| M103_CUR | Flocculator motor current | 0–2 | A | 01 | PLC-01 AI-4.2 (MCC CT) |
| M103_VIB_VEL | Flocculator gearbox vibration velocity | 0–20 | mm/s | 01 | PLC-01 AI-4.3 |
| PLC02:: LT201A, LT201B | Filter water level above the filter floor | 0–100 (0–4.2 m) | % | 02 | RIO-02 AI-1.0 / 1.1 |
| PLC02:: DPT202A, DPT202B | Filter head loss (above bed → plenum) | 0–0.4 | bar | 02 | RIO-02 AI-1.2 / 1.3 |
| PLC02:: AIT203A, AIT203B | Filter effluent turbidity (per filter) | 0–5 | NTU | 02 | RIO-02 AI-1.4 / 1.5 |
| PLC02:: FT204 | Backwash water flow | 0–300 | m³/h | 02 | PLC-02 AI-4.0 |
| PLC02:: PT205 | Blower discharge pressure | 0–1.0 | bar g | 02 | PLC-02 AI-4.1 |
| PLC02:: PT206 | Blower inlet pressure (after the filter) | −100–20 | mbar g | 02 | PLC-02 AI-4.2 |
| PLC02:: P203_CUR | Backwash pump current | 0–30 | A | 02 | PLC-02 AI-4.3 (MCC CT) |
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
- 25 are process measurements and 25 are machine-condition channels.
- The condition channels are three per monitored rotating machine (HF acceleration, velocity, bearing temperature,
  per ISO 13373-1's monitoring of rolling-element machines), on five pumps and the blower. Current is also read from
  the drives and MCC on those six machines and on the flocculator, which has two channels (current, velocity).
- The five over 45 are the second bearing channel set on the standby pumps. Without it a duty/standby changeover
  would hide a machine from the dataset half the time.

### 6.3 Discrete feedbacks and switches (part → PLC, DI 24 V)

| Tag | Meaning | PLC | I/O point |
|---|---|---|---|
| ZSO101 | XV-101 open limit | 01 | PLC-01 DI-2.0 |
| LSHH101 | T-101 high-high (95 %) | 01 | PLC-01 DI-2.1 |
| P101A_RUNNING, P101B_RUNNING | Drive run relay | 01 | PLC-01 DI-2.2 / 2.3 |
| P101A_FLT, P101B_FLT | Drive fault relay | 01 | PLC-01 DI-2.4 / 2.5 |
| P102_RUNNING | Coagulant pump running | 01 | RIO-01 DI-3.0 |
| M103_RUNNING | Flocculator contactor auxiliary | 01 | PLC-01 DI-2.6 |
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
| M103_RUN | BOOL | Flocculator contactor | 01 | PLC-01 DO-3.3 |
| PLC02:: XV210A_OPEN..XV215B_OPEN | BOOL | Filter valve solenoids (12) | 02 | RIO-02 DO-4.0..4.5 (A), DO-5.0..5.5 (B) |
| PLC02:: P203_RUN | BOOL | Backwash pump contactor | 02 | PLC-02 DO-3.0 |
| PLC02:: B204_RUN | BOOL | Blower contactor | 02 | PLC-02 DO-3.1 |
| PLC03:: P401A_RUN, P401B_RUN | BOOL | Hypochlorite pump enable | 03 | RIO-03 DO-3.0 / 3.1 |
| PLC03:: P401A_SPEED_SP, P401B_SPEED_SP | REAL % | Stroke rate | 03 | RIO-03 AO-4.0 / 4.1 |
| PLC03:: P501A_RUN, P501B_RUN | BOOL | Drive run | 03 | PLC-03 DO-3.0 / 3.1 |
| PLC03:: P501A_SPEED_SP, P501B_SPEED_SP | REAL % | Drive speed reference | 03 | PLC-03 AO-5.0 / 5.1 |

Each PLC also has:

- an HMI input `RESET` (BOOL `VAR_INPUT`): `RESET`, `PLC02::RESET`, `PLC03::RESET`
- the tuning `VAR_INPUT`s of §7, which a test may write

### 6.5 TRUTH_ tags (part → dataset only; bare names; never declared in a program)

| Group | Tags (unit) |
|---|---|
| Flows | TRUTH_RAW_IN, TRUTH_FT101, TRUTH_FLOC_OUT, TRUTH_F201A_OUT, TRUTH_F201B_OUT, TRUTH_F201A_TO_WASTE, TRUTH_F201B_TO_WASTE, TRUTH_F201A_WASHWATER, TRUTH_F201B_WASHWATER, TRUTH_P203_FLOW, TRUTH_FT301, TRUTH_DEMAND, TRUTH_FT502 (m³/h); TRUTH_P102_DELIVERY, TRUTH_P401_DELIVERY (L/h) |
| Volumes (mass balance) | TRUTH_T101_VOLUME, TRUTH_T103_VOLUME, TRUTH_F201A_VOLUME, TRUTH_F201B_VOLUME, TRUTH_T301_VOLUME (m³); TRUTH_T102_VOLUME, TRUTH_T401_VOLUME (L) |
| Overflows | TRUTH_T101_OVERFLOW, TRUTH_T103_OVERFLOW, TRUTH_F201A_OVERFLOW, TRUTH_F201B_OVERFLOW, TRUTH_T301_OVERFLOW (m³/h) |
| Water quality | TRUTH_RAW_NTU, TRUTH_COAG_DOSE (mg/L), TRUTH_COAG_EFF (0–1), TRUTH_FLOC_G (s⁻¹), TRUTH_FLOC_GT, TRUTH_F201A_NTU, TRUTH_F201B_NTU, TRUTH_CL_INLET, TRUTH_CL_FINAL (mg/L), TRUTH_PH_FINAL, TRUTH_CT (mg·min/L), TRUTH_WATER_TEMP (°C) |
| Filter state | TRUTH_F201A_SIGMA, TRUTH_F201B_SIGMA, TRUTH_F201A_SIGMA_IRR, TRUTH_F201B_SIGMA_IRR (g/m²) |
| Machine state | TRUTH_<PUMP>_CAVITATION, TRUTH_<PUMP>_AIR (0–1) for P101A, P101B, P203, P501A, P501B; TRUTH_B204_AIRFLOW (Nm³/h); TRUTH_M103_GEAR_EFF (0–1) |
| Degradation applied | TRUTH_P101A_BEARING, TRUTH_P101B_BEARING, TRUTH_P203_BEARING, TRUTH_P501A_BEARING, TRUTH_P501B_BEARING, TRUTH_B204_BEARING, TRUTH_M103_GEARBOX, TRUTH_P102_DIAPHRAGM, TRUTH_P401A_DIAPHRAGM, TRUTH_P401B_DIAPHRAGM, TRUTH_F201A_FOULING, TRUTH_F201B_FOULING, TRUTH_B204_FILTER (0–1) |

---

## 7. Control philosophy

Common rules for all three programs. They carry over from WTP-B's control-v2.md, where they are proven.

- **Function blocks** in `plc/lib.st`, shared by all three controllers:
  - `ALARM_LIMIT`: on-delay and deadband, not latched.
  - `SIGNAL_FAULT`: `_Q` false, or more than 2 % outside the span, latches until RESET with a good signal, and keeps
    the last good value.
  - `PI_AW`: clamping anti-windup; holds its output while `RUN` is false; bumpless.
  - New:
    - `DUTY_STANDBY` (§7.1)
    - `HEARTBEAT_TX`: a counter that increments once a second
    - `HEARTBEAT_RX`: stale when unchanged for `STALE_S`
    - `MOTOR_MON`: command/feedback discrepancy (5 s), drive fault, vibration and bearing-temperature trips
- **Latches.** Faults and trips latch until that PLC's RESET. In each latch the reset is evaluated before the set.
- **Alarm practice.** ISA-18.2 on-delays and deadbands, with EEMUA 191 starting values: level 60 s, pressure 15 s,
  analysers 60 s.
- **Normal-day alarms.** A normal day raises none. The status tags (`*_ACTIVE`, `*_DUTY_IS_A`, `*_STEP`) are not
  alarms.
- **Vibration and bearing-temperature limits.**
  - Vibration: alarm at normal mean + 3σ and trip at + 6σ, pooled over seeds and a normal day at the machine's normal
    operating points, as in v2. The tests workstream derives them from baseline runs and documents them in
    `docs/wtp3/control.md`. Each limit is capped by the zone C/D boundary of ISO 10816-7 for its pump category
    [Verify: zone values].
  - Bearing temperature: alarm at 85 °C, trip at 95 °C [Assumed: rolling-bearing practice; ambient 25 °C, normal
    55–65 °C].
  - A trip needs the signal's `_Q` good; a bad condition signal never trips a machine. It alarms
    (`ALM_<MACHINE>_CM_FAULT`).
- **Tuning inputs.** Every tuning value a test may need to shorten is a `VAR_INPUT` with a default. Examples:
  `ROTATE_H`, `BW_WATER_S`, `FTW_MAX_S`, `RUN_MAX_H`.

### 7.1 Duty/standby (P-101A/B, P-401A/B, P-501A/B)

- **Start state:** A is duty.
- **Planned rotation.**
  - When the duty's running time since the last change reaches `ROTATE_H` (VAR_INPUT, default **8 h**), and no
    backwash is in steps 2–7, no alarm stands on either machine, and the standby is available:
    1. start the standby at the duty's present speed reference (stroke for dosing);
    2. when the standby's run feedback has been true for 10 s, stop the old duty;
    3. the controller (flow, pressure or chlorine) owns the new duty's speed from then on, bumpless.
  - [Assumed: 8 h rather than the usual 24–168 h, so every 24 h dataset holds at least two planned changeovers, even
    when a wash defers one.]
  - A planned rotation raises **no alarm**. Its status tag `<PAIR>_ROTATING` is true during the overlap.
  - The intake PI and the pressure PI hold their integral for the 10 s overlap.
- **Changeover on fault.**
  - Duty fault: any of `_FLT`, command/feedback discrepancy 5 s, vibration trip, bearing temperature trip, or a
    dosing pump with its run feedback lost. The standby starts at once (pumps) and the failed machine's fault
    latches (`ALM_<M>_TRIP`).
  - A changeover on fault raises `ALM_<PAIR>_CHANGEOVER`: not latched, on for 60 s. A planned rotation does not.
  - If the standby is not available too, `ALM_<PAIR>_BOTH_FAILED` latches.
- **Availability:** not tripped, not latched, RESET clears.

### 7.2 PLC-01: intake and coagulation (top-level code, task T01)

**Loops**

| Loop | Measured | Manipulated | Setpoint | Tuning (starting values; the control agent tunes against the real plant and documents the result) |
|---|---|---|---|---|
| T-101 level (on/off) | LT101 | XV101_OPEN | Open below 40 %, close above 85 % | Hysteresis, as v2 |
| Intake flow (PI) | FT101 | Duty P101x_SPEED_SP, 70–100 % | `FLOW_SP = clamp(min(RX03_PROD_SP, RX02_FLOW_LIMIT), 30, 60)` m³/h | Kp 0.4 %/(m³/h), Ti 15 s. The flow follows the speed within the 10 s VFD ramp, so the PI is ramp-limited; SIMC (Skogestad 2003) for a first-order process with τ ≈ 5 s gives Ti ≈ 15–20 s. Integrator starts at **85 %** (the 50 m³/h point, §3.2). |
| Coagulant (flow-paced, open loop) | FT101, AIT101 | P102_SPEED_SP | `stroke% = DOSE_SP × FT101 / (640 × 5.0) × 100`, with `DOSE_SP = clamp(5 + 1.0 × AIT101, 8, 40)` mg/L | Feed-forward only; FT102 verifies it (C-01-4). A bad AIT101 holds the last good dose; a bad FT101 uses `FLOW_SP`. |

**Interlocks and protection**

| # | Trigger | Action |
|---|---|---|
| C-01-1 | LT101 bad, LSHH101, or no intake pump running for 60 s | Close XV-101 (fail-safe inlet, Q3). LSHH101 latches until RESET. |
| C-01-2 | Intake permissive | LT101 > 25 % (restart > 30 %; air is drawn in below 23 %, §3.2); LSHH301_HW false; not `ALM_AIT101_HH`; `RX02_FLOW_LIMIT` > 0; no works stop (C-01-4). Without it, stop the duty and hold the PI. |
| C-01-3 | No-flow | Running ≥ 20 s and FT101 good and FT101 < 20 % of the expected flow at that speed for 10 s: duty trip and changeover (dry run, HI 9.6.1). |
| C-01-4 | Coagulant | FT102 < 80 % of the expected flow (stroke × 5.0 L/h) for 5 min while P-102 runs: `ALM_P102_DOSE_LO`. FT102 < 50 % for 15 min, or LT102 < 5 %, or P-102 tripped: `ALM_COAG_FAIL`, a **works stop**: the intake stops, and restarts after RESET when the condition is clear. Untreated water must not reach direct filters [Assumed: plant practice]. A bad FT102 (`_Q`) alarms only. |
| C-01-5 | Raw turbidity | AIT101 > 30 NTU for 10 min (good): `ALM_AIT101_HH`, intake stops. It clears below 25 NTU for 10 min. A bad AIT101 alarms (`ALM_AIT101_FAULT`) and holds the last dose. |
| C-01-6 | Flocculator | M-103 runs whenever an intake pump runs, and for 10 min after. A trip gives `ALM_M103_TRIP`; the intake keeps running (in-line coagulation still works, P9). |
| C-01-7 | Link stale | §8.3 |

**Alarms**

ALM_LT101_FAULT, ALM_LT101_LL (25 %, 60 s), ALM_LT101_HH (90 % or LSHH101), ALM_FT101_FAULT, ALM_AIT101_FAULT,
ALM_AIT101_HH, ALM_P101A_TRIP, ALM_P101B_TRIP, ALM_P101_CHANGEOVER, ALM_P101_BOTH_FAILED, ALM_P101_NOFLOW,
ALM_P101A_VIB_HI, ALM_P101B_VIB_HI (velocity or HF over its alarm limit, 60 s), ALM_P101A_TBRG_HI,
ALM_P101B_TBRG_HI, ALM_P101A_CM_FAULT, ALM_P101B_CM_FAULT, ALM_P102_DOSE_LO, ALM_COAG_FAIL, ALM_LT102_LO (15 %),
ALM_M103_TRIP, ALM_M103_VIB_HI, ALM_M103_CUR_HI (+15 % over its normal value, 10 min), ALM_LINK12, ALM_LINK13.

Status: P101_DUTY_IS_A, WORKS_STOP, FLOW_SP (REAL).

### 7.3 PLC-02: filtration (PROGRAM Filtration, task T02)

**Backwash triggers** per filter x (A, B). Each latches a request `BW_REQ_x`.

| Trigger | Condition | Source |
|---|---|---|
| Head loss | DPT202x > 0.19 bar for 60 s (DPT202x good), or LT201x > 86 % (3.6 m) for 60 s (LT201x good) | MWH ch. 11 terminal head loss; the level is the backup |
| Effluent turbidity | AIT203x > 0.5 NTU for 5 min, in service | US EPA IESWTR individual filter trigger |
| Run time | `RUN_MAX_H` (default 72 h) since the last wash | Ten States; also the fallback with both head-loss signals bad |

**Start permissive** (all must hold):

- the other filter is in service (step 0)
- 2 h since the last backwash of either filter, and 4 h since this filter's last
- `RX03_BW_PERMIT` true and fresh
- intake flow confirmed at or under the limit: `RX01_FT101` ≤ 38 m³/h, or 180 s since the limit was asserted when
  link 12 is stale
- no valve, P-203 or B-204 fault
- LSLL301_HW false

If both filters ask, the one with the higher DPT goes first.

**Sequence** (`BW_STEP_x`, `BW_ACTIVE` true in steps 2–8):

| Step | Outputs (filter x) | Ends when | Why |
|---|---|---|---|
| 0 In service | XV210 open, XV211 open, the rest shut | A request meets the permissive | |
| 1 Limit | Assert `TX_FLOW_LIMIT` = 36 m³/h and `TX_BW_REQ` | Permissive met (above) | N-1 filtration rate (§3.4) |
| 2 Drain down | XV210 and XV211 shut, XV214 open (washwater drain); the other filter takes the flow | LT201x ≤ 49 % (2.05 m, 5 cm over the trough lip) → step 3; not reached in 8 min → `ALM_F201x_DRAIN` and abort to safe | Lower the water to the trough lip for the air scour |
| 3 Air scour | XV213 open, B-204 on (XV214 stays open) | `AIR_S` (default 180 s) | Break the deposit (MWH ch. 11) |
| 4 Air off | B-204 off, XV213 shut | 20 s | Let the air clear |
| 5 Water wash | XV212 open, P-203 on | `BW_WATER_S` (default 480 s); abort to step 6 on LSLL301_HW, P-203 trip, or FT204 < 150 m³/h for 30 s | 36 m/h, 20–30 % expansion |
| 6 Settle | P-203 off, XV212 shut, then XV214 shut | 120 s | Restratify |
| 7 Filter-to-waste | XV210 open, XV215 open; `TX_FLOW_LIMIT` back to 60 (both filters accept water again, 6 m/h each) | ≥ 600 s and AIT203x < 0.3 NTU for 120 s; or `FTW_MAX_S` (1800 s) | Ripening to waste (IESWTR) |
| 8 Return | XV215 shut, then XV211 open | ZSC215x made, XV211 open; clear the requests, reset the run timer | |

- **Valve faults.** Command and limit switch disagree for 15 s: `ALM_XV2nnx_FAIL`, latched. In steps 2–7 the
  sequence goes to a safe state: blower and pump off, XV212/213 shut, XV214 shut, XV210 shut. The filter stays out
  of service until RESET. The flow limit stays at 36 while the filter is out.
- **Both filters out** (a fault during a wash, or both inlets shut): `TX_FLOW_LIMIT = 0`, so PLC-01 stops the
  intake, and `ALM_FILTERS_OUT` is raised.
- **Signal faults.**
  - A bad DPT202x: `ALM_DPT202x_FAULT`; the level trigger and the run-time trigger cover it.
  - DPT above 0.19 bar within 30 min of a wash: `ALM_DPT202x_FAULT` latched (v2).
  - A bad AIT203x: alarm only, and the filter-to-waste step runs to `FTW_MAX_S`.

**Alarms**

ALM_DPT202A_HI, ALM_DPT202B_HI (above trigger while a request is held off), ALM_DPT202A_FAULT, ALM_DPT202B_FAULT,
ALM_LT201A_FAULT, ALM_LT201B_FAULT, ALM_LT201A_HH, ALM_LT201B_HH (95 %), ALM_AIT203A_HI, ALM_AIT203B_HI (> 0.3 NTU,
in service, 60 s), ALM_XV210A_FAIL … ALM_XV215B_FAIL (12), ALM_P203_TRIP, ALM_P203_VIB_HI, ALM_P203_TBRG_HI,
ALM_BW_FLOW_LO, ALM_B204_TRIP, ALM_B204_VIB_HI, ALM_B204_TBRG_HI, ALM_B204_INLET_LO (PT206 < −35 mbar while running,
10 s), ALM_FILTERS_OUT, ALM_BW_HELD (a request held longer than 2 h), ALM_LINK12, ALM_LINK23.

Status: BW_ACTIVE, BW_STEP_A, BW_STEP_B (INT), TX_FLOW_LIMIT.

### 7.4 PLC-03: clear-well, disinfection, distribution (PROGRAM ClearwellDist, task T03)

**Loops**

| Loop | Measured | Manipulated | Setpoint | Tuning |
|---|---|---|---|---|
| Clear-well level (PI) | LT301 | `TX_PROD_SP`, 30–60 m³/h, to PLC-01 | 75 % | Kp 3 m³/h per %, Ti 3600 s (§3.6). Integrator starts at **50 m³/h**. It holds while `RX01_INTAKE_RUN` is false or link 13 is stale, and it clamps to `RX02_FLOW_LIMIT` (relayed by PLC-01 as `RX01_FLOW_LIMIT`) so it does not wind up during a backwash. |
| Chlorine inner (compound) | AIT401 | Duty P401x_SPEED_SP | `CL_IN_SP` | `stroke = ratio × FT301`; a PI trims the ratio (Kp 0.3, Ti 600 s, as v2's compound loop on a 90 s dead time). |
| Chlorine outer (slow) | AIT402 | `CL_IN_SP`, clamped 1.0–2.5 mg/L | 1.0 mg/L | PI, Kp 0.3, Ti 4 h. The clear-well's residence time is 3–5 h. The integrator starts at 1.5 mg/L. |
| Outlet pressure (PI) | PT501 | Duty P501x_SPEED_SP, 60–100 % | 4.0 bar | Kp 4 %/bar, Ti 10 s [Assumed; the control agent tunes it]. Integrator starts at **88 %**. |

**Interlocks and protection**

| # | Trigger | Action |
|---|---|---|
| C-03-1 | LT301 bad | `ALM_LT301_FAULT`; `TX_PROD_SP` holds its last value for 10 min, then goes to 45 m³/h. LSHH301 and LSHH301_HW still protect against overflow. |
| C-03-2 | LSLL301 | Stop the high-lift pumps (dry-run protection) and latch `ALM_LT301_LL_SW` until RESET. LSLL301_HW stops P-203 on PLC-02 independently. |
| C-03-3 | CT | LT301 < 25 % for 60 s: `ALM_CT_LOW` (the clear-well is below its CT volume at design flow). LT301 < 30 %: `ALM_LT301_LO`. No trip: supply continuity comes first. The alarm tells the operator that disinfection credit is at risk (WHO GDWQ). |
| C-03-4 | Chlorine | AIT402 < 0.5 mg/L for 5 min: `ALM_AIT402_LO`. AIT402 > 4.0 mg/L: `ALM_AIT402_HI` (US EPA MRDL). AIT401 < 0.8 or > 3.0: `ALM_AIT401_LO`/`_HI`. A bad analyser freezes its loop's output (flow-paced at the last good ratio, Q9). |
| C-03-5 | Dosing permissive | LT401 > 5 % (restart 8 %) and FT301 good and > 5 m³/h (no dosing into a still clear-well) |
| C-03-6 | High-lift | Low pressure PT501 < 3.5 bar for 30 s: `ALM_PT501_LO`. High > 5.0 bar for 5 s: `ALM_PT501_HI`, speed held at minimum. With the duty running ≥ 20 s and FT502 < 5 m³/h for 60 s: `ALM_P501_NOFLOW`, duty trip and changeover. |
| C-03-7 | Backwash permit | `TX_BW_PERMIT = LT301 good AND LT301 ≥ 45 % AND NOT LSLL301` (§3.6, worst case) |

**Alarms**

ALM_LT301_FAULT, ALM_LT301_LO, ALM_CT_LOW, ALM_LT301_HI (90 %), ALM_LT301_HH (LSHH301), ALM_LT301_LL_SW,
ALM_FT301_FAULT, ALM_AIT401_FAULT, ALM_AIT402_FAULT, ALM_AIT401_LO, ALM_AIT401_HI, ALM_AIT402_LO, ALM_AIT402_HI,
ALM_AIT403_LO (6.5), ALM_AIT403_HI (8.5) (WHO pH range), ALM_LT401_LO, ALM_P401A_TRIP, ALM_P401B_TRIP,
ALM_P401_CHANGEOVER, ALM_P401_BOTH_FAILED, ALM_P501A_TRIP, ALM_P501B_TRIP, ALM_P501_CHANGEOVER,
ALM_P501_BOTH_FAILED, ALM_P501_NOFLOW, ALM_P501A_VIB_HI, ALM_P501B_VIB_HI, ALM_P501A_TBRG_HI, ALM_P501B_TBRG_HI,
ALM_P501A_CM_FAULT, ALM_P501B_CM_FAULT, ALM_PT501_LO, ALM_PT501_HI, ALM_PT501_FAULT, ALM_LINK13, ALM_LINK23.

Status: P401_DUTY_IS_A, P501_DUTY_IS_A, TX_PROD_SP, CL_IN_SP.

### 7.5 Pressure transmitter fault (C-03-8)

A bad PT501 means the pressure loop cannot run. The duty P-501 holds its last good speed. `ALM_PT501_FAULT` is
raised. The standby is not started. [Assumed: hold-last is safer than full speed against a closed network.]

### 7.6 Start-up and the scenario start state (the lesson of F)

Every normal scenario starts at the normal operating point. No loop has an error to work off in the first hour.

| Item | Start value | Where it is set |
|---|---|---|
| T-101 | 60 % | `ww.plant` param `t101StartPct` |
| T-102, T-401 | 80 % | params |
| T-103 | full to its outlet (floc WL +8.1) | physics init |
| Clear-well | **75 %** (the level setpoint), chlorine profile at steady state for 1.5 mg/L at the inlet (1.5 → 1.0 across the five compartments) | params `t301StartPct`, `clInletStart` |
| F-201A deposit | **0.25 × terminal** (about 340 g/m²) | param `depositStartA` |
| F-201B deposit | **0.65 × terminal** (about 885 g/m²) | param `depositStartB`. Staggered so the first washes fall about 9 h apart at 5 NTU and never together. |
| Filter levels | equilibrium for their deposits at 25 m³/h each | physics init |
| P-101A, P-501A, P-401A | duty; P-101A at 85 %, P-501A at 88 %, P-401A at the 50 m³/h ratio | PLC initial values (`VAR … := …`), which are also the PI integrators' initial values |
| P-101B, P-501B, P-401B | standby, stopped | |
| M-103, P-102 | running | |
| Backwash steps | 0, both filters in service; run timers at the deposit-equivalent hours | PLC initial values |
| Heartbeat monitors | not stale for the first 10 s (grace) | PLC |

- **Step 0.** The physics part's motors start at zero speed and ramp up when the first scan commands them. The VFD
  ramp is 10 s, and the intake PI's flow error during the ramp is held by an initial 20 s hold.
- **Normal checks** start at 600 s. Clear-well and production checks start at 3600 s.
- **Fault onsets.** No fault spec injects before 600 s.

### 7.7 What each PLC does when a link is lost

See §8.3. A lost link never trips the works by itself. Each PLC goes to a predefined safe value, and alarms.

---

## 8. Inter-PLC interface

### 8.1 Mechanism

- **Link parts.** Three placements of one part type, `ww.link`: **LINK-12**, **LINK-13** and **LINK-23**, with part
  ids `link12`, `link13`, `link23`.
- **Channels.** Each has eight BOOL and eight REAL channels per direction, as tag params: `bAtoB1..8`, `bBtoA1..8`,
  `rAtoB1..8`, `rBtoA1..8`. Each channel has an `In` tag (the source PLC's `VAR_OUTPUT`) and an `Out` tag (the
  destination's `VAR_INPUT`). Unused channels are blank.
- **Copying.** The part copies every channel every physics step. A value therefore crosses in one source scan plus
  one step, about 0.1 s. That stands in for a 100 ms PROFINET I-Device exchange or S7 PUT/GET [Assumed: the real
  link type].
- **Link loss.** `commsLoss` with `part: "link23"` drops one link. `outputs` and `inputs` (hold or off) say what the
  receiving inputs see.
- **Naming.**
  - The source PLC's output is `TX_<NAME>`.
  - The destination's input is `RX<src>_<NAME>`, for example `PLC03::RX02_BW_REQ`.
  - Heartbeats: each PLC publishes `TX_HB` (INT 0–9999, +1 per second) once. Each link carries it to both peers as
    `RX<src>_HB`.

### 8.2 Exchanged signals

| Link | From → to | Source tag | Destination tag | Type | Meaning | If stale (§8.3) |
|---|---|---|---|---|---|---|
| 12 | 01 → 02 | TX_HB | PLC02::RX01_HB | INT | Heartbeat | — |
| 12 | 01 → 02 | TX_FT101 | PLC02::RX01_FT101 | REAL | Intake flow, confirms the flow limit before a backwash | Use 180 s after asserting the limit |
| 12 | 02 → 01 | PLC02::TX_HB | RX02_HB | INT | Heartbeat | — |
| 12 | 02 → 01 | PLC02::TX_FLOW_LIMIT | RX02_FLOW_LIMIT | REAL | Maximum intake flow the filters accept: 60; 36 while a filter is out (wash steps 2–6, or out on a fault); 0 when none accepts water | 36 m³/h: assume a filter may be out |
| 13 | 01 → 03 | TX_HB | PLC03::RX01_HB | INT | Heartbeat | — |
| 13 | 01 → 03 | TX_INTAKE_RUN | PLC03::RX01_INTAKE_RUN | BOOL | An intake pump runs | Treat as true; hold the level integrator |
| 13 | 01 → 03 | TX_FLOW_LIMIT | PLC03::RX01_FLOW_LIMIT | REAL | PLC-01's effective limit (relay of RX02_FLOW_LIMIT, or its own fallback) | 36 |
| 13 | 03 → 01 | PLC03::TX_HB | RX03_HB | INT | Heartbeat | — |
| 13 | 03 → 01 | PLC03::TX_PROD_SP | RX03_PROD_SP | REAL | Production flow setpoint, m³/h | Hold the last value for 10 min, then 45 m³/h |
| 23 | 02 → 03 | PLC02::TX_HB | PLC03::RX02_HB | INT | Heartbeat | — |
| 23 | 02 → 03 | PLC02::TX_BW_REQ | PLC03::RX02_BW_REQ | BOOL | A backwash waits for the permit (HMI and dataset) | False |
| 23 | 02 → 03 | PLC02::TX_BW_ACTIVE | PLC03::RX02_BW_ACTIVE | BOOL | A wash draws from the clear-well | False |
| 23 | 03 → 02 | PLC03::TX_HB | PLC02::RX03_HB | INT | Heartbeat | — |
| 23 | 03 → 02 | PLC03::TX_BW_PERMIT | PLC02::RX03_BW_PERMIT | BOOL | The clear-well has room for a wash and keeps its CT volume | **False**: no new backwash starts. A wash already past step 2 completes; LSLL301_HW protects P-203. |

Update rate: every scan of the source (100 ms). Hardwired signals that do not depend on any link: LSHH301_HW
(→ PLC-01) and LSLL301_HW (→ PLC-02).

### 8.3 Staleness

- **Detection.** `HEARTBEAT_RX`: a link is stale when its `RX<src>_HB` has not changed for **5 s** (five heartbeat
  periods). It is healthy again after **3 s** of changes. While stale, `ALM_LINKnm` is raised on both ends that can
  see it; it is not latched, with a 5 s on-delay, so a link that recovers clears itself.
- **Fallbacks.** Every `RX_` value used by the logic goes through a "fresh or fallback" selector with the fallback in
  the table above. Under `commsLoss` `hold` the inputs freeze, so the heartbeat stops and goes stale. Under `off` they
  read 0, so the heartbeat stops too. Both were proved in the probe.
- **Whole-network loss** (all three links): PLC-01 runs at its fallback (36 m³/h limit, held then 45 m³/h production,
  so 36). PLC-02 starts no wash. PLC-03 controls chlorine and pressure locally. Overflow and dry-run protection
  remain on the hardwired switches.

---

## 9. Layout

The hall is laid out in world metres. +X is downstream (west → east), +Y is up, and +Z is the front, the camera
side, where tag plates face. The building is OIP's built-in building, **4 × 3 × 1 sections: 40 × 30 m, 12 m eave**,
centred at (0, 0, 0). The inside wall faces are at x = ±19.8 and z = ±14.8: the same 0.2 m offset as v2's
building in plant-layout.md [Verify on the placed building].

These positions are the contract. `parts/_shared/wwLayout.js` exports them (§11). A change goes through the
coordinator, so the visuals, piping and instruments agents never move each other's equipment.

### 9.1 Plan (top view, x →, z ↓ toward the front)

```
 z=-15 ┌──────────────────────────────── back wall ─────────────────────────────────────┐
       │ [CP-01 + VFD-101A/B + MCC-01]      [CP-02 + MCC-02]      [CP-03 + VFD-501A/B]    │  cabinets, fronts at z=-14.2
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
| T-103 flocculator | (−4.0, 3.6, −4.0) | Ø 2.8, h 4.8 | Mixer bridge and drive on top, drive top about +9.3 |
| Influent channel and splitter box | (−1.6, 7.3, −4.0) | 1.0 × 2.0 | Weirs at +7.7 to each filter |
| F-201A | (0.6, 3.6, −5.0) | 2.5 × 2.0, h 4.2 | Troughs along x |
| F-201B | (3.6, 3.6, −5.0) | 2.5 × 2.0, h 4.2 | 0.5 m between the boxes |
| Filter pipe gallery (valves XV-210..215A/B) | z −3.6 … −2.4 on the roof, x −0.6 … 4.8 | | Valves at y 3.9–5.5 |
| Roof walkway | z −2.2 … −0.6 on the roof, handrail at +4.7 | 1.6 m | Over the gallery front |
| Filter top platform | +7.8 over the filters, z −6.3 … −3.7 | grating, handrail +8.9 | Lights at ≥ +10.5 |
| Stair to the roof | x 6.8 … 8.0, z −1.0 … +4.0, rising to +3.6 | 1.2 m wide | Pitch about 36° (3.6 m over 5.0 m) |
| P-203 backwash pump | (2.5, 0, 2.0) | 1.8 × 0.8 | Suction from the compartment-5 sump through the front wall (z = 0.3) at y 0.15; riser to the roof gallery at x 2.5 |
| B-204 blower in acoustic hood | (−2.5, 0, 2.2) | 1.8 × 1.3 × 1.6 h | Inlet filter on the hood's west face; air main up to the gallery |
| P-501A | (9.5, 0, −6.6) | 2.0 × 0.8, plinth 0.25 | Suction from the compartment-5 sump through the east wall (x = 6.3) at y 0.15 (§3.6) |
| P-501B | (9.5, 0, −4.0) | 2.0 × 0.8, plinth 0.25 | |
| Outgoing main, FT-502, PT-501, NRVs | x 11.5 … 20, y 1.0, z −5.3 | DN150 | Leaves through the east wall at z = −5.3 |
| AIT-402/403 sample panel | (13.0, 0, −2.0) | 1.0 × 0.4 wall panel | Fed from the outgoing main |
| T-401 hypochlorite tank in bund | (14.0, 0, 6.0) | Ø 0.8, h 1.0; bund 2.5 × 2.0 | Dock door on the east wall at z = 6 |
| P-401A/B + panel | (12.4, 0.8, 5.4) / (12.4, 0.8, 6.6) | on the bund wall | Dosing line to the clear-well inlet on the roof |
| AIT-401 sample panel | on the roof, (−0.2, 3.6, −1.4) | 0.8 × 0.4 | Clear-well inlet sample |
| FT-301 | in the filtered-water drop, (2.1, 2.0, −6.0) | DN150 | |
| CP-01 + VFD-101A/B + MCC-01 | front face at z = −14.2 (0.6 deep, back at −14.8), x −17.0 … −12.6 | line-up 4.4 m (PLC 1.2, 2 VFDs 0.6 each, MCC 2.0) | HMI-01 on the PLC door |
| CP-02 + MCC-02 | front at z = −14.2, x −2.0 … 2.0 | PLC 1.2, MCC 2.8 (P-203, B-204 starters) | HMI-02 on the PLC door |
| CP-03 + VFD-501A/B | front at z = −14.2, x 12.0 … 16.0 | PLC 1.2, 2 VFDs 0.8 each, MCC 1.2 | HMI-03 on the PLC door |
| RIO-01 | (−12.0, 1.4, −10.6), on a rack post | 0.6 × 0.6 box | |
| RIO-02 | on the roof gallery rail, (4.9, 5.0, −2.4) | 0.6 × 0.6 | |
| RIO-03 | (12.0, 1.4, −10.6), on a rack post | 0.6 × 0.6 | |
| Pipe rack | z −11.0, x −18 … 18, posts every 6 m | steel top +4.5 | Cable ladders: instrument +3.2, power +3.6 |
| LINK-12/13/23 parts | Inside the cabinets: CP-01 (link12), CP-03 (link13, link23) | no geometry beyond a small network switch | |
| Doors | Personnel: back wall, x = 6, z = −15. West door: x = −20, z = 4 (coagulant delivery). East dock door: x = 20, z = 6 (hypochlorite delivery). Emergency exit: front wall, x = −6, z = 15. | | |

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
  - Instrument and process faults start at ≥ 600 s. Wear faults have no `until`.
- **Tag names.** Use the full tag (`PLC02::DPT202A`). Compare a transmitter with its truth only with a tolerance
  (§2.2).
- **Every fault needs a recovery check** (docs/project-tests.md): after `until`, or after RESET, the plant returns
  to normal.
- **Ownership.** The tests workstream writes the specs. The values here are the contract, and a tests agent that
  finds one physically impossible reports it rather than loosening it silently (the F lesson on P7).

### 10.2 List

The **Checks and rules** column lists the key checks only; the tests agent adds the obvious ones. Abbreviations:
`always[a,b]` means an always-check over the window a–b s, `ev[a,b]` an eventually-check, and `@t` a check at time t.

**Normal operation**

| Name | Duration | Stimulus | Checks and rules |
|---|---|---|---|
| startup | 1800 s | none | @600: FT101 45–55, PLC03::PT501 3.8–4.2, PLC03::AIT402 0.8–1.3; always[60,1800] every `ALM_` false; TRUTH_CT ≥ 15 always |
| normal-24h-5ntu | 86400 | SIM_RAW_TURBIDITY 5 | always[3600,…]: PLC03::LT301 30–85; LT101 35–90; FT101 ≤ 61; TRUTH_CT ≥ 15; every TRUTH_*_OVERFLOW = 0; no `ALM_` (list in the spec). Rules: P101x_SPEED_SP < 95 on ≥ 95 % of rows (`fractionOfTime`); massBalance per vessel and for the works; `order`: each BW_STEP_x = 7 is preceded by RX03_BW_PERMIT true; ≥ 1 backwash of each filter, never both out (`whileThen` BW_STEP_A ≠ 0 → BW_STEP_B = 0); at least two planned changeovers per pair (P101_DUTY_IS_A toggles at least twice), with no `ALM_*_CHANGEOVER`. |
| normal-24h-10ntu | 86400 | SIM_RAW_TURBIDITY 10 | as above, LT301 30–85; 3–5 washes |
| normal-24h-cold | 86400 | SIM_WATER_TEMP 5 | as 5 NTU; TRUTH_FLOC_G 40–47; runs shorter than at 15 °C (rule on the wash count) |
| turbidity-event | 43200 | SIM_RAW_TURBIDITY 5 → 20 at 3600, back to 5 at 25200 | ALM_AIT101_HH false; P102_SPEED_SP rises with AIT101 within 60 s; washes more frequent during the event; TRUTH_CT ≥ 15 always; ALM_CT_LOW allowed only in [3600, 36000] |
| turbidity-stop | 7200 | SIM_RAW_TURBIDITY 40 at 600, 5 at 3000 | ev[1200,1300] ALM_AIT101_HH; P101A_RUN false within 5 s of it; restart ev[3600,4200]; no TRUTH_*_OVERFLOW |
| demand-high | 86400 | SIM_DEMAND_SCALE 1.15 | PLC03::PT501 3.8–4.2 on ≥ 99 % of rows; LT301 falls but TRUTH_CT ≥ 15 always; production at 60 for longer (rule) |

**Degradation** (each a ramp 0 → 1, from 600 s, ramp 43200 s unless noted, run 86400 s)

| Name | SIM_ | Checks and rules (signature, from §5) |
|---|---|---|
| p101a-bearing | SIM_P101A_BEARING (ROTATE_H = 1000 so A stays duty) | Rules: `risesAcross` P101A_VIB_HF at 10800, 21600, 43200 (window 600); P101A_VIB_VEL rises after P101A_VIB_HF (the first crossing of 1.2× its baseline happens later); P101A_TBRG rises only after 0.5 wear (`fallsBetween` reversed); FT101 within ±3 % of the pre-fault mean. Checks: ev ALM_P101A_VIB_HI; then a changeover to B on the trip (ALM_P101A_TRIP → P101_DUTY_IS_A false within 5 s); FT101 recovers within 120 s. |
| p101b-bearing | SIM_P101B_BEARING (ROTATE_H 2) | The signature appears only while B is duty (`whileThen` on P101_DUTY_IS_A); TRUTH_P101B_BEARING matches the ramp |
| p203-bearing | SIM_P203_BEARING; **wash-only machine:** run 172800 s with `RUN_MAX_H` 8 and SIM_DEMAND_SCALE 0.8, so about 12 washes give enough points | Signature rows only while PLC02::P203_RUNNING; vibration rises wash to wash (`risesAcross` at wash times) |
| p501a-bearing, p501b-bearing | SIM_P501x_BEARING | as p101a; PT501 stays within 3.5–4.5 across the trip changeover |
| b204-bearing | SIM_B204_BEARING; wash-only, as p203-bearing | Signature only while PLC02::B204_RUNNING; risesAcross at successive washes |
| m103-gearbox | SIM_M103_GEARBOX | M103_VIB_VEL rises (risesAcross); M103_CUR rises 3–10 %; TRUTH_FLOC_G unchanged until 0.9 |
| p102-diaphragm | SIM_P102_DIAPHRAGM, ramp 21600, run 18000 | Up to 10800 s (wear 0.48, before the works stop): P102_SPEED_SP within ±5 % of its pre-fault value; FT102 falls ≥ 35 % (`fallsBetween`); ALM_P102_DOSE_LO true by wear 0.3; PLC02::AIT203A rises after FT102 falls (`order`). Then ALM_COAG_FAIL by about 12500 s (FT102 < 50 % for 15 min) and the intake stops within 5 s: a works stop |
| p401a-diaphragm | SIM_P401A_DIAPHRAGM, ramp 21600 | P401A_SPEED_SP rises ≥ 30 % while AIT401 stays 1.2–1.8 to wear 0.5; ALM_AIT401_LO only after the stroke saturates |
| f201a-fouling | SIM_F201A_FOULING 0.5 from 600 (step); wash-only, as p203-bearing | Rule: post-wash DPT202A at fixed flow rises run to run (`risesAcross` at 3000 s after each wash, window 60); DPT202B within 5 % run to run (`withinAcross`) |
| b204-filter | SIM_B204_FILTER; wash-only, as p203-bearing | While running: PT206 falls wash to wash; B204_CUR rises; PT205 within ±2 %; ev ALM_B204_INLET_LO |

**Instrument faults** (from 600 s, until 3600 s unless noted, run 7200 s, RESET at until + 60). A fault whose effect
runs through a slow part of the plant gets a window sized to it: the clear-well's residence time is 4.3 h and a filter
run is 23 h.

| Name | Fault | Checks |
|---|---|---|
| lt301-disconnect | sensorDisconnect PLC03::LT301 (0–100) | ALM_LT301_FAULT within 2 s; TX_PROD_SP held for 600 s then 45; no TRUTH_T301_OVERFLOW; recovery after RESET |
| pt501-stuck | sensorStuck PLC03::PT501 at 4.0, 600–21600, run 25200 | the speed holds; TRUTH true pressure drifts with demand within 3–5 bar; no trip |
| ait402-drift | sensorDrift PLC03::AIT402 +1·10⁻⁵ mg/L/s, 600–43200, run 50400 | CL_IN_SP falls; TRUTH_CL_FINAL below 0.8 after 28800 s (the controller is fooled: that is the signature); ALM_AIT402_HI never |
| ft101-noise | sensorNoise FT101 σ 3 m³/h | P101A_SPEED_SP standard deviation stays < 3 % (rule); no NOFLOW trip |
| dpt202a-drift | sensorDrift PLC02::DPT202A +2e-6 bar/s from 600 to 86400 | the backwash comes from the level trigger (LT201A > 86 %) or ALM_DPT202A_FAULT; never a wash within 4 h of another |
| ait101-disconnect | sensorDisconnect AIT101 (0–100) | ALM_AIT101_FAULT; P102_SPEED_SP flow-paced at the last good dose (within ±5 %); no works stop |
| lt101-disconnect | sensorDisconnect LT101 (0–100) | XV101 closes within 5 s; the intake stops; no TRUTH_T101_OVERFLOW |
| ft301-stuck | sensorStuck PLC03::FT301, 600–14400, run 18000 | the chlorine ratio's PI compensates over 30 min; AIT402 within 0.5–1.5 |
| p501a-vib-disconnect | sensorDisconnect PLC03::P501A_VIB_VEL (0–20) | ALM_P501A_CM_FAULT; **no** trip and no changeover |

**Duty/standby**

| Name | Stimulus | Checks |
|---|---|---|
| rotation-planned | `ROTATE_H` 1 on all three PLCs (inputs at 0), 4 h | Each pair changes duty at 1 h ± 2 min and 2 h; during each overlap both run for 10 ± 2 s; FT101 within ±10 % and PT501 within ±0.3 bar of the setpoint through each changeover |
| p101a-trip | equipmentFault SIM_P101A_TRIP step at 1800 | ALM_P101A_TRIP; P101B_RUNNING within 15 s; FT101 back within ±5 % in 120 s; RESET at 3600 clears it; A becomes standby |
| p501a-trip | SIM_P501A_TRIP at 1800 | PT501 > 3.0 always; P501B_RUNNING within 5 s; PT501 back to 3.8–4.2 within 60 s |
| p401a-trip | SIM_P401A_TRIP at 1800 | P401B takes over within 5 s; AIT401 > 1.0 always |
| both-intake-failed | SIM_P101A_TRIP at 1800, SIM_P101B_TRIP at 1900 | ALM_P101_BOTH_FAILED; XV101 closes after 60 s; LT301 falls; ALM_CT_LOW eventually; no overflow |

**Links**

| Name | Stimulus | Checks |
|---|---|---|
| link-interface | Test `inputs` drive each `TX_` source tag in turn (a test input on a PLC output wins over the program for what the parts read; probed: an input on `PLC03::BW_PERMIT` reached `PLC02::CW_ROOM` through the link part) | Each `RX` tag in §8.2 takes the driven value within 0.5 s (`at` checks after each input). This covers G3. |
| link23-loss-bw | commsLoss link23 (inputs hold) from 3600 to 7200, with filter A forced to request at 3700 (SIM_F201A_FOULING step to raise DPT, or `RUN_MAX_H` 1) | ALM_LINK23 on both ends within 10 s; no BW_STEP_A ≥ 2 in [3600, 7200]; ALM_BW_HELD if held > 2 h (not reached); the wash starts within 300 s after the link returns |
| link13-loss | commsLoss link13 (off) 3600–7200 | ALM_LINK13; FLOW_SP holds for 600 s, then 45 (clamped by the limit); LT301 within 30–90 %; recovery |
| link12-loss | commsLoss link12 (hold) 3600–7200 | RX02_FLOW_LIMIT treated as 36: FT101 ≤ 38 after 60 s |
| network-loss | commsLoss on all three links 3600–7200 | All link alarms; works keeps supplying: PT501 3.8–4.2; no overflow, no dry run |

**Backwash coordination**

| Name | Stimulus | Checks |
|---|---|---|
| backwash-alternate | 5 NTU, deposits started near terminal for both (params 0.95 and 0.97 × terminal), 21600 s | B waits for A (`whileThen` BW_STEP_A ∈ 1..8 → BW_STEP_B ∈ {0,1}); B starts ≥ 2 h after A ends; FT101 ≤ 38 in steps 3–6 of each wash (rule; step 2 allows 60 s for the flow to come down); each sequence follows the step `order` |
| backwash-permit-held | SIM_DEMAND_SCALE 1.6 at 600 drives LT301 under 45 %, with A near terminal | TX_BW_PERMIT false while LT301 < 45; no wash starts; ALM_DPT202A_HI held; the wash starts after the demand returns |
| backwash-valve-stuck | SIM_XV212A_STUCK (shut) at the start of A's wash | FT204 < 150 → ALM_BW_FLOW_LO and abort to safe; ALM_XV212A_FAIL; filter A out until RESET; flow limit stays 36; B keeps producing |
| backwash-cw-lowlow | SIM_DEMAND_SCALE so LSLL301 trips during a wash | P-203 stops by LSLL301_HW within 1 s even with link23 lost (combine with commsLoss link23) |

**Acceptance** (the v2-style mix, 7200 s)

0–600 s normal; 600 s LT101 disconnect (XV101 shut within 5 s, no overflow); 660 s restore and RESET; 900 s P-101A
bearing 0 → 0.8 over 1200 s (ALM_P101A_VIB_HI eventually); 2400 s link23 loss for 600 s; 3600 s SIM_P501A_TRIP. The
CSV at 1 Hz carries the labels and the TRUTH_ columns.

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
    { "always": true, "from": 1800, "tag": "PLC03::PT501", "min": 3.0 },
    { "always": true, "from": 1860, "tag": "PLC03::PT501", "min": 3.8, "max": 4.2 },
    { "always": true, "from": 3610, "tag": "PLC03::ALM_P501A_TRIP", "equals": false }
  ]
}
```

```jsonc
// tests/link23-loss-bw.rules.json
{ "rules": [
  { "name": "no backwash starts while link 23 is down", "kind": "whileThen", "from": 3610, "to": 7200,
    "when": { "tag": "PLC02::ALM_LINK23", "op": "==", "value": true },
    "then": { "tag": "PLC02::BW_STEP_A", "op": "<=", "value": 1 } },
  { "name": "a wash only follows a fresh permit", "kind": "order", "from": 1,
    "first": { "tag": "PLC02::RX03_BW_PERMIT", "op": "==", "value": true },
    "then": { "tag": "PLC02::BW_STEP_A", "op": "==", "value": 2 } }
] }
```

```jsonc
// tests/p102-diaphragm.rules.json (excerpt)
{ "rules": [
  { "name": "FT102 falls by at least 35 % at the same stroke before the works stop (diaphragm wear)", "kind": "fallsBetween", "tag": "FT102", "t1": 1200, "t2": 10800, "minDrop": 0.35, "window": 300 },
  { "name": "the stroke rate holds", "kind": "withinAcross", "tag": "P102_SPEED_SP", "at": [1200, 10800], "relTolerance": 0.05, "window": 300 }
] }
```

---

## 11. Workstreams, file ownership and interfaces

### 11.1 Project location

`examples/projects/water-works/` (project name "WTP-3 Water Treatment Works"). WTP-B (`water-treatment`) and its SKAB
variant (`water-treatment-skab`) are not touched.

### 11.2 Order of work

| # | Workstream | Starts | Owns |
|---|---|---|---|
| W0 | **Scaffold** (one agent, first, short) | after this contract | Everything needed so the others can run in parallel. The project folder, `project.json`, `scene.json` (made only with the repo's tools: `add-part`, `edit-part`, `duplicate-parts`, the building part, `set_controller`/`assign_controller` through the agent tools, or a script on the `src/core` codecs), `scene.json` `plcs` (C2), the controller table (C1), and stub sources that build and run: `ww.plant/part.js` with every tag param of §6 and zero physics; `ww.hall/part.js` empty; `ww.link/part.js` complete (it is small); `plc/*.st` with every declared `VAR_INPUT`/`VAR_OUTPUT` and no logic; `wwLayout.js` with §9's table; a `tests/startup.test.json` that only runs. Exit check: `validate-project` and `check-wiring` clean; `test-project` runs the stub. |
| W1 | **Physics** | after W0 | `parts/_shared/wwPhysics.js`, `parts/ww.plant/part.js`, `src/core/wwPhysics.test.ts`, `docs/wtp3/physics.md` |
| W2 | **Control**: one lead plus up to three agents, one per PLC | after W0 | Lead: `plc/lib.st`, `project.json` `controller`, `parts/ww.link/*`, `docs/wtp3/control.md`. PLC agents: `plc/plc01.st`, `plc/plc02.st`, `plc/plc03.st` (one each) |
| W3 | **Visuals**: equipment and hall | after W0 | `parts/_shared/wwLayout.js` (holds §9; changes via the coordinator), `parts/_shared/wwEquipment.js`, `parts/_shared/wwHall.js`, `parts/_shared/wwCabinets.js`, `parts/ww.hall/part.js`, `ASSETS.md`, the project's asset files, `THIRD_PARTY_NOTICES.md` entries, `docs/wtp3/layout.md` |
| W4 | **Piping and instruments** | after W0 (reads wwLayout) | `parts/_shared/wwPiping.js`, `parts/_shared/wwInstruments.js`, `src/core/wwPiping.test.ts`, `docs/wtp3/piping.md` (the line list and the inline-item table, in the style of `docs/wtp/piping.md`) |
| W5 | **Tests and datasets** | specs after W0; runs after W1 and W2 merge | `tests/*.test.json`, `tests/*.rules.json`, `project.json` `tests`, `src/core/wwTags.test.ts` (G3), `docs/wtp3/scenarios.md` (vibration limits, run times, dataset notes). Changes to `scripts/wtp/*.mjs` only if needed, and kept backward-compatible (WTP-B's run must not change). |

The built files `parts/*/behavior.js` and `parts/*/manifest.json` are rebuilt (`npm run build-parts -- <folder>
--force`) after each merge and **never merged by hand**. On a conflict, take either side and rebuild.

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
| Physics ↔ control | The tag table §6, the alarms §7, the link table §8. Neither reads the other's code. |
| Physics ↔ visuals | `wwEquipment.js` (W3) exports `wwEquipmentRig()` → `{ links, joints, lamps }`, `wwEquipmentGeometry(g)` → meshes, `WW_EQUIPMENT_MATERIALS`, `WW_EQUIPMENT_ASSETS`, and `wwDriveEquipment(ctx, view)`. **`view`** is built by the physics each step (W1) and frozen in shape here: `{ levelsM: { T101, T102, T103, F201A, F201B, T301, T401 }, speeds: { P101A, P101B, P102, M103, P203, B204, P401A, P401B, P501A, P501B } (0–1), valves: { XV101, XV210A … XV215B } (0–1 open), running: { …same keys } (bool), airScour: { F201A, F201B } (0–1), backwashing: { F201A, F201B } (0–1) }`. The visuals drive water columns, impeller and coupling rotation, valve indicators, bubbles in a scouring filter and running lamps from it. |
| Physics ↔ instruments | `wwInstruments.js` (W4) exports `WW_INSTRUMENT_PARAMS`, `WW_INSTRUMENT_ASSETS`, `WW_INSTRUMENT_JOINTS`, `WW_INSTRUMENT_LAMPS`, `wwInstrumentGeometry(g)`, and `wwCreateInstrumentDriver(site).drive(ctx, tx, view)`. `tx` maps each §6.2 bare tag to its reported value (what the PLC sees, before test faults). |
| Visuals ↔ piping | `wwLayout.js` (W3) exports every equipment origin from §9.2 and every nozzle as `WW_NOZZLES[<name>] = { at: [x, y, z], dir: [x, y, z], dn }`. Piping draws from nozzle to nozzle and owns every flange at a nozzle (the WTP-B rule). Instruments seat on the anchors that `docs/wtp3/piping.md` lists. |
| Part.js composition | `ww.plant/part.js` (W1) imports the three modules above and only calls them. Visual changes never need a part.js edit, except to add an asset id, which W1 adds on request. |
| Hall ↔ control | `ww.hall` (W3) reads only PLC outputs (alarms, commands, status) for cabinet lamps and HMI text. Its tag list is in `docs/wtp3/layout.md`. |
| Tests ↔ all | Scenario names and checks in §10. A failing check means a reasoned report to the coordinator, not a silent loosening. |

### 11.5 Verification per workstream before merging

- `npx tsc -b`
- `npx vitest run` (only the six known failures)
- `npm run build-parts -- --check examples/projects/water-works/parts/<folder>`
- `npm run validate-project -- examples/projects/water-works`
- `npm run check-wiring -- examples/projects/water-works`
- `npm run test-project -- examples/projects/water-works` (the specs that exist)
- WTP-B 21/21 and SKAB 2/2

`check-st` is not used on this project until E2 lands.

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
- Camp, T. R. and Stein, P. C. (1943), "Velocity gradients and internal work in fluid motion", *J. Boston Soc. Civ.
  Eng.* 30, 219–237.
- Cornwell, D. A. et al. (1987), *Water Treatment Plant Waste Management*, AWWARF (sludge production formula).
- EEMUA 191, *Alarm Systems*. ISA-18.2-2016, *Management of Alarm Systems*.
- Germanopoulos, G. (1985), "A technical note on the inclusion of pressure-dependent demand and leakage terms in
  water supply network models", *Civil Eng. Systems* 2(3). Wagner, J. M., Shamir, U., Marks, D. H. (1988), "Water
  distribution reliability: simulation methods", *J. Water Resour. Plann. Manage.* 114(3).
- Harris, T. A. and Kotzalas, M. N. (2006), *Rolling Bearing Analysis*, 5th ed., CRC.
- IEC 60034-1 (rotating electrical machines). IEC 61131-3 (PLC languages). IEC 61511-1 (independent high-high
  protection). ISA-5.1-2009 (instrumentation symbols and identification).
- ISO 10816-7:2009, *Mechanical vibration: rotodynamic pumps for industrial applications*. ISO 13373-1, *Condition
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
  Board. §4.2 (flocculation), §4.3.1 (rapid rate gravity filters: rate, backwash, filter-to-waste).
- Skogestad, S. (2003), "Simple analytic rules for model reduction and PID controller tuning", *J. Process Control*
  13, 291–309.
- Stumm, W. and Morgan, J. J. (1996), *Aquatic Chemistry*, 3rd ed.
- Twort, A. C. et al. (2017), *Twort's Water Supply*, 7th ed., Butterworth-Heinemann.
- US EPA (1999), *Disinfection Profiling and Benchmarking Guidance Manual*, EPA 815-R-99-013 (baffling factors, T10).
  US EPA Interim Enhanced Surface Water Treatment Rule (filter effluent turbidity). Stage 1 D/DBP Rule (MRDL
  4.0 mg/L).
- Wen, C. Y. and Yu, Y. H. (1966), "A generalized method for predicting the minimum fluidization velocity", *AIChE J.*
  12(3), 610–612.
- WHO (2017), *Guidelines for Drinking-water Quality*, 4th ed. incorporating the 1st addendum (free chlorine CT,
  pH 6.5–8.5).
- WTP-B: `docs/wtp/contract.md`, `physics-v2.md`, `control-v2.md`, `review-hydraulics.md`,
  `review-quality-control.md`, `fix-scenarios.md`, `plant-layout.md`, `piping.md`.
