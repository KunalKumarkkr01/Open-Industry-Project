# WTP-3 scenario fixes (FIX3)

The water-works suite on `wtp/base` (W0–W5 merged, the integration branch, the faster runner) passed 49 of 66 specs;
17 failed (`/tmp/ww/full/suite-2026-12-06.txt` on the Mac). Each failure below was run alone with the 1 Hz CSV
(`test-project --only <spec> --sample-hz 1 --csv <dir> --columns <every wwTags transmitter, feedback, command, alarm,
status, link and TRUTH_ tag>`), its root cause found in the CSV, and then the right thing fixed. "Test" means the spec
or its rules file was wrong, "code" a PLC program or the physics, "contract" `docs/wtp3/contract.md` (now v2.3, with a
changelog line).

No PLC program and no physics changed: every failure was a spec that contradicted correct physics, correct control or
the contract, or a contract check the contract's own numbers rule out. The physics was checked, not assumed: for every
wear alarm the wear at the crossing was compared with what `wwPhysics.js`'s laws give at the speed the machine ran at
(the "law" column in §2).

## 1. Failures

| Spec | Root cause | Fix | Test / code / contract | Evidence |
|---|---|---|---|---|
| normal-24h-5ntu, -10ntu, -cold: FT101 61.02 / 61.06 / 61.00 (≤ 61) | The step check reads FT101 on every step. FT101 is the magmeter's reading, held by the intake PI at `FLOW_SP` = 60 at the daytime clamp, with σ 0.3 % of reading (0.18 m³/h, 3σ 0.54) and a ±0.5 m³/h loop residual; and every P-101 handover at 60 m³/h adds +2.5 % for about 10 s (§7.1, the staggered ramp accepted by INT: within ±5 %). Over 82,800 rows a 61.0 crossing is certain. True production never exceeded 61.7 (in a handover) | Step check FT101 ≤ 63.6 (60 × 1.05, §7.1's handover allowance, + 0.54 noise); a rule: FT101 ≤ 61 on ≥ 99.95 % of rows from 3600 s | test, contract (§10.2 row) | INT's three final days: 2, 6 and 6 rows over 61 of 82,801 (0.007 %), each in a handover (30149–30152 s, 28811–28814 s) or a single noise peak; the new rule passes on all three CSVs, and every other normal-day rule passes (the T-102/T-401 balances and the speed rules need columns INT did not record) |
| acceptance: `ALM_ANY` true at 90 s; `ALM_P101A_VIB_HI` not in [1140, 1320] | `SIM_P101A_BEARING_W0` is the wear at step 0 (§5.2). W0 0.5 put P-101A past its HF crossing (w 0.40) from t = 0, so `ALM_P101A_HF_HI` stood from 90 s (30 s start inhibit + 60 s), against §10.2's "0–600 s normal". W5 also took w = 0.5 + (t − 900)/1800, but the path runs from W0 to 1 over LIFE_H: w = W0 + (1 − W0)(t − 900)/1800, so VIB_HI came at 1593 s, not 1140–1320 | W0 0.3 (healthy-looking until the enable, health 1 by label). HF_HI false to 1249 s, ev [1250, 1450]; VIB_HI false to 1849 s, ev [1850, 2030]. Derivation: w = 0.3 + 0.7 (t − 900)/1800; at the 72–76 % speed of this hour the HF trough crosses 1.0 g at w 0.43–0.47 (1294–1397 s with the 60 s delay) and VEL crosses 4.0 at w 0.665–0.695 (1899–1976 s); ± 40 s for the drawn baseline and the transmitter noise | test, contract (§10.2 acceptance list) | Re-run passes 20/20 and its 4 rules: HF_HI 1342 s (w 0.449; law 0.448), VIB_HI 1939 s (w 0.681; law 0.681). P-101A trips at 2598 s (w 0.956 at 72 % speed; law 0.971) |
| ait402-drift: TRUTH_CL_FINAL 1.08 at 28800 s (≤ 0.8) | The check cannot happen with §7.4 and §3.8. The outer loop (Kp 0.3, Ti 4 h, plant gain 0.53) has a closed-loop time constant of about 25 h (W5's request 7), and the day's demand rise alone (31 → 58 m³/h, shorter residence) lifts the final residual at a fixed inlet from 1.0 to 1.28 mg/L by 43200 s (`normal-24h-5ntu`, same seed). The drifted run's true residual is 1.17 mg/L at 43200 s: lower than the fault-free day's, but never 0.8 | Redesigned to prove "the controller is fooled": rules — TRUTH_CL_FINAL ≤ AIT402 − 0.25 on [28800, 43200] (the drift is 0.282 there, less 0.01 calibration and 0.015 3σ noise); CL_IN_SP falls 15–50 % from 3600 to 42900 s (fault-free −8.3 %; the drift's proportional part alone adds −6.8 %); AIT402 within 0.05 of the truth after RESET. Step checks: CL_IN_SP ≤ 1.62 at 43100 s (the fault-free 1.75 less the proportional part 0.3 × 0.425 = 0.13); no AIT402 HI or LO alarm; TRUTH_CL_FINAL ≥ 0.5 | contract (§10.2 row), test | Drift run: CL_IN_SP 1.895 → 1.494 (−21.1 %) against 1.907 → 1.748 (−8.3 %) fault-free; CL_FINAL 1.167 against 1.281; AIT402 − truth 0.408 at 41400 s. All 3 rules pass |
| backwash-permit-held: TX_BW_PERMIT not true in [2000, 3400] | W5's 43 min counted only the clear-well's 20.2 m³ (40 → 47 %) at 28 m³/h. At t = 0 production steps from 32 to 60 m³/h, and the two filters' levels rise to their 60 m³/h equilibrium first: they store 7.5 m³ (TRUTH_F201A/B_VOLUME 9.48 → 16.93 m³), so FT301 lags FT101 (32 → 58 m³/h over the hour). (20.2 + 7.5) m³ / 28 m³/h = 0.99 h | Permit window [3300, 3800] s (3560 s ± 190 s: ±3 % of the surplus for the demand wander, ±46 s for LT301's calibration, ±33 s for its noise); BW_STEP_A ≤ 1 to 3299 s. The vacuous rule "A ≤ 1 while neither permit" (the urgent permit stands from t = 0 at 40 %, so it held on 0 rows) is now `order`: A leaves step 1 only after the normal permit | test, contract (§10.2 row: about 59 min) | Permit at 3548 s; the wash starts at 3548 s; all 4 rules pass |
| backwash-valve-stuck: BW_STEP_A 1 at 7200 s (= 0) | §7.3 step 10: RESET → 8 with BW_REQ_A **kept**, so after 9 the filter returns to service waiting (step 1), not idle (step 0); B, which had waited since 3048 s, washes first (6066 s) | BW_STEP_A = 8 by 5520 s; ≤ 1 from 6100 s; the step sequence rule is 4, 5, 6, 10, 8, 9, 1 from 940 s (steps 1 and 2 pass inside one scan when the permits already hold, so a 1 Hz row cannot see them deterministically) | test | A: 10 → 8 at 5461 s → 9 at 6061 s → 1 at 6066 s; all 5 rules pass |
| link13-loss: LT301 0 at 0.02 s | "always LT301 in 30–90" from t = 0: row 0 is before any scan (§10.1, acceptance 4) | From 60 s | test | Passes |
| m103-gearbox: P101A_RUNNING false at 28822 s | The default `ROTATE_H` 8 h hands P-101 to B at 28800 s; the spec asked A to run all day. Its point is that gearbox wear and M-103's failure at w 1 (43800 s) never stop the intake (C-01-6) | WORKS_STOP false from 60 s; a rule: an intake pump runs on every row from 600 s | test | Rule passes on 85,801 rows; GMF_HI at 25608 s (w 0.572), M103_CUR +8.3 % at w 0.98, floc G within 0.16 %; all 7 rules pass |
| p101-noflow-process: P101A_RUNNING not true in [5460, 5520] | After A's no-flow trip B is duty (§7.1); RESET clears A's latch and makes A the standby. The restart runs B | P101B_RUNNING ev [5460, 5520]; A's trip and WORKS_STOP false after RESET; DUTY_IS_A false from 1900 s; a rule: FT101 within 5 % of FLOW_SP from 5640 s | test | B runs at 5460.1 s; FT101 in band on 100 % of rows from 5640 s |
| p101a-cavitation: ZSO101 true at 3600 s; LT101 never ≤ 26; T-101 overflowed | The spec was the v2.1 scenario. At 3600 s XV-101 is open (its cycle: shut 400–1491 s and 2206–3291 s), so the "stuck shut" valve stuck open and T-101 overflowed, correctly. Contract v2.2 had already restated the scenario (the 25 % stop acts before any air is drawn, so the air point is reached only with LT101 fooled) | Rewritten to v2.2 (INT's trial): XV-101 stuck at 600 s (shut since 400 s) with LT101 stuck, both until 4200 s, RESET 4260 s. Checks: air ≥ 0.3, VIB_VEL ≥ 4 with zero wear and health 0 on both pumps, NOFLOW and A's trip, B's vibration trip, BOTH_FAILED and the works stop, no LOWFLOW, XV-101 opens, B restarts by 5400 s, no overflow. Rules: air before NOFLOW within 30 s; VEL ≥ 4 only after air; FT101 < 25 before the trip; health labels; the restart above 30 % | test (to the contract) | Air 0.3 at 2074 s, NOFLOW 2084 s, B's trip 2111 s, B restarts at 4337 s with LT101 above 30 %; 20/20 checks and 6/6 rules |
| p101a-bearing, p101a-wear-replace: ALM_P101A_TRIP at 36087 s (false to 36999) | §10.2's [37000, 42000] is w 0.85–0.95 at P-101's reference speed (80 %). The bearing tones grow with speed (`wwPhBearingVelocity`: ∝ (w − 0.4)^0.78 × s/0.8), and by 10 h the demand holds P-101A at 88–92 % (60 m³/h): the trip comes at w 0.81–0.84. The physics is right (§5.1 states the crossings at the duty point) | Trip window [35500, 37200] (w 0.81–0.84 at 88–92 %, + 10 s); TRIP and DUTY_IS_A checks false/true to 35499. HF and VIB_HI windows kept: at the 73.5–77 % and 81–87 % of their hours the law gives HF ≤ w 0.456 (≤ 20360 s) and VIB w 0.61–0.645 (26952–28464 s), inside §10.2's. New rule: at the trip, TRUTH_P101A_BEARING in 0.80–0.86 with the speed in 88–92 % | test, contract (§5.1 note, §10.2 row) | HF_HI 20058 s (w 0.449; law trough 0.442 at 76.6 %); VIB_HI 28602 s (w 0.647; law 0.633 at 83.7 %); trip 36088 s (w 0.821; law 0.820 at 90.9 %) |
| p101a-bearing rules (not run before): "TBRG flat within 2 % before w 0.5" | The healthy bearing housing rise is 30 K × s/0.8; the 21336 s sample is at 77 % speed against 73.5 % before, +1.4 K (2.5 %) with no wear. And "TBRG rises after w 0.5" alone could pass on speed | Flat samples end at 18000 s (w 0.40, the speed still 73–74 %); added: TBRG +20 % or more from 22200 to 35160 s (speed alone 77 → 89 % gives +8 %; wear adds up to 15 K at w 0.8) | test | 52.54 / 52.47 / 53.01 / 53.23 °C flat; 54.1 → 70.8 °C (+30.7 %) |
| p501a-bearing: PT501 3.49996 bar at 37526 s (3.5–4.5 across the changeover) | Two contract rows disagree: §10.2's p501a-trip derives that a duty trip lets the outlet decay toward 1.5 bar (τ 30 s) for the standby's VFD ramp, and allows > 2.8; p501a-bearing asked 3.5–4.5 through the same changeover. A vibration trip stops A just as a drive trip does | PT501 ≥ 2.8 from 600 s; 3.5–4.5 to the trip (36999 s); rules: back in 3.8–4.2 60 s after the trip, and 3.5–4.5 on ≥ 99.8 % of rows of [36000, 43000] | contract (§10.2 row), test | Dip to 3.43 bar (1 Hz) for under 10 s at 88 % speed, 4.06 bar 9 s later; HF_HI w 0.426, VIB_HI w 0.645, trip w 0.854 at 88 % (law 0.885), all in §5.1's windows; 10/10 rules |
| p101b-bearing, p501b-bearing: RUNH 9.77 / 10.15 h at 57000 s (7.12–8.71) | W5 put the sample after B's first condition alarm. §7.1 starts a planned rotation only with no alarm standing on either pump, and B's `_HF_HI` (not latched) stands from its crossing to its trip. So once B's HF_HI rises in its third run (P-101B 38501 s, w 0.39), the rotation due at 43300 s never comes and B runs on to its velocity trip (56762 s, w 0.814). B ran [2, 4], [6, 8] and [10.0, 15.8] h: 9.77 h at 57000 s (predicted 9.83). This is the control the contract specifies | RUNH at the end of B's second run: 3.6–4.4 h at 28800 s (P-101; rotations at 7201, 14423, 21645, 28867 s) and at 26400 s (P-501, first rotation at 1/3 × 2 h = 4800 s; B duty [4800, 12000] and [19200, 26400] s), 4.0 h ± 10 %. B's HF_HI false before B's third run; B's trip eventually. A rule: B stays duty while its HF_HI stands (§7.1). The flat-while-stopped and no-signature-while-stopped rules stay | test, contract (§10.2 row) | P-101B: RUNH 4.00 h at 28800 s; the new rule holds on 18,261 rows; all 7 rules pass; HF_HI w 0.390 (law 0.387 at 92.6 %), VIB_HI 0.620 (0.608), trip 0.814 (0.835). P-501B (partial CSV): RUNH 2.0 h at 12000 s, 4.0 h at 26400 s |
| shortage-dirty-filter: no ALM_LT301_LO, no ALM_CT_LOW in 43200 s | The plant is not short for most of those 12 h. The × 1.3 demand (§3.8) starts at the night trough, 41.8 m³/h, and passes the 60 m³/h the works can make only from about 27100 s (peak 76 m³/h at 47520 s, above 60 to 68000 s). At 43200 s the clear-well was at 32.9 % and falling 6 %/h. W5's "13 m³/h deficit from t = 0" took the scale-1.3 average, not the pattern | Duration 64800 s; both alarms false to 27000 s (the start is not short), then expected. Rules added: LSLL301 trips in the shortage, and both P-501 stay stopped while `ALM_LT301_LL_SW` is latched (the old LSLL rules held on 0 rows, as the switch clears once the pumps stop) | test, contract (§10.2 row) | LT301_LO at 44936 s, CT_LOW at 47829 s, LSLL301 at 54952 s (10 % at 78 m³/h demand); the P-501 rule holds on 9846 rows; no filter above 92.86 % (FILTER_LIMITING from 240 s); all 5 rules and 9 checks pass |

### Startup (reconciled with W5's version)

`startup.test.json` was INT's 60 s spec (the start state at 30 s). W5's `startup-w5-version.json` held §10.2's start-up
row, which no spec checked any more: FT101 29.0–35.4, PT501 3.8–4.2 and AIT402 0.8–1.3 at 600 s, TRUTH_CT ≥ 15, the
steps at 0, no overflow, and `startup.rules.json`'s filter levels within 0.05 m at 600 s (C1), which needs 600 s of
run. The spec now runs 1800 s with both sets. It passes, and both level rules pass (0.11 % and 0.12 % against 2.3 % and
2 %).

## 2. PdM signatures of the wear specs

Every wear spec run here was read for the order and timing of HF, velocity, temperature and current, and each alarm's
wear was compared with the law in `wwPhysics.js` at the machine's speed at the crossing (`xings.py`, FIX3's scratch):

| Spec | HF (g) | VIB_VEL (mm/s) | TBRG (°C) | CUR | Alarm wear: measured / law at the speed |
|---|---|---|---|---|---|
| p101a-bearing | 0.17 → 0.26 → 0.44 → 0.67 → 0.91 at w 0.07 / 0.15 / 0.24 / 0.32 / 0.40, constant 74 % speed: rises from w 0.1 as w^1.5 | 1.16–1.21 to w 0.40, then 2.0 / 3.2 / 4.3 / 5.4 / 6.5 at w 0.49 / 0.57 / 0.65 / 0.74 / 0.82 | 52.5–53.2 to w 0.40; 54.1 → 61.9 → 70.8 at w 0.5 / 0.65 / 0.80 (+16.7 K, of which ≤ 4.5 K is speed) | 3.70 A → 5.11 A, mostly the load (32 → 60 m³/h); the +3 % bearing friction from w 0.6 is inside it | HF_HI 0.449 / 0.442; VIB_HI 0.647 / 0.633; trip 0.821 / 0.820 |
| p501a-bearing | 0.20 → 0.30 → 0.48 → 0.75 → 0.98 at w 0.07–0.40 (83–84 % speed) | 1.52–1.61 to w 0.40, then 2.2 / 3.1 / 4.1 / 5.1 / 5.7 | 54.8–55.3 to w 0.49; 57.7 / 62.1 / 66.3 / 70.9 at w 0.57 / 0.65 / 0.74 / 0.82 | 15.0 → 18.6 A with the load (31 → 54 m³/h) | HF_HI 0.426 / 0.381–0.435; VIB_HI 0.645 / 0.650; trip 0.854 / 0.885 |
| p101b-bearing | B only while B runs: ≤ 0.3 g on all 137,025 stopped rows; wear flat while stopped | as p101a, while B is duty | — | — | HF_HI 0.390 / 0.387 (92.6 %); VIB_HI 0.620 / 0.608; trip 0.814 / 0.835 |
| acceptance (W0 0.3) | 1.0 g crossed after the enable | — | — | — | HF_HI 0.449 / 0.448; VIB_HI 0.681 / 0.681; trip 0.956 / 0.971 (72 %) |
| m103-gearbox | GMF 0.78 / 1.35 / 1.91 / 2.25 mm/s at w 0.24 / 0.49 / 0.74 / 0.89; GMF_HI at w 0.572 (§5.1: 0.5–0.6) | — | — | M103_CUR +8.3 % at w 0.98 (§5.1: +9 % at w 1) | floc G within 0.16 % to w 0.9; M-103 trips at w 1 (43801 s), the intake runs on |

The order is HF, then velocity, then temperature, then current on every bearing, and every crossing lies within
0.03 of the law at the measured speed (P-501's trip 0.03 early: the drawn baseline and the 10 s hold on a noisy
channel). The current is a weak and late wear channel, as §5.1 says: a 3 % friction rise under a load that swings
±30 % over the day; no rule claims more. The wash-only and filter wear specs are in §5 (their rules were run here for
the first time).

## 3. Where the contract was wrong (v2.3)

`docs/wtp3/contract.md` is v2.3 (changelog line at the top). Each change is a row of §10.2, or §5.1, whose own
numbers ruled it out:

- **§5.1, the wear crossings.** They are stated "at the duty point" without saying which speed. The physics calibrates
  them at each machine's reference speed (P-101 80 %), and the bearing content grows with speed, which is right
  (Randall 2011: impact energy rises with speed). P-101 follows the demand from 70 to 92 %, so its trip moves from w
  0.81 to 1.0. v2.3 states this and gives the ranges.
- **§10.2 normal days, FT101 ≤ 61.** An always-check on a noisy reading held at a 60 m³/h clamp, with §7.1's own +5 %
  handover allowance, cannot hold over a day. Now ≤ 63.6 always and ≤ 61 on ≥ 99.95 % of rows.
- **§10.2 p101a-bearing, the trip in [37000, 42000].** That is w 0.85–0.95 at 80 %; the duty is at 88–92 % by then.
  Now [35500, 37200].
- **§10.2 p501a-bearing, PT501 3.5–4.5 across the trip.** Contradicts p501a-trip's derivation of the same changeover
  (> 2.8). Now as p501a-trip.
- **§10.2 p101b/p501b-bearing, RUNH half the elapsed time.** True only until B's first condition alarm: §7.1 then blocks
  the planned rotation, so a worn duty B runs on to its trip. Now checked at the end of B's second run.
- **§10.2 ait402-drift, TRUTH_CL_FINAL < 0.8 after 28800 s.** Impossible with §7.4's outer-loop tuning and §3.8's
  demand. Now "the controller is fooled" against the fault-free day.
- **§10.2 shortage-dirty-filter, 43200 s.** The deficit starts at 27100 s; now 64800 s.
- **§10.2 backwash-permit-held, about 40 min.** About 59 min: the filters store 7.5 m³ first.
- **§10.2 acceptance, W0 0.5.** W0 is the wear at step 0, so 0.5 contradicted "0–600 s normal". Now 0.3.

No tag, limit, tuning, physics law or PLC behaviour changed.

## 4. Not changed, with reasons

- **The intake restarts from the PI's held output.** After a stop that follows a no-flow (FT101 stuck at 0 in
  `p101-noflow-process`; dry running in `p101a-cavitation`) the intake PI is held at the 100 % it wound up to, so the
  restart runs the duty at 100 % and FT101 overshoots `FLOW_SP` by 20–35 % (72 against 60 m³/h; 58 against 43) for
  about 60–120 s. It meets §7.2 ("hold the PI") and fails no check; `p101-noflow-process` now checks the recovery from
  180 s after RESET. ⚠️ Note: tracking the PI to the model speed for `FLOW_SP` while the intake is stopped after it has
  run (C-01-3's Q_exp inverted) would make every restart bumpless; it changes §7.2, so it is proposed, not made.
- **A worn duty is not rotated out.** §7.1 blocks a planned rotation while an alarm stands on either pump, and a
  condition alarm on the duty stands until it trips. That is what the contract says and it gives the PdM dataset a
  run-to-failure, so it was kept. An operator would usually move off a pump in condition hold; whether the program
  should is a question for the coordinator.
- **`ALM_AIT401_LO` during a works stop** (`p101a-cavitation`, 3802 s): with the intake stopped, no chlorinated water
  passes the inlet analyser. It is a true condition of a stopped works, not a fault.
- **P-501's trip 0.03 earlier than the law** (w 0.854 against 0.885): the 10 s trip hold on a channel with 1 s RMS
  scatter, and the run's drawn baseline. Inside §5.1's 0.85–0.95.

## 5. Final suite

FIX3's final run (`/tmp/ww/fix3/final/suite.log` on the Mac): 66/66 specs pass; WTP-B 21/21, SKAB 2/2; `npx tsc -b`
clean; `npx vitest run` with the 6 known failures only; check-st, check-wiring (0 errors, 0 warnings) and
validate-project pass. Every rules file run against those CSVs (`/tmp/ww/fix3/rules-final.txt`): 39 of 45 pass; the
6 that fail are §6.

## 6. The six rules files that still failed (FIX4, contract v2.4)

The 66 specs passed, but running every `*.rules.json` against FIX3's CSVs failed 6 files. Each was traced in the 1 Hz
CSV (and a 10 Hz re-run where the question was a sub-second step) against the contract.

| Rules file | Root cause | Fix | Plant / rule / contract | Evidence |
|---|---|---|---|---|
| p101a-wear-replace: `TRUTH_P101A_REPLACED` never true | **Physics bug (a label).** `wwPhStep` set `replacedLeft = 1` at the window's end and decremented it in the same tick, then published `replacedLeft > 0`. At the runner's 60 Hz, sixty subtractions of 1/60 leave −1.4e-15, so the pulse was 59 ticks, and the 1 Hz row that falls on its 60th tick (48601 s, the first row after the window) read false. The pulse C19 asks for was missing from every dataset with a maintenance window | Decrement before the reset, and publish `replacedLeft > dt/2`: exactly the 60 ticks of the first second, so any 1 Hz phase sees exactly one row. ww.plant rebuilt. New vitest: at dt 1/60 the pulse holds on exactly 60 ticks and each of the 60 sampling phases sees one (fails on the old code: 59) | plant (physics), contract §5.2 wording | Re-run: REPLACED 0 at 48600, **1 at 48601**, 0 from 48602; the spec passes and 5/5 rules |
| backwash-alternate, p203-cur-start: BW_STEP_A 0 → 3, BW_STEP_B 1 → 3 | **Rule.** §7.3: step 1 → 2 when every permissive but the flow holds, 2 → 3 when the flow is confirmed (RX01_FT101 ≤ 38). On a forced wash at night both already hold (FT101 31.5 / 29.9 / 31.7 m³/h, both permits true), so each step lasts one 100 ms scan, as the contract says. A 1 Hz row cannot see them, and would see one by sampling phase about 1 time in 10 | Spec checks (the evaluator runs on every tick) assert steps 1 and 2 at full rate: A == 1 and == 2 in [600, 601] / [900, 901], B == 2 in [3000, 21600]. Rules, phase-proof: A's sequence 3 … 9, 0 from the row after the force; at each step-3 entry the row before is in 1–2 with FT101 ≤ 38 and the permit; B never steps back and never skips a step in 3–9 (each lasts ≥ 5 s), returns from 9, once | rule, spec, contract §7.3 note and §10.2 row | 10 Hz run: A 0 (600.0) → 1 (600.1) → 2 (600.2) → 3 (600.3); B 1 → 2 (9790.7) → 3 (9790.8). All rules pass; the specs pass with the new full-rate checks |
| lt301-disconnect: TX_PROD_SP moved 0.61 % | **Rule.** The anchor was row 599, before the last good scan. The level PI (Kp 3 m³/h per %) moves its output on LT301's noise: 0.11 m³/h a second on average, up to 0.43; it went 31.915 (599 s) → 32.111 (600 s). From the first bad scan the output is held exactly: 32.1107 on every row 600–1200, 45 from 1201 (C-03-1 met) | Anchor at 601 (the first bad row), 900, 1199 within 0.1 %, plus "flat within 0" over 601–1199 (stronger than before) | rule, §10.2 row | 598 row pairs flat within 0; 0 % change |
| p102-diaphragm: P102_SPEED_SP drifted 5.7 % | **Rule / contract row.** The stroke is flow-paced (§3.3, §7.2: `DOSE_SP × FT101 / 32`, open loop) and the night-to-morning demand lifts FT101 31.2 → 33.3 m³/h by 10800 s. The fault-free `normal-24h-5ntu` day has the same stroke (10.127 → 10.42 at 11400 s; here 10.41). The PLC does not compensate the wear: the stroke equals the law on every row (deviation 0.0000) | Rule: P102_SPEED_SP within 3 % of 0.3125 × FT101 on every row 600–10800 (5 + 5 NTU dose; 3 % = AIT101's 2 % calibration, 0.1 NTU, plus 3σ noise, 0.15 NTU, of 10 mg/L). Wear compensation would show as +89 % at w 0.47 | rule, contract §10.2 row | Max 2.1 % off the fixed-dose line; passes |
| p401a-diaphragm: ALM_AIT401_LO with no stroke ≥ 99.9 | **Rule.** §7.4 clamps the compound loop's trim at +1.0, so the stroke tops out at 2 r₀ × FT301 = 1.347 × FT301 (r₀ 0.673 from INIT_CL_IN_SP 1.9), 45–49 % here; 100 % needs FT301 ≥ 74 m³/h, above the works' 60. The loop does saturate before the alarm: trim 1.0 at 12941 s (w 0.571, stroke 45.0 %), AIT401_LO at 17485 s (w 0.782) | "Saturated" = P401A_SPEED_SP ≥ 1.32 × FT301 (98 % of the clamp), public tags only | rule, contract §10.2 row | First at 12708 s (w 0.561, trim 0.962); passes |

Control and tuning unchanged. One physics change (the REPLACED pulse); it changes no signal but the label.

⚠️ Note: P-401's trim clamp (+1.0) compensates diaphragm wear only to about w 0.5; beyond it the inlet residual falls
while the pump runs at under half stroke. That is what §7.4 specifies (and it gives the PdM set a clear precursor:
stroke at its ceiling, then AIT401 falling), but a real loop might widen the clamp to use the full stroke. A question
for the coordinator, not changed here.

### Final suite (FIX4)

Run detached on the Mac (`/tmp/ww/fix4/all.sh`, summary in `/tmp/ww/fix4/summary.txt`): the water-works suite 66/66
(`/tmp/ww/fix4/final/suite.log`, 3 jobs, 1 Hz CSVs in `/tmp/ww/fix4/final/csv`); **every rules file, 45 of 45, passes**
against those CSVs (`/tmp/ww/fix4/rules-final.txt`); WTP-B 21/21, SKAB 2/2; `npx tsc -b` clean; `npx vitest run`
8651 passed with only the 6 known failures (documentStore.test.ts × 4, projectFile.test.ts × 2); check-st (4 programs
compile), check-wiring (0 errors, 0 warnings) and validate-project pass.
