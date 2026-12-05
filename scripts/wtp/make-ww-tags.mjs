// Write examples/projects/water-works/wwTags.json, the WTP-3 tag table (docs/wtp3/contract.md §6.7), from the tables
// of contract §6, §7.8 and §8.2 as they are transcribed below. The JSON is what the parts, the PLC programs, the specs
// and the gate (src/core/wwTags.test.ts) read. This script is how the coordinator changes it: edit the table here
// after the contract changes, run it, and commit both.
//
//   node scripts/wtp/make-ww-tags.mjs            write the file
//   node scripts/wtp/make-ww-tags.mjs --check    exit 1 if the file differs from what this script writes
//
// Every pattern of the contract (SIM_<M>_<X>_LIFE_H, ALM_<M>_TRIP, ...) is expanded to its concrete names here.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const WW_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const WW_TAGS_PATH = resolve(WW_REPO, 'examples/projects/water-works/wwTags.json')
const WW_CONTRACT_VERSION = 2

// The direction each kind of tag travels in (contract §6.7).
const WW_DIR_OF_KIND = {
  AI: 'partToPlc',
  DI: 'partToPlc',
  QUALITY: 'partToPlc',
  AO: 'plcToPart',
  DO: 'plcToPart',
  HMI: 'testToPlc',
  INIT: 'testToPlc',
  TUNE: 'testToPlc',
  STATUS: 'plcOut',
  ALARM: 'plcOut',
  TX: 'plcOut',
  RX: 'linkToPlc',
  SIM: 'testToPart',
  TRUTH: 'partOut',
}

const wwTags = []
const wwAlarms = []

/**
 * Add one tag to the table.
 * In: plc ('PLC01' | 'PLC02' | 'PLC03' | null), bare name, kind, type, and the optional fields min, max, unit, io,
 * default, desc. Out: nothing; the entry is appended with its full name and direction.
 * Example: wwAdd('PLC02', 'DPT202A', 'AI', 'REAL', { min: 0, max: 0.4, unit: 'bar', io: 'RIO-02 AI-1.2', desc: '...' }).
 */
function wwAdd(plc, bare, kind, type, f = {}) {
  const prefix = plc === null || plc === 'PLC01' ? '' : `${plc}::`
  wwTags.push({
    name: `${prefix}${bare}`,
    bare,
    plc,
    kind,
    dir: WW_DIR_OF_KIND[kind],
    type,
    min: f.min ?? null,
    max: f.max ?? null,
    unit: f.unit ?? null,
    io: f.io ?? null,
    default: f.default ?? null,
    desc: f.desc ?? '',
  })
}

/**
 * Add one alarm: its tag (kind ALARM, BOOL) and its row of the alarm table (contract §7.8).
 * In: plc, bare name, and { condition, delayS, deadband, latch, action, desc }. Out: nothing.
 * Example: wwAlarm('PLC03', 'ALM_PT501_LO', { condition: 'PT501 < 3.5 bar', delayS: 30, deadband: '> 3.7 bar', latch: false, action: 'none' }).
 */
function wwAlarm(plc, bare, a) {
  wwAdd(plc, bare, 'ALARM', 'BOOL', { desc: a.desc ?? a.condition })
  const prefix = plc === 'PLC01' ? '' : `${plc}::`
  wwAlarms.push({ name: `${prefix}${bare}`, plc, condition: a.condition, delayS: a.delayS, deadband: a.deadband, latch: a.latch, action: a.action })
}

// ---- §6.2 analog transmitters (part → PLC): [bare, desc, min, max, unit, io] --------------------------------------

const P101_CONDITION = (m, io) => [
  [`${m}_VIB_VEL`, `${m} vibration velocity, 10-1000 Hz RMS`, 0, 20, 'mm/s', io[0]],
  [`${m}_VIB_HF`, `${m} HF acceleration, 0.5-10 kHz RMS`, 0, 5, 'g', io[1]],
  [`${m}_TBRG`, `${m} DE bearing housing temperature (PT100 via transmitter)`, 0, 150, '°C', io[2]],
]
const WW_AI = {
  PLC01: [
    ['LT101', 'T-101 level (0-3.0 m)', 0, 100, '%', 'PLC-01 AI-4.0'],
    ['FT101', 'Intake flow (magmeter, reads low in two-phase flow)', 0, 100, 'm3/h', 'RIO-01 AI-1.0'],
    ['PT101', 'Intake discharge header pressure', 0, 2.5, 'bar g', 'RIO-01 AI-1.1'],
    ['AIT101', 'Raw turbidity', 0, 100, 'NTU', 'RIO-01 AI-1.2'],
    ['TT101', 'Raw water temperature', 0, 40, '°C', 'PLC-01 AI-4.1'],
    ['FT102', 'Coagulant dosing flow', 0, 6, 'L/h', 'RIO-01 AI-1.3'],
    ['LT102', 'T-102 coagulant level', 0, 100, '%', 'RIO-01 AI-1.4'],
    ['P101A_CUR', 'P-101A motor current', 0, 15, 'A', 'VFD-101A PN'],
    ['P101B_CUR', 'P-101B motor current', 0, 15, 'A', 'VFD-101B PN'],
    ...P101_CONDITION('P101A', ['RIO-01 AI-2.0', 'RIO-01 AI-2.1', 'RIO-01 AI-2.2']),
    ...P101_CONDITION('P101B', ['RIO-01 AI-2.3', 'RIO-01 AI-2.4', 'RIO-01 AI-2.5']),
    ['M103_CUR', 'Flocculator motor current', 0, 2, 'A', 'VFD-103 PN'],
    ['M103_VIB_VEL', 'Flocculator gearbox vibration velocity', 0, 20, 'mm/s', 'PLC-01 AI-4.3'],
    ['M103_VIB_GMF', 'Flocculator gear-mesh band velocity (200-280 Hz)', 0, 10, 'mm/s', 'PLC-01 AI-4.2'],
  ],
  PLC02: [
    ['LT201A', 'F-201A water level above the filter floor (0-4.2 m)', 0, 100, '%', 'RIO-02 AI-1.0'],
    ['LT201B', 'F-201B water level above the filter floor (0-4.2 m)', 0, 100, '%', 'RIO-02 AI-1.1'],
    ['DPT202A', 'F-201A head loss (above bed to plenum)', 0, 0.4, 'bar', 'RIO-02 AI-1.2'],
    ['DPT202B', 'F-201B head loss (above bed to plenum)', 0, 0.4, 'bar', 'RIO-02 AI-1.3'],
    ['AIT203A', 'F-201A effluent turbidity', 0, 5, 'NTU', 'RIO-02 AI-1.4'],
    ['AIT203B', 'F-201B effluent turbidity', 0, 5, 'NTU', 'RIO-02 AI-1.5'],
    ['FT204', 'Backwash water flow', 0, 150, 'm3/h', 'PLC-02 AI-4.0'],
    ['PT205', 'Blower discharge pressure', 0, 1.0, 'bar g', 'PLC-02 AI-4.1'],
    ['PT206', 'Blower inlet pressure (after the filter)', -100, 20, 'mbar g', 'PLC-02 AI-4.2'],
    ['P203_CUR', 'Backwash pump current', 0, 15, 'A', 'PLC-02 AI-4.3 (MCC CT)'],
    ...P101_CONDITION('P203', ['PLC-02 AI-5.0', 'PLC-02 AI-5.1', 'PLC-02 AI-5.2']),
    ['B204_CUR', 'Blower current', 0, 30, 'A', 'PLC-02 AI-4.4 (MCC CT)'],
    ...P101_CONDITION('B204', ['PLC-02 AI-5.3', 'PLC-02 AI-5.4', 'PLC-02 AI-5.5']),
  ],
  PLC03: [
    ['LT301', 'Clear-well level (0-3.0 m)', 0, 100, '%', 'PLC-03 AI-4.0'],
    ['FT301', 'Filtered water into the clear-well', 0, 100, 'm3/h', 'PLC-03 AI-4.1'],
    ['AIT401', 'Free chlorine, clear-well inlet', 0, 5, 'mg/L', 'RIO-03 AI-1.0'],
    ['AIT402', 'Free chlorine, final water', 0, 5, 'mg/L', 'RIO-03 AI-1.1'],
    ['AIT403', 'pH, final water', 0, 14, 'pH', 'RIO-03 AI-1.2'],
    ['LT401', 'T-401 hypochlorite level', 0, 100, '%', 'RIO-03 AI-1.3'],
    ['PT501', 'Works outlet pressure', 0, 10, 'bar g', 'PLC-03 AI-4.2'],
    ['FT502', 'Works outlet flow', 0, 120, 'm3/h', 'PLC-03 AI-4.3'],
    ['P501A_CUR', 'P-501A motor current', 0, 40, 'A', 'VFD-501A PN'],
    ['P501B_CUR', 'P-501B motor current', 0, 40, 'A', 'VFD-501B PN'],
    ...P101_CONDITION('P501A', ['PLC-03 AI-5.0', 'PLC-03 AI-5.1', 'PLC-03 AI-5.2']),
    ...P101_CONDITION('P501B', ['PLC-03 AI-5.3', 'PLC-03 AI-5.4', 'PLC-03 AI-5.5']),
  ],
}

