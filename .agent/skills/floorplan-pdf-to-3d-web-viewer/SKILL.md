---
name: floorplan-pdf-to-3d-web-viewer
description: >-
  Convert any architectural floor-plan PDF into a dimensionally accurate 3D model
  (via direct Python geometry generation) and a standalone, offline Three.js
  interactive 3D web viewer and furniture layout editor featuring a 4-button
  toolbar (Orbit, Play, Move Furniture, + Add Item), video-game Play mode with a
  5'-8" procedural avatar, 3rd Person follow-cam, 1st Person (5'-4", C) & Free
  Fly sub-modes, 1-hand arrow-key turning, circular wall-sliding collision
  (r = 0.72 ft), live room HUD badge, mobile virtual thumb joystick &
  pinch-to-zoom, wall collision, countertop appliance placement, room cameras,
  collapsible controls, JSON layout save/load, and 3D-printable binary STL
  export. Use when the user provides a floor-plan PDF or architectural drawing
  and asks to build an interactive 3D model, walkthrough viewer, or interior
  layout editor.
---

# Floor-Plan PDF to 3D Model & Offline Interactive Web Viewer

Turn any architectural floor-plan PDF into:
1. A dimensionally calibrated 3D architectural model with built-in millwork, closets, and room-by-room furniture generated directly in **Python** into `web/model_data.js`.
2. A zero-dependency, offline-capable **Three.js** web viewer and interactive layout editor (`web/index.html` + `web/model_data.js` + local `web/three.min.js`) featuring a 4-button toolbar (`Orbit`, `Play` with `3rd Person`/`1st Person`/`Free Fly`, `Move Furniture`, `+ Add Item`), articulated avatar with circular wall-sliding collision and live room badge, mobile virtual thumb joystick & pinch-to-zoom, furniture wall collision & snapping, countertop appliance placement, compact room camera cycling, collapsible controls, JSON layout persistence, and Z-up 3D-printable binary `.stl` export.

---

## Reference Documents

- Data contract, coordinate transform, BFS obstacle extractor, & Python direct-export helper: [`./references/data_schema.md`](./references/data_schema.md)
- Offline Three.js viewer, Play mode avatar & mobile touch controls, swept MTV collision, countertop raycasting, catalog, UI, & binary STL spec: [`./references/web_viewer_spec.md`](./references/web_viewer_spec.md)
- End-to-end functional, Play/mobile, privacy, STL, & GitHub Pages verification checklist: [`./references/verification_checklist.md`](./references/verification_checklist.md)

---

## Workflow Overview

```
Phase 0: Privacy & Naming Hygiene
   └─▶ Phase 1: High-DPI PDF Extraction & Coordinate Calibration
          └─▶ Phase 2: Python 3D Architecture, Millwork, Closets & Furniture
                 └─▶ Phase 3: Export Data Contract (web/model_data.js)
                        └─▶ Phase 4: Offline Three.js Web Viewer & Editor
                               └─▶ Phase 5: Verification, Gallery & GitHub Pages
```

---

## Phase 0: Privacy & Naming Hygiene

Architectural floor plans frequently contain private homeowner details, street addresses, municipalities, ZIP codes, and parcel/job numbers. Enforce strict hygiene from the very first commit:

1. **Generic Identifiers Everywhere:**
   - **Layers / Tags / Top-level groups:** `Home_Existing`, `Home_Proposed`, `Home_Furniture` (or `Architecture_Existing`, `Architecture_Proposed`, `Furniture`).
   - **JSON Layout Format & Keys:** `format: "home3d-layout-v1"`, `STORAGE_KEY = "home3d_layout_v1"`, default saved filename `home3d_layout.json`.
   - **STL Export Header & Filenames:** ASCII header `"Home 3D Architectural Model - Binary STL (Z-up)"`, filename `home3d_model_<scale>.stl`.
   - **Scripts & Global APIs:** Python `generate_model.py` (helper `ModelExporter`); viewer handle `window.__homeViewer`.
2. **Exclude Sensitive Source Drawings & Scratch Files via `.gitignore`:**
   ```gitignore
   .DS_Store
   *.pdf
   scratch/
   ```
   Never commit raw `<FLOORPLAN_PDF>` files or scripts containing local paths (`$HOME`, volume mounts, usernames) or street addresses.
3. **Clean Screenshots & Title Blocks:** Crop or omit drawing title blocks and personal identifiers before saving preview PNGs to `docs/`.

---

## Phase 1: High-DPI PDF Extraction & Coordinate Calibration

