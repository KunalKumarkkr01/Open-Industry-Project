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

## Nozzle moves

A nozzle that moves after it was published is listed here, old and new, so the piping can follow it.

| Nozzle | Old | New | Why | Commit |
|---|---|---|---|---|
| `T101_INLET` | [-16.5, 2.9, -6.0] (W0, on the shell) | [-16.71, 2.9, -6.0] | a 0.2 m stub out of the 1.51 m outer shell, so the flange clears the shell | W3, first nozzle commit |
| `T101_OUTLET` | [-13.5, 0.25, -6.0] (W0, on the shell) | [-13.29, 0.25, -6.0] | as above | W3, first nozzle commit |
| `P101A/B_SUCTION`, `_DISCHARGE` | [-11.1052, 0.4917, z] DN150, [-10.9833, 0.7675, z] DN80 | [-10.9931, 0.4377, z] DN100, [-10.8938, 0.6624, z] DN50 | pump model scale 1.35 → 1.1 so the suction flange is the DN100 §3.2 asks for | W3, second nozzle commit (`bbbaeac` → next) |
| `P203_SUCTION`, `_DISCHARGE` | [4.55, 0.5133, 2.0] DN150, [4.6809, 0.8096, 2.0] DN100 | [4.662, 0.4593, 2.0] DN125, [4.7704, 0.7045, 2.0] DN65 | scale 1.45 → 1.2 (a 4 kW set) | as above |
| `P501A/B_SUCTION`, `_DISCHARGE` | [8.7827, 0.5958, z] DN200, [8.9272, 0.9226, z] DN100 | [8.9172, 0.5309, z] DN125, [9.0346, 0.7965, z] DN65 | scale 1.6 → 1.3 (a 15 kW 2-pole set) | as above |
| `T301_LT`, `T301_LSHH`, `T301_LSLL` | [2.0 / 2.6 / 3.2, 3.75, -0.25] | [-4.4 / -3.8 / -3.2, 3.75, -0.25] | the first flight of the stair to the filter platform runs over x 2.27 … 4.96 on the roof's front strip | W3, third nozzle commit |

The DN of a pump nozzle is the flange the downloaded model carries at that scale; piping reduces or increases to the
line size next to it.
