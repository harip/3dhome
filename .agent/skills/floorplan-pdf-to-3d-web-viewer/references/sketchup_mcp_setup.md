# SketchUp Ruby Modeling Idioms, Exporter & MCP Setup Guide

This guide documents **Path A** (SketchUp 2027 Ruby API + SketchUp MCP) for building the 3D architecture and furniture and exporting `web/model_data.js`. (For a zero-SketchUp workflow, use the Python generator in [`./data_schema.md`](./data_schema.md).)

---

## 1. Standard Layers, Units & Ruby Modeling Idioms

### Units & Top-Level Organization
Always lock SketchUp to **Architectural – Inches** and organize every entity into three generic top-level groups paired with matching SketchUp Tags/Layers:
- `Home_Existing` — Existing exterior/interior walls, floor slabs, windows, and context bath fixtures.
- `Home_Proposed` — Proposed additions, new partitions, kitchen/pantry millwork, fireplace, porches, and rear decks.
- `Home_Furniture` — All movable room furniture (`item_group` per movable object).

```ruby
CEILING_H = 96.0  # 8'-0" default ceiling height
EXT_T     = 6.0   # 6" exterior walls
INT_T     = 4.5   # 4.5" interior partitions
DOOR_H    = 80.0  # 6'-8" standard doorway clear height

uo = model.options['UnitsOptions']
uo['LengthUnit']   = 0  # Inches
uo['LengthFormat'] = 1  # Architectural
```

### Critical Sub-Group Rule for `box(...)`
**Every primitive box in furniture and multi-material millwork MUST be created inside its own nested `Sketchup::Group`:**

```ruby
def self.box(ents, x1, y1, z1, x2, y2, z2, mat = nil)
  xa, xb = [x1.to_f, x2.to_f].minmax
  ya, yb = [y1.to_f, y2.to_f].minmax
  za, zb = [z1.to_f, z2.to_f].minmax
  return if (xb - xa) < 0.05 || (yb - ya) < 0.05 || (zb - za) < 0.05

  sub = ents.add_group
  pts = [
    Geom::Point3d.new(xa, ya, za),
    Geom::Point3d.new(xb, ya, za),
    Geom::Point3d.new(xb, yb, za),
    Geom::Point3d.new(xa, yb, za)
  ]
  face = sub.entities.add_face(pts)
  return unless face
  face.reverse! if face.normal.z < 0
  face.pushpull(zb - za)
  sub.material = mat if mat
  sub
end
```

**Why this is non-negotiable:**
If two adjacent boxes (e.g., walnut sofa plinth and gray upholstery cushion, or stainless door pull and white shaker cabinet door) are pushpulled directly inside the same `Entities` collection, SketchUp automatically intersects/merges touching coplanar faces, causing one material to overwrite or bleed across the neighbor and producing stray z-fighting or broken material buckets during export. Wrapping each primitive in its own `sub = ents.add_group` isolates geometry while keeping the outer furniture item (`item_group(parent, name)`) unified as one selectable object.

### Wall Opening Cutters (`add_h_wall` / `add_v_wall`) & `clean_coplanar_edges`
Model horizontal (X-spanning) and vertical (Y-spanning) walls by sorting openings along their span and emitting solid piers, window sills, headers (`head_z..h`), and recessed glazed window units:

```ruby
def self.clean_coplanar_edges(ents)
  to_erase = ents.grep(Sketchup::Edge).select do |e|
    next false unless e.valid? && e.faces.length == 2
    f1, f2 = e.faces
    f1.normal.parallel?(f2.normal) && f1.material == f2.material
  end
  ents.erase_entities(to_erase) unless to_erase.empty?
end

# openings: array of [span_start, span_end, sill_z, head_z, is_window]
def self.add_h_wall(parent_ents, name, x1, x2, y1, y2, openings = [], wall_mat = nil, glass_mat = nil, frame_mat = nil, h = CEILING_H)
  g = parent_ents.add_group
  g.name = name
  ents = g.entities
  cursor = x1.to_f

  openings.sort_by { |o| o[0] }.each do |ox1, ox2, sill_z, head_z, is_window|
    ox1 = [ox1.to_f, x1.to_f].max
    ox2 = [ox2.to_f, x2.to_f].min
    add_box(ents, cursor, y1, 0, ox1, y2, h, wall_mat) if ox1 > cursor + 0.1
    add_box(ents, ox1, y1, 0, ox2, y2, sill_z, wall_mat) if sill_z > 0.1
    add_box(ents, ox1, y1, head_z, ox2, y2, h, wall_mat) if head_z < h - 0.1

    if is_window
      ymid = (y1 + y2) / 2.0
      ft = 1.5
      add_solid_group(ents, "#{name}_glass",   ox1 + ft, ymid - 0.25, sill_z + ft, ox2 - ft, ymid + 0.25, head_z - ft, glass_mat)
      add_solid_group(ents, "#{name}_frame_b", ox1, y1 + 0.5, sill_z,      ox2,      y2 - 0.5, sill_z + ft, frame_mat)
      add_solid_group(ents, "#{name}_frame_t", ox1, y1 + 0.5, head_z - ft, ox2,      y2 - 0.5, head_z,      frame_mat)
      add_solid_group(ents, "#{name}_frame_l", ox1, y1 + 0.5, sill_z + ft, ox1 + ft, y2 - 0.5, head_z - ft, frame_mat)
      add_solid_group(ents, "#{name}_frame_r", ox2 - ft, y1 + 0.5, sill_z + ft, ox2, y2 - 0.5, head_z - ft, frame_mat)
    end
    cursor = [cursor, ox2].max
  end

  add_box(ents, cursor, y1, 0, x2, y2, h, wall_mat) if x2 > cursor + 0.1
  clean_coplanar_edges(ents)
  g
end
```

