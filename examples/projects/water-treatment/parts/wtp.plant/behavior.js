// WTP-B water treatment plant: the one part that owns the plant's coupled physics and all of its visuals
// (docs/wtp/contract.md). It reads the PLC's command tags and the SIM_ degradation tags, steps the physics in
// ../_shared/wtpPhysics.js, and writes what each transmitter reports. No physical value travels through a tag.
//
// This is the part's source. `npm run build-parts -- examples/projects/water-treatment/parts/wtp.plant` writes
// manifest.json and behavior.js beside it.
//
// The layout, the rig and the drawn equipment are in ../_shared/wtpVisuals.js. Each tank's water is a column on a
// prismatic joint whose top is the true level; each pump's coupling (or the dosing pump's fan) turns on a revolute
// joint at its true speed.

// T302_H: the hypochlorite tank's height, which the step turns LT302's level into a water depth with

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.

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

// ---- from ../_shared/wtpVisuals.js ----
const PI = Math.PI
const r8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const v8 = (p) => p.map(r8)

// ---- the layout ----------------------------------------------------------------------------------------------------

const PLINTH_H = 0.3
const PIPE_R = 0.0302 // DN50
const BW_R = 0.0381 // DN65 backwash
const FLANGE_R = 0.0825 // DN50 PN16 flange
const BEND = 0.09 // 1.5 D long-radius elbows
const T101_R = Math.sqrt(WTP.T101_AREA_M2 / Math.PI)
const T101_H = WTP.T101_HEIGHT_M
const T301_R = Math.sqrt(WTP.T301_AREA_M2 / Math.PI)
const T301_H = WTP.T301_HEIGHT_M
// T-302's height from its volume; the part's step turns LT302's level into a depth with it
const T302_R = 0.3
const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)
const T302_BASE = 0.12
// the clear-well's concrete wall
const T301_WALL = Math.min(0.2, Math.max(0.03, T301_R * 0.08))

const T101_X = -4.4
const P101_X = -2.6 // baseplate centre; suction faces -X
const F201_X = -1.0
const F201_R = 0.45
const F201_SHELL = [0.75, 2.05] // straight shell, y
const F201_HEAD = 0.225 // 2:1 ellipsoidal heads
const XV202_X = -0.25
const T301_RISER_X = 0.85
const T301_RO = T301_R + T301_WALL
// the clear-well's sight window, across its front
const T301_WIN = Math.min(0.9, Math.max(0.45, T301_R * 0.45))
// a large clear-well is set back so its front lines up with the front of the process train, and the train stays in view
const T301_Z = r8(-Math.max(0, T301_RO - 1.2))
// how far the shell stands from the tank's centre in x, at part-local z
const t301HalfChord = (z) => Math.sqrt(Math.max(0, T301_RO * T301_RO - (z - T301_Z) ** 2))
const T301_X = r8(T301_RISER_X + 0.32 + t301HalfChord(0))
const BW_Z = 1.35 // the backwash line, in front of the filter
const P202_X = 0.45
const P202_K = 1.1
// the hypochlorite skid stands beside T-301 on the downstream side, behind the demand line
const SKID_X = r8(T301_X + T301_RO + 0.85)
const SKID_Z = r8(Math.min(T301_Z, 0) - 1.0)
const T302_X = r8(SKID_X - 0.3)
const P302_X = r8(SKID_X + 0.4)
const P302_TOP = 0.45 // the dosing pump's stand
const LCP = [-2.4, 0, -1.4]
const PUMP_SHAFT = 0.4 // P-101 shaft height above the floor, = the T-101 outlet nozzle
const SLAB = {
  x0: T101_X - T101_R - 1.6,
  x1: Math.max(T301_X + T301_RO + 1.6, SKID_X + 1.0),
  z0: Math.min(SKID_Z - 0.75, T301_Z - T301_RO - 0.6, -2.2),
  z1: Math.max(BW_Z + 0.7, T301_Z + T301_RO + 0.9),
}

// ---- small helpers -------------------------------------------------------------------------------------------------

/**
 * A round tube profile for g.sweep.
 * In: radius, facet count. Out: [up, width] pairs counter-clockwise. Used for every pipe run.
 */
function circle(r, n = 16) {
  const out = []
  for (let i = 0; i < n; i++) out.push([r8(r * Math.cos((2 * PI * i) / n)), r8(r * Math.sin((2 * PI * i) / n))])
  return out
}

/**
 * Round the right-angled corners of a 3-D polyline with circular arcs, the long-radius elbows of a pipe run.
 * In: the corner points, the bend radius, points per arc. Out: the smoothed centreline. g.fillet only bends in the
 * X-Y plane, and pipe runs turn in all three. Example: a riser that turns into a horizontal run.
 */
function bendPath(pts, radius, seg = 6) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]
    const a = pts[i - 1].map((c, k) => c - p[k])
    const b = pts[i + 1].map((c, k) => c - p[k])
    const la = Math.hypot(...a)
    const lb = Math.hypot(...b)
    const d = Math.min(radius, la / 2, lb / 2)
    const u = a.map((c) => c / la)
    const v = b.map((c) => c / lb)
    // a 90 degree corner: the arc's centre is d along both legs
    const c = p.map((q, k) => q + u[k] * d + v[k] * d)
    for (let s = 0; s <= seg; s++) {
      const t = (s / seg) * (PI / 2)
      out.push(c.map((q, k) => r8(q - v[k] * d * Math.cos(t) - u[k] * d * Math.sin(t))))
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** A point part-way along a straight segment. In: the ends, the fraction. Out: [x, y, z]. */
function lerp3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** A pump-local point turned by the pump's yaw (0 or PI about +Y), scaled and moved to its place. */
function placeLocal(local, k, yaw, at) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  const x = local[0] * k
  const z = local[2] * k
  return v8([at[0] + c * x + s * z, at[1] + local[1] * k, at[2] - s * x + c * z])
}

/** A label link: an ISA tag plate facing the front (+Z). In: link name, text, where, optional size. */

/**
 * The hand valve from the Poly Haven "Modular Pipes" set (CC0), one node of the valves model, its bore along +Y
 * from y 0 to 0.4 and its handwheel toward +Z. In: link name, the inlet end, the run's direction ('+x', '-x', '+z',
 * '-z', '+y'). Out: a mesh link turned so the bore follows the run and the wheel stands up (or out, on a riser).
 */

// ---- the rig -------------------------------------------------------------------------------------------------------

