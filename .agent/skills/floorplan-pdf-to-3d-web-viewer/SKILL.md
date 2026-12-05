---
name: floorplan-pdf-to-3d-web-viewer
description: >-
  Convert any architectural floor-plan PDF into a dimensionally accurate 3D model
  (via SketchUp Ruby/MCP or direct Python geometry generation) and a standalone,
  offline Three.js interactive 3D web viewer and furniture layout editor with wall
  collision, countertop appliance placement, room cameras, collapsible controls,
  JSON layout save/load, and 3D-printable binary STL export. Use when the user
  provides a floor-plan PDF or architectural drawing and asks to build an interactive
  3D model, walkthrough viewer, or interior layout editor.
---

# Floor-Plan PDF to 3D Model & Offline Interactive Web Viewer

Turn any architectural floor-plan PDF into:
1. A dimensionally calibrated 3D architectural model with built-in millwork, closets, and room-by-room furniture (via **SketchUp Ruby/MCP** or **SketchUp-free Python geometry export**).
2. A zero-dependency, offline-capable **Three.js** web viewer and interactive layout editor (`web/index.html` + `web/model_data.js` + local `web/three.min.js`) supporting Orbit/Walkthrough/Move Furniture modes, wall collision & snapping, countertop appliance placement, compact room camera cycling, collapsible controls, JSON layout persistence, and Z-up 3D-printable binary `.stl` export.

---

## Reference Documents

- Data contract, coordinate transform, BFS obstacle extractor, & SketchUp-free Python export helper: [`./references/data_schema.md`](./references/data_schema.md)
- Offline Three.js viewer, swept MTV collision, countertop raycasting, catalog, UI, & binary STL spec: [`./references/web_viewer_spec.md`](./references/web_viewer_spec.md)
- SketchUp Ruby modeling idioms & macOS/cross-platform MCP server troubleshooting: [`./references/sketchup_mcp_setup.md`](./references/sketchup_mcp_setup.md)
- End-to-end functional, privacy, STL, & GitHub Pages verification checklist: [`./references/verification_checklist.md`](./references/verification_checklist.md)

---

## Workflow Overview

```
Phase 0: Privacy & Naming Hygiene
   └─▶ Phase 1: High-DPI PDF Extraction & Coordinate Calibration
          └─▶ Phase 2: 3D Architecture, Millwork, Closets & Furniture
                 ├─ Path A: SketchUp Ruby + MCP
                 └─ Path B: SketchUp-Free Python Direct Mesh Generator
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
   - **Scripts & Global APIs:** `build_home.rb`, `add_furniture_home.rb`, `export_web_viewer.rb` (module `ExportHomeWeb`), or Python `generate_model.py`; viewer handle `window.__homeViewer`.
2. **Exclude Sensitive Binaries & Raw Drawings via `.gitignore`:**
   ```gitignore
   *.pdf
   *.skp
   *.skb
   *.stl
   .DS_Store
   scratch/
   ```
   Never commit raw `<FLOORPLAN_PDF>` files, local SketchUp files containing title-block metadata, or scripts containing local paths (`$HOME`, volume mounts, usernames) or street addresses.
3. **Clean Screenshots & Title Blocks:** Crop or omit drawing title blocks and personal identifiers before saving preview PNGs to `docs/`.

---

## Phase 1: High-DPI PDF Extraction & Coordinate Calibration

### 1.1 Workspace Placement (macOS TCC Hygiene)
On macOS, reading files directly from `$HOME/Downloads` or `$HOME/Desktop` inside spawned scripts or MCP subprocesses can stall or fail due to macOS Transparency, Consent, and Control (TCC) prompts. Always copy `<FLOORPLAN_PDF>` into `<PROJECT_DIR>` (or a gitignored subfolder) before running Ghostscript or Python tools.

### 1.2 High-DPI Rasterization & Visual/Pixel Scanning
Rasterize vector/scanned PDF sheets cleanly at 200 DPI (or 300 DPI for dense callouts) using Ghostscript:

```bash
gs -dNOPAUSE -dBATCH -sDEVICE=png16m -r200 -sOutputFile=scratch/sheet-%02d.png "<PROJECT_DIR>/<FLOORPLAN_PDF>"
```

Use Python (`Pillow` + `NumPy`) to inspect rooms accurately:
- **Crop & Zoom:** Save cropped high-resolution tiles for each wing/room (kitchen, baths, closets, dimensions) and inspect dimension strings visually or with OCR.
- **Row/Column Pixel-Projection Scanning:** Threshold dark wall lines and compute 1D horizontal/vertical pixel-density projections across clean band slices to locate exact wall centerlines and opening jambs in pixels.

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
  - **Doors & Walkthrough Cased Openings:** Model as open walkthrough spans `sill_z = 0"`, `head_z = 80.0"` (`6'-8"`, or `84.0"` for cased beams/arches) with solid wall headers overhead (`head_z..CEILING_H`) and `is_window = false`. Leaving doors open ensures unobstructed first-person walkthrough navigation and clean collision extraction.
  - **Windows:** Record `[span_start, span_end, sill_z, head_z, is_window = true]`. Typical sill heights: `24"`–`30"` living/bedrooms, `36"` baths/closets, `42"` above kitchen counters; typical head height `82"`. Render recessed translucent glass (`alpha ~ 0.32`) plus a `1.5"` dark mullion perimeter frame.

