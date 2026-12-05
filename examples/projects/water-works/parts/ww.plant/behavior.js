// WTP-3 water treatment works: the one part that owns the works' coupled physics (docs/wtp3/contract.md §1, §4,
// §11). It reads the three PLCs' command tags and the SIM_ tags, steps the physics, and writes what each transmitter
// reports, its quality bit, every switch and feedback, and the TRUTH_ labels. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.plant --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's.
//
// The part only composes modules (§11.4): the physics (wwPhysics.js), the visuals (wwEquipment.js), the piping
// (wwPiping.js) and the instruments (wwInstruments.js). docs/wtp3/physics.md documents the physics.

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

// ---- from ../../../water-treatment/parts/_shared/wtpPhysics.js ----
const WTP = {
  // --- water and site ---
  // density at about 28 °C (kg/m3) and gravity; BAR_PER_M is rho * g / 1e5
  RHO: 996,
  G: 9.81,
  BAR_PER_M: (996 * 9.81) / 1e5,
  ATM_KPA: 101.325,

  // --- tanks ---
  // T-101 raw tank: a vertical cylinder with an overflow weir at the rim
  T101_AREA_M2: 1.0,
  T101_HEIGHT_M: 2.0,
  // T-301 clear-well: 45 m3, six hours of demand. It must absorb one backwash (about 3.4 m3 at 40 m/h for 8 min),
  // the demand while P-101 is stopped, and the filter-to-waste step, inside the 45-75 % band (MWH ch. 11 sizes a
  // clear-well for backwash volume plus equalisation).
  T301_AREA_M2: 18,
  T301_HEIGHT_M: 4.0,
  // T-302 hypochlorite day tank
  T302_VOLUME_L: 200,
  // the LSHH switches trip at this fraction of the true level, independent of the level transmitters
  LSHH_AT: 0.95,

  // raw inflow through XV-101 and the demand from T-301: a mean in l/min with a slow daily swing. The demand mean is
  // SKAB's normal flow (125.2 l/min), so P-101's mean flow is the SKAB operating point.
  RAW_INFLOW_LPM: 220,
  RAW_INFLOW_SWING: 0.1,
  DEMAND_LPM: 125,
  DEMAND_SWING: 0.04,
  DAY_S: 86400,
  // seconds for a valve to stroke fully open or shut
  VALVE_STROKE_S: 4,
  // a limit switch reads true past this fraction of travel (open) or below its complement (closed)
  LIMIT_SWITCH_AT: 0.98,

  // --- P-101 hydraulics ---
  // pump curve at speed s (fraction of full speed, 2900 rpm, 50 Hz): H = H0 s^2 - KP Q^2 (bar, Q in l/min), the
  // affinity laws (Karassik, Pump Handbook, 4th ed., §2.1). Sized for P1: at full speed and the terminal filter
  // dP it gives about 1.3 x (peak demand + mean backwash draw); shut-off over duty is about 1.25 (typical 1.1-1.3).
  P101_H0_BAR: 1.95,
  P101_KP: 1.05e-5,
  P101_RPM_FULL: 2900,
  // elevations (m): the pump eye sits this far below T-101's floor (flooded suction), and T-301's inlet, which
  // discharges freely above its overflow, this far above the pump eye
  SUCTION_Z0_M: 0.05,
  T301_INLET_Z_M: 4.2,
  // losses in bar per (l/min)^2. Suction: DN50 at 1.06 m/s, K = 2.2 for entrance, elbow, valve and 3 m of pipe
  // (Crane TP-410); the clean basket strainer adds K = 1 and grows as 1 / open-area^2 as it clogs (Idelchik ch. 8).
  K_SUCT_LINE: 7.9e-7,
  K_STRAINER_CLEAN: 3.6e-7,
  STRAINER_BLOCK: 0.985,
  // discharge pipework from the pump to T-301 or the drain: DN40, about 0.12 bar at 125 l/min
  K_DOWN: 7.7e-6,
  // XV-201 and XV-202 each add K_V * (1 / pos^2 - 1) as they close; at pos 0 the branch passes nothing
  XV_K: 2.0e-6,
  // the VFD ramps 0 to full speed in 10 s (pump drives use 5-20 s)
  VFD_RAMP_PER_S: 0.1,

  // --- NPSH, cavitation and air entrainment ---
  // NPSHr = s^2 (A + B (Q/s)^2), about 1.4 m at duty: a small end-suction pump at 2900 rpm needs 1-2.5 m
  // (HI 9.6.1, which defines NPSHr at a 3 % head drop)
  NPSHR_A_M: 0.8,
  NPSHR_B: 4.7e-5,
  // cavitation intensity: 0 above an incipient margin of CAV_ONSET_M, 1 at CAV_FULL_M. The head falls by
  // CAV_HEAD_CUT * cav^1.5, which is 3 % at a zero margin (the NPSHr definition) and 15 % fully developed.
  CAV_ONSET_M: 0.5,
  CAV_FULL_M: -1.0,
  CAV_HEAD_CUT: 0.15,
  CAV_TAU_S: 10,
  // cavitation vibration: a broadband rise and random bursts at the transitions (SKAB: +6 %, bursts of 2-4 std)
  CAV_VIB_RISE: 0.15,
  CAV_BURST_PER_S: 2,
  CAV_BURST_G: 0.015,
  CAV_BURST_TAU_S: 1.0,
  // minimum submergence S = D (1 + 2.3 Fr), Fr = v / sqrt(g D) (ANSI/HI 9.8). Below it the outlet vortex draws
  // air: the air fraction grows to 1 at an empty tank and responds within AIR_TAU_S.
  SUCTION_D_M: 0.08,
  AIR_TAU_S: 3,
  // a centrifugal pump loses its prime once the gas it draws passes about 10-15 % by volume (Karassik §2.3, gas
  // handling); here at AIR_LOCK of the entrainment scale. It then runs dry until it is stopped with its suction
  // submerged, when the flooded suction primes it again.
  AIR_LOCK: 0.3,

  // --- P-101 motor (motor side of the VFD) ---
  // a 1.5 kW, 230 V delta, 2-pole motor, sized for the pump's full-speed, clean-bed load. V/f: the drive's output
  // voltage is V_N * s. The current is sqrt(I_act^2 + I_MAG^2), with I_act = P_el / (sqrt3 V) and a magnetising
  // floor of 30 % of the 5.5 A rating (IEC 60034-1; Chapman, Electric Machinery Fundamentals, ch. 6). The power
  // factor is I_act / I, about 0.73 at the normal point, where the motor runs at about a third of its rating.
  MOTOR_V_N: 228.6,
  MOTOR_I_RATED: 5.5,
  MOTOR_I_MAG: 1.65,
  // motor losses: core, friction and fan NOLOAD_W * s plus copper K_CU * I^2 (about 150 W at rating)
  MOTOR_NOLOAD_W: 120,
  MOTOR_K_CU: 5,
  // pump shaft power P = s^3 P_SH0 + s^2 C_SH Q (W, Q in l/min): rises with flow at a fixed speed, as a radial
  // pump's does (Karassik §2.1; HI 1.3). The shut-off power is 35 % of the full-speed duty power (190 l/min), and the
  // pair is scaled so the normal point draws SKAB's 2.40 A; the pump's efficiency is then about 40 %, usual for a
  // pump this small (Europump, ecodesign minimum efficiency index).
  PUMP_P_SH0: 394,
  PUMP_C_SH: 3.85,
  // thermal first-order model of the TEFC motor body: steady rise = R(s) * heat with R(s) = R0 / (FAN_MIN +
  // (1 - FAN_MIN) s), as its shaft fan slows (Boglietti et al., IEEE Trans. Ind. Electron. 56, 2009), and a time
  // constant of C R(s), about 50 min at the normal point. R0 puts the normal point at SKAB's 89.5 °C body temperature.
  MOTOR_R0_K_PER_W: 0.452,
  MOTOR_FAN_MIN: 0.3,
  MOTOR_C_J_PER_K: 5000,
  AMBIENT_C: 25,
  // dry running: the seal faces and casing run without water and their heat reaches the motor body
  DRY_HEAT_W: 220,
  // supply voltage: a slow wander (EN 50160 judges 10-minute means), which the drive's output follows and the
  // current moves against at constant power
  SUPPLY_SIGMA: 0.012,
  SUPPLY_TAU_S: 600,

  // the speed and flow of the normal point: the PI loop's output at 125 l/min, mid filter run
  S_NOM: 0.699,

  // --- vibration ---
  // healthy broadband acceleration RMS (g): each run draws its own level at S_NOM in SKAB's run-to-run range; it
  // scales with (BASE_IDLE + (1 - BASE_IDLE) (s / S_NOM)^2). It is mostly high-frequency content, so its velocity
  // is small: VEL_BASE_HZ sets the frequency it is integrated at (about 1.1 mm/s, ISO 10816-1 class I zone B).
  VIB_BASE_MIN_G: 0.212,
  VIB_BASE_MAX_G: 0.248,
  VIB_BASE_IDLE: 0.4,
  VIB_STOPPED_G: 0.01,
  VEL_BASE_HZ: 300,
  VEL_STOPPED_MM_S: 0.05,
  // a 1 s RMS of broadband vibration scatters by about 1 / sqrt(2 B T): 2 %, wandering with SKAB's 14 s
  VIB_EST_SIGMA: 0.021,
  VIB_EST_TAU_S: 14,
  // bearing defect: high-frequency impacts, BEARING_G * wear^1.5 at S_NOM, growing with speed and beating slowly;
  // a current rise of a few % past CURRENT_ONSET, friction heat past HEAT_ONSET
  BEARING_G: 0.5,
  BEARING_HZ: 1500,
  BEARING_MOD: 0.15,
  BEARING_MOD_HZ: 0.07,
  BEARING_CURRENT: 0.05,
  BEARING_CURRENT_ONSET: 0.3,
  BEARING_HEAT_W: 60,
  BEARING_HEAT_ONSET: 0.5,
  // imbalance: 1x running speed. The force m e w^2 goes as s^2, and below the first critical speed the response
  // acceleration as s^4 and the velocity as s^3 (Thomson, Theory of Vibration, ch. 3). IMBALANCE_G is the
  // acceleration at S_NOM for imbalance 1, SKAB's plateau of about 3x baseline.
  IMBALANCE_G: 0.6,
  IMBALANCE_EXP: 4,
  // cavitation and dry running are broadband
  CAV_HZ: 1000,
  DRY_G: 0.25,
  DRY_HZ: 200,

  // --- F-201 pressure sand filter ---
  // a 0.9 m vessel (0.636 m2), 0.7 m of 0.55 mm sand, porosity 0.42, sphericity 0.8, particle density 2650
  FILTER_AREA_M2: 0.636,
  SAND_D_M: 0.00055,
  SAND_EPS: 0.42,
  SAND_PSI: 0.8,
  SAND_DEPTH_M: 0.7,
  SAND_RHO: 2650,
  // underdrain nozzles and the vessel's pipework: about 0.02 bar at 125 l/min, in Q^2
  FILTER_NOZZLE_K: 1.28e-6,
  // deposit: the media term grows as (1 + BETA * sigma_eff), sigma in g/m2 (Ives' linear head-loss growth at a
  // constant rate; MWH ch. 11). BETA gives runs of about 36 h at 5 NTU to the 0.6 bar trigger.
  FILTER_BETA: 2.2e-3,
  // suspended solids per NTU (mg/L per NTU; 1-2 for coagulated surface water, MWH ch. 9)
  TSS_PER_NTU: 1.5,
  // fouling makes each gram cost more head (FOULING_GAIN) and leaves FOULING_IRR of what a backwash lifts as an
  // irrecoverable residual (mudballs)
  FOULING_GAIN: 1.0,
  FOULING_IRR: 0.05,
  // removal: with in-line coagulation a ripe bed passes 1.5 %, so 15 NTU raw gives about 0.22 NTU (well-run
  // direct filtration reaches 0.1-0.25 NTU; AWWA Partnership for Safe Water; Edzwald, Water Quality and Treatment,
  // 6th ed., ch. 9). Past BREAK_SIGMA the bed breaks through.
  FILTER_PASS_CLEAN: 0.015,
  BREAK_SIGMA: 5000,
  BREAK_GAIN: 0.5,
  // ripening after a backwash: the washwater left in the bed and underdrain adds RIPEN_NTU, decaying with
  // RIPEN_TAU_S (ripening takes 15-60 min and peaks at about 0.5-1 NTU; Amirtharajah, JAWWA 80(12), 1988). It does not
  // scale with the raw water, since it is the backwash remnant.
  RIPEN_NTU: 0.6,
  RIPEN_TAU_S: 900,
  RAW_TURBIDITY_NTU: 5,
  // backwash: 40 m/h (20-30 % bed expansion for 0.55 mm sand; Kawamura; MWH ch. 11). The bed lifts its
  // deposit with time constant BACKWASH_TAU_S (98 % in 8 min).
  BACKWASH_RATE_M_H: 40,
  BACKWASH_TAU_S: 120,
  // P-202 spins up in 5 s
  P202_RAMP_PER_S: 0.2,

  // --- chlorine and pH ---
  // hypochlorite strength (mg/L as Cl2) and P-302's delivery at 100 % (l/min)
  HYPO_MG_PER_L: 10000,
  P302_MAX_LPM: 0.1,
  // bulk decay k(T) = K20 * THETA^(T - 20), per hour (Arrhenius form; AWWA, Water Chlorination Manual M20)
  CL_K20_PER_H: 0.15,
  CL_THETA: 1.08,
  // instant demand the filtered water brings in: a base plus a share per NTU (organics on the particles)
  CL_DEMAND_BASE: 0.1,
  CL_DEMAND_PER_NTU: 0.3,
  // the sample line's dead time and the amperometric analyser's own lag (s)
  CL_DEAD_S: 60,
  CL_ANALYSER_TAU_S: 30,
  // carbonate system (Stumm and Morgan, Aquatic Chemistry, ch. 4): raw pH, alkalinity (mg/L as CaCO3), and the
  // 25 °C constants. NaOCl adds one equivalent of base per mole of Cl2 dosed.
  PH_RAW: 7.2,
  ALKALINITY_MG: 50,
  PK1: 6.35,
  PK2: 10.33,
  PKW: 14.0,
  PH_ANALYSER_TAU_S: 30,
  // the turbidimeter's flow cell lag (s)
  NTU_ANALYSER_TAU_S: 30,

  // --- water temperature (SKAB thermocouple 28.5 °C), with a daily swing ---
  RAW_TEMP_C: 28.5,
  RAW_TEMP_SWING_C: 0.5,

  // --- instruments ---
  // NAMUR NE43: a transmitter's signal saturates at 3.8 mA (-1.25 % of span) and 20.5 mA (+103.1 %)
  SPANS: {
    LT101: [0, 100], FT101: [0, 250], PT101: [0, 3], TT101: [0, 50], P101_VIB: [0, 2], P101_VIB_VEL: [0, 50],
    P101_CUR: [0, 5], P101_VOLT: [0, 300], P101_TMOT: [0, 150], DPT201: [0, 1.5], AIT201: [0, 20], LT301: [0, 100],
    AIT301: [0, 5], AIT302: [0, 14], LT302: [0, 100],
  },
  // a magmeter in two-phase flow reads low by this share of the gas or vapour fraction (SKAB's cavitation shows FT101
  // at about 20 % while its current dips 4 %)
  FT_TWO_PHASE: 0.8,
  // industrial profile: datasheet figures. ACC is each instrument's accuracy (a fixed calibration error drawn
  // within half of it per run), NOISE its repeatability (white, per reading). Absolute units unless REL.
  IND: {
    ACC: { level: 0.25, pressure: 0.0075, flowRel: 0.01, temp: 0.2, curRel: 0.01, voltRel: 0.01, tmot: 0.5, dp: 0.00375, ntuRel: 0.02, cl: 0.02, ph: 0.02 },
    NOISE: { level: 0.03, pressure: 0.002, flowRel: 0.003, temp: 0.03, curRel: 0.003, voltRel: 0.002, tmot: 0.05, dp: 0.001, ntu: 0.003, cl: 0.005, ph: 0.005 },
  },
  // skab profile: SKAB's channel artefacts (docs/wtp/skab-calibration.md). PT101 carries a zero error and coarse
  // steps, the current and voltage white noise, and flow, motor and water temperature their slow wanders.
  SKAB: {
    PT101_OFFSET_BAR: -0.79,
    PT101_STEP_BAR: 0.328,
    PT101_SIGMA: 0.22,
    CUR_REL: 0.2,
    VOLT_SIGMA: 10.9,
    WANDER: { flow: { sigma: 1.0, tau: 20 }, tmot: { sigma: 0.65, tau: 30 }, temp: { sigma: 0.75, tau: 150 } },
  },
}

/**
 * One standard normal draw from a uniform rng (Box-Muller).
 * In: rng, a function giving uniform numbers in [0, 1). Out: a number with mean 0 and standard deviation 1.
 * Used for every noise term, with the part's seeded ctx.rng, so the noise repeats run to run.
 */
