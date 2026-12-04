# WTP-B plant: third-party assets

The `wtp.plant` part draws most of the plant in code (`parts/_shared/wtpVisuals.js`). The four files below are
downloaded media, all under CC0 1.0 (public domain dedication). CC0 asks for no credit; they are listed so anyone can
trace each file to its source. Each one sits in `parts/wtp.plant/assets/`, named by the SHA-256 of its bytes.

| File | What it is | Source | Author | Licence | Size |
|---|---|---|---|---|---|
| `9d3d04d4…3e2a.glb` | The hand valves (handwheel gate valves) on the pump suction and discharge lines and the demand outlet | Poly Haven, "Modular Pipes": <https://polyhaven.com/a/modular_pipes> | Kuutti Siitonen | CC0 1.0 (<https://polyhaven.com/license>) | 165 KB |
| `cc63390a…1818.glb` | The local control panel, LCP-01 | Poly Haven, "Utility Box 01": <https://polyhaven.com/a/utility_box_01> | James Ray Cock | CC0 1.0 (<https://polyhaven.com/license>) | 103 KB |
| `bc54b4db…4d4f.webp` | Brushed stainless steel: T-101's shell, nozzles, flanges, galvanised and aluminium parts (tinted) | ambientCG, "Metal 009": <https://ambientcg.com/view?id=Metal009> | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 13 KB |
| `831e3ac5…ab1b.webp` | Concrete: the floor slab, plinths and the T-301 clear-well's walls and roof | ambientCG, "Concrete 047 A": <https://ambientcg.com/view?id=Concrete047A> | ambientCG | CC0 1.0 (<https://ambientcg.com/license>) | 77 KB |

Total: 366 KB.

## What was changed

- **Modular Pipes**: downloaded as the 1k glTF. Kept only the nodes `pipe_valve_small_1_metal` and
  `pipe_valve_small_2_metal`, each moved to the origin (the pack lays its pieces out on a grid). Textures resized to
  512 px and re-encoded as WebP (quality 85), geometry Draco-compressed, with `@gltf-transform/cli`
  (`resize`, `webp`, `draco`). The rig scales each valve to 0.9 and turns it onto its pipe run.
- **Utility Box 01**: downloaded as the 1k glTF, converted to GLB, textures resized to 512 px WebP, Draco-compressed.
  Used at its own size (0.52 × 1.12 × 0.43 m), standing on a concrete plinth.
- **Metal 009** and **Concrete 047 A**: the 1K-JPG colour maps only, resized to 512 px and encoded as WebP
  (quality 85) with sharp. The part samples them triplanar, so they tile in metres on any shape.

## Drawn in code (no download)

No CC0 or CC BY model of a centrifugal pump set, a metering pump, a pressure filter, an actuated butterfly valve or
a process transmitter was found that could be downloaded without an account (a Sketchfab download needs one). Vendor
CAD is excluded by the project's licence policy. So these are built procedurally, at real proportions:

- T-101 (stainless tank, cone roof, manway, vent, overflow, sight window with a level scale); T-301 (a covered
  concrete clear-well sized from `WTP.T301_AREA_M2` and `WTP.T301_HEIGHT_M`, with a sight window, roof hatch, vents,
  cage ladder and overflow); T-302 (natural HDPE tank in a bund tray)
- F-201 (painted pressure vessel with 2:1 heads, legs, manway, sight glasses, face piping)
- P-101 and P-202 (end-suction pump sets: plinth, baseplate, volute, bearing bracket, coupling under a see-through
  guard, finned TEFC motor, terminal box, local control station with a run lamp); P-302 (diaphragm metering pump)
- XV-101, XV-201, XV-202 (wafer butterfly valves with rack-and-pinion actuators, limit-switch domes and solenoids)
- the piping (DN50, DN65 backwash, dosing tube), flanges, supports, the drain tundish, and the instruments (LT, FT,
  PT, TT, DPT, the AIT analyser panels)
