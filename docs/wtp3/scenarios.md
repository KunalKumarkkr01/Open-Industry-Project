# WTP-3 scenarios, dataset rules and the PdM dataset matrix

This is the tests workstream's record (W5, [contract.md](contract.md) §10, §11.2). It covers:

- the scenario specs in `examples/projects/water-works/tests/`, what each proves and where each band comes from
- the dataset rules and the new kinds in `scripts/wtp/check-dataset.mjs` (§10.5)
- the dataset format and the PdM matrix (`scripts/wtp/make-pdm-matrix.mjs`, §10.4)
- how to run all of it
- the status of each spec against the W0 stub plant, and what is still open

The specs were written before the physics (W1) and the three programs (W2) merged, so this phase is about writing
them right, not running them green. The status column says what the stub run showed: whether the spec loads and runs,
and whether its tags exist.

## How to run

| What | Command |
|---|---|
| Every spec | `npm run test-project -- examples/projects/water-works` |
| One spec, with the 1 Hz labelled CSV | `npm run test-project -- examples/projects/water-works --only p101a-bearing --sample-hz 1 --csv <dir>` |
| Every spec that has a rules file, CSV and rules together | `node scripts/wtp/run-datasets.mjs --project examples/projects/water-works --out <dir>` |
| One CSV against its rules | `node scripts/wtp/check-dataset.mjs <dir>/p101a-bearing.csv --rules examples/projects/water-works/tests/p101a-bearing.rules.json` |
| The PdM matrix plan | `node scripts/wtp/make-pdm-matrix.mjs --dry-run` |
| The PdM matrix smoke run (4 short runs, end to end) | `node scripts/wtp/make-pdm-matrix.mjs --smoke --out /tmp/ww-pdm` |
| The PdM matrix, in 4 parallel chunks | `node scripts/wtp/make-pdm-matrix.mjs --run --chunk 1/4` (and 2/4, 3/4, 4/4, each detached) |

Run the 24 h and 48 h specs detached on the Mac (`nohup … &`), and never with `--trace` on noisy tags (WTP-B README).
`test-project` runs the unlisted `tests/*.test.json` too, with a note. The specs to add to `project.json`'s `tests`
are listed in [requests/w5.md](requests/w5.md).

## Conventions every spec follows

**Start state (§7.6, C1).** A spec of the default family sets nothing. Any other sets its family's `SIM_` and `INIT_`
inputs at `"at": 0`:

| Family | Inputs |
|---|---|
| 10 NTU | `SIM_RAW_TURBIDITY` 10 |
| cold 5 °C | `SIM_WATER_TEMP` 5, `PLC03::INIT_CL_IN_SP` 1.36 |
| × 1.15, × 1.6 | `SIM_DEMAND_SCALE`, `INIT_FLOW_SP`, `INIT_P101_SPEED`, `PLC03::INIT_PROD_SP`, `PLC03::INIT_P501_SPEED`, `PLC03::INIT_CL_IN_SP` from the §7.6 row |
| 10 NTU, 5 °C, × 1.3 (`shortage-dirty-filter`) | the × 1.3 row, with `INIT_CL_IN_SP` 1.27 for 5 °C at 41.8 m³/h (the formula below) |

The formulas, which `make-pdm-matrix.mjs` `startState()` uses for any operating point and which reproduce every §7.6
row within 0.05 (`src/core/pdmMatrix.test.ts`):

- D(0) = 32.16 × scale; production = max(30, D(0))
- P-101 speed = √((8.3 − 1.8 + (9.1·10⁻⁴ + 7.14·10⁻⁴) Q²) / 15) at Q = production (§3.2, T-101 at 1.8 m)
- P-501 speed = √((40.78 + 1.0 − 2.25 + 3 (D(0)/70)² + 1.6·10⁻³ D(0)²) / 60) (§3.7; 4.0 bar = 40.78 m at ρg 9810)
- CL_IN_SP = (1 + k(T) · 216 / (5 D(0)))⁵, with k(T) = 0.15 × 1.08^(T − 20) per hour: the inverse of the outlet ÷ inlet
  ratio of five equal CSTRs at the 75 % level (§3.6). The table's warm row is 3.64; the formula gives 3.66.

**Filter start deposits and run timers.** A spec that sets `SIM_DEPOSIT_x0` sets the matching run timer: 22.9 h per
unit of deposit fraction, which is §7.6's own ratio (0.25 ↔ 5.7 h, 0.65 ↔ 14.9 h). `INIT_BW_SINCE_H` is the smaller.