### 1.1 Workspace Placement (macOS TCC Hygiene)
On macOS, reading files directly from `$HOME/Downloads` or `$HOME/Desktop` inside spawned scripts or subprocesses can stall or fail due to macOS Transparency, Consent, and Control (TCC) prompts. Always copy `<FLOORPLAN_PDF>` into `<PROJECT_DIR>` (or a gitignored subfolder) before running Ghostscript or Python tools.

### 1.2 High-DPI Rasterization & Visual/Pixel Scanning
Rasterize vector/scanned PDF sheets cleanly at 200 DPI (or 300 DPI for dense callouts) using Ghostscript:

```bash
gs -dNOPAUSE -dBATCH -sDEVICE=png16m -r200 -sOutputFile=scratch/sheet-%02d.png "<PROJECT_DIR>/<FLOORPLAN_PDF>"
```

Use Python (`Pillow` + `NumPy`) to inspect rooms accurately:
- **Crop & Zoom:** Save cropped high-resolution tiles for each wing/room (kitchen, baths, closets, dimensions) and inspect dimension strings visually or with OCR.
- **Row/Column Pixel-Projection Scanning:** Threshold dark wall lines and compute 1D horizontal/vertical pixel-density projections across clean band slices to locate exact wall centerlines and opening jambs in pixels.
- **Strict Dimensional Accuracy (Mandatory):** Cross-check **every** room's `W × D` and `sq ft` against the PDF's explicit dimension callouts (and exterior deck/porch mesh bounds). Never rely solely on naive center-point ray-marching to infer room sizes—rays pass through open doorways and open-concept spans, producing wrong dimensions and inflated cost takeoffs. Store calibrated `ROOM_FOOTPRINT_OVERRIDES` for every room and open zone.

### 1.3 Architectural Scale Formula & Empirical Calibration
Convert pixels to architectural inches using:

$$\text{px\_per\_ft} = \text{DPI} \times \text{scale\_inches\_per\_foot}$$

Common architectural scales at `200 DPI`:
- `1/4" = 1'-0"` (`0.25 in/ft`) $\rightarrow 200 \times 0.25 = \mathbf{50\text{ px/ft}}$ (`4.1667 px/in`)
- `1/8" = 1'-0"` (`0.125 in/ft`) $\rightarrow 200 \times 0.125 = \mathbf{25\text{ px/ft}}$ (`2.0833 px/in`)
- `3/16" = 1'-0"` (`0.1875 in/ft`) $\rightarrow 200 \times 0.1875 = \mathbf{37.5\text{ px/ft}}$ (`3.125 px/in`)

**Always calibrate against outer overall dimension strings on the sheet** rather than trusting nominal PDF page scale alone (PDF printers frequently apply fit-to-page scaling):

$$\text{px\_per\_in}_{\text{calibrated}} = \frac{\Delta\text{pixels}_{\text{outer}}}{\text{known\_total\_inches}}$$

Verify that summed interior room spans + wall thicknesses close cleanly against the overall exterior footprint in both X and Y (`±1"` tolerance).

### 1.4 Global Coordinate Convention & Wall Standards
Establish a single canonical architectural coordinate system in **inches** before writing any geometry:
- **Origin `(0, 0, 0)`:** Bottom-left / front-left outer building corner at finished floor level.
- **Axes:** `+X` = Right (East), `+Y` = Rear/Back (North), `+Z` = Up.
- **Standard Dimensions (adjust if annotated differently on plan):**
  - Default ceiling height: `CEILING_H = 96.0"` (`8'-0"`).
  - Exterior walls: `EXT_T = 6.0"`.
  - Interior partitions: `INT_T = 4.5"`.
  - Floor / porch / deck slabs: `z = -6.0"..0.0"` (`6"` slab thickness flush at `Z = 0` interior finished floor).
- **Opening Extraction Rules:**
  - **Doors & Walkthrough Cased Openings:** Model as open walkthrough spans `sill_z = 0"`, `head_z = 80.0"` (`6'-8"`, or `84.0"` for cased beams/arches) with solid wall headers overhead (`head_z..CEILING_H`) and `is_window = false`. Leaving structural openings clear ensures unobstructed first-person walkthrough navigation and clean collision extraction; if the plan includes a **4-Season Room** (or deck patio opening), add a **sliding glass door** by default.
  - **Windows:** Record `[span_start, span_end, sill_z, head_z, is_window = true]`. Typical sill heights: `24"`–`30"` living/bedrooms, `36"` baths/closets, `42"` above kitchen counters; typical head height `82"`. Render recessed translucent glass (`alpha ~ 0.32`) plus a `1.5"` dark mullion perimeter frame.

