# Verification Checklist, Privacy Audit & Known Pitfalls

Run every check below after generating `web/model_data.js` and updating `web/index.html` before declaring a model build complete or pushing to GitHub.

---

## 1. Architectural & Millwork Accuracy Checks

- [ ] **Calibrated Overall Footprint:** Outer X and Y bounds of exported structural geometry match the PDF's outer dimension strings within `±1"`.
- [ ] **Unobstructed Doorways:** Every interior and exterior door span (`0..80"`, or `0..84"` cased openings) has open walkthrough geometry with overhead header (`80"..96"`) and is absent from `wallBoxes` doorway corridors.
- [ ] **Windows:** All windows include sill, header, recessed translucent glass (`alpha ~ 0.32`), and perimeter frame.
- [ ] **Kitchen Completeness:**
  - [ ] Perimeter base cabinets (`34.5"` + `1.5"` dark countertop = `36.0"`) with doors/drawers/pulls along all counter bays except the range/oven bay and under-sink false drawers.
  - [ ] Cooktop at `36"` counter height with **built-in oven directly beneath**.
  - [ ] **Stainless steel range exhaust hood** over cooktop — **zero upper cabinets or open shelves directly over the stove**.
  - [ ] Upper wall cabinets (`54"..90"`) with doors & pulls avoiding window spans and exhaust hood.
  - [ ] Double-basin kitchen sink + gooseneck faucet centered under the kitchen window.
  - [ ] Detailed French-door refrigerator (split upper doors, vertical pulls, dispenser, lower freezer drawer).
  - [ ] Island seating overhang with bar stools + shaker storage doors/drawers/pulls on non-seating faces.
- [ ] **Pantry / Butler's Pantry:** Equipment counter (`36"`), under-counter drawers/doors, vertically partitioned upper shelves (`z >= 56"`), and opposite-wall multi-tier full-height shelving clearing doorway swing.
- [ ] **Closets & W.I.C.:** Single continuous coat rod + full-length bottom shoe rack in coat closets; modular PAX-style bays + low under-window drawer chest (`<= 33"`) + center ottoman (when aisle >= `6.5 ft`) in Walk-In Closet.
- [ ] **Slab & Porch/Deck Edges:** Exterior decks/porches rest flat (`z = -6..0"`) with open corners unless steps are explicitly drawn on the plan.

---

## 2. Offline Web Viewer & Editor Functional Checks

Test in a real headless or desktop browser (e.g., Playwright Chromium) against both `http://localhost:<port>/web/` and `file://<PROJECT_DIR>/web/index.html`:

- [ ] **Offline & Zero Console Errors:** `console.error` count `=== 0`, `pageerror` count `=== 0`, zero network calls to external CDNs (`three.min.js` and `model_data.js` load locally).
- [ ] **Shadow Frustum Fit:** Sun directional shadow covers the entire house footprint cleanly at multiple sun slider angles (`0°..180°`) without shadow clipping.
- [ ] **4-Button Toolbar & Interaction Modes:**
  - [ ] **Orbit (`#mode-orbit`):** Dragging orbits, `Shift+drag` / right-drag pans, wheel or 2-finger pinch zooms, clicking furniture selects it and opens Inspector.
  - [ ] **Play (`#mode-walk`, `V`):** Auto-collapses `.sidebar`, displays `.play-hud` (`3rd Person`), spawns `5'-8"` avatar (`Play_Avatar`) at the front entrance (`Front Door`), and supports `3rd Person`, `1st Person` (`C`), and `Free Fly` sub-modes with `ArrowUp`/`ArrowDown` (`W`/`S`) walking, `ArrowLeft`/`ArrowRight` (`A`/`D`) turning, `Q`/`E` strafe/fly elevation, and drag look.
  - [ ] **Move Furniture (`#mode-edit`, `M`):** Dragging empty canvas orbits; dragging furniture updates `X`, `Y`, rotation, and Inspector readout live.
  - [ ] **`+ Add Item` (`#add-item-btn`, `A`):** Opens searchable procedural catalog drawer for drag-and-drop and click-to-place onto floors and countertops.