**Wash-only start.** The wash-only machines (P-203, B-204) and the filter-fouling modes run with `RUN_MAX_H` 4,
`BW_GAP_H` 1 and `BW_OWN_GAP_H` 2 (§10.4). The default run timers (5.7 h and 14.9 h) are both over 4 h, so both filters
would ask for a wash on the first scan, which breaks C1. These specs therefore start filter A just washed (deposit
0.001, run timer 0) and filter B 2 h into its run (deposit 2 / 22.9 = 0.087, run timer 2.0), with `INIT_BW_SINCE_H`
0. The washes then alternate every 2 h from 2 h: about 12 a day.

**Timing.** Checks start at 60 s (alarms) or 600 s (values), clear-well and production checks at 3600 s, rules at t ≥
1 s (row 0 holds every PLC-side tag at 0). Faults start at 600 s or later, except the stated start-condition fault of
`backwash-cw-lowlow`. A fault that ends is followed by a recovery check, after `until` and a RESET at `until` + 60 s.

**Alarms.** "No alarm" is `ALM_ANY == false` on all three PLCs. An expected alarm is checked by name, with its window,
and that PLC's other alarms are listed as false (`turbidity-event` does this for PLC-03).

**Wear (§5.2).** The enable is an `equipmentFault` step at 600 s, `from` 1, `to` 1, `rampSeconds` 0.001. The life is in
running hours. With linear wear and the machine running all the time, w(t) = (t − 600) / (3600 × LIFE_H). Every wear
spec checks its labels with `healthFromWear` (the health is the §5.2 state of the wear) and `rulTracksRunHours` (the RUL
falls by exactly the running hours gained). These are exact, so they have no band.

**Bands (§10.1, C21).** Each band is 3σ of the windowed mean, plus half the instrument's calibration accuracy, plus a
model margin. The 1 s RMS condition channels and the industrial-profile transmitters carry their noise and calibration
figures in W1's `docs/wtp3/physics.md`, which does not exist yet. Where a band below depends on them it says so; those
bands are to be confirmed against the measured baselines (the last section) when W1 merges. Every other band is the
contract's own number or derived from the contract's equations, and is never wider than the contract's.

## The rule kinds (§10.5)

`check-dataset.mjs` keeps WTP-B's kinds unchanged and adds, for the works:

| Kind or option | Use |
|---|---|
| `massBalance` `flowUnit` (`L/min` default, `L/h`, `m3/h`), per-entry `unit`, volume `unit` (`L` default, `m3`) | P2 balances on the m³/h and m³ TRUTH_ tags; everything is converted to L and L/min, `toleranceL` stays in litres |
| `countStarts` (`min`, `max`, `minGap`) | Washes, rotations, a label pulse; `minGap` for "never two washes of A within 4 h" |
| `stdev` | The duty speed under FT101 noise; a true signal staying flat |
| `risesAcrossStarts`, `fallsAcrossStarts`, `withinAcrossStarts` (`divideBy`, `every`) | Event-anchored sampling: a value a fixed time after each start of a condition (a wash, a blower run) |
| `atStarts` | A condition at (or, with a negative offset, just before) each start of another: "each drain-down follows a permit" |
| `durations` | How long each stretch of a condition lasts: filter-to-waste under FTW_MAX, a handover of 22 ± 2 s |
| `sequence` | The values a label or a step takes, in order: health 0 → 1 → 2, a wash's steps 1 … 9, 0 |
| `changeWhile` | Row-to-row change while a condition holds: wear flat while a machine is stopped, RUL flat while it does not run |
| `rulTracksRunHours` | The RUL label falls by exactly the running hours gained (§5.2) |
| `healthFromWear` | The health label is the §5.2 state of the worst wear of the machine, outside maintenance |
| `changeBetween` | A relative change between two times within a band (M103_CUR +6–12 %) |
| conditions: `{ any: [...] }`, a column operand `{ tag, scale, offset }`, `change: s` | "normal or urgent permit", "FT101 within 3 % of FLOW_SP", "held for 2 s" |
| `fractionOfTime` `cond`; `order` `firstOnly`, `atLeast` | A two-sided band as a fraction; the first crossing of a noisy signal; a minimum gap |

Each kind and option has unit tests in `src/core/checkDataset.test.ts`. **WTP-B's 17 rules files give the same
results before and after**: the original and the new script were run on the same 17 WTP-B CSVs and the status and
detail of every rule were compared (see the status section).

## The scenarios

Status is the run against the W0 stub plant (constant transmitters at their §7.6 start values, stub programs that
only run the heartbeats and hold their start outputs). "runs" means it loads, every fault applies, and every check's
tag is published; the check failures are then the stub's, expected until W1 and W2 merge.

