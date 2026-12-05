// WTP-B control system cabinets, drawn for the wtp.hall part (docs/wtp/plant-layout.md "Control system"):
//   - the floor-standing line-up against the hall's back wall, beside the entrance: MCC-01 (the motor starters),
//     VFD-101 (P-101's drive) and PLC-01 (CPU, I/O), the main control panel with the HMI on its door
//   - two remote I/O boxes on the cable rack's posts: RIO-01 Filtration and RIO-02 Dosing
// Each has a nameplate, door handles and RUN / FAULT / COMMS lamps. The lamps and the HMI only read tags that
// already exist, and nothing here writes one. A part reads the PLC's outputs (its commands, alarms and status):
// what the plant writes toward the PLC (transmitters, run feedback) is not on the bus a part reads, so the HMI shows
// the control state, as a control overview page does, rather than the process values.
//
// Part-local metres are the plant's, as in wtpEnvironment.js. Every top-level name starts with CAB_ / cab so it
// stays unique when the build joins this file with others.

const CAB_PI = Math.PI
const cabR8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const cabV8 = (p) => p.map(cabR8)

// ---- the layout ----------------------------------------------------------------------------------------------------

// the line-up: backs 50 mm off the back wall's inside face (z -7.2), 600 mm deep, on a 100 mm plinth, 2.0 m tall
const CAB_BACK_Z = -7.15
const CAB_DEPTH = 0.6
const CAB_FRONT_Z = cabR8(CAB_BACK_Z + CAB_DEPTH)
const CAB_PLINTH = 0.1
const CAB_H = 2.0
const CAB_TOP = CAB_PLINTH + CAB_H
/** The line-up's sections, left to right as seen from the plant: x span, and what each is. */
export const CAB_SECTIONS = {
  mcc: { x0: -8.7, x1: -7.9, tag: 'MCC-01', title: 'MCC-01  MOTOR STARTERS' },
  vfd: { x0: -7.9, x1: -7.3, tag: 'VFD-101', title: 'VFD-101  P-101 DRIVE' },
  plc: { x0: -7.3, x1: -6.1, tag: 'PLC-01', title: 'PLC-01 (CPU, I/O)' },
}
// the remote I/O boxes: on the front of a cable rack post (z -4.35, 120 mm square), 600 x 600 x 210 mm
const CAB_RIO_BACK_Z = -4.29
const CAB_RIO = { w: 0.6, h: 0.6, d: 0.21, y: 1.45 }
const CAB_RIO_FRONT_Z = cabR8(CAB_RIO_BACK_Z + CAB_RIO.d)
/** The remote I/O boxes: the rack post each hangs on, and its nameplate. */
export const CAB_RIOS = {
  rio1: { x: -1.8, tag: 'RIO-01', title: 'RIO-01 FILTRATION' },
  rio2: { x: 7.3, tag: 'RIO-02', title: 'RIO-02 DOSING' },
}
const CAB_INSTR_TRAY_Y = 2.65

// ---- what the lamps and the HMI read -------------------------------------------------------------------------------

