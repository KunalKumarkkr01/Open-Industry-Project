# WTP-3 contract v1: control, interface, scenarios and PdM review

Read against contract.md, fix-scenarios.md, `scripts/wtp/check-dataset.mjs`, `projectTest.ts` (TestSpec,
DatasetSampler) and `projectTestRunner.ts`. The numbers are hand calculations on the contract's own curves.

## Blockers

**C1 (§3.8/§7.6): the start state is not steady.** D(0) = 50·(1 + 0.3·sin(−0.6π)) = **35.7 m³/h**. Yet P-101A starts at
85 % (50 m³/h), the PROD_SP integrator at 50, P-501A at 88 % and the filters "at 25 m³/h each". That is F's 85 % startup
failure again, and `startup` @600 (FT101 45–55) checks the wrong flow. **Fix:** start every loop at D(0): about 77 %
intake speed, PROD_SP = D(0), about 83 % on P-501, filter levels at D(0)/2, and the chlorine profile for 36 m³/h. W1
computes these values into §7.6. `startup` then checks FT101 = D(0) ± 10 %.

**C2 (§7.1): the changeover overshoots.** The standby starts at the duty's speed, and the integrators are frozen for the
10 s overlap. P-101 at s = 0.85 gives 51.7 m³/h with one pump and **63.1 m³/h with two (+22 %)**. That breaks "FT101 ≤
61" (normal-24h) and "±10 %" (rotation-planned). P-501 rises to about 4.31 bar, which breaks ±0.3 bar. The dosing pumps
double the dose. **Fix:** a ramped handover. The standby starts at minimum speed. Over 20 s the new duty ramps up and
the old one ramps down, and the PI stays active on the total. The dosing pumps split the stroke between them.

**C3 (§3.6/P15/C-03-7): CT breaks during a wash.** Q_out includes the 180 m³/h wash. A wash that starts at the 45 %
permit at peak demand has T10 = 0.487·130/245 h = 15.5 min, falling to about 12.7 min as the level drops. TRUTH_CT is
then below 15 on a normal day. The permit derivation left the wash draw out of T10. **Fix:** pick the CT basis
explicitly (FT502 alone, or the total outflow). Then re-derive the permit for the worst-case wash: about 60 % on the
total-outflow basis. Make every "TRUTH_CT ≥ 15" check use that same basis.

**C4 (§8.3): the stale fallback holds zeros.** The heartbeat is 1 Hz and staleness takes 5 s. Under `commsLoss off` the
RX values read 0 at once. For 5 s, RX02_FLOW_LIMIT = 0 trips the intake (C-01-2), and RX03_PROD_SP = 0 drives FLOW_SP
to 30. "Hold the last value" then holds 0 or 30 for 10 min, and PLC-03's PI is clamped by RX01_FLOW_LIMIT = 0.
link12-off, link13-loss and network-loss all break. **Fix:**
- TX_HB increments every scan, and a link is stale after 5 unchanged scans.
- The selector stores a value only on scans where the HB changed.
- A FLOW_LIMIT of 0 acts only after 2 s fresh.
- Every TX_ output has an initial value: FLOW_LIMIT 60, PROD_SP D(0), PERMIT false.

**C5 (§7.3 step 1): step 1 cuts production while it waits.** Step 1 asserts the 36 m³/h limit while waiting for the
permit and the interval. In backwash-alternate, B holds the intake at 36 for about 2.5 h, roughly 70 m³ (24 %) of
clear-well volume at peak. Waiting for a level-based permit while cutting production locks itself: the level falls,
so the permit never comes. **Fix:** split step 1:
- **1a Wait:** no limit, until every permissive except the flow holds.
- **1b Limit:** go to step 2 when FT101 ≤ 38 within 180 s and the permit holds again. Return to 1a if the permit drops.

**C6 (§3.4/§7.3): a filter overflows when it carries the whole flow.** The terminal media term is 1.84 m at 5 m/h. At
7.2 m/h the loss is 1.84·1.44 + 0.21 = **2.86 m**, against the 2.3 m available, so the in-service filter (and T-103)
overflows during the other filter's wash. backwash-alternate (0.95/0.97 × terminal) does exactly this. With one filter
out on a fault, nothing acts when the other reaches terminal. **Fix:**
- Start permissive: the other filter's DPT, normalised to 5 m/h, is ≤ about 0.15 bar. Otherwise wash that filter
  first.
- With one filter out, LT201 of the other above 90 % reduces TX_FLOW_LIMIT (down to 0).
- Restart backwash-alternate from 0.95/0.60.