### Normal operation

| Spec | Proves | Derivations |
|---|---|---|
| `startup` (1800 s) | C1: steady from t = 0 | FT101 29.0–35.4 is D(0) 32.2 ± 10 % (§10.2). PT501 3.8–4.2 and AIT402 0.8–1.3 are §10.2's. The filter-level rule: 0.05 m is 1.19 % of LT201's 4.2 m span. At t = 0 each filter carries 16.1 m³/h on 5 m², 3.2 m/h, so by §3.4's level formula A (f 0.25) stands at +5.77 (51.6 %) and B (f 0.65) at +6.12 (59.9 %); 1.19 % of those is a relative 2.3 % and 2.0 %. Both values are averaged over 8 s (t 1–9 s and 596–604 s). |
| `normal-24h-5ntu`, `-10ntu`, `-cold` (86400 s) | P1, P2, acceptance 1 | LT301 30–85, LT101 35–90, FT101 ≤ 61, CT ≥ 15: §10.2 (the 3-day balance gives 54–80 %, 37–82 % and 53–81 %, and a minimum CT of 49, 42 and 58). Washes: the balance's 2.0, 4.0 and 4.0 a day give ≥ 2 (each filter ≥ 1), 3–5 and ≥ 3. Rotations: P-101 at 8 and 16 h, P-501 at 5.3, 13.3 and 21.3 h, P-401 at 2.7, 10.7 and 18.7 h (§7.1 stagger), so ≥ 2 each still holds when a wash defers one. Speed < 95 % on 95 % of each pump's running rows (P1). Floc G 40–47 at 5 °C: P9's 43.5 ± 2 plus a model margin of 1.5. The mass balances: 0.1 % (P2). The trapezoid integration of 1 Hz rows is exact on linear segments, and every flow here changes continuously (valves stroke over 5–30 s, drain-down is weir or orifice flow), so its error is far below 0.1 % of the 24 h throughput (≈ 1080 m³). FIX3: FT101 ≤ 63.6 always (60 × 1.05 for §7.1's handover, + 0.54 3σ noise) and ≤ 61 on ≥ 99.95 % of rows (a rule): the reading at the 60 m³/h clamp crosses 61 in handovers and single noise peaks. |
| `turbidity-event` (43200 s) | Dose follows turbidity; event washes; no false alarms | The dose line: stroke % = (5 + NTU) × FT101 / 32, so the 15 mg/L line is stroke = 0.469 × FT101. Before the event the ratio is 0.313, during it 0.781. AIT101's 30 s lag crosses 10 NTU 12 s after the step, so 60 s is the contract's margin. Filter-to-waste ≤ 1790 s: §3.4 gives 29 min (1740 s) at 20 NTU; FTW_MAX is 1800 s, less 10 s for the 1 Hz rows and the step timer. ≥ 2 washes in 3600–28800 s: at 20 NTU a run is 6.4 h, and both filters already carry deposit. |
| `turbidity-stop` (7200 s) | C-01-5 | A 5 → 40 NTU step through the 30 s lag crosses 30 NTU at 600 + 30 ln(35/10) = 637.6 s; with the 600 s on-delay the alarm is at 1237.6 s, inside [1200, 1300]. The fall crosses 25 NTU at 3016.8 s, and the alarm clears 600 s later, at 3616.8 s, inside [3600, 4200]. |
| `demand-high` (86400 s) | R6 at × 1.15 | §10.2's bands. "Production at 60" is `PLC03::TX_PROD_SP` ≥ 59.99 (the clamp writes exactly 60.0). |
| `shortage-dirty-filter` (64800 s) | A real shortage is signalled; machines protected | The overflow line is +7.5 m = 92.86 % of LT201. (FIX3, `fix-scenarios.md`): the × 1.3 demand starts at the night trough (41.8 m³/h) and exceeds the 60 m³/h capacity only from about 27100 s (§3.8; peak 76 m³/h at 47520 s), so 43200 s ended at LT301 33 %. Over 64800 s: LT301_LO at 44936 s, CT_LOW at 47829 s, LSLL301 at 54952 s, after which both P-501 stay stopped (latched, C-03-2). Both alarms are false before 27000 s. |

### Degradation

The crossing times of a 12 h life enabled at 600 s, A kept duty with `ROTATE_H` 1000:

