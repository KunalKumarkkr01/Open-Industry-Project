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
// the instruments' needles, indicators, LEDs and live tag bubbles (../_shared/wtpInstruments.js)

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.

// ---- from ../_shared/wtpPhysics.js ----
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
function dailyFactor(t, period, swing, phase) {
  if (!(period > 0)) return 1
  return 1 + swing * Math.sin((2 * Math.PI * t) / period + phase)
}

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
function filterMediaA20() {
  const W = WTP
  const mu = waterViscosity(20)
  const vPerLpm = 1 / 60000 / W.FILTER_AREA_M2
  const dEff = W.SAND_PSI * W.SAND_D_M
  const perV = (180 * mu * (1 - W.SAND_EPS) ** 2) / (W.RHO * W.G * W.SAND_EPS ** 3 * dEff * dEff)
  return perV * vPerLpm * W.SAND_DEPTH_M * W.BAR_PER_M
}

/**
 * The deposit as the head loss sees it.
 * In: sigma (recoverable deposit, g/m2), sigmaIrr (irrecoverable residual, g/m2), fouling (0..1). Out: g/m2.
 * Fouled media (mudballs, cracks) cost more head per gram. Used by filterDp and the breakthrough.
 */
function effectiveDeposit(sigma, sigmaIrr, fouling) {
  return Math.max(0, sigma) * (1 + WTP.FOULING_GAIN * Math.max(0, fouling)) + Math.max(0, sigmaIrr)
}

/**
 * F-201's head-loss law split into its two terms.
 * In: sigmaEff (g/m2), water temperature (°C). Out: { a, b } with dP = a Q + b Q^2 (bar, Q in l/min). The media term
 * a is laminar (Carman-Kozeny, mu(T)) and grows with the deposit (Ives); the nozzles and pipework are b Q^2.
 * Example: at sigma 0 and 20 °C, a * 125 is about 0.1 bar and b * 125^2 about 0.02. Used by the operating point.
 */
function filterCoefficients(sigmaEff, tC) {
  const a = filterMediaA20() * (waterViscosity(tC) / waterViscosity(20)) * (1 + WTP.FILTER_BETA * Math.max(0, sigmaEff))
  return { a, b: WTP.FILTER_NOZZLE_K }
}

/**
 * F-201's differential pressure.
 * In: flow (l/min), sigmaEff (g/m2), water temperature (°C). Out: bar. Example: filterDp(125, 0, 28.5) is about
 * 0.1 bar (a clean bed); filterDp(62.5, s, T) / filterDp(125, s, T) lies between 0.4 and 0.5, mostly laminar.
 */
function filterDp(flow, sigmaEff, tC) {
  const { a, b } = filterCoefficients(sigmaEff, tC)
  return a * flow + b * flow * flow
}

/**
 * The fluidised bed's pressure drop during a backwash.
 * In: nothing. Out: bar. dP = (rho_s - rho) (1 - eps) g L, the bed's buoyant weight per area, constant once the
 * bed is fluidised (Kunii and Levenspiel, Fluidization Engineering, ch. 3). About 0.066 bar for this bed.
 * Used for DPT201 during a backwash, where the flow runs upward and the reading's sign reverses.
 */
function fluidisedBedDp() {
  const W = WTP
  return ((W.SAND_RHO - W.RHO) * (1 - W.SAND_EPS) * W.G * W.SAND_DEPTH_M) / 1e5
}

/**
 * The backwash flow at the default rate.
 * In: the rate (m/h, default BACKWASH_RATE_M_H). Out: l/min through F-201. Example: 40 m/h is about 424 l/min.
 */
function backwashLpm(rateMh) {
  return ((rateMh ?? WTP.BACKWASH_RATE_M_H) * WTP.FILTER_AREA_M2 * 1000) / 60
}

/**
 * The resistance of a discharge branch through a valve.
 * In: the valve position (0..1). Out: K in bar per (l/min)^2 for the pipe and the valve, Infinity when shut.
 * Used to combine XV-201 (to T-301) and XV-202 (to drain), which leave F-201 at the same elevation.
 */
function branchK(pos) {
  if (!(pos > 0)) return Infinity
  return WTP.K_DOWN + WTP.XV_K * (1 / (pos * pos) - 1)
}

/**
 * The suction strainer's loss coefficient.
 * In: clog (0 clean .. 1 blocked). Out: bar per (l/min)^2. A screen's loss grows as 1 / (open area)^2 (Idelchik,
 * Handbook of Hydraulic Resistance, ch. 8). Used in the suction line, where it lowers NPSHa.
 */
function strainerK(clog) {
  const open = 1 - WTP.STRAINER_BLOCK * wtpClamp(clog, 0, 1)
  return WTP.K_STRAINER_CLEAN / (open * open)
}

/**
 * Minimum submergence over P-101's suction outlet.
 * In: flow (l/min). Out: metres of water. ANSI/HI 9.8: S = D (1 + 2.3 Fr), Fr = v / sqrt(g D). Example: at 125 l/min
 * through DN50 it is about 0.22 m. Below it the vortex draws air (airEntrainment).
 */
function minSubmergence(flow) {
  const D = WTP.SUCTION_D_M
  const v = flow / 60000 / ((Math.PI * D * D) / 4)
  return D * (1 + (2.3 * v) / Math.sqrt(WTP.G * D))
}

/**
 * The air fraction P-101 draws at a level.
 * In: levelM (T-101's depth over its outlet), flow (l/min). Out: 0 (none) .. 1 (the tank is dry).
 * It rises linearly from 0 at the minimum submergence to 1 at an empty tank. Used to cut the head and the power.
 */
function airEntrainment(levelM, flow) {
  const S = minSubmergence(Math.max(flow, 60))
  return wtpClamp((S - levelM) / S, 0, 1)
}

/**
 * Net positive suction head available.
 * In: levelM (m over T-101's outlet), flow (l/min), water temperature (°C), strainer clog (0..1). Out: metres.
 * NPSHa = (p_atm - p_v(T)) / (rho g) + level + z0 - suction losses (HI 9.6.1). Example: 1 m of water at 125 l/min
 * and 28.5 °C gives about 10.8 m.
 */
function npshAvailable(levelM, flow, tC, strainerClog) {
  const W = WTP
  const headM = ((W.ATM_KPA - vapourPressureKpa(tC)) * 1000) / (W.RHO * W.G)
  const lossBar = (W.K_SUCT_LINE + strainerK(strainerClog)) * flow * flow
  return headM + Math.max(0, levelM) + W.SUCTION_Z0_M - lossBar / W.BAR_PER_M
}

/**
 * Net positive suction head required.
 * In: flow (l/min), speed (fraction). Out: metres. NPSHr = s^2 (A + B (Q/s)^2), scaled by the affinity laws (HI 9.6.1).
 * Example: at full speed and 175 l/min it is about 2.2 m.
 */
function npshRequired(flow, speed) {
  const s = Math.max(speed, 0.05)
  const q = flow / s
  return s * s * (WTP.NPSHR_A_M + WTP.NPSHR_B * q * q)
}

/**
 * How hard the pump would cavitate at an NPSH margin, once developed.
 * In: margin (m, NPSHa - NPSHr). Out: 0 (none) to 1 (full). stepPlant lags it by CAV_TAU_S.
 */
function cavitationIntensity(margin) {
  return wtpClamp((WTP.CAV_ONSET_M - margin) / (WTP.CAV_ONSET_M - WTP.CAV_FULL_M), 0, 1)
}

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
function pumpOperatingPoint(o) {
  const W = WTP
  const s = wtpClamp(o.speed, 0, 1.2)
  const f = headFactor(o.cav ?? 0, o.air ?? 0)
  const level = Math.max(0, o.levelM)
  const suctionStatic = (level + W.SUCTION_Z0_M) * W.BAR_PER_M
  const kSuct = W.K_SUCT_LINE + strainerK(o.strainer ?? 0)
  const k1 = branchK(o.xv201 ?? 1)
  const k2 = branchK(o.xv202 ?? 0)
  const c1 = Number.isFinite(k1) ? 1 / Math.sqrt(k1) : 0
  const c2 = Number.isFinite(k2) ? 1 / Math.sqrt(k2) : 0
  const shutoff = f * W.P101_H0_BAR * s * s
  if (c1 + c2 <= 0 || s <= 0) {
    return { flow: 0, head: shutoff, discharge: suctionStatic + shutoff, suction: suctionStatic, toWaste: 0, kDown: Infinity }
  }
  const kDown = 1 / ((c1 + c2) * (c1 + c2))
  const fc = filterCoefficients(o.sigmaEff ?? 0, o.tempC ?? W.RAW_TEMP_C)
  const hst = W.T301_INLET_Z_M * W.BAR_PER_M - suctionStatic
  const A = kSuct + fc.b + kDown + f * W.P101_KP
  const B = fc.a
  const C = hst - shutoff
  let flow = 0
  if (C < 0) flow = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A)
  const head = shutoff - f * W.P101_KP * flow * flow
  const suction = suctionStatic - kSuct * flow * flow
  return { flow, head, discharge: suction + head, suction, toWaste: flow * (c2 / (c1 + c2)), kDown }
}

/**
 * P-101's shaft power.
 * In: speed (fraction), flow (l/min), air (0..1). Out: W. P = (1 - air) (s^3 P_SH0 + s^2 C_SH Q): it rises with flow at
 * a fixed speed (a radial pump, Karassik §2.1) and follows the affinity laws; air lightens the fluid toward a no-load
 * pump. Example: at S_NOM and 125 l/min about 370 W.
 */
function pumpShaftPower(speed, flow, air) {
  const s = Math.max(0, speed)
  return (1 - wtpClamp(air ?? 0, 0, 1)) * (s * s * s * WTP.PUMP_P_SH0 + s * s * WTP.PUMP_C_SH * Math.max(0, flow))
}

/**
 * P-101's motor-side electrical values.
 * In: speed (fraction), running, shaft power (W), bearing (0..1), supply (the supply voltage factor, about 1).
 * Out: { voltage (V), current (A), powerW (P_el), pf, lossW (heat in the motor body) }. V = V_N s supply (V/f);
 * P_el = P_shaft + NOLOAD_W s + K_CU I^2 with I^2 = I_act^2 + I_MAG^2 and I_act = P_el / (sqrt3 V), solved in
 * closed form. So sqrt3 V I pf = P_el exactly (IEC 60034-1; Chapman ch. 6). Example: the normal point draws 2.4 A.
 */
function motorElectrical(speed, running, shaftW, bearing, supply) {
  if (!running || speed <= 0) return { voltage: 0, current: 0, powerW: 0, pf: 0, lossW: 0 }
  const W = WTP
  const s = Math.max(speed, 0.02)
  const voltage = W.MOTOR_V_N * s * (supply ?? 1)
  const bearingRise = W.BEARING_CURRENT * wtpClamp((bearing - W.BEARING_CURRENT_ONSET) / (1 - W.BEARING_CURRENT_ONSET), 0, 1)
  const fixed = shaftW * (1 + bearingRise) + W.MOTOR_NOLOAD_W * s + W.MOTOR_K_CU * W.MOTOR_I_MAG * W.MOTOR_I_MAG
  const a = W.MOTOR_K_CU / (3 * voltage * voltage)
  const disc = 1 - 4 * a * fixed
  const powerW = disc > 0 ? (1 - Math.sqrt(disc)) / (2 * a) : 1 / (2 * a)
  const iAct = powerW / (Math.sqrt(3) * voltage)
  const current = Math.sqrt(iAct * iAct + W.MOTOR_I_MAG * W.MOTOR_I_MAG)
  const bearingHeat = W.BEARING_HEAT_W * s * wtpClamp((bearing - W.BEARING_HEAT_ONSET) / (1 - W.BEARING_HEAT_ONSET), 0, 1)
  const lossW = powerW - shaftW + bearingHeat
  return { voltage, current, powerW, pf: iAct / current, lossW }
}

/**
 * The motor body's thermal resistance at a speed.
 * In: speed (fraction, 0 when stopped). Out: K/W. The shaft fan's cooling falls with speed to natural convection.
 */
function motorThermalR(speed) {
  return WTP.MOTOR_R0_K_PER_W / (WTP.MOTOR_FAN_MIN + (1 - WTP.MOTOR_FAN_MIN) * wtpClamp(speed, 0, 1))
}

/**
 * One step of the motor body's thermal first-order model, discretised exactly.
 * In: the temperature now (°C), ambient (°C), the heat (W), the speed (fraction), dt (s). Out: the temperature
 * after dt. Steady state is ambient + R(s) * heat, reached with time constant C R(s), so a stopped motor cools
 * slowly (a lumped TEFC body).
 */
function motorTempStep(temp, ambient, heatW, speed, dt) {
  const R = motorThermalR(speed)
  return lag(temp, ambient + R * heatW, WTP.MOTOR_C_J_PER_K * R, dt)
}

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
function filterPass(sigmaEff) {
  const over = Math.max(0, sigmaEff - WTP.BREAK_SIGMA) / WTP.BREAK_SIGMA
  return wtpClamp(WTP.FILTER_PASS_CLEAN + WTP.BREAK_GAIN * over * over, 0, 1)
}

/**
 * The filtered water's turbidity.
 * In: raw turbidity (NTU), sigmaEff (g/m2), ripening (0..1, 1 just after a backwash). Out: NTU after F-201: the
 * share the bed passes plus the ripening remnant. Example: right after a backwash at 5 NTU raw, about 0.68 NTU.
 */
function filteredTurbidity(raw, sigmaEff, ripening) {
  return raw * filterPass(sigmaEff) + WTP.RIPEN_NTU * wtpClamp(ripening, 0, 1)
}

/**
 * One step of F-201's deposit.
 * In: { sigma, sigmaIrr } (g/m2), flow filtered (l/min), raw turbidity (NTU), pass (0..1), fouling (0..1),
 * backwashing, dt. Out: { sigma, sigmaIrr, capturedG, liftedG } after dt. Filtering captures Q C (1 - pass), with
 * C = TSS_PER_NTU NTU (mg/L), spread over the bed area. A backwash lifts the recoverable deposit with time constant
 * BACKWASH_TAU_S, and fouling keeps FOULING_IRR * fouling of what it lifts as an irrecoverable residual.
 * Example: 125 l/min of 5 NTU captures about 55 g/h, 86 g/m2 an hour.
 */
