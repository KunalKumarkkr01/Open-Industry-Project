# WTP-B physics review 1: hydraulics, pump, motor, vibration

Scope: `examples/projects/water-treatment/parts/_shared/wtpPhysics.js` (cited as `wtpPhysics.js:line`), its wiring in
`parts/wtp.plant/part.js` and the pump and valve parts of `plc/program.st`. The numbers below come from node scripts
that import the module (dt = 1/60 s, L is the T-101 depth, clog 0.1, XV-201 open, unless stated).

## Key outputs

| s | Q l/min | H bar | discharge bar g | PT101 (−0.79) | P_hyd W | P_el W | η total | I A | T_mot ss °C |
|---|---|---|---|---|---|---|---|---|---|
| 0.4 | 48.0 | 0.185 | 0.303 | −0.487 | 15 | 162 | 0.09 | 0.50 | 38 |
| 0.6 | 80.1 | 0.368 | 0.486 | −0.304 | 49 | 320 | 0.15 | 0.99 | 51 |
| 0.93 | 129.5 | 0.830 | 0.948 | 0.158 | 179 | 791 | 0.23 | 2.44 | 90 |
| 1.0 | 139.8 | 0.954 | 1.071 | 0.281 | 222 | 935 | 0.24 | 2.88 | 102 |

- **Throttling at s = 0.93** (XV-201 at 1 / 0.2 / 0.1): Q 129 / 103 / 71 l/min, I 2.44 / 2.49 / 2.21 A. SKAB's own
  operating points (`skab-calibration.json` `operatingPoints`) are 125 / 77 / 32 l/min at 2.40 / 1.57 / 0.98 A.
- **Clogging 0 → 1.5 at s = 0.93**: Q 132 → 103 l/min, discharge 0.92 → 1.20 bar, I 2.41 → 2.48 A (rises).
- **NPSH margin**: at s = 0.93 it is ≥ 1.17 m for any level, so the pump never cavitates. At s = 1.0 it is −0.07 m
  at L = 0 and 0.40 m at L = 1 m. At 125 l/min the suction loss is 2.34 m and NPSHr is 6.69 m.
- **Pumping T-101 dry at s = 0.93**: after the tank empties (t = 100 s) the flow is 0. The current stays 2.47 A, the
  vibration 0.212 g, the discharge 0.887 bar and the cavitation 0.
- **Mass balance**: over a normal 600 s, ΔV = ∫(Qin − Qout)dt exactly (0.00 L error). With the pump stopped and
  XV-101 held open for 1200 s, 2810 L vanish at the 100 % clamp. With XV-201 shut while P-101 runs, 12.8 L are
  pumped and never arrive.

## Findings, most severe first

**1. Wrong physics: a pump running dry looks healthy.** `stepPlant` builds the motor, vibration and pressure from
`op` (`wtpPhysics.js:434, 482–486`). `tankStep` (`:447`) cuts only the delivered flow. `npshMargin` floors the level
at 0 (`:248`) and ignores submergence, so an empty tank gives a 1.19 m margin. A stuck LT101 on a draining tank is
the case a predictive-maintenance tool most needs to see, and here it shows nothing but FT101 = 0.
*Correct relation:* below the minimum submergence S = D(1 + 2.3·Fr), where Fr = v/√(gD) (ANSI/HI 9.8), the pump
draws in air. Head and power then collapse toward the no-load power, and a dry pump draws the no-load current while
its temperature and vibration rise.
*Fix:* compute an air-entrainment fraction from L against S. Cut the head with it and re-solve the operating point.
Feed the delivered flow and head to `motorElectrical`, and add a dry-running vibration term.
*Invariant:* when L ≤ 0 and the pump is running, I ≤ 1.1 × I_noload, discharge ≤ static + 0.05 bar, and
`out.flow === op.flow` whenever the tank is not limiting.

