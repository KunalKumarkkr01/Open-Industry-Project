(* PLC-01: the intake, as the code outside every PROGRAM (the default controller's own). *)
VAR_INPUT
  LT101 : REAL;
END_VAR
VAR_OUTPUT
  P101_RUN : BOOL;
END_VAR
P101_RUN := LT101 > 80.0;
