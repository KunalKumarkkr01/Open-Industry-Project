(* WTP-B, SKAB comparison variant (docs/wtp/physics-v2.md, "SKAB comparison").

   SKAB's rig runs its pump at one fixed operating point with no control loop. This program holds P-101 at the
   speed that gives SKAB's 125 l/min with T-101 cycling on its valve (WTP-B's normal point, 69.9 % speed), keeps
   XV-201 open and doses at a fixed stroke. The plant part runs in the skab instrument profile, so its transmitters
   carry SKAB's channel artefacts. *)
VAR_INPUT
  LT101 : REAL;
END_VAR
VAR_OUTPUT
  XV101_OPEN : BOOL;
  P101_RUN : BOOL := TRUE;
  P101_SPEED_SP : REAL := 69.9;
  XV201_OPEN : BOOL := TRUE;
  P302_RUN : BOOL := TRUE;
  P302_SPEED_SP : REAL := 50.0;
END_VAR

IF LT101 < 55.0 THEN
  XV101_OPEN := TRUE;
ELSIF LT101 > 65.0 THEN
  XV101_OPEN := FALSE;
END_IF;
P101_RUN := TRUE;
P101_SPEED_SP := 69.9;
XV201_OPEN := TRUE;
P302_RUN := TRUE;
