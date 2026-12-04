# WTP-B review: filter, water quality and control

An independent audit of `parts/_shared/wtpPhysics.js` (the bundled copy in `wtp.plant/behavior.js` has the same
constants), `wtp.plant/part.js` and `plc/program.st`. The numbers come from node scripts that import `wtpPhysics.js`.
The closed-loop runs use a JS copy of program.st's level loop, backwash sequence and chlorine loop, without
transmitter noise, at dt = 0.1 s and 125 l/min demand.

## Key numbers

| Check | Result |
|---|---|
| Filter area (r = 0.45 m), rate at 125 l/min | 0.636 m², 11.8 m/h (plausible) |
| ΔP at 125 l/min, clog 0 / 0.1 / 0.82 | 0.141 / 0.197 / 0.602 bar |
| ΔP at clog 0.1, Q = 50 / 80 / 125 l/min | 0.032 / 0.081 / 0.197 bar (∝ Q²) |
| P-101 flow at 100 % speed, clog 0.1 / 0.82 | 139.8 / 122.3 l/min |
| Closed-loop run to the 0.6 bar trigger | 5 NTU: about 3.1 h · 15 NTU: about 1.05 h |
| AIT201, clean bed / clog 0.82 / ripening peak | 0.150 / 0.153 / 0.90 NTU at 5 NTU raw |
| Ripening after a backwash at 15 NTU | 1.86 NTU at +60 s, 0.97 at +180 s, 0.49 at +480 s |
| Backwash rate and length | 150 l/min = 14 m/h, 120 s, clog 0.84 → 0.018 |
| Chlorine mass balance over 1 h | residual 0.7 mg of 12 000 mg dosed (0.01 %) |
| Open-loop dose step 28 → 40 % | 1.15 → 1.40 (5 min) → 1.66 (20 min) → 1.81 mg/L (60 min) |
| Chlorine PI from 0.3 mg/L | 1.13 at 10 min, peak 1.15, 1.00 ± 0.01 by 50 min |
| Chlorine PI after a 30 % P-302 wear step | dips to 0.90, back to 1.00 in about 30 min at 41 % stroke |
| pH at 1 mg/L residual | 7.20 → 7.35 (0.15 per mg/L) |
| T-302 duration at 28 % stroke | 0.84 L/h, 7.9 days from 80 % |
| Closed loop over 8 h, 5 NTU / 15 NTU | P-101 at 100 % for 76 / 88 % of the time, T-301 empties, cavitation up to 0.65 / 0.15 |

## Findings, most severe first

### 1. The plant cannot meet demand, so "normal" data has unlabelled faults (implausible sizing, high)
`WTP.P101_H0_BAR`, `SYS_K`, `FILTER_K0`, and `DEMAND_LPM`/`DEMAND_SWING` (wtpPhysics.js:23-42). At 100 % speed P-101
gives 140 l/min through a clean bed and 122 l/min at the backwash point. Peak demand is 130 l/min, and each backwash
also draws about 550 L from T-301. In the closed loop the level PI saturates within 2 h, T-301 runs down to 0 %
(demand is cut), and after each backwash the high flow at full speed cavitates P-101 (intensity up to 0.65) with no
fault injected. A PdM dataset whose "normal" label contains cavitation and an empty clear-well is mislabelled.
Practice: size filtration capacity to at least peak demand plus backwash use, about 1.2–1.5× (MWH ch. 11).
**Fix:** raise `P101_H0_BAR` so that 100 % speed at terminal ΔP gives about 1.3× peak demand, and keep S_NOM at the
SKAB point by lowering the PI setpoint's operating speed. **Test:** 24 h at 5 and 15 NTU with no faults: LT301 stays
within 45–75 %, P101_SPEED_SP is below 95 % for 95 % of the time, and the cavitation state stays below 0.05.

### 2. Water disappears when XV-201 is shut with P-101 running (wrong physics, high)
`pumpOperatingPoint` floors the valve position at 0.02 (line 233), so a shut XV-201 still passes 16 l/min, but
`intoT301 = flow * min(1, xv201 / 0.05)` (line 463) delivers 0. A 10 min dead-head lost 160 L, and FT101 reads
16 l/min. **Fix:** at position 0, flow is 0 and the head is the shut-off head `H0·s²`. Send the same `flow` into
T-301. **Test:** the plant's water balance (ΔV101 + ΔV301 = ∫raw − ∫demand − ∫backwash − ∫overflow) closes within
0.1 % over 1 h, including runs where XV-201 is shut.

