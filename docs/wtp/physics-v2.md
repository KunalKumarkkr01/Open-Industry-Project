# WTP-B physics, v2

This describes the plant physics in `examples/projects/water-treatment/parts/_shared/wtpPhysics.js` against the v2
contract ([contract.md](contract.md)): the normal operating point, the numbers the control program needs, each
constant with its source, and how each review finding ([review-hydraulics.md](review-hydraulics.md) H1–H10,
[review-quality-control.md](review-quality-control.md) Q1–Q12) is closed. The invariant tests are in
`src/core/wtpPhysics.test.ts`; a test is named here as `<block> › <test>`.

## The plant at a glance

| Item | Value |
|---|---|
| T-101 raw tank | 1.0 m² × 2.0 m (2 m³), overflow weir at the rim, DN80 outlet |
| T-301 clear-well | 18 m² × 4.0 m (72 m³, about 9.6 h of demand), free inlet 4.2 m above the pump eye, overflow weir at the rim |
| T-302 hypochlorite | 200 L of 1 % NaOCl (10 g/L as Cl₂), P-302 0.1 l/min at 100 % |
| Raw supply | 220 l/min through XV-101, ±10 % daily swing |
| Demand | 125 l/min from T-301, ±4 % daily swing |
| P-101 | end-suction pump, 2900 rpm at 50 Hz; H = 1.95 s² − 1.05·10⁻⁵ Q² bar; 1.5 kW 230 V Δ motor on a V/f drive |
| F-201 | pressure filter, 0.636 m² (Ø 0.9 m), 0.7 m of 0.55 mm sand, 11.8 m/h at 125 l/min |
| P-202 backwash | 40 m/h default (424 l/min), from T-301 |

## Normal operating point

At 125 l/min, 28.5 °C water, 1.2 m in T-101, healthy pump. The PI loop holds the flow at the demand, so the speed
rises over a filter run as the deposit grows. The middle row is the point SKAB calibrates (the default
`depositStart`, so a run starts there).

| Filter state | Deposit g/m² | Speed % | Flow l/min | Head bar | Discharge bar g | Filter dP bar | Current A | Voltage V | P_el W | PF | Motor °C | Vibration g | Velocity mm/s |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| clean bed | 0 | 59.5 | 125.0 | 0.526 | 0.630 | 0.100 | 2.22 | 136 | 349 | 0.67 | 85.6 | 0.192 | 1.00 |
| **normal** | 1500 | **69.9** | **125.0** | 0.789 | 0.893 | 0.363 | **2.40** | 160 | 483 | 0.73 | **89.5** | **0.230** | 1.20 |
| terminal (0.6 bar) | 2853 | 78.1 | 125.0 | 1.027 | 1.131 | 0.600 | 2.57 | 179 | 609 | 0.77 | 92.6 | 0.264 | 1.38 |

The vibration column is for a baseline of 0.23 g, the middle of the seeded range 0.212–0.248 g.

At full speed (FLOW_FULL_LPM): **268.8 l/min** on a clean bed (1.19 bar, 4.48 A) and **192.8 l/min** at the
terminal deposit (1.56 bar, 3.73 A). P1 asks for 1.3 × (130 l/min peak demand + about 5 l/min mean backwash draw:
3.4 m³ every 10.9 h at 15 NTU) = 176 l/min at the terminal deposit.

## Numbers for the control program

- **LT301 PI:** Kp = 1.2 % speed per % level, Ti = 3600 s, output 40–100 %, anti-windup by clamping the integral.
  A faster loop (Kp 1.2, Ti 2400 s) drives P-101 to 100 % after every backwash (P101_SPEED_SP ≥ 95 % for 18 % of
  a 15 NTU day). A slower one (Kp 1, Ti 7200 s) lets LT301 fall to 43 %.
  This is the stand-in controller the vibration limits and the sizing runs below were derived under. The program
  itself now runs Kp 3, Ti 3600 s with a 200 l/min flow limit on P-101 (control-v2.md, "Control loops"): at Kp 1.2
  the loop trails the filter's rising head loss by 3.7 % at 15 NTU and LT301 reached 45.0 %, and the flow limit
  keeps the faster loop off full speed after a backwash. Its 24 h runs: LT301 46.4–62.3 % at 15 NTU and 50.1–63.1 %
  at 5 NTU, P101_SPEED_SP under 95 % for 99.99 % of the time, no alarm.