| Crossing (§5.1) | w | t (s) | Alarm delay | Window checked | Contract window |
|---|---|---|---|---|---|
| VIB_HF 1.0 g → `_HF_HI` | 0.35–0.45 | 15720–20040 | 60 s | before 15500 false, then in [15500, 20500] | [15500, 20500] |
| VIB_VEL 4.0 mm/s → `_VIB_HI` | 0.60–0.70 | 26520–30840 | 60 s | [26000, 31500] | [26000, 31500] |
| VIB_VEL 6.6 mm/s → `_TRIP` | 0.85–0.95 | 37320–41640 | 10 s | [37000, 42000] | [37000, 42000] |

| Spec | Proves | Derivations |
|---|---|---|
| `p101a-bearing` | The P-F order and the trip windows | `risesAcross` HF at w 0.24, 0.49 and 0.74 (10800, 21600, 32400 s). TBRG within 2 % before w 0.5 (2 % of 55 °C is 1.1 K: the PT100 class's half accuracy plus the diurnal load change; to be confirmed against W1), then rising at w 0.5, 0.65 and 0.8. "FT101 within ±3 % of the pre-fault mean" is checked as FT101 within 3 % of FLOW_SP on 99 % of rows: FT101 follows the clear-well's production setpoint over the day, so a fixed pre-fault mean would fail on demand alone. A wash changes FLOW_SP in steps that the 10 s VFD ramp follows, a few tens of seconds a day (< 1 % of rows). FIX3: the trip window is [35500, 37200] (w 0.81–0.84 at the 88–92 % the duty runs at by 10 h; [37000, 42000] is w 0.85–0.95 at 80 %, §5.1 v2.3); TBRG flat only to w 0.40 (the healthy rise follows the speed), and TBRG must rise ≥ 20 % from w 0.5 to 0.8 (speed alone gives 8 %). |
| `p101a-wear-replace` | Maintenance resets the labels (C19) | The enable has `until` 45000 s. §5.2 restarts the onset after maintenance while the enable is 1, so without the `until` the wear would grow again once A returns to duty, and "BEARING = 0 after 48600" could not hold. A RESET at 48660 s clears the latched trip, so A is available for the `ROTATE_H` 2 rotation. |
| `p101b-bearing`, `p501b-bearing` (172800 s) | Wear accrues on running hours only | Flat while stopped: within one second of wear, 1/(12 × 3600) = 2.3·10⁻⁵, rounded to 2.5·10⁻⁵, for a feedback that lags the physics' running state by up to one row. (FIX3, `fix-scenarios.md`): RUNH is checked at the end of B's second 2 h run (P-101: 28800 s; P-501, staggered by 1/3: see fix-scenarios.md), 4.0 h ± 10 %. W5's 57000 s sample came after B's HF_HI (P-101B at 38501 s): §7.1 blocks a planned rotation while an alarm stands on either pump, so the worn duty B runs on to its trip (56762 s) and had 9.77 h. A rule checks that B stays duty while its HF_HI stands. |
| `p203-bearing`, `b204-bearing` (172800 s) | Wash-only wear, seen only while running | P-203 runs about 630 s a wash, so a 3 h life is about 17 washes; B-204 runs 180 s, so 1 h is 20 washes. The samples start at 21600 s (w ≈ 0.15–0.2), after the flat start below w 0.1. Offsets 300 s (P-203) and 120 s (B-204, after its 30 s start inhibit) sit mid-run. A stopped machine reads its healthy floor, ≤ 0.3 g. |
| `p501a-bearing` | As p101a on PLC-03 | (FIX3, `fix-scenarios.md`): PT501 > 2.8 bar through the trip changeover and back in 3.8–4.2 within 60 s, as `p501a-trip` (a trip stops A at once whatever caused it; 3.43 bar measured); 3.5–4.5 to the trip and on ≥ 99.8 % of [36000, 43000]. |
| `m103-gearbox` | The gearbox signature | GMF crosses 1.5 mm/s at w 0.5–0.6, t = 22200–26520 s, plus the 300 s delay: [22500, 26820]. Current: +9 % at w 1, linear in η, is +8.8 % at w 0.98 (43000 s), inside the contract's 6–12 %. Floc G ± 2 % until w 0.9 (P9). |
| `p102-diaphragm` (18000 s) | Coagulant wear to a works stop | w = (t − 600)/21600: w 0.2 at 4920 s, plus the 300 s delay, is DOSE_LO from 5220 s; w 0.3 at 7080 s. FT102 from w 0.03 to 0.47 falls 45.7 % (≥ 35 %). COAG_FAIL: w 0.5 at 11400 s plus 15 min is 12300 s, inside [12000, 13000]. AIT203A passes 0.2 NTU at w ≈ 0.24 (P10: D = 10 (1 − w), pass 4 %) plus the 30–40 min floc and filter lag, about 7900 s, after FT102 falls short at 4920 s. |
| `p401a-diaphragm` | The compound loop compensates, then saturates | The stroke goes as 1/(1 − w): +94 % at w 0.5 against +3 % at 1200 s. At 15000 s the flow is about 35.5 m³/h, the healthy stroke about 24 %, so the stroke saturates near w 0.76 (17000 s): AIT401_LO is false to 15000 s. |
| `f201a-fouling` (172800 s) | Fouling raises the clean head loss run to run | Sampled 3000 s after each return to service (B's wash comes 2 h after A's, so the sample is before it). DPT is divided by the filter's true flow (`divideBy`), since the demand swings ± 30 % over the day and DPT is nearly proportional to the flow. The nozzle term (0.10 m at 5 m/h, in Q²) still varies DPT/Q by about ± 4.5 % over 30–60 m³/h. The rise per wash (0.083 of the life) must beat that; how much it is depends on W1's irrecoverable residual. B's ± 5 % band is the contract's and is close to that 4.5 %; see "Open". |
| `b204-filter` (172800 s) | Inlet clog: PT206 falls, current rises, PT205 holds | PT206 falls 2.5 mbar a wash (−50 mbar at w 1, 20 washes), far above half the transmitter's accuracy. The current rises 0.5–0.75 % a wash, so every 5th wash is compared. PT205 within 2 % (P14). |

### Confounders (C19)

| Spec | Derivations |
|---|---|
| `p101b-vibdrift-healthy` | +10⁻⁴ mm/s per s from a 1.0–2.0 mm/s baseline reaches the 4.0 alarm after 20600–30600 s, but the 6.6 trip only after 46600 s, after the drift ends at 43200 s: so the trip check is false always. The true signal's spread while B runs is ≤ 0.2 mm/s (its speed varies 72–80 %, about ± 0.08 mm/s; the repeatability noise is W1's). |
| `p203-tbrg-stuck` | 40 °C is inside the span with good quality, so no CM fault; 12 washes a day from 2 h gives ≥ 8 in 24 h with margin. The fault lasts to the end (§10.2), so there is no recovery check. |
| `p501a-cur-drift` | +5·10⁻⁵ A/s over 42600 s is +2.1 A on about 20 A, inside the 0–40 A span: no over-range CM fault. |
| `p501a-wear-b-noise` | σ 0.2 g on a 0.1–0.3 g baseline: the 1.0 g alarm needs 600 scans in a row above it, which noise cannot give. |
| `p101a-wear-turbidity` | w = (t − 600)/86400 is 0.20–0.53 over the five samples. At 5 NTU only B's first wash (≈ 7.7 h) falls before the event; during it the run shortens to 8.3 h. |
| `p101a-cavitation` | (FIX3, `fix-scenarios.md`): rewritten to contract v2.2: XV-101 stuck at 600 s (shut since 400 s) with LT101 stuck, until 4200 s, RESET 4260 s. A draws air (0.3 at 2074 s) and trips on no-flow (2084 s), B runs dry and trips on vibration (2111 s): BOTH_FAILED, a works stop, no wear on either pump. B restarts at 4337 s with T-101 above 30 %. |

