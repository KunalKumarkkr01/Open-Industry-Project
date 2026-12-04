# WTP-B control program, v2

This describes `examples/projects/water-treatment/plc/program.st`, written to the "Control program" section of
[contract.md](contract.md) and findings Q3, Q4, Q9 and Q10 of [review-quality-control.md](review-quality-control.md).
The program reads only transmitter, switch and feedback tags and writes only commands and alarms. It never reads a
`TRUTH_` or `SIM_` tag.

## Structure

Three function blocks, then the main program in eleven sections, in scan order.

| Block | What it does |
|---|---|
| `ALARM_LIMIT` | An analog high or low alarm with an on-delay and a deadband. Not latched. |
| `SIGNAL_FAULT` | A transmitter health latch: `_Q` false, or the value more than 2 % outside its span, sets `FAULT` until `RESET` with a healthy signal. Keeps `LAST_GOOD`. |
| `PI_AW` | A PI controller with clamping anti-windup. While `RUN` is false its output holds, which gives "hold last good" and a bumpless restart. |

| Section | Concern |
|---|---|
| 1 | A one-second pulse (period 1 s plus one scan) for the PI loops, counters and step times. |
| 2 | Signal faults: LT101, LT301, DPT201, AIT301 latched; FT101 and AIT201 health (no contract alarm). |
| 3 | LSHH101 and LSHH301 trip latches. |
| 4 | Level alarms. |
| 5 | P-101 protection: vibration, run feedback, no-flow. |
| 6 | XV-201 and XV-202 position checks. |
| 7 | Backwash triggers, request, start permissive and sequence. |
| 8 | P-101 permissives and the LT301 level PI. |
| 9 | XV-101 inlet hysteresis and fail-safe closing. |
| 10 | Chlorine compound loop. |
| 11 | Quality alarms (AIT201, AIT301, DPT201). |

Faults and trips latch until `RESET`. In each latch the reset is evaluated before the set, so a reset cannot clear a
condition that is still present.

## Interlocks

| Interlock | Trigger | Action | Practice |
|---|---|---|---|
| LT101 fault | `LT101_Q` false, or LT101 < −2 % or > 102 % | `ALM_LT101_FAULT` latched; P-101 stops; XV-101 closes | Out-of-range detection on 4–20 mA (NAMUR NE 43); de-energise to the safe state (Q3) |
| LT301 fault | `LT301_Q` false, or LT301 < −2 % or > 102 % | `ALM_LT301_FAULT` latched; P-101 holds its last speed (level PI frozen) for 60 s, then stops; a backwash cannot start, and a running P-202 step ends | Contract; Q4 |
| LSHH101 | Switch true (T-101 at 95 %) | XV-101 closes; trip latched until `RESET` with the switch clear; `ALM_LT101_HH` | Independent high-high protection, manual reset (IEC 61511-1) |
| LSHH301 | Switch true (T-301 at 95 %) | P-101 stops; trip latched until `RESET`; `ALM_LT301_HH` | As above (Q4) |
| XV-101 fail-safe | `ALM_LT101_FAULT`, LSHH101, `ALM_P101_TRIP`, or P-101 not running for 60 s | XV-101 closes | The inlet goes to its safe state when the only outlet stops (Q3). 60 s: T-101 holds 300 L between the 85 % close point and the rim, and the raw inflow peaks near 200 l/min. The exception is a low-level stop of P-101: T-101 must refill for P-101 to restart, and LSHH101 still covers a transmitter stuck low |
| P-101 permissive | LT101 > 15 % (restart > 20 %), LT301 < 90 % (restart < 85 %), no LT101 fault, LT301 fault for under 60 s, no LSHH301 trip, not in backwash steps 1–4 | `P101_RUN` | Restart margins stop a level on a limit from chattering the pump |
| Vibration trip | `P101_VIB` > `VIB_TRIP_G` for 3 s (good `_Q` only) | `ALM_P101_TRIP` latched | Contract; ISO 10816 trending |
| Run feedback | `P101_RUN` true and `P101_RUNNING` false for 3 s | `ALM_P101_TRIP` latched | Command/feedback discrepancy |
| No-flow (dry run) | P-101 running for 20 s (the VFD ramp), FT101 good, FT101 < 20 % of `FLOW_FULL_LPM · speed` for 10 s | `ALM_P101_NOFLOW` and `ALM_P101_TRIP` latched | Contract; HI 9.6.1 minimum flow / dry-run protection. A bad FT101 is an instrument fault, not a dry run, so it does not trip |
| XV-201 position | `XV201_OPEN = ZSC201` (open command with the closed switch made, or a close command without it) for 10 s | `ALM_XV201_FAIL` latched; a backwash in its close step aborts; no backwash starts | Contract; command/position discrepancy |
| XV-202 position | `XV202_OPEN = ZSC202` for 10 s | `ALM_XV202_FAIL` latched; filter-to-waste ends; no backwash starts | As above |

