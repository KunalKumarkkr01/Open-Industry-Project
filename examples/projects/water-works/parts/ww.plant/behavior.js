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
  F201A_DRAIN: { at: [0.9, 5.0, -6.15], dir: [0, 0, -1], dn: 250 },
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
  F201B_DRAIN: { at: [3.9, 5.0, -6.15], dir: [0, 0, -1], dn: 250 },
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
  FTW_WEIR_BOX_IN: { at: [-1.05, 4.75, -2.9], dir: [1, 0, 0], dn: 150 },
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
  // the modelled actuator lies along the run, its solenoid to the front (+Z), or to +X on a run along z
  const alongX = Math.abs(v.dir[0]) > 0.5
  return {
    actuator: { name: `${name}Actuator`, shape: { kind: 'mesh', asset: 'wwEqActuator' }, offset: wwEqV8([top[0], top[1] - 0.11, top[2]]), ...(alongX ? {} : { rotation: [0, wwEqR8(WW_EQ_PI / 2), 0] }), collision: 'none' },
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
    links.push(v.actuator, v.link)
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
    wwEqPlate('lblT301W', 'T-301  COMPARTMENTS 1 - 5', [E.T301.box[0] - 0.054, 3.42, -4.0], [1.0, 0.1], '-x'),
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
  wwEqDrawCabling(dd)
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

// ---- the motors' cabling --------------------------------------------------------------------------------------------

// The power ladder on the rack (wwHall.js draws it: z = PIPE_RACK.z - 0.53, at +3.6) and the branches off it to the
// rack-fed pump sets: one 0.2 m ladder per pair along the local stations' x, on stanchions behind the stations.
// P-203 and B-204, in front of the clear-well, are fed through ducts cast in the floor.
const WW_EQ_CABLE = { ladderY: WW_EQUIPMENT.PIPE_RACK.trayPower, rackSouthZ: WW_EQUIPMENT.PIPE_RACK.z - 0.53 + 0.15, branchW: 0.2, midZ: -8.7, conduitR: 0.0125, flexR: 0.014, cableR: 0.0045, jbY: 1.72 }
const WW_EQ_CABLE_BRANCHES = [['P101A', 'P101B'], ['P501A', 'P501B']]
const WW_EQ_FLOOR_FED = ['P203']

/**
 * Points along a smooth curve through the given points (centripetal-free Catmull-Rom, ends held), for g.sweep.
 * In: the points [[x, y, z], ...] (3 or more), samples per span. Out: the sampled points.
 * Example: wwEqSmooth([[0, 1, 0], [0, 0.5, 0.2], [0.4, 0.4, 0.3]], 8) for a flexible conduit's drape.
 */
function wwEqSmooth(pts, n = 8) {
  const out = []
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
    for (let j = 0; j < n; j++) {
      const t = j / n
      const t2 = t * t
      const t3 = t2 * t
      out.push(wwEqV8([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3))))
    }
  }
  out.push(wwEqV8(pts[pts.length - 1]))
  return out
}

/**
 * A pump set's motor terminal box and its DE bearing housing's sensor boss, from its discharge flange (the same
 * points the instruments seat on, wwInstruments.js pumpSeats), scaled with the model.
 * In: the pump's name. Out: { tb, brg } world points on top of each. Example: wwEqPumpPoints('P101A').tb.
 */
function wwEqPumpPoints(name) {
  const [x, y, z] = WW_NOZZLES[`${name}_DISCHARGE`].at
  const f = WW_PUMP_SETS[name].k / 1.1
  return { tb: [x + 0.85 * f, y + 0.04 * f, z], brg: [x + 0.35 * f, y - 0.1 * f, z] }
}

/**
 * A straight cable ladder along x or z: two side rails and rungs every 0.3 m, the cables laid in it.
 * In: drawing helpers, the start and end of its centreline (differing in x or z only), its width. Out: nothing.
 */
function wwEqCableLadder(dd, a, b, width) {
  const { box, cyl } = dd
  const alongX = a[0] !== b[0]
  const len = Math.abs(alongX ? b[0] - a[0] : b[2] - a[2])
  const mid = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]
  for (const s of [-1, 1]) {
    const c = alongX ? [mid[0], mid[1] + 0.034, mid[2] + (s * width) / 2] : [mid[0] + (s * width) / 2, mid[1] + 0.034, mid[2]]
    box('eqGalv', alongX ? [len, 0.08, 0.004] : [0.004, 0.08, len], c)
  }
  const lo = alongX ? Math.min(a[0], b[0]) : Math.min(a[2], b[2])
  for (let t = 0.15; t < len; t += 0.3) box('eqGalv', alongX ? [0.025, 0.012, width] : [width, 0.012, 0.025], alongX ? [lo + t, a[1], a[2]] : [a[0], a[1], lo + t])
  for (const dx of [-0.03, 0.03]) cyl('eqBlack', 0.013, len, alongX ? [mid[0], mid[1] + 0.02, mid[2] + dx] : [mid[0] + dx, mid[1] + 0.02, mid[2]], alongX ? 'x' : 'z', 10)
}

