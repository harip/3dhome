// Raycasting & Furniture Dragging
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const planeHit = new THREE.Vector3();
const dragOffset = new THREE.Vector3();
const panFwdVec = new THREE.Vector3();
const panRightVec = new THREE.Vector3();
const panUpVec = new THREE.Vector3();

function panOrbitTarget(dx, dy) {
  const panSpeed = orbit.radiusGoal * 0.0014;
  camera.getWorldDirection(panFwdVec);
  panRightVec.crossVectors(panFwdVec, camera.up).normalize();
  panUpVec.crossVectors(panRightVec, panFwdVec).normalize();
  orbit.targetGoal.addScaledVector(panRightVec, -dx * panSpeed);
  orbit.targetGoal.addScaledVector(panUpVec, dy * panSpeed);
}

function getRaycastableFurnitureMeshes() {
  if (!furnitureRootGroup.visible) return [];
  const list = [];
  furnitureMap.forEach((grp) => {
    if (!grp.visible) return;
    grp.traverse((child) => {
      if (child.isMesh) list.push(child);
    });
  });
  return list;
}

function raycastFurniture(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const hits = raycaster.intersectObjects(getRaycastableFurnitureMeshes(), false);
  return hits.length > 0 ? hits[0] : null;
}

let draggingCamera = false;
let draggingFurniture = false;
let dragMoved = false;
let pendingDragUndo = null;
let draggingSwitchRoot = null;
let draggingSwitchClickFn = null;
let switchDragMoved = false;
const _swNormalMat = new THREE.Matrix3();
const _swWorldNormal = new THREE.Vector3();
const _swPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -4.0);
const _swHit = new THREE.Vector3();

function raycastLightSwitch(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const swMeshes = interactiveHitMeshes.filter((m) => {
    if (!m.userData || !m.userData.isLightSwitch) return false;
    for (let p = m; p; p = p.parent) { if (!p.visible) return false; }
    return true;
  });
  const hits = raycaster.intersectObjects(swMeshes, false);
  return hits.length > 0 ? hits[0] : null;
}

function snapSwitchToWallAtPointer(swRoot, clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);

  // 1. Direct raycast against visible vertical wall faces
  const visWalls = (typeof structWallMeshes !== 'undefined')
    ? structWallMeshes.filter((m) => {
        for (let p = m; p; p = p.parent) { if (!p.visible) return false; }
        return true;
      })
    : [];
  const wallHits = raycaster.intersectObjects(visWalls, false);
  for (let i = 0; i < wallHits.length; i++) {
    const h = wallHits[i];
    if (!h.face) continue;
    _swNormalMat.getNormalMatrix(h.object.matrixWorld);
    _swWorldNormal.copy(h.face.normal).applyMatrix3(_swNormalMat).normalize();
    if (Math.abs(_swWorldNormal.y) < 0.35) {
      const lenXZ = Math.hypot(_swWorldNormal.x, _swWorldNormal.z) || 1;
      const nx = _swWorldNormal.x / lenXZ;
      const nz = _swWorldNormal.z / lenXZ;
      const clampedY = THREE.MathUtils.clamp(h.point.y, 1.8, 6.6);
      swRoot.position.set(h.point.x + nx * 0.018, clampedY, h.point.z + nz * 0.018);
      swRoot.rotation.y = Math.atan2(nx, nz);
      return true;
    }
  }

  // 2. Fallback: project onto nearest full-height WALL_BOXES face
  _swPlane.constant = -swRoot.position.y;
  if (raycaster.ray.intersectPlane(_swPlane, _swHit) && typeof WALL_BOXES !== 'undefined') {
    let bestD = Infinity, bx = swRoot.position.x, bz = swRoot.position.z, bnx = 0, bnz = 1;
    for (let i = 0; i < WALL_BOXES.length; i++) {
      const wb = WALL_BOXES[i];
      if ((wb[4] || 0) < 6.5) continue;
      const x0 = wb[0], x1 = wb[1], z0 = wb[2], z1 = wb[3];
      const cx = THREE.MathUtils.clamp(_swHit.x, x0, x1);
      const cz = THREE.MathUtils.clamp(_swHit.z, z0, z1);
      const cands = [
        [x0, cz, -1, 0],
        [x1, cz,  1, 0],
        [cx, z0,  0, -1],
        [cx, z1,  0,  1]
      ];
      for (let c = 0; c < cands.length; c++) {
        const [px, pz, nx, nz] = cands[c];
        const d = Math.hypot(_swHit.x - px, _swHit.z - pz);
        if (d < bestD) {
          bestD = d; bx = px; bz = pz; bnx = nx; bnz = nz;
        }
      }
    }
    if (bestD < 12) {
      swRoot.position.set(bx + bnx * 0.018, swRoot.position.y, bz + bnz * 0.018);
      swRoot.rotation.y = Math.atan2(bnx, bnz);
      return true;
    }
  }
  return false;
}
let movedBeyondClick = false;
let pointerDownX = 0, pointerDownY = 0;
let dragButton = 0;
let lastX = 0, lastY = 0;

