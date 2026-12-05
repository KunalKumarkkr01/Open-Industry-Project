# WTP-3 integration notes: start-up bands and the closed-loop days

This file belongs to the integration of W1 (physics) and W2 (control) on `ww-int`. It gives:

- the derivation of every band in `tests/startup.test.json` (§1)
- the closed-loop proof on the normal days, with the real PLC programs (§2)
- the root-cause table of what the integration fixed (§3)
- the real-time factor (§4)

W5's `docs/wtp3/scenarios.md` holds the bands of the §10.2 scenarios. This file holds only what the integration
changed or measured.

## 1. `tests/startup.test.json`: the bands at t = 30 s

The scaffold's bands were its stub's constants, ±0.01. On the real physics and control they cannot hold:

- each transmitter carries a calibration error, drawn once per run within half its accuracy, and white noise (P21)
- the links carry live values (R-W2-1)
- PLC-01 opens XV-101 on its first scan, so T-101 fills

Each band below is, per §10.1 (C21): the value the physics and control give at 30 s, ± (half the accuracy + 3σ of the
noise + a stated model margin). The instrument figures are `WW_PH_INSTRUMENTS` in `wwPhysics.js`:

| Class | Accuracy (half of it is the worst calibration error) | Noise σ |
|---|---|---|
| level | 0.25 % of span | 0.03 % |
| flow (magmeter) | 0.5 % of reading | 0.3 % of reading |
| raw turbidity | 2 % of reading | 0.05 NTU |
| chlorine | 0.02 mg/L | 0.005 mg/L |

