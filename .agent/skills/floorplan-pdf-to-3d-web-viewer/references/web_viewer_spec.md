# Offline Three.js Web Viewer & Interactive Layout Editor Specification

This specification details every architectural, rendering, collision, raycasting, catalog, UI, persistence, and STL export mechanism needed for `web/index.html`.

---

## 1. Offline Three.js r147 Bootstrap & Auto-Fitted Lighting

### Zero-CDN Asset Loading
Bundle the UMD build of `three.min.js` (r147 recommended) directly inside `web/` alongside `model_data.js` and `index.html`:

```html
<script src="./three.min.js"></script>
<script src="./model_data.js"></script>
```

Never reference `unpkg`, `jsdelivr`, or `cdnjs`, and never require ES module `<script type="module">` imports over HTTP—UMD `<script>` tags allow users to double-click `web/index.html` directly via `file://` as well as via `http://localhost` or GitHub Pages.

### Renderer & Auto-Fitted Shadow Frustum
1. Configure `WebGLRenderer({ antialias: true })` with `devicePixelRatio` capped at `2`, `PCFSoftShadowMap`, and `THREE.sRGBEncoding`.
2. Build structural layers (`Home_Existing`, `Home_Proposed`) first and compute an overall `THREE.Box3` around them (`modelBox`) so **every floor plan auto-centers and auto-fits lighting regardless of house dimensions**:
   ```js
   const modelBox = new THREE.Box3();
   ['Home_Existing', 'Home_Proposed'].forEach((name) => {
     if (layerGroups[name]) modelBox.expandByObject(layerGroups[name]);
   });
   const CENTER = new THREE.Vector3();
   const size = new THREE.Vector3();
   modelBox.getCenter(CENTER);
   modelBox.getSize(size);

   const groundY = Number.isFinite(modelBox.min.y) ? modelBox.min.y : -0.5;
   const shadowHalf = Math.max(size.x, size.z) * 0.72 + 16;
   const sunRadius = Math.max(size.x, size.z) * 1.35 + 20;

   sun.target.position.copy(CENTER);
   sun.shadow.camera.left = -shadowHalf;
   sun.shadow.camera.right = shadowHalf;
   sun.shadow.camera.top = shadowHalf;
   sun.shadow.camera.bottom = -shadowHalf;
   sun.shadow.camera.near = 5;
   sun.shadow.camera.far = sunRadius * 2.5;
   sun.shadow.camera.updateProjectionMatrix();

   ground.position.set(CENTER.x, groundY - 0.01, CENTER.z);
   grid.position.set(CENTER.x, groundY, CENTER.z);
   ```
3. **Edge Outlines (`EdgesGeometry`, `28°` threshold):**
   - For non-glass meshes (`opacity >= 0.98`), generate crisp outlines using `new THREE.EdgesGeometry(geom, 28)` sharing a single `LineBasicMaterial`.
   - For large scenes or dense furniture packs, attach edges per batched mesh (or skip edges on tiny hardware pulls if triangle counts grow large) so frame rates remain smooth and toggling `Edges` or disposing cloned items never leaks GPU buffers.

---

## 2. Three Interaction Modes & Selected Furniture Inspector

Support three distinct modes via toolbar buttons and single-key shortcuts:

| Mode | Shortcut | Controls & Behavior |
| :--- | :--- | :--- |
| **Orbit** | Default / `V` or `M` toggle off | Left-drag orbits (`theta`, `phi` damped), Right-drag or `Shift+Left-drag` pans, wheel zooms, click furniture to select. `fov = 40`. |
| **Walkthrough** | `V` | First-person eye height (`~5.17 ft` / `62"`). `WASD` / Arrows move (`Shift` sprint), `Q` / `E` lower/raise eye elevation, drag looks around (`yaw`, `pitch`), wheel steps forward/back. `fov = 65`. |
| **Move Furniture** | `M` | Click & drag furniture across floor or countertops (`Shift` disables magnetic wall snap and snaps coordinates to `0.5 ft` / `6"` grid). Dragging empty space orbits. `R` rotates `+15°` (`Shift+R` `+90°`), Arrow keys nudge `0.25 ft` / `3"` (`Shift+Arrow` `1.0 ft` / `12"`), `Delete`/`Backspace` hides or deletes, `Cmd/Ctrl+Z` undoes, `Cmd/Ctrl+S` saves JSON. |