function gauss(rng) {
  const u = Math.max(rng(), 1e-12)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/**
 * A seeded uniform generator (mulberry32).
 * In: an integer seed. Out: a function giving numbers in [0, 1). The part makes two from its seed param, one for
 * the physics and one for the instruments, so the instrument profile never changes the water.
 * Example: seededRng(4)() gives the same first number on every run.
 */
function seededRng(seed) {
  let a = (Math.floor(seed) >>> 0) ^ 0x9e3779b9
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Hold x inside [lo, hi].
 * In: x, lo, hi. Out: the clamped number. Example: wtpClamp(1.2, 0, 1) is 1, a speed setpoint past 100 %.
 */
function wtpClamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x
}

/**
 * One step of an Ornstein-Uhlenbeck process, discretised exactly.
 * In: the value now, { sigma, tau }, dt, rng. Out: the value after dt. Its long-run std is sigma, and samples tau
 * apart correlate at about 0.37, whatever dt is (Gillespie, Phys. Rev. E 54, 2084, 1996).
 * Used for the supply voltage, the vibration RMS scatter and the skab profile's wanders.
 */
function wander(x, spec, dt, rng) {
  const a = Math.exp(-dt / spec.tau)
  return x * a + spec.sigma * Math.sqrt(1 - a * a) * gauss(rng)
}

/**
 * A slow daily swing about 1.
 * In: t (s), the period (s), the swing (fraction), a phase (rad). Out: 1 + swing * sin(2 pi t / period + phase).
 * Used for the raw inflow, the demand and the water temperature, so a day of running shows the normal process change.
 */

/**
 * Move a value toward a target at no more than rate * dt.
 * In: the value, the target, the rate per second, dt. Out: the new value. Used for valve strokes and the VFD ramps.
 */
function slew(value, target, rate, dt) {
  const step = rate * dt
  if (target > value) return Math.min(target, value + step)
  return Math.max(target, value - step)
}

/**
 * A first-order lag step, discretised exactly (zero-order hold on the target).
 * In: the value now, the target, the time constant (s), dt. Out: the value after dt. Used for the analysers, the
 * cavitation and air states, and the motor's thermal mass; the result does not depend on dt for a held target.
 */
function lag(value, target, tau, dt) {
  return value + (target - value) * (1 - Math.exp(-dt / tau))
}

/**
 * Dynamic viscosity of water.
 * In: T (°C). Out: Pa s. Vogel's equation, mu = A 10^(B / (T + 273.15 - C)) with A = 2.414e-5 Pa s, B = 247.8 K,
 * C = 140 K (within 2.5 % from 0 to 370 °C; CRC Handbook of Chemistry and Physics). Example: waterViscosity(20) is
 * 1.002e-3 and waterViscosity(10) / waterViscosity(30) is about 1.64. Used for the filter's laminar head loss.
 */
function waterViscosity(tC) {
  return 2.414e-5 * Math.pow(10, 247.8 / (tC + 273.15 - 140))
}

/**
 * Vapour pressure of water.
 * In: T (°C, 1-100). Out: kPa. Antoine's equation, log10(p / mmHg) = 8.07131 - 1730.63 / (233.426 + T)
 * (within 0.5 % of the IAPWS steam tables over 1-100 °C). Example: vapourPressureKpa(20) is about 2.34 and
 * vapourPressureKpa(28.5) about 3.9. Used for NPSHa.
 */
function vapourPressureKpa(tC) {
  return (Math.pow(10, 8.07131 - 1730.63 / (233.426 + tC)) * 101.325) / 760
}

/**
 * F-201's clean-media laminar coefficient at 20 °C.
 * In: nothing. Out: bar per l/min of head loss across the clean sand at 20 °C. Carman-Kozeny,
 * h / L = 180 mu (1 - eps)^2 v / (rho g eps^3 (psi d)^2) (MWH, Water Treatment: Principles and Design, eq. 11-7).
 * Example: filterMediaA20() * 125 is about 0.1 bar. Used by filterDp, scaled by mu(T) / mu(20) and the deposit.
 */

/**
 * The deposit as the head loss sees it.
 * In: sigma (recoverable deposit, g/m2), sigmaIrr (irrecoverable residual, g/m2), fouling (0..1). Out: g/m2.
 * Fouled media (mudballs, cracks) cost more head per gram. Used by filterDp and the breakthrough.
 */

/**
 * F-201's head-loss law split into its two terms.
 * In: sigmaEff (g/m2), water temperature (°C). Out: { a, b } with dP = a Q + b Q^2 (bar, Q in l/min). The media term
 * a is laminar (Carman-Kozeny, mu(T)) and grows with the deposit (Ives); the nozzles and pipework are b Q^2.
 * Example: at sigma 0 and 20 °C, a * 125 is about 0.1 bar and b * 125^2 about 0.02. Used by the operating point.
 */

/**
 * F-201's differential pressure.
 * In: flow (l/min), sigmaEff (g/m2), water temperature (°C). Out: bar. Example: filterDp(125, 0, 28.5) is about
 * 0.1 bar (a clean bed); filterDp(62.5, s, T) / filterDp(125, s, T) lies between 0.4 and 0.5, mostly laminar.
 */

/**
 * The fluidised bed's pressure drop during a backwash.
 * In: nothing. Out: bar. dP = (rho_s - rho) (1 - eps) g L, the bed's buoyant weight per area, constant once the
 * bed is fluidised (Kunii and Levenspiel, Fluidization Engineering, ch. 3). About 0.066 bar for this bed.
 * Used for DPT201 during a backwash, where the flow runs upward and the reading's sign reverses.
 */

/**
 * The backwash flow at the default rate.
 * In: the rate (m/h, default BACKWASH_RATE_M_H). Out: l/min through F-201. Example: 40 m/h is about 424 l/min.
 */

/**
 * The resistance of a discharge branch through a valve.
 * In: the valve position (0..1). Out: K in bar per (l/min)^2 for the pipe and the valve, Infinity when shut.
 * Used to combine XV-201 (to T-301) and XV-202 (to drain), which leave F-201 at the same elevation.
 */

/**
 * The suction strainer's loss coefficient.
 * In: clog (0 clean .. 1 blocked). Out: bar per (l/min)^2. A screen's loss grows as 1 / (open area)^2 (Idelchik,
 * Handbook of Hydraulic Resistance, ch. 8). Used in the suction line, where it lowers NPSHa.
 */

/**
 * Minimum submergence over P-101's suction outlet.
 * In: flow (l/min). Out: metres of water. ANSI/HI 9.8: S = D (1 + 2.3 Fr), Fr = v / sqrt(g D). Example: at 125 l/min
 * through DN50 it is about 0.22 m. Below it the vortex draws air (airEntrainment).
 */

/**
 * The air fraction P-101 draws at a level.
 * In: levelM (T-101's depth over its outlet), flow (l/min). Out: 0 (none) .. 1 (the tank is dry).
 * It rises linearly from 0 at the minimum submergence to 1 at an empty tank. Used to cut the head and the power.
 */

/**
 * Net positive suction head available.
 * In: levelM (m over T-101's outlet), flow (l/min), water temperature (°C), strainer clog (0..1). Out: metres.
 * NPSHa = (p_atm - p_v(T)) / (rho g) + level + z0 - suction losses (HI 9.6.1). Example: 1 m of water at 125 l/min
 * and 28.5 °C gives about 10.8 m.
 */

/**
 * Net positive suction head required.
 * In: flow (l/min), speed (fraction). Out: metres. NPSHr = s^2 (A + B (Q/s)^2), scaled by the affinity laws (HI 9.6.1).
 * Example: at full speed and 175 l/min it is about 2.2 m.
 */

/**
 * How hard the pump would cavitate at an NPSH margin, once developed.
 * In: margin (m, NPSHa - NPSHr). Out: 0 (none) to 1 (full). stepPlant lags it by CAV_TAU_S.
 */

/**
 * The head lost to cavitation and air.
 * In: cav (0..1), air (0..1). Out: the fraction of the pump's head left. Cavitation cuts CAV_HEAD_CUT cav^1.5 (3 % at
 * NPSHr, HI 9.6.1); air cuts in proportion, to nothing at a dry pump.
 */
function headFactor(cav, air) {
  return (1 - WTP.CAV_HEAD_CUT * Math.pow(wtpClamp(cav, 0, 1), 1.5)) * (1 - wtpClamp(air, 0, 1))
}

/**
 * P-101's operating point: where its curve, cut by cavitation and air, meets the system.
 * In: { speed, levelM, sigmaEff, tempC, strainer, xv201, xv202, cav, air }. Out: { flow, head, discharge, suction,
 * toWaste, kDown } with flow in l/min and pressures in bar gauge at the pump. The system is the static lift to T-301's
 * free inlet, the suction line and strainer, F-201 (a Q + b Q^2) and the two outlet branches in parallel. Solved in
 * closed form: (K + f KP) Q^2 + a Q + (Hst - f H0 s^2) = 0, f the head factor. With both outlets shut the pump runs
 * dead-headed at f H0 s^2. Example: at S_NOM, 1.2 m in T-101 and a mid-run bed it gives about 125 l/min.
 */

/**
 * P-101's shaft power.
 * In: speed (fraction), flow (l/min), air (0..1). Out: W. P = (1 - air) (s^3 P_SH0 + s^2 C_SH Q): it rises with flow at
 * a fixed speed (a radial pump, Karassik §2.1) and follows the affinity laws; air lightens the fluid toward a no-load
 * pump. Example: at S_NOM and 125 l/min about 370 W.
 */

/**
 * P-101's motor-side electrical values.
 * In: speed (fraction), running, shaft power (W), bearing (0..1), supply (the supply voltage factor, about 1).
 * Out: { voltage (V), current (A), powerW (P_el), pf, lossW (heat in the motor body) }. V = V_N s supply (V/f);
 * P_el = P_shaft + NOLOAD_W s + K_CU I^2 with I^2 = I_act^2 + I_MAG^2 and I_act = P_el / (sqrt3 V), solved in
 * closed form. So sqrt3 V I pf = P_el exactly (IEC 60034-1; Chapman ch. 6). Example: the normal point draws 2.4 A.
 */

/**
 * The motor body's thermal resistance at a speed.
 * In: speed (fraction, 0 when stopped). Out: K/W. The shaft fan's cooling falls with speed to natural convection.
 */

/**
 * One step of the motor body's thermal first-order model, discretised exactly.
 * In: the temperature now (°C), ambient (°C), the heat (W), the speed (fraction), dt (s). Out: the temperature
 * after dt. Steady state is ambient + R(s) * heat, reached with time constant C R(s), so a stopped motor cools
 * slowly (a lumped TEFC body).
 */

/**
 * P-101's vibration: acceleration and velocity RMS before the RMS estimate's scatter.
 * In: speed (fraction), running, the run's healthy baseline at S_NOM (g), bearing and imbalance (0..1), cav (0..1),
 * air (0..1), burst (g), t (s). Out: { accG, velMmS }. Independent sources add as powers. Each source's velocity is
 * its acceleration over 2 pi f at its own frequency: imbalance at 1x running speed, the rest broadband or high.
 * Imbalance goes as s^4 in acceleration and s^3 in velocity (Thomson ch. 3); bearing content grows with the defect
 * and with speed; cavitation and dry running add broadband content (ISO 10816-1 trends the velocity).
 * Example: healthy at S_NOM it is the baseline, about 1.1 mm/s; imbalance 1 gives about 3x the acceleration.
 */

/**
 * The share of raw turbidity F-201 passes.
 * In: sigmaEff (g/m2). Out: 0..1. With in-line coagulation a ripe bed passes FILTER_PASS_CLEAN; past BREAK_SIGMA
 * the bed breaks through. Example: a clean ripe bed passes 1.5 %, so 5 NTU raw gives 0.075 NTU.
 */

/**
 * The filtered water's turbidity.
 * In: raw turbidity (NTU), sigmaEff (g/m2), ripening (0..1, 1 just after a backwash). Out: NTU after F-201: the
 * share the bed passes plus the ripening remnant. Example: right after a backwash at 5 NTU raw, about 0.68 NTU.
 */

/**
 * One step of F-201's deposit.
 * In: { sigma, sigmaIrr } (g/m2), flow filtered (l/min), raw turbidity (NTU), pass (0..1), fouling (0..1),
 * backwashing, dt. Out: { sigma, sigmaIrr, capturedG, liftedG } after dt. Filtering captures Q C (1 - pass), with
 * C = TSS_PER_NTU NTU (mg/L), spread over the bed area. A backwash lifts the recoverable deposit with time constant
 * BACKWASH_TAU_S, and fouling keeps FOULING_IRR * fouling of what it lifts as an irrecoverable residual.
 * Example: 125 l/min of 5 NTU captures about 55 g/h, 86 g/m2 an hour.
 */

/**
 * One step of a tank's volume balance with an overflow weir.
 * In: volume (L), inflow and outflow (l/min), the capacity (L), dt. Out: { volume, outflow, overflow } (l/min). The
 * outflow is cut to what the tank holds; anything over the capacity leaves over the weir as overflow, so
 * volume' = volume + (in - out - overflow) dt exactly. Used for T-101, T-301 and T-302.
 */
function tankStep(volume, inflow, outflow, capacity, dt) {
  const available = volume / dt + inflow / 60
  const out = Math.min(Math.max(0, outflow) / 60, Math.max(0, available))
  let next = volume + (inflow / 60 - out) * dt
  let over = 0
  if (next > capacity) {
    over = (next - capacity) / dt
    next = capacity
  }
  return { volume: Math.max(0, next), outflow: out * 60, overflow: over * 60 }
}

/**
 * Chlorine bulk decay rate.
 * In: water temperature (°C). Out: 1/s. k = K20 THETA^(T - 20), the Arrhenius form water practice uses (AWWA M20;
 * Rossman et al., J. Env. Eng. 1994). Example: at 28.5 °C about 0.29 /h.
 */

/**
 * One step of T-301's chlorine mass balance (a continuously stirred tank of variable volume).
 * In: mass (mg), volume (L) after this step, dose (mg/min), the filtered water flowing in (l/min) and its instant
 * demand (mg/L), outflow (l/min leaving at the tank's concentration), the decay rate (1/s), dt.
 * Out: { mass, decayed, demanded, left } (mg in this step). The influent's demand reacts at once with what is there.
 * Example: 125 l/min leaving at 1 mg/L from 43 m3 (T-301 at 60 %) at 28.5 °C needs about 125 + 208 + 15 mg/min of dose,
 * about 35 % of P-302.
 */
function chlorineStep(mass, volume, doseMgPerMin, inflow, demandMgL, outflow, kPerS, dt) {
  const dosed = (doseMgPerMin / 60) * dt
  let m = mass + dosed
  const demanded = Math.min(m, Math.max(0, demandMgL) * (Math.max(0, inflow) / 60) * dt)
  m -= demanded
  const decayed = m * (1 - Math.exp(-kPerS * dt))
  m -= decayed
  const conc = volume > 1 ? m / volume : 0
  const left = Math.min(m, conc * (Math.max(0, outflow) / 60) * dt)
  m -= left
  return { mass: m, dosed, decayed, demanded, left }
}

/**
 * pH of a carbonate water.
 * In: alkalinity (eq/L), total carbonate C_T (mol/L). Out: pH. Solves Alk = C_T (a1 + 2 a2) + Kw/[H+] - [H+] by
 * bisection (Stumm and Morgan, Aquatic Chemistry, ch. 4). Used for T-301's pH as NaOCl adds base.
 */
function phFromAlkalinity(alkEq, cT) {
  const k1 = Math.pow(10, -WTP.PK1)
  const k2 = Math.pow(10, -WTP.PK2)
  const kw = Math.pow(10, -WTP.PKW)
  const f = (ph) => {
    const h = Math.pow(10, -ph)
    const d = h * h + k1 * h + k1 * k2
    return cT * ((k1 * h + 2 * k1 * k2) / d) + kw / h - h - alkEq
  }
  let lo = 2
  let hi = 12
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) > 0) hi = mid
    else lo = mid
  }
  return (lo + hi) / 2
}

/**
 * The raw water's carbonate system.
 * In: alkalinity (mg/L as CaCO3), raw pH. Out: { alkEq, cT } (eq/L, mol/L), so phFromAlkalinity(alkEq, cT) is the raw pH.
 */
function rawCarbonate(alkMg, ph) {
  const alkEq = Math.max(1e-6, alkMg) / 50040
  const h = Math.pow(10, -ph)
  const k1 = Math.pow(10, -WTP.PK1)
  const k2 = Math.pow(10, -WTP.PK2)
  const kw = Math.pow(10, -WTP.PKW)
  const d = h * h + k1 * h + k1 * k2
  const cT = (alkEq - kw / h + h) / ((k1 * h + 2 * k1 * k2) / d)
  return { alkEq, cT }
}

/**
 * A fixed-rate delay line for a transport dead time, independent of dt.
 * In: the line { buf, acc, last }, the value now, dt, the dead time (s). Out: the value the line delivers now. It
 * stores one sample a second and interpolates. Used for AIT301's 60 s sample line.
 */
function delayStep(line, value, dt, deadS) {
  line.acc += dt
  while (line.acc >= 1) {
    line.acc -= 1
    line.buf.push(value)
    if (line.buf.length > deadS + 1) line.buf.shift()
  }
  const n = line.buf.length
  if (n < deadS + 1) return line.buf[0] ?? value
  const a = line.buf[0]
  const b = line.buf[1] ?? a
  return a + (b - a) * line.acc
}

/**
 * The plant's normal operating point, solved without running the plant.
 * In: an optional speed (default S_NOM), sigma (g/m2, default the start deposit), level (m, default 1.2), temperature.
 * Out: { speed, flow, head, discharge, current, voltage, powerW, pf, shaftW, lossW, tmot } at that point.
 * Used to start the motor at its steady temperature and in the docs' operating-point table.
 */

/**
 * A fresh plant state.
 * In: init { t101Pct, t301Pct, t302Pct, chlorine (mg/L), sigma (g/m2), alkalinity, tempC } (missing fields take
 * defaults), and rng, from which the run draws its healthy vibration baseline and its instruments' calibration errors.
 * Out: the state object stepPlant advances. The part makes one at its first tick.
 */

/**
 * Advance the plant by dt.
 * In: the state, cmd { xv101, p101Run, p101SpeedPct, xv201, xv202, p202Run, p302Run, p302SpeedPct }, sim { bearing,
 * imbalance, strainer, fouling, p302Wear, rawTurbidity, waterTemp }, env { rawInflowLpm, demandLpm, dayS,
 * backwashRateMh, alkalinity }, dt, rng. Out: the true process values of this step (also kept on state.out). The part
 * calls this once per tick, then reports these values through transmitterValues.
 */

/**
 * Hold a transmitter's reading inside its signal range.
 * In: the tag, the value. Out: the value clamped to NAMUR NE43's 3.8-20.5 mA, as a fraction of the span.
 * Used for every REAL transmitter; a fault layer may still drive the reading past it (a wire break reads 0 mA).
 */

/**
 * The transmitter readings: the true values of the last step as each instrument reports them.
 * In: state (after stepPlant), rng, the instrument profile ('industrial' or 'skab'), dt (for the skab wanders).
 * Out: { LT101, FT101, ..., P101_VIB_VEL } by contract tag name, in engineering units. The physics is the same in
 * both profiles; only these readings differ. FT101 misreads two-phase flow in both (a magmeter's real behaviour).
 * The part writes these, and the fault layer may corrupt them after.
 */

// ---- from ../_shared/wwPhysics.js ----
// litres per m3 and l/min per m3/h, for WTP-B's helpers, which work in L and l/min
const WW_PH_L_PER_M3 = 1000
const WW_PH_LPM_PER_M3H = 1000 / 60
const WW_PH_S_PER_H = 3600

