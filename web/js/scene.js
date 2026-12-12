if (!window.THREE || !window.MODEL_DATA) {
  document.body.innerHTML = '<div style="padding:32px;color:#111;font-family:sans-serif">Missing three.min.js or model_data.js in the web/ folder.</div>';
  throw new Error('Missing three.min.js or model_data.js');
}

const STORAGE_KEY = 'home3d_layout_v1';
const MF_STORAGE_KEY = 'home3d_multifloor_v1';
let mfInitialized = false;
let pendingMultiFloorRestore = null;
const SIDEBAR_KEY = 'home3d_sidebar_collapsed';
const wrap = document.getElementById('canvas-wrap');
const labelsLayer = document.getElementById('labels-layer');
const hintBar = document.getElementById('hint-bar');
const toastEl = document.getElementById('toast');
const inspectorEl = document.getElementById('furn-inspector');
const inspNameEl = document.getElementById('insp-name');
const inspMetaEl = document.getElementById('insp-meta');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9e1ea);
scene.fog = new THREE.Fog(0xd9e1ea, 240, 620);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.localClippingEnabled = true;
wrap.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.15, 900);
scene.add(camera);

// First-Person Reaching Hand (visible in 1st Person Play Mode & Guided Tour when interacting)
const fpHandGroup = new THREE.Group();
fpHandGroup.visible = false;
camera.add(fpHandGroup);
(() => {
  const fpSleeveMat = new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.65 });
  const fpSkinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.68 });
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.58, 12), fpSleeveMat);
  forearm.rotation.x = Math.PI * 0.5;
  forearm.position.set(0, 0, 0.24);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.062, 0.12, 12), fpSkinMat);
  wrist.rotation.x = Math.PI * 0.5;
  wrist.position.set(0, 0, -0.08);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.055, 0.14), fpSkinMat);
  palm.position.set(0, 0, -0.19);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.095), fpSkinMat);
  thumb.position.set(-0.072, 0.01, -0.20);
  thumb.rotation.y = 0.38;
  fpHandGroup.add(forearm, wrist, palm, thumb);
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.026, 0.105), fpSkinMat);
    finger.position.set(-0.042 + f * 0.028, -0.008, -0.295);
    finger.rotation.x = 0.16;
    fpHandGroup.add(finger);
  }
})();

// Lighting
const hemi = new THREE.HemisphereLight(0xf6f9ff, 0x9fa8a0, 0.72);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff6e8, 0.92);
sun.castShadow = true;
sun.shadow.mapSize.width = 2048;
sun.shadow.mapSize.height = 2048;
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 200;
const d = 55;
sun.shadow.camera.left = -d;
sun.shadow.camera.right = d;
sun.shadow.camera.top = d;
sun.shadow.camera.bottom = -d;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

const fill = new THREE.DirectionalLight(0xdbe8ff, 0.28);
fill.position.set(-40, 35, 30);
scene.add(fill);

// House center in Three.js feet
const CENTER = new THREE.Vector3(31.6, 3.0, -19.0);
sun.target.position.copy(CENTER);

// Procedural Grass + Soil Lawn Ground Texture (no artificial grid!)
const grassCanvas = document.createElement('canvas');
grassCanvas.width = 256;
grassCanvas.height = 256;
const gctx = grassCanvas.getContext('2d');
gctx.fillStyle = '#d4ded0';
gctx.fillRect(0, 0, 256, 256);
// Organic soil speckles & grass-blade texture (neutral light base so DAY_GROUND tints cleanly by season)
for (let i = 0; i < 3400; i++) {
  const gx = (i * 73) % 256;
  const gy = (i * 151) % 256;
  const isSoil = (i % 7 === 0);
  gctx.fillStyle = isSoil ? 'rgba(92, 68, 46, 0.22)' : (i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(60, 88, 52, 0.16)');
  gctx.fillRect(gx, gy, isSoil ? 3 : 2, isSoil ? 2 : 5);
}
const grassTex = new THREE.CanvasTexture(grassCanvas);
grassTex.wrapS = THREE.RepeatWrapping;
grassTex.wrapT = THREE.RepeatWrapping;
grassTex.repeat.set(100, 100);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(1000, 1000),
  new THREE.MeshStandardMaterial({ color: 0x8db87c, map: grassTex, roughness: 0.96, metalness: 0.0 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(CENTER.x, -0.51, CENTER.z);
ground.receiveShadow = true;
scene.add(ground);

// Keep hidden grid reference for backward compatibility (replaced by grass & soil)
const grid = new THREE.GridHelper(160, 80, 0x9aa69b, 0xb8c3b5);
grid.position.set(CENTER.x, -0.50, CENTER.z);
grid.material.opacity = 0;
grid.material.transparent = true;
grid.visible = false;
scene.add(grid);

// Seasonal Outdoor Yard: Perimeter Soil/Mulch Garden Beds, Shrubs & Flowers (STL-isolated)
const outdoorYardGroup = new THREE.Group();
outdoorYardGroup.name = 'Outdoor_Yard';
scene.add(outdoorYardGroup);
const yardSoilMat = new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.95 });
const yardShrubMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.85 });
const yardFlowerStemsMat = new THREE.MeshStandardMaterial({ color: 0x2f6f31, roughness: 0.8 });
const yardFlowerGroups = [];
(() => {
  const addSoilBed = (x0, x1, z0, z1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.10, z1 - z0), yardSoilMat);
    m.position.set((x0 + x1) * 0.5, -0.46, (z0 + z1) * 0.5);
    m.receiveShadow = true;
    outdoorYardGroup.add(m);
  };
  // Perimeter mulch/soil beds around the house (strictly outside walls, porch & rear deck)
  addSoilBed(1.5, 37.0, 0.4, 3.2);      // Front Living/Bed2 garden bed
  addSoilBed(51.2, 62.5, -4.3, -1.6);   // Front East Office garden bed
  addSoilBed(-3.0, -0.4, -24.5, -1.5);  // West side garden bed
  addSoilBed(63.5, 66.2, -36.0, -6.0);  // East side garden bed
  addSoilBed(46.0, 62.0, -40.5, -38.0); // Rear Master garden bed

  // Perimeter shrubs
  const shrubPts = [
    [4, 1.8], [11, 1.9], [19, 1.8], [27, 1.9], [34, 1.8],
    [53.5, -2.9], [59.5, -2.9],
    [-1.7, -5.0], [-1.7, -13.0], [-1.7, -21.0],
    [64.8, -10.0], [64.8, -21.0], [64.8, -32.0],
    [50.0, -39.2], [58.0, -39.2]
  ];
  shrubPts.forEach(([sx, sz], idx) => {
    const r = 0.72 + (idx % 3) * 0.16;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), yardShrubMat);
    b.scale.set(1.15, 0.85, 1.15);
    b.position.set(sx, -0.42 + r * 0.58, sz);
    b.castShadow = true;
    b.receiveShadow = true;
    outdoorYardGroup.add(b);
  });

  // Seasonal flower clusters seated in soil beds & lawn edges
  const petalColors = [0xf43f5e, 0xfacc15, 0xa855f7, 0xfb923c, 0xf8fafc, 0xec4899];
  const flowerPts = [
    [6.5, 2.2], [8.5, 1.6], [13.5, 2.3], [16.2, 1.7], [21.5, 2.2], [24.2, 1.6], [29.8, 2.3], [32.2, 1.7],
    [55.5, -2.6], [57.2, -3.2], [61.2, -2.7],
    [-1.6, -8.5], [-1.8, -16.5], [-1.5, -23.0],
    [64.7, -15.5], [64.9, -26.5],
    [47.8, -39.1], [53.8, -39.3], [60.2, -39.0],
    [39.8, 2.4], [49.4, 1.2], [14.0, 5.2], [26.0, 5.8]
  ];
  flowerPts.forEach(([fx, fz], idx) => {
    const fg = new THREE.Group();
    fg.position.set(fx, -0.41, fz);
    const pMat = new THREE.MeshStandardMaterial({ color: petalColors[idx % petalColors.length], roughness: 0.55 });
    for (let k = 0; k < 4; k++) {
      const ox = ((k % 2) - 0.5) * 0.42;
      const oz = (Math.floor(k / 2) - 0.5) * 0.42;
      const h = 0.34 + ((idx + k) % 3) * 0.12;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, h, 5), yardFlowerStemsMat);
      stem.position.set(ox, h * 0.5, oz);
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), pMat);
      bloom.position.set(ox, h + 0.06, oz);
      fg.add(stem, bloom);
    }
    outdoorYardGroup.add(fg);
    yardFlowerGroups.push(fg);
  });
})();

