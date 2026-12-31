# MultiBoard — Handoff / Passover Notes

_Last updated: 2026-11-15_

## What it is
A Windows app combining ZoomIt + PicPick + Ink2Go/Epic Pen + old Microsoft
Whiteboard, with pressure-sensitive pen support (Wacom Bamboo/Intuos).
Built in Electron.

## Platform decision (2026-11-13)
Stay on Electron until all features are finished, then do a staged
conversion to Rust for Windows, Mac and Linux. Do not start the Rust
rewrite before features are complete.

## Repo
- GitHub (public — nothing private belongs in this file): https://github.com/tikshuvccna/multiboard
- Branch `main` tracks `origin/main`.
- `dist/` and `node_modules/` are gitignored (installers are not in the
  repo — rebuild with `npm install` && `npm run dist`, or ask to attach
  them as a GitHub Release).

## Architecture highlights
- Transparent, frameless, always-on-top overlay window per display;
  click-through via `setIgnoreMouseEvents` with main-process cursor
  polling against UI rects (`S.hold` forces full pass-through).
- Long-running PowerShell helper process (`src/helper.ps1` + `src/helper.js`):
  window targeting (`fg`), UI Automation element lookup (`at`/`up`),
  simulated wheel scroll, simulated typing via SendInput, started lazily
  and stopped after 60s idle. Script path is rewritten to
  `app.asar.unpacked` when packaged.
- Live zoom: Windows itself enlarges the screen (`src/livezoom.ps1` +
  `src/livezoom.js`, Magnification API, own PowerShell process, compiled
  once into `userData\livezoom`, stopped 10 min after the last use). With
  more than one screen, or when Windows refuses, the window shows an
  enlarged live video instead (`showPicture` in `extras.js`).
- Fixed zoom (`Shift+Alt+F`): the same Windows magnifier, but the picture
  stays still and the pointer is kept inside the part that is seen
  (`fix` / `view` lines of `livezoom.ps1`). `body.lzfixed` puts the small
  bar and the messages there. With more than one screen it is the frozen
  zoom, held still (`fixedZoom` in `app.js`), because a click on an
  enlarged video would land on something else than what is seen.
- Dragging in mouse mode: while a button is held on the toolbar or a menu
  the window keeps the mouse (`onUiInput` in `main.js`, `startDrag` in
  `app.js`); never add a drag with plain pointer listeners.
- Fading ink (`fading()` in `app.js`): everything drawn, typed or stamped
  on the screen, frozen zoom included, never on a whiteboard; the choice is
  kept in the `prefs` of the page.
- The whiteboard has no edges: every page has a view `{x, y, k}` (2%–6400%).
  Moving it goes through `panBy`, `glideTo`, `glideZoom` in `app.js` (any
  other change of the view ends a glide); `watchEdge` moves the page while
  something is dragged against the edge of the window; the small map and
  the "Back to the drawing" button are in `boardnav.js` (settings:
  `board.map`, `board.wheel`).
- Colours of the interface are CSS variables (dark and light set at the top
  of `style.css`); pictures beside the pointer are made in `pointer.js`.
- Electron 45 clipboard API: `clipboard.write([new ClipboardItem({...})])`
  (async); `writeImage` no longer exists.
- Coordinate conversion in main via `screen.screenToDipRect` /
  `dipToScreenPoint`.

## Features built this cycle
- Active-window capture, control capture (UI Automation element under
  cursor), scrolling-window capture (row-hash stitching, adaptive wheel
  notches), region video recording (captureStream + MediaRecorder →
  `Videos\MultiBoard`).
- DemoMirror (mirror one screen onto another via a second BrowserWindow +
  getUserMedia desktop source).
- Webcam bubble overlay.
- Paint bucket fill tool (key `G`), elbow-arrow shape.
- Hebrew i18n (dictionary + MutationObserver, RTL CSS for menus/dialogs;
  `general.lang` = auto/en/he).
- Idle-sleep to cut memory: destroys the overlay window when idle and no
  toolbar is visible (~321MB → ~223MB with 4→3 processes); wakes on
  hotkey.
- Settings UI additions (capture-cursor toggle, interface language,
  free-memory toggle, "quiet" startup card).
- electron-builder packaging: nsis + portable installers, custom-drawn
  icon (`build/make-icon.js`, pure Node PNG/ICO writer, no deps).
- Test harness: `MB_USERDATA`, `MB_SWITCHES` env vars, `--cmd=`,
  `--selftest=<dir>` (14 stages, all passing with zero errors).

## Known open items / not yet done
- Cloud/Office share targets in the editor — not built.
- Hebrew OCR needs the Windows Hebrew language pack installed on the
  target machine.
- Installer is unsigned → Windows SmartScreen will warn on first run.
- Needs the user's hands-on testing: real pen pressure behavior,
  toolbar-freeze fix, DemoType against a real focused third-party app.
- Rust rewrite: deferred until all Electron features are finalized.

## Testing notes (safety)
- Test without touching real settings: `MB_USERDATA=<dir>` +
  `electron . --cmd=...` / `--selftest=<dir>`.
- Settings JSON for test copies must be UTF-8 **without BOM** (PowerShell
  `Set-Content -Encoding utf8` adds a BOM → app silently falls back to
  defaults; use `[IO.File]::WriteAllText` with `UTF8Encoding($false)`).
- Capture only the app's own windows in tests, and never keep a picture of
  the real screen.
- Kill test copies only by filtering `electron.exe` whose
  `ExecutablePath` is under `Multi Board` — never a blanket "stop all
  electron.exe" (hits unrelated apps).
