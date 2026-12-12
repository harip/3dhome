// Room Labels (with mapped camera view keys for click-to-jump)
const ROOMS = [
  { name: 'Living Room',     view: 'living',      x: 330, y: 85,  z: 42, prop: false },
  { name: 'Bedroom #1',      view: 'bed1',        x: 60,  y: 235, z: 42, prop: false },
  { name: 'Bedroom #2',      view: 'bed2',        x: 82,  y: 85,  z: 42, prop: false },
  { name: 'Bath #1',         view: 'bath1',       x: 192, y: 270, z: 42, prop: false },
  { name: 'Bath #2',         view: 'bath2',       x: 548, y: 256, z: 42, prop: false },
  { name: 'Hall',            view: 'hall',        x: 530, y: 186, z: 42, prop: false },
  { name: '4-Season Room',   view: 'fourSeason',  x: 164, y: 378, z: 42, prop: true  },
  { name: 'Dining',          view: 'dining',      x: 363, y: 250, z: 42, prop: true  },
  { name: 'Kitchen',         view: 'kitchen',     x: 392, y: 395, z: 42, prop: true  },
  { name: 'Pantry',          view: 'pantry',      x: 508, y: 382, z: 42, prop: true  },
  { name: 'Master Suite',    view: 'master',      x: 660, y: 380, z: 42, prop: true  },
  { name: 'W.I.C.',          view: 'wic',         x: 704, y: 236, z: 42, prop: true  },
  { name: 'Office',          view: 'office',      x: 685, y: 112, z: 42, prop: true  },
  { name: 'Foyer / Entry',   view: 'entry',       x: 536, y: 115, z: 42, prop: true  },
  { name: 'Powder Rm',       view: 'powder',      x: 476, y: 112, z: 42, prop: true  },
  { name: 'Covered Porch',   view: 'porch',       x: 538, y: 33,  z: 30, prop: true  },
  { name: 'Rear Deck',       view: 'rearDeck',    x: 305, y: 484, z: 24, prop: true  }
];

const labelEls = ROOMS.map((r) => {
  const el = document.createElement('div');
  el.className = 'room-label' + (r.prop ? ' proposed' : '');
  el.textContent = r.name;
  el.title = `Jump to ${r.name}`;
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (mode === 'cost') {
      toggleRoomCostSelection(r.name);
      return;
    }
    if (r.view) goToView(r.view);
  });
  labelsLayer.appendChild(el);
  return { el, pos: new THREE.Vector3(r.x / 12, r.z / 12, -r.y / 12) };
});

// Camera State & Play Mode Avatar
let mode = 'orbit'; // 'orbit' | 'walk' | 'edit'
let pendingPlaceCatalogItem = null;
const placeBanner = document.getElementById('place-banner');
const placeBannerText = document.getElementById('place-banner-text');

function isMobileViewport() {
  return window.matchMedia('(max-width: 760px)').matches;
}

function clearPendingPlace() {
  if (!pendingPlaceCatalogItem) return;
  pendingPlaceCatalogItem = null;
  placeBanner.classList.remove('active');
  renderer.domElement.style.cursor = mode === 'edit' ? 'grab' : 'default';
}

function setPendingPlaceItem(item) {
  pendingPlaceCatalogItem = item;
  placeBannerText.textContent = `Tap floor or counter to place ${item.name}`;
  placeBanner.classList.add('active');
  renderer.domElement.style.cursor = 'crosshair';
}

document.getElementById('place-banner-cancel').addEventListener('click', clearPendingPlace);
let walkStyle = 'third'; // 'third' | 'first' | 'fly'
let forceTouchPad = false;
let cutawayWalls = true;
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
const PLAY_SPAWN = { x: 536 / 12, z: -20 / 12, yaw: 0, pitch: -0.06 };
const AVATAR_RADIUS = 0.72;
const AVATAR_OBS = WALL_BOXES.filter((wb) => wb.length < 5 || wb[4] > 0.5);
// Add solid Kitchen Refrigerator, Upper Cabinets, Range Hood & Pantry Shelving colliders [x1, x2, z1, z2, topY, baseY]
AVATAR_OBS.push(
  [26.48, 29.52, -37.25, -34.68, 6.00, 0.00], // Kitchen Refrigerator
  [37.25, 40.00, -37.25, -34.96, 7.50, 4.50], // Kitchen North Upper Cabinets
  [38.95, 40.00, -37.25, -32.50, 7.50, 4.50], // Kitchen East Upper Cabinets
  [37.83, 40.00, -32.20, -29.30, 8.00, 4.83], // Kitchen Range Hood
  [44.25, 45.42, -37.25, -28.33, 6.95, 4.65], // Pantry East Upper Shelves
  [40.38, 41.38, -37.25, -28.50, 7.12, 0.00], // Pantry West Full-Height Shelves
  [48.75, 50.25, -13.54,  -5.33, 5.96, 5.50]  // Foyer Coat Closet Upper Shelf
);

const playHudEl = document.getElementById('play-hud');
const playCamThirdBtn = document.getElementById('play-cam-third');
const playCamFirstBtn = document.getElementById('play-cam-first');
const playCamFlyBtn = document.getElementById('play-cam-fly');
const playCutawayBtn = document.getElementById('play-cutaway');
const playJoyToggleBtn = document.getElementById('play-joy-toggle');
const playRoomBadgeEl = document.getElementById('play-room-badge');
const joyWrapEl = document.getElementById('joy-wrap');
const joyBaseEl = document.getElementById('joy-base');
const joyKnobEl = document.getElementById('joy-knob');

let currentRoomName = 'Covered Porch';
const joyState = { pointerId: null, x: 0, y: 0, maxR: 38 };
function resetJoystick() {
  joyState.pointerId = null;
  joyState.x = 0;
  joyState.y = 0;
  joyKnobEl.style.transform = 'translate(0px, 0px)';
}

const orbit = {
  target: CENTER.clone(),
  radius: 68,
  theta: 0.14,
  phi: 0.92,
  targetGoal: CENTER.clone(),
  radiusGoal: 68,
  thetaGoal: 0.14,
  phiGoal: 0.92
};
const walk = {
  pos: new THREE.Vector3(PLAY_SPAWN.x, 5.33, PLAY_SPAWN.z),
  yaw: PLAY_SPAWN.yaw,
  pitch: PLAY_SPAWN.pitch,
  keys: {}
};
const avatar = {
  x: PLAY_SPAWN.x,
  y: 0,
  vy: 0,
  z: PLAY_SPAWN.z,
  yaw: PLAY_SPAWN.yaw,
  pitch: PLAY_SPAWN.pitch,
  thirdDist: 6.2,
  walkPhase: 0,
  isSitting: false,
  sitReturnPos: null,
  sitSeatName: '',
  interactAnim: { active: false, t: 0, duration: 0.44, triggered: false, pendingFn: null, targetY: 3.0 },
  camPos: new THREE.Vector3(),
  camTarget: new THREE.Vector3()
};