/**
 * A tank's moving water: a telescoping stack of short columns whose top is the true level, and its colliders.
 * In: the tank's name, x, z, radius, height, the water colour, the plinth height, the glass (a see-through liner the
 * window shows; a whole HDPE shell on T-302). Out: { links, joints }. The leader joint `<name>Level` is the water
 * depth in metres; the others follow it, each held to its own limit, so the stack always fills from the plinth top
 * to the surface. Each column is no taller than the plinth, so at an empty tank the stack hides inside it.
 * Used for T-101, T-301 and T-302.
 */

/**
 * A pump set's moving and lit links: the shaft hub on a revolute joint (the coupling, drawn by plantGeometry, turns
 * with it), the see-through coupling guard or fan cowl it shows through, the run lamp on the local control station,
 * and a collider over the set. In: the pump's name and its spec from PUMPS. Out: { links, joint }.
 */

// The pump sets. Pump-local frame: origin on the floor under the baseplate centre, shaft along +X with the casing at
// -X (the suction end), the front +Z. `hub` is where the coupling sits, in that frame.
const P101_AT = [P101_X, 0, 0]
const P202_AT = [P202_X, 0, BW_Z]
const P302_AT = [P302_X, P302_TOP, SKID_Z]
const PUMPS = {
  P101: {
    k: 1,
    yaw: 0,
    at: P101_AT,
    hub: [0.07, PUMP_SHAFT, 0],
    guard: { shape: { kind: 'box', size: [0.19, 0.13, 0.13] }, at: [0.07, PUMP_SHAFT, 0] },
    station: [P101_X + 0.62, 0.3],
    collider: { size: [1.05, 0.62, 0.42], at: [0.07, 0.31, 0] },
  },
  P202: {
    k: P202_K,
    yaw: PI,
    at: P202_AT,
    hub: [0.07, PUMP_SHAFT, 0],
    guard: { shape: { kind: 'box', size: v8([0.19 * P202_K, 0.13 * P202_K, 0.13 * P202_K]) }, at: [0.07, PUMP_SHAFT, 0] },
    station: [r8(P202_X - 0.62 * P202_K), BW_Z + 0.45],
    collider: { size: [1.05, 0.62, 0.42], at: [0.07, 0.31, 0] },
  },
  P302: {
    k: 1,
    yaw: 0,
    at: P302_AT,
    hub: [-0.235, 0.1, 0],
    guard: { shape: { kind: 'cylinder', radius: 0.05, height: 0.045 }, at: [-0.235, 0.1, 0], rotation: [0, 0, r8(PI / 2)] },
    lamp: v8([P302_X + 0.0, P302_TOP + 0.135, SKID_Z + 0.066]),
    collider: { size: [0.5, 0.3, 0.3], at: [0, -0.2, 0] },
  },
}

// The nozzles and run ends the piping and the valves share, part-local.
const N = (() => {
  const t101Out = [T101_X + T101_R + 0.011, PUMP_SHAFT, 0]
  const p101Suction = placeLocal([-0.44, PUMP_SHAFT, 0], 1, 0, P101_AT)
  const p101Discharge = placeLocal([-0.3, PUMP_SHAFT + 0.245, 0], 1, 0, P101_AT)
  const shaft202 = PUMP_SHAFT * P202_K
  const p202Suction = placeLocal([-0.44, PUMP_SHAFT, 0], P202_K, PI, P202_AT)
  const p202Discharge = placeLocal([-0.3, PUMP_SHAFT + 0.245, 0], P202_K, PI, P202_AT)
  return {
    t101Out,
    t101In: [T101_X - T101_R - 0.011, PLINTH_H + T101_H - 0.18, 0],
    p101Suction,
    p101Discharge,
    f201In: [F201_X - F201_R - 0.03, 1.95, 0],
    f201Out: [F201_X + F201_R + 0.03, 0.82, 0],
    f201BwIn: [F201_X - 0.22, 0.62, 0.36],
    f201BwOut: [F201_X, 1.98, F201_R + 0.03],
    t301In: [T301_X - t301HalfChord(0), PLINTH_H + T301_H - 0.25, 0],
    // into the side where the backwash line meets the shell, else out of the front and round to it
    t301BwOut: Math.abs(BW_Z - T301_Z) < T301_RO - 0.25 ? [T301_X - t301HalfChord(BW_Z), shaft202, BW_Z] : [T301_X, shaft202, T301_Z + T301_RO],
    t301Demand: [T301_X + t301HalfChord(0), PUMP_SHAFT, 0],
    p202Suction,
    p202Discharge,
    shaft202,
    tundish: [XV202_X, 0, 0.9],
  }
})()

// Every pipe run: corner points (bends are rounded), radius, and the material it is drawn in.
const RUNS = (() => {
  const s = N
  const runs = {
    rawIn: { pts: [[SLAB.x0 + 0.05, 0.4, 0], [s.t101In[0] - 0.35, 0.4, 0], [s.t101In[0] - 0.35, s.t101In[1], 0], s.t101In], r: PIPE_R, mat: 'pipeRaw' },
    suction: { pts: [s.t101Out, s.p101Suction], r: PIPE_R, mat: 'pipeRaw' },
    discharge: { pts: [s.p101Discharge, [s.p101Discharge[0], 1.15, 0], [F201_X - F201_R - 0.3, 1.15, 0], [F201_X - F201_R - 0.3, s.f201In[1], 0], s.f201In], r: PIPE_R, mat: 'pipeRaw' },
    filtered: { pts: [s.f201Out, [T301_RISER_X, s.f201Out[1], 0], [T301_RISER_X, s.t301In[1], 0], s.t301In], r: PIPE_R, mat: 'pipeClean' },
    toWaste: { pts: [[XV202_X, s.f201Out[1], 0], [XV202_X, s.f201Out[1], 0.82], [XV202_X, 0.32, 0.82]], r: PIPE_R, mat: 'pipeClean' },
    bwWaste: { pts: [s.f201BwOut, [F201_X, s.f201BwOut[1], 0.98], [XV202_X, s.f201BwOut[1], 0.98], [XV202_X, 0.32, 0.98]], r: BW_R, mat: 'pipeRaw' },
    bwSuction: {
      pts: s.t301BwOut[2] === BW_Z ? [s.t301BwOut, s.p202Suction] : [s.t301BwOut, [s.t301BwOut[0], s.shaft202, BW_Z], s.p202Suction],
      r: BW_R,
      mat: 'pipeClean',
    },
    bwSupply: { pts: [s.p202Discharge, [s.p202Discharge[0], 1.25, BW_Z], [s.f201BwIn[0], 1.25, BW_Z], [s.f201BwIn[0], 1.25, 0.8], [s.f201BwIn[0], s.f201BwIn[1], 0.8], s.f201BwIn], r: BW_R, mat: 'pipeClean' },
    demand: { pts: [s.t301Demand, [SLAB.x1 - 0.25, PUMP_SHAFT, 0], [SLAB.x1 - 0.25, 0.02, 0]], r: PIPE_R, mat: 'pipeClean' },
  }
  return runs
})()