// ---- §6.3 discrete feedbacks and switches (part → PLC): [bare, desc, io] ------------------------------------------

const FILTER_VALVES = ['210', '211', '212', '213', '214', '215']
const FILTER_VALVE_NAMES = { 210: 'influent', 211: 'outlet', 212: 'backwash water', 213: 'air', 214: 'washwater drain', 215: 'filter-to-waste' }
const WW_DI = {
  PLC01: [
    ['ZSO101', 'XV-101 open limit', 'PLC-01 DI-2.0'],
    ['LSHH101', 'T-101 high-high switch (95 %)', 'PLC-01 DI-2.1'],
    ['P101A_RUNNING', 'VFD-101A run relay', 'PLC-01 DI-2.2'],
    ['P101B_RUNNING', 'VFD-101B run relay', 'PLC-01 DI-2.3'],
    ['P101A_FLT', 'VFD-101A fault relay', 'PLC-01 DI-2.4'],
    ['P101B_FLT', 'VFD-101B fault relay', 'PLC-01 DI-2.5'],
    ['M103_FLT', 'VFD-103 fault', 'VFD-103 PN'],
    ['P102_RUNNING', 'Coagulant pump running', 'RIO-01 DI-3.0'],
    ['M103_RUNNING', 'VFD-103 run relay', 'PLC-01 DI-2.6'],
    ['LSHH301_HW', 'Clear-well high-high, hardwired copy to PLC-01 (stops the intake without the network)', 'PLC-01 DI-2.7'],
  ],
  PLC02: [
    ...FILTER_VALVES.map((v, i) => [`ZSC${v}A`, `XV-${v}A (${FILTER_VALVE_NAMES[v]}) closed limit`, `RIO-02 DI-2.${i}`]),
    ...FILTER_VALVES.map((v, i) => [`ZSC${v}B`, `XV-${v}B (${FILTER_VALVE_NAMES[v]}) closed limit`, `RIO-02 DI-3.${i}`]),
    ['P203_RUNNING', 'Backwash pump contactor auxiliary', 'PLC-02 DI-2.0'],
    ['B204_RUNNING', 'Blower contactor auxiliary', 'PLC-02 DI-2.1'],
    ['LSLL301_HW', 'Clear-well low-low, hardwired copy to PLC-02 (protects P-203)', 'PLC-02 DI-2.2'],
  ],
  PLC03: [
    ['LSHH301', 'Clear-well high-high switch (97 %)', 'PLC-03 DI-2.0'],
    ['LSLL301', 'Clear-well low-low switch (10 %)', 'PLC-03 DI-2.1'],
    ['P401A_RUNNING', 'Hypochlorite pump A running', 'RIO-03 DI-2.0'],
    ['P401B_RUNNING', 'Hypochlorite pump B running', 'RIO-03 DI-2.1'],
    ['P501A_RUNNING', 'VFD-501A run relay', 'PLC-03 DI-2.2'],
    ['P501B_RUNNING', 'VFD-501B run relay', 'PLC-03 DI-2.3'],
    ['P501A_FLT', 'VFD-501A fault relay', 'PLC-03 DI-2.4'],
    ['P501B_FLT', 'VFD-501B fault relay', 'PLC-03 DI-2.5'],
  ],
}

// ---- §6.4 commands (PLC → part): [bare, type, desc, io] ------------------------------------------------------------

