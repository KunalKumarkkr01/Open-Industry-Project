# WTP-B scenario tests (contract v2)

Each `*.test.json` is a `test-project` spec ([docs/project-tests.md](../../../../docs/project-tests.md)) written
against the tag names and behaviour in [docs/wtp/contract.md](../../../../docs/wtp/contract.md) and
[docs/wtp/control-v2.md](../../../../docs/wtp/control-v2.md). Run them all, with the dataset:

```
npm run test-project -- examples/projects/water-treatment --sample-hz 1 --csv <dir>
```

Don't pass `--trace` with noisy tags on the 24 h specs. The workers send the whole trace back, and that ran out of
memory. Read the CSV instead.

A test that needs a backwash provokes one: DPT201 is held at 0.8 bar by a `sensorStuck` fault for 100 s, longer than
the 30 s on-delay. This puts each backwash at a known time. The 4 h minimum-interval counter starts full, so the first
backwash can come at 1800 s.

## Specs

| Spec | What it proves | Contract |
|---|---|---|
| `normal-24h-5ntu`, `normal-24h-15ntu` | 24 h with no fault: LT301 within 45–75 % from 1 h, no `ALM_` true, P101_SPEED_SP ≤ 95 % at every hour, cavitation and air entrainment below 0.05, no overflow, residual within 0.5–1.5 mg/L | P1, Acceptance 1 |
| `t101-lt101-disconnect-inlet-closes` | An LT101 wire break trips P-101, XV-101 (command and ZSO101) closes within 5 s and stays shut, and T-101 never overflows. After restore and RESET, P-101 restarts | P2, control "T-101", Acceptance 2 |
| `t101-xv101-stuck-open-overflow` | XV-101 forced open and P-101 forced off: LSHH101 and ALM_LT101_HH trip, LT101 reads full, and TRUTH_T101_OVERFLOW reports the spill (at least 20 l/min) | P2 (H6, Q3) |
| `lt301-disconnect-hold-then-stop` | An LT301 wire break sets ALM_LT301_FAULT. P-101 keeps running for 55 s, stops by 62 s and stays stopped, and T-301 never overflows. RESET clears the alarm | control "Level faults" (Q4), P2 |
| `dryrun-strainer-cavitation` | SIM_P101_STRAINER ramps 0 → 0.97 and stays: the flow starves below demand, LT301 falls, the level loop speeds P-101 up until NPSHa runs out (about 90 % speed; at the normal 70 % no clog can cavitate this flooded suction), TRUTH_CAVITATION rises, FT101 misreads, ALM_P101_NOFLOW trips and latches P-101 off (at about 5600 s) | P7, P8, control "ALM_P101_NOFLOW" |
| `dryrun-t101-drained-lt101-stuck` | LT101 stuck at 90 % (quality good, so no level fault): XV-101 closes, P-101 drains T-101, air entrainment rises and ALM_P101_NOFLOW trips P-101 | P6 (H1), control |
| `dryrun-physics-forced-run` | P-101 forced to keep running on an empty T-101: true flow ≤ 5 l/min, current falls to no-load (1.6–1.8 A: the magnetising floor is 1.65 A and no-load 1.69 A, against 2.40 A loaded), vibration rises above 0.25 g | P6 (H1) |
| `xv201-actuator-fail` | XV-201 held shut while the program commands it open: ZSC201 makes, ALM_XV201_FAIL sets after the 10 s on-delay and latches, the shut valve passes no true flow, RESET clears it | P3, control "ALM_XV201_FAIL" |
| `filter-fouling-backwashes` | SIM_F201_FOULING = 0.5 with four backwashes 6 h apart. DPT201 is sampled 3000 s after each trigger, while the level loop refills T-301 at P-101's 200 l/min flow limit, so every run is read at the same flow (FT101 190–210 l/min) | P13 (Q7) |
| `filter-clean-backwashes` | The same schedule with no fouling: the baseline for the comparison above | P13 (Q7) |
| `backwash-min-interval` | A second DPT201 trigger 2 h after a backwash raises ALM_DPT201_HI but starts no backwash before 4 h | control "Backwash" |
| `backwash` | Raw turbidity at 150 NTU puts AIT201 over 0.5 NTU. After the 5 min delay the sequence runs once (XV-201 closes, ZSC201 makes, P-202 runs), and the plant returns to service | control "Backwash", P13 |
| `backwash-ripening-to-waste` | At 15 NTU, after P-202 the filter runs to waste: XV-202 opens, ZSC202 breaks, TRUTH_F201_TO_WASTE ≥ 60 l/min and AIT201 ≥ 0.3 NTU early. Then XV-202 closes, XV-201 reopens and AIT201 ≤ 0.3 | P12, XV-202 addition |
| `ait301-disconnect-flow-paced` | An AIT301 wire break sets ALM_AIT301_FAULT, and P-302 keeps dosing (speed 5–95 %). The residual is within 0.5–1.5 mg/L when the analyser returns, and RESET clears the alarm | P14, control "Chlorine" |
| `p302-wear-saturates` | SIM_P302_WEAR ramps 0 → 1: AIT301 holds 1.0 ± 0.25 while the PI compensates, P302_SPEED_SP saturates, then ALM_AIT301_LO | P14, control "Chlorine" |
| `temperature-step-viscosity` | SIM_WATER_TEMP 10 → 30 °C: TT101 follows, the flow stays at 100–150 l/min before the step and 100–160 after it (the step cuts the bed's head loss by about 23 %, so the pump delivers about 150 l/min until the level loop trims it), no backwash and no cavitation | P11, P15 |
| `acceptance` | Acceptance scenario 3: normal run; at 600 s the LT101 disconnect trips P-101, XV-101 closes within 5 s and nothing overflows; restore and RESET restarts P-101; bearing ramp from 900 s raises ALM_P101_VIB_HI | Acceptance 3 |
| `startup`, `chlorine`, `actuator-dead` | Earlier specs, kept. `startup` now allows P101_SPEED_SP 40–95 % (P1 headroom). `actuator-dead` checks T-301's draw-down in its rules file: 150 s without P-101 lowers the 72 m³ clear-well by only 0.43 % | P1 |

The SKAB comparison (`skab-compare`, Acceptance 4) is in [water-treatment-skab](../../water-treatment-skab/), below.

## Dataset rules: what a spec cannot check

A `test-project` check reads one step at a time. These need the whole run, so they are rules in
`<spec>.rules.json`. [scripts/wtp/check-dataset.mjs](../../../../scripts/wtp/check-dataset.mjs) judges a spec's
CSV against them, and [scripts/wtp/run-datasets.mjs](../../../../scripts/wtp/run-datasets.mjs) runs every spec that has
a rules file (`--sample-hz 1 --csv`, no `--trace`) and then checks each CSV:

```
node scripts/wtp/run-datasets.mjs [--only normal-24h-5ntu,backwash] [--out <dir>]
node scripts/wtp/check-dataset.mjs <dir>/normal-24h-5ntu.csv --rules examples/projects/water-treatment/tests/normal-24h-5ntu.rules.json
```

| Rules file | Rules | Contract |
|---|---|---|
| `normal-24h-5ntu`, `normal-24h-15ntu` | P101_SPEED_SP < 95 % for ≥ 95 % of the time from 1 h; FT101 ≤ 205 l/min on ≥ 99 % of the in-service rows (the 200 l/min flow limit plus FT101's accuracy: P-101 refills T-301 after a backwash but never out-pumps the raw supply for long); T-101 and T-301 mass balance | P1, P2 |
| `filter-fouling-backwashes` | DPT201 (60 s mean) at 26400, 48000, 69600 s rises strictly; the XV-202 / XV-201 interlock; T-301 balance. The first run is left out: it starts from the scene's 1500 g/m² mid-run deposit, so its backwash leaves more behind than the later ones | P13 |
| `filter-clean-backwashes` | DPT201 at the same times stays within 5 % of the first; the interlock | P13 |
| `actuator-dead` | LT301 (60 s mean) falls at least 0.4 % from 270 s to 420 s: 150 s of 125 l/min demand is 312 L, 0.43 % of the 72 m³ clear-well (0.7 % of the level) | control "P-101 protection" |
| `temperature-step-viscosity` | DPT201 at 7100 s is at least 15 % below its value at 3500 s | P11, P15 |
| `dryrun-strainer-cavitation` | cavitation starts before ALM_P101_NOFLOW; while P-101 runs and FT101 < 40, TRUTH_FT101 > 50 (the no-flow trip stops P-101 within 10 s of FT101 reading under about 37 l/min, so a running pump never reads under 25) | P8 |
| `dryrun-t101-drained-lt101-stuck` | air entrainment starts before ALM_P101_NOFLOW; T-101 balance | P6, P2 |
| `backwash`, `backwash-ripening-to-waste` | XV-202 open only with XV-201 shut and P-101 running; XV-202 closes before XV-201 reopens, within 30 s; T-301 balance | P12, P2 |
| `lt301-disconnect-hold-then-stop` | P101_SPEED_SP at 620 and 650 s within 1 % of its value at 598 s (held); T-301 balance | control "Level faults" |
| `ait301-disconnect-flow-paced` | P-302 runs on every row of the fault; the true residual stays within 0.5–1.5 mg/L | P14 |
| `p302-wear-saturates` | P302_SPEED_SP reaches 99 % before ALM_AIT301_LO | P14 |
| `t101-xv101-stuck-open-overflow`, `t101-lt101-disconnect-inlet-closes` | T-101 balance, overflow included | P2 |
| `xv201-actuator-fail` | while ZSC201 is made, TRUTH_FT101 ≤ 0.5; T-301 balance | P3, P2 |
| `acceptance` | T-101 and T-301 balance | P2 |

The mass balances and the true residual read tags the contract does not define yet: TRUTH_RAW_INFLOW,
TRUTH_DEMAND, TRUTH_P202_FLOW, TRUTH_T101_VOLUME, TRUTH_T301_VOLUME (litres) and TRUTH_T301_CHLORINE (mg/L). Those
rules carry `skipIfMissing`, so they report SKIP, not FAIL, until the part writes them. The transmitters can't stand in
for them: LT301's ±0.25 % of 72 m³ is 180 L, about the whole 0.1 % tolerance of a day's throughput.

`order` and `whileThen` read 1 Hz rows, so two events in the same second count as in order.

`validate-project` notes the `.rules.json` files as unreferenced. They are read only by the scripts above.

## The SKAB variant

The SKAB comparison runs in [water-treatment-skab](../../water-treatment-skab/) only: the same plant with
`instrumentProfile: skab`, and a program that holds P-101 at SKAB's fixed operating point (SKAB's rig has no control
loop). Its `skab-normal` (1800 s) and `skab-compare` (4 h, window 10800–14400 s) CSVs pass `compare-skab` on both the
means and the std bands:

```
npm run test-project -- examples/projects/water-treatment-skab --sample-hz 1 --csv <dir>
node scripts/wtp/compare-skab.mjs <dir>/skab-compare.csv --from 10800
```

The variant keeps its own copy of the part, because a project's library holds every part it uses.
`node scripts/wtp/sync-skab-project.mjs` rebuilds it: `add-part` places the plant with the main scene's params plus
`instrumentProfile=skab`; the variant's program, tests and project.json are its own and are kept. Run it after every
change to the part. `src/core/skabProjectSync.test.ts` fails when the copy is out of step.