function depositStep(dep, flow, ntu, pass, fouling, backwashing, dt) {
  const W = WTP
  if (backwashing) {
    const lifted = dep.sigma * (1 - Math.exp(-dt / W.BACKWASH_TAU_S))
    const kept = lifted * W.FOULING_IRR * wtpClamp(fouling, 0, 1)
    return { sigma: dep.sigma - lifted, sigmaIrr: dep.sigmaIrr + kept, capturedG: 0, liftedG: (lifted - kept) * W.FILTER_AREA_M2 }
  }
  const capturedG = (Math.max(0, flow) / 60) * W.TSS_PER_NTU * Math.max(0, ntu) * (1 - pass) * dt / 1000
  return { sigma: dep.sigma + capturedG / W.FILTER_AREA_M2, sigmaIrr: dep.sigmaIrr, capturedG, liftedG: 0 }
}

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
function chlorineDecayPerS(tC) {
  return (WTP.CL_K20_PER_H * Math.pow(WTP.CL_THETA, tC - 20)) / 3600
}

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
function normalPoint(o) {
  const W = WTP
  const opt = o || {}
  const speed = opt.speed ?? W.S_NOM
  const tempC = opt.tempC ?? W.RAW_TEMP_C
  const op = pumpOperatingPoint({ speed, levelM: opt.levelM ?? 1.2, sigmaEff: opt.sigma ?? START_SIGMA, tempC, xv201: 1, xv202: 0 })
  const shaftW = pumpShaftPower(speed, op.flow, 0)
  const e = motorElectrical(speed, true, shaftW, 0, 1)
  return { speed, flow: op.flow, head: op.head, discharge: op.discharge, current: e.current, voltage: e.voltage, powerW: e.powerW, pf: e.pf, shaftW, lossW: e.lossW, tmot: W.AMBIENT_C + motorThermalR(speed) * e.lossW }
}

// the deposit a run starts with: mid-run at 5 NTU, so P-101 starts at the normal point (g/m2)
const START_SIGMA = 1500

/**
 * A fresh plant state.
 * In: init { t101Pct, t301Pct, t302Pct, chlorine (mg/L), sigma (g/m2), alkalinity, tempC } (missing fields take
 * defaults), and rng, from which the run draws its healthy vibration baseline and its instruments' calibration errors.
 * Out: the state object stepPlant advances. The part makes one at its first tick.
 */
function createPlantState(init, rng) {
  const W = WTP
  const o = init || {}
  const r = rng || (() => 0.5)
  const v101 = W.T101_AREA_M2 * W.T101_HEIGHT_M * 1000
  const v301 = W.T301_AREA_M2 * W.T301_HEIGHT_M * 1000
  const t301 = (v301 * wtpClamp(o.t301Pct ?? 60, 0, 100)) / 100
  const cl = o.chlorine ?? 1.0
  const carb = rawCarbonate(o.alkalinity ?? W.ALKALINITY_MG, W.PH_RAW)
  const sigma = o.sigma ?? START_SIGMA
  const np = normalPoint({ sigma })
  const vibBaseline = W.VIB_BASE_MIN_G + (W.VIB_BASE_MAX_G - W.VIB_BASE_MIN_G) * r()
  // one calibration error per instrument, within half its accuracy (a transmitter inside its datasheet)
  const bias = {}
  for (const k of Object.keys(W.IND.ACC)) bias[k] = (2 * r() - 1) * 0.5 * W.IND.ACC[k]
  const ph = W.PH_RAW
  return {
    t: 0,
    v101: (v101 * wtpClamp(o.t101Pct ?? 60, 0, 100)) / 100,
    v301: t301,
    v302: (W.T302_VOLUME_L * wtpClamp(o.t302Pct ?? 80, 0, 100)) / 100,
    clMass: cl * t301,
    baseEq: 0,
    carb,
    clLine: { buf: [cl], acc: 0 },
    clSensed: cl,
    phSensed: ph,
    ntuSensed: W.RAW_TURBIDITY_NTU * filterPass(sigma),
    sigma,
    sigmaIrr: 0,
    ripen: 0,
    xv101: 0,
    xv201: 1,
    xv202: 0,
    p101Speed: np.speed,
    p202Speed: 0,
    tmot: np.tmot,
    vibBaseline,
    bias,
    cav: 0,
    air: 0,
    gasLocked: false,
    burst: 0,
    supply: 0,
    vibEst: 0,
    wasBackwashing: false,
    skabNoise: { flow: 0, tmot: 0, temp: 0 },
    p101Angle: 0,
    p202Angle: 0,
    p302Angle: 0,
    // running totals for the balances (L and mg): what came in, what left by each path
    totals: { raw: 0, demand: 0, backwash: 0, waste: 0, over101: 0, over301: 0, pumped: 0, toT301: 0, dosed: 0, decayed: 0, demanded: 0, clLeft: 0 },
    // the true values of the last step, for the transmitters, the TRUTH_ tags and the visuals
    out: null,
  }
}

/**
 * Advance the plant by dt.
 * In: the state, cmd { xv101, p101Run, p101SpeedPct, xv201, xv202, p202Run, p302Run, p302SpeedPct }, sim { bearing,
 * imbalance, strainer, fouling, p302Wear, rawTurbidity, waterTemp }, env { rawInflowLpm, demandLpm, dayS,
 * backwashRateMh, alkalinity }, dt, rng. Out: the true process values of this step (also kept on state.out). The part
 * calls this once per tick, then reports these values through transmitterValues.
 */
function stepPlant(state, cmd, sim, env, dt, rng) {
  const W = WTP
  const t = state.t + dt
  state.t = t
  const day = env.dayS ?? W.DAY_S
  const tot = state.totals

  // water temperature: the daily swing, or the SIM_WATER_TEMP override (process change)
  const tempC = sim.waterTemp ? sim.waterTemp : W.RAW_TEMP_C + W.RAW_TEMP_SWING_C * Math.sin((2 * Math.PI * t) / day - Math.PI / 2)

  // valves stroke at a fixed rate toward their command
  state.xv101 = slew(state.xv101, cmd.xv101 ? 1 : 0, 1 / W.VALVE_STROKE_S, dt)
  state.xv201 = slew(state.xv201, cmd.xv201 ? 1 : 0, 1 / W.VALVE_STROKE_S, dt)
  state.xv202 = slew(state.xv202, cmd.xv202 ? 1 : 0, 1 / W.VALVE_STROKE_S, dt)

  // the VFDs ramp to their setpoints; the run command gates them
  const p101Target = cmd.p101Run ? wtpClamp(cmd.p101SpeedPct / 100, 0, 1) : 0
  state.p101Speed = slew(state.p101Speed, p101Target, W.VFD_RAMP_PER_S, dt)
  state.p202Speed = slew(state.p202Speed, cmd.p202Run ? 1 : 0, W.P202_RAMP_PER_S, dt)
  const p101On = !!cmd.p101Run && state.p101Speed > 0
  state.supply = wander(state.supply, { sigma: W.SUPPLY_SIGMA, tau: W.SUPPLY_TAU_S }, dt, rng)
  const supply = 1 + state.supply

  // F-201's deposit as the head loss sees it, and the backwash state
  const fouling = wtpClamp(sim.fouling ?? 0, 0, 1)
  const backwashing = state.p202Speed > 0.5
  const sigmaEff = effectiveDeposit(state.sigma, state.sigmaIrr, fouling)

  // P-101: the operating point with this step's cavitation and air states (each lags its own cause)
  const cap101 = W.T101_AREA_M2 * W.T101_HEIGHT_M * 1000
  const level101M = state.v101 / (W.T101_AREA_M2 * 1000)
  const strainer = wtpClamp(sim.strainer ?? 0, 0, 1)
  const opIn = { speed: state.p101Speed, levelM: level101M, sigmaEff, tempC, strainer, xv201: state.xv201, xv202: state.xv202, cav: state.cav, air: state.air }
  const op = p101On ? pumpOperatingPoint(opIn) : null
  const flowSolved = op ? op.flow : 0
  const npsha = npshAvailable(level101M, flowSolved, tempC, strainer)
  const npshr = npshRequired(flowSolved, state.p101Speed)
  const margin = npsha - npshr
  state.cav = lag(state.cav, p101On && flowSolved > 0 ? cavitationIntensity(margin) : 0, W.CAV_TAU_S, dt)
  if (p101On && state.air >= W.AIR_LOCK) state.gasLocked = true
  if (!p101On && airEntrainment(level101M, 0) === 0) state.gasLocked = false
  const airTarget = !p101On ? 0 : state.gasLocked ? 1 : airEntrainment(level101M, flowSolved)
  state.air = lag(state.air, airTarget, W.AIR_TAU_S, dt)

  // cavitation bursts: random onsets while cavitation is developing or clearing, each decaying over a second
  state.burst *= Math.exp(-dt / W.CAV_BURST_TAU_S)
  const transition = 4 * state.cav * (1 - state.cav)
  if (transition > 0.05 && rng() < W.CAV_BURST_PER_S * transition * dt) state.burst += W.CAV_BURST_G * (1 + rng())

  // T-101: raw inflow through XV-101, P-101's draw out, the weir over the rim
  const rawIn = (env.rawInflowLpm ?? W.RAW_INFLOW_LPM) * dailyFactor(t, day, W.RAW_INFLOW_SWING, 0) * state.xv101
  const s101 = tankStep(state.v101, rawIn, flowSolved, cap101, dt)
  state.v101 = s101.volume
  const flow = s101.outflow
  const toWaste = op && flowSolved > 0 ? flow * (op.toWaste / flowSolved) : 0
  const intoT301 = flow - toWaste

  // F-201: deposit, ripening and the filtered turbidity
  if (state.wasBackwashing && !backwashing) state.ripen = 1
  state.wasBackwashing = backwashing
  state.ripen *= Math.exp(-dt / W.RIPEN_TAU_S)
  const rawNtu = sim.rawTurbidity > 0 ? sim.rawTurbidity : W.RAW_TURBIDITY_NTU
  const pass = filterPass(sigmaEff)
  const turbidity = filteredTurbidity(rawNtu, sigmaEff, state.ripen)
  const dep = depositStep({ sigma: state.sigma, sigmaIrr: state.sigmaIrr }, flow, rawNtu, pass, fouling, backwashing, dt)
  state.sigma = dep.sigma
  state.sigmaIrr = dep.sigmaIrr
  const bwFlow = backwashLpm(env.backwashRateMh) * state.p202Speed

  // T-301: filtered water in, demand and the backwash draw out, the weir over the rim
  const cap301 = W.T301_AREA_M2 * W.T301_HEIGHT_M * 1000
  const demand = (env.demandLpm ?? W.DEMAND_LPM) * dailyFactor(t, day, W.DEMAND_SWING, 0)
  const s301 = tankStep(state.v301, intoT301, demand + bwFlow, cap301, dt)
  const leaving = s301.outflow
  const bwOut = leaving > 0 ? leaving * (bwFlow / (demand + bwFlow)) : 0

  // filter dP: forward through the bed while filtering; a fluidised bed upward during a backwash reads negative
  let filterDpBar = 0
  if (backwashing) filterDpBar = -(fluidisedBedDp() + W.FILTER_NOZZLE_K * bwOut * bwOut) * Math.min(1, state.p202Speed)
  else if (flow > 0) filterDpBar = filterDp(flow, sigmaEff, tempC)

  // chlorine: P-302 doses hypochlorite from T-302, its wear cutting the delivery; decay is Arrhenius in T
  const p302Frac = cmd.p302Run ? wtpClamp(cmd.p302SpeedPct / 100, 0, 1) * (1 - wtpClamp(sim.p302Wear ?? 0, 0, 1)) : 0
  const s302 = tankStep(state.v302, 0, W.P302_MAX_LPM * p302Frac, W.T302_VOLUME_L, dt)
  state.v302 = s302.volume
  const dose = s302.outflow * W.HYPO_MG_PER_L
  const clDemand = W.CL_DEMAND_BASE + W.CL_DEMAND_PER_NTU * turbidity
  const cl = chlorineStep(state.clMass, s301.volume, dose, intoT301, clDemand, leaving, chlorineDecayPerS(tempC), dt)
  state.clMass = cl.mass
  // the base NaOCl adds (eq), mixed and leaving with the water like the chlorine
  const baseIn = cl.dosed / 70906
  const baseConc = state.v301 > 1 ? state.baseEq / state.v301 : 0
  // the filtered water brings no added base, so it only dilutes
  state.baseEq = Math.max(0, state.baseEq + baseIn - baseConc * (leaving / 60) * dt)
  state.v301 = s301.volume
  const chlorine = state.v301 > 1 ? state.clMass / state.v301 : 0
  const phTank = phFromAlkalinity(state.carb.alkEq + (state.v301 > 1 ? state.baseEq / state.v301 : 0), state.carb.cT)
  const sampled = delayStep(state.clLine, chlorine, dt, W.CL_DEAD_S)
  state.clSensed = lag(state.clSensed, sampled, W.CL_ANALYSER_TAU_S, dt)
  state.phSensed = lag(state.phSensed, phTank, W.PH_ANALYSER_TAU_S, dt)
  state.ntuSensed = lag(state.ntuSensed, turbidity, W.NTU_ANALYSER_TAU_S, dt)

  // P-101 motor: shaft power from the delivered flow, electrical values on the motor side of the VFD
  const shaftW = p101On ? pumpShaftPower(state.p101Speed, flow, state.air) : 0
  const elec = motorElectrical(state.p101Speed, p101On, shaftW, sim.bearing ?? 0, supply)
  const dryHeat = p101On ? W.DRY_HEAT_W * state.air * state.p101Speed * state.p101Speed : 0
  state.tmot = motorTempStep(state.tmot, W.AMBIENT_C, elec.lossW + dryHeat, p101On ? state.p101Speed : 0, dt)
  const vib = vibration(state.p101Speed, p101On, state.vibBaseline, sim.bearing ?? 0, sim.imbalance ?? 0, state.cav, state.air, state.burst, t)
  state.vibEst = wander(state.vibEst, { sigma: W.VIB_EST_SIGMA, tau: W.VIB_EST_TAU_S }, dt, rng)
  const suctionStatic = (level101M + W.SUCTION_Z0_M) * W.BAR_PER_M
  const discharge = op ? op.suction + op.head : suctionStatic
  // the downstream system's pressure at the pump, for the consistency invariant (H2)
  const kDown = op ? op.kDown : Infinity
  const fc = filterCoefficients(sigmaEff, tempC)
  const systemDischarge = op && flow > 0 ? W.T301_INLET_Z_M * W.BAR_PER_M + (fc.b + kDown) * flow * flow + fc.a * flow : discharge

  // running totals (L, mg)
  const L = dt / 60
  tot.raw += rawIn * L
  tot.demand += (leaving - bwOut) * L
  tot.backwash += bwOut * L
  tot.waste += toWaste * L
  tot.over101 += s101.overflow * L
  tot.over301 += s301.overflow * L
  tot.pumped += flow * L
  tot.toT301 += intoT301 * L
  tot.dosed += cl.dosed
  tot.decayed += cl.decayed
  tot.demanded += cl.demanded
  tot.clLeft += cl.left

  // the impellers turn at their speed (about 48 rev/s at full speed is drawn slowed to 2 rev/s)
  state.p101Angle = (state.p101Angle + 2 * Math.PI * 2 * state.p101Speed * dt) % (2 * Math.PI)
  state.p202Angle = (state.p202Angle + 2 * Math.PI * 2 * state.p202Speed * dt) % (2 * Math.PI)
  state.p302Angle = (state.p302Angle + 2 * Math.PI * 1.5 * p302Frac * dt) % (2 * Math.PI)

  const out = {
    t,
    level101Pct: (100 * state.v101) / cap101,
    level301Pct: (100 * state.v301) / cap301,
    level302Pct: (100 * state.v302) / W.T302_VOLUME_L,
    level101M: state.v101 / (W.T101_AREA_M2 * 1000),
    level301M: state.v301 / (W.T301_AREA_M2 * 1000),
    flow,
    flowSolved,
    toWaste,
    intoT301,
    overflow101: s101.overflow,
    overflow301: s301.overflow,
    head: op ? op.head : 0,
    discharge,
    systemDischarge,
    cavitation: state.cav,
    air: state.air,
    npsha,
    npshr,
    npshMargin: margin,
    waterTemp: tempC,
    vib: vib.accG,
    vibVel: vib.velMmS,
    vibEst: state.vibEst,
    current: elec.current,
    voltage: elec.voltage,
    powerW: elec.powerW,
    pf: elec.pf,
    shaftW,
    tmot: state.tmot,
    filterDp: filterDpBar,
    sigma: state.sigma,
    sigmaIrr: state.sigmaIrr,
    sigmaEff,
    turbidity,
    turbiditySensed: state.ntuSensed,
    chlorine: state.clSensed,
    chlorineTank: chlorine,
    ph: state.phSensed,
    phTank,
    p101Speed: state.p101Speed,
    p101Running: p101On,
    xv101Open: state.xv101 >= W.LIMIT_SWITCH_AT,
    xv201Closed: state.xv201 <= 1 - W.LIMIT_SWITCH_AT,
    xv202Closed: state.xv202 <= 1 - W.LIMIT_SWITCH_AT,
    lshh101: state.v101 >= W.LSHH_AT * cap101,
    lshh301: state.v301 >= W.LSHH_AT * cap301,
    backwashing,
    backwashFlow: bwOut,
    demand: leaving - bwOut,
    rawInflow: rawIn,
    dose,
  }
  state.out = out
  return out
}