`VIB_ALARM_G` (0.372 g) and `VIB_TRIP_G` (0.493 g) are the v2 limits: normal mean + 3σ and + 6σ, pooled over the
seeded baseline spread and filter runs (docs/wtp/physics-v2.md). The alarm has a 60 s on-delay, because normal
refills cross it for at most 52 s.

`FLOW_FULL_LPM` (190 l/min) is the full-speed flow at the terminal filter deposit, the lowest the pump delivers, so
the no-flow check cannot trip on a clogged but healthy filter. P-101 also has a 200 l/min flow limit on FT101, so a
refill after a backwash never draws more than T-101's raw supply (220 l/min, 198 at its daily low).

## Control loops

**Level (P-101 speed).** PI on LT301, setpoint 60 %, output 40–100 %, starting from the normal point's 70 %. Kp = 3 %/%
and Ti = 3600 s. LT301 integrates the speed at about 8·10⁻⁵ %/s per % of speed (about 3.5 l/min per % into 72 m³).
For a PI loop on an integrating process the damping is 0.5·√(Kp·K·Ti), about 0.47 here. Over a filter run the speed
has to climb as the bed's head loss grows (about 4 % an hour at 15 NTU), and the loop follows that ramp with an offset
of rate · Ti / Kp: 3.7 % at Kp 1.2, which started 15 NTU backwashes from about 57 % and took LT301 to 45 %, and
1.5 % at Kp 3. The integral moves only while P-101 is running, the filter is in service and LT301 is good. Otherwise
the speed holds: the last good speed on an LT301 fault, and the speed P-101 had before the backwash during
filter-to-waste.

**Flow limit (P-101 speed limit).** After a backwash the level loop asks for full speed to refill T-301, and a clean
bed passes up to 268 l/min, more than T-101's raw supply (220 l/min, 198 at its daily low). Unlimited, the refill
drained T-101 to its 15 % low stop and P-101 cycled on it. The loop's upper limit is therefore an integrating
override on FT101: each second it moves by 0.05 % per l/min that FT101 reads under (up) or over (down) 200 l/min,
within 40–100 %. The PI clamps its integral to the limit, so it does not wind up while the override holds it. FT101
over its range still counts (it saturates at 257.8 l/min); a lost FT101 (`_Q` false) releases the limit. A stuck
FT101 with good quality would hold the limit wherever its reading puts it, down to 40 %. With the limit, the refill
runs at 200 l/min and P101_SPEED_SP stays under 95 % on a normal day.

**Chlorine (P302_SPEED_SP).** A compound loop (AWWA M20): `P302_SPEED_SP = ratio · flow`, and a PI on AIT301
(setpoint 1.0 mg/L) trims the ratio, in % stroke per l/min. In ratio form the loop gain does not depend on flow, and
a flow change moves the dose at once. Kp = 0.3 and Ti = 600 s are below SIMC (Skogestad 2003) for the process
(about 4.7 mg/L per ratio unit, τ 7–13 min, 60 s sample line plus 30 s analyser), so the trim is slow and the
feed-forward carries flow changes. The pacing flow is FT101, or `FLOW_FULL_LPM · speed` when FT101 is bad.

- **Bad AIT301:** `ALM_AIT301_FAULT` latches, the ratio freezes at its last good value, and dosing goes on
  flow-paced. Dosing does not stop (Q9).
- **`P302_RUN`:** LT302 > 5 % (restart above 8 %), P-101 running, and the filter in service. During filter-to-waste
  no water reaches T-301, so flow-pacing on FT101 would overdose it.