const WW_COMMANDS = {
  PLC01: [
    ['XV101_OPEN', 'BOOL', 'Raw inlet valve XV-101 open', 'PLC-01 DO-3.0'],
    ['P101A_RUN', 'BOOL', 'VFD-101A run', 'PLC-01 DO-3.1'],
    ['P101B_RUN', 'BOOL', 'VFD-101B run', 'PLC-01 DO-3.2'],
    ['P101A_SPEED_SP', 'REAL', 'VFD-101A speed reference', 'PLC-01 AO-5.0'],
    ['P101B_SPEED_SP', 'REAL', 'VFD-101B speed reference', 'PLC-01 AO-5.1'],
    ['P102_RUN', 'BOOL', 'Coagulant pump enable', 'RIO-01 DO-4.0'],
    ['P102_SPEED_SP', 'REAL', 'Coagulant pump stroke rate', 'RIO-01 AO-5.0'],
    ['M103_RUN', 'BOOL', 'VFD-103 run', 'PLC-01 DO-3.3'],
    ['M103_SPEED_SP', 'REAL', 'VFD-103 speed reference', 'VFD-103 PN'],
  ],
  PLC02: [
    ...FILTER_VALVES.map((v, i) => [`XV${v}A_OPEN`, 'BOOL', `XV-${v}A (${FILTER_VALVE_NAMES[v]}) solenoid`, `RIO-02 DO-4.${i}`]),
    ...FILTER_VALVES.map((v, i) => [`XV${v}B_OPEN`, 'BOOL', `XV-${v}B (${FILTER_VALVE_NAMES[v]}) solenoid`, `RIO-02 DO-5.${i}`]),
    ['P203_RUN', 'BOOL', 'Backwash pump contactor', 'PLC-02 DO-3.0'],
    ['B204_RUN', 'BOOL', 'Blower contactor', 'PLC-02 DO-3.1'],
  ],
  PLC03: [
    ['P401A_RUN', 'BOOL', 'Hypochlorite pump A enable', 'RIO-03 DO-3.0'],
    ['P401B_RUN', 'BOOL', 'Hypochlorite pump B enable', 'RIO-03 DO-3.1'],
    ['P401A_SPEED_SP', 'REAL', 'Hypochlorite pump A stroke rate', 'RIO-03 AO-4.0'],
    ['P401B_SPEED_SP', 'REAL', 'Hypochlorite pump B stroke rate', 'RIO-03 AO-4.1'],
    ['P501A_RUN', 'BOOL', 'VFD-501A run', 'PLC-03 DO-3.0'],
    ['P501B_RUN', 'BOOL', 'VFD-501B run', 'PLC-03 DO-3.1'],
    ['P501A_SPEED_SP', 'REAL', 'VFD-501A speed reference', 'PLC-03 AO-5.0'],
    ['P501B_SPEED_SP', 'REAL', 'VFD-501B speed reference', 'PLC-03 AO-5.1'],
  ],
}

// ---- §6.5 HMI, start-state and tuning inputs: [bare, kind, type, default, unit, desc, io?] ---------------------------
// Every INIT_ input defaults to -1: a negative value means the compiled default (§5.5, §7.6), so 0 can be set.

const WW_INPUTS = {
  PLC01: [
    ['RESET', 'HMI', 'BOOL', false, null, 'Reset latched faults and trips'],
    ['P101A_MAINT', 'HMI', 'BOOL', false, null, 'P-101A locked out for maintenance; the falling edge means done'],
    ['P101B_MAINT', 'HMI', 'BOOL', false, null, 'P-101B locked out for maintenance; the falling edge means done'],
    ['M103_MAINT', 'HMI', 'BOOL', false, null, 'M-103 locked out for maintenance; the falling edge means done'],
    ['P102_MAINT', 'HMI', 'BOOL', false, null, 'P-102 locked out for maintenance; the falling edge means done'],
    ['INIT_FLOW_SP', 'INIT', 'REAL', -1, 'm3/h', 'Start value of the stored RX03_PROD_SP and FLOW_SP (negative = the default 32.2)'],
    ['INIT_P101_SPEED', 'INIT', 'REAL', -1, '%', 'Start value of the intake PI integrator (negative = the default 73.8)'],
    ['INIT_ROT_H_P101', 'INIT', 'REAL', -1, 'h', 'Start running time of the P-101 duty since the last change (negative = the stagger of §7.1)'],
    ['ROTATE_H', 'TUNE', 'REAL', 8, 'h', 'Planned duty/standby rotation interval'],
    ['CHANGEOVER_S', 'TUNE', 'REAL', 20, 's', 'Planned changeover handover time'],
    ['FLOC_SPEED_SP', 'TUNE', 'REAL', 67, '%', 'Flocculator speed setpoint (tip 0.6 m/s)'],
    ['LINK_STALE_S', 'TUNE', 'REAL', 1.0, 's', 'A link is stale after this long without a fresh heartbeat'],
  ],
  PLC02: [
    ['RESET', 'HMI', 'BOOL', false, null, 'Reset latched faults and trips'],
    ['BW_FORCE_A', 'HMI', 'BOOL', false, null, 'A rising edge requests a wash of F-201A'],
    ['BW_FORCE_B', 'HMI', 'BOOL', false, null, 'A rising edge requests a wash of F-201B'],
    ['P203_MAINT', 'HMI', 'BOOL', false, null, 'P-203 locked out for maintenance; the falling edge means done'],
    ['B204_MAINT', 'HMI', 'BOOL', false, null, 'B-204 locked out for maintenance; the falling edge means done'],
    ['HS_F201A_OOS', 'HMI', 'BOOL', false, null, 'F-201A out of service by its local hand switch (step 11, §7.3)', 'RIO-02 DI-2.6'],
    ['HS_F201B_OOS', 'HMI', 'BOOL', false, null, 'F-201B out of service by its local hand switch (step 11, §7.3)', 'RIO-02 DI-3.6'],
    ['INIT_BW_RUN_H_A', 'INIT', 'REAL', -1, 'h', 'F-201A in-service hours since its last wash (negative = the default 5.7)'],
    ['INIT_BW_RUN_H_B', 'INIT', 'REAL', -1, 'h', 'F-201B in-service hours since its last wash (negative = the default 14.9)'],
    ['INIT_BW_SINCE_H', 'INIT', 'REAL', -1, 'h', 'Hours since either filter\'s last wash (negative = the default 5.7)'],
    ['RUN_MAX_H', 'TUNE', 'REAL', 72, 'h', 'Run-time backwash trigger'],
    ['BW_GAP_H', 'TUNE', 'REAL', 2, 'h', 'Minimum time between washes of either filter (waived when urgent)'],
    ['BW_OWN_GAP_H', 'TUNE', 'REAL', 4, 'h', 'Minimum time between washes of the same filter'],
    ['BW_HELD_H', 'TUNE', 'REAL', 4, 'h', 'A request held in steps 1-2 longer than this raises ALM_BW_HELD'],
    ['AIR_S', 'TUNE', 'REAL', 180, 's', 'Air scour time'],
    ['BW_WATER_S', 'TUNE', 'REAL', 600, 's', 'Water wash time'],
    ['FTW_MIN_S', 'TUNE', 'REAL', 600, 's', 'Minimum filter-to-waste time'],
    ['FTW_MAX_S', 'TUNE', 'REAL', 1800, 's', 'Maximum filter-to-waste time'],
    ['LINK_STALE_S', 'TUNE', 'REAL', 1.0, 's', 'A link is stale after this long without a fresh heartbeat'],
  ],
  PLC03: [
    ['RESET', 'HMI', 'BOOL', false, null, 'Reset latched faults and trips'],
    ['P501A_MAINT', 'HMI', 'BOOL', false, null, 'P-501A locked out for maintenance; the falling edge means done'],
    ['P501B_MAINT', 'HMI', 'BOOL', false, null, 'P-501B locked out for maintenance; the falling edge means done'],
    ['P401A_MAINT', 'HMI', 'BOOL', false, null, 'P-401A locked out for maintenance; the falling edge means done'],
    ['P401B_MAINT', 'HMI', 'BOOL', false, null, 'P-401B locked out for maintenance; the falling edge means done'],
    ['INIT_PROD_SP', 'INIT', 'REAL', -1, 'm3/h', 'Start value of the level PI integrator and TX_PROD_SP (negative = the default 32.2)'],
    ['INIT_P501_SPEED', 'INIT', 'REAL', -1, '%', 'Start value of the pressure PI integrator (negative = the default 83.5)'],
    ['INIT_CL_IN_SP', 'INIT', 'REAL', -1, 'mg/L', 'Start value of CL_IN_SP and the outer chlorine PI integrator (negative = the default 1.90)'],
    ['INIT_ROT_H_P501', 'INIT', 'REAL', -1, 'h', 'Start running time of the P-501 duty since the last change (negative = the stagger of §7.1)'],
    ['INIT_ROT_H_P401', 'INIT', 'REAL', -1, 'h', 'Start running time of the P-401 duty since the last change (negative = the stagger of §7.1)'],
    ['ROTATE_H', 'TUNE', 'REAL', 8, 'h', 'Planned duty/standby rotation interval'],
    ['CHANGEOVER_S', 'TUNE', 'REAL', 20, 's', 'Planned changeover handover time'],
    ['LINK_STALE_S', 'TUNE', 'REAL', 1.0, 's', 'A link is stale after this long without a fresh heartbeat'],
  ],
}