- **Filter-to-waste:** 30 min after the backwash and settle (two ripening time constants). AIT201 is then 0.30 NTU
  at 15 NTU raw and falls below that within a minute of returning to service.
- **Backwash:** 8 min at 40 m/h (3.4 m³ from T-301) lifts 98 % of the deposit. DPT201 reads about −0.07 bar during a
  backwash (a fluidised bed, flow reversed). The 4–20 mA signal saturates at −0.019 bar (NAMUR NE43), inside the
  DPT201_Q-good range.
- **Vibration limits** (contract: normal mean + 3σ and + 6σ, pooled over the seeded baseline spread):

  | Tag | Pooled mean | Pooled σ | Alarm (+3σ) | Trip (+6σ) |
  |---|---|---|---|---|
  | P101_VIB (g RMS) | 0.250 | 0.0406 | **0.372** | **0.493** |
  | P101_VIB_VEL (mm/s RMS) | 1.301 | 0.211 | **1.93** | **2.57** |

  Basis: 20 seeds × 24 h × {5, 15} NTU under the stand-in controller above (Kp 1.2, Ti 3600 s, 30 min
  filter-to-waste), industrial profile, one sample a second with P-101 running above 50 % speed after the first
  10 min: 3.4 million samples. The σ includes the speed swing over a filter run and the refill after each backwash,
  so the distribution has a high tail. 0.06 % of normal samples pass the alarm, in runs of at most **52 s** (the
  highest-baseline seed at 94 % speed during a refill), and none pass the trip. Give ALM_P101_VIB_HI an on-delay of
  60 s (ISA-18.2) so normal days do not alarm. Bearing wear 0.7 reaches the alarm at the normal speed, 0.8 gives
  0.42–0.44 g (alarm, no trip), and 1.0 trips. Rotor imbalance 1 gives 0.64 g (27.8 mm/s) and trips.
- **No-flow trip:** a dry pump draws its no-load current, 1.69 A at the normal speed, and FT101 reads 0.

## 24 h sizing runs (P1)

The stand-in controller above, dt = 1 s, seeds 1 and 7 (the results do not depend on the seed):

| Raw | LT301 min–max | Speed ≥ 95 % | Peak speed | Cavitation max | Air max | Backwashes |
|---|---|---|---|---|---|---|
| 5 NTU | 48.6–68.1 % | 0 % | 0.90 | 0 | 0 | 1 (at 15.8 h, from the default mid-run deposit) |
| 15 NTU | 45.4–66.6 % | 0 % | 0.94 | 0 | 0 | 2 to 3 (one every 10.9 h) |

Filter runs to the 0.6 bar trigger last 32.7 h at 5 NTU and 10.9 h at 15 NTU. The backwash dip (8.3 m³: the
backwash plus 39 min of demand while P-101 is stopped or sending to waste) sets T-301's size. At 45 m³ it dropped
LT301 to about 42 %, which is why T-301 is 72 m³.

## Instrument profiles

`instrumentProfile` (industrial | skab) changes only `transmitterValues`. The part draws the physics and the
instruments from two random streams seeded by `seed` alone. (The part's `ctx.rng` is seeded from every param, so a
profile change would otherwise reseed the water.)

- **industrial:** each transmitter gets a fixed calibration error within half its accuracy (level 0.25 % FS,
  pressure 0.0075 bar, flow, current and voltage 1 %) and a small white repeatability noise. The motor-side voltage
  follows the supply's slow wander (1.2 %, τ 10 min, EN 50160), and the current moves against it at constant power.
  That wander is physics, so it is the same in both profiles.