// Inline items on the runs: where along which run, for the flanges, the valves and the spools.
const XV101_AT = [RUNS.rawIn.pts[1][0] - 0.45, 0.4, 0]
const XV201_AT = [0.05, N.f201Out[1], 0]
const XV202_AT = [XV202_X, N.f201Out[1], 0.42]
const FT101_AT = [-2.05, 1.15, 0]

/**
 * The plant's rig: every link the step code moves or lights, the water columns, the glass the windows show, the
 * hand valves (a downloaded model), the local control panel (a downloaded model), the tag plates and the colliders.
 * In: nothing (the layout is fixed by WTP). Out: { links, joints, bounds }.
 */

// ---- the drawing ---------------------------------------------------------------------------------------------------

/**
 * The drawn plant: every static piece, in buckets by material, plus the parts that turn with each pump's hub.
 * In: the geometry builder. Out: MeshPart[]. Rerun on a param edit only; it reads no params.
 */
function plantGeometry(g) {
  const B = {}
  const put = (mat, d) => (B[mat] ??= []).push(d)
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, v8(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const box = (mat, s, c) => put(mat, g.box(v8(s), v8(c)))
  const bbox = (mat, s, c, b) => put(mat, g.bevelBox(v8(s), v8(c), b ?? 0.006))
  const flange = (p, axis, r) => cyl('galv', r ?? FLANGE_R, 0.02, p, axis, 20)
  const hub = []

  slab(box)
  vesselT101(g, put, cyl)
  clearWell(g, put, cyl, box, bbox)
  filter(g, put, cyl, box)
  dosingSkid(g, put, cyl, box)
  for (const [name, spec] of Object.entries(PUMPS)) {
    if (name === 'P302') hub.push(...dosingPump(g, put, cyl, box, bbox, name, spec))
    else hub.push(...centrifugalPump(g, put, cyl, box, bbox, name, spec))
  }
  piping(g, put)
  valvesAndInstruments(g, put, cyl, box, bbox, flange)
  lcpPlinth(box)

  const parts = Object.entries(B).map(([material, list]) => ({ desc: g.merge(...list), material }))
  return parts.concat(hub)
}

/** The concrete floor slab and its edge: one surface the plant stands on, kerbed round its edge. */
function slab(box) {
  const { x0, x1, z0, z1 } = SLAB
  box('concrete', [x1 - x0, 0.03, z1 - z0], [(x0 + x1) / 2, 0.015, (z0 + z1) / 2])
  // a kerb along the edge, the bund a chemical and water plant floor has
  const k = 0.1
  box('concrete', [x1 - x0, 0.08, k], [(x0 + x1) / 2, 0.04, z0 + k / 2])
  box('concrete', [x1 - x0, 0.08, k], [(x0 + x1) / 2, 0.04, z1 - k / 2])
  box('concrete', [k, 0.08, z1 - z0 - 2 * k], [x0 + k / 2, 0.04, (z0 + z1) / 2])
  box('concrete', [k, 0.08, z1 - z0 - 2 * k], [x1 - k / 2, 0.04, (z0 + z1) / 2])
  // floor gullies with grates under the drain points: the filter-to-waste tundish and the two overflows
  for (const p of [[XV202_X, 0.9], [T101_X, -T101_R - 0.35], [T301_X + T301_R * 0.6, T301_Z - T301_RO * 0.8 - 0.35]]) {
    box('grate', [0.3, 0.012, 0.3], [p[0], 0.031, p[1]])
  }
}

/**
 * A vertical tank shell with a front sight window: a wall of `wall` thickness with a tall window cut through its
 * front, so the water column (a rig link) shows its true level, and a level scale beside the window.
 * In: the builder, centre x/z, inner radius, wall, base y, height, window width. Out: the shell (closed solid).
 */
function windowedShell(g, x, z, ri, wall, base, height, win) {
  const ro = ri + wall
  return g.subtract(
    g.cylinder(ro, height, v8([x, base + height / 2, z]), { segments: 56 }),
    g.cylinder(ri, height + 0.02, v8([x, base + height / 2, z]), { segments: 56 }),
    g.box(v8([win, height - 0.16, ro + 0.1]), v8([x, base + height / 2, z + (ro + 0.1) / 2])),
  )
}

/** The scale marks beside a window: a tick every tenth of the height, a longer one every half. */
function levelScale(put, g, x, z, ro, base, height, win) {
  const xs = x + win / 2 + 0.035
  const zs = z + Math.sqrt(Math.max(0, ro * ro - (xs - x) ** 2)) + 0.004
  for (let i = 0; i <= 10; i++) {
    const w = i % 5 === 0 ? 0.07 : 0.04
    put('black', g.box(v8([w, 0.008, 0.006]), v8([xs + w / 2 - 0.01, base + 0.08 + ((height - 0.16) * i) / 10, zs])))
  }
}

/** T-101, the raw water tank: stainless shell on a concrete plinth, cone roof, manway, vent and overflow. */
function vesselT101(g, put, cyl) {
  const x = T101_X
  const ri = T101_R + 0.004
  const ro = ri + 0.006
  const top = PLINTH_H + T101_H
  put('concrete', g.lathe([[0, 0], [T101_R + 0.12, 0], [T101_R + 0.12, PLINTH_H - 0.02], [T101_R + 0.1, PLINTH_H], [0, PLINTH_H]], { segments: 48, center: [x, 0, 0] }))
  put('stainless', windowedShell(g, x, 0, ri, ro - ri, PLINTH_H, T101_H, 0.42))
  levelScale(put, g, x, 0, ro, PLINTH_H, T101_H, 0.42)
  // the cone roof
  put('stainless', g.lathe([[0, top], [ro + 0.015, top], [ro + 0.015, top + 0.02], [0.12, top + 0.16], [0, top + 0.16]], { segments: 48, center: [x, 0, 0] }))
  // a base angle ring where the shell stands on the plinth
  put('stainless', g.subtract(g.cylinder(ro + 0.02, 0.05, v8([x, PLINTH_H + 0.025, 0]), { segments: 48 }), g.cylinder(ro - 0.002, 0.07, v8([x, PLINTH_H + 0.025, 0]), { segments: 48 })))
  // roof manway and its cover, a vent with a mesh-capped gooseneck
  cyl('stainless', 0.22, 0.08, [x - 0.18, top + 0.12, -0.12])
  cyl('stainless', 0.24, 0.02, [x - 0.18, top + 0.17, -0.12])
  vent(g, put, [x + 0.25, top + 0.06, -0.2], 0.04)
  // overflow: a side nozzle at the top dropping to the floor gully behind
  const ov = [x, top - 0.12, -ro]
  put('pipeRaw', g.sweep(circle(PIPE_R), bendPath([ov, [x, ov[1], -T101_R - 0.35], [x, 0.12, -T101_R - 0.35]], BEND), { caps: true, frame: 'transport' }))
  cyl('galv', FLANGE_R, 0.02, [x, ov[1], -ro - 0.06], 'z')
  // nozzles where the piping meets the shell
  nozzle(g, put, cyl, N.t101Out, 'x', 1)
  nozzle(g, put, cyl, N.t101In, 'x', -1)
}

/** A shell nozzle: a short stub out of the wall ending in a flange. In: the end point, axis, and which way is out. */
function nozzle(g, put, cyl, p, axis, sign, r) {
  const i = { x: 0, y: 1, z: 2 }[axis]
  const a = p.slice()
  a[i] -= sign * 0.06
  const c = lerp3(a, p, 0.5)
  cyl('stainless', r ?? PIPE_R + 0.002, 0.08, c, axis)
  const f = p.slice()
  f[i] += sign * 0.01
  cyl('galv', FLANGE_R, 0.02, f, axis)
}

/** A gooseneck vent: a riser turned down 180 degrees, capped with an insect screen. */
function vent(g, put, p, r) {
  const path = bendPath([p, [p[0], p[1] + 0.25, p[2]], [p[0] + 0.12, p[1] + 0.25, p[2]], [p[0] + 0.12, p[1] + 0.1, p[2]]], 0.05)
  put('stainless', g.sweep(circle(r, 14), path, { caps: true, frame: 'transport' }))
  put('grate', g.cylinder(r + 0.008, 0.03, v8([p[0] + 0.12, p[1] + 0.09, p[2]]), { segments: 14 }))
}

/**
 * T-301, the clear-well: a covered concrete reservoir sized from WTP, a front sight window cut through the wall,
 * a roof slab with an access hatch and vents, a cage ladder up the front, and an overflow to the floor gully.
 */
function clearWell(g, put, cyl, box, bbox) {
  const x = T301_X
  const zc = T301_Z
  const ri = T301_R + 0.006
  const ro = T301_R + T301_WALL
  const top = PLINTH_H + T301_H
  const win = T301_WIN
  put('concrete', g.lathe([[0, 0], [ro + 0.15, 0], [ro + 0.15, PLINTH_H - 0.03], [ro + 0.12, PLINTH_H], [0, PLINTH_H]], { segments: 64, center: [x, 0, zc] }))
  put('concreteWall', windowedShell(g, x, zc, ri, ro - ri, PLINTH_H, T301_H, win))
  levelScale(put, g, x, zc, ro, PLINTH_H, T301_H, win)
  // the window frame, stainless angles down both cut edges
  for (const s of [-1, 1]) {
    const xs = x + (s * win) / 2
    const zs = Math.sqrt(ro * ro - (win / 2) ** 2)
    box('stainless', [0.03, T301_H - 0.12, 0.04], [xs + s * 0.012, PLINTH_H + T301_H / 2, zc + zs + 0.01])
  }
  // the roof slab, a little proud of the wall, with a drip edge
  put('concreteWall', g.lathe([[0, top], [ro + 0.06, top], [ro + 0.06, top + 0.18], [0, top + 0.18]], { segments: 64, center: [x, 0, zc] }))
  const roof = top + 0.18
  // access hatch: a galvanised frame and a lid with a hasp, near the front
  const hx = x + Math.min(0.5, T301_R * 0.35)
  const hz = zc + Math.min(T301_R * 0.45, 1.0)
  bbox('galv', [0.8, 0.06, 0.8], [hx, roof + 0.03, hz], 0.008)
  bbox('galv', [0.72, 0.03, 0.72], [hx, roof + 0.075, hz], 0.006)
  box('black', [0.1, 0.02, 0.03], [hx, roof + 0.1, hz + 0.33])
  // two vents
  vent(g, put, [x - T301_R * 0.4, roof, zc - T301_R * 0.4], 0.06)
  vent(g, put, [x + T301_R * 0.45, roof, zc - T301_R * 0.3], 0.06)
  // a cage ladder from the plinth to the roof beside the window, with a handrail round the hatch side
  const lx = x + win / 2 + 0.55
  const lz = zc + Math.sqrt(Math.max(0, ro * ro - (lx - x) ** 2)) + 0.2
  if (lx < x + ro - 0.2) ladder(g, put, box, [lx, PLINTH_H, lz], roof + 1.0)
  // overflow: a side nozzle near the top, down the back to a floor gully
  const ox = x + T301_R * 0.6
  const oz = zc - Math.sqrt(Math.max(0, ro * ro - (ox - x) ** 2))
  const gz = zc - ro * 0.8 - 0.35
  put('pipeClean', g.sweep(circle(BW_R), bendPath([[ox, top - 0.15, oz + 0.05], [ox, top - 0.15, gz], [ox, 0.12, gz]], BEND), { caps: true, frame: 'transport' }))
  // nozzles
  nozzle(g, put, cyl, N.t301In, 'x', -1)
  nozzle(g, put, cyl, N.t301Demand, 'x', 1)
  if (N.t301BwOut[2] === BW_Z) nozzle(g, put, cyl, N.t301BwOut, 'x', -1, BW_R + 0.002)
  else nozzle(g, put, cyl, N.t301BwOut, 'z', 1, BW_R + 0.002)
}

/** A fixed ladder with a safety cage: two rails, rungs every 0.3 m, hoops from 2.2 m up. */
function ladder(g, put, box, base, topY) {
  const [x, y0, z] = base
  for (const s of [-1, 1]) box('galv', [0.05, topY - y0, 0.012], [x + s * 0.22, (y0 + topY) / 2, z])
  for (let y = y0 + 0.3; y < topY - 0.9; y += 0.3) put('galv', g.cylinder(0.012, 0.44, v8([x, y, z]), { axis: 'x', segments: 8 }))
  // stand-off brackets back to the wall
  for (let y = y0 + 0.5; y < topY - 1; y += 1.2) for (const s of [-1, 1]) box('galv', [0.03, 0.03, 0.2], [x + s * 0.22, y, z - 0.1])
  for (let y = y0 + 2.2; y < topY; y += 0.7) {
    const hoop = []
    for (let i = 0; i <= 12; i++) {
      const a = (PI * i) / 12
      hoop.push([x + 0.36 * Math.cos(a), y, z + 0.36 * Math.sin(a)])
    }
    put('galv', g.sweep(circle(0.01, 8), hoop.map(v8), { caps: true, frame: 'transport' }))
  }
}

/** F-201, the pressure sand filter: a painted vessel with 2:1 heads on three legs, sight glasses and a manway. */
function filter(g, put, cyl, box) {
  const x = F201_X
  const R = F201_R
  const [yb, yt] = F201_SHELL
  const prof = [[0, yb - F201_HEAD]]
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * (PI / 2)
    prof.push([r8(R * Math.sin(t)), r8(yb - F201_HEAD * Math.cos(t))])
  }
  prof.push([R, yt])
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) * (PI / 2)
    prof.push([r8(R * Math.cos(t)), r8(yt + F201_HEAD * Math.sin(t))])
  }
  put('vessel', g.lathe(prof, { segments: 48, center: [x, 0, 0] }))
  // girth bands where the heads meet the shell
  for (const y of [yb, yt]) cyl('vessel', R + 0.008, 0.04, [x, y, 0], 'y', 48)
  // three pipe legs with base plates, on a concrete pad
  put('concrete', g.lathe([[0, 0], [R + 0.08, 0], [R + 0.08, 0.1], [0, 0.1]], { segments: 40, center: [x, 0, 0] }))
  for (let i = 0; i < 3; i++) {
    const a = PI / 2 + (i * 2 * PI) / 3 + PI / 3
    const lx = x + 0.34 * Math.cos(a)
    const lz = 0.34 * Math.sin(a)
    cyl('vessel', 0.035, yb - 0.1, [lx, (yb + 0.1) / 2, lz], 'y', 14)
    box('galv', [0.14, 0.012, 0.14], [lx, 0.106, lz])
  }
  // top manway
  cyl('vessel', 0.14, 0.08, [x, yt + F201_HEAD + 0.02, 0])
  cyl('galv', 0.17, 0.03, [x, yt + F201_HEAD + 0.07, 0])
  // two round sight glasses on the front: the sand bed, and the water over it
  for (const [y, mat] of [[1.0, 'sand'], [1.7, 'water']]) {
    cyl('stainless', 0.085, 0.03, [x, y, R + 0.01], 'z', 24)
    cyl(mat, 0.065, 0.034, [x, y, R + 0.012], 'z', 24)
  }
  // nozzles
  nozzle(g, put, cyl, N.f201In, 'x', -1)
  nozzle(g, put, cyl, N.f201Out, 'x', 1)
  nozzle(g, put, cyl, N.f201BwIn, 'z', 1, BW_R + 0.002)
  nozzle(g, put, cyl, N.f201BwOut, 'z', 1, BW_R + 0.002)
  // a nameplate
  box('alu', [0.16, 0.1, 0.006], [x + 0.22, 1.35, Math.sqrt(R * R - 0.22 * 0.22) + 0.004])
}

