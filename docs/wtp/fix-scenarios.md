# WTP-B scenario fixes (workstream F)

The WTP-B scenario suite on the merged v2 plant (`wtp/base`: physics v2, control v2, tests v2, visuals) failed 11 of
22 specs. Each failure below has its root cause, the fix, whether the test or the code was wrong, and the evidence.
"Code" means the PLC program (`examples/projects/water-treatment/plc/program.st`); the physics (`wtpPhysics.js`,
`part.js`) is unchanged, so the part was not rebuilt and the SKAB variant's part copy stays in step.

## Failures

| Failure | Root cause | Fix | Test or code | Evidence |
|---|---|---|---|---|
| startup: FT101 173.9 at 30 s; P101_VIB 0.274 at 30 s | The level PI starts its integral at `SPEED_INIT` = 85 %, a v1 value. T-301 starts at its 60 % setpoint, so the loop has no error to move it, and P-101 runs at 85 % (174 l/min against 125 l/min demand) for hours; the vibration follows the speed. | `SPEED_INIT` (and P101_SPEED_SP's initial value) 70 %, the v2 normal point (69.9 %, 125 l/min on the mid-run start deposit, physics-v2.md) | code | Trace at 27–30 s: LT301 60.1 %, P101_SPEED_SP 84.8 %, TRUTH_FT101 174.0 l/min. After the fix startup passes: FT101 in 110–140 and P101_VIB in 0.18–0.261 g from 30 s |
| acceptance: FT101 173.9 at 30 s | Same as startup | Same | code | acceptance passes after the fix |
| dryrun-physics-forced-run: P101_VIB 0.276 at 60 s | Same as startup (85 % speed) | Same | code | P101_VIB 0.203–0.231 g over 60–599 s after the fix |
| dryrun-physics-forced-run: P101_CUR 1.69 at 3000 s (spec ≤ 1.35) | The spec predates P9's magnetising floor. A dry motor draws its no-load current, 1.69 A at any speed: I_mag is 1.65 A (30 % of the 5.5 A rating) and the active part is the no-load losses (physics-v2.md, "No-flow trip") | The band is 1.6–1.8 A: 1.69 A ± 5 % for the 1 % calibration error and the 1.2 % supply wander (3σ), still well under the 2.40 A drawn loaded | test | P101_CUR 1.670–1.705 A over 3000–3600 s, TRUTH_AIR_ENTRAINMENT 1 |
| actuator-dead: LT301 never ≤ 55 between 300 and 449 s | A v1 expectation (3 m³ T-301). 150 s without P-101 at 125 l/min takes 312 L out of the 72 m³ clear-well, a 0.43 % fall | The step check is replaced by `actuator-dead.rules.json`: LT301 (60 s mean) falls at least 0.4 % (relative) from 270 s to 420 s | test | LT301 60.10 % → 59.74 %, a 0.59 % fall |
| dryrun-strainer-cavitation: TRUTH_CAVITATION never ≥ 0.1 | Correct physics, a scenario the physics cannot produce. At the normal 70 % speed a flooded suction cannot reach the vapour pressure: the suction loss can only use the pump's 9.5 m shut-off head less the 2.9 m static lift, so NPSHa stays above about 5 m however blocked the strainer is, and the flow just starves (the "Accepted simplifications" in physics-v2.md say so). Cavitation needs about 90 % speed. The 1200 s ramp to a fully blocked strainer starved the flow and tripped ALM_P101_NOFLOW at 70 % speed with no cavitation | The strainer clogs to 97 % over 1200 s and stays there. The flow falls below demand, LT301 falls, the level loop speeds P-101 up, NPSHa runs out at about 90 %, FT101 misreads the two-phase flow and ALM_P101_NOFLOW trips at about 5600 s (duration 7200 s, the end checks from 6000 s). The rule "FT101 < 25 while TRUTH_FT101 > 50" reads FT101 < 40: the no-flow trip stops P-101 within 10 s of FT101 reading under about 37 l/min, so a running pump never reads under 25 | test (and a contract point, below) | Probe of the operating point (clean bed, 1.2 m in T-101): no cavitation at any clog at 70 % or 80 % speed, cavitation 0.62 at 90 % and clog 0.98. Clog plateaus 0.96 / 0.97 / 0.98 trip at 6663 / 5628 / 4737 s, each after cavitation starts. At 0.97: cavitation 0.66 before the trip, FT101 36.6 l/min while TRUTH_FT101 is 77 |
| filter-clean-backwashes, filter-fouling-backwashes: a backwash at 1200 s, then none at 23400, 45000, 66600 s | The 85 % start (startup's root cause) put 174 l/min through the mid-run bed, so DPT201 passed 0.6 bar and backwashed at about 1200 s. The provoked trigger at 1800 s then came within 30 min of that backwash, which latched `ALM_DPT201_FAULT` (DPT201 implausibly high on a fresh bed) with no RESET in the spec, and that disabled the head-loss trigger for the rest of the run | The startup fix | code | After the fix the backwashes start at 1831, 23431, 45031, 66631 s and ALM_DPT201_FAULT stays false |
| filter-clean-backwashes, filter-fouling-backwashes: FT101 165–192 at 9000, 30600, 52200, 73800 s (spec 100–150); the DPT201 run-to-run rules | 2 h after a backwash the level loop is still refilling T-301, so the flow is above demand, and it differed from run to run (186 / 174 / 165 / 164 l/min). DPT201 grows with the flow (laminar and nozzle terms), so the run-to-run rules compared flows, not beds: the fouling DPT201 fell from run 1 to run 2 | The samples move to 3000 s after each trigger (4800, 26400, 48000, 69600 s), inside the refill, which now runs at P-101's 200 l/min flow limit in every run. The step checks expect FT101 190–210 there. The rules compare runs 2–4: run 1 starts from the scene's 1500 g/m² mid-run deposit, so its backwash leaves more behind than the later ones | test | FT101 (60 s means) 199.96–200.08 l/min at every sample time. DPT201 at runs 2–4, clean: 0.1999 / 0.1985 / 0.2002 bar (within 0.9 %); fouling: 0.2274 / 0.2299 / 0.2358 bar (rising), 13.8 / 15.8 / 17.8 % above clean |
| normal-24h-15ntu, normal-24h-5ntu: ALM_DPT201_HI true at 21987 s / 62641 s | ALM_DPT201_HI used the backwash trigger's limit (0.6 bar) with a shorter on-delay (15 s against 30 s), so every terminal-head-loss backwash raised the alarm 15 s before it started. Acceptance 1 allows no `ALM_` on a normal day | ALM_DPT201_HI is enabled only while a backwash request is held off (the 4 h minimum interval, T-301 low or faulted, a valve or P-101 fault). A backwash that does not restore the bed is already ALM_DPT201_FAULT | code | Before: ALM_DPT201_HI rises 15 s before each BACKWASH_ACTIVE. After: false all day in both runs; backwash-min-interval (the held-off case) still raises it |
| normal-24h-15ntu, normal-24h-5ntu: LT101 34.97 % (band 35–90); P101_SPEED_SP 95.7 % at 21600 s (after the startup fix) | After each backwash the level loop drives P-101 towards full speed to refill T-301. A clean bed then passes up to 268 l/min, more than T-101's raw supply (220 l/min, 198 at its daily low), so T-101 drained: to 35 % before the startup fix, and to the 15 % low stop after it, where P-101 cycled on its low-level permissive | A flow limit on P-101: the level loop's upper speed limit is an integrating override that holds FT101 at 200 l/min (the raw supply's daily low); the PI clamps its integral to it. A lost FT101 releases it. The spec's "FT101 ≤ 150 from 600 s" forbade the refill itself and is replaced by a rule in the rules files: FT101 ≤ 205 l/min on ≥ 99 % of the in-service rows | code (limit), test (FT101 check) | Before: LT101 14.99 %, FT101 up to 257.8 l/min (saturated) for hours after each backwash. After: LT101 ≥ 39.6 %, FT101 ≤ 205 on 99.95 % (15 NTU) and 99.98 % (5 NTU) of the in-service rows, P101_SPEED_SP < 95 % on 99.99 % and 100 % of the time, hourly samples at most 86.1 % |
| normal-24h-15ntu: LT301 44.99 % at 24370 s (band 45–75) | The level loop trails the filter's rising head loss. At 15 NTU the speed must climb about 4 % an hour over a filter run, and a PI on an integrating tank follows a ramp with an offset of rate · Ti / Kp, 3.7 % at Kp 1.2. Backwashes therefore started from about 57 %, and the backwash plus 30 min of filter-to-waste takes 8.5 m³ (11.8 %) out of T-301 | Kp 1.2 → 3 (Ti 3600 s kept): offset 1.5 %, damping 0.3 → 0.47. physics-v2.md turned a faster loop down because it drove P-101 to full speed after each backwash, which the flow limit now prevents | code | 15 NTU with the flow limit: Kp 1.2 gave LT301 min 45.03 % (backwashes starting at 57.8–57.9 %), Kp 2 45.9 %, Kp 3 46.40 % (backwashes starting at 59.1–59.3 %); 5 NTU at Kp 3: 50.12 %. LT301 stays at most 63.1 % |
| normal-24h: FT101 170 at 600 s (spec ≤ 150 from 600 s) | The 85 % start, then the refill after each backwash | The startup fix, and the rule above | code, test | See the two rows above |
| temperature-step-viscosity: BACKWASH_ACTIVE at 31 s, P101_RUNNING false at 31 s, FT101 245 at 1800 s | The 85 % start at 10 °C: 174 l/min through the mid-run bed with 10 °C water (viscosity × 1.57) passes 0.6 bar at once, the start-up's full minimum-interval counter lets the backwash start, and the refill after it ran P-101 at 245 l/min | The startup fix | code | After the fix: no backwash, P-101 runs throughout, DPT201 at most 0.569 bar from 1800 s, and DPT201 falls 28 % from 10 to 30 °C |
| temperature-step-viscosity: FT101 150.17 at 3635 s (after the Kp change) | The step to 30 °C cuts the bed's mostly laminar head loss by about 23 % (viscosity 1.31 → 0.80 mPa·s), so at the speed that held demand in 10 °C water the pump moves along its curve to about 150 l/min until the level loop trims it. With Kp 1.2 the loop had been trailing demand at 10 °C (114.6 l/min), so the jump stayed under 150 by luck | FT101 100–150 from 1800 to 3599 s, and 100–160 from 3600 s: about 150 plus the demand's +4 % daily swing and FT101's 1 % | test | FT101 122.5 → 148.3 l/min across the step at a constant 75.3 % speed; maximum 150.0 l/min at 3639 s |
| skab-compare (main project): TRUTH_FT101 107.7 and FT101 108.3 at 10800 s | It duplicated water-treatment-skab's spec on the level-controlled plant, whose 85 % start had overfilled T-301, so the loop was throttling P-101 to 108 l/min | Removed from the main project's tests and project.json. water-treatment-skab now lists its `skab-compare.test.json`. That copy checked BACKWASH_ACTIVE, ALM_P101_VIB_HI and ALM_P101_TRIP, which the SKAB program (a fixed-speed pump with no protection) does not have, and TT101 within ±1 °C, which the skab profile's 0.75 °C TT101 wander breaks by design; those checks are dropped and TT101 gets ±2.5 °C (3.3σ) | test | water-treatment-skab: 2 of 2 pass. compare-skab passes the full check on skab-normal.csv (from 120 s) and skab-compare.csv (from 10800 s) |

## Where the contract is wrong or silent

- **P7 and the SIM_P101_STRAINER row say a suction restriction causes cavitation.** With this pump on a flooded
  suction it can only at high speed. physics-v2.md lists that as an accepted simplification, but the contract and the
  scenario expected cavitation from the strainer at the normal speed. The physics is right (the suction loss cannot
  exceed the head the pump develops), so the scenario was changed, not the physics. The contract should say that a
  strainer clog starves the flow at the normal speed and cavitates only once the level loop has sped P-101 up.
- **P-101's flow limit is new control behaviour.** The contract's P-101 speed section has only the level PI within
  40–100 %. P1 sizes P-101 at 1.3 × demand at the terminal head loss, which puts a clean bed's full-speed flow
  (268 l/min) above the raw supply (220 l/min). The program needs some limit, and the contract should name it.
- **The level PI tuning** in physics-v2.md (Kp 1.2, Ti 3600 s) does not meet P1's 45 % floor with the real program at
  15 NTU. The program uses Kp 3; physics-v2.md notes that its vibration limits and sizing runs were derived under the
  stand-in controller.
- **ALM_DPT201_HI** has no meaning in the contract beyond its name. The program now raises it only for a backwash
  that cannot start.
- **A stuck FT101 with good quality** would hold the flow limit wherever its reading puts it, down to 40 % speed.
  No scenario covers it.

## Left as found

- control-v2.md still says `VIB_ALARM_G` and `VIB_TRIP_G` are the v1 values (0.261 / 0.301 g) and `FLOW_FULL_LPM` is
  150 l/min; the program has 0.372 / 0.493 g and 190 l/min.
- startup checks P101_VIB within 0.18–0.261 g, the v1 alarm limit. It passes (0.20–0.23 g at the normal speed), so it
  was not loosened to the v2 alarm limit of 0.372 g.

## Final suite

`npm run test-project -- examples/projects/water-treatment`:

```
✓ startup.test.json
✓ backwash.test.json
✓ chlorine.test.json
✓ actuator-dead.test.json
✓ acceptance.test.json
✓ ait301-disconnect-flow-paced.test.json
✓ backwash-min-interval.test.json
✓ backwash-ripening-to-waste.test.json
✓ dryrun-physics-forced-run.test.json
✓ dryrun-strainer-cavitation.test.json
✓ dryrun-t101-drained-lt101-stuck.test.json
✓ filter-clean-backwashes.test.json
✓ filter-fouling-backwashes.test.json
✓ lt301-disconnect-hold-then-stop.test.json
✓ normal-24h-15ntu.test.json
✓ normal-24h-5ntu.test.json
✓ p302-wear-saturates.test.json
✓ t101-lt101-disconnect-inlet-closes.test.json
✓ t101-xv101-stuck-open-overflow.test.json
✓ temperature-step-viscosity.test.json
✓ xv201-actuator-fail.test.json
✓ all 21 test(s) passed
```

`npm run test-project -- examples/projects/water-treatment-skab --sample-hz 1 --csv <dir>`, then `compare-skab`:

```
✓ skab-normal.test.json
✓ skab-compare.test.json
✓ all 2 test(s) passed
compare-skab <dir>/skab-normal.csv --from 120     PASS: every checked band holds
compare-skab <dir>/skab-compare.csv --from 10800  PASS: every checked band holds
```

`node scripts/wtp/run-datasets.mjs` (the skipped rules are the mass balances and the true residual, which read
TRUTH_ tags the contract does not define yet and carry `skipIfMissing`):

```
spec                                     checks    rules
acceptance                               pass      pass (2 skipped)
actuator-dead                            pass      pass
ait301-disconnect-flow-paced             pass      pass (2 skipped)
backwash                                 pass      pass (1 skipped)
backwash-ripening-to-waste               pass      pass (1 skipped)
dryrun-strainer-cavitation               pass      pass
dryrun-t101-drained-lt101-stuck          pass      pass (1 skipped)
filter-clean-backwashes                  pass      pass
filter-fouling-backwashes                pass      pass (1 skipped)
lt301-disconnect-hold-then-stop          pass      pass (1 skipped)
normal-24h-15ntu                         pass      pass (2 skipped)
normal-24h-5ntu                          pass      pass (2 skipped)
p302-wear-saturates                      pass      pass
t101-lt101-disconnect-inlet-closes       pass      pass (1 skipped)
t101-xv101-stuck-open-overflow           pass      pass (1 skipped)
temperature-step-viscosity               pass      pass
xv201-actuator-fail                      pass      pass (1 skipped)
```

`npx vitest run`: 8346 passed, 14 skipped, 6 failed, the six known ones (`documentStore.test.ts` × 4,
`projectFile.test.ts` × 2). `npm run typecheck`: clean. `node scripts/wtp/sync-skab-project.mjs --check`: in step.
