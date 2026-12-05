# WTP-3 contract v1: process and hydraulics review

Reviewer: process and hydraulics. The numbers come from my own scripts:
- `sim.py`: hand checks
- `more.py`: filter levels at N-1, the M-103 current, the hourly CT
- `day.py`: a 3-day clear-well balance with the §7.3 sequence and the §7.4 level PI. It leaves out the 8 m³
  drain-down, so its levels are optimistic.

Ten States quotes are from the 2018 edition.

**Recomputed and correct:**
- intake 71.1 / 66.6 m³/h; submergence 0.445 m; static-mixer G 3000 / 2170 / 1330 s⁻¹
- Carman–Kozeny 0.419 / 0.475 / 0.628 m; a 22 h run at 5 NTU; Wen–Yu 10.4 m/h; the fluidised-bed loss 0.67 m
- clear-well: T10/T(N = 5) 0.4865, chlorine ratio 0.655
- the Roots clog signature; the P-501 speeds and 92.7 m³/h; the dose-pump strokes
- air scour at 3.0 scfm/ft², inside Ten States 4.3.1.9.a (3–5); the WHO CT wording

---

## Findings

**R1. Blocker. P15, §3.6 and C-03-7: the flow in T10 is undefined, and the two readings disagree.**
- **Problem.** §3.6 sizes CT on the 70 m³/h peak-hour flow. P15 says T10 = 0.487·V/Q_out, and §3.6 says Q_out from
  compartment 5 is demand plus backwash.
- **Evidence.**
  - Read instantaneously, a wash (180 m³/h) gives T10 = 15.5 min at 45 % and 65 m³/h, and 12.4 min at the 36 % that
    a wash started at the permit ends at.
  - `day.py` gives a minimum TRUTH_CT of 15.1 at 5 NTU, 14.8 at 5 °C and 13.1 at 10 NTU, so "TRUTH_CT ≥ 15 always"
    fails.
  - On the EPA peak-hourly-flow basis (EPA 815-R-99-013), an 8 min wash adds about 24 m³/h to the hour. T10 is then
    42.5 min at 45 % and 34 min at 36 %, which passes.
  - As written, the physics and tests agents will build two different things.
- **Fix.** In P15, define Q_out as the 60 min running mean of compartment 5's total outflow (the EPA peak-hourly
  basis). Restate the §3.6 worst-case row on that basis.
- **Alternative.** If the coordinator wants instantaneous CT, set the permit to LT301 ≥ 60 % AND FT502 ≤ 55 m³/h. The
  end-of-wash volume is then about 141 m³ and T10 ≥ 16.8 min. Expect permit waits at 10 NTU.

**R2. Blocker. §3.4 levels, §7.3 and §10 backwash-*: the filter running alone at N-1 overflows.**
- **Problem.** Terminal head loss (1.94 m) is defined at 5 m/h, and the overflow leaves only 0.3 m above the
  +7.2 trigger level. The companion runs at 7.2 m/h during steps 1–6, and at 6 m/h while a request is held.
- **Evidence.** Media term × 1.44 and nozzle term × 2.07 at 7.2 m/h; A·Δh/Q gives τ of about 20 min. Terminal deposit
  is 1305 g/m².

  | Companion deposit (× terminal) | Level at the wash start | Level after the 16.5 min outage | Equilibrium at 7.2 m/h |
  |---|---|---|---|
  | 0.65 | +6.72 | +7.14 | +7.46 |
  | 0.80 | +6.93 | +7.36 | +7.76 |
  | 0.90 | +7.06 | +7.50 (overflow) | +7.96 |
  | 0.97 | +7.16 | +7.61 | +8.09 |

  - A filter at terminal deposit sits at +7.61 even at 6 m/h.
  - **backwash-alternate** (0.95 / 0.97) and **backwash-permit-held** therefore overflow F-201B.
  - At 10–15 NTU, head loss rises 0.1–0.15 m/h, so any held request of 2 h or more (the gap rule, the permit,
    link23 loss) reaches the overflow.
  - The normal 0.25 / 0.65 stagger is fine.
- **ALM_LT201_HH.** At 95 % (+7.59) it sits above the overflow (92.9 %) and can never be reached.
- **Fix.**
  - Make the trigger rate-aware: DPT202x > 0.19·(v/5) bar, or LT201 > 80 % (+6.96).
  - Make the 2 h gap a VAR_INPUT.
  - Start backwash-alternate at 0.60 / 0.97.
  - Move ALM_LT201_HH to 91 % (+7.42).
  - Add a P3 test: the companion of a filter at 0.97 stays below +7.5 through a whole wash.