/**
 * The hypochlorite skid behind T-301: a bunded tray, T-302 (a natural HDPE tank whose shell is the rig's translucent
 * link), its lid and fill cap, and the dosing pump's stand.
 */
function dosingSkid(g, put, cyl, box) {
  const z = SKID_Z
  const x0 = T302_X - T302_R - 0.15
  const x1 = P302_X + 0.35
  const zf = z + 0.45
  const zb = z - 0.45
  // the bund tray: a floor and four 0.25 m walls, chemical-resistant grey PE
  const cx = (x0 + x1) / 2
  const cz = (zf + zb) / 2
  box('hdpe', [x1 - x0, 0.03, zf - zb], [cx, 0.035, cz])
  box('hdpe', [x1 - x0, 0.25, 0.02], [cx, 0.15, zf])
  box('hdpe', [x1 - x0, 0.25, 0.02], [cx, 0.15, zb])
  box('hdpe', [0.02, 0.25, zf - zb], [x0, 0.15, cz])
  box('hdpe', [0.02, 0.25, zf - zb], [x1, 0.15, cz])
  // T-302: a moulded base the tank stands on, then a domed lid, a fill cap and the level transmitter's boss
  cyl('hdpe', T302_R + 0.03, T302_BASE - 0.05, [T302_X, (T302_BASE + 0.05) / 2, z], 'y', 32)
  const top = T302_BASE + T302_H
  put('hdpe', g.lathe([[0, top], [T302_R + 0.02, top], [T302_R + 0.02, top + 0.03], [0.1, top + 0.09], [0, top + 0.09]], { segments: 32, center: [T302_X, 0, z] }))
  cyl('black', 0.07, 0.05, [T302_X - 0.12, top + 0.1, z + 0.05], 'y', 20)
  // the stand for P-302
  box('galv', [0.4, 0.02, 0.3], [P302_X, P302_TOP - 0.01, z])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('galv', [0.03, P302_TOP - 0.05, 0.03], [P302_X + sx * 0.18, (P302_TOP + 0.05) / 2, z + sz * 0.13])
  // suction lance from the tank top to the pump, and the dosing line to T-301's roof
  const pin = [P302_X + 0.09, P302_TOP + 0.02, z]
  const lance = [T302_X + 0.1, top + 0.09, z]
  put('white', g.sweep(circle(0.007, 8), bendPath([[lance[0], T302_BASE + 0.05, z], [lance[0], top + 0.2, z], [pin[0], top + 0.2, z], [pin[0], pin[1] + 0.04, z]], 0.06), { caps: true, frame: 'transport' }))
  const out = [P302_X + 0.09, P302_TOP + 0.19, z]
  // the dosing line rises beside the tank and drops through the roof to a lance near the inlet side
  const roof = PLINTH_H + T301_H + 0.18
  const dx = T301_X + Math.max(0.2, T301_RO - 0.45)
  put('white', g.sweep(circle(0.007, 8), bendPath([out, [out[0], roof + 0.35, z], [out[0], roof + 0.35, T301_Z], [dx, roof + 0.35, T301_Z], [dx, roof + 0.02, T301_Z]], 0.06), { caps: true, frame: 'transport' }))
  cyl('stainless', 0.03, 0.05, [dx, roof + 0.025, T301_Z], 'y', 14)
}

