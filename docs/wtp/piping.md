# WTP-B pipework: the interface for the instruments

The pipework is drawn by `examples/projects/water-treatment/parts/_shared/wtpPiping.js`. This page lists every
place where an instrument or an inline item sits in or on a pipe, so the instrument code (`wtpInstruments.js`) can
seat its pieces without reading the pipe code. Part-local metres, +X downstream, +Y up, +Z the front. "Face" means
the gasket plane: the instrument's own flange face. The pipe side always draws its own flange, gasket and the
studs and nuts through both flanges unless a row says otherwise.

`src/core/wtpPiping.test.ts` checks the rows below against the drawn runs, so if a run moves this page has to move
with it.

## Line list

| Line | Service | DN / OD | Material, colour | From → to |
|---|---|---|---|---|
| 50-RW-101 | Raw water in | DN50 / 60.3 | painted carbon steel, green (RAL 6010) | floor sleeve → XV-101 → T-101 top inlet |
| 50-RW-102 | P-101 suction | DN50 / 60.3 | painted carbon steel, green | T-101 outlet → HV-101 → TT-101 → eccentric reducer → P-101 |
| 50-RW-103 | P-101 discharge | DN50 / 60.3 | painted carbon steel, green | P-101 → HV-102 → PT-101 → FT-101 → F-201 inlet |
| 50-FW-201 | Filtered water | DN50 / 60.3 | painted carbon steel, blue (RAL 5012) | F-201 outlet → tee → XV-201 → AIT-201 tap → T-301 inlet |
| 50-WW-202 | Filter to waste | DN50 / 60.3 | painted carbon steel, grey (RAL 7037) | tee on 50-FW-201 → XV-202 → tundish |
| 80-BW-301 | Backwash suction | DN80 / 88.9 | painted carbon steel, blue | T-301 → HV-203 → eccentric reducer → P-202 |
| 80-BW-302 | Backwash supply | DN80 / 88.9 | painted carbon steel, blue | P-202 → HV-202 → F-201 underdrain |
| 80-BWW-303 | Backwash waste | DN80 / 88.9 | painted carbon steel, brown (RAL 8001) | F-201 top → tundish |
| 50-DW-401 | Treated water out | DN50 / 60.3 | painted carbon steel, blue | T-301 → HV-301 → AIT-301 tap → floor sleeve |
| 80-OF-102 | T-101 overflow | DN80 / 88.9 | painted carbon steel, grey | T-101 → floor gully |
| 80-OF-302 | T-301 overflow | DN80 / 88.9 | painted carbon steel, grey | T-301 → floor gully |
| 15-HY-501 | Hypochlorite suction | d20 (DN15) | PVC-U, yellow-orange | T-302 lance → P-302 suction valve |
| 15-HY-502 | Hypochlorite dosing | d20 (DN15) | PVC-U, yellow-orange | P-302 discharge valve → T-301 roof injection quill |

Flanges are EN 1092-1 PN16 weld-neck: DN50 165 mm OD, 4 × M16 on a 125 mm PCD; DN80 200 mm OD, 8 × M16 on a
160 mm PCD; DN40 150 mm OD, 4 × M16 on 110 mm. Each flange is 20 mm thick including its 2 mm raised face, with a
2 mm gasket between the raised faces. Elbows are long-radius (1.5 D): 76 mm centre radius on DN50, 114 mm on DN80.
The PVC-U lines have socket elbows and unions, not flanges.

## Inline items: gaps in the pipe

The pipe is not drawn between the two faces; the item fills the gap.

| Item | Centre | Run axis, flow | Faces (gasket planes) | Who draws the flanges at the faces |
|---|---|---|---|---|
| FT-101 magmeter | [-2.05, 1.15, 0] | X, flow +X | x = -2.17 and x = -1.93 (240 mm face to face, as today) | Instruments: the meter body and its own two flanges, x ∈ [-2.19, -2.17] and [-1.93, -1.91] (radius 0.0825). Pipes: the mating pipe flanges x ∈ [-2.192, -2.172] and [-1.928, -1.908], the gaskets, and the 4 studs through both flanges at each end |
| XV-101 wafer butterfly | [-5.775, 0.4, 0] | X, flow +X | ±0.025 from centre (the wafer body, 50 mm) | Instruments: `xv()` keeps drawing both line flanges at ±0.025…±0.045 (radius 0.0825). Pipes: the pipe up to ±0.045 and the 4 long studs and nuts through both flanges and the wafer. Pipes draws no flange here, so there are no doubled flanges and none missing |
| XV-201 wafer butterfly | [0.05, 0.82, 0] | X, flow +X | ±0.025 | as XV-101 |
| XV-202 wafer butterfly | [-0.25, 0.82, 0.42] | Z, flow +Z | ±0.025 | as XV-101 |
| HV-101 gate valve (rig link `hv101`) | starts at x = -3.803 (bolted straight to the T-101 outlet nozzle), runs +X, 0.311 long | X | x = -3.803 and -3.492, y = 0.4143 | Pipes |
| HV-102 (`hv102`) | P-101 riser, x = -2.958, from y = 0.724 up, 0.311 long | Y | y = 0.724 and 1.035 | Pipes |
| HV-202 (`hv202`) | P-202 riser, x = 0.844, z = 1.35, from y = 0.797 up, now scale 1.21 (DN80, was 1.12), 0.376 long | Y | y = 0.797 and 1.173 | Pipes |
| HV-203 (`hv203`) | backwash suction, y = 0.4527, z = 1.35, x from 1.562 to 1.186 (scale 1.21) | X | x = 1.186 and 1.562 | Pipes |
| HV-301 (`hv301`) | demand, y = 0.4, x from 5.655 to 5.966 | X | as today | Pipes |

