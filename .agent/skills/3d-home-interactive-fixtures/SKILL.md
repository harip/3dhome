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
   - Detect **every** interior doorway span from collinear `WALL_BOXES` gaps (`2.2–4.0 ft`), including **Pantry** and utility rooms so no enclosed room is left without a door.
   - Build a jamb-pivoted 3D door leaf (`height = 6.75 ft`, inset panel, lever handle) that smoothly rotates `0° ↔ ~86°` (`swingSign * Math.PI * 0.48`) when clicked.
   - **Exterior Front Entry Door:** Set `swingSign` so the **Front Entry Door swings OUTWARD** onto the Covered Porch (matching its floor swing arc).
   - **Static Door-Sweep Clearance Gate (Full Leaf Tip `r = 0.25 → 1.00`):** Verify every hinged door's `0° → 90°` arc all the way to its **outer tip (`r = 1.00`)** against `wallBoxes`, built-in shelving, non-rug furniture (`height > 0.2 ft`), and bath fixtures. In tight rooms (powder rooms, small baths, walk-in pantries with interior wall shelving near the jamb, offices with built-in bookcases), flip the hinge jamb (`hingeAtEnd = true`), swing outward flat against an adjacent wall/vestibule, or trim encroaching built-in shelves back to leave `>= 6"` clearance.
   - Draw a crisp **floor swing clearance arc** (`THREE.Line` quarter-circle + radial open-edge line at `y = 0.04 ft`) so users can visually judge door swing clearance in every room.
   - **Play Mode Closed-Door Collision (`doorObstacles`):** Register every hinged and sliding door's closed AABB (`±0.14 ft`) in `doorObstacles` and check `d.isClosed()` inside `pushCircleOutOfWallBoxes` so the Play avatar is blocked by closed doors (with a subtle `"click door to open"` toast) and can walk straight through once clicked open (`|state.cur| >= 0.75 rad` for hinged, `>= 55%` for sliding).
2. **Sliding Glass Doors (`addSlidingDoor(label, x0, z0, x1, z1)`):**
   - Default for **4-Season Room** openings and **Rear Deck** patio openings (`5–6 ft` spans).
   - Render twin aluminum-framed translucent glass panels (`1` fixed + `1` sliding) on a floor track sill; clicking slides the active panel `~44%` along the track.
3. **Bypass Closet Doors (`addBypassClosetDoors`):**
   - For narrow recessed bedroom closet openings (`3–4 ft` wall spans), use twin wood/shaker bypass panels sliding inside the jamb so closet doors never collide with nearby beds, nightstands, or dressers.

---

## 3. Individually Clickable Recessed Ceiling Lights

- Keep `recessedLightsGroup.visible = true` at all times so ceiling trims are visible and clickable even in daytime.
- Give each recessed fixture its own `glowMat`, `beamMat`, `PointLight` (`castShadow = false`), and `manualState` (`null` = follow Sun Position `recessFactor`, `true` = forced ON, `false` = forced OFF).
- Clicking any recessed trim/bulb toggles `manualState` and calls `syncRecessedItem(item)` immediately.
- **Bedroom Rotating Ceiling Fans with Lights:** In bedrooms, replace flat recessed cans with a 5-blade **rotating ceiling fan with an integrated frosted light dome** plugged into the same `recessedLightItems` / `syncRecessedItem` day/night + click-toggle pipeline so clicking the fan toggles its light ON/OFF while the blades spin continuously.

---

## 4. Interactive Kitchen Appliances & Operational Stove

1. **French-Door Refrigerator & Pull-Out Freezer Drawer:** Mount left/right hinged stainless doors (`±1.42 rad`) + interior door bins + 3 glass shelves + 2 crisper bins stocked with colorful 3D groceries revealed **only once `state.cur > 0.45`** (so groceries never clip through the doors right before closing); add a full-width bottom freezer drawer (`+1.45 ft` slide, `freezerContents.visible = fState.cur > 0.20`) revealing an ice bin, ice cream, and frozen food boxes.
2. **Handle-Matched Single/Double Cabinets & Sliding Drawers (Zero Duplicate Doors):**
   - **Always inspect handle/pull clusters in `model_data.js`** (`[188, 194, 202]`) before placing cabinet doors: separate horizontal **top sliding drawers** (`y ~ 2.46 ft`) from vertical **bottom single doors** (`y ~ 1.16 ft`, hinge placed on the side *opposite* the handle), and only use double doors when two opposing handles share a single cabinet span.
   - **Never render duplicate closed doors over static `Home_Proposed` cabinets:** keep an invisible click hitbox (`visible: false`) when closed (`piv.visible = cur > 0.04`), and place the open interior backing at `z = +0.02 ft` in front of the static face (`contents.visible = cur > 0.20`) so shelves/groceries never z-fight or float behind the static cabinet.