/**
 * An end-suction centrifugal pump set on a concrete plinth: baseplate, volute casing with axial suction and top
 * discharge, bearing bracket, coupling (on the hub, so it turns), TEFC motor with cooling fins, terminal box and fan
 * cowl, and a local control station on a post. In: the builder, the bucket helpers, its name and PUMPS spec.
 * Out: the hub MeshParts (the coupling and its marker), drawn in the hub link's own frame.
 */
function centrifugalPump(g, put, cyl, box, bbox, name, spec) {
  const { k, yaw, at } = spec
  const S = PUMP_SHAFT
  const L = {}
  const lput = (mat, d) => (L[mat] ??= []).push(d)
  const lc = (mat, r, h, c, axis, seg) => lput(mat, g.cylinder(r, h, c, { axis: axis ?? 'y', segments: seg ?? 20 }))
  const lb = (mat, s, c, b) => lput(mat, b ? g.bevelBox(s, c, b) : g.box(s, c))
  // plinth and baseplate
  lb('concrete', [1.05, 0.13, 0.42], [0.07, 0.065, 0])
  lb('motor', [0.95, 0.08, 0.32], [0.07, 0.17, 0], 0.006)
  // volute casing: a turned body with a scroll toward the top discharge
  lput('pumpBlue', g.lathe([[0, -0.35], [0.07, -0.35], [0.13, -0.345], [0.15, -0.33], [0.156, -0.3], [0.15, -0.27], [0.13, -0.255], [0.1, -0.25], [0, -0.25]], { axis: 'x', segments: 36, center: [0, S, 0] }))
  lb('pumpBlue', [0.09, 0.13, 0.09], [-0.3, S + 0.1, 0.035], 0.02)
  lc('pumpBlue', 0.034, 0.12, [-0.3, S + 0.18, 0], 'y')
  lc('galv', 0.07, 0.02, [-0.3, S + 0.235, 0], 'y')
  // suction branch and flange
  lc('pumpBlue', 0.038, 0.1, [-0.39, S, 0], 'x')
  lc('galv', FLANGE_R, 0.02, [-0.43, S, 0], 'x')
  // casing foot
  lb('pumpBlue', [0.08, S - 0.21 - 0.12, 0.2], [-0.3, (S - 0.12 + 0.21) / 2, 0], 0.005)
  // bearing bracket and its foot
  lput('pumpBlue', g.lathe([[0, -0.25], [0.11, -0.25], [0.11, -0.235], [0.07, -0.19], [0.055, -0.17], [0.055, -0.03], [0.045, -0.02], [0, -0.02]], { axis: 'x', segments: 28, center: [0, S, 0] }))
  lb('pumpBlue', [0.06, S - 0.21 - 0.05, 0.16], [-0.06, (S - 0.05 + 0.21) / 2, 0], 0.005)
  // motor: frame with fins, end shields, fan cowl, terminal box, feet
  const m0 = 0.16
  const m1 = 0.5
  lput('motor', g.lathe([[0, m0], [0.085, m0], [0.1, m0 + 0.02], [0.1, m1 - 0.02], [0.085, m1], [0, m1]], { axis: 'x', segments: 32, center: [0, S, 0] }))
  for (let i = 0; i < 16; i++) {
    const a = (i * 2 * PI) / 16
    if (Math.cos(a) < -0.55) continue // the feet sit there
    // a fin's radial depth is its local y, turned by a about X onto (cos a, sin a) in (y, z)
    const fin = g.box([m1 - m0 - 0.06, 0.018, 0.008], [0, 0, 0])
    const qf = [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
    lput('motor', g.transform(fin, { rotate: qf, translate: [(m0 + m1) / 2, S + 0.105 * Math.cos(a), 0.105 * Math.sin(a)] }))
  }
  lput('motor', g.lathe([[0, m1], [0.092, m1], [0.095, m1 + 0.01], [0.095, m1 + 0.08], [0.06, m1 + 0.1], [0, m1 + 0.1]], { axis: 'x', segments: 32, center: [0, S, 0] }))
  lput('grate', g.cylinder(0.05, 0.004, [m1 + 0.1, S, 0], { axis: 'x', segments: 20 }))
  lb('motor', [0.11, 0.08, 0.12], [0.31, S + 0.135, 0], 0.01)
  lc('black', 0.014, 0.03, [0.31, S + 0.135, 0.07], 'z', 12)
  for (const x of [0.22, 0.44]) lb('motor', [0.05, S - 0.21 - 0.06, 0.24], [x, (S - 0.06 + 0.21) / 2, 0], 0.005)
  lb('alu', [0.07, 0.04, 0.004], [0.36, S + 0.02, 0.107])
  // the bearing housing's vibration sensor (P-101's accelerometer)
  if (name === 'P101') {
    lc('stainless', 0.012, 0.04, [-0.1, S + 0.075, 0], 'y', 12)
    lc('black', 0.004, 0.08, [-0.1, S + 0.12, 0.03], 'z', 6)
  }
  // map the set into the plant (scale, turn, move)
  const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { scale: k, rotate: q, translate: at }))
  // local control station on a post at the motor end, facing the front: start, stop and the run lamp (a rig link)
  const [sx, sz] = spec.station
  box('galv', [0.04, 1.05, 0.04], [sx, 0.525, sz - 0.05])
  bbox('white', [0.13, 0.2, 0.08], [sx, 1.1, sz], 0.008)
  cyl('green', 0.012, 0.02, [sx - 0.03, 1.06, sz + 0.045], 'z', 16)
  cyl('red', 0.012, 0.02, [sx + 0.03, 1.06, sz + 0.045], 'z', 16)
  // the coupling, on the hub: two half-couplings, the spacer, and a white stripe that shows it turning
  const ck = k
  const half = (x0, x1) => g.lathe([[0, x0], [0.045, x0], [0.045, x1], [0, x1]], { axis: 'x', segments: 24 })
  const coupling = g.transform(g.merge(half(-0.07, -0.025), half(0.015, 0.06), g.cylinder(0.018, 0.17, [0, 0, 0], { axis: 'x', segments: 12 })), { scale: ck })
  const stripe = g.transform(g.box([0.1, 0.012, 0.014], [0, 0.046, 0]), { scale: ck })
  return [
    { desc: coupling, material: 'stainless', link: `${name}Hub` },
    { desc: stripe, material: 'yellow', link: `${name}Hub` },
  ]
}