// Procedural Articulated 3D Human Avatar (directly on scene, ignored by STL export)
function buildPlayAvatar() {
  const root = new THREE.Group();
  root.name = 'Play_Avatar';
  root.visible = false;
  scene.add(root);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6b89c, roughness: 0.66, metalness: 0.02 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xc27b6d, roughness: 0.55, metalness: 0.02 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xfbfbfc, roughness: 0.2, metalness: 0.0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x4a3121, roughness: 0.25, metalness: 0.1 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.1, metalness: 0.2 });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.68, metalness: 0.04 });
  const jacketDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a5280, roughness: 0.72, metalness: 0.06 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, roughness: 0.65, metalness: 0.02 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 0.52, metalness: 0.12 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0xd4b475, roughness: 0.28, metalness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c3644, roughness: 0.82, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, roughness: 0.65, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.8, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.82, metalness: 0.05 });
  const hairHiMat = new THREE.MeshStandardMaterial({ color: 0x3c2a1f, roughness: 0.78, metalness: 0.06 });

  const addPart = (geom, mat, parent, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: 0x5ba4f5,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const buildLeg = (xOff) => {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(xOff, 2.75, 0);
    root.add(hipPivot);
    // Upper thigh (hip -> knee)
    addPart(new THREE.SphereGeometry(0.165, 12, 10), pantsMat, hipPivot, 0, -0.02, 0);
    addPart(new THREE.CylinderGeometry(0.162, 0.140, 1.28, 16), pantsMat, hipPivot, 0, -0.64, 0);
    // Articulated knee joint + tapered calf + articulated ankle/sneaker (for piano pedals!)
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -1.28, 0);
    hipPivot.add(kneePivot);
    addPart(new THREE.SphereGeometry(0.138, 12, 10), pantsMat, kneePivot, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.138, 0.112, 1.22, 16), pantsMat, kneePivot, 0, -0.61, 0);
    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -1.22, 0);
    kneePivot.add(anklePivot);
    // Sneaker with white rubber midsole & rounded toe
    addPart(new THREE.BoxGeometry(0.27, 0.16, 0.36), shoeMat, anklePivot, 0, -0.10, -0.05);
    const toe = addPart(new THREE.SphereGeometry(0.132, 12, 10), shoeMat, anklePivot, 0, -0.12, -0.23);
    toe.scale.set(1.02, 0.62, 1.15);
    addPart(new THREE.BoxGeometry(0.29, 0.06, 0.50), soleMat, anklePivot, 0, -0.20, -0.10);
    return { hipPivot, kneePivot, anklePivot };
  };
  const leftLeg = buildLeg(-0.20);
  const rightLeg = buildLeg(0.20);
  const leftLegPivot = leftLeg.hipPivot;
  const rightLegPivot = rightLeg.hipPivot;
  const leftKneePivot = leftLeg.kneePivot;
  const rightKneePivot = rightLeg.kneePivot;
  const leftAnklePivot = leftLeg.anklePivot;
  const rightAnklePivot = rightLeg.anklePivot;

  // Sculpted Torso (rounded chest, tapered waist, belt + buckle, shirt collar & jacket placket)
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);
  const hips = addPart(new THREE.CylinderGeometry(0.49, 0.48, 0.42, 18), pantsMat, torsoGroup, 0, 2.74, 0);
  hips.scale.set(1.08, 1.0, 0.62);
  const belt = addPart(new THREE.CylinderGeometry(0.505, 0.505, 0.11, 18), beltMat, torsoGroup, 0, 2.94, 0);
  belt.scale.set(1.08, 1.0, 0.64);
  addPart(new THREE.BoxGeometry(0.15, 0.12, 0.05), buckleMat, torsoGroup, 0, 2.94, -0.325);

  const chest = addPart(new THREE.CylinderGeometry(0.58, 0.48, 1.52, 20), jacketMat, torsoGroup, 0, 3.74, 0);
  chest.scale.set(1.06, 1.0, 0.58);
  // Rounded shoulder caps & subtle collar/placket
  const shL = addPart(new THREE.SphereGeometry(0.20, 14, 12), jacketMat, torsoGroup, -0.60, 4.35, 0);
  shL.scale.set(1.0, 0.92, 0.95);
  const shR = addPart(new THREE.SphereGeometry(0.20, 14, 12), jacketMat, torsoGroup, 0.60, 4.35, 0);
  shR.scale.set(1.0, 0.92, 0.95);
  addPart(new THREE.BoxGeometry(0.08, 1.46, 0.04), jacketDarkMat, torsoGroup, 0, 3.73, -0.32);
  const collar = addPart(new THREE.CylinderGeometry(0.22, 0.29, 0.16, 18), collarMat, torsoGroup, 0, 4.50, -0.01);
  collar.scale.set(1.05, 1.0, 0.92);

  // Articulated Arms + Elbows + Wrists + 5 Individual Fingers (1=thumb..5=pinky)
  const buildArm = (xOff, sideSign) => {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(xOff, 4.32, 0);
    root.add(shoulderPivot);
    // Upper arm
    addPart(new THREE.CylinderGeometry(0.132, 0.115, 0.86, 14), jacketMat, shoulderPivot, 0, -0.43, 0);
    // Articulated elbow joint + forearm + cuff
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.86, 0);
    shoulderPivot.add(elbowPivot);
    addPart(new THREE.SphereGeometry(0.114, 12, 10), jacketMat, elbowPivot, 0, 0, 0);
    addPart(new THREE.CylinderGeometry(0.112, 0.095, 0.72, 14), jacketMat, elbowPivot, 0, -0.36, 0);
    addPart(new THREE.CylinderGeometry(0.102, 0.102, 0.07, 14), jacketDarkMat, elbowPivot, 0, -0.70, 0);
    // Articulated wrist + sleek rounded anatomical palm + 5 individually-pivoted tapered fingers (1=thumb..5=pinky)
    const wristPivot = new THREE.Group();
    wristPivot.position.set(0, -0.78, 0);
    elbowPivot.add(wristPivot);
    addPart(new THREE.CylinderGeometry(0.084, 0.080, 0.14, 12), skinMat, wristPivot, 0, 0, 0);
    const hand = new THREE.Group();
    hand.position.set(0, -0.14, 0);
    wristPivot.add(hand);
    // Rounded sculpted palm + smooth knuckle bridge (avoids boxy paddle look)
    const palm = addPart(new THREE.SphereGeometry(0.145, 14, 10), skinMat, hand, 0, -0.01, 0);
    palm.scale.set(0.86, 0.90, 0.36);
    const knuckleBar = addPart(new THREE.CylinderGeometry(0.042, 0.042, 0.21, 12), skinMat, hand, 0, -0.11, 0);
    knuckleBar.rotation.z = Math.PI * 0.5;
    knuckleBar.scale.set(1.0, 1.0, 0.72);

    const fingers = {};
    // Finger 1 (thumb) on medial side (-sideSign * X), fingers 2..5 spread across palm X
    const fingerSpecs = [
      { idx: 1, x: -sideSign * 0.135, y: -0.03, z: -0.012, len: 0.185, r: 0.023, restRx: 0.22, restRz: -sideSign * 0.32 },
      { idx: 2, x: -sideSign * 0.078, y: -0.115, z: -0.008, len: 0.225, r: 0.019, restRx: 0.14, restRz: 0 },
      { idx: 3, x:  0.000,            y: -0.118, z: -0.008, len: 0.245, r: 0.019, restRx: 0.14, restRz: 0 },
      { idx: 4, x:  sideSign * 0.076, y: -0.115, z: -0.008, len: 0.228, r: 0.019, restRx: 0.14, restRz: 0 },
      { idx: 5, x:  sideSign * 0.138, y: -0.110, z: -0.008, len: 0.185, r: 0.017, restRx: 0.14, restRz: 0 }
    ];
    fingerSpecs.forEach((fs) => {
      const fPivot = new THREE.Group();
      fPivot.position.set(fs.x, fs.y, fs.z);
      fPivot.rotation.set(fs.restRx, 0, fs.restRz);
      addPart(new THREE.CylinderGeometry(fs.r, fs.r * 0.78, fs.len, 10), skinMat, fPivot, 0, -fs.len * 0.5, 0);
      addPart(new THREE.SphereGeometry(fs.r * 0.80, 8, 6), skinMat, fPivot, 0, -fs.len, 0);
      hand.add(fPivot);
      fingers[fs.idx] = { pivot: fPivot, restRx: fs.restRx, restRz: fs.restRz, xOff: fs.x, yOff: fs.y, len: fs.len };
    });
    return { shoulderPivot, elbowPivot, wristPivot, hand, palm, fingers, sideSign };
  };
  const leftArm = buildArm(-0.70, -1);
  const rightArm = buildArm(0.70, 1);
  const leftArmPivot = leftArm.shoulderPivot;
  const rightArmPivot = rightArm.shoulderPivot;

  // Realistic Sculpted Head (eyes + irises + eyebrows + nose + lips + ears + layered hair)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.98, 0);
  root.add(headGroup);
  // Neck
  addPart(new THREE.CylinderGeometry(0.14, 0.165, 0.42, 16), skinMat, headGroup, 0, -0.34, 0);
  // Oval sculpted head
  const cranium = addPart(new THREE.SphereGeometry(0.41, 24, 18), skinMat, headGroup, 0, 0.02, 0);
  cranium.scale.set(0.93, 1.08, 0.99);
  // Ears
  [-1, 1].forEach((s) => {
    const ear = addPart(new THREE.SphereGeometry(0.085, 12, 10), skinMat, headGroup, s * 0.375, 0.01, -0.01);
    ear.scale.set(0.48, 1.25, 0.78);
  });
  // Eyes (sclera, brown iris, pupil, catchlight, eyelid & eyebrow)
  [-1, 1].forEach((s) => {
    const ex = s * 0.145;
    const sclera = addPart(new THREE.SphereGeometry(0.062, 14, 12), scleraMat, headGroup, ex, 0.055, -0.355, false);
    sclera.scale.set(1.12, 0.88, 0.65);
    const iris = addPart(new THREE.SphereGeometry(0.036, 12, 10), irisMat, headGroup, ex, 0.055, -0.388, false);
    iris.scale.set(1.0, 1.0, 0.45);
    const pupil = addPart(new THREE.SphereGeometry(0.018, 10, 8), pupilMat, headGroup, ex, 0.055, -0.402, false);
    pupil.scale.set(1.0, 1.0, 0.4);
    addPart(new THREE.SphereGeometry(0.008, 8, 6), catchlightMat, headGroup, ex - 0.012, 0.068, -0.408, false);
    // Eyebrow arch
    const brow = addPart(new THREE.BoxGeometry(0.145, 0.028, 0.032), hairMat, headGroup, ex, 0.145, -0.365, false);
    brow.rotation.z = -s * 0.08;
  });
  // Sculpted nose (bridge + tip)
  const noseBridge = addPart(new THREE.CylinderGeometry(0.024, 0.038, 0.14, 10), skinMat, headGroup, 0, -0.005, -0.395, false);
  noseBridge.rotation.x = 0.22;
  const noseTip = addPart(new THREE.SphereGeometry(0.042, 12, 10), skinMat, headGroup, 0, -0.065, -0.415, false);
  noseTip.scale.set(1.1, 0.85, 0.85);
  // Natural smile / lips
  const mouth = addPart(new THREE.TorusGeometry(0.065, 0.015, 8, 16, Math.PI), lipMat, headGroup, 0, -0.145, -0.375, false);
  mouth.rotation.z = Math.PI;
  mouth.rotation.x = 0.25;

  // Layered Natural Hair (sculpted crown, rounded back-of-head, side locks & swept bangs)
  const hairCrown = addPart(
    new THREE.SphereGeometry(0.43, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
    headGroup,
    0, 0.07, 0.01
  );
  hairCrown.scale.set(0.97, 1.12, 1.04);
  const hairBack = addPart(
    new THREE.SphereGeometry(0.425, 20, 14, -Math.PI * 0.15, Math.PI * 1.30, Math.PI * 0.28, Math.PI * 0.48),
    hairMat,
    headGroup,
    0, 0.02, 0.045
  );
  hairBack.scale.set(0.96, 1.10, 1.02);
  // Side locks / sideburns framing ears
  [-1, 1].forEach((s) => {
    const lock = addPart(new THREE.SphereGeometry(0.11, 12, 10), hairHiMat, headGroup, s * 0.355, 0.08, -0.09);
    lock.scale.set(0.55, 1.55, 1.05);
  });
  // Swept front bangs / fringe
  const bangs1 = addPart(new THREE.SphereGeometry(0.24, 14, 10), hairHiMat, headGroup, -0.11, 0.31, -0.25);
  bangs1.scale.set(1.25, 0.52, 0.82);
  bangs1.rotation.z = 0.18;
  const bangs2 = addPart(new THREE.SphereGeometry(0.21, 14, 10), hairMat, headGroup, 0.15, 0.30, -0.24);
  bangs2.scale.set(1.15, 0.48, 0.78);
  bangs2.rotation.z = -0.22;

  return {
    root, headGroup,
    leftLegPivot, rightLegPivot, leftKneePivot, rightKneePivot, leftAnklePivot, rightAnklePivot,
    leftArmPivot, rightArmPivot, leftArm, rightArm
  };
}

const avatarRig = buildPlayAvatar();
const avatarGroup = avatarRig.root;
avatarGroup.scale.setScalar(0.84);

let thirdCamTooClose = false;
function updateAvatarMesh(dt, moveSpeedNorm = 0) {
  avatarGroup.position.set(avatar.x, avatar.y, avatar.z);
  avatarGroup.rotation.y = avatar.yaw;
  avatarGroup.visible = (mode === 'walk' && walkStyle === 'third' && !thirdCamTooClose);

  const {
    headGroup, leftLegPivot, rightLegPivot, leftKneePivot, rightKneePivot,
    leftAnklePivot, rightAnklePivot, leftArmPivot, rightArmPivot, leftArm, rightArm
  } = avatarRig;
  const atPianoBench = avatar.isSitting && avatar.sitSeatName === 'Piano Bench';
  avatarGroup.visible = (mode === 'walk' && ((walkStyle === 'third' && !thirdCamTooClose) || (walkStyle === 'first' && atPianoBench)));
  if (headGroup) {
    headGroup.visible = !(walkStyle === 'first' && atPianoBench);
    headGroup.rotation.x = THREE.MathUtils.clamp(avatar.pitch * 0.85, -0.72, 0.72);
  }

  // Reset extra piano joints to neutral before applying normal or piano animation
  if (!atPianoBench) {
    [leftArm, rightArm].forEach((arm) => {
      if (!arm) return;
      arm.shoulderPivot.rotation.set(arm.shoulderPivot.rotation.x, 0, 0);
      arm.elbowPivot.rotation.set(0, 0, 0);
      arm.wristPivot.rotation.set(0, 0, 0);
      if (arm.hand) {
        arm.hand.rotation.set(0, arm.sideSign * Math.PI * 0.5, 0); // Palms face inward naturally while walking
        arm.hand.scale.set(0.72, 0.78, 1.0); // Compact natural scale at sides; full piano span at keyboard
      }
      for (let f = 1; f <= 5; f++) {
        const fg = arm.fingers[f];
        if (fg) {
          fg.pivot.position.x = fg.xOff;
          fg.pivot.rotation.set(fg.restRx, 0, fg.restRz);
        }
      }
    });
    if (leftAnklePivot) leftAnklePivot.rotation.set(0, 0, 0);
    if (rightAnklePivot) rightAnklePivot.rotation.set(0, 0, 0);
  }

  if (avatar.isSitting) {
    const onFloor = avatar.y < 0.85;
    // Keep hips at seat height (or 0.32 ft above floor when sitting on floor) so legs NEVER sink underground
    const hipWorldY = onFloor ? 0.32 : Math.max(1.15, avatar.y + 0.12);
    avatarGroup.position.set(avatar.x, hipWorldY - 2.31, avatar.z);
    if (onFloor) {
      // Floor sit: legs stretched forward on top of the floor, slight V spread
      leftLegPivot.rotation.set(1.52, 0, -0.18);
      rightLegPivot.rotation.set(1.52, 0, 0.18);
      if (leftKneePivot) leftKneePivot.rotation.x = -0.12;
      if (rightKneePivot) rightKneePivot.rotation.x = -0.12;
    } else {
      // Chair / sofa / bed / piano bench sit: thighs forward on cushion, knees bent down to floor/pedals
      leftLegPivot.rotation.set(1.48, 0, atPianoBench ? -0.05 : -0.12);
      rightLegPivot.rotation.set(1.48, 0, atPianoBench ? 0.05 : 0.12);
      if (leftKneePivot) leftKneePivot.rotation.x = atPianoBench ? -1.26 : -1.48;
      if (rightKneePivot) rightKneePivot.rotation.x = atPianoBench ? -1.26 : -1.48;
    }
    if (atPianoBench && typeof applyPianoAvatarPose === 'function') {
      applyPianoAvatarPose(avatarRig, dt);
    } else {
      leftArmPivot.rotation.x = 0.45;
      rightArmPivot.rotation.x = 0.45;
    }
  } else {
    leftLegPivot.rotation.z = 0;
    rightLegPivot.rotation.z = 0;
    if (leftKneePivot) leftKneePivot.rotation.x = 0;
    if (rightKneePivot) rightKneePivot.rotation.x = 0;
    const airborne = avatar.y > getAvatarSupportY(avatar.x, avatar.z, avatar.y) + 0.08;
    if (airborne) {
      leftLegPivot.rotation.x = 0.36;
      rightLegPivot.rotation.x = -0.28;
      if (leftKneePivot) leftKneePivot.rotation.x = -0.45;
      if (rightKneePivot) rightKneePivot.rotation.x = -0.25;
      leftArmPivot.rotation.x = -0.55;
      rightArmPivot.rotation.x = -0.55;
    } else if (moveSpeedNorm > 0.02) {
      const amp = Math.min(1, moveSpeedNorm);
      avatar.walkPhase += dt * (4.5 + amp * 5.5);
      const legSwing = Math.sin(avatar.walkPhase) * 0.55 * amp;
      const armSwing = Math.sin(avatar.walkPhase) * 0.42 * amp;
      leftLegPivot.rotation.x = legSwing;
      rightLegPivot.rotation.x = -legSwing;
      leftArmPivot.rotation.x = -armSwing;
      rightArmPivot.rotation.x = armSwing;
    } else if (dt > 0) {
      const relax = Math.exp(-12 * dt);
      [leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot].forEach((p) => {
        p.rotation.x *= relax;
        if (Math.abs(p.rotation.x) < 1e-3) p.rotation.x = 0;
      });
    } else {
      leftLegPivot.rotation.x = 0;
      rightLegPivot.rotation.x = 0;
      leftArmPivot.rotation.x = 0;
      rightArmPivot.rotation.x = 0;
    }
  }

  // Animated right-hand reach (3rd-person arm + 1st-person visible hand)
  const ia = avatar.interactAnim;
  const isFirstPersonView = (mode === 'walk' && walkStyle === 'first');
  if (ia && ia.active) {
    ia.t += Math.max(dt, 0.001);
    const half = ia.duration * 0.5;
    if (!ia.triggered && ia.t >= half * 0.90) {
      ia.triggered = true;
      if (ia.pendingFn) ia.pendingFn();
    }
    if (ia.t >= ia.duration) {
      ia.active = false;
      ia.pendingFn = null;
      rightArmPivot.rotation.z = 0;
      fpHandGroup.visible = false;
    } else {
      const p = ia.t < half
        ? Math.sin((ia.t / half) * Math.PI * 0.5)
        : Math.cos(((ia.t - half) / half) * Math.PI * 0.5);
      const reachAng = THREE.MathUtils.clamp(1.10 + (ia.targetY - avatar.y - 1.4) * 0.25, 0.92, 2.25);
      rightArmPivot.rotation.x = reachAng * p;
      rightArmPivot.rotation.z = -0.18 * p;

      fpHandGroup.visible = isFirstPersonView;
      if (isFirstPersonView) {
        fpHandGroup.position.set(
          0.50 - 0.32 * p,
          -0.48 + 0.32 * p,
          -0.42 - 0.62 * p
        );
        fpHandGroup.rotation.set(0.22 * p, 0.28 * (1 - p), -0.18 * p);
      }
    }
  } else {
    if (!atPianoBench) rightArmPivot.rotation.z = 0;
    fpHandGroup.visible = false;
  }
}