/**
 * Hold a transmitter's reading inside its signal range.
 * In: the tag, the value. Out: the value clamped to NAMUR NE43's 3.8-20.5 mA, as a fraction of the span.
 * Used for every REAL transmitter; a fault layer may still drive the reading past it (a wire break reads 0 mA).
 */
function saturate(tag, value) {
  const span = WTP.SPANS[tag]
  if (!span) return value
  const w = span[1] - span[0]
  return wtpClamp(value, span[0] - 0.0125 * w, span[0] + 1.03125 * w)
}

/**
 * The transmitter readings: the true values of the last step as each instrument reports them.
 * In: state (after stepPlant), rng, the instrument profile ('industrial' or 'skab'), dt (for the skab wanders).
 * Out: { LT101, FT101, ..., P101_VIB_VEL } by contract tag name, in engineering units. The physics is the same in
 * both profiles; only these readings differ. FT101 misreads two-phase flow in both (a magmeter's real behaviour).
 * The part writes these, and the fault layer may corrupt them after.
 */
function transmitterValues(state, rng, profile, dt) {
  const W = WTP
  const out = state.out
  const run = out.p101Running
  const skab = profile === 'skab'
  const b = state.bias
  const n = W.IND.NOISE
  const g = () => gauss(rng)
  const est = 1 + state.vibEst
  const twoPhase = Math.max(out.cavitation, out.air)
  const flowRead = out.flow * (1 - W.FT_TWO_PHASE * twoPhase)
  const r = {
    LT101: out.level101Pct + b.level + n.level * g(),
    FT101: flowRead * (1 + b.flowRel + n.flowRel * g()),
    PT101: out.discharge + b.pressure + n.pressure * g(),
    TT101: out.waterTemp + b.temp + n.temp * g(),
    P101_VIB: out.vib * (run ? est : 1),
    P101_VIB_VEL: out.vibVel * (run ? est : 1),
    P101_CUR: run ? out.current * (1 + b.curRel + n.curRel * g()) : 0,
    P101_VOLT: run ? out.voltage * (1 + b.voltRel + n.voltRel * g()) : 0,
    P101_TMOT: out.tmot + b.tmot + n.tmot * g(),
    DPT201: out.filterDp + b.dp + n.dp * g(),
    AIT201: out.turbiditySensed * (1 + b.ntuRel) + n.ntu * g(),
    LT301: out.level301Pct + b.level + n.level * g(),
    AIT301: out.chlorine + b.cl + n.cl * g(),
    AIT302: out.ph + b.ph + n.ph * g(),
    LT302: out.level302Pct + b.level + n.level * g(),
  }
  if (skab) {
    const S = W.SKAB
    const step = dt ?? 1
    state.skabNoise.flow = wander(state.skabNoise.flow, S.WANDER.flow, step, rng)
    state.skabNoise.tmot = wander(state.skabNoise.tmot, S.WANDER.tmot, step, rng)
    state.skabNoise.temp = wander(state.skabNoise.temp, S.WANDER.temp, step, rng)
    const p = out.discharge + S.PT101_OFFSET_BAR + S.PT101_SIGMA * g()
    r.PT101 = Math.round(p / S.PT101_STEP_BAR) * S.PT101_STEP_BAR
    r.P101_CUR = run ? out.current * (1 + S.CUR_REL * g()) : 0
    r.P101_VOLT = run ? out.voltage + S.VOLT_SIGMA * g() : 0
    r.FT101 = flowRead + state.skabNoise.flow
    r.P101_TMOT = out.tmot + state.skabNoise.tmot
    r.TT101 = out.waterTemp + state.skabNoise.temp
  }
  if (!(out.flow > 0.5)) r.FT101 = 0
  for (const k of Object.keys(r)) {
    if (k === 'P101_CUR' || k === 'P101_VOLT') r[k] = Math.max(0, r[k])
    // the skab profile's PT101 reproduces SKAB's channel, whose zero error reads past the span
    if (!(skab && k === 'PT101')) r[k] = saturate(k, r[k])
  }
  return r
}

// ---- from ../_shared/wtpInstruments.js ----
// (the part's modules are joined into one scope, so these helpers take names wtpVisuals.js does not use)
const HALF_TURN = Math.PI
const fix8 = (n) => (Math.abs(n) < 1e-9 ? 0 : +n.toFixed(8))
const fix8v = (p) => p.map(fix8)

// ---- the gauges --------------------------------------------------------------------------------------------------

// The downloaded gauge (ASSETS.md): its needle pivot, from its `Needle_3` node, and the plane the needle sweeps, just
// in front of the dial (z 0.024) and behind the glass (z 0.0275). Its own needle node is hidden.
const NEEDLE_PIVOT = [-0.00076, 0.08104, 0.025]
// The faces scripts/wtp/build-gauge-dials.mjs draws: span (bar) and where the red band starts. 270 degrees of sweep,
// mid-scale straight up. Keep in step with FACES in that script.
const GAUGE_FACES = {
  dial4bar: { max: 4, red: 2.0 },
  dial16bar: { max: 1.6, red: 1.0 },
}
const SWEEP = 1.5 * HALF_TURN
// Pipework loss shares (bar per (l/min)^2) for the derived gauge pressures (header): about half of the DN40 discharge
// run's loss lies between P-101 and F-201 (HV-102, FT-101, four elbows); the DN65 waste line falls freely, 0.02 bar at
// 424 l/min; the DN65 backwash supply (HV-202, four elbows, 6 m) about 0.08 bar at 424 l/min.
const K_UP = 0.5 * WTP.K_DOWN
const K_WASTE = 1.1e-7
const K_BW_SUPPLY = 4.5e-7

/**
 * The needle's joint angle for a reading on a dial face.
 * In: the pressure (bar), the face's span (bar). Out: radians about the dial's +Z, 0 at mid-scale, clockwise
 * negative; a reading below 0 or past full scale stops at the end of the scale, as the needle's stop pins do.
 * Example: needleAngle(2, 4) is 0 (straight up); needleAngle(0, 4) is +3 pi / 4; needleAngle(9, 4) is -3 pi / 4.
 */
function needleAngle(bar, span) {
  const f = Math.min(1, Math.max(0, (Number.isFinite(bar) ? bar : 0) / span))
  return fix8(-(f - 0.5) * SWEEP)
}

/**
 * The elevations the gauge pressures are worked out at, from the layout.
 * In: the site (INSTRUMENT_SITE). Out: { eye101, f201In, f201Out, f201Top, f201BwIn, t301Floor, pi101, pi202, pi201,
 * pi203 } in m: P-101's eye, F-201's nozzles, T-301's floor (P-202's casing is flooded from it) and each needle pivot.
 * Example: gaugeElevations(site).pi201 is the height of PI-201's needle pivot, about 2.11 m.
 */
function gaugeElevations(site) {
  const s = site
  const dial = NEEDLE_PIVOT[1]
  return {
    eye101: s.PUMP_SHAFT,
    f201In: s.N.f201In[1],
    f201Out: s.N.f201Out[1],
    f201Top: s.N.f201BwOut[1],
    f201BwIn: s.N.f201BwIn[1],
    t301Floor: s.PLINTH_H,
    pi101: s.gauges.pi101[1] + dial,
    pi202: s.gauges.pi202[1] + dial,
    pi201: s.gauges.pi201[1] + dial,
    pi203: s.gauges.pi203[1] + dial,
  }
}

/**
 * What each local gauge reads (bar g), derived from the step's own results (module header).
 * In: the step's `out`, P-202's speed (0..1), the elevations from gaugeElevations. Out: { PI101, PI202, PI201, PI203 }.
 * Example: at the 125 l/min duty point PI101 is about 0.6 bar and PI203 reads PI201's pressure less DPT-201's dP
 * plus the 1.1 m of water between the two dials.
 */
function gaugePressures(out, p202Speed, z) {
  const B = WTP.BAR_PER_M
  const q = out.flow
  const qbw = out.backwashFlow
  const pi101 = out.discharge - (z.pi101 - z.eye101) * B
  let inlet
  let outlet
  if (out.backwashing) {
    const top = K_WASTE * qbw * qbw
    inlet = top - (z.f201In - z.f201Top) * B
    outlet = top + (z.f201Top - z.f201Out) * B - out.filterDp
  } else {
    inlet = out.discharge - (z.f201In - z.eye101) * B - K_UP * q * q
    outlet = inlet + (z.f201In - z.f201Out) * B - out.filterDp
  }
  let pi202
  if (p202Speed > 0) {
    const bottom = outlet + (z.f201Out - z.f201BwIn) * B
    pi202 = bottom + (z.f201BwIn - z.pi202) * B + K_BW_SUPPLY * qbw * qbw
  } else pi202 = (out.level301M + z.t301Floor - z.pi202) * B
  const zero = (p) => Math.max(0, p)
  return {
    PI101: zero(pi101),
    PI202: zero(pi202),
    PI201: zero(inlet - (z.pi201 - z.f201In) * B),
    PI203: zero(outlet - (z.pi203 - z.f201Out) * B),
  }
}

// ---- the instrument list -----------------------------------------------------------------------------------------

/**
 * The second line of a tag bubble: the PLC and the I/O points the instrument's tags are wired to.
 * In: the tag names (one or more, on one cabinet). Out: text, or the local-gauge note for none.
 * Example: ioCaption(['FT101']) is 'PLC-01 · RIO-01 · AI-1.0'; ioCaption(['LT101']) is 'PLC-01 · AI-4.0';
 * ioCaption(['P101_VIB', 'P101_VIB_VEL']) ends 'AI-1.2/1.3'.
 */

/** A number with fixed decimals, or the dash a display shows for a bad reading. */
function fmt(v, d) {
  return Number.isFinite(v) ? v.toFixed(d) : '----'
}