/**
 * P-302, a small diaphragm metering pump on its stand: gearbox housing, motor with a fan turning on the hub (seen
 * through the rig's translucent cowl), the dosing head with its suction and discharge valves, and the stroke knob.
 * Out: the hub MeshParts (the fan).
 */
function dosingPump(g, put, cyl, box, bbox, name, spec) {
  const [x, y, z] = spec.at
  bbox('pumpBlue', [0.14, 0.14, 0.12], [x, y + 0.1, z], 0.01)
  box('pumpBlue', [0.3, 0.02, 0.16], [x - 0.04, y + 0.01, z])
  put('motor', g.lathe([[0, -0.21], [0.04, -0.21], [0.045, -0.2], [0.045, -0.08], [0.04, -0.07], [0, -0.07]], { axis: 'x', segments: 24, center: [x, y + 0.1, z] }))
  // dosing head: a translucent-look PVDF body with a bolt ring
  put('white', g.lathe([[0, 0.07], [0.06, 0.07], [0.065, 0.08], [0.065, 0.1], [0.05, 0.115], [0, 0.115]], { axis: 'x', segments: 28, center: [x, y + 0.1, z] }))
  for (let i = 0; i < 6; i++) {
    const a = (i * 2 * PI) / 6
    cyl('stainless', 0.006, 0.05, [x + 0.095, y + 0.1 + 0.05 * Math.sin(a), z + 0.05 * Math.cos(a)], 'x', 8)
  }
  cyl('white', 0.016, 0.05, [x + 0.09, y + 0.035, z], 'y', 14)
  cyl('white', 0.016, 0.05, [x + 0.09, y + 0.165, z], 'y', 14)
  // stroke-length knob with its scale
  cyl('black', 0.028, 0.03, [x - 0.02, y + 0.185, z], 'y', 24)
  box('white', [0.004, 0.032, 0.03], [x - 0.02, y + 0.186, z + 0.015])
  // the fan on the hub, four blades
  const blades = []
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2
    blades.push(g.transform(g.box([0.01, 0.075, 0.016], [0, 0.0375, 0]), { rotate: [Math.sin(a / 2), 0, 0, Math.cos(a / 2)] }))
  }
  return [{ desc: g.merge(...blades, g.cylinder(0.012, 0.02, [0, 0, 0], { axis: 'x', segments: 12 })), material: 'yellow', link: `${name}Hub` }]
}