/**
 * The cabling of a machine's local station: a galvanised conduit down from above (or up from the floor duct) into the
 * station's top or bottom, a flexible conduit from the station to the motor's terminal box, and, on a rack-fed
 * station, the instrument junction box on the stanchion with the armoured cable to the DE bearing's sensors.
 * In: drawing helpers, the station's [x, z], the terminal box's entry point, the bearing's sensor point (or null),
 * whether it is fed from the floor. Out: nothing.
 * Example: wwEqStationCabling(dd, wwEqStationAt('P203'), tb, brg, true).
 */
function wwEqStationCabling(dd, [sx, sz], tb, brg, fromFloor) {
  const { g, put, box, cyl } = dd
  const C = WW_EQ_CABLE
  const post = sz - 0.105
  if (fromFloor) {
    // the duct's cast-in bend at the floor and the conduit up into the station's underside
    cyl('eqDark', 0.05, 0.012, [sx + 0.05, 0.006, sz], 'y', 16)
    cyl('eqGalv', C.conduitR, 1.03 - 0.012, [sx + 0.05, (1.03 + 0.012) / 2, sz], 'y', 12)
  }
  if (!fromFloor) {
    // the stanchion (41 mm strut) from the floor to the branch ladder, and the conduit down its face into the top
    box('eqGalv', [0.041, C.ladderY, 0.041], [sx, C.ladderY / 2, post])
    box('eqGalv', [0.16, 0.012, 0.16], [sx, 0.006, post])
    box('eqGalv', [C.branchW + 0.08, 0.041, 0.041], [sx, C.ladderY - 0.021, post])
    cyl('eqGalv', C.conduitR, C.ladderY - 1.36, [sx + 0.05, (C.ladderY + 1.36) / 2, sz - 0.06], 'y', 12)
    cyl('eqGalv', C.conduitR, 0.06, [sx + 0.05, 1.36, sz - 0.03], 'z', 12)
    cyl('eqGalv', C.conduitR, 0.09, [sx + 0.05, 1.315, sz], 'y', 12)
    // the instrument junction box on the stanchion, its gland plate and the cable up to the ladder
    put('eqHoodPaint', g.bevelBox(wwEqV8([0.2, 0.2, 0.09]), wwEqV8([sx - 0.13, C.jbY, post + 0.066]), 0.008))
    cyl('eqBlack', C.cableR * 1.6, C.ladderY - C.jbY - 0.1, [sx - 0.13, (C.ladderY + C.jbY + 0.1) / 2, post + 0.03], 'y', 8)
    const brgCable = [[sx - 0.13, C.jbY - 0.1, post + 0.066], [sx - 0.13, 0.9, post + 0.08], [brg[0] + 0.25, brg[1] + 0.2, brg[2] + 0.22], [brg[0] + 0.03, brg[1] + 0.06, brg[2] + 0.1]]
    put('eqBlack', g.sweep(wwEqTube(C.cableR, 8), wwEqSmooth(brgCable, 6), { caps: true, frame: 'transport' }))
  }
  // the flexible conduit from the station's underside to the terminal box, draped clear of the floor
  const flex = [[sx - 0.04, 1.03, sz], [sx - 0.04, 0.8, sz - 0.02], [tb[0] + 0.12, tb[1] + 0.12, tb[2] + 0.2], [tb[0], tb[1] + 0.03, tb[2] + 0.11]]
  put('eqBlack', g.sweep(wwEqTube(C.flexR, 10), wwEqSmooth(flex, 6), { caps: true, frame: 'transport' }))
  put('eqGalv', g.cylinder(C.flexR + 0.006, 0.03, wwEqV8([sx - 0.04, 1.015, sz]), { segments: 10 }))
}

/**
 * The motors' cabling: the branch ladders off the rack's power ladder to the rack-fed pump pairs (stanchions behind
 * each local station and one midway), and each station's conduits, flexible conduit and junction box.
 * In: the drawing helpers. Out: nothing. Example: wwEquipmentGeometry calls it once.
 */
