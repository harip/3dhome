// ======================== Cost Estimator Module ========================
const costMarqueeEl = document.getElementById('cost-marquee');
const costZipInput = document.getElementById('cost-zip');
const costZipLocEl = document.getElementById('cost-zip-loc');
const costSummaryEl = document.getElementById('cost-sel-summary');
const costChipsEl = document.getElementById('cost-chips');
const costModalBackdrop = document.getElementById('cost-modal-backdrop');
const costHighlightGroup = new THREE.Group();
costHighlightGroup.name = 'Cost_Highlight';
costHighlightGroup.visible = false;
scene.add(costHighlightGroup);

let costTool = 'room'; // 'room' | 'rect' | 'elem'
let costBoxDragging = false;
let costBoxStartX = 0, costBoxStartY = 0;
let costRectCounter = 0;
let costElemCounter = 0;
const costSelections = []; // { id, type: 'room'|'rect'|'elem', label, roomName?, box: {minX,maxX,minZ,maxZ}, meshIdx?, triMask? }
let costMeshEntries = null;
let costZipInfo = { zip: '', label: 'National Avg', factor: 1.00 };
let lastEstimateText = '';

const COST_TRADE_BY_COLOR = new Map([
  ['210,195,170', { key: 'slab', label: 'Slab & Foundation' }],
  ['205,220,232', { key: 'walls', label: 'Framing, Drywall & Paint' }],
  ['140,195,225', { key: 'glazing', label: 'Windows & Glazing' }],
  ['75,80,88',    { key: 'glazing', label: 'Windows & Glazing' }],
  ['245,245,242', { key: 'cabinets', label: 'Cabinetry & Millwork' }],
  ['92,98,106',   { key: 'countertops', label: 'Stone Countertops' }],
  ['156,122,86',  { key: 'wood_deck', label: 'Flooring & Porch/Deck' }],
  ['188,194,202', { key: 'fixtures', label: 'Appliances & Fixtures' }],
  ['128,124,118', { key: 'fixtures', label: 'Appliances & Fixtures' }],
  ['56,60,66',    { key: 'fixtures', label: 'Appliances & Fixtures' }],
  ['248,250,252', { key: 'fixtures', label: 'Appliances & Fixtures' }]
]);

function ensureCostIndex() {
  if (costMeshEntries) return;
  costMeshEntries = [];
  const propGroup = layerGroups['Home_Proposed'];
  if (!propGroup) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cr = new THREE.Vector3();
  propGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.geometry.attributes.position) return;
    const pos = obj.geometry.attributes.position;
    const col = obj.material && obj.material.color ? obj.material.color : new THREE.Color(0.8, 0.85, 0.9);
    const rgbKey = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
    const trade = COST_TRADE_BY_COLOR.get(rgbKey) || { key: 'walls', label: 'Framing, Drywall & Paint' };
    const triCount = Math.floor(pos.count / 3);
    const cx = new Float32Array(triCount);
    const cy = new Float32Array(triCount);
    const cz = new Float32Array(triCount);
    const area = new Float32Array(triCount);
    const isHoriz = new Uint8Array(triCount);
    for (let t = 0; t < triCount; t++) {
      const i0 = t * 3;
      a.fromBufferAttribute(pos, i0);
      b.fromBufferAttribute(pos, i0 + 1);
      c.fromBufferAttribute(pos, i0 + 2);
      cx[t] = (a.x + b.x + c.x) / 3;
      cy[t] = (a.y + b.y + c.y) / 3;
      cz[t] = (a.z + b.z + c.z) / 3;
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      cr.crossVectors(ab, ac);
      const len = cr.length();
      area[t] = 0.5 * len;
      isHoriz[t] = len > 1e-6 && Math.abs(cr.y / len) > 0.7 ? 1 : 0;
    }
    costMeshEntries.push({ mesh: obj, trade, triCount, cx, cy, cz, area, isHoriz });
  });
}

const ROOM_FOOTPRINT_OVERRIDES = {
  '4-Season Room': { minX: 8.67,  maxX: 18.67, minZ: -37.25, maxZ: -25.25 },
  'Kitchen':       { minX: 19.17, maxX: 39.83, minZ: -37.25, maxZ: -25.75 },
  'Pantry':        { minX: 40.33, maxX: 45.33, minZ: -37.25, maxZ: -26.75 },
  'Master Suite':  { minX: 47.25, maxX: 62.67, minZ: -37.25, maxZ: -25.75 },
  'W.I.C.':        { minX: 54.58, maxX: 62.67, minZ: -25.25, maxZ: -14.00 },
  'Office':        { minX: 51.83, maxX: 62.67, minZ: -13.50, maxZ: -5.17  },
  'Powder Rm':     { minX: 38.17, maxX: 41.17, minZ: -13.50, maxZ: -5.17  },
  'Foyer / Entry': { minX: 41.67, maxX: 51.33, minZ: -13.50, maxZ: -5.17  },
  'Covered Porch': { minX: 41.33, maxX: 48.33, minZ: -4.80,  maxZ: -0.80  },
  'Rear Deck':     { minX: 18.70, maxX: 45.40, minZ: -42.80, maxZ: -37.20 },
  'Dining':        { minX: 20.20, maxX: 37.50, minZ: -25.75, maxZ: -14.00 },
  'Living Room':   { minX: 15.80, maxX: 37.80, minZ: -14.00, maxZ: -0.50  },
  'Hall':          { minX: 38.17, maxX: 54.17, minZ: -19.50, maxZ: -14.00 },
  'Bath #2':       { minX: 41.67, maxX: 54.17, minZ: -25.25, maxZ: -20.00 },
  'Bedroom #1':    { minX: 0.50,  maxX: 12.25, minZ: -25.25, maxZ: -13.50 },
  'Bedroom #2':    { minX: 0.50,  maxX: 15.30, minZ: -13.50, maxZ: -0.50  },
  'Bath #1':       { minX: 12.62, maxX: 19.46, minZ: -25.25, maxZ: -17.46 }
};

