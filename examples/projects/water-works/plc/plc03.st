(* WTP-3 water treatment works, PLC-03: clear-well, disinfection and distribution (docs/wtp3/contract.md §7.4,
   docs/wtp3/control.md).

   PROGRAM ClearwellDist, the one instance on PLC03's task T03 (K1), so its tags are PLC03::<name>. Its declarations
   are the tag table's (examples/projects/water-works/wwTags.json, the gate src/core/wwTags.test.ts): a command is a
   VAR_OUTPUT and a transmitter a VAR_INPUT (K5). It reads only transmitters, switches, feedbacks, HMI inputs and the
   RX link inputs, never a TRUTH_ or SIM_ tag.

   Sections, in scan order:
     1. clock and start state   the INIT_ inputs, read on the first scan only (§7.6)
     2. links 13 and 23         heartbeats out, freshness in, the stored RX values and their fallbacks (§8)
     3. signal faults           ALM_<TAG>_FAULT for every transmitter used (§7.8)
     4. clear-well switches     LSHH301 and LSLL301 latches (C-03-2)
     5. high-lift no-flow       C-03-6 and the process no-flow rule of §7.1
     6. machine monitors        P-501A/B and P-401A/B (§7.1, §7.7)
     7. disinfection failed     C-03-9
     8. level loop              LT301 to TX_PROD_SP (§7.4), with the LT301 fault fallback (C-03-1)
     9. chlorine                the compound inner loop and the slow outer loop (§7.4, C-03-4, C-03-5)
    10. pressure                PT501 to the duty P-501 speed (§7.4, C-03-8)
    11. duty/standby            P-501 and P-401 (§7.1)
    12. backwash permits        C-03-7
    13. alarms, TX outputs and ALM_ANY *)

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
VAR CONSTANT
  (* §7.6 compiled start values, used when the matching INIT_ input is negative *)
  PROD_SP_DEFAULT : REAL := 32.2;      (* D(0) at scale 1.0, m3/h *)
  P501_SPEED_DEFAULT : REAL := 83.5;   (* §3.7: 32.2 m3/h at 4.0 bar with the clear-well at 2.25 m, % *)
  CL_IN_SP_DEFAULT : REAL := 1.90;     (* 1/(outlet/inlet) for 1.0 mg/L out at D(0), 15 °C, mg/L *)
  STAGGER_P501 : REAL := 0.3333333;    (* §7.1: the pairs never rotate together *)
  STAGGER_P401 : REAL := 0.6666667;

  (* transmitter spans (§6.2) *)
  PCT_SPAN : REAL := 100.0;
  FT301_SPAN : REAL := 100.0;          (* m3/h *)
  CL_SPAN : REAL := 5.0;               (* mg/L *)
  PH_SPAN : REAL := 14.0;
  PT501_SPAN : REAL := 10.0;           (* bar g *)
  FT502_SPAN : REAL := 120.0;          (* m3/h *)
  P501_CUR_SPAN : REAL := 40.0;        (* A *)
  VIB_SPAN : REAL := 20.0;             (* mm/s *)
  HF_SPAN : REAL := 5.0;               (* g *)
  TBRG_SPAN : REAL := 150.0;           (* °C *)

  (* clear-well level loop (§3.6, §7.4): Kp 3 m3/h per %, Ti 3600 s, the 3-day balance's tuning *)
  LT301_SP : REAL := 75.0;
  LEVEL_KP : REAL := 3.0;
  LEVEL_TI : REAL := 3600.0;
  PROD_MIN : REAL := 30.0;             (* m3/h: the filters' and intake's lowest steady production *)
  PROD_MAX : REAL := 60.0;             (* m3/h: the rated output (§3.1) *)
  PROD_FALLBACK : REAL := 45.0;        (* C-03-1: the average day, after 10 min of a bad LT301 *)
  LT301_FAULT_HOLD : TIME := T#600s;

  (* chlorine (§3.6, §7.4). Stroke % = (C_inlet + demand) x FT301 / 3: P-401 delivers 3.0 L/h of 100 g/L NaOCl at
     100 % stroke, so 300 g/h, and a dose of 1 mg/L at 1 m3/h is 1 g/h, 1/3 % of stroke *)
  CL_DEMAND : REAL := 0.12;            (* the filtered water's instant demand, 0.1 + 0.3 x 0.08 NTU, mg/L *)
  P401_DOSE_PER_PCT : REAL := 3.0;     (* (mg/L x m3/h) per % stroke *)
  STROKE_MAX : REAL := 100.0;
  TRIM_KP : REAL := 0.3;               (* dimensionless trim per mg/L (v2's compound loop, C22) *)
  TRIM_TI : REAL := 600.0;             (* s: slow against the 90 s sample and analyser dead time *)
  TRIM_MIN : REAL := -0.5;
  TRIM_MAX : REAL := 1.0;              (* room for a diaphragm worn to w 0.5 *)
  CL_FINAL_SP : REAL := 1.0;           (* mg/L in the final water *)
  CL_OUTER_KP : REAL := 0.3;
  CL_OUTER_TI : REAL := 14400.0;       (* 4 h: the clear-well's residence time is 3-5 h *)
  CL_IN_MIN : REAL := 1.0;
  CL_IN_MAX : REAL := 4.0;             (* R17: a warm night needs 3.7 mg/L at the inlet *)

  (* dosing permissive (C-03-5) *)
  LT401_DOSE_STOP : REAL := 5.0;
  LT401_DOSE_RESTART : REAL := 8.0;
  FT301_DOSE_MIN : REAL := 5.0;        (* m3/h: no dosing into a still clear-well *)

  (* outlet pressure (§7.4) *)
  PT501_SP : REAL := 4.0;              (* bar g *)
  PRESS_KP : REAL := 4.0;              (* % per bar *)
  PRESS_TI : REAL := 10.0;             (* s *)
  P501_SPEED_MIN : REAL := 60.0;       (* shut-off about 2.1 bar: the PI can hold a closed network *)
  P501_SPEED_MAX : REAL := 100.0;
  START_HOLD : TIME := T#20s;          (* the VFD ramps 0-100 % in 10 s; the PI holds its start value meanwhile *)
  VFD_RAMP_DOWN_S : REAL := 10.0;

  (* high-lift no-flow (C-03-6) *)
  NOFLOW_RUN : TIME := T#20s;
  NOFLOW_FLOW : REAL := 5.0;           (* m3/h *)
  NOFLOW_DELAY : TIME := T#60s;
  PROCESS_NOFLOW_S : LREAL := 600.0;   (* §7.1: a second no-flow within 10 min is the process, not the pump *)
  NEVER_S : LREAL := 1.0E9;

  (* condition limits, ISO 10816-7 category I (§7.7) *)
  CAT1_VEL_HI : REAL := 4.0;
  CAT1_VEL_TRIP : REAL := 6.6;
  CAT1_DELAY_S : REAL := 60.0;
  HF_HI : REAL := 1.0;
  TBRG_HI : REAL := 85.0;
  TBRG_TRIP : REAL := 95.0;

  (* disinfection failed (C-03-9) *)
  LT401_EMPTY : REAL := 2.0;
  CL_SUPPLY_MIN : REAL := 0.3;         (* mg/L: below it the stored water is no longer fit to supply *)
  DISINF_LOST_DELAY : TIME := T#300s;

  (* backwash permits (C-03-7, §3.6) *)
  PERMIT_ON : REAL := 47.0;
  PERMIT_OFF : REAL := 45.0;
  URGENT_ON : REAL := 37.0;
  URGENT_OFF : REAL := 35.0;

  (* link fallbacks (§8.2) *)
  FLOW_LIMIT_INIT : REAL := 60.0;
  FLOW_LIMIT_STALE : REAL := 36.0;     (* assume a filter may be out *)
  LT301_UNKNOWN : REAL := 100.0;       (* sent while LT301 is bad, so PLC-01 never clears HW_HIGH on it *)

  (* alarms (§7.8): level 60 s, pressure 15-30 s, analysers 60 s (EEMUA 191) *)
  LEVEL_DELAY : TIME := T#60s;
  ANALYSER_DELAY : TIME := T#60s;
  LT301_HI : REAL := 90.0;
  LT301_HI_DB : REAL := 2.0;
  LT301_LO : REAL := 30.0;
  CT_LOW : REAL := 25.0;               (* T10 = 30 min at 70 m3/h (§3.6) *)
  LEVEL_LO_DB : REAL := 2.0;
  AIT401_LO : REAL := 0.8;
  AIT401_HI : REAL := 4.5;             (* above the 4.0 ceiling of CL_IN_SP (R17) *)
  CL_DB : REAL := 0.1;
  AIT402_LO : REAL := 0.5;
  AIT402_LO_DELAY : TIME := T#300s;
  AIT402_HI : REAL := 4.0;             (* US EPA MRDL *)
  AIT402_HI_DB : REAL := 0.2;
  PH_LO : REAL := 6.5;                 (* WHO range *)
  PH_HI : REAL := 8.5;
  PH_DB : REAL := 0.1;
  LT401_LO : REAL := 15.0;
  PT501_LO : REAL := 3.5;
  PT501_LO_DELAY : TIME := T#30s;
  PT501_HI : REAL := 5.0;
  PT501_HI_DELAY : TIME := T#15s;
  PT501_DB : REAL := 0.2;
  LSHH_DELAY : TIME := T#2s;
  LSLL_DELAY : TIME := T#1s;
END_VAR
VAR
  Clock : SCAN_CLOCK;
  ProdInit : REAL;
  P501Init : REAL;
  ClInInit : REAL;
  RatioBase : REAL;        (* r0, % stroke per m3/h, set on the first scan (§7.4) *)

  Hb : HEARTBEAT_TX;
  Link13 : LINK_RX;
  Link23 : LINK_RX;
  RxFlowLimit : LINK_REAL;
  RxIntakeRun : LINK_BOOL;
  RxBwReq : LINK_BOOL;
  RxBwActive : LINK_BOOL;

  Lt301Sig : SIGNAL_FAULT;
  Ft301Sig : SIGNAL_FAULT;
  Ait401Sig : SIGNAL_FAULT;
  Ait402Sig : SIGNAL_FAULT;
  Ait403Sig : SIGNAL_FAULT;
  Lt401Sig : SIGNAL_FAULT;
  Pt501Sig : SIGNAL_FAULT;
  Ft502Sig : SIGNAL_FAULT;

  HhSw : ALARM_LATCH;
  LlSw : ALARM_LATCH;

  P501A : MOTOR_MON;
  P501B : MOTOR_MON;
  P401A : MOTOR_MON;
  P401B : MOTOR_MON;

  DutyRunning : BOOL;
  DutyRunLong : TON;
  LastDutyIsA : BOOL := TRUE;
  NoFlowFor : TON;
  NoFlowEdge : R_TRIG;
  NoFlowAgeS : LREAL := 1.0E9;
  TripA : BOOL;
  TripB : BOOL;
  NoFlowLatch : BOOL;
  LowFlowLatch : BOOL;

  P401Available : BOOL;
  DisinfFail : BOOL;
  DisinfLost : ALARM_LATCH;

  Lt301BadFor : TON;
  LevelPi : PI_AW;
  ProdMax : REAL;

  DoseLevelOk : BOOL := TRUE;
  DosePermit : BOOL;
  Dosing : BOOL;
  OuterPi : PI_AW;
  TrimPi : PI_AW;
  Ratio : REAL;
  Stroke : REAL;

  P501RunReq : BOOL;
  P501Started : TON;
  PressPi : PI_AW;
  P501Speed : REAL;

  P501 : DUTY_STANDBY;
  P401 : DUTY_STANDBY;

  PermitN : BOOL;
  PermitU : BOOL;

  Lt301Hi : ALARM_LIMIT;
  Lt301Lo : ALARM_LIMIT;
  CtLow : ALARM_LIMIT;
  Ait401Lo : ALARM_LIMIT;
  Ait401Hi : ALARM_LIMIT;
  Ait402Lo : ALARM_LIMIT;
  Ait402Hi : ALARM_LIMIT;
  Ait403Lo : ALARM_LIMIT;
  Ait403Hi : ALARM_LIMIT;
  Lt401Lo : ALARM_LIMIT;
  Pt501Lo : ALARM_LIMIT;
  Pt501Hi : ALARM_LIMIT;
END_VAR

(* ===== 1. clock and start state ===== *)
Clock();
IF Clock.FIRST THEN
  ProdInit := INIT_OR(INIT_PROD_SP, PROD_SP_DEFAULT);
  P501Init := INIT_OR(INIT_P501_SPEED, P501_SPEED_DEFAULT);
  ClInInit := INIT_OR(INIT_CL_IN_SP, CL_IN_SP_DEFAULT);
  RatioBase := (ClInInit + CL_DEMAND) / P401_DOSE_PER_PCT;
END_IF;

(* ===== 2. links 13 and 23: one heartbeat per link out (§8.1), freshness in (§8.3) ===== *)
Hb();
TX_HB_L13 := Hb.HB;
TX_HB_L23 := Hb.HB;
Link13(HB := RX01_HB, STALE_S := LINK_STALE_S);
Link23(HB := RX02_HB, STALE_S := LINK_STALE_S);
ALM_LINK13 := Link13.ALM;
ALM_LINK23 := Link23.ALM;
RxFlowLimit(IN := RX01_FLOW_LIMIT, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY,
            INIT := FLOW_LIMIT_INIT, FALLBACK := FLOW_LIMIT_STALE, HOLD_S := 0.0);
(* stale: true, with the level integrator held below *)
RxIntakeRun(IN := RX01_INTAKE_RUN, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY,
            INIT := TRUE, FALLBACK := TRUE, HOLD_LAST := FALSE);
RxBwReq(IN := RX02_BW_REQ, FRESH := Link23.FRESH, HEALTHY := Link23.HEALTHY,
        INIT := FALSE, FALLBACK := FALSE, HOLD_LAST := FALSE);
(* stale: true, so a planned P-501 rotation waits rather than overlap a wash it cannot see *)
RxBwActive(IN := RX02_BW_ACTIVE, FRESH := Link23.FRESH, HEALTHY := Link23.HEALTHY,
           INIT := FALSE, FALLBACK := TRUE, HOLD_LAST := FALSE);

(* ===== 3. signal faults ===== *)
Lt301Sig(PV := LT301, GOOD := LT301_Q, LO := 0.0, HI := PCT_SPAN, INHIBIT := FALSE, RESET := RESET);
Ft301Sig(PV := FT301, GOOD := FT301_Q, LO := 0.0, HI := FT301_SPAN, INHIBIT := FALSE, RESET := RESET);
Ait401Sig(PV := AIT401, GOOD := AIT401_Q, LO := 0.0, HI := CL_SPAN, INHIBIT := FALSE, RESET := RESET);
Ait402Sig(PV := AIT402, GOOD := AIT402_Q, LO := 0.0, HI := CL_SPAN, INHIBIT := FALSE, RESET := RESET);
Ait403Sig(PV := AIT403, GOOD := AIT403_Q, LO := 0.0, HI := PH_SPAN, INHIBIT := FALSE, RESET := RESET);
Lt401Sig(PV := LT401, GOOD := LT401_Q, LO := 0.0, HI := PCT_SPAN, INHIBIT := FALSE, RESET := RESET);
Pt501Sig(PV := PT501, GOOD := PT501_Q, LO := 0.0, HI := PT501_SPAN, INHIBIT := FALSE, RESET := RESET);
Ft502Sig(PV := FT502, GOOD := FT502_Q, LO := 0.0, HI := FT502_SPAN, INHIBIT := FALSE, RESET := RESET);
ALM_LT301_FAULT := Lt301Sig.FAULT;
ALM_FT301_FAULT := Ft301Sig.FAULT;
ALM_AIT401_FAULT := Ait401Sig.FAULT;
ALM_AIT402_FAULT := Ait402Sig.FAULT;
ALM_AIT403_FAULT := Ait403Sig.FAULT;
ALM_LT401_FAULT := Lt401Sig.FAULT;
ALM_PT501_FAULT := Pt501Sig.FAULT;
ALM_FT502_FAULT := Ft502Sig.FAULT;

(* ===== 4. clear-well switches: independent of LT301, latched until RESET with the switch clear ===== *)
HhSw(COND := LSHH301, DELAY := LSHH_DELAY, RESET := RESET);
LlSw(COND := LSLL301, DELAY := LSLL_DELAY, RESET := RESET);
ALM_LT301_HH := HhSw.Q;
ALM_LT301_LL_SW := LlSw.Q;

(* ===== 5. high-lift no-flow, judged on last scan's duty so its trip reaches the monitor this scan =====
   C-03-6: the duty has run 20 s and FT502 (good) is below 5 m3/h for 60 s. The first is a dry run: trip the duty and
   change over. A second within 10 min of that changeover is the process (a closed main, a blocked suction), not the
   pump: ALM_P501_LOWFLOW latches, no second trip, and the duty holds at minimum speed (§7.1). *)
IF P501_DUTY_IS_A THEN
  DutyRunning := P501A_RUNNING;
ELSE
  DutyRunning := P501B_RUNNING;
END_IF;
(* a changeover restarts the judgement on the new duty: its feedback may follow the old one's without a gap *)
DutyRunLong(IN := DutyRunning AND P501_DUTY_IS_A = LastDutyIsA, PT := NOFLOW_RUN);
LastDutyIsA := P501_DUTY_IS_A;
NoFlowFor(IN := DutyRunLong.Q AND Ft502Sig.OK AND FT502 < NOFLOW_FLOW, PT := NOFLOW_DELAY);
NoFlowEdge(CLK := NoFlowFor.Q);
NoFlowAgeS := NoFlowAgeS + Clock.DT;
TripA := FALSE;
TripB := FALSE;
IF RESET THEN
  NoFlowLatch := FALSE;
  LowFlowLatch := FALSE;
END_IF;
IF NoFlowEdge.Q THEN
  IF NoFlowAgeS < PROCESS_NOFLOW_S THEN
    LowFlowLatch := TRUE;
  ELSE
    NoFlowLatch := TRUE;
    NoFlowAgeS := 0.0;
    TripA := P501_DUTY_IS_A;
    TripB := NOT P501_DUTY_IS_A;
  END_IF;
END_IF;
ALM_P501_NOFLOW := NoFlowLatch;
ALM_P501_LOWFLOW := LowFlowLatch;

(* ===== 6. machine monitors ===== *)
P501A(RUN_CMD := P501A_RUN, RUNNING := P501A_RUNNING, FLT := P501A_FLT, MAINT := P501A_MAINT, RESET := RESET,
      EXT_TRIP := TripA, DOL := FALSE, RAMP_DOWN_S := VFD_RAMP_DOWN_S,
      HAS_CUR := TRUE, CUR := P501A_CUR, CUR_Q := P501A_CUR_Q, CUR_SPAN := P501_CUR_SPAN,
      HAS_VEL := TRUE, VEL := P501A_VIB_VEL, VEL_Q := P501A_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
      VEL_HI := CAT1_VEL_HI, VEL_DELAY_S := CAT1_DELAY_S, VEL_TRIP := CAT1_VEL_TRIP,
      HAS_HF := TRUE, HF := P501A_VIB_HF, HF_Q := P501A_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := CAT1_DELAY_S,
      HAS_TBRG := TRUE, TBRG := P501A_TBRG, TBRG_Q := P501A_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
      TBRG_HI := TBRG_HI, TBRG_DELAY_S := CAT1_DELAY_S, TBRG_TRIP := TBRG_TRIP,
      HAS_GMF := FALSE, DT := Clock.DT);
P501B(RUN_CMD := P501B_RUN, RUNNING := P501B_RUNNING, FLT := P501B_FLT, MAINT := P501B_MAINT, RESET := RESET,
      EXT_TRIP := TripB, DOL := FALSE, RAMP_DOWN_S := VFD_RAMP_DOWN_S,
      HAS_CUR := TRUE, CUR := P501B_CUR, CUR_Q := P501B_CUR_Q, CUR_SPAN := P501_CUR_SPAN,
      HAS_VEL := TRUE, VEL := P501B_VIB_VEL, VEL_Q := P501B_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
      VEL_HI := CAT1_VEL_HI, VEL_DELAY_S := CAT1_DELAY_S, VEL_TRIP := CAT1_VEL_TRIP,
      HAS_HF := TRUE, HF := P501B_VIB_HF, HF_Q := P501B_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := CAT1_DELAY_S,
      HAS_TBRG := TRUE, TBRG := P501B_TBRG, TBRG_Q := P501B_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
      TBRG_HI := TBRG_HI, TBRG_DELAY_S := CAT1_DELAY_S, TBRG_TRIP := TBRG_TRIP,
      HAS_GMF := FALSE, DT := Clock.DT);
(* the metering pumps publish no current and carry no condition sensors: their trip is the run feedback (§5.1, P19) *)
P401A(RUN_CMD := P401A_RUN, RUNNING := P401A_RUNNING, FLT := FALSE, MAINT := P401A_MAINT, RESET := RESET,
      EXT_TRIP := FALSE, DOL := TRUE, RAMP_DOWN_S := 0.0,
      HAS_CUR := FALSE, HAS_VEL := FALSE, HAS_HF := FALSE, HAS_TBRG := FALSE, HAS_GMF := FALSE, DT := Clock.DT);
P401B(RUN_CMD := P401B_RUN, RUNNING := P401B_RUNNING, FLT := FALSE, MAINT := P401B_MAINT, RESET := RESET,
      EXT_TRIP := FALSE, DOL := TRUE, RAMP_DOWN_S := 0.0,
      HAS_CUR := FALSE, HAS_VEL := FALSE, HAS_HF := FALSE, HAS_TBRG := FALSE, HAS_GMF := FALSE, DT := Clock.DT);
ALM_P501A_TRIP := P501A.TRIP;
ALM_P501A_CM_FAULT := P501A.CM_FAULT;
ALM_P501A_VIB_HI := P501A.VIB_HI;
ALM_P501A_HF_HI := P501A.HF_HI_ALM;
ALM_P501A_TBRG_HI := P501A.TBRG_HI_ALM;
ALM_P501B_TRIP := P501B.TRIP;
ALM_P501B_CM_FAULT := P501B.CM_FAULT;
ALM_P501B_VIB_HI := P501B.VIB_HI;
ALM_P501B_HF_HI := P501B.HF_HI_ALM;
ALM_P501B_TBRG_HI := P501B.TBRG_HI_ALM;
ALM_P401A_TRIP := P401A.TRIP;
ALM_P401B_TRIP := P401B.TRIP;
P501A_CM_HOLD := P501A.CM_HOLD;
P501B_CM_HOLD := P501B.CM_HOLD;

(* ===== 7. disinfection failed (C-03-9) =====
   Both hypochlorite pumps failed, or T-401 empty: PLC-01 stops the intake, so no unchlorinated water enters the
   clear-well. The high-lift pumps go on supplying the chlorinated water already stored while AIT402 holds 0.3 mg/L;
   below it for 5 min they stop. RESET with a P-401 available clears both. P401.BOTH_FAILED is last scan's: the pair
   is evaluated in section 11. *)
P401Available := P401A.AVAILABLE OR P401B.AVAILABLE;
IF RESET AND P401Available AND NOT P401.BOTH_FAILED AND NOT (Lt401Sig.OK AND LT401 < LT401_EMPTY) THEN
  DisinfFail := FALSE;
END_IF;
IF P401.BOTH_FAILED OR (Lt401Sig.OK AND LT401 < LT401_EMPTY) THEN
  DisinfFail := TRUE;
END_IF;
DisinfLost(COND := DisinfFail AND Ait402Sig.OK AND AIT402 < CL_SUPPLY_MIN, DELAY := DISINF_LOST_DELAY, RESET := RESET);
ALM_DISINFECTION_LOST := DisinfLost.Q;
TX_DISINF_FAIL := DisinfFail;

(* ===== 8. clear-well level loop: LT301 to the production setpoint sent to PLC-01 (§7.4) =====
   The integral holds while the intake does not run (or link 13 is stale, when that is unknown), so it does not wind
   up against a stopped intake. The upper clamp follows PLC-01's effective flow limit, so it does not wind up during a
   wash either; it never falls below the lower clamp, and PLC-01's own min with the limit then governs. A bad LT301
   holds the setpoint for 10 min, then sets 45 m3/h (C-03-1); the overflow switches still protect. *)
Lt301BadFor(IN := NOT Lt301Sig.OK, PT := LT301_FAULT_HOLD);
ProdMax := MAX(PROD_MIN, MIN(PROD_MAX, RxFlowLimit.OUT));
LevelPi(SP := LT301_SP, PV := Lt301Sig.VALUE, KP := LEVEL_KP, TI := LEVEL_TI, DT := Clock.DT,
        OUT_MIN := PROD_MIN, OUT_MAX := ProdMax,
        RUN := Lt301Sig.OK AND RxIntakeRun.OUT AND Link13.HEALTHY,
        TRACK := Clock.FIRST OR Lt301BadFor.Q,
        TRACK_VAL := SEL(Clock.FIRST, PROD_FALLBACK, ProdInit));
TX_PROD_SP := LevelPi.OUT;

(* ===== 9. chlorine =====
   Inner, compound (AWWA M20): stroke = r x FT301, r = r0 (1 + trim), so a flow change moves the dose at once.
   r0 = (CL_IN_SP + demand)/3 is the ratio the dose model asks for at the start, set once on the first scan from
   INIT_CL_IN_SP (§7.4); a slow PI on AIT401 trims r toward CL_IN_SP, for the outer loop's moves, pump wear and model
   error.
   Outer, slow: a PI on AIT402 sets CL_IN_SP, 1.0-4.0 mg/L. A bad analyser holds its loop: dosing goes on flow-paced
   at the last good ratio (Q9). Dosing needs T-401 above 5 % (restart 8 %) and FT301 good above 5 m3/h. *)
IF Lt401Sig.OK THEN
  IF LT401 < LT401_DOSE_STOP THEN
    DoseLevelOk := FALSE;
  ELSIF LT401 > LT401_DOSE_RESTART THEN
    DoseLevelOk := TRUE;
  END_IF;
END_IF;
DosePermit := DoseLevelOk AND Ft301Sig.OK AND FT301 > FT301_DOSE_MIN;
Dosing := P401A_RUNNING OR P401B_RUNNING;
OuterPi(SP := CL_FINAL_SP, PV := Ait402Sig.VALUE, KP := CL_OUTER_KP, TI := CL_OUTER_TI, DT := Clock.DT,
        OUT_MIN := CL_IN_MIN, OUT_MAX := CL_IN_MAX, RUN := Dosing AND Ait402Sig.OK,
        TRACK := Clock.FIRST, TRACK_VAL := ClInInit);
CL_IN_SP := OuterPi.OUT;
TrimPi(SP := CL_IN_SP, PV := Ait401Sig.VALUE, KP := TRIM_KP, TI := TRIM_TI, DT := Clock.DT,
       OUT_MIN := TRIM_MIN, OUT_MAX := TRIM_MAX, RUN := Dosing AND Ait401Sig.OK,
       TRACK := Clock.FIRST, TRACK_VAL := 0.0);
Ratio := RatioBase * (1.0 + TrimPi.OUT);
Stroke := LIMIT(0.0, Ratio * Ft301Sig.VALUE, STROKE_MAX);

(* ===== 10. outlet pressure: PT501 to the duty P-501 speed (§7.4) =====
   The PI holds its INIT_ speed for 20 s after each start while the VFD ramps; it keeps running through a changeover
   on fault, so the incoming pump starts at the present speed. A bad PT501 holds the last good speed and starts no
   standby (C-03-8). After the process no-flow the duty holds at minimum speed. *)
P501RunReq := NOT LlSw.Q AND NOT DisinfLost.Q;
P501Started(IN := P501RunReq, PT := START_HOLD);
PressPi(SP := PT501_SP, PV := Pt501Sig.VALUE, KP := PRESS_KP, TI := PRESS_TI, DT := Clock.DT,
        OUT_MIN := P501_SPEED_MIN, OUT_MAX := P501_SPEED_MAX,
        RUN := P501Started.Q AND Pt501Sig.OK,
        TRACK := Clock.FIRST OR LowFlowLatch,
        TRACK_VAL := SEL(Clock.FIRST, P501_SPEED_MIN, P501Init));
P501Speed := PressPi.OUT;

(* ===== 11. duty/standby (§7.1): P-501 waits for a wash to end before a planned rotation; P-401 does not ===== *)
P501(RUN_REQ := P501RunReq, U := P501Speed, S_MIN := P501_SPEED_MIN,
     FAULT_A := P501A.TRIP, FAULT_B := P501B.TRIP, MAINT_A := P501A_MAINT, MAINT_B := P501B_MAINT,
     HOLD_A := P501A.CM_HOLD, HOLD_B := P501B.CM_HOLD, ALARM_A := P501A.ALARM, ALARM_B := P501B.ALARM,
     RUNNING_A := P501A_RUNNING, RUNNING_B := P501B_RUNNING, DEFER := RxBwActive.OUT,
     ROTATE_H := ROTATE_H, CHANGEOVER_S := CHANGEOVER_S, STAGGER := STAGGER_P501, INIT_ROT_H := INIT_ROT_H_P501, STAGED := TRUE,
     DT := Clock.DT, RESET := RESET);
P501A_RUN := P501.RUN_A;
P501B_RUN := P501.RUN_B;
P501A_SPEED_SP := P501.SP_A;
P501B_SPEED_SP := P501.SP_B;
P501_DUTY_IS_A := P501.DUTY_IS_A;
P501_ROTATING := P501.ROTATING;
ALM_P501_CHANGEOVER := P501.CHANGEOVER;
ALM_P501_BOTH_FAILED := P501.BOTH_FAILED;

P401(RUN_REQ := DosePermit, U := Stroke, S_MIN := 0.0,
     FAULT_A := P401A.TRIP, FAULT_B := P401B.TRIP, MAINT_A := P401A_MAINT, MAINT_B := P401B_MAINT,
     HOLD_A := P401A.CM_HOLD, HOLD_B := P401B.CM_HOLD, ALARM_A := P401A.ALARM, ALARM_B := P401B.ALARM,
     RUNNING_A := P401A_RUNNING, RUNNING_B := P401B_RUNNING, DEFER := FALSE,
     ROTATE_H := ROTATE_H, CHANGEOVER_S := CHANGEOVER_S, STAGGER := STAGGER_P401, INIT_ROT_H := INIT_ROT_H_P401, STAGED := FALSE,
     DT := Clock.DT, RESET := RESET);
P401A_RUN := P401.RUN_A;
P401B_RUN := P401.RUN_B;
P401A_SPEED_SP := P401.SP_A;
P401B_SPEED_SP := P401.SP_B;
P401_DUTY_IS_A := P401.DUTY_IS_A;
P401_ROTATING := P401.ROTATING;
ALM_P401_CHANGEOVER := P401.CHANGEOVER;
ALM_P401_BOTH_FAILED := P401.BOTH_FAILED;

(* ===== 12. backwash permits (C-03-7): the level must hold a worst-case wash above the low alarm (§3.6) ===== *)
IF Lt301Sig.OK AND NOT LSLL301 THEN
  IF LT301 >= PERMIT_ON THEN
    PermitN := TRUE;
  ELSIF LT301 < PERMIT_OFF THEN
    PermitN := FALSE;
  END_IF;
  IF LT301 >= URGENT_ON THEN
    PermitU := TRUE;
  ELSIF LT301 < URGENT_OFF THEN
    PermitU := FALSE;
  END_IF;
ELSE
  PermitN := FALSE;
  PermitU := FALSE;
END_IF;
TX_BW_PERMIT := PermitN;
TX_BW_PERMIT_URGENT := PermitU;

(* ===== 13. alarms (§7.8), TX outputs and ALM_ANY ===== *)
Lt301Hi(PV := LT301, LIMIT := LT301_HI, DEADBAND := LT301_HI_DB, HIGH := TRUE, ENABLE := Lt301Sig.OK,
        DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
Lt301Lo(PV := LT301, LIMIT := LT301_LO, DEADBAND := LEVEL_LO_DB, HIGH := FALSE, ENABLE := Lt301Sig.OK,
        DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
CtLow(PV := LT301, LIMIT := CT_LOW, DEADBAND := LEVEL_LO_DB, HIGH := FALSE, ENABLE := Lt301Sig.OK,
      DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
Ait401Lo(PV := AIT401, LIMIT := AIT401_LO, DEADBAND := CL_DB, HIGH := FALSE, ENABLE := Ait401Sig.OK,
         DELAY := ANALYSER_DELAY, CLR_DELAY := T#0s);
Ait401Hi(PV := AIT401, LIMIT := AIT401_HI, DEADBAND := CL_DB, HIGH := TRUE, ENABLE := Ait401Sig.OK,
         DELAY := ANALYSER_DELAY, CLR_DELAY := T#0s);
Ait402Lo(PV := AIT402, LIMIT := AIT402_LO, DEADBAND := CL_DB, HIGH := FALSE, ENABLE := Ait402Sig.OK,
         DELAY := AIT402_LO_DELAY, CLR_DELAY := T#0s);
Ait402Hi(PV := AIT402, LIMIT := AIT402_HI, DEADBAND := AIT402_HI_DB, HIGH := TRUE, ENABLE := Ait402Sig.OK,
         DELAY := ANALYSER_DELAY, CLR_DELAY := T#0s);
Ait403Lo(PV := AIT403, LIMIT := PH_LO, DEADBAND := PH_DB, HIGH := FALSE, ENABLE := Ait403Sig.OK,
         DELAY := ANALYSER_DELAY, CLR_DELAY := T#0s);
Ait403Hi(PV := AIT403, LIMIT := PH_HI, DEADBAND := PH_DB, HIGH := TRUE, ENABLE := Ait403Sig.OK,
         DELAY := ANALYSER_DELAY, CLR_DELAY := T#0s);
Lt401Lo(PV := LT401, LIMIT := LT401_LO, DEADBAND := LEVEL_LO_DB, HIGH := FALSE, ENABLE := Lt401Sig.OK,
        DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
Pt501Lo(PV := PT501, LIMIT := PT501_LO, DEADBAND := PT501_DB, HIGH := FALSE, ENABLE := Pt501Sig.OK,
        DELAY := PT501_LO_DELAY, CLR_DELAY := T#0s);
Pt501Hi(PV := PT501, LIMIT := PT501_HI, DEADBAND := PT501_DB, HIGH := TRUE, ENABLE := Pt501Sig.OK,
        DELAY := PT501_HI_DELAY, CLR_DELAY := T#0s);
ALM_LT301_HI := Lt301Hi.Q;
ALM_LT301_LO := Lt301Lo.Q;
ALM_CT_LOW := CtLow.Q;
ALM_AIT401_LO := Ait401Lo.Q;
ALM_AIT401_HI := Ait401Hi.Q;
ALM_AIT402_LO := Ait402Lo.Q;
ALM_AIT402_HI := Ait402Hi.Q;
ALM_AIT403_LO := Ait403Lo.Q;
ALM_AIT403_HI := Ait403Hi.Q;
ALM_LT401_LO := Lt401Lo.Q;
ALM_PT501_LO := Pt501Lo.Q;
ALM_PT501_HI := Pt501Hi.Q;

IF Lt301Sig.OK THEN
  TX_LT301 := LT301;
ELSE
  TX_LT301 := LT301_UNKNOWN;
END_IF;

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