### Selected Furniture Inspector (`#furn-inspector`)
Appears whenever an item is selected (highlighted with `THREE.BoxHelper`):
- **Header:** Item display name (+ `(Copy)` suffix for duplicates/catalog spawns) and `Done` (`Esc`) button.
- **Live Readout:** Architectural feet-inches coordinates and wall status:
  `X: 31'-4" · Y: 18'-6" · Elev: +36" · 90° · Wall Snap` (where plan $Y = -\text{threeZ}$ and $\text{Elev} = (\text{position.y} - \text{defaultOrigin}[1]) \times 12$).
- **Actions:** `-90°`, `-15°`, `+15°`, `+90°`, `Y -3"`, `Y +3"`, `Duplicate`, `Reset`, `Hide`, `Undo`.

---

## 3. Swept MTV Wall Collision & Magnetic Wall Snapping (`resolveWallMove`)

Prevent furniture from passing through walls—even on rapid mouse drags across `4.5"` interior partitions—while allowing countertop appliances to slide smoothly over counter bases.

### Constants & Rotated Extents
```js
const WALL_CLEARANCE = 0.04; // ~0.5" buffer between furniture & wall faces (prevents z-fighting)
const SNAP_DIST = 0.25;      // 3.0" magnetic snap threshold
const CONTACT_EPS = 0.005;   // floating-point contact tolerance
```

Because `furnitureItems` may have slightly asymmetric local bounds around their bottom-center origin and may be rotated by any angle `rotY`, compute the rotated horizontal world AABB center offset `(cx, cz)` and half-extents `(hw, hd)`:

```js
function getItemHalfExtents(itemGrp, rotY) {
  const b = itemGrp.userData.localBounds || { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5 };
  const cx0 = (b.minX + b.maxX) * 0.5;
  const cz0 = (b.minZ + b.maxZ) * 0.5;
  const hw0 = (b.maxX - b.minX) * 0.5;
  const hd0 = (b.maxZ - b.minZ) * 0.5;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return {
    cx: c * cx0 + s * cz0,
    cz: -s * cx0 + c * cz0,
    hw: Math.abs(c) * hw0 + Math.abs(s) * hd0,
    hd: Math.abs(s) * hw0 + Math.abs(c) * hd0
  };
}
```

### Obstacle Filtering (Countertop Low-Built-In Bypass)
```js
function getActiveObstacles(itemY, ignoreLowBuiltins = false) {
  if (ignoreLowBuiltins) {
    // Countertop appliances ignore counters/islands/hearths (maxY <= 4.2 ft) horizontally
    return WALL_BOXES.filter((wb) => wb.length < 5 || wb[4] > 4.2);
  }
  return WALL_BOXES.filter((wb) => wb.length < 5 || wb[4] > itemY + 0.05);
}
```

### Substepped Swept Collision + MTV + Directional Entry Check
Why all three pieces are required:
1. **Substepping (`<= 0.12 ft` per step):** A fast cursor drag across a `4.5"` (`0.375 ft`) partition would otherwise skip completely across the wall in one frame.
2. **Directional Entry Check (`enteringX` / `enteringZ`):** If an item sits near or slightly overhanging a wall corner along one axis while sliding along the other, clamping blindly on both axes causes items to teleport backward. Only clamp along X when the item actually crossed `b[0] - WALL_CLEARANCE` (moving `+X`) or `b[1] + WALL_CLEARANCE` (moving `-X`) during this substep; same for Z.
3. **Iterative Minimum Translation Vector (MTV) Cleanup:** Before and after substepping, resolve any residual corner overlap along whichever axis requires the smallest push-out.
4. **Magnetic Wall Snap (`SNAP_DIST = 0.25 ft`):** When `!e.shiftKey` and an item's side is within `0.25 ft` of a wall face along an overlapping span, snap it to `WALL_CLEARANCE` from the wall face—**only if** `!overlapsAnyObstacle` at the snapped position (preventing wall snaps from wedging into perpendicular corner walls).

