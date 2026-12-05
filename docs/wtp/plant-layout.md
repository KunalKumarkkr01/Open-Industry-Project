# WTP-B plant layout: the hall, the control panels and the I/O map

This file says where the plant stands in its process hall, where the control system's cabinets are, and which
cabinet and I/O point each contract tag (`docs/wtp/contract.md`, "Tags") is wired to. The instrument tag plates in
the scene take their PLC and I/O point from the table below, so change both together.

Coordinates are the plant part's local metres (+X downstream, +Y up, +Z the plant's front, where its tag plates
face). The plant stands at the world origin unturned, so these are also world coordinates.

## The hall

- **Building:** OIP's built-in building at its smallest footprint, 2 × 2 sections: 20 × 20 m, with a 7 m eave
  (`eaveHeight` 7). Its centre is at (0.8, 0, 2.6), so the inside faces of the walls are at x = -9.0 and 10.6 and at
  z = -7.2 and 12.4.
- **Why that size:** the building is tiled from 10 m wall modules, and 2 × 2 is the smallest footprint it allows.
  The wall modules are 12 m tall; a 7 m eave cuts them at 7 m, a small water treatment hall's eave.
  - Along x, the 14.4 m plant slab leaves walkways of about 2.4 m at the inlet end and 2.8 m at the dosing end.
  - The 7 m eave leaves 1.4 m over T-301's roof railing, which tops out at about 5.6 m. The roof is a low portal-frame
    roof (`roofStyle` portal): steel rafters at 6° on the section lines, rising from the eave to 8.05 m at the ridge over
    the hall's centre line (z = 2.6), with purlins and profiled sheeting on them. The walls stop 0.67 m over the eave and
    the gables follow the pitch, so the hall tops out at 8.75 m, where the truss roof's wall band stood 13 m.
  - The LED high-bay lights hang at 6.3 m, 0.7 m above the railing. Their wires run up to the centre rafter's bottom
    flange, or to the sheeting between the purlins (wtpEnvironment.js envHangY). The building's own lamps and fans hang
    from the purlins nearest them, about 1 m and 1.3 m below.
- **Space behind the plant:** the slab ends at z = -4.57. Behind it are the cable rack, the remote I/O stands and a
  2 m aisle in front of the control panel line-up, which stands against the back wall.
- **Space in front of the plant:** the open floor in front (z = 2.1 to 12.4) is the main walkway and the camera
  side.

| Opening | Wall (perimeter cell) | Centre | Why there |
|---|---|---|---|
| Personnel door | -Z wall, cell 0 | x = -4.2, z = -7.4 | The entrance beside the control panel line-up, behind T-101 and P-101 |
| Emergency exit door | +Z wall, cell 3 | x = 5.8, z = 12.6 | The second way out, across the hall from the entrance |
| Dock door (no trailer) | +X wall, cell 6 | x = 10.8, z = -2.4 | Chemical deliveries: a straight run to the hypochlorite skid (T-302 and P-302 at z = -2.4) |

## Control system

All the control runs on one PLC (`plc/program.st`). PLC-01 has its own local I/O and talks to two remote I/O stations
and to the VFD over PROFINET. LCP-01, the local control panel beside P-101, carries the hand/off/auto switches and
pushbuttons. It is not a controller.

| Cabinet | What it is | Where (centre of the front face) | Faces |
|---|---|---|---|
| PLC-01 (CPU, I/O) | The main control panel, 1.2 m wide, with two doors. It holds the CPU, the PROFINET switch, the local I/O, the 24 V supplies, and the HMI on its left door. | x = -6.7, z = -6.55, against the back wall | +Z |
| VFD-101 | The variable-speed drive section for P-101, 0.6 m wide | x = -7.6, z = -6.55, in the same line-up | +Z |
| MCC-01 | The motor starter section, 0.8 m wide: the P-202 DOL starter, the P-302 feeder, and the hall lighting and small-power feeders | x = -8.3, z = -6.55, in the same line-up | +Z |
| RIO-01 Filtration | A remote I/O box, 0.6 × 0.6 m, on the cable rack's post | x = -1.8, z = -4.1, y about 1.4 | +Z |
| RIO-02 Dosing | A remote I/O box, 0.6 × 0.6 m, on the cable rack's post behind the hypochlorite skid | x = 7.3, z = -4.1, y about 1.4 | +Z |

**Cable route:** two cable ladders leave the top of the line-up at x = -6.6: instrument cables at 2.7 m and power
cables at 3.2 m. They cross the aisle to a steel rack that runs along the back edge of the slab (z = -4.35) from
x = -6.6 to x = 7.3. Each RIO box hangs on a rack post. Cables drop from the rack into covered floor trenches that
run to P-101, F-201, P-202 and the dosing skid.

**Status lamps:** each cabinet and RIO box has a RUN, a FAULT and a COMMS lamp. They read existing tags only, and
only the PLC's outputs, because those are the tags a part can read.

- **PLC-01:** RUN and COMMS are lit while the simulation runs. FAULT is lit by any latched alarm: ALM_LT101_FAULT,
  ALM_LT301_FAULT, ALM_DPT201_FAULT, ALM_AIT301_FAULT, ALM_P101_TRIP, ALM_P101_NOFLOW, ALM_XV201_FAIL or
  ALM_XV202_FAIL.