### Instrument faults

| Spec | Derivations |
|---|---|
| `lt301-disconnect` | Fault 2 s after the break. Production held 600 s from 602 s, then 45 m³/h from 1202 s; checked from 1215 s. No wash is due before 7.7 h, so the limit stays 60. |
| `pt501-stuck` | `PLC03::ROTATE_H` 1000 keeps A duty, so its speed is the one held. With the speed held at its 600 s value and demand rising from 32.2 to 40.8 m³/h by 6 h, the true outlet falls to about 3.75 bar: inside 3–5. |
| `ait402-drift` | (FIX3, `fix-scenarios.md`): the 0.8 mg/L check cannot happen (the outer loop's 25 h closed-loop time constant, and the day's demand lifting the final residual 1.0 → 1.28 mg/L at a fixed inlet). Redesigned: the analyser is fooled (truth ≤ AIT402 − 0.25 on [28800, 43200]); the controller is fooled (CL_IN_SP −15 to −50 % from 3600 to 42900 s, −8.3 % fault-free; ≤ 1.62 at 43100 s, fault-free 1.75); recovery. |
| `ft101-noise` | The PI's proportional term turns σ 3 m³/h into 0.4 × 3 = 1.2 % of speed: under the 3 % limit. |
| `dpt202a-drift` | At A's first request (about 14–16 h) the drift is 0.10–0.11 bar, so the true DPT is 0.08–0.09 bar, well below 0.17. `minGap` 14400 s is `BW_OWN_GAP_H`. |
| `ait101-disconnect` | The stroke at the held 10 mg/L dose is 10/32 × FT101; ± 5 % is §10.2's. |
| `lt101-disconnect`, `ft301-stuck`, `p501a-vib-disconnect`, `p203-cur-start` | §10.2's checks. XV-101 strokes in 5 s, so ZSO101 is clear by 611 s. |