### 3. Overflow is silent, and an LT101 fault holds XV-101 open (control and physics, high)
`tankStep` clamps the volume to capacity (line 349), so overflow vanishes and nothing reports it. program.st:122
holds XV-101 while ALM_LT101_FAULT is true, and P-101 is tripped at the same time. With the valve held open,
T-101 is full in 268 s and spills 2.8 m³ in 20 min. In practice the inlet goes to its safe state when the only
outlet is stopped: close XV-101 on the fault. An independent LSHH-101 switch, hardwired to close XV-101, covers a
stuck transmitter (IEC 61511 independence; AWWA practice for clear-wells). **Fix:** close XV-101 on
ALM_LT101_FAULT. Add an overflow weir that returns an `overflow` flow on `out`, and an LSHH101 BOOL. **Test:**
with LT101 disconnected and P-101 stopped, XV-101 is shut within 5 s and T-101 never passes 100 %. Any overflow
shows in `out.overflow`.

### 4. LT301 quality is ignored (control, high)
program.st never reads `LT301_Q`. On a disconnect LT301 reads −25 %: the level PI drives 100 % speed and
T301HighStop never sets, so T-301 overflows. A stuck-low reading does the same. **Fix:** treat a bad LT301 like
LT101 (alarm, latch, trip P-101 or hold its last speed). Add an LSHH-301 interlock. **Test:** with an LT301
disconnect, P-101 stops within 2 s and the true T-301 level stays below 100 %.

### 5. Filter head loss is quadratic in flow and ignores temperature (wrong physics, medium)
`filterK` with `dP = K·Q²` (lines 221 and 459). The Reynolds number through 0.5–0.6 mm sand at 11.8 m/h is about
2, so the flow is laminar. Clean-bed and deposit head loss are linear in velocity and viscosity: Carman–Kozeny
`h/L = 180·μ·(1−ε)²·v / (ρ·g·ε³·d²)`, and Ives' deposit term grows ∝ σ·v (MWH eq. 11-14ff). Only the nozzles and
pipework are ∝ Q². Under the Q² law, halving the flow quarters ΔP, so the ΔP backwash trigger depends on demand.
μ at 28.5 °C is 0.83 of its 20 °C value, about 17 % less head loss. **Fix:** `dP = (a·μ(T)/μ20·Q + b·Q²)·(1 + GAIN·clog)`
with the linear term at about 80 % at the design flow, and solve the pump's quadratic operating point in closed
form. **Test:** at fixed clog, ΔP(Q/2) / ΔP(Q) is between 0.5 and 0.6, and ΔP at 10 °C / ΔP at 30 °C is about 1.6
for the media term.

### 6. 97 % turbidity removal without coagulation (implausible numbers, medium)
`FILTER_EFF_CLEAN: 0.97` (line 118). The plant doses no coagulant. Plain rapid sand filtration of uncoagulated
water removes about 20–60 % of turbidity, because the colloids pass. 95–99 % and below 0.3 NTU needs coagulation
(MWH ch. 11; Crittenden et al.; the WHO aim is below 1 NTU, ideally below 0.2, before chlorination). **Fix:** either
state that the plant assumes in-line coagulation (and add a coagulant pump), or set the clean pass to about 0.5.
**Test:** a raw-turbidity step from 5 to 15 NTU moves AIT201 in proportion, and the clean-bed removal matches the
documented assumption.

### 7. Backwash: too slow and too short, it resets fully, ripening is too brief (implausible numbers, medium)
`BACKWASH_LPM: 150` is 14 m/h. That is only just above minimum fluidisation for 0.55 mm sand (about 10 m/h by
Wen–Yu), so bed expansion is near 5 %. Practice is 35–55 m/h, 20–30 % expansion, for 8–15 min, often after an air
scour (MWH; Kawamura). `BACKWASH_TAU_S: 30` removes 98 % in 120 s and leaves no irrecoverable head loss, so
`SIM_F201_FOULING` only speeds up the clogging rate. Real media fouling (mudballs) shows as a clean-bed ΔP that
rises from one backwash to the next, which is the PdM signature for this fault. Ripening (`RIPEN_TAU_S: 120`) is
gone in about 8 min, while real ripening lasts 15–60 min and goes to waste. During backwash DPT201 reports
`+5e-6·Q²`. A fluidised bed's ΔP is about constant, (ρs − ρ)(1 − ε)·g·L, about 0.07 bar for 0.7 m, and its sign is
reversed. **Fix:** make the backwash rate and duration parameters with realistic defaults. Add a residual clog that
grows with fouling (`clog_after = clog·e^(−t/τ) + R·fouling`), set RIPEN_TAU_S to about 900 s, and add a
filter-to-waste step. **Test:** with SIM_F201_FOULING = 0.5, the post-backwash clean ΔP rises monotonically
across five runs. With fouling 0 it returns within 5 % of the first run's value.

