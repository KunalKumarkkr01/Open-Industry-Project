(* WTP-3 water treatment works, PLC-02: filtration (docs/wtp3/contract.md §7.3, docs/wtp3/control.md).

   PROGRAM Filtration, the one instance on PLC02's task T02 (K1), so its tags are PLC02::<name>. Its declarations are
   the tag table's (examples/projects/water-works/wwTags.json, the gate src/core/wwTags.test.ts): a command is a
   VAR_OUTPUT and a transmitter a VAR_INPUT (K5). It reads only transmitters, switches, feedbacks, HMI inputs and the
   RX link inputs, never a TRUTH_ or SIM_ tag.

   The two filters run the same sequence, so it is one function block, FILTER_SEQ, here rather than in lib.st: only
   PLC-02 uses it. The program arbitrates between the two filters (one wash at a time, the dirtier first), runs the
   shared machines (P-203, B-204) and computes the filter limit sent to PLC-01.

   Program sections, in scan order:
     1. clock and start state   the INIT_ inputs, read on the first scan only (§7.6)
     2. links 12 and 23         heartbeats out, freshness in, the stored RX values and their fallbacks (§8)
     3. signal faults           FT204, PT205, PT206 (the filters' own transmitters are in FILTER_SEQ)
     4. machine monitors        P-203 and B-204 (§7.7: category II and ISO 10816-3 group 2)
     5. start permissive        per filter, and the arbitration between them (§7.3)
     6. the filters             FILTER_SEQ for F-201A and F-201B
     7. shared machines         P-203 and B-204 run for whichever filter asks, behind their own interlocks
     8. filter limiter          TX_FLOW_LIMIT = BASE x clamp((92 - LT_max)/4, 0, 1) (§7.3, R2, C6)
     9. alarms, TX outputs and ALM_ANY *)

(* One rapid gravity filter's control (§7.3): its backwash triggers and request, its eleven-step sequence (0 in
   service, 1 wait, 2 limit, 3 drain down, 4 air scour, 5 air off, 6 water wash, 7 settle, 8 filter-to-waste, 9 return,
   10 out of service after an abort, 11 out of service by hand), its six valves and their position checks, its
   transmitters' health and its alarms. The program decides when it may leave step 1 (GO) and stay in step 2 (PERM).
   In: the filter's transmitters LT, DPT, AIT with their _Q bits; the other filter's effluent AIT_OTHER (AIT_OTHER_OK
   true when it may be used); the closed limits ZSC210..ZSC215; FORCE (BW_FORCE_x, a rising edge requests a wash);
   HS_OOS (the local hand switch); GO and PERM; FT101_LOW (PLC-01's intake flow at or under 38 m3/h) and LINK12_OK;
   P203_RUNNING, B204_RUNNING, P203_TRIP, B204_TRIP; LSLL_HW; FT204 and FT204_OK; RESET; the tuning RUN_MAX_H,
   BW_HELD_H, AIR_S, BW_WATER_S, FTW_MIN_S, FTW_MAX_S; INIT_RUN_H, the in-service hours since the last wash at the
   start (§7.6); DT (s).
   Out: STEP; REQ; URGENT (a request whose level has reached 88 %, latched until the wash starts); the valve commands XV210..XV215; P203_CMD and
   B204_CMD (this filter asks for the machine); the alarms; VALVE_FAULT (any of its valve alarms); the transmitters'
   OK flags and values; RUN_H and OWN_SINCE_H; WASH_DONE (one scan when a wash completes).
   Example: FilterA(LT := LT201A, LT_Q := LT201A_Q, ..., GO := GoA, PERM := PermA, ...); a BW_FORCE_A edge takes
   F-201A from step 0 to 1, and once the permit and the flow confirmation come, through steps 2-9 and back to 0. *)
FUNCTION_BLOCK FILTER_SEQ
VAR_INPUT
  LT : REAL;
  LT_Q : BOOL;
  DPT : REAL;
  DPT_Q : BOOL;
  AIT : REAL;
  AIT_Q : BOOL;
  AIT_OTHER : REAL;
  AIT_OTHER_OK : BOOL;
  ZSC210 : BOOL;
  ZSC211 : BOOL;
  ZSC212 : BOOL;
  ZSC213 : BOOL;
  ZSC214 : BOOL;
  ZSC215 : BOOL;
  FORCE : BOOL;
  HS_OOS : BOOL;
  GO : BOOL;
  PERM : BOOL;
  FT101_LOW : BOOL;
  LINK12_OK : BOOL;
  P203_RUNNING : BOOL;
  B204_RUNNING : BOOL;
  P203_TRIP : BOOL;
  B204_TRIP : BOOL;
  LSLL_HW : BOOL;
  FT204 : REAL;
  FT204_OK : BOOL;
  RESET : BOOL;
  RUN_MAX_H : REAL;
  BW_HELD_H : REAL;
  AIR_S : REAL;
  BW_WATER_S : REAL;
  FTW_MIN_S : REAL;
  FTW_MAX_S : REAL;
  INIT_RUN_H : REAL;
  DT : LREAL;
END_VAR
VAR_OUTPUT
  STEP : INT;
  REQ : BOOL;
  URGENT : BOOL;
  XV210 : BOOL;
  XV211 : BOOL;
  XV212 : BOOL;
  XV213 : BOOL;
  XV214 : BOOL;
  XV215 : BOOL;
  P203_CMD : BOOL;
  B204_CMD : BOOL;
  ALM_XV210 : BOOL;
  ALM_XV211 : BOOL;
  ALM_XV212 : BOOL;
  ALM_XV213 : BOOL;
  ALM_XV214 : BOOL;
  ALM_XV215 : BOOL;
  ALM_DRAIN : BOOL;
  ALM_FLOW_LO : BOOL;
  ALM_ABORT : BOOL;
  ALM_LT_FAULT : BOOL;
  ALM_DPT_FAULT : BOOL;
  ALM_AIT_FAULT : BOOL;
  ALM_DPT_HI : BOOL;
  ALM_LT_HH : BOOL;
  ALM_AIT_HI : BOOL;
  HELD : BOOL;
  VALVE_FAULT : BOOL;
  LT_OK : BOOL;
  LT_VALUE : REAL;
  DPT_OK : BOOL;
  DPT_VALUE : REAL;
  AIT_OK : BOOL;
  AIT_VALUE : REAL;
  RUN_H : LREAL;
  OWN_SINCE_H : LREAL;
  WASH_DONE : BOOL;
END_VAR
VAR
  Started : BOOL;
  PrevStep : INT;
  StepS : LREAL;
  RunS : LREAL;
  OwnSinceS : LREAL;
  PostWashS : LREAL;
  RetryS : LREAL := 1.0E9;
  AirS : LREAL;
  WashS : LREAL;
  Kept : BOOL;
  SuppressPlaus : BOOL;
  DrainShut : BOOL;

  LtSig : SIGNAL_FAULT;
  DptSig : SIGNAL_FAULT;
  AitSig : SIGNAL_FAULT;
  Plausible : TON;
  PlausLatch : BOOL;
  PlausCause : BOOL;

  V210 : VALVE_MON;
  V211 : VALVE_MON;
  V212 : VALVE_MON;
  V213 : VALVE_MON;
  V214 : VALVE_MON;
  V215 : VALVE_MON;

  InService : BOOL;
  DptTrig : TON;
  LtTrig : TON;
  AitTrig : TON;
  ForceEdge : R_TRIG;
  FlowOk : BOOL;

  AirValveOpen : TON;
  B204NoRun : TON;
  DrainValveOpen : TON;
  P203Proven : TON;
  Xv212Open : TON;
  FlowLoFor : TON;
  Ripe : TON;

  HeldFor : TON;
  DptHi : ALARM_LIMIT;
  LtHh : ALARM_LIMIT;
  AitHi : ALARM_LIMIT;
END_VAR
VAR CONSTANT
  S_PER_H : LREAL := 3600.0;
  LT_SPAN : REAL := 100.0;
  DPT_SPAN : REAL := 0.4;             (* bar *)
  AIT_SPAN : REAL := 5.0;             (* NTU *)
  VALVE_S : REAL := 15.0;             (* the 5 s stroke with margin *)
  XV212_SHUT_S : REAL := 40.0;        (* the 30 s slow-opening actuator *)

  (* triggers (§7.3) *)
  DPT_TRIGGER : REAL := 0.19;         (* bar: terminal head loss at 5 m/h, 15 °C (§3.4) *)
  DPT_HI_DB : REAL := 0.01;           (* ALM_DPT202x_HI clears below 0.18 bar *)
  LT_TRIGGER : REAL := 86.0;          (* +7.21 m: the level reading of the same head loss *)
  HEADLOSS_DELAY : TIME := T#60s;
  AIT_TRIGGER : REAL := 0.5;          (* NTU: US EPA IESWTR individual-filter trigger *)
  AIT_TRIGGER_DELAY : TIME := T#5m;
  AIT_HI_DB : REAL := 0.05;
  AIT_HI_DELAY : TIME := T#60s;
  LT_URGENT : REAL := 88.0;           (* +7.30: the limiter is already throttling the works *)
  LT_HH : REAL := 91.0;               (* +7.42 *)
  LT_HH_DB : REAL := 2.0;
  LT_HH_DELAY : TIME := T#10s;
  PLAUSIBLE_S : LREAL := 1800.0;      (* a bed washed within 30 min cannot be at terminal head loss *)

  (* sequence (§7.3) *)
  CONFIRM_FLOW_STALE_S : LREAL := 180.0;   (* link 12 stale: assume the limit took effect *)
  CONFIRM_TIMEOUT_S : LREAL := 300.0;
  RETRY_S : LREAL := 600.0;
  DRAINED_LT : REAL := 49.0;          (* +5.65, 5 cm over the trough lip *)
  DRAIN_MAX_S : LREAL := 480.0;       (* the drain-down takes about 200 s (P13) *)
  VALVE_PROVEN : TIME := T#5s;        (* a valve's closed limit clear this long: it has opened *)
  B204_START_MAX : TIME := T#5s;
  AIR_OFF_S : LREAL := 20.0;
  AIR_VALVE_LAG_S : LREAL := 5.0;     (* XV-213 shuts 5 s after the blower stops, so the air clears *)
  P203_PROVEN : TIME := T#2s;
  FLOW_MONITOR_START : TIME := T#45s; (* after XV-212's 30 s stroke, with margin *)
  WASH_FLOW_MIN : REAL := 70.0;       (* m3/h, against 82-106 m3/h at any clear-well level (§3.4) *)
  WASH_FLOW_DELAY : TIME := T#30s;
  SETTLE_S : LREAL := 120.0;
  RIPE_NTU : REAL := 0.30;            (* US EPA IESWTR *)
  RIPE_RELATIVE_NTU : REAL := 0.10;   (* within 0.10 NTU of the other filter, for a turbidity event (R14, C15) *)
  RIPE_DELAY : TIME := T#120s;
END_VAR

IF NOT Started THEN
  RunS := INIT_RUN_H * S_PER_H;
  OwnSinceS := RunS;
  PostWashS := RunS;
  Started := TRUE;
END_IF;
StepS := StepS + DT;
OwnSinceS := OwnSinceS + DT;
PostWashS := PostWashS + DT;
RetryS := RetryS + DT;
InService := STEP <= 2;
IF InService THEN
  RunS := RunS + DT;
END_IF;

(* transmitters *)
LtSig(PV := LT, GOOD := LT_Q, LO := 0.0, HI := LT_SPAN, INHIBIT := FALSE, RESET := RESET);
DptSig(PV := DPT, GOOD := DPT_Q, LO := 0.0, HI := DPT_SPAN, INHIBIT := FALSE, RESET := RESET);
AitSig(PV := AIT, GOOD := AIT_Q, LO := 0.0, HI := AIT_SPAN, INHIBIT := FALSE, RESET := RESET);
(* the post-wash plausibility check (v2): DPT over the trigger within 30 min of a wash is a stuck or drifted
   transmitter or a bed the wash cannot clean; both need a person. Suppressed after a wash cut short by LSLL301. *)
PlausCause := InService AND PostWashS < PLAUSIBLE_S AND NOT SuppressPlaus AND DptSig.OK AND DPT > DPT_TRIGGER;
Plausible(IN := PlausCause, PT := HEADLOSS_DELAY);
IF RESET AND NOT PlausCause THEN
  PlausLatch := FALSE;
END_IF;
IF Plausible.Q THEN
  PlausLatch := TRUE;
END_IF;
LT_OK := LtSig.OK;
LT_VALUE := LtSig.VALUE;
DPT_OK := DptSig.OK AND NOT PlausLatch;
DPT_VALUE := DptSig.VALUE;
AIT_OK := AitSig.OK;
AIT_VALUE := AitSig.VALUE;
ALM_LT_FAULT := LtSig.FAULT;
ALM_DPT_FAULT := DptSig.FAULT OR PlausLatch;
ALM_AIT_FAULT := AitSig.FAULT;

(* valve position checks, on last scan's commands *)
V210(CMD_OPEN := XV210, ZSC := ZSC210, OPEN_S := VALVE_S, SHUT_S := VALVE_S, RESET := RESET);
V211(CMD_OPEN := XV211, ZSC := ZSC211, OPEN_S := VALVE_S, SHUT_S := VALVE_S, RESET := RESET);
V212(CMD_OPEN := XV212, ZSC := ZSC212, OPEN_S := VALVE_S, SHUT_S := XV212_SHUT_S, RESET := RESET);
V213(CMD_OPEN := XV213, ZSC := ZSC213, OPEN_S := VALVE_S, SHUT_S := VALVE_S, RESET := RESET);
V214(CMD_OPEN := XV214, ZSC := ZSC214, OPEN_S := VALVE_S, SHUT_S := VALVE_S, RESET := RESET);
V215(CMD_OPEN := XV215, ZSC := ZSC215, OPEN_S := VALVE_S, SHUT_S := VALVE_S, RESET := RESET);
ALM_XV210 := V210.FAIL;
ALM_XV211 := V211.FAIL;
ALM_XV212 := V212.FAIL;
ALM_XV213 := V213.FAIL;
ALM_XV214 := V214.FAIL;
ALM_XV215 := V215.FAIL;
VALVE_FAULT := V210.FAIL OR V211.FAIL OR V212.FAIL OR V213.FAIL OR V214.FAIL OR V215.FAIL;
IF RESET THEN
  ALM_DRAIN := FALSE;
  ALM_FLOW_LO := FALSE;
END_IF;

(* backwash triggers, judged in service; any one latches the request *)
DptTrig(IN := InService AND DPT_OK AND DPT > DPT_TRIGGER, PT := HEADLOSS_DELAY);
LtTrig(IN := InService AND LT_OK AND LT > LT_TRIGGER, PT := HEADLOSS_DELAY);
AitTrig(IN := (STEP = 0 OR STEP = 1) AND AIT_OK AND AIT > AIT_TRIGGER, PT := AIT_TRIGGER_DELAY);
ForceEdge(CLK := FORCE);
IF DptTrig.Q OR LtTrig.Q OR AitTrig.Q OR RunS >= RUN_MAX_H * S_PER_H OR ForceEdge.Q THEN
  REQ := TRUE;
END_IF;
(* urgency latches until the wash starts or the request clears: asserting the limit in step 2 lowers the level
   below 88 %, and a live test then dropped the urgent permit, sent the filter back to step 1 and the limit off, so
   the filter cycled 1-2-1 for hours (INT: 15 NTU day, a 349 min wait). The bed, not the level, is what is urgent. *)
IF NOT REQ OR STEP >= 3 THEN
  URGENT := FALSE;
END_IF;
IF REQ AND STEP < 3 AND LT_OK AND LT >= LT_URGENT THEN
  URGENT := TRUE;
END_IF;

(* the step timers that the transitions read *)
IF STEP = 4 AND B204_RUNNING THEN
  AirS := AirS + DT;
END_IF;
IF STEP = 6 AND NOT ZSC212 THEN
  WashS := WashS + DT;
END_IF;
B204NoRun(IN := STEP = 4 AND B204_CMD AND NOT B204_RUNNING, PT := B204_START_MAX);
Xv212Open(IN := STEP = 6 AND XV212, PT := FLOW_MONITOR_START);
FlowLoFor(IN := Xv212Open.Q AND FT204_OK AND FT204 < WASH_FLOW_MIN, PT := WASH_FLOW_DELAY);
Ripe(IN := STEP = 8 AND AIT_OK AND (AIT < RIPE_NTU OR (AIT_OTHER_OK AND AIT <= AIT_OTHER + RIPE_RELATIVE_NTU)),
     PT := RIPE_DELAY);
FlowOk := (LINK12_OK AND FT101_LOW) OR (NOT LINK12_OK AND StepS >= CONFIRM_FLOW_STALE_S);

(* the sequence *)
WASH_DONE := FALSE;
IF HS_OOS THEN
  STEP := 11;
ELSIF STEP >= 2 AND STEP <= 9 AND VALVE_FAULT THEN
  STEP := 10;
ELSE
  CASE STEP OF
    0:
      IF REQ THEN
        STEP := 1;
      END_IF;
    1:
      IF GO AND RetryS >= RETRY_S THEN
        STEP := 2;
      END_IF;
    2:
      IF NOT PERM THEN
        STEP := 1;
      ELSIF FlowOk THEN
        STEP := 3;
      ELSIF StepS >= CONFIRM_TIMEOUT_S THEN
        STEP := 1;
        RetryS := 0.0;
      END_IF;
    3:
      SuppressPlaus := FALSE;
      IF LT_OK AND LT <= DRAINED_LT THEN
        STEP := 4;
      ELSIF StepS >= DRAIN_MAX_S THEN
        ALM_DRAIN := TRUE;
        STEP := 10;
      END_IF;
    4:
      IF AirS >= AIR_S THEN
        STEP := 5;
      ELSIF B204NoRun.Q OR B204_TRIP THEN
        STEP := 10;
      END_IF;
    5:
      IF StepS >= AIR_OFF_S THEN
        STEP := 6;
      END_IF;
    6:
      IF FlowLoFor.Q THEN
        ALM_FLOW_LO := TRUE;
      END_IF;
      IF LSLL_HW THEN
        (* the clear-well is at its low-low: stop washing, keep the request, and do not judge the bed by DPT *)
        Kept := TRUE;
        SuppressPlaus := TRUE;
        STEP := 7;
      ELSIF P203_TRIP OR FlowLoFor.Q THEN
        STEP := 10;
      ELSIF WashS >= BW_WATER_S THEN
        STEP := 7;
      END_IF;
    7:
      IF StepS >= SETTLE_S THEN
        STEP := 8;
      END_IF;
    8:
      IF (StepS >= FTW_MIN_S AND Ripe.Q) OR StepS >= FTW_MAX_S THEN
        STEP := 9;
      END_IF;
    9:
      IF ZSC215 AND NOT ZSC211 THEN
        STEP := 0;
        RunS := 0.0;
        IF NOT Kept THEN
          (* a completed wash: the gaps count from here *)
          REQ := FALSE;
          OwnSinceS := 0.0;
          PostWashS := 0.0;
          WASH_DONE := TRUE;
        END_IF;
        Kept := FALSE;
      END_IF;
    10:
      (* RESET has already cleared whatever has gone; a standing fault keeps the filter out *)
      IF RESET AND NOT VALVE_FAULT AND NOT P203_TRIP AND NOT B204_TRIP THEN
        Kept := TRUE;
        STEP := 8;
      END_IF;
    11:
      IF NOT HS_OOS THEN
        Kept := TRUE;
        STEP := 8;
      END_IF;
  END_CASE;
END_IF;
IF STEP <> PrevStep THEN
  StepS := 0.0;
  AirS := 0.0;
  WashS := 0.0;
  DrainShut := FALSE;
  PrevStep := STEP;
END_IF;

(* outputs of the step *)
XV210 := STEP <= 2 OR STEP = 8 OR STEP = 9;
XV211 := STEP <= 2 OR (STEP = 9 AND ZSC215);
XV215 := STEP = 8;
XV213 := STEP = 4 OR (STEP = 5 AND StepS < AIR_VALVE_LAG_S);
IF STEP = 7 AND ZSC212 THEN
  DrainShut := TRUE;
END_IF;
XV214 := (STEP = 3 AND ZSC210 AND ZSC211) OR STEP = 6 OR (STEP = 7 AND NOT DrainShut);
(* a positive-displacement blower must never start against a shut valve (C7) *)
AirValveOpen(IN := STEP = 4 AND NOT ZSC213, PT := VALVE_PROVEN);
B204_CMD := STEP = 4 AND ZSC214 AND AirValveOpen.Q;
(* P-203 starts against the shut XV-212 with the drain proven open and the filter isolated; XV-212's slow stroke then
   ramps the flow into the underdrain without a surge (C7, R19) *)
DrainValveOpen(IN := STEP = 6 AND NOT ZSC214, PT := VALVE_PROVEN);
P203_CMD := STEP = 6 AND DrainValveOpen.Q AND ZSC210 AND ZSC211 AND ZSC213 AND NOT LSLL_HW;
P203Proven(IN := STEP = 6 AND P203_RUNNING, PT := P203_PROVEN);
XV212 := STEP = 6 AND P203Proven.Q;

(* alarms *)
HeldFor(IN := STEP = 1 OR STEP = 2, PT := REAL_TO_TIME(BW_HELD_H * 3600000.0));
HELD := HeldFor.Q;
DptHi(PV := DPT, LIMIT := DPT_TRIGGER, DEADBAND := DPT_HI_DB, HIGH := TRUE, ENABLE := (STEP = 1 OR STEP = 2) AND DPT_OK,
      DELAY := REAL_TO_TIME(BW_HELD_H * 3600000.0), CLR_DELAY := T#0s);
LtHh(PV := LT, LIMIT := LT_HH, DEADBAND := LT_HH_DB, HIGH := TRUE, ENABLE := LT_OK, DELAY := LT_HH_DELAY, CLR_DELAY := T#0s);
AitHi(PV := AIT, LIMIT := AIT_TRIGGER, DEADBAND := AIT_HI_DB, HIGH := TRUE, ENABLE := (STEP = 0 OR STEP = 1) AND AIT_OK,
      DELAY := AIT_HI_DELAY, CLR_DELAY := T#0s);
ALM_DPT_HI := DptHi.Q;
ALM_LT_HH := LtHh.Q;
ALM_AIT_HI := AitHi.Q;
ALM_ABORT := STEP = 10;
RUN_H := RunS / S_PER_H;
OWN_SINCE_H := OwnSinceS / S_PER_H;
END_FUNCTION_BLOCK

PROGRAM Filtration
VAR_INPUT
  (* analog transmitters (contract §6.2), written by ww.plant *)
  LT201A : REAL;  (* F-201A water level above the filter floor (0-4.2 m), % *)
  LT201B : REAL;  (* F-201B water level above the filter floor (0-4.2 m), % *)
  DPT202A : REAL;  (* F-201A head loss (above bed to plenum), bar *)
  DPT202B : REAL;  (* F-201B head loss (above bed to plenum), bar *)
  AIT203A : REAL;  (* F-201A effluent turbidity, NTU *)
  AIT203B : REAL;  (* F-201B effluent turbidity, NTU *)
  FT204 : REAL;  (* Backwash water flow, m3/h *)
  PT205 : REAL;  (* Blower discharge pressure, bar g *)
  PT206 : REAL;  (* Blower inlet pressure (after the filter), mbar g *)
  P203_CUR : REAL;  (* Backwash pump current, A *)
  P203_VIB_VEL : REAL;  (* P203 vibration velocity, 10-1000 Hz RMS, mm/s *)
  P203_VIB_HF : REAL;  (* P203 HF acceleration, 0.5-10 kHz RMS, g *)
  P203_TBRG : REAL;  (* P203 DE bearing housing temperature (PT100 via transmitter), °C *)
  B204_CUR : REAL;  (* Blower current, A *)
  B204_VIB_VEL : REAL;  (* B204 vibration velocity, 10-1000 Hz RMS, mm/s *)
  B204_VIB_HF : REAL;  (* B204 HF acceleration, 0.5-10 kHz RMS, g *)
  B204_TBRG : REAL;  (* B204 DE bearing housing temperature (PT100 via transmitter), °C *)
  (* transmitter quality bits, true = good (§6.1), written by ww.plant *)
  LT201A_Q : BOOL;  (* LT201A quality: true while the signal is good *)
  LT201B_Q : BOOL;  (* LT201B quality: true while the signal is good *)
  DPT202A_Q : BOOL;  (* DPT202A quality: true while the signal is good *)
  DPT202B_Q : BOOL;  (* DPT202B quality: true while the signal is good *)
  AIT203A_Q : BOOL;  (* AIT203A quality: true while the signal is good *)
  AIT203B_Q : BOOL;  (* AIT203B quality: true while the signal is good *)
  FT204_Q : BOOL;  (* FT204 quality: true while the signal is good *)
  PT205_Q : BOOL;  (* PT205 quality: true while the signal is good *)
  PT206_Q : BOOL;  (* PT206 quality: true while the signal is good *)
  P203_CUR_Q : BOOL;  (* P203_CUR quality: true while the signal is good *)
  P203_VIB_VEL_Q : BOOL;  (* P203_VIB_VEL quality: true while the signal is good *)
  P203_VIB_HF_Q : BOOL;  (* P203_VIB_HF quality: true while the signal is good *)
  P203_TBRG_Q : BOOL;  (* P203_TBRG quality: true while the signal is good *)
  B204_CUR_Q : BOOL;  (* B204_CUR quality: true while the signal is good *)
  B204_VIB_VEL_Q : BOOL;  (* B204_VIB_VEL quality: true while the signal is good *)
  B204_VIB_HF_Q : BOOL;  (* B204_VIB_HF quality: true while the signal is good *)
  B204_TBRG_Q : BOOL;  (* B204_TBRG quality: true while the signal is good *)
  (* discrete feedbacks and switches (§6.3), written by ww.plant *)
  ZSC210A : BOOL;  (* XV-210A (influent) closed limit *)
  ZSC211A : BOOL;  (* XV-211A (outlet) closed limit *)
  ZSC212A : BOOL;  (* XV-212A (backwash water) closed limit *)
  ZSC213A : BOOL;  (* XV-213A (air) closed limit *)
  ZSC214A : BOOL;  (* XV-214A (washwater drain) closed limit *)
  ZSC215A : BOOL;  (* XV-215A (filter-to-waste) closed limit *)
  ZSC210B : BOOL;  (* XV-210B (influent) closed limit *)
  ZSC211B : BOOL;  (* XV-211B (outlet) closed limit *)
  ZSC212B : BOOL;  (* XV-212B (backwash water) closed limit *)
  ZSC213B : BOOL;  (* XV-213B (air) closed limit *)
  ZSC214B : BOOL;  (* XV-214B (washwater drain) closed limit *)
  ZSC215B : BOOL;  (* XV-215B (filter-to-waste) closed limit *)
  P203_RUNNING : BOOL;  (* Backwash pump contactor auxiliary *)
  B204_RUNNING : BOOL;  (* Blower contactor auxiliary *)
  LSLL301_HW : BOOL;  (* Clear-well low-low, hardwired copy to PLC-02 (protects P-203) *)
  (* HMI inputs (§6.5), written by tests and the operator *)
  RESET : BOOL;  (* Reset latched faults and trips *)
  BW_FORCE_A : BOOL;  (* A rising edge requests a wash of F-201A *)
  BW_FORCE_B : BOOL;  (* A rising edge requests a wash of F-201B *)
  P203_MAINT : BOOL;  (* P-203 locked out for maintenance; the falling edge means done *)
  B204_MAINT : BOOL;  (* B-204 locked out for maintenance; the falling edge means done *)
  HS_F201A_OOS : BOOL;  (* F-201A out of service by its local hand switch (step 11, §7.3) *)
  HS_F201B_OOS : BOOL;  (* F-201B out of service by its local hand switch (step 11, §7.3) *)
  (* start-state inputs (§5.5, §7.6), read on the first scan only; a negative value (the declared -1) = the compiled default *)
  INIT_BW_RUN_H_A : REAL := -1.0;  (* F-201A in-service hours since its last wash (negative = the default 5.7), h *)
  INIT_BW_RUN_H_B : REAL := -1.0;  (* F-201B in-service hours since its last wash (negative = the default 14.9), h *)
  INIT_BW_SINCE_H : REAL := -1.0;  (* Hours since either filter's last wash (negative = the default 5.7), h *)
  (* tuning inputs (§6.5), with their defaults *)
  RUN_MAX_H : REAL := 72.0;  (* Run-time backwash trigger, h *)
  BW_GAP_H : REAL := 2.0;  (* Minimum time between washes of either filter (waived when urgent), h *)
  BW_OWN_GAP_H : REAL := 4.0;  (* Minimum time between washes of the same filter, h *)
  BW_HELD_H : REAL := 4.0;  (* A request held in steps 1-2 longer than this raises ALM_BW_HELD, h *)
  AIR_S : REAL := 180.0;  (* Air scour time, s *)
  BW_WATER_S : REAL := 600.0;  (* Water wash time, s *)
  FTW_MIN_S : REAL := 600.0;  (* Minimum filter-to-waste time, s *)
  FTW_MAX_S : REAL := 1800.0;  (* Maximum filter-to-waste time, s *)
  LINK_STALE_S : REAL := 1.0;  (* A link is stale after this long without a fresh heartbeat, s *)
  (* link inputs (§8.2), written by the ww.link parts *)
  RX01_HB : REAL;  (* From TX_HB_L12: Heartbeat *)
  RX01_FT101 : REAL;  (* From TX_FT101: Intake flow; confirms the flow limit before a wash *)
  RX03_HB : REAL;  (* From PLC03::TX_HB_L23: Heartbeat *)
  RX03_BW_PERMIT : BOOL;  (* From PLC03::TX_BW_PERMIT: Normal backwash permit (§3.6) *)
  RX03_BW_PERMIT_URGENT : BOOL;  (* From PLC03::TX_BW_PERMIT_URGENT: Urgent backwash permit (§3.6) *)
END_VAR
VAR_OUTPUT
  (* digital commands (§6.4), read by ww.plant *)
  XV210A_OPEN : BOOL;  (* XV-210A (influent) solenoid *)
  XV211A_OPEN : BOOL;  (* XV-211A (outlet) solenoid *)
  XV212A_OPEN : BOOL;  (* XV-212A (backwash water) solenoid *)
  XV213A_OPEN : BOOL;  (* XV-213A (air) solenoid *)
  XV214A_OPEN : BOOL;  (* XV-214A (washwater drain) solenoid *)
  XV215A_OPEN : BOOL;  (* XV-215A (filter-to-waste) solenoid *)
  XV210B_OPEN : BOOL;  (* XV-210B (influent) solenoid *)
  XV211B_OPEN : BOOL;  (* XV-211B (outlet) solenoid *)
  XV212B_OPEN : BOOL;  (* XV-212B (backwash water) solenoid *)
  XV213B_OPEN : BOOL;  (* XV-213B (air) solenoid *)
  XV214B_OPEN : BOOL;  (* XV-214B (washwater drain) solenoid *)
  XV215B_OPEN : BOOL;  (* XV-215B (filter-to-waste) solenoid *)
  P203_RUN : BOOL;  (* Backwash pump contactor *)
  B204_RUN : BOOL;  (* Blower contactor *)
  (* status outputs (§6.5), not alarms *)
  BW_ACTIVE : BOOL;  (* A filter is in wash steps 2-9 *)
  BW_STEP_A : INT;  (* F-201A backwash step (0-11) *)
  BW_STEP_B : INT;  (* F-201B backwash step (0-11) *)
  BW_REQ_A : BOOL;  (* F-201A wash requested *)
  BW_REQ_B : BOOL;  (* F-201B wash requested *)
  FILTER_LIMITING : BOOL;  (* The filter level limiter cuts BASE by more than 1 % *)
  P203_CM_HOLD : BOOL;  (* P-203 condition hold *)
  B204_CM_HOLD : BOOL;  (* B-204 condition hold *)
  ALM_ANY : BOOL;  (* OR of every ALM_ output of PLC02 *)
  (* link outputs (§8.2), read by the ww.link parts *)
  TX_HB_L12 : INT;  (* Heartbeat on link12: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_FLOW_LIMIT : REAL;  (* Maximum intake flow the filters accept (§7.3 limiter) (on link12) *)
  TX_BW_ACTIVE_L12 : BOOL;  (* A filter is in wash steps 2-9; P-101's planned rotation waits (on link12) *)
  TX_HB_L23 : INT;  (* Heartbeat on link23: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_BW_REQ : BOOL;  (* A wash waits for the permit (HMI and dataset) (on link23) *)
  TX_BW_ACTIVE_L23 : BOOL;  (* A filter is in steps 2-9; P-501's planned rotation waits (on link23) *)
  (* alarms (§7.8) *)
  ALM_LT201A_FAULT : BOOL;  (* LT201A_Q false, or more than 2 % outside the span *)
  ALM_LT201B_FAULT : BOOL;  (* LT201B_Q false, or more than 2 % outside the span *)
  ALM_DPT202A_FAULT : BOOL;  (* DPT202A_Q false, or more than 2 % outside the span *)
  ALM_DPT202B_FAULT : BOOL;  (* DPT202B_Q false, or more than 2 % outside the span *)
  ALM_AIT203A_FAULT : BOOL;  (* AIT203A_Q false, or more than 2 % outside the span *)
  ALM_AIT203B_FAULT : BOOL;  (* AIT203B_Q false, or more than 2 % outside the span *)
  ALM_FT204_FAULT : BOOL;  (* FT204_Q false, or more than 2 % outside the span *)
  ALM_PT205_FAULT : BOOL;  (* PT205_Q false, or more than 2 % outside the span *)
  ALM_PT206_FAULT : BOOL;  (* PT206_Q false, or more than 2 % outside the span *)
  ALM_P203_CM_FAULT : BOOL;  (* Any of P203_CUR, P203_VIB_VEL, P203_VIB_HF, P203_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_P203_VIB_HI : BOOL;  (* P203_VIB_VEL > 5.1 mm/s while running, after the 30 s start inhibit *)
  ALM_P203_HF_HI : BOOL;  (* P203_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_P203_TBRG_HI : BOOL;  (* P203_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_B204_CM_FAULT : BOOL;  (* Any of B204_CUR, B204_VIB_VEL, B204_VIB_HF, B204_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_B204_VIB_HI : BOOL;  (* B204_VIB_VEL > 2.8 mm/s while running, after the 30 s start inhibit *)
  ALM_B204_HF_HI : BOOL;  (* B204_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_B204_TBRG_HI : BOOL;  (* B204_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_P203_TRIP : BOOL;  (* command/feedback discrepancy 5 s; P203_VIB_VEL > 8.5 mm/s for 10 s; P203_TBRG >= 95 °C for 10 s *)
  ALM_B204_TRIP : BOOL;  (* command/feedback discrepancy 5 s; B204_VIB_VEL > 4.5 mm/s for 10 s; B204_TBRG >= 95 °C for 10 s *)
  ALM_LINK12 : BOOL;  (* Link 12 stale (§8.3) *)
  ALM_LINK23 : BOOL;  (* Link 23 stale (§8.3) *)
  ALM_DPT202A_HI : BOOL;  (* DPT202A over the 0.19 bar trigger while the request is held (steps 1-2) *)
  ALM_LT201A_HH : BOOL;  (* LT201A > 91 % (+7.42) *)
  ALM_AIT203A_HI : BOOL;  (* AIT203A > 0.5 NTU, in service (step 0 or 1) *)
  ALM_DPT202B_HI : BOOL;  (* DPT202B over the 0.19 bar trigger while the request is held (steps 1-2) *)
  ALM_LT201B_HH : BOOL;  (* LT201B > 91 % (+7.42) *)
  ALM_AIT203B_HI : BOOL;  (* AIT203B > 0.5 NTU, in service (step 0 or 1) *)
  ALM_XV210A_FAIL : BOOL;  (* XV-210A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV211A_FAIL : BOOL;  (* XV-211A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV212A_FAIL : BOOL;  (* XV-212A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV213A_FAIL : BOOL;  (* XV-213A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV214A_FAIL : BOOL;  (* XV-214A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV215A_FAIL : BOOL;  (* XV-215A: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV210B_FAIL : BOOL;  (* XV-210B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV211B_FAIL : BOOL;  (* XV-211B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV212B_FAIL : BOOL;  (* XV-212B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV213B_FAIL : BOOL;  (* XV-213B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV214B_FAIL : BOOL;  (* XV-214B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_XV215B_FAIL : BOOL;  (* XV-215B: commanded open with ZSC still made, or commanded shut with ZSC not made *)
  ALM_F201A_DRAIN : BOOL;  (* Step 3 not done in 480 s *)
  ALM_F201B_DRAIN : BOOL;  (* Step 3 not done in 480 s *)
  ALM_BW_FLOW_LO : BOOL;  (* FT204 < 70 m3/h, from 45 s after the XV212 command *)
  ALM_B204_INLET_LO : BOOL;  (* PT206 < -35 mbar while running, after the start inhibit *)
  ALM_FILTERS_OUT : BOOL;  (* BASE = 0 *)
  ALM_BW_HELD : BOOL;  (* A request held in steps 1-2 longer than BW_HELD_H *)
  ALM_BW_ABORT_A : BOOL;  (* F-201A in step 10 *)
  ALM_BW_ABORT_B : BOOL;  (* F-201B in step 10 *)
END_VAR
VAR CONSTANT
  (* §7.6 compiled start values, used when the matching INIT_ input is negative: the deposit-equivalent hours at
     4.8 m/h and 5 NTU of the start deposits 0.25 and 0.65 *)
  RUN_H_A_DEFAULT : REAL := 5.7;
  RUN_H_B_DEFAULT : REAL := 14.9;
  SINCE_H_DEFAULT : REAL := 5.7;
  S_PER_H : LREAL := 3600.0;

  (* transmitter spans (§6.2) *)
  FT204_SPAN : REAL := 150.0;          (* m3/h *)
  PT205_SPAN : REAL := 1.0;            (* bar g *)
  PT206_LO : REAL := -100.0;           (* mbar g *)
  PT206_HI : REAL := 20.0;
  P203_CUR_SPAN : REAL := 15.0;        (* A *)
  B204_CUR_SPAN : REAL := 30.0;        (* A *)
  VIB_SPAN : REAL := 20.0;             (* mm/s *)
  HF_SPAN : REAL := 5.0;               (* g *)
  TBRG_SPAN : REAL := 150.0;           (* °C *)

  (* condition limits (§7.7). The wash-only machines run 3-10 min, so their delays are 10 s (R15). *)
  P203_VEL_HI : REAL := 5.1;           (* ISO 10816-7 category II, zone B/C *)
  P203_VEL_TRIP : REAL := 8.5;         (* zone C/D *)
  B204_VEL_HI : REAL := 2.8;           (* ISO 10816-3 group 2, rigid, zone B/C *)
  B204_VEL_TRIP : REAL := 4.5;
  WASH_MACHINE_DELAY_S : REAL := 10.0;
  HF_HI : REAL := 1.0;
  TBRG_HI : REAL := 85.0;
  TBRG_TRIP : REAL := 95.0;

  (* the filter limiter (§7.3, R2, C6): the limit is cut from 88 % and is 0 at 92 % (+7.46), short of the +7.5 overflow *)
  BASE_BOTH : REAL := 60.0;            (* m3/h: both filters accepting water *)
  BASE_ONE : REAL := 36.0;             (* m3/h: one filter, the N-1 rate of 7.2 m/h *)
  LIMITER_TOP : REAL := 92.0;
  LIMITER_BAND : REAL := 4.0;
  LIMITING_FRACTION : REAL := 0.99;    (* FILTER_LIMITING: the limiter cuts BASE by more than 1 % *)
  FLOW_CONFIRMED : REAL := 38.0;       (* m3/h: the intake is at or under the 36 m3/h limit *)

  (* blower inlet (§7.8) *)
  PT206_LO_ALM : REAL := -35.0;        (* mbar: the inlet filter-silencer is loading (§5.1) *)
  PT206_LO_DB : REAL := 5.0;
  PT206_LO_DELAY : TIME := T#10s;
  START_INHIBIT : TIME := T#30s;
END_VAR
VAR
  Clock : SCAN_CLOCK;
  RunInitA : REAL;
  RunInitB : REAL;
  SinceEitherS : LREAL;

  Hb : HEARTBEAT_TX;
  Link12 : LINK_RX;
  Link23 : LINK_RX;
  RxFt101 : LINK_REAL;
  RxPermit : LINK_BOOL;
  RxUrgent : LINK_BOOL;

  Ft204Sig : SIGNAL_FAULT;
  Pt205Sig : SIGNAL_FAULT;
  Pt206Sig : SIGNAL_FAULT;

  P203 : MOTOR_MON;
  B204 : MOTOR_MON;
  MachinesOk : BOOL;

  PermA : BOOL;
  PermB : BOOL;
  GoA : BOOL;
  GoB : BOOL;
  FilterA : FILTER_SEQ;
  FilterB : FILTER_SEQ;

  OutA : BOOL;
  OutB : BOOL;
  Base : REAL;
  LtMax : REAL;
  Seen : BOOL;
  Factor : REAL;

  B204Settled : TON;
  Pt206Lo : ALARM_LIMIT;
END_VAR

(* ===== 1. clock and start state ===== *)
Clock();
IF Clock.FIRST THEN
  RunInitA := INIT_OR(INIT_BW_RUN_H_A, RUN_H_A_DEFAULT);
  RunInitB := INIT_OR(INIT_BW_RUN_H_B, RUN_H_B_DEFAULT);
  SinceEitherS := INIT_OR(INIT_BW_SINCE_H, SINCE_H_DEFAULT) * S_PER_H;
END_IF;
SinceEitherS := SinceEitherS + Clock.DT;

(* ===== 2. links 12 and 23: one heartbeat per link out (§8.1), freshness in (§8.3) ===== *)
Hb();
TX_HB_L12 := Hb.HB;
TX_HB_L23 := Hb.HB;
Link12(HB := RX01_HB, STALE_S := LINK_STALE_S);
Link23(HB := RX03_HB, STALE_S := LINK_STALE_S);
ALM_LINK12 := Link12.ALM;
ALM_LINK23 := Link23.ALM;
(* stale: not used; the flow confirmation becomes 180 s in step 2 instead (FILTER_SEQ) *)
RxFt101(IN := RX01_FT101, FRESH := Link12.FRESH, HEALTHY := Link12.HEALTHY,
        INIT := 0.0, FALLBACK := 0.0, HOLD_S := 0.0);
(* stale: false, so no new wash starts; a wash already past step 3 completes, and LSLL301_HW protects P-203 *)
RxPermit(IN := RX03_BW_PERMIT, FRESH := Link23.FRESH, HEALTHY := Link23.HEALTHY,
         INIT := FALSE, FALLBACK := FALSE, HOLD_LAST := FALSE);
RxUrgent(IN := RX03_BW_PERMIT_URGENT, FRESH := Link23.FRESH, HEALTHY := Link23.HEALTHY,
         INIT := FALSE, FALLBACK := FALSE, HOLD_LAST := FALSE);

(* ===== 3. signal faults ===== *)
Ft204Sig(PV := FT204, GOOD := FT204_Q, LO := 0.0, HI := FT204_SPAN, INHIBIT := FALSE, RESET := RESET);
Pt205Sig(PV := PT205, GOOD := PT205_Q, LO := 0.0, HI := PT205_SPAN, INHIBIT := FALSE, RESET := RESET);
Pt206Sig(PV := PT206, GOOD := PT206_Q, LO := PT206_LO, HI := PT206_HI, INHIBIT := FALSE, RESET := RESET);
ALM_FT204_FAULT := Ft204Sig.FAULT;
ALM_PT205_FAULT := Pt205Sig.FAULT;
ALM_PT206_FAULT := Pt206Sig.FAULT;

(* ===== 4. machine monitors: DOL motors, so the current's range test is inhibited 5 s after each start (R3) ===== *)
P203(RUN_CMD := P203_RUN, RUNNING := P203_RUNNING, FLT := FALSE, MAINT := P203_MAINT, RESET := RESET,
     EXT_TRIP := FALSE, DOL := TRUE, RAMP_DOWN_S := 0.0,
     HAS_CUR := TRUE, CUR := P203_CUR, CUR_Q := P203_CUR_Q, CUR_SPAN := P203_CUR_SPAN,
     HAS_VEL := TRUE, VEL := P203_VIB_VEL, VEL_Q := P203_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
     VEL_HI := P203_VEL_HI, VEL_DELAY_S := WASH_MACHINE_DELAY_S, VEL_TRIP := P203_VEL_TRIP,
     HAS_HF := TRUE, HF := P203_VIB_HF, HF_Q := P203_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := WASH_MACHINE_DELAY_S,
     HAS_TBRG := TRUE, TBRG := P203_TBRG, TBRG_Q := P203_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
     TBRG_HI := TBRG_HI, TBRG_DELAY_S := WASH_MACHINE_DELAY_S, TBRG_TRIP := TBRG_TRIP,
     HAS_GMF := FALSE, DT := Clock.DT);
B204(RUN_CMD := B204_RUN, RUNNING := B204_RUNNING, FLT := FALSE, MAINT := B204_MAINT, RESET := RESET,
     EXT_TRIP := FALSE, DOL := TRUE, RAMP_DOWN_S := 0.0,
     HAS_CUR := TRUE, CUR := B204_CUR, CUR_Q := B204_CUR_Q, CUR_SPAN := B204_CUR_SPAN,
     HAS_VEL := TRUE, VEL := B204_VIB_VEL, VEL_Q := B204_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
     VEL_HI := B204_VEL_HI, VEL_DELAY_S := WASH_MACHINE_DELAY_S, VEL_TRIP := B204_VEL_TRIP,
     HAS_HF := TRUE, HF := B204_VIB_HF, HF_Q := B204_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := WASH_MACHINE_DELAY_S,
     HAS_TBRG := TRUE, TBRG := B204_TBRG, TBRG_Q := B204_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
     TBRG_HI := TBRG_HI, TBRG_DELAY_S := WASH_MACHINE_DELAY_S, TBRG_TRIP := TBRG_TRIP,
     HAS_GMF := FALSE, DT := Clock.DT);
ALM_P203_TRIP := P203.TRIP;
ALM_P203_CM_FAULT := P203.CM_FAULT;
ALM_P203_VIB_HI := P203.VIB_HI;
ALM_P203_HF_HI := P203.HF_HI_ALM;
ALM_P203_TBRG_HI := P203.TBRG_HI_ALM;
ALM_B204_TRIP := B204.TRIP;
ALM_B204_CM_FAULT := B204.CM_FAULT;
ALM_B204_VIB_HI := B204.VIB_HI;
ALM_B204_HF_HI := B204.HF_HI_ALM;
ALM_B204_TBRG_HI := B204.TBRG_HI_ALM;
P203_CM_HOLD := P203.CM_HOLD;
B204_CM_HOLD := B204.CM_HOLD;

(* ===== 5. start permissive (§7.3), on each filter's state as it stood at the end of the last scan =====
   The other filter in service; 2 h since either filter's last wash (waived when urgent: the gap only lets the
   clear-well recover, which the permit already covers); 4 h since this filter's last wash; the normal permit, or the
   urgent one for a filter at 88 %; no valve fault on the filter; P-203 and B-204 not tripped, not locked out and not
   held by a condition trip; LSLL301_HW clear. A wash-only machine with a condition alarm still runs: it has no
   standby, and it runs on to its trip as a duty pump does. When both filters may go, the one with the higher DPT goes
   first, and only one leaves step 1 on any scan. *)
MachinesOk := P203.AVAILABLE AND NOT P203.COND_TRIPPED AND B204.AVAILABLE AND NOT B204.COND_TRIPPED
              AND NOT LSLL301_HW;
PermA := (FilterB.STEP <= 1)
         AND (SinceEitherS >= BW_GAP_H * S_PER_H OR FilterA.URGENT)
         AND FilterA.OWN_SINCE_H >= BW_OWN_GAP_H
         AND (RxPermit.OUT OR (FilterA.URGENT AND RxUrgent.OUT))
         AND MachinesOk AND NOT FilterA.VALVE_FAULT;
PermB := (FilterA.STEP <= 1)
         AND (SinceEitherS >= BW_GAP_H * S_PER_H OR FilterB.URGENT)
         AND FilterB.OWN_SINCE_H >= BW_OWN_GAP_H
         AND (RxPermit.OUT OR (FilterB.URGENT AND RxUrgent.OUT))
         AND MachinesOk AND NOT FilterB.VALVE_FAULT;
GoA := PermA AND FilterA.STEP = 1
       AND NOT (PermB AND FilterB.STEP = 1 AND FilterB.DPT_VALUE > FilterA.DPT_VALUE);
GoB := PermB AND FilterB.STEP = 1
       AND NOT (PermA AND FilterA.STEP = 1 AND FilterA.DPT_VALUE >= FilterB.DPT_VALUE);

(* ===== 6. the filters ===== *)
FilterA(LT := LT201A, LT_Q := LT201A_Q, DPT := DPT202A, DPT_Q := DPT202A_Q, AIT := AIT203A, AIT_Q := AIT203A_Q,
        AIT_OTHER := FilterB.AIT_VALUE, AIT_OTHER_OK := FilterB.AIT_OK AND FilterB.STEP <= 1,
        ZSC210 := ZSC210A, ZSC211 := ZSC211A, ZSC212 := ZSC212A, ZSC213 := ZSC213A, ZSC214 := ZSC214A, ZSC215 := ZSC215A,
        FORCE := BW_FORCE_A, HS_OOS := HS_F201A_OOS, GO := GoA, PERM := PermA,
        FT101_LOW := RxFt101.OUT <= FLOW_CONFIRMED, LINK12_OK := Link12.HEALTHY,
        P203_RUNNING := P203_RUNNING, B204_RUNNING := B204_RUNNING, P203_TRIP := P203.TRIP, B204_TRIP := B204.TRIP,
        LSLL_HW := LSLL301_HW, FT204 := FT204, FT204_OK := Ft204Sig.OK, RESET := RESET,
        RUN_MAX_H := RUN_MAX_H, BW_HELD_H := BW_HELD_H, AIR_S := AIR_S, BW_WATER_S := BW_WATER_S,
        FTW_MIN_S := FTW_MIN_S, FTW_MAX_S := FTW_MAX_S, INIT_RUN_H := RunInitA, DT := Clock.DT);
FilterB(LT := LT201B, LT_Q := LT201B_Q, DPT := DPT202B, DPT_Q := DPT202B_Q, AIT := AIT203B, AIT_Q := AIT203B_Q,
        AIT_OTHER := FilterA.AIT_VALUE, AIT_OTHER_OK := FilterA.AIT_OK AND FilterA.STEP <= 1,
        ZSC210 := ZSC210B, ZSC211 := ZSC211B, ZSC212 := ZSC212B, ZSC213 := ZSC213B, ZSC214 := ZSC214B, ZSC215 := ZSC215B,
        FORCE := BW_FORCE_B, HS_OOS := HS_F201B_OOS, GO := GoB, PERM := PermB,
        FT101_LOW := RxFt101.OUT <= FLOW_CONFIRMED, LINK12_OK := Link12.HEALTHY,
        P203_RUNNING := P203_RUNNING, B204_RUNNING := B204_RUNNING, P203_TRIP := P203.TRIP, B204_TRIP := B204.TRIP,
        LSLL_HW := LSLL301_HW, FT204 := FT204, FT204_OK := Ft204Sig.OK, RESET := RESET,
        RUN_MAX_H := RUN_MAX_H, BW_HELD_H := BW_HELD_H, AIR_S := AIR_S, BW_WATER_S := BW_WATER_S,
        FTW_MIN_S := FTW_MIN_S, FTW_MAX_S := FTW_MAX_S, INIT_RUN_H := RunInitB, DT := Clock.DT);
IF FilterA.WASH_DONE OR FilterB.WASH_DONE THEN
  SinceEitherS := 0.0;
END_IF;
XV210A_OPEN := FilterA.XV210;
XV211A_OPEN := FilterA.XV211;
XV212A_OPEN := FilterA.XV212;
XV213A_OPEN := FilterA.XV213;
XV214A_OPEN := FilterA.XV214;
XV215A_OPEN := FilterA.XV215;
XV210B_OPEN := FilterB.XV210;
XV211B_OPEN := FilterB.XV211;
XV212B_OPEN := FilterB.XV212;
XV213B_OPEN := FilterB.XV213;
XV214B_OPEN := FilterB.XV214;
XV215B_OPEN := FilterB.XV215;
BW_STEP_A := FilterA.STEP;
BW_STEP_B := FilterB.STEP;
BW_REQ_A := FilterA.REQ;
BW_REQ_B := FilterB.REQ;

(* ===== 7. shared machines: P-203 never runs on a clear-well at its low-low (the hardwired switch, independent of
   PLC-03 and link 23); neither runs tripped or locked out ===== *)
P203_RUN := (FilterA.P203_CMD OR FilterB.P203_CMD) AND NOT LSLL301_HW AND P203.AVAILABLE;
B204_RUN := (FilterA.B204_CMD OR FilterB.B204_CMD) AND B204.AVAILABLE;

(* ===== 8. filter limiter (§7.3) =====
   BASE: 60 with both filters accepting water; 36 with one in steps 2-7, 10 or 11; 0 with both inlets shut (steps
   3-7, 10, 11), which stops the intake. LT_max: the highest good level of the filters taking water (steps 0, 1, 2,
   8, 9). *)
OutA := (FilterA.STEP >= 3 AND FilterA.STEP <= 7) OR FilterA.STEP >= 10;
OutB := (FilterB.STEP >= 3 AND FilterB.STEP <= 7) OR FilterB.STEP >= 10;
IF OutA AND OutB THEN
  Base := 0.0;
ELSIF (FilterA.STEP >= 2 AND FilterA.STEP <= 7) OR FilterA.STEP >= 10
      OR (FilterB.STEP >= 2 AND FilterB.STEP <= 7) OR FilterB.STEP >= 10 THEN
  Base := BASE_ONE;
ELSE
  Base := BASE_BOTH;
END_IF;
LtMax := 0.0;
Seen := FALSE;
IF FilterA.LT_OK AND (FilterA.STEP <= 2 OR FilterA.STEP = 8 OR FilterA.STEP = 9) THEN
  LtMax := FilterA.LT_VALUE;
  Seen := TRUE;
END_IF;
IF FilterB.LT_OK AND (FilterB.STEP <= 2 OR FilterB.STEP = 8 OR FilterB.STEP = 9) THEN
  IF NOT Seen OR FilterB.LT_VALUE > LtMax THEN
    LtMax := FilterB.LT_VALUE;
  END_IF;
  Seen := TRUE;
END_IF;
IF Seen THEN
  Factor := LIMIT(0.0, (LIMITER_TOP - LtMax) / LIMITER_BAND, 1.0);
ELSE
  Factor := 1.0;
END_IF;
TX_FLOW_LIMIT := Base * Factor;
FILTER_LIMITING := Base > 0.0 AND Factor < LIMITING_FRACTION;
ALM_FILTERS_OUT := Base <= 0.0;

(* ===== 9. alarms (§7.8), TX outputs and ALM_ANY ===== *)
B204Settled(IN := B204_RUNNING, PT := START_INHIBIT);
Pt206Lo(PV := PT206, LIMIT := PT206_LO_ALM, DEADBAND := PT206_LO_DB, HIGH := FALSE,
        ENABLE := B204Settled.Q AND Pt206Sig.OK, DELAY := PT206_LO_DELAY, CLR_DELAY := T#0s);
ALM_B204_INLET_LO := Pt206Lo.Q;
ALM_LT201A_FAULT := FilterA.ALM_LT_FAULT;
ALM_LT201B_FAULT := FilterB.ALM_LT_FAULT;
ALM_DPT202A_FAULT := FilterA.ALM_DPT_FAULT;
ALM_DPT202B_FAULT := FilterB.ALM_DPT_FAULT;
ALM_AIT203A_FAULT := FilterA.ALM_AIT_FAULT;
ALM_AIT203B_FAULT := FilterB.ALM_AIT_FAULT;
ALM_DPT202A_HI := FilterA.ALM_DPT_HI;
ALM_DPT202B_HI := FilterB.ALM_DPT_HI;
ALM_LT201A_HH := FilterA.ALM_LT_HH;
ALM_LT201B_HH := FilterB.ALM_LT_HH;
ALM_AIT203A_HI := FilterA.ALM_AIT_HI;
ALM_AIT203B_HI := FilterB.ALM_AIT_HI;
ALM_XV210A_FAIL := FilterA.ALM_XV210;
ALM_XV211A_FAIL := FilterA.ALM_XV211;
ALM_XV212A_FAIL := FilterA.ALM_XV212;
ALM_XV213A_FAIL := FilterA.ALM_XV213;
ALM_XV214A_FAIL := FilterA.ALM_XV214;
ALM_XV215A_FAIL := FilterA.ALM_XV215;
ALM_XV210B_FAIL := FilterB.ALM_XV210;
ALM_XV211B_FAIL := FilterB.ALM_XV211;
ALM_XV212B_FAIL := FilterB.ALM_XV212;
ALM_XV213B_FAIL := FilterB.ALM_XV213;
ALM_XV214B_FAIL := FilterB.ALM_XV214;
ALM_XV215B_FAIL := FilterB.ALM_XV215;
ALM_F201A_DRAIN := FilterA.ALM_DRAIN;
ALM_F201B_DRAIN := FilterB.ALM_DRAIN;
ALM_BW_FLOW_LO := FilterA.ALM_FLOW_LO OR FilterB.ALM_FLOW_LO;
ALM_BW_HELD := FilterA.HELD OR FilterB.HELD;
ALM_BW_ABORT_A := FilterA.ALM_ABORT;
ALM_BW_ABORT_B := FilterB.ALM_ABORT;

BW_ACTIVE := (FilterA.STEP >= 2 AND FilterA.STEP <= 9) OR (FilterB.STEP >= 2 AND FilterB.STEP <= 9);
TX_BW_ACTIVE_L12 := BW_ACTIVE;
TX_BW_ACTIVE_L23 := BW_ACTIVE;
TX_BW_REQ := FilterA.STEP = 1 OR FilterA.STEP = 2 OR FilterB.STEP = 1 OR FilterB.STEP = 2;

ALM_ANY := ALM_LT201A_FAULT OR ALM_LT201B_FAULT OR ALM_DPT202A_FAULT OR ALM_DPT202B_FAULT
  OR ALM_AIT203A_FAULT OR ALM_AIT203B_FAULT OR ALM_FT204_FAULT OR ALM_PT205_FAULT
  OR ALM_PT206_FAULT OR ALM_P203_CM_FAULT OR ALM_P203_VIB_HI OR ALM_P203_HF_HI
  OR ALM_P203_TBRG_HI OR ALM_B204_CM_FAULT OR ALM_B204_VIB_HI OR ALM_B204_HF_HI
  OR ALM_B204_TBRG_HI OR ALM_P203_TRIP OR ALM_B204_TRIP OR ALM_LINK12
  OR ALM_LINK23 OR ALM_DPT202A_HI OR ALM_LT201A_HH OR ALM_AIT203A_HI
  OR ALM_DPT202B_HI OR ALM_LT201B_HH OR ALM_AIT203B_HI OR ALM_XV210A_FAIL
  OR ALM_XV211A_FAIL OR ALM_XV212A_FAIL OR ALM_XV213A_FAIL OR ALM_XV214A_FAIL
  OR ALM_XV215A_FAIL OR ALM_XV210B_FAIL OR ALM_XV211B_FAIL OR ALM_XV212B_FAIL
  OR ALM_XV213B_FAIL OR ALM_XV214B_FAIL OR ALM_XV215B_FAIL OR ALM_F201A_DRAIN
  OR ALM_F201B_DRAIN OR ALM_BW_FLOW_LO OR ALM_B204_INLET_LO OR ALM_FILTERS_OUT
  OR ALM_BW_HELD OR ALM_BW_ABORT_A OR ALM_BW_ABORT_B;
END_PROGRAM
