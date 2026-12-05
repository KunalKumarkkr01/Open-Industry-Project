(* PLC-02: the filter. Asks PLC-03 for a backwash when the head loss is high, and runs only while PLC-03 allows it
   and the link to PLC-03 is up. *)
PROGRAM Filtration
VAR_INPUT
  DPT201 : REAL;
  CW_ROOM : BOOL;
  LINK_FAULT : BOOL;
END_VAR
VAR_OUTPUT
  BW_REQ : BOOL;
  P202_RUN : BOOL;
END_VAR
BW_REQ := DPT201 > 0.6;
P202_RUN := BW_REQ AND CW_ROOM AND NOT LINK_FAULT;
END_PROGRAM
