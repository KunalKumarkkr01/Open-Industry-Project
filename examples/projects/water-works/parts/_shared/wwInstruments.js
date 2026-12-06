// WTP-3 water treatment works: the field instruments of ww.plant (docs/wtp3/contract.md §6, §11.4). Every transmitter
// and switch of the tag table (wwTags.json) has its industrial body, an ISA-5.1 tag plate and a floating tag bubble
// with its live value, its PLC and its I/O point. Owned by the piping and instruments agent (W4).
//
// Bodies, drawn at real size after WTP-B's wtpInstruments.js (the user approved it):
//   - PT-101, PT-205, PT-206, PT-501: dual-compartment housings on two-valve manifolds and root valves.
//   - DPT-202A/B: the same housing on a three-valve manifold on a roof stand, 12 mm impulse tubing to the filter's
//     tappings over the sand and in the plenum.
//   - FT-101, FT-204, FT-301, FT-502: flanged electromagnetic flow tubes in the gaps the pipework leaves for them
//     (docs/wtp3/piping.md, "Inline items"), the converter on a neck; FT-102 a small oval-gear meter on the dosing line.
//   - LT-101, LT-201A/B, LT-301: flanged radar transmitters; LT-102 and LT-401 ultrasonic sensors on the tank lids.
//   - TT-101: a thermowell with a DIN form B head on the suction header.
//   - VT / TT / IT per monitored machine: an accelerometer and a PT100 on the DE bearing housing, cabled to a junction
//     box; the current comes from the drive (PROFINET) or an MCC current transformer, so its bubble sits on the motor.
//   - AIT-101, AIT-203A/B, AIT-401, AIT-402/403: analysers on stainless panels, sample lines in, drains out.
//   - LSHH-101, LSHH-301, LSLL-301: vibrating-fork level switches. LSHH-301 and LSLL-301 each have two contacts, one
//     to PLC-03 and one hardwired to PLC-01 / PLC-02 (contract §3.6), so one body carries both I/O points.
//   - ZSO-101 and ZSC-210 ... 215A/B: the position switches in the indicators W3 draws on the valve actuators; their
//     bubbles hang over the indicators.
//   - PI-101A/B, PI-203, PI-204, PI-501A/B: local 100 mm gauges with needles on revolute joints, drawn in code.
//
// Live values. Each bubble shows what its PLC reads (ctx.readPlcInput): the part's `tx` value with anything between
// the part and the PLC on top, a test's signal fault or a held force. A tag whose `<TAG>_Q` the PLC reads false shows
// BAD after its value, and the bubble's rim lights red. While no controller scans, the bubbles show `tx` and the switch
// states the physics' view implies. Never a TRUTH_ value. The local gauges are unwired: they show the process pressure
// worked out from `tx` and `view` (wwGaugePressures).
//
// The I/O points are the contract's (§6.2, §6.3), copied into WW_IO below; src/core/wwPiping.test.ts checks them
// against wwTags.json. The level instruments, DPT-202 and PT-206 stand on W3's tapping stubs (wwNozzle). Where W3's
// models do not yet publish a seat (a pump's bearing housing, the flocculator's gearbox), SEATS holds a value worked
// out from the pump's discharge flange, marked TODO (docs/wtp3/requests/W4.md).

import { WW_EQUIPMENT } from './wwLayout.js'
import { WW_PIPE_DN, WW_PIPING_MATERIALS, wwFlangeT, wwNozzle, wwPipingPlan } from './wwPiping.js'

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
export const WW_INSTRUMENT_PARAMS = WW_INSTR.PARAMS
/** The instruments' downloaded models and textures (manifest `assets`): none; every body is drawn in code. */
export const WW_INSTRUMENT_ASSETS = []
/** The materials the instruments and the pipework draw in (manifest `materials`). */
export const WW_INSTRUMENT_MATERIALS = [...WW_PIPING_MATERIALS, ...WW_INSTR.MATERIALS]
/** The names of the instruments' joints: the gauge needles. */
export const WW_INSTRUMENT_JOINTS = WW_INSTR.JOINTS
/** The names of the instruments' lamps: the level switches' LEDs and each wired transmitter bubble's red rim. */
export const WW_INSTRUMENT_LAMPS = WW_INSTR.LAMPS
/** Every PLC-read tag's controller and I/O point (contract §6.2, §6.3; equal to wwTags.json). */
export const WW_IO = WW_INSTR.IO
/** Every instrument bubble: { id, tag, kind, io, value(seen), w? }. */
export const WW_INSTRUMENT_LIST = WW_INSTR.LIST
/** A bubble's I/O caption. Example: wwIoCaption(['FT301']) is 'PLC-03 AI-4.1'. */
export const wwIoCaption = WW_INSTR.ioCaption
/** A gauge needle's angle for a reading on a span. */
export const wwNeedleAngle = WW_INSTR.needleAngle
/** The local gauges' readings from tx and view. */
export const wwGaugePressures = WW_INSTR.gaugePressures
/** What the PLCs read and which tags read bad. */
export const wwPlcSeen = WW_INSTR.plcSeen
/** The bubbles' captions. */
export const wwInstrumentDisplays = WW_INSTR.displays
/** The red-rim lamps. */
export const wwInstrumentRims = WW_INSTR.rims
/** The lit colour of a bad bubble's rim. */
export const WW_BAD_RIM = WW_INSTR.BAD_RIM
/** The gauges' spans. */
export const WW_GAUGE_SPAN = WW_INSTR.GAUGE_SPAN

/**
 * The instruments' rig. In: nothing. Out: { links, joints }: the rig links and the joint definitions named in
 * WW_INSTRUMENT_JOINTS. Example: rig() { return { links: [..., ...wwInstrumentRig().links], ... } } in ww.plant/part.js.
 */
export function wwInstrumentRig() {
  return WW_INSTR.rig()
}

/**
 * The instruments' drawn meshes. In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwInstrumentGeometry(g)] } in ww.plant/part.js.
 */
export function wwInstrumentGeometry(g) {
  return WW_INSTR.geometry(g)
}

/**
 * The instruments' driver: needles, indicators, LEDs and tag bubbles.
 * In: site, the layout the instruments seat by ({ equipment: WW_EQUIPMENT, nozzles: WW_NOZZLES } from wwLayout.js).
 * Out: { drive(ctx, tx, view) }, called once per step with tx, each §6.2 bare tag's reported value (what the PLC sees,
 * before test faults), and view, the physics' view of the step (§11.4).
 * Example: instruments ??= wwCreateInstrumentDriver(site); instruments.drive(ctx, tx, view)
 */
export function wwCreateInstrumentDriver(site) {
  return WW_INSTR.createDriver(site)
}
