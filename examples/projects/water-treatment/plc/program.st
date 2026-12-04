(* WTP-B water treatment plant control (docs/wtp/contract.md, "Control program").

   The program reads only what the transmitters report and writes only commands. It never passes a process value
   from one stage to another: the wtp-plant part owns the water.

   - T-101 level: XV-101 opens below 40 % and closes above 85 %.
   - P-101 permissives: LT101 above 15 %, LT301 below 90 %, no backwash, LT101 healthy. Each level permissive
     needs a few % of margin back before P-101 restarts, so a level sitting on the limit does not chatter the pump.
   - LT101 sensor fault: under or over range (below -2 % or above 102 %) or LT101_Q false latches ALM_LT101_FAULT,
     which stops P-101 (fail-safe against dry running). RESET clears it only once LT101 is healthy again.
   - P-101 trip (ALM_P101_TRIP, latched until RESET): vibration above the trip limit for 2 s, or no run feedback
     3 s after P-101 was commanded to run (a dead contactor or a lost drive).
   - P-101 speed: a PI loop holds LT301 at 60 %, within 40-100 % speed.
   - Backwash: DPT201 above 0.6 bar for 5 s, or 4 h of filter run time, starts the sequence: stop P-101, close
     XV-201, run P-202 for 120 s, stop it, open XV-201, return to service.
   - Chlorine: a PI loop on AIT301 (setpoint 1.0 mg/L) drives P302_SPEED_SP.
   - Alarms: LT101 low-low, LT301 high-high, P-101 vibration high, DPT201 high, AIT301 low and high.

   Both PI loops run once a second on a self-resetting timer, so their tuning does not depend on the scan time.
   Reset is evaluated before the fault conditions, so it cannot clear a fault that is still present. *)
VAR_INPUT
  LT101 : REAL;
  FT101 : REAL;
  PT101 : REAL;
  TT101 : REAL;
  P101_VIB : REAL;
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
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  XV101_OPEN : BOOL;
  P101_RUN : BOOL;
  P101_SPEED_SP : REAL := 90.0;
  XV201_OPEN : BOOL := TRUE;
  P202_RUN : BOOL;
  P302_RUN : BOOL;
  P302_SPEED_SP : REAL := 30.0;
  ALM_LT101_FAULT : BOOL;
  ALM_LT101_LL : BOOL;
  ALM_LT301_HH : BOOL;
  ALM_P101_TRIP : BOOL;
  ALM_P101_VIB_HI : BOOL;
  ALM_DPT201_HI : BOOL;
  ALM_AIT301_LO : BOOL;
  ALM_AIT301_HI : BOOL;
  BACKWASH_ACTIVE : BOOL;
