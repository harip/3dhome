---
name: 3d-home-blueprint-exporter
description: >
  Add a zero-dependency 2D Architectural CAD Blueprint PNG exporter
  (`Export as Blueprint`) and live bottom-left preview card to an interactive Three.js
  3D home viewer (`web/index.html` + `web/js/blueprint.js`). Renders a high-resolution
  (3600 x 2400 px) black-on-white architectural CAD drawing matching licensed floor-plan
  PDFs, dynamically updated with live walls (Existing vs. Proposed hatching), true-swing
  doors, sliding doors, extracted windows, kitchen/bath/closet millwork, CAD furniture
  symbols, live ceiling lights & fans, live wall light switches & switch legs, multi-floor
  stairs, multi-tier dimension chains, Construction & Electrical legends, and Title Block.
---

# 3D Home Architectural CAD Blueprint Exporter Skill

Use this skill when adding or enhancing a **2D Architectural CAD Blueprint PNG Exporter** (`Export as Blueprint`) and live preview widget in a Three.js architectural floor-plan viewer.

---

## 1. Canvas Resolution & Black-on-White CAD Sheet Layout

Render onto an offscreen 2D `<canvas>` at **3600 × 2400 px** (`3:2` architectural D-sheet) styled after a real licensed architectural PDF:

- **Background & Frame**: 100% pure black-and-white sheet (`#ffffff` paper, `#000000` / crisp grayscale linework — zero blue accents) with a double outer black border (`5px` outer at `36px` inset, `2px` inner at `50px` inset) and true CAD lineweight hierarchy (thick exterior walls `3px`, medium partitions `2px`, fine fixtures/furniture `1.2px`, hairline dimensions `0.95px` with bold `45°` ticks).
- **Three-Zone Architectural Layout (matching original PDF)**:
  - **Left Drawing Zone**: Centered scaled floor plan with faint monochrome `1'`/`5'` grid, multi-tier exterior & interior dimension chains on all 4 sides, bottom-left graphic scale bar (`0'–20'`), top-right North compass rose, and bottom-center underlined drawing title (`EXISTING & PROPOSED <FLOOR> PLAN · SCALE: 1/4" = 1'-0"`).
  - **Inner Right Legend Column (`450px`)**: Full **Construction Legend** (7 wall/door/window/closet entries), full **Electrical & Lighting Legend** (`SCM`, `1` Bath Exhaust 50 CFM, `2` Kitchen Hood 100 CFM, Recessed Light, Ceiling Fan, Live Switch `S`, Switch Leg), and **General Energy Code Reference (IECC)**.
  - **Outer Right Title-Block Column (`390px`)**: Generic header (`3D HOME PLAN`), **Revisions** table, **Drawing Title**, **Project** (generic description — NEVER a real street address, city, state, ZIP, or personal/firm name), **Live Model Summary**, **Architectural Notes / Seal**, and bottom **Date / Project No. (`3D-01`) / Scale / DWG. NO. (`A-101`)** grid.

---

## 2. Uniform World-to-Sheet Projection (Three.js XZ → 2D Plan)

1. Compute the active floor's world bounding box `(minX..maxX, minZ..maxZ)` in feet, including rear deck, covered porch, and any custom rooms on that floor.
2. Reserve clean margins inside the left drawing zone (`padL = 175`, `padR = 165`, `padT = 165`, `padB = 270`) so multi-tier exterior dimension chains and annotations never collide with the plan.
3. Use a single uniform scale `pxPerFt = Math.min(availW / worldW, availH / worldD)` so all proportions are 1:1 true to scale (`toX(wx) = originX + wx * pxPerFt`, `toY(wz) = originY + wz * pxPerFt`).

---

## 3. Live Architectural CAD Layers (Back-to-Front Draw Order)

1. **Exterior Decks & Porch**: Rear Deck wood plank lines, railing perimeter, and steps (`DN`); Covered Porch perimeter and front steps (`DN`).
2. **Built-in Millwork, Bath Fixtures & Closets**:
   - Low-height `WALL_BOXES` (`topY < 6.5`) for counters, island, vanities.
   - Detailed CAD toilets (tank + oval bowl), oval vanity sinks, tub/shower pans with X-drain diagonals, kitchen refrigerator (`REF.`), and solid+dashed closet rod/shelf lines in Bedroom closets & W.I.C.
