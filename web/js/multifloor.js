// ==================== Multi-Floor Story Builder, Stairs & Full House Mode ====================
const FLOOR_HEIGHT = 8.5;
const multiFloorRoot = new THREE.Group();
multiFloorRoot.name = 'Multi_Floor_Root';
scene.add(multiFloorRoot);

const mfStairsGroup = new THREE.Group();
mfStairsGroup.name = 'Multi_Floor_Stairs';
scene.add(mfStairsGroup);

const mfRoofsGroup = new THREE.Group();
mfRoofsGroup.name = 'Multi_Floor_Roofs';
scene.add(mfRoofsGroup);

const mfBlankPad = new THREE.Mesh(
  new THREE.PlaneGeometry(76, 52),
  new THREE.MeshLambertMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
);
mfBlankPad.rotation.x = -Math.PI * 0.5;
mfBlankPad.position.set(CENTER.x, 0.01, CENTER.z);
mfBlankPad.visible = false;
scene.add(mfBlankPad);

const mfRoomWallMat = new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.82 });
const mfRoomFloorMat = new THREE.MeshStandardMaterial({ color: 0xd4c2a5, roughness: 0.78 });
const mfFlatRoofMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.85 });
const mfPitchRoofMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.86, side: THREE.DoubleSide });
const mfStairWoodMat = new THREE.MeshStandardMaterial({ color: 0x9a6d45, roughness: 0.65 });
const mfStairRailMat = new THREE.MeshStandardMaterial({ color: 0x2f3640, roughness: 0.45, metalness: 0.4 });

const mfState = {
  enabled: false,
  activeFloor: 0,
  viewMode: 'single', // 'single' | 'build' | 'full'
  prevFloorBeforeBuild: 0,
  showBasementInBuild: false,
  showBasementsInFull: false,
  floors: new Map([[0, { num: 0, offsetX: 0, offsetZ: 0, rooms: [], items: [] }]]),
  stairs: [] // { id, fromFloor, toFloor, x, z, rotY }
};

// Exact outer architectural building shell wings of the house (used on every new empty floor!)
const HOUSE_SHELL_SLABS = [
  [0.00, 38.17, -25.75,  0.00],
  [8.17, 63.17, -37.75, -25.75],
  [38.17, 63.17, -25.75, -4.75]
];
// Exterior perimeter wall segments tracing the exact L-shaped house envelope [x0, x1, z0, z1]
const HOUSE_SHELL_WALLS = [
  [0.00, 38.17, -0.50,  0.00],  // South existing
  [0.00,  0.50, -25.75, -0.50], // West existing
  [0.50,  8.67, -25.75, -25.25],// Step-in north of Bed #1
  [8.17,  8.67, -37.75, -25.75],// West proposed (4-Season)
  [8.17, 63.17, -37.75, -37.25],// North proposed
  [62.67, 63.17, -37.25, -4.75],// East full wall
  [37.67, 63.17, -5.25, -4.75], // South east wing (entry/office)
  [37.67, 38.17, -5.25, -0.50]  // Step-out east of living room
];

function getCurrentPlayFloor() {
  if (mfState.viewMode === 'single') return mfState.activeFloor;
  return Math.round(avatar.y / FLOOR_HEIGHT);
}

function isGroundFloorActiveAtY(curY) {
  if (mfState.viewMode === 'single') return mfState.activeFloor === 0;
  return curY > -2.5 && curY < 7.8;
}

function getStairHoleRect(st) {
  const isRot90 = Math.abs(Math.sin(st.rotY || 0)) > 0.7;
  const hw = isRot90 ? 5.45 : 2.15;
  const hd = isRot90 ? 2.15 : 5.45;
  return [st.x - hw, st.x + hw, st.z - hd, st.z + hd];
}

function isPointInAnyStairHole(x, z, curY) {
  if (mfState.viewMode !== 'build' && mfState.viewMode !== 'full') return false;
  for (let i = 0; i < mfState.stairs.length; i++) {
    const st = mfState.stairs[i];
    const baseY = st.fromFloor * FLOOR_HEIGHT;
    const topY = st.toFloor * FLOOR_HEIGHT;
    if (curY < baseY - 1.5 || curY > topY + 2.5) continue;
    const h = getStairHoleRect(st);
    if (x >= h[0] - 0.3 && x <= h[1] + 0.3 && z >= h[2] - 0.3 && z <= h[3] + 0.3) return true;
  }
  return false;
}

// Exact 2D rectangle subtraction: cuts clean stairwell openings out of any floor/ceiling slab
function subtractHoleFromRects(rects, hole) {
  const [hx0, hx1, hz0, hz1] = hole;
  const out = [];
  for (let i = 0; i < rects.length; i++) {
    const [x0, x1, z0, z1] = rects[i];
    const ix0 = Math.max(x0, hx0), ix1 = Math.min(x1, hx1);
    const iz0 = Math.max(z0, hz0), iz1 = Math.min(z1, hz1);
    if (ix0 >= ix1 - 0.05 || iz0 >= iz1 - 0.05) {
      out.push([x0, x1, z0, z1]);
      continue;
    }
    if (x0 < ix0 - 0.05) out.push([x0, ix0, z0, z1]);
    if (ix1 < x1 - 0.05) out.push([ix1, x1, z0, z1]);
    if (z0 < iz0 - 0.05) out.push([ix0, ix1, z0, iz0]);
    if (iz1 < z1 - 0.05) out.push([ix0, ix1, iz1, z1]);
  }
  return out;
}

function addSlabsWithHoles(parentGrp, baseRects, yCenter, thickness, mat, holes, registerFloorY = null) {
  let rects = baseRects.map((r) => r.slice());
  for (let i = 0; i < holes.length; i++) {
    rects = subtractHoleFromRects(rects, holes[i]);
  }
  for (let i = 0; i < rects.length; i++) {
    const [x0, x1, z0, z1] = rects[i];
    const w = x1 - x0, d = z1 - z0;
    if (w < 0.08 || d < 0.08) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), mat);
    m.position.set((x0 + x1) * 0.5, yCenter, (z0 + z1) * 0.5);
    m.receiveShadow = true;
    parentGrp.add(m);
    if (registerFloorY !== null) {
      mfActiveFloorSlabs.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, y: registerFloorY });
    }
  }
  // Add clean architectural stairwell rim curb around every cut hole
  for (let i = 0; i < holes.length; i++) {
    const [hx0, hx1, hz0, hz1] = holes[i];
    const hw = hx1 - hx0, hd = hz1 - hz0;
    const rimY = yCenter + thickness * 0.5 + 0.04;
    const trimT = 0.16;
    [
      [(hx0 + hx1) * 0.5, hz0, hw + trimT, trimT],
      [(hx0 + hx1) * 0.5, hz1, hw + trimT, trimT],
      [hx0, (hz0 + hz1) * 0.5, trimT, hd],
      [hx1, (hz0 + hz1) * 0.5, trimT, hd]
    ].forEach(([rx, rz, rw, rd]) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.10, rd), mfStairWoodMat);
      curb.position.set(rx, rimY, rz);
      parentGrp.add(curb);
    });
  }
}