// ---- §6.5 status outputs: [bare, type, unit, desc] ------------------------------------------------------------------

const WW_STATUS = {
  PLC01: [
    ['P101_DUTY_IS_A', 'BOOL', null, 'P-101A is the duty pump'],
    ['P101_ROTATING', 'BOOL', null, 'A planned P-101 rotation is in progress (steps 1-4)'],
    ['WORKS_STOP', 'BOOL', null, 'Works stop: coagulation failed, disinfection failed or the P-101 process no-flow'],
    ['FLOW_SP', 'REAL', 'm3/h', 'Intake flow setpoint'],
    ['P101A_CM_HOLD', 'BOOL', null, 'P-101A held out of planned rotation by a condition alarm or trip'],
    ['P101B_CM_HOLD', 'BOOL', null, 'P-101B held out of planned rotation by a condition alarm or trip'],
    ['M103_CM_HOLD', 'BOOL', null, 'M-103 condition hold'],
  ],
  PLC02: [
    ['BW_ACTIVE', 'BOOL', null, 'A filter is in wash steps 2-9'],
    ['BW_STEP_A', 'INT', null, 'F-201A backwash step (0-11)'],
    ['BW_STEP_B', 'INT', null, 'F-201B backwash step (0-11)'],
    ['BW_REQ_A', 'BOOL', null, 'F-201A wash requested'],
    ['BW_REQ_B', 'BOOL', null, 'F-201B wash requested'],
    ['FILTER_LIMITING', 'BOOL', null, 'The filter level limiter cuts BASE by more than 1 %'],
    ['P203_CM_HOLD', 'BOOL', null, 'P-203 condition hold'],
    ['B204_CM_HOLD', 'BOOL', null, 'B-204 condition hold'],
  ],
  PLC03: [
    ['P401_DUTY_IS_A', 'BOOL', null, 'P-401A is the duty pump'],
    ['P501_DUTY_IS_A', 'BOOL', null, 'P-501A is the duty pump'],
    ['P401_ROTATING', 'BOOL', null, 'A planned P-401 rotation is in progress'],
    ['P501_ROTATING', 'BOOL', null, 'A planned P-501 rotation is in progress'],
    ['CL_IN_SP', 'REAL', 'mg/L', 'Clear-well inlet chlorine setpoint (outer loop output)'],
    ['P501A_CM_HOLD', 'BOOL', null, 'P-501A condition hold'],
    ['P501B_CM_HOLD', 'BOOL', null, 'P-501B condition hold'],
  ],
}

// ---- §8.2 the link table: [part, channel, from, to, type, initial, meaning, stale] ---------------------------------
// type is the source's type; an INT heartbeat travels on a REAL channel and arrives as a REAL. Every TX tag is read by
// one channel only (§8.1): a value two links carry has a copy per link, suffixed _L12, _L13 or _L23.

const WW_LINKS = [
  ['link12', 'rAtoB1', 'TX_HB_L12', 'PLC02::RX01_HB', 'INT', 0, 'Heartbeat', null],
  ['link12', 'rAtoB2', 'TX_FT101', 'PLC02::RX01_FT101', 'REAL', 0, 'Intake flow; confirms the flow limit before a wash', 'The confirmation is replaced by 180 s after the limit was asserted'],
  ['link12', 'rBtoA1', 'PLC02::TX_HB_L12', 'RX02_HB', 'INT', 0, 'Heartbeat', null],
  ['link12', 'rBtoA2', 'PLC02::TX_FLOW_LIMIT', 'RX02_FLOW_LIMIT', 'REAL', 60, 'Maximum intake flow the filters accept (§7.3 limiter)', '36: assume a filter may be out'],
  ['link12', 'bBtoA1', 'PLC02::TX_BW_ACTIVE_L12', 'RX02_BW_ACTIVE', 'BOOL', false, "A filter is in wash steps 2-9; P-101's planned rotation waits", 'true: defer the rotation'],
  ['link13', 'rAtoB1', 'TX_HB_L13', 'PLC03::RX01_HB', 'INT', 0, 'Heartbeat', null],
  ['link13', 'rAtoB2', 'TX_FLOW_LIMIT', 'PLC03::RX01_FLOW_LIMIT', 'REAL', 60, "PLC-01's effective limit (its fresh-or-fallback RX02_FLOW_LIMIT)", '36'],
  ['link13', 'bAtoB1', 'TX_INTAKE_RUN', 'PLC03::RX01_INTAKE_RUN', 'BOOL', true, 'An intake pump runs', 'true, with the level integrator held'],
  ['link13', 'rBtoA1', 'PLC03::TX_HB_L13', 'RX03_HB', 'INT', 0, 'Heartbeat', null],
  ['link13', 'rBtoA2', 'PLC03::TX_PROD_SP', 'RX03_PROD_SP', 'REAL', 'INIT_PROD_SP (source), INIT_FLOW_SP (receiver)', 'Production flow setpoint, m3/h', 'The last fresh value for 10 min, then 45 m3/h'],
  ['link13', 'rBtoA3', 'PLC03::TX_LT301', 'RX03_LT301', 'REAL', 75, 'Clear-well level, for clearing HW_HIGH', 'Not used: only RESET clears HW_HIGH'],
  ['link13', 'bBtoA1', 'PLC03::TX_DISINF_FAIL', 'RX03_DISINF_FAIL', 'BOOL', false, 'Disinfection has failed: works stop', 'The last fresh value'],
  ['link23', 'rAtoB1', 'PLC02::TX_HB_L23', 'PLC03::RX02_HB', 'INT', 0, 'Heartbeat', null],
  ['link23', 'bAtoB1', 'PLC02::TX_BW_REQ', 'PLC03::RX02_BW_REQ', 'BOOL', false, 'A wash waits for the permit (HMI and dataset)', 'false'],
  ['link23', 'bAtoB2', 'PLC02::TX_BW_ACTIVE_L23', 'PLC03::RX02_BW_ACTIVE', 'BOOL', false, "A filter is in steps 2-9; P-501's planned rotation waits", 'true: defer the rotation'],
  ['link23', 'rBtoA1', 'PLC03::TX_HB_L23', 'PLC02::RX03_HB', 'INT', 0, 'Heartbeat', null],
  ['link23', 'bBtoA1', 'PLC03::TX_BW_PERMIT', 'PLC02::RX03_BW_PERMIT', 'BOOL', false, 'Normal backwash permit (§3.6)', 'false: no new wash starts. A wash already past step 3 completes; LSLL301_HW protects P-203.'],
  ['link23', 'bBtoA2', 'PLC03::TX_BW_PERMIT_URGENT', 'PLC02::RX03_BW_PERMIT_URGENT', 'BOOL', false, 'Urgent backwash permit (§3.6)', 'false'],
]

