# Small water treatment plant (WTP-B): build contract, v2

This is the shared contract for building a small water treatment plant in OIP. Every work branch starts from
`wtp/base`, which holds this file. Change it only through the coordinator.

v2 replaces v1 after two physics reviews: `docs/wtp/review-hydraulics.md` (H1–H10) and
`docs/wtp/review-quality-control.md` (Q1–Q12). Where v1 and the reviews disagree, this file decides.

## Purpose

The plant is a test bed for a predictive-maintenance tool that will be built later. It must produce
repeatable, labelled telemetry in which these four kinds of event can be told apart:

- equipment wear (pump bearing, imbalance, cavitation, filter fouling, dosing pump wear)
- instrument faults (disconnect, stuck, drift, noise)
- control faults (actuator dead, comms loss)
- normal process changes (demand, raw water turbidity, temperature)

**Physics first.** The simulation must follow correct physics and realistic engineering numbers, with a
cited source for each model. SKAB (a real water-circulation rig) calibrates the pump's *physical operating
point*: flow, current, motor temperature and vibration level. SKAB's *instrument artefacts* (its PT101 zero
error and quantisation, its noisy current and voltage channels) are reproduced only in the opt-in `skab`
instrument profile. They are never part of the physics.

## The one rule: physics never travels through tags

Physical process values (levels, flows, pressures, water quality) are computed inside one part and never
read back from a tag. A part tag is what a transmitter *reports*. Faults, the PLC and comms can corrupt the
report, never the water. Consequences:

- One part, `wtp.plant`, owns all the coupled physics and all the plant's visuals. It reads PLC output tags
  (commands) and `SIM_` tags (degradation and process inputs). It writes transmitter, switch and `TRUTH_` tags.
- The PLC program never passes a physical value from one stage to another, and **never reads a `TRUTH_` tag**.
  `TRUTH_` tags exist only for dataset labels and tests.