const mfCeilDrywallMat = new THREE.MeshLambertMaterial({ color: 0xf2eee6, side: THREE.FrontSide });

function addCeilingPlanesWithHoles(parentGrp, baseRects, yPos, holes) {
  let rects = baseRects.map((r) => r.slice());
  for (let i = 0; i < holes.length; i++) {
    rects = subtractHoleFromRects(rects, holes[i]);
  }
  for (let i = 0; i < rects.length; i++) {
    const [x0, x1, z0, z1] = rects[i];
    const w = x1 - x0, d = z1 - z0;
    if (w < 0.08 || d < 0.08) continue;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mfCeilDrywallMat);
    m.rotation.x = Math.PI * 0.5; // FrontSide facing downward into the room
    m.position.set((x0 + x1) * 0.5, yPos, (z0 + z1) * 0.5);
    parentGrp.add(m);
  }
}

let mfCustomPointLights = [];
function addCustomFloorLights(parentGrp, floorY, ox, oz) {
  const isBasement = floorY < -0.5;
  [[20, -14], [48, -22]].forEach(([lx, lz]) => {
    const pt = new THREE.PointLight(0xffe6bd, isBasement ? 0.55 : 0.30, 28, 2.0);
    pt.position.set(lx + ox, floorY + 6.4, lz + oz);
    parentGrp.add(pt);
    mfCustomPointLights.push(pt);
  });
}

function buildCopiedGroundArch(fNum, floorY, ox, oz, parentGrp, stairHoles, ceilHoles) {
  const hideClonedFloorSlabs = stairHoles.length > 0;
  const cloneLayer = (srcGrp) => {
    if (!srcGrp) return;
    const cl = srcGrp.clone(true);
    cl.visible = true;
    cl.position.set(ox, floorY, oz);
    if (hideClonedFloorSlabs) {
      cl.children.forEach((child) => {
        if (!child.geometry) return;
        if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
        const bb = child.geometry.boundingBox;
        if (bb && bb.max.y <= 0.06 && bb.min.y >= -0.60) {
          child.visible = false;
        }
      });
    }
    parentGrp.add(cl);
  };
  cloneLayer(layerGroups['Home_Existing']);
  cloneLayer(layerGroups['Home_Proposed']);
  if (typeof recessedLightsGroup !== 'undefined' && recessedLightsGroup) {
    const lightsCl = recessedLightsGroup.clone(true);
    lightsCl.visible = true;
    lightsCl.position.set(ox, floorY, oz);
    lightsCl.traverse((obj) => {
      if (obj.isPointLight) {
        obj.intensity = Math.min(obj.intensity, fNum < 0 ? 0.65 : 0.45);
        mfCustomPointLights.push(obj);
      }
    });
    parentGrp.add(lightsCl);
  }
  // Register floor slabs (respecting stairwell holes) & cut real open stairwell holes through copied floor slabs!
  const slabs = HOUSE_SHELL_SLABS.map(([x0, x1, z0, z1]) => [x0 + ox, x1 + ox, z0 + oz, z1 + oz]);
  if (hideClonedFloorSlabs) {
    addSlabsWithHoles(parentGrp, slabs, floorY - 0.25, 0.50, mfGroundCutFloorMat, stairHoles, floorY);
  } else {
    slabs.forEach(([x0, x1, z0, z1]) => {
      mfActiveFloorSlabs.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, y: floorY });
    });
  }
  for (let i = 0; i < AVATAR_OBS.length; i++) {
    const b = AVATAR_OBS[i];
    const wx0 = b[0] + ox, wx1 = b[1] + ox, wz0 = b[2] + oz, wz1 = b[3] + oz;
    const hTop = (b.length >= 5 ? b[4] : 8.0);
    const hBase = (b.length >= 6 ? b[5] : 0);
    mfActiveWallBoxes.push([wx0, wx1, wz0, wz1, floorY + Math.min(hTop, 7.92), floorY + hBase]);
  }
  // Bright drywall interior ceiling (facing down) + warm fill for basements
  addCeilingPlanesWithHoles(parentGrp, slabs, floorY + 7.88, ceilHoles);
  if (fNum < 0) addCustomFloorLights(parentGrp, floorY, ox, oz);
}

function buildEmptyHouseShell(fNum, floorY, ox, oz, parentGrp, stairHoles, ceilHoles = []) {
  const slabs = HOUSE_SHELL_SLABS.map(([x0, x1, z0, z1]) => [x0 + ox, x1 + ox, z0 + oz, z1 + oz]);
  const floorMat = fNum < 0 ? mfFlatRoofMat : mfRoomFloorMat;
  addSlabsWithHoles(parentGrp, slabs, floorY - 0.225, 0.45, floorMat, stairHoles, floorY);

  const wallH = fNum < 0 ? 7.92 : 8.0;
  const wallMat = fNum < 0 ? new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.88 }) : mfRoomWallMat;
  HOUSE_SHELL_WALLS.forEach(([x0, x1, z0, z1]) => {
    const wx0 = x0 + ox, wx1 = x1 + ox, wz0 = z0 + oz, wz1 = z1 + oz;
    const m = new THREE.Mesh(new THREE.BoxGeometry(wx1 - wx0, wallH, wz1 - wz0), wallMat);
    m.position.set((wx0 + wx1) * 0.5, floorY + wallH * 0.5, (wz0 + wz1) * 0.5);
    m.castShadow = true;
    m.receiveShadow = true;
    parentGrp.add(m);
    mfActiveWallBoxes.push([wx0, wx1, wz0, wz1, floorY + wallH, floorY]);
  });
  if (fNum < 0 || mfState.viewMode === 'full') {
    addCeilingPlanesWithHoles(parentGrp, slabs, floorY + 7.88, ceilHoles);
  }
  addCustomFloorLights(parentGrp, floorY, ox, oz);
}

function getCustomFloorRoomName(fNum, wx, wz) {
  const rec = mfState.floors.get(fNum);
  const title = `${getFloorTitle(fNum)} (${fNum})`;
  if (rec) {
    for (let i = 0; i < rec.rooms.length; i++) {
      const rm = rec.rooms[i];
      const rx = rm.x + rec.offsetX, rz = rm.z + rec.offsetZ;
      if (Math.abs(wx - rx) <= rm.w * 0.5 && Math.abs(wz - rz) <= rm.d * 0.5) {
        return `${title} · ${rm.name}`;
      }
    }
  }
  return `${title} · Open Floor`;
}