- [ ] **Play Mode Avatar, Circular Wall Collision & Room Badge Checks:**
  - [ ] Clicking `#mode-walk` (or pressing `V`) auto-collapses `.sidebar`, shows `.play-hud` with `3rd Person` active, and renders `Play_Avatar` visible at the front entrance (`Front Door`).
  - [ ] Holding `ArrowUp` walks `Play_Avatar` smoothly through the open front doorway and updates `#play-room-badge` live from the exterior/porch into the interior room.
  - [ ] Walking into a solid interior or exterior wall stops and slides tangentially along the wall (`AVATAR_RADIUS = 0.72 ft`) without tunneling into adjacent rooms.
  - [ ] Pressing `C` (or clicking `1st Person`) switches to eye level (`5.33 ft`, `fov = 64`) and hides `Play_Avatar`; `Free Fly` allows unconstrained `Q`/`E` elevation.
  - [ ] Exporting binary STL while in `Play` mode excludes `Play_Avatar` (mounted directly on `scene`, outside `layerGroups`).
- [ ] **Mobile Phone Mode (`390 × 844` Viewport):**
  - [ ] At a `390 × 844` mobile viewport, `.topbar` fits cleanly without horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`).
  - [ ] Entering `Play` mode renders the translucent bottom-left virtual thumb joystick (`#joy-wrap`) with `touch-action: none`.
  - [ ] Dragging `#joy-knob` upward moves the avatar forward while right-thumb canvas drag rotates camera look without triggering browser page scroll.
  - [ ] Opening `+ Add Item` docks `#catalog-panel` as a `<= 44vh` bottom sheet leaving the top half of the 3D scene visible and hiding `#furn-inspector` while open.
  - [ ] Tapping a catalog card closes `#catalog-panel` and shows `#place-banner` (`Cancel` button); tapping the 3D canvas places the item at the tapped surface and shows the compact `#furn-inspector` without overlapping `Controls` (`#btn-expand-sidebar`).
- [ ] **Wall Stop & Magnetic Snap:**
  - [ ] Dragging floor furniture fast toward a `4.5"` interior partition stops at `WALL_CLEARANCE` (`0.04 ft`) with `· Wall Stop` status and never tunnels into the adjacent room.
  - [ ] Dragging within `SNAP_DIST` (`0.25 ft` / `3"`) without `Shift` magnetically snaps flush (`· Wall Snap`); holding `Shift` disables wall snap and enables `6"` grid snapping.
  - [ ] Rotating furniture flush against a wall (`Rotate ±15° / ±90°` or `R`) resolves overlap via `findNearestFreeSpot` without embedding into the wall.
- [ ] **Countertop Appliance Drop & Drag (`+36"`):**
  - [ ] Searching and dragging a countertop appliance (`Instant Pot`, `Coffee Maker`, `Microwave`, `Air Fryer`, `Stand Mixer`, `Knife Block`) onto the kitchen island, perimeter counter, or pantry counter places it at `y ≈ 3.0 ft` (`Elev: +36"`).
  - [ ] Dragging the appliance across the perimeter counter underneath upper wall cabinets (`54"`) or pantry shelves (`56"`) keeps it at `+36"` — it **never jumps onto upper shelves/cabinets**.
  - [ ] Dragging near an island/counter edge preserves `+36"` height across the 5-point footprint probe (`±0.35 * hw`, `±0.35 * hd`).
- [ ] **Compact Camera Bar & Floating 3D Labels:**
  - [ ] `Iso Front`, `Iso Rear`, `Top Plan` preset buttons transition smoothly.
  - [ ] `◀` and `▶` buttons cycle sequentially through `ROOM_VIEW_ORDER`; `<optgroup>` Room `<select>` updates in sync.
  - [ ] Clicking any projected 3D `.room-label` jumps to that room's camera view; toggling `Room Labels` hides/restores labels.
