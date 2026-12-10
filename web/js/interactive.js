// ==================== Interactive Doors, Appliances & Realistic Bath Fixtures ====================
(() => {
  const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.55, metalness: 0.05 });
  const doorPanelMat = new THREE.MeshStandardMaterial({ color: 0xe4dfd4, roughness: 0.65 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0xc8a96e, roughness: 0.28, metalness: 0.85 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.2, metalness: 0.88 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x9ed4f0, transparent: true, opacity: 0.34, roughness: 0.1, metalness: 0.1 });
  const frameDarkMat = new THREE.MeshStandardMaterial({ color: 0x3a404a, roughness: 0.45, metalness: 0.5 });
  const swingArcMat = new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.72 });

  function addHingedDoor(label, x0, z0, x1, z1, swingSign = 1, hingeAtEnd = false) {
    const dx = x1 - x0, dz = z1 - z0;
    const width = Math.hypot(dx, dz);
    const baseAngle = Math.atan2(-dz, dx);
    const hx = hingeAtEnd ? x1 : x0;
    const hz = hingeAtEnd ? z1 : z0;
    const dirSign = hingeAtEnd ? -1 : 1;

    const pivot = new THREE.Group();
    pivot.position.set(hx, 0, hz);
    pivot.rotation.y = baseAngle;
    interactiveGroup.add(pivot);

    const h = 6.75;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.14), doorLeafMat);
    leaf.position.set(dirSign * width * 0.5, h * 0.5, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    pivot.add(leaf);

    const inset = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, h * 0.78, 0.17), doorPanelMat);
    inset.position.copy(leaf.position);
    pivot.add(inset);

    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), handleMat);
    knob.position.set(dirSign * (width - 0.26), 3.15, 0);
    pivot.add(knob);

    // Floor 90-degree swing clearance arc
    const arcPts = [];
    const segs = 22;
    const closedAng = hingeAtEnd ? baseAngle + Math.PI : baseAngle;
    const openAng = closedAng + swingSign * (Math.PI * 0.48);
    for (let i = 0; i <= segs; i++) {
      const a = closedAng + (openAng - closedAng) * (i / segs);
      arcPts.push(hx + Math.cos(a) * width, 0.04, hz - Math.sin(a) * width);
    }
    arcPts.push(hx + Math.cos(openAng) * width, 0.04, hz - Math.sin(openAng) * width, hx, 0.04, hz);
    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcPts, 3));
    interactiveGroup.add(new THREE.Line(arcGeo, swingArcMat));

    const state = { open: false, cur: 0, target: 0 };
    const toggle = () => {
      state.open = !state.open;
      state.target = state.open ? swingSign * (Math.PI * 0.48) : 0;
      showToast(`${label}: ${state.open ? 'Open' : 'Closed'}`);
    };
    tourActions.set(label, {
      open: () => { if (!state.open) toggle(); },
      close: () => { if (state.open) toggle(); },
      toggle
    });
    leaf.userData.onInteractiveClick = toggle;
    inset.userData.onInteractiveClick = toggle;
    knob.userData.onInteractiveClick = toggle;
    interactiveHitMeshes.push(leaf, inset, knob);
    doorObstacles.push({
      label,
      cx: (x0 + x1) * 0.5,
      cz: (z0 + z1) * 0.5,
      hx,
      hz,
      width,
      dirSign,
      swingSign,
      isHinged: true,
      getAngle: () => baseAngle + state.cur,
      getSwingVel: () => state.target - state.cur,
      box: [
        Math.min(x0, x1) - 0.14,
        Math.max(x0, x1) + 0.14,
        Math.min(z0, z1) - 0.14,
        Math.max(z0, z1) + 0.14
      ],
      isClosed: () => Math.abs(state.cur) < 0.75,
      toggle
    });

    animatedFixtures.push({
      update(dt) {
        state.cur += (state.target - state.cur) * (1 - Math.exp(-10 * dt));
        pivot.rotation.y = baseAngle + state.cur;
      }
    });
  }

  function addSlidingDoor(label, x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const width = Math.hypot(dx, dz);
    const baseAngle = Math.atan2(-dz, dx);
    const root = new THREE.Group();
    root.position.set(x0, 0, z0);
    root.rotation.y = baseAngle;
    interactiveGroup.add(root);

    const h = 6.75;
    const panelW = width * 0.52;
    const track = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.28), frameDarkMat);
    track.position.set(width * 0.5, 0.03, 0);
    root.add(track);

    const makePanel = (cx, cz) => {
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.16, h - 0.24, 0.05), glassMat);
      pane.position.y = h * 0.5;
      g.add(pane);
      const topR = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.14, 0.1), frameDarkMat);
      topR.position.y = h - 0.07;
      const botR = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.14, 0.1), frameDarkMat);
      botR.position.y = 0.07;
      const lStile = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.1), frameDarkMat);
      lStile.position.set(-panelW * 0.5 + 0.06, h * 0.5, 0);
      const rStile = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.1), frameDarkMat);
      rStile.position.set(panelW * 0.5 - 0.06, h * 0.5, 0);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.16), chromeMat);
      bar.position.set(panelW * 0.5 - 0.22, 3.2, 0);
      g.add(topR, botR, lStile, rStile, bar);
      root.add(g);
      return { g, pane, lStile, rStile, bar };
    };

    const fixed = makePanel(panelW * 0.5, -0.06);
    const slider = makePanel(width - panelW * 0.5, 0.06);

    const state = { open: false, cur: 0, target: 0 };
    const slideDist = width * 0.44;
    const toggle = () => {
      state.open = !state.open;
      state.target = state.open ? -slideDist : 0;
      showToast(`${label}: ${state.open ? 'Slid Open' : 'Closed'}`);
    };
    tourActions.set(label, {
      open: () => { if (!state.open) toggle(); },
      close: () => { if (state.open) toggle(); },
      toggle
    });
    [fixed.pane, fixed.lStile, fixed.rStile, slider.pane, slider.lStile, slider.rStile, slider.bar].forEach((m) => {
      m.userData.onInteractiveClick = toggle;
      interactiveHitMeshes.push(m);
    });
    doorObstacles.push({
      label,
      cx: (x0 + x1) * 0.5,
      cz: (z0 + z1) * 0.5,
      isSliding: true,
      ox: x0,
      oz: z0,
      angle: baseAngle,
      getPanels: () => {
        const sx = (width - panelW * 0.5) + state.cur;
        return [
          [0, panelW, -0.11, -0.01], // Fixed half (always solid)
          [sx - panelW * 0.5, sx + panelW * 0.5, 0.01, 0.11] // Moving half (tracks live slide)
        ];
      },
      box: [
        Math.min(x0, x1) - 0.14,
        Math.max(x0, x1) + 0.14,
        Math.min(z0, z1) - 0.14,
        Math.max(z0, z1) + 0.14
      ],
      isClosed: () => Math.abs(state.cur) < slideDist * 0.55,
      toggle
    });

    animatedFixtures.push({
      update(dt) {
        state.cur += (state.target - state.cur) * (1 - Math.exp(-9 * dt));
        slider.g.position.x = (width - panelW * 0.5) + state.cur;
      }
    });
  }

  function addBypassClosetDoors(label, x, z0, z1) {
    const width = Math.abs(z1 - z0);
    const midZ = (z0 + z1) * 0.5;
    const root = new THREE.Group();
    root.position.set(x, 0, midZ);
    root.rotation.y = Math.PI * 0.5;
    interactiveGroup.add(root);

    const h = 6.75;
    const panelW = width * 0.52;
    const header = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.10, 0.24), doorLeafMat);
    header.position.set(0, h + 0.03, 0);
    root.add(header);

    const makeClosetLeaf = (lx, lz) => {
      const g = new THREE.Group();
      g.position.set(lx, 0, lz);
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(panelW, h, 0.09), doorLeafMat);
      leaf.position.y = h * 0.5;
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      const inset = new THREE.Mesh(new THREE.BoxGeometry(panelW * 0.78, h * 0.80, 0.11), doorPanelMat);
      inset.position.y = h * 0.5;
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.13), handleMat);
      pull.position.set(panelW * 0.38, 3.25, 0);
      g.add(leaf, inset, pull);
      root.add(g);
      return { g, leaf, inset, pull };
    };

    const backPanel = makeClosetLeaf(-width * 0.5 + panelW * 0.5, -0.06);
    const frontPanel = makeClosetLeaf(width * 0.5 - panelW * 0.5, 0.06);
    const state = { open: false, cur: 0, target: 0 };
    const slideDist = width * 0.44;
    const toggle = () => {
      state.open = !state.open;
      state.target = state.open ? -slideDist : 0;
      showToast(`${label}: ${state.open ? 'Open' : 'Closed'}`);
    };
    [backPanel.leaf, backPanel.inset, frontPanel.leaf, frontPanel.inset, frontPanel.pull].forEach((m) => {
      m.userData.onInteractiveClick = toggle;
      interactiveHitMeshes.push(m);
    });
    doorObstacles.push({
      label,
      cx: x,
      cz: midZ,
      isSliding: true,
      ox: x,
      oz: midZ,
      angle: Math.PI * 0.5,
      getPanels: () => {
        const sx = (width * 0.5 - panelW * 0.5) + state.cur;
        return [
          [-width * 0.5, -width * 0.5 + panelW, -0.11, -0.01], // Back closet panel (always solid)
          [sx - panelW * 0.5, sx + panelW * 0.5, 0.01, 0.11]   // Front sliding panel (tracks live slide)
        ];
      },
      box: [x - 0.14, x + 0.14, Math.min(z0, z1) - 0.14, Math.max(z0, z1) + 0.14],
      isClosed: () => Math.abs(state.cur) < slideDist * 0.55,
      toggle
    });
    animatedFixtures.push({
      update(dt) {
        state.cur += (state.target - state.cur) * (1 - Math.exp(-9 * dt));
        frontPanel.g.position.x = (width * 0.5 - panelW * 0.5) + state.cur;
      }
    });
  }

  // Hinged Doors + Floor Swing Arcs (Front Entry opens outward onto Covered Porch)
  addHingedDoor('Front Entry Door',    43.17, -5.00, 46.17, -5.00, -1, false);
  addHingedDoor('Powder Room Door',    41.31, -12.83, 41.31, -9.83,  1, false);
  addHingedDoor('Office Door',         51.00, -13.81, 54.00, -13.81, 1, true);
  addHingedDoor('Master Suite Door',   50.75, -25.50, 54.25, -25.50, 1, false);
  addHingedDoor('Master W.I.C. Door',  54.44, -22.67, 54.44, -19.67, 1, false);
  addHingedDoor('Bath #2 Door',        50.56, -21.17, 50.56, -18.50, 1, false);
  addHingedDoor('Bath #1 Door',        13.17, -17.27, 15.67, -17.27, 1, false);
  addHingedDoor('Bedroom #1 Door',     10.50, -13.81, 13.33, -13.81, 1, false);
  addHingedDoor('Pantry Door',         40.19, -28.25, 40.19, -25.75, 1, true);

  // Bedroom #2 Bypass Closet Doors
  addBypassClosetDoors('Bedroom #2 North Closet', 13.69, -4.50, -1.50);
  addBypassClosetDoors('Bedroom #2 South Closet', 13.69, -11.17, -7.17);

  // 4-Season Room & Rear Deck Sliding Glass Doors
  addSlidingDoor('4-Season Sliding Door',  18.92, -34.50, 18.92, -28.50);
  addSlidingDoor('Rear Deck Sliding Door', 20.58, -37.50, 25.92, -37.50);

  // Kitchen French-Door Fridge + Pull-Out Freezer Drawer w/ Shelves & Groceries (x=[26.50, 29.50], z=-34.73, facing +Z)
  (() => {
    const ssMat = new THREE.MeshStandardMaterial({ color: 0xc9d1da, roughness: 0.28, metalness: 0.78 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, emissive: 0xbae6fd, emissiveIntensity: 0 });
    const shelfGlassMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.65, roughness: 0.1 });
    const fridgeRoot = new THREE.Group();
    // Sit slightly forward of static model handles (z=-34.62) so no static rectangles bleed through
    fridgeRoot.position.set(28.0, 0, -34.56);
    interactiveGroup.add(fridgeRoot);

    // Upper Fridge Interior + Groceries (cleanly covers static fridge face/handles behind it)
    const backGlow = new THREE.Mesh(new THREE.BoxGeometry(2.82, 3.84, 0.06), innerMat);
    backGlow.position.set(0, 4.02, 0.0);
    fridgeRoot.add(backGlow);

    const fridgeContents = new THREE.Group();
    fridgeContents.visible = false;
    fridgeRoot.add(fridgeContents);

    const mMilk = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const mBlue = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4 });
    const mOrange = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const mGreen = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const mYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });

    // 3 Glass Shelves + Crisper Bins
    [2.78, 3.68, 4.58].forEach((sy) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.05, 0.42), shelfGlassMat);
      sh.position.set(0, sy, 0.14);
      fridgeContents.add(sh);
    });
    [-0.64, 0.64].forEach((bx, idx) => {
      const bin = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.48, 0.42), shelfGlassMat);
      bin.position.set(bx, 2.38, 0.14);
      fridgeContents.add(bin);
      // Produce inside crisper
      for (let k = 0; k < 3; k++) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), idx === 0 ? mRed : mGreen);
        fruit.position.set(bx - 0.3 + k * 0.3, 2.36, 0.18);
        fridgeContents.add(fruit);
      }
    });
    // Shelf groceries (milk, OJ, egg carton, yogurt, bottles)
    const milk = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.24), mMilk);
    milk.position.set(-0.92, 3.12, 0.16);
    const milkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), mBlue);
    milkCap.position.set(-0.92, 3.46, 0.16);
    const oj = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.58, 0.24), mOrange);
    oj.position.set(-0.56, 3.10, 0.16);
    const eggs = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.28), mYellow);
    eggs.position.set(0.12, 2.90, 0.16);
    const soda1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 10), mGreen);
    soda1.position.set(0.75, 3.04, 0.16);
    const soda2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.48, 10), mRed);
    soda2.position.set(0.98, 3.04, 0.16);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.20, 12), mBlue);
    bowl.position.set(-0.55, 3.81, 0.16);
    const box1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 0.26), mRed);
    box1.position.set(0.25, 3.88, 0.16);
    const jar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 10), mOrange);
    jar1.position.set(0.86, 3.88, 0.16);
    const topTub = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 0.28), mMilk);
    topTub.position.set(-0.35, 4.74, 0.16);
    const topGreen = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.26), mGreen);
    topGreen.position.set(0.50, 4.77, 0.16);
    fridgeContents.add(milk, milkCap, oj, eggs, soda1, soda2, bowl, box1, jar1, topTub, topGreen);

    // Left & Right French Doors (with interior door bins hidden while closed so they never clip)
    const leftPivot = new THREE.Group();
    leftPivot.position.set(-1.40, 0, 0.10);
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 3.82, 0.10), ssMat);
    leftDoor.position.set(0.69, 4.02, 0);
    const leftHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 10), chromeMat);
    leftHdl.position.set(1.22, 3.98, 0.11);
    const leftDoorInner = new THREE.Group();
    leftDoorInner.visible = false;
    const leftBin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.18), shelfGlassMat);
    leftBin.position.set(0.69, 3.35, -0.14);
    const leftCondiment = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 8), mYellow);
    leftCondiment.position.set(0.55, 3.55, -0.14);
    leftDoorInner.add(leftBin, leftCondiment);
    leftPivot.add(leftDoor, leftHdl, leftDoorInner);
    fridgeRoot.add(leftPivot);

    const rightPivot = new THREE.Group();
    rightPivot.position.set(1.40, 0, 0.10);
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 3.82, 0.10), ssMat);
    rightDoor.position.set(-0.69, 4.02, 0);
    const rightHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 10), chromeMat);
    rightHdl.position.set(-1.22, 3.98, 0.11);
    const rightDoorInner = new THREE.Group();
    rightDoorInner.visible = false;
    const rightBin = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.22, 0.18), shelfGlassMat);
    rightBin.position.set(-0.69, 3.35, -0.14);
    const rightCondiment = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8), mRed);
    rightCondiment.position.set(-0.55, 3.56, -0.14);
    rightDoorInner.add(rightBin, rightCondiment);
    rightPivot.add(rightDoor, rightHdl, rightDoorInner);
    fridgeRoot.add(rightPivot);

    const state = { open: false, cur: 0, target: 0 };
    const toggle = () => {
      state.open = !state.open;
      state.target = state.open ? 1.42 : 0;
      innerMat.emissiveIntensity = state.open ? 0.9 : 0;
      showToast(`Refrigerator: ${state.open ? 'Open (Groceries)' : 'Closed'}`);
    };
    tourActions.set('Fridge', {
      open: () => { if (!state.open) toggle(); },
      close: () => { if (state.open) toggle(); },
      toggle
    });
    [leftDoor, leftHdl, rightDoor, rightHdl, backGlow].forEach((m) => {
      m.userData.onInteractiveClick = toggle;
      interactiveHitMeshes.push(m);
    });

    // Bottom Pull-Out Freezer Drawer (y=[0.12, 1.98]) w/ Frozen Groceries & Ice Bin
    const freezerGroup = new THREE.Group();
    freezerGroup.position.set(0, 0, 0.10);
    fridgeRoot.add(freezerGroup);

    const freezerFace = new THREE.Mesh(new THREE.BoxGeometry(2.80, 1.84, 0.10), ssMat);
    freezerFace.position.set(0, 1.05, 0);
    const freezerHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 10), chromeMat);
    freezerHdl.rotation.z = Math.PI * 0.5;
    freezerHdl.position.set(0, 1.72, 0.11);
    freezerGroup.add(freezerFace, freezerHdl);

    const freezerContents = new THREE.Group();
    freezerContents.visible = false;
    freezerGroup.add(freezerContents);

    const frostMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 0.35, roughness: 0.4 });
    const freezerBasket = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.95, 1.45), frostMat);
    freezerBasket.position.set(0, 0.95, -0.78);
    const iceBin = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.85), shelfGlassMat);
    iceBin.position.set(-0.85, 1.52, -0.68);
    const iceCream = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.36, 12), mBlue);
    iceCream.position.set(0.05, 1.55, -0.58);
    const frozenBox1 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.52), mOrange);
    frozenBox1.position.set(0.82, 1.52, -0.55);
    const frozenBox2 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.22, 0.48), mGreen);
    frozenBox2.position.set(0.75, 1.52, -1.12);
    freezerContents.add(freezerBasket, iceBin, iceCream, frozenBox1, frozenBox2);

    const fState = { open: false, cur: 0, target: 0 };
    const toggleFreezer = () => {
      fState.open = !fState.open;
      fState.target = fState.open ? 1.45 : 0;
      showToast(`Freezer Drawer: ${fState.open ? 'Open' : 'Closed'}`);
    };
    tourActions.set('Freezer', {
      open: () => { if (!fState.open) toggleFreezer(); },
      close: () => { if (fState.open) toggleFreezer(); },
      toggle: toggleFreezer
    });
    [freezerFace, freezerHdl, freezerBasket].forEach((m) => {
      m.userData.onInteractiveClick = toggleFreezer;
      interactiveHitMeshes.push(m);
    });

    animatedFixtures.push({
      update(dt) {
        state.cur += (state.target - state.cur) * (1 - Math.exp(-9 * dt));
        leftPivot.rotation.y = -state.cur;
        rightPivot.rotation.y = state.cur;
        fridgeContents.visible = state.cur > 0.35;
        leftDoorInner.visible = state.cur > 0.25;
        rightDoorInner.visible = state.cur > 0.25;

        fState.cur += (fState.target - fState.cur) * (1 - Math.exp(-9 * dt));
        freezerGroup.position.z = 0.10 + fState.cur;
        freezerContents.visible = fState.cur > 0.20;
      }
    });
  })();

  // Clickable Kitchen & Pantry Single/Double Cabinets + Sliding Drawers (exact handle-matched layout)
  (() => {
    const cabDoorMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.55 });
    const cabInsetMat = new THREE.MeshStandardMaterial({ color: 0xe7e5df, roughness: 0.65 });
    const cabInnerMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.7 });
    const dishMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const cRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const cBlue = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45 });
    const cAmber = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    const cGreen = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 });

    function populateShelfContents(contents, w, h, modeType) {
      // Solid 5-sided opaque wooden cabinet interior box (never see-through, sits cleanly behind door)
      const depth = 0.24;
      const t = 0.04;
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, h - 0.04, t), cabInnerMat);
      back.position.set(0, 0, 0.04);
      const leftSide = new THREE.Mesh(new THREE.BoxGeometry(t, h - 0.04, depth), cabInnerMat);
      leftSide.position.set(-w * 0.5 + t * 0.5 + 0.02, 0, 0.04 + depth * 0.5);
      const rightSide = new THREE.Mesh(new THREE.BoxGeometry(t, h - 0.04, depth), cabInnerMat);
      rightSide.position.set(w * 0.5 - t * 0.5 - 0.02, 0, 0.04 + depth * 0.5);
      const topPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, t, depth), cabInnerMat);
      topPanel.position.set(0, h * 0.5 - t * 0.5 - 0.02, 0.04 + depth * 0.5);
      const botPanel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, t, depth), cabInnerMat);
      botPanel.position.set(0, -h * 0.5 + t * 0.5 + 0.02, 0.04 + depth * 0.5);
      const midShelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.045, depth - 0.04), cabInnerMat);
      midShelf.position.set(0, -0.05, 0.04 + depth * 0.5);
      contents.add(back, leftSide, rightSide, topPanel, botPanel, midShelf);

      if (modeType === 'dishes') {
        for (let s = 0; s < 3; s++) {
          const plate = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(0.22, w * 0.17), Math.min(0.20, w * 0.15), 0.04, 14), dishMat);
          plate.position.set(-w * 0.18, 0.01 + s * 0.05, 0.15);
          contents.add(plate);
        }
        [cBlue, cRed].forEach((m, i) => {
          const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.20, 10), m);
          mug.position.set(w * 0.16 + i * 0.18, 0.08, 0.15);
          contents.add(mug);
        });
      } else {
        const cereal = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.24, w * 0.18), Math.min(0.48, h * 0.30), 0.12), cAmber);
        cereal.position.set(-w * 0.20, 0.21, 0.15);
        const pasta = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.20, w * 0.16), Math.min(0.40, h * 0.25), 0.12), cRed);
        pasta.position.set(0.04, 0.17, 0.15);
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, Math.min(0.32, h * 0.19), 10), cGreen);
        jar.position.set(w * 0.22, 0.13, 0.15);
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 10), cBlue);
        can.position.set(-w * 0.12, -h * 0.26, 0.15);
        contents.add(cereal, pasta, jar, can);
      }
      return back;
    }

    function addSingleCabinet(label, cx, cy, cz, w, h, yaw = 0, hingeSide = -1, modeType = 'groceries') {
      const root = new THREE.Group();
      root.position.set(cx, cy, cz);
      root.rotation.y = yaw;
      interactiveGroup.add(root);

      const contents = new THREE.Group();
      contents.visible = false;
      root.add(contents);
      const back = populateShelfContents(contents, w, h, modeType);

      const cabHit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), new THREE.MeshBasicMaterial({ visible: false }));
      cabHit.position.set(0, 0, 0.12);
      root.add(cabHit);

      // Pivot positioned cleanly in front of cabinet box (z=0.31) so swinging door never glitches/Z-fights with cabinet interior
      const piv = new THREE.Group();
      piv.position.set(hingeSide * w * 0.5, 0, 0.31);
      piv.visible = false;
      const door = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), cabDoorMat);
      door.position.set(-hingeSide * w * 0.5, 0, 0);
      const inset = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, h * 0.78, 0.018), cabInsetMat);
      inset.position.set(-hingeSide * w * 0.5, 0, 0.036);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), chromeMat);
      knob.position.set(-hingeSide * (w - 0.16), cy > 3.5 ? -h * 0.30 : h * 0.28, 0.065);
      piv.add(door, inset, knob);
      root.add(piv);

      const st = { open: false, cur: 0, target: 0 };
      const toggle = () => {
        st.open = !st.open;
        st.target = st.open ? 1.42 : 0;
        showToast(`${label}: ${st.open ? 'Open' : 'Closed'}`);
      };
      [cabHit, door, inset, knob, back].forEach((m) => {
        m.userData.onInteractiveClick = toggle;
        interactiveHitMeshes.push(m);
      });
      animatedFixtures.push({
        update(dt) {
          st.cur += (st.target - st.cur) * (1 - Math.exp(-10 * dt));
          piv.rotation.y = hingeSide * st.cur;
          piv.visible = st.cur > 0.06;
          contents.visible = st.cur > 0.18;
        }
      });
    }

    function addDoubleCabinet(label, cx, cy, cz, w, h, yaw = 0, modeType = 'dishes') {
      const root = new THREE.Group();
      root.position.set(cx, cy, cz);
      root.rotation.y = yaw;
      interactiveGroup.add(root);

      const contents = new THREE.Group();
      contents.visible = false;
      root.add(contents);
      const back = populateShelfContents(contents, w, h, modeType);

      const cabHit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.18), new THREE.MeshBasicMaterial({ visible: false }));
      cabHit.position.set(0, 0, 0.12);
      root.add(cabHit);

      const dw = w * 0.49;
      const makeDoor = (sideSign) => {
        const piv = new THREE.Group();
        piv.position.set(sideSign * w * 0.5, 0, 0.31);
        piv.visible = false;
        const door = new THREE.Mesh(new THREE.BoxGeometry(dw, h, 0.06), cabDoorMat);
        door.position.set(-sideSign * dw * 0.5, 0, 0);
        const inset = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.74, h * 0.78, 0.018), cabInsetMat);
        inset.position.set(-sideSign * dw * 0.5, 0, 0.036);
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), chromeMat);
        knob.position.set(-sideSign * (dw - 0.14), cy > 3.5 ? -h * 0.30 : h * 0.28, 0.065);
        piv.add(door, inset, knob);
        root.add(piv);
        return { piv, door, inset, knob };
      };
      const lD = makeDoor(-1), rD = makeDoor(1);
      const st = { open: false, cur: 0, target: 0 };
      const toggle = () => {
        st.open = !st.open;
        st.target = st.open ? 1.42 : 0;
        showToast(`${label}: ${st.open ? 'Open' : 'Closed'}`);
      };
      [cabHit, lD.door, lD.inset, lD.knob, rD.door, rD.inset, rD.knob, back].forEach((m) => {
        m.userData.onInteractiveClick = toggle;
        interactiveHitMeshes.push(m);
      });
      animatedFixtures.push({
        update(dt) {
          st.cur += (st.target - st.cur) * (1 - Math.exp(-10 * dt));
          lD.piv.rotation.y = -st.cur;
          rD.piv.rotation.y = st.cur;
          const showOpen = st.cur > 0.06;
          lD.piv.visible = showOpen;
          rD.piv.visible = showOpen;
          contents.visible = st.cur > 0.18;
        }
      });
    }

    function addSlidingDrawer(label, cx, cy, cz, w, h, yaw = 0) {
      const root = new THREE.Group();
      root.position.set(cx, cy, cz);
      root.rotation.y = yaw;
      interactiveGroup.add(root);

      const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(0, 0, 0.04);
      root.add(hit);

      const drawerGroup = new THREE.Group();
      drawerGroup.visible = false;
      root.add(drawerGroup);

      const face = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), cabDoorMat);
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.07), chromeMat);
      hdl.position.set(0, 0, 0.06);
      const box = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, h * 0.72, 1.05), cabInnerMat);
      box.position.set(0, -h * 0.08, -0.56);
      // Utensils / spice jars inside drawer
      const item1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.65), cAmber);
      item1.position.set(-w * 0.22, 0.04, -0.48);
      const item2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.65), cBlue);
      item2.position.set(0.05, 0.04, -0.48);
      const item3 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.55), cRed);
      item3.position.set(w * 0.25, 0.04, -0.48);
      drawerGroup.add(face, hdl, box, item1, item2, item3);

      const st = { open: false, cur: 0, target: 0 };
      const toggle = () => {
        st.open = !st.open;
        st.target = st.open ? 1.05 : 0;
        showToast(`${label}: ${st.open ? 'Pulled Open' : 'Closed'}`);
      };
      [hit, face, hdl, box].forEach((m) => {
        m.userData.onInteractiveClick = toggle;
        interactiveHitMeshes.push(m);
      });
      animatedFixtures.push({
        update(dt) {
          st.cur += (st.target - st.cur) * (1 - Math.exp(-10 * dt));
          drawerGroup.position.z = st.cur;
          drawerGroup.visible = st.cur > 0.04;
        }
      });
    }

    // Kitchen North Wall (z=-35.18, facing +Z, yaw=0)
    addSlidingDrawer('North Drawer L',       30.62, 2.46, -35.18, 1.85, 0.62, 0);
    addSingleCabinet('North Base Cabinet L', 30.62, 1.16, -35.18, 1.85, 1.56, 0,  1, 'groceries');
    addSingleCabinet('Sink Base Cabinet L',  32.50, 1.16, -35.18, 1.50, 1.56, 0,  1, 'groceries');
    addSingleCabinet('Sink Base Cabinet R',  34.10, 1.16, -35.18, 1.50, 1.56, 0,  1, 'groceries');
    addSlidingDrawer('North Drawer R1',      35.73, 2.46, -35.18, 1.35, 0.62, 0);
    addSingleCabinet('North Base Cabinet R1',35.73, 1.16, -35.18, 1.35, 1.56, 0,  1, 'dishes');
    addSlidingDrawer('North Drawer R2',      37.23, 2.46, -35.18, 1.30, 0.62, 0);
    addSingleCabinet('North Base Cabinet R2',37.23, 1.16, -35.18, 1.30, 1.56, 0,  1, 'groceries');
    addSingleCabinet('North Upper Cabinet',  37.23, 5.95, -36.18, 1.45, 2.75, 0, -1, 'dishes');

    // Kitchen East Wall around Range (x=37.94, facing -X, yaw=-Math.PI/2)
    addSlidingDrawer('East Drawer S',        37.94, 2.46, -28.81, 1.15, 0.62, -Math.PI * 0.5);
    addSingleCabinet('East Base Cabinet S',  37.94, 1.16, -28.81, 1.15, 1.56, -Math.PI * 0.5, -1, 'groceries');
    addSlidingDrawer('East Drawer N1',       37.94, 2.46, -32.87, 1.20, 0.62, -Math.PI * 0.5);
    addSingleCabinet('East Base Cabinet N1', 37.94, 1.16, -32.87, 1.20, 1.56, -Math.PI * 0.5, -1, 'dishes');
    addSlidingDrawer('East Drawer N2',       37.94, 2.46, -34.41, 1.20, 0.62, -Math.PI * 0.5);
    addSingleCabinet('East Base Cabinet N2', 37.94, 1.16, -34.41, 1.20, 1.56, -Math.PI * 0.5, -1, 'groceries');
    addDoubleCabinet('East Upper Cabinet',   38.94, 5.95, -34.90, 2.50, 2.75, -Math.PI * 0.5, 'dishes');

    // Kitchen Island (z=-31.70, facing -Z, yaw=Math.PI)
    addSlidingDrawer('Island Drawer W',      28.25, 2.46, -31.70, 2.05, 0.62, Math.PI);
    addSingleCabinet('Island Cabinet W',     28.25, 1.16, -31.70, 2.05, 1.56, Math.PI,  1, 'dishes');
    addSlidingDrawer('Island Drawer Mid',    30.50, 2.46, -31.70, 2.05, 0.62, Math.PI);
    addSingleCabinet('Island Cabinet Mid',   30.50, 1.16, -31.70, 2.05, 1.56, Math.PI,  1, 'groceries');
    addSlidingDrawer('Island Drawer E',      32.75, 2.46, -31.70, 2.05, 0.62, Math.PI);
    addSingleCabinet('Island Cabinet E',     32.75, 1.16, -31.70, 2.05, 1.56, Math.PI,  1, 'dishes');

    // Pantry Drawers & Base Doors (x=43.60, facing -X, yaw=-Math.PI/2)
    [-29.48, -31.69, -33.90, -36.11].forEach((pz, idx) => {
      addSlidingDrawer(`Pantry Drawer #${idx + 1}`, 43.60, 2.46, pz, 2.00, 0.62, -Math.PI * 0.5);
      addSingleCabinet(`Pantry Cabinet #${idx + 1}`, 43.60, 1.16, pz, 2.00, 1.56, -Math.PI * 0.5, -1, 'groceries');
    });
  })();

  // Kitchen Range: Openable Oven Door + Operational Stove Burners w/ Flame
  (() => {
    const ovenInnerMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, emissive: 0xff9233, emissiveIntensity: 0 });
    const ovenFrameMat = new THREE.MeshStandardMaterial({ color: 0x383e47, roughness: 0.35, metalness: 0.65 });
    const ovenRoot = new THREE.Group();
    ovenRoot.position.set(37.80, 0, -30.75);
    interactiveGroup.add(ovenRoot);

    const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.48, 2.05), ovenInnerMat);
    cavity.position.set(0.02, 1.24, 0);
    ovenRoot.add(cavity);

    const ovenPivot = new THREE.Group();
    ovenPivot.position.set(-0.04, 0.48, 0);
    const ovenDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.54, 2.16), ovenFrameMat);
    ovenDoor.position.set(0, 0.77, 0);
    const ovenGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.90, 1.55), glassMat);
    ovenGlass.position.set(0, 0.80, 0);
    const ovenHdl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 10), chromeMat);
    ovenHdl.rotation.x = Math.PI * 0.5;
    ovenHdl.position.set(-0.1, 1.44, 0);
    ovenPivot.add(ovenDoor, ovenGlass, ovenHdl);
    ovenRoot.add(ovenPivot);

    const ovenHit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.58, 2.20), new THREE.MeshBasicMaterial({ visible: false }));
    ovenHit.position.set(-0.02, 1.24, 0);
    ovenRoot.add(ovenHit);
    cavity.visible = false;
    ovenPivot.visible = false;

    const ovenState = { open: false, cur: 0, target: 0 };
    const toggleOven = () => {
      ovenState.open = !ovenState.open;
      ovenState.target = ovenState.open ? 1.38 : 0;
      ovenInnerMat.emissiveIntensity = ovenState.open ? 0.9 : 0;
      showToast(`Oven Door: ${ovenState.open ? 'Open' : 'Closed'}`);
    };
    [ovenHit, ovenDoor, ovenGlass, ovenHdl, cavity].forEach((m) => {
      m.userData.onInteractiveClick = toggleOven;
      interactiveHitMeshes.push(m);
    });
    tourActions.set('Oven', {
      open: () => { if (!ovenState.open) toggleOven(); },
      close: () => { if (ovenState.open) toggleOven(); },
      toggle: toggleOven
    });
    animatedFixtures.push({
      update(dt) {
        ovenState.cur += (ovenState.target - ovenState.cur) * (1 - Math.exp(-9 * dt));
        ovenPivot.rotation.z = ovenState.cur;
        ovenPivot.visible = ovenState.cur > 0.04;
        cavity.visible = ovenState.cur > 0.08;
      }
    });

    // Operational Stove Burners + Animated Gas Flames (at Kitchen_Range_Cooktop)
    const stoveRoot = new THREE.Group();
    stoveRoot.position.set(38.96, 3.04, -30.75);
    interactiveGroup.add(stoveRoot);

    const grateMat = new THREE.MeshStandardMaterial({ color: 0x1f242b, roughness: 0.7, metalness: 0.4 });
    const flameBlueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
    const flameTipMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 });
    const burnerHit = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 2.5), new THREE.MeshBasicMaterial({ visible: false }));
    stoveRoot.add(burnerHit);

    const flameMeshes = [];
    [[-0.45, -0.55], [0.45, -0.55], [-0.45, 0.55], [0.45, 0.55]].forEach(([bx, bz]) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 8, 18), grateMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(bx, 0.03, bz);
      stoveRoot.add(ring);

      const fGroup = new THREE.Group();
      fGroup.position.set(bx, 0.04, bz);
      fGroup.visible = false;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), flameBlueMat);
        cone.position.set(Math.cos(ang) * 0.16, 0.06, Math.sin(ang) * 0.16);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 6), flameTipMat);
        tip.position.set(Math.cos(ang) * 0.16, 0.12, Math.sin(ang) * 0.16);
        fGroup.add(cone, tip);
      }
      stoveRoot.add(fGroup);
      flameMeshes.push(fGroup);
    });

    let stoveOn = false;
    const toggleStove = () => {
      stoveOn = !stoveOn;
      flameMeshes.forEach((fg) => { fg.visible = stoveOn; });
      showToast(`Stove Burners: ${stoveOn ? 'ON' : 'OFF'}`);
    };
    burnerHit.userData.onInteractiveClick = toggleStove;
    interactiveHitMeshes.push(burnerHit);
    tourActions.set('Stove', {
      on: () => { if (!stoveOn) toggleStove(); },
      off: () => { if (stoveOn) toggleStove(); },
      toggle: toggleStove
    });
    animatedFixtures.push({
      update(dt, elapsed) {
        if (!stoveOn) return;
        flameMeshes.forEach((fg, idx) => {
          const s = 0.92 + Math.sin(elapsed * 18 + idx * 1.7) * 0.14;
          fg.scale.set(1, s, 1);
        });
      }
    });
  })();

  // Realistic Bathroom Fixtures (Porcelain Toilets w/ Torus Potty Seat + Lid, Vanity Sinks, Shower/Tubs)
  const porcMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.06 });
  const bowlShadowMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 });
  const basinDarkMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.12, metalness: 0.15 });

  function addRealisticToilet(label, cx, cz, yaw = 0) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;
    interactiveGroup.add(g);

    // Pedestal + sculpted oval bowl rim (sits cleanly above any 1.33ft placeholder block)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.05, 18), porcMat);
    base.position.set(0, 0.525, 0.18);
    const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.40, 0.44, 20), porcMat);
    bowlOuter.scale.set(0.86, 1, 1.14);
    bowlOuter.position.set(0, 1.22, 0.22);
    const bowlWell = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.28, 0.12, 18), bowlShadowMat);
    bowlWell.scale.set(0.82, 1, 1.08);
    bowlWell.position.set(0, 1.40, 0.24);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.05, 16), basinDarkMat);
    water.scale.set(0.80, 1, 1.04);
    water.position.set(0, 1.44, 0.24);

    // Separate open-ring oval potty seat (Torus)
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.075, 12, 24), porcMat);
    seat.rotation.x = Math.PI * 0.5;
    seat.scale.set(0.84, 1.12, 0.65);
    seat.position.set(0, 1.48, 0.22);

    // Rear porcelain tank + beveled lid + chrome flush lever
    const tank = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.28, 0.56), porcMat);
    tank.position.set(0, 1.98, -0.46);
    const tankLid = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.09, 0.62), porcMat);
    tankLid.position.set(0, 2.66, -0.46);
    const flush = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), chromeMat);
    flush.position.set(-0.48, 2.42, -0.16);

    // Clickable hinged toilet lid (lifts up to reveal oval potty seat & water)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.54, -0.22);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20), porcMat);
    lid.scale.set(0.86, 1, 1.14);
    lid.position.set(0, 0.03, 0.44);
    lidPivot.add(lid);
    g.add(base, bowlOuter, bowlWell, water, seat, tank, tankLid, flush, lidPivot);

    const st = { open: false, cur: 0, target: 0 };
    const toggle = () => {
      st.open = !st.open;
      st.target = st.open ? -1.48 : 0;
      showToast(`${label} Lid: ${st.open ? 'Open' : 'Closed'}`);
    };
    [lid, seat, bowlOuter, tank].forEach((m) => {
      m.userData.onInteractiveClick = toggle;
      interactiveHitMeshes.push(m);
    });
    tourActions.set(label, {
      open: () => { if (!st.open) toggle(); },
      close: () => { if (st.open) toggle(); },
      toggle
    });
    animatedFixtures.push({
      update(dt) {
        st.cur += (st.target - st.cur) * (1 - Math.exp(-10 * dt));
        lidPivot.rotation.x = st.cur;
      }
    });
  }

  // Office Built-In Bookcase / Closet Detailing (replaces plain block at x=[50.75, 51.75], z=[-12.33, -5.25])
  (() => {
    const woodShelfMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.65 });
    const recessBackMat = new THREE.MeshStandardMaterial({ color: 0xc8bfae, roughness: 0.78 });
    const bookColors = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x6366f1, 0xec4899].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })
    );
    const obRoot = new THREE.Group();
    obRoot.position.set(51.77, 0, -8.10); // shortened east face of Office built-in (z=[-10.85..-5.35], clear of Office Door)
    interactiveGroup.add(obRoot);

    const spanZ = 5.50;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.03, 6.75, spanZ), recessBackMat);
    back.position.set(0.01, 3.45, 0);
    obRoot.add(back);

    // Vertical frame stiles
    [-2.72, -0.90, 0.90, 2.72].forEach((zv) => {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.14, 6.85, 0.12), woodShelfMat);
      stile.position.set(0.06, 3.45, zv);
      obRoot.add(stile);
    });

    // 5 Shelf tiers + books + storage baskets
    [0.20, 1.55, 2.85, 4.15, 5.45, 6.75].forEach((sy, sIdx) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, spanZ), woodShelfMat);
      shelf.position.set(0.06, sy, 0);
      obRoot.add(shelf);
      if (sIdx < 5 && sIdx > 0) {
        for (let b = 0; b < 5; b++) {
          const bh = 0.55 + ((sIdx * 3 + b) % 4) * 0.10;
          const book = new THREE.Mesh(new THREE.BoxGeometry(0.12, bh, 0.16), bookColors[(sIdx + b) % bookColors.length]);
          book.position.set(0.07, sy + 0.04 + bh * 0.5, -2.25 + b * 0.30 + (sIdx % 2) * 1.85);
          obRoot.add(book);
        }
      }
    });
  })();

  function addRealisticVanitySink(cx, cz, yaw = 0, width = 2.4, depth = 1.83) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;
    interactiveGroup.add(g);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 10, 20), porcMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.2, 0.85, 1);
    rim.position.set(0, 2.70, 0.05);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.36, 0.08, 18), basinDarkMat);
    basin.scale.set(1.15, 1, 0.82);
    basin.position.set(0, 2.66, 0.05);
    const spoutPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.45, 10), chromeMat);
    spoutPost.position.set(0, 2.90, -0.38);
    const spoutArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 10), chromeMat);
    spoutArm.rotation.x = Math.PI * 0.42;
    spoutArm.position.set(0, 3.08, -0.24);
    const mirW = Math.min(width * 0.82, 2.8);
    const mirH = 2.2;
    const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(mirW + 0.12, mirH + 0.12, 0.05), frameDarkMat);
    mirrorFrame.position.set(0, 4.6, -depth * 0.5 + 0.04);
    const mirror = createRealMirror(mirW, mirH, 0xd8eaf6);
    mirror.position.set(0, 4.6, -depth * 0.5 + 0.072);

    // Vanity cabinet front shaker doors, faux drawer apron & chrome pulls
    const fz = depth * 0.5 + 0.015;
    const doorInsetMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.55 });
    const doorCols = width >= 2.2 ? 2 : 1;
    const colW = (width - 0.24) / doorCols;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(width - 0.16, 0.44, 0.03), doorInsetMat);
    apron.position.set(0, 2.34, fz);
    g.add(apron);
    for (let i = 0; i < doorCols; i++) {
      const dx = (i - (doorCols - 1) * 0.5) * colW;
      const door = new THREE.Mesh(new THREE.BoxGeometry(colW - 0.08, 1.66, 0.03), doorInsetMat);
      door.position.set(dx, 1.22, fz);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.05), chromeMat);
      pull.position.set(dx + (doorCols > 1 ? (i === 0 ? colW * 0.32 : -colW * 0.32) : colW * 0.32), 1.75, fz + 0.03);
      g.add(door, pull);
    }

    g.add(rim, basin, spoutPost, spoutArm, mirrorFrame, mirror);
  }

  function addRealisticShowerTub(cx, cz, len, wid, yaw = 0, isTub = true) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;
    interactiveGroup.add(g);

    const rimH = isTub ? 1.52 : 0.20;
    const deckRimMat = porcMat;
    const fRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.18), deckRimMat);
    fRail.position.set(0, rimH, wid * 0.5 - 0.09);
    const bRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.18), deckRimMat);
    bRail.position.set(0, rimH, -wid * 0.5 + 0.09);
    const lRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, wid), deckRimMat);
    lRail.position.set(-len * 0.5 + 0.09, rimH, 0);
    const rRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, wid), deckRimMat);
    rRail.position.set(len * 0.5 - 0.09, rimH, 0);

    const basin = new THREE.Mesh(new THREE.BoxGeometry(len - 0.35, 0.06, wid - 0.35), basinDarkMat);
    basin.position.set(0, isTub ? 1.48 : 0.14, 0);
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), chromeMat);
    drain.position.set(-len * 0.35, isTub ? 1.49 : 0.15, 0);
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.8, 8), chromeMat);
    riser.position.set(-len * 0.45, 4.0, 0);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 12), chromeMat);
    head.rotation.z = -Math.PI * 0.25;
    head.position.set(-len * 0.45 + 0.22, 6.2, 0);
    const glassScreen = new THREE.Mesh(new THREE.BoxGeometry(len * 0.55, 5.2, 0.05), glassMat);
    glassScreen.position.set(-len * 0.18, 4.1, wid * 0.48);
    g.add(fRail, bRail, lRail, rRail, basin, drain, riser, head, glassScreen);
  }

  // Powder Rm (Toilet + Vanity)
  addRealisticToilet('Powder Rm Toilet', 39.67, -12.46, 0);
  addRealisticVanitySink(39.67, -6.08, Math.PI, 1.83, 1.67);
  // Bath #1 (Toilet against west wall facing +X clear of Vanity + Tub/Shower)
  addRealisticToilet('Bath #1 Toilet', 13.65, -24.22, Math.PI * 0.5);
  addRealisticVanitySink(13.58, -21.90, Math.PI * 0.5, 2.67, 1.83);
  addRealisticShowerTub(18.17, -22.58, 5.10, 2.45, Math.PI * 0.5, true);
  // Bath #2 (Toilet + Vanity + Walk-in Shower)
  addRealisticToilet('Bath #2 Toilet', 48.67, -18.70, Math.PI);
  addRealisticVanitySink(48.58, -24.33, 0, 3.50, 1.83);
  addRealisticShowerTub(42.33, -20.08, 4.90, 2.90, Math.PI * 0.5, false);

  // ==================== Pantry Realism (Stocked Butler's Pantry, Backsplash & Under-Shelf LED) ====================
  (() => {
    const pGrp = new THREE.Group();
    pGrp.name = 'Pantry_Realism';
    interactiveGroup.add(pGrp);

    const mGlass = new THREE.MeshStandardMaterial({ color: 0xe6f4ff, transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.15 });
    const mBamboo = new THREE.MeshStandardMaterial({ color: 0xc99c62, roughness: 0.58 });
    const mWicker = new THREE.MeshStandardMaterial({ color: 0xb68b58, roughness: 0.88 });
    const mWickerDark = new THREE.MeshStandardMaterial({ color: 0x8a643b, roughness: 0.90 });
    const mCanvas = new THREE.MeshStandardMaterial({ color: 0xebe4d6, roughness: 0.85 });
    const mLeather = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.65 });
    const mSteel = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.24, metalness: 0.82 });
    const mMatteBlk = new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.45, metalness: 0.25 });
    const mCeramic = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.22, metalness: 0.05 });
    const mCrimson = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.28, metalness: 0.22 });
    const mCobalt = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.18 });
    const mSage = new THREE.MeshStandardMaterial({ color: 0x6b8e78, roughness: 0.45 });
    const mWalnut = new THREE.MeshStandardMaterial({ color: 0x6e4a2e, roughness: 0.52 });
    const mAmberGlass = new THREE.MeshStandardMaterial({ color: 0xb45309, transparent: true, opacity: 0.72, roughness: 0.12 });
    const mGold = new THREE.MeshStandardMaterial({ color: 0xd4a954, roughness: 0.28, metalness: 0.85 });

    const addBox = (w, h, d, mat, x, y, z, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      pGrp.add(m);
      return m;
    };
    const addCyl = (rt, rb, h, mat, x, y, z, segs = 14) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      pGrp.add(m);
      return m;
    };

    // Helper: clear glass canister with inner dry goods + bamboo lid
    const addGlassCanister = (x, yBase, z, r, h, fillHex) => {
      const fillH = h * 0.72;
      addCyl(r * 0.84, r * 0.84, fillH, new THREE.MeshStandardMaterial({ color: fillHex, roughness: 0.82 }), x, yBase + fillH * 0.5 + 0.02, z, 12);
      addCyl(r, r, h, mGlass, x, yBase + h * 0.5, z, 14);
      addCyl(r * 1.03, r * 1.03, 0.06, mBamboo, x, yBase + h + 0.03, z, 14);
    };

    // Helper: woven storage basket with front label / leather pull
    const addWovenBasket = (x, yBase, z, dx, dy, dz, faceXSign, useCanvas = false) => {
      const bodyMat = useCanvas ? mCanvas : mWicker;
      addBox(dx, dy, dz, bodyMat, x, yBase + dy * 0.5, z);
      addBox(dx + 0.02, 0.05, dz + 0.02, useCanvas ? mWicker : mWickerDark, x, yBase + dy - 0.025, z);
      const fx = x + faceXSign * (dx * 0.5 + 0.015);
      addBox(0.02, 0.14, Math.min(0.45, dz * 0.45), useCanvas ? mLeather : mCeramic, fx, yBase + dy * 0.62, z);
    };

    // Helper: cast-iron Dutch oven with side handles & brass lid knob
    const addDutchOven = (x, yBase, z, r, h, mat) => {
      addCyl(r, r * 0.92, h, mat, x, yBase + h * 0.5, z, 16);
      addCyl(r * 1.02, r * 1.04, 0.07, mat, x, yBase + h + 0.03, z, 16);
      addCyl(0.05, 0.04, 0.06, mGold, x, yBase + h + 0.09, z, 10);
    };

    // 1. Subway-Tile Backsplash + Duplex Outlets + Warm Under-Shelf LED Strip (East Wall x=45.39)
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = 256;
    tileCanvas.height = 128;
    const tctx = tileCanvas.getContext('2d');
    tctx.fillStyle = '#f3f2ee';
    tctx.fillRect(0, 0, 256, 128);
    tctx.strokeStyle = '#d4d1c7';
    tctx.lineWidth = 3;
    for (let row = 0; row < 4; row++) {
      const y = row * 32;
      tctx.beginPath(); tctx.moveTo(0, y); tctx.lineTo(256, y); tctx.stroke();
      const off = (row % 2) * 32;
      for (let col = 0; col <= 4; col++) {
        const x = col * 64 + off;
        tctx.beginPath(); tctx.moveTo(x, y); tctx.lineTo(x, y + 32); tctx.stroke();
      }
    }
    const tileTex = new THREE.CanvasTexture(tileCanvas);
    tileTex.wrapS = THREE.RepeatWrapping;
    tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(6, 2.2);
    const backsplashMat = new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.22, metalness: 0.06 });
    const bs = new THREE.Mesh(new THREE.PlaneGeometry(8.86, 1.66), backsplashMat);
    bs.position.set(45.39, 3.83, -32.79);
    bs.rotation.y = -Math.PI * 0.5;
    pGrp.add(bs);

    // Duplex wall outlets on backsplash
    [-30.2, -33.2, -35.8].forEach((oz) => {
      addBox(0.03, 0.36, 0.24, mCeramic, 45.37, 3.55, oz);
      addBox(0.04, 0.08, 0.09, mMatteBlk, 45.35, 3.62, oz);
      addBox(0.04, 0.08, 0.09, mMatteBlk, 45.35, 3.48, oz);
    });

    // Warm under-shelf LED task bar (under East shelf 1 at y=4.65)
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xffe9be });
    addBox(0.06, 0.03, 8.2, ledMat, 44.75, 4.65, -32.79);
    const taskLight = new THREE.PointLight(0xffdca0, 0.65, 9, 1.8);
    taskLight.position.set(44.40, 4.45, -32.8);
    taskLight.castShadow = false;
    pGrp.add(taskLight);

    // 2. East Butcher-Block Countertop Appliances & Staging (y = 3.00, x ≈ 44.45)
    // 2a. Espresso / Coffee Station (z = -29.6)
    addBox(0.95, 1.12, 0.85, mSteel, 44.62, 3.56, -29.60);
    addBox(0.24, 0.68, 0.76, mMatteBlk, 44.14, 3.40, -29.60);
    addCyl(0.10, 0.10, 0.14, mSteel, 44.14, 3.74, -29.60, 12); // group head
    addBox(0.32, 0.05, 0.05, mMatteBlk, 43.92, 3.68, -29.60); // portafilter handle
    addCyl(0.14, 0.12, 0.26, mCeramic, 44.12, 3.16, -29.60, 12); // mug under spout
    addCyl(0.14, 0.12, 0.26, mSage, 44.22, 3.13, -30.22, 12); // second mug
    addGlassCanister(44.75, 3.00, -30.32, 0.18, 0.56, 0x3b2314); // coffee beans

    // 2b. Crimson Stand Mixer (z = -31.55)
    addBox(0.98, 0.12, 0.62, mCrimson, 44.48, 3.06, -31.55);
    addBox(0.36, 0.86, 0.44, mCrimson, 44.78, 3.52, -31.55);
    addBox(0.92, 0.34, 0.48, mCrimson, 44.48, 3.92, -31.55);
    addCyl(0.28, 0.22, 0.48, mSteel, 44.26, 3.36, -31.55, 16); // mixing bowl

    // 2c. Stainless Toaster Oven (z = -33.45)
    addBox(1.05, 0.82, 1.38, mSteel, 44.58, 3.41, -33.45);
    addBox(0.05, 0.58, 0.94, mMatteBlk, 44.04, 3.43, -33.60); // glass door
    addBox(0.07, 0.05, 0.84, mSteel, 44.00, 3.68, -33.60); // door handle
    [3.62, 3.42, 3.22].forEach((ky) => addCyl(0.05, 0.05, 0.05, mMatteBlk, 44.04, ky, -32.92, 10));

    // 2d. Walnut Cutting Board, Olive Oil Cruets & Ceramic Utensil Crock (z = -35.15)
    const board = addBox(0.08, 0.92, 1.25, mWalnut, 45.22, 3.46, -35.10);
    board.rotation.z = 0.14;
    addCyl(0.11, 0.12, 0.72, mAmberGlass, 44.55, 3.36, -34.78, 12); // olive oil
    addCyl(0.03, 0.04, 0.16, mGold, 44.55, 3.78, -34.78, 8);
    addCyl(0.10, 0.11, 0.58, mGlass, 44.58, 3.29, -35.06, 12); // vinegar
    addCyl(0.18, 0.16, 0.52, mCeramic, 44.52, 3.26, -35.48, 14); // utensil crock
    [-0.06, 0.0, 0.06].forEach((dz, i) => {
      const sp = addBox(0.04, 0.72, 0.05, mBamboo, 44.52 + (i - 1) * 0.03, 3.64, -35.48 + dz);
      sp.rotation.x = (i - 1) * 0.18;
    });

    // 2e. Wooden Fruit Bowl with Colorful Produce (z = -36.45)
    addCyl(0.42, 0.24, 0.24, mWalnut, 44.45, 3.12, -36.45, 16);
    const fruitColors = [0xdc2626, 0xf59e0b, 0x84cc16, 0xea580c, 0xfacc15];
    fruitColors.forEach((fc, idx) => {
      const ang = (idx * Math.PI * 2) / fruitColors.length;
      const fr = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.4 }));
      fr.position.set(44.45 + Math.cos(ang) * 0.16, 3.26 + (idx % 2) * 0.06, -36.45 + Math.sin(ang) * 0.16);
      pGrp.add(fr);
    });

    // 3. East Upper Shelves (x = 44.82, bays E1=-35.78, E2=-32.85, E3=-29.88)
    // Shelf 1 (y = 4.79): Dry-goods glass canisters + stacked porcelain dinnerware
    const eastGrains = [0xe8d5b5, 0xd4a359, 0x7c4a2d, 0xf5f0e6, 0xc27d38, 0x9ca362];
    [-36.55, -35.95, -35.35, -33.55, -32.95, -32.35].forEach((gz, idx) => {
      addGlassCanister(44.82, 4.79, gz, 0.18, 0.52 + (idx % 2) * 0.18, eastGrains[idx]);
    });
    // Stacked white plates & bowls in Bay E3 (-29.88)
    for (let p = 0; p < 5; p++) addCyl(0.38, 0.34, 0.05, mCeramic, 44.82, 4.82 + p * 0.055, -30.45, 16);
    for (let p = 0; p < 4; p++) addCyl(0.24, 0.18, 0.11, mCeramic, 44.82, 4.85 + p * 0.09, -29.45, 14);

    // Shelf 2 (y = 5.96): Woven seagrass baskets + Cobalt Dutch oven + glass pitcher
    addWovenBasket(44.82, 5.96, -35.78, 0.90, 0.62, 1.55, -1, false);
    addDutchOven(44.82, 5.96, -33.25, 0.36, 0.42, mCobalt);
    addCyl(0.22, 0.26, 0.68, mGlass, 44.82, 6.30, -32.25, 14);
    addWovenBasket(44.82, 5.96, -29.88, 0.90, 0.62, 1.55, -1, false);

    // 4. West Full-Height Shelving (x = 40.88, bays W1=-35.80, W2=-32.94, W3=-30.02)
    // Floor (y = 0.00): 3 large wicker bulk bins
    [-35.80, -32.94, -30.02].forEach((bz) => {
      addWovenBasket(40.88, 0.00, bz, 0.88, 0.88, 1.75, 1, false);
    });

    // Shelf 1 (y = 1.29): Cast-iron cookware & stockpots
    addDutchOven(40.88, 1.29, -36.20, 0.35, 0.40, mCrimson);
    addDutchOven(40.88, 1.29, -35.20, 0.32, 0.36, mCeramic);
    addCyl(0.36, 0.34, 0.56, mSteel, 40.88, 1.57, -33.35, 16);
    addCyl(0.28, 0.26, 0.42, mSteel, 40.88, 1.50, -32.45, 16);
    addWovenBasket(40.88, 1.29, -30.02, 0.84, 0.64, 1.65, 1, true);

    // Shelf 2 (y = 2.46): Canned goods & glass sauce jars
    const canPalette = [0xdc2626, 0x16a34a, 0xeab308, 0x2563eb, 0xd97706, 0x9333ea];
    for (let c = 0; c < 6; c++) {
      const cz = -36.75 + c * 0.38;
      addCyl(0.13, 0.13, 0.36, new THREE.MeshStandardMaterial({ color: canPalette[c], roughness: 0.48 }), 40.88, 2.64, cz, 12);
      addCyl(0.132, 0.132, 0.03, mSteel, 40.88, 2.83, cz, 12);
    }
    // Marinara & jam glass jars in Bay W2
    const jarFills = [0xb91c1c, 0xd97706, 0x65a30d, 0x991b1b, 0xf59e0b];
    jarFills.forEach((jf, idx) => {
      const jz = -33.90 + idx * 0.46;
      addCyl(0.13, 0.13, 0.44, new THREE.MeshStandardMaterial({ color: jf, roughness: 0.2 }), 40.88, 2.68, jz, 12);
      addCyl(0.11, 0.11, 0.06, mGold, 40.88, 2.93, jz, 12);
    });
    // Olive oil & sparkling water bottles in Bay W3
    [-30.85, -30.40, -29.95, -29.50, -29.05].forEach((bz, idx) => {
      addCyl(0.10, 0.12, 0.68, idx % 2 === 0 ? mAmberGlass : mSage, 40.88, 2.80, bz, 10);
    });

    // Shelf 3 (y = 3.62): Cereal boxes, pasta cartons & snack boxes
    const boxColors = [0xd97706, 0x1e3a8a, 0xb91c1c, 0x15803d, 0xc29b61, 0x475569, 0xbe123c, 0x0f766e];
    const boxZs = [-36.65, -36.15, -35.60, -35.05, -33.75, -33.20, -32.65, -32.10, -30.75, -30.20, -29.65, -29.10];
    boxZs.forEach((bz, idx) => {
      const bh = 0.68 + (idx % 3) * 0.14;
      const bd = 0.24 + (idx % 2) * 0.08;
      addBox(0.62, bh, bd, new THREE.MeshStandardMaterial({ color: boxColors[idx % boxColors.length], roughness: 0.62 }), 40.88, 3.62 + bh * 0.5, bz);
    });

    // Shelf 4 (y = 4.79): Glass dry-goods canisters & spice rack row
    const westGrains = [0xf5f5dc, 0xd9a05b, 0x8d5524, 0xeedc82, 0x6b4423, 0xd2b48c, 0xc87d4b, 0xfaf0e6];
    [-36.55, -35.95, -35.35, -33.65, -33.05, -32.45, -30.55, -29.95].forEach((gz, idx) => {
      addGlassCanister(40.88, 4.79, gz, 0.17, 0.50 + (idx % 3) * 0.14, westGrains[idx]);
    });

    // Shelf 5 (y = 5.96): Labeled canvas bins + paper towel rolls
    addWovenBasket(40.88, 5.96, -35.80, 0.84, 0.64, 1.75, 1, true);
    addWovenBasket(40.88, 5.96, -32.94, 0.84, 0.64, 1.75, 1, true);
    [-30.55, -29.95, -29.35].forEach((pz) => addCyl(0.22, 0.22, 0.72, mCeramic, 40.88, 6.32, pz, 14));

    // Shelf 6 (y = 7.12): Top-shelf seasonal baskets
    [-35.80, -32.94, -30.02].forEach((bz) => {
      addWovenBasket(40.88, 7.12, bz, 0.84, 0.56, 1.65, 1, false);
    });

    // 5. Woven Pantry Floor Runner Rug (clear center walkway x=42.45)
    addBox(1.80, 0.022, 7.40, mCanvas, 42.45, 0.011, -32.80);
    addBox(1.82, 0.024, 0.14, mWickerDark, 42.45, 0.012, -36.25);
    addBox(1.82, 0.024, 0.14, mWickerDark, 42.45, 0.012, -29.35);
  })();
})();
const structWallEdgeMat = edgeMat.clone();
structWallEdgeMat.clippingPlanes = [backClipPlane];
let showEdges = true;

