// Build structural layers (and fallback furniture layer if furnitureItems is absent)
const hasPerItemFurniture = Array.isArray(window.MODEL_DATA.furnitureItems) && window.MODEL_DATA.furnitureItems.length > 0;
Object.entries(window.MODEL_DATA.layers || {}).forEach(([layerName, meshes]) => {
  if (hasPerItemFurniture && layerName === 'Home_Furniture') return;
  const grp = new THREE.Group();
  grp.name = layerName;
  const isStruct = layerName !== 'Home_Furniture';
  meshes.forEach((m) => addMeshAndEdges(grp, m, null, isStruct));
  scene.add(grp);
  layerGroups[layerName] = grp;
});

// Build selectable per-item furniture layer
const furnitureRootGroup = layerGroups['Home_Furniture'] || new THREE.Group();
if (!layerGroups['Home_Furniture']) {
  furnitureRootGroup.name = 'Home_Furniture';
  scene.add(furnitureRootGroup);
  layerGroups['Home_Furniture'] = furnitureRootGroup;
}

const furnitureMap = new Map();
const furnitureTemplateMap = new Map();

function computeLocalSubBoxes(meshes) {
  const boxes = [];
  meshes.forEach((m) => {
    const p = m.positions;
    if (!p || p.length < 9) return;
    const step = (p.length % 108 === 0) ? 108 : p.length;
    for (let off = 0; off < p.length; off += step) {
      let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity, z1 = Infinity, z2 = -Infinity;
      const end = Math.min(off + step, p.length);
      for (let i = off; i < end; i += 3) {
        if (p[i] < x1) x1 = p[i];
        if (p[i] > x2) x2 = p[i];
        if (p[i + 1] < y1) y1 = p[i + 1];
        if (p[i + 1] > y2) y2 = p[i + 1];
        if (p[i + 2] < z1) z1 = p[i + 2];
        if (p[i + 2] > z2) z2 = p[i + 2];
      }
      if (Number.isFinite(x1) && (y2 - y1) >= 0.08) {
        boxes.push({ minX: x1, maxX: x2, minY: y1, maxY: y2, minZ: z1, maxZ: z2 });
      }
    }
  });
  return boxes;
}

function computeLocalBounds(meshes) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  meshes.forEach((m) => {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < minX) minX = p[i];
      if (p[i] > maxX) maxX = p[i];
      if (p[i + 1] < minY) minY = p[i + 1];
      if (p[i + 1] > maxY) maxY = p[i + 1];
      if (p[i + 2] < minZ) minZ = p[i + 2];
      if (p[i + 2] > maxZ) maxZ = p[i + 2];
    }
  });
  if (!Number.isFinite(minX)) return { minX: -0.5, maxX: 0.5, minY: 0, maxY: 1, minZ: -0.5, maxZ: 0.5 };
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

const detailWoodDarkMat = new THREE.MeshStandardMaterial({ color: 0x563c27, roughness: 0.62 });
const detailWoodTrimMat = new THREE.MeshStandardMaterial({ color: 0x876242, roughness: 0.56 });
const detailPullBrassMat = new THREE.MeshStandardMaterial({ color: 0xd4b475, roughness: 0.26, metalness: 0.85 });
const detailTvBezelMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.35, metalness: 0.45 });
const detailTvScreenMat = new THREE.MeshStandardMaterial({ color: 0x0b0f18, roughness: 0.08, metalness: 0.72 });
const detailMirrorMat = new THREE.MeshStandardMaterial({ color: 0xd6ebfb, roughness: 0.06, metalness: 0.88 });

// Last 3 major features featured on TV Channel 3 ("What's New")
const TV_WHATS_NEW = [
  { badge: '1 / 3', title: '5-Page Für Elise Piano', detail: 'Real score, moving keys, pedals & acoustic sound' },
  { badge: '2 / 3', title: 'Blueprint Exporter', detail: 'Live bottom-left preview + 3000x2100 PNG' },
  { badge: '3 / 3', title: 'Weather & Smart Minimap', detail: 'Collapsible Weather, auto-save & smooth fade' }
];

function attachLiveTvScreen(itemGrp, label, w, h, pos, rotY = 0, startCh = 0) {
  const cvs = document.createElement('canvas');
  cvs.width = 256;
  cvs.height = 144;
  const ctx = cvs.getContext('2d');
  const tex = new THREE.CanvasTexture(cvs);
  if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;

  const scrMat = new THREE.MeshBasicMaterial({ map: tex });
  const scrMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), scrMat);
  scrMesh.position.set(pos[0], pos[1], pos[2]);
  scrMesh.rotation.y = rotY;
  scrMesh.userData.furnitureRoot = itemGrp;
  itemGrp.add(scrMesh);

  const CHANNELS = ['OFF', 'Ch 1 · Nature Sunset', 'Ch 2 · Space Arcade', 'Ch 3 · What\'s New', 'Ch 4 · Night City'];
  let ch = startCh;
  let accum = 0;

  const drawFrame = (t) => {
    const W = 256, H = 144;
    if (ch === 0) {
      ctx.fillStyle = '#0b0f18';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(W * 0.55, 0); ctx.lineTo(W * 0.25, H); ctx.lineTo(0, H);
      ctx.fill();
      tex.needsUpdate = true;
      return;
    }
    if (ch === 1) {
      // Ch 1: Animated Nature Sunset, Mountains, Ocean & Clouds
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.68);
      g.addColorStop(0, '#1e3a8a'); g.addColorStop(0.55, '#f97316'); g.addColorStop(1, '#fde047');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H * 0.68);
      // Glowing sun
      const sunY = 58 + Math.sin(t * 0.4) * 6;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(128, sunY, 18, 0, Math.PI * 2); ctx.fill();
      // Drifting clouds
      ctx.fillStyle = 'rgba(255,248,235,0.75)';
      for (let i = 0; i < 4; i++) {
        const cx = ((t * (10 + i * 3) + i * 74) % (W + 60)) - 30;
        const cy = 20 + (i % 2) * 16;
        ctx.beginPath(); ctx.ellipse(cx, cy, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      }
      // Distant mountains
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.moveTo(0, 96); ctx.lineTo(42, 58); ctx.lineTo(92, 86); ctx.lineTo(156, 52); ctx.lineTo(212, 82); ctx.lineTo(W, 64); ctx.lineTo(W, 98); ctx.lineTo(0, 98);
      ctx.fill();
      // Shimmering ocean
      const og = ctx.createLinearGradient(0, 96, 0, H);
      og.addColorStop(0, '#0369a1'); og.addColorStop(1, '#0f172a');
      ctx.fillStyle = og;
      ctx.fillRect(0, 96, W, H - 96);
      ctx.fillStyle = 'rgba(254,240,138,0.55)';
      for (let r = 0; r < 6; r++) {
        const rw = 36 - r * 4 + Math.sin(t * 4 + r) * 5;
        ctx.fillRect(128 - rw * 0.5, 100 + r * 7, rw, 3);
      }
    } else if (ch === 2) {
      // Ch 2: Retro Space Arcade + Ringed Planet + Bouncing Neon Orb
      ctx.fillStyle = '#070b1a';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 36; i++) {
        const sx = (i * 53 + t * (12 + (i % 4) * 8)) % W;
        const sy = (i * 37) % H;
        ctx.fillStyle = i % 3 === 0 ? '#93c5fd' : '#ffffff';
        ctx.fillRect(W - sx, sy, 2, 2);
      }
      // Ringed planet
      ctx.fillStyle = '#a855f7';
      ctx.beginPath(); ctx.arc(195, 44, 16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e9d5ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(195, 44, 28, 7, -0.25, 0, Math.PI * 2); ctx.stroke();
      // Bouncing arcade orb + paddle
      const bx = 24 + Math.abs(((t * 95) % 416) - 208);
      const by = 22 + Math.abs(((t * 72) % 192) - 96);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(Math.max(10, Math.min(W - 58, bx - 24)), H - 14, 48, 6);
    } else if (ch === 3) {
      // Ch 3: Live News & "What's New" (cycles through the last 3 major features added!)
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0f172a'); bg.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(10, 9, 40, 15);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.fillText('NEW', 19, 20);
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText("WHAT'S NEW", 56, 20);
      const nowStr = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(nowStr, 198, 20);

      // Spotlight card cycling through the last 3 major features every 3.5s
      const idx = Math.floor(t / 3.5) % TV_WHATS_NEW.length;
      const feat = TV_WHATS_NEW[idx];
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(12, 32, 232, 76);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 32, 232, 76);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 9.5px sans-serif';
      ctx.fillText(`FEATURE ${feat.badge}`, 20, 47);
      // 3 progress dots
      for (let d = 0; d < TV_WHATS_NEW.length; d++) {
        ctx.fillStyle = d === idx ? '#38bdf8' : 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.arc(212 + d * 10, 44, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(feat.title, 20, 68);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '10px sans-serif';
      ctx.fillText(feat.detail, 20, 88);

      // Scrolling ticker bar listing all 3 latest features
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, H - 24, W, 24);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10.5px sans-serif';
      const ticker = 'NEW: ' + TV_WHATS_NEW.map((f) => `${f.title} (${f.detail})`).join('   •   ') + '   •   Press O to change TV channels!   ';
      const tx = W - ((t * 42) % (W + 760));
      ctx.fillText(ticker, tx, H - 8);
    } else {
      // Ch 4: Night City Skyline with Twinkling Windows & Moving Headlights
      const ng = ctx.createLinearGradient(0, 0, 0, H);
      ng.addColorStop(0, '#020617'); ng.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = ng;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(40, 28, 12, 0, Math.PI * 2); ctx.fill();
      const bldgs = [[12, 54, 28], [44, 42, 32], [80, 62, 26], [110, 34, 34], [148, 50, 30], [182, 38, 32], [218, 56, 28]];
      bldgs.forEach(([bx, top, bw], bi) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx, top, bw, H - 18 - top);
        for (let wy = top + 6; wy < H - 24; wy += 9) {
          for (let wx = bx + 4; wx < bx + bw - 5; wx += 7) {
            const lit = Math.sin(bi * 7 + wx * 3 + wy + Math.floor(t * 0.7)) > -0.15;
            ctx.fillStyle = lit ? '#fde047' : '#1e293b';
            ctx.fillRect(wx, wy, 4, 5);
          }
        }
      });
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, H - 18, W, 18);
      for (let c = 0; c < 4; c++) {
        const cx = (t * 65 + c * 70) % (W + 20) - 10;
        ctx.fillStyle = c % 2 === 0 ? '#fef08a' : '#ef4444';
        ctx.fillRect(c % 2 === 0 ? cx : W - cx, H - 12 + (c % 2) * 5, 10, 3);
      }
    }
    // Subtle channel watermark
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(W - 44, 6, 38, 14);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(`CH ${ch}`, W - 36, 16);
    tex.needsUpdate = true;
  };

  drawFrame(0);
  const cycleChannel = () => {
    ch = (ch + 1) % CHANNELS.length;
    drawFrame(performance.now() * 0.001);
    showToast(`${label}: ${CHANNELS[ch]}`);
  };
  scrMesh.userData.onInteractiveClick = cycleChannel;
  interactiveHitMeshes.push(scrMesh);

  animatedFixtures.push({
    update(dt, elapsed) {
      if (!itemGrp.parent || !itemGrp.visible || ch === 0) return;
      accum += dt;
      if (accum < 0.05) return; // ~20 fps smooth TV playback
      accum = 0;
      drawFrame(elapsed);
    }
  });
  return { scrMesh, cycleChannel };
}