// Mesh & Edge Helpers
const backClipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e6);
const structWallMeshes = [];
const layerGroups = {};
const allEdgeLines = [];
const edgeMat = new THREE.LineBasicMaterial({ color: 0x262c34, transparent: true, opacity: 0.55 });

// Interior Recessed Ceiling Lights (warm 2800K, fade on at dusk/night)
const recessedLightsGroup = new THREE.Group();
recessedLightsGroup.name = 'Recessed_Lights';
recessedLightsGroup.visible = true;
scene.add(recessedLightsGroup);

const interactiveGroup = new THREE.Group();
interactiveGroup.name = 'Interactive_Fixtures';
scene.add(interactiveGroup);
const interactiveHitMeshes = [];
const doorObstacles = []; // { label, cx, cz, box: [x1,x2,z1,z2], isClosed: () => boolean, toggle: () => void }
const tourActions = new Map(); // name -> { open?, close?, on?, off?, auto?, toggle }
const animatedFixtures = []; // { update(dt, elapsed) }

// ==================== Real-Time Planar Mirror Reflector ====================
let _isRenderingMirror = false;
function createRealMirror(width, height, tintHex = 0xdbe8f2) {
  const rt = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat
  });
  if (THREE.sRGBEncoding !== undefined) rt.texture.encoding = THREE.sRGBEncoding;

  const textureMatrix = new THREE.Matrix4();
  const virtualCamera = new THREE.PerspectiveCamera();
  const reflectorPlane = new THREE.Plane();
  const normal = new THREE.Vector3();
  const reflectorWorldPosition = new THREE.Vector3();
  const cameraWorldPosition = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPosition = new THREE.Vector3(0, 0, -1);
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const q = new THREE.Vector4();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      color: { value: new THREE.Color(tintHex) },
      tDiffuse: { value: rt.texture },
      textureMatrix: { value: textureMatrix }
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      void main() {
        vUv = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 color;
      uniform sampler2D tDiffuse;
      varying vec4 vUv;
      void main() {
        vec4 base = texture2DProj(tDiffuse, vUv);
        vec3 refl = mix(base.rgb, color, 0.10);
        gl_FragColor = vec4(refl, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.userData.isRealMirror = true;
  mesh.onBeforeRender = function (rend, scn, cam) {
    if (_isRenderingMirror) return;
    reflectorWorldPosition.setFromMatrixPosition(mesh.matrixWorld);
    cameraWorldPosition.setFromMatrixPosition(cam.matrixWorld);
    if (reflectorWorldPosition.distanceToSquared(cameraWorldPosition) > 30 * 30) return;

    rotationMatrix.extractRotation(mesh.matrixWorld);
    normal.set(0, 0, 1).applyMatrix4(rotationMatrix);
    view.subVectors(reflectorWorldPosition, cameraWorldPosition);
    if (view.dot(normal) > 0) return;

    view.reflect(normal).negate().add(reflectorWorldPosition);
    rotationMatrix.extractRotation(cam.matrixWorld);
    lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
    target.subVectors(reflectorWorldPosition, lookAtPosition).reflect(normal).negate().add(reflectorWorldPosition);

    virtualCamera.position.copy(view);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
    virtualCamera.lookAt(target);
    virtualCamera.far = cam.far;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(cam.projectionMatrix);

    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);
    textureMatrix.multiply(mesh.matrixWorld);

    reflectorPlane.setFromNormalAndCoplanarPoint(normal, reflectorWorldPosition);
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(reflectorPlane.normal.x, reflectorPlane.normal.y, reflectorPlane.normal.z, reflectorPlane.constant);
    const proj = virtualCamera.projectionMatrix.elements;
    q.x = (Math.sign(clipPlane.x) + proj[8]) / proj[0];
    q.y = (Math.sign(clipPlane.y) + proj[9]) / proj[5];
    q.z = -1.0;
    q.w = (1.0 + proj[10]) / proj[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
    proj[2] = clipPlane.x;
    proj[6] = clipPlane.y;
    proj[10] = clipPlane.z + 1.0 - 0.003;
    proj[14] = clipPlane.w;

    const prevTarget = rend.getRenderTarget();
    const prevShadowAuto = rend.shadowMap.autoUpdate;
    const prevAvatarVis = (typeof avatarGroup !== 'undefined' && avatarGroup) ? avatarGroup.visible : null;
    _isRenderingMirror = true;
    mesh.visible = false;
    // Show player avatar in the mirror even in 1st-person Play Mode!
    if (prevAvatarVis !== null && mode === 'walk' && walkStyle === 'first') {
      avatarGroup.visible = true;
    }
    try {
      rend.shadowMap.autoUpdate = false;
      rend.setRenderTarget(rt);
      rend.state.buffers.depth.setMask(true);
      if (rend.autoClear === false) rend.clear();
      rend.render(scn, virtualCamera);
    } finally {
      if (prevAvatarVis !== null) avatarGroup.visible = prevAvatarVis;
      mesh.visible = true;
      rend.shadowMap.autoUpdate = prevShadowAuto;
      rend.setRenderTarget(prevTarget);
      _isRenderingMirror = false;
    }
  };
  return mesh;
}

const recessedTrimMat = new THREE.MeshStandardMaterial({
  color: 0xd8dee6,
  roughness: 0.95,
  metalness: 0.0
});
const recessedTrimGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16);
const recessedBulbGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.07, 16);

// Fixture positions in architectural inches [xIn, yIn, zFt, hasPointLight, intensity, distance, label]
const RECESSED_LIGHT_DEFS = [
  [330, 85,  7.92, true,  1.45, 28, 'Living Room'],
  [270, 115, 7.92, true,  0.95, 18, 'Living Room West'],
  [392, 395, 7.92, true,  1.50, 24, 'Kitchen'],
  [365, 345, 7.92, true,  0.95, 18, 'Kitchen Island'],
  [363, 250, 7.92, true,  1.35, 22, 'Dining'],
  [660, 380, 7.92, true,  1.45, 26, 'Master Suite'],
  [704, 236, 7.92, true,  0.95, 16, 'Master W.I.C.'],
  [60,  235, 7.92, true,  1.35, 24, 'Bedroom #1', true],
  [82,  85,  7.92, true,  1.35, 24, 'Bedroom #2', true],
  [192, 270, 7.92, true,  0.95, 16, 'Bath #1'],
  [164, 378, 7.92, true,  1.30, 22, '4-Season Room'],
  [508, 382, 7.92, true,  0.95, 16, 'Pantry'],
  [685, 112, 7.92, true,  1.35, 24, 'Office'],
  [536, 108, 7.92, true,  1.35, 20, 'Foyer / Entry'],
  [534, 155, 7.92, true,  1.35, 24, 'Foyer / Hall'],
  [548, 256, 7.92, true,  0.95, 16, 'Bath #2'],
  [476, 112, 7.92, true,  0.90, 14, 'Powder Rm'],
  [538, 33,  7.75, true,  1.25, 18, 'Covered Porch']
];

const recessedLightItems = [];
const lightSwitchRoots = [];
const SWITCH_POS_KEY = 'home3d_switches_v1';

// Exact interior wall-mounted switch defaults [x, y, z, rotY] keyed by RECESSED_LIGHT_DEFS label
const LIGHT_SWITCH_DEFS = {
  'Living Room':      [18.80, 4.0, -13.63, 0],
  'Living Room West': [19.20, 4.0, -13.63, 0],
  'Kitchen':          [38.60, 4.0, -25.75, Math.PI],
  'Kitchen Island':   [39.00, 4.0, -25.75, Math.PI],
  'Dining':           [37.50, 4.0, -18.20, -Math.PI * 0.5],
  'Master Suite':     [55.10, 4.0, -25.75, Math.PI],
  'Master W.I.C.':    [54.63, 4.0, -18.85, Math.PI * 0.5],
  'Bedroom #1':       [9.60,  4.0, -14.00, Math.PI],
  'Bedroom #2':       [9.60,  4.0, -13.63, 0],
  'Bath #1':          [12.63, 4.0, -18.40, Math.PI * 0.5],
  '4-Season Room':    [18.67, 4.0, -27.50, -Math.PI * 0.5],
  'Pantry':           [40.38, 4.0, -29.05, Math.PI * 0.5],
  'Office':           [54.80, 4.0, -13.63, 0],
  'Foyer / Entry':    [46.80, 4.0, -5.25,  Math.PI],
  'Covered Porch':    [47.20, 4.0, -5.25,  Math.PI],
  'Foyer / Hall':     [45.00, 4.0, -17.17, 0],
  'Bath #2':          [50.38, 4.0, -21.95, -Math.PI * 0.5],
  'Powder Rm':        [41.13, 4.0, -9.00,  -Math.PI * 0.5]
};

const switchPlateMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.42, metalness: 0.04 });
const switchBezelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.48, metalness: 0.06 });
const switchRockerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.05 });
const switchScrewMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.65 });
const switchPlateGeo = new THREE.BoxGeometry(0.28, 0.44, 0.035);
const switchBezelGeo = new THREE.BoxGeometry(0.14, 0.26, 0.042);
const switchRockerGeo = new THREE.BoxGeometry(0.11, 0.21, 0.045);
const switchScrewGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.04, 8);
const switchLedGeo = new THREE.SphereGeometry(0.014, 8, 8);

function saveLightSwitchPositions() {
  try {
    const out = {};
    for (let i = 0; i < lightSwitchRoots.length; i++) {
      const sw = lightSwitchRoots[i];
      out[sw.userData.switchLabel] = {
        x: +sw.position.x.toFixed(4),
        y: +sw.position.y.toFixed(4),
        z: +sw.position.z.toFixed(4),
        rotY: +sw.rotation.y.toFixed(5)
      };
    }
    localStorage.setItem(SWITCH_POS_KEY, JSON.stringify(out));
  } catch (_) {}
}

function loadLightSwitchPositions() {
  try {
    const raw = localStorage.getItem(SWITCH_POS_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return;
    for (let i = 0; i < lightSwitchRoots.length; i++) {
      const sw = lightSwitchRoots[i];
      const saved = data[sw.userData.switchLabel];
      if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && Number.isFinite(saved.z)) {
        sw.position.set(saved.x, saved.y, saved.z);
        if (Number.isFinite(saved.rotY)) sw.rotation.y = saved.rotY;
      }
    }
  } catch (_) {}
}

function resetLightSwitchPositions() {
  for (let i = 0; i < lightSwitchRoots.length; i++) {
    const sw = lightSwitchRoots[i];
    const d = sw.userData.defaultSwitchPos;
    if (d) {
      sw.position.set(d.x, d.y, d.z);
      sw.rotation.y = d.rotY;
    }
  }
  try { localStorage.removeItem(SWITCH_POS_KEY); } catch (_) {}
}

let lastRecessFactor = 0;
const beamCanvas = document.createElement('canvas');
beamCanvas.width = 1;
beamCanvas.height = 64;
const beamCtx = beamCanvas.getContext('2d');
const beamGrad = beamCtx.createLinearGradient(0, 0, 0, 64);
beamGrad.addColorStop(0.0, 'rgba(255,255,255,0.55)');
beamGrad.addColorStop(0.35, 'rgba(255,255,255,0.14)');
beamGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
beamCtx.fillStyle = beamGrad;
beamCtx.fillRect(0, 0, 1, 64);
const beamAlphaTex = new THREE.CanvasTexture(beamCanvas);

const recessedBeamGeo = new THREE.CylinderGeometry(0.20, 0.72, 1.5, 16, 1, true);

function syncRecessedItem(item) {
  const eff = (item.group && !item.group.visible)
    ? 0.0
    : (item.manualState === true ? 1.0 : (item.manualState === false ? 0.0 : lastRecessFactor));
  item.glowMat.emissiveIntensity = 1.25 * eff;
  item.glowMat.color.setHex(eff > 0.05 ? 0xfff1d6 : 0xb8c0cc);
  item.beamMat.opacity = 0.02 * eff;
  item.beam.visible = eff > 0.01;
  if (item.light) item.light.intensity = item.baseIntensity * eff;
  const isOn = eff > 0.25;
  if (item.switchRocker) {
    item.switchRocker.rotation.x = isOn ? -0.22 : 0.22;
  }
  if (item.switchLedMat) {
    item.switchLedMat.color.setHex(isOn ? 0x4ade80 : 0x94a3b8);
    item.switchLedMat.emissive.setHex(isOn ? 0x22c55e : 0xf59e0b);
    item.switchLedMat.emissiveIntensity = isOn ? 1.1 : 0.35;
  }
}

const ceilingFanMetalMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.35, metalness: 0.45 });
const ceilingFanBladeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.08, side: THREE.DoubleSide });

RECESSED_LIGHT_DEFS.forEach(([xIn, yIn, zFt, hasLight, baseIntensity, distance, label, isCeilingFan = false]) => {
  const wx = xIn / 12;
  const wz = -yIn / 12;
  const fixtureGroup = new THREE.Group();
  recessedLightsGroup.add(fixtureGroup);

  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xb8c0cc,
    emissive: 0xffcf86,
    emissiveIntensity: 0,
    roughness: 0.25
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    alphaMap: beamAlphaTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const hitParts = [];
  let beamY = zFt - 0.80;
  let lightY = zFt - 0.90;

  if (isCeilingFan) {
    const fanRoot = new THREE.Group();
    fanRoot.position.set(wx, zFt + 0.06, wz);
    fixtureGroup.add(fanRoot);

    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.14, 16), ceilingFanMetalMat);
    canopy.position.set(0, -0.07, 0);
    const downrod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.62, 12), ceilingFanMetalMat);
    downrod.position.set(0, -0.40, 0);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.24, 18), ceilingFanMetalMat);
    motor.position.set(0, -0.76, 0);
    const bulbDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      glowMat
    );
    bulbDome.position.set(0, -0.84, 0);
    fanRoot.add(canopy, downrod, motor, bulbDome);
    hitParts.push(canopy, motor, bulbDome);

    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, -0.76, 0);
    for (let b = 0; b < 5; b++) {
      const arm = new THREE.Group();
      arm.rotation.y = (b * Math.PI * 2) / 5;
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.32), ceilingFanMetalMat);
      bracket.position.set(0, 0, 0.38);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.50), ceilingFanBladeMat);
      blade.position.set(0, 0.01, 1.18);
      blade.rotation.z = 0.12;
      arm.add(bracket, blade);
      bladePivot.add(arm);
      hitParts.push(blade);
    }
    fanRoot.add(bladePivot);

    animatedFixtures.push({
      update(dt) {
        if (!fixtureGroup.visible) return;
        bladePivot.rotation.y -= dt * 4.8;
      }
    });

    beamY = zFt - 1.56;
    lightY = zFt - 1.12;
  } else {
    const trim = new THREE.Mesh(recessedTrimGeo, recessedTrimMat);
    trim.position.set(wx, zFt + 0.06, wz);
    fixtureGroup.add(trim);

    const bulb = new THREE.Mesh(recessedBulbGeo, glowMat);
    bulb.position.set(wx, zFt + 0.04, wz);
    fixtureGroup.add(bulb);
    hitParts.push(trim, bulb);
  }

  const beam = new THREE.Mesh(recessedBeamGeo, beamMat);
  beam.position.set(wx, beamY, wz);
  beam.visible = false;
  fixtureGroup.add(beam);

  let pt = null;
  if (hasLight) {
    pt = new THREE.PointLight(0xffd28a, 0, distance, 1.7);
    pt.position.set(wx, lightY, wz);
    pt.castShadow = false;
    fixtureGroup.add(pt);
  }

  const item = { group: fixtureGroup, wx, wz, light: pt, baseIntensity, glowMat, beamMat, beam, manualState: null, label };
  recessedLightItems.push(item);

  const toggleLight = () => {
    const curOn = item.manualState === true || (item.manualState === null && lastRecessFactor > 0.25);
    item.manualState = !curOn;
    syncRecessedItem(item);
    showToast(`${label} ${isCeilingFan ? 'Fan Light' : 'Light'}: ${item.manualState ? 'ON' : 'OFF'}`);
  };
  tourActions.set('Light:' + label, {
    on: () => { item.manualState = true; syncRecessedItem(item); showToast(`${label} ${isCeilingFan ? 'Fan Light' : 'Light'}: ON`); },
    off: () => { item.manualState = false; syncRecessedItem(item); showToast(`${label} ${isCeilingFan ? 'Fan Light' : 'Light'}: OFF`); },
    auto: () => { item.manualState = null; syncRecessedItem(item); },
    toggle: toggleLight
  });
  hitParts.forEach((m) => {
    m.userData.onInteractiveClick = toggleLight;
    m.userData.isLightToggle = true;
    interactiveHitMeshes.push(m);
  });

  // Wall-mounted Light Switch for this room light (interactive via O key, click, and draggable in Orbit mode)
  const swDef = LIGHT_SWITCH_DEFS[label];
  if (swDef) {
    const [sx, sy, sz, rotY] = swDef;
    const nx = Math.sin(rotY);
    const nz = Math.cos(rotY);
    const px = sx + nx * 0.018;
    const pz = sz + nz * 0.018;

    const switchRoot = new THREE.Group();
    switchRoot.name = `LightSwitch_${label}`;
    switchRoot.position.set(px, sy, pz);
    switchRoot.rotation.y = rotY;
    switchRoot.userData.isLightSwitchRoot = true;
    switchRoot.userData.switchLabel = label;
    switchRoot.userData.defaultSwitchPos = { x: px, y: sy, z: pz, rotY };
    fixtureGroup.add(switchRoot);
    lightSwitchRoots.push(switchRoot);

    const plate = new THREE.Mesh(switchPlateGeo, switchPlateMat);
    plate.position.set(0, 0, 0.018);
    plate.castShadow = true;
    plate.receiveShadow = true;

    const bezel = new THREE.Mesh(switchBezelGeo, switchBezelMat);
    bezel.position.set(0, 0, 0.024);

    const rocker = new THREE.Mesh(switchRockerGeo, switchRockerMat);
    rocker.position.set(0, 0, 0.042);
    rocker.rotation.x = 0.22;

    const screwTop = new THREE.Mesh(switchScrewGeo, switchScrewMat);
    screwTop.rotation.x = Math.PI * 0.5;
    screwTop.position.set(0, 0.165, 0.022);

    const screwBot = new THREE.Mesh(switchScrewGeo, switchScrewMat);
    screwBot.rotation.x = Math.PI * 0.5;
    screwBot.position.set(0, -0.165, 0.022);

    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.3
    });
    const ledDot = new THREE.Mesh(switchLedGeo, ledMat);
    ledDot.position.set(0.085, 0.165, 0.036);

    switchRoot.add(plate, bezel, rocker, screwTop, screwBot, ledDot);
    item.switchRoot = switchRoot;
    item.switchRocker = rocker;
    item.switchLedMat = ledMat;

    [plate, bezel, rocker, ledDot].forEach((m) => {
      m.userData.onInteractiveClick = toggleLight;
      m.userData.isLightSwitch = true;
      m.userData.switchRoot = switchRoot;
      m.userData.switchLabel = label;
      interactiveHitMeshes.push(m);
    });
  }
});
loadLightSwitchPositions();