const WW_PH = {
  // --- water and site ---
  // density at 15 degC (kg/m3; IAPWS-95 gives 999.1), gravity, the atmosphere; M_PER_BAR converts a pressure to a
  // head of water and back
  RHO: 999.1,
  G: 9.81,
  ATM_KPA: 101.325,
  M_PER_BAR: 1e5 / (999.1 * 9.81),
  AMBIENT_C: 25,
  DAY_S: 86400,

  // --- raw supply and T-101 (§3.2) ---
  // 80 m3/h +- 5 % over the day through XV-101 (on/off, 5 s stroke); it exceeds the intake's full-speed flow
  RAW_SUPPLY_M3H: 80,
  RAW_SUPPLY_SWING: 0.05,
  // T-101: vertical, D 3.0 m, overflow weir at 3.0 m; LT-101 spans 0-3.0 m; LSHH-101 at 95 %
  T101_AREA_M2: Math.PI * 1.5 * 1.5,
  T101_OVERFLOW_M: 3.0,
  T101_SPAN_M: 3.0,
  T101_LSHH: 0.95,
  // the DN150 side outlet's centreline and the pump eye above the tank floor (m), the outlet bore for HI 9.8
  T101_OUTLET_CL_M: 0.25,
  P101_EYE_M: 0.3,
  T101_OUTLET_D_M: 0.15,
  // suction line loss (m per (m3/h)^2): 0.21 m at 62 m3/h, so NPSHa is 10.4 m at 0.5 m of submergence (§3.2)
  P101_SUCTION_K: 5.5e-5,
  // the intake's system: H = (8.3 - z_T101) + 9.1e-4 Q^2 (m, m3/h); the friction includes MX-102 (§3.2)
  INTAKE_TOP_M: 8.3,
  INTAKE_K: 9.1e-4,

  // --- MX-102 static mixer (§3.3, P8): DN100 (bore 102.3 mm), K 2.0 on the pipe velocity head, 0.9 m long ---
  MX_K: 2.0,
  MX_BORE_M: 0.1023,
  MX_LENGTH_M: 0.9,

  // --- coagulant (§3.3, P10, P19) ---
  // 48 % liquid alum at 1.33 kg/L carries 640 g of dry alum per litre (AWWA B403; physics.md [Verify])
  ALUM_G_PER_L: 640,
  // jar-test optimum D_opt = 5 + 1.0 NTU, clamped 8-40 mg/L [Assumed: linear fit]; e(D) = (1 - exp(-3 D/D_opt))/(1 - exp(-3))
  DOSE_A: 5,
  DOSE_B: 1.0,
  DOSE_MIN: 8,
  DOSE_MAX: 40,
  COAG_EXP: 3,
  // ripe-bed pass: 0.50 uncoagulated (plain sand removes 20-60 %, MWH ch. 11), 0.015 at the optimum (direct filtration
  // 0.1-0.25 NTU; v2 P12)
  PASS_RAW: 0.5,
  PASS_OPT: 0.015,
  // alum consumes 0.5 mg/L of alkalinity as CaCO3 per mg/L (MWH ch. 9)
  ALK_PER_ALUM: 0.5,
  // captured solids: raw TSS 1.5 mg/L per NTU plus the alum floc, 0.44 mg/L per mg/L of alum (Cornwell 1987)
  TSS_PER_NTU: 1.5,
  FLOC_SOLIDS_PER_ALUM: 0.44,
  // P-102: 5.0 L/h at 100 % stroke; T-102 a 1000 L IBC; no delivery below 2 % in the tank (P19)
  P102_CAP_LPH: 5.0,
  T102_VOLUME_L: 1000,
  DOSING_TANK_MIN: 0.02,
  // the IBC's and T-401's level as the visuals show it: 1.0 m of liquid at 100 %
  DOSING_TANK_HEIGHT_M: 1.0,

  // --- T-103 flocculator (§3.3, P9) ---
  // D 3.0 m, floor on the roof slab at +3.6; outlet weir at +8.1 (1.0 m of crest, C_w 1.8 SI); overflow at +8.25
  T103_AREA_M2: Math.PI * 1.5 * 1.5,
  T103_FLOOR_Y: 3.6,
  T103_WEIR_Y: 8.1,
  T103_OVERFLOW_Y: 8.25,
  T103_WEIR_L_M: 1.0,
  WEIR_CW: 1.8,
  // paddle reel: P = 1/2 Cd rho A_p (k pi D N)^3 (Camp 1955), Cd 1.8, A_p 1.10 m2, k 0.75, D 2.2 m
  PADDLE_CD: 1.8,
  PADDLE_AREA_M2: 1.1,
  PADDLE_K: 0.75,
  REEL_D_M: 2.2,
  // the drive: a 4-pole motor (1450 rpm at 50 Hz) through a 186:1 gearbox, so 7.8 rpm at full speed
  M103_MOTOR_RPM: 1450,
  M103_GEAR_RATIO: 186,
  M103_PINION_TEETH: 15,
  // gear efficiency 0.94 new, 0.80 worn (§5.1)
  GEAR_EFF_NEW: 0.94,
  GEAR_EFF_WORN: 0.8,
  // the floc factor f_floc = max(0.3, min(1, Gt / 6e4)) (P9)
  FLOC_GT_FULL: 6e4,
  FLOC_MIN: 0.3,

  // --- F-201A/B rapid gravity sand filters (§3.4, P3, P11-P13) ---
  FILTER_AREA_M2: 5.0,
  FILTER_FLOOR_Y: 3.6,
  FILTER_NOZZLE_PLATE_Y: 4.0,
  FILTER_SAND_Y: 5.0,
  FILTER_WEIR_Y: 5.2,
  FILTER_LIP_Y: 5.6,
  FILTER_OVERFLOW_Y: 7.5,
  FILTER_SPAN_M: 4.2,
  // WTP-B's media: 0.7 m of 0.55 mm sand, porosity 0.42, sphericity 0.8, particle density 2650
  SAND_D_M: 0.00055,
  SAND_EPS: 0.42,
  SAND_PSI: 0.8,
  SAND_DEPTH_M: 0.7,
  SAND_RHO: 2650,
  // underdrain and nozzles: 0.10 m at 5 m/h (25 m3/h on 5 m2), in Q^2 (m per (m3/h)^2)
  FILTER_NOZZLE_K: 0.1 / (25 * 25),
  // the outlet and filter-to-waste paths: a short pipe and an on/off valve that adds VALVE_K (1/pos^2 - 1) as it shuts
  FILTER_PIPE_K: 2e-5,
  FILTER_VALVE_K: 1e-4,
  // deposit: (1 + BETA sigma_eff) on the media term (WTP-B, Ives); sigma_T is the deposit at the 0.19 bar terminal
  // head loss at 5 m/h and 15 degC (§3.4)
  FILTER_BETA: 2.2e-3,
  SIGMA_T: 1306,
  TERMINAL_HEAD_M: 1.94,
  // fouling: each gram costs (1 + gain w) more head; a wash keeps IRR w of what it lifts, up to IRR_MAX (v2 P13)
  FOULING_GAIN: 1.0,
  FOULING_IRR: 0.05,
  FOULING_IRR_MAX: 0.4 * 1306,
  // breakthrough past 1.3 sigma_T [Assumed], with WTP-B's quadratic gain
  BREAK_FRACTION: 1.3,
  BREAK_GAIN: 0.5,
  // ripening after each wash: +0.6 NTU decaying with tau 900 s (v2; Amirtharajah 1988)
  RIPEN_NTU: 0.6,
  RIPEN_TAU_S: 900,
  // backwash lift time constants: 216 s with water only, 144 s once the air scour has broken the deposit [Assumed],
  // at the 100 m3/h design rate; full scour credit after 180 s of air
  LIFT_TAU_WATER_S: 216,
  LIFT_TAU_SCOURED_S: 144,
  SCOUR_FULL_S: 180,
  WASH_DESIGN_M3H: 100,
  // drain-down through XV-214: Q = min(C_w L h^1.5, C_d A sqrt(2 g h)), L 5 m of trough lip, C_d A 0.0119 m2
  DRAIN_LIP_L_M: 5,
  DRAIN_CDA_M2: 0.0119,
  // the filter's overflow at +7.5: anything above leaves at once (TRUTH_F201x_OVERFLOW)
  // a level switch reads its valve fully open (shut) past this share of travel
  LIMIT_SWITCH_AT: 0.98,
  VALVE_STROKE_S: 5,
  XV212_STROKE_S: 30,
  // XV-212's opening characteristic: an equal-percentage-like butterfly, K = K_OPEN (1/pos^4 - 1) on top of the open
  // system, so FT-204 reaches 98 % of its rate about 27 s into the 30 s stroke (R19)
  XV212_K_OPEN: 5e-5,

  // --- P-203 backwash pump and HV-203 (§3.4) ---
  // the system: lift from the clear-well level to the trough lip (+5.6), the bed (fluidised 0.67 m at most), and
  // K Q^2 for HV-203, the underdrain, gravel and pipework, set at commissioning so 100 m3/h flows at the 75 %
  // clear-well level: K = (H(100) - (5.6 - 2.25 + 0.67)) / 100^2
  P203_SYSTEM_K: (10.0 - 3.0e-4 * 100 * 100 - (5.6 - 2.25 + 0.671)) / (100 * 100),

  // --- B-204 Roots blower (§3.4, P14) ---
  // swept volume per hour at full speed, so 275 m3/h of free air with 3.5 % slip at the duty dp (0.315 bar)
  B204_SWEPT_M3H: 275 / (1 - 0.035),
  B204_SLIP_DUTY: 0.035,
  B204_DP_DUTY_BAR: 0.315,
  // inlet filter-silencer: dp = K_F (1 + 9 clog) Q^2: 5 mbar at 275 m3/h clean, 50 mbar fully clogged
  B204_INLET_K_MBAR: 5 / (275 * 275),
  B204_CLOG_GAIN: 9,
  // air main, valve and nozzle losses: 0.15 bar at 275 m3/h, in Q^2
  B204_NOZZLE_K_BAR: 0.15 / (275 * 275),
  // shaft power = Q dp / eta + friction; 4.5 kW at duty
  B204_ETA: 0.6,
  B204_FRICTION_W: 500,
  // relief valve on the discharge; dead-headed (XV-213 shut) the current rises to 1.5 x rated (§3.4, P14)
  B204_RELIEF_BAR: 0.6,
  B204_DEADHEAD_CUR: 1.5,
  B204_INLET_T_C: 20,

  // --- T-301 clear-well (§3.6, P15) ---
  CW_AREA_M2: 96,
  CW_SUMP_AREA_M2: 2.25,
  CW_SUMP_FLOOR_M: -1.0,
  CW_OVERFLOW_M: 3.0,
  CW_SPAN_M: 3.0,
  CW_COMPARTMENTS: 5,
  // five tanks in series: T10/T = 0.487 (Levenspiel ch. 14)
  CW_T10_FACTOR: 0.487,
  CW_LSHH: 0.97,
  CW_LSLL: 0.1,
  // the CT basis: the minimum volume and the mean outflow over 60 min, in 1-min buckets (EPA 815-R-99-013)
  CT_WINDOW_S: 3600,
  CT_BUCKET_S: 60,
  CT_INST_MAX: 9999,

  // --- disinfection (§3.6, P15, P16) ---
  // NaOCl at 10 % as available chlorine (100 g/L) [Assumed]; P-401A/B 3.0 L/h at 100 %; T-401 300 L
  HYPO_MG_PER_L: 100000,
  P401_CAP_LPH: 3.0,
  T401_VOLUME_L: 300,
  // bulk decay k = K20 THETA^(T - 20) (1/h) and the filtered water's instant demand 0.1 + 0.3 NTU (v2)
  CL_K20_PER_H: 0.15,
  CL_THETA: 1.08,
  CL_DEMAND_BASE: 0.1,
  CL_DEMAND_PER_NTU: 0.3,
  // the sample lines' dead time and the analysers' lags (s)
  CL_DEAD_S: 60,
  CL_ANALYSER_TAU_S: 30,
  PH_ANALYSER_TAU_S: 30,
  NTU_ANALYSER_TAU_S: 30,
  // the raw water's carbonate system: pH 7.2 at an alkalinity of 50 mg/L as CaCO3 (§3.1); NaOCl adds one
  // equivalent of base per mole of Cl2 (70.906 g)
  PH_RAW: 7.2,
  ALKALINITY_MG: 50,
  CL2_MG_PER_MOL: 70906,
  ALK_MG_PER_EQ: 50040,
  // the pH is recomputed once a second (its bisection is the step's dearest call)
  PH_EVERY_S: 1,

  // --- P-501A/B and the network (§3.7, P17) ---
  // the works outlet 1.0 m above the floor; the works pipework 3.0 m at 70 m3/h; the 4.0 bar reference
  OUTLET_Y_M: 1.0,
  WORKS_K: 3.0 / (70 * 70),
  P_REF_BAR: 4.0,
  // without the pumps the outlet falls to the network's static head with tau 30 s [Assumed]
  NETWORK_STATIC_BAR: 1.5,
  NETWORK_TAU_S: 30,

  // --- demand (§3.8) ---
  // D(t) = 45 (1 + 0.30 sin(2 pi (t/86400 - 0.30))) x scale, with a +-2 % wander (tau 15 min) starting at 0
  DEMAND_M3H: 45,
  DEMAND_SWING: 0.3,
  DEMAND_PHASE: 0.3,
  DEMAND_WANDER: { sigma: 0.02, tau: 900 },
  PROD_MIN_M3H: 30,

  // --- drives (P7) ---
  // a VFD ramps 0 -> 100 % in 10 s; a tripped drive coasts with tau 3 s; a DOL machine is up to speed in 1 s and
  // draws 6 x I_rated at the start, decaying with tau 0.3 s [Assumed]
  VFD_RAMP_PER_S: 0.1,
  COAST_TAU_S: 3,
  DOL_RAMP_PER_S: 1,
  DOL_START_MULT: 6,
  DOL_START_TAU_S: 0.3,

  // --- condition monitoring (§5.1, §7.7) ---
  // the 1 s RMS estimate scatters by about 2 %, wandering with tau 14 s (v2)
  VIB_EST: { sigma: 0.021, tau: 14 },
  // bearing housing temperature lags with tau 20 min; wear adds up to 25 K from w 0.5
  TBRG_TAU_S: 1200,
  TBRG_WEAR_K: 25,
  TBRG_WEAR_ONSET: 0.5,
  // dry running heats the bearing housing by up to this much at full speed
  TBRG_DRY_K: 20,
  // the bearing's HF content rises from w 0.1 (as w^1.5 x speed), its velocity tones from w 0.4, its friction
  // current from w 0.6 (+3 % at w 1); the gearbox's mesh band from w 0.1 and tooth-skip bursts past w 0.9
  HF_ONSET: 0.1,
  VEL_ONSET: 0.4,
  CUR_WEAR_ONSET: 0.6,
  CUR_WEAR_RISE: 0.03,
  GMF_ONSET: 0.1,
  SKIP_ONSET: 0.9,
  SKIP_PER_S: 1 / 60,
  SKIP_GMF_MM_S: 2.0,
  SKIP_VEL_MM_S: 1.5,

  // --- wear paths (§5.2) ---
  W_ONSET: 0.1,
  W_WARNING: 0.6,
  REPLACED_S: 1,
  // shape 2: 2-4 seeded jumps of 0.05-0.15
  JUMPS_MIN: 2,
  JUMPS_MAX: 4,
  JUMP_MIN: 0.05,
  JUMP_MAX: 0.15,

  // --- instruments (P21): NE43 saturation at 3.8 and 20.5 mA ---
  NE43_LO: -0.0125,
  NE43_HI: 1.03125,
  // a magmeter in two-phase flow reads low by this share of the gas fraction (v2)
  FT_TWO_PHASE: 0.8,
  // the air share reaches 1 this far (a share of S) below the minimum submergence (wwPhAirShare)
  AIR_SPAN: 0.5,
}

// --- small helpers -----------------------------------------------------------------------------------------------

/**
 * A pressure in bar gauge as metres of water, and back.
 * In: bar (or metres). Out: metres (or bar). Example: wwPhBarToM(4.0) is about 40.8 m, the high-lift setpoint's head.
 */
function wwPhBarToM(bar) {
  return bar * WW_PH.M_PER_BAR
}

/** The inverse of wwPhBarToM. In: metres of water. Out: bar. Example: wwPhMToBar(1.94) is about 0.19 bar (§3.4). */
function wwPhMToBar(m) {
  return m / WW_PH.M_PER_BAR
}

/**
 * Root of a function that falls through zero on [lo, hi], by bisection.
 * In: f, lo, hi, the iterations (default 36, a part in 7e10 of the bracket). Out: x with f(x) close to 0 (lo when f(lo) <= 0, hi when f(hi) >= 0).
 * Used for the operating points of pumps in parallel and of the high-lift pumps against the network.
 */
function wwPhSolveFalling(f, lo, hi, iterations) {
  if (f(lo) <= 0) return lo
  if (f(hi) >= 0) return hi
  let a = lo
  let b = hi
  for (let i = 0; i < (iterations ?? 36); i++) {
    const m = 0.5 * (a + b)
    if (f(m) > 0) a = m
    else b = m
  }
  return 0.5 * (a + b)
}

// --- the demand and the network (§3.8, P17) ----------------------------------------------------------------------

/**
 * The average-day demand pattern D(t) at 4.0 bar, before its wander.
 * In: t (s), the scale (SIM_DEMAND_SCALE; 0 means 1). Out: m3/h. Example: wwPhDemand(0, 1) is 32.16 m3/h (§3.8).
 */
function wwPhDemand(t, scale) {
  const P = WW_PH
  const k = scale > 0 ? scale : 1
  return P.DEMAND_M3H * (1 + P.DEMAND_SWING * Math.sin(2 * Math.PI * (t / P.DAY_S - P.DEMAND_PHASE))) * k
}

/**
 * The network's pressure-dependent draw (Wagner et al. 1988; Germanopoulos 1985: the orifice exponent 0.5).
 * In: the demand at the reference pressure (m3/h), the outlet pressure (bar g). Out: m3/h, Q = D (p/4.0)^0.5.
 * Example: at 3.0 bar the network takes 87 % of its 4.0 bar demand.
 */
function wwPhNetworkDraw(demand, pBar) {
  return Math.max(0, demand) * Math.sqrt(Math.max(0, pBar) / WW_PH.P_REF_BAR)
}

// --- pumps (P4-P6), as functions of a spec object ---------------------------------------------------------------

/**
 * A centrifugal pump's flow against its system, with the head cut by cavitation or air.
 * In: pump { h0, k } (H = h0 s^2 - k Q^2), o { speed, headFactor, hStatic, kLin, kQuad }: the system needs
 * hStatic + kLin Q + kQuad Q^2. Units are the caller's (WTP-B: bar and l/min; here m and m3/h).
 * Out: { flow, head, shutoff }. Solved in closed form: (kQuad + f k) Q^2 + kLin Q + (hStatic - f h0 s^2) = 0; a pump
 * whose shut-off head is under the static head delivers nothing (its non-return valve stays shut).
 * Example: wwPhPumpPoint({ h0: 15, k: 7.14e-4 }, { speed: 1, headFactor: 1, hStatic: 6.8, kLin: 0, kQuad: 9.1e-4 })
 * gives about 71 m3/h, §3.2's full-speed intake at T-101 1.5 m.
 */
function wwPhPumpPoint(pump, o) {
  const s = wtpClamp(o.speed, 0, 1.2)
  const f = o.headFactor ?? 1
  const shutoff = f * pump.h0 * s * s
  if (s <= 0 || !(o.kQuad + o.kLin >= 0) || o.kQuad === Infinity) return { flow: 0, head: shutoff, shutoff }
  const A = o.kQuad + f * pump.k
  const B = o.kLin ?? 0
  const C = o.hStatic - shutoff
  let flow = 0
  if (C < 0) flow = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A)
  return { flow, head: shutoff - f * pump.k * flow * flow, shutoff }
}

/**
 * The flow one pump of a parallel set gives at a common header head.
 * In: pump { h0, k }, speed (fraction), head factor, the header head. Out: the flow (0 when the header stands above
 * its cut shut-off head: its non-return valve shuts). Used by wwPhParallelPoint.
 */
function wwPhPumpFlowAtHead(pump, speed, headFactor, head) {
  const f = headFactor ?? 1
  const s = Math.max(0, speed)
  const lift = f * pump.h0 * s * s - head
  if (!(lift > 0) || !(f > 0)) return 0
  return Math.sqrt(lift / (f * pump.k))
}

/**
 * Two (or more) pumps on one header against a system H = hStatic + kQuad Q^2 (P4).
 * In: pump { h0, k }, units [{ speed, headFactor }], hStatic, kQuad. Out: { head, flows, total }: the header head
 * where the pumps' flows sum to the system's, each pump at its own speed. A pump whose cut shut-off head is below the
 * header delivers 0. Example: P-101 at 85 % and 70 % with T-101 at 1.8 m: the 70 % pump delivers 0 (§7.1, C2).
 */
function wwPhParallelPoint(pump, units, hStatic, kQuad) {
  const total = (h) => {
    let sum = 0
    for (let i = 0; i < units.length; i++) sum += wwPhPumpFlowAtHead(pump, units[i].speed, units[i].headFactor, h)
    return sum
  }
  let maxShut = 0
  for (const u of units) maxShut = Math.max(maxShut, (u.headFactor ?? 1) * pump.h0 * Math.max(0, u.speed) ** 2)
  if (!(maxShut > hStatic)) return { head: Math.max(hStatic, maxShut), flows: units.map(() => 0), total: 0 }
  const head = wwPhSolveFalling((h) => total(h) - Math.sqrt(Math.max(0, h - hStatic) / kQuad), hStatic, maxShut)
  const flows = units.map((u) => wwPhPumpFlowAtHead(pump, u.speed, u.headFactor, head))
  return { head, flows, total: flows.reduce((a, b) => a + b, 0) }
}

/**
 * A radial pump's shaft power (P6): P = (1 - air) (s^3 p0 + s^2 c Q). It rises with flow at a fixed speed
 * (Karassik 2008 §2.1) and follows the affinity laws; air lightens the fluid toward a no-load pump.
 * In: pump { p0W, cW } (W, and W per flow unit), speed, flow, air (0..1). Out: W.
 * Example: P-101 at 91 % and 60 m3/h draws 2.4 kW (§3.2).
 */
function wwPhShaftPower(pump, speed, flow, air) {
  const s = Math.max(0, speed)
  return (1 - wtpClamp(air ?? 0, 0, 1)) * (s * s * s * pump.p0W + s * s * pump.cW * Math.max(0, flow))
}

/**
 * Minimum submergence over a suction (ANSI/HI 9.8): S = D (1 + 2.3 Fr), Fr = v / sqrt(g D).
 * In: the bore or bellmouth diameter (m), the flow (m3/s). Out: m. Example: DN150 at 66 m3/h gives 0.45 m (§3.2).
 */
function wwPhMinSubmergence(dM, flowM3s) {
  const v = Math.max(0, flowM3s) / ((Math.PI * dM * dM) / 4)
  return dM * (1 + (2.3 * v) / Math.sqrt(WW_PH.G * dM))
}

/**
 * The air share a suction draws at a submergence (WTP-B's law, made steeper for a free-surface vortex).
 * In: the water depth over the suction's reference point (m), the minimum submergence (m). Out: 0 (none) .. 1.
 * It rises linearly from 0 at the minimum submergence to 1 at AIR_SPAN of it below (WTP-B's law has the span 1, the
 * whole submergence). Once an air-core vortex forms below HI 9.8's S it draws air hard, so a pump half a
 * submergence below S passes the 30 % air lock and loses its prime [Assumed].
 * Example: P-501 at 70 m3/h (S 0.40 m) with 0.30 m over its bellmouth draws 0.5.
 */
function wwPhAirShare(depthM, minSubM) {
  if (!(minSubM > 0)) return 0
  return wtpClamp((minSubM - depthM) / (WW_PH.AIR_SPAN * minSubM), 0, 1)
}

/**
 * NPSH available (HI 9.6.1): (p_atm - p_v(T)) / (rho g) + the static suction head - the suction loss.
 * In: the static head of the water surface over the pump eye (m), the suction loss (m), the water temperature.
 * Out: m. Example: P-101 at 0.5 m of submergence, 62 m3/h and 15 degC gives 10.4 m (§3.2, P5).
 */
function wwPhNpshAvailable(staticM, lossM, tC) {
  const P = WW_PH
  return ((P.ATM_KPA - vapourPressureKpa(tC)) * 1000) / (P.RHO * P.G) + staticM - lossM
}

/**
 * NPSH required, scaled by the affinity laws (HI 9.6.1): s^2 (a + b (Q/s)^2).
 * In: pump { npshA, npshB }, flow, speed. Out: m. Example: P-101 at full speed and 66 m3/h needs about 2.5 m.
 */
function wwPhNpshRequired(pump, flow, speed) {
  const s = Math.max(speed, 0.05)
  const q = flow / s
  return s * s * (pump.npshA + pump.npshB * q * q)
}

/**
 * How hard a pump would cavitate at an NPSH margin, once developed (WTP-B's law, generalised).
 * In: cav { onsetM, fullM }, the margin (m). Out: 0 (none) .. 1 (full).
 */
function wwPhCavitation(cav, marginM) {
  return wtpClamp((cav.onsetM - marginM) / (cav.onsetM - cav.fullM), 0, 1)
}

/**
 * The head left after cavitation and air (WTP-B's law, generalised): (1 - cut cav^1.5) (1 - air).
 * In: cav { headCut }, cav (0..1), air (0..1). Out: the share of the head left.
 */
function wwPhHeadFactor(cav, cavI, air) {
  return (1 - cav.headCut * Math.pow(wtpClamp(cavI, 0, 1), 1.5)) * (1 - wtpClamp(air, 0, 1))
}

// --- motors (P7) ---------------------------------------------------------------------------------------------------

/**
 * A motor's electrical values, on the motor side of its drive (WTP-B's model, generalised).
 * In: motor { vN, iMag, noLoadW, kCu, loadLossFrac, bearingCurrent, bearingCurrentOnset, bearingHeatW,
 * bearingHeatOnset }, speed (fraction; 1 for a DOL motor), running, shaft power (W), bearing wear (0..1), supply
 * (the supply voltage factor, about 1).
 * Out: { voltage, current, powerW, pf, lossW }. V = V_N s supply (V/f); P_el = shaft (1 + rise) (1 + loadLossFrac)
 * + noLoadW s + kCu I^2 with I^2 = I_act^2 + I_mag^2, I_act = P_el / (sqrt3 V), solved in closed form, so
 * sqrt3 V I pf = P_el exactly (IEC 60034-1; Chapman, Electric Machinery Fundamentals, ch. 6). loadLossFrac is 0 for
 * WTP-B; it stands for the rotor and stray losses that scale with load on a lightly loaded small motor (M-103).
 * Example: M-103 at 67 % with 96 W of shaft load draws about 0.50 A (§5.1).
 */
function wwPhMotorElectrical(motor, speed, running, shaftW, bearing, supply) {
  if (!running || speed <= 0) return { voltage: 0, current: 0, powerW: 0, pf: 0, lossW: 0 }
  const s = Math.max(speed, 0.02)
  const voltage = motor.vN * s * (supply ?? 1)
  const w = bearing ?? 0
  const rise = motor.bearingCurrent * wtpClamp((w - motor.bearingCurrentOnset) / (1 - motor.bearingCurrentOnset), 0, 1)
  const fixed = shaftW * (1 + rise) * (1 + (motor.loadLossFrac ?? 0)) + motor.noLoadW * s + motor.kCu * motor.iMag * motor.iMag
  const a = motor.kCu / (3 * voltage * voltage)
  const disc = 1 - 4 * a * fixed
  const powerW = disc > 0 ? (1 - Math.sqrt(disc)) / (2 * a) : 1 / (2 * a)
  const iAct = powerW / (Math.sqrt(3) * voltage)
  const current = Math.sqrt(iAct * iAct + motor.iMag * motor.iMag)
  const heat = motor.bearingHeatW * s * wtpClamp((w - motor.bearingHeatOnset) / (1 - motor.bearingHeatOnset), 0, 1)
  return { voltage, current, powerW, pf: iAct / current, lossW: powerW - shaftW + heat }
}

