(* PLC-03: the clear well. Permits a backwash while its level is high enough. *)
PROGRAM Clearwell
VAR_INPUT
  LT301 : REAL;
  BW_REQ_IN : BOOL;
END_VAR
VAR_OUTPUT
  BW_PERMIT : BOOL;
  P301_RUN : BOOL;
END_VAR
BW_PERMIT := LT301 > 40.0;
P301_RUN := BW_REQ_IN AND BW_PERMIT;
END_PROGRAM