- [ ] **Collapsible Controls Panel:**
  - [ ] Clicking `Hide ▸` collapses `.sidebar` and reveals floating `◂ Controls` button; pressing `P` toggles it back open; state persists in `localStorage` across page reload.
- [ ] **Day-to-Night Sun Position & Recessed Lights:**
  - [ ] At default `62`, `#sun-label` displays `10:08 AM`, sky/ground are daytime bright, and `Recessed_Lights` is hidden.
  - [ ] Scrubbing `#sun-slider` to `178` (`· Dusk`) and `215` (`· Night`) darkens sky/fog/ground, turns on `Recessed_Lights` (`PointLight`s + subtle downlight cones), and keeps `Recessed_Lights` excluded from binary STL export.
- [ ] **Dimensions Accuracy & Cost Estimator (`#opt-dimensions`, `#mode-cost`):**
  - [ ] `Dimensions` (`#opt-dimensions`) is unchecked by default; checking it displays `Dimensions_Overlay` and `ft-in × ft-in` room badges matching the PDF's exact room callouts (e.g., `4-Season Room` = `10'-0" × 12'-0"`, `Covered Porch` = `7'-0" × 4'-0"`).
  - [ ] In `Estimate` mode (`#mode-cost`), selecting a single enclosed room reports exact `W × D` floor `sq ft` (never inflated by coarse slab triangles), `Box Select` & `Element` multi-selection highlight accurately, and `Estimate Cost` applies the ZIP multiplier (`EstimationPro.ai` or offline fallback) with end-to-end trade + soft-cost totals.
- [ ] **Continuous Room Tour & Minimap:**
  - [ ] Starting `▶ Room Tour` glides continuously along `tourCamCurve`, syncs `0.5x–3.0x` speed sliders across sidebar and Play HUD, and displays `#tour-minimap` without overlapping mobile `Controls` or `#joy-wrap`.
- [ ] **Persistence (`Blob` Download) & Undo / Reset:**
  - [ ] Clicking `Save` (or `Cmd/Ctrl+S`) downloads `home3d_layout.json` via `Blob` + `<a download>` (no `showSaveFilePicker` exceptions) with `"format": "home3d-layout-v1"`.
  - [ ] Opening a saved JSON restores built-in positions, duplicated/catalog clones, tag visibility, and display settings.
  - [ ] `Undo` (`Cmd/Ctrl+Z`) reverts moves, rotations, elevations, duplicates, and hides; `Reset` restores defaults.
- [ ] **Binary STL Verification:**
  Run an automated validation check on `generateBinarySTL(scaleFactor)`:
  - [ ] First 80 bytes contain a generic ASCII header (no street addresses or personal identifiers).
  - [ ] `byteLength === 84 + 50 * triCount`, `triCount > 0`.
  - [ ] Transparent glass panes (`opacity < 0.6`) and `Play_Avatar` are excluded.
  - [ ] Parse all triangle vertex `Z` values (`offset + 20`, `+ 32`, `+ 44`) and assert **`Math.abs(minZ) < 1e-5`** (`minZ === 0.000000`, resting flat on the 3D printer build plate) and all vertices/normals are finite (`Number.isFinite`).

---

## 3. Privacy, Git Hygiene & GitHub Pages Checks

- [ ] **Tracked & Skill Files Privacy Grep:** Ensure zero matches for any street address, city, ZIP, job/parcel ID, username, or local filesystem mounts across all tracked files, `.agent/`, `AGENTS.md`, `web/`, and `README.md`:
  ```bash
  grep -rniE "<STREET_NAME>|<CITY_NAME>|<ZIP_CODE>|<PROJECT_NUMBER>|<OWNER_NAME>|<LOCAL_PATH_PREFIX>" \
    .agent AGENTS.md web README.md
  ```
