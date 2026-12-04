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
| `dryrun-strainer-cavitation` | SIM_P101_STRAINER ramps 0 → 1: TRUTH_CAVITATION rises, FT101 misreads below 25 l/min, ALM_P101_NOFLOW trips and latches P-101 off | P7, P8, control "ALM_P101_NOFLOW" |
| `dryrun-t101-drained-lt101-stuck` | LT101 stuck at 90 % (quality good, so no level fault): XV-101 closes, P-101 drains T-101, air entrainment rises and ALM_P101_NOFLOW trips P-101 | P6 (H1), control |
| `dryrun-physics-forced-run` | P-101 forced to keep running on an empty T-101: true flow ≤ 5 l/min, current falls to no-load (0.5–1.35 A), vibration rises above 0.25 g | P6 (H1) |
| `xv201-actuator-fail` | XV-201 held shut while the program commands it open: ZSC201 makes, ALM_XV201_FAIL sets after the 10 s on-delay and latches, the shut valve passes no true flow, RESET clears it | P3, control "ALM_XV201_FAIL" |
| `filter-fouling-backwashes` | SIM_F201_FOULING = 0.5 with four backwashes 6 h apart. DPT201 is sampled 2 h into each following run | P13 (Q7) |
| `filter-clean-backwashes` | The same schedule with no fouling: the baseline for the comparison above | P13 (Q7) |
| `backwash-min-interval` | A second DPT201 trigger 2 h after a backwash raises ALM_DPT201_HI but starts no backwash before 4 h | control "Backwash" |
| `backwash` | Raw turbidity at 150 NTU puts AIT201 over 0.5 NTU. After the 5 min delay the sequence runs once (XV-201 closes, ZSC201 makes, P-202 runs), and the plant returns to service | control "Backwash", P13 |
| `backwash-ripening-to-waste` | At 15 NTU, after P-202 the filter runs to waste: XV-202 opens, ZSC202 breaks, TRUTH_F201_TO_WASTE ≥ 60 l/min and AIT201 ≥ 0.3 NTU early. Then XV-202 closes, XV-201 reopens and AIT201 ≤ 0.3 | P12, XV-202 addition |
| `ait301-disconnect-flow-paced` | An AIT301 wire break sets ALM_AIT301_FAULT, and P-302 keeps dosing (speed 5–95 %). The residual is within 0.5–1.5 mg/L when the analyser returns, and RESET clears the alarm | P14, control "Chlorine" |
| `p302-wear-saturates` | SIM_P302_WEAR ramps 0 → 1: AIT301 holds 1.0 ± 0.25 while the PI compensates, P302_SPEED_SP saturates, then ALM_AIT301_LO | P14, control "Chlorine" |
| `temperature-step-viscosity` | SIM_WATER_TEMP 10 → 30 °C: TT101 follows, flow stays at 100–150 l/min, no backwash and no cavitation | P11, P15 |
| `acceptance` | Acceptance scenario 3: normal run; at 600 s the LT101 disconnect trips P-101, XV-101 closes within 5 s and nothing overflows; restore and RESET restarts P-101; bearing ramp from 900 s raises ALM_P101_VIB_HI | Acceptance 3 |
| `skab-compare` | A 4 h run at SKAB's operating point (125 l/min, 28.5 °C) for `compare-skab`. The checks hold in both profiles: true flow within 125 ± 12.5 l/min, P101_TMOT, P101_VIB, TT101 in band, no cavitation | Acceptance 4 |
| `startup`, `chlorine`, `actuator-dead` | Earlier specs, kept. `startup` now allows P101_SPEED_SP 40–95 % (P1 headroom) | P1 |

## Checks the runner cannot express

The closest checkable form is in the spec. The rest is read from the CSV.

- **A value against an earlier value of itself.** A right-hand side is read at the same step. So "post-backwash DPT201
  rises from run to run" (P13) and "DPT201 falls with temperature" (P11) can't be checks. Compare DPT201 in the CSVs:
  - Fouling: compare `filter-fouling-backwashes` at 9000, 30600, 52200 and 73800 s. Each value should be higher than
    the one before. `filter-clean-backwashes` should stay within 5 % of its first value at the same times.
  - Temperature: in `temperature-step-viscosity`, DPT201 at 7100 s should be below its value at 3500 s.
- **A fraction of the time.** P1's "below 95 % for at least 95 % of the time" is sampled hourly, so the spec is
  stricter or looser than P1 depending on where the samples land. Compute the fraction from the CSV.
- **Two conditions at one step, or an order of events.** "Cavitation rises before NOFLOW trips" and "FT101 misreads
  while TRUTH_FT101 stays physical" (P8) need both tags at the same step. Read the FT101 and TRUTH_FT101 columns.
  "XV-202 open only while XV-201 is shut" needs a BOOL implication, and `min` / `max` refuse BOOLs.
- **Integrals.** The mass balance (P2) and "all pumped water reaches T-301" (P3) need ∫Q dt. The specs check only that
  overflow stays 0 or appears.
- **A held value.** "P-101 holds its last good speed" (LT301 fault) and "dosing at the last good ratio" (AIT301 fault)
  need the value from before the fault. The specs check that P-101 and P-302 keep running.
- **The true chlorine residual during an AIT301 fault.** No `TRUTH_` tag carries it, and checks can't read the CSV's
  `AIT301__true`. The spec checks the residual once the analyser returns.
- **Means and standard deviations.** `skab-compare` checks per-sample bands only. The mean and std bands come from
  `node scripts/wtp/compare-skab.mjs` on its CSV (window 10800–14400 s, `--means-only` on the industrial scene).
- **Choosing a scene variant.** A project holds one scene (format 4). A spec's `scene` key is only a routing hint for
  older multi-scene documents, so `skab-compare` (`"scene": "scene-skab"`) runs on whatever scene the folder holds.
  The `scene-skab` variant (the same plant with `instrumentProfile: skab`) needs a project of its own, for example
  `examples/projects/water-treatment-skab/` with this spec copied into its `tests/`.
- Only the specs listed in `project.json` run in the app. The new specs are not listed yet. `test-project` runs them
  all and prints a note for each unlisted one.
