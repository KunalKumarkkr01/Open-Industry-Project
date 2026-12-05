# WTP-3 control programs

This describes the three Structured Text programs of the water treatment works:

- `examples/projects/water-works/plc/lib.st`: the function blocks every controller shares
- `plc01.st`: PLC-01, intake, coagulation and flocculation (top-level code, instance `Main`)
- `plc02.st`: PLC-02, filtration (`PROGRAM Filtration`)
- `plc03.st`: PLC-03, clear-well, disinfection and distribution (`PROGRAM ClearwellDist`)

They are written to [contract.md](contract.md) v2.1, §7 and §8, which close the control review findings C1–C22
([review-control.md](review-control.md), [closure.md](closure.md)).

Each program reads only transmitters, switches, feedbacks, HMI inputs and the RX link inputs. It writes only
commands, status, alarms and TX link outputs. No program reads a `TRUTH_` or `SIM_` tag. The declarations are the tag
table's (`wwTags.json`), and the gate `src/core/wwTags.test.ts` holds them to it.

## Common design

**Time.** A REAL is float32 on this platform (contract §2.2).

- Past about 1.3·10⁵ s, a float32's step is 0.0156 s. A REAL seconds counter that adds 0.1 s a scan would then run
  6 % slow.
- So every timer that runs for hours, and every PI integral, is an LREAL: the run timers, the rotation timers, the
  since-wash timers, the machines' running hours and the integrals.
- The seconds per scan come from `SCAN_CLOCK`. It restarts a TON on every call, so the next call reads exactly one
  scan's time on the controller's clock.
- WTP-B's self-resetting 1 s pulse timer is not used. Its period is 1 s plus a scan, which at a 100 ms scan is 10 %
  slow. The `w2-rotation` spec checks the clock: three rotations land within 1.5 s of 20, 40 and 60 min.

**Latches.** Every latch evaluates its reset before its set, so a cause that is still present re-latches on the same
scan (§7). RESET clears a latch only once its cause has gone.

**Start state** (§5.5, §7.6).

- On its first scan each program reads its `INIT_` inputs through `INIT_OR`. A negative value, the declared −1, gives
  the compiled §7.6 default. Any value ≥ 0, 0 included, is used as given (`w2-init-sentinel`).
- Every PI starts by tracking its `INIT_` value, so its first output is that value exactly, with no proportional
  kick.
- The intake and pressure loops then hold for 20 s after each start while the VFD ramps.

**Names.** ST identifiers are case-insensitive here, so an internal variable never shares a name with a tag in
another case (`HeldFor`, not `Held`, beside the output `HELD`).

## Function blocks (lib.st)

