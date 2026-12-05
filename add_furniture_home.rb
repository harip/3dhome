# 3D Home Architectural Floor Plan
# Architectural Furniture Pack (placed on tag "Home_Furniture")

module FurnitureHome
  def self.box(ents, x1, y1, z1, x2, y2, z2, mat = nil)
    xa, xb = [x1.to_f, x2.to_f].minmax
    ya, yb = [y1.to_f, y2.to_f].minmax
    za, zb = [z1.to_f, z2.to_f].minmax
    return if (xb - xa) < 0.05 || (yb - ya) < 0.05 || (zb - za) < 0.05

    sub = ents.add_group
    se = sub.entities
    pts = [
      Geom::Point3d.new(xa, ya, za),
      Geom::Point3d.new(xb, ya, za),
      Geom::Point3d.new(xb, yb, za),
      Geom::Point3d.new(xa, yb, za)
    ]
    face = se.add_face(pts)
    return unless face
    face.reverse! if face.normal.z < 0
    face.pushpull(zb - za)
    sub.material = mat if mat
    sub
  end

  def self.item_group(parent, name)
    g = parent.add_group
    g.name = name
    yield g.entities
    g
  end

  def self.mat(mats, name, rgb, alpha = 1.0)
    m = mats[name] || mats.add(name)
    m.color = Sketchup::Color.new(*rgb)
    m.alpha = alpha
    m
  end

  # Sofa helper: orientation :north (+Y), :south (-Y), :west (-X), :east (+X)
  def self.add_sofa(parent, name, x1, y1, x2, y2, facing, fabric_mat, wood_mat)
    item_group(parent, name) do |e|
      # Legs / plinth
      box(e, x1 + 2, y1 + 2, 0, x2 - 2, y2 - 2, 4, wood_mat)
      # Seat base & cushion
      box(e, x1, y1, 4, x2, y2, 17, fabric_mat)
      case facing
      when :north # back along y1, arms along x1 & x2
        box(e, x1, y1, 17, x2, y1 + 8, 33, fabric_mat)
        box(e, x1, y1 + 8, 17, x1 + 7, y2, 25, fabric_mat)
        box(e, x2 - 7, y1 + 8, 17, x2, y2, 25, fabric_mat)
      when :south # back along y2
        box(e, x1, y2 - 8, 17, x2, y2, 33, fabric_mat)
        box(e, x1, y1, 17, x1 + 7, y2 - 8, 25, fabric_mat)
        box(e, x2 - 7, y1, 17, x2, y2 - 8, 25, fabric_mat)
      when :west # back along x2
        box(e, x2 - 8, y1, 17, x2, y2, 33, fabric_mat)
        box(e, x1, y1, 17, x2 - 8, y1 + 6, 25, fabric_mat)
        box(e, x1, y2 - 6, 17, x2 - 8, y2, 25, fabric_mat)
      when :east # back along x1
        box(e, x1, y1, 17, x1 + 8, y2, 33, fabric_mat)
        box(e, x1 + 8, y1, 17, x2, y1 + 6, 25, fabric_mat)
        box(e, x1 + 8, y2 - 6, 17, x2, y2, 25, fabric_mat)
      end
    end
  end

  # Dining / desk chair helper
  def self.add_chair(parent, name, cx, cy, facing, seat_mat, frame_mat, w = 18.0, d = 18.0, sh = 18.0, bh = 34.0)
    x1, x2 = cx - w / 2.0, cx + w / 2.0
    y1, y2 = cy - d / 2.0, cy + d / 2.0
    lt = 1.75
    item_group(parent, name) do |e|
      # 4 legs
      box(e, x1, y1, 0, x1 + lt, y1 + lt, sh - 1.5, frame_mat)
      box(e, x2 - lt, y1, 0, x2, y1 + lt, sh - 1.5, frame_mat)
      box(e, x1, y2 - lt, 0, x1 + lt, y2, sh - 1.5, frame_mat)
      box(e, x2 - lt, y2 - lt, 0, x2, y2, sh - 1.5, frame_mat)
      # Seat
      box(e, x1, y1, sh - 1.5, x2, y2, sh + 0.5, seat_mat)
      # Backrest
      case facing
      when :north then box(e, x1, y1, sh + 0.5, x2, y1 + 2.5, bh, seat_mat)
      when :south then box(e, x1, y2 - 2.5, sh + 0.5, x2, y2, bh, seat_mat)
      when :east  then box(e, x1, y1, sh + 0.5, x1 + 2.5, y2, bh, seat_mat)
      when :west  then box(e, x2 - 2.5, y1, sh + 0.5, x2, y2, bh, seat_mat)
      end
    end
  end

  # Bar stool helper
  def self.add_stool(parent, name, cx, cy, seat_mat, frame_mat)
    w = 15.0
    x1, x2 = cx - w / 2.0, cx + w / 2.0
    y1, y2 = cy - w / 2.0, cy + w / 2.0
    lt = 1.5
    item_group(parent, name) do |e|
      box(e, x1 + 1, y1 + 1, 0, x1 + 1 + lt, y1 + 1 + lt, 24, frame_mat)
      box(e, x2 - 1 - lt, y1 + 1, 0, x2 - 1, y1 + 1 + lt, 24, frame_mat)
      box(e, x1 + 1, y2 - 1 - lt, 0, x1 + 1 + lt, y2 - 1, 24, frame_mat)
      box(e, x2 - 1 - lt, y2 - 1 - lt, 0, x2 - 1, y2 - 1, 24, frame_mat)
      box(e, x1, y1, 24, x2, y2, 26, seat_mat)
      # Footrest bar
      box(e, x1 + 1, y1 + 1, 8, x2 - 1, y1 + 2.2, 9.2, frame_mat)
      box(e, x1 + 1, y2 - 2.2, 8, x2 - 1, y2 - 1, 9.2, frame_mat)
    end
  end

  # Table helper (4 legs + tabletop)
  def self.add_table(parent, name, x1, y1, x2, y2, h, top_mat, leg_mat, top_t = 2.0, leg_w = 2.5)
    item_group(parent, name) do |e|
      box(e, x1, y1, h - top_t, x2, y2, h, top_mat)
      box(e, x1 + 2, y1 + 2, 0, x1 + 2 + leg_w, y1 + 2 + leg_w, h - top_t, leg_mat)
      box(e, x2 - 2 - leg_w, y1 + 2, 0, x2 - 2, y1 + 2 + leg_w, h - top_t, leg_mat)
      box(e, x1 + 2, y2 - 2 - leg_w, 0, x1 + 2 + leg_w, y2 - 2, h - top_t, leg_mat)
      box(e, x2 - 2 - leg_w, y2 - 2 - leg_w, 0, x2 - 2, y2 - 2, h - top_t, leg_mat)
    end
  end

  # Bed helper: headboard_side (:east = right wall, :west = left wall)
  def self.add_bed(parent, name, x1, y1, x2, y2, headboard_side, frame_mat, sheet_mat, duvet_mat, pillow_mat)
    item_group(parent, name) do |e|
      # Bed frame
      box(e, x1, y1, 4, x2, y2, 13, frame_mat)
      # Corner legs
      [[x1, y1], [x2 - 3, y1], [x1, y2 - 3], [x2 - 3, y2 - 3]].each do |lx, ly|
        box(e, lx, ly, 0, lx + 3, ly + 3, 4, frame_mat)
      end
      # Mattress
      box(e, x1 + 2, y1 + 2, 13, x2 - 2, y2 - 2, 23, sheet_mat)
      ymid = (y1 + y2) / 2.0
      pw = ((y2 - y1) - 14.0) / 2.0
      if headboard_side == :east
        # Headboard along x2
        box(e, x2 - 3, y1, 4, x2, y2, 48, frame_mat)
        # Duvet over lower 2/3
        box(e, x1 + 1.5, y1 + 1.5, 23, x2 - 26, y2 - 1.5, 24.5, duvet_mat)
        # 2 Pillows near headboard
        box(e, x2 - 20, y1 + 5, 23, x2 - 5, ymid - 2, 28, pillow_mat)
        box(e, x2 - 20, ymid + 2, 23, x2 - 5, y2 - 5, 28, pillow_mat)
      elsif headboard_side == :west
        # Headboard along x1
        box(e, x1, y1, 4, x1 + 3, y2, 48, frame_mat)
        # Duvet over lower 2/3
        box(e, x1 + 26, y1 + 1.5, 23, x2 - 1.5, y2 - 1.5, 24.5, duvet_mat)
        # 2 Pillows near headboard
        box(e, x1 + 5, y1 + 5, 23, x1 + 20, ymid - 2, 28, pillow_mat)
        box(e, x1 + 5, ymid + 2, 23, x1 + 20, y2 - 5, 28, pillow_mat)
      elsif headboard_side == :north
        # Headboard along y2 (rear wall), foot toward y1
        xmid = (x1 + x2) / 2.0
        box(e, x1, y2 - 3, 4, x2, y2, 48, frame_mat)
        box(e, x1 + 1.5, y1 + 1.5, 23, x2 - 1.5, y2 - 26, 24.5, duvet_mat)
        box(e, x1 + 5, y2 - 20, 23, xmid - 2, y2 - 5, 28, pillow_mat)
        box(e, xmid + 2, y2 - 20, 23, x2 - 5, y2 - 5, 28, pillow_mat)
      end
    end
  end

  # L-Shaped Sectional Sofa helper
  # corner: :se (back along south y1 and east x2) or :sw (back along south y1 and west x1)
  def self.add_l_sofa(parent, name, x1, y1, x2, y2, depth, corner, fabric_mat, wood_mat)
    item_group(parent, name) do |e|
      bt = 7.5  # backrest thickness
      at = 6.5  # arm thickness
      # South (main horizontal) run: x1..x2, y1..(y1+depth)
      box(e, x1 + 2, y1 + 2, 0, x2 - 2, y1 + depth - 2, 4, wood_mat)
      box(e, x1, y1, 4, x2, y1 + depth, 17, fabric_mat)
      box(e, x1, y1, 17, x2, y1 + bt, 33, fabric_mat) # south backrest

      if corner == :se
        # Left arm on south run
        box(e, x1, y1 + bt, 17, x1 + at, y1 + depth, 25, fabric_mat)
        # East return wing: (x2-depth)..x2, (y1+depth)..y2
        box(e, x2 - depth + 2, y1 + depth, 0, x2 - 2, y2 - 2, 4, wood_mat)
        box(e, x2 - depth, y1 + depth, 4, x2, y2, 17, fabric_mat)
        box(e, x2 - bt, y1 + bt, 17, x2, y2, 33, fabric_mat) # east backrest
        box(e, x2 - depth, y2 - at, 17, x2 - bt, y2, 25, fabric_mat) # north arm on east wing
      elsif corner == :sw
        # Right arm on south run
        box(e, x2 - at, y1 + bt, 17, x2, y1 + depth, 25, fabric_mat)
        # West return wing: x1..(x1+depth), (y1+depth)..y2
        box(e, x1 + 2, y1 + depth, 0, x1 + depth - 2, y2 - 2, 4, wood_mat)
        box(e, x1, y1 + depth, 4, x1 + depth, y2, 17, fabric_mat)
        box(e, x1, y1 + bt, 17, x1 + bt, y2, 33, fabric_mat) # west backrest
        box(e, x1 + bt, y2 - at, 17, x1 + depth, y2, 25, fabric_mat) # north arm on west wing
      end
    end
  end

  # Upright Piano + Bench against a west wall (back at x1, keys facing +X)
  def self.add_upright_piano(parent, name, x1, y1, y2, body_mat, key_white_mat, key_black_mat, cushion_mat)
    item_group(parent, name) do |e|
      # Main upright body (14" deep x 48" tall)
      box(e, x1, y1, 0, x1 + 14, y2, 48, body_mat)
      # Keyboard shelf protruding to x1 + 24 at z = 25..29
      box(e, x1 + 14, y1, 25, x1 + 24, y2, 28.5, body_mat)
      # Side cheek legs supporting keyboard
      box(e, x1 + 14, y1 + 1, 0, x1 + 22, y1 + 3.5, 25, body_mat)
      box(e, x1 + 14, y2 - 3.5, 0, x1 + 22, y2 - 1, 25, body_mat)
      # White keyboard strip & black sharp keys
      box(e, x1 + 15.5, y1 + 4, 28.5, x1 + 23.0, y2 - 4, 29.8, key_white_mat)
      # Subtle black key clusters along the keyboard
      ky = y1 + 6.0
      while ky < y2 - 7.0
        box(e, x1 + 15.5, ky, 29.8, x1 + 19.5, ky + 1.2, 30.5, key_black_mat)
        ky += 3.2
      end
      # Music stand ledge
      box(e, x1 + 14, y1 + 14, 34, x1 + 16.5, y2 - 14, 42, body_mat)
      # Matching Piano Bench centered in front of keys (x1+28..x1+42)
      ymid = (y1 + y2) / 2.0
      by1, by2 = ymid - 15, ymid + 15
      bx1, bx2 = x1 + 28, x1 + 41
      [[bx1 + 1, by1 + 1], [bx2 - 3, by1 + 1], [bx1 + 1, by2 - 3], [bx2 - 3, by2 - 3]].each do |lx, ly|
        box(e, lx, ly, 0, lx + 2, ly + 2, 17, body_mat)
      end
      box(e, bx1, by1, 17, bx2, by2, 19, body_mat)
      box(e, bx1 + 0.5, by1 + 0.5, 19, bx2 - 0.5, by2 - 0.5, 20.5, cushion_mat)
    end
  end

  def self.run
    model = Sketchup.active_model
    model.start_operation('Add 3D Home Furniture', true)

    begin
      # Remove previous furniture group if re-running
      model.entities.to_a.each do |e|
        e.erase! if e.is_a?(Sketchup::Group) && e.name == 'Home_Furniture'
      end

      layers = model.layers
      tag_furn = layers['Home_Furniture'] || layers.add('Home_Furniture')

      mats = model.materials
      m_walnut   = mat(mats, 'Furn_Walnut',     [112, 80, 54])
      m_oak      = mat(mats, 'Furn_LightOak',   [182, 148, 108])
      m_sofa     = mat(mats, 'Furn_Sofa_Gray',  [130, 138, 148])
      m_accent   = mat(mats, 'Furn_Accent_Sage',[122, 146, 134])
      m_chair    = mat(mats, 'Furn_Chair_Tan',  [178, 164, 146])
      m_rug1     = mat(mats, 'Furn_Rug_Cream',  [226, 220, 208])
      m_rug2     = mat(mats, 'Furn_Rug_Blue',   [176, 192, 206])
      m_sheet    = mat(mats, 'Furn_Bed_Sheet',  [246, 246, 244])
      m_duvet1   = mat(mats, 'Furn_Duvet_Navy', [72, 92, 118])
      m_duvet2   = mat(mats, 'Furn_Duvet_Sage', [136, 156, 144])
      m_duvet3   = mat(mats, 'Furn_Duvet_Sand', [188, 170, 148])
      m_metal    = mat(mats, 'Furn_BlackMetal', [48, 52, 58])
      m_chrome   = mat(mats, 'Furn_Chrome',     [192, 198, 206])
      m_lamp     = mat(mats, 'Furn_LampShade',  [252, 244, 224])
      m_closet   = mat(mats, 'Furn_ClosetWhite',[242, 242, 240])

      gf = model.entities.add_group
      gf.name = 'Home_Furniture'
      gf.layer = tag_furn
      f = gf.entities

      # =====================================================================
      # 1. EXISTING LIVING ROOM (x=210..452, y=6..163.5)
      #    Upright Piano on left wall, L-Shaped Sofa, 2 Accent Armchairs, Side Table, Wall TV
      # =====================================================================
      # Upright Piano + Bench along left wall (x=210, y=52..112)
      add_upright_piano(f, 'Living_Upright_Piano', 210.5, 52, 112, m_metal, m_sheet, m_metal, m_walnut)
      # Area rug framing L-sectional, armchairs & coffee table
      item_group(f, 'Living_Rug') { |e| box(e, 270, 16, 0, 446, 146, 0.4, m_rug1) }
      # L-Shaped Sectional Sofa tucked into front-right corner (facing TV & Piano)
      add_l_sofa(f, 'Living_L_Sofa', 310, 18, 446, 116, 34, :se, m_sofa, m_walnut)
      # Two Accent Armchairs along west side of rug facing the coffee table & L-sofa
      add_sofa(f, 'Living_Armchair_1', 274, 48, 304, 78,  :east, m_accent, m_walnut)
      add_sofa(f, 'Living_Armchair_2', 274, 86, 304, 116, :east, m_accent, m_walnut)
      add_table(f, 'Living_Side_Table', 278, 20, 300, 42, 22, m_walnut, m_metal, 1.5, 1.8)
      # Coffee table inside the seating group
      add_table(f, 'Living_CoffeeTable', 340, 74, 392, 104, 17, m_walnut, m_metal, 1.5, 2.0)
      # Media Console + 65" Wall-Mounted TV on solid rear-right Living Room wall (y=163.5, x=356..440)
      item_group(f, 'Living_TV_Wall') do |e|
        box(e, 358, 147, 0,  438, 163, 20, m_walnut) # Low media console
        box(e, 368, 161, 36, 428, 163.2, 70, m_metal) # 60" wall-mounted TV screen
      end

      # =====================================================================
      # 2. PROPOSED DINING ROOM (x=240..445, y=175..310) — 6-seat, shifted right
      # =====================================================================
      item_group(f, 'Dining_Rug') { |e| box(e, 292, 202, 0, 434, 298, 0.4, m_rug2) }
      add_table(f, 'Dining_Table', 326, 232, 400, 268, 30, m_walnut, m_walnut, 2.0, 3.0)
      # 2 chairs along north side (facing south), 2 along south side (facing north), 2 head chairs
      [345, 381].each_with_index do |cx, i|
        add_chair(f, "Dining_Chair_N#{i+1}", cx, 279, :south, m_chair, m_walnut)
        add_chair(f, "Dining_Chair_S#{i+1}", cx, 221, :north, m_chair, m_walnut)
      end
      add_chair(f, 'Dining_Chair_W', 313, 250, :east, m_chair, m_walnut)
      add_chair(f, 'Dining_Chair_E', 413, 250, :west, m_chair, m_walnut)

      # =====================================================================
      # 3. PROPOSED KITCHEN DETAILS & BAR STOOLS (island x=324..408, y=345..381)
      # =====================================================================
      [338, 366, 394].each_with_index do |sx, i|
        add_stool(f, "Kitchen_Stool_#{i+1}", sx, 336, m_oak, m_metal)
      end
      # Additional bar stool on the left side of the island
      add_stool(f, 'Kitchen_Stool_Left', 315, 363, m_oak, m_metal)
      # Double-Basin Sink & Gooseneck Faucet under CW33 window (x=382..418, y=427..444)
      item_group(f, 'Kitchen_Sink_Faucet') do |e|
        # Outer stainless rim & center divider
        box(e, 382, 427, 36.0, 418, 444, 36.4, m_chrome)
        box(e, 384, 429, 36.4, 398, 442, 36.7, m_metal)  # Left basin
        box(e, 402, 429, 36.4, 416, 442, 36.7, m_metal)  # Right basin
        box(e, 398, 429, 36.0, 402, 442, 36.5, m_chrome) # Center divider
        # High-arc gooseneck faucet + soap dispenser
        box(e, 399, 443, 36.0, 401, 445, 48.0, m_chrome)
        box(e, 399, 437, 46.5, 401, 445, 48.0, m_chrome)
        box(e, 409, 443, 36.0, 410.5, 444.5, 39.5, m_chrome)
      end
      # Range cooktop burners along right counter (x=457..478, y=354..384)
      item_group(f, 'Kitchen_Range_Cooktop') do |e|
        box(e, 456, 354, 36.0, 479, 384, 36.8, m_metal)
        [[462, 361], [472, 361], [462, 376], [472, 376]].each do |bx, by|
          box(e, bx - 3, by - 3, 36.8, bx + 3, by + 3, 37.4, m_chrome)
        end
      end

      # =====================================================================
      # 4. PROPOSED 4-SEASON ROOM (x=104..224, y=309..447)
      #    L-Shaped Sofa, Small Tea Table, and 1-Chair Sofa
      # =====================================================================
      item_group(f, '4Season_Rug') { |e| box(e, 112, 314, 0, 210, 438, 0.4, m_rug1) }
      add_l_sofa(f, '4Season_L_Sofa', 108, 313, 196, 404, 30, :sw, m_accent, m_oak)
      add_table(f, '4Season_Tea_Table', 152, 358, 182, 384, 18, m_oak, m_oak, 1.5, 1.8)
      add_sofa(f, '4Season_Single_Chair', 168, 412, 198, 442, :south, m_chair, m_oak)

      # =====================================================================
      # 5. PROPOSED MASTER SUITE (x=550..752, y=309..447) — King Bed + FP TV
      # =====================================================================
      item_group(f, 'Master_Rug') { |e| box(e, 636, 326, 0, 744, 434, 0.4, m_rug2) }
      # King Bed against right wall (76" wide x 80" long)
      add_bed(f, 'Master_King_Bed', 668, 342, 748, 418, :east, m_walnut, m_sheet, m_duvet1, m_sheet)
      # Two Nightstands + Lamps
      [314, 422].each_with_index do |ny, i|
        item_group(f, "Master_Nightstand_#{i+1}") do |e|
          box(e, 724, ny, 0, 748, ny + 22, 24, m_walnut)
          box(e, 734, ny + 9, 24, 738, ny + 13, 32, m_metal)
          box(e, 730, ny + 5, 32, 742, ny + 17, 42, m_lamp)
        end
      end
      # Upholstered bench at foot of King Bed
      add_table(f, 'Master_Bed_Bench', 642, 354, 660, 406, 18, m_chair, m_walnut, 4.0, 2.0)
      # Wall-mounted TV above Master Fireplace (x=568..570, y=352..402, z=50..78)
      item_group(f, 'Master_FP_TV') { |e| box(e, 568, 352, 50, 570.5, 402, 78, m_metal) }

      # =====================================================================
      # 6. PROPOSED W.I.C. (x=655.5..752, y=168..303) — IKEA PAX U-Shape System
      #    Respects pocket door (west y=236..272) & east window (y=247..278, z=36..82)
      # =====================================================================
      # A. North Wall IKEA PAX (3 frames: Double-Hang | KOMPLEMENT Drawers+Cubbies | Long-Hang)
      item_group(f, 'WIC_PAX_North') do |e|
        # Back panel, top, bottom plinth
        box(e, 657, 301.5, 0, 750, 302.5, 92, m_closet)
        box(e, 657, 281, 90.5, 750, 302.5, 92, m_closet)
        box(e, 657, 282, 0, 750, 302.5, 3.0, m_closet)
        # 4 vertical PAX frame dividers (3 bays across x=657..750)
        [657.0, 687.5, 718.5, 749.0].each do |vx|
          box(e, vx, 281, 0, vx + 1.0, 302.5, 92, m_closet)
        end
        # Bay 1 (x=658..687.5): Double-Hang + Shoe Shelf
        box(e, 658, 282, 83,   687.5, 301.5, 84.2, m_oak)
        box(e, 658, 290, 79.5, 687.5, 291.2, 80.7, m_chrome)
        box(e, 658, 282, 44,   687.5, 301.5, 45.2, m_oak)
        box(e, 658, 290, 40.5, 687.5, 291.2, 41.7, m_chrome)
        box(e, 658, 282, 9,    687.5, 301.5, 10.2, m_oak)
        # Bay 2 (x=688.5..718.5): 4 KOMPLEMENT Drawers + Display Shelves
        [4.0, 12.0, 20.0, 28.0].each do |dz|
          box(e, 689.0, 281.2, dz, 718.0, 301.0, dz + 7.2, m_closet)
          box(e, 699.0, 280.6, dz + 5.2, 708.0, 281.2, dz + 6.0, m_metal)
        end
        [37.0, 49.0, 61.0, 73.0, 84.0].each do |sz|
          box(e, 688.5, 282, sz, 718.5, 301.5, sz + 1.2, m_oak)
        end
        # Bay 3 (x=719.5..749.0): Long-Hang (Coats/Dresses) + Top Shelf
        box(e, 719.5, 282, 79,   749.0, 301.5, 80.2, m_oak)
        box(e, 719.5, 290, 75.5, 749.0, 291.2, 76.7, m_chrome)
        box(e, 719.5, 282, 10,   749.0, 301.5, 11.2, m_oak)
      end

      # B. East Wall Under-Window KOMPLEMENT Drawer Bench (clears window y=247..278, z=36..82)
      item_group(f, 'WIC_PAX_Window_Bench') do |e|
        box(e, 731, 245, 0, 751.5, 280, 31.5, m_closet)
        box(e, 730, 245, 31.5, 751.5, 280, 33.0, m_oak)
        # 3 wide drawer fronts + pulls facing west
        [4.0, 13.0, 22.0].each do |dz|
          box(e, 730.4, 246.5, dz, 731.0, 278.5, dz + 8.0, m_closet)
          box(e, 729.8, 258.5, dz + 5.5, 730.4, 266.5, dz + 6.3, m_metal)
        end
      end

      # C. East Wall Tall PAX (y=191..244, x=730..751.5: Shoe Tower + Double-Hang)
      item_group(f, 'WIC_PAX_East') do |e|
        box(e, 750.5, 191, 0, 751.5, 244, 92, m_closet)
        box(e, 730, 191, 90.5, 751.5, 244, 92, m_closet)
        box(e, 731, 191, 0, 751.5, 244, 3.0, m_closet)
        [191.0, 217.5, 243.0].each do |vy|
          box(e, 730, vy, 0, 751.5, vy + 1.0, 92, m_closet)
        end
        # Shoe & Bag Display Tower (y=218.5..243)
        [10.0, 20.0, 30.0, 40.0, 52.0, 64.0, 76.0].each do |sz|
          box(e, 731, 218.5, sz, 750.5, 243.0, sz + 1.2, m_oak)
        end
        # Double-Hang (y=192..217.5)
        box(e, 731, 192, 83,   750.5, 217.5, 84.2, m_oak)
        box(e, 740, 192, 79.5, 741.2, 217.5, 80.7, m_chrome)
        box(e, 731, 192, 44,   750.5, 217.5, 45.2, m_oak)
        box(e, 740, 192, 40.5, 741.2, 217.5, 41.7, m_chrome)
      end

      # D. South Wall IKEA PAX (3 frames along y=169..190.5, x=657..750)
      item_group(f, 'WIC_PAX_South') do |e|
        box(e, 657, 169.0, 0, 750, 170.0, 92, m_closet)
        box(e, 657, 169.0, 90.5, 750, 190.5, 92, m_closet)
        box(e, 657, 169.0, 0, 750, 189.5, 3.0, m_closet)
        [657.0, 687.5, 718.5, 749.0].each do |vx|
          box(e, vx, 169.0, 0, vx + 1.0, 190.5, 92, m_closet)
        end
        # Bay 1 (x=658..687.5): Long-Hang
        box(e, 658, 170.0, 79,   687.5, 189.5, 80.2, m_oak)
        box(e, 658, 180.0, 75.5, 687.5, 181.2, 76.7, m_chrome)
        # Bay 2 (x=688.5..718.5): 3 Drawers + Folded Sweater Shelves
        [4.0, 12.5, 21.0].each do |dz|
          box(e, 689.0, 170.5, dz, 718.0, 190.0, dz + 7.5, m_closet)
          box(e, 699.0, 190.0, dz + 5.5, 708.0, 190.6, dz + 6.3, m_metal)
        end
        [32.0, 44.0, 56.0, 68.0, 80.0].each do |sz|
          box(e, 688.5, 170.0, sz, 718.5, 189.5, sz + 1.2, m_oak)
        end
        # Bay 3 (x=719.5..749.0): Double-Hang
        box(e, 719.5, 170.0, 83,   749.0, 189.5, 84.2, m_oak)
        box(e, 719.5, 180.0, 79.5, 749.0, 181.2, 80.7, m_chrome)
        box(e, 719.5, 170.0, 44,   749.0, 189.5, 45.2, m_oak)
        box(e, 719.5, 180.0, 40.5, 749.0, 181.2, 41.7, m_chrome)
      end

      # E. Center Upholstered IKEA Bench / Ottoman (x=688..704, y=220..252, z=0..18)
      item_group(f, 'WIC_Center_Ottoman') do |e|
        box(e, 688, 220, 0, 704, 252, 4.0, m_walnut)
        box(e, 688, 220, 4.0, 704, 252, 13.5, m_closet)
        box(e, 687.5, 219.5, 13.5, 704.5, 252.5, 18.0, m_chair)
      end

      # =====================================================================
      # 7. PROPOSED OFFICE (x=609..752, y=63..163.5)
      # =====================================================================
      item_group(f, 'Office_Rug') { |e| box(e, 642, 76, 0, 742, 152, 0.4, m_rug1) }
      add_table(f, 'Office_Desk', 690, 92, 722, 142, 30, m_walnut, m_metal, 2.0, 2.5)
      # Monitor on desk
      item_group(f, 'Office_Monitor') do |e|
        box(e, 697, 114, 30, 703, 120, 35, m_metal)
        box(e, 696, 105, 35, 698, 129, 49, m_metal)
      end
      # Swivel office chair facing desk (west)
      add_chair(f, 'Office_Chair', 734, 117, :west, m_metal, m_chrome, 20.0, 20.0, 19.0, 38.0)
      # Credenza / file cabinet along top-center wall (matches X-box on plan)
      item_group(f, 'Office_FileCabinet') { |e| box(e, 664, 142, 0, 692, 162, 30, m_walnut) }

      # =====================================================================
      # 8. EXISTING BEDROOM #1 (x=6..115, y=168..303)
      #    Bed moved to the right side; Computer Table + Chair on left wall
      # =====================================================================
      item_group(f, 'Bed1_Rug') { |e| box(e, 46, 212, 0, 113, 298, 0.4, m_rug1) }
      # Bed shifted to right side (headboard on rear wall y=301)
      add_bed(f, 'Bed1_Bed', 54, 223, 112, 301, :north, m_oak, m_sheet, m_duvet2, m_sheet)
      item_group(f, 'Bed1_Nightstand') { |e| box(e, 32, 281, 0, 50, 301, 24, m_oak) }
      # Computer Table + Monitor + Chair along left wall (x=7..29, y=174..228)
      add_table(f, 'Bed1_Computer_Table', 7, 174, 29, 228, 30, m_oak, m_metal, 1.8, 2.0)
      item_group(f, 'Bed1_Computer_Monitor') do |e|
        box(e, 10, 198, 30, 15, 204, 34.5, m_metal)
        box(e, 10, 189, 34.5, 12, 213, 48.5, m_metal)
      end
      add_chair(f, 'Bed1_Computer_Chair', 40, 201, :west, m_metal, m_chrome, 19.0, 19.0, 18.5, 36.0)

      # =====================================================================
      # 9. EXISTING BEDROOM #2 (x=6..162, y=6..163.5)
      # =====================================================================
      item_group(f, 'Bed2_Rug') { |e| box(e, 18, 44, 0, 114, 130, 0.4, m_rug2) }
      add_bed(f, 'Bed2_Queen_Bed', 8, 56, 86, 116, :west, m_walnut, m_sheet, m_duvet3, m_sheet)
      item_group(f, 'Bed2_Nightstand_1') { |e| box(e, 8, 32, 0, 28, 52, 24, m_walnut) }
      item_group(f, 'Bed2_Nightstand_2') { |e| box(e, 8, 120, 0, 28, 140, 24, m_walnut) }
      item_group(f, 'Bed2_Dresser')      { |e| box(e, 54, 144, 0, 108, 161, 34, m_walnut) }

      # =====================================================================
      # 10. PROPOSED ENTRY / FOYER (x=498..574, y=63..168) — Shoe Stand/Bench + Rug
      # =====================================================================
      item_group(f, 'Entry_Runner_Rug') { |e| box(e, 520, 72, 0, 560, 158, 0.4, m_rug1) }
      # Shoe storage bench / side stand along left foyer wall (x=498..512, y=70..112)
      # Clears front door (x=518..554) and Powder Room door (y=118..154)
      item_group(f, 'Entry_Shoe_Stand') do |e|
        # 4 upright metal/wood side posts
        box(e, 498.5, 70.5,  0, 500.5, 72.5,  22, m_metal)
        box(e, 510.0, 70.5,  0, 512.0, 72.5,  22, m_metal)
        box(e, 498.5, 109.5, 0, 500.5, 111.5, 22, m_metal)
        box(e, 510.0, 109.5, 0, 512.0, 111.5, 22, m_metal)
        # 2 lower shoe shelves
        box(e, 499.0, 71.0, 4.5,  511.5, 111.0, 5.5,  m_oak)
        box(e, 499.0, 71.0, 12.0, 511.5, 111.0, 13.0, m_oak)
        # Solid walnut top surface (bench / console top) + thin cushion pad
        box(e, 498.0, 70.0, 20.5, 512.5, 112.0, 22.0, m_walnut)
        box(e, 499.0, 72.0, 22.0, 511.5, 110.0, 23.8, m_chair)
      end
      # Framed entry mirror above shoe stand on left wall
      item_group(f, 'Entry_Wall_Mirror') do |e|
        box(e, 498.0, 78.0, 42.0, 499.2, 104.0, 74.0, m_walnut)
        box(e, 499.2, 80.0, 44.0, 499.6, 102.0, 72.0, m_chrome)
      end

      # =====================================================================
      # 11. PROPOSED REAR DECK PATIO FURNITURE (x=224..374, y=453..513)
      # =====================================================================
      # Two outdoor lounge chairs facing away from the house (+Y / backyard)
      add_sofa(f, 'Deck_Chair_1', 268, 474, 296, 502, :north, m_accent, m_metal)
      add_sofa(f, 'Deck_Chair_2', 316, 474, 344, 502, :north, m_accent, m_metal)

      model.commit_operation
      {
        status: 'ok',
        furniture_items: gf.entities.length,
        layers: model.layers.map(&:name)
      }.to_json
    rescue => e
      model.abort_operation
      raise e
    end
  end
end

FurnitureHome.run