// --- vibration (§5.1, §5.4) ------------------------------------------------------------------------------------------

/**
 * A machine's vibration as acceleration and velocity RMS (WTP-B's model, generalised).
 * In: vib { sNom, baseIdle, stoppedG, stoppedVel, baseHz, cavRise, cavHz, bearingG, bearingHz, bearingMod,
 * bearingModHz, imbalanceG, imbalanceExp, rpmFull, dryG, dryHz, g }, speed, running, baseline (g at sNom), bearing,
 * imbalance, cav, air (0..1), burst (g), t (s). Out: { accG, velMmS }. Independent sources add as powers; each
 * source's velocity is its acceleration over 2 pi f at its own frequency (ISO 10816-1 trends the velocity).
 * Here the same law gives the HF band channel (bearing content as w^1.5 x speed, Randall 2011 ch. 5) and the
 * cavitation and dry-running content of the velocity channel.
 */
function wwPhVibration(vib, speed, running, baseline, bearing, imbalance, cav, air, burst, t) {
  if (!running) return { accG: vib.stoppedG, velMmS: vib.stoppedVel }
  const s = wtpClamp(speed, 0, 1.2)
  const rel = s / vib.sNom
  const base = baseline * (vib.baseIdle + (1 - vib.baseIdle) * rel * rel)
  const comps = [
    [base, vib.baseHz],
    [vib.cavRise * wtpClamp(cav, 0, 1) * base + burst, vib.cavHz],
    [vib.bearingG * Math.pow(Math.max(0, bearing), 1.5) * rel * (1 + vib.bearingMod * Math.sin(2 * Math.PI * vib.bearingModHz * t)), vib.bearingHz],
    [vib.imbalanceG * Math.max(0, imbalance) * Math.pow(rel, vib.imbalanceExp), Math.max(1, (vib.rpmFull / 60) * s)],
    [vib.dryG * wtpClamp(air, 0, 1) * rel * rel, vib.dryHz],
  ]
  let acc2 = 0
  let vel2 = 0
  for (const [a, hz] of comps) {
    acc2 += a * a
    const v = (a * vib.g * 1000) / (2 * Math.PI * hz)
    vel2 += v * v
  }
  return { accG: Math.sqrt(acc2), velMmS: Math.sqrt(vel2) }
}

// each machine's bearing-velocity law, worked out on first use
const WW_PH_LAWS = new WeakMap()

/**
 * The bearing tones' share of the 10-1000 Hz velocity RMS, calibrated so the §7.7 fixed limits fall at §5.1's wear.
 * In: cm { velAlarm, velTrip, velNominal, sRef } (the machine's zone B/C and C/D limits and its nominal healthy
 * level), w (0..1), speed. Out: mm/s, zero below w 0.4. The law is K (w - 0.4)^p (s/sRef), with K and p set so a
 * machine at its nominal level crosses the alarm at w 0.65 and the trip at w 0.90 (§5.1: 0.60-0.70 and 0.85-0.95).
 * Example: P-101 at its reference speed and w 0.65 adds about 3.7 mm/s to its 1.5 mm/s baseline, 4.0 in all.
 */
function wwPhBearingVelocity(cm, w, speed) {
  const P = WW_PH
  if (!(w > P.VEL_ONSET)) return 0
  let law = WW_PH_LAWS.get(cm)
  if (!law) WW_PH_LAWS.set(cm, (law = wwPhBearingVelocityLaw(cm)))
  return law.k * Math.pow(w - P.VEL_ONSET, law.p) * (Math.max(0, speed) / cm.sRef)
}

/**
 * The constants of wwPhBearingVelocity's law for a machine.
 * In: cm { velAlarm, velTrip, velNominal }. Out: { k, p }, from the two crossings at w 0.65 and 0.90 in quadrature
 * with the nominal baseline. Example: P-101 (4.0, 6.6, 1.5) gives p about 0.79.
 */
function wwPhBearingVelocityLaw(cm) {
  const P = WW_PH
  const add = (limit) => Math.sqrt(Math.max(1e-9, limit * limit - cm.velNominal * cm.velNominal))
  const a = add(cm.velAlarm)
  const b = add(cm.velTrip)
  const p = Math.log(b / a) / Math.log((0.9 - P.VEL_ONSET) / (0.65 - P.VEL_ONSET))
  return { k: a / Math.pow(0.65 - P.VEL_ONSET, p), p }
}

// --- filters (P3, P11-P13) ---------------------------------------------------------------------------------------

/**
 * A sand bed's clean-media laminar coefficient at 20 degC (Carman-Kozeny; MWH 2012 eq. 11-7):
 * h / L = 180 mu (1 - eps)^2 v / (rho g eps^3 (psi d)^2).
 * In: bed { d, eps, psi, depth, rho, g, velPerFlow, outPerM } (velPerFlow converts the caller's flow unit to m/s over
 * the bed; outPerM converts metres of water to the caller's unit). Out: the caller's unit per flow unit.
 * Example: this plant's bed (m per m3/h) times 25 m3/h is 0.42 m, the clean media at 5 m/h and 20 degC (§3.4).
 */
function wwPhMediaA20(bed) {
  const mu = waterViscosity(20)
  const dEff = bed.psi * bed.d
  const perV = (180 * mu * (1 - bed.eps) ** 2) / (bed.rho * bed.g * bed.eps ** 3 * dEff * dEff)
  return perV * bed.velPerFlow * bed.depth * bed.outPerM
}

/**
 * A filter's head-loss law in two terms: dP = a Q + b Q^2.
 * In: bed (as wwPhMediaA20, plus beta and nozzleK), sigmaEff (g/m2), water temperature (degC). Out: { a, b }: a is
 * laminar (Carman-Kozeny with mu(T)) and grows as (1 + beta sigma) (Ives); b is the underdrain and nozzles.
 * Example: at sigma_T and 15 degC this plant's a 25 + b 25^2 is 1.94 m, the terminal head loss.
 */
function wwPhFilterCoefficients(bed, sigmaEff, tC) {
  const a = wwPhMediaA20(bed) * (waterViscosity(tC) / waterViscosity(20)) * (1 + bed.beta * Math.max(0, sigmaEff))
  return { a, b: bed.nozzleK }
}

/**
 * A filter's differential pressure. In: bed, flow, sigmaEff, temperature. Out: a Q + b Q^2 in the bed's units.
 * Example: this plant's DPT at half the flow over its DPT at the full flow lies in 0.40-0.50 (P11).
 */

/**
 * The deposit as the head loss sees it (WTP-B's law, generalised).
 * In: fouling { gain }, sigma (recoverable, g/m2), sigmaIrr (irrecoverable, g/m2), fouling wear (0..1). Out: g/m2.
 */
function wwPhEffectiveDeposit(foul, sigma, sigmaIrr, w) {
  return Math.max(0, sigma) * (1 + foul.gain * Math.max(0, w)) + Math.max(0, sigmaIrr)
}

/**
 * The fluidised bed's pressure drop: (rho_s - rho) (1 - eps) g L, its buoyant weight per area (Kunii and Levenspiel).
 * In: bed { rhoS, rho, eps, depth, g, outPerM }. Out: in the bed's output unit. Example: 0.67 m (0.066 bar) here.
 */
function wwPhFluidisedDp(bed) {
  return ((bed.rhoS - bed.rho) * (1 - bed.eps) * bed.depth * bed.outPerM) / bed.rho
}

// --- equipment specs ---------------------------------------------------------------------------------------------

// pump curves H = h0 s^2 - k Q^2 (m, m3/h; §3.2, §3.4, §3.7), shaft power s^3 p0W + s^2 cW Q (W), with the shut-off
// power 40 % of the full-speed duty power (Karassik §2.1: 35-45 %) and the pair fitted to the contract's figures:
// P-101 2.4 kW at 91 % and 60 m3/h; P-203 2.7 kW at 100 m3/h (7.0 m at eta 0.70); P-501 11.7 kW at 93 % and 70 m3/h.
// NPSHr = s^2 (a + b (Q/s)^2): about 2.5 m at a 65-160 class pump's duty (§3.2 [Assumed]).
const WW_PH_PUMPS = {
  P101: { h0: 15.0, k: 7.14e-4, p0W: 1331, cW: 28.12, npshA: 1.5, npshB: 2.3e-4 },
  P203: { h0: 10.0, k: 3.0e-4, p0W: 1080, cW: 16.2, npshA: 1.5, npshB: 1.0e-4 },
  P501: { h0: 60.0, k: 1.6e-3, p0W: 6555, cW: 106.2, npshA: 2.0, npshB: 1.5e-4 },
}

// cavitation (WTP-B's law): onset at a 0.5 m margin, full at -1.0 m; the head falls 15 % fully developed; lags 10 s.
// Air: a pump loses its prime past 30 % of the entrainment scale (Karassik §2.3) and primes again only when stopped
// with its suction submerged; the air state lags 3 s.
const WW_PH_CAV = { onsetM: 0.5, fullM: -1.0, headCut: 0.15, tauS: 10, airTauS: 3, airLock: 0.3, burstPerS: 2, burstG: 0.015, burstTauS: 1.0 }

// motors (IEC 60034-1 [Assumed: catalogue values]): rated voltage and current, magnetising current 35 % of rated,
// no-load (core, friction, fan) loss at full speed, kCu = 3 R (W per A^2), and the wear current rise (+3 % from w 0.6)
const WW_PH_BEARING_CUR = { bearingCurrent: 0.03, bearingCurrentOnset: 0.6, bearingHeatW: 0, bearingHeatOnset: 0.5 }
const WW_PH_MOTORS = {
  // 4 kW 4-pole (P-101A/B on VFDs, P-203 DOL): I_rated 8.2 A
  M4KW: { vN: 400, iRated: 8.2, iMag: 2.87, noLoadW: 150, kCu: 3.7, loadLossFrac: 0, ...WW_PH_BEARING_CUR },
  // 15 kW 2-pole (P-501A/B on VFDs): I_rated 27.5 A
  M15KW: { vN: 400, iRated: 27.5, iMag: 9.6, noLoadW: 400, kCu: 0.93, loadLossFrac: 0, ...WW_PH_BEARING_CUR },
  // 7.5 kW (B-204, DOL): I_rated 14.7 A
  M7KW5: { vN: 400, iRated: 14.7, iMag: 5.1, noLoadW: 250, kCu: 2.08, loadLossFrac: 0, ...WW_PH_BEARING_CUR },
  // 0.37 kW 4-pole (M-103 on VFD-103): I_rated 1.0 A, I_mag 0.35 A (§5.1, R9). At a quarter load the rotor and stray
  // losses scale with load (loadLossFrac), which puts the current at about 0.50 A at 96 W of shaft and +9 % worn.
  M037: { vN: 400, iRated: 1.0, iMag: 0.35, noLoadW: 5, kCu: 30, loadLossFrac: 0.6, bearingCurrent: 0, bearingCurrentOnset: 0.6, bearingHeatW: 0, bearingHeatOnset: 0.5 },
}

// condition monitoring per machine (§5.1, §7.7). velRange and hfRange are the per-run healthy levels at sRef (drawn
// inside §7.7's healthy targets and zone A); velAlarm/velTrip are the zone B/C and C/D limits the wear crosses at
// w 0.65 and 0.90; hfAlarm is crossed at w 0.40; tbrgRise the healthy bearing-housing rise over ambient at sRef.
// sRef is the machine's usual running speed. ISO 10816-7 category I (P-101, P-501), category II (P-203); ISO 10816-3
// group 2 rigid as B-204's stand-in (physics.md [Verify]).
const WW_PH_CONDITION = {
  P101: { sRef: 0.8, velRange: [1.2, 1.6], velNominal: 1.4, velAlarm: 4.0, velTrip: 6.6, hfRange: [0.15, 0.25], hfNominal: 0.2, hfAlarm: 1.0, tbrgRise: [27, 33], rpmFull: 1450 },
  P203: { sRef: 1.0, velRange: [1.75, 2.25], velNominal: 2.0, velAlarm: 5.1, velTrip: 8.5, hfRange: [0.15, 0.25], hfNominal: 0.2, hfAlarm: 1.0, tbrgRise: [27, 33], rpmFull: 1450 },
  P501: { sRef: 0.86, velRange: [1.2, 1.6], velNominal: 1.4, velAlarm: 4.0, velTrip: 6.6, hfRange: [0.15, 0.25], hfNominal: 0.2, hfAlarm: 1.0, tbrgRise: [27, 33], rpmFull: 2900 },
  B204: { sRef: 1.0, velRange: [0.85, 1.15], velNominal: 1.0, velAlarm: 2.8, velTrip: 4.5, hfRange: [0.15, 0.25], hfNominal: 0.2, hfAlarm: 1.0, tbrgRise: [27, 33], rpmFull: 2900 },
  // M-103: no ISO class; VEL 1.0-2.0 and the gear-mesh band 0.3-0.6 mm/s healthy; GMF crosses 1.5 mm/s at w 0.55
  M103: { sRef: 0.67, velRange: [1.2, 1.8], velNominal: 1.5, gmfRange: [0.35, 0.55], gmfNominal: 0.45, gmfAlarm: 1.5, gmfCrossW: 0.55 },
}

/**
 * The HF channel's vibration spec for a machine (wwPhVibration's form): broadband healthy content at 3 kHz, the
 * bearing's impacts calibrated to cross the 1.0 g alarm at w 0.40 from the nominal baseline, cavitation and dry
 * running content.
 * In: cm (a WW_PH_CONDITION entry). Out: the vib spec. Example: wwPhHfSpec(WW_PH_CONDITION.P101).bearingG is 3.87 g.
 */
function wwPhHfSpec(cm) {
  const hfCrossW = 0.4
  return {
    sNom: cm.sRef,
    baseIdle: 0.4,
    stoppedG: 0.01,
    stoppedVel: 0.05,
    baseHz: 3000,
    cavRise: 0.15,
    cavHz: 1000,
    // developed cavitation adds broadband velocity (about 1.5 mm/s at full intensity) [Assumed]
    cavVelMmS: 1.5,
    bearingG: Math.sqrt(cm.hfAlarm * cm.hfAlarm - cm.hfNominal * cm.hfNominal) / Math.pow(hfCrossW, 1.5),
    bearingHz: 3000,
    bearingMod: 0.1,
    bearingModHz: 0.07,
    imbalanceG: 0,
    imbalanceExp: 4,
    rpmFull: cm.rpmFull,
    dryG: 0.6,
    dryHz: 200,
    g: WW_PH.G,
  }
}

// each monitored machine's HF spec, built once
const WW_PH_HF = Object.fromEntries(['P101', 'P203', 'P501', 'B204'].map((k) => [k, wwPhHfSpec(WW_PH_CONDITION[k])]))

/**
 * A rotating machine's three condition channels before the RMS scatter and the transmitter (§5.1, §5.4).
 * In: cm, hf (wwPhHfSpec), the run's levels { vel, hf } at sRef, speed, running, bearing wear, cav, air, burst (g), t.
 * Out: { hfG, velMmS }: HF is wwPhVibration's acceleration (bearing impacts from w 0.1, as w^1.5 x speed); the
 * velocity adds in quadrature the healthy level (scaled like the HF base with speed), the bearing tones from w 0.4
 * (wwPhBearingVelocity) and the cavitation and dry-running content at their own frequencies.
 * Example: a healthy P-101 at its reference speed reads its drawn levels, about 1.5 mm/s and 0.2 g.
 */
function wwPhConditionChannels(cm, hf, levels, speed, running, bearing, cav, air, burst, t) {
  if (!running) return { hfG: hf.stoppedG, velMmS: hf.stoppedVel }
  const v = wwPhVibration(hf, speed, true, levels.hf, bearing, 0, cav, air, burst, t)
  const rel = wtpClamp(speed, 0, 1.2) / hf.sNom
  const base = levels.vel * (hf.baseIdle + (1 - hf.baseIdle) * rel * rel)
  const toVel = (accG, hz) => (accG * WW_PH.G * 1000) / (2 * Math.PI * hz)
  const cavV = hf.cavVelMmS * wtpClamp(cav, 0, 1) + toVel(burst, hf.dryHz)
  const dryV = toVel(hf.dryG * wtpClamp(air, 0, 1) * rel * rel, hf.dryHz)
  const bear = wwPhBearingVelocity(cm, bearing, speed)
  return { hfG: v.accG, velMmS: Math.sqrt(base * base + bear * bear + cavV * cavV + dryV * dryV) }
}

/**
 * The bearing housing temperature a machine settles at (§5.1).
 * In: cm, the run's healthy rise (K at sRef), speed, running, bearing wear, air. Out: degC. Healthy: ambient + rise
 * (s/sRef); wear adds up to 25 K from w 0.5 (friction); dry running adds up to 20 K. A stopped machine settles at
 * ambient. The caller lags it with tau 20 min.
 */
function wwPhBearingTempTarget(cm, rise, speed, running, bearing, air) {
  const P = WW_PH
  if (!running) return P.AMBIENT_C
  const s = Math.max(0, speed)
  const wear = P.TBRG_WEAR_K * wtpClamp((bearing - P.TBRG_WEAR_ONSET) / (1 - P.TBRG_WEAR_ONSET), 0, 1)
  return P.AMBIENT_C + rise * (s / cm.sRef) + wear + P.TBRG_DRY_K * wtpClamp(air, 0, 1) * s * s
}

/**
 * M-103's gear-mesh band and velocity (§5.1): GMF rises in proportion to w from w 0.1 and crosses 1.5 mm/s at w 0.55
 * from the nominal level; the overall velocity rises by a quarter of the GMF rise; past w 0.9 tooth-skip bursts.
 * In: cm (M103), the run's levels { vel, gmf }, the reel's speed fraction, running, w, skip (the burst now, 0..1).
 * Out: { gmfMmS, velMmS }. Both scale with speed over the reference 67 %.
 */
function wwPhGearChannels(cm, levels, speed, running, w, skip) {
  const P = WW_PH
  if (!running) return { gmfMmS: 0.02, velMmS: 0.05 }
  const rel = Math.max(0, speed) / cm.sRef
  const slope = (cm.gmfAlarm - cm.gmfNominal) / (cm.gmfCrossW - P.GMF_ONSET)
  const rise = slope * Math.max(0, w - P.GMF_ONSET)
  return {
    gmfMmS: (levels.gmf + rise) * rel + P.SKIP_GMF_MM_S * skip,
    velMmS: (levels.vel + 0.25 * rise) * rel + P.SKIP_VEL_MM_S * skip,
  }
}

// --- wear paths and health (§5.2, P20, P24) -------------------------------------------------------------------------

// the wear modes: [mode, machine, default life in running hours (in-service hours for a filter)]
const WW_PH_WEAR_MODES = [
  ['P101A_BEARING', 'P101A', 12],
  ['P101B_BEARING', 'P101B', 12],
  ['P203_BEARING', 'P203', 3],
  ['P501A_BEARING', 'P501A', 12],
  ['P501B_BEARING', 'P501B', 12],
  ['B204_BEARING', 'B204', 1],
  ['M103_GEARBOX', 'M103', 12],
  ['P102_DIAPHRAGM', 'P102', 12],
  ['P401A_DIAPHRAGM', 'P401A', 12],
  ['P401B_DIAPHRAGM', 'P401B', 12],
  ['F201A_FOULING', 'F201A', 48],
  ['F201B_FOULING', 'F201B', 48],
  ['B204_FILTER', 'B204', 1],
]
// the machines that carry health labels (§5.2), and those with a SIM_<M>_TRIP (§5.6)
const WW_PH_HEALTH_MACHINES = ['P101A', 'P101B', 'P203', 'P501A', 'P501B', 'B204', 'M103', 'P102', 'P401A', 'P401B', 'F201A', 'F201B']
// the drives: VFD (a speed reference, a fault relay), DOL, or a metering pump (a stroke rate)
const WW_PH_DRIVES = {
  P101A: 'vfd', P101B: 'vfd', P501A: 'vfd', P501B: 'vfd', M103: 'vfd', P203: 'dol', B204: 'dol', P102: 'meter', P401A: 'meter', P401B: 'meter',
}

/**
 * A wear path drawn once at the start (§5.2): W0 until the onset, then the shape over the life to w = 1.
 * In: { w0, onsetH, lifeH, shape } (shape 0 linear, 1 exponential, 2 linear with jumps), rng (the wear stream).
 * Out: { w0, onsetH, lifeH, shape, jumps: [{ u, dw }], slope }. With jumps (2-4 of 0.05-0.15, at u in 0.1-0.9) the
 * slope is scaled so w reaches 1 exactly at the end of the life. The rng is drawn the same number of times whatever
 * the shape, so one mode's shape never changes another mode's path.
 * Example: wwPhWearPath({ w0: 0, onsetH: 0, lifeH: 12, shape: 0 }, rng) reaches 0.5 after 6 running hours.
 */