function drawCustomFloorMinimapBg(ctx, cw, ch, fNum) {
  const rec = mfState.floors.get(fNum);
  if (rec && rec.copiedGroundArch) {
    ctx.drawImage(minimapBgCanvas, 0, 0);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, cw, ch);
    const ox = rec ? rec.offsetX : 0;
    const oz = rec ? rec.offsetZ : 0;
    ctx.fillStyle = fNum < 0 ? '#334155' : '#263244';
    HOUSE_SHELL_SLABS.forEach(([x0, x1, z0, z1]) => {
      const [ax, ay] = worldToMinimap(x0 + ox, z0 + oz);
      const [bx, by] = worldToMinimap(x1 + ox, z1 + oz);
      ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    });
    ctx.fillStyle = '#cbd5e1';
    HOUSE_SHELL_WALLS.forEach(([x0, x1, z0, z1]) => {
      const [ax, ay] = worldToMinimap(x0 + ox, z0 + oz);
      const [bx, by] = worldToMinimap(x1 + ox, z1 + oz);
      ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.max(2, Math.abs(bx - ax)), Math.max(2, Math.abs(by - ay)));
    });
  }
  const ox = rec ? rec.offsetX : 0;
  const oz = rec ? rec.offsetZ : 0;
  // Draw custom rooms on this floor
  if (rec && rec.rooms.length) {
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 10px sans-serif';
    ctx.textAlign = 'center';
    rec.rooms.forEach((rm) => {
      const [ax, ay] = worldToMinimap(rm.x + ox - rm.w * 0.5, rm.z + oz - rm.d * 0.5);
      const [bx, by] = worldToMinimap(rm.x + ox + rm.w * 0.5, rm.z + oz + rm.d * 0.5);
      ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
      ctx.fillText(rm.name, (ax + bx) * 0.5, (ay + by) * 0.5 + 3);
    });
  }
  // Draw connected stairs on this floor
  mfState.stairs.forEach((st) => {
    if (st.fromFloor !== fNum && st.toFloor !== fNum) return;
    const h = getStairHoleRect(st);
    const [ax, ay] = worldToMinimap(h[0], h[2]);
    const [bx, by] = worldToMinimap(h[1], h[3]);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.fillRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    ctx.strokeRect(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
  });
}
let mfActiveWallBoxes = [];
let mfActiveFloorSlabs = [];
let mfStairMarkerEls = [];
let mfGroundItemsBackup = null;

function getFloorTitle(n) {
  if (n === 0) return 'Ground Floor';
  if (n === -1) return 'Basement';
  if (n < -1) return `Sub-Basement ${Math.abs(n)}`;
  if (n === 1) return '1st Floor';
  if (n === 2) return '2nd Floor';
  if (n === 3) return '3rd Floor';
  return `${n}th Floor`;
}

function snapshotCurrentFloorItems() {
  const list = [];
  furnitureMap.forEach((grp, id) => {
    if (mfState.activeFloor !== 0 && !grp.userData.isFloorCustomItem) return;
    if (mfState.activeFloor === 0 && grp.userData.isFloorCustomItem) return;
    list.push({
      id,
      sourceId: grp.userData.sourceId,
      name: grp.userData.name,
      x: grp.position.x, y: grp.position.y, z: grp.position.z,
      ry: grp.rotation.y,
      sx: grp.scale.x, sy: grp.scale.y, sz: grp.scale.z,
      userHidden: !!grp.userData.userHidden
    });
  });
  return list;
}

function saveActiveFloorWork() {
  const rec = mfState.floors.get(mfState.activeFloor);
  if (!rec) return;
  if (mfState.activeFloor === 0) {
    mfGroundItemsBackup = snapshotCurrentFloorItems();
  } else {
    const saved = [];
    furnitureMap.forEach((grp, id) => {
      if (!grp.userData.isFloorCustomItem || grp.userData.floorNum !== mfState.activeFloor) return;
      saved.push({
        id,
        sourceId: grp.userData.sourceId,
        name: grp.userData.name,
        x: grp.position.x - rec.offsetX,
        y: grp.position.y,
        z: grp.position.z - rec.offsetZ,
        ry: grp.rotation.y,
        sx: grp.scale.x, sy: grp.scale.y, sz: grp.scale.z
      });
    });
    rec.items = saved;
  }
}

function buildHipRoofMeshForBounds(x0, x1, z0, z1, baseY, peakH) {
  const w = x1 - x0, d = z1 - z0;
  const cz = (z0 + z1) * 0.5;
  const topY = baseY + peakH;
  const pos = [];
  const tri = (a, b, c) => pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  const quad = (a, b, c, d2) => { tri(a, b, c); tri(a, c, d2); };
  const nw = [x0, baseY, z0], ne = [x1, baseY, z0], se = [x1, baseY, z1], sw = [x0, baseY, z1];
  const inset = Math.min(d * 0.48, w * 0.34);
  const rW = [x0 + inset, topY, cz], rE = [x1 - inset, topY, cz];
  quad(nw, ne, rE, rW);
  quad(se, sw, rW, rE);
  tri(sw, nw, rW);
  tri(ne, se, rE);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mfPitchRoofMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildRoomMeshes(room, floorY, ox, oz, parentGrp) {
  const cx = room.x + ox;
  const cz = room.z + oz;
  const w = room.w, d = room.d;
  const wallH = floorY < 0 ? 7.90 : 7.98, t = 0.45;
  // Sit 0.02 ft above shell slab so room floor never Z-fights with the building shell slab below it
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mfRoomFloorMat);
  slab.position.set(cx, floorY + 0.02, cz);
  slab.receiveShadow = true;
  parentGrp.add(slab);
  mfActiveFloorSlabs.push({ minX: cx - w * 0.5, maxX: cx + w * 0.5, minZ: cz - d * 0.5, maxZ: cz + d * 0.5, y: floorY });

  const addW = (wx, wz, ww, wd) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ww, wallH, wd), mfRoomWallMat);
    m.position.set(wx, floorY + wallH * 0.5, wz);
    m.castShadow = true;
    m.receiveShadow = true;
    parentGrp.add(m);
    mfActiveWallBoxes.push([wx - ww * 0.5, wx + ww * 0.5, wz - wd * 0.5, wz + wd * 0.5, floorY + wallH, floorY]);
  };
  addW(cx, cz - d * 0.5 + t * 0.5, w, t);
  addW(cx - w * 0.5 + t * 0.5, cz, t, d);
  addW(cx + w * 0.5 - t * 0.5, cz, t, d);
  const doorGap = Math.min(4.5, w * 0.35);
  const sideW = (w - doorGap) * 0.5;
  if (sideW > 0.6) {
    addW(cx - w * 0.5 + sideW * 0.5, cz + d * 0.5 - t * 0.5, sideW, t);
    addW(cx + w * 0.5 - sideW * 0.5, cz + d * 0.5 - t * 0.5, sideW, t);
  }
}