function attachFurnitureDetails(displayName, itemGrp) {
  if (displayName === 'Living Upright Piano') {
    // Authentic full 88-key upright piano keyboard (52 ivory white keys + 36 ebony black keys),
    // crimson felt keybed strip, cheek blocks, brass emblem, sheet music & 3 brass pedals
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.22, metalness: 0.02 });
    const ebonyMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.18, metalness: 0.12 });
    const keyGapMat = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.7 });
    const feltMat = new THREE.MeshStandardMaterial({ color: 0x8b1d2c, roughness: 0.92 });
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xf8f6ee, roughness: 0.85 });
    const inkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });

    const kbGroup = new THREE.Group();
    kbGroup.position.y = 0.03; // Clear the cabinet front lip so white keys never Z-fight
    const totalW = 4.334; // 52 inches exact standard 88-key span along Z
    const nWhite = 52;
    const wPitch = totalW / nWhite;
    const zStart = totalW * 0.5; // Bass A0 at +Z (player's left), Treble C8 at -Z (player's right)

    // Dark recessed keybed base so thin gaps between white keys read cleanly
    const keyBed = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, totalW + 0.02), keyGapMat);
    keyBed.position.set(-0.105, 2.415, 0);
    kbGroup.add(keyBed);

    // Ebony cheek blocks framing left & right ends of the 88-key keyboard
    [-1, 1].forEach((s) => {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.14), ebonyMat);
      cheek.position.set(-0.10, 2.48, s * (totalW * 0.5 + 0.08));
      kbGroup.add(cheek);
    });

    // Crimson felt strip along back edge of the keys
    const felt = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, totalW), feltMat);
    felt.position.set(-0.405, 2.495, 0);
    kbGroup.add(felt);

    // 52 individual hinged white keys + 36 hinged black keys indexed by MIDI (21=A0 .. 108=C8)
    const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
    const whiteIdxToMidi = (idx) => {
      if (idx === 0) return 21;
      if (idx === 1) return 23;
      const oct = Math.floor((idx - 2) / 7) + 1;
      return 12 * (oct + 1) + WHITE_SEMITONES[(idx - 2) % 7];
    };
    const pianoKeys = new Map();
    const whiteKeyGeo = new THREE.BoxGeometry(0.60, 0.065, wPitch - 0.009);
    for (let i = 0; i < nWhite; i++) {
      const zc = zStart - (i + 0.5) * wPitch;
      const midi = whiteIdxToMidi(i);
      const pivot = new THREE.Group();
      pivot.position.set(-0.395, 2.462, zc);
      const wk = new THREE.Mesh(whiteKeyGeo, ivoryMat);
      wk.position.set(0.30, 0, 0);
      pivot.add(wk);
      kbGroup.add(pivot);
      pianoKeys.set(midi, {
        pivot,
        axis: 'z',
        pressAngle: -0.092,
        isBlack: false,
        strikeLocal: new THREE.Vector3(0.09, 2.528, zc),
        amount: 0
      });
    }

    // 36 black keys in exact 88-key pattern: A#0 + 7 octaves of (2 + 3)
    const blackKeyGeo = new THREE.BoxGeometry(0.37, 0.055, wPitch * 0.62);
    const hasBlackAfter = (i) => {
      if (i === 0) return true; // A#0
      if (i === 1 || i >= 51) return false; // B0, C8
      const posInOct = (i - 2) % 7; // 0=C,1=D,2=E,3=F,4=G,5=A,6=B
      return posInOct === 0 || posInOct === 1 || posInOct === 3 || posInOct === 4 || posInOct === 5;
    };
    for (let i = 0; i < nWhite - 1; i++) {
      if (!hasBlackAfter(i)) continue;
      const zc = zStart - (i + 1) * wPitch;
      const midi = whiteIdxToMidi(i) + 1;
      const pivot = new THREE.Group();
      pivot.position.set(-0.390, 2.515, zc);
      const bk = new THREE.Mesh(blackKeyGeo, ebonyMat);
      bk.position.set(0.185, 0, 0);
      pivot.add(bk);
      kbGroup.add(pivot);
      pianoKeys.set(midi, {
        pivot,
        axis: 'z',
        pressAngle: -0.098,
        isBlack: true,
        strikeLocal: new THREE.Vector3(-0.06, 2.578, zc),
        amount: 0
      });
    }

    // Subtle brass nameplate above center of fallboard
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.055, 0.44), detailPullBrassMat);
    emblem.position.set(-0.535, 2.66, 0);
    kbGroup.add(emblem);

    // Open 4-page Für Elise sheet music booklet resting on the music stand (CanvasTexture pages 1-2 & 3-4)
    const sheetStackMat = new THREE.MeshStandardMaterial({ color: 0xe6e0d0, roughness: 0.9 });
    const sheetLeftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const sheetRightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    // Stacked booklet backing (shifted +0.06' forward to completely clear the piano's built-in music ledge)
    const bookletBack = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.72, 1.12), sheetStackMat);
    bookletBack.position.set(-0.265, 3.24, 0);
    bookletBack.rotation.z = 0.08;
    kbGroup.add(bookletBack);
    // Left open page (+Z = player's left: Page 1 or Page 3) & Right open page (-Z = player's right: Page 2 or Page 4)
    const leftPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.70), sheetLeftMat);
    leftPageMesh.position.set(-0.246, 3.24, 0.275);
    leftPageMesh.rotation.set(0, Math.PI * 0.5, 0);
    leftPageMesh.rotateX(-0.08);
    kbGroup.add(leftPageMesh);
    const rightPageMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.53, 0.70), sheetRightMat);
    rightPageMesh.position.set(-0.246, 3.24, -0.275);
    rightPageMesh.rotation.set(0, Math.PI * 0.5, 0);
    rightPageMesh.rotateX(-0.08);
    kbGroup.add(rightPageMesh);

    // 3 polished hinged brass pedals (Soft=+Z/left, Sostenuto=0, Sustain=-Z/right)
    const pedalPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.96), detailPullBrassMat);
    pedalPlate.position.set(-0.53, 0.22, 0);
    kbGroup.add(pedalPlate);
    const pianoPedals = {};
    [
      ['soft', 0.28],
      ['sostenuto', 0.0],
      ['sustain', -0.28]
    ].forEach(([keyName, pz]) => {
      const pPivot = new THREE.Group();
      pPivot.position.set(-0.53, 0.18, pz);
      pPivot.rotation.z = -0.08;
      const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.038, 0.075), detailPullBrassMat);
      pedal.position.set(0.11, 0, 0);
      pPivot.add(pedal);
      kbGroup.add(pPivot);
      pianoPedals[keyName] = {
        pivot: pPivot,
        axis: 'z',
        restAngle: -0.08,
        pressDelta: -0.24,
        footLocal: new THREE.Vector3(-0.34, 0.20, pz),
        amount: 0
      };
    });

    kbGroup.traverse((o) => { if (o.isMesh) o.userData.furnitureRoot = itemGrp; });
    itemGrp.add(kbGroup);
    itemGrp.userData.pianoRig = {
      keys: pianoKeys,
      pedals: pianoPedals,
      sheetMusic: { leftMat: sheetLeftMat, rightMat: sheetRightMat },
      keyAxisLocal: new THREE.Vector3(0, 0, -1), // Bass -> Treble direction
      frontNormalLocal: new THREE.Vector3(1, 0, 0) // Player side (+X)
    };
    return;
  }
  if (displayName === 'Living TV Wall') {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(5.12, 2.92, 0.05), detailTvBezelMat);
    bezel.position.set(0, 4.415, -0.49);
    itemGrp.add(bezel);
    attachLiveTvScreen(itemGrp, 'Living Room TV', 4.84, 2.66, [0, 4.415, -0.44], 0, 1);
    [-2.42, -0.82, 0.82, 2.42].forEach((dx, idx) => {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.24, 0.03), detailWoodTrimMat);
      door.position.set(dx, 0.84, 0.685);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.28, 0.02), detailWoodDarkMat);
      seam.position.set(dx, 0.84, 0.678);
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.04), detailPullBrassMat);
      knob.position.set(dx + (idx % 2 === 0 ? 0.52 : -0.52), 1.10, 0.715);
      itemGrp.add(seam, door, knob);
    });
  } else if (displayName === 'Master FP TV') {
    attachLiveTvScreen(itemGrp, 'Master Bedroom TV', 3.92, 2.12, [0.115, 1.167, 0], Math.PI * 0.5, 0);
  } else if (displayName === 'Entry Wall Mirror') {
    const glass = createRealMirror(1.78, 2.26, 0xdbeaf6);
    glass.rotation.y = Math.PI * 0.5;
    glass.position.set(0.092, 1.335, 0);
    glass.userData.furnitureRoot = itemGrp;
    itemGrp.add(glass);
  } else if (displayName === 'Office FileCabinet') {
    [0.72, 1.76].forEach((dy) => {
      const drw = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.88, 0.03), detailWoodTrimMat);
      drw.position.set(0, dy, 0.845);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.045), detailPullBrassMat);
      pull.position.set(0, dy + 0.08, 0.87);
      itemGrp.add(drw, pull);
    });
  } else if (displayName === 'Bed2 Nightstand 1' || displayName === 'Bed2 Nightstand 2') {
    [0.58, 1.38].forEach((dy) => {
      const drw = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.66, 1.42), detailWoodTrimMat);
      drw.position.set(0.845, dy, 0);
      const pull = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.24), detailPullBrassMat);
      pull.position.set(0.87, dy + 0.04, 0);
      itemGrp.add(drw, pull);
    });
  } else if (displayName === 'Bed2 Dresser') {
    [-1.04, 1.04].forEach((dx) => {
      [0.55, 1.38, 2.21].forEach((dy) => {
        const drw = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.68, 0.03), detailWoodTrimMat);
        drw.position.set(dx, dy, 0.72);
        const pull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.045), detailPullBrassMat);
        pull.position.set(dx, dy + 0.05, 0.745);
        itemGrp.add(drw, pull);
      });
    });
  } else if (itemGrp.userData.sourceId === 'cat_rotating_fan') {
    const fanMetalMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.35, metalness: 0.72 });
    const fanBladeMat = new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.48, metalness: 0.08, side: THREE.DoubleSide });
    const fanLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff1d6,
      emissive: 0xffcf86,
      emissiveIntensity: 1.15,
      roughness: 0.2
    });

    const ceilingRoot = new THREE.Group();
    ceilingRoot.position.set(0, 96 / 12, 0); // flush at 8'-0" ceiling
    itemGrp.add(ceilingRoot);

    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.14, 16), fanMetalMat);
    canopy.position.set(0, -0.07, 0);
    const downrod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 12), fanMetalMat);
    downrod.position.set(0, -0.46, 0);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.24, 18), fanMetalMat);
    motor.position.set(0, -0.88, 0);
    const lightDome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), fanLightMat);
    lightDome.position.set(0, -0.98, 0);
    const fanPt = new THREE.PointLight(0xffd28a, 1.25, 22, 1.7);
    fanPt.position.set(0, -1.25, 0);
    fanPt.castShadow = false;
    ceilingRoot.add(canopy, downrod, motor, lightDome, fanPt);

    let fanOn = true;
    const toggleCatalogFanLight = () => {
      fanOn = !fanOn;
      fanPt.intensity = fanOn ? 1.25 : 0;
      fanLightMat.emissiveIntensity = fanOn ? 1.15 : 0;
      fanLightMat.color.setHex(fanOn ? 0xfff1d6 : 0xb8c0cc);
      showToast(`Ceiling Fan: ${fanOn ? 'ON' : 'OFF'}`);
    };

    // 5 horizontal spinning ceiling fan blades
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, -0.88, 0);
    for (let b = 0; b < 5; b++) {
      const arm = new THREE.Group();
      arm.rotation.y = (b * Math.PI * 2) / 5;
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.03, 0.34), fanMetalMat);
      bracket.position.set(0, 0, 0.40);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.55), fanBladeMat);
      blade.position.set(0, 0.01, 1.22);
      blade.rotation.z = 0.14;
      arm.add(bracket, blade);
      bladePivot.add(arm);
    }
    ceilingRoot.add(bladePivot);

    ceilingRoot.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleCatalogFanLight;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible || !fanOn) return;
        bladePivot.rotation.y -= dt * 5.2;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_ac_unit') {
    const acLedMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const acLouverMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.35 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.03), acLedMat);
    led.position.set(0.55, 39.2 / 12, 9.15 / 12);
    led.userData.furnitureRoot = itemGrp;
    itemGrp.add(led);

    // Oscillating front window-AC airflow louver
    const louverPivot = new THREE.Group();
    louverPivot.position.set(-0.22, 37.5 / 12, 9.05 / 12);
    const louver = new THREE.Mesh(new THREE.BoxGeometry(13.5 / 12, 0.14, 0.04), acLouverMat);
    louver.userData.furnitureRoot = itemGrp;
    louverPivot.add(louver);
    itemGrp.add(louverPivot);

    // Animated cool wind ribbons blowing into the room (+Z) from the window AC
    const windGroup = new THREE.Group();
    windGroup.position.set(-0.22, 37.5 / 12, 9.25 / 12);
    itemGrp.add(windGroup);
    const windStreams = [];
    const streamCount = 8;
    for (let i = 0; i < streamCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x7dd3fc : 0xbae6fd,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.90), mat);
      windGroup.add(ribbon);
      windStreams.push({
        mesh: ribbon,
        mat,
        baseX: ((i % 4) - 1.5) * 0.28,
        baseY: (i < 4 ? 0.10 : -0.10),
        offset: (i / streamCount),
        speed: 0.58 + (i % 3) * 0.10
      });
    }

    let acOn = true;
    const toggleAC = () => {
      acOn = !acOn;
      windGroup.visible = acOn;
      acLedMat.color.setHex(acOn ? 0x38bdf8 : 0x475569);
      showToast(`Window AC: ${acOn ? 'ON (Cooling)' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh && o.parent !== windGroup) {
        o.userData.onInteractiveClick = toggleAC;
        interactiveHitMeshes.push(o);
      }
    });

    animatedFixtures.push({
      update(dt, elapsed) {
        if (!itemGrp.parent || !itemGrp.visible || !acOn) return;
        louverPivot.rotation.x = -0.22 + Math.sin(elapsed * 1.4) * 0.22;
        for (let i = 0; i < windStreams.length; i++) {
          const s = windStreams[i];
          const t = (elapsed * s.speed + s.offset) % 1.0;
          const dist = 0.22 + t * 3.6;
          s.mesh.position.set(
            s.baseX * (1 + t * 0.6) + Math.sin(elapsed * 4.5 + i) * 0.06 * t,
            s.baseY - t * 0.42 + Math.sin(elapsed * 5.2 + i * 1.3) * 0.08,
            dist
          );
          s.mesh.scale.set(1 + t * 0.5, 1, 0.65 + t * 0.9);
          s.mat.opacity = Math.sin(t * Math.PI) * 0.68;
        }
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_blender') {
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), ledMat);
    led.position.set(0, 3.2 / 12, 4.1 / 12);
    const swirlMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.35, transparent: true, opacity: 0.85 });
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, 7.2 / 12, 0);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.06), detailPullBrassMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.38), detailPullBrassMat);
    const swirl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.42, 12), swirlMat);
    swirl.position.y = 0.24;
    swirl.visible = false;
    bladePivot.add(b1, b2, swirl);
    itemGrp.add(led, bladePivot);
    let running = false;
    const toggleBlender = () => {
      running = !running;
      ledMat.color.setHex(running ? 0x22c55e : 0x475569);
      swirl.visible = running;
      showToast(`Blender: ${running ? 'Blending!' : 'Stopped'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleBlender;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible || !running) return;
        bladePivot.rotation.y += dt * 24.0;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_floor_lamp' || itemGrp.userData.sourceId === 'cat_table_lamp') {
    const isFloor = itemGrp.userData.sourceId === 'cat_floor_lamp';
    const bulbY = isFloor ? 55 / 12 : 17 / 12;
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xfff5dc, emissive: 0xffd080, emissiveIntensity: 0, roughness: 0.3 });
    const glowBulb = new THREE.Mesh(new THREE.SphereGeometry(isFloor ? 0.24 : 0.16, 12, 10), glowMat);
    glowBulb.position.set(0, bulbY, 0);
    const lampPt = new THREE.PointLight(0xffd28a, 0, isFloor ? 20 : 14, 1.7);
    lampPt.position.set(0, bulbY - 0.1, 0);
    lampPt.castShadow = false;
    itemGrp.add(glowBulb, lampPt);
    let on = false;
    const toggleLamp = () => {
      on = !on;
      glowMat.emissiveIntensity = on ? 1.4 : 0;
      lampPt.intensity = on ? (isFloor ? 1.45 : 1.05) : 0;
      showToast(`${isFloor ? 'Floor' : 'Table'} Lamp: ${on ? 'ON' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleLamp;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_tv_stand_55') {
    const { cycleChannel } = attachLiveTvScreen(itemGrp, '55" Smart TV', 45 / 12, 24.5 / 12, [0, 17.5 / 12, 0.72 / 12], 0, 1);
    itemGrp.traverse((o) => {
      if (o.isMesh && !o.userData.onInteractiveClick) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = cycleChannel;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_toaster') {
    const toastMat = new THREE.MeshStandardMaterial({ color: 0xd9a05b, roughness: 0.8 });
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.09), toastMat);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.09), toastMat);
    t1.position.set(0, 8.2 / 12, -1.4 / 12);
    t2.position.set(0, 8.2 / 12, 1.4 / 12);
    const coilMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0 });
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.38), coilMat);
    coil.position.set(0, 7.9 / 12, 0);
    itemGrp.add(t1, t2, coil);
    let toasting = false;
    const toggleToaster = () => {
      toasting = !toasting;
      t1.position.y = (toasting ? 6.6 : 8.5) / 12;
      t2.position.y = (toasting ? 6.6 : 8.5) / 12;
      coilMat.opacity = toasting ? 0.85 : 0;
      toastMat.color.setHex(toasting ? 0xc28542 : 0x9e632b);
      showToast(`Toaster: ${toasting ? 'Toasting...' : 'Popped Up!'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleToaster;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_coffee_maker') {
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), ledMat);
    led.position.set(0.28, 10.5 / 12, 1.2 / 12);
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.45, depthWrite: false });
    const steam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.45, 8), steamMat);
    steam.position.set(0, 10.2 / 12, 3.2 / 12);
    steam.visible = false;
    itemGrp.add(led, steam);
    let brewing = false;
    const toggleCoffee = () => {
      brewing = !brewing;
      ledMat.color.setHex(brewing ? 0x22c55e : 0x475569);
      steam.visible = brewing;
      showToast(`Coffee Maker: ${brewing ? 'Brewing...' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleCoffee;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt, elapsed) {
        if (!itemGrp.parent || !itemGrp.visible || !brewing) return;
        steam.position.y = (10.2 + Math.sin(elapsed * 3.5) * 0.9) / 12;
        steamMat.opacity = 0.25 + 0.25 * Math.sin(elapsed * 3.5 + 1);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_microwave') {
    const winMat = new THREE.MeshStandardMaterial({ color: 0x1e242e, emissive: 0xfbbf24, emissiveIntensity: 0, roughness: 0.2 });
    const win = new THREE.Mesh(new THREE.BoxGeometry(13.2 / 12, 8.8 / 12, 0.04), winMat);
    win.position.set(-2.5 / 12, 6.0 / 12, 7.9 / 12);
    itemGrp.add(win);
    let running = false;
    const toggleMicro = () => {
      running = !running;
      winMat.emissiveIntensity = running ? 0.95 : 0;
      showToast(`Microwave: ${running ? 'Heating...' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleMicro;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_standing_fan') {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide });
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 48 / 12, 0);
    itemGrp.add(headPivot);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 8, 22), metalMat);
    headPivot.add(ring);
    const hub = new THREE.Group();
    headPivot.add(hub);
    for (let b = 0; b < 4; b++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.03), bladeMat);
      const ang = (b * Math.PI) / 2;
      bl.position.set(Math.cos(ang) * 0.30, Math.sin(ang) * 0.30, 0.02);
      bl.rotation.z = ang + Math.PI * 0.5;
      hub.add(bl);
    }
    let fanOn = true;
    const toggleFan = () => {
      fanOn = !fanOn;
      showToast(`Standing Fan: ${fanOn ? 'ON' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleFan;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt, elapsed) {
        if (!itemGrp.parent || !itemGrp.visible || !fanOn) return;
        hub.rotation.z -= dt * 16.0;
        headPivot.rotation.y = Math.sin(elapsed * 0.85) * 0.65;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_electric_fireplace') {
    const flameGrp = new THREE.Group();
    flameGrp.position.set(0, 14 / 12, 8.2 / 12);
    flameGrp.visible = false;
    itemGrp.add(flameGrp);
    const fOrange = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 });
    const fGold = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.88 });
    const flames = [];
    for (let i = 0; i < 6; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 6), i % 2 === 0 ? fOrange : fGold);
      cone.position.set(-0.75 + i * 0.30, 0.16, 0);
      flameGrp.add(cone);
      flames.push(cone);
    }
    const fpLight = new THREE.PointLight(0xff8c32, 0, 18, 1.7);
    fpLight.position.set(0, 18 / 12, 14 / 12);
    itemGrp.add(fpLight);
    let fireOn = false;
    const toggleFire = () => {
      fireOn = !fireOn;
      flameGrp.visible = fireOn;
      fpLight.intensity = fireOn ? 1.55 : 0;
      showToast(`Electric Fireplace: ${fireOn ? 'ON (Cozy)' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleFire;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt, elapsed) {
        if (!itemGrp.parent || !itemGrp.visible || !fireOn) return;
        flames.forEach((f, idx) => {
          f.scale.y = 0.78 + Math.sin(elapsed * 14 + idx * 1.9) * 0.28;
        });
        fpLight.intensity = 1.40 + Math.sin(elapsed * 11) * 0.22;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_smart_speaker') {
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(2.8 / 12, 0.025, 8, 20), ringMat);
    ledRing.rotation.x = Math.PI * 0.5;
    ledRing.position.set(0, 7.6 / 12, 0);
    itemGrp.add(ledRing);
    let playing = false;
    const toggleSpeaker = () => {
      playing = !playing;
      if (!playing) ringMat.color.setHex(0x334155);
      showToast(`Smart Speaker: ${playing ? 'Playing Music' : 'Paused'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleSpeaker;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt, elapsed) {
        if (!itemGrp.parent || !itemGrp.visible || !playing) return;
        ringMat.color.setHSL((elapsed * 0.25) % 1, 0.85, 0.60);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_air_purifier') {
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 18), ledMat);
    ledRing.rotation.x = Math.PI * 0.5;
    ledRing.position.set(0, 26.2 / 12, 0);
    itemGrp.add(ledRing);
    let on = true;
    const togglePurifier = () => {
      on = !on;
      ledMat.color.setHex(on ? 0x22c55e : 0x475569);
      showToast(`Air Purifier: ${on ? 'ON (Clean Air)' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = togglePurifier;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_mini_fridge') {
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.35, metalness: 0.65 });
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 0 });
    const piv = new THREE.Group();
    piv.position.set(-9.5 / 12, 0, 10.1 / 12);
    const door = new THREE.Mesh(new THREE.BoxGeometry(19 / 12, 30 / 12, 0.08), doorMat);
    door.position.set(9.5 / 12, 16 / 12, 0);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(16 / 12, 26 / 12, 0.05), glowMat);
    inner.position.set(0, 16 / 12, 9.7 / 12);
    piv.add(door);
    itemGrp.add(inner, piv);
    const st = { open: false, cur: 0, target: 0 };
    const toggleMini = () => {
      st.open = !st.open;
      st.target = st.open ? -1.45 : 0;
      glowMat.emissiveIntensity = st.open ? 0.85 : 0;
      showToast(`Mini Fridge: ${st.open ? 'Open' : 'Closed'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleMini;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible) return;
        st.cur += (st.target - st.cur) * (1 - Math.exp(-10 * dt));
        piv.rotation.y = st.cur;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_wall_mirror') {
    const mir = createRealMirror(22 / 12, 62 / 12, 0xdbeaf6);
    mir.position.set(0, 34 / 12, 1.15 / 12);
    mir.userData.furnitureRoot = itemGrp;
    itemGrp.add(mir);
  } else if (itemGrp.userData.sourceId === 'cat_upright_piano') {
    // 88-key hinged keyboard + hinged brass pedals on catalog Upright Piano (faces +Z)
    const WHITE_SEMITONES = [0, 2, 4, 5, 7, 9, 11];
    const whiteIdxToMidi = (idx) => {
      if (idx === 0) return 21;
      if (idx === 1) return 23;
      const oct = Math.floor((idx - 2) / 7) + 1;
      return 12 * (oct + 1) + WHITE_SEMITONES[(idx - 2) % 7];
    };
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.22 });
    const ebonyMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.18 });
    const kbGrp = new THREE.Group();
    const totalW = 4.33;
    const nWhite = 52;
    const wPitch = totalW / nWhite;
    const xStart = -totalW * 0.5;
    const wGeo = new THREE.BoxGeometry(wPitch - 0.009, 0.06, 0.56);
    const bGeo = new THREE.BoxGeometry(wPitch * 0.62, 0.055, 0.34);
    const pianoKeys = new Map();
    for (let i = 0; i < nWhite; i++) {
      const xc = xStart + (i + 0.5) * wPitch;
      const midi = whiteIdxToMidi(i);
      const pivot = new THREE.Group();
      pivot.position.set(xc, 2.45, 0.44);
      const wk = new THREE.Mesh(wGeo, ivoryMat);
      wk.position.set(0, 0, 0.28);
      pivot.add(wk);
      kbGrp.add(pivot);
      pianoKeys.set(midi, {
        pivot,
        axis: 'x',
        pressAngle: 0.092,
        isBlack: false,
        strikeLocal: new THREE.Vector3(xc, 2.485, 0.88),
        amount: 0
      });
      if (i < nWhite - 1) {
        const posInOct = (i - 2) % 7;
        const hasB = i === 0 || (i >= 2 && (posInOct === 0 || posInOct === 1 || posInOct === 3 || posInOct === 4 || posInOct === 5));
        if (hasB) {
          const bxc = xStart + (i + 1) * wPitch;
          const bpiv = new THREE.Group();
          bpiv.position.set(bxc, 2.50, 0.43);
          const bk = new THREE.Mesh(bGeo, ebonyMat);
          bk.position.set(0, 0, 0.17);
          bpiv.add(bk);
          kbGrp.add(bpiv);
          pianoKeys.set(midi + 1, {
            pivot: bpiv,
            axis: 'x',
            pressAngle: 0.098,
            isBlack: true,
            strikeLocal: new THREE.Vector3(bxc, 2.535, 0.72),
            amount: 0
          });
        }
      }
    }
    const pianoPedals = {};
    [
      ['soft', -0.28],
      ['sostenuto', 0.0],
      ['sustain', 0.28]
    ].forEach(([keyName, px]) => {
      const pPivot = new THREE.Group();
      pPivot.position.set(px, 0.18, 0.46);
      pPivot.rotation.x = 0.08;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.038, 0.24), detailPullBrassMat);
      ped.position.set(0, 0, 0.12);
      pPivot.add(ped);
      kbGrp.add(pPivot);
      pianoPedals[keyName] = {
        pivot: pPivot,
        axis: 'x',
        restAngle: 0.08,
        pressDelta: 0.24,
        footLocal: new THREE.Vector3(px, 0.20, 0.66),
        amount: 0
      };
    });
    kbGrp.traverse((o) => { if (o.isMesh) o.userData.furnitureRoot = itemGrp; });
    itemGrp.add(kbGrp);
    itemGrp.userData.pianoRig = {
      keys: pianoKeys,
      pedals: pianoPedals,
      keyAxisLocal: new THREE.Vector3(1, 0, 0),
      frontNormalLocal: new THREE.Vector3(0, 0, 1)
    };
  } else if (itemGrp.userData.sourceId === 'cat_washer_dryer') {
    const drumMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.3, metalness: 0.6 });
    const glassRingMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.45, roughness: 0.1 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
    const drumPivot = new THREE.Group();
    drumPivot.position.set(0, 18 / 12, 13.6 / 12);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 10, 22), drumMat);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.58, 20), glassRingMat);
    const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.10, 0.04), detailPullBrassMat);
    paddle.position.z = -0.02;
    drumPivot.add(rim, glass, paddle);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), ledMat);
    led.position.set(0.65, 32 / 12, 13.6 / 12);
    itemGrp.add(drumPivot, led);
    let running = false;
    const toggleWasher = () => {
      running = !running;
      ledMat.color.setHex(running ? 0x22c55e : 0x475569);
      showToast(`Washer / Dryer: ${running ? 'Spinning Cycle' : 'Stopped'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleWasher;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible || !running) return;
        drumPivot.rotation.z -= dt * 7.5;
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_dishwasher') {
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.04), ledMat);
    led.position.set(0.55, 31.5 / 12, 12.2 / 12);
    itemGrp.add(led);
    let running = false;
    const toggleDW = () => {
      running = !running;
      ledMat.color.setHex(running ? 0x38bdf8 : 0x475569);
      showToast(`Dishwasher: ${running ? 'Washing Cycle' : 'OFF'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleDW;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_treadmill') {
    const scrMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x22c55e, emissiveIntensity: 0 });
    const scr = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.05), scrMat);
    scr.position.set(0, 44 / 12, -26 / 12);
    scr.rotation.x = -0.35;
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const stripes = [];
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.02, 0.14), stripeMat);
      st.position.set(0, 6.2 / 12, -18 / 12 + i * 1.1);
      itemGrp.add(st);
      stripes.push(st);
    }
    itemGrp.add(scr);
    let running = false;
    const toggleTread = () => {
      running = !running;
      scrMat.emissiveIntensity = running ? 0.9 : 0;
      showToast(`Treadmill: ${running ? 'Running (6.0 mph)' : 'Stopped'}`);
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleTread;
        interactiveHitMeshes.push(o);
      }
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible || !running) return;
        stripes.forEach((st) => {
          st.position.z += dt * 4.5;
          if (st.position.z > 2.2) st.position.z -= 4.4;
        });
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_car') {
    // 4 realistic wheels with alloy rims, tinted windshield, headlights & taillights (O toggles lights!)
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.12, metalness: 0.65 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff3c4, emissiveIntensity: 0, roughness: 0.15 });
    const tailMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 0, roughness: 0.25 });

    const carExtra = new THREE.Group();
    const wheelGroups = [];
    [[-2.95, -4.4], [2.95, -4.4], [-2.95, 4.4], [2.95, 4.4]].forEach(([wx, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, 1.12, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.72, 18), tireMat);
      tire.rotation.z = Math.PI * 0.5;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.76, 14), rimMat);
      rim.rotation.z = Math.PI * 0.5;
      wg.add(tire, rim);
      carExtra.add(wg);
      wheelGroups.push(wg);
    });
    itemGrp.userData.carWheels = wheelGroups;
    // Front & rear windshields + side glass
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.55, 0.12), glassMat);
    fGlass.position.set(0, 3.65, 2.55);
    fGlass.rotation.x = -0.38;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.50, 0.12), glassMat);
    rGlass.position.set(0, 3.65, -3.15);
    rGlass.rotation.x = 0.42;
    const sGlass = new THREE.Mesh(new THREE.BoxGeometry(5.55, 1.32, 4.6), glassMat);
    sGlass.position.set(0, 3.68, -0.30);
    carExtra.add(fGlass, rGlass, sGlass);

    // Headlights (+Z front) & Taillights (-Z rear)
    [-2.05, 2.05].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.14), headMat);
      hl.position.set(lx, 2.15, 7.48);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.40, 0.14), tailMat);
      tl.position.set(lx, 2.25, -7.48);
      carExtra.add(hl, tl);
    });
    const headBeam = new THREE.PointLight(0xfff1c4, 0, 26, 1.6);
    headBeam.position.set(0, 2.3, 9.2);
    carExtra.add(headBeam);
    itemGrp.add(carExtra);

    let lightsOn = false;
    const toggleCarLights = () => {
      lightsOn = !lightsOn;
      headMat.emissiveIntensity = lightsOn ? 1.8 : 0;
      tailMat.emissiveIntensity = lightsOn ? 1.5 : 0;
      headBeam.intensity = lightsOn ? 2.2 : 0;
      showToast(`${itemGrp.userData.name || 'Car'} Headlights: ${lightsOn ? 'ON' : 'OFF'}`);
    };
    itemGrp.userData.toggleCarLights = toggleCarLights;
    const onCarInteract = () => {
      if (mode === 'walk' && (walkStyle === 'third' || walkStyle === 'first')) {
        if (avatar.drivingCar === itemGrp) {
          toggleCarLights();
        } else {
          enterDrivingCar(itemGrp);
        }
      } else {
        toggleCarLights();
      }
    };
    itemGrp.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = onCarInteract;
        interactiveHitMeshes.push(o);
      }
    });
  } else if (itemGrp.userData.sourceId === 'cat_garage_room') {
    // Interactive overhead segmented garage door on the +Z front opening (press O or click to roll up/down!)
    const b = itemGrp.userData.localBounds || { minX: -10, maxX: 10, minZ: -10, maxZ: 10 };
    const doorW = Math.max(6.0, (b.maxX - b.minX) - 2.6);
    const doorH = 6.9;
    const frontZ = b.maxZ - 0.25;
    const gDoorMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
    const gWinMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.15, metalness: 0.4 });
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0, frontZ);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.18), gDoorMat);
    panel.position.set(0, doorH * 0.5, 0);
    doorGroup.add(panel);
    // 4 top carriage windows + horizontal panel grooves
    for (let w = 0; w < 4; w++) {
      const wx = -doorW * 0.36 + (w / 3) * doorW * 0.72;
      const win = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.16, 0.85, 0.22), gWinMat);
      win.position.set(wx, doorH - 0.95, 0);
      doorGroup.add(win);
    }
    itemGrp.add(doorGroup);

    const gState = { open: false, cur: 0, target: 0 };
    const toggleGarageDoor = () => {
      gState.open = !gState.open;
      gState.target = gState.open ? 1 : 0;
      showToast(`Garage Door: ${gState.open ? 'Opening' : 'Closing'}`);
    };
    doorGroup.traverse((o) => {
      if (o.isMesh) {
        o.userData.furnitureRoot = itemGrp;
        o.userData.onInteractiveClick = toggleGarageDoor;
        interactiveHitMeshes.push(o);
      }
    });
    // Solid collision when garage door is closed (tracks live position, rotation & scale for player and car)
    doorObstacles.push({
      label: 'Garage Door',
      isSliding: true,
      get cx() { return itemGrp.position.x + Math.sin(itemGrp.rotation.y) * frontZ * (itemGrp.scale.z || 1); },
      get cz() { return itemGrp.position.z + Math.cos(itemGrp.rotation.y) * frontZ * (itemGrp.scale.z || 1); },
      get ox() { return itemGrp.position.x; },
      get oz() { return itemGrp.position.z; },
      get angle() { return itemGrp.rotation.y; },
      get box() {
        const cx = this.cx, cz = this.cz;
        return [cx - doorW * 0.5, cx + doorW * 0.5, cz - 0.3, cz + 0.3];
      },
      getPanels: () => {
        if (!itemGrp.parent || !itemGrp.visible || gState.cur > 0.65) return [];
        const sx = itemGrp.scale.x || 1;
        const sz = itemGrp.scale.z || 1;
        return [[-doorW * 0.5 * sx, doorW * 0.5 * sx, (frontZ - 0.18) * sz, (frontZ + 0.18) * sz]];
      },
      isClosed: () => Boolean(itemGrp.parent && itemGrp.visible && gState.cur <= 0.65),
      toggle: toggleGarageDoor
    });
    animatedFixtures.push({
      update(dt) {
        if (!itemGrp.parent || !itemGrp.visible) return;
        gState.cur += (gState.target - gState.cur) * (1 - Math.exp(-5.5 * dt));
        // Roll up into ceiling smoothly
        doorGroup.position.y = gState.cur * (doorH - 0.35);
        doorGroup.rotation.x = -gState.cur * (Math.PI * 0.48);
        doorGroup.position.z = frontZ - gState.cur * 3.2;
      }
    });
  }
}

function buildFurnitureItem(def, instanceId, displayName, isClone = false, sourceId = null) {
  const itemGrp = new THREE.Group();
  itemGrp.name = instanceId;
  itemGrp.position.set(def.origin[0], def.origin[1], def.origin[2]);
  // Filter out placeholder meshes on Kitchen Range Cooktop (4 white squares) & Living Upright Piano (15 fake keys + flat keybed)
  let itemMeshes = def.meshes;
  if (displayName === 'Kitchen Range Cooktop') {
    itemMeshes = def.meshes.filter((m) => !(m.color && m.color[0] > 170 && m.color[1] > 170 && m.color[2] > 170));
  } else if (displayName === 'Living Upright Piano') {
    itemMeshes = def.meshes
      .filter((m) => !(m.color && m.color[0] > 230 && m.color[1] > 230 && m.color[2] > 230))
      .map((m) => {
        if (!m.positions || m.positions.length % 108 !== 0) return m;
        const keptPos = [];
        const keptNorm = [];
        for (let off = 0; off < m.positions.length; off += 108) {
          let minY = Infinity, maxY = -Infinity;
          for (let k = off + 1; k < off + 108; k += 3) {
            if (m.positions[k] < minY) minY = m.positions[k];
            if (m.positions[k] > maxY) maxY = m.positions[k];
          }
          // Skip the 15 fake evenly-spaced key boxes sitting at y=[2.483, 2.542]
          if (minY >= 2.45 && maxY <= 2.58) continue;
          for (let k = off; k < off + 108; k++) {
            keptPos.push(m.positions[k]);
            if (m.normals) keptNorm.push(m.normals[k]);
          }
        }
        return { ...m, positions: keptPos, normals: m.normals ? keptNorm : m.normals };
      });
  }
  itemGrp.userData = {
    furnitureId: instanceId,
    sourceId: sourceId || def.id,
    name: displayName,
    defaultOrigin: [def.origin[0], def.origin[1], def.origin[2]],
    localBounds: computeLocalBounds(itemMeshes),
    localSubBoxes: computeLocalSubBoxes(itemMeshes),
    isClone,
    userHidden: false
  };
  itemMeshes.forEach((m) => addMeshAndEdges(itemGrp, m, itemGrp));
  attachFurnitureDetails(displayName, itemGrp);
  furnitureRootGroup.add(itemGrp);
  furnitureMap.set(instanceId, itemGrp);
  return itemGrp;
}

const WALL_BOXES = Array.isArray(window.MODEL_DATA.wallBoxes) ? window.MODEL_DATA.wallBoxes : [];
const WALL_EPS = 0.015;   // ~0.18" tolerance for flush contact
const WALL_SNAP = 0.28;   // ~3.36" magnetic wall snap

function getItemHalfExtents(itemGrp, rotY) {
  const b = itemGrp.userData.localBounds || { minX: -0.5, maxX: 0.5, minZ: -0.5, maxZ: 0.5 };
  const cx0 = (b.minX + b.maxX) * 0.5;
  const cz0 = (b.minZ + b.maxZ) * 0.5;
  const hw0 = (b.maxX - b.minX) * 0.5;
  const hd0 = (b.maxZ - b.minZ) * 0.5;
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return {
    cx: c * cx0 + s * cz0,
    cz: -s * cx0 + c * cz0,
    hw: Math.abs(c) * hw0 + Math.abs(s) * hd0,
    hd: Math.abs(s) * hw0 + Math.abs(c) * hd0
  };
}

function isCountertopItem(itemGrp) {
  if (!itemGrp) return false;
  const tmpl = furnitureTemplateMap.get(itemGrp.userData.sourceId);
  return Boolean((tmpl && tmpl.countertop) || (itemGrp.userData.defaultOrigin && itemGrp.userData.defaultOrigin[1] >= 2.0));
}

function getActiveObstacles(itemY, ignoreCounters = false) {
  if (ignoreCounters) {
    return WALL_BOXES.filter((wb) => wb.length < 5 || wb[4] > 4.2);
  }
  return WALL_BOXES.filter((wb) => wb.length < 5 || wb[4] > itemY + 0.05);
}

function overlapsAnyObstacle(x, z, ext, obstacles) {
  const ax1 = x + ext.cx - ext.hw;
  const ax2 = x + ext.cx + ext.hw;
  const az1 = z + ext.cz - ext.hd;
  const az2 = z + ext.cz + ext.hd;
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    if (ax1 < b[1] - WALL_EPS && ax2 > b[0] + WALL_EPS && az1 < b[3] - WALL_EPS && az2 > b[2] + WALL_EPS) {
      return true;
    }
  }
  return false;
}

function pushOutOfObstaclesMTV(x, z, ext, obstacles) {
  let curX = x;
  let curZ = z;
  let pushed = false;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      const ax1 = curX + ext.cx - ext.hw;
      const ax2 = curX + ext.cx + ext.hw;
      const az1 = curZ + ext.cz - ext.hd;
      const az2 = curZ + ext.cz + ext.hd;
      if (ax1 < b[1] - WALL_EPS && ax2 > b[0] + WALL_EPS && az1 < b[3] - WALL_EPS && az2 > b[2] + WALL_EPS) {
        const pushLeft  = ax2 - b[0];
        const pushRight = b[1] - ax1;
        const pushFront = az2 - b[2];
        const pushBack  = b[3] - az1;
        const minPush = Math.min(pushLeft, pushRight, pushFront, pushBack);
        if (minPush === pushLeft)       curX = b[0] - ext.hw - ext.cx;
        else if (minPush === pushRight) curX = b[1] + ext.hw - ext.cx;
        else if (minPush === pushFront) curZ = b[2] - ext.hd - ext.cz;
        else                            curZ = b[3] + ext.hd - ext.cz;
        pushed = true;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return { x: curX, z: curZ, pushed };
}

function resolveWallMove(itemGrp, targetX, targetZ, snapToWall = true, rotY = itemGrp.rotation.y, ignoreCounters = false) {
  const obstacles = getActiveObstacles(itemGrp.position.y, ignoreCounters);
  if (obstacles.length === 0) return { x: targetX, z: targetZ, hitWall: false, snapped: false };

  const ext = getItemHalfExtents(itemGrp, rotY);
  const startClean = pushOutOfObstaclesMTV(itemGrp.position.x, itemGrp.position.z, ext, obstacles);
  let curX = startClean.x;
  let curZ = startClean.z;
  const dist = Math.hypot(targetX - curX, targetZ - curZ);
  const steps = Math.max(1, Math.ceil(dist / 0.12));
  const dx = (targetX - curX) / steps;
  const dz = (targetZ - curZ) / steps;
  let hitWall = startClean.pushed;

  for (let s = 0; s < steps; s++) {
    // 1. Resolve X axis (only block against obstacles we entered along X)
    const prevAx1 = curX + ext.cx - ext.hw;
    const prevAx2 = curX + ext.cx + ext.hw;
    let nx = curX + dx;
    let ax1 = nx + ext.cx - ext.hw;
    let ax2 = nx + ext.cx + ext.hw;
    const az1 = curZ + ext.cz - ext.hd;
    const az2 = curZ + ext.cz + ext.hd;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (ax1 < b[1] - WALL_EPS && ax2 > b[0] + WALL_EPS && az1 < b[3] - WALL_EPS && az2 > b[2] + WALL_EPS) {
        if (dx > 0 && prevAx2 <= b[0] + WALL_EPS) {
          nx = b[0] - ext.hw - ext.cx;
          hitWall = true;
        } else if (dx < 0 && prevAx1 >= b[1] - WALL_EPS) {
          nx = b[1] + ext.hw - ext.cx;
          hitWall = true;
        } else {
          // Already sharing X range with a horizontal wall — keep X or resolve MTV only if still overlapping
          continue;
        }
        ax1 = nx + ext.cx - ext.hw;
        ax2 = nx + ext.cx + ext.hw;
      }
    }
    curX = nx;

    // 2. Resolve Z axis (only block against obstacles we entered along Z)
    const prevAz1 = curZ + ext.cz - ext.hd;
    const prevAz2 = curZ + ext.cz + ext.hd;
    let nz = curZ + dz;
    const bx1 = curX + ext.cx - ext.hw;
    const bx2 = curX + ext.cx + ext.hw;
    let bz1 = nz + ext.cz - ext.hd;
    let bz2 = nz + ext.cz + ext.hd;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (bx1 < b[1] - WALL_EPS && bx2 > b[0] + WALL_EPS && bz1 < b[3] - WALL_EPS && bz2 > b[2] + WALL_EPS) {
        if (dz > 0 && prevAz2 <= b[2] + WALL_EPS) {
          nz = b[2] - ext.hd - ext.cz;
          hitWall = true;
        } else if (dz < 0 && prevAz1 >= b[3] - WALL_EPS) {
          nz = b[3] + ext.hd - ext.cz;
          hitWall = true;
        } else {
          continue;
        }
        bz1 = nz + ext.cz - ext.hd;
        bz2 = nz + ext.cz + ext.hd;
      }
    }
    curZ = nz;
  }

  // Final safety pass in case an X move slid into a wall corner without Z clearance
  const endClean = pushOutOfObstaclesMTV(curX, curZ, ext, obstacles);
  curX = endClean.x;
  curZ = endClean.z;
  if (endClean.pushed) hitWall = true;

  // 3. Magnetic Wall Snap when within WALL_SNAP of a wall face
  let snapped = false;
  if (snapToWall) {
    let bestSnapX = null;
    let bestDistX = WALL_SNAP;
    const ax1 = curX + ext.cx - ext.hw;
    const ax2 = curX + ext.cx + ext.hw;
    const az1 = curZ + ext.cz - ext.hd;
    const az2 = curZ + ext.cz + ext.hd;

    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (az1 < b[3] - 0.05 && az2 > b[2] + 0.05) {
        const dLeft = Math.abs(ax2 - b[0]);
        if (dLeft < bestDistX) { bestDistX = dLeft; bestSnapX = b[0] - ext.hw - ext.cx; }
        const dRight = Math.abs(ax1 - b[1]);
        if (dRight < bestDistX) { bestDistX = dRight; bestSnapX = b[1] + ext.hw - ext.cx; }
      }
    }
    if (bestSnapX !== null && !overlapsAnyObstacle(bestSnapX, curZ, ext, obstacles)) {
      curX = bestSnapX;
      snapped = true;
    }

    let bestSnapZ = null;
    let bestDistZ = WALL_SNAP;
    const cx1 = curX + ext.cx - ext.hw;
    const cx2 = curX + ext.cx + ext.hw;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (cx1 < b[1] - 0.05 && cx2 > b[0] + 0.05) {
        const dFront = Math.abs(az2 - b[2]);
        if (dFront < bestDistZ) { bestDistZ = dFront; bestSnapZ = b[2] - ext.hd - ext.cz; }
        const dBack = Math.abs(az1 - b[3]);
        if (dBack < bestDistZ) { bestDistZ = dBack; bestSnapZ = b[3] + ext.hd - ext.cz; }
      }
    }
    if (bestSnapZ !== null && !overlapsAnyObstacle(curX, bestSnapZ, ext, obstacles)) {
      curZ = bestSnapZ;
      snapped = true;
    }
  }

  return { x: curX, z: curZ, hitWall, snapped };
}

function findNearestFreeSpot(itemGrp, rotY, ignoreCounters = isCountertopItem(itemGrp)) {
  const obstacles = getActiveObstacles(itemGrp.position.y, ignoreCounters);
  const ext = getItemHalfExtents(itemGrp, rotY);
  const ox = itemGrp.position.x;
  const oz = itemGrp.position.z;
  if (!overlapsAnyObstacle(ox, oz, ext, obstacles)) return { x: ox, z: oz };
  for (let r = 0.15; r <= 2.5; r += 0.15) {
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const tx = ox + Math.cos(ang) * r;
      const tz = oz + Math.sin(ang) * r;
      if (!overlapsAnyObstacle(tx, tz, ext, obstacles)) {
        return { x: tx, z: tz };
      }
    }
  }
  return { x: ox, z: oz };
}

if (hasPerItemFurniture) {
  window.MODEL_DATA.furnitureItems.forEach((def) => {
    furnitureTemplateMap.set(def.id, def);
    buildFurnitureItem(def, def.id, def.name, false, def.id);
  });
}

// Built-in Procedural Catalog for "+ Add Item" (Search + Drag & Drop onto Counters/Floor)
function makeBoxPositions(x1, y1, z1, x2, y2, z2) {
  const p = [];
  function quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    p.push(ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz);
  }
  quad(x1, y1, z2, x2, y1, z2, x2, y2, z2, x1, y2, z2); // +Z
  quad(x2, y1, z1, x1, y1, z1, x1, y2, z1, x2, y2, z1); // -Z
  quad(x1, y2, z1, x1, y2, z2, x2, y2, z2, x2, y2, z1); // +Y
  quad(x1, y1, z2, x1, y1, z1, x2, y1, z1, x2, y1, z2); // -Y
  quad(x2, y1, z2, x2, y1, z1, x2, y2, z1, x2, y2, z2); // +X
  quad(x1, y1, z1, x1, y1, z2, x1, y2, z2, x1, y2, z1); // -X
  return p;
}

function buildCatalogDef(id, name, category, tags, sizeLabel, countertop, parts) {
  const byColor = new Map();
  parts.forEach(([x1In, y1In, z1In, x2In, y2In, z2In, rgb]) => {
    const key = rgb.join(',');
    if (!byColor.has(key)) byColor.set(key, { color: rgb, opacity: 1.0, positions: [] });
    const pos = makeBoxPositions(
      x1In / 12, y1In / 12, z1In / 12,
      x2In / 12, y2In / 12, z2In / 12
    );
    byColor.get(key).positions.push(...pos);
  });
  const def = {
    id: 'cat_' + id,
    catalogId: id,
    name,
    category,
    tags,
    sizeLabel,
    countertop,
    origin: [0, 0, 0],
    meshes: Array.from(byColor.values())
  };
  furnitureTemplateMap.set(def.id, def);
  return def;
}

const C_STEEL = [188, 194, 202];
const C_DARK  = [44, 48, 54];
const C_WALNUT = [112, 80, 54];
const C_OAK   = [182, 148, 108];
const C_SOFA  = [130, 138, 148];
const C_SAGE  = [122, 146, 134];
const C_TAN   = [178, 164, 146];
const C_WHITE = [244, 244, 240];
const C_RED   = [192, 74, 68];
const C_POT   = [214, 198, 178];
const C_LEAF  = [76, 136, 84];

const CATALOG_ITEMS = [
  buildCatalogDef('instant_pot', 'Instant Pot', 'Appliances', 'instapot instant pot pressure cooker slow cooker', '13" × 13"', true, [
    [-6.0, 0.0, -6.0, 6.0, 9.5, 6.0, C_STEEL],
    [-5.6, 9.5, -5.6, 5.6, 11.2, 5.6, C_DARK],
    [-2.0, 11.2, -2.5, 2.0, 12.6, 2.5, C_DARK],
    [-3.2, 2.5, 5.9, 3.2, 7.2, 6.4, C_DARK],
    [-7.0, 6.0, -1.5, -6.0, 7.5, 1.5, C_DARK],
    [6.0, 6.0, -1.5, 7.0, 7.5, 1.5, C_DARK]
  ]),
  buildCatalogDef('coffee_maker', 'Coffee Maker', 'Appliances', 'espresso keurig coffee machine brewer', '10" × 13"', true, [
    [-5.0, 0.0, -6.0, 5.0, 13.5, 1.0, C_DARK],
    [-4.8, 1.0, 1.0, 4.8, 13.5, 6.0, C_STEEL],
    [-3.0, 1.0, 1.5, 3.0, 7.5, 5.5, C_DARK],
    [-4.2, 11.5, -5.0, 4.2, 13.8, 1.0, C_STEEL]
  ]),
  buildCatalogDef('microwave', 'Microwave', 'Appliances', 'microwave oven reheat kitchen', '21" × 15"', true, [
    [-10.5, 0.0, -7.5, 10.5, 12.0, 7.5, C_STEEL],
    [-9.5, 1.2, 7.3, 4.5, 10.8, 7.8, C_DARK],
    [5.5, 1.5, 7.3, 9.5, 10.5, 7.8, C_DARK]
  ]),
  buildCatalogDef('air_fryer', 'Air Fryer', 'Appliances', 'air fryer ninja kitchen', '12" × 13"', true, [
    [-5.8, 0.0, -6.2, 5.8, 12.8, 6.2, C_DARK],
    [-4.8, 1.2, 6.0, 4.8, 6.2, 6.6, C_STEEL],
    [-2.0, 2.5, 6.6, 2.0, 5.0, 7.4, C_STEEL]
  ]),
  buildCatalogDef('stand_mixer', 'Stand Mixer', 'Appliances', 'kitchenaid stand mixer baking', '10" × 14"', true, [
    [-4.5, 0.0, -6.5, 4.5, 2.0, 6.5, C_RED],
    [-3.2, 2.0, -6.2, 3.2, 10.0, -1.5, C_RED],
    [-3.5, 9.0, -6.5, 3.5, 13.8, 4.5, C_RED],
    [-3.8, 2.0, -1.0, 3.8, 8.2, 5.8, C_STEEL]
  ]),
  buildCatalogDef('toaster', 'Toaster', 'Appliances', 'toaster bread breakfast', '11" × 8"', true, [
    [-5.5, 0.0, -4.0, 5.5, 7.8, 4.0, C_STEEL],
    [-4.2, 7.6, -2.2, 4.2, 8.0, -0.6, C_DARK],
    [-4.2, 7.6, 0.6, 4.2, 8.0, 2.2, C_DARK]
  ]),
  buildCatalogDef('blender', 'Blender', 'Appliances', 'blender vitamix smoothie', '8" × 8"', true, [
    [-4.0, 0.0, -4.0, 4.0, 6.0, 4.0, C_DARK],
    [-3.2, 6.0, -3.2, 3.2, 14.8, 3.2, C_STEEL],
    [-3.4, 14.8, -3.4, 3.4, 16.0, 3.4, C_DARK]
  ]),
  buildCatalogDef('accent_chair', 'Accent Chair', 'Seating', 'armchair sofa living chair', '30" × 30"', false, [
    [-13.0, 0.0, -13.0, 13.0, 4.0, 13.0, C_WALNUT],
    [-15.0, 4.0, -15.0, 15.0, 17.0, 15.0, C_SAGE],
    [-15.0, 17.0, -15.0, 15.0, 33.0, -7.5, C_SAGE],
    [-15.0, 17.0, -7.5, -9.0, 25.0, 15.0, C_SAGE],
    [9.0, 17.0, -7.5, 15.0, 25.0, 15.0, C_SAGE]
  ]),
  buildCatalogDef('loveseat', '2-Seat Loveseat', 'Seating', 'loveseat couch sofa 2 seat', '58" × 32"', false, [
    [-27.0, 0.0, -14.0, 27.0, 4.0, 14.0, C_WALNUT],
    [-29.0, 4.0, -16.0, 29.0, 17.0, 16.0, C_SOFA],
    [-29.0, 17.0, -16.0, 29.0, 33.0, -8.0, C_SOFA],
    [-29.0, 17.0, -8.0, -23.0, 25.0, 16.0, C_SOFA],
    [23.0, 17.0, -8.0, 29.0, 25.0, 16.0, C_SOFA]
  ]),
  buildCatalogDef('sofa_3seat', '3-Seat Sofa', 'Seating', 'sofa couch living 3 seat', '84" × 34"', false, [
    [-40.0, 0.0, -15.0, 40.0, 4.0, 15.0, C_WALNUT],
    [-42.0, 4.0, -17.0, 42.0, 17.0, 17.0, C_SOFA],
    [-42.0, 17.0, -17.0, 42.0, 33.0, -9.0, C_SOFA],
    [-42.0, 17.0, -9.0, -35.0, 25.0, 17.0, C_SOFA],
    [35.0, 17.0, -9.0, 42.0, 25.0, 17.0, C_SOFA]
  ]),
  buildCatalogDef('dining_chair', 'Dining Chair', 'Seating', 'chair dining seat', '18" × 18"', false, [
    [-9.0, 0.0, -9.0, -7.2, 16.5, -7.2, C_WALNUT],
    [7.2, 0.0, -9.0, 9.0, 16.5, -7.2, C_WALNUT],
    [-9.0, 0.0, 7.2, -7.2, 16.5, 9.0, C_WALNUT],
    [7.2, 0.0, 7.2, 9.0, 16.5, 9.0, C_WALNUT],
    [-9.0, 16.5, -9.0, 9.0, 18.5, 9.0, C_TAN],
    [-9.0, 18.5, -9.0, 9.0, 34.0, -6.5, C_TAN]
  ]),
  buildCatalogDef('bar_stool', 'Bar Stool', 'Seating', 'bar stool island seat', '15" × 15"', false, [
    [-6.5, 0.0, -6.5, -5.0, 24.0, -5.0, C_DARK],
    [5.0, 0.0, -6.5, 6.5, 24.0, -5.0, C_DARK],
    [-6.5, 0.0, 5.0, -5.0, 24.0, 6.5, C_DARK],
    [5.0, 0.0, 5.0, 6.5, 24.0, 6.5, C_DARK],
    [-7.5, 24.0, -7.5, 7.5, 26.0, 7.5, C_OAK]
  ]),
  buildCatalogDef('ottoman', 'Ottoman / Pouf', 'Seating', 'ottoman pouf footrest bench', '24" × 24"', false, [
    [-10.5, 0.0, -10.5, 10.5, 3.5, 10.5, C_WALNUT],
    [-12.0, 3.5, -12.0, 12.0, 17.0, 12.0, C_TAN]
  ]),
  buildCatalogDef('coffee_table', 'Coffee Table', 'Tables', 'coffee table living', '48" × 26"', false, [
    [-24.0, 15.5, -13.0, 24.0, 17.0, 13.0, C_WALNUT],
    [-21.5, 0.0, -10.5, -19.5, 15.5, -8.5, C_DARK],
    [19.5, 0.0, -10.5, 21.5, 15.5, -8.5, C_DARK],
    [-21.5, 0.0, 8.5, -19.5, 15.5, 10.5, C_DARK],
    [19.5, 0.0, 8.5, 21.5, 15.5, 10.5, C_DARK]
  ]),
  buildCatalogDef('side_table', 'Side Table', 'Tables', 'end table nightstand side table', '20" × 20"', false, [
    [-10.0, 20.5, -10.0, 10.0, 22.0, 10.0, C_OAK],
    [-8.5, 0.0, -8.5, -6.8, 20.5, -6.8, C_DARK],
    [6.8, 0.0, -8.5, 8.5, 20.5, -6.8, C_DARK],
    [-8.5, 0.0, 6.8, -6.8, 20.5, 8.5, C_DARK],
    [6.8, 0.0, 6.8, 8.5, 20.5, 8.5, C_DARK]
  ]),
  buildCatalogDef('computer_desk', 'Computer Desk', 'Tables', 'desk office study table', '50" × 26"', false, [
    [-25.0, 28.0, -13.0, 25.0, 30.0, 13.0, C_OAK],
    [-23.0, 0.0, -11.0, -20.5, 28.0, -8.5, C_DARK],
    [20.5, 0.0, -11.0, 23.0, 28.0, -8.5, C_DARK],
    [-23.0, 0.0, 8.5, -20.5, 28.0, 11.0, C_DARK],
    [20.5, 0.0, 8.5, 23.0, 28.0, 11.0, C_DARK]
  ]),
  buildCatalogDef('bookshelf', 'Bookshelf', 'Tables', 'bookshelf bookcase shelf storage', '36" × 12"', false, [
    [-18.0, 0.0, -6.0, -16.5, 72.0, 6.0, C_OAK],
    [16.5, 0.0, -6.0, 18.0, 72.0, 6.0, C_OAK],
    [-18.0, 0.0, -6.0, 18.0, 72.0, -5.0, C_OAK],
    [-16.5, 2.0, -5.0, 16.5, 3.5, 6.0, C_OAK],
    [-16.5, 18.0, -5.0, 16.5, 19.5, 6.0, C_OAK],
    [-16.5, 35.0, -5.0, 16.5, 36.5, 6.0, C_OAK],
    [-16.5, 52.0, -5.0, 16.5, 53.5, 6.0, C_OAK],
    [-16.5, 70.5, -5.0, 16.5, 72.0, 6.0, C_OAK]
  ]),
  buildCatalogDef('potted_plant', 'Potted Plant', 'Decor', 'plant tree ficus pot indoor', '14" × 14"', true, [
    [-5.5, 0.0, -5.5, 5.5, 12.0, 5.5, C_POT],
    [-1.5, 12.0, -1.5, 1.5, 22.0, 1.5, C_WALNUT],
    [-7.0, 18.0, -7.0, 7.0, 30.0, 7.0, C_LEAF],
    [-5.0, 28.0, -5.0, 5.0, 36.0, 5.0, C_LEAF]
  ]),
  buildCatalogDef('floor_lamp', 'Floor Lamp', 'Decor', 'lamp light standing', '14" × 14"', false, [
    [-5.5, 0.0, -5.5, 5.5, 1.5, 5.5, C_DARK],
    [-1.0, 1.5, -1.0, 1.0, 50.0, 1.0, C_DARK],
    [-7.0, 48.0, -7.0, 7.0, 62.0, 7.0, C_WHITE]
  ]),
  buildCatalogDef('tv_stand_55', '55" Smart TV', 'Decor', 'tv television screen', '48" × 6"', true, [
    [-8.0, 0.0, -4.5, 8.0, 1.0, 4.5, C_DARK],
    [-2.0, 1.0, -1.0, 2.0, 5.0, 1.0, C_DARK],
    [-24.0, 4.0, -1.5, 24.0, 31.0, 0.5, C_DARK]
  ]),
  buildCatalogDef('queen_bed', 'Queen Bed', 'Bedroom', 'queen bed mattress bedroom sleep', '60" × 80"', false, [
    [-30.5, 0.0, -40.5, -27.5, 6.0, -37.5, C_WALNUT],
    [27.5, 0.0, -40.5, 30.5, 6.0, -37.5, C_WALNUT],
    [-30.5, 0.0, 37.5, -27.5, 6.0, 40.5, C_WALNUT],
    [27.5, 0.0, 37.5, 30.5, 6.0, 40.5, C_WALNUT],
    [-31.0, 6.0, -41.0, 31.0, 12.0, 41.0, C_WALNUT],
    [-31.0, 6.0, -41.0, 31.0, 46.0, -37.5, C_WALNUT],
    [-30.0, 12.0, -37.5, 30.0, 21.0, 39.5, C_WHITE],
    [-30.5, 13.0, -12.0, 30.5, 22.4, 40.0, C_SAGE],
    [-25.0, 21.0, -35.5, -3.0, 25.5, -19.5, C_WHITE],
    [3.0, 21.0, -35.5, 25.0, 25.5, -19.5, C_WHITE]
  ]),
  buildCatalogDef('king_bed', 'King Bed', 'Bedroom', 'king bed master mattress bedroom sleep', '76" × 80"', false, [
    [-38.5, 0.0, -40.5, -35.5, 6.0, -37.5, C_WALNUT],
    [35.5, 0.0, -40.5, 38.5, 6.0, -37.5, C_WALNUT],
    [-38.5, 0.0, 37.5, -35.5, 6.0, 40.5, C_WALNUT],
    [35.5, 0.0, 37.5, 38.5, 6.0, 40.5, C_WALNUT],
    [-39.0, 6.0, -41.0, 39.0, 12.0, 41.0, C_WALNUT],
    [-39.0, 6.0, -41.0, 39.0, 48.0, -37.5, C_WALNUT],
    [-38.0, 12.0, -37.5, 38.0, 21.0, 39.5, C_WHITE],
    [-38.5, 13.0, -12.0, 38.5, 22.4, 40.0, C_SOFA],
    [-38.5, 21.5, 24.0, 38.5, 23.0, 38.5, C_TAN],
    [-33.0, 21.0, -35.5, -13.0, 25.5, -19.5, C_WHITE],
    [-10.0, 21.0, -35.5, 10.0, 25.5, -19.5, C_WHITE],
    [13.0, 21.0, -35.5, 33.0, 25.5, -19.5, C_WHITE]
  ]),
  buildCatalogDef('rotating_fan', 'Rotating Ceiling Fan', 'Appliances', 'ceiling fan rotating light air cooling overhead', '48" × 48"', false, [
    [-3.0, 94.0, -3.0, 3.0, 96.0, 3.0, C_DARK]
  ]),
  buildCatalogDef('ac_unit', 'Window AC Unit', 'Appliances', 'window ac air conditioner wind cooling hvac', '24" × 18"', false, [
    [-12.0, 28.0, -9.0, 12.0, 42.0, 9.0, C_WHITE],
    [-17.5, 28.5, -1.0, -12.0, 41.5, 1.0, C_DARK],
    [12.0, 28.5, -1.0, 17.5, 41.5, 1.0, C_DARK],
    [-10.5, 34.5, 8.7, 4.5, 40.5, 9.1, C_DARK],
    [5.5, 34.5, 8.7, 10.5, 40.5, 9.1, C_STEEL],
    [-10.5, 29.0, -9.2, 10.5, 41.0, -8.8, C_DARK]
  ]),
  buildCatalogDef('standing_fan', 'Standing Fan', 'Appliances', 'pedestal standing fan oscillating cooling air', '16" × 16"', false, [
    [-7.5, 0.0, -7.5, 7.5, 2.0, 7.5, C_DARK],
    [-1.2, 2.0, -1.2, 1.2, 46.0, 1.2, C_STEEL]
  ]),
  buildCatalogDef('air_purifier', 'Air Purifier', 'Appliances', 'hepa air purifier filter clean tower', '11" × 11"', false, [
    [-5.5, 0.0, -5.5, 5.5, 26.0, 5.5, C_WHITE],
    [-4.8, 25.5, -4.8, 4.8, 26.5, 4.8, C_DARK]
  ]),
  buildCatalogDef('mini_fridge', 'Mini Fridge', 'Appliances', 'mini fridge beverage cooler dorm bar', '20" × 20"', false, [
    [-10.0, 0.0, -10.0, 10.0, 32.0, 10.0, C_DARK]
  ]),
  buildCatalogDef('table_lamp', 'Table Lamp', 'Decor', 'bedside desk table lamp light warm', '10" × 10"', true, [
    [-3.2, 0.0, -3.2, 3.2, 1.5, 3.2, C_WALNUT],
    [-1.0, 1.5, -1.0, 1.0, 13.0, 1.0, C_STEEL],
    [-5.0, 12.0, -5.0, 5.0, 20.5, 5.0, C_WHITE]
  ]),
  buildCatalogDef('electric_fireplace', 'Electric Fireplace', 'Decor', 'fireplace heater mantel cozy flames living', '46" × 16"', false, [
    [-23.0, 0.0, -8.0, 23.0, 36.0, 8.0, C_WALNUT],
    [-24.5, 36.0, -9.0, 24.5, 38.5, 9.0, C_WALNUT],
    [-14.0, 6.0, 7.5, 14.0, 24.0, 8.2, C_DARK]
  ]),
  buildCatalogDef('smart_speaker', 'Smart Speaker', 'Decor', 'alexa homepod smart speaker music audio', '6" × 6"', true, [
    [-3.2, 0.0, -3.2, 3.2, 7.5, 3.2, C_DARK]
  ]),
  buildCatalogDef('wall_mirror', 'Full-Length Mirror', 'Decor', 'standing mirror full length reflection bedroom', '24" × 66"', false, [
    [-12.0, 0.0, -1.0, 12.0, 66.0, 1.0, C_WALNUT]
  ]),
  buildCatalogDef('area_rug', 'Area Rug', 'Decor', 'rug carpet floor woven living bedroom', '96" × 60"', false, [
    [-48.0, 0.0, -30.0, 48.0, 0.5, 30.0, C_TAN]
  ]),
  buildCatalogDef('bean_bag', 'Bean Bag Chair', 'Seating', 'bean bag chair lounge seat cozy', '34" × 34"', false, [
    [-17.0, 0.0, -17.0, 17.0, 16.0, 17.0, C_SAGE],
    [-14.0, 16.0, -14.0, 14.0, 24.0, -2.0, C_SAGE]
  ]),
  buildCatalogDef('dining_table', 'Dining Table', 'Tables', 'dining kitchen wood table 6 seat', '60" × 36"', false, [
    [-30.0, 28.0, -18.0, 30.0, 30.0, 18.0, C_WALNUT],
    [-27.5, 0.0, -15.5, -25.0, 28.0, -13.0, C_WALNUT],
    [25.0, 0.0, -15.5, 27.5, 28.0, -13.0, C_WALNUT],
    [-27.5, 0.0, 13.0, -25.0, 28.0, 15.5, C_WALNUT],
    [25.0, 0.0, 13.0, 27.5, 28.0, 15.5, C_WALNUT]
  ]),
  buildCatalogDef('dresser_6', '6-Drawer Dresser', 'Bedroom', 'dresser chest drawers bedroom storage', '54" × 18"', false, [
    [-27.0, 0.0, -9.0, 27.0, 34.0, 9.0, C_WALNUT],
    [-28.0, 34.0, -9.6, 28.0, 35.5, 9.6, C_OAK]
  ]),
  buildCatalogDef('nightstand', 'Nightstand', 'Bedroom', 'nightstand bedside table drawer bedroom', '20" × 16"', false, [
    [-10.0, 0.0, -8.0, 10.0, 22.0, 8.0, C_WALNUT],
    [-10.6, 22.0, -8.5, 10.6, 23.2, 8.5, C_OAK]
  ]),
  buildCatalogDef('upright_piano', 'Upright Piano', 'Decor', 'upright piano 88 key music instrument living', '60" × 26"', false, [
    [-30.0, 0.0, -13.0, 30.0, 48.0, 1.0, C_DARK],
    [-30.0, 25.0, 1.0, 30.0, 28.5, 12.0, C_DARK],
    [-29.0, 0.0, 5.0, -26.0, 25.0, 11.0, C_DARK],
    [26.0, 0.0, 5.0, 29.0, 25.0, 11.0, C_DARK]
  ]),
  buildCatalogDef('sectional_sofa', 'L-Shaped Sectional', 'Seating', 'sectional l sofa couch living corner', '96" × 72"', false, [
    [-48.0, 0.0, -16.0, 48.0, 17.0, 16.0, C_SOFA],
    [-48.0, 17.0, -16.0, 48.0, 33.0, -8.0, C_SOFA],
    [-48.0, 0.0, 16.0, -16.0, 17.0, 56.0, C_SOFA],
    [-48.0, 17.0, 16.0, -40.0, 33.0, 56.0, C_SOFA]
  ]),
  buildCatalogDef('recliner_chair', 'Recliner Chair', 'Seating', 'recliner armchair lounge living seat', '36" × 38"', false, [
    [-18.0, 0.0, -18.0, 18.0, 17.5, 18.0, C_TAN],
    [-18.0, 17.5, -18.0, 18.0, 39.0, -8.0, C_TAN],
    [-18.0, 17.5, -8.0, -11.5, 26.0, 18.0, C_TAN],
    [11.5, 17.5, -8.0, 18.0, 26.0, 18.0, C_TAN]
  ]),
  buildCatalogDef('office_chair', 'Office Desk Chair', 'Seating', 'office swivel desk chair study work', '24" × 24"', false, [
    [-11.0, 0.0, -11.0, 11.0, 2.5, 11.0, C_DARK],
    [-2.0, 2.5, -2.0, 2.0, 16.5, 2.0, C_STEEL],
    [-11.0, 16.5, -11.0, 11.0, 19.5, 11.0, C_DARK],
    [-11.0, 19.5, -11.0, 11.0, 38.0, -8.0, C_DARK]
  ]),
  buildCatalogDef('tv_console', 'TV Media Console', 'Tables', 'tv console media stand cabinet living', '64" × 18"', false, [
    [-32.0, 4.0, -9.0, 32.0, 22.0, 9.0, C_WALNUT],
    [-33.0, 22.0, -9.5, 33.0, 23.5, 9.5, C_OAK],
    [-29.0, 0.0, -7.0, -27.0, 4.0, -5.0, C_DARK],
    [27.0, 0.0, -7.0, 29.0, 4.0, -5.0, C_DARK],
    [-29.0, 0.0, 5.0, -27.0, 4.0, 7.0, C_DARK],
    [27.0, 0.0, 5.0, 29.0, 4.0, 7.0, C_DARK]
  ]),
  buildCatalogDef('kitchen_island', 'Kitchen Island Cart', 'Tables', 'kitchen island cart butcher block counter', '48" × 26"', false, [
    [-23.0, 0.0, -12.0, 23.0, 34.0, 12.0, C_WHITE],
    [-24.5, 34.0, -13.5, 24.5, 36.0, 13.5, C_OAK]
  ]),
  buildCatalogDef('washer_dryer', 'Washer / Dryer', 'Appliances', 'washer dryer laundry machine appliance', '27" × 27"', false, [
    [-13.5, 0.0, -13.5, 13.5, 38.0, 13.5, C_WHITE],
    [-13.5, 33.5, 12.8, 13.5, 38.0, 13.7, C_STEEL]
  ]),
  buildCatalogDef('dishwasher', 'Dishwasher', 'Appliances', 'dishwasher kitchen appliance stainless', '24" × 24"', false, [
    [-12.0, 0.0, -12.0, 12.0, 34.0, 12.0, C_STEEL],
    [-10.5, 29.5, 11.8, 10.5, 33.0, 12.3, C_DARK]
  ]),
  buildCatalogDef('treadmill', 'Treadmill', 'Decor', 'treadmill exercise gym fitness running', '30" × 68"', false, [
    [-15.0, 0.0, -34.0, 15.0, 6.0, 34.0, C_DARK],
    [-15.0, 6.0, -34.0, -12.5, 48.0, -30.0, C_DARK],
    [12.5, 6.0, -34.0, 15.0, 48.0, -30.0, C_DARK],
    [-15.0, 42.0, -34.0, 15.0, 49.0, -25.0, C_STEEL]
  ]),
  buildCatalogDef('bunk_bed', 'Bunk Bed', 'Bedroom', 'bunk bed kids twin bedroom sleep', '42" × 78"', false, [
    [-21.0, 0.0, -39.0, -18.5, 66.0, -36.5, C_OAK],
    [18.5, 0.0, -39.0, 21.0, 66.0, -36.5, C_OAK],
    [-21.0, 0.0, 36.5, -18.5, 66.0, 39.0, C_OAK],
    [18.5, 0.0, 36.5, 21.0, 66.0, 39.0, C_OAK],
    [-20.0, 10.0, -38.0, 20.0, 18.0, 38.0, C_WHITE],
    [-20.0, 46.0, -38.0, 20.0, 54.0, 38.0, C_WHITE],
    [-20.0, 12.0, -10.0, 20.0, 19.0, 38.0, C_SAGE],
    [-20.0, 48.0, -10.0, 20.0, 55.0, 38.0, C_SOFA]
  ]),
  buildCatalogDef('wardrobe', 'Wardrobe / Armoire', 'Bedroom', 'wardrobe armoire closet cabinet bedroom storage', '40" × 22"', false, [
    [-20.0, 0.0, -11.0, 20.0, 76.0, 11.0, C_WALNUT],
    [-20.8, 76.0, -11.6, 20.8, 78.0, 11.6, C_OAK]
  ]),
  buildCatalogDef('shoe_rack', 'Shoe Rack', 'Decor', 'shoe rack entryway organizer bench', '34" × 12"', false, [
    [-17.0, 0.0, -6.0, -15.5, 22.0, 6.0, C_WALNUT],
    [15.5, 0.0, -6.0, 17.0, 22.0, 6.0, C_WALNUT],
    [-16.0, 4.0, -5.5, 16.0, 5.2, 5.5, C_OAK],
    [-16.0, 12.5, -5.5, 16.0, 13.7, 5.5, C_OAK],
    [-16.0, 20.5, -6.0, 16.0, 22.0, 6.0, C_OAK]
  ]),
  buildCatalogDef('driveway', 'Driveway', 'Exterior', 'driveway asphalt concrete pavers road parking exterior', "16' × 28'", false, [
    [-96.0, 0.0, -168.0, 96.0, 0.65, 168.0, [86, 92, 100]]
  ]),
  buildCatalogDef('car', 'Car (Sedan)', 'Exterior', 'car sedan vehicle auto park garage driveway', "15' × 6'", false, [
    [-36.0, 12.0, -90.0, 36.0, 34.0, 90.0, [58, 86, 128]],
    [-32.0, 34.0, -44.0, 32.0, 54.0, 34.0, [58, 86, 128]],
    [-35.0, 10.0, 86.0, 35.0, 20.0, 92.0, C_DARK],
    [-35.0, 10.0, -92.0, 35.0, 20.0, -86.0, C_DARK]
  ]),
  buildCatalogDef('garage_room', 'Garage Room', 'Exterior', 'garage room 2 car parking structure overhead door exterior', "20' × 20'", false, [
    [-120.0, 0.0, -120.0, 120.0, 0.65, 120.0, [168, 172, 178]],
    [-120.0, 0.0, -120.0, -114.0, 96.0, 120.0, [224, 226, 230]],
    [114.0, 0.0, -120.0, 120.0, 96.0, 120.0, [224, 226, 230]],
    [-114.0, 0.0, -120.0, 114.0, 96.0, -114.0, [224, 226, 230]],
    [-114.0, 82.0, 114.0, 114.0, 96.0, 120.0, [224, 226, 230]],
    [-114.0, 0.0, 114.0, -98.0, 82.0, 120.0, [224, 226, 230]],
    [98.0, 0.0, 114.0, 114.0, 82.0, 120.0, [224, 226, 230]],
    [-124.0, 96.0, -124.0, 124.0, 102.0, 124.0, [74, 82, 92]]
  ])
];

const INTERACTIVE_CATALOG_IDS = new Set([
  'coffee_maker', 'microwave', 'toaster', 'blender',
  'floor_lamp', 'tv_stand_55', 'rotating_fan', 'ac_unit',
  'standing_fan', 'air_purifier', 'mini_fridge',
  'table_lamp', 'electric_fireplace', 'smart_speaker',
  'washer_dryer', 'dishwasher', 'treadmill',
  'car', 'garage_room', 'upright_piano'
]);

const SWATCH_WOOD = [
  { name: 'Walnut', rgb: [112, 80, 54] },
  { name: 'Natural Oak', rgb: [182, 148, 108] },
  { name: 'White', rgb: [242, 242, 238] },
  { name: 'Espresso', rgb: [62, 46, 36] },
  { name: 'Matte Black', rgb: [44, 48, 54] }
];
const SWATCH_FABRIC = [
  { name: 'Warm Gray', rgb: [130, 138, 148] },
  { name: 'Sage Green', rgb: [122, 146, 134] },
  { name: 'Warm Beige', rgb: [188, 174, 154] },
  { name: 'Navy Blue', rgb: [58, 82, 118] },
  { name: 'Terracotta', rgb: [176, 104, 78] },
  { name: 'Charcoal', rgb: [68, 74, 84] }
];
const CUSTOMIZABLE_CATALOG_SPECS = {
  area_rug: {
    unit: 'ft', baseW: 8, baseD: 5,
    dims: [
      { key: 'w', label: 'Length (ft)', min: 3, max: 14, step: 1, val: 8 },
      { key: 'd', label: 'Width (ft)',  min: 2, max: 12, step: 1, val: 5 }
    ],
    swatches: SWATCH_FABRIC
  },
  dining_table: {
    unit: 'in', baseW: 60, baseD: 36,
    dims: [
      { key: 'w', label: 'Length (in)', min: 42, max: 96, step: 6, val: 60 },
      { key: 'd', label: 'Width (in)',  min: 30, max: 48, step: 2, val: 36 }
    ],
    swatches: SWATCH_WOOD
  },
  coffee_table: {
    unit: 'in', baseW: 48, baseD: 26,
    dims: [
      { key: 'w', label: 'Length (in)', min: 32, max: 66, step: 2, val: 48 },
      { key: 'd', label: 'Width (in)',  min: 18, max: 36, step: 2, val: 26 }
    ],
    swatches: SWATCH_WOOD
  },
  computer_desk: {
    unit: 'in', baseW: 50, baseD: 26,
    dims: [
      { key: 'w', label: 'Width (in)', min: 36, max: 72, step: 2, val: 50 },
      { key: 'd', label: 'Depth (in)', min: 20, max: 34, step: 2, val: 26 }
    ],
    swatches: SWATCH_WOOD
  },
  bookshelf: {
    unit: 'in', baseW: 36, baseH: 72,
    dims: [
      { key: 'w', label: 'Width (in)',  min: 24, max: 60, step: 4, val: 36 },
      { key: 'h', label: 'Height (in)', min: 42, max: 84, step: 6, val: 72 }
    ],
    swatches: SWATCH_WOOD
  },
  tv_console: {
    unit: 'in', baseW: 64, baseD: 18,
    dims: [
      { key: 'w', label: 'Width (in)', min: 44, max: 84, step: 4, val: 64 }
    ],
    swatches: SWATCH_WOOD
  },
  kitchen_island: {
    unit: 'in', baseW: 48, baseD: 26,
    dims: [
      { key: 'w', label: 'Width (in)', min: 36, max: 72, step: 4, val: 48 },
      { key: 'd', label: 'Depth (in)', min: 22, max: 36, step: 2, val: 26 }
    ],
    swatches: SWATCH_WOOD
  },
  sofa_3seat:      { swatches: SWATCH_FABRIC },
  loveseat:        { swatches: SWATCH_FABRIC },
  sectional_sofa:  { swatches: SWATCH_FABRIC },
  tv_stand_55: {
    unit: 'in', baseW: 48, baseH: 31,
    dims: [{ key: 'w', label: 'Screen Width (in)', min: 36, max: 76, step: 4, val: 48 }]
  },
  electric_fireplace: {
    unit: 'in', baseW: 46,
    dims: [{ key: 'w', label: 'Mantel Width (in)', min: 36, max: 66, step: 2, val: 46 }],
    swatches: SWATCH_WOOD
  },
  dresser_6: {
    unit: 'in', baseW: 54,
    dims: [{ key: 'w', label: 'Width (in)', min: 42, max: 72, step: 4, val: 54 }],
    swatches: SWATCH_WOOD
  },
  wardrobe: {
    unit: 'in', baseW: 40,
    dims: [{ key: 'w', label: 'Width (in)', min: 32, max: 60, step: 4, val: 40 }],
    swatches: SWATCH_WOOD
  },
  wall_mirror: {
    unit: 'in', baseW: 24,
    dims: [{ key: 'w', label: 'Width (in)', min: 18, max: 36, step: 2, val: 24 }],
    swatches: SWATCH_WOOD
  },
  driveway: {
    unit: 'ft', baseW: 16, baseD: 28,
    dims: [
      { key: 'w', label: 'Width (ft)',  min: 10, max: 32, step: 2, val: 16 },
      { key: 'd', label: 'Length (ft)', min: 14, max: 52, step: 2, val: 28 }
    ],
    swatches: [
      { name: 'Asphalt', rgb: [82, 88, 96] },
      { name: 'Concrete', rgb: [182, 184, 182] },
      { name: 'Warm Pavers', rgb: [164, 140, 120] },
      { name: 'Dark Slate', rgb: [56, 62, 70] }
    ]
  },
  car: {
    carModelInput: true,
    swatches: [
      { name: 'Midnight Blue', rgb: [58, 86, 128] },
      { name: 'Silver', rgb: [186, 192, 200] },
      { name: 'Pearl White', rgb: [240, 242, 245] },
      { name: 'Crimson Red', rgb: [178, 46, 48] },
      { name: 'Charcoal', rgb: [56, 62, 72] },
      { name: 'Forest Green', rgb: [48, 92, 68] }
    ]
  },
  garage_room: {
    unit: 'ft', baseW: 20, baseD: 20,
    dims: [
      { key: 'w', label: 'Width (ft)', min: 12, max: 28, step: 2, val: 20 },
      { key: 'd', label: 'Depth (ft)', min: 18, max: 26, step: 2, val: 20 }
    ],
    swatches: [
      { name: 'Light Siding', rgb: [224, 226, 230] },
      { name: 'Warm Cream', rgb: [236, 230, 218] },
      { name: 'Proposed Blue-Gray', rgb: [200, 214, 226] },
      { name: 'Charcoal', rgb: [108, 114, 122] }
    ]
  }
};

// Selection Highlight Box
const selBox = new THREE.BoxHelper(new THREE.Object3D(), 0x38bdf8);
selBox.material.depthTest = true;
selBox.visible = false;
scene.add(selBox);

let selectedItem = null;
let lastWallStatus = '';
const undoStack = [];

function updateUndoButtons() {
  const disabled = undoStack.length === 0;
  document.getElementById('btn-undo').disabled = disabled;
  document.getElementById('insp-undo').disabled = disabled;
}

function fmtFtIn(feet) {
  const sign = feet < 0 ? '-' : '';
  const absIn = Math.round(Math.abs(feet) * 12);
  const ft = Math.floor(absIn / 12);
  const inch = absIn % 12;
  return `${sign}${ft}'-${inch}"`;
}

function updateInspector() {
  if (!selectedItem || !selectedItem.visible) {
    inspectorEl.classList.remove('visible');
    selBox.visible = false;
    return;
  }
  inspectorEl.classList.add('visible');
  const label = selectedItem.userData.name + (selectedItem.userData.isClone ? ' (Copy)' : '');
  inspNameEl.textContent = label;
  const deg = Math.round(THREE.MathUtils.radToDeg(selectedItem.rotation.y) % 360);
  const degNorm = ((deg % 360) + 360) % 360;
  const elevIn = Math.round((selectedItem.position.y - selectedItem.userData.defaultOrigin[1]) * 12);
  // Display architectural X, plan Y (-threeZ), elevation, rotation
  inspMetaEl.textContent =
    `X: ${fmtFtIn(selectedItem.position.x)} · Y: ${fmtFtIn(-selectedItem.position.z)} · Elev: ${elevIn >= 0 ? '+' : ''}${elevIn}" · ${degNorm}°${lastWallStatus}`;

  if (layerGroups['Home_Furniture'].visible) {
    selBox.setFromObject(selectedItem);
    selBox.visible = true;
  } else {
    selBox.visible = false;
  }
}

function selectFurniture(itemGrp) {
  selectedItem = itemGrp && itemGrp.visible ? itemGrp : null;
  if (selectedItem) {
    selBox.setFromObject(selectedItem);
    selBox.visible = layerGroups['Home_Furniture'].visible;
  } else {
    selBox.visible = false;
  }
  updateInspector();
}

function selectFurnitureById(id) {
  const item = furnitureMap.get(id) || null;
  selectFurniture(item);
  return Boolean(selectedItem);
}

// Layout Serialization / Persistence (Features 1 & 2)
function serializeLayout() {
  const items = {};
  const clones = [];
  const isStackedNow = mfInitialized && (mfState.viewMode === 'build' || mfState.viewMode === 'full');
  furnitureMap.forEach((grp, id) => {
    let saveY = grp.position.y;
    if (grp.userData.isFloorCustomItem) {
      if (isStackedNow) {
        saveY = grp.userData._baseLocalY !== undefined
          ? grp.userData._baseLocalY
          : (grp.position.y - (grp.userData.floorNum || 0) * FLOOR_HEIGHT);
      } else {
        grp.userData._baseLocalY = grp.position.y;
        saveY = grp.position.y;
      }
    }
    const entry = {
      x: Number(grp.position.x.toFixed(4)),
      y: Number(saveY.toFixed(4)),
      z: Number(grp.position.z.toFixed(4)),
      ry: Number(grp.rotation.y.toFixed(5)),
      sx: Number(grp.scale.x.toFixed(3)),
      sy: Number(grp.scale.y.toFixed(3)),
      sz: Number(grp.scale.z.toFixed(3)),
      visible: !grp.userData.userHidden
    };
    if (grp.userData.isClone) {
      const cloneEntry = {
        id,
        sourceId: grp.userData.sourceId,
        name: grp.userData.name,
        ...entry
      };
      if (grp.userData.isFloorCustomItem) {
        cloneEntry.isFloorCustomItem = true;
        cloneEntry.floorNum = grp.userData.floorNum;
        cloneEntry.baseLocalY = Number(saveY.toFixed(4));
      }
      clones.push(cloneEntry);
    } else {
      items[id] = entry;
    }
  });
  return {
    format: 'home3d-layout-v1',
    savedAt: new Date().toISOString(),
    tags: {
      existing: document.getElementById('tag-existing').checked,
      proposed: document.getElementById('tag-proposed').checked,
      furniture: document.getElementById('tag-furniture').checked
    },
    display: {
      labels: document.getElementById('opt-labels').checked,
      dimensions: document.getElementById('opt-dimensions').checked,
      edges: document.getElementById('opt-edges').checked,
      shadows: document.getElementById('opt-shadows').checked,
      sunDeg: Number(document.getElementById('sun-slider').value)
    },
    items,
    clones,
    multiFloor: mfInitialized ? serializeMultiFloorState() : (pendingMultiFloorRestore || null)
  };
}

function autosaveLayout() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializeLayout()));
  } catch (_) {}
}

