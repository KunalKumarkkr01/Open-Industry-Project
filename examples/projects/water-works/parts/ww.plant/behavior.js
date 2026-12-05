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
const WW_ELEV = {
  T103_OVERFLOW: 8.25,
  FLOC_WL: 8.1,
  FILTER_INLET_WEIR: 7.7,
  FILTER_OVERFLOW: 7.5,
  FILTER_HH: 7.42,
  FILTER_LIMITER_LO: 7.3,
  FILTER_LIMITER_HI: 7.46,
  FILTER_BACKUP_TRIGGER: 7.21,
  FILTER_TERMINAL: 7.14,
  TROUGH_LIP: 5.6,
  OUTLET_WEIR_CREST: 5.2,
  SAND_SURFACE: 5.0,
  ROOF_SLAB_TOP: 3.6,
  ROOF_SLAB_UNDERSIDE: 3.25,
  T301_OVERFLOW: 3.0,
  T301_NORMAL: 2.25,
  T301_FLOOR: 0,
  SUMP_FLOOR: -1.0,
  T101_OVERFLOW: 3.0,
  FILTER_PLATFORM: 7.8,
  MONORAIL_BEAM: 10.8,
}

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
 * The end-suction pump sets (wwEquipment.js draws them from one downloaded model, docs/wtp3/layout.md): the model's
 * uniform scale `k`, the concrete plinth under its baseplate, and `yaw` (0: shaft along +X with the suction end at -X).
 * The suction and discharge nozzles below follow from these. Example: WW_PUMP_SETS.P501A.k is 1.3.
 */
const WW_PUMP_SETS = {
  P101A: { k: 1.1, plinth: 0.2, yaw: 0 },
  P101B: { k: 1.1, plinth: 0.2, yaw: 0 },
  P203: { k: 1.2, plinth: 0.2, yaw: 0 },
  P501A: { k: 1.3, plinth: 0.25, yaw: 0 },
  P501B: { k: 1.3, plinth: 0.25, yaw: 0 },
}

/**
 * Every nozzle piping draws from or to (§11.4): `at` the flange face [x, y, z], `dir` the outward unit vector, `dn` the
 * nominal bore of the flange. Piping (W4) owns every flange at a nozzle; the equipment (W3) draws the stub or the pump
 * flange it bolts to. Vessel nozzles stand 0.2 m (steel tanks) or 0.15 m (filter boxes) off the shell. A nozzle that
 * moves is recorded in docs/wtp3/layout.md with its old and new position.
 *
 * Instrument tappings on the equipment (W4 seats the instrument on them) end in `_LT`, `_LS`, `_DP` or `_SAMPLE`.
 */