function buildStaircase3D(st) {
  const g = new THREE.Group();
  const baseY = st.fromFloor * FLOOR_HEIGHT;
  g.position.set(st.x, baseY, st.z);
  g.rotation.y = st.rotY || 0;
  const steps = 14;
  const runLen = 10.5;
  const stairW = 3.8;
  const stepH = FLOOR_HEIGHT / steps;
  const stepD = runLen / steps;
  const slopeLen = Math.hypot(runLen, FLOOR_HEIGHT);
  const slopeAng = Math.atan2(FLOOR_HEIGHT, runLen);

  // Solid sloped underside carriage/stringers so steps never look like floating disconnected blocks
  const carriage = new THREE.Mesh(new THREE.BoxGeometry(stairW - 0.16, 0.48, slopeLen), mfStairWoodMat);
  carriage.position.set(0, FLOOR_HEIGHT * 0.5 - 0.26, 0);
  carriage.rotation.x = -slopeAng;
  carriage.castShadow = true;
  carriage.receiveShadow = true;
  g.add(carriage);

  for (let i = 0; i < steps; i++) {
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairW, stepH * 0.55, stepD + 0.08), mfStairWoodMat);
    tread.position.set(0, (i + 0.72) * stepH, -runLen * 0.5 + (i + 0.5) * stepD);
    tread.castShadow = true;
    tread.receiveShadow = true;
    g.add(tread);
  }
  // Clean left & right handrails anchored directly onto first, middle, and top steps (inset to avoid wall/ceiling clipping)
  [-stairW * 0.5 + 0.14, stairW * 0.5 - 0.14].forEach((rx) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, slopeLen), mfStairRailMat);
    rail.position.set(rx, FLOOR_HEIGHT * 0.5 + 2.35, 0);
    rail.rotation.x = -slopeAng;
    g.add(rail);
    [0, 0.5, 1].forEach((frac) => {
      const py = frac * FLOOR_HEIGHT;
      const pz = -runLen * 0.5 + frac * runLen;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.35, 0.09), mfStairRailMat);
      post.position.set(rx, py + 1.175, pz);
      g.add(post);
    });
  });
  return g;
}

const mfGroundCutFloorMat = new THREE.MeshStandardMaterial({ color: 0xd4c2a5, roughness: 0.78 });

function setGroundBaseFloorSlabsVisible(vis) {
  ['Home_Existing', 'Home_Proposed'].forEach((lname) => {
    const grp = layerGroups[lname];
    if (!grp) return;
    grp.children.forEach((child) => {
      if (!child.geometry) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      const bb = child.geometry.boundingBox;
      if (bb && bb.max.y <= 0.06 && bb.min.y >= -0.60) {
        child.visible = vis;
      }
    });
  });
}

function rebuildMultiFloorScene() {
  while (multiFloorRoot.children.length) multiFloorRoot.remove(multiFloorRoot.children[0]);
  while (mfStairsGroup.children.length) mfStairsGroup.remove(mfStairsGroup.children[0]);
  while (mfRoofsGroup.children.length) mfRoofsGroup.remove(mfRoofsGroup.children[0]);
  mfActiveWallBoxes = [];
  mfActiveFloorSlabs = [];
  mfCustomPointLights = [];

  const isStacked = (mfState.viewMode === 'build' || mfState.viewMode === 'full');
  const showGroundBase = isStacked || mfState.activeFloor === 0;

  if (layerGroups['Home_Existing']) layerGroups['Home_Existing'].visible = showGroundBase && document.getElementById('tag-existing').checked;
  if (layerGroups['Home_Proposed']) layerGroups['Home_Proposed'].visible = showGroundBase && document.getElementById('tag-proposed').checked;
  if (recessedLightsGroup) recessedLightsGroup.visible = showGroundBase;
  if (interactiveGroup) interactiveGroup.visible = showGroundBase;
  if (outdoorYardGroup) outdoorYardGroup.visible = showGroundBase;
  if (labelsLayer) labelsLayer.style.display = (showGroundBase && showLabels) ? 'block' : 'none';
  mfBlankPad.visible = false;

  furnitureMap.forEach((grp) => {
    if (grp.userData.isFloorCustomItem) {
      const fNum = grp.userData.floorNum;
      const rec = mfState.floors.get(fNum);
      const show = isStacked || (fNum === mfState.activeFloor);
      grp.visible = show && !grp.userData.userHidden;
      if (show && rec) {
        const targetBaseY = isStacked ? (fNum * FLOOR_HEIGHT) : 0;
        if (grp.userData._baseLocalY === undefined) grp.userData._baseLocalY = grp.position.y;
        grp.position.y = targetBaseY + (grp.userData._baseLocalY || 0);
      }
    } else {
      grp.visible = showGroundBase && !grp.userData.userHidden && isPhaseVisible(getPhaseForXZ(grp.position.x, grp.position.z));
    }
  });

  const sortedNums = Array.from(mfState.floors.keys()).sort((a, b) => a - b);
  const topFloorNum = sortedNums[sortedNums.length - 1];

  sortedNums.forEach((fNum) => {
    if (fNum === 0) return;
    if (!isStacked && fNum !== mfState.activeFloor) return;
    const rec = mfState.floors.get(fNum);
    const floorY = isStacked ? (fNum * FLOOR_HEIGHT) : 0;
    const fGrp = new THREE.Group();

    // Cut stairwell holes in this floor's floor slab (toFloor === fNum) and ceiling (fromFloor === fNum)
    const floorHoles = isStacked
      ? mfState.stairs.filter((st) => st.toFloor === fNum).map(getStairHoleRect)
      : [];
    const ceilHoles = isStacked
      ? mfState.stairs.filter((st) => st.fromFloor === fNum).map(getStairHoleRect)
      : [];
    if (rec.copiedGroundArch) {
      buildCopiedGroundArch(fNum, floorY, rec.offsetX, rec.offsetZ, fGrp, floorHoles, ceilHoles);
    } else {
      buildEmptyHouseShell(fNum, floorY, rec.offsetX, rec.offsetZ, fGrp, floorHoles, ceilHoles);
    }
    rec.rooms.forEach((rm) => buildRoomMeshes(rm, floorY, rec.offsetX, rec.offsetZ, fGrp));
    multiFloorRoot.add(fGrp);

    // Automatic roofs in Show Full House mode: flat roof (with stair cutouts!) on every floor EXCEPT top floor, pitched hip roof on top floor!
    // Note: Basement -1 sits directly beneath Floor 0's built-in slab (-0.50..0.00), so skip extra flat slab at fNum === -1 to prevent Z-fighting!
    if (mfState.viewMode === 'full') {
      const ceilHoles = mfState.stairs.filter((st) => st.fromFloor === fNum).map(getStairHoleRect);
      if (fNum === topFloorNum && fNum >= 0) {
        const hip = buildHipRoofMeshForBounds(
          -0.85 + rec.offsetX, 64.02 + rec.offsetX,
          -38.60 + rec.offsetZ, 0.85 + rec.offsetZ,
          floorY + 8.05, 6.6
        );
        mfRoofsGroup.add(hip);
      } else if (fNum !== -1 && !mfState.floors.has(fNum + 1)) {
        const roofRects = HOUSE_SHELL_SLABS.map(([x0, x1, z0, z1]) => [x0 + rec.offsetX, x1 + rec.offsetX, z0 + rec.offsetZ, z1 + rec.offsetZ]);
        addSlabsWithHoles(mfRoofsGroup, roofRects, floorY + 8.24, 0.42, mfFlatRoofMat, ceilHoles, null);
      }
    }
  });

  // Real geometric stairwell cutout through Floor 0's floor slab whenever stairs connect Basement (-1) -> Ground (0)!
  const bHoles = isStacked ? mfState.stairs.filter((st) => st.toFloor === 0).map(getStairHoleRect) : [];
  if (bHoles.length > 0) {
    setGroundBaseFloorSlabsVisible(false);
    addSlabsWithHoles(mfRoofsGroup, HOUSE_SHELL_SLABS, -0.25, 0.50, mfGroundCutFloorMat, bHoles, null);
  } else {
    setGroundBaseFloorSlabsVisible(true);
  }

  // Ground floor (Floor 0) automatic roof in Show Full House mode (cuts stair holes when upper floors exist!)
  if (mfState.viewMode === 'full') {
    if (topFloorNum === 0) {
      applyRoofStyle('pitched');
      roofGroup.visible = true;
    } else if (topFloorNum > 0) {
      roofGroup.visible = false; // Floor 1's own hole-cut slab forms the separator; add flat cap only if Floor 1 is absent
      if (!mfState.floors.has(1)) {
        const gCeilHoles = mfState.stairs.filter((st) => st.fromFloor === 0).map(getStairHoleRect);
        addSlabsWithHoles(mfRoofsGroup, HOUSE_SHELL_SLABS, 8.24, 0.42, mfFlatRoofMat, gCeilHoles, null);
      }
    }
  } else if (mfState.viewMode === 'build') {
    roofGroup.visible = false;
  }
  const optRoofSyncEl = document.getElementById('opt-roof');
  if (optRoofSyncEl) optRoofSyncEl.checked = roofGroup.visible;

  if (isStacked) {
    mfState.stairs.forEach((st) => mfStairsGroup.add(buildStaircase3D(st)));
  }

  const markerLayer = document.getElementById('stair-markers-layer');
  markerLayer.innerHTML = '';
  mfStairMarkerEls = [];
  if (!isStacked) {
    mfState.stairs.forEach((st) => {
      if (st.fromFloor !== mfState.activeFloor && st.toFloor !== mfState.activeFloor) return;
      const el = document.createElement('div');
      el.className = 'stair-marker-pill';
      el.textContent = `🪜 Stairs (${st.fromFloor} ↔ ${st.toFloor})`;
      markerLayer.appendChild(el);
      mfStairMarkerEls.push({ el, pos: new THREE.Vector3(st.x, 1.2, st.z) });
    });
  }

  syncMultiFloorUI();
  if (typeof refreshBlueprintPreview === 'function') refreshBlueprintPreview();
}