### Duty/standby

| Spec | Derivations |
|---|---|
| `rotation-planned` | With `ROTATE_H` 1 the stagger puts P-401 at 20 min, P-501 at 40 and P-101 at 60, ± 2 min; `DUTY_IS_A` flips at the end of the 22 s handover, so the windows are [1080, 1345], [2280, 2545] and [3480, 3745]. By 14000 s P-101 has rotated 3 times and P-501 and P-401 4 times, ≥ 58 min apart. Each handover: both feedbacks true for `CHANGEOVER_S` + 2 = 22 ± 2 s. |
| `p101a-trip`, `p501a-trip` | A VFD trip shows at once on `_FLT`; the standby starts at once and its run relay is on within 5 s. `p501a-trip` is §10.3's example verbatim. |
| `p401a-trip` | A metering pump's trip is its run feedback lost for 5 s, so the alarm is at 1805 s and B runs by 1811 s. |
| `both-intake-failed` | XV-101 closes 60 s after no intake pump runs (1900 s): checked from 1965 s. CT low at about 17400 s (§10.2) in [15000, 18500]; LSLL at about 21400 s in [20500, 22500]. |
| `both-p401-failed` | B's trip is seen at 1905 s, then BOTH_FAILED, TX_DISINF_FAIL and the link: RX03_DISINF_FAIL by 1916 s. See "Open" for DISINFECTION_LOST. |
| `p101-noflow-process` | With FT101 read as 0, the PI's proportional step alone (0.4 × 32 = 12.9 %) lifts the speed past 80 % within the 10 s ramp; 10 s later the no-flow trips A (by about 1815 s). B then needs 20 s of running and 10 s of no-flow: LOWFLOW by about 1850 s. |

### Links

Stale 1.0 s after the last fresh heartbeat, alarm 5 s later: each link alarm is checked in [t, t + 7 s], false
before, and false again from 10 s after the link returns (3 s of freshness). `link-interface` drives every §8.2 TX
source with a test input in turn, 10 s apart, plain signals first and heartbeats last (so each "before" value is the
normal one, not a fallback), and checks the RX input 0.5 s later. The heartbeats are driven to 20001–20006, outside the
1–9999 count. The contract's probe names (`PLC03::BW_PERMIT`, `PLC02::CW_ROOM`) are §8.2's TX/RX names here.

### Backwash coordination and acceptance

| Spec | Derivations |
|---|---|
| `backwash-alternate` | B's wash starts at least 2 h (`BW_GAP_H`) after A returns to service: at f ≈ 0.65 and 3.6 m/h B stands near +6.2 m (62 %), below the 88 % that would make it urgent and waive the gap. |
| `backwash-dirty-companion` | LT201B < 92.9 % is +7.5 m (§10.2). |
| `backwash-permit-held` | (FIX3, `fix-scenarios.md`): 40 % → 47 % is 20.2 m³, but the two filters first store 7.5 m³ as their levels rise to the 60 m³/h equilibrium, so FT301 lags: (20.2 + 7.5)/28 = 0.99 h. The permit in [3300, 3800] s (measured 3548 s). |
| `backwash-valve-stuck`, `backwash-cw-lowlow` | §10.2's checks; the step sequence of the stuck valve is 0 … 6, 10, then 8, 9, 0 after RESET. |
| `acceptance` | (FIX3, `fix-scenarios.md`): W0 0.3 (W0 0.5 is past the HF crossing from step 0, so HF_HI stood from 90 s) and a 0.5 h life: w = 0.3 + 0.7 (t − 900)/1800 (the path runs from W0 to 1 over the life). At 72–76 % speed: `_HF_HI` in [1250, 1450] (measured 1342 s), VIB_HI in [1850, 2030] (1939 s). |

## The dataset format

Every scenario exports through `test-project --sample-hz 1 --csv <dir>` (or `run-datasets.mjs`), one CSV per spec:

- `t`, then one column per published tag as the PLC saw it: every transmitter, quality bit, feedback, command, alarm,
  status, link tag, and every `TRUTH_` tag of §6.6 (wear, health, RUL, running hours, replaced pulse per machine)
- the `SIM_` columns of the spec's inputs and faults
- `<TAG>__true` for every tag a fault touched, `fault:<kind>:<target>` per fault, and `label`

