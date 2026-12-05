# 3D Home — Interactive Floor Plan, Viewer & Reusable AI Skill

3D architectural floor plan, detailed interior build-out, standalone offline **Three.js 3D Web Viewer & Layout Editor**, and a reusable, IDE-agnostic **AI Skill** (`.agent/skills/`) for generating interactive 3D web viewers from any architectural floor-plan PDF (`55'-0" × 34'-0"` main footprint, `10'-0" × 12'-0"` Proposed 4-Season Room, `7'-0" × 4'-0"` Proposed Covered Porch, `8'-0"` ceiling height, `6"` exterior walls, and `4.5"` interior partitions).

---

## Interactive 3D Viewer & Repository Files

### Running Interactive HTML (`web/index.html`)
[`web/index.html`](./web/index.html) is a 100% self-contained, offline-capable Three.js application (bundled with [`web/three.min.js`](./web/three.min.js) and [`web/model_data.js`](./web/model_data.js)) — **no SketchUp license, internet connection, or build step required**.

- **Open Locally (Instant):** Clone or download this repository and double-click [`web/index.html`](./web/index.html) (or open [`index.html`](./index.html)) in any browser.
- **Interactive Hosting via GitHub Pages (Zero Deploy Scripts):**
  - GitHub intentionally renders raw `.html` files as source code when clicked inside the repository file browser (unlike `.stl` files).
  - This repo includes root [`index.html`](./index.html) and [`.nojekyll`](./.nojekyll) pre-configured so GitHub Pages serves the live interactive viewer automatically at `https://<username>.github.io/<repo>/` (or `https://harip.github.io/3dhome/`) on every push via **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)**. *(Note: GitHub Free only serves GitHub Pages on Public repositories; Private repository Pages requires GitHub Pro/Team.)*

### GitHub-Rendered 3D Models (Click Directly on GitHub to Orbit in 3D)
- [`home_model.stl`](./home_model.stl)
- [`home_model_final.stl`](./home_model_final.stl)

---

## 3D Visual Gallery

### Front Isometric Overview & Full-Canvas Collapsed View
| Default View (Controls Open) | Full-Canvas View (`Hide ▸` / `P` Key) |
| :---: | :---: |
| ![Front Isometric View](docs/preview_iso_front.png) | ![Collapsed Controls View](docs/preview_panel_collapsed.png) |

### Top-Down Floor Plan, Kitchen & Master Walk-In Closet
| Top-Down Floor Plan | Kitchen & Pantry Details | Master W.I.C. (Modular System) |
| :---: | :---: | :---: |
| ![Top-Down Floor Plan](docs/preview_top_plan.png) | ![Kitchen & Pantry](docs/preview_kitchen_pantry.png) | ![Master Walk-In Closet](docs/preview_master_wic.png) |

---

## Web Viewer & Layout Editor Features

- **Collapsible Control Panel (`Hide ▸` / `◂ Controls` / `P`):** Slide the right panel away to maximize 3D viewport real estate and toggle it back anytime (`P` or `◂ Controls`; state persists in `localStorage`).
- **Orbit (`Orbit`):** Left-drag to orbit, right-drag / Shift+drag to pan, scroll to zoom, or click any furniture item to inspect.
- **First-Person Walkthrough (`Walkthrough` / `V`):** Walk through every room and open doorway (`WASD` / arrow keys + drag to look around, `Q`/`E` elevation).
- **Compact All-Rooms Camera Picker:** Jump directly to `Iso Front`, `Iso Rear`, `Top Plan`, or any of the **18 rooms/zones** via `◀` / `▶`, the grouped `Jump to Room...` dropdown, or by clicking floating 3D room labels.
- **Move Furniture (`Move Furniture` / `M`):**
  - Select and drag items across the floor or countertop with **swept MTV wall collision & magnetic wall snapping** so items cannot clip through walls.
  - Rotate (`-90°` / `-15°` / `+15°` / `+90°` / `R`), adjust height (`Y -3"` / `Y +3"`), duplicate, hide/delete, reset, or undo (`Cmd/Ctrl + Z`).