**R3. Blocker. P7, P21 and SIGNAL_FAULT: DOL starts latch condition-monitoring faults.**
- **Problem.** At 6 × I_rated, the starting current is 88 A against the 0–30 A range on P-203 and B-204, and about
  6 A against the 0–2 A range on M-103. NE43 saturation at 20.5 mA is 3.1 % over span. That is more than 2 % outside,
  so `ALM_<M>_CM_FAULT` latches on every wash, and on M-103's first scan.
- **Evidence.** Acceptance 1 (no alarms on a normal day) cannot pass.
- **Fix.** Inhibit the over-range test on `*_CUR` for 5 s after the run command rises.

**R4. Major. P13: drain-down by the weir equation takes 4 s.**
- **Evidence.** With C_w 1.8, L 5 m and h 1.6 m, the flow is 18 m³/s (a peak of 65,600 m³/h). The drop to 5 cm takes
  4.1 s. With the lip drowned, XV-214 and the drain line limit the flow.
- **Fix.** Q = min(weir, C_d·A·√(2gΔh)) through XV-214 (DN250), sized for about 200 m³/h at h = 1.6 m, which takes
  about 2.5 min. P13 test: 120–180 s, with a peak WASHWATER of ≤ 250 m³/h.

**R5. Major. §3.4 P-203 and §7.3 step 5: the wash rate varies by +7/−15 %, not ±6 %.**
- **Evidence.** Pump H = 9.6 − 4.94·10⁻⁵Q², with HV-203 set at 75 %, gives 193 / 163 / 157 / 153 m³/h at
  100 / 45 / 35 / 28 % level. The abort at FT204 < 150 m³/h will fire falsely near the end of washes that start low.
- **Fix.** State +7/−15 % and move the abort to 120 m³/h. The wash volume is then 20–26 m³.

**R6. Major. §3.1, §3.2 and demand-high: 60 m³/h is gross output, not net.**
- **Evidence.**
  - Waste per wash: 8 m³ drain-down + 24 m³ wash + 7–12 m³ filter-to-waste.
  - `day.py` gives waste of 7.9 % of demand at 5 NTU, 11.3 % at 5 °C, 14.6 % at 10 NTU and 20.7 % at 15 NTU. The
    "+4 %" headroom is wrong.
  - The net maximum is about 1.24–1.33 ML/d, not 1.44.
  - demand-high (×1.15) bottoms at LT301 11 % (LSLL301 is at 10 %) and ends day 1 at 31 %, still falling.
  - The sizing script's listed inputs leave out the drain-down.
- **Fix.**
  - Call 60 m³/h the gross filtered rate, about 1.3 ML/d net.
  - demand-high: use a scale of 1.08, or keep 1.15 for 12 h with ALM_LT301_LO and ALM_CT_LOW listed as expected.
  - Add drain-down to the sizing script and rerun the §3.6 table.

**R7. Major. [Verify] items misquote Ten States.**
- **§3.4 filter rate.** Ten States has no "≤ 3 gpm/ft² with one filter out".
  - 4.3.1.3: "Where only two units are provided, each shall be capable of meeting the plant design capacity."
  - 4.3.1.2: typical rates of 2–4 gpm/ft².
  - Fix: mark the 36 m³/h N-1 limit as `[Assumed: deviation from Ten States 4.3.1.3]`.
- **Backwash rate.** 4.3.1.9.i: with air scour the rate "should not exceed 8 gpm/ft² (20 m/hr) unless operating
  experience shows that a higher rate is necessary." Fix: cite it, and justify 36 m/h as the documented exception.
- **Direct filtration.** 4.3.5 requires pilot studies. Fix: note it.
- **§3.3 flocculator.** 4.2.2 asks for at least 30 min detention (28 min at rated), recommends series compartments,
  and requires "variable speed drives with the peripheral speed of paddles ranging from 0.5 to 3.0 ft/s". The design
  uses DOL and a 2.0 m/s tip. Fix: mark it `[Assumed: deviation, hydrofoil]`, or fit a VFD.

**R8. Major. P9: the stopped-mixer case contradicts itself.**
- **Problem.** f_floc = min(1, Gt/6·10⁴) gives 0 for a stopped mixer, not 0.3. The P9 and P10 (0.0255) tests cannot
  both pass.
- **Mixer power.** P = 0.3·1000·(38/60)³ = 76.2 W, not 79. G = 49.2 at 15 °C and 42.8 at 5 °C, inside the
  tolerances.
- **Fix.** f_floc = max(0.3, min(1, Gt/6·10⁴)). Correct the power to 76 W.

**R9. Minor. §5.1 M-103 gearbox.**
- **Current.** With P7's I_mag of 35 % of rated, the load rise from 81 to 95 W raises the current 0.426 → 0.446 A,
  +4.7 %, not 8 %. The "3–10 %" check passes, but ALM_M103_CUR_HI at +15 % can never fire from wear. A real small
  motor (I_mag about 60 %) would show less.