/** Every pipe run, with a flange pair wherever a run meets an inline item. */
function piping(g, put) {
  for (const run of Object.values(RUNS)) {
    put(run.mat, g.sweep(circle(run.r), bendPath(run.pts, run.r > PIPE_R ? BEND * 1.25 : BEND), { caps: true, frame: 'transport' }))
  }
  // pipe supports under the long overhead runs: a galvanised post with a U-bolt saddle
  const supports = [[-2.35, 1.15, 0], [-1.55, 1.15, 0.0], [F201_X + 0.6, 1.25, BW_Z], [P202_X - 1.0, 1.25, BW_Z], [T301_RISER_X - 0.25, 0.82, 0], [SLAB.x0 + 0.5, 0.4, 0]]
  for (const [x, y, z] of supports) {
    put('galv', g.box([0.05, y - PIPE_R - 0.02, 0.05], v8([x, (y - PIPE_R - 0.02) / 2, z])))
    put('galv', g.box([0.12, 0.01, 0.12], v8([x, 0.035, z])))
    put('galv', g.box([0.1, 0.012, 0.08], v8([x, y - PIPE_R - 0.014, z])))
  }
  // the drain tundish both waste lines fall into
  const [tx, , tz] = N.tundish
  put('galv', g.lathe([[0, 0.04], [0.04, 0.04], [0.14, 0.3], [0, 0.3]], { segments: 24, center: [tx, 0, tz] }))
  put('grate', g.cylinder(0.13, 0.006, v8([tx, 0.302, tz]), { segments: 24 }))
  put('galv', g.cylinder(0.035, 0.04, [tx, 0.02, tz], { segments: 14 }))
}

/**
 * The actuated valves (XV-101, XV-201, XV-202: wafer butterfly bodies with pneumatic rack-and-pinion actuators,
 * position indicators and solenoids), the flow, pressure and temperature transmitters, the level radars, the filter's
 * DP cell and the analysers. In: the builder and the bucket helpers.
 */
