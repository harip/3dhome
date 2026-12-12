// Surface Detection & Catalog Drag-and-Drop ("+ Add Item" toolbar)
const surfaceRaycaster = new THREE.Raycaster();
const downDir = new THREE.Vector3(0, -1, 0);
const worldNrm = new THREE.Vector3();
const normalMat3 = new THREE.Matrix3();

function getSurfaceMeshes(excludeRoot = null) {
  const list = [ground];
  ['Home_Existing', 'Home_Proposed', 'Home_Furniture'].forEach((lname) => {
    const grp = layerGroups[lname];
    if (!grp || !grp.visible) return;
    grp.traverse((obj) => {
      if (!obj.isMesh || !isEffectiveVisible(obj)) return;
      if (excludeRoot && (obj === excludeRoot || obj.userData.furnitureRoot === excludeRoot)) return;
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.9) return;
      list.push(obj);
    });
  });
  return list;
}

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
    // Cap at 3.6 ft so upper wall cabinets (4.5 ft) & pantry upper shelves (4.67 ft) are ignored
    if (worldNrm.y > 0.75 && h.point.y >= -0.05 && h.point.y <= 3.6) {
      return { x: h.point.x, y: Math.max(0, h.point.y), z: h.point.z };
    }
    // Stop before penetrating through a vertical wall onto exterior ground behind it
    if (h.point.y > 0.25 && worldNrm.y <= 0.75) {
      return { x: h.point.x, y: fallbackY, z: h.point.z };
    }
  }
  // Fallback to horizontal plane at item's current elevation (or floor y = 0)
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -fallbackY);
  const pt = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(plane, pt)) {
    return { x: pt.x, y: fallbackY, z: pt.z };
  }
  return { x: orbit.target.x, y: 0, z: orbit.target.z };
}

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
    const ox = wx + ext.cx;
    const oz = wz + ext.cz;
    const dx = ext.hw * 0.35;
    const dz = ext.hd * 0.35;
    const probes = [
      [ox - dx, oz - dz],
      [ox + dx, oz - dz],
      [ox - dx, oz + dz],
      [ox + dx, oz + dz]
    ];
    for (let i = 0; i < probes.length; i++) {
      const py = sampleSingleSurfaceY(probes[i][0], probes[i][1], surfaceList);
      if (py > bestY) bestY = py;
    }
  }
  return bestY;
}