- **skab:** PT101 reads the true gauge − 0.79 bar + 0.22 bar white noise, in 0.328 bar steps. The current has 20 %
  white noise of reading and the voltage 10.9 V white. FT101, P101_TMOT and TT101 get SKAB's wanders (1.0 l/min τ 20 s,
  0.65 °C τ 30 s, 0.75 °C τ 150 s).
- **Both:** the vibration RMS has a 2.1 % scatter (τ 14 s), the 1/√(2BT) scatter of a 1 s RMS of broadband
  vibration, which is SKAB's 0.0045 g. FT101 misreads two-phase flow: it reads (1 − 0.8 × max(cavitation, air)) of
  the true flow, as a magmeter does.

## SKAB comparison

`examples/projects/water-treatment-skab/` is the skab scene variant, made with `add-part` and `edit-part`
(`instrumentProfile = skab`, `seed = 2`). Its program holds P-101 at 69.9 %, the SKAB operating point (SKAB's rig
has no control loop), with T-101 on a 55–65 % valve hysteresis. After a physics change, refresh its copy of the part
with `npm run add-part -- examples/projects/water-treatment-skab examples/projects/water-treatment/parts/wtp.plant`.

```
npm run test-project -- examples/projects/water-treatment-skab --sample-hz 1 --csv out --trace FT101,P101_CUR,PT101,P101_TMOT,TT101,P101_VOLT,P101_VIB,P101_RUNNING
node scripts/wtp/compare-skab.mjs out/skab-normal.csv --from 120                # skab: full check
node scripts/wtp/compare-skab.mjs <industrial-run>.csv --from 120 --means-only  # industrial
```

compare-skab checks a mean only for the physical channels in `bandRule.physicalMeans` (FT101, P101_CUR, P101_TMOT,
P101_VIB). The full check adds every channel's std band, and `--means-only` checks the four means alone. Results at
t 120–1800 s:

| Tag | skab: mean / std | industrial: mean / std | SKAB mean band | SKAB std band |
|---|---|---|---|---|
| P101_VIB | 0.2199 / 0.0046 | 0.2199 / 0.0046 | 0.191–0.234 | 0.0024–0.0095 |
| P101_CUR | 2.416 / 0.490 | 2.413 / 0.013 | 2.16–2.65 | 0.24–0.97 |
| P101_TMOT | 89.56 / 0.68 | 89.74 / 0.055 | 80.5–98.4 | 0.33–1.33 |
| FT101 | 123.7 / 1.33 | 124.3 / 0.87 | 112.7–137.8 | 0.80–3.21 |
| PT101 | 0.098 / 0.238 | (0.89 true gauge) | (−0.015–0.238) | 0.13–0.51 |
| P101_VOLT | 158.2 / 10.6 | (about 160) | (205.8–251.5) | 5.5–22.0 |
| TT101 | 27.8 / 0.54 | (28.5) | (25.6–31.3) | 0.37–1.46 |

skab passes the full check and industrial passes `--means-only`. The seed matters for P101_VIB: a seed draws its
healthy baseline anywhere in SKAB's run-to-run range of 0.212–0.248 g, and the band around the anomaly-free mean ends
at 0.234 g. Seed 2 draws 0.220 g, and both scenes use it.

## Finding closure