- Implement `add_v_wall` symmetrically along `[y1..y2]` with thickness `[x1..x2]`.
- Keep porch and rear deck slabs flat (`z = -6.0..0.0"`) with open perimeter corners unless stairs/steps are explicitly drawn on the floor plan.
- Keep `add_box` inside `add_h_wall` / `add_v_wall` ungrouped for wall piers/sills/headers so `clean_coplanar_edges` removes seam lines and leaves connected face islands intact for the BFS pier extractor (`collect_obstacle_boxes`).

---

## 2. Generic `export_web_viewer.rb` Structure (`ExportHomeWeb`)

Place `export_web_viewer.rb` at `<PROJECT_DIR>/export_web_viewer.rb` and write output relatively via `File.join(__dir__, 'web', 'model_data.js')` (never hardcode machine-specific absolute paths):

```ruby
require 'json'
require 'fileutils'

module ExportHomeWeb
  def self.collect_faces(entities, parent_tr, inherited_mat, buckets)
    entities.each do |ent|
      if ent.is_a?(Sketchup::Group)
        next unless ent.visible?
        mat = ent.material || inherited_mat
        collect_faces(ent.entities, parent_tr * ent.transformation, mat, buckets)
      elsif ent.is_a?(Sketchup::ComponentInstance)
        next unless ent.visible?
        mat = ent.material || inherited_mat
        collect_faces(ent.definition.entities, parent_tr * ent.transformation, mat, buckets)
      elsif ent.is_a?(Sketchup::Face)
        next unless ent.visible?
        mat = ent.material || ent.back_material || inherited_mat
        key = mat ? [mat.color.red, mat.color.green, mat.color.blue, (mat.alpha * 100).round] : [220, 220, 220, 100]
        mesh = ent.mesh(0)
        pts = mesh.points
        bucket = (buckets[key] ||= [])
        (1..mesh.count_polygons).each do |pi|
          poly = mesh.polygon_at(pi)
          next unless poly.length == 3
          poly.each do |idx|
            p = pts[idx.abs - 1].transform(parent_tr)
            bucket << (p.x.to_f / 12.0).round(4)
            bucket << (p.z.to_f / 12.0).round(4)
            bucket << (-p.y.to_f / 12.0).round(4)
          end
        end
      end
    end
  end

  def self.run(out_path = File.join(__dir__, 'web', 'model_data.js'))
    model = Sketchup.active_model
    FileUtils.mkdir_p(File.dirname(out_path))

    layers_out = {}
    furniture_items = []
    wall_boxes = []

    model.entities.grep(Sketchup::Group).each do |top_group|
      layer_name = top_group.layer ? top_group.layer.name : top_group.name
      if layer_name == 'Home_Furniture' || top_group.name == 'Home_Furniture'
        items, _ = export_furniture_items(top_group)
        furniture_items.concat(items)
      else
        buckets = {}
        collect_faces(top_group.entities, top_group.transformation, top_group.material, buckets)
        meshes, _ = buckets_to_meshes(buckets)
        layers_out[layer_name] = meshes
        collect_obstacle_boxes(top_group.entities, top_group.transformation, wall_boxes)
      end
    end

    payload = {
      title: 'Architectural 3D Model',
      units: 'feet',
      layers: layers_out,
      furnitureItems: furniture_items,
      wallBoxes: wall_boxes
    }

    File.write(out_path, "window.MODEL_DATA = #{payload.to_json};\n")
    { exported: out_path, furniture_items: furniture_items.length, wall_boxes: wall_boxes.length }.to_json
  end
end
```