function wwPhWearPath(o, rng) {
  const P = WW_PH
  const n = P.JUMPS_MIN + Math.floor(rng() * (P.JUMPS_MAX - P.JUMPS_MIN + 1))
  const drawn = []
  for (let i = 0; i < P.JUMPS_MAX; i++) drawn.push({ u: 0.1 + 0.8 * rng(), dw: P.JUMP_MIN + (P.JUMP_MAX - P.JUMP_MIN) * rng() })
  const w0 = wtpClamp(o.w0 ?? 0, 0, 0.95)
  let jumps = o.shape === 2 ? drawn.slice(0, n).sort((a, b) => a.u - b.u) : []
  const room = 1 - w0
  const total = jumps.reduce((s, j) => s + j.dw, 0)
  // the jumps take at most half of what is left, so the slope stays positive
  if (total > 0.5 * room) jumps = jumps.map((j) => ({ u: j.u, dw: (j.dw * 0.5 * room) / total }))
  const jumpSum = jumps.reduce((s, j) => s + j.dw, 0)
  return { w0, onsetH: Math.max(0, o.onsetH ?? 0), lifeH: Math.max(1e-6, o.lifeH), shape: o.shape ?? 0, jumps, slope: room - jumpSum }
}

/**
 * The wear on a path after tau running hours since the enable.
 * In: the path, tau (h). Out: w (0..1). Example: a linear 12 h path from 0 gives 0.25 at 3 h; w is 1 from the end of
 * its life on.
 */
function wwPhWearAt(path, tauH) {
  if (tauH < path.onsetH) return path.w0
  const u = Math.min(1, (tauH - path.onsetH) / path.lifeH)
  if (u >= 1) return 1
  const room = 1 - path.w0
  if (path.shape === 1) return path.w0 + (room * (Math.exp(3 * u) - 1)) / (Math.exp(3) - 1)
  let w = path.w0 + path.slope * u
  for (const j of path.jumps) if (u >= j.u) w += j.dw
  return Math.min(1, w)
}

/**
 * The health state of a wear value (§5.2): 0 healthy (w < 0.10), 1 degrading (< 0.60), 2 warning (< 1.0), 3 failed,
 * 4 maintenance (inside a window, whatever w is).
 * In: w, inMaintenance. Out: INT 0-4. Example: wwPhHealth(0.65, false) is 2.
 */
function wwPhHealth(w, inMaint) {
  const P = WW_PH
  if (inMaint) return 4
  if (w >= 1) return 3
  if (w >= P.W_WARNING) return 2
  if (w >= P.W_ONSET) return 1
  return 0
}

/**
 * The running hours left until w reaches 1 on the drawn path (§5.2).
 * In: the path, tau (h), enabled. Out: h, or -1 while no wear process is active (the enable off, or before the onset).
 * Example: a linear 12 h path with no onset gives 9 h at tau 3 h.
 */
function wwPhRul(path, tauH, enabled) {
  if (!enabled || tauH < path.onsetH) return -1
  return Math.max(0, path.onsetH + path.lifeH - tauH)
}

// --- the plant's fixed pieces, built once ------------------------------------------------------------------------

// the filter bed in this plant's units: flows in m3/h on 5 m2, heads in metres of water
const WW_PH_BED = {
  d: WW_PH.SAND_D_M,
  eps: WW_PH.SAND_EPS,
  psi: WW_PH.SAND_PSI,
  depth: WW_PH.SAND_DEPTH_M,
  rho: WW_PH.RHO,
  rhoS: WW_PH.SAND_RHO,
  g: WW_PH.G,
  velPerFlow: 1 / WW_PH_S_PER_H / WW_PH.FILTER_AREA_M2,
  outPerM: 1,
  beta: WW_PH.FILTER_BETA,
  nozzleK: WW_PH.FILTER_NOZZLE_K,
}
const WW_PH_FOULING = { gain: WW_PH.FOULING_GAIN }

// the drain line's orifice term as a head on the flow (m per (m3/h)^2): h = Q^2 / (2 g (C_d A)^2)
const WW_PH_DRAIN_ORIFICE_K = 1 / (2 * WW_PH.G * (WW_PH.DRAIN_CDA_M2 * WW_PH_S_PER_H) ** 2)
// HV-203 and the wash path without the drain's orifice term, which the filter level carries (§3.4: 100 m3/h at 75 %)
const WW_PH_P203_K_HV = WW_PH.P203_SYSTEM_K - WW_PH_DRAIN_ORIFICE_K

// the filter valves and the machines in a fixed order
const WW_PH_FILTERS = ['A', 'B']
const WW_PH_FILTER_VALVES = ['210', '211', '212', '213', '214', '215']
const WW_PH_VALVES = ['XV101', ...WW_PH_FILTERS.flatMap((x) => WW_PH_FILTER_VALVES.map((v) => `XV${v}${x}`))]
const WW_PH_MACHINE_IDS = ['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B']
// the condition class of each monitored machine
const WW_PH_COND_OF = { P101A: 'P101', P101B: 'P101', P203: 'P203', B204: 'B204', P501A: 'P501', P501B: 'P501', M103: 'M103' }
const WW_PH_MOTOR_OF = { P101A: 'M4KW', P101B: 'M4KW', P203: 'M4KW', B204: 'M7KW5', P501A: 'M15KW', P501B: 'M15KW', M103: 'M037' }
// the wear modes that fail their machine at w = 1 (a motor-driven machine trips; §5.2)
const WW_PH_FAILING_MODES = new Set(['P101A_BEARING', 'P101B_BEARING', 'P203_BEARING', 'P501A_BEARING', 'P501B_BEARING', 'B204_BEARING', 'M103_GEARBOX', 'P102_DIAPHRAGM', 'P401A_DIAPHRAGM', 'P401B_DIAPHRAGM'])

/**
 * The jar-test optimum dose and the coagulation efficiency (P10).
 * In: the delivered dose (mg/L), the raw turbidity (NTU). Out: { dOpt, eff }: D_opt = clamp(5 + 1.0 NTU, 8, 40);
 * e = (1 - exp(-3 D/D_opt)) / (1 - exp(-3)), clamped 0..1. Example: at D_opt e is 1; at 0 it is 0.
 */
function wwPhCoagulation(doseMgL, ntu) {
  const P = WW_PH
  const dOpt = wtpClamp(P.DOSE_A + P.DOSE_B * Math.max(0, ntu), P.DOSE_MIN, P.DOSE_MAX)
  const eff = wtpClamp((1 - Math.exp((-P.COAG_EXP * Math.max(0, doseMgL)) / dOpt)) / (1 - Math.exp(-P.COAG_EXP)), 0, 1)
  return { dOpt, eff }
}

/**
 * The ripe-bed pass fraction (P10): 0.50 - (0.50 - 0.015 m_floc) e, with m_floc = 1 + (1 - f_floc) (P9).
 * In: the coagulation efficiency e (0..1), f_floc (0.3..1). Out: 0..1. Example: e 1 and f_floc 1 give 0.015;
 * e 1 with the mixer stopped (f_floc 0.3) gives 0.0255; e 0 gives 0.50.
 */
function wwPhCoagulatedPass(eff, fFloc) {
  const P = WW_PH
  const mFloc = 1 + (1 - wtpClamp(fFloc, P.FLOC_MIN, 1))
  return P.PASS_RAW - (P.PASS_RAW - P.PASS_OPT * mFloc) * wtpClamp(eff, 0, 1)
}

/**
 * The bed's own breakthrough on top of the coagulated pass (v2's law, past 1.3 sigma_T).
 * In: the coagulated pass, sigmaEff (g/m2). Out: the pass, clamped 0..1.
 */
function wwPhFilterPass(coagPass, sigmaEff) {
  const P = WW_PH
  const brk = P.BREAK_FRACTION * P.SIGMA_T
  const over = Math.max(0, sigmaEff - brk) / brk
  return wtpClamp(coagPass + P.BREAK_GAIN * over * over, 0, 1)
}

/**
 * The paddle reel's power, G and Gt, and the floc factor (Camp 1955; Camp and Stein 1943; P9).
 * In: the reel's speed fraction (of 7.8 rpm), the water temperature, the tank volume (m3), the flow through (m3/h).
 * Out: { tipMs, powerW, g, gt, fFloc }. P = 1/2 Cd rho A_p (k pi D N)^3; G = sqrt(P / (mu V)); Gt = G V/Q;
 * f_floc = max(0.3, min(1, Gt / 6e4)). Example: 67 % at 15 degC in 31.8 m3 gives 90 W and G 50 /s.
 */
function wwPhFlocculator(speed, tC, volM3, flowM3h) {
  const P = WW_PH
  const rpm = (Math.max(0, speed) * P.M103_MOTOR_RPM) / P.M103_GEAR_RATIO
  const tipMs = (Math.PI * P.REEL_D_M * rpm) / 60
  const powerW = 0.5 * P.PADDLE_CD * P.RHO * P.PADDLE_AREA_M2 * Math.pow(P.PADDLE_K * tipMs, 3)
  const vol = Math.max(1, volM3)
  const g = Math.sqrt(powerW / (waterViscosity(tC) * vol))
  const gt = flowM3h > 0.01 ? (g * vol * WW_PH_S_PER_H) / flowM3h : g > 0 ? Infinity : 0
  const fFloc = Math.max(P.FLOC_MIN, Math.min(1, gt / P.FLOC_GT_FULL))
  return { tipMs, powerW, g, gt, fFloc }
}

/**
 * The static mixer's head loss, contact time and G (MWH ch. 9; P8).
 * In: the flow (m3/h), the water temperature. Out: { headM, timeS, g }: h_L = K v^2 / 2g, t = L / v,
 * G = sqrt(g h_L / (nu t)). Example: 62 m3/h at 15 degC gives 0.45 m and G about 3000 /s (§3.3).
 */
function wwPhStaticMixer(flowM3h, tC) {
  const P = WW_PH
  const area = (Math.PI * P.MX_BORE_M * P.MX_BORE_M) / 4
  const v = Math.max(0, flowM3h) / WW_PH_S_PER_H / area
  if (!(v > 0)) return { headM: 0, timeS: Infinity, g: 0 }
  const headM = (P.MX_K * v * v) / (2 * P.G)
  const timeS = P.MX_LENGTH_M / v
  const nu = waterViscosity(tC) / P.RHO
  return { headM, timeS, g: Math.sqrt((P.G * headM) / (nu * timeS)) }
}

/**
 * Chlorine bulk decay (AWWA M20 Arrhenius form): k = K20 THETA^(T - 20).
 * In: the water temperature. Out: 1/s. Example: 15 degC gives 0.102 /h, 25 degC 0.22 /h (§3.6).
 */
function wwPhClDecayPerS(tC) {
  return (WW_PH.CL_K20_PER_H * Math.pow(WW_PH.CL_THETA, tC - 20)) / WW_PH_S_PER_H
}

/**
 * The clear-well's water above the floor and in total, from its level (§3.6).
 * In: the level h (m above the floor, down to -1.0 in the sump). Out: { above, total, sump } in m3.
 * Example: 2.25 m gives 216 m3 above the floor and 218.25 m3 in all.
 */
function wwPhCwVolumes(h) {
  const P = WW_PH
  const sumpDepth = P.CW_SUMP_FLOOR_M
  if (h <= 0) {
    const sump = P.CW_SUMP_AREA_M2 * Math.max(0, h - sumpDepth)
    return { above: 0, total: sump, sump }
  }
  const sump = P.CW_SUMP_AREA_M2 * -sumpDepth
  return { above: P.CW_AREA_M2 * h, total: sump + P.CW_AREA_M2 * h, sump }
}

/**
 * The clear-well's level from its total volume (the inverse of wwPhCwVolumes). In: m3. Out: m above the floor.
 */
function wwPhCwLevel(total) {
  const P = WW_PH
  const sumpFull = P.CW_SUMP_AREA_M2 * -P.CW_SUMP_FLOOR_M
  if (total <= sumpFull) return P.CW_SUMP_FLOOR_M + Math.max(0, total) / P.CW_SUMP_AREA_M2
  return (total - sumpFull) / P.CW_AREA_M2
}

/**
 * The five compartments' volumes at a level: a fifth of the water above the floor each, the sump in compartment 5.
 * In: h (m). Out: [V1..V5] in m3. Example: at 2.25 m, 43.2 m3 each and 45.45 m3 in compartment 5.
 */
function wwPhCompartments(h) {
  const v = wwPhCwVolumes(h)
  const n = WW_PH.CW_COMPARTMENTS
  const out = []
  for (let k = 0; k < n; k++) out.push(v.above / n + (k === n - 1 ? v.sump : 0))
  return out
}

/**
 * A filter's downward flow at a water level, through its bed and its two outlet paths (P3, P11).
 * In: z (m), a and b (the bed's law, m per m3/h and per (m3/h)^2), the outlet and filter-to-waste valve positions.
 * Out: { total, service, waste }: z - 5.2 = a Q + (b + K_out) Q^2, with the two branches in parallel, each a short
 * pipe plus a valve that adds VALVE_K (1/pos^2 - 1) as it shuts. Both shut: no flow.
 */
function wwPhFilterOutflow(z, a, b, posOut, posWaste) {
  const P = WW_PH
  const head = z - P.FILTER_WEIR_Y
  const branch = (pos) => (pos > 0 ? P.FILTER_PIPE_K + P.FILTER_VALVE_K * (1 / (pos * pos) - 1) : Infinity)
  const k1 = branch(posOut)
  const k2 = branch(posWaste)
  const c1 = Number.isFinite(k1) ? 1 / Math.sqrt(k1) : 0
  const c2 = Number.isFinite(k2) ? 1 / Math.sqrt(k2) : 0
  if (!(head > 0) || c1 + c2 <= 0) return { total: 0, service: 0, waste: 0 }
  const kOut = 1 / ((c1 + c2) * (c1 + c2))
  const A = b + kOut
  const q = (-a + Math.sqrt(a * a + 4 * A * head)) / (2 * A)
  return { total: q, service: (q * c1) / (c1 + c2), waste: (q * c2) / (c1 + c2) }
}

/**
 * A filter's equilibrium level at a flow and deposit, both outlet valves as given (§3.4: z = 5.2 + a Q + b' Q^2).
 * In: the flow (m3/h), sigmaEff (g/m2), temperature, the outlet valve open (default true). Out: z (m).
 * Example: deposit 0.25 sigma_T at 16.1 m3/h and 15 degC gives about +5.78.
 */
function wwPhFilterLevel(flow, sigmaEff, tC) {
  const P = WW_PH
  const { a, b } = wwPhFilterCoefficients(WW_PH_BED, sigmaEff, tC)
  return P.FILTER_WEIR_Y + a * flow + (b + P.FILTER_PIPE_K) * flow * flow
}

/**
 * The drain-down flow over the trough lip through XV-214 (P13): min(C_w L h^1.5, C_d A sqrt(2 g h)) x the valve.
 * In: z (m), XV-214's position. Out: m3/h. Example: 1.6 m over the lip gives about 240 m3/h.
 */
function wwPhDrainFlow(z, pos) {
  const P = WW_PH
  const h = z - P.FILTER_LIP_Y
  if (!(h > 0) || !(pos > 0)) return 0
  const weir = P.WEIR_CW * P.DRAIN_LIP_L_M * Math.pow(h, 1.5)
  const orifice = P.DRAIN_CDA_M2 * pos * Math.sqrt(2 * P.G * h)
  return Math.min(weir, orifice) * WW_PH_S_PER_H
}

/**
 * The shaft load that makes a motor draw a given current (inverts wwPhMotorElectrical by bisection).
 * In: the motor spec, speed, the current (A). Out: W. Used for B-204's dead-headed load (§3.4: 1.5 x rated).
 */
function wwPhShaftForCurrent(motor, speed, current) {
  return wwPhSolveFalling((w) => current - wwPhMotorElectrical(motor, speed, true, w, 0, 1).current, 0, 1e6)
}

/**
 * One step of a chain of stirred compartments for a conservative tracer (no reaction).
 * In: masses (array, mutated), volumes after the step (L), the flows out of each compartment (l/min), the inflow
 * of tracer into the first (units per min), dt. Out: the tracer that left the last compartment in this step.
 * A compartment with almost no water passes everything on. Used for the NaOCl base and the alum's alkalinity.
 */
function wwPhTracerChain(mass, volsL, flowsLpm, inPerMin, dt) {
  let carried = (inPerMin / 60) * dt
  for (let k = 0; k < mass.length; k++) {
    let m = mass[k] + carried
    let left
    if (volsL[k] < 500) left = m
    else left = Math.min(m, (m / volsL[k]) * (Math.max(0, flowsLpm[k]) / 60) * dt)
    m -= left
    mass[k] = m
    carried = left
  }
  return carried
}

// --- the plant: start state ---------------------------------------------------------------------------------------

/**
 * The start-condition value of a SIM_ input: the input when it is above 0, else the default (§5.5).
 * In: sim (a reader from tag to number), the tag, the default. Out: a number.
 */
function wwPhStart(sim, tag, dflt) {
  const v = sim(tag)
  return v > 0 ? v : dflt
}

/**
 * A fresh plant at the start state of its start conditions (P23, §5.5, §7.6).
 * In: params { seed, rawTurbidityNtu, waterTempC, t102StartPct, t401StartPct } (the part's), sim (tag -> number,
 * the SIM_ inputs as they stand on step 0; an absent tag reads 0). Out: the state wwPhStep advances.
 * The demand is D(0) x SIM_DEMAND_SCALE, the production max(30, that), split equally between the filters; the filter
 * levels sit at equilibrium for their start deposits, T-103 at its weir, the clear-well chlorine at steady state for
 * 1.0 mg/L in compartment 5. The motors start stopped; the duty machines' bearings start warm. No random draw shapes
 * this state: the three seeded streams only draw the run's machine levels, calibration errors and wear paths.
 * Example: const plant = wwPhCreatePlant({ seed: 1 }, () => 0) is the default family of §7.6.
 */