// Toggleable House Roof / Ceiling Cap (Shortcut: C in View & Play modes, excluded from STL export)
const ROOF_STYLE_KEY = 'home3d_roof_style_v1';
const roofGroup = new THREE.Group();
roofGroup.name = 'House_Roof';
roofGroup.visible = false;
scene.add(roofGroup);

const roofPitchedGroup = new THREE.Group();
const roofFlatGroup = new THREE.Group();
roofGroup.add(roofPitchedGroup, roofFlatGroup);

const roofShingleMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.86, metalness: 0.06, side: THREE.DoubleSide });
const roofFlatTopMat = new THREE.MeshStandardMaterial({ color: 0xd8dce2, roughness: 0.85, metalness: 0.04 });

(() => {
  // Pure matte MeshLambertMaterial (FrontSide facing downward) eliminates grazing-angle PointLight specular flashing on the ceiling
  const ceilingMat = new THREE.MeshLambertMaterial({ color: 0xf4f1ea, side: THREE.FrontSide });
  const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xedeae2, roughness: 0.62 });

  // Exact vertex-built architectural hip roof (zero valleys, snow sheds cleanly off all 4 outer eaves)
  const buildHipRoofGeometry = (x0, x1, z0, z1, baseY, peakH) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const topY = baseY + peakH;
    const pos = [];
    const tri = (ax, ay, az, bx, by, bz, cx2, cy2, cz2) => {
      pos.push(ax, ay, az, bx, by, bz, cx2, cy2, cz2);
    };
    const quad = (a, b, c, d2) => {
      tri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      tri(a[0], a[1], a[2], c[0], c[1], c[2], d2[0], d2[1], d2[2]);
    };

    const nw = [x0, baseY, z0];
    const ne = [x1, baseY, z0];
    const se = [x1, baseY, z1];
    const sw = [x0, baseY, z1];

    const inset = Math.min(d * 0.48, w * 0.34);
    const rW = [x0 + inset, topY, cz];
    const rE = [x1 - inset, topY, cz];
    quad(nw, ne, rE, rW); // North slope
    quad(se, sw, rW, rE); // South slope
    tri(sw[0], sw[1], sw[2], nw[0], nw[1], nw[2], rW[0], rW[1], rW[2]); // West hip
    tri(ne[0], ne[1], ne[2], se[0], se[1], se[2], rE[0], rE[1], rE[2]); // East hip

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return geo;
  };

  // Interior flat drywall ceiling (y=8.02) & non-overlapping Flat Roof slabs (y=[8.08, 8.50])
  const addInteriorCeilingAndFlat = (x0, x1, z0, z1) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilingMat);
    ceil.rotation.x = Math.PI * 0.5;
    ceil.position.set(cx, 8.02, cz);
    ceil.receiveShadow = false;
    roofGroup.add(ceil);

    const flatSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), roofFlatTopMat);
    flatSlab.position.set(cx, 8.29, cz);
    flatSlab.castShadow = true;
    flatSlab.receiveShadow = true;
    roofFlatGroup.add(flatSlab);
  };

  addInteriorCeilingAndFlat(0.00, 38.17, -25.75,  0.00);
  addInteriorCeilingAndFlat(8.17, 63.17, -37.75, -25.75);
  addInteriorCeilingAndFlat(38.17, 63.17, -25.75, -4.75);
  addInteriorCeilingAndFlat(41.20, 48.40, -5.00,  -0.75);

  // Single continuous valley-free hip roof cleanly above interior ceiling (fascia y=[8.08, 8.48])
  const rx0 = -0.85, rx1 = 64.02, rz0 = -38.60, rz1 = 0.85;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(rx1 - rx0, 0.40, rz1 - rz0), fasciaMat);
  fascia.position.set((rx0 + rx1) * 0.5, 8.28, (rz0 + rz1) * 0.5);
  fascia.castShadow = true;
  fascia.receiveShadow = true;
  roofPitchedGroup.add(fascia);

  const unifiedHip = new THREE.Mesh(buildHipRoofGeometry(rx0, rx1, rz0, rz1, 8.48, 6.8), roofShingleMat);
  unifiedHip.castShadow = true;
  unifiedHip.receiveShadow = true;
  roofPitchedGroup.add(unifiedHip);
})();

let roofStyle = null; // 'pitched' | 'flat' | null (prompt once)
try {
  const saved = localStorage.getItem(ROOF_STYLE_KEY);
  if (saved === 'pitched' || saved === 'flat') roofStyle = saved;
} catch (_) {}

const roofModalEl = document.getElementById('roof-modal');
const ctrlRoofPitchedBtn = document.getElementById('btn-ctrl-roof-pitched');
const ctrlRoofFlatBtn = document.getElementById('btn-ctrl-roof-flat');
function applyRoofStyle(style) {
  roofStyle = style === 'flat' ? 'flat' : 'pitched';
  roofPitchedGroup.visible = (roofStyle === 'pitched');
  roofFlatGroup.visible = (roofStyle === 'flat');
  if (ctrlRoofPitchedBtn) ctrlRoofPitchedBtn.classList.toggle('primary', roofStyle === 'pitched');
  if (ctrlRoofFlatBtn) ctrlRoofFlatBtn.classList.toggle('primary', roofStyle === 'flat');
  try { localStorage.setItem(ROOF_STYLE_KEY, roofStyle); } catch (_) {}
}
if (roofStyle) applyRoofStyle(roofStyle);

if (ctrlRoofPitchedBtn) {
  ctrlRoofPitchedBtn.onclick = () => { applyRoofStyle('pitched'); setRoofVisible(true); };
}
if (ctrlRoofFlatBtn) {
  ctrlRoofFlatBtn.onclick = () => { applyRoofStyle('flat'); setRoofVisible(true); };
}

function setRoofVisible(visible, silent = false) {
  const wantOn = Boolean(visible);
  if (wantOn && !roofStyle && roofModalEl) {
    roofModalEl.classList.add('open');
    return;
  }
  if (wantOn && roofStyle) applyRoofStyle(roofStyle);
  roofGroup.visible = wantOn;
  const optRoof = document.getElementById('opt-roof');
  if (optRoof) optRoof.checked = roofGroup.visible;
  if (!silent) {
    const lbl = roofStyle === 'flat' ? 'Flat Ceiling' : 'Pitched Roof';
    showToast(`${lbl}: ${roofGroup.visible ? 'ON' : 'OFF'}`);
  }
}

const btnRoofPitched = document.getElementById('btn-roof-pitched');
const btnRoofFlat = document.getElementById('btn-roof-flat');
if (btnRoofPitched) {
  btnRoofPitched.onclick = () => {
    applyRoofStyle('pitched');
    roofModalEl.classList.remove('open');
    setRoofVisible(true);
  };
}
if (btnRoofFlat) {
  btnRoofFlat.onclick = () => {
    applyRoofStyle('flat');
    roofModalEl.classList.remove('open');
    setRoofVisible(true);
  };
}