| Block | What it does |
|---|---|
| `SCAN_CLOCK` | The seconds since the last scan (LREAL), and a first-scan bit. |
| `INIT_OR` | A function. It returns an `INIT_` input's start value: the input when it is ≥ 0, else the compiled default. |
| `HEARTBEAT_TX` | The link heartbeat: 1, 2, … 9999, 1, …, never 0 (§8.1). The scaffold's, unchanged. |
| `LINK_RX` | One link end's freshness monitor (§8.3). A scan is fresh when the heartbeat is new and non-zero. The link is stale after `LINK_STALE_S` with no fresh scan, and healthy again after 3 s of freshness. It is healthy for the first 10 s (grace). The alarm follows 5 s of staleness. The scaffold's, unchanged. |
| `LINK_REAL`, `LINK_BOOL` | One received value. It is stored only on a fresh scan, so the zeros of a `commsLoss off` are never stored (C4). The logic reads the stored value while the link is healthy and the §8.2 fallback while it is stale. An optional hold time (`RX03_PROD_SP`: 600 s) or "hold the last value" (`RX03_DISINF_FAIL`) applies before the fallback. |
| `ALARM_LIMIT` | An analog alarm with an on-delay and a deadband, not latched (ISA-18.2 §10). It has an optional clear delay, for `ALM_AIT101_HH`'s "below 25 NTU for 600 s" and `ALM_P102_DOSE_LO`'s "above 85 % for 60 s". A zero delay acts on the condition itself, since a TON reports Q one scan after its edge even with PT 0. |
| `ALARM_LATCH` | A latched alarm with an on-delay. RESET clears it only once its condition has gone. |
| `SIGNAL_FAULT` | Transmitter health (§7). The signal is bad when `_Q` is false or the value is more than 2 % outside its span. Bad for 2 s latches `FAULT` until RESET with a good signal. `VALUE` keeps the last good reading. `INHIBIT` skips the range test but still honours `_Q`. |
| `PI_AW` | Reverse-acting PI: error = SP − PV, positive gains (C22). It has clamping anti-windup: no integration while the output is saturated in the direction the error pushes, and the integral stays inside the limits, which may move scan to scan. `RUN` false holds the output and re-seats the integral on it each scan, so the return to `RUN` is bumpless whatever the error has become meanwhile (v2.2: the intake's 20 s start hold began with FT101 at 0, and the release kicked the speed down 2 %). `TRACK` sets the integral so the output equals `TRACK_VAL` now, which gives the bumpless start and the C-03-1 fallback. The integral is an LREAL. |
| `VALVE_MON` | An on/off valve against its closed limit switch (§7.3). It latches `FAIL` when the valve is commanded open with the limit still made, or commanded shut with it not made, for the allowance: 15 s, or 40 s for XV-212 shutting. RESET clears it once the two agree. |
| `MOTOR_MON` | One motor (§7.1, §7.7, §7.8). Its parts are listed below the table. |
| `DUTY_STANDBY` | One duty/standby pair (§7.1). Its parts are listed below the table. |

`MOTOR_MON`:

- **Run feedback.** The machine trips when its run feedback is missing 5 s after the run command, or is still there
  5 s plus the drive's 10 s ramp-down after the command drops (see Deviations).
- **Drive fault and condition trips.** `_FLT` trips at once. VIB_VEL over its trip limit for 10 s trips, and so does
  TBRG at 95 °C for 10 s. A condition trip needs the channel good.
- **No-flow.** The program's no-flow trip arrives as an `EXT_TRIP` pulse.
- **Condition alarms.** They are judged only while the machine runs, after the 30 s start inhibit, on a good channel.
  They clear 10 % below the limit, or when the machine stops.
- **CM_FAULT.** It latches when any channel is bad for 2 s. On a DOL motor the current's range test is inhibited for
  5 s after each start (R3).
- **CM_HOLD.** Any condition alarm or condition trip latches it (§7.8). Only the falling edge of `<M>_MAINT` clears it,
  and that edge also zeroes the machine's running hours. `COND_TRIPPED` is the same latch for condition trips alone.
- **Lockout.** While `<M>_MAINT` is true the discrepancy check is suspended: the isolator has opened.

`DUTY_STANDBY`:

- **Rotation timer.** It counts the duty's running hours since the last change. It starts at the stagger fraction of
  `ROTATE_H`, or at `INIT_ROT_H` when that is ≥ 0, and it is compared against the live `ROTATE_H`.
- **Planned rotation.** It needs no deferral, no alarm on either machine, and a standby that is available and not in
  hold. The standby starts at `S_MIN`. It must have run 2 s. Then, over `CHANGEOVER_S`, the handover fraction λ ramps
  from 0 to 1 with the PI live:
  - incoming = s_min + λ(u − s_min) (P-401)
  - outgoing = u − λ(u − s_min)
  - With `S_MIN` 0 these are the metering pumps' λu and (1 − λ)u, so one block serves all three pairs.
  - v2.2: `SPAN` staggers the two ramps: the incoming rises over λ 0..SPAN, the outgoing falls over 1 − SPAN..1.
    P-401 uses 1 (the form above), P-101 0.75, P-501 0.5. The plain form let P-501's outlet fall to 3.27 bar and
    P-101's flow 12 % at 60 m³/h, because the outgoing slowed before the incoming could deliver.
- **Stopped pair.** When the pair is stopped the duty simply changes.
- **Duty locked out.** A duty in `MAINT` rotates at once.
- **Changeover on fault.** The standby starts at once at u, even one in condition hold. `CHANGEOVER` stays on for
  60 s. With no standby available, `BOTH_FAILED` latches.

## PLC-01: intake, coagulation, flocculation

| Loop | Measured | Manipulated | Setpoint and tuning |
|---|---|---|---|
| T-101 level (on/off) | LT101 | XV101_OPEN | Open below 40 %, shut above 85 %. |
| Intake flow (PI) | FT101 | Duty P-101 speed, 70–100 % | `FLOW_SP = min(clamp(RX03_PROD_SP, 30, 60), RX02_FLOW_LIMIT)`. Kp 0.4 %/(m³/h), Ti 15 s. It starts at `INIT_P101_SPEED` and holds 20 s after each start. A bad FT101 holds the speed. |
| Coagulant (feed-forward) | AIT101, FT101 | P102_SPEED_SP | stroke = dose × flow / 32, dose = clamp(5 + AIT101, 8, 40) mg/L. 32 is 5.0 L/h × 640 g/L per 100 % stroke. A bad AIT101 holds the last good dose. A bad FT101 paces on FLOW_SP. |
| Flocculator | — | M103_SPEED_SP | `FLOC_SPEED_SP`, 67 %. It is fixed, so G falls in cold water (§3.3). |

**Intake permissive (C-01-2).** All of these must hold:

- LT101 good and above 25 % (restart above 30 %)
- not `HW_HIGH`
- not `ALM_AIT101_HH`
- `FLOW_SP` ≥ 20 m³/h (restart ≥ 25)
- no works stop

Without it the duty stops and the loop holds.

**Works stop.** It is any of:

- `ALM_COAG_FAIL`
- the disinfection-failed latch, set by `RX03_DISINF_FAIL` and cleared by RESET once PLC-03 has cleared it (both
  PLCs, C-01-7)
- `ALM_P101_LOWFLOW`
- `ALM_P101_BOTH_FAILED`

**XV-101.** It shuts, fail-safe, in any of these cases:

- on a bad LT101 (at once, not after the 2 s fault delay)
- on LSHH101, which latches until RESET with the switch clear
- on `ALM_LT101_HH`
- when no intake pump has run for 60 s, **except during the low-level stop** (see Deviations)

**HW_HIGH (C-01-2a).**

- LSHH301_HW sets it at once.
- It clears on RESET, or by itself once link 13 is healthy, its stored `RX03_LT301` is below 90 % and the switch is
  clear.
- PLC-03 sends 100 % as `TX_LT301` while its LT301 is bad, so a bad level never clears the latch.

**No-flow (C-01-3).**

- The model flow is Q_exp = √(max(0, 15 s² − 8.3 + 0.03·LT101) / 1.624·10⁻³), from §3.2's curves at the duty's
  speed.
- The first no-flow (duty ≥ 20 s running, ≥ 80 %, FT101 good and under 0.2·Q_exp for 10 s) latches
  `ALM_P101_NOFLOW`. It trips the duty, and the pair changes over.
- A second within 600 s of that latches `ALM_P101_LOWFLOW` without tripping the second pump: the cause is the process
  (§7.1).
- A changeover restarts the 20 s running time on the new duty. Without that, the new duty's run feedback can follow
  the old one's with no gap, the detection timer never drops, and the second no-flow is never seen (found by
  `w2-noflow-intake`). PLC-03's high-lift no-flow does the same.

