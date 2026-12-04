# SKAB calibration for P-101

The intake pump P-101 of the WTP-B plant is calibrated against the Skoltech Anomaly Benchmark (SKAB), a water
circulation rig with a centrifugal pump. [skab-calibration.json](skab-calibration.json) holds the numbers;
`scripts/wtp/compare-skab.mjs` checks a plant CSV against them.

## Source and licence

- Katser, I. D. and Kozitsin, V. O. (2020). *Skoltech Anomaly Benchmark (SKAB)*. Kaggle.
  doi:10.34740/KAGGLE/DSV/1693952. <https://github.com/waico/SKAB>, v0.9, commit `b2c0d46`.
- The SKAB repository, data included, is licensed GPL-3.0. This repository holds only summary statistics computed
  from it (means, deviations, percentiles, shifts), with the source cited. No SKAB rows, files or code are here. The
  analysis scripts live outside the tree.

## Channel map and normal statistics

From `anomaly-free.csv`: 9405 rows over 9960 s, one sample a second with some 2 s gaps (mean period 1.06 s). Std
is the sample standard deviation.

| SKAB column | Tag | Unit | Mean | Std | Min | Max | P1 | P99 |
|---|---|---|---|---|---|---|---|---|
| Accelerometer1RMS | P101_VIB | g RMS | 0.2126 | 0.00474 | 0.1882 | 0.2272 | 0.2008 | 0.2222 |
| Current | P101_CUR | A | 2.403 | 0.4865 | 0.855 | 3.242 | 0.948 | 3.127 |
| Pressure | PT101 | bar | 0.111 | 0.2533 | -1.257 | 1.366 | -0.601 | 0.711 |
| Temperature (motor body) | P101_TMOT | °C | 89.47 | 0.667 | 88.17 | 91.73 | 88.41 | 91.24 |
| Thermocouple (water) | TT101 | °C | 28.47 | 0.731 | 26.85 | 29.52 | 26.91 | 29.39 |
| Voltage | P101_VOLT | V | 228.6 | 10.98 | 201.4 | 252.8 | 203.7 | 251.6 |
| Volume Flow RateRMS | FT101 | l/min | 125.2 | 1.605 | 118 | 128.4 | 121 | 127.7 |

Accelerometer2RMS, a second accelerometer, has no contract tag.

How the channels behave, which a simulated transmitter should copy:

- PT101 is quantised in steps of about 0.33 bar. The file holds nine distinct values, and 15 % of the readings are
  below zero.
- P101_CUR and P101_VOLT are close to white noise (lag-1 autocorrelation 0.07 and 0.01).
- P101_VIB and FT101 wander slowly (lag-1 autocorrelation 0.93 and 0.95). The 60-sample mean of P101_VIB ranges
  0.202 to 0.223 g.
- P101_TMOT drifts from 91.1 to 88.8 °C over the file. TT101 moves very slowly.

## Acceptance bands

A window of a plant run passes when, for each tag, the mean is within ±max(10 % of the SKAB mean, 0.5 SKAB std) of
the SKAB mean and the std is within 0.5× to 2× the SKAB std. The 0.5 std floor keeps the band usable for PT101,
whose mean is near zero. compare-skab uses the rows labelled `normal` with P101_RUNNING true and needs at least 60
of them. The acceptance scenario requires P101_VIB, P101_CUR, PT101, FT101 and P101_TMOT; TT101 and P101_VOLT are
checked when the CSV has them.

## Vibration limits

From the anomaly-free file: alarm = mean + 3σ = **0.2268 g**, trip = mean + 6σ = **0.2410 g**. One sample of the
9405 exceeds the alarm and none the trip.

These limits hold for a simulated pump whose normal level stays at the anomaly-free mean. The real rig drifts more
between runs than within one: the normal baselines of the ten other runs recorded the same day at the same flow
range from 0.212 to 0.248 g. Six are above the alarm limit and three above the trip. Limits pooled over all those
normal rows would be 0.2607 g (alarm) and 0.3011 g (trip).

## Proposed spans

| Tag | Contract *initial* | Proposed | SKAB range, all files |
|---|---|---|---|
| P101_VIB | 0–1 g | 0–1 g | 0.016–0.723 |
| P101_CUR | 0–10 A | 0–5 A | 0.15–3.32 |
| PT101 | 0–6 bar | −1.5–2 bar | −1.257–1.694 |
| FT101 | 0–200 l/min | 0–200 l/min | 0.56–133.7 |
| P101_VOLT | 0–400 V | 0–300 V | 200.7–255.3 |
| P101_TMOT | 0–120 °C | 0–120 °C | 65.1–95.0 |
| TT101 | 0–50 °C | 0–50 °C | 22.0–33.4 |

## What each fault looks like

Each SKAB fault file has about 600 s of normal running, then the fault (about 420 s), then recovery. Shifts are
fault against that file's own normal part; "shows" is the time until a 10-sample mean leaves the normal mean ± 3σ.
SKAB was recorded at three operating points: about 125 l/min (anomaly-free, imbalance, cavitation, water changes),
77 l/min (leaks) and 32 l/min (valves).

- **Rotor imbalance** (other/5–9, the contract's SIM_P101_IMBALANCE). P101_VIB rises from about 0.22 to a plateau
  of 0.63–0.64 g, about 2.9× and 100σ. The plateau's std is 0.009–0.019 g. It shows within 4 s. The rise takes 1 s
  for the sharp case, 43–50 s for the exponential and linear cases and 115 s for the step case. The Dirac case gives
  single-sample spikes to 0.59–0.61 g at the start and end. Current, pressure, motor temperature and voltage do not
  move; flow falls 0–2 %.
- **Cavitation** (other/12–13). FT101 collapses from 125 to 20–23 l/min within about 40 s and stays there.
  P101_VIB rises about 0.015 g (+6 %), with bursts of 2–4× std lasting about 40 s at each transition. Current dips
  about 4 %, and the quantised pressure shows nothing. In other/13 the label window covers mostly recovered flow, so
  only brief flow dips to 80–100 l/min at its edges are visible.
- **Inlet valve closed** (valve1, 16 runs). FT101 falls a median 6 % (1–23 %) with std up 2.2×, showing in about
  60 s in 13 of 16 runs. Motor temperature falls in some runs. Vibration, current and pressure do not move.
- **Outlet valve closed** (valve2, 4 runs). FT101 falls a median 5 % (2–8 %) with std up 2.2×, showing in about
  60 s in 3 of 4 runs. Water temperature falls slightly.
- **Fluid leak** (other/1–4). FT101 falls a median 2.5 % (1.4–5.4 %) within about 50 s, std up 1.6×. Motor
  temperature falls in 2 of 4 runs.
- **Water added to the circuit** (other/10–11). TT101 moves 0.8–2.3 °C within 1–2 min, FT101 rises 0.4–2.6 % and
  P101_VIB falls about 1.5 %.
- **Hot water supply** (other/14). TT101 steps +4.1 °C within 18 s and FT101 rises 2.6 %. The pump values do not
  change.
- **Bearing wear** (the contract's SIM_P101_BEARING) is not in SKAB v0.9. Only the normal level and the vibration
  limits constrain it.

The JSON holds each fault's shifts per tag: delta of the mean (absolute, %, and in baseline σ), the std ratio, how
many runs showed it and the median time to show.