- **Mesh frequency.** "15 × shaft rate" is ambiguous. On the output shaft it is 9.5 Hz, below the 10 Hz band.
- **Fix.** State +4–5 %. Delete ALM_M103_CUR_HI or tie it to a jam. Specify the mesh as a 15-tooth pinion on the
  motor shaft, 362 Hz with ±24.2 Hz sidebands, as one of two or three stages.

**R10. Major. P5 against §3.6: P-501 cannot draw air at 0.05 m.**
- **Problem.** The bellmouth is at −0.8 m and S = 0.40 m, so air only enters below −0.22 m. At 0.05 m the
  submergence is 0.85 m.
- **Fix.** Test at −0.4 m. The physics level runs down to −1.0 m through the 2.25 m² sump, and LT301 reads 0 % there.

**R11. Major. P3: the filter-to-waste outlet has no control elevation.**
- **Problem.** Discharged to a floor drain, the bed runs under negative head at an uncontrolled rate.
- **Fix.** Filter-to-waste goes over its own weir at +5.2, or through an orifice limited to 6 m/h.

**R12. Major. §3.6 and §9.2: FT-301 and the compartments.**
- **FT-301.** At (2.1, 2.0, −6.0) it sits inside the clear-well, below the water, in a part-full drop.
- **Compartments.** Compartment 1 (the dose point) is not placed, and the filters sit over the east half.
- **Fix.**
  - Run the baffles parallel to x: compartment 1 at the back (z −8.3 … −6.7), compartment 5 at the front.
  - Put the sump at x 4.8 … 6.3, z −1.2 … 0.3.
  - Put a full-bore filtered-water header on the gallery, upstream of a common outlet-weir box at +5.2.
  - Put FT-301 in that header at about y 4.2, with the drop into compartment 1 at z about −7.5.

---

## Minor findings

**R13. Structure (§9).**
- The roof carries about 48 kPa under the filters and 45 kPa under the flocculator. State that the baffle walls are
  load-bearing RC walls up to the roof and that the slab is ≥ 0.35 m.
- Add a stair from +3.6 to the +7.8 platform. Add a monorail over the mixer drive (+9.3).

**R14. turbidity-event.** At 20 NTU the effluent is 0.30 NTU, which is both the ALM_AIT203_HI limit and the
filter-to-waste exit. Allow the alarm in [3600, 27000], and expect filter-to-waste to run to FTW_MAX.

**R15. Wash-only machines.**
- TBRG has τ 20 min, against 3 and 8 min of running, so it shows only 14 % and 33 % of ΔT. Drop it from B-204's
  "same ordering".
- Ramp the wear over the whole 172800 s run. As written, P-203 or B-204 trips mid-run with no standby, and the
  washes stop.
- Derive their alarm limits from RUN_MAX_H = 8 baselines.

**R16. Air scour and troughs.**
- The air scour runs with the water 5 cm over the lip and the drain open, so it carries media over (Ten States
  4.3.1.9.b).
- The troughs can be at most 0.35 m deep, because the bed expands up to 0.21 m (4.3.1.5.a).
- Add `[Assumed: media loss not modelled]`.

**R17. Chlorine at 25 °C.** At night flow the outlet/inlet ratio is 0.30, which needs 3.3 mg/L at the inlet against
the 2.5 clamp. The final residual is then about 0.75 mg/L. Note it in the control philosophy.

**R18. Overflows and the flocculator inlet.**
- Give the T-103 overflow a level (+8.25) and a route to drain. Draw the routes for the filter, T-103 and T-301
  overflows.
- Feed T-103 at its base: an inlet at the top beside a top outlet short-circuits.

**R19. Starting P-203.** P-203 starts DOL onto an open XV-212, which surges the underdrain. Open XV-212 over 30 s
after the start.

**Vibration limits.** The ISO 10816-7 C/D boundary is about 6.6 mm/s for category I and 7.6 mm/s for category II at
≤ 200 kW. [Verify] against the full standard.

---

## Verdict

Not build-ready.

- **Before W1 and W2 start:** fix R1–R3 (blockers), R4, R8 and R11.
- **As coordinator edits early in the build:** fix R5–R7, R10 and R12.
- **Minor, during the build:** R9 and R13–R19.

With those fixes the pump sizing, filtration and CT models and the blower physics are sound.

Sources:
- Ten States Standards 2018: https://healthweb-back.health.ny.gov/environmental/water/drinking/regulations/docs/2018_recommended_standards.pdf
- ISO 10816-7 summary: https://www.scribd.com/document/612569992/Vibration-grades-to-ISO