/** The controller a full tag name belongs to: 'PLC02::X' → 'PLC02', a bare name → 'PLC01'. */
const wwPlcOf = (name) => (name.includes('::') ? name.split('::')[0] : 'PLC01')
/** A full tag name without its controller prefix. */
const wwBareOf = (name) => (name.includes('::') ? name.split('::')[1] : name)

// ---- the tags, PLC by PLC --------------------------------------------------------------------------------------------

for (const plc of ['PLC01', 'PLC02', 'PLC03']) {
  for (const [bare, desc, min, max, unit, io] of WW_AI[plc]) wwAdd(plc, bare, 'AI', 'REAL', { min, max, unit, io, desc })
  for (const [bare] of WW_AI[plc]) wwAdd(plc, `${bare}_Q`, 'QUALITY', 'BOOL', { desc: `${bare} quality: true while the signal is good` })
  for (const [bare, desc, io] of WW_DI[plc]) wwAdd(plc, bare, 'DI', 'BOOL', { io, desc })
  for (const [bare, type, desc, io] of WW_COMMANDS[plc]) {
    wwAdd(plc, bare, type === 'BOOL' ? 'DO' : 'AO', type, { io, desc, ...(type === 'REAL' ? { min: 0, max: 100, unit: '%' } : {}) })
  }
  for (const [bare, kind, type, def, unit, desc, io] of WW_INPUTS[plc]) wwAdd(plc, bare, kind, type, { default: def, unit, desc, io })
  for (const [bare, type, unit, desc] of WW_STATUS[plc]) wwAdd(plc, bare, 'STATUS', type, { unit, desc })
  // the link ends: each TX and each RX once (§8.1: one channel per TX tag)
  for (const [part, , from, , type, , meaning] of WW_LINKS) {
    if (wwPlcOf(from) !== plc) continue
    const desc = wwBareOf(from).startsWith('TX_HB_') ? `Heartbeat on ${part}: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0` : `${meaning} (on ${part})`
    wwAdd(plc, wwBareOf(from), 'TX', type, { desc })
  }
  for (const [, , from, to, type, initial, meaning] of WW_LINKS) {
    if (wwPlcOf(to) !== plc) continue
    // a heartbeat arrives on a REAL channel; the receiver compares it as an integer (§8.1)
    wwAdd(plc, wwBareOf(to), 'RX', type === 'INT' ? 'REAL' : type, { desc: `From ${from}: ${meaning}`, default: typeof initial === 'string' ? null : initial })
  }
}

// ---- §7.8 the alarm table ------------------------------------------------------------------------------------------

const LATCHED_FAULT = { delayS: 2, deadband: 'good signal and RESET', latch: true }
const SIGNAL_FAULTS = {
  PLC01: ['LT101', 'FT101', 'AIT101', 'FT102', 'LT102'],
  PLC02: ['LT201A', 'LT201B', 'DPT202A', 'DPT202B', 'AIT203A', 'AIT203B', 'FT204', 'PT205', 'PT206'],
  PLC03: ['LT301', 'FT301', 'AIT401', 'AIT402', 'AIT403', 'LT401', 'PT501', 'FT502'],
}
// machines with condition channels, their condition alarms (§7.7 limits and delays) and their PLC
const CONDITION = {
  P101A: { plc: 'PLC01', vib: [4.0, 60], hf: [1.0, 60], tbrg: [85, 60] },
  P101B: { plc: 'PLC01', vib: [4.0, 60], hf: [1.0, 60], tbrg: [85, 60] },
  M103: { plc: 'PLC01', vib: [4.5, 60], gmf: [1.5, 300] },
  P203: { plc: 'PLC02', vib: [5.1, 10], hf: [1.0, 10], tbrg: [85, 10] },
  B204: { plc: 'PLC02', vib: [2.8, 10], hf: [1.0, 10], tbrg: [85, 10] },
  P501A: { plc: 'PLC03', vib: [4.0, 60], hf: [1.0, 60], tbrg: [85, 60] },
  P501B: { plc: 'PLC03', vib: [4.0, 60], hf: [1.0, 60], tbrg: [85, 60] },
}
const TRIP_LIMIT = { P101A: 6.6, P101B: 6.6, M103: null, P203: 8.5, B204: 4.5, P501A: 6.6, P501B: 6.6, P401A: null, P401B: null }
const TRIPPED = { PLC01: ['P101A', 'P101B', 'M103', 'P102'], PLC02: ['P203', 'B204'], PLC03: ['P401A', 'P401B', 'P501A', 'P501B'] }
const PAIRS = { PLC01: ['P101'], PLC03: ['P401', 'P501'] }
// the no-flow trip (C-01-3, C-03-6) and the §7.1 process no-flow exist only for the centrifugal pairs; a metering pump
// fails by its run feedback (ALM_P401x_TRIP)
const NOFLOW_PAIRS = { PLC01: ['P101'], PLC03: ['P501'] }
const LINK_ALARMS = { PLC01: ['12', '13'], PLC02: ['12', '23'], PLC03: ['13', '23'] }