## Major

**C7 (§7.3): the abort paths contradict each other.** A step 5 abort runs through settle and filter-to-waste back to
service with a dirty bed and BW_REQ cleared. The 30-minute DPT plausibility check then falsely latches
ALM_DPT202x_FAULT. backwash-valve-stuck expects "safe, out until RESET" instead. **Fix:**
- **Step 9, Out of service:** all valves shut, B-204 and P-203 off, limit 36, latched. Valve fault, P-203 or B-204
  trip, FT204 low and drain timeout go here. RESET returns to step 0 with BW_REQ kept.
- Only LSLL301_HW resumes via steps 6–8 (BW_REQ kept, the plausibility check suppressed).
- B-204 starts only after ZSC213x clears (it is a PD blower), and P-203 only after ZSC212x clears.
- Define which alarm a stuck XV212 raises first: the 15 s valve fault or the 30 s FT204 low.

**C8 (§7.3/§10): a wash cannot be forced, and the timers' initial values are undefined.** link23-loss-bw uses
SIM_F201A_FOULING, which does not raise DPT. Its alternative, RUN_MAX_H 1, meets run timers of 6–17 h, so both filters
request at t ≈ 0. The rules "at wash times" need known times. **Fix:** add VAR_INPUTs `BW_FORCE_A/B` (a manual
request). Give the run timers and the time-since-wash counters numeric initial values. Every wash-only scenario forces
its washes at fixed times.

**C9 (§10): some scenarios cannot be built.** backwash-cw-lowlow needs the level to fall from 45 % to 10 % within an
8 min step, about 750 m³/h. TestSpec has no params and no seed, so "deposits 0.95/0.97" and "A near terminal" cannot be
set. **Fix:** in cw-lowlow, `sensorStuck PLC03::LT301` at 60 %, demand × 1.6 and a forced wash. Add initial-condition
inputs that the physics latches at step 0: SIM_DEPOSIT_A0/B0, SIM_T301_0, SIM_SEED.

**C10 (testability): check-dataset cannot express several rules.** `massBalance` integrates l/min against litres, while
the TRUTH_ tags are m³/h and m³, an error of 60×. There is no rule for counts ("3–5 washes", "toggles ≥ 2"), for
standard deviation (ft101-noise), for "rises only after", or for event-anchored sampling. **Fix:** in W0, extend the
script backward-compatibly with unit options on massBalance, `countStarts`, `stdev` and `risesAcrossStarts`. Ban
`skipIfMissing` in wtp3.

**C11 (G2/G3): the typo guard arrives last.** A misspelt tag in a check fails ("never present"). The leak is in
PLC-02/03 VAR_INPUT names and in part or scene params: they read 0 silently, and C5's contested rule does not cover
named controllers. Yet wwTags.test is W5's, runs after the merge, and parses markdown. **Fix:**
- **Do E3 and E2 first.** That covers about 150 prefixed tags and gives the PLC agents a compile gate per file.
- Failing that, W0 writes a machine-readable `wwTags.js` (tags, alarms, link channels), and wwTags.test gates every
  workstream.

**C12 (§7.1/§8.2): the interface is incomplete.**
- PLC-01 has no backwash state, but §7.1 defers P-101's rotation on it.
- BW_ACTIVE covers steps 2–8 in one place and 2–7 in another.
- The limit holds from step 1 in §7.3 but over "steps 2–6" in §8.2.
- No link channel indices are assigned.
- An INT heartbeat on a REAL channel is not stated.

**Fix:** add a channel column to §8.2, add 02→01 TX_BW_ACTIVE (or drop the deferral), and make the step ranges agree.

**C13 (W0): the stubs have no logic.** With no heartbeats, every PLC agent sees every link stale and runs on fallbacks,
and the physics agent has no loop to run against. **Fix:** the stubs run HEARTBEAT_TX and nominal TX values (limit 60,
PROD_SP D(0), permit true, duty pumps at their start speeds, filters in service).

**C14 (§11): file ownership collides.** No one owns `scene.json`, yet W1 (start params), W2 (link channels) and W3
(hall) all need it. `project.json` is shared by W2 and W5. The vibration limits W2 needs come from W5's baselines after
W2 merges, which is circular. **Fix:** the coordinator owns both JSON files. The limits are VAR_INPUT defaults in
lib.st at ISO 10816-7 zone B/C placeholders; W5 supplies the final values and the W2 lead commits them.