function getMultiFloorSupportY(x, z, curY) {
  let bestY = -999;
  const isStacked = (mfState.viewMode === 'build' || mfState.viewMode === 'full');
  if (isStacked) {
    // 1. If standing on any staircase, smoothly follow the exact stair slope up OR down (including into Basement -1!)
    let onStairY = null;
    let bestStairDiff = Infinity;
    for (let i = 0; i < mfState.stairs.length; i++) {
      const st = mfState.stairs[i];
      const baseY = st.fromFloor * FLOOR_HEIGHT;
      const topY = st.toFloor * FLOOR_HEIGHT;
      if (curY < baseY - 2.2 || curY > topY + 2.2) continue;
      const c = Math.cos(st.rotY || 0), s = Math.sin(st.rotY || 0);
      const rdx = x - st.x, rdz = z - st.z;
      const lx = rdx * c - rdz * s;
      const lz = rdx * s + rdz * c;
      if (Math.abs(lx) <= 2.15 && lz >= -5.6 && lz <= 5.6) {
        const t = THREE.MathUtils.clamp((lz + 5.25) / 10.5, 0, 1);
        // Align avatar feet cleanly ON TOP of each step tread (never sinking mid-shin into the steps)
        const stairY = baseY + Math.min(FLOOR_HEIGHT, (t + 0.65 / 14) * FLOOR_HEIGHT);
        const diff = Math.abs(stairY - curY);
        if (stairY <= curY + 1.8 && diff < bestStairDiff) {
          bestStairDiff = diff;
          onStairY = stairY;
        }
      }
    }
    if (onStairY !== null) return onStairY;

    // 2. Check stacked floor slabs (including Basement -1, -2, and Upper Floors +1, +2...)
    for (let i = 0; i < mfActiveFloorSlabs.length; i++) {
      const sl = mfActiveFloorSlabs[i];
      if (x >= sl.minX - 0.3 && x <= sl.maxX + 0.3 && z >= sl.minZ - 0.3 && z <= sl.maxZ + 0.3) {
        if (sl.y <= curY + 0.8 && sl.y > bestY) bestY = sl.y;
      }
    }
  }
  if (curY >= -1.2 && 0 > bestY) bestY = 0;
  return bestY === -999 ? (isStacked && curY < -1.2 ? Math.floor(curY / FLOOR_HEIGHT) * FLOOR_HEIGHT : 0) : bestY;
}

function resolveMultiFloorWallBoxes(cx, cz, r, curY) {
  let x = cx, z = cz;
  for (let i = 0; i < mfActiveWallBoxes.length; i++) {
    const b = mfActiveWallBoxes[i];
    const topY = b[4], baseY = b[5];
    if (curY >= topY - 0.35 || curY + 4.75 <= baseY) continue;
    const qx = Math.max(b[0], Math.min(x, b[1]));
    const qz = Math.max(b[2], Math.min(z, b[3]));
    const dx = x - qx, dz = z - qz;
    const d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-5) { x += (dx / d) * (r - d); z += (dz / d) * (r - d); }
      else { z += r; }
    }
  }
  return { x, z };
}

function updateMultiFloorFrame() {
  if (mfStairMarkerEls.length > 0) {
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = 0; i < mfStairMarkerEls.length; i++) {
      const { el, pos } = mfStairMarkerEls[i];
      projVec.copy(pos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        el.style.left = ((projVec.x * 0.5 + 0.5) * w) + 'px';
        el.style.top = ((-projVec.y * 0.5 + 0.5) * h) + 'px';
      }
    }
  }
  // Hide floor HUD while Cost Estimator is open so it never overlaps the Cost panel!
  floorHudEl.classList.toggle('visible', mfState.enabled && mode !== 'cost');

  const hideGroundForBasement =
    (mfState.viewMode === 'build' && mfState.showBasementInBuild) ||
    (mfState.viewMode === 'full' && mfState.showBasementsInFull) ||
    (mode === 'walk' && avatar.y < -1.2);
  if (hideGroundForBasement) {
    if (ground.visible) ground.visible = false;
  } else {
    if (!ground.visible) ground.visible = true;
  }
  if (mfState.enabled && mode === 'walk' && (mfState.viewMode === 'full' || mfState.viewMode === 'build')) {
    const curFl = Math.round(avatar.y / FLOOR_HEIGHT);
    const numEl = document.getElementById('floor-hud-num');
    const lblEl = document.getElementById('floor-hud-label');
    if (numEl && lblEl) {
      numEl.textContent = `(${curFl})`;
      lblEl.textContent = getFloorTitle(curFl);
    }
  }
}

