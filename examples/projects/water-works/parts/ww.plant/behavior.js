// WTP-3 water treatment works: the one part that owns the works' coupled physics (docs/wtp3/contract.md §1, §4,
// §11). It reads the three PLCs' command tags and the SIM_ tags, steps the physics, and writes what each transmitter
// reports, its quality bit, every switch and feedback, and the TRUTH_ labels. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.plant --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's.
//
// SCAFFOLD STUB (W0). The tag params, the module composition and the step's outputs are final; the physics is not.
// Every transmitter reports its §7.6 start value (WW_TRANSMITTERS' third column) with a good quality bit, every
// feedback echoes its command, and every TRUTH_ tag holds a constant. The physics agent (W1) replaces the stub
// sections marked below with ../_shared/wwPhysics.js and keeps the rest: the visuals (wwEquipment.js), the piping
// (wwPiping.js) and the instruments (wwInstruments.js) are already called exactly as §11.4 says.

// The prefix each controller's tags carry (contract §6.1): none on the default controller PLC01.

// ---- from ../_shared/wwLayout.js ----
/**
 * The hall (§9): OIP's built-in building, 4 x 3 sections (40 x 30 m), an 11 m eave and a portal roof, centred at the
 * origin. The faces are the cladding's inner faces, measured from the building's wall modules (0.017 m inside the
 * footprint).
 */

/**
 * The building's wall columns (§9), measured from its wall modules: one on every 10 m grid line, 0.4 m wide, standing
 * 1.0 m in from the cladding, with a bracket 2.43 m deep between y 8 and 9. `xs` are the columns of the back and front
 * walls (z = ±15), `zs` those of the west and east walls (x = ±20). Nothing may stand in them.
 */

/** Elevations of the gravity cascade (§3.1), metres above the hall floor. */

/**
 * Every equipment item of §9.2: `at` is the centre of its footprint at its base, [x, y, z], y the base elevation.
 * The sizes are as the table gives them: `d` a diameter, `h` a height, `dx` x `dz` a footprint; `box` an extent
 * [x0, x1, z0, z1] where the table gives one. `note` carries the table's notes.
 */
const WW_EQUIPMENT = {
  T101: { at: [-15.0, 0, -6.0], d: 3.0, h: 3.2, note: 'Raw inlet from the west wall at z = -6' },
  XV101: { at: [-17.2, 2.9, -6.0], note: 'Raw inlet valve on the line from the west wall' },
  P101A: { at: [-10.5, 0, -7.2], dx: 1.6, dz: 0.7, plinth: 0.2, note: "Suction from T-101's east nozzle, shaft along x" },
  P101B: { at: [-10.5, 0, -4.8], dx: 1.6, dz: 0.7, plinth: 0.2 },
  INTAKE_RISER: { at: [-8.5, 0, -6.0], top: 8.3, dn: 100, note: "Rising main up the clear-well's west face to the floc inlet; FT-101 at y 1.2, MX-102 at y 2.5-3.4, PT-101 at y 1.0" },
  T102_BUND: { at: [-15.0, 0, 4.0], dx: 3.0, dz: 2.5, h: 0.6, note: 'IBC in a bund; delivery from the west door' },
  P102: { at: [-13.3, 0.8, 4.0], note: "On the bund wall panel, with FT-102; dosing line along the rack to MX-102's dosing quill" },
  T301: { at: [0.0, 0, -4.0], dx: 12.6, dz: 8.6, wall: 0.3, top: 3.6, box: [-6.3, 6.3, -8.3, 0.3] },
  T103: { at: [-4.0, 3.6, -4.0], d: 3.0, h: 4.8, note: 'Inlet at the base from the rising main; outlet weir at +8.1; overflow at +8.25; drive top about +9.3' },
  MONORAIL: { at: [-4.0, 10.8, -4.0], x0: -7.6, x1: -4.0, swlT: 0.5, note: 'Lowers the M-103 drive to the floor at x -7.6' },
  SPLITTER_BOX: { at: [-1.6, 7.3, -4.0], dx: 1.0, dz: 2.0, note: 'Influent channel and splitter box; weirs at +7.7 to each filter' },
  OUTLET_WEIR_BOX: { at: [-1.6, 3.6, -7.2], dx: 1.0, dz: 1.0, top: 5.6, note: 'Crest +5.2; drops into compartment 1 through the roof; the hypochlorite dose point' },
  FTW_WEIR_BOX: { at: [-1.6, 3.6, -2.9], dx: 0.8, dz: 0.8, top: 5.6, note: 'Filter-to-waste weir, crest +5.2, to drain' },
  F201A: { at: [0.6, 3.6, -5.0], dx: 2.5, dz: 2.0, h: 4.2, note: 'Troughs along x' },
  F201B: { at: [3.6, 3.6, -5.0], dx: 2.5, dz: 2.0, h: 4.2 },
  FILTER_GALLERY: { box: [-0.6, 4.8, -3.6, -2.4], y: 3.6, note: 'Valves XV-210..215A/B at y 3.9-5.5; filtered-water header at y 4.2, turning back at x -1.0 to the outlet weir box' },
  FT301: { at: [0.0, 4.2, -3.0], dn: 150, note: 'In the full-bore filtered-water header' },
  ROOF_WALKWAY: { box: [-6.3, 6.3, -2.2, -0.6], y: 3.6, handrail: 4.7 },
  FILTER_PLATFORM: { box: [-0.8, 6.0, -6.3, -3.7], y: 7.8, handrail: 8.9 },
  STAIR_ROOF_TO_PLATFORM: { x0: 4.9, x1: 6.0, width: 1.0, landing: 5.7, pitchDeg: 38, note: "From the roof walkway to the platform's east end" },
  STAIR_TO_ROOF: { box: [6.8, 8.0, -1.0, 4.0], top: 3.6, width: 1.2, pitchDeg: 36 },
  T301_COMPARTMENTS: { x0: -6.0, x1: 6.0, z0: -8.0, pitch: 1.6, count: 5, baffle: 0.2, note: 'Compartment k at z -8.0 + 1.6(k-1) ... -8.0 + 1.6k; 1 at the back' },
  T301_SUMP: { box: [4.5, 6.0, -1.5, 0.0], floor: -1.0 },
  P203: { at: [5.2, 0, 2.0], dx: 1.6, dz: 0.7, note: 'Suction from the compartment-5 sump through the front wall (z = 0.3) at x 5.2, y 0.15; riser to the roof gallery at x 4.6' },
  B204: { at: [-2.5, 0, 2.2], dx: 1.8, dz: 1.3, h: 1.6, note: "Acoustic hood; inlet filter on the hood's west face; air main up to the gallery" },
  P501A: { at: [9.5, 0, -6.6], dx: 2.0, dz: 0.8, plinth: 0.25, note: 'Suction from the compartment-5 sump through the east wall (x = 6.3) at y 0.15, z -1.1, north to the pump in a covered floor trench along x 6.4 ... 7.2 (under the foot of the roof stair)' },
  P501B: { at: [9.5, 0, -4.0], dx: 2.0, dz: 0.8, plinth: 0.25, note: 'Suction through the east wall at z -0.4, in the same trench' },
  OUTGOING_MAIN: { x0: 11.5, x1: 20.0, y: 1.0, z: -5.6, dn: 150, note: 'FT-502, PT-501 and the NRVs; leaves through the east wall at z = -5.6, clear of the wall column at z -5' },
  AIT402_PANEL: { at: [13.0, 0, -2.0], dx: 1.0, dz: 0.4, note: 'AIT-402/403 sample panel, fed from the outgoing main' },
  T401_BUND: { at: [14.0, 0, 6.0], d: 0.8, h: 1.0, bundDx: 2.5, bundDz: 2.0, note: 'Dock door on the east wall at z = 10' },
  P401A: { at: [12.4, 0.8, 5.4], note: 'On the bund wall' },
  P401B: { at: [12.4, 0.8, 6.6], note: 'On the bund wall' },
  AIT401_PANEL: { at: [-0.4, 3.6, -7.6], dx: 0.8, dz: 0.4, note: 'On the roof; samples compartment 1 after the drop' },
  CP01: { x0: -17.0, x1: -12.0, front: -14.2, back: -14.8, note: 'CP-01 + VFD-101A/B + VFD-103 + MCC-01: PLC 1.2, 3 VFDs 0.6 each, MCC 2.0; HMI-01 on the PLC door' },
  CP02: { x0: 0.5, x1: 4.5, front: -14.2, back: -14.8, note: 'CP-02 + MCC-02: PLC 1.2, MCC 2.8 (P-203, B-204 starters); HMI-02 on the PLC door' },
  CP03: { x0: 12.0, x1: 16.0, front: -14.2, back: -14.8, note: 'CP-03 + VFD-501A/B: PLC 1.2, 2 VFDs 0.8 each, MCC 1.2; HMI-03 on the PLC door' },
  RIO01: { at: [-12.0, 1.4, -10.6], size: 0.6, note: 'On a rack post' },
  RIO02: { at: [4.9, 5.0, -2.4], size: 0.6, note: 'On the roof gallery rail' },
  RIO03: { at: [12.0, 1.4, -10.6], size: 0.6, note: 'On a rack post' },
  PIPE_RACK: { z: -11.0, x0: -18, x1: 18, postPitch: 6, top: 4.5, trayInstrument: 3.2, trayPower: 3.6 },
}

/** The link parts' placements (§9.2): inside the cabinets, CP-01 for link 12 and CP-03 for links 13 and 23. */

/** The doors (§9.2), [x, z], at the centres of the 10 m wall cells the building cuts them in. */

/** Walkways and clearances (§9.3). */

/**
 * Every nozzle piping draws from or to (§11.4): `at` the flange face [x, y, z], `dir` the outward unit vector, `dn` the
 * nominal bore. Piping (W4) owns every flange at a nozzle. The ones below follow from §3 and §9 alone.
 *
 * TODO (W3): the nozzles §9 does not fix, which the equipment models decide:
 *   T101_OVERFLOW (+3.0, to drain), P101A/B_SUCTION and _DISCHARGE, T102_OUTLET, P102_SUCTION and _DISCHARGE,
 *   MX102_DOSING_QUILL, T103_INLET (at the base), T103_OUTLET (weir +8.1 into the influent channel),
 *   T103_OVERFLOW (+8.25), F201A/B_INLET (weirs at +7.7), F201A/B_OUTLET, _BACKWASH, _AIR, _DRAIN, _WASTE and
 *   _OVERFLOW (+7.5), OUTLET_WEIR_BOX_IN / _OUT, FTW_WEIR_BOX_IN / _OUT, T301_OVERFLOW (+3.0),
 *   P203_SUCTION and _DISCHARGE, B204_INLET and _DISCHARGE, P501A/B_SUCTION and _DISCHARGE, T401_OUTLET,
 *   P401A/B_SUCTION and _DISCHARGE, the AIT sample points.
 */
const WW_NOZZLES = {
  // XV-101 at (-17.2, 2.9, -6.0) on the raw line from the west wall: T-101's west shell at that height (§9.2)
  T101_INLET: { at: [-16.5, 2.9, -6.0], dir: [-1, 0, 0], dn: 100 },
  // the DN150 side outlet with its vortex breaker, centreline 0.25 m above the floor (§3.2), on the east side (§9.2)
  T101_OUTLET: { at: [-13.5, 0.25, -6.0], dir: [1, 0, 0], dn: 150 },
  // P-203's suction leaves the compartment-5 sump through the front wall at x 5.2, y 0.15 (§3.6, §9.2); DN300 is the
  // bellmouth's size, the pipe's is W4's
  T301_P203_SUCTION: { at: [5.2, 0.15, 0.3], dir: [0, 0, 1], dn: 300 },
  // P-501A's and P-501B's suctions leave the sump through the east wall at y 0.15, z -1.1 and -0.4 (§3.6, §9.2); DN250
  // is the bellmouth's size, the pipe's is W4's
  T301_P501A_SUCTION: { at: [6.3, 0.15, -1.1], dir: [1, 0, 0], dn: 250 },
  T301_P501B_SUCTION: { at: [6.3, 0.15, -0.4], dir: [1, 0, 0], dn: 250 },
  // the outgoing main leaves through the east wall at z = -5.6, y 1.0 (§9.2)
  HALL_MAIN_OUT: { at: [19.98, 1.0, -5.6], dir: [1, 0, 0], dn: 150 },
  // the raw supply enters through the west wall at z = -6 (§9.2), at XV-101's height
  HALL_RAW_IN: { at: [-19.98, 2.9, -6.0], dir: [-1, 0, 0], dn: 100 },
}

// ---- from ../_shared/wwEquipment.js ----
/** The materials the equipment draws in (manifest `materials`). */

/** The equipment's downloaded models and textures (manifest `assets`), each logged in ASSETS.md. */

/**
 * The equipment's rig.
 * In: nothing. Out: { links, joints, lamps }: the rig links, the rig joints (each with its `name`), and the lamp names.
 * Example: const rig = wwEquipmentRig(); rig.joints.map((j) => j.name) lists what wwDriveEquipment may set in ctx.joints.
 */
function wwEquipmentRig() {
  const t301 = WW_EQUIPMENT.T301
  const [x0, x1, z0, z1] = t301.box
  return {
    links: [{ name: 'wwT301Block', shape: { kind: 'box', size: [x1 - x0, t301.top, z1 - z0] }, offset: [(x0 + x1) / 2, t301.top / 2, (z0 + z1) / 2] }],
    joints: [],
    lamps: [],
  }
}

/**
 * The equipment's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [...wwEquipmentGeometry(g), ...] } in ww.plant/part.js.
 */
function wwEquipmentGeometry(g) {
  return []
}

/**
 * Move the equipment to follow the plant: water columns, impellers and couplings, valve indicators, air-scour bubbles,
 * running lamps.
 * In: ctx, the part's step context (ctx.joints, ctx.lamps); view, the physics' view of this step (§11.4: levelsM,
 * speeds, valves, running, airScour, backwashing). Out: nothing.
 * Example: wwDriveEquipment(ctx, view) once per step, after the physics.
 */
function wwDriveEquipment(ctx, view) {}

// ---- from ../_shared/wwPiping.js ----
/**
 * The nozzles piping needs that this branch's WW_NOZZLES does not hold: W3's published values (branch ww-w3-visuals,
 * wwLayout.js), copied unchanged, except the three marked "W4 request" (docs/wtp3/requests/W4.md, R1 and R2), whose
 * published positions leave the pipework no route. Each is `{ at, dir, dn }`: `at` the flange face (gasket plane),
 * `dir` the outward unit vector, `dn` the nominal bore of the flange. A WW_NOZZLES entry of the same name wins.
 * Example: wwNozzle('P203_SUCTION') is this table's entry until the layout holds one.
 */