## Backwash

**Triggers.** Each trigger is judged only in service with P-101 running. Any one of them latches a backwash request.

| Trigger | Condition | Source |
|---|---|---|
| Head loss | DPT201 > 0.6 bar for 30 s, DPT201 good | Contract; MWH ch. 11 (terminal head loss) |
| Turbidity | AIT201 > 0.5 NTU for 5 min, AIT201 good | Contract; US EPA IESWTR individual-filter trigger at 0.5 NTU |
| Run time | 72 h of filtering since the last backwash | Contract. Also the fallback when DPT201 is bad |

**DPT201 fault.** A bad DPT201 (`_Q` false or out of range) sets `ALM_DPT201_FAULT`, and the run-time trigger then
covers the filter. The fault also latches when DPT201 reads above 0.6 bar within 30 min of a backwash: a bed that
has just been backwashed cannot be at terminal head loss. That reading means either the transmitter is stuck high
or the bed cannot be cleaned, and both need a person (Q9).

**Start permissive.** The request waits until the filter has been in service for 4 h since the last backwash, LT301
is good and above 40 %, and there is no `ALM_XV201_FAIL`, `ALM_XV202_FAIL` or `ALM_P101_TRIP`. The 4 h counter
starts full, so the first backwash after start-up is not held off.

**Sequence** (`BwStep`, `BACKWASH_ACTIVE` true in steps 1–5):

| Step | Outputs | Ends when | Why |
|---|---|---|---|
| 0 In service | XV-201 open | A request meets the start permissive | |
| 1 Stop P-101 | P-101 off, XV-201 open | P-101 not running and at least 5 s | P-101 stops before XV-201 closes, so it never dead-heads |
| 2 Close XV-201 | XV-201 closed | ZSC201 made → step 3; `ALM_XV201_FAIL` (10 s) → abort to step 0, request kept | Isolate the filter outlet before backwashing; check the actuator |
| 3 Backwash | P-202 on | `BW_DURATION_S` (default 540 s, clamped 60–1200 s), or LT301 < 20 %, or an LT301 fault | 8–15 min at 35–55 m/h (MWH ch. 11; Kawamura). Ends early rather than empty T-301 |
| 4 Settle | All off | 60 s | Lets the bed restratify before filtering |
| 5 Filter-to-waste | XV-201 closed, XV-202 open, P-101 on at its held speed | At least 300 s and AIT201 < 0.3 NTU for 60 s; or `FTW_MAX_S` (default 1800 s, clamped 300–3600 s); or LT301 < 30 %; or `ALM_XV202_FAIL` or `ALM_P101_TRIP` | Ripening goes to waste until the effluent meets the 0.3 NTU target (US EPA IESWTR; AWWA filter-to-waste practice). T-301 gets no water meanwhile, so the step ends before the clear-well runs low |
| back to 0 | XV-201 open, XV-202 closed | | Filter run time and time since backwash restart |

`BW_DURATION_S` and `FTW_MAX_S` are `VAR_INPUT`s with defaults, so a test can write them.

## Alarms

Process alarms have on-delays and deadbands (ISA-18.2 §10). The values follow the usual starting points for each
measurement type (EEMUA 191): level 5 % and 60 s, pressure 2 % of span and 15 s, analysers 60 s. Fault and trip
alarms act at once and latch until `RESET`.

