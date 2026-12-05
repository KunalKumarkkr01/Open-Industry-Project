// WTP-3 water treatment works: the control system's cabinets, drawn for the ww.hall part (docs/wtp3/contract.md §9.2,
// docs/wtp3/layout.md "Cabinets"):
//   - three floor-standing line-ups against the back wall: CP-01 (PLC-01, VFD-101A/B, VFD-103, MCC-01), CP-02 (PLC-02,
//     MCC-02) and CP-03 (PLC-03, VFD-501A/B, MCC-03), each PLC section with its HMI on the door
//   - the remote I/O boxes RIO-01 and RIO-03 on rack posts, RIO-02 on its stand on the clear-well's roof by the gallery
// Every section has a nameplate and RUN / FAULT / COMMS (or RUN / TRIP / READY) lamps. The lamps and the VFD keypads read
// the PLCs' outputs (commands, status, alarms); the HMIs show the live process values each PLC reads, through
// ctx.readPlcInput, with its standing alarms. Nothing here writes a tag.
//
// World metres, like wwLayout.js. Every top-level name starts with wwCab / WW_CAB_, so it stays unique when the build
// joins this file with others.

import { WW_EQUIPMENT } from './wwLayout.js'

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
export const WW_CAB_SECTIONS = (() => {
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
export const WW_CAB_RIOS = {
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
export const WW_CAB_PLCS = {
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
export const WW_CAB_HMI_PERIOD_S = 1

/**
 * A number as the HMI prints it, or '--' while the PLC has not read it (no controller scanning yet).
 * In: the value (number | boolean | undefined), decimals. Out: text. Example: wwCabNum(32.17, 1) is '32.2'.
 */
export function wwCabNum(v, dp) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(dp) : '--'
}

/**
 * Every cabinet lamp's state as the PLCs stand this tick.
 * In: readTag(name) → boolean (a PLC output), plcIn(name) → the value a PLC reads, or undefined while none scans,
 * lightsOn (the hall's lighting param, which the supply lamps follow).
 * Out: { <lamp name>: boolean } for every name of wwCabinetsRig().lamps.
 * Example: for (const [n, on] of Object.entries(wwCabinetLamps(rt, pi, true))) ctx.setEmissive(n, on).
 */
export function wwCabinetLamps(readTag, plcIn, lightsOn) {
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
export function wwCabinetDisplays(readTag, readNumber, plcIn) {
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
export function wwCabinetsRig() {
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
export function wwCabinetsGeometry(g) {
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
export const WW_CAB_MATERIALS = [
  { id: 'cabGrey', color: [0.6, 0.62, 0.6], metalness: 0.12, roughness: 0.5 },
  { id: 'cabSteel', albedo: 'wwHallTexMetal', triplanar: { space: 'object', scale: 1.5, boost: 1.1 }, metalness: 0.85, roughness: 0.32 },
  { id: 'cabBlack', color: [0.02, 0.02, 0.025], metalness: 0.2, roughness: 0.6 },
  { id: 'cabWhite', color: [0.85, 0.85, 0.83], metalness: 0.05, roughness: 0.5 },
  { id: 'cabYellow', color: [0.9, 0.65, 0.02], metalness: 0.05, roughness: 0.5 },
  { id: 'cabRed', color: [0.6, 0.03, 0.02], metalness: 0.2, roughness: 0.45 },
  { id: 'cabBlue', color: [0.02, 0.1, 0.45], metalness: 0.2, roughness: 0.45 },
  { id: 'cabScreen', color: [0.05, 0.055, 0.06], metalness: 0.2, roughness: 0.2 },
]
