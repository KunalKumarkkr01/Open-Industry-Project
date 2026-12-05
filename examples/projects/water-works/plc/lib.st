(* WTP-3 water treatment works: the function blocks the three controllers share (docs/wtp3/contract.md §7, §8.3).

   Every controller compiles this file and keeps its own instances, on memory of its own. Nothing here passes data
   between controllers (K3): values cross only through the ww.link parts.

   SCAFFOLD (W0): HEARTBEAT_TX and LINK_RX are complete. The control lead (W2) adds ALARM_LIMIT, SIGNAL_FAULT, PI_AW,
   DUTY_STANDBY and MOTOR_MON here. *)

(* A link heartbeat (§8.1): counts 1, 2, ... 9999, 1, ..., one step on every call, and is never 0.
   In: nothing. Out: HB, the count to publish as each of the PLC's TX_HB_L<nm> (one per link, §8.1).
   Example: Hb(); TX_HB_L12 := Hb.HB; TX_HB_L13 := Hb.HB; on every scan, so a receiver sees a new value each scan while the link is up. *)
FUNCTION_BLOCK HEARTBEAT_TX
VAR_OUTPUT
  HB : INT;
END_VAR
IF HB >= 9999 OR HB < 1 THEN
  HB := 1;
ELSE
  HB := HB + 1;
END_IF;
END_FUNCTION_BLOCK

(* One link end's freshness monitor (§8.3).
   In: HB, the peer's heartbeat as received (on a REAL channel); STALE_S, LINK_STALE_S.
   Out: FRESH, true on a scan that brought a new non-zero heartbeat: store the link's RX values on that scan only;
   HEALTHY, use the stored values (false = use the §8.2 fallbacks): true for the first 10 s (grace), false once no
   fresh scan has come for STALE_S, true again after 3 s of freshness; ALM, the ALM_LINKnm alarm: unhealthy for 5 s.
   Example: Link23(HB := RX03_HB, STALE_S := LINK_STALE_S); IF Link23.FRESH THEN StPermit := RX03_BW_PERMIT; END_IF;
   under commsLoss off the heartbeat reads 0, which is never fresh, so zeros are never stored. *)
FUNCTION_BLOCK LINK_RX
VAR_INPUT
  HB : REAL;
  STALE_S : REAL;
END_VAR
VAR_OUTPUT
  FRESH : BOOL;
  HEALTHY : BOOL;
  ALM : BOOL;
END_VAR
VAR
  Received : INT;
  LastHb : INT;
  Grace : TON;
  Gap : TON;
  Recover : TON;
  AlarmDelay : TON;
END_VAR
Received := REAL_TO_INT(HB);
FRESH := Received <> 0 AND Received <> LastHb;
IF FRESH THEN
  LastHb := Received;
END_IF;
Grace(IN := TRUE, PT := T#10s);
Gap(IN := NOT FRESH, PT := REAL_TO_TIME(STALE_S * 1000.0));
IF NOT Grace.Q THEN
  HEALTHY := TRUE;
ELSIF Gap.Q THEN
  HEALTHY := FALSE;
END_IF;
Recover(IN := NOT HEALTHY AND NOT Gap.Q, PT := T#3s);
IF Recover.Q THEN
  HEALTHY := TRUE;
END_IF;
AlarmDelay(IN := NOT HEALTHY, PT := T#5s);
ALM := AlarmDelay.Q;
END_FUNCTION_BLOCK