function wwPhCreatePlant(params, sim) {
  const P = WW_PH
  const p = params || {}
  const seed = wwPhStart(sim, 'SIM_SEED', p.seed ?? 1)
  const rngP = seededRng(seed * 3 + 1)
  const rngI = seededRng(seed * 3 + 2)
  const rngW = seededRng(seed * 3 + 3)
  const tempC = wwPhStart(sim, 'SIM_WATER_TEMP', p.waterTempC ?? 15)
  const ntu = wwPhStart(sim, 'SIM_RAW_TURBIDITY', p.rawTurbidityNtu ?? 5)
  const scale = wwPhStart(sim, 'SIM_DEMAND_SCALE', 1)
  const d0 = wwPhDemand(0, scale)
  const prod = Math.max(P.PROD_MIN_M3H, d0)
  const t101Pct = wtpClamp(wwPhStart(sim, 'SIM_T101_0', 60), 0, 100)
  const t301Pct = wtpClamp(wwPhStart(sim, 'SIM_T301_0', 75), 0, 100)
  const z101 = (t101Pct / 100) * P.T101_SPAN_M
  const hCw = (t301Pct / 100) * P.CW_SPAN_M

  // filters: deposits as a fraction of sigma_T, levels at equilibrium for half the production each
  const filters = {}
  for (const x of WW_PH_FILTERS) {
    const frac = wtpClamp(wwPhStart(sim, `SIM_DEPOSIT_${x}0`, x === 'A' ? 0.25 : 0.65), 0, 2)
    const sigma = frac * P.SIGMA_T
    filters[x] = { z: wwPhFilterLevel(prod / 2, sigma, tempC), sigma, irr: 0, ripen: 0, scourS: 0, washS: 0, washing: false, ntuSensed: 0, sigmaEff: sigma }
  }

  // T-103 full to its weir with the head the production needs over it; its CSTR at the inflow's quality
  const weirHead = Math.pow(prod / WW_PH_S_PER_H / (P.WEIR_CW * P.T103_WEIR_L_M), 2 / 3)
  const dose = wwPhCoagulation(0, ntu).dOpt

  // the clear-well's chlorine at steady state for 1.0 mg/L in compartment 5 at these flows, decay at this temperature
  const vols = wwPhCompartments(hCw)
  const n = P.CW_COMPARTMENTS
  const flows = []
  for (let k = 0; k <= n; k++) flows.push(((n - k) * prod + k * d0) / n)
  const kd = wwPhClDecayPerS(tempC) * WW_PH_S_PER_H
  const conc = new Array(n + 1)
  conc[n] = 1.0
  for (let k = n; k >= 1; k--) conc[k - 1] = (conc[k] * (flows[k] + kd * vols[k - 1])) / flows[k - 1]
  const cIn = conc[0]
  const demandMg = P.CL_DEMAND_BASE + P.CL_DEMAND_PER_NTU * ntu * P.PASS_OPT
  const baseEqPerL = (cIn + demandMg) / P.CL2_MG_PER_MOL
  const alkDefEqPerL = (P.ALK_PER_ALUM * dose) / P.ALK_MG_PER_EQ
  const carb = rawCarbonate(P.ALKALINITY_MG, P.PH_RAW)
  const ph0 = phFromAlkalinity(carb.alkEq - alkDefEqPerL + baseEqPerL, carb.cT)

  // the machines: stopped; the run's healthy condition levels drawn from the physics stream
  const machines = {}
  const draw = (r) => r[0] + (r[1] - r[0]) * rngP()
  for (const id of WW_PH_MACHINE_IDS) {
    const condKey = WW_PH_COND_OF[id]
    const cm = condKey ? WW_PH_CONDITION[condKey] : null
    const levels = cm ? { vel: draw(cm.velRange), hf: cm.hfRange ? draw(cm.hfRange) : 0, gmf: cm.gmfRange ? draw(cm.gmfRange) : 0 } : null
    const rise = cm && cm.tbrgRise ? draw(cm.tbrgRise) : 0
    machines[id] = { speed: 0, stroke: 0, running: false, tripped: false, failed: false, maint: false, startAge: 99, levels, rise, tbrg: P.AMBIENT_C, est: 0, cav: 0, air: 0, gasLocked: false, burst: 0, skipLeft: 0 }
  }
  // the duty machines of §7.6 have been running: their bearings start at their running temperature
  const s101 = Math.sqrt((P.INTAKE_TOP_M - z101 + (P.INTAKE_K + WW_PH_PUMPS.P101.k) * prod * prod) / WW_PH_PUMPS.P101.h0)
  const h501 = wwPhBarToM(P.P_REF_BAR) + P.OUTLET_Y_M - hCw + (P.WORKS_K + WW_PH_PUMPS.P501.k) * d0 * d0
  const s501 = Math.sqrt(h501 / WW_PH_PUMPS.P501.h0)
  for (const [id, s] of [['P101A', s101], ['P501A', s501]]) {
    const m = machines[id]
    m.tbrg = wwPhBearingTempTarget(WW_PH_CONDITION[WW_PH_COND_OF[id]], m.rise, s, true, 0, 0)
  }

  // wear paths, drawn once from the wear stream in a fixed order (§5.2)
  const wear = {}
  for (const [mode, machine, lifeDefault] of WW_PH_WEAR_MODES) {
    const o = {
      w0: sim(`SIM_${mode}_W0`) > 0 ? sim(`SIM_${mode}_W0`) : 0,
      onsetH: sim(`SIM_${mode}_ONSET_H`) > 0 ? sim(`SIM_${mode}_ONSET_H`) : 0,
      lifeH: sim(`SIM_${mode}_LIFE_H`) > 0 ? sim(`SIM_${mode}_LIFE_H`) : lifeDefault,
      shape: Math.round(wtpClamp(sim(`SIM_${mode}_SHAPE`), 0, 2)),
    }
    const path = wwPhWearPath(o, rngW)
    wear[mode] = { machine, path, spec: o, tau: 0, w: path.w0, enabled: false }
  }

  // instrument calibration errors are drawn by the transmitter layer on first use (wwPhTransmitters)
  const valves = {}
  for (const v of WW_PH_VALVES) valves[v] = 0
  for (const x of WW_PH_FILTERS) {
    valves[`XV210${x}`] = 1
    valves[`XV211${x}`] = 1
  }

  const ctBuckets = Math.round(P.CT_WINDOW_S / P.CT_BUCKET_S)
  const vAbove = wwPhCwVolumes(hCw).above
  const state = {
    t: 0,
    rngP,
    rngI,
    rngW,
    params: { ntu: p.rawTurbidityNtu ?? 5, tempC: p.waterTempC ?? 15 },
    tempC,
    ntu,
    wanderD: 0,
    secondAcc: 0,
    valves,
    machines,
    wear,
    v101: P.T101_AREA_M2 * z101,
    v102L: (P.T102_VOLUME_L * wtpClamp(p.t102StartPct ?? 80, 0, 100)) / 100,
    v103: P.T103_AREA_M2 * (P.T103_WEIR_Y + weirHead - P.T103_FLOOR_Y),
    t103: { ntu, dose },
    filters,
    vcw: wwPhCwVolumes(hCw).total,
    v401L: (P.T401_VOLUME_L * wtpClamp(p.t401StartPct ?? 80, 0, 100)) / 100,
    cl: vols.map((v, k) => conc[k + 1] * v * WW_PH_L_PER_M3),
    base: vols.map((v) => baseEqPerL * v * WW_PH_L_PER_M3),
    alk: vols.map((v) => alkDefEqPerL * v * WW_PH_L_PER_M3),
    carb,
    ph: ph0,
    phAge: 0,
    clInLine: { buf: [cIn], acc: 0 },
    clOutLine: { buf: [1.0], acc: 0 },
    clInSensed: cIn,
    clOutSensed: 1.0,
    phSensed: ph0,
    ntuRawSensed: ntu,
    pOut: P.P_REF_BAR,
    ct: { q: new Float64Array(ctBuckets).fill(d0 * P.CT_BUCKET_S), v: new Float64Array(ctBuckets).fill(vAbove), idx: 0, acc: 0, qCur: 0, vCur: vAbove, qSum: d0 * P.CT_BUCKET_S * ctBuckets, vMinFull: vAbove },
    bias: null,
    health: Object.fromEntries(WW_PH_HEALTH_MACHINES.map((id) => [id, { runH: 0, maint: false, replacedLeft: 0 }])),
    totals: { raw: 0, intake: 0, over101: 0, over103: 0, floc: 0, filterIn: 0, service: 0, waste: 0, wash: 0, overF: 0, backwash: 0, highLift: 0, over301: 0, p102L: 0, p401L: 0, clDosed: 0, clDecayed: 0, clDemanded: 0, clLeft: 0 },
    start: { d0, prod, z101, hCw, s101, s501, cIn },
    out: null,
  }
  for (const x of WW_PH_FILTERS) {
    const f = filters[x]
    f.ntuSensed = ntu * wwPhFilterPass(wwPhCoagulatedPass(1, 1), f.sigma)
  }
  return state
}

// every tag-shaped name the step reads, built once (a template string per read per step is the step's dearest cost)
const WW_PH_N = {
  machine: Object.fromEntries(['P101A', 'P101B', 'P102', 'M103', 'P203', 'B204', 'P401A', 'P401B', 'P501A', 'P501B', 'F201A', 'F201B'].map((id) => [id, { maint: `SIM_${id}_MAINT`, trip: `SIM_${id}_TRIP`, run: `${id}_RUN`, sp: `${id}_SPEED_SP`, diaphragm: `${id}_DIAPHRAGM` }])),
  valve: Object.fromEntries(WW_PH_VALVES.map((v) => [v, { stuck: `SIM_${v}_STUCK`, open: `${v}_OPEN`, isolate: v === 'XV101' ? null : `SIM_F201${v.slice(-1)}_MAINT`, slow: v.startsWith('XV212') }])),
  filter: Object.fromEntries(['A', 'B'].map((x) => [x, { inlet: `XV210${x}`, outlet: `XV211${x}`, wash: `XV212${x}`, air: `XV213${x}`, drain: `XV214${x}`, waste: `XV215${x}` }])),
  enable: Object.fromEntries(WW_PH_WEAR_MODES.map(([mode]) => [mode, `SIM_${mode}`])),
}

// --- the plant: one step -------------------------------------------------------------------------------------------

/**
 * The drives: trips, maintenance, failures, run feedback and speed (P7, §5.2, §5.6).
 * In: the state, cmd (bare command tag -> value), sim, dt. Out: nothing; each state.machines[id] gets running,
 * speed (0..1), stroke (metering pumps), tripped, maint, startAge. A trip latches until SIM_<M>_TRIP is back at 0
 * and the run command has been removed; a VFD then shows its fault relay. A tripped or isolated drive coasts.
 */
function wwPhDrives(state, cmd, sim, dt) {
  const P = WW_PH
  for (const id of WW_PH_MACHINE_IDS) {
    const m = state.machines[id]
    const kind = WW_PH_DRIVES[id]
    const nm = WW_PH_N.machine[id]
    m.maint = sim(nm.maint) >= 0.5
    const tripIn = sim(nm.trip) >= 0.5
    const runCmd = cmd[nm.run] === true
    if (tripIn) m.tripped = true
    else if (m.tripped && !runCmd) m.tripped = false
    const run = runCmd && !m.maint && !m.tripped && !m.failed
    if (run && !m.running) m.startAge = 0
    m.startAge += dt
    m.running = run
    if (kind === 'meter') {
      m.stroke = run ? wtpClamp(cmd[nm.sp] / 100, 0, 1) : 0
      m.speed = run ? 1 : 0
      continue
    }
    if (kind === 'vfd') {
      const target = run ? wtpClamp(cmd[nm.sp] / 100, 0, 1) : 0
      if (run || !(m.tripped || m.maint || m.failed)) m.speed = slew(m.speed, target, P.VFD_RAMP_PER_S, dt)
      else m.speed = lag(m.speed, 0, P.COAST_TAU_S, dt)
    } else {
      m.speed = run ? slew(m.speed, 1, P.DOL_RAMP_PER_S, dt) : lag(m.speed, 0, P.COAST_TAU_S, dt)
    }
    if (m.speed < 1e-4) m.speed = 0
  }
}

/**
 * The valves stroke toward their commands; a stuck valve stays put; an isolated filter's valves shut (§5.2, §5.6).
 * In: the state, cmd, sim, dt. Out: nothing; state.valves holds each position 0..1.
 */
function wwPhValves(state, cmd, sim, dt) {
  const P = WW_PH
  for (const v of WW_PH_VALVES) {
    const nv = WW_PH_N.valve[v]
    if (sim(nv.stuck) >= 0.5) continue
    const isolated = nv.isolate !== null && sim(nv.isolate) >= 0.5
    const target = cmd[nv.open] === true && !isolated ? 1 : 0
    const stroke = nv.slow ? P.XV212_STROKE_S : P.VALVE_STROKE_S
    state.valves[v] = slew(state.valves[v], target, 1 / stroke, dt)
  }
}

/**
 * A centrifugal pump's suction states for this step: cavitation and air, each lagging its cause (P5).
 * In: the machine state, on, the flow, NPSH margin (m), the air share now, the air share with no flow, dt, rng.
 * Out: nothing; m.cav, m.air, m.gasLocked and m.burst move. A pump that draws past the air lock loses its prime
 * and runs dry until it is stopped with its suction submerged.
 */
function wwPhSuction(m, on, flow, margin, airNow, airIdle, dt, rng) {
  const C = WW_PH_CAV
  m.cav = lag(m.cav, on && flow > 0 ? wwPhCavitation(C, margin) : 0, C.tauS, dt)
  if (on && m.air >= C.airLock) m.gasLocked = true
  if (!on && airIdle === 0) m.gasLocked = false
  m.air = lag(m.air, !on ? 0 : m.gasLocked ? 1 : airNow, C.airTauS, dt)
  m.burst *= Math.exp(-dt / C.burstTauS)
  const transition = 4 * m.cav * (1 - m.cav)
  if (transition > 0.05 && rng() < C.burstPerS * transition * dt) m.burst += C.burstG * (1 + rng())
}

/**
 * Advance the works by dt (P1-P24).
 * In: the state (wwPhCreatePlant), cmd (each §6.4 command by bare tag: BOOLs true/false, REALs in %), sim (tag ->
 * number for the SIM_ inputs; absent reads 0), dt (s). Out: the true values of this step, also kept as state.out.
 * The part then turns them into transmitter readings, switches, TRUTH_ labels and the visuals' view.
 * Example: for (;;) { const out = wwPhStep(plant, commands, (t) => simTags[t] ?? 0, 1 / 60) }
 */