const activePointers = new Map();
let prevPinchDist = null;
let prevMidX = 0, prevMidY = 0;

function getTwoPointerMetrics() {
  const pts = Array.from(activePointers.values());
  return {
    dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
    midX: (pts[0].x + pts[1].x) * 0.5,
    midY: (pts[0].y + pts[1].y) * 0.5
  };
}

function finishFurnitureDrag() {
  if (!draggingFurniture) return;
  if (dragMoved && pendingDragUndo) {
    undoStack.push(pendingDragUndo);
    if (undoStack.length > 40) undoStack.shift();
    updateUndoButtons();
    autosaveLayout();
  }
  draggingFurniture = false;
  pendingDragUndo = null;
  dragMoved = false;
  renderer.domElement.style.cursor = mode === 'edit' ? 'grab' : 'default';
}

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
renderer.domElement.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { renderer.domElement.setPointerCapture(e.pointerId); } catch (_) {}

  if (activePointers.size === 2) {
    finishFurnitureDrag();
    draggingSwitchRoot = null;
    draggingSwitchClickFn = null;
    switchDragMoved = false;
    draggingCamera = true;
    movedBeyondClick = true;
    const m = getTwoPointerMetrics();
    prevPinchDist = m.dist;
    prevMidX = m.midX;
    prevMidY = m.midY;
    return;
  }
  if (activePointers.size > 2) return;

  pointerDownX = e.clientX;
  pointerDownY = e.clientY;
  movedBeyondClick = false;
  lastX = e.clientX;
  lastY = e.clientY;
  dragButton = e.button;

  if ((mode === 'orbit' || mode === 'edit') && !pendingPlaceCatalogItem && e.button === 0 && !e.shiftKey) {
    const swHit = raycastLightSwitch(e.clientX, e.clientY);
    if (swHit && swHit.object.userData.switchRoot) {
      draggingSwitchRoot = swHit.object.userData.switchRoot;
      draggingSwitchClickFn = swHit.object.userData.onInteractiveClick || null;
      switchDragMoved = false;
      renderer.domElement.style.cursor = 'grabbing';
      return;
    }
  }

  if (mode === 'edit' && !pendingPlaceCatalogItem && e.button === 0 && !e.shiftKey) {
    const hit = raycastFurniture(e.clientX, e.clientY);
    if (hit && hit.object.userData.furnitureRoot) {
      const root = hit.object.userData.furnitureRoot;
      selectFurniture(root);
      pendingDragUndo = serializeLayout();
      dragMoved = false;
      draggingFurniture = true;

      dragPlane.set(new THREE.Vector3(0, 1, 0), -root.position.y);
      if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
        dragOffset.copy(root.position).sub(planeHit);
      } else {
        dragOffset.set(0, 0, 0);
      }
      renderer.domElement.style.cursor = 'grabbing';
      return;
    }
  }

  if (mode === 'cost' && costTool === 'rect' && e.button === 0 && !e.shiftKey) {
    costBoxDragging = true;
    costBoxStartX = e.clientX;
    costBoxStartY = e.clientY;
    costMarqueeEl.style.left = e.clientX + 'px';
    costMarqueeEl.style.top = e.clientY + 'px';
    costMarqueeEl.style.width = '0px';
    costMarqueeEl.style.height = '0px';
    costMarqueeEl.style.display = 'block';
    return;
  }

  draggingCamera = true;
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  if (costBoxDragging && activePointers.size === 1) {
    const left = Math.min(costBoxStartX, e.clientX);
    const top = Math.min(costBoxStartY, e.clientY);
    const w = Math.abs(e.clientX - costBoxStartX);
    const h = Math.abs(e.clientY - costBoxStartY);
    costMarqueeEl.style.left = left + 'px';
    costMarqueeEl.style.top = top + 'px';
    costMarqueeEl.style.width = w + 'px';
    costMarqueeEl.style.height = h + 'px';
    return;
  }

  if (activePointers.size >= 2) {
    if (activePointers.size === 2) {
      const { dist, midX, midY } = getTwoPointerMetrics();
      if (prevPinchDist !== null && dist > 1 && prevPinchDist > 1) {
        const pinchFactor = prevPinchDist / dist;
        if (mode === 'walk') {
          if (walkStyle === 'third') {
            avatar.thirdDist = THREE.MathUtils.clamp(avatar.thirdDist * pinchFactor, 3.5, 16);
          }
        } else {
          orbit.radiusGoal = THREE.MathUtils.clamp(orbit.radiusGoal * pinchFactor, 8, 160);
          panOrbitTarget(midX - prevMidX, midY - prevMidY);
        }
      }
      prevPinchDist = dist;
      prevMidX = midX;
      prevMidY = midY;
    }
    return;
  }

  if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) >= 5) {
    movedBeyondClick = true;
  }

  if (draggingSwitchRoot) {
    if (movedBeyondClick) {
      if (snapSwitchToWallAtPointer(draggingSwitchRoot, e.clientX, e.clientY)) {
        switchDragMoved = true;
      }
    }
    return;
  }

  if (draggingFurniture && selectedItem) {
    const isCtr = isCountertopItem(selectedItem);
    if (isCtr) {
      const surf = findSurfaceHit(e.clientX, e.clientY, selectedItem);
      let nextX = surf.x;
      let nextZ = surf.z;
      if (e.shiftKey) {
        nextX = Math.round(nextX * 2) / 2;
        nextZ = Math.round(nextZ * 2) / 2;
      }
      const res = resolveWallMove(selectedItem, nextX, nextZ, !e.shiftKey, selectedItem.rotation.y, true);
      const finalY = findSurfaceYAtWorldXZ(res.x, res.z, selectedItem, selectedItem);
      lastWallStatus = res.hitWall ? ' · Wall Stop' : (res.snapped ? ' · Wall Snap' : '');
      if (Math.abs(res.x - selectedItem.position.x) > 1e-4 ||
          Math.abs(res.z - selectedItem.position.z) > 1e-4 ||
          Math.abs(finalY - selectedItem.position.y) > 1e-4) {
        dragMoved = true;
      }
      selectedItem.position.set(res.x, finalY, res.z);
      updateInspector();
      return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
      let nextX = planeHit.x + dragOffset.x;
      let nextZ = planeHit.z + dragOffset.z;
      if (e.shiftKey) {
        nextX = Math.round(nextX * 2) / 2;
        nextZ = Math.round(nextZ * 2) / 2;
      }
      const res = resolveWallMove(selectedItem, nextX, nextZ, !e.shiftKey, selectedItem.rotation.y, false);
      lastWallStatus = res.hitWall ? ' · Wall Stop' : (res.snapped ? ' · Wall Snap' : '');
      if (Math.abs(res.x - selectedItem.position.x) > 1e-4 || Math.abs(res.z - selectedItem.position.z) > 1e-4) {
        dragMoved = true;
      }
      selectedItem.position.x = res.x;
      selectedItem.position.z = res.z;
      updateInspector();
    }
    return;
  }

  if (draggingCamera) {
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (mode === 'walk') {
      walk.yaw -= dx * 0.0045;
      walk.pitch = THREE.MathUtils.clamp(walk.pitch - dy * 0.0045, -1.2, 1.2);
      avatar.yaw = walk.yaw;
      avatar.pitch = walk.pitch;
    } else {
      const isPan = dragButton === 2 || e.shiftKey;
      if (isPan) {
        panOrbitTarget(dx, dy);
      } else {
        orbit.thetaGoal -= dx * 0.007;
        orbit.phiGoal = THREE.MathUtils.clamp(orbit.phiGoal - dy * 0.007, 0.02, Math.PI / 2 - 0.03);
      }
    }
    return;
  }

  if (mode === 'edit') {
    const hover = raycastLightSwitch(e.clientX, e.clientY) || raycastFurniture(e.clientX, e.clientY);
    renderer.domElement.style.cursor = hover ? 'grab' : 'default';
  } else if ((mode === 'orbit' || mode === 'walk') && interactiveHitMeshes.length) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const ih = raycaster.intersectObjects(interactiveHitMeshes, false);
    if (ih.length && mode === 'orbit' && ih[0].object.userData && ih[0].object.userData.isLightSwitch) {
      renderer.domElement.style.cursor = 'grab';
    } else {
      renderer.domElement.style.cursor = ih.length ? 'pointer' : 'default';
    }
  }
});

