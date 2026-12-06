// WTP-3 water treatment works: the hall round the plant inside the scene's building, and the control system's
// cabinets (docs/wtp3/contract.md §9, §11.4). It owns no physics and writes no tag. Its step reads the PLCs' outputs
// (alarms, commands, status) for the cabinet lamps and VFD keypads, and what each PLC reads (ctx.readPlcInput) for the
// HMIs' live values; docs/wtp3/layout.md lists every tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-works/parts/ww.hall --force` writes
// manifest.json and behavior.js beside it. It stands at the world origin, unturned, so its local metres are
// wwLayout.js's. The drawing is in ../_shared/wwHall.js (rack, floor, lights, safety, signs) and
// ../_shared/wwCabinets.js (the three line-ups and the remote I/O boxes).

// the rigs, built once: the lamp names in the order the rig declares them

// ---- from ../_shared/wwLayout.js ----
/**
 * The hall (§9): OIP's built-in building, 4 x 3 sections (40 x 30 m), an 11 m eave and a portal roof, centred at the
 * origin. The faces are the cladding's inner faces, measured from the building's wall modules (0.017 m inside the
 * footprint).
 */
const WW_HALL = { x0: -19.98, x1: 19.98, z0: -14.98, z1: 14.98, eaveY: 11 }

/**
 * The building's wall columns (§9), measured from its wall modules: one on every 10 m grid line, 0.4 m wide, standing
 * 1.0 m in from the cladding, with a bracket 2.43 m deep between y 8 and 9. `xs` are the columns of the back and front
 * walls (z = ±15), `zs` those of the west and east walls (x = ±20). Nothing may stand in them.
 */
const WW_WALL_COLUMNS = { xs: [-20, -10, 0, 10, 20], zs: [-15, -5, 5, 15], width: 0.4, depth: 1.0, bracket: { y0: 8, y1: 9, depth: 2.43 } }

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
const WW_DOORS = {
  personnel: { at: [5, -15], wall: 'back' },
  westDock: { at: [-20, 0], wall: 'west', note: 'Coagulant delivery (dock door)' },
  eastDock: { at: [20, 10], wall: 'east', note: 'Hypochlorite delivery (dock door)' },
  emergency: { at: [-5, 15], wall: 'front' },
}

/** Walkways and clearances (§9.3). */
const WW_CLEARANCE = {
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

/**
 * Every nozzle piping draws from or to (§11.4): `at` the flange face [x, y, z], `dir` the outward unit vector, `dn` the
 * nominal bore of the flange. Piping (W4) owns every flange at a nozzle; the equipment (W3) draws the stub or the pump
 * flange it bolts to. Vessel nozzles stand 0.2 m (steel tanks) or 0.15 m (filter boxes) off the shell. A nozzle that
 * moves is recorded in docs/wtp3/layout.md with its old and new position.
 *
 * Instrument tappings on the equipment (W4 seats the instrument on them) end in `_LT`, `_LS`, `_DP` or `_SAMPLE`.
 */

/**
 * The actuated valves (§3.9): wafer butterfly valves with pneumatic rack-and-pinion actuators, drawn and driven by
 * wwEquipment.js (body, actuator and the turning position indicator on top). `at` is the body's centre, `dir` the run's
 * direction (the flow), `dn` the bore and `len` the face-to-face length (EN 558 series 20). Piping (W4) draws the two
 * flanges the wafer is clamped between: its upstream face is at - dir x len/2, its downstream face at + dir x len/2.
 * The filter valves bolt straight onto their filter's nozzle, so their gallery stays the pipe runs' alone.
 * Example: WW_VALVES.XV212A is P-203's backwash water into F-201A's plenum.
 */

// ---- from ../_shared/wwCabinets.js ----
const WW_CAB_PI = Math.PI
const wwCabR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(6))
const wwCabV8 = (p) => p.map(wwCabR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

// the line-ups' depth (fronts at z -14.2, backs at -14.8, §9.2), plinth and height
const WW_CAB_FRONT_Z = WW_EQUIPMENT.CP01.front
const WW_CAB_BACK_Z = WW_EQUIPMENT.CP01.back
const WW_CAB_PLINTH = 0.1
const WW_CAB_H = 2.0
const WW_CAB_TOP = WW_CAB_PLINTH + WW_CAB_H
// the door's face, where the lamps, labels and HMI sit
const WW_CAB_DOOR_Z = WW_CAB_FRONT_Z + 0.022

/**
 * Every section of the three line-ups, left to right as seen from the plant: x span, kind ('plc', 'vfd', 'mcc') and
 * its title. A PLC section names its controller, a VFD the machine it drives, an MCC its starters.
 * Example: WW_CAB_SECTIONS.cp01Plc.x0 is -17.0.
 */
const WW_CAB_SECTIONS = (() => {
  const c1 = WW_EQUIPMENT.CP01.x0
  const c2 = WW_EQUIPMENT.CP02.x0
  const c3 = WW_EQUIPMENT.CP03.x0
  return {
    cp01Plc: { x0: c1, x1: c1 + 1.2, kind: 'plc', plc: 'PLC01', title: 'CP-01  PLC-01  INTAKE & COAGULATION' },
    vfd101a: { x0: c1 + 1.2, x1: c1 + 1.8, kind: 'vfd', machine: 'P101A', prefix: '', title: 'VFD-101A' },
    vfd101b: { x0: c1 + 1.8, x1: c1 + 2.4, kind: 'vfd', machine: 'P101B', prefix: '', title: 'VFD-101B' },
    vfd103: { x0: c1 + 2.4, x1: c1 + 3.0, kind: 'vfd', machine: 'M103', prefix: '', title: 'VFD-103' },
    mcc01: { x0: c1 + 3.0, x1: c1 + 5.0, kind: 'mcc', title: 'MCC-01  MOTOR CONTROL CENTRE' },
    cp02Plc: { x0: c2, x1: c2 + 1.2, kind: 'plc', plc: 'PLC02', title: 'CP-02  PLC-02  FILTRATION' },
    mcc02: { x0: c2 + 1.2, x1: c2 + 4.0, kind: 'mcc', title: 'MCC-02  BACKWASH & AIR SCOUR' },
    cp03Plc: { x0: c3, x1: c3 + 1.2, kind: 'plc', plc: 'PLC03', title: 'CP-03  PLC-03  CLEAR-WELL & DISTRIBUTION' },
    vfd501a: { x0: c3 + 1.2, x1: c3 + 2.0, kind: 'vfd', machine: 'P501A', prefix: 'PLC03::', title: 'VFD-501A' },
    vfd501b: { x0: c3 + 2.0, x1: c3 + 2.8, kind: 'vfd', machine: 'P501B', prefix: 'PLC03::', title: 'VFD-501B' },
    mcc03: { x0: c3 + 2.8, x1: c3 + 4.0, kind: 'mcc', title: 'MCC-03' },
  }
})()

/**
 * The MCC compartments: which section, the starter's title, the PLC output its RUN lamp follows (`run`, or `param`
 * for the hall's lighting supply) and the alarm its TRIP lamp follows. Two columns of compartments in a 2 m section.
 */
const WW_CAB_STARTERS = [
  { name: 'mccP102', section: 'mcc01', col: 0, row: 0, title: 'P-102  COAGULANT PUMP', run: 'P102_RUN', trip: 'ALM_P102_TRIP' },
  { name: 'mccM103Fan', section: 'mcc01', col: 0, row: 1, title: 'M-103  DRIVE SUPPLY', run: 'M103_RUN', trip: 'ALM_M103_TRIP' },
  { name: 'mccSupply1', section: 'mcc01', col: 1, row: 0, title: 'LIGHTING / SMALL POWER', param: 'lightsOn' },
  { name: 'mccP203', section: 'mcc02', col: 0, row: 0, title: 'P-203  BACKWASH PUMP  DOL', run: 'PLC02::P203_RUN', trip: 'PLC02::ALM_P203_TRIP' },
  { name: 'mccB204', section: 'mcc02', col: 1, row: 0, title: 'B-204  AIR BLOWER  DOL', run: 'PLC02::B204_RUN', trip: 'PLC02::ALM_B204_TRIP' },
  { name: 'mccSupply2', section: 'mcc02', col: 2, row: 0, title: 'ACTUATOR AIR COMPRESSOR', param: 'lightsOn' },
  { name: 'mccP401A', section: 'mcc03', col: 0, row: 0, title: 'P-401A  HYPO PUMP', run: 'PLC03::P401A_RUN', trip: 'PLC03::ALM_P401A_TRIP' },
  { name: 'mccP401B', section: 'mcc03', col: 0, row: 1, title: 'P-401B  HYPO PUMP', run: 'PLC03::P401B_RUN', trip: 'PLC03::ALM_P401B_TRIP' },
]

/** The remote I/O boxes (§9.2): where each stands (the front face's centre), which way it faces, its PLC and title. */
const WW_CAB_RIOS = {
  rio01: { at: WW_EQUIPMENT.RIO01.at, plc: 'PLC01', title: 'RIO-01  INTAKE' },
  rio02: { at: WW_EQUIPMENT.RIO02.at, plc: 'PLC02', title: 'RIO-02  FILTER GALLERY' },
  rio03: { at: WW_EQUIPMENT.RIO03.at, plc: 'PLC03', title: 'RIO-03  HIGH LIFT' },
}
const WW_CAB_RIO = { w: 0.6, h: 0.6, d: 0.25 }

// ---- what the lamps and the HMIs read ------------------------------------------------------------------------------

/**
 * Each PLC's alarms (wwTags.json `alarms`, bare names; src/core/wwVisuals.test.ts checks them against the table), the
 * tag prefix of its controller, and its link alarms (its COMMS lamp is dark while one stands).
 */
const WW_CAB_PLCS = {
  PLC01: {
    prefix: '',
    links: ['ALM_LINK12', 'ALM_LINK13'],
    alarms: ['ALM_LT101_FAULT', 'ALM_FT101_FAULT', 'ALM_AIT101_FAULT', 'ALM_FT102_FAULT', 'ALM_LT102_FAULT', 'ALM_P101A_CM_FAULT', 'ALM_P101A_VIB_HI', 'ALM_P101A_HF_HI', 'ALM_P101A_TBRG_HI', 'ALM_P101B_CM_FAULT', 'ALM_P101B_VIB_HI', 'ALM_P101B_HF_HI', 'ALM_P101B_TBRG_HI', 'ALM_M103_CM_FAULT', 'ALM_M103_VIB_HI', 'ALM_M103_GMF_HI', 'ALM_P101A_TRIP', 'ALM_P101B_TRIP', 'ALM_M103_TRIP', 'ALM_P102_TRIP', 'ALM_P101_CHANGEOVER', 'ALM_P101_BOTH_FAILED', 'ALM_P101_NOFLOW', 'ALM_P101_LOWFLOW', 'ALM_LINK12', 'ALM_LINK13', 'ALM_LT101_LL', 'ALM_LT101_HH', 'ALM_AIT101_HH', 'ALM_P102_DOSE_LO', 'ALM_COAG_FAIL', 'ALM_LT102_LO', 'ALM_CW_HH_HW'],
  },
  PLC02: {
    prefix: 'PLC02::',
    links: ['ALM_LINK12', 'ALM_LINK23'],
    alarms: ['ALM_LT201A_FAULT', 'ALM_LT201B_FAULT', 'ALM_DPT202A_FAULT', 'ALM_DPT202B_FAULT', 'ALM_AIT203A_FAULT', 'ALM_AIT203B_FAULT', 'ALM_FT204_FAULT', 'ALM_PT205_FAULT', 'ALM_PT206_FAULT', 'ALM_P203_CM_FAULT', 'ALM_P203_VIB_HI', 'ALM_P203_HF_HI', 'ALM_P203_TBRG_HI', 'ALM_B204_CM_FAULT', 'ALM_B204_VIB_HI', 'ALM_B204_HF_HI', 'ALM_B204_TBRG_HI', 'ALM_P203_TRIP', 'ALM_B204_TRIP', 'ALM_LINK12', 'ALM_LINK23', 'ALM_DPT202A_HI', 'ALM_LT201A_HH', 'ALM_AIT203A_HI', 'ALM_DPT202B_HI', 'ALM_LT201B_HH', 'ALM_AIT203B_HI', 'ALM_XV210A_FAIL', 'ALM_XV211A_FAIL', 'ALM_XV212A_FAIL', 'ALM_XV213A_FAIL', 'ALM_XV214A_FAIL', 'ALM_XV215A_FAIL', 'ALM_XV210B_FAIL', 'ALM_XV211B_FAIL', 'ALM_XV212B_FAIL', 'ALM_XV213B_FAIL', 'ALM_XV214B_FAIL', 'ALM_XV215B_FAIL', 'ALM_F201A_DRAIN', 'ALM_F201B_DRAIN', 'ALM_BW_FLOW_LO', 'ALM_B204_INLET_LO', 'ALM_FILTERS_OUT', 'ALM_BW_HELD', 'ALM_BW_ABORT_A', 'ALM_BW_ABORT_B'],
  },
  PLC03: {
    prefix: 'PLC03::',
    links: ['ALM_LINK13', 'ALM_LINK23'],
    alarms: ['ALM_LT301_FAULT', 'ALM_FT301_FAULT', 'ALM_AIT401_FAULT', 'ALM_AIT402_FAULT', 'ALM_AIT403_FAULT', 'ALM_LT401_FAULT', 'ALM_PT501_FAULT', 'ALM_FT502_FAULT', 'ALM_P501A_CM_FAULT', 'ALM_P501A_VIB_HI', 'ALM_P501A_HF_HI', 'ALM_P501A_TBRG_HI', 'ALM_P501B_CM_FAULT', 'ALM_P501B_VIB_HI', 'ALM_P501B_HF_HI', 'ALM_P501B_TBRG_HI', 'ALM_P401A_TRIP', 'ALM_P401B_TRIP', 'ALM_P501A_TRIP', 'ALM_P501B_TRIP', 'ALM_P401_CHANGEOVER', 'ALM_P401_BOTH_FAILED', 'ALM_P501_CHANGEOVER', 'ALM_P501_BOTH_FAILED', 'ALM_P501_NOFLOW', 'ALM_P501_LOWFLOW', 'ALM_LINK13', 'ALM_LINK23', 'ALM_LT301_HI', 'ALM_LT301_HH', 'ALM_LT301_LO', 'ALM_CT_LOW', 'ALM_LT301_LL_SW', 'ALM_AIT401_LO', 'ALM_AIT401_HI', 'ALM_AIT402_LO', 'ALM_AIT402_HI', 'ALM_AIT403_LO', 'ALM_AIT403_HI', 'ALM_LT401_LO', 'ALM_PT501_LO', 'ALM_PT501_HI', 'ALM_DISINFECTION_LOST'],
  },
}

// the alarms of the field devices wired to each remote I/O box: any one lights its FAULT lamp
const WW_CAB_RIO_FAULTS = {
  rio01: ['ALM_LT101_FAULT', 'ALM_FT101_FAULT', 'ALM_AIT101_FAULT', 'ALM_P101A_CM_FAULT', 'ALM_P101B_CM_FAULT'],
  rio02: ['PLC02::ALM_LT201A_FAULT', 'PLC02::ALM_LT201B_FAULT', 'PLC02::ALM_DPT202A_FAULT', 'PLC02::ALM_DPT202B_FAULT', 'PLC02::ALM_AIT203A_FAULT', 'PLC02::ALM_AIT203B_FAULT', ...['A', 'B'].flatMap((x) => ['210', '211', '212', '213', '214', '215'].map((v) => `PLC02::ALM_XV${v}${x}_FAIL`))],
  rio03: ['PLC03::ALM_PT501_FAULT', 'PLC03::ALM_FT502_FAULT', 'PLC03::ALM_P501A_CM_FAULT', 'PLC03::ALM_P501B_CM_FAULT'],
}

// the filter's backwash steps (§7.3), as the HMI names them
const WW_CAB_BW_STEPS = ['IN SERVICE', 'WAIT', 'LIMIT', 'DRAIN DOWN', 'AIR SCOUR', 'AIR OFF', 'WATER WASH', 'SETTLE', 'TO WASTE', 'RETURN', 'OUT OF SERVICE', 'OOS BY HAND']

// lamp colours, linear r,g,b: lit, then dark
const WW_CAB_GREEN = [[0.1, 1, 0.2], [0.02, 0.12, 0.04]]
const WW_CAB_RED = [[1, 0.06, 0.03], [0.14, 0.02, 0.02]]
const WW_CAB_AMBER = [[1, 0.55, 0.02], [0.14, 0.08, 0.01]]
const WW_CAB_WHITE = [[1, 0.97, 0.9], [0.22, 0.22, 0.22]]
const WW_CAB_INK = [0.03, 0.03, 0.05]
// the HMI's ink: a label prints on a pale plate, so the page is the pale grey of an ISA-101 overview, its rows in dark
// grey, the title in dark blue and the alarm rows in red
const WW_CAB_SCREEN_INK = [0.08, 0.09, 0.1]
const WW_CAB_SCREEN_TITLE = [0.02, 0.1, 0.4]
const WW_CAB_SCREEN_ALARM = [0.6, 0.03, 0.02]
// the VFD keypad's display: dark green on its pale display
const WW_CAB_KEYPAD_INK = [0.02, 0.25, 0.08]
// the HMI's rows: how many, and the period (sim seconds) the step refreshes them at, so a noisy value does not
// redraw every label canvas every tick
const WW_CAB_HMI_ROWS = 7
const WW_CAB_HMI_PERIOD_S = 1

/**
 * A number as the HMI prints it, or '--' while the PLC has not read it (no controller scanning yet).
 * In: the value (number | boolean | undefined), decimals. Out: text. Example: wwCabNum(32.17, 1) is '32.2'.
 */
function wwCabNum(v, dp) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(dp) : '--'
}

