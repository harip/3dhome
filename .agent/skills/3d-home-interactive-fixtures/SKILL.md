---
name: 3d-home-interactive-fixtures
description: >
  Add interactive architectural doors with floor swing clearance arcs, sliding glass
  doors (including 4-Season Room default), individually clickable recessed ceiling
  lights, openable kitchen appliances (French-door refrigerator, hinged oven),
  operational stove burners with animated flames, and realistic bathroom fixtures
  (porcelain toilets with clickable lids, vanity sinks/faucets/mirrors, and glass
  shower/tub enclosures) to a Three.js 3D home viewer (`web/index.html`).
---

# 3D Home Interactive Fixtures & Appliances Skill

Use this separate skill when adding clickable, animated doors, lighting, kitchen appliances, and realistic bathroom fixtures to `web/index.html` without bloating `web/model_data.js` or breaking binary `.stl` export.

---

## 1. Architecture & STL Isolation

- Mount all interactive meshes in `Interactive_Fixtures` (`interactiveGroup`) and `Recessed_Lights` (`recessedLightsGroup`) directly on `scene` — **outside** `layerGroups` (`Home_Existing`, `Home_Proposed`, `Home_Furniture`) so `exportSTL()` remains unaffected.
- Maintain two lightweight arrays:
  - `interactiveHitMeshes`: all clickable fixture meshes, each carrying `mesh.userData.onInteractiveClick = () => { ... }`.
  - `animatedFixtures`: `{ update(dt, elapsed) }` entries ticked every frame in `animate()` using exponential damping (`1 - Math.exp(-k * dt)`).
- In `pointermove` (`mode === 'orbit'`) show `cursor: pointer` when hovering `interactiveHitMeshes`; in `handleCanvasPointerEnd` (`!movedBeyondClick`), raycast `interactiveHitMeshes` first before furniture selection.

---

## 2. Hinged Doors + Swing Arcs & Sliding Glass Doors

1. **Hinged Doors (`addHingedDoor(label, x0, z0, x1, z1, swingSign, hingeAtEnd)`):**
   - Detect doorway spans from collinear `WALL_BOXES` gaps (`2.2–4.0 ft`).
   - Build a jamb-pivoted 3D door leaf (`height = 6.75 ft`, inset panel, lever handle) that smoothly rotates `0° ↔ ~86°` (`swingSign * Math.PI * 0.48`) when clicked.
   - Draw a crisp **floor swing clearance arc** (`THREE.Line` quarter-circle + radial open-edge line at `y = 0.04 ft`) so users can visually judge door swing clearance in every room.
2. **Sliding Glass Doors (`addSlidingDoor(label, x0, z0, x1, z1)`):**
   - Default for **4-Season Room** openings and **Rear Deck** patio openings (`5–6 ft` spans).
   - Render twin aluminum-framed translucent glass panels (`1` fixed + `1` sliding) on a floor track sill; clicking slides the active panel `~44%` along the track.

---

## 3. Individually Clickable Recessed Ceiling Lights

- Keep `recessedLightsGroup.visible = true` at all times so ceiling trims are visible and clickable even in daytime.
- Give each recessed fixture its own `glowMat`, `beamMat`, `PointLight` (`castShadow = false`), and `manualState` (`null` = follow Sun Position `recessFactor`, `true` = forced ON, `false` = forced OFF).
- Clicking any recessed trim/bulb toggles `manualState` and calls `syncRecessedItem(item)` immediately.

---

## 4. Interactive Kitchen Appliances & Operational Stove

1. **French-Door Refrigerator:** Mount left/right hinged stainless doors (`±1.42 rad`) + handles + cool-white interior glow panel over the built-in fridge front face; clicking toggles both doors open/closed.
2. **Oven Door:** Mount a bottom-hinged stainless + glass oven door (`1.38 rad`) + warm amber interior cavity glow over the range front; clicking swings the oven door open/closed.
3. **Operational Stove Burners:** Place 4 dark cast-iron burner grates on the cooktop (`y = 3.04 ft`) with concentric blue (`0x38bdf8`) + amber (`0xfbbf24`) flame cones; clicking toggles burners ON/OFF and animates subtle flame flicker in `animate()`.

---

## 5. Realistic Bathroom Fixtures

Replace or overlay coarse white box placeholders in every bathroom and powder room (`Bath #1`, `Bath #2`, `Powder Rm`) with realistic procedural geometry:
- **Porcelain Toilet (`addRealisticToilet`):** Sculpted pedestal base, tapered oval bowl with water basin, rear tank + lid + chrome flush lever, and a **clickable hinged seat/lid** (`0° ↔ -85°`).
- **Vanity Sink (`addRealisticVanitySink`):** Undermount porcelain rim + basin, chrome gooseneck faucet, and wall-mounted mirror.
- **Shower / Tub (`addRealisticShowerTub`):** Recessed basin, chrome drain, vertical shower riser + showerhead cone, and frameless tempered glass screen.