---

## Phase 2: 3D Architecture, Millwork, Closets & Furniture Construction

Choose either **Path A (SketchUp + MCP)** or **Path B (SketchUp-Free Python)**—both produce the exact same `web/model_data.js` output contract.

### Path A: SketchUp Ruby + MCP
Use modular Ruby scripts (`build_home.rb`, `add_furniture_home.rb`, `export_web_viewer.rb`) executed via SketchUp MCP (`eval_ruby`) or `load` in the Ruby Console. See [`./references/sketchup_mcp_setup.md`](./references/sketchup_mcp_setup.md) for the exact helper functions and SketchUp 2027 MCP troubleshooting.
- Use `add_h_wall` and `add_v_wall` opening cutters followed by `clean_coplanar_edges`.
- Model flat porch and deck slabs (`z = -6..0"`) with open perimeter corners unless stairs/steps are explicitly shown on the plan.
- **CRITICAL Sub-Group Rule:** Wrap every primitive `box(...)` in furniture and multi-material millwork inside its own nested `Sketchup::Group`. Never pushpull adjacent differently-colored primitives inside the same entities context, or SketchUp will merge coplanar faces and bleed materials across adjacent parts.

### Path B: SketchUp-Free Python Direct Mesh Generator
When SketchUp is unavailable (Linux, CI, headless environments, or pure-code workflows), construct the exact same axis-aligned boxes directly in Python using the `MeshBuilder` and `export_model_data_js` module in [`./references/data_schema.md`](./references/data_schema.md). It emits batched `Home_Existing` / `Home_Proposed` layers, bottom-center `furnitureItems`, and doorway-safe `wallBoxes` straight into `web/model_data.js`.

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

## Phase 4: Standalone Offline Three.js Web Viewer & Editor

Build `web/index.html` paired with a local UMD bundle of `three.min.js` (e.g., **r147**, zero external CDN calls) so the application runs identically from `file://`, localhost, or GitHub Pages. Follow [`./references/web_viewer_spec.md`](./references/web_viewer_spec.md) to implement:
- Auto-fitted directional sunlight shadow frustum based on computed structural model `Box3`.
- **3 Modes:** `Orbit`, `Walkthrough` (`V`, `WASD`/Arrows/`Q`/`E` + drag look), and `Move Furniture` (`M`) with Inspector (`Rotate ±15°/±90°`, `Y ±3"`, `Duplicate`, `Hide`, `Reset`, live architectural coordinates & `Wall Stop`/`Wall Snap` status).
- **Swept Substepped MTV Wall Collision + Magnetic Wall Snapping** (`WALL_CLEARANCE = 0.04 ft`, `SNAP_DIST = 0.25 ft`, directional entry check, countertop low-obstacle bypass).
- **Countertop Surface Detection** (`findSurfaceHit` & 5-point `findSurfaceYAtWorldXZ` capped at `0 <= y <= 3.6 ft` so appliances sit cleanly at `+36"` on islands/counters and never snap up onto upper cabinets).
- **`+ Add Item` Searchable Procedural Catalog** with drag-and-drop and click-to-place.
- **Compact All-Rooms Camera Bar** (`Iso Front` | `Iso Rear` | `Top Plan` + `◀`/`▶` + grouped `<select>` + clickable 3D room labels) and **Collapsible Controls Sidebar** (`Hide ▸` / `◂ Controls`, `P` hotkey, `localStorage` persistence).
- **JSON Save/Open via `Blob` + `<a download>`** (never `showSaveFilePicker`), `Undo`, `Reset`, and **Z-up Binary STL Export** shifted so `minZ === 0.000000`.

---

## Phase 5: Verification, Visual Gallery & GitHub Pages Hosting

Run the complete test suite and privacy checks in [`./references/verification_checklist.md`](./references/verification_checklist.md):
1. Verify zero console errors, all 3 modes, wall stop/snap, countertop appliance drop/drag (`+36"`), sidebar collapse (`P`), room camera cycling, JSON round-trip, and binary STL `minZ === 0.0` in a real headless browser (e.g., Playwright).
2. Capture 3–4 clean preview PNGs into `docs/` (sidebar collapsed, no title blocks/addresses) and wire `README.md`.
3. Add a root `index.html` redirecting cleanly to `./web/index.html` plus an empty `.nojekyll` file at repo root for zero-build **GitHub Pages** hosting (`main` / `/ (root)`). Note: GitHub Pages on private repositories requires **GitHub Pro** (or switching repository visibility to Public).
4. Run the final privacy `grep` audit across all tracked files, `.agent/`, `AGENTS.md`, STL headers, and `git log` before pushing.