**Other rules.**

- **C-01-4.** `ALM_P102_DOSE_LO` is the ratio FT102 / (stroke × 0.05 L/h) under 0.8 for 300 s; it clears above 0.85
  for 60 s. It is judged while P-102 runs with FT102 good. `ALM_COAG_FAIL` latches on the ratio under 0.5 for 15 min,
  on LT102 < 5 %, on `ALM_P102_TRIP`, or on `P102_MAINT` for 5 min (v2.2, R-W2-4: the only coagulant pump locked
  out; after 5 min the T-103 dose has fallen far enough that the filtered water nears 0.3 NTU at 10 NTU raw and the
  peak flow).
- **C-01-6.** M-103 runs while an intake pump runs and for 10 min after (a TOF). It has no vibration trip.
- **P-102.** It runs while an intake pump runs and P-102 is available.

## PLC-02: filtration

One function block, `FILTER_SEQ`, runs each filter. It sits in `plc02.st` because only PLC-02 uses it. The program
does three things:

- It arbitrates: a filter may leave step 1 only when the other is in step 0 or 1. When both may go, the higher DPT
  goes first, and only one may go on any scan.
- It runs the shared P-203 and B-204.
- It computes the limit.

**Triggers** (each latches `BW_REQ_x`; judged in service, steps 0–2):