const WW_NOZZLES = {
  // ---- T-101 raw-water tank: shell outer radius 1.51, nozzle stubs 0.2 long ----
  // XV-101 at (-17.2, 2.9, -6.0) on the raw line from the west wall: T-101's west shell at that height (§9.2)
  T101_INLET: { at: [-16.71, 2.9, -6.0], dir: [-1, 0, 0], dn: 100 },
  // the DN150 side outlet with its vortex breaker, centreline 0.25 m above the floor (§3.2), on the east side (§9.2)
  T101_OUTLET: { at: [-13.29, 0.25, -6.0], dir: [1, 0, 0], dn: 150 },
  // overflow at +3.0 (§3.1): the back shell, to the drain along the rack
  T101_OVERFLOW: { at: [-15.0, 2.95, -7.71], dir: [0, 0, -1], dn: 100 },
  // LT-101's radar on the roof, and LSHH-101 (95 %, +2.85) on the shell's north-east side
  T101_LT: { at: [-14.4, 3.42, -6.6], dir: [0, 1, 0], dn: 80 },
  T101_LS: { at: [-13.519, 2.85, -6.855], dir: [0.866, 0, -0.5], dn: 50 },

  // ---- intake pumps (WW_PUMP_SETS): suction flange facing T-101 (-X), discharge flange on top of the casing. The
  // pump flanges are the model's; piping reduces T-101's DN150 to the DN100 suction (§3.2) and increases the discharge ----
  P101A_SUCTION: { at: [-10.9931, 0.4377, -7.2], dir: [-1, 0, 0], dn: 100 },
  P101A_DISCHARGE: { at: [-10.8938, 0.6624, -7.2], dir: [0, 1, 0], dn: 50 },
  P101B_SUCTION: { at: [-10.9931, 0.4377, -4.8], dir: [-1, 0, 0], dn: 100 },
  P101B_DISCHARGE: { at: [-10.8938, 0.6624, -4.8], dir: [0, 1, 0], dn: 50 },

  // ---- MX-102 static mixer: a flanged DN100 spool in the rising main at x -8.5, z -6.0, y 2.5 ... 3.4 ----
  MX102_INLET: { at: [-8.5, 2.5, -6.0], dir: [0, -1, 0], dn: 100 },
  MX102_OUTLET: { at: [-8.5, 3.4, -6.0], dir: [0, 1, 0], dn: 100 },
  // the dosing quill's boss on the mixer's inlet end, facing the rack (-Z)
  MX102_DOSING_QUILL: { at: [-8.5, 2.62, -6.2], dir: [0, 0, -1], dn: 15 },

  // ---- T-102 coagulant IBC in its bund, P-102 on the bund's east wall panel (pump front +X) ----
  // the IBC's bottom outlet valve, facing the pump
  T102_OUTLET: { at: [-14.04, 0.3, 4.0], dir: [1, 0, 0], dn: 50 },
  T102_LT: { at: [-14.7, 1.4, 3.75], dir: [0, 1, 0], dn: 50 },
  // the metering pump's dosing head: suction valve below the head, discharge valve above it
  P102_SUCTION: { at: [-13.11, 0.94, 4.2], dir: [0, 0, 1], dn: 15 },
  P102_DISCHARGE: { at: [-13.11, 1.1, 4.2], dir: [0, 1, 0], dn: 15 },

  // ---- T-103 flocculator: base +3.6, shell outer radius 1.51, nozzle stubs 0.2 long ----
  // inlet at the base from the rising main (§3.3, R18), on the west side
  T103_INLET: { at: [-5.71, 3.85, -4.0], dir: [-1, 0, 0], dn: 100 },
  // the outlet launder behind the +8.1 weir, out of the east shell into the splitter box's west face
  T103_OUTLET: { at: [-2.29, 7.85, -4.0], dir: [1, 0, 0], dn: 200 },
  // overflow at +8.25 to the works drain, on the back shell
  T103_OVERFLOW: { at: [-4.0, 8.25, -5.71], dir: [0, 0, -1], dn: 150 },

  // ---- influent splitter box (x -2.1 ... -1.1, z -5 ... -3, base +7.3, top +8.3) ----
  SPLITTER_IN: { at: [-2.1, 7.85, -4.0], dir: [-1, 0, 0], dn: 200 },
  // the chambers behind the two +7.7 weirs, each drained to its filter
  SPLITTER_OUT_A: { at: [-1.1, 7.45, -3.5], dir: [1, 0, 0], dn: 150 },
  SPLITTER_OUT_B: { at: [-1.1, 7.45, -4.5], dir: [1, 0, 0], dn: 150 },

  // ---- F-201A/B: steel boxes 2.5 x 2.0, floor +3.6, front wall z -4.0, stubs 0.15 long (to z -3.85) ----
  // Front wall, plenum row (centre +3.85): air, backwash water, filter-to-waste, filtered water. Above the bed: the
  // washwater drain out of the gullet at the box's west end, and the influent just over the trough lip (submerged).
  F201A_AIR: { at: [-0.4, 3.85, -3.85], dir: [0, 0, 1], dn: 100 },
  F201A_BACKWASH: { at: [0.15, 3.85, -3.85], dir: [0, 0, 1], dn: 200 },
  F201A_WASTE: { at: [0.75, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201A_OUTLET: { at: [1.35, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201A_DRAIN: { at: [-0.45, 5.2, -3.85], dir: [0, 0, 1], dn: 250 },
  F201A_INLET: { at: [0.0, 5.75, -3.85], dir: [0, 0, 1], dn: 150 },
  // the overflow (crest +7.5 in an internal box) out of the back wall, to the works drain
  F201A_OVERFLOW: { at: [1.4, 7.3, -6.15], dir: [0, 0, -1], dn: 150 },
  // DPT-202A's tappings: over the bed and into the plenum
  F201A_DP_HI: { at: [1.05, 5.4, -3.85], dir: [0, 0, 1], dn: 15 },
  F201A_DP_LO: { at: [1.05, 3.75, -3.85], dir: [0, 0, 1], dn: 15 },
  F201B_AIR: { at: [2.6, 3.85, -3.85], dir: [0, 0, 1], dn: 100 },
  F201B_BACKWASH: { at: [3.15, 3.85, -3.85], dir: [0, 0, 1], dn: 200 },
  F201B_WASTE: { at: [3.75, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201B_OUTLET: { at: [4.35, 3.85, -3.85], dir: [0, 0, 1], dn: 150 },
  F201B_DRAIN: { at: [2.55, 5.2, -3.85], dir: [0, 0, 1], dn: 250 },
  F201B_INLET: { at: [3.0, 5.75, -3.85], dir: [0, 0, 1], dn: 150 },
  F201B_OVERFLOW: { at: [4.4, 7.3, -6.15], dir: [0, 0, -1], dn: 150 },
  F201B_DP_HI: { at: [4.05, 5.4, -3.85], dir: [0, 0, 1], dn: 15 },
  F201B_DP_LO: { at: [4.05, 3.75, -3.85], dir: [0, 0, 1], dn: 15 },

  // ---- the weir boxes on the roof ----
  // filtered water in from the header (y 4.2); out through the roof into compartment 1 (the drop, inside T-301)
  OUTLET_WEIR_BOX_IN: { at: [-0.95, 4.2, -7.2], dir: [1, 0, 0], dn: 150 },
  OUTLET_WEIR_BOX_OUT: { at: [-1.6, 3.25, -7.2], dir: [0, -1, 0], dn: 200 },
  // the hypochlorite dose point over the drop (§3.6)
  OUTLET_WEIR_BOX_DOSE: { at: [-1.35, 5.68, -7.0], dir: [0, 1, 0], dn: 15 },
  FTW_WEIR_BOX_IN: { at: [-1.05, 4.2, -2.9], dir: [1, 0, 0], dn: 150 },
  FTW_WEIR_BOX_OUT: { at: [-2.15, 3.85, -2.9], dir: [-1, 0, 0], dn: 150 },

  // ---- T-301 clear-well ----
  // overflow at +3.0 out of compartment 1 through the back wall, to the drain along the rack
  T301_OVERFLOW: { at: [-5.0, 2.9, -8.3], dir: [0, 0, -1], dn: 200 },
  // roof tappings over compartment 5, in front of the roof walkway and west of the stair to the filter platform:
  // LT-301, LSHH-301, LSLL-301
  T301_LT: { at: [-4.4, 3.75, -0.25], dir: [0, 1, 0], dn: 100 },
  T301_LSHH: { at: [-3.8, 3.75, -0.25], dir: [0, 1, 0], dn: 50 },
  T301_LSLL: { at: [-3.2, 3.75, -0.25], dir: [0, 1, 0], dn: 50 },
  // AIT-401's sample point: through the roof into compartment 1, after the drop, beside its panel
  T301_AIT401_SAMPLE: { at: [-0.9, 3.75, -7.3], dir: [0, 1, 0], dn: 15 },
  // P-203's suction leaves the compartment-5 sump through the front wall at x 5.2, y 0.15 (§3.6, §9.2); DN300 is the
  // bellmouth's size, the pipe's is W4's
  T301_P203_SUCTION: { at: [5.2, 0.15, 0.3], dir: [0, 0, 1], dn: 300 },
  // P-501A's and P-501B's suctions leave the sump through the east wall at y 0.15, z -1.1 and -0.4 (§3.6, §9.2); DN250
  // is the bellmouth's size, the pipe's is W4's
  T301_P501A_SUCTION: { at: [6.3, 0.15, -1.1], dir: [1, 0, 0], dn: 250 },
  T301_P501B_SUCTION: { at: [6.3, 0.15, -0.4], dir: [1, 0, 0], dn: 250 },

  // ---- P-203 backwash pump (WW_PUMP_SETS): suction at -X, discharge on top, under the riser at x 4.6 ----
  P203_SUCTION: { at: [4.662, 0.4593, 2.0], dir: [-1, 0, 0], dn: 125 },
  P203_DISCHARGE: { at: [4.7704, 0.7045, 2.0], dir: [0, 1, 0], dn: 65 },

  // ---- B-204 in its acoustic hood (x -3.4 ... -1.6, z 1.55 ... 2.85, top +1.6) ----
  // the inlet filter-silencer's outlet into the hood's west face (drawn with the blower; PT-206 taps here)
  B204_INLET: { at: [-3.4, 1.1, 2.2], dir: [-1, 0, 0], dn: 150 },
  // the discharge through the hood's roof, after the package's silencer and non-return valve
  B204_DISCHARGE: { at: [-2.0, 1.75, 2.0], dir: [0, 1, 0], dn: 100 },

  // ---- high-lift pumps (WW_PUMP_SETS) ----
  P501A_SUCTION: { at: [8.9172, 0.5309, -6.6], dir: [-1, 0, 0], dn: 125 },
  P501A_DISCHARGE: { at: [9.0346, 0.7965, -6.6], dir: [0, 1, 0], dn: 65 },
  P501B_SUCTION: { at: [8.9172, 0.5309, -4.0], dir: [-1, 0, 0], dn: 125 },
  P501B_DISCHARGE: { at: [9.0346, 0.7965, -4.0], dir: [0, 1, 0], dn: 65 },

  // ---- T-401 hypochlorite tank in its bund; P-401A/B on the bund's west wall panel (pump fronts -X) ----
  // the suction lance's head on the tank's lid
  T401_OUTLET: { at: [14.12, 1.03, 6.0], dir: [0, 1, 0], dn: 15 },
  T401_LT: { at: [13.86, 1.03, 6.1], dir: [0, 1, 0], dn: 50 },
  P401A_SUCTION: { at: [12.355, 0.94, 5.2], dir: [0, 0, -1], dn: 15 },
  P401A_DISCHARGE: { at: [12.355, 1.1, 5.2], dir: [0, 1, 0], dn: 15 },
  P401B_SUCTION: { at: [12.355, 0.94, 6.4], dir: [0, 0, -1], dn: 15 },
  P401B_DISCHARGE: { at: [12.355, 1.1, 6.4], dir: [0, 1, 0], dn: 15 },
  // the outgoing main leaves through the east wall at z = -5.6, y 1.0 (§9.2)
  HALL_MAIN_OUT: { at: [19.98, 1.0, -5.6], dir: [1, 0, 0], dn: 150 },
  // the raw supply enters through the west wall at z = -6 (§9.2), at XV-101's height
  HALL_RAW_IN: { at: [-19.98, 2.9, -6.0], dir: [-1, 0, 0], dn: 100 },
}

/**
 * The actuated valves (§3.9): wafer butterfly valves with pneumatic rack-and-pinion actuators, drawn and driven by
 * wwEquipment.js (body, actuator and the turning position indicator on top). `at` is the body's centre, `dir` the run's
 * direction (the flow), `dn` the bore and `len` the face-to-face length (EN 558 series 20). Piping (W4) draws the two
 * flanges the wafer is clamped between: its upstream face is at - dir x len/2, its downstream face at + dir x len/2.
 * The filter valves bolt straight onto their filter's nozzle, so their gallery stays the pipe runs' alone.
 * Example: WW_VALVES.XV212A is P-203's backwash water into F-201A's plenum.
 */
const WW_VALVES = (() => {
  const wafer = { 100: 0.052, 150: 0.056, 200: 0.06, 250: 0.068 }
  // a valve bolted to a nozzle's flange face, its body on the far side of the face
  const onNozzle = (n) => {
    const len = wafer[n.dn]
    return { at: n.at.map((c, k) => +(c + (n.dir[k] * len) / 2).toFixed(4)), dir: n.dir, dn: n.dn, len }
  }
  const out = { XV101: { at: [-17.2, 2.9, -6.0], dir: [1, 0, 0], dn: 100, len: wafer[100] } }
  const ofFilter = { 210: 'INLET', 211: 'OUTLET', 212: 'BACKWASH', 213: 'AIR', 214: 'DRAIN', 215: 'WASTE' }
  for (const x of ['A', 'B']) for (const [v, nozzle] of Object.entries(ofFilter)) out[`XV${v}${x}`] = onNozzle(WW_NOZZLES[`F201${x}_${nozzle}`])
  return out
})()

// ---- from ../_shared/wwEquipment.js ----
const WW_EQ_PI = Math.PI
const wwEqR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(6))
const wwEqV8 = (p) => p.map(wwEqR8)

// ---- materials and assets ------------------------------------------------------------------------------------------

/** The equipment's downloaded models and textures (manifest `assets`), each logged in ASSETS.md. */

/**
 * The materials the equipment draws in (manifest `materials`), linear r,g,b. The textured ones sample their albedo
 * triplanar so the builder's UVs never stretch them; painted steel is flat PBR, as new plant is.
 */

// ---- colours of the rig's own links (linear r,g,b) -----------------------------------------------------------------

const WW_EQ_RAW_WATER = [0.16, 0.15, 0.08]
const WW_EQ_FLOC_WATER = [0.2, 0.19, 0.12]
const WW_EQ_FILTER_WATER = [0.07, 0.2, 0.24]
const WW_EQ_CLEAN_WATER = [0.04, 0.2, 0.42]
const WW_EQ_ALUM = [0.62, 0.58, 0.42]
const WW_EQ_HYPO = [0.45, 0.55, 0.08]
const WW_EQ_GLASS = [0.75, 0.85, 0.9]
const WW_EQ_GUARD = [0.95, 0.55, 0.05]
const WW_EQ_LAMP_GREEN = [0.1, 1, 0.2]
const WW_EQ_INK = [0.03, 0.03, 0.05]
const WW_EQ_FOAM = [0.75, 0.8, 0.78]

// ---- the equipment's own dimensions --------------------------------------------------------------------------------

// vessels' steel shells: outer radius over the inner, nozzle stub length (wwLayout.js WW_NOZZLES)
const WW_EQ_SHELL = 0.01
const WW_EQ_STUB = 0.2
const WW_EQ_FILTER_STUB = 0.15
// T-101: inner radius 1.5 (21.2 m3 to the 3.0 overflow, §3.2), the roof's cone rise at the centre
const WW_EQ_T101 = { x: WW_EQUIPMENT.T101.at[0], z: WW_EQUIPMENT.T101.at[2], r: WW_EQUIPMENT.T101.d / 2, h: WW_EQUIPMENT.T101.h, coneRise: 0.15 }
// T-101's front sight window, and T-103's
const WW_EQ_T101_WIN = { width: 0.5, y0: 0.35, y1: 3.0 }
// T-103: inner radius 1.5, base on the clear-well roof, tank 4.8 tall; the reel (§3.3): tip radius 1.1, blades 0.15
// wide over 3.6 m; the drive on the bridge, its top about +9.3
const WW_EQ_T103 = { x: WW_EQUIPMENT.T103.at[0], z: WW_EQUIPMENT.T103.at[2], r: WW_EQUIPMENT.T103.d / 2, base: WW_EQUIPMENT.T103.at[1], h: WW_EQUIPMENT.T103.h }
const WW_EQ_T103_WIN = { width: 0.5, y0: 4.0, y1: 8.15 }
const WW_EQ_REEL = { tip: 1.1, bladeW: 0.15, y0: 4.15, y1: 7.75, innerR: 0.55 }
const WW_EQ_BRIDGE_Y = 8.55
// the filters: plenum 0.4, gravel 0.3, sand 0.7 (§3.4); wall 10 mm plate; the gullet at each box's west end, the two
// washwater troughs along x, their lip at +5.6 and 0.35 deep
const WW_EQ_FILTER = { wall: 0.012, plenumTop: 4.0, gravelTop: 4.3, sandTop: WW_ELEV.SAND_SURFACE, gulletW: 0.4, troughW: 0.3, troughDepth: 0.35, top: 7.8 }
const WW_EQ_FILTER_WIN = { width: 0.7, y0: 4.02, y1: 7.45 }
// the clear-well's west-wall windows, one per compartment (§9.2 T301_COMPARTMENTS)
const WW_EQ_T301_WIN = { width: 1.0, y0: 0.4, y1: 3.0 }
// the IBC (1000 l, 1.2 x 1.0 x 1.16) in its bund, and T-401 (the downloaded tank, scaled to 0.8 m across)
const WW_EQ_IBC = { x: -14.7, z: 4.0, w: 1.2, d: 1.0, pallet: 0.15, h: 1.16, bundFloor: 0.05 }
const WW_EQ_T401_SCALE = 1.22
const WW_EQ_T401_BASE = 0.12
// the downloaded pump set, at scale 1 (ASSETS.md): shaft height over the baseplate's underside, the coupling's x, the
// suction and discharge flanges
const WW_EQ_PUMP_MODEL = { shaft: 0.2161, suctionX: -0.4483, dischargeX: -0.358, dischargeTop: 0.4204, couplingX: 0.0475 }
const WW_EQ_DOSER_FAN = [-0.039, 0.45, 0.097]
// shown rotation: a coupling or fan drawn at its true 1450-2900 rpm strobes at the frame rate, so it is shown at this
// many revolutions a second at full speed, still in proportion to the speed
const WW_EQ_SHOWN_REV_S = 3
// the flocculator reel's top speed, 7.8 rpm at 50 Hz (§3.3); shown at its true speed
const WW_EQ_REEL_RPM = 7.8
// the air scour's bubble rise, shown: a bubble crosses the water over the bed in this many seconds
const WW_EQ_BUBBLE_RISE_S = 1.6
const WW_EQ_BUBBLE_LAYERS = 3

/** The machines whose run lamp, impeller or fan the drive moves: view.speeds / view.running keys (§11.4). */
const WW_EQ_MACHINES = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep.
 * In: radius, facet count. Out: [up, width] pairs counter-clockwise. Example: wwEqTube(0.021) for a 42 mm handrail.
 */
function wwEqTube(r, n = 12) {
  const out = []
  for (let i = 0; i < n; i++) out.push([wwEqR8(r * Math.cos((2 * WW_EQ_PI * i) / n)), wwEqR8(r * Math.sin((2 * WW_EQ_PI * i) / n))])
  return out
}

/**
 * The unit quaternion of a member's frame: local +X along a direction, local +Y as near to up as the direction allows
 * (or toward +Z for a vertical member), so a stringer's depth stays in its vertical plane.
 * In: a direction [x, y, z] (any length). Out: [x, y, z, w]. Example: wwEqFrameQuat([0, 1, 0]) stands a member up.
 */
function wwEqFrameQuat(d) {
  const l = Math.hypot(d[0], d[1], d[2])
  const X = [d[0] / l, d[1] / l, d[2] / l]
  const ref = Math.abs(X[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]
  const k = ref[0] * X[0] + ref[1] * X[1] + ref[2] * X[2]
  const y0 = [ref[0] - k * X[0], ref[1] - k * X[1], ref[2] - k * X[2]]
  const ly = Math.hypot(...y0)
  const Y = y0.map((c) => c / ly)
  const Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
  // the rotation matrix's columns are X, Y, Z: convert it to a quaternion
  const [m00, m10, m20] = X
  const [m01, m11, m21] = Y
  const [m02, m12, m22] = Z
  const tr = m00 + m11 + m22
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1)
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

/**
 * A straight member between two points: a box whose x runs from a to b, `size` [depth, width] in the member's own frame
 * (its local y, kept as near to up as it can be, and z). In: builder, a, b, size.
 * Out: a mesh description. Example: wwEqBeam(g, [0, 0, 0], [2, 1.5, 0], [0.2, 0.01]) for a stair stringer.
 */
function wwEqBeam(g, a, b, size) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(d[0], d[1], d[2])
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  return g.transform(g.box(wwEqV8([len, size[0], size[1]]), [0, 0, 0]), { rotate: wwEqFrameQuat(d), translate: wwEqV8(c) })
}

/**
 * A point of a set turned about +Y by `yaw`, scaled by k and moved to `at` (three.js's rotation.y convention).
 * In: the local point, scale, yaw (rad), the set's origin. Out: [x, y, z].
 * Example: wwEqPlace([0.5, 0, 0], 1, Math.PI / 2, [0, 0, 0]) is [0, 0, -0.5].
 */
function wwEqPlace(local, k, yaw, at) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const x = local[0] * k
  const z = local[2] * k
  return wwEqV8([at[0] + c * x + s * z, at[1] + local[1] * k, at[2] - s * x + c * z])
}

/**
 * A guard rail along a polyline on a deck: posts at most 1.5 m apart, a 42 mm top rail at 1.1 m, a knee rail at
 * 0.55 m and a 150 mm toe board (EN ISO 14122-3).
 * In: builder, bucket helper, the [x, z] corners, the deck's y, the rail's material. Out: nothing.
 * Example: wwEqRail(g, put, [[-0.8, -3.7], [6.0, -3.7]], 7.8, 'eqYellow') along the platform's front.
 */
function wwEqRail(g, put, pts, y, mat = 'eqYellow') {
  const H = 1.1
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (len < 1e-6) continue
    const n = Math.max(1, Math.ceil(len / 1.5))
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n
      put(mat, g.cylinder(0.024, H, wwEqV8([ax + (bx - ax) * t, y + H / 2, az + (bz - az) * t]), { segments: 10 }))
    }
    put(mat, wwEqBeam(g, [ax, y + 0.075, az], [bx, y + 0.075, bz], [0.15, 0.008]))
  }
  for (const h of [H, H / 2]) put(mat, g.sweep(wwEqTube(0.021, 10), pts.map(([x, z]) => wwEqV8([x, y + h, z])), { caps: true }))
}

/**
 * A guard rail along a stair flight: posts at the ends and the middle, a sloping top and knee rail.
 * In: builder, bucket helper, the rail's foot and head at tread level, material. Out: nothing.
 * Example: wwEqStairRail(g, put, [x, 3.6, 0], [x, 5.7, -2.69]).
 */
function wwEqStairRail(g, put, a, b, mat = 'eqYellow') {
  const H = 0.95
  for (const t of [0, 0.5, 1]) {
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
    put(mat, g.cylinder(0.024, H + 0.05, wwEqV8([p[0], p[1] + (H + 0.05) / 2, p[2]]), { segments: 10 }))
  }
  for (const h of [H, H / 2]) put(mat, g.sweep(wwEqTube(0.021, 10), [wwEqV8([a[0], a[1] + h, a[2]]), wwEqV8([b[0], b[1] + h, b[2]])], { caps: true }))
}

/**
 * A steel stair flight: two channel stringers and chequer-plate treads at a 0.2 m rise, with a rail each side.
 * In: builder, bucket helper, tread bucket, foot [x, y, z] (centre of the bottom nosing), head (centre of the top
 * nosing), clear width. Out: nothing. Example: wwEqFlight(g, put, tread, [7.4, 0, 4.0], [7.4, 3.6, -0.95], 1.2).
 */
function wwEqFlight(g, put, tread, foot, head, width) {
  const rise = head[1] - foot[1]
  const steps = Math.max(2, Math.round(rise / 0.2))
  const run = [head[0] - foot[0], head[2] - foot[2]]
  const runLen = Math.hypot(run[0], run[1])
  const u = [run[0] / runLen, run[1] / runLen]
  // across the flight: the run turned a quarter
  const a = [-u[1], u[0]]
  const hw = width / 2 + 0.05
  for (const s of [-1, 1]) {
    const o = [a[0] * hw * s, a[1] * hw * s]
    put('eqGalv', wwEqBeam(g, [foot[0] + o[0], foot[1] - 0.05, foot[2] + o[1]], [head[0] + o[0], head[1] - 0.05, head[2] + o[1]], [0.18, 0.012]))
    wwEqStairRail(g, put, [foot[0] + o[0] * 1.08, foot[1], foot[2] + o[1] * 1.08], [head[0] + o[0] * 1.08, head[1], head[2] + o[1] * 1.08])
  }
  const going = runLen / steps
  for (let i = 1; i <= steps; i++) {
    const t = (i - 0.5) / steps
    const c = [foot[0] + run[0] * t, foot[1] + rise * (i / steps) - 0.015, foot[2] + run[1] * t]
    const yaw = Math.atan2(-u[1], u[0])
    tread(g.transform(g.box(wwEqV8([going + 0.03, 0.03, width]), [0, 0, 0]), { rotate: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], translate: wwEqV8(c) }))
  }
}

/**
 * A fixed ladder with a safety cage: two stiles, rungs every 0.3 m, hoops from 2.2 m up, stand-offs to the wall.
 * In: builder, bucket helper, the foot [x, y, z] (centre between the stiles), top y, the side it faces (+1 front +Z,
 * -1 back, or 'x+' / 'x-' for an east or west face). Out: nothing. Example: wwEqLadder(g, put, [x, 0, z], 3.4, 1).
 */
function wwEqLadder(g, put, foot, topY, face = 1) {
  const [x, y0, z] = foot
  const alongX = face === 1 || face === -1
  const sgn = alongX ? face : face === 'x+' ? 1 : -1
  const at = (d, y, out) => (alongX ? [x + d, y, z + sgn * out] : [x + sgn * out, y, z + d])
  for (const s of [-1, 1]) put('eqGalv', g.box(wwEqV8(alongX ? [0.06, topY - y0, 0.012] : [0.012, topY - y0, 0.06]), wwEqV8(at(s * 0.22, (y0 + topY) / 2, 0))))
  for (let y = y0 + 0.3; y < topY - 0.9; y += 0.3) put('eqGalv', g.cylinder(0.012, 0.44, wwEqV8(at(0, y, 0)), { axis: alongX ? 'x' : 'z', segments: 8 }))
  for (let y = y0 + 0.5; y < topY - 0.8; y += 1.5) for (const s of [-1, 1]) put('eqGalv', g.box(wwEqV8(alongX ? [0.03, 0.03, 0.2] : [0.2, 0.03, 0.03]), wwEqV8(at(s * 0.22, y, -0.1))))
  for (let y = y0 + 2.2; y < topY; y += 0.75) {
    const hoop = []
    for (let i = 0; i <= 12; i++) {
      const t = (WW_EQ_PI * i) / 12
      hoop.push(wwEqV8(at(0.36 * Math.cos(t), y, 0.36 * Math.sin(t))))
    }
    put('eqGalv', g.sweep(wwEqTube(0.01, 8), hoop, { caps: true, frame: 'transport' }))
  }
  // three cage bars up the hoops
  for (const t of [0.25, 0.5, 0.75]) {
    const p0 = at(0.36 * Math.cos(WW_EQ_PI * t), y0 + 2.2, 0.36 * Math.sin(WW_EQ_PI * t))
    const p1 = at(0.36 * Math.cos(WW_EQ_PI * t), topY, 0.36 * Math.sin(WW_EQ_PI * t))
    put('eqGalv', wwEqBeam(g, p0, p1, [0.04, 0.006]))
  }
}

/**
 * A nozzle stub out of a vessel wall to its flange face: a pipe stub and a reinforcing pad, in the vessel's paint.
 * In: builder, bucket helper, the nozzle (WW_NOZZLES entry), stub length, material. Out: nothing.
 * Example: wwEqStub(g, put, WW_NOZZLES.T101_OUTLET, 0.2, 'eqTankPaint').
 */
function wwEqStub(g, put, n, len, mat) {
  const r = wwEqPipeR(n.dn)
  const axis = Math.abs(n.dir[0]) > 0.5 ? 'x' : Math.abs(n.dir[1]) > 0.5 ? 'y' : 'z'
  const c = n.at.map((v, k) => v - (n.dir[k] * len) / 2)
  // an oblique stub (the level switch) is drawn as a member along its direction
  if (Math.abs(n.dir[0]) > 0.01 && Math.abs(n.dir[2]) > 0.01) {
    const b = n.at.map((v, k) => v - n.dir[k] * len)
    put(mat, wwEqBeam(g, b, n.at, [r * 1.8, r * 1.8]))
    return
  }
  put(mat, g.cylinder(r + 0.004, len, wwEqV8(c), { axis, segments: 20 }))
  const pad = n.at.map((v, k) => v - n.dir[k] * (len - 0.006))
  put(mat, g.cylinder(r * 1.6, 0.012, wwEqV8(pad), { axis, segments: 24 }))
}

/**
 * The z of a round vessel's front face at an x offset from its axis, for a plate on the shell.
 * In: the vessel { x, z, r }, the x offset. Out: z. Example: wwEqShellZ(WW_EQ_T101, 0.65) is about -4.637.
 */
function wwEqShellZ(v, dx) {
  const ro = v.r + WW_EQ_SHELL
  return v.z + Math.sqrt(ro * ro - dx * dx)
}

/** A pipe's outside radius from its DN (EN 10220 series 1). In: DN. Out: metres. Example: wwEqPipeR(100) is 0.0571. */
function wwEqPipeR(dn) {
  const od = { 15: 21.3, 25: 33.7, 50: 60.3, 65: 76.1, 80: 88.9, 100: 114.3, 125: 139.7, 150: 168.3, 200: 219.1, 250: 273 }[dn] ?? dn * 1.1
  return od / 2000
}

/**
 * A text plate on a rig label link facing the way given.
 * In: link name, text, where, [w, h], facing ('+z' default, '-z', '+x', '-x', '+y'). Out: a rig link.
 * Example: wwEqPlate('lblT101', 'T-101', [x, 2.6, z], [0.5, 0.12]).
 */
function wwEqPlate(name, text, at, size, facing = '+z') {
  const rot = { '+z': [0, 0, 0], '-z': [0, WW_EQ_PI, 0], '+x': [0, WW_EQ_PI / 2, 0], '-x': [0, -WW_EQ_PI / 2, 0], '+y': [-WW_EQ_PI / 2, 0, 0] }[facing]
  return { name, shape: { kind: 'label', text, size: wwEqV8(size), color: WW_EQ_INK }, offset: wwEqV8(at), ...(facing === '+z' ? {} : { rotation: wwEqV8(rot) }) }
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A vessel's moving water: a telescoping stack of columns whose top is the true level, each no taller than the depth
 * that hides it below the column's base (a plinth, the sand, the floor), so an empty vessel shows no water.
 * In: name (the leader joint is `<name>Level`), spec { at: [x, base, z], radius | size: [sx, sz], height, hide, color,
 * opacity }. Out: { links, joints }. Example: wwEqLevelRig('T101', { at: [-15, 0, -6], radius: 1.49, height: 3.2, hide: 3.3, ... }).
 */
function wwEqLevelRig(name, spec) {
  const count = Math.max(1, Math.ceil(spec.height / spec.hide - 1e-9))
  const seg = wwEqR8(spec.height / count)
  const shape = spec.radius ? { kind: 'cylinder', radius: spec.radius, height: seg } : { kind: 'box', size: wwEqV8([spec.size[0], seg, spec.size[1]]) }
  const links = []
  const joints = []
  for (let i = 1; i <= count; i++) {
    const leader = i === count
    links.push({ name: `${name}Water${i}`, shape: { kind: 'frame' }, offset: wwEqV8(spec.at) })
    links.push({ name: `${name}Column${i}`, parent: `${name}Water${i}`, shape, offset: [0, wwEqR8(-seg / 2), 0], color: spec.color, collision: 'none', roughness: 0.12, metalness: 0.05, ...(spec.opacity ? { opacity: spec.opacity } : {}) })
    joints.push({
      name: leader ? `${name}Level` : `${name}Level${i}`,
      link: `${name}Water${i}`,
      type: 'prismatic',
      axis: [0, 1, 0],
      min: 0,
      max: leader ? wwEqR8(spec.height) : wwEqR8(i * seg),
      cosmetic: true,
      ...(leader ? {} : { mimic: { joint: `${name}Level` } }),
    })
  }
  return { links, joints }
}

// What each level rig shows: its column base, its height over that base, the depth that hides a column and how the
// view's level (metres, §11.4) maps to the joint. `from` is subtracted from the view's level.
const WW_EQ_LEVELS = {
  T101: { spec: { at: [WW_EQ_T101.x, 0, WW_EQ_T101.z], radius: WW_EQ_T101.r - 0.01, height: 3.15, hide: 3.2, color: WW_EQ_RAW_WATER }, from: 0 },
  T103: { spec: { at: [WW_EQ_T103.x, WW_EQ_T103.base, WW_EQ_T103.z], radius: WW_EQ_T103.r - 0.01, height: 4.75, hide: 0.34, color: WW_EQ_FLOC_WATER, opacity: 0.6 }, from: 0 },
  F201A: { spec: { at: [WW_EQUIPMENT.F201A.at[0], WW_EQ_FILTER.sandTop, WW_EQUIPMENT.F201A.at[2]], size: [2.45, 1.95], height: 2.75, hide: 1.4, color: WW_EQ_FILTER_WATER, opacity: 0.8 }, from: WW_EQ_FILTER.sandTop - WW_EQUIPMENT.F201A.at[1] },
  F201B: { spec: { at: [WW_EQUIPMENT.F201B.at[0], WW_EQ_FILTER.sandTop, WW_EQUIPMENT.F201B.at[2]], size: [2.45, 1.95], height: 2.75, hide: 1.4, color: WW_EQ_FILTER_WATER, opacity: 0.8 }, from: WW_EQ_FILTER.sandTop - WW_EQUIPMENT.F201B.at[1] },
  T102: { spec: { at: [WW_EQ_IBC.x, WW_EQ_IBC.bundFloor + WW_EQ_IBC.pallet + 0.02, WW_EQ_IBC.z], size: [1.08, 0.88], height: 0.93, hide: 0.17, color: WW_EQ_ALUM, opacity: 0.85 }, from: 0 },
  T401: { spec: { at: [WW_EQUIPMENT.T401_BUND.at[0], WW_EQ_T401_BASE + 0.01, WW_EQUIPMENT.T401_BUND.at[2]], radius: 0.38, height: 0.76, hide: 0.12, color: WW_EQ_HYPO }, from: 0 },
}
// T-301's five compartments: one level, five columns (one per pass, between the baffle walls), seen through the
// west wall's windows; the leader is compartment 5's
const WW_EQ_T301_PASSES = [1, 2, 3, 4, 5].map((k) => {
  const c = WW_EQUIPMENT.T301_COMPARTMENTS
  const z0 = c.z0 + c.pitch * (k - 1) + (k === 1 ? 0 : c.baffle / 2)
  const z1 = c.z0 + c.pitch * k - (k === c.count ? 0 : c.baffle / 2)
  return { k, z0, z1 }
})

/**
 * T-301's water: one column per pass between the baffles, all following `T301Level` (the water depth over the floor,
 * clamped at 0 when the level is in the sump). In: nothing. Out: { links, joints }.
 * Example: the drive sets ctx.joints.T301Level = Math.max(0, view.levelsM.T301).
 */
function wwEqT301WaterRig() {
  const c = WW_EQUIPMENT.T301_COMPARTMENTS
  const H = WW_ELEV.T301_OVERFLOW + 0.05
  const links = []
  const joints = []
  for (const p of WW_EQ_T301_PASSES) {
    const leader = p.k === 5
    links.push({ name: `T301Water${p.k}`, shape: { kind: 'frame' }, offset: wwEqV8([(c.x0 + c.x1) / 2, 0, (p.z0 + p.z1) / 2]) })
    links.push({ name: `T301Column${p.k}`, parent: `T301Water${p.k}`, shape: { kind: 'box', size: wwEqV8([c.x1 - c.x0 - 0.02, H, p.z1 - p.z0 - 0.02]) }, offset: [0, wwEqR8(-H / 2), 0], color: WW_EQ_CLEAN_WATER, opacity: 0.55, collision: 'none', roughness: 0.08, metalness: 0.05 })
    joints.push({ name: leader ? 'T301Level' : `T301Level${p.k}`, link: `T301Water${p.k}`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: wwEqR8(H), cosmetic: true, ...(leader ? {} : { mimic: { joint: 'T301Level' } }) })
  }
  return { links, joints }
}

// The end-suction pump sets (WW_PUMP_SETS) and where each one's local control station stands, [x, z] of the post
const WW_EQ_PUMP_AT = {
  P101A: [WW_EQUIPMENT.P101A.at[0], WW_EQUIPMENT.P101A.at[2]],
  P101B: [WW_EQUIPMENT.P101B.at[0], WW_EQUIPMENT.P101B.at[2]],
  P203: [WW_EQUIPMENT.P203.at[0], WW_EQUIPMENT.P203.at[2]],
  P501A: [WW_EQUIPMENT.P501A.at[0], WW_EQUIPMENT.P501A.at[2]],
  P501B: [WW_EQUIPMENT.P501B.at[0], WW_EQUIPMENT.P501B.at[2]],
}
// the station's post: at the motor end, on the plinth's front (+Z) side
const wwEqStationAt = (name) => {
  const [x, z] = WW_EQ_PUMP_AT[name]
  const { plinth } = WW_PUMP_SETS[name]
  const half = name.startsWith('P501') ? 1.0 : 0.8
  return [wwEqR8(x + half - 0.25), wwEqR8(z + (name.startsWith('P501') ? 0.4 : 0.35) + 0.25), plinth]
}

/**
 * An end-suction pump set's links: the downloaded model on its plinth, the shaft hub on a revolute joint (the coupling,
 * drawn by wwEquipmentGeometry, turns with it), the see-through coupling guard, the run lamp on the local station and
 * a collider. In: the pump's name (a WW_PUMP_SETS key). Out: { links, joint }.
 * Example: wwEqPumpRig('P501A') gives P501ASet, P501AHub, P501AGuard, P501ALamp, P501ABody and joint P501AImpeller.
 */
function wwEqPumpRig(name) {
  const { k, plinth, yaw } = WW_PUMP_SETS[name]
  const [x, z] = WW_EQ_PUMP_AT[name]
  const at = [x, plinth, z]
  const hub = [WW_EQ_PUMP_MODEL.couplingX, WW_EQ_PUMP_MODEL.shaft, 0]
  const [sx, sz] = wwEqStationAt(name)
  const links = [
    { name: `${name}Set`, shape: { kind: 'mesh', asset: 'wwEqPumpSet', scale: k }, offset: wwEqV8(at), rotation: [0, wwEqR8(yaw), 0] },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: wwEqPlace(hub, k, yaw, at) },
    { name: `${name}Guard`, shape: { kind: 'box', size: wwEqV8([0.2 * k, 0.14 * k, 0.14 * k]) }, offset: wwEqPlace(hub, k, yaw, at), color: WW_EQ_GUARD, opacity: 0.32, outline: [0.55, 0.3, 0.02], collision: 'none' },
    { name: `${name}Lamp`, shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([sx - 0.03, 1.18, sz + 0.05]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: `${name}Run` }] },
    { name: `${name}Body`, shape: { kind: 'box', size: wwEqV8([0.95 * k, 0.45 * k, 0.32 * k]) }, offset: wwEqV8([x, plinth + 0.225 * k, z]), hidden: true },
  ]
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: [1, 0, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true } }
}