function handleCanvasPointerEnd(e, isCancel) {
  const hadMulti = activePointers.size >= 2;
  activePointers.delete(e.pointerId);
  try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (_) {}

  if (activePointers.size < 2) {
    prevPinchDist = null;
  }
  if (activePointers.size === 1) {
    const rem = activePointers.values().next().value;
    lastX = rem.x;
    lastY = rem.y;
    movedBeyondClick = true;
    draggingCamera = true;
    return;
  }

  if (draggingSwitchRoot) {
    const sw = draggingSwitchRoot;
    const fn = draggingSwitchClickFn;
    const moved = switchDragMoved;
    draggingSwitchRoot = null;
    draggingSwitchClickFn = null;
    switchDragMoved = false;
    renderer.domElement.style.cursor = 'default';
    if (!moved && !isCancel && !hadMulti && fn) {
      fn();
    } else if (moved) {
      if (typeof saveLightSwitchPositions === 'function') saveLightSwitchPositions();
      showToast(`Moved ${sw.userData.switchLabel || ''} Light Switch`);
    }
  } else if (costBoxDragging) {
    costBoxDragging = false;
    costMarqueeEl.style.display = 'none';
    if (!isCancel && !hadMulti) {
      const dragDist = Math.hypot(e.clientX - costBoxStartX, e.clientY - costBoxStartY);
      if (dragDist >= 8) {
        addRectCostSelection(costBoxStartX, costBoxStartY, e.clientX, e.clientY);
      } else {
        handleCostCanvasClick(e.clientX, e.clientY);
      }
    }
  } else if (draggingFurniture) {
    finishFurnitureDrag();
  } else if (pendingPlaceCatalogItem && !isCancel && !hadMulti && draggingCamera && !movedBeyondClick && e.button === 0) {
    const item = pendingPlaceCatalogItem;
    clearPendingPlace();
    const hit = findSurfaceHit(e.clientX, e.clientY);
    const placed = spawnCatalogItemAt(item, hit.x, hit.y, hit.z);
    if (placed) {
      setMode('edit');
      showToast(`Placed ${item.name} — drag to adjust`);
    }
  } else if (!isCancel && !hadMulti && draggingCamera && !movedBeyondClick && e.button === 0 && mode === 'cost') {
    handleCostCanvasClick(e.clientX, e.clientY);
  } else if (!isCancel && !hadMulti && draggingCamera && !movedBeyondClick && e.button === 0 && (mode === 'edit' || mode === 'orbit' || mode === 'walk')) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const iHits = raycaster.intersectObjects(interactiveHitMeshes, false);
    if (iHits.length && iHits[0].object.userData.onInteractiveClick) {
      iHits[0].object.userData.onInteractiveClick();
    } else if (mode === 'edit' || mode === 'orbit') {
      const hit = raycastFurniture(e.clientX, e.clientY);
      if (hit && hit.object.userData.furnitureRoot) {
        selectFurniture(hit.object.userData.furnitureRoot);
      } else if (mode === 'edit') {
        selectFurniture(null);
      }
    }
  }
  draggingCamera = false;
}