function wwEqDrawCabling(dd) {
  const { box } = dd
  const C = WW_EQ_CABLE
  for (const pair of WW_EQ_CABLE_BRANCHES) {
    const [sx] = wwEqStationAt(pair[0])
    const far = Math.max(...pair.map((n) => wwEqStationAt(n)[1])) - 0.105 + 0.12
    wwEqCableLadder(dd, [sx, C.ladderY, C.rackSouthZ], [sx, C.ladderY, far], C.branchW)
    // the stanchion midway along the branch
    box('eqGalv', [0.041, C.ladderY, 0.041], [sx, C.ladderY / 2, C.midZ])
    box('eqGalv', [0.16, 0.012, 0.16], [sx, 0.006, C.midZ])
    box('eqGalv', [C.branchW + 0.08, 0.041, 0.041], [sx, C.ladderY - 0.021, C.midZ])
    for (const n of pair) {
      const { tb, brg } = wwEqPumpPoints(n)
      wwEqStationCabling(dd, wwEqStationAt(n), tb, brg, false)
    }
  }
  for (const n of WW_EQ_FLOOR_FED) {
    const { tb, brg } = wwEqPumpPoints(n)
    wwEqStationCabling(dd, wwEqStationAt(n), tb, brg, true)
  }
  // B-204's motor is inside its hood: the flexible conduit enters the hood's east side through a gland
  const hoodEntry = [WW_EQ_HOOD.x1 + 0.005, 0.45, WW_EQ_HOOD.z1 - 0.3]
  wwEqStationCabling(dd, WW_EQ_B204_STATION, hoodEntry, null, true)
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
  // the west nameplate on the slab's edge, above the alum line that runs under the slab
  box('eqWhite', [0.004, 0.13, 1.06], [x0 - 0.051, 3.42, -4.0])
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
  const { g, box, cyl, moving } = dd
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
    // the actuator itself is the modelled one (wwEqValveRig's <XV>Actuator link)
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
  // the length of each identification band either side of a chemical line's marker (BS 1710 asks 150 mm or more)
  const ALUM_BAND = 0.15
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
  // the works drain channel behind the clear-well's back wall (its grating's centre line) and the gap every
  // drain drop keeps over it (an air break)
  // W3 draws it in ww.hall (WW_HALL_DRAIN in wwHall.js): a grated floor channel between the clear-well and the rack
  const DRAIN_CHANNEL = { z: -9.2, x0: -17.5, x1: 8.0, width: 0.3 }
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
    // BS 1710's identification band for acids and alkalis (violet, RAL 4005), wrapped round the alum line at its markers
    { id: 'wwBandViolet', color: [0.2, 0.07, 0.36], metalness: 0, roughness: 0.5 },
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

    // T-101's overflow (+3.0) north to the works drain channel, down into its tundish
    const ovN = wwNozzle('T101_OVERFLOW')
    const ovX = ovN.at[0]
    const ovY = ovN.at[1]
    const of102 = line(`${ovN.dn}-OF-102`, 'OVERFLOW', ovN.dn, 'wwPaintDrain', 'T101_OVERFLOW', [[ovX, ovY, DRAIN_CHANNEL.z], [ovX, r8(FLOOR_Y + 0.6 + AIR_BREAK), DRAIN_CHANNEL.z]], null)
    gully(of102, [ovX, FLOOR_Y, DRAIN_CHANNEL.z], 'channel')
    bracket(of102, [ovX, 1.6, DRAIN_CHANNEL.z], [1, 0, 0], 0.3, { post: true, base: FLOOR_Y })
    marker(of102, [ovX, 2.1, DRAIN_CHANNEL.z], [0, 0, 1])

    // ============ Stage 2: coagulant (PVC-U) ============
    // suction: the IBC's outlet valve, up inside the bund, round the end of P-102's board and into the dosing head
    const ps = wwNozzle('P102_SUCTION')
    const alX = -13.85
    const alZ = 4.8
    const al110 = line('20-AL-110', 'ALUM', 20, 'wwPvcAlum', 'T102_OUTLET', [[alX, wwNozzle('T102_OUTLET').at[1], 4.0], [alX, ps.at[1], 4.0], [alX, ps.at[1], alZ], [ps.at[0], ps.at[1], alZ]], 'P102_SUCTION', { pvc: true, unions: [[alX, 0.6, 4.0]] })
    marker(al110, [-13.3, ps.at[1], alZ], [0, 0, 1])
    // dosing: up from the head, ball valve and FT-102, along z 4.2, north along the clear-well's west wall in the band
    // between its sight windows' heads (+3.05) and the roof slab (+3.25), so it never crosses a window, round behind
    // the riser and down into the quill from the back
    const qz = wwNozzle('MX102_DOSING_QUILL')
    const dosY = qz.at[1]
    const alY = 3.16
    const pd = wwNozzle('P102_DISCHARGE')
    const [pdx, , pdz] = pd.at
    const alWestX = -6.45
    const qBack = r8(qz.at[2] - 0.4)
    const al111 = line('15-AL-111', 'ALUM', 15, 'wwPvcAlum', 'P102_DISCHARGE', [[pdx, alY, pdz], [alWestX, alY, pdz], [alWestX, alY, qBack], [qz.at[0], alY, qBack], [qz.at[0], dosY, qBack]], 'MX102_DOSING_QUILL', { pvc: true, unions: [[pdx, 1.15, pdz]], ballValve: [pdx, 1.3, pdz] })
    anchors.FT102 = { c: [pdx, 1.65, pdz], axis: 'y', dn: 15 }
    tray([pdx, alY, pdz], [alWestX, alY, pdz])
    // the posts stand either side of the cross aisle (x -9.3 ... -7.2), never in it
    for (const x of [-11.6, -9.7, -6.9]) bracket(al111, [x, alY, pdz], [0, -1, 0], alY, { post: true, base: FLOOR_Y })
    bracket(al111, [alWestX, alY, 2.0], [0, -1, 0], alY, { post: true, base: FLOOR_Y })
    // brackets to the clear-well's west wall on the baffle lines
    for (const z of [-1.6, -3.2, -4.8]) bracket(al111, [alWestX, alY, z], [1, 0, 0], r8(CW.x0 - alWestX))
    bracket(al111, [-7.5, alY, qBack], [0, -1, 0], alY, { post: true, base: FLOOR_Y })
    tray([alWestX, alY, pdz], [alWestX, alY, qBack])
    tray([alWestX, alY, qBack], [qz.at[0], alY, qBack])
    // a marker on every straight past a walkway or a window, so the line reads from across the hall
    marker(al111, [-10.4, alY, pdz], [0, 0, 1])
    marker(al111, [-8.2, alY, pdz], [0, 0, 1])
    marker(al111, [alWestX, alY, 1.0], [-1, 0, 0])
    marker(al111, [alWestX, alY, -2.4], [-1, 0, 0])
    marker(al111, [alWestX, alY, -5.6], [-1, 0, 0])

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
    const dropZ = DRAIN_CHANNEL.z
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
    for (const cp of P.caps) drawCap(k, cp)
    for (const sl of P.sleeves) drawSleeve(k, sl)
    for (const m of P.markers) {
      const r = P.runs.find((q) => q.id === m.run)
      const R = DN[r.dn].od / 2
      inst(`band${r.dn}`, 'wwMarkerWhite', () => g.cylinder(R + 0.0015, markerSize(r.dn)[0] + 0.03, [0, 0, 0], { segments: 24 }), m.c, yTo(flowAt(r, m.c)))
      // a chemical line's identification bands either side of the marker, so the thin line reads across the hall
      if (r.service !== 'ALUM') continue
      const f = flowAt(r, m.c)
      const off = markerSize(r.dn)[0] / 2 + 0.015 + ALUM_BAND / 2
      for (const s of [-1, 1]) inst(`bandAlum${r.dn}`, 'wwBandViolet', () => g.cylinder(R + 0.002, ALUM_BAND, [0, 0, 0], { segments: 16 }), v8(add(m.c, mul(f, s * off))), yTo(f))
    }
    const merged = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
    return [...merged, ...banks.values()]
  }

  /** A line marker's label size by DN: the text a little over half the pipe's diameter high. Example: markerSize(150). */
  function markerSize(dn) {
    if (dn >= 200) return [0.62, 0.09]
    if (dn >= 100) return [0.5, 0.07]
    if (dn >= 50) return [0.38, 0.045]
    // a chemical line's marker is a wrap-round tag tape, wider than its 20-25 mm pipe so it can be read
    return [0.34, 0.045]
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
      // the PT100's bubble stacks over the accelerometer's, a bubble's height clear of it
      const dy = it.seat === 'brgSide' ? 1.1 : 0.75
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
    unstack(pl)
    return { places: pl, plates, anchors: A, valves: V, lshh101, P }
  }

  // Bubbles nearer each other than this in depth are seen one over the other from the front, so they must not overlap
  // in x and y; and the gap kept between two that would.
  const BUBBLE_DEPTH_CLEAR = 0.3
  const BUBBLE_GAP = 0.04

  /** A bubble's rim rectangle: its width and height (m). In: a LIST entry. Out: [w, h]. */
  function bubbleSize(it) {
    const W = it.w ? it.w * BUBBLE_SCALE : BUBBLE_W
    return [W + 2 * RIM, VALUE_H + IO_H + 0.004 + 2 * RIM]
  }

  /**
   * Lift each bubble, in LIST order, above any bubble placed before it that it would cover as seen from the front
   * (closer than BUBBLE_DEPTH_CLEAR in depth, overlapping in x and y), so clustered instruments - a pump's three
   * sensors and its gauge, a filter's six valves - read as a tidy stack. The leaders follow the bubbles.
   * In: places' { id: { anchor, bubble } }, changed in place. Out: nothing.
   * Example: two valves 0.6 m apart with 0.72 m bubbles get bubbles 0.25 m apart in height.
   */
  function unstack(pl) {
    const done = []
    for (const it of LIST) {
      const p = pl[it.id]
      if (!p) continue
      const [w, h] = bubbleSize(it)
      let moved = true
      while (moved) {
        moved = false
        for (const q of done) {
          const clearX = Math.abs(p.bubble[0] - q.c[0]) >= (w + q.w) / 2
          const clearY = Math.abs(p.bubble[1] - q.c[1]) >= (h + q.h) / 2
          if (clearX || clearY || Math.abs(p.bubble[2] - q.c[2]) >= BUBBLE_DEPTH_CLEAR) continue
          p.bubble = f8v([p.bubble[0], q.c[1] + (h + q.h) / 2 + BUBBLE_GAP, p.bubble[2]])
          moved = true
        }
      }
      done.push({ c: p.bubble, w, h })
    }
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
  // Sized to read at hall distance (a 0.11 m value line), so a wide shot names the instruments as well as a close-up.
  const BUBBLE_SCALE = 1.35
  const BUBBLE_W = 0.5 * BUBBLE_SCALE
  const VALUE_H = 0.085 * BUBBLE_SCALE
  const IO_H = 0.05 * BUBBLE_SCALE
  const RIM = 0.016 * BUBBLE_SCALE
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
    const W = it.w ? it.w * BUBBLE_SCALE : BUBBLE_W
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
function vibration(speed, running, baseline, bearing, imbalance, cav, air, burst, t) {
  const W = WTP
  if (!running) return { accG: W.VIB_STOPPED_G, velMmS: W.VEL_STOPPED_MM_S }
  const s = wtpClamp(speed, 0, 1.2)
  const rel = s / W.S_NOM
  const base = baseline * (W.VIB_BASE_IDLE + (1 - W.VIB_BASE_IDLE) * rel * rel)
  const comps = [
    [base, W.VEL_BASE_HZ],
    [W.CAV_VIB_RISE * wtpClamp(cav, 0, 1) * base + burst, W.CAV_HZ],
    [W.BEARING_G * Math.pow(Math.max(0, bearing), 1.5) * rel * (1 + W.BEARING_MOD * Math.sin(2 * Math.PI * W.BEARING_MOD_HZ * t)), W.BEARING_HZ],
    [W.IMBALANCE_G * Math.max(0, imbalance) * Math.pow(rel, W.IMBALANCE_EXP), Math.max(1, (W.P101_RPM_FULL / 60) * s)],
    [W.DRY_G * wtpClamp(air, 0, 1) * rel * rel, W.DRY_HZ],
  ]
  let acc2 = 0
  let vel2 = 0
  for (const [a, hz] of comps) {
    acc2 += a * a
    const v = (a * W.G * 1000) / (2 * Math.PI * hz)
    vel2 += v * v
  }
  return { accG: Math.sqrt(acc2), velMmS: Math.sqrt(vel2) }
}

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
    health: Object.fromEntries(WW_PH_HEALTH_MACHINES.map((id) => [id, { runH: 0, maint: false, replacedLeft: 0, replaced: false }])),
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
    h.replacedLeft -= dt
    if (h.maint && !inMaint) wwPhReplace(state, id)
    h.maint = inMaint
    // REPLACED holds on the REPLACED_S / dt ticks from the window's end, that tick included: the last has dt left, so
    // a 1 Hz sample sees exactly one row. (Decrementing after the reset and testing > 0 left the last tick at a rounding
    // error from 0, and the 1 Hz row that falls on it read false: the pulse was missing from the dataset.)
    h.replaced = h.replacedLeft > dt / 2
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
    tr[k.replaced] = h.replaced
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
