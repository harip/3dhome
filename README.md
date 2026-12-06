# 3D Home — Floor Plan to Interactive 3D Viewer

This repository turns an architectural floor-plan PDF into a calibrated 3D home model and a standalone, offline **Three.js 3D Web Viewer & Layout Editor** where you can move and rotate existing furniture, drag-and-drop new appliances or furniture onto countertops and floors, walk through rooms, and export 3D-printable `.stl` files. It also packages the complete Python + Three.js workflow into reusable, IDE-agnostic AI skill files (`.agent/skills/`) so you can generate the same interactive viewer for any new floor-plan PDF with zero desktop CAD software required.

---

## Visual Gallery & 3D Preview

- **Live Interactive Web Viewer (GitHub Pages):** Open [`https://harip.github.io/3dhome/`](https://harip.github.io/3dhome/) directly in desktop & mobile browsers to explore, walk through, and customize the 3D home interactively (zero setup required).
- **Interactive 3D Preview on GitHub:** Click [`home_model.stl`](./home_model.stl) directly on GitHub to preview and orbit the full 3D model right in your browser.

### Interactive Layout Editor Demo

![Interactive 3D Editor Demo](docs/demo_interactive.gif)

- **Video-Game Play Mode (`Play` / `V`) & Mobile Controls:** Spawn a walking person at the Covered Porch entrance, switch between **3rd Person** (in-room camera with automatic back-wall **X-Ray (`X`)** clipping), **1st Person (`C`)**, or **Free Fly**, and walk through doorways with **arrow keys** (↑/↓ walk, ←/→ turn) or the **on-screen mobile thumb joystick**, with wall collision and live room indicator.
- **Move & Rotate Furniture (`M`):** Click and drag existing furniture across rooms with automatic wall collision and magnetic wall snapping, plus `-90°`/`+90°` rotation, duplicate, undo (`Cmd/Ctrl + Z`), and JSON Save/Open (`home_layout.json`).
- **Drag & Drop Appliances & Furniture (`+ Add Item` / `A`):** Search common items (`Instant Pot`, `Coffee Maker`, `Microwave`, `Air Fryer`, `Stand Mixer`, sofas, chairs, tables, plants), drag-and-drop them directly onto kitchen/pantry countertops (`Elev: +36"`), islands, tables, or floors, and move them freely afterward.
- **Room Navigation & Collapsible Controls (`Hide ▸` / `P`):** Switch seamlessly between **Orbit**, all **18 room camera views** (`◀` / `▶` & dropdown), and a **Collapsible Controls (`Hide ▸` / `P`)** panel for a full-canvas view.
- **Export as STL for 3D Printing (`Export STL`):** Export your customized model and furniture layout directly as a flat-bottomed (`Z = 0`) binary `.stl` file ready for 3D printing at selectable scales (`1:100`, `1:150`, `1:50`, `1:1 Inches`, or `1:1 mm`).
- **Day-to-Night Lighting & Recessed Downlights:** Scrubbing **Sun Position** past afternoon smoothly transitions sky, ground, and moonlight from golden hour (`· Dusk`) to night (`· Night`), automatically turning on warm `2800K` recessed ceiling lights across every room.

### Day-to-Night Lighting & Recessed Downlights

![Day-to-Night Lighting Demo](docs/demo_day_night.gif)

### Isometric & Full-Canvas Views
| Default View (Controls Open) | Full-Canvas View (`Hide ▸` / `P` Key) |
| :---: | :---: |
| ![Front Isometric View](docs/preview_iso_front.png) | ![Collapsed Controls View](docs/preview_panel_collapsed.png) |

### Floor Plan & Interior Details
| Top-Down Floor Plan | Kitchen & Pantry Details | Master W.I.C. (Modular System) |
| :---: | :---: | :---: |
| ![Top-Down Floor Plan](docs/preview_top_plan.png) | ![Kitchen & Pantry](docs/preview_kitchen_pantry.png) | ![Master Walk-In Closet](docs/preview_master_wic.png) |

---

## Using the Reusable AI Skill (`.agent/skills/`)

Follow these steps to turn a **different architectural floor-plan PDF** into its own interactive 3D web viewer and layout editor:

### Step-by-Step Instructions
1. **Set up your project folder:** Clone this repository (or copy `.agent/`, `AGENTS.md`, and `web/three.min.js` into a new folder).
2. **Add your floor-plan PDF:** Place your PDF inside that project folder (avoid pointing automated scripts at `~/Downloads` on macOS due to TCC permissions, and keep private PDFs listed in `.gitignore`).
3. **Run the skill with your AI agent:** Open the folder in your IDE and send this prompt (replacing `my-floorplan.pdf` with your filename):
   > `Follow @.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md and @AGENTS.md to measure @my-floorplan.pdf, generate the 3D architecture/millwork/furniture (Home_Existing, Home_Proposed, Home_Furniture) into web/model_data.js using Python ModelExporter, and build the standalone offline interactive Three.js viewer & editor in web/index.html. Verify all controls, countertop placement, wall collision, STL export, and privacy hygiene.`
4. **Run a separate full-house QA audit when you are done building (optional, not needed on every small edit):** Once your 3D home viewer and interactive fixtures are built, invoke the standalone per-room QA auditor skill to dynamically discover every room and verify furniture placement, door swing clearances, single/double/sliding cabinets, appliances, lights, walkability, and dimensions:
   > `Follow @.agent/skills/3d-home-room-qa-auditor/SKILL.md to dynamically discover all rooms in web/index.html and web/model_data.js, launch one QA agent per room against http://127.0.0.1:8765/, and produce a prioritized PASS/FAIL defect report.`

### What Will Be Generated (Output)
The agent produces a self-contained project containing:
- **`web/index.html` + `web/model_data.js` + `web/three.min.js`:** A 100% offline Three.js web app featuring:
  - **Orbit**, **Play Mode (`Play` / `V`)** with **Mobile Touch Controls** (on-screen thumb joystick, 3rd Person, 1st Person `C`, Free Fly), and **Move Furniture (`M`)** modes with swept wall collision and magnetic wall snapping.
  - **`+ Add Item` (`A`)** searchable catalog to drag-and-drop appliances (`Instant Pot`, `Coffee Maker`, `Microwave`, etc.) onto countertops (`Elev: +36"`) or furniture onto floors, then reposition them freely.
  - **All-Rooms Camera Picker** (`◀` / `▶`, grouped room dropdown, and clickable 3D room labels) plus a **Collapsible Controls Panel (`Hide ▸` / `P`)**.
  - **Save / Open Layout (`.json`)**, **Undo / Reset**, and **Grounded Z-Up Binary `.stl` Export**.
- **`home_model.stl`:** A 3D-printable and GitHub-previewable binary `.stl` sitting flat at `Z = 0`.
- **`docs/` Preview Media:** Clean rendered overview images and interactive demo assets.

### How to Open the Output
- **Live Interactive Web Viewer (GitHub Pages):** Open [`https://harip.github.io/3dhome/`](https://harip.github.io/3dhome/) directly in desktop & mobile browsers.
- **Open Locally (Instant, Zero Setup):** Double-click [`web/index.html`](./web/index.html) (or [`index.html`](./index.html)) directly in any browser — no server or internet connection needed. You can also serve it locally via:
  ```bash
  python3 -m http.server 8765 --directory web
  ```
  and visit `http://localhost:8765/`.
- **Host Interactively on GitHub Pages:** GitHub displays raw `.html` files as source code when clicked inside a repo tree, so enable **Settings → Pages → Deploy from a branch (`main` / `/ (root)`)** (pre-configured via root `index.html` + `.nojekyll`) to serve the live app at `https://<username>.github.io/<repo>/`. *(Requires Public visibility on GitHub Free, or GitHub Pro for Private repos.)*

- **Note per IDE:**
  - **Antigravity:** Automatically discovers `.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md`.
  - **Codex / Cursor / Windsurf:** Automatically reads `AGENTS.md` at the repo root, or reference `@.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md` directly in chat.
  - **Claude Code:** Reads `AGENTS.md` / `@.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md` when referenced or linked from your project instructions.

---

## Repository Structure

- [`web/index.html`](./web/index.html), [`web/model_data.js`](./web/model_data.js), [`web/three.min.js`](./web/three.min.js) — Self-contained offline Three.js interactive 3D viewer and layout editor.
- [`index.html`](./index.html) & [`.nojekyll`](./.nojekyll) — Root GitHub Pages redirect and static hosting configuration.
- [`home_model.stl`](./home_model.stl) — Grounded Z-up binary 3D model (`Z >= 0`) for GitHub 3D preview and 3D printing.
- [`house_model_plan.pdf`](./house_model_plan.pdf) — Anonymized architectural floor-plan reference sheet.
- [`docs/`](./docs/) — Gallery preview screenshots and interactive demo GIFs (`demo_interactive.gif`, `demo_day_night.gif`).
- [`AGENTS.md`](./AGENTS.md) & [`.agent/skills/`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md) — Reusable cross-IDE skills:
  - [`floorplan-pdf-to-3d-web-viewer`](./.agent/skills/floorplan-pdf-to-3d-web-viewer/SKILL.md) — Core PDF-to-3D viewer, Play mode, mobile UI, Day-to-Night lighting, Room Tour, and STL specs (`data_schema.md`, `web_viewer_spec.md`, `verification_checklist.md`).
  - [`3d-home-cost-estimator`](./.agent/skills/3d-home-cost-estimator/SKILL.md) — ZIP-indexed end-to-end construction cost estimator (`EstimationPro.ai` + offline fallback).
  - [`3d-home-interactive-fixtures`](./.agent/skills/3d-home-interactive-fixtures/SKILL.md) — Clickable doors/swing arcs, sliding doors, recessed lights, stocked fridge/freezer, handle-matched cabinets/drawers, oven/stove, and realistic bath fixtures.
  - [`3d-home-room-qa-auditor`](./.agent/skills/3d-home-room-qa-auditor/SKILL.md) — Standalone post-build per-room QA auditor (run separately once finished building).