function wwPhStep(state, cmd, sim, dt) {
  const P = WW_PH
  const t = state.t + dt
  state.t = t
  const rng = state.rngP
  const tot = state.totals

  // --- the environment: temperature, raw turbidity, demand (§3.8, §5.3) ---
  const tempC = sim('SIM_WATER_TEMP') > 0 ? sim('SIM_WATER_TEMP') : state.params.tempC
  const rawNtu = sim('SIM_RAW_TURBIDITY') > 0 ? sim('SIM_RAW_TURBIDITY') : state.params.ntu
  state.tempC = tempC
  state.ntu = rawNtu
  // the slow random processes step once a second, so a run's path does not depend on dt (P22)
  state.secondAcc += dt
  let seconds = 0
  while (state.secondAcc >= 1) {
    state.secondAcc -= 1
    seconds++
  }
  for (let i = 0; i < seconds; i++) state.wanderD = wander(state.wanderD, P.DEMAND_WANDER, 1, rng)
  const demand = wwPhDemand(t, sim('SIM_DEMAND_SCALE')) * (1 + state.wanderD)

  // --- wear from the last step drives this step's physics ---
  const wearOf = (mode) => state.wear[mode].w
  wwPhDrives(state, cmd, sim, dt)
  wwPhValves(state, cmd, sim, dt)
  const M = state.machines
  const V = state.valves
  const on = (id) => M[id].running && M[id].speed > 0

  // --- T-101 and the intake pumps on one header (§3.2, P4, P5) ---
  const z101 = state.v101 / P.T101_AREA_M2
  const pump101 = WW_PH_PUMPS.P101
  const ids101 = ['P101A', 'P101B']
  const units101 = ids101.map((id) => ({ speed: on(id) ? M[id].speed : 0, headFactor: wwPhHeadFactor(WW_PH_CAV, M[id].cav, M[id].air) }))
  const par101 = wwPhParallelPoint(pump101, units101, P.INTAKE_TOP_M - z101, P.INTAKE_K)
  const rawIn = P.RAW_SUPPLY_M3H * (1 + P.RAW_SUPPLY_SWING * Math.sin((2 * Math.PI * t) / P.DAY_S)) * V.XV101
  const cap101 = P.T101_AREA_M2 * P.T101_OVERFLOW_M
  const s101 = tankStep(state.v101 * WW_PH_L_PER_M3, rawIn * WW_PH_LPM_PER_M3H, par101.total * WW_PH_LPM_PER_M3H, cap101 * WW_PH_L_PER_M3, dt)
  state.v101 = s101.volume / WW_PH_L_PER_M3
  const intake = s101.outflow / WW_PH_LPM_PER_M3H
  const cut101 = par101.total > 0 ? intake / par101.total : 0
  const flow101 = par101.flows.map((q) => q * cut101)
  const over101 = s101.overflow / WW_PH_LPM_PER_M3H
  const sub101 = wwPhMinSubmergence(P.T101_OUTLET_D_M, Math.max(intake, 1) / WW_PH_S_PER_H)
  const depth101 = z101 - P.T101_OUTLET_CL_M
  const npsha101 = wwPhNpshAvailable(z101 - P.P101_EYE_M, P.P101_SUCTION_K * intake * intake, tempC)
  const npshr101 = []
  ids101.forEach((id, i) => {
    const r = wwPhNpshRequired(pump101, flow101[i], M[id].speed)
    npshr101.push(r)
    wwPhSuction(M[id], on(id), flow101[i], npsha101 - r, wwPhAirShare(depth101, sub101), wwPhAirShare(depth101, wwPhMinSubmergence(P.T101_OUTLET_D_M, 0)), dt, rng)
  })
  const air101 = Math.max(M.P101A.air, M.P101B.air)
  const twoPhase101 = Math.max(M.P101A.cav, M.P101B.cav, air101)
  // the discharge header: suction pressure plus the pump head; with no flow the riser's column stands on the NRVs
  const pt101M = P.INTAKE_TOP_M - P.P101_EYE_M + (P.INTAKE_K - P.P101_SUCTION_K) * intake * intake

  // --- P-102, the dose at the mixer and MX-102 (§3.3, P8, P10, P19) ---
  const p102 = M.P102
  const p102Want = p102.running && state.v102L > P.DOSING_TANK_MIN * P.T102_VOLUME_L ? P.P102_CAP_LPH * p102.stroke * (1 - wearOf('P102_DIAPHRAGM')) : 0
  const s102 = tankStep(state.v102L, 0, p102Want / 60, P.T102_VOLUME_L, dt)
  state.v102L = s102.volume
  const p102Lph = s102.outflow * 60
  const doseMix = intake > 0.5 ? (P.ALUM_G_PER_L * p102Lph) / intake : 0
  const coagMix = wwPhCoagulation(doseMix, rawNtu)
  const mixer = wwPhStaticMixer(intake, tempC)

  // --- T-103: a stirred tank to its weir; the paddle reel (§3.3, P9) ---
  const inletsOpen = V.XV210A + V.XV210B
  const y103 = P.T103_FLOOR_Y + state.v103 / P.T103_AREA_M2
  const weirH = y103 - P.T103_WEIR_Y
  let floc = inletsOpen > 0.01 && weirH > 0 ? P.WEIR_CW * P.T103_WEIR_L_M * Math.pow(weirH, 1.5) * WW_PH_S_PER_H : 0
  const vCrest = P.T103_AREA_M2 * (P.T103_WEIR_Y - P.T103_FLOOR_Y)
  floc = Math.min(floc, Math.max(0, ((state.v103 - vCrest) * WW_PH_S_PER_H) / dt + intake))
  const cap103 = P.T103_AREA_M2 * (P.T103_OVERFLOW_Y - P.T103_FLOOR_Y)
  const s103 = tankStep(state.v103 * WW_PH_L_PER_M3, intake * WW_PH_LPM_PER_M3H, floc * WW_PH_LPM_PER_M3H, cap103 * WW_PH_L_PER_M3, dt)
  const v103Old = state.v103
  state.v103 = s103.volume / WW_PH_L_PER_M3
  floc = s103.outflow / WW_PH_LPM_PER_M3H
  const over103 = s103.overflow / WW_PH_LPM_PER_M3H
  // the tank as one CSTR for the raw turbidity and the dose (it mixes completely; P9's accepted simplification)
  const mixK = intake > 0 ? Math.exp((-intake * dt) / WW_PH_S_PER_H / Math.max(1, (state.v103 + v103Old) / 2)) : 1
  state.t103.ntu = rawNtu + (state.t103.ntu - rawNtu) * mixK
  state.t103.dose = doseMix + (state.t103.dose - doseMix) * mixK
  const m103 = M.M103
  const flocc = wwPhFlocculator(on('M103') ? m103.speed : 0, tempC, state.v103, floc)
  const gearW = wearOf('M103_GEARBOX')
  const gearEff = P.GEAR_EFF_NEW - (P.GEAR_EFF_NEW - P.GEAR_EFF_WORN) * wtpClamp(gearW, 0, 1)
  const coagOut = wwPhCoagulation(state.t103.dose, state.t103.ntu)
  const coagPass = wwPhCoagulatedPass(coagOut.eff, flocc.fFloc)
  const ntuFloc = state.t103.ntu

  // --- the clear-well level at the start of the step (§3.6) ---
  const hCw = wwPhCwLevel(state.vcw)

  // --- P-203 and the wash water (§3.4, P13) ---
  const p203 = M.P203
  const pos212 = { A: V.XV212A, B: V.XV212B }
  const washTo = pos212.A >= pos212.B ? 'A' : 'B'
  const posW = pos212[washTo]
  const zWash = state.filters[washTo].z
  const pump203 = WW_PH_PUMPS.P203
  const hf203 = wwPhHeadFactor(WW_PH_CAV, p203.cav, p203.air)
  let wash = { flow: 0, head: hf203 * pump203.h0 * p203.speed * p203.speed }
  if (on('P203') && posW > 0.001) {
    const kQuad = WW_PH_P203_K_HV + P.XV212_K_OPEN * (1 / Math.pow(posW, 4) - 1)
    const lift = Math.max(P.FILTER_LIP_Y, zWash) - hCw
    const fluid = wwPhFluidisedDp(WW_PH_BED)
    wash = wwPhPumpPoint(pump203, { speed: p203.speed, headFactor: hf203, hStatic: lift + fluid, kLin: 0, kQuad })
    // below minimum fluidisation the bed is a fixed bed: Carman-Kozeny in upflow
    const aClean = wwPhFilterCoefficients(WW_PH_BED, 0, tempC).a
    if (aClean * wash.flow < fluid) wash = wwPhPumpPoint(pump203, { speed: p203.speed, headFactor: hf203, hStatic: lift, kLin: aClean, kQuad })
  }
  // the two filters share the wash only if both XV-212 stand open
  const washShare = { A: 0, B: 0 }
  const both212 = pos212.A + pos212.B
  if (wash.flow > 0 && both212 > 0) {
    washShare.A = pos212.A > 0.001 && pos212.B > 0.001 ? pos212.A / both212 : washTo === 'A' ? 1 : 0
    washShare.B = 1 - washShare.A
  }

  // --- B-204, the air-scour blower (§3.4, P14) ---
  const b204 = M.B204
  const clog = wtpClamp(wearOf('B204_FILTER'), 0, 1)
  const pos213 = { A: V.XV213A, B: V.XV213B }
  const airTo = pos213.A >= pos213.B ? 'A' : 'B'
  const posAir = pos213[airTo]
  const air = { q: 0, pIn: 0, pOut: 0, shaftW: 0, normal: 0, delivered: 0, deadHead: false }
  if (on('B204')) {
    const swept = P.B204_SWEPT_M3H * b204.speed
    let q = swept * (1 - P.B204_SLIP_DUTY)
    const open = posAir > 0.05
    const water = open ? wwPhMToBar(Math.max(0, state.filters[airTo].z - P.FILTER_NOZZLE_PLATE_Y)) : 0
    let pIn = 0
    let pOut = P.B204_RELIEF_BAR
    for (let i = 0; i < 3; i++) {
      pIn = (-P.B204_INLET_K_MBAR * (1 + P.B204_CLOG_GAIN * clog) * q * q) / 1000
      pOut = open ? water + P.B204_NOZZLE_K_BAR * q * q * (1 / (posAir * posAir)) : P.B204_RELIEF_BAR
      if (pOut > P.B204_RELIEF_BAR) pOut = P.B204_RELIEF_BAR
      const slip = P.B204_SLIP_DUTY * Math.sqrt(Math.max(0, pOut - pIn) / P.B204_DP_DUTY_BAR)
      q = swept * (1 - slip)
    }
    air.q = q
    air.pIn = pIn
    air.pOut = pOut
    air.deadHead = !open
    air.shaftW = (q / WW_PH_S_PER_H) * (pOut - pIn) * 1e5 / P.B204_ETA + P.B204_FRICTION_W * b204.speed
    if (air.deadHead) air.shaftW = Math.max(air.shaftW, wwPhShaftForCurrent(WW_PH_MOTORS.M7KW5, 1, P.B204_DEADHEAD_CUR * WW_PH_MOTORS.M7KW5.iRated))
    const pAbs = P.ATM_KPA / 100 + pIn
    air.normal = open ? (q * pAbs) / (P.ATM_KPA / 100) * (273.15 / (273.15 + P.B204_INLET_T_C)) : 0
    air.delivered = open ? q : 0
  }

  // --- the filters (§3.4, P3, P11-P13) ---
  const fouledW = { A: wearOf('F201A_FOULING'), B: wearOf('F201B_FOULING') }
  const fOut = {}
  let service = 0
  let ntuService = 0
  for (const x of WW_PH_FILTERS) {
    const f = state.filters[x]
    const nf = WW_PH_N.filter[x]
    const w = fouledW[x]
    if (w >= 1) f.irr = P.FOULING_IRR_MAX
    const sigmaEff = wwPhEffectiveDeposit(WW_PH_FOULING, f.sigma, f.irr, w)
    const fc = wwPhFilterCoefficients(WW_PH_BED, sigmaEff, tempC)
    const qIn = inletsOpen > 0.01 ? (floc * V[nf.inlet]) / inletsOpen : 0
    const qWash = wash.flow * washShare[x]
    const qAir = airTo === x ? air.delivered : 0
    const down = qWash > 0 ? { total: 0, service: 0, waste: 0 } : wwPhFilterOutflow(f.z, fc.a, fc.b, V[nf.outlet], V[nf.waste])
    let qDrain = wwPhDrainFlow(f.z, V[nf.drain])
    // the water above the sand cannot go below empty
    const vNow = P.FILTER_AREA_M2 * (f.z - P.FILTER_SAND_Y)
    const outWant = down.total + qDrain
    const outMax = Math.max(0, (vNow * WW_PH_S_PER_H) / dt + qIn + qWash)
    const cut = outWant > outMax && outWant > 0 ? outMax / outWant : 1
    const qDown = { total: down.total * cut, service: down.service * cut, waste: down.waste * cut }
    qDrain *= cut
    let z = f.z + ((qIn + qWash - qDown.total - qDrain) * dt) / WW_PH_S_PER_H / P.FILTER_AREA_M2
    let qOver = 0
    if (z > P.FILTER_OVERFLOW_Y) {
      qOver = ((z - P.FILTER_OVERFLOW_Y) * P.FILTER_AREA_M2 * WW_PH_S_PER_H) / dt
      z = P.FILTER_OVERFLOW_Y
    }
    f.z = z

    // deposit: capture while filtering; lift while washing, faster once the air has broken it (P13)
    const passX = wwPhFilterPass(coagPass, sigmaEff)
    if (qWash > 1) {
      f.washing = true
      f.washS += dt
      const tau = P.LIFT_TAU_WATER_S - (P.LIFT_TAU_WATER_S - P.LIFT_TAU_SCOURED_S) * Math.min(1, f.scourS / P.SCOUR_FULL_S)
      const lifted = f.sigma * (1 - Math.exp((-dt * (qWash / P.WASH_DESIGN_M3H)) / tau))
      const kept = lifted * P.FOULING_IRR * wtpClamp(w, 0, 1)
      f.sigma -= lifted
      f.irr = Math.min(P.FOULING_IRR_MAX, f.irr + kept)
    } else if (qDown.total > 0) {
      const solids = P.TSS_PER_NTU * ntuFloc + P.FLOC_SOLIDS_PER_ALUM * state.t103.dose
      f.sigma += (qDown.total * solids * (1 - passX) * dt) / WW_PH_S_PER_H / P.FILTER_AREA_M2
    }
    if (qAir > 0) f.scourS += dt * Math.min(1, qAir / (P.B204_SWEPT_M3H * (1 - P.B204_SLIP_DUTY)))
    if (f.washing && qWash <= 1) {
      if (f.washS > 60) f.ripen = 1
      f.washing = false
      f.washS = 0
      f.scourS = 0
    }
    f.ripen *= Math.exp(-dt / P.RIPEN_TAU_S)
    f.sigmaEff = wwPhEffectiveDeposit(WW_PH_FOULING, f.sigma, f.irr, w)
    const ntuF = ntuFloc * passX + P.RIPEN_NTU * f.ripen
    if (qDown.total > 0.1) f.ntuSensed = lag(f.ntuSensed, ntuF, P.NTU_ANALYSER_TAU_S, dt)

    // DPT-202: forward through the bed while filtering; reversed (negative) in a wash, a little under air
    let dpM = 0
    if (qWash > 0) dpM = -(Math.min(wwPhFluidisedDp(WW_PH_BED), wwPhFilterCoefficients(WW_PH_BED, 0, tempC).a * qWash) + fc.b * qWash * qWash)
    else if (qAir > 0) dpM = -0.15 * Math.min(1, qAir / 275)
    else if (qDown.total > 0) dpM = fc.a * qDown.total + fc.b * qDown.total * qDown.total
    fOut[x] = { z, qIn, qWash, qAir, qDrain, qOver, service: qDown.service, waste: qDown.waste, down: qDown.total, ntu: ntuF, dpBar: wwPhMToBar(dpM), sigmaEff, inService: qDown.total > 0.1 }
    service += qDown.service
    ntuService += qDown.service * ntuF
  }
  const ntuFiltered = service > 0 ? ntuService / service : fOut.A.ntu

  // --- P-501A/B against the network (§3.7, P4, P17) ---
  const pump501 = WW_PH_PUMPS.P501
  const ids501 = ['P501A', 'P501B']
  const units501 = ids501.map((id) => ({ speed: on(id) ? M[id].speed : 0, headFactor: wwPhHeadFactor(WW_PH_CAV, M[id].cav, M[id].air) }))
  const headAt = (pBar) => {
    const q = wwPhNetworkDraw(demand, pBar)
    return wwPhBarToM(pBar) + P.OUTLET_Y_M - hCw + P.WORKS_K * q * q
  }
  const pumpsAt = (pBar) => {
    const h = headAt(pBar)
    return wwPhPumpFlowAtHead(pump501, units501[0].speed, units501[0].headFactor, h) + wwPhPumpFlowAtHead(pump501, units501[1].speed, units501[1].headFactor, h)
  }
  const anyOn = units501.some((u) => u.speed > 0)
  const pSolved = anyOn ? wwPhSolveFalling((pb) => pumpsAt(pb) - wwPhNetworkDraw(demand, pb), 0, 15) : 0
  const pDecay = lag(state.pOut, P.NETWORK_STATIC_BAR, P.NETWORK_TAU_S, dt)
  const pOut = Math.max(pSolved, pDecay)
  state.pOut = pOut
  const head501 = headAt(pOut)
  let flow501 = units501.map((u) => (u.speed > 0 ? wwPhPumpFlowAtHead(pump501, u.speed, u.headFactor, head501) : 0))

  // --- T-301: the volume balance, the high-lift and wash draws, the overflow (§3.6, P2) ---
  const qP203Want = wash.flow
  const outWant = flow501[0] + flow501[1] + qP203Want
  const cap301 = wwPhCwVolumes(P.CW_OVERFLOW_M).total
  const volsOld = wwPhCompartments(hCw)
  const s301 = tankStep(state.vcw * WW_PH_L_PER_M3, service * WW_PH_LPM_PER_M3H, outWant * WW_PH_LPM_PER_M3H, cap301 * WW_PH_L_PER_M3, dt)
  state.vcw = s301.volume / WW_PH_L_PER_M3
  const outGot = s301.outflow / WW_PH_LPM_PER_M3H
  const cut301 = outWant > 0 ? outGot / outWant : 1
  flow501 = flow501.map((q) => q * cut301)
  const qP203 = qP203Want * cut301
  const highLift = flow501[0] + flow501[1]
  const over301 = s301.overflow / WW_PH_LPM_PER_M3H
  const hCwNew = wwPhCwLevel(state.vcw)
  const volsNew = wwPhCompartments(hCwNew)

  // suction states of the pumps that draw the clear-well: P-501 (DN250 bellmouths) and P-203 (DN300), faces at -0.8
  const faceDepth = hCwNew + 0.8
  ids501.forEach((id, i) => {
    const sub = wwPhMinSubmergence(0.25, Math.max(flow501[i], 1) / WW_PH_S_PER_H)
    const npsha = wwPhNpshAvailable(hCwNew - 0.25, 2e-5 * flow501[i] * flow501[i], tempC)
    wwPhSuction(M[id], on(id), flow501[i], npsha - wwPhNpshRequired(pump501, flow501[i], M[id].speed), wwPhAirShare(faceDepth, sub), wwPhAirShare(faceDepth, wwPhMinSubmergence(0.25, 0)), dt, rng)
  })
  {
    const sub = wwPhMinSubmergence(0.3, Math.max(qP203, 1) / WW_PH_S_PER_H)
    const npsha = wwPhNpshAvailable(hCwNew - 0.25, 2e-5 * qP203 * qP203, tempC)
    wwPhSuction(p203, on('P203'), qP203, npsha - wwPhNpshRequired(pump203, qP203, p203.speed), wwPhAirShare(faceDepth, sub), wwPhAirShare(faceDepth, wwPhMinSubmergence(0.3, 0)), dt, rng)
  }

  // --- hypochlorite and the five compartments (§3.6, P15, P16) ---
  const p401Lph = {}
  let hypoLph = 0
  for (const id of ['P401A', 'P401B']) {
    const m = M[id]
    const want = m.running && state.v401L > P.DOSING_TANK_MIN * P.T401_VOLUME_L ? P.P401_CAP_LPH * m.stroke * (1 - wearOf(WW_PH_N.machine[id].diaphragm)) : 0
    p401Lph[id] = want
    hypoLph += want
  }
  const s401 = tankStep(state.v401L, 0, hypoLph / 60, P.T401_VOLUME_L, dt)
  state.v401L = s401.volume
  const hypoGot = hypoLph > 0 ? (s401.outflow * 60) / hypoLph : 0
  hypoLph *= hypoGot
  const doseMgMin = (hypoLph * P.HYPO_MG_PER_L) / 60
  const clDemand = P.CL_DEMAND_BASE + P.CL_DEMAND_PER_NTU * ntuFiltered
  const n = P.CW_COMPARTMENTS
  // the flow out of each compartment: what came in less what each one stored, so the last one gives the draw
  const flowsOut = []
  let q = service
  for (let k = 0; k < n; k++) {
    q -= ((volsNew[k] - volsOld[k]) * WW_PH_S_PER_H) / dt
    flowsOut.push(Math.max(0, q))
  }
  const kd = wwPhClDecayPerS(tempC)
  let carried = 0
  let clDecayed = 0
  let clDemanded = 0
  for (let k = 0; k < n; k++) {
    const volL = volsNew[k] * WW_PH_L_PER_M3
    const doseK = k === 0 ? doseMgMin : (carried / dt) * 60
    const inflowLpm = k === 0 ? service * WW_PH_LPM_PER_M3H : 0
    if (volL < 500) {
      // an empty compartment (the level below the floor) passes everything on to the sump
      const m = state.cl[k] + (doseK / 60) * dt
      const dem = Math.min(m, k === 0 ? clDemand * (inflowLpm / 60) * dt : 0)
      clDemanded += dem
      carried = m - dem
      state.cl[k] = 0
      continue
    }
    const r = chlorineStep(state.cl[k], volL, doseK, inflowLpm, k === 0 ? clDemand : 0, flowsOut[k] * WW_PH_LPM_PER_M3H, kd, dt)
    state.cl[k] = r.mass
    clDecayed += r.decayed
    clDemanded += r.demanded
    carried = r.left
  }
  const clLeft = carried
  const volsL = volsNew.map((v) => v * WW_PH_L_PER_M3)
  const flowsLpm = flowsOut.map((f) => f * WW_PH_LPM_PER_M3H)
  wwPhTracerChain(state.base, volsL, flowsLpm, doseMgMin / P.CL2_MG_PER_MOL, dt)
  wwPhTracerChain(state.alk, volsL, flowsLpm, (service * WW_PH_LPM_PER_M3H * P.ALK_PER_ALUM * state.t103.dose) / P.ALK_MG_PER_EQ, dt)
  const v5L = volsL[n - 1]
  const c5 = v5L > 1 ? state.cl[n - 1] / v5L : 0
  const c1 = volsL[0] > 500 ? state.cl[0] / volsL[0] : c5
  const cInlet = service > 0.1 ? Math.max(0, (doseMgMin * 60) / (service * WW_PH_L_PER_M3) - clDemand) : c1
  state.phAge += dt
  if (state.phAge >= P.PH_EVERY_S) {
    state.phAge = 0
    const alk = v5L > 1 ? state.carb.alkEq - state.alk[n - 1] / v5L + state.base[n - 1] / v5L : state.carb.alkEq
    state.ph = phFromAlkalinity(alk, state.carb.cT)
  }

  // --- CT on the US EPA peak-hourly basis (§3.6, P15) ---
  const cwOut = highLift + qP203
  const vAbove = wwPhCwVolumes(hCwNew).above
  const ct = state.ct
  ct.qCur += cwOut * dt
  ct.vCur = Math.min(ct.vCur, vAbove)
  ct.acc += dt
  while (ct.acc >= P.CT_BUCKET_S) {
    const over = ct.acc - P.CT_BUCKET_S
    const overQ = cwOut * over
    ct.qSum += ct.qCur - overQ - ct.q[ct.idx]
    ct.q[ct.idx] = ct.qCur - overQ
    ct.v[ct.idx] = ct.vCur
    ct.idx = (ct.idx + 1) % ct.q.length
    ct.qCur = overQ
    ct.vCur = vAbove
    ct.acc = over
    let vMin = Infinity
    for (let i = 0; i < ct.v.length; i++) vMin = Math.min(vMin, ct.v[i])
    ct.vMinFull = vMin
  }
  const oldest = ct.q[ct.idx]
  const qMean = (ct.qSum - oldest + ct.qCur + oldest * (1 - ct.acc / P.CT_BUCKET_S)) / P.CT_WINDOW_S
  const vMin = Math.min(ct.vMinFull, ct.vCur)
  const t10 = (qM) => (qM > 1e-6 ? (P.CW_T10_FACTOR * vMin) / qM * 60 : Infinity)
  const ctEpa = Math.min(P.CT_INST_MAX, c5 * t10(qMean))
  const ctInst = cwOut > 1e-6 ? Math.min(P.CT_INST_MAX, ((c5 * P.CW_T10_FACTOR * vAbove) / cwOut) * 60) : P.CT_INST_MAX

  // --- the analysers (P16): sample lines and cell lags ---
  state.clInSensed = lag(state.clInSensed, delayStep(state.clInLine, cInlet, dt, P.CL_DEAD_S), P.CL_ANALYSER_TAU_S, dt)
  state.clOutSensed = lag(state.clOutSensed, delayStep(state.clOutLine, c5, dt, P.CL_DEAD_S), P.CL_ANALYSER_TAU_S, dt)
  state.phSensed = lag(state.phSensed, state.ph, P.PH_ANALYSER_TAU_S, dt)
  state.ntuRawSensed = lag(state.ntuRawSensed, rawNtu, P.NTU_ANALYSER_TAU_S, dt)

  // --- the machines' shaft loads, electrical values and condition channels (P6, P7, §5.1) ---
  const shaft = {
    P101A: on('P101A') ? wwPhShaftPower(pump101, M.P101A.speed, flow101[0], M.P101A.air) : 0,
    P101B: on('P101B') ? wwPhShaftPower(pump101, M.P101B.speed, flow101[1], M.P101B.air) : 0,
    P203: on('P203') ? wwPhShaftPower(pump203, p203.speed, qP203, p203.air) : 0,
    P501A: on('P501A') ? wwPhShaftPower(pump501, M.P501A.speed, flow501[0], M.P501A.air) : 0,
    P501B: on('P501B') ? wwPhShaftPower(pump501, M.P501B.speed, flow501[1], M.P501B.air) : 0,
    B204: on('B204') ? air.shaftW : 0,
    M103: on('M103') ? flocc.powerW / gearEff : 0,
  }
  const bearingOf = { P101A: 'P101A_BEARING', P101B: 'P101B_BEARING', P203: 'P203_BEARING', P501A: 'P501A_BEARING', P501B: 'P501B_BEARING', B204: 'B204_BEARING' }
  const cond = {}
  for (const id of Object.keys(shaft)) {
    const m = M[id]
    const motor = WW_PH_MOTORS[WW_PH_MOTOR_OF[id]]
    const dol = WW_PH_DRIVES[id] === 'dol'
    const bw = bearingOf[id] ? wearOf(bearingOf[id]) : 0
    const running = m.running && m.speed > 0
    const e = wwPhMotorElectrical(motor, dol ? 1 : m.speed, running, shaft[id], bw, 1)
    let current = e.current
    if (dol && running) current += (P.DOL_START_MULT * motor.iRated - e.current) * Math.exp(-m.startAge / P.DOL_START_TAU_S)
    // each condition channel is a 1 s RMS: its estimate's scatter moves once a second (§5.4)
    for (let i = 0; i < seconds; i++) m.est = wander(m.est, P.VIB_EST, 1, rng)
    const cm = WW_PH_CONDITION[WW_PH_COND_OF[id]]
    if (id === 'M103') {
      if (running && gearW >= P.SKIP_ONSET && m.skipLeft <= 0 && rng() < (P.SKIP_PER_S * (gearW - P.SKIP_ONSET)) / (1 - P.SKIP_ONSET) * dt) m.skipLeft = 1
      const skip = m.skipLeft > 0 ? 1 : 0
      m.skipLeft -= dt
      const g = wwPhGearChannels(cm, m.levels, m.speed, running, gearW, skip)
      cond[id] = { current, elec: e, gmf: g.gmfMmS * (running ? 1 + m.est : 1), vel: g.velMmS * (running ? 1 + m.est : 1) }
      continue
    }
    const hf = WW_PH_HF[WW_PH_COND_OF[id]]
    const ch = wwPhConditionChannels(cm, hf, m.levels, m.speed, running, bw, m.cav, m.air, m.burst, t)
    m.tbrg = lag(m.tbrg, wwPhBearingTempTarget(cm, m.rise, m.speed, running, bw, m.air), P.TBRG_TAU_S, dt)
    cond[id] = { current, elec: e, hf: ch.hfG * (running ? 1 + m.est : 1), vel: ch.velMmS * (running ? 1 + m.est : 1), tbrg: m.tbrg }
  }

  // --- wear, health and the running hours (§5.2, P20, P24) ---
  const runningOf = (machine) => (machine.startsWith('F201') ? fOut[machine.slice(-1)].inService : on(machine) || (WW_PH_DRIVES[machine] === 'meter' && M[machine].running))
  for (const id of WW_PH_HEALTH_MACHINES) {
    const h = state.health[id]
    const inMaint = sim(WW_PH_N.machine[id].maint) >= 0.5
    if (h.maint && !inMaint) wwPhReplace(state, id)
    h.maint = inMaint
    h.replacedLeft -= dt
    if (runningOf(id) && !inMaint) h.runH += dt / WW_PH_S_PER_H
  }
  for (const [mode] of WW_PH_WEAR_MODES) {
    const wm = state.wear[mode]
    wm.enabled = sim(WW_PH_N.enable[mode]) >= 0.5
    if (wm.enabled && runningOf(wm.machine) && !state.health[wm.machine].maint) wm.tau += dt / WW_PH_S_PER_H
    wm.w = wwPhWearAt(wm.path, wm.tau)
    if (wm.w >= 1 && WW_PH_FAILING_MODES.has(mode)) M[wm.machine].failed = true
  }

  // --- the running totals for the balances (m3, L, mg) ---
  const h3 = dt / WW_PH_S_PER_H
  tot.raw += rawIn * h3
  tot.intake += intake * h3
  tot.over101 += over101 * h3
  tot.over103 += over103 * h3
  tot.floc += floc * h3
  tot.filterIn += (fOut.A.qIn + fOut.B.qIn) * h3
  tot.service += service * h3
  tot.waste += (fOut.A.waste + fOut.B.waste) * h3
  tot.wash += (fOut.A.qDrain + fOut.B.qDrain) * h3
  tot.overF += (fOut.A.qOver + fOut.B.qOver) * h3
  tot.backwash += qP203 * h3
  tot.highLift += highLift * h3
  tot.over301 += over301 * h3
  tot.p102L += p102Lph * h3
  tot.p401L += hypoLph * h3
  tot.clDosed += doseMgMin * (dt / 60)
  tot.clDecayed += clDecayed
  tot.clDemanded += clDemanded
  tot.clLeft += clLeft

  const out = {
    t,
    tempC,
    rawNtu,
    demand,
    rawIn,
    intake,
    flow101,
    over101,
    z101: state.v101 / P.T101_AREA_M2,
    header101M: par101.head,
    pt101Bar: wwPhMToBar(pt101M),
    npsha101,
    npshr101,
    twoPhase101,
    p102Lph,
    doseMix,
    coagEff: coagMix.eff,
    mixer,
    floc,
    over103,
    y103: P.T103_FLOOR_Y + state.v103 / P.T103_AREA_M2,
    flocc,
    gearEff,
    coagPass,
    ntuFloc,
    filters: fOut,
    service,
    ntuFiltered,
    wash: { flow: qP203, to: washTo, head: wash.head },
    air,
    pOut,
    pSolved,
    flow501,
    highLift,
    head501,
    hCw: hCwNew,
    over301,
    vAbove,
    hypoLph,
    p401Lph,
    cInlet,
    c1,
    c5,
    ph: state.ph,
    ctEpa,
    ctInst,
    qMean,
    vMin,
    cwOut,
    shaft,
    cond,
  }
  state.out = out
  return out
}