- DPT202x > 0.19 bar for 60 s, on a good, plausible signal
- LT201x > 86 % for 60 s
- AIT203x > 0.5 NTU for 5 min in steps 0–1
- `RUN_MAX_H` of in-service time
- a rising edge of `BW_FORCE_x`, in any step

**Urgent** is a standing request with LT201x ≥ 88 %.

**Start permissive** (the program computes it from the filters' state at the end of the last scan):

- the other filter in step 0 or 1
- `BW_GAP_H` since either filter's last wash, or urgent
- `BW_OWN_GAP_H` since this filter's last wash
- `RX03_BW_PERMIT`, or, when urgent, `RX03_BW_PERMIT_URGENT`. Each is fresh, or false while link 23 is stale.
- no valve fault on the filter
- P-203 and B-204 not tripped, not locked out and not held by a condition trip
- LSLL301_HW clear

**Flow confirmation (step 2 → 3).** It is either of:

- `RX01_FT101` ≤ 38 m³/h with link 12 healthy
- 180 s in step 2 while link 12 is stale

| Step | Commands | Ends |
|---|---|---|
| 0 In service | XV210, XV211 open | request → 1 |
| 1 Wait | as 0; `TX_BW_REQ` | GO (permissive and priority) and the 10 min retry clear → 2 |
| 2 Limit | as 0; BASE 36 | permissive lost → 1; flow confirmed → 3; 300 s without it → 1, with the retry blocked for 10 min |
| 3 Drain down | XV210, XV211 shut; XV214 open once both are proven shut | LT201x ≤ 49 % → 4; 480 s → 10 (`ALM_F201x_DRAIN`) |
| 4 Air scour | XV213 open, XV214 shut; B-204 runs only while ZSC214 is made and ZSC213 has been clear 5 s | `AIR_S` of B204_RUNNING → 5; B-204 not running 5 s after its command, or tripped → 10 |
| 5 Air off | B-204 off; XV213 shut after 5 s | 20 s → 6 |
| 6 Water wash | XV214 open. P-203 runs once ZSC214 has been clear 5 s and ZSC210, 211 and 213 are made, and never with LSLL301_HW. XV212 opens once P-203 has run 2 s. | `BW_WATER_S` of ZSC212 clear → 7. LSLL301_HW → 7, with the request kept and the plausibility check suppressed. P-203 trip, or FT204 < 70 m³/h for 30 s from 45 s after the XV212 command (`ALM_BW_FLOW_LO`) → 10. |
| 7 Settle | P-203 off, XV212 shut; XV214 shut once ZSC212 is made | 120 s → 8 |
| 8 Filter-to-waste | XV210, XV215 open; BASE back to 60 | ≥ `FTW_MIN_S`, and for 120 s AIT203x < 0.30 NTU or ≤ the other's + 0.10; or `FTW_MAX_S` → 9 |
| 9 Return | XV215 shut, then XV211 open | ZSC215 made and ZSC211 clear → 0: run timer zeroed; the request cleared unless kept |
| 10 Out of service | all six shut; BASE 36; `ALM_BW_ABORT_x` | RESET with no valve fault and no P-203/B-204 trip standing → 8, request kept |
| 11 By hand | all six shut; BASE 36; no alarm; a request still latches | `HS_F201x_OOS` released → 8, request kept |

- **Valve faults.** A valve fault in steps 2–9 sends the filter to step 10, and step 11 is entered from any step. A
  stuck-shut XV212 faults 15 s after its open command, before the FT204 monitor starts at 45 s, so
  `ALM_BW_FLOW_LO` is not raised (C7).
- **The limiter.** `TX_FLOW_LIMIT = BASE × clamp((92 − LT_max)/4, 0, 1)`, where:
  - BASE is 60 with both filters accepting water.
  - BASE is 36 with a filter in steps 2–7, 10 or 11.
  - BASE is 0 when both inlets are shut (steps 3–7, 10, 11 on both); that also raises `ALM_FILTERS_OUT`.
  - LT_max is the highest good LT201 among the filters in steps 0, 1, 2, 8 and 9.
  - `FILTER_LIMITING` is true when the factor is under 0.99.
- **Plausibility.** DPT202x over 0.19 bar for 60 s, in service within 30 min of a completed wash, latches
  `ALM_DPT202x_FAULT`. From then on the DPT trigger is off and the level and run-time triggers cover the filter.

## PLC-03: clear-well, disinfection, distribution

| Loop | Measured | Manipulated | Setpoint and tuning |
|---|---|---|---|
| Clear-well level (PI) | LT301 | `TX_PROD_SP`, 30 to max(30, min(60, RX01_FLOW_LIMIT)) m³/h | 75 %, Kp 3 m³/h per %, Ti 3600 s, from `INIT_PROD_SP`. It holds while the intake is stopped or link 13 is stale. A bad LT301 holds the setpoint 10 min, then tracks 45 (C-03-1). |
| Chlorine inner (compound) | AIT401, FT301 | Duty P-401 stroke | stroke = r × FT301, r = r₀ (1 + trim), r₀ = (`INIT_CL_IN_SP` + 0.12)/3 set on the first scan. The trim is a PI on CL_IN_SP − AIT401: Kp 0.3, Ti 600 s, −0.5…+1.0. |
| Chlorine outer | AIT402 | `CL_IN_SP`, 1.0–4.0 mg/L | 1.0 mg/L, Kp 0.3, Ti 4 h, from `INIT_CL_IN_SP` |
| Outlet pressure (PI) | PT501 | Duty P-501 speed, 60–100 % | 4.0 bar, Kp 4 %/bar, Ti 10 s, from `INIT_P501_SPEED`. It holds 20 s after each start. A bad PT501 holds the speed (C-03-8). |

**Dosing (C-03-5).** It needs LT401 > 5 % (restart 8 %) and FT301 good above 5 m³/h. A bad analyser holds its loop,
so dosing goes on flow-paced at the last good ratio (Q9).

**High-lift no-flow (C-03-6).**

- The first no-flow (duty ≥ 20 s running, FT502 good and under 5 m³/h for 60 s) latches `ALM_P501_NOFLOW`. It trips
  the duty, and the pair changes over.
- A second within 600 s latches `ALM_P501_LOWFLOW`. The second pump is not tripped, and the loop tracks the 60 %
  minimum speed until RESET.

**Disinfection failed (C-03-9).**

- `TX_DISINF_FAIL` latches on `ALM_P401_BOTH_FAILED` or LT401 < 2 %.
- `ALM_DISINFECTION_LOST` latches when AIT402 (good) has been under 0.3 mg/L for 300 s while it stands. It stops
  both P-501.
- RESET with a P-401 available clears both.

**Permits (C-03-7).**

- `TX_BW_PERMIT` is on at ≥ 47 % and off below 45 %. `TX_BW_PERMIT_URGENT` is on at ≥ 37 % and off below 35 %.
- Both need LT301 good and LSLL301 clear.

**Switches.** `ALM_LT301_LL_SW` (LSLL301, 1 s) stops both high-lift pumps until RESET. `ALM_LT301_HH` is LSHH301 for
2 s.

## Links

Each PLC writes one heartbeat per link it is on, from one counter, and runs one `LINK_RX` per link end. Every RX value
goes through a `LINK_REAL` or `LINK_BOOL` with the §8.2 initial value and fallback:

| PLC | RX value | Initial | While stale |
|---|---|---|---|
| 01 | RX02_FLOW_LIMIT | 60 | 36 |
| 01 | RX02_BW_ACTIVE | false | true (defer the rotation) |
| 01 | RX03_PROD_SP | `INIT_FLOW_SP` | the last fresh value for 600 s, then 45 |
| 01 | RX03_LT301 | 75 | not used: only RESET clears HW_HIGH |
| 01 | RX03_DISINF_FAIL | false | the last fresh value |
| 02 | RX01_FT101 | 0 | the confirmation becomes 180 s in step 2 |
| 02 | RX03_BW_PERMIT, RX03_BW_PERMIT_URGENT | false | false |
| 03 | RX01_FLOW_LIMIT | 60 | 36 |
| 03 | RX01_INTAKE_RUN | true | true, with the level integral held |
| 03 | RX02_BW_REQ | false | false |
| 03 | RX02_BW_ACTIVE | false | true (defer the rotation) |

`TX_FT101` carries FT101's last good value. `TX_FLOW_LIMIT` (PLC-01) is its fresh-or-fallback RX02_FLOW_LIMIT.

## Deviations and clarifications

| Item | Contract | Here | Why |
|---|---|---|---|
| XV-101 with no pump running | C-01-1: close when no intake pump has run for 60 s | Except while the intake is stopped on low level | T-101 must refill for the intake to restart. Closing the inlet then would deadlock the works: the `p101a-cavitation` recovery cannot restart. LSHH101 still covers a transmitter stuck low. WTP-B's control-v2 made the same exception. |
| Run feedback after a stop | §7: "command/feedback discrepancy for 5 s" | Missing after a start: 5 s. Still present after a stop: 5 s plus the VFD's 10 s ramp-down (0 on DOL and metering motors). | A VFD's run relay stays on while it ramps down (P7: 10 s 0–100 %). 5 s would trip the outgoing pump of every planned rotation if the physics models the relay that way. |
| CM_HOLD causes | §7.1 lists VIB_HI, TBRG_HI and condition trips | §7.8's list: VIB_HI, HF_HI, TBRG_HI, GMF_HI and condition trips | §7.8 says its table is the contract. |
| Wash machines' hold | §7.3 permissive: "no P-203 or B-204 trip or fault" | A trip, a lockout or a condition trip blocks a wash. A condition alarm (CM_HOLD from an alarm) does not. A bad condition sensor (CM_FAULT) does not. | P-203 and B-204 have no standby. A wash-only machine runs on to its trip as a duty pump does: `p203-bearing` needs washes to go on past ALM_P203_HF_HI. After a condition trip no wash runs until `<M>_MAINT` (`p203-bearing`, R15). |
| Gaps after an aborted wash | §7.3 step 9: zero the run timer | The run timer is zeroed on every return. The two gap timers and the plausibility window restart only after a completed wash (request not kept). | A wash cut short leaves the bed dirty and the request standing. The 4 h own gap should not then hold it. The permit already lets the clear-well recover. |
| Pressure and intake loops' start hold | "held for the first 20 s" | 20 s after every start of the pair, not only the first | A restart after LSLL301 or a works stop has the same VFD ramp. A running PI would wind up against it. Through a changeover on fault the pair is not restarted, so the PI keeps running there, as §7.1 asks. |
| P-501 with LOWFLOW | "the duty holds at minimum speed" | The pressure loop tracks 60 % until RESET, then resumes from there | The loop resumes bumplessly. |

## Closure

| # | Requirement | Status |
|---|---|---|
| C-01-1 | XV-101 fail-safe | met (`w2-filters-out`: XV101 shut 60 s after the intake stops; `w2-noflow-intake`). The low-level exception is above. LT101 disconnect: `lt101-disconnect` (W5) after merge. |
| C-01-2 | Intake permissive | met (`w2-filters-out`: limit 0 stops the intake, release restarts it; `w2-noflow-intake`: works stop). Low level: `p101a-cavitation` after merge. |
| C-01-2a | HW_HIGH | implemented. The stub plant never makes LSHH301_HW; verified after merge (`shortage-dirty-filter`). |
| C-01-3 | Intake no-flow and the process rule | met (`w2-noflow-intake`) |
| C-01-4 | Coagulant | implemented. The stub's FT102 is fixed; `p102-diaphragm` after merge. |
| C-01-5 | Raw turbidity stop | implemented (`ALARM_LIMIT` with a 600 s clear delay); `turbidity-stop` after merge |
| C-01-6 | Flocculator | met (`w2-filters-out`, `w2-noflow-intake`: M-103 runs on 10 min after the intake stops) |
| C-01-7 | Disinfection failed, works stop | implemented; `both-p401-failed` after merge |
| C-01-8, §7.5, §8.3 | Link fallbacks | met (`w2-links`; `scaffold-link-loss` for isolation and alarms) |
| §7.1 | Duty/standby, rotation, changeover | met (`w2-rotation`, `w2-trips`, `w2-init-sentinel`) |
| §7.3 | Backwash triggers, permissive, sequence, limiter | met: `w2-backwash-sequence` (steps 0–9 in order, interlocks), `w2-backwash-abort` (step 10 and RESET, step 11), `w2-filters-out` (BASE 36 and 0, arbitration hold), `w2-links` (permit stale), `w2-init-sentinel` (own gap), `w2-alarms` (permits). Head-loss triggers, the limiter's level cut and the plausibility check need a moving plant: after merge. |
| C-03-1 | LT301 bad | met (`w2-alarms`: fault in 2 s, setpoint held, permits off, `TX_LT301` 100, RESET). The 10 min fallback to 45: `lt301-disconnect` after merge. |
| C-03-2 | LSLL301 | implemented; `shortage-dirty-filter`, `both-intake-failed` after merge |
| C-03-3 | CT and level alarms | met (`w2-alarms`: 60 s delay, 2 % deadband) |
| C-03-4 | Chlorine alarms | implemented with §7.8's delays and deadbands; after merge |
| C-03-5 | Dosing permissive | implemented; after merge |
| C-03-6 | High-lift pressure alarms and no-flow | met (`w2-alarms`: PT501 low at 30 s; `w2-trips`: no-flow, changeover, LOWFLOW without a second trip, minimum speed) |
| C-03-7 | Backwash permits | met (`w2-alarms`: 37/35 and 47/45 hysteresis) |
| C-03-8 | PT501 bad | implemented (the loop holds); `pt501-stuck` after merge |
| C-03-9 | Disinfection failed | implemented; `both-p401-failed` after merge |
| §7.7 | Condition limits as fixed numbers | met: named constants in each program, `w2-trips` (6.6 mm/s for 10 s) |
| §7.8 | Alarm table | every alarm has its delay, deadband and latch; checked where the stub allows (`w2-alarms`, `w2-trips`, `w2-backwash-abort`) |

"After merge" means the behaviour needs W1's moving plant, since the stub's transmitters are constant and its
feedbacks echo the commands. Those are the §10.2 scenarios that W5 writes.

## Specs

`tests/w2-*.test.json` run against the stub plant:

| Spec | What it proves |
|---|---|
| `w2-rotation` | The stagger: P-401 at 20 min, P-501 at 40, P-101 at 60 (each within 1.5 s). The standby starts at s_min. Both pumps are at the midpoint halfway through the 20 s ramp. The duty changes, with no changeover alarm and no alarm at all. |
| `w2-backwash-sequence` | A forced wash of F-201A runs steps 1–9 and returns to 0 at the expected times. It checks the limit of 36 and its return to 60, `BW_ACTIVE` on all three PLCs, B-204 only after XV-213 is proven open, P-203 before XV-212, XV-214 shut once XV-212 is, the request cleared, and F-201B kept in service. |
| `w2-backwash-abort` | The drain-down timeout gives step 10: all valves shut, the limit 36, the request kept. RESET leads to filter-to-waste and the wash again. The hand switch gives step 11 from step 3 and returns to 8. |
| `w2-filters-out` | One filter out by hand holds the other's request in step 1, with a limit of 36. Both out set the limit to 0, raise `ALM_FILTERS_OUT` and stop the intake; XV-101 shuts after 60 s and M-103 runs on. On release the intake restarts. |
| `w2-alarms` | It checks on-delays and deadbands (LT301 low, PT501 low, LT102 low), the permits' hysteresis and the level loop's clamp at 60. An LT301 disconnect gives its fault in 2 s and holds it until RESET. |
| `w2-trips` | A vibration trip of P-101A gives the changeover at the loop's speed, the 60 s changeover alarm, the trip cleared by RESET and the hold cleared only by maintenance. A P-501 no-flow trips the duty, and the second no-flow is LOWFLOW at 60 % with no second trip. |
| `w2-noflow-intake` | A dry-run trip of P-101A, then a process no-flow on P-101B: LOWFLOW, a works stop, no trip on B, XV-101 shut, and a restart after RESET. |
| `w2-links` | Link 12 lost gives a limit of 36 on PLC-01, and PLC-03's level loop clamps to it. With the stub's level held at its setpoint, the loop has no error to bring it back up afterwards; a moving plant does. Link 13 lost holds the last fresh setpoint 600 s on PLC-01, then 45, and clamps PLC-03's loop to 36. Link 23 lost holds a forced wash in step 1 until the link returns. |
| `w2-init-sentinel` | `INIT_` inputs of 0 are overrides: the own gap holds a forced wash, the rotation timer starts at 0, and the loop starts at its 70 % minimum. |

## References

- ISA-18.2-2016, §10 (alarm deadband and on-delay); EEMUA 191 (starting values: level 60 s, pressure 15 s, analysers
  60 s).
- IEC 61511-1 (manual reset after a trip; independent high-high protection).
- NAMUR NE 43 (signal levels for failure information on 4–20 mA).
- ANSI/HI 9.6.1 (minimum flow, dry running); ANSI/HI 9.8 (submergence).
- ISO 10816-3 and ISO 10816-7 (vibration zones, §7.7); AGMA 6000-B96 (gear units).
- AWWA Manual M20 (compound-loop chlorination).
- US EPA IESWTR (0.3 NTU combined, 0.5 NTU individual-filter trigger); US EPA Stage 1 D/DBP Rule (MRDL 4.0 mg/L);
  US EPA 815-R-99-013 (CT, peak hourly flow).
- WHO, *Guidelines for Drinking-water Quality*, 4th ed. (CT, pH range).
- MWH, *Water Treatment: Principles and Design*, 3rd ed., ch. 9 and 11; Ten States Standards (2018), §4.2–4.3.
- Skogestad, S. (2003), "Simple analytic rules for model reduction and PID controller tuning", *J. Process Control*
  13, 291–309 (SIMC).
