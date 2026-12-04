# Small water treatment plant (WTP-B): build contract

This is the shared contract for building a small water treatment plant in OIP. Every work branch starts from
`wtp/base`, which holds this file. Change it only through the coordinator. Where a value says *initial*, the
SKAB calibration (workstream A) replaces it.

## Purpose

The plant is a test bed for a predictive-maintenance tool that will be built later. It must produce
repeatable, labelled telemetry in which these four kinds of event can be told apart:

- equipment wear (pump bearing, imbalance, cavitation, filter clogging, dosing pump wear)
- instrument faults (disconnect, stuck, drift, noise)
- control faults (actuator dead, comms loss)
- normal process changes (demand, raw water turbidity)

The pump's behaviour is calibrated against the public SKAB water-circulation rig.

## The one rule: physics never travels through tags

Physical process values (levels, flows, pressures, water quality) are computed inside one part and never
read back from a tag. A part tag is what a transmitter *reports*. Faults, the PLC and comms can corrupt the
report, never the water. Consequences:

- One part, `wtp-plant`, owns all the coupled physics and all the plant's visuals: tanks with moving liquid
  surfaces, a spinning pump impeller, the filter and the dosing skid. It reads PLC output tags (commands) and
  `SIM_` tags (equipment degradation). It writes transmitter tags.
- The PLC program never passes a physical value from one stage to another.
- Shared pure physics code goes in `parts/_shared/wtpPhysics.js` inside the project, so it is easy to test.

## Process

```
raw inflow (param, slow daily variation, raw turbidity param)
   │ XV-101 inlet valve
   ▼
T-101 raw tank ──► P-101 intake pump (VFD) ──► F-201 sand filter ──► T-301 treated tank ──► demand outflow (param)
                                                 ▲ P-202 backwash pump          ▲ P-302 chlorine dosing pump
                                                 │ (in backwash, XV-201 closed) │ from T-302 hypochlorite tank
```

- P-101 has an affinity-law pump curve, so flow and head scale with speed. Flow falls as filter ΔP rises.
- Cavitation appears on its own when T-101's level (suction head) is low and the flow is high. It shows as
  vibration bursts, pressure noise and a drop in flow.
- F-201's ΔP grows with the volume filtered times the raw turbidity. Outlet turbidity breaks through when it is
  clogged. A backwash (P-202 run, XV-201 closed, P-101 stopped) resets the clogging over about 120 s.
- Chlorine residual in T-301 is a mixed-tank mass balance: dosing in, decay, outflow. Dosing also moves pH a little.

## Tags (ISA names; types are IEC; the directions are seen from the PLC)

Transmitters (part → PLC; faults can hit these):

| Tag | Type | Unit | Range (span for the 4–20 mA mapping) | Meaning |
|---|---|---|---|---|
| LT101 | REAL | % | 0–100 | T-101 level |
| FT101 | REAL | l/min | 0–200 *initial* | P-101 discharge flow |
| PT101 | REAL | bar | 0–6 *initial* | P-101 discharge pressure |
| TT101 | REAL | °C | 0–50 | Water temperature |
| P101_VIB | REAL | g RMS | 0–1 *initial* | P-101 accelerometer RMS (SKAB "Accelerometer1RMS") |
| P101_CUR | REAL | A | 0–10 *initial* | P-101 motor current |
| P101_VOLT | REAL | V | 0–400 *initial* | P-101 motor voltage |
| P101_TMOT | REAL | °C | 0–120 | P-101 motor body temperature |
| DPT201 | REAL | bar | 0–1.5 | F-201 differential pressure |
| AIT201 | REAL | NTU | 0–20 | Filtered water turbidity |
| LT301 | REAL | % | 0–100 | T-301 level |
| AIT301 | REAL | mg/L | 0–5 | Free chlorine residual |
| AIT302 | REAL | pH | 0–14 | pH |
| LT302 | REAL | % | 0–100 | Hypochlorite tank level |
| P101_RUNNING | BOOL | | | P-101 run feedback |
| ZSO101 | BOOL | | | XV-101 open limit switch |

For each REAL transmitter tag there is a quality tag `<TAG>_Q` (BOOL, true = good). The part writes it true.
The fault layer drives it false on a disconnect.

Commands (PLC → part):

| Tag | Type | Meaning |
|---|---|---|
| XV101_OPEN | BOOL | Inlet valve open |
| P101_RUN | BOOL | Intake pump run |
| P101_SPEED_SP | REAL % | Intake pump VFD speed setpoint |
| XV201_OPEN | BOOL | Filter outlet valve open (closed during backwash) |
| P202_RUN | BOOL | Backwash pump run |
| P302_RUN | BOOL | Dosing pump run |
| P302_SPEED_SP | REAL % | Dosing pump stroke-rate setpoint |

Alarms and status (PLC internal, also exposed for the dataset): `ALM_LT101_FAULT`, `ALM_LT101_LL`, `ALM_LT301_HH`,
`ALM_P101_TRIP`, `ALM_P101_VIB_HI`, `ALM_DPT201_HI`, `ALM_AIT301_LO`, `ALM_AIT301_HI`, `BACKWASH_ACTIVE` (all BOOL).

Equipment degradation (`SIM_` tags, written only by the test runner's equipment faults toward the parts. They
are never PLC variables, and the part reads them with `ctx.readNumber`, treating a missing value as 0):

