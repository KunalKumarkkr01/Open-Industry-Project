(* WTP-3 water treatment works: the function blocks the three controllers share (docs/wtp3/contract.md §7, §8.3;
   docs/wtp3/control.md).

   Every controller compiles this file and keeps its own instances, on memory of its own. Nothing here passes data
   between controllers (K3): values cross only through the ww.link parts.

   Blocks, in the order they appear:
     SCAN_CLOCK    the seconds since the last scan, measured on the controller's clock
     INIT_OR       an INIT_ input's start value: the input when it is 0 or more, else the compiled default
     HEARTBEAT_TX  a link heartbeat (§8.1)
     LINK_RX       one link end's freshness monitor (§8.3)
     LINK_REAL     one received REAL: stored on fresh scans only, with its stale fallback (§8.2, §8.3)
     LINK_BOOL     one received BOOL, the same way
     ALARM_LIMIT   an analog alarm with an on-delay, a deadband and an optional clear delay, not latched (ISA-18.2)
     ALARM_LATCH   a latched alarm with an on-delay; RESET clears it only once its condition has gone
     SIGNAL_FAULT  a transmitter health latch that keeps the last good value (§7, NE43)
     PI_AW         a reverse-acting PI with clamping anti-windup, hold and bumpless tracking (§7)
     VALVE_MON     an on/off valve's command against its closed limit switch (§7.3)
     MOTOR_MON     a motor's run feedback, drive fault, condition alarms and trips, and condition hold (§7.1, §7.7)
     DUTY_STANDBY  a duty/standby pair: rotation, ramped handover, changeover on fault (§7.1)

   Time. A REAL is float32 here (contract §2.2): past about 1.3e5 s its step is 0.0156 s, so adding 0.1 s a scan to a
   REAL seconds counter runs 6 % slow. Every timer that runs for hours, and every PI integrator, is therefore an LREAL.
   Seconds come from SCAN_CLOCK, not from a self-resetting pulse timer, whose period is the preset plus a scan. *)

(* The seconds since the last scan, from the controller's own clock.
   In: nothing. Out: DT, the seconds since the previous call (0 on the first call); FIRST, true on the first call only.
   It restarts a free-running TON on every call, so the next call reads exactly one scan's time with nothing lost.
   Example: Clock(); RunS := RunS + Clock.DT; accumulates running seconds exactly, scan period or not. *)
FUNCTION_BLOCK SCAN_CLOCK
VAR_OUTPUT
  DT : LREAL;
  FIRST : BOOL;
END_VAR
VAR
  Timer : TON;
  Started : BOOL;
END_VAR
VAR CONSTANT
  (* longer than any scan; a stalled controller simply reads at most this much *)
  CLOCK_SPAN : TIME := T#1h;
  MS_PER_S : LREAL := 1000.0;
END_VAR
FIRST := NOT Started;
DT := 0.0;
IF Started THEN
  Timer(IN := TRUE, PT := CLOCK_SPAN);
  DT := TIME_TO_LREAL(Timer.ET) / MS_PER_S;