const DAY_SKY = new THREE.Color(0xd9e1ea);
const SUNSET_SKY = new THREE.Color(0xc98463);
const NIGHT_SKY = new THREE.Color(0x0b1120);
const DAY_GROUND = new THREE.Color(0xcbd5c6);
const SUNSET_GROUND = new THREE.Color(0x7c7468);
const NIGHT_GROUND = new THREE.Color(0x141b24);
const DAY_SUN = new THREE.Color(0xfff6e8);
const SUNSET_SUN = new THREE.Color(0xff9b54);
const NIGHT_MOON = new THREE.Color(0x7da4e0);
const DAY_HEMI_SKY = new THREE.Color(0xf6f9ff);
const NIGHT_HEMI_SKY = new THREE.Color(0x28385c);
const DAY_HEMI_GND = new THREE.Color(0x9fa8a0);
const NIGHT_HEMI_GND = new THREE.Color(0x0d1219);
const DAY_EDGE = new THREE.Color(0x262c34);
const NIGHT_EDGE = new THREE.Color(0x0e1420);
const tmpSkyColor = new THREE.Color();

// Visible 3D sun & subtle moon in the sky (kept outside layerGroups so STL export is unaffected)
const skySunGroup = new THREE.Group();
skySunGroup.name = 'Sky_Sun';
const skySunCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false });
const skySunCore = new THREE.Mesh(new THREE.SphereGeometry(7.2, 24, 20), skySunCoreMat);
const skySunHaloMat = new THREE.MeshBasicMaterial({
  color: 0xffd27a,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false
});
const skySunHalo = new THREE.Mesh(new THREE.SphereGeometry(13.5, 24, 20), skySunHaloMat);
const skySunCoronaMat = new THREE.MeshBasicMaterial({
  color: 0xffb35c,
  transparent: true,
  opacity: 0.14,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fog: false
});
const skySunCorona = new THREE.Mesh(new THREE.SphereGeometry(22.0, 20, 16), skySunCoronaMat);
skySunGroup.add(skySunCore, skySunHalo, skySunCorona);
scene.add(skySunGroup);

const skyMoonMat = new THREE.MeshBasicMaterial({ color: 0xe6eeff, transparent: true, opacity: 0.9, fog: false });
const skyMoonMesh = new THREE.Mesh(new THREE.SphereGeometry(4.6, 20, 16), skyMoonMat);
skyMoonMesh.name = 'Sky_Moon';
skyMoonMesh.visible = false;
scene.add(skyMoonMesh);
const SKY_SUN_DAY_CORE = new THREE.Color(0xfff6cf);
const SKY_SUN_SET_CORE = new THREE.Color(0xff7d38);
const SKY_SUN_DAY_HALO = new THREE.Color(0xffd27a);
const SKY_SUN_SET_HALO = new THREE.Color(0xff6b2b);

const ZIP_STORAGE_KEY = 'home3d_zip_v1';
let lastSunDeg = 62;
let activeSeasonVal = 66;
let activeSeasonZip = '';

// Approximate US latitude by 5-digit ZIP prefix for astronomical sunrise/sunset calculation
function getZipLatitude(rawZip) {
  const z = String(rawZip || '').replace(/\D/g, '').slice(0, 5);
  if (z.length < 2) return 42.0;
  const p1 = Number(z[0]);
  const p2 = Number(z.slice(0, 2));
  if (p2 === 99) return 61.2; // AK
  if (p2 === 96) return 21.3; // HI
  if (p2 >= 97 && p2 <= 98) return 46.5; // OR / WA
  if (p2 >= 90 && p2 <= 93) return 34.0; // SoCal
  if (p2 >= 94 && p2 <= 95) return 38.0; // NorCal
  if (p2 >= 85 && p2 <= 86) return 33.4; // AZ
  if (p2 >= 87 && p2 <= 89) return 36.0; // NM / NV
  if (p2 >= 80 && p2 <= 84) return 40.5; // CO / UT / WY / ID
  if (p2 >= 32 && p2 <= 34) return 27.5; // FL
  if (p2 >= 75 && p2 <= 79) return 31.5; // TX
  if (p2 >= 70 && p2 <= 74) return 33.5; // LA / AR / OK
  if (p1 === 0) return 42.4; // New England
  if (p1 === 1) return 41.1; // Northeast US
  if (p1 === 2) return 37.5; // DC / MD / VA / NC / SC
  if (p1 === 3) return 33.8; // GA / AL / TN / MS
  if (p1 === 4) return 41.8; // MI / OH / IN / KY
  if (p1 === 5) return 44.5; // MN / WI / IA / ND / SD / MT
  if (p1 === 6) return 40.5; // IL / MO / KS / NE
  return 40.0;
}

function computeDaylightWindow(zip, seasonVal) {
  const latRad = THREE.MathUtils.degToRad(getZipLatitude(zip));
  // seasonVal: 0=Winter Solstice (-23.44 deg), 33.3=Spring (0), 66.6=Summer Solstice (+23.44 deg), 100=Fall (0)
  const declRad = THREE.MathUtils.degToRad(-23.44 * Math.cos((seasonVal / 66.67) * Math.PI));
  const cosH = THREE.MathUtils.clamp(-Math.tan(latRad) * Math.tan(declRad), -0.94, 0.94);
  const halfDay = Math.acos(cosH) * (12 / Math.PI);
  const p2 = Number(String(zip || '').replace(/\D/g, '').slice(0, 2));
  const noDst = (p2 === 85 || p2 === 86 || p2 === 96);
  const dst = (!noDst && seasonVal >= 22 && seasonVal <= 88) ? 1.0 : 0.0;
  const solarNoon = 12.1 + dst;
  return { sunrise: solarNoon - halfDay, sunset: solarNoon + halfDay, solarNoon };
}