/**
 * Every cabinet lamp's state as the PLCs stand this tick.
 * In: readTag(name) → boolean (a PLC output), plcIn(name) → the value a PLC reads, or undefined while none scans,
 * lightsOn (the hall's lighting param, which the supply lamps follow).
 * Out: { <lamp name>: boolean } for every name of wwCabinetsRig().lamps.
 * Example: for (const [n, on] of Object.entries(wwCabinetLamps(rt, pi, true))) ctx.setEmissive(n, on).
 */
function wwCabinetLamps(readTag, plcIn, lightsOn) {
  const on = (n) => readTag(n) === true
  const any = (names) => names.some(on)
  const out = {}
  for (const [plc, P] of Object.entries(WW_CAB_PLCS)) {
    const key = plc.toLowerCase()
    // RUN while the controller scans: it has read its inputs
    const scanning = plcIn(`${P.prefix}ALM_ANY`) !== undefined || plcIn(`${P.prefix}${plc === 'PLC01' ? 'LT101' : plc === 'PLC02' ? 'LT201A' : 'LT301'}`) !== undefined
    out[`${key}Run`] = scanning
    out[`${key}Fault`] = on(`${P.prefix}ALM_ANY`)
    out[`${key}Comms`] = scanning && !any(P.links.map((n) => `${P.prefix}${n}`))
  }
  for (const [key, s] of Object.entries(WW_CAB_SECTIONS)) {
    if (s.kind !== 'vfd') continue
    out[`${key}Run`] = on(`${s.prefix}${s.machine}_RUN`)
    out[`${key}Trip`] = on(`${s.prefix}ALM_${s.machine}_TRIP`)
    out[`${key}Ready`] = !out[`${key}Trip`]
  }
  for (const m of WW_CAB_STARTERS) out[m.name] = m.param ? lightsOn === true : on(m.run)
  for (const m of WW_CAB_STARTERS) if (m.trip) out[`${m.name}Trip`] = on(m.trip)
  for (const [key, r] of Object.entries(WW_CAB_RIOS)) {
    const scanning = out[`${r.plc.toLowerCase()}Run`]
    out[`${key}Run`] = scanning
    out[`${key}Fault`] = any(WW_CAB_RIO_FAULTS[key])
    out[`${key}Comms`] = scanning
  }
  return out
}

/**
 * A VFD keypad's text: the output frequency from the PLC's speed reference while it runs.
 * In: readTag, readNumber (PLC outputs), the section. Out: text. Example: '37.0 Hz  RUN'.
 */
function wwCabKeypad(readTag, readNumber, s) {
  if (readTag(`${s.prefix}ALM_${s.machine}_TRIP`) === true) return 'F0001 TRIP'
  if (readTag(`${s.prefix}${s.machine}_RUN`) !== true) return '0.0 Hz  RDY'
  return `${((Number(readNumber(`${s.prefix}${s.machine}_SPEED_SP`)) || 0) * 0.5).toFixed(1)} Hz  RUN`
}

/**
 * The standing alarms of a PLC as the HMI's two alarm rows: the count and the first one, then the second.
 * In: readTag, the PLC key. Out: [row1, row2]. Example: ['2 ALARMS  P101A VIB HI', 'LT101 LL'].
 */
function wwCabAlarmRows(readTag, plc) {
  const P = WW_CAB_PLCS[plc]
  const standing = P.alarms.filter((a) => readTag(`${P.prefix}${a}`) === true)
  const nice = (a) => a.replace(/^ALM_/, '').replace(/_/g, ' ')
  if (standing.length === 0) return ['NO ACTIVE ALARMS', '']
  return [`${standing.length} ALARM${standing.length > 1 ? 'S' : ''}  ${nice(standing[0])}`, standing[1] ? nice(standing[1]) : '']
}

/**
 * Every HMI row and VFD keypad as text: each PLC's overview page, from what the PLC reads (its transmitters, through
 * ctx.readPlcInput) and its own outputs (commands, status, alarms).
 * In: readTag(name) → boolean and readNumber(name) → number (PLC outputs), plcIn(name) → what the PLC reads.
 * Out: { <display name>: text }, the names the HMI and keypad label links follow.
 * Example: for (const [k, v] of Object.entries(wwCabinetDisplays(rt, rn, pi))) ctx.display(k, v).
 */