// Exact-Shape Sub-Box OBB Collision & Vertical Support for Every Furniture Object + Live Swinging Doors
function resolveCircleVsOBB(wx, wz, rad, ox, oz, rotY, minX, maxX, minZ, maxZ, forceSweepZ = 0) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const rdx = wx - ox;
  const rdz = wz - oz;
  let lx = rdx * c - rdz * s;
  let lz = rdx * s + rdz * c;
  const qx = Math.max(minX, Math.min(lx, maxX));
  const qz = Math.max(minZ, Math.min(lz, maxZ));
  const dx = lx - qx;
  const dz = lz - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= rad * rad) return null;

  if (forceSweepZ !== 0) {
    // Actively swinging door: ALWAYS push the person cleanly to the sweeping front side
    // and slightly outward past the door tip so they step back out of the arc (never trapped behind the hinge!)
    lz = forceSweepZ > 0 ? (maxZ + rad) : (minZ - rad);
    const tipSign = Math.abs(maxX) >= Math.abs(minX) ? 1 : -1;
    const span = maxX - minX;
    const distFromHinge = Math.abs(lx);
    if (distFromHinge < span + rad) {
      lx += tipSign * Math.min(0.28, (span + rad - distFromHinge) * 0.35);
    }
  } else if (d2 > 1e-10) {
    const d = Math.sqrt(d2);
    const push = rad - d;
    lx += (dx / d) * push;
    lz += (dz / d) * push;
  } else {
    const dL = lx - minX, dR = maxX - lx, dT = lz - minZ, dB = maxZ - lz;
    const m = Math.min(dL, dR, dT, dB);
    if (m === dL) lx = minX - rad;
    else if (m === dR) lx = maxX + rad;
    else if (m === dT) lz = minZ - rad;
    else lz = maxZ + rad;
  }
  return { x: ox + lx * c + lz * s, z: oz - lx * s + lz * c };
}

function pointInOBB(wx, wz, pad, ox, oz, rotY, minX, maxX, minZ, maxZ) {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  const rdx = wx - ox;
  const rdz = wz - oz;
  const lx = rdx * c - rdz * s;
  const lz = rdx * s + rdz * c;
  return lx >= minX - pad && lx <= maxX + pad && lz >= minZ - pad && lz <= maxZ + pad;
}

function forEachFurnitureSubBox(cb) {
  if (!furnitureRootGroup || !furnitureRootGroup.visible) return;
  furnitureMap.forEach((itemGrp) => {
    if (!itemGrp.visible) return;
    const nm = (itemGrp.userData && itemGrp.userData.name) || '';
    const srcId = (itemGrp.userData && itemGrp.userData.sourceId) || '';
    if (/Rug$/i.test(nm) || srcId === 'cat_rotating_fan') return;
    const subBoxes = itemGrp.userData && itemGrp.userData.localSubBoxes;
    const ox = itemGrp.position.x;
    const oy = itemGrp.position.y;
    const oz = itemGrp.position.z;
    const ry = itemGrp.rotation.y;
    const sx = itemGrp.scale ? itemGrp.scale.x : 1;
    const sy = itemGrp.scale ? itemGrp.scale.y : 1;
    const sz = itemGrp.scale ? itemGrp.scale.z : 1;
    if (subBoxes && subBoxes.length > 0) {
      for (let i = 0; i < subBoxes.length; i++) {
        const sb = subBoxes[i];
        cb(ox, oz, ry, sb.minX * sx, sb.maxX * sx, sb.minZ * sz, sb.maxZ * sz, oy + sb.maxY * sy, oy + sb.minY * sy);
      }
    } else {
      const b = itemGrp.userData && itemGrp.userData.localBounds;
      if (!b) return;
      cb(ox, oz, ry, b.minX * sx, b.maxX * sx, b.minZ * sz, b.maxZ * sz, oy + (b.maxY || 1) * sy, oy + (b.minY || 0) * sy);
    }
  });
}

function getAvatarSupportY(x, z, curY) {
  let supportY = (typeof getMultiFloorSupportY === 'function')
    ? getMultiFloorSupportY(x, z, curY)
    : 0;
  const pad = 0.22;
  const groundActive = (typeof isGroundFloorActiveAtY === 'function') ? isGroundFloorActiveAtY(curY) : (curY > -2.5);
  if (groundActive) {
    for (let i = 0; i < AVATAR_OBS.length; i++) {
      const b = AVATAR_OBS[i];
      const topY = b.length >= 5 ? b[4] : 8.0;
      if (topY >= 7.8) continue;
      if (x >= b[0] - pad && x <= b[1] + pad && z >= b[2] - pad && z <= b[3] + pad) {
        if (topY <= curY + 0.45 && topY > supportY) supportY = topY;
      }
    }
  }
  forEachFurnitureSubBox((ox, oz, ry, minX, maxX, minZ, maxZ, topY) => {
    if (topY >= curY + 7.8) return;
    if (pointInOBB(x, z, pad, ox, oz, ry, minX, maxX, minZ, maxZ)) {
      if (topY <= curY + 0.45 && topY > supportY) supportY = topY;
    }
  });
  return supportY;
}

function getAvatarCeilingY(x, z, curY) {
  let ceilY = 99;
  const pad = 0.22;
  const headClear = 4.75;
  const inStairOpening = (typeof isPointInAnyStairHole === 'function') && isPointInAnyStairHole(x, z, curY);
  const groundActive = (typeof isGroundFloorActiveAtY === 'function') ? isGroundFloorActiveAtY(curY) : (curY < 6.5);
  if (!inStairOpening && groundActive && roofGroup && roofGroup.visible && x >= -0.8 && x <= 64.0 && z >= -38.6 && z <= 0.8) {
    ceilY = Math.min(ceilY, 8.00 - headClear);
  }
  if (groundActive) {
    for (let i = 0; i < AVATAR_OBS.length; i++) {
      const b = AVATAR_OBS[i];
      const baseY = b.length >= 6 ? b[5] : 0;
      if (baseY <= curY + 0.2) continue;
      if (x >= b[0] - pad && x <= b[1] + pad && z >= b[2] - pad && z <= b[3] + pad) {
        const maxFeetY = baseY - headClear;
        if (maxFeetY < ceilY) ceilY = maxFeetY;
      }
    }
  }
  forEachFurnitureSubBox((ox, oz, ry, minX, maxX, minZ, maxZ, topY, baseY) => {
    if (baseY <= curY + 0.2) return;
    if (pointInOBB(x, z, pad, ox, oz, ry, minX, maxX, minZ, maxZ)) {
      const maxFeetY = baseY - headClear;
      if (maxFeetY < ceilY) ceilY = maxFeetY;
    }
  });
  return ceilY;
}

// Circular Wall, Exact-Shape Furniture OBB & Live Swinging Door-Leaf Collision
let lastClosedDoorToastAt = 0;
function pushCircleOutOfWallBoxes(cx, cz, r = AVATAR_RADIUS, curY = avatar.y) {
  let x = cx;
  let z = cz;
  let blockedDoorLabel = '';
  const resolveBox = (bx1, bx2, bz1, bz2, rad) => {
    const qx = Math.max(bx1, Math.min(x, bx2));
    const qz = Math.max(bz1, Math.min(z, bz2));
    const dx = x - qx;
    const dz = z - qz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 1e-10) {
      if (d2 < rad * rad) {
        const d = Math.sqrt(d2);
        const push = rad - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
        return true;
      }
    } else {
      const dLeft = x - bx1;
      const dRight = bx2 - x;
      const dTop = z - bz1;
      const dBottom = bz2 - z;
      const minFace = Math.min(dLeft, dRight, dTop, dBottom);
      if (minFace === dLeft) x = bx1 - rad;
      else if (minFace === dRight) x = bx2 + rad;
      else if (minFace === dTop) z = bz1 - rad;
      else z = bz2 + rad;
      return true;
    }
    return false;
  };

  const rFurn = Math.min(r, 0.42);
  const rDoor = Math.min(r, 0.52);
  const groundActive = (typeof isGroundFloorActiveAtY === 'function') ? isGroundFloorActiveAtY(curY) : (curY > -2.5 && curY < 7.8);
  for (let pass = 0; pass < 4; pass++) {
    if (typeof resolveMultiFloorWallBoxes === 'function') {
      const mfRes = resolveMultiFloorWallBoxes(x, z, r, curY);
      x = mfRes.x;
      z = mfRes.z;
    }
    if (groundActive) {
      for (let i = 0; i < AVATAR_OBS.length; i++) {
        const b = AVATAR_OBS[i];
        const topY = b.length >= 5 ? b[4] : 8.0;
        const baseY = b.length >= 6 ? b[5] : 0;
        if (curY >= topY - 0.35 || curY + 4.75 <= baseY) continue;
        resolveBox(b[0], b[1], b[2], b[3], r);
      }
    }
    for (let i = 0; i < doorObstacles.length; i++) {
      const d = doorObstacles[i];
      if (!groundActive || curY >= 6.5) continue;
      if (d.isHinged && d.getAngle) {
        const ang = d.getAngle();
        const dMinX = d.dirSign > 0 ? 0 : -d.width;
        const dMaxX = d.dirSign > 0 ? d.width : 0;
        const vel = d.getSwingVel ? d.getSwingVel() : 0;
        // Local Z direction the door leaf is actively sweeping toward (-sign(vel * dirSign))
        const forceSweepZ = Math.abs(vel) > 0.04 ? -Math.sign(vel * d.dirSign) : 0;
        const pushed = resolveCircleVsOBB(x, z, rDoor, d.hx, d.hz, ang, dMinX, dMaxX, -0.09, 0.09, forceSweepZ);
        if (pushed) {
          x = pushed.x;
          z = pushed.z;
          if (d.isClosed()) blockedDoorLabel = d.label;
        }
      } else if (d.isSliding && d.getPanels) {
        const panels = d.getPanels();
        for (let p = 0; p < panels.length; p++) {
          const pn = panels[p];
          const pushed = resolveCircleVsOBB(x, z, rDoor, d.ox, d.oz, d.angle, pn[0], pn[1], pn[2], pn[3]);
          if (pushed) {
            x = pushed.x;
            z = pushed.z;
            if (d.isClosed()) blockedDoorLabel = d.label;
          }
        }
      } else if (d.isClosed() && resolveBox(d.box[0], d.box[1], d.box[2], d.box[3], r)) {
        blockedDoorLabel = d.label;
      }
    }
    forEachFurnitureSubBox((ox, oz, ry, minX, maxX, minZ, maxZ, topY, baseY) => {
      if (curY >= topY - 0.32 || curY + 4.75 <= baseY) return;
      const pushed = resolveCircleVsOBB(x, z, rFurn, ox, oz, ry, minX, maxX, minZ, maxZ);
      if (pushed) {
        x = pushed.x;
        z = pushed.z;
      }
    });
  }
  if (blockedDoorLabel && mode === 'walk' && walkStyle !== 'fly') {
    const now = performance.now();
    if (now - lastClosedDoorToastAt > 1800) {
      lastClosedDoorToastAt = now;
      showToast(`${blockedDoorLabel} is closed — press O or click door to open`);
    }
  }
  return {
    x: Math.max(-420, Math.min(480, x)),
    z: Math.max(-460, Math.min(440, z))
  };
}