function pushUndoSnapshot() {
  undoStack.push(serializeLayout());
  if (undoStack.length > 40) undoStack.shift();
  updateUndoButtons();
}

function removeCloneGroup(grp) {
  grp.traverse((child) => {
    if (child.isLineSegments) {
      const idx = allEdgeLines.indexOf(child);
      if (idx !== -1) allEdgeLines.splice(idx, 1);
    }
    if (child.geometry) child.geometry.dispose();
    if (child.material && child.material !== edgeMat) child.material.dispose();
  });
  furnitureRootGroup.remove(grp);
}

const _phaseTmpBox = new THREE.Box3();
const _phaseTmpCenter = new THREE.Vector3();

function getPhaseForXZ(x, z) {
  if (z < -25.75) return 'proposed';
  if (x >= 38.17 && x <= 50.75 && z > -14.0) return 'proposed';
  if (x > 50.75 && z >= -25.75) return 'both';
  return 'existing';
}

function isPhaseVisible(phase) {
  const exOn = !layerGroups['Home_Existing'] || layerGroups['Home_Existing'].visible;
  const prOn = !layerGroups['Home_Proposed'] || layerGroups['Home_Proposed'].visible;
  if (phase === 'existing') return exOn;
  if (phase === 'proposed') return prOn;
  return exOn || prOn;
}