for (const plc of ['PLC01', 'PLC02', 'PLC03']) {
  for (const t of SIGNAL_FAULTS[plc]) {
    wwAlarm(plc, `ALM_${t}_FAULT`, { condition: `${t}_Q false, or more than 2 % outside the span`, ...LATCHED_FAULT, action: 'Per the loop: hold last good / fallback (§7.2-§7.4)' })
  }
  for (const [m, c] of Object.entries(CONDITION)) {
    if (c.plc !== plc) continue
    const channels = ['CUR', 'VIB_VEL', ...(c.hf ? ['VIB_HF'] : []), ...(c.gmf ? ['VIB_GMF'] : []), ...(c.tbrg ? ['TBRG'] : [])]
    wwAlarm(plc, `ALM_${m}_CM_FAULT`, { condition: `Any of ${channels.map((s) => `${m}_${s}`).join(', ')} bad (over-range test inhibited for 5 s after the run command rises on DOL motors)`, ...LATCHED_FAULT, action: 'None: it never trips the machine' })
    const cond = (signal, [limit, delay], unit, alarm) =>
      wwAlarm(plc, `ALM_${m}_${alarm}`, { condition: `${m}_${signal} > ${limit} ${unit} while running, after the 30 s start inhibit`, delayS: delay, deadband: '10 % below the limit, or the machine stopped', latch: false, action: `Sets ${m}_CM_HOLD` })
    cond('VIB_VEL', c.vib, 'mm/s', 'VIB_HI')
    if (c.hf) cond('VIB_HF', c.hf, 'g', 'HF_HI')
    if (c.tbrg) cond('TBRG', c.tbrg, '°C', 'TBRG_HI')
    if (c.gmf) cond('VIB_GMF', c.gmf, 'mm/s', 'GMF_HI')
  }
  for (const m of TRIPPED[plc]) {
    // only the VFD machines have a drive fault relay (§6.3)
    const hasFlt = ['P101A', 'P101B', 'M103', 'P501A', 'P501B'].includes(m)
    const causes = [`${hasFlt ? `${m}_FLT or ` : ''}command/feedback discrepancy 5 s`]
    if (TRIP_LIMIT[m]) causes.push(`${m}_VIB_VEL > ${TRIP_LIMIT[m]} mm/s for 10 s`, `${m}_TBRG >= 95 °C for 10 s`)
    if (m.startsWith('P101') || m.startsWith('P501')) causes.push('no-flow (C-01-3, C-03-6)')
    if (m.startsWith('P401') || m === 'P102') causes.push('run feedback lost 5 s')
    wwAlarm(plc, `ALM_${m}_TRIP`, { condition: causes.join('; '), delayS: 0, deadband: 'RESET', latch: true, action: 'Stop; changeover (pairs); sets CM_HOLD if the cause was a condition trip' })
  }
  for (const pair of PAIRS[plc] ?? []) {
    wwAlarm(plc, `ALM_${pair}_CHANGEOVER`, { condition: 'A changeover on fault', delayS: 0, deadband: 'after 60 s', latch: false, action: 'none' })
    const bothAction = { P101: 'Works stop', P401: 'C-03-9 (TX_DISINF_FAIL)', P501: 'None left to run' }[pair]
    wwAlarm(plc, `ALM_${pair}_BOTH_FAILED`, { condition: 'Duty fault with no standby available', delayS: 0, deadband: 'RESET', latch: true, action: bothAction })
  }
  for (const pair of NOFLOW_PAIRS[plc] ?? []) {
    wwAlarm(plc, `ALM_${pair}_NOFLOW`, { condition: pair === 'P101' ? 'The duty has run >= 20 s at >= 80 % and FT101 < 20 % of the model flow for 10 s (C-01-3)' : 'The duty has run >= 20 s and FT502 < 5 m3/h for 60 s (C-03-6)', delayS: pair === 'P101' ? 10 : 60, deadband: 'RESET', latch: true, action: 'Duty trip and changeover' })
    wwAlarm(plc, `ALM_${pair}_LOWFLOW`, { condition: 'The process no-flow of §7.1: the new duty also shows no-flow within 10 min of a no-flow changeover', delayS: 0, deadband: 'RESET', latch: true, action: pair === 'P101' ? 'Intake stops (works stop) until RESET' : 'Duty holds at minimum speed' })
  }
  for (const nm of LINK_ALARMS[plc]) {
    wwAlarm(plc, `ALM_LINK${nm}`, { condition: `Link ${nm} stale (§8.3)`, delayS: 5, deadband: '3 s fresh', latch: false, action: 'Fallbacks of §8.2' })
  }
}

// PLC-01
const P1 = 'PLC01'
wwAlarm(P1, 'ALM_LT101_LL', { condition: 'LT101 < 25 %', delayS: 60, deadband: '> 27 %', latch: false, action: 'Intake stop by C-01-2' })
wwAlarm(P1, 'ALM_LT101_HH', { condition: 'LT101 > 90 %, or LSHH101', delayS: 10, deadband: '< 88 % and LSHH101 clear, then RESET', latch: true, action: 'Close XV-101 (C-01-1)' })
wwAlarm(P1, 'ALM_AIT101_HH', { condition: 'AIT101 > 30 NTU', delayS: 600, deadband: '< 25 NTU for 600 s', latch: false, action: 'Intake stop' })
wwAlarm(P1, 'ALM_P102_DOSE_LO', { condition: 'FT102 < 80 % of expected (stroke x 5.0 L/h), P-102 running', delayS: 300, deadband: '> 85 % for 60 s', latch: false, action: 'none' })
wwAlarm(P1, 'ALM_COAG_FAIL', { condition: 'FT102 < 50 % for 15 min; or LT102 < 5 %; or ALM_P102_TRIP', delayS: 0, deadband: 'RESET with the cause gone', latch: true, action: 'Works stop' })
wwAlarm(P1, 'ALM_LT102_LO', { condition: 'LT102 < 15 %', delayS: 60, deadband: '> 17 %', latch: false, action: 'none' })
wwAlarm(P1, 'ALM_CW_HH_HW', { condition: 'LSHH301_HW', delayS: 2, deadband: 'RESET, or RX03_LT301 fresh and below 90 % (C-01-2a)', latch: true, action: 'Intake stop (HW_HIGH)' })

