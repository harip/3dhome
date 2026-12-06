---
name: 3d-home-room-qa-auditor
description: >
  Plan-agnostic QA orchestrator for any Three.js 3D home viewer (`web/index.html` +
  `web/model_data.js`). Dynamically discovers every room, footprint, furniture item,
  doorway, cabinet/drawer, appliance, and light from the project files, then spawns
  one dedicated QA agent per discovered room to audit placement, realism, door swing
  clearances, handle-matched cabinet logic, operational fixtures, lighting,
  walkability, dimensions/cost accuracy, and visual artifacts.
---

# 3D Home Per-Room QA Auditor Skill

Use this skill on **any** 3D floor-plan viewer project to dynamically discover every room and its contents, launch **one independent QA agent per room**, and produce a prioritized PASS/FAIL defect report.

---

## Phase 0: Dynamic Project, Room & Inventory Discovery

Before spawning any room agents, run a lightweight discovery script/inspection on the target project (`web/index.html`, `web/model_data.js`, and optional source floor-plan PDF) to build a **per-room manifest** automatically:

1. **Discover Viewer & Data Files:**
   - Locate the viewer HTML (`web/index.html`), 3D data bundle (`web/model_data.js`), local dev server URL, and optional reference floor-plan PDF.
2. **Discover Rooms & Footprints:**
   - Parse the room registry (`ROOMS`, `ROOM_FOOTPRINT_OVERRIDES`, and/or `ROOM_VIEW_ORDER` / `VIEWS`) from `web/index.html`.
   - For any room lacking explicit overrides, infer its 2D footprint from enclosing `wallBoxes` (flagging open-concept or doorway-adjacent spans for calibration review).
   - Auto-classify each room's **applicable audit modules** from its name and discovered fixtures (e.g., *Kitchen/Pantry* → appliances & cabinets; *Bath/Powder* → toilet/sink/shower; *Sunroom/Porch/Deck* → sliding/exterior doors; *Closet/Office* → built-in shelving/bookcases).
3. **Discover Per-Room Element Inventory:**
   - **Furniture:** Spatially assign every entry in `MODEL_DATA.furnitureItems` to the room footprint containing its `[ox, oy, oz]` origin.
   - **Doors & Openings:** Detect doorway gaps from collinear `wallBoxes` and match them to interactive hinged/sliding door definitions in `web/index.html`.
   - **Cabinets & Drawers:** Cluster cabinet hardware/handle geometry in `MODEL_DATA.layers` (distinguishing horizontal drawer pulls from vertical door handles and single vs. paired opposing handles) and match them to interactive cabinet/drawer definitions in `web/index.html`.
   - **Fixtures & Lights:** Spatially assign recessed ceiling lights, kitchen appliances (fridge, freezer, oven, cooktop), and bathroom fixtures to their enclosing room.

---

## Phase 1: Parallel Per-Room Agent Execution

1. Spawn **one independent QA agent per discovered room** (in parallel batches via `run_workflow` or `invoke_subagent`), passing each agent ONLY:
   - Its discovered room manifest (`name`, `view`, footprint `W × D`, assigned furniture, doors, cabinets/drawers, appliances, bath fixtures, and lights).
   - The local viewer URL and file paths.
2. Each room agent executes **both**:
   - **Static / Geometric Checks** on its manifest (AABB collisions, `y` grounding, handle-to-cabinet matching, door-sweep intersection math), AND
   - **Live Interactive Browser Checks** (Desktop `1280×800`) navigating to the room, clicking every interactive element, toggling day/night & dimensions, and capturing before/after screenshots.

---

## Phase 2: Per-Room Audit Checklist (9 Categories)

Each room agent audits every category applicable to its discovered manifest:

### A. Furniture Placement, Orientation & Realism
- [ ] **Grounded (`y` accuracy):** Floor items rest at `y ≈ 0` (`|y| <= 0.02 ft`); countertop items rest cleanly on counter/table surfaces; wall-mounted items sit flush without floating or sinking.
- [ ] **Zero Collisions:** No furniture AABB intersects `wallBoxes` or overlaps another furniture item.
- [ ] **Logical Orientation:** Beds back against walls with flanking nightstands; chairs face tables/desks with usable clearance; sofas face focal walls/TVs; rugs lie flat without z-fighting.
- [ ] **No Blank Placeholders:** Built-in closets, bookcases, and islands have real shelving/detailing (never an untextured solid block).

### B. Doors, Swing Arcs & Clearance Collisions
- [ ] **Swing Direction:** Exterior front entry door opens **outward** onto porch/landing (unless plan specifies otherwise); interior doors open cleanly without blocking narrow corridors.
- [ ] **Full-Sweep Collision Check (`0° → 86°`):** Verify the door leaf does **NOT** collide with any furniture, toilet, vanity, cabinet, wall, or adjacent door anywhere along its swing arc.
- [ ] **Floor Swing Arc Match:** The floor swing clearance arc aligns with the hinge jamb, door width, and actual open rotation direction.
- [ ] **Sliding Glass Doors (Sunrooms / Patios / Decks):** Twin glass panels sit on a floor track; clicking slides the active panel smoothly without clipping walls or furniture.