const openBoxTmp = new THREE.Box3();
const openCtrTmp = new THREE.Vector3();
function toggleOpenableInFrontOfAvatar() {
  if (avatar.isSitting && avatar.sitSeatName === 'Piano Bench' && typeof togglePianoPerformance === 'function') {
    togglePianoPerformance();
    return;
  }
  if (avatar.drivingCar && avatar.drivingCar.userData && avatar.drivingCar.userData.toggleCarLights) {
    avatar.drivingCar.userData.toggleCarLights();
    return;
  }
  const fwdX = -Math.sin(avatar.yaw);
  const fwdZ = -Math.cos(avatar.yaw);
  const pitchTan = Math.tan(THREE.MathUtils.clamp(avatar.pitch, -0.95, 0.95));
  let bestFn = null;
  let bestY = 3.0;
  let bestScore = Infinity;

  const consider = (cx, cy, cz, fn, scoreBias = 0) => {
    const dx = cx - avatar.x;
    const dz = cz - avatar.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 5.5) return;
    const dot = dist > 1e-4 ? (dx * fwdX + dz * fwdZ) / dist : 1;
    if (dot < 0.08 && dist > 2.2) return;
    // Vertical aim: looking down favors bottom stacked items (freezer/lower cabinet); looking up favors top items (fridge/top drawer)
    const aimY = THREE.MathUtils.clamp((avatar.y + 3.4) + pitchTan * Math.max(1.6, dist * 1.15), 0.4, 6.8);
    const score = dist - dot * 1.4 + Math.abs(cy - aimY) * 1.25 + scoreBias;
    if (score < bestScore) {
      bestScore = score;
      bestFn = fn;
      bestY = cy;
    }
  };

  // Check all hinged & sliding doors
  for (let i = 0; i < doorObstacles.length; i++) {
    const d = doorObstacles[i];
    if (d.toggle) consider(d.cx, 3.2, d.cz, d.toggle);
  }

  // Check all openable cabinets, drawers, fridge, freezer, oven, closets, toilet lids & wall light switches
  const seenFns = new Set();
  for (let i = 0; i < interactiveHitMeshes.length; i++) {
    const m = interactiveHitMeshes[i];
    const fn = m.userData && m.userData.onInteractiveClick;
    if (!fn || m.userData.isLightToggle || seenFns.has(fn)) continue;
    // Skip hidden fixtures (e.g. Existing/Proposed filter)
    let vis = true;
    for (let p = m; p; p = p.parent) { if (!p.visible) { vis = false; break; } }
    if (!vis) continue;
    seenFns.add(fn);
    openBoxTmp.setFromObject(m);
    if (openBoxTmp.isEmpty()) continue;
    openBoxTmp.getCenter(openCtrTmp);

    if (m.userData.isLightSwitch && m.userData.switchRoot) {
      const swRoot = m.userData.switchRoot;
      const dx = openCtrTmp.x - avatar.x;
      const dz = openCtrTmp.z - avatar.z;
      const dist = Math.hypot(dx, dz);
      // Must be within reach, on the same floor, facing the switch, and on the front side of its wall
      if (dist > 4.8 || Math.abs(openCtrTmp.y - (avatar.y + 4.0)) > 4.0) continue;
      const dot = dist > 1e-4 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dot < 0.45) continue;
      const nx = Math.sin(swRoot.rotation.y);
      const nz = Math.cos(swRoot.rotation.y);
      const frontSide = (avatar.x - openCtrTmp.x) * nx + (avatar.z - openCtrTmp.z) * nz;
      if (frontSide < -0.15) continue;
      const bias = (dot >= 0.65 && dist <= 4.2) ? -0.9 : -0.25;
      consider(openCtrTmp.x, openCtrTmp.y, openCtrTmp.z, fn, bias);
      continue;
    }

    consider(openCtrTmp.x, openCtrTmp.y, openCtrTmp.z, fn);
  }

  if (bestFn) {
    const ia = avatar.interactAnim;
    ia.active = true;
    ia.t = 0;
    ia.triggered = false;
    ia.pendingFn = bestFn;
    ia.targetY = bestY;
  } else {
    showToast('Nothing interactive in front of you');
  }
}

function resolveAvatarMove(fromX, fromZ, toX, toZ, r = AVATAR_RADIUS) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return pushCircleOutOfWallBoxes(toX, toZ, r);
  const steps = Math.max(1, Math.ceil(dist / 0.14));
  let curX = fromX;
  let curZ = fromZ;
  const sx = dx / steps;
  const sz = dz / steps;
  for (let i = 0; i < steps; i++) {
    const res = pushCircleOutOfWallBoxes(curX + sx, curZ + sz, r);
    curX = res.x;
    curZ = res.z;
  }
  return { x: curX, z: curZ };
}

function updateRoomBadge() {
  let nextName = '';
  const curFl = (typeof getCurrentPlayFloor === 'function') ? getCurrentPlayFloor() : 0;
  const x = avatar.x, z = avatar.z;
  const insideInterior =
    (x >= 0.45 && x <= 37.72 && z >= -25.30 && z <= -0.45) ||
    (x >= 8.62 && x <= 62.72 && z >= -37.30 && z <= -25.25) ||
    (x >= 38.12 && x <= 62.72 && z >= -25.30 && z <= -5.15);

  if (curFl !== 0 && typeof getCustomFloorRoomName === 'function') {
    nextName = insideInterior ? getCustomFloorRoomName(curFl, x, z) : 'Outside';
  } else {
    let bestArea = Infinity;
    for (const [rmName, fp] of Object.entries(ROOM_FOOTPRINT_OVERRIDES)) {
      if (x >= fp.minX && x <= fp.maxX && z >= fp.minZ && z <= fp.maxZ) {
        const area = (fp.maxX - fp.minX) * (fp.maxZ - fp.minZ);
        if (area < bestArea) {
          bestArea = area;
          nextName = rmName;
        }
      }
    }
    // Never fall back to the nearest room center: show "Corridor" inside interior passages and "Outside" outdoors!
    if (!nextName) {
      nextName = insideInterior ? 'Corridor' : 'Outside';
    }
  }
  if (nextName && (nextName !== currentRoomName || playRoomBadgeEl.textContent !== nextName)) {
    currentRoomName = nextName;
    playRoomBadgeEl.textContent = currentRoomName;
  }
}

const xrayRay = new THREE.Raycaster();
const xrayStart = new THREE.Vector3();
const xrayDir = new THREE.Vector3();
const xrayNormal = new THREE.Vector3();
const xrayPoint = new THREE.Vector3();
function updateAutoXray() {
  const allow = (mode === 'walk' && walkStyle === 'third' && cutawayWalls);
  let occluded = false;
  if (allow) {
    xrayStart.set(avatar.x, 3.6, avatar.z);
    xrayDir.subVectors(camera.position, xrayStart);
    const d = xrayDir.length();
    if (d > 0.5) {
      xrayDir.divideScalar(d);
      xrayRay.set(xrayStart, xrayDir);
      xrayRay.far = d - 0.15;
      const meshes = structWallMeshes.filter((m) => isEffectiveVisible(m));
      const hits = xrayRay.intersectObjects(meshes, false);
      occluded = hits.some((h) => h.distance > 0.35);
    }
  }
  if (occluded) {
    const fwdX = -Math.sin(avatar.yaw);
    const fwdZ = -Math.cos(avatar.yaw);
    xrayNormal.set(fwdX, 0, fwdZ);
    xrayPoint.set(avatar.x - fwdX * 0.4, 0, avatar.z - fwdZ * 0.4);
    backClipPlane.setFromNormalAndCoplanarPoint(xrayNormal, xrayPoint);
  } else {
    backClipPlane.normal.set(0, 0, -1);
    backClipPlane.constant = 1e6;
  }
}

function updatePlayHUD() {
  const inWalk = mode === 'walk';
  playHudEl.classList.toggle('visible', inWalk);
  playCamThirdBtn.classList.toggle('active', walkStyle === 'third');
  playCamFirstBtn.classList.toggle('active', walkStyle === 'first');
  playCamFlyBtn.classList.toggle('active', walkStyle === 'fly');
  playCutawayBtn.classList.toggle('active', inWalk && walkStyle === 'third' && cutawayWalls);
  updateAutoXray();
  const showJoy = inWalk && (isTouchDevice || window.innerWidth <= 900 || forceTouchPad);
  playJoyToggleBtn.classList.toggle('active', showJoy);
  joyWrapEl.classList.toggle('visible', showJoy);
  if (typeof tourMinimapEl !== 'undefined' && tourMinimapEl) {
    tourMinimapEl.classList.toggle('visible', inWalk);
    if (inWalk && typeof drawTourMinimap === 'function') drawTourMinimap();
  }
}

function rayVsAABB2D(ox, oz, dx, dz, minX, maxX, minZ, maxZ) {
  let tmin = 0;
  let tmax = 1;
  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    let tx1 = (minX - ox) / dx;
    let tx2 = (maxX - ox) / dx;
    if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
    tmin = Math.max(tmin, tx1);
    tmax = Math.min(tmax, tx2);
    if (tmin > tmax) return null;
  }
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    let tz1 = (minZ - oz) / dz;
    let tz2 = (maxZ - oz) / dz;
    if (tz1 > tz2) { const tmp = tz1; tz1 = tz2; tz2 = tmp; }
    tmin = Math.max(tmin, tz1);
    tmax = Math.min(tmax, tz2);
    if (tmin > tmax) return null;
  }
  return tmin > 0.001 ? tmin : null;
}

let camCurDist = 6.2;
let camCurElev = 0.24;

function castThirdPersonCamRay(dx, dz, headY, rawY, pad = 0.26) {
  const segLen = Math.hypot(dx, dz);
  let minT = 1.0;
  if (segLen <= 0.1) return 1.0;
  const groundActiveCam = (typeof isGroundFloorActiveAtY === 'function') ? isGroundFloorActiveAtY(avatar.y) : true;
  if (groundActiveCam) {
    for (let i = 0; i < AVATAR_OBS.length; i++) {
      const b = AVATAR_OBS[i];
      const topY = b.length >= 5 ? b[4] : 8.0;
      const baseY = b.length >= 6 ? b[5] : 0;
      if (topY < headY + 0.5 || baseY > rawY + 0.5) continue;
      const t = rayVsAABB2D(avatar.x, avatar.z, dx, dz, b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad);
      if (t !== null && t < minT) minT = t;
    }
  }
  if (typeof mfActiveWallBoxes !== 'undefined') {
    for (let i = 0; i < mfActiveWallBoxes.length; i++) {
      const b = mfActiveWallBoxes[i];
      if (b[4] < headY + 0.5 || b[5] > rawY + 0.5) continue;
      const t = rayVsAABB2D(avatar.x, avatar.z, dx, dz, b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad);
      if (t !== null && t < minT) minT = t;
    }
  }
  if (groundActiveCam) {
    for (let i = 0; i < doorObstacles.length; i++) {
      const d = doorObstacles[i];
      if (!d.isClosed || !d.isClosed()) continue;
      const b = d.box;
      const t = rayVsAABB2D(avatar.x, avatar.z, dx, dz, b[0] - pad, b[1] + pad, b[2] - pad, b[3] + pad);
      if (t !== null && t < minT) minT = t;
    }
  }
  return minT;
}

// 3-ray camera frustum clearance check (center + left/right offsets) so wall edges never get sliced
function castFrustumCamClearance(dx, dz, headY, rawY) {
  const segLen = Math.hypot(dx, dz);
  if (segLen <= 0.1) return 1.0;
  const rx = -dz / segLen;
  const rz = dx / segLen;
  const sideOff = 0.55;
  let minT = castThirdPersonCamRay(dx, dz, headY, rawY, 0.30);
  const tL = castThirdPersonCamRay(dx + rx * sideOff, dz + rz * sideOff, headY, rawY, 0.24);
  const tR = castThirdPersonCamRay(dx - rx * sideOff, dz - rz * sideOff, headY, rawY, 0.24);
  if (tL < minT) minT = tL;
  if (tR < minT) minT = tR;
  return minT;
}