const WW_PROVISIONAL_NOZZLES = {
  T101_OVERFLOW: { at: [-15.0, 2.95, -7.71], dir: [0, 0, -1], dn: 100 },
  T101_LT: { at: [-14.4, 3.42, -6.6], dir: [0, 1, 0], dn: 80 },
  T101_LS: { at: [-13.519, 2.85, -6.855], dir: [0.866, 0, -0.5], dn: 50 },
  P101A_SUCTION: { at: [-10.9931, 0.4377, -7.2], dir: [-1, 0, 0], dn: 100 },
  P101A_DISCHARGE: { at: [-10.8938, 0.6624, -7.2], dir: [0, 1, 0], dn: 50 },
  P101B_SUCTION: { at: [-10.9931, 0.4377, -4.8], dir: [-1, 0, 0], dn: 100 },
  P101B_DISCHARGE: { at: [-10.8938, 0.6624, -4.8], dir: [0, 1, 0], dn: 50 },
  MX102_INLET: { at: [-8.5, 2.5, -6.0], dir: [0, -1, 0], dn: 100 },
  MX102_OUTLET: { at: [-8.5, 3.4, -6.0], dir: [0, 1, 0], dn: 100 },
  MX102_DOSING_QUILL: { at: [-8.5, 2.62, -6.2], dir: [0, 0, -1], dn: 15 },
  T102_OUTLET: { at: [-14.04, 0.3, 4.0], dir: [1, 0, 0], dn: 50 },
  T102_LT: { at: [-14.7, 1.4, 3.75], dir: [0, 1, 0], dn: 50 },
  P102_SUCTION: { at: [-13.11, 0.94, 4.2], dir: [0, 0, 1], dn: 15 },
  P102_DISCHARGE: { at: [-13.11, 1.1, 4.2], dir: [0, 1, 0], dn: 15 },
  T103_INLET: { at: [-5.71, 3.85, -4.0], dir: [-1, 0, 0], dn: 100 },
  T103_OUTLET: { at: [-2.29, 7.85, -4.0], dir: [1, 0, 0], dn: 200 },
  T103_OVERFLOW: { at: [-4.0, 8.25, -5.71], dir: [0, 0, -1], dn: 150 },
  SPLITTER_IN: { at: [-2.1, 7.85, -4.0], dir: [-1, 0, 0], dn: 200 },
  SPLITTER_OUT_A: { at: [-1.1, 7.45, -3.5], dir: [1, 0, 0], dn: 150 },
  SPLITTER_OUT_B: { at: [-1.1, 7.45, -4.5], dir: [1, 0, 0], dn: 150 },
  F201A_AIR: { at: [-0.4, 3.85, -3.85], dir: [0, 0, 1], dn: 100 },
  F201A_BACKWASH: { at: [0.15, 3.85, -3.85], dir: [0, 0, 1], dn: 200 },
  F201A_WASTE: { at: [0.75, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201A_OUTLET: { at: [1.35, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  // W4 request (R1): the washwater drain on the back face, beside the overflow (W3 publishes the front face at +5.2)
  F201A_DRAIN: { at: [0.9, 5.0, -6.15], dir: [0, 0, -1], dn: 250 },
  F201A_INLET: { at: [0.0, 5.75, -3.85], dir: [0, 0, 1], dn: 150 },
  F201A_OVERFLOW: { at: [1.4, 7.3, -6.15], dir: [0, 0, -1], dn: 150 },
  F201A_DP_HI: { at: [1.05, 5.4, -3.85], dir: [0, 0, 1], dn: 15 },
  F201A_DP_LO: { at: [1.05, 3.75, -3.85], dir: [0, 0, 1], dn: 15 },
  F201B_AIR: { at: [2.6, 3.85, -3.85], dir: [0, 0, 1], dn: 100 },
  F201B_BACKWASH: { at: [3.15, 3.85, -3.85], dir: [0, 0, 1], dn: 200 },
  F201B_WASTE: { at: [3.75, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201B_OUTLET: { at: [4.35, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  // W4 request (R1), as F201A_DRAIN
  F201B_DRAIN: { at: [3.9, 5.0, -6.15], dir: [0, 0, -1], dn: 250 },
  F201B_INLET: { at: [3.0, 5.75, -3.85], dir: [0, 0, 1], dn: 150 },
  F201B_OVERFLOW: { at: [4.4, 7.3, -6.15], dir: [0, 0, -1], dn: 150 },
  F201B_DP_HI: { at: [4.05, 5.4, -3.85], dir: [0, 0, 1], dn: 15 },
  F201B_DP_LO: { at: [4.05, 3.75, -3.85], dir: [0, 0, 1], dn: 15 },
  OUTLET_WEIR_BOX_IN: { at: [-0.95, 4.2, -7.2], dir: [1, 0, 0], dn: 150 },
  OUTLET_WEIR_BOX_OUT: { at: [-1.6, 3.25, -7.2], dir: [0, -1, 0], dn: 200 },
  OUTLET_WEIR_BOX_DOSE: { at: [-1.35, 5.68, -7.0], dir: [0, 1, 0], dn: 15 },
  // W4 request (R2): 0.55 m higher than W3's +4.2, so the filter-to-waste header clears the filtered-water header
  FTW_WEIR_BOX_IN: { at: [-1.05, 4.75, -2.9], dir: [1, 0, 0], dn: 150 },
  FTW_WEIR_BOX_OUT: { at: [-2.15, 3.85, -2.9], dir: [-1, 0, 0], dn: 150 },
  T301_OVERFLOW: { at: [-5.0, 2.9, -8.3], dir: [0, 0, -1], dn: 200 },
  T301_LT: { at: [-4.4, 3.75, -0.25], dir: [0, 1, 0], dn: 100 },
  T301_LSHH: { at: [-3.8, 3.75, -0.25], dir: [0, 1, 0], dn: 50 },
  T301_LSLL: { at: [-3.2, 3.75, -0.25], dir: [0, 1, 0], dn: 50 },
  T301_AIT401_SAMPLE: { at: [-0.9, 3.75, -7.3], dir: [0, 1, 0], dn: 15 },
  P203_SUCTION: { at: [4.662, 0.4593, 2.0], dir: [-1, 0, 0], dn: 125 },
  P203_DISCHARGE: { at: [4.7704, 0.7045, 2.0], dir: [0, 1, 0], dn: 65 },
  B204_INLET: { at: [-3.4, 1.1, 2.2], dir: [-1, 0, 0], dn: 150 },
  B204_DISCHARGE: { at: [-2.0, 1.75, 2.0], dir: [0, 1, 0], dn: 100 },
  P501A_SUCTION: { at: [8.9172, 0.5309, -6.6], dir: [-1, 0, 0], dn: 125 },
  P501A_DISCHARGE: { at: [9.0346, 0.7965, -6.6], dir: [0, 1, 0], dn: 65 },
  P501B_SUCTION: { at: [8.9172, 0.5309, -4.0], dir: [-1, 0, 0], dn: 125 },
  P501B_DISCHARGE: { at: [9.0346, 0.7965, -4.0], dir: [0, 1, 0], dn: 65 },
  T401_OUTLET: { at: [14.12, 1.03, 6.0], dir: [0, 1, 0], dn: 15 },
  T401_LT: { at: [13.86, 1.03, 6.1], dir: [0, 1, 0], dn: 50 },
  P401A_SUCTION: { at: [12.355, 0.94, 5.2], dir: [0, 0, -1], dn: 15 },
  P401A_DISCHARGE: { at: [12.355, 1.1, 5.2], dir: [0, 1, 0], dn: 15 },
  P401B_SUCTION: { at: [12.355, 0.94, 6.4], dir: [0, 0, -1], dn: 15 },
  P401B_DISCHARGE: { at: [12.355, 1.1, 6.4], dir: [0, 1, 0], dn: 15 },
}

/** The names of the provisional nozzles W4 asks W3 to move (docs/wtp3/requests/W4.md R1, R2); every other is W3's. */

/**
 * The wafer face-to-face lengths of the actuated valves, EN 558 series 20, as W3's WW_VALVES uses them, by DN.
 * Example: WW_WAFER_LEN[150] is 0.056.
 */
const WW_WAFER_LEN = { 100: 0.052, 150: 0.056, 200: 0.06, 250: 0.068 }

/**
 * An actuated valve's body as W3 places it (wwLayout.js WW_VALVES): a filter valve bolted to its filter's nozzle, its
 * body on the far side of the nozzle's face; XV-101 in the raw line. In: the tag without its dash ('XV212A').
 * Out: { at, dir, dn, len }. Example: wwValve('XV211A').at is F201A_OUTLET's face plus 0.028 m out.
 */
function wwValve(tag) {
  if (tag === 'XV101') return { at: WW_EQUIPMENT.XV101.at, dir: [1, 0, 0], dn: 100, len: WW_WAFER_LEN[100] }
  const ofFilter = { 210: 'INLET', 211: 'OUTLET', 212: 'BACKWASH', 213: 'AIR', 214: 'DRAIN', 215: 'WASTE' }
  const n = wwNozzle(`F201${tag.slice(-1)}_${ofFilter[tag.slice(2, 5)]}`)
  const len = WW_WAFER_LEN[n.dn]
  return { at: n.at.map((c, k) => +(c + (n.dir[k] * len) / 2).toFixed(4)), dir: n.dir, dn: n.dn, len }
}

/**
 * A nozzle by name: W3's WW_NOZZLES entry when it has one, otherwise the provisional one.
 * In: the nozzle's name. Out: { at, dir, dn }; throws on an unknown name (a typo in a line).
 * Example: wwNozzle('T101_OUTLET').dn is 150; wwNozzle('P101A_SUCTION') is provisional until W3 fixes it.
 */
function wwNozzle(name) {
  const n = WW_NOZZLES[name] ?? WW_PROVISIONAL_NOZZLES[name]
  if (!n) throw new Error(`wwPiping: no nozzle ${name}`)
  return n
}

// The part's modules are joined into one scope when it is built, so everything private lives inside this closure
// and only the names exported below are top-level.
const WW_PIPING = (() => {
  const PI = Math.PI
  const r8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
  const v8 = (p) => p.map(r8)

  // ---- standards data ------------------------------------------------------------------------------------------------

  /**
   * Pipe and flange sizes, metres. `od` EN 10220 series 1 (PVC-U ISO 1452 for 15 = d20 and 20 = d25); flanges EN 1092-1
   * PN16 type 11: outside diameter, bolt circle (pcd), bolt count and thread, total thickness `t` (raised face
   * included), raised-face and hub diameters, hub length; `elbowR` the long-radius elbow's centre radius (1.5 D);
   * `teeC` a tee's centre-to-end (EN 10253-2 / ASME B16.9); `span` the largest support spacing for a water-filled
   * steel line (MSS SP-58 table 3, rounded down). Example: WW_PIPE_DN[150].flange is 0.285 with 8 x M20 on 0.24.
   */
  const DN = {
    15: { od: 0.02, pvc: true, elbowR: 0.025, span: 0.8 },
    20: { od: 0.025, pvc: true, elbowR: 0.03, span: 0.9 },
    50: { od: 0.0603, flange: 0.165, pcd: 0.125, bolts: 4, bolt: 0.016, t: 0.018, rf: 0.102, hub: 0.074, hubLen: 0.045, elbowR: 0.0762, teeC: 0.064, span: 3.0 },
    65: { od: 0.0761, flange: 0.185, pcd: 0.145, bolts: 8, bolt: 0.016, t: 0.018, rf: 0.122, hub: 0.092, hubLen: 0.045, elbowR: 0.0953, teeC: 0.076, span: 3.3 },
    25: { od: 0.0337, flange: 0.115, pcd: 0.085, bolts: 4, bolt: 0.012, t: 0.018, rf: 0.068, hub: 0.042, hubLen: 0.038, elbowR: 0.0381, teeC: 0.038, span: 2.1 },
    80: { od: 0.0889, flange: 0.2, pcd: 0.16, bolts: 8, bolt: 0.016, t: 0.02, rf: 0.138, hub: 0.105, hubLen: 0.05, elbowR: 0.1143, teeC: 0.086, span: 3.6 },
    100: { od: 0.1143, flange: 0.22, pcd: 0.18, bolts: 8, bolt: 0.016, t: 0.02, rf: 0.158, hub: 0.131, hubLen: 0.052, elbowR: 0.1524, teeC: 0.105, span: 4.2 },
    125: { od: 0.1397, flange: 0.25, pcd: 0.21, bolts: 8, bolt: 0.016, t: 0.022, rf: 0.188, hub: 0.156, hubLen: 0.055, elbowR: 0.1905, teeC: 0.124, span: 4.8 },
    150: { od: 0.1683, flange: 0.285, pcd: 0.24, bolts: 8, bolt: 0.02, t: 0.022, rf: 0.212, hub: 0.184, hubLen: 0.055, elbowR: 0.2286, teeC: 0.143, span: 5.1 },
    200: { od: 0.2191, flange: 0.34, pcd: 0.295, bolts: 12, bolt: 0.02, t: 0.024, rf: 0.268, hub: 0.235, hubLen: 0.062, elbowR: 0.3048, teeC: 0.178, span: 5.7 },
    250: { od: 0.273, flange: 0.405, pcd: 0.355, bolts: 12, bolt: 0.024, t: 0.026, rf: 0.32, hub: 0.292, hubLen: 0.07, elbowR: 0.381, teeC: 0.216, span: 6.4 },
  }
  const GASKET = 0.002
  const RF_H = 0.002
  // nut across-corners radius and height by thread: M12, M16, M20, M24 (ISO 4032)
  const NUT = { 0.012: { r: 0.0104, h: 0.01 }, 0.016: { r: 0.0139, h: 0.013 }, 0.02: { r: 0.0173, h: 0.016 }, 0.024: { r: 0.0208, h: 0.019 } }
  // concentric and eccentric reducer lengths, large x small (EN 10253-2 / ASME B16.9)
  const REDUCER_LEN = { '100x50': 0.102, '150x65': 0.14, '150x100': 0.14, '150x125': 0.14, '200x125': 0.152, '200x150': 0.152 }
  /**
   * Valve and inline-item lay lengths, face to face (EN 558: wafer butterfly series 20, gate series 14, swing check
   * series 48, globe series 1; magmeters ISO 13359). Example: LAY.gate[150] is 0.21.
   */
  const LAY = {
    butterfly: { 100: 0.052, 150: 0.056, 200: 0.06, 250: 0.068 },
    gate: { 100: 0.19, 150: 0.21, 200: 0.23 },
    check: { 100: 0.3, 150: 0.4 },
    globe: { 150: 0.48 },
    magmeter: { 100: 0.25, 150: 0.3 },
  }
  // the hall floor, the clear-well's roof (the filter floor), the trench floor P-501's suctions run on (§9.2)
  const FLOOR_Y = 0
  const ROOF_Y = WW_EQUIPMENT.T301.top
  const TRENCH_Y = -0.62
  // the works drain channel along the clear-well's back wall (its grating's centre line and top) and the gap every
  // drain drop keeps over it (an air break)
  const DRAIN_CHANNEL = { z: -8.65, x0: -5.4, x1: 5.0, width: 0.5 }
  const AIR_BREAK = 0.15
  // the clear-well's outside faces, for brackets
  const CW = { x0: WW_EQUIPMENT.T301.box[0], x1: WW_EQUIPMENT.T301.box[1], z0: WW_EQUIPMENT.T301.box[2], z1: WW_EQUIPMENT.T301.box[3] }
  // the vent and drain valves' nipple radius (DN15)
  const SMALL_R = 0.0107

  /**
   * The top of an actuated valve's position indicator as W3 draws it (wwEquipment.js): the pipe's radius, the stem
   * bracket, the actuator and the indicator above the body's centre. In: the body's centre, its DN. Out: [x, y, z].
   */
  const actuatorTop = (c, dn) => v8([c[0], c[1] + DN[dn].od / 2 + 0.29, c[2]])
  /** A flange's thickness (back of the plate to the raised face) for a DN. Example: flangeT(150) is 0.022. */
  const flangeT = (dn) => DN[dn].t
  /** How far an eccentric reducer, flat side up, lifts the small end's centre. Example: eccentricRise(150, 100) is 0.027. */
  const eccentricRise = (large, small) => r8((DN[large].od - DN[small].od) / 2)

  // ---- materials -----------------------------------------------------------------------------------------------------

  // Line colours, linear r,g,b, as WTP-B's (the user approved them): raw and coagulated water green (RAL 6010),
  // filtered, backwash and drinking water blue (RAL 5012), backwash waste brown (RAL 8001), drains, overflows and
  // filter-to-waste grey (RAL 7037). Scour air in bare stainless. Chemicals in PVC-U: hypochlorite yellow-orange (as
  // WTP-B), alum dark grey (RAL 7011, the usual PVC-U pressure pipe) with its line markers.
  const MATERIALS = [
    { id: 'wwPaintRaw', color: [0.13, 0.38, 0.1], metalness: 0.05, roughness: 0.52 },
    { id: 'wwPaintDrink', color: [0.02, 0.2, 0.46], metalness: 0.05, roughness: 0.52 },
    { id: 'wwPaintWaste', color: [0.26, 0.1, 0.03], metalness: 0.05, roughness: 0.55 },
    { id: 'wwPaintDrain', color: [0.45, 0.46, 0.43], metalness: 0.05, roughness: 0.55 },
    { id: 'wwStainless', color: [0.74, 0.75, 0.76], metalness: 0.85, roughness: 0.3 },
    { id: 'wwPvcHypo', color: [0.9, 0.42, 0.03], metalness: 0, roughness: 0.36 },
    { id: 'wwPvcAlum', color: [0.2, 0.22, 0.24], metalness: 0, roughness: 0.4 },
    { id: 'wwPvcGrey', color: [0.32, 0.34, 0.36], metalness: 0, roughness: 0.4 },
    { id: 'wwGalv', color: [0.66, 0.68, 0.68], metalness: 0.75, roughness: 0.5 },
    { id: 'wwBoltZinc', color: [0.72, 0.72, 0.68], metalness: 0.85, roughness: 0.38 },
    { id: 'wwGasket', color: [0.03, 0.03, 0.03], metalness: 0, roughness: 0.85 },
    // ductile-iron valve bodies in blue epoxy (RAL 5005), actuators in anodised aluminium, handwheels red
    { id: 'wwValveBody', color: [0.02, 0.09, 0.3], metalness: 0.2, roughness: 0.45 },
    { id: 'wwActuator', color: [0.72, 0.74, 0.76], metalness: 0.6, roughness: 0.38 },
    { id: 'wwHandRed', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
    { id: 'wwMarkerWhite', color: [0.82, 0.82, 0.8], metalness: 0, roughness: 0.55 },
    { id: 'wwGrating', color: [0.12, 0.12, 0.12], metalness: 0.5, roughness: 0.6 },
    { id: 'wwConcrete', color: [0.5, 0.5, 0.48], metalness: 0, roughness: 0.92 },
  ]

  // ---- vectors -------------------------------------------------------------------------------------------------------

  // Vector helpers on [x, y, z] arrays. Example: unit([3, 0, 4]) is [0.6, 0, 0.8].
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const len = (a) => Math.hypot(a[0], a[1], a[2])
  const unit = (a) => mul(a, 1 / len(a))
  const along = (a, b, t) => add(a, mul(sub(b, a), t))
  const AXIS = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
  const UP = [0, 1, 0]

  /**
   * The quaternion of the rotation whose columns are the given orthonormal, right-handed axes.
   * In: where local X, Y and Z go. Out: [x, y, z, w]. Example: basisQuat([0,1,0], [-1,0,0], [0,0,1]) turns X to Y.
   */
  function basisQuat(ex, ey, ez) {
    const [m00, m10, m20] = ex
    const [m01, m11, m21] = ey
    const [m02, m12, m22] = ez
    const tr = m00 + m11 + m22
    let q
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2
      q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1 + m00 - m11 - m22) * 2
      q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
    } else if (m11 > m22) {
      const s = Math.sqrt(1 + m11 - m00 - m22) * 2
      q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]
    } else {
      const s = Math.sqrt(1 + m22 - m00 - m11) * 2
      q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]
    }
    return v8(q)
  }

  /** The rotation that turns local +Y onto unit vector `a` (laying a Y-axis template along a pipe). Example: yTo([1,0,0]). */
  function yTo(a) {
    const ref = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    const ez = unit(cross(ref, a))
    return basisQuat(cross(a, ez), a, ez)
  }

  /** Two unit vectors square to axis `a` and to each other (u vertical on a horizontal pipe). Example: across([1,0,0]). */
  function across(a) {
    const u = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
    return [u, cross(a, u)]
  }

  /** A round section for g.sweep / g.loft: [up, width] pairs. In: radius, facets, centre lift. Example: circle(0.084). */
  function circle(r, n = 24, up0 = 0) {
    const out = []
    for (let i = 0; i < n; i++) out.push([r8(up0 + r * Math.cos((2 * PI * i) / n)), r8(r * Math.sin((2 * PI * i) / n))])
    return out
  }

  /** The axis letter a straight, axis-aligned leg runs along. Example: axisOf([0, -0.4, 0]) is 'y'. */
  function axisOf(d) {
    const a = [Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])]
    return a[0] > a[1] && a[0] > a[2] ? 'x' : a[1] > a[2] ? 'y' : 'z'
  }

  // ---- runs: straights and elbows ---------------------------------------------------------------------------------------

  /**
   * Split a polyline into straight legs and long-radius elbows. A corner turns 90 degrees (legs along the axes) or 45
   * degrees (a 45-degree offset leg in an axis plane); its elbow's tangent length is R x tan(turn / 2), so R for a
   * 90-degree elbow and 0.414 R for a 45. In: the corner points, the elbow radius, other radii by corner index (a
   * short-radius elbow). Out: { straights: [[a, b]], arcs: [{ o, u, v, d, r, turn, at }] }; each arc turns from leg
   * direction -u to v about centre o with radius r, its tangent points d from corner `at`. A leg too short for its
   * elbows is clamped here; the tests check that none is.
   * Example: legs([[0,0,0],[1,0,0],[1,1,0]], 0.15) gives two straights and one elbow.
   */
  function legs(pts, R, bendR = {}) {
    const straights = []
    const arcs = []
    let from = pts[0]
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i]
      const u = unit(sub(pts[i - 1], p))
      const v = unit(sub(pts[i + 1], p))
      const turn = PI - Math.acos(Math.max(-1, Math.min(1, dot(u, v))))
      const tanHalf = Math.tan(turn / 2)
      const a = len(sub(pts[i - 1], p))
      const b = len(sub(pts[i + 1], p))
      const d = Math.min((bendR[i] ?? R) * tanHalf, i === 1 ? a : a / 2, i === pts.length - 2 ? b : b / 2)
      const r = d / tanHalf
      straights.push([from, add(p, mul(u, d))])
      arcs.push({ o: add(p, mul(unit(add(u, v)), Math.hypot(r, d))), u, v, d, r, turn, at: p })
      from = add(p, mul(v, d))
    }
    straights.push([from, pts[pts.length - 1]])
    return { straights, arcs }
  }

  /** Points along an elbow's centreline, from its first tangent point to its second. In: an arc from legs(), segments. */
  function arcPoints(arc, seg = 10) {
    const t1 = add(arc.at, mul(arc.u, arc.d))
    const e1 = unit(sub(t1, arc.o))
    // the in-plane direction square to e1, toward the second tangent point
    const e2 = unit(mul(arc.u, -1))
    const out = []
    const n = Math.max(3, Math.round((seg * arc.turn) / (PI / 2)))
    for (let s = 0; s <= n; s++) {
      const t = (s / n) * arc.turn
      out.push(v8(add(arc.o, add(mul(e1, arc.r * Math.cos(t)), mul(e2, arc.r * Math.sin(t))))))
    }
    return out
  }

  /**
   * The unit direction of the run's leg that holds point `p` (a corner counts on both legs; the first wins), or null.
   * In: a run, a point. Out: [x, y, z] or null. Example: legThrough(run, run.pts[0]) is the first leg's direction.
   */
  function legThrough(r, p) {
    for (let i = 0; i + 1 < r.pts.length; i++) {
      const a = r.pts[i]
      const d = sub(r.pts[i + 1], a)
      const t = dot(sub(p, a), d) / dot(d, d)
      if (t >= -1e-9 && t <= 1 + 1e-9 && len(sub(along(a, r.pts[i + 1], t), p)) < 1e-6) return unit(d)
    }
    return null
  }

  /**
   * The parts of a straight leg the pipe is drawn on: the leg less every gap (an inline item) on it.
   * In: the leg's ends, the run's gaps. Out: [[from, to]] stretches.
   */
  function openStretches(a, b, gaps) {
    const d = sub(b, a)
    const L2 = dot(d, d)
    const cuts = []
    for (const [p, q] of gaps) {
      const tp = dot(sub(p, a), d) / L2
      const tq = dot(sub(q, a), d) / L2
      const onLine = len(sub(along(a, b, tp), p)) < 1e-6 && len(sub(along(a, b, tq), q)) < 1e-6
      if (!onLine) continue
      const lo = Math.max(0, Math.min(tp, tq))
      const hi = Math.min(1, Math.max(tp, tq))
      if (hi > lo) cuts.push([lo, hi])
    }
    cuts.sort((x, y) => x[0] - y[0])
    const out = []
    let t = 0
    for (const [lo, hi] of cuts) {
      if (lo > t) out.push([along(a, b, t), along(a, b, lo)])
      t = Math.max(t, hi)
    }
    if (t < 1) out.push([along(a, b, t), b])
    return out
  }

  // ---- flanged joints ------------------------------------------------------------------------------------------------

  /**
   * One side of a flanged joint: whether this code draws its flange, the DN, the paint, its outside diameter, whether
   * it is a valve body's own flange (no hub), and how far its back stands from the gasket plane (for the studs).
   * In: dn, material, options { draw, body, back }. Out: a side record. Example: side(150, 'wwPaintDrink').
   */
  function side(dn, mat, o = {}) {
    const draw = o.draw ?? true
    const t = flangeT(dn)
    return { draw, dn, mat, D: DN[dn].flange, body: o.body === true, back: r8(GASKET / 2 + (o.back ?? t)) }
  }

  /**
   * A flanged joint: two flanges with a gasket between, bolted. In: the gasket plane's centre, the unit axis (side A to
   * side B), the two sides, and `kind` (what it joins, for the tests). Out: the joint record.
   * Example: joint(face, [1, 0, 0], side(150, 'wwPaintRaw'), side(150, 'wwPaintRaw'), 'nozzle:T101_OUTLET').
   */
  function joint(c, a, A, B, kind) {
    const spec = DN[A.dn]
    return { c: v8(c), a: v8(a), A, B, kind, pcd: spec.pcd, bolts: spec.bolts, bolt: spec.bolt, gasketR: r8((spec.pcd - spec.bolt) / 2 - 0.002) }
  }

  // ---- the plan ------------------------------------------------------------------------------------------------------

  /**
   * The whole pipework as data. Pure; wwPipingGeometry draws it, wwPipingRig labels it, the instruments seat on its
   * anchors, and src/core/wwPiping.test.ts checks it.
   * In: nothing (the layout is wwLayout.js). Out: { runs, joints, reducers, tees, items, stands, brackets, legsUnder,
   * trays, smallValves, markers, gullies, channel, quills, anchors }.
   * Example: wwPipingPlan().runs.find((r) => r.id === '150-FW-203') is the filtered-water header.
   */
  function plan() {
    const runs = []
    const joints = []
    const reducers = []
    const tees = []
    const items = []
    const stands = []
    const brackets = []
    const legsUnder = []
    const trays = []
    const smallValves = []
    const markers = []
    const gullies = []
    const quills = []
    const caps = []
    const anchors = {}

    /** A run: its id, service text, DN, paint, corner points; opts { pvc, bendR, from, to } (nozzle names at its ends). */
    const run = (id, service, dn, mat, pts, opts = {}) => {
      const r = { id, service, dn, mat, pts: pts.map(v8), gaps: [], ...opts }
      runs.push(r)
      return r
    }
    /** The point a nozzle's line starts at: the gasket plane plus half a gasket. */
    const face = (name) => {
      const n = wwNozzle(name)
      return v8(add(n.at, mul(n.dir, GASKET / 2)))
    }
    /** A point `dist` out of a nozzle along its direction. */
    const out = (name, dist) => {
      const n = wwNozzle(name)
      return v8(add(n.at, mul(n.dir, dist)))
    }
    /** The flanged joint at a nozzle: the equipment's flange and ours, both drawn here (§11.4). PVC lines use unions. */
    const nozzleJoint = (r, name) => {
      if (DN[r.dn].pvc) return
      const n = wwNozzle(name)
      joints.push(joint(n.at, n.dir, side(r.dn, r.mat), side(r.dn, r.mat), `nozzle:${name}`))
    }
    /** The point a run ends at on an actuated valve W3 bolts to a filter nozzle: its far face's flange. */
    const valveFace = (tag) => {
      const v = wwValve(tag.replace('-', ''))
      return v8(add(v.at, mul(v.dir, v.len / 2 + GASKET)))
    }
    /** A line from nozzle to nozzle (or a free end): the run and its nozzle joints. */
    const line = (id, service, dn, mat, from, mid, to, opts = {}) => {
      const pts = [from ? face(from) : null, ...mid, to ? face(to) : null].filter(Boolean)
      const r = run(id, service, dn, mat, pts, { ...opts, from, to })
      if (from) nozzleJoint(r, from)
      if (to) nozzleJoint(r, to)
      return r
    }

    /**
     * An inline item on run `r`: the pipe stops at its two faces. kind: butterfly (XV-101, a pneumatic wafer valve W3
     * draws), gate, check, globe (hand valves with flanged bodies, stem along `stem`), magmeter (the instruments draw its
     * body and own flanges). The pipe side draws its flanges, the gaskets and the studs; a flanged body's own flanges are
     * drawn with the body.
     * In: run, kind, tag, centre, flow axis letter, options { stem, dn }. Out: the item record.
     */
    const inline = (r, kind, tag, c, axisLetter, o = {}) => {
      const d = legThrough(r, c)
      if (!d) throw new Error(`wwPiping: ${tag} is not on run ${r.id}`)
      const lay = LAY[kind][r.dn]
      if (!lay) throw new Error(`wwPiping: no ${kind} of DN${r.dn}`)
      const a = v8(sub(c, mul(d, lay / 2)))
      const b = v8(add(c, mul(d, lay / 2)))
      const t = flangeT(r.dn)
      if (kind === 'butterfly') {
        // the wafer sits between two pipe flanges; the studs pass both flanges and the body
        r.gaps.push([sub(a, mul(d, GASKET)), add(b, mul(d, GASKET))])
        const pipeA = side(r.dn, r.mat)
        const pipeB = side(r.dn, r.mat)
        const j = joint(c, d, pipeA, pipeB, `wafer:${tag}`)
        j.A = { ...pipeA, back: r8(lay / 2 + GASKET + t) }
        j.B = { ...pipeB, back: r8(lay / 2 + GASKET + t) }
        j.waferPlanes = [v8(sub(a, mul(d, GASKET / 2))), v8(add(b, mul(d, GASKET / 2)))]
        j.waferHalf = r8(lay / 2 + GASKET / 2)
        joints.push(j)
      } else {
        r.gaps.push([a, b])
        const own = kind !== 'magmeter'
        joints.push(joint(sub(a, mul(d, GASKET / 2)), d, side(r.dn, r.mat), side(r.dn, 'wwValveBody', { draw: own, body: true, back: own ? t : 0.02 }), `${kind}:${tag}`))
        joints.push(joint(add(b, mul(d, GASKET / 2)), d, side(r.dn, 'wwValveBody', { draw: own, body: true, back: own ? t : 0.02 }), side(r.dn, r.mat), `${kind}:${tag}`))
      }
      const it = { kind, tag, run: r.id, c: v8(c), axis: axisLetter, d: v8(d), dn: r.dn, lay, stem: v8(o.stem ?? [0, 1, 0]), mat: r.mat }
      if (kind === 'butterfly') it.top = actuatorTop(c, r.dn)
      items.push(it)
      return it
    }
    /**
     * An actuated filter valve W3 bolts onto a filter nozzle (wwValve): this side draws the flange on the nozzle's stub
     * and the pipe's flange on the wafer's far face, the gaskets and the long studs through both. Run `r` ends on the
     * pipe flange's face (its large end, through a concentric reducer, when the valve is bigger than the line).
     * In: the run, the valve tag ('XV-211A'). Out: the item record, with `pipeFace` the run's end point.
     * Example: const v = valveOnNozzle(fw202, 'XV-211A'); v.pipeFace is where 150-FW-202A starts.
     */
    const valveOnNozzle = (r, tag) => {
      const v = wwValve(tag.replace('-', ''))
      const t = flangeT(v.dn)
      const half = v.len / 2
      const ends = [v8(sub(v.at, mul(v.dir, half + GASKET / 2))), v8(add(v.at, mul(v.dir, half + GASKET / 2)))]
      const j = joint(v.at, v.dir, side(v.dn, r.mat, { back: half + GASKET + t }), side(v.dn, r.mat, { back: half + GASKET + t }), `wafer:${tag}`)
      j.waferPlanes = ends
      j.waferHalf = r8(half + GASKET / 2)
      joints.push(j)
      const it = { kind: 'butterfly', tag, run: r.id, c: v8(v.at), axis: axisOf(v.dir), d: v8(v.dir), dn: v.dn, lay: v.len, stem: [0, 1, 0], mat: r.mat, onNozzle: true, pipeFace: v8(add(v.at, mul(v.dir, half + GASKET))), top: actuatorTop(v.at, v.dn) }
      items.push(it)
      return it
    }
    /** A spool break (a flanged joint in a long straight run). */
    const spool = (r, c) => joints.push(joint(c, legThrough(r, c), side(r.dn, r.mat), side(r.dn, r.mat), `spool:${r.id}`))
    /** A tee: its centre, the main's axis letter, the branch's unit direction, sizes and paints. */
    const tee = (c, main, branch, dn, mat, branchMat) => tees.push({ c: v8(c), main, branch: v8(branch), dn, mat, branchMat: branchMat ?? mat })
    /** A reducer from point `from` (small end) to `to` (large end); eccentric > 0 lifts the small end (flat side up). */
    const reducer = (from, to, small, large, mat, eccentric) => reducers.push({ from: v8(from), to: v8(to), rs: DN[small].od / 2, rl: DN[large].od / 2, small, large, eccentric: eccentric ? eccentricRise(large, small) : 0, mat })
    /** A floor or roof stand under a horizontal pipe: base level `base` (hall floor, roof, trench). */
    const stand = (r, c, base = FLOOR_Y) => stands.push({ run: r.id, c: v8(c), axis: axisOf(legThrough(r, c) ?? [1, 0, 0]), dn: r.dn, base })
    /** A bracket from a wall or post: `w` the unit way from the pipe to the wall, `dist` from the pipe's centre to it. */
    const bracket = (r, c, w, dist, o = {}) => brackets.push({ run: r.id, c: v8(c), pipeAxis: axisOf(legThrough(r, c) ?? [0, 1, 0]), w: v8(w), dist: r8(dist), dn: r.dn, ...o })
    /** A dummy leg under an elbow turning up, down to base level `base`. */
    const dummyLeg = (r, corner, base = FLOOR_Y) => legsUnder.push({ run: r.id, c: v8(corner), dn: r.dn, base })
    /** A DN15 vent (+1, on top) or drain (-1, underneath) valve. */
    const smallValve = (r, c, dir) => smallValves.push({ run: r.id, c: v8(c), dir, od: DN[r.dn].od })
    /** A line-ID marker with its flow arrow, its label facing `n`. */
    const marker = (r, c, n) => markers.push({ run: r.id, c: v8(c), n: v8(n) })
    /** A drain drop's end: an air-break tundish over the channel or a floor gully, under the pipe's open end. */
    const gully = (r, at, kind) => gullies.push({ run: r.id, c: v8(at), dn: r.dn, kind })
    /** A continuous galvanised angle tray under a PVC line from a to b (horizontal), clipped. */
    const tray = (a, b) => trays.push({ a: v8(a), b: v8(b) })

    // ============ Stage 1: raw water and intake (PLC-01) ============
    // the raw supply: in through the west wall, XV-101, into T-101's top inlet
    const rw101 = line('100-RW-101', 'RAW WATER', 100, 'wwPaintRaw', 'HALL_RAW_IN', [], 'T101_INLET')
    inline(rw101, 'butterfly', 'XV-101', wwValve('XV101').at, 'x')
    bracket(rw101, [-18.6, 2.9, -6.0], [0, -1, 0], 2.9, { post: true, base: FLOOR_Y })
    marker(rw101, [-18.2, 2.9, -6.0], [0, 0, 1])

    // P-101 suction: T-101's DN150 side outlet, TT-101, a bull-head tee feeding both pumps; each branch's gate valve,
    // a 45-degree offset up to the pump's level and the eccentric reducer onto the DN100 suction
    const sy = wwNozzle('T101_OUTLET').at[1]
    const teeX = -12.4
    const rw102 = line('150-RW-102', 'RAW WATER', 150, 'wwPaintRaw', 'T101_OUTLET', [[teeX, sy, -6.0]], null)
    anchors.TT101 = { c: [-13.05, sy, -6.0], od: DN[150].od, surface: 'top' }
    anchors.AIT101_TAP = { c: [-12.8, sy, -6.0], od: DN[150].od, surface: 'side+z' }
    stand(rw102, [-12.95, sy, -6.0])
    for (const [p, z] of [['A', -7.2], ['B', -4.8]]) {
      const suc = `P101${p}_SUCTION`
      const n = wwNozzle(suc)
      const lineY = r8(n.at[1] - eccentricRise(150, n.dn))
      const red0 = out(suc, flangeT(n.dn) + GASKET / 2)
      const red1 = add(red0, mul(n.dir, REDUCER_LEN[`150x${n.dn}`]))
      const big = v8([red1[0], lineY, red1[2]])
      const rise = r8(lineY - sy)
      const off0 = r8(big[0] - 0.12 - rise)
      const br = run(`150-RW-103${p}`, 'RAW WATER', 150, 'wwPaintRaw', [[teeX, sy, -6.0 + Math.sign(z + 6) * DN[150].teeC], [teeX, sy, z], [off0, sy, z], [r8(off0 + rise), lineY, z], big], { to: suc })
      reducer(v8([red0[0], n.at[1], red0[2]]), big, n.dn, 150, 'wwPaintRaw', true)
      joints.push(joint(n.at, n.dir, side(n.dn, 'wwPaintRaw'), side(n.dn, 'wwPaintRaw'), `nozzle:${suc}`))
      inline(br, 'gate', `HV-101${p}`, [r8(teeX + 0.46), sy, z], 'x', { stem: [0, 1, 0] })
      dummyLeg(br, [teeX, sy, z])
      smallValve(br, [teeX, sy, r8(z - Math.sign(z + 6) * 0.45)], -1)
    }
    tee([teeX, sy, -6.0], 'z', [-1, 0, 0], 150, 'wwPaintRaw')

    // P-101A/B discharges: increaser to DN100, horizontal NRV and gate valve, into the header along z at x -9.4
    const hdrX = -9.4
    const riserX = WW_EQUIPMENT.INTAKE_RISER.at[0]
    const riserZ = WW_EQUIPMENT.INTAKE_RISER.at[2]
    let hdrY = 0
    for (const [p, z] of [['A', -7.2], ['B', -4.8]]) {
      const dis = `P101${p}_DISCHARGE`
      const n = wwNozzle(dis)
      joints.push(joint(n.at, n.dir, side(n.dn, 'wwPaintRaw'), side(n.dn, 'wwPaintRaw'), `nozzle:${dis}`))
      const inc0 = out(dis, flangeT(n.dn) + GASKET / 2)
      const inc1 = add(inc0, [0, REDUCER_LEN[`100x${n.dn}`], 0])
      reducer(inc0, inc1, n.dn, 100, 'wwPaintRaw', false)
      hdrY = r8(inc1[1] + DN[100].elbowR)
      const toHdr = r8(-6.0 + Math.sign(z + 6) * DN[100].teeC)
      const br = run(`100-RW-104${p}`, 'RAW WATER', 100, 'wwPaintRaw', [inc1, [n.at[0], hdrY, z], [hdrX, hdrY, z], [hdrX, hdrY, toHdr]], { from: dis })
      inline(br, 'check', `NRV-101${p}`, [-10.4, hdrY, z], 'x', { stem: [0, 1, 0] })
      inline(br, 'gate', `HV-102${p}`, [-9.86, hdrY, z], 'x', { stem: [0, 1, 0] })
      stand(br, [-10.1, hdrY, z])
      anchors[`PI101${p}`] = { c: [-10.68, hdrY, z], od: DN[100].od, surface: 'top' }
      marker(br, [hdrX, hdrY, p === 'A' ? -6.62 : -5.38], [-1, 0, 0])
    }
    tee([hdrX, hdrY, riserZ], 'z', [1, 0, 0], 100, 'wwPaintRaw')
    // the rising main: from the header tee to the riser, FT-101 on it, into MX-102 (W3's, y 2.5 ... 3.4); from the
    // mixer over the clear-well roof's west edge into T-103's base inlet
    const rw105 = line('100-RW-105', 'RAW WATER', 100, 'wwPaintRaw', null, [[r8(hdrX + DN[100].teeC), hdrY, riserZ], [riserX, hdrY, riserZ]], 'MX102_INLET')
    anchors.PT101 = { c: [-8.95, hdrY, riserZ], od: DN[100].od, surface: 'top' }
    const ft101 = inline(rw105, 'magmeter', 'FT-101', [riserX, 1.7, riserZ], 'y')
    anchors.FT101 = { c: ft101.c, axis: 'y', dn: 100, lay: ft101.lay }
    dummyLeg(rw105, [riserX, hdrY, riserZ])
    bracket(rw105, [riserX, 2.2, riserZ], [1, 0, 0], 0.3, { post: true, base: FLOOR_Y })
    const riseTop = wwNozzle('T103_INLET').at[1]
    const cw106 = line('100-CW-106', 'COAGULATED WATER', 100, 'wwPaintRaw', 'MX102_OUTLET', [[riserX, riseTop, riserZ], [-6.0, riseTop, riserZ], [-6.0, riseTop, -4.0]], 'T103_INLET')
    anchors.MX102 = { c: [riserX, 2.95, riserZ] }
    bracket(cw106, [-7.2, riseTop, riserZ], [0, -1, 0], riseTop, { post: true, base: FLOOR_Y })
    stand(cw106, [-6.0, riseTop, -5.0], ROOF_Y)
    smallValve(cw106, [-6.0, riseTop, -4.7], 1)
    marker(cw106, [-7.7, riseTop, riserZ], [0, 0, 1])

    // T-101's overflow (+3.0) to the floor gully behind it
    const ovN = wwNozzle('T101_OVERFLOW')
    const ov101 = out('T101_OVERFLOW', 0.4)
    const of102 = line(`${ovN.dn}-OF-102`, 'OVERFLOW', ovN.dn, 'wwPaintDrain', 'T101_OVERFLOW', [ov101, [ov101[0], 0.6, ov101[2]]], null)
    gully(of102, [ov101[0], FLOOR_Y, ov101[2]], 'gully')
    bracket(of102, [ov101[0], 1.6, ov101[2]], [0, 0, 1], r8(WW_EQUIPMENT.T101.at[2] - WW_EQUIPMENT.T101.d / 2 - 0.01 - ov101[2]))
    marker(of102, [ov101[0], 2.1, ov101[2]], [0, 0, -1])

    // ============ Stage 2: coagulant (PVC-U) ============
    // suction: the IBC's outlet valve, up inside the bund, round the end of P-102's board and into the dosing head
    const ps = wwNozzle('P102_SUCTION')
    const alX = -13.85
    const alZ = 4.8
    const al110 = line('20-AL-110', 'ALUM', 20, 'wwPvcAlum', 'T102_OUTLET', [[alX, wwNozzle('T102_OUTLET').at[1], 4.0], [alX, ps.at[1], 4.0], [alX, ps.at[1], alZ], [ps.at[0], ps.at[1], alZ]], 'P102_SUCTION', { pvc: true, unions: [[alX, 0.6, 4.0]] })
    marker(al110, [-13.3, ps.at[1], alZ], [0, 0, 1])
    // dosing: up from the head, ball valve and FT-102, along z 4.2 at the quill's height, down the clear-well's west
    // wall, round behind the riser and into the quill from the back
    const qz = wwNozzle('MX102_DOSING_QUILL')
    const dosY = qz.at[1]
    const pd = wwNozzle('P102_DISCHARGE')
    const [pdx, , pdz] = pd.at
    const alWestX = -6.45
    const qBack = r8(qz.at[2] - 0.4)
    const al111 = line('15-AL-111', 'ALUM', 15, 'wwPvcAlum', 'P102_DISCHARGE', [[pdx, dosY, pdz], [alWestX, dosY, pdz], [alWestX, dosY, qBack], [qz.at[0], dosY, qBack]], 'MX102_DOSING_QUILL', { pvc: true, unions: [[pdx, 1.15, pdz]], ballValve: [pdx, 1.3, pdz] })
    anchors.FT102 = { c: [pdx, 1.65, pdz], axis: 'y', dn: 15 }
    tray([pdx, dosY, pdz], [alWestX, dosY, pdz])
    for (const x of [-11.6, -9.3, -7.4]) bracket(al111, [x, dosY, pdz], [0, -1, 0], dosY, { post: true, base: FLOOR_Y })
    bracket(al111, [alWestX, dosY, 2.0], [0, -1, 0], dosY, { post: true, base: FLOOR_Y })
    // brackets to the clear-well's west wall on the baffle lines, clear of its sight windows
    for (const z of [-1.6, -3.2, -4.8]) bracket(al111, [alWestX, dosY, z], [1, 0, 0], r8(CW.x0 - alWestX))
    bracket(al111, [-7.5, dosY, qBack], [0, -1, 0], dosY, { post: true, base: FLOOR_Y })
    tray([alWestX, dosY, pdz], [alWestX, dosY, qBack])
    tray([alWestX, dosY, qBack], [qz.at[0], dosY, qBack])
    marker(al111, [-10.4, dosY, pdz], [0, 0, 1])
    marker(al111, [alWestX, dosY, -2.4], [-1, 0, 0])

    // ============ Stage 3: filtration (PLC-02) ============
    // the flocculator's outlet launder into the influent splitter box: a short flanged spool
    line('200-FL-200', 'FLOCCULATED WATER', 200, 'wwPaintRaw', 'T103_OUTLET', [], 'SPLITTER_IN')
    // influent: from the splitter box's outlet chambers to each filter's inlet nozzle, XV-210x bolted on it. A drops
    // straight in front of F-201A; B steps down past the splitter box (two 1 D elbows between the box and the
    // platform's corner leg), runs along the filters' front at +6.6 and drops to F-201B
    const inA = wwNozzle('F201A_INLET')
    const inB = wwNozzle('F201B_INLET')
    const outA = wwNozzle('SPLITTER_OUT_A')
    const fl201A = run('150-FL-201A', 'FLOCCULATED WATER', 150, 'wwPaintRaw', [face('SPLITTER_OUT_A'), [inA.at[0], outA.at[1], outA.at[2]], [inA.at[0], inA.at[1], outA.at[2]], valveFace('XV-210A')], { from: 'SPLITTER_OUT_A', to: 'F201A_INLET', valve: 'XV-210A' })
    nozzleJoint(fl201A, 'SPLITTER_OUT_A')
    valveOnNozzle(fl201A, 'XV-210A')
    marker(fl201A, [inA.at[0], 6.9, outA.at[2]], [0, 0, 1])
    const outB = wwNozzle('SPLITTER_OUT_B')
    const bX = -0.93
    const bY = 6.6
    const bZ = -3.15
    const shortR = r8(DN[150].elbowR / 1.5)
    const fl201B = run('150-FL-201B', 'FLOCCULATED WATER', 150, 'wwPaintRaw', [face('SPLITTER_OUT_B'), [bX, outB.at[1], outB.at[2]], [bX, bY, outB.at[2]], [bX, bY, bZ], [inB.at[0], bY, bZ], [inB.at[0], inB.at[1], bZ], valveFace('XV-210B')], { from: 'SPLITTER_OUT_B', to: 'F201B_INLET', valve: 'XV-210B', bendR: { 1: shortR, 2: shortR } })
    nozzleJoint(fl201B, 'SPLITTER_OUT_B')
    valveOnNozzle(fl201B, 'XV-210B')
    marker(fl201B, [1.5, bY, bZ], [0, 0, 1])
    // the influent B line is carried on brackets off the filters' front walls (z -4.0)
    for (const x of [0.8, 2.2]) bracket(fl201B, [x, bY, bZ], [0, 0, -1], r8(bZ + 4.0))

    // The gallery in front of the filters (contract §9.2). Each filter's four plenum nozzles face +z at +3.85 with
    // their valves on them; each line leaves its valve forward, then rises in its own z lane to its header along x:
    //   filtered water  header z -3.00, +4.2 (FT-301's), joined from behind through a 45-degree offset
    //   filter-to-waste header z -2.90, +4.75, risers at z -3.35, straight into the FTW weir box
    //   backwash water  header z -3.35, +5.3, risers under it, fed from above at x 1.7
    //   scour air       header z -3.64, +5.6, risers under it, fed from the front at x 1.1
    const LANE = { fw: { z: WW_EQUIPMENT.FT301.at[2], y: WW_EQUIPMENT.FT301.at[1] }, ftw: { z: wwNozzle('FTW_WEIR_BOX_IN').at[2], y: wwNozzle('FTW_WEIR_BOX_IN').at[1], rise: -3.35 }, bw: { z: -3.35, y: 5.3 }, air: { z: -3.64, y: 5.6 } }
    const plenumY = wwNozzle('F201A_OUTLET').at[1]
    for (const p of ['A', 'B']) {
      const x = wwNozzle(`F201${p}_OUTLET`).at[0]
      const vf = valveFace(`XV-211${p}`)
      const rise = r8(LANE.fw.y - plenumY)
      const z0 = -3.62
      const fw202 = run(`150-FW-202${p}`, 'FILTERED WATER', 150, 'wwPaintDrink', [vf, [x, plenumY, z0], [x, LANE.fw.y, r8(z0 + rise)], [x, LANE.fw.y, r8(LANE.fw.z - DN[150].teeC)]], { from: `F201${p}_OUTLET`, valve: `XV-211${p}` })
      valveOnNozzle(fw202, `XV-211${p}`)
      anchors[`AIT203${p}_TAP`] = { c: [x, plenumY, -3.69], od: DN[150].od, surface: 'side+x' }
      tee([x, LANE.fw.y, LANE.fw.z], 'x', [0, 0, -1], 150, 'wwPaintDrink')
      // filter-to-waste: forward, up its riser, forward into the FTW header's side
      const w = wwNozzle(`F201${p}_WASTE`).at[0]
      const ww204 = run(`150-WW-204${p}`, 'TO WASTE', 150, 'wwPaintDrain', [valveFace(`XV-215${p}`), [w, plenumY, LANE.ftw.rise], [w, LANE.ftw.y, LANE.ftw.rise], [w, LANE.ftw.y, r8(LANE.ftw.z - DN[150].teeC)]], { from: `F201${p}_WASTE`, valve: `XV-215${p}` })
      valveOnNozzle(ww204, `XV-215${p}`)
      tee([w, LANE.ftw.y, LANE.ftw.z], 'x', [0, 0, -1], 150, 'wwPaintDrain')
      dummyLeg(ww204, [w, plenumY, LANE.ftw.rise], ROOF_Y)
    }
    // the filtered-water header: capped east end with its vent, FT-301, west past F-201A, back along the corridor west
    // of the platform's legs, and round behind into the outlet weir box's east face
    const fwE = r8(wwNozzle('F201B_OUTLET').at[0] + DN[150].teeC + 0.1)
    caps.push({ c: [fwE, LANE.fw.y, LANE.fw.z], d: [1, 0, 0], dn: 150, mat: 'wwPaintDrink' })
    const corX = -1.0
    const backZ = -6.6
    const boxX = -0.45
    const fw203 = line('150-FW-203', 'FILTERED WATER', 150, 'wwPaintDrink', null, [[fwE, LANE.fw.y, LANE.fw.z], [corX, LANE.fw.y, LANE.fw.z], [corX, LANE.fw.y, backZ], [boxX, LANE.fw.y, backZ], [boxX, LANE.fw.y, wwNozzle('OUTLET_WEIR_BOX_IN').at[2]]], 'OUTLET_WEIR_BOX_IN')
    const ft301 = inline(fw203, 'magmeter', 'FT-301', WW_EQUIPMENT.FT301.at, 'x')
    anchors.FT301 = { c: ft301.c, axis: 'x', dn: 150, lay: ft301.lay }
    smallValve(fw203, [r8(fwE - 0.05), LANE.fw.y, LANE.fw.z], 1)
    for (const x of [2.85, 0.45]) stand(fw203, [x, LANE.fw.y, LANE.fw.z], ROOF_Y)
    for (const z of [-4.8, -6.0]) stand(fw203, [corX, LANE.fw.y, z], ROOF_Y)
    marker(fw203, [2.0, LANE.fw.y, LANE.fw.z], [0, 0, 1])
    marker(fw203, [corX, LANE.fw.y, -5.4], [-1, 0, 0])
    // the filter-to-waste header straight into the FTW weir box (R2), on post brackets in front of it
    const ftwE = r8(wwNozzle('F201B_WASTE').at[0] + DN[150].teeC + 0.1)
    caps.push({ c: [ftwE, LANE.ftw.y, LANE.ftw.z], d: [1, 0, 0], dn: 150, mat: 'wwPaintDrain' })
    const ww205 = line('150-WW-205', 'TO WASTE', 150, 'wwPaintDrain', null, [[ftwE, LANE.ftw.y, LANE.ftw.z]], 'FTW_WEIR_BOX_IN')
    for (const x of [2.75, -0.3]) bracket(ww205, [x, LANE.ftw.y, LANE.ftw.z], [0, 0, 1], 0.35, { post: true, base: ROOF_Y })
    marker(ww205, [1.4, LANE.ftw.y, LANE.ftw.z], [0, 0, 1])
    // the FTW weir box's outlet: west clear of T-103's shell, north over the roof and down the back wall to the drain
    const ftwOut = wwNozzle('FTW_WEIR_BOX_OUT')
    const dropZ = r8(CW.z0 - 0.35)
    const ftwX = r8(ftwOut.at[0] - DN[150].elbowR - 0.006)
    const ww206 = line('150-WW-206', 'TO WASTE', 150, 'wwPaintDrain', 'FTW_WEIR_BOX_OUT', [[ftwX, ftwOut.at[1], ftwOut.at[2]], [ftwX, ftwOut.at[1], dropZ], [ftwX, r8(FLOOR_Y + 0.6 + AIR_BREAK), dropZ]], null)
    gully(ww206, [ftwX, FLOOR_Y, dropZ], 'channel')
    for (const z of [-4.9, -6.9]) stand(ww206, [ftwX, ftwOut.at[1], z], ROOF_Y)
    for (const y of [1.2, 2.6]) bracket(ww206, [ftwX, y, dropZ], [0, 0, 1], r8(CW.z0 - dropZ))
    marker(ww206, [ftwX, ftwOut.at[1], -5.4], [1, 0, 0])

    // backwash water: P-203's suction from the sump through the front wall, gate valve, round the pump's west end, a
    // 45-degree offset up to the pump's level and the eccentric reducer
    const p203s = wwNozzle('P203_SUCTION')
    const bwLineY = r8(p203s.at[1] - eccentricRise(200, p203s.dn))
    const bred0 = out('P203_SUCTION', flangeT(p203s.dn) + GASKET / 2)
    const bred1 = add(bred0, mul(p203s.dir, REDUCER_LEN[`200x${p203s.dn}`]))
    const sumpY = wwNozzle('T301_P203_SUCTION').at[1]
    const bRise = r8(bwLineY - sumpY)
    const bOff = r8(bred1[0] - 0.13 - bRise)
    const bw301 = line('200-BW-301', 'BACKWASH WATER', 200, 'wwPaintDrink', 'T301_P203_SUCTION', [[5.2, sumpY, 1.25], [3.65, sumpY, 1.25], [3.65, sumpY, 2.0], [bOff, sumpY, 2.0], [r8(bOff + bRise), bwLineY, 2.0], v8([bred1[0], bwLineY, 2.0])], null, { to: 'P203_SUCTION' })
    reducer(v8([bred0[0], p203s.at[1], bred0[2]]), v8([bred1[0], bwLineY, 2.0]), p203s.dn, 200, 'wwPaintDrink', true)
    joints.push(joint(p203s.at, p203s.dir, side(p203s.dn, 'wwPaintDrink'), side(p203s.dn, 'wwPaintDrink'), 'nozzle:P203_SUCTION'))
    inline(bw301, 'gate', 'HV-201', [5.2, sumpY, 0.65], 'z', { stem: [0, 1, 0] })
    stand(bw301, [4.4, sumpY, 1.25])
    marker(bw301, [4.75, sumpY, 1.25], [0, 0, 1])
    // P-203's discharge: increaser, NRV, HV-203 (the balancing valve) up from the pump; west along the front at +2.95
    // to x 1.7 (clear of the stair flight on the roof's front strip), up the clear-well's front wall with FT-204, over
    // the roof walkway at +6.0 (its high point, with the air-release vent) and down into the backwash header's tee
    const p203d = wwNozzle('P203_DISCHARGE')
    joints.push(joint(p203d.at, p203d.dir, side(p203d.dn, 'wwPaintDrink'), side(p203d.dn, 'wwPaintDrink'), 'nozzle:P203_DISCHARGE'))
    const pinc0 = out('P203_DISCHARGE', flangeT(p203d.dn) + GASKET / 2)
    const pinc1 = add(pinc0, [0, REDUCER_LEN[`150x${p203d.dn}`], 0])
    reducer(pinc0, pinc1, p203d.dn, 150, 'wwPaintDrink', false)
    const bwX = p203d.at[0]
    const upX = 1.7
    const wallZ = r8(CW.z1 + 0.25)
    const crossY = 6.0
    const lowY = 2.95
    const bw302 = run('150-BW-302', 'BACKWASH WATER', 150, 'wwPaintDrink', [pinc1, [bwX, lowY, 2.0], [upX, lowY, 2.0], [upX, lowY, wallZ], [upX, crossY, wallZ], [upX, crossY, LANE.bw.z], [upX, r8(LANE.bw.y + DN[150].teeC), LANE.bw.z]], { from: 'P203_DISCHARGE' })
    inline(bw302, 'check', 'NRV-203', [bwX, 1.35, 2.0], 'y', { stem: [0, 0, 1] })
    inline(bw302, 'globe', 'HV-203', [bwX, 2.15, 2.0], 'y', { stem: [0, 0, 1] })
    const ft204 = inline(bw302, 'magmeter', 'FT-204', [upX, 4.3, wallZ], 'y')
    anchors.FT204 = { c: ft204.c, axis: 'y', dn: 150, lay: ft204.lay }
    anchors.PI203 = { c: [bwX, r8(pinc0[1] + 0.07), 2.0], od: 0.13, surface: 'front' }
    smallValve(bw302, [upX, crossY, -1.4], 1)
    bracket(bw302, [3.2, lowY, 2.0], [0, -1, 0], lowY, { post: true, base: FLOOR_Y })
    bracket(bw302, [upX, 3.3, wallZ], [0, 0, -1], r8(wallZ - CW.z1))
    bracket(bw302, [upX, 5.0, wallZ], [0, 0, -1], 0.45, { post: true, base: ROOF_Y })
    // over the roof walkway on a goalpost (two posts on the roof, either side of the walkway)
    for (const z of [-0.45, -2.35]) bracket(bw302, [upX, crossY, z], [0, -1, 0], r8(crossY - ROOF_Y), { post: true, base: ROOF_Y })
    marker(bw302, [upX, 5.3, wallZ], [0, 0, 1])
    marker(bw302, [2.6, lowY, 2.0], [0, 0, 1])
    // the backwash header: a tee under the supply, each side down its riser, forward to the reducer onto XV-212x
    tee([upX, LANE.bw.y, LANE.bw.z], 'x', [0, 1, 0], 150, 'wwPaintDrink')
    for (const [p, sgn] of [['A', -1], ['B', 1]]) {
      const x = wwNozzle(`F201${p}_BACKWASH`).at[0]
      const vf = valveFace(`XV-212${p}`)
      const small = v8([vf[0], vf[1], r8(vf[2] + REDUCER_LEN['200x150'])])
      const bw303 = run(`150-BW-303${p}`, 'BACKWASH WATER', 150, 'wwPaintDrink', [[r8(upX + sgn * DN[150].teeC), LANE.bw.y, LANE.bw.z], [x, LANE.bw.y, LANE.bw.z], [x, plenumY, LANE.bw.z], small], { to: `F201${p}_BACKWASH`, valve: `XV-212${p}` })
      reducer(small, vf, 150, wwNozzle(`F201${p}_BACKWASH`).dn, 'wwPaintDrink', false)
      valveOnNozzle(bw303, `XV-212${p}`)
      dummyLeg(bw303, [x, plenumY, LANE.bw.z], ROOF_Y)
    }

    // scour air: B-204's discharge up through its hood, back to the clear-well's front wall, up it and over the roof
    // walkway at +7.8 (above the filters' +7.5 overflow, so water can never back up into the blower), east along the
    // gallery's front at z -2.4, down to +5.6 and back into the air header's tee
    const bd = wwNozzle('B204_DISCHARGE')
    const airX = bd.at[0]
    const airZ = bd.at[2]
    const airWallZ = r8(CW.z1 + 0.3)
    const swanY = 7.8
    const frontZ = -2.4
    const feedX = 1.1
    const as304 = line('100-AS-304', 'SCOUR AIR', 100, 'wwStainless', 'B204_DISCHARGE', [[airX, 2.4, airZ], [airX, 2.4, airWallZ], [airX, swanY, airWallZ], [airX, swanY, frontZ], [feedX, swanY, frontZ], [feedX, LANE.air.y, frontZ], [feedX, LANE.air.y, r8(LANE.air.z + DN[100].teeC)]], null)
    anchors.PT205 = { c: [airX, 3.0, airWallZ], od: DN[100].od, surface: 'front' }
    anchors.PI204 = { c: [airX, 3.35, airWallZ], od: DN[100].od, surface: 'front' }
    bracket(as304, [airX, 2.8, airWallZ], [0, 0, -1], r8(airWallZ - CW.z1))
    for (const y of [5.0, 6.6]) bracket(as304, [airX, y, airWallZ], [0, 0, -1], 0.45, { post: y === 6.6, base: ROOF_Y })
    for (const z of [-0.45, -1.9]) bracket(as304, [airX, swanY, z], [0, -1, 0], r8(swanY - ROOF_Y), { post: true, base: ROOF_Y })
    bracket(as304, [-0.6, swanY, frontZ], [0, -1, 0], r8(swanY - ROOF_Y), { post: true, base: ROOF_Y })
    bracket(as304, [feedX, LANE.air.y, -2.75], [0, -1, 0], r8(LANE.air.y - ROOF_Y), { post: true, base: ROOF_Y })
    marker(as304, [airX, 4.4, airWallZ], [0, 0, 1])
    marker(as304, [0.3, swanY, frontZ], [0, 0, 1])
    tee([feedX, LANE.air.y, LANE.air.z], 'x', [0, 0, 1], 100, 'wwStainless')
    for (const [p, sgn] of [['A', -1], ['B', 1]]) {
      const x = wwNozzle(`F201${p}_AIR`).at[0]
      const as305 = run(`100-AS-305${p}`, 'SCOUR AIR', 100, 'wwStainless', [[r8(feedX + sgn * DN[100].teeC), LANE.air.y, LANE.air.z], [x, LANE.air.y, LANE.air.z], [x, plenumY, LANE.air.z], valveFace(`XV-213${p}`)], { to: `F201${p}_AIR`, valve: `XV-213${p}` })
      valveOnNozzle(as305, `XV-213${p}`)
      dummyLeg(as305, [x, plenumY, LANE.air.z], ROOF_Y)
    }

    // washwater drains and overflows: off each filter's back face, north over the roof's back strip and down the
    // clear-well's back wall into the works drain channel (never into the clear-well)
    for (const p of ['A', 'B']) {
      const dn = wwNozzle(`F201${p}_DRAIN`)
      const vf = valveFace(`XV-214${p}`)
      const bww = run(`250-BWW-306${p}`, 'BACKWASH WASTE', 250, 'wwPaintWaste', [vf, [dn.at[0], dn.at[1], dropZ], [dn.at[0], r8(FLOOR_Y + 0.7 + AIR_BREAK), dropZ]], { from: `F201${p}_DRAIN`, valve: `XV-214${p}` })
      valveOnNozzle(bww, `XV-214${p}`)
      gully(bww, [dn.at[0], FLOOR_Y, dropZ], 'channel')
      stand(bww, [dn.at[0], dn.at[1], -7.6], ROOF_Y)
      for (const y of [1.2, 2.6]) bracket(bww, [dn.at[0], y, dropZ], [0, 0, 1], r8(CW.z0 - dropZ))
      marker(bww, [dn.at[0], 1.9, dropZ], [0, 0, -1])
      const ov = wwNozzle(`F201${p}_OVERFLOW`)
      const of307 = line(`150-OF-307${p}`, 'OVERFLOW', 150, 'wwPaintDrain', `F201${p}_OVERFLOW`, [[ov.at[0], ov.at[1], dropZ], [ov.at[0], r8(FLOOR_Y + 0.6 + AIR_BREAK), dropZ]], null)
      gully(of307, [ov.at[0], FLOOR_Y, dropZ], 'channel')
      bracket(of307, [ov.at[0], ov.at[1], -7.4], [0, -1, 0], r8(ov.at[1] - ROOF_Y), { post: true, base: ROOF_Y })
      for (const y of [1.2, 2.6]) bracket(of307, [ov.at[0], y, dropZ], [0, 0, 1], r8(CW.z0 - dropZ))
      marker(of307, [ov.at[0], 1.9, dropZ], [0, 0, -1])
    }

    // T-103's overflow (+8.25) and T-301's (+3.0), also down the back wall to the channel
    const t103ov = wwNozzle('T103_OVERFLOW')
    const of103 = line('150-OF-103', 'OVERFLOW', 150, 'wwPaintDrain', 'T103_OVERFLOW', [[t103ov.at[0], t103ov.at[1], dropZ], [t103ov.at[0], r8(FLOOR_Y + 0.6 + AIR_BREAK), dropZ]], null)
    gully(of103, [t103ov.at[0], FLOOR_Y, dropZ], 'channel')
    bracket(of103, [t103ov.at[0], t103ov.at[1], -7.6], [0, -1, 0], r8(t103ov.at[1] - ROOF_Y), { post: true, base: ROOF_Y })
    for (const y of [1.2, 2.6]) bracket(of103, [t103ov.at[0], y, dropZ], [0, 0, 1], r8(CW.z0 - dropZ))
    marker(of103, [t103ov.at[0], 1.9, dropZ], [0, 0, -1])
    const t301ov = wwNozzle('T301_OVERFLOW')
    const of302 = line('200-OF-302', 'OVERFLOW', 200, 'wwPaintDrain', 'T301_OVERFLOW', [[t301ov.at[0], t301ov.at[1], dropZ], [t301ov.at[0], r8(FLOOR_Y + 0.7 + AIR_BREAK), dropZ]], null)
    gully(of302, [t301ov.at[0], FLOOR_Y, dropZ], 'channel')
    bracket(of302, [t301ov.at[0], 1.6, dropZ], [0, 0, 1], r8(CW.z0 - dropZ))
    marker(of302, [t301ov.at[0], 2.0, dropZ], [0, 0, -1])

    // ============ Stage 4: hypochlorite (PVC-U) ============
    // suction: from the lance head on T-401's lid, over the pump board to a short manifold in front of the pumps, a
    // drop to each pump's suction valve, which faces -z
    const t4 = wwNozzle('T401_OUTLET')
    const sA = wwNozzle('P401A_SUCTION')
    const sB = wwNozzle('P401B_SUCTION')
    const hsX = sA.at[0]
    const hsY = 2.1
    const hsZ = t4.at[2]
    line('20-HY-401', 'SODIUM HYPOCHLORITE', 20, 'wwPvcHypo', 'T401_OUTLET', [[t4.at[0], hsY, hsZ], [r8(hsX + 0.025), hsY, hsZ]], null, { pvc: true, unions: [[t4.at[0], 1.25, hsZ]] })
    tee([hsX, hsY, hsZ], 'z', [1, 0, 0], 20, 'wwPvcHypo')
    for (const [p, n, sgn] of [['A', sA, -1], ['B', sB, 1]]) {
      const zBack = r8(n.at[2] - 0.3)
      line(`20-HY-401${p}`, 'SODIUM HYPOCHLORITE', 20, 'wwPvcHypo', null, [[hsX, hsY, r8(hsZ + sgn * 0.025)], [hsX, hsY, zBack], [hsX, n.at[1], zBack]], `P401${p}_SUCTION`, { pvc: true })
    }
    // discharges: each pump's ball valve, back toward the board and into the tee under the dosing line
    const hjX = 12.1
    const hjY = 1.45
    const hjZ = r8((sA.at[2] + sB.at[2]) / 2)
    for (const [p, sgn] of [['A', -1], ['B', 1]]) {
      const d = wwNozzle(`P401${p}_DISCHARGE`)
      line(`15-HY-402${p}`, 'SODIUM HYPOCHLORITE', 15, 'wwPvcHypo', `P401${p}_DISCHARGE`, [[d.at[0], hjY, d.at[2]], [hjX, hjY, d.at[2]], [hjX, hjY, r8(hjZ + sgn * 0.025)]], null, { pvc: true, ballValve: [d.at[0], 1.3, d.at[2]] })
    }
    tee([hjX, hjY, hjZ], 'z', [0, 1, 0], 15, 'wwPvcHypo')
    // the dosing line: up, west at +2.65 to the clear-well's east wall, along it, up onto the roof at its back, west
    // along the roof's back strip to x -0.2, up over the outlet weir box and down onto its dose point (§3.6)
    const hq = wwNozzle('OUTLET_WEIR_BOX_DOSE')
    const hyY = 2.65
    const hyX = r8(CW.x1 + 0.25)
    const hyZback = hq.at[2]
    const hyRoofY = 3.78
    const hyUpX = -0.2
    const hyTopY = 5.95
    const hy403 = line('15-HY-403', 'SODIUM HYPOCHLORITE', 15, 'wwPvcHypo', null, [[hjX, r8(hjY + 0.025), hjZ], [hjX, hyY, hjZ], [hyX, hyY, hjZ], [hyX, hyY, hyZback], [hyX, hyRoofY, hyZback], [hyUpX, hyRoofY, hyZback], [hyUpX, hyTopY, hyZback], [hq.at[0], hyTopY, hyZback]], 'OUTLET_WEIR_BOX_DOSE', { pvc: true })
    tray([hjX, hyY, hjZ], [hyX, hyY, hjZ])
    tray([hyX, hyY, hjZ], [hyX, hyY, hyZback])
    for (const x of [10.6, 8.6]) bracket(hy403, [x, hyY, hjZ], [0, -1, 0], hyY, { post: true, base: FLOOR_Y })
    for (const z of [4.6, 2.2]) bracket(hy403, [hyX, hyY, z], [0, -1, 0], hyY, { post: true, base: FLOOR_Y })
    for (const z of [-0.6, -2.9, -5.2]) bracket(hy403, [hyX, hyY, z], [-1, 0, 0], r8(hyX - CW.x1))
    for (const x of [4.2, 1.4]) bracket(hy403, [x, hyRoofY, hyZback], [0, -1, 0], r8(hyRoofY - ROOF_Y), { post: true, base: ROOF_Y })
    bracket(hy403, [-0.7, hyTopY, hyZback], [0, -1, 0], r8(hyTopY - ROOF_Y), { post: true, base: ROOF_Y })
    tray([hyX, hyRoofY, hyZback], [hyUpX, hyRoofY, hyZback])
    marker(hy403, [9.6, hyY, hjZ], [0, 0, 1])
    marker(hy403, [hyX, hyY, -3.0], [1, 0, 0])
    marker(hy403, [3.0, hyRoofY, hyZback], [0, 0, 1])
    quills.push({ c: v8(hq.at), dir: hq.dir, host: 0 })

    // ============ Stage 5: high-lift and the works outlet (PLC-03) ============
    // P-501A/B suctions: out of the sump's east wall, down into the covered trench, north along it, east in its
    // branch to each pump, up, a gate valve and the eccentric reducer
    const trenchX = { A: 6.65, B: 6.95 }
    const pumpZ = { A: WW_EQUIPMENT.P501A.at[2], B: WW_EQUIPMENT.P501B.at[2] }
    for (const p of ['A', 'B']) {
      const wall = `T301_P501${p}_SUCTION`
      const w = wwNozzle(wall)
      const suc = `P501${p}_SUCTION`
      const s = wwNozzle(suc)
      const lineY = r8(s.at[1] - eccentricRise(150, s.dn))
      const red0 = out(suc, flangeT(s.dn) + GASKET / 2)
      const red1 = add(red0, mul(s.dir, REDUCER_LEN[`150x${s.dn}`]))
      const tx = trenchX[p]
      const riseX = 7.6
      const ds = line(`150-DW-501${p}`, 'DRINKING WATER', 150, 'wwPaintDrink', wall, [[tx, w.at[1], w.at[2]], [tx, TRENCH_Y + 0.12, w.at[2]], [tx, TRENCH_Y + 0.12, pumpZ[p]], [riseX, TRENCH_Y + 0.12, pumpZ[p]], [riseX, lineY, pumpZ[p]], v8([red1[0], lineY, pumpZ[p]])], null, { to: suc })
      reducer(v8([red0[0], s.at[1], red0[2]]), v8([red1[0], lineY, pumpZ[p]]), s.dn, 150, 'wwPaintDrink', true)
      joints.push(joint(s.at, s.dir, side(s.dn, 'wwPaintDrink'), side(s.dn, 'wwPaintDrink'), `nozzle:${suc}`))
      inline(ds, 'gate', `HV-501${p}`, [8.1, lineY, pumpZ[p]], 'x', { stem: [0, 1, 0] })
      for (const z of p === 'A' ? [-2.6, -4.6] : [-2.2]) stand(ds, [tx, TRENCH_Y + 0.12, z], TRENCH_Y)
      smallValve(ds, [r8(tx + 0.5), TRENCH_Y + 0.12, pumpZ[p]], -1)
    }
    // the discharges: increaser to DN150, NRV, gate valve, east to the header at x 11.0, then the works outlet main
    const p5hX = 11.0
    const p5hY = 2.05
    for (const p of ['A', 'B']) {
      const dis = `P501${p}_DISCHARGE`
      const n = wwNozzle(dis)
      joints.push(joint(n.at, n.dir, side(n.dn, 'wwPaintDrink'), side(n.dn, 'wwPaintDrink'), `nozzle:${dis}`))
      const i0 = out(dis, flangeT(n.dn) + GASKET / 2)
      const i1 = add(i0, [0, REDUCER_LEN[`150x${n.dn}`], 0])
      reducer(i0, i1, n.dn, 150, 'wwPaintDrink', false)
      const toZ = r8(-5.6 + Math.sign(pumpZ[p] + 5.6) * DN[150].teeC)
      const dd = run(`150-DW-502${p}`, 'DRINKING WATER', 150, 'wwPaintDrink', [i1, [n.at[0], p5hY, pumpZ[p]], [p5hX, p5hY, pumpZ[p]], [p5hX, p5hY, toZ]], { from: dis })
      inline(dd, 'check', `NRV-501${p}`, [n.at[0], 1.4, pumpZ[p]], 'y', { stem: [0, 0, 1] })
      inline(dd, 'gate', `HV-502${p}`, [9.9, p5hY, pumpZ[p]], 'x', { stem: [0, 1, 0] })
      stand(dd, [9.4, p5hY, pumpZ[p]])
      marker(dd, [10.4, p5hY, pumpZ[p]], [0, 0, 1])
      anchors[`PI501${p}`] = { c: [n.at[0], r8(i1[1] + 0.05), pumpZ[p]], od: DN[150].od, surface: 'front' }
    }
    tee([p5hX, p5hY, -5.6], 'z', [1, 0, 0], 150, 'wwPaintDrink')
    const mainY = WW_EQUIPMENT.OUTGOING_MAIN.y
    const mainZ = WW_EQUIPMENT.OUTGOING_MAIN.z
    const dw503 = line('150-DW-503', 'DRINKING WATER', 150, 'wwPaintDrink', null, [[r8(p5hX + DN[150].teeC), p5hY, mainZ], [WW_EQUIPMENT.OUTGOING_MAIN.x0, p5hY, mainZ], [WW_EQUIPMENT.OUTGOING_MAIN.x0, mainY, mainZ]], 'HALL_MAIN_OUT')
    const ft502 = inline(dw503, 'magmeter', 'FT-502', [14.2, mainY, mainZ], 'x')
    anchors.FT502 = { c: ft502.c, axis: 'x', dn: 150, lay: ft502.lay }
    anchors.PT501 = { c: [12.6, mainY, mainZ], od: DN[150].od, surface: 'top' }
    anchors.AIT402_TAP = { c: [13.0, mainY, mainZ], od: DN[150].od, surface: 'side+z' }
    inline(dw503, 'gate', 'HV-503', [17.5, mainY, mainZ], 'x', { stem: [0, 1, 0] })
    for (const x of [12.2, 15.8, 18.6]) stand(dw503, [x, mainY, mainZ])
    dummyLeg(dw503, [WW_EQUIPMENT.OUTGOING_MAIN.x0, mainY, mainZ])
    smallValve(dw503, [p5hX, p5hY, mainZ], 1)
    marker(dw503, [16.6, mainY, mainZ], [0, 0, 1])
    // the wall sleeves with their puddle flanges where the raw supply and the works main pass the building's walls
    const sleeves = ['HALL_RAW_IN', 'HALL_MAIN_OUT'].map((name) => ({ c: v8(wwNozzle(name).at), dir: wwNozzle(name).dir, dn: wwNozzle(name).dn }))

    return { runs, joints, reducers, tees, items, stands, brackets, legsUnder, trays, smallValves, markers, gullies, quills, caps, sleeves, channel: DRAIN_CHANNEL, anchors }
  }

  // ---- drawing -------------------------------------------------------------------------------------------------------

  /**
   * Draw the pipework: pipes, elbows, reducers, valve bodies and actuators merged per material; flanges, gaskets, studs,
   * nuts, weld beads, U-bolts and the supports' standard pieces as instanced banks.
   * In: the geometry builder. Out: MeshPart[].
   * Example: geometry(g) { return [..., ...wwPipingGeometry(g)] } in ww.plant/part.js.
   */
  function geometry(g) {
    const P = plan()
    const B = {}
    const put = (mat, d) => (B[mat] ??= []).push(d)
    const banks = new Map()
    const inst = (key, mat, make, position, quaternion, scale) => {
      const id = `${key}|${mat}`
      if (!banks.has(id)) banks.set(id, { desc: make(), material: mat, instances: [] })
      banks.get(id).instances.push({ position: v8(position), ...(quaternion ? { quaternion } : {}), ...(scale ? { scale: v8(scale) } : {}) })
    }
    const k = { g, put, inst }
    for (const r of P.runs) drawRun(k, r)
    for (const t of P.tees) drawTee(k, t)
    for (const j of P.joints) drawJoint(k, j)
    for (const rd of P.reducers) drawReducer(k, rd)
    for (const it of P.items) drawItem(k, it)
    for (const s of P.stands) floorStand(k, s)
    for (const s of P.legsUnder) dummyLegAt(k, s)
    for (const b of P.brackets) wallBracket(k, b)
    for (const t of P.trays) drawTray(k, t)
    for (const v of P.smallValves) smallValve(k, v)
    for (const gl of P.gullies) drawGully(k, gl)
    for (const q of P.quills) drawQuill(k, q)
    drawChannel(k, P.channel)
    for (const cp of P.caps) drawCap(k, cp)
    for (const sl of P.sleeves) drawSleeve(k, sl)
    for (const m of P.markers) {
      const r = P.runs.find((q) => q.id === m.run)
      const R = DN[r.dn].od / 2
      inst(`band${r.dn}`, 'wwMarkerWhite', () => g.cylinder(R + 0.0015, markerSize(r.dn)[0] + 0.03, [0, 0, 0], { segments: 24 }), m.c, yTo(flowAt(r, m.c)))
    }
    const merged = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
    return [...merged, ...banks.values()]
  }

  /** A line marker's label size by DN: the text a little over half the pipe's diameter high. Example: markerSize(150). */
  function markerSize(dn) {
    if (dn >= 200) return [0.62, 0.09]
    if (dn >= 100) return [0.5, 0.07]
    if (dn >= 50) return [0.38, 0.045]
    return [0.24, 0.026]
  }

  /**
   * One run: its straight lengths (less the inline items' spans), long-radius elbows (socket elbows on PVC), a weld bead
   * at each butt weld (a socket on PVC), and the PVC unions and ball valve. In: the drawing kit, the run.
   */
  function drawRun(k, r) {
    const { g, put, inst } = k
    const spec = DN[r.dn]
    const R = spec.od / 2
    const seg = spec.pvc ? 16 : 28
    const { straights, arcs } = legs(r.pts, spec.elbowR, r.bendR)
    for (const [a, b] of straights) {
      for (const [p, q] of openStretches(a, b, r.gaps)) {
        const l = len(sub(q, p))
        if (l < 1e-4) continue
        put(r.mat, g.cylinder(R, r8(l), v8(along(p, q, 0.5)), { axis: axisOf(sub(q, p)), segments: seg }))
      }
    }
    const ring = spec.pvc
      ? { key: `socket${r.dn}`, make: () => g.cylinder(R + 0.0035, 0.024, [0, 0, 0], { segments: 16 }), off: 0.008 }
      : { key: `weld${r.dn}`, make: () => g.cylinder(R + 0.0016, 0.007, [0, 0, 0], { segments: 28 }), off: 0 }
    for (const arc of arcs) {
      put(r.mat, g.sweep(circle(R, seg), arcPoints(arc), { caps: true, frame: 'transport' }))
      for (const [p, d] of [[add(arc.at, mul(arc.u, arc.d)), arc.u], [add(arc.at, mul(arc.v, arc.d)), arc.v]]) inst(ring.key, r.mat, ring.make, add(p, mul(d, ring.off)), yTo(d))
    }
    for (const u of r.unions ?? []) {
      const d = legThrough(r, u) ?? [0, 1, 0]
      inst(`union${r.dn}`, r.mat, () => g.merge(g.cylinder(R + 0.009, 0.022, [0, 0, 0], { segments: 8 }), g.cylinder(R + 0.006, 0.036, [0, 0, 0], { segments: 16 })), u, yTo(d))
    }
    if (r.ballValve) pvcBallValve(k, r.ballValve, legThrough(r, r.ballValve) ?? [0, 1, 0])
  }

  /** An equal tee's three butt welds (a PVC tee's three sockets). In: the kit, the tee record. */
  function drawTee(k, t) {
    const { g, put, inst } = k
    const spec = DN[t.dn]
    const R = spec.od / 2
    const C = spec.teeC ?? 0.025
    const m = AXIS[t.main]
    if (spec.pvc) {
      put(t.mat, g.cylinder(R + 0.004, 0.06, v8(t.c), { axis: t.main, segments: 16 }))
      put(t.mat, g.cylinder(R + 0.004, 0.03, v8(add(t.c, mul(t.branch, 0.02))), { axis: axisOf(t.branch), segments: 16 }))
      return
    }
    // the tee body over the main's run and the branch's stub
    put(t.mat, g.cylinder(R, r8(2 * C), v8(t.c), { axis: t.main, segments: 28 }))
    put(t.branchMat, g.cylinder(R, r8(C), v8(add(t.c, mul(t.branch, C / 2))), { axis: axisOf(t.branch), segments: 28 }))
    const bead = () => g.cylinder(R + 0.0016, 0.007, [0, 0, 0], { segments: 28 })
    for (const s of [-1, 1]) inst(`weld${t.dn}`, t.mat, bead, add(t.c, mul(m, s * C)), yTo(m))
    inst(`weld${t.dn}`, t.branchMat, bead, add(t.c, mul(t.branch, C)), yTo(t.branch))
  }

  /**
   * A flange as a unit template, raised face up at y = 0: weld-neck (plate and tapered hub) or a valve body's own flange
   * (a plain plate). In: the builder, the DN, whether it is a body flange. Out: a closed lathe.
   */
  function flangeDesc(g, dn, body) {
    const s = DN[dn]
    const D = s.flange
    const T = s.t
    const y0 = -(T + (body ? 0 : s.hubLen))
    return g.lathe([
      [0, y0], [s.od / 2 + (body ? 0.01 : 0.0012), y0], [body ? s.od / 2 + 0.01 : s.hub / 2, -T], [D / 2 - 0.002, -T], [D / 2, -T + 0.002],
      [D / 2, -RF_H - 0.002], [D / 2 - 0.002, -RF_H], [s.rf / 2, -RF_H], [s.rf / 2, 0], [0, 0],
    ], { segments: 40 })
  }

  /** Draw a flanged joint: the flange(s), the gasket, and the studs with a nut at each end, all instanced. */
  function drawJoint(k, j) {
    const { g, inst } = k
    const { c, a, A, B } = j
    // a wafer valve's two pipe flanges stand off its faces; a plain joint's meet at the gasket
    const off = GASKET / 2 + (j.waferHalf ?? 0)
    if (A.draw) inst(`flange${A.dn}-${A.body}`, A.mat, () => flangeDesc(g, A.dn, A.body), sub(c, mul(a, off)), yTo(a))
    if (B.draw) inst(`flange${B.dn}-${B.body}`, B.mat, () => flangeDesc(g, B.dn, B.body), add(c, mul(a, off)), yTo(mul(a, -1)))
    const planes = j.waferPlanes ?? [c]
    for (const p of planes) inst('gasket', 'wwGasket', () => g.cylinder(1, 1, [0, 0, 0], { segments: 32 }), p, yTo(a), [j.gasketR, GASKET, j.gasketR])
    const nut = NUT[j.bolt]
    const [u, v] = across(a)
    const reach = nut.h + 0.004
    const stud = A.back + B.back + 2 * reach
    const q = yTo(a)
    for (let n = 0; n < j.bolts; n++) {
      // bolt holes straddle the centrelines (EN 1092-1)
      const t = ((n + 0.5) * 2 * PI) / j.bolts
      const p = add(c, add(mul(u, (Math.cos(t) * j.pcd) / 2), mul(v, (Math.sin(t) * j.pcd) / 2)))
      inst('stud', 'wwBoltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 8 }), add(p, mul(a, (B.back - A.back) / 2)), q, [j.bolt / 2, stud, j.bolt / 2])
      inst('nut', 'wwBoltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 6 }), sub(p, mul(a, A.back + nut.h / 2)), q, [nut.r, nut.h, nut.r])
      inst('nut', 'wwBoltZinc', () => g.cylinder(1, 1, [0, 0, 0], { segments: 6 }), add(p, mul(a, B.back + nut.h / 2)), q, [nut.r, nut.h, nut.r])
    }
  }

  /**
   * A reducer: concentric (a cone on a riser, a loft on a level line) or eccentric with its flat side up (a loft whose
   * small end is lifted).
   * In: the kit, { from (small end), to (large end), rs, rl, eccentric, mat }.
   */
  function drawReducer(k, rd) {
    const { g, put } = k
    if (rd.eccentric > 0 || Math.abs(rd.from[1] - rd.to[1]) < 1e-9) {
      put(rd.mat, g.loft([circle(rd.rs, 28, 0), circle(rd.rl, 28, -rd.eccentric)], [rd.from, v8([rd.to[0], rd.from[1], rd.to[2]])], { caps: true }))
      return
    }
    const lo = rd.from[1] < rd.to[1] ? rd.from : rd.to
    const hi = lo === rd.from ? rd.to : rd.from
    const rlo = lo === rd.from ? rd.rs : rd.rl
    const rhi = lo === rd.from ? rd.rl : rd.rs
    put(rd.mat, g.lathe([[0, lo[1]], [rlo, lo[1]], [rhi, hi[1]], [0, hi[1]]], { segments: 28, center: [lo[0], 0, lo[2]] }))
  }

  /**
   * An inline item's body, between its faces: a gate or globe valve with bonnet and handwheel, or a swing check valve
   * with its cover. Magmeters are the instruments'; the wafer valves are W3's. In: the kit, the item record.
   */
  function drawItem(k, it) {
    const { g, put } = k
    const s = DN[it.dn]
    const R = s.od / 2
    const ax = it.axis
    const c = it.c
    const st = it.stem
    const at = (dist) => v8(add(c, mul(st, dist)))
    if (it.kind === 'magmeter') return
    // the actuated wafer valves' bodies, actuators and indicators are W3's (wwEquipment.js)
    if (it.kind === 'butterfly') return
    // flanged hand valves: the body between their own flanges
    const bodyLen = r8(it.lay - 2 * s.t)
    if (it.kind === 'check') {
      put('wwValveBody', g.cylinder(r8(R * 1.25), bodyLen, c, { axis: ax, segments: 28 }))
      put('wwValveBody', g.cylinder(r8(R * 1.05), r8(bodyLen * 0.55), at(R * 1.1), { axis: axisOf(st), segments: 24 }))
      put('wwBoltZinc', g.cylinder(r8(R * 1.15), 0.012, at(R * 1.1 + bodyLen * 0.275), { axis: axisOf(st), segments: 24 }))
      return
    }
    // gate and globe: a body, the bonnet up the stem, the stem and the handwheel
    if (it.kind === 'globe') put('wwValveBody', g.transform(g.lathe(globeProfile(R, bodyLen), { segments: 28 }), { rotate: yTo(it.d), translate: c }))
    else put('wwValveBody', g.cylinder(r8(R * 1.18), bodyLen, c, { axis: ax, segments: 28 }))
    const bonnet = r8(R * 2.2 + 0.05)
    put('wwValveBody', g.cylinder(r8(R * 0.75), bonnet, at(R + bonnet / 2 - 0.02), { axis: axisOf(st), segments: 20 }))
    const stemLen = r8(R * 1.2 + 0.08)
    put('wwStainless', g.cylinder(0.012, stemLen, at(R + bonnet + stemLen / 2 - 0.03), { axis: axisOf(st), segments: 10 }))
    const wheelR = r8(Math.max(0.1, R * 1.6))
    const wc = at(R + bonnet + stemLen * 0.6)
    put('wwHandRed', g.transform(g.lathe(circle(0.011, 10).map(([a, b]) => [r8(wheelR + a), b]), { segments: 32 }), { rotate: yTo(st), translate: wc }))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      const [u, v] = across(st)
      const dir = unit(add(mul(u, Math.cos(a)), mul(v, Math.sin(a))))
      put('wwHandRed', g.transform(g.cylinder(0.007, wheelR, [0, 0, 0], { segments: 8 }), { rotate: yTo(dir), translate: v8(add(wc, mul(dir, wheelR / 2))) }))
    }
  }

  /** A globe valve body's revolved profile about its flow axis (local Y): a bulb between the end stubs. */
  function globeProfile(R, L) {
    const h = L / 2
    return [[0, -h], [R * 1.1, -h], [R * 1.1, -h * 0.75], [R * 1.75, -h * 0.35], [R * 1.75, h * 0.35], [R * 1.1, h * 0.75], [R * 1.1, h], [0, h]].map(v8)
  }

  /**
   * A U-bolt clamp template: the pipe along local Z, the support below (-Y), the rod arched over the pipe with a nut on
   * each leg. In: builder, DN. Out: a merged desc.
   */
  function uBoltDesc(g, dn) {
    const R = DN[dn].od / 2
    const rod = dn >= 100 ? 0.008 : dn >= 50 ? 0.006 : 0.004
    const ru = R + rod
    const foot = -(R + 0.016)
    const path = [[ru, foot, 0], [ru, 0, 0]]
    for (let i = 1; i < 12; i++) path.push([ru * Math.cos((PI * i) / 12), ru * Math.sin((PI * i) / 12), 0])
    path.push([-ru, 0, 0], [-ru, foot, 0])
    const nut = (x) => g.cylinder(rod * 1.9, rod * 1.6, [x, foot + 0.004, 0], { segments: 6 })
    return g.merge(g.sweep(circle(rod, 8), path.map(v8), { caps: true, frame: 'transport' }), nut(ru), nut(-ru))
  }

  /** How to turn the U-bolt template for a pipe along `pipeAxis` resting toward `w`. Out: a quaternion. */
  function clampQuat(pipeAxis, w) {
    const ez = AXIS[pipeAxis]
    const ey = mul(w, -1)
    return basisQuat(cross(ey, ez), ey, ez)
  }

  /** The post section of a support by DN (square hollow section side, m). Example: postSize(250) is 0.12. */
  function postSize(dn) {
    if (dn >= 200) return 0.12
    if (dn >= 100) return 0.09
    return 0.06
  }

  /**
   * A stand under a horizontal pipe: anchored base plate, a square hollow post (instanced, scaled to its height), a
   * cross plate, and the U-bolt. In: the kit, { c, axis, dn, base }.
   */
  function floorStand(k, s) {
    const { g, inst } = k
    const R = DN[s.dn].od / 2
    const top = s.c[1] - R
    const [x, , z] = s.c
    const w = postSize(s.dn)
    const cross_ = s.axis === 'x' ? [w + 0.03, 0.012, 2 * R + 0.1] : [2 * R + 0.1, 0.012, w + 0.03]
    inst(`cross${s.dn}${s.axis}`, 'wwGalv', () => g.box(v8(cross_), [0, 0, 0]), [x, top - 0.006, z])
    const p0 = s.base + 0.012
    const p1 = top - 0.012
    inst(`post${w}`, 'wwGalv', () => g.box([w, 1, w], [0, 0, 0]), [x, (p0 + p1) / 2, z], null, [1, r8(p1 - p0), 1])
    basePlate(k, [x, s.base, z], w)
    inst(`ubolt${s.dn}`, 'wwGalv', () => uBoltDesc(g, s.dn), s.c, clampQuat(s.axis, [0, -1, 0]))
  }

  /** An anchored base plate with four anchor bolts, instanced. In: the kit, its foot centre, the post size. */
  function basePlate(k, at, w) {
    const { g, inst } = k
    const b = r8(w + 0.1)
    inst(`base${w}`, 'wwGalv', () => g.box([b, 0.012, b], [0, 0.006, 0]), at)
    inst(`anchors${w}`, 'wwBoltZinc', () => g.merge(...[-1, 1].flatMap((dx) => [-1, 1].map((dz) => g.cylinder(0.007, 0.024, v8([(dx * b) / 2 - dx * 0.025, 0.018, (dz * b) / 2 - dz * 0.025]), { segments: 6 })))), at)
  }

  /** A dummy leg: a galvanised pipe stub under an elbow that turns up, to an anchored base plate. */
  function dummyLegAt(k, s) {
    const { g, inst } = k
    const R = DN[s.dn].od / 2
    const [x, y, z] = s.c
    const y0 = s.base + 0.012
    const y1 = y - R * 0.4
    inst(`leg${s.dn}`, 'wwGalv', () => g.cylinder(r8(R * 0.8), 1, [0, 0, 0], { segments: 20 }), [x, (y0 + y1) / 2, z], null, [1, r8(y1 - y0), 1])
    basePlate(k, [x, s.base, z], postSize(s.dn))
  }

  /**
   * A bracket: a square arm from the wall (or a post's head, or the structure above) to the pipe, the wall plate, and
   * the pipe's U-bolt; a `post` bracket stands on its own post down to `base` instead of a wall plate.
   * In: the kit, { c, pipeAxis, w, dist, dn, post, base }.
   */
  function wallBracket(k, b) {
    const { g, inst } = k
    const R = DN[b.dn].od / 2
    const arm0 = R + 0.016
    const armLen = b.dist - arm0
    const t = postSize(b.dn) * 0.6
    const q = yTo(b.w)
    if (b.post) {
      // the post from the base up to the pipe's underside (or beside it), its cross plate and the clamp
      const [x, y, z] = b.c
      const w = postSize(b.dn)
      const down = b.w[1] < -0.5
      const px = down ? x : x + b.w[0] * b.dist
      const pz = down ? z : z + b.w[2] * b.dist
      const top = down ? y - R - 0.012 : y + 0.1
      const p0 = b.base + 0.012
      inst(`post${w}`, 'wwGalv', () => g.box([w, 1, w], [0, 0, 0]), [px, (p0 + top) / 2, pz], null, [1, r8(top - p0), 1])
      basePlate(k, [px, b.base, pz], w)
      if (down) inst(`capPlate${b.dn}`, 'wwGalv', () => g.box([r8(2 * R + 0.1), 0.012, r8(2 * R + 0.1)], [0, 0, 0]), [x, y - R - 0.006, z])
      else inst('arm', 'wwGalv', () => g.box([1, 1, 1], [0, 0, 0]), add(b.c, mul(b.w, (arm0 + b.dist) / 2)), q, [t, r8(b.dist - arm0), t])
      inst(`ubolt${b.dn}`, 'wwGalv', () => uBoltDesc(g, b.dn), b.c, clampQuat(b.pipeAxis, down ? [0, -1, 0] : b.w))
      return
    }
    if (armLen > 0.005) inst('arm', 'wwGalv', () => g.box([1, 1, 1], [0, 0, 0]), add(b.c, mul(b.w, arm0 + armLen / 2)), q, [t, r8(armLen), t])
    inst('wallPlate', 'wwGalv', () => g.box([0.14, 0.01, 0.12], [0, 0, 0]), add(b.c, mul(b.w, b.dist - 0.005)), q)
    inst(`ubolt${b.dn}`, 'wwGalv', () => uBoltDesc(g, b.dn), b.c, clampQuat(b.pipeAxis, b.w))
  }

  /** A galvanised angle tray under a PVC line, with a clip every 0.5 m. In: the kit, { a, b }. */
  function drawTray(k, t) {
    const { g, put, inst } = k
    const d = sub(t.b, t.a)
    const L = len(d)
    const ax = axisOf(d)
    const mid = along(t.a, t.b, 0.5)
    const base = add(mid, [0, -0.022, 0])
    const sz = ax === 'x' ? [L + 0.06, 0.003, 0.05] : [0.05, 0.003, L + 0.06]
    put('wwGalv', g.box(v8(sz), v8(base)))
    const lip = ax === 'x' ? [L + 0.06, 0.03, 0.003] : [0.003, 0.03, L + 0.06]
    put('wwGalv', g.box(v8(lip), v8(add(base, ax === 'x' ? [0, 0.015, -0.025] : [-0.025, 0.015, 0]))))
    const n = Math.max(1, Math.round(L / 0.5))
    for (let i = 0; i <= n; i++) inst('clip', 'wwPvcGrey', () => g.cylinder(0.015, 0.016, [0, 0, 0], { segments: 12 }), along(t.a, t.b, i / n), yTo(unit(d)))
  }

  /** A DN15 vent (on the pipe's top) or drain (underneath): a nipple, a ball valve with its red lever, and a plug. */
  function smallValve(k, v) {
    const { g, put } = k
    const s = v.dir
    const at = (h) => v8([v.c[0], v.c[1] + s * (v.od / 2 + h), v.c[2]])
    put('wwStainless', g.cylinder(SMALL_R, 0.045, at(0.018), { segments: 14 }))
    put('wwStainless', g.cylinder(0.017, 0.05, at(0.062), { segments: 6 }))
    put('wwStainless', g.cylinder(0.02, 0.026, at(0.062), { segments: 18 }))
    put('wwHandRed', g.box([0.012, 0.008, 0.11], at(0.062).map((c, i) => (i === 2 ? c + 0.055 : i === 1 ? c + s * 0.026 : c))))
    put('wwGalv', g.cylinder(0.012, 0.014, at(0.095), { segments: 6 }))
  }

  /** A PVC-U ball valve with its red handle. In: the kit, its centre, the line's direction. */
  function pvcBallValve(k, p, d) {
    const { g, put } = k
    const ax = axisOf(d)
    put('wwPvcGrey', g.cylinder(0.024, 0.07, v8(p), { axis: ax, segments: 16 }))
    put('wwPvcGrey', g.cylinder(0.019, 0.1, v8(p), { axis: ax, segments: 8 }))
    put('wwHandRed', g.box([0.012, 0.012, 0.075], v8([p[0], p[1], p[2] + 0.055])))
  }

  /**
   * A drain drop's receiver: a galvanised air-break tundish on the channel's grating, or a floor gully with its grating
   * beside a tank. In: the kit, { c (on the floor under the drop), dn, kind }.
   */
  function drawGully(k, gl) {
    const { g, put } = k
    const R = DN[gl.dn].od / 2
    const [x, , z] = gl.c
    const top = gl.kind === 'channel' ? 0.6 : 0.45
    const rim = r8(R + 0.09)
    put('wwGalv', g.lathe([[0, 0.02], [R * 0.7, 0.02], [rim, r8(top - 0.12)], [rim, top], [r8(rim - 0.006), top], [r8(R * 0.7 - 0.006), 0.026], [0, 0.026]], { segments: 28, center: [x, 0, z] }))
    put('wwGalv', g.cylinder(r8(R * 0.55), 0.04, [x, 0.02, z], { segments: 20 }))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      put('wwGalv', g.box([0.03, r8(top - 0.12), 0.03], v8([x + rim * 0.85 * Math.cos(a), (top - 0.12) / 2, z + rim * 0.85 * Math.sin(a)])))
    }
    if (gl.kind === 'gully') {
      put('wwConcrete', g.box([0.6, 0.02, 0.6], [x, 0.01, z]))
      put('wwGrating', g.box([0.4, 0.006, 0.4], [x, 0.023, z]))
    }
  }

  /** The works drain channel's grating along the clear-well's back wall. In: the kit, the channel record. */
  function drawChannel(k, ch) {
    const { g, put } = k
    put('wwConcrete', g.box([r8(ch.x1 - ch.x0 + 0.2), 0.02, r8(ch.width + 0.2)], [r8((ch.x0 + ch.x1) / 2), 0.01, ch.z]))
    put('wwGrating', g.box([r8(ch.x1 - ch.x0), 0.008, ch.width], [r8((ch.x0 + ch.x1) / 2), 0.024, ch.z]))
  }

  /** A butt-welded pipe cap (a dished end) closing a header. In: the kit, { c (the weld), d (outward), dn, mat }. */
  function drawCap(k, cp) {
    const { g, put } = k
    const R = DN[cp.dn].od / 2
    const prof = [[0, 0], [R, 0], [R, R * 0.35], [R * 0.75, R * 0.62], [0, R * 0.7]].map(v8)
    put(cp.mat, g.transform(g.lathe(prof, { segments: 28 }), { rotate: yTo(cp.d), translate: cp.c }))
  }

  /**
   * A wall sleeve where a line passes the building's cladding: a steel sleeve round the pipe through the wall with a
   * puddle flange on its inner face, and the packing ring between. In: the kit, { c (the wall face), dir (out), dn }.
   */
  function drawSleeve(k, sl) {
    const { g, put } = k
    const R = DN[sl.dn].od / 2
    const ax = axisOf(sl.dir)
    put('wwGalv', g.cylinder(r8(R + 0.03), 0.3, v8(add(sl.c, mul(sl.dir, 0.05))), { axis: ax, segments: 28 }))
    put('wwGalv', g.cylinder(r8(R + 0.12), 0.012, v8(sub(sl.c, mul(sl.dir, 0.1))), { axis: ax, segments: 28 }))
    put('wwGasket', g.cylinder(r8(R + 0.024), 0.02, v8(sub(sl.c, mul(sl.dir, 0.095))), { axis: ax, segments: 28 }))
  }

  /** A stainless injection quill at a dosing point. In: the kit, { c, dir }. */
  function drawQuill(k, q) {
    const { g, put } = k
    const ax = axisOf(q.dir)
    put('wwStainless', g.cylinder(0.022, 0.05, v8(sub(q.c, mul(q.dir, 0.025))), { axis: ax, segments: 16 }))
    put('wwStainless', g.cylinder(0.03, 0.012, v8(sub(q.c, mul(q.dir, 0.004))), { axis: ax, segments: 6 }))
  }

  // ---- labels --------------------------------------------------------------------------------------------------------

  /**
   * The flow direction at a line marker, which must sit on the run's straight pipe.
   * In: a run, the marker's centre. Out: the unit direction; throws if the marker is off the run.
   */
  function flowAt(r, c) {
    const d = legThrough(r, c)
    if (!d) throw new Error(`wwPiping: marker at ${c} is not on run ${r.id}`)
    return d
  }

  /**
   * The line markers' label links: one plate on each white band, reading along the pipe with the flow arrow, e.g.
   * "FILTERED WATER  150-FW-203  →"; on a vertical pipe the text reads upward. In: nothing. Out: rig links lblPipe1, ...
   * Example: wwPipingRig().links[0].shape.text.
   */
  function links() {
    const P = plan()
    return P.markers.map((m, i) => {
      const r = P.runs.find((q) => q.id === m.run)
      const size = markerSize(r.dn)
      const flow = flowAt(r, m.c)
      const n = m.n
      let t
      if (Math.abs(flow[1]) > 0.5) t = UP
      else {
        const right = cross(UP, n)
        t = dot(flow, right) >= 0 ? flow : mul(flow, -1)
      }
      const forward = dot(flow, t) > 0
      const text = forward ? `${r.service}  ${r.id}  →` : `←  ${r.service}  ${r.id}`
      return {
        name: `lblPipe${i + 1}`,
        shape: { kind: 'label', text, size, color: [0.03, 0.03, 0.05] },
        offset: v8(add(m.c, mul(n, DN[r.dn].od / 2 + 0.0035))),
        quat: basisQuat(t, cross(n, t), n),
        collision: 'none',
      }
    })
  }

  return { DN, LAY, MATERIALS, GASKET, flangeT, eccentricRise, plan, geometry, links, legs, legThrough }
})()

/** Pipe, flange and fitting sizes by DN (see the table's comment in the closure). */
const WW_PIPE_DN = WW_PIPING.DN
/** Valve and inline-item lay lengths, face to face, by kind and DN (EN 558, ISO 13359). */
/** The materials the pipework draws in; wwInstruments.js ships them in WW_INSTRUMENT_MATERIALS (manifest `materials`). */
/** A flange's thickness by DN. Example: wwFlangeT(150) is 0.022. */
const wwFlangeT = WW_PIPING.flangeT
/** How far a flat-side-up eccentric reducer lifts its small end. Example: wwEccentricRise(150, 100) is 0.027. */
/** The pipework as data (runs, joints, items, supports, markers, anchors). Example: wwPipingPlan().anchors.FT301. */
const wwPipingPlan = WW_PIPING.plan
/** A run's straight legs and elbows. Example: wwPipeLegs(run.pts, WW_PIPE_DN[run.dn].elbowR). */
/** The unit direction of a run's leg through a point, or null. */

/**
 * The pipework's rig links: the line markers' label plates (the bands are drawn in the geometry).
 * In: nothing. Out: { links }.
 * Example: rig() { return { links: [..., ...wwPipingRig().links], ... } } in ww.plant/part.js.
 */

/**
 * The pipework's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwPipingGeometry(g)] } in ww.plant/part.js.
 */
function wwPipingGeometry(g) {
  return WW_PIPING.geometry(g)
}

/** The layout facts the routing keeps clear of (§9): walkways, wall columns, doors, the hall. For the tests. */

// ---- from ../_shared/wwInstruments.js ----
// (the part's modules are joined into one scope, so every private name lives in this closure)
const WW_INSTR = (() => {
  const PI = Math.PI
  const f8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
  const f8v = (p) => p.map(f8)
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s]
  // water's hydrostatic gradient (bar per metre of head, rho g at 15 °C)
  const BAR_PER_M = 0.0981

  // ---- the I/O list ------------------------------------------------------------------------------------------------

  /**
   * Every §6.2 transmitter and §6.3 switch or feedback: its PLC and I/O point, as wwTags.json gives them (the test
   * compares). Example: WW_IO.DPT202A is ['PLC-02', 'RIO-02 AI-1.2'].
   */
  const IO = {
    LT101: ['PLC-01', 'PLC-01 AI-4.0'], FT101: ['PLC-01', 'RIO-01 AI-1.0'], PT101: ['PLC-01', 'RIO-01 AI-1.1'], AIT101: ['PLC-01', 'RIO-01 AI-1.2'],
    TT101: ['PLC-01', 'PLC-01 AI-4.1'], FT102: ['PLC-01', 'RIO-01 AI-1.3'], LT102: ['PLC-01', 'RIO-01 AI-1.4'],
    P101A_CUR: ['PLC-01', 'VFD-101A PN'], P101B_CUR: ['PLC-01', 'VFD-101B PN'],
    P101A_VIB_VEL: ['PLC-01', 'RIO-01 AI-2.0'], P101A_VIB_HF: ['PLC-01', 'RIO-01 AI-2.1'], P101A_TBRG: ['PLC-01', 'RIO-01 AI-2.2'],
    P101B_VIB_VEL: ['PLC-01', 'RIO-01 AI-2.3'], P101B_VIB_HF: ['PLC-01', 'RIO-01 AI-2.4'], P101B_TBRG: ['PLC-01', 'RIO-01 AI-2.5'],
    M103_CUR: ['PLC-01', 'VFD-103 PN'], M103_VIB_VEL: ['PLC-01', 'PLC-01 AI-4.3'], M103_VIB_GMF: ['PLC-01', 'PLC-01 AI-4.2'],
    ZSO101: ['PLC-01', 'PLC-01 DI-2.0'], LSHH101: ['PLC-01', 'PLC-01 DI-2.1'], P101A_RUNNING: ['PLC-01', 'PLC-01 DI-2.2'], P101B_RUNNING: ['PLC-01', 'PLC-01 DI-2.3'],
    P101A_FLT: ['PLC-01', 'PLC-01 DI-2.4'], P101B_FLT: ['PLC-01', 'PLC-01 DI-2.5'], M103_FLT: ['PLC-01', 'VFD-103 PN'], P102_RUNNING: ['PLC-01', 'RIO-01 DI-3.0'],
    M103_RUNNING: ['PLC-01', 'PLC-01 DI-2.6'], LSHH301_HW: ['PLC-01', 'PLC-01 DI-2.7'],
    LT201A: ['PLC-02', 'RIO-02 AI-1.0'], LT201B: ['PLC-02', 'RIO-02 AI-1.1'], DPT202A: ['PLC-02', 'RIO-02 AI-1.2'], DPT202B: ['PLC-02', 'RIO-02 AI-1.3'],
    AIT203A: ['PLC-02', 'RIO-02 AI-1.4'], AIT203B: ['PLC-02', 'RIO-02 AI-1.5'], FT204: ['PLC-02', 'PLC-02 AI-4.0'], PT205: ['PLC-02', 'PLC-02 AI-4.1'],
    PT206: ['PLC-02', 'PLC-02 AI-4.2'], P203_CUR: ['PLC-02', 'PLC-02 AI-4.3 (MCC CT)'], P203_VIB_VEL: ['PLC-02', 'PLC-02 AI-5.0'], P203_VIB_HF: ['PLC-02', 'PLC-02 AI-5.1'],
    P203_TBRG: ['PLC-02', 'PLC-02 AI-5.2'], B204_CUR: ['PLC-02', 'PLC-02 AI-4.4 (MCC CT)'], B204_VIB_VEL: ['PLC-02', 'PLC-02 AI-5.3'], B204_VIB_HF: ['PLC-02', 'PLC-02 AI-5.4'],
    B204_TBRG: ['PLC-02', 'PLC-02 AI-5.5'],
    ZSC210A: ['PLC-02', 'RIO-02 DI-2.0'], ZSC211A: ['PLC-02', 'RIO-02 DI-2.1'], ZSC212A: ['PLC-02', 'RIO-02 DI-2.2'], ZSC213A: ['PLC-02', 'RIO-02 DI-2.3'],
    ZSC214A: ['PLC-02', 'RIO-02 DI-2.4'], ZSC215A: ['PLC-02', 'RIO-02 DI-2.5'], ZSC210B: ['PLC-02', 'RIO-02 DI-3.0'], ZSC211B: ['PLC-02', 'RIO-02 DI-3.1'],
    ZSC212B: ['PLC-02', 'RIO-02 DI-3.2'], ZSC213B: ['PLC-02', 'RIO-02 DI-3.3'], ZSC214B: ['PLC-02', 'RIO-02 DI-3.4'], ZSC215B: ['PLC-02', 'RIO-02 DI-3.5'],
    P203_RUNNING: ['PLC-02', 'PLC-02 DI-2.0'], B204_RUNNING: ['PLC-02', 'PLC-02 DI-2.1'], LSLL301_HW: ['PLC-02', 'PLC-02 DI-2.2'],
    LT301: ['PLC-03', 'PLC-03 AI-4.0'], FT301: ['PLC-03', 'PLC-03 AI-4.1'], AIT401: ['PLC-03', 'RIO-03 AI-1.0'], AIT402: ['PLC-03', 'RIO-03 AI-1.1'],
    AIT403: ['PLC-03', 'RIO-03 AI-1.2'], LT401: ['PLC-03', 'RIO-03 AI-1.3'], PT501: ['PLC-03', 'PLC-03 AI-4.2'], FT502: ['PLC-03', 'PLC-03 AI-4.3'],
    P501A_CUR: ['PLC-03', 'VFD-501A PN'], P501B_CUR: ['PLC-03', 'VFD-501B PN'],
    P501A_VIB_VEL: ['PLC-03', 'PLC-03 AI-5.0'], P501A_VIB_HF: ['PLC-03', 'PLC-03 AI-5.1'], P501A_TBRG: ['PLC-03', 'PLC-03 AI-5.2'],
    P501B_VIB_VEL: ['PLC-03', 'PLC-03 AI-5.3'], P501B_VIB_HF: ['PLC-03', 'PLC-03 AI-5.4'], P501B_TBRG: ['PLC-03', 'PLC-03 AI-5.5'],
    LSHH301: ['PLC-03', 'PLC-03 DI-2.0'], LSLL301: ['PLC-03', 'PLC-03 DI-2.1'], P401A_RUNNING: ['PLC-03', 'RIO-03 DI-2.0'], P401B_RUNNING: ['PLC-03', 'RIO-03 DI-2.1'],
    P501A_RUNNING: ['PLC-03', 'PLC-03 DI-2.2'], P501B_RUNNING: ['PLC-03', 'PLC-03 DI-2.3'], P501A_FLT: ['PLC-03', 'PLC-03 DI-2.4'], P501B_FLT: ['PLC-03', 'PLC-03 DI-2.5'],
  }
  // the switches and feedbacks among them (BOOL); the rest are REAL transmitters with a _Q quality bit
  const isSwitch = (t) => /^(ZS[OC]|LS|.*_RUNNING$|.*_FLT$)/.test(t) || t.endsWith('_RUNNING') || t.endsWith('_FLT')

  /**
   * A bubble's second line: the PLC and the I/O points its tags are wired to, the points after the first shortened
   * when they share a station. In: the bare tags. Out: text.
   * Example: ioCaption(['P101A_VIB_VEL', 'P101A_VIB_HF']) is 'PLC-01 · RIO-01 AI-2.0/2.1'; ioCaption(['LSHH301',
   * 'LSHH301_HW']) is 'PLC-03 DI-2.0 · PLC-01 DI-2.7'.
   */
  function ioCaption(tags) {
    if (tags.length === 0) return 'local gauge · not wired'
    const groups = []
    for (const t of tags) {
      const [plc, io] = IO[t]
      const cut = io.indexOf(' ')
      const station = io.slice(0, cut)
      const point = io.slice(cut + 1)
      let grp = groups.find((x) => x.plc === plc && x.station === station)
      if (!grp) groups.push((grp = { plc, station, points: [] }))
      if (!grp.points.includes(point)) grp.points.push(point)
    }
    const multiPlc = new Set(groups.map((x) => x.plc)).size > 1
    return groups
      .map((x, i) => {
        const pts = x.points.map((p, k) => (k === 0 ? p : p.replace(/^[A-Z]+-/, ''))).filter(Boolean).join('/')
        const where = x.station === x.plc ? `${x.station} ${pts}` : `${x.station}${pts ? ` ${pts}` : ''}`
        return i === 0 && !multiPlc && x.station !== x.plc ? `${x.plc} · ${where}` : where
      })
      .join(' · ')
  }

  // ---- the instruments ------------------------------------------------------------------------------------------------

  // Tag bubble rim colours, one per measured variable (linear r,g,b, as WTP-B's), and the legend's words for them.
  const KIND = {
    pressure: { color: [0.95, 0.32, 0.02], legend: 'PT · DPT · PI   pressure' },
    flow: { color: [0.02, 0.3, 0.95], legend: 'FT   flow' },
    level: { color: [0.08, 0.6, 0.1], legend: 'LT   level' },
    temperature: { color: [0.8, 0.03, 0.02], legend: 'TT   temperature' },
    vibration: { color: [0.42, 0.08, 0.72], legend: 'VT   vibration' },
    current: { color: [0.05, 0.55, 0.6], legend: 'IT   motor current · drive state' },
    analysis: { color: [0.92, 0.7, 0.02], legend: 'AIT   analysis' },
    switch: { color: [0.42, 0.45, 0.48], legend: 'LSHH · LSLL · ZSO · ZSC   switches' },
  }

  /** A number with fixed decimals, or the dashes a display shows for a value it cannot read. */
  const fmt = (v, d) => (Number.isFinite(v) ? v.toFixed(d) : '----')
  /** A drive's state from its run and fault contacts. */
  const drive = (s, m) => (s[`${m}_FLT`] ? 'FAULT' : s[`${m}_RUNNING`] ? 'RUN' : 'stop')

  /**
   * Every instrument with a bubble: id (the display, lamp and link stem), the ISA tag, the kind, the bare tags it is
   * wired to, what its bubble shows from `s` (the tags as the PLC reads them, and the gauges' readings as PI101A, ...),
   * and the bubble's width when it carries more than one value.
   */
  const LIST = [
    // PLC-01
    { id: 'LT101', tag: 'LT-101', kind: 'level', io: ['LT101'], value: (s) => `${fmt(s.LT101, 1)} %` },
    { id: 'LSHH101', tag: 'LSHH-101', kind: 'switch', io: ['LSHH101'], value: (s) => (s.LSHH101 ? 'TRIP' : 'normal') },
    { id: 'ZSO101', tag: 'ZSO-101', kind: 'switch', io: ['ZSO101'], value: (s) => (s.ZSO101 ? 'OPEN' : 'not open') },
    { id: 'TT101', tag: 'TT-101', kind: 'temperature', io: ['TT101'], value: (s) => `${fmt(s.TT101, 1)} °C` },
    { id: 'AIT101', tag: 'AIT-101', kind: 'analysis', io: ['AIT101'], value: (s) => `${fmt(s.AIT101, 2)} NTU` },
    { id: 'PT101', tag: 'PT-101', kind: 'pressure', io: ['PT101'], value: (s) => `${fmt(s.PT101, 2)} bar` },
    { id: 'FT101', tag: 'FT-101', kind: 'flow', io: ['FT101'], value: (s) => `${fmt(s.FT101, 1)} m³/h` },
    { id: 'FT102', tag: 'FT-102', kind: 'flow', io: ['FT102'], value: (s) => `${fmt(s.FT102, 2)} L/h` },
    { id: 'LT102', tag: 'LT-102', kind: 'level', io: ['LT102'], value: (s) => `${fmt(s.LT102, 1)} %` },
    { id: 'P102', tag: 'P-102', kind: 'current', io: ['P102_RUNNING'], value: (s) => (s.P102_RUNNING ? 'RUN' : 'stop') },
    ...['A', 'B'].flatMap((x) => machine(`P101${x}`, `101${x}`, 2)),
    { id: 'VT103', tag: 'VT-103', kind: 'vibration', io: ['M103_VIB_VEL', 'M103_VIB_GMF'], value: (s) => `${fmt(s.M103_VIB_VEL, 2)} mm/s  GMF ${fmt(s.M103_VIB_GMF, 2)}`, w: 0.74 },
    { id: 'IT103', tag: 'IT-103', kind: 'current', io: ['M103_CUR', 'M103_RUNNING', 'M103_FLT'], value: (s) => `${fmt(s.M103_CUR, 2)} A  ${drive(s, 'M103')}`, w: 0.62 },
    { id: 'PI101A', tag: 'PI-101A', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI101A, 2)} bar` },
    { id: 'PI101B', tag: 'PI-101B', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI101B, 2)} bar` },
    // PLC-02
    ...['A', 'B'].flatMap((x) => [
      { id: `LT201${x}`, tag: `LT-201${x}`, kind: 'level', io: [`LT201${x}`], value: (s) => `${fmt(s[`LT201${x}`], 1)} %` },
      { id: `DPT202${x}`, tag: `DPT-202${x}`, kind: 'pressure', io: [`DPT202${x}`], value: (s) => `${fmt(s[`DPT202${x}`], 3)} bar` },
      { id: `AIT203${x}`, tag: `AIT-203${x}`, kind: 'analysis', io: [`AIT203${x}`], value: (s) => `${fmt(s[`AIT203${x}`], 3)} NTU` },
      ...['210', '211', '212', '213', '214', '215'].map((v) => ({ id: `ZSC${v}${x}`, tag: `ZSC-${v}${x}`, kind: 'switch', io: [`ZSC${v}${x}`], value: (s) => (s[`ZSC${v}${x}`] ? 'CLOSED' : 'not closed') })),
    ]),
    { id: 'FT204', tag: 'FT-204', kind: 'flow', io: ['FT204'], value: (s) => `${fmt(s.FT204, 1)} m³/h` },
    { id: 'PT205', tag: 'PT-205', kind: 'pressure', io: ['PT205'], value: (s) => `${fmt(s.PT205, 3)} bar` },
    { id: 'PT206', tag: 'PT-206', kind: 'pressure', io: ['PT206'], value: (s) => `${fmt(s.PT206, 1)} mbar` },
    ...machine('P203', '203', 2),
    ...machine('B204', '204', 2),
    { id: 'PI203', tag: 'PI-203', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI203, 2)} bar` },
    { id: 'PI204', tag: 'PI-204', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI204, 2)} bar` },
    // PLC-03 (and the clear-well switches' hardwired copies)
    { id: 'LT301', tag: 'LT-301', kind: 'level', io: ['LT301'], value: (s) => `${fmt(s.LT301, 1)} %` },
    { id: 'LSHH301', tag: 'LSHH-301', kind: 'switch', io: ['LSHH301', 'LSHH301_HW'], value: (s) => (s.LSHH301 || s.LSHH301_HW ? 'TRIP' : 'normal'), w: 0.66 },
    { id: 'LSLL301', tag: 'LSLL-301', kind: 'switch', io: ['LSLL301', 'LSLL301_HW'], value: (s) => (s.LSLL301 || s.LSLL301_HW ? 'TRIP' : 'normal'), w: 0.66 },
    { id: 'FT301', tag: 'FT-301', kind: 'flow', io: ['FT301'], value: (s) => `${fmt(s.FT301, 1)} m³/h` },
    { id: 'AIT401', tag: 'AIT-401', kind: 'analysis', io: ['AIT401'], value: (s) => `Cl₂ ${fmt(s.AIT401, 2)} mg/L` },
    { id: 'AIT402', tag: 'AIT-402', kind: 'analysis', io: ['AIT402'], value: (s) => `Cl₂ ${fmt(s.AIT402, 2)} mg/L` },
    { id: 'AIT403', tag: 'AIT-403', kind: 'analysis', io: ['AIT403'], value: (s) => `pH ${fmt(s.AIT403, 2)}` },
    { id: 'LT401', tag: 'LT-401', kind: 'level', io: ['LT401'], value: (s) => `${fmt(s.LT401, 1)} %` },
    { id: 'P401A', tag: 'P-401A', kind: 'current', io: ['P401A_RUNNING'], value: (s) => (s.P401A_RUNNING ? 'RUN' : 'stop') },
    { id: 'P401B', tag: 'P-401B', kind: 'current', io: ['P401B_RUNNING'], value: (s) => (s.P401B_RUNNING ? 'RUN' : 'stop') },
    { id: 'PT501', tag: 'PT-501', kind: 'pressure', io: ['PT501'], value: (s) => `${fmt(s.PT501, 2)} bar` },
    { id: 'FT502', tag: 'FT-502', kind: 'flow', io: ['FT502'], value: (s) => `${fmt(s.FT502, 1)} m³/h` },
    ...['A', 'B'].flatMap((x) => machine(`P501${x}`, `501${x}`, 3)),
    { id: 'PI501A', tag: 'PI-501A', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI501A, 2)} bar` },
    { id: 'PI501B', tag: 'PI-501B', kind: 'pressure', io: [], value: (s) => `${fmt(s.PI501B, 2)} bar` },
  ]

  /**
   * A monitored machine's three bubbles: VT (velocity and HF acceleration from the DE bearing's accelerometer), TT (its
   * PT100) and IT (the motor current, with the drive's run and fault contacts where it has them).
   * In: the machine (P101A), the loop number (101A), the PLC number. Out: three LIST entries.
   * Example: machine('P501A', '501A', 3)[2].io is ['P501A_CUR', 'P501A_RUNNING', 'P501A_FLT'].
   */
  function machine(m, loop, plc) {
    const contacts = [`${m}_RUNNING`, `${m}_FLT`].filter((t) => IO[t])
    return [
      { id: `VT${loop}`, tag: `VT-${loop}`, kind: 'vibration', io: [`${m}_VIB_VEL`, `${m}_VIB_HF`], value: (s) => `${fmt(s[`${m}_VIB_VEL`], 2)} mm/s  ${fmt(s[`${m}_VIB_HF`], 2)} g`, w: 0.7, machine: m, seat: 'brg' },
      { id: `TT${loop}`, tag: `TT-${loop}`, kind: 'temperature', io: [`${m}_TBRG`], value: (s) => `brg ${fmt(s[`${m}_TBRG`], 1)} °C`, machine: m, seat: 'brgSide' },
      { id: `IT${loop}`, tag: `IT-${loop}`, kind: 'current', io: [`${m}_CUR`, ...contacts], value: (s) => `${fmt(s[`${m}_CUR`], 1)} A  ${contacts.length ? drive(s, m) : ''}`.trim(), w: 0.62, machine: m, seat: 'motor', plc },
    ]
  }

  // ---- where things seat -----------------------------------------------------------------------------------------------

  /**
   * Where a pump set's sensors seat, from its discharge flange (W3's nozzle on the downloaded end-suction model, shaft
   * along +x): the DE bearing housing's top (`brg`), its front side (`brgSide`) and the motor's terminal box top
   * (`motor`), scaled with the model (k, WW_PUMP_SETS on W3's branch). TODO (W3): the model's own points
   * (docs/wtp3/requests/W4.md, R5). In: the pump's name, the model's scale. Out: { brg, brgSide, motor }.
   */
  function pumpSeats(name, k) {
    const [x, y, z] = wwNozzle(`${name}_DISCHARGE`).at
    const f = k / 1.1
    return {
      brg: f8v([x + 0.35 * f, y - 0.1 * f, z]),
      brgSide: f8v([x + 0.35 * f, y - 0.16 * f, z + 0.085 * f]),
      motor: f8v([x + 0.85 * f, y + 0.04 * f, z]),
    }
  }
  /**
   * The seats on the machines (W3's models): the pumps' (pumpSeats), the blower hood's sensor junction box on its
   * front, and M-103's gearbox side and motor on the bridge.
   */
  const SEATS = {
    P101A: pumpSeats('P101A', 1.1),
    P101B: pumpSeats('P101B', 1.1),
    P203: pumpSeats('P203', 1.2),
    B204: { brg: [-2.0, 1.25, 2.86], brgSide: [-2.35, 1.25, 2.86], motor: [-2.85, 1.25, 2.86] },
    P501A: pumpSeats('P501A', 1.3),
    P501B: pumpSeats('P501B', 1.3),
    M103: { brg: [-4.0, 8.85, -3.78], motor: [-4.0, 9.25, -4.0] },
  }

  /** The actuated valves' records from the pipework (W3 draws them; their tops carry the position bubbles), by tag. */
  function valveTops(P) {
    const out = {}
    for (const it of P.items) if (it.kind === 'butterfly') out[it.tag] = it
    return out
  }

  // where the panels and the top-mounted instruments stand (contract §9.2 where it gives them)
  const T101 = WW_EQUIPMENT.T101
  const AIT101_PANEL = [-13.6, 0, -3.25]
  const AIT203_PANEL = [2.1, 3.6, -2.47]
  const AIT401_PANEL = WW_EQUIPMENT.AIT401_PANEL.at
  const AIT402_PANEL = WW_EQUIPMENT.AIT402_PANEL.at
  // the level instruments on W3's tapping stubs (wwLayout.js WW_NOZZLES: *_LT, *_LS)
  const LT301_AT = wwNozzle('T301_LT').at
  const LSHH301_AT = wwNozzle('T301_LSHH').at
  const LSLL301_AT = wwNozzle('T301_LSLL').at
  const LT101_AT = wwNozzle('T101_LT').at
  const LT102_AT = wwNozzle('T102_LT').at
  const LT401_AT = wwNozzle('T401_LT').at
  const LT201_AT = { A: [WW_EQUIPMENT.F201A.at[0] - 0.7, 7.8, -4.35], B: [WW_EQUIPMENT.F201B.at[0] + 0.7, 7.8, -4.35] }
  // DPT-202x stands on the roof in front of its filter, between its two tappings (F201x_DP_HI / _LO)
  const DPT202_AT = Object.fromEntries(['A', 'B'].map((x) => [x, [wwNozzle(`F201${x}_DP_HI`).at[0], 4.55, -3.5]]))
  // PT-206 on the inlet filter-silencer's outlet into the hood (B204_INLET)
  const PT206_AT = (() => {
    const n = wwNozzle('B204_INLET')
    return [n.at[0] + n.dir[0] * 0.08, n.at[1], n.at[2]]
  })()
  // T-101's level switch on its stub (T101_LS), 95 % of the 3.0 m span up: the stub's bearing round the shell from +z
  const LSHH101_DEG = (Math.atan2(wwNozzle('T101_LS').dir[0], wwNozzle('T101_LS').dir[2]) * 180) / Math.PI

  /**
   * Where each instrument's bubble and leader go, and its engraved plate. In: nothing (the layout and the pipework).
   * Out: { places: { id: { anchor, bubble } }, plates: [[link, text, at, size, yaw?]], seats, valves, anchors }.
   * Example: instrumentPlaces().places.FT301.bubble stands above FT-301's converter.
   */
  function places() {
    const P = wwPipingPlan()
    const A = P.anchors
    const V = valveTops(P)
    const top = (p, dy, dz = 0) => f8v([p[0], p[1] + dy, p[2] + dz])
    const pl = {}
    const plates = []
    const at = (id, anchor, bubble) => (pl[id] = { anchor: f8v(anchor), bubble: f8v(bubble) })
    const plate = (id, text, p, size = [0.08, 0.024], yaw) => plates.push([`lbl${id}`, text, f8v(p), size, yaw])
    const pipeTop = (a) => [a.c[0], a.c[1] + a.od / 2, a.c[2]]
    // pressure transmitters on a pipe's top: the housing's front 0.3 above the pipe's top
    for (const [id, key] of [['PT101', 'PT101'], ['PT501', 'PT501']]) {
      const t = pipeTop(A[key])
      at(id, top(t, 0.36), top(t, 0.75, 0.15))
      plate(id, id.replace(/^([A-Z]+)/, '$1-'), top(t, 0.25, 0.07), [0.06, 0.02])
    }
    const pt205 = A.PT205
    at('PT205', [pt205.c[0], pt205.c[1] + 0.12, pt205.c[2] + pt205.od / 2 + 0.3], [pt205.c[0] - 0.55, pt205.c[1] + 0.35, pt205.c[2] + 0.5])
    plate('PT205', 'PT-205', [pt205.c[0], pt205.c[1] + 0.03, pt205.c[2] + pt205.od / 2 + 0.27], [0.06, 0.02])
    at('PT206', top(PT206_AT, 0.12, -0.05), [PT206_AT[0] - 0.45, PT206_AT[1] + 0.5, PT206_AT[2] + 0.2])
    plate('PT206', 'PT-206', [PT206_AT[0] - 0.08, PT206_AT[1] - 0.03, PT206_AT[2]], [0.06, 0.02], -PI / 2)
    // flowmeters: the converter's top
    for (const id of ['FT101', 'FT204', 'FT301', 'FT502']) {
      const a = A[id]
      const conv = a.axis === 'y' ? [a.c[0], a.c[1], a.c[2] + WW_PIPE_DN[a.dn].od / 2 + 0.25] : [a.c[0], a.c[1] + WW_PIPE_DN[a.dn].od / 2 + 0.25, a.c[2]]
      at(id, top(conv, 0.07), top(conv, 0.45, 0.1))
      plate(id, id.replace(/^FT/, 'FT-'), a.axis === 'y' ? [a.c[0], conv[1] - 0.09, conv[2] + 0.055] : [a.c[0], conv[1] - 0.09, a.c[2] + 0.055], [0.08, 0.024])
    }
    const ft102 = A.FT102
    at('FT102', top(ft102.c, 0.06, 0.06), [ft102.c[0] + 0.35, ft102.c[1] + 0.45, ft102.c[2] + 0.15])
    plate('FT102', 'FT-102', [ft102.c[0], ft102.c[1] - 0.06, ft102.c[2] + 0.05], [0.05, 0.016])
    // TT-101 on the suction header
    const tt = pipeTop(A.TT101)
    at('TT101', top(tt, 0.2), [tt[0] - 0.1, tt[1] + 0.75, tt[2] + 0.35])
    plate('TT101', 'TT-101', top(tt, 0.13, 0.042), [0.07, 0.022])
    // the radars and ultrasonic sensors
    at('LT101', top(LT101_AT, 0.32), top(LT101_AT, 0.65, 0.1))
    plate('LT101', 'LT-101', top(LT101_AT, 0.13, 0.055))
    for (const x of ['A', 'B']) {
      at(`LT201${x}`, top(LT201_AT[x], 0.32), top(LT201_AT[x], 0.68, 0.25))
      plate(`LT201${x}`, `LT-201${x}`, top(LT201_AT[x], 0.14, 0.055))
      const d = DPT202_AT[x]
      at(`DPT202${x}`, top(d, 0.25, 0.05), [d[0] + (x === 'A' ? -0.45 : 0.45), d[1] + 0.95, d[2] + 0.5])
      plate(`DPT202${x}`, `DPT-202${x}`, top(d, 0.09, 0.06), [0.06, 0.02])
    }
    at('LT301', top(LT301_AT, 0.3), [LT301_AT[0] - 0.45, LT301_AT[1] + 0.8, LT301_AT[2] + 0.15])
    plate('LT301', 'LT-301', top(LT301_AT, 0.12, 0.055))
    at('LT102', top(LT102_AT, 0.15), top(LT102_AT, 0.55, 0.2))
    plate('LT102', 'LT-102', top(LT102_AT, 0.06, 0.045), [0.06, 0.02])
    at('LT401', top(LT401_AT, 0.15), top(LT401_AT, 0.6, 0.2))
    plate('LT401', 'LT-401', top(LT401_AT, 0.06, 0.045), [0.06, 0.02])
    // level switches
    const la = (LSHH101_DEG * PI) / 180
    const lshh101 = f8v(wwNozzle('T101_LS').at)
    at('LSHH101', top(lshh101, 0.03), [lshh101[0] + 0.5, lshh101[1] + 0.35, lshh101[2] + 0.25])
    plate('LSHH101', 'LSHH-101', [lshh101[0] + Math.sin(la) * 0.004, lshh101[1] - 0.09, lshh101[2] + Math.cos(la) * 0.004], [0.08, 0.024], la)
    at('LSHH301', top(LSHH301_AT, 0.23), [LSHH301_AT[0], LSHH301_AT[1] + 1.1, LSHH301_AT[2] + 0.2])
    plate('LSHH301', 'LSHH-301', top(LSHH301_AT, 0.048, 0.0255), [0.07, 0.02])
    at('LSLL301', top(LSLL301_AT, 0.23), [LSLL301_AT[0] + 0.45, LSLL301_AT[1] + 0.6, LSLL301_AT[2] + 0.2])
    plate('LSLL301', 'LSLL-301', top(LSLL301_AT, 0.048, 0.0255), [0.07, 0.02])
    // the valves' position switches: in W3's indicator on each actuator (its top is the valve record's `top`)
    const zs = [['ZSO101', 'XV-101'], ...['A', 'B'].flatMap((x) => ['210', '211', '212', '213', '214', '215'].map((v) => [`ZSC${v}${x}`, `XV-${v}${x}`]))]
    for (const [id, xv] of zs) {
      const it = V[xv]
      at(id, it.top, [it.top[0], it.top[1] + 0.32, it.top[2] + 0.12])
    }
    // machines: the accelerometer, the PT100 and the motor's terminal box
    for (const it of LIST) {
      if (!it.machine) continue
      const s = SEATS[it.machine][it.seat]
      const dx = it.seat === 'brg' ? -0.35 : it.seat === 'motor' ? 0.4 : 0
      const dy = it.seat === 'brgSide' ? 0.95 : 0.75
      at(it.id, top(s, 0.06), [s[0] + dx, s[1] + dy, s[2] + 0.45])
    }
    for (const m of ['P101A', 'P101B', 'P203', 'P501A', 'P501B']) {
      const s = SEATS[m].brgSide
      plate(`VT${m.slice(1)}`, `VT-${m.slice(1)}`, [s[0] + 0.12, s[1] - 0.05, s[2] + 0.002], [0.06, 0.018])
    }
    const m103 = SEATS.M103.brg
    at('VT103', top(m103, 0.06), [m103[0] - 0.4, m103[1] + 0.7, m103[2] + 0.5])
    at('IT103', top(SEATS.M103.motor, 0.06), [SEATS.M103.motor[0] + 0.5, SEATS.M103.motor[1] + 0.55, SEATS.M103.motor[2] + 0.6])
    // metering pumps' running contacts: on their heads
    const p102 = WW_EQUIPMENT.P102.at
    at('P102', top(p102, 0.25), [p102[0] + 0.1, p102[1] + 1.0, p102[2] + 0.45])
    for (const x of ['A', 'B']) {
      const p = WW_EQUIPMENT[`P401${x}`].at
      at(`P401${x}`, top(p, 0.25), [p[0] - 0.45, p[1] + 0.85, p[2] + (x === 'A' ? -0.25 : 0.25)])
    }
    // analyser panels: the controllers' tops
    const panelTop = (p, dx) => [p[0] + dx, p[1] + 1.5, p[2] + 0.1]
    at('AIT101', panelTop(AIT101_PANEL, 0), top(panelTop(AIT101_PANEL, 0), 0.5, 0.1))
    plate('AIT101', 'AIT-101', [AIT101_PANEL[0], AIT101_PANEL[1] + 1.2, AIT101_PANEL[2] + 0.04], [0.12, 0.035])
    for (const [x, dx] of [['A', -0.16], ['B', 0.16]]) {
      at(`AIT203${x}`, panelTop(AIT203_PANEL, dx), top(panelTop(AIT203_PANEL, dx), 0.42 + (x === 'B' ? 0.2 : 0), 0.15))
      plate(`AIT203${x}`, `AIT-203${x}`, [AIT203_PANEL[0] + dx, AIT203_PANEL[1] + 1.2, AIT203_PANEL[2] + 0.04], [0.12, 0.035])
    }
    at('AIT401', panelTop(AIT401_PANEL, 0), top(panelTop(AIT401_PANEL, 0), 0.5, 0.1))
    plate('AIT401', 'AIT-401', [AIT401_PANEL[0], AIT401_PANEL[1] + 1.2, AIT401_PANEL[2] + 0.04], [0.12, 0.035])
    for (const [id, dx, lift] of [['AIT402', -0.16, 0.45], ['AIT403', 0.16, 0.7]]) {
      at(id, panelTop(AIT402_PANEL, dx), top(panelTop(AIT402_PANEL, dx), lift, 0.1))
      plate(id, id.replace('AIT', 'AIT-'), [AIT402_PANEL[0] + dx, AIT402_PANEL[1] + 1.2, AIT402_PANEL[2] + 0.04], [0.12, 0.035])
    }
    // the local gauges
    for (const [id, key] of GAUGE_SEATS) {
      const g = gaugeAt(A[key])
      at(id, top(g.c, 0.06), [g.c[0] + 0.25, g.c[1] + 0.5, g.c[2] + 0.35])
      plate(id, id.replace(/^PI/, 'PI-'), [g.c[0], g.c[1] - 0.07, g.c[2] + 0.02], [0.05, 0.016])
    }
    return { places: pl, plates, anchors: A, valves: V, lshh101, P }
  }

  // ---- the gauges ------------------------------------------------------------------------------------------------------

  // Each local gauge: its bubble id, its anchor in the pipework, its span (bar) and where its red band starts
  // (about 1.3 x the highest normal reading; the P-501 dial covers the 4.0 bar setpoint and the shut-off head).
  const GAUGE_SEATS = [['PI101A', 'PI101A'], ['PI101B', 'PI101B'], ['PI203', 'PI203'], ['PI204', 'PI204'], ['PI501A', 'PI501A'], ['PI501B', 'PI501B']]
  const GAUGE_SPAN = { PI101A: { max: 2.5, red: 1.8 }, PI101B: { max: 2.5, red: 1.8 }, PI203: { max: 1.6, red: 1.2 }, PI204: { max: 1.0, red: 0.6 }, PI501A: { max: 10, red: 7 }, PI501B: { max: 10, red: 7 } }
  // 270 degrees of sweep, mid-scale straight up; the dial's radius (a 100 mm gauge) and its neck
  const SWEEP = 1.5 * PI
  const DIAL_R = 0.05
  const GAUGE_NECK = 0.16

  /**
   * Where a gauge stands on its tapping: on top of a horizontal pipe, or on the front of a riser on a short elbow
   * neck, its dial facing +z. In: the pipework anchor { c, od, surface }. Out: { c (the dial's centre), tap, front }.
   */
  function gaugeAt(a) {
    if (a.surface === 'top') {
      const tap = [a.c[0], a.c[1] + a.od / 2, a.c[2]]
      return { c: f8v([tap[0], tap[1] + GAUGE_NECK + DIAL_R, tap[2]]), tap: f8v(tap), up: true }
    }
    const tap = [a.c[0], a.c[1], a.c[2] + a.od / 2]
    return { c: f8v([tap[0], tap[1] + 0.08 + DIAL_R, tap[2] + 0.1]), tap: f8v(tap), up: false }
  }

  /**
   * The needle's joint angle for a reading. In: the pressure (bar), the span (bar). Out: radians about the dial's +Z,
   * 0 at mid-scale, clockwise negative; a reading below 0 or past full scale stops at the scale's end.
   * Example: needleAngle(1.25, 2.5) is 0; needleAngle(0, 2.5) is 3 pi / 4.
   */
  function needleAngle(bar, span) {
    const f = Math.min(1, Math.max(0, (Number.isFinite(bar) ? bar : 0) / span))
    return f8(-(f - 0.5) * SWEEP)
  }

  /**
   * What each local gauge reads (bar g), from what the transmitters report and the physics' view:
   *   PI-101A/B: a running pump's discharge is the header's (PT-101, on the same level); a stopped one is held off
   *     the header by its NRV and shows T-101's static head over the gauge.
   *   PI-501A/B: likewise from PT-501, less the 1.25 m the gauge stands above the main; stopped, the clear-well's head.
   *   PI-203: P-203's curve at the FT-204 flow, H = 10.0 - 3.0e-4 Q² m (contract §3.4), over the clear-well level,
   *     less the gauge's height; stopped, the clear-well's head over the gauge.
   *   PI-204: B-204's discharge, PT-205, while it runs.
   * A gauge cannot read below its zero stop. In: tx (bare tag → value), view (§11.4), the gauges' heights { PI101A, ... }.
   * Out: { PI101A, PI101B, PI203, PI204, PI501A, PI501B }.
   * Example: with P-101A running and PT101 0.85, PI101A is 0.85.
   */
  function gaugePressures(tx, view, z) {
    const run = view?.running ?? {}
    const lv = view?.levelsM ?? {}
    const head = (level, base, gauge) => Math.max(0, ((level ?? 0) + base - gauge) * BAR_PER_M)
    const t101Base = WW_EQUIPMENT.T101.at[1]
    const mainY = WW_EQUIPMENT.OUTGOING_MAIN.y
    const out = {}
    for (const x of ['A', 'B']) {
      out[`PI101${x}`] = run[`P101${x}`] ? Math.max(0, tx.PT101 ?? 0) : head(lv.T101, t101Base, z[`PI101${x}`])
      out[`PI501${x}`] = run[`P501${x}`] ? Math.max(0, (tx.PT501 ?? 0) - (z[`PI501${x}`] - mainY) * BAR_PER_M) : head(lv.T301, 0, z[`PI501${x}`])
    }
    const q = Math.max(0, tx.FT204 ?? 0)
    out.PI203 = run.P203 ? Math.max(0, ((lv.T301 ?? 0) + 10.0 - 3.0e-4 * q * q - z.PI203) * BAR_PER_M) : head(lv.T301, 0, z.PI203)
    out.PI204 = run.B204 ? Math.max(0, tx.PT205 ?? 0) : 0
    return out
  }

  // ---- the rig ---------------------------------------------------------------------------------------------------------

  const SHOW = 'showInstrumentTags'
  const PARAMS = {
    [SHOW]: {
      type: 'boolean',
      default: true,
      label: 'Show instrument tags',
      group: 'View',
      desc: 'Floating tag bubbles over every instrument with its live value and I/O point, and their legend. Off for clean promotional shots; the engraved tag plates stay.',
    },
  }
  // A bubble's lines and rim (m). The rim is a lamp, dark in its kind's colour; lit while a tag of it reads bad. Lit, the
  // renderer paints the lamp colour as both albedo and emission, and under the hall's lights a full-scale red tone-maps
  // towards salmon (WTP-B's), so the lit red stays well inside the gamut with no green or blue at all.
  const BAD_RIM = [0.42, 0, 0]
  const BUBBLE_W = 0.5
  const VALUE_H = 0.085
  const IO_H = 0.05
  const RIM = 0.016
  const INK = [0.03, 0.03, 0.05]

  /** The lamp that lights a wired bubble's rim red while its quality reads bad. */
  const badLamp = (it) => `tag${it.id}Bad`
  /** Whether a bubble has a quality bit to go bad: it is wired to a REAL transmitter. */
  const hasQuality = (it) => it.io.some((t) => !isSwitch(t))

  /**
   * One instrument's floating tag bubble: the rim (a lamp on a wired transmitter), the live value line (textFrom the
   * step's display), the I/O line, and a leader down to the instrument, all hidden by showInstrumentTags.
   * In: the instrument, its { anchor, bubble }. Out: rig links.
   */
  function bubbleLinks(it, place) {
    const { color } = KIND[it.kind]
    const W = it.w ?? BUBBLE_W
    const [bx, by, bz] = place.bubble
    const inner = VALUE_H + IO_H + 0.004
    const rimH = inner + 2 * RIM
    const look = { collision: 'none', showParam: SHOW }
    const rim = hasQuality(it) ? { lamps: [{ emissive: BAD_RIM, offColor: color, name: badLamp(it) }] } : { color }
    const links = [
      { name: `tag${it.id}Rim`, shape: { kind: 'box', size: f8v([W + 2 * RIM, rimH, 0.008]) }, offset: f8v([bx, by, bz]), metalness: 0, roughness: 0.85, ...look, ...rim },
      { name: `tag${it.id}Face`, shape: { kind: 'box', size: f8v([W, inner, 0.002]) }, offset: f8v([bx, by, bz + 0.0045]), color: [0.94, 0.94, 0.92], roughness: 0.7, ...look },
      { name: `tag${it.id}Value`, shape: { kind: 'label', text: it.tag, textFrom: `tag${it.id}`, size: [W, VALUE_H], color: INK }, offset: f8v([bx, by + inner / 2 - VALUE_H / 2, bz + 0.0062]), showParam: SHOW },
      { name: `tag${it.id}Io`, shape: { kind: 'label', text: ioCaption(it.io), size: [W, IO_H], color: [0.18, 0.2, 0.24] }, offset: f8v([bx, by - inner / 2 + IO_H / 2, bz + 0.0062]), showParam: SHOW },
    ]
    const [ax, ay, az] = place.anchor
    const foot = by - rimH / 2
    const seg = (name, a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      if (l < 0.01) return
      const rot = Math.abs(b[0] - a[0]) > 1e-6 ? [0, 0, PI / 2] : Math.abs(b[2] - a[2]) > 1e-6 ? [PI / 2, 0, 0] : [0, 0, 0]
      links.push({ name, shape: { kind: 'cylinder', radius: 0.004, height: f8(l) }, offset: f8v(a.map((c, k) => (c + b[k]) / 2)), rotation: f8v(rot), color, ...look })
    }
    const rise = Math.max(ay, foot - 0.08)
    seg(`tag${it.id}Lead1`, [ax, ay, az], [ax, rise, az])
    seg(`tag${it.id}Lead2`, [ax, rise, az], [bx, rise, az])
    seg(`tag${it.id}Lead3`, [bx, rise, az], [bx, rise, bz])
    seg(`tag${it.id}Lead4`, [bx, rise, bz], [bx, foot, bz])
    return links
  }

  /** The legend board on its post beside the main walkway: a heading and one swatch and line per kind. */
  function legendLinks(c) {
    const look = { collision: 'none', showParam: SHOW }
    const rows = Object.values(KIND)
    const rowH = 0.075
    const h = 0.16 + rows.length * rowH
    const [x, y, z] = c
    const links = [
      { name: 'legendBoard', shape: { kind: 'box', size: [0.86, f8(h), 0.014] }, offset: f8v([x, y, z]), color: [0.9, 0.9, 0.88], roughness: 0.6, ...look },
      { name: 'legendPost', shape: { kind: 'box', size: [0.06, f8(y - h / 2), 0.06] }, offset: f8v([x, (y - h / 2) / 2, z - 0.04]), color: [0.6, 0.62, 0.62], metalness: 0.6, roughness: 0.5, ...look },
      { name: 'legendTitle', shape: { kind: 'label', text: 'INSTRUMENT TAGS  ISA-5.1', size: [0.8, 0.07], color: INK }, offset: f8v([x, y + h / 2 - 0.06, z + 0.0075]), showParam: SHOW },
      { name: 'legendNote', shape: { kind: 'label', text: 'value as the PLC reads it · red rim = BAD quality', size: [0.8, 0.035], color: [0.25, 0.25, 0.28] }, offset: f8v([x, y - h / 2 + 0.03, z + 0.0075]), showParam: SHOW },
    ]
    rows.forEach((k, i) => {
      const ry = y + h / 2 - 0.13 - (i + 0.5) * rowH
      links.push({ name: `legendSwatch${i}`, shape: { kind: 'box', size: [0.07, 0.05, 0.006] }, offset: f8v([x - 0.36, ry, z + 0.01]), color: k.color, ...look })
      links.push({ name: `legendRow${i}`, shape: { kind: 'label', text: k.legend, size: [0.66, 0.05], color: INK }, offset: f8v([x + 0.05, ry, z + 0.0075]), showParam: SHOW })
    })
    return links
  }
  const LEGEND_AT = [-7.2, 1.5, 8.6]

  // the gauges' needles' joints (the valve indicators are W3's)
  const JOINTS = GAUGE_SEATS.map(([id]) => `${id}Needle`)
  const LED_SWITCHES = ['LSHH101', 'LSHH301', 'LSLL301']
  const LAMPS = [...LED_SWITCHES.map((s) => `${s}Led`), ...LIST.filter(hasQuality).map(badLamp)]

  /**
   * The instruments' rig: the gauges' needle hubs and scale numbers, the level switches' LEDs, the engraved tag
   * plates, the bubbles and the legend. In: nothing. Out: { links, joints }.
   */
  function rig() {
    const { places: pl, plates, anchors, lshh101 } = places()
    const links = []
    const joints = []
    for (const [id, key] of GAUGE_SEATS) {
      const gp = gaugeAt(anchors[key])
      const c = [gp.c[0], gp.c[1], gp.c[2] + 0.024]
      links.push({ name: `${id}NeedleHub`, shape: { kind: 'frame' }, offset: f8v(c) })
      joints.push({ name: `${id}Needle`, link: `${id}NeedleHub`, type: 'revolute', axis: [0, 0, 1], min: f8(-SWEEP / 2), max: f8(SWEEP / 2), cosmetic: true })
      // the scale's numbers: 0, the middle and full scale, and the unit
      const span = GAUGE_SPAN[id].max
      const nums = [[0, `0`], [0.5, `${span / 2}`], [1, `${span}`]]
      nums.forEach(([f, txt], i) => {
        const a = PI / 2 + (0.5 - f) * SWEEP
        const r = DIAL_R * 0.62
        links.push({ name: `${id}Num${i}`, shape: { kind: 'label', text: txt, size: [0.028, 0.011], color: INK }, offset: f8v([gp.c[0] + r * Math.cos(a), gp.c[1] + r * Math.sin(a), gp.c[2] + 0.0215]), collision: 'none' })
      })
      links.push({ name: `${id}Unit`, shape: { kind: 'label', text: 'bar', size: [0.024, 0.009], color: INK }, offset: f8v([gp.c[0], gp.c[1] - DIAL_R * 0.45, gp.c[2] + 0.0215]), collision: 'none' })
    }
    const la = (LSHH101_DEG * PI) / 180
    const leds = [
      ['LSHH101Led', f8v([lshh101[0] + Math.sin(la) * LSHH_HEAD_Z, lshh101[1] + 0.027, lshh101[2] + Math.cos(la) * LSHH_HEAD_Z]), [0, 0, 0]],
      ['LSHH301Led', f8v([LSHH301_AT[0], LSHH301_AT[1] + LSHH_ROOF_Z0 + LSHH_HEAD_Z, LSHH301_AT[2] + 0.027]), [PI / 2, 0, 0]],
      ['LSLL301Led', f8v([LSLL301_AT[0], LSLL301_AT[1] + LSHH_ROOF_Z0 + LSHH_HEAD_Z, LSLL301_AT[2] + 0.027]), [PI / 2, 0, 0]],
    ]
    for (const [name, p, rot] of leds) links.push({ name: `${name}Lens`, shape: { kind: 'cylinder', radius: 0.006, height: 0.004 }, offset: p, rotation: f8v(rot), collision: 'none', lamps: [{ emissive: [1, 0.12, 0.05], name }] })
    for (const [name, text, p, size, yaw] of plates) links.push({ name, shape: { kind: 'label', text, size, color: INK }, offset: p, ...(yaw ? { rotation: [0, f8(yaw), 0] } : {}), collision: 'none' })
    for (const it of LIST) links.push(...bubbleLinks(it, pl[it.id]))
    links.push(...legendLinks(LEGEND_AT))
    return { links, joints }
  }

  // ---- the drawing -----------------------------------------------------------------------------------------------------

  const MATERIALS = [
    // die-cast aluminium housings, painted: transmitter blue-grey, radar and heads silver, covers dark
    { id: 'wwInstrBlue', color: [0.2, 0.32, 0.5], metalness: 0.35, roughness: 0.42 },
    { id: 'wwInstrAlu', color: [0.72, 0.74, 0.76], metalness: 0.55, roughness: 0.38 },
    { id: 'wwInstrCover', color: [0.14, 0.15, 0.17], metalness: 0.3, roughness: 0.5 },
    { id: 'wwInstrGlass', color: [0.06, 0.1, 0.12], metalness: 0.2, roughness: 0.06 },
    { id: 'wwLcd', color: [0.42, 0.5, 0.42], metalness: 0, roughness: 0.25 },
    { id: 'wwCable', color: [0.02, 0.02, 0.022], metalness: 0, roughness: 0.75 },
    { id: 'wwAcrylic', color: [0.72, 0.82, 0.86], metalness: 0, roughness: 0.06 },
    { id: 'wwSampleTube', color: [0.75, 0.85, 0.95], metalness: 0, roughness: 0.3 },
    { id: 'wwDrainGrey', color: [0.36, 0.37, 0.38], metalness: 0.1, roughness: 0.55 },
    { id: 'wwInstrWhite', color: [0.82, 0.82, 0.8], metalness: 0.05, roughness: 0.5 },
    { id: 'wwInstrBlack', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.55 },
    { id: 'wwInstrRed', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
    { id: 'wwInstrGreen', color: [0.02, 0.4, 0.06], metalness: 0.2, roughness: 0.45 },
    { id: 'wwInstrYellow', color: [0.85, 0.6, 0.02], metalness: 0.15, roughness: 0.5 },
    { id: 'wwDialFace', color: [0.93, 0.93, 0.9], metalness: 0, roughness: 0.4 },
  ]
  // a level switch's local frame: +Z out of the mounting, the LED on its head; on a slab it stands on a 78 mm stub
  const LSHH_HEAD_Z = 0.125
  const LSHH_ROOF_Z0 = 0.048

  /**
   * The drawn instruments, merged per material, plus the parts that turn on joints (needles, indicator drums).
   * In: the geometry builder. Out: MeshPart[].
   */
  function geometry(g) {
    const B = {}
    const put = (mat, d) => (B[mat] ??= []).push(d)
    const k = kit(g, put)
    const { anchors: A, lshh101 } = places()
    // pressure transmitters
    pressureTransmitter(k, A.PT101.c, A.PT101.od / 2)
    pressureTransmitter(k, A.PT501.c, A.PT501.od / 2)
    frontTransmitter(k, A.PT205.c, A.PT205.od / 2)
    hoodTransmitter(k, PT206_AT)
    for (const x of ['A', 'B']) dpTransmitter(k, DPT202_AT[x], wwNozzle(`F201${x}_DP_HI`).at, wwNozzle(`F201${x}_DP_LO`).at)
    // flowmeters
    for (const id of ['FT101', 'FT204', 'FT301', 'FT502']) magFlowmeter(k, A[id])
    ovalGear(k, A.FT102.c)
    thermowell(k, A.TT101.c, A.TT101.od / 2)
    // levels
    radar(k, LT101_AT, 0.1)
    for (const x of ['A', 'B']) radar(k, LT201_AT[x], 0.05, true)
    radar(k, LT301_AT, 0.07)
    ultrasonic(k, LT102_AT)
    ultrasonic(k, LT401_AT)
    const la = (LSHH101_DEG * PI) / 180
    levelSwitch(g, put, lshh101, [0, Math.sin(la / 2), 0, Math.cos(la / 2)], false)
    levelSwitch(g, put, LSHH301_AT, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], true)
    levelSwitch(g, put, LSLL301_AT, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], true)
    // machines
    for (const m of ['P101A', 'P101B', 'P203', 'P501A', 'P501B']) bearingSensors(k, SEATS[m])
    hoodBox(k, SEATS.B204)
    accelerometer(k, SEATS.M103.brg, [0, 0, 1])
    // analysers
    analyserPanel(k, AIT101_PANEL, ['turbidity'], [A.AIT101_TAP], 0)
    analyserPanel(k, AIT203_PANEL, ['turbidity', 'turbidity'], [A.AIT203A_TAP, A.AIT203B_TAP], WW_EQUIPMENT.T301.top)
    analyserPanel(k, AIT401_PANEL, ['chlorine'], [], WW_EQUIPMENT.T301.top)
    analyserPanel(k, AIT402_PANEL, ['chlorine', 'ph'], [A.AIT402_TAP], 0)
    // gauges
    const parts = []
    for (const [id, key] of GAUGE_SEATS) parts.push(...gauge(k, id, gaugeAt(A[key])))
    const merged = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
    return [...merged, ...parts]
  }

  /** The drawing helpers, bound to the builder and the buckets. Out: { g, put, cyl, box, bbox, tube }. */
  function kit(g, put) {
    const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, f8v(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
    const box = (mat, size, c) => put(mat, g.box(f8v(size), f8v(c)))
    const bbox = (mat, size, c, b) => put(mat, g.bevelBox(f8v(size), f8v(c), b ?? 0.004))
    const tube = (mat, pts, r) => put(mat, g.sweep(circleSec(r, 10), pts.map(f8v), { caps: true, frame: 'transport' }))
    return { g, put, cyl, box, bbox, tube }
  }

  /** A round section for sweeps. */
  function circleSec(r, n) {
    const out = []
    for (let i = 0; i < n; i++) out.push([f8(r * Math.cos((2 * PI * i) / n)), f8(r * Math.sin((2 * PI * i) / n))])
    return out
  }

  /** A transmitter's dual-compartment housing, display cover facing +Z, on its neck and sensor module down to flangeY. */
  function housing(k, c, flangeY) {
    const { cyl, box } = k
    const [x, y, z] = c
    cyl('wwInstrBlue', 0.046, 0.1, c, 'z', 28)
    cyl('wwInstrCover', 0.05, 0.02, [x, y, z + 0.055], 'z', 28)
    cyl('wwInstrCover', 0.05, 0.02, [x, y, z - 0.055], 'z', 28)
    cyl('wwLcd', 0.032, 0.004, [x, y, z + 0.066], 'z', 24)
    for (const s of [-1, 1]) {
      cyl('wwInstrBlue', 0.013, 0.02, [x + s * 0.052, y - 0.008, z], 'x', 12)
      cyl('wwInstrBlack', 0.011, 0.018, [x + s * 0.07, y - 0.008, z], 'x', 6)
    }
    const moduleTop = y - 0.044
    cyl('wwInstrBlue', 0.018, 0.024, [x, moduleTop + 0.01, z], 'y', 16)
    cyl('wwStainless', 0.03, moduleTop - flangeY - 0.026, [x, (moduleTop + flangeY + 0.026) / 2, z], 'y', 24)
    box('wwStainless', [0.085, 0.026, 0.055], [x, flangeY + 0.013, z])
  }

  /** A valve manifold block with its handles out of the front: two valves or three (the equaliser red). */
  function manifold(k, c, count) {
    const { cyl, box, bbox } = k
    const [x, y, z] = c
    bbox('wwStainless', [count === 3 ? 0.1 : 0.06, 0.05, 0.06], c, 0.004)
    const xs = count === 3 ? [-0.03, 0, 0.03] : [-0.012, 0.012]
    xs.forEach((dx, i) => {
      const vy = count === 3 ? y : y + (i === 0 ? 0.008 : -0.008)
      cyl('wwStainless', 0.005, 0.03, [x + dx, vy, z + 0.045], 'z', 8)
      box(count === 3 && i === 1 ? 'wwInstrRed' : 'wwInstrBlack', [0.006, 0.04, 0.006], [x + dx, vy, z + 0.062])
    })
  }

  /** A small root ball valve on a tapping. In: kit, centre, the run's axis ('y' or 'z'). */
  function rootValve(k, c, axis) {
    const { cyl, box } = k
    box('wwStainless', axis === 'y' ? [0.032, 0.034, 0.032] : [0.034, 0.032, 0.032], c)
    cyl('wwStainless', 0.004, 0.025, [c[0], c[1], c[2] + 0.025], 'z', 8)
    box('wwInstrRed', axis === 'y' ? [0.006, 0.06, 0.006] : [0.06, 0.006, 0.006], [c[0], c[1] + (axis === 'y' ? 0.02 : 0), c[2] + 0.04])
  }

  /** A pressure transmitter on a horizontal pipe's top: boss, root valve, nipple, two-valve manifold, housing. */
  function pressureTransmitter(k, p, pipeR) {
    const { cyl } = k
    const [x, y, z] = p
    const top = y + pipeR
    cyl('wwStainless', 0.014, 0.02, [x, top + 0.008, z], 'y', 12)
    rootValve(k, [x, top + 0.035, z], 'y')
    cyl('wwStainless', 0.008, 0.03, [x, top + 0.065, z], 'y', 10)
    manifold(k, [x, top + 0.105, z], 2)
    housing(k, [x, top + 0.28, z], top + 0.13)
  }

  /** A pressure transmitter on a riser's front: a boss and root valve out of the pipe, an elbow up, manifold, housing. */
  function frontTransmitter(k, p, pipeR) {
    const { cyl } = k
    const [x, y, z] = p
    const f = z + pipeR
    cyl('wwStainless', 0.014, 0.02, [x, y, f + 0.008], 'z', 12)
    rootValve(k, [x, y, f + 0.035], 'z')
    cyl('wwStainless', 0.008, 0.18, [x, y, f + 0.14], 'z', 10)
    cyl('wwStainless', 0.008, 0.06, [x, y + 0.03, f + 0.23], 'y', 10)
    manifold(k, [x, y + 0.08, f + 0.23], 2)
    housing(k, [x, y + 0.25, f + 0.23], y + 0.105)
  }

  /** PT-206 on the blower hood's west face, after the inlet filter: a bracket, a short tube and the housing. */
  function hoodTransmitter(k, p) {
    const { box, tube } = k
    const [x, y, z] = p
    box('wwGalv', [0.012, 0.16, 0.12], [x + 0.06, y, z])
    housing(k, [x, y + 0.08, z], y - 0.07)
    tube('wwStainless', [[x, y - 0.07, z], [x, y - 0.12, z], [x + 0.08, y - 0.12, z]], 0.005)
  }

  /**
   * DPT-202x on a stand on the roof in front of its filter: three-valve manifold, housing, and 12 mm impulse tubing,
   * the high side from the tapping over the sand, the low side from the plenum's (W3's stubs F201x_DP_HI / _LO).
   * In: the kit, the manifold's centre, the two tappings' faces.
   */
  function dpTransmitter(k, p, hi, lo) {
    const { cyl, box, tube } = k
    const [px, py, pz] = p
    const roof = WW_EQUIPMENT.T301.top
    box('wwGalv', [0.04, py - 0.03 - roof, 0.04], [px, (py - 0.03 + roof) / 2, pz + 0.08])
    box('wwGalv', [0.04, 0.03, 0.06], [px, py - 0.03, pz + 0.05])
    manifold(k, p, 3)
    housing(k, [px, py + 0.175, pz], py + 0.025)
    const port = py - 0.025
    const back = pz - 0.06
    for (const [t, dx] of [[hi, -0.03], [lo, 0.03]]) {
      const tz = t[2] + 0.015
      cyl('wwStainless', 0.012, 0.03, [t[0], t[1], t[2] + 0.015], 'z', 12)
      tube('wwStainless', [[t[0], t[1], tz], [t[0], t[1], back], [px + dx, t[1], back], [px + dx, port - 0.04, back], [px + dx, port - 0.04, pz], [px + dx, port, pz]], 0.006)
    }
  }

  /**
   * An electromagnetic flow tube in the gap the pipework leaves (docs/wtp3/piping.md): its own flanges, the lined
   * tube's housing with a flow arrow and earth straps, and the converter on a neck, display to the front.
   * In: the kit, the anchor { c, axis, dn, lay }.
   */
  function magFlowmeter(k, a) {
    const { g, put } = k
    const s = WW_PIPE_DN[a.dn]
    const D = s.flange
    const t = wwFlangeT(a.dn)
    const half = a.lay / 2
    const L = {}
    const lput = (mat, d) => (L[mat] ??= []).push(d)
    // drawn along local X, converter up (+Y), display to +Z; turned onto the run after
    for (const sg of [-1, 1]) {
      lput('wwInstrBlue', g.cylinder(D / 2, t, [sg * (half - t / 2), 0, 0], { axis: 'x', segments: 32 }))
      lput('wwStainless', g.box([0.04, 0.012, 0.002], [sg * half, -0.03, D / 2 + 0.002]))
    }
    const bodyR = f8(s.od / 2 + 0.03)
    lput('wwInstrBlue', g.cylinder(bodyR, f8(2 * (half - t)), [0, 0, 0], { axis: 'x', segments: 32 }))
    lput('wwInstrBlue', g.box([0.09, 0.02, 0.07], [0, bodyR - 0.005, 0]))
    lput('wwInstrYellow', g.box([0.07, 0.008, 0.003], [0, -0.035, bodyR - 0.008]))
    lput('wwInstrYellow', g.box([0.012, 0.018, 0.003], [0.038, -0.035, bodyR - 0.008]))
    lput('wwInstrBlue', g.cylinder(0.022, 0.05, [0, bodyR + 0.03, 0], { segments: 16 }))
    const cy = bodyR + 0.055 + 0.06
    lput('wwInstrAlu', g.bevelBox([0.15, 0.12, 0.1], [0, cy, 0], 0.012))
    lput('wwInstrCover', g.bevelBox([0.13, 0.1, 0.012], [0, cy, 0.054], 0.006))
    lput('wwLcd', g.box([0.07, 0.045, 0.004], [0, cy + 0.01, 0.061]))
    for (const sg of [-1, 1]) lput('wwInstrBlack', g.cylinder(0.011, 0.025, [sg * 0.04, cy - 0.072, 0], { segments: 6 }))
    // on a riser the tube's axis is Y and the converter faces the front (+Z): local X -> Y, Y -> Z, Z -> X
    const rot = a.axis === 'y' ? [0.5, 0.5, 0.5, 0.5] : a.axis === 'z' ? [0, -Math.SQRT1_2, 0, Math.SQRT1_2] : [0, 0, 0, 1]
    for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { rotate: rot, translate: f8v(a.c) }))
  }

  /** FT-102: a small oval-gear flowmeter in the vertical dosing line, its register to the front. */
  function ovalGear(k, c) {
    const { cyl, bbox } = k
    const [x, y, z] = c
    bbox('wwStainless', [0.07, 0.08, 0.06], [x, y, z], 0.006)
    cyl('wwInstrBlue', 0.032, 0.03, [x, y, z + 0.045], 'z', 24)
    cyl('wwLcd', 0.022, 0.004, [x, y, z + 0.062], 'z', 20)
    cyl('wwInstrBlack', 0.008, 0.02, [x + 0.045, y, z + 0.03], 'x', 6)
  }

  /** TT-101 on a pipe's top: weldolet boss, the thermowell's hex, an extension with a union, and the form B head. */
  function thermowell(k, p, pipeR) {
    const { g, put, cyl } = k
    const [x, y, z] = p
    const top = y + pipeR
    cyl('wwStainless', 0.016, 0.025, [x, top + 0.008, z], 'y', 14)
    cyl('wwStainless', 0.016, 0.012, [x, top + 0.026, z], 'y', 6)
    cyl('wwStainless', 0.0095, 0.1, [x, top + 0.08, z], 'y', 12)
    cyl('wwStainless', 0.014, 0.014, [x, top + 0.075, z], 'y', 6)
    const hy = top + 0.13
    cyl('wwInstrAlu', 0.038, 0.045, [x, hy + 0.0225, z], 'y', 28)
    put('wwInstrAlu', g.lathe([[0, hy + 0.045], [0.04, hy + 0.045], [0.04, hy + 0.055], [0.03, hy + 0.068], [0, hy + 0.072]].map(f8v), { segments: 28, center: [x, 0, z] }))
    cyl('wwInstrBlack', 0.009, 0.022, [x + 0.045, hy + 0.02, z], 'x', 6)
  }

  /** An accelerometer on a machine surface: hex base, stainless body, M12 connector and its cable's first metre. */
  function accelerometer(k, p, out) {
    const { cyl } = k
    const [x, y, z] = p
    const ax = out[2] > 0.5 ? 'z' : 'y'
    const at = (d) => (ax === 'y' ? [x, y + d, z] : [x, y, z + d])
    cyl('wwStainless', 0.014, 0.01, at(0.005), ax, 6)
    cyl('wwStainless', 0.0125, 0.045, at(0.0325), ax, 20)
    cyl('wwStainless', 0.0075, 0.014, at(0.062), ax, 12)
    cyl('wwInstrBlack', 0.0095, 0.022, at(0.078), ax, 12)
  }

  /**
   * A pump's DE bearing sensors: the accelerometer on the housing's top, the PT100 screwed into its side with its
   * transmitter head, and both cables to a junction box on the pump's baseplate edge.
   * In: the kit, the machine's seats { brg, brgSide }.
   */
  function bearingSensors(k, s) {
    const { cyl, bbox, tube } = k
    accelerometer(k, s.brg, [0, 1, 0])
    const [x, y, z] = s.brgSide
    cyl('wwStainless', 0.008, 0.05, [x, y, z + 0.025], 'z', 10)
    cyl('wwInstrAlu', 0.026, 0.035, [x, y, z + 0.068], 'z', 20)
    const jb = [x + 0.12, Math.max(0.3, y - 0.3), z + 0.06]
    bbox('wwInstrCover', [0.1, 0.1, 0.05], jb, 0.006)
    tube('wwCable', [[s.brg[0], s.brg[1] + 0.089, s.brg[2]], [s.brg[0], s.brg[1] + 0.12, s.brg[2]], [s.brg[0], s.brg[1] + 0.12, z + 0.07], [jb[0], s.brg[1] + 0.12, z + 0.07], [jb[0], jb[1] + 0.05, z + 0.07]], 0.0035)
    tube('wwCable', [[x, y, z + 0.086], [x, y, z + 0.1], [x + 0.06, y, z + 0.1], [x + 0.06, jb[1], z + 0.1], [jb[0] - 0.05, jb[1], z + 0.1]], 0.0035)
  }

  /** The blower's sensors sit inside its acoustic hood: their junction box on the hood's front. */
  function hoodBox(k, s) {
    const { bbox, cyl } = k
    bbox('wwInstrCover', [0.22, 0.16, 0.06], s.brgSide, 0.006)
    for (const dx of [-0.06, 0, 0.06]) cyl('wwInstrBlack', 0.009, 0.02, [s.brgSide[0] + dx, s.brgSide[1] - 0.09, s.brgSide[2]], 'y', 6)
  }

  /**
   * A flanged DN80 radar on a nozzle: the stub and its flange, the sensor's flange with eight bolts, the antenna's
   * adapter and the aluminium housing. `bracket` mounts it on a cantilever off the filter platform's edge instead.
   */
  function radar(k, p, stub, bracket = false) {
    const { cyl, box } = k
    const [x, y, z] = p
    if (bracket) {
      // a channel cantilever from the platform's edge with a DN80 flange plate; the antenna looks down over the water
      box('wwGalv', [0.3, 0.05, 0.12], [x, y + 0.025, z])
    } else cyl('wwStainless', 0.0445, stub, [x, y + stub / 2, z], 'y', 24)
    const fy = y + stub
    cyl('wwGalv', 0.1, 0.018, [x, fy - 0.009, z], 'y', 32)
    cyl('wwStainless', 0.1, 0.016, [x, fy + 0.008, z], 'y', 32)
    for (let i = 0; i < 8; i++) {
      const a = PI / 8 + (i * PI) / 4
      cyl('wwBoltZinc', 0.008, 0.05, [x + 0.08 * Math.cos(a), fy + 0.004, z + 0.08 * Math.sin(a)], 'y', 6)
    }
    cyl('wwStainless', 0.028, 0.06, [x, fy + 0.046, z], 'y', 20)
    const hy = fy + 0.076
    cyl('wwInstrAlu', 0.05, 0.09, [x, hy + 0.045, z], 'y', 28)
    cyl('wwInstrAlu', 0.052, 0.025, [x, hy + 0.1, z], 'y', 28)
    cyl('wwInstrGlass', 0.036, 0.004, [x, hy + 0.113, z], 'y', 24)
    for (const s of [-1, 1]) cyl('wwInstrBlack', 0.011, 0.024, [x + s * 0.058, hy + 0.035, z], 'x', 6)
    box('wwInstrAlu', [0.05, 0.03, 0.002], [x, hy + 0.045, z + 0.05])
  }

  /** An ultrasonic level sensor screwed into a tank lid: thread boss, PBT body, the head with its window, the gland. */
  function ultrasonic(k, p) {
    const { cyl, box } = k
    const [x, y, z] = p
    cyl('wwInstrBlack', 0.03, 0.03, [x, y + 0.015, z], 'y', 24)
    cyl('wwInstrWhite', 0.04, 0.07, [x, y + 0.065, z], 'y', 28)
    cyl('wwInstrWhite', 0.046, 0.04, [x, y + 0.12, z], 'y', 28)
    cyl('wwInstrCover', 0.047, 0.01, [x, y + 0.145, z], 'y', 28)
    box('wwLcd', [0.04, 0.022, 0.003], [x, y + 0.12, z + 0.046])
    cyl('wwInstrBlack', 0.008, 0.02, [x + 0.05, y + 0.11, z], 'x', 6)
  }

  /**
   * A vibrating-fork level switch, in a local frame with +Z out of the mounting, turned by `rot`: a welded socket or,
   * on a slab, a flanged stub; the hex, the body, the head and its cover (the LED is a rig lamp), the M12 plug.
   */
  function levelSwitch(g, put, p, rot, onRoof) {
    const L = {}
    const lput = (mat, d) => (L[mat] ??= []).push(d)
    const lc = (mat, r, h, zc, seg) => lput(mat, g.cylinder(r, h, [0, 0, zc], { axis: 'z', segments: seg ?? 20 }))
    if (onRoof) {
      lc('wwGalv', 0.075, 0.018, 0.009, 28)
      lc('wwStainless', 0.024, 0.06, 0.048)
    } else lc('wwStainless', 0.024, 0.03, 0.015)
    const z0 = onRoof ? LSHH_ROOF_Z0 : 0
    lc('wwStainless', 0.02, 0.012, z0 + 0.036, 6)
    lc('wwStainless', 0.017, 0.06, z0 + 0.072)
    lput('wwInstrBlue', g.cylinder(0.026, 0.045, [0, 0, z0 + LSHH_HEAD_Z - 0.003], { axis: 'z', segments: 24 }))
    lput('wwInstrCover', g.cylinder(0.027, 0.01, [0, 0, z0 + LSHH_HEAD_Z + 0.022], { axis: 'z', segments: 24 }))
    lput('wwInstrBlack', g.cylinder(0.008, 0.024, [0, 0, z0 + LSHH_HEAD_Z + 0.039], { axis: 'z', segments: 12 }))
    for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { rotate: rot, translate: f8v(p) }))
  }

  /**
   * An analyser panel indoors: a stainless backboard on two galvanised posts, one controller per analyser, the sensor
   * below it (a turbidimeter or a flow cell with its probe), the sample lines in from the taps through needle valves,
   * the drains to a gutter, and the junction box. In: the kit, the panel's foot, the analyser kinds, the taps (pipework
   * anchors) and the floor the panel stands on.
   */
  function analyserPanel(k, at, units, taps, floor) {
    const { cyl, box, bbox, tube } = k
    const [x, , z] = at
    const y0 = floor
    const w = 0.3 + 0.32 * units.length
    for (const s of [-1, 1]) {
      box('wwGalv', [0.05, 1.86, 0.05], [x + (s * w) / 2, y0 + 0.93, z])
      box('wwGalv', [0.12, 0.01, 0.12], [x + (s * w) / 2, y0 + 0.005, z])
    }
    box('wwStainless', [w + 0.06, 1.0, 0.012], [x, y0 + 1.15, z + 0.031])
    const xs = units.map((u, i) => x - w / 2 + 0.15 + 0.32 * (i + 0.5))
    const zf = z + 0.037
    units.forEach((u, i) => {
      const cx = xs[i]
      bbox('wwInstrWhite', [0.144, 0.144, 0.06], [cx, y0 + 1.42, zf + 0.03], 0.008)
      box('wwLcd', [0.1, 0.07, 0.003], [cx, y0 + 1.44, zf + 0.061])
      for (let b = 0; b < 4; b++) box('wwInstrBlack', [0.016, 0.01, 0.004], [cx - 0.036 + b * 0.024, y0 + 1.375, zf + 0.061])
      if (u === 'turbidity') {
        bbox('wwInstrWhite', [0.17, 0.26, 0.13], [cx, y0 + 0.98, zf + 0.065], 0.012)
        cyl('wwInstrBlack', 0.05, 0.05, [cx, y0 + 1.135, zf + 0.065], 'y', 24)
        tube('wwCable', [[cx, y0 + 1.16, zf + 0.065], [cx, y0 + 1.348, zf + 0.065]], 0.004)
      } else {
        box('wwAcrylic', [0.09, 0.2, 0.07], [cx, y0 + 0.98, zf + 0.035])
        cyl('wwInstrBlack', 0.012, 0.17, [cx, y0 + 1.12, zf + 0.035], 'y', 14)
        cyl('wwInstrCover', 0.016, 0.03, [cx, y0 + 1.22, zf + 0.035], 'y', 14)
        tube('wwCable', [[cx, y0 + 1.235, zf + 0.035], [cx, y0 + 1.348, zf + 0.035]], 0.004)
      }
      tube('wwDrainGrey', [[cx, y0 + 0.85, zf + 0.06], [cx, y0 + 0.12, zf + 0.06]], 0.006)
    })
    box('wwDrainGrey', [w, 0.06, 0.08], [x, y0 + 0.09, z + 0.1])
    // the sample lines: a needle valve at each tap, along at the tap's height, then down or up to the panel's back
    taps.forEach((t, i) => {
      const side = t.surface === 'side+z' ? [0, 0, 1] : t.surface === 'side+x' ? [1, 0, 0] : [0, 1, 0]
      const out = add(t.c, mul(side, t.od / 2))
      const nv = add(out, mul(side, 0.03))
      box('wwStainless', [0.03, 0.03, 0.03], nv)
      box('wwInstrBlack', [0.006, 0.04, 0.006], add(nv, [0, 0.03, 0]))
      const cx = xs[Math.min(i, xs.length - 1)]
      const sy = y0 + 0.92
      const bz = z - 0.06
      tube('wwSampleTube', [nv, add(nv, mul(side, 0.06)), [add(nv, mul(side, 0.06))[0], add(nv, mul(side, 0.06))[1], bz], [cx - 0.12, add(nv, mul(side, 0.06))[1], bz], [cx - 0.12, sy, bz], [cx - 0.12, sy, zf + 0.06], [cx - 0.08, sy, zf + 0.06]], 0.005)
    })
    bbox('wwInstrCover', [0.16, 0.16, 0.08], [x + w / 2, y0 + 1.62, z - 0.07], 0.006)
    cyl('wwGalv', 0.012, 1.5, [x + w / 2 + 0.05, y0 + 0.79, z - 0.07], 'y', 10)
  }

  /**
   * A 100 mm process gauge drawn in code: the stainless case and bezel, the dial face with its ticks and red band,
   * the glass, the neck with its gauge cock (on a riser, an elbow neck to the front), and the needle on its joint.
   * In: the kit, the gauge's id, { c (dial centre), tap, up }. Out: the needle's MeshPart on `${id}NeedleHub`.
   */
  function gauge(k, id, gp) {
    const { g, cyl, box } = k
    const [x, y, z] = gp.c
    cyl('wwStainless', DIAL_R + 0.004, 0.035, [x, y, z], 'z', 36)
    cyl('wwStainless', DIAL_R + 0.007, 0.006, [x, y, z + 0.019], 'z', 36)
    cyl('wwDialFace', DIAL_R - 0.001, 0.002, [x, y, z + 0.018], 'z', 36)
    const span = GAUGE_SPAN[id]
    const ticks = 10
    for (let i = 0; i <= ticks; i++) {
      const f = i / ticks
      const a = PI / 2 + (0.5 - f) * SWEEP
      const r = DIAL_R * 0.82
      const red = f * span.max >= span.red
      box(red ? 'wwInstrRed' : 'wwInstrBlack', [0.0016, i % 5 === 0 ? 0.009 : 0.005, 0.0008], [x + r * Math.cos(a), y + r * Math.sin(a), z + 0.0195])
      // the ticks lie radially: drawn as small upright boxes; the red band behind the upper ticks
      if (red && i < ticks) {
        const a2 = PI / 2 + (0.5 - (i + 0.5) / ticks) * SWEEP
        box('wwInstrRed', [0.006, 0.003, 0.0006], [x + DIAL_R * 0.9 * Math.cos(a2), y + DIAL_R * 0.9 * Math.sin(a2), z + 0.0192])
      }
    }
    // the neck: straight up from a pipe's top, or out and up from a riser's front, with its gauge cock
    if (gp.up) {
      cyl('wwStainless', 0.0085, GAUGE_NECK, [x, gp.tap[1] + GAUGE_NECK / 2, z], 'y', 12)
      box('wwStainless', [0.022, 0.02, 0.022], [x, gp.tap[1] + GAUGE_NECK * 0.4, z])
      box('wwInstrBlack', [0.04, 0.005, 0.005], [x + 0.015, gp.tap[1] + GAUGE_NECK * 0.4, z + 0.014])
    } else {
      cyl('wwStainless', 0.0085, 0.1, [x, gp.tap[1], gp.tap[2] + 0.05], 'z', 12)
      cyl('wwStainless', 0.0085, 0.08, [x, gp.tap[1] + 0.04, z], 'y', 12)
      box('wwStainless', [0.022, 0.022, 0.02], [x, gp.tap[1], gp.tap[2] + 0.05])
      box('wwInstrBlack', [0.04, 0.005, 0.005], [x + 0.015, gp.tap[1], gp.tap[2] + 0.064])
    }
    // the needle in its hub's frame: a tapered pointer straight up (mid-scale), a short tail and the cap
    const needle = g.merge(g.box([0.0024, 0.034, 0.0007], [0, 0.01, 0]), g.box([0.0012, 0.012, 0.0007], [0, 0.031, 0]), g.cylinder(0.0028, 0.0016, [0, 0, 0.0008], { axis: 'z', segments: 14 }))
    return [{ desc: needle, material: 'wwInstrBlack', link: `${id}NeedleHub` }]
  }

  // ---- the step --------------------------------------------------------------------------------------------------------

  // how often the bubbles' captions are rebuilt (s of sim time): each repaints only when its text changes
  const DISPLAY_PERIOD_S = 0.25
  // the level switches' trip levels on the physics' view (m of water): 95 % of T-101's 3.0 m span; 97 % and 10 % of
  // the clear-well's 3.0 m (contract §3.2, §3.6)
  const SWITCH_LEVEL_M = { LSHH101: 2.85, LSHH301: 2.91, LSLL301: 0.3 }

  /**
   * What the switches and feedbacks read from the physics' view alone, for a step no controller scans.
   * In: view. Out: { tag: boolean } for every switch and feedback of IO.
   * Example: viewSwitches({ valves: { XV210A: 0 }, ... }).ZSC210A is true (closed).
   */
  function viewSwitches(view) {
    const lv = view?.levelsM ?? {}
    const vv = view?.valves ?? {}
    const run = view?.running ?? {}
    const s = {
      LSHH101: (lv.T101 ?? 0) >= SWITCH_LEVEL_M.LSHH101,
      LSHH301: (lv.T301 ?? 0) >= SWITCH_LEVEL_M.LSHH301,
      LSLL301: (lv.T301 ?? 0) <= SWITCH_LEVEL_M.LSLL301,
      ZSO101: (vv.XV101 ?? 0) >= 0.99,
    }
    s.LSHH301_HW = s.LSHH301
    s.LSLL301_HW = s.LSLL301
    for (const x of ['A', 'B']) for (const v of ['210', '211', '212', '213', '214', '215']) s[`ZSC${v}${x}`] = (vv[`XV${v}${x}`] ?? 0) <= 0.01
    for (const m of ['P101A', 'P101B', 'M103', 'P102', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']) s[`${m}_RUNNING`] = run[m] === true
    for (const t of Object.keys(IO)) if (t.endsWith('_FLT')) s[t] = false
    return s
  }

  /**
   * What the PLC reads: every IO tag's value from its controller where it has one (a test fault or a force shows),
   * else the part's own (tx, or the view's switch state), and the tags whose quality the PLC reads bad.
   * In: tx, view, readPlc(bare) → the controller's reading or undefined. Out: { seen: { tag: value }, bad: Set }.
   * Example: plcSeen({ FT101: 32.2 }, view, (t) => (t === 'FT101' ? -25 : t === 'FT101_Q' ? false : undefined)).bad
   * has FT101.
   */
  function plcSeen(tx, view, readPlc) {
    const seen = { ...viewSwitches(view) }
    const bad = new Set()
    for (const t of Object.keys(IO)) {
      const v = readPlc(t)
      if (isSwitch(t)) {
        if (v !== undefined) seen[t] = v === true || (typeof v === 'number' && v !== 0)
        continue
      }
      seen[t] = typeof v === 'number' ? v : tx[t]
      if (readPlc(`${t}_Q`) === false) bad.add(t)
    }
    return { seen, bad }
  }

  /**
   * Every bubble's caption: 'TAG  value unit', with '  BAD' after a bad tag's value. In: seen (with the gauges'
   * readings merged in), bad. Out: { 'tag<ID>': text } for ctx.display.
   * Example: displays({ FT301: 32.2 }, new Set()).tagFT301 is 'FT-301  32.2 m³/h'.
   */
  function displays(seen, bad) {
    const out = {}
    for (const it of LIST) out[`tag${it.id}`] = `${it.tag}  ${it.value(seen)}${it.io.some((t) => bad.has(t)) ? '  BAD' : ''}`
    return out
  }

  /** Each wired transmitter bubble's red-rim lamp: lit while one of its tags reads bad. */
  function rims(bad) {
    const out = {}
    for (const it of LIST) if (hasQuality(it)) out[badLamp(it)] = it.io.some((t) => bad.has(t))
    return out
  }

  /** The gauges' needle pivots' heights, for their pressures. */
  function gaugeHeights() {
    const A = wwPipingPlan().anchors
    const z = {}
    for (const [id, key] of GAUGE_SEATS) z[id] = gaugeAt(A[key]).c[1]
    return z
  }

  /**
   * The driver: turns the gauge needles, lights the level switches' LEDs, and publishes every
   * bubble's caption and rim from what the PLCs read. In: site (unused beyond the layout this module already reads; kept
   * for the §11.4 interface). Out: { drive(ctx, tx, view) }.
   */
  function createDriver(site) {
    const z = gaugeHeights()
    let shown = null
    let lit = null
    let nextAt = -Infinity
    return {
      site,
      drive(ctx, tx, view) {
        const p = ctx.params ?? {}
        const read = typeof ctx.readPlcInput === 'function' ? ctx.readPlcInput.bind(ctx) : () => undefined
        const readPlc = (bare) => (p[bare] ? read(p[bare]) : undefined)
        const pi = gaugePressures(tx, view, z)
        for (const [id] of GAUGE_SEATS) ctx.joints[`${id}Needle`] = needleAngle(pi[id], GAUGE_SPAN[id].max)
        const t = ctx.simTime ?? 0
        if (!shown || t >= nextAt) {
          const { seen, bad } = plcSeen(tx, view, readPlc)
          Object.assign(seen, pi)
          shown = displays(seen, bad)
          lit = { ...rims(bad), LSHH101Led: seen.LSHH101 === true, LSHH301Led: seen.LSHH301 === true || seen.LSHH301_HW === true, LSLL301Led: seen.LSLL301 === true || seen.LSLL301_HW === true }
          nextAt = t + DISPLAY_PERIOD_S
        }
        for (const name in lit) ctx.lamps[name] = lit[name]
        if (!p[SHOW]) return
        for (const name in shown) ctx.display(name, shown[name])
      },
    }
  }

  return { IO, LIST, KIND, PARAMS, MATERIALS, JOINTS, LAMPS, ioCaption, needleAngle, gaugePressures, plcSeen, displays, rims, viewSwitches, rig, geometry, createDriver, places, GAUGE_SPAN, BAD_RIM }
})()

/** The instruments' own params (the promo toggle showInstrumentTags), spread into ww.plant's params. */
const WW_INSTRUMENT_PARAMS = WW_INSTR.PARAMS
/** The instruments' downloaded models and textures (manifest `assets`): none; every body is drawn in code. */
/** The materials the instruments and the pipework draw in (manifest `materials`). */
/** The names of the instruments' joints: the gauge needles. */
const WW_INSTRUMENT_JOINTS = WW_INSTR.JOINTS
/** The names of the instruments' lamps: the level switches' LEDs and each wired transmitter bubble's red rim. */
const WW_INSTRUMENT_LAMPS = WW_INSTR.LAMPS
/** Every PLC-read tag's controller and I/O point (contract §6.2, §6.3; equal to wwTags.json). */
/** Every instrument bubble: { id, tag, kind, io, value(seen), w? }. */
/** A bubble's I/O caption. Example: wwIoCaption(['FT301']) is 'PLC-03 AI-4.1'. */
/** A gauge needle's angle for a reading on a span. */
/** The local gauges' readings from tx and view. */
/** What the PLCs read and which tags read bad. */
/** The bubbles' captions. */
/** The red-rim lamps. */
/** The lit colour of a bad bubble's rim. */
/** The gauges' spans. */

/**
 * The instruments' rig. In: nothing. Out: { links, joints }: the rig links and the joint definitions named in
 * WW_INSTRUMENT_JOINTS. Example: rig() { return { links: [..., ...wwInstrumentRig().links], ... } } in ww.plant/part.js.
 */

/**
 * The instruments' drawn meshes. In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwInstrumentGeometry(g)] } in ww.plant/part.js.
 */
function wwInstrumentGeometry(g) {
  return WW_INSTR.geometry(g)
}

/**
 * The instruments' driver: needles, indicators, LEDs and tag bubbles.
 * In: site, the layout the instruments seat by ({ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES } from wwLayout.js).
 * Out: { drive(ctx, tx, view) }, called once per step with tx, each §6.2 bare tag's reported value (what the PLC sees,
 * before test faults), and view, the physics' view of the step (§11.4).
 * Example: instruments ??= wwCreateInstrumentDriver(site); instruments.drive(ctx, tx, view)
 */
function wwCreateInstrumentDriver(site) {
  return WW_INSTR.createDriver(site)
}

const WW_PREFIX = { PLC01: '', PLC02: 'PLC02::', PLC03: 'PLC03::' }

// The §6.2 transmitters: [bare tag, PLC, unit, start value, where the start value comes from]. Each also has a
// `<TAG>_Q` quality bit. The start values are the default family of §7.6 (5 NTU, 15 °C, demand x 1.0) with P-101A,
// P-501A and P-401A duty and the B machines and the wash machines stopped.
const WW_TRANSMITTERS = [
  ['LT101', 'PLC01', '%', 60, '§7.6 T-101 start'],
  ['FT101', 'PLC01', 'm3/h', 32.2, '§7.6 D(0) at scale 1'],
  ['PT101', 'PLC01', 'bar g', 0.85, '§3.2: 7.4 m of pump head at 73.8 % and 32.2 m3/h plus 1.5 m of suction head (estimate)'],
  ['AIT101', 'PLC01', 'NTU', 5, '§3.1 design turbidity'],
  ['TT101', 'PLC01', '°C', 15, '§3.1 design temperature'],
  ['FT102', 'PLC01', 'L/h', 0.51, '§7.6 P-102 stroke 10.1 % x 5.0 L/h'],
  ['LT102', 'PLC01', '%', 80, '§7.6 T-102 start'],
  ['P101A_CUR', 'PLC01', 'A', 4.0, '§3.2 at 73.8 % and about 1 kW shaft (estimate)'],
  ['P101B_CUR', 'PLC01', 'A', 0, 'standby, stopped'],
  ['P101A_VIB_VEL', 'PLC01', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['P101B_VIB_VEL', 'PLC01', 'mm/s', 0, 'stopped'],
  ['P101A_VIB_HF', 'PLC01', 'g', 0.2, '§7.7 healthy band 0.1-0.3'],
  ['P101B_VIB_HF', 'PLC01', 'g', 0, 'stopped'],
  ['P101A_TBRG', 'PLC01', '°C', 55, '§7.7 healthy band 45-65'],
  ['P101B_TBRG', 'PLC01', '°C', 25, 'stopped, at the 25 °C ambient'],
  ['M103_CUR', 'PLC01', 'A', 0.51, '§5.1 at 67 % speed'],
  ['M103_VIB_VEL', 'PLC01', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['M103_VIB_GMF', 'PLC01', 'mm/s', 0.45, '§7.7 healthy band 0.3-0.6'],
  ['LT201A', 'PLC02', '%', 51.6, '§3.4 level at deposit 0.25 and 3.2 m/h: +5.77'],
  ['LT201B', 'PLC02', '%', 59.9, '§3.4 level at deposit 0.65 and 3.2 m/h: +6.12'],
  ['DPT202A', 'PLC02', 'bar', 0.056, '§3.4 head loss = level - 5.2 m'],
  ['DPT202B', 'PLC02', 'bar', 0.09, '§3.4 head loss = level - 5.2 m'],
  ['AIT203A', 'PLC02', 'NTU', 0.08, 'P10: 1.5 % of 5 NTU'],
  ['AIT203B', 'PLC02', 'NTU', 0.08, 'P10: 1.5 % of 5 NTU'],
  ['FT204', 'PLC02', 'm3/h', 0, 'no wash'],
  ['PT205', 'PLC02', 'bar g', 0, 'blower stopped'],
  ['PT206', 'PLC02', 'mbar g', 0, 'blower stopped'],
  ['P203_CUR', 'PLC02', 'A', 0, 'stopped'],
  ['P203_VIB_VEL', 'PLC02', 'mm/s', 0, 'stopped'],
  ['P203_VIB_HF', 'PLC02', 'g', 0, 'stopped'],
  ['P203_TBRG', 'PLC02', '°C', 25, 'stopped, at ambient'],
  ['B204_CUR', 'PLC02', 'A', 0, 'stopped'],
  ['B204_VIB_VEL', 'PLC02', 'mm/s', 0, 'stopped'],
  ['B204_VIB_HF', 'PLC02', 'g', 0, 'stopped'],
  ['B204_TBRG', 'PLC02', '°C', 25, 'stopped, at ambient'],
  ['LT301', 'PLC03', '%', 75, '§7.6 clear-well start'],
  ['FT301', 'PLC03', 'm3/h', 32.2, '§7.6 production'],
  ['AIT401', 'PLC03', 'mg/L', 1.9, '§7.6 INIT_CL_IN_SP'],
  ['AIT402', 'PLC03', 'mg/L', 1.0, '§7.6 1.0 mg/L out'],
  ['AIT403', 'PLC03', 'pH', 6.98, '§3.3 after alum and NaOCl'],
  ['LT401', 'PLC03', '%', 80, '§7.6 T-401 start'],
  ['PT501', 'PLC03', 'bar g', 4.0, '§3.7 setpoint'],
  ['FT502', 'PLC03', 'm3/h', 32.2, '§7.6 D(0)'],
  ['P501A_CUR', 'PLC03', 'A', 13, '§3.7 at 83.5 % and 32.2 m3/h (estimate)'],
  ['P501B_CUR', 'PLC03', 'A', 0, 'standby, stopped'],
  ['P501A_VIB_VEL', 'PLC03', 'mm/s', 1.5, '§7.7 healthy band 1.0-2.0'],
  ['P501A_VIB_HF', 'PLC03', 'g', 0.2, '§7.7 healthy band 0.1-0.3'],
  ['P501A_TBRG', 'PLC03', '°C', 55, '§7.7 healthy band 45-65'],
  ['P501B_VIB_VEL', 'PLC03', 'mm/s', 0, 'stopped'],
  ['P501B_VIB_HF', 'PLC03', 'g', 0, 'stopped'],
  ['P501B_TBRG', 'PLC03', '°C', 25, 'stopped, at ambient'],
]

const WW_FILTER_VALVES = ['210', '211', '212', '213', '214', '215']

// The §6.4 commands: [bare tag, PLC, type].
const WW_COMMANDS = [
  ['XV101_OPEN', 'PLC01', 'BOOL'],
  ['P101A_RUN', 'PLC01', 'BOOL'],
  ['P101B_RUN', 'PLC01', 'BOOL'],
  ['P101A_SPEED_SP', 'PLC01', 'REAL'],
  ['P101B_SPEED_SP', 'PLC01', 'REAL'],
  ['P102_RUN', 'PLC01', 'BOOL'],
  ['P102_SPEED_SP', 'PLC01', 'REAL'],
  ['M103_RUN', 'PLC01', 'BOOL'],
  ['M103_SPEED_SP', 'PLC01', 'REAL'],
  ...['A', 'B'].flatMap((x) => WW_FILTER_VALVES.map((v) => [`XV${v}${x}_OPEN`, 'PLC02', 'BOOL'])),
  ['P203_RUN', 'PLC02', 'BOOL'],
  ['B204_RUN', 'PLC02', 'BOOL'],
  ['P401A_RUN', 'PLC03', 'BOOL'],
  ['P401B_RUN', 'PLC03', 'BOOL'],
  ['P401A_SPEED_SP', 'PLC03', 'REAL'],
  ['P401B_SPEED_SP', 'PLC03', 'REAL'],
  ['P501A_RUN', 'PLC03', 'BOOL'],
  ['P501B_RUN', 'PLC03', 'BOOL'],
  ['P501A_SPEED_SP', 'PLC03', 'REAL'],
  ['P501B_SPEED_SP', 'PLC03', 'REAL'],
]

// The §6.3 feedbacks and switches: [bare tag, PLC].
const WW_FEEDBACKS = [
  ['ZSO101', 'PLC01'],
  ['LSHH101', 'PLC01'],
  ['P101A_RUNNING', 'PLC01'],
  ['P101B_RUNNING', 'PLC01'],
  ['P101A_FLT', 'PLC01'],
  ['P101B_FLT', 'PLC01'],
  ['M103_FLT', 'PLC01'],
  ['P102_RUNNING', 'PLC01'],
  ['M103_RUNNING', 'PLC01'],
  ['LSHH301_HW', 'PLC01'],
  ...['A', 'B'].flatMap((x) => WW_FILTER_VALVES.map((v) => [`ZSC${v}${x}`, 'PLC02'])),
  ['P203_RUNNING', 'PLC02'],
  ['B204_RUNNING', 'PLC02'],
  ['LSLL301_HW', 'PLC02'],
  ['LSHH301', 'PLC03'],
  ['LSLL301', 'PLC03'],
  ['P401A_RUNNING', 'PLC03'],
  ['P401B_RUNNING', 'PLC03'],
  ['P501A_RUNNING', 'PLC03'],
  ['P501B_RUNNING', 'PLC03'],
  ['P501A_FLT', 'PLC03'],
  ['P501B_FLT', 'PLC03'],
]

// The §6.6 TRUTH_ tags (bare; for datasets and tests only, never declared in a program): [tag, type].
const WW_WEAR_MODES = ['P101A_BEARING', 'P101B_BEARING', 'P203_BEARING', 'P501A_BEARING', 'P501B_BEARING', 'B204_BEARING', 'M103_GEARBOX', 'P102_DIAPHRAGM', 'P401A_DIAPHRAGM', 'P401B_DIAPHRAGM', 'F201A_FOULING', 'F201B_FOULING', 'B204_FILTER']
const WW_HEALTH_MACHINES = ['P101A', 'P101B', 'P203', 'P501A', 'P501B', 'B204', 'M103', 'P102', 'P401A', 'P401B', 'F201A', 'F201B']
const WW_TRUTHS = [
  ...['RAW_IN', 'FT101', 'FLOC_OUT', 'F201A_OUT', 'F201B_OUT', 'F201A_TO_WASTE', 'F201B_TO_WASTE', 'F201A_WASHWATER', 'F201B_WASHWATER', 'P203_FLOW', 'FT301', 'DEMAND', 'FT502', 'P102_DELIVERY', 'P401_DELIVERY'],
  ...['T101_VOLUME', 'T103_VOLUME', 'F201A_VOLUME', 'F201B_VOLUME', 'T301_VOLUME', 'T102_VOLUME', 'T401_VOLUME'],
  ...['T101_OVERFLOW', 'T103_OVERFLOW', 'F201A_OVERFLOW', 'F201B_OVERFLOW', 'T301_OVERFLOW'],
  ...['RAW_NTU', 'COAG_DOSE', 'COAG_EFF', 'FLOC_G', 'FLOC_GT', 'F201A_NTU', 'F201B_NTU', 'CL_INLET', 'CL_FINAL', 'PH_FINAL', 'CT', 'CT_INST', 'WATER_TEMP'],
  ...['F201A_SIGMA', 'F201B_SIGMA', 'F201A_SIGMA_IRR', 'F201B_SIGMA_IRR'],
  ...['P101A', 'P101B', 'P203', 'P501A', 'P501B'].flatMap((m) => [`${m}_CAVITATION`, `${m}_AIR`]),
  'B204_AIRFLOW',
  'M103_GEAR_EFF',
  ...WW_WEAR_MODES,
]
  .map((t) => [`TRUTH_${t}`, 'REAL'])
  .concat(WW_HEALTH_MACHINES.flatMap((m) => [[`TRUTH_${m}_HEALTH`, 'INT'], [`TRUTH_${m}_RUL_H`, 'REAL'], [`TRUTH_${m}_RUNH`, 'REAL'], [`TRUTH_${m}_REPLACED`, 'BOOL']]))

// STUB (W1 replaces): the constants the TRUTH_ tags hold, at the §7.6 default start state. Unlisted ones hold 0; a
// RUL is -1 while no wear process is active (§5.2).
const WW_STUB_TRUTH = {
  TRUTH_RAW_IN: 32.2,
  TRUTH_FT101: 32.2,
  TRUTH_FLOC_OUT: 32.2,
  TRUTH_F201A_OUT: 16.1,
  TRUTH_F201B_OUT: 16.1,
  TRUTH_FT301: 32.2,
  TRUTH_DEMAND: 32.2,
  TRUTH_FT502: 32.2,
  TRUTH_T301_VOLUME: 218.25,
  TRUTH_RAW_NTU: 5,
  TRUTH_WATER_TEMP: 15,
  TRUTH_CL_INLET: 1.9,
  TRUTH_CL_FINAL: 1.0,
  TRUTH_PH_FINAL: 6.98,
  TRUTH_CT: 49,
  TRUTH_CT_INST: 29,
  TRUTH_FLOC_G: 50,
  TRUTH_M103_GEAR_EFF: 0.94,
}

// The pump speeds and valves of the physics' view (§11.4).
const WW_VIEW_MACHINES = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']
const WW_VIEW_VALVES = ['XV101', ...['A', 'B'].flatMap((x) => WW_FILTER_VALVES.map((v) => `XV${v}${x}`))]
// STUB (W1 replaces): the vessels' water levels in metres at the §7.6 start (filters above their floor at +3.6)
const WW_STUB_LEVELS_M = { T101: 1.8, T102: 0.8, T103: 4.5, F201A: 2.17, F201B: 2.52, T301: 2.25, T401: 0.8 }

/**
 * One tag param, defaulting to its full name on its controller.
 * In: bare tag, PLC, direction ('out' the part writes it, 'in' it reads it), ST type, group, description.
 * Out: the param spec. Example: wwTagParam('DPT202A', 'PLC02', 'out', 'REAL', 'Comms/PLC02', 'F-201A head loss').
 */
function wwTagParam(bare, plc, dir, stType, group, desc) {
  const name = `${WW_PREFIX[plc] ?? ''}${bare}`
  return { type: 'tag', dir, stType, default: name, label: bare, group, desc }
}

/**
 * The part's tag params: every §6.2 transmitter and its quality bit, every §6.3 feedback, every §6.4 command and every
 * §6.6 TRUTH_ tag, each defaulting to its full name in wwTags.json. SIM_ tags are read by fixed name, not by param.
 * In: nothing. Out: the params object entries. Used once, to build `params` below.
 */
function wwTagParams() {
  const out = {}
  for (const [bare, plc, unit, , ] of WW_TRANSMITTERS) {
    out[bare] = { ...wwTagParam(bare, plc, 'out', 'REAL', `Comms/${plc}`, `${bare} as its transmitter reports it`), unit }
    out[`${bare}_Q`] = wwTagParam(`${bare}_Q`, plc, 'out', 'BOOL', `Comms/${plc}/Quality`, `${bare} quality: true while the signal is good`)
  }
  for (const [bare, plc] of WW_FEEDBACKS) out[bare] = wwTagParam(bare, plc, 'out', 'BOOL', `Comms/${plc}`, `${bare} feedback or switch`)
  for (const [bare, plc, type] of WW_COMMANDS) out[bare] = wwTagParam(bare, plc, 'in', type, `Comms/${plc}`, `${bare} command`)
  for (const [tag, type] of WW_TRUTHS) out[tag] = wwTagParam(tag, null, 'out', type, 'Truth', `${tag}: for datasets and tests only; no PLC reads it`)
  return out
}

/**
 * STUB (W1 replaces): the physics' view of this step (§11.4), from the commands alone.
 * In: cmd, a function from a command's bare tag to its value. Out: { levelsM, speeds, valves, running, airScour,
 * backwashing } in the frozen shape of §11.4. Example: const view = wwStubView((t) => commands[t]).
 */
function wwStubView(cmd) {
  const speeds = {}
  const running = {}
  for (const m of WW_VIEW_MACHINES) {
    const sp = cmd(`${m}_SPEED_SP`)
    running[m] = cmd(`${m}_RUN`) === true
    // the DOL machines (P-203, B-204) have no speed reference: full speed while running
    speeds[m] = running[m] ? (typeof sp === 'number' ? Math.max(0, Math.min(1, sp / 100)) : 1) : 0
  }
  const valves = {}
  for (const v of WW_VIEW_VALVES) valves[v] = cmd(`${v}_OPEN`) === true ? 1 : 0
  return { levelsM: { ...WW_STUB_LEVELS_M }, speeds, valves, running, airScour: { F201A: 0, F201B: 0 }, backwashing: { F201A: 0, F201B: 0 } }
}

// the rigs the modules contribute, built once
const WW_EQUIPMENT_RIG = wwEquipmentRig()
// the layout the instruments seat by
const WW_SITE = { equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }

let wwInstruments = null

definePart({
  lamps: [...WW_EQUIPMENT_RIG.lamps, ...WW_INSTRUMENT_LAMPS],
  joints: [...WW_EQUIPMENT_RIG.joints.map((j) => j.name), ...WW_INSTRUMENT_JOINTS],
  params: {
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'The noise realisation when SIM_SEED is 0 or absent (P22).' },
    rawTurbidityNtu: { type: 'number', default: 5, min: 0, max: 100, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Raw turbidity when SIM_RAW_TURBIDITY is 0 or absent (§3.1, §5.3).' },
    waterTempC: { type: 'number', default: 15, min: 1, max: 40, step: 0.5, unit: '°C', label: 'Water temperature', group: 'Process', desc: 'Water temperature when SIM_WATER_TEMP is 0 or absent (§3.1, §5.3).' },
    t102StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, unit: '%', label: 'T-102 start level', group: 'Start state', desc: 'Coagulant day tank level at the start (§7.6).' },
    t401StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, unit: '%', label: 'T-401 start level', group: 'Start state', desc: 'Hypochlorite tank level at the start (§7.6).' },
    ...WW_INSTRUMENT_PARAMS,
    ...wwTagParams(),
  },
  geometry(g) {
    return [...wwEquipmentGeometry(g), ...wwPipingGeometry(g), ...wwInstrumentGeometry(g)]
  },
  step(ctx) {
    const p = ctx.params
    const commands = {}
    for (const [bare, , type] of WW_COMMANDS) {
      const tag = p[bare]
      commands[bare] = type === 'BOOL' ? (tag ? ctx.readTag(tag) === true : false) : tag ? ctx.readNumber(tag) : 0
    }
    const cmd = (bare) => commands[bare]

    // STUB (W1 replaces): the physics. What each transmitter reports, by bare tag (the `tx` of §11.4).
    const tx = {}
    for (const [bare, , , start] of WW_TRANSMITTERS) tx[bare] = start
    // STUB (W1 replaces): every feedback echoes its command; no switch is made, no drive faults
    const feedback = {
      ZSO101: cmd('XV101_OPEN'),
      P101A_RUNNING: cmd('P101A_RUN'),
      P101B_RUNNING: cmd('P101B_RUN'),
      P102_RUNNING: cmd('P102_RUN'),
      M103_RUNNING: cmd('M103_RUN'),
      P203_RUNNING: cmd('P203_RUN'),
      B204_RUNNING: cmd('B204_RUN'),
      P401A_RUNNING: cmd('P401A_RUN'),
      P401B_RUNNING: cmd('P401B_RUN'),
      P501A_RUNNING: cmd('P501A_RUN'),
      P501B_RUNNING: cmd('P501B_RUN'),
    }
    for (const x of ['A', 'B']) for (const v of WW_FILTER_VALVES) feedback[`ZSC${v}${x}`] = !cmd(`XV${v}${x}_OPEN`)
    const view = wwStubView(cmd)

    // what the transmitters report, each with a good quality bit; test faults act on these after the part (P21)
    for (const [bare] of WW_TRANSMITTERS) {
      if (p[bare]) ctx.writeNumber(p[bare], tx[bare])
      if (p[`${bare}_Q`]) ctx.writeTag(p[`${bare}_Q`], true)
    }
    for (const [bare] of WW_FEEDBACKS) if (p[bare]) ctx.writeTag(p[bare], feedback[bare] === true)
    for (const [tag, type] of WW_TRUTHS) {
      if (!p[tag]) continue
      if (type === 'BOOL') ctx.writeTag(p[tag], false)
      else ctx.writeNumber(p[tag], WW_STUB_TRUTH[tag] ?? (tag.endsWith('_RUL_H') ? -1 : 0))
    }

    // the visuals follow the true state; the instruments show what the transmitters report
    wwDriveEquipment(ctx, view)
    wwInstruments ??= wwCreateInstrumentDriver(WW_SITE)
    wwInstruments.drive(ctx, tx, view)
  },
})