function syncPhaseVisibility() {
  // 1. Furniture items (preserve manual userHidden state)
  furnitureMap.forEach((grp) => {
    const ph = getPhaseForXZ(grp.position.x, grp.position.z);
    grp.visible = !grp.userData.userHidden && isPhaseVisible(ph);
  });
  if (selectedItem && !selectedItem.visible) {
    selectFurniture(null);
  }

  // 2. Ceiling lights & fans (plus their PointLights)
  for (let i = 0; i < recessedLightItems.length; i++) {
    const item = recessedLightItems[i];
    if (item.group) {
      item.group.visible = isPhaseVisible(getPhaseForXZ(item.wx, item.wz));
    }
    syncRecessedItem(item);
  }

  // 3. Interactive doors, appliances, bath fixtures, pantry shelves/items
  for (let i = 0; i < interactiveGroup.children.length; i++) {
    const child = interactiveGroup.children[i];
    if (!child.userData._phaseXZ) {
      _phaseTmpBox.setFromObject(child);
      if (!_phaseTmpBox.isEmpty()) {
        _phaseTmpBox.getCenter(_phaseTmpCenter);
        child.userData._phaseXZ = [_phaseTmpCenter.x, _phaseTmpCenter.z];
      } else {
        child.userData._phaseXZ = [child.position.x, child.position.z];
      }
    }
    const [cx, cz] = child.userData._phaseXZ;
    child.visible = isPhaseVisible(getPhaseForXZ(cx, cz));
  }
}