function isFloorOrDeckColor(c) {
  return (
    (c[0] === 196 && c[1] === 174 && c[2] === 142) ||
    (c[0] === 210 && c[1] === 195 && c[2] === 170) ||
    (c[0] === 156 && c[1] === 122 && c[2] === 86)
  );
}

const TOILET_PLACEHOLDER_BOXES = [
  { minX: 38.7, maxX: 40.6, minZ: -13.7, maxZ: -11.2, maxY: 1.38 },
  { minX: 12.5, maxX: 14.9, minZ: -24.95, maxZ: -23.35, maxY: 1.38 },
  { minX: 47.7, maxX: 49.6, minZ: -19.95, maxZ: -17.5, maxY: 1.38 }
];

function filterToiletPlaceholderTris(positions) {
  const out = [];
  for (let i = 0; i < positions.length; i += 9) {
    const cx = (positions[i] + positions[i + 3] + positions[i + 6]) / 3;
    const cy = (positions[i + 1] + positions[i + 4] + positions[i + 7]) / 3;
    const cz = (positions[i + 2] + positions[i + 5] + positions[i + 8]) / 3;
    let drop = false;
    for (let b = 0; b < TOILET_PLACEHOLDER_BOXES.length; b++) {
      const box = TOILET_PLACEHOLDER_BOXES[b];
      if (cx >= box.minX && cx <= box.maxX && cz >= box.minZ && cz <= box.maxZ && cy <= box.maxY) {
        drop = true;
        break;
      }
    }
    if (!drop) {
      for (let k = 0; k < 9; k++) out.push(positions[i + k]);
    }
  }
  return out;
}

