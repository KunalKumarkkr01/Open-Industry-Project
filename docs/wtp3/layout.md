# WTP-3 layout: the equipment, the hall and the cabinets (W3)

This is the visuals workstream's record (contract §9, §11.2 W3). The positions themselves are in
`examples/projects/water-works/parts/_shared/wwLayout.js`; this file says how the equipment is drawn round them, who
draws what where two workstreams meet, the names the rig gives the step code, and every nozzle that has moved.

## Who draws what (W3 and W4)

| Item | W3 (wwEquipment.js, wwHall.js, wwCabinets.js) | W4 (wwPiping.js, wwInstruments.js) |
|---|---|---|
| Vessel and pump nozzles (`WW_NOZZLES`) | the stub out of the shell, or the pump's own flange (the downloaded model's) | every flange bolted to a nozzle, and the pipe from it |
| Actuated valves XV-101, XV-210…215A/B (`WW_VALVES`) | the wafer body, the pneumatic actuator, its solenoid and the turning position indicator on top, driven from `view.valves` | the two flanges the wafer is clamped between, and the pipe on both sides |
| Hand valves, check valves, reducers, strainers, gauges, line markers | | all of them |
| MX-102 static mixer | the flanged mixer spool between `MX102_INLET` and `MX102_OUTLET`, and its dosing-quill boss | the riser to and from its flanges, the dosing line to the quill |
| B-204's inlet filter-silencer | drawn on the hood's west face, ending at `B204_INLET` | PT-206's tapping there, if wanted |
| Instruments | the tapping stubs `*_LT`, `*_LS`, `*_DP_*`, `*_SAMPLE` | the instruments on them, and every other instrument |
| The P-501 suction trench (x 6.4 … 7.2) | the chequer-plate cover flush with the floor (ww.hall) | the pipes in it, below y 0 |
| Pipe rack (z -11, x -18 … 18) | the steel: posts every 6 m, the pipe tier at +4.5 (top of steel), the cable ladders at +3.2 / +3.6 | the pipes on the +4.5 tier |
| Building wall penetrations | | the sleeve and puddle flange at `HALL_RAW_IN` and `HALL_MAIN_OUT` |

Where W4's lines end that W3 does not draw:

- **The works drain** (ww.hall): a grated channel in the floor along z -9.2, x -17.5 … 8.0, between the clear-well's
  back wall and the rack (`WW_HALL_DRAIN` in wwHall.js). The overflows (T-101, T-103, the filters, T-301) and the
  washwater and filter-to-waste lines can drop into it.
- **The P-501 suction trench** (ww.hall, `WW_HALL_TRENCH`): x 6.4 … 7.2 from z -6.95 to -0.1, with a branch east to
  x 8.6 at z -6.6 and at z -4.0 toward each pump. The covers are flush with the floor; the pipes run under them.