function setTagsState(tags) {
  if (!tags) return;
  const ex = document.getElementById('tag-existing');
  const pr = document.getElementById('tag-proposed');
  const fu = document.getElementById('tag-furniture');
  if (typeof tags.existing === 'boolean') {
    ex.checked = tags.existing;
    if (layerGroups['Home_Existing']) layerGroups['Home_Existing'].visible = tags.existing;
  }
  if (typeof tags.proposed === 'boolean') {
    pr.checked = tags.proposed;
    if (layerGroups['Home_Proposed']) layerGroups['Home_Proposed'].visible = tags.proposed;
  }
  if (typeof tags.furniture === 'boolean') {
    fu.checked = tags.furniture;
    if (layerGroups['Home_Furniture']) layerGroups['Home_Furniture'].visible = tags.furniture;
  }
  syncPhaseVisibility();
}

let showLabels = true;
let showDimensions = false;
function setDisplayState(display) {
  if (!display) return;
  if (typeof display.labels === 'boolean') {
    const el = document.getElementById('opt-labels');
    el.checked = display.labels;
    showLabels = display.labels;
    labelsLayer.style.display = showLabels ? 'block' : 'none';
  }
  if (typeof display.dimensions === 'boolean') {
    const el = document.getElementById('opt-dimensions');
    el.checked = display.dimensions;
    setShowDimensions(display.dimensions);
  }
  if (typeof display.edges === 'boolean') {
    const el = document.getElementById('opt-edges');
    el.checked = display.edges;
    showEdges = display.edges;
    allEdgeLines.forEach((l) => { l.visible = showEdges; });
  }
  if (typeof display.shadows === 'boolean') {
    const el = document.getElementById('opt-shadows');
    el.checked = display.shadows;
    renderer.shadowMap.enabled = display.shadows;
    sun.castShadow = display.shadows;
  }
  if (typeof display.sunDeg === 'number' && Number.isFinite(display.sunDeg)) {
    const el = document.getElementById('sun-slider');
    el.value = String(display.sunDeg);
    updateSun(display.sunDeg);
  }
}