| Check at 30 s | Band | Derivation |
|---|---|---|
| `PLC03::LT301`, `RX03_LT301` | 74.7–75.3 | True level 75.0, moving < 0.05 % in 30 s (the start state is balanced). ± 0.125 calibration ± 0.09 (3σ) ± 0.05 model ≈ ± 0.27, rounded out to ± 0.3. |
| `PLC03::TX_PROD_SP`, `RX03_PROD_SP`, `FLOW_SP` | 31.7–32.7 | The level PI starts on its first scan at `INIT_PROD_SP` 32.2 by tracking, so at 30 s its output is 32.2 + Kp × (the change of the LT301 error since the first scan); the integral moves < 0.01 m³/h in 30 s (Ti 3600 s). The calibration error cancels in the change. The noise of two readings is √2 × 0.09 = 0.13 %, plus 0.02 % of true level movement: 3 m³/h per % × 0.15 % = ± 0.45. Rounded out to ± 0.5. `FLOW_SP` is the same value through link 13 (clamped to 30–60 and the limit 60). |
| `PLC02::RX01_FT101` (`TX_FT101`) | 31.2–33.2 | The intake PI holds FT101 on `FLOW_SP`: 31.7–32.7. At 30 s, 10 s after the 20 s start hold, the loop still carries a residual of about ± 0.3 m³/h (seen in the start-up trace), and the reading's noise is 3 × 0.3 % × 32 = ± 0.29. The calibration error is inside the loop (the PI holds the reading, not the true flow). |
| `P101A_SPEED_SP` | 73.2–74.2 | `INIT_P101_SPEED` 73.8 holds to 20 s. T-101 is then at 61.2 %, not 60 %, which needs 0.24 % less speed for the same flow (§3.2's curves: 0.054 m less static head). The PI's 10 s since release: Kp 0.4 × the error band (± 0.75 m³/h) = ± 0.3 %, and the integral ± 0.13 %. |
| `P102_SPEED_SP` | 9.5–10.6 | stroke = (5 + AIT101) × FT101 / 32. AIT101 = 5 ± 0.05 (calibration) ± 0.15 (3σ): dose 10 ± 0.2 mg/L. FT101 31.2–33.2 (above). The product spans 9.56–10.58. |
| `LT101` | 61.4–62.2 | XV-101 opens on the first scan (LT101 is inside the 40/85 % hysteresis and the inlet starts open). T-101 holds 0.212 m³ per %. Over 30 s, 80 m³/h comes in (less about 2.5 s of the 5 s stroke) and the intake takes on average 28 m³/h while its VFD ramps: +1.8 % to 61.8 %. ± 0.125 calibration ± 0.09 noise ± 0.16 for the raw supply's ± 5 % swing ≈ ± 0.38, rounded to ± 0.4. |
| `PLC02::LT201B` | 59.7–60.4 | F-201B starts at its equilibrium, 60.1 % (+6.124). While the intake ramps, T-103 runs down its weir head a little and the filters see slightly less: about −0.05 % at 30 s. ± 0.125 calibration ± 0.09 noise ± 0.1 model. |
| `PLC03::P401A_SPEED_SP` | 21.0–22.0 | stroke = r₀ (1 + trim) × FT301, r₀ = (1.90 + 0.12)/3 = 0.673 % per m³/h. The true FT301 is 31.93 at 30 s (the filters' outflow dips while the intake ramps): 21.5. FT301's calibration (± 0.25 %) and 3σ noise (± 0.9 %) give ± 0.25. The trim moves at most Kp 0.3 × (± 0.01 calibration ± 0.015 noise of AIT401) and its integral over 30 s: ± 0.2. |
| `PLC03::P501A_SPEED_SP` | 83.0–84.0 | `INIT_P501_SPEED` 83.5 holds to 20 s; the pressure PI then holds PT501's reading at 4.0 bar. PT501's calibration error (± 0.0125 bar, half of 0.25 % of its 10 bar span) moves the true pressure, and so the speed, by ± 0.12 % (0.125 m on §3.7's curve at 83.5 %). Kp 4 %/bar × (3σ noise 0.024 bar + 0.02 bar of loop residual) = ± 0.18 %; the integral over the 10 s since release, at most 0.4 %/s per bar × 0.05 bar × 10 s = ± 0.2 %. |
| `PLC02::RX03_BW_PERMIT`, `_URGENT` | true | LT301 75 % is above both permits (47 % and 37 %, C-03-7). R-W2-1. |

Every other check of the spec is a logic state (links fresh, commands on, steps 0) and stays exact.

## 2. The closed-loop days

Five 24 h days on the integrated plant (final code), each in its family's start state (§7.6):
5, 10 and 15 NTU at 15 °C, and 5 NTU at 5 °C and at 25 °C. Run with the `INT closed-loop day` specs (only the three
`ALM_ANY` checks), the CSV at 1 Hz, and read with a script on the CSV. The contract's normal days (§1, P1) are 5 NTU,
10 NTU and cold; 15 NTU is an event under §3.5 (`ALM_LT301_LO` and `ALM_CT_LOW` would be allowed), and warm is
normal under §3.6, so all five were held to "no alarm".

| Day | Alarms from 60 s | LT301 after 1 h, % | LT101, % | TRUTH_CT min (EPA basis) | AIT402, mg/L | PT501, bar | Washes A / B | Longest wait, min | Highest filter, % |
|---|---|---|---|---|---|---|---|---|---|
| 5 NTU | none | 55.7–78.6 | 39.8–85.1 | 82 | 0.97–1.32 | 3.96–4.24 | 1 / 1 | 1 | 85.0 |
| 10 NTU | none | 44.5–76.2 | 39.8–85.1 | 73 | 0.97–1.34 | 3.96–4.23 | 2 / 2 | 61 | 88.0 |
| 15 NTU (event) | none | 30.1–75.0 | 39.8–85.1 | 49 | 0.97–1.38 | 3.96–4.26 | 3 / 3 | 75 | 88.3 |
| 5 NTU, 5 °C | none | 54.0–78.6 | 39.8–85.1 | 74 | 0.97–1.15 | 3.96–4.23 | 2 / 2 | 138 | 88.0 |
| 5 NTU, 25 °C | none | 63.1–77.6 | 39.8–85.1 | 116 | 0.97–1.68 | 3.96–4.23 | 0 / 1 | 1 | 85.1 |

On every day:

- **No overflow** of any tank (every `TRUTH_*_OVERFLOW` 0); production at most 61.9 m³/h; the duty P-101 speed under 95 %
  on 100 % of the rows (at most 93.0 %).
- **Washes** alternate (A and B never out together), every one completes (steps 3–9 back to 0), and the longest wait
  from request to drain-down is 138 min (cold day, the 2 h gap after B's wash), under the 4 h `BW_HELD_H`. W1's
  stand-in controller saw up to 241 min: the real PLC-02 starts a wash as soon as the 2 h gap and the permit allow.
  On the warm day F-201A (start deposit 0.25 σ_T) does not reach its trigger within 24 h, so only B washes.
- **Planned changeovers** every 8 h of running: P-401 at 2.7 h, P-501 at 5.3 h, P-101 at 8 h, then every 8 h (P-101's
  deferred by a wash in progress by up to 30 min). Through each P-101 handover FT101 stays within −2.5 / +1.8 m³/h of
  `FLOW_SP` (≤ 4 %, against ±10 %); through each P-501 handover PT501 stays within −0.04 / +0.26 bar (against ±0.3).
- **Chlorine.** The inner trim stays within −0.18 … +0.03 (warm: CL_IN_SP 3.65 → 3.01 mg/L, trim −0.17), so r₀ fixed from `INIT_CL_IN_SP` serves (contract §7.4).
- **Links** stay healthy (no `ALM_LINK*`).
- 10 and 15 NTU filters reach the 88 % urgent level before their washes; the limiter holds them under 88.3 %.

The P-101 and P-501 handover results are after fix 2 (§3); before it, P-101 dipped 12 % at 60 m³/h and P-501 0.73 bar.
The 15 NTU result is after fix 3; before it, `ALM_BW_HELD` stood for 1.8 h.

## 3. Root causes found and fixed in integration

Each row was found on the integrated plant (W1's physics with W2's PLC programs), fixed at its cause, and checked by
re-running the spec or day that showed it.

| # | Symptom | Evidence | Root cause | Fix | Check |
|---|---|---|---|---|---|
| 1 | The intake flow fell to 28 m³/h 20 s after start, and took 100 s to recover; three start-up checks failed on it | Start-up trace: `P101A_SPEED_SP` 73.8 → 71.6 % in one scan at 20 s, with FT101 0.3 m³/h above its setpoint | `PI_AW` held its output while `RUN` was false, but kept the integral it set on the first scan, when FT101 was 0: I = 73.8 − 0.4 × 32.2. The release then clamped to 70 % | `PI_AW` re-seats its integral on the held output on every held scan (lib.st), so the return to `RUN` is bumpless whatever the error has become | Start-up trace: 73.8 → 73.78 % at release; FT101 32.4–33.0 |
| 2 | A planned P-501 rotation dropped the outlet to 3.27 bar (−0.73); a P-101 rotation at 60 m³/h dropped the flow by 12 % | `w2-rotation`: PT501 3.27 bar at 2413 s; 5 NTU day: FT101 −7.4 m³/h at 57623 s; P-101 trial at 60 m³/h: the PI's output at its 100 % clamp through the handover | The plain handover (incoming = s_min + λ(u − s_min), outgoing = u − λ(u − s_min)) slows the outgoing before the incoming's shut-off head reaches the header, so for a while one pump at less than u carries the works. P-501's head is nearly all static: at 72 % its shut-off head is 31 m against 41 m | `DUTY_STANDBY` takes `SPAN`: the incoming ramps over λ 0..SPAN, the outgoing over 1 − SPAN..1. P-501 0.5 (in series), P-101 0.75, P-401 1 (unchanged: a metering pump's delivery is linear in stroke). Trials: P-101 at SPAN 0.5 overshot 10–13 % (both pumps at u in parallel); at 0.75 it stays within −5.4/+8.8 % at 32 and 60 m³/h; P-501 at 0.75 still dipped to 3.70 bar | `w2-rotation`: PT501 within 3.7–4.3 bar and FT101 within ±10 %; the day runs (§2) |
| 3 | `ALM_BW_HELD` and `ALM_DPT202A_HI` on the 15 NTU day; F-201A waited 349 min | F-201A at LT201A 88.0 %, `BW_STEP_A` cycling 1 → 2 → 1 for hours, `FLOW_SP` toggling 36 ↔ 60 | Urgency (LT201x ≥ 88 %) was judged live. Step 2's limit lowered the level below 88 %, so the filter lost urgency and with it the urgent permit (the clear-well was at 40 %, under the 47 % normal permit), returned to step 1 and released the limit, and the level rose again | `URGENT` latches from the first scan at ≥ 88 % until the wash starts or the request clears (plc02.st): the bed is what is urgent, not the level | 15 NTU day re-run (§2) |
| 4 | A P-102 lockout let uncoagulated water reach the filters (R-W2-4) | `P102_MAINT` stopped P-102; `ALM_COAG_FAIL` is judged only while P-102 runs | No rule for a locked-out single coagulant pump | `P102_MAINT` for 5 min latches `ALM_COAG_FAIL`, a works stop (plc01.st). The delay is T-103's dose decay: after 5 min the filtered water is ≤ 0.29 NTU up to 10 NTU raw at the peak flow | Trial: alarm and intake stop at 300 s, AIT203A/B ≤ 0.3 NTU, restart after the lockout ends and RESET |
| 5 | The w2 specs failed on the real plant (8 of the 12 project specs failed before integration, not only start-up) | Each spec's failures, before and after fix 1 (the same seven w2 specs failed on the pre-integration PLC code) | They were written against the scaffold stub: constant transmitters, instant valves, a level held at setpoint | Re-based with physical reasons: `w2-backwash-abort` holds the drain-down with a stuck LT201A (the water drains, the transmitter does not show it); `w2-backwash-sequence` checks XV-214 shut 30 s into XV-212's stroke; `w2-init-sentinel` checks the 70 % start inside the 20 s hold; `w2-alarms`, `w2-links`, `w2-rotation` and `w2-trips` take bands from the moving plant (the level PI's correction after the clear-well gained; the loops' live outputs; the trip-scan proportional kick of Kp × the lost flow, 0.4 × 32 = 12.8 %) | 12 of 12 project specs pass |

Not changed, with reasons:

- **_RUNNING on a stop.** The physics drops the run relay at once; a VFD's speed then ramps down in `view` with no
  current and no flow. Hydraulically this is a coast stop: at the stop speeds the pumps' shut-off heads fall below
  the header within a second anyway. The control allows a further 10 s for a drive set to hold its relay through a
  ramped stop.
- **r₀.** Fixed from `INIT_CL_IN_SP`, as the contract says. The trim stayed within −0.17 … +0.02 on every day, the warm
  day included (CL_IN_SP 3.65 → 3.01 mg/L).
- **The fault changeover's kick.** On a duty trip the PI sees the flow vanish on the same scan, so the standby starts at
  u + Kp × the lost flow (P-101: 86.7 % against 73.8 %) and FT101 overshoots to 38 m³/h for about 30 s. The contract
  asks for the PI to keep running through a fault changeover (C2), and the overshoot settles inside `p101a-trip`'s
  120 s. ⚠️ Note: a 10 s hold of the PI after a fault swap (the VFD's ramp) would remove it; not done, as it changes
  §7.1.
- **The minimum speed against a full T-101.** With T-101 near 85 % and the flow near 32 m³/h, P-101's 70 % minimum
  already delivers several m³/h, so any parallel running overshoots: +19.5 % at λ = 0 in a trial that started a
  rotation 6 min into the run, in every handover shape tried. It did not occur on any day run.

## 4. Real-time factor

Measured on the Mac (8 cores, other sessions running; load average 6–14 during these runs, 100–200 during the first
attempts):

| Run | Wall | Real-time factor | `sim` (physics + PLC scans) | `checks` (sampling) |
|---|---|---|---|---|
| 24 h, CSV at 1 Hz of 195 columns, 2–3 runs in parallel | 1477–1613 s | 54–59× | 690–793 s (109–125×) | 787–820 s |
| 1 h rotation spec, its own checks, no CSV | 58 s | 64× | 30 s (124×) | 28 s |
| 900 s with every published tag in the CSV (1863 columns), load ~170 | 211 s | 4.3× | 29 s | 181 s |

- A 24 h day costs about 26 min with a compact CSV, and about 13 min of that is the simulation itself. §2.2's
  expected 500× does not hold: the three PLCs' scans and the tag traffic dominate (W1 measured the physics step at
  22 µs).
- **W5's matrix** (about 8,000 sim hours) at 55× is about 145 h of wall time on one process, about 50 h at three in
  parallel. §10.4's "16 h at 500×" needs the coordinator's re-planning.
- **A safe speed-up: sample only the published tags.** The CSV's cost is the sampling, not the simulation. Without
  `--trace`, `test-project` writes every tag it sees, PLC block internals included (1863 columns), and 24 h of it ran
  out of heap; with `--trace`, the same runner also records every change of every traced tag for the whole run, which
  ran 24 h out of heap at 3 GB. A runner option that sets the CSV's columns without the whole-run trace (in INT's
  scratch copy: one line in `scripts/lib/projectTestRun.mjs`, `TraceRecorder` skipped) ran these days at 54–59× in
  under 700 MB each. With the column list set to `wwTags.json`'s transmitters, feedbacks, commands, alarms, status
  and `TRUTH_` tags, it still carries everything §1 acceptance 4 asks for, and it changes no result. It is a runner
  change (scripts/), so it is proposed, not applied.
- **No change to the physics step or the PLC scan.** dt is already at P22's coarsest validated step (1/60 s), and the
  100 ms scan is fixed by K1; either would change results.
