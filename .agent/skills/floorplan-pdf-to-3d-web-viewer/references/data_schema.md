# Data Schema, Coordinate Transform & Python Direct Export

This document defines the exact output contract between any 3D modeling backend (SketchUp Ruby exporter or SketchUp-free Python generator) and the offline Three.js web viewer (`web/model_data.js`).

---

## 1. Coordinate System & Transform

Architectural drawings and SketchUp scripts operate in **inches** (Z-up), whereas Three.js and `web/model_data.js` operate in **feet** (Y-up).

| Axis | Architectural Plan (Inches) | Three.js World (Y-Up Feet) | Formula |
| :--- | :--- | :--- | :--- |
| Horizontal East / Right | $+X_{\text{in}}$ | $+x_{\text{ft}}$ | $x_{\text{ft}} = X_{\text{in}} / 12.0$ |
| Vertical Elevation / Up | $+Z_{\text{in}}$ | $+y_{\text{ft}}$ | $y_{\text{ft}} = Z_{\text{in}} / 12.0$ |
| Plan Rear / North | $+Y_{\text{in}}$ | $-z_{\text{ft}}$ | $z_{\text{ft}} = -Y_{\text{in}} / 12.0$ |

- **Origin `(0, 0, 0)`:** Front-left corner of the building footprint at finished floor elevation (`Z_in = 0`, `y_ft = 0`).
- **Floor Slab Depth:** Slabs typically occupy `Z_in = -6.0"..0.0"` (`y_ft = -0.5..0.0`), keeping interior finished floors aligned cleanly at `y_ft = 0.0`.
- **Precision:** Round exported vertex floats to `4` decimal places (`round(val, 4)`) to keep `web/model_data.js` compact while preserving `< 0.001"` accuracy.

---

## 2. `window.MODEL_DATA` Contract (`web/model_data.js`)

The exported file assigns a single global JavaScript object so `web/index.html` can load it via a plain `<script src="./model_data.js"></script>` tag even over `file://` without CORS restrictions:

```js
window.MODEL_DATA = {
  "title": "Architectural 3D Model",
  "units": "feet",
  "layers": {
    "Home_Existing": [
      {
        "color": [238, 234, 224],
        "opacity": 1.0,
        "positions": [ /* flat float triplets [x0, y0, z0, x1, y1, z1, ...] */ ]
      }
    ],
    "Home_Proposed": [
      {
        "color": [205, 220, 232],
        "opacity": 1.0,
        "positions": [ /* ... */ ]
      },
      {
        "color": [140, 195, 225],
        "opacity": 0.32,
        "positions": [ /* window glass triangles */ ]
      }
    ]
  },
  "furnitureItems": [
    {
      "id": "Living_L_Sofa",
      "name": "Living L Sofa",
      "origin": [28.5, 0.0, -5.6],
      "meshes": [
        {
          "color": [130, 138, 148],
          "opacity": 1.0,
          "positions": [ /* relative to origin! */ ]
        }
      ]
    }
  ],
  "wallBoxes": [
    [0.0, 0.5, -25.75, -0.5, 8.0]
  ]
};
```

### Field Specifications

1. **`title`** (`string`): Generic architectural title (e.g., `"Architectural 3D Model"`). Never include street addresses, cities, ZIPs, or homeowner names.
2. **`units`** (`"feet"`): Fixed string confirming all vertices and bounds are in Three.js feet.
3. **`layers`** (`Record<string, BatchedMesh[]>`):
   - Standard keys: `"Home_Existing"` and `"Home_Proposed"` (plus an optional fallback `"Home_Furniture"` only when `furnitureItems` is empty).
   - Each `BatchedMesh` groups triangles sharing the same `(R, G, B, opacity)` to minimize WebGL draw calls:
     - `color`: `[R, G, B]` integer tuple (`0..255`).
     - `opacity`: float in `0.0..1.0` (`< 0.98` renders as transparent glass with `depthWrite: false` and no edge outlines).
     - `positions`: flat array of `9 * num_triangles` floats in Three.js world feet.