3. **Live Furniture CAD Symbols (`furnitureMap`)**:
   - Filter to visible items on the active floor and transform by live `(position.x, position.z, -rotation.y, scale.x, scale.z)`.
   - Render tailored CAD plan symbols: beds (headboard, pillows, folded blanket), L-sofas/sectionals (exact `localSubBoxes`), upright piano (cabinet + keyboard strip), 4-burner stove rings, double kitchen sink basins, rounded chairs/stools, dashed rugs, top-down cars, driveways, and garages.
4. **Phase-Differentiated Walls (`AVATAR_OBS` / `HOUSE_SHELL_WALLS` / custom rooms)**:
   - **Existing walls**: hollow `#ffffff` fill with bold `#0f172a` border.
   - **Proposed interior walls**: 45° diagonal hatch `CanvasPattern`.
   - **Proposed exterior / load-bearing walls**: 45° diagonal cross-hatch `CanvasPattern`.
5. **Extracted Windows (`MODEL_DATA.layers` glass panes)**:
   - Dynamically extract all Existing & Proposed window glass boxes from `MODEL_DATA.layers.Home_Existing[2]` and `Home_Proposed[2]`, clearing wall poché and drawing triple-line window sash/mullions.
6. **Accurate Doors (`doorObstacles`)**:
   - **Hinged doors**: clear wall opening, draw exact 90°-open leaf from `(hx, hz)` using `dirSign`/`swingSign`, smooth quarter-circle swing arc, and architectural door size code (`3068`, `2668`, `2468`).
   - **Sliding & bypass doors**: draw parallel overlapping double track panels.
7. **Multi-Floor Staircases (`mfState.stairs`)**: Draw treads, direction arrow, and `UP` / `DN` callout.
8. **Live Electrical & Lighting Plan (`recessedLightItems` + `lightSwitchRoots`)**:
   - Draw recessed ceiling lights (circle + crosshairs) and Bedroom ceiling fans (5-blade symbol).
   - Plot each wall light switch **`S`** at its **live** world position (automatically reflecting switches dragged in Orbit mode), connected to its ceiling light by a curved dashed switch-leg arc.
9. **Room Callouts (`ROOMS` + custom rooms) & Multi-Tier Dimension Chains**:
   - Label each room with `EXIST.` / `PROPOSED`, uppercase name, ceiling height (`CH: 8'-0"` / `CH: 10'-0"`), and exact `W × D` dimensions from `getRoomFootprint(rm)`.
   - Draw multi-tier exterior dimension chains with extension lines and 45° architectural tick marks.

---

## 4. Bottom-Left Live Blueprint Preview Widget

- Compact card `#blueprint-preview-card` (`left: 14px; bottom: 54px;`) backed by `<canvas id="blueprint-preview-canvas" width="500" height="350">`, downscaled directly from `renderBlueprintCanvas()`.
- Inline **`⬇ PNG`** (`#btn-bp-preview-dl`), **`✕`** minimize (`#btn-bp-preview-hide`) collapsing to **`📐 Blueprint`** pill (`#btn-bp-preview-show`), and auto-hide during Play Mode (`mode === 'walk'`), Cost Mode (`mode === 'cost'`), and Selected Furniture Inspector (`#furn-inspector.open`).
- Auto-refreshes whenever `Existing` / `Proposed` / `Furniture` toggles change, after pointer edits (moving furniture or light switches), or when switching floors.

---

## 5. Verification Checklist

- Run `node --check web/js/blueprint.js`.
- Verify Existing vs. Proposed wall hatching, all 24 windows, accurate hinged/sliding doors, live furniture CAD symbols, live light switches + switch legs, room labels/dimensions, and right-side legends/title block render cleanly in both the live preview and the `3600 × 2400` downloaded PNG.

---

## 6. Privacy Rule (Mandatory — Never Include Personal or Location Information)

- **NEVER** include any personal names, architect/firm names, street addresses, cities, states, counties, ZIP codes, project/parcel numbers, or region-specific codes anywhere in the blueprint title block, legends, notes, exported filenames, comments, or UI.
- Always use generic labels (`3D HOME PLAN`, `RESIDENTIAL FLOOR PLAN`, `ENERGY CODE REFERENCE (IECC)`, `Home_3D_Blueprint_<floor>.png`).
