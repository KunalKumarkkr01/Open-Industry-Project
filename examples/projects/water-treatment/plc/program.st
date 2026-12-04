(* WTP-B water treatment plant control, v2 (docs/wtp/contract.md "Control program", docs/wtp/control-v2.md).

   The program reads only what the transmitters and switches report and writes only commands. It never passes a
   process value from one stage to another, and it never reads a TRUTH_ tag: the wtp.plant part owns the water.

   Sections, in scan order:
     1. clock          a one-second pulse for the PI loops, counters and step times
     2. signal faults  LT101, LT301, DPT201 and AIT301 range and quality latches (cleared by RESET once healthy)
     3. HH switches    LSHH101 and LSHH301 trip latches
     4. level alarms   LT101 and LT301 low-low and high-high
     5. P-101 protect  vibration alarm and trip, run feedback, no-flow (dry run) trip
     6. valve checks   XV-201 and XV-202 command against their closed limit switches
     7. backwash       triggers, request, start permissive and the sequence
     8. P-101          permissives with restart margins, level PI with anti-windup
     9. T-101 inlet    XV-101 hysteresis and its fail-safe closing
    10. chlorine       compound loop (flow-paced ratio with residual PI trim) and its bad-analyser fallback
    11. quality alarms AIT201, AIT301, DPT201

   Faults and trips latch until RESET, and RESET is evaluated before the set condition in each latch, so it cannot
   clear a fault that is still present. Process alarms are not latched: each has an on-delay and a deadband
   (ISA-18.2) through ALARM_LIMIT. *)

(* An analog alarm with an on-delay and a deadband (ISA-18.2 §10: both suppress chattering).
   In: PV, LIMIT, DEADBAND (in PV units), HIGH (TRUE for a high alarm, FALSE for a low one), ENABLE, DELAY.
   Out: Q, set once PV has been beyond LIMIT for DELAY, cleared once PV is back inside LIMIT by DEADBAND or the
   alarm is disabled. Example: the T-301 high-high alarm, LT301 > 90 % for 60 s, clearing below 85 %. *)
FUNCTION_BLOCK ALARM_LIMIT
VAR_INPUT
  PV : REAL;
  LIMIT : REAL;
  DEADBAND : REAL;
  HIGH : BOOL;
  ENABLE : BOOL;
  DELAY : TIME;
END_VAR
VAR_OUTPUT
  Q : BOOL;
END_VAR
VAR
  OnDelay : TON;
  Beyond : BOOL;
  Back : BOOL;
END_VAR
IF HIGH THEN
  Beyond := PV > LIMIT;
  Back := PV < LIMIT - DEADBAND;
ELSE
  Beyond := PV < LIMIT;
  Back := PV > LIMIT + DEADBAND;
END_IF;
OnDelay(IN := ENABLE AND Beyond, PT := DELAY);
IF OnDelay.Q THEN
  Q := TRUE;
END_IF;
IF NOT ENABLE OR Back THEN
  Q := FALSE;
END_IF;
END_FUNCTION_BLOCK

(* A transmitter health latch. A signal is bad when its quality bit is false or its value is outside the span by
   more than 2 % (below 3.68 mA or above 20.32 mA on 4-20 mA, inside NAMUR NE 43's failure band, so a wire break at
   0 mA is always caught).
   In: PV, GOOD (the <TAG>_Q bit), LO and HI (the span), CLEAR (RESET).
   Out: BAD (now), FAULT (latched until CLEAR while the signal is healthy), LAST_GOOD (PV before the fault).
   Example: LT301 disconnects, BAD and FAULT go true at once and LAST_GOOD keeps the last healthy level. *)
FUNCTION_BLOCK SIGNAL_FAULT
VAR_INPUT
  PV : REAL;
  GOOD : BOOL;
  LO : REAL;
  HI : REAL;
  CLEAR : BOOL;
END_VAR
VAR_OUTPUT
  BAD : BOOL;
  FAULT : BOOL;
  LAST_GOOD : REAL;
END_VAR
VAR
  Margin : REAL;
END_VAR
Margin := 0.02 * (HI - LO);
BAD := NOT GOOD OR PV < LO - Margin OR PV > HI + Margin;
IF CLEAR AND NOT BAD THEN
  FAULT := FALSE;
END_IF;
IF BAD THEN
  FAULT := TRUE;
END_IF;
IF NOT FAULT THEN
  LAST_GOOD := PV;
END_IF;
END_FUNCTION_BLOCK