END_IF;
(* restart: the timer notes this scan's clock reading, so the next call measures from here *)
Timer(IN := FALSE, PT := CLOCK_SPAN);
Timer(IN := TRUE, PT := CLOCK_SPAN);
Started := TRUE;
END_FUNCTION_BLOCK

(* The start value an INIT_ input gives (§5.5, §7.6): the input itself when it is 0 or more, else the compiled
   default. The inputs are declared := -1.0, so an input no test writes gives the default, and 0 is a valid value.
   In: VALUE, the INIT_ input; DEFAULT, the scale-1.0 value of §7.6. Out: the start value.
   Example: ProdInit := INIT_OR(INIT_PROD_SP, 32.2); gives 32.2 unless a spec set INIT_PROD_SP at t = 0. *)
FUNCTION INIT_OR : REAL
VAR_INPUT
  VALUE : REAL;
  DEFAULT : REAL;
END_VAR
IF VALUE >= 0.0 THEN
  INIT_OR := VALUE;
ELSE
  INIT_OR := DEFAULT;
END_IF;
END_FUNCTION

(* A link heartbeat (§8.1): counts 1, 2, ... 9999, 1, ..., one step on every call, and is never 0.
   In: nothing. Out: HB, the count to publish as each of the PLC's TX_HB_L<nm> (one per link, §8.1).
   Example: Hb(); TX_HB_L12 := Hb.HB; TX_HB_L13 := Hb.HB; on every scan, so a receiver sees a new value each scan while the link is up. *)
FUNCTION_BLOCK HEARTBEAT_TX
VAR_OUTPUT
  HB : INT;
END_VAR
IF HB >= 9999 OR HB < 1 THEN
  HB := 1;
ELSE
  HB := HB + 1;
END_IF;
END_FUNCTION_BLOCK

(* One link end's freshness monitor (§8.3).
   In: HB, the peer's heartbeat as received (on a REAL channel); STALE_S, LINK_STALE_S.
   Out: FRESH, true on a scan that brought a new non-zero heartbeat: store the link's RX values on that scan only;
   HEALTHY, use the stored values (false = use the §8.2 fallbacks): true for the first 10 s (grace), false once no
   fresh scan has come for STALE_S, true again after 3 s of freshness; ALM, the ALM_LINKnm alarm: unhealthy for 5 s.
   Example: Link23(HB := RX03_HB, STALE_S := LINK_STALE_S); IF Link23.FRESH THEN StPermit := RX03_BW_PERMIT; END_IF;
   under commsLoss off the heartbeat reads 0, which is never fresh, so zeros are never stored. *)
FUNCTION_BLOCK LINK_RX
VAR_INPUT
  HB : REAL;
  STALE_S : REAL;
END_VAR
VAR_OUTPUT
  FRESH : BOOL;
  HEALTHY : BOOL;
  ALM : BOOL;
END_VAR
VAR
  Received : INT;
  LastHb : INT;
  Grace : TON;
  Gap : TON;
  Recover : TON;
  AlarmDelay : TON;
END_VAR
Received := REAL_TO_INT(HB);
FRESH := Received <> 0 AND Received <> LastHb;
IF FRESH THEN
  LastHb := Received;
END_IF;
Grace(IN := TRUE, PT := T#10s);
Gap(IN := NOT FRESH, PT := REAL_TO_TIME(STALE_S * 1000.0));
IF NOT Grace.Q THEN
  HEALTHY := TRUE;
ELSIF Gap.Q THEN
  HEALTHY := FALSE;
END_IF;
Recover(IN := NOT HEALTHY AND NOT Gap.Q, PT := T#3s);
IF Recover.Q THEN
  HEALTHY := TRUE;
END_IF;
AlarmDelay(IN := NOT HEALTHY, PT := T#5s);
ALM := AlarmDelay.Q;
END_FUNCTION_BLOCK

(* One received REAL (§8.2, §8.3): the value is stored only on a fresh scan of its link, and the logic reads the
   stored value while the link is healthy and the fallback while it is stale.
   In: IN, the RX input; FRESH and HEALTHY, from the link's LINK_RX; INIT, the stored value until the first fresh scan
   (read on the first call); FALLBACK, the value while stale; HOLD_S, how long the last stored value is kept after the
   link goes stale before FALLBACK applies (0: at once).
   Out: OUT, the value the logic uses; STORED, the last value received fresh.
   Example: ProdSp(IN := RX03_PROD_SP, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY, INIT := 32.2,
   FALLBACK := 45.0, HOLD_S := 600.0); the production setpoint holds 10 min on a lost link 13, then goes to 45. *)
FUNCTION_BLOCK LINK_REAL
VAR_INPUT
  IN : REAL;
  FRESH : BOOL;
  HEALTHY : BOOL;
  INIT : REAL;
  FALLBACK : REAL;
  HOLD_S : REAL;
END_VAR
VAR_OUTPUT
  OUT : REAL;
  STORED : REAL;
END_VAR
VAR
  Started : BOOL;
  StaleFor : TON;
END_VAR
IF NOT Started THEN
  STORED := INIT;
  Started := TRUE;
END_IF;
IF FRESH THEN
  STORED := IN;
END_IF;
StaleFor(IN := NOT HEALTHY, PT := REAL_TO_TIME(HOLD_S * 1000.0));
IF HEALTHY OR (HOLD_S > 0.0 AND NOT StaleFor.Q) THEN
  OUT := STORED;
ELSE
  OUT := FALLBACK;
END_IF;
END_FUNCTION_BLOCK

(* One received BOOL (§8.2, §8.3), the same way as LINK_REAL.
   In: IN; FRESH, HEALTHY; INIT; FALLBACK, the value while stale; HOLD_LAST, true to keep the last stored value while
   stale instead of FALLBACK. Out: OUT, the value the logic uses; STORED, the last value received fresh.
   Example: Permit(IN := RX03_BW_PERMIT, FRESH := Link23.FRESH, HEALTHY := Link23.HEALTHY, INIT := FALSE,
   FALLBACK := FALSE, HOLD_LAST := FALSE); a lost link 23 reads as no permit, so no new wash starts. *)
FUNCTION_BLOCK LINK_BOOL
VAR_INPUT
  IN : BOOL;
  FRESH : BOOL;
  HEALTHY : BOOL;
  INIT : BOOL;
  FALLBACK : BOOL;
  HOLD_LAST : BOOL;
END_VAR
VAR_OUTPUT
  OUT : BOOL;
  STORED : BOOL;
END_VAR
VAR
  Started : BOOL;
END_VAR
IF NOT Started THEN
  STORED := INIT;
  Started := TRUE;
END_IF;
IF FRESH THEN
  STORED := IN;
END_IF;
IF HEALTHY OR HOLD_LAST THEN
  OUT := STORED;
ELSE
  OUT := FALLBACK;
END_IF;
END_FUNCTION_BLOCK

(* An analog alarm with an on-delay and a deadband, not latched (ISA-18.2 §10: both suppress chattering), with an
   optional clear delay for alarms whose return must also be sustained.
   In: PV; LIMIT; DEADBAND (PV units, on the clear side); HIGH (true: alarm above LIMIT, false: below); ENABLE (false
   clears the alarm at once); DELAY, the on-delay; CLR_DELAY, how long PV must stay inside LIMIT by DEADBAND before the
   alarm clears (T#0s: at once).
   Out: Q. Example: ALM_AIT101_HH, AIT101 > 30 NTU for 600 s, clearing once it has been below 25 NTU for 600 s:
   Ait101Hh(PV := AIT101, LIMIT := 30.0, DEADBAND := 5.0, HIGH := TRUE, ENABLE := ok, DELAY := T#600s, CLR_DELAY := T#600s). *)
FUNCTION_BLOCK ALARM_LIMIT
VAR_INPUT
  PV : REAL;
  LIMIT : REAL;
  DEADBAND : REAL;
  HIGH : BOOL;
  ENABLE : BOOL;
  DELAY : TIME;
  CLR_DELAY : TIME;
END_VAR
VAR_OUTPUT
  Q : BOOL;
END_VAR
VAR
  OnDelay : TON;
  OffDelay : TON;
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
OffDelay(IN := ENABLE AND Back, PT := CLR_DELAY);
(* a TON reports Q one scan after its edge even with PT 0, so a zero delay acts on the condition itself *)
IF ENABLE AND Beyond AND (DELAY <= T#0s OR OnDelay.Q) THEN
  Q := TRUE;
END_IF;
IF NOT ENABLE OR (Back AND (CLR_DELAY <= T#0s OR OffDelay.Q)) THEN
  Q := FALSE;
END_IF;
END_FUNCTION_BLOCK

(* A latched alarm or trip with an on-delay. The reset is evaluated before the set, so a cause that is still present
   re-latches on the same scan (§7, "Latches").
   In: COND, the cause now; DELAY, how long COND must hold (T#0s: at once); RESET, the PLC's RESET.
   Out: Q, latched until RESET once COND has gone. Example: ALM_LT301_LL_SW, LSLL301 for 1 s, latched until RESET:
   LlSw(COND := LSLL301, DELAY := T#1s, RESET := RESET). *)
FUNCTION_BLOCK ALARM_LATCH
VAR_INPUT
  COND : BOOL;
  DELAY : TIME;
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  Q : BOOL;
END_VAR
VAR
  OnDelay : TON;
END_VAR
OnDelay(IN := COND, PT := DELAY);
IF RESET AND NOT COND THEN
  Q := FALSE;
END_IF;
IF COND AND (DELAY <= T#0s OR OnDelay.Q) THEN
  Q := TRUE;
END_IF;
END_FUNCTION_BLOCK

(* A transmitter health latch (§7, §7.8 ALM_<TAG>_FAULT). A signal is bad when its quality bit is false, or when its
   value is more than 2 % outside its span (below 3.68 mA or above 20.32 mA: NAMUR NE43's failure band, so a wire break
   is always caught while the 3.8-20.5 mA saturation of a healthy loop is not). Bad for 2 s latches FAULT until RESET
   with a good signal. VALUE keeps the last good reading, so the logic holds it while the signal is bad.
   In: PV; GOOD, the <TAG>_Q bit; LO and HI, the span; INHIBIT, skip the range test (the quality bit still counts; a
   DOL motor's starting current saturates the range for a moment, R3); RESET.
   Out: BAD, now; FAULT, latched; OK, neither bad nor faulted, so PV may be used; VALUE, PV while OK, else the last good
   reading. Example: Lt301Sig(PV := LT301, GOOD := LT301_Q, LO := 0.0, HI := 100.0, INHIBIT := FALSE, RESET := RESET). *)
FUNCTION_BLOCK SIGNAL_FAULT
VAR_INPUT
  PV : REAL;
  GOOD : BOOL;
  LO : REAL;
  HI : REAL;
  INHIBIT : BOOL;
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  BAD : BOOL;
  FAULT : BOOL;
  OK : BOOL;
  VALUE : REAL;
END_VAR
VAR
  Margin : REAL;
  BadFor : TON;
  Started : BOOL;
END_VAR
VAR CONSTANT
  RANGE_MARGIN : REAL := 0.02;   (* 2 % of span: 0.32 mA on 4-20 mA *)
  FAULT_DELAY : TIME := T#2s;
END_VAR
Margin := RANGE_MARGIN * (HI - LO);
BAD := NOT GOOD OR (NOT INHIBIT AND (PV < LO - Margin OR PV > HI + Margin));
BadFor(IN := BAD, PT := FAULT_DELAY);
IF RESET AND NOT BAD THEN
  FAULT := FALSE;
END_IF;
IF BadFor.Q THEN
  FAULT := TRUE;
END_IF;
OK := NOT BAD AND NOT FAULT;
IF OK OR NOT Started THEN
  VALUE := PV;
  Started := TRUE;
END_IF;
END_FUNCTION_BLOCK

(* A PI controller, reverse acting as every loop here is (§7, C22): error = SP - PV, positive gains, so the output
   rises when PV falls. Clamping anti-windup: the integral does not move further while the output is saturated in the
   direction the error pushes, and it stays inside the output limits, which may move from scan to scan. While RUN is
   false the output holds (hold last good; bumpless restart). While TRACK is true the integral is set so that the output
   equals TRACK_VAL now, so the transfer back to RUN is bumpless; that is also how a loop starts from its INIT_ value.
   The integral is an LREAL: with Ti of hours, a float32 integral would lose the small steps of a small error.
   In: SP, PV; KP (output units per PV unit); TI (s); DT (s, from SCAN_CLOCK); OUT_MIN, OUT_MAX; RUN; TRACK; TRACK_VAL.
   Out: OUT, clamped to OUT_MIN..OUT_MAX. Example: the intake flow loop, FT101 to the duty P-101 speed, 70-100 %:
   FlowPi(SP := FLOW_SP, PV := FT101, KP := 0.4, TI := 15.0, DT := Clock.DT, OUT_MIN := 70.0, OUT_MAX := 100.0,
   RUN := running, TRACK := starting, TRACK_VAL := 73.8). *)
FUNCTION_BLOCK PI_AW
VAR_INPUT
  SP : REAL;
  PV : REAL;
  KP : REAL;
  TI : REAL;
  DT : LREAL;
  OUT_MIN : REAL;
  OUT_MAX : REAL;
  RUN : BOOL;
  TRACK : BOOL;
  TRACK_VAL : REAL;
END_VAR
VAR_OUTPUT
  OUT : REAL;
END_VAR
VAR
  I : LREAL;
  Err : LREAL;
  Step : LREAL;
  Raw : LREAL;
  Held : LREAL;
END_VAR
Err := SP - PV;
IF TRACK THEN
  I := TRACK_VAL - KP * Err;
  Held := TRACK_VAL;
ELSIF RUN THEN
  IF TI > 0.0 THEN
    Step := KP / TI * Err * DT;
  ELSE
    Step := 0.0;
  END_IF;
  Raw := KP * Err + I + Step;
  IF NOT ((Raw > OUT_MAX AND Err > 0.0) OR (Raw < OUT_MIN AND Err < 0.0)) THEN
    I := I + Step;
  END_IF;
  IF I > OUT_MAX THEN
    I := OUT_MAX;
  END_IF;
  IF I < OUT_MIN THEN
    I := OUT_MIN;
  END_IF;
  Held := KP * Err + I;
ELSE
  (* holding: re-seat the integral on the held output, so the return to RUN is bumpless whatever the error has
     become meanwhile (an intake start holds while FT101 rises from 0 to the setpoint) *)
  I := Held - KP * Err;
END_IF;
(* the limits are hard even while the output holds: a limit that moves below the held output carries it down *)
OUT := LREAL_TO_REAL(LIMIT(OUT_MIN, Held, OUT_MAX));
END_FUNCTION_BLOCK

(* An on/off valve's position check (§7.3 "Valve faults"): commanded open with its closed limit still made, or
   commanded shut with it not made, for the stroke allowance, latches FAIL until RESET once the two agree.
   In: CMD_OPEN; ZSC, the closed limit switch; OPEN_S and SHUT_S, the allowances (s); RESET.
   Out: FAIL. Example: Xv212(CMD_OPEN := XV212A_OPEN, ZSC := ZSC212A, OPEN_S := 15.0, SHUT_S := 40.0, RESET := RESET);
   XV-212 has a 30 s stroke, so it is given 40 s to shut. *)
FUNCTION_BLOCK VALVE_MON
VAR_INPUT
  CMD_OPEN : BOOL;
  ZSC : BOOL;
  OPEN_S : REAL;
  SHUT_S : REAL;
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  FAIL : BOOL;
END_VAR
VAR
  NotOpening : TON;
  NotShutting : TON;
  Disagree : BOOL;
END_VAR
NotOpening(IN := CMD_OPEN AND ZSC, PT := REAL_TO_TIME(OPEN_S * 1000.0));
NotShutting(IN := NOT CMD_OPEN AND NOT ZSC, PT := REAL_TO_TIME(SHUT_S * 1000.0));
Disagree := CMD_OPEN = ZSC;
IF RESET AND NOT Disagree THEN
  FAIL := FALSE;
END_IF;
IF NotOpening.Q OR NotShutting.Q THEN
  FAIL := TRUE;
END_IF;
END_FUNCTION_BLOCK

(* A motor's monitor (§7, §7.1, §7.7, §7.8): command against run feedback, the drive fault, the condition channels'
   health, their alarms and trips, and the condition hold.
   - Trip (latched until RESET once the cause has gone): the drive fault; the run feedback missing 5 s after the run
     command, or still present 5 s plus RAMP_DOWN_S after it is removed (a VFD keeps its run relay while it ramps
     down); VIB_VEL over its trip limit for 10 s; TBRG at or over its trip limit for 10 s; or an EXT_TRIP pulse (the
     program's no-flow trip). A bad condition signal never trips: the trips need the channel good.
   - Condition alarms (_VIB_HI, _HF_HI, _TBRG_HI, _GMF_HI): over the limit for the delay while running, after the 30 s
     start inhibit; clear 10 % below the limit or when the machine stops. Not latched.
   - CM_FAULT: any present channel bad for 2 s, latched until RESET with the channel good. The over-range test on the
     current is inhibited for 5 s after the run command rises on a DOL motor (R3: 6 x I_rated saturates NE43).
   - CM_HOLD: latched by any condition alarm or condition trip (§7.8); cleared only by the falling edge of MAINT
     (maintenance done), which also zeroes RUN_H. COND_TRIPPED is the same latch for condition trips only.
   - While MAINT is true the machine is locked out: the discrepancy check is suspended, since the isolator has opened.
   In: RUN_CMD, RUNNING, FLT, MAINT, RESET, EXT_TRIP; DOL, RAMP_DOWN_S; for each channel X of CUR, VEL, HF, TBRG, GMF:
   HAS_X, X, X_Q, X_SPAN (full scale); the limits VEL_HI, VEL_DELAY_S, VEL_TRIP (0: none), HF_HI, HF_DELAY_S, TBRG_HI,
   TBRG_DELAY_S, TBRG_TRIP (0: none), GMF_HI, GMF_DELAY_S; DT (s).
   Out: TRIP, CM_FAULT, VIB_HI, HF_HI, TBRG_HI, GMF_HI, CM_HOLD, COND_TRIPPED, ALARM (any of its alarms), AVAILABLE
   (not tripped and not locked out), RUN_H (running hours since the last maintenance).
   Example: the P-101A pump, ISO 10816-7 category I: VEL_HI 4.0 mm/s (60 s), VEL_TRIP 6.6 mm/s, HF_HI 1.0 g (60 s),
   TBRG_HI 85 °C (60 s), TBRG_TRIP 95 °C. *)
FUNCTION_BLOCK MOTOR_MON
VAR_INPUT
  RUN_CMD : BOOL;
  RUNNING : BOOL;
  FLT : BOOL;
  MAINT : BOOL;
  RESET : BOOL;
  EXT_TRIP : BOOL;
  DOL : BOOL;
  RAMP_DOWN_S : REAL;
  HAS_CUR : BOOL;
  CUR : REAL;
  CUR_Q : BOOL;
  CUR_SPAN : REAL;
  HAS_VEL : BOOL;
  VEL : REAL;
  VEL_Q : BOOL;
  VEL_SPAN : REAL;
  VEL_HI : REAL;
  VEL_DELAY_S : REAL;
  VEL_TRIP : REAL;
  HAS_HF : BOOL;
  HF : REAL;
  HF_Q : BOOL;
  HF_SPAN : REAL;
  HF_HI : REAL;
  HF_DELAY_S : REAL;
  HAS_TBRG : BOOL;
  TBRG : REAL;
  TBRG_Q : BOOL;
  TBRG_SPAN : REAL;
  TBRG_HI : REAL;
  TBRG_DELAY_S : REAL;
  TBRG_TRIP : REAL;
  HAS_GMF : BOOL;
  GMF : REAL;
  GMF_Q : BOOL;
  GMF_SPAN : REAL;
  GMF_HI : REAL;
  GMF_DELAY_S : REAL;
  DT : LREAL;
END_VAR
VAR_OUTPUT
  TRIP : BOOL;
  CM_FAULT : BOOL;
  VIB_HI : BOOL;
  HF_HI_ALM : BOOL;
  TBRG_HI_ALM : BOOL;
  GMF_HI_ALM : BOOL;
  CM_HOLD : BOOL;
  COND_TRIPPED : BOOL;
  ALARM : BOOL;
  AVAILABLE : BOOL;
  RUN_H : LREAL;
END_VAR
VAR
  StartInhibit : TON;
  Judged : BOOL;
  DolInrush : TP;
  CurSig : SIGNAL_FAULT;
  VelSig : SIGNAL_FAULT;
  HfSig : SIGNAL_FAULT;
  TbrgSig : SIGNAL_FAULT;
  GmfSig : SIGNAL_FAULT;
  VelAlm : ALARM_LIMIT;
  HfAlm : ALARM_LIMIT;
  TbrgAlm : ALARM_LIMIT;
  GmfAlm : ALARM_LIMIT;
  NoFeedback : TON;
  StillRunning : TON;
  VelTrip : TON;
  TbrgTrip : TON;
  CondTrip : BOOL;
  Cause : BOOL;
  MaintDone : F_TRIG;
END_VAR
VAR CONSTANT
  START_INHIBIT : TIME := T#30s;   (* C15: condition alarms are not judged for 30 s after a start *)
  INRUSH_TIME : TIME := T#5s;      (* R3: the DOL starting transient is gone within 2 s *)
  FEEDBACK_S : REAL := 5.0;        (* command/feedback discrepancy (§7) *)
  TRIP_HOLD : TIME := T#10s;       (* every trip needs its condition for 10 s (C15) *)
  CLEAR_FRACTION : REAL := 0.1;    (* condition alarms clear 10 % below their limit (§7.8) *)
  TEMP_LO : REAL := 0.0;
  S_PER_H : LREAL := 3600.0;
END_VAR
(* maintenance done: the hold is lifted and the run hours restart (§7.1) *)
MaintDone(CLK := MAINT);
IF MaintDone.Q THEN
  CM_HOLD := FALSE;
  COND_TRIPPED := FALSE;
  RUN_H := 0.0;
END_IF;
IF RUNNING THEN
  RUN_H := RUN_H + DT / S_PER_H;
END_IF;

StartInhibit(IN := RUNNING, PT := START_INHIBIT);
Judged := RUNNING AND StartInhibit.Q;
DolInrush(IN := DOL AND RUN_CMD, PT := INRUSH_TIME);

(* channel health *)
CurSig(PV := CUR, GOOD := CUR_Q OR NOT HAS_CUR, LO := 0.0, HI := CUR_SPAN, INHIBIT := DolInrush.Q OR NOT HAS_CUR, RESET := RESET);
VelSig(PV := VEL, GOOD := VEL_Q OR NOT HAS_VEL, LO := 0.0, HI := VEL_SPAN, INHIBIT := NOT HAS_VEL, RESET := RESET);
HfSig(PV := HF, GOOD := HF_Q OR NOT HAS_HF, LO := 0.0, HI := HF_SPAN, INHIBIT := NOT HAS_HF, RESET := RESET);
TbrgSig(PV := TBRG, GOOD := TBRG_Q OR NOT HAS_TBRG, LO := TEMP_LO, HI := TBRG_SPAN, INHIBIT := NOT HAS_TBRG, RESET := RESET);
GmfSig(PV := GMF, GOOD := GMF_Q OR NOT HAS_GMF, LO := 0.0, HI := GMF_SPAN, INHIBIT := NOT HAS_GMF, RESET := RESET);
CM_FAULT := CurSig.FAULT OR VelSig.FAULT OR HfSig.FAULT OR TbrgSig.FAULT OR GmfSig.FAULT;

(* condition alarms (§7.7): judged only while running past the start inhibit, on a good channel *)
VelAlm(PV := VEL, LIMIT := VEL_HI, DEADBAND := CLEAR_FRACTION * VEL_HI, HIGH := TRUE,
       ENABLE := HAS_VEL AND Judged AND VelSig.OK AND VEL_HI > 0.0,
       DELAY := REAL_TO_TIME(VEL_DELAY_S * 1000.0), CLR_DELAY := T#0s);
HfAlm(PV := HF, LIMIT := HF_HI, DEADBAND := CLEAR_FRACTION * HF_HI, HIGH := TRUE,
      ENABLE := HAS_HF AND Judged AND HfSig.OK AND HF_HI > 0.0,
      DELAY := REAL_TO_TIME(HF_DELAY_S * 1000.0), CLR_DELAY := T#0s);
TbrgAlm(PV := TBRG, LIMIT := TBRG_HI, DEADBAND := CLEAR_FRACTION * TBRG_HI, HIGH := TRUE,
        ENABLE := HAS_TBRG AND Judged AND TbrgSig.OK AND TBRG_HI > 0.0,
        DELAY := REAL_TO_TIME(TBRG_DELAY_S * 1000.0), CLR_DELAY := T#0s);
GmfAlm(PV := GMF, LIMIT := GMF_HI, DEADBAND := CLEAR_FRACTION * GMF_HI, HIGH := TRUE,
       ENABLE := HAS_GMF AND Judged AND GmfSig.OK AND GMF_HI > 0.0,
       DELAY := REAL_TO_TIME(GMF_DELAY_S * 1000.0), CLR_DELAY := T#0s);
VIB_HI := VelAlm.Q;
HF_HI_ALM := HfAlm.Q;
TBRG_HI_ALM := TbrgAlm.Q;
GMF_HI_ALM := GmfAlm.Q;

(* condition trips (§7.7): 10 s over the zone C/D limit, on a good channel, while running *)
VelTrip(IN := HAS_VEL AND RUNNING AND VelSig.OK AND VEL_TRIP > 0.0 AND VEL > VEL_TRIP, PT := TRIP_HOLD);
TbrgTrip(IN := HAS_TBRG AND RUNNING AND TbrgSig.OK AND TBRG_TRIP > 0.0 AND TBRG >= TBRG_TRIP, PT := TRIP_HOLD);
CondTrip := VelTrip.Q OR TbrgTrip.Q;

(* run feedback: missing after a start, or lingering after a stop beyond the drive's ramp-down *)
NoFeedback(IN := RUN_CMD AND NOT RUNNING AND NOT MAINT, PT := REAL_TO_TIME(FEEDBACK_S * 1000.0));
StillRunning(IN := NOT RUN_CMD AND RUNNING AND NOT MAINT, PT := REAL_TO_TIME((FEEDBACK_S + RAMP_DOWN_S) * 1000.0));

Cause := FLT OR NoFeedback.Q OR StillRunning.Q OR CondTrip;
IF RESET AND NOT Cause THEN
  TRIP := FALSE;
END_IF;
IF Cause OR EXT_TRIP THEN
  TRIP := TRUE;
END_IF;
IF CondTrip THEN
  COND_TRIPPED := TRUE;
END_IF;
IF VIB_HI OR HF_HI_ALM OR TBRG_HI_ALM OR GMF_HI_ALM OR CondTrip THEN
  CM_HOLD := TRUE;
END_IF;
ALARM := TRIP OR CM_FAULT OR VIB_HI OR HF_HI_ALM OR TBRG_HI_ALM OR GMF_HI_ALM;
AVAILABLE := NOT TRIP AND NOT MAINT;
END_FUNCTION_BLOCK

(* A duty/standby pair (§7.1).
   - Planned rotation: once the duty has run ROTATE_H since the last change, with no deferral (DEFER: a wash is
     active), no alarm on either machine and the standby available and not in condition hold: (1) start the standby
     at S_MIN; (2) wait until it has run 2 s; (3) over CHANGEOVER_S ramp the handover fraction L from 0 to 1, with U,
     the PI's output, live throughout: incoming = S_MIN + L(U - S_MIN), outgoing = U - L(U - S_MIN) (with S_MIN 0 this
     is the metering pumps' L U and (1 - L) U); (4) stop the old duty. No alarm.
     SPAN (0.5..1) staggers the two ramps: the incoming rises from S_MIN to U over L 0..SPAN, the outgoing falls from
     U to S_MIN over L 1-SPAN..1. SPAN 1 is the plain form above (P-401, whose delivery is linear in stroke). On a
     centrifugal pair the plain form slows the outgoing before the incoming's shut-off head reaches the header, so the
     PI saturates: P-501's outlet fell to 3.27 bar and P-101's flow 12 % at 60 m3/h. P-501 (static head nearly all of
     its head) takes SPAN 0.5, the incoming at U before the outgoing moves; P-101 takes 0.75, since at 0.5 its two
     pumps at U in parallel overshoot by 10-13 % (docs/wtp3/scenarios-int.md §3). If the pair is not running, the duty
     simply changes. A duty locked out (MAINT) rotates at once, whatever its run time or the deferral.
   - Changeover on fault: a duty fault (FAULT, the machine's latched trip) starts the standby at once at U, even one in
     condition hold; CHANGEOVER (the alarm) is on for 60 s. With no standby available BOTH_FAILED latches until RESET.
   In: RUN_REQ, the pair should run; U, the speed or stroke one pump needs (%); S_MIN, the incoming start (%); FAULT_A/B,
   MAINT_A/B, HOLD_A/B, ALARM_A/B, RUNNING_A/B; DEFER; ROTATE_H; CHANGEOVER_S; STAGGER, the fraction of ROTATE_H the
   run timer starts at; INIT_ROT_H, an override of that start (negative: use STAGGER); SPAN, the handover's ramp
   stagger (1 plain, 0.5 in series); DT (s); RESET.
   Out: RUN_A/B, SP_A/B (%), DUTY_IS_A, ROTATING (steps 1-4), CHANGEOVER (alarm), BOTH_FAILED (alarm), FAULT_SWAP (one
   scan on a changeover on fault), ROT_H (the duty's running hours since the last change).
   Example: P101(RUN_REQ := permissive, U := FlowPi.OUT, S_MIN := 70.0, ..., STAGGER := 0.0); P-101 rotates every
   ROTATE_H with a 20 s ramped handover, and P-101B takes over at once if P-101A trips. *)
FUNCTION_BLOCK DUTY_STANDBY
VAR_INPUT
  RUN_REQ : BOOL;
  U : REAL;
  S_MIN : REAL;
  FAULT_A : BOOL;
  FAULT_B : BOOL;
  MAINT_A : BOOL;
  MAINT_B : BOOL;
  HOLD_A : BOOL;
  HOLD_B : BOOL;
  ALARM_A : BOOL;
  ALARM_B : BOOL;
  RUNNING_A : BOOL;
  RUNNING_B : BOOL;
  DEFER : BOOL;
  ROTATE_H : REAL;
  CHANGEOVER_S : REAL;
  STAGGER : REAL;
  INIT_ROT_H : REAL;
  SPAN : LREAL;
  DT : LREAL;
  RESET : BOOL;
END_VAR
VAR_OUTPUT
  RUN_A : BOOL;
  RUN_B : BOOL;
  SP_A : REAL;
  SP_B : REAL;
  DUTY_IS_A : BOOL := TRUE;
  ROTATING : BOOL;
  CHANGEOVER : BOOL;
  BOTH_FAILED : BOOL;
  FAULT_SWAP : BOOL;
  ROT_H : LREAL;
END_VAR
VAR
  Started : BOOL;
  RotStep : INT;          (* 0 none, 1 standby starting at S_MIN, 2 ramped handover *)
  L : LREAL;              (* handover fraction *)
  DutyFault : BOOL;
  DutyMaint : BOOL;
  DutyRunning : BOOL;
  StbyAvail : BOOL;
  StbyHold : BOOL;
  StbyFault : BOOL;
  StbyRunning : BOOL;
  Due : BOOL;
  Incoming : REAL;
  Outgoing : REAL;
  IncomingRun : TON;
  AlarmOn : TOF;
  Swap : BOOL;
END_VAR
VAR CONSTANT
  S_PER_H : LREAL := 3600.0;
  INCOMING_PROVEN : TIME := T#2s;   (* the standby must have run 2 s before the handover starts *)
  CHANGEOVER_ALARM : TIME := T#60s;
END_VAR
IF NOT Started THEN
  IF INIT_ROT_H >= 0.0 THEN
    ROT_H := INIT_ROT_H;
  ELSE
    ROT_H := STAGGER * ROTATE_H;
  END_IF;
  Started := TRUE;
END_IF;

IF DUTY_IS_A THEN
  DutyFault := FAULT_A; DutyMaint := MAINT_A; DutyRunning := RUNNING_A;
  StbyFault := FAULT_B; StbyAvail := NOT FAULT_B AND NOT MAINT_B; StbyHold := HOLD_B; StbyRunning := RUNNING_B;
ELSE
  DutyFault := FAULT_B; DutyMaint := MAINT_B; DutyRunning := RUNNING_B;
  StbyFault := FAULT_A; StbyAvail := NOT FAULT_A AND NOT MAINT_A; StbyHold := HOLD_A; StbyRunning := RUNNING_A;
END_IF;

IF DutyRunning THEN
  ROT_H := ROT_H + DT / S_PER_H;
END_IF;

(* changeover on fault; the reset is evaluated before the set *)
FAULT_SWAP := FALSE;
IF RESET AND NOT (DutyFault AND NOT StbyAvail) THEN
  BOTH_FAILED := FALSE;
END_IF;
IF DutyFault THEN
  IF StbyAvail THEN
    DUTY_IS_A := NOT DUTY_IS_A;
    RotStep := 0;
    ROT_H := 0.0;
    FAULT_SWAP := TRUE;
  ELSE
    BOTH_FAILED := TRUE;
    RotStep := 0;
  END_IF;
END_IF;
AlarmOn(IN := FAULT_SWAP, PT := CHANGEOVER_ALARM);
CHANGEOVER := AlarmOn.Q;

(* the roles again, after a possible swap *)
IF DUTY_IS_A THEN
  DutyFault := FAULT_A; DutyMaint := MAINT_A;
  StbyFault := FAULT_B; StbyAvail := NOT FAULT_B AND NOT MAINT_B; StbyHold := HOLD_B; StbyRunning := RUNNING_B;
ELSE
  DutyFault := FAULT_B; DutyMaint := MAINT_B;
  StbyFault := FAULT_A; StbyAvail := NOT FAULT_A AND NOT MAINT_A; StbyHold := HOLD_A; StbyRunning := RUNNING_A;
END_IF;

(* planned rotation *)
Due := (ROT_H >= ROTATE_H AND NOT DEFER AND NOT ALARM_A AND NOT ALARM_B AND NOT StbyHold) OR DutyMaint;
IF RotStep = 0 AND Due AND StbyAvail AND NOT DutyFault THEN
  IF RUN_REQ THEN
    RotStep := 1;
    L := 0.0;
  ELSE
    (* the pair is stopped: nothing to hand over *)
    DUTY_IS_A := NOT DUTY_IS_A;
    ROT_H := 0.0;
  END_IF;
END_IF;
(* a rotation stops if the pair stops or the incoming machine fails; its own trip alarm says why *)
IF RotStep <> 0 AND (NOT RUN_REQ OR NOT StbyAvail) THEN
  RotStep := 0;
END_IF;
IncomingRun(IN := RotStep <> 0 AND StbyRunning, PT := INCOMING_PROVEN);
IF RotStep = 1 AND IncomingRun.Q THEN
  RotStep := 2;
END_IF;
IF RotStep = 2 THEN
  IF CHANGEOVER_S > 0.0 THEN
    L := L + DT / CHANGEOVER_S;
  ELSE
    L := 1.0;
  END_IF;
  IF L >= 1.0 THEN
    DUTY_IS_A := NOT DUTY_IS_A;
    ROT_H := 0.0;
    RotStep := 0;
    L := 0.0;
  END_IF;
END_IF;
ROTATING := RotStep <> 0;

(* commands *)
IF RotStep = 2 AND SPAN > 0.0 THEN
  Incoming := LREAL_TO_REAL(S_MIN + MIN(1.0, L / SPAN) * (U - S_MIN));
  Outgoing := LREAL_TO_REAL(U - MAX(0.0, (L - (1.0 - SPAN)) / SPAN) * (U - S_MIN));
ELSIF RotStep = 2 THEN
  Incoming := LREAL_TO_REAL(S_MIN + L * (U - S_MIN));
  Outgoing := LREAL_TO_REAL(U - L * (U - S_MIN));
ELSE
  Incoming := S_MIN;
  Outgoing := U;
END_IF;
RUN_A := FALSE; RUN_B := FALSE; SP_A := 0.0; SP_B := 0.0;
IF DUTY_IS_A THEN
  RUN_A := RUN_REQ AND NOT FAULT_A AND NOT MAINT_A;
  IF RUN_A THEN SP_A := Outgoing; END_IF;
  RUN_B := RotStep <> 0;
  IF RUN_B THEN SP_B := Incoming; END_IF;
ELSE
  RUN_B := RUN_REQ AND NOT FAULT_B AND NOT MAINT_B;
  IF RUN_B THEN SP_B := Outgoing; END_IF;
  RUN_A := RotStep <> 0;
  IF RUN_A THEN SP_A := Incoming; END_IF;
END_IF;
END_FUNCTION_BLOCK