| Finding | Closure |
|---|---|
| H1 a dry pump looks healthy | fixed: air entrainment below ANSI/HI 9.8's minimum submergence cuts the head and the shaft power, and past AIR_LOCK the pump loses its prime and runs dry until stopped with its suction submerged (`P6 › a pump that drains T-101 loses its prime, …`, `P6 › puts the minimum submergence at D (1 + 2.3 Fr) …`) |
| H2 cavitation does not change the energy balance | fixed: cavitation cuts the head and the operating point is solved again; FT101's collapse is a two-phase misreading (`P4 › puts the discharge on the system curve at every step …`, `P8 › cuts the true flow modestly …`) |
| H3 current rises when throttled | fixed: P = s³P₀ + s²cQ (`P5 › has dI/dQ > 0 at a fixed speed …`) |
| H4 PT101 datum | fixed: PT101 is the true gauge; the −0.79 bar is the skab profile's zero error (`Instrument profiles › reads a true gauge PT101 >= 0 …`, `… › runs the same physics in both profiles …`) |
| H5 NPSH numbers | fixed: NPSHr 1.1 m at duty, suction K = 2.2 + strainer, p_v(T) by Antoine (`P7 ›` all three) |
| H6 water appears and vanishes | fixed: overflow weirs, XV-201 at 0 passes nothing, every pumped litre reaches T-301 or the drain (`P2 ›` both, `P3 ›` both) |
| H7 motor electrical side | fixed: V/f, magnetising floor 30 % of rated, √3·V·I·PF = P_el (`P9 ›` both) |
| H8 vibration speed scaling | fixed: imbalance ∝ s⁴ (acceleration) and s³ (velocity); P101_VIB_VEL added (`P10 ›` all three) |
| H9 transmitter noise overfitted to SKAB | fixed: industrial and skab profiles (`Instrument profiles › runs the same physics …`; compare-skab `--means-only`) |
| H10 steep pump curve | fixed: shut-off over duty is 1.95 / 1.56 = 1.25 at full speed |
| H10 static head ignores T-301's level | accepted simplification: the inlet discharges freely 0.2 m above T-301's overflow, so its level does not change the static head |
| H10 RESTRICT_* dead code | fixed: removed. A suction restriction is SIM_P101_STRAINER through the system curve, and a discharge restriction is XV-201 throttling |
| H10 VFD ramp 1 s | fixed: 10 s from stop to full speed (`P9 › ramps from stop to full speed in 5-20 s`) |
| H10 thermal model omits low-speed cooling | fixed: R(s) = R₀ / (0.3 + 0.7 s), with τ = C·R, so the motor cools slowly at standstill |
| H10 integration and affinity laws | fixed: exact exponential lags and OU steps (`P16 ›` both) |
| Q1 the plant cannot meet demand | fixed: pump resized, T-301 72 m³, raw supply 220 l/min (`P1 ›` all three) |
| Q2 water vanishes at a shut XV-201 | fixed (`P2 › closes every tank and the plant …`, `P3 › passes nothing with both F-201 outlets shut …`) |
| Q3 overflow is silent | fixed on the physics side: weirs report TRUTH_T101_OVERFLOW and TRUTH_T301_OVERFLOW, and the LSHH101 and LSHH301 switches read the true level (`P2 ›`, `Instrument profiles › trips LSHH101 at 95 % …`). Closing XV-101 on a fault is the control program's. |
| Q4 LT301 quality ignored | control program (the physics adds the LSHH301 switch) |
| Q5 filter head loss is quadratic and ignores temperature | fixed: Carman–Kozeny laminar term with μ(T) plus a nozzle Q² term (`P11 › is mostly laminar …`, `P11 › takes mu(T) from a standard fit …`) |
| Q6 97 % removal without coagulation | fixed: in-line coagulation declared; the ripe bed passes 1.5 % (`P12 › passes 1-5 % on a ripe bed …`) |
| Q7 backwash too slow, full reset, short ripening | fixed: 40 m/h for 8 min, fluidised-bed dP, irrecoverable residual with fouling, ripening τ 900 s, filter-to-waste through XV-202 (`P13 ›` both, `P12 › ripens with tau 900 s …`, `P3 › sends every litre pumped to T-301 or, through XV-202, to drain`) |
| Q8 run length and NTU never maps to mass | fixed: deposit σ in g/m² from the captured mass, TSS/NTU 1.5; 32.7 h at 5 NTU (`P11 › grows with the captured mass …`) |
| Q9 fail-safe and protection gaps | control program. The physics gives what its checks need: ZSC201, ZSC202, LSHH101, LSHH301, a dry pump that FT101 reads as 0, and DPT201 saturating inside the good range during a backwash |
| Q10 no chlorine dead time; level PI hidden by saturation | fixed: 60 s sample-line dead time and a 30 s analyser lag (`P14 › … reaches AIT301 after a 60 s dead time`); the level PI tuning is above |
| Q11 chlorine decay and pH | fixed: Arrhenius decay, demand from filtered turbidity, carbonate-system pH from an alkalinity param with no lag but the analyser's (`P14 ›` all three) |
| Q12 temperature and text errors | fixed: TT101 (or SIM_WATER_TEMP) drives μ, p_v and k (`P15 ›`); the clog text in part.js is replaced by the deposit param, and the chlorine header is rewritten |