See [`./data_schema.md`](./data_schema.md) for the exact `export_furniture_items` (bottom-center `origin` normalization) and `collect_obstacle_boxes` (BFS connected-face island extraction below `z = 72"`) algorithms.

---

## 3. SketchUp 2027 MCP Troubleshooting Guide (macOS & Cross-Platform)

### A. Proper Plugin Folder Layout
SketchUp loads `.rb` registrars directly from its `Plugins` folder:
- **macOS:** `$HOME/Library/Application Support/SketchUp 2027/SketchUp/Plugins/`
- **Windows:** `%APPDATA%\SketchUp\SketchUp 2027\SketchUp\Plugins\`

Ensure the exact two-item structure inside `Plugins/`:
```text
Plugins/
├── su_mcp.rb          # SketchupExtension registrar pointing to 'su_mcp/main'
└── su_mcp/
    └── main.rb        # TCP JSON-RPC server & Ruby tool handlers
```

- **Pitfall:** Unzipping GitHub archives directly into `Plugins/` leaves `Plugins/sketchup-mcp-main/su_mcp/...`, which SketchUp ignores completely. Copy `su_mcp.rb` and `su_mcp/` directly into `Plugins/`.

### B. Non-Blocking TCP Server Fix (Critical for SketchUp GUI Stability)
Many upstream `su_mcp` revisions read from sockets using blocking `client.gets` or blocking `@server.accept` inside `UI.start_timer`. Because SketchUp runs Ruby on the **main UI thread**, any blocking socket read freezes the entire SketchUp window until data arrives or times out.

Replace blocking socket calls in `su_mcp/main.rb` with `IO.select` (zero timeout) + `accept_nonblock` + `read_nonblock` buffered per client, plus an auto-start timer on port `9876`:

```ruby
def start
  return if @running
  @server = TCPServer.new('127.0.0.1', 9876)
  @clients = []
  @buffers = {}
  @running = true

  @timer_id = UI.start_timer(0.1, true) do
    next unless @running && @server
    sockets = [@server] + @clients.reject(&:closed?)
    ready = IO.select(sockets, nil, nil, 0)
    next unless ready

    ready[0].each do |sock|
      if sock == @server
        begin
          client = @server.accept_nonblock
          @clients << client
          @buffers[client] = +""
        rescue IO::WaitReadable
        end
      else
        begin
          chunk = sock.read_nonblock(65536)
          @buffers[sock] << chunk
          while (idx = @buffers[sock].index("\n"))
            line = @buffers[sock].slice!(0..idx)
            process_client_line(sock, line)
          end
        rescue IO::WaitReadable
          # Partial line — wait for next 0.1s timer tick
        rescue EOFError, Errno::ECONNRESET, Errno::EPIPE, IOError
          close_client(sock)
        end
      end
    end
  end
end

# Auto-start server 1.5s after SketchUp finishes loading extensions:
UI.start_timer(1.5, false) { @server.start }
```

Verify the server is listening without touching the UI:
```bash
lsof -iTCP:9876 -sTCP:LISTEN
```

### C. Python MCP Runner Version Pinning & GUI App `PATH` Resolution
Upstream `sketchup-mcp` fails under unpinned latest `pydantic >= 2.12` or `mcp` releases (schema/validation errors on startup). Always pin tested versions when configuring MCP clients:

```bash
uvx --python 3.12 --with mcp==1.9.4 --with pydantic<2.12 sketchup-mcp
```

**macOS GUI IDE `PATH` Fix:** Desktop IDEs (Antigravity, Cursor, Claude Desktop, Windsurf) launch subprocesses without reading `.zshrc` / `.bash_profile`, so `"command": "uvx"` often fails with `ENOENT`. Resolve the full binary path first (`command -v uvx` or `/opt/homebrew/bin/uvx`, `/usr/local/bin/uvx`, `$HOME/.local/bin/uvx`) and write that absolute path into your IDE MCP config:

```json
{
  "mcpServers": {
    "sketchup": {
      "command": "/opt/homebrew/bin/uvx",
      "args": [
        "--python", "3.12",
        "--with", "mcp==1.9.4",
        "--with", "pydantic<2.12",
        "sketchup-mcp"
      ]
    }
  }
}
```
(Update the `"command"` path to match the `uvx` binary location on your machine.)

### D. Evaluating Ruby Scripts via MCP
Once SketchUp is open and listening on `127.0.0.1:9876`, invoke `eval_ruby` with absolute or workspace-relative `load`:
```ruby
load File.join(Dir.pwd, 'build_home.rb')
load File.join(Dir.pwd, 'export_web_viewer.rb')
```
Wait for `eval_ruby` to return JSON diagnostics (`existing_entities`, `proposed_entities`, `furniture_items`, `wall_boxes`, `triangles`) before moving to web verification.
