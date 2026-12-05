# 3D Home Architectural Floor Plan
# Architectural 3D Model Builder for SketchUp (all dimensions in inches)
# Origin: X=0 at far-left exterior face, Y=0 at front-most exterior face, Z=0 at finished floor.
# +X = Right (East), +Y = Rear (North), +Z = Up.

module BuildHome
  CEILING_H = 96.0   # 8'-0" ceiling height
  EXT_T     = 6.0    # 6" exterior walls
  INT_T     = 4.5    # 4.5" interior partitions
  DOOR_H    = 80.0   # 6'-8" standard door height (3068 / 2668 / 3668)

  def self.add_box(ents, x1, y1, z1, x2, y2, z2, mat = nil)
    xa, xb = [x1.to_f, x2.to_f].minmax
    ya, yb = [y1.to_f, y2.to_f].minmax
    za, zb = [z1.to_f, z2.to_f].minmax
    return if (xb - xa) < 0.05 || (yb - ya) < 0.05 || (zb - za) < 0.05

    pts = [
      Geom::Point3d.new(xa, ya, za),
      Geom::Point3d.new(xb, ya, za),
      Geom::Point3d.new(xb, yb, za),
      Geom::Point3d.new(xa, yb, za)
    ]
    face = ents.add_face(pts)
    return unless face
    face.reverse! if face.normal.z < 0
    face.pushpull(zb - za)
    if mat
      ents.grep(Sketchup::Face).each { |f| f.material = mat if f.material.nil? }
    end
  end

  def self.add_solid_group(parent_ents, name, x1, y1, z1, x2, y2, z2, mat = nil)
    g = parent_ents.add_group
    g.name = name
    add_box(g.entities, x1, y1, z1, x2, y2, z2, mat)
    g.material = mat if mat
    g
  end

  def self.clean_coplanar_edges(ents)
    # Remove interior coplanar seam edges between adjacent wall piers/sills/headers
    to_erase = ents.grep(Sketchup::Edge).select do |e|
      next false unless e.valid? && e.faces.length == 2
      f1, f2 = e.faces
      f1.normal.parallel?(f2.normal) && f1.material == f2.material
    end
    ents.erase_entities(to_erase) unless to_erase.empty?
  end

  # Horizontal wall spanning X in [x1..x2], thickness Y in [y1..y2], height Z in [0..h]
  # openings: array of [ox1, ox2, sill_z, head_z, is_window]
  def self.add_h_wall(parent_ents, name, x1, x2, y1, y2, openings = [], wall_mat = nil, glass_mat = nil, frame_mat = nil, h = CEILING_H)
    g = parent_ents.add_group
    g.name = name
    ents = g.entities
    sorted = openings.sort_by { |o| o[0] }
    cursor = x1.to_f

    sorted.each do |ox1, ox2, sill_z, head_z, is_window|
      ox1 = [ox1.to_f, x1.to_f].max
      ox2 = [ox2.to_f, x2.to_f].min
      # Solid pier before opening
      add_box(ents, cursor, y1, 0, ox1, y2, h, wall_mat) if ox1 > cursor + 0.1
      # Sill below window
      add_box(ents, ox1, y1, 0, ox2, y2, sill_z, wall_mat) if sill_z > 0.1
      # Header above opening
      add_box(ents, ox1, y1, head_z, ox2, y2, h, wall_mat) if head_z < h - 0.1

      if is_window
        # Thin translucent glass pane + slim perimeter frame so openings are visibly glazed
        ymid = (y1 + y2) / 2.0
        add_solid_group(ents, "#{name}_glass", ox1 + 1.5, ymid - 0.25, sill_z + 1.5, ox2 - 1.5, ymid + 0.25, head_z - 1.5, glass_mat)
        # Frame sill/head/jambs
        ft = 1.5
        add_solid_group(ents, "#{name}_frame_b", ox1, y1 + 0.5, sill_z, ox2, y2 - 0.5, sill_z + ft, frame_mat)
        add_solid_group(ents, "#{name}_frame_t", ox1, y1 + 0.5, head_z - ft, ox2, y2 - 0.5, head_z, frame_mat)
        add_solid_group(ents, "#{name}_frame_l", ox1, y1 + 0.5, sill_z + ft, ox1 + ft, y2 - 0.5, head_z - ft, frame_mat)
        add_solid_group(ents, "#{name}_frame_r", ox2 - ft, y1 + 0.5, sill_z + ft, ox2, y2 - 0.5, head_z - ft, frame_mat)
      end

      cursor = [cursor, ox2].max
    end

    # Remaining solid pier after last opening
    add_box(ents, cursor, y1, 0, x2, y2, h, wall_mat) if x2 > cursor + 0.1
    clean_coplanar_edges(ents)
    g
  end

  # Vertical wall spanning Y in [y1..y2], thickness X in [x1..x2], height Z in [0..h]
  # openings: array of [oy1, oy2, sill_z, head_z, is_window]
  def self.add_v_wall(parent_ents, name, x1, x2, y1, y2, openings = [], wall_mat = nil, glass_mat = nil, frame_mat = nil, h = CEILING_H)
    g = parent_ents.add_group
    g.name = name
    ents = g.entities
    sorted = openings.sort_by { |o| o[0] }
    cursor = y1.to_f

    sorted.each do |oy1, oy2, sill_z, head_z, is_window|
      oy1 = [oy1.to_f, y1.to_f].max
      oy2 = [oy2.to_f, y2.to_f].min
      add_box(ents, x1, cursor, 0, x2, oy1, h, wall_mat) if oy1 > cursor + 0.1
      add_box(ents, x1, oy1, 0, x2, oy2, sill_z, wall_mat) if sill_z > 0.1
      add_box(ents, x1, oy1, head_z, x2, oy2, h, wall_mat) if head_z < h - 0.1

      if is_window
        xmid = (x1 + x2) / 2.0
        add_solid_group(ents, "#{name}_glass", xmid - 0.25, oy1 + 1.5, sill_z + 1.5, xmid + 0.25, oy2 - 1.5, head_z - 1.5, glass_mat)
        ft = 1.5
        add_solid_group(ents, "#{name}_frame_b", x1 + 0.5, oy1, sill_z, x2 - 0.5, oy2, sill_z + ft, frame_mat)
        add_solid_group(ents, "#{name}_frame_t", x1 + 0.5, oy1, head_z - ft, x2 - 0.5, oy2, head_z, frame_mat)
        add_solid_group(ents, "#{name}_frame_l", x1 + 0.5, oy1, sill_z + ft, x2 - 0.5, oy1 + ft, head_z - ft, frame_mat)
        add_solid_group(ents, "#{name}_frame_r", x1 + 0.5, oy2 - ft, sill_z + ft, x2 - 0.5, oy2, head_z - ft, frame_mat)
      end

      cursor = [cursor, oy2].max
    end

    add_box(ents, x1, cursor, 0, x2, y2, h, wall_mat) if y2 > cursor + 0.1
    clean_coplanar_edges(ents)
    g
  end

  def self.get_or_create_material(mats, name, rgb, alpha = 1.0)
    m = mats[name] || mats.add(name)
    m.color = Sketchup::Color.new(*rgb)
    m.alpha = alpha
    m
  end

  def self.run
    model = Sketchup.active_model
    model.start_operation('Build 3D Home Model', true)

    begin
      # Ensure Architectural - Inches units
      uo = model.options['UnitsOptions']
      uo['LengthUnit'] = 0    # Inches
      uo['LengthFormat'] = 1  # Architectural

      # Clear previous generated groups if re-running (keep nothing stale)
      model.entities.to_a.each do |e|
        if e.is_a?(Sketchup::Group) && ['Home_Existing', 'Home_Proposed'].include?(e.name)
          e.erase!
        end
      end

      # Create Tags / Layers
      layers = model.layers
      tag_existing = layers['Home_Existing'] || layers.add('Home_Existing')
      tag_proposed = layers['Home_Proposed'] || layers.add('Home_Proposed')

      # Materials
      mats = model.materials
      mat_exist_wall = get_or_create_material(mats, 'Existing_Wall',   [238, 234, 224])
      mat_prop_wall  = get_or_create_material(mats, 'Proposed_Wall',   [205, 220, 232])
      mat_floor_ex   = get_or_create_material(mats, 'Existing_Floor',  [196, 174, 142])
      mat_floor_pr   = get_or_create_material(mats, 'Proposed_Floor',  [210, 195, 170])
      mat_glass      = get_or_create_material(mats, 'Window_Glass',    [140, 195, 225], 0.32)
      mat_frame      = get_or_create_material(mats, 'Window_Frame',    [75, 80, 88])
      mat_cabinet    = get_or_create_material(mats, 'Kitchen_Cabinet', [245, 245, 242])
      mat_counter    = get_or_create_material(mats, 'Kitchen_Counter', [92, 98, 106])
      mat_wood       = get_or_create_material(mats, 'Deck_Porch_Wood', [156, 122, 86])
      mat_stone      = get_or_create_material(mats, 'Fireplace_Stone', [128, 124, 118])
      mat_fixture    = get_or_create_material(mats, 'Bath_Fixture',    [248, 250, 252])
      mat_steel      = get_or_create_material(mats, 'Stainless_Steel', [188, 194, 202])
      mat_dark       = get_or_create_material(mats, 'Dark_Trim',       [56, 60, 66])

      # =====================================================================
      # GROUP 1: Home_Existing
      # =====================================================================
      g_exist = model.entities.add_group
      g_exist.name = 'Home_Existing'
      g_exist.layer = tag_existing
      ex = g_exist.entities

      # Existing Floor Slabs (z = -6..0)
      add_solid_group(ex, 'Floor_Existing_Left_Living', 0, 0, -6, 458, 309, 0, mat_floor_ex)
      add_solid_group(ex, 'Floor_Existing_Hall_Bath2',  458, 168, -6, 609, 309, 0, mat_floor_ex)

      # --- Existing Exterior Walls (6" thick) ---
      # Front wall: Bed #2 + Living Room (y=0..6, x=0..458)
      add_h_wall(ex, 'Ext_Front_Bed2_Living', 0, 458, 0, 6, [
        [52,  67,  30, 82, true],
        [70,  113, 30, 82, true],
        [117, 132, 30, 82, true],
        [285, 307, 24, 82, true],
        [310, 367, 24, 82, true],
        [369, 396, 24, 82, true]
      ], mat_exist_wall, mat_glass, mat_frame)

      # Left wall: Bed #2 + Bed #1 (x=0..6, y=6..309)
      add_v_wall(ex, 'Ext_Left_Bed2_Bed1', 0, 6, 6, 309, [
        [220, 248, 30, 82, true]
      ], mat_exist_wall, mat_glass, mat_frame)

      # Rear wall of Bed #1 & Bath #1 (y=303..309, x=6..238)
      add_h_wall(ex, 'Ext_Rear_Bed1_Bath1', 6, 238, 303, 309, [
        [47, 77, 30, 82, true]
      ], mat_exist_wall, mat_glass, mat_frame)

      # Front recess wall right of Living Room (x=452..458, y=6..63)
      add_v_wall(ex, 'Ext_Living_Right_Step', 452, 458, 6, 63, [], mat_exist_wall, mat_glass, mat_frame)

      # Existing front wall of Office with 3 existing windows (y=57..63, x=609..758)
      add_h_wall(ex, 'Ext_Front_Office_Exist', 609, 758, 57, 63, [
        [638, 661, 30, 82, true],
        [663, 695, 30, 82, true],
        [700, 725, 30, 82, true]
      ], mat_exist_wall, mat_glass, mat_frame)

      # Existing right exterior wall: Office / W.I.C. / Master Suite (x=752..758, y=63..447)
      add_v_wall(ex, 'Ext_Right_Wall', 752, 758, 63, 447, [
        [247, 278, 36, 82, true]
      ], mat_exist_wall, mat_glass, mat_frame)

      # --- Existing Interior Partitions (4.5" thick) ---
      # Bed #2 / Bed #1 dividing wall (y=163.5..168, x=6..165) with Bed #2 doorway
      add_h_wall(ex, 'Int_Bed1_Bed2_Div', 6, 165, 163.5, 168, [
        [126, 160, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Bed #1 Closet left wall (x=115..119.5, y=205..303) with wide closet opening
      add_v_wall(ex, 'Int_Bed1_Closet_Front', 115, 119.5, 205, 303, [
        [224, 286, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Bed #1 Closet / Bath #1 dividing wall (x=147..151.5, y=205..303)
      add_v_wall(ex, 'Int_Bed1_Bath1_Div', 147, 151.5, 205, 303, [], mat_exist_wall)

      # Hall wall along bottom of Bed #1 Closet, Bath #1 & Bath #1 Closet (y=205..209.5, x=119.5..238)
      add_h_wall(ex, 'Int_Bath1_Front', 119.5, 238, 205, 209.5, [
        [158, 188, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Bath #1 corner closet interior dividers (closet door opens from inside Bath #1)
      add_v_wall(ex, 'Int_Bath1_CornerCL_Left', 196, 200.5, 209.5, 237.5, [
        [211, 232, 0, DOOR_H, false]
      ], mat_exist_wall)
      add_h_wall(ex, 'Int_Bath1_CornerCL_Top',  196, 233.5, 233, 237.5, [], mat_exist_wall)

      # Bath #1 right wall separating left wing from Dining (x=233.5..238, y=209.5..303)
      add_v_wall(ex, 'Int_Bath1_Right', 233.5, 238, 209.5, 303, [], mat_exist_wall)

      # Bed #2 Closets & Living Room left wall (x=205.5..210, y=6..168)
      add_v_wall(ex, 'Int_Living_Left', 205.5, 210, 6, 168, [], mat_exist_wall)

      # Bed #2 Closets front wall facing Bed #2 (x=162..166.5, y=6..168) with closet openings
      add_v_wall(ex, 'Int_Bed2_Closets_Front', 162, 166.5, 6, 168, [
        [18, 54, 0, DOOR_H, false],
        [86, 134, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Bed #2 Closet & Linen horizontal dividers
      add_h_wall(ex, 'Int_Bed2_CL_Div1', 166.5, 205.5, 75, 79.5, [], mat_exist_wall)
      add_h_wall(ex, 'Int_Bed2_CL_Div2', 166.5, 205.5, 142, 146.5, [], mat_exist_wall)
      # Linen Closet front wall facing hallway (y=163.5..168, x=166.5..205.5) with doorway
      add_h_wall(ex, 'Int_Linen_Front', 166.5, 205.5, 163.5, 168, [
        [173, 199, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Living Room / Dining dividing wall (y=163.5..168, x=210..452):
      # Left stub 210..243, open cased beam 243..347 (dashed on plan), solid existing wall 347..452
      add_h_wall(ex, 'Int_Living_Dining_Arch', 210, 452, 163.5, 168, [
        [243, 347, 0, 84, false]
      ], mat_exist_wall)

      # Existing Bath #2 & Existing Stairs (EX.DN)
      add_v_wall(ex, 'Int_Stairs_Left',  450, 454.5, 206, 309, [], mat_exist_wall)
      add_v_wall(ex, 'Int_Stairs_Right', 485, 489.5, 210.5, 270, [], mat_exist_wall)
      add_h_wall(ex, 'Int_Stairs_CL_Div', 454.5, 489.5, 270, 274.5, [], mat_exist_wall)
      add_v_wall(ex, 'Int_Bath2_CL_Right', 485, 489.5, 274.5, 303, [
        [278, 300, 0, DOOR_H, false]
      ], mat_exist_wall)
      # Bath #2 & Stairs front wall along Hallway (y=206..210.5, x=454.5..609)
      add_h_wall(ex, 'Int_Bath2_Front', 454.5, 609, 206, 210.5, [
        [455, 485, 0, DOOR_H, false]
      ], mat_exist_wall)
      # Bath #2 rear wall separating Bath #2 from Kitchen/Pantry (y=303..309, x=454.5..609)
      add_h_wall(ex, 'Int_Bath2_Rear', 454.5, 609, 303, 309, [], mat_exist_wall)
      # Bath #2 right wall along Master Hallway (x=604.5..609, y=210.5..303) with Bath #2 doorway
      add_v_wall(ex, 'Int_Bath2_Right', 604.5, 609, 210.5, 303, [
        [222, 254, 0, DOOR_H, false]
      ], mat_exist_wall)

      # Existing Fixtures (subtle architectural context)
      # Bath #1 tub, vanity, toilet
      add_solid_group(ex, 'Fix_Bath1_Tub',    203, 240, 0, 233, 302, 18, mat_fixture)
      add_solid_group(ex, 'Fix_Bath1_Vanity', 152, 246, 0, 174, 278, 32, mat_fixture)
      add_solid_group(ex, 'Fix_Bath1_Toilet', 152, 282, 0, 178, 298, 16, mat_fixture)
      # Bath #2 tub, vanity, toilet
      add_solid_group(ex, 'Fix_Bath2_Tub',    490, 211, 0, 526, 271, 18, mat_fixture)
      add_solid_group(ex, 'Fix_Bath2_Vanity', 562, 281, 0, 604, 303, 32, mat_fixture)
      add_solid_group(ex, 'Fix_Bath2_Toilet', 574, 211, 0, 594, 238, 16, mat_fixture)

      # =====================================================================
      # GROUP 2: Home_Proposed
      # =====================================================================
      g_prop = model.entities.add_group
      g_prop.name = 'Home_Proposed'
      g_prop.layer = tag_proposed
      pr = g_prop.entities

      # Proposed Floor Slabs (z = -6..0)
      add_solid_group(pr, 'Floor_Proposed_Rear_Wing',   98,  309, -6, 758, 453, 0, mat_floor_pr)
      add_solid_group(pr, 'Floor_Proposed_Entry_Pdw',   458, 57,  -6, 609, 168, 0, mat_floor_pr)
      add_solid_group(pr, 'Floor_Proposed_Office_WIC',  609, 57,  -6, 758, 309, 0, mat_floor_pr)

      # --- Proposed Exterior Walls (6" thick) ---
      # 4-Season Room Left Wall (x=98..104, y=309..453) with 3 large windows
      add_v_wall(pr, 'Ext_4Season_Left', 98, 104, 309, 453, [
        [324, 358, 24, 82, true],
        [365, 399, 24, 82, true],
        [402, 438, 24, 82, true]
      ], mat_prop_wall, mat_glass, mat_frame)

      # Rear Exterior Wall: 4-Season + Kitchen/Dining + Pantry + Master Suite (y=447..453, x=104..758)
      add_h_wall(pr, 'Ext_Rear_Main', 104, 758, 447, 453, [
        [106, 138, 24, 82, true],     # 4-Season window 1
        [143, 179, 24, 82, true],     # 4-Season window 2
        [184, 216, 24, 82, true],     # 4-Season window 3
        [247, 311, 0,  DOOR_H, false],# Sliding door to Proposed Deck (open walkthrough!)
        [361, 388, 42, 82, true],     # Kitchen CW33 left
        [390, 445, 42, 82, true],     # Kitchen CW33 right
        [640, 695, 28, 82, true],     # Master CW34 Egress left
        [697, 723, 28, 82, true]      # Master CW34 Egress right
      ], mat_prop_wall, mat_glass, mat_frame)

      # Front Exterior Wall: Powder Room & Proposed Entry (y=57..63, x=458..609)
      add_h_wall(pr, 'Ext_Front_Pdw_Entry', 458, 609, 57, 63, [
        [502, 514, 12, DOOR_H, true], # Entry left sidelight
        [518, 554, 0,  DOOR_H, false],# Front entry door 3068 (open walkthrough!)
        [558, 570, 12, DOOR_H, true]  # Entry right sidelight
      ], mat_prop_wall, mat_glass, mat_frame)

      # --- Proposed Interior Partitions ---
      # 4-Season Room Right Wall (separating 4-Season Room from Kitchen/Dining, x=224..230, y=309..447)
      add_v_wall(pr, 'Int_4Season_Right', 224, 230, 309, 447, [
        [342, 414, 0, DOOR_H, false]  # Wide sliding opening into 4-Season Room
      ], mat_prop_wall)

      # Proposed Pantry (3'-6" wide inside: x=484.5..527, chase/shelves x=527..545)
      # Left Pantry wall with 2668 (30") Hidden Pantry Door opening at y=309..339
      add_v_wall(pr, 'Int_Pantry_Left', 480, 484.5, 309, 447, [
        [309, 339, 0, DOOR_H, false]
      ], mat_prop_wall)
      # Right Pantry / Master Suite Fireplace wall (x=545..549.5, y=309..447)
      add_v_wall(pr, 'Int_Pantry_Master_Div', 545, 549.5, 309, 447, [], mat_prop_wall)
      # Pantry Equipment Counter (36" high) + Base Cabinets + Partitioned Upper Shelves (x=522.5..545, y=340..447)
      add_solid_group(pr, 'Pantry_Counter_Base', 524, 340, 0,    545, 447, 34.5, mat_cabinet)
      add_solid_group(pr, 'Pantry_Counter_Top',  522.5, 340, 34.5, 545, 447, 36.0, mat_wood)
      pcab_grp = pr.add_group
      pcab_grp.name = 'Pantry_Counter_Cabinets'
      pce = pcab_grp.entities
      [[341.0, 366.5], [367.5, 393.0], [394.0, 419.5], [420.5, 446.0]].each_with_index do |(cy1, cy2), idx|
        cmid = (cy1 + cy2) / 2.0
        add_solid_group(pce, "Pantry_Drawer_#{idx}", 523.4, cy1, 26.0, 524.0, cy2, 33.0, mat_cabinet)
        add_solid_group(pce, "Pantry_PullD_#{idx}",  522.6, cmid - 2.5, 29.0, 523.4, cmid + 2.5, 30.0, mat_steel)
        add_solid_group(pce, "Pantry_Door_#{idx}",   523.4, cy1, 4.0,  524.0, cy2, 24.5, mat_cabinet)
        add_solid_group(pce, "Pantry_PullC_#{idx}",  522.6, cy1 + 2.0, 17.0, 523.4, cy1 + 2.8, 22.0, mat_steel)
      end

      # Partitioned upper shelves above Pantry equipment counter (leaves z=36..56 open for equipment)
      pshelf_top_grp = pr.add_group
      pshelf_top_grp.name = 'Pantry_East_Upper_Shelves'
      pste = pshelf_top_grp.entities
      add_solid_group(pste, 'Pantry_Shelf_1', 531, 340, 56.0, 545, 447, 57.5, mat_cabinet)
      add_solid_group(pste, 'Pantry_Shelf_2', 531, 340, 70.0, 545, 447, 71.5, mat_cabinet)
      [340.0, 375.5, 411.5, 445.5].each_with_index do |py, idx|
        add_solid_group(pste, "Pantry_East_Partition_#{idx + 1}", 531.0, py, 56.0, 545.0, py + 1.5, 82.0, mat_cabinet)
      end

      # Pantry Opposite (West) Wall Full-Height Shelves (x=484.5..496.5, y=342..447, clear of 309..339 doorway)
      pshelf_grp = pr.add_group
      pshelf_grp.name = 'Pantry_West_Full_Shelves'
      pse = pshelf_grp.entities
      [14.0, 28.0, 42.0, 56.0, 70.0, 84.0].each_with_index do |sz, idx|
        add_solid_group(pse, "Pantry_West_Shelf_#{idx + 1}", 484.5, 342.0, sz, 496.5, 447.0, sz + 1.5, mat_cabinet)
      end
      [342.0, 377.0, 412.0, 445.5].each_with_index do |uy, idx|
        add_solid_group(pse, "Pantry_West_Upright_#{idx + 1}", 484.5, uy, 0.0, 496.5, uy + 1.5, 85.5, mat_cabinet)
      end

      # Proposed Master Suite Fireplace (FP) on Master Suite left wall (x=549.5..568, y=340..415)
      # Lower hearth + left/right piers + chimney breast above firebox (open firebox y=358..396, z=12..44)
      add_solid_group(pr, 'Master_FP_Hearth',  549.5, 340, 0,  568, 415, 12, mat_stone)
      add_solid_group(pr, 'Master_FP_Left',    549.5, 340, 12, 568, 358, 44, mat_stone)
      add_solid_group(pr, 'Master_FP_Right',   549.5, 396, 12, 568, 415, 44, mat_stone)
      add_solid_group(pr, 'Master_FP_Upper',   549.5, 340, 44, 568, 415, CEILING_H, mat_stone)

      # Proposed Master Suite / W.I.C. dividing wall (y=303..309, x=651..752)
      add_h_wall(pr, 'Int_Master_WIC_Div', 651, 752, 303, 309, [], mat_prop_wall)

      # Proposed W.I.C. Left Wall along Master Hall (x=651..655.5, y=168..303) with 3068 pocket door
      add_v_wall(pr, 'Int_WIC_Left', 651, 655.5, 168, 303, [
        [236, 272, 0, DOOR_H, false]
      ], mat_prop_wall)

      # Proposed Master Hall Entry Doorway Wall (y=200..204.5, x=609..651) with 3068 door
      add_h_wall(pr, 'Int_Master_Hall_Door', 609, 651, 200, 204.5, [
        [612, 648, 0, DOOR_H, false]
      ], mat_prop_wall)

      # Proposed Office / W.I.C. dividing wall (y=163.5..168, x=609..752) with 3068 Office door
      add_h_wall(pr, 'Int_Office_WIC_Div', 609, 752, 163.5, 168, [
        [612, 648, 0, DOOR_H, false]
      ], mat_prop_wall)

      # Proposed Entry / Powder Room / Entry Closets / Office walls
      # Living Room / Powder Room wall (x=452..458, y=63..168)
      add_v_wall(pr, 'Int_Living_Pdw_Div', 452, 458, 63, 168, [], mat_prop_wall)
      # Powder Room rear wall (y=163.5..168, x=458..498)
      add_h_wall(pr, 'Int_Pdw_Rear', 458, 498, 163.5, 168, [], mat_prop_wall)
      # Powder Room / Entry dividing wall (x=493.5..498, y=63..163.5) with 3068 Powder Room door
      add_v_wall(pr, 'Int_Pdw_Entry_Div', 493.5, 498, 63, 163.5, [
        [118, 154, 0, DOOR_H, false]
      ], mat_prop_wall)

      # Powder Room fixtures (toilet & sink)
      add_solid_group(pr, 'Fix_Pdw_Toilet', 466, 136, 0, 486, 163, 16, mat_fixture)
      add_solid_group(pr, 'Fix_Pdw_Sink',   465, 63,  0, 487, 83,  32, mat_fixture)

      # Entry Coat Closet — one long continuous closet (2'-0" deep: x=578.5..603, no middle divider)
      add_v_wall(pr, 'Int_Entry_Closets_Front', 574, 578.5, 63, 168, [
        [70, 158, 0, DOOR_H, false]
      ], mat_prop_wall)
      add_h_wall(pr, 'Int_Entry_Closets_Rear', 578.5, 609, 163.5, 168, [], mat_prop_wall)

      # Coat rod + upper shelf + 1 long shoe stand at bottom of the Entry Coat Closet
      ecloset_grp = pr.add_group
      ecloset_grp.name = 'Entry_Closet_BuiltIn'
      ece = ecloset_grp.entities
      add_solid_group(ece, 'Closet_Upper_Shelf', 585.0, 64.0, 70.0, 603.0, 162.5, 71.5, mat_cabinet)
      add_solid_group(ece, 'Closet_Coat_Rod',    590.0, 64.0, 66.0, 591.5, 162.5, 67.5, mat_steel)
      # Long 3-tier shoe stand at bottom of closet (y=66..160)
      [66.0, 97.0, 128.0, 158.5].each_with_index do |sy, idx|
        add_solid_group(ece, "Shoe_Rack_Post_#{idx}", 582.0, sy, 0.0, 601.5, sy + 1.5, 21.5, mat_dark)
      end
      [5.5, 13.0, 20.5].each_with_index do |sz, idx|
        add_solid_group(ece, "Shoe_Rack_Shelf_#{idx}", 582.0, 66.0, sz, 601.5, 160.0, sz + 1.2, mat_wood)
      end

      # Entry Closets / Office dividing wall (x=603..609, y=63..163.5)
      add_v_wall(pr, 'Int_Entry_Office_Div', 603, 609, 63, 163.5, [], mat_prop_wall)

      # Office Built-in Bookshelves along left wall (x=609..621, y=63..148, h=84)
      add_solid_group(pr, 'Office_BuiltIn_Bookshelves', 609, 63, 0, 621, 148, 84, mat_wood)

      # --- Proposed Kitchen Island (7'-0" x 3'-0") & Storage Details (north & right faces) ---
      # Island base (x=324..408 = 84", y=345..381 = 36") + 1.5" thick countertop
      add_solid_group(pr, 'Kitchen_Island_Base', 325, 346, 0,    407, 380, 34.5, mat_cabinet)
      add_solid_group(pr, 'Kitchen_Island_Top',  324, 345, 34.5, 408, 381, 36.0, mat_counter)
      # Island storage doors, drawers & pulls along the no-stool north face (y=380..381) & right end (x=407..408)
      island_det = pr.add_group
      island_det.name = 'Kitchen_Island_Storage_Detail'
      ide = island_det.entities
      [[327, 351], [354, 378], [381, 405]].each do |dx1, dx2|
        dmid = (dx1 + dx2) / 2.0
        # Upper drawer front + pull
        add_solid_group(ide, 'Drawer', dx1, 380.0, 26.0, dx2, 380.6, 33.0, mat_cabinet)
        add_solid_group(ide, 'Pull_D', dmid - 3.0, 380.6, 29.0, dmid + 3.0, 381.4, 30.0, mat_steel)
        # Lower cabinet door + pull
        add_solid_group(ide, 'Door',   dx1, 380.0, 4.0,  dx2, 380.6, 24.5, mat_cabinet)
        add_solid_group(ide, 'Pull_C', dx2 - 3.0, 380.6, 17.0, dx2 - 2.2, 381.4, 22.0, mat_steel)
      end
      # Right end storage panel + pull (no stool on right side)
      add_solid_group(ide, 'End_Door', 407.0, 348.0, 4.0, 407.6, 378.0, 33.0, mat_cabinet)
      add_solid_group(ide, 'End_Pull', 407.6, 360.0, 22.0, 408.4, 361.0, 27.0, mat_steel)

      # Perimeter L-counters (rear along sink + right along range) & Detailed French-Door Fridge
      fridge_grp = pr.add_group
      fridge_grp.name = 'Kitchen_Fridge'
      fe = fridge_grp.entities
      add_solid_group(fe, 'Fridge_Body',       318,   420.5, 0,    354,   447,   72.0, mat_steel)
      add_solid_group(fe, 'Fridge_Door_L',     318.2, 417.0, 25.0, 335.6, 420.5, 71.5, mat_steel)
      add_solid_group(fe, 'Fridge_Door_R',     336.4, 417.0, 25.0, 353.8, 420.5, 71.5, mat_steel)
      add_solid_group(fe, 'Fridge_Freezer',    318.2, 417.0, 1.5,  353.8, 420.5, 24.0, mat_steel)
      add_solid_group(fe, 'Fridge_Handle_L',   333.4, 415.5, 34.0, 334.6, 417.0, 60.0, mat_dark)
      add_solid_group(fe, 'Fridge_Handle_R',   337.4, 415.5, 34.0, 338.6, 417.0, 60.0, mat_dark)
      add_solid_group(fe, 'Fridge_Handle_F',   324.0, 415.5, 19.5, 348.0, 417.0, 20.7, mat_dark)
      add_solid_group(fe, 'Fridge_Dispenser',  322.5, 416.6, 41.0, 330.0, 417.1, 53.0, mat_dark)

      add_solid_group(pr, 'Kitchen_Counter_Rear_Base', 354, 423, 0,    480, 447, 34.5, mat_cabinet)
      add_solid_group(pr, 'Kitchen_Counter_Rear_Top',  354, 422, 34.5, 480, 447, 36.0, mat_counter)
      add_solid_group(pr, 'Kitchen_Counter_Side_Base', 456, 338, 0,    480, 423, 34.5, mat_cabinet)
      add_solid_group(pr, 'Kitchen_Counter_Side_Top',  455, 338, 34.5, 480, 422, 36.0, mat_counter)

      # Built-In Oven below the Electric Stove (x=455..456, y=354..384) + Base Cabinets along all counters
      bcab_grp = pr.add_group
      bcab_grp.name = 'Kitchen_Base_Cabinets_And_Oven'
      bce = bcab_grp.entities

      # 1. Built-In Oven under Electric Cooktop (y=354..384, west face x=455.2..456.0)
      add_solid_group(bce, 'Oven_Trim',       455.2, 354.0, 1.0,  456.0, 384.0, 34.2, mat_steel)
      add_solid_group(bce, 'Oven_Controls',   454.8, 354.5, 27.0, 455.4, 383.5, 33.8, mat_dark)
      add_solid_group(bce, 'Oven_Window',     454.9, 358.0, 10.5, 455.4, 380.0, 23.5, mat_dark)
      add_solid_group(bce, 'Oven_Handle',     453.8, 357.0, 24.5, 454.9, 381.0, 25.5, mat_steel)
      add_solid_group(bce, 'Oven_Drawer',     454.9, 355.0, 2.0,  455.4, 383.0, 7.5,  mat_steel)

      # 2. Side Counter Base Cabinets (south & north of oven, west face x=455.4..456.0)
      [[339.0, 352.5], [385.5, 403.5], [404.5, 421.5]].each_with_index do |(cy1, cy2), idx|
        cmid = (cy1 + cy2) / 2.0
        add_solid_group(bce, "Side_Drawer_#{idx}", 455.4, cy1, 26.0, 456.0, cy2, 33.0, mat_cabinet)
        add_solid_group(bce, "Side_PullD_#{idx}",  454.6, cmid - 2.5, 29.0, 455.4, cmid + 2.5, 30.0, mat_steel)
        add_solid_group(bce, "Side_Door_#{idx}",   455.4, cy1, 4.0,  456.0, cy2, 24.5, mat_cabinet)
        add_solid_group(bce, "Side_PullC_#{idx}",  454.6, cy1 + 2.0, 17.0, 455.4, cy1 + 2.8, 22.0, mat_steel)
      end

      # 3. Rear Counter Base Cabinets (left of sink, under sink, right of sink; south face y=422.4..423.0)
      [[355.0, 380.0], [381.5, 399.5], [400.5, 418.5], [420.0, 437.5], [438.5, 455.0]].each_with_index do |(cx1, cx2), idx|
        cmid = (cx1 + cx2) / 2.0
        add_solid_group(bce, "Rear_Drawer_#{idx}", cx1, 422.4, 26.0, cx2, 423.0, 33.0, mat_cabinet)
        add_solid_group(bce, "Rear_PullD_#{idx}",  cmid - 2.5, 421.6, 29.0, cmid + 2.5, 422.4, 30.0, mat_steel) unless idx == 1 || idx == 2
        add_solid_group(bce, "Rear_Door_#{idx}",   cx1, 422.4, 4.0,  cx2, 423.0, 24.5, mat_cabinet)
        add_solid_group(bce, "Rear_PullC_#{idx}",  cx1 + 2.0, 421.6, 17.0, cx1 + 2.8, 422.4, 22.0, mat_steel)
      end

      # Range Exhaust Hood directly over the stove (x=456..479, y=354..384) — no shelves over stove
      hood_grp = pr.add_group
      hood_grp.name = 'Kitchen_Exhaust_Hood'
      he = hood_grp.entities
      add_solid_group(he, 'Hood_Canopy', 454, 352, 60.0, 480, 386, 68.0, mat_steel)
      add_solid_group(he, 'Hood_Baffle', 455, 353, 59.5, 479, 385, 60.2, mat_dark)
      add_solid_group(he, 'Hood_Duct',   468, 362, 68.0, 480, 376, CEILING_H, mat_steel)

      # Kitchen Upper Wall Cabinets (clear of stove exhaust hood y=352..386 and CW33 window x=361..445)
      ucab_grp = pr.add_group
      ucab_grp.name = 'Kitchen_Upper_Cabinets'
      uce = ucab_grp.entities
      # Right wall upper cabinet box (y=390..447, x=468..480, z=54..90)
      add_solid_group(uce, 'UpperCab_Side_Box', 468.0, 390.0, 54.0, 480.0, 447.0, 90.0, mat_cabinet)
      # Two doors + stainless pulls on right wall upper cabinet (west face x=467.4..468.0)
      [[391.0, 417.5], [419.5, 446.0]].each do |dy1, dy2|
        add_solid_group(uce, 'UpperCab_Side_Door', 467.4, dy1, 55.0, 468.0, dy2, 89.0, mat_cabinet)
      end
      add_solid_group(uce, 'UpperCab_Side_Pull1', 466.6, 414.5, 58.0, 467.4, 415.3, 63.0, mat_steel)
      add_solid_group(uce, 'UpperCab_Side_Pull2', 466.6, 421.7, 58.0, 467.4, 422.5, 63.0, mat_steel)
      # Rear wall upper cabinet box right of CW33 window (x=447..468, y=435..447, z=54..90)
      add_solid_group(uce, 'UpperCab_Rear_Box',  447.0, 435.0, 54.0, 468.0, 447.0, 90.0, mat_cabinet)
      add_solid_group(uce, 'UpperCab_Rear_Door', 448.0, 434.4, 55.0, 467.0, 435.0, 89.0, mat_cabinet)
      add_solid_group(uce, 'UpperCab_Rear_Pull', 449.5, 433.6, 58.0, 450.3, 434.4, 63.0, mat_steel)

      # --- Proposed Covered Porch (7'-0" x 4'-0") at Front Entry ---
      # Deck x=496..580 (84"), y=9..57 (48")
      add_solid_group(pr, 'Porch_Deck',     496, 9,  -6, 580, 57, 0,  mat_wood)
      # Two 6x6 porch posts & roof canopy
      add_solid_group(pr, 'Porch_Post_L',   498, 11, 0,  504, 17, CEILING_H, mat_prop_wall)
      add_solid_group(pr, 'Porch_Post_R',   572, 11, 0,  578, 17, CEILING_H, mat_prop_wall)
      add_solid_group(pr, 'Porch_Roof',     492, 5,  CEILING_H, 584, 57, CEILING_H + 10, mat_prop_wall)

      # --- Proposed Rear Deck outside Kitchen/Dining sliding door ---
      add_solid_group(pr, 'Rear_Deck_Main', 224, 453, -6, 374, 513, 0, mat_wood)

      # Create saved SketchUp Scenes for instant navigation & walkthrough
      pages = model.pages
      pages.to_a.each { |p| pages.erase(p) }
      view = model.active_view
      up   = Geom::Vector3d.new(0, 0, 1)

      # Scene 1: Front Isometric Overview
      view.camera.perspective = true
      view.camera.set(Geom::Point3d.new(420, -480, 560), Geom::Point3d.new(380, 230, 40), up)
      view.zoom_extents
      pages.add('01_Iso_Front')

      # Scene 2: Rear Isometric Overview (4-Season Room, Deck, Kitchen, Master)
      view.camera.perspective = true
      view.camera.set(Geom::Point3d.new(-150, 820, 480), Geom::Point3d.new(380, 250, 40), up)
      view.zoom_extents
      pages.add('02_Iso_Rear')

      # Scene 3: Top-Down Floor Plan
      view.camera.perspective = false
      view.camera.set(Geom::Point3d.new(380, 230, 1200), Geom::Point3d.new(380, 230, 0), Geom::Vector3d.new(0, 1, 0))
      view.zoom_extents
      pages.add('03_Top_Plan')

      # Scene 4: Eye-Level Walkthrough (Front Porch looking through Entry into Hall)
      view.camera.perspective = true
      view.camera.fov = 65.0
      view.camera.set(Geom::Point3d.new(536, -35, 62), Geom::Point3d.new(536, 220, 58), up)
      pages.add('04_Walkthrough_Entry')

      # Scene 5: Eye-Level Walkthrough (Dining looking at Kitchen Island & 4-Season Room)
      view.camera.perspective = true
      view.camera.fov = 65.0
      view.camera.set(Geom::Point3d.new(330, 185, 62), Geom::Point3d.new(340, 420, 54), up)
      pages.add('05_Walkthrough_Kitchen')

      # Return active camera to Scene 1 (Front Isometric)
      pages.selected_page = pages['01_Iso_Front']
      view.camera.perspective = true
      view.camera.fov = 35.0
      view.camera.set(Geom::Point3d.new(420, -480, 560), Geom::Point3d.new(380, 230, 40), up)
      view.zoom_extents

      model.commit_operation
      {
        status: 'ok',
        existing_entities: g_exist.entities.length,
        proposed_entities: g_prop.entities.length,
        layers: model.layers.map(&:name)
      }.to_json
    rescue => e
      model.abort_operation
      raise e
    end
  end
end

BuildHome.run
furn_script = File.join(__dir__, 'add_furniture_home.rb')
load furn_script if File.exist?(furn_script)