**2. Wrong physics: cavitation does not change the energy balance.** The flow is scaled by `(1 − 0.8·cav)`
(`:438`). The discharge pressure (`:486`) and the current (`:482`) still use the flow before cavitation, so a flow
at 20 % keeps 0.948 bar, where the system curve gives 0.230 bar. The model's own P(Q,H) would halve the current
(2.44 → 1.18 A), yet it dips only 4 %. T-101 also drains at the collapsed rate.
*Correct relation:* p_dis = p_static + K_sys·Q². Breakdown begins at the 3 % head drop that defines NPSHr (HI 9.6.1;
Karassik ch. 2.3).
*Fix:* reproduce SKAB's signature the physical way. Cut the head 5–15 % so the true flow drops modestly, and model
FT101's two-phase misreading as an instrument effect on the transmitter. SKAB's flow collapsing 80 % while the
current dips 4 % is what a flowmeter in two-phase flow shows. The water flow did not fall that far.
*Invariant:* at every step, |discharge − (static + K_down·Q²)| < 0.01 bar, and the current equals
f(Q_true, H_true).

**3. Wrong physics: the current rises as the flow is throttled.** `motorElectrical` (`:271`) uses a constant
efficiency on Q·H, and the curve H = H0·s² − KP·Q² (`:236–238`) peaks in Q·H at 112 l/min. So clogging the filter or
closing a valve raises the current: +3 % from clog 0 to 0.82, while SKAB's current falls 59 % from 125 to 32 l/min.
A radial pump's shaft power rises with flow (Karassik §2.1; HI 1.3). This inverts a cross-channel signature the tool
would learn.
*Fix:* use a power curve P_el = P0·s³ + c·s²·Q. A least-squares fit to SKAB's three points gives
I ≈ 0.46 + 0.0153·Q (A, l/min), with residuals ≤ 0.07 A.
*Invariant:* at a fixed speed, ∂I/∂Q > 0 over the 20–150 l/min range.

**4. Wrong physics: the PT101 datum.** `transmitterValues` subtracts 0.79 bar (`:546`). With the pump stopped,
PT101 reads −0.594 bar true and −0.656 after quantising. A real gauge on a pump that discharges into a raised tank
reads the downstream static head there (≥ 0.2 bar with a check valve, about 0.12 bar without), never below zero. The
running discharge is 0.95 bar gauge, which is physically fine. SKAB's minimum of −1.257 bar is below absolute vacuum
(−1.013 bar g), which proves SKAB's channel carries a zero error. The −0.79 bar is that error, not a datum.
*Fix:* report the true gauge pressure. If a SKAB-like reading is wanted, add a documented instrument zero offset
(a parameter, 0 by default) and keep it out of the physics. Note that this changes the contract's "gauge as SKAB
reports" line.
*Invariant:* the true PT101 ≥ −1.013 bar always, and ≥ 0 whenever the tank is open to air above the pump.

**5. Implausible numbers: NPSH.** At 7.5 m³/h, NPSHr = 6.7 m (`:54–57`). A small end-suction pump at 2900 rpm needs
about 1–2.5 m. A 2.3 m suction loss on a short flooded suction would need a fitting loss K of about 18 on DN40. The
vapour head of 0.24 m is the value for 20 °C. At 28.5 °C it is 0.40 m (p_v = 3.9 kPa), and it should follow TT101.
These numbers were inflated so that cavitation can be reached. Even so, it appears only at s ≥ 0.97 with L < 0.9 m.
With realistic numbers an open, flooded suction never cavitates.
*Fix:* use realistic NPSH numbers. Make cavitation come from a suction restriction (a new `SIM_` strainer-clog tag
that adds K_suct), from hot water, or from low submergence (finding 1). This matches how SKAB induced it.
*Invariant:* NPSHa at L = 1 m and Q_nom lies between 9 and 11 m, and p_v(T) matches a steam-table value within 2 %.

**6. Wrong physics: water appears and vanishes at the edges.** `tankStep` clamps at capacity (`:349`) and drops the
excess without counting it as overflow. `pumpOperatingPoint` floors XV-201 at 0.02 (`:233`), so a shut valve passes
16.7 l/min. `intoT301 = flow·min(1, xv201/0.05)` (`:463`) then destroys that water. The PLC stops P-101 before it
shuts XV-201, which hides this in normal sequences, but an actuator fault exposes it.
*Fix:* add an overflow outflow and report it. At pos = 0 set the flow to 0 (dead head, H = H0·s²), and send
`intoT301 = flow`.
*Invariant:* for each tank, ΔV = ∫(Qin − Qout − Qoverflow)dt within 0.1 %, and Q = 0 whenever xv201 = 0.