function valvesAndInstruments(g, put, cyl, box, bbox, flange) {
  // butterfly valves, the run along `axis`
  const xv = (p, axis) => {
    cyl('pumpBlue', 0.072, 0.05, p, axis, 24)
    const off = (d) => {
      const q = p.slice()
      q[{ x: 0, y: 1, z: 2 }[axis]] += d
      return q
    }
    flange(off(-0.035), axis)
    flange(off(0.035), axis)
    cyl('pumpBlue', 0.02, 0.1, [p[0], p[1] + 0.11, p[2]])
    box('galv', [0.09, 0.012, 0.09], [p[0], p[1] + 0.16, p[2]])
    const along = axis === 'x' ? [0.2, 0.08, 0.09] : [0.09, 0.08, 0.2]
    bbox('alu', along, [p[0], p[1] + 0.21, p[2]], 0.01)
    const ends = axis === 'x' ? [[0.012, 0.085, 0.095], 0.1, 'x'] : [[0.095, 0.085, 0.012], 0.1, 'z']
    for (const s of [-1, 1]) box('black', ends[0], ends[2] === 'x' ? [p[0] + s * ends[1], p[1] + 0.21, p[2]] : [p[0], p[1] + 0.21, p[2] + s * ends[1]])
    // limit switch box and its yellow dome
    bbox('black', [0.08, 0.05, 0.07], [p[0], p[1] + 0.275, p[2]], 0.006)
    cyl('yellow', 0.026, 0.03, [p[0], p[1] + 0.315, p[2]], 'y', 20)
    // solenoid valve on the actuator's front
    bbox('black', [0.04, 0.05, 0.03], [p[0] + (axis === 'x' ? 0.04 : 0.06), p[1] + 0.21, p[2] + (axis === 'x' ? 0.06 : 0.0)], 0.004)
  }
  xv(XV101_AT, 'x')
  xv(XV201_AT, 'x')
  xv(XV202_AT, 'z')

  // a transmitter head: a two-compartment housing on a neck, its display facing +Z
  const head = (p) => {
    cyl('white', 0.045, 0.1, p, 'z', 24)
    cyl('white', 0.048, 0.015, [p[0], p[1], p[2] + 0.05], 'z', 24)
    cyl('black', 0.034, 0.004, [p[0], p[1], p[2] + 0.06], 'z', 24)
    cyl('white', 0.048, 0.015, [p[0], p[1], p[2] - 0.05], 'z', 24)
    cyl('stainless', 0.01, 0.03, [p[0] + 0.05, p[1], p[2]], 'x', 10)
  }
  const neck = (from, to) => cyl('stainless', 0.012, Math.abs(to - from[1]), [from[0], (from[1] + to) / 2, from[2]])

  // FT-101: a magnetic flowmeter spool on the discharge run, converter on top
  cyl('pumpBlue', 0.075, 0.2, FT101_AT, 'x', 28)
  flange([FT101_AT[0] - 0.11, FT101_AT[1], 0], 'x')
  flange([FT101_AT[0] + 0.11, FT101_AT[1], 0], 'x')
  neck([FT101_AT[0], FT101_AT[1] + 0.07, 0], FT101_AT[1] + 0.2)
  head([FT101_AT[0], FT101_AT[1] + 0.24, 0.0])
  // PT-101 on the discharge just after the bend, with its isolating valve
  const pt = [N.p101Discharge[0] + 0.12, 1.15, 0]
  neck([pt[0], pt[1] + PIPE_R, 0], pt[1] + 0.18)
  cyl('red', 0.014, 0.05, [pt[0], pt[1] + 0.09, 0.02], 'z', 10)
  head([pt[0], pt[1] + 0.22, 0])
  // TT-101 in a thermowell on the suction line
  const tt = [N.t101Out[0] + 0.55, PUMP_SHAFT, 0]
  neck([tt[0], tt[1] + PIPE_R, 0], tt[1] + 0.12)
  cyl('white', 0.035, 0.07, [tt[0], tt[1] + 0.16, 0], 'y', 20)
  // LT-101 and LT-301: radar transmitters on roof nozzles
  const radar = (p) => {
    cyl('galv', 0.075, 0.02, [p[0], p[1] + 0.01, p[2]])
    cyl('stainless', 0.04, 0.1, [p[0], p[1] + 0.07, p[2]])
    head([p[0], p[1] + 0.17, p[2]])
  }
  radar([T101_X + 0.25, PLINTH_H + T101_H + 0.1, 0])
  radar([T301_X - T301_R * 0.5, PLINTH_H + T301_H + 0.18, T301_Z])
  // LT-302: an ultrasonic sensor on the hypochlorite tank's boss
  const l302 = [T302_X + 0.12, T302_BASE + T302_H + 0.06, SKID_Z]
  cyl('black', 0.035, 0.08, [l302[0], l302[1] + 0.04, l302[2]], 'y', 18)
  cyl('white', 0.045, 0.07, [l302[0], l302[1] + 0.12, l302[2]], 'y', 18)
  // DPT-201: a DP cell on a bracket on the filter's front, impulse lines up to the inlet and down to the outlet
  const dp = [F201_X + 0.3, 1.32, F201_R + 0.12]
  box('galv', [0.08, 0.2, 0.012], [dp[0], dp[1], dp[2] - 0.08])
  bbox('stainless', [0.09, 0.07, 0.07], [dp[0], dp[1] - 0.07, dp[2] - 0.03], 0.006)
  head([dp[0], dp[1] + 0.03, dp[2]])
  for (const [y, s] of [[1.9, 1], [0.86, -1]]) {
    const path = bendPath([[dp[0] + s * 0.03, dp[1] - 0.07, dp[2] - 0.03], [dp[0] + s * 0.03, y, dp[2] - 0.03], [dp[0] + s * 0.03, y, F201_R * 0.4]], 0.04)
    put('stainless', g.sweep(circle(0.005, 8), path, { caps: true, frame: 'transport' }))
  }
  // pressure gauges on the filter inlet and outlet
  for (const p of [[N.f201In[0] - 0.12, N.f201In[1] + PIPE_R, 0], [N.f201Out[0] + 0.1, N.f201Out[1] + PIPE_R, 0]]) {
    neck(p, p[1] + 0.08)
    cyl('black', 0.04, 0.03, [p[0], p[1] + 0.12, p[2] + 0.005], 'z', 24)
    cyl('white', 0.034, 0.032, [p[0], p[1] + 0.12, p[2] + 0.006], 'z', 24)
  }
  // AIT-201: a turbidimeter on a stand behind the filtered-water line, fed by a sample tube
  analyserStand(g, put, box, bbox, [0.45, 0, -0.35], 1, [[0.45, 0.82, 0], 0.82])
  // AIT-301 / AIT-302: chlorine and pH analysers on a panel by the demand line
  analyserStand(g, put, box, bbox, [N.t301Demand[0] + 0.75, 0, 0.7], 2, [[N.t301Demand[0] + 0.75, PUMP_SHAFT, 0], PUMP_SHAFT])
}

/**
 * An analyser panel: a stainless backboard on two posts, `count` analyser housings with dark screens, and the sample
 * tube from the process line. In: the builder, buckets, the panel's foot, the analyser count, [tap point, tap y].
 */
function analyserStand(g, put, box, bbox, at, count, tap) {
  const [x, , z] = at
  const w = 0.3 + 0.3 * count
  for (const s of [-1, 1]) box('galv', [0.05, 1.6, 0.05], [x + (s * w) / 2, 0.8, z])
  box('stainless', [w + 0.1, 0.9, 0.012], [x, 1.1, z + 0.03])
  for (let i = 0; i < count; i++) {
    const cx = x - w / 2 + 0.3 * (i + 0.5) + 0.15
    bbox('white', [0.22, 0.28, 0.1], [cx, 1.2, z + 0.09], 0.01)
    box('black', [0.15, 0.09, 0.004], [cx, 1.26, z + 0.142])
    box('pumpBlue', [0.06, 0.15, 0.06], [cx, 0.86, z + 0.07])
  }
  // sample tube: up from the tap, across to the panel, into the first flow cell
  const [p, y] = tap
  const path = bendPath([[p[0], y + PIPE_R, p[2]], [p[0], y + 0.15, p[2]], [p[0], y + 0.15, z + 0.12], [x - w / 2 + 0.3, y + 0.15, z + 0.12], [x - w / 2 + 0.3, 0.8, z + 0.12]].filter((q, i, a) => i === 0 || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1], q[2] - a[i - 1][2]) > 1e-6), 0.05)
  put('white', g.sweep(circle(0.006, 8), path, { caps: true, frame: 'transport' }))
}

/** The local control panel's plinth (the cabinet itself is the downloaded model on the rig). */
function lcpPlinth(box) {
  box('concrete', [0.62, 0.1, 0.52], [LCP[0], 0.05, LCP[2]])
}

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
  geometry(g) {
    return plantGeometry(g)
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