const ROOM_FOOTPRINT_CACHE = new Map();
function getRoomFootprint(room) {
  if (ROOM_FOOTPRINT_CACHE.has(room.name)) return ROOM_FOOTPRINT_CACHE.get(room.name);
  if (ROOM_FOOTPRINT_OVERRIDES[room.name]) {
    const ov = ROOM_FOOTPRINT_OVERRIDES[room.name];
    const box = {
      minX: ov.minX - 0.52, maxX: ov.maxX + 0.52,
      minZ: ov.minZ - 0.52, maxZ: ov.maxZ + 0.52,
      exactW: ov.maxX - ov.minX,
      exactD: ov.maxZ - ov.minZ
    };
    ROOM_FOOTPRINT_CACHE.set(room.name, box);
    return box;
  }
  const x = room.x / 12, z = -room.y / 12;
  let left = x - 9, right = x + 9, back = z - 9, front = z + 9;
  for (let i = 0; i < WALL_BOXES.length; i++) {
    const [x0, x1, z0, z1] = WALL_BOXES[i];
    if (z0 <= z && z <= z1) {
      if (x1 <= x && x1 > left) left = x1;
      if (x0 >= x && x0 < right) right = x0;
    }
    if (x0 <= x && x <= x1) {
      if (z1 <= z && z1 > back) back = z1;
      if (z0 >= z && z0 < front) front = z0;
    }
  }
  const pad = 0.65;
  const box = { minX: left - pad, maxX: right + pad, minZ: back - pad, maxZ: front + pad };
  ROOM_FOOTPRINT_CACHE.set(room.name, box);
  return box;
}

function findRoomAtWorldXZ(wx, wz) {
  const ordered = ROOMS.slice().sort((a, b) => (b.prop ? 1 : 0) - (a.prop ? 1 : 0));
  let best = null, bestArea = Infinity;
  for (let i = 0; i < ordered.length; i++) {
    const rm = ordered[i];
    const b = getRoomFootprint(rm);
    if (wx >= b.minX && wx <= b.maxX && wz >= b.minZ && wz <= b.maxZ) {
      const a = (b.maxX - b.minX) * (b.maxZ - b.minZ);
      if (a < bestArea) { bestArea = a; best = rm; }
    }
  }
  return best;
}

function screenToFloorXZ(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNDC, camera);
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pt = new THREE.Vector3();
  return raycaster.ray.intersectPlane(floorPlane, pt) ? pt : null;
}

function computeSelectedTakeoff() {
  ensureCostIndex();
  const tradeStats = {
    slab: 0, walls: 0, glazing: 0, cabinets: 0, countertops: 0, wood_deck: 0, fixtures: 0
  };
  let totalTris = 0;
  const selectedMasks = costMeshEntries.map((m) => new Uint8Array(m.triCount));

  for (let s = 0; s < costSelections.length; s++) {
    const sel = costSelections[s];
    if (sel.type === 'elem' && sel.meshIdx !== undefined && sel.triIndices) {
      const mask = selectedMasks[sel.meshIdx];
      if (mask) {
        for (let k = 0; k < sel.triIndices.length; k++) mask[sel.triIndices[k]] = 1;
      }
    } else if (sel.box) {
      const { minX, maxX, minZ, maxZ } = sel.box;
      for (let m = 0; m < costMeshEntries.length; m++) {
        const entry = costMeshEntries[m];
        const mask = selectedMasks[m];
        for (let t = 0; t < entry.triCount; t++) {
          if (mask[t]) continue;
          const x = entry.cx[t], z = entry.cz[t];
          if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) mask[t] = 1;
        }
      }
    }
  }

  for (let m = 0; m < costMeshEntries.length; m++) {
    const entry = costMeshEntries[m];
    const mask = selectedMasks[m];
    for (let t = 0; t < entry.triCount; t++) {
      if (!mask[t]) continue;
      totalTris++;
      tradeStats[entry.trade.key] = (tradeStats[entry.trade.key] || 0) + entry.area[t];
    }
  }

  // Exact 2D union floor area across selected rooms & boxes (0.25 ft grid, zero slab-triangle spillover)
  const areaRects = [];
  for (let s = 0; s < costSelections.length; s++) {
    const sel = costSelections[s];
    if (sel.type === 'room' && ROOM_FOOTPRINT_OVERRIDES[sel.roomName]) {
      areaRects.push(ROOM_FOOTPRINT_OVERRIDES[sel.roomName]);
    } else if (sel.box) {
      areaRects.push(sel.box);
    }
  }
  let estFloorSqFt = 0;
  if (areaRects.length > 0) {
    let uMinX = Infinity, uMaxX = -Infinity, uMinZ = Infinity, uMaxZ = -Infinity;
    areaRects.forEach((r) => {
      if (r.minX < uMinX) uMinX = r.minX;
      if (r.maxX > uMaxX) uMaxX = r.maxX;
      if (r.minZ < uMinZ) uMinZ = r.minZ;
      if (r.maxZ > uMaxZ) uMaxZ = r.maxZ;
    });
    const step = 0.25;
    const cols = Math.min(400, Math.max(1, Math.ceil((uMaxX - uMinX) / step)));
    const rows = Math.min(400, Math.max(1, Math.ceil((uMaxZ - uMinZ) / step)));
    const dx = (uMaxX - uMinX) / cols;
    const dz = (uMaxZ - uMinZ) / rows;
    const cellArea = dx * dz;
    for (let r = 0; r < rows; r++) {
      const zc = uMinZ + (r + 0.5) * dz;
      for (let c = 0; c < cols; c++) {
        const xc = uMinX + (c + 0.5) * dx;
        for (let k = 0; k < areaRects.length; k++) {
          const b = areaRects[k];
          if (xc >= b.minX && xc <= b.maxX && zc >= b.minZ && zc <= b.maxZ) {
            estFloorSqFt += cellArea;
            break;
          }
        }
      }
    }
  } else if (totalTris > 0) {
    estFloorSqFt = Math.max(12, (tradeStats.walls / 16) * 8);
  }
  return { selectedMasks, tradeStats, totalTris, estFloorSqFt };
}