### C. Cabinets & Sliding Drawers (Strict Handle-Matched Logic)
- [ ] **Single vs. Double Door Accuracy:** Cross-check every cabinet in the room against discovered handle clusters:
  - **1 vertical handle on a bay** → MUST open as a **single door** hinged on the side *opposite* the handle (NEVER a double door).
  - **2 opposing vertical handles on one bay** → MUST open as a **double door**.
- [ ] **Sliding Drawers Separate from Doors:** Every horizontal drawer pull MUST open as a **sliding pull-out drawer**, completely separate from any cabinet door below it.
- [ ] **Closed & Open Visual Cleanliness:** Zero duplicate "cabinets over cabinets" when closed (`piv.visible === false`); open interior backing sits cleanly in front of static cabinet faces (`+0.02 ft`) with shelves/items revealed only after the door clears.

### D. Appliances & Bathroom Fixtures *(When Present in Room)*
- [ ] **Refrigerator & Freezer:** French/single doors swing cleanly; interior shelves/groceries hide before doors finish closing (`cur > 0.45`); freezer drawer slides out cleanly with frozen items.
- [ ] **Oven & Cooktop:** Oven door aligns directly beneath the cooktop (zero overlap onto adjacent cabinets), hides duplicate door when closed, opens with warm cavity glow; cooktop burners toggle animated flames on click.
- [ ] **Bathroom Fixtures:** Sculpted porcelain toilet with open-ring torus potty seat, visible water, rear tank + flush lever, and clickable hinged lid (no buried placeholder box); vanity sink + faucet + mirror; tub/shower + showerhead + glass screen.

### E. Recessed Ceiling Lights & Day/Night Behavior
- [ ] **Position & Visibility:** Every recessed fixture sits inside the room's ceiling footprint, visible and clickable even in daytime.
- [ ] **Individual Toggle:** Clicking each light toggles its bulb glow, subtle downlight cone, and `PointLight` ON/OFF with matching feedback.
- [ ] **Night Illumination:** At night sun position, the room is warmly and evenly lit with no pitch-black corners or harsh light-cone artifacts.

### F. Walkability & Play Mode Passage
- [ ] **Doorway & Pathway Clearance:** Play Mode avatar can enter and navigate the room with `>= 24"` clear walkways between furniture and walls.
- [ ] **Back-Wall X-Ray:** In `3rd Person` Play mode (`X` enabled), only walls behind the avatar turn X-Ray—never the wall in front.

### G. Dimensions & Cost-Takeoff Accuracy
- [ ] **Calibrated `W × D`:** With the Dimensions toggle checked, the room's badge matches the architectural plan callouts (no doorway ray-overshoot).
- [ ] **Exact `sq ft` in Cost Estimator:** Selecting only this room in Estimate mode reports exact `W × D` floor `sq ft` (never inflated by coarse slab triangles).

### H. Camera Preset Framing
- [ ] **Clean Room View:** Jumping to the room's preset camera frames the room cleanly—never inside a wall, behind a cabinet, or clipped by near-plane geometry.

### I. Visual Artifacts & Console Health
- [ ] **Zero Visual Glitches:** Inspect from 2 angles (overview + close-up) for z-fighting flicker, detached handles, floating items, or wall-corner gaps.
- [ ] **Zero Runtime Errors:** `0` console errors and `0` failed network requests during all interactions.

---

## Phase 3: Standardized Report & Fix Loop

Each room agent returns:

```markdown
## Room Audit: <Discovered Room Name> — [PASS | FAIL]
- **Camera Preset:** PASS / FAIL
- **Dimensions & Cost `sq ft`:** `<W> × <D>` (`~<sq ft> sq ft`) — PASS / FAIL
- **Furniture Placement & Realism:** PASS / FAIL
- **Doors & Swing Clearances:** PASS / FAIL / N/A
- **Cabinets & Drawers (Single/Double/Sliding):** PASS / FAIL / N/A
- **Appliances & Bath Fixtures:** PASS / FAIL / N/A
- **Recessed Lights (Click + Night):** PASS / FAIL / N/A
- **Walkability & X-Ray:** PASS / FAIL
- **Console / Visual Artifacts:** PASS / FAIL

### Defects Found
| Severity | Category | Element | Expected | Actual | Coords (ft) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| P0 / P1 / P2 | Cabinet / Door / Furniture / ... | `<name>` | `<expected>` | `<actual>` | `(x, y, z)` |
```

1. Aggregate all `FAIL` reports across every discovered room into one prioritized defect backlog (`P0` → `P1` → `P2`).
2. Fix all `P0` and `P1` defects in `web/index.html` (or `web/model_data.js` if structural).
3. Re-run only the failed room agents until every discovered room reports **PASS** with `0` console errors.
