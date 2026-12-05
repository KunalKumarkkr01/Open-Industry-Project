(* WTP-3 water treatment works, PLC-03: clear-well, disinfection and distribution (docs/wtp3/contract.md §7.4).

   PROGRAM ClearwellDist, the one instance on PLC03's task T03 (K1), so its tags are PLC03::<name>. Its declarations
   are the tag table's (examples/projects/water-works/wwTags.json, the gate src/core/wwTags.test.ts).

   SCAFFOLD STUB (W0). It drives the heartbeat, the §8.2 initial link values and the §7.6 start state: P-501A and
   P-401A duty at their INIT_ values, the B machines standby. It watches links 13 and 23. The control of §7.4 replaces
   everything below the declarations (W2). *)

PROGRAM ClearwellDist
VAR_INPUT
  (* analog transmitters (contract §6.2), written by ww.plant *)
  LT301 : REAL;  (* Clear-well level (0-3.0 m), % *)
  FT301 : REAL;  (* Filtered water into the clear-well, m3/h *)
  AIT401 : REAL;  (* Free chlorine, clear-well inlet, mg/L *)
  AIT402 : REAL;  (* Free chlorine, final water, mg/L *)
  AIT403 : REAL;  (* pH, final water, pH *)
  LT401 : REAL;  (* T-401 hypochlorite level, % *)
  PT501 : REAL;  (* Works outlet pressure, bar g *)
  FT502 : REAL;  (* Works outlet flow, m3/h *)
  P501A_CUR : REAL;  (* P-501A motor current, A *)
  P501B_CUR : REAL;  (* P-501B motor current, A *)
  P501A_VIB_VEL : REAL;  (* P501A vibration velocity, 10-1000 Hz RMS, mm/s *)
  P501A_VIB_HF : REAL;  (* P501A HF acceleration, 0.5-10 kHz RMS, g *)
  P501A_TBRG : REAL;  (* P501A DE bearing housing temperature (PT100 via transmitter), °C *)
  P501B_VIB_VEL : REAL;  (* P501B vibration velocity, 10-1000 Hz RMS, mm/s *)
  P501B_VIB_HF : REAL;  (* P501B HF acceleration, 0.5-10 kHz RMS, g *)
  P501B_TBRG : REAL;  (* P501B DE bearing housing temperature (PT100 via transmitter), °C *)
  (* transmitter quality bits, true = good (§6.1), written by ww.plant *)
  LT301_Q : BOOL;  (* LT301 quality: true while the signal is good *)
  FT301_Q : BOOL;  (* FT301 quality: true while the signal is good *)
  AIT401_Q : BOOL;  (* AIT401 quality: true while the signal is good *)
  AIT402_Q : BOOL;  (* AIT402 quality: true while the signal is good *)
  AIT403_Q : BOOL;  (* AIT403 quality: true while the signal is good *)
  LT401_Q : BOOL;  (* LT401 quality: true while the signal is good *)
  PT501_Q : BOOL;  (* PT501 quality: true while the signal is good *)
  FT502_Q : BOOL;  (* FT502 quality: true while the signal is good *)
  P501A_CUR_Q : BOOL;  (* P501A_CUR quality: true while the signal is good *)
  P501B_CUR_Q : BOOL;  (* P501B_CUR quality: true while the signal is good *)
  P501A_VIB_VEL_Q : BOOL;  (* P501A_VIB_VEL quality: true while the signal is good *)
  P501A_VIB_HF_Q : BOOL;  (* P501A_VIB_HF quality: true while the signal is good *)
  P501A_TBRG_Q : BOOL;  (* P501A_TBRG quality: true while the signal is good *)
  P501B_VIB_VEL_Q : BOOL;  (* P501B_VIB_VEL quality: true while the signal is good *)
  P501B_VIB_HF_Q : BOOL;  (* P501B_VIB_HF quality: true while the signal is good *)
  P501B_TBRG_Q : BOOL;  (* P501B_TBRG quality: true while the signal is good *)
  (* discrete feedbacks and switches (§6.3), written by ww.plant *)
  LSHH301 : BOOL;  (* Clear-well high-high switch (97 %) *)
  LSLL301 : BOOL;  (* Clear-well low-low switch (10 %) *)
  P401A_RUNNING : BOOL;  (* Hypochlorite pump A running *)
  P401B_RUNNING : BOOL;  (* Hypochlorite pump B running *)
  P501A_RUNNING : BOOL;  (* VFD-501A run relay *)
  P501B_RUNNING : BOOL;  (* VFD-501B run relay *)
  P501A_FLT : BOOL;  (* VFD-501A fault relay *)
  P501B_FLT : BOOL;  (* VFD-501B fault relay *)
  (* HMI inputs (§6.5), written by tests and the operator *)
  RESET : BOOL;  (* Reset latched faults and trips *)
  P501A_MAINT : BOOL;  (* P-501A locked out for maintenance; the falling edge means done *)
  P501B_MAINT : BOOL;  (* P-501B locked out for maintenance; the falling edge means done *)
  P401A_MAINT : BOOL;  (* P-401A locked out for maintenance; the falling edge means done *)
  P401B_MAINT : BOOL;  (* P-401B locked out for maintenance; the falling edge means done *)
  (* start-state inputs (§5.5, §7.6), read on the first scan only; a negative value (the declared -1) = the compiled default *)
  INIT_PROD_SP : REAL := -1.0;  (* Start value of the level PI integrator and TX_PROD_SP (negative = the default 32.2), m3/h *)
  INIT_P501_SPEED : REAL := -1.0;  (* Start value of the pressure PI integrator (negative = the default 83.5), % *)
  INIT_CL_IN_SP : REAL := -1.0;  (* Start value of CL_IN_SP and the outer chlorine PI integrator (negative = the default 1.90), mg/L *)
  INIT_ROT_H_P501 : REAL := -1.0;  (* Start running time of the P-501 duty since the last change (negative = the stagger of §7.1), h *)
  INIT_ROT_H_P401 : REAL := -1.0;  (* Start running time of the P-401 duty since the last change (negative = the stagger of §7.1), h *)
  (* tuning inputs (§6.5), with their defaults *)
  ROTATE_H : REAL := 8.0;  (* Planned duty/standby rotation interval, h *)
  CHANGEOVER_S : REAL := 20.0;  (* Planned changeover handover time, s *)
  LINK_STALE_S : REAL := 1.0;  (* A link is stale after this long without a fresh heartbeat, s *)
  (* link inputs (§8.2), written by the ww.link parts *)
  RX01_HB : REAL;  (* From TX_HB_L13: Heartbeat *)
  RX01_FLOW_LIMIT : REAL;  (* From TX_FLOW_LIMIT: PLC-01's effective limit (its fresh-or-fallback RX02_FLOW_LIMIT) *)
  RX01_INTAKE_RUN : BOOL;  (* From TX_INTAKE_RUN: An intake pump runs *)
  RX02_HB : REAL;  (* From PLC02::TX_HB_L23: Heartbeat *)
  RX02_BW_REQ : BOOL;  (* From PLC02::TX_BW_REQ: A wash waits for the permit (HMI and dataset) *)
  RX02_BW_ACTIVE : BOOL;  (* From PLC02::TX_BW_ACTIVE_L23: A filter is in steps 2-9; P-501's planned rotation waits *)
END_VAR
VAR_OUTPUT
  (* digital commands (§6.4), read by ww.plant *)
  P401A_RUN : BOOL;  (* Hypochlorite pump A enable *)
  P401B_RUN : BOOL;  (* Hypochlorite pump B enable *)
  P501A_RUN : BOOL;  (* VFD-501A run *)
  P501B_RUN : BOOL;  (* VFD-501B run *)
  (* analog commands (§6.4), read by ww.plant *)
  P401A_SPEED_SP : REAL;  (* Hypochlorite pump A stroke rate, % *)
  P401B_SPEED_SP : REAL;  (* Hypochlorite pump B stroke rate, % *)
  P501A_SPEED_SP : REAL;  (* VFD-501A speed reference, % *)
  P501B_SPEED_SP : REAL;  (* VFD-501B speed reference, % *)
  (* status outputs (§6.5), not alarms *)
  P401_DUTY_IS_A : BOOL;  (* P-401A is the duty pump *)
  P501_DUTY_IS_A : BOOL;  (* P-501A is the duty pump *)
  P401_ROTATING : BOOL;  (* A planned P-401 rotation is in progress *)
  P501_ROTATING : BOOL;  (* A planned P-501 rotation is in progress *)
  CL_IN_SP : REAL;  (* Clear-well inlet chlorine setpoint (outer loop output), mg/L *)
  P501A_CM_HOLD : BOOL;  (* P-501A condition hold *)
  P501B_CM_HOLD : BOOL;  (* P-501B condition hold *)
  ALM_ANY : BOOL;  (* OR of every ALM_ output of PLC03 *)
  (* link outputs (§8.2), read by the ww.link parts *)
  TX_HB_L13 : INT;  (* Heartbeat on link13: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_PROD_SP : REAL;  (* Production flow setpoint, m3/h (on link13) *)
  TX_LT301 : REAL;  (* Clear-well level, for clearing HW_HIGH (on link13) *)
  TX_DISINF_FAIL : BOOL;  (* Disinfection has failed: works stop (on link13) *)
  TX_HB_L23 : INT;  (* Heartbeat on link23: 1, 2, ... 9999, 1, ...; +1 on every scan, never 0 *)
  TX_BW_PERMIT : BOOL;  (* Normal backwash permit (§3.6) (on link23) *)
  TX_BW_PERMIT_URGENT : BOOL;  (* Urgent backwash permit (§3.6) (on link23) *)
  (* alarms (§7.8) *)
  ALM_LT301_FAULT : BOOL;  (* LT301_Q false, or more than 2 % outside the span *)
  ALM_FT301_FAULT : BOOL;  (* FT301_Q false, or more than 2 % outside the span *)
  ALM_AIT401_FAULT : BOOL;  (* AIT401_Q false, or more than 2 % outside the span *)
  ALM_AIT402_FAULT : BOOL;  (* AIT402_Q false, or more than 2 % outside the span *)
  ALM_AIT403_FAULT : BOOL;  (* AIT403_Q false, or more than 2 % outside the span *)
  ALM_LT401_FAULT : BOOL;  (* LT401_Q false, or more than 2 % outside the span *)
  ALM_PT501_FAULT : BOOL;  (* PT501_Q false, or more than 2 % outside the span *)
  ALM_FT502_FAULT : BOOL;  (* FT502_Q false, or more than 2 % outside the span *)
  ALM_P501A_CM_FAULT : BOOL;  (* Any of P501A_CUR, P501A_VIB_VEL, P501A_VIB_HF, P501A_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_P501A_VIB_HI : BOOL;  (* P501A_VIB_VEL > 4 mm/s while running, after the 30 s start inhibit *)
  ALM_P501A_HF_HI : BOOL;  (* P501A_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_P501A_TBRG_HI : BOOL;  (* P501A_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_P501B_CM_FAULT : BOOL;  (* Any of P501B_CUR, P501B_VIB_VEL, P501B_VIB_HF, P501B_TBRG bad (over-range test inhibited for 5 s after the run command rises on DOL motors) *)
  ALM_P501B_VIB_HI : BOOL;  (* P501B_VIB_VEL > 4 mm/s while running, after the 30 s start inhibit *)
  ALM_P501B_HF_HI : BOOL;  (* P501B_VIB_HF > 1 g while running, after the 30 s start inhibit *)
  ALM_P501B_TBRG_HI : BOOL;  (* P501B_TBRG > 85 °C while running, after the 30 s start inhibit *)
  ALM_P401A_TRIP : BOOL;  (* command/feedback discrepancy 5 s; run feedback lost 5 s *)
  ALM_P401B_TRIP : BOOL;  (* command/feedback discrepancy 5 s; run feedback lost 5 s *)
  ALM_P501A_TRIP : BOOL;  (* P501A_FLT or command/feedback discrepancy 5 s; P501A_VIB_VEL > 6.6 mm/s for 10 s; P501A_TBRG >= 95 °C for 10 s; no-flow (C-01-3, C-03-6) *)
  ALM_P501B_TRIP : BOOL;  (* P501B_FLT or command/feedback discrepancy 5 s; P501B_VIB_VEL > 6.6 mm/s for 10 s; P501B_TBRG >= 95 °C for 10 s; no-flow (C-01-3, C-03-6) *)
  ALM_P401_CHANGEOVER : BOOL;  (* A changeover on fault *)
  ALM_P401_BOTH_FAILED : BOOL;  (* Duty fault with no standby available *)
  ALM_P501_CHANGEOVER : BOOL;  (* A changeover on fault *)
  ALM_P501_BOTH_FAILED : BOOL;  (* Duty fault with no standby available *)
  ALM_P501_NOFLOW : BOOL;  (* The duty has run >= 20 s and FT502 < 5 m3/h for 60 s (C-03-6) *)
  ALM_P501_LOWFLOW : BOOL;  (* The process no-flow of §7.1: the new duty also shows no-flow within 10 min of a no-flow changeover *)
  ALM_LINK13 : BOOL;  (* Link 13 stale (§8.3) *)
  ALM_LINK23 : BOOL;  (* Link 23 stale (§8.3) *)
  ALM_LT301_HI : BOOL;  (* LT301 > 90 % *)
  ALM_LT301_HH : BOOL;  (* LSHH301 *)
  ALM_LT301_LO : BOOL;  (* LT301 < 30 % *)
  ALM_CT_LOW : BOOL;  (* LT301 < 25 % *)
  ALM_LT301_LL_SW : BOOL;  (* LSLL301 *)
  ALM_AIT401_LO : BOOL;  (* AIT401 < 0.8 mg/L *)
  ALM_AIT401_HI : BOOL;  (* AIT401 > 4.5 mg/L *)
  ALM_AIT402_LO : BOOL;  (* AIT402 < 0.5 mg/L *)
  ALM_AIT402_HI : BOOL;  (* AIT402 > 4.0 mg/L *)
  ALM_AIT403_LO : BOOL;  (* AIT403 < 6.5 pH *)
  ALM_AIT403_HI : BOOL;  (* AIT403 > 8.5 pH *)
  ALM_LT401_LO : BOOL;  (* LT401 < 15 % *)
  ALM_PT501_LO : BOOL;  (* PT501 < 3.5 bar *)
  ALM_PT501_HI : BOOL;  (* PT501 > 5.0 bar *)
  ALM_DISINFECTION_LOST : BOOL;  (* AIT402 < 0.3 mg/L (good signal) while TX_DISINF_FAIL (C-03-9) *)
END_VAR
VAR
  FirstScanDone : BOOL;
  ProdSp : REAL;          (* the level PI's start output, m3/h *)
  P501Speed : REAL;       (* the pressure PI's start output, % *)
  ClInSp : REAL;          (* the outer chlorine PI's start output, mg/L *)
  Hb : HEARTBEAT_TX;
  Link13 : LINK_RX;
  Link23 : LINK_RX;
END_VAR

(* the start state, once: a negative INIT_ input (the declared -1) means the compiled default of §7.6 *)
IF NOT FirstScanDone THEN
  ProdSp := INIT_PROD_SP;
  IF ProdSp < 0.0 THEN
    ProdSp := 32.2;
  END_IF;
  P501Speed := INIT_P501_SPEED;
  IF P501Speed < 0.0 THEN
    P501Speed := 83.5;
  END_IF;
  ClInSp := INIT_CL_IN_SP;
  IF ClInSp < 0.0 THEN
    ClInSp := 1.9;
  END_IF;
  FirstScanDone := TRUE;
END_IF;

(* links 13 and 23: one heartbeat per link out (§8.1), freshness in (§8.3) *)
Hb();
TX_HB_L13 := Hb.HB;
TX_HB_L23 := Hb.HB;
Link13(HB := RX01_HB, STALE_S := LINK_STALE_S);
Link23(HB := RX02_HB, STALE_S := LINK_STALE_S);
ALM_LINK13 := Link13.ALM;
ALM_LINK23 := Link23.ALM;

(* the §8.2 initial link values *)
TX_PROD_SP := ProdSp;
TX_LT301 := 75.0;
TX_DISINF_FAIL := FALSE;
TX_BW_PERMIT := FALSE;
TX_BW_PERMIT_URGENT := FALSE;

(* the §7.6 start state: P-501A and P-401A duty, the B machines standby *)
P501A_RUN := TRUE;
P501A_SPEED_SP := P501Speed;
P501B_RUN := FALSE;
P501B_SPEED_SP := 0.0;
P401A_RUN := TRUE;
(* stroke % = (CL_IN_SP + 0.12) x flow / 3 (§3.6), at the start production *)
P401A_SPEED_SP := (ClInSp + 0.12) * ProdSp / 3.0;
P401B_RUN := FALSE;
P401B_SPEED_SP := 0.0;
P401_DUTY_IS_A := TRUE;
P501_DUTY_IS_A := TRUE;
CL_IN_SP := ClInSp;

ALM_ANY := ALM_LT301_FAULT OR ALM_FT301_FAULT OR ALM_AIT401_FAULT OR ALM_AIT402_FAULT
  OR ALM_AIT403_FAULT OR ALM_LT401_FAULT OR ALM_PT501_FAULT OR ALM_FT502_FAULT
  OR ALM_P501A_CM_FAULT OR ALM_P501A_VIB_HI OR ALM_P501A_HF_HI OR ALM_P501A_TBRG_HI
  OR ALM_P501B_CM_FAULT OR ALM_P501B_VIB_HI OR ALM_P501B_HF_HI OR ALM_P501B_TBRG_HI
  OR ALM_P401A_TRIP OR ALM_P401B_TRIP OR ALM_P501A_TRIP OR ALM_P501B_TRIP
  OR ALM_P401_CHANGEOVER OR ALM_P401_BOTH_FAILED OR ALM_P501_CHANGEOVER OR ALM_P501_BOTH_FAILED
  OR ALM_P501_NOFLOW OR ALM_P501_LOWFLOW OR ALM_LINK13 OR ALM_LINK23
  OR ALM_LT301_HI OR ALM_LT301_HH OR ALM_LT301_LO OR ALM_CT_LOW
  OR ALM_LT301_LL_SW OR ALM_AIT401_LO OR ALM_AIT401_HI OR ALM_AIT402_LO
  OR ALM_AIT402_HI OR ALM_AIT403_LO OR ALM_AIT403_HI OR ALM_LT401_LO
  OR ALM_PT501_LO OR ALM_PT501_HI OR ALM_DISINFECTION_LOST;
END_PROGRAM
