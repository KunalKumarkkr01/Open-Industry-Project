(* WTP-3 water treatment works, PLC-01: intake, coagulation and flocculation (docs/wtp3/contract.md §7.2,
   docs/wtp3/control.md).

   PLC-01's code is top-level code, the default controller's instance Main on task T01 (K1), so its tags carry no
   controller name. Its declarations are the tag table's (examples/projects/water-works/wwTags.json, the gate
   src/core/wwTags.test.ts): a command is a VAR_OUTPUT and a transmitter a VAR_INPUT (K5). It reads only
   transmitters, switches, feedbacks, HMI inputs and the RX link inputs, never a TRUTH_ or SIM_ tag.

   Sections, in scan order:
     1. clock and start state   the INIT_ inputs, read on the first scan only (§7.6)
     2. links 12 and 13         heartbeats out, freshness in, the stored RX values and their fallbacks (§8)
     3. signal faults           ALM_<TAG>_FAULT for every transmitter used (§7.8)
     4. flow setpoint           FLOW_SP = min(clamp(production setpoint, 30, 60), flow limit) (§7.2)
     5. high-level protection   LSHH101 and T-101 high-high (C-01-1), the hardwired clear-well high-high (C-01-2a)
     6. intake no-flow          C-01-3 and the process no-flow rule of §7.1
     7. machine monitors        P-101A/B, M-103, P-102 (§7.1, §7.7)
     8. coagulant failure       C-01-4
     9. works stop              C-01-4, C-01-7, the P-101 process no-flow, both intake pumps failed
    10. intake permissive       C-01-2
    11. intake flow loop        FT101 to the duty P-101 speed (§7.2)
    12. duty/standby            P-101 (§7.1)
    13. coagulant dosing        flow-paced alum (§7.2)
    14. flocculator             fixed speed while the intake runs and 10 min after (C-01-6)
    15. raw inlet valve         XV-101 hysteresis and its fail-safe closing (C-01-1)
    16. alarms, TX outputs and ALM_ANY *)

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
  ALM_COAG_FAIL : BOOL;  (* FT102 < 50 % for 15 min; or LT102 < 5 %; or ALM_P102_TRIP; or P102_MAINT for 5 min *)
  ALM_LT102_LO : BOOL;  (* LT102 < 15 % *)
  ALM_CW_HH_HW : BOOL;  (* LSHH301_HW *)
END_VAR