// The metering pumps on their bund-wall panels: base centre and yaw (the pump's front faces away from the wall)
const WW_EQ_DOSERS = {
  P102: { at: [-13.25, WW_EQUIPMENT.P102.at[1], WW_EQUIPMENT.P102.at[2]], yaw: WW_EQ_PI / 2 },
  P401A: { at: [12.495, WW_EQUIPMENT.P401A.at[1], WW_EQUIPMENT.P401A.at[2]], yaw: -WW_EQ_PI / 2 },
  P401B: { at: [12.495, WW_EQUIPMENT.P401B.at[1], WW_EQUIPMENT.P401B.at[2]], yaw: -WW_EQ_PI / 2 },
}

/**
 * A metering pump's links: the downloaded pump, its motor fan's hub on a revolute joint about the vertical motor, the
 * smoked fan cowl, the run lamp on the control unit and a collider. In: name (a WW_EQ_DOSERS key). Out: { links, joint }.
 * Example: wwEqDoserRig('P102') gives P102Set, P102Hub, P102Cowl, P102Lamp, P102Body and joint P102Impeller.
 */
function wwEqDoserRig(name) {
  const { at, yaw } = WW_EQ_DOSERS[name]
  const fan = wwEqPlace(WW_EQ_DOSER_FAN, 1, yaw, at)
  const links = [
    { name: `${name}Set`, shape: { kind: 'mesh', asset: 'wwEqMeteringPump' }, offset: wwEqV8(at), rotation: [0, wwEqR8(yaw), 0] },
    { name: `${name}Hub`, shape: { kind: 'frame' }, offset: fan },
    { name: `${name}Cowl`, shape: { kind: 'cylinder', radius: 0.074, height: 0.1 }, offset: fan, color: [0.1, 0.11, 0.13], opacity: 0.45, outline: [0.3, 0.32, 0.35], collision: 'none' },
    { name: `${name}Lamp`, shape: { kind: 'cylinder', radius: 0.012, height: 0.02 }, offset: wwEqPlace([0.118, 0.553, -0.017], 1, yaw, at), collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: `${name}Run` }] },
    { name: `${name}Body`, shape: { kind: 'box', size: [0.44, 0.55, 0.46] }, offset: wwEqV8([at[0], at[1] + 0.275, at[2]]), rotation: [0, wwEqR8(yaw), 0], hidden: true },
  ]
  return { links, joint: { name: `${name}Impeller`, link: `${name}Hub`, type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true } }
}

// B-204's acoustic hood: x -3.4 ... -1.6, z 1.55 ... 2.85, 1.6 tall on a 0.1 m base frame; its cooling fan under a
// grille on the roof
const WW_EQ_HOOD = (() => {
  const b = WW_EQUIPMENT.B204
  return { x0: b.at[0] - b.dx / 2, x1: b.at[0] + b.dx / 2, z0: b.at[2] - b.dz / 2, z1: b.at[2] + b.dz / 2, h: b.h, fan: [b.at[0] - 0.35, b.h, b.at[2] - 0.2] }
})()
const WW_EQ_B204_STATION = [WW_EQ_HOOD.x1 + 0.35, WW_EQ_HOOD.z1 + 0.05]
const WW_EQ_M103_DRIVE = [WW_EQ_T103.x, WW_EQ_BRIDGE_Y, WW_EQ_T103.z]

/**
 * The actuated valve's indicator: a frame on top of the actuator turned by `<XV>Ind`, carrying the yellow and black
 * position dome (drawn by wwEquipmentGeometry). In: the valve's name (a WW_VALVES key). Out: { link, joint }.
 * Example: wwEqValveRig('XV101') gives the link XV101Indicator and the joint XV101Ind.
 */
function wwEqValveRig(name) {
  const v = WW_VALVES[name]
  const top = wwEqActuatorTop(v)
  return {
    link: { name: `${name}Indicator`, shape: { kind: 'frame' }, offset: wwEqV8(top) },
    joint: { name: `${name}Ind`, link: `${name}Indicator`, type: 'revolute', axis: [0, 1, 0], min: 0, max: wwEqR8(WW_EQ_PI / 2), cosmetic: true },
  }
}

/** The top of a valve's actuator, where its indicator sits. In: a WW_VALVES entry. Out: [x, y, z]. */
function wwEqActuatorTop(v) {
  const r = wwEqPipeR(v.dn)
  return [v.at[0], v.at[1] + r + 0.06 + 0.12 + 0.11, v.at[2]]
}

// the air-scour bubble layers: a frame per layer, lifted from the sand to the surface while a filter scours
const wwEqBubbleRig = (f) => {
  const [x, , z] = WW_EQUIPMENT[f].at
  const links = []
  const joints = []
  for (let i = 1; i <= WW_EQ_BUBBLE_LAYERS; i++) {
    links.push({ name: `${f}BubbleLayer${i}`, shape: { kind: 'frame' }, offset: wwEqV8([x, WW_EQ_FILTER.sandTop - 0.1, z]) })
    joints.push({ name: `${f}Bubbles${i}`, link: `${f}BubbleLayer${i}`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: 3, cosmetic: true })
  }
  // the churned surface of a wash: a pale layer on the water, lit while the filter scours or washes
  links.push({ name: `${f}FoamFrame`, shape: { kind: 'frame' }, offset: wwEqV8([x, WW_EQ_FILTER.sandTop, z]) })
  links.push({ name: `${f}FoamSheet`, parent: `${f}FoamFrame`, shape: { kind: 'box', size: [2.4, 0.012, 1.9] }, offset: [0, 0.012, 0], collision: 'none', lamps: [{ emissive: WW_EQ_FOAM, offColor: WW_EQ_FILTER_WATER, opacity: 0.85, name: `${f}Foam` }] })
  joints.push({ name: `${f}Foam`, link: `${f}FoamFrame`, type: 'prismatic', axis: [0, 1, 0], min: 0, max: 3, cosmetic: true })
  return { links, joints }
}

/**
 * The equipment's rig: the water columns and glass, the downloaded models, the moving hubs, reel, valve indicators and
 * bubbles, the run lamps, the tag plates and the colliders.
 * In: nothing. Out: { links, joints, lamps }: the rig links, the rig joints (each with its `name`), and the lamp names.
 * Example: const rig = wwEquipmentRig(); rig.joints.map((j) => j.name) lists what wwDriveEquipment may set in ctx.joints.
 */