function applyLayoutState(data, keepSelectionId = null) {
  if (!data || data.format !== 'home3d-layout-v1' || typeof data.items !== 'object') {
    throw new Error('Invalid 3D Home layout file format.');
  }

  // Remove all existing clones
  Array.from(furnitureMap.entries()).forEach(([id, grp]) => {
    if (grp.userData.isClone) {
      removeCloneGroup(grp);
      furnitureMap.delete(id);
    }
  });

  // Restore built-in furniture items
  furnitureMap.forEach((grp, id) => {
    const st = data.items[id];
    if (st) {
      grp.position.set(st.x, st.y, st.z);
      grp.rotation.y = st.ry || 0;
      grp.scale.set(st.sx || 1, st.sy || 1, st.sz || 1);
      grp.userData.userHidden = st.visible === false;
      grp.visible = !grp.userData.userHidden;
    } else {
      const orig = grp.userData.defaultOrigin;
      grp.position.set(orig[0], orig[1], orig[2]);
      grp.rotation.y = 0;
      grp.scale.set(1, 1, 1);
      grp.userData.userHidden = false;
      grp.visible = true;
    }
  });

  // Recreate clones
  if (Array.isArray(data.clones)) {
    data.clones.forEach((cl) => {
      const def = furnitureTemplateMap.get(cl.sourceId);
      if (!def) return;
      const grp = buildFurnitureItem(def, cl.id, cl.name || def.name, true, cl.sourceId);
      grp.position.set(cl.x, cl.y, cl.z);
      grp.rotation.y = cl.ry || 0;
      grp.scale.set(cl.sx || 1, cl.sy || 1, cl.sz || 1);
      grp.userData.userHidden = cl.visible === false;
      grp.visible = !grp.userData.userHidden;
      if (cl.isFloorCustomItem && typeof cl.floorNum === 'number') {
        grp.userData.isFloorCustomItem = true;
        grp.userData.floorNum = cl.floorNum;
        grp.userData._baseLocalY = typeof cl.baseLocalY === 'number' ? cl.baseLocalY : cl.y;
      }
    });
  }
  syncPhaseVisibility();

  setTagsState(data.tags);
  setDisplayState(data.display);
  if (data.multiFloor) {
    if (mfInitialized) {
      applyMultiFloorState(data.multiFloor, false);
    } else {
      pendingMultiFloorRestore = data.multiFloor;
    }
  }
  selectFurniture(keepSelectionId ? furnitureMap.get(keepSelectionId) || null : null);
  autosaveLayout();
}