**C15 (§7): alarms are underspecified, and some chatter.**
- LT101_HH, LT301_HI, AIT402_HI, AIT403, LT401_LO, M103_VIB_HI and PT501_HI have no delay, deadband or latch. PT501_HI
  also changes control, so it cycles.
- The LSHH301_HW permissive restarts the intake by itself, so the intake cycles at 97 %.
- At 20 NTU the filtered turbidity is 20 × 1.5 % = **0.30 NTU**: exactly the AIT203_HI threshold and the
  filter-to-waste end threshold.
- The trips have no start inhibit (P-203 and B-204 start DOL every wash) and no on-delay.

**Fix:**
- One alarm table: tag, condition, delay, deadband, latch, reset, action.
- Latch LSHH301_HW until the level is below 90 % or RESET.
- A 30 s condition-alarm inhibit after each start, and a 10 s trip on-delay.
- AIT203_HI at 0.5 NTU, and a relative end for filter-to-waste.

**C16 (§7.1): failure actions are missing.**
- If both P-401 pumps fail, undisinfected water reaches supply. Define a works stop.
- The standby's start speed is undefined.
- After RESET a pump whose wear never heals rotates back in and trips again.
- A blockage behind C-01-3 no-flow trips the standby too, giving BOTH_FAILED from a process cause.
- All three pairs rotate at the same instant.

**Fix:** define each of these. Keep machines with VIB_HI or TBRG_HI out of the planned rotation. Stagger the pairs'
initial run-hours.

## PdM dataset

**C17 (major): one realisation per wear mode.** There is no seed per spec, one operating point and one linear 12 h ramp
from 600 s. **Fix:** a scripted matrix: every mode × ≥ 5 SIM_SEED × {5, 10 NTU} × {5, 15, 25 °C} × demand 0.8–1.2, with
ramps of 12 h, 48 h and 7 d, a random onset after 6–24 h of healthy running, and a power-law wear curve.

**C18 (major): the labels do not show health.** `label` reads "equipmentFault" for wear and trips alike. It is active
from `at`, when the wear is still 0, until the end of the run, including after a changeover. The example spec has
`until` 3590, while §5.3 says "no until". **Fix:**
- A TRUTH_<M>_HEALTH enum: healthy < 0.1, incipient, developed ≥ 0.4, severe ≥ 0.7, failed, maintenance.
- Onset is defined as wear ≥ 0.1, and RUL as the time to the trip.
- Settle the `until` rule one way.

**C19 (major): there are no maintenance events and few confounders.** **Fix:**
- A wear fault's `until` means "replaced": the physics resets the wear and publishes TRUTH_<M>_REPLACED, and an HMI
  input clears the run-hours.
- Add scenarios:
  - wear, trip, replacement, back in rotation
  - VIB_HF drift on a healthy pump
  - TBRG stuck
  - CUR drift
  - wear on A with noise on B
  - wear during a turbidity event
  - cavitation as a vibration confounder

**C20 (major, §5.1): the channels are 1 Hz RMS scalars.** "Gear-mesh at 15× with sidebands" cannot appear in a scalar.
TBRG's τ of 20 min is invisible in B-204's 3 min runs. Wear on the wash-only machines ramps with sim time, not running
time. **Fix:** either state that the scope is RMS trends, or add `_VIB_ENV`, `_VIB_KURT` and `M103_VIB_GMF`. Make
intermittent machines' wear accrue per running hour, over at least 20 washes.

## Minor

**C21 (§10): tolerances are not derived.** In p501a-trip, "PT501 > 3.0" has about 0.1 bar of margin: τ 30 s over a
13 s gap gives about 3.1 bar. The bands ±3 %, ±0.3 bar and "0.8 at 28800 s" come with no derivation. The dpt202a-drift
expectation is wrong: a positive drift brings the wash forward on DPT, not on the level. **Fix:** each band is
3σ of the window mean plus half the calibration accuracy plus a model margin, written into scenarios.md.

**C22: missing details.**
- both-intake-failed needs a duration of at least 12,000 s.
- Each PLC publishes `ALM_ANY` in place of the per-spec alarm lists.
- State each loop's action (the clear-well PI is reverse acting), the units of the chlorine inner loop's Kp, and the
  model behind C-01-3's "expected flow".

## Verdict

**Not build-ready.** Fix C1–C6 before W0. W0 must deliver C10, C11, C12 and C13, with C14 settled, before W1, W2 and W5
fork. C7–C9, C15 and C16 must be in the contract before the PLC agents start. Add C18 and C19's TRUTH_ and label
semantics to §6.5 now, since W1 owns them. C17 and C20 must be settled before W5 writes the degradation specs.