```js
function padObstacle(b, pad = WALL_CLEARANCE) {
  return [b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad];
}

function overlapsAnyObstacle(x, z, ext, obstacles) {
  const ax1 = x + ext.cx - ext.hw;
  const ax2 = x + ext.cx + ext.hw;
  const az1 = z + ext.cz - ext.hd;
  const az2 = z + ext.cz + ext.hd;
  for (let i = 0; i < obstacles.length; i++) {
    const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
    if (ax1 < bx2 - CONTACT_EPS && ax2 > bx1 + CONTACT_EPS &&
        az1 < bz2 - CONTACT_EPS && az2 > bz1 + CONTACT_EPS) {
      return true;
    }
  }
  return false;
}

function pushOutOfObstaclesMTV(x, z, ext, obstacles) {
  let curX = x, curZ = z, pushed = false;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
      const ax1 = curX + ext.cx - ext.hw;
      const ax2 = curX + ext.cx + ext.hw;
      const az1 = curZ + ext.cz - ext.hd;
      const az2 = curZ + ext.cz + ext.hd;
      if (ax1 < bx2 - CONTACT_EPS && ax2 > bx1 + CONTACT_EPS &&
          az1 < bz2 - CONTACT_EPS && az2 > bz1 + CONTACT_EPS) {
        const pushLeft  = ax2 - bx1;
        const pushRight = bx2 - ax1;
        const pushFront = az2 - bz1;
        const pushBack  = bz2 - az1;
        const minPush = Math.min(pushLeft, pushRight, pushFront, pushBack);
        if (minPush === pushLeft)       curX = bx1 - ext.hw - ext.cx;
        else if (minPush === pushRight) curX = bx2 + ext.hw - ext.cx;
        else if (minPush === pushFront) curZ = bz1 - ext.hd - ext.cz;
        else                            curZ = bz2 + ext.hd - ext.cz;
        pushed = true;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: curX, z: curZ, pushed };
}

function resolveWallMove(itemGrp, targetX, targetZ, snapToWall = true, rotY = itemGrp.rotation.y, ignoreLowBuiltins = false) {
  const obstacles = getActiveObstacles(itemGrp.position.y, ignoreLowBuiltins);
  if (obstacles.length === 0) return { x: targetX, z: targetZ, hitWall: false, snapped: false };

  const ext = getItemHalfExtents(itemGrp, rotY);
  const startClean = pushOutOfObstaclesMTV(itemGrp.position.x, itemGrp.position.z, ext, obstacles);
  let curX = startClean.x, curZ = startClean.z;
  const dist = Math.hypot(targetX - curX, targetZ - curZ);
  const steps = Math.max(1, Math.ceil(dist / 0.12));
  const dx = (targetX - curX) / steps;
  const dz = (targetZ - curZ) / steps;
  let hitWall = startClean.pushed;

  for (let s = 0; s < steps; s++) {
    // 1. X substep with directional entry check
    const prevAx1 = curX + ext.cx - ext.hw;
    const prevAx2 = curX + ext.cx + ext.hw;
    let nx = curX + dx;
    let ax1 = nx + ext.cx - ext.hw, ax2 = nx + ext.cx + ext.hw;
    const az1 = curZ + ext.cz - ext.hd, az2 = curZ + ext.cz + ext.hd;
    for (let i = 0; i < obstacles.length; i++) {
      const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
      if (ax1 < bx2 - CONTACT_EPS && ax2 > bx1 + CONTACT_EPS &&
          az1 < bz2 - CONTACT_EPS && az2 > bz1 + CONTACT_EPS) {
        const enteringX = (dx > 0 && prevAx2 <= bx1 + CONTACT_EPS) || (dx < 0 && prevAx1 >= bx2 - CONTACT_EPS);
        if (!enteringX) continue;
        nx = dx > 0 ? (bx1 - ext.hw - ext.cx) : (bx2 + ext.hw - ext.cx);
        hitWall = true;
        ax1 = nx + ext.cx - ext.hw;
        ax2 = nx + ext.cx + ext.hw;
      }
    }
    curX = nx;

    // 2. Z substep with directional entry check
    const prevAz1 = curZ + ext.cz - ext.hd;
    const prevAz2 = curZ + ext.cz + ext.hd;
    let nz = curZ + dz;
    const cx1 = curX + ext.cx - ext.hw, cx2 = curX + ext.cx + ext.hw;
    let bz1Cur = nz + ext.cz - ext.hd, bz2Cur = nz + ext.cz + ext.hd;
    for (let i = 0; i < obstacles.length; i++) {
      const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
      if (cx1 < bx2 - CONTACT_EPS && cx2 > bx1 + CONTACT_EPS &&
          bz1Cur < bz2 - CONTACT_EPS && bz2Cur > bz1 + CONTACT_EPS) {
        const enteringZ = (dz > 0 && prevAz2 <= bz1 + CONTACT_EPS) || (dz < 0 && prevAz1 >= bz2 - CONTACT_EPS);
        if (!enteringZ) continue;
        nz = dz > 0 ? (bz1 - ext.hd - ext.cz) : (bz2 + ext.hd - ext.cz);
        hitWall = true;
        bz1Cur = nz + ext.cz - ext.hd;
        bz2Cur = nz + ext.cz + ext.hd;
      }
    }
    curZ = nz;
  }

  const endClean = pushOutOfObstaclesMTV(curX, curZ, ext, obstacles);
  curX = endClean.x;
  curZ = endClean.z;
  if (endClean.pushed) hitWall = true;

  // 3. Magnetic Wall Snap within SNAP_DIST
  let snapped = false;
  if (snapToWall) {
    let bestSnapX = null, bestDistX = SNAP_DIST;
    const ax1 = curX + ext.cx - ext.hw, ax2 = curX + ext.cx + ext.hw;
    const az1 = curZ + ext.cz - ext.hd, az2 = curZ + ext.cz + ext.hd;
    for (let i = 0; i < obstacles.length; i++) {
      const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
      if (az1 < bz2 - 0.05 && az2 > bz1 + 0.05) {
        const dL = Math.abs(ax2 - bx1);
        if (dL < bestDistX) { bestDistX = dL; bestSnapX = bx1 - ext.hw - ext.cx; }
        const dR = Math.abs(ax1 - bx2);
        if (dR < bestDistX) { bestDistX = dR; bestSnapX = bx2 + ext.hw - ext.cx; }
      }
    }
    if (bestSnapX !== null && !overlapsAnyObstacle(bestSnapX, curZ, ext, obstacles)) {
      curX = bestSnapX;
      snapped = true;
    }

    let bestSnapZ = null, bestDistZ = SNAP_DIST;
    const cx1 = curX + ext.cx - ext.hw, cx2 = curX + ext.cx + ext.hw;
    for (let i = 0; i < obstacles.length; i++) {
      const [bx1, bx2, bz1, bz2] = padObstacle(obstacles[i]);
      if (cx1 < bx2 - 0.05 && cx2 > bx1 + 0.05) {
        const dF = Math.abs(az2 - bz1);
        if (dF < bestDistZ) { bestDistZ = dF; bestSnapZ = bz1 - ext.hd - ext.cz; }
        const dB = Math.abs(az1 - bz2);
        if (dB < bestDistZ) { bestDistZ = dB; bestSnapZ = bz2 + ext.hd - ext.cz; }
      }
    }
    if (bestSnapZ !== null && !overlapsAnyObstacle(curX, bestSnapZ, ext, obstacles)) {
      curZ = bestSnapZ;
      snapped = true;
    }
  }

  return { x: curX, z: curZ, hitWall, snapped };
}
```