const costHighlightMat = new THREE.MeshBasicMaterial({
  color: 0x10b981,
  transparent: true,
  opacity: 0.45,
  side: THREE.DoubleSide,
  depthTest: true,
  polygonOffset: true,
  polygonOffsetFactor: -2
});

function rebuildCostHighlight() {
  while (costHighlightGroup.children.length) {
    const ch = costHighlightGroup.children.pop();
    if (ch.geometry) ch.geometry.dispose();
  }
  const { selectedMasks, totalTris, estFloorSqFt } = computeSelectedTakeoff();
  for (let m = 0; m < costMeshEntries.length; m++) {
    const entry = costMeshEntries[m];
    const mask = selectedMasks[m];
    let count = 0;
    for (let t = 0; t < entry.triCount; t++) if (mask[t]) count++;
    if (count === 0) continue;
    const pos = entry.mesh.geometry.attributes.position;
    const arr = new Float32Array(count * 9);
    let ptr = 0;
    for (let t = 0; t < entry.triCount; t++) {
      if (!mask[t]) continue;
      const i0 = t * 3;
      for (let v = 0; v < 3; v++) {
        arr[ptr++] = pos.getX(i0 + v);
        arr[ptr++] = pos.getY(i0 + v);
        arr[ptr++] = pos.getZ(i0 + v);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const hl = new THREE.Mesh(geo, costHighlightMat);
    costHighlightGroup.add(hl);
  }

  const rooms = costSelections.filter((s) => s.type === 'room').length;
  const rects = costSelections.filter((s) => s.type === 'rect').length;
  const elems = costSelections.filter((s) => s.type === 'elem').length;
  costSummaryEl.textContent = totalTris > 0
    ? `${rooms} room(s) · ${rects} box(es) · ${elems} elem(s) · ~${Math.round(estFloorSqFt)} sq ft`
    : 'Click a room or drag a box to select new construction.';

  costChipsEl.innerHTML = '';
  costSelections.forEach((sel) => {
    const chip = document.createElement('span');
    chip.className = 'cost-chip';
    chip.innerHTML = `${sel.label} <strong>×</strong>`;
    chip.title = 'Click to remove selection';
    chip.onclick = () => {
      const idx = costSelections.findIndex((x) => x.id === sel.id);
      if (idx >= 0) {
        costSelections.splice(idx, 1);
        rebuildCostHighlight();
      }
    };
    costChipsEl.appendChild(chip);
  });
}

function toggleRoomCostSelection(roomName) {
  const room = ROOMS.find((r) => r.name === roomName);
  if (!room) return;
  const existingIdx = costSelections.findIndex((s) => s.type === 'room' && s.roomName === room.name);
  if (existingIdx >= 0) {
    costSelections.splice(existingIdx, 1);
  } else {
    costSelections.push({
      id: 'room:' + room.name,
      type: 'room',
      roomName: room.name,
      label: room.name,
      box: getRoomFootprint(room)
    });
  }
  rebuildCostHighlight();
}

function addRectCostSelection(x0, y0, x1, y1) {
  const p0 = screenToFloorXZ(x0, y0);
  const p1 = screenToFloorXZ(x1, y1);
  const p2 = screenToFloorXZ(x0, y1);
  const p3 = screenToFloorXZ(x1, y0);
  const pts = [p0, p1, p2, p3].filter(Boolean);
  if (pts.length < 2) return;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  pts.forEach((p) => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  });
  costRectCounter++;
  costSelections.push({
    id: 'rect:' + costRectCounter,
    type: 'rect',
    label: `Box #${costRectCounter} (${Math.round(maxX - minX)}'×${Math.round(maxZ - minZ)}')`,
    box: { minX, maxX, minZ, maxZ }
  });
  rebuildCostHighlight();
}

function handleCostCanvasClick(clientX, clientY) {
  ensureCostIndex();
  if (costTool === 'room' || costTool === 'rect') {
    const pt = screenToFloorXZ(clientX, clientY);
    if (!pt) return;
    const rm = findRoomAtWorldXZ(pt.x, pt.z);
    if (rm) toggleRoomCostSelection(rm.name);
    else showToast('Click inside a room or use Box Select');
  } else if (costTool === 'elem') {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const meshes = costMeshEntries.map((e) => e.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) { showToast('Click a new-construction wall, window, or cabinet'); return; }
    const hit = hits[0];
    const mIdx = costMeshEntries.findIndex((e) => e.mesh === hit.object);
    if (mIdx < 0) return;
    const entry = costMeshEntries[mIdx];
    const hp = hit.point;
    const radXZ = (entry.trade.key === 'walls' || entry.trade.key === 'slab') ? 4.5 : 2.6;
    const triIndices = [];
    for (let t = 0; t < entry.triCount; t++) {
      if (Math.abs(entry.cx[t] - hp.x) <= radXZ && Math.abs(entry.cz[t] - hp.z) <= radXZ && Math.abs(entry.cy[t] - hp.y) <= 4.5) {
        triIndices.push(t);
      }
    }
    if (!triIndices.length) return;
    costElemCounter++;
    costSelections.push({
      id: 'elem:' + costElemCounter,
      type: 'elem',
      label: `${entry.trade.label.split(',')[0]} #${costElemCounter}`,
      meshIdx: mIdx,
      triIndices
    });
    rebuildCostHighlight();
  }
}

function setCostTool(nextTool) {
  costTool = nextTool;
  document.getElementById('cost-tool-room').classList.toggle('active', costTool === 'room');
  document.getElementById('cost-tool-rect').classList.toggle('active', costTool === 'rect');
  document.getElementById('cost-tool-elem').classList.toggle('active', costTool === 'elem');
  renderer.domElement.style.cursor = mode === 'cost' && costTool === 'rect' ? 'crosshair' : 'default';
}
document.getElementById('cost-tool-room').onclick = () => setCostTool('room');
document.getElementById('cost-tool-rect').onclick = () => setCostTool('rect');
document.getElementById('cost-tool-elem').onclick = () => setCostTool('elem');
document.getElementById('cost-close').onclick = () => setMode('orbit');
document.getElementById('cost-clear').onclick = () => {
  costSelections.length = 0;
  rebuildCostHighlight();
};
document.getElementById('cost-select-all').onclick = () => {
  ROOMS.filter((r) => r.prop).forEach((r) => {
    if (!costSelections.some((s) => s.type === 'room' && s.roomName === r.name)) {
      costSelections.push({ id: 'room:' + r.name, type: 'room', roomName: r.name, label: r.name, box: getRoomFootprint(r) });
    }
  });
  rebuildCostHighlight();
};

function getRegionalCostByZip(zip) {
  const clean = String(zip || '').replace(/\D/g, '').slice(0, 5);
  if (clean.length < 3) return { zip: clean, label: 'National Avg', factor: 1.00 };
  const p3 = Number(clean.slice(0, 3));
  const p2 = Number(clean.slice(0, 2));
  if (p3 >= 100 && p3 <= 104) return { zip: clean, label: 'NYC Metro, NY', factor: 1.38 };
  if (p3 >= 940 && p3 <= 945) return { zip: clean, label: 'SF Bay Area, CA', factor: 1.35 };
  if (p3 >= 21 && p3 <= 24)  return { zip: clean, label: 'Boston Metro, MA', factor: 1.26 };
  if (p3 >= 980 && p3 <= 981) return { zip: clean, label: 'Seattle Metro, WA', factor: 1.22 };
  if (p3 >= 900 && p3 <= 918) return { zip: clean, label: 'Los Angeles, CA', factor: 1.24 };
  if (p3 >= 200 && p3 <= 205) return { zip: clean, label: 'Washington, DC', factor: 1.19 };
  if (p3 === 606)              return { zip: clean, label: 'Chicago, IL', factor: 1.18 };
  if (p3 >= 800 && p3 <= 804) return { zip: clean, label: 'Denver Metro, CO', factor: 1.07 };
  if (p2 >= 10 && p2 <= 14)   return { zip: clean, label: 'New York / Northeast', factor: 1.16 };
  if (p2 >= 1 && p2 <= 8)     return { zip: clean, label: 'New England / NJ', factor: 1.19 };
  if (p2 >= 90 && p2 <= 96)   return { zip: clean, label: 'California', factor: 1.24 };
  if (p2 >= 75 && p2 <= 79)   return { zip: clean, label: 'Texas', factor: 0.93 };
  if (p2 >= 30 && p2 <= 39)   return { zip: clean, label: 'Southeast US', factor: 0.89 };
  if (p2 >= 43 && p2 <= 56)   return { zip: clean, label: 'Midwest US', factor: 0.96 };
  return { zip: clean, label: `US ZIP ${clean}`, factor: 1.00 };
}

let zipLookupSeq = 0;
const EST_PRO_BASE = 'https://estimationpro.ai/api/v1';
const EST_PRO_MULT_CACHE = new Map();
const EST_PRO_TRADE_CACHE = new Map();

async function fetchEstProMultiplier(zip) {
  if (!zip || zip.length !== 5) return null;
  if (EST_PRO_MULT_CACHE.has(zip)) return EST_PRO_MULT_CACHE.get(zip);
  try {
    const res = await fetch(`${EST_PRO_BASE}/multipliers?zip=${zip}`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.data && typeof json.data.multiplier === 'number') {
      EST_PRO_MULT_CACHE.set(zip, json.data);
      return json.data;
    }
  } catch (_) {}
  return null;
}

async function fetchEstProTrade(trade, zip) {
  const key = `${zip || 'nat'}:${trade}`;
  if (EST_PRO_TRADE_CACHE.has(key)) return EST_PRO_TRADE_CACHE.get(key);
  try {
    const q = zip && zip.length === 5 ? `&zip=${zip}` : '';
    const res = await fetch(`${EST_PRO_BASE}/costs?trade=${encodeURIComponent(trade)}${q}`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.data && Array.isArray(json.data.items)) {
      EST_PRO_TRADE_CACHE.set(key, json.data);
      return json.data;
    }
  } catch (_) {}
  return null;
}

costZipInput.addEventListener('input', () => {
  const clean = costZipInput.value.replace(/\D/g, '').slice(0, 5);
  costZipInput.value = clean;
  costZipInfo = getRegionalCostByZip(clean);
  costZipInfo.source = 'offline';
  costZipLocEl.textContent = `${costZipInfo.label} · ${costZipInfo.factor.toFixed(2)}x`;
  if (clean.length === 5) {
    const seq = ++zipLookupSeq;
    fetchEstProMultiplier(clean).then((mp) => {
      if (seq !== zipLookupSeq) return;
      if (mp) {
        costZipInfo.factor = mp.multiplier;
        costZipInfo.laborFactor = mp.regionDetail && mp.regionDetail.laborMultiplier ? mp.regionDetail.laborMultiplier : mp.multiplier;
        costZipInfo.label = mp.label || costZipInfo.label;
        costZipInfo.source = 'EstimationPro.ai';
        costZipLocEl.textContent = `${costZipInfo.label} · ${costZipInfo.factor.toFixed(2)}x`;
      } else {
        fetch(`https://api.zippopotam.us/us/${clean}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (seq !== zipLookupSeq || !data || !data.places || !data.places[0]) return;
            const pl = data.places[0];
            costZipInfo.label = `${pl['place name']}, ${pl['state abbreviation']}`;
            costZipLocEl.textContent = `${costZipInfo.label} · ${costZipInfo.factor.toFixed(2)}x`;
          })
          .catch(() => {});
      }
    });
  }
});

function fmtUSD(n) {
  return '$' + Math.round(n).toLocaleString('en-US');
}

function pickItemBand(tradeData, itemId, fallbackTyp) {
  const fb = { low: fallbackTyp * 0.80, typical: fallbackTyp, high: fallbackTyp * 1.25 };
  if (!tradeData || !Array.isArray(tradeData.items)) return fb;
  const found = tradeData.items.find((it) => it.id === itemId);
  if (!found || typeof found.typical !== 'number') return fb;
  return {
    low: typeof found.low === 'number' ? found.low : found.typical * 0.80,
    typical: found.typical,
    high: typeof found.high === 'number' ? found.high : found.typical * 1.25
  };
}

const runEstimateBtn = document.getElementById('btn-run-estimate');
async function openCostEstimateModal() {
  const { tradeStats, totalTris, estFloorSqFt } = computeSelectedTakeoff();
  if (totalTris === 0) {
    showToast('Select at least one room, box, or element first');
    return;
  }

  const prevBtnText = runEstimateBtn.textContent;
  runEstimateBtn.disabled = true;
  runEstimateBtn.textContent = 'Fetching Live ZIP Rates...';

  let liveTradeCount = 0;
  let tradeMap = {};
  try {
    const zip = costZipInfo.zip;
    const [mp, ...tradeResults] = await Promise.all([
      zip && zip.length === 5 ? fetchEstProMultiplier(zip) : Promise.resolve(null),
      ...['concrete', 'drywall', 'windows', 'cabinetry', 'countertops', 'flooring', 'electrical', 'plumbing', 'hvac']
        .map((tr) => fetchEstProTrade(tr, zip).then((d) => [tr, d]))
    ]);
    if (mp) {
      costZipInfo.factor = mp.multiplier;
      costZipInfo.label = mp.label || costZipInfo.label;
      costZipInfo.source = 'EstimationPro.ai';
      costZipLocEl.textContent = `${costZipInfo.label} · ${costZipInfo.factor.toFixed(2)}x`;
    }
    tradeResults.forEach(([tr, d]) => {
      if (d) { tradeMap[tr] = d; liveTradeCount++; }
    });
  } finally {
    runEstimateBtn.disabled = false;
    runEstimateBtn.textContent = prevBtnText;
  }

  const f = costZipInfo.factor;
  const laborF = costZipInfo.laborFactor || f;
  const epci = Math.round(f * 100);
  const sqFt = Math.max(12, estFloorSqFt);
  const wetRooms = costSelections.some((s) => /kitchen|bath|powder|pantry/i.test(s.label));
  const wallSurf = tradeStats.walls * 0.55; // single-side net surface estimate
  const slabSqFt = Math.max(sqFt, tradeStats.slab * 0.5);
  const floorSqFt = Math.max(sqFt * 0.65, tradeStats.wood_deck * 0.5);

  // Live EstimationPro.ai Low / Typical / High bands (EPCI = 100 * multiplier; commodities unscaled)
  const slabB = pickItemBand(tradeMap.concrete, 'concrete-slab-installed', 6.0 * f);
  const dwB = pickItemBand(tradeMap.drywall, 'drywall-sheet-4x8', 15);
  const winB = pickItemBand(tradeMap.windows, 'vinyl-window-replacement', 600 * f);
  const windowAreaSqFt = tradeStats.glazing;
  const estWindowUnits = windowAreaSqFt > 4 ? Math.max(1, Math.round(windowAreaSqFt / 18)) : 0;
  const cabLinearFt = tradeStats.cabinets / 9.5;
  const cabB = pickItemBand(tradeMap.cabinetry, 'stock-cabinets-installed', 180 * f);
  const counterSqFt = tradeStats.countertops;
  const cntB = pickItemBand(tradeMap.countertops, 'quartz-countertop-installed', 90 * f);
  const flrB = pickItemBand(tradeMap.flooring, 'hardwood-installed', 12 * f);
  const elecB = pickItemBand(tradeMap.electrical, 'electrician-hourly', 85 * laborF);
  const plmbB = pickItemBand(tradeMap.plumbing, 'plumber-hourly', 90 * laborF);

  const rows = [
    {
      name: 'Site Prep, Slab & Foundation',
      scope: `${Math.round(slabSqFt)} sq ft footprint`,
      low: slabSqFt * (slabB.low + 9.2 * f),
      cost: slabSqFt * (slabB.typical + 11.5 * f),
      high: slabSqFt * (slabB.high + 14.4 * f)
    },
    {
      name: 'Rough Framing, Sheathing & Roof Tie-In',
      scope: `${Math.round(sqFt)} sq ft + framing`,
      low: (sqFt * 23 + wallSurf * 5.2) * f,
      cost: (sqFt * 28 + wallSurf * 6.5) * f,
      high: (sqFt * 35 + wallSurf * 8.1) * f
    },
    {
      name: 'Insulation, Drywall & Paint',
      scope: `${Math.round(wallSurf)} sq ft wall surface`,
      low: wallSurf * (dwB.low / 32 + 7.8 * laborF),
      cost: wallSurf * (dwB.typical / 32 + 9.8 * laborF),
      high: wallSurf * (dwB.high / 32 + 12.2 * laborF)
    },
    {
      name: 'Windows, Doors & Glazing',
      scope: estWindowUnits ? `${estWindowUnits} window unit(s) / ${Math.round(windowAreaSqFt)} sf` : `${Math.round(windowAreaSqFt)} sq ft glazing`,
      low: estWindowUnits ? estWindowUnits * winB.low + windowAreaSqFt * 14 * f : windowAreaSqFt * 54 * f,
      cost: estWindowUnits ? estWindowUnits * winB.typical + windowAreaSqFt * 18 * f : windowAreaSqFt * 68 * f,
      high: estWindowUnits ? estWindowUnits * winB.high + windowAreaSqFt * 23 * f : windowAreaSqFt * 85 * f
    },
    {
      name: 'Cabinetry, Countertops & Millwork',
      scope: `${Math.round(cabLinearFt)} lf cab · ${Math.round(counterSqFt)} sf stone`,
      low: cabLinearFt * cabB.low + counterSqFt * cntB.low,
      cost: cabLinearFt * cabB.typical + counterSqFt * cntB.typical,
      high: cabLinearFt * cabB.high + counterSqFt * cntB.high
    },
    {
      name: 'Flooring, Tile & Porch/Decking',
      scope: `${Math.round(floorSqFt)} sq ft finish`,
      low: floorSqFt * flrB.low,
      cost: floorSqFt * flrB.typical,
      high: floorSqFt * flrB.high
    },
    {
      name: 'MEP (Electrical, Plumbing & HVAC)',
      scope: wetRooms ? 'Includes wet-room / kitchen rough-in' : 'Conditioned space MEP',
      low: sqFt * ((elecB.low * 0.11) + (wetRooms ? plmbB.low * 0.14 : plmbB.low * 0.04) + 5.2 * f),
      cost: sqFt * ((elecB.typical * 0.11) + (wetRooms ? plmbB.typical * 0.14 : plmbB.typical * 0.04) + 6.5 * f),
      high: sqFt * ((elecB.high * 0.11) + (wetRooms ? plmbB.high * 0.14 : plmbB.high * 0.04) + 8.1 * f)
    }
  ].filter((r) => r.cost > 25);

  // Include added Basements, Upper Floors & Staircases in the Cost Estimate!
  let extraFloorsSqFt = 0;
  if (typeof mfState !== 'undefined' && mfState.floors) {
    Array.from(mfState.floors.keys()).sort((a, b) => a - b).forEach((fNum) => {
      if (fNum === 0) return;
      const rec = mfState.floors.get(fNum);
      const flSqFt = 1850;
      extraFloorsSqFt += flSqFt;
      if (fNum < 0) {
        rows.push({
          name: `${getFloorTitle(fNum)} (${fNum}) Excavation, Waterproofing & Finish`,
          scope: `~${flSqFt} sq ft underground level${rec && rec.rooms.length ? ` · ${rec.rooms.length} room(s)` : ''}`,
          low: flSqFt * 62 * f,
          cost: flSqFt * 78 * f,
          high: flSqFt * 98 * f
        });
      } else {
        rows.push({
          name: `${getFloorTitle(fNum)} (${fNum}) Addition, Framing & Finish`,
          scope: `~${flSqFt} sq ft upper story${rec && rec.rooms.length ? ` · ${rec.rooms.length} room(s)` : ''}`,
          low: flSqFt * 165 * f,
          cost: flSqFt * 198 * f,
          high: flSqFt * 245 * f
        });
      }
    });
    if (mfState.stairs && mfState.stairs.length > 0) {
      const nSt = mfState.stairs.length;
      rows.push({
        name: 'Interior Staircases & Structural Openings',
        scope: `${nSt} flight(s) w/ framing & railings`,
        low: nSt * 6800 * f,
        cost: nSt * 8800 * f,
        high: nSt * 11500 * f
      });
    }
  }
  const totalEstSqFt = sqFt + extraFloorsSqFt;

  const hardLow = rows.reduce((acc, r) => acc + r.low, 0);
  const hardTotal = rows.reduce((acc, r) => acc + r.cost, 0);
  const hardHigh = rows.reduce((acc, r) => acc + r.high, 0);
  const softMult = 1.22 * 1.10; // (1 + 0.07 permits + 0.15 GC) * (1 + 0.10 contingency)
  const permitsSoft = hardTotal * 0.07;
  const gcOverhead = hardTotal * 0.15;
  const contingency = (hardTotal + permitsSoft + gcOverhead) * 0.10;
  const totalLow = hardLow * softMult;
  const totalMid = hardTotal + permitsSoft + gcOverhead + contingency;
  const totalHigh = hardHigh * softMult;
  const weeks = Math.max(3, Math.round(4 + totalEstSqFt / 85));

  const srcNote = liveTradeCount > 0
    ? `Live EPCI ${epci} (${f.toFixed(2)}x · Labor ${laborF.toFixed(2)}x) via EstimationPro.ai`
    : `Offline EPCI ${epci} (${f.toFixed(2)}x)`;
  document.getElementById('cost-modal-sub').textContent =
    `${costZipInfo.label} (ZIP ${costZipInfo.zip || 'N/A'}) · ~${Math.round(totalEstSqFt)} sq ft · ${srcNote}`;

  document.getElementById('cost-modal-kpis').innerHTML = `
    <div><div class="cost-kpi-label">Est. Total (Mid)</div><div class="cost-kpi-val" style="color:#6ee7b7;">${fmtUSD(totalMid)}</div></div>
    <div><div class="cost-kpi-label">Range (Low – High)</div><div class="cost-kpi-val" style="font-size:13px;">${fmtUSD(totalLow)} – ${fmtUSD(totalHigh)}</div></div>
    <div><div class="cost-kpi-label">Unit Cost &amp; Schedule</div><div class="cost-kpi-val" style="font-size:13px;">${fmtUSD(totalMid / sqFt)}/sf · ~${weeks} wks</div></div>
  `;

  const tbody = document.getElementById('cost-modal-tbody');
  tbody.innerHTML = rows.map((r) => `
    <tr><td>${r.name}</td><td style="color:var(--muted);">${r.scope}</td><td class="num">${fmtUSD(r.cost)}</td></tr>
  `).join('') + `
    <tr class="soft-row"><td>Architecture, Engineering &amp; Permits</td><td style="color:var(--muted);">7% of hard costs</td><td class="num">${fmtUSD(permitsSoft)}</td></tr>
    <tr class="soft-row"><td>GC Overhead, Supervision &amp; Profit</td><td style="color:var(--muted);">15% of hard costs</td><td class="num">${fmtUSD(gcOverhead)}</td></tr>
    <tr class="soft-row"><td>Project Contingency</td><td style="color:var(--muted);">10% reserve</td><td class="num">${fmtUSD(contingency)}</td></tr>
    <tr class="total-row"><td>Total End-to-End Estimate</td><td>${costSelections.length} selection(s)</td><td class="num">${fmtUSD(totalMid)}</td></tr>
  `;

  lastEstimateText = [
    `End-to-End Construction Cost Estimate — ${costZipInfo.label} (ZIP ${costZipInfo.zip || 'N/A'}, ${f.toFixed(2)}x, ${srcNote})`,
    `Selected Scope: ${costSelections.map((s) => s.label).join(', ')} (~${Math.round(sqFt)} sq ft)`,
    ...rows.map((r) => `- ${r.name} (${r.scope}): ${fmtUSD(r.cost)}`),
    `- A&E / Permits (7%): ${fmtUSD(permitsSoft)}`,
    `- GC Overhead & Profit (15%): ${fmtUSD(gcOverhead)}`,
    `- Contingency (10%): ${fmtUSD(contingency)}`,
    `TOTAL (Mid): ${fmtUSD(totalMid)} (Range: ${fmtUSD(totalLow)} – ${fmtUSD(totalHigh)}, ~${weeks} weeks)`
  ].join('\n');

  costModalBackdrop.classList.add('open');
}

document.getElementById('btn-run-estimate').onclick = openCostEstimateModal;
document.getElementById('cost-modal-close').onclick = () => costModalBackdrop.classList.remove('open');
document.getElementById('cost-modal-done').onclick = () => costModalBackdrop.classList.remove('open');
document.getElementById('cost-copy-btn').onclick = () => {
  if (navigator.clipboard && lastEstimateText) {
    navigator.clipboard.writeText(lastEstimateText).then(() => showToast('Cost breakdown copied'));
  }
};

playCamThirdBtn.onclick = () => setWalkStyle('third');
playCamFirstBtn.onclick = () => setWalkStyle('first');
playCamFlyBtn.onclick = () => setWalkStyle('fly');
document.getElementById('play-respawn').onclick = () => {
  respawnAtEntrance();
  if (walkStyle === 'third') {
    camera.position.copy(avatar.camPos);
    camera.lookAt(avatar.camTarget);
  }
  showToast('Returned to Covered Porch');
};
playCutawayBtn.onclick = () => {
  cutawayWalls = !cutawayWalls;
  updatePlayHUD();
};
playJoyToggleBtn.onclick = () => {
  forceTouchPad = !forceTouchPad;
  updatePlayHUD();
};

document.getElementById('btn-save').onclick = saveLayoutToFile;
document.getElementById('btn-undo').onclick = undo;

const openInput = document.getElementById('file-open-input');
document.getElementById('btn-open').onclick = () => openInput.click();
openInput.onchange = (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      pushUndoSnapshot();
      applyLayoutState(data);
      showToast(`Opened ${file.name}`);
    } catch (err) {
      showToast(err.message || 'Could not open layout file');
    }
    openInput.value = '';
  };
  reader.readAsText(file);
};

document.getElementById('btn-reset-all').onclick = () => {
  if (window.confirm('Reset all furniture to the original layout?')) {
    resetAllLayout();
  }
};

document.getElementById('btn-export-stl').onclick = () => {
  const sel = document.getElementById('stl-scale');
  const scaleFactor = Number(sel.value) || 3.048;
  const opt = sel.options[sel.selectedIndex];
  const slug = (opt && opt.dataset.slug) || 'export';
  const { buffer, triCount } = generateBinarySTL(scaleFactor);
  triggerBlobDownload(new Blob([buffer], { type: 'application/octet-stream' }), `home_model_${slug}.stl`);
  showToast(`Exported STL (${triCount.toLocaleString()} triangles)`);
};

document.querySelectorAll('.view-btn').forEach((btn) => {
  btn.addEventListener('click', () => goToView(btn.dataset.view));
});
roomSelectEl.onchange = () => {
  if (roomSelectEl.value) goToView(roomSelectEl.value);
};
function stepRoomView(delta) {
  const curIdx = ROOM_VIEW_ORDER.indexOf(roomSelectEl.value);
  const nextIdx = curIdx === -1
    ? (delta > 0 ? 0 : ROOM_VIEW_ORDER.length - 1)
    : (curIdx + delta + ROOM_VIEW_ORDER.length) % ROOM_VIEW_ORDER.length;
  goToView(ROOM_VIEW_ORDER[nextIdx]);
}
document.getElementById('btn-prev-room').onclick = () => stepRoomView(-1);
document.getElementById('btn-next-room').onclick = () => stepRoomView(1);

document.getElementById('tag-existing').onchange = (e) => {
  if (layerGroups['Home_Existing']) layerGroups['Home_Existing'].visible = e.target.checked;
  syncPhaseVisibility();
  autosaveLayout();
};
document.getElementById('tag-proposed').onchange = (e) => {
  if (layerGroups['Home_Proposed']) layerGroups['Home_Proposed'].visible = e.target.checked;
  syncPhaseVisibility();
  autosaveLayout();
};
document.getElementById('tag-furniture').onchange = (e) => {
  if (layerGroups['Home_Furniture']) layerGroups['Home_Furniture'].visible = e.target.checked;
  updateInspector();
  autosaveLayout();
};

document.getElementById('opt-labels').onchange = (e) => {
  showLabels = e.target.checked;
  labelsLayer.style.display = showLabels ? 'block' : 'none';
  autosaveLayout();
};

// ======================== Architectural Dimensions Overlay ========================
const dimsLayer = document.getElementById('dims-layer');
const dimensionsGroup = new THREE.Group();
dimensionsGroup.name = 'Dimensions_Overlay';
dimensionsGroup.visible = false;
scene.add(dimensionsGroup);

function fmtFtInDim(ft) {
  const totalIn = Math.max(1, Math.round(ft * 12));
  const f = Math.floor(totalIn / 12);
  const i = totalIn % 12;
  return `${f}'-${i}"`;
}

const dimLabelEls = [];
let dimensionsBuilt = false;
function ensureDimensionsOverlay() {
  if (dimensionsBuilt) return;
  dimensionsBuilt = true;
  const linePts = [];
  const y = 0.14;
  const tick = 0.32;
  const addDimLine = (x0, z0, x1, z1) => {
    linePts.push(x0, y, z0, x1, y, z1);
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * tick, nz = (dx / len) * tick;
    linePts.push(x0 - nx, y, z0 - nz, x0 + nx, y, z0 + nz);
    linePts.push(x1 - nx, y, z1 - nz, x1 + nx, y, z1 + nz);
  };

  ROOMS.forEach((r) => {
    const ov = ROOM_FOOTPRINT_OVERRIDES[r.name];
    const b = ov ? ov : (() => {
      const raw = getRoomFootprint(r);
      return { minX: raw.minX + 0.65, maxX: raw.maxX - 0.65, minZ: raw.minZ + 0.65, maxZ: raw.maxZ - 0.65 };
    })();
    const w = Math.max(1, b.maxX - b.minX);
    const d = Math.max(1, b.maxZ - b.minZ);
    const cx = (b.minX + b.maxX) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    addDimLine(b.minX, cz, b.maxX, cz);
    addDimLine(cx, b.minZ, cx, b.maxZ);

    const el = document.createElement('div');
    el.className = 'dim-badge';
    el.textContent = `${fmtFtInDim(w)} × ${fmtFtInDim(d)}`;
    dimsLayer.appendChild(el);
    dimLabelEls.push({ el, pos: new THREE.Vector3(cx, 1.2, cz) });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 });
  dimensionsGroup.add(new THREE.LineSegments(geo, mat));
}

function setShowDimensions(on) {
  showDimensions = !!on;
  if (showDimensions) ensureDimensionsOverlay();
  dimensionsGroup.visible = showDimensions;
  dimsLayer.style.display = showDimensions ? 'block' : 'none';
}

document.getElementById('opt-dimensions').onchange = (e) => {
  setShowDimensions(e.target.checked);
  autosaveLayout();
};
document.getElementById('opt-roof').onchange = (e) => {
  setRoofVisible(e.target.checked);
};
document.getElementById('opt-edges').onchange = (e) => {
  showEdges = e.target.checked;
  allEdgeLines.forEach((l) => { l.visible = showEdges; });
  autosaveLayout();
};
document.getElementById('opt-shadows').onchange = (e) => {
  renderer.shadowMap.enabled = e.target.checked;
  sun.castShadow = e.target.checked;
  autosaveLayout();
};
document.getElementById('sun-slider').oninput = (e) => {
  if (liveTimeEnabled) {
    liveTimeEnabled = false;
    syncLiveTimeUI();
  }
  updateSun(Number(e.target.value));
};
document.getElementById('sun-slider').onchange = autosaveLayout;

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  syncPlayCameraProfile();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updatePlayHUD();
});

// Auto-restore from localStorage if present, then always sync to current local date & time
try {
  const savedRaw = localStorage.getItem(STORAGE_KEY);
  if (savedRaw) {
    const parsed = JSON.parse(savedRaw);
    if (parsed && parsed.format === 'home3d-layout-v1') {
      applyLayoutState(parsed);
    }
  }
} catch (_) {}
setSeasonToCurrentDate(true);
setTimeToNow(true);