function spawnCatalogItemAt(catalogItem, x, y, z) {
  const def = (catalogItem && Array.isArray(catalogItem.meshes))
    ? catalogItem
    : furnitureTemplateMap.get(catalogItem.id);
  if (!def) return null;
  pushUndoSnapshot();
  const instanceId = `${def.id}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
  const grp = buildFurnitureItem(def, instanceId, def.name, true, def.id);
  grp.position.set(x, y, z);
  const isCtr = isCountertopItem(grp);
  const resolved = resolveWallMove(grp, x, z, true, grp.rotation.y, isCtr);
  const finalY = isCtr ? findSurfaceYAtWorldXZ(resolved.x, resolved.z, grp, grp) : y;
  grp.position.set(resolved.x, finalY, resolved.z);
  lastWallStatus = resolved.hitWall ? ' · Wall Stop' : (resolved.snapped ? ' · Wall Snap' : '');
  selectFurniture(grp);
  autosaveLayout();
  return grp;
}

const catalogPanel = document.getElementById('catalog-panel');
const catalogSearch = document.getElementById('catalog-search');
const catalogList = document.getElementById('catalog-list');
const dragGhost = document.getElementById('drag-ghost');
const addItemBtn = document.getElementById('btn-add-item');
let activeCategory = 'All';
let draggingCatalogItem = null;
let catalogDragStart = null;

function setCatalogOpen(open) {
  if (open) clearPendingPlace();
  catalogPanel.classList.toggle('open', open);
  addItemBtn.classList.toggle('active', open);
  if (open && !isMobileViewport()) catalogSearch.focus();
}

addItemBtn.onclick = () => setCatalogOpen(!catalogPanel.classList.contains('open'));
document.getElementById('catalog-close').onclick = () => setCatalogOpen(false);

function renderCatalog() {
  const q = catalogSearch.value.trim().toLowerCase();
  catalogList.innerHTML = '';
  const filtered = CATALOG_ITEMS.filter((it) => {
    const catOk = activeCategory === 'All'
      || (activeCategory === 'Interactive' && INTERACTIVE_CATALOG_IDS.has(it.catalogId))
      || (activeCategory === 'Customizable' && Boolean(CUSTOMIZABLE_CATALOG_SPECS[it.catalogId]))
      || it.category === activeCategory;
    if (!catOk) return false;
    if (!q) return true;
    return (it.name + ' ' + it.tags + ' ' + it.category).toLowerCase().includes(q);
  });

  if (filtered.length === 0) {
    catalogList.innerHTML = '<div style="grid-column:1/-1;color:var(--muted);font-size:11.5px;padding:10px 2px;">No matching items found.</div>';
    return;
  }

  filtered.forEach((it) => {
    const card = document.createElement('div');
    card.className = 'catalog-card';
    card.dataset.catalogId = it.catalogId;
    const isInteractive = INTERACTIVE_CATALOG_IDS.has(it.catalogId);
    const isCustom = Boolean(CUSTOMIZABLE_CATALOG_SPECS[it.catalogId]);
    const dots = [];
    if (isInteractive) dots.push('<span class="cat-interactive-dot" title="Interactive — click or press O to use"></span>');
    if (isCustom) dots.push('<span class="cat-custom-dot" title="Customizable — choose size or color before adding"></span>');
    const dotHtml = dots.length ? `<span class="cat-dots">${dots.join('')}</span>` : '';
    card.innerHTML = `<div class="catalog-card-name"><span>${it.name}</span>${dotHtml}</div><div class="catalog-card-meta">${it.sizeLabel}</div>`;
    card.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || isMobileViewport()) return;
      draggingCatalogItem = it;
      catalogDragStart = { x: e.clientX, y: e.clientY };
      dragGhost.textContent = isCustom ? `Customize & drop ${it.name}` : `Drop ${it.name} on counter or floor`;
      dragGhost.style.left = e.clientX + 'px';
      dragGhost.style.top = e.clientY + 'px';
    });
    card.addEventListener('click', () => {
      if (!isMobileViewport()) return;
      if (isCustom) {
        openCustomizeModal(it, null);
        return;
      }
      setCatalogOpen(false);
      setPendingPlaceItem(it);
    });
    catalogList.appendChild(card);
  });
}

// Customization Modal for Orange-Dot Catalog Items
const customModalEl = document.getElementById('custom-item-modal');
const customModalTitle = document.getElementById('custom-modal-title');
const customModalBody = document.getElementById('custom-modal-body');
let pendingCustomCtx = null;

function closeCustomizeModal() {
  customModalEl.classList.remove('open');
  pendingCustomCtx = null;
}

const CAR_SUGGESTIONS = [
  'Tesla Model Y', 'Tesla Model 3', 'Tesla Model X', 'Tesla Cybertruck',
  'Toyota RAV4', 'Toyota Camry', 'Honda CR-V', 'Honda Civic', 'Honda Odyssey',
  'Ford F-150', 'Ford Mustang', 'Porsche 911', 'BMW X5', 'Rivian R1S', 'Jeep Wrangler'
];
function classifyCarBodyStyle(rawName) {
  const s = String(rawName || '').toLowerCase();
  if (/cybertruck|f-?150|f-?250|tacoma|tundra|silverado|ram\b|r1t|pickup|truck|sierra|ranger|gladiator/.test(s)) return 'truck';
  if (/model\s*[yx]|rav4|cr-?v|x[357]|q[578]|r1s|wrangler|jeep|bronco|suburban|tahoe|yukon|explorer|highlander|pilot|telluride|palisade|defender|cayenne|macan|escalade|outback|forester|suv|crossover/.test(s)) return 'suv';
  if (/911|corvette|ferrari|lamborghini|mustang|camaro|supra|miata|roadster|mclaren|bugatti|gt-?r|challenger|charger|coupe|sports/.test(s)) return 'sports';
  if (/odyssey|sienna|pacifica|carnival|sprinter|minivan|\bvan\b/.test(s)) return 'minivan';
  return 'sedan';
}

function openCustomizeModal(item, dropPoint) {
  const spec = CUSTOMIZABLE_CATALOG_SPECS[item.catalogId];
  if (!spec) return;
  const vals = {};
  if (spec.dims) spec.dims.forEach((d) => { vals[d.key] = d.val; });
  const state = {
    item,
    spec,
    dropPoint,
    vals,
    swatchIdx: 0,
    carModel: ''
  };
  pendingCustomCtx = state;
  customModalTitle.textContent = `Customize ${item.name}`;
  customModalBody.innerHTML = '';

  if (spec.carModelInput) {
    const row = document.createElement('div');
    row.className = 'custom-field-row';
    const styleBadge = document.createElement('strong');
    styleBadge.textContent = 'Sedan';
    const head = document.createElement('div');
    head.className = 'custom-field-head';
    head.innerHTML = '<span>Car Brand &amp; Model</span>';
    head.appendChild(styleBadge);

    const dlId = 'car-model-datalist';
    let dl = document.getElementById(dlId);
    if (!dl) {
      dl = document.createElement('datalist');
      dl.id = dlId;
      CAR_SUGGESTIONS.forEach((m) => {
        const opt = document.createElement('option');
        opt.value = m;
        dl.appendChild(opt);
      });
      document.body.appendChild(dl);
    }

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'catalog-search';
    inp.setAttribute('list', dlId);
    inp.placeholder = 'e.g., Tesla Model Y, Toyota Camry, Porsche 911...';
    inp.style.marginBottom = '0';
    inp.oninput = () => {
      state.carModel = inp.value.trim();
      const st = classifyCarBodyStyle(state.carModel);
      styleBadge.textContent = st === 'suv' ? 'SUV' : (st.charAt(0).toUpperCase() + st.slice(1));
    };
    row.appendChild(head);
    row.appendChild(inp);
    customModalBody.appendChild(row);
    setTimeout(() => inp.focus(), 40);
  }

  if (spec.dims) {
    spec.dims.forEach((d) => {
      const row = document.createElement('div');
      row.className = 'custom-field-row';
      const valSpan = document.createElement('strong');
      valSpan.textContent = `${d.val}${spec.unit === 'ft' ? "'" : '"'}`;
      const head = document.createElement('div');
      head.className = 'custom-field-head';
      head.innerHTML = `<span>${d.label}</span>`;
      head.appendChild(valSpan);
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(d.min);
      inp.max = String(d.max);
      inp.step = String(d.step);
      inp.value = String(d.val);
      inp.oninput = () => {
        state.vals[d.key] = Number(inp.value);
        valSpan.textContent = `${inp.value}${spec.unit === 'ft' ? "'" : '"'}`;
      };
      row.appendChild(head);
      row.appendChild(inp);
      customModalBody.appendChild(row);
    });
  }

  if (spec.swatches && spec.swatches.length) {
    const row = document.createElement('div');
    row.className = 'custom-field-row';
    const colorLbl = document.createElement('strong');
    colorLbl.textContent = spec.swatches[0].name;
    const head = document.createElement('div');
    head.className = 'custom-field-head';
    head.innerHTML = '<span>Color / Finish</span>';
    head.appendChild(colorLbl);
    const wrap = document.createElement('div');
    wrap.className = 'custom-swatches';
    spec.swatches.forEach((sw, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'custom-swatch' + (idx === 0 ? ' active' : '');
      btn.style.background = `rgb(${sw.rgb[0]}, ${sw.rgb[1]}, ${sw.rgb[2]})`;
      btn.title = sw.name;
      btn.onclick = () => {
        state.swatchIdx = idx;
        colorLbl.textContent = sw.name;
        wrap.querySelectorAll('.custom-swatch').forEach((b, j) => b.classList.toggle('active', j === idx));
      };
      wrap.appendChild(btn);
    });
    row.appendChild(head);
    row.appendChild(wrap);
    customModalBody.appendChild(row);
  }

  customModalEl.classList.add('open');
}

function buildCustomizedDef(item, spec, vals, swatch, carModel = '') {
  let sx = (spec.baseW && vals.w) ? (vals.w / spec.baseW) : 1;
  let sy = (spec.baseH && vals.h) ? (vals.h / spec.baseH) : 1;
  let sz = (spec.baseD && vals.d) ? (vals.d / spec.baseD) : 1;
  if (spec.carModelInput && carModel) {
    const style = classifyCarBodyStyle(carModel);
    if (style === 'suv')          { sx = 1.06; sy = 1.16; sz = 1.04; }
    else if (style === 'truck')   { sx = 1.12; sy = 1.24; sz = 1.18; }
    else if (style === 'sports')  { sx = 1.04; sy = 0.84; sz = 0.96; }
    else if (style === 'minivan') { sx = 1.08; sy = 1.22; sz = 1.12; }
  }
  // Clone & scale meshes; recolor primary (largest vertex count) mesh if a color swatch was chosen
  let primaryIdx = 0;
  let maxVerts = -1;
  item.meshes.forEach((m, idx) => {
    if (m.positions.length > maxVerts) { maxVerts = m.positions.length; primaryIdx = idx; }
  });
  const newMeshes = item.meshes.map((m, idx) => {
    const scaledPos = new Array(m.positions.length);
    for (let i = 0; i < m.positions.length; i += 3) {
      scaledPos[i]     = m.positions[i] * sx;
      scaledPos[i + 1] = m.positions[i + 1] * sy;
      scaledPos[i + 2] = m.positions[i + 2] * sz;
    }
    return {
      ...m,
      color: (swatch && idx === primaryIdx) ? swatch.rgb.slice() : m.color.slice(),
      positions: scaledPos
    };
  });
  const suffixParts = [];
  if (spec.dims && spec.dims.length) {
    const u = spec.unit === 'ft' ? "'" : '"';
    suffixParts.push(spec.dims.map((d) => `${vals[d.key]}${u}`).join('×'));
  }
  if (swatch) suffixParts.push(swatch.name);
  const baseName = (spec.carModelInput && carModel) ? carModel : item.name;
  return {
    ...item,
    name: suffixParts.length ? `${baseName} (${suffixParts.join(' · ')})` : baseName,
    meshes: newMeshes
  };
}

document.getElementById('custom-modal-close').onclick = closeCustomizeModal;
document.getElementById('custom-modal-cancel').onclick = closeCustomizeModal;
customModalEl.addEventListener('click', (e) => {
  if (e.target === customModalEl) closeCustomizeModal();
});
document.getElementById('custom-modal-add').onclick = () => {
  if (!pendingCustomCtx) return;
  const { item, spec, dropPoint, vals, swatchIdx, carModel } = pendingCustomCtx;
  const swatch = (spec.swatches && spec.swatches[swatchIdx]) || null;
  const customDef = buildCustomizedDef(item, spec, vals, swatch, carModel);
  closeCustomizeModal();
  if (isMobileViewport()) {
    setCatalogOpen(false);
    setPendingPlaceItem(customDef);
    return;
  }
  const rect = renderer.domElement.getBoundingClientRect();
  const pt = dropPoint || findSurfaceHit(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
  const placed = spawnCatalogItemAt(customDef, pt.x, pt.y, pt.z);
  if (placed) {
    setCatalogOpen(false);
    setMode('edit');
    showToast(`Placed ${customDef.name} — drag to adjust`);
  }
};

catalogSearch.addEventListener('input', renderCatalog);
document.querySelectorAll('.cat-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.cat-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    activeCategory = pill.dataset.cat;
    renderCatalog();
  });
});

window.addEventListener('pointermove', (e) => {
  if (!draggingCatalogItem || !catalogDragStart) return;
  const moved = Math.hypot(e.clientX - catalogDragStart.x, e.clientY - catalogDragStart.y);
  if (moved >= 6) {
    dragGhost.style.display = 'block';
    dragGhost.style.left = e.clientX + 'px';
    dragGhost.style.top = e.clientY + 'px';
  }
});

window.addEventListener('pointerup', (e) => {
  if (!draggingCatalogItem || !catalogDragStart) return;
  const item = draggingCatalogItem;
  const moved = Math.hypot(e.clientX - catalogDragStart.x, e.clientY - catalogDragStart.y);
  draggingCatalogItem = null;
  catalogDragStart = null;
  dragGhost.style.display = 'none';

  const rect = renderer.domElement.getBoundingClientRect();
  const overCanvas =
    e.clientX >= rect.left && e.clientX <= rect.right &&
    e.clientY >= rect.top && e.clientY <= rect.bottom &&
    !catalogPanel.contains(e.target);

  if (moved >= 6 && overCanvas) {
    const hit = findSurfaceHit(e.clientX, e.clientY);
    if (CUSTOMIZABLE_CATALOG_SPECS[item.catalogId]) {
      openCustomizeModal(item, hit);
      return;
    }
    const placed = spawnCatalogItemAt(item, hit.x, hit.y, hit.z);
    if (placed) {
      setMode('edit');
      showToast(`Placed ${item.name} — drag to adjust`);
    }
  } else if (moved < 6) {
    if (CUSTOMIZABLE_CATALOG_SPECS[item.catalogId]) {
      openCustomizeModal(item, null);
      return;
    }
    // Click-to-place at center of current view (or floor/counter under view target)
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const hit = findSurfaceHit(cx, cy);
    const placed = spawnCatalogItemAt(item, hit.x, hit.y, hit.z);
    if (placed) {
      setMode('edit');
      showToast(`Added ${item.name} — drag to move`);
    }
  }
});

renderCatalog();

// Expose deterministic API for verification / scripting
window.__homeViewer = {
  serializeLayout,
  applyLayoutState,
  resetAllLayout,
  generateBinarySTL,
  selectFurnitureById,
  getFurnitureIds: () => Array.from(furnitureMap.keys()),
  getWallBoxesCount: () => WALL_BOXES.length,
  resolveWallMove,
  getCatalogCount: () => CATALOG_ITEMS.length,
  spawnCatalogItemAt: (catalogId, x, y, z) => {
    const it = CATALOG_ITEMS.find((c) => c.catalogId === catalogId);
    return it ? spawnCatalogItemAt(it, x, y, z) : null;
  },
  goToView,
  getViewKeys: () => Object.keys(VIEWS),
  setMode,
  setWalkStyle,
  getWalkStyle: () => walkStyle,
  respawnAtEntrance,
  getAvatarState: () => ({ x: avatar.x, z: avatar.z, yaw: avatar.yaw, room: currentRoomName }),
  setTouchPadVisible: (v) => { forceTouchPad = !!v; updatePlayHUD(); },
  resolveAvatarMove,
  setSidebarCollapsed,
  isSidebarCollapsed: () => sidebarEl.classList.contains('collapsed'),
  undo,
  getUndoCount: () => undoStack.length
};

// Initialize Front Iso
VIEWS.isoFront();
applyOrbitImmediate();
updateUndoButtons();

// Animation Loop
const clock = new THREE.Clock();
const projVec = new THREE.Vector3();
const desiredCamPos = new THREE.Vector3();
const desiredCamTarget = new THREE.Vector3();
const lookTargetVec = new THREE.Vector3();
const compassDirVec = new THREE.Vector3();
const compassUpVec = new THREE.Vector3();
const compassDialEl = document.getElementById('compass-dial');
const compassReadoutEl = document.getElementById('compass-readout');
const COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
let lastCompassDeg = null;

function updateCompassHUD() {
  if (!compassDialEl || !compassReadoutEl) return;
  camera.getWorldDirection(compassDirVec);
  let hx = compassDirVec.x;
  let hz = compassDirVec.z;
  if (Math.hypot(hx, hz) < 0.08) {
    compassUpVec.set(0, 1, 0).applyQuaternion(camera.quaternion);
    hx = compassUpVec.x;
    hz = compassUpVec.z;
  }
  const headingDeg = ((Math.atan2(hx, -hz) * 180) / Math.PI + 360) % 360;
  const rounded = Math.round(headingDeg);
  if (rounded !== lastCompassDeg) {
    lastCompassDeg = rounded;
    compassDialEl.style.transform = `rotate(${-headingDeg.toFixed(1)}deg)`;
    const dirLabel = COMPASS_DIRS[Math.round(headingDeg / 45) % 8];
    compassReadoutEl.textContent = `Facing ${dirLabel}`;
  }
}

function applyFirstPersonLook(posVec, fwdX, fwdZ, pitch) {
  camera.position.copy(posVec);
  lookTargetVec.set(
    posVec.x + fwdX * Math.cos(pitch),
    posVec.y + Math.sin(pitch),
    posVec.z + fwdZ * Math.cos(pitch)
  );
  camera.lookAt(lookTargetVec);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  for (let i = 0; i < animatedFixtures.length; i++) {
    animatedFixtures[i].update(dt, elapsed);
  }

  if (mode === 'walk') {
    if (tourActive) {
      const keys = walk.keys;
      const userInput = keys['w'] || keys['a'] || keys['s'] || keys['d'] ||
        keys['arrowup'] || keys['arrowdown'] || keys['arrowleft'] || keys['arrowright'] ||
        keys['q'] || Math.hypot(joyState.x, joyState.y) > 0.05;
      if (userInput) {
        stopRoomTour();
      } else {
        const step = TOUR_STEPS[tourStepIdx];
        let moveNorm = 0;
        tourGoalLook.set(step.lx, step.ly, step.lz);

        // Smooth, natural angular turn speed matched to walking pace
        const targetYaw = Math.atan2(-(tourGoalLook.x - avatar.x), -(tourGoalLook.z - avatar.z));
        const lookDistH = Math.max(0.25, Math.hypot(tourGoalLook.x - avatar.x, tourGoalLook.z - avatar.z));
        const targetPitch = THREE.MathUtils.clamp(Math.atan2(tourGoalLook.y - 5.33, lookDistH), -0.85, 0.85);
        const dYaw = Math.atan2(Math.sin(targetYaw - avatar.yaw), Math.cos(targetYaw - avatar.yaw));
        const dPitch = targetPitch - avatar.pitch;
        const maxYawStep = 1.95 * tourSpeed * dt;
        const maxPitchStep = 1.35 * tourSpeed * dt;
        avatar.yaw += THREE.MathUtils.clamp(dYaw * Math.min(1, 3.2 * tourSpeed * dt), -maxYawStep, maxYawStep);
        avatar.pitch += THREE.MathUtils.clamp(dPitch * Math.min(1, 3.0 * tourSpeed * dt), -maxPitchStep, maxPitchStep);

        if (step.type === 'walk') {
          const dx = step.x - avatar.x;
          const dz = step.z - avatar.z;
          const dist = Math.hypot(dx, dz);
          const walkSpd = 5.4 * tourSpeed;
          if (dist > 0.14) {
            const mv = Math.min(dist, walkSpd * dt);
            avatar.x += (dx / dist) * mv;
            avatar.z += (dz / dist) * mv;
            moveNorm = 0.85;
          } else {
            avatar.x = step.x;
            avatar.z = step.z;
            tourStepIdx = (tourStepIdx + 1) % TOUR_STEPS.length;
            tourStepTimer = 0;
            tourActFired = false;
          }
          if (step.room) roomSelectEl.value = step.room;
        } else if (step.type === 'act') {
          // Wait until head has turned smoothly toward the door/object before reaching out
          if (Math.abs(dYaw) < 0.20 || tourActFired) {
            tourStepTimer += dt * tourSpeed;
            if (!tourActFired && tourStepTimer >= 0.18) {
              tourActFired = true;
              const actObj = tourActions.get(step.action);
              const fn = actObj && (actObj[step.method] || actObj.toggle);
              if (fn) {
                const ia = avatar.interactAnim;
                ia.active = true;
                ia.t = 0;
                ia.duration = 0.56 / Math.max(0.6, Math.min(1.6, tourSpeed));
                ia.triggered = false;
                ia.pendingFn = fn;
                ia.targetY = step.ly || 3.2;
              }
            }
            if (tourStepTimer >= (step.hold || 0.7) + 0.50) {
              tourStepIdx = (tourStepIdx + 1) % TOUR_STEPS.length;
              tourStepTimer = 0;
              tourActFired = false;
            }
          }
        }

        tourCurPos.set(avatar.x, 5.33, avatar.z);
        walk.pos.copy(tourCurPos);
        walk.yaw = avatar.yaw;
        walk.pitch = avatar.pitch;
        updateRoomBadge();
        updateAvatarMesh(dt, moveNorm);
        drawTourMinimap();

        if (walkStyle === 'third') {
          computeThirdPersonCam(desiredCamTarget, desiredCamPos);
          const camDamp = 1 - Math.exp(-8 * dt);
          avatar.camPos.lerp(desiredCamPos, camDamp);
          avatar.camTarget.lerp(desiredCamTarget, camDamp);
          camera.position.copy(avatar.camPos);
          camera.lookAt(avatar.camTarget);
          updateAutoXray();
        } else {
          applyFirstPersonLook(tourCurPos, -Math.sin(avatar.yaw), -Math.cos(avatar.yaw), avatar.pitch);
        }
      }
    }
    if (!tourActive && avatar.drivingCar && (walkStyle === 'third' || walkStyle === 'first')) {
      const car = avatar.drivingCar;
      const keys = walk.keys;
      const throttle = THREE.MathUtils.clamp(
        ((keys['w'] || keys['arrowup']) ? 1 : 0) - ((keys['arrowdown']) ? 1 : 0) + (-joyState.y),
        -1, 1
      );
      const steer = THREE.MathUtils.clamp(
        ((keys['a'] || keys['arrowleft']) ? 1 : 0) - ((keys['d'] || keys['arrowright']) ? 1 : 0) + (-joyState.x),
        -1, 1
      );
      const turbo = !!(keys['r'] || keys['shift']);
      const maxFwd = turbo ? 82.0 : 48.0;
      const maxRev = -24.0;
      if (throttle > 0) {
        avatar.carSpeed = Math.min(maxFwd, (avatar.carSpeed || 0) + (turbo ? 85 : 54) * throttle * dt);
      } else if (throttle < 0) {
        avatar.carSpeed = Math.max(maxRev, (avatar.carSpeed || 0) + 56 * throttle * dt);
      } else {
        // Smooth rolling friction
        avatar.carSpeed = (avatar.carSpeed || 0) * Math.exp(-3.2 * dt);
        if (Math.abs(avatar.carSpeed) < 0.15) avatar.carSpeed = 0;
      }
      const steerDir = avatar.carSpeed < -0.5 ? -1 : 1;
      const steerScale = Math.min(1.0, Math.abs(avatar.carSpeed) / 4.0 + 0.25);
      car.rotation.y += steer * steerDir * 1.95 * steerScale * dt;

      const carFwdX = Math.sin(car.rotation.y);
      const carFwdZ = Math.cos(car.rotation.y);
      const nextX = THREE.MathUtils.clamp(car.position.x + carFwdX * avatar.carSpeed * dt, -420, 480);
      const nextZ = THREE.MathUtils.clamp(car.position.z + carFwdZ * avatar.carSpeed * dt, -460, 440);
      // Block driving through house walls & closed garage/exterior doors
      let carBlocked = false;
      const carR = 3.2;
      for (let i = 0; i < AVATAR_OBS.length; i++) {
        const b = AVATAR_OBS[i];
        const topY = b.length >= 5 ? b[4] : 8.0;
        if (topY < 1.5) continue;
        const qx = Math.max(b[0], Math.min(nextX, b[1]));
        const qz = Math.max(b[2], Math.min(nextZ, b[3]));
        if (Math.hypot(nextX - qx, nextZ - qz) < carR) { carBlocked = true; break; }
      }
      if (!carBlocked) {
        for (let i = 0; i < doorObstacles.length; i++) {
          const d = doorObstacles[i];
          if (!d.isClosed || !d.isClosed()) continue;
          if (d.isSliding && d.getPanels) {
            const panels = d.getPanels();
            for (let p = 0; p < panels.length; p++) {
              const pn = panels[p];
              if (resolveCircleVsOBB(nextX, nextZ, carR, d.ox, d.oz, d.angle, pn[0], pn[1], pn[2], pn[3])) {
                carBlocked = true;
                break;
              }
            }
          }
          if (carBlocked) break;
        }
      }
      if (!carBlocked) {
        car.position.x = nextX;
        car.position.z = nextZ;
      } else {
        avatar.carSpeed *= -0.2;
      }
      // Spin all 4 wheels
      const wheels = car.userData.carWheels;
      if (wheels) {
        const spinDelta = (avatar.carSpeed * dt) / 1.12;
        for (let i = 0; i < wheels.length; i++) wheels[i].rotation.x += spinDelta;
      }

      avatar.x = car.position.x;
      avatar.z = car.position.z;
      avatar.y = car.position.y + 1.1;
      avatar.yaw = car.rotation.y + Math.PI;
      avatarGroup.visible = false; // Seated inside cabin
      walk.pos.set(car.position.x + carFwdX * 0.6, car.position.y + 3.65, car.position.z + carFwdZ * 0.6);
      walk.yaw = avatar.yaw;
      walk.pitch = avatar.pitch;
      updateRoomBadge();
      drawTourMinimap();

      if (walkStyle === 'third') {
        desiredCamTarget.set(car.position.x + carFwdX * 4.5, car.position.y + 3.2, car.position.z + carFwdZ * 4.5);
        desiredCamPos.set(car.position.x - carFwdX * 17.5, car.position.y + 6.8, car.position.z - carFwdZ * 17.5);
        const camDamp = 1 - Math.exp(-8 * dt);
        avatar.camPos.lerp(desiredCamPos, camDamp);
        avatar.camTarget.lerp(desiredCamTarget, camDamp);
        camera.position.copy(avatar.camPos);
        camera.lookAt(avatar.camTarget);
      } else {
        applyFirstPersonLook(walk.pos, carFwdX, carFwdZ, avatar.pitch);
      }
    } else if (!tourActive && (walkStyle === 'third' || walkStyle === 'first')) {
      const keys = walk.keys;
      const fwd = THREE.MathUtils.clamp(
        ((keys['w'] || keys['arrowup']) ? 1 : 0) - ((keys['arrowdown']) ? 1 : 0) + (-joyState.y),
        -1, 1
      );
      const turn = THREE.MathUtils.clamp(
        ((keys['a'] || keys['arrowleft']) ? 1 : 0) - ((keys['d'] || keys['arrowright']) ? 1 : 0) + (-joyState.x),
        -1, 1
      );
      const strafe = keys['q'] ? -1 : 0;

      if (avatar.isSitting && (Math.abs(fwd) > 0.1 || Math.abs(strafe) > 0.1)) {
        standUpFromSeat();
      }

      if (avatar.isSitting) {
        if (turn !== 0) {
          const candYaw = avatar.yaw + turn * 2.0 * dt;
          const baseYaw = typeof avatar.seatBaseYaw === 'number' ? avatar.seatBaseYaw : avatar.yaw;
          let rel = candYaw - baseYaw;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          const maxTurn = 0.68; // ~±39° natural seated torso turn
          if (Math.abs(rel) <= maxTurn && !seatedLegsCollideAtYaw(candYaw)) {
            avatar.yaw = candYaw;
          }
        }
      } else {
        avatar.yaw += turn * 2.2 * dt;
      }

      let actualMoveSpeed = 0;
      if (!avatar.isSitting) {
        const fwdX = -Math.sin(avatar.yaw);
        const fwdZ = -Math.cos(avatar.yaw);
        const rightX = Math.cos(avatar.yaw);
        const rightZ = -Math.sin(avatar.yaw);

        const isFast = !!(keys['r'] || keys['shift']);
        const baseSpeed = isFast ? 12.5 : 7.0;
        const fwdSpeed = fwd < 0 ? baseSpeed * 0.75 : baseSpeed;
        const moveDx = (fwdX * fwd * fwdSpeed + rightX * strafe * baseSpeed * 0.85) * dt;
        const moveDz = (fwdZ * fwd * fwdSpeed + rightZ * strafe * baseSpeed * 0.85) * dt;

        if (Math.abs(moveDx) > 1e-6 || Math.abs(moveDz) > 1e-6) {
          const prevX = avatar.x;
          const prevZ = avatar.z;
          const res = resolveAvatarMove(prevX, prevZ, prevX + moveDx, prevZ + moveDz, AVATAR_RADIUS);
          avatar.x = res.x;
          avatar.z = res.z;
          const actualDist = Math.hypot(avatar.x - prevX, avatar.z - prevZ);
          actualMoveSpeed = dt > 1e-5 ? Math.min(2.2, actualDist / (7.0 * dt)) : 0;
        } else {
          // Even while standing still, resolve live swinging doors so an opening door physically pushes the avatar
          const pushed = pushCircleOutOfWallBoxes(avatar.x, avatar.z, AVATAR_RADIUS, avatar.y);
          avatar.x = pushed.x;
          avatar.z = pushed.z;
        }

        const curGroundY = getAvatarSupportY(avatar.x, avatar.z, avatar.y);
        if (avatar.y > curGroundY || avatar.vy > 0) {
          const prevY = avatar.y;
          avatar.y += avatar.vy * dt;
          avatar.vy -= 32.2 * dt;
          if (avatar.vy > 0) {
            const maxY = getAvatarCeilingY(avatar.x, avatar.z, prevY);
            if (avatar.y > maxY) {
              avatar.y = maxY;
              avatar.vy = 0;
            }
          }
          const landY = getAvatarSupportY(avatar.x, avatar.z, Math.max(prevY, avatar.y));
          if (avatar.y <= landY) {
            avatar.y = landY;
            avatar.vy = 0;
          }
        } else {
          avatar.y = curGroundY;
          avatar.vy = 0;
        }
      }

      const eyeH = avatar.isSitting ? 3.55 : 5.33;
      walk.pos.set(avatar.x, eyeH + (avatar.isSitting ? Math.max(0, avatar.y - 1.35) : avatar.y), avatar.z);
      walk.yaw = avatar.yaw;
      walk.pitch = avatar.pitch;
      updateRoomBadge();
      updateAvatarMesh(dt, actualMoveSpeed);
      drawTourMinimap();

      if (walkStyle === 'third') {
        computeThirdPersonCam(desiredCamTarget, desiredCamPos);
        const camDamp = 1 - Math.exp(-12 * dt);
        avatar.camPos.lerp(desiredCamPos, camDamp);
        avatar.camTarget.lerp(desiredCamTarget, camDamp);
        camera.position.copy(avatar.camPos);
        camera.lookAt(avatar.camTarget);
        updateAutoXray();
      } else {
        applyFirstPersonLook(walk.pos, fwdX, fwdZ, avatar.pitch);
      }
    } else {
      const keys = walk.keys;
      const speed = ((keys['r'] || keys['shift']) ? 20 : 9) * dt;
      if (Math.abs(joyState.x) > 0) {
        walk.yaw += (-joyState.x) * 2.2 * dt;
      }
      const fwdX = -Math.sin(walk.yaw);
      const fwdZ = -Math.cos(walk.yaw);
      const rightX = Math.cos(walk.yaw);
      const rightZ = -Math.sin(walk.yaw);

      const flyFwd = THREE.MathUtils.clamp(
        ((keys['w'] || keys['arrowup']) ? 1 : 0) - ((keys['s'] || keys['arrowdown']) ? 1 : 0) + (-joyState.y),
        -1, 1
      );
      const flyStrafe = ((keys['d'] || keys['arrowright']) ? 1 : 0) - ((keys['a'] || keys['arrowleft']) ? 1 : 0);

      walk.pos.x += (fwdX * flyFwd + rightX * flyStrafe) * speed;
      walk.pos.z += (fwdZ * flyFwd + rightZ * flyStrafe) * speed;
      if (keys['q']) walk.pos.y = Math.max(1.5, walk.pos.y - speed * 0.6);

      avatar.x = walk.pos.x;
      avatar.z = walk.pos.z;
      avatar.yaw = walk.yaw;
      updateRoomBadge();
      drawTourMinimap();
      avatar.yaw = walk.yaw;
      avatar.pitch = walk.pitch;
      updateRoomBadge();
      updateAvatarMesh(dt, 0);

      applyFirstPersonLook(walk.pos, fwdX, fwdZ, walk.pitch);
    }
  } else {
    const damp = 1 - Math.exp(-10 * dt);
    orbit.target.lerp(orbit.targetGoal, damp);
    orbit.radius += (orbit.radiusGoal - orbit.radius) * damp;
    orbit.theta += (orbit.thetaGoal - orbit.theta) * damp;
    orbit.phi += (orbit.phiGoal - orbit.phi) * damp;

    const sinP = Math.sin(orbit.phi);
    camera.position.set(
      orbit.target.x + orbit.radius * sinP * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * Math.cos(orbit.phi),
      orbit.target.z + orbit.radius * sinP * Math.cos(orbit.theta)
    );
    camera.lookAt(orbit.target);
  }

  if (selBox.visible && selectedItem) {
    selBox.update();
  }

  if (showLabels) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const hideNearAvatar = (mode === 'walk' && walkStyle !== 'fly');
    labelEls.forEach(({ el, pos }) => {
      if (hideNearAvatar && Math.hypot(pos.x - avatar.x, pos.z - avatar.z) < 6.5) {
        el.style.display = 'none';
        return;
      }
      projVec.copy(pos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        el.style.display = 'none';
      } else {
        const sx = (projVec.x * 0.5 + 0.5) * w;
        const sy = (-projVec.y * 0.5 + 0.5) * h;
        el.style.display = 'block';
        el.style.left = sx + 'px';
        el.style.top = sy + 'px';
      }
    });
  }

  if (showDimensions) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    dimLabelEls.forEach(({ el, pos }) => {
      projVec.copy(pos).project(camera);
      if (projVec.z > 1 || projVec.z < -1) {
        el.style.display = 'none';
      } else {
        el.style.display = 'block';
        el.style.left = ((projVec.x * 0.5 + 0.5) * w) + 'px';
        el.style.top = ((-projVec.y * 0.5 + 0.5) * h) + 'px';
      }
    });
  }

  updateCompassHUD();
  if (typeof updatePianoPerformance === 'function') updatePianoPerformance(dt);
  if (typeof updateMultiFloorFrame === 'function') updateMultiFloorFrame();
  renderer.render(scene, camera);
}