**7. Implausible numbers: the motor's electrical side.** The voltage is fixed at 228.6 V (`:273`) while a VFD varies
the speed 40–100 %. A V/f drive outputs V ∝ f (91 V at 40 %), and the motor current keeps a magnetising floor of
roughly 30–50 % of rated on a small motor (IEC 60034-1; Chapman ch. 6–7). The model's current falls to 0.50 A at 40 %
and 0.19 A at 20 %. That matches the drive's input current (∝ power), not the motor's. The √3 term (three-phase)
also fits a 228.6 V supply less well than a single-phase one, and SKAB's rig shows no VFD, so every speed scaling is
an extrapolation.
*Fix:* state which side P101_CUR and P101_VOLT measure. For the motor side use V = V_n·s and
I = √(I_mag² + I_torque²), with I_torque ∝ T ∝ P/s.
*Invariant:* I(s = 0.4) ≥ 0.3·I_rated on the motor side, and V·I·√3·PF equals P_el within 1 %.

**8. Simplification, but significant: vibration speed scaling.** Imbalance goes as s² in g (`:314`). The unbalance
force m·e·ω² goes as s². Well below the first critical speed the response displacement goes as s² too, so the
acceleration goes as s⁴ (velocity as s³). Under the PI loop's 40–100 % range, that is a factor of 39, not 6. Bearing
∝ s and cavitation +6 % are acceptable. As a check against ISO 10816-1 (class I): 0.21 g at 1× (48 Hz) is
6.8 mm/s, and the 0.63 g imbalance is 20 mm/s, both in zone D. The baseline is broadband, so this is only an upper
bound, but a practitioner trends mm/s, so add a velocity channel or note the units.
*Invariant:* at a fixed imbalance, vib_imb(s₁)/vib_imb(s₂) = (s₁/s₂)ⁿ with the documented n.

**9. Overfitted to SKAB's artefacts: transmitter noise.** Look at `NOISE` (`:149`):
- PT101 has σ = 0.22 bar plus a 0.328 bar step, against a typical ±0.25 % FS (0.015 bar) and a much finer
  resolution. The whole clogging trend (+0.15 bar) is smaller than one step, so PT101 carries no information.
- Current σ = 0.47 A white is 20 % of reading. A current transducer is good to about 1 %.
- Voltage σ = 11 V white at 1 Hz. Supply voltage moves slowly (EN 50160 uses 10-minute means), and it moves
  against the current at constant power.

*Fix:* keep two profiles, `skab` (today's figures, for compare-skab) and `instrument` (datasheet figures). Note
that the SKAB bands force the current figures.

**10. Acceptable simplifications.**
- The pump curve is steep: shutoff/duty = 1.8 against a typical 1.1–1.3. This is fine once finding 3 is fixed.
- The static head ignores the T-301 level (`:236`).
- `RESTRICT_*` scales the flow outside the system curve (`:438`). It is dead code, since no `SIM_` tag sets it.
  Route it through K if it is revived.
- The VFD ramps at 1 s from 0 to full (`:46`). A pump drive normally takes 5–20 s.
- The thermal model is plausible: τ = 50 min, R = 0.41 K/W, steady state 90 °C at the normal point. It omits the
  weaker cooling at low speed and the longer τ at standstill.
- Integration is sound. Every lag and Ornstein-Uhlenbeck step uses an exact exponential discretisation, the tanks
  use explicit Euler with constant rates, there is no stability limit at dt = 1/60, and the results do not depend
  on dt. The algebraic flow with no fluid inertia is fine at 1 Hz telemetry.
- The affinity laws hold on the hydraulic side: Q(0.6)/Q(1.0) = 0.57 and P_hyd(0.6)/P_hyd(1.0) = 0.22 ≈ 0.6³.
  The static head explains the gap from 0.6.
