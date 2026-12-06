# WTP-3 pipework and instruments: the line list, the overflow routes and the interface for the instruments

The pipework is drawn by `examples/projects/water-works/parts/_shared/wwPiping.js`, and the field instruments by
`wwInstruments.js` beside it (contract §11.2, W4). This page has five parts:

- the line list
- how each line was sized
- the overflow and drain routes
- every place where an instrument or an inline item sits in or on a pipe
- the nozzles W4 draws to, and the three it asks W3 to move

It follows `docs/wtp/piping.md`, WTP-B's version, in style.

**Coordinates.** Part-local metres, which are world metres here, since ww.plant stands at the origin, unturned.

- +X runs downstream (west to east), +Y is up, and +Z is the front.
- "Face" means the gasket plane.

**Who draws what at the equipment** (`docs/wtp3/layout.md`, W3's table):

- **W3 draws:**
  - the vessel stubs and the pumps' own flanges
  - the actuated valves (XV-101 and XV-210 … 215A/B), each with its wafer body, actuator and turning indicator
  - MX-102 with its dosing-quill boss
  - the trench cover
- **W4 draws:**
  - every flange bolted to a nozzle, including the flange on the nozzle's stub where a filter valve bolts on
  - the pipe-side flange of each wafer valve, the gaskets and the long studs through both flanges
  - the pipe, the hand valves, the check valves, the reducers, the magmeters, the gauges and the line markers
  - the supports and the wall sleeves
  - the air-break tundishes over W3's drain channel (W3 draws the channel and the trench, `WW_HALL_DRAIN` and
    `WW_HALL_TRENCH` in wwHall.js)

`src/core/wwPiping.test.ts` checks the plan against this page and against the contract:

- **This page.** The line list here equals the drawn lines.
- **Ends and fittings.**
  - Every line ends on its nozzle (or on its valve's far face) with a bolted flange there.
  - Every leg is straight or a 45-degree offset, and every elbow fits its legs.
- **Placement.**
  - Every inline item sits on straight pipe.
  - Every actuated valve sits where W3's `WW_VALVES` puts it.
- **Sizing and supports.** Sizes against the design flows, and support spans.
- **Clearances.**
  - walkways, wall columns and doors
  - no pipe through a tank, filter, box, the clear-well's walls, the platform's legs or the stair
  - no unfiltered water in the clear-well
- **Instruments.** Every transmitter and switch of `wwTags.json` has a bubble with its I/O point, and the BAD path
  works.

## Line list

Line numbers read `<DN>-<service>-<number>`. Steel is EN 10220 series 1. The chemical lines are PVC-U (ISO 1452):
d20 is DN15 and d25 is DN20.

| Line | Service | DN / OD (mm) | Material, colour | From → to |
|---|---|---|---|---|
| 100-RW-101 | Raw water in | DN100 / 114.3 | painted carbon steel, green (RAL 6010) | west wall sleeve (+2.9) → XV-101 → T-101 top inlet |
| 150-RW-102 | P-101 suction header | DN150 / 168.3 | painted carbon steel, green | T-101's DN150 side outlet (vortex breaker, +0.25) → TT-101, AIT-101 tap → bull-head tee at x -12.4 |
| 150-RW-103A | P-101A suction | DN150 / 168.3 | painted carbon steel, green | tee → HV-101A → 45-degree offset up 0.16 m → eccentric reducer DN150 × DN100 (flat side up) → P-101A |
| 150-RW-103B | P-101B suction | DN150 / 168.3 | painted carbon steel, green | as 103A, to P-101B |
| 100-RW-104A | P-101A discharge | DN100 / 114.3 | painted carbon steel, green | P-101A (DN50) → concentric increaser → PI-101A → NRV-101A → HV-102A → header along z at x -9.4 (+0.94) |
| 100-RW-104B | P-101B discharge | DN100 / 114.3 | painted carbon steel, green | as 104A, from P-101B |
| 100-RW-105 | Rising main | DN100 / 114.3 | painted carbon steel, green | header tee → PT-101 → riser at (-8.5, -6.0) → FT-101 → MX-102's inlet flange (+2.5) |
| 100-CW-106 | Coagulated water | DN100 / 114.3 | painted carbon steel, green | MX-102's outlet flange (+3.4) → over the roof's west edge at +3.85 → T-103 base inlet |
| 100-OF-102 | T-101 overflow | DN100 / 114.3 | painted carbon steel, grey (RAL 7037) | T-101 (+2.95, back shell) → north to the works drain channel → down into its tundish |
| 20-AL-110 | Alum suction | d25 | PVC-U, dark grey (RAL 7011) | T-102 IBC outlet valve → up inside the bund → round the end of P-102's board → P-102 |
| 15-AL-111 | Alum dosing | d20 | PVC-U, dark grey, violet BS 1710 bands at its markers | P-102 → ball valve, FT-102 → +3.16 on posts (either side of the cross aisle) and along the clear-well's west wall under the roof slab, above its sight windows → behind the riser → down to MX-102's quill at +2.62 |
| 200-FL-200 | Flocculated water | DN200 / 219.1 | painted carbon steel, green | T-103's outlet launder (+7.85) → splitter box inlet: a flanged spool |
| 150-FL-201A | Flocculated water to F-201A | DN150 / 168.3 | painted carbon steel, green | splitter outlet A (+7.45) → east at z -3.5 → down in front of F-201A → XV-210A on F-201A's inlet (+5.75) |
| 150-FL-201B | Flocculated water to F-201B | DN150 / 168.3 | painted carbon steel, green | splitter outlet B → two 1 D elbows down past the box → +6.6 along z -3.15 → down → XV-210B on F-201B's inlet |
| 150-FW-202A | F-201A outlet | DN150 / 168.3 | painted carbon steel, blue (RAL 5012) | XV-211A on F-201A's outlet → AIT-203A tap → 45-degree offset up to +4.2 → side tee into 150-FW-203 |
| 150-FW-202B | F-201B outlet | DN150 / 168.3 | painted carbon steel, blue | as 202A, from F-201B |
| 150-FW-203 | Filtered-water header | DN150 / 168.3 | painted carbon steel, blue | capped east end with a vent → FT-301 → west at z -3.0 → corridor x -1.0 → behind F-201A → outlet weir box east face (+4.2, below the +5.2 crest) |
| 150-WW-204A | F-201A filter-to-waste | DN150 / 168.3 | painted carbon steel, grey | XV-215A on F-201A's waste nozzle → riser at z -3.35 → side tee into 150-WW-205 |
| 150-WW-204B | F-201B filter-to-waste | DN150 / 168.3 | painted carbon steel, grey | as 204A |
| 150-WW-205 | Filter-to-waste header | DN150 / 168.3 | painted carbon steel, grey | capped east end → straight along z -2.9 at +4.75 → FTW weir box (crest +5.2, R11) |
| 150-WW-206 | Filter-to-waste to drain | DN150 / 168.3 | painted carbon steel, grey | FTW weir box outlet → west clear of T-103 → north along x -2.385 on the roof → down the clear-well's back wall → drain channel |
| 200-BW-301 | P-203 suction | DN200 / 219.1 | painted carbon steel, blue | compartment-5 sump (front wall, x 5.2, +0.15) → HV-201 → round P-203's west end → 45-degree offset up 0.27 m → eccentric reducer DN200 × DN125 → P-203 |
| 150-BW-302 | Backwash supply | DN150 / 168.3 | painted carbon steel, blue | P-203 (DN65) → increaser → PI-203 → NRV-203 → HV-203 (balancing) → west at +2.95 → up the front wall at x 1.7 → FT-204 → over the roof walkway at +6.0 (air-release vent) → down into the backwash header's tee |
| 150-BW-303A | Backwash to F-201A | DN150 / 168.3 | painted carbon steel, blue | header tee (z -3.35, +5.3) → down → reducer DN150 × DN200 → XV-212A on F-201A's backwash nozzle |
| 150-BW-303B | Backwash to F-201B | DN150 / 168.3 | painted carbon steel, blue | as 303A, to XV-212B |
| 100-AS-304 | Scour air main | DN100 / 114.3 | stainless steel (bare) | B-204 → up the front wall → over the roof walkway at +7.8 (above the filters' +7.5 overflow) → east at z -2.4 → down to +5.6 → air header's tee |
| 100-AS-305A | Scour air to F-201A | DN100 / 114.3 | stainless steel | header tee (z -3.64, +5.6) → down → XV-213A on F-201A's air nozzle |
| 100-AS-305B | Scour air to F-201B | DN100 / 114.3 | stainless steel | as 305A, to XV-213B |
| 250-BWW-306A | F-201A washwater drain | DN250 / 273.0 | painted carbon steel, brown (RAL 8001) | XV-214A on F-201A's gullet (back face, +5.0, R1) → over the roof's back strip → down the back wall → drain channel |
| 250-BWW-306B | F-201B washwater drain | DN250 / 273.0 | painted carbon steel, brown | as 306A |
| 150-OF-307A | F-201A overflow | DN150 / 168.3 | painted carbon steel, grey | F-201A (+7.3, back face) → down the back wall → drain channel |
| 150-OF-307B | F-201B overflow | DN150 / 168.3 | painted carbon steel, grey | as 307A |
| 150-OF-103 | T-103 overflow | DN150 / 168.3 | painted carbon steel, grey | T-103 (+8.25, back shell) → over the roof → down the back wall → drain channel |
| 200-OF-302 | T-301 overflow | DN200 / 219.1 | painted carbon steel, grey | T-301 (+2.9, compartment 1, through the back wall at x -5.0) → drain channel |
| 20-HY-401 | Hypochlorite suction | d25 | PVC-U, yellow-orange | T-401's lance head on the lid → over the pump board at +2.1 → manifold tee |
| 20-HY-401A | P-401A suction | d25 | PVC-U, yellow-orange | manifold → down → into P-401A's suction valve from -z |
| 20-HY-401B | P-401B suction | d25 | PVC-U, yellow-orange | as 401A, to P-401B |
| 15-HY-402A | P-401A discharge | d20 | PVC-U, yellow-orange | P-401A → ball valve → back toward the board → tee |
| 15-HY-402B | P-401B discharge | d20 | PVC-U, yellow-orange | as 402A |
| 15-HY-403 | Hypochlorite dosing | d20 | PVC-U, yellow-orange | tee → +2.65 on posts → along the clear-well's east wall → onto the roof at z -7.0 → over the outlet weir box → its dose point (§3.6) |
| 150-DW-501A | P-501A suction | DN150 / 168.3 | painted carbon steel, blue | sump east wall (z -1.1, +0.15) → down into the trench (-0.5) → north → east → up → HV-501A → eccentric reducer DN150 × DN125 → P-501A |
| 150-DW-501B | P-501B suction | DN150 / 168.3 | painted carbon steel, blue | sump east wall (z -0.4) → trench → P-501B, as 501A |
| 150-DW-502A | P-501A discharge | DN150 / 168.3 | painted carbon steel, blue | P-501A (DN65) → increaser → PI-501A → NRV-501A → HV-502A → header along z at x 11.0 (+2.05) |
| 150-DW-502B | P-501B discharge | DN150 / 168.3 | painted carbon steel, blue | as 502A, from P-501B |
| 150-DW-503 | Works outlet main | DN150 / 168.3 | painted carbon steel, blue | header tee (vent) → down to +1.0 → PT-501 → AIT-402/403 tap → FT-502 → HV-503 → east wall sleeve at z -5.6 |

**Flanges.**

- **Standard.** Every flange is EN 1092-1 PN16 type 11 weld-neck, raised face, with a 2 mm gasket. PN16 covers the
  works' highest pressure, about 6 bar at P-501's shut-off, on every line.

  | DN | OD | Bolting | PCD | Thickness |
  |---|---|---|---|---|
  | 50 | 165 | 4 × M16 | 125 | 18 |
  | 65 | 185 | 8 × M16 | 145 | 18 |
  | 100 | 220 | 8 × M16 | 180 | 20 |
  | 125 | 250 | 8 × M16 | 210 | 22 |
  | 150 | 285 | 8 × M20 | 240 | 22 |
  | 200 | 340 | 12 × M20 | 295 | 24 |
  | 250 | 405 | 12 × M24 | 355 | 26 |

  All dimensions in mm. DN50, DN65 and DN125 are the pumps' own flanges at the sizes W3's models carry.
- **Bolting.** The bolt holes straddle the centrelines. Each stud carries a nut at each end (ISO 4032). At a wafer
  valve the studs pass both flanges and run the body's length between them.
- **Elbows.** Long-radius, 1.5 D (EN 10253-2 type 3D), 90 degrees, or 45 degrees for an offset. The centre radius is:

  | DN | 50 | 65 | 100 | 150 | 200 | 250 |
  |---|---|---|---|---|---|---|
  | Centre radius (mm) | 76 | 95 | 152 | 229 | 305 | 381 |

  The exception is 150-FL-201B's first two elbows: short-radius (1 D, 152 mm). They pass between the splitter box and
  the platform's corner leg, where a long-radius elbow does not fit.
- **Reducers.** EN 10253-2, with ASME B16.9 lengths:

  | Reducer | 100 × 50 | 150 × 65 | 150 × 100 | 150 × 125 | 200 × 125 | 200 × 150 |
  |---|---|---|---|---|---|---|
  | Length (mm) | 102 | 140 | 140 | 140 | 152 | 152 |

  - **Pump suctions.** Every one has an eccentric reducer, flat side up. The line runs below the pump's centreline by
    the reducer's rise, so its top runs level into the pump and no air pocket forms.
  - **Pump discharges.** Every one has a concentric increaser on the riser.
  - **Backwash branches.** A concentric reducer DN150 × DN200 onto each DN200 XV-212.
- **PVC-U lines.** Socket elbows and tees, unions at each pump, and a PVC ball valve on each dosing pump's discharge.

## Sizing

Contract §3 gives the design flows. The velocities below use EN 10220 bores, and the test checks each line against its
limit.

| Lines | Design flow | Velocity | Limit and basis |
|---|---|---|---|
| 100-RW-101 | 80 m³/h + 5 % (§3.2) | 2.6 m/s | 3.0. Gravity from the raw reservoir. DN100 is fixed by XV-101's size (§3.9). |
| 150-RW-102, 103A/B | 71 m³/h, full-speed intake | 1.0 m/s | 1.5 for suctions (HI 9.6.6 practice). §3.2 sizes the outlet DN150 for submergence. |
| 100-RW-104A/B, 105, CW-106 | 71 m³/h | 2.2 m/s | 3.0 for pumped water. §3.2's friction term counts 25 m of DN100. |
| 200-FL-200 | 60 m³/h | 0.48 m/s | 0.5, so the floc is not sheared. Flocculated-water conduits run at 0.15–0.45 m/s (MWH ch. 9). |
| 150-FL-201A/B | 60 m³/h, one filter taking all | 0.84 m/s | **Deviation:** over the 0.5 limit. W3's influent nozzles are DN150. It is 0.42 m/s at the normal 30 m³/h. R4 asks for DN200. |
| 150-FW-202A/B, 203 | 36 / 60 m³/h | 0.5 / 0.84 m/s | 1.5. The filtered-water header is full bore (R12). FT-301 is DN150 (§9.2). |
| 150-WW-204 … 206 | 36 m³/h | 0.5 m/s | 1.5. Gravity over the +5.2 weir. |
| 200-BW-301 | 106 m³/h, the wash at a 100 % clear-well (§3.4) | 0.85 m/s | 1.5 for a suction. The DN300 bellmouth (§3.6) is the sump's own. |
| 150-BW-302, 303A/B | 106 m³/h | 1.5 m/s | 3.0. FT-204 is DN150 (0–150 m³/h). |
| 100-AS-304, 305A/B | 275 m³/h free air, about 210 m³/h at 1.31 bar abs (§3.4) | 6.5 m/s | 20 for low-pressure air. |
| 250-BWW-306A/B | 240 m³/h drain-down peak (§3.4, P13) | 1.25 m/s | 1.5. XV-214 is DN250 (§3.4). |
| 150-OF-307A/B, 150-OF-103 | 60 / 71 m³/h, the whole inflow | 0.84 / 1.0 m/s | 1.5 |
| 100-OF-102 | 84 m³/h | 2.6 m/s | **Deviation:** over the 1.5 gravity limit. W3's T-101 overflow nozzle is DN100. It is a 3 m fall, which carries the flow, but R4 asks for DN150. |
| 200-OF-302 | 60 m³/h | 0.48 m/s | 1.5 |
| 150-DW-501 … 503 | 92.6 m³/h, P-501's full-speed flow at 4.0 bar (§3.7) | 1.3 m/s | 1.5 for the suctions, 3.0 for the discharges. The main is DN150 (§3.7). |
| 15-AL-111, 15-HY-403 | 5 L/h and 3 L/h at full stroke | < 0.01 m/s | Metering lines are sized for strength and clogging, not velocity |

## Supports

The supports:

- floor and roof stands (a square hollow post, base plate, anchors, cross plate and U-bolt)
- dummy legs under the elbows that turn up
- wall brackets off the clear-well's walls and the filters' walls
- posts with arms for the risers and the filter-to-waste header
- goalpost pairs on the roof for the two lines that cross the roof walkway
- continuous angle trays with clips under the PVC lines

No horizontal steel leg spans further than MSS SP-58 table 3 allows for a water-filled line:

| DN | 80 | 100 | 125 | 150 | 200 | 250 |
|---|---|---|---|---|---|---|
| Span (m) | 3.6 | 4.2 | 4.8 | 5.1 | 5.7 | 6.4 |

The base plates, posts, cross plates, U-bolts, arms and wall plates are instanced, as are the flanges, gaskets, studs,
nuts and weld beads.

## Routing and clearances

**Contract §9.3.**

- No pipe is below +2.2 m over the main walkway (z 9 … 15) or the cabinet aisle.
- No pipe stands in a wall column (1.0 m deep, 0.4 m wide) or in a door's opening.
- On the roof, the walkway (z -2.2 … -0.6) needs +5.8 m. Two lines cross it, each on a pair of roof posts:
  - the backwash supply at +6.0, at x 1.7
  - the scour air at +7.8, at x -2.0
- Both cross west of the stair from the roof walkway, whose first flight climbs along the roof's front strip from x
  2.27.

**The filter gallery** (x -0.6 … 4.8, z -3.6 … -2.4, on the roof). Each filter's four plenum nozzles face +z at +3.85
on its front wall. From west to east they are:

- F-201A: air -0.4, backwash 0.15, waste 0.75, outlet 1.35
- F-201B: air 2.6, backwash 3.15, waste 3.75, outlet 4.35

W3 bolts the actuated valve straight onto each nozzle. Each line leaves its valve forward and climbs in its own z lane
to its header along x, so no line crosses another:

| Header | z | Elevation | Branches |
|---|---|---|---|
| Scour air | -3.64 | +5.6 | risers under it; fed at x 1.1 from the front |
| Backwash water | -3.35 | +5.3 | risers under it; fed at x 1.7 from above |
| Filtered water | -3.00 | +4.2 (FT-301's) | joined from behind through a 45-degree offset |
| Filter-to-waste | -2.90 | +4.75 | risers at z -3.35, then forward into the header's side |

The influent lines run above the headers:

- **A** runs at +7.45 at z -3.5 and drops at x 0.
- **B** runs at +6.6 at z -3.15 and drops at x 3.0.

**The filtered-water header beyond FT-301.** The header passes between W3's FTW weir box and F-201A. It then runs
along a corridor at x -1.0, which keeps west of the platform's corner legs (x -0.8 … -0.7). Behind F-201A it turns
east at z -6.6, and it enters the outlet weir box's east face from the east.

## Overflow and drain routes (R18)

Unfiltered water never passes through the clear-well's roof or walls. Every overflow, washwater and filter-to-waste
line falls to the **works drain channel**:

- W3's grated floor channel (ww.hall, `WW_HALL_DRAIN`) between the clear-well's back wall and the pipe rack, centre
  line z -9.2, x -17.5 … 8.0
- each drop ends 0.15–0.25 m above a galvanised tundish on the grating, an air break against back-siphonage

| Source | Level | Line | Route |
|---|---|---|---|
| T-101 overflow | +3.0 | 100-OF-102 | Out of T-101's back, north at +2.95 to the channel, down at x -15.0 |
| T-103 overflow | +8.25 | 150-OF-103 | Out of T-103's back shell, north over the roof's back strip, down the back wall at x -4.0 |
| F-201A/B overflow | +7.5 | 150-OF-307A/B | Out of each filter's back face at +7.3, down the back wall at x 1.4 and 4.4 |
| F-201A/B washwater (drain-down and wash) | trough lip +5.6, gullet outlet +5.0 | 250-BWW-306A/B | Through XV-214x on the back face (R1), north over the roof's back strip at +5.0, down the back wall at x 0.9 and 3.9 |
| Filter-to-waste | weir crest +5.2 | 150-WW-204A/B → 205 → 206 | Through XV-215x into the FTW weir box. From its outlet, west then north along x -2.385 at +3.85, down the back wall |
| T-301 overflow | +3.0 | 200-OF-302 | Through the back wall from compartment 1 at x -5.0, straight down |

The P-501 suctions run in W3's covered trench (`WW_HALL_TRENCH`, x 6.4 … 7.2, branches east to x 8.6 at z -6.6 and
-4.0) at -0.5 and rise to their pumps at x 7.6 inside the branches. They are drained at their low points.

## Inline items: gaps in the pipe

The pipe is not drawn between the two faces; the item fills the gap. Who draws each item:

- **Hand valves.** Gate, globe and swing check valves draw their bodies with their own flanges, bonnet, stem and
  handwheel.
- **Magmeters.** The instruments draw the meter body and its own two flanges.
- **Actuated valves.** W3 draws the wafer body, actuator and indicator. This file draws the flanges either side of the
  wafer and the studs through both.

| Item | Kind, DN | Run | Centre | Axis | Faces (gasket planes) |
|---|---|---|---|---|---|
| XV-101 | wafer butterfly (W3), DN100 | 100-RW-101 | [-17.2, 2.9, -6] | x | x -17.226 and -17.174 |
| HV-101A / B | gate, DN150 | 150-RW-103A / B | [-11.94, 0.25, -7.2 / -4.8] | x | x -12.045 and -11.835 |
| NRV-101A / B | swing check, DN100 | 100-RW-104A / B | [-10.4, 0.936, -7.2 / -4.8] | x | x -10.55 and -10.25 |
| HV-102A / B | gate, DN100 | 100-RW-104A / B | [-9.86, 0.936, -7.2 / -4.8] | x | x -9.955 and -9.765 |
| FT-101 | magmeter, DN100, 250 lay | 100-RW-105 | [-8.5, 1.7, -6] | y | y 1.575 and 1.825 |
| FT-301 | magmeter, DN150, 300 lay | 150-FW-203 | [0, 4.2, -3] | x | x -0.15 and 0.15 |
| HV-201 | gate, DN200 | 200-BW-301 | [5.2, 0.15, 0.65] | z | z 0.535 and 0.765 |
| NRV-203 | swing check, DN150 | 150-BW-302 | [4.77, 1.35, 2] | y | y 1.15 and 1.55 |
| HV-203 | globe (balancing), DN150 | 150-BW-302 | [4.77, 2.15, 2] | y | y 1.91 and 2.39 |
| FT-204 | magmeter, DN150, 300 lay | 150-BW-302 | [1.7, 4.3, 0.55] | y | y 4.15 and 4.45 |
| HV-501A / B | gate, DN150 | 150-DW-501A / B | [8.1, 0.517, -6.6 / -4] | x | x 7.995 and 8.205 |
| NRV-501A / B | swing check, DN150 | 150-DW-502A / B | [9.035, 1.4, -6.6 / -4] | y | y 1.2 and 1.6 |
| HV-502A / B | gate, DN150 | 150-DW-502A / B | [9.9, 2.05, -6.6 / -4] | x | x 9.795 and 10.005 |
| FT-502 | magmeter, DN150, 300 lay | 150-DW-503 | [14.2, 1, -5.6] | x | x 14.05 and 14.35 |
| HV-503 | gate, DN150 | 150-DW-503 | [17.5, 1, -5.6] | x | x 17.395 and 17.605 |

**The filter valves on their nozzles.** W3's on-nozzle rule (`WW_VALVES`) places each valve: the body's centre is the
nozzle's face plus half the wafer's length along the nozzle. The line starts on the far face.

| Valve | DN | Run | Body centre | Nozzle face → far face |
|---|---|---|---|---|
| XV-210A / B | 150 | 150-FL-201A / B | [0 / 3.0, 5.75, -3.822] | z -3.85 → -3.794 |
| XV-211A / B | 150 | 150-FW-202A / B | [1.35 / 4.35, 3.85, -3.822] | z -3.85 → -3.794 |
| XV-212A / B | 200 | 150-BW-303A / B | [0.15 / 3.15, 3.85, -3.82] | z -3.85 → -3.79 |
| XV-213A / B | 100 | 100-AS-305A / B | [-0.4 / 2.6, 3.85, -3.824] | z -3.85 → -3.798 |
| XV-214A / B | 250 | 250-BWW-306A / B | [0.9 / 3.9, 5.0, -6.184] | z -6.15 → -6.218 (R1's back face) |
| XV-215A / B | 150 | 150-WW-204A / B | [0.75 / 3.75, 3.85, -3.822] | z -3.85 → -3.794 |

Each valve's position bubble (ZSO-101, ZSC-2xx) hangs over the top of W3's indicator, at `item.top` in
`wwPipingPlan().items`.

## Tappings and anchors on the pipe surface

`wwPipingPlan().anchors`. The instrument's neck, nipple or thermowell starts on the pipe surface: the centreline point
plus OD/2 in the direction given.

| Anchor | Centreline point | Pipe OD (mm) | Surface | Instrument |
|---|---|---|---|---|
| TT101 | [-13.05, 0.25, -6] | 168.3 | top | TT-101 thermowell, DIN form B head |
| AIT101_TAP | [-12.8, 0.25, -6] | 168.3 | side, +z | AIT-101 sample line, needle valve |
| PI101A / PI101B | [-10.68, 0.936, -7.2 / -4.8] | 114.3 | top | local gauges, between the discharge elbow and NRV-101x |
| PT101 | [-8.95, 0.936, -6] | 114.3 | top | PT-101, two-valve manifold |
| FT101 | [-8.5, 1.7, -6] | DN100 | inline, axis y | FT-101 magmeter |
| FT102 | [-13.11, 1.65, 4.2] | d20 | inline, axis y | FT-102 oval-gear meter |
| AIT203A_TAP / B_TAP | [1.35 / 4.35, 3.85, -3.69] | 168.3 | side, +x | AIT-203x sample line, just past XV-211x (P12) |
| FT301 | [0, 4.2, -3] | DN150 | inline, axis x | FT-301 magmeter |
| FT204 | [1.7, 4.3, 0.55] | DN150 | inline, axis y | FT-204 magmeter |
| PI203 | [4.77, 0.794, 2] | 130 (the increaser) | front | PI-203, on an elbow neck |
| PT205 | [-2.0, 3.0, 0.6] | 114.3 | front | PT-205 on the air riser |
| PI204 | [-2.0, 3.35, 0.6] | 114.3 | front | PI-204 |
| PI501A / PI501B | [9.035, 1.006, -6.6 / -4] | 168.3 | front | local gauges, under NRV-501x |
| PT501 | [12.6, 1, -5.6] | 168.3 | top | PT-501 |
| AIT402_TAP | [13, 1, -5.6] | 168.3 | side, +z | AIT-402/403 sample line to the panel at (13, 0, -2) |
| FT502 | [14.2, 1, -5.6] | DN150 | inline, axis x | FT-502 magmeter |

**The dosing points.**

- **MX-102's quill.** W3 draws the boss at +2.62 behind the mixer. The alum line comes into it from the back (-z).
- **The hypochlorite quill.** W4 draws it on the outlet weir box's top at (-1.35, +5.68, -7.0), where the drop into
  compartment 1 mixes it (§3.6).

## Instruments

`wwInstruments.js` draws one body per field instrument. It gives each an engraved ISA-5.1 plate and a tag bubble:

- **The value line.** The live value with its units, as the PLC reads it through `ctx.readPlcInput`. A test's signal
  fault or a held force shows. While no controller scans, the line shows `tx` and the switch states the physics' view
  implies.
- **The I/O line.** The PLC and the I/O point, from contract §6.2 and §6.3, which `WW_IO` copies from `wwTags.json`.
- **Bad quality.** A transmitter whose `<TAG>_Q` the PLC reads false shows `BAD` after its value, and its bubble's rim
  lights red.

**The red rim.** The lit rim is `[0.42, 0, 0]`, with no green or blue, at roughness 0.85.

- **Why.** The renderer paints a lit lamp's colour as both its albedo and its emission (`rigLamps.ts`). WTP-B's
  `[1, 0.02, 0.02]` under the hall lights went past full scale, and tone mapping turned it salmon.
- **Proof.** A screenshot of a forced BAD bubble is in `/tmp/ww/w4/` (see the report).

**The promo toggle.** `showInstrumentTags` (default on) hides every bubble and the legend. The plates stay.

**On W3's stubs.** These instruments stand on W3's tapping stubs, read through `wwNozzle`:

| Instrument | Stub |
|---|---|
| LT-101 | `T101_LT` |
| LSHH-101 | `T101_LS`, turned to its bearing |
| LT-102 | `T102_LT` |
| LT-301, LSHH-301, LSLL-301 | `T301_LT`, `_LSHH`, `_LSLL` |
| LT-401 | `T401_LT` |
| DPT-202A/B | `F201x_DP_HI` and `_LO`, on a roof stand between them |
| PT-206 | `B204_INLET` |

**Per-machine bubbles.** Each machine with condition monitoring has three:

| Bubble | Shows | Source |
|---|---|---|
| VT | velocity RMS and HF acceleration | the DE bearing's accelerometer |
| TT | the bearing housing's temperature | its PT100 |
| IT | the motor current, with the drive's run and fault contacts where it has them | the VFD over PROFINET, or the MCC's current transformer |

That covers P-101A/B, P-203, P-501A/B and B-204. M-103 has VT-103 (velocity and the 200–280 Hz gear-mesh band) and
IT-103. The pumps' seats come from each pump's discharge flange, scaled with W3's model (R5).

**One body, two contacts.** LSHH-301 and LSLL-301 are one body each, wired to PLC-03 and hardwired to PLC-01 and PLC-02
(§3.6), so each bubble lists both points.

**The valves' position switches.** ZSO-101 and ZSC-210 … 215A/B are in the indicators W3 draws on the actuators, which
W3 turns from `view.valves`. Their bubbles hang over the indicators. W4 draws no second switch box and drives no
indicator joint.

**Local gauges.** PI-101A/B, PI-203, PI-204 and PI-501A/B are 100 mm gauges drawn in code, with no asset. Their spans
are 2.5, 1.6, 1.0 and 10 bar, with a red band and numbered scales. Their needles are driven from `tx` and `view`
(`wwGaugePressures`):

- **PI-101x.** A running pump reads the header (PT-101). A stopped one, held off the header by its NRV, reads T-101's
  static head.
- **PI-501x.** A running pump reads PT-501, less the gauge's height above the main. A stopped one reads the clear-well's
  head.
- **PI-203.** P-203's curve, H = 10.0 - 3.0·10⁻⁴ Q² (§3.4), at the FT-204 flow, over the clear-well level.
- **PI-204.** PT-205 while B-204 runs.

**Legend.** A legend board by the main walkway, at (-7.2, +1.5, 8.6), lists the bubble colours.

## Nozzles

`wwNozzle(name)` takes the layout's `WW_NOZZLES` entry first, then `WW_PROVISIONAL_NOZZLES`. The provisional table is a
copy of W3's published nozzles (branch `ww-w3-visuals`), so this branch builds and tests as the merged works will. Three
entries differ. They are listed in `WW_REQUESTED_NOZZLES` and asked for in `docs/wtp3/requests/W4.md`:

| Nozzle | W3 publishes | W4 asks for | Why |
|---|---|---|---|
| `F201A_DRAIN` / `F201B_DRAIN` | front face, [-0.45 / 2.55, 5.2, -3.85] | back face, [0.9 / 3.9, 5.0, -6.15], -z | From the front face, no gravity route to the drain clears the 5.8 m roof-walkway headroom and stays out of the clear-well. West, the FTW box and T-103 block it; east, the stair does (R1). |
| `FTW_WEIR_BOX_IN` | [-1.05, 4.2, -2.9] | [-1.05, 4.75, -2.9] | At +4.2, the filter-to-waste header shares FT-301's +4.2 with the filtered-water header 0.1 m away. There it cannot pass the other header on its way to the box (R2). |

**Until W3 moves them.** With W3's published values, the plan still builds: the lines follow the nozzles. But the
tests fail on exactly these lines, by design:

- 250-BWW-306A/B pass through their filters.
- 150-WW-205 steps diagonally.

## Reuse of WTP-B (contract §11.3)

Nothing is imported from WTP-B's `wtpPiping.js` or `wtpInstruments.js`, for three reasons:

- `wtpPiping.js` keeps its generic drawing helpers private inside its closure, among them `legs`, `arcPoints`, the
  flange and joint drawing, the U-bolt and the stands.
- Its exported `PIPE_DN` stops at DN100.
- `wtpInstruments.js` imports `WTP`, a plant constant, and its exports read WTP-B's layout.

The helpers were therefore adapted into `wwPiping.js`'s and `wwInstruments.js`'s closures with sizes as arguments.
`legs` gained 45-degree elbows. WTP-B's files are unchanged.

## Deviations from contract §9.2

The deviations, with their reasons, are listed in `docs/wtp3/requests/W4.md` (R6):

- FT-101 at +1.7 and PT-101 on the header
- the rising main into T-103's base at +3.85
- P-203's riser at x 1.7
- XV-210A/B and XV-214A/B on their filter nozzles
- the alum line on its own posts, not the rack
- the two lines sized by W3's nozzles (Sizing)