When rotating an item flush against a wall (`rotateSelected`), call `findNearestFreeSpot(itemGrp, rotY, isCountertopItem(itemGrp))` which searches outward in `0.15 ft` rings (`r = 0.15..2.5 ft`, 16 angles) so rotating never leaves furniture embedded inside a wall.

---

## 4. Countertop Surface Detection (`findSurfaceHit` & `findSurfaceYAtWorldXZ`)

Countertop appliances (`Instant Pot`, `Coffee Maker`, `Microwave`, `Air Fryer`, `Stand Mixer`, `Toaster`, `Blender`, `Knife Block`, `Potted Plant`, `Smart TV`, etc.) must land smoothly at counter/island height (`+36"` = `3.0 ft`), glide across countertops without dropping off overhanging edges prematurely, and **never snap upward onto upper wall cabinets or pantry upper shelves**.

### Surface Mesh Filtering
```js
function getSurfaceMeshes(excludeRoot = null) {
  const list = [ground];
  Object.values(layerGroups).forEach((grp) => {
    if (!grp || !grp.visible) return;
    grp.traverse((obj) => {
      if (!obj.isMesh || !isEffectiveVisible(obj)) return;
      if (excludeRoot && (obj === excludeRoot || obj.userData.furnitureRoot === excludeRoot)) return;
      // Exclude transparent window glass / low-opacity meshes so rays do not land on glass panes
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.9) return;
      list.push(obj);
    });
  });
  return list;
}
```