// PLC-02
const P2 = 'PLC02'
for (const x of ['A', 'B']) {
  wwAlarm(P2, `ALM_DPT202${x}_HI`, { condition: `DPT202${x} over the 0.19 bar trigger while the request is held (steps 1-2)`, delayS: 14400, deadband: 'step >= 3, or below 0.18 bar', latch: false, action: 'none' })
  wwAlarm(P2, `ALM_LT201${x}_HH`, { condition: `LT201${x} > 91 % (+7.42)`, delayS: 10, deadband: '< 89 %', latch: false, action: 'none (the limiter has acted from 88 %)' })
  wwAlarm(P2, `ALM_AIT203${x}_HI`, { condition: `AIT203${x} > 0.5 NTU, in service (step 0 or 1)`, delayS: 60, deadband: '< 0.45 NTU', latch: false, action: 'A request after 5 min (trigger)' })
}
for (const x of ['A', 'B']) {
  for (const v of FILTER_VALVES) {
    wwAlarm(P2, `ALM_XV${v}${x}_FAIL`, { condition: `XV-${v}${x}: commanded open with ZSC still made, or commanded shut with ZSC not made`, delayS: v === '212' ? 40 : 15, deadband: 'RESET', latch: true, action: 'Step 10 (in steps 2-9)' })
  }
}
for (const x of ['A', 'B']) wwAlarm(P2, `ALM_F201${x}_DRAIN`, { condition: 'Step 3 not done in 480 s', delayS: 0, deadband: 'RESET', latch: true, action: 'Step 10' })
wwAlarm(P2, 'ALM_BW_FLOW_LO', { condition: 'FT204 < 70 m3/h, from 45 s after the XV212 command', delayS: 30, deadband: 'RESET', latch: true, action: 'Step 10' })
wwAlarm(P2, 'ALM_B204_INLET_LO', { condition: 'PT206 < -35 mbar while running, after the start inhibit', delayS: 10, deadband: '> -30 mbar or stopped', latch: false, action: 'none' })
wwAlarm(P2, 'ALM_FILTERS_OUT', { condition: 'BASE = 0', delayS: 0, deadband: 'BASE > 0', latch: false, action: 'Intake stop (limit 0)' })
wwAlarm(P2, 'ALM_BW_HELD', { condition: 'A request held in steps 1-2 longer than BW_HELD_H', delayS: 0, deadband: 'step >= 3', latch: false, action: 'none' })
for (const x of ['A', 'B']) wwAlarm(P2, `ALM_BW_ABORT_${x}`, { condition: `F-201${x} in step 10`, delayS: 0, deadband: 'leaves step 10', latch: false, action: 'none' })