const _origSpawnCatalogItemAt = spawnCatalogItemAt;
spawnCatalogItemAt = function (catalogItem, x, y, z) {
  const grp = _origSpawnCatalogItemAt(catalogItem, x, y, z);
  if (grp && mfState.activeFloor !== 0 && mfState.viewMode === 'single') {
    grp.userData.isFloorCustomItem = true;
    grp.userData.floorNum = mfState.activeFloor;
    grp.userData._baseLocalY = grp.position.y;
    autosaveLayout();
  }
  return grp;
};

const floorHudEl = document.getElementById('floor-hud');
const floorPillsRow = document.getElementById('floor-pills-row');
const buildHouseHudEl = document.getElementById('build-house-hud');
const buildFloorSel = document.getElementById('build-floor-select');
const buildStairSel = document.getElementById('build-stair-select');

function syncMultiFloorUI() {
  const optShow = document.getElementById('opt-show-floors');
  if (optShow) optShow.checked = mfState.enabled;
  floorHudEl.classList.toggle('visible', mfState.enabled);
  document.getElementById('floor-hud-label').textContent =
    mfState.viewMode === 'full' ? 'Full House' : (mfState.viewMode === 'build' ? 'Build House' : getFloorTitle(mfState.activeFloor));
  document.getElementById('floor-hud-num').textContent =
    mfState.viewMode === 'full' ? `(${mfState.floors.size} Floors)` : `(${mfState.activeFloor})`;

  floorPillsRow.innerHTML = '';
  const nums = Array.from(mfState.floors.keys()).sort((a, b) => a - b);
  nums.forEach((n) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'floor-pill-btn' + (mfState.viewMode === 'single' && mfState.activeFloor === n ? ' active' : '');
    btn.textContent = `(${n})`;
    btn.title = getFloorTitle(n);
    btn.onclick = () => switchToFloor(n);
    floorPillsRow.appendChild(btn);
  });

  const hudAddRoom = document.getElementById('hud-add-room');
  if (hudAddRoom) hudAddRoom.style.display = (mfState.viewMode === 'single' && mfState.activeFloor !== 0) ? 'inline-block' : 'none';
  buildHouseHudEl.classList.toggle('visible', mfState.viewMode === 'build');

  const fullBtn1 = document.getElementById('btn-full-house');
  const fullBtn2 = document.getElementById('hud-full-house');
  const fullBaseBtn = document.getElementById('hud-show-basements');
  if (fullBtn1) fullBtn1.classList.toggle('primary', mfState.viewMode === 'full');
  if (fullBtn2) fullBtn2.classList.toggle('primary', mfState.viewMode === 'full');
  if (fullBaseBtn) {
    fullBaseBtn.style.display = mfState.viewMode === 'full' ? 'inline-block' : 'none';
    fullBaseBtn.classList.toggle('primary', mfState.showBasementsInFull);
  }

  const showBaseBtn = document.getElementById('btn-show-basement');
  if (showBaseBtn) showBaseBtn.classList.toggle('primary', mfState.showBasementInBuild);

  if (mfState.viewMode === 'build') {
    const prevSel = buildFloorSel.value;
    buildFloorSel.innerHTML = '';
    nums.filter((n) => n !== 0).forEach((n) => {
      const opt = document.createElement('option');
      opt.value = String(n);
      opt.textContent = `${getFloorTitle(n)} (${n})`;
      buildFloorSel.appendChild(opt);
    });
    if (prevSel) buildFloorSel.value = prevSel;

    const prevSt = buildStairSel.value;
    buildStairSel.innerHTML = '';
    mfState.stairs.forEach((st, idx) => {
      const opt = document.createElement('option');
      opt.value = st.id;
      opt.textContent = `Stairs #${idx + 1} (${st.fromFloor}→${st.toFloor})`;
      buildStairSel.appendChild(opt);
    });
    if (prevSt) buildStairSel.value = prevSt;
  }
}

function serializeMultiFloorState() {
  const floorsArr = [];
  mfState.floors.forEach((rec) => {
    floorsArr.push({
      num: rec.num,
      offsetX: Number((rec.offsetX || 0).toFixed(4)),
      offsetZ: Number((rec.offsetZ || 0).toFixed(4)),
      copiedGroundArch: Boolean(rec.copiedGroundArch),
      rooms: Array.isArray(rec.rooms) ? rec.rooms.map((rm) => ({
        id: rm.id,
        name: rm.name,
        x: Number(rm.x.toFixed(4)),
        z: Number(rm.z.toFixed(4)),
        w: Number(rm.w.toFixed(4)),
        d: Number(rm.d.toFixed(4))
      })) : []
    });
  });
  return {
    enabled: Boolean(mfState.enabled),
    activeFloor: mfState.activeFloor,
    viewMode: mfState.viewMode,
    prevFloorBeforeBuild: mfState.prevFloorBeforeBuild,
    showBasementInBuild: Boolean(mfState.showBasementInBuild),
    showBasementsInFull: Boolean(mfState.showBasementsInFull),
    floors: floorsArr,
    stairs: mfState.stairs.map((st) => ({
      id: st.id,
      fromFloor: st.fromFloor,
      toFloor: st.toFloor,
      x: Number(st.x.toFixed(4)),
      z: Number(st.z.toFixed(4)),
      rotY: Number((st.rotY || 0).toFixed(5))
    }))
  };
}

function saveMultiFloorState() {
  if (!mfInitialized) return;
  try {
    localStorage.setItem(MF_STORAGE_KEY, JSON.stringify(serializeMultiFloorState()));
  } catch (err) {
    console.error('saveMultiFloorState failed:', err);
  }
  autosaveLayout();
}