function computeThirdPersonCam(outTarget, outPos) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const fwdX = -Math.sin(avatar.yaw);
  const fwdZ = -Math.cos(avatar.yaw);
  const headY = (avatar.isSitting ? 3.2 : 3.8) + avatar.y;
  outTarget.set(avatar.x + fwdX * 1.8, headY, avatar.z + fwdZ * 1.8);

  const baseElev = THREE.MathUtils.clamp(0.24 - avatar.pitch * 0.65, 0.08, 1.15);
  const baseDist = aspect < 0.85 ? Math.max(avatar.thirdDist, 7.2) : avatar.thirdDist;
  const curFlNum = (typeof getCurrentPlayFloor === 'function') ? getCurrentPlayFloor() : 0;
  const inStairCam = (typeof isPointInAnyStairHole === 'function') && isPointInAnyStairHole(avatar.x, avatar.z, avatar.y);
  const hasCeilingOverhead = !inStairCam && (
    roofGroup.visible ||
    (typeof mfState !== 'undefined' && mfState.viewMode === 'full') ||
    curFlNum < 0
  );

  // Check straight behind the avatar (no ±75° sideways jumps into other rooms!)
  const rawDx = -fwdX * Math.cos(baseElev) * baseDist;
  const rawDz = -fwdZ * Math.cos(baseElev) * baseDist;
  const rawY0 = headY + Math.sin(baseElev) * baseDist;
  const clearT = castFrustumCamClearance(rawDx, rawDz, headY, rawY0);

  let targetDist = baseDist;
  let targetElev = baseElev;

  if (!hasCeilingOverhead) {
    // Open-top view (roof OFF): if a wall is behind the avatar at this zoom distance,
    // smoothly lift the camera ABOVE the 8' wall tops instead of zooming in or slicing walls!
    if (clearT < 0.98) {
      const floorBaseY = curFlNum * (typeof FLOOR_HEIGHT !== 'undefined' ? FLOOR_HEIGHT : 8.5);
      const minClearY = floorBaseY + 9.2; // Safely above 8' wall tops
      const neededSin = THREE.MathUtils.clamp((minClearY - headY) / Math.max(2.5, baseDist), 0, 0.92);
      const boomElev = Math.asin(neededSin);
      targetElev = Math.max(baseElev, boomElev);
    }
    targetDist = baseDist;
  } else {
    // Ceiling ON: keep camera inside the room using 3-ray frustum clearance + gentle shoulder lift
    if (clearT < 1.0) {
      const safeT = Math.max(0.24, clearT - 0.55 / Math.max(0.5, baseDist));
      targetDist = baseDist * safeT;
      if (safeT < 0.70) {
        targetElev = Math.min(0.62, baseElev + (0.70 - safeT) * 0.45);
      }
    }
  }

  // Smooth damping (fast pull-in / lift, gentle return) prevents any jarring snaps
  const distAlpha = targetDist < camCurDist ? 0.35 : 0.16;
  const elevAlpha = targetElev > camCurElev ? 0.28 : 0.14;
  camCurDist += (targetDist - camCurDist) * distAlpha;
  camCurElev += (targetElev - camCurElev) * elevAlpha;

  const horiz = Math.cos(camCurElev) * camCurDist;
  const dx = -fwdX * horiz;
  const dz = -fwdZ * horiz;
  let finalY = headY + Math.sin(camCurElev) * camCurDist;

  if (hasCeilingOverhead) {
    const floorCeilY = curFlNum * (typeof FLOOR_HEIGHT !== 'undefined' ? FLOOR_HEIGHT : 8.5) + 7.55;
    finalY = Math.min(finalY, floorCeilY);
  }

  thirdCamTooClose = horiz < 1.40;
  outPos.set(avatar.x + dx, finalY, avatar.z + dz);
}

function syncPlayCameraProfile() {
  if (mode === 'walk') {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.fov = walkStyle === 'third' ? (aspect < 0.85 ? 64 : 56) : 65;
    camera.updateProjectionMatrix();
    if (walkStyle === 'third') {
      hintBar.innerHTML = '<b>Arrows / WASD</b> Walk &amp; Turn · <b>Hold R / Shift</b> Run · <b>Space</b> Jump · <b>S</b> Sit · <b>O</b> Interact · <b>C</b> Roof · <b>V</b> Exit';
    } else if (walkStyle === 'first') {
      hintBar.innerHTML = '<b>Arrows / WASD</b> Walk &amp; Turn · <b>Hold R / Shift</b> Run · <b>Space</b> Jump · <b>S</b> Sit · <b>O</b> Interact · <b>C</b> Roof · <b>V</b> Exit';
    } else {
      hintBar.innerHTML = '<b>WASD / Arrows</b> Free Fly · <b>Hold R / Shift</b> Fast · <b>Drag</b> Look · <b>C</b> Roof · <b>V</b> Orbit · <b>M</b> Move Furniture';
    }
  } else if (mode === 'edit') {
    camera.fov = 40;
    camera.updateProjectionMatrix();
    hintBar.innerHTML = '<b>Click &amp; Drag</b> Move Furniture (<b>Shift</b> 6" snap) · <b>R</b> Rotate · <b>C</b> Roof · <b>Arrows</b> Nudge · <b>Drag Empty</b> Orbit';
  } else {
    camera.fov = 40;
    camera.updateProjectionMatrix();
    hintBar.innerHTML = '<b>Left-drag</b> Orbit · <b>Right-drag / Shift+drag</b> Pan · <b>Click Item</b> Select · <b>C</b> Roof · <b>V</b> Play · <b>M</b> Move · <b>P</b> Panel';
  }
}

function findNearestSeat(maxDist = 4.2) {
  let best = null;
  let bestDist = maxDist;
  const SEAT_RE = /Chair|Sofa|Loveseat|Stool|Bench|Ottoman|Bed|Piano/i;
  furnitureMap.forEach((itemGrp) => {
    if (!itemGrp.visible) return;
    const nm = (itemGrp.userData && itemGrp.userData.name) || '';
    if (!SEAT_RE.test(nm)) return;
    const subBoxes = itemGrp.userData && itemGrp.userData.localSubBoxes;
    const ox = itemGrp.position.x;
    const oy = itemGrp.position.y;
    const oz = itemGrp.position.z;
    const ry = itemGrp.rotation.y;
    const c = Math.cos(ry);
    const s = Math.sin(ry);

    // Find closest actual seat cushion sub-box (so L-sofas, wide couches & beds sit ON the real cushion, never in empty air)
    let matchedSub = false;
    if (subBoxes && subBoxes.length > 0) {
      const rdx = avatar.x - ox;
      const rdz = avatar.z - oz;
      const lx = rdx * c - rdz * s;
      const lz = rdx * s + rdz * c;
      for (let i = 0; i < subBoxes.length; i++) {
        const sb = subBoxes[i];
        const w = sb.maxX - sb.minX;
        const d = sb.maxZ - sb.minZ;
        // Cushion sub-boxes sit between 0.85 and 2.35 ft high and are wide enough to sit on
        if (sb.maxY < 0.85 || sb.maxY > 2.35 || w < 0.8 || d < 0.8) continue;
        matchedSub = true;
        const isPianoSeat = /Piano/i.test(nm);
        const padX = Math.min(0.45, w * 0.35);
        const padZ = Math.min(0.45, d * 0.35);
        // Always sit dead-center on the Piano Bench (w * 0.52) so elbows hang naturally beside the waist instead of folding backward
        const clx = isPianoSeat ? (sb.minX + w * 0.52) : Math.max(sb.minX + padX, Math.min(lx, sb.maxX - padX));
        const clz = isPianoSeat ? (sb.minZ + sb.maxZ) * 0.5 : Math.max(sb.minZ + padZ, Math.min(lz, sb.maxZ - padZ));
        const wx = ox + clx * c + clz * s;
        const wz = oz - clx * s + clz * c;
        const dist = Math.hypot(wx - avatar.x, wz - avatar.z);
        if (dist < bestDist) {
          bestDist = dist;
          best = {
            x: wx,
            z: wz,
            y: oy + sb.maxY,
            name: isPianoSeat ? 'Piano Bench' : nm,
            faceYaw: isPianoSeat ? (ry + Math.PI * 0.5) : undefined,
            pianoItem: isPianoSeat ? itemGrp : null
          };
        }
      }
    }

    if (!matchedSub) {
      const dx = ox - avatar.x;
      const dz = oz - avatar.z;
      const dist = Math.hypot(dx, dz);
      if (dist < bestDist) {
        bestDist = dist;
        const seatY = /Stool/i.test(nm) ? 2.10 : (/Bed/i.test(nm) ? 1.80 : 1.50);
        best = { x: ox, z: oz, y: oy + seatY, name: nm };
      }
    }
  });
  // Also allow sitting on the 3 bathroom toilets
  [
    { name: 'Powder Rm Toilet', x: 39.67, z: -12.24, y: 1.48 },
    { name: 'Bath #1 Toilet',   x: 13.85, z: -24.22, y: 1.48 },
    { name: 'Bath #2 Toilet',   x: 48.67, z: -18.92, y: 1.48 }
  ].forEach((t) => {
    const dist = Math.hypot(t.x - avatar.x, t.z - avatar.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = t;
    }
  });
  return best;
}

function segmentCrossesWall(x0, z0, x1, z1) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  if (Math.hypot(dx, dz) < 0.05) return false;
  for (let i = 0; i < AVATAR_OBS.length; i++) {
    const b = AVATAR_OBS[i];
    const topY = b.length >= 5 ? b[4] : 8.0;
    const baseY = b.length >= 6 ? b[5] : 0;
    if (topY < 3.0 || baseY > 2.0) continue;
    if (rayVsAABB2D(x0, z0, dx, dz, b[0], b[1], b[2], b[3]) !== null) return true;
  }
  return false;
}

function enterDrivingCar(carGrp) {
  if (!carGrp) return;
  avatar.drivingCar = carGrp;
  avatar.carSpeed = 0;
  avatar.isSitting = true;
  avatar.vy = 0;
  avatar.sitSeatName = carGrp.userData.name || 'Car';
  avatar.x = carGrp.position.x;
  avatar.z = carGrp.position.z;
  avatar.y = carGrp.position.y + 1.2;
  avatar.yaw = carGrp.rotation.y + Math.PI;
  showToast(`Driving ${avatar.sitSeatName} — W/↑ Drive · A/D Steer · Hold R Turbo · O Lights · S/Space Exit`);
}

function exitDrivingCar() {
  const car = avatar.drivingCar;
  if (!car) return;
  const ry = car.rotation.y;
  // Step out cleanly on the driver side (-X in car local space)
  const sideX = -Math.cos(ry);
  const sideZ = Math.sin(ry);
  const ex = car.position.x + sideX * 4.4;
  const ez = car.position.z + sideZ * 4.4;
  const pushed = pushCircleOutOfWallBoxes(ex, ez, AVATAR_RADIUS, 0);
  avatar.drivingCar = null;
  avatar.carSpeed = 0;
  avatar.isSitting = false;
  avatar.sitReturnPos = null;
  avatar.sitSeatName = '';
  avatar.x = pushed.x;
  avatar.z = pushed.z;
  avatar.y = getAvatarSupportY(avatar.x, avatar.z, 0);
  avatar.vy = 0;
  showToast('Exited Car');
}

function findNearestCar(maxDist = 14.0) {
  let best = null;
  let bestD = maxDist;
  furnitureMap.forEach((grp) => {
    if (!grp.visible || grp.userData.sourceId !== 'cat_car') return;
    const d = Math.hypot(grp.position.x - avatar.x, grp.position.z - avatar.z);
    if (d < bestD) { bestD = d; best = grp; }
  });
  return best;
}

function standUpFromSeat() {
  if (avatar.drivingCar) {
    exitDrivingCar();
    return;
  }
  if (!avatar.isSitting) return;
  if (typeof stopPianoPerformance === 'function') stopPianoPerformance();
  const seatX = avatar.x;
  const seatZ = avatar.z;
  const seatY = avatar.y;
  avatar.isSitting = false;

  const fwdX = -Math.sin(avatar.yaw);
  const fwdZ = -Math.cos(avatar.yaw);
  const rightX = Math.cos(avatar.yaw);
  const rightZ = -Math.sin(avatar.yaw);

  const candidates = [];
  if (avatar.sitReturnPos) {
    candidates.push([avatar.sitReturnPos.x, avatar.sitReturnPos.z]);
  }
  candidates.push(
    [seatX + fwdX * 1.9, seatZ + fwdZ * 1.9],
    [seatX + fwdX * 2.5, seatZ + fwdZ * 2.5],
    [seatX - fwdX * 1.9, seatZ - fwdZ * 1.9],
    [seatX + rightX * 1.9, seatZ + rightZ * 1.9],
    [seatX - rightX * 1.9, seatZ - rightZ * 1.9]
  );

  let placed = false;
  for (let i = 0; i < candidates.length; i++) {
    const [cx, cz] = candidates[i];
    if (segmentCrossesWall(seatX, seatZ, cx, cz)) continue;
    const pushed = pushCircleOutOfWallBoxes(cx, cz, AVATAR_RADIUS, 0);
    // Reject any resolution that would push the player across a wall!
    if (segmentCrossesWall(seatX, seatZ, pushed.x, pushed.z)) continue;
    avatar.x = pushed.x;
    avatar.z = pushed.z;
    avatar.y = getAvatarSupportY(avatar.x, avatar.z, 0);
    placed = true;
    break;
  }
  if (!placed) {
    // Safe fallback: stand right on top of the cushion rather than ever pinching through a wall
    avatar.x = seatX;
    avatar.z = seatZ;
    avatar.y = getAvatarSupportY(seatX, seatZ, Math.max(seatY, 0.5));
  }
  avatar.vy = 0;
  avatar.sitReturnPos = null;
  avatar.sitSeatName = '';
  showToast('Stood up');
}