## Constants and their sources

Each function's header in wtpPhysics.js names its source. The constants:

| Constant | Value | Source |
|---|---|---|
| Pump curve H0, KP | 1.95 bar, 1.05·10⁻⁵ bar/(l/min)² | sized for P1; affinity laws (Karassik, *Pump Handbook*, 4th ed., §2.1); shut-off/duty 1.25 (typical 1.1–1.3) |
| Suction K | 2.2 + strainer 1.0 on DN50 | Crane TP-410 fittings; the strainer grows as 1/open² (Idelchik, *Handbook of Hydraulic Resistance*, ch. 8) |
| Downstream K | 7.7·10⁻⁶ bar/(l/min)² (0.12 bar at 125 l/min, DN40) | pipe and fittings, Crane TP-410 |
| NPSHr | s²(0.8 + 4.7·10⁻⁵ (Q/s)²) m, 1.1 m at duty | HI 9.6.1 (defined at a 3 % head drop); small end-suction pumps need 1–2.5 m |
| Cavitation head cut | 15 % × cav^1.5, 3 % at zero margin | HI 9.6.1 |
| Vapour pressure | Antoine 8.07131 − 1730.63/(233.426 + T) | within 0.5 % of IAPWS-95 over 1–100 °C |
| Minimum submergence | S = D(1 + 2.3 Fr), D = 0.08 m | ANSI/HI 9.8 |
| Prime loss | AIR_LOCK 0.3 (about 10–15 % gas by volume) | Karassik §2.3, gas handling |
| Motor | 1.5 kW, 230 V Δ, 5.5 A rated, I_mag 1.65 A (30 %), no-load 120 W·s, copper 5 W/A² | IEC 60034-1; Chapman, *Electric Machinery Fundamentals*, ch. 6 |
| Shaft power P₀, c | 394 W, 3.85 W/(l/min) | shut-off 35 % of full-speed duty power (radial pump, Karassik §2.1; HI 1.3); scaled to SKAB's 2.40 A at 125 l/min |
| Motor thermal | R₀ 0.452 K/W, fan floor 0.3, C 5000 J/K | Boglietti et al., IEEE Trans. Ind. Electron. 56 (2009); R₀ set to SKAB's 89.5 °C at the normal point |
| Dry-running heat | 220 W × air × s² | seal and casing friction without water; a modelling choice that makes a dry pump heat |
| Supply wander | 1.2 %, τ 600 s | EN 50160 (10-minute means) |
| Vibration baseline | 0.212–0.248 g at S_NOM, 40 % speed-independent, 60 % ∝ s² | SKAB run-to-run range (skab-calibration.md) |
| Imbalance | 0.6 g at S_NOM for imbalance 1, ∝ s⁴ | SKAB imbalance plateau; Thomson, *Theory of Vibration*, ch. 3 |
| Bearing | 0.5 g × wear^1.5 at S_NOM, ∝ s, at 1.5 kHz | no SKAB data; set so wear 0.7–0.8 crosses the alarm |
| Velocity frequencies | baseline 300 Hz, cavitation 1 kHz, dry 200 Hz, imbalance at 1× | a healthy pump reads 1.0–1.4 mm/s, ISO 10816-1 class I zone A/B |
| Sand bed | 0.55 mm, ε 0.42, ψ 0.8, 0.7 m, ρ_s 2650 | MWH, *Water Treatment: Principles and Design*, ch. 11 |
| Media head loss | Carman–Kozeny, 0.097 bar at 125 l/min and 20 °C | MWH eq. 11-7 |
| Viscosity | Vogel, A 2.414·10⁻⁵ Pa s, B 247.8 K, C 140 K | CRC Handbook of Chemistry and Physics |
| Deposit coefficient β | 2.2·10⁻³ m²/g | linear head-loss growth (Ives); gives 32.7 h at 5 NTU |
| TSS/NTU | 1.5 mg/L per NTU | MWH ch. 9 (1–2 for coagulated surface water) |
| Clean-bed pass | 1.5 % | AWWA Partnership for Safe Water; Edzwald, *Water Quality and Treatment*, 6th ed., ch. 9 |
| Ripening | +0.6 NTU, τ 900 s | Amirtharajah, JAWWA 80(12), 1988 |
| Breakthrough | past 5000 g/m² | beyond the trigger; reached only if a backwash is missed |
| Fouling | gain 1.0, irrecoverable 5 % × fouling of what a backwash lifts | mudball formation, MWH ch. 11 |
| Backwash | 40 m/h, τ 120 s | Kawamura, *Integrated Design and Operation of Water Treatment Facilities*; MWH ch. 11 |
| Fluidised bed dP | (ρ_s − ρ)(1 − ε)gL = 0.066 bar | Kunii and Levenspiel, *Fluidization Engineering*, ch. 3 |
| Chlorine decay | k₂₀ 0.15 /h, θ 1.08 | AWWA M20; Rossman et al., J. Env. Eng. (1994) |
| Chlorine demand | 0.1 + 0.3 × NTU mg/L, instant | a modelling choice for the turbidity-driven demand of P14 |
| Sample line | 60 s dead time, 30 s analyser lag | contract P14 |
| Carbonate system | pK₁ 6.35, pK₂ 10.33, alkalinity 50 mg/L as CaCO₃, raw pH 7.2 | Stumm and Morgan, *Aquatic Chemistry*, ch. 4. pH rises 0.051 per mg/L dosed at 50 mg/L, 0.14 at 20 |
| Instrument signal range | 3.8–20.5 mA | NAMUR NE43 |