- Shared pure physics code lives in `parts/_shared/wtpPhysics.js`. `wtp.plant/behavior.js` is a build output:
  rebuild it with `npm run build-parts` (or the project's equivalent) after every physics change. The scene must
  run the new physics, not only the unit tests.

## Process

```
raw inflow (param, daily variation) + in-line coagulant (fixed dose, assumed)
   │ XV-101 inlet valve                                        overflow weir → drain (TRUTH_T101_OVERFLOW)
   ▼
T-101 raw tank ──► [suction strainer] ──► P-101 intake pump (VFD) ──► F-201 sand filter ──► XV-201 ──► T-301 treated tank ──► demand
                                                                          ▲ P-202 backwash (from T-301)   ▲ P-302 hypochlorite dosing (T-302)
                                                                                                          overflow weir → drain (TRUTH_T301_OVERFLOW)
```

**Modelling assumptions (declared):**
- **Direct filtration with in-line coagulation at a fixed dose.** The coagulant is dosed upstream of F-201 at a
  constant rate, and no pump is modelled for it. This is why the filter can reach < 0.3 NTU (Q6). If a coagulant
  pump P-102 is added later, its loss reduces the filter's removal efficiency.
- **Real time.** The filter, chlorine and thermal rates are realistic, so a filter run lasts tens of hours. There
  is no time-compression parameter. Headless runs at about 500× real time cover 24 h in a few minutes.

## Physics requirements (each needs a source in a code comment, and an invariant test)

| # | Requirement | From |
|---|---|---|
| P1 | **Sizing:** T-301 is a clear-well of about 72 m³ (18 m² × 4.0 m, about 9.6 h of demand; raw inflow 220 l/min), so backwashes stay inside the band. at 100 % speed and terminal filter ΔP, P-101 delivers ≥ 1.3 × (peak demand + average backwash draw). A no-fault 24 h run at 5 NTU and at 15 NTU keeps LT301 within 45–75 %, P101_SPEED_SP < 95 % for ≥ 95 % of the time, and cavitation < 0.05. The steady-state operating flow is SKAB's 125 l/min. Refills after a start or a backwash run up to P-101's 200 l/min flow limit, which keeps the draw below T-101's raw supply. | Q1 |
| P2 | **Mass balance:** for each tank, ΔV = ∫(Qin − Qout − Qoverflow) dt within 0.1 %. Overflow weirs drain the excess and report it as `TRUTH_T101_OVERFLOW` / `TRUTH_T301_OVERFLOW` (l/min). | H6, Q2, Q3 |
| P3 | **Valves:** XV-201 at position 0 passes zero flow, and the pump runs dead-headed at its shut-off head H0·s². All pumped water reaches T-301. | H6, Q2 |
| P4 | **One consistent operating point:** flow, head, discharge pressure, power and current all come from the same solved point on the pump curve against the system curve. Cavitation and air entrainment act by cutting the head and re-solving, never by scaling the flow afterwards. | H2 |
| P5 | **Shaft power rises with flow** at a fixed speed (radial pump). Throttling or clogging lowers the current. Fit against SKAB's 125 / 77 / 32 l/min points (I ≈ 0.46 + 0.0153·Q A at full speed). | H3 |
| P6 | **Dry running and submergence:** below the minimum submergence (ANSI/HI 9.8) the pump entrains air. Head and power fall toward no-load, the current falls to no-load, and temperature and vibration rise. A pump that drains T-101 does not look healthy. | H1 |
| P7 | **NPSH:** realistic NPSHr for a small end-suction pump (about 1–2.5 m at duty), suction losses for a short flooded suction, and vapour pressure p_v(TT) from a steam-table fit. Cavitation comes from low submergence, hot water, or a suction restriction (`SIM_P101_STRAINER`) at high speed (about 90 % and up). At the normal 70 % speed a clogged strainer starves the flow without cavitating, so the level loop speeds the pump up until it cavitates and the no-flow trip fires. | H5, Q12 |
| P8 | **Cavitation signature:** a modest true flow drop (head cut 5–15 %) plus broadband vibration bursts. The large flow "collapse" SKAB shows is reproduced as a two-phase **flowmeter misreading** on FT101 (instrument effect), while the true flow stays physical. | H2 |
| P9 | **Motor side of a VFD:** `P101_VOLT` = V_n·s (V/f). `P101_CUR` = √(I_mag² + I_torque²), with a magnetising floor of 30–50 % of rated, and √3·V·I·PF = P_el within 1 %. At the 125 l/min normal point (about 70 % speed, given P1's headroom) the current, motor temperature and vibration match SKAB. The voltage there is about 160 V under V/f, so voltage is compared only in the skab profile. The VFD ramps at a realistic 5–20 s from 0 to full. | H7 |
| P10 | **Vibration:** imbalance acceleration ∝ s⁴ (velocity ∝ s³) below the first critical speed. Bearing defect content grows with the defect and with speed. Cavitation adds broadband bursts. Dry running adds vibration. Also publish `P101_VIB_VEL` (mm/s RMS, as ISO 10816 trends it). | H8 |
| P11 | **Filter head loss:** a Carman–Kozeny laminar media term ∝ μ(T)·Q, plus a nozzle and pipe term ∝ Q². The deposit term grows with the *captured* mass, as specific deposit σ in g/m² with a named TSS/NTU ratio, at realistic rates (runs of about 24–72 h at 5 NTU). μ(T) comes from a standard fit. Test: ΔP(Q/2)/ΔP(Q) is between 0.40 and 0.50. | Q5, Q8 |
| P12 | **Turbidity removal:** with the coagulation assumption, the clean bed passes about 1.5 % (0.1–0.25 NTU filtered, under the 0.3 NTU limit). Ripening after a backwash lasts about 15–60 min (τ ≈ 900 s) and goes through a filter-to-waste step. AIT201 tracks a raw step in proportion. | Q6, Q7 |
| P13 | **Backwash:** the rate is a parameter, defaulting to about 40 m/h (20–30 % bed expansion), for 8–10 min, with the fluidised-bed ΔP about (ρs − ρ)(1 − ε)·g·L. Fouling (`SIM_F201_FOULING`) leaves an irrecoverable residual, so the post-backwash clean ΔP rises from run to run. Backwash water comes from T-301. | Q7 |
| P14 | **Chlorine:** CSTR mass balance with Arrhenius bulk decay (k₂₀ about 0.1–0.3 /h, θ about 1.07–1.1), an initial demand that rises with filtered turbidity, and a 60 s sample-line dead time to AIT301. pH: an alkalinity parameter (default 50 mg/L as CaCO₃) sets the NaOCl pH rise. pH has no artificial lag beyond the analyser's. | Q10, Q11 |
| P15 | **Temperature:** TT101 drives μ (filter), p_v (NPSH) and the decay k. | Q12 |
| P16 | **Integration:** exact exponential discretisation for lags and Ornstein–Uhlenbeck noise (already sound). Results stay within 1 % between dt = 1/60 s and 1/240 s. | H10 |

## Instrument profiles

The part param `instrumentProfile` takes one of two values. It is a scene param, and the scenario tests set it
through the scene used.

- `industrial` (default): datasheet-grade transmitters. Accuracy about ±0.25 % FS on pressure and level, about
  ±1 % on flow, current and voltage. Fine resolution. Supply voltage slow-varying (10-minute wander, EN 50160).
- `skab`: reproduces SKAB's channel artefacts for comparison: the PT101 zero offset (−0.79 bar) and 0.328 bar
  quantisation, current σ about 20 % of reading, voltage σ 11 V white. It is used only by the SKAB comparison
  scenario.

The physics is identical in both profiles. Only `transmitterValues` differs.

## Tags (ISA names; types are IEC; the directions are seen from the PLC)

Transmitters (part → PLC; instrument faults can hit these). Each REAL transmitter has `<TAG>_Q` (BOOL,
true = good), written true by the part.

| Tag | Type | Unit | Span (for the 4–20 mA mapping) | Meaning |
|---|---|---|---|---|
| LT101 | REAL | % | 0–100 | T-101 level |
| FT101 | REAL | l/min | 0–250 | P-101 discharge flow (magmeter; misreads in two-phase flow) |
| PT101 | REAL | bar g | 0–3 | P-101 discharge pressure, true gauge (`industrial` profile) |
| TT101 | REAL | °C | 0–50 | Water temperature |
| P101_VIB | REAL | g RMS | 0–2 | P-101 acceleration RMS (SKAB "Accelerometer1RMS") |
| P101_VIB_VEL | REAL | mm/s RMS | 0–50 | P-101 velocity RMS (ISO 10816) |
| P101_CUR | REAL | A | 0–5 | P-101 motor-side RMS current (from the VFD) |
| P101_VOLT | REAL | V | 0–300 | P-101 motor-side RMS voltage (from the VFD, V/f) |
| P101_TMOT | REAL | °C | 0–150 | P-101 motor body temperature |
| DPT201 | REAL | bar | 0–1.5 | F-201 differential pressure |
| AIT201 | REAL | NTU | 0–20 | Filtered water turbidity |
| LT301 | REAL | % | 0–100 | T-301 level |
| AIT301 | REAL | mg/L | 0–5 | Free chlorine residual (after a 60 s sample-line dead time) |
| AIT302 | REAL | pH | 0–14 | pH |
| LT302 | REAL | % | 0–100 | Hypochlorite tank level |

Discrete feedbacks and switches (part → PLC):

| Tag | Meaning |
|---|---|
| P101_RUNNING | P-101 run feedback |
| ZSO101 | XV-101 open limit switch |
| ZSC201 | XV-201 closed limit switch |
| ZSC202 | XV-202 (filter-to-waste) closed limit switch |
| LSHH101 | T-101 high-high level switch, independent of LT101 (trips at 95 %) |
| LSHH301 | T-301 high-high level switch, independent of LT301 (trips at 95 %) |

Commands (PLC → part): XV101_OPEN, P101_RUN, P101_SPEED_SP (REAL %), XV201_OPEN, XV202_OPEN (filter-to-waste
valve to drain, open only during ripening with XV-201 shut), P202_RUN, P302_RUN, P302_SPEED_SP (REAL %).
Filtered water that goes through XV-202 leaves the plant, and the part reports it as TRUTH_F201_TO_WASTE (l/min).

Equipment degradation and process inputs (`SIM_` tags, written only by the test runner toward the parts.
They are never PLC variables, and a missing value reads as 0):

| Tag | Range | Effect |
|---|---|---|
| SIM_P101_BEARING | 0–1 | Bearing defect: speed-dependent vibration content, a small current rise, motor temperature rise |
| SIM_P101_IMBALANCE | 0–1 | Rotor unbalance: 1× vibration ∝ s⁴ (acceleration) |
| SIM_P101_STRAINER | 0–1 | Suction strainer clog: adds suction loss and NPSHa falls. The flow starves, and cavitation follows once the speed rises to about 90 % |
| SIM_F201_FOULING | 0–1 | Media fouling: a faster clogging rate plus an irrecoverable residual after each backwash |
| SIM_P302_WEAR | 0–1 | The dosing pump delivers (1 − wear) of its command |
| SIM_RAW_TURBIDITY | NTU | Overrides the raw turbidity (process change) |
| SIM_WATER_TEMP | °C | Overrides the water temperature (process change) |

Truth-only diagnostics (part → dataset; the PLC must never read them): TRUTH_T101_OVERFLOW,
TRUTH_T301_OVERFLOW (l/min), TRUTH_FT101 (true flow, l/min), TRUTH_CAVITATION (0–1),
TRUTH_AIR_ENTRAINMENT (0–1).

Alarms and status (PLC internal, also exposed for the dataset): ALM_LT101_FAULT, ALM_LT301_FAULT, ALM_LT101_LL,
ALM_LT101_HH, ALM_LT301_LL, ALM_LT301_HH, ALM_P101_TRIP, ALM_P101_VIB_HI, ALM_P101_NOFLOW, ALM_DPT201_HI,
ALM_DPT201_FAULT, ALM_AIT201_HI, ALM_AIT301_LO, ALM_AIT301_HI, ALM_AIT301_FAULT, ALM_XV201_FAIL, ALM_XV202_FAIL, BACKWASH_ACTIVE
(all BOOL). RESET is a BOOL input that clears the latches.

## Instrument fault semantics (test runner, PLC side, after the part computed the true value)

These are unchanged from v1:

- `sensorDisconnect` (wire break): the value goes to `lo − 0.25·(hi − lo)` (0 mA), and `<TAG>_Q` goes false.
- `sensorStuck`: the value holds at its value at onset, or at a given value.
- `sensorDrift`: adds `rate·(t − onset)`.
- `sensorNoise`: adds seeded Gaussian noise.
- `equipmentFault`: ramps a `SIM_` tag.
- The existing kinds (`actuatorDead`, `commsLoss`, BOOL `sensorStuck`) keep their meaning.

## Dataset export

This is unchanged from v1: `npm run test-project -- <project> --sample-hz <n> --csv <dir> --trace <tags>`. Always
pass `--trace` with the contract's tags, including the `TRUTH_` tags.

## Control program (ST, project PLC)

- **T-101:** XV-101 hysteresis, open below 40 % and closed above 85 %. **Close XV-101** on ALM_LT101_FAULT, on
  LSHH101, or whenever P-101 is tripped or stopped long enough that T-101 would overfill (fail-safe: the inlet goes
  to its safe state when the only outlet is stopped).
- **Level faults:** for LT101 and LT301, a value out of range (< −2 % or > 102 %) or `_Q` false sets
  ALM_LTx01_FAULT (latched until RESET with a healthy signal). LT101 fault: trip P-101. LT301 fault: hold P-101 at
  its last good speed for at most 60 s, then stop. LSHH301 always stops P-101.
- **P-101 permissives:** LT101 above 15 % (restart above 20 %), LT301 below 90 % (restart below 85 %), not
  backwashing, no LT101 fault, no LSHH301.
- **P-101 speed:** a PI loop holds LT301 at 60 %, within 40–100 %, with anti-windup.
- **Protection:**
  - ALM_P101_VIB_HI and the vibration trip use limits re-derived at the new normal operating point:
    normal mean + 3σ for the alarm and + 6σ for the trip, pooled over the seeded baseline spread. Document the
    numbers.
  - ALM_P101_NOFLOW: running with FT101 < 20 % of expected for 10 s trips P-101 (dry run).
  - ALM_XV201_FAIL: command and ZSC201 disagree for 10 s.
- **Backwash:** triggered by DPT201 > 0.6 bar (with DPT201_Q good) for 30 s, or AIT201 > 0.5 NTU for 5 min, or a
  maximum run time of 72 h. Minimum time between backwashes: 4 h. T-301 permissive: LT301 > 40 %. Sequence:
  stop P-101, close XV-201 (check ZSC201), run P-202 for the configured duration, settle, then filter-to-waste for
  the ripening period, then return to service. A bad DPT201 sets ALM_DPT201_FAULT and falls back to the run-time
  trigger.
- **Chlorine:** a PI loop on AIT301 (1.0 mg/L setpoint) with flow-paced feed-forward from FT101 (compound loop,
  AWWA M20). On a bad AIT301, set ALM_AIT301_FAULT and dose flow-paced at the last good ratio; don't stop
  dosing. P302_RUN needs LT302 > 5 % and P-101 running.
- **Alarms:** on-delays and deadbands (ISA-18.2) to prevent chattering.

## Acceptance (definition of done for v2)

1. **Normality:** 24 h no-fault runs at 5 NTU and at 15 NTU meet P1, with no `ALM_` true except BACKWASH_ACTIVE
   during backwashes.
2. **Invariants:** P2–P16 each have a unit test in `src/core/wtpPhysics.test.ts`, and the closed-loop invariants
   (mass balance, overflow, fail-safes) have tag-level checks in `test-project` specs.
3. **Acceptance scenario (updated):**
   1. 0–600 s: normal.
   2. 600 s: LT101 disconnect. P-101 trips and XV-101 closes within 5 s; T-101 never overflows.
   3. 660 s: restore and reset. P-101 restarts.
   4. 900 s: bearing ramp 0 → 0.8 over 1200 s. ALM_P101_VIB_HI eventually true.
   5. CSV at 1 Hz with labels and `TRUTH_` columns.
4. **SKAB comparison:** a scene variant with `instrumentProfile: skab`, run at the SKAB operating point, passes
   `compare-skab` on the physical means (FT101, P101_CUR, P101_TMOT, P101_VIB) *and* on the instrument std
   bands. The `industrial` default passes on the physical means only, so `compare-skab.mjs` gets a
   `--means-only` mode.
5. **Findings closed:** every finding H1–H10 and Q1–Q12 is marked "fixed (test name)" or "accepted
   simplification (reason)" in `docs/wtp/physics-v2.md`.

## Project layout

- `examples/projects/water-treatment/`: the scene, `parts/wtp.plant/`, `parts/_shared/wtpPhysics.js`, the PLC
  program and the `tests/` specs.
- `docs/wtp/`: this contract, the calibration files, the reviews, and `physics-v2.md` (the finding closure table
  and the source list).
- `scripts/wtp/compare-skab.mjs`.

## Rules for every workstream

- Follow OIP's AGENTS.md (layers, comment style, never hand-edit `scene.json`, use the CLIs).
- Every new function gets a header comment: what it does, its inputs, its output, and an example of when it is
  used. Physics functions also cite their source.
- Write tests for new behaviour, and run `npx vitest run` before you commit. Six tests already fail on `main`
  on this Mac. Ignore exactly these and report any other failure:
  - `src/editor/project/documentStore.test.ts`: 4 tests
  - `src/editor/project/projectFile.test.ts`: 2 tests
- Commit on your own branch only. Never push and never open a PR (origin is upstream OIP).
- No AI or Claude attribution anywhere: no `Co-Authored-By` lines and no "Generated with" lines in commits, code or docs.
- No GPL or third-party raw data in the tree. Derived numbers with their source cited are fine.
