# WTP-B plant: third-party assets

The `wtp.plant` part draws part of the plant in code (`parts/_shared/wtpVisuals.js`) and places downloaded models for
the equipment a camera comes close to. The files below sit in `parts/wtp.plant/assets/`, each named by the SHA-256 of
its bytes. The seven models are under CC BY 4.0: they may be shared and adapted, with credit to their authors and a
note of what was changed. The credits are here and in [THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md). The
two textures are CC0 1.0 (public domain dedication); they ask for no credit and are listed so anyone can trace them.

| File | What it is | Title | Author | Source | Licence | Size |
|---|---|---|---|---|---|---|
| `0c68faa8…3424.glb` | P-101 and P-202, the end-suction pump sets (P-202 drawn 1.1 times larger) | "Centrifugal pump" | Chris Williams | <https://sketchfab.com/3d-models/none-153bc8b05b034865a23497b0d5a7c841> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 951 KB |
| `421c00f6…d35b.glb` | P-302, the hypochlorite metering pump | "Motor-Driven Metering Pump Sigma X Control Type" | BRUNS Messe- und Ausstellungsgestaltung GmbH | <https://sketchfab.com/3d-models/none-3c4ab9ab931340a8897759189f0a32af> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 296 KB |
| `c732937e…f249f.glb` | T-101, the raw water tank | "fuel_tank_minecraft" | lenpartya | <https://sketchfab.com/3d-models/none-edcbc21afd074839a288bc034c973e15> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 8 KB |
| `921c694e…6586.glb` | T-302, the 200 l HDPE hypochlorite tank | "Overhead Water tank" | Nodeaxis Interactive | <https://sketchfab.com/3d-models/none-1745c92e50b441c6bf6588e11cdba538> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 125 KB |
| `69cc1703…8c3b.glb` | The hand valves: HV-101 (P-101 suction), HV-102 and HV-202 (pump discharges), HV-203 (P-202 suction), HV-301 (demand outlet) | "Wedge gate valve" | Kozlov Maksim | <https://sketchfab.com/3d-models/none-dd989566c71b43a6a7ba44d2ab54146c> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 180 KB |
| `f3cfcfee…25d5.glb` | The local pressure gauges: on each pump's discharge and on F-201's inlet and outlet (the case, glass and stem; the plant lays its own dial face over the model's and draws its own needle) | "Pressure Gauge Animated" | Insane Ninja | <https://sketchfab.com/3d-models/none-47c5a905482e45f4a9ee5b5ba32e8613> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 56 KB |
| `ce794205…b7fe.glb` | LCP-01, the local control panel | "Control Panel 2" | yuliya_yulya | <https://sketchfab.com/3d-models/none-f78add99c98f406e97f2f94699c57792> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 676 KB |
| `bc54b4db…4d4f.webp` | Brushed stainless steel: nozzles, flanges, window frames, galvanised and aluminium parts, and the grain under T-101's white paint (tinted) | "Metal 009": <https://ambientcg.com/view?id=Metal009> | ambientCG | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 13 KB |
| `a7210faf…33ae6.webp` | The 0-4 bar dial face of PI-101, PI-201 and PI-203, red from 2 bar | Drawn for the plant by `scripts/wtp/build-gauge-dials.mjs` | this project | this repository | the project's own licence | 13 KB |
| `63a76dd0…a6f4b6.webp` | The 0-1.6 bar dial face of PI-202, red from 1 bar | Drawn for the plant by `scripts/wtp/build-gauge-dials.mjs` | this project | this repository | the project's own licence | 15 KB |
| `831e3ac5…ab1b.webp` | Concrete: the floor slab, plinths and the T-301 clear-well's walls and roof | "Concrete 047 A": <https://ambientcg.com/view?id=Concrete047A> | ambientCG | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 77 KB |
| `81d4cc19…7aab.webp` | Worn paint: the albedo under every painted pipe (tinted per line, wtpPiping.js) | – | generated for this project (`scripts/wtp/make-paint-wear.mjs`, seeded noise: a near-white mottle with chips and scuffs) | – | project's own work, no third-party rights | 8 KB |

Total: 2.36 MB.

## What was changed

Every model went through the same steps with `@gltf-transform/core` and `@gltf-transform/functions` (the repo's
devDependencies), from the GLB Sketchfab serves: its node transforms and a placing transform were baked into the
vertices (plant metres, +Y up, the origin where the rig places it), the parts listed below were cut out, then
`dedup`, `join`, `weld`, `simplify` (meshoptimizer) where the triangle count called for it, textures resized and
re-encoded as WebP (quality 85) with sharp, and Draco (edgebreaker) geometry. Animations were dropped: what moves is
drawn by the rig. Triangle counts are before and after.

- **Centrifugal pump** (114,676 → 59,875 triangles). Turned so the shaft runs along +X with the suction end at -X,
  scaled 0.534 to 0.9 m overall, the length of a 1.5 kW end-suction set; origin under the middle of the baseplate.
  The exposed shaft coupling was cut out: the rig turns its own coupling there, at the pump's true speed, under a
  see-through guard. Its six 1k texture maps were kept at 1k for close-ups.
- **Metering pump** (213,184 → 38,311). Origin at the middle of its base; already in metres. The model depicts a
  real ProMinent product. It carries no image textures, so there was nothing to paint over: close-ups of every face
  showed no lettering or logo in the geometry, and its nameplate is blank. The maker's trade dress was neutralised
  by tinting: the orange of the motor, the control unit's frame and the stroke knob (materials `Material_1699` and
  `Material_1743`) is retinted to a neutral grey (linear 0.42, 0.44, 0.45). The motor's fan cowl was cut out; the
  rig draws a fan turning under a smoked see-through cowl in its place. The model is a CAD export whose every
  triangle has its own vertices, so it was welded on positions alone, simplified, and given new normals (smooth
  within 35°, creased beyond).