### Raycasting Camera Pointer (`findSurfaceHit`)
1. Cap valid horizontal resting surfaces strictly to `0 <= point.y <= 3.6 ft` (`43.2"`) and upward normal `worldNrm.y > 0.75`.
   - **Why `3.6 ft`?** Kitchen upper wall cabinets start at `54"` (`4.5 ft`) and pantry upper shelves start at `56"` (`4.67 ft`), while kitchen islands, perimeter counters, dining tables, desks, and pantry counters all sit between `28"` and `36"` (`2.33–3.0 ft`). Capping at `3.6 ft` guarantees appliances never snap onto upper cabinets when dragged under them!
2. **Vertical-Wall Blocker:** If the camera ray hits a vertical wall or tall cabinet (`worldNrm.y <= 0.75 && h.point.y > 0.25`) before any floor behind it, return `{ x: h.point.x, y: fallbackY, z: h.point.z }` immediately rather than shooting through the wall onto exterior lawn!

```js
function findSurfaceHit(clientX, clientY, excludeRoot = null) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(getSurfaceMeshes(excludeRoot), false);
  const fallbackY = excludeRoot ? excludeRoot.position.y : 0;

  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (!h.face) continue;
    normalMat3.getNormalMatrix(h.object.matrixWorld);
    worldNrm.copy(h.face.normal).applyMatrix3(normalMat3).normalize();
    if (worldNrm.y > 0.75 && h.point.y >= -0.05 && h.point.y <= 3.6) {
      return { x: h.point.x, y: Math.max(0, h.point.y), z: h.point.z };
    }
    if (h.point.y > 0.25 && worldNrm.y <= 0.75) {
      return { x: h.point.x, y: fallbackY, z: h.point.z };
    }
  }
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -fallbackY);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(plane, pt)) {
    return { x: pt.x, y: fallbackY, z: pt.z };
  }
  return { x: orbit.target.x, y: 0, z: orbit.target.z };
}
```

### 5-Point Downward Footprint Probe (`findSurfaceYAtWorldXZ`)
After resolving `(res.x, res.z)` via `resolveWallMove(..., true)`, query the vertical supporting elevation using downward rays starting from `y = 3.6 ft` at the item's center `(wx, wz)` **plus 4 inner footprint corners** (`(ox ± 0.35 * hw, oz ± 0.35 * hd)`), taking `max(y)`:

```js
function sampleSingleSurfaceY(wx, wz, surfaceList) {
  surfaceRaycaster.set(new THREE.Vector3(wx, 3.6, wz), downDir);
  const hits = surfaceRaycaster.intersectObjects(surfaceList, false);
  for (let i = 0; i < hits.length; i++) {
    const h = hits[i];
    if (!h.face) continue;
    normalMat3.getNormalMatrix(h.object.matrixWorld);
    worldNrm.copy(h.face.normal).applyMatrix3(normalMat3).normalize();
    if (worldNrm.y > 0.75 && h.point.y >= -0.05 && h.point.y <= 3.6) {
      return Math.max(0, h.point.y);
    }
  }
  return 0;
}

function findSurfaceYAtWorldXZ(wx, wz, excludeRoot = null, itemGrp = null) {
  const surfaceList = getSurfaceMeshes(excludeRoot);
  let bestY = sampleSingleSurfaceY(wx, wz, surfaceList);
  if (itemGrp) {
    const ext = getItemHalfExtents(itemGrp, itemGrp.rotation.y);
    const ox = wx + ext.cx, oz = wz + ext.cz;
    const dx = ext.hw * 0.35, dz = ext.hd * 0.35;
    const probes = [
      [ox - dx, oz - dz], [ox + dx, oz - dz],
      [ox - dx, oz + dz], [ox + dx, oz + dz]
    ];
    for (let i = 0; i < probes.length; i++) {
      const py = sampleSingleSurfaceY(probes[i][0], probes[i][1], surfaceList);
      if (py > bestY) bestY = py;
    }
  }
  return bestY;
}
```