function seatedLegsCollideAtYaw(testYaw) {
  const fx = -Math.sin(testYaw);
  const fz = -Math.cos(testYaw);
  // Check knee (0.72 ft) and shin/foot (1.18 ft) positions against exact furniture sub-boxes & walls
  const probes = [
    [avatar.x + fx * 0.72, avatar.z + fz * 0.72, 0.28],
    [avatar.x + fx * 1.18, avatar.z + fz * 1.18, 0.24]
  ];
  const legBaseY = avatar.y + 0.18;
  const legTopY = avatar.y + 1.85;
  let hit = false;
  forEachFurnitureSubBox((ox, oz, ry, minX, maxX, minZ, maxZ, topY, baseY) => {
    if (hit) return;
    // Ignore the flat cushion surface directly beneath the hips; collide with backrests, armrests, tables
    if (topY <= avatar.y + 0.35 || baseY >= legTopY) return;
    for (let i = 0; i < probes.length; i++) {
      const [px, pz, pr] = probes[i];
      if (resolveCircleVsOBB(px, pz, pr, ox, oz, ry, minX, maxX, minZ, maxZ)) {
        hit = true;
        return;
      }
    }
  });
  if (hit) return true;
  for (let i = 0; i < AVATAR_OBS.length; i++) {
    const b = AVATAR_OBS[i];
    const topY = b.length >= 5 ? b[4] : 8.0;
    const baseY = b.length >= 6 ? b[5] : 0;
    if (topY <= legBaseY || baseY >= legTopY) continue;
    for (let p = 0; p < probes.length; p++) {
      const [px, pz, pr] = probes[p];
      if (px + pr > b[0] && px - pr < b[1] && pz + pr > b[2] && pz - pr < b[3]) return true;
    }
  }
  return false;
}

function toggleSitInPlayMode() {
  if (avatar.drivingCar) {
    exitDrivingCar();
    return;
  }
  if (avatar.isSitting) {
    standUpFromSeat();
    return;
  }
  const nearCar = findNearestCar(14.0);
  if (nearCar) {
    enterDrivingCar(nearCar);
    return;
  }
  const seat = findNearestSeat(4.2);
  avatar.sitReturnPos = { x: avatar.x, z: avatar.z };
  avatar.isSitting = true;
  avatar.vy = 0;
  if (seat) {
    const dxOut = avatar.sitReturnPos.x - seat.x;
    const dzOut = avatar.sitReturnPos.z - seat.z;
    avatar.x = seat.x;
    avatar.z = seat.z;
    avatar.y = seat.y;
    avatar.sitSeatName = seat.name;
    // Face toward piano keys on Piano Bench, or outward toward where the user walked up from on sofas/chairs
    if (typeof seat.faceYaw === 'number') {
      avatar.yaw = seat.faceYaw;
    } else if (Math.hypot(dxOut, dzOut) > 0.15) {
      avatar.yaw = Math.atan2(-dxOut, -dzOut);
    }
    avatar.seatBaseYaw = avatar.yaw;
    if (seat.name === 'Piano Bench' && seat.pianoItem && typeof startPianoPerformance === 'function') {
      startPianoPerformance(seat.pianoItem);
      showToast('Playing Für Elise — press O to stop, S or Space to stand');
    } else {
      showToast(`Sitting on ${seat.name} — press S or Space to stand`);
    }
  } else {
    avatar.y = Math.max(0, avatar.y);
    avatar.sitSeatName = 'Floor';
    avatar.seatBaseYaw = avatar.yaw;
    showToast('Sitting — press S or Space to stand');
  }
}

function respawnAtEntrance() {
  avatar.isSitting = false;
  avatar.sitReturnPos = null;
  avatar.drivingCar = null;
  avatar.carSpeed = 0;
  avatar.y = 0;
  avatar.vy = 0;
  let sx = PLAY_SPAWN.x, sz = PLAY_SPAWN.z;
  if (typeof mfState !== 'undefined' && mfState.viewMode === 'single' && mfState.activeFloor !== 0) {
    const rec = mfState.floors.get(mfState.activeFloor);
    sx = CENTER.x + (rec ? rec.offsetX : 0);
    sz = CENTER.z + (rec ? rec.offsetZ : 0);
  }
  const pushed = pushCircleOutOfWallBoxes(sx, sz, AVATAR_RADIUS, 0);
  avatar.x = pushed.x;
  avatar.z = pushed.z;
  avatar.yaw = PLAY_SPAWN.yaw;
  avatar.pitch = PLAY_SPAWN.pitch;
  walk.pos.set(avatar.x, 5.33, avatar.z);
  walk.yaw = avatar.yaw;
  walk.pitch = avatar.pitch;
  computeThirdPersonCam(avatar.camTarget, avatar.camPos);
  updateRoomBadge();
  updateAvatarMesh(0, 0);
}

function setWalkStyle(nextStyle) {
  const valid = nextStyle === 'third' || nextStyle === 'first' || nextStyle === 'fly';
  const prevStyle = walkStyle;
  walkStyle = valid ? nextStyle : 'third';
  if (prevStyle === 'fly' && walkStyle !== 'fly') {
    const pushed = pushCircleOutOfWallBoxes(walk.pos.x, walk.pos.z, AVATAR_RADIUS);
    avatar.x = pushed.x;
    avatar.z = pushed.z;
    avatar.yaw = walk.yaw;
    avatar.pitch = walk.pitch;
    walk.pos.set(avatar.x, 5.33, avatar.z);
  }
  if (walkStyle === 'third' && prevStyle !== 'third') {
    computeThirdPersonCam(avatar.camTarget, avatar.camPos);
  }
  syncPlayCameraProfile();
  updatePlayHUD();
  updateRoomBadge();
  updateAvatarMesh(0, 0);
}

function enterPlayMode(style = 'third', respawn = true) {
  setMode('walk');
  if (respawn) respawnAtEntrance();
  setWalkStyle(style);
  if (walkStyle === 'third') {
    computeThirdPersonCam(avatar.camTarget, avatar.camPos);
    camera.position.copy(avatar.camPos);
    camera.lookAt(avatar.camTarget);
  }
  updateRoomBadge();
  showToast('Play Mode · Arrows / WASD or Joystick to walk inside');
}

function applyOrbitImmediate() {
  orbit.target.copy(orbit.targetGoal);
  orbit.radius = orbit.radiusGoal;
  orbit.theta = orbit.thetaGoal;
  orbit.phi = orbit.phiGoal;
}

const ROOM_VIEW_ORDER = [
  'porch', 'entry', 'powder', 'living', 'livingDining', 'dining',
  'kitchen', 'pantry', 'fourSeason', 'rearDeck', 'hall',
  'master', 'wic', 'office', 'bed1', 'bed2', 'bath1', 'bath2'
];

function walkPreset(xIn, yIn, yaw, pitch = -0.08) {
  setMode('walk');
  walkStyle = 'first';
  avatar.y = 0;
  avatar.vy = 0;
  const pushed = pushCircleOutOfWallBoxes(xIn / 12, -yIn / 12, AVATAR_RADIUS, 0);
  avatar.x = pushed.x;
  avatar.z = pushed.z;
  avatar.yaw = yaw;
  avatar.pitch = pitch;
  walk.pos.set(avatar.x, 5.33, avatar.z);
  walk.yaw = avatar.yaw;
  walk.pitch = avatar.pitch;
  syncPlayCameraProfile();
  updateAvatarMesh(0, 0);
  updatePlayHUD();
  updateRoomBadge();
}

const ROOM_WAYPOINTS = {
  porch:        [538, -22,  0.00, -0.04],
  entry:        [556,  76,  0.71, -0.10],
  powder:       [488, 128,  2.65, -0.14],
  living:       [255, 142, -2.25, -0.08],
  livingDining: [275,  65, -0.45, -0.06],
  dining:       [262, 245, -1.52, -0.10],
  kitchen:      [285, 330, -1.05, -0.10],
  pantry:       [506, 318, -0.08, -0.12],
  fourSeason:   [215, 378,  1.50, -0.08],
  rearDeck:     [342, 492,  1.96, -0.10],
  hall:         [472, 198, -1.57, -0.06],
  master:       [610, 326, -0.82, -0.08],
  wic:          [660, 254, -1.85, -0.08],
  office:       [626, 152, -2.30, -0.10],
  bed1:         [108, 185,  0.72, -0.10],
  bed2:         [142, 148,  2.38, -0.10],
  bath1:        [176, 222,  0.14, -0.14],
  bath2:        [594, 238,  1.25, -0.12]
};

const VIEWS = {
  isoFront: () => {
    if (mode === 'walk') setMode('orbit');
    camera.fov = 40; camera.updateProjectionMatrix();
    orbit.targetGoal.set(31.6, 2.5, -19.0);
    orbit.radiusGoal = 66;
    orbit.thetaGoal = 0.16;
    orbit.phiGoal = 0.92;
  },
  isoRear: () => {
    if (mode === 'walk') setMode('orbit');
    camera.fov = 40; camera.updateProjectionMatrix();
    orbit.targetGoal.set(31.6, 2.5, -20.5);
    orbit.radiusGoal = 66;
    orbit.thetaGoal = Math.PI - 0.55;
    orbit.phiGoal = 0.95;
  },
  topPlan: () => {
    if (mode === 'walk') setMode('orbit');
    camera.fov = 34; camera.updateProjectionMatrix();
    orbit.targetGoal.set(31.6, 0.0, -19.5);
    orbit.radiusGoal = 82;
    orbit.thetaGoal = 0.0001;
    orbit.phiGoal = 0.02;
  }
};
Object.entries(ROOM_WAYPOINTS).forEach(([key, [xIn, yIn, yaw, pitch]]) => {
  VIEWS[key] = () => walkPreset(xIn, yIn, yaw, pitch);
});