- [ ] **STL Header & Binary Inspection:** Inspect the first 80 bytes of any exported `.stl` file (`head -c 80 model.stl`) to confirm only generic ASCII text appears.
- [ ] **Screenshot Inspection:** Open every preview PNG in `docs/` (`preview_iso_front.png`, `preview_top_plan.png`, etc.) to confirm clean framing (controls collapsed, no drawing title blocks or addresses visible).
- [ ] **`.gitignore` Check:** Confirm `*.pdf`, `.DS_Store`, and `scratch/` (plus any unexported large scratch assets) are ignored before committing (`git status --ignored`).
- [ ] **GitHub Pages Readiness:**
  - [ ] Root `index.html` redirects cleanly (`<meta http-equiv="refresh" content="0; url=./web/">`) to `./web/index.html`.
  - [ ] Empty `.nojekyll` file exists at repo root so GitHub Pages serves static assets directly without Jekyll processing.
  - [ ] Note: Enabling **GitHub Pages** (`Settings → Pages → Deploy from a branch → main / (root)`) on a **private** repository requires **GitHub Pro** (or switching repository visibility to Public).

---

## 4. Known Pitfalls & Exact Fixes

| Symptom / Bug | Root Cause | Exact Fix |
| :--- | :--- | :--- |
| Furniture cannot be dragged through open doorways | Exporting wall group's full bounding box spans across doorway headers (`80"..96"`) | Split piers below `z = 72"` (`6.0 ft`), stopping BFS or pier boxes before doorway headers |
| Countertop appliance snaps up onto upper cabinets (`54"`) or pantry shelves (`56"`) | `findSurfaceHit` / `sampleSingleSurfaceY` accepted any upward face regardless of elevation | Cap surface raycast acceptance strictly at `0 <= point.y <= 3.6 ft` (`43.2"`) with `worldNrm.y > 0.75` |
| Countertop appliance stops horizontally against island base or perimeter cabinet base | `resolveWallMove` tested appliance footprint against low built-in obstacles (`maxY <= 3.6 ft`) | Pass `ignoreLowBuiltins = isCountertopItem(item)` to skip obstacles whose `maxY <= 4.2 ft` horizontally |
| Furniture near a counter or corner teleports backward while sliding | Naive per-axis collision clamped against an axis the item didn't actually enter on that step | Use substepped (`<= 0.12 ft`) swept movement with directional entry check (`enteringX` / `enteringZ`) + iterative MTV |
| Appliance drops prematurely to floor at counter edge | Single center-point downward probe crosses counter overhang before footprint center leaves surface | Probe center + 4 inner footprint corners (`±0.35 * hw`, `±0.35 * hd`) and take `max(y)` |
| Clicking `Save` throws `AbortError` in headless browser or IDE webview | `window.showSaveFilePicker()` requires trusted desktop gesture & fails in sandboxed frames | Always use `Blob` + temporary `<a download>` element (`triggerBlobDownload`) |
| Exported STL floats above or sinks below slicer print bed | Hardcoded slab offset (`+0.5 ft`) breaks when slab thickness differs from `6"` | Two-pass STL export: compute global `minZ` across all baked world triangles, then subtract `minZ` so `minZ === 0.000000` |
| macOS script stalls reading PDF in `~/Downloads` | macOS TCC permissions block spawned tools accessing user protected folders | Copy `<FLOORPLAN_PDF>` inside `<PROJECT_DIR>` before running Ghostscript or Python scripts |
| Standard game capsule collider (`>= 24"`–`28"`) snags on narrow `28"`–`30"` interior doors | Avatar collision diameter leaves too little clearance through residential interior door frames | Use circular sliding collider `AVATAR_RADIUS = 0.72 ft` (`17.3"` diameter) resolved iteratively per-substep against `WALL_BOXES` (`resolveAvatarMove` + `pushCircleOutOfWallBoxes`) |
| Low over-the-shoulder 3rd-person camera clips behind walls in compact Pantries/Baths | Roofless cutaway walls block low horizontal follow-cam sightlines inside small `4'–6'` rooms | Use an elevated angled Sims/RPG follow-cam (`thirdPitch ~ 0.78 rad`, `fov = 48`) paired with a 1-tap `1st Person` toggle (`C`, `y = 5.33 ft`, `fov = 64`) |
