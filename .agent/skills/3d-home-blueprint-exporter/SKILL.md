---
name: 3d-home-blueprint-exporter
description: >
  Add a zero-dependency 2D Architectural Cyanotype Blueprint PNG exporter
  (`Export as Blueprint`) to an interactive Three.js 3D home viewer (`web/index.html`
  + `web/js/blueprint.js`). Projects live walls, multi-floor layouts, door swing arcs,
  staircases, edited furniture footprints, room labels, and exterior dimension chains
  onto a high-resolution (3000 x 2100 px) Prussian-blue blueprint with a technical
  1'/5' grid, North compass rose, graphic scale bar, and architectural title block.
---

# 3D Home Architectural Blueprint Exporter Skill

Use this skill when adding or enhancing a **2D Architectural Blueprint PNG Exporter** (`Export as Blueprint`) in a Three.js architectural floor-plan viewer.

---

## 1. Canvas Resolution & Cyanotype Styling Palette

Render onto an offscreen 2D `<canvas>` at **3000 × 2100 px** (landscape architectural D-sheet aspect ratio `10:7`) so room text, dimension chains, and furniture footprints remain crisp when printed or zoomed:

- **Background**: Radial Prussian-blue gradient (`#0e4b92` center → `#082f63` edges).
- **Technical Grid**: Clipped inside the inner border (`56px` inset), drawing 1-foot minor lines (`rgba(186, 224, 255, 0.06)`, `0.8px`) and 5-foot major lines (`rgba(186, 224, 255, 0.16)`, `1.4px`).
- **Double Architectural Border**: Outer frame `6px` white at `42px` inset; inner frame `2.2px` white at `56px` inset.
- **Typography**: Monospace architectural lettering (`"Courier New", monospace`, bold uppercase for room names and title block).

---

## 2. Uniform World-to-Sheet Projection (Three.js XZ → 2D Plan)

1. Compute the active floor's world bounding box `(minX..maxX, minZ..maxZ)` in feet, expanding for any custom rooms added to that floor.
2. Reserve clean margins (`padL = 175`, `padR = 175`, `padT = 175`, `padB = 270`) so exterior dimension chains, the North arrow, scale bar, and bottom-right title block never collide with the plan.
3. Compute a single uniform scale `pxPerFt = Math.min(drawW / worldW, drawH / worldD)` so horizontal and vertical proportions are 1:1 true to scale (`toX(wx) = originX + wx * pxPerFt`, `toY(wz) = originY + wz * pxPerFt`).

---

## 3. Live Geometry & Architectural Layers (Draw Order)

Draw layers in back-to-front architectural order so walls and dimensions stay crisp:

1. **Floor Slab Tint**: Subtle translucent white fill (`rgba(255, 255, 255, 0.055)`) over `HOUSE_SHELL_SLABS` and any custom rooms on the active floor.
2. **Live Furniture & Fixtures (`furnitureMap`)**:
   - Filter to items visible on the active floor (`activeFl === 0 ? !isFloorCustomItem : floorNum === activeFl`).
   - Transform each item by its live `position.x`, `position.z`, `-rotation.y`, and `scale.x`/`scale.z`, drawing its `localSubBoxes` bounding outline in translucent sky-blue (`rgba(186, 230, 253, 0.72)` stroke, `0.11` fill).
3. **Walls (Solid White Poché)**:
   - On Ground Floor (or floors with `copiedGroundArch === true`), draw full-height walls (`topY >= 6.5`) from `AVATAR_OBS`, respecting the `Existing` / `Proposed` layer checkboxes (`getPhaseForXZ`).
   - On blank/custom upper or basement floors, draw `HOUSE_SHELL_WALLS` plus each custom room's perimeter walls.
4. **Door Swing Arcs (`doorObstacles`)**:
   - Draw a solid door-leaf line and a dashed 90° quarter-circle swing arc (`#bae6fd`) at each doorway opening.
5. **Staircases (`mfState.stairs`)**:
   - For any staircase connected to `activeFl`, draw the stair outline, 14 tread lines, center direction arrow, and `UP` / `DN` label.
6. **Room Labels & Dimensions**:
   - Render each room name in uppercase white with its `W'–I" × D'–I"` dimensions (from `getRoomFootprint(rm)` or custom room `w`/`d`) underneath in `#bae6fd`.
   - Draw exterior overall dimension chains (North, South, West, East) with 45° architectural tick marks and centered dimension callouts.
7. **Annotations & Title Block**:
   - **North Compass Rose** in the top-right corner.
   - **Graphical Scale Bar** (`0' – 5' – 10' – 20'`) in the bottom-left corner computed directly from `pxPerFt`.
   - **Architectural Title Block** (`920 × 190 px`) in the bottom-right corner displaying Property Title, Active Floor (`Sheet`), Visible Phases, Date, and Scale (`px/ft` + sheet number `A-101`).

---

## 4. Bottom-Left Live Blueprint Preview Widget

Include a compact, always-accessible **bottom-left Blueprint Preview Card** (`#blueprint-preview-card`, positioned at `left: 14px; bottom: 54px; width: 256px;`) backed by a `500 × 350` `<canvas id="blueprint-preview-canvas">`:

- **Shared renderer**: Factor `renderBlueprintCanvas()` to produce the `3000 × 2100` master canvas, then downscale it cleanly into `#blueprint-preview-canvas` (`refreshBlueprintPreview()`) so the preview is a 1:1 miniature of the exact exported PNG.
- **Quick controls**: Provide an inline **`⬇ PNG`** download button (`#btn-bp-preview-dl`), a **`✕`** minimize button (`#btn-bp-preview-hide`) that collapses the card to a compact **`📐 Blueprint`** pill (`#btn-bp-preview-show`), and click-to-refresh on the preview canvas.
- **Zero-overlap auto-hide (`syncBlueprintPreviewVisibility`)**: Automatically suppress both the preview card and pill whenever Play Mode (`mode === 'walk'`), Cost Estimator (`mode === 'cost'`), or the Selected Furniture Inspector (`#furn-inspector.open`) is active.
- **Live sync**: Automatically re-render the preview on startup restore, whenever `Existing` / `Proposed` / `Furniture` layer toggles change, and whenever `exportBlueprintPNG()` runs.

---

## 5. UI Integration & Verification Checklist

- Place the **`📐 Export as Blueprint`** button (`#btn-export-blueprint`) inside **Controls → File & Export** and trigger download via `canvas.toBlob(..., 'image/png')` + `triggerBlobDownload(blob, filename)`.
- **Verification**:
  - Run `node --check web/js/blueprint.js`.
  - Verify the bottom-left blueprint preview renders cleanly on load, collapses to the `📐 Blueprint` pill on `✕`, and auto-hides in Play Mode, Cost Mode, and when a furniture item is selected.
  - Verify clicking **Export as Blueprint** (or `⬇ PNG` on the preview) downloads a valid PNG matching the preview for both Ground Floor (`0`) and any added floor (`1` or `-1`).
  - Confirm edited/added furniture appears at its updated position/rotation, hidden phases (`Existing`/`Proposed`) are respected, and no labels overlap the title block.
