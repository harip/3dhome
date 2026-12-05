# Exports the active SketchUp 3D Home model (with Tags & Materials)
# to web/model_data.js for the standalone Three.js 3D Web Viewer.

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
        if mat
          c = mat.color
          key = [c.red, c.green, c.blue, (mat.alpha * 100).round]
        else
          key = [220, 220, 220, 100]
        end
        mesh = ent.mesh(0)
        pts = mesh.points
        bucket = (buckets[key] ||= [])
        # Collect triangles in Three.js Y-up feet: (x/12, z/12, -y/12)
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

  def self.buckets_to_meshes(buckets)
    tris = 0
    meshes = buckets.map do |key, verts|
      tris += verts.length / 9
      {
        color: [key[0], key[1], key[2]],
        opacity: key[3] / 100.0,
        positions: verts
      }
    end
    [meshes, tris]
  end

  def self.export_furniture_items(top_group)
    items = []
    seen_ids = {}
    tris = 0

    top_group.entities.grep(Sketchup::Group).each_with_index do |item_grp, idx|
      next unless item_grp.visible?
      buckets = {}
      collect_faces(
        item_grp.entities,
        top_group.transformation * item_grp.transformation,
        item_grp.material || top_group.material,
        buckets
      )
      next if buckets.empty?

      min_x = min_y = min_z = Float::INFINITY
      max_x = max_y = max_z = -Float::INFINITY
      buckets.each_value do |verts|
        i = 0
        while i < verts.length
          vx, vy, vz = verts[i], verts[i + 1], verts[i + 2]
          min_x = vx if vx < min_x
          max_x = vx if vx > max_x
          min_y = vy if vy < min_y
          max_y = vy if vy > max_y
          min_z = vz if vz < min_z
          max_z = vz if vz > max_z
          i += 3
        end
      end

      ox = ((min_x + max_x) / 2.0).round(4)
      oy = min_y.round(4)
      oz = ((min_z + max_z) / 2.0).round(4)
      origin = [ox, oy, oz]

      buckets.each_value do |verts|
        i = 0
        while i < verts.length
          verts[i]     = (verts[i] - ox).round(4)
          verts[i + 1] = (verts[i + 1] - oy).round(4)
          verts[i + 2] = (verts[i + 2] - oz).round(4)
          i += 3
        end
      end

      raw_name = item_grp.name.to_s.strip
      base_id = raw_name.empty? ? "Furniture_#{idx + 1}" : raw_name
      id = base_id
      if seen_ids[id]
        seen_ids[base_id] += 1
        id = "#{base_id}_#{seen_ids[base_id]}"
      else
        seen_ids[id] = 1
      end

      meshes, item_tris = buckets_to_meshes(buckets)
      tris += item_tris
      items << {
        id: id,
        name: base_id.gsub('_', ' '),
        origin: origin,
        meshes: meshes
      }
    end

    [items, tris]
  end

  # Extract 2D floor-level obstacle bounding boxes [minX, maxX, minZ, maxZ] in Three.js feet
  # from wall piers (below 80" doorway headers) and built-ins so web dragging cannot pass through walls.
  def self.collect_obstacle_boxes(entities, parent_tr, boxes)
    entities.each do |ent|
      next unless ent.is_a?(Sketchup::Group) && ent.visible?
      name = ent.name.to_s
      next if name.start_with?('Floor_', 'Porch_Deck', 'Porch_Roof', 'Rear_Deck_')

      if name.start_with?('Ext_', 'Int_')
        # Wall group: find connected face islands below z = 72" (6.0 ft) so doorway headers (z >= 80") are excluded
        tr = parent_tr * ent.transformation
        visited = {}
        ent.entities.grep(Sketchup::Face).each do |face|
          next if visited[face.entityID]
          # BFS over connected faces in this pier that have at least one vertex with z < 72"
          island = []
          queue = [face]
          visited[face.entityID] = true
          while (cur = queue.shift)
            island << cur
            cur.edges.each do |edge|
              edge.faces.each do |nb|
                next if visited[nb.entityID]
                # Do not bridge across faces that only exist at header height (z >= 72")
                if nb.vertices.any? { |v| v.position.transform(tr).z < 72.0 }
                  visited[nb.entityID] = true
                  queue << nb
                end
              end
            end
          end

          # Filter vertices below 72" to get pier footprint
          pts = []
          island.each do |f|
            f.vertices.each do |v|
              p = v.position.transform(tr)
              pts << p if p.z < 72.0
            end
          end
          next if pts.empty?
          max_z_in = island.flat_map { |f| f.vertices.map { |v| v.position.transform(tr).z } }.max
          min_z_in = island.flat_map { |f| f.vertices.map { |v| v.position.transform(tr).z } }.min
          next if min_z_in >= 72.0 || max_z_in <= 12.0

          xs = pts.map { |p| p.x.to_f / 12.0 }
          zs = pts.map { |p| -p.y.to_f / 12.0 }
          min_x, max_x = xs.min.round(4), xs.max.round(4)
          min_z, max_z = zs.min.round(4), zs.max.round(4)
          max_y = (max_z_in.to_f / 12.0).round(4)
          if (max_x - min_x) > 0.05 && (max_z - min_z) > 0.05
            boxes << [min_x, max_x, min_z, max_z, max_y]
          end
        end
      elsif name.start_with?('Master_FP_', 'Kitchen_Fridge', 'Kitchen_Counter_', 'Kitchen_Island_Base', 'Pantry_Shelving_', 'Pantry_Counter_', 'Office_BuiltIn_', 'Porch_Post_', 'Fix_')
        tr = parent_tr * ent.transformation
        bb = Geom::BoundingBox.new
        ent.entities.grep(Sketchup::Face).each do |f|
          f.vertices.each { |v| bb.add(v.position.transform(tr)) }
        end
        next if bb.empty? || bb.min.z >= 72.0
        boxes << [
          (bb.min.x.to_f / 12.0).round(4),
          (bb.max.x.to_f / 12.0).round(4),
          (-bb.max.y.to_f / 12.0).round(4),
          (-bb.min.y.to_f / 12.0).round(4),
          (bb.max.z.to_f / 12.0).round(4)
        ]
      else
        collect_obstacle_boxes(ent.entities, parent_tr * ent.transformation, boxes)
      end
    end
  end

  def self.run(out_path = File.join(__dir__, 'web', 'model_data.js'))
    model = Sketchup.active_model
    FileUtils.mkdir_p(File.dirname(out_path))

    layers_out = {}
    furniture_items = []
    wall_boxes = []
    total_tris = 0

    model.entities.grep(Sketchup::Group).each do |top_group|
      layer_name = top_group.layer ? top_group.layer.name : top_group.name
      if layer_name == 'Home_Furniture' || top_group.name == 'Home_Furniture'
        items, furn_tris = export_furniture_items(top_group)
        furniture_items.concat(items)
        total_tris += furn_tris
      else
        buckets = {}
        collect_faces(top_group.entities, top_group.transformation, top_group.material, buckets)
        meshes, layer_tris = buckets_to_meshes(buckets)
        total_tris += layer_tris
        layers_out[layer_name] = meshes
        collect_obstacle_boxes(top_group.entities, top_group.transformation, wall_boxes)
      end
    end

    payload = {
      title: '3D Home Floor Plan',
      units: 'feet',
      layers: layers_out,
      furnitureItems: furniture_items,
      wallBoxes: wall_boxes
    }

    File.open(out_path, 'w') do |f|
      f.write("window.MODEL_DATA = ")
      f.write(payload.to_json)
      f.write(";\n")
    end

    {
      exported: out_path,
      layers: layers_out.keys,
      furniture_items: furniture_items.length,
      wall_boxes: wall_boxes.length,
      triangles: total_tris,
      bytes: File.size(out_path)
    }.to_json
  end
end

ExportHomeWeb.run