// Doorway-Navigating Interactive First-Person Guided Tour (never walks through walls!)
const TOUR_STEPS = [
  // 1. Covered Porch -> Front Entry Door -> Foyer
  { type: 'walk', x: 44.67, z: -2.4,  lx: 44.67, ly: 4.5, lz: -5.0,  room: 'porch' },
  { type: 'walk', x: 44.67, z: -3.4,  lx: 44.67, ly: 3.4, lz: -5.0,  room: 'porch' },
  { type: 'act',  action: 'Front Entry Door', method: 'open',  lx: 44.67, ly: 3.4, lz: -5.0,  hold: 0.75 },
  { type: 'walk', x: 44.67, z: -7.8,  lx: 44.67, ly: 4.6, lz: -11.5, room: 'entry' },
  { type: 'act',  action: 'Front Entry Door', method: 'close', lx: 44.67, ly: 3.4, lz: -5.0,  hold: 0.65 },

  // 2. Powder Room (open door -> enter -> toilet lid open/close -> exit -> close door)
  { type: 'walk', x: 43.2,  z: -11.3, lx: 41.31, ly: 3.4, lz: -11.3, room: 'entry' },
  { type: 'act',  action: 'Powder Room Door', method: 'open',  lx: 41.31, ly: 3.4, lz: -11.3, hold: 0.75 },
  { type: 'walk', x: 39.7,  z: -10.2, lx: 39.67, ly: 2.0, lz: -12.46, room: 'powder' },
  { type: 'act',  action: 'Powder Rm Toilet', method: 'open',  lx: 39.67, ly: 1.8, lz: -12.46, hold: 0.80 },
  { type: 'act',  action: 'Powder Rm Toilet', method: 'close', lx: 39.67, ly: 1.8, lz: -12.46, hold: 0.65 },
  { type: 'walk', x: 43.4,  z: -11.3, lx: 41.31, ly: 3.4, lz: -11.3, room: 'entry' },
  { type: 'act',  action: 'Powder Room Door', method: 'close', lx: 41.31, ly: 3.4, lz: -11.3, hold: 0.65 },

  // 3. Hallway -> Office (open door -> enter -> explore -> exit -> close door)
  { type: 'walk', x: 45.2,  z: -15.4, lx: 52.5,  ly: 4.5, lz: -15.4, room: 'hall' },
  { type: 'walk', x: 52.5,  z: -15.4, lx: 52.5,  ly: 3.4, lz: -13.81, room: 'hall' },
  { type: 'act',  action: 'Office Door',      method: 'open',  lx: 52.5,  ly: 3.4, lz: -13.81, hold: 0.75 },
  { type: 'walk', x: 54.5,  z: -10.5, lx: 58.8,  ly: 3.5, lz: -9.75, room: 'office' },
  { type: 'walk', x: 52.5,  z: -15.4, lx: 52.5,  ly: 3.4, lz: -13.81, room: 'hall' },
  { type: 'act',  action: 'Office Door',      method: 'close', lx: 52.5,  ly: 3.4, lz: -13.81, hold: 0.65 },

  // 4. Bath #2 (open door -> enter -> toilet lid open/close -> exit -> close door)
  { type: 'walk', x: 52.4,  z: -19.8, lx: 50.56, ly: 3.4, lz: -19.83, room: 'hall' },
  { type: 'act',  action: 'Bath #2 Door',     method: 'open',  lx: 50.56, ly: 3.4, lz: -19.83, hold: 0.75 },
  { type: 'walk', x: 47.0,  z: -20.5, lx: 48.67, ly: 1.8, lz: -18.70, room: 'bath2' },
  { type: 'act',  action: 'Bath #2 Toilet',   method: 'open',  lx: 48.67, ly: 1.8, lz: -18.70, hold: 0.75 },
  { type: 'act',  action: 'Bath #2 Toilet',   method: 'close', lx: 48.67, ly: 1.8, lz: -18.70, hold: 0.60 },
  { type: 'walk', x: 52.4,  z: -19.8, lx: 50.56, ly: 3.4, lz: -19.83, room: 'hall' },
  { type: 'act',  action: 'Bath #2 Door',     method: 'close', lx: 50.56, ly: 3.4, lz: -19.83, hold: 0.65 },

  // 5. Master W.I.C. (open door -> enter -> explore -> exit -> close door)
  { type: 'walk', x: 52.4,  z: -21.2, lx: 54.44, ly: 3.4, lz: -21.17, room: 'hall' },
  { type: 'act',  action: 'Master W.I.C. Door', method: 'open', lx: 54.44, ly: 3.4, lz: -21.17, hold: 0.75 },
  { type: 'walk', x: 57.5,  z: -20.5, lx: 59.5,  ly: 4.5, lz: -19.5, room: 'wic' },
  { type: 'walk', x: 52.4,  z: -21.2, lx: 54.44, ly: 3.4, lz: -21.17, room: 'hall' },
  { type: 'act',  action: 'Master W.I.C. Door', method: 'close',lx: 54.44, ly: 3.4, lz: -21.17, hold: 0.65 },

  // 6. Master Suite (open door -> enter -> explore -> exit -> close door)
  { type: 'walk', x: 52.5,  z: -23.6, lx: 52.5,  ly: 3.4, lz: -25.50, room: 'hall' },
  { type: 'act',  action: 'Master Suite Door', method: 'open',  lx: 52.5,  ly: 3.4, lz: -25.50, hold: 0.75 },
  { type: 'walk', x: 53.0,  z: -30.5, lx: 56.5,  ly: 3.8, lz: -32.0, room: 'master' },
  { type: 'walk', x: 52.5,  z: -23.6, lx: 52.5,  ly: 3.4, lz: -25.50, room: 'hall' },
  { type: 'act',  action: 'Master Suite Door', method: 'close', lx: 52.5,  ly: 3.4, lz: -25.50, hold: 0.65 },

  // 7. Hall -> Dining -> Living Room
  { type: 'walk', x: 52.4,  z: -15.6, lx: 44.0,  ly: 4.6, lz: -15.6, room: 'hall' },
  { type: 'walk', x: 44.0,  z: -15.6, lx: 34.0,  ly: 4.6, lz: -15.6, room: 'hall' },
  { type: 'walk', x: 35.8,  z: -15.6, lx: 30.5,  ly: 4.2, lz: -20.5, room: 'dining' },
  { type: 'walk', x: 30.0,  z: -19.5, lx: 30.5,  ly: 3.5, lz: -21.5, room: 'dining' },
  { type: 'walk', x: 24.5,  z: -14.0, lx: 24.5,  ly: 4.5, lz: -8.0,  room: 'living' },
  { type: 'walk', x: 24.5,  z: -8.5,  lx: 32.5,  ly: 4.2, lz: -11.5, room: 'living' },

  // 8. Kitchen (Fridge, Freezer, Stove Burners, Oven) & Pantry Door
  { type: 'walk', x: 24.5,  z: -14.0, lx: 28.0,  ly: 4.5, lz: -28.0, room: 'dining' },
  { type: 'walk', x: 28.0,  z: -32.2, lx: 28.0,  ly: 4.2, lz: -34.73, room: 'kitchen' },
  { type: 'act',  action: 'Fridge',           method: 'open',  lx: 28.0,  ly: 4.2, lz: -34.73, hold: 0.90 },
  { type: 'act',  action: 'Fridge',           method: 'close', lx: 28.0,  ly: 4.2, lz: -34.73, hold: 0.65 },
  { type: 'act',  action: 'Freezer',          method: 'open',  lx: 28.0,  ly: 1.5, lz: -34.73, hold: 0.80 },
  { type: 'act',  action: 'Freezer',          method: 'close', lx: 28.0,  ly: 1.5, lz: -34.73, hold: 0.60 },
  { type: 'walk', x: 35.8,  z: -31.0, lx: 38.96, ly: 3.1, lz: -30.75, room: 'kitchen' },
  { type: 'act',  action: 'Stove',            method: 'on',    lx: 38.96, ly: 3.1, lz: -30.75, hold: 0.80 },
  { type: 'act',  action: 'Stove',            method: 'off',   lx: 38.96, ly: 3.1, lz: -30.75, hold: 0.50 },
  { type: 'act',  action: 'Oven',             method: 'open',  lx: 38.5,  ly: 1.8, lz: -30.75, hold: 0.80 },
  { type: 'act',  action: 'Oven',             method: 'close', lx: 38.5,  ly: 1.8, lz: -30.75, hold: 0.60 },

  // Pantry Door -> Enter Stocked Pantry -> Exit -> Close Door
  { type: 'walk', x: 38.2,  z: -27.0, lx: 40.19, ly: 3.4, lz: -27.0, room: 'kitchen' },
  { type: 'act',  action: 'Pantry Door',      method: 'open',  lx: 40.19, ly: 3.4, lz: -27.0, hold: 0.75 },
  { type: 'walk', x: 42.4,  z: -27.4, lx: 42.4,  ly: 4.0, lz: -33.0, room: 'pantry' },
  { type: 'walk', x: 42.4,  z: -32.2, lx: 44.5,  ly: 3.8, lz: -33.0, room: 'pantry' },
  { type: 'walk', x: 42.4,  z: -27.4, lx: 38.2,  ly: 4.0, lz: -27.0, room: 'pantry' },
  { type: 'walk', x: 38.2,  z: -27.0, lx: 40.19, ly: 3.4, lz: -27.0, room: 'kitchen' },
  { type: 'act',  action: 'Pantry Door',      method: 'close', lx: 40.19, ly: 3.4, lz: -27.0, hold: 0.65 },

  // 9. 4-Season Room Sliding Door & Rear Deck Sliding Door
  { type: 'walk', x: 21.0,  z: -31.5, lx: 18.92, ly: 3.6, lz: -31.5, room: 'kitchen' },
  { type: 'act',  action: '4-Season Sliding Door', method: 'open',  lx: 18.92, ly: 3.6, lz: -31.5, hold: 0.75 },
  { type: 'walk', x: 15.0,  z: -31.5, lx: 12.5,  ly: 3.8, lz: -32.5, room: 'fourSeason' },
  { type: 'walk', x: 21.0,  z: -31.5, lx: 18.92, ly: 3.6, lz: -31.5, room: 'kitchen' },
  { type: 'act',  action: '4-Season Sliding Door', method: 'close', lx: 18.92, ly: 3.6, lz: -31.5, hold: 0.65 },

  { type: 'walk', x: 23.2,  z: -35.4, lx: 23.25, ly: 3.6, lz: -37.5, room: 'kitchen' },
  { type: 'act',  action: 'Rear Deck Sliding Door', method: 'open',  lx: 23.25, ly: 3.6, lz: -37.5, hold: 0.75 },
  { type: 'walk', x: 23.5,  z: -39.2, lx: 26.5,  ly: 3.4, lz: -40.8, room: 'rearDeck' },
  { type: 'walk', x: 23.2,  z: -35.4, lx: 23.25, ly: 3.6, lz: -37.5, room: 'kitchen' },
  { type: 'act',  action: 'Rear Deck Sliding Door', method: 'close', lx: 23.25, ly: 3.6, lz: -37.5, hold: 0.65 },

  // 10. Bath #1, Bedroom #2 & Bedroom #1 (complete 17-room house tour!)
  { type: 'walk', x: 24.5,  z: -20.0, lx: 18.0,  ly: 4.5, lz: -15.6, room: 'dining' },
  { type: 'walk', x: 18.0,  z: -15.6, lx: 14.4,  ly: 4.2, lz: -15.6, room: 'dining' },
  { type: 'walk', x: 14.4,  z: -15.6, lx: 14.42, ly: 3.4, lz: -17.27, room: 'dining' },
  { type: 'act',  action: 'Bath #1 Door', method: 'open',  lx: 14.42, ly: 3.4, lz: -17.27, hold: 0.75 },
  { type: 'walk', x: 15.0,  z: -21.2, lx: 13.65, ly: 1.8, lz: -24.22, room: 'bath1' },
  { type: 'act',  action: 'Bath #1 Toilet', method: 'open',  lx: 13.65, ly: 1.8, lz: -24.22, hold: 0.75 },
  { type: 'act',  action: 'Bath #1 Toilet', method: 'close', lx: 13.65, ly: 1.8, lz: -24.22, hold: 0.60 },
  { type: 'walk', x: 14.4,  z: -15.6, lx: 14.42, ly: 3.4, lz: -17.27, room: 'dining' },
  { type: 'act',  action: 'Bath #1 Door', method: 'close', lx: 14.42, ly: 3.4, lz: -17.27, hold: 0.65 },

  // Bedroom #2 (via Bedroom #1 Door at 11.91, -13.81)
  { type: 'walk', x: 11.9,  z: -15.6, lx: 11.91, ly: 3.4, lz: -13.81, room: 'bed1' },
  { type: 'act',  action: 'Bedroom #1 Door', method: 'open',  lx: 11.91, ly: 3.4, lz: -13.81, hold: 0.75 },
  { type: 'walk', x: 11.2,  z: -10.0, lx: 4.5,   ly: 3.8, lz: -7.2,   room: 'bed2' },
  { type: 'walk', x: 9.2,   z: -7.4,  lx: 3.8,   ly: 3.5, lz: -7.2,   room: 'bed2' },
  { type: 'walk', x: 11.2,  z: -10.0, lx: 11.91, ly: 3.4, lz: -13.81, room: 'bed2' },
  { type: 'walk', x: 11.9,  z: -15.6, lx: 11.91, ly: 3.4, lz: -13.81, room: 'bed1' },
  { type: 'act',  action: 'Bedroom #1 Door', method: 'close', lx: 11.91, ly: 3.4, lz: -13.81, hold: 0.65 },

  // Bedroom #1 exploration
  { type: 'walk', x: 7.0,   z: -15.6, lx: 5.5,   ly: 3.5, lz: -21.5,  room: 'bed1' },
  { type: 'walk', x: 5.5,   z: -17.6, lx: 6.8,   ly: 3.4, lz: -21.8,  room: 'bed1' },
  { type: 'walk', x: 7.0,   z: -15.6, lx: 18.0,  ly: 4.5, lz: -15.6,  room: 'bed1' },

  // 11. Return to Hall/Foyer to finish tour cleanly
  { type: 'walk', x: 35.8,  z: -15.6, lx: 44.67, ly: 4.5, lz: -15.4, room: 'hall' },
  { type: 'walk', x: 44.67, z: -15.4, lx: 44.67, ly: 4.5, lz: -7.5,  room: 'hall' },
  { type: 'walk', x: 44.67, z: -7.8,  lx: 44.67, ly: 3.5, lz: -5.0,  room: 'entry' }
];

const tourCamPts = TOUR_STEPS.filter((s) => s.type === 'walk').map((s) => new THREE.Vector3(s.x, 5.33, s.z));
const tourCamCurve = new THREE.CatmullRomCurve3(tourCamPts, true, 'centripetal', 0.3);
const tourCurPos = new THREE.Vector3();
const tourCurLook = new THREE.Vector3();
const tourGoalPos = new THREE.Vector3();
const tourGoalLook = new THREE.Vector3();

let tourActive = false;
let tourSpeed = 1.0;
let tourT = 0;
let tourStepIdx = 0;
let tourStepTimer = 0;
let tourActFired = false;
const TOUR_LOOP_SEC = 70;
const tourBtnEl = document.getElementById('btn-room-tour');
const playTourBtnEl = document.getElementById('play-tour-toggle');
const playTourSpeedWrap = document.getElementById('play-tour-speed-wrap');
const tourSpeedSliderEl = document.getElementById('tour-speed-slider');
const playTourSpeedEl = document.getElementById('play-tour-speed');
const tourSpeedLabelEl = document.getElementById('tour-speed-label');
const playTourSpeedValEl = document.getElementById('play-tour-speed-val');
const tourMinimapEl = document.getElementById('tour-minimap');
const tourMinimapCanvas = document.getElementById('tour-minimap-canvas');
const tourMinimapCtx = tourMinimapCanvas.getContext('2d');
const tourProgressWrapEl = document.getElementById('tour-progress-wrap');
const tourProgressPctEl = document.getElementById('tour-progress-pct');
const tourProgressFillEl = document.getElementById('tour-progress-fill');