renderer.domElement.addEventListener('pointerup', (e) => handleCanvasPointerEnd(e, false));
renderer.domElement.addEventListener('pointercancel', (e) => handleCanvasPointerEnd(e, true));

renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (mode === 'walk') {
    if (walkStyle === 'third') {
      avatar.thirdDist = THREE.MathUtils.clamp(avatar.thirdDist * (1 + e.deltaY * 0.0011), 3.5, 16);
    } else {
      const step = -e.deltaY * 0.015;
      const nx = walk.pos.x - Math.sin(walk.yaw) * step;
      const nz = walk.pos.z - Math.cos(walk.yaw) * step;
      if (walkStyle === 'first') {
        const res = resolveAvatarMove(avatar.x, avatar.z, nx, nz, AVATAR_RADIUS);
        avatar.x = res.x;
        avatar.z = res.z;
        walk.pos.x = res.x;
        walk.pos.z = res.z;
        updateRoomBadge();
      } else {
        walk.pos.x = nx;
        walk.pos.z = nz;
      }
    }
  } else {
    orbit.radiusGoal = THREE.MathUtils.clamp(orbit.radiusGoal * (1 + e.deltaY * 0.0011), 8, 160);
  }
}, { passive: false });

// Virtual Thumb Joystick Events
function updateJoystickFromPointer(clientX, clientY) {
  const rect = joyBaseEl.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > joyState.maxR && dist > 0) {
    const s = joyState.maxR / dist;
    dx *= s;
    dy *= s;
  }
  joyKnobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  const nx = dx / joyState.maxR;
  const ny = dy / joyState.maxR;
  const mag = Math.hypot(nx, ny);
  if (mag < 0.14) {
    joyState.x = 0;
    joyState.y = 0;
  } else {
    const rescaled = Math.min(1, (mag - 0.14) / (1 - 0.14));
    joyState.x = (nx / mag) * rescaled;
    joyState.y = (ny / mag) * rescaled;
  }
}

joyBaseEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  if (joyState.pointerId !== null) return;
  joyState.pointerId = e.pointerId;
  try { joyBaseEl.setPointerCapture(e.pointerId); } catch (_) {}
  updateJoystickFromPointer(e.clientX, e.clientY);
});
joyBaseEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyState.pointerId) return;
  e.preventDefault();
  e.stopPropagation();
  updateJoystickFromPointer(e.clientX, e.clientY);
});
function onJoyPointerEnd(e) {
  if (e.pointerId !== joyState.pointerId) return;
  e.stopPropagation();
  try { joyBaseEl.releasePointerCapture(e.pointerId); } catch (_) {}
  resetJoystick();
}
joyBaseEl.addEventListener('pointerup', onJoyPointerEnd);
joyBaseEl.addEventListener('pointercancel', onJoyPointerEnd);

// Furniture Inspector Actions
function rotateSelected(deg) {
  if (!selectedItem) return;
  pushUndoSnapshot();
  selectedItem.rotation.y += THREE.MathUtils.degToRad(deg);
  const free = findNearestFreeSpot(selectedItem, selectedItem.rotation.y);
  selectedItem.position.x = free.x;
  selectedItem.position.z = free.z;
  lastWallStatus = '';
  updateInspector();
  autosaveLayout();
}