VAR CONSTANT
  (* §7.6 compiled start values, used when the matching INIT_ input is negative *)
  FLOW_SP_DEFAULT : REAL := 32.2;      (* D(0) at scale 1.0, m3/h *)
  P101_SPEED_DEFAULT : REAL := 73.8;   (* §3.2: 32.2 m3/h with T-101 at 1.8 m, % *)
  STAGGER_P101 : REAL := 0.0;          (* §7.1: P-101 rotates first at ROTATE_H, after P-401 and P-501 *)

  (* transmitter spans (§6.2) *)
  PCT_SPAN : REAL := 100.0;
  FT101_SPAN : REAL := 100.0;          (* m3/h *)
  AIT101_SPAN : REAL := 100.0;         (* NTU *)
  FT102_SPAN : REAL := 6.0;            (* L/h *)
  P101_CUR_SPAN : REAL := 15.0;        (* A *)
  M103_CUR_SPAN : REAL := 2.0;         (* A *)
  VIB_SPAN : REAL := 20.0;             (* mm/s *)
  HF_SPAN : REAL := 5.0;               (* g *)
  TBRG_SPAN : REAL := 150.0;           (* °C *)
  GMF_SPAN : REAL := 10.0;             (* mm/s *)

  (* flow setpoint (§7.2, §8.2) *)
  PROD_MIN : REAL := 30.0;
  PROD_MAX : REAL := 60.0;
  FLOW_LIMIT_INIT : REAL := 60.0;
  FLOW_LIMIT_STALE : REAL := 36.0;     (* a filter may be out: the N-1 rate (§3.4) *)
  PROD_SP_STALE : REAL := 45.0;        (* the average day, after the last fresh value has been held 10 min *)
  PROD_SP_HOLD_S : REAL := 600.0;
  LT301_INIT : REAL := 75.0;

  (* intake permissive (C-01-2) *)
  LT101_STOP : REAL := 25.0;           (* air is drawn in below 23 % (§3.2, ANSI/HI 9.8 submergence) *)
  LT101_RESTART : REAL := 30.0;
  FLOW_SP_STOP : REAL := 20.0;         (* m3/h: below it the intake stops *)
  FLOW_SP_RESTART : REAL := 25.0;
  CW_HH_CLEAR : REAL := 90.0;          (* C-01-2a: HW_HIGH clears itself once a fresh LT301 is below this *)

  (* intake flow loop (§7.2): the flow follows the speed within the 10 s VFD ramp, so the loop is ramp-limited; SIMC
     for a first-order process with tau about 5 s gives Ti 15-20 s *)
  FLOW_KP : REAL := 0.4;               (* % per m3/h *)
  FLOW_TI : REAL := 15.0;              (* s *)
  P101_SPEED_MIN : REAL := 70.0;       (* shut-off head 7.35 m at 70 % (§3.2) *)
  P101_SPEED_MAX : REAL := 100.0;
  START_HOLD : TIME := T#20s;          (* the PI holds its start value while the VFD ramps up *)
  VFD_RAMP_DOWN_S : REAL := 10.0;

  (* intake no-flow (C-01-3): the model flow from §3.2's curves, H = 15 s^2 - 7.14e-4 Q^2 against
     H_sys = (8.3 - z_T101) + 9.1e-4 Q^2, with z_T101 = 0.03 x LT101 % *)
  PUMP_H0 : REAL := 15.0;              (* m, shut-off head at full speed *)
  FLOC_INLET_M : REAL := 8.3;          (* m above the floor *)
  T101_M_PER_PCT : REAL := 0.03;       (* 3.0 m span *)
  CURVES_K : REAL := 1.624E-3;         (* 7.14e-4 + 9.1e-4, m per (m3/h)^2 *)
  NOFLOW_RUN : TIME := T#20s;
  NOFLOW_SPEED : REAL := 80.0;         (* % *)
  NOFLOW_FRACTION : REAL := 0.2;
  NOFLOW_DELAY : TIME := T#10s;
  PROCESS_NOFLOW_S : LREAL := 600.0;   (* §7.1: a second no-flow within 10 min is the process, not the pump *)

  (* condition limits, ISO 10816-7 category I for P-101; AGMA 6000-B96 practice for M-103 (§7.7) *)
  CAT1_VEL_HI : REAL := 4.0;
  CAT1_VEL_TRIP : REAL := 6.6;
  CAT1_DELAY_S : REAL := 60.0;
  HF_HI : REAL := 1.0;
  TBRG_HI : REAL := 85.0;
  TBRG_TRIP : REAL := 95.0;
  M103_VEL_HI : REAL := 4.5;
  M103_VEL_DELAY_S : REAL := 60.0;
  M103_GMF_HI : REAL := 1.5;
  M103_GMF_DELAY_S : REAL := 300.0;

  (* coagulant (§3.3, §7.2): stroke % = dose x flow / 32. P-102 delivers 5.0 L/h of 640 g/L alum at 100 %, so
     3200 g/h, and a dose of 1 mg/L at 1 m3/h is 1 g/h *)
  DOSE_BASE : REAL := 5.0;             (* mg/L, the jar-test line D = 5 + 1.0 x NTU *)
  DOSE_PER_NTU : REAL := 1.0;
  DOSE_MIN : REAL := 8.0;
  DOSE_MAX : REAL := 40.0;
  P102_DOSE_PER_PCT : REAL := 32.0;    (* (mg/L x m3/h) per % stroke *)
  P102_LPH_PER_PCT : REAL := 0.05;     (* 5.0 L/h at 100 % *)
  STROKE_MAX : REAL := 100.0;
  DOSE_LO_FRACTION : REAL := 0.8;      (* C-01-4 *)
  DOSE_LO_CLEAR : REAL := 0.05;        (* clears above 85 % *)
  DOSE_LO_DELAY : TIME := T#300s;
  DOSE_LO_CLR_DELAY : TIME := T#60s;
  DOSE_FAIL_FRACTION : REAL := 0.5;
  DOSE_FAIL_DELAY : TIME := T#15m;
  DOSE_EXPECT_MIN : REAL := 0.05;      (* L/h: below it the ratio is not judged *)
  LT102_EMPTY : REAL := 5.0;
  (* P-102 is the only coagulant pump. Locked out, the dose in T-103 decays with its residence time (0.5-1 h); after
     5 min the filtered water is still under 0.3 NTU at 10 NTU raw and the peak flow (docs/wtp3/scenarios-int.md,
     R-W2-4). After that the works stops. *)
  P102_LOCKOUT_DELAY : TIME := T#5m;

  (* flocculator (C-01-6) *)
  FLOC_RUN_ON : TIME := T#10m;

  (* raw inlet valve (§7.2, C-01-1) *)
  LT101_OPEN : REAL := 40.0;
  LT101_CLOSE : REAL := 85.0;
  NO_PUMP_CLOSE : TIME := T#60s;

  (* alarms (§7.8) *)
  LEVEL_DELAY : TIME := T#60s;
  LT101_LL_DB : REAL := 2.0;
  LT101_HH : REAL := 90.0;
  LT101_HH_CLEAR : REAL := 88.0;
  LT101_HH_DELAY : TIME := T#10s;
  AIT101_HH : REAL := 30.0;            (* NTU: beyond direct filtration (§3.5) *)
  AIT101_HH_DB : REAL := 5.0;          (* restart below 25 NTU *)
  AIT101_HH_DELAY : TIME := T#600s;
  LT102_LO : REAL := 15.0;
  LT102_LO_DB : REAL := 2.0;
  CW_HH_DELAY : TIME := T#2s;