## Tappings and anchors on the pipe surface

The instrument's neck, nipple or thermowell starts on the pipe surface: the centreline point below plus the OD/2
in the direction given.

| Anchor | Centreline point | Pipe OD | Surface | Note |
|---|---|---|---|---|
| PT-101 tapping | [-2.838, 1.15, 0] | 60.3 | top, y = 1.1802 | straight pipe from x = -2.882 (elbow end) to -2.192 (FT-101 flange) |
| TT-101 thermowell | [-3.275, 0.4143, 0] | 60.3 | top, y = 0.4445 | the suction line is now 14.3 mm higher than the pump shaft (0.4): the eccentric reducer at P-101 keeps its flat side up, so the line's top runs level into the pump flange. The thermowell neck that starts at y = 0.4302 today still meets the pipe (it starts inside it) |
| PI-201 neck | [-1.6, 1.95, 0] | 60.3 | top, y = 1.9802 | unchanged |
| PI-203 neck | [-0.42, 0.82, 0] | 60.3 | top, y = 0.8502 | unchanged |
| AIT-201 sample tap | [0.45, 0.82, 0] | 60.3 | top, y = 0.8502 | unchanged |
| AIT-301 sample tap | [6.285, 0.4, 0] | 60.3 | top, y = 0.4302 | unchanged |
| PI-101 riser tapping | [-2.958, 0.674, 0] | on the DN40 × DN50 concentric increaser (y 0.624 → 0.700), radius 0.028 there | -X side | pump-local `RISER_TAP`, unchanged |
| PI-202 riser tapping | [0.844, 0.741, 1.35] | on the DN50 × DN80 concentric increaser (y 0.687 → 0.777), radius 0.039 there | +X side | pump-local `RISER_TAP` × 1.1, turned with the pump, unchanged |
| DPT-201 impulse lines | end on the F-201 shell | – | – | not on a pipe |

## Pump connections (drawn by the pipe code, moved out of `centrifugalPump()`)

- P-101 suction: a flange matched to the pump's own (216 mm OD, 8 × M16), then a DN80 × DN50 eccentric reducer
  110 mm long, flat side up, to the line at y = 0.4143.
- P-202 suction: the same at 1.1 scale, DN100 × DN80, line at y = 0.4527.
- P-101 / P-202 discharge: a flange matched to the pump's (142 / 156 mm OD), then a concentric increaser to the
  line size (DN40 × DN50, DN50 × DN80).

The gauge tapping nipples and P-101's accelerometer stay in `centrifugalPump()` (instruments).

## Changes to shared layout in `wtpVisuals.js`

- `BW_R` is DN80 (44.45 mm), was DN65.
- `N.t101Out` y = 0.4143 and `N.t301BwOut` y = 0.4527 (the eccentric reducers' rise).
- `nozzle()` draws only the stub; the pipe code draws both flanges, the gasket and the bolts at every nozzle.
- The overflows (T-101, T-301) and the hypochlorite tubing are drawn by the pipe code.

## Walkways

[Assumed: the walkways are the strip in front of the train (z > 1.6, in front of P-202 and the backwash suction),
the aisle behind the train (z < -0.5, round LCP-01) and the gap between T-301 and the hypochlorite skid.] No pipe
crosses them below 2.1 m. The hypochlorite dosing line crosses the T-301/skid gap at 2.2 m.

## Known compromises

- T-301's backwash suction nozzle (layout, not pipework) comes out of the clear-well's front at x = 3.353, inside
  the sight window's span, and only 0.15 m behind the line at z = 1.35. The pipe side there is a slip-on flange and
  a 0.095 m elbow instead of a weld neck and a 1.5 D elbow.
- The pump discharges have no non-return valve: the risers have no room between the pump flange and the gate valve,
  and the contract has no tag for one.

## Merging with the instrument branch

- `RUNS`, `BEND` and `piping()` are gone from `wtpVisuals.js`. `XV101_AT` no longer reads `RUNS.rawIn`; it is
  `[N.t101In[0] - 0.8, 0.4, 0]`, the same [-5.775, 0.4, 0] as before. `FLANGE_R`, `PIPE_R`, `circle` and `bendPath`
  stay in `wtpVisuals.js` for the instrument code.
- The part's modules are joined into one scope when it is built. Everything private in `wtpPiping.js` is inside one
  closure; its only top-level names are `WTP_PIPING`, `PIPE_DN`, `NOZZLE_FACE`, `PIPING_MATERIALS`,
  `eccentricRise`, `pipingPlan`, `pipingGeometry` and `pipingLinks`. Its label links are `lblLine1` to `lblLine16`.
- Expected textual conflicts, all additive on both sides: the import block, the layout export after `LCP_BACK`
  (`HAND_VALVES` and `PIPE_LAYOUT` here, `INSTRUMENT_SITE` there: keep both), the `valves` list (keep the
  `HAND_VALVES` line and the instrument branch's removal of the gauges), plantRig's `links`/`joints` (append both
  `...pipingLinks(PIPE_LAYOUT)` and the instrument links and joints), part.js's assets list (keep `texPaintWear` and
  `...INSTRUMENT_ASSETS`), ASSETS.md, and the built behavior.js/manifest.json (rebuild, then run the skab sync).
