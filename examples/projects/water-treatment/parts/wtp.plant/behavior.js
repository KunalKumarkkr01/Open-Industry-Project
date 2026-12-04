// WTP-B water treatment plant: the one part that owns the plant's coupled physics and all of its visuals
// (docs/wtp/contract.md). It reads the PLC's command tags and the SIM_ degradation tags, steps the physics in
// ../_shared/wtpPhysics.js, and writes what each transmitter reports. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.plant` writes
// manifest.json and behavior.js beside it.
//
// Layout, part-local metres, +X downstream: T-101 raw tank, P-101 intake pump, F-201 sand filter with P-202 (the
// backwash pump) in front of it, T-301 treated tank, and the dosing skid (T-302 and P-302) behind T-301. Each tank's
// water is a column on a prismatic joint whose top is the true level; each pump's impeller turns on a revolute
// joint at its true speed.

// ---- from ../_shared/wtpPhysics.js ----
const WTP = {
  // T-101 raw tank: a vertical cylinder
  T101_AREA_M2: 1.0,
  T101_HEIGHT_M: 2.0,
  // T-301 treated tank
  T301_AREA_M2: 1.5,
  T301_HEIGHT_M: 2.0,
  // T-302 hypochlorite tank
  T302_VOLUME_L: 200,

  // raw inflow through XV-101 and the demand outflow from T-301: a mean in l/min with a slow daily swing. The demand
  // sets P-101's mean flow, so it is SKAB's normal flow (125.2 l/min).
  RAW_INFLOW_LPM: 180,
  RAW_INFLOW_SWING: 0.1,
  DEMAND_LPM: 125,
  DEMAND_SWING: 0.04,
  DAY_S: 86400,
  // seconds for a valve to stroke fully open or shut
  VALVE_STROKE_S: 4,
  // a limit switch reads true past this fraction of travel
  LIMIT_SWITCH_AT: 0.98,

  // P-101 curve: head = H0 * s^2 - KP * Q^2 (bar, Q in l/min, s the speed fraction), the affinity laws. At 0.9 speed
  // it meets the system at 125 l/min; at full speed about 140.
  P101_H0_BAR: 1.735,
  P101_KP: 4.0e-5,
  // the system it pumps into: static lift to T-301 plus pipe friction, and the filter on top
  SYS_STATIC_BAR: 0.2,
  SYS_K: 3.2e-5,
  // F-201 clean-bed resistance, and how much it grows with clogging: K = K0 * (1 + GAIN * clog)
  FILTER_K0: 9.0e-6,
  FILTER_CLOG_GAIN: 4,
  // XV-201 adds K_V * (1 / pos^2 - 1) as it closes
  XV201_K: 2.0e-6,
  // the VFD ramps the pump speed at this many fractions per second
  VFD_RAMP_PER_S: 1.0,
  // bar of suction pressure per metre of tank level
  BAR_PER_M: 0.0981,
  // the speed at which the SKAB statistics are matched (the PI loop's usual output at the normal demand)
  S_NOM: 0.93,

  // NPSH, in metres of water. Available = ATM - VAPOUR + level - K_SUCT * Q^2. Required = A + B * Q^2.
  NPSH_ATM_M: 10.33,
  NPSH_VAPOUR_M: 0.24,
  NPSH_K_SUCT: 1.5e-4,
  NPSHR_A_M: 2.0,
  NPSHR_B: 3.0e-4,
  // cavitation starts when the margin falls below CAV_MARGIN_M and is full CAV_SPAN_M below that
  CAV_MARGIN_M: 0.3,
  CAV_SPAN_M: 0.3,
  // SKAB cavitation: flow collapses to about 20 % within about 40 s (FLOW_DROP 0.8, developing with TAU), vibration
  // rises about 6 % with bursts at the transitions, current dips about 4 %, pressure shows nothing it can resolve
  CAV_TAU_S: 10,
  CAV_FLOW_DROP: 0.8,
  CAV_VIB_RISE: 0.06,
  CAV_CURRENT_DIP: 0.04,
  CAV_BURST_PER_S: 2,
  CAV_BURST_G: 0.015,
  CAV_BURST_TAU_S: 1.0,

  // valve restriction (SKAB valve1/valve2): flow -5 % over about 60 s with flow std x2. stepPlant takes it as
  // sim.restriction (0..1); the contract names no SIM_ tag for it, so the part leaves it at 0.
  RESTRICT_FLOW_DROP: 0.05,
  RESTRICT_TAU_S: 20,
  RESTRICT_NOISE_GAIN: 1.0,

  // P-101 motor, fitted to SKAB's 2.40 A at 228.6 V: electrical = NOLOAD_W * s + hydraulic / WIRE_EFF
  MOTOR_NOLOAD_W: 300,
  MOTOR_WIRE_EFF: 0.35,
  MOTOR_VOLT_NOM: 228.6,
  MOTOR_PF: 0.82,
  // thermal first-order model: steady rise = R * losses, reached with time constant TAU. Losses are LOSS_FRACTION of
  // the electrical power, so the normal point sits at SKAB's 89.5 °C body temperature.
  MOTOR_LOSS_FRACTION: 0.2,
  MOTOR_R_K_PER_W: 0.4115,
  MOTOR_TAU_S: 3000,
  AMBIENT_C: 25,

  // vibration RMS (g). Each run draws its own healthy baseline at S_NOM in SKAB's run-to-run range; it scales with
  // (BASE_IDLE + (1 - BASE_IDLE) * s^2) relative to S_NOM.
  VIB_BASE_MIN_G: 0.212,
  VIB_BASE_MAX_G: 0.248,
  VIB_BASE_IDLE: 0.4,
  VIB_STOPPED_G: 0.01,
  // bearing wear (SKAB has none, so a textbook shape): vibration first, BEARING_G * wear^1.5 at S_NOM, beating
  // slowly; a current rise of a few % past CURRENT_ONSET; heat past HEAT_ONSET, so the body temperature comes last
  BEARING_G: 0.22,
  BEARING_MOD: 0.15,
  BEARING_MOD_HZ: 0.07,
  BEARING_CURRENT: 0.05,
  BEARING_CURRENT_ONSET: 0.3,
  BEARING_HEAT_W: 60,
  BEARING_HEAT_ONSET: 0.5,
  // imbalance (SKAB rotor imbalance): a plateau of about 3x baseline at S_NOM, scaling with speed^2, with a plateau
  // std of about 0.014 g; no other channel moves
  IMBALANCE_G: 0.6,
  IMBALANCE_NOISE_G: 0.014,

  // F-201 clogging: d(clog)/dt = RATE * (l/s filtered) * NTU * (1 + FOULING_GAIN * fouling). At 125 l/min of 5 NTU a
  // bed starting at 0.1 reaches the 0.6 bar backwash point (clog about 0.82) in about three hours.
  CLOG_RATE: 6.4e-6,
  FOULING_GAIN: 3,
  // backwash: clog decays with this time constant while P-202 runs and XV-201 is shut (120 s takes off ~98 %)
  BACKWASH_TAU_S: 30,
  BACKWASH_LPM: 150,
  BACKWASH_DP_K: 5.0e-6,
  // removal efficiency: EFF_CLEAN, losing BREAK_GAIN * (clog - BREAK_ONSET)^2 once clog passes the onset
  FILTER_EFF_CLEAN: 0.97,
  BREAK_ONSET: 0.8,
  BREAK_GAIN: 1.5,
  // after a backwash the bed ripens: RIPEN_PASS of the raw turbidity passes, decaying with RIPEN_TAU_S
  RIPEN_PASS: 0.15,
  RIPEN_TAU_S: 120,
  RAW_TURBIDITY_NTU: 5,

  // chlorine: hypochlorite strength (mg/L), P-302's flow at 100 % (l/min), decay in T-301 (1/s)
  HYPO_MG_PER_L: 10000,
  P302_MAX_LPM: 0.05,
  CL_DECAY_PER_S: 0.5 / 3600,
  // pH relaxes toward RAW + PER_CL * chlorine with this time constant
  PH_RAW: 7.2,
  PH_PER_CL: 0.15,
  PH_TAU_S: 600,
  // the analyser sample line lags the tank (s)
  ANALYSER_TAU_S: 30,

  // water temperature (SKAB thermocouple 28.5 °C), with a daily swing
  RAW_TEMP_C: 28.5,
  RAW_TEMP_SWING_C: 0.5,

  // PT101 reads gauge against a datum, as SKAB's pressure channel does: the discharge at the normal point reads
  // about 0.11 bar. It is quantised in SKAB's steps of about 0.328 bar.
  PT101_DATUM_BAR: 0.79,
  PT101_STEP_BAR: 0.328,

  // transmitter noise. White: one standard deviation per reading. Wander: a first-order (Ornstein-Uhlenbeck)
  // process with this std and time constant, for the channels SKAB shows wandering slowly (lag-1 autocorrelation
  // 0.93-0.9996 at 1 Hz).
  NOISE: { level: 0.05, pressure: 0.22, current: 0.47, volt: 10.9, dp: 0.003, ntu: 0.01, cl: 0.005, ph: 0.005 },
  WANDER: {
    flow: { sigma: 1.0, tau: 20 },
    vib: { sigma: 0.0045, tau: 14 },
    tmot: { sigma: 0.65, tau: 30 },
    temp: { sigma: 0.75, tau: 150 },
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
 * Hold x inside [lo, hi].
 * In: x, lo, hi. Out: the clamped number. Example: wtpClamp(1.2, 0, 1) is 1, a speed setpoint past 100 %.
 */
function wtpClamp(x, lo, hi) {
  return x < lo ? lo : x > hi ? hi : x
}

/**
 * One step of a slow random wander (an Ornstein-Uhlenbeck process) with a given std and time constant.
 * In: the wander now, { sigma, tau }, dt, rng. Out: the wander after dt. Its long-run std is sigma, and samples
 * tau apart correlate at about 0.37. Used for flow, vibration and temperature noise, which SKAB shows wandering.
 */
function wander(x, spec, dt, rng) {
  const a = Math.exp(-dt / spec.tau)
  return x * a + spec.sigma * Math.sqrt(1 - a * a) * gauss(rng)
}

/**
 * A slow daily swing about 1.
 * In: t (s), the period (s), the swing (fraction), a phase (rad). Out: 1 + swing * sin(2 pi t / period + phase).
 * Used for the raw inflow and the demand, so a day of running shows the normal process change.
 */
function dailyFactor(t, period, swing, phase) {
  if (!(period > 0)) return 1
  return 1 + swing * Math.sin((2 * Math.PI * t) / period + phase)
}

/**
 * Move a value toward a target at no more than rate * dt.
 * In: the value, the target, the rate per second, dt. Out: the new value. Used for valve strokes and the VFD ramp.
 */
function slew(value, target, rate, dt) {
  const step = rate * dt
  if (target > value) return Math.min(target, value + step)
  return Math.max(target, value - step)
}

/**
 * A first-order lag step.
 * In: the value now, the target, the time constant (s), dt. Out: the value after dt. Used for pH, the analysers,
 * and for faults that develop over tens of seconds.
 */
function lag(value, target, tau, dt) {
  return value + (target - value) * (1 - Math.exp(-dt / tau))
}

/**
 * F-201's flow resistance at a clogging level.
 * In: clog (0 clean, about 0.82 at the 0.6 bar backwash point at 125 l/min). Out: K in bar per (l/min)^2, so
 * dP = K * Q^2. Example: filterK(0.1) * 125^2 is about 0.2 bar across a nearly clean bed.
 */
function filterK(clog) {
  return WTP.FILTER_K0 * (1 + WTP.FILTER_CLOG_GAIN * Math.max(0, clog))
}

/**
 * P-101's operating point: where its affinity-law curve meets the system and filter resistance.
 * In: speed (fraction 0..1), suctionBar (the tank's static head at the pump), filterK, xv201 (outlet valve position
 * 0..1). Out: { flow (l/min), head (bar, the pump's rise), discharge (bar gauge at the pump) } before any loss to
 * cavitation or restriction. Example: at 0.9 speed, 1.2 m in T-101 and a nearly clean filter it gives 125 l/min.
 */
function pumpOperatingPoint(speed, suctionBar, fK, xv201) {
  const s = wtpClamp(speed, 0, 1.2)
  const pos = Math.max(xv201, 0.02)
  const kValve = WTP.XV201_K * (1 / (pos * pos) - 1)
  const kTotal = WTP.P101_KP + WTP.SYS_K + fK + kValve
  const drive = WTP.P101_H0_BAR * s * s - (WTP.SYS_STATIC_BAR - suctionBar)
  const flow = drive > 0 ? Math.sqrt(drive / kTotal) : 0
  const head = Math.max(0, WTP.P101_H0_BAR * s * s - WTP.P101_KP * flow * flow)
  return { flow, head, discharge: suctionBar + head }
}

/**
 * The net positive suction head margin, available minus required, in metres.
 * In: levelM (T-101's water depth over the pump suction), flow (l/min). Out: metres; below CAV_MARGIN_M it cavitates.
 * Example: at 135 l/min the margin is about the level less 0.11 m, so the pump cavitates below about 0.4 m.
 */
function npshMargin(levelM, flow) {
  const available = WTP.NPSH_ATM_M - WTP.NPSH_VAPOUR_M + Math.max(0, levelM) - WTP.NPSH_K_SUCT * flow * flow
  const required = WTP.NPSHR_A_M + WTP.NPSHR_B * flow * flow
  return available - required
}

/**
 * How hard the pump would cavitate at an NPSH margin, once developed.
 * In: margin (m). Out: 0 (none) to 1 (full). stepPlant lags it by CAV_TAU_S and uses it to cut the flow and drive
 * the vibration bursts.
 */
function cavitationIntensity(margin) {
  return wtpClamp((WTP.CAV_MARGIN_M - margin) / WTP.CAV_SPAN_M, 0, 1)
}

/**
 * P-101's motor electrical values from its load.
 * In: speed (fraction), running (contactor closed), flow (l/min), head (bar), bearing (0..1), cavitation (0..1).
 * Out: { voltage (V), current (A), lossW (W of heat in the motor body) }. The drive's output voltage is the line
 * voltage, as SKAB reports it. Example: at the normal point (0.9 speed, 125 l/min, 0.78 bar) it draws 2.4 A.
 */
function motorElectrical(speed, running, flow, head, bearing, cavitation) {
  if (!running || speed <= 0) return { voltage: 0, current: 0, lossW: 0 }
  const s = Math.max(speed, 0.05)
  const hydraulicW = (flow / 60000) * head * 1e5
  const electricalW = WTP.MOTOR_NOLOAD_W * s + hydraulicW / WTP.MOTOR_WIRE_EFF
  const voltage = WTP.MOTOR_VOLT_NOM
  const bearingRise = WTP.BEARING_CURRENT * wtpClamp((bearing - WTP.BEARING_CURRENT_ONSET) / (1 - WTP.BEARING_CURRENT_ONSET), 0, 1)
  const current = (electricalW / (Math.sqrt(3) * voltage * WTP.MOTOR_PF)) * (1 + bearingRise) * (1 - WTP.CAV_CURRENT_DIP * cavitation)
  const bearingHeat = WTP.BEARING_HEAT_W * s * wtpClamp((bearing - WTP.BEARING_HEAT_ONSET) / (1 - WTP.BEARING_HEAT_ONSET), 0, 1)
  const lossW = electricalW * WTP.MOTOR_LOSS_FRACTION + bearingHeat
  return { voltage, current, lossW }
}

/**
 * One step of the motor body's thermal first-order model.
 * In: the temperature now (°C), ambient (°C), the heat loss (W), dt (s). Out: the temperature after dt.
 * Steady state is ambient + MOTOR_R_K_PER_W * loss, reached with time constant MOTOR_TAU_S.
 */
function motorTempStep(temp, ambient, lossW, dt) {
  const target = ambient + WTP.MOTOR_R_K_PER_W * lossW
  return temp + (target - temp) * (1 - Math.exp(-dt / WTP.MOTOR_TAU_S))
}

/**
 * The motor body's steady temperature at the normal operating point.
 * In: nothing. Out: °C. The plant starts at it, since the pump has been running before the run starts.
 */
function normalMotorTemp() {
  const op = pumpOperatingPoint(WTP.S_NOM, 1.2 * WTP.BAR_PER_M, filterK(0.1), 1)
  const e = motorElectrical(WTP.S_NOM, true, op.flow, op.head, 0, 0)
  return WTP.AMBIENT_C + WTP.MOTOR_R_K_PER_W * e.lossW
}

/**
 * P-101's accelerometer RMS before noise.
 * In: speed (fraction), running, the run's healthy baseline at S_NOM (g), bearing and imbalance (0..1), cavitation
 * (0..1), burst (the cavitation burst level, g), t (s). Out: g RMS. Independent sources add as powers.
 * Example: healthy at S_NOM it is the baseline; imbalance 1 gives about 3x; bearing 0.8 about 0.28 g on 0.22.
 */
function vibrationRms(speed, running, baseline, bearing, imbalance, cavitation, burst, t) {
  if (!running) return WTP.VIB_STOPPED_G
  const s = wtpClamp(speed, 0, 1.2)
  const shape = (x) => WTP.VIB_BASE_IDLE + (1 - WTP.VIB_BASE_IDLE) * x * x
  const base = baseline * (shape(s) / shape(WTP.S_NOM)) * (1 + WTP.CAV_VIB_RISE * cavitation)
  const rel = s / WTP.S_NOM
  const bear = WTP.BEARING_G * Math.pow(Math.max(0, bearing), 1.5) * rel * (1 + WTP.BEARING_MOD * Math.sin(2 * Math.PI * WTP.BEARING_MOD_HZ * t))
  const imb = WTP.IMBALANCE_G * Math.max(0, imbalance) * rel * rel
  return Math.sqrt(base * base + bear * bear + imb * imb) + burst
}

/**
 * One step of F-201's clogging.
 * In: clog now, flow filtered (l/min), raw turbidity (NTU), fouling (0..1), backwashing (P-202 on, XV-201 shut), dt.
 * Out: the clog after dt. It grows with volume filtered times turbidity and decays during a backwash.
 * Example: at 125 l/min of 5 NTU water a bed at 0.1 reaches the 0.6 bar backwash point in about three hours.
 */
function clogStep(clog, flow, turbidity, fouling, backwashing, dt) {
  if (backwashing) return clog * Math.exp(-dt / WTP.BACKWASH_TAU_S)
  const rate = WTP.CLOG_RATE * (flow / 60) * Math.max(0, turbidity) * (1 + WTP.FOULING_GAIN * Math.max(0, fouling))
  return clog + rate * dt
}

/**
 * The filtered water's turbidity.
 * In: raw turbidity (NTU), clog, ripening (0..1, just after a backwash). Out: NTU after F-201.
 * Example: a clean bed passes 3 % of the raw turbidity; past BREAK_ONSET the clogged bed lets more through.
 */
function filteredTurbidity(raw, clog, ripening) {
  const loss = WTP.BREAK_GAIN * Math.pow(Math.max(0, clog - WTP.BREAK_ONSET), 2)
  const pass = wtpClamp(1 - WTP.FILTER_EFF_CLEAN + loss + WTP.RIPEN_PASS * ripening, 0, 1)
  return raw * pass
}

/**
 * One step of a tank's volume balance.
 * In: volume (L), inflow and outflow (l/min), the capacity (L), dt. Out: { volume, outflow } with the volume kept in
 * [0, capacity] and the outflow cut to what the tank held. Used for T-101, T-301 and T-302.
 */
function tankStep(volume, inflow, outflow, capacity, dt) {
  const available = volume / dt + inflow / 60
  const out = Math.min(outflow / 60, Math.max(0, available))
  const next = wtpClamp(volume + (inflow / 60 - out) * dt, 0, capacity)
  return { volume: next, outflow: out * 60 }
}

/**
 * One step of T-301's chlorine mass balance (a mixed tank).
 * In: mass (mg) in the tank, volume (L) after this step, dose (mg/min), outflow (l/min of treated water leaving), dt.
 * Out: the mass after dt. Dosing adds, first-order decay and the outflow at the tank's concentration remove.
 * Example: 125 l/min leaving at 1 mg/L plus decay in 1800 L needs about 160 mg/min, near 32 % of P-302.
 */
function chlorineStep(mass, volume, doseMgPerMin, outflow, dt) {
  const conc = volume > 1 ? mass / volume : 0
  const next = mass + (doseMgPerMin / 60 - WTP.CL_DECAY_PER_S * mass - conc * (outflow / 60)) * dt
  return Math.max(0, next)
}

/**
 * A fresh plant state.
 * In: init { t101Pct, t301Pct, t302Pct, chlorine (mg/L), clog } (missing fields take defaults), and rng, from which
 * the run draws its own healthy vibration baseline. Out: the state object stepPlant advances. The part makes one at
 * its first tick.
 */
function createPlantState(init, rng) {
  const o = init || {}
  const v101 = WTP.T101_AREA_M2 * WTP.T101_HEIGHT_M * 1000
  const v301 = WTP.T301_AREA_M2 * WTP.T301_HEIGHT_M * 1000
  const t301 = (v301 * wtpClamp(o.t301Pct ?? 60, 0, 100)) / 100
  const cl = o.chlorine ?? 1.0
  const draw = rng ? rng() : 0.5
  return {
    t: 0,
    v101: (v101 * wtpClamp(o.t101Pct ?? 60, 0, 100)) / 100,
    v301: t301,
    v302: (WTP.T302_VOLUME_L * wtpClamp(o.t302Pct ?? 80, 0, 100)) / 100,
    clMass: cl * t301,
    clSensed: cl,
    ph: WTP.PH_RAW + WTP.PH_PER_CL * cl,
    clog: o.clog ?? 0.1,
    ripen: 0,
    xv101: 0,
    xv201: 1,
    p101Speed: WTP.S_NOM,
    p202Speed: 0,
    tmot: normalMotorTemp(),
    vibBaseline: WTP.VIB_BASE_MIN_G + (WTP.VIB_BASE_MAX_G - WTP.VIB_BASE_MIN_G) * draw,
    cav: 0,
    restrict: 0,
    burst: 0,
    wasBackwashing: false,
    noise: { flow: 0, vib: 0, tmot: 0, temp: 0 },
    p101Angle: 0,
    p202Angle: 0,
    p302Angle: 0,
    // the true values of the last step, for the transmitters and the visuals
    out: null,
  }
}

/**
 * Advance the plant by dt.
 * In: the state, cmd { xv101, p101Run, p101SpeedPct, xv201, p202Run, p302Run, p302SpeedPct }, sim { bearing,
 * imbalance, fouling, p302Wear, rawTurbidity, restriction }, env { rawInflowLpm, demandLpm, dayS }, dt, rng.
 * Out: the true process values of this step (also kept on state.out): levels, flows, pressures, motor values,
 * vibration, filter values and water quality. The part calls this once per tick, then reports these values.
 */
function stepPlant(state, cmd, sim, env, dt, rng) {
  const t = state.t + dt
  state.t = t
  const day = env.dayS ?? WTP.DAY_S

  // valves stroke at a fixed rate toward their command
  state.xv101 = slew(state.xv101, cmd.xv101 ? 1 : 0, 1 / WTP.VALVE_STROKE_S, dt)
  state.xv201 = slew(state.xv201, cmd.xv201 ? 1 : 0, 1 / WTP.VALVE_STROKE_S, dt)

  // the VFDs ramp to their setpoints; the contactor (run command) gates them
  const p101Target = cmd.p101Run ? wtpClamp(cmd.p101SpeedPct / 100, 0, 1) : 0
  state.p101Speed = slew(state.p101Speed, p101Target, WTP.VFD_RAMP_PER_S, dt)
  state.p202Speed = slew(state.p202Speed, cmd.p202Run ? 1 : 0, WTP.VFD_RAMP_PER_S, dt)
  const p101On = !!cmd.p101Run && state.p101Speed > 0

  // T-101: suction head and the pump's operating point
  const cap101 = WTP.T101_AREA_M2 * WTP.T101_HEIGHT_M * 1000
  const level101M = state.v101 / (WTP.T101_AREA_M2 * 1000)
  const suction = level101M * WTP.BAR_PER_M
  const fK = filterK(state.clog)
  const op = p101On ? pumpOperatingPoint(state.p101Speed, suction, fK, state.xv201) : { flow: 0, head: 0, discharge: suction }
  const margin = npshMargin(level101M, op.flow)
  state.cav = lag(state.cav, p101On && op.flow > 0 ? cavitationIntensity(margin) : 0, WTP.CAV_TAU_S, dt)
  state.restrict = lag(state.restrict, wtpClamp(sim.restriction ?? 0, 0, 1), WTP.RESTRICT_TAU_S, dt)
  let flow = op.flow * (1 - WTP.CAV_FLOW_DROP * state.cav) * (1 - WTP.RESTRICT_FLOW_DROP * state.restrict)

  // cavitation bursts: random onsets while cavitation is developing or clearing, each decaying over a second
  state.burst *= Math.exp(-dt / WTP.CAV_BURST_TAU_S)
  const transition = 4 * state.cav * (1 - state.cav)
  if (transition > 0.05 && rng() < WTP.CAV_BURST_PER_S * transition * dt) state.burst += WTP.CAV_BURST_G * (1 + rng())

  // T-101 balance: raw inflow through XV-101, P-101's draw out
  const rawIn = (env.rawInflowLpm ?? WTP.RAW_INFLOW_LPM) * dailyFactor(t, day, WTP.RAW_INFLOW_SWING, 0) * state.xv101
  const s101 = tankStep(state.v101, rawIn, flow, cap101, dt)
  state.v101 = s101.volume
  flow = s101.outflow

  // F-201: clogging, backwash and the filtered turbidity
  const backwashing = state.p202Speed > 0.5 && state.xv201 < 0.1
  if (state.wasBackwashing && !backwashing) state.ripen = 1
  state.wasBackwashing = backwashing
  state.ripen *= Math.exp(-dt / WTP.RIPEN_TAU_S)
  const rawNtu = sim.rawTurbidity > 0 ? sim.rawTurbidity : WTP.RAW_TURBIDITY_NTU
  state.clog = clogStep(state.clog, flow, rawNtu, sim.fouling ?? 0, backwashing, dt)
  const turbidity = filteredTurbidity(rawNtu, state.clog, state.ripen)
  const filterDp = fK * flow * flow

  // T-301: filtered water in (only while XV-201 passes it), demand and backwash out
  const cap301 = WTP.T301_AREA_M2 * WTP.T301_HEIGHT_M * 1000
  const intoT301 = flow * Math.min(1, state.xv201 / 0.05)
  const demand = (env.demandLpm ?? WTP.DEMAND_LPM) * dailyFactor(t, day, WTP.DEMAND_SWING, 0)
  const backwashFlow = WTP.BACKWASH_LPM * state.p202Speed
  const s301 = tankStep(state.v301, intoT301, demand + backwashFlow, cap301, dt)
  const leaving = s301.outflow
  const bwDp = WTP.BACKWASH_DP_K * backwashFlow * backwashFlow

  // chlorine: P-302 doses hypochlorite from T-302, its wear cutting the delivery
  const p302Frac = cmd.p302Run ? wtpClamp(cmd.p302SpeedPct / 100, 0, 1) * (1 - wtpClamp(sim.p302Wear ?? 0, 0, 1)) : 0
  const s302 = tankStep(state.v302, 0, WTP.P302_MAX_LPM * p302Frac, WTP.T302_VOLUME_L, dt)
  state.v302 = s302.volume
  const dose = s302.outflow * WTP.HYPO_MG_PER_L
  state.clMass = chlorineStep(state.clMass, s301.volume, dose, leaving, dt)
  state.v301 = s301.volume
  const chlorine = state.v301 > 1 ? state.clMass / state.v301 : 0
  state.clSensed = lag(state.clSensed, chlorine, WTP.ANALYSER_TAU_S, dt)
  state.ph = lag(state.ph, WTP.PH_RAW + WTP.PH_PER_CL * chlorine, WTP.PH_TAU_S, dt)

  // P-101 motor and vibration. Cavitation's current dip is SKAB's 4 %, so the motor sees the flow it would have had.
  const elec = motorElectrical(state.p101Speed, p101On, op.flow, op.head, sim.bearing ?? 0, state.cav)
  const waterTemp = WTP.RAW_TEMP_C + WTP.RAW_TEMP_SWING_C * Math.sin((2 * Math.PI * t) / day - Math.PI / 2)
  state.tmot = motorTempStep(state.tmot, WTP.AMBIENT_C, elec.lossW, dt)
  const vib = vibrationRms(state.p101Speed, p101On, state.vibBaseline, sim.bearing ?? 0, sim.imbalance ?? 0, state.cav, state.burst, t)
  const discharge = p101On ? suction + op.head : suction

  // the slow wanders, stepped every tick so they are the same whatever rate the transmitters are sampled at
  const w = WTP.WANDER
  state.noise.flow = wander(state.noise.flow, w.flow, dt, rng)
  state.noise.vib = wander(state.noise.vib, w.vib, dt, rng)
  state.noise.tmot = wander(state.noise.tmot, w.tmot, dt, rng)
  state.noise.temp = wander(state.noise.temp, w.temp, dt, rng)

  // the impellers turn at their speed (about 48 rev/s at full speed is drawn slowed to 2 rev/s)
  state.p101Angle = (state.p101Angle + 2 * Math.PI * 2 * state.p101Speed * dt) % (2 * Math.PI)
  state.p202Angle = (state.p202Angle + 2 * Math.PI * 2 * state.p202Speed * dt) % (2 * Math.PI)
  state.p302Angle = (state.p302Angle + 2 * Math.PI * 1.5 * p302Frac * dt) % (2 * Math.PI)

  const out = {
    t,
    level101Pct: (100 * state.v101) / cap101,
    level301Pct: (100 * state.v301) / cap301,
    level302Pct: (100 * state.v302) / WTP.T302_VOLUME_L,
    level101M: state.v101 / (WTP.T101_AREA_M2 * 1000),
    level301M: state.v301 / (WTP.T301_AREA_M2 * 1000),
    flow,
    discharge,
    cavitation: state.cav,
    restriction: state.restrict,
    npshMargin: margin,
    waterTemp,
    vib,
    imbalance: sim.imbalance ?? 0,
    current: elec.current,
    voltage: elec.voltage,
    tmot: state.tmot,
    filterDp: backwashing ? bwDp : filterDp,
    clog: state.clog,
    turbidity,
    chlorine: state.clSensed,
    chlorineTank: chlorine,
    ph: state.ph,
    p101Running: p101On,
    xv101Open: state.xv101 >= WTP.LIMIT_SWITCH_AT,
    backwashing,
    demand,
    rawInflow: rawIn,
    dose,
  }
  state.out = out
  return out
}

/**
 * The transmitter readings: the true values of the last step plus each instrument's own noise.
 * In: state (after stepPlant), rng. Out: { LT101, FT101, ..., AIT302 } by contract tag name, in engineering units.
 * The part writes these, and the fault layer may corrupt them after. A stopped pump's motor channels read 0 and its
 * flow reads 0, so their noise is only there while it runs.
 */
function transmitterValues(state, rng) {
  const out = state.out
  const n = WTP.NOISE
  const run = out.p101Running
  const flowNoise = state.noise.flow * (1 + WTP.RESTRICT_NOISE_GAIN * out.restriction)
  const pressure = out.discharge - WTP.PT101_DATUM_BAR + n.pressure * gauss(rng)
  const vibNoise = state.noise.vib + (run ? WTP.IMBALANCE_NOISE_G * out.imbalance * gauss(rng) : 0)
  return {
    LT101: out.level101Pct + n.level * gauss(rng),
    FT101: out.flow > 0.5 ? Math.max(0, out.flow + flowNoise) : 0,
    PT101: Math.round(pressure / WTP.PT101_STEP_BAR) * WTP.PT101_STEP_BAR,
    TT101: out.waterTemp + state.noise.temp,
    P101_VIB: Math.max(0, out.vib + (run ? vibNoise : 0.1 * vibNoise)),
    P101_CUR: run ? Math.max(0, out.current + n.current * gauss(rng)) : 0,
    P101_VOLT: run ? Math.max(0, out.voltage + n.volt * gauss(rng)) : 0,
    P101_TMOT: out.tmot + state.noise.tmot,
    DPT201: Math.max(0, out.filterDp + n.dp * gauss(rng)),
    AIT201: Math.max(0, out.turbidity + n.ntu * gauss(rng)),
    LT301: out.level301Pct + n.level * gauss(rng),
    AIT301: Math.max(0, out.chlorine + n.cl * gauss(rng)),
    AIT302: out.ph + n.ph * gauss(rng),
    LT302: out.level302Pct + n.level * gauss(rng),
  }
}

const LABEL_INK = [0.03, 0.03, 0.05]

const T302_R = 0.3
const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.
const TRANSMITTERS = [
  ['LT101', '%', 'T-101 level'],
  ['FT101', 'l/min', 'P-101 discharge flow'],
  ['PT101', 'bar', 'P-101 discharge pressure'],
  ['TT101', '°C', 'Water temperature'],
  ['P101_VIB', 'g', 'P-101 accelerometer RMS'],
  ['P101_CUR', 'A', 'P-101 motor current'],
  ['P101_VOLT', 'V', 'P-101 motor voltage'],
  ['P101_TMOT', '°C', 'P-101 motor body temperature'],
  ['DPT201', 'bar', 'F-201 differential pressure'],
  ['AIT201', 'NTU', 'Filtered water turbidity'],
  ['LT301', '%', 'T-301 level'],
  ['AIT301', 'mg/L', 'Free chlorine residual'],
  ['AIT302', 'pH', 'pH'],
  ['LT302', '%', 'Hypochlorite tank level'],
]
const FEEDBACKS = [
  ['P101_RUNNING', 'P-101 run feedback'],
  ['ZSO101', 'XV-101 open limit switch'],
]
const COMMANDS = [
  ['XV101_OPEN', 'BOOL', 'Inlet valve open'],
  ['P101_RUN', 'BOOL', 'Intake pump run'],
  ['P101_SPEED_SP', 'REAL', 'Intake pump VFD speed setpoint, %'],
  ['XV201_OPEN', 'BOOL', 'Filter outlet valve open (closed during backwash)'],
  ['P202_RUN', 'BOOL', 'Backwash pump run'],
  ['P302_RUN', 'BOOL', 'Dosing pump run'],
  ['P302_SPEED_SP', 'REAL', 'Dosing pump stroke-rate setpoint, %'],
]
// Equipment degradation, written by a test's equipment faults toward the parts. They are fixed names, never PLC
// variables, so they are not tag params; a missing one reads 0.
const SIM_TAGS = { bearing: 'SIM_P101_BEARING', imbalance: 'SIM_P101_IMBALANCE', fouling: 'SIM_F201_FOULING', p302Wear: 'SIM_P302_WEAR', rawTurbidity: 'SIM_RAW_TURBIDITY' }

/**
 * The part's tag params, one per contract tag, each defaulting to the contract's name.
 * In: nothing. Out: the params object entries for the transmitters, their quality tags, feedbacks and commands.
 * Used once, to build `params` below.
 */
function tagParams() {
  const out = {}
  for (const [tag, unit, what] of TRANSMITTERS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Comms', desc: `${what} (${unit}).` }
    out[`${tag}_Q`] = { type: 'tag', dir: 'out', stType: 'BOOL', default: `${tag}_Q`, label: `${tag}_Q`, group: 'Comms/Quality', desc: `${tag} quality: true while the transmitter's signal is good.` }
  }
  for (const [tag, what] of FEEDBACKS) out[tag] = { type: 'tag', dir: 'out', stType: 'BOOL', default: tag, label: tag, group: 'Comms', desc: `${what}.` }
  for (const [tag, type, what] of COMMANDS) {
    out[tag] = { type: 'tag', dir: 'in', stType: type, default: tag, label: tag, group: 'Comms', desc: `${what}.`, ...(type === 'REAL' ? { unit: '%' } : {}) }
  }
  return out
}

/**
 * A tank: a plinth, a see-through shell, and the water as a telescoping stack of short columns.
 * In: the tank's name, x, z, radius, height, the water colour, the plinth height. Out: { links, joints }. The leader
 * joint `<name>Level` is the water depth in metres; the others follow it, each held to its own limit, so the stack
 * always fills from the plinth top to the surface and nothing hangs below the plinth. Each column is no taller than
 * the plinth, so at an empty tank the stack hides inside it. Used for T-101, T-301 and T-302.
 */

/**
 * A centrifugal pump on a skid: motor, volute, an open impeller with four blades on a revolute joint, and a run lamp.
 * In: the pump's name, x, z and size (1 for P-101); the impeller faces +Z. Out: { links, joint }, the joint
 * `<name>Impeller` in radians. Used for P-101 and P-202, and smaller for P-302.
 */

/**
 * A straight pipe run between two points that share two coordinates.
 * In: the link name, the start and end [x, y, z], the radius. Out: one cylinder link along that run.
 * Used for the plant's piping.
 */

/**
 * A caption facing the front (+Z).
 * In: the link name, the text, where. Out: a label link. Used to name each item of equipment.
 */
function label(name, text, at) {
  return { name, shape: { kind: 'label', text, size: [0.5, 0.14], color: LABEL_INK }, offset: at }
}

// the plant's state: one per placed part, made on the first tick from the start params
let plant = null

definePart({
  lamps: ['P101Run', 'P202Run', 'P302Run'],
  joints: ['t101Level', 't301Level', 't302Level', 'P101Impeller', 'P202Impeller', 'P302Impeller'],
  params: {
    rawInflowLpm: { type: 'number', default: WTP.RAW_INFLOW_LPM, min: 0, max: 400, step: 1, unit: 'l/min', label: 'Raw inflow', group: 'Process', desc: 'Mean raw water flow into T-101 while XV-101 is open. It swings slowly over the day.' },
    demandLpm: { type: 'number', default: WTP.DEMAND_LPM, min: 0, max: 300, step: 1, unit: 'l/min', label: 'Demand', group: 'Process', desc: 'Mean treated water drawn from T-301. It swings slowly over the day.' },
    rawTurbidityNtu: { type: 'number', default: WTP.RAW_TURBIDITY_NTU, min: 0, max: 500, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Turbidity of the raw water. SIM_RAW_TURBIDITY above 0 overrides it.' },
    dayLengthS: { type: 'number', default: WTP.DAY_S, min: 60, max: 172800, step: 60, unit: 's', label: 'Day length', group: 'Process', desc: 'The period of the daily swing in inflow, demand and water temperature.' },
    t101StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-101 start level (%)', group: 'Start state', desc: 'T-101 level when the run starts.' },
    t301StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-301 start level (%)', group: 'Start state', desc: 'T-301 level when the run starts.' },
    t302StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, label: 'T-302 start level (%)', group: 'Start state', desc: 'Hypochlorite tank level when the run starts.' },
    chlorineStart: { type: 'number', default: 1.0, min: 0, max: 5, step: 0.05, label: 'Start chlorine (mg/L)', group: 'Start state', desc: 'Free chlorine in T-301 when the run starts.' },
    clogStart: { type: 'number', default: 0.1, min: 0, max: 1.5, step: 0.01, label: 'Start filter clogging', group: 'Start state', desc: 'F-201 clogging when the run starts: 0 is a clean bed, about 0.6 reaches the 0.6 bar backwash point.' },
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'Change it to get another noise stream with the same process.' },
    ...tagParams(),
  },
  step(ctx) {
    const p = ctx.params
    const rng = () => ctx.rng()
    if (!plant) {
      plant = createPlantState({ t101Pct: p.t101StartPct, t301Pct: p.t301StartPct, t302Pct: p.t302StartPct, chlorine: p.chlorineStart, clog: p.clogStart }, rng)
    }
    const bool = (name) => (name ? ctx.readTag(name) : false)
    const num = (name) => (name ? ctx.readNumber(name) : 0)
    const cmd = {
      xv101: bool(p.XV101_OPEN),
      p101Run: bool(p.P101_RUN),
      p101SpeedPct: num(p.P101_SPEED_SP),
      xv201: bool(p.XV201_OPEN),
      p202Run: bool(p.P202_RUN),
      p302Run: bool(p.P302_RUN),
      p302SpeedPct: num(p.P302_SPEED_SP),
    }
    const sim = {
      bearing: wtpClamp(ctx.readNumber(SIM_TAGS.bearing), 0, 1),
      imbalance: wtpClamp(ctx.readNumber(SIM_TAGS.imbalance), 0, 1),
      fouling: wtpClamp(ctx.readNumber(SIM_TAGS.fouling), 0, 1),
      p302Wear: wtpClamp(ctx.readNumber(SIM_TAGS.p302Wear), 0, 1),
      rawTurbidity: ctx.readNumber(SIM_TAGS.rawTurbidity) > 0 ? ctx.readNumber(SIM_TAGS.rawTurbidity) : p.rawTurbidityNtu,
    }
    const out = stepPlant(plant, cmd, sim, { rawInflowLpm: p.rawInflowLpm, demandLpm: p.demandLpm, dayS: p.dayLengthS }, ctx.dt, rng)
    const tx = transmitterValues(plant, rng)

    // what the transmitters report, each with a good quality bit; faults act on these after the part
    for (const [tag] of TRANSMITTERS) {
      const name = p[tag]
      if (name) ctx.writeNumber(name, tx[tag])
      const q = p[`${tag}_Q`]
      if (q) ctx.writeTag(q, true)
    }
    if (p.P101_RUNNING) ctx.writeTag(p.P101_RUNNING, out.p101Running)
    if (p.ZSO101) ctx.writeTag(p.ZSO101, out.xv101Open)

    // the visuals follow the true state
    ctx.joints.t101Level = out.level101M
    ctx.joints.t301Level = out.level301M
    ctx.joints.t302Level = (out.level302Pct / 100) * T302_H
    const wrap = (a) => (a > Math.PI ? a - 2 * Math.PI : a)
    ctx.joints.P101Impeller = wrap(plant.p101Angle)
    ctx.joints.P202Impeller = wrap(plant.p202Angle)
    ctx.joints.P302Impeller = wrap(plant.p302Angle)
    ctx.lamps.P101Run = out.p101Running
    ctx.lamps.P202Run = plant.p202Speed > 0
    ctx.lamps.P302Run = cmd.p302Run && cmd.p302SpeedPct > 0
  },
})