END_VAR
VAR
  Clock : SCAN_CLOCK;
  FlowInit : REAL;
  SpeedInit : REAL;

  Hb : HEARTBEAT_TX;
  Link12 : LINK_RX;
  Link13 : LINK_RX;
  RxFlowLimit : LINK_REAL;
  RxBwActive : LINK_BOOL;
  RxProdSp : LINK_REAL;
  RxLt301 : LINK_REAL;
  RxDisinfFail : LINK_BOOL;

  Lt101Sig : SIGNAL_FAULT;
  Ft101Sig : SIGNAL_FAULT;
  Ait101Sig : SIGNAL_FAULT;
  Ft102Sig : SIGNAL_FAULT;
  Lt102Sig : SIGNAL_FAULT;

  FlowSp : REAL;
  Hh101Trip : BOOL;
  Lt101HhCause : BOOL;
  Lt101HhFor : TON;
  Lt101HhLatch : BOOL;
  HwHigh : BOOL;
  CwHhFor : TON;
  CwHhLatch : BOOL;

  DutySpeed : REAL;
  DutyRunning : BOOL;
  DutyRunLong : TON;
  LastDutyIsA : BOOL := TRUE;
  ExpectedFlow : REAL;
  NoFlowFor : TON;
  NoFlowEdge : R_TRIG;
  NoFlowAgeS : LREAL := 1.0E9;
  TripA : BOOL;
  TripB : BOOL;
  NoFlowLatch : BOOL;
  LowFlowLatch : BOOL;

  P101A : MOTOR_MON;
  P101B : MOTOR_MON;
  M103 : MOTOR_MON;
  P102 : MOTOR_MON;

  ExpectedDose : REAL;
  DoseRatio : REAL;
  DoseJudged : BOOL;
  DoseLo : ALARM_LIMIT;
  DoseFailFor : TON;
  CoagFail : ALARM_LATCH;
  P102LockedFor : TON;
  DisinfStop : BOOL;
  WorksStop : BOOL;

  LowLevelStop : BOOL;
  FlowTooLow : BOOL;
  Ait101Hh : ALARM_LIMIT;
  Permissive : BOOL;
  Started : TON;
  FlowPi : PI_AW;

  P101 : DUTY_STANDBY;
  IntakeRunning : BOOL;

  DoseSp : REAL := 10.0;
  PaceFlow : REAL;

  FlocRunOn : TOF;

  InletDemand : BOOL := TRUE;
  NoPumpFor : TON;
  InletBlocked : BOOL;

  Lt101Ll : ALARM_LIMIT;
  Lt102Lo : ALARM_LIMIT;
END_VAR

(* ===== 1. clock and start state ===== *)
Clock();
IF Clock.FIRST THEN
  FlowInit := INIT_OR(INIT_FLOW_SP, FLOW_SP_DEFAULT);
  SpeedInit := INIT_OR(INIT_P101_SPEED, P101_SPEED_DEFAULT);
END_IF;

(* ===== 2. links 12 and 13: one heartbeat per link out (§8.1), freshness in (§8.3) ===== *)
Hb();
TX_HB_L12 := Hb.HB;
TX_HB_L13 := Hb.HB;
Link12(HB := RX02_HB, STALE_S := LINK_STALE_S);
Link13(HB := RX03_HB, STALE_S := LINK_STALE_S);
ALM_LINK12 := Link12.ALM;
ALM_LINK13 := Link13.ALM;
RxFlowLimit(IN := RX02_FLOW_LIMIT, FRESH := Link12.FRESH, HEALTHY := Link12.HEALTHY,
            INIT := FLOW_LIMIT_INIT, FALLBACK := FLOW_LIMIT_STALE, HOLD_S := 0.0);