### 8. Run length is short, and NTU never maps to mass (acceptable if it is declared as time compression, medium-low)
With TSS at about 1.5 × NTU, a 5 NTU run to 0.6 bar captures about 160 g, or 250 g/m², for 0.4 bar (about 4 m) of
head-loss growth. That is roughly 5–10× faster than typical rapid-sand deposit capacity (about 1–2 kg/m² for 2–3 m).
The runs last 3 h at 5 NTU and 1 h at 15 NTU, against the usual 24–72 h. Clogging also grows with `Q·NTU`, not
the captured `Q·NTU·(1 − pass)`. **Fix:** write the state as specific deposit σ (g/m²) with a named TSS/NTU ratio,
and either use real rates or state the time-compression factor in the contract.

### 9. Fail-safe and protection gaps in program.st (control, medium)
- `P302_RUN := LT302 > 5.0 AND AIT301_Q` (line 222). A bad analyser stops disinfection. Practice: fall back to
  flow-paced dosing at the last good rate and alarm. Dosing has no flow-paced feed-forward (compound loop, AWWA M20).
- A stuck-high or out-of-range DPT201 restarts the backwash 5 s after each return to service, because nothing checks
  `DPT201_Q`. There is no minimum run time between backwashes and no T-301 low-level permissive. In the 15 NTU run,
  P-202 started with T-301 at 2–4 %.
- There is no dry-run or no-flow trip (FT101 < 20 % for 10 s while running) and no XV-201 position feedback. The
  sequence stops P-101 before shutting XV-201, which is correct, but an actuator failure is not caught.
- Alarms have no deadband or on-delay (ISA-18.2 §10, chattering). There is no T-301 low-low and no T-101
  high-high. ALM_LT301_HH is only a permissive. AIT201 high (above 0.3–0.5 NTU) is not a backwash trigger.
- There are no turbidity-based alarms at all.

### 10. PI loops (acceptable)
Chlorine: process gain about 0.0375 mg/L per %, τ = V/(Q + kV), about 7–13 min, and a 30 s analyser lag. With
Kp = 40 and Ti = 300 s the loop overshoots 15 % once and settles in about 40 min. The anti-windup (integration frozen
while stopped, clamped integral) is sound. The loop looks better than a real one because there is no dead time:
the dose mixes into T-301 at once and the sample line has no transport delay (typically 30–120 s). Add a dead time.
Level: an integrating process. With Kp = 0.5 and Ti = 900 s the damping is about 0.35 (underdamped), which is
tolerable but hidden here by saturation (finding 1).

### 11. Chlorine and pH chemistry (acceptable simplifications)
The mass balance is correct (a CSTR with variable volume; backwash water leaves at the tank concentration) and
closes to 0.01 %. k = 0.5 /h is at the top of the bulk-decay range for filtered water. The model has no temperature
dependence (Arrhenius, roughly ×1.5–2 per 10 °C) and no initial demand from turbidity or organics, so a ripening
spike cannot pull down the residual, a realistic correlated signature. Hypochlorite at 1 % (10 g/L) and 3 L/h
maximum (4 mg/L maximum dose) are plausible for a small plant, and T-302's depletion matches the dose. pH has the
right sign (NaOCl is alkaline). 0.15 per mg/L fits soft water (alkalinity about 20 mg/L as CaCO₃). At
100 mg/L alkalinity the carbonate system gives about 0.03. `PH_TAU_S: 600` is not physical: acid-base equilibrium
is instant, and the tank's dynamics are already in the chlorine term. Make alkalinity a parameter and replace the
lag with the analyser's own lag.

### 12. Temperature and units (low)
`NPSH_VAPOUR_M: 0.24` is the 20 °C value; at 28.5 °C it is 0.40 m. Make it a function of TT. Water temperature
affects nothing else (filter μ, decay k). Units are otherwise consistent (bar, l/min, mg/min, mg/L). The text has
two errors:
- part.js:201 says clog "about 0.6 reaches the 0.6 bar backwash point". It is 0.82.
- The `chlorineStep` header says 160 mg/min (32 %). Steady state is about 140 mg/min (28 %), as the PI output shows.
