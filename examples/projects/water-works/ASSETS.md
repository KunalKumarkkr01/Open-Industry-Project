# WTP-3 water treatment works: third-party assets

The `ww.plant` part draws most of the works in code (`parts/_shared/wwEquipment.js`) and places downloaded models for
the machines a camera comes close to; the `ww.hall` part draws the hall and the cabinets in code
(`parts/_shared/wwHall.js`, `parts/_shared/wwCabinets.js`). The files below sit in each part's `assets/` folder, each
named by the SHA-256 of its bytes. They are the same files, byte for byte, that WTP-B uses
([../water-treatment/ASSETS.md](../water-treatment/ASSETS.md) says how each was made from its download); this project
places them at its own scales. The three models are under CC BY 4.0: they may be shared and adapted, with credit to
their authors and a note of what was changed. The credits are here and in
[THIRD_PARTY_NOTICES.md](../../../THIRD_PARTY_NOTICES.md). The two textures are CC0 1.0 (public domain dedication);
they ask for no credit and are listed so anyone can trace them.

| File | Part | What it is | Title | Author | Source | Licence | Size |
|---|---|---|---|---|---|---|---|
| `0c68faa8…3424.glb` | ww.plant | P-101A/B, P-203 and P-501A/B, the end-suction pump sets | "Centrifugal pump" | Chris Williams | <https://sketchfab.com/3d-models/none-153bc8b05b034865a23497b0d5a7c841> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 951 KB |
| `421c00f6…d35b.glb` | ww.plant | P-102 and P-401A/B, the coagulant and hypochlorite metering pumps | "Motor-Driven Metering Pump Sigma X Control Type" | BRUNS Messe- und Ausstellungsgestaltung GmbH | <https://sketchfab.com/3d-models/none-3c4ab9ab931340a8897759189f0a32af> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 296 KB |
| `921c694e…6586.glb` | ww.plant | T-401, the 300 l HDPE hypochlorite tank | "Overhead Water tank" | Nodeaxis Interactive | <https://sketchfab.com/3d-models/none-1745c92e50b441c6bf6588e11cdba538> | CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>) | 125 KB |
| `bc54b4db…4d4f.webp` | ww.plant, ww.hall | Brushed stainless steel: stainless and galvanised parts, the tanks' paint grain (tinted) | "Metal 009": <https://ambientcg.com/view?id=Metal009> | ambientCG | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 13 KB |
| `831e3ac5…ab1b.webp` | ww.plant | Concrete: T-301's walls, roof and baffles, plinths, bunds, ring beams | "Concrete 047 A": <https://ambientcg.com/view?id=Concrete047A> | ambientCG | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 77 KB |

| `b46ec591…e261.glb` | ww.plant | XV-101 and XV-210…215A/B, the pneumatic rack-and-pinion actuators with their NAMUR solenoid valves | (this project's own) | WTP-3 build | modelled in Blender from `scripts/wtp/blender/ww_actuator.py` | our own work | 17 KB |

Total: 1.50 MB (the stainless texture is in both parts).

The actuator is built by a script, so it can be rebuilt without a .blend file:
`/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python scripts/wtp/blender/ww_actuator.py -- <out.glb>`,
then copied into `parts/ww.plant/assets/` under its SHA-256 name. It is Draco-compressed with plain PBR materials (no
textures): anodised aluminium body with its profile grooves, black end caps with their cap screws, the pinion boss the
rig's position indicator stands on, and the blue NAMUR solenoid with its coil, DIN plug and exhaust. The build and the
tests load only the committed GLB; Blender is not needed to build or test.

## What was changed

The files are WTP-B's, already changed from the downloads as its ASSETS.md describes (baked to metres, cut, simplified,
recompressed; the metering pump's maker's orange retinted to grey). This project changes only how they are placed:

- **Centrifugal pump.** WTP-B baked it 0.9 m long (a 1.5 kW set). It is placed at a uniform scale per duty
  (`WW_PUMP_SETS` in `parts/_shared/wwLayout.js`): 1.1 for P-101A/B (4 kW, DN100 suction, §3.2), 1.2 for P-203 (4 kW,
  100 m³/h) and 1.3 for P-501A/B (15 kW, 2-pole). The rig turns its own coupling, at a shown speed in proportion to
  the pump's, under a see-through guard where WTP-B cut the model's coupling out.
- **Metering pump.** Placed at scale 1, turned to face away from the bund wall it hangs on. The rig turns its motor
  fan under a smoked cowl, as in WTP-B.
- **Overhead Water tank.** Scaled 1.22 from WTP-B's bake: 0.8 m across and 0.9 m tall, so its 0.39 m inside radius
  holds T-401's 300 l to about 0.63 m (contract §3.6, Ø 0.8 × 1.0). Its translucent material shows the rig's level
  column inside.
- **Metal 009** and **Concrete 047 A**: unchanged; sampled triplanar, so they tile in metres on any shape.

Considered and not used here: WTP-B's "fuel_tank_minecraft" for T-101. At this works' 3.0 m diameter its low-poly
shell and bands read as a toy, so T-101 and T-103 are drawn in code as welded steel tanks. WTP-B's "Control Panel 2"
was considered for the remote I/O boxes; at 0.6 x 0.7 m with its own switches and gauges it reads as a local control
panel, not an I/O enclosure, so the boxes are drawn.

## Drawn in code (no download)

- T-101 and T-103: welded steel tanks with sight windows, level scales, roofs or bridges, caged ladders, manways,
  vents and nozzle stubs; M-103's drive and its paddle reel; the mixer monorail and hoist
- T-301: the reinforced concrete clear-well with its four baffle walls, five west-wall sight windows, roof hatches,
  vents, kerb and guard rail
- F-201A/B: the steel filter boxes with their windows, plenum, nozzle floor, gravel, sand, gullet, troughs, air header
  and overflow; the filter platform, its stairs and the stair to the roof
- the influent splitter box and the two weir boxes; MX-102; the actuated valves' bodies and indicators (the actuators are the modelled GLB above)
- T-102's IBC, both bunds, the dosing boards; B-204's acoustic hood and inlet filter-silencer
- the motors' cabling: the branch cable ladders off the rack to the P-101 and P-501 pairs on stanchions, the conduits
  into each local station (from the ladder, or up from a floor duct for P-203 and B-204), the flexible conduits to the
  terminal boxes and the instrument junction boxes with their cables to the bearing sensors
- the hall (`ww.hall`): the pipe and cable rack and its ladders, the floor paint, trench and drain, the LED high-bays,
  the double-sided area signs hung from the purlins, the safety stations and signs, the spare-parts rack, the tool
  cabinet, the washdown hose reel, the three cabinet line-ups and the remote I/O boxes. The building shell is OIP's own
  built-in building.