function updateSun(deg) {
  lastSunDeg = deg;
  const hour = ((6 + (deg / 180) * 12) % 24 + 24) % 24; // -90°=12:00 AM, 0°=6:00 AM, 90°=12:00 PM, 165°=5:00 PM
  const { sunrise, sunset } = computeDaylightWindow(activeSeasonZip, activeSeasonVal);

  // True astronomical sunset & night transitions driven by ZIP latitude + season
  const eveSunset = THREE.MathUtils.smoothstep(hour, sunset - 1.15, sunset + 0.15);
  const eveNight  = THREE.MathUtils.smoothstep(hour, sunset - 0.15, sunset + 0.75);
  const mornNight = 1.0 - THREE.MathUtils.smoothstep(hour, sunrise - 0.75, sunrise + 0.15);
  const mornDawn  = (1.0 - THREE.MathUtils.smoothstep(hour, sunrise - 0.15, sunrise + 1.15)) * (1.0 - mornNight);

  const nightFactor = Math.max(eveNight, mornNight);
  const sunsetFactor = Math.max(eveSunset * (1.0 - eveNight * 0.65), mornDawn);
  const recessFactor = Math.max(
    THREE.MathUtils.smoothstep(hour, sunset - 0.55, sunset + 0.45),
    1.0 - THREE.MathUtils.smoothstep(hour, sunrise - 0.45, sunrise + 0.55)
  );

  const rawDayFrac = (hour - sunrise) / Math.max(1, sunset - sunrise);
  const dayFrac = THREE.MathUtils.clamp(rawDayFrac, 0, 1);
  const sunArcRad = dayFrac * Math.PI;
  const radius = 85;
  const maxElev = THREE.MathUtils.lerp(36, 76, Math.sin(THREE.MathUtils.clamp((activeSeasonVal / 100) * Math.PI, 0, Math.PI)));
  const dayElev = Math.max(4, Math.sin(sunArcRad) * maxElev + 6);
  const elev = THREE.MathUtils.lerp(dayElev, 58, nightFactor);
  const x = CENTER.x + Math.cos(sunArcRad) * radius;
  const z = CENTER.z + Math.sin(sunArcRad) * 42 + 12;
  sun.position.set(x, elev, z);

  // Position visible 3D sun along the seasonal sky arc (hides cleanly below horizon at night)
  const skyArcRad = THREE.MathUtils.clamp(rawDayFrac, -0.08, 1.08) * Math.PI;
  const skyR = 175;
  const skySunX = CENTER.x + Math.cos(skyArcRad) * skyR;
  const skySunY = Math.sin(skyArcRad) * (maxElev * 1.95) - 6;
  const skySunZ = CENTER.z + Math.sin(skyArcRad) * 84 + 24;
  skySunGroup.position.set(skySunX, skySunY, skySunZ);
  const sunAboveHorizon = rawDayFrac > -0.05 && rawDayFrac < 1.05 && skySunY > -10 && nightFactor < 0.85;
  skySunGroup.visible = sunAboveHorizon;
  if (sunAboveHorizon) {
    const horizonFade = THREE.MathUtils.clamp((skySunY + 10) / 18, 0, 1) * (1 - nightFactor * 0.85);
    skySunCoreMat.color.copy(SKY_SUN_DAY_CORE).lerp(SKY_SUN_SET_CORE, sunsetFactor);
    skySunHaloMat.color.copy(SKY_SUN_DAY_HALO).lerp(SKY_SUN_SET_HALO, sunsetFactor);
    skySunCoronaMat.color.copy(SKY_SUN_DAY_HALO).lerp(SKY_SUN_SET_HALO, sunsetFactor);
    skySunHaloMat.opacity = 0.32 * horizonFade;
    skySunCoronaMat.opacity = 0.14 * horizonFade;
  }
  skyMoonMesh.visible = nightFactor > 0.35;
  if (skyMoonMesh.visible) {
    const nightFrac = ((hour - sunset + 24) % 24) / Math.max(1, 24 - (sunset - sunrise));
    const moonArc = THREE.MathUtils.clamp(nightFrac, 0.05, 0.95) * Math.PI;
    skyMoonMesh.position.set(
      CENTER.x + Math.cos(moonArc) * 165,
      Math.max(18, Math.sin(moonArc) * 105 + 14),
      CENTER.z - Math.sin(moonArc) * 65 - 24
    );
    skyMoonMat.opacity = THREE.MathUtils.clamp((nightFactor - 0.35) / 0.45, 0, 1) * 0.92;
  }

  // Sky, fog & body background
  tmpSkyColor.copy(DAY_SKY).lerp(SUNSET_SKY, sunsetFactor).lerp(NIGHT_SKY, nightFactor);
  scene.background.copy(tmpSkyColor);
  scene.fog.color.copy(tmpSkyColor);
  document.body.style.background = '#' + tmpSkyColor.getHexString();

  // Ground & structural edges
  ground.material.color.copy(DAY_GROUND).lerp(SUNSET_GROUND, sunsetFactor).lerp(NIGHT_GROUND, nightFactor);
  edgeMat.color.copy(DAY_EDGE).lerp(NIGHT_EDGE, nightFactor);
  edgeMat.opacity = THREE.MathUtils.lerp(0.55, 0.34, nightFactor);

  // Directional sun -> sunset -> cool moonlight, plus ambient fill
  sun.color.copy(DAY_SUN).lerp(SUNSET_SUN, sunsetFactor).lerp(NIGHT_MOON, nightFactor);
  const daySunInt = THREE.MathUtils.lerp(0.95, 0.54, sunsetFactor);
  sun.intensity = THREE.MathUtils.lerp(daySunInt, 0.14, nightFactor);
  hemi.color.copy(DAY_HEMI_SKY).lerp(NIGHT_HEMI_SKY, nightFactor);
  hemi.groundColor.copy(DAY_HEMI_GND).lerp(NIGHT_HEMI_GND, nightFactor);
  hemi.intensity = THREE.MathUtils.lerp(0.74, 0.15, nightFactor);
  fill.intensity = THREE.MathUtils.lerp(0.28, 0.05, nightFactor);

  // Interior recessed lights (respects individual manual clicks)
  lastRecessFactor = recessFactor;
  for (let i = 0; i < recessedLightItems.length; i++) {
    syncRecessedItem(recessedLightItems[i]);
  }

  let hh = Math.floor(hour);
  let mm = Math.round((hour - hh) * 60);
  if (mm === 60) { mm = 0; hh = (hh + 1) % 24; }
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = ((hh + 11) % 12) + 1;
  const phase = nightFactor > 0.65 ? ' · Night' : (recessFactor > 0.18 ? ' · Dusk' : '');
  document.getElementById('sun-label').textContent = `${h12}:${String(mm).padStart(2, '0')} ${ampm}${phase}`;
}
updateSun(62);

// ==================== ZIP-Matched 4-Season Environment (Winter -> Spring -> Summer -> Fall) ====================
function isInsideHouseFootprint(x, z) {
  if (x >= -0.9 && x <= 38.8 && z >= -26.4 && z <= 0.9) return true;
  if (x >= 7.5 && x <= 64.1 && z >= -38.6 && z <= -25.1) return true;
  if (x >= 37.5 && x <= 64.1 && z >= -26.4 && z <= -4.1) return true;
  if (x >= 40.5 && x <= 49.1 && z >= -5.6 && z <= 0.1) return true;
  return false;
}

// Volumetric 3D Sky Clouds (off by default on load; toggleable in Controls -> Display; outside STL export)
const skyCloudsGroup = new THREE.Group();
skyCloudsGroup.name = 'Sky_Clouds';
skyCloudsGroup.visible = false;
scene.add(skyCloudsGroup);
const optCloudsEl = document.getElementById('opt-clouds');
if (optCloudsEl) {
  optCloudsEl.checked = false;
  optCloudsEl.onchange = (e) => { skyCloudsGroup.visible = e.target.checked; };
}
const skyCloudMat = new THREE.MeshLambertMaterial({ color: 0xf4f7fb, transparent: true, opacity: 0.84 });
const skyCloudPuffs = [];
(() => {
  const puffGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let c = 0; c < 34; c++) {
    const cg = new THREE.Group();
    const cx = -320 + ((c * 137) % 700);
    const cz = -340 + ((c * 193) % 680);
    const cy = 58 + (c % 5) * 4.5;
    cg.position.set(cx, cy, cz);
    const nPuffs = 4 + (c % 3);
    for (let p = 0; p < nPuffs; p++) {
      const m = new THREE.Mesh(puffGeo, skyCloudMat);
      const r = 10 + ((c + p) % 4) * 4.5;
      m.scale.set(r * 1.45, r * 0.42, r * 1.15);
      m.position.set((p - (nPuffs - 1) * 0.5) * 14, (p % 2) * 2.4, ((p * 7) % 3 - 1) * 6);
      cg.add(m);
    }
    skyCloudsGroup.add(cg);
    skyCloudPuffs.push({ g: cg, speed: 0.7 + (c % 4) * 0.25 });
  }
})();
animatedFixtures.push({
  update(dt) {
    for (let i = 0; i < skyCloudPuffs.length; i++) {
      const c = skyCloudPuffs[i];
      c.g.position.x += c.speed * dt;
      if (c.g.position.x > 420) c.g.position.x = -380;
    }
  }
});

const SEASON_PARTICLE_COUNT = 1200;
const PARTICLE_SPAN = 340;
const CLOUD_SPAWN_Y = 60.0;
const seasonPartPos = new Float32Array(SEASON_PARTICLE_COUNT * 3);
const seasonPartDrift = new Float32Array(SEASON_PARTICLE_COUNT);
for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
  const px = CENTER.x + (Math.random() - 0.5) * PARTICLE_SPAN;
  const pz = CENTER.z + (Math.random() - 0.5) * PARTICLE_SPAN;
  const minY = isInsideHouseFootprint(px, pz) ? 14.5 : 0.3;
  seasonPartPos[i * 3]     = px;
  seasonPartPos[i * 3 + 1] = minY + Math.random() * (CLOUD_SPAWN_Y - minY);
  seasonPartPos[i * 3 + 2] = pz;
  seasonPartDrift[i] = Math.random() * Math.PI * 2;
}
const seasonPartGeo = new THREE.BufferGeometry();
seasonPartGeo.setAttribute('position', new THREE.BufferAttribute(seasonPartPos, 3));
const seasonPartMat = new THREE.PointsMaterial({
  color: 0xffffff,
  size: 0.46,
  transparent: true,
  opacity: 0.86,
  depthWrite: false
});
const seasonParticles = new THREE.Points(seasonPartGeo, seasonPartMat);
seasonParticles.name = 'Season_Particles';
seasonParticles.visible = false;
seasonParticles.frustumCulled = false;
scene.add(seasonParticles);