(* stale: true, so a planned P-101 rotation waits rather than overlap a wash it cannot see *)
RxBwActive(IN := RX02_BW_ACTIVE, FRESH := Link12.FRESH, HEALTHY := Link12.HEALTHY,
           INIT := FALSE, FALLBACK := TRUE, HOLD_LAST := FALSE);
RxProdSp(IN := RX03_PROD_SP, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY,
         INIT := FlowInit, FALLBACK := PROD_SP_STALE, HOLD_S := PROD_SP_HOLD_S);
(* stale: not used; only RESET clears HW_HIGH then (C-01-2a) *)
RxLt301(IN := RX03_LT301, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY,
        INIT := LT301_INIT, FALLBACK := LT301_INIT, HOLD_S := 0.0);
RxDisinfFail(IN := RX03_DISINF_FAIL, FRESH := Link13.FRESH, HEALTHY := Link13.HEALTHY,
             INIT := FALSE, FALLBACK := FALSE, HOLD_LAST := TRUE);

(* ===== 3. signal faults ===== *)
Lt101Sig(PV := LT101, GOOD := LT101_Q, LO := 0.0, HI := PCT_SPAN, INHIBIT := FALSE, RESET := RESET);
Ft101Sig(PV := FT101, GOOD := FT101_Q, LO := 0.0, HI := FT101_SPAN, INHIBIT := FALSE, RESET := RESET);
Ait101Sig(PV := AIT101, GOOD := AIT101_Q, LO := 0.0, HI := AIT101_SPAN, INHIBIT := FALSE, RESET := RESET);
Ft102Sig(PV := FT102, GOOD := FT102_Q, LO := 0.0, HI := FT102_SPAN, INHIBIT := FALSE, RESET := RESET);
Lt102Sig(PV := LT102, GOOD := LT102_Q, LO := 0.0, HI := PCT_SPAN, INHIBIT := FALSE, RESET := RESET);
ALM_LT101_FAULT := Lt101Sig.FAULT;
ALM_FT101_FAULT := Ft101Sig.FAULT;
ALM_AIT101_FAULT := Ait101Sig.FAULT;
ALM_FT102_FAULT := Ft102Sig.FAULT;
ALM_LT102_FAULT := Lt102Sig.FAULT;

(* ===== 4. flow setpoint (§7.2): the production PLC-03 asks for, within the limit the filters accept ===== *)
FlowSp := MIN(LIMIT(PROD_MIN, RxProdSp.OUT, PROD_MAX), RxFlowLimit.OUT);
FLOW_SP := FlowSp;

(* ===== 5. high-level protection =====
   LSHH101 closes XV-101 at once and latches until RESET with the switch clear. ALM_LT101_HH (LT101 over 90 % or the
   switch, 10 s) latches too and also closes XV-101. The hardwired clear-well high-high latches HW_HIGH, which stops
   the intake; it clears on RESET, or by itself once a fresh LT301 reads below 90 %: v1 restarted as soon as the
   switch dropped, and cycled the intake at 97 % (C15). While link 13 is stale only RESET clears it. *)
IF RESET AND NOT LSHH101 THEN
  Hh101Trip := FALSE;
END_IF;
IF LSHH101 THEN
  Hh101Trip := TRUE;
END_IF;
Lt101HhCause := (Lt101Sig.OK AND LT101 > LT101_HH) OR LSHH101;
Lt101HhFor(IN := Lt101HhCause, PT := LT101_HH_DELAY);
IF RESET AND NOT LSHH101 AND NOT (Lt101Sig.OK AND LT101 >= LT101_HH_CLEAR) THEN
  Lt101HhLatch := FALSE;
END_IF;
IF Lt101HhFor.Q THEN
  Lt101HhLatch := TRUE;
END_IF;
ALM_LT101_HH := Lt101HhLatch;

IF NOT LSHH301_HW AND (RESET OR (Link13.HEALTHY AND RxLt301.OUT < CW_HH_CLEAR)) THEN
  HwHigh := FALSE;
  CwHhLatch := FALSE;
END_IF;
IF LSHH301_HW THEN
  HwHigh := TRUE;
END_IF;
CwHhFor(IN := LSHH301_HW, PT := CW_HH_DELAY);
IF CwHhFor.Q THEN
  CwHhLatch := TRUE;
END_IF;
ALM_CW_HH_HW := CwHhLatch;

