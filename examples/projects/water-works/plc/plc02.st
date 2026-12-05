(* WTP-3 water treatment works, PLC-02: filtration (docs/wtp3/contract.md §7.3).

   PROGRAM Filtration, the one instance on PLC02's task T02 (K1), so its tags are PLC02::<name>. Its declarations are
   the tag table's (examples/projects/water-works/wwTags.json, the gate src/core/wwTags.test.ts).

   SCAFFOLD STUB (W0). It drives the heartbeat, the §8.2 initial link values and the §7.6 start state: both filters in
   service (step 0, inlet and outlet valves open). It watches links 12 and 23. The control of §7.3 replaces everything
   below the declarations (W2). *)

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
VAR
  Hb : HEARTBEAT_TX;
  Link12 : LINK_RX;
  Link23 : LINK_RX;
END_VAR

(* links 12 and 23: one heartbeat per link out (§8.1), freshness in (§8.3) *)
Hb();
TX_HB_L12 := Hb.HB;
TX_HB_L23 := Hb.HB;
Link12(HB := RX01_HB, STALE_S := LINK_STALE_S);
Link23(HB := RX03_HB, STALE_S := LINK_STALE_S);
ALM_LINK12 := Link12.ALM;
ALM_LINK23 := Link23.ALM;

(* the §8.2 initial link values *)
TX_FLOW_LIMIT := 60.0;
TX_BW_ACTIVE_L12 := FALSE;
TX_BW_ACTIVE_L23 := FALSE;
TX_BW_REQ := FALSE;

(* the §7.6 start state: both filters in service, step 0: influent and outlet open, the rest shut *)
XV210A_OPEN := TRUE;
XV211A_OPEN := TRUE;
XV210B_OPEN := TRUE;
XV211B_OPEN := TRUE;
BW_STEP_A := 0;
BW_STEP_B := 0;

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