4. **`furnitureItems`** (`FurnitureItem[]`):
   - `id`: unique identifier string (deduplicate collisions by appending `_2`, `_3`, ...).
   - `name`: human-readable label (e.g., `id.replace("_", " ")`).
   - `origin`: `[ox, oy, oz]` in Three.js world feet representing the **bottom-center** of the item's axis-aligned bounding box:
     ```text
     ox = (minX + maxX) / 2.0
     oy = minY
     oz = (minZ + maxZ) / 2.0
     ```
   - `meshes`: array of `BatchedMesh` objects whose `positions` are **shifted relative to `origin`** (`vx - ox`, `vy - oy`, `vz - oz`).
   - **Why bottom-center local coordinates matter:** Rotating around `Y` (`rotation.y`), duplicating, computing rotated footprint half-extents, probing countertop heights below `(x, z)`, and displaying architectural `Elev` deltas all assume `(0, 0, 0)` sits centered under the item's base.
   - Optional boolean `countertop`: if `true`, explicitly marks the item as countertop-placeable in the viewer.
5. **`wallBoxes`** (`Array<[minX, maxX, minZ, maxZ, maxY]>`):
   - Obstacle AABBs in **Three.js feet** (`minX < maxX`, `minZ < maxZ`, `maxY` top elevation in Three.js feet).
   - `maxY` (the 5th element) enables **countertop obstacle bypass**:
     - Full walls & tall cabinets have `maxY ≈ 8.0` ft (`96"`), or `7.0`–`7.67` ft.
     - Base counters, kitchen islands, pantry counters, and low hearths have `maxY ≤ 3.6` ft (`~36"`).
     - When dragging a countertop item (`isCountertopItem(item)`), the collision solver ignores low obstacles with `maxY <= 4.2` ft horizontally so appliances slide smoothly across counters and islands without bouncing off their base cabinets.

---

## 3. BFS Connected-Face Island Extraction Algorithm (`wallBoxes`)

In architectural wall meshes, a single wall group (`Ext_*` or `Int_*`) often contains multiple piers joined overhead by doorway headers (`z = 80"..96"`). Computing a single bounding box for the entire wall group would incorrectly seal doorways shut in 2D collision checks.

Use **BFS connected-face island extraction strictly below `z = 72.0"` (`6.0 ft`)** to isolate individual piers while ignoring doorway headers and high transoms:

```text
For each visible group `ent` in structural layers:
  Skip if `ent.name` starts with Floor_, Porch_Deck, Porch_Roof, Rear_Deck_

  If `ent.name` starts with `Ext_` or `Int_`:
    Let `visited` = empty set
    For each `face` in `ent.faces`:
      If `face` in `visited`: continue
      # Flood-fill connected faces belonging to the same lower pier
      island = []
      queue = [face]
      visited.add(face)
      while queue is not empty:
        cur = queue.pop_front()
        island.append(cur)
        for each edge in cur.edges:
          for each neighbor nb in edge.faces:
            if nb in visited: continue
            # CRITICAL: never bridge across faces whose vertices are all at header height (z >= 72")
            if any(transform(v).z < 72.0 for v in nb.vertices):
              visited.add(nb)
              queue.append(nb)

      # Extract 2D footprint strictly from vertices below 72"
      pts = [transform(v) for f in island for v in f.vertices if transform(v).z < 72.0]
      if pts is empty: continue

      min_z_in = min(transform(v).z for f in island for v in f.vertices)
      max_z_in = max(transform(v).z for f in island for v in f.vertices)
      # Skip standalone headers (min_z >= 72") and tiny door thresholds/low curbs (max_z <= 12")
      if min_z_in >= 72.0 or max_z_in <= 12.0: continue

      minX = min(p.x / 12.0 for p in pts)
      maxX = max(p.x / 12.0 for p in pts)
      minZ = min(-p.y / 12.0 for p in pts)
      maxZ = max(-p.y / 12.0 for p in pts)
      maxY = max_z_in / 12.0

      # Ignore thin glass panes or slivers <= 0.05 ft (~0.6")
      if (maxX - minX) > 0.05 and (maxZ - minZ) > 0.05:
        wallBoxes.append([round(minX, 4), round(maxX, 4), round(minZ, 4), round(maxZ, 4), round(maxY, 4)])

  Else if `ent.name` matches built-in vertical obstacles (e.g. `*_FP_*`, `*_Fridge`, `*_Counter_*`, `*_Island_Base`, `*_Shelving_*`, `*_BuiltIn_*`, `Porch_Post_*`, `Fix_*`):
    Compute full transformed bounding box `bb`
    If not empty and `bb.min.z < 72.0`:
      wallBoxes.append([
        round(bb.min.x / 12.0, 4),
        round(bb.max.x / 12.0, 4),
        round(-bb.max.y / 12.0, 4),
        round(-bb.min.y / 12.0, 4),
        round(bb.max.z / 12.0, 4)
      ])

  Else:
    Recurse into child groups
```

