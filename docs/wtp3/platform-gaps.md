# WTP-3 platform gaps: status

The gaps G1-G5 are listed in [contract.md](contract.md) §2.2. This note says which are closed in the engine, and how.
The contract's workarounds still work. A closed gap means only that the checker now catches what the workaround had
to guard against.

| # | Status | What changed |
|---|---|---|
| G1 | **Closed** | A `commsLoss` fault's `statusTag` may be an input of any simulated controller, written with its name in front (`PLC02::LINK_FAULT`). `projectTestRunner.ts` passes `resolveFaults` the default program's inputs and each other controller's, with the name in front. A name no controller reads is still refused. A side effect: `sensorDisconnect` on a named controller's tag now also forces its `<TAG>_Q` when that program declares the `_Q` input, as it always did on the default controller. |
| G2 | **Closed** | `check-st` reads the manifest's controller table and checks the program as it runs from it. With instances on other controllers, it compiles each controller's share on its own and prefixes an error inside a PROGRAM with the controllers that run it (`PLC03: expected ';'`). It prints a line per controller. Both multi-PLC layouts in the contract now pass. |
| G3 | **Closed** | `src/plc/controllerChecks.ts` checks each named controller's `PLC02::` tags against its own compiled program: the parts' tag params (undriven, unread, type, undeclared), the controller names the tags use, and the `PLC02::` tags the tests (checks, inputs, faults) and `tests/*.rules.json` name. `check-wiring` and `validate-project` both run it. A share that does not compile is an error in both. The Problems panel shares the part-tag check (`namedControllerWiring`). |
| G4 | **Closed** | The bare-name warning (`wrappedProgramWarning`) and `check-wiring`'s default-controller link count the instances the default controller runs, from the table, not every PROGRAM across the controllers. An all-PROGRAM layout gives no false warning. |
| G5 | Open | `actuatorDead` and BOOL `sensorStuck` still act on every matching tag of a part. Closing it needs a new fault form (by `tag`) across the spec validator, `resolveFaults`, the fault injector and the CSV labels. That is more than a small change, so the contract's `SIM_` workaround (§5.3) stands. |

## What the checks report on a three-PLC project

The fixture `src/plc/fixtures/multi-plc` (PLC-01 top-level code, PLC-02 and PLC-03 one PROGRAM each, a link part
between them) is clean under `check-st`, `check-wiring`, `validate-project` and `test-project`.
`src/plc/multiPlcChecks.test.ts` makes three broken copies of it and checks each report:

- **A typo.** A PLC-02 tag param typo (`PLC02::CW_ROMM`) is an unread warning that says the program does not declare
  the name. A tag on `PLC04`, which the scene does not have, is an error. A test check on `PLC02::BW_REQQ` and a rules
  tag `PLC03::LT3O1` are errors.
- **A syntax error** in PLC-03's program. `check-st` reports `plc/plc03.st:12:1: PLC03: expected ';'`.
  `check-wiring` and `validate-project` report that the program does not compile on PLC01, PLC02 and PLC03. Every
  controller compiles every POU, so one syntax error stops them all.
- **An all-PROGRAM layout** (PLC-01's code in a PROGRAM). No warnings.

The check output of every project under `examples/projects` (all single-PLC) is byte-identical before and after.