function elevateSelected(inches) {
  if (!selectedItem) return;
  pushUndoSnapshot();
  selectedItem.position.y += inches / 12.0;
  lastWallStatus = '';
  updateInspector();
  autosaveLayout();
}

function nudgeSelected(dxFt, dzFt) {
  if (!selectedItem) return;
  pushUndoSnapshot();
  const isCtr = isCountertopItem(selectedItem);
  const res = resolveWallMove(selectedItem, selectedItem.position.x + dxFt, selectedItem.position.z + dzFt, false, selectedItem.rotation.y, isCtr);
  selectedItem.position.x = res.x;
  selectedItem.position.z = res.z;
  if (isCtr) {
    selectedItem.position.y = findSurfaceYAtWorldXZ(res.x, res.z, selectedItem, selectedItem);
  }
  lastWallStatus = res.hitWall ? ' · Wall Stop' : '';
  updateInspector();
  autosaveLayout();
}

function duplicateSelected() {
  if (!selectedItem) return;
  const srcId = selectedItem.userData.sourceId;
  const def = furnitureTemplateMap.get(srcId);
  if (!def) return;
  pushUndoSnapshot();
  const cloneId = `${srcId}_copy_${Date.now().toString(36)}_${Math.floor(Math.random() * 100)}`;
  const clone = buildFurnitureItem(def, cloneId, selectedItem.userData.name, true, srcId);
  clone.position.copy(selectedItem.position);
  clone.position.x += 1.5;
  clone.position.z += 1.5;
  clone.rotation.y = selectedItem.rotation.y;
  if (selectedItem.userData.isFloorCustomItem) {
    clone.userData.isFloorCustomItem = true;
    clone.userData.floorNum = selectedItem.userData.floorNum;
    clone.userData._baseLocalY = selectedItem.userData._baseLocalY !== undefined
      ? selectedItem.userData._baseLocalY
      : selectedItem.position.y;
  }
  selectFurniture(clone);
  autosaveLayout();
  showToast(`Duplicated ${def.name}`);
}

function hideSelected() {
  if (!selectedItem) return;
  pushUndoSnapshot();
  const name = selectedItem.userData.name;
  if (selectedItem.userData.isClone) {
    const id = selectedItem.userData.furnitureId;
    removeCloneGroup(selectedItem);
    furnitureMap.delete(id);
  } else {
    selectedItem.userData.userHidden = true;
    selectedItem.visible = false;
  }
  selectFurniture(null);
  autosaveLayout();
  showToast(`Removed ${name} (Undo to restore)`);
}

function scaleSelectedAxis(axis, factor) {
  if (!selectedItem) return;
  pushUndoSnapshot();
  selectedItem.scale[axis] = THREE.MathUtils.clamp(selectedItem.scale[axis] * factor, 0.25, 4.0);
  selBox.setFromObject(selectedItem);
  updateInspector();
  autosaveLayout();
}

function resetSelected() {
  if (!selectedItem) return;
  pushUndoSnapshot();
  const orig = selectedItem.userData.defaultOrigin;
  selectedItem.position.set(orig[0], orig[1], orig[2]);
  selectedItem.rotation.y = 0;
  selectedItem.scale.set(1, 1, 1);
  selBox.setFromObject(selectedItem);
  updateInspector();
  autosaveLayout();
}