// Every instrument with a bubble: id (the display and link stem), the ISA tag, the kind, the PLC tags it is wired to,
// and what its bubble shows. `value` reads only the part's own outputs: `tx` (the transmitter values it writes to
// the PLC), `fb` (the switch states it writes) or `pi` (the local gauges).
const INSTRUMENTS = [
  { id: 'LT101', tag: 'LT-101', kind: 'level', io: ['LT101'], value: (tx) => `${fmt(tx.LT101, 1)} %` },
  { id: 'LSHH101', tag: 'LSHH-101', kind: 'switch', io: ['LSHH101'], value: (tx, fb) => (fb.lshh101 ? 'TRIP' : 'normal') },
  { id: 'TT101', tag: 'TT-101', kind: 'temperature', io: ['TT101'], value: (tx) => `${fmt(tx.TT101, 1)} °C` },
  { id: 'PI101', tag: 'PI-101', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI101, 2)} bar` },
  { id: 'PT101', tag: 'PT-101', kind: 'pressure', io: ['PT101'], value: (tx) => `${fmt(tx.PT101, 2)} bar` },
  { id: 'FT101', tag: 'FT-101', kind: 'flow', io: ['FT101'], value: (tx) => `${fmt(tx.FT101, 1)} l/min` },
  { id: 'VT101', tag: 'VT-101', kind: 'vibration', io: ['P101_VIB', 'P101_VIB_VEL'], value: (tx) => `${fmt(tx.P101_VIB, 2)} g  ${fmt(tx.P101_VIB_VEL, 1)} mm/s` },
  { id: 'TT102', tag: 'TT-102', kind: 'temperature', io: ['P101_TMOT'], value: (tx) => `motor ${fmt(tx.P101_TMOT, 1)} °C` },
  { id: 'ZSO101', tag: 'ZSO-101', kind: 'switch', io: ['ZSO101'], value: (tx, fb) => (fb.xv101Open ? 'OPEN' : 'not open') },
  { id: 'PI201', tag: 'PI-201', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI201, 2)} bar` },
  { id: 'DPT201', tag: 'DPT-201', kind: 'pressure', io: ['DPT201'], value: (tx) => `${fmt(tx.DPT201, 3)} bar` },
  { id: 'PI203', tag: 'PI-203', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI203, 2)} bar` },
  { id: 'ZSC201', tag: 'ZSC-201', kind: 'switch', io: ['ZSC201'], value: (tx, fb) => (fb.xv201Closed ? 'CLOSED' : 'not closed') },
  { id: 'ZSC202', tag: 'ZSC-202', kind: 'switch', io: ['ZSC202'], value: (tx, fb) => (fb.xv202Closed ? 'CLOSED' : 'not closed') },
  { id: 'AIT201', tag: 'AIT-201', kind: 'analysis', io: ['AIT201'], value: (tx) => `${fmt(tx.AIT201, 2)} NTU` },
  { id: 'PI202', tag: 'PI-202', kind: 'pressure', io: [], value: (tx, fb, pi) => `${fmt(pi.PI202, 2)} bar` },
  { id: 'LT301', tag: 'LT-301', kind: 'level', io: ['LT301'], value: (tx) => `${fmt(tx.LT301, 1)} %` },
  { id: 'LSHH301', tag: 'LSHH-301', kind: 'switch', io: ['LSHH301'], value: (tx, fb) => (fb.lshh301 ? 'TRIP' : 'normal') },
  { id: 'AIT301', tag: 'AIT-301', kind: 'analysis', io: ['AIT301'], value: (tx) => `Cl2 ${fmt(tx.AIT301, 2)} mg/L` },
  { id: 'AIT302', tag: 'AIT-302', kind: 'analysis', io: ['AIT302'], value: (tx) => `pH ${fmt(tx.AIT302, 2)}` },
  { id: 'LT302', tag: 'LT-302', kind: 'level', io: ['LT302'], value: (tx) => `${fmt(tx.LT302, 1)} %` },
]

/**
 * The live captions of every tag bubble, from the part's own outputs only (never a TRUTH_ value).
 * In: tx (the transmitter values the part writes to the PLC), fb (the switch states it writes: { lshh101, lshh301,
 * xv101Open, xv201Closed, xv202Closed }), pi (the gauge readings from gaugePressures).
 * Out: { 'tag<ID>': 'TAG  value unit' } for ctx.display.
 * Example: instrumentDisplays({ FT101: 125.31, ... }, fb, pi).tagFT101 is 'FT-101  125.3 l/min'.
 */
function instrumentDisplays(tx, fb, pi) {
  const out = {}
  for (const it of INSTRUMENTS) out[`tag${it.id}`] = `${it.tag}  ${it.value(tx, fb, pi)}`
  return out
}

// ---- the package's additions -------------------------------------------------------------------------------------

const INSTRUMENT_PARAMS = {
  showInstrumentTags: {
    type: 'boolean',
    default: true,
    label: 'Show instrument tags',
    group: 'View',
    desc: 'Floating tag bubbles over every instrument with its live value and I/O point, and their legend. Off for clean promotional shots; the engraved tag plates stay.',
  },
}
const SHOW = 'showInstrumentTags'

// the needles' and the valve indicators' joints, and the level switches' LEDs
const INSTRUMENT_JOINTS = ['PI101Needle', 'PI202Needle', 'PI201Needle', 'PI203Needle', 'XV101Indicator', 'XV201Indicator', 'XV202Indicator']
const INSTRUMENT_LAMPS = ['LSHH101Led', 'LSHH301Led']
// each gauge: its link, its needle's joint, its face, and how far it is turned on its stem about +Y (PI-202 faces
// front-right, out from behind HV-202's handwheel)
const GAUGES = [
  ['pi101', 'PI101Needle', 'dial4bar', 0],
  ['pi202', 'PI202Needle', 'dial16bar', HALF_TURN / 4],
  ['pi201', 'PI201Needle', 'dial4bar', 0],
  ['pi203', 'PI203Needle', 'dial4bar', 0],
]

/** A gauge-local point turned by the gauge's yaw about +Y. In: [x, y, z], radians. Out: [x, y, z]. */
function yawed(p, yaw) {
  return [p[0] * Math.cos(yaw) + p[2] * Math.sin(yaw), p[1], -p[0] * Math.sin(yaw) + p[2] * Math.cos(yaw)]
}
const VALVES = [
  ['xv101', 'XV101Indicator', 'xv101At'],
  ['xv201', 'XV201Indicator', 'xv201At'],
  ['xv202', 'XV202Indicator', 'xv202At'],
]

// ---- where things are ---------------------------------------------------------------------------------------------

// heights above a butterfly valve's bore: the top of its actuator, the switch box's middle and the indicator drum
const SWITCH_BOX_Y = 0.3175
const INDICATOR_Y = 0.377
// a level switch's local frame: +Z out of the mounting, the LED on its head
const LSHH_HEAD_Z = 0.125
// on a roof the switch stands on a flanged stub 78 mm tall, so its parts start this much higher
const LSHH_ROOF_Z0 = 0.048
// T-101's level switch, round the shell from the front towards +X (clear of the sight window and the ladder)
const LSHH101_DEG = 55
// FT-101's flange faces (gasket planes) either side of its centre, and its flanges' thickness (docs/wtp/piping.md)
const FT_FACE = 0.12
const FT_FLANGE_T = 0.02
// the radars' nozzle stubs: on T-101's steel roof, and the sleeve standing out of T-301's slab
const LT101_STUB = 0.1
const LT301_STUB = 0.07
// how far in front of P-101's shaft its motor's side is, where TT-102's plate sits
const TT102_PLATE_Z = 0.1
// VT-101's junction box on P-101's station post: its height, and how far its middle stands in front of the post
const VT_JB_Y = 0.6
const VT_JB_DZ = 0.055

/**
 * Where each instrument's parts go, from the layout: the anchor its bubble's leader starts at, the bubble, and the
 * engraved tag plate. In: the site.
 * Out: { places: { id: { anchor, bubble } }, plates: [[link, text, at, size, yaw?]], at }.
 * Example: instrumentPlaces(site).places.FT101.bubble is above FT-101's converter.
 */
function instrumentPlaces(s) {
  const at = {
    pt101: [fix8(s.N.p101Discharge[0] + 0.12), s.dischargeY, 0],
    ft101: s.FT101_AT,
    tt101: [fix8(s.N.t101Out[0] + 0.55), s.N.t101Out[1], 0],
    vt101: fix8v([s.P101_AT[0] - 0.12, s.PUMP_SHAFT + 0.055, 0]),
    lt101: [fix8(s.T101.x + 0.25), fix8(s.PLINTH_H + s.T101.h), 0],
    lt301: [fix8(s.T301.x - s.T301.r * 0.5), s.T301.roof, s.T301.z],
    lshh301: [fix8(s.T301.x - s.T301.r * 0.5), s.T301.roof, fix8(s.T301.z + 0.6)],
    // on the lid, the side away from the suction lance
    lt302: fix8v([s.T302.x - 0.08, s.T302.base + s.T302.top, s.T302.z]),
    dpt201: [fix8(s.F201.x + 0.3), 1.24, fix8(s.F201.r + 0.13)],
    ait201: [0.45, 0, -0.38],
    ait301: [fix8(s.N.t301Demand[0] + 0.75), 0, 0.7],
  }
  const lshhA = (LSHH101_DEG * HALF_TURN) / 180
  const t101R = s.T101.r + 0.01
  at.lshh101 = fix8v([s.T101.x + t101R * Math.sin(lshhA), s.PLINTH_H + 0.95 * s.T101.h, t101R * Math.cos(lshhA)])
  const panel301 = at.ait301[0]
  const g = s.gauges
  const top = (p, dy) => fix8v([p[0], p[1] + dy, p[2]])
  const places = {
    LT101: { anchor: top(at.lt101, 0.33), bubble: top(at.lt101, 0.62) },
    LSHH101: { anchor: top(at.lshh101, 0.03), bubble: fix8v([at.lshh101[0] + 0.45, at.lshh101[1] + 0.3, at.lshh101[2] + 0.1]) },
    TT101: { anchor: top(at.tt101, 0.23), bubble: fix8v([at.tt101[0] - 0.2, 0.98, 0.3]) },
    PI101: { anchor: top(g.pi101, 0.13), bubble: fix8v([g.pi101[0] - 0.15, 1.26, 0.3]) },
    PT101: { anchor: top(at.pt101, 0.38), bubble: top(at.pt101, 0.64) },
    FT101: { anchor: top(at.ft101, 0.24), bubble: top(at.ft101, 0.62) },
    VT101: { anchor: top(at.vt101, 0.08), bubble: fix8v([at.vt101[0] - 0.03, 0.98, 0.42]) },
    // from the top of the motor's terminal box, where the winding sensor's leads come out
    TT102: { anchor: fix8v([s.P101_AT[0] + 0.22, 0.53, 0]), bubble: fix8v([s.P101_AT[0] + 0.5, 0.8, 0.5]) },
    ZSO101: { anchor: top(s.xv101At, INDICATOR_Y + 0.03), bubble: top(s.xv101At, 0.72) },
    PI201: { anchor: top(g.pi201, 0.13), bubble: top(g.pi201, 0.4) },
    DPT201: { anchor: top(at.dpt201, 0.27), bubble: top(at.dpt201, 0.88) },
    // PI-203's and ZSC-202's bubbles stand left of the waste line's drop, which would hide them from the front
    PI203: { anchor: top(g.pi203, 0.13), bubble: fix8v([g.pi203[0] - 0.2, 1.56, g.pi203[2] + 0.3]) },
    ZSC201: { anchor: top(s.xv201At, INDICATOR_Y + 0.03), bubble: top(s.xv201At, 0.75) },
    ZSC202: { anchor: top(s.xv202At, INDICATOR_Y + 0.03), bubble: fix8v([s.xv202At[0] - 0.32, s.xv202At[1] + 1.04, s.xv202At[2]]) },
    AIT201: { anchor: fix8v([at.ait201[0], 1.872, at.ait201[2] + 0.14]), bubble: fix8v([at.ait201[0], 2.08, at.ait201[2] + 0.14]) },
    PI202: { anchor: top(g.pi202, 0.13), bubble: fix8v([g.pi202[0] + 0.1, 1.42, g.pi202[2] + 0.25]) },
    LT301: { anchor: top(at.lt301, 0.33), bubble: top(at.lt301, 0.62) },
    LSHH301: { anchor: top(at.lshh301, 0.23), bubble: fix8v([at.lshh301[0] + 0.6, at.lshh301[1] + 0.42, at.lshh301[2]]) },
    AIT301: { anchor: fix8v([panel301 - 0.16, 1.872, at.ait301[2] + 0.14]), bubble: fix8v([panel301 - 0.2, 2.08, at.ait301[2] + 0.14]) },
    AIT302: { anchor: fix8v([panel301 + 0.16, 1.872, at.ait301[2] + 0.14]), bubble: fix8v([panel301 + 0.2, 2.28, at.ait301[2] + 0.14]) },
    LT302: { anchor: top(at.lt302, 0.17), bubble: top(at.lt302, 0.5) },
  }
  // the engraved plates: the existing plate links keep their names (wtpVisuals had them as large signs)
  const small = [0.09, 0.026]
  const plates = [
    ['lblLT101', 'LT-101', fix8v([at.lt101[0], at.lt101[1] + LT101_STUB + 0.05, at.lt101[2] + 0.032]), small],
    ['lblLT301', 'LT-301', fix8v([at.lt301[0], at.lt301[1] + LT301_STUB + 0.05, at.lt301[2] + 0.032]), small],
    ['lblLT302', 'LT-302', fix8v([at.lt302[0], at.lt302[1] + 0.05, at.lt302[2] + 0.0415]), [0.06, 0.02]],
    ['lblFT101', 'FT-101', fix8v([at.ft101[0], at.ft101[1] + 0.012, 0.07]), small],
    ['lblPT101', 'PT-101', fix8v([at.pt101[0], at.pt101[1] + s.PIPE_R + 0.2, 0.032]), [0.06, 0.02]],
    ['lblTT101', 'TT-101', fix8v([at.tt101[0], at.tt101[1] + 0.105, 0.012]), [0.07, 0.022]],
    ['lblDPT201', 'DPT-201', fix8v([at.dpt201[0], at.dpt201[1] + 0.09, at.dpt201[2] + 0.032]), [0.06, 0.02]],
    ['lblAIT201', 'AIT-201', fix8v([at.ait201[0], 1.6, at.ait201[2] + 0.042]), [0.12, 0.035]],
    ['lblAIT301', 'AIT-301', fix8v([panel301 - 0.16, 1.6, 0.742]), [0.12, 0.035]],
    ['lblAIT302', 'AIT-302', fix8v([panel301 + 0.16, 1.6, 0.742]), [0.12, 0.035]],
    ['lblVT101', 'VT-101', fix8v([s.p101Station[0], VT_JB_Y, s.p101Station[1] - 0.05 + VT_JB_DZ + 0.031]), [0.07, 0.022]],
    ['lblPI101', 'PI-101', fix8v([g.pi101[0], g.pi101[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblPI202', 'PI-202', fix8v(g.pi202.map((c, k) => c + yawed([0, 0.012, 0.014], HALF_TURN / 4)[k])), [0.05, 0.016], HALF_TURN / 4],
    ['lblPI201', 'PI-201', fix8v([g.pi201[0], g.pi201[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblPI203', 'PI-203', fix8v([g.pi203[0], g.pi203[1] + 0.012, 0.014]), [0.05, 0.016]],
    ['lblZSO101', 'ZSO-101', fix8v([s.xv101At[0], s.xv101At[1] + SWITCH_BOX_Y, s.xv101At[2] + 0.0415]), [0.07, 0.022]],
    ['lblZSC201', 'ZSC-201', fix8v([s.xv201At[0], s.xv201At[1] + SWITCH_BOX_Y, s.xv201At[2] + 0.0415]), [0.07, 0.022]],
    // LSHH-101's on the shell under the switch, turned with it; LSHH-301's on its roof stub; TT-102's on the motor's
    // side, where its winding sensor's leads come out
    ['lblLSHH101', 'LSHH-101', fix8v([at.lshh101[0] + Math.sin(lshhA) * 0.004, at.lshh101[1] - 0.09, at.lshh101[2] + Math.cos(lshhA) * 0.004]), [0.08, 0.024], lshhA],
    ['lblLSHH301', 'LSHH-301', fix8v([at.lshh301[0], at.lshh301[1] + 0.048, at.lshh301[2] + 0.0255]), [0.07, 0.02]],
    ['lblTT102', 'TT-102', fix8v([s.P101_AT[0] + 0.32, s.PUMP_SHAFT, TT102_PLATE_Z]), [0.07, 0.022]],
    ['lblZSC202', 'ZSC-202', fix8v([s.xv202At[0], s.xv202At[1] + SWITCH_BOX_Y, s.xv202At[2] + 0.0415]), [0.07, 0.022]],
  ]
  return { places, plates, at }
}

// ---- the rig ------------------------------------------------------------------------------------------------------

/**
 * One instrument's floating tag bubble: a coloured rim, the live value line (textFrom the step's display), the I/O
 * line, and a leader down to the instrument, all hidden by showInstrumentTags.
 * In: the instrument, its { anchor, bubble }. Out: rig links.
 * Example: bubbleLinks(FT-101's entry, place) gives tagFT101Rim, tagFT101Value, tagFT101Io and its leader links.
 */

/**
 * The legend board on its own post beside the AIT-301/302 panel: a heading and one swatch and line per kind.
 * In: the board's centre. Out: rig links, all hidden by showInstrumentTags.
 */

/**
 * The instruments' rig: the gauges (the downloaded model with the plant's face, its own needle hidden) and their
 * needle hubs, the valve indicators' hubs and domes, the level switches' LEDs, the engraved tag plates, the tag
 * bubbles and the legend. In: the site. Out: { links, joints }.
 * Example: plantRig() in wtpVisuals.js adds instrumentRig(INSTRUMENT_SITE) to its own links and joints.
 */

// ---- the drawing --------------------------------------------------------------------------------------------------

/**
 * The drawn instruments, into the plant's material buckets, plus the parts that turn on the instruments' joints
 * (the gauge needles and the valve indicator drums).
 * In: the geometry builder, the plant's bucket function put(material, desc), the site. Out: MeshPart[] on hub links.
 * Example: plantGeometry in wtpVisuals.js adds instrumentGeometry(g, put, INSTRUMENT_SITE) to its own parts.
 */
function instrumentGeometry(g, put, site) {
  const s = site
  const k = kit(g, put, s)
  const { at } = instrumentPlaces(s)
  pressureTransmitter(k, at.pt101, s.PIPE_R)
  magFlowmeter(k, at.ft101, s.FLANGE_R)
  thermowell(k, at.tt101, s.PIPE_R)
  accelerometer(k, at.vt101, s)
  radar(k, at.lt101, LT101_STUB)
  radar(k, at.lt301, LT301_STUB)
  ultrasonic(k, at.lt302)
  dpTransmitter(k, at.dpt201, s)
  gaugeCocks(k, s)
  levelSwitch(g, put, at.lshh101, [0, Math.sin((LSHH101_DEG * HALF_TURN) / 360), 0, Math.cos((LSHH101_DEG * HALF_TURN) / 360)], false)
  // LSHH-301 stands on the roof slab, its extension tube down to the trip level
  levelSwitch(g, put, at.lshh301, [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], true)
  for (const [, , key] of VALVES) switchBox(k, s[key])
  analyserPanel(k, at.ait201, [{ kind: 'turbidity' }], [0.45, s.N.f201Out[1], 0], s.PIPE_R)
  analyserPanel(k, at.ait301, [{ kind: 'chlorine' }, { kind: 'ph' }], [at.ait301[0], s.PUMP_SHAFT, 0], s.PIPE_R)
  return [...GAUGES.map(([name]) => ({ desc: needle(g), material: 'black', link: `${name}Needle` })), ...indicatorDrums(g)]
}

/**
 * The drawing helpers every instrument uses, bound to the builder and the buckets.
 * In: the builder, put, the site (its bendPath and circle). Out: { g, put, cyl, box, bbox, tube }.
 */
function kit(g, put, s) {
  const cyl = (mat, r, h, c, axis, seg) => put(mat, g.cylinder(r, h, fix8v(c), { axis: axis ?? 'y', segments: seg ?? 20 }))
  const box = (mat, size, c) => put(mat, g.box(fix8v(size), fix8v(c)))
  const bbox = (mat, size, c, b) => put(mat, g.bevelBox(fix8v(size), fix8v(c), b ?? 0.004))
  const tube = (mat, pts, r, bend) => put(mat, g.sweep(s.circle(r, 10), pts.length > 2 ? s.bendPath(pts.map(v8), bend ?? 0.03, 4) : pts.map(v8), { caps: true, frame: 'transport' }))
  return { g, put, cyl, box, bbox, tube }
}

/**
 * A gauge's needle in its hub's frame: a tapered black pointer straight up (mid-scale) with a short tail, and the
 * hub cap. In: the builder. Out: the merged desc. Its tip reaches the scale's minor ticks (31 mm).
 */
function needle(g) {
  return g.merge(g.box([0.0024, 0.028, 0.0007], [0, 0.007, 0]), g.box([0.0012, 0.012, 0.0007], [0, 0.025, 0]), g.cylinder(0.0028, 0.0016, [0, 0, 0.0008], { axis: 'z', segments: 14 }))
}

/**
 * The position indicator drums of the valve switch boxes, on their hubs: a red vane across the front (the valve
 * shut, at rest) and a green one across the side, which the joint turns to the front as the valve opens.
 * In: the builder. Out: MeshParts on xv101Indicator, xv201Indicator, xv202Indicator.
 */
function indicatorDrums(g) {
  const out = []
  for (const [name] of VALVES) {
    out.push({ desc: g.box([0.046, 0.026, 0.01], [0, 0.004, 0]), material: 'red', link: `${name}Indicator` })
    out.push({ desc: g.box([0.01, 0.026, 0.046], [0, 0.004, 0]), material: 'green', link: `${name}Indicator` })
  }
  return out
}

/**
 * A transmitter's dual-compartment housing, the display cover facing +Z: a die-cast body, two screw covers, the
 * display glass, two cable glands, on a neck over a stainless sensor module and its coplanar flange.
 * In: the kit, the housing's centre, the flange's underside y. Out: nothing (buckets).
 * Example: PT-101's housing stands 0.19 m over its manifold.
 */
function housing(k, c, flangeY) {
  const { cyl, box } = k
  const [x, y, z] = c
  cyl('instrBlue', 0.046, 0.1, c, 'z', 28)
  cyl('instrCover', 0.05, 0.02, [x, y, z + 0.055], 'z', 28)
  cyl('instrCover', 0.05, 0.02, [x, y, z - 0.055], 'z', 28)
  cyl('lcd', 0.032, 0.004, [x, y, z + 0.066], 'z', 24)
  for (const s of [-1, 1]) {
    cyl('instrBlue', 0.013, 0.02, [x + s * 0.052, y - 0.008, z], 'x', 12)
    cyl('black', 0.011, 0.018, [x + s * 0.07, y - 0.008, z], 'x', 6)
  }
  // the neck, the sensor module, and the coplanar flange it is bolted to
  const moduleTop = y - 0.044
  cyl('instrBlue', 0.018, 0.024, [x, moduleTop + 0.01, z], 'y', 16)
  cyl('stainless', 0.03, moduleTop - flangeY - 0.026, [x, (moduleTop + flangeY + 0.026) / 2, z], 'y', 24)
  box('stainless', [0.085, 0.026, 0.055], [x, flangeY + 0.013, z])
}

/**
 * A valve manifold block with its handles out of the front: two valves (block and bleed) or three (two isolating,
 * the equaliser in red). In: the kit, the block's centre, the valve count. Out: nothing.
 */
function manifold(k, c, count) {
  const { cyl, box, bbox } = k
  const [x, y, z] = c
  bbox('stainless', [count === 3 ? 0.1 : 0.06, 0.05, 0.06], c, 0.004)
  const xs = count === 3 ? [-0.03, 0, 0.03] : [-0.012, 0.012]
  xs.forEach((dx, i) => {
    const vy = count === 3 ? y : y + (i === 0 ? 0.008 : -0.008)
    cyl('stainless', 0.005, 0.03, [x + dx, vy, z + 0.045], 'z', 8)
    box(count === 3 && i === 1 ? 'red' : 'black', [0.006, 0.04, 0.006], [x + dx, vy, z + 0.062])
  })
}

/** A small ball valve on a tapping: a body block, its stem and a red lever along the run. In: kit, centre, the run's axis. */
function rootValve(k, c, axis) {
  const { cyl, box } = k
  box('stainless', axis === 'y' ? [0.032, 0.034, 0.032] : [0.034, 0.032, 0.032], c)
  cyl('stainless', 0.004, 0.025, [c[0], c[1], c[2] + 0.025], 'z', 8)
  box('red', axis === 'y' ? [0.006, 0.06, 0.006] : [0.06, 0.006, 0.006], [c[0], c[1] + (axis === 'y' ? 0.02 : 0), c[2] + 0.04])
}

/**
 * PT-101 on top of P-101's discharge run: a boss, a root valve, a nipple, a two-valve manifold and the transmitter.
 * In: the kit, the tapping on the pipe's centreline, the pipe's radius.
 */
function pressureTransmitter(k, p, pipeR) {
  const { cyl } = k
  const [x, y, z] = p
  const top = y + pipeR
  cyl('stainless', 0.014, 0.02, [x, top + 0.008, z], 'y', 12)
  rootValve(k, [x, top + 0.035, z], 'y')
  cyl('stainless', 0.008, 0.03, [x, top + 0.065, z], 'y', 10)
  manifold(k, [x, top + 0.105, z], 2)
  housing(k, [x, top + 0.28, z], top + 0.13)
}

/**
 * FT-101: a DN50 electromagnetic flow tube in the discharge run, its own PN16 flanges with their faces 240 mm apart
 * (docs/wtp/piping.md: the pipe code draws the mating flanges, the gaskets and the studs), the lined tube's housing
 * with a flow arrow and earth straps, and its converter on a neck with the display to the front.
 * In: the kit, the tube's centre, the PN16 flange radius.
 */
function magFlowmeter(k, c, flangeR) {
  const { cyl, box, bbox } = k
  const [x, y, z] = c
  for (const s of [-1, 1]) {
    cyl('instrBlue', flangeR, FT_FLANGE_T, [x + s * (FT_FACE - FT_FLANGE_T / 2), y, z], 'x', 28)
    // the earth strap from the meter's flange over the joint to the pipe's
    box('stainless', [0.04, 0.012, 0.002], [x + s * FT_FACE, y - 0.02, z + flangeR + 0.002])
  }
  // the flow tube's housing between its flanges, with a flat saddle for the neck
  cyl('instrBlue', 0.068, 2 * (FT_FACE - FT_FLANGE_T), c, 'x', 32)
  box('instrBlue', [0.09, 0.02, 0.07], [x, y + 0.062, z])
  box('yellow', [0.07, 0.008, 0.003], [x, y - 0.035, z + 0.06])
  box('yellow', [0.012, 0.018, 0.003], [x + 0.038, y - 0.035, z + 0.06])
  // the neck and the converter
  cyl('instrBlue', 0.022, 0.05, [x, y + 0.097, z], 'y', 16)
  const cy = y + 0.122 + 0.06
  bbox('instrAlu', [0.15, 0.12, 0.1], [x, cy, z], 0.012)
  bbox('instrCover', [0.13, 0.1, 0.012], [x, cy, z + 0.054], 0.006)
  box('lcd', [0.07, 0.045, 0.004], [x, cy + 0.01, z + 0.061])
  for (const s of [-1, 1]) cyl('black', 0.011, 0.025, [x + s * 0.04, cy - 0.072, z], 'y', 6)
  box('alu', [0.002, 0.05, 0.07], [x + 0.076, cy, z])
}

/**
 * TT-101 on top of the suction line: a weldolet boss, the thermowell's hex, an extension nipple with a union, and
 * the aluminium DIN form B head with its domed lid and cable gland. In: the kit, the tapping, the pipe radius.
 */
function thermowell(k, p, pipeR) {
  const { g, put, cyl } = k
  const [x, y, z] = p
  const top = y + pipeR
  cyl('stainless', 0.016, 0.025, [x, top + 0.008, z], 'y', 14)
  cyl('stainless', 0.016, 0.012, [x, top + 0.026, z], 'y', 6)
  cyl('stainless', 0.0095, 0.1, [x, top + 0.08, z], 'y', 12)
  cyl('stainless', 0.014, 0.014, [x, top + 0.075, z], 'y', 6)
  // the head: body, lid and its dome, the chain lug and the gland
  const hy = top + 0.13
  cyl('instrAlu', 0.038, 0.045, [x, hy + 0.0225, z], 'y', 28)
  put('instrAlu', g.lathe([[0, hy + 0.045], [0.04, hy + 0.045], [0.04, hy + 0.055], [0.03, hy + 0.068], [0, hy + 0.072]], { segments: 28, center: [x, 0, z] }))
  cyl('black', 0.009, 0.022, [x + 0.045, hy + 0.02, z], 'x', 6)
}

/**
 * VT-101 on P-101's bearing housing: a hex mounting base, the stainless accelerometer, its M12 connector, and the
 * black cable down to the floor and along to a junction box on the local station's post.
 * In: the kit, the top of the bearing housing under the sensor, the site (P-101's station).
 */
function accelerometer(k, p, s) {
  const { cyl, bbox, tube } = k
  const [x, y, z] = p
  cyl('stainless', 0.014, 0.01, [x, y + 0.005, z], 'y', 6)
  cyl('stainless', 0.0125, 0.045, [x, y + 0.0325, z], 'y', 20)
  cyl('stainless', 0.0075, 0.014, [x, y + 0.062, z], 'y', 12)
  cyl('black', 0.0095, 0.022, [x, y + 0.078, z], 'y', 12)
  // the station's post stands 0.05 behind the station; the box hangs on its front, the cable rises beside the post
  const [sx, sz] = s.p101Station
  const jbz = sz - 0.05 + VT_JB_DZ
  const cx = sx + 0.03
  tube('cable', [[x, y + 0.089, z], [x, y + 0.12, z], [x, y + 0.12, 0.24], [x, 0.04, 0.24], [cx, 0.04, 0.24], [cx, 0.04, jbz], [cx, VT_JB_Y - 0.055, jbz]], 0.0035, 0.04)
  bbox('instrCover', [0.1, 0.11, 0.06], [sx, VT_JB_Y, jbz], 0.006)
}

/**
 * A flanged DN80 radar level transmitter on a roof nozzle: the stub and its flange (a short stub on a steel roof, a
 * sleeve through a slab), the sensor's flange with eight bolts, the antenna's adapter, and the aluminium housing
 * with its lid and cable glands. In: the kit, the roof point, the stub's height.
 */
function radar(k, p, stub) {
  const { cyl, box } = k
  const [x, y, z] = p
  cyl('stainless', 0.0445, stub, [x, y + stub / 2, z], 'y', 24)
  const fy = y + stub
  cyl('galv', 0.1, 0.018, [x, fy - 0.009, z], 'y', 32)
  cyl('stainless', 0.1, 0.016, [x, fy + 0.008, z], 'y', 32)
  for (let i = 0; i < 8; i++) {
    const a = HALF_TURN / 8 + (i * HALF_TURN) / 4
    cyl('galv', 0.008, 0.05, [x + 0.08 * Math.cos(a), fy + 0.004, z + 0.08 * Math.sin(a)], 'y', 6)
  }
  cyl('stainless', 0.028, 0.06, [x, fy + 0.046, z], 'y', 20)
  const hy = fy + 0.076
  cyl('instrAlu', 0.05, 0.09, [x, hy + 0.045, z], 'y', 28)
  cyl('instrAlu', 0.052, 0.025, [x, hy + 0.1, z], 'y', 28)
  cyl('instrGlass', 0.036, 0.004, [x, hy + 0.113, z], 'y', 24)
  for (const s of [-1, 1]) cyl('black', 0.011, 0.024, [x + s * 0.058, hy + 0.035, z], 'x', 6)
  box('alu', [0.05, 0.03, 0.002], [x, hy + 0.045, z + 0.05])
}

/**
 * LT-302: an ultrasonic level sensor screwed into T-302's lid: its G 1½ thread boss, the PBT body, the head with the
 * display window to the front, and the cable gland. In: the kit, the lid point.
 */
function ultrasonic(k, p) {
  const { cyl, box } = k
  const [x, y, z] = p
  cyl('black', 0.03, 0.03, [x, y + 0.015, z], 'y', 24)
  cyl('white', 0.04, 0.07, [x, y + 0.065, z], 'y', 28)
  cyl('white', 0.046, 0.04, [x, y + 0.12, z], 'y', 28)
  cyl('instrCover', 0.047, 0.01, [x, y + 0.145, z], 'y', 28)
  box('lcd', [0.04, 0.022, 0.003], [x, y + 0.12, z + 0.046])
  cyl('black', 0.008, 0.02, [x + 0.05, y + 0.11, z], 'x', 6)
}

/**
 * DPT-201 on a 2" pipe stand in front of F-201: the stand with its base plate and U-bolt bracket, a three-valve
 * manifold, the transmitter, and 12 mm impulse tubing from root valves on the filter's shell, the high side from
 * under the inlet (1.9 m) and the low side from over the underdrain (0.86 m).
 * In: the kit, the manifold's centre, the site (F-201's centre and radius).
 */
function dpTransmitter(k, p, s) {
  const { cyl, box, tube } = k
  const [x, y, z] = p
  // the stand between the transmitter and the vessel, its bracket plate in front of it held by two U-bolts
  const pz = z - 0.085
  cyl('galv', 0.0302, 1.45, [x, 0.725, pz], 'y', 16)
  box('galv', [0.18, 0.012, 0.18], [x, 0.006, pz])
  cyl('galv', 0.034, 0.012, [x, 1.456, pz], 'y', 16)
  box('galv', [0.1, 0.16, 0.006], [x, y + 0.06, pz + 0.034])
  for (const dy of [0.0, 0.12]) box('galv', [0.075, 0.008, 0.07], [x, y + dy, pz])
  box('galv', [0.05, 0.05, 0.02], [x, y, z - 0.04])
  manifold(k, [x, y, z], 3)
  housing(k, [x, y + 0.175, z], y + 0.025)
  // impulse tubing out of the manifold's two ports, round to root valves on the shell
  const port = y - 0.025
  const shellZ = (dx) => Math.sqrt(Math.max(0, s.F201.r * s.F201.r - (x + dx - s.F201.x) ** 2))
  const hi = -0.03
  const lo = 0.03
  // each line steps out sideways past the stand's post before it turns back to the shell
  const hx = x + hi - 0.06
  const lx = x + lo + 0.04
  const zh = shellZ(hx - x)
  const zl = shellZ(lx - x)
  tube('stainless', [[x + hi, port, z], [x + hi, port - 0.05, z], [hx, port - 0.05, z], [hx, 1.9, z], [hx, 1.9, zh + 0.05]], 0.006, 0.03)
  tube('stainless', [[x + lo, port, z], [x + lo, port - 0.05, z], [lx, port - 0.05, z], [lx, 0.86, z], [lx, 0.86, zl + 0.05]], 0.006, 0.03)
  for (const [vx, vy, vz] of [[hx, 1.9, zh], [lx, 0.86, zl]]) {
    cyl('stainless', 0.012, 0.04, [vx, vy, vz + 0.005], 'z', 12)
    rootValve(k, [vx, vy, vz + 0.035], 'z')
  }
}

/**
 * The filter gauges' half-inch necks off the inlet and outlet pipe tops, each with a gauge cock (a small block and
 * lever) under the gauge. In: the kit, the site (the gauge feet).
 */
function gaugeCocks(k, s) {
  const { cyl, box } = k
  for (const p of s.f201GaugeTaps) {
    const h = s.gaugeNeck
    cyl('stainless', 0.0085, h, [p[0], p[1] + h / 2, p[2]], 'y', 12)
    box('stainless', [0.022, 0.02, 0.022], [p[0], p[1] + h * 0.45, p[2]])
    box('black', [0.04, 0.005, 0.005], [p[0] + 0.015, p[1] + h * 0.45, p[2] + 0.014])
  }
}

/**
 * A vibrating-fork level switch: a socket welded to the shell, the hex, the stainless body, the head with its cover
 * (the LED is a rig lamp on top), and the M12 plug; on a roof, the extension tube that carries the fork down to the
 * trip level is inside the tank. Drawn in a local frame with +Z out of the mounting, then turned by `rot`.
 * In: the builder, put, the mounting point, the turn (a quaternion), whether it stands on a slab (a flange instead of a
 * welded socket). Out: nothing.
 */
function levelSwitch(g, put, p, rot, onRoof) {
  const L = {}
  const lput = (mat, d) => (L[mat] ??= []).push(d)
  const lc = (mat, r, h, zc, seg) => lput(mat, g.cylinder(r, h, [0, 0, zc], { axis: 'z', segments: seg ?? 20 }))
  if (onRoof) {
    lc('galv', 0.075, 0.018, 0.009, 28)
    lc('stainless', 0.024, 0.06, 0.048)
  } else lc('stainless', 0.024, 0.03, 0.015)
  const z0 = onRoof ? LSHH_ROOF_Z0 : 0
  lc('stainless', 0.02, 0.012, z0 + 0.036, 6)
  lc('stainless', 0.017, 0.06, z0 + 0.072)
  lput('instrBlue', g.cylinder(0.026, 0.045, [0, 0, z0 + LSHH_HEAD_Z - 0.003], { axis: 'z', segments: 24 }))
  lput('instrCover', g.cylinder(0.027, 0.01, [0, 0, z0 + LSHH_HEAD_Z + 0.022], { axis: 'z', segments: 24 }))
  lput('black', g.cylinder(0.008, 0.024, [0, 0, z0 + LSHH_HEAD_Z + 0.039], { axis: 'z', segments: 12 }))
  for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { rotate: rot, translate: p }))
}

/**
 * A valve's position switch box on its actuator: a NAMUR mounting bracket, the aluminium box with its cover and cable
 * gland, and the indicator's base (the drum turns on a rig hub under a clear dome).
 * In: the kit, the valve's bore centre.
 */
function switchBox(k, p) {
  const { cyl, box, bbox } = k
  const [x, y, z] = p
  box('galv', [0.07, 0.03, 0.05], [x, y + 0.265, z])
  bbox('instrAlu', [0.11, 0.075, 0.08], [x, y + SWITCH_BOX_Y, z], 0.008)
  box('instrCover', [0.1, 0.012, 0.07], [x, y + SWITCH_BOX_Y + 0.04, z])
  cyl('black', 0.01, 0.022, [x + 0.064, y + SWITCH_BOX_Y - 0.01, z], 'x', 6)
  cyl('instrCover', 0.033, 0.008, [x, y + INDICATOR_Y - 0.021, z], 'y', 24)
}

/**
 * An analyser panel: a stainless backboard on two galvanised posts under a sun roof, one controller per analyser
 * (its screen and keys), the sensors below (a turbidimeter body, or a clear flow cell with its probe), the sample
 * line in from the process tap through a needle valve, the drains to a gutter, and the junction box.
 * In: the kit, the panel's foot (on the floor, centre), the analysers [{ kind }], the tap on the process pipe's
 * centreline, the pipe's radius.
 */
function analyserPanel(k, at, units, tap, pipeR) {
  const { cyl, box, bbox, tube } = k
  const [x, , z] = at
  const w = 0.3 + 0.32 * units.length
  for (const s of [-1, 1]) {
    box('galv', [0.05, 1.86, 0.05], [x + (s * w) / 2, 0.93, z])
    box('galv', [0.12, 0.01, 0.12], [x + (s * w) / 2, 0.005, z])
  }
  box('stainless', [w + 0.06, 1.0, 0.012], [x, 1.15, z + 0.031])
  // the sun roof, on two brackets
  box('galv', [w + 0.2, 0.01, 0.4], [x, 1.865, z + 0.14])
  for (const s of [-1, 1]) box('galv', [0.03, 0.03, 0.34], [x + (s * w) / 2, 1.845, z + 0.14])
  const xs = units.map((u, i) => x - w / 2 + 0.15 + 0.32 * (i + 0.5))
  units.forEach((u, i) => {
    const cx = xs[i]
    const zf = z + 0.037
    // the controller: a 144 mm housing, its screen and keys
    bbox('white', [0.144, 0.144, 0.06], [cx, 1.42, zf + 0.03], 0.008)
    box('lcd', [0.1, 0.07, 0.003], [cx, 1.44, zf + 0.061])
    for (let b = 0; b < 4; b++) box('black', [0.016, 0.01, 0.004], [cx - 0.036 + b * 0.024, 1.375, zf + 0.061])
    if (u.kind === 'turbidity') {
      // a process turbidimeter: the body, its measuring chamber's black cap, the flow-in and drain fittings
      bbox('white', [0.17, 0.26, 0.13], [cx, 0.98, zf + 0.065], 0.012)
      cyl('black', 0.05, 0.05, [cx, 1.135, zf + 0.065], 'y', 24)
      tube('cable', [[cx, 1.16, zf + 0.065], [cx, 1.348, zf + 0.065]], 0.004)
    } else {
      // a clear flow cell and its probe from the top
      box('acrylic', [0.09, 0.2, 0.07], [cx, 0.98, zf + 0.035])
      cyl('black', 0.012, 0.17, [cx, 1.12, zf + 0.035], 'y', 14)
      cyl('instrCover', 0.016, 0.03, [cx, 1.22, zf + 0.035], 'y', 14)
      tube('cable', [[cx, 1.235, zf + 0.035], [cx, 1.348, zf + 0.035]], 0.004)
    }
    // the drain to the gutter
    tube('drainGrey', [[cx, 0.85, zf + 0.06], [cx, 0.12, zf + 0.06]], 0.006)
  })
  box('drainGrey', [w, 0.06, 0.08], [x, 0.09, z + 0.1])
  // the sample line: up off the process pipe through a needle valve, across to the panel, into the first sensor
  const [tx, ty, tz] = tap
  const sy = ty + pipeR + 0.14
  cyl('stainless', 0.01, 0.03, [tx, ty + pipeR + 0.015, tz], 'y', 10)
  box('stainless', [0.03, 0.03, 0.03], [tx, ty + pipeR + 0.045, tz])
  box('black', [0.006, 0.006, 0.04], [tx, ty + pipeR + 0.065, tz + 0.02])
  // into the first sensor's side at mid-depth, and on from it to the next
  const sz = z + 0.08
  const xin = xs[0] - 0.12
  tube('sampleTube', [[tx, ty + pipeR + 0.06, tz], [tx, sy, tz], [tx, sy, sz], [xin, sy, sz], [xin, 0.92, sz], [xs[0] - 0.03, 0.92, sz]], 0.005, 0.04)
  for (let i = 1; i < xs.length; i++) tube('sampleTube', [[xs[i - 1] + 0.03, 0.88, sz], [xs[i] - 0.03, 0.88, sz]], 0.005)
  // the junction box on the right-hand post, its conduit down to the floor
  bbox('instrCover', [0.16, 0.16, 0.08], [x + w / 2, 1.62, z - 0.07], 0.006)
  cyl('galv', 0.012, 1.5, [x + w / 2 + 0.05, 0.79, z - 0.07], 'y', 10)
}

// ---- the step -----------------------------------------------------------------------------------------------------

// how often the bubbles' captions are rebuilt (s of sim time): each caption repaints only when its text changes
const DISPLAY_PERIOD_S = 0.25

/**
 * The step's half of the instruments: turns the gauge needles and the valve indicators, lights the level switches'
 * LEDs, and publishes every bubble's caption each tick (rebuilt every DISPLAY_PERIOD_S).
 * In: the site. Out: { drive(ctx, tx, out, plant) }, one per placed part.
 * Example: in the part's step, `instruments ??= createInstrumentDriver(INSTRUMENT_SITE)` then
 * `instruments.drive(ctx, tx, out, plant)` after the transmitters are written.
 */
function createInstrumentDriver(site) {
  const z = gaugeElevations(site)
  let shown = null
  let nextAt = -Infinity
  return {
    drive(ctx, tx, out, plant) {
      const pi = gaugePressures(out, plant.p202Speed, z)
      for (const [name, joint, face] of GAUGES) ctx.joints[joint] = needleAngle(pi[`PI${name.slice(2)}`], GAUGE_FACES[face].max)
      ctx.joints.XV101Indicator = fix8(plant.xv101 * (HALF_TURN / 2))
      ctx.joints.XV201Indicator = fix8(plant.xv201 * (HALF_TURN / 2))
      ctx.joints.XV202Indicator = fix8(plant.xv202 * (HALF_TURN / 2))
      ctx.lamps.LSHH101Led = out.lshh101
      ctx.lamps.LSHH301Led = out.lshh301
      if (!ctx.params[SHOW]) return
      if (!shown || out.t >= nextAt) {
        shown = instrumentDisplays(tx, out, pi)
        nextAt = out.t + DISPLAY_PERIOD_S
      }
      for (const name in shown) ctx.display(name, shown[name])
    },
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
// T-302's height from its volume; the part's step turns LT302's level into a depth with it. 0.32 m is the inside
// radius of the downloaded tank at its 0.5735 scale, and T302_H then ends just under its shoulder.
const T302_R = 0.32
const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)
const T302_BASE = 0.12
const T302_TOP = 0.7416
// the clear-well's concrete wall
const T301_WALL = Math.min(0.2, Math.max(0.03, T301_R * 0.08))

// T-101's sight window, cut through the downloaded tank's front between its base ring and roof edge (ASSETS.md)
const T101_WIN = { width: 0.44, y0: PLINTH_H + 0.06, y1: PLINTH_H + T101_H - 0.08 }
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
const P302_TOP = 0.3 // the dosing pump's stand, clear of the bund wall
const LCP = [-2.4, 0, -1.4]
const LCP_BOTTOM = 0.85 // the panel's underside on its stand: the gauges come to about 1.4 m
const PUMP_SHAFT = 0.4 // P-101 shaft height above the floor, = the T-101 outlet nozzle

// The downloaded pump set, baked 0.9 m long with its origin under the baseplate's centre (ASSETS.md): shaft height
// above the baseplate's underside, the suction flange face and the discharge flange's centre and top, and the
// stretch of shaft left bare where the model's coupling was cut out for the turning one.
const PUMP_MODEL = { shaft: 0.2161, suctionX: -0.4483, suctionR: 0.108, dischargeX: -0.358, dischargeTop: 0.4204, dischargeR: 0.071, couplingX: 0.0475 }
// the concrete plinth that brings the shaft to PUMP_SHAFT
const PUMP_PLINTH = r8(PUMP_SHAFT - PUMP_MODEL.shaft)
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
 * A flanged wedge gate valve (the downloaded "Wedge gate valve"), bore along +X and handwheel up as baked.
 * In: link name, the inlet end, the run's direction ('+x', '-x', '+z', '-z', '+y'), a size factor (1 = DN50; 1.12
 * gives the DN65 backwash line's 185 mm flanges). Out: a mesh link centred on the run, turned so the bore follows it
 * and the handwheel stands up, or faces the front on a riser.
 * Example: handValve('hv101', [x, 0.4, 0], '+x') puts the suction isolating valve on a horizontal run.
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
 * A pump set's links: the downloaded model, the shaft hub on a revolute joint (the coupling or fan, drawn by
 * plantGeometry, turns with it), the see-through coupling guard or fan cowl it shows through, the run lamp, and a
 * collider over the set. In: the pump's name and its spec from PUMPS. Out: { links, joint }.
 * Example: pumpRig('P101', PUMPS.P101) gives P101Set, P101Hub, P101Guard, P101Lamp, P101Body and P101Impeller.
 */

// The pump sets. Pump-local frame: origin on the floor under the baseplate centre, shaft along +X with the casing at
// -X (the suction end), the front +Z. `hub` is where the coupling sits, in that frame; `model.at` is where the
// downloaded set's origin goes (on its plinth).
const P101_AT = [P101_X, 0, 0]
const P202_AT = [P202_X, 0, BW_Z]
const P302_AT = [P302_X, P302_TOP, SKID_Z]
const COUPLING_AT = [PUMP_MODEL.couplingX, PUMP_SHAFT, 0]
// P-302's motor stands vertical; its fan, under the cowl cut from the model, turns about +Y. Pump-local, its origin
// on the middle of the pump's base.
const P302_FAN = [-0.039, 0.45, 0.097]
// its dosing head's middle, pump-local (the suction valve below it, the discharge valve above)
const P302_HEAD = [-0.2, 0.2, 0.14]
const PUMPS = {
  P101: {
    k: 1,
    yaw: 0,
    at: P101_AT,
    model: { asset: 'pumpSet', at: [0, PUMP_PLINTH, 0] },
    hub: COUPLING_AT,
    guard: { shape: { kind: 'box', size: [0.19, 0.13, 0.13] }, at: COUPLING_AT },
    station: [P101_X + 0.62, 0.3],
    collider: { size: [1.0, 0.62, 0.38], at: [0, 0.31, 0] },
  },
  P202: {
    k: P202_K,
    yaw: PI,
    at: P202_AT,
    model: { asset: 'pumpSet', at: [0, PUMP_PLINTH, 0] },
    hub: COUPLING_AT,
    guard: { shape: { kind: 'box', size: v8([0.19 * P202_K, 0.13 * P202_K, 0.13 * P202_K]) }, at: COUPLING_AT },
    station: [r8(P202_X - 0.62 * P202_K), BW_Z + 0.45],
    collider: { size: [1.0, 0.62, 0.38], at: [0, 0.31, 0] },
  },
  P302: {
    k: 1,
    yaw: 0,
    at: P302_AT,
    model: { asset: 'meteringPump', at: [0, 0, 0] },
    hub: P302_FAN,
    axis: [0, 1, 0],
    // the fan cowl, smoked so the fan shows through
    guard: { shape: { kind: 'cylinder', radius: 0.074, height: 0.1 }, at: P302_FAN, look: { color: [0.1, 0.11, 0.13], opacity: 0.45, outline: [0.3, 0.32, 0.35] } },
    // on top of the control unit, beside its status LEDs
    lamp: v8([P302_X + 0.118, P302_TOP + 0.553, SKID_Z - 0.017]),
    lampRotation: [0, 0, 0],
    collider: { size: [0.44, r8(P302_TOP + 0.55), 0.46], at: [0, r8(0.275 - P302_TOP / 2), 0] },
  },
}

// Pump-local ends of the suction and discharge pipework: the suction reducer's small end (DN50) and the top of the
// mating flange bolted to the discharge flange.
const REDUCER_LEN = 0.11
const PUMP_SUCTION_END = [r8(PUMP_MODEL.suctionX - 0.02 - REDUCER_LEN), PUMP_SHAFT, 0]
const PUMP_DISCHARGE_END = [PUMP_MODEL.dischargeX, r8(PUMP_PLINTH + PUMP_MODEL.dischargeTop + 0.02), 0]

// The nozzles and run ends the piping and the valves share, part-local.
const N = (() => {
  const t101Out = [T101_X + T101_R + 0.011, PUMP_SHAFT, 0]
  // the pipe ends at the pumps: the suction line's reducer and the discharge riser's mating flange (pumpNozzles)
  const p101Suction = placeLocal(PUMP_SUCTION_END, 1, 0, P101_AT)
  const p101Discharge = placeLocal(PUMP_DISCHARGE_END, 1, 0, P101_AT)
  const shaft202 = PUMP_SHAFT * P202_K
  const p202Suction = placeLocal(PUMP_SUCTION_END, P202_K, PI, P202_AT)
  const p202Discharge = placeLocal(PUMP_DISCHARGE_END, P202_K, PI, P202_AT)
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
// Each centrifugal pump's discharge riser, pump-local: a gauge tapping just above the mating flange, its gauge out to
// the suction side, then the isolating valve.
const TAP_DY = 0.05
const TAP_OUT = 0.15
const RISER_TAP = [PUMP_DISCHARGE_END[0], r8(PUMP_DISCHARGE_END[1] + TAP_DY), 0]
const RISER_GAUGE = [r8(PUMP_DISCHARGE_END[0] - TAP_OUT), r8(PUMP_DISCHARGE_END[1] + TAP_DY + 0.008), 0]
// the filter's inlet and outlet gauges, on short necks off the pipe tops
const F201_GAUGES = [[N.f201In[0] - 0.12, N.f201In[1] + PIPE_R, 0], [N.f201Out[0] + 0.1, N.f201Out[1] + PIPE_R, 0]]
const GAUGE_NECK = 0.05
// LCP-01's stand: two posts behind the panel, the panel's back face on them
const LCP_BACK = r8(LCP[2] - 0.098)

// What ./wtpInstruments.js needs of the layout: the pipe sizes, the vessels, the nozzles, where each gauge's stem and
// each actuated valve stands, P-101's place and its station, and the pipe-drawing helpers.
const INSTRUMENT_SITE = {
  PIPE_R,
  FLANGE_R,
  PLINTH_H,
  PUMP_SHAFT,
  N,
  T101: { x: T101_X, r: T101_R, h: T101_H },
  T301: { x: T301_X, z: T301_Z, r: T301_R, h: T301_H, roof: r8(PLINTH_H + T301_H + 0.18) },
  T302: { x: T302_X, z: SKID_Z, base: T302_BASE, top: T302_TOP },
  F201: { x: F201_X, r: F201_R },
  P101_AT,
  p101Station: PUMPS.P101.station,
  dischargeY: FT101_AT[1],
  FT101_AT,
  xv101At: XV101_AT,
  xv201At: XV201_AT,
  xv202At: XV202_AT,
  gauges: {
    pi101: placeLocal(RISER_GAUGE, 1, 0, P101_AT),
    pi202: placeLocal(RISER_GAUGE, P202_K, PI, P202_AT),
    pi201: v8([F201_GAUGES[0][0], F201_GAUGES[0][1] + GAUGE_NECK, 0]),
    pi203: v8([F201_GAUGES[1][0], F201_GAUGES[1][1] + GAUGE_NECK, 0]),
  },
  f201GaugeTaps: F201_GAUGES,
  gaugeNeck: GAUGE_NECK,
  bendPath,
  circle,
}

/**
 * The plant's rig: every link the step code moves or lights, the water columns, the glass the windows show, the
 * downloaded models (tanks, pump sets, hand valves, gauges, the local control panel), the tag plates and the
 * colliders.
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
  vesselT101(g, put, cyl, box)
  clearWell(g, put, cyl, box, bbox)
  filter(g, put, cyl, box)
  dosingSkid(g, put, cyl, box)
  for (const [name, spec] of Object.entries(PUMPS)) {
    if (name === 'P302') hub.push(...dosingPump(g, put, cyl, box, bbox, name, spec))
    else hub.push(...centrifugalPump(g, put, cyl, box, bbox, name, spec))
  }
  piping(g, put)
  valvesAndInstruments(g, put, cyl, box, bbox, flange)
  hub.push(...instrumentGeometry(g, put, INSTRUMENT_SITE))
  lcpStand(box)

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

/**
 * T-101, the raw water tank: the downloaded tank (a rig link) on a concrete plinth, with what the plant adds to it:
 * a stainless frame round its cut sight window and a level scale beside it, a roof manway, a vent, the radar's
 * nozzle, a caged access ladder, the overflow and the process nozzles.
 */
function vesselT101(g, put, cyl, box) {
  const x = T101_X
  const ro = T101_R + 0.01
  const top = PLINTH_H + T101_H
  put('concrete', g.lathe([[0, 0], [T101_R + 0.12, 0], [T101_R + 0.12, PLINTH_H - 0.02], [T101_R + 0.1, PLINTH_H], [0, PLINTH_H]], { segments: 48, center: [x, 0, 0] }))
  windowFrame(g, put, box, x, ro, T101_WIN)
  levelScale(put, g, x, 0, ro, PLINTH_H, T101_H, T101_WIN.width + 0.1)
  // roof manway and its cover, a vent with a mesh-capped gooseneck
  cyl('stainless', 0.2, 0.06, [x - 0.18, top + 0.03, -0.12])
  cyl('stainless', 0.22, 0.02, [x - 0.18, top + 0.07, -0.12])
  vent(g, put, [x + 0.25, top, -0.2], 0.04)
  // a caged ladder up the front, left of the window, past the roof to a handhold
  const lx = x - 0.45
  ladder(g, put, box, [lx, 0, r8(Math.sqrt(ro * ro - 0.45 * 0.45) + 0.2)], top + 1.0)
  // overflow: a side nozzle at the top dropping to the floor gully behind
  const ov = [x, top - 0.12, -ro]
  put('pipeRaw', g.sweep(circle(PIPE_R), bendPath([ov, [x, ov[1], -T101_R - 0.35], [x, 0.12, -T101_R - 0.35]], BEND), { caps: true, frame: 'transport' }))
  cyl('galv', FLANGE_R, 0.02, [x, ov[1], -ro - 0.06], 'z')
  // nozzles where the piping meets the shell
  nozzle(g, put, cyl, N.t101Out, 'x', 1)
  nozzle(g, put, cyl, N.t101In, 'x', -1)
}

/**
 * A stainless frame round a sight window cut in a round shell's front: two upright angles and a curved sill and
 * head. In: the builder, bucket helpers, the tank's x, the shell's outer radius, the window { width, y0, y1 }.
 * Example: T-101's frame hides the ragged cut the window left in the downloaded tank's wall.
 */
function windowFrame(g, put, box, x, ro, win) {
  const half = win.width / 2
  const zs = Math.sqrt(ro * ro - half * half)
  for (const s of [-1, 1]) box('stainless', [0.05, win.y1 - win.y0 + 0.05, 0.012], [x + s * (half + 0.012), (win.y0 + win.y1) / 2, zs + 0.006])
  const arc = []
  for (let i = 0; i <= 12; i++) {
    const a = Math.asin((half + 0.035) / (ro + 0.006)) * (i / 6 - 1)
    arc.push([x + (ro + 0.006) * Math.sin(a), 0, (ro + 0.006) * Math.cos(a)])
  }
  for (const y of [win.y0, win.y1]) put('stainless', g.sweep([[-0.025, -0.006], [0.025, -0.006], [0.025, 0.006], [-0.025, 0.006]], arc.map((p) => v8([p[0], y, p[2]])), { caps: true, frame: 'transport' }))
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
  // T-302 (the downloaded tank, a rig link) stands on a moulded base
  cyl('hdpe', T302_R + 0.03, T302_BASE - 0.05, [T302_X, (T302_BASE + 0.05) / 2, z], 'y', 32)
  const top = T302_BASE + T302_TOP
  // the stand for P-302, as wide and deep as the pump's feet
  box('galv', [0.46, 0.02, 0.48], [P302_X, P302_TOP - 0.01, z])
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('galv', [0.03, P302_TOP - 0.05, 0.03], [P302_X + sx * 0.21, (P302_TOP + 0.05) / 2, z + sz * 0.22])
  // suction lance down through the tank's lid, over to the dosing head's foot valve; the dosing line out of its top
  const head = [P302_X + P302_HEAD[0], P302_TOP + P302_HEAD[1], z + P302_HEAD[2]]
  const lance = [T302_X + 0.1, top, z]
  put('white', g.sweep(circle(0.007, 8), bendPath([[lance[0], T302_BASE + 0.05, z], [lance[0], top + 0.15, z], [head[0] - 0.08, top + 0.15, z], [head[0] - 0.08, top + 0.15, head[2]], [head[0] - 0.08, head[1] - 0.06, head[2]], [head[0], head[1] - 0.06, head[2]]], 0.05), { caps: true, frame: 'transport' }))
  cyl('black', 0.04, 0.03, [lance[0], top + 0.012, z], 'y', 16)
  const out = [head[0], head[1] + 0.1, head[2]]
  // the dosing line rises beside the tank and drops through the roof to a lance near the inlet side
  const roof = PLINTH_H + T301_H + 0.18
  const dx = T301_X + Math.max(0.2, T301_RO - 0.45)
  put('white', g.sweep(circle(0.007, 8), bendPath([out, [out[0], roof + 0.35, out[2]], [out[0], roof + 0.35, T301_Z], [dx, roof + 0.35, T301_Z], [dx, roof + 0.02, T301_Z]], 0.06), { caps: true, frame: 'transport' }))
  cyl('stainless', 0.03, 0.05, [dx, roof + 0.025, T301_Z], 'y', 14)
}

/**
 * What the plant adds round a downloaded end-suction pump set: its concrete plinth, the suction reducer and the
 * flange mated to each pump flange, the discharge riser's gauge tapping, and the local control station on a post.
 * In: the builder, the bucket helpers, its name and PUMPS spec.
 * Out: the hub MeshParts (the coupling and its marker), drawn in the hub link's own frame.
 * Example: centrifugalPump(g, put, cyl, box, bbox, 'P202', PUMPS.P202) for the backwash pump, 1.1 times P-101.
 */
function centrifugalPump(g, put, cyl, box, bbox, name, spec) {
  const { k, yaw, at } = spec
  const S = PUMP_SHAFT
  const M = PUMP_MODEL
  const L = {}
  const lput = (mat, d) => (L[mat] ??= []).push(d)
  const lc = (mat, r, h, c, axis, seg) => lput(mat, g.cylinder(r, h, c, { axis: axis ?? 'y', segments: seg ?? 20 }))
  // the plinth under the set's baseplate
  lput('concrete', g.bevelBox([1.0, PUMP_PLINTH, 0.38], [0, PUMP_PLINTH / 2, 0], 0.01))
  // suction: the flange bolted to the pump's, and a concentric reducer down to the DN50 line
  lc('galv', M.suctionR, 0.02, [M.suctionX - 0.01, S, 0], 'x', 28)
  lput('pipeRaw', g.lathe([[0, M.suctionX - 0.02], [0.05, M.suctionX - 0.02], [PIPE_R, M.suctionX - 0.02 - REDUCER_LEN], [0, M.suctionX - 0.02 - REDUCER_LEN]], { axis: 'x', segments: 24, center: [0, S, 0] }))
  // discharge: the flange bolted to the pump's, under the riser
  lc('galv', M.dischargeR, 0.02, [M.dischargeX, PUMP_PLINTH + M.dischargeTop + 0.01, 0], 'y', 24)
  // the gauge tapping: a half-inch nipple out of the riser and an elbow up to the gauge
  const tap = RISER_TAP
  lc('stainless', 0.008, TAP_OUT, [tap[0] - TAP_OUT / 2, tap[1], 0], 'x', 10)
  lc('stainless', 0.012, 0.02, [RISER_GAUGE[0], tap[1], 0], 'y', 10)
  // map the set into the plant (scale, turn, move)
  const q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  for (const [mat, list] of Object.entries(L)) put(mat, g.transform(g.merge(...list), { scale: k, rotate: q, translate: at }))
  // local control station on a post at the motor end, facing the front: start, stop and the run lamp (a rig link)
  const [sx, sz] = spec.station
  box('galv', [0.04, 1.05, 0.04], [sx, 0.525, sz - 0.05])
  bbox('white', [0.13, 0.2, 0.08], [sx, 1.1, sz], 0.008)
  cyl('green', 0.012, 0.02, [sx - 0.03, 1.06, sz + 0.045], 'z', 16)
  cyl('red', 0.012, 0.02, [sx + 0.03, 1.06, sz + 0.045], 'z', 16)
  // the coupling, on the hub, in the gap cut for it: two half-couplings, the spacer, and a stripe that shows it turning
  const half = (x0, x1) => g.lathe([[0, x0], [0.045, x0], [0.045, x1], [0, x1]], { axis: 'x', segments: 24 })
  const coupling = g.transform(g.merge(half(-0.065, -0.022), half(0.018, 0.06), g.cylinder(0.018, 0.15, [0, 0, 0], { axis: 'x', segments: 12 })), { scale: k })
  const stripe = g.transform(g.box([0.1, 0.012, 0.014], [0, 0.046, 0]), { scale: k })
  return [
    { desc: coupling, material: 'stainless', link: `${name}Hub` },
    { desc: stripe, material: 'yellow', link: `${name}Hub` },
  ]
}

/**
 * What the plant adds to the downloaded metering pump (P-302, a rig link): the motor fan on the hub, turning about
 * the vertical motor's axis under the smoked cowl (the rig's guard), and the cowl's grille on top.
 * In: the builder, the bucket helpers, its name and PUMPS spec. Out: the hub MeshParts (the fan).
 */
function dosingPump(g, put, cyl, box, bbox, name, spec) {
  const fan = placeLocal(spec.hub, 1, 0, spec.at)
  cyl('grate', 0.07, 0.004, [fan[0], fan[1] + 0.051, fan[2]], 'y', 24)
  const blades = []
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3
    blades.push(g.transform(g.box([0.055, 0.03, 0.006], [0.037, 0, 0]), { rotate: [0, Math.sin(a / 2), 0, Math.cos(a / 2)] }))
  }
  return [{ desc: g.merge(...blades, g.cylinder(0.014, 0.034, [0, 0, 0], { segments: 14 })), material: 'yellow', link: `${name}Hub` }]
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
 * The actuated valves (XV-101, XV-201, XV-202: wafer butterfly bodies with pneumatic rack-and-pinion actuators and
 * solenoids). Their position switch boxes are instruments (./wtpInstruments.js). In: the builder and the bucket helpers.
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
    // solenoid valve on the actuator's front
    bbox('black', [0.04, 0.05, 0.03], [p[0] + (axis === 'x' ? 0.04 : 0.06), p[1] + 0.21, p[2] + (axis === 'x' ? 0.06 : 0.0)], 0.004)
  }
  xv(XV101_AT, 'x')
  xv(XV201_AT, 'x')
  xv(XV202_AT, 'z')
}

/**
 * LCP-01's stand (the panel itself is the downloaded model on the rig): two galvanised posts behind it on a
 * concrete pad, a crossbar under the panel carrying its tag plate, and a rain hood over the top.
 * In: the box helper. Out: nothing; it adds to the buckets.
 */
function lcpStand(box) {
  const [x, , z] = LCP
  const zp = LCP_BACK - 0.03
  box('concrete', [0.7, 0.06, 0.36], [x, 0.03, z])
  for (const s of [-1, 1]) {
    box('galv', [0.05, LCP_BOTTOM + 0.75, 0.05], [x + s * 0.24, (LCP_BOTTOM + 0.75) / 2, zp])
    box('galv', [0.12, 0.01, 0.12], [x + s * 0.24, 0.065, zp])
  }
  box('galv', [0.6, 0.12, 0.02], [x, LCP_BOTTOM - 0.12, LCP_BACK - 0.01])
  box('galv', [0.68, 0.012, 0.3], [x, LCP_BOTTOM + 0.76, z + 0.02])
}

const TRANSMITTERS = [
  ['LT101', '%', 'T-101 level'],
  ['FT101', 'l/min', 'P-101 discharge flow'],
  ['PT101', 'bar', 'P-101 discharge pressure'],
  ['TT101', '°C', 'Water temperature'],
  ['P101_VIB', 'g', 'P-101 acceleration RMS'],
  ['P101_VIB_VEL', 'mm/s', 'P-101 velocity RMS (ISO 10816)'],
  ['P101_CUR', 'A', 'P-101 motor-side RMS current (from the VFD)'],
  ['P101_VOLT', 'V', 'P-101 motor-side RMS voltage (from the VFD, V/f)'],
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
  ['ZSC201', 'XV-201 closed limit switch'],
  ['ZSC202', 'XV-202 (filter-to-waste) closed limit switch'],
  ['LSHH101', 'T-101 high-high level switch, independent of LT101 (trips at 95 %)'],
  ['LSHH301', 'T-301 high-high level switch, independent of LT301 (trips at 95 %)'],
]
// Truth-only diagnostics for dataset labels and tests. The PLC must never read them (contract, "The one rule").
const TRUTHS = [
  ['TRUTH_T101_OVERFLOW', 'l/min', 'T-101 overflow over its weir'],
  ['TRUTH_T301_OVERFLOW', 'l/min', 'T-301 overflow over its weir'],
  ['TRUTH_FT101', 'l/min', 'P-101 true flow'],
  ['TRUTH_CAVITATION', '0-1', 'P-101 cavitation intensity'],
  ['TRUTH_AIR_ENTRAINMENT', '0-1', 'P-101 air entrainment fraction'],
  ['TRUTH_F201_TO_WASTE', 'l/min', 'Filtered water sent to drain through XV-202'],
]
const COMMANDS = [
  ['XV101_OPEN', 'BOOL', 'Inlet valve open'],
  ['P101_RUN', 'BOOL', 'Intake pump run'],
  ['P101_SPEED_SP', 'REAL', 'Intake pump VFD speed setpoint, %'],
  ['XV201_OPEN', 'BOOL', 'Filter outlet valve open (closed during backwash)'],
  ['XV202_OPEN', 'BOOL', 'Filter-to-waste valve open (only during ripening, with XV-201 shut)'],
  ['P202_RUN', 'BOOL', 'Backwash pump run'],
  ['P302_RUN', 'BOOL', 'Dosing pump run'],
  ['P302_SPEED_SP', 'REAL', 'Dosing pump stroke-rate setpoint, %'],
]
// Equipment degradation, written by a test's equipment faults toward the parts. They are fixed names, never PLC
// variables, so they are not tag params; a missing one reads 0.
const SIM_TAGS = {
  bearing: 'SIM_P101_BEARING',
  imbalance: 'SIM_P101_IMBALANCE',
  strainer: 'SIM_P101_STRAINER',
  fouling: 'SIM_F201_FOULING',
  p302Wear: 'SIM_P302_WEAR',
  rawTurbidity: 'SIM_RAW_TURBIDITY',
  waterTemp: 'SIM_WATER_TEMP',
}

/**
 * The part's tag params, one per contract tag, each defaulting to the contract's name.
 * In: nothing. Out: the params object entries for the transmitters, their quality tags, feedbacks, truth tags and
 * commands.
 * Used once, to build `params` below.
 */
function tagParams() {
  const out = {}
  for (const [tag, unit, what] of TRANSMITTERS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Comms', desc: `${what} (${unit}).` }
    out[`${tag}_Q`] = { type: 'tag', dir: 'out', stType: 'BOOL', default: `${tag}_Q`, label: `${tag}_Q`, group: 'Comms/Quality', desc: `${tag} quality: true while the transmitter's signal is good.` }
  }
  for (const [tag, what] of FEEDBACKS) out[tag] = { type: 'tag', dir: 'out', stType: 'BOOL', default: tag, label: tag, group: 'Comms', desc: `${what}.` }
  for (const [tag, unit, what] of TRUTHS) {
    out[tag] = { type: 'tag', dir: 'out', stType: 'REAL', default: tag, unit, label: tag, group: 'Truth', desc: `${what} (${unit}). For dataset labels and tests only; the PLC never reads it.` }
  }
  for (const [tag, type, what] of COMMANDS) {
    out[tag] = { type: 'tag', dir: 'in', stType: type, default: tag, label: tag, group: 'Comms', desc: `${what}.`, ...(type === 'REAL' ? { unit: '%' } : {}) }
  }
  return out
}