- **T-101 tank** (35,316 → 1,998). The embossed lettering on its middle band ("ОГНЕОПАСНО", "flammable") was cut,
  and so were the ladder, the roof railings and the roof hatch: on a tank 1.15 m across they would be toy-sized, so the plant draws a
  full-size caged ladder and a manway instead. Scaled to `WTP.T101_AREA_M2` across (0.243) and to `WTP.T101_HEIGHT_M`
  from the base ring to the roof edge (0.268, 10 % taller than the model's own proportions). A 0.44 m sight window
  was cut through the front of the shell and its bands, between the base ring and the roof edge; the plant frames it
  in stainless and the rig's water column behind it shows the true level. Drawn in the part's `tankWhite` (a white
  over the stainless texture's grain) instead of the model's flat white.
- **Overhead Water tank** (508 → 254). The download holds two tanks; the white one was kept. Scaled 0.5735: 0.656 m
  across, 0.74 m tall, 200 l up to its shoulder (an inside radius of 0.32 m, so `T302_H` is 0.62 m). Its material
  was made translucent (alpha 0.55), as natural HDPE is, so the rig's liquid column inside shows the true level.
  Textures 512 px.
- **Wedge gate valve** (3,898, unchanged). Scaled so its flanges are 165 mm across (DN50 PN16), 311 mm flange to
  flange; turned so the bore runs along +X, origin on the bore centre. The rig sizes it 1.12 times on the DN65
  backwash line. Textures 512 px.
- **Pressure gauge** (3,626, unchanged). Scaled to a 100 mm dial facing +Z, origin at the foot of its stem. The dial
  maker's name was painted out of the dial texture in the dial's own white. Textures 512 px. The model's printed face
  reads 0-1.6 MPa, on which the plant's 0.5-2 bar would hardly move the needle, so the rig no longer shows it: each
  gauge link maps the model's `Dial` material to one of the plant's own faces (an EN 837-1 bar scale over 270 degrees,
  centred on the model's needle pivot, `Needle_3`), hides the model's needle (`Object_12`), and draws a needle of its
  own on a revolute joint that the part turns to the pressure at that gauge.
- **Control Panel 2** (19,270 → 14,836). The props were cut: the roll of insulating tape, the screwdriver, two loose
  screws and the plug on its trailing cable. Scaled to 0.6 m wide (0.6 × 0.7 × 0.2 m); origin at the middle of its
  back's bottom edge. The plant mounts it on a galvanised stand with a rain hood. The cabinet's colour map is 1k and
  its other maps 512 px; the small parts' maps are 256 px.
- **Metal 009** and **Concrete 047 A**: the 1K-JPG colour maps only, resized to 512 px and encoded as WebP
  (quality 85) with sharp. The part samples them triplanar, so they tile in metres on any shape.

Considered and not used: Poly Haven's "Modular Industrial Pipes 01" (CC0). Its pieces are DN100-size, weathered and
rusted. Scaled to the plant's DN50 pipe, the flanges come out about 110 mm across instead of the standard 165 mm,
and the rust clashes with the new painted plant. The pipe runs and their flanges stay drawn at real DN50 PN16
sizes. Also left out: "Building scan No. 1 - Interior" by 3Dystopia (CC BY 4.0), tried as an optional backdrop. It
is a small derelict shed (graffiti, rubble, weathered roof sheets), about 10 × 5.5 m at a believable scale, smaller
than the plant's 14.4 × 6.7 m slab, so the project's own building stays the setting.

## Drawn in code (no download)

- T-301, the covered concrete clear-well sized from `WTP.T301_AREA_M2` and `WTP.T301_HEIGHT_M`, with its sight
  window, roof hatch, vents, cage ladder and overflow
- F-201, the painted pressure filter with 2:1 heads, legs, manway, sight glasses and face piping
- XV-101, XV-201, XV-202, the wafer butterfly valves with rack-and-pinion actuators and solenoids
- the instruments, at the makers' usual sizes (`parts/_shared/wtpInstruments.js`): PT-101 and DPT-201 on valve
  manifolds with impulse tubing, the FT-101 electromagnetic flow tube and converter, the LT-101 and LT-301 flanged
  radars, the LT-302 ultrasonic sensor, the TT-101 thermowell and head, the VT-101 accelerometer and its cable, the
  LSHH-101 and LSHH-301 fork switches, the valve position switch boxes with their turning indicators, the AIT analyser
  panels, the gauge needles, and the tag plates, tag bubbles and legend
- the pipework (`parts/_shared/wtpPiping.js`, line list in `docs/wtp/piping.md`): DN50 and DN80 painted steel lines
  and the d20 PVC-U hypochlorite lines, EN 1092-1 PN16 flanges with gaskets and bolting, long-radius elbows,
  the pumps' eccentric suction reducers and discharge increasers, floor stands, dummy legs, brackets and U-bolts,
  vent and drain valves, line markers and the drain tundish
- round the downloaded models: the pump plinths and gauge tappings, the coupling
  and fan that turn, T-101's window frame, level scale, roof fittings and ladder, T-302's base and lance, P-302's
  stand, and LCP-01's stand

## The process hall (`wtp.hall`)

The hall part (`parts/wtp.hall`, drawn by `parts/_shared/wtpEnvironment.js` and `parts/_shared/wtpCabinets.js`) is
drawn in code and downloads nothing new. Its `assets/` folder holds a copy of the same "Metal 009" texture as
`bc54b4db…4d4f.webp` above (ambientCG, CC0 1.0), which its galvanised and stainless materials sample: the cable rack
and ladders, the light suspensions, the eyewash bowl and the lamp bezels. Its hazard stripes are a material pattern,
and its signs and nameplates are rig labels. The building shell around it is OIP's own built-in building.