3. **Oven Door (Aligned Directly Under Cooktop):** Position `ovenRoot` at the exact `x`/`z` of `Kitchen_Range_Cooktop` (not adjacent cabinets), using an invisible hitbox when closed (`ovenPivot.visible = cur > 0.04`) and swinging down with a warm cavity glow when opened.
4. **Operational Stove Burners:** Place 4 dark cast-iron burner grates on the cooktop (`y = 3.04 ft`) with concentric blue (`0x38bdf8`) + amber (`0xfbbf24`) flame cones; clicking toggles burners ON/OFF and animates subtle flame flicker in `animate()`.

---

## 5. Realistic Bathroom & Built-In Closet Fixtures

Replace or overlay coarse white box placeholders in every bathroom, powder room, and built-in closet/bookcase with realistic procedural geometry:
- **Porcelain Toilet (`addRealisticToilet`):** Sculpted pedestal base, tapered oval bowl with a recessed dark bowl well & visible blue water, **separate torus-ring oval potty seat**, rear tank + beveled lid + chrome flush lever, and a **clickable hinged lid** (`0° ↔ -85°`). Filter/strip structural `[248, 250, 252]` toilet placeholder triangles (`y <= 1.38 ft`) inside `addMeshAndEdges` (leaving vanities and tubs intact) so coarse rectangular plinths never protrude beneath the pedestal.
- **Vanity Sink (`addRealisticVanitySink`):** Undermount porcelain rim + basin, chrome gooseneck faucet, wall-mounted mirror, and front shaker cabinet doors, apron, and chrome pulls scaled to the vanity's width and depth.
- **Shower / Tub (`addRealisticShowerTub`):** Raised porcelain deck/curb rim framing the recessed basin, chrome drain, vertical shower riser + showerhead cone, and frameless tempered glass screen.
- **Built-In Office Bookcase / Closets:** Overlay any solid `WALL_BOXES` built-in shelf block (e.g., Office `BLK-IN BOOKSHELVES`) with recessed backing, vertical stiles, multi-tier shelves, and books/bins so no built-in reads as a blank block.

---

## 6. Interactive 5-Page Piano, Live 4-Channel TVs & Real-Time Planar Mirrors

1. **Interactive Upright Piano (`web/js/furniture.js`, `web/js/fur_elise_score.js`, `web/js/piano.js`):**
   - Index all 52 white keys and 36 black keys by MIDI (`21..108`) with back-edge hinges and 3 pivoted brass pedals (`soft`, `sostenuto`, `sustain`) on `itemGrp.userData.pianoRig`.
   - Play the complete, unfolded public-domain *Für Elise* (WoO 59) score with real dynamics (`pp`–`sf`), staccato, accents, multi-finger chord fingerings (`1–5`), 2-bone Arm/Leg IK onto the exact keys and brass pedals, 5-page `CanvasTexture` sheet music + bottom progress slider HUD, and a warm acoustic trichord Web Audio synth with room reverb.
   - Auto-start playing when sitting centered on the Piano Bench (`S`), use **`O`** strictly for Pause/Resume, and auto-stop cleanly at `100%` (end of Page 5) or on stand-up.
2. **Live 4-Channel Animated TVs (`attachLiveTvScreen` in `web/js/furniture.js`):**
   - Render animated `CanvasTexture` broadcasts on Living Room TV, Master Bedroom TV, and catalog 55" Smart TV (`O` / click cycles channels).
   - Keep **Ch 3 · What's New** (`TV_WHATS_NEW`) updated with the **last 3 major features added** so users can see recent updates in-world.
3. **Real-Time Planar Mirrors (`createRealMirror` in `web/js/scene.js`):**
   - Use offscreen `WebGLRenderTarget` planar reflection cameras on Entry Wall Mirror and bathroom vanity mirrors (guarded by `_isRenderingMirror` to avoid recursion).


---

## Privacy Rule (Mandatory)
- **Never add any personal or location information ever** (no names, street addresses, cities, states, ZIP codes, firm names, or identifying project numbers) in generated code, UI labels, exported files, or documentation.