---

## Phase 2: Python 3D Architecture, Millwork, Closets & Furniture Construction

Construct all structural geometry, built-ins, per-item furniture, and obstacle boxes directly in Python using `ModelExporter` (`MeshBuilder`, `add_h_wall`, `add_v_wall`, `add_furniture_item`, and `write_model_data_js`) defined in [`./references/data_schema.md`](./references/data_schema.md):
- Emits batched `Home_Existing` and `Home_Proposed` layer meshes, bottom-center `furnitureItems`, and doorway-safe `wallBoxes` straight into `web/model_data.js` with zero external CAD dependencies.
- Model flat porch and deck slabs (`z = -6..0"`) with open perimeter corners unless stairs/steps are explicitly shown on the plan.
- Group each distinct piece of furniture or appliance via `add_furniture_item(item_id, boxes_in, countertop=...)` so its local meshes shift around its bottom-center pivot `[ox, oy, oz]` without merging into walls or adjacent furniture.

### Interior Detailing & Furnishing Standards
Apply these room-by-room standards when translating any floor plan into realistic 3D millwork and furniture:

1. **Kitchen:**
   - **Perimeter Base Cabinets:** `34.5"` tall cabinet carcass + `1.5"` overhanging dark stone countertop (`36.0"` total counter height). Add shaker drawer fronts, lower cabinet doors, and metallic pulls along every continuous counter bay **except** the range/oven bay and under-sink false drawers.
   - **Range / Cooktop & Built-In Oven:** Place the electric/gas cooktop surface at `36.0"`–`37.4"` and a detailed **built-in oven directly beneath the cooktop** (`1.0"`–`34.2"` with trim, control panel, glass door window, handle, and bottom warming drawer).
   - **Range Exhaust Hood:** Place a stainless steel hood canopy (`~60"`–`68"`) + dark baffle filter + vertical duct (`68"`–`CEILING_H`) directly over the cooktop. **NEVER place upper wall cabinets or open shelves directly over the stove.**
   - **Upper Wall Cabinets:** Mount closed upper cabinets (`54"`–`90"` height, `12"` deep) with shaker doors and pulls along clear wall spans, strictly avoiding window openings and the range hood clearance zone.
   - **Sink:** Place a double-basin stainless sink with center divider and high-arc gooseneck faucet + soap dispenser centered under/in front of the kitchen window.
   - **Refrigerator:** Model a detailed French-door refrigerator (`~36"` W × `26.5"` D × `72"` H) with split upper doors, vertical pulls, recessed water/ice dispenser, and lower pull-out freezer drawer.
   - **Kitchen Island (if present):** `34.5"` base + `1.5"` overhanging countertop (`36.0"` total). Place bar stools (`~26"` seat height) along open overhang/seating faces, and place shaker cabinet doors, upper drawers, and pulls along non-seating storage faces.

2. **Pantry / Butler's Pantry:**
   - Dedicated **equipment counter** (`34.5"` base + `1.5"` countertop = `36.0"` high) for appliances.
   - **Under-counter base cabinets** (drawers + doors + hardware pulls) beneath the counter.
   - **Vertically partitioned upper shelves** above the counter (`z >= 56"`), leaving `36"`–`56"` clear vertical workspace for countertop equipment.
   - **Opposite-wall full-height shelving** (`~6 tiers`, e.g., `14"`, `28"`, `42"`, `56"`, `70"`, `84"` with vertical uprights) clearing the doorway swing arc to maximize storage.

3. **Coat Closets & Foyer Closets:**
   - Span a **single continuous hanging coat rod** (`~66"` high) and upper shelf (`~70"` high) across the full unobstructed closet width—do not invent arbitrary center divider partitions unless explicitly drawn on the plan.
   - Place a **full-length multi-tier shoe rack** along the closet floor (`0"`–`22"`).
   - Add an entryway shoe bench and framed wall mirror in the foyer where wall width clears entry and adjacent door swings.

4. **Master Walk-In Closet (W.I.C.):**
   - Build a modular **PAX-style closet system** along open walls (strictly clearing pocket/swing doorways and preserving window openings):
     - Alternating **double-hang** rod bays (`~41"` & `~80"` rods), **long-hang** coat/dress bays (`~76"` rod), **3–4 drawer tower bays** with display/sweater shelves above, and **top luggage shelves** (`~84"`–`90"`).
     - Place a **low 3-drawer chest / window bench** (`<= 33"` high) beneath any W.I.C. window so daylight above `36"` remains unobstructed.
     - Add a **center upholstered ottoman/bench** (`~18"` high) whenever center aisle width allows (`>= 6.5 ft` room width after `~21"` cabinet depth on opposing walls).