function undo() {
  if (undoStack.length === 0) return;
  const prev = undoStack.pop();
  const keepId = selectedItem ? selectedItem.userData.furnitureId : null;
  applyLayoutState(prev, keepId);
  updateUndoButtons();
  showToast('Undid last change');
}

function resetAllLayout() {
  pushUndoSnapshot();
  Array.from(furnitureMap.entries()).forEach(([id, grp]) => {
    if (grp.userData.isClone) {
      removeCloneGroup(grp);
      furnitureMap.delete(id);
    } else {
      const orig = grp.userData.defaultOrigin;
      grp.position.set(orig[0], orig[1], orig[2]);
      grp.rotation.y = 0;
      grp.visible = true;
    }
  });
  selectFurniture(null);
  try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(MF_STORAGE_KEY); } catch (_) {}
  if (typeof resetLightSwitchPositions === 'function') resetLightSwitchPositions();
  if (mfInitialized) resetMultiFloorState();
  showToast('Reset furniture to default layout');
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function saveLayoutToFile() {
  const payload = serializeLayout();
  const jsonText = JSON.stringify(payload, null, 2);
  try { localStorage.setItem(STORAGE_KEY, jsonText); } catch (_) {}
  triggerBlobDownload(new Blob([jsonText], { type: 'application/json' }), 'home_layout.json');
  showToast('Saved home_layout.json');
}

