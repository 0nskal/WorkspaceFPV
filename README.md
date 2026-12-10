<p align="center">
  <img src="docs/icon.png" width="112" height="112" alt="WorkspaceFPV">
</p>

<h1 align="center">WorkspaceFPV</h1>

<p align="center">
  <b>A free Betaflight configurator with an AI assistant.</b><br>
  Reads your quad over USB, shows what is wrong in plain words and fixes it after your OK. Runs on Windows and in Chrome or Edge.
</p>

<p align="center">
  <a href="https://github.com/0nskal/WorkspaceFPV/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/0nskal/WorkspaceFPV?style=flat-square&color=0B1016&labelColor=0B1016"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%2F11-0B1016?style=flat-square&logo=windows&logoColor=DCEFF8">
  <img alt="Chrome/Edge WebSerial" src="https://img.shields.io/badge/Chrome%20%2F%20Edge-WebSerial-0B1016?style=flat-square&logo=googlechrome&logoColor=DCEFF8">
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-0B1016?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://github.com/0nskal/WorkspaceFPV/releases/latest/download/WorkspaceFPV-Setup.exe"><b>Download for Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev/app/?demo=1"><b>Try the demo (no drone needed)</b></a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev/app/">Open in the browser</a>
  &nbsp;·&nbsp;
  <a href="https://workspacefpv.pages.dev">Website</a>
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="WorkspaceFPV home screen: the quad with live data next to each part and the problems found, with Fix buttons" width="880">
</p>

<p align="center"><b>English</b> · <a href="README.pl.md">Polski</a> · <a href="CHANGELOG.md">Changelog</a> · <a href="https://github.com/0nskal/WorkspaceFPV/issues">Report an issue</a></p>