- **VFD-101:** RUN shows P101_RUN, the PLC's run command to the drive. FAULT shows ALM_P101_TRIP.
- **MCC-01:** its two RUN lamps show P202_RUN and P302_RUN. Its SUPPLY lamp is on while the hall lights are on.
- **RIO-01:** FAULT is lit by ALM_DPT201_FAULT, ALM_XV201_FAIL or ALM_XV202_FAIL.
- **RIO-02:** FAULT is lit by ALM_LT301_FAULT or ALM_AIT301_FAULT.

**HMI-01:** the HMI on PLC-01's door shows the control overview: the pump and valve commands, the speed and stroke
setpoints, whether a backwash is running, and how many alarms are standing.

## I/O map

The I/O points are named `<cabinet> <signal type>-<module>.<channel>`. The signal types are AI (4-20 mA in),
AO (4-20 mA out), DI (24 V DC in) and DO (24 V DC out); the module number is the module's slot in that station. Two
signals are read from the drive over PROFINET (`VFD-101 PN`) rather than wired.

Every REAL transmitter also has a `<TAG>_Q` quality bit. It comes from the same AI channel's diagnostics (wire break
or out of range), so it has no point of its own. `TRUTH_` and `SIM_` tags are simulation-only and are not wired.
The `ALM_` tags and BACKWASH_ACTIVE are internal to the PLC program.

| Tag | Instrument / actuator | Signal | Wired to | I/O point |
|---|---|---|---|---|
| LT101 | T-101 level transmitter | AI | PLC-01 | PLC-01 AI-4.0 |
| TT101 | Water temperature, P-101 suction | AI | PLC-01 | PLC-01 AI-4.1 |
| LSHH101 | T-101 high-high level switch | DI | PLC-01 | PLC-01 DI-2.0 |
| ZSO101 | XV-101 open limit switch | DI | PLC-01 | PLC-01 DI-2.1 |
| XV101_OPEN | XV-101 inlet valve solenoid | DO | PLC-01 | PLC-01 DO-3.0 |
| P101_RUN | P-101 start (VFD-101 run input) | DO | PLC-01 → VFD-101 | PLC-01 DO-3.1 |
| P101_RUNNING | P-101 run feedback (VFD-101 run relay) | DI | VFD-101 → PLC-01 | PLC-01 DI-2.2 |
| P101_SPEED_SP | P-101 speed setpoint (VFD-101 AI) | AO | PLC-01 → VFD-101 | PLC-01 AO-5.0 |
| P101_CUR | P-101 motor current, read from the drive | PN | VFD-101 | VFD-101 PN (drive parameter) |
| P101_VOLT | P-101 motor voltage, read from the drive | PN | VFD-101 | VFD-101 PN (drive parameter) |
| P202_RUN | P-202 backwash pump DOL starter coil | DO | PLC-01 → MCC-01 | PLC-01 DO-3.2 |
| FT101 | P-101 discharge magmeter | AI | RIO-01 | RIO-01 AI-1.0 |
| PT101 | P-101 discharge pressure | AI | RIO-01 | RIO-01 AI-1.1 |
| P101_VIB | P-101 bearing accelerometer, g RMS | AI | RIO-01 | RIO-01 AI-1.2 |
| P101_VIB_VEL | P-101 vibration velocity, mm/s RMS | AI | RIO-01 | RIO-01 AI-1.3 |
| P101_TMOT | P-101 motor winding / body temperature | AI | RIO-01 | RIO-01 AI-1.4 |
| DPT201 | F-201 differential pressure | AI | RIO-01 | RIO-01 AI-1.5 |
| AIT201 | Filtered water turbidity analyser | AI | RIO-01 | RIO-01 AI-1.6 |
| ZSC201 | XV-201 closed limit switch | DI | RIO-01 | RIO-01 DI-2.0 |
| ZSC202 | XV-202 closed limit switch | DI | RIO-01 | RIO-01 DI-2.1 |
| XV201_OPEN | XV-201 filter outlet valve solenoid | DO | RIO-01 | RIO-01 DO-3.0 |
| XV202_OPEN | XV-202 filter-to-waste valve solenoid | DO | RIO-01 | RIO-01 DO-3.1 |
| LT301 | T-301 level transmitter | AI | RIO-02 | RIO-02 AI-1.0 |
| AIT301 | Free chlorine analyser | AI | RIO-02 | RIO-02 AI-1.1 |
| AIT302 | pH analyser | AI | RIO-02 | RIO-02 AI-1.2 |
| LT302 | T-302 hypochlorite tank level | AI | RIO-02 | RIO-02 AI-1.3 |
| LSHH301 | T-301 high-high level switch | DI | RIO-02 | RIO-02 DI-2.0 |
| P302_RUN | P-302 dosing pump external enable | DO | RIO-02 | RIO-02 DO-3.0 |
| P302_SPEED_SP | P-302 stroke-rate setpoint | AO | RIO-02 | RIO-02 AO-4.0 |

That is 29 points: 15 transmitters, 6 feedbacks and 8 commands.

**Power:**

- P-101 is fed from VFD-101.
- P-202 is fed from its DOL starter in MCC-01.
- P-302 is fed from a fused feeder in MCC-01. Its run is the external enable contact wired from RIO-02, and its
  rate is the 4-20 mA input, also from RIO-02.
- XV-101, XV-201 and XV-202 are pneumatic. Their solenoids take 24 V DC from the DO points above.