const minimapBounds = (() => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < WALL_BOXES.length; i++) {
    const [x0, x1, z0, z1] = WALL_BOXES[i];
    if (x0 < minX) minX = x0;
    if (x1 > maxX) maxX = x1;
    if (z0 < minZ) minZ = z0;
    if (z1 > maxZ) maxZ = z1;
  }
  if (!isFinite(minX)) { minX = 0; maxX = 64; minZ = -42; maxZ = 0; }
  const pad = 4;
  minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
  const cw = tourMinimapCanvas.width;
  const ch = tourMinimapCanvas.height;
  const scale = Math.min((cw - 16) / (maxX - minX), (ch - 16) / (maxZ - minZ));
  const ox = (cw - (maxX - minX) * scale) * 0.5;
  const oy = (ch - (maxZ - minZ) * scale) * 0.5;
  return { minX, minZ, scale, ox, oy };
})();

function worldToMinimap(wx, wz) {
  return [
    minimapBounds.ox + (wx - minimapBounds.minX) * minimapBounds.scale,
    minimapBounds.oy + (wz - minimapBounds.minZ) * minimapBounds.scale
  ];
}

const minimapBgCanvas = (() => {
  const bg = document.createElement('canvas');
  bg.width = tourMinimapCanvas.width;
  bg.height = tourMinimapCanvas.height;
  const bctx = bg.getContext('2d');

  // Floor-plan walls (clean base; Google Maps route drawn dynamically during Tour)
  bctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  for (let i = 0; i < WALL_BOXES.length; i++) {
    const [x0, x1, z0, z1] = WALL_BOXES[i];
    const [px0, py0] = worldToMinimap(x0, z0);
    const [px1, py1] = worldToMinimap(x1, z1);
    const rx = Math.min(px0, px1);
    const ry = Math.min(py0, py1);
    const rw = Math.max(2, Math.abs(px1 - px0));
    const rh = Math.max(2, Math.abs(py1 - py0));
    bctx.fillRect(rx, ry, rw, rh);
  }
  return bg;
})();

function drawTourMinimap() {
  const cw = tourMinimapCanvas.width;
  const ch = tourMinimapCanvas.height;
  tourMinimapCtx.clearRect(0, 0, cw, ch);
  const curFl = (typeof getCurrentPlayFloor === 'function') ? getCurrentPlayFloor() : 0;
  if (curFl !== 0 && typeof drawCustomFloorMinimapBg === 'function') {
    drawCustomFloorMinimapBg(tourMinimapCtx, cw, ch, curFl);
  } else {
    tourMinimapCtx.drawImage(minimapBgCanvas, 0, 0);
  }

  const [mx, my] = worldToMinimap(avatar.x, avatar.z);
  const outsideMinimap = mx < 8 || mx > cw - 8 || my < 8 || my > ch - 8;
  if (tourMinimapEl) {
    tourMinimapEl.classList.toggle('out-of-bounds', outsideMinimap);
    tourMinimapEl.style.transition = 'right 0.18s ease, opacity 0.35s ease';
    tourMinimapEl.style.opacity = outsideMinimap ? '0' : '1';
  }

  // Google Maps-style route overlay during Tour: gray completed path + blue upcoming route + destination pin
  if (tourActive && TOUR_STEPS.length > 0) {
    const completedPts = [];
    const upcomingPts = [[mx, my]];
    for (let i = 0; i < TOUR_STEPS.length; i++) {
      const st = TOUR_STEPS[i];
      if (st.type !== 'walk') continue;
      const pt = worldToMinimap(st.x, st.z);
      if (i < tourStepIdx) completedPts.push(pt);
      else upcomingPts.push(pt);
    }
    completedPts.push([mx, my]);

    tourMinimapCtx.save();
    tourMinimapCtx.lineCap = 'round';
    tourMinimapCtx.lineJoin = 'round';

    // 1. Completed path (muted Google Maps slate gray)
    if (completedPts.length >= 2) {
      tourMinimapCtx.beginPath();
      completedPts.forEach(([px, py], idx) => {
        if (idx === 0) tourMinimapCtx.moveTo(px, py);
        else tourMinimapCtx.lineTo(px, py);
      });
      tourMinimapCtx.strokeStyle = 'rgba(148, 163, 184, 0.72)';
      tourMinimapCtx.lineWidth = 5.5;
      tourMinimapCtx.stroke();
    }

    // 2. Remaining route ahead (Google Maps bright blue with dark blue casing)
    if (upcomingPts.length >= 2) {
      tourMinimapCtx.beginPath();
      upcomingPts.forEach(([px, py], idx) => {
        if (idx === 0) tourMinimapCtx.moveTo(px, py);
        else tourMinimapCtx.lineTo(px, py);
      });
      tourMinimapCtx.strokeStyle = '#1d4ed8';
      tourMinimapCtx.lineWidth = 8.0;
      tourMinimapCtx.stroke();
      tourMinimapCtx.strokeStyle = '#4f9cf9';
      tourMinimapCtx.lineWidth = 4.6;
      tourMinimapCtx.stroke();

      // Destination pin at final tour waypoint
      const [ex, ey] = upcomingPts[upcomingPts.length - 1];
      tourMinimapCtx.beginPath();
      tourMinimapCtx.arc(ex, ey, 5.2, 0, Math.PI * 2);
      tourMinimapCtx.fillStyle = '#ef4444';
      tourMinimapCtx.fill();
      tourMinimapCtx.lineWidth = 2;
      tourMinimapCtx.strokeStyle = '#ffffff';
      tourMinimapCtx.stroke();
    }
    tourMinimapCtx.restore();

    // Update Tour completion percentage bar
    const pct = Math.min(100, Math.max(0, Math.round((tourStepIdx / Math.max(1, TOUR_STEPS.length - 1)) * 100)));
    if (tourProgressPctEl) tourProgressPctEl.textContent = `${pct}%`;
    if (tourProgressFillEl) tourProgressFillEl.style.width = `${pct}%`;
  }

  // Forward direction in world (fx, fz) = (-sin(yaw), -cos(yaw)); +Z maps to +Y on minimap
  const angle = Math.atan2(-Math.cos(avatar.yaw), -Math.sin(avatar.yaw));
  const fovHalf = 0.44;
  const coneR = 34;

  tourMinimapCtx.save();
  tourMinimapCtx.beginPath();
  tourMinimapCtx.moveTo(mx, my);
  tourMinimapCtx.arc(mx, my, coneR, angle - fovHalf, angle + fovHalf);
  tourMinimapCtx.closePath();
  const grad = tourMinimapCtx.createRadialGradient(mx, my, 2, mx, my, coneR);
  grad.addColorStop(0, 'rgba(91, 164, 245, 0.55)');
  grad.addColorStop(1, 'rgba(91, 164, 245, 0.0)');
  tourMinimapCtx.fillStyle = grad;
  tourMinimapCtx.fill();

  // Pulsing dot
  tourMinimapCtx.beginPath();
  tourMinimapCtx.arc(mx, my, 6.5, 0, Math.PI * 2);
  tourMinimapCtx.fillStyle = '#38bdf8';
  tourMinimapCtx.fill();
  tourMinimapCtx.lineWidth = 2.5;
  tourMinimapCtx.strokeStyle = '#ffffff';
  tourMinimapCtx.stroke();
  tourMinimapCtx.restore();
}

function setTourSpeed(val) {
  tourSpeed = THREE.MathUtils.clamp(Number(val) || 1.0, 0.5, 3.0);
  const label = tourSpeed.toFixed(1) + 'x';
  tourSpeedSliderEl.value = tourSpeed.toFixed(1);
  playTourSpeedEl.value = tourSpeed.toFixed(1);
  tourSpeedLabelEl.textContent = label;
  playTourSpeedValEl.textContent = label;
}

function syncTourUI() {
  tourBtnEl.textContent = tourActive ? '■ Stop Tour' : '▶ Room Tour';
  tourBtnEl.classList.toggle('danger', tourActive);
  playTourBtnEl.classList.toggle('active', tourActive);
  playTourSpeedWrap.classList.toggle('visible', tourActive);
  tourMinimapEl.classList.toggle('visible', mode === 'walk');
  if (tourProgressWrapEl) tourProgressWrapEl.classList.toggle('visible', tourActive);
  if (mode === 'walk') drawTourMinimap();
}

function stopRoomTour() {
  if (!tourActive) return;
  tourActive = false;
  syncTourUI();
}

function startRoomTour() {
  tourStepIdx = 0;
  tourStepTimer = 0;
  tourActFired = false;
  tourActive = true;
  setMode('walk');
  walkStyle = 'first';
  const first = TOUR_STEPS[0];
  avatar.x = first.x;
  avatar.y = 0;
  avatar.vy = 0;
  avatar.z = first.z;
  tourCurPos.set(first.x, 5.33, first.z);
  tourCurLook.set(first.lx, first.ly, first.lz);
  avatar.yaw = Math.atan2(-(first.lx - first.x), -(first.lz - first.z));
  avatar.pitch = -0.06;
  walk.pos.copy(tourCurPos);
  walk.yaw = avatar.yaw;
  walk.pitch = avatar.pitch;
  syncPlayCameraProfile();
  updatePlayHUD();
  updateRoomBadge();
  syncTourUI();
  showToast('Interactive 1st-Person Tour started — doors, lights & fixtures!');
}

tourBtnEl.onclick = () => (tourActive ? stopRoomTour() : startRoomTour());
playTourBtnEl.onclick = () => (tourActive ? stopRoomTour() : startRoomTour());
tourSpeedSliderEl.oninput = (e) => setTourSpeed(e.target.value);
playTourSpeedEl.oninput = (e) => setTourSpeed(e.target.value);

const roomSelectEl = document.getElementById('room-view-select');
function goToView(key) {
  stopRoomTour();
  const fn = VIEWS[key];
  if (!fn) return false;
  fn();
  document.querySelectorAll('.view-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.view === key);
  });
  if (ROOM_VIEW_ORDER.includes(key)) {
    roomSelectEl.value = key;
  } else {
    roomSelectEl.value = '';
  }
  return true;
}

// Play Mode Car Position Snapshot (auto-resets driven cars on exit; keeps doors, TVs, lights, etc.)
let playCarSnapshot = null;
function capturePlayCarSnapshot() {
  const snap = new Map();
  furnitureMap.forEach((grp, id) => {
    if (grp.userData.sourceId !== 'cat_car') return;
    snap.set(id, {
      x: grp.position.x, y: grp.position.y, z: grp.position.z,
      ry: grp.rotation.y
    });
  });
  return snap;
}
function restorePlayCarSnapshot() {
  if (!playCarSnapshot) return;
  let movedAnyCar = false;
  playCarSnapshot.forEach((st, id) => {
    const grp = furnitureMap.get(id);
    if (!grp) return;
    const moved = Math.hypot(grp.position.x - st.x, grp.position.z - st.z) > 0.01
      || Math.abs(grp.position.y - st.y) > 0.01
      || Math.abs(grp.rotation.y - st.ry) > 0.005;
    if (moved) {
      grp.position.set(st.x, st.y, st.z);
      grp.rotation.y = st.ry;
      movedAnyCar = true;
    }
  });
  playCarSnapshot = null;
  if (movedAnyCar) autosaveLayout();
}

function setMode(nextMode) {
  const prevMode = mode;
  mode = nextMode;
  document.getElementById('mode-orbit').classList.toggle('active', mode === 'orbit');
  document.getElementById('mode-walk').classList.toggle('active', mode === 'walk');
  document.getElementById('mode-edit').classList.toggle('active', mode === 'edit');
  document.getElementById('mode-cost').classList.toggle('active', mode === 'cost');
  document.getElementById('cost-panel').classList.toggle('open', mode === 'cost');
  if (mode === 'cost') {
    setCatalogOpen(false);
    selectFurniture(null);
    ensureCostIndex();
    if (layerGroups['Home_Proposed']) layerGroups['Home_Proposed'].visible = true;
    costHighlightGroup.visible = true;
  } else {
    costHighlightGroup.visible = false;
    costMarqueeEl.style.display = 'none';
    costBoxDragging = false;
  }
  if (mode === 'walk') clearPendingPlace();
  if (mode !== 'walk') stopRoomTour();
  renderer.domElement.style.cursor = pendingPlaceCatalogItem ? 'crosshair' : (mode === 'cost' && costTool === 'rect' ? 'crosshair' : 'default');

  if (mode === 'walk' && prevMode !== 'walk') {
    playCarSnapshot = capturePlayCarSnapshot();
    if (!sidebarEl.classList.contains('collapsed')) {
      setSidebarCollapsed(true, false);
    }
    selectFurniture(null);
    if (walkStyle === 'third') {
      computeThirdPersonCam(avatar.camTarget, avatar.camPos);
    }
  }
  if (prevMode === 'walk' && mode !== 'walk') {
    if (typeof stopPianoPerformance === 'function') stopPianoPerformance();
    if (avatar.drivingCar) {
      avatar.drivingCar = null;
      avatar.carSpeed = 0;
      avatar.isSitting = false;
    }
    resetJoystick();
    walk.keys = {};
    restorePlayCarSnapshot();
  }

  syncPlayCameraProfile();
  updatePlayHUD();
  updateAvatarMesh(0, 0);
  if (mode === 'walk') updateRoomBadge();
}