**WorkspaceFPV 1.4.0** · [Release notes](https://github.com/0nskal/WorkspaceFPV/releases/tag/v1.4.0)

> Formerly **Rotorlab**. Installs of Rotorlab 0.2.0 update to WorkspaceFPV from **Settings → Updates** and keep their settings.

## Latest update · 1.4.0

- Drawings that explain the settings in Power, Modes, Configuration, Ports, PID Tuning, Failsafe and ELRS, following the values you type.
- Autotune with a guided chirp test: the app prepares the drone, assigns the CHIRP switch and restores the test settings afterwards.
- A simpler Autotune tab: four steps, a safety checklist and a plain verdict per axis.

[All changes](CHANGELOG.md)

## What it does

|  |  |
| --- | --- |
| **Diagnoses in a minute** | Reads the whole configuration over MSP on connect and checks it against rules (ESC protocol, bidirectional DShot, voltage per cell, arming flags). Problems show on the drone picture in plain words, with a **Fix** button that changes the setting for you, after a backup and a confirmation. |
| **Two modes** | *Basic* shows only what it takes to get a quad flying, with a lightbulb explaining every setting. *Expert* gives you every tab and option, like Betaflight Configurator. Switch in the top bar. |
| **Every Betaflight tab** | Setup, Ports, Configuration, Power, Receiver, Modes, PID Tuning, Motors, OSD, GPS, Sensors, Failsafe, Blackbox and CLI. Read on connect, saved over MSP. |
| **AI assistant** | Answers in a few sentences, proposes CLI commands and jumps to the field it means. Draw a box around any part of the window with the scissors button and ask about exactly that. |
| **PID Autotune from a log** | Open a `.bbl` or a CSV: gyro spectrum, step response with overshoot, current and suggested PIDs, one click to carry them over. |
| **ESC and ELRS info** | Firmware and settings of every ESC over 4-way (read-only), ELRS receiver version over CRSF, update checklist. |
| **Demo mode** | A simulated flight controller, so you can click through every tab without a drone. |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/radio.png" alt="Radio: sticks that move with your transmitter, direction check, switches and flight modes"><br><sub><b>Radio.</b> Move the sticks and the drawing follows. Learn which AUX is which switch.</sub></td>
    <td width="50%"><img src="docs/screenshots/osd.png" alt="OSD layout over a camera image, drag and drop elements"><br><sub><b>OSD.</b> Drag elements over a real camera image, in the proportions of your video system.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/tuning.png" alt="PID Tuning: drawings of what P, I, D and F do, above the PID table"><br><sub><b>PID Tuning.</b> Drawings show what P, I, D and F do before you touch the numbers. Rates with live curves, filters.</sub></td>
    <td width="50%"><img src="docs/screenshots/modes.png" alt="Modes: renders of Angle, Horizon, Acro and Turtle above the switch ranges"><br><sub><b>Modes.</b> How each flight mode feels, next to the switch range that turns it on.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/power.png" alt="Power: cell voltage bar with warning thresholds and a battery render"><br><sub><b>Power.</b> Cell voltage against the warning and minimum thresholds you set.</sub></td>
    <td width="50%"><img src="docs/screenshots/config.png" alt="Configuration: props-in and props-out renders and the arming angle diagram"><br><sub><b>Configuration.</b> Props in or out shown on a render, arming angle on a diagram.</sub></td>
  </tr>
</table>

## AI assistant: pick your provider

You choose in **Settings → AI assistant**. You do not need to pay for the Anthropic API, and without any provider the rules still work.

| Provider | Cost | Notes |
| --- | --- | --- |
| **Claude Code** (desktop app) | Your plan's limits | Uses the Claude Code you already have installed and logged in. No key in the app. Runs with no tools in an empty temporary folder. |
| **Google Gemini** | Free tier | A key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Rate limits apply, and Google may use free-tier prompts to improve its products. |
| **Ollama** (local model) | Free, offline | For example `qwen3:8b` or `llama3.1:8b`. In the browser set `OLLAMA_ORIGINS` for this page (Settings shows how); the desktop app needs no setup. |
| **Anthropic API** | Pay per use | Your own key. |

Every answer in the chat shows which provider wrote it.

## Install

**Windows:** download [`WorkspaceFPV-Setup.exe`](https://github.com/0nskal/WorkspaceFPV/releases/latest/download/WorkspaceFPV-Setup.exe) and run it. The app is not code-signed, so SmartScreen may warn you: **More info → Run anyway**.

**Browser:** open [workspacefpv.pages.dev/app](https://workspacefpv.pages.dev/app/) in **Chrome or Edge 89+** (WebSerial). Firefox and Safari have no serial port support.

You need a USB data cable and Betaflight 4.3+ on the flight controller.

**First run:**

1. Close Betaflight Configurator (it holds the port) and take the props off.
2. Plug the flight controller in and click **Connect**. No drone at hand? Choose **Demo mode**.
3. Optionally pick an AI provider in **Settings**. Keys stay on your device and never go to the repo or to any WorkspaceFPV server.

The Windows version updates from inside the app (**Settings → Updates**); the browser version updates when you reload.

## Safety and privacy

- Before every CLI change a `diff all` backup is saved, the command list is shown and confirmation is required. Tab edits go to the FC only when you press Save, and never while the drone is armed.
- While connected, arming is disabled (like in Betaflight Configurator) and released on disconnect.
- The motor test needs "Props removed", has a STOP button and stops on disconnect or tab change. Single-motor direction is changed only with an explicit click, a confirmation, a battery, DShot and a disarmed drone.
- ESC access is read-only, apart from that spin direction.
- API keys are stored locally and go only to their own provider. Drone data (configuration, `diff all`, rule results) goes to your chosen provider only when you ask the assistant a question; with Ollama it stays on your computer.

> **Tested on hardware vs. not yet.** The tabs were built against the MSP protocol from the Betaflight source (4.5 and 2025.12) and tested on the simulated FC and with unit tests. Saving settings, Blackbox download/erase/MSC, 4-way ESC read and ELRS passthrough have **not been tested on a real flight controller yet**. Keep a `diff all` backup (one click in the CLI tab) and remove the props.

<details>
<summary><b>All tabs in detail</b></summary>

- **Setup:** firmware and board info, live attitude, sensors, arming status, calibration, reboot to DFU/MSC, reset.
- **Ports:** UART functions and baud rates.
- **Configuration:** mixer, board alignment, accelerometer trim, PID loop, features, beepers, arming, names.
- **Power & Battery:** live voltage and current, meter sources and scales, cell limits, voltage scale calculator.
- **Failsafe:** guard time, procedure, per-channel fallback values.
- **Receiver:** provider, channel map, RSSI channel, deadbands, RC smoothing, live channel bars and ELRS link quality.
- **Modes:** AUX ranges for every flight mode with a live channel marker and the modes the FC reports as active.
- **PID Tuning:** PID/D Max/feedforward per profile, rates for all five rate types with live curves, throttle curve, filters with a frequency-response sketch.
- **Motors:** protocol, bidirectional DShot, idle, motor poles, direction, live ESC telemetry (RPM, temperature, voltage, current), motor test with safety lock.
- **OSD:** drag-and-drop layout per profile, warnings, statistics, units and alarms.
- **GPS:** configuration, satellite table, a real map (Esri tiles, no key) with the home point and the drone.
- **Blackbox:** logging device, rate and debug mode, flash usage, download (fast jumbo MSP frames), erase, mass-storage mode; a downloaded log opens straight in Autotune.
- **CLI:** terminal with history and completion, `diff all` backup, load a diff file.
- **ESC:** BLHeli_S, Bluejay and AM32 settings; BLHeli_32 only the MCU, its layout is closed.
- **Matches the firmware:** rate curves (Betaflight, RaceFlight, KISS, Actual, Quick), the throttle curve, arming flags, beepers, features and port ids are checked against the Betaflight source with unit tests.
- **English and Polish:** switch in **Settings**, it applies instantly.

</details>

<details>
<summary><b>How it works</b></summary>

| What | Where from |
| --- | --- |
| Reading the configuration and live data | MSP v1/v2 over WebSerial |
| Saving settings from the tabs | MSP SET commands + EEPROM write |
| AI fixes, `diff all`, CLI tab | Betaflight CLI over the serial port |
| ESC firmware and settings | 4-way interface (read-only) |
| ELRS receiver version | CRSF over `serialpassthrough` |
| AI diagnosis and command proposals | Claude Code CLI, Gemini (`@google/genai`), Ollama or Claude API |
| PID autotune: spectrum and step response | `.bbl` from the FC or CSV from `blackbox_decode` / Blackbox Explorer |

Architecture of the Betaflight layer: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Tips for the assistant: [docs/TIPS.md](docs/TIPS.md).

</details>

## Development

```bash
npm install
npm run dev            # app in the browser (Vite)
npm run dev:electron   # app in Electron
npm run build          # typecheck + build to dist/
npm test               # all node tests
npm run dist:win       # Windows installer to release/
```

Open `http://localhost:5173/?demo=1` to start in demo mode.

Adding a tab: create `app/src/screens/<name>.ts` exporting `mount`, register it in `app/src/screens/registry.ts`, and add its title to `app/src/i18n/en.ts` and `pl.ts`. All user-facing text lives in those two dictionaries (`pl.ts` must satisfy the type of `en.ts`). Betaflight tabs read through `ctx.bf` (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

A single test file (Node, bundled with esbuild), e.g.:

```bash
npx esbuild app/src/bf/test-firmware.mjs --bundle --platform=node --format=esm --outfile=$TEMP/t.mjs && node $TEMP/t.mjs
```

<details>
<summary><b>Website deploy and releases</b></summary>

```bash
npm run build && node scripts/build-site.mjs && npx wrangler@4.40.0 pages deploy site --project-name workspacefpv --branch main
```

`scripts/build-site.mjs` copies `dist/` to `site/app/`, so the browser app is served under `/app/`. The website (`site/`) is English by default with an EN/PL switch (`?lang=pl` also works).

Release: bump `version` in `package.json`, add an entry to `CHANGELOG.md`, commit, `git tag vX.Y.Z && git push --tags`. GitHub Actions checks that the tag matches `package.json`, builds on Windows and uploads `WorkspaceFPV-Setup.exe`, its blockmap and `latest.yml` (used by in-app updates) to the GitHub Release. CI builds every push and pull request.

</details>

## Roadmap

- Testing the Betaflight tabs on more flight controllers
- Adjustments tab
- Motor order (DShot commands)
- Flashing Betaflight firmware (DFU) and ELRS from inside the app
- macOS and Linux

## Contributing

WorkspaceFPV is a hobby project and the repository is public. You can't push to it directly: **every change comes as a pull request from your fork, with screenshots of what changed** (before and after when you change something that exists). The PR template, the automatic checks (title, screenshots, build, tests) and the safety rules for code that talks to a flight controller are in [CONTRIBUTING.md](CONTRIBUTING.md). Bugs and ideas: open an [issue](https://github.com/0nskal/WorkspaceFPV/issues).

## License

[MIT](LICENSE)