document.getElementById('insp-rot-m90').onclick = () => rotateSelected(-90);
document.getElementById('insp-rot-m15').onclick = () => rotateSelected(-15);
document.getElementById('insp-rot-p15').onclick = () => rotateSelected(15);
document.getElementById('insp-rot-p90').onclick = () => rotateSelected(90);
document.getElementById('insp-y-down').onclick = () => elevateSelected(-3);
document.getElementById('insp-y-up').onclick = () => elevateSelected(3);
document.getElementById('insp-w-down').onclick = () => scaleSelectedAxis('x', 0.9);
document.getElementById('insp-w-up').onclick = () => scaleSelectedAxis('x', 1.1);
document.getElementById('insp-l-down').onclick = () => scaleSelectedAxis('z', 0.9);
document.getElementById('insp-l-up').onclick = () => scaleSelectedAxis('z', 1.1);
document.getElementById('insp-h-down').onclick = () => scaleSelectedAxis('y', 0.9);
document.getElementById('insp-h-up').onclick = () => scaleSelectedAxis('y', 1.1);
document.getElementById('insp-dup').onclick = duplicateSelected;
document.getElementById('insp-hide').onclick = hideSelected;
document.getElementById('insp-reset').onclick = resetSelected;
document.getElementById('insp-undo').onclick = undo;
document.getElementById('insp-done').onclick = () => selectFurniture(null);

// Collapsible Top Mode Navigation Bar (collapsed by default)
const NAV_KEY = 'home3d_nav_collapsed';
const modeBarEl = document.getElementById('mode-bar');
const toggleNavBtn = document.getElementById('btn-toggle-nav');
function setNavCollapsed(collapsed, persist = true) {
  if (!modeBarEl || !toggleNavBtn) return;
  modeBarEl.classList.toggle('collapsed', collapsed);
  toggleNavBtn.setAttribute('aria-expanded', String(!collapsed));
  toggleNavBtn.innerHTML = collapsed ? '&#x2630; Menu' : '&#x2715;';
  if (persist) {
    try { localStorage.setItem(NAV_KEY, collapsed ? '1' : '0'); } catch (_) {}
  }
}
if (toggleNavBtn) {
  toggleNavBtn.onclick = () => setNavCollapsed(!modeBarEl.classList.contains('collapsed'));
}
try {
  setNavCollapsed(localStorage.getItem(NAV_KEY) !== '0', false);
} catch (_) {
  setNavCollapsed(true, false);
}

// Collapsible Right Control Panel (collapsed by default)
const sidebarEl = document.getElementById('sidebar');
const collapseSidebarBtn = document.getElementById('btn-collapse-sidebar');
const expandSidebarBtn = document.getElementById('btn-expand-sidebar');
function syncMinimapSidebarOffset() {
  const mm = document.getElementById('tour-minimap');
  if (!mm || !sidebarEl) return;
  if (sidebarEl.classList.contains('collapsed')) {
    mm.classList.remove('sidebar-open');
    return;
  }
  const sbRect = sidebarEl.getBoundingClientRect();
  // Estimate minimap top edge (bottom: 54px, height ~148px-180px depending on tour progress bar)
  const mmHeight = mm.offsetHeight || 148;
  const mmTop = window.innerHeight - 54 - mmHeight;
  const overlapsVertically = (sbRect.bottom + 12) >= mmTop;
  mm.classList.toggle('sidebar-open', overlapsVertically);
}