function trimOfficeBookcasePositions(positions) {
  let modified = false;
  const out = positions.slice();
  for (let i = 0; i < out.length; i += 9) {
    const x0 = out[i], x1 = out[i + 3], x2 = out[i + 6];
    const z0 = out[i + 2], z1 = out[i + 5], z2 = out[i + 8];
    const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
    const minZ = Math.min(z0, z1, z2), maxZ = Math.max(z0, z1, z2);
    if (minX >= 50.73 && maxX <= 51.78 && minZ >= -12.36 && maxZ <= -5.23) {
      if (z0 < -10.90) { out[i + 2] = -10.90; modified = true; }
      if (z1 < -10.90) { out[i + 5] = -10.90; modified = true; }
      if (z2 < -10.90) { out[i + 8] = -10.90; modified = true; }
    }
  }
  return modified ? out : positions;
}

function addMeshAndEdges(parent, m, furnitureRoot = null, trackWallClip = false) {
  const isWhitePlaceholder = trackWallClip && m.color && m.color[0] === 248 && m.color[1] === 250 && m.color[2] === 252;
  let posArr = isWhitePlaceholder ? filterToiletPlaceholderTris(m.positions) : m.positions;
  if (trackWallClip && posArr && posArr.length > 0) {
    posArr = trimOfficeBookcasePositions(posArr);
  }
  if (!posArr || posArr.length === 0) return;

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geom.computeVertexNormals();

  const isGlass = m.opacity < 0.98;
  const clipThis = trackWallClip && !isGlass && !isFloorOrDeckColor(m.color);
  const color = new THREE.Color(m.color[0] / 255, m.color[1] / 255, m.color[2] / 255);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isGlass ? 0.12 : 0.78,
    metalness: isGlass ? 0.15 : 0.04,
    transparent: isGlass,
    opacity: m.opacity,
    side: THREE.DoubleSide,
    depthWrite: !isGlass,
    clippingPlanes: clipThis ? [backClipPlane] : null
  });

  const mesh = new THREE.Mesh(geom, mat);
  if (clipThis) structWallMeshes.push(mesh);
  mesh.castShadow = !isGlass;
  mesh.receiveShadow = true;
  if (furnitureRoot) mesh.userData.furnitureRoot = furnitureRoot;
  parent.add(mesh);

  if (!isGlass) {
    const edges = new THREE.EdgesGeometry(geom, 24);
    const line = new THREE.LineSegments(edges, clipThis ? structWallEdgeMat : edgeMat);
    line.visible = showEdges;
    parent.add(line);
    allEdgeLines.push(line);
  }
}