// Feature 3: Binary STL Exporter (Z-up, floor slab bottom flat at Z = 0)
function isEffectiveVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

const STL_EXCLUDED_FURNITURE_IDS = new Set([
  'cat_rotating_fan',
  'cat_ac_unit',
  'cat_bookshelf',
  'cat_floor_lamp'
]);
const STL_EXCLUDED_FURNITURE_NAMES = new Set([
  'Entry Wall Mirror',
  'Master FP TV',
  'Kitchen Sink Faucet',
  'WIC PAX North',
  'WIC PAX East',
  'WIC PAX South'
]);

function isStructuralWallOrMasonryColor(col) {
  if (!col) return false;
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  // Existing walls [238,234,224], Proposed walls [205,220,232], Window mullions [75,80,88], Masonry [128,124,118], Floor slabs
  return (
    (r === 238 && g === 234 && b === 224) ||
    (r === 205 && g === 220 && b === 232) ||
    (r === 75 && g === 80 && b === 88) ||
    (r === 128 && g === 124 && b === 118) ||
    (r === 196 && g === 174 && b === 142) ||
    (r === 210 && g === 195 && b === 170)
  );
}

function shouldDropStlTriangle(isStruct, isWallOrMasonry, wxA, wyA, wzA, wxB, wyB, wzB, wxC, wyC, wzC) {
  const maxY = Math.max(wyA, wyB, wyC);
  const minY = Math.min(wyA, wyB, wyC);
  const cx = (wxA + wxB + wxC) / 3;
  const cz = (wzA + wzB + wzC) / 3;

  if (isStruct) {
    if (isWallOrMasonry) return false;
    // Keep solid floor-standing Refrigerator (x=[26.4..29.6], z=[-37.3..-34.6])
    const isFridge = cx >= 26.35 && cx <= 29.65 && cz >= -37.35 && cz <= -34.55;
    if (isFridge) return false;
    // Drop Pantry West & South open shelf racks (thin 90-degree overhangs)
    if (cx >= 40.32 && cx <= 41.48 && cz >= -37.30 && cz <= -28.35 && maxY > 0.20) return true;
    if (cx >= 41.75 && cx <= 45.48 && cz >= -26.90 && cz <= -25.70 && maxY > 0.20) return true;
    // Drop upper cabinets, range hood, Pantry upper shelves & closet rods/shelves above counter height (3.15 ft)
    if (maxY > 3.15) return true;
    return false;
  }

  // Furniture: drop elevated/wall-mounted upper parts (e.g. Living TV Wall screen at y=3.0..5.83 ft)
  if (minY > 2.80 && maxY > 3.15) return true;
  return false;
}

function generateBinarySTL(scaleFactor) {
  scene.updateMatrixWorld(true);
  const exportRoots = [
    { root: layerGroups['Home_Existing'], isStruct: true },
    { root: layerGroups['Home_Proposed'], isStruct: true },
    { root: layerGroups['Home_Furniture'], isStruct: false }
  ].filter((e) => Boolean(e.root));

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const tris = []; // flat array of [ax,ay,az, bx,by,bz, cx,cy,cz] in STL Z-up coords

  exportRoots.forEach(({ root, isStruct }) => {
    if (!root.visible) return;
    root.traverse((obj) => {
      if (!obj.isMesh || !isEffectiveVisible(obj)) return;
      if (obj.material && obj.material.transparent && obj.material.opacity < 0.9) return;
      if (!isStruct) {
        const fRoot = obj.userData && obj.userData.furnitureRoot;
        if (fRoot && fRoot.userData) {
          const srcId = fRoot.userData.sourceId || '';
          const nm = fRoot.userData.name || '';
          if (STL_EXCLUDED_FURNITURE_IDS.has(srcId) || STL_EXCLUDED_FURNITURE_NAMES.has(nm) || /Rug$/i.test(nm)) {
            return;
          }
        }
      }
      const pos = obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position;
      if (!pos || pos.count < 3) return;
      const idx = obj.geometry.index;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      if (triCount <= 0) return;

      const isWallOrMasonry = isStruct && isStructuralWallOrMasonryColor(obj.material && obj.material.color);
      const mw = obj.matrixWorld;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

        vA.fromBufferAttribute(pos, i0).applyMatrix4(mw);
        vB.fromBufferAttribute(pos, i1).applyMatrix4(mw);
        vC.fromBufferAttribute(pos, i2).applyMatrix4(mw);

        if (shouldDropStlTriangle(isStruct, isWallOrMasonry, vA.x, vA.y, vA.z, vB.x, vB.y, vB.z, vC.x, vC.y, vC.z)) {
          continue;
        }

        tris.push(
          vA.x * scaleFactor, -vA.z * scaleFactor, (vA.y + 0.5) * scaleFactor,
          vB.x * scaleFactor, -vB.z * scaleFactor, (vB.y + 0.5) * scaleFactor,
          vC.x * scaleFactor, -vC.z * scaleFactor, (vC.y + 0.5) * scaleFactor
        );
      }
    });
  });

  const totalTris = Math.floor(tris.length / 9);
  const buffer = new ArrayBuffer(84 + totalTris * 50);
  const view = new DataView(buffer);
  const header = '3D Home Architectural Model - Binary STL (Z-up, Print-Ready)';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  }
  view.setUint32(80, totalTris, true);

  let offset = 84;
  for (let t = 0; t < totalTris; t++) {
    const base = t * 9;
    vA.set(tris[base],     tris[base + 1], tris[base + 2]);
    vB.set(tris[base + 3], tris[base + 4], tris[base + 5]);
    vC.set(tris[base + 6], tris[base + 7], tris[base + 8]);

    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    nrm.crossVectors(e1, e2).normalize();

    view.setFloat32(offset,      nrm.x, true);
    view.setFloat32(offset + 4,  nrm.y, true);
    view.setFloat32(offset + 8,  nrm.z, true);

    view.setFloat32(offset + 12, vA.x, true);
    view.setFloat32(offset + 16, vA.y, true);
    view.setFloat32(offset + 20, vA.z, true);

    view.setFloat32(offset + 24, vB.x, true);
    view.setFloat32(offset + 28, vB.y, true);
    view.setFloat32(offset + 32, vB.z, true);

    view.setFloat32(offset + 36, vC.x, true);
    view.setFloat32(offset + 40, vC.y, true);
    view.setFloat32(offset + 44, vC.z, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return { buffer, triCount: totalTris };
}