5. **Living Room, Dining, Sunroom, Bedrooms, Baths & Exterior:**
   - **Living Room:** Arrange multi-seat layouts (L-sectional sofa + accent armchairs + coffee/side table + upright piano/bench or media console + wall-mounted TV) respecting walkway clearances (`>= 30"`–`36"`), doorways, and cased openings (only mount TVs on solid full-height walls, never across cased beams or windows).
   - **Dining Room:** Scaled dining table (`30"` high) + matching chairs + area rug centered in the dining zone without blocking kitchen/patio circulation.
   - **Sunroom / 4-Season Room:** Scaled compact L-sofa or lounge chairs + tea table + rug aligned clear of glazed walls and sliding door paths.
   - **Bedrooms & Office:** Beds (corner legs, frame, headboard against solid wall, mattress, duvet, pillows) + nightstands with lamps + computer desks/monitors/swivel chairs + dressers/bookshelves.
   - **Bathrooms:** Architectural context fixtures (tub/shower enclosure, vanity cabinet/sink, toilet) in `Home_Existing` / `Home_Proposed`.
   - **Exterior Decks / Porches:** Lounge chairs oriented facing outward toward the yard/view.

---

## Phase 3: Export Data Contract (`web/model_data.js`)

Export all architecture, per-item furniture, and collision bounds to `web/model_data.js` (`window.MODEL_DATA = { ... };`) using the exact Three.js Y-up feet schema and BFS pier-island obstacle algorithm defined in [`./references/data_schema.md`](./references/data_schema.md).

Key requirements:
- Convert architectural inches `(X, Y, Z)` to Three.js Y-up feet: `(X/12, Z/12, -Y/12)`.
- Store each furniture piece's `origin` at **bottom-center** (`[midX, minY, midZ]`) with vertex positions relative to `origin`.
- Emit `wallBoxes` as `[minX, maxX, minZ, maxZ, maxY]` extracted below `z = 72"` (`6.0 ft`) so doorway headers (`80"..96"`) never block walking or dragging through doorways, and `maxY` distinguishes full-height walls (`~8.0 ft`) from counters/islands (`~3.0 ft`).

---

## Phase 4: Modular Offline Three.js Web Viewer & Editor