function wwEquipmentRig() {
  const links = []
  const joints = []
  const lamps = []
  for (const [name, l] of Object.entries(WW_EQ_LEVELS)) {
    const r = wwEqLevelRig(name, l.spec)
    links.push(...r.links)
    joints.push(...r.joints)
  }
  const t301 = wwEqT301WaterRig()
  links.push(...t301.links)
  joints.push(...t301.joints)
  for (const name of Object.keys(WW_EQ_PUMP_AT)) {
    const p = wwEqPumpRig(name)
    links.push(...p.links)
    joints.push(p.joint)
  }
  for (const name of Object.keys(WW_EQ_DOSERS)) {
    const p = wwEqDoserRig(name)
    links.push(...p.links)
    joints.push(p.joint)
  }
  // B-204's cooling fan under its grille, and its run lamp on the local station
  links.push({ name: 'B204Hub', shape: { kind: 'frame' }, offset: wwEqV8([WW_EQ_HOOD.fan[0], WW_EQ_HOOD.h - 0.06, WW_EQ_HOOD.fan[2]]) })
  joints.push({ name: 'B204Impeller', link: 'B204Hub', type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true })
  links.push({ name: 'B204Lamp', shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([WW_EQ_B204_STATION[0] - 0.03, 1.18, WW_EQ_B204_STATION[1] + 0.05]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: 'B204Run' }] })
  links.push({ name: 'B204Body', shape: { kind: 'box', size: wwEqV8([WW_EQ_HOOD.x1 - WW_EQ_HOOD.x0, WW_EQ_HOOD.h, WW_EQ_HOOD.z1 - WW_EQ_HOOD.z0]) }, offset: wwEqV8([(WW_EQ_HOOD.x0 + WW_EQ_HOOD.x1) / 2, WW_EQ_HOOD.h / 2, (WW_EQ_HOOD.z0 + WW_EQ_HOOD.z1) / 2]), hidden: true })
  // M-103: the reel on its vertical shaft, and the drive's run lamp on the bridge's local station
  links.push({ name: 'M103Reel', shape: { kind: 'frame' }, offset: wwEqV8([WW_EQ_T103.x, 0, WW_EQ_T103.z]) })
  joints.push({ name: 'M103Reel', link: 'M103Reel', type: 'revolute', axis: [0, 1, 0], min: wwEqR8(-WW_EQ_PI), max: wwEqR8(WW_EQ_PI), cosmetic: true })
  links.push({ name: 'M103Lamp', shape: { kind: 'cylinder', radius: 0.014, height: 0.02 }, offset: wwEqV8([WW_EQ_T103.x + 0.75, WW_EQ_BRIDGE_Y + 1.13, WW_EQ_T103.z + 0.55]), rotation: [wwEqR8(WW_EQ_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: WW_EQ_LAMP_GREEN, name: 'M103Run' }] })
  for (const name of Object.keys(WW_VALVES)) {
    const v = wwEqValveRig(name)
    links.push(v.link)
    joints.push(v.joint)
  }
  for (const f of ['F201A', 'F201B']) {
    const b = wwEqBubbleRig(f)
    links.push(...b.links)
    joints.push(...b.joints)
    lamps.push(`${f}Foam`)
  }
  links.push(...wwEqGlassLinks(), ...wwEqPlates(), ...wwEqColliders())
  lamps.unshift(...WW_EQ_MACHINES.map((m) => `${m}Run`))
  return { links, joints, lamps }
}

/**
 * The see-through glass of every sight window (rig links: a drawn mesh cannot be translucent): T-101's and T-103's
 * curved fronts as thin cylinders inside the shell, the filters' front windows and T-301's five west-wall windows.
 * In: nothing. Out: rig links. Example: wwEquipmentRig() adds them.
 */
function wwEqGlassLinks() {
  const glass = (name, shape, at) => ({ name, shape, offset: wwEqV8(at), color: WW_EQ_GLASS, opacity: 0.18, metalness: 0.1, roughness: 0.05, collision: 'none' })
  const out = [
    glass('T101Glass', { kind: 'cylinder', radius: WW_EQ_T101.r + 0.004, height: WW_EQ_T101_WIN.y1 - WW_EQ_T101_WIN.y0 + 0.04 }, [WW_EQ_T101.x, (WW_EQ_T101_WIN.y0 + WW_EQ_T101_WIN.y1) / 2, WW_EQ_T101.z]),
    glass('T103Glass', { kind: 'cylinder', radius: WW_EQ_T103.r + 0.004, height: WW_EQ_T103_WIN.y1 - WW_EQ_T103_WIN.y0 + 0.04 }, [WW_EQ_T103.x, (WW_EQ_T103_WIN.y0 + WW_EQ_T103_WIN.y1) / 2, WW_EQ_T103.z]),
  ]
  // T-102's natural HDPE bottle inside its cage, and T-401 (the downloaded tank, its own material translucent)
  const ibcY = WW_EQ_IBC.bundFloor + WW_EQ_IBC.pallet
  out.push({ name: 'T102Bottle', shape: { kind: 'box', size: wwEqV8([WW_EQ_IBC.w - 0.05, WW_EQ_IBC.h - WW_EQ_IBC.pallet - 0.04, WW_EQ_IBC.d - 0.05]) }, offset: wwEqV8([WW_EQ_IBC.x, ibcY + (WW_EQ_IBC.h - WW_EQ_IBC.pallet - 0.04) / 2, WW_EQ_IBC.z]), color: [0.9, 0.89, 0.82], opacity: 0.45, roughness: 0.5, collision: 'none' })
  const t401 = WW_EQUIPMENT.T401_BUND.at
  out.push({ name: 'T401Tank', shape: { kind: 'mesh', asset: 'wwEqPolyTank', scale: WW_EQ_T401_SCALE }, offset: wwEqV8([t401[0], WW_EQ_T401_BASE, t401[2]]) })
  for (const f of ['F201A', 'F201B']) {
    const [x, , z] = WW_EQUIPMENT[f].at
    out.push(glass(`${f}Glass`, { kind: 'box', size: wwEqV8([WW_EQ_FILTER_WIN.width + 0.04, WW_EQ_FILTER_WIN.y1 - WW_EQ_FILTER_WIN.y0 + 0.04, 0.012]) }, [x, (WW_EQ_FILTER_WIN.y0 + WW_EQ_FILTER_WIN.y1) / 2, z + WW_EQUIPMENT[f].dz / 2 - WW_EQ_FILTER.wall / 2]))
  }
  const x0 = WW_EQUIPMENT.T301.box[0]
  for (const p of WW_EQ_T301_PASSES) {
    out.push(glass(`T301Glass${p.k}`, { kind: 'box', size: wwEqV8([0.03, WW_EQ_T301_WIN.y1 - WW_EQ_T301_WIN.y0, WW_EQ_T301_WIN.width]) }, [x0 + 0.15, (WW_EQ_T301_WIN.y0 + WW_EQ_T301_WIN.y1) / 2, (p.z0 + p.z1) / 2]))
  }
  return out
}

/**
 * The equipment's tag plates (ISA tags on white traffolyte), facing the front unless a vessel is better read from
 * elsewhere. In: nothing. Out: rig label links. Example: wwEquipmentRig() adds them.
 */
function wwEqPlates() {
  const E = WW_EQUIPMENT
  const out = [
    wwEqPlate('lblT101', 'T-101  RAW WATER TANK', [WW_EQ_T101.x - 0.65, 2.55, wwEqShellZ(WW_EQ_T101, 0.65) + 0.009], [0.6, 0.075]),
    wwEqPlate('lblT102', 'T-102  ALUMINIUM SULPHATE', [E.T102_BUND.at[0], 0.42, E.T102_BUND.at[2] + E.T102_BUND.dz / 2 + 0.006], [0.62, 0.07]),
    wwEqPlate('lblP102', 'P-102  COAGULANT DOSING', [E.T102_BUND.at[0] + E.T102_BUND.dx / 2 + 0.026, 1.52, E.T102_BUND.at[2]], [0.9, 0.08], '+x'),
    wwEqPlate('lblP102b', 'ALUMINIUM SULPHATE 48 %', [E.T102_BUND.at[0] + E.T102_BUND.dx / 2 + 0.026, 1.43, E.T102_BUND.at[2]], [0.9, 0.06], '+x'),
    wwEqPlate('lblMX102', 'MX-102', [-8.5, 2.95, -5.927], [0.18, 0.05]),
    wwEqPlate('lblT103', 'T-103  FLOCCULATOR', [WW_EQ_T103.x - 0.65, 7.9, wwEqShellZ(WW_EQ_T103, 0.65) + 0.009], [0.6, 0.075]),
    wwEqPlate('lblM103', 'M-103', [WW_EQ_T103.x + 0.75, WW_EQ_BRIDGE_Y + 1.33, WW_EQ_T103.z + 0.6], [0.16, 0.05]),
    wwEqPlate('lblF201A', 'F-201A', [E.F201A.at[0] - 0.75, 7.4, E.F201A.at[2] + E.F201A.dz / 2 + 0.006], [0.36, 0.09]),
    wwEqPlate('lblF201B', 'F-201B', [E.F201B.at[0] - 0.75, 7.4, E.F201B.at[2] + E.F201B.dz / 2 + 0.006], [0.36, 0.09]),
    wwEqPlate('lblT301', 'T-301  CLEAR WATER TANK  288 m³', [-3.8, 3.42, E.T301.box[3] + 0.054], [1.3, 0.14]),
    wwEqPlate('lblT301W', 'T-301  COMPARTMENTS 1 - 5', [E.T301.box[0] - 0.003, 3.1, -4.0], [1.0, 0.1], '-x'),
    wwEqPlate('lblB204', 'B-204  AIR SCOUR BLOWER', [(WW_EQ_HOOD.x0 + WW_EQ_HOOD.x1) / 2, 1.35, WW_EQ_HOOD.z1 + 0.005], [0.62, 0.07]),
    wwEqPlate('lblT401', 'T-401  SODIUM HYPOCHLORITE', [E.T401_BUND.at[0], 0.22, E.T401_BUND.at[2] + E.T401_BUND.bundDz / 2 + 0.006], [0.6, 0.065]),
    wwEqPlate('lblSplitter', 'INFLUENT SPLITTER', [-1.6, 8.15, -2.995], [0.4, 0.06]),
    wwEqPlate('lblOutletWeir', 'FILTERED WATER WEIR', [-1.6, 5.45, -6.695], [0.42, 0.055]),
    wwEqPlate('lblFtwWeir', 'FILTER TO WASTE', [-1.6, 5.45, -2.495], [0.36, 0.05]),
    wwEqPlate('lblMonorail', 'SWL 0.5 t', [-5.8, 10.95, WW_EQUIPMENT.MONORAIL.at[2] + 0.009], [0.3, 0.07]),
  ]
  for (const name of Object.keys(WW_EQ_PUMP_AT)) {
    const [sx, sz] = wwEqStationAt(name)
    out.push(wwEqPlate(`lbl${name}`, name.replace(/^P(\d+)/, 'P-$1'), [sx, 1.38, sz + 0.046], [0.24, 0.06]))
  }
  const bx = E.T401_BUND.at[0] - E.T401_BUND.bundDx / 2 - 0.026
  const bz = (WW_EQ_DOSERS.P401A.at[2] + WW_EQ_DOSERS.P401B.at[2]) / 2
  out.push(wwEqPlate('lblP401', 'P-401A / P-401B  HYPOCHLORITE DOSING', [bx, 1.52, bz], [1.4, 0.08], '-x'))
  out.push(wwEqPlate('lblP401b', 'SODIUM HYPOCHLORITE 10 %', [bx, 1.43, bz], [1.0, 0.06], '-x'))
  for (const [name, v] of Object.entries(WW_VALVES)) {
    const t = wwEqActuatorTop(v)
    const ahead = Math.abs(v.dir[2]) > 0.5 ? 0.13 : 0.075
    out.push(wwEqPlate(`lbl${name}`, name.replace(/^XV/, 'XV-'), [t[0], t[1] - 0.2, t[2] + ahead], [0.15, 0.04]))
  }
  return out
}

/** The solid bodies the walking pilot meets: the vessels and the clear-well block. In: nothing. Out: hidden rig links. */
function wwEqColliders() {
  const E = WW_EQUIPMENT
  const [x0, x1, z0, z1] = E.T301.box
  return [
    { name: 'T101Body', shape: { kind: 'cylinder', radius: WW_EQ_T101.r + 0.02, height: WW_EQ_T101.h }, offset: wwEqV8([WW_EQ_T101.x, WW_EQ_T101.h / 2, WW_EQ_T101.z]), hidden: true },
    { name: 'T301Body', shape: { kind: 'box', size: wwEqV8([x1 - x0, E.T301.top, z1 - z0]) }, offset: wwEqV8([(x0 + x1) / 2, E.T301.top / 2, (z0 + z1) / 2]), hidden: true },
    { name: 'T102Bund', shape: { kind: 'box', size: wwEqV8([E.T102_BUND.dx, E.T102_BUND.h, E.T102_BUND.dz]) }, offset: wwEqV8([E.T102_BUND.at[0], E.T102_BUND.h / 2, E.T102_BUND.at[2]]), hidden: true },
    { name: 'T401Bund', shape: { kind: 'box', size: wwEqV8([E.T401_BUND.bundDx, 0.3, E.T401_BUND.bundDz]) }, offset: wwEqV8([E.T401_BUND.at[0], 0.15, E.T401_BUND.at[2]]), hidden: true },
  ]
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * The equipment's drawn meshes: every static piece in buckets by material, the treads, and the parts that move with a
 * rig link (couplings, fans, the reel, the valve indicators, the bubbles).
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [...wwEquipmentGeometry(g), ...] } in ww.plant/part.js.
 */
