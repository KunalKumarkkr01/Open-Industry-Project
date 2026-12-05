// WTP-3 water treatment works: the layout of docs/wtp3/contract.md §9, in world metres. +X is downstream (west to
// east), +Y is up, +Z is the front (the camera side). The hall floor is y = 0. ww.plant and ww.hall stand at the world
// origin, unturned, so their local metres are these.
//
// These positions are the contract. The visuals agent (W3) owns this file; a change goes through the coordinator, so
// the visuals, piping and instruments agents never move each other's equipment (§11.4). Every top-level name starts
// with ww / WW_, because a part's modules are joined into one scope when it is built (§11.3).

/**
 * The hall (§9): OIP's built-in building, 4 x 3 sections (40 x 30 m), an 11 m eave and a portal roof, centred at the
 * origin. The faces are the cladding's inner faces, measured from the building's wall modules (0.017 m inside the
 * footprint).
 */
export const WW_HALL = { x0: -19.98, x1: 19.98, z0: -14.98, z1: 14.98, eaveY: 11 }

/**
 * The building's wall columns (§9), measured from its wall modules: one on every 10 m grid line, 0.4 m wide, standing
 * 1.0 m in from the cladding, with a bracket 2.43 m deep between y 8 and 9. `xs` are the columns of the back and front
 * walls (z = ±15), `zs` those of the west and east walls (x = ±20). Nothing may stand in them.
 */
export const WW_WALL_COLUMNS = { xs: [-20, -10, 0, 10, 20], zs: [-15, -5, 5, 15], width: 0.4, depth: 1.0, bracket: { y0: 8, y1: 9, depth: 2.43 } }

/** Elevations of the gravity cascade (§3.1), metres above the hall floor. */
export const WW_ELEV = {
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
export const WW_EQUIPMENT = {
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
export const WW_LINK_AT = { link12: [-16.4, 1.0, -14.5], link13: [12.4, 1.0, -14.5], link23: [12.8, 1.0, -14.5] }

/** The doors (§9.2), [x, z], at the centres of the 10 m wall cells the building cuts them in. */
export const WW_DOORS = {
  personnel: { at: [5, -15], wall: 'back' },
  westDock: { at: [-20, 0], wall: 'west', note: 'Coagulant delivery (dock door)' },
  eastDock: { at: [20, 10], wall: 'east', note: 'Hypochlorite delivery (dock door)' },
  emergency: { at: [-5, 15], wall: 'front' },
}

/** Walkways and clearances (§9.3). */
export const WW_CLEARANCE = {
  mainWalkway: { z0: 9, z1: 15 },
  cabinetAisle: { z0: -14.2, z1: -11.6 },
  pipeHeadroomOverWalkways: 2.2,
  aroundVessels: 1.5,
}

/**
 * The end-suction pump sets (wwEquipment.js draws them from one downloaded model, docs/wtp3/layout.md): the model's
 * uniform scale `k`, the concrete plinth under its baseplate, and `yaw` (0: shaft along +X with the suction end at -X).
 * The suction and discharge nozzles below follow from these. Example: WW_PUMP_SETS.P501A.k is 1.3.
 */
export const WW_PUMP_SETS = {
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
export const WW_NOZZLES = {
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
export const WW_VALVES = (() => {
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