// PLC-03
const P3 = 'PLC03'
wwAlarm(P3, 'ALM_LT301_HI', { condition: 'LT301 > 90 %', delayS: 60, deadband: '< 88 %', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_LT301_HH', { condition: 'LSHH301', delayS: 2, deadband: 'switch clear and RESET', latch: true, action: 'none (PLC-01 stops the intake by the hardwired copy)' })
wwAlarm(P3, 'ALM_LT301_LO', { condition: 'LT301 < 30 %', delayS: 60, deadband: '> 32 %', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_CT_LOW', { condition: 'LT301 < 25 %', delayS: 60, deadband: '> 27 %', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_LT301_LL_SW', { condition: 'LSLL301', delayS: 1, deadband: 'switch clear and RESET', latch: true, action: 'Stop the high-lift pumps' })
wwAlarm(P3, 'ALM_AIT401_LO', { condition: 'AIT401 < 0.8 mg/L', delayS: 60, deadband: '> 0.9 mg/L', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_AIT401_HI', { condition: 'AIT401 > 4.5 mg/L', delayS: 60, deadband: '< 4.4 mg/L', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_AIT402_LO', { condition: 'AIT402 < 0.5 mg/L', delayS: 300, deadband: '> 0.6 mg/L', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_AIT402_HI', { condition: 'AIT402 > 4.0 mg/L', delayS: 60, deadband: '< 3.8 mg/L', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_AIT403_LO', { condition: 'AIT403 < 6.5 pH', delayS: 60, deadband: '> 6.6', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_AIT403_HI', { condition: 'AIT403 > 8.5 pH', delayS: 60, deadband: '< 8.4', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_LT401_LO', { condition: 'LT401 < 15 %', delayS: 60, deadband: '> 17 %', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_PT501_LO', { condition: 'PT501 < 3.5 bar', delayS: 30, deadband: '> 3.7 bar', latch: false, action: 'none' })
wwAlarm(P3, 'ALM_PT501_HI', { condition: 'PT501 > 5.0 bar', delayS: 15, deadband: '< 4.8 bar', latch: false, action: 'Alarm only (C15)' })
wwAlarm(P3, 'ALM_DISINFECTION_LOST', { condition: 'AIT402 < 0.3 mg/L (good signal) while TX_DISINF_FAIL (C-03-9)', delayS: 300, deadband: 'RESET with a P-401 available', latch: true, action: 'Stop the high-lift pumps' })

for (const plc of ['PLC01', 'PLC02', 'PLC03']) wwAdd(plc, 'ALM_ANY', 'STATUS', 'BOOL', { desc: `OR of every ALM_ output of ${plc}` })

// ---- §5 SIM_ inputs (bare, physics only) ---------------------------------------------------------------------------

const WEAR_MODES = ['P101A_BEARING', 'P101B_BEARING', 'P203_BEARING', 'P501A_BEARING', 'P501B_BEARING', 'B204_BEARING', 'M103_GEARBOX', 'P102_DIAPHRAGM', 'P401A_DIAPHRAGM', 'P401B_DIAPHRAGM', 'F201A_FOULING', 'F201B_FOULING', 'B204_FILTER']
const HEALTH_MACHINES = ['P101A', 'P101B', 'P203', 'P501A', 'P501B', 'B204', 'M103', 'P102', 'P401A', 'P401B', 'F201A', 'F201B']
const TRIP_MOTORS = ['P101A', 'P101B', 'P203', 'B204', 'M103', 'P102', 'P401A', 'P401B', 'P501A', 'P501B']
const STUCK_VALVES = ['XV101', ...['A', 'B'].flatMap((x) => FILTER_VALVES.map((v) => `XV${v}${x}`))]

const sim = (bare, f) => wwAdd(null, bare, 'SIM', 'REAL', { default: 0, ...f })
sim('SIM_RAW_TURBIDITY', { unit: 'NTU', desc: 'Raw turbidity (0 = use the param)' })
sim('SIM_WATER_TEMP', { unit: '°C', desc: 'Water temperature (0 = use the param)' })
sim('SIM_DEMAND_SCALE', { min: 0, max: 2, desc: 'Scales D(t) (0 = 1). Read live; its value at step 0 also sets the start state' })
sim('SIM_SEED', { desc: 'Noise realisation (0 = the seed param). Read on step 0' })
sim('SIM_T101_0', { unit: '%', desc: 'T-101 start level (0 = 60 %). Read on step 0' })
sim('SIM_T301_0', { unit: '%', desc: 'Clear-well start level (0 = 75 %). Read on step 0' })
sim('SIM_DEPOSIT_A0', { desc: 'F-201A start deposit as a fraction of sigma_T (0 = 0.25). Read on step 0' })
sim('SIM_DEPOSIT_B0', { desc: 'F-201B start deposit as a fraction of sigma_T (0 = 0.65). Read on step 0' })
for (const m of WEAR_MODES) {
  sim(`SIM_${m}`, { min: 0, max: 1, desc: `Wear enable of ${m} (equipmentFault step)` })
  sim(`SIM_${m}_LIFE_H`, { unit: 'h', desc: `${m}: running hours from onset to w = 1 (0 = default). Read on step 0` })
  sim(`SIM_${m}_ONSET_H`, { unit: 'h', desc: `${m}: healthy running hours after the enable before wear starts. Read on step 0` })
  sim(`SIM_${m}_SHAPE`, { min: 0, max: 2, desc: `${m}: 0 linear, 1 exponential, 2 linear with seeded jumps. Read on step 0` })
  sim(`SIM_${m}_W0`, { min: 0, max: 0.95, desc: `${m}: wear at step 0. Read on step 0` })
}
for (const m of HEALTH_MACHINES) sim(`SIM_${m}_MAINT`, { min: 0, max: 1, desc: `${m} maintenance window (equipmentFault step with until): every wear of it is 0 at the end` })
for (const m of TRIP_MOTORS) sim(`SIM_${m}_TRIP`, { min: 0, max: 1, desc: `${m} drive or overload trip (equipmentFault step)` })
for (const v of STUCK_VALVES) sim(`SIM_${v}_STUCK`, { min: 0, max: 1, desc: `${v} stays where it is; its limit switch reports the true position` })

// ---- §6.6 TRUTH_ tags (bare, part → dataset) -----------------------------------------------------------------------

const truth = (bare, type, unit, desc) => wwAdd(null, bare, 'TRUTH', type, { unit, desc })
const TRUTH_REAL = [
  ...['TRUTH_RAW_IN', 'TRUTH_FT101', 'TRUTH_FLOC_OUT', 'TRUTH_F201A_OUT', 'TRUTH_F201B_OUT', 'TRUTH_F201A_TO_WASTE', 'TRUTH_F201B_TO_WASTE', 'TRUTH_F201A_WASHWATER', 'TRUTH_F201B_WASHWATER', 'TRUTH_P203_FLOW', 'TRUTH_FT301', 'TRUTH_DEMAND', 'TRUTH_FT502'].map((t) => [t, 'm3/h', 'True flow']),
  ['TRUTH_P102_DELIVERY', 'L/h', 'True coagulant delivery'],
  ['TRUTH_P401_DELIVERY', 'L/h', 'True hypochlorite delivery'],
  ...['TRUTH_T101_VOLUME', 'TRUTH_T103_VOLUME', 'TRUTH_F201A_VOLUME', 'TRUTH_F201B_VOLUME'].map((t) => [t, 'm3', 'True stored volume']),
  ['TRUTH_T301_VOLUME', 'm3', 'True stored volume of the clear-well, its sump included'],
  ['TRUTH_T102_VOLUME', 'L', 'True stored volume'],
  ['TRUTH_T401_VOLUME', 'L', 'True stored volume'],
  ...['TRUTH_T101_OVERFLOW', 'TRUTH_T103_OVERFLOW', 'TRUTH_F201A_OVERFLOW', 'TRUTH_F201B_OVERFLOW', 'TRUTH_T301_OVERFLOW'].map((t) => [t, 'm3/h', 'Overflow to the works drain']),
  ['TRUTH_RAW_NTU', 'NTU', 'True raw turbidity'],
  ['TRUTH_COAG_DOSE', 'mg/L', 'Delivered alum dose'],
  ['TRUTH_COAG_EFF', '0-1', 'Coagulation efficiency'],
  ['TRUTH_FLOC_G', '1/s', 'Flocculator velocity gradient G'],
  ['TRUTH_FLOC_GT', '-', 'Flocculator Gt'],
  ['TRUTH_F201A_NTU', 'NTU', 'True F-201A effluent turbidity'],
  ['TRUTH_F201B_NTU', 'NTU', 'True F-201B effluent turbidity'],
  ['TRUTH_CL_INLET', 'mg/L', 'True free chlorine, clear-well inlet'],
  ['TRUTH_CL_FINAL', 'mg/L', 'True free chlorine, final water'],
  ['TRUTH_PH_FINAL', 'pH', 'True final water pH'],
  ['TRUTH_CT', 'mg·min/L', 'CT on the US EPA peak-hourly basis (§3.6)'],
  ['TRUTH_CT_INST', 'mg·min/L', 'CT on the instantaneous outflow (information only)'],
  ['TRUTH_WATER_TEMP', '°C', 'True water temperature'],
  ['TRUTH_F201A_SIGMA', 'g/m2', 'F-201A deposit'],
  ['TRUTH_F201B_SIGMA', 'g/m2', 'F-201B deposit'],
  ['TRUTH_F201A_SIGMA_IRR', 'g/m2', 'F-201A irrecoverable deposit'],
  ['TRUTH_F201B_SIGMA_IRR', 'g/m2', 'F-201B irrecoverable deposit'],
  ...['P101A', 'P101B', 'P203', 'P501A', 'P501B'].flatMap((m) => [
    [`TRUTH_${m}_CAVITATION`, '0-1', `${m} cavitation intensity`],
    [`TRUTH_${m}_AIR`, '0-1', `${m} air entrainment fraction`],
  ]),
  ['TRUTH_B204_AIRFLOW', 'Nm3/h', 'B-204 delivered air mass flow'],
  ['TRUTH_M103_GEAR_EFF', '0-1', 'M-103 gearbox efficiency'],
  ...WEAR_MODES.map((m) => [`TRUTH_${m}`, '0-1', `True wear of ${m}`]),
]
for (const [bare, unit, desc] of TRUTH_REAL) truth(bare, 'REAL', unit, desc)
for (const m of HEALTH_MACHINES) {
  truth(`TRUTH_${m}_HEALTH`, 'INT', null, `${m} health: 0 healthy, 1 degrading, 2 warning, 3 failed, 4 maintenance`)
  truth(`TRUTH_${m}_RUL_H`, 'REAL', 'h', `${m} running hours left to w = 1 (-1 while no wear process is active)`)
  truth(`TRUTH_${m}_RUNH`, 'REAL', 'h', `${m} running hours since the last maintenance (in service for a filter)`)
  truth(`TRUTH_${m}_REPLACED`, 'BOOL', null, `${m}: true for the first second after a maintenance window ends`)
}

// ---- write -----------------------------------------------------------------------------------------------------------

const names = new Set()
for (const t of wwTags) {
  if (names.has(t.name)) throw new Error(`duplicate tag ${t.name}`)
  names.add(t.name)
}
const links = WW_LINKS.map(([part, channel, from, to, type, initial, meaning, stale]) => ({ part, channel, from, to, type, initial, stale, meaning }))
const out = JSON.stringify({ version: WW_CONTRACT_VERSION, tags: wwTags, links, alarms: wwAlarms }, null, 2) + '\n'
if (process.argv.includes('--check')) {
  const now = readFileSync(WW_TAGS_PATH, 'utf8')
  if (now !== out) {
    console.error('✗ wwTags.json differs from what scripts/wtp/make-ww-tags.mjs writes')
    process.exit(1)
  }
  console.log(`✓ wwTags.json is current (${wwTags.length} tags, ${links.length} link channels, ${wwAlarms.length} alarms)`)
} else {
  writeFileSync(WW_TAGS_PATH, out)
  console.log(`wrote ${WW_TAGS_PATH}: ${wwTags.length} tags, ${links.length} link channels, ${wwAlarms.length} alarms`)
}
