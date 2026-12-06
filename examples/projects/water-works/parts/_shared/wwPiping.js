// WTP-3 water treatment works: every process line of ww.plant, drawn nozzle to nozzle as a pipefitter would install
// it (docs/wtp3/contract.md §3, §9, §11.4; the line list, the overflow routes and the inline-item table are in
// docs/wtp3/piping.md). Owned by the piping and instruments agent (W4).
//
// Sizes come from the contract's flows (docs/wtp3/piping.md, "Sizing"): pumped water at about 1-2.2 m/s, suctions
// at about 1 m/s or less, gravity lines and overflows larger, the air main at about 7 m/s. Pipes are EN 10220 steel
// (series 1 outside diameters), stainless for the scour air, PVC-U (ISO 1452, d20 and d25) for the chemicals. Flanges
// are EN 1092-1 PN16 type 11 weld-neck with their real outside diameters, bolt circles, bolt counts and sizes; every
// joint has its gasket, studs and nuts. Elbows are long-radius (1.5 D, EN 10253-2 type 3D), reducers are EN 10253-2
// (ASME B16.9 lengths), eccentric with the flat side up on every pump suction. Valve lay lengths are EN 558.
//
// Routing (contract §9): orthogonal, clear of the walkways (no pipe below +2.2 m over one, +5.8 m on the roof
// walkway), of the wall columns and of the doors in wwLayout.js. Unfiltered water (filter overflows, washwater,
// filter-to-waste, the flocculator's overflow) never passes through the clear-well's roof: it falls down the
// clear-well's back wall to the works drain channel behind it.
//
// The nozzles come from wwLayout.js's WW_NOZZLES. Where the layout on this branch does not hold one yet, wwNozzle()
// falls back to WW_PROVISIONAL_NOZZLES below, a copy of the visuals workstream's (W3's) published nozzles, so a nozzle
// W3 publishes takes effect with no edit here.
//
// Who draws what at the equipment (docs/wtp3/layout.md): W3 draws the vessel stubs, the pumps' own flanges, the
// actuated valves (XV-101 and XV-210 ... 215, body, actuator and indicator, WW_VALVES) and MX-102. This file draws every
// flange bolted to a nozzle, the two flanges each wafer valve is clamped between with the long studs, and the pipe.
//
// WTP-B's wtpPiping.js keeps its drawing helpers private inside its closure and sizes only to DN100, so nothing in it
// can be imported under contract §11.3; the helpers below are adapted from it (docs/wtp3/piping.md, "Reuse").
// Flanges, gaskets, studs, nuts, weld beads, U-bolts and the supports' standard pieces are instanced templates; the
// pipe itself is merged per material.

import { WW_CLEARANCE, WW_DOORS, WW_EQUIPMENT, WW_HALL, WW_NOZZLES, WW_WALL_COLUMNS } from './wwLayout.js'

/**
 * The nozzles piping needs that this branch's WW_NOZZLES does not hold: W3's published values (branch ww-w3-visuals,
 * wwLayout.js), copied unchanged, except the three marked "W4 request" (docs/wtp3/requests/W4.md, R1 and R2), whose
 * published positions leave the pipework no route. Each is `{ at, dir, dn }`: `at` the flange face (gasket plane),
 * `dir` the outward unit vector, `dn` the nominal bore of the flange. A WW_NOZZLES entry of the same name wins.
 * Example: wwNozzle('P203_SUCTION') is this table's entry until the layout holds one.
 */
export const WW_PROVISIONAL_NOZZLES = {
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
export const WW_REQUESTED_NOZZLES = ['F201A_DRAIN', 'F201B_DRAIN', 'FTW_WEIR_BOX_IN']

/**
 * The wafer face-to-face lengths of the actuated valves, EN 558 series 20, as W3's WW_VALVES uses them, by DN.
 * Example: WW_WAFER_LEN[150] is 0.056.
 */
export const WW_WAFER_LEN = { 100: 0.052, 150: 0.056, 200: 0.06, 250: 0.068 }

/**
 * An actuated valve's body as W3 places it (wwLayout.js WW_VALVES): a filter valve bolted to its filter's nozzle, its
 * body on the far side of the nozzle's face; XV-101 in the raw line. In: the tag without its dash ('XV212A').
 * Out: { at, dir, dn, len }. Example: wwValve('XV211A').at is F201A_OUTLET's face plus 0.028 m out.
 */
export function wwValve(tag) {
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
export function wwNozzle(name) {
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
export const WW_PIPE_DN = WW_PIPING.DN
/** Valve and inline-item lay lengths, face to face, by kind and DN (EN 558, ISO 13359). */
export const WW_PIPE_LAY = WW_PIPING.LAY
/** The materials the pipework draws in; wwInstruments.js ships them in WW_INSTRUMENT_MATERIALS (manifest `materials`). */
export const WW_PIPING_MATERIALS = WW_PIPING.MATERIALS
/** A flange's thickness by DN. Example: wwFlangeT(150) is 0.022. */
export const wwFlangeT = WW_PIPING.flangeT
/** How far a flat-side-up eccentric reducer lifts its small end. Example: wwEccentricRise(150, 100) is 0.027. */
export const wwEccentricRise = WW_PIPING.eccentricRise
/** The pipework as data (runs, joints, items, supports, markers, anchors). Example: wwPipingPlan().anchors.FT301. */
export const wwPipingPlan = WW_PIPING.plan
/** A run's straight legs and elbows. Example: wwPipeLegs(run.pts, WW_PIPE_DN[run.dn].elbowR). */
export const wwPipeLegs = WW_PIPING.legs
/** The unit direction of a run's leg through a point, or null. */
export const wwPipeLegThrough = WW_PIPING.legThrough

/**
 * The pipework's rig links: the line markers' label plates (the bands are drawn in the geometry).
 * In: nothing. Out: { links }.
 * Example: rig() { return { links: [..., ...wwPipingRig().links], ... } } in ww.plant/part.js.
 */
export function wwPipingRig() {
  return { links: WW_PIPING.links() }
}

/**
 * The pipework's drawn meshes.
 * In: g, the part SDK's geometry builder. Out: the meshes, an array.
 * Example: geometry(g) { return [..., ...wwPipingGeometry(g)] } in ww.plant/part.js.
 */
export function wwPipingGeometry(g) {
  return WW_PIPING.geometry(g)
}

/** The layout facts the routing keeps clear of (§9): walkways, wall columns, doors, the hall. For the tests. */
export const WW_PIPING_CLEARANCES = { hall: WW_HALL, columns: WW_WALL_COLUMNS, doors: WW_DOORS, walkways: WW_CLEARANCE }