| Alarm | Condition | On-delay | Deadband / clear | Latched |
|---|---|---|---|---|
| ALM_LT101_FAULT | LT101 bad | none | `RESET` with LT101 good | yes |
| ALM_LT301_FAULT | LT301 bad | none | `RESET` with LT301 good | yes |
| ALM_LT101_LL | LT101 < 15 %, LT101 good | 60 s | clears > 20 % | no |
| ALM_LT101_HH | LT101 > 90 %, LT101 good; or the LSHH101 trip | 60 s; switch at once | clears < 85 %; trip on `RESET` | switch part |
| ALM_LT301_LL | LT301 < 20 %, LT301 good | 60 s | clears > 25 % | no |
| ALM_LT301_HH | LT301 > 90 %, LT301 good; or the LSHH301 trip | 60 s; switch at once | clears < 85 %; trip on `RESET` | switch part |
| ALM_P101_TRIP | vibration trip, no run feedback, or no flow | 3 s / 3 s / 10 s | `RESET` once clear | yes |
| ALM_P101_VIB_HI | P101_VIB > `VIB_ALARM_G`, `_Q` good | 10 s | 0.015 g | no |
| ALM_P101_NOFLOW | see the interlock table | 20 s ramp + 10 s | `RESET` | yes |
| ALM_DPT201_HI | DPT201 > 0.6 bar, in service, P-101 running, DPT201 good, and a backwash request held off (the 4 h minimum interval, LT301 ≤ 40 % or faulted, or a valve or P-101 fault). Terminal head loss with a backwash free to start is the trigger, not an alarm; a backwash that does not restore the bed is `ALM_DPT201_FAULT` | 15 s | 0.03 bar | no |
| ALM_DPT201_FAULT | DPT201 bad, or implausibly high after a backwash | none | `RESET` with DPT201 good | yes |
| ALM_AIT201_HI | AIT201 > 0.3 NTU, in service, P-101 running, AIT201 good | 60 s | 0.05 NTU | no |
| ALM_AIT301_LO | AIT301 < 0.2 mg/L (WHO minimum at delivery), AIT301 good | 60 s | 0.1 mg/L | no |
| ALM_AIT301_HI | AIT301 > 4.0 mg/L (US EPA MRDL), AIT301 good | 60 s | 0.1 mg/L | no |
| ALM_AIT301_FAULT | AIT301 bad | none | `RESET` with AIT301 good | yes |
| ALM_XV201_FAIL | command and ZSC201 disagree | 10 s | `RESET` once they agree | yes |
| ALM_XV202_FAIL | command and ZSC202 disagree | 10 s | `RESET` once they agree | yes |
| BACKWASH_ACTIVE | backwash steps 1–5 | | | status |

## Tags

The program reads: LT101, FT101, PT101, TT101, P101_VIB, P101_VIB_VEL, P101_CUR, P101_VOLT, P101_TMOT, DPT201, AIT201,
LT301, AIT301, AIT302, LT302, each with `_Q`; P101_RUNNING, ZSO101, ZSC201, ZSC202, LSHH101, LSHH301, RESET,
BW_DURATION_S and FTW_MAX_S (defaults 540 and 1800). The logic uses LT101, FT101, P101_VIB, DPT201, AIT201, LT301,
AIT301 and LT302, their `_Q` where stated above, and the discrete inputs. The rest are declared so that the whole
contract tag set is visible to the program.

The program writes these commands: XV101_OPEN, P101_RUN, P101_SPEED_SP, XV201_OPEN, XV202_OPEN, P202_RUN, P302_RUN and
P302_SPEED_SP. It also writes every alarm in the table above.

## References

- ISA-18.2-2016, *Management of Alarm Systems for the Process Industries*, §10 (alarm deadband and on-delay).
- EEMUA 191, *Alarm Systems: A Guide to Design, Management and Procurement* (starting deadbands and delays).
- IEC 61511-1, functional safety for the process sector (independent high-high protection, manual reset after a trip).
- NAMUR NE 43, signal levels for failure information on 4–20 mA transmitters.
- ANSI/HI 9.6.1, rotodynamic pumps, guideline for allowable operating region (minimum flow, dry running).
- AWWA Manual M20, *Water Chlorination/Chloramination Practices and Principles* (compound-loop dosing).
- MWH, *Water Treatment: Principles and Design*, 3rd ed., ch. 11 (filtration, backwash rate and duration, run
  length); Kawamura, *Integrated Design and Operation of Water Treatment Facilities* (backwash practice).
- US EPA Interim Enhanced Surface Water Treatment Rule (0.3 NTU combined filter effluent, 0.5 NTU individual-filter
  trigger); US EPA Stage 1 D/DBP Rule (chlorine MRDL 4.0 mg/L).
- WHO, *Guidelines for Drinking-water Quality*, 4th ed. (0.2 mg/L free chlorine at the point of delivery).
- Skogestad, S. (2003), "Simple analytic rules for model reduction and PID controller tuning", *J. Process Control*
  13, 291–309 (SIMC).