(* A PI controller, called once per DT seconds, with clamping anti-windup: the integral does not grow while the
   output is saturated in the direction the error pushes, and it stays inside the output limits. While RUN is false
   the output holds its last value, which is both the "hold last good" behaviour and bumpless restart.
   In: SP, PV, KP (output units per PV unit), TI (s), DT (s), OUT_MIN, OUT_MAX, I_INIT (first integral), RUN.
   Out: OUT. Direct acting: OUT rises when PV is below SP. Example: the LT301 level loop driving P-101's speed. *)
FUNCTION_BLOCK PI_AW
VAR_INPUT
  SP : REAL;
  PV : REAL;
  KP : REAL;
  TI : REAL;
  DT : REAL;
  OUT_MIN : REAL;
  OUT_MAX : REAL;
  I_INIT : REAL;
  RUN : BOOL;
END_VAR
VAR_OUTPUT
  OUT : REAL;
END_VAR
VAR
  Started : BOOL;
  I : REAL;
  Err : REAL;
  Step : REAL;
  Raw : REAL;
END_VAR
IF NOT Started THEN
  I := I_INIT;
  OUT := I_INIT;
  Started := TRUE;
END_IF;
IF RUN THEN
  Err := SP - PV;
  Step := KP / TI * Err * DT;
  Raw := KP * Err + I + Step;
  IF NOT ((Raw > OUT_MAX AND Err > 0.0) OR (Raw < OUT_MIN AND Err < 0.0)) THEN
    I := I + Step;
  END_IF;
  IF I > OUT_MAX THEN I := OUT_MAX; END_IF;
  IF I < OUT_MIN THEN I := OUT_MIN; END_IF;
  OUT := KP * Err + I;
  IF OUT > OUT_MAX THEN OUT := OUT_MAX; END_IF;
  IF OUT < OUT_MIN THEN OUT := OUT_MIN; END_IF;
END_IF;
END_FUNCTION_BLOCK

VAR_INPUT
  LT101 : REAL;
  FT101 : REAL;
  PT101 : REAL;
  TT101 : REAL;
  P101_VIB : REAL;
  P101_VIB_VEL : REAL;
  P101_CUR : REAL;
  P101_VOLT : REAL;
  P101_TMOT : REAL;
  DPT201 : REAL;
  AIT201 : REAL;
  LT301 : REAL;
  AIT301 : REAL;
  AIT302 : REAL;
  LT302 : REAL;
  LT101_Q : BOOL;
  FT101_Q : BOOL;
  PT101_Q : BOOL;
  TT101_Q : BOOL;
  P101_VIB_Q : BOOL;
  P101_VIB_VEL_Q : BOOL;
  P101_CUR_Q : BOOL;
  P101_VOLT_Q : BOOL;
  P101_TMOT_Q : BOOL;
  DPT201_Q : BOOL;
  AIT201_Q : BOOL;
  LT301_Q : BOOL;
  AIT301_Q : BOOL;
  AIT302_Q : BOOL;
  LT302_Q : BOOL;
  P101_RUNNING : BOOL;
  ZSO101 : BOOL;
  ZSC201 : BOOL;
  ZSC202 : BOOL;
  LSHH101 : BOOL;
  LSHH301 : BOOL;
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  XV101_OPEN : BOOL;
  P101_RUN : BOOL;
  P101_SPEED_SP : REAL := 70.0;
  XV201_OPEN : BOOL := TRUE;
  XV202_OPEN : BOOL;
  P202_RUN : BOOL;
  P302_RUN : BOOL;
  P302_SPEED_SP : REAL := 28.0;
  ALM_LT101_FAULT : BOOL;
  ALM_LT301_FAULT : BOOL;
  ALM_LT101_LL : BOOL;
  ALM_LT101_HH : BOOL;
  ALM_LT301_LL : BOOL;
  ALM_LT301_HH : BOOL;
  ALM_P101_TRIP : BOOL;
  ALM_P101_VIB_HI : BOOL;
  ALM_P101_NOFLOW : BOOL;
  ALM_DPT201_HI : BOOL;
  ALM_DPT201_FAULT : BOOL;
  ALM_AIT201_HI : BOOL;
  ALM_AIT301_LO : BOOL;
  ALM_AIT301_HI : BOOL;
  ALM_AIT301_FAULT : BOOL;
  ALM_XV201_FAIL : BOOL;
  ALM_XV202_FAIL : BOOL;
  BACKWASH_ACTIVE : BOOL;
END_VAR
VAR CONSTANT
  (* P-101 vibration (g RMS). These are the v1 values pooled over SKAB's normal baselines
     (docs/wtp/skab-calibration.json). The physics workstream re-derives them at the v2 operating point as the
     normal mean + 3 sigma (alarm) and + 6 sigma (trip), in docs/wtp/physics-v2.md; change them here only. *)
  VIB_ALARM_G : REAL := 0.372;   (* normal mean + 3 sigma, pooled over seeds and filter runs (docs/wtp/physics-v2.md) *)
  VIB_TRIP_G : REAL := 0.493;    (* normal mean + 6 sigma *)
  VIB_DEADBAND_G : REAL := 0.015;

  (* T-101 *)
  LT101_OPEN_PCT : REAL := 40.0;
  LT101_CLOSE_PCT : REAL := 85.0;
  LT101_STOP_PCT : REAL := 15.0;
  LT101_RESTART_PCT : REAL := 20.0;
  LT101_HH_PCT : REAL := 90.0;
  (* time with P-101 stopped before XV-101 closes: T-101 holds 300 L between the 85 % close point and its rim, and
     the raw inflow peaks near 200 l/min, so 60 s leaves a margin if LT101 sticks without a fault *)
  INLET_HOLD : TIME := T#60s;

  (* T-301 *)
  LT301_SP : REAL := 60.0;
  LT301_STOP_PCT : REAL := 90.0;
  LT301_RESTART_PCT : REAL := 85.0;
  LT301_LL_PCT : REAL := 20.0;
  LT301_HH_PCT : REAL := 90.0;
  LT301_FAULT_HOLD : TIME := T#60s;

  (* level alarms: 5 % deadband and 60 s on-delay, the usual starting values for level (ISA-18.2, EEMUA 191) *)
  LEVEL_DB : REAL := 5.0;
  LEVEL_DELAY : TIME := T#60s;

  (* level PI on LT301 driving P-101 speed. T-301 is a 72 m3 clear-well, so the loop is slow by design; Ti 3600 s is from
     the 24 h sizing runs in docs/wtp/physics-v2.md. Over a 15 NTU filter run the speed must climb about 4 % an hour as
     the bed's head loss grows, and a PI on an integrating tank follows such a ramp with an offset of rate * Ti / Kp:
     3.7 % at Kp 1.2, which started backwashes from about 57 % and took LT301 to 45 %. Kp 3 makes it 1.5 % and raises
     the damping 0.5 * sqrt(Kp * K * Ti) (K about 8e-5 %/s per % speed) from 0.3 to 0.47. The surge after a backwash,
     for which physics-v2.md turned down a faster loop, is held by the flow limit below *)
  LEVEL_KP : REAL := 3.0;
  LEVEL_TI : REAL := 3600.0;
  SPEED_MIN : REAL := 40.0;
  SPEED_MAX : REAL := 100.0;
  (* the speed the loop starts from: the normal point, 125 l/min on a mid-run bed (physics-v2.md, 69.9 %). At T-301's
     setpoint the loop has no error to move it, so a higher start runs P-101 above demand for hours *)
  SPEED_INIT : REAL := 70.0;
  (* P-101 flow limit: T-101's raw supply is 220 l/min with a 10 % daily swing (physics-v2.md), so P-101 must not draw
     more than its daily low for long, or a refill after a backwash empties T-101 down to the 15 % low stop. A clean
     bed passes 200 l/min at about 82 % speed and up to 268 at full speed. While FT101 reads above the limit, the
     speed limit falls by FLOW_LIMIT_GAIN % per second per l/min over it, and it rises back the same way, up to
     SPEED_MAX. FT101 over its range still counts (it saturates at 257.8 l/min); a lost FT101 (_Q false) releases
     the limit *)
  FLOW_LIMIT_LPM : REAL := 200.0;
  FLOW_LIMIT_GAIN : REAL := 0.05;

  (* P-101 protection *)
  (* the flow at 100 % speed; the expected flow at speed s is about FLOW_FULL_LPM * s (pump affinity) *)
  FLOW_FULL_LPM : REAL := 190.0;   (* full-speed flow at the terminal filter deposit, the lowest it gets (physics-v2.md) *)
  NOFLOW_FRACTION : REAL := 0.2;
  NOFLOW_DELAY : TIME := T#10s;
  (* the VFD ramps 0 to full in 5-20 s; no-flow is not judged before the ramp ends *)
  RAMP_SETTLE : TIME := T#20s;
  NO_FEEDBACK_DELAY : TIME := T#3s;
  VIB_TRIP_DELAY : TIME := T#3s;
  VIB_ALARM_DELAY : TIME := T#60s;   (* normal refills cross the alarm for at most 52 s (physics-v2.md) *)
  VALVE_CHECK_DELAY : TIME := T#10s;

  (* backwash triggers and permissives *)
  DP_BACKWASH_BAR : REAL := 0.6;
  DP_TRIGGER_DELAY : TIME := T#30s;
  AIT201_BACKWASH_NTU : REAL := 0.5;
  AIT201_TRIGGER_DELAY : TIME := T#5m;
  FILTER_RUN_MAX_S : REAL := 259200.0;   (* 72 h of filtering *)
  BW_MIN_INTERVAL_S : REAL := 14400.0;   (* 4 h in service between backwashes *)
  BW_LT301_MIN_PCT : REAL := 40.0;       (* T-301 must hold the backwash water *)
  BW_LT301_STOP_PCT : REAL := 20.0;      (* P-202 stops early rather than empty T-301 *)
  (* a bed just backwashed cannot be at terminal head loss: DPT201 above the trigger this soon after a backwash is
     a transmitter fault or a bed the backwash cannot clean, and either needs a person *)
  DP_PLAUSIBLE_S : REAL := 1800.0;

  (* backwash sequence step times *)
  BW_STOP_MIN_S : REAL := 5.0;
  BW_SETTLE_S : REAL := 60.0;
  FTW_MIN_S : REAL := 300.0;
  FTW_END_NTU : REAL := 0.3;
  FTW_END_DELAY : TIME := T#60s;
  FTW_LT301_MIN_PCT : REAL := 30.0;

  (* chlorine: compound loop. P302_SPEED_SP = ratio * flow, with the ratio (% stroke per l/min) trimmed by a PI on
     AIT301. The ratio form makes the loop gain independent of flow. Process: about 0.0375 mg/L per % stroke at
     125 l/min, so 4.7 mg/L per ratio unit; time constant 7-13 min; 60 s sample line plus 30 s analyser. Kp 0.3
     and Ti 600 s are below SIMC's (Skogestad 2003) Kc = tau/(k*(tauc+theta)) with tauc = 2*theta, so the trim is
     slow and the feed-forward carries flow changes *)
  CL_SP : REAL := 1.0;
  CL_KP : REAL := 0.3;
  CL_TI : REAL := 600.0;
  CL_RATIO_INIT : REAL := 0.22;
  CL_RATIO_MAX : REAL := 0.8;
  LT302_STOP_PCT : REAL := 5.0;
  LT302_RESTART_PCT : REAL := 8.0;

  (* quality alarms *)
  AIT201_HI_NTU : REAL := 0.3;          (* US EPA IESWTR: combined filter effluent <= 0.3 NTU *)
  AIT201_DB_NTU : REAL := 0.05;
  AIT301_LO_MGL : REAL := 0.2;          (* WHO: >= 0.2 mg/L free chlorine at the point of delivery *)
  AIT301_HI_MGL : REAL := 4.0;          (* US EPA MRDL for chlorine *)
  AIT301_DB_MGL : REAL := 0.1;
  ANALYSER_DELAY : TIME := T#60s;
  DP_DB_BAR : REAL := 0.03;             (* 2 % of the 1.5 bar span, the usual pressure deadband *)
  DP_ALARM_DELAY : TIME := T#15s;
END_VAR
VAR_INPUT
  (* configurable: inputs with defaults, so a test or an operator may write them; clamped to sane bounds below *)
  BW_DURATION_S : REAL := 540.0;        (* P-202 run, 9 min (practice 8-15 min, MWH ch. 11) *)
  FTW_MAX_S : REAL := 1800.0;           (* filter-to-waste limit, 2 ripening time constants *)
END_VAR
VAR
  Tick : TON;
  Second : BOOL;

  Lt101Sig : SIGNAL_FAULT;
  Lt301Sig : SIGNAL_FAULT;
  Dpt201Sig : SIGNAL_FAULT;
  Ait301Sig : SIGNAL_FAULT;
  Ft101Ok : BOOL;
  Ait201Ok : BOOL;
  DpImplausible : BOOL;

  Hh101Trip : BOOL;
  Hh301Trip : BOOL;

  Lt101LL : ALARM_LIMIT;
  Lt101HH : ALARM_LIMIT;
  Lt301LL : ALARM_LIMIT;
  Lt301HH : ALARM_LIMIT;

  VibAlarm : ALARM_LIMIT;
  VibTrip : TON;
  NoFeedback : TON;
  RampDone : TON;
  NoFlow : TON;
  ExpectedFlow : REAL;

  Xv201Disagree : TON;
  Xv202Disagree : TON;

  FilterRunS : REAL;
  SinceBwS : REAL := 14400.0;           (* = BW_MIN_INTERVAL_S, so the first backwash is not held off *)
  DpTrigger : TON;
  TurbTrigger : TON;
  BwRequest : BOOL;
  BwStart : BOOL;
  BwStep : INT;
  BwPrev : INT;
  StepS : REAL;
  BwDurS : REAL;
  FtwMaxS : REAL;
  Ripe : TON;

  T101LowStop : BOOL;
  T301HighStop : BOOL;
  Lt301Hold : TON;
  Permissive : BOOL;
  LevelPi : PI_AW;
  SpeedCap : REAL := 100.0;

  InletDemand : BOOL;
  P101Stopped : TON;
  InletBlock : BOOL;

  Lt302Ok : BOOL := TRUE;
  FlowPace : REAL;
  ClPi : PI_AW;
  ClDose : REAL;

  Ait201Hi : ALARM_LIMIT;
  Ait301Lo : ALARM_LIMIT;
  Ait301Hi : ALARM_LIMIT;
  DpHi : ALARM_LIMIT;
END_VAR

(* ===== 1. clock: a one-second pulse (period 1 s plus one scan) ===== *)
Tick(IN := NOT Tick.Q, PT := T#1s);
Second := Tick.Q;

(* ===== 2. signal faults ===== *)
Lt101Sig(PV := LT101, GOOD := LT101_Q, LO := 0.0, HI := 100.0, CLEAR := RESET);
ALM_LT101_FAULT := Lt101Sig.FAULT;
Lt301Sig(PV := LT301, GOOD := LT301_Q, LO := 0.0, HI := 100.0, CLEAR := RESET);
ALM_LT301_FAULT := Lt301Sig.FAULT;
Ait301Sig(PV := AIT301, GOOD := AIT301_Q, LO := 0.0, HI := 5.0, CLEAR := RESET);
ALM_AIT301_FAULT := Ait301Sig.FAULT;
Dpt201Sig(PV := DPT201, GOOD := DPT201_Q, LO := 0.0, HI := 1.5, CLEAR := RESET);
IF RESET AND NOT Dpt201Sig.BAD THEN
  DpImplausible := FALSE;
END_IF;
(* DpImplausible is set in section 7, where the bed's time in service is known *)
ALM_DPT201_FAULT := Dpt201Sig.FAULT OR DpImplausible;
(* FT101 and AIT201 have no fault alarm in the contract; their health only gates what reads them *)
Ft101Ok := FT101_Q AND FT101 >= -5.0 AND FT101 <= 255.0;
Ait201Ok := AIT201_Q AND AIT201 >= -0.4 AND AIT201 <= 20.4;

(* ===== 3. high-high switches: independent of the transmitters, latched trips (IEC 61511 manual reset) ===== *)
IF RESET AND NOT LSHH101 THEN
  Hh101Trip := FALSE;
END_IF;
IF LSHH101 THEN
  Hh101Trip := TRUE;
END_IF;
IF RESET AND NOT LSHH301 THEN
  Hh301Trip := FALSE;
END_IF;
IF LSHH301 THEN
  Hh301Trip := TRUE;
END_IF;

(* ===== 4. level alarms: judged on the transmitter only while it is healthy; the switches alarm at once ===== *)
Lt101LL(PV := LT101, LIMIT := LT101_STOP_PCT, DEADBAND := LEVEL_DB, HIGH := FALSE,
        ENABLE := NOT ALM_LT101_FAULT, DELAY := LEVEL_DELAY);
Lt101HH(PV := LT101, LIMIT := LT101_HH_PCT, DEADBAND := LEVEL_DB, HIGH := TRUE,
        ENABLE := NOT ALM_LT101_FAULT, DELAY := LEVEL_DELAY);
Lt301LL(PV := LT301, LIMIT := LT301_LL_PCT, DEADBAND := LEVEL_DB, HIGH := FALSE,
        ENABLE := NOT ALM_LT301_FAULT, DELAY := LEVEL_DELAY);
Lt301HH(PV := LT301, LIMIT := LT301_HH_PCT, DEADBAND := LEVEL_DB, HIGH := TRUE,
        ENABLE := NOT ALM_LT301_FAULT, DELAY := LEVEL_DELAY);
ALM_LT101_LL := Lt101LL.Q;
ALM_LT101_HH := Lt101HH.Q OR Hh101Trip;
ALM_LT301_LL := Lt301LL.Q;
ALM_LT301_HH := Lt301HH.Q OR Hh301Trip;

(* ===== 5. P-101 protection ===== *)
VibAlarm(PV := P101_VIB, LIMIT := VIB_ALARM_G, DEADBAND := VIB_DEADBAND_G, HIGH := TRUE,
         ENABLE := P101_VIB_Q, DELAY := VIB_ALARM_DELAY);
ALM_P101_VIB_HI := VibAlarm.Q;
VibTrip(IN := P101_VIB_Q AND P101_VIB > VIB_TRIP_G, PT := VIB_TRIP_DELAY);
(* commanded but no run feedback: a dead contactor or a lost drive *)
NoFeedback(IN := P101_RUN AND NOT P101_RUNNING, PT := NO_FEEDBACK_DELAY);
(* dry run or blocked discharge: running, ramped up, and the flow under 20 % of what the speed should give. A bad
   FT101 is an instrument fault, not a dry run, so it does not trip *)
RampDone(IN := P101_RUNNING, PT := RAMP_SETTLE);
ExpectedFlow := FLOW_FULL_LPM * P101_SPEED_SP / 100.0;
NoFlow(IN := RampDone.Q AND Ft101Ok AND FT101 < NOFLOW_FRACTION * ExpectedFlow, PT := NOFLOW_DELAY);
IF RESET AND NOT NoFlow.Q THEN
  ALM_P101_NOFLOW := FALSE;
END_IF;
IF NoFlow.Q THEN
  ALM_P101_NOFLOW := TRUE;
END_IF;
IF RESET AND NOT VibTrip.Q AND NOT NoFeedback.Q AND NOT NoFlow.Q THEN
  ALM_P101_TRIP := FALSE;
END_IF;
IF VibTrip.Q OR NoFeedback.Q OR NoFlow.Q THEN
  ALM_P101_TRIP := TRUE;
END_IF;

(* ===== 6. valve position checks: an open command with the closed switch made, or a close command without it,
   for 10 s. Uses last scan's commands, which the plant has had a scan to act on ===== *)
Xv201Disagree(IN := XV201_OPEN = ZSC201, PT := VALVE_CHECK_DELAY);
IF RESET AND NOT Xv201Disagree.Q THEN
  ALM_XV201_FAIL := FALSE;
END_IF;
IF Xv201Disagree.Q THEN
  ALM_XV201_FAIL := TRUE;
END_IF;
Xv202Disagree(IN := XV202_OPEN = ZSC202, PT := VALVE_CHECK_DELAY);
IF RESET AND NOT Xv202Disagree.Q THEN
  ALM_XV202_FAIL := FALSE;
END_IF;
IF Xv202Disagree.Q THEN
  ALM_XV202_FAIL := TRUE;
END_IF;

(* ===== 7. backwash ===== *)
BwDurS := BW_DURATION_S;
IF BwDurS < 60.0 THEN BwDurS := 60.0; END_IF;
IF BwDurS > 1200.0 THEN BwDurS := 1200.0; END_IF;
FtwMaxS := FTW_MAX_S;
IF FtwMaxS < FTW_MIN_S THEN FtwMaxS := FTW_MIN_S; END_IF;
IF FtwMaxS > 3600.0 THEN FtwMaxS := 3600.0; END_IF;

IF Second AND BwStep = 0 THEN
  SinceBwS := SinceBwS + 1.0;
  IF P101_RUNNING THEN
    FilterRunS := FilterRunS + 1.0;
  END_IF;
END_IF;

(* triggers: head loss (a good DPT201 only), filtered turbidity, and run time, which is also the fallback when
   DPT201 is bad. Each is judged only in service with P-101 filtering *)
DpTrigger(IN := BwStep = 0 AND P101_RUNNING AND NOT ALM_DPT201_FAULT AND DPT201 > DP_BACKWASH_BAR,
          PT := DP_TRIGGER_DELAY);
IF DpTrigger.Q AND SinceBwS < DP_PLAUSIBLE_S THEN
  DpImplausible := TRUE;
  ALM_DPT201_FAULT := TRUE;
END_IF;
TurbTrigger(IN := BwStep = 0 AND P101_RUNNING AND Ait201Ok AND AIT201 > AIT201_BACKWASH_NTU,
            PT := AIT201_TRIGGER_DELAY);
IF (DpTrigger.Q AND NOT ALM_DPT201_FAULT) OR TurbTrigger.Q OR FilterRunS >= FILTER_RUN_MAX_S THEN
  BwRequest := TRUE;
END_IF;

(* a request waits for 4 h in service since the last backwash, for T-301 to hold the backwash water, and for both
   valves and P-101 to be healthy *)
BwStart := BwStep = 0 AND BwRequest AND SinceBwS >= BW_MIN_INTERVAL_S
           AND NOT ALM_LT301_FAULT AND LT301 > BW_LT301_MIN_PCT
           AND NOT ALM_XV201_FAIL AND NOT ALM_XV202_FAIL AND NOT ALM_P101_TRIP;

(* step time in seconds, restarted on every step change *)
IF BwStep <> BwPrev THEN
  StepS := 0.0;
  BwPrev := BwStep;
ELSIF Second THEN
  StepS := StepS + 1.0;
END_IF;
Ripe(IN := BwStep = 5 AND Ait201Ok AND AIT201 < FTW_END_NTU, PT := FTW_END_DELAY);

CASE BwStep OF
  0: (* in service *)
    IF BwStart THEN
      BwRequest := FALSE;
      BwStep := 1;
    END_IF;
  1: (* stop P-101 before XV-201 closes, so the pump never dead-heads *)
    IF NOT P101_RUNNING AND StepS >= BW_STOP_MIN_S THEN
      BwStep := 2;
    END_IF;
  2: (* close XV-201 and wait for its closed switch; a valve that does not close aborts the backwash *)
    IF ZSC201 THEN
      BwStep := 3;
    ELSIF ALM_XV201_FAIL THEN
      BwRequest := TRUE;
      BwStep := 0;
    END_IF;
  3: (* P-202 backwashes from T-301; it stops early rather than empty T-301 *)
    IF StepS >= BwDurS OR ALM_LT301_FAULT OR LT301 < BW_LT301_STOP_PCT THEN
      BwStep := 4;
    END_IF;
  4: (* settle: everything stopped while the bed restratifies *)
    IF StepS >= BW_SETTLE_S THEN
      BwStep := 5;
    END_IF;
  5: (* filter-to-waste: P-101 filters to drain through XV-202 while the bed ripens. Ends when AIT201 has been
        below 0.3 NTU for 60 s after the minimum time, at the maximum time, when T-301 runs low (it gets no water
        meanwhile), or when XV-202 or P-101 fails *)
    IF StepS >= FtwMaxS OR (StepS >= FTW_MIN_S AND Ripe.Q)
       OR (NOT ALM_LT301_FAULT AND LT301 < FTW_LT301_MIN_PCT)
       OR ALM_XV202_FAIL OR ALM_P101_TRIP THEN
      FilterRunS := 0.0;
      SinceBwS := 0.0;
      BwStep := 0;
    END_IF;
ELSE
  BwStep := 0;
END_CASE;

BACKWASH_ACTIVE := BwStep <> 0;
XV201_OPEN := BwStep = 0 OR BwStep = 1;
P202_RUN := BwStep = 3;
XV202_OPEN := BwStep = 5;

(* ===== 8. P-101 ===== *)
(* level stops with a restart margin, so a level sitting on a limit does not chatter the pump; each holds its
   state while its transmitter is faulted *)
IF NOT ALM_LT101_FAULT THEN
  IF LT101 < LT101_STOP_PCT THEN
    T101LowStop := TRUE;
  ELSIF LT101 > LT101_RESTART_PCT THEN
    T101LowStop := FALSE;
  END_IF;
END_IF;
IF NOT ALM_LT301_FAULT THEN
  IF LT301 > LT301_STOP_PCT THEN
    T301HighStop := TRUE;
  ELSIF LT301 < LT301_RESTART_PCT THEN
    T301HighStop := FALSE;
  END_IF;
END_IF;
(* a bad LT301 holds P-101 at its last speed for 60 s, then stops it *)
Lt301Hold(IN := ALM_LT301_FAULT, PT := LT301_FAULT_HOLD);

Permissive := NOT T101LowStop AND NOT T301HighStop AND NOT ALM_LT101_FAULT AND NOT Lt301Hold.Q
              AND NOT LSHH301 AND NOT Hh301Trip AND NOT (BwStep >= 1 AND BwStep <= 4);
P101_RUN := Permissive AND NOT ALM_P101_TRIP;

(* the flow limit: an integrating override on the speed limit, so P-101 settles at FLOW_LIMIT_LPM while the level
   loop asks for more. The PI clamps its integral to the limit, so it does not wind up meanwhile *)
IF Second THEN
  IF FT101_Q THEN
    SpeedCap := SpeedCap + FLOW_LIMIT_GAIN * (FLOW_LIMIT_LPM - FT101);
  ELSE
    SpeedCap := SPEED_MAX;
  END_IF;
  IF SpeedCap > SPEED_MAX THEN SpeedCap := SPEED_MAX; END_IF;
  IF SpeedCap < SPEED_MIN THEN SpeedCap := SPEED_MIN; END_IF;
END_IF;
(* the level loop integrates only while P-101 fills T-301 on a good LT301; otherwise the speed holds, which is the
   last good speed on an LT301 fault and the normal filtration rate during filter-to-waste *)
IF Second THEN
  LevelPi(SP := LT301_SP, PV := LT301, KP := LEVEL_KP, TI := LEVEL_TI, DT := 1.0,
          OUT_MIN := SPEED_MIN, OUT_MAX := SpeedCap, I_INIT := SPEED_INIT,
          RUN := P101_RUNNING AND BwStep = 0 AND NOT ALM_LT301_FAULT);
  P101_SPEED_SP := LevelPi.OUT;
END_IF;

(* ===== 9. T-101 inlet XV-101 ===== *)
IF NOT ALM_LT101_FAULT THEN
  IF LT101 < LT101_OPEN_PCT THEN
    InletDemand := TRUE;
  ELSIF LT101 > LT101_CLOSE_PCT THEN
    InletDemand := FALSE;
  END_IF;
END_IF;
(* fail-safe: the inlet shuts when its level cannot be trusted, when the high-high switch trips, and when the only
   outlet is tripped or has been stopped for INLET_HOLD. A low-level stop is the exception: then T-101 must refill
   for P-101 to restart, and LSHH101 still covers a transmitter stuck low *)
P101Stopped(IN := NOT P101_RUNNING, PT := INLET_HOLD);
InletBlock := ALM_LT101_FAULT OR LSHH101 OR Hh101Trip OR ALM_P101_TRIP
              OR (P101Stopped.Q AND NOT T101LowStop);
XV101_OPEN := InletDemand AND NOT InletBlock;

(* ===== 10. chlorine ===== *)
IF LT302 < LT302_STOP_PCT THEN
  Lt302Ok := FALSE;
ELSIF LT302 > LT302_RESTART_PCT THEN
  Lt302Ok := TRUE;
END_IF;
(* dosing follows the water into T-301: P-101 running and the filter in service (not filtering to waste) *)
P302_RUN := Lt302Ok AND P101_RUNNING AND BwStep = 0;
(* the pacing flow is FT101, or the flow the speed should give when FT101 is bad *)
IF Ft101Ok THEN
  FlowPace := FT101;
ELSE
  FlowPace := ExpectedFlow;
END_IF;
IF FlowPace < 0.0 THEN FlowPace := 0.0; END_IF;
(* the residual trims the dose ratio only on a good analyser; a bad one freezes the ratio at its last good value
   and dosing goes on flow-paced *)
IF Second THEN
  ClPi(SP := CL_SP, PV := AIT301, KP := CL_KP, TI := CL_TI, DT := 1.0,
       OUT_MIN := 0.0, OUT_MAX := CL_RATIO_MAX, I_INIT := CL_RATIO_INIT,
       RUN := P302_RUN AND NOT ALM_AIT301_FAULT);
END_IF;
ClDose := ClPi.OUT * FlowPace;
IF ClDose > 100.0 THEN ClDose := 100.0; END_IF;
IF ClDose < 0.0 THEN ClDose := 0.0; END_IF;
IF Second THEN
  P302_SPEED_SP := ClDose;
END_IF;

(* ===== 11. quality alarms ===== *)
Ait201Hi(PV := AIT201, LIMIT := AIT201_HI_NTU, DEADBAND := AIT201_DB_NTU, HIGH := TRUE,
         ENABLE := Ait201Ok AND P101_RUNNING AND BwStep = 0, DELAY := ANALYSER_DELAY);
ALM_AIT201_HI := Ait201Hi.Q;
Ait301Lo(PV := AIT301, LIMIT := AIT301_LO_MGL, DEADBAND := AIT301_DB_MGL, HIGH := FALSE,
         ENABLE := NOT ALM_AIT301_FAULT, DELAY := ANALYSER_DELAY);
ALM_AIT301_LO := Ait301Lo.Q;
Ait301Hi(PV := AIT301, LIMIT := AIT301_HI_MGL, DEADBAND := AIT301_DB_MGL, HIGH := TRUE,
         ENABLE := NOT ALM_AIT301_FAULT, DELAY := ANALYSER_DELAY);
ALM_AIT301_HI := Ait301Hi.Q;
(* terminal head loss is the backwash trigger, not an alarm: DPT201 alarms only while a backwash request is held off
   (the 4 h minimum interval, T-301 too low, a valve or P-101 fault). A request that starts its backwash is cleared in
   section 7 before this runs, and a backwash that does not restore the bed is ALM_DPT201_FAULT *)
DpHi(PV := DPT201, LIMIT := DP_BACKWASH_BAR, DEADBAND := DP_DB_BAR, HIGH := TRUE,
     ENABLE := NOT ALM_DPT201_FAULT AND P101_RUNNING AND BwStep = 0 AND BwRequest, DELAY := DP_ALARM_DELAY);
ALM_DPT201_HI := DpHi.Q;
