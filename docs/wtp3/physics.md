# WTP-3 physics (workstream W1)

This document covers the process physics of the water treatment works: how the model is built, where each number
comes from, and how each physics requirement P1–P24 of [contract.md](contract.md) is closed.

| File | What it holds |
|---|---|
| `examples/projects/water-works/parts/_shared/wwPhysics.js` | All the physics, as pure functions over one plain state object |
| `examples/projects/water-works/parts/ww.plant/part.js` | Composes the modules (§11.4): it reads the commands and `SIM_` tags, calls the physics, writes the tags, and hands `view` and `tx` to the visuals and instruments |
| `src/core/wwPhysics.test.ts` | 62 invariant tests: one block per P-n, plus the equivalence and interface checks |

## 1. How the model is organised

### One stepper, three consumers

`wwPhCreatePlant(params, sim)` builds the start state from the start conditions (P23).
`wwPhTick(state, cmd, sim, dt)` steps the works and returns:

- `out`: the true process values
- `tx`: each §6.2 transmitter's reading
- `feedback`: the §6.3 switches
- `truth`: the §6.6 labels
- `view`: the frozen §11.4 shape

Three consumers call the same code:

- the part
- the unit tests
- the 3-day balance script of §5

So every figure reported here comes from the physics that runs in the plant.

### Order of one step

Each block solves algebraically for its flows, then integrates its stores:

1. **Environment.** Temperature, raw turbidity and demand `D(t)` with its ±2 % wander.
2. **Drives and valves.**
   - Trips latch, maintenance windows isolate, and a failed machine stays tripped.
   - A VFD ramps at 10 %/s; a tripped drive coasts with τ 3 s.
   - Valves stroke in 5 s, except XV-212 (30 s).
   - A stuck valve holds its position.
3. **T-101 and P-101A/B.**
   - The two pumps solve on one header against `H = (8.3 − z) + 9.1·10⁻⁴ Q²`.
   - Suction states follow: NPSH, cavitation, and the HI 9.8 vortex air.
4. **P-102 and MX-102.** P-102 gives the delivered dose; MX-102's loss and G.
5. **T-103.**
   - A stirred tank to its +8.1 weir, carrying the raw turbidity and the dose.
   - It overflows at +8.25.
   - The paddle reel gives P, G, Gt and f_floc.
6. **P-203 and B-204.**
   - P-203 runs against the HV-203 system and the clear-well level.
   - B-204 is a Roots blower against the water depth and the nozzle loss, with the inlet filter in front.
7. **F-201A/B.**
   - Influent splitting.
   - Flow through the bed to the +5.2 weirs (service and filter-to-waste).
   - Drain-down over the lip through XV-214, and overflow at +7.5.
   - Deposit capture and lift, ripening, filtered turbidity, and DPT.
8. **P-501A/B.** The pumps against the network: one pressure where the pump flow equals the pressure-dependent
   draw. A τ 30 s decay to 1.5 bar takes over when the pumps cannot hold it.
9. **T-301.**
   - Volume balance with the sump.
   - Five stirred compartments in series:
     - chlorine through WTP-B's `chlorineStep`
     - NaOCl base and alum alkalinity as conservative tracers
   - pH once a second.
   - CT on the EPA basis from 60 one-minute buckets.
10. **Analysers.** Sample-line dead times and cell lags.
11. **Machines.**
    - Shaft loads, motor electricals and the DOL start transient.
    - Condition channels and bearing temperatures.
12. **Wear, health, running hours and maintenance.**
13. **Running totals for the balances.**

### Units

The hydraulics work in metres of water and m³/h. The transmitters report in their own units, with pressures in bar g.

### Determinism (P22)

- **Three seeded streams.** Physics, instruments and wear paths are drawn from `SIM_SEED`, or from the `seed` param
  when it is 0.
- **The start state draws from none of them.** A new seed changes the noise and the run's healthy machine levels,
  and leaves the process state alone.
- **Slow random processes step once a second.** These are the demand wander and the 1 s RMS scatter of the condition
  channels, so a run's path does not depend on dt.

### Code sharing (§11.3)

**Imported from WTP-B's `wtpPhysics.js`** (pure functions):

- `gauss`, `seededRng`, `wtpClamp`, `wander`, `slew`, `lag`
- `waterViscosity`, `vapourPressureKpa`
- `tankStep`, `chlorineStep`, `delayStep`
- `phFromAlkalinity`, `rawCarbonate`