---

## 5. `+ Add Item` Searchable Procedural Catalog (`CATALOG_ITEMS`)

Provide an expandable catalog drawer (`A` hotkey or `+ Add Item` button) populated by a procedural Three.js builder (`buildCatalogDef(id, name, category, tags, sizeLabel, countertop, parts)`):
- **Categories:** `All`, `Appliances`, `Seating`, `Tables`, `Decor`.
- **Standard Countertop Appliances (`countertop: true`):** `Instant Pot`, `Coffee Maker`, `Microwave`, `Air Fryer`, `Stand Mixer`, `Toaster`, `Blender`, `Knife Block` (plus `Potted Plant` and `55" Smart TV` which can sit on tables/consoles or floors).
- **Standard Floor Furniture (`countertop: false`):** `Accent Chair`, `2-Seat Loveseat`, `3-Seat Sofa`, `Dining Chair`, `Bar Stool`, `Ottoman / Pouf`, `Coffee Table`, `Side Table`, `Computer Desk`, `Bookshelf`, `Floor Lamp`.
- **Placement Interactions:**
  - **Drag-and-Drop:** Dragging a card onto the 3D canvas displays a floating ghost tag and drops onto `findSurfaceHit(e.clientX, e.clientY)` followed by `resolveWallMove` and `findSurfaceYAtWorldXZ`.
  - **Click-to-Place:** Clicking a card without dragging spawns at the center of the active viewport (`findSurfaceHit(centerX, centerY)`) and switches to `Move Furniture` mode (`edit`).
- **`isCountertopItem(itemGrp)` Detection:** Check all three signals so both catalog items and imported/saved clones behave consistently:
  1. Explicit `itemGrp.userData.isCountertop === true` or template `tmpl.countertop === true`.
  2. Default resting height `itemGrp.userData.defaultOrigin?.[1] >= 2.0` ft.
  3. Name-matching fallback regex: `/instant.?pot|coffee|microwave|air.?fryer|mixer|toaster|blender|knife|kettle|espresso|plant|tv/i`.

---

## 6. Compact All-Rooms Camera Bar, 3D Labels & Collapsible Controls

1. **Compact Camera Bar:**
   - Primary buttons: `Iso Front` | `Iso Rear` | `Top Plan`
   - Room switcher: `◀` | `<select id="room-view-select">` grouped with `<optgroup>` tags (e.g., *Exterior & Entry*, *Living & Kitchen*, *Bedrooms & Baths*) | `▶`
   - `ROOM_VIEW_ORDER` array synchronizes `◀` / `▶` cycling and dropdown selection.
2. **Clickable Projected 3D Labels:**
   - Each room entry `{ name, view, x, y, z, prop }` projects from architectural inches `(x/12, z/12, -y/12)` into screen coordinates each animation frame (`projVec.copy(pos).project(camera)`), hides when behind the near/far clip (`z < -1 || z > 1`), and calls `goToView(r.view)` on click.
3. **Collapsible `.sidebar` Control Panel:**
   - Include a `Hide ▸` button inside the sidebar header and a floating `◂ Controls` button shown when collapsed.
   - Bind hotkey `P` (when focus is not in an `<input>` or `<select>`) to toggle collapse state, and persist collapsed state in `localStorage` so clean full-screen walkthroughs and screenshots stay uncluttered.

---

## 7. JSON Persistence (`Blob` Only) & Z-Up Binary STL Exporter

### JSON Layout Save / Open / Undo / Reset
- **Format:**
  ```json
  {
    "format": "home3d-layout-v1",
    "savedAt": "2026-01-01T00:00:00.000Z",
    "tags": { "existing": true, "proposed": true, "furniture": true },
    "display": { "labels": true, "edges": true, "shadows": true, "sunDeg": 62 },
    "items": { "<id>": { "x": 0, "y": 0, "z": 0, "ry": 0, "visible": true } },
    "clones": [{ "id": "...", "sourceId": "...", "name": "...", "x": 0, "y": 0, "z": 0, "ry": 0, "visible": true }]
  }
  ```
- **Download Rule:** **ALWAYS** trigger file downloads (`home3d_layout.json` and `.stl`) using `Blob` + `<a download>` (`triggerBlobDownload`):
  ```js
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  ```
  **NEVER use `window.showSaveFilePicker()`**—it throws `AbortError` or `SecurityError` in headless browsers, automated tests, sandboxed iframes, and IDE webviews.