| Tag | Range | Effect in `wtp-plant` |
|---|---|---|
| SIM_P101_BEARING | 0–1 | Rising vibration with bearing-frequency content, a small current rise, slow motor-temperature rise |
| SIM_P101_IMBALANCE | 0–1 | Vibration at 1× running speed that scales with speed², with little temperature effect |
| SIM_F201_FOULING | 0–1 | Multiplies the filter's clogging rate (fouled media) |
| SIM_P302_WEAR | 0–1 | Dosing pump delivers (1 − wear) of its commanded rate |
| SIM_RAW_TURBIDITY | NTU | Overrides the raw turbidity param (a process change, not a fault) |

## Instrument fault semantics (test runner, PLC side, after the part computed the true value)

- `sensorDisconnect` (wire break): the value goes under-range, to `lo − 0.25·(hi − lo)` (0 mA), and `<TAG>_Q` goes false.
- `sensorStuck` (REAL): the value holds at its value at onset, or at a given value. `_Q` stays true.
- `sensorDrift`: adds `rate·(t − onset)` in engineering units per second. `_Q` stays true.
- `sensorNoise`: adds Gaussian noise of a given σ, seeded so it is deterministic. `_Q` stays true.
- The existing kinds keep their meaning: `sensorStuck` BOOL, `actuatorDead`, `commsLoss`, `jam`.
- `equipmentFault`: ramps a `SIM_` tag from `from` to `to` over `rampSeconds`, toward the parts.

## Dataset export

`npm run test-project -- <project> --sample-hz <n> --csv <dir>` writes one CSV per test, sampled at a fixed
rate. The columns are:

- `t`
- every transmitter, command and alarm tag, as the PLC saw it
- `<TAG>__true` for every tag a fault touched (the part's own value before the fault)
- one 0/1 label column per fault in the spec, named `fault:<kind>:<target>`
- `label`: the active fault kinds joined with `+`, or `normal`

## Control program (ST, project PLC)

- **T-101 level control:** open XV-101 below 40 % and close it above 85 % (hysteresis).
- **P-101 permissives:** LT101 > 15 %, LT301 < 90 %, not backwashing, LT101 quality good and in range.
- **Sensor-fault handling:** LT101 under or over range (< −2 % or > 102 %), or LT101_Q false, sets ALM_LT101_FAULT
  and trips P-101 (fail-safe for dry running). It latches until reset after LT101 is healthy again.
- **P-101 speed:** a PI loop holds LT301 near 60 %, within 40–100 % speed.
- **Protection:** P101_VIB above the alarm limit sets ALM_P101_VIB_HI (alarm only). Above the trip limit it
  trips P-101. Both limits are *initial* and come from SKAB normal statistics (mean + 3σ for the alarm,
  mean + 6σ for the trip).
- **Backwash:** when DPT201 is above 0.6 bar, or 4 h of filter run time has passed, stop P-101, close XV-201,
  run P-202 for 120 s, then return to service.
- **Chlorine:** a PI loop on AIT301 with a 1.0 mg/L setpoint drives P302_SPEED_SP. AIT301 below 0.2 mg/L
  raises ALM_AIT301_LO, and above 4 raises ALM_AIT301_HI.

## Acceptance scenario (headless, the definition of done for phase 1)

One test spec, `acceptance.test.json`, which `test-project` runs, all checks passing:

1. 0–600 s: normal operation. P-101 runs and levels settle.
2. 600 s: `sensorDisconnect` on LT101. ALM_LT101_FAULT goes true and P101_RUN goes false within 2 s.
3. 660 s: the fault clears and the alarm is reset. P-101 restarts.
4. 900 s: `equipmentFault` SIM_P101_BEARING ramps 0 → 0.8 over 1200 s. ALM_P101_VIB_HI is eventually true.
5. The CSV is exported at 1 Hz, with label columns.
6. `scripts/wtp/compare-skab.mjs <csv>` reports that the normal-period P-101 statistics (P101_VIB, P101_CUR,
   PT101, FT101, P101_TMOT) are within the bands in `docs/wtp/skab-calibration.json`.

## Project layout

- `examples/projects/water-treatment/`: the scene, the `parts/wtp-plant/` part, `parts/_shared/wtpPhysics.js`,
  the PLC program and the `tests/` specs.
- `docs/wtp/`: this contract, `skab-calibration.json` and `skab-calibration.md`.
- `scripts/wtp/compare-skab.mjs`.

## Rules for every workstream

- Follow OIP's AGENTS.md (layers, comment style, never hand-edit `scene.json`, use the CLIs).
- Every new function gets a header comment: what it does, its inputs, its output, and an example of when it is used.
- Write tests for new behaviour, and run `npx vitest run` before you commit. Six tests already fail on `main`
  on this Mac (Node 25; the repo pins 24). Ignore exactly these and report any other failure:
  - `src/editor/project/documentStore.test.ts`: 4 tests
  - `src/editor/project/projectFile.test.ts`: 2 tests
- Commit on your own branch only. Never push and never open a PR (origin is upstream OIP).
- No AI or Claude attribution anywhere: no `Co-Authored-By` lines and no "Generated with" lines in commits, code or docs.
- No GPL or third-party raw data in the tree. Derived numbers with their source cited are fine.