(* ===== 6. intake no-flow (C-01-3), judged on last scan's duty so its trip reaches the monitor this scan =====
   The model flow solves §3.2's pump and system curves at the duty's speed and the T-101 level; a pump that has run
   20 s at 80 % or more and delivers under a fifth of it for 10 s is running dry (HI 9.6.1). The first trips the duty
   and changes over; a second within 10 min of that changeover is the process, not the pump: ALM_P101_LOWFLOW latches,
   the second pump is not tripped, and the works stops until RESET (§7.1). *)
IF P101_DUTY_IS_A THEN
  DutySpeed := P101A_SPEED_SP;
  DutyRunning := P101A_RUNNING;
ELSE
  DutySpeed := P101B_SPEED_SP;
  DutyRunning := P101B_RUNNING;
END_IF;
ExpectedFlow := SQRT(MAX(0.0, PUMP_H0 * (DutySpeed / 100.0) * (DutySpeed / 100.0) - FLOC_INLET_M
                + T101_M_PER_PCT * Lt101Sig.VALUE) / CURVES_K);
(* a changeover restarts the judgement on the new duty: its feedback may follow the old one's without a gap *)
DutyRunLong(IN := DutyRunning AND P101_DUTY_IS_A = LastDutyIsA, PT := NOFLOW_RUN);
LastDutyIsA := P101_DUTY_IS_A;
NoFlowFor(IN := DutyRunLong.Q AND DutySpeed >= NOFLOW_SPEED AND Ft101Sig.OK
               AND FT101 < NOFLOW_FRACTION * ExpectedFlow, PT := NOFLOW_DELAY);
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
    TripA := P101_DUTY_IS_A;
    TripB := NOT P101_DUTY_IS_A;
  END_IF;
END_IF;
ALM_P101_NOFLOW := NoFlowLatch;
ALM_P101_LOWFLOW := LowFlowLatch;

(* ===== 7. machine monitors ===== *)
P101A(RUN_CMD := P101A_RUN, RUNNING := P101A_RUNNING, FLT := P101A_FLT, MAINT := P101A_MAINT, RESET := RESET,
      EXT_TRIP := TripA, DOL := FALSE, RAMP_DOWN_S := VFD_RAMP_DOWN_S,
      HAS_CUR := TRUE, CUR := P101A_CUR, CUR_Q := P101A_CUR_Q, CUR_SPAN := P101_CUR_SPAN,
      HAS_VEL := TRUE, VEL := P101A_VIB_VEL, VEL_Q := P101A_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
      VEL_HI := CAT1_VEL_HI, VEL_DELAY_S := CAT1_DELAY_S, VEL_TRIP := CAT1_VEL_TRIP,
      HAS_HF := TRUE, HF := P101A_VIB_HF, HF_Q := P101A_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := CAT1_DELAY_S,
      HAS_TBRG := TRUE, TBRG := P101A_TBRG, TBRG_Q := P101A_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
      TBRG_HI := TBRG_HI, TBRG_DELAY_S := CAT1_DELAY_S, TBRG_TRIP := TBRG_TRIP,
      HAS_GMF := FALSE, DT := Clock.DT);
P101B(RUN_CMD := P101B_RUN, RUNNING := P101B_RUNNING, FLT := P101B_FLT, MAINT := P101B_MAINT, RESET := RESET,
      EXT_TRIP := TripB, DOL := FALSE, RAMP_DOWN_S := VFD_RAMP_DOWN_S,
      HAS_CUR := TRUE, CUR := P101B_CUR, CUR_Q := P101B_CUR_Q, CUR_SPAN := P101_CUR_SPAN,
      HAS_VEL := TRUE, VEL := P101B_VIB_VEL, VEL_Q := P101B_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
      VEL_HI := CAT1_VEL_HI, VEL_DELAY_S := CAT1_DELAY_S, VEL_TRIP := CAT1_VEL_TRIP,
      HAS_HF := TRUE, HF := P101B_VIB_HF, HF_Q := P101B_VIB_HF_Q, HF_SPAN := HF_SPAN, HF_HI := HF_HI, HF_DELAY_S := CAT1_DELAY_S,
      HAS_TBRG := TRUE, TBRG := P101B_TBRG, TBRG_Q := P101B_TBRG_Q, TBRG_SPAN := TBRG_SPAN,
      TBRG_HI := TBRG_HI, TBRG_DELAY_S := CAT1_DELAY_S, TBRG_TRIP := TBRG_TRIP,
      HAS_GMF := FALSE, DT := Clock.DT);
(* M-103 has no vibration trip (§7.7: no ISO class for a 0.37 kW gear unit); its VFD's overload gives M103_FLT *)
M103(RUN_CMD := M103_RUN, RUNNING := M103_RUNNING, FLT := M103_FLT, MAINT := M103_MAINT, RESET := RESET,
     EXT_TRIP := FALSE, DOL := FALSE, RAMP_DOWN_S := VFD_RAMP_DOWN_S,
     HAS_CUR := TRUE, CUR := M103_CUR, CUR_Q := M103_CUR_Q, CUR_SPAN := M103_CUR_SPAN,
     HAS_VEL := TRUE, VEL := M103_VIB_VEL, VEL_Q := M103_VIB_VEL_Q, VEL_SPAN := VIB_SPAN,
     VEL_HI := M103_VEL_HI, VEL_DELAY_S := M103_VEL_DELAY_S, VEL_TRIP := 0.0,
     HAS_HF := FALSE, HAS_TBRG := FALSE,
     HAS_GMF := TRUE, GMF := M103_VIB_GMF, GMF_Q := M103_VIB_GMF_Q, GMF_SPAN := GMF_SPAN,
     GMF_HI := M103_GMF_HI, GMF_DELAY_S := M103_GMF_DELAY_S, DT := Clock.DT);
(* the metering pump publishes no current and carries no condition sensors: its trip is the run feedback (P19) *)
P102(RUN_CMD := P102_RUN, RUNNING := P102_RUNNING, FLT := FALSE, MAINT := P102_MAINT, RESET := RESET,
     EXT_TRIP := FALSE, DOL := TRUE, RAMP_DOWN_S := 0.0,
     HAS_CUR := FALSE, HAS_VEL := FALSE, HAS_HF := FALSE, HAS_TBRG := FALSE, HAS_GMF := FALSE, DT := Clock.DT);
ALM_P101A_TRIP := P101A.TRIP;
ALM_P101A_CM_FAULT := P101A.CM_FAULT;
ALM_P101A_VIB_HI := P101A.VIB_HI;
ALM_P101A_HF_HI := P101A.HF_HI_ALM;
ALM_P101A_TBRG_HI := P101A.TBRG_HI_ALM;
ALM_P101B_TRIP := P101B.TRIP;
ALM_P101B_CM_FAULT := P101B.CM_FAULT;
ALM_P101B_VIB_HI := P101B.VIB_HI;
ALM_P101B_HF_HI := P101B.HF_HI_ALM;
ALM_P101B_TBRG_HI := P101B.TBRG_HI_ALM;
ALM_M103_TRIP := M103.TRIP;
ALM_M103_CM_FAULT := M103.CM_FAULT;
ALM_M103_VIB_HI := M103.VIB_HI;
ALM_M103_GMF_HI := M103.GMF_HI_ALM;
ALM_P102_TRIP := P102.TRIP;
P101A_CM_HOLD := P101A.CM_HOLD;
P101B_CM_HOLD := P101B.CM_HOLD;
M103_CM_HOLD := M103.CM_HOLD;

(* ===== 8. coagulant failure (C-01-4) =====
   FT102 verifies the stroke the PLC sets: diaphragm wear shows as FT102 falling at an unchanged stroke (§5.1).
   Under 80 % of the expected flow for 5 min: ALM_P102_DOSE_LO. Under 50 % for 15 min, T-102 empty, P-102 tripped,
   or P-102 locked out (P102_MAINT) for 5 min: ALM_COAG_FAIL, a works stop, since untreated water must not reach
   direct filters. It restarts after RESET once the cause has gone. A bad FT102 alarms only. *)
ExpectedDose := P102_SPEED_SP * P102_LPH_PER_PCT;
DoseJudged := P102_RUNNING AND Ft102Sig.OK AND ExpectedDose > DOSE_EXPECT_MIN;
DoseRatio := FT102 / MAX(ExpectedDose, DOSE_EXPECT_MIN);
DoseLo(PV := DoseRatio, LIMIT := DOSE_LO_FRACTION, DEADBAND := DOSE_LO_CLEAR, HIGH := FALSE, ENABLE := DoseJudged,
       DELAY := DOSE_LO_DELAY, CLR_DELAY := DOSE_LO_CLR_DELAY);
ALM_P102_DOSE_LO := DoseLo.Q;
DoseFailFor(IN := DoseJudged AND DoseRatio < DOSE_FAIL_FRACTION, PT := DOSE_FAIL_DELAY);
P102LockedFor(IN := P102_MAINT, PT := P102_LOCKOUT_DELAY);
CoagFail(COND := DoseFailFor.Q OR (Lt102Sig.OK AND LT102 < LT102_EMPTY) OR P102.TRIP OR P102LockedFor.Q,
         DELAY := T#0s, RESET := RESET);
ALM_COAG_FAIL := CoagFail.Q;

(* ===== 9. works stop: coagulation failed, disinfection failed (C-01-7, until RESET on both PLCs), the P-101 process
   no-flow, or both intake pumps failed ===== *)
IF RESET AND NOT RxDisinfFail.OUT THEN
  DisinfStop := FALSE;
END_IF;
IF RxDisinfFail.OUT THEN
  DisinfStop := TRUE;
END_IF;
WorksStop := CoagFail.Q OR DisinfStop OR LowFlowLatch OR P101.BOTH_FAILED;
WORKS_STOP := WorksStop;

(* ===== 10. intake permissive (C-01-2), each limit with a restart margin so a level on a limit does not chatter ===== *)
IF NOT Lt101Sig.OK OR LT101 < LT101_STOP THEN
  LowLevelStop := TRUE;
ELSIF LT101 > LT101_RESTART THEN
  LowLevelStop := FALSE;
END_IF;
IF FlowSp < FLOW_SP_STOP THEN
  FlowTooLow := TRUE;
ELSIF FlowSp >= FLOW_SP_RESTART THEN
  FlowTooLow := FALSE;
END_IF;
(* C-01-5: over 30 NTU for 10 min stops the intake until it has been under 25 NTU for 10 min; a bad AIT101 holds
   the last good reading, so it neither starts nor ends the stop *)
Ait101Hh(PV := Ait101Sig.VALUE, LIMIT := AIT101_HH, DEADBAND := AIT101_HH_DB, HIGH := TRUE, ENABLE := TRUE,
         DELAY := AIT101_HH_DELAY, CLR_DELAY := AIT101_HH_DELAY);
ALM_AIT101_HH := Ait101Hh.Q;
Permissive := NOT LowLevelStop AND NOT HwHigh AND NOT Ait101Hh.Q AND NOT FlowTooLow AND NOT WorksStop;

(* ===== 11. intake flow loop (§7.2): FT101 to the duty speed; it holds its start value for 20 s after each start
   while the VFD ramps, and keeps running through a changeover. A bad FT101 holds the last good speed. ===== *)
Started(IN := Permissive, PT := START_HOLD);
FlowPi(SP := FlowSp, PV := Ft101Sig.VALUE, KP := FLOW_KP, TI := FLOW_TI, DT := Clock.DT,
       OUT_MIN := P101_SPEED_MIN, OUT_MAX := P101_SPEED_MAX,
       RUN := Started.Q AND Ft101Sig.OK, TRACK := Clock.FIRST, TRACK_VAL := SpeedInit);

(* ===== 12. duty/standby (§7.1): a planned rotation waits for a wash to end ===== *)
P101(RUN_REQ := Permissive, U := FlowPi.OUT, S_MIN := P101_SPEED_MIN,
     FAULT_A := P101A.TRIP, FAULT_B := P101B.TRIP, MAINT_A := P101A_MAINT, MAINT_B := P101B_MAINT,
     HOLD_A := P101A.CM_HOLD, HOLD_B := P101B.CM_HOLD, ALARM_A := P101A.ALARM, ALARM_B := P101B.ALARM,
     RUNNING_A := P101A_RUNNING, RUNNING_B := P101B_RUNNING, DEFER := RxBwActive.OUT,
     ROTATE_H := ROTATE_H, CHANGEOVER_S := CHANGEOVER_S, STAGGER := STAGGER_P101, INIT_ROT_H := INIT_ROT_H_P101, STAGED := FALSE,
     DT := Clock.DT, RESET := RESET);
P101A_RUN := P101.RUN_A;
P101B_RUN := P101.RUN_B;
P101A_SPEED_SP := P101.SP_A;
P101B_SPEED_SP := P101.SP_B;
P101_DUTY_IS_A := P101.DUTY_IS_A;
P101_ROTATING := P101.ROTATING;
ALM_P101_CHANGEOVER := P101.CHANGEOVER;
ALM_P101_BOTH_FAILED := P101.BOTH_FAILED;
IntakeRunning := P101A_RUNNING OR P101B_RUNNING;

(* ===== 13. coagulant dosing (§7.2): flow-paced alum on the jar-test line, open loop; FT102 verifies it.
   A bad AIT101 holds the last good dose; a bad FT101 paces on FLOW_SP. ===== *)
IF Ait101Sig.OK THEN
  DoseSp := LIMIT(DOSE_MIN, DOSE_BASE + DOSE_PER_NTU * AIT101, DOSE_MAX);
END_IF;
IF Ft101Sig.OK THEN
  PaceFlow := FT101;
ELSE
  PaceFlow := FlowSp;
END_IF;
P102_RUN := IntakeRunning AND P102.AVAILABLE;
IF P102_RUN THEN
  P102_SPEED_SP := LIMIT(0.0, DoseSp * PaceFlow / P102_DOSE_PER_PCT, STROKE_MAX);
ELSE
  P102_SPEED_SP := 0.0;
END_IF;

(* ===== 14. flocculator (C-01-6): a fixed speed, so G falls in cold water as it really does (§3.3, P9). It runs while
   an intake pump runs and for 10 min after; a trip leaves the intake running (in-line coagulation still works). ===== *)
FlocRunOn(IN := IntakeRunning, PT := FLOC_RUN_ON);
M103_RUN := FlocRunOn.Q AND M103.AVAILABLE;
IF M103_RUN THEN
  M103_SPEED_SP := FLOC_SPEED_SP;
ELSE
  M103_SPEED_SP := 0.0;
END_IF;

(* ===== 15. raw inlet valve (C-01-1): open below 40 %, shut above 85 %. It closes, fail-safe, on a bad LT101, on
   LSHH101 or the T-101 high-high, and when no intake pump has run for 60 s, so a stopped intake cannot overflow
   T-101 on a stuck transmitter. The exception is the low-level stop: T-101 must refill for the intake to restart,
   and LSHH101 still covers a transmitter stuck low. ===== *)
IF Lt101Sig.OK THEN
  IF LT101 < LT101_OPEN THEN
    InletDemand := TRUE;
  ELSIF LT101 > LT101_CLOSE THEN
    InletDemand := FALSE;
  END_IF;
END_IF;
NoPumpFor(IN := NOT IntakeRunning, PT := NO_PUMP_CLOSE);
InletBlocked := NOT Lt101Sig.OK OR Hh101Trip OR Lt101HhLatch OR (NoPumpFor.Q AND NOT LowLevelStop);
XV101_OPEN := InletDemand AND NOT InletBlocked;

(* ===== 16. alarms (§7.8), TX outputs and ALM_ANY ===== *)
Lt101Ll(PV := LT101, LIMIT := LT101_STOP, DEADBAND := LT101_LL_DB, HIGH := FALSE, ENABLE := Lt101Sig.OK,
        DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
Lt102Lo(PV := LT102, LIMIT := LT102_LO, DEADBAND := LT102_LO_DB, HIGH := FALSE, ENABLE := Lt102Sig.OK,
        DELAY := LEVEL_DELAY, CLR_DELAY := T#0s);
ALM_LT101_LL := Lt101Ll.Q;
ALM_LT102_LO := Lt102Lo.Q;

(* the intake flow, to confirm the filter limit before a wash; its last good value while FT101 is bad *)
TX_FT101 := Ft101Sig.VALUE;
TX_FLOW_LIMIT := RxFlowLimit.OUT;
TX_INTAKE_RUN := IntakeRunning;

ALM_ANY := ALM_LT101_FAULT OR ALM_FT101_FAULT OR ALM_AIT101_FAULT OR ALM_FT102_FAULT
  OR ALM_LT102_FAULT OR ALM_P101A_CM_FAULT OR ALM_P101A_VIB_HI OR ALM_P101A_HF_HI
  OR ALM_P101A_TBRG_HI OR ALM_P101B_CM_FAULT OR ALM_P101B_VIB_HI OR ALM_P101B_HF_HI
  OR ALM_P101B_TBRG_HI OR ALM_M103_CM_FAULT OR ALM_M103_VIB_HI OR ALM_M103_GMF_HI
  OR ALM_P101A_TRIP OR ALM_P101B_TRIP OR ALM_M103_TRIP OR ALM_P102_TRIP
  OR ALM_P101_CHANGEOVER OR ALM_P101_BOTH_FAILED OR ALM_P101_NOFLOW OR ALM_P101_LOWFLOW
  OR ALM_LINK12 OR ALM_LINK13 OR ALM_LT101_LL OR ALM_LT101_HH
  OR ALM_AIT101_HH OR ALM_P102_DOSE_LO OR ALM_COAG_FAIL OR ALM_LT102_LO
  OR ALM_CW_HH_HW;
