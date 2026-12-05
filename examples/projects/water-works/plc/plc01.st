(* WTP-3 water treatment works, PLC-01: intake, coagulation and flocculation (docs/wtp3/contract.md §7.2).

   PLC-01's code is top-level code, the default controller's instance Main on task T01 (K1), so its tags carry no
   controller name. Its declarations are the tag table's (examples/projects/water-works/wwTags.json, the gate
   src/core/wwTags.test.ts): a command is a VAR_OUTPUT and a transmitter a VAR_INPUT (K5).

   SCAFFOLD STUB (W0). It drives the heartbeat, the §8.2 initial link values and the §7.6 start state: P-101A duty at
   its INIT_ speed, P-101B standby, M-103 and P-102 running. It watches links 12 and 13. The control of §7.2 replaces
   everything below the declarations (W2). *)

VAR_INPUT
  (* analog transmitters (contract §6.2), written by ww.plant *)
  LT101 : REAL;  (* T-101 level (0-3.0 m), % *)
  FT101 : REAL;  (* Intake flow (magmeter, reads low in two-phase flow), m3/h *)
  PT101 : REAL;  (* Intake discharge header pressure, bar g *)
  AIT101 : REAL;  (* Raw turbidity, NTU *)
  TT101 : REAL;  (* Raw water temperature, °C *)
  FT102 : REAL;  (* Coagulant dosing flow, L/h *)
  LT102 : REAL;  (* T-102 coagulant level, % *)
  P101A_CUR : REAL;  (* P-101A motor current, A *)
  P101B_CUR : REAL;  (* P-101B motor current, A *)
  P101A_VIB_VEL : REAL;  (* P101A vibration velocity, 10-1000 Hz RMS, mm/s *)
  P101A_VIB_HF : REAL;  (* P101A HF acceleration, 0.5-10 kHz RMS, g *)
  P101A_TBRG : REAL;  (* P101A DE bearing housing temperature (PT100 via transmitter), °C *)
  P101B_VIB_VEL : REAL;  (* P101B vibration velocity, 10-1000 Hz RMS, mm/s *)
  P101B_VIB_HF : REAL;  (* P101B HF acceleration, 0.5-10 kHz RMS, g *)
  P101B_TBRG : REAL;  (* P101B DE bearing housing temperature (PT100 via transmitter), °C *)
  M103_CUR : REAL;  (* Flocculator motor current, A *)
  M103_VIB_VEL : REAL;  (* Flocculator gearbox vibration velocity, mm/s *)
  M103_VIB_GMF : REAL;  (* Flocculator gear-mesh band velocity (200-280 Hz), mm/s *)
  (* transmitter quality bits, true = good (§6.1), written by ww.plant *)
  LT101_Q : BOOL;  (* LT101 quality: true while the signal is good *)
  FT101_Q : BOOL;  (* FT101 quality: true while the signal is good *)
  PT101_Q : BOOL;  (* PT101 quality: true while the signal is good *)
  AIT101_Q : BOOL;  (* AIT101 quality: true while the signal is good *)
  TT101_Q : BOOL;  (* TT101 quality: true while the signal is good *)
  FT102_Q : BOOL;  (* FT102 quality: true while the signal is good *)
  LT102_Q : BOOL;  (* LT102 quality: true while the signal is good *)
  P101A_CUR_Q : BOOL;  (* P101A_CUR quality: true while the signal is good *)
  P101B_CUR_Q : BOOL;  (* P101B_CUR quality: true while the signal is good *)
  P101A_VIB_VEL_Q : BOOL;  (* P101A_VIB_VEL quality: true while the signal is good *)
  P101A_VIB_HF_Q : BOOL;  (* P101A_VIB_HF quality: true while the signal is good *)
  P101A_TBRG_Q : BOOL;  (* P101A_TBRG quality: true while the signal is good *)
  P101B_VIB_VEL_Q : BOOL;  (* P101B_VIB_VEL quality: true while the signal is good *)
  P101B_VIB_HF_Q : BOOL;  (* P101B_VIB_HF quality: true while the signal is good *)
  P101B_TBRG_Q : BOOL;  (* P101B_TBRG quality: true while the signal is good *)
  M103_CUR_Q : BOOL;  (* M103_CUR quality: true while the signal is good *)
  M103_VIB_VEL_Q : BOOL;  (* M103_VIB_VEL quality: true while the signal is good *)
  M103_VIB_GMF_Q : BOOL;  (* M103_VIB_GMF quality: true while the signal is good *)
  (* discrete feedbacks and switches (§6.3), written by ww.plant *)
  ZSO101 : BOOL;  (* XV-101 open limit *)
  LSHH101 : BOOL;  (* T-101 high-high switch (95 %) *)
  P101A_RUNNING : BOOL;  (* VFD-101A run relay *)
  P101B_RUNNING : BOOL;  (* VFD-101B run relay *)
  P101A_FLT : BOOL;  (* VFD-101A fault relay *)
  P101B_FLT : BOOL;  (* VFD-101B fault relay *)
  M103_FLT : BOOL;  (* VFD-103 fault *)
  P102_RUNNING : BOOL;  (* Coagulant pump running *)
  M103_RUNNING : BOOL;  (* VFD-103 run relay *)
  LSHH301_HW : BOOL;  (* Clear-well high-high, hardwired copy to PLC-01 (stops the intake without the network) *)
  (* HMI inputs (§6.5), written by tests and the operator *)
  RESET : BOOL;  (* Reset latched faults and trips *)
  P101A_MAINT : BOOL;  (* P-101A locked out for maintenance; the falling edge means done *)
  P101B_MAINT : BOOL;  (* P-101B locked out for maintenance; the falling edge means done *)
  M103_MAINT : BOOL;  (* M-103 locked out for maintenance; the falling edge means done *)
  P102_MAINT : BOOL;  (* P-102 locked out for maintenance; the falling edge means done *)
  (* start-state inputs (§5.5, §7.6), read on the first scan only; a negative value (the declared -1) = the compiled default *)
  INIT_FLOW_SP : REAL := -1.0;  (* Start value of the stored RX03_PROD_SP and FLOW_SP (negative = the default 32.2), m3/h *)
  INIT_P101_SPEED : REAL := -1.0;  (* Start value of the intake PI integrator (negative = the default 73.8), % *)
  INIT_ROT_H_P101 : REAL := -1.0;  (* Start running time of the P-101 duty since the last change (negative = the stagger of §7.1), h *)
  (* tuning inputs (§6.5), with their defaults *)
  ROTATE_H : REAL := 8.0;  (* Planned duty/standby rotation interval, h *)
  CHANGEOVER_S : REAL := 20.0;  (* Planned changeover handover time, s *)
  FLOC_SPEED_SP : REAL := 67.0;  (* Flocculator speed setpoint (tip 0.6 m/s), % *)
  LINK_STALE_S : REAL := 1.0;  (* A link is stale after this long without a fresh heartbeat, s *)
  (* link inputs (§8.2), written by the ww.link parts *)
  RX02_HB : REAL;  (* From PLC02::TX_HB_L12: Heartbeat *)
  RX02_FLOW_LIMIT : REAL;  (* From PLC02::TX_FLOW_LIMIT: Maximum intake flow the filters accept (§7.3 limiter) *)
  RX02_BW_ACTIVE : BOOL;  (* From PLC02::TX_BW_ACTIVE_L12: A filter is in wash steps 2-9; P-101's planned rotation waits *)
  RX03_HB : REAL;  (* From PLC03::TX_HB_L13: Heartbeat *)
  RX03_PROD_SP : REAL;  (* From PLC03::TX_PROD_SP: Production flow setpoint, m3/h *)
  RX03_LT301 : REAL;  (* From PLC03::TX_LT301: Clear-well level, for clearing HW_HIGH *)
  RX03_DISINF_FAIL : BOOL;  (* From PLC03::TX_DISINF_FAIL: Disinfection has failed: works stop *)
END_VAR
VAR_OUTPUT
  (* digital commands (§6.4), read by ww.plant *)
  XV101_OPEN : BOOL;  (* Raw inlet valve XV-101 open *)
  P101A_RUN : BOOL;  (* VFD-101A run *)
  P101B_RUN : BOOL;  (* VFD-101B run *)
  P102_RUN : BOOL;  (* Coagulant pump enable *)
  M103_RUN : BOOL;  (* VFD-103 run *)
  (* analog commands (§6.4), read by ww.plant *)
  P101A_SPEED_SP : REAL;  (* VFD-101A speed reference, % *)
  P101B_SPEED_SP : REAL;  (* VFD-101B speed reference, % *)
  P102_SPEED_SP : REAL;  (* Coagulant pump stroke rate, % *)
  M103_SPEED_SP : REAL;  (* VFD-103 speed reference, % *)
  (* status outputs (§6.5), not alarms *)
  P101_DUTY_IS_A : BOOL;  (* P-101A is the duty pump *)
  P101_ROTATING : BOOL;  (* A planned P-101 rotation is in progress (steps 1-4) *)
  WORKS_STOP : BOOL;  (* Works stop: coagulation failed, disinfection failed or the P-101 process no-flow *)
  FLOW_SP : REAL;  (* Intake flow setpoint, m3/h *)
  P101A_CM_HOLD : BOOL;  (* P-101A held out of planned rotation by a condition alarm or trip *)
  P101B_CM_HOLD : BOOL;  (* P-101B held out of planned rotation by a condition alarm or trip *)
  M103_CM_HOLD : BOOL;  (* M-103 condition hold *)
  ALM_ANY : BOOL;  (* OR of every ALM_ output of PLC01 *)
  (* link outputs (§8.2), read by the ww.link parts *)
  TX_HB_L12 : INT;  (* Heartbeat on link12: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_FT101 : REAL;  (* Intake flow; confirms the flow limit before a wash (on link12) *)
  TX_HB_L13 : INT;  (* Heartbeat on link13: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_FLOW_LIMIT : REAL;  (* PLC-01's effective limit (its fresh-or-fallback RX02_FLOW_LIMIT) (on link13) *)
  TX_INTAKE_RUN : BOOL;  (* An intake pump runs (on link13) *)
  (* alarms (§7.8) *)
  ALM_LT101_FAULT : BOOL;  (* LT101_Q false, or more than 2 % outside the span *)
  ALM_FT101_FAULT : BOOL;  (* FT101_Q false, or more than 2 % outside the span *)
  ALM_AIT101_FAULT : BOOL;  (* AIT101_Q false, or more than 2 % outside the span *)
  ALM_FT102_FAULT : BOOL;  (* FT102_Q false, or more than 2 % outside the span *)
  ALM_LT102_FAULT : BOOL;  (* LT102_Q false, or more than 2 % outside the span *)
  ALM_P101A_CM_FAULT : BOOL;  (* Any of P101A_CUR, P101A_VIB_VEL, P101A_VIB_HF, P101A_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_P101A_VIB_HI : BOOL;  (* P101A_VIB_VEL > 4 mm/s while running, after the 30 s start inhibit *)
  ALM_P101A_HF_HI : BOOL;  (* P101A_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_P101A_TBRG_HI : BOOL;  (* P101A_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_P101B_CM_FAULT : BOOL;  (* Any of P101B_CUR, P101B_VIB_VEL, P101B_VIB_HF, P101B_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_P101B_VIB_HI : BOOL;  (* P101B_VIB_VEL > 4 mm/s while running, after the 30 s start inhibit *)
  ALM_P101B_HF_HI : BOOL;  (* P101B_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_P101B_TBRG_HI : BOOL;  (* P101B_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_M103_CM_FAULT : BOOL;  (* Any of M103_CUR, M103_VIB_VEL, M103_VIB_GMF bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_M103_VIB_HI : BOOL;  (* M103_VIB_VEL > 4.5 mm/s while running, after the 30 s start inhibit *)
  ALM_M103_GMF_HI : BOOL;  (* M103_VIB_GMF > 1.5 mm/s while running, after the 30 s start inhibit *)
  ALM_P101A_TRIP : BOOL;  (* P101A_FLT or command/feedback discrepancy 5 s; P101A_VIB_VEL > 6.6 mm/s for 10 s; P101A_TBRG >= 95 °C for 10 s; no-flow (C-01-3, C-03-6) *)
  ALM_P101B_TRIP : BOOL;  (* P101B_FLT or command/feedback discrepancy 5 s; P101B_VIB_VEL > 6.6 mm/s for 10 s; P101B_TBRG >= 95 °C for 10 s; no-flow (C-01-3, C-03-6) *)
  ALM_M103_TRIP : BOOL;  (* M103_FLT or command/feedback discrepancy 5 s *)
  ALM_P102_TRIP : BOOL;  (* command/feedback discrepancy 5 s; run feedback lost 5 s *)
  ALM_P101_CHANGEOVER : BOOL;  (* A changeover on fault *)
  ALM_P101_BOTH_FAILED : BOOL;  (* Duty fault with no standby available *)
  ALM_P101_NOFLOW : BOOL;  (* The duty has run >= 20 s at >= 80 % and FT101 < 20 % of the model flow for 10 s (C-01-3) *)
  ALM_P101_LOWFLOW : BOOL;  (* The process no-flow of §7.1: the new duty also shows no-flow within 10 min of a no-flow changeover *)
  ALM_LINK12 : BOOL;  (* Link 12 stale (§8.3) *)
  ALM_LINK13 : BOOL;  (* Link 13 stale (§8.3) *)
  ALM_LT101_LL : BOOL;  (* LT101 < 25 % *)
  ALM_LT101_HH : BOOL;  (* LT101 > 90 %, or LSHH101 *)
  ALM_AIT101_HH : BOOL;  (* AIT101 > 30 NTU *)
  ALM_P102_DOSE_LO : BOOL;  (* FT102 < 80 % of expected (stroke x 5.0 L/h), P-102 running *)
  ALM_COAG_FAIL : BOOL;  (* FT102 < 50 % for 15 min; or LT102 < 5 %; or ALM_P102_TRIP *)
  ALM_LT102_LO : BOOL;  (* LT102 < 15 % *)
  ALM_CW_HH_HW : BOOL;  (* LSHH301_HW *)
END_VAR
VAR
  FirstScanDone : BOOL;
  FlowSp : REAL;          (* the stored production setpoint, m3/h *)
  P101Speed : REAL;       (* the intake PI's start output, % *)
  Hb : HEARTBEAT_TX;
  Link12 : LINK_RX;
  Link13 : LINK_RX;
END_VAR

(* the start state, once: a negative INIT_ input (the declared -1) means the compiled default of §7.6 *)
IF NOT FirstScanDone THEN
  FlowSp := INIT_FLOW_SP;
  IF FlowSp < 0.0 THEN
    FlowSp := 32.2;
  END_IF;
  P101Speed := INIT_P101_SPEED;
  IF P101Speed < 0.0 THEN
    P101Speed := 73.8;
  END_IF;
  FirstScanDone := TRUE;
END_IF;

(* links 12 and 13: one heartbeat per link out (§8.1), freshness in (§8.3) *)
Hb();
TX_HB_L12 := Hb.HB;
TX_HB_L13 := Hb.HB;
Link12(HB := RX02_HB, STALE_S := LINK_STALE_S);
Link13(HB := RX03_HB, STALE_S := LINK_STALE_S);
ALM_LINK12 := Link12.ALM;
ALM_LINK13 := Link13.ALM;

(* the §8.2 initial link values *)
TX_FT101 := 0.0;
TX_FLOW_LIMIT := 60.0;
TX_INTAKE_RUN := TRUE;

(* the §7.6 start state: P-101A duty at its start speed, P-101B standby, M-103 and P-102 running *)
P101A_RUN := TRUE;
P101A_SPEED_SP := P101Speed;
P101B_RUN := FALSE;
P101B_SPEED_SP := 0.0;
M103_RUN := TRUE;
M103_SPEED_SP := FLOC_SPEED_SP;
P102_RUN := TRUE;
(* stroke % = dose x flow / 32, dose = clamp(5 + 1.0 x AIT101, 8, 40) mg/L (§7.2) *)
P102_SPEED_SP := LIMIT(8.0, 5.0 + AIT101, 40.0) * FlowSp / 32.0;
P101_DUTY_IS_A := TRUE;
FLOW_SP := FlowSp;

ALM_ANY := ALM_LT101_FAULT OR ALM_FT101_FAULT OR ALM_AIT101_FAULT OR ALM_FT102_FAULT
  OR ALM_LT102_FAULT OR ALM_P101A_CM_FAULT OR ALM_P101A_VIB_HI OR ALM_P101A_HF_HI
  OR ALM_P101A_TBRG_HI OR ALM_P101B_CM_FAULT OR ALM_P101B_VIB_HI OR ALM_P101B_HF_HI
  OR ALM_P101B_TBRG_HI OR ALM_M103_CM_FAULT OR ALM_M103_VIB_HI OR ALM_M103_GMF_HI
  OR ALM_P101A_TRIP OR ALM_P101B_TRIP OR ALM_M103_TRIP OR ALM_P102_TRIP
  OR ALM_P101_CHANGEOVER OR ALM_P101_BOTH_FAILED OR ALM_P101_NOFLOW OR ALM_P101_LOWFLOW
  OR ALM_LINK12 OR ALM_LINK13 OR ALM_LT101_LL OR ALM_LT101_HH
  OR ALM_AIT101_HH OR ALM_P102_DOSE_LO OR ALM_COAG_FAIL OR ALM_LT102_LO
  OR ALM_CW_HH_HW;