END_VAR
VAR CONSTANT
  (* vibration limits pooled over SKAB's normal baselines (docs/wtp/skab-calibration.json) *)
  VIB_ALARM : REAL := 0.261;
  VIB_TRIP : REAL := 0.301;
  LT301_SP : REAL := 60.0;
  CL_SP : REAL := 1.0;
  LEVEL_KP : REAL := 0.5;
  LEVEL_TI : REAL := 900.0;
  CL_KP : REAL := 40.0;
  CL_TI : REAL := 300.0;
  DP_BACKWASH : REAL := 0.6;
  FILTER_RUN_LIMIT_S : REAL := 14400.0;
END_VAR
VAR
  Lt101Bad : BOOL;
  T101LowStop : BOOL;
  T301HighStop : BOOL;
  Permissive : BOOL;
  NoFeedback : TON;
  VibTrip : TON;
  DpHigh : TON;
  Tick : TON;
  Second : BOOL;
  LevelErr : REAL;
  LevelI : REAL := 90.0;
  LevelOut : REAL;
  ClErr : REAL;
  ClI : REAL := 30.0;
  ClOut : REAL;
  FilterRunS : REAL;
  BwStep : INT;
  BwTimer : TON;
  BwPt : TIME;
  BwPrev : INT;
END_VAR

(* a one-second pulse for the PI loops and the filter run-time count *)
Tick(IN := NOT Tick.Q, PT := T#1s);
Second := Tick.Q;

(* --- LT101 sensor fault: latch, and clear on RESET only once healthy --- *)
Lt101Bad := NOT LT101_Q OR LT101 < -2.0 OR LT101 > 102.0;
IF RESET AND NOT Lt101Bad THEN
  ALM_LT101_FAULT := FALSE;
END_IF;
IF Lt101Bad THEN
  ALM_LT101_FAULT := TRUE;
END_IF;

(* --- T-101 level control (hysteresis); hold the valve as it is while LT101 cannot be trusted --- *)
IF NOT ALM_LT101_FAULT THEN
  IF LT101 < 40.0 THEN
    XV101_OPEN := TRUE;
  ELSIF LT101 > 85.0 THEN
    XV101_OPEN := FALSE;
  END_IF;
END_IF;

(* --- level alarms; LT101 low-low only while its reading is trustworthy --- *)
ALM_LT101_LL := NOT ALM_LT101_FAULT AND LT101 < 15.0;
ALM_LT301_HH := LT301 > 90.0;

(* level permissives with a restart margin *)
IF NOT ALM_LT101_FAULT AND LT101 < 15.0 THEN
  T101LowStop := TRUE;
ELSIF LT101 > 20.0 THEN
  T101LowStop := FALSE;
END_IF;
IF LT301 > 90.0 THEN
  T301HighStop := TRUE;
ELSIF LT301 < 85.0 THEN
  T301HighStop := FALSE;
END_IF;

(* --- P-101 protection: vibration and run feedback; RESET first, as above --- *)
ALM_P101_VIB_HI := P101_VIB > VIB_ALARM;
VibTrip(IN := P101_VIB > VIB_TRIP, PT := T#2s);
NoFeedback(IN := P101_RUN AND NOT P101_RUNNING, PT := T#3s);
IF RESET AND NOT VibTrip.Q AND NOT NoFeedback.Q THEN
  ALM_P101_TRIP := FALSE;
END_IF;
IF VibTrip.Q OR NoFeedback.Q THEN
  ALM_P101_TRIP := TRUE;
END_IF;

(* --- backwash sequence --- *)
IF Second AND P101_RUNNING THEN
  FilterRunS := FilterRunS + 1.0;
END_IF;
DpHigh(IN := BwStep = 0 AND P101_RUNNING AND DPT201 > DP_BACKWASH, PT := T#5s);
ALM_DPT201_HI := DPT201 > DP_BACKWASH;

CASE BwStep OF
  0: (* in service *)
    IF DpHigh.Q OR FilterRunS >= FILTER_RUN_LIMIT_S THEN
      BwStep := 1;
    END_IF;
  1: (* P-101 stopping *)
    IF BwTimer.Q THEN
      BwStep := 2;
    END_IF;
  2: (* XV-201 closing *)
    IF BwTimer.Q THEN
      BwStep := 3;
    END_IF;
  3: (* P-202 backwashing *)
    IF BwTimer.Q THEN
      BwStep := 4;
    END_IF;
  4: (* P-202 stopping, XV-201 opening *)
    IF BwTimer.Q THEN
      BwStep := 0;
      FilterRunS := 0.0;
    END_IF;
END_CASE;
CASE BwStep OF
  1: BwPt := T#5s;
  2: BwPt := T#6s;
  3: BwPt := T#120s;
  4: BwPt := T#6s;
ELSE
  BwPt := T#0s;
END_CASE;
(* the step timer restarts on every step change: its input drops for the one scan the step changes on *)
BwTimer(IN := BwStep <> 0 AND BwStep = BwPrev, PT := BwPt);
BwPrev := BwStep;
BACKWASH_ACTIVE := BwStep <> 0;
XV201_OPEN := NOT (BwStep = 2 OR BwStep = 3);
P202_RUN := BwStep = 3;

(* --- P-101 run --- *)
Permissive := NOT T101LowStop AND NOT T301HighStop AND NOT BACKWASH_ACTIVE AND NOT ALM_LT101_FAULT
              AND LT101_Q AND LT101 >= -2.0 AND LT101 <= 102.0;
P101_RUN := Permissive AND NOT ALM_P101_TRIP;

(* --- P-101 speed: PI on LT301, frozen while the pump is off --- *)
IF Second THEN
  LevelErr := LT301_SP - LT301;
  IF P101_RUN THEN
    LevelI := LevelI + LEVEL_KP / LEVEL_TI * LevelErr;
    IF LevelI > 100.0 THEN LevelI := 100.0; END_IF;
    IF LevelI < 40.0 THEN LevelI := 40.0; END_IF;
  END_IF;
  LevelOut := LEVEL_KP * LevelErr + LevelI;
  IF LevelOut > 100.0 THEN LevelOut := 100.0; END_IF;
  IF LevelOut < 40.0 THEN LevelOut := 40.0; END_IF;
  P101_SPEED_SP := LevelOut;
END_IF;

(* --- chlorine: PI on AIT301 --- *)
P302_RUN := LT302 > 5.0 AND AIT301_Q;
IF Second THEN
  ClErr := CL_SP - AIT301;
  IF P302_RUN THEN
    ClI := ClI + CL_KP / CL_TI * ClErr;
    IF ClI > 100.0 THEN ClI := 100.0; END_IF;
    IF ClI < 0.0 THEN ClI := 0.0; END_IF;
  END_IF;
  ClOut := CL_KP * ClErr + ClI;
  IF ClOut > 100.0 THEN ClOut := 100.0; END_IF;
  IF ClOut < 0.0 THEN ClOut := 0.0; END_IF;
  P302_SPEED_SP := ClOut;
END_IF;
ALM_AIT301_LO := AIT301 < 0.2;
ALM_AIT301_HI := AIT301 > 4.0;