// the plant's state: one per placed part, made on the first tick from the start params. Its two random streams come
// from the seed param alone (ctx.rng is seeded from every param, so a profile change would reseed the physics).
let plant = null
let physicsRng = null
let instrumentRng = null
let instruments = null

definePart({
  lamps: ['P101Run', 'P202Run', 'P302Run', ...INSTRUMENT_LAMPS],
  joints: ['t101Level', 't301Level', 't302Level', 'P101Impeller', 'P202Impeller', 'P302Impeller', ...INSTRUMENT_JOINTS],
  params: {
    rawInflowLpm: { type: 'number', default: WTP.RAW_INFLOW_LPM, min: 0, max: 400, step: 1, unit: 'l/min', label: 'Raw inflow', group: 'Process', desc: 'Mean raw water flow into T-101 while XV-101 is open. It swings slowly over the day.' },
    demandLpm: { type: 'number', default: WTP.DEMAND_LPM, min: 0, max: 300, step: 1, unit: 'l/min', label: 'Demand', group: 'Process', desc: 'Mean treated water drawn from T-301. It swings slowly over the day.' },
    rawTurbidityNtu: { type: 'number', default: WTP.RAW_TURBIDITY_NTU, min: 0, max: 500, step: 0.5, unit: 'NTU', label: 'Raw turbidity', group: 'Process', desc: 'Turbidity of the raw water. SIM_RAW_TURBIDITY above 0 overrides it.' },
    dayLengthS: { type: 'number', default: WTP.DAY_S, min: 60, max: 172800, step: 60, unit: 's', label: 'Day length', group: 'Process', desc: 'The period of the daily swing in inflow, demand and water temperature.' },
    t101StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-101 start level (%)', group: 'Start state', desc: 'T-101 level when the run starts.' },
    t301StartPct: { type: 'number', default: 60, min: 0, max: 100, step: 1, label: 'T-301 start level (%)', group: 'Start state', desc: 'T-301 level when the run starts.' },
    t302StartPct: { type: 'number', default: 80, min: 0, max: 100, step: 1, label: 'T-302 start level (%)', group: 'Start state', desc: 'Hypochlorite tank level when the run starts.' },
    chlorineStart: { type: 'number', default: 1.0, min: 0, max: 5, step: 0.05, label: 'Start chlorine (mg/L)', group: 'Start state', desc: 'Free chlorine in T-301 when the run starts.' },
    depositStart: { type: 'number', default: START_SIGMA, min: 0, max: 6000, step: 50, unit: 'g/m²', label: 'Start filter deposit', group: 'Start state', desc: 'Solids held in F-201 when the run starts. 0 is a clean bed; about 2850 g/m² reaches the 0.6 bar backwash point at 125 l/min, about 33 h of 5 NTU water.' },
    backwashRateMh: { type: 'number', default: WTP.BACKWASH_RATE_M_H, min: 20, max: 60, step: 1, unit: 'm/h', label: 'Backwash rate', group: 'Process', desc: 'P-202 backwash rate over the filter area. 40 m/h lifts 0.55 mm sand by 20-30 %.' },
    alkalinityMg: { type: 'number', default: WTP.ALKALINITY_MG, min: 5, max: 400, step: 5, unit: 'mg/L CaCO3', label: 'Alkalinity', group: 'Process', desc: 'Raw water alkalinity. It buffers the pH rise the hypochlorite causes.' },
    instrumentProfile: {
      type: 'enum',
      default: 'industrial',
      options: [{ value: 'industrial', label: 'Industrial (datasheet transmitters)' }, { value: 'skab', label: 'SKAB channel artefacts' }],
      label: 'Instrument profile',
      group: 'Process',
      desc: 'How the transmitters report the same physics. skab adds the SKAB rig\'s PT101 zero error and steps and its noisy current and voltage, for the SKAB comparison only.',
    },
    seed: { type: 'number', default: 1, min: 0, max: 1000000, step: 1, label: 'Noise seed', group: 'Process', desc: 'Picks the run: its healthy vibration baseline, its instruments\' calibration errors and its noise. The process is the same for every seed.' },
    ...INSTRUMENT_PARAMS,
    ...tagParams(),
  },
  geometry(g) {
    return plantGeometry(g)
  },
  step(ctx) {
    const p = ctx.params
    if (!plant) {
      physicsRng = seededRng(p.seed * 2 + 1)
      instrumentRng = seededRng(p.seed * 2 + 2)
      plant = createPlantState({ t101Pct: p.t101StartPct, t301Pct: p.t301StartPct, t302Pct: p.t302StartPct, chlorine: p.chlorineStart, sigma: p.depositStart, alkalinity: p.alkalinityMg }, physicsRng)
    }
    const bool = (name) => (name ? ctx.readTag(name) : false)
    const num = (name) => (name ? ctx.readNumber(name) : 0)
    const cmd = {
      xv101: bool(p.XV101_OPEN),
      p101Run: bool(p.P101_RUN),
      p101SpeedPct: num(p.P101_SPEED_SP),
      xv201: bool(p.XV201_OPEN),
      xv202: bool(p.XV202_OPEN),
      p202Run: bool(p.P202_RUN),
      p302Run: bool(p.P302_RUN),
      p302SpeedPct: num(p.P302_SPEED_SP),
    }
    const sim = {
      bearing: wtpClamp(ctx.readNumber(SIM_TAGS.bearing), 0, 1),
      imbalance: wtpClamp(ctx.readNumber(SIM_TAGS.imbalance), 0, 1),
      strainer: wtpClamp(ctx.readNumber(SIM_TAGS.strainer), 0, 1),
      fouling: wtpClamp(ctx.readNumber(SIM_TAGS.fouling), 0, 1),
      p302Wear: wtpClamp(ctx.readNumber(SIM_TAGS.p302Wear), 0, 1),
      rawTurbidity: ctx.readNumber(SIM_TAGS.rawTurbidity) > 0 ? ctx.readNumber(SIM_TAGS.rawTurbidity) : p.rawTurbidityNtu,
      // 0 (the tag absent) means no override; water at 0 °C is outside this plant's range anyway
      waterTemp: ctx.readNumber(SIM_TAGS.waterTemp),
    }
    const env = { rawInflowLpm: p.rawInflowLpm, demandLpm: p.demandLpm, dayS: p.dayLengthS, backwashRateMh: p.backwashRateMh }
    const out = stepPlant(plant, cmd, sim, env, ctx.dt, physicsRng)
    const tx = transmitterValues(plant, instrumentRng, p.instrumentProfile, ctx.dt)

    // what the transmitters report, each with a good quality bit; faults act on these after the part
    for (const [tag] of TRANSMITTERS) {
      const name = p[tag]
      if (name) ctx.writeNumber(name, tx[tag])
      const q = p[`${tag}_Q`]
      if (q) ctx.writeTag(q, true)
    }
    if (p.P101_RUNNING) ctx.writeTag(p.P101_RUNNING, out.p101Running)
    if (p.ZSO101) ctx.writeTag(p.ZSO101, out.xv101Open)
    if (p.ZSC201) ctx.writeTag(p.ZSC201, out.xv201Closed)
    if (p.ZSC202) ctx.writeTag(p.ZSC202, out.xv202Closed)
    if (p.LSHH101) ctx.writeTag(p.LSHH101, out.lshh101)
    if (p.LSHH301) ctx.writeTag(p.LSHH301, out.lshh301)
    const truth = {
      TRUTH_T101_OVERFLOW: out.overflow101,
      TRUTH_T301_OVERFLOW: out.overflow301,
      TRUTH_FT101: out.flow,
      TRUTH_CAVITATION: out.cavitation,
      TRUTH_AIR_ENTRAINMENT: out.air,
      TRUTH_F201_TO_WASTE: out.toWaste,
    }
    for (const [tag] of TRUTHS) if (p[tag]) ctx.writeNumber(p[tag], truth[tag])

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
    // the gauges, valve indicators and switch LEDs follow the plant; the tag bubbles show what the transmitters report
    instruments ??= createInstrumentDriver(INSTRUMENT_SITE)
    instruments.drive(ctx, tx, out, plant)
  },
})