function applyMultiFloorState(mfData, shouldSave = false) {
  if (!mfData || typeof mfData !== 'object') return;
  mfState.enabled = Boolean(mfData.enabled);
  mfState.floors.clear();
  if (Array.isArray(mfData.floors) && mfData.floors.length > 0) {
    mfData.floors.forEach((f) => {
      const num = Math.round(Number(f.num));
      if (!Number.isFinite(num)) return;
      mfState.floors.set(num, {
        num,
        offsetX: Number(f.offsetX) || 0,
        offsetZ: Number(f.offsetZ) || 0,
        copiedGroundArch: Boolean(f.copiedGroundArch),
        rooms: Array.isArray(f.rooms) ? f.rooms.map((rm) => ({
          id: rm.id || ('rm_' + Date.now()),
          name: rm.name || 'Room',
          x: Number(rm.x) || 0,
          z: Number(rm.z) || 0,
          w: Number(rm.w) || 12,
          d: Number(rm.d) || 12
        })) : [],
        items: []
      });
    });
  }
  if (!mfState.floors.has(0)) {
    mfState.floors.set(0, { num: 0, offsetX: 0, offsetZ: 0, rooms: [], items: [] });
  }
  const act = Math.round(Number(mfData.activeFloor));
  mfState.activeFloor = (Number.isFinite(act) && mfState.floors.has(act)) ? act : 0;
  const prevB = Math.round(Number(mfData.prevFloorBeforeBuild));
  mfState.prevFloorBeforeBuild = (Number.isFinite(prevB) && mfState.floors.has(prevB)) ? prevB : 0;
  mfState.viewMode = (mfData.viewMode === 'build' || mfData.viewMode === 'full') ? mfData.viewMode : 'single';
  mfState.showBasementInBuild = Boolean(mfData.showBasementInBuild);
  mfState.showBasementsInFull = Boolean(mfData.showBasementsInFull);
  mfState.stairs = Array.isArray(mfData.stairs) ? mfData.stairs.map((st) => ({
    id: st.id || ('st_' + Date.now()),
    fromFloor: Math.round(Number(st.fromFloor)) || 0,
    toFloor: Math.round(Number(st.toFloor)) || 1,
    x: Number(st.x) || 0,
    z: Number(st.z) || 0,
    rotY: Number(st.rotY) || 0
  })) : [];

  rebuildMultiFloorScene();
  if (shouldSave) saveMultiFloorState();
}

function resetMultiFloorState() {
  mfState.enabled = false;
  mfState.activeFloor = 0;
  mfState.viewMode = 'single';
  mfState.prevFloorBeforeBuild = 0;
  mfState.showBasementInBuild = false;
  mfState.showBasementsInFull = false;
  mfState.floors.clear();
  mfState.floors.set(0, { num: 0, offsetX: 0, offsetZ: 0, rooms: [], items: [] });
  mfState.stairs = [];
  try { localStorage.removeItem(MF_STORAGE_KEY); } catch (_) {}
  rebuildMultiFloorScene();
}

function switchToFloor(floorNum) {
  if (!mfState.floors.has(floorNum)) return;
  saveActiveFloorWork();
  mfState.activeFloor = floorNum;
  mfState.viewMode = 'single';
  rebuildMultiFloorScene();
  saveMultiFloorState();
  showToast(`Switched to ${getFloorTitle(floorNum)} (${floorNum})`);
}

function enterBuildHouseMode() {
  if (mfState.floors.size < 2) {
    showToast('Add at least one more floor first (+ Add Floor)');
    return;
  }
  saveActiveFloorWork();
  mfState.prevFloorBeforeBuild = mfState.activeFloor;
  mfState.viewMode = 'build';
  rebuildMultiFloorScene();
  saveMultiFloorState();
  showToast('Build House: Align floors & add stairs, then press Finish');
}

function toggleShowFullHouse() {
  if (mfState.viewMode === 'full') {
    mfState.viewMode = 'single';
    roofGroup.visible = false;
    rebuildMultiFloorScene();
    saveMultiFloorState();
    showToast(`Back to ${getFloorTitle(mfState.activeFloor)} (${mfState.activeFloor})`);
  } else {
    saveActiveFloorWork();
    mfState.viewMode = 'full';
    rebuildMultiFloorScene();
    saveMultiFloorState();
    showToast('Showing Full House (flat intermediate roofs + pitched top roof)');
  }
}

const addFloorModal = document.getElementById('add-floor-modal');
const addRoomModal = document.getElementById('add-room-modal');
const openAddFloorModal = () => {
  const nums = Array.from(mfState.floors.keys());
  const suggested = Math.max(...nums) + 1;
  document.getElementById('input-new-floor-num').value = String(suggested);
  document.getElementById('input-copy-floor-num').value = '';
  addFloorModal.classList.add('open');
};
const openAddRoomModal = () => {
  if (mfState.activeFloor === 0 && mfState.viewMode === 'single') {
    showToast('Switch to a new floor (e.g. Floor 1 or Basement -1) to add custom rooms');
    return;
  }
  addRoomModal.classList.add('open');
};

document.getElementById('opt-show-floors').onchange = (e) => {
  mfState.enabled = e.target.checked;
  syncMultiFloorUI();
  saveMultiFloorState();
};
document.getElementById('btn-add-floor').onclick = openAddFloorModal;
document.getElementById('hud-add-floor').onclick = openAddFloorModal;
document.getElementById('btn-add-floor-cancel').onclick = () => addFloorModal.classList.remove('open');
document.getElementById('btn-copy-floor-clear').onclick = () => {
  document.getElementById('input-copy-floor-num').value = '';
};
document.getElementById('btn-add-floor-confirm').onclick = () => {
  const rawN = document.getElementById('input-new-floor-num').value.trim();
  const n = Math.round(Number(rawN));
  if (rawN === '' || !Number.isFinite(n)) return;
  const rawCopy = document.getElementById('input-copy-floor-num').value.trim();
  const copyFrom = rawCopy !== '' ? Math.round(Number(rawCopy)) : null;

  addFloorModal.classList.remove('open');
  mfState.enabled = true;
  saveActiveFloorWork();
  if (!mfState.floors.has(n)) {
    const newRec = { num: n, offsetX: 0, offsetZ: 0, rooms: [], items: [], copiedGroundArch: false };
    if (copyFrom !== null && Number.isFinite(copyFrom) && mfState.floors.has(copyFrom)) {
      const srcRec = mfState.floors.get(copyFrom);
      newRec.offsetX = srcRec.offsetX || 0;
      newRec.offsetZ = srcRec.offsetZ || 0;
      newRec.copiedGroundArch = (copyFrom === 0) || Boolean(srcRec.copiedGroundArch);
      newRec.rooms = srcRec.rooms.map((rm, idx) => ({ ...rm, id: `rm_${Date.now()}_${idx}` }));
      // Clone any furniture items from copyFrom floor onto the new floor
      const toClone = [];
      furnitureMap.forEach((grp) => {
        const onSrc = copyFrom === 0 ? !grp.userData.isFloorCustomItem : (grp.userData.isFloorCustomItem && grp.userData.floorNum === copyFrom);
        if (onSrc && !grp.userData.userHidden) toClone.push(grp);
      });
      toClone.forEach((srcGrp, idx) => {
        const def = furnitureTemplateMap.get(srcGrp.userData.sourceId);
        if (!def) return;
        const instId = `fl${n}_${def.id}_${Date.now().toString(36)}_${idx}`;
        const cloneGrp = buildFurnitureItem(def, instId, srcGrp.userData.name || def.name, true, def.id);
        cloneGrp.position.set(srcGrp.position.x, srcGrp.userData._baseLocalY !== undefined ? srcGrp.userData._baseLocalY : srcGrp.position.y, srcGrp.position.z);
        cloneGrp.rotation.y = srcGrp.rotation.y;
        cloneGrp.scale.copy(srcGrp.scale);
        cloneGrp.userData.isFloorCustomItem = true;
        cloneGrp.userData.floorNum = n;
        cloneGrp.userData._baseLocalY = cloneGrp.position.y;
      });
    }
    mfState.floors.set(n, newRec);
  }
  mfState.activeFloor = n;
  mfState.viewMode = 'single';
  rebuildMultiFloorScene();
  saveMultiFloorState();
  const copiedMsg = (copyFrom !== null && mfState.floors.has(copyFrom)) ? ` (copied from Floor ${copyFrom})` : '';
  showToast(`Created ${getFloorTitle(n)} (${n})${copiedMsg}`);
};