## Accepted simplifications

- The flow is algebraic (no fluid inertia), which is fine at 1 Hz telemetry.
- Both F-201 outlets leave at the same elevation through the same pipe, so XV-202's drain line has XV-201's system
  curve.
- The pH constants are at 25 °C. The carbonate system ignores the HOCl/OCl⁻ pair's own buffering and decay products.
- The sand bed's expansion is not modelled. The backwash lifts the deposit at a fixed time constant, whatever the
  rate between 20 and 60 m/h.
- Cavitation needs a nearly blocked strainer at high speed, or hot water at high speed. With a flooded suction from
  an open tank, the pump's 9 m shut-off head at normal speed cannot pull the suction below the vapour pressure.
- SKAB's throttled points are not matched: at the normal speed this model draws 2.16 A at 77 l/min and 1.97 A at
  32 l/min, against SKAB's 1.57 and 0.98 A. A 30 % magnetising floor on a motor sized for full speed (P9) keeps the
  current above 1.65 A, and SKAB's points imply a near-zero shut-off power that a radial pump does not have. The
  slope (dI/dQ > 0) and the 125 l/min point are kept.

## Where the contract was wrong

- P9's "at full speed it matches SKAB (228.6 V, 2.40 A)" cannot hold with P1's headroom. The normal speed is 70 %
  of full, so SKAB's current, temperature and vibration are matched at the 125 l/min normal point, and the motor
  voltage there is about 160 V under V/f. The coordinator accepted this.
- The suggested filter test "ΔP(Q/2)/ΔP(Q) between 0.5 and 0.6" is impossible for a·Q + b·Q²: the ratio is at most
  0.5. The test uses 0.40–0.50.
- Filter-to-waste had no valve. The coordinator added XV-202, ZSC202 and TRUTH_F201_TO_WASTE.
- A 3 m³ T-301 cannot take a 3.4 m³ backwash. T-301 is 72 m³ (agreed).
- A raw supply of 180 l/min was below P1's 1.3× headroom (177 l/min average, with a ±10 % swing), so it is 220 l/min.
- A 2–5 % clean-bed pass puts 15 NTU water at 0.3–0.75 NTU, above the 0.3 NTU AIT201 alarm. It is 1.5 % (agreed).