- **The pipe rack** (ww.hall): T-posts at x -18, -12 … 18 on z -11, the pipe tier's two beams 0.55 m either side of
  z -11 with their top at +4.5 - 0.2 (the cross arms' top is +4.5); the cable ladders on the north side at +3.2 and
  +3.6, centred z -11.53.

## The equipment as drawn

| Item | As drawn (wwEquipment.js) |
|---|---|
| T-101 | Welded steel, light grey, Ø 3.0 inside, 3.2 tall on a concrete ring beam; a 0.15 m cone roof with a manway, a vent and a part-ring of handrail at the caged ladder's head (west-front quarter); a shell manway; a 0.5 m sight window up its front with a 0-100 % scale (0 to the 3.0 overflow) |
| P-101A/B, P-203, P-501A/B | The downloaded pump set at `WW_PUMP_SETS`' scale on a concrete plinth of the §9.2 footprint; a coupling that turns under a see-through orange guard; a local control station (start, stop, lockable stop, the run lamp) on a post at the motor end, front side |
| MX-102 | A DN100 stainless spool, y 2.5 … 3.4 on the riser at (-8.5, -6.0), six element bands, the quill's boss and ball valve facing the rack |
| T-102, P-102 | A 1000 l IBC (steel pallet, galvanised cage, natural bottle showing the level) in a coated concrete bund 3.0 × 2.5 × 0.6; P-102 on a shelf on a white PP board on the bund's east wall, a calibration column beside it |
| T-301 | Reinforced concrete 12.6 × 8.6, roof slab +3.25 … +3.6 with an upstand kerb and a guard rail round its edge; the four baffle walls (0.2 m, floor to roof) with 1.2 m openings at alternate ends (east, west, east, west from the back), so the water snakes from pass 1 to the sump; **five sight windows through the west wall**, one per pass, 1.0 × 2.6 m, each with a scale: looking in, a pass shows as a 12 m corridor of water between two baffles. Roof hatches over passes 1 and 3 and the sump, two vents, the walkway painted green |
| T-103, M-103 | Welded steel, Ø 3.0, 4.8 tall, open top with a bridge (two channels, chequer-plate deck, rails) carrying the drive (gearbox, motor, fan cowl about +9.3) and its local station; the reel (shaft, two arms, four blades 0.15 × 3.6 m at the 1.1 m tip and 0.55 m inner radius) turns on `M103Reel` at its true speed; a sight window and scale; the outlet launder behind the +8.1 weir; a caged ladder from the roof to the bridge. The monorail: a yellow I-beam at +10.8, x -7.8 … -3.7, end stops, two hangers to the roof steel, the chain hoist parked over the drive |
| Splitter box | Steel, 1.0 × 2.0 × 1.0 on four braced legs from the roof; the two weir plates at +7.7 behind its east outlet chambers |
| Weir boxes | Steel, open, with grating covers; their weir plates at +5.2 |
| F-201A/B | Steel boxes 2.5 × 2.0 × 4.2, pale blue, with a top girder and a mid girder, back stiffeners; a 0.7 m sight window up each front (4.02 … 7.45) showing the nozzle floor, gravel, sand, water, troughs and bubbles; the gullet (0.4 m) at the west end, two troughs along x (lip +5.6, 0.35 deep); the air header over the nozzle floor; an internal overflow box (crest +7.5) on the back wall |
| Filter platform | Grating strips over the filter walls at +7.8 (front, back, west end, between the filters, the east end), open wells over the filters with rails round them, a rail round the edge, legs to the roof |
| B-204 | An acoustic hood 1.8 × 1.3 × 1.6 on a base frame, louvres, double doors, the inlet filter-silencer on its west face, a cooling fan turning under a grille on the roof, the discharge stub, a local station |
| T-401, P-401A/B | The downloaded HDPE tank (scale 1.22) on a base in a coated bund 2.5 × 2.0 × 0.3; both pumps on shelves on a board on the bund's west wall |
| Actuated valves | Blue wafer butterfly bodies, a stainless stem, a galvanised rack-and-pinion actuator with black end caps and a solenoid, the yellow position dome with a black bar on top (turns 90 degrees as the valve strokes) |

### The stairs (a detail of §9.2)

- **Floor to roof** (§9.2 `STAIR_TO_ROOF`): one flight up x 6.8 … 8.0 from z +4.0 (floor) to z -0.955 (+3.6), 36
  degrees, then a landing x 6.35 … 8.05, z -2.2 … -0.955 across the trench to the roof walkway's east end. One landing
  post stands at x 7.25, clear of the trench.
- **Roof to filter platform** (R13, "W3 details it"): two flights of 2.1 m at 38 degrees and a landing at +5.7 cannot
  both fit in x 4.9 … 6.0 (each flight runs 2.69 m, and the platform's front edge is 3.1 m from the walkway's south
  edge). So the first flight runs **east** along the roof's front strip (z -1.0 … 0.0, x 2.27 … 4.96), the landing is
  x 4.96 … 5.96, z -1.0 … 0.0, and the second flight runs **north** in x 4.96 … 5.96 up to the platform's front edge
  at z -3.7 (its east end). Headroom over the walkway's east end under the landing and the second flight's foot is
  1.9 … 2.8 m.
  - The flight narrows the walkway to 1.2 m over x 2.27 … 4.96.
  - **For W4**: P-203's riser (x 4.6) and anything else crossing the roof's front edge there must pass over the first
    flight (its handrail top is +6.4 at x 4.6) or cross west of x 2.2.

## Rig names (ww.plant)

The step sets only these; `src/core/wwVisuals.test.ts` checks that every name the drive sets is declared.

| Joint or lamp | Unit | From `view` (§11.4) |
|---|---|---|
| `T101Level`, `T102Level`, `T103Level`, `T401Level` | m of water over the vessel's floor | `levelsM.<V>` |
| `F201ALevel`, `F201BLevel` | m of water over the sand (+5.0) | `levelsM.F201x` - 1.4 |
| `T301Level` | m over the floor, 0 while the level is in the sump | `max(0, levelsM.T301)` |
| `<V>Level<i>` | followers (mimic) of the stacked columns | none: set by the host |
| `P101AImpeller`, `P101BImpeller`, `P203Impeller`, `P501AImpeller`, `P501BImpeller` | rad, the coupling | `speeds.<M>`, shown at 3 rev/s at full speed |
| `P102Impeller`, `P401AImpeller`, `P401BImpeller`, `B204Impeller` | rad, the motor or cooling fan | `speeds.<M>`, as above |
| `M103Reel` | rad, the paddle reel | `speeds.M103` × 7.8 rpm (true speed) |
| `XV101Ind`, `XV210AInd` … `XV215BInd` | rad, 0 shut … pi/2 open | `valves.<XV>` |
| `F201ABubbles1..3`, `F201BBubbles1..3` | m, a bead layer over the sand | `airScour.F201x` > 0.05: rising in turn, 1.6 s a rise |
| `F201AFoam`, `F201BFoam` (joint) | m, the churned layer on the water | the water depth, bobbing while churned |
| lamps `P101ARun` … `P501BRun`, `P102Run`, `M103Run`, `B204Run`, `P401ARun`, `P401BRun` | on/off | `running.<M>` |
| lamps `F201AFoam`, `F201BFoam` | on while the surface churns | `airScour.F201x` or `backwashing.F201x` > 0.05 |

## The hall (ww.hall)

- **Lights.** The building hangs a 2.6 m lamp strip and a 1.6 m fan in every 10 m cell (at the cell's x + 4.8 and
  x + 3.2, near its z + 5.1 and z + 7.4, moved to the nearest purlin); they cannot be switched off. The hall adds 13
  LED high-bays (`WW_HALL_HIGH_BAYS`) 1.6 m under the purlins: over the cabinet aisle, the process areas and the
  walkway, each 1.2 m or more clear of a building fixture and none in the monorail's hoist path. They follow the
  part's `lightsOn` param.
- **Floor.** The main walkway z 9 … 13.9 and the cabinet aisle in green between yellow lines; keep-clear hatching in
  front of each line-up, at every door and under the monorail's drop zone; loading zones inside both dock doors; a
  yellow line round each chemical area.
- **Safety.** An emergency shower and eyewash by each bund; six extinguishers on stands (CO2 at the cabinets, foam
  elsewhere); hazard boards at both bunds; first aid, PPE and fire-exit boards at the doors; a life ring at the filter
  platform; double-sided area boards (a 0.36 m line, the stage number in a green square) hung on drop rods from a
  strut on the purlins, clear of the building's fixtures and the high-bays (`wwHallAreaSignRods`, tested); ear
  protection and confined-space signs on the clear-well's front wall.
- **Props.** A spare-parts rack against the east wall, a tool cabinet against the clear-well's front wall between B-204
  and P-203, and a washdown hose reel on the rack post at x -6 over the works drain.
- **Cabling** (ww.plant, wwEquipment.js `wwEqDrawCabling`). Branch cable ladders off the rack's +3.6 power ladder to the
  P-101 and P-501 pairs on stanchions behind the local stations, a conduit down each stanchion into the station, a
  flexible conduit from the station to the motor's terminal box, and an instrument junction box with its cable to the
  DE bearing's sensors. P-203 and B-204 are fed from floor ducts. The valve actuators are a modelled GLB
  (`scripts/wtp/blender/ww_actuator.py`, link `<XV>Actuator`).

## Cabinets (ww.hall, wwCabinets.js)

| Line-up | Sections, left to right (x) |
|---|---|
| CP-01, x -17.0 … -12.0 | PLC-01 1.2 (HMI-01; link12 inside), VFD-101A 0.6, VFD-101B 0.6, VFD-103 0.6, MCC-01 2.0 |
| CP-02, x 0.5 … 4.5 | PLC-02 1.2 (HMI-02), MCC-02 2.8 (P-203 and B-204 DOL starters) |
| CP-03, x 12.0 … 16.0 | PLC-03 1.2 (HMI-03; link13 and link23 inside), VFD-501A 0.8, VFD-501B 0.8, MCC-03 1.2 (P-401A/B feeders) |

RIO-01 and RIO-03 hang on the rack posts at x -12 and 12 (front face at z -10.6); RIO-02 stands on its own post on the
roof by the gallery's east end (front face at (4.9, 5.0, -2.4)).

### What the hall reads

Lamps and VFD keypads (PLC outputs, `ctx.readTag` / `ctx.readNumber`):

- `ALM_ANY`, `PLC02::ALM_ANY`, `PLC03::ALM_ANY` (each PLC's FAULT lamp); each PLC's `ALM_LINK..` pair (LINKS lamp)
- `P101A_RUN`, `P101B_RUN`, `M103_RUN`, `PLC03::P501A_RUN`, `PLC03::P501B_RUN` and their `_SPEED_SP` and
  `ALM_<M>_TRIP` (VFD lamps and keypads)
- `P102_RUN`, `ALM_P102_TRIP`, `PLC02::P203_RUN`, `PLC02::B204_RUN`, `PLC02::ALM_P203_TRIP`, `PLC02::ALM_B204_TRIP`,
  `PLC03::P401A_RUN`, `PLC03::P401B_RUN`, `PLC03::ALM_P401A_TRIP`, `PLC03::ALM_P401B_TRIP` (MCC lamps)
- the field-device alarms behind each remote I/O box's FAULT lamp (`WW_CAB_RIO_FAULTS`)

HMIs (refreshed once a sim second):

- **What each PLC reads** (`ctx.readPlcInput`, faults and forces included; `--` until a PLC scans): `LT101`,
  `AIT101`, `TT101`, `FT101`, `PT101`, `P101A_CUR`, `P101B_CUR`, `FT102`, `LT102`, `M103_CUR`;
  `PLC02::LT201A/B`, `PLC02::DPT202A/B`, `PLC02::AIT203A/B`, `PLC02::FT204`, `PLC02::PT205`, `PLC02::PT206`;
  `PLC03::LT301`, `PLC03::FT301`, `PLC03::AIT401`, `PLC03::AIT402`, `PLC03::AIT403`, `PLC03::LT401`, `PLC03::PT501`,
  `PLC03::FT502`, `PLC03::P501A_CUR`, `PLC03::P501B_CUR`. A PLC's RUN lamp is lit while it has read its first
  transmitter.
- **PLC outputs**: `XV101_OPEN`, the pumps' `_RUN` and `_SPEED_SP`, `FLOW_SP`, `PLC02::BW_STEP_A/B`, the twelve
  `PLC02::XV2nnx_OPEN`, `PLC02::FILTER_LIMITING`, `PLC03::CL_IN_SP`, and every alarm of each PLC (`WW_CAB_PLCS`, checked
  against wwTags.json): the count and the first two standing.

This is a deviation from §11.4 "Hall ↔ control" (which allows PLC outputs only): `ctx.readPlcInput` came after the
contract. It reads, never writes, and changes no physics or tag (requests/W3.md R-W3-3).

## Nozzle moves

A nozzle that moves after it was published is listed here, old and new, so the piping can follow it.

| Nozzle | Old | New | Why | Commit |
|---|---|---|---|---|
| `T101_INLET` | [-16.5, 2.9, -6.0] (W0, on the shell) | [-16.71, 2.9, -6.0] | a 0.2 m stub out of the 1.51 m outer shell, so the flange clears the shell | `bbbaeac` |
| `T101_OUTLET` | [-13.5, 0.25, -6.0] (W0, on the shell) | [-13.29, 0.25, -6.0] | as above | `bbbaeac` |
| `P101A/B_SUCTION`, `_DISCHARGE` | [-11.1052, 0.4917, z] DN150, [-10.9833, 0.7675, z] DN80 | [-10.9931, 0.4377, z] DN100, [-10.8938, 0.6624, z] DN50 | pump model scale 1.35 → 1.1 so the suction flange is the DN100 §3.2 asks for | `04d6caa` |
| `P203_SUCTION`, `_DISCHARGE` | [4.55, 0.5133, 2.0] DN150, [4.6809, 0.8096, 2.0] DN100 | [4.662, 0.4593, 2.0] DN125, [4.7704, 0.7045, 2.0] DN65 | scale 1.45 → 1.2 (a 4 kW set) | as above |
| `P501A/B_SUCTION`, `_DISCHARGE` | [8.7827, 0.5958, z] DN200, [8.9272, 0.9226, z] DN100 | [8.9172, 0.5309, z] DN125, [9.0346, 0.7965, z] DN65 | scale 1.6 → 1.3 (a 15 kW 2-pole set) | as above |
| `T301_LT`, `T301_LSHH`, `T301_LSLL` | [2.0 / 2.6 / 3.2, 3.75, -0.25] | [-4.4 / -3.8 / -3.2, 3.75, -0.25] | the first flight of the stair to the filter platform runs over x 2.27 … 4.96 on the roof's front strip | `b7a5eba` |

The DN of a pump nozzle is the flange the downloaded model carries at that scale; piping reduces or increases to the
line size next to it.