### Why This Works
- **Doorways (`0..80"`) stay open:** Headers occupy `z = 80"..96"`, so every header face has all vertices at `z >= 72"`. The BFS stops at the header boundary, splitting piers on either side of the door into separate AABBs.
- **Window sills (`0..30"`) stay solid:** Sills have `max_z_in >= 24" > 12"` and connect to flanking piers, so window walls remain impassable horizontally.
- **Glass panes (`0.5"` thick) are skipped:** Width/depth `0.5" = 0.0417 ft <= 0.05 ft`.

---

## 4. SketchUp-Free Python Direct-Export Helper Module

Use this self-contained Python 3 module when generating `web/model_data.js` directly from calibrated floor-plan coordinates without SketchUp.

```python
"""Direct architectural inches -> web/model_data.js generator (zero SketchUp dependency)."""

from __future__ import annotations
import json
from collections import defaultdict
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

RGB = Tuple[int, int, int]
Opening = Tuple[float, float, float, float, bool]  # (start_in, end_in, sill_z, head_z, is_window)


def make_box_tris(
    x1: float, y1: float, z1: float,
    x2: float, y2: float, z2: float,
) -> List[float]:
    """Return 36*3 = 108 floats (12 CCW outward triangles) for an axis-aligned box in Y-up feet."""
    xa, xb = (x1, x2) if x1 <= x2 else (x2, x1)
    ya, yb = (y1, y2) if y1 <= y2 else (y2, y1)
    za, zb = (z1, z2) if z1 <= z2 else (z2, z1)
    if (xb - xa) < 1e-4 or (yb - ya) < 1e-4 or (zb - za) < 1e-4:
        return []

    p: List[float] = []

    def quad(ax: float, ay: float, az: float,
             bx: float, by: float, bz: float,
             cx: float, cy: float, cz: float,
             dx: float, dy: float, dz: float) -> None:
        p.extend([
            round(ax, 4), round(ay, 4), round(az, 4),
            round(bx, 4), round(by, 4), round(bz, 4),
            round(cx, 4), round(cy, 4), round(cz, 4),
            round(ax, 4), round(ay, 4), round(az, 4),
            round(cx, 4), round(cy, 4), round(cz, 4),
            round(dx, 4), round(dy, 4), round(dz, 4),
        ])

    quad(xa, ya, zb, xb, ya, zb, xb, yb, zb, xa, yb, zb)  # +Z
    quad(xb, ya, za, xa, ya, za, xa, yb, za, xb, yb, za)  # -Z
    quad(xa, yb, za, xa, yb, zb, xb, yb, zb, xb, yb, za)  # +Y
    quad(xa, ya, zb, xa, ya, za, xb, ya, za, xb, ya, zb)  # -Y
    quad(xb, ya, zb, xb, ya, za, xb, yb, za, xb, yb, zb)  # +X
    quad(xa, ya, za, xa, ya, zb, xa, yb, zb, xa, yb, za)  # -X
    return p


class MeshBuilder:
    """Accumulates axis-aligned architectural boxes batched by (RGB, opacity)."""

    def __init__(self) -> None:
        self.buckets: Dict[Tuple[int, int, int, float], List[float]] = defaultdict(list)

    def add_box_in(
        self,
        x1_in: float, y1_in: float, z1_in: float,
        x2_in: float, y2_in: float, z2_in: float,
        rgb: RGB, opacity: float = 1.0,
    ) -> None:
        x1, x2 = sorted((x1_in / 12.0, x2_in / 12.0))
        y1, y2 = sorted((z1_in / 12.0, z2_in / 12.0))
        z1, z2 = sorted((-y1_in / 12.0, -y2_in / 12.0))
        tris = make_box_tris(x1, y1, z1, x2, y2, z2)
        if tris:
            self.buckets[(rgb[0], rgb[1], rgb[2], round(opacity, 3))].extend(tris)

    def to_meshes(self) -> List[dict]:
        return [
            {
                "color": [r, g, b],
                "opacity": op,
                "positions": verts,
            }
            for (r, g, b, op), verts in self.buckets.items()
            if verts
        ]


def arch_box_to_wall_box(
    x1_in: float, y1_in: float, z1_in: float,
    x2_in: float, y2_in: float, z2_in: float,
) -> Optional[List[float]]:
    """Convert an architectural inch box into a [minX, maxX, minZ, maxZ, maxY] obstacle."""
    xa, xb = sorted((x1_in / 12.0, x2_in / 12.0))
    ya, yb = sorted((-y1_in / 12.0, -y2_in / 12.0))
    _, zmax = sorted((z1_in, z2_in))
    zmin, _ = sorted((z1_in, z2_in))
    if zmin >= 72.0 or zmax <= 12.0 or (xb - xa) <= 0.05 or (yb - ya) <= 0.05:
        return None
    return [round(xa, 4), round(xb, 4), round(ya, 4), round(yb, 4), round(zmax / 12.0, 4)]


class ModelExporter:
    """Builds Home_Existing, Home_Proposed, furnitureItems, and wallBoxes without SketchUp."""

    def __init__(self, title: str = "Architectural 3D Model") -> None:
        self.title = title
        self.layers: Dict[str, MeshBuilder] = {
            "Home_Existing": MeshBuilder(),
            "Home_Proposed": MeshBuilder(),
        }
        self.wall_boxes: List[List[float]] = []
        self.furniture_items: List[dict] = []
        self._seen_ids: Dict[str, int] = {}

    def add_obstacle_in(
        self, x1: float, y1: float, z1: float, x2: float, y2: float, z2: float
    ) -> None:
        wb = arch_box_to_wall_box(x1, y1, z1, x2, y2, z2)
        if wb:
            self.wall_boxes.append(wb)

    def add_h_wall(
        self,
        layer: str,
        x1: float, x2: float, y1: float, y2: float,
        openings: Sequence[Opening],
        wall_rgb: RGB,
        glass_rgb: RGB = (140, 195, 225),
        frame_rgb: RGB = (75, 80, 88),
        ceiling_h: float = 96.0,
    ) -> None:
        b = self.layers[layer]
        cursor = float(x1)
        for ox1, ox2, sill_z, head_z, is_window in sorted(openings, key=lambda o: o[0]):
            ox1, ox2 = max(float(ox1), float(x1)), min(float(ox2), float(x2))
            if ox1 > cursor + 0.1:
                b.add_box_in(cursor, y1, 0.0, ox1, y2, ceiling_h, wall_rgb)
                self.add_obstacle_in(cursor, y1, 0.0, ox1, y2, ceiling_h)
            if sill_z > 0.1:
                b.add_box_in(ox1, y1, 0.0, ox2, y2, sill_z, wall_rgb)
                self.add_obstacle_in(ox1, y1, 0.0, ox2, y2, sill_z)
            if head_z < ceiling_h - 0.1:
                b.add_box_in(ox1, y1, head_z, ox2, y2, ceiling_h, wall_rgb)
            if is_window:
                ymid = 0.5 * (y1 + y2)
                ft = 1.5
                b.add_box_in(ox1 + ft, ymid - 0.25, sill_z + ft, ox2 - ft, ymid + 0.25, head_z - ft, glass_rgb, 0.32)
                b.add_box_in(ox1, y1 + 0.5, sill_z, ox2, y2 - 0.5, sill_z + ft, frame_rgb)
                b.add_box_in(ox1, y1 + 0.5, head_z - ft, ox2, y2 - 0.5, head_z, frame_rgb)
                b.add_box_in(ox1, y1 + 0.5, sill_z + ft, ox1 + ft, y2 - 0.5, head_z - ft, frame_rgb)
                b.add_box_in(ox2 - ft, y1 + 0.5, sill_z + ft, ox2, y2 - 0.5, head_z - ft, frame_rgb)
            cursor = max(cursor, ox2)
        if x2 > cursor + 0.1:
            b.add_box_in(cursor, y1, 0.0, x2, y2, ceiling_h, wall_rgb)
            self.add_obstacle_in(cursor, y1, 0.0, x2, y2, ceiling_h)

    def add_v_wall(
        self,
        layer: str,
        x1: float, x2: float, y1: float, y2: float,
        openings: Sequence[Opening],
        wall_rgb: RGB,
        glass_rgb: RGB = (140, 195, 225),
        frame_rgb: RGB = (75, 80, 88),
        ceiling_h: float = 96.0,
    ) -> None:
        b = self.layers[layer]
        cursor = float(y1)
        for oy1, oy2, sill_z, head_z, is_window in sorted(openings, key=lambda o: o[0]):
            oy1, oy2 = max(float(oy1), float(y1)), min(float(oy2), float(y2))
            if oy1 > cursor + 0.1:
                b.add_box_in(x1, cursor, 0.0, x2, oy1, ceiling_h, wall_rgb)
                self.add_obstacle_in(x1, cursor, 0.0, x2, oy1, ceiling_h)
            if sill_z > 0.1:
                b.add_box_in(x1, oy1, 0.0, x2, oy2, sill_z, wall_rgb)
                self.add_obstacle_in(x1, oy1, 0.0, x2, oy2, sill_z)
            if head_z < ceiling_h - 0.1:
                b.add_box_in(x1, oy1, head_z, x2, oy2, ceiling_h, wall_rgb)
            if is_window:
                xmid = 0.5 * (x1 + x2)
                ft = 1.5
                b.add_box_in(xmid - 0.25, oy1 + ft, sill_z + ft, xmid + 0.25, oy2 - ft, head_z - ft, glass_rgb, 0.32)
                b.add_box_in(x1 + 0.5, oy1, sill_z, x2 - 0.5, oy2, sill_z + ft, frame_rgb)
                b.add_box_in(x1 + 0.5, oy1, head_z - ft, x2 - 0.5, oy2, head_z, frame_rgb)
                b.add_box_in(x1 + 0.5, oy1, sill_z + ft, x2 - 0.5, oy1 + ft, head_z - ft, frame_rgb)
                b.add_box_in(x1 + 0.5, oy2 - ft, sill_z + ft, x2 - 0.5, oy2, head_z - ft, frame_rgb)
            cursor = max(cursor, oy2)
        if y2 > cursor + 0.1:
            b.add_box_in(x1, cursor, 0.0, x2, y2, ceiling_h, wall_rgb)
            self.add_obstacle_in(x1, cursor, 0.0, x2, y2, ceiling_h)

    def add_furniture_item(
        self,
        item_id: str,
        boxes_in: Iterable[Tuple[float, float, float, float, float, float, RGB, float]],
        countertop: bool = False,
    ) -> None:
        """boxes_in items: (x1, y1, z1, x2, y2, z2, rgb, opacity) in architectural inches."""
        mb = MeshBuilder()
        for x1, y1, z1, x2, y2, z2, rgb, op in boxes_in:
            mb.add_box_in(x1, y1, z1, x2, y2, z2, rgb, op)
        meshes = mb.to_meshes()
        if not meshes:
            return

        xs = [m["positions"][i] for m in meshes for i in range(0, len(m["positions"]), 3)]
        ys = [m["positions"][i + 1] for m in meshes for i in range(0, len(m["positions"]), 3)]
        zs = [m["positions"][i + 2] for m in meshes for i in range(0, len(m["positions"]), 3)]
        ox = round((min(xs) + max(xs)) / 2.0, 4)
        oy = round(min(ys), 4)
        oz = round((min(zs) + max(zs)) / 2.0, 4)

        for m in meshes:
            pos = m["positions"]
            for i in range(0, len(pos), 3):
                pos[i] = round(pos[i] - ox, 4)
                pos[i + 1] = round(pos[i + 1] - oy, 4)
                pos[i + 2] = round(pos[i + 2] - oz, 4)

        count = self._seen_ids.get(item_id, 0) + 1
        self._seen_ids[item_id] = count
        uid = item_id if count == 1 else f"{item_id}_{count}"
        entry = {
            "id": uid,
            "name": item_id.replace("_", " "),
            "origin": [ox, oy, oz],
            "meshes": meshes,
        }
        if countertop:
            entry["countertop"] = True
        self.furniture_items.append(entry)

    def write_model_data_js(self, out_path: str | Path) -> None:
        payload = {
            "title": self.title,
            "units": "feet",
            "layers": {k: v.to_meshes() for k, v in self.layers.items()},
            "furnitureItems": self.furniture_items,
            "wallBoxes": self.wall_boxes,
        }
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text("window.MODEL_DATA = " + json.dumps(payload, separators=(",", ":")) + ";\n", encoding="utf-8")
```
