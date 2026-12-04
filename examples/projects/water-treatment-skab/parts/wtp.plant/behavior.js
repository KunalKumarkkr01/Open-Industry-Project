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

const LABEL_INK = [0.03, 0.03, 0.05]

const T302_R = 0.3
const T302_H = WTP.T302_VOLUME_L / 1000 / (Math.PI * T302_R * T302_R)

// The transmitters as the contract lists them: tag, unit, what it reports. Each also gets a `<TAG>_Q` quality tag.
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

// the plant's state: one per placed part, made on the first tick from the start params. Its two random streams come
// from the seed param alone (ctx.rng is seeded from every param, so a profile change would reseed the physics).
let plant = null
let physicsRng = null
let instrumentRng = null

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
    ...tagParams(),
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
  },
})