document.getElementById('hud-show-basements').onclick = () => {
  mfState.showBasementsInFull = !mfState.showBasementsInFull;
  syncMultiFloorUI();
  saveMultiFloorState();
  showToast(mfState.showBasementsInFull ? 'Showing Basements (ground hidden)' : 'Basements Hidden Underground');
};

document.getElementById('btn-add-room').onclick = openAddRoomModal;
document.getElementById('hud-add-room').onclick = openAddRoomModal;
document.getElementById('btn-add-room-cancel').onclick = () => addRoomModal.classList.remove('open');
document.getElementById('input-room-w').oninput = (e) => { document.getElementById('lbl-room-w').textContent = `${e.target.value}'`; };
document.getElementById('input-room-d').oninput = (e) => { document.getElementById('lbl-room-d').textContent = `${e.target.value}'`; };
document.getElementById('btn-add-room-confirm').onclick = () => {
  const rec = mfState.floors.get(mfState.activeFloor);
  if (!rec) return;
  const name = (document.getElementById('input-room-name').value || 'Room').trim();
  const w = Number(document.getElementById('input-room-w').value) || 16;
  const d = Number(document.getElementById('input-room-d').value) || 14;
  const idx = rec.rooms.length;
  const col = idx % 2;
  const row = Math.floor(idx / 2);
  const rx = CENTER.x + (col === 0 ? -w * 0.52 : w * 0.52);
  const rz = CENTER.z + (row === 0 ? 0 : -d * 1.04);
  rec.rooms.push({ id: 'rm_' + Date.now(), name, x: rx, z: rz, w, d });
  addRoomModal.classList.remove('open');
  rebuildMultiFloorScene();
  saveMultiFloorState();
  showToast(`Added ${name} (${w}'×${d}') to ${getFloorTitle(rec.num)}`);
};

document.getElementById('btn-build-house').onclick = enterBuildHouseMode;
document.getElementById('hud-build-house').onclick = enterBuildHouseMode;
document.getElementById('btn-full-house').onclick = toggleShowFullHouse;
document.getElementById('hud-full-house').onclick = toggleShowFullHouse;
document.getElementById('btn-show-basement').onclick = () => {
  mfState.showBasementInBuild = !mfState.showBasementInBuild;
  syncMultiFloorUI();
  saveMultiFloorState();
  showToast(mfState.showBasementInBuild ? 'Basement Visible (ground hidden while building)' : 'Ground Restored');
};
buildFloorSel.onchange = () => {
  const fNum = Number(buildFloorSel.value);
  if (fNum < 0 && !mfState.showBasementInBuild) {
    mfState.showBasementInBuild = true;
    syncMultiFloorUI();
    saveMultiFloorState();
  }
};
document.getElementById('btn-build-finish').onclick = () => {
  mfState.showBasementInBuild = false;
  mfState.activeFloor = mfState.prevFloorBeforeBuild;
  mfState.viewMode = 'single';
  rebuildMultiFloorScene();
  saveMultiFloorState();
  showToast(`Returned to ${getFloorTitle(mfState.activeFloor)} (${mfState.activeFloor}) — stair markers shown`);
};

const nudgeSelectedBuildFloor = (dx, dz, reset = false) => {
  const fNum = Number(buildFloorSel.value);
  const rec = mfState.floors.get(fNum);
  if (!rec) return;
  if (reset) { rec.offsetX = 0; rec.offsetZ = 0; }
  else { rec.offsetX += dx; rec.offsetZ += dz; }
  rebuildMultiFloorScene();
  saveMultiFloorState();
};
document.getElementById('btn-fl-left').onclick = () => nudgeSelectedBuildFloor(-2, 0);
document.getElementById('btn-fl-right').onclick = () => nudgeSelectedBuildFloor(2, 0);
document.getElementById('btn-fl-up').onclick = () => nudgeSelectedBuildFloor(0, -2);
document.getElementById('btn-fl-down').onclick = () => nudgeSelectedBuildFloor(0, 2);
document.getElementById('btn-fl-center').onclick = () => nudgeSelectedBuildFloor(0, 0, true);

document.getElementById('btn-add-stairs').onclick = () => {
  const targetFl = Number(buildFloorSel.value);
  const fromFl = targetFl > 0 ? targetFl - 1 : targetFl;
  const toFl = fromFl + 1;
  if (!mfState.floors.has(fromFl) || !mfState.floors.has(toFl)) {
    showToast('Stairs connect adjacent floors (e.g. 0→1 or -1→0)');
    return;
  }
  const st = { id: 'st_' + Date.now(), fromFloor: fromFl, toFloor: toFl, x: CENTER.x, z: CENTER.z, rotY: 0 };
  mfState.stairs.push(st);
  rebuildMultiFloorScene();
  buildStairSel.value = st.id;
  saveMultiFloorState();
  showToast(`Added Stairs (${fromFl} → ${toFl})`);
};
const nudgeSelectedStair = (dx, dz, dRot = 0) => {
  const st = mfState.stairs.find((s) => s.id === buildStairSel.value);
  if (!st) return;
  st.x += dx; st.z += dz; st.rotY = (st.rotY || 0) + dRot;
  rebuildMultiFloorScene();
  saveMultiFloorState();
};
document.getElementById('btn-st-left').onclick = () => nudgeSelectedStair(-2, 0);
document.getElementById('btn-st-right').onclick = () => nudgeSelectedStair(2, 0);
document.getElementById('btn-st-up').onclick = () => nudgeSelectedStair(0, -2);
document.getElementById('btn-st-down').onclick = () => nudgeSelectedStair(0, 2);
document.getElementById('btn-st-rot').onclick = () => nudgeSelectedStair(0, 0, Math.PI * 0.5);
document.getElementById('btn-st-del').onclick = () => {
  const idx = mfState.stairs.findIndex((s) => s.id === buildStairSel.value);
  if (idx !== -1) {
    mfState.stairs.splice(idx, 1);
    rebuildMultiFloorScene();
    saveMultiFloorState();
  }
};

// Restore saved multi-floor state (floors, rooms, stairs, offsets, view mode) after refresh
mfInitialized = true;
try {
  let mfToRestore = pendingMultiFloorRestore;
  pendingMultiFloorRestore = null;
  if (!mfToRestore) {
    const mfRaw = localStorage.getItem(MF_STORAGE_KEY);
    if (mfRaw) mfToRestore = JSON.parse(mfRaw);
  }
  if (mfToRestore) {
    applyMultiFloorState(mfToRestore, false);
  }
} catch (err) {
  console.error('Multi-floor restore failed:', err);
}

animate();