function isInsideAnyFloorFootprint(x, z) {
  if (isInsideHouseFootprint(x, z)) return true;
  if (mfInitialized && typeof mfState !== 'undefined') {
    for (const rec of mfState.floors.values()) {
      const ox = rec.offsetX || 0;
      const oz = rec.offsetZ || 0;
      if ((ox !== 0 || oz !== 0) && isInsideHouseFootprint(x - ox, z - oz)) return true;
      if (Array.isArray(rec.rooms)) {
        for (let i = 0; i < rec.rooms.length; i++) {
          const rm = rec.rooms[i];
          const rx = rm.x + ox, rz = rm.z + oz;
          if (x >= rx - rm.w * 0.5 - 0.6 && x <= rx + rm.w * 0.5 + 0.6 && z >= rz - rm.d * 0.5 - 0.6 && z <= rz + rm.d * 0.5 + 0.6) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function getHousePrecipitationCeilingY() {
  let baseTop = (roofGroup.visible && roofStyle === 'pitched') ? 14.5 : 8.85;
  if (mfInitialized && typeof mfState !== 'undefined' && typeof FLOOR_HEIGHT !== 'undefined') {
    if (mfState.viewMode === 'full' || mfState.viewMode === 'build') {
      let topFl = 0;
      mfState.floors.forEach((rec) => { if (rec.num > topFl) topFl = rec.num; });
      const stackedTop = (topFl + 1) * FLOOR_HEIGHT + (mfState.viewMode === 'full' ? 6.8 : 0.75);
      if (stackedTop > baseTop) baseTop = stackedTop;
    }
  }
  return baseTop;
}

let seasonFallSpeed = 0;
animatedFixtures.push({
  update(dt, elapsed) {
    if (!seasonParticles.visible || seasonFallSpeed <= 0) return;
    const arr = seasonPartGeo.attributes.position.array;
    const roofFloorY = getHousePrecipitationCeilingY();
    const spawnTopY = Math.max(CLOUD_SPAWN_Y, roofFloorY + 28.0);
    const refX = camera.position.x;
    const refZ = camera.position.z;
    const halfSpan = PARTICLE_SPAN * 0.5;
    for (let i = 0; i < SEASON_PARTICLE_COUNT; i++) {
      const xi = i * 3;
      arr[xi + 1] -= seasonFallSpeed * dt;
      arr[xi] += Math.sin(elapsed * 1.4 + seasonPartDrift[i]) * 0.75 * dt;
      // Seamlessly wrap particles around camera/player so snow/leaves fall everywhere from the clouds
      if (arr[xi] - refX > halfSpan) arr[xi] -= PARTICLE_SPAN;
      else if (arr[xi] - refX < -halfSpan) arr[xi] += PARTICLE_SPAN;
      if (arr[xi + 2] - refZ > halfSpan) arr[xi + 2] -= PARTICLE_SPAN;
      else if (arr[xi + 2] - refZ < -halfSpan) arr[xi + 2] += PARTICLE_SPAN;

      const minAllowedY = isInsideAnyFloorFootprint(arr[xi], arr[xi + 2]) ? roofFloorY : 0.2;
      if (arr[xi + 1] < minAllowedY) {
        arr[xi + 1] = spawnTopY - Math.random() * 6.0;
      }
    }
    seasonPartGeo.attributes.position.needsUpdate = true;
  }
});

function getZipClimateZone(rawZip) {
  const z = String(rawZip || '').replace(/\D/g, '').slice(0, 5);
  if (z.length < 2) return { zone: 'snowy', zip: '' };
  const p1 = Number(z[0]);
  const p2 = Number(z.slice(0, 2));
  if ((p2 >= 32 && p2 <= 34) || (p2 >= 75 && p2 <= 79) || (p2 >= 90 && p2 <= 91) || p2 === 93 || p2 === 96) {
    return { zone: 'tropical', zip: z };
  }
  if ((p2 >= 85 && p2 <= 89) || p2 === 92) {
    return { zone: 'desert', zip: z };
  }
  if (p1 === 0 || p1 === 1 || p1 === 4 || p1 === 5 || p1 === 6 || (p2 >= 80 && p2 <= 84) || p2 >= 97) {
    return { zone: 'snowy', zip: z };
  }
  return { zone: 'moderate', zip: z };
}

const SEASON_PALETTES = {
  snowy: {
    sky: [0xcbd9eb, 0xd4e6f7, 0xc7dff5, 0xd8d3cc],
    gnd: [0xeaf0f6, 0x9fc28d, 0x7ea86b, 0xb88958],
    roofSnow: [0.88, 0.0, 0.0, 0.0],
    winterNote: 'Snow'
  },
  moderate: {
    sky: [0xd0dce8, 0xd6e6f5, 0xc9dff2, 0xdad2c6],
    gnd: [0xd4dcd6, 0x9bc089, 0x7ca668, 0xb88b5a],
    roofSnow: [0.38, 0.0, 0.0, 0.0],
    winterNote: 'Light Frost'
  },
  tropical: {
    sky: [0xd4e8f7, 0xcce4f8, 0xbcdbf5, 0xd0e2f0],
    gnd: [0x9bb885, 0x86b570, 0x6fa35b, 0x8eb073],
    roofSnow: [0.0, 0.0, 0.0, 0.0],
    winterNote: 'Mild'
  },
  desert: {
    sky: [0xd8e5f2, 0xdce4ed, 0xe0d8c8, 0xdcd4c6],
    gnd: [0xc9beaa, 0xc4ba9a, 0xd2be99, 0xc6ae88],
    roofSnow: [0.0, 0.0, 0.0, 0.0],
    winterNote: 'Dry Mild'
  }
};

const BASE_SHINGLE_COL = new THREE.Color(0x3b424c);
const BASE_FLAT_COL = new THREE.Color(0xd8dce2);
const SNOW_WHITE_COL = new THREE.Color(0xf0f5fb);
const tmpC1 = new THREE.Color();
const tmpC2 = new THREE.Color();

function updateSeason(val, zipOverride) {
  const sVal = THREE.MathUtils.clamp(Number(val), 0, 100);
  const seasonZipEl = document.getElementById('season-zip');
  const costZipEl = document.getElementById('cost-zip');
  const activeZip = zipOverride !== undefined
    ? zipOverride
    : ((seasonZipEl && seasonZipEl.value.trim()) || '');
  const { zone, zip } = getZipClimateZone(activeZip);
  activeSeasonVal = sVal;
  activeSeasonZip = zip;
  const pal = SEASON_PALETTES[zone];

  // Map 0..100 across 4 stops: 0=Winter, 33.3=Spring, 66.6=Summer, 100=Fall
  const f = (sVal / 100) * 3;
  const idx = Math.min(2, Math.floor(f));
  const frac = f - idx;

  DAY_SKY.copy(tmpC1.setHex(pal.sky[idx])).lerp(tmpC2.setHex(pal.sky[idx + 1]), frac);
  DAY_GROUND.copy(tmpC1.setHex(pal.gnd[idx])).lerp(tmpC2.setHex(pal.gnd[idx + 1]), frac);

  const snowAmt = THREE.MathUtils.lerp(pal.roofSnow[idx], pal.roofSnow[idx + 1], frac);
  roofShingleMat.color.copy(BASE_SHINGLE_COL).lerp(SNOW_WHITE_COL, snowAmt);
  roofFlatTopMat.color.copy(BASE_FLAT_COL).lerp(SNOW_WHITE_COL, snowAmt);

  // Update perimeter soil, shrubs & seasonal flower blooms
  yardSoilMat.color.setHex(0x5c4028).lerp(SNOW_WHITE_COL, snowAmt * 0.72);
  const shrubPalette = [
    zone === 'snowy' ? 0x8ea0b2 : (zone === 'desert' ? 0x7b8c58 : 0x5c7356),
    0x4d8f3c,
    0x2f6e32,
    zone === 'tropical' || zone === 'desert' ? 0x587a46 : 0xb85c24
  ];
  yardShrubMat.color.copy(tmpC1.setHex(shrubPalette[idx])).lerp(tmpC2.setHex(shrubPalette[idx + 1]), frac);

  let flowerRatio = 0.0;
  let flowerScale = 1.0;
  if (sVal < 18) {
    flowerRatio = (zone === 'tropical' || zone === 'desert') ? 0.22 : 0.0;
    flowerScale = 0.65;
  } else if (sVal < 52) {
    flowerRatio = 1.0; // Peak Spring bloom!
    flowerScale = 1.05;
  } else if (sVal < 82) {
    flowerRatio = 0.72; // Summer flowers
    flowerScale = 0.90;
  } else {
    flowerRatio = 0.25; // Sparse late-fall blooms
    flowerScale = 0.68;
  }
  const visibleFlowerCount = Math.round(yardFlowerGroups.length * flowerRatio);
  for (let i = 0; i < yardFlowerGroups.length; i++) {
    const fg = yardFlowerGroups[i];
    fg.visible = i < visibleFlowerCount;
    fg.scale.setScalar(flowerScale);
  }

  // Seasonal weather particles (snowflakes in snowy/moderate winter; autumn leaves in fall)
  if (sVal <= 22 && (zone === 'snowy' || zone === 'moderate')) {
    seasonParticles.visible = true;
    seasonPartMat.color.setHex(0xffffff);
    seasonPartMat.size = zone === 'snowy' ? 0.44 : 0.30;
    seasonPartMat.opacity = (1 - sVal / 24) * (zone === 'snowy' ? 0.85 : 0.55);
    seasonFallSpeed = zone === 'snowy' ? 3.2 : 2.1;
  } else if (sVal >= 78 && zone !== 'tropical' && zone !== 'desert') {
    seasonParticles.visible = true;
    seasonPartMat.color.setHex(0xe07a24);
    seasonPartMat.size = 0.48;
    seasonPartMat.opacity = ((sVal - 76) / 24) * 0.82;
    seasonFallSpeed = 2.4;
  } else {
    seasonParticles.visible = false;
    seasonFallSpeed = 0;
  }

  const labelEl = document.getElementById('season-label');
  if (labelEl) {
    let name = 'Summer';
    if (sVal < 18) name = `Winter · ${pal.winterNote}`;
    else if (sVal < 50) name = 'Spring';
    else if (sVal < 82) name = 'Summer';
    else name = zone === 'snowy' || zone === 'moderate' ? 'Fall · Foliage' : 'Fall';
    labelEl.textContent = zip ? `${name} (${zip})` : name;
  }

  updateSun(lastSunDeg);
}

const seasonSliderEl = document.getElementById('season-slider');
const seasonZipInputEl = document.getElementById('season-zip');
const costZipSyncEl = document.getElementById('cost-zip');
const sunSliderEl = document.getElementById('sun-slider');
const chkLiveTimeEl = document.getElementById('chk-live-time');
const btnSetNowDate = document.getElementById('btn-set-now-date');
const btnZipLocate = document.getElementById('btn-zip-locate');
let liveTimeEnabled = true;

function syncLiveTimeUI() {
  if (chkLiveTimeEl) chkLiveTimeEl.checked = liveTimeEnabled;
  if (sunSliderEl) {
    sunSliderEl.style.opacity = liveTimeEnabled ? '0.45' : '1';
    sunSliderEl.style.filter = liveTimeEnabled ? 'grayscale(0.85)' : 'none';
  }
}

function saveZipPreference(rawZip) {
  const clean = String(rawZip || '').replace(/\D/g, '').slice(0, 5);
  if (clean.length === 5) {
    try { localStorage.setItem(ZIP_STORAGE_KEY, clean); } catch (_) {}
  }
}

function applyZipCode(rawZip, { persist = true } = {}) {
  const clean = String(rawZip || '').replace(/\D/g, '').slice(0, 5);
  if (seasonZipInputEl && seasonZipInputEl.value !== clean) seasonZipInputEl.value = clean;
  if (costZipSyncEl && costZipSyncEl.value !== clean) {
    costZipSyncEl.value = clean;
    costZipSyncEl.dispatchEvent(new Event('change'));
  }
  if (persist) saveZipPreference(clean);
  updateSeason(seasonSliderEl ? Number(seasonSliderEl.value) : 66, clean || '01801');
}

function dateToSeasonSlider(dateObj) {
  const m = dateObj.getMonth(); // 0=Jan .. 11=Dec
  const d = dateObj.getDate();
  // Map meteorological seasons smoothly onto 0..100 (Dec 21 = 0, Jun 21 = 66)
  if (m === 11 || m <= 1) {
    // Winter (Dec 1 .. Feb 28) -> 0..17, with Dec 21 at 0
    const dayInWin = m === 11 ? d : (31 + (m === 1 ? 31 + d : d));
    const distFromSolstice = Math.abs(dayInWin - 21);
    return Math.round(THREE.MathUtils.clamp((distFromSolstice / 70) * 17, 0, 17));
  }
  if (m >= 2 && m <= 4) {
    // Spring (Mar 1 .. May 31) -> 20..49
    const t = ((m - 2) * 30.5 + (d - 1)) / 92;
    return Math.round(THREE.MathUtils.lerp(20, 49, THREE.MathUtils.clamp(t, 0, 1)));
  }
  if (m >= 5 && m <= 7) {
    // Summer (Jun 1 .. Aug 31) -> 52..80 (Jun 21 ~ 66)
    const t = ((m - 5) * 30.5 + (d - 1)) / 92;
    return Math.round(THREE.MathUtils.lerp(52, 80, THREE.MathUtils.clamp(t, 0, 1)));
  }
  // Fall (Sep 1 .. Nov 30) -> 82..100
  const t = ((m - 8) * 30.5 + (d - 1)) / 91;
  return Math.round(THREE.MathUtils.lerp(82, 100, THREE.MathUtils.clamp(t, 0, 1)));
}

function setTimeToNow(silent = false) {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  let deg = Math.round(((hour - 6) / 12) * 180);
  if (deg < -90) deg += 360;
  if (deg > 269) deg -= 360;
  deg = THREE.MathUtils.clamp(deg, -90, 269);
  if (sunSliderEl) sunSliderEl.value = String(deg);
  updateSun(deg);
  if (!silent) showToast(`Time set to ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
}

function setSeasonToCurrentDate(silent = false) {
  const now = new Date();
  const val = dateToSeasonSlider(now);
  if (seasonSliderEl) seasonSliderEl.value = String(val);
  updateSeason(val);
  if (!silent) showToast(`Season set to ${now.toLocaleDateString([], { month: 'short', day: 'numeric' })}`);
}

async function detectZipFromLocation() {
  if (!navigator.geolocation) {
    showToast('Geolocation is not supported by this browser');
    return;
  }
  const origLabel = btnZipLocate ? btnZipLocate.innerHTML : '';
  if (btnZipLocate) {
    btnZipLocate.disabled = true;
    btnZipLocate.textContent = 'Locating…';
  }
  const restoreBtn = () => {
    if (btnZipLocate) {
      btnZipLocate.disabled = false;
      btnZipLocate.innerHTML = origLabel;
    }
  };
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: lat, longitude: lon } = pos.coords;
    let foundZip = '';
    try {
      const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
      if (res.ok) {
        const data = await res.json();
        const m = String(data.postcode || '').match(/\d{5}/);
        if (m) foundZip = m[0];
      }
    } catch (_) {}
    if (!foundZip) {
      try {
        const res2 = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
        if (res2.ok) {
          const data2 = await res2.json();
          const m2 = String((data2.address && data2.address.postcode) || '').match(/\d{5}/);
          if (m2) foundZip = m2[0];
        }
      } catch (_) {}
    }
    restoreBtn();
    if (foundZip) {
      applyZipCode(foundZip, { persist: true });
      showToast(`ZIP set from location: ${foundZip}`);
    } else {
      showToast('Could not determine US ZIP code for this location');
    }
  }, (err) => {
    restoreBtn();
    const msg = err && err.code === 1 ? 'Location permission denied' : 'Unable to get current location';
    showToast(msg);
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
}

if (seasonSliderEl) {
  seasonSliderEl.oninput = (e) => updateSeason(Number(e.target.value));
}
if (seasonZipInputEl) {
  seasonZipInputEl.oninput = (e) => {
    if (costZipSyncEl) costZipSyncEl.value = e.target.value;
    saveZipPreference(e.target.value);
    updateSeason(seasonSliderEl ? Number(seasonSliderEl.value) : 66, e.target.value);
  };
}
if (costZipSyncEl) {
  costZipSyncEl.addEventListener('input', (e) => {
    if (seasonZipInputEl) seasonZipInputEl.value = e.target.value;
    saveZipPreference(e.target.value);
    updateSeason(seasonSliderEl ? Number(seasonSliderEl.value) : 66, e.target.value);
  });
}
if (chkLiveTimeEl) {
  chkLiveTimeEl.onchange = () => {
    liveTimeEnabled = chkLiveTimeEl.checked;
    syncLiveTimeUI();
    if (liveTimeEnabled) setTimeToNow(false);
  };
}
if (sunSliderEl) {
  sunSliderEl.addEventListener('pointerdown', () => {
    if (liveTimeEnabled) {
      liveTimeEnabled = false;
      syncLiveTimeUI();
    }
  });
}
setInterval(() => {
  if (liveTimeEnabled) setTimeToNow(true);
}, 15000);
if (btnSetNowDate) btnSetNowDate.onclick = () => setSeasonToCurrentDate(false);
if (btnZipLocate) btnZipLocate.onclick = detectZipFromLocation;

// Restore previously user-saved ZIP only (never auto-detect ZIP on startup); always initialize to live current date + time
let savedZip = '';
try { savedZip = (localStorage.getItem(ZIP_STORAGE_KEY) || '').replace(/\D/g, '').slice(0, 5); } catch (_) {}
if (savedZip.length === 5) {
  if (seasonZipInputEl) seasonZipInputEl.value = savedZip;
  if (costZipSyncEl) costZipSyncEl.value = savedZip;
}
syncLiveTimeUI();
setSeasonToCurrentDate(true);
setTimeToNow(true);