function setSidebarCollapsed(collapsed, persist = true) {
  sidebarEl.classList.toggle('collapsed', collapsed);
  expandSidebarBtn.classList.toggle('visible', collapsed);
  collapseSidebarBtn.setAttribute('aria-expanded', String(!collapsed));
  expandSidebarBtn.setAttribute('aria-expanded', String(!collapsed));
  requestAnimationFrame(syncMinimapSidebarOffset);
  if (persist) {
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch (_) {}
  }
}
collapseSidebarBtn.onclick = () => setSidebarCollapsed(true);
expandSidebarBtn.onclick = () => setSidebarCollapsed(false);
sidebarEl.querySelectorAll('details.ctrl-section').forEach((det) => {
  det.addEventListener('toggle', () => requestAnimationFrame(syncMinimapSidebarOffset));
});
window.addEventListener('resize', syncMinimapSidebarOffset);
try {
  setSidebarCollapsed(localStorage.getItem(SIDEBAR_KEY) !== '0', false);
} catch (_) {
  setSidebarCollapsed(true, false);
}

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();

  if ((e.metaKey || e.ctrlKey) && k === 's') {
    e.preventDefault();
    saveLayoutToFile();
    return;
  }
  if ((e.metaKey || e.ctrlKey) && k === 'z') {
    e.preventDefault();
    undo();
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'p') {
    setSidebarCollapsed(!sidebarEl.classList.contains('collapsed'));
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'v') {
    if (mode === 'walk') setMode('orbit');
    else enterPlayMode('third', true);
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'c') {
    e.preventDefault();
    setRoofVisible(!roofGroup.visible);
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'x' && mode === 'walk') {
    cutawayWalls = !cutawayWalls;
    updatePlayHUD();
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 'o' && mode === 'walk') {
    e.preventDefault();
    toggleOpenableInFrontOfAvatar();
    return;
  }
  if (k === 'm') {
    setMode(mode === 'edit' ? 'orbit' : 'edit');
    return;
  }
  if (k === 'escape') {
    selectFurniture(null);
    return;
  }
  if (!e.metaKey && !e.ctrlKey && !e.altKey && k === 's' && mode === 'walk' && (walkStyle === 'third' || walkStyle === 'first') && !e.repeat) {
    e.preventDefault();
    if (tourActive) stopRoomTour();
    toggleSitInPlayMode();
    return;
  }
  if (mode === 'walk' && (e.code === 'Space' || e.key === ' ')) {
    e.preventDefault();
    if (tourActive) stopRoomTour();
    if (avatar.isSitting) {
      standUpFromSeat();
      return;
    }
    if (walkStyle === 'third' || walkStyle === 'first') {
      const groundY = getAvatarSupportY(avatar.x, avatar.z, avatar.y);
      if (avatar.y <= groundY + 0.08 && avatar.vy <= 0) {
        avatar.vy = 13.8;
      }
    }
    return;
  }
  if (mode === 'walk' && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault();
  }
  if (selectedItem && mode !== 'walk') {
    if (k === 'r') {
      e.preventDefault();
      rotateSelected(e.shiftKey ? 90 : 15);
      return;
    }
    if (k === 'delete' || k === 'backspace') {
      e.preventDefault();
      hideSelected();
      return;
    }
    if (mode === 'edit') {
      const step = e.shiftKey ? 1.0 : 0.25;
      if (e.key === 'ArrowLeft')  { e.preventDefault(); nudgeSelected(-step, 0); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); nudgeSelected(step, 0); return; }
      if (e.key === 'ArrowUp')    { e.preventDefault(); nudgeSelected(0, -step); return; }
      if (e.key === 'ArrowDown')  { e.preventDefault(); nudgeSelected(0, step); return; }
    }
  }
  walk.keys[k] = true;
});
window.addEventListener('keyup', (e) => {
  walk.keys[e.key.toLowerCase()] = false;
});
window.addEventListener('blur', () => {
  walk.keys = {};
  resetJoystick();
});

// UI Bindings: Modes, Play HUD, File & Export, Views, Tags, Display
document.getElementById('mode-orbit').onclick = () => setMode('orbit');
document.getElementById('mode-walk').onclick = () => enterPlayMode('third', true);
document.getElementById('mode-edit').onclick = () => setMode('edit');
document.getElementById('mode-cost').onclick = () => setMode('cost');