**Rewritten as functions of a spec object** (WTP-B's versions read its plant constants):

- `wwPhPumpPoint`, `wwPhShaftPower`, `wwPhMotorElectrical`, `wwPhVibration`
- `wwPhMediaA20`, `wwPhFilterCoefficients`, `wwPhFilterDp`, `wwPhEffectiveDeposit`, `wwPhFluidisedDp`
- `wwPhHeadFactor`, `wwPhCavitation`

`wwPhysics.test.ts › equivalence` feeds them WTP-B's constants and gets WTP-B's outputs within 1e-9.

The new terms vanish at WTP-B's spec:

- `loadLossFrac` is 0.
- The wear current onset and the gain are in the spec.

### Names

Every top-level name starts with `wwPh` or `WW_PH`, so the joined scope of ww.plant cannot collide with the other ww
modules.

### Interfaces

`view` and `tx` are built in exactly the §11.4 shapes. Tests check the key sets against §11.4 and against wwTags.json's
AI tags, and the NE43 spans against wwTags.json's min/max.

- `view.levelsM` gives each level in metres over the vessel's own floor:
  - T-103 and the filters over their floors at +3.6.
  - T-102 and T-401 as their share of a 1.0 m liquid height.
  - T301 goes negative, down to −1.0, when the level is in the sump.
- `view.speeds` gives VFD and DOL speeds as 0..1, M-103 as the reel's share of 7.8 rpm, and the metering pumps as
  their stroke rate.
- `airScour` and `backwashing` are each filter's share of the 275 m³/h air and the 100 m³/h wash.

## 2. Constants and sources

Every constant is in `WW_PH` in wwPhysics.js with its source in a comment. The figures below were checked on the
running model, mostly by `src/core/wwPhysics.test.ts`.

| Model | Values | Source | Model value (check) |
|---|---|---|---|
| Intake pump P-101 | H = 15 s² − 7.14·10⁻⁴ Q²; P = s³·1331 + s²·28.12 Q W | §3.2; shut-off power 40 % of duty (Karassik 2008 §2.1: 35–45 %) | 71.1 / 66.6 m³/h at full speed and T-101 1.5 / 0.5 m; 91 %, 95 %, 73.8 % speeds; 2.40 kW at 91 % and 60 m³/h |
| NPSH | Antoine p_v; suction loss 5.5·10⁻⁵ Q² m; NPSHr = s²(1.5 + 2.3·10⁻⁴ (Q/s)²) | HI 9.6.1; §3.2 | NPSHa 10.40 m at 0.5 m submergence, 62 m³/h, 15 °C |
| Submergence | S = D(1 + 2.3 Fr), with D = 0.15 (T-101), 0.25 (P-501) and 0.30 m (P-203) | ANSI/HI 9.8-2018 Eq. 9.8.6.2-3 | 0.45 m at 66 m³/h (T-101); 0.40 m at 70 (P-501); 0.47 m at 106 (P-203) |
| Static mixer | K 2.0, bore 102.3 mm, 0.9 m | MWH ch. 9 | 0.45 m and G 2990 s⁻¹ at 62 m³/h, 15 °C |
| Paddle reel | ½ C_d ρ A_p (k v)³; C_d 1.8, A_p 1.10 m², k 0.75, D 2.2 m, 186:1 | Camp 1955 | 90.9 W, G 50.2 s⁻¹ at 67 %, 15 °C; 43.5 at 5 °C |
| Alum | 640 g/L, 0.5 mg/L alkalinity per mg/L, 0.44 mg/L solids per mg/L | AWWA B403; MWH ch. 9; Cornwell 1987 | pH 7.20 → 6.92 (10 mg/L) → 6.98 (with 1.6 mg/L NaOCl) |
| Filter bed | Carman–Kozeny with WTP-B's sand; nozzles 0.10 m at 5 m/h; β 2.2·10⁻³ m²/g | §3.4; WTP-B v2 | Clean 0.42 m (20 °C), 0.476 m (15 °C); σ for 1.94 m is 1304 g/m² (σ_T is set at the contract's 1306); level table within 0.03 m of §3.4 |
| Drain-down | min(1.8·5·h^1.5, 0.0119 √(2gh)) | §3.4, R4 | 240 m³/h at 1.6 m; +7.2 → +5.65 in 198 s |
| Backwash | P-203 H = 10 − 3.0·10⁻⁴ Q²; HV-203 system K = 2.979·10⁻⁴ (the drain orifice's 2.78·10⁻⁵ is carried by the filter level) | §3.4 | 106 / 100 / 87 / 82 m³/h at 100 / 75 / 28 / 10 %; FT-204 reaches 98 % about 27 s into XV-212's stroke |
| Blower | Swept 285 m³/h, 3.5 % slip at 0.315 bar; inlet 5 mbar clean, ×10 clogged; η 0.6 + 0.5 kW friction | §3.4, P14 | 275 m³/h at 0.31 bar g, 4.5 kW shaft; clog 1: inlet −50 mbar, power +13 %, mass flow −5 % |
| Clear-well | 96 m² over the floor, 2.25 m² sump to −1.0 m; five compartments | §3.6 | T10/T 0.487 from the chain's step response; outlet/inlet chlorine 0.73/0.81/0.84 (5 °C), 0.52/0.64/0.69 (15 °C), 0.27/0.40/0.47 (25 °C) at 32.2/48/58.5 m³/h, matching §3.6 |
| Chlorine | k₂₀ 0.15 h⁻¹, θ 1.08; demand 0.1 + 0.3 NTU; 60 s line, 30 s cell | v2 | k 0.102 h⁻¹ at 15 °C |
| High-lift P-501 | H = 60 s² − 1.6·10⁻³ Q²; P = s³·6555 + s²·106.2 Q W; works K 3.0 m at 70 m³/h | §3.7 | 93 / 89 / 83.5 % speeds; 92.6 m³/h at full speed; 11.70 kW at 70 m³/h |
| Network | Q = D (p/4.0)^0.5; τ 30 s to 1.5 bar | §3.7, P17 | — |
| Motors | 4 kW: I_r 8.2, I_mag 2.87 A, 150 W no-load, 3R 3.7. 15 kW: I_r 27.5, I_mag 9.6. 7.5 kW: I_r 14.7, I_mag 5.1. 0.37 kW: I_r 1.0, I_mag 0.35 | §3, IEC 60034-1 [Assumed: catalogue] | P-101 3.69 A at the start point; P-501 15.1 A at the start point and 21.7 A at 70 m³/h; M-103 0.500 A, 0.545 A worn (+9 %) |

## 3. The [Verify] checks

Each [Verify] number that the physics uses was checked against a source. Where only a secondary source could be
reached, that is stated. A contract correction is proposed to the coordinator in `requests/W1.md`, since contract.md is
not W1's to edit.

| Contract item | Finding | Source (primary unless marked) | Used here |
|---|---|---|---|
| ISO 10816-7 Annex A, category I ≤ 200 kW: 2.5 / 4.0 / 6.6 mm/s; category II ≤ 200 kW: 3.2 / 5.1 / 8.5 | **Confirmed.** 7.6 is category I > 200 kW's C/D, so the reviewer's 7.6 for category II was wrong and the contract's 8.5 stands. Category II > 200 kW is 4.2 / 6.1 / 9.5. | Europump, *Pump Vibration Standards Guidelines*, 1st ed. 2013, table of limits in non-rotating parts (secondary; ISO's sample pages confirm only the ≤/> 200 kW split) | Calibrates the bearing wear's velocity law (§7.7) |
| ISO 10816-3 Table A.1, group 2 rigid: 1.4 / 2.8 / 4.5 | **Confirmed** values. The table number (A.1 or A.2) could not be seen. | Beckhoff TF3600 documentation of DIN ISO 10816-3:2009 (secondary) | B-204's zones |
| AWWA B403 liquid alum 48 %, 1.33 kg/L, so 640 g/L | **Partly.** B403 gives *up to* 48.5 % as dry product; SG is typically 1.335. 1.335 × 0.485 gives 647 g/L, so 640 is within 1 %. | ANSI/AWWA B403-16 Foreword I.A; Washington DOH Pub 331-650 | 640 g/L |
| Cornwell 1987, 0.44 mg/L of solids per mg/L of alum | **Confirmed**: S = 8.34 Q (0.44 Al + TSS + A). The 0.44 counts the hydroxide as Al(OH)₃·3H₂O. The turbidity-to-TSS factor is 0.5–2.0 in practice, so 1.5 sits inside it. | Paper citing Cornwell, Bishop, Gould and Vandermeyden 1987 (secondary; the AWWARF handbook was not reachable) | 0.44 and 1.5 |
| EPA 815-R-99-013 baffling table; T10 at the peak hourly flow | **Confirmed.** It is Table 3-2 (0.1 / 0.3 / 0.5 / 0.7 / 1.0, §3.2.4.1). T10 is at the peak hourly flow and the minimum storage volume. The 2020 edition (EPA 815-R-20-003, Table 4-2) has the same values. | EPA 815-R-99-013 | The CT basis |
| WHO GDWQ: ≥ 0.5 mg/L free chlorine after ≥ 30 min at pH < 8 | **Confirmed** wording: "a residual concentration of free chlorine of ≥ 0.5 mg/l after at least 30 min contact time at pH < 8.0" | WHO GDWQ 4th ed. with the 1st addendum (2017), Table 8.16 | CT ≥ 15 |
| Pressure-dependent demand, exponent 0.5 (Wagner 1988; Germanopoulos 1985) | **Partly.** Wagner, Shamir and Marks give q/q_req = ((H − H_min)/(H_des − H_min))^(1/n). With n = 2 and H_min = 0 that is the model's (p/p_ref)^0.5. Germanopoulos's demand term is exponential, and no source opened gives him a 0.5 exponent. | Tanyimboh et al. 2003 Eq. 1; Ravi et al. 2019 Table 1 (secondary) | (p/4)^0.5, cited to Wagner et al. (n = 2) |
| ANSI/HI 9.8 S = D(1 + 2.3 Fr) | **Confirmed** | ANSI/HI 9.8-2018 Eq. 9.8.6.2-3 | All three suctions |
| Camp 1955 paddle power, C_d 1.8, k 0.75 | **Confirmed** form and relative velocity. Camp measured the water at 24–32 % of the rotor speed. C_d 1.8 for flat blades is in design practice; the L/W condition is not confirmed. | Teaching notes and Sci. Rep. 2022 citing Camp 1955 (secondary) | The reel |
| Ten States §4.2.2 flocculation, §4.3.1.9 air and water rates | **Confirmed** values. The flocculation clauses are **§4.2.3 b/c**, not 4.2.2. The 3–5 scfm/ft² air rate applies to air introduced in the underdrain. | Recommended Standards for Water Works, 2018 ed. | 0.6 m/s tip; 55 m/h air; 20 m/h water |
| Wen–Yu: Re_mf = √(33.7² + 0.0408 Ar) − 33.7 | **Confirmed** | AIChE CEP 2014 and arXiv 2211.01185, citing Wen and Yu 1966 (secondary) | Not used in code (see §6) |
| Bulk decay k₂₀ ≈ 0.15 h⁻¹, θ 1.08 | **Partly.** A measured mean of 0.154 h⁻¹ at 16–19 °C is reported. θ 1.08 is used in practice and called "a bit high". The "Rossman et al. 1994" attribution in WTP-B's comment is not supported: Rossman's quoted value is 0.023 h⁻¹. | García-Ávila et al., MethodsX 7 (2020) 101002; the Bentley (Walski) note (secondary) | Kept (v2's value) |
| NAMUR NE 43: 3.8–20.5 mA measuring, ≤ 3.6 / ≥ 21 mA failure | **Confirmed** | Vaisala PR-33 manual quoting NE 43 (secondary) | Saturation at −1.25 % / +103.1 % |
| US EPA MRDL 4.0 mg/L; IESWTR filter trigger | **Confirmed** MRDL (40 CFR 141.65). For control (W2), the individual-filter trigger is 0.5 NTU only at the 4 h check after a backwash, and 1.0 NTU at any time (40 CFR 141.175(b)). | eCFR | Not in the physics |
| AGMA 6000-B96 gear vibration practice; Bloch 2006 Roots theory | **Not checked.** AGMA 6000-B96 is paywalled. The M-103 limits are §7.7's fixed values, which the model is calibrated to. The Roots behaviour (mass flow ∝ inlet density, power up with the pressure ratio, discharge set by the load) is standard positive-displacement theory. | — | §7.7 values |

The stair, bund and panel-clearance [Verify] items of §9 are W3's. The MWH direct-filtration limit and Kawamura's
chapter are design-basis notes that the physics does not use.

## 4. Degradation, health and instruments

### Bearings (§5.1)

The model follows the P-F order: HF first, then velocity, then temperature, then current. Three laws on running wear
`w` drive it:

- **HF (0.5–10 kHz):** `wwPhVibration`'s bearing impacts, `K_hf w^1.5 (s/s_ref)`.
  - K_hf = 3.87 g puts the 1.0 g alarm at w 0.40 from the nominal 0.2 g level.
- **Velocity (10–1000 Hz):** the healthy level in quadrature with `K (w − 0.4)^p (s/s_ref)`.
  - K and p come from §7.7's own limits, so the zone B/C limit falls at w 0.65 and the C/D trip at w 0.90.
  - That gives P-101/P-501 K = 11.1, p = 0.78; P-203 14.5, 0.82; B-204 7.4, 0.75.
  - Tests check the crossings at 0.35–0.45 (HF), 0.60–0.70 and 0.85–0.95 for every machine.
- **Temperature:** up to +25 K from w 0.5, lagged with τ 20 min.
- **Current:** up to +3 % from w 0.6, through the motor model's friction term.
- **Flow and pressure:** unchanged; the P20 test checks them to 1e-9.

### The other wear modes

- **Gearbox.**
  - The gear-mesh band rises in proportion to w from 0.1 and crosses 1.5 mm/s at w 0.55.
  - The velocity rises by a quarter of that.
  - η_g goes from 0.94 to 0.80, which is +9 % current at 67 %.
  - Tooth-skip bursts start past w 0.9.
  - G is unchanged.
- **Diaphragms.** Delivery = capacity × stroke × (1 − w).
- **Filter media.**
  - Each gram counts (1 + w) in the head loss.
  - A wash keeps 5 % × w of what it lifts as an irrecoverable residual, up to 0.4 σ_T.
  - At w = 1 the residual sits at that maximum.
- **Blower inlet.** The inlet dp grows (1 + 9 clog), so PT-206 crosses −35 mbar at clog 0.67.

### Paths and labels (§5.2)

- Each wear path is drawn once at the start from the wear stream: W0, onset, life, and shape linear, exponential or
  with 2–4 jumps.
- It advances on the machine's running hours, or a filter's hours in service, only while its enable is on.
- The RUL is the exact distance to w = 1 on the path.
- A maintenance window:
  - isolates the machine (health 4)
  - at its end, restarts every wear of the machine from 0 and resets the running hours
  - pulses `REPLACED` for 1 s
- At w = 1 a motor-driven machine trips and stays tripped until maintenance: VFD fault relay on, run relay off.

### Healthy levels and instruments (P21)

**Healthy levels.** Each run draws its machines' healthy levels inside the §7.7 targets:

- velocity 1.2–1.6 mm/s at s_ref on the category I pumps
- 1.75–2.25 on P-203, 0.85–1.15 on B-204, 1.2–1.8 on M-103
- HF 0.15–0.25 g
- gear-mesh band 0.35–0.55 mm/s
- bearing rise 27–33 K

So at every normal operating point (P-101 73.8–91 %, P-501 83.5–93 %) the channels stay in zone A and inside
1.0–2.0 mm/s, 0.1–0.3 g and 45–65 °C. A test checks this for six seeds.

**Instruments** use the v2 industrial profile:

- a calibration error drawn once per run within half the accuracy
- white repeatability noise, then NE43 saturation
- condition channels instead carry the 1 s RMS estimate's 2 % scatter (τ 14 s)
- a stopped motor reads 0 A

The part writes every `_Q` true each step.

## 5. The 3-day balance on the real physics

The contract's §3.6 figures came from a throwaway script with a simplified plant. They were re-run on wwPhysics.js
with a stand-in for §7:

- the T-101 hysteresis
- the intake flow PI under the filter limiter
- the level PI (Kp 3, Ti 3600 s)
- the pressure PI
- the compound chlorine loop
- both permits
- the §7.3 sequence with its real durations
- the 2 h / 4 h gaps

The stand-in reads true values. dt was 0.5 s, and a 1-day check at 0.1 s agreed to within the rounding shown.
Each cell gives the contract's value, then the real physics' value.

| Case | Washes a day | Waste, % of demand | Clear-well after 1 h | Min TRUTH_CT | Min CT_INST | Longest wait for a wash | Highest filter |
|---|---|---|---|---|---|---|---|
| 5 NTU, 15 °C | 2.0 / 2.0 | 5.7 / 5.5 | 54–80 / 53–80 % | 49 / 70 | 29 / 35 | 42 / 148 min | 89 / 89 % |
| 10 NTU, 15 °C | 4.0 / 4.0 | 13.0 / 11.8 | 37–82 / 39–82 % | 42 / 59 | 21 / 29 | 94 / 152 min | 89 / 89 % |
| 5 NTU, 5 °C | 4.0 / 4.0 | 11.1 / 10.7 | 53–81 / 54–81 % | 58 / 67 | 29 / 33 | 146 / 144 min | 88 / 89 % |
| 5 NTU, 25 °C | 1.7 / 1.7 | 4.8 / 4.6 | 63–80 / 60–80 % | 64 / 89 | 32 / 39 | 0 / 1 min | 84 / 85 % |
| 5 NTU, wash forced at the daily peak | 2.3 / 2.3 | 6.5 / 6.2 | 47–81 / 53–81 % | 48 / 73 | 25 / 36 | 140 / 241 min | 89 / 89 % |
| 5 NTU, demand × 1.15 | 3.0 / 3.0 | 7.3 / 7.0 | 37–80 / 37–80 % | 40 / 48 | 21 / 27 | 48 / 1 min | 86 / 85 % |
| 5 NTU, demand × 0.8 | 1.3 / 1.0 | 4.7 / 3.4 | 53–86 / 62–84 % | 53 / 88 | 29 / 38 | 122 / 137 min | 89 / 88 % |
| 5 NTU, demand × 1.2 (event) | 3.0 / 3.0 | 7.0 / 6.7 | 27–79 / 27–79 % | 29 / 39 | 16 / 23 | 248 / 316 min | 88 / 88 % |
| 10 NTU, 5 °C (event) | 7.0 / 6.3 | 21.2 / 18.4 | 29–80 / 37–81 % | 32 / 48 | 17 / 26 | 90 / 254 min | 88 / 89 % |
| 15 NTU, 15 °C (event) | 6.7 / 6.0 | 22.2 / 18.4 | 28–79 / 30–80 % | 33 / 48 | 17 / 26 | 97 / 310 min | 88 / 89 % |
| 10 NTU, 5 °C, demand × 1.2 (beyond capacity) | falls without limit / the clear-well falls to LSLL (2.8 h at or below it in 3 days) | — | — | — | — | — | 91 / 90 % |

**The contract's figures hold on the real physics:**

- **Three normal days** (5 NTU at 15 °C, 10 NTU at 15 °C, 5 NTU at 5 °C):
  - They stay at 39 % or more, at least 9 points above the 30 % low alarm.
  - TRUTH_CT stays at 39 or more in every case, the events included.
  - No filter overflows. The highest filter level is 89–90 %, held by the limiter.
- **Production** reaches its 60 m³/h cap.
- **The duty intake speed** never reaches 95 %.
- **T-101** cycles between 40 and 85 %.
- **The event and beyond-capacity cases** behave as §3.5 says.

**Differences, with reasons:**

- **CT is higher than the contract's.** The contract held C₅ at 0.9 mg/L. The stand-in's slow outer chlorine loop
  lets C₅ swing between 0.76 and 1.8 mg/L over the day. Its minimum still gives CT ≥ 39.
- **The waits are longer.**
  - The stand-in requests at the trigger, then waits for the 2 h gap or the 47 % permit in step 1.
  - Several waits run 4–5.3 h in the event cases.
  - The control is W2's, and W2 should check its waits against `BW_HELD_H` (4 h). The normal days' longest waits
    (144–241 min) stay under 4 h.
- **The event cases waste less (18.4 % against 21–22 %).** The filter-to-waste ends on the relative test sooner.
- **Washes are fewer (6.0–6.3 against 6.7–7.0).** The real run lengths are slightly longer: σ_T over the solids that
  the 98.5 % pass captures.

## 6. Accepted simplifications and deviations

**The contract's list** (§4):

- The flow is algebraic in every pipe.
- The bed's expansion is not modelled beyond the fluidised-bed ΔP.
- Media carry-over is not modelled.
- The pH constants are at 25 °C.
- The flocculator is one CSTR for G, with no floc-size model.
- Motor starting is a fixed transient.
- The network is one pressure-dependent demand.

**Also:**

1. **The vortex air law.**
   - WTP-B's air share rises linearly from 0 at the minimum submergence S to 1 at the suction.
   - At P5's own numbers (P-501 at −0.5 m: 0.30 m over the bellmouth, S 0.40 m) that gives 0.25, which never reaches
     the 30 % air lock that P5's test expects.
   - So the share reaches 1 at half a submergence below S [Assumed]: an air-core vortex draws air hard once formed.
   - P5's test runs P-501 at the 70 m³/h flow that S is stated at.
   - Nothing changes above S.
2. **The fixed-bed / fluidised switch.** The upflow bed loss is min(Carman–Kozeny, fluidised). That puts minimum
   fluidisation at 5.3 / 7.1 / 9.0 m/h at 5 / 15 / 25 °C against Wen–Yu's 7.0 / 9.2 / 11.6. Either way, 20 m/h
   fluidises the bed at every temperature, as §3.4 says.
3. **XV-212's characteristic.**
   - An equal-percentage-like butterfly: K_open (1/pos⁴ − 1) with K_open 5·10⁻⁵ m/(m³/h)².
   - So FT-204 reaches 98 % of its rate about 27 s into the 30 s stroke (P13: 25–35 s).
4. **B-204 dead-headed.**
   - The relief valve holds 0.6 bar g. The shaft load is set so the current is 1.5 × rated, as P14 states.
   - The plain Q·Δp/η at 0.6 bar would give about 1.0 × rated. The rest stands for the hot recirculated air through
     the relief valve.
5. **The M-103 motor.** At a quarter load, its rotor and stray losses are modelled as 60 % of the shaft load. That
   puts the current at 0.500 A healthy and +9 % worn, as §5.1 and R9 state. The contract's pure torque-current
   estimate in R9 gives the same.
6. **T-103 is one CSTR for the dose and the turbidity.** τ is 1 h at the night flow. The filters' supernatant adds
   no further mixing. P-102 wear reaches AIT-203 through the T-103 lag.
7. **AIT-401 reads the dosed inlet stream after the drop, after demand**, not compartment 1's mixed content.
   - That is the stream the §7.4 inner loop and `INIT_CL_IN_SP` are defined on.
   - At the start it reads 1.91 mg/L, and compartment 1 holds about 1.67.
   - `TRUTH_CL_INLET` is the same stream.
8. **TRUTH_DEMAND and TRUTH_FT502.**
   - `TRUTH_DEMAND` is the pattern D(t) at 4.0 bar, with its wander.
   - `TRUTH_FT502` is what leaves the works. It is lower when the pressure is low, and 0 with the pumps stopped,
     while the main's elasticity is draining.
   - The works balance uses FT502.
9. **TRUTH_COAG_DOSE and TRUTH_COAG_EFF are at the mixer** (instantaneous). The filters see the T-103-mixed dose.
10. **The bearing velocity law's crossings are exact at s_ref** (P-101 0.80, P-501 0.86, P-203 and B-204 1.0).
    - At the night intake speed (73.8 %) the trip moves to about w 0.96.
    - At 91 % it moves to about 0.86.
    - The day's average speed is close to s_ref.

## 7. Start state and the scaffold specs (P23)

**The start state** at the default family (5 NTU, 15 °C, scale 1.0):

| Item | Value |
|---|---|
| D(0) and production | 32.16 m³/h each |
| T-101 | 60 % |
| T-103 | +8.129 (the weir head of 32.16 m³/h) |
| F-201A | +5.772 (51.6 %), deposit 0.25 σ_T |
| F-201B | +6.124 (60.0 %), deposit 0.65 σ_T |
| Clear-well | 75 % |
| Chlorine | 1.0 mg/L in compartment 5, 1.91 mg/L dosed inlet |
| pH | 6.99 |
| P-101A speed for the production | 73.8 % |
| P-501A speed for 4.0 bar | 83.5 % |

The motors start stopped and ramp under the first scan's commands. The duty machines' bearings start at their running
temperature.

**P23's 1 % test**:

- It holds the §7.6 commands and puts T-101 on its on/off loop and the intake on its flow loop.
- Under fixed commands T-101 can never be steady: with XV-101 shut it drains at 32 m³/h, and open it fills at 48.
- Over 600 s it checks T-103, both filter levels, the clear-well, C₅, pH, the outlet pressure and the intake flow,
  at 15 °C, at 5 °C and at 10 NTU.
- The filter deposits are not checked. They are the run's clock, about 2 % of A's start deposit in 600 s.

**The scaffold's `tests/startup.test.json` fails four checks on real physics.**

- The other 51 of its 55 checks pass, and so do the other two scaffold specs.
- The stub's bands are its own constants (±0.01):
  - LT101 59.99–60.01
  - `PLC02::LT201B` 59.89–59.91
  - `PLC03::LT301` 74.99–75.01
  - `P102_SPEED_SP` 10.0–10.1
- No transmitter with P21's calibration error (up to ±0.125 % on a level) and noise can meet them. The stub PLC also
  never opens XV-101, so T-101 drains: 58.99 % at 30 s.
- The derived bands are in `requests/W1.md` for W5 and the coordinator.

**Speed.** A 1200 s start-up takes:

- 10.7 s of sim with the physics (112× real time)
- 6.9 s with the scaffold stub (174×)

The three PLCs and the tag traffic dominate. The physics step alone costs about 22 µs.

## 8. Closure table (P1–P24)

| P | Status | Test (`src/core/wwPhysics.test.ts`) |
|---|---|---|
| P1 | Met | `P1 sizing › the intake meets §3.2 …`, `› P-501 at full speed …`, `› a 12 h closed-loop day …`; the 3-day balance (§5). The 24 h specs are W5's. |
| P2 | Met | `P2 mass balance › every vessel and the works close within 0.1 % over 24 h …` |
| P3 | Met | `P3 gravity cascade › equal deposits split 50/50 …`, `› the level rises with deposit …` |
| P4 | Met | `P4 one operating point per pump › each running pump sits on its curve …`, `› in parallel at equal speed …` |
| P5 | Met (with simplification 1) | `P5 NPSH and submergence › NPSHa of P-101 …`, `› P-501 drawing the sump at −0.5 m …`, `› P-101 drawing T-101 below its submergence …` |
| P6 | Met | `P6 shaft power rises with flow › dI/dQ > 0 …` |
| P7 | Met | `P7 motors › sqrt3 V I pf = P_el …`, `› a VFD ramps 0 → 100 % in 10 s …` |
| P8 | Met | `P8 static mixer › G at 62 m³/h …` (§3.3's 2100 s⁻¹ at 48 m³/h is 2040; see requests) |
| P9 | Met | `P9 flocculator › at 67 % …`, `› a stopped reel gives the 0.30 floor …` |
| P10 | Met | `P10 coagulation › pass at D_opt …`, `› the delivered dose …` |
| P11 | Met | `P11 filter head loss › dP(Q/2)/dP(Q) …`, `› the clean media …`, `› the media term at 5 °C …` |
| P12 | Met | `P12 turbidity removal and ripening › a 5 → 15 NTU raw step …`, `› the ripening spike decays …` |
| P13 | Met (with simplifications 2 and 3) | `P13 backwash with air scour › drain-down …`, `› the air scour plus 10 min …`, `› FT-204 reaches 98 % …`, `› the HV-203 rate …`, `› with fouling 0.5 …` |
| P14 | Met (with simplification 4) | `P14 air-scour blower › a clogging inlet …`, `› dead-headed …` |
| P15 | Met | `P15 clear-well and CT › the five-tank residence-time distribution …`, `› the chlorine mass balance closes …`, `› TRUTH_CT matches the hand value …` |
| P16 | Met | `P16 analysers and pH › a dose step reaches AIT-401 …`, `› pH: 7.20 raw …` |
| P17 | Met | `P17 distribution › at a constant speed …` |
| P18 | Met | `P18 temperature › cold water raises the filter head loss …` |
| P19 | Met | `P19 metering pumps › delivery = capacity × stroke × (1 − wear) …` |
| P20 | Met | `P20 degradation signatures ›` six tests, one per row of §5.1, each with a no-change check |
| P21 | Met | `P21 instruments ›` saturation, calibration and noise, the healthy zones; `interfaces › tx maps every §6.2 transmitter …` |
| P22 | Met | `P22 integration and determinism › the states agree within 1 % …`, `› the same seed …` |
| P23 | Met, with the T-101 exception (§7) | `P23 start state › starts at the §7.6 values …`, `› with the §7.6 commands held …` |
| P24 | Met | `P24 health labels › the health state follows the thresholds`, `› the RUL equals the forward-computed running hours …`, `› the wear path holds W0 …`; maintenance in P20 |

`wwPhysics › equivalence with WTP-B` proves the §11.3 rule. `wwPhysics › interfaces` proves the §11.4 shapes.