### Binary Z-Up STL Exporter (`generateBinarySTL(scaleFactor)`)
Export all currently visible, non-glass meshes (`opacity >= 0.6`) with world transforms baked into Z-up coordinates (`(x * scale, -z * scale, y * scale)`):
1. Collect visible meshes whose effective visibility chain (`isEffectiveVisible(obj)`) is true and `opacity >= 0.6` (excluding transparent glass panes).
2. Perform a **global `minZ` pass** across all transformed vertices (do not hardcode `+0.5` ft slab offset, because different plans may use `4"`, `6"`, or `8"` slabs or elevated foundations).
3. Subtract `minZ` from every STL vertex's Z coordinate in the binary write pass so the exported model always rests **flush on the 3D printer build plate (`minZ === 0.000000`)**.
4. Compute normalized triangle normals via `crossVectors(vB - vA, vC - vA).normalize()`.
5. Write an 80-byte generic ASCII header (`"Home 3D Architectural Model - Binary STL (Z-up)"` padded with spaces `0x20`), little-endian `uint32` triangle count at byte `80`, and `50` bytes per triangle (`3*float32` normal, `9*float32` vertices, `uint16` attribute `0`) for a total buffer size of `84 + 50 * totalTris` bytes.

```js
function generateBinarySTL(scaleFactor) {
  scene.updateMatrixWorld(true);
  const meshes = [];
  let totalTris = 0;

  Object.values(layerGroups).forEach((root) => {
    if (!root || !root.visible) return;
    root.traverse((obj) => {
      if (!obj.isMesh || !isEffectiveVisible(obj)) return;
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.6) return;
      const pos = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position;
      if (!pos || pos.count < 3) return;
      const idx = obj.geometry.index;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      if (triCount > 0) {
        meshes.push({ mesh: obj, pos, idx, triCount });
        totalTris += triCount;
      }
    });
  });

  // Pass 1: find exact global minZ across transformed world coordinates
  const vTmp = new THREE.Vector3();
  let minZ = Infinity;
  meshes.forEach(({ mesh, pos }) => {
    const mw = mesh.matrixWorld;
    for (let i = 0; i < pos.count; i++) {
      vTmp.fromBufferAttribute(pos, i).applyMatrix4(mw);
      const sz = vTmp.y * scaleFactor;
      if (sz < minZ) minZ = sz;
    }
  });
  if (!Number.isFinite(minZ)) minZ = 0;

  // Pass 2: write binary STL shifted by -minZ so minZ === 0.000000
  const buffer = new ArrayBuffer(84 + totalTris * 50);
  const view = new DataView(buffer);
  const header = 'Home 3D Architectural Model - Binary STL (Z-up)';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  }
  view.setUint32(80, totalTris, true);

  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nrm = new THREE.Vector3();
  const bake = (v, mw) => {
    v.applyMatrix4(mw);
    v.set(v.x * scaleFactor, -v.z * scaleFactor, v.y * scaleFactor - minZ);
  };

  let offset = 84;
  meshes.forEach(({ mesh, pos, idx, triCount }) => {
    const mw = mesh.matrixWorld;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0); bake(vA, mw);
      vB.fromBufferAttribute(pos, i1); bake(vB, mw);
      vC.fromBufferAttribute(pos, i2); bake(vC, mw);

      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      nrm.crossVectors(e1, e2).normalize();

      view.setFloat32(offset, nrm.x, true);
      view.setFloat32(offset + 4, nrm.y, true);
      view.setFloat32(offset + 8, nrm.z, true);
      view.setFloat32(offset + 12, vA.x, true);
      view.setFloat32(offset + 16, vA.y, true);
      view.setFloat32(offset + 20, vA.z, true);
      view.setFloat32(offset + 24, vB.x, true);
      view.setFloat32(offset + 28, vB.y, true);
      view.setFloat32(offset + 32, vB.z, true);
      view.setFloat32(offset + 36, vC.x, true);
      view.setFloat32(offset + 40, vC.y, true);
      view.setFloat32(offset + 44, vC.z, true);
      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }
  });

  return { buffer, triCount: totalTris };
}
```