/**
 * A maintenance window has ended: the machine's wear parts are new (§5.2).
 * In: the state, the machine id. Out: nothing. Every wear mode of the machine restarts from 0 on a path of the same
 * shape (its onset counting again from here), its running hours restart, the failure clears, REPLACED pulses for 1 s.
 * For a filter the media is new (no deposit); for B-204 the inlet element is new.
 */
function wwPhReplace(state, id) {
  for (const [mode, machine] of WW_PH_WEAR_MODES) {
    if (machine !== id) continue
    const wm = state.wear[mode]
    wm.path = { ...wm.path, w0: 0, slope: 1 - wm.path.jumps.reduce((s, j) => s + j.dw, 0) }
    wm.tau = 0
    wm.w = 0
  }
  const h = state.health[id]
  h.runH = 0
  h.replacedLeft = WW_PH.REPLACED_S
  if (state.machines[id]) state.machines[id].failed = false
  if (id.startsWith('F201')) {
    const f = state.filters[id.slice(-1)]
    f.sigma = 0
    f.irr = 0
  }
}

// --- what the instruments report (P21) ----------------------------------------------------------------------------

// instrument classes (datasheet figures; P21): acc is the accuracy (a fixed calibration error is drawn within half of
// it per run), noise the repeatability per reading. abs in the tag's unit, rel as a share of the reading, span as a
// share of the span. Vibration channels carry the 1 s RMS estimate's own scatter instead of white noise (§5.4).
const WW_PH_CLASSES = {
  level: { acc: 0.25, noise: 0.03 },
  flow: { accRel: 0.005, noiseRel: 0.003 },
  smallFlow: { accRel: 0.02, noiseRel: 0.01 },
  pressure: { accSpan: 0.0025, noiseSpan: 0.0008 },
  ntu: { accRel: 0.02, noise: 0.002 },
  ntuRaw: { accRel: 0.02, noise: 0.05 },
  temp: { acc: 0.2, noise: 0.03 },
  cl: { acc: 0.02, noise: 0.005 },
  ph: { acc: 0.02, noise: 0.005 },
  current: { accRel: 0.01, noiseRel: 0.003 },
  vib: { accRel: 0.05 },
  tbrg: { acc: 0.5, noise: 0.05 },
}

// the §6.2 transmitters: [bare tag, class, span low, span high] (wwTags.json min and max)
const WW_PH_TRANSMITTERS = [
  ['LT101', 'level', 0, 100], ['FT101', 'flow', 0, 100], ['PT101', 'pressure', 0, 2.5], ['AIT101', 'ntuRaw', 0, 100],
  ['TT101', 'temp', 0, 40], ['FT102', 'smallFlow', 0, 6], ['LT102', 'level', 0, 100],
  ['P101A_CUR', 'current', 0, 15], ['P101B_CUR', 'current', 0, 15],
  ['P101A_VIB_VEL', 'vib', 0, 20], ['P101B_VIB_VEL', 'vib', 0, 20], ['P101A_VIB_HF', 'vib', 0, 5], ['P101B_VIB_HF', 'vib', 0, 5],
  ['P101A_TBRG', 'tbrg', 0, 150], ['P101B_TBRG', 'tbrg', 0, 150],
  ['M103_CUR', 'current', 0, 2], ['M103_VIB_VEL', 'vib', 0, 20], ['M103_VIB_GMF', 'vib', 0, 10],
  ['LT201A', 'level', 0, 100], ['LT201B', 'level', 0, 100], ['DPT202A', 'pressure', 0, 0.4], ['DPT202B', 'pressure', 0, 0.4],
  ['AIT203A', 'ntu', 0, 5], ['AIT203B', 'ntu', 0, 5], ['FT204', 'flow', 0, 150], ['PT205', 'pressure', 0, 1.0], ['PT206', 'pressure', -100, 20],
  ['P203_CUR', 'current', 0, 15], ['P203_VIB_VEL', 'vib', 0, 20], ['P203_VIB_HF', 'vib', 0, 5], ['P203_TBRG', 'tbrg', 0, 150],
  ['B204_CUR', 'current', 0, 30], ['B204_VIB_VEL', 'vib', 0, 20], ['B204_VIB_HF', 'vib', 0, 5], ['B204_TBRG', 'tbrg', 0, 150],
  ['LT301', 'level', 0, 100], ['FT301', 'flow', 0, 100], ['AIT401', 'cl', 0, 5], ['AIT402', 'cl', 0, 5], ['AIT403', 'ph', 0, 14],
  ['LT401', 'level', 0, 100], ['PT501', 'pressure', 0, 10], ['FT502', 'flow', 0, 120],
  ['P501A_CUR', 'current', 0, 40], ['P501B_CUR', 'current', 0, 40],
  ['P501A_VIB_VEL', 'vib', 0, 20], ['P501A_VIB_HF', 'vib', 0, 5], ['P501A_TBRG', 'tbrg', 0, 150],
  ['P501B_VIB_VEL', 'vib', 0, 20], ['P501B_VIB_HF', 'vib', 0, 5], ['P501B_TBRG', 'tbrg', 0, 150],
]

// the output keys, built once
const WW_PH_K = {
  filterTx: WW_PH_FILTERS.map((x) => [x, `LT201${x}`, `DPT202${x}`, `AIT203${x}`]),
  condTx: ['P101A', 'P101B', 'P203', 'B204', 'P501A', 'P501B'].map((id) => [id, `${id}_CUR`, `${id}_VIB_VEL`, `${id}_VIB_HF`, `${id}_TBRG`]),
  running: WW_PH_MACHINE_IDS.map((id) => [id, `${id}_RUNNING`]),
  fault: ['P101A', 'P101B', 'M103', 'P501A', 'P501B'].map((id) => [id, `${id}_FLT`]),
  closed: WW_PH_FILTERS.flatMap((x) => WW_PH_FILTER_VALVES.map((v) => [`XV${v}${x}`, `ZSC${v}${x}`])),
  filterTruth: WW_PH_FILTERS.map((x) => ({ x, out: `TRUTH_F201${x}_OUT`, waste: `TRUTH_F201${x}_TO_WASTE`, wash: `TRUTH_F201${x}_WASHWATER`, volume: `TRUTH_F201${x}_VOLUME`, over: `TRUTH_F201${x}_OVERFLOW`, ntu: `TRUTH_F201${x}_NTU`, sigma: `TRUTH_F201${x}_SIGMA`, irr: `TRUTH_F201${x}_SIGMA_IRR` })),
  suctionTruth: ['P101A', 'P101B', 'P203', 'P501A', 'P501B'].map((id) => [id, `TRUTH_${id}_CAVITATION`, `TRUTH_${id}_AIR`]),
  wearTruth: WW_PH_WEAR_MODES.map(([mode]) => [mode, `TRUTH_${mode}`]),
  healthTruth: WW_PH_HEALTH_MACHINES.map((id) => ({ id, modes: WW_PH_WEAR_MODES.filter(([, m]) => m === id).map(([mode]) => mode), health: `TRUTH_${id}_HEALTH`, rul: `TRUTH_${id}_RUL_H`, runh: `TRUTH_${id}_RUNH`, replaced: `TRUTH_${id}_REPLACED` })),
}

/**
 * Hold a reading inside its NAMUR NE43 signal range: 3.8-20.5 mA, -1.25 % .. +103.1 % of the span.
 * In: the value, the span's low and high ends. Out: the clamped value. A test's disconnect fault may still drive the
 * PLC's copy past it (a wire break reads 0 mA), after the part.
 * Example: wwPhSaturate(-0.02, 0, 0.4) is -0.005, a reversed DPT during a wash.
 */
function wwPhSaturate(value, lo, hi) {
  const w = hi - lo
  return wtpClamp(value, lo + WW_PH.NE43_LO * w, lo + WW_PH.NE43_HI * w)
}

/**
 * The true value each transmitter measures, from the step's out (before its error and noise).
 * In: the state, its out. Out: { tag: value } for the 51 transmitters of §6.2, in their units.
 */
function wwPhMeasured(state, out) {
  const P = WW_PH
  const c = out.cond
  const run = (id) => state.machines[id].running && state.machines[id].speed > 0
  const v = (state.measuredOut ??= {})
  Object.assign(v, {
    LT101: (out.z101 / P.T101_SPAN_M) * 100,
    FT101: out.intake > 0.5 ? out.intake * (1 - P.FT_TWO_PHASE * out.twoPhase101) : 0,
    PT101: out.pt101Bar,
    AIT101: state.ntuRawSensed,
    TT101: out.tempC,
    FT102: out.p102Lph,
    LT102: (state.v102L / P.T102_VOLUME_L) * 100,
    M103_CUR: run('M103') ? c.M103.current : 0,
    M103_VIB_VEL: c.M103.vel,
    M103_VIB_GMF: c.M103.gmf,
    FT204: out.wash.flow,
    PT205: run('B204') ? out.air.pOut : 0,
    PT206: run('B204') ? out.air.pIn * 1000 : 0,
    LT301: (Math.max(0, out.hCw) / P.CW_SPAN_M) * 100,
    FT301: out.service,
    AIT401: state.clInSensed,
    AIT402: state.clOutSensed,
    AIT403: state.phSensed,
    LT401: (state.v401L / P.T401_VOLUME_L) * 100,
    PT501: out.pOut,
    FT502: out.highLift,
  })
  for (const [x, lt, dp, ait] of WW_PH_K.filterTx) {
    const f = out.filters[x]
    v[lt] = ((f.z - P.FILTER_FLOOR_Y) / P.FILTER_SPAN_M) * 100
    v[dp] = f.dpBar
    v[ait] = state.filters[x].ntuSensed
  }
  for (const [id, cur, vel, hf, tbrg] of WW_PH_K.condTx) {
    v[cur] = run(id) ? c[id].current : 0
    v[vel] = c[id].vel
    v[hf] = c[id].hf
    v[tbrg] = c[id].tbrg
  }
  return v
}

/**
 * The transmitter readings: the measured values as each instrument reports them (P21), the `tx` of §11.4.
 * In: the state (after wwPhStep), the instrument rng. Out: { tag: reading } for every §6.2 transmitter. Each carries a
 * calibration error drawn once per run within half its accuracy and white repeatability noise, then NE43 saturation.
 * A stopped machine's current reads 0. Test faults act on these afterwards, on the PLC side.
 */
function wwPhTransmitters(state, rng) {
  const meas = wwPhMeasured(state, state.out)
  if (!state.bias) {
    state.bias = {}
    for (const [tag, cls, lo, hi] of WW_PH_TRANSMITTERS) {
      const k = WW_PH_CLASSES[cls]
      const r = 2 * rng() - 1
      state.bias[tag] = { abs: 0.5 * r * ((k.acc ?? 0) + (k.accSpan ?? 0) * (hi - lo)), rel: 0.5 * r * (k.accRel ?? 0) }
    }
  }
  const tx = (state.txOut ??= {})
  for (const [tag, cls, lo, hi] of WW_PH_TRANSMITTERS) {
    const k = WW_PH_CLASSES[cls]
    const b = state.bias[tag]
    let x = meas[tag]
    if (cls === 'current' && !(x > 0)) {
      tx[tag] = 0
      continue
    }
    const noise = (k.noise ?? 0) + (k.noiseSpan ?? 0) * (hi - lo)
    x = x * (1 + b.rel + (k.noiseRel ?? 0) * (k.noiseRel ? gauss(rng) : 0)) + b.abs + (noise > 0 ? noise * gauss(rng) : 0)
    if (cls === 'current') x = Math.max(0, x)
    tx[tag] = wwPhSaturate(x, lo, hi)
  }
  return tx
}

/**
 * The switches and feedbacks of §6.3 this step.
 * In: the state (after wwPhStep). Out: { tag: boolean }. Run relays and contactor auxiliaries follow the drives; a
 * VFD's fault relay shows a trip or a failure; limit switches read the true valve position (a stuck valve too);
 * the level switches read the true levels, independent of the transmitters.
 */
function wwPhFeedbacks(state) {
  const P = WW_PH
  const out = state.out
  const M = state.machines
  const fb = (state.fbOut ??= {})
  Object.assign(fb, {
    ZSO101: state.valves.XV101 >= P.LIMIT_SWITCH_AT,
    LSHH101: out.z101 >= P.T101_LSHH * P.T101_SPAN_M,
    LSHH301_HW: out.hCw >= P.CW_LSHH * P.CW_SPAN_M,
    LSHH301: out.hCw >= P.CW_LSHH * P.CW_SPAN_M,
    LSLL301_HW: out.hCw <= P.CW_LSLL * P.CW_SPAN_M,
    LSLL301: out.hCw <= P.CW_LSLL * P.CW_SPAN_M,
  })
  for (const [id, key] of WW_PH_K.running) fb[key] = M[id].running
  for (const [id, key] of WW_PH_K.fault) fb[key] = M[id].tripped || M[id].failed
  for (const [valve, key] of WW_PH_K.closed) fb[key] = state.valves[valve] <= 1 - P.LIMIT_SWITCH_AT
  return fb
}

/**
 * The TRUTH_ labels of §6.6 this step (bare names; datasets and tests only).
 * In: the state (after wwPhStep). Out: { TRUTH_tag: number | boolean }.
 */
function wwPhTruths(state) {
  const P = WW_PH
  const o = state.out
  const f = o.filters
  const M = state.machines
  const tr = (state.trOut ??= {})
  Object.assign(tr, {
    TRUTH_RAW_IN: o.rawIn,
    TRUTH_FT101: o.intake,
    TRUTH_FLOC_OUT: o.floc,
    TRUTH_P203_FLOW: o.wash.flow,
    TRUTH_FT301: o.service,
    TRUTH_DEMAND: o.demand,
    TRUTH_FT502: o.highLift,
    TRUTH_P102_DELIVERY: o.p102Lph,
    TRUTH_P401_DELIVERY: o.hypoLph,
    TRUTH_T101_VOLUME: state.v101,
    TRUTH_T103_VOLUME: state.v103,
    TRUTH_T301_VOLUME: state.vcw,
    TRUTH_T102_VOLUME: state.v102L,
    TRUTH_T401_VOLUME: state.v401L,
    TRUTH_T101_OVERFLOW: o.over101,
    TRUTH_T103_OVERFLOW: o.over103,
    TRUTH_T301_OVERFLOW: o.over301,
    TRUTH_RAW_NTU: o.rawNtu,
    TRUTH_COAG_DOSE: o.doseMix,
    TRUTH_COAG_EFF: o.coagEff,
    TRUTH_FLOC_G: o.flocc.g,
    TRUTH_FLOC_GT: Math.min(1e7, o.flocc.gt),
    TRUTH_CL_INLET: o.cInlet,
    TRUTH_CL_FINAL: o.c5,
    TRUTH_PH_FINAL: o.ph,
    TRUTH_CT: o.ctEpa,
    TRUTH_CT_INST: o.ctInst,
    TRUTH_WATER_TEMP: o.tempC,
    TRUTH_B204_AIRFLOW: o.air.normal,
    TRUTH_M103_GEAR_EFF: o.gearEff,
  })
  for (const k of WW_PH_K.filterTruth) {
    const fx = f[k.x]
    const sx = state.filters[k.x]
    tr[k.out] = fx.service
    tr[k.waste] = fx.waste
    tr[k.wash] = fx.qDrain
    tr[k.volume] = P.FILTER_AREA_M2 * Math.max(0, fx.z - P.FILTER_SAND_Y)
    tr[k.over] = fx.qOver
    tr[k.ntu] = fx.ntu
    tr[k.sigma] = sx.sigma
    tr[k.irr] = sx.irr
  }
  for (const [id, cav, air] of WW_PH_K.suctionTruth) {
    tr[cav] = M[id].cav
    tr[air] = M[id].air
  }
  for (const [mode, key] of WW_PH_K.wearTruth) tr[key] = state.wear[mode].w
  for (const k of WW_PH_K.healthTruth) {
    const h = state.health[k.id]
    let health = 0
    let rul = -1
    for (const mode of k.modes) {
      const wm = state.wear[mode]
      health = Math.max(health, wwPhHealth(wm.w, h.maint))
      const r = wwPhRul(wm.path, wm.tau, wm.enabled)
      if (r >= 0) rul = rul < 0 ? r : Math.min(rul, r)
    }
    tr[k.health] = h.maint ? 4 : health
    tr[k.rul] = rul
    tr[k.runh] = h.runH
    tr[k.replaced] = h.replacedLeft > 0
  }
  return tr
}

/**
 * The physics' view for the visuals (§11.4, frozen shape).
 * In: the state (after wwPhStep). Out: { levelsM, speeds, valves, running, airScour, backwashing }: water levels in
 * metres (T-101 over its floor, the dosing tanks over theirs, T-103 over its floor at +3.6, each filter over its floor
 * at +3.6, the clear-well over its floor, negative in the sump), speeds 0..1 (M-103 the reel's share of its 7.8 rpm,
 * a metering pump its stroke rate), valve positions 0..1 along each stroke, run states, and each filter's air-scour
 * and wash share of the design rate (0..1).
 */
function wwPhView(state) {
  const P = WW_PH
  const o = state.out
  const M = state.machines
  const speeds = {}
  const running = {}
  for (const id of WW_PH_MACHINE_IDS) {
    const m = M[id]
    running[id] = m.running
    speeds[id] = WW_PH_DRIVES[id] === 'meter' ? (m.running ? m.stroke : 0) : m.speed
  }
  const valves = {}
  for (const v of WW_PH_VALVES) valves[v] = state.valves[v]
  const airDesign = P.B204_SWEPT_M3H * (1 - P.B204_SLIP_DUTY)
  return {
    levelsM: {
      T101: o.z101,
      T102: (state.v102L / P.T102_VOLUME_L) * P.DOSING_TANK_HEIGHT_M,
      T103: o.y103 - P.T103_FLOOR_Y,
      F201A: o.filters.A.z - P.FILTER_FLOOR_Y,
      F201B: o.filters.B.z - P.FILTER_FLOOR_Y,
      T301: o.hCw,
      T401: (state.v401L / P.T401_VOLUME_L) * P.DOSING_TANK_HEIGHT_M,
    },
    speeds,
    valves,
    running,
    airScour: { F201A: wtpClamp(o.filters.A.qAir / airDesign, 0, 1), F201B: wtpClamp(o.filters.B.qAir / airDesign, 0, 1) },
    backwashing: { F201A: wtpClamp(o.filters.A.qWash / P.WASH_DESIGN_M3H, 0, 1), F201B: wtpClamp(o.filters.B.qWash / P.WASH_DESIGN_M3H, 0, 1) },
  }
}

/**
 * One tick of the works as the part sees it: step the physics, then read the instruments.
 * In: the state, cmd, sim, dt. Out: { out, tx, feedback, truth, view }. ww.plant/part.js writes these to its tags
 * and hands view and tx to the visuals and instruments; the tests and the balance scripts call the same function.
 * Example: const r = wwPhTick(plant, commands, sim, ctx.dt); ctx.writeNumber(p.LT101, r.tx.LT101).
 */
function wwPhTick(state, cmd, sim, dt) {
  const out = wwPhStep(state, cmd, sim, dt)
  return { out, tx: wwPhTransmitters(state, state.rngI), feedback: wwPhFeedbacks(state), truth: wwPhTruths(state), view: wwPhView(state) }
}

const WW_PREFIX = { PLC01: '', PLC02: 'PLC02::', PLC03: 'PLC03::' }

// The §6.2 transmitters: [bare tag, PLC, unit, start value, where the start value comes from]. Each also has a
// `<TAG>_Q` quality bit. The start values (the default family of §7.6: 5 NTU, 15 °C, demand x 1.0, P-101A, P-501A
// and P-401A duty) are the scaffold's estimates, kept for reference; the physics now computes every reading.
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

// the rigs the modules contribute, built once
const WW_EQUIPMENT_RIG = wwEquipmentRig()
// the layout the instruments seat by
const WW_SITE = { equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES }

let wwInstruments = null
// the works' physics state, made on the first step from the start conditions (P23)
let wwPlant = null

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
    // the SIM_ inputs by their fixed names (absent reads 0); the start conditions are read on this first step only
    const sim = (tag) => ctx.readNumber(tag)
    wwPlant ??= wwPhCreatePlant({ seed: p.seed, rawTurbidityNtu: p.rawTurbidityNtu, waterTempC: p.waterTempC, t102StartPct: p.t102StartPct, t401StartPct: p.t401StartPct }, sim)
    const { tx, feedback, truth, view } = wwPhTick(wwPlant, commands, sim, ctx.dt)

    // what the transmitters report, each with a good quality bit; test faults act on these after the part (P21)
    for (const [bare] of WW_TRANSMITTERS) {
      if (p[bare]) ctx.writeNumber(p[bare], tx[bare])
      if (p[`${bare}_Q`]) ctx.writeTag(p[`${bare}_Q`], true)
    }
    for (const [bare] of WW_FEEDBACKS) if (p[bare]) ctx.writeTag(p[bare], feedback[bare] === true)
    for (const [tag, type] of WW_TRUTHS) {
      if (!p[tag]) continue
      if (type === 'BOOL') ctx.writeTag(p[tag], truth[tag] === true)
      else ctx.writeNumber(p[tag], truth[tag])
    }

    // the visuals follow the true state; the instruments show what the transmitters report
    wwDriveEquipment(ctx, view)
    wwInstruments ??= wwCreateInstrumentDriver(WW_SITE)
    wwInstruments.drive(ctx, tx, view)
  },
})