For wear the ground truth is `TRUTH_<M>_HEALTH` and `TRUTH_<M>_RUL_H` (§5.2, C18), not `label`, which only says a
wear enable or another fault is active.

## The PdM dataset matrix (§10.4)

`scripts/wtp/make-pdm-matrix.mjs` writes one spec per run to `examples/projects/water-works/datasets/pdm/` and a
`manifest.json` beside them. The specs are not in `project.json`, so `test-project` on the project ignores them, and the
script runs them itself, each in a private copy of the project (`test-project` reads only a project's own `tests/`).

**Design.** From the fixed matrix seed 2026, for each of the 13 wear modes, 10 runs drawn by Latin hypercube over the
seed (1–1000), raw turbidity (5, 10 NTU; 10 only at ≥ 10 °C), temperature (5, 15, 25 °C), demand scale (0.8, 1.0,
1.15), shape (linear, exponential, linear with jumps), life (continuous machines and pairs 12/24/48 h; P-203 3/5 h;
B-204 1/1.5 h; filters 48/96 h in service), onset (6–24 running hours; wash-only machines 1–3 h; filters 6–24 h in
service) and W0 (0 in 80 % of runs, 0.2–0.5 in 20 %). 30 % of the runs carry a 1 h maintenance window at the
predicted w 0.8, on the physics (`SIM_<M>_MAINT`) and the PLC (`<M>_MAINT`, or `PLC02::HS_F201x_OOS` for a filter)
together, followed by a RESET. 30 % carry an instrument fault (drift of 10 % of span over its window, noise of 2 % of
span, stuck, or disconnect) on one of the machine's own condition channels or its partner's, starting inside the
degrading window and lasting 2–8 h. Each spec checks that the health reaches 1 and nothing overflows.

**Duty fractions**, which turn running hours into sim time: 1 for M-103 and P-102; 0.81 for a filter (in service
but for about 45 min of each 4 h on the wash-only schedule); 0.5 for a pair at `ROTATE_H` 8; 0.0875 for P-203 (630 s
a wash, a wash every 2 h) and 0.025 for B-204 (180 s a wash). Each run lasts the onset plus
1.1 × the remaining life, in sim time, plus 2 h, capped at 7 days.

**The manifest** gives, per run: id, spec, CSV path, mode, machine, class, duty fraction, seed, the operating point,
the wear path, the enable time, the duration, the predicted onset, w 0.8 and failure times, the maintenance window
(both tags), the sensor fault (kind, tag, window, its `fault:` and `__true` columns), and the label columns (wear,
health, RUL, running hours, replaced, enable). Its header defines the health states and the RUL.

**Running it.** `--run` runs the plan (or `--chunk k/n` of it: the runs with index mod n = k − 1). Each finished run
leaves `<out>/done/<id>.json` (exit code, rows, wall time, CSV path), and a resumed job skips it. The CSV is gzipped
after the run (`<out>/csv/<id>.csv.gz`). Chunks run in separate processes with separate project copies, so four chunks
detached on the Mac run in parallel. `--smoke` writes four short runs (a continuous machine, a pair, a wash-only machine
and a filter; 1500 s, a 0.1 h life, a maintenance window at 1100–1200 s and a drift at 700–900 s) to `<out>/smoke/`
and runs them end to end.

**The budget does not close.** The contract's factor levels give 11,752 sim hours against its 8,000 h budget, so the
generator refuses to write the plan (as §10.4 says it must) unless `--budget` is raised. The per-mode table and the
options are in [requests/w5.md](requests/w5.md). The specs in `datasets/pdm/` are therefore not committed yet.

**The runner cannot yet export the long runs.** Measured on the stub (load average about 20 on 8 cores):

- With `--sample-hz 1 --csv`, a run went at 22× real time: 600 s in 27 s, of which 4.5 s was the simulation and 22.7 s
  the per-step sample of every tag. Without the CSV, `rotation-planned` (14400 s) ran at 44×. The contract assumed
  500×; the real physics will be slower than the stub.
- A row of the CSV is about 2.6 KB (833 columns), and `DatasetSampler.csv()` builds the file as one string. Node's
  largest string is 536,870,888 characters, about 57 h of rows. The 48 h scenarios fit; matrix runs of up to 7 days do
  not.
- The rows are held in memory as objects until the end of the run.

The request (E6) is a dataset column list independent of `--trace`, rows streamed to disk, and no full-tag sample on
every step when sampling at 1 Hz.

## Status against the stub

Every spec was checked three ways:

- **Statically.** `npx vitest run src/core/wwTags.test.ts` passes: every input, fault and check tag and every rules
  column is a `wwTags.json` tag or a runner column. `validate-project` and `check-wiring` are clean (0 errors, 0
  warnings). `validate-project` notes the specs are not yet in `project.json` (request 1).
- **Against the stub, cut to 3600 s.** Every spec was copied with its duration capped at 3600 s, keeping the inputs,
  faults and checks that fall inside that window, and run. The full lengths add up to about 760 sim hours, about 17 h at
  the stub's measured 44× (load average about 20). All 57 specs loaded and ran, and every fault applied (no exit 3).
  Every failed check is a value check on a published tag; none named a tag that was never published.
- **The smoke matrix** ran end to end, and a second run skipped all four runs (resume).

| Result on the stub (first 3600 s) | Specs |
|---|---|
| pass | `startup`, `normal-24h-5ntu`, `normal-24h-10ntu`, `turbidity-event`, `demand-high`, `p101a-bearing`, `p101a-wear-replace`, `p101b-bearing`, `p501a-bearing`, `p501b-bearing`, `b204-bearing`, `m103-gearbox`, `p102-diaphragm`, `p401a-diaphragm`, `f201a-fouling`, `p101b-vibdrift-healthy`, `p203-tbrg-stuck`, `p501a-cur-drift`, `p501a-wear-b-noise`, `p101a-wear-turbidity`, `p101a-cavitation`, `pt501-stuck`, `ait402-drift`, `ft101-noise`, `dpt202a-drift`, `ft301-stuck`, `link12-loss`, `link12-off`, `link23-loss-bw`, `network-loss`, `scaffold-truth-tags` (their checks in the first hour hold on constant values; the wear windows come later) |
| fail, as expected of the stub (it has no wear, no sequence, no alarms, no fallbacks, and constant transmitters) | `normal-24h-cold` (floc G is the stub's constant), `turbidity-stop`, `shortage-dirty-filter`, `b204-filter`, `p203-bearing`, `p203-cur-start`, `lt301-disconnect`, `lt101-disconnect`, `ait101-disconnect`, `p501a-vib-disconnect`, `rotation-planned`, `p101a-trip`, `p501a-trip`, `p401a-trip`, `both-intake-failed`, `both-p401-failed`, `p101-noflow-process`, `link-interface` (the stub's permits start false, §8.2's initial value), `link13-loss`, `backwash-alternate`, `backwash-dirty-companion`, `backwash-permit-held`, `backwash-valve-stuck`, `backwash-cw-lowlow`, `acceptance` |
| fail from the cut only | `scaffold-link-loss`: the cut dropped its last fault (220–240 s of a 260 s spec); it is unchanged from W0 |

The rules files were not run against the stub, since its constant CSVs say nothing about them; they were checked for
their columns by the gate. Their first real run is after W1 and W2 merge: `node scripts/wtp/run-datasets.mjs --project
examples/projects/water-works`, detached.

## Measured healthy baselines (§11.2)

To be measured when W1 merges, from `normal-24h-5ntu`'s CSV: the mean and spread of every `_VIB_VEL`, `_VIB_HF`,
`M103_VIB_GMF` and `_TBRG` at each normal operating point, against §7.7's zone A and the healthy targets. A baseline
outside zone A is a physics defect for W1, not a reason to move a limit.

## Open

These are reported to the coordinator in [requests/w5.md](requests/w5.md); none of them is loosened in the specs.

1. The PdM matrix needs 11,752 sim hours against the 8,000 h budget (request 2).
2. The dataset export holds every row in memory and builds one string, so it cannot carry runs past about 57 h, and it
   samples every tag on every step (request 3).
3. `p101a-cavitation`: the contract's "AIR > 0.3 before the stop" contradicts §3.2's 25 % stop and 23 % air limit
   (request 6).
4. Checks kept as written though the contract's own numbers make them doubtful: `ait402-drift` (0.8 mg/L by
   28800 s), `both-p401-failed` (DISINFECTION_LOST before LSLL), `shortage-dirty-filter` (LSLL inside 12 h),
   `f201a-fouling` (B within ± 5 % against a ± 4.5 % nozzle-term spread) (request 7).
5. The filters are balanced together, since there is no per-filter inflow tag (request 5).
6. The bands that rest on instrument noise and calibration (TBRG 2 %, the VIB_VEL spread 0.2 mm/s) are to be
   confirmed against W1's figures and the measured baselines.

FIX3 (`fix-scenarios.md`) closed items 3 and 4 for `p101a-cavitation`, `ait402-drift` and `shortage-dirty-filter`
(contract v2.3). `both-p401-failed` and `f201a-fouling` pass as written and were left alone.