function wwCabinetDisplays(readTag, readNumber, plcIn) {
  const on = (n) => readTag(n) === true
  const n = (name, dp) => wwCabNum(plcIn(name), dp)
  const sp = (name) => `${Math.round(Number(readNumber(name)) || 0)} %`
  const run = (name) => (on(name) ? 'RUN' : 'STOP')
  const pump = (tag, p, cur) => `${tag} ${on(`${p}_RUN`) ? `RUN ${sp(`${p}_SPEED_SP`)}` : 'STBY'}${cur ? ` ${n(cur, 1)} A` : ''}`
  const out = {}
  // PLC-01: intake, coagulation, flocculation
  const a1 = wwCabAlarmRows(readTag, 'PLC01')
  Object.assign(out, {
    hmi01Row1: `T-101  LT-101 ${n('LT101', 1)} %   XV-101 ${on('XV101_OPEN') ? 'OPEN' : 'SHUT'}`,
    hmi01Row2: `RAW  AIT-101 ${n('AIT101', 1)} NTU   TT-101 ${n('TT101', 1)} °C`,
    hmi01Row3: `INTAKE  FT-101 ${n('FT101', 1)} m³/h  SP ${wwCabNum(readNumber('FLOW_SP'), 1)}  PT-101 ${n('PT101', 2)} bar`,
    hmi01Row4: `${pump('P-101A', 'P101A', 'P101A_CUR')}   ${pump('P-101B', 'P101B', 'P101B_CUR')}`,
    hmi01Row5: `COAG  P-102 ${on('P102_RUN') ? sp('P102_SPEED_SP') : 'STOP'}  FT-102 ${n('FT102', 2)} L/h  T-102 ${n('LT102', 0)} %`,
    hmi01Row6: a1[0],
    hmi01Row7: a1[1] || `FLOC  M-103 ${run('M103_RUN')} ${sp('M103_SPEED_SP')}  ${n('M103_CUR', 2)} A`,
  })
  // PLC-02: filtration
  const step = (x) => {
    const s = Math.round(Number(readNumber(`PLC02::BW_STEP_${x}`)) || 0)
    return WW_CAB_BW_STEPS[s] ?? `STEP ${s}`
  }
  const filter = (x) => `F-201${x}  ${step(x)}  LT ${n(`PLC02::LT201${x}`, 1)} %  DP ${n(`PLC02::DPT202${x}`, 3)} bar  ${n(`PLC02::AIT203${x}`, 2)} NTU`
  const valves = (x) => `${x}: ${['210', '211', '212', '213', '214', '215'].map((v) => `${v} ${on(`PLC02::XV${v}${x}_OPEN`) ? 'O' : '-'}`).join('  ')}`
  const a2 = wwCabAlarmRows(readTag, 'PLC02')
  Object.assign(out, {
    hmi02Row1: filter('A'),
    hmi02Row2: filter('B'),
    hmi02Row3: `WASH  P-203 ${run('PLC02::P203_RUN')}  FT-204 ${n('PLC02::FT204', 0)} m³/h   B-204 ${run('PLC02::B204_RUN')}  PT-205 ${n('PLC02::PT205', 2)} bar`,
    hmi02Row4: `VALVES ${valves('A')}`,
    hmi02Row5: `VALVES ${valves('B')}`,
    hmi02Row6: a2[0],
    hmi02Row7: a2[1] || `B-204 INLET PT-206 ${n('PLC02::PT206', 0)} mbar   ${on('PLC02::FILTER_LIMITING') ? 'INTAKE LIMITED' : 'NO FLOW LIMIT'}`,
  })
  // PLC-03: clear-well, disinfection, distribution
  const a3 = wwCabAlarmRows(readTag, 'PLC03')
  Object.assign(out, {
    hmi03Row1: `T-301  LT-301 ${n('PLC03::LT301', 1)} %   FT-301 ${n('PLC03::FT301', 1)} m³/h`,
    hmi03Row2: `CL2 IN  AIT-401 ${n('PLC03::AIT401', 2)} mg/L   SP ${wwCabNum(readNumber('PLC03::CL_IN_SP'), 2)}`,
    hmi03Row3: `FINAL  AIT-402 ${n('PLC03::AIT402', 2)} mg/L   AIT-403 ${n('PLC03::AIT403', 2)} pH`,
    hmi03Row4: `HYPO  ${pump('P-401A', 'PLC03::P401A')}  ${pump('P-401B', 'PLC03::P401B')}  T-401 ${n('PLC03::LT401', 0)} %`,
    hmi03Row5: `MAIN  PT-501 ${n('PLC03::PT501', 2)} bar   FT-502 ${n('PLC03::FT502', 1)} m³/h`,
    hmi03Row6: a3[0],
    hmi03Row7: a3[1] || `${pump('P-501A', 'PLC03::P501A', 'PLC03::P501A_CUR')}   ${pump('P-501B', 'PLC03::P501B', 'PLC03::P501B_CUR')}`,
  })
  for (const [key, s] of Object.entries(WW_CAB_SECTIONS)) if (s.kind === 'vfd') out[`${key}Keypad`] = wwCabKeypad(readTag, readNumber, s)
  return out
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A panel-mounted 22 mm pilot lamp facing +Z, as a rig lamp link.
 * In: lamp name, centre of its lens, [lit, dark] colours, optional rest param. Out: a rig link.
 * Example: wwCabLamp('plc01Run', [x, 1.62, z], WW_CAB_GREEN).
 */
function wwCabLamp(name, at, colors, param) {
  return { name, shape: { kind: 'cylinder', radius: 0.011, height: 0.014 }, offset: wwCabV8(at), rotation: [wwCabR8(WW_CAB_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: colors[0], offColor: colors[1], ...(param ? { param } : {}) }] }
}

/**
 * A text label facing +Z (or the way given), static or following a display.
 * In: link name, text, where, [w, h], ink, optional display name, optional yaw. Out: a rig label link.
 * Example: wwCabText('plate_cp01Plc', 'CP-01 ...', [x, 2.02, z], [0.56, 0.05]).
 */
function wwCabText(name, text, at, size, color, from, yaw) {
  return { name, shape: { kind: 'label', text, ...(from ? { textFrom: from } : {}), size: wwCabV8(size), color: color ?? WW_CAB_INK }, offset: wwCabV8(at), ...(yaw ? { rotation: [0, wwCabR8(yaw), 0] } : {}) }
}

/** A section's centre x. In: a WW_CAB_SECTIONS entry. Out: x. */
const wwCabMid = (s) => (s.x0 + s.x1) / 2

/** The HMI's place on a PLC section's left door: its screen's centre. In: the section. Out: [x, y, z]. */
const wwCabHmiAt = (s) => [s.x0 + (s.x1 - s.x0) / 4, 1.5, WW_CAB_DOOR_Z + 0.034]

/**
 * The cabinets' rig: the lamps, the nameplates and legends, the HMIs' rows and the VFD keypads (labels following the
 * step's displays), the remote I/O boxes' lamps and plates, and the line-ups' colliders.
 * In: nothing. Out: { links, lamps }: the links, and the lamp names for definePart's `lamps`.
 * Example: ww.hall's rig() joins these with wwHallRig()'s.
 */
function wwCabinetsRig() {
  const z = WW_CAB_DOOR_Z
  const links = []
  const lamps = []
  const lamp = (name, at, colors, param) => {
    links.push(wwCabLamp(name, at, colors, param))
    lamps.push(name)
  }
  const legend = (name, text, at, w) => links.push(wwCabText(name, text, at, [w ?? 0.09, 0.024]))
  for (const [key, s] of Object.entries(WW_CAB_SECTIONS)) {
    const w = s.x1 - s.x0
    links.push(wwCabText(`plate_${key}`, s.title, [wwCabMid(s), WW_CAB_TOP - 0.075, WW_CAB_FRONT_Z + 0.006], [Math.min(1.1, w - 0.1), 0.05]))
    if (s.kind === 'plc') {
      const key2 = s.plc.toLowerCase()
      const [hx, hy, hz] = wwCabHmiAt(s)
      const rows = WW_CAB_HMI_ROWS
      const pitch = 0.038
      const num = s.plc.slice(3)
      links.push(wwCabText(`hmi${num}Title`, `HMI-${num}  ${s.title.split('  ').slice(2).join(' ')}`, [hx, hy + 0.155, hz], [0.46, 0.034], WW_CAB_SCREEN_TITLE))
      for (let i = 1; i <= rows; i++) {
        // row 6 carries the alarm summary in red; row 7 is a second alarm or, with none, a process line
        const alarmRow = i === 6
        links.push(wwCabText(`hmi${num}Line${i}`, i === 1 ? 'PLC STOPPED' : '', [hx, hy + 0.155 - i * pitch, hz], [0.46, 0.03], alarmRow ? WW_CAB_SCREEN_ALARM : WW_CAB_SCREEN_INK, `hmi${num}Row${i}`))
      }
      links.push(wwCabText(`lblHmi${num}`, `HMI-${num}`, [hx, hy - 0.215, z + 0.004], [0.1, 0.022]))
      const rx = s.x1 - (s.x1 - s.x0) / 4
      const ly = 1.62
      lamp(`${key2}Run`, [rx - 0.12, ly, z + 0.012], WW_CAB_GREEN)
      lamp(`${key2}Fault`, [rx, ly, z + 0.012], WW_CAB_RED)
      lamp(`${key2}Comms`, [rx + 0.12, ly, z + 0.012], WW_CAB_AMBER)
      legend(`lg_${key2}Run`, 'RUN', [rx - 0.12, ly - 0.045, z + 0.004])
      legend(`lg_${key2}Fault`, 'FAULT', [rx, ly - 0.045, z + 0.004])
      legend(`lg_${key2}Comms`, 'LINKS', [rx + 0.12, ly - 0.045, z + 0.004])
      legend(`lg_${key2}Estop`, 'EMERGENCY STOP', [rx, 1.27, z + 0.004], 0.16)
      legend(`lg_${key2}Reset`, 'RESET', [rx - 0.09, 1.07, z + 0.004])
      legend(`lg_${key2}Test`, 'LAMP TEST', [rx + 0.09, 1.07, z + 0.004], 0.1)
    } else if (s.kind === 'vfd') {
      const vx = wwCabMid(s)
      lamp(`${key}Run`, [vx - 0.1, 1.2, z + 0.012], WW_CAB_GREEN)
      lamp(`${key}Trip`, [vx, 1.2, z + 0.012], WW_CAB_RED)
      lamp(`${key}Ready`, [vx + 0.1, 1.2, z + 0.012], WW_CAB_WHITE)
      legend(`lg_${key}Run`, 'RUN', [vx - 0.1, 1.155, z + 0.004])
      legend(`lg_${key}Trip`, 'TRIP', [vx, 1.155, z + 0.004])
      legend(`lg_${key}Ready`, 'READY', [vx + 0.1, 1.155, z + 0.004])
      links.push(wwCabText(`${key}Display`, '0.0 Hz', [vx, 1.49, z + 0.02], [0.075, 0.035], WW_CAB_KEYPAD_INK, `${key}Keypad`))
      links.push(wwCabText(`lbl_${key}Danger`, 'DANGER 400 V', [vx, 1.7, z + 0.006], [0.14, 0.022]))
    }
  }
  for (const m of WW_CAB_STARTERS) {
    const { cx, cy } = wwCabCompartment(m)
    lamp(m.name, [cx + 0.15, cy + 0.1, z + 0.012], m.param ? WW_CAB_WHITE : WW_CAB_GREEN, m.param)
    if (m.trip) lamp(`${m.name}Trip`, [cx + 0.15, cy - 0.0, z + 0.012], WW_CAB_RED)
    links.push(wwCabText(`lg_${m.name}`, m.title, [cx, cy + 0.215, z + 0.004], [0.56, 0.03]))
  }
  for (const [key, r] of Object.entries(WW_CAB_RIOS)) {
    const [x, y, fz] = r.at
    const ly = y + WW_CAB_RIO.h / 2 - 0.09
    lamp(`${key}Run`, [x - 0.1, ly, fz + 0.01], WW_CAB_GREEN)
    lamp(`${key}Fault`, [x, ly, fz + 0.01], WW_CAB_RED)
    lamp(`${key}Comms`, [x + 0.1, ly, fz + 0.01], WW_CAB_AMBER)
    legend(`lg_${key}Run`, 'RUN', [x - 0.1, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Fault`, 'FAULT', [x, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Comms`, 'COMMS', [x + 0.1, ly - 0.045, fz + 0.004])
    links.push(wwCabText(`plate_${key}`, r.title, [x, y - WW_CAB_RIO.h / 2 - 0.07, fz + 0.004], [0.5, 0.06]))
    links.push(wwCabText(`lbl_${key}Io`, `PROFINET REMOTE I/O  ${r.plc.replace('PLC', 'PLC-')}`, [x, y - 0.12, fz + 0.004], [0.38, 0.024]))
  }
  for (const cp of ['CP01', 'CP02', 'CP03']) {
    const c = WW_EQUIPMENT[cp]
    links.push({ name: `${cp}Body`, shape: { kind: 'box', size: wwCabV8([c.x1 - c.x0, WW_CAB_TOP, c.front - c.back]) }, offset: wwCabV8([(c.x0 + c.x1) / 2, WW_CAB_TOP / 2, (c.front + c.back) / 2]), hidden: true })
  }
  return { links, lamps }
}

/**
 * An MCC compartment's door centre: compartments 0.6 tall from under the top band, in columns across the section.
 * In: a WW_CAB_STARTERS entry. Out: { cx, cy, w }. Example: wwCabCompartment(WW_CAB_STARTERS[0]).
 */
function wwCabCompartment(m) {
  const s = WW_CAB_SECTIONS[m.section]
  const cols = Math.max(1, Math.round((s.x1 - s.x0) / 0.9))
  const w = (s.x1 - s.x0) / cols
  const cx = s.x0 + w * (m.col + 0.5)
  const cy = WW_CAB_TOP - 0.15 - 0.3 - m.row * 0.62
  return { cx, cy, w }
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * One cabinet door: a raised panel with a swing handle on its opening edge.
 * In: the bucket helpers, x span, y span, which edge opens (-1 left, +1 right). Out: nothing.
 * Example: wwCabDoor(bbox, box, -17, -16.4, 0.13, 1.95, 1).
 */
function wwCabDoor(bbox, box, x0, x1, y0, y1, opens) {
  const w = x1 - x0 - 0.012
  bbox('cabGrey', [w, y1 - y0, 0.02], [(x0 + x1) / 2, (y0 + y1) / 2, WW_CAB_FRONT_Z + 0.01], 0.004)
  const hx = opens > 0 ? x1 - 0.06 : x0 + 0.06
  const hy = Math.min(1.15, (y0 + y1) / 2)
  box('cabBlack', [0.04, 0.2, 0.01], [hx, hy, WW_CAB_FRONT_Z + 0.025])
  box('cabBlack', [0.025, 0.14, 0.03], [hx, hy - 0.01, WW_CAB_FRONT_Z + 0.04])
}

/**
 * A line-up drawn: the plinth, the cabinet bodies with their roof canopy, every door and handle, the HMIs, the VFD
 * keypads and vent grilles, the MCC isolators, the emergency stops and buttons, the white plates under every label and
 * the warning labels' yellow backgrounds. In: the builder, the bucket helpers, the line-up's sections. Out: nothing.
 */
function wwCabLineup(g, put, box, bbox, sections) {
  const x0 = Math.min(...sections.map((s) => s.x0))
  const x1 = Math.max(...sections.map((s) => s.x1))
  const zc = (WW_CAB_BACK_Z + WW_CAB_FRONT_Z) / 2
  const depth = WW_CAB_FRONT_Z - WW_CAB_BACK_Z
  const z = WW_CAB_DOOR_Z
  const doorTop = WW_CAB_TOP - 0.15
  const bezel = (mat, at, r) => put(mat, g.cylinder(r, 0.012, wwCabV8(at), { axis: 'z', segments: 18 }))
  box('cabBlack', [x1 - x0 - 0.04, WW_CAB_PLINTH, depth - 0.04], [(x0 + x1) / 2, WW_CAB_PLINTH / 2, zc])
  box('cabGrey', [x1 - x0 + 0.03, 0.02, depth + 0.06], [(x0 + x1) / 2, WW_CAB_TOP + 0.01, zc + 0.01])
  for (const s of sections) {
    const xm = wwCabMid(s)
    bbox('cabGrey', [s.x1 - s.x0 - 0.004, WW_CAB_H, depth], [xm, WW_CAB_PLINTH + WW_CAB_H / 2, zc], 0.006)
    box('cabWhite', [Math.min(1.12, s.x1 - s.x0 - 0.08), 0.07, 0.004], [xm, WW_CAB_TOP - 0.075, WW_CAB_FRONT_Z + 0.002])
    if (s.kind === 'plc') {
      const pm = xm
      wwCabDoor(bbox, box, s.x0, pm, WW_CAB_PLINTH + 0.03, doorTop, 1)
      wwCabDoor(bbox, box, pm, s.x1, WW_CAB_PLINTH + 0.03, doorTop, -1)
      const [hx, hy] = wwCabHmiAt(s)
      bbox('cabBlack', [0.5, 0.4, 0.03], [hx, hy, z + 0.015], 0.008)
      box('cabScreen', [0.47, 0.335, 0.004], [hx, hy, z + 0.031])
      box('cabWhite', [0.12, 0.03, 0.003], [hx, hy - 0.215, z + 0.001])
      const rx = s.x1 - (s.x1 - s.x0) / 4
      for (const dx of [-0.12, 0, 0.12]) bezel('cabSteel', [rx + dx, 1.62, z + 0.006], 0.017)
      box('cabYellow', [0.11, 0.11, 0.004], [rx, 1.35, z + 0.002])
      put('cabRed', g.lathe([[0, 0], [0.02, 0], [0.02, 0.02], [0.034, 0.024], [0.036, 0.04], [0.025, 0.05], [0, 0.052]], { axis: 'z', segments: 24, center: wwCabV8([rx, 1.35, z]) }))
      put('cabBlue', g.cylinder(0.014, 0.02, wwCabV8([rx - 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
      put('cabWhite', g.cylinder(0.014, 0.02, wwCabV8([rx + 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
      for (const dx of [-0.09, 0.09]) bezel('cabSteel', [rx + dx, 1.12, z + 0.002], 0.019)
      for (const dx of [-0.12, 0, 0.12]) box('cabWhite', [0.095, 0.028, 0.003], [rx + dx, 1.575, z + 0.001])
      box('cabWhite', [0.17, 0.028, 0.003], [rx, 1.27, z + 0.001])
      for (const dx of [-0.09, 0.09]) box('cabWhite', [0.11, 0.028, 0.003], [rx + dx, 1.07, z + 0.001])
    } else if (s.kind === 'vfd') {
      const vx = xm
      wwCabDoor(bbox, box, s.x0, s.x1, WW_CAB_PLINTH + 0.03, doorTop, 1)
      bbox('cabBlack', [0.13, 0.17, 0.02], [vx, 1.45, z + 0.008], 0.004)
      box('cabScreen', [0.09, 0.045, 0.003], [vx, 1.49, z + 0.019])
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) put('cabGrey', g.cylinder(0.008, 0.006, wwCabV8([vx - 0.03 + i * 0.03, 1.41 - j * 0.03, z + 0.02]), { axis: 'z', segments: 10 }))
      for (const dx of [-0.1, 0, 0.1]) bezel('cabSteel', [vx + dx, 1.2, z + 0.006], 0.017)
      for (const dx of [-0.1, 0, 0.1]) box('cabWhite', [0.095, 0.028, 0.003], [vx + dx, 1.155, z + 0.001])
      for (const gy of [1.86, 0.38]) {
        box('cabBlack', [Math.min(0.5, s.x1 - s.x0 - 0.2), 0.22, 0.01], [vx, gy, z + 0.002])
        for (let i = 0; i < 6; i++) box('cabGrey', [Math.min(0.48, s.x1 - s.x0 - 0.22), 0.012, 0.012], [vx, gy - 0.09 + i * 0.036, z + 0.009])
      }
      box('cabYellow', [0.16, 0.035, 0.003], [vx, 1.7, z + 0.003])
    } else {
      // an MCC: rows of compartment doors in columns, each with a rotary isolator; the starters' doors carry lamps
      const cols = Math.max(1, Math.round((s.x1 - s.x0) / 0.9))
      const w = (s.x1 - s.x0) / cols
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < 3; r++) {
          const top = doorTop - r * 0.62
          const cx = s.x0 + w * (c + 0.5)
          const cy = top - 0.3
          wwCabDoor(bbox, box, s.x0 + w * c, s.x0 + w * (c + 1), top - 0.6, top, 1)
          box('cabYellow', [0.12, 0.12, 0.004], [cx - 0.2, cy, z + 0.002])
          put('cabRed', g.cylinder(0.035, 0.03, wwCabV8([cx - 0.2, cy, z + 0.018]), { axis: 'z', segments: 20 }))
          box('cabRed', [0.022, 0.1, 0.03], [cx - 0.2, cy + 0.03, z + 0.035])
          box('cabWhite', [Math.min(0.6, w - 0.12), 0.034, 0.003], [cx, cy + 0.215, z + 0.001])
        }
      }
      for (const m of WW_CAB_STARTERS.filter((m) => WW_CAB_SECTIONS[m.section] === s)) {
        const { cx, cy } = wwCabCompartment(m)
        bezel('cabSteel', [cx + 0.15, cy + 0.1, z + 0.006], 0.017)
        if (m.trip) bezel('cabSteel', [cx + 0.15, cy, z + 0.006], 0.017)
      }
      box('cabYellow', [0.16, 0.035, 0.003], [x1 - 0.2, 0.3, z + 0.003])
    }
  }
  // the cable entries on the roof: gland plates where the ladders drop in
  for (const s of sections) box('cabBlack', [Math.min(0.5, s.x1 - s.x0 - 0.1), 0.03, 0.3], [wwCabMid(s), WW_CAB_TOP + 0.035, zc - 0.05])
}

/**
 * A remote I/O box: an IP66 steel enclosure with a hinged door, a quarter-turn lock, lamp bezels, cable glands under
 * it and the white plates of its labels; on a rack post it hangs on two channels, on the roof it stands on its own post.
 * In: the builder, the bucket helpers, the box's entry of WW_CAB_RIOS, whether it stands on a post of its own.
 * Out: nothing. Example: wwCabRio(g, put, box, bbox, WW_CAB_RIOS.rio01, false).
 */
function wwCabRio(g, put, box, bbox, r, ownPost) {
  const { w, h, d } = WW_CAB_RIO
  const [x, y, fz] = r.at
  const zc = fz - d / 2
  for (const dy of [-0.2, 0.2]) box('cabSteel', [0.5, 0.04, 0.05], [x, y + dy, fz - d - 0.025])
  bbox('cabGrey', [w, h, d - 0.02], [x, y, zc - 0.01], 0.01)
  bbox('cabGrey', [w - 0.02, h - 0.02, 0.02], [x, y, fz - 0.01], 0.006)
  for (const dy of [-0.2, 0.2]) box('cabBlack', [0.02, 0.06, 0.02], [x - w / 2 - 0.005, y + dy, fz - 0.01])
  put('cabBlack', g.cylinder(0.015, 0.02, wwCabV8([x + w / 2 - 0.06, y, fz + 0.01]), { axis: 'z', segments: 14 }))
  const ly = y + h / 2 - 0.09
  for (const dx of [-0.1, 0, 0.1]) {
    put('cabSteel', g.cylinder(0.017, 0.012, wwCabV8([x + dx, ly, fz + 0.006]), { axis: 'z', segments: 18 }))
    box('cabWhite', [0.095, 0.028, 0.003], [x + dx, ly - 0.045, fz + 0.0015])
  }
  box('cabWhite', [0.4, 0.032, 0.003], [x, y - 0.12, fz + 0.0015])
  for (let i = 0; i < 6; i++) put('cabBlack', g.cylinder(0.012, 0.04, wwCabV8([x - 0.2 + i * 0.08, y - h / 2 - 0.02, zc]), { segments: 10 }))
  box('cabWhite', [0.52, 0.075, 0.004], [x, y - h / 2 - 0.07, fz + 0.001])
  if (ownPost) {
    const foot = WW_EQUIPMENT.T301.top
    box('cabSteel', [0.08, y - foot + 0.2, 0.08], [x, (y + foot + 0.2) / 2, fz - d - 0.09])
    box('cabSteel', [0.3, 0.015, 0.3], [x, foot + 0.008, fz - d - 0.09])
  }
}

/**
 * The cabinets drawn: the three line-ups and the remote I/O boxes, in buckets by material.
 * In: the geometry builder. Out: MeshPart[]. Example: ww.hall's geometry(g) joins these with wwHallGeometry's.
 */
function wwCabinetsGeometry(g) {
  const B = {}
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(wwCabV8(s), wwCabV8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(wwCabV8(s), wwCabV8(c), b ?? 0.006))
  const S = WW_CAB_SECTIONS
  wwCabLineup(g, put, box, bbox, [S.cp01Plc, S.vfd101a, S.vfd101b, S.vfd103, S.mcc01])
  wwCabLineup(g, put, box, bbox, [S.cp02Plc, S.mcc02])
  wwCabLineup(g, put, box, bbox, [S.cp03Plc, S.vfd501a, S.vfd501b, S.mcc03])
  wwCabRio(g, put, box, bbox, WW_CAB_RIOS.rio01, false)
  wwCabRio(g, put, box, bbox, WW_CAB_RIOS.rio02, true)
  wwCabRio(g, put, box, bbox, WW_CAB_RIOS.rio03, false)
  return Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
}

/** The cabinets' package materials (manifest `materials`). */

// ---- from ../_shared/wwHall.js ----
const WW_HALL_PI = Math.PI
const wwHallR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(6))
const wwHallV8 = (p) => p.map(wwHallR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

/**
 * The building's portal roof (contract §9, scaffold.md): the rafters' underside rises from the eave at the ±Z walls
 * to the ridge at z = 0 by tan 6 degrees a metre; the purlins sit on the rafters, and a light hangs from a purlin's
 * underside, `purlin` above the rafter's.
 */
const WW_HALL_ROOF = { eave: WW_HALL.eaveY, halfWidth: 15, slope: Math.tan((6 * WW_HALL_PI) / 180), purlin: 0.45 }

/**
 * The height a light hung at z hangs from: the purlins' underside there.
 * In: world z inside the hall. Out: metres above the floor. Example: wwHallHangY(-4) is about 12.6.
 */
function wwHallHangY(z) {
  const R = WW_HALL_ROOF
  return R.eave + (R.halfWidth - Math.abs(z)) * R.slope + R.purlin
}

/**
 * The building's own fixtures (src/render/parts/building.ts buildPortalRoof, measured from Roof_B.glb): in each 10 m
 * cell a 2.6 m lamp strip at the cell's x + 4.8 and a 1.6 m fan at x + 3.2, near z + 5.1 and z + 7.4 (moved onto the
 * nearest purlin). The hall's own lights keep 1.5 m or more clear of them. Out: [{ kind, x, z, r }].
 */

/**
 * The hall's LED high-bays, [x, z]: over the cabinet aisle, the process areas and the walkway, clear of the building's
 * lamps and fans and of the mixer monorail's hoist path (x -7.6 ... -4.0 at z -4).
 */
const WW_HALL_HIGH_BAYS = [
  [-14.5, -12.8], [2.5, -12.8], [14.0, -12.8],
  [-13.0, -4.5], [1.5, -5.5], [11.0, -4.5],
  [-15.0, 5.5], [-5.0, 5.5], [5.0, 5.5], [15.0, 5.5],
  [-10.0, 12.0], [0.0, 12.0], [10.0, 12.0],
]
const WW_HALL_BAY_DROP = 1.6
const WW_HALL_BAY_R = 0.24

// the rack (§9.2): one row of T-posts at z -11, the pipe tier's cross arms at the top, the ladders on cantilevers
const WW_HALL_RACK = WW_EQUIPMENT.PIPE_RACK
const WW_HALL_RACK_ARM = 0.6
const WW_HALL_TRAY_W = 0.3
const WW_HALL_TRAY_RAIL = 0.08
// the ladders run on the rack's north side (toward the cabinets), the pipes on its top
const WW_HALL_TRAY_Z = WW_HALL_RACK.z - 0.35

// floor paint, a hair over the floor
const WW_HALL_PAINT_Y = 0.003
const WW_HALL_LINE_W = 0.08

// the works drain: a grated channel along the clear-well's back, where the overflows fall (layout.md)
const WW_HALL_DRAIN = { z: -9.2, x0: -17.5, x1: 8.0, w: 0.3 }
// the P-501 suction trench (§9.2): along the clear-well's east wall, and a branch to each pump
const WW_HALL_TRENCH = { x0: 6.4, x1: 7.2, z0: -6.95, z1: -0.1, branches: [[-6.6, 8.6], [-4.0, 8.6]], w: 0.6 }

// the safety stations: [x, z] of each emergency shower, extinguisher stand and first-aid point
const WW_HALL_SHOWERS = [[-12.4, 6.3], [16.4, 4.6]]
const WW_HALL_EXTINGUISHERS = [[-12.0, -13.9, 'CO2'], [7.6, -13.9, 'CO2'], [11.4, -13.9, 'CO2'], [-6.0, 13.6, 'FOAM'], [17.8, 8.0, 'FOAM'], [-17.8, 1.8, 'FOAM']]

// rig colours, linear r,g,b
const WW_HALL_INK = [0.03, 0.03, 0.05]
const WW_HALL_LED = [1, 0.96, 0.88]
const WW_HALL_RED = [0.6, 0.02, 0.02]
const WW_HALL_GREEN = [0.0, 0.32, 0.1]
const WW_HALL_BLUE = [0.0, 0.12, 0.45]

/** The hall part's package materials: galvanised and painted steel, floor paints, safety colours. */

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep. In: radius, facet count. Out: [up, width] pairs. Example: wwHallTube(0.021).
 */
function wwHallTube(r, n = 12) {
  const out = []
  for (let i = 0; i < n; i++) out.push([wwHallR8(r * Math.cos((2 * WW_HALL_PI * i) / n)), wwHallR8(r * Math.sin((2 * WW_HALL_PI * i) / n))])
  return out
}

/**
 * A text plate on a rig label link, facing +Z unless a yaw is given.
 * In: link name, text, where, [w, h], ink, optional yaw (rad about +Y). Out: a rig link.
 * Example: wwHallLabel('signHypo1', 'DANGER', [x, 1.9, z], [0.3, 0.075], WW_HALL_INK).
 */
function wwHallLabel(name, text, at, size, color, yaw) {
  return { name, shape: { kind: 'label', text, size: wwHallV8(size), color: color ?? WW_HALL_INK }, offset: wwHallV8(at), ...(yaw ? { rotation: [0, wwHallR8(yaw), 0] } : {}) }
}

/**
 * A straight cable ladder: two side rails and rungs every 0.3 m, with cables laid in it.
 * In: the builder, the bucket helper, the start and end of its centreline (they differ in one axis), its width.
 * Out: nothing. Example: wwHallLadder(g, put, [x0, 3.2, z], [x1, 3.2, z], 0.3) for the instrument ladder.
 */
function wwHallLadder(g, put, a, b, width) {
  const axis = a[0] !== b[0] ? 0 : a[1] !== b[1] ? 1 : 2
  const len = Math.abs(b[axis] - a[axis])
  const mid = a.map((c, k) => (c + b[k]) / 2)
  const vertical = axis === 1
  const across = axis === 0 ? 2 : 0
  for (const s of [-1, 1]) {
    const c = [...mid]
    c[across] += (s * width) / 2
    if (!vertical) c[1] += WW_HALL_TRAY_RAIL / 2 - 0.006
    const size = [0, 0, 0]
    size[axis] = len
    size[across] = 0.004
    size[vertical ? 2 : 1] = WW_HALL_TRAY_RAIL
    put('hallGalv', g.box(wwHallV8(size), wwHallV8(c)))
  }
  for (let t = 0.15; t < len; t += 0.3) {
    const c = [...a]
    c[axis] = Math.min(a[axis], b[axis]) + t
    const size = [0.025, 0.012, 0.025]
    size[across] = width
    put('hallGalv', g.box(wwHallV8(size), wwHallV8(c)))
  }
  const n = vertical ? 2 : 4
  for (let i = 0; i < n; i++) {
    const c = [...mid]
    c[across] += (i - (n - 1) / 2) * 0.055
    if (vertical) c[2] += 0.03
    else c[1] += 0.02
    put('hallCable', g.cylinder(0.011 + 0.004 * (i % 2), len, wwHallV8(c), { axis: ['x', 'y', 'z'][axis], segments: 10 }))
  }
}

// ---- the rack, ladders, trench and drain ---------------------------------------------------------------------------

/**
 * The pipe and cable rack: T-posts on base plates every 6 m, a cross arm at the top carrying two longitudinal beams (the
 * pipe tier, top of steel +4.5), two cantilevers for the ladders, knee braces, X-bracing in the end bays, and the two
 * cable ladders the whole length; their cross-overs to each line-up's top, and risers down to the remote I/O boxes.
 * In: the builder, the bucket helpers. Out: nothing.
 */
function wwHallRack(g, put, box) {
  const R = WW_HALL_RACK
  const posts = []
  for (let x = R.x0; x <= R.x1 + 1e-6; x += R.postPitch) posts.push(x)
  const steel = (s, c) => put('hallSteel', g.box(wwHallV8(s), wwHallV8(c)))
  for (const x of posts) {
    steel([0.2, R.top - 0.2, 0.2], [x, (R.top - 0.2) / 2, R.z])
    steel([0.2, 0.012, 2 * WW_HALL_RACK_ARM], [x, R.top - 0.006, R.z])
    steel([0.12, 0.19, 2 * WW_HALL_RACK_ARM], [x, R.top - 0.105, R.z])
    put('hallGalv', g.box([0.36, 0.02, 0.36], wwHallV8([x, 0.01, R.z])))
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('hallGalv', g.cylinder(0.012, 0.05, wwHallV8([x + sx * 0.13, 0.035, R.z + sz * 0.13]), { segments: 6 }))
    // the ladders' cantilevers on the north face, with a knee brace under each
    for (const y of [R.trayInstrument, R.trayPower]) {
      steel([0.08, 0.06, 0.55], [x, y - 0.03, R.z - 0.275 - 0.1])
      put('hallSteel', wwHallBrace(g, [x, y - 0.35, R.z - 0.1], [x, y - 0.06, R.z - 0.5]))
    }
  }
  // the pipe tier's longitudinal beams
  for (const s of [-1, 1]) steel([R.x1 - R.x0 + 0.2, 0.12, 0.1], [(R.x0 + R.x1) / 2, R.top - 0.26, R.z + s * (WW_HALL_RACK_ARM - 0.05)])
  // X-bracing in the two end bays
  for (const [xa, xb] of [[posts[0], posts[1]], [posts[posts.length - 2], posts[posts.length - 1]]]) {
    put('hallSteel', wwHallBrace(g, [xa, 0.3, R.z + 0.12], [xb, R.top - 0.4, R.z + 0.12]))
    put('hallSteel', wwHallBrace(g, [xb, 0.3, R.z + 0.12], [xa, R.top - 0.4, R.z + 0.12]))
  }
  const tz = WW_HALL_TRAY_Z - 0.18
  wwHallLadder(g, put, [R.x0 - 0.1, R.trayInstrument, tz], [R.x1 + 0.1, R.trayInstrument, tz], WW_HALL_TRAY_W)
  wwHallLadder(g, put, [R.x0 - 0.1, R.trayPower, tz], [R.x1 + 0.1, R.trayPower, tz], WW_HALL_TRAY_W)
  // the cross-overs: along -z over the aisle to each line-up, then down into its top
  const cabTop = 2.12
  const endZ = WW_EQUIPMENT.CP01.back + 0.25
  for (const [cp, dxs] of [['CP01', [0.4, 4.4]], ['CP02', [0.5, 3.2]], ['CP03', [0.5, 3.4]]]) {
    const c = WW_EQUIPMENT[cp]
    for (const [k, y] of [[0, R.trayInstrument], [1, R.trayPower]]) {
      const x = c.x0 + dxs[k]
      wwHallLadder(g, put, [x, y, tz - WW_HALL_TRAY_W / 2], [x, y, endZ], WW_HALL_TRAY_W)
      wwHallLadder(g, put, [x, cabTop, endZ - 0.06], [x, y, endZ - 0.06], WW_HALL_TRAY_W)
      box('hallGalv', [WW_HALL_TRAY_W + 0.1, 0.04, 0.05], [x, y - 0.02, (tz + endZ) / 2])
      put('hallGalv', g.cylinder(0.008, 12.4 - y, wwHallV8([x, (12.4 + y) / 2, (tz + endZ) / 2]), { segments: 6 }))
    }
  }
  // the risers to RIO-01 and RIO-03 down the post faces
  for (const key of ['RIO01', 'RIO03']) {
    const [x, y] = WW_EQUIPMENT[key].at
    wwHallLadder(g, put, [x + 0.42, y + 0.3, R.z - 0.16], [x + 0.42, R.trayInstrument, R.z - 0.16], 0.2)
  }
}

/** A diagonal brace between two points: an angle section. In: the builder, ends. Out: a mesh description. */
function wwHallBrace(g, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...d)
  const v = d.map((c) => c / len)
  const dot = v[0]
  const q0 = dot < -0.999999 ? [0, 1, 0, 0] : [0, -v[2], v[1], 1 + dot]
  const n = Math.hypot(...q0)
  const q = q0.map((c) => c / n)
  return g.transform(g.box(wwHallV8([len, 0.06, 0.06]), [0, 0, 0]), { rotate: q, translate: wwHallV8(a.map((c, k) => (c + b[k]) / 2)) })
}

/**
 * The covered floor trench of the P-501 suctions (§9.2) and the works drain: chequer-plate covers and gratings flush
 * with the floor over a dark slot, with a steel kerb angle round each.
 * In: the builder, the tread bucket, the bucket helper. Out: nothing.
 */
function wwHallTrenchAndDrain(g, tread, put) {
  const T = WW_HALL_TRENCH
  const cover = (x0, x1, z0, z1) => {
    tread(g.box(wwHallV8([x1 - x0, 0.01, z1 - z0]), wwHallV8([(x0 + x1) / 2, 0.005, (z0 + z1) / 2])))
    for (const [a, b] of [[[x0, z0], [x1, z0]], [[x0, z1], [x1, z1]], [[x0, z0], [x0, z1]], [[x1, z0], [x1, z1]]]) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const alongX = a[1] === b[1]
      put('hallGalv', g.box(wwHallV8(alongX ? [len, 0.012, 0.03] : [0.03, 0.012, len]), wwHallV8([(a[0] + b[0]) / 2, 0.006, (a[1] + b[1]) / 2])))
    }
  }
  cover(T.x0, T.x1, T.z0, T.z1)
  for (const [z, x1] of T.branches) cover(T.x1, x1, z - T.w / 2, z + T.w / 2)
  // the works drain: a grating over a dark channel
  const D = WW_HALL_DRAIN
  put('hallDark', g.box(wwHallV8([D.x1 - D.x0, 0.004, D.w]), wwHallV8([(D.x0 + D.x1) / 2, 0.002, D.z])))
  for (let x = D.x0 + 0.05; x < D.x1; x += 0.05) put('hallGalv', g.box(wwHallV8([0.006, 0.01, D.w - 0.02]), wwHallV8([x, 0.006, D.z])))
  for (const s of [-1, 1]) put('hallGalv', g.box(wwHallV8([D.x1 - D.x0, 0.012, 0.03]), wwHallV8([(D.x0 + D.x1) / 2, 0.006, D.z + (s * D.w) / 2])))
}

// ---- floor markings ------------------------------------------------------------------------------------------------

/**
 * The painted floor: the main walkway and the aisles filled green between yellow lines, keep-clear hatching in front
 * of the line-ups and at every door, the loading zones inside the dock doors, the chemical areas edged in yellow, and
 * stencilled zone names on the walkway (rig labels).
 * In: the bucket helper and builder. Out: nothing.
 */
function wwHallFloor(g, put) {
  const y = WW_HALL_PAINT_Y
  const box = (m, s, c) => put(m, g.box(wwHallV8(s), wwHallV8(c)))
  const fill = (x0, x1, z0, z1) => box('hallPaintGreen', [x1 - x0, 0.003, z1 - z0], [(x0 + x1) / 2, y, (z0 + z1) / 2])
  const line = (x0, x1, z0, z1) => box('hallPaintYellow', [Math.max(x1 - x0, WW_HALL_LINE_W), 0.004, Math.max(z1 - z0, WW_HALL_LINE_W)], [(x0 + x1) / 2, y + 0.001, (z0 + z1) / 2])
  const walk = (x0, x1, z0, z1) => {
    fill(x0, x1, z0, z1)
    if (x1 - x0 > z1 - z0) {
      line(x0, x1, z0, z0)
      line(x0, x1, z1, z1)
    } else {
      line(x0, x0, z0, z1)
      line(x1, x1, z0, z1)
    }
  }
  const hatch = (x0, x1, z0, z1) => box('hallHazard', [x1 - x0, 0.003, z1 - z0], [(x0 + x1) / 2, y + 0.0005, (z0 + z1) / 2])
  const col = WW_WALL_COLUMNS
  // the main walkway along the front, short of the wall columns
  const mw = WW_CLEARANCE.mainWalkway
  walk(WW_HALL.x0 + col.depth + 0.1, WW_HALL.x1 - col.depth - 0.1, mw.z0, WW_HALL.z1 - col.depth - 0.1)
  // the cabinet aisle, with keep-clear hatching 0.8 m deep in front of each line-up
  const ca = WW_CLEARANCE.cabinetAisle
  walk(WW_HALL.x0 + col.depth + 0.1, WW_HALL.x1 - col.depth - 0.1, ca.z0 + 0.8, ca.z1)
  for (const cp of ['CP01', 'CP02', 'CP03']) hatch(WW_EQUIPMENT[cp].x0, WW_EQUIPMENT[cp].x1, ca.z0, ca.z0 + 0.8)
  // the cross aisles from the cabinet aisle to the main walkway: between the intake pumps and the clear-well, and
  // between the clear-well and the P-501 skid
  walk(-9.3, -7.2, -10.4, mw.z0)
  walk(7.25, 8.4, -10.4, -1.2)
  walk(8.1, 9.3, 4.2, mw.z0)
  // the drop zone under the monorail's west end
  hatch(-8.1, -7.1, -4.5, -3.5)
  // keep clear at every door, and the loading zones inside the dock doors
  const doorZone = (d, depth, width) => {
    const [x, z] = d.at
    if (d.wall === 'back') hatch(x - width / 2, x + width / 2, WW_HALL.z0 + 0.05, WW_HALL.z0 + depth)
    if (d.wall === 'front') hatch(x - width / 2, x + width / 2, WW_HALL.z1 - depth, WW_HALL.z1 - 0.05)
    if (d.wall === 'west') hatch(WW_HALL.x0 + 0.05, WW_HALL.x0 + depth, z - width / 2, z + width / 2)
    if (d.wall === 'east') hatch(WW_HALL.x1 - depth, WW_HALL.x1 - 0.05, z - width / 2, z + width / 2)
  }
  doorZone(WW_DOORS.personnel, 1.0, 1.6)
  doorZone(WW_DOORS.emergency, 1.0, 1.6)
  doorZone(WW_DOORS.westDock, 3.0, 4.0)
  doorZone(WW_DOORS.eastDock, 3.0, 4.0)
  // the chemical areas: a yellow line round each bund 0.6 m out
  const ring = (x0, x1, z0, z1) => {
    line(x0, x1, z0, z0)
    line(x0, x1, z1, z1)
    line(x0, x0, z0, z1)
    line(x1, x1, z0, z1)
  }
  const cb = WW_EQUIPMENT.T102_BUND
  ring(cb.at[0] - cb.dx / 2 - 0.6, cb.at[0] + cb.dx / 2 + 1.2, cb.at[2] - cb.dz / 2 - 0.6, cb.at[2] + cb.dz / 2 + 0.6)
  const hb = WW_EQUIPMENT.T401_BUND
  ring(hb.at[0] - hb.bundDx / 2 - 1.2, hb.at[0] + hb.bundDx / 2 + 0.6, hb.at[2] - hb.bundDz / 2 - 0.6, hb.at[2] + hb.bundDz / 2 + 0.6)
}

// ---- lights --------------------------------------------------------------------------------------------------------

/**
 * The LED high-bays' bodies: a finned round housing, a driver box on top and two suspension wires up to the purlins.
 * In: the builder, the bucket helper. Out: nothing. The lit lenses are rig links (wwHallRig).
 */
function wwHallHighBays(g, put) {
  for (const [x, z] of WW_HALL_HIGH_BAYS) {
    const hang = wwHallHangY(z)
    const yb = hang - WW_HALL_BAY_DROP
    const prof = [[0, yb], [WW_HALL_BAY_R, yb], [WW_HALL_BAY_R, yb + 0.03]]
    for (let i = 0; i < 5; i++) {
      const y = yb + 0.03 + i * 0.022
      prof.push([WW_HALL_BAY_R - 0.03, y], [WW_HALL_BAY_R - 0.03, y + 0.011], [WW_HALL_BAY_R - 0.005, y + 0.011], [WW_HALL_BAY_R - 0.005, y + 0.022])
    }
    prof.push([0.08, yb + 0.15], [0, yb + 0.15])
    put('hallLedHousing', g.lathe(prof.map(wwHallV8), { segments: 32, center: wwHallV8([x, 0, z]) }))
    put('hallLedHousing', g.box(wwHallV8([0.16, 0.08, 0.1]), wwHallV8([x, yb + 0.19, z])))
    for (const s of [-1, 1]) put('hallGalv', g.cylinder(0.004, hang - yb - 0.23, wwHallV8([x + s * 0.06, (hang + yb + 0.23) / 2, z]), { segments: 6 }))
  }
}

// ---- safety equipment ----------------------------------------------------------------------------------------------

/**
 * A combined emergency shower and eyewash: a yellow riser on a floor flange, the shower head and its pull rod, the
 * eyewash bowl with its push flag at 1 m, and the green sign board on top.
 * In: the builder, the bucket helper, [x, z]. Out: nothing. Example: by each chemical bund.
 */
function wwHallShower(g, put, [x, z]) {
  put('hallGalv', g.cylinder(0.11, 0.02, wwHallV8([x, 0.01, z]), { segments: 16 }))
  put('hallYellow', g.cylinder(0.022, 2.3, wwHallV8([x, 1.17, z]), { segments: 14 }))
  put('hallYellow', g.cylinder(0.018, 0.55, wwHallV8([x, 2.28, z + 0.27]), { axis: 'z', segments: 12 }))
  put('hallYellow', g.lathe([[0.03, 2.28], [0.14, 2.2], [0.14, 2.18], [0, 2.18]].map(wwHallV8), { segments: 24, center: wwHallV8([x, 0, z + 0.52]) }))
  put('hallGalv', g.cylinder(0.005, 0.5, wwHallV8([x, 2.0, z + 0.3]), { segments: 6 }))
  put('hallYellow', g.box([0.16, 0.12, 0.012], wwHallV8([x, 1.7, z + 0.3])))
  put('hallYellow', g.cylinder(0.016, 0.3, wwHallV8([x, 1.0, z + 0.15]), { axis: 'z', segments: 12 }))
  put('hallStainless', g.lathe([[0, 0.935], [0.035, 0.935], [0.145, 1.04], [0.155, 1.05], [0.15, 1.05], [0.04, 0.92], [0, 0.92]].map(wwHallV8), { segments: 28, center: wwHallV8([x, 0, z + 0.38]) }))
  put('hallSignGreen', g.box([0.44, 0.3, 0.012], wwHallV8([x, 2.62, z + 0.02])))
}

/**
 * A portable extinguisher on a floor stand with its sign board: red cylinder, a cream band (foam) or black (CO2), the
 * valve, handle and hose or horn. In: the builder, the bucket helper, [x, z, kind]. Out: nothing.
 */
function wwHallExtinguisher(g, put, [x, z, kind]) {
  put('hallExtRed', g.box([0.36, 0.02, 0.3], wwHallV8([x, 0.01, z])))
  put('hallExtRed', g.box([0.05, 1.9, 0.05], wwHallV8([x, 0.95, z - 0.12])))
  put('hallExtRed', g.lathe([[0, 0.03], [0.075, 0.03], [0.08, 0.05], [0.08, 0.51], [0.06, 0.57], [0.025, 0.59], [0, 0.59]].map(wwHallV8), { segments: 24, center: wwHallV8([x, 0, z]) }))
  put(kind === 'CO2' ? 'hallBlack' : 'hallWhite', g.cylinder(0.0815, 0.08, wwHallV8([x, 0.45, z]), { segments: 24 }))
  put('hallBlack', g.box([0.05, 0.08, 0.04], wwHallV8([x, 0.63, z])))
  put('hallBlack', g.box([0.14, 0.015, 0.025], wwHallV8([x + 0.05, 0.68, z])))
  put('hallBlack', g.cylinder(0.009, 0.36, wwHallV8([x + 0.11, 0.45, z + 0.04]), { segments: 8 }))
  put('hallSignRed', g.box([0.32, 0.24, 0.01], wwHallV8([x, 1.75, z - 0.09])))
}

/**
 * The hanging area signs over the process areas: double-sided boards hung on drop rods from a strut clamped to the
 * purlins, one per stage, lettered big enough to read across the hall (a 0.36 m line). `y` is the board's centre.
 * Out: [{ stage, lines, x, z, y }]. Example: wwHallGeometry draws the boards, wwHallRig their words.
 */
const WW_HALL_AREA_SIGNS = [
  { stage: '1', lines: ['INTAKE'], x: -12.5, z: -1.2, y: 6.8 },
  { stage: '2', lines: ['COAGULATION', '& FLOCCULATION'], x: -10.6, z: 6.6, y: 6.4 },
  { stage: '3', lines: ['FILTRATION'], x: 1.0, z: 1.4, y: 10.0 },
  { stage: '4', lines: ['CLEAR WATER TANK', '& DISINFECTION'], x: -3.4, z: 3.5, y: 5.4 },
  { stage: '5', lines: ['HIGH LIFT PUMPING', '& DISTRIBUTION'], x: 13.0, z: -2.0, y: 6.6 },
  { stage: 'CP', lines: ['CONTROL PANELS', 'PLC-01 · 02 · 03'], x: -5.0, z: -12.9, y: 5.6 },
]
// the area boards' lettering: a line's height, the board's margins, the stage number's square, the board's depth
const WW_HALL_SIGN_LINE_H = 0.36
const WW_HALL_SIGN_PAD = 0.12
const WW_HALL_SIGN_CHAR_W = 0.2
const WW_HALL_SIGN_DEPTH = 0.04
// the drop rods stand this fraction of the board's half-width out from its centre
const WW_HALL_SIGN_ROD = 0.75

/**
 * Where each area sign's two drop rods meet the roof steel, so they can be kept clear of the building's lamps and fans
 * and the hall's high-bays. In: nothing. Out: [{ sign, x, z }]. Example: wwHallAreaSignRods()[0] for INTAKE's west rod.
 */

/**
 * An area board's size from its lines: the stage square on the left, the longest line's width, and the margins.
 * In: a WW_HALL_AREA_SIGNS entry. Out: { w, h, square }, metres. Example: wwHallSignSize(WW_HALL_AREA_SIGNS[0]).w is
 * about 2.3 for INTAKE.
 */
function wwHallSignSize(s) {
  const longest = Math.max(...s.lines.map((l) => l.length))
  const h = s.lines.length * WW_HALL_SIGN_LINE_H + 2 * WW_HALL_SIGN_PAD
  const square = h - 2 * WW_HALL_SIGN_PAD * 0.5
  return { w: wwHallR8(Math.max(2.2, longest * WW_HALL_SIGN_CHAR_W + square + 3 * WW_HALL_SIGN_PAD)), h: wwHallR8(h), square: wwHallR8(square) }
}

/**
 * The safety and area boards drawn (their words are rig labels): the hanging area boards, the chemical hazard boards
 * on posts at each bund, the first-aid board, the PPE board at the personnel door, fire exit boards over the doors,
 * call points, and a life ring on its post at the filter platform's stair head.
 * In: the builder, the bucket helper. Out: nothing.
 */
function wwHallBoards(g, put) {
  for (const s of WW_HALL_AREA_SIGNS) {
    const { w, h, square } = wwHallSignSize(s)
    const top = s.y + h / 2
    // the board: a white aluminium panel in a green edge frame, the stage number's green square at its left
    put('hallWhite', g.box(wwHallV8([w, h, WW_HALL_SIGN_DEPTH]), wwHallV8([s.x, s.y, s.z])))
    for (const dy of [-1, 1]) put('hallSignGreen', g.box(wwHallV8([w + 0.04, 0.05, WW_HALL_SIGN_DEPTH + 0.01]), wwHallV8([s.x, s.y + (dy * (h + 0.05)) / 2, s.z])))
    for (const dx of [-1, 1]) put('hallSignGreen', g.box(wwHallV8([0.05, h, WW_HALL_SIGN_DEPTH + 0.01]), wwHallV8([s.x + (dx * (w + 0.05)) / 2, s.y, s.z])))
    put('hallSignGreen', g.box(wwHallV8([square, square, WW_HALL_SIGN_DEPTH + 0.006]), wwHallV8([s.x - w / 2 + WW_HALL_SIGN_PAD * 0.5 + square / 2, s.y, s.z])))
    // hung from a strut across two purlins: drop rods with turnbuckles to eye bolts on the board's top edge
    const hang = wwHallHangY(s.z)
    const rodX = (w / 2) * WW_HALL_SIGN_ROD
    put('hallGalv', g.box(wwHallV8([w * 0.9, 0.041, 0.041]), wwHallV8([s.x, hang - 0.02, s.z])))
    for (const d of [-1, 1]) {
      const x = s.x + d * rodX
      put('hallGalv', g.cylinder(0.006, hang - top - 0.05, wwHallV8([x, (hang + top + 0.05) / 2, s.z]), { segments: 6 }))
      put('hallGalv', g.cylinder(0.014, 0.12, wwHallV8([x, top + 0.45, s.z]), { segments: 8 }))
      put('hallGalv', g.box([0.05, 0.05, 0.012], wwHallV8([x, top + 0.04, s.z])))
    }
  }
  // the hazard boards on posts at each bund's front corner
  for (const [x, z] of WW_HALL_HAZARD_POSTS) {
    put('hallGalv', g.box([0.05, 2.0, 0.05], wwHallV8([x, 1.0, z])))
    put('hallGalv', g.box([0.2, 0.012, 0.2], wwHallV8([x, 0.006, z])))
    put('hallSignYellow', g.box([0.62, 0.44, 0.01], wwHallV8([x, 1.75, z + 0.035])))
    put('hallBlack', g.box([0.62, 0.1, 0.0105], wwHallV8([x, 1.9, z + 0.035])))
  }
  // the first-aid board and the PPE board beside the personnel door, on the back wall
  const [dx] = WW_DOORS.personnel.at
  const wz = WW_HALL.z0 + 0.006
  put('hallSignGreen', g.box([0.4, 0.4, 0.01], wwHallV8([dx + 1.6, 1.6, wz])))
  put('hallWhite', g.box([0.4, 0.3, 0.15], wwHallV8([dx + 1.6, 1.15, wz + 0.075])))
  put('hallSignBlue', g.box([0.6, 0.4, 0.01], wwHallV8([dx - 1.6, 1.6, wz])))
  // fire exit boards over the doors, and a red call point beside each
  for (const d of [WW_DOORS.personnel, WW_DOORS.emergency]) {
    const [x, z] = d.at
    const zz = d.wall === 'back' ? WW_HALL.z0 + 0.006 : WW_HALL.z1 - 0.006
    put('hallSignGreen', g.box([0.6, 0.2, 0.01], wwHallV8([x, 2.55, zz])))
    put('hallSignRed', g.box([0.09, 0.09, 0.05], wwHallV8([x + 0.85, 1.4, zz + (d.wall === 'back' ? 0.025 : -0.025)])))
  }
  // the clear-well's front wall: ear protection over B-204, and the confined-space warning by the roof stair
  for (const w of WW_HALL_WALL_SIGNS) put(w.board, g.box(wwHallV8([w.w, w.h, 0.01]), wwHallV8([w.x, w.y, WW_HALL_CW_FRONT + 0.005])))
  // a life ring on its post at the filter platform's west end (the filters are open water)
  const lr = WW_HALL_LIFE_RING
  put('hallGalv', g.box([0.05, 1.5, 0.05], wwHallV8([lr[0], lr[1] + 0.75, lr[2]])))
  const ring = []
  for (let i = 0; i <= 24; i++) {
    const a = (2 * WW_HALL_PI * i) / 24
    ring.push(wwHallV8([lr[0] + 0.25 * Math.cos(a), lr[1] + 1.15 + 0.25 * Math.sin(a), lr[2] + 0.05]))
  }
  put('hallExtRed', g.sweep(wwHallTube(0.045, 10), ring, { caps: true, frame: 'transport' }))
}

// the signs on the clear-well's front wall (its face at z = T301.box[3]): the board's material and size, and its lines
const WW_HALL_CW_FRONT = WW_EQUIPMENT.T301.box[3]
const WW_HALL_WALL_SIGNS = [
  { board: 'hallSignBlue', x: -2.5, y: 2.35, w: 0.6, h: 0.4, ink: [0.0, 0.12, 0.45], lines: ['EAR PROTECTION', 'MUST BE WORN'] },
  { board: 'hallSignYellow', x: 2.9, y: 2.35, w: 0.6, h: 0.4, ink: [0.03, 0.03, 0.05], lines: ['DANGER', 'CONFINED SPACE', 'PERMIT TO WORK'] },
]

// the life ring's post foot on the filter platform's west end, by its front rail
const WW_HALL_LIFE_RING = [-0.55, WW_EQUIPMENT.FILTER_PLATFORM.y, -3.82]

// the hazard boards' posts, [x, z]: at the coagulant bund's front-east corner and the hypochlorite bund's front-west
const WW_HALL_HAZARD_POSTS = [
  [WW_EQUIPMENT.T102_BUND.at[0] + WW_EQUIPMENT.T102_BUND.dx / 2 + 0.9, WW_EQUIPMENT.T102_BUND.at[2] + WW_EQUIPMENT.T102_BUND.dz / 2 + 0.3],
  [WW_EQUIPMENT.T401_BUND.at[0] - WW_EQUIPMENT.T401_BUND.bundDx / 2 - 0.9, WW_EQUIPMENT.T401_BUND.at[2] + WW_EQUIPMENT.T401_BUND.bundDz / 2 + 0.3],
]

/**
 * The words on the boards: labels on their coloured boards, in the board's colour or black.
 * In: nothing. Out: rig label links. Example: wwHallRig() adds them.
 */
function wwHallSignWords() {
  const out = []
  WW_HALL_AREA_SIGNS.forEach((s, i) => {
    const { w, h, square } = wwHallSignSize(s)
    const face = WW_HALL_SIGN_DEPTH / 2 + 0.006
    const squareX = -w / 2 + WW_HALL_SIGN_PAD * 0.5 + square / 2
    const textW = w - square - 2.5 * WW_HALL_SIGN_PAD
    const textX = squareX + square / 2 + WW_HALL_SIGN_PAD + textW / 2
    // both faces: front (+z) and back, the back's x mirrored so it reads left to right from behind
    for (const [side, dz, yaw, sx] of [['', face, 0, 1], ['Back', -face, WW_HALL_PI, -1]]) {
      const num = square * 0.8
      out.push(wwHallLabel(`signArea${side}${i}N`, s.stage, [s.x + sx * squareX, s.y, s.z + dz], [num, num], WW_HALL_GREEN, yaw))
      s.lines.forEach((line, k) => {
        const y = s.y + h / 2 - WW_HALL_SIGN_PAD - (k + 0.5) * WW_HALL_SIGN_LINE_H
        out.push(wwHallLabel(`signArea${side}${i}L${k}`, line, [s.x + sx * textX, y, s.z + dz], [textW, WW_HALL_SIGN_LINE_H * 0.92], WW_HALL_INK, yaw))
      })
    }
  })
  const [c, h] = WW_HALL_HAZARD_POSTS
  const hz = (p) => p[1] + 0.042
  const chem = [
    ['Coag', c, 'ALUMINIUM SULPHATE', 'CORROSIVE · DO NOT MIX WITH HYPOCHLORITE'],
    ['Hypo', h, 'SODIUM HYPOCHLORITE', 'CORROSIVE · KEEP AWAY FROM ACIDS'],
  ]
  for (const [k, p, name, warn] of chem) {
    out.push(wwHallLabel(`sign${k}1`, 'DANGER', [p[0], 1.9, hz(p)], [0.3, 0.075]))
    out.push(wwHallLabel(`sign${k}2`, name, [p[0], 1.79, hz(p)], [0.56, 0.075]))
    out.push(wwHallLabel(`sign${k}3`, warn, [p[0], 1.69, hz(p)], [0.56, 0.05]))
    out.push(wwHallLabel(`sign${k}4`, 'WEAR FACE SHIELD AND GLOVES', [p[0], 1.6, hz(p)], [0.56, 0.05]))
  }
  WW_HALL_SHOWERS.forEach(([x, z], i) => {
    out.push(wwHallLabel(`signShower${i}a`, 'EMERGENCY SHOWER', [x, 2.67, z + 0.03], [0.4, 0.08], WW_HALL_GREEN))
    out.push(wwHallLabel(`signShower${i}b`, 'EYE WASH', [x, 2.56, z + 0.03], [0.3, 0.08], WW_HALL_GREEN))
  })
  WW_HALL_EXTINGUISHERS.forEach(([x, z, kind], i) => {
    out.push(wwHallLabel(`signExt${i}a`, 'FIRE', [x, 1.8, z - 0.083], [0.27, 0.08], WW_HALL_RED))
    out.push(wwHallLabel(`signExt${i}b`, `EXTINGUISHER  ${kind}`, [x, 1.7, z - 0.083], [0.27, 0.06], WW_HALL_RED))
  })
  const [dx] = WW_DOORS.personnel.at
  const wz = WW_HALL.z0 + 0.013
  out.push(wwHallLabel('signFirstAid', 'FIRST AID', [dx + 1.6, 1.6, wz], [0.34, 0.08], WW_HALL_GREEN))
  out.push(wwHallLabel('signPpe1', 'SAFETY FOOTWEAR, HI-VIS', [dx - 1.6, 1.69, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signPpe2', 'AND EAR PROTECTION', [dx - 1.6, 1.6, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signPpe3', 'MUST BE WORN', [dx - 1.6, 1.51, wz], [0.54, 0.07], WW_HALL_BLUE))
  out.push(wwHallLabel('signExitBack', 'FIRE EXIT', [dx, 2.55, wz], [0.5, 0.14], WW_HALL_GREEN))
  out.push(wwHallLabel('signExitFront', 'FIRE EXIT', [WW_DOORS.emergency.at[0], 2.55, WW_HALL.z1 - 0.013], [0.5, 0.14], WW_HALL_GREEN, WW_HALL_PI))
  WW_HALL_WALL_SIGNS.forEach((w, i) => {
    const lh = (w.h - 0.08) / w.lines.length
    w.lines.forEach((t, k) => out.push(wwHallLabel(`signWall${i}L${k}`, t, [w.x, w.y + w.h / 2 - 0.04 - (k + 0.5) * lh, WW_HALL_CW_FRONT + 0.012], [w.w - 0.06, lh * 0.9], w.ink)))
  })
  out.push(wwHallLabel('signDrinking', 'DRINKING WATER WORKS · AUTHORISED PERSONS ONLY', [dx - 3.6, 2.2, wz], [1.2, 0.08], WW_HALL_BLUE))
  return out
}

// ---- workshop props ------------------------------------------------------------------------------------------------

// The spare-parts rack against the east wall between its columns (z -5 and +5), clear of the outgoing main at z -5.6;
// the tool cabinet against the clear-well's front wall between B-204 and P-203, facing the front; the washdown hose
// reel on the rack post at x -6, over the works drain.
const WW_HALL_SPARES = { x: 19.62, z0: -3.9, z1: -1.7, depth: 0.6, levels: [0.12, 0.62, 1.12, 1.62], h: 2.0 }
const WW_HALL_TOOLS = { x: 0.6, z: WW_EQUIPMENT.T301.box[3] + 0.27, w: 1.1, d: 0.5 }
const WW_HALL_HOSE_REEL = { x: -6.0, y: 1.25, z: WW_EQUIPMENT.PIPE_RACK.z + 0.1 + 0.16 }

/**
 * The spare-parts rack: a galvanised boltless shelving bay against the east wall, its four shelves carrying what a
 * works keeps in stock: a boxed spare motor, a pump impeller and mechanical seals, bearing boxes, filter nozzles in
 * crates, valve actuators and blue storage bins. In: the builder, the bucket helper. Out: nothing.
 */
function wwHallSparesRack(g, put) {
  const S = WW_HALL_SPARES
  const xf = S.x - S.depth / 2
  const xb = S.x + S.depth / 2
  for (const x of [xf + 0.02, xb - 0.02]) for (const z of [S.z0 + 0.02, S.z1 - 0.02]) put('hallSignBlue', g.box([0.04, S.h, 0.04], wwHallV8([x, S.h / 2, z])))
  for (const y of S.levels) {
    put('hallGalv', g.box(wwHallV8([S.depth, 0.02, S.z1 - S.z0]), wwHallV8([S.x, y, (S.z0 + S.z1) / 2])))
    put('hallYellow', g.box(wwHallV8([0.03, 0.05, S.z1 - S.z0]), wwHallV8([xf + 0.015, y - 0.015, (S.z0 + S.z1) / 2])))
  }
  const zc = (S.z0 + S.z1) / 2
  const shelf = (i) => S.levels[i] + 0.01
  // bottom: the boxed spare motor and a pallet of mechanical seals
  put('hallWhite', g.box([0.5, 0.36, 0.5], wwHallV8([S.x, shelf(0) + 0.18, S.z0 + 0.4])))
  put('hallDark', g.box([0.36, 0.3, 0.45], wwHallV8([S.x + 0.02, shelf(0) + 0.15, zc + 0.35])))
  // the spare impeller on its side, and bearing boxes
  put('hallStainless', g.lathe([[0.04, 0], [0.17, 0], [0.17, 0.012], [0.06, 0.05], [0.04, 0.09]].map((q) => wwHallV8([q[0], q[1] + shelf(1)])), { segments: 28, center: wwHallV8([S.x, 0, S.z0 + 0.35]) }))
  for (let i = 0; i < 4; i++) put(i % 2 ? 'hallSignRed' : 'hallSignBlue', g.box([0.2, 0.12, 0.2], wwHallV8([S.x, shelf(1) + 0.06, zc + 0.05 + i * 0.22])))
  // filter nozzles in crates and a spare valve actuator
  for (let i = 0; i < 3; i++) put('hallBlack', g.box([0.4, 0.22, 0.4], wwHallV8([S.x, shelf(2) + 0.11, S.z0 + 0.3 + i * 0.6])))
  put('hallStainless', g.box([0.12, 0.12, 0.3], wwHallV8([S.x, shelf(2) + 0.29, S.z0 + 0.9])))
  // storage bins on the top shelf
  for (let i = 0; i < 6; i++) put('hallSignBlue', g.box([0.32, 0.16, 0.3], wwHallV8([S.x, shelf(3) + 0.08, S.z0 + 0.2 + i * 0.35])))
}

/**
 * The tool cabinet: a red roller cabinet with its drawers' handles and a tool chest on top.
 * In: the builder, the bucket helper. Out: nothing.
 */
function wwHallToolCabinet(g, put) {
  const T = WW_HALL_TOOLS
  const fz = T.z + T.d / 2
  put('hallExtRed', g.bevelBox(wwHallV8([T.w, 0.9, T.d]), wwHallV8([T.x, 0.55, T.z]), 0.012))
  put('hallExtRed', g.bevelBox(wwHallV8([T.w - 0.04, 0.4, T.d - 0.06]), wwHallV8([T.x, 1.22, T.z - 0.02]), 0.012))
  put('hallBlack', g.box(wwHallV8([T.w + 0.01, 0.025, T.d + 0.01]), wwHallV8([T.x, 1.012, T.z])))
  for (let i = 0; i < 6; i++) put('hallStainless', g.box(wwHallV8([T.w * 0.8, 0.018, 0.015]), wwHallV8([T.x, 0.2 + i * 0.13, fz + 0.008])))
  for (let i = 0; i < 3; i++) put('hallStainless', g.box(wwHallV8([(T.w - 0.04) * 0.8, 0.015, 0.015]), wwHallV8([T.x, 1.1 + i * 0.1, fz - 0.022])))
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) put('hallBlack', g.cylinder(0.045, 0.03, wwHallV8([T.x + dx * (T.w / 2 - 0.08), 0.05, T.z + dz * 0.15]), { axis: 'x', segments: 12 }))
}

/**
 * The washdown hose reel: a red drum on a wall bracket on the rack post, the green hose wound on it with its
 * nozzle hung on a clip, and its isolating valve on the service-water riser. In: the builder, the bucket helper.
 * Out: nothing.
 */
function wwHallHoseReel(g, put) {
  const { x, y, z } = WW_HALL_HOSE_REEL
  put('hallGalv', g.box([0.3, 0.3, 0.02], wwHallV8([x, y, z - 0.15])))
  put('hallGalv', g.cylinder(0.02, 0.15, wwHallV8([x, y, z - 0.075]), { axis: 'z', segments: 10 }))
  for (const dz of [-0.06, 0.06]) put('hallExtRed', g.cylinder(0.26, 0.012, wwHallV8([x, y, z + dz]), { axis: 'z', segments: 32 }))
  put('hallExtRed', g.cylinder(0.08, 0.12, wwHallV8([x, y, z]), { axis: 'z', segments: 20 }))
  put('hallPaintGreen', g.cylinder(0.2, 0.11, wwHallV8([x, y, z]), { axis: 'z', segments: 28 }))
  const hose = [[x + 0.2, y - 0.02, z], [x + 0.32, y - 0.35, z + 0.03], [x + 0.3, y - 0.62, z + 0.04]]
  put('hallPaintGreen', g.sweep(wwHallTube(0.013, 10), hose.map(wwHallV8), { caps: true, frame: 'transport' }))
  put('hallBlack', g.cylinder(0.018, 0.16, wwHallV8([x + 0.3, y - 0.7, z + 0.04]), { segments: 12 }))
  // the service-water riser up from the floor duct to the reel's swivel, clipped to the post, with its ball valve
  put('hallDark', g.cylinder(0.04, 0.01, wwHallV8([x - 0.16, 0.005, z - 0.1]), { segments: 14 }))
  put('hallStainless', g.cylinder(0.013, y, wwHallV8([x - 0.16, y / 2, z - 0.1]), { segments: 10 }))
  put('hallStainless', g.cylinder(0.013, 0.16, wwHallV8([x - 0.08, y, z - 0.1]), { axis: 'x', segments: 10 }))
  put('hallStainless', g.cylinder(0.02, 0.05, wwHallV8([x - 0.16, y - 0.3, z - 0.1]), { segments: 12 }))
  put('hallSignRed', g.box([0.11, 0.012, 0.02], wwHallV8([x - 0.16, y - 0.27, z - 0.06])))
}

// ---- the rig and geometry ------------------------------------------------------------------------------------------

/**
 * The hall's rig: the high-bays' lit lenses (lamps lit while `lightsOn` is on) and every sign's words.
 * In: nothing. Out: { links, lamps }. Example: ww.hall's rig() joins these with wwCabinetsRig()'s.
 */
function wwHallRig() {
  const links = []
  const lamps = []
  WW_HALL_HIGH_BAYS.forEach(([x, z], i) => {
    const name = `highBay${i}`
    lamps.push(name)
    links.push({ name, shape: { kind: 'cylinder', radius: WW_HALL_BAY_R - 0.02, height: 0.012 }, offset: wwHallV8([x, wwHallHangY(z) - WW_HALL_BAY_DROP - 0.004, z]), collision: 'none', lamps: [{ emissive: WW_HALL_LED, offColor: [0.55, 0.56, 0.58], param: 'lightsOn' }] })
  })
  links.push(...wwHallSignWords())
  return { links, lamps }
}

/**
 * The hall's dressing drawn: every static piece, in buckets by material, and the trench covers' tread plate.
 * In: the geometry builder. Out: MeshPart[]. Example: ww.hall's geometry(g) joins these with wwCabinetsGeometry's.
 */
function wwHallGeometry(g) {
  const B = {}
  const treads = []
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(wwHallV8(s), wwHallV8(c)))
  wwHallRack(g, put, box)
  wwHallTrenchAndDrain(g, (d) => treads.push(d), put)
  wwHallFloor(g, put)
  wwHallHighBays(g, put)
  for (const s of WW_HALL_SHOWERS) wwHallShower(g, put, s)
  for (const e of WW_HALL_EXTINGUISHERS) wwHallExtinguisher(g, put, e)
  wwHallBoards(g, put)
  wwHallSparesRack(g, put)
  wwHallToolCabinet(g, put)
  wwHallHoseReel(g, put)
  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  if (treads.length) parts.push({ desc: g.merge(...treads), finish: 'tread' })
  return parts
}

const WW_HALL_PART_RIG = wwHallRig()
const WW_CAB_PART_RIG = wwCabinetsRig()

// when the HMIs were last refreshed (sim seconds), so a noisy value redraws them about once a second
let wwHallLastHmiT = -Infinity

definePart({
  lamps: [...WW_HALL_PART_RIG.lamps, ...WW_CAB_PART_RIG.lamps],
  params: {
    lightsOn: { type: 'boolean', default: true, label: 'Hall lights on', group: 'Hall', desc: "Lights the hall's LED high-bays and the MCCs' supply lamps." },
  },
  geometry(g) {
    return [...wwHallGeometry(g), ...wwCabinetsGeometry(g)]
  },
  step(ctx) {
    const lightsOn = ctx.params.lightsOn === true
    for (const name of WW_HALL_PART_RIG.lamps) ctx.setEmissive(name, lightsOn)
    const readTag = (n) => ctx.readTag(n)
    const readNumber = (n) => ctx.readNumber(n)
    const plcIn = (n) => ctx.readPlcInput(n)
    for (const [name, lit] of Object.entries(wwCabinetLamps(readTag, plcIn, lightsOn))) ctx.setEmissive(name, lit)
    if (ctx.simTime - wwHallLastHmiT < WW_CAB_HMI_PERIOD_S && ctx.simTime >= wwHallLastHmiT) return
    wwHallLastHmiT = ctx.simTime
    for (const [name, text] of Object.entries(wwCabinetDisplays(readTag, readNumber, plcIn))) ctx.display(name, text)
  },
})