/** Every alarm the PLC raises: the HMI counts the ones standing. */
const CAB_ALL_ALARMS = ['ALM_LT101_FAULT', 'ALM_LT301_FAULT', 'ALM_LT101_LL', 'ALM_LT101_HH', 'ALM_LT301_LL', 'ALM_LT301_HH', 'ALM_P101_TRIP', 'ALM_P101_VIB_HI', 'ALM_P101_NOFLOW', 'ALM_DPT201_HI', 'ALM_DPT201_FAULT', 'ALM_AIT201_HI', 'ALM_AIT301_LO', 'ALM_AIT301_HI', 'ALM_AIT301_FAULT', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
/** The PLC's latched alarms: any one lights PLC-01's FAULT lamp. */
export const CAB_LATCHED_ALARMS = ['ALM_LT101_FAULT', 'ALM_LT301_FAULT', 'ALM_DPT201_FAULT', 'ALM_AIT301_FAULT', 'ALM_P101_TRIP', 'ALM_P101_NOFLOW', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
// the latched alarms of the instruments and valves wired to each remote I/O box (plant-layout.md "I/O map")
const CAB_RIO1_ALARMS = ['ALM_DPT201_FAULT', 'ALM_XV201_FAIL', 'ALM_XV202_FAIL']
const CAB_RIO2_ALARMS = ['ALM_LT301_FAULT', 'ALM_AIT301_FAULT']

// lamp colours, linear r,g,b: lit, then dark
const CAB_GREEN = [[0.1, 1, 0.2], [0.02, 0.12, 0.04]]
const CAB_RED = [[1, 0.06, 0.03], [0.14, 0.02, 0.02]]
const CAB_AMBER = [[1, 0.55, 0.02], [0.14, 0.08, 0.01]]
const CAB_WHITE = [[1, 0.97, 0.9], [0.22, 0.22, 0.22]]
const CAB_INK = [0.03, 0.03, 0.05]
// the HMI's ink: dark grey rows and a dark blue title (labels print on a pale plate)
const CAB_SCREEN_INK = [0.08, 0.09, 0.1]
const CAB_HMI_TITLE = [0.02, 0.1, 0.4]

/**
 * Every cabinet lamp's state from the tags as they stand this tick. RUN lamps on PLC-01 and the remote I/O boxes are
 * lit while the simulation runs (this is only called from the part's step), and so are the COMMS lamps.
 * In: readTag(name) → boolean for a tag, `supplyOn` (the hall lights' param, which MCC-01's SUPPLY lamp follows).
 * Out: { <lamp name>: boolean } for every name in CAB_LAMPS.
 * Example: Object.assign(ctx.lamps, cabinetLampStates((n) => ctx.readTag(n), p.lightsOn)).
 */
export function cabinetLampStates(readTag, supplyOn) {
  const any = (names) => names.some((n) => readTag(n) === true)
  return {
    plcRun: true,
    plcFault: any(CAB_LATCHED_ALARMS),
    plcComms: true,
    // the PLC's run command to the drive: its run relay (P101_RUNNING) goes to the PLC, not onto the parts' bus
    vfdRun: readTag('P101_RUN') === true,
    vfdFault: readTag('ALM_P101_TRIP') === true,
    vfdComms: true,
    mccP202Run: readTag('P202_RUN') === true,
    mccP302Run: readTag('P302_RUN') === true,
    mccSupply: supplyOn === true,
    rio1Run: true,
    rio1Fault: any(CAB_RIO1_ALARMS),
    rio1Comms: true,
    rio2Run: true,
    rio2Fault: any(CAB_RIO2_ALARMS),
    rio2Comms: true,
  }
}

/**
 * The HMI's live lines: the control overview page an operator keeps up, from the PLC's commands, status and alarms.
 * In: readNumber(name) → number, readTag(name) → boolean. Out: { <display name>: text }, the names the HMI's label
 * links follow (each starts with `hmi`).
 * Example: for (const [k, v] of Object.entries(cabinetHmiLines(num, bool))) ctx.display(k, v).
 */
export function cabinetHmiLines(readNumber, readTag) {
  const on = (name) => readTag(name) === true
  const pct = (name) => `${Math.round(readNumber(name))} %`
  const run = (name) => (on(name) ? 'RUN' : 'STOP')
  const valve = (name) => (on(name) ? 'OPEN' : 'SHUT')
  const standing = CAB_ALL_ALARMS.filter(on)
  return {
    hmiPumps: `P-101 ${run('P101_RUN')} ${pct('P101_SPEED_SP')}    P-202 ${run('P202_RUN')}`,
    hmiValves: `XV-101 ${valve('XV101_OPEN')}  XV-201 ${valve('XV201_OPEN')}  XV-202 ${valve('XV202_OPEN')}`,
    hmiDosing: `P-302 ${run('P302_RUN')} ${pct('P302_SPEED_SP')}  (CHLORINE PI)`,
    hmiFilter: on('BACKWASH_ACTIVE') ? 'F-201 BACKWASH IN PROGRESS' : 'F-201 IN SERVICE',
    hmiStatus: standing.length === 0 ? 'NO ACTIVE ALARMS' : `${standing.length} ALARM${standing.length > 1 ? 'S' : ''}: ${standing[0].slice(4)}`,
  }
}

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A panel-mounted 22 mm pilot lamp facing +Z, as a rig lamp link.
 * In: lamp name, centre of its lens, [lit, dark] colours, optional rest param. Out: a rig link.
 * Example: cabLamp('plcRun', [x, 1.55, z], CAB_GREEN).
 */
function cabLamp(name, at, colors, param) {
  return { name, shape: { kind: 'cylinder', radius: 0.011, height: 0.014 }, offset: cabV8(at), rotation: [cabR8(CAB_PI / 2), 0, 0], collision: 'none', lamps: [{ emissive: colors[0], offColor: colors[1], ...(param ? { param } : {}) }] }
}

/**
 * A text label facing +Z.
 * In: link name, text, where, [width, height], ink. Out: a rig label link. Example: cabText('lblPlc', 'PLC-01', ...).
 */
function cabText(name, text, at, size, color) {
  return { name, shape: { kind: 'label', text, size: cabV8(size), color: color ?? CAB_INK }, offset: cabV8(at) }
}

/**
 * A live HMI row: a label that follows a display the step publishes.
 * In: link name, the display name it follows, the text shown while nothing publishes it, where. Out: a rig label link.
 * Example: cabHmiLine('hmiLine1', 'hmiPumps', 'P-101 --', [x, 1.53, z]) for the pumps row.
 */
function cabHmiLine(name, from, text, at) {
  return { name, shape: { kind: 'label', text, textFrom: from, size: [0.34, 0.044], color: CAB_SCREEN_INK }, offset: cabV8(at) }
}

/**
 * The cabinets' rig: the lamps, nameplate and legend labels, the HMI's lines and the line-up's collider.
 * In: nothing. Out: { links, lamps } — the links, and the lamp names for definePart's `lamps`.
 * Example: wtp.hall's rig() joins these with environmentRig()'s.
 */
export function cabinetsRig() {
  const z = CAB_FRONT_Z + 0.022 // the door's face
  const links = []
  const lamps = []
  const lamp = (name, at, colors, param) => {
    links.push(cabLamp(name, at, colors, param))
    lamps.push(name)
  }
  const legend = (name, text, at, w) => links.push(cabText(name, text, at, [w ?? 0.09, 0.024]))
  // nameplates, white traffolyte across each section's top band
  for (const [key, s] of Object.entries(CAB_SECTIONS)) links.push(cabText(`plate_${key}`, s.title, [(s.x0 + s.x1) / 2, CAB_TOP - 0.075, CAB_FRONT_Z + 0.006], [Math.min(0.56, s.x1 - s.x0 - 0.1), 0.05]))
  // PLC-01: the HMI on the left door, the lamps and buttons on the right door
  const plc = CAB_SECTIONS.plc
  const hx = plc.x0 + (plc.x1 - plc.x0) / 4
  const rx = plc.x1 - (plc.x1 - plc.x0) / 4
  const sz = z + 0.034
  // the HMI's overview page, grey in the ISA-101 style: a title row and five live rows filling the screen
  const rowY = (i) => 1.5725 - i * 0.045
  links.push(cabText('hmiTitle', 'WTP-B  CONTROL OVERVIEW', [hx, rowY(0), sz], [0.34, 0.044], CAB_HMI_TITLE))
  links.push(cabHmiLine('hmiLine1', 'hmiPumps', 'P-101 --    P-202 --', [hx, rowY(1), sz]))
  links.push(cabHmiLine('hmiLine2', 'hmiValves', 'XV-101 --  XV-201 --  XV-202 --', [hx, rowY(2), sz]))
  links.push(cabHmiLine('hmiLine3', 'hmiDosing', 'P-302 --', [hx, rowY(3), sz]))
  links.push(cabHmiLine('hmiLine4', 'hmiFilter', 'F-201 --', [hx, rowY(4), sz]))
  links.push(cabHmiLine('hmiLine5', 'hmiStatus', 'PLC STOPPED', [hx, rowY(5), sz]))
  links.push(cabText('lblHmi', 'HMI-01', [hx, 1.255, z + 0.004], [0.1, 0.022]))
  const lampY = 1.62
  lamp('plcRun', [rx - 0.12, lampY, z + 0.012], CAB_GREEN)
  lamp('plcFault', [rx, lampY, z + 0.012], CAB_RED)
  lamp('plcComms', [rx + 0.12, lampY, z + 0.012], CAB_AMBER)
  legend('lgPlcRun', 'RUN', [rx - 0.12, lampY - 0.045, z + 0.004])
  legend('lgPlcFault', 'FAULT', [rx, lampY - 0.045, z + 0.004])
  legend('lgPlcComms', 'COMMS', [rx + 0.12, lampY - 0.045, z + 0.004])
  legend('lgPlcEstop', 'EMERGENCY STOP', [rx, 1.27, z + 0.004], 0.16)
  legend('lgPlcReset', 'RESET', [rx - 0.09, 1.07, z + 0.004])
  legend('lgPlcTest', 'LAMP TEST', [rx + 0.09, 1.07, z + 0.004], 0.1)
  // VFD-101: the drive's keypad and its lamps
  const vfd = CAB_SECTIONS.vfd
  const vx = (vfd.x0 + vfd.x1) / 2
  lamp('vfdRun', [vx - 0.1, 1.2, z + 0.012], CAB_GREEN)
  lamp('vfdFault', [vx, 1.2, z + 0.012], CAB_RED)
  lamp('vfdComms', [vx + 0.1, 1.2, z + 0.012], CAB_AMBER)
  legend('lgVfdRun', 'RUN', [vx - 0.1, 1.155, z + 0.004])
  legend('lgVfdFault', 'TRIP', [vx, 1.155, z + 0.004])
  legend('lgVfdComms', 'PN', [vx + 0.1, 1.155, z + 0.004])
  links.push(cabText('lblVfdDanger', 'DANGER 400 V', [vx, 1.67, z + 0.006], [0.14, 0.022]))
  // MCC-01: a compartment each for P-202's starter, P-302's feeder and the hall's lighting and small power
  const mcc = CAB_SECTIONS.mcc
  const mx = (mcc.x0 + mcc.x1) / 2
  const comps = [['mccP202Run', 'P-202  BACKWASH PUMP  DOL', CAB_GREEN], ['mccP302Run', 'P-302  DOSING PUMP  FEEDER', CAB_GREEN], ['mccSupply', 'LIGHTING / SMALL POWER', CAB_WHITE]]
  comps.forEach(([name, text, colors], i) => {
    // the compartment door's centre, as cabLineup draws it: doors from 0.15 under the top, 0.62 apart
    const cy = CAB_TOP - 0.15 - 0.3 - i * 0.62
    lamp(name, [mx + 0.22, cy + 0.1, z + 0.012], colors, name === 'mccSupply' ? 'lightsOn' : undefined)
    links.push(cabText(`lg_${name}`, text, [mx - 0.02, cy + 0.2, z + 0.004], [0.5, 0.03]))
  })
  links.push(cabText('lblMccDanger', 'DANGER 400 V', [mx + 0.18, 0.3, z + 0.006], [0.14, 0.022]))
  // the remote I/O boxes: nameplate under the box, lamps in a row near the door's top
  for (const [key, r] of Object.entries(CAB_RIOS)) {
    const fz = CAB_RIO_FRONT_Z
    const ly = CAB_RIO.y + CAB_RIO.h / 2 - 0.09
    lamp(`${key}Run`, [r.x - 0.1, ly, fz + 0.01], CAB_GREEN)
    lamp(`${key}Fault`, [r.x, ly, fz + 0.01], CAB_RED)
    lamp(`${key}Comms`, [r.x + 0.1, ly, fz + 0.01], CAB_AMBER)
    legend(`lg_${key}Run`, 'RUN', [r.x - 0.1, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Fault`, 'FAULT', [r.x, ly - 0.045, fz + 0.004])
    legend(`lg_${key}Comms`, 'COMMS', [r.x + 0.1, ly - 0.045, fz + 0.004])
    links.push(cabText(`plate_${key}`, r.title, [r.x, CAB_RIO.y - CAB_RIO.h / 2 - 0.07, fz - 0.057], [0.42, 0.06]))
    links.push(cabText(`lbl_${key}Io`, 'PROFINET REMOTE I/O  24 V DC', [r.x, CAB_RIO.y - 0.12, fz + 0.004], [0.34, 0.022]))
  }
  // the line-up is solid to the walking pilot
  const x0 = CAB_SECTIONS.mcc.x0
  const x1 = CAB_SECTIONS.plc.x1
  links.push({ name: 'lineupBody', shape: { kind: 'box', size: cabV8([x1 - x0, CAB_TOP, CAB_DEPTH]) }, offset: cabV8([(x0 + x1) / 2, CAB_TOP / 2, (CAB_BACK_Z + CAB_FRONT_Z) / 2]), hidden: true })
  return { links, lamps }
}

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * One cabinet door on the line-up's front: a raised panel with a swing handle on its opening edge.
 * In: the bucket helpers, the door's x span, its y span, which side opens (-1 left edge, +1 right edge).
 * Out: nothing. Example: cabDoor(bbox, box, -7.3, -6.7, 0.14, 2.06, 1).
 */
function cabDoor(bbox, box, x0, x1, y0, y1, opens) {
  const w = x1 - x0 - 0.012
  bbox('panelGrey', [w, y1 - y0, 0.02], [(x0 + x1) / 2, (y0 + y1) / 2, CAB_FRONT_Z + 0.01], 0.004)
  const hx = opens > 0 ? x1 - 0.06 : x0 + 0.06
  const hy = Math.min(1.15, (y0 + y1) / 2)
  box('black', [0.04, 0.2, 0.01], [hx, hy, CAB_FRONT_Z + 0.025])
  box('black', [0.025, 0.14, 0.03], [hx, hy - 0.01, CAB_FRONT_Z + 0.04])
}

/**
 * A pilot lamp's chrome bezel and a 22 mm push button, both facing +Z on a door.
 * In: the builder, the bucket helper, material, centre, radius. Out: nothing.
 * Example: cabBezel(g, put, 'stainless', [x, 1.6, z], 0.016).
 */
function cabBezel(g, put, mat, at, r) {
  put(mat, g.cylinder(r, 0.012, cabV8(at), { axis: 'z', segments: 18 }))
}

/**
 * The line-up drawn: plinth, cabinet bodies, doors and handles, the canopy, the HMI, the VFD's keypad and vent
 * grilles, MCC-01's isolator handles, the emergency stop and buttons, the nameplates' white plates and the warning
 * triangles. In: the builder, the bucket helpers. Out: nothing. Example: called once from cabinetsGeometry.
 */
function cabLineup(g, put, box, bbox) {
  const { mcc, vfd, plc } = CAB_SECTIONS
  const x0 = mcc.x0
  const x1 = plc.x1
  const zc = (CAB_BACK_Z + CAB_FRONT_Z) / 2
  const z = CAB_FRONT_Z + 0.022
  box('black', [x1 - x0 - 0.04, CAB_PLINTH, CAB_DEPTH - 0.04], [(x0 + x1) / 2, CAB_PLINTH / 2, zc])
  box('panelGrey', [x1 - x0 + 0.03, 0.02, CAB_DEPTH + 0.04], [(x0 + x1) / 2, CAB_TOP + 0.01, zc])
  for (const s of Object.values(CAB_SECTIONS)) {
    bbox('panelGrey', [s.x1 - s.x0 - 0.004, CAB_H, CAB_DEPTH], [(s.x0 + s.x1) / 2, CAB_PLINTH + CAB_H / 2, zc], 0.006)
    // the nameplate's white plate on the top band
    box('white', [Math.min(0.58, s.x1 - s.x0 - 0.08), 0.07, 0.004], [(s.x0 + s.x1) / 2, CAB_TOP - 0.075, CAB_FRONT_Z + 0.002])
  }
  const doorTop = CAB_TOP - 0.15
  // PLC-01: two doors meeting in the middle
  const pm = (plc.x0 + plc.x1) / 2
  cabDoor(bbox, box, plc.x0, pm, CAB_PLINTH + 0.03, doorTop, 1)
  cabDoor(bbox, box, pm, plc.x1, CAB_PLINTH + 0.03, doorTop, -1)
  // the HMI: a 15" panel in a black bezel
  const hx = plc.x0 + (plc.x1 - plc.x0) / 4
  bbox('black', [0.4, 0.33, 0.03], [hx, 1.46, z + 0.015], 0.006)
  box('screen', [0.35, 0.27, 0.004], [hx, 1.46, z + 0.031])
  box('white', [0.12, 0.03, 0.003], [hx, 1.255, z + 0.001])
  // the right door: lamp bezels, the emergency stop on its yellow plate, reset and lamp-test buttons
  const rx = plc.x1 - (plc.x1 - plc.x0) / 4
  for (const dx of [-0.12, 0, 0.12]) cabBezel(g, put, 'stainless', [rx + dx, 1.62, z + 0.006], 0.017)
  box('signYellow', [0.11, 0.11, 0.004], [rx, 1.35, z + 0.002])
  put('red', g.lathe([[0, 0], [0.02, 0], [0.02, 0.02], [0.034, 0.024], [0.036, 0.04], [0.025, 0.05], [0, 0.052]].map(cabV8), { axis: 'z', segments: 24, center: cabV8([rx, 1.35, z]) }))
  put('blue', g.cylinder(0.014, 0.02, cabV8([rx - 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
  put('white', g.cylinder(0.014, 0.02, cabV8([rx + 0.09, 1.12, z + 0.01]), { axis: 'z', segments: 16 }))
  for (const dx of [-0.09, 0.09]) cabBezel(g, put, 'stainless', [rx + dx, 1.12, z + 0.002], 0.019)
  // VFD-101: one door, the drive's keypad behind a window, vent grilles top and bottom
  const vx = (vfd.x0 + vfd.x1) / 2
  cabDoor(bbox, box, vfd.x0, vfd.x1, CAB_PLINTH + 0.03, doorTop, 1)
  bbox('black', [0.12, 0.16, 0.02], [vx, 1.45, z + 0.008], 0.004)
  box('screen', [0.08, 0.04, 0.003], [vx, 1.49, z + 0.019])
  for (const dx of [-0.1, 0, 0.1]) cabBezel(g, put, 'stainless', [vx + dx, 1.2, z + 0.006], 0.017)
  for (const gy of [1.86, 0.38]) {
    box('black', [0.36, 0.22, 0.01], [vx, gy, z + 0.002])
    for (let i = 0; i < 6; i++) box('panelGrey', [0.34, 0.012, 0.012], [vx, gy - 0.09 + i * 0.036, z + 0.009])
  }
  box('signYellow', [0.16, 0.035, 0.003], [vx, 1.67, z + 0.003])
  // MCC-01: three compartment doors, each with a rotary isolator (red handle on a yellow plate) and a lamp
  const mx = (mcc.x0 + mcc.x1) / 2
  for (let i = 0; i < 3; i++) {
    const top = doorTop - i * 0.62
    cabDoor(bbox, box, mcc.x0, mcc.x1, top - 0.6, top, 1)
    const cy = top - 0.3
    box('signYellow', [0.12, 0.12, 0.004], [mx - 0.2, cy, z + 0.002])
    put('red', g.cylinder(0.035, 0.03, cabV8([mx - 0.2, cy, z + 0.018]), { axis: 'z', segments: 20 }))
    box('red', [0.022, 0.1, 0.03], [mx - 0.2, cy + 0.03, z + 0.035])
    cabBezel(g, put, 'stainless', [mx + 0.22, cy + 0.1, z + 0.006], 0.017)
    box('white', [0.52, 0.034, 0.003], [mx - 0.02, cy + 0.2, z + 0.001])
  }
  box('signYellow', [0.16, 0.035, 0.003], [mx + 0.18, 0.3, z + 0.003])
  // the white legend plates under the lamps and buttons
  for (const dx of [-0.12, 0, 0.12]) box('white', [0.095, 0.028, 0.003], [rx + dx, 1.575, z + 0.001])
  for (const dx of [-0.1, 0, 0.1]) box('white', [0.095, 0.028, 0.003], [vx + dx, 1.155, z + 0.001])
  box('white', [0.17, 0.028, 0.003], [rx, 1.27, z + 0.001])
  for (const dx of [-0.09, 0.09]) box('white', [0.11, 0.028, 0.003], [rx + dx, 1.07, z + 0.001])
}

/**
 * A remote I/O box on its rack post: an IP66 steel enclosure with a hinged door, a quarter-turn lock, lamp bezels,
 * cable glands underneath, a conduit up to the instrument ladder and its nameplate's white plate on a bracket.
 * In: the builder, the bucket helpers, the post's x. Out: nothing. Example: cabRio(g, put, box, bbox, -1.8).
 */
function cabRio(g, put, box, bbox, x) {
  const { w, h, d, y } = CAB_RIO
  const zc = CAB_RIO_BACK_Z + d / 2
  const fz = CAB_RIO_FRONT_Z
  // the mounting channels clamped to the post
  for (const dy of [-0.2, 0.2]) box('galv', [0.5, 0.04, 0.06], [x, y + dy, CAB_RIO_BACK_Z - 0.03])
  bbox('panelGrey', [w, h, d - 0.02], [x, y, zc - 0.01], 0.01)
  bbox('panelGrey', [w - 0.02, h - 0.02, 0.02], [x, y, fz - 0.01], 0.006)
  // the door's hinges on the left and its quarter-turn lock on the right
  for (const dy of [-0.2, 0.2]) box('black', [0.02, 0.06, 0.02], [x - w / 2 - 0.005, y + dy, fz - 0.01])
  put('black', g.cylinder(0.015, 0.02, cabV8([x + w / 2 - 0.06, y, fz + 0.01]), { axis: 'z', segments: 14 }))
  const ly = y + h / 2 - 0.09
  for (const dx of [-0.1, 0, 0.1]) {
    cabBezel(g, put, 'stainless', [x + dx, ly, fz + 0.006], 0.017)
    box('white', [0.095, 0.028, 0.003], [x + dx, ly - 0.045, fz + 0.0015])
  }
  box('white', [0.36, 0.03, 0.003], [x, y - 0.12, fz + 0.0015])
  // cable glands on the gland plate underneath
  for (let i = 0; i < 6; i++) put('black', g.cylinder(0.012, 0.04, cabV8([x - 0.2 + i * 0.08, y - h / 2 - 0.02, zc]), { segments: 10 }))
  // the conduit from the top up into the instrument ladder
  const top = y + h / 2
  put('galv', g.cylinder(0.02, CAB_INSTR_TRAY_Y - top, cabV8([x - 0.15, (CAB_INSTR_TRAY_Y + top) / 2, -4.25]), { segments: 12 }))
  // the nameplate's white plate, on a bracket under the box
  box('galv', [0.03, 0.1, 0.02], [x, y - h / 2 - 0.04, CAB_RIO_FRONT_Z - 0.075])
  box('white', [0.46, 0.08, 0.004], [x, y - h / 2 - 0.07, CAB_RIO_FRONT_Z - 0.062])
}

/**
 * The cabinets drawn: the line-up and both remote I/O boxes, in buckets by material.
 * In: the geometry builder. Out: MeshPart[]. Example: wtp.hall's geometry(g) joins these with environmentGeometry's.
 */
export function cabinetsGeometry(g) {
  const B = {}
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const box = (mat, s, c) => put(mat, g.box(cabV8(s), cabV8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(cabV8(s), cabV8(c), b ?? 0.006))
  cabLineup(g, put, box, bbox)
  for (const r of Object.values(CAB_RIOS)) cabRio(g, put, box, bbox, r.x)
  return Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
}