Build a **zero-build, modular** offline web app under `web/` (`web/index.html`, `web/css/styles.css`, and ordered classic scripts `web/js/scene.js`, `interactive.js`, `furniture.js`, `playmode.js`, `fur_elise_score.js`, `piano.js`, `editor.js`, `cost.js`, `catalog-ui.js`, `multifloor.js`, `blueprint.js`) paired with a local UMD bundle of `three.min.js` (e.g., **r147**, zero external CDN calls) so the application runs identically from `file://`, localhost, or GitHub Pages. Follow [`./references/web_viewer_spec.md`](./references/web_viewer_spec.md) to implement:
- Auto-fitted directional sunlight shadow frustum, visible 3D sun & moon, and **ZIP-matched 4-season weather** (procedural grass/soil lawn, toggleable 3D clouds, precipitation occluded above the topmost floor's roof, and live auto-updating Current Time).
- **Toolbar (`Orbit`, `Play`, `Move Furniture`, `+ Add Item`, `Estimate`):**
  - `Orbit` (default): damped orbit/pan/zoom + click-to-select furniture + bottom-left live **Blueprint Preview** card (`web/js/blueprint.js`).
  - **`Play` (`V`):** Auto-collapses sidebar and spawns an articulated `5'-8"` procedural 3D human avatar with sculpted head/hair/hands/fingers/ankles at the main entrance with **`3rd Person`** (overhead boom when roof is off, 3-ray frustum clearance when roof is on — never zooming into the head or slicing walls), **`1st Person`** (eye-level `5'-4"`, toggle `C`), and **`Free Fly`** sub-modes; 1-hand desktop arrow-key turning (`↑`/`↓` walk, `←`/`→` turn, `Hold R`/`Shift` run, `Space` jump, `S` sit/stand, `O` interact); exact-shape sub-box OBB + swinging door-leaf collision; drivable cars (auto-reset on Play Mode exit while keeping doors/TVs/lights untouched); a live room-name HUD badge (`#play-room-badge`) using **exact `ROOM_FOOTPRINT_OVERRIDES` containment only** (reporting `"Corridor"` in interior passages and `"Outside"` outdoors — never falling back to nearest room center); and a live `#tour-minimap` that smoothly fades out when the player leaves its visible borders.
  - `Move Furniture` (`M`) with Inspector (`Rotate ±15°/±90°`, `Y ±3"`, `W/L/H` resize, `Duplicate`, `Hide`, `Reset`, live architectural coordinates & `Wall Stop`/`Wall Snap` status).
  - `+ Add Item` (`A`) searchable procedural catalog (with 🔵 Interactive and 🟠 Customizable indicators, pre-add customizer modal, Exterior items including Driveway, Car with brand/model input, and Garage Room) with drag-and-drop and click-to-place on desktop, plus bottom-sheet + Tap-to-Place on mobile (`<= 760px`).
- **Default-Collapsed UI Chrome & Controls Accordions:** Start with both the right **Controls sidebar** (`◂ Controls`) and the **top mode navigation bar** (`☰ Menu`) collapsed by default, and wrap every Controls section (`File & Export`, `Camera Views`, `Floors & Stories`, `Tags / Layers`, `Display`, and `Weather`) in a collapsed-by-default `<details>` accordion with large chevrons; include a live-rotating **N/S/E/W Compass HUD** (`-Z = North`).
- **Multi-Floor Story Builder & Persistence (`web/js/multifloor.js`):** Support arbitrary integer floors (basements `< 0`, ground `0`, upper floors `> 0`), `Copy Floor` (cloning walls, lights, and furniture), `Build House` alignment + 3D staircases with real geometric stairwell slab cutouts (`addSlabsWithHoles`), `Show Full House` (flat intermediate roofs + pitched top roof + `Show Basements` toggle), per-floor Play Mode collision/minimap/camera Y tracking, and automatic `localStorage` persistence (`home3d_layout_v1` + `home3d_multifloor_v1`).
- **Mobile Phone Support:** `touch-action: none` canvas isolation, translucent bottom-left virtual thumb joystick with isolated `pointerId` capture paired with simultaneous right-thumb look, 2-finger pinch-to-zoom, and responsive `<= 760px` layout.
- **Swept Substepped MTV Wall Collision + Magnetic Wall Snapping** (`WALL_CLEARANCE = 0.04 ft`, `SNAP_DIST = 0.25 ft`, directional entry check, countertop low-obstacle bypass) and **Countertop Surface Detection** (`0 <= y <= 3.6 ft`).
- **JSON Save/Open via `Blob` + `<a download>`** (never `showSaveFilePicker`), `Undo`, `Reset All`, **2D Architectural Blueprint PNG Export** (`Export as Blueprint`), and **Z-up Binary STL Export** shifted so `minZ === 0.000000` (excluding `Play_Avatar`, `Recessed_Lights`, `Interactive_Fixtures`, floating ceiling fans/window ACs, wall-mounted TVs/mirrors, rugs, thin faucets, upper kitchen cabinets/range hood, and open pantry/W.I.C. shelf racks above counter height `y > 3.15 ft` for clean support-free FDM printing).

---

## Phase 5: Verification, Visual Gallery & GitHub Pages Hosting

Run the complete test suite and privacy checks in [`./references/verification_checklist.md`](./references/verification_checklist.md):
1. Verify zero console errors, all 4 toolbar modes (including `Play` avatar spawn, circular wall-sliding collision, `1st Person` `C` toggle, and `390 × 844` mobile virtual joystick, bottom-sheet catalog + Tap-to-Place, and overflow checks), wall stop/snap, countertop appliance drop/drag (`+36"`), sidebar collapse (`P`), room camera cycling, JSON round-trip, and binary STL `minZ === 0.0` (excluding `Play_Avatar`) in a real headless browser (e.g., Playwright).
2. Capture 3–4 clean preview PNGs into `docs/` (sidebar collapsed, no title blocks/addresses) and wire `README.md`.
3. Add a root `index.html` redirecting cleanly to `./web/index.html` plus an empty `.nojekyll` file at repo root for zero-build **GitHub Pages** hosting (`main` / `/ (root)`). Note: GitHub Pages on private repositories requires **GitHub Pro** (or switching repository visibility to Public).
4. Run the final privacy `grep` audit across all tracked files, `.agent/`, `AGENTS.md`, STL headers, and `git log` before pushing.


---

## Privacy Rule (Mandatory)
- **Never add any personal or location information ever** (no names, street addresses, cities, states, ZIP codes, firm names, or identifying project numbers) in generated code, UI labels, exported files, or documentation.