- **`+ Add Item` Searchable Catalog (`A`):** Search appliances and furniture (`Instant Pot`, `Coffee Maker`, `Microwave`, `Air Fryer`, `Stand Mixer`, `Toaster`, `Blender`, sofas, chairs, tables, plants) and drag-and-drop onto kitchen/pantry counters (`Elev: +36"`), islands, tables, or floors.
- **Save & Open Layouts (`Save` / `Open`):** Export customized layouts to `home_layout.json` and re-open anytime (auto-saves to `localStorage`).
- **Export Binary STL (`Export STL`):** Export the visible model and custom layout grounded at `Z = 0` as a binary `.stl` (`1:100`, `1:150`, `1:50`, `1:1 (Inches)`, or `1:1 (mm)`).

---

## Using the Reusable AI Skill (`.agent/skills/`) on a New Floor Plan PDF

This repository packages the complete engineering methodology into an IDE-agnostic skill so any AI coding agent (**Antigravity**, **Cursor**, **Claude Code**, **Codex**, **Windsurf**) can convert a **new floor-plan PDF** into a calibrated 3D model and standalone offline interactive web viewer/editor.

### Skill File Structure
- [`AGENTS.md`](./AGENTS.md) — Cross-IDE agent entrypoint and privacy guardrails.
- [`.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md) — Master 6-phase workflow (PDF calibration → 3D architecture & interiors → export → Three.js viewer/editor → verification).
- [`references/data_schema.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/data_schema.md) — `window.MODEL_DATA` JSON schema, Y-up feet transform, BFS doorway-header exclusion (`wallBoxes`), and a SketchUp-free Python generator helper.
- [`references/web_viewer_spec.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/web_viewer_spec.md) — Complete Three.js viewer architecture, swept MTV wall collision, `<= 3.6 ft` countertop surface raycasting, searchable catalog, collapsible panel, and grounded binary STL export.
- [`references/sketchup_mcp_setup.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/sketchup_mcp_setup.md) — SketchUp Ruby idioms (`Home_Existing`, `Home_Proposed`, `Home_Furniture`), nested sub-group material isolation, and non-blocking SketchUp 2027 MCP patches.
- [`references/verification_checklist.md`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/references/verification_checklist.md) — Functional, visual, STL, privacy, and GitHub Pages checks.

### How to Run on a Different Floor Plan PDF
1. **Create a new project folder** and copy `.agent/` and `AGENTS.md` into it (plus `web/three.min.js` if working fully offline).
2. **Copy your architectural floor-plan PDF** into that project folder (avoid pointing automated scripts directly at `~/Downloads` on macOS to prevent TCC permission blocks; keep `*.pdf`, `*.skp`, `*.skb` in `.gitignore`).
3. **Choose your modeling path:**
   - **Path A (With SketchUp):** Run `./setup_home_sketchup.sh` (or follow `references/sketchup_mcp_setup.md`) and start `Extensions > SketchupMCP > Start Server`.
   - **Path B (No SketchUp needed):** Use the Python `ModelExporter` helper in `references/data_schema.md` to generate `web/model_data.js` directly from measured box primitives.
4. **Prompt your AI agent** in your IDE:
   > `Follow @.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md and @AGENTS.md to measure @my-new-floorplan.pdf, generate the 3D architecture/millwork/furniture (`Home_Existing`, `Home_Proposed`, `Home_Furniture`), export `web/model_data.js`, and build the standalone offline interactive Three.js viewer & editor in `web/index.html`. Verify all controls, countertop placement, wall collision, STL export, and privacy hygiene.`

- **Note per IDE:**
  - **Antigravity:** Automatically discovers `.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md`.
  - **Codex / Cursor / Windsurf:** Automatically reads `AGENTS.md` at the repo root, or reference `@.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md` directly in chat.
  - **Claude Code:** Reads `AGENTS.md` / `@.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md` when referenced or linked from your project instructions.

---

## Project Scripts

- [`build_home.rb`](./build_home.rb) — Parametric SketchUp Ruby builder for walls, openings, kitchen/pantry millwork, and decks (`Home_Existing`, `Home_Proposed`).
- [`add_furniture_home.rb`](./add_furniture_home.rb) — Parametric furniture builder including Living Room, Dining, 4-Season Room, Master Suite, and modular Walk-In Closet (`Home_Furniture`).
- [`export_web_viewer.rb`](./export_web_viewer.rb) — Exports SketchUp layers, bottom-center pivoted furniture meshes, and wall collision boxes to [`web/model_data.js`](./web/model_data.js).
- [`setup_home_sketchup.sh`](./setup_home_sketchup.sh) — macOS SketchUp 2027 MCP workspace setup helper.