function wwEquipmentGeometry(g) {
  const B = {}
  const treads = []
  const moving = []
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const tread = (d) => treads.push(d)
  const box = (mat, s, c) => put(mat, g.box(wwEqV8(s), wwEqV8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(wwEqV8(s), wwEqV8(c), b ?? 0.006))
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, wwEqV8(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const dd = { g, put, tread, box, bbox, cyl, moving }
  wwEqDrawT101(dd)
  for (const n of ['P101A', 'P101B', 'P203', 'P501A', 'P501B']) wwEqDrawPumpSet(dd, n)
  wwEqDrawMixer(dd)
  wwEqDrawCoagulant(dd)
  wwEqDrawClearWell(dd)
  wwEqDrawT103(dd)
  wwEqDrawSplitterAndWeirs(dd)
  wwEqDrawFilters(dd)
  wwEqDrawPlatformAndStairs(dd)
  wwEqDrawBlower(dd)
  wwEqDrawHypochlorite(dd)
  wwEqDrawDosers(dd)
  wwEqDrawValves(dd)
  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  if (treads.length) parts.push({ desc: g.merge(...treads), finish: 'tread' })
  return parts.concat(moving)
}

/**
 * A round tank's welded shell with a sight window cut through its front: a closed solid the window shows into.
 * In: builder, centre x and z, inner radius, base y, height, window { width, y0, y1 }. Out: a mesh description.
 * Example: wwEqWindowedShell(g, -15, -6, 1.5, 0, 3.2, WW_EQ_T101_WIN).
 */
function wwEqWindowedShell(g, x, z, ri, base, height, win) {
  const ro = ri + WW_EQ_SHELL
  const shell = g.subtract(g.cylinder(ro, height, wwEqV8([x, base + height / 2, z]), { segments: 64 }), g.cylinder(ri, height + 0.02, wwEqV8([x, base + height / 2, z]), { segments: 64 }))
  return g.subtract(shell, g.box(wwEqV8([win.width, win.y1 - win.y0, 0.4]), wwEqV8([x, (win.y0 + win.y1) / 2, z + ro])))
}

/**
 * The frame and scale round a round tank's sight window: stainless flat bars down both cut edges and over the head and
 * sill, and a level scale (a tick every tenth of the span, a long one every half) beside it.
 * In: the drawing helpers, x, z, outer radius, the window, the scale's 0 and 100 % heights. Out: nothing.
 * Example: wwEqWindowFrame(dd, -15, -6, 1.51, WW_EQ_T101_WIN, 0, 3.0).
 */
function wwEqWindowFrame(dd, x, z, ro, win, s0, s1) {
  const { g, put, box } = dd
  const half = win.width / 2
  const zs = z + Math.sqrt(ro * ro - half * half)
  for (const s of [-1, 1]) box('eqStainless', [0.05, win.y1 - win.y0 + 0.05, 0.012], [x + s * (half + 0.012), (win.y0 + win.y1) / 2, zs + 0.006])
  const arc = []
  for (let i = 0; i <= 12; i++) {
    const a = Math.asin((half + 0.035) / (ro + 0.006)) * (i / 6 - 1)
    arc.push([x + (ro + 0.006) * Math.sin(a), 0, z + (ro + 0.006) * Math.cos(a)])
  }
  for (const y of [win.y0, win.y1]) put('eqStainless', g.sweep([[-0.025, -0.006], [0.025, -0.006], [0.025, 0.006], [-0.025, 0.006]], arc.map((p) => wwEqV8([p[0], y, p[2]])), { caps: true, frame: 'transport' }))
  const xs = x + half + 0.06
  const zz = z + Math.sqrt(Math.max(0, ro * ro - (xs - x) ** 2)) + 0.004
  for (let i = 0; i <= 10; i++) {
    const w = i % 5 === 0 ? 0.07 : 0.04
    box('eqBlack', [w, 0.01, 0.006], [xs + w / 2 - 0.01, s0 + ((s1 - s0) * i) / 10, zz])
  }
}

/**
 * A caged ladder standing off a round shell, turned to face out along the radius at angle `a`.
 * In: the drawing helpers, the foot (0.2 m off the shell), the angle (rad, from +X toward +Z), top y.
 * Out: nothing. Example: T-101's ladder on its west-front quarter.
 */
function wwEqLadderRadial(dd, foot, a, topY) {
  const { g, put } = dd
  const L = {}
  const lput = (m, d) => (L[m] ??= []).push(d)
  wwEqLadder(g, lput, [0, foot[1], 0], topY, 1)
  const yaw = WW_EQ_PI / 2 - a
  const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (const [m, list] of Object.entries(L)) put(m, g.transform(g.merge(...list), { rotate: q, translate: wwEqV8([foot[0], 0, foot[2]]) }))
}

/**
 * T-101, the raw-water tank: a welded steel tank in light grey on its concrete ring beam, a cone roof with a manway, a
 * vent and a part-ring of handrail at the ladder head, a caged ladder, a shell manway, the sight window and its scale,
 * and the nozzle stubs. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawT101(dd) {
  const { g, put, cyl, box } = dd
  const { x, z, r, h, coneRise } = WW_EQ_T101
  const ro = r + WW_EQ_SHELL
  put('eqTankPaint', wwEqWindowedShell(g, x, z, r, 0, h, WW_EQ_T101_WIN))
  // the concrete ring beam it stands on, and the shell's foot angle
  put('eqConcrete', g.lathe([[ro - 0.25, 0], [ro + 0.25, 0], [ro + 0.25, 0.04], [ro + 0.2, 0.06], [ro - 0.25, 0.06]], { segments: 64, center: [x, 0, z] }))
  put('eqTankPaint', g.lathe([[ro, 0.06], [ro + 0.06, 0.06], [ro + 0.06, 0.075], [ro, 0.075]], { segments: 64, center: [x, 0, z] }))
  // the cone roof on its curb angle, and a stiffening band at mid height (cut at the window)
  put('eqTankPaint', g.lathe([[0, h - 0.02], [ro + 0.03, h - 0.02], [ro + 0.03, h], [0, h + coneRise]], { segments: 64, center: [x, 0, z] }))
  const band = g.subtract(g.cylinder(ro + 0.025, 0.08, wwEqV8([x, 1.6, z]), { segments: 64 }), g.cylinder(ro - 0.005, 0.1, wwEqV8([x, 1.6, z]), { segments: 64 }))
  put('eqTankPaint', g.subtract(band, g.box(wwEqV8([WW_EQ_T101_WIN.width + 0.08, 0.2, 0.5]), wwEqV8([x, 1.6, z + ro]))))
  // anchor chairs round the foot
  for (let i = 0; i < 8; i++) {
    const a = (i * WW_EQ_PI) / 4 + WW_EQ_PI / 8
    const c = [x + (ro + 0.05) * Math.cos(a), 0.15, z + (ro + 0.05) * Math.sin(a)]
    put('eqTankPaint', g.transform(g.box([0.1, 0.18, 0.14], [0, 0, 0]), { rotate: [0, Math.sin(-a / 2), 0, Math.cos(-a / 2)], translate: wwEqV8(c) }))
  }
  wwEqWindowFrame(dd, x, z, ro, WW_EQ_T101_WIN, 0, WW_ELEV.T101_OVERFLOW)
  // the roof manway and a vent with a mesh-capped mushroom head
  const roofAt = (rr) => h + coneRise * (1 - rr / ro)
  cyl('eqTankPaint', 0.3, 0.12, [x - 0.5, roofAt(0.55) + 0.04, z + 0.2])
  cyl('eqTankPaint', 0.33, 0.025, [x - 0.5, roofAt(0.55) + 0.11, z + 0.2])
  const vp = [x + 0.2, roofAt(0.36), z - 0.3]
  cyl('eqTankPaint', 0.08, 0.35, [vp[0], vp[1] + 0.17, vp[2]], 'y', 16)
  put('eqTankPaint', g.lathe([[0, vp[1] + 0.28], [0.16, vp[1] + 0.28], [0.16, vp[1] + 0.3], [0, vp[1] + 0.38]], { segments: 20, center: wwEqV8([vp[0], 0, vp[2]]) }))
  // a caged ladder up the west-front quarter, to a part-ring of handrail on the roof
  const la = (WW_EQ_PI * 3) / 4
  wwEqLadderRadial(dd, [x + (ro + 0.2) * Math.cos(la), 0, z + (ro + 0.2) * Math.sin(la)], la, h + 1.0)
  const ring = []
  for (let i = 0; i <= 10; i++) {
    const a = la - 0.7 + (1.4 * i) / 10
    ring.push([x + (ro - 0.08) * Math.cos(a), z + (ro - 0.08) * Math.sin(a)])
  }
  wwEqRail(g, put, ring, h + 0.03)
  // a shell manway low on the north-west side
  const ma = WW_EQ_PI * 1.15
  const mc = [x + (ro + 0.08) * Math.cos(ma), 0.75, z + (ro + 0.08) * Math.sin(ma)]
  put('eqTankPaint', g.transform(g.cylinder(0.32, 0.16, [0, 0, 0], { axis: 'x', segments: 28 }), { rotate: [0, Math.sin(-ma / 2), 0, Math.cos(-ma / 2)], translate: wwEqV8(mc) }))
  for (const n of ['T101_INLET', 'T101_OUTLET', 'T101_OVERFLOW', 'T101_LS']) wwEqStub(g, put, WW_NOZZLES[n], WW_EQ_STUB, 'eqTankPaint')
  const lt = WW_NOZZLES.T101_LT.at
  wwEqStub(g, put, WW_NOZZLES.T101_LT, lt[1] - roofAt(Math.hypot(lt[0] - x, lt[2] - z)) + 0.02, 'eqTankPaint')
  box('eqWhite', [0.64, 0.1, 0.006], [x - 0.65, 2.55, wwEqShellZ(WW_EQ_T101, 0.65) + 0.003])
}

/**
 * A pump set's plinth, grout and holding-down bolts, its local control station (post, box with start, stop and a
 * lockable stop; the run lamp is a rig link), and the coupling that turns on its hub.
 * In: the drawing helpers, the pump's name (a WW_PUMP_SETS key). Out: nothing.
 */
function wwEqDrawPumpSet(dd, name) {
  const { g, box, bbox, cyl, moving } = dd
  const { k, plinth } = WW_PUMP_SETS[name]
  const [x, z] = WW_EQ_PUMP_AT[name]
  const E = WW_EQUIPMENT[name]
  bbox('eqConcrete', [E.dx, plinth, E.dz], [x, plinth / 2, z], 0.02)
  box('eqDark', [0.9 * k, 0.012, 0.3 * k], [x, plinth + 0.006, z])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('eqGalv', 0.012, 0.05, [x + sx * 0.42 * k, plinth + 0.03, z + sz * 0.13 * k], 'y', 8)
  const [sx, sz] = wwEqStationAt(name)
  box('eqGalv', [0.05, 1.12, 0.05], [sx, 0.56, sz - 0.05])
  box('eqGalv', [0.2, 0.012, 0.2], [sx, 0.006, sz - 0.05])
  bbox('eqWhite', [0.16, 0.24, 0.09], [sx, 1.15, sz], 0.008)
  cyl('eqGreen', 0.013, 0.02, [sx + 0.035, 1.18, sz + 0.05], 'z', 16)
  cyl('eqRed', 0.016, 0.025, [sx, 1.1, sz + 0.05], 'z', 16)
  cyl('eqYellow', 0.03, 0.004, [sx, 1.1, sz + 0.046], 'z', 20)
  box('eqWhite', [0.26, 0.07, 0.004], [sx, 1.38, sz + 0.043])
  const half = (a, b) => g.lathe([[0, a], [0.045, a], [0.045, b], [0, b]], { axis: 'x', segments: 24 })
  const coupling = g.transform(g.merge(half(-0.065, -0.022), half(0.018, 0.06), g.cylinder(0.018, 0.15, [0, 0, 0], { axis: 'x', segments: 12 })), { scale: k })
  const stripe = g.transform(g.box([0.1, 0.012, 0.014], [0, 0.046, 0]), { scale: k })
  moving.push({ desc: coupling, material: 'eqStainless', link: `${name}Hub` }, { desc: stripe, material: 'eqYellow', link: `${name}Hub` })
}

/**
 * MX-102, the six-element static mixer: a DN100 flanged stainless spool on the rising main, its element joints marked
 * by bands, the dosing quill's boss with its isolating ball valve, and a nameplate. In: the drawing helpers.
 */
function wwEqDrawMixer(dd) {
  const { cyl, box } = dd
  const a = WW_NOZZLES.MX102_INLET.at
  const b = WW_NOZZLES.MX102_OUTLET.at
  const r = wwEqPipeR(100)
  const len = b[1] - a[1]
  cyl('eqStainless', r, len - 0.04, [a[0], (a[1] + b[1]) / 2, a[2]])
  for (const y of [a[1] + 0.01, b[1] - 0.01]) cyl('eqStainless', 0.11, 0.02, [a[0], y, a[2]], 'y', 24)
  for (let i = 1; i < 6; i++) cyl('eqStainless', r + 0.004, 0.012, [a[0], a[1] + (len * i) / 6, a[2]])
  const q = WW_NOZZLES.MX102_DOSING_QUILL
  cyl('eqStainless', 0.025, 0.16, [q.at[0], q.at[1], q.at[2] + 0.08], 'z', 14)
  box('eqBlack', [0.05, 0.05, 0.06], [q.at[0], q.at[1], q.at[2] + 0.03])
  box('eqRed', [0.08, 0.012, 0.015], [q.at[0] + 0.03, q.at[1] + 0.035, q.at[2] + 0.03])
  box('eqWhite', [0.2, 0.06, 0.004], [a[0], 2.95, a[2] + r + 0.012])
}

/**
 * A chemical bund: coated concrete walls round a coated floor with a sump, its coping painted safety yellow.
 * In: the drawing helpers, centre x and z, outside size, wall height, wall thickness. Out: nothing.
 * Example: wwEqBund(dd, -15, 4, 3.0, 2.5, 0.6, 0.2) for T-102's.
 */
function wwEqBund(dd, x, z, dx, dz, h, t) {
  const { box } = dd
  box('eqBundCoat', [dx - 2 * t, 0.05, dz - 2 * t], [x, 0.025, z])
  box('eqConcrete', [dx, h, t], [x, h / 2, z - dz / 2 + t / 2])
  box('eqConcrete', [dx, h, t], [x, h / 2, z + dz / 2 - t / 2])
  box('eqConcrete', [t, h, dz - 2 * t], [x - dx / 2 + t / 2, h / 2, z])
  box('eqConcrete', [t, h, dz - 2 * t], [x + dx / 2 - t / 2, h / 2, z])
  for (const s of [-1, 1]) box('eqYellow', [dx + 0.004, 0.012, t + 0.004], [x, h + 0.006, z + s * (dz / 2 - t / 2)])
  for (const s of [-1, 1]) box('eqYellow', [t + 0.004, 0.012, dz - 2 * t], [x + s * (dx / 2 - t / 2), h + 0.006, z])
  box('eqDark', [0.3, 0.012, 0.3], [x - dx / 2 + t + 0.2, 0.056, z + dz / 2 - t - 0.2])
}

/**
 * A 1000 l IBC: a steel pallet, a galvanised tube cage over the bottle, the bottle's filler cap and the DN50 outlet
 * valve on its front (the bottle itself is a rig link, translucent, with the level column inside).
 * In: the drawing helpers, the IBC's place { x, z, w, d, pallet, h, bundFloor }. Out: nothing.
 */
function wwEqIbc(dd, ibc) {
  const { g, put, box, cyl } = dd
  const { x, z, w, d, pallet, h, bundFloor } = ibc
  const y0 = bundFloor
  box('eqSteelGrey', [w, 0.03, d], [x, y0 + pallet - 0.015, z])
  for (const s of [-1, 0, 1]) box('eqSteelGrey', [w, pallet - 0.03, 0.1], [x, y0 + (pallet - 0.03) / 2, z + s * (d / 2 - 0.05)])
  box('eqHdpe', [w - 0.06, 0.04, d - 0.06], [x, y0 + pallet + 0.02, z])
  const top = y0 + h
  const tube = (a, b) => put('eqGalv', g.sweep(wwEqTube(0.01, 8), [wwEqV8(a), wwEqV8(b)], { caps: true }))
  for (let i = 0; i <= 7; i++) {
    const t = -w / 2 + (w * i) / 7
    for (const s of [-1, 1]) tube([x + t, y0 + pallet, z + (s * d) / 2], [x + t, top, z + (s * d) / 2])
  }
  for (let i = 1; i < 6; i++) {
    const t = -d / 2 + (d * i) / 6
    for (const s of [-1, 1]) tube([x + (s * w) / 2, y0 + pallet, z + t], [x + (s * w) / 2, top, z + t])
  }
  for (let i = 0; i <= 6; i++) {
    const yy = y0 + pallet + 0.02 + ((top - y0 - pallet - 0.02) * i) / 6
    tube([x - w / 2, yy, z - d / 2], [x + w / 2, yy, z - d / 2])
    tube([x - w / 2, yy, z + d / 2], [x + w / 2, yy, z + d / 2])
    tube([x - w / 2, yy, z - d / 2], [x - w / 2, yy, z + d / 2])
    tube([x + w / 2, yy, z - d / 2], [x + w / 2, yy, z + d / 2])
  }
  cyl('eqHdpe', 0.11, 0.06, [x, top - 0.02, z])
  cyl('eqBlack', 0.12, 0.04, [x, top + 0.02, z])
  const n = WW_NOZZLES.T102_OUTLET
  cyl('eqBlack', 0.045, 0.1, [n.at[0] - 0.05, n.at[1], n.at[2]], 'x', 16)
  box('eqBlack', [0.12, 0.02, 0.03], [n.at[0] - 0.05, n.at[1] + 0.06, n.at[2]])
}

/**
 * A metering pump's backboard on a bund wall: a white polypropylene board on two posts, the pump's shelf on brackets,
 * a calibration column, and the pump's fan (on its hub) under the smoked cowl. In: the drawing helpers, the board's
 * face x, its centre z, which way it faces (+1 +X, -1 -X), its width. Out: nothing.
 */
function wwEqDoserBoard(dd, fx, zc, face, width) {
  const { g, put, box, cyl } = dd
  box('eqHdpe', [0.02, 1.5, width], [fx - face * 0.01, 0.95, zc])
  for (const s of [-1, 1]) box('eqGalv', [0.06, 1.8, 0.06], [fx - face * 0.03, 0.9, zc + (s * width) / 2])
  box('eqWhite', [0.004, 0.25, width - 0.1], [fx + face * 0.002, 1.5, zc])
}

/**
 * The coagulant area: the bund, T-102 (the IBC) and P-102's panel on the bund's east wall with the shelf and a
 * calibration column. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawCoagulant(dd) {
  const { g, put, box, cyl } = dd
  const bund = WW_EQUIPMENT.T102_BUND
  wwEqBund(dd, bund.at[0], bund.at[2], bund.dx, bund.dz, bund.h, 0.2)
  wwEqIbc(dd, WW_EQ_IBC)
  const fx = bund.at[0] + bund.dx / 2 + 0.02
  const zc = bund.at[2]
  wwEqDoserBoard(dd, fx, zc, 1, 1.3)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P102)
  cyl('eqHdpe', 0.03, 0.5, [fx + 0.05, 1.3, zc - 0.48])
  cyl('eqBlack', 0.035, 0.02, [fx + 0.05, 1.56, zc - 0.48])
  box('eqWhite', [0.64, 0.08, 0.004], [bund.at[0], 0.42, bund.at[2] + bund.dz / 2 + 0.003])
}

/**
 * A metering pump's shelf on two brackets off its board. In: the drawing helpers, the pump's WW_EQ_DOSERS entry.
 * Out: nothing.
 */
function wwEqDoserShelf(dd, p) {
  const { g, put, box } = dd
  const [x, y, z] = p.at
  const back = x - Math.sin(p.yaw) * 0.25
  box('eqGalv', [0.5, 0.02, 0.52], [x, y - 0.01, z])
  for (const s of [-1, 1]) put('eqGalv', wwEqBeam(g, [back, y - 0.35, z + s * 0.2], [x + Math.sin(p.yaw) * 0.22, y - 0.02, z + s * 0.2], [0.03, 0.03]))
}

/** The metering pumps' fans on their hubs, and their grilles. In: the drawing helpers. Out: nothing. */
function wwEqDrawDosers(dd) {
  const { g, cyl, moving } = dd
  for (const [name, p] of Object.entries(WW_EQ_DOSERS)) {
    const fan = wwEqPlace(WW_EQ_DOSER_FAN, 1, p.yaw, p.at)
    cyl('eqDark', 0.07, 0.004, [fan[0], fan[1] + 0.051, fan[2]], 'y', 24)
    const blades = []
    for (let i = 0; i < 6; i++) {
      const a = (i * WW_EQ_PI) / 3
      blades.push(g.transform(g.box([0.055, 0.03, 0.006], [0.037, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
    }
    moving.push({ desc: g.merge(...blades, g.cylinder(0.014, 0.034, [0, 0, 0], { segments: 14 })), material: 'eqYellow', link: `${name}Hub` })
  }
}

/**
 * T-301, the clear-well: a reinforced concrete box 12.6 x 8.6 x 3.6 (§3.6) with a 0.35 m roof slab, the four baffle
 * walls inside with their serpentine openings, five sight windows through its west wall (one per pass, framed in
 * stainless, each with a level scale), roof hatches, vents, an upstand kerb and a guard rail round the roof edge, the
 * walkway painted on the roof, the formwork's tie cones on the front, and the puddle flanges of the wall penetrations.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawClearWell(dd) {
  const { g, put, box, bbox, cyl } = dd
  const T = WW_EQUIPMENT.T301
  const [x0, x1, z0, z1] = T.box
  const w = T.wall
  const top = T.top
  const roofU = WW_ELEV.ROOF_SLAB_UNDERSIDE
  const C = WW_EQUIPMENT.T301_COMPARTMENTS
  const win = WW_EQ_T301_WIN
  let west = g.box(wwEqV8([w, roofU, z1 - z0]), wwEqV8([x0 + w / 2, roofU / 2, (z0 + z1) / 2]))
  west = g.subtract(west, ...WW_EQ_T301_PASSES.map((p) => g.box(wwEqV8([w + 0.1, win.y1 - win.y0, win.width]), wwEqV8([x0 + w / 2, (win.y0 + win.y1) / 2, (p.z0 + p.z1) / 2]))))
  put('eqConcreteWall', west)
  box('eqConcreteWall', [w, roofU, z1 - z0], [x1 - w / 2, roofU / 2, (z0 + z1) / 2])
  box('eqConcreteWall', [x1 - x0 - 2 * w, roofU, w], [(x0 + x1) / 2, roofU / 2, z0 + w / 2])
  box('eqConcreteWall', [x1 - x0 - 2 * w, roofU, w], [(x0 + x1) / 2, roofU / 2, z1 - w / 2])
  // the roof slab, 50 mm proud of the walls, and its upstand kerb
  box('eqConcreteWall', [x1 - x0 + 0.1, top - roofU, z1 - z0 + 0.1], [(x0 + x1) / 2, (top + roofU) / 2, (z0 + z1) / 2])
  const k = 0.15
  box('eqConcreteWall', [x1 - x0 + 0.1, 0.15, k], [(x0 + x1) / 2, top + 0.075, z0 - 0.05 + k / 2])
  box('eqConcreteWall', [x1 - x0 + 0.1, 0.15, k], [(x0 + x1) / 2, top + 0.075, z1 + 0.05 - k / 2])
  box('eqConcreteWall', [k, 0.15, z1 - z0 - 0.2], [x0 - 0.05 + k / 2, top + 0.075, (z0 + z1) / 2])
  box('eqConcreteWall', [k, 0.15, z1 - z0 - 0.2], [x1 + 0.05 - k / 2, top + 0.075, (z0 + z1) / 2])
  // the floor inside; the baffle walls (structural, floor to roof) with 1.2 m openings at alternate ends, so the
  // water snakes from pass 1 at the back to the sump in pass 5's east end
  box('eqConcrete', [C.x1 - C.x0, 0.02, z1 - z0 - 2 * w], [(x0 + x1) / 2, 0.01, (z0 + z1) / 2])
  const gap = 1.2
  for (let i = 1; i < C.count; i++) {
    const zb = C.z0 + C.pitch * i
    const openEast = i % 2 === 1
    const xa = openEast ? C.x0 : C.x0 + gap
    const xb = openEast ? C.x1 - gap : C.x1
    box('eqConcreteWall', [xb - xa, roofU, C.baffle], [(xa + xb) / 2, roofU / 2, zb])
  }
  // the windows' stainless frames, a level scale beside each (0 at the floor, 10 ticks to the 3.0 overflow) and a
  // pass-number plate over each
  for (const p of WW_EQ_T301_PASSES) {
    const zc = (p.z0 + p.z1) / 2
    const hw = win.width / 2
    const yc = (win.y0 + win.y1) / 2
    const hgt = win.y1 - win.y0
    for (const s of [-1, 1]) box('eqStainless', [0.012, hgt + 0.1, 0.05], [x0 - 0.006, yc, zc + s * (hw + 0.025)])
    for (const y of [win.y0 - 0.025, win.y1 + 0.025]) box('eqStainless', [0.012, 0.05, win.width + 0.1], [x0 - 0.006, y, zc])
    for (let i = 0; i <= 10; i++) {
      const wd = i % 5 === 0 ? 0.08 : 0.045
      box('eqBlack', [0.006, 0.012, wd], [x0 - 0.004, (WW_ELEV.T301_OVERFLOW * i) / 10, zc + hw + 0.06 + wd / 2])
    }
  }
  // roof hatches over pass 1, the sump and pass 3; two vents with insect screens
  for (const [hx, hz] of [[3.0, -7.2], [5.4, -1.45], [-5.3, -3.0]]) {
    bbox('eqGalv', [0.9, 0.08, 0.9], [hx, top + 0.04, hz], 0.01)
    bbox('eqGalv', [0.82, 0.03, 0.82], [hx, top + 0.095, hz], 0.006)
    box('eqBlack', [0.12, 0.025, 0.03], [hx, top + 0.12, hz + 0.38])
  }
  for (const [vx, vz] of [[-5.4, -7.5], [5.5, -7.5]]) {
    cyl('eqGalv', 0.1, 0.5, [vx, top + 0.25, vz])
    put('eqGalv', g.lathe([[0, top + 0.5], [0.22, top + 0.5], [0.22, top + 0.52], [0, top + 0.62]], { segments: 20, center: wwEqV8([vx, 0, vz]) }))
  }
  // the roof walkway painted green between yellow lines; the guard rail round the roof edge, open where the stair
  // to the roof lands at the walkway's east end; a rail along the gallery's edge with gaps to reach the valves
  const wk = WW_EQUIPMENT.ROOF_WALKWAY.box
  box('eqGreen', [wk[1] - wk[0] - 0.4, 0.004, wk[3] - wk[2]], [(wk[0] + wk[1]) / 2, top + 0.002, (wk[2] + wk[3]) / 2])
  for (const zz of [wk[2], wk[3]]) box('eqYellow', [wk[1] - wk[0] - 0.4, 0.005, 0.06], [(wk[0] + wk[1]) / 2, top + 0.003, zz])
  const e = 0.12
  wwEqRail(g, put, [[x1 - e, wk[2] + 0.05], [x1 - e, z0 + e], [x0 + e, z0 + e], [x0 + e, z1 - e], [x1 - e, z1 - e], [x1 - e, -0.9]], top + 0.15)
  wwEqRail(g, put, [[-0.6, wk[2] - 0.08], [0.9, wk[2] - 0.08]], top)
  wwEqRail(g, put, [[2.3, wk[2] - 0.08], [3.9, wk[2] - 0.08]], top)
  // the front face: expansion joints, the formwork's tie cones in rows, the nameplate's white plate
  for (const xx of [-2.1, 2.1]) box('eqDark', [0.02, roofU, 0.006], [xx, roofU / 2, z1 + 0.002])
  for (let xx = x0 + 0.6; xx < x1 - 0.3; xx += 1.2) for (const yy of [0.6, 1.8, 3.0]) cyl('eqDark', 0.012, 0.006, [xx, yy, z1 + 0.002], 'z', 8)
  box('eqWhite', [1.36, 0.17, 0.004], [-3.8, 3.42, z1 + 0.051])
  box('eqWhite', [0.004, 0.13, 1.06], [x0 - 0.001, 3.1, -4.0])
  // the puddle flanges where the suction lines and the overflow pass through the walls
  for (const n of ['T301_P203_SUCTION', 'T301_P501A_SUCTION', 'T301_P501B_SUCTION', 'T301_OVERFLOW']) {
    const nz = WW_NOZZLES[n]
    const axis = Math.abs(nz.dir[0]) > 0.5 ? 'x' : 'z'
    cyl('eqDark', wwEqPipeR(nz.dn) * 1.6, 0.01, nz.at.map((v, i) => v - nz.dir[i] * 0.004), axis, 24)
  }
  // the roof tappings: sockets cast into the slab
  for (const n of ['T301_LT', 'T301_LSHH', 'T301_LSLL', 'T301_AIT401_SAMPLE']) {
    const nz = WW_NOZZLES[n]
    cyl('eqStainless', wwEqPipeR(nz.dn) + 0.004, nz.at[1] - top, [nz.at[0], (nz.at[1] + top) / 2, nz.at[2]])
  }
}

/**
 * T-103, the flocculator on the clear-well's roof: its shell with a front sight window, the curb angle, the outlet
 * launder behind the +8.1 weir, the bridge across the top (two channels, a chequer-plate deck, rails), M-103's drive on
 * it (a helical-bevel gearbox under the 0.37 kW motor), the reel that turns on M103Reel (shaft, two arms top and
 * bottom carrying four blades), a caged ladder from the roof, the nozzle stubs, and the monorail over it with its hoist
 * parked. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawT103(dd) {
  const { g, put, tread, box, bbox, cyl, moving } = dd
  const { x, z, r, base, h } = WW_EQ_T103
  const ro = r + WW_EQ_SHELL
  const top = base + h
  put('eqTankPaint', wwEqWindowedShell(g, x, z, r, base, h, WW_EQ_T103_WIN))
  put('eqTankPaint', g.lathe([[ro, base], [ro + 0.06, base], [ro + 0.06, base + 0.02], [ro, base + 0.02]], { segments: 64, center: [x, 0, z] }))
  put('eqTankPaint', g.lathe([[ro, top - 0.06], [ro + 0.07, top - 0.06], [ro + 0.07, top], [ro, top]], { segments: 64, center: [x, 0, z] }))
  cyl('eqDark', r, 0.02, [x, base + 0.01, z], 'y', 48)
  wwEqWindowFrame(dd, x, z, ro, WW_EQ_T103_WIN, base, base + 4.5)
  // the outlet launder along the east wall inside, its weir crest at +8.1
  box('eqTankPaint', [0.012, 0.3, 1.4], [x + r - 0.3, WW_ELEV.FLOC_WL - 0.15, z])
  box('eqTankPaint', [0.3, 0.012, 1.4], [x + r - 0.15, WW_ELEV.FLOC_WL - 0.3, z])
  // the bridge: two channels east-west across the rim, a chequer-plate deck between them, rails both sides
  const bw = 0.9
  for (const s of [-1, 1]) box('eqSteelGrey', [2 * ro + 0.3, 0.2, 0.08], [x, top + 0.1, z + s * (bw / 2 + 0.04)])
  tread(g.box(wwEqV8([2 * ro + 0.3, 0.03, bw]), wwEqV8([x, WW_EQ_BRIDGE_Y - 0.015, z])))
  for (const s of [-1, 1]) wwEqRail(g, put, [[x - ro - 0.15, z + s * (bw / 2 + 0.06)], [x + ro + 0.15, z + s * (bw / 2 + 0.06)]], WW_EQ_BRIDGE_Y)
  // M-103's drive: a gearbox on a base plate on the bridge, the motor on top, its fan cowl at about +9.3
  const [dx, dy, dz] = WW_EQ_M103_DRIVE
  box('eqSteelGrey', [0.5, 0.03, 0.5], [dx, dy + 0.015, dz])
  bbox('eqMotor', [0.34, 0.32, 0.3], [dx, dy + 0.19, dz], 0.02)
  cyl('eqMotor', 0.12, 0.2, [dx, dy + 0.45, dz])
  cyl('eqMotor', 0.09, 0.2, [dx, dy + 0.62, dz])
  cyl('eqGalv', 0.1, 0.08, [dx, dy + 0.76, dz])
  box('eqMotor', [0.1, 0.08, 0.1], [dx + 0.13, dy + 0.5, dz])
  // its local control station on the bridge
  box('eqGalv', [0.05, 1.1, 0.05], [x + 0.75, dy + 0.55, z + 0.5])
  bbox('eqWhite', [0.16, 0.24, 0.09], [x + 0.75, dy + 1.12, z + 0.55], 0.008)
  cyl('eqRed', 0.016, 0.025, [x + 0.75, dy + 1.06, z + 0.6], 'z', 16)
  box('eqWhite', [0.18, 0.06, 0.004], [x + 0.75, dy + 1.33, z + 0.597])
  // the reel on M103Reel (drawn in the reel frame: x, z about the tank's axis, y in world metres)
  const R = []
  const rb = (s, c) => R.push(g.box(wwEqV8(s), wwEqV8(c)))
  const { y0, y1, tip, bladeW, innerR } = WW_EQ_REEL
  R.push(g.cylinder(0.04, dy - y0 + 0.1, wwEqV8([0, (dy + y0) / 2, 0]), { segments: 14 }))
  for (const y of [y0 + 0.1, y1 - 0.1]) rb([2 * tip, 0.08, 0.06], [0, y, 0])
  for (const s of [-1, 1]) {
    rb([bladeW, y1 - y0, 0.025], [s * (tip - bladeW / 2), (y0 + y1) / 2, 0])
    rb([bladeW, y1 - y0, 0.025], [s * (innerR + bladeW / 2), (y0 + y1) / 2, 0])
    for (const y of [5.3, 6.6]) rb([tip - innerR, 0.04, 0.03], [(s * (tip + innerR)) / 2, y, 0])
  }
  moving.push({ desc: g.merge(...R), material: 'eqFilterPaint', link: 'M103Reel' })
  moving.push({ desc: g.box([0.03, 0.4, 0.084], [0.03, dy - 0.4, 0]), material: 'eqYellow', link: 'M103Reel' })
  cyl('eqSteelGrey', 0.08, 0.15, [x, base + 0.1, z])
  // a caged ladder up the shell's south-east side from the roof walkway to the bridge
  const la = WW_EQ_PI / 4
  wwEqLadderRadial(dd, [x + (ro + 0.2) * Math.cos(la), base, z + (ro + 0.2) * Math.sin(la)], la, WW_EQ_BRIDGE_Y + 1.0)
  for (const n of ['T103_INLET', 'T103_OUTLET', 'T103_OVERFLOW']) wwEqStub(g, put, WW_NOZZLES[n], WW_EQ_STUB, 'eqTankPaint')
  box('eqWhite', [0.64, 0.1, 0.006], [x - 0.65, 7.9, wwEqShellZ(WW_EQ_T103, 0.65) + 0.003])
  // the monorail: a yellow I-beam at +10.8 from over the drive west to the drop zone at x -7.6, end stops, two
  // hangers up to the roof steel; its chain hoist parked over the drive
  const M = WW_EQUIPMENT.MONORAIL
  const my = M.at[1]
  const mz = M.at[2]
  const mx0 = M.x0 - 0.2
  const mx1 = M.x1 + 0.3
  const mc = (mx0 + mx1) / 2
  box('eqYellow', [mx1 - mx0, 0.014, 0.15], [mc, my + 0.007, mz])
  box('eqYellow', [mx1 - mx0, 0.014, 0.15], [mc, my + 0.293, mz])
  box('eqYellow', [mx1 - mx0, 0.272, 0.009], [mc, my + 0.15, mz])
  for (const ex of [mx0, mx1]) box('eqRed', [0.02, 0.32, 0.17], [ex, my + 0.15, mz])
  const hangTop = 12.6
  for (const hx of [mx0 + 0.3, mx1 - 0.3]) box('eqSteelGrey', [0.1, hangTop - my - 0.3, 0.1], [hx, (hangTop + my + 0.3) / 2, mz])
  const hx = M.x1
  bbox('eqYellow', [0.28, 0.24, 0.22], [hx, my - 0.17, mz], 0.02)
  for (const s of [-1, 1]) cyl('eqSteelGrey', 0.04, 0.03, [hx + s * 0.08, my + 0.02, mz - 0.09], 'z', 12)
  cyl('eqSteelGrey', 0.006, 0.45, [hx, my - 0.5, mz])
  bbox('eqYellow', [0.08, 0.12, 0.06], [hx, my - 0.78, mz], 0.01)
  box('eqWhite', [0.32, 0.08, 0.004], [-5.8, 10.95, mz + 0.0065])
}

/**
 * An open-topped steel box: four walls, a floor, a flange round the rim and vertical stiffeners every 0.5 m.
 * In: the drawing helpers, centre x and z, size, bottom and top y, material. Out: nothing.
 * Example: wwEqOpenBox(dd, -1.6, -4.0, 1.0, 2.0, 7.3, 8.3, 'eqFilterPaint') for the splitter box.
 */
function wwEqOpenBox(dd, x, z, dx, dz, y0, y1, mat) {
  const { box } = dd
  const t = 0.012
  const h = y1 - y0
  const yc = (y0 + y1) / 2
  box(mat, [dx, h, t], [x, yc, z - dz / 2 + t / 2])
  box(mat, [dx, h, t], [x, yc, z + dz / 2 - t / 2])
  box(mat, [t, h, dz - 2 * t], [x - dx / 2 + t / 2, yc, z])
  box(mat, [t, h, dz - 2 * t], [x + dx / 2 - t / 2, yc, z])
  box(mat, [dx, t, dz], [x, y0 + t / 2, z])
  for (const s of [-1, 1]) box(mat, [dx + 0.08, 0.012, 0.05], [x, y1 - 0.006, z + s * (dz / 2 + 0.013)])
  for (const s of [-1, 1]) box(mat, [0.05, 0.012, dz + 0.08], [x + s * (dx / 2 + 0.013), y1 - 0.006, z])
  for (let xx = x - dx / 2 + 0.25; xx < x + dx / 2; xx += 0.5) box(mat, [0.05, h - 0.1, 0.012], [xx, yc, z - dz / 2 - 0.006])
}

/**
 * The influent splitter box on its stand over the roof, and the two weir boxes on the roof (the filtered-water outlet
 * weir and the filter-to-waste weir): steel boxes with their weir plates and grating covers, the nozzle stubs and the
 * white plates of their nameplates. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawSplitterAndWeirs(dd) {
  const { g, put, tread, box, cyl } = dd
  const S = WW_EQUIPMENT.SPLITTER_BOX
  const [sx, sy, sz] = S.at
  const sTop = sy + 1.0
  wwEqOpenBox(dd, sx, sz, S.dx, S.dz, sy, sTop, 'eqFilterPaint')
  // the two weir plates at +7.7, each closing off an outlet chamber on the box's east side, and the divider between
  for (const s of [-1, 1]) box('eqFilterPaint', [0.012, WW_ELEV.FILTER_INLET_WEIR - sy, S.dz / 2 - 0.05], [sx + 0.15, (sy + WW_ELEV.FILTER_INLET_WEIR) / 2, sz + s * (S.dz / 4)])
  box('eqFilterPaint', [0.35, sTop - sy, 0.012], [sx + 0.32, (sy + sTop) / 2, sz])
  // the stand: four legs to the roof, bracing on both sides
  for (const ox of [-1, 1]) for (const oz of [-1, 1]) box('eqSteelGrey', [0.1, sy - 3.6, 0.1], [sx + ox * (S.dx / 2 - 0.05), (sy + 3.6) / 2, sz + oz * (S.dz / 2 - 0.05)])
  for (const oz of [-1, 1]) put('eqSteelGrey', wwEqBeam(g, [sx - S.dx / 2 + 0.05, 3.8, sz + oz * (S.dz / 2 - 0.05)], [sx + S.dx / 2 - 0.05, sy - 0.2, sz + oz * (S.dz / 2 - 0.05)], [0.06, 0.06]))
  tread(g.box(wwEqV8([S.dx - 0.05, 0.03, 0.4]), wwEqV8([sx, sTop + 0.015, sz - S.dz / 2 + 0.2])))
  box('eqWhite', [0.42, 0.07, 0.004], [sx, 8.15, sz + S.dz / 2 + 0.003])
  for (const n of ['SPLITTER_IN', 'SPLITTER_OUT_A', 'SPLITTER_OUT_B']) wwEqStub(g, put, WW_NOZZLES[n], 0.1, 'eqFilterPaint')
  for (const key of ['OUTLET_WEIR_BOX', 'FTW_WEIR_BOX']) {
    const W = WW_EQUIPMENT[key]
    const [wx, wy, wz] = W.at
    wwEqOpenBox(dd, wx, wz, W.dx, W.dz, wy, W.top, 'eqFilterPaint')
    box('eqFilterPaint', [0.012, WW_ELEV.OUTLET_WEIR_CREST - wy, W.dz - 0.03], [wx, (wy + WW_ELEV.OUTLET_WEIR_CREST) / 2, wz])
    tread(g.box(wwEqV8([W.dx + 0.02, 0.025, W.dz + 0.02]), wwEqV8([wx, W.top + 0.0125, wz])))
    box('eqWhite', [0.44, 0.065, 0.004], [wx, 5.45, wz + W.dz / 2 + 0.002])
    wwEqStub(g, put, WW_NOZZLES[`${key}_IN`], 0.15, 'eqFilterPaint')
  }
  wwEqStub(g, put, WW_NOZZLES.FTW_WEIR_BOX_OUT, 0.15, 'eqFilterPaint')
  const dose = WW_NOZZLES.OUTLET_WEIR_BOX_DOSE
  cyl('eqStainless', 0.012, 0.1, [dose.at[0], dose.at[1] - 0.05, dose.at[2]], 'y', 10)
}

/**
 * F-201A/B, the rapid gravity sand filters: painted steel boxes on the clear-well's roof with girders and stiffeners, a
 * front sight window, the plenum, nozzle floor, gravel and sand inside, the washwater gullet at the west end and two
 * troughs along x, the air-scour lateral header, an internal overflow box, the nozzle stubs, and the bubbles that rise
 * on their rig layers while a filter scours. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawFilters(dd) {
  const { g, put, box, cyl, moving } = dd
  const F = WW_EQ_FILTER
  const W = WW_EQ_FILTER_WIN
  for (const f of ['F201A', 'F201B']) {
    const E = WW_EQUIPMENT[f]
    const [x, y0, z] = E.at
    const { dx, dz } = E
    const y1 = F.top
    const h = y1 - y0
    const yc = (y0 + y1) / 2
    const t = F.wall
    const zf = z + dz / 2
    let front = g.box(wwEqV8([dx, h, t]), wwEqV8([x, yc, zf - t / 2]))
    front = g.subtract(front, g.box(wwEqV8([W.width, W.y1 - W.y0, 0.1]), wwEqV8([x, (W.y0 + W.y1) / 2, zf - t / 2])))
    put('eqFilterPaint', front)
    box('eqFilterPaint', [dx, h, t], [x, yc, z - dz / 2 + t / 2])
    box('eqFilterPaint', [t, h, dz - 2 * t], [x - dx / 2 + t / 2, yc, z])
    box('eqFilterPaint', [t, h, dz - 2 * t], [x + dx / 2 - t / 2, yc, z])
    // a girder round the top and one at mid height (cut at the window), stiffeners on the back
    for (const s of [-1, 1]) box('eqFilterPaint', [dx + 0.1, 0.1, 0.05], [x, y1 - 0.05, z + s * (dz / 2 + 0.025)])
    for (const s of [-1, 1]) box('eqFilterPaint', [0.05, 0.1, dz], [x + s * (dx / 2 + 0.025), y1 - 0.05, z])
    for (const s of [-1, 1]) box('eqFilterPaint', [(dx - W.width) / 2 - 0.06, 0.08, 0.05], [x + s * (dx / 2 + W.width / 2 + 0.06) / 2, 6.6, zf + 0.025])
    box('eqFilterPaint', [dx + 0.1, 0.08, 0.05], [x, 6.6, z - dz / 2 - 0.025])
    for (let xx = x - dx / 2 + 0.45; xx < x + dx / 2 - 0.2; xx += 0.5) box('eqFilterPaint', [0.08, h - 0.15, 0.05], [xx, yc, z - dz / 2 - 0.025])
    // the window's frame
    const wy = (W.y0 + W.y1) / 2
    const wh = W.y1 - W.y0
    for (const s of [-1, 1]) box('eqStainless', [0.05, wh + 0.1, 0.012], [x + s * (W.width / 2 + 0.025), wy, zf + 0.006])
    for (const yy of [W.y0 - 0.025, W.y1 + 0.025]) box('eqStainless', [W.width + 0.1, 0.05, 0.012], [x, yy, zf + 0.006])
    // inside: the plenum's dark void, the nozzle floor with its mushroom heads, the gravel and the sand
    const iw = dx - 2 * t
    const id = dz - 2 * t
    box('eqDark', [iw, F.plenumTop - y0 - 0.03, id], [x, (y0 + F.plenumTop - 0.03) / 2, z])
    box('eqGalv', [iw, 0.03, id], [x, F.plenumTop - 0.015, z])
    for (let i = 0; i < 7; i++) cyl('eqBlack', 0.022, 0.04, [x - 0.33 + i * 0.11, F.plenumTop + 0.02, zf - t - 0.04], 'y', 10)
    box('eqGravel', [iw - F.gulletW, F.gravelTop - F.plenumTop, id], [x + F.gulletW / 2, (F.plenumTop + F.gravelTop) / 2, z])
    box('eqSand', [iw - F.gulletW, F.sandTop - F.gravelTop, id], [x + F.gulletW / 2, (F.gravelTop + F.sandTop) / 2, z])
    // the gullet at the west end: a channel from the plenum's top to 0.15 over the trough lip
    const gx = x - dx / 2 + t + F.gulletW
    box('eqFilterPaint', [0.012, WW_ELEV.TROUGH_LIP + 0.15 - F.plenumTop, id], [gx, (F.plenumTop + WW_ELEV.TROUGH_LIP + 0.15) / 2, z])
    box('eqFilterPaint', [F.gulletW, 0.012, id], [gx - F.gulletW / 2, F.sandTop, z])
    // the two washwater troughs along x, lip +5.6, 0.35 deep, from the gullet to the east wall
    for (const tz of [z - id / 6 - 0.1, z + id / 6 + 0.1]) {
      const tx0 = gx
      const tx1 = x + dx / 2 - t
      const tl = tx1 - tx0
      const tc = (tx0 + tx1) / 2
      const ty = WW_ELEV.TROUGH_LIP
      box('eqFilterPaint', [tl, F.troughDepth, 0.008], [tc, ty - F.troughDepth / 2, tz - F.troughW / 2])
      box('eqFilterPaint', [tl, F.troughDepth, 0.008], [tc, ty - F.troughDepth / 2, tz + F.troughW / 2])
      box('eqFilterPaint', [tl, 0.008, F.troughW], [tc, ty - F.troughDepth, tz])
      for (const s of [-1, 1]) box('eqStainless', [tl, 0.006, 0.02], [tc, ty, tz + s * (F.troughW / 2 + 0.006)])
    }
    // the air-scour header across the plenum's top, with its drop legs into the nozzle floor
    cyl('eqStainless', 0.05, iw - 0.1, [x, F.plenumTop + 0.06, z - 0.3], 'x', 16)
    for (let i = 0; i < 6; i++) cyl('eqStainless', 0.018, 0.05, [x - iw / 2 + 0.25 + (i * (iw - 0.5)) / 5, F.plenumTop + 0.03, z - 0.3], 'y', 10)
    // the internal overflow box at the back: crest +7.5, drained by the overflow nozzle
    const on = WW_NOZZLES[`${f}_OVERFLOW`]
    box('eqFilterPaint', [0.4, 0.3, 0.012], [on.at[0], WW_ELEV.FILTER_OVERFLOW - 0.15, z - dz / 2 + 0.25])
    box('eqFilterPaint', [0.4, 0.012, 0.25], [on.at[0], WW_ELEV.FILTER_OVERFLOW - 0.3, z - dz / 2 + 0.125])
    for (const n of ['AIR', 'BACKWASH', 'WASTE', 'OUTLET', 'DRAIN', 'INLET', 'OVERFLOW', 'DP_HI', 'DP_LO']) wwEqStub(g, put, WW_NOZZLES[`${f}_${n}`], WW_EQ_FILTER_STUB, 'eqFilterPaint')
    // the bearing beams it stands on, and the nameplate's white plate
    for (const s of [-1, 1]) box('eqSteelGrey', [dx + 0.1, 0.06, 0.15], [x, y0 + 0.03, z + s * (dz / 2 - 0.1)])
    box('eqWhite', [0.4, 0.11, 0.004], [x - 0.75, 7.4, zf + 0.002])
    // the bubbles on their three layers: a scatter of small white beads across the bed, each layer 0.3 m deep
    let seed = f === 'F201A' ? 11 : 29
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let L = 1; L <= WW_EQ_BUBBLE_LAYERS; L++) {
      const beads = []
      for (let i = 0; i < 60; i++) {
        const bx = (rnd() - 0.5) * (iw - F.gulletW - 0.1) + F.gulletW / 2
        const bz = (rnd() - 0.5) * (id - 0.1)
        const by = rnd() * 0.3
        const r = 0.012 + rnd() * 0.02
        beads.push(g.cylinder(r, r * 1.6, wwEqV8([bx, by, bz]), { segments: 8 }))
      }
      moving.push({ desc: g.merge(...beads), material: 'eqBubble', link: `${f}BubbleLayer${L}` })
    }
  }
}

/**
 * The filter top platform at +7.8 (§9.2): grating strips over the filter walls with open wells over each filter, its
 * legs to the roof, a guard rail round the edge and round each well; the stair from the roof walkway (two flights at
 * 38 degrees with a landing at +5.7, docs/wtp3/layout.md); and the stair from the floor to the roof with its landing.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawPlatformAndStairs(dd) {
  const { g, put, tread, box } = dd
  const P = WW_EQUIPMENT.FILTER_PLATFORM
  const [px0, px1, pz0, pz1] = P.box
  const y = P.y
  const deck = (xa, xb, za, zb) => tread(g.box(wwEqV8([xb - xa, 0.04, zb - za]), wwEqV8([(xa + xb) / 2, y - 0.02, (za + zb) / 2])))
  const A = WW_EQUIPMENT.F201A
  const Bf = WW_EQUIPMENT.F201B
  const wellZ0 = A.at[2] - A.dz / 2 + 0.3
  const wellZ1 = A.at[2] + A.dz / 2 - 0.3
  const wells = [A, Bf].map((f) => [f.at[0] - f.dx / 2 + 0.3, f.at[0] + f.dx / 2 - 0.3])
  // the strips: front, back, the west end, between the filters, the east end (the stair head)
  deck(px0, px1, wellZ1, pz1)
  deck(px0, px1, pz0, wellZ0)
  deck(px0, wells[0][0], wellZ0, wellZ1)
  deck(wells[0][1], wells[1][0], wellZ0, wellZ1)
  deck(wells[1][1], px1, wellZ0, wellZ1)
  // the deck's edge channels and the legs where it stands past the filters
  for (const zz of [pz0, pz1]) box('eqSteelGrey', [px1 - px0, 0.15, 0.06], [(px0 + px1) / 2, y - 0.1, zz])
  for (const xx of [px0, px1]) box('eqSteelGrey', [0.06, 0.15, pz1 - pz0], [xx, y - 0.1, (pz0 + pz1) / 2])
  for (const [lx, lz] of [[px0 + 0.05, pz0 + 0.05], [px0 + 0.05, pz1 - 0.05], [px1 - 0.05, pz0 + 0.05], [px1 - 0.05, pz1 - 0.05], [5.4, pz0 + 0.05]]) box('eqSteelGrey', [0.1, y - 3.6, 0.1], [lx, (y + 3.6) / 2, lz])
  // the guard rail round the platform, open at the stair head (x 4.96 ... 5.96 on the front edge), and round each well
  const sx0 = 4.96
  const sx1 = 5.96
  wwEqRail(g, put, [[sx0 - 0.05, pz1 - 0.04], [px0 + 0.04, pz1 - 0.04], [px0 + 0.04, pz0 + 0.04], [px1 - 0.04, pz0 + 0.04], [px1 - 0.04, pz1 - 0.04], [sx1 + 0.04, pz1 - 0.04]], y)
  for (const [wx0, wx1] of wells) wwEqRail(g, put, [[wx0, wellZ0], [wx1, wellZ0], [wx1, wellZ1], [wx0, wellZ1], [wx0, wellZ0]], y)
  // the stair from the roof walkway: flight 1 east along the roof's front strip, the landing at +5.7, flight 2 north
  // up to the platform's front edge
  const run = (5.7 - 3.6) / Math.tan((38 * WW_EQ_PI) / 180)
  const zc1 = -0.5
  const top = WW_EQUIPMENT.T301.top
  wwEqFlight(g, put, tread, [sx0 - run, top, zc1], [sx0, 5.7, zc1], 1.0)
  tread(g.box(wwEqV8([sx1 - sx0, 0.04, 1.0]), wwEqV8([(sx0 + sx1) / 2, 5.68, zc1])))
  box('eqSteelGrey', [sx1 - sx0 + 0.1, 0.15, 1.05], [(sx0 + sx1) / 2, 5.58, zc1])
  for (const [lx, lz] of [[sx0 + 0.05, zc1 + 0.45], [sx1 - 0.05, zc1 + 0.45], [sx1 - 0.05, zc1 - 0.45]]) box('eqSteelGrey', [0.08, 5.6 - top, 0.08], [lx, (5.6 + top) / 2, lz])
  wwEqRail(g, put, [[sx0, zc1 + 0.52], [sx1 + 0.04, zc1 + 0.52], [sx1 + 0.04, zc1 - 0.5]], 5.7)
  wwEqFlight(g, put, tread, [(sx0 + sx1) / 2, 5.7, zc1 - 0.5], [(sx0 + sx1) / 2, y, pz1], 1.0)
  // the stair from the floor to the roof (§9.2): one flight north at about 36 degrees, then a landing across the
  // trench to the roof walkway's east end
  const S = WW_EQUIPMENT.STAIR_TO_ROOF
  const [tx0, tx1, tz0, tz1] = S.box
  const tcx = (tx0 + tx1) / 2
  const trun = S.top / Math.tan((S.pitchDeg * WW_EQ_PI) / 180)
  wwEqFlight(g, put, tread, [tcx, 0, tz1], [tcx, S.top, tz1 - trun], S.width)
  const wk = WW_EQUIPMENT.ROOF_WALKWAY.box
  const lz0 = wk[2]
  const lz1 = tz1 - trun
  const lx0 = WW_EQUIPMENT.T301.box[1] + 0.05
  tread(g.box(wwEqV8([tx1 + 0.05 - lx0, 0.04, lz1 - lz0]), wwEqV8([(lx0 + tx1 + 0.05) / 2, S.top - 0.02, (lz0 + lz1) / 2])))
  box('eqSteelGrey', [tx1 + 0.05 - lx0, 0.15, 0.06], [(lx0 + tx1 + 0.05) / 2, S.top - 0.1, lz0])
  for (const [lx, lz] of [[tx1, lz0 + 0.05], [tx1, lz1 - 0.05], [7.25, lz0 + 0.05]]) box('eqSteelGrey', [0.1, S.top, 0.1], [lx, S.top / 2, lz])
  wwEqRail(g, put, [[lx0 + 0.05, lz0 + 0.04], [tx1 + 0.02, lz0 + 0.04], [tx1 + 0.02, lz1]], S.top)
  wwEqRail(g, put, [[lx0 + 0.05, lz1 - 0.04], [tx0 - 0.08, lz1 - 0.04]], S.top)
}

/**
 * B-204 in its acoustic hood: a painted sheet-steel enclosure on a base frame, louvred vents, a double door with
 * handles, the inlet filter-silencer on the west face, the cooling fan under a grille on the roof (its blades turn on
 * B204Hub), the discharge stub through the roof and the local control station. In: the drawing helpers. Out: nothing.
 */
function wwEqDrawBlower(dd) {
  const { g, box, bbox, cyl, moving } = dd
  const { x0, x1, z0, z1, h, fan } = WW_EQ_HOOD
  const xc = (x0 + x1) / 2
  const zc = (z0 + z1) / 2
  box('eqSteelGrey', [x1 - x0, 0.1, z1 - z0], [xc, 0.05, zc])
  bbox('eqHoodPaint', [x1 - x0, h - 0.1, z1 - z0], [xc, 0.1 + (h - 0.1) / 2, zc], 0.02)
  // the doors on the front, their handles and the louvres beside them
  for (const s of [-1, 1]) {
    box('eqHoodPaint', [0.6, 1.2, 0.012], [xc + s * 0.31 - 0.2, 0.75, z1 + 0.006])
    box('eqBlack', [0.03, 0.18, 0.03], [xc - 0.2 + s * 0.06, 0.85, z1 + 0.025])
  }
  for (let i = 0; i < 8; i++) box('eqSteelGrey', [0.4, 0.02, 0.025], [x1 - 0.3, 0.45 + i * 0.1, z1 + 0.012])
  for (let i = 0; i < 8; i++) box('eqSteelGrey', [0.025, 0.02, 0.6], [x1 + 0.012, 0.45 + i * 0.1, zc])
  // the inlet filter-silencer on the west face: a round canister with its rain hood, on a flange at B204_INLET
  const n = WW_NOZZLES.B204_INLET
  cyl('eqHoodPaint', 0.2, 0.08, [n.at[0] - 0.04, n.at[1], n.at[2]], 'x', 24)
  cyl('eqSteelGrey', 0.24, 0.42, [n.at[0] - 0.29, n.at[1], n.at[2]], 'x', 28)
  cyl('eqDark', 0.2, 0.02, [n.at[0] - 0.505, n.at[1], n.at[2]], 'x', 24)
  cyl('eqSteelGrey', 0.27, 0.02, [n.at[0] - 0.52, n.at[1], n.at[2]], 'x', 28)
  // the roof grille and the cooling fan under it (on the hub, turning)
  cyl('eqDark', 0.26, 0.02, [fan[0], h + 0.01, fan[2]], 'y', 28)
  for (let i = -2; i <= 2; i++) box('eqSteelGrey', [0.5, 0.012, 0.012], [fan[0], h + 0.025, fan[2] + i * 0.1])
  const blades = []
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * WW_EQ_PI) / 5
    blades.push(g.transform(g.box([0.2, 0.01, 0.07], [0.12, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
  }
  moving.push({ desc: g.merge(...blades, g.cylinder(0.04, 0.04, [0, 0, 0], { segments: 14 })), material: 'eqSteelGrey', link: 'B204Hub' })
  // the discharge stub through the roof
  const dn = WW_NOZZLES.B204_DISCHARGE
  cyl('eqHoodPaint', wwEqPipeR(dn.dn) + 0.003, dn.at[1] - h, [dn.at[0], (dn.at[1] + h) / 2, dn.at[2]], 'y', 20)
  box('eqWhite', [0.64, 0.08, 0.004], [xc, 1.35, z1 + 0.002])
  // the local control station by the hood's front-east corner
  const [sx, sz] = WW_EQ_B204_STATION
  box('eqGalv', [0.05, 1.12, 0.05], [sx, 0.56, sz - 0.05])
  bbox('eqWhite', [0.16, 0.24, 0.09], [sx, 1.15, sz], 0.008)
  cyl('eqRed', 0.016, 0.025, [sx, 1.1, sz + 0.05], 'z', 16)
  cyl('eqYellow', 0.03, 0.004, [sx, 1.1, sz + 0.046], 'z', 20)
}

/**
 * The hypochlorite area: the bund, T-401 (the downloaded HDPE tank, translucent, with the level column inside) on its
 * base, the suction lance's head, and P-401A/B's board on the bund's west wall with their shelves.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawHypochlorite(dd) {
  const { box, cyl } = dd
  const T = WW_EQUIPMENT.T401_BUND
  const [x, , z] = T.at
  wwEqBund(dd, x, z, T.bundDx, T.bundDz, 0.3, 0.12)
  cyl('eqHdpe', 0.43, WW_EQ_T401_BASE - 0.05, [x, (WW_EQ_T401_BASE + 0.05) / 2, z], 'y', 32)
  const o = WW_NOZZLES.T401_OUTLET
  cyl('eqBlack', 0.04, 0.03, [o.at[0], o.at[1] - 0.015, o.at[2]], 'y', 16)
  const fx = x - T.bundDx / 2 - 0.02
  wwEqDoserBoard(dd, fx, (WW_EQ_DOSERS.P401A.at[2] + WW_EQ_DOSERS.P401B.at[2]) / 2, -1, 2.0)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P401A)
  wwEqDoserShelf(dd, WW_EQ_DOSERS.P401B)
  box('eqWhite', [0.62, 0.075, 0.004], [x, 0.22, z + T.bundDz / 2 + 0.003])
}

/**
 * The actuated valves (WW_VALVES): a wafer butterfly body in blue epoxy, a stem and mounting bracket, a pneumatic
 * rack-and-pinion actuator with its end caps, the solenoid valve on its side, and the yellow and black position
 * indicator on top, which turns with <XV>Ind. A filter valve's actuator stands up; XV-101's too.
 * In: the drawing helpers. Out: nothing.
 */
function wwEqDrawValves(dd) {
  const { g, box, bbox, cyl, moving } = dd
  for (const [name, v] of Object.entries(WW_VALVES)) {
    const r = wwEqPipeR(v.dn)
    const axis = Math.abs(v.dir[0]) > 0.5 ? 'x' : Math.abs(v.dir[1]) > 0.5 ? 'y' : 'z'
    const [x, y, z] = v.at
    cyl('eqPumpBlue', r + 0.035, v.len, v.at, axis, 28)
    // two lugs at the top and bottom where the clamp bolts pass
    for (const s of [-1, 1]) box('eqPumpBlue', [axis === 'x' ? v.len : 0.05, 0.04, axis === 'z' ? v.len : 0.05], [x, y + s * (r + 0.05), z])
    const top = wwEqActuatorTop(v)
    cyl('eqStainless', 0.018, top[1] - 0.17 - (y + r + 0.06), [x, (top[1] - 0.17 + y + r + 0.06) / 2, z], 'y', 10)
    box('eqGalv', [0.1, 0.012, 0.1], [x, top[1] - 0.17, z])
    // the actuator: a body across the run, its end caps, the solenoid on the front
    const along = axis === 'x' ? [0.24, 0.1, 0.11] : [0.11, 0.1, 0.24]
    bbox('eqGalv', along, [x, top[1] - 0.11, z], 0.012)
    for (const s of [-1, 1]) box('eqBlack', axis === 'x' ? [0.015, 0.1, 0.11] : [0.11, 0.1, 0.015], axis === 'x' ? [x + s * 0.125, top[1] - 0.11, z] : [x, top[1] - 0.11, z + s * 0.125])
    bbox('eqBlack', [0.045, 0.06, 0.035], [x + 0.05, top[1] - 0.11, z + 0.075], 0.004)
    // the indicator on its frame: a black base and a yellow dome with a black stripe that shows the disc's position
    cyl('eqBlack', 0.05, 0.02, [x, top[1] - 0.05, z], 'y', 20)
    const dome = g.lathe([[0, 0], [0.045, 0], [0.045, 0.02], [0.03, 0.045], [0, 0.05]], { segments: 20 })
    moving.push({ desc: dome, material: 'eqYellow', link: `${name}Indicator` })
    moving.push({ desc: g.box([0.1, 0.012, 0.014], [0, 0.04, 0]), material: 'eqBlack', link: `${name}Indicator` })
  }
}

// ---- the drive -----------------------------------------------------------------------------------------------------

// The angles the drive integrates between steps (one placed part per script instance)
const wwEqAngle = {}
let wwEqBubblePhase = 0

/**
 * Wrap an angle to the revolute joints' -pi ... pi. In: rad. Out: rad. Example: wwEqWrap(4) is 4 - 2 pi.
 */
function wwEqWrap(a) {
  const t = 2 * WW_EQ_PI
  return a - t * Math.floor((a + WW_EQ_PI) / t)
}

/**
 * The joint value a vessel's level rig shows for the physics' level: the depth above the column's base, held to the
 * rig's range. In: the vessel's name (a WW_EQ_LEVELS key), the level in metres (view.levelsM). Out: metres.
 * Example: wwEqLevelJoint('F201A', 2.17) is 0.77 (the water 0.77 m over the sand).
 */
function wwEqLevelJoint(name, levelM) {
  const L = WW_EQ_LEVELS[name]
  const v = (Number.isFinite(levelM) ? levelM : 0) - L.from
  return Math.max(0, Math.min(L.spec.height, v))
}

/**
 * Move the equipment to follow the plant: water columns, impellers and couplings, the flocculator reel, the valve
 * indicators, the air-scour bubbles and the wash's churned surface, and the run lamps.
 * In: ctx, the part's step context (ctx.dt, ctx.setJoint, ctx.setEmissive); view, the physics' view of this step
 * (§11.4: levelsM, speeds, valves, running, airScour, backwashing). Out: nothing.
 * Example: wwDriveEquipment(ctx, view) once per step, after the physics.
 */
function wwDriveEquipment(ctx, view) {
  const dt = Number.isFinite(ctx.dt) ? ctx.dt : 0
  const levels = view.levelsM ?? {}
  for (const name of Object.keys(WW_EQ_LEVELS)) ctx.setJoint(`${name}Level`, wwEqLevelJoint(name, levels[name]))
  ctx.setJoint('T301Level', Math.max(0, Math.min(WW_ELEV.T301_OVERFLOW + 0.05, Number(levels.T301) || 0)))
  const speeds = view.speeds ?? {}
  const running = view.running ?? {}
  for (const m of WW_EQ_MACHINES) {
    const s = Math.max(0, Number(speeds[m]) || 0)
    const rate = m === 'M103' ? (WW_EQ_REEL_RPM / 60) * 2 * WW_EQ_PI : WW_EQ_SHOWN_REV_S * 2 * WW_EQ_PI
    wwEqAngle[m] = wwEqWrap((wwEqAngle[m] ?? 0) + s * rate * dt)
    ctx.setJoint(m === 'M103' ? 'M103Reel' : `${m}Impeller`, wwEqAngle[m])
    ctx.setEmissive(`${m}Run`, running[m] === true)
  }
  const valves = view.valves ?? {}
  for (const v of Object.keys(WW_VALVES)) ctx.setJoint(`${v}Ind`, Math.max(0, Math.min(1, Number(valves[v]) || 0)) * (WW_EQ_PI / 2))
  // the air scour: three bead layers rising through the water over the sand in turn; parked in the sand when off.
  // A wash churns the surface: the foam layer lights and bobs on the water.
  wwEqBubblePhase = (wwEqBubblePhase + dt / WW_EQ_BUBBLE_RISE_S) % 1
  for (const f of ['F201A', 'F201B']) {
    const depth = wwEqLevelJoint(f, levels[f])
    const scour = Math.max(0, Number(view.airScour?.[f]) || 0)
    const wash = Math.max(0, Number(view.backwashing?.[f]) || 0)
    for (let i = 1; i <= WW_EQ_BUBBLE_LAYERS; i++) {
      const p = (wwEqBubblePhase + (i - 1) / WW_EQ_BUBBLE_LAYERS) % 1
      ctx.setJoint(`${f}Bubbles${i}`, scour > 0.05 && depth > 0.35 ? 0.1 + p * (depth - 0.3) : 0)
    }
    const churn = scour > 0.05 || wash > 0.05
    const bob = churn ? 0.015 * Math.sin(wwEqBubblePhase * 2 * WW_EQ_PI * 3) : 0
    ctx.setJoint(`${f}Foam`, Math.max(0, depth + bob))
    ctx.setEmissive(`${f}Foam`, churn)
  }
}

// ---- from ../_shared/wwInstruments.js ----
/** The instruments' own params (display options), spread into ww.plant's params. */
const WW_INSTRUMENT_PARAMS = {}

/** The instruments' downloaded models and textures (manifest `assets`). */

/** The materials the instruments draw in (manifest `materials`). */

/** The names of the instruments' joints (needles, valve indicators), which the driver sets in ctx.joints. */
const WW_INSTRUMENT_JOINTS = []

/** The names of the instruments' lamps (switch LEDs), which the driver sets in ctx.lamps. */
const WW_INSTRUMENT_LAMPS = []

/**
 * The instruments' rig.
 * In: nothing. Out: { links, joints }: the rig links and the joint definitions named in WW_INSTRUMENT_JOINTS.
 * Example: rig() { return { links: [..., ...wwInstrumentRig().links], ... } } in ww.plant/part.js.
 */

/**
 * The instruments' drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwInstrumentGeometry(g)] } in ww.plant/part.js.
 */
function wwInstrumentGeometry(g) {
  return []
}

/**
 * The instruments' driver: needles, indicators, LEDs and tag bubbles.
 * In: site, the layout the instruments seat by ({ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES } from wwLayout.js).
 * Out: { drive(ctx, tx, view) }, called once per step with tx, each §6.2 bare tag's reported value (what the PLC sees,
 * before test faults), and view, the physics' view of the step (§11.4).
 * Example: instruments ??= wwCreateInstrumentDriver(site); instruments.drive(ctx, tx, view)
 */
function wwCreateInstrumentDriver(site) {
  return { drive(ctx, tx, view) {} }
}

// ---- from ../_shared/wwPiping.js ----
/**
 * The pipework's rig links (solid to the walking pilot).
 * In: nothing. Out: { links }.
 * Example: rig() { return { links: [..., ...wwPipingRig().links], ... } } in ww.plant/part.js.
 */

/**
 * The pipework's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwPipingGeometry(g)] } in ww.plant/part.js.
 */
function wwPipingGeometry(g) {
  return []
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
