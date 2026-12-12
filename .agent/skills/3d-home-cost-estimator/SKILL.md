---
name: 3d-home-cost-estimator
description: >
  Add a ZIP-indexed, end-to-end New Construction Cost Estimator module to an
  interactive Three.js 3D architectural viewer (`web/index.html` + `web/model_data.js`).
  Supports 5-digit US ZIP lookup via EstimationPro.ai (`EPCI`, `Low`/`Typical`/`High`
  item bands, and labor-vs-commodity scaling) with automatic offline fallback, smart
  `Room` / `Box Select` / `Element` multi-selection on `Home_Proposed` with exact
  `0.25 ft` 2D union `sq ft` takeoff, and a mobile-friendly bottom-sheet + modal UI.
---

# 3D Home End-to-End Cost Estimator Skill

Use this skill when adding or updating the **New Construction Cost Estimator** (`Estimate` mode) on top of a calibrated Three.js architectural viewer (`web/index.html` + `web/model_data.js`).

---

## 1. Strict Dimensional & Takeoff Accuracy Rules

1. **PDF-Calibrated Room Footprints (`ROOM_FOOTPRINT_OVERRIDES`):**
   - Never rely solely on naive ray-marching from room centers to determine room bounds—rays pass through open doorways and open-concept zones, inflating dimensions (e.g., `10'-0" × 12'-0"` becoming `14' × 11'-6"`).
   - Always cross-check every room's `minX, maxX, minZ, maxZ` against the source PDF's explicit dimension callouts, `WALL_BOXES` inner faces, and exterior deck/porch mesh bounds.
2. **Exact `0.25 ft` 2D Union Area (`estFloorSqFt`):**
   - Never sum coarse floor/slab mesh triangles to compute `sq ft`—a single slab triangle can span multiple rooms and inflate a `120 sq ft` room to `220+ sq ft`.
   - Rasterize the union of all selected `ROOM_FOOTPRINT_OVERRIDES` and `Box Select` rectangles on a `0.25 ft` 2D grid so overlapping rooms and boxes are never double-counted.
3. **Deduplicated Geometry Mask (`Uint8Array`):**
   - Index `layerGroups['Home_Proposed']` triangles once (`ensureCostIndex()`), mapping each mesh's RGB material color to its construction trade (`slab`, `walls`, `glazing`, `cabinets`, `countertops`, `wood_deck`, `fixtures`).
   - Combine `Room`, `Box Select`, and `Element` selections into a per-mesh `Uint8Array` bitmask before computing quantities and building the emerald `Cost_Highlight` overlay.

---

## 2. Selection Interactions (`Room`, `Box Select`, `Element`)

- **`Room` (`#cost-tool-room`):** Clicking a room on the 3D floor plan or clicking its `.room-label` toggles all `Home_Proposed` geometry inside that room's `getRoomFootprint(room)` bounds. Include `Select All New` and `Clear` buttons.
- **`Box Select` (`#cost-tool-rect`):** Dragging on the canvas renders a dashed `#cost-marquee` overlay, projects the corners onto the `y = 0` ground plane (`screenToFloorXZ`), and adds the resulting `(minX, maxX, minZ, maxZ)` region for partial-room or custom-area selection.
- **`Element` (`#cost-tool-elem`):** Raycasts `Home_Proposed` meshes and clusters nearby triangles around the hit point (`±2.6–4.5 ft` in XZ) to select individual walls, windows, cabinets, or countertops.

---

## 3. Live ZIP Pricing & End-to-End Cost Model (`EstimationPro.ai` + Offline Fallback)

1. **ZIP Multiplier (`GET https://estimationpro.ai/api/v1/multipliers?zip=<zip>`):**
   - No API key required, CORS-enabled (`*`). Returns `multiplier`, `regionDetail.laborMultiplier`, and metro/state `label`.
   - Compute `EPCI = Math.round(multiplier * 100)`.
   - Fall back automatically to `zippopotam.us` + a 3-digit US ZIP prefix table (`getRegionalCostByZip`) if offline or rate-limited.
2. **Trade Unit Rates (`GET https://estimationpro.ai/api/v1/costs?trade=<trade>&zip=<zip>`):**
   - Fetch and cache (`zip:trade`) live `low`, `typical`, and `high` rates across `concrete`, `drywall`, `windows`, `cabinetry`, `countertops`, `flooring`, `electrical`, `plumbing`, and `hvac`.
   - Apply `laborFactor` to labor-heavy trades (`electrician-hourly`, `plumber-hourly`, drywall/paint labor), `multiplier` to installed trades, and keep commodity materials (`drywall-sheet-4x8`) unscaled.
3. **End-to-End Soft Costs & Attribution:**
   - Add **Architecture, Engineering & Permits (`7%`)**, **GC Overhead, Supervision & Profit (`15%`)**, and **Project Contingency (`10%`)** on top of hard trade costs.
   - Display `Low – Mid – High` range, `$/sq ft`, estimated schedule (`weeks`), `Copy Summary`, and include attribution to `https://estimationpro.ai/api` in the modal footer.

---

## 4. Mobile-Friendly Layout (`<= 760px`)

- **Topbar:** Keep `.mode-bar` compact (`font-size: 10.5px; padding: 6px 5px;`) so all 5 mode buttons (`Orbit`, `Play`, `Move Furniture`, `+ Add Item`, `Estimate`) fit on one row at `390px` width without horizontal overflow.
- **Bottom-Sheet `#cost-panel`:** Dock at bottom (`max-height: 40vh; border-radius: 16px 16px 0 0; padding-bottom: calc(10px + env(safe-area-inset-bottom))`), hide `.sidebar-expand-btn` while open, and set `.cost-zip-input` `font-size: 16px` to prevent iOS Safari auto-zoom.
- **Bottom-Aligned Scrollable `#cost-modal`:** Keep KPIs in a compact 3-column grid (`font-size: 12.5px`), table at `10.5px`, and `max-height: 84vh` with `-webkit-overflow-scrolling: touch`.

---

## 5. Verification Checklist

- [ ] Desktop (`1280 × 800`) & Mobile (`390 × 844`): `document.documentElement.scrollWidth <= window.innerWidth`, 0 console errors, 0 failed network requests.
- [ ] Entering a 5-digit ZIP (e.g., `02138`) updates `#cost-zip-loc` with metro label and multiplier (`1.18x`).
- [ ] Selecting a single calibrated room (e.g., `4-Season Room`) reports exact `sq ft` (`~120 sq ft`), and `Box Select` + `Element` multi-selection highlights and deduplicates properly.
- [ ] Clicking **Estimate Cost** opens the modal with live `EstimationPro.ai` EPCI + Low/Mid/High breakdown, soft costs, and attribution.
- [ ] **Multi-Floor Integration (`web/js/cost.js`):** Include added basements, upper floors, custom rooms, and staircases in the cost estimate, and automatically hide `#floor-hud` (and `#blueprint-preview-card`) while `mode === 'cost'` so panels never overlap.


---

## Privacy Rule (Mandatory)
- **Never add any personal or location information ever** (no names, street addresses, cities, states, ZIP codes, firm names, or identifying project numbers) in generated code, UI labels, exported files, or documentation.
