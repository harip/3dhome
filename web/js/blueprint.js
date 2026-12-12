// ==================== 2D Architectural CAD Blueprint Exporter ====================
// Renders a high-resolution (3600 x 2400 px) 100% black-and-white architectural CAD sheet
// modeled directly after an architectural floor-plan sheet (A-101), dynamically updated
// with live 3D edits: CAD lineweight hierarchy, hatched Existing vs. Proposed walls, true-swing
// hinged doors, proper parallel sliding/bypass doors, all 24 extracted windows with EXIST./EGRESS
// tags, kitchen/bath/closet millwork + clothes-hanger ticks + dashed upper cabinets, architectural
// furniture symbols, live ceiling lights & fans, live wall light switches ('S') + dashed switch
// legs, SCM/exhaust fan symbols, full exterior & interior dimension chains, two-column right
// sidebar (Legends + Energy Code + Title Block), and click-to-zoom preview lightbox.

(function initBlueprintExporter() {
  const BP_W = 3600;
  const BP_H = 2400;

  function formatFtIn(ft) {
    const abs = Math.abs(ft);
    let wholeFt = Math.floor(abs);
    let inches = Math.round((abs - wholeFt) * 12);
    if (inches === 12) { wholeFt += 1; inches = 0; }
    return `${wholeFt}'-${inches}"`;
  }

  function createHatchPattern(ctx, spacing, lineWidth, color, cross = false) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = spacing;
    pCanvas.height = spacing;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#ffffff';
    pCtx.fillRect(0, 0, spacing, spacing);
    pCtx.strokeStyle = color;
    pCtx.lineWidth = lineWidth;
    pCtx.beginPath();
    pCtx.moveTo(-spacing * 0.5, spacing * 0.5);
    pCtx.lineTo(spacing * 0.5, -spacing * 0.5);
    pCtx.moveTo(0, spacing);
    pCtx.lineTo(spacing, 0);
    pCtx.moveTo(spacing * 0.5, spacing * 1.5);
    pCtx.lineTo(spacing * 1.5, spacing * 0.5);
    if (cross) {
      pCtx.moveTo(0, 0);
      pCtx.lineTo(spacing, spacing);
      pCtx.moveTo(-spacing * 0.5, spacing * 0.5);
      pCtx.lineTo(spacing * 0.5, spacing * 1.5);
      pCtx.moveTo(spacing * 0.5, -spacing * 0.5);
      pCtx.lineTo(spacing * 1.5, spacing * 0.5);
    }
    pCtx.stroke();
    return ctx.createPattern(pCanvas, 'repeat');
  }

  function extractModelWindows() {
    const out = [];
    const md = window.MODEL_DATA;
    if (!md || !md.layers) return out;
    [
      { key: 'Home_Existing', phase: 'existing' },
      { key: 'Home_Proposed', phase: 'proposed' }
    ].forEach(({ key, phase }) => {
      const layer = md.layers[key];
      if (!Array.isArray(layer) || !layer[2] || !layer[2].positions) return;
      const pos = layer[2].positions;
      for (let i = 0; i + 107 < pos.length; i += 108) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let j = 0; j < 108; j += 3) {
          const x = pos[i + j], z = pos[i + j + 2];
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (z < z0) z0 = z;
          if (z > z1) z1 = z;
        }
        if (Number.isFinite(x0)) out.push({ x0, x1, z0, z1, phase });
      }
    });
    return out;
  }

  let _cachedModelWindows = null;
  function getModelWindows() {
    if (!_cachedModelWindows) _cachedModelWindows = extractModelWindows();
    return _cachedModelWindows;
  }

  function drawCadFurnitureSymbol(ctx, grp, toX, toY, pxPerFt) {
    const subBoxes = grp.userData.localSubBoxes;
    if (!Array.isArray(subBoxes) || subBoxes.length === 0) return;

    let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
    for (let i = 0; i < subBoxes.length; i++) {
      const sb = subBoxes[i];
      if (sb.minX < fx0) fx0 = sb.minX;
      if (sb.maxX > fx1) fx1 = sb.maxX;
      if (sb.minZ < fz0) fz0 = sb.minZ;
      if (sb.maxZ > fz1) fz1 = sb.maxZ;
    }
    if (!Number.isFinite(fx0)) return;

    const gx = grp.position.x, gz = grp.position.z;
    const ry = grp.rotation.y || 0;
    const sx = grp.scale.x || 1, sz = grp.scale.z || 1;
    const name = (grp.userData.label || grp.name || '').toLowerCase();
    const srcId = (grp.userData.sourceId || '').toLowerCase();

    const x = fx0 * sx * pxPerFt;
    const y = fz0 * sz * pxPerFt;
    const w = (fx1 - fx0) * sx * pxPerFt;
    const d = (fz1 - fz0) * sz * pxPerFt;

    ctx.save();
    ctx.translate(toX(gx), toY(gz));
    ctx.rotate(-ry);

    // Rugs: faint monochrome dashed perimeter
    if (name.includes('rug') || srcId.includes('rug')) {
      ctx.strokeStyle = '#999999';
      ctx.lineWidth = 1.0;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(x, y, w, d);
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // Driveway
    if (name.includes('driveway') || srcId.includes('driveway')) {
      ctx.fillStyle = '#f5f5f5';
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 1.8;
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      ctx.fillStyle = '#333333';
      ctx.font = 'bold 18px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRIVEWAY', x + w * 0.5, y + d * 0.5);
      ctx.restore();
      return;
    }

    // Car: top-down CAD vehicle plan outline
    if (name.includes('car') || srcId === 'cat_car') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.6;
      const r = Math.min(w, d) * 0.18;
      ctx.beginPath();
      ctx.roundRect(x, y, w, d, r);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#444444';
      ctx.lineWidth = 1.1;
      if (d >= w) {
        ctx.strokeRect(x + w * 0.14, y + d * 0.24, w * 0.72, d * 0.18);
        ctx.strokeRect(x + w * 0.16, y + d * 0.64, w * 0.68, d * 0.14);
        ctx.strokeRect(x + w * 0.18, y + d * 0.42, w * 0.64, d * 0.22);
      } else {
        ctx.strokeRect(x + w * 0.24, y + d * 0.14, w * 0.18, d * 0.72);
        ctx.strokeRect(x + w * 0.64, y + d * 0.16, w * 0.14, d * 0.68);
        ctx.strokeRect(x + w * 0.42, y + d * 0.18, w * 0.22, d * 0.64);
      }
      ctx.restore();
      return;
    }

    // Garage
    if (name.includes('garage') || srcId === 'cat_garage') {
      ctx.fillStyle = '#fafafa';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3.0;
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      ctx.setLineDash([9, 5]);
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.15, y + d);
      ctx.lineTo(x + w * 0.85, y + d);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 20px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('GARAGE', x + w * 0.5, y + d * 0.5);
      ctx.restore();
      return;
    }

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1.25;

    // Beds: headboard, 2 pillows, folded comforter line
    if (name.includes('bed') && !name.includes('bench') && !name.includes('nightstand') && !name.includes('dresser') && !name.includes('rug') && !name.includes('table') && !name.includes('monitor') && !name.includes('chair')) {
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      const horiz = w >= d;
      ctx.lineWidth = 1.0;
      if (horiz) {
        const headW = Math.min(w * 0.1, 7);
        ctx.fillStyle = '#e5e5e5';
        ctx.fillRect(x, y, headW, d);
        ctx.strokeRect(x, y, headW, d);
        const pw = w * 0.17, pd = d * 0.36;
        ctx.fillStyle = '#ffffff';
        ctx.strokeRect(x + headW + 4, y + d * 0.08, pw, pd);
        ctx.strokeRect(x + headW + 4, y + d * 0.56, pw, pd);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.34, y); ctx.lineTo(x + w * 0.34, y + d);
        ctx.moveTo(x + w * 0.38, y); ctx.lineTo(x + w * 0.38, y + d);
        ctx.stroke();
      } else {
        const headH = Math.min(d * 0.1, 7);
        ctx.fillStyle = '#e5e5e5';
        ctx.fillRect(x, y, w, headH);
        ctx.strokeRect(x, y, w, headH);
        const pw = w * 0.36, pd = d * 0.17;
        ctx.fillStyle = '#ffffff';
        ctx.strokeRect(x + w * 0.08, y + headH + 4, pw, pd);
        ctx.strokeRect(x + w * 0.56, y + headH + 4, pw, pd);
        ctx.beginPath();
        ctx.moveTo(x, y + d * 0.34); ctx.lineTo(x + w, y + d * 0.34);
        ctx.moveTo(x, y + d * 0.38); ctx.lineTo(x + w, y + d * 0.38);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // L-Sofa / Sectional: draw exact subBoxes so L-shape is preserved
    if (name.includes('sofa') || name.includes('couch') || name.includes('sectional')) {
      for (let i = 0; i < subBoxes.length; i++) {
        const sb = subBoxes[i];
        const bx = sb.minX * sx * pxPerFt;
        const by = sb.minZ * sz * pxPerFt;
        const bw = (sb.maxX - sb.minX) * sx * pxPerFt;
        const bd = (sb.maxZ - sb.minZ) * sz * pxPerFt;
        if (bw < 2 || bd < 2) continue;
        ctx.fillStyle = '#fafafa';
        ctx.fillRect(bx, by, bw, bd);
        ctx.strokeRect(bx, by, bw, bd);
      }
      ctx.restore();
      return;
    }

    // Upright Piano: cabinet + recessed keyboard strip
    if (name.includes('piano')) {
      ctx.fillStyle = '#f0f0f0';
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      ctx.lineWidth = 1.0;
      if (d >= w) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + w * 0.60, y + d * 0.06, w * 0.38, d * 0.88);
        ctx.strokeRect(x + w * 0.60, y + d * 0.06, w * 0.38, d * 0.88);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + w * 0.06, y + d * 0.60, w * 0.88, d * 0.38);
        ctx.strokeRect(x + w * 0.06, y + d * 0.60, w * 0.88, d * 0.38);
      }
      ctx.restore();
      return;
    }

    // Kitchen Stove / Range: 4 architectural burner rings
    if (name.includes('range') || name.includes('cooktop') || name.includes('stove')) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      const r = Math.min(w, d) * 0.16;
      const pts = [
        [x + w * 0.28, y + d * 0.28],
        [x + w * 0.72, y + d * 0.28],
        [x + w * 0.28, y + d * 0.72],
        [x + w * 0.72, y + d * 0.72]
      ];
      ctx.lineWidth = 1.15;
      pts.forEach(([cx, cy]) => {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.restore();
      return;
    }

    // Kitchen Sink: double basin + drain circles
    if (name.includes('sink')) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, w, d);
      ctx.strokeRect(x, y, w, d);
      const pad = Math.min(w, d) * 0.12;
      const bw = (w - pad * 3) * 0.5;
      const bh = d - pad * 2;
      ctx.lineWidth = 1.05;
      ctx.strokeRect(x + pad, y + pad, bw, bh);
      ctx.strokeRect(x + pad * 2 + bw, y + pad, bw, bh);
      ctx.beginPath();
      ctx.arc(x + pad + bw * 0.5, y + d * 0.5, 2.8, 0, Math.PI * 2);
      ctx.arc(x + pad * 2 + bw * 1.5, y + d * 0.5, 2.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Chairs & Stools
    if (name.includes('chair') || name.includes('stool')) {
      ctx.fillStyle = '#ffffff';
      if (name.includes('stool')) {
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + d * 0.5, Math.min(w, d) * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.roundRect(x, y, w, d, 3);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // Default furniture: clean CAD box
    ctx.fillStyle = '#fafafa';
    ctx.fillRect(x, y, w, d);
    ctx.strokeRect(x, y, w, d);
    ctx.restore();
  }

  function renderBlueprintCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = BP_W;
    canvas.height = BP_H;
    const ctx = canvas.getContext('2d');

    const activeFl = (typeof mfState !== 'undefined' && mfState.viewMode === 'single') ? mfState.activeFloor : 0;
    const flRec = (typeof mfState !== 'undefined' && mfState.floors) ? mfState.floors.get(activeFl) : null;
    const isGroundArch = activeFl === 0 || (flRec && flRec.copiedGroundArch);
    const ox = (flRec && activeFl !== 0) ? (flRec.offsetX || 0) : 0;
    const oz = (flRec && activeFl !== 0) ? (flRec.offsetZ || 0) : 0;
    const flName = typeof getFloorTitle === 'function' ? getFloorTitle(activeFl) : 'First Floor';
    const flTitle = `${flName} (${activeFl})`;

    const showExisting = document.getElementById('tag-existing') ? document.getElementById('tag-existing').checked : true;
    const showProposed = document.getElementById('tag-proposed') ? document.getElementById('tag-proposed').checked : true;
    const showFurniture = document.getElementById('tag-furniture') ? document.getElementById('tag-furniture').checked : true;

    // 100% Pure Black-and-White Hatch Patterns
    const proposedHatch = createHatchPattern(ctx, 11, 1.15, '#111111', false);
    const exteriorHatch = createHatchPattern(ctx, 11, 1.25, '#000000', true);

    // 1. Crisp Pure White Paper Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, BP_W, BP_H);

    // Original PDF 2-Column Right Sidebar: Legend Column (450px) + Title Block Column (390px)
    const FRAME_OUT = 36;
    const FRAME_IN = 50;
    const TB_COL_W = 390;
    const LEG_COL_W = 450;
    const TB_COL_X = BP_W - FRAME_IN - TB_COL_W;
    const LEG_COL_X = TB_COL_X - LEG_COL_W;
    const DRAW_LEFT = FRAME_IN;
    const DRAW_RIGHT = LEG_COL_X;
    const DRAW_TOP = FRAME_IN;
    const DRAW_BOT = BP_H - FRAME_IN;

    // 2. Compute world bounding box of active floor (feet)
    let minX = -4, maxX = 67, minZ = -50, maxZ = 5;
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        minX = Math.min(minX, rm.x + ox - rm.w * 0.5 - 3);
        maxX = Math.max(maxX, rm.x + ox + rm.w * 0.5 + 3);
        minZ = Math.min(minZ, rm.z + oz - rm.d * 0.5 - 3);
        maxZ = Math.max(maxZ, rm.z + oz + rm.d * 0.5 + 3);
      });
    }
    const worldW = Math.max(20, maxX - minX);
    const worldD = Math.max(20, maxZ - minZ);

    const padL = 170, padR = 165, padT = 175, padB = 250;
    const availW = (DRAW_RIGHT - DRAW_LEFT) - padL - padR;
    const availH = (DRAW_BOT - DRAW_TOP) - padT - padB;
    const pxPerFt = Math.min(availW / worldW, availH / worldD);
    const originX = DRAW_LEFT + padL + (availW - worldW * pxPerFt) * 0.5 - minX * pxPerFt;
    const originY = DRAW_TOP + padT + (availH - worldD * pxPerFt) * 0.5 - minZ * pxPerFt;

    const toX = (wx) => originX + wx * pxPerFt;
    const toY = (wz) => originY + wz * pxPerFt;

    // Helper: Architectural Dimension Chain with Extension Lines & Bold 45° Ticks
    function drawDimChain(x1, y1, x2, y2, label, extFrom1, extFrom2, fontSize = 15) {
      ctx.save();
      if (extFrom1) {
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.moveTo(extFrom1[0], extFrom1[1]); ctx.lineTo(x1, y1); ctx.stroke();
      }
      if (extFrom2) {
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.moveTo(extFrom2[0], extFrom2[1]); ctx.lineTo(x2, y2); ctx.stroke();
      }
      ctx.strokeStyle = '#222222';
      ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // Bold 45-degree architectural ticks
      const tick = 6.5;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(x1 - tick, y1 + tick); ctx.lineTo(x1 + tick, y1 - tick);
      ctx.moveTo(x2 - tick, y2 + tick); ctx.lineTo(x2 + tick, y2 - tick);
      ctx.stroke();

      const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
      ctx.font = `700 ${fontSize}px "Helvetica Neue", Arial, sans-serif`;
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - tw * 0.5, my - fontSize * 0.62, tw, fontSize * 1.24);
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my);
      ctx.restore();
    }

    // Helper: Micro Architectural Callout with clean white halo
    function drawMicroTag(wx, wz, text, size = 11, bold = true) {
      ctx.save();
      const px = toX(wx + ox), py = toY(wz + oz);
      ctx.font = `${bold ? '700' : '600'} ${size}px "Helvetica Neue", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 4;
      ctx.strokeText(text, px, py);
      ctx.fillStyle = '#111111';
      ctx.fillText(text, px, py);
      ctx.restore();
    }

    // 3. Clip to Drawing Viewport
    ctx.save();
    ctx.beginPath();
    ctx.rect(DRAW_LEFT, DRAW_TOP, DRAW_RIGHT - DRAW_LEFT, DRAW_BOT - DRAW_TOP);
    ctx.clip();

    // Very subtle drafting grid (pure monochrome)
    const gStartX = Math.floor((DRAW_LEFT - originX) / pxPerFt);
    const gEndX = Math.ceil((DRAW_RIGHT - originX) / pxPerFt);
    const gStartZ = Math.floor((DRAW_TOP - originY) / pxPerFt);
    const gEndZ = Math.ceil((DRAW_BOT - originY) / pxPerFt);
    for (let gx = gStartX; gx <= gEndX; gx++) {
      const px = toX(gx);
      ctx.strokeStyle = (gx % 5 === 0) ? 'rgba(0, 0, 0, 0.045)' : 'rgba(0, 0, 0, 0.015)';
      ctx.lineWidth = (gx % 5 === 0) ? 0.9 : 0.5;
      ctx.beginPath(); ctx.moveTo(px, DRAW_TOP); ctx.lineTo(px, DRAW_BOT); ctx.stroke();
    }
    for (let gz = gStartZ; gz <= gEndZ; gz++) {
      const py = toY(gz);
      ctx.strokeStyle = (gz % 5 === 0) ? 'rgba(0, 0, 0, 0.045)' : 'rgba(0, 0, 0, 0.015)';
      ctx.lineWidth = (gz % 5 === 0) ? 0.9 : 0.5;
      ctx.beginPath(); ctx.moveTo(DRAW_LEFT, py); ctx.lineTo(DRAW_RIGHT, py); ctx.stroke();
    }

    // 4. Exterior Rear Deck & Covered Porch (planks, railings, UP/DN steps, columns)
    if (isGroundArch && showProposed) {
      // Rear Deck: x=[19.8, 30.8], z=[-45.5, -37.75]
      const dx0 = toX(19.8 + ox), dx1 = toX(30.8 + ox);
      const dz0 = toY(-45.5 + oz), dz1 = toY(-37.75 + oz);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(dx0, dz0, dx1 - dx0, dz1 - dz0);
      ctx.strokeStyle = '#999999';
      ctx.lineWidth = 0.7;
      for (let py = dz0 + 9; py < dz1; py += 9) {
        ctx.beginPath(); ctx.moveTo(dx0, py); ctx.lineTo(dx1, py); ctx.stroke();
      }
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.0;
      ctx.strokeRect(dx0, dz0, dx1 - dx0, dz1 - dz0);
      // Deck steps
      const sx0 = toX(24.0 + ox), sx1 = toX(27.5 + ox);
      const sy0 = toY(-48.5 + oz), sy1 = dz0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.strokeRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.lineWidth = 1.1;
      for (let t = 1; t < 4; t++) {
        const ty = sy0 + ((sy1 - sy0) * t) / 4;
        ctx.beginPath(); ctx.moveTo(sx0, ty); ctx.lineTo(sx1, ty); ctx.stroke();
      }
      ctx.fillStyle = '#000000';
      ctx.font = '700 13px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DN', (sx0 + sx1) * 0.5, sy0 - 10);
      ctx.fillText('UP', (sx0 + sx1) * 0.5, sy1 + 14);
      ctx.restore();

      // Covered Porch: x=[41.5, 48.2], z=[-4.75, -0.9]
      const px0 = toX(41.5 + ox), px1 = toX(48.2 + ox);
      const pz0 = toY(-4.75 + oz), pz1 = toY(-0.9 + oz);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.0;
      ctx.fillRect(px0, pz0, px1 - px0, pz1 - pz0);
      ctx.strokeRect(px0, pz0, px1 - px0, pz1 - pz0);
      // Front steps
      const psx0 = toX(43.2 + ox), psx1 = toX(46.5 + ox);
      const psy0 = pz1, psy1 = toY(1.2 + oz);
      ctx.fillRect(psx0, psy0, psx1 - psx0, psy1 - psy0);
      ctx.strokeRect(psx0, psy0, psx1 - psx0, psy1 - psy0);
      ctx.lineWidth = 1.1;
      for (let t = 1; t < 3; t++) {
        const ty = psy0 + ((psy1 - psy0) * t) / 3;
        ctx.beginPath(); ctx.moveTo(psx0, ty); ctx.lineTo(psx1, ty); ctx.stroke();
      }
      ctx.fillStyle = '#000000';
      ctx.font = '700 13px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DN', (psx0 + psx1) * 0.5, psy1 + 14);
      ctx.restore();
    }

    // 5. Built-in Architectural Millwork, Upper Cabinets, Bath Fixtures & Closet Rods w/ Hanger Ticks
    if (isGroundArch) {
      ctx.save();
      ctx.strokeStyle = '#262626';
      ctx.fillStyle = '#fafafa';
      ctx.lineWidth = 1.3;

      if (typeof WALL_BOXES !== 'undefined') {
        for (let i = 0; i < WALL_BOXES.length; i++) {
          const b = WALL_BOXES[i];
          const topY = b.length >= 5 ? b[4] : 8.0;
          if (topY >= 6.5) continue;
          const cx = (b[0] + b[1]) * 0.5, cz = (b[2] + b[3]) * 0.5;
          if (activeFl === 0 && typeof getPhaseForXZ === 'function') {
            const ph = getPhaseForXZ(cx, cz);
            if (ph === 'existing' && !showExisting) continue;
            if (ph === 'proposed' && !showProposed) continue;
          }
          const rx = toX(b[0] + ox), ry = toY(b[2] + oz);
          const rw = (b[1] - b[0]) * pxPerFt, rh = (b[3] - b[2]) * pxPerFt;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      }

      // Dashed overhead upper kitchen cabinets (- - -) along North & East kitchen walls
      if (showProposed) {
        ctx.save();
        ctx.strokeStyle = '#444444';
        ctx.lineWidth = 1.05;
        ctx.setLineDash([7, 4]);
        // North upper cabinets
        ctx.strokeRect(toX(29.5 + ox), toY(-37.25 + oz), 10.5 * pxPerFt, 1.05 * pxPerFt);
        // East upper cabinets
        ctx.strokeRect(toX(38.95 + ox), toY(-36.20 + oz), 1.05 * pxPerFt, 8.0 * pxPerFt);
        // Pantry shelving dashed lines
        ctx.strokeRect(toX(40.38 + ox), toY(-37.25 + oz), 1.2 * pxPerFt, 8.6 * pxPerFt);
        ctx.strokeRect(toX(44.22 + ox), toY(-37.25 + oz), 1.2 * pxPerFt, 8.6 * pxPerFt);
        ctx.setLineDash([]);
        ctx.restore();
      }

      const drawToilet = (wx, wz, facingAngle) => {
        ctx.save();
        ctx.translate(toX(wx + ox), toY(wz + oz));
        ctx.rotate(-facingAngle);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.3;
        ctx.fillRect(-0.72 * pxPerFt, -0.92 * pxPerFt, 1.44 * pxPerFt, 0.52 * pxPerFt);
        ctx.strokeRect(-0.72 * pxPerFt, -0.92 * pxPerFt, 1.44 * pxPerFt, 0.52 * pxPerFt);
        ctx.beginPath();
        ctx.ellipse(0, 0.2 * pxPerFt, 0.55 * pxPerFt, 0.75 * pxPerFt, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      };
      const drawVanitySink = (wx, wz) => {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(toX(wx + ox), toY(wz + oz), 0.62 * pxPerFt, 0.45 * pxPerFt, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(toX(wx + ox), toY(wz + oz), 2.4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };
      const drawTubShower = (x0, x1, z0, z1) => {
        const px = toX(x0 + ox), py = toY(z0 + oz);
        const pw = (x1 - x0) * pxPerFt, ph = (z1 - z0) * pxPerFt;
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.4;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeRect(px, py, pw, ph);
        const pad = 5.5;
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 0.95;
        ctx.strokeRect(px + pad, py + pad, pw - pad * 2, ph - pad * 2);
        ctx.beginPath();
        ctx.moveTo(px + pad, py + pad); ctx.lineTo(px + pw - pad, py + ph - pad);
        ctx.moveTo(px + pw - pad, py + pad); ctx.lineTo(px + pad, py + ph - pad);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px + pw * 0.5, py + ph * 0.5, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
        ctx.restore();
      };

      if (showExisting) {
        drawTubShower(16.92, 19.42, -25.17, -20.0);
        drawVanitySink(13.58, -21.83);
        drawToilet(13.65, -24.16, Math.PI * 0.5);
        drawTubShower(40.83, 43.83, -22.58, -17.58);
        drawVanitySink(48.58, -24.33);
        drawToilet(48.66, -18.70, Math.PI);
      }
      if (showProposed) {
        drawVanitySink(39.66, -6.08);
        drawToilet(39.66, -12.45, Math.PI * 0.5);
        // Refrigerator
        const rx = toX(26.5 + ox), ry = toY(-37.25 + oz);
        const rw = 3.0 * pxPerFt, rh = 2.6 * pxPerFt;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.5;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.fillStyle = '#000000';
        ctx.font = '700 13px "Helvetica Neue", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('REF.', rx + rw * 0.5, ry + rh * 0.5);
      }

      // Closet Rod + Dashed Shelf + Clothes-Hanger Tick Marks (like original PDF)
      const drawClosetRod = (x0, z0, x1, z1, hangerSide = 1) => {
        ctx.save();
        const ax = toX(x0 + ox), ay = toY(z0 + oz);
        const bx = toX(x1 + ox), by = toY(z1 + oz);
        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

        const dx = bx - ax, dy = by - ay;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * hangerSide;
        const ny = (dx / len) * hangerSide;

        // Dashed shelf edge
        ctx.strokeStyle = '#555555';
        ctx.lineWidth = 0.9;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(ax + nx * 11, ay + ny * 11);
        ctx.lineTo(bx + nx * 11, by + ny * 11);
        ctx.stroke();
        ctx.setLineDash([]);

        // Clothes-hanger tick marks perpendicular to rod
        ctx.strokeStyle = '#444444';
        ctx.lineWidth = 0.8;
        const step = 9;
        const count = Math.floor(len / step);
        ctx.beginPath();
        for (let k = 1; k < count; k++) {
          const t = k / count;
          const hx = ax + dx * t, hy = ay + dy * t;
          const hLen = (k % 2 === 0) ? 7.5 : 5.5;
          ctx.moveTo(hx - nx * 2, hy - ny * 2);
          ctx.lineTo(hx + nx * hLen, hy + ny * hLen);
        }
        ctx.stroke();
        ctx.restore();
      };

      if (showExisting) {
        drawClosetRod(15.2, -5.8, 15.2, -1.0, 1);    // Bed #2 N Closet
        drawClosetRod(15.2, -11.5, 15.2, -7.0, 1);   // Bed #2 S Closet
        drawClosetRod(10.8, -24.8, 10.8, -17.8, 1);  // Bed #1 Closet
      }
      if (showProposed) {
        drawClosetRod(55.4, -24.6, 61.8, -24.6, 1);  // W.I.C. North
        drawClosetRod(61.8, -24.6, 61.8, -14.8, -1); // W.I.C. East
        drawClosetRod(55.4, -14.8, 61.8, -14.8, -1); // W.I.C. South
        drawClosetRod(49.2, -13.0, 49.2, -6.0, -1);  // Foyer Coat Closet
      }
      ctx.restore();
    }

    // 6. Live Furniture CAD Symbols (reflects all moves, rotations, scales, additions)
    let visibleItemCount = 0;
    if (showFurniture && typeof furnitureMap !== 'undefined') {
      furnitureMap.forEach((grp) => {
        if (!grp.visible || grp.userData.userHidden) return;
        const onThisFloor = activeFl === 0
          ? !grp.userData.isFloorCustomItem
          : (grp.userData.isFloorCustomItem && grp.userData.floorNum === activeFl);
        if (!onThisFloor) return;
        visibleItemCount++;
        drawCadFurnitureSymbol(ctx, grp, toX, toY, pxPerFt);
      });
    }

    // 7. Architectural Walls with CAD Lineweight Hierarchy & Phase Poché
    const wallList = [];
    if (isGroundArch && typeof AVATAR_OBS !== 'undefined') {
      for (let i = 0; i < AVATAR_OBS.length; i++) {
        const b = AVATAR_OBS[i];
        const topY = b.length >= 5 ? b[4] : 8.0;
        if (topY < 6.5) continue;
        const cx = (b[0] + b[1]) * 0.5, cz = (b[2] + b[3]) * 0.5;
        let ph = 'proposed';
        if (typeof getPhaseForXZ === 'function') {
          ph = getPhaseForXZ(cx, cz);
          if (activeFl === 0) {
            if (ph === 'existing' && !showExisting) continue;
            if (ph === 'proposed' && !showProposed) continue;
          }
        }
        const isExt = Math.min(b[1] - b[0], b[3] - b[2]) >= 0.44;
        wallList.push({ x0: b[0] + ox, x1: b[1] + ox, z0: b[2] + oz, z1: b[3] + oz, phase: ph, isExt });
      }
    } else if (typeof HOUSE_SHELL_WALLS !== 'undefined') {
      HOUSE_SHELL_WALLS.forEach(([x0, x1, z0, z1]) => {
        wallList.push({ x0: x0 + ox, x1: x1 + ox, z0: z0 + oz, z1: z1 + oz, phase: 'proposed', isExt: true });
      });
    }
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        const rx = rm.x + ox, rz = rm.z + oz, hw = rm.w * 0.5, hd = rm.d * 0.5, t = 0.45;
        [
          [rx - hw, rx + hw, rz - hd, rz - hd + t],
          [rx - hw, rx - hw + t, rz - hd, rz + hd],
          [rx + hw - t, rx + hw, rz - hd, rz + hd],
          [rx - hw, rx - 2.0, rz + hd - t, rz + hd],
          [rx + 2.0, rx + hw, rz + hd - t, rz + hd]
        ].forEach(([x0, x1, z0, z1]) => wallList.push({ x0, x1, z0, z1, phase: 'proposed', isExt: false }));
      });
    }

    wallList.forEach((w) => {
      const px = toX(w.x0), py = toY(w.z0);
      const pw = Math.max(4, (w.x1 - w.x0) * pxPerFt);
      const ph = Math.max(4, (w.z1 - w.z0) * pxPerFt);
      ctx.fillStyle = w.phase === 'existing' ? '#ffffff' : (w.isExt ? exteriorHatch : proposedHatch);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = w.isExt ? 3.0 : 2.0;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
    });

    // 8. All 24 Extracted Architectural Windows + EXIST. / CW34 / CW33 EGRESS Callouts
    if (isGroundArch) {
      const wins = getModelWindows();
      wins.forEach((win) => {
        if (activeFl === 0) {
          if (win.phase === 'existing' && !showExisting) return;
          if (win.phase === 'proposed' && !showProposed) return;
        }
        const horiz = (win.x1 - win.x0) >= (win.z1 - win.z0);
        const wallT = 0.52;
        const x0 = horiz ? win.x0 : (win.x0 + win.x1) * 0.5 - wallT * 0.5;
        const x1 = horiz ? win.x1 : (win.x0 + win.x1) * 0.5 + wallT * 0.5;
        const z0 = horiz ? (win.z0 + win.z1) * 0.5 - wallT * 0.5 : win.z0;
        const z1 = horiz ? (win.z0 + win.z1) * 0.5 + wallT * 0.5 : win.z1;

        const px = toX(x0 + ox), py = toY(z0 + oz);
        const pw = (x1 - x0) * pxPerFt, ph = (z1 - z0) * pxPerFt;
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.6;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeRect(px, py, pw, ph);
        ctx.lineWidth = 1.0;
        if (horiz) {
          ctx.beginPath();
          ctx.moveTo(px, py + ph * 0.36); ctx.lineTo(px + pw, py + ph * 0.36);
          ctx.moveTo(px, py + ph * 0.64); ctx.lineTo(px + pw, py + ph * 0.64);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(px + pw * 0.36, py); ctx.lineTo(px + pw * 0.36, py + ph);
          ctx.moveTo(px + pw * 0.64, py); ctx.lineTo(px + pw * 0.64, py + ph);
          ctx.stroke();
        }
        ctx.restore();

        // Original PDF window labels outside exterior walls
        const cx = (win.x0 + win.x1) * 0.5;
        const cz = (win.z0 + win.z1) * 0.5;
        if (win.phase === 'existing') {
          if (horiz && cz > -1.0) drawMicroTag(cx, cz + 0.95, 'EXIST.', 10, true);
          else if (horiz && cz > -6.0 && cx > 50) drawMicroTag(cx, cz + 0.95, 'EXIST.', 10, true);
          else if (horiz && cz < -24) drawMicroTag(cx, cz - 0.95, 'EXIST.', 10, true);
          else if (!horiz && cx < 1.0) drawMicroTag(cx - 1.35, cz, 'EXIST.', 10, true);
          else if (!horiz && cx > 61) drawMicroTag(cx + 1.35, cz, 'EXIST.', 10, true);
        } else if (cz < -36 && cx > 52) {
          drawMicroTag(cx, cz - 0.45, cx > 57.5 ? 'CW34 EGRESS' : 'CW33 EGRESS', 9.5, true);
        }
      });
    }

    // 9. Accurate Doors: Proper Parallel Sliding / Bypass Doors (NO swing arcs!) & Exact Base-Angle Hinged Doors
    if (isGroundArch && typeof doorObstacles !== 'undefined') {
      doorObstacles.forEach((d) => {
        if (!d.box) return;
        const cx = d.cx, cz = d.cz;
        if (activeFl === 0 && typeof getPhaseForXZ === 'function') {
          const ph = getPhaseForXZ(cx, cz);
          if (ph === 'existing' && !showExisting) return;
          if (ph === 'proposed' && !showProposed) return;
        }

        ctx.save();
        if (d.isSliding) {
          // Proper architectural sliding glass door / bypass closet door:
          // Clear opening + crisp jambs + 2 parallel overlapping track panels + subtle slide arrows
          const [x0, x1, z0, z1] = d.box;
          const horiz = (x1 - x0) >= (z1 - z0);
          const px0 = toX(x0 + ox), px1 = toX(x1 + ox);
          const py0 = toY(z0 + oz), py1 = toY(z1 + oz);
          const pw = px1 - px0, ph = py1 - py0;
          const mx = (px0 + px1) * 0.5, my = (py0 + py1) * 0.5;

          // Clear wall poché inside slider opening
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px0 - 2, py0 - 2, pw + 4, ph + 4);

          // Thin frame/track rails
          ctx.strokeStyle = '#555555';
          ctx.lineWidth = 1.0;
          if (horiz) {
            ctx.strokeRect(px0, my - 6, pw, 12);
          } else {
            ctx.strokeRect(mx - 6, py0, 12, ph);
          }

          // Two parallel overlapping sliding door leaves (NOT hinged double doors!)
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2.6;
          if (horiz) {
            ctx.beginPath();
            ctx.moveTo(px0 + 1, my - 2.6); ctx.lineTo(mx + 6, my - 2.6);
            ctx.moveTo(mx - 6, my + 2.6);  ctx.lineTo(px1 - 1, my + 2.6);
            ctx.stroke();
            // Subtle directional slide arrow
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(mx + 12, my + 10); ctx.lineTo(mx - 12, my + 10);
            ctx.lineTo(mx - 7, my + 7);
            ctx.moveTo(mx - 12, my + 10); ctx.lineTo(mx - 7, my + 13);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(mx - 2.6, py0 + 1); ctx.lineTo(mx - 2.6, my + 6);
            ctx.moveTo(mx + 2.6, my - 6);  ctx.lineTo(mx + 2.6, py1 - 1);
            ctx.stroke();
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.moveTo(mx + 10, my + 12); ctx.lineTo(mx + 10, my - 12);
            ctx.lineTo(mx + 7, my - 7);
            ctx.moveTo(mx + 10, my - 12); ctx.lineTo(mx + 13, my - 7);
            ctx.stroke();
          }
        } else if (d.isHinged && Number.isFinite(d.hx) && Number.isFinite(d.hz) && Number.isFinite(d.width)) {
          // Compute exact closed angle from hinge (hx,hz) -> doorway center (cx,cz) so open 3D doors still draw accurately!
          const hpx = toX(d.hx + ox);
          const hpy = toY(d.hz + oz);
          const cpx = toX(d.cx + ox);
          const cpy = toY(d.cz + oz);
          const r = d.width * pxPerFt;
          const cClosed = Math.atan2(cpy - hpy, cpx - hpx);
          const cOpen = cClosed - (d.swingSign || 1) * (Math.PI * 0.5);

          // Clear wall opening
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(hpx, hpy);
          ctx.lineTo(hpx + Math.cos(cClosed) * r, hpy + Math.sin(cClosed) * r);
          ctx.stroke();

          // Single hinged door leaf at 90° open
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(hpx, hpy);
          ctx.lineTo(hpx + Math.cos(cOpen) * r, hpy + Math.sin(cOpen) * r);
          ctx.stroke();

          // Smooth 90° quarter-circle swing arc
          ctx.strokeStyle = '#333333';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          const anticlockwise = (d.swingSign || 1) > 0;
          ctx.arc(hpx, hpy, r, cClosed, cOpen, anticlockwise);
          ctx.stroke();

          // Original PDF architectural door size codes
          let code = '3068';
          const lbl = (d.label || '').toLowerCase();
          if (lbl.includes('front entry')) code = '3668';
          else if (lbl.includes('pantry')) code = '2668';
          else if (lbl.includes('w.i.c')) code = '3068 P.D.';
          else if (lbl.includes('bath #1')) code = '2668';
          const midAng = (cClosed + cOpen) * 0.5;
          ctx.fillStyle = '#111111';
          ctx.font = '700 11px "Helvetica Neue", Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(code, hpx + Math.cos(midAng) * (r * 0.58), hpy + Math.sin(midAng) * (r * 0.58));
        }
        ctx.restore();
      });
    }

    // 10. Multi-Floor Staircases
    if (typeof mfState !== 'undefined' && Array.isArray(mfState.stairs)) {
      mfState.stairs.forEach((st) => {
        if (st.fromFloor !== activeFl && st.toFloor !== activeFl) return;
        ctx.save();
        ctx.translate(toX(st.x), toY(st.z));
        ctx.rotate(-(st.rotY || 0));
        const sw = 3.8 * pxPerFt;
        const sl = 10.5 * pxPerFt;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.2;
        ctx.fillRect(-sw * 0.5, -sl * 0.5, sw, sl);
        ctx.strokeRect(-sw * 0.5, -sl * 0.5, sw, sl);
        ctx.lineWidth = 1.1;
        for (let i = 1; i < 14; i++) {
          const ty = -sl * 0.5 + (i / 14) * sl;
          ctx.beginPath(); ctx.moveTo(-sw * 0.5, ty); ctx.lineTo(sw * 0.5, ty); ctx.stroke();
        }
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -sl * 0.38);
        ctx.lineTo(0, sl * 0.38);
        ctx.lineTo(-8, sl * 0.28);
        ctx.moveTo(0, sl * 0.38);
        ctx.lineTo(8, sl * 0.28);
        ctx.stroke();
        ctx.fillStyle = '#000000';
        ctx.font = '700 15px "Helvetica Neue", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.fromFloor === activeFl ? 'UP' : 'DN', 0, -sl * 0.5 - 12);
        ctx.restore();
      });
    }

    // 11. Pure Black-and-White Electrical & Lighting Plan (Lights, Fans, Live Switches 'S', SCM, Exhaust Fans)
    let activeLightCount = 0;
    if (isGroundArch && typeof recessedLightItems !== 'undefined') {
      recessedLightItems.forEach((item) => {
        if (activeFl === 0 && item.group && !item.group.visible) return;
        activeLightCount++;
        const lx = toX(item.wx + ox);
        const ly = toY(item.wz + oz);
        const isFan = item.label === 'Bedroom #1' || item.label === 'Bedroom #2';

        // Switch-leg dashed curve from live wall switch to light (pure monochrome)
        if (item.switchRoot) {
          const sw = item.switchRoot;
          const nx = Math.sin(sw.rotation.y);
          const nz = Math.cos(sw.rotation.y);
          const sx = toX(sw.position.x + nx * 0.55 + ox);
          const sy = toY(sw.position.z + nz * 0.55 + oz);
          const mx = (sx + lx) * 0.5;
          const my = (sy + ly) * 0.5;
          const perpX = -(ly - sy) * 0.14;
          const perpY = (lx - sx) * 0.14;

          ctx.save();
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
          ctx.lineWidth = 0.95;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(mx + perpX, my + perpY, lx, ly);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx, sy, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#000000';
          ctx.font = '700 14px "Helvetica Neue", Arial, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('S', sx, sy + 0.5);
          ctx.restore();
        }

        // Ceiling Light / Fan CAD symbol (pure black & white)
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        if (isFan) {
          for (let b = 0; b < 5; b++) {
            const a = (b * Math.PI * 2) / 5;
            ctx.beginPath();
            ctx.ellipse(lx + Math.cos(a) * 12.5, ly + Math.sin(a) * 12.5, 10, 3.6, a, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(lx, ly, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(lx - 11.5, ly); ctx.lineTo(lx + 11.5, ly);
          ctx.moveTo(lx, ly - 11.5); ctx.lineTo(lx, ly + 11.5);
          ctx.stroke();
        }
        ctx.restore();
      });

      // Original PDF Safety & Mechanical Symbols: SCM (Smoke/CO), Circled '1' (Bath Exhaust), Circled '2' (Kitchen Hood)
      const drawCircledCode = (wx, wz, code, r = 9) => {
        const px = toX(wx + ox), py = toY(wz + oz);
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.35;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#000000';
        ctx.font = `700 ${code.length > 1 ? 8.5 : 11}px "Helvetica Neue", Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(code, px, py + 0.5);
        ctx.restore();
      };
      if (showExisting) {
        drawCircledCode(15.5, -15.5, 'SCM', 10); // Bedroom Hall SCM
        drawCircledCode(5.5, -10.5, 'SCM', 10);  // Bed #2 SCM
        drawCircledCode(5.5, -22.0, 'SCM', 10);  // Bed #1 SCM
        drawCircledCode(15.8, -21.0, '1', 8.5);  // Bath #1 Exhaust Fan
        drawCircledCode(46.2, -20.8, '1', 8.5);  // Bath #2 Exhaust Fan
      }
      if (showProposed) {
        drawCircledCode(52.5, -28.0, 'SCM', 10); // Master Suite SCM
        drawCircledCode(39.6, -9.5, '1', 8.5);   // Powder Rm Exhaust Fan
        drawCircledCode(38.9, -31.8, '2', 8.5);  // Kitchen Exhaust Hood (100 CFM)
      }
    }

    // 12. Original PDF Micro-Callouts (Closets, Built-ins, Fixtures, T.O.W., FP)
    if (isGroundArch) {
      if (showExisting) {
        drawMicroTag(15.4, -3.2, 'EXIST. CL.', 10);
        drawMicroTag(15.4, -9.2, 'EXIST. CL.', 10);
        drawMicroTag(11.1, -21.2, 'EXIST. CL.', 10);
        drawMicroTag(15.2, -15.6, 'EXIST. LIN.', 9.5);
        drawMicroTag(13.8, -24.9, 'K-3322', 8.5, false);
        drawMicroTag(48.6, -17.9, 'K-3322', 8.5, false);
        drawMicroTag(45.5, -16.2, "CH: 7'-0\"", 9.5, false);
      }
      if (showProposed) {
        drawMicroTag(49.2, -9.5, 'PROP. CL.', 10);
        drawMicroTag(41.8, -27.0, 'HIDDEN PANTRY DOOR', 9, true);
        drawMicroTag(61.6, -31.8, 'FP', 11, true);
        drawMicroTag(39.6, -13.2, 'K-3322', 8.5, false);
        drawMicroTag(29.0, -14.7, "T.O.W.: 7'-10\"", 9.5, false);
        drawMicroTag(58.5, -12.6, 'BUILT-IN BOOKSHELVES', 9, false);
      }
    }

    // 13. Room Callouts (EXIST. / PROPOSED, Room Name, Ceiling Height, Exact W × D)
    const HIGH_CEIL_ROOMS = new Set(['Master Suite', 'W.I.C.', 'Office']);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isGroundArch && typeof ROOMS !== 'undefined') {
      ROOMS.forEach((rm) => {
        if (activeFl === 0) {
          if (!rm.prop && !showExisting) return;
          if (rm.prop && !showProposed) return;
        }
        const rx = rm.x / 12 + ox;
        const rz = -rm.y / 12 + oz;
        const px = toX(rx), py = toY(rz);
        const prefix = rm.prop ? 'PROPOSED' : 'EXIST.';
        const ch = HIGH_CEIL_ROOMS.has(rm.name) ? "CH: 10'-0\"" : "CH: 8'-0\"";

        let dimText = '';
        if (typeof getRoomFootprint === 'function') {
          const fp = getRoomFootprint(rm);
          if (fp) dimText = `${formatFtIn(fp.maxX - fp.minX)} × ${formatFtIn(fp.maxZ - fp.minZ)}`;
        }

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.lineWidth = 5.5;

        const compactRoom = rm.name === 'Powder Rm' || rm.name === 'Pantry' || rm.name === 'Bath #1' || rm.name === 'Bath #2';
        ctx.font = `700 ${compactRoom ? 10 : 12}px "Helvetica Neue", Arial, sans-serif`;
        ctx.strokeText(prefix, px, py - (compactRoom ? 16 : 21));
        ctx.fillStyle = '#222222';
        ctx.fillText(prefix, px, py - (compactRoom ? 16 : 21));

        ctx.font = `800 ${compactRoom ? 13 : 17}px "Helvetica Neue", Arial, sans-serif`;
        ctx.strokeText(rm.name.toUpperCase(), px, py - 3);
        ctx.fillStyle = '#000000';
        ctx.fillText(rm.name.toUpperCase(), px, py - 3);

        ctx.font = `600 ${compactRoom ? 9.5 : 11.5}px "Helvetica Neue", Arial, sans-serif`;
        const subLine = (rm.name === 'Rear Deck' || rm.name === 'Covered Porch') ? dimText : `${ch}${dimText ? ' · ' + dimText : ''}`;
        if (subLine) {
          ctx.strokeText(subLine, px, py + (compactRoom ? 10 : 13));
          ctx.fillStyle = '#333333';
          ctx.fillText(subLine, px, py + (compactRoom ? 10 : 13));
        }
        ctx.restore();
      });
    }
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        const px = toX(rm.x + ox), py = toY(rm.z + oz);
        ctx.fillStyle = '#000000';
        ctx.font = '800 18px "Helvetica Neue", Arial, sans-serif';
        ctx.fillText((rm.name || 'ROOM').toUpperCase(), px, py - 8);
        ctx.fillStyle = '#333333';
        ctx.font = '600 13px "Helvetica Neue", Arial, sans-serif';
        ctx.fillText(`CH: 8'-0" · ${formatFtIn(rm.w)} × ${formatFtIn(rm.d)}`, px, py + 12);
      });
    }

    // 14. Full Multi-Tier Exterior & Interior Dimension Chains (Matching Original PDF)
    if (isGroundArch) {
      // NORTH EXTERIOR (Tier 1: sub-segments, Tier 2: 55'-0" rear wing, Tier 3: 63'-2" overall clear above deck)
      const ny1 = toY(-37.75 + oz) - 38;
      const ny2 = toY(-37.75 + oz) - 74;
      const ny3 = toY(-49.6 + oz) - 16;
      drawDimChain(toX(8.17 + ox), ny1, toX(18.67 + ox), ny1, "10'-0\"",
        [toX(8.17 + ox), toY(-37.75 + oz) - 4], [toX(18.67 + ox), toY(-37.75 + oz) - 4], 13);
      drawDimChain(toX(18.67 + ox), ny1, toX(26.50 + ox), ny1, "7'-10\"",
        null, [toX(26.50 + ox), toY(-37.75 + oz) - 4], 13);
      drawDimChain(toX(26.50 + ox), ny1, toX(40.00 + ox), ny1, "13'-6\"",
        null, [toX(40.00 + ox), toY(-37.75 + oz) - 4], 13);
      drawDimChain(toX(40.00 + ox), ny1, toX(46.25 + ox), ny1, "6'-3\"",
        null, [toX(46.25 + ox), toY(-37.75 + oz) - 4], 13);
      drawDimChain(toX(46.25 + ox), ny1, toX(63.17 + ox), ny1, "16'-11\"",
        null, [toX(63.17 + ox), toY(-37.75 + oz) - 4], 13);
      drawDimChain(toX(8.17 + ox), ny2, toX(63.17 + ox), ny2, "55'-0\"",
        [toX(8.17 + ox), ny1 - 8], [toX(63.17 + ox), ny1 - 8], 15);
      drawDimChain(toX(0 + ox), ny3, toX(63.17 + ox), ny3, formatFtIn(63.17),
        [toX(0 + ox), toY(-25.75 + oz) - 4], [toX(63.17 + ox), ny2 - 8], 16);

      // EAST EXTERIOR (Tier 1: 11'-6", 11'-3", 8'-4 1/2", Tier 2: 33'-0")
      const ex1 = toX(63.17 + ox) + 42;
      const ex2 = toX(63.17 + ox) + 88;
      drawDimChain(ex1, toY(-37.75 + oz), ex1, toY(-25.50 + oz), "11'-6\"",
        [toX(63.17 + ox) + 4, toY(-37.75 + oz)], [toX(63.17 + ox) + 4, toY(-25.50 + oz)], 13);
      drawDimChain(ex1, toY(-25.50 + oz), ex1, toY(-13.81 + oz), "11'-3\"",
        null, [toX(63.17 + ox) + 4, toY(-13.81 + oz)], 13);
      drawDimChain(ex1, toY(-13.81 + oz), ex1, toY(-4.75 + oz), "8'-4½\"",
        null, [toX(63.17 + ox) + 4, toY(-4.75 + oz)], 13);
      drawDimChain(ex2, toY(-37.75 + oz), ex2, toY(-4.75 + oz), "33'-0\"",
        [ex1 + 8, toY(-37.75 + oz)], [ex1 + 8, toY(-4.75 + oz)], 15);

      // WEST EXTERIOR (Tier 1: 4-Season 12'-0", Bed #1 12'-0", Bed #2 13'-9", Tier 2: 25'-9")
      const wx1 = toX(0 + ox) - 42;
      const wx2 = toX(0 + ox) - 88;
      drawDimChain(toX(8.17 + ox) - 34, toY(-37.75 + oz), toX(8.17 + ox) - 34, toY(-25.75 + oz), "12'-0\"",
        [toX(8.17 + ox) - 4, toY(-37.75 + oz)], [toX(8.17 + ox) - 4, toY(-25.75 + oz)], 13);
      drawDimChain(wx1, toY(-25.75 + oz), wx1, toY(-13.81 + oz), "12'-0\"",
        [toX(0 + ox) - 4, toY(-25.75 + oz)], [toX(0 + ox) - 4, toY(-13.81 + oz)], 13);
      drawDimChain(wx1, toY(-13.81 + oz), wx1, toY(0 + oz), "13'-9\"",
        null, [toX(0 + ox) - 4, toY(0 + oz)], 13);
      drawDimChain(wx2, toY(-25.75 + oz), wx2, toY(0 + oz), "25'-9\"",
        [wx1 - 8, toY(-25.75 + oz)], [wx1 - 8, toY(0 + oz)], 15);

      // SOUTH EXTERIOR (38'-2" front wall, 7'-0" × 4'-0" porch, 12'-5" Office)
      const sy1 = toY(0 + oz) + 48;
      drawDimChain(toX(0 + ox), sy1, toX(38.17 + ox), sy1, "38'-2\"",
        [toX(0 + ox), toY(0 + oz) + 4], [toX(38.17 + ox), toY(0 + oz) + 4], 15);
      drawDimChain(toX(41.5 + ox), toY(1.2 + oz) + 34, toX(48.2 + ox), toY(1.2 + oz) + 34, "7'-0\"",
        [toX(41.5 + ox), toY(-0.9 + oz) + 4], [toX(48.2 + ox), toY(-0.9 + oz) + 4], 13);
      drawDimChain(toX(48.2 + ox) + 26, toY(-4.75 + oz), toX(48.2 + ox) + 26, toY(-0.9 + oz), "4'-0\"",
        [toX(48.2 + ox) + 4, toY(-4.75 + oz)], [toX(48.2 + ox) + 4, toY(-0.9 + oz)], 12);
      drawDimChain(toX(50.75 + ox), toY(-4.75 + oz) + 48, toX(63.17 + ox), toY(-4.75 + oz) + 48, "12'-5\"",
        [toX(50.75 + ox), toY(-4.75 + oz) + 4], [toX(63.17 + ox), toY(-4.75 + oz) + 4], 14);

      // INTERIOR DIMENSIONS (Kitchen Island, Aisles, Pantry, Living Opening, Foyer)
      if (showProposed) {
        drawDimChain(toX(27.08 + ox), toY(-32.2 + oz), toX(33.92 + ox), toY(-32.2 + oz), "7'-0\"", null, null, 11.5);
        drawDimChain(toX(33.92 + ox), toY(-30.2 + oz), toX(38.0 + ox), toY(-30.2 + oz), "4'-0\"", null, null, 11);
        drawDimChain(toX(30.5 + ox), toY(-35.2 + oz), toX(30.5 + ox), toY(-31.7 + oz), "3'-6\"", null, null, 11);
        drawDimChain(toX(40.38 + ox), toY(-35.6 + oz), toX(45.42 + ox), toY(-35.6 + oz), "5'-0\"", null, null, 11);
        drawDimChain(toX(41.5 + ox), toY(-6.2 + oz), toX(47.8 + ox), toY(-6.2 + oz), "6'-4\"", null, null, 11);
      }
      if (showExisting) {
        drawDimChain(toX(20.25 + ox), toY(-13.8 + oz), toX(28.92 + ox), toY(-13.8 + oz), "8'-8\"", null, null, 11.5);
      }
    }

    // 15. Drawing Title (bottom-center of drawing zone, matching original PDF)
    const dtX = (DRAW_LEFT + DRAW_RIGHT) * 0.5;
    const dtY = DRAW_BOT - 86;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000000';
    ctx.font = '800 30px "Helvetica Neue", Arial, sans-serif';
    const planHeading = `EXISTING & PROPOSED ${flName.toUpperCase()} PLAN`;
    ctx.fillText(planHeading, dtX, dtY - 14);
    const hwTitle = ctx.measureText(planHeading).width * 0.5 + 16;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(dtX - hwTitle, dtY + 4); ctx.lineTo(dtX + hwTitle, dtY + 4); ctx.stroke();
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(dtX - hwTitle, dtY + 9); ctx.lineTo(dtX + hwTitle, dtY + 9); ctx.stroke();
    ctx.font = '700 17px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#222222';
    ctx.fillText(`SCALE: 1/4" = 1'-0"`, dtX, dtY + 28);
    ctx.restore();

    // 16. Graphical Scale Bar (bottom-left)
    const sbX = DRAW_LEFT + 52, sbY = DRAW_BOT - 88;
    const barPx = 20 * pxPerFt;
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(sbX, sbY, barPx, 12);
    for (let seg = 0; seg < 4; seg++) {
      if (seg % 2 === 0) ctx.fillRect(sbX + seg * (barPx / 4), sbY, barPx / 4, 12);
    }
    ctx.font = '700 14px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    [0, 5, 10, 15, 20].forEach((ftVal, idx) => {
      ctx.fillText(`${ftVal}'`, sbX + idx * (barPx / 4), sbY + 28);
    });
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('GRAPHIC SCALE (FEET)', sbX, sbY - 10);
    ctx.restore();

    // 17. North Compass Rose (top-right of drawing zone)
    const nx = DRAW_RIGHT - 78, ny = DRAW_TOP + 92;
    ctx.save();
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(nx, ny, 32, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nx, ny - 29);
    ctx.lineTo(nx - 9, ny + 13);
    ctx.lineTo(nx, ny + 4);
    ctx.lineTo(nx + 9, ny + 13);
    ctx.closePath();
    ctx.fill();
    ctx.font = '800 19px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', nx, ny - 44);
    ctx.restore();

    ctx.restore(); // end drawing zone clip

    // ==================== RIGHT SIDEBAR: TWO COLUMNS MATCHING ORIGINAL PDF ====================
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(LEG_COL_X, DRAW_TOP, LEG_COL_W + TB_COL_W, DRAW_BOT - DRAW_TOP);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(LEG_COL_X, DRAW_TOP); ctx.lineTo(LEG_COL_X, DRAW_BOT);
    ctx.moveTo(TB_COL_X, DRAW_TOP); ctx.lineTo(TB_COL_X, DRAW_BOT);
    ctx.stroke();

    // ----- INNER COLUMN: CONSTRUCTION LEGEND + ELECTRICAL LEGEND + ENERGY CODE TABLE -----
    const lPad = 18;
    const lLeft = LEG_COL_X + lPad;
    const lRight = TB_COL_X - lPad;
    let ly = DRAW_TOP + 26;

    ctx.fillStyle = '#000000';
    ctx.font = '800 16px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CONSTRUCTION LEGEND', LEG_COL_X + LEG_COL_W * 0.5, ly);
    ly += 14;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(LEG_COL_X, ly); ctx.lineTo(TB_COL_X, ly); ctx.stroke();
    ly += 14;
    ctx.font = '700 11px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SYMBOL', lLeft + 14, ly);
    ctx.fillText('DESCRIPTION', lLeft + 104, ly);
    ly += 12;
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(LEG_COL_X, ly); ctx.lineTo(TB_COL_X, ly); ctx.stroke();
    ly += 24;

    const drawLegRow = (drawSw, title, sub1, sub2) => {
      drawSw(lLeft + 4, ly - 10, 80, 20);
      ctx.fillStyle = '#000000';
      ctx.font = '700 11.5px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(title, lLeft + 102, ly - 6);
      ctx.fillStyle = '#333333';
      ctx.font = '500 10.5px "Helvetica Neue", Arial, sans-serif';
      if (sub1) ctx.fillText(sub1, lLeft + 102, ly + 8);
      if (sub2) ctx.fillText(sub2, lLeft + 102, ly + 21);
      ly += sub2 ? 50 : 40;
    };

    drawLegRow((sx, sy, sw, sh) => {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.8;
      ctx.fillRect(sx, sy, sw, sh); ctx.strokeRect(sx, sy, sw, sh);
    }, 'EXISTING WALL TO REMAIN', 'Hollow double-line architectural wall');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.fillStyle = exteriorHatch; ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.2;
      ctx.fillRect(sx, sy, sw, sh); ctx.strokeRect(sx, sy, sw, sh);
    }, 'NEW EXTERIOR / FOUNDATION WALL', '2x6 wood studs @ 16" O.C., R-30 insul.');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.fillStyle = proposedHatch; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.7;
      ctx.fillRect(sx, sy, sw, sh); ctx.strokeRect(sx, sy, sw, sh);
    }, 'NEW INTERIOR PARTITION WALL', '2x4 wood studs @ 16" O.C., 5/8" GWB');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(sx + 16, sy + sh); ctx.lineTo(sx + 16, sy); ctx.stroke();
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(sx + 16, sy + sh, sh, -Math.PI * 0.5, 0); ctx.stroke();
    }, 'HINGED DOOR (e.g. 3068 / 3668)', 'Single leaf w/ 90° swing arc & size code');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.strokeStyle = '#555555'; ctx.lineWidth = 0.9; ctx.strokeRect(sx, sy + 4, sw, sh - 8);
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx + 2, sy + 8); ctx.lineTo(sx + sw * 0.56, sy + 8);
      ctx.moveTo(sx + sw * 0.44, sy + 12); ctx.lineTo(sx + sw - 2, sy + 12);
      ctx.stroke();
    }, 'SLIDING GLASS / BYPASS DOOR', 'Parallel overlapping track panels');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.4;
      ctx.fillRect(sx, sy + 4, sw, sh - 8); ctx.strokeRect(sx, sy + 4, sw, sh - 8);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 9); ctx.lineTo(sx + sw, sy + 9);
      ctx.moveTo(sx, sy + 11); ctx.lineTo(sx + sw, sy + 11);
      ctx.stroke();
    }, 'WINDOW / GLAZING UNIT', 'Triple-line sash (EXIST. / EGRESS)');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.strokeStyle = '#222222'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(sx, sy + 7); ctx.lineTo(sx + sw, sy + 7); ctx.stroke();
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(sx, sy + 15); ctx.lineTo(sx + sw, sy + 15); ctx.stroke();
      ctx.setLineDash([]);
    }, 'CLOSET ROD & SHELF', 'Solid rod, hanger ticks & dashed shelf');

    // ELECTRICAL LEGEND
    ly += 8;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(LEG_COL_X, ly); ctx.lineTo(TB_COL_X, ly); ctx.stroke();
    ly += 20;
    ctx.fillStyle = '#000000';
    ctx.font = '800 16px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ELECTRICAL & LIGHTING LEGEND', LEG_COL_X + LEG_COL_W * 0.5, ly);
    ctx.textAlign = 'left';
    ly += 14;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(LEG_COL_X, ly); ctx.lineTo(TB_COL_X, ly); ctx.stroke();
    ly += 24;

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#000000'; ctx.font = '700 8px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('SCM', cx, cy + 0.5); ctx.textAlign = 'left';
    }, 'SMOKE & CO DETECTOR', 'Hardwired interconnected (RC #R314.4)');

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#000000'; ctx.font = '700 10px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('1', cx, cy + 0.5); ctx.textAlign = 'left';
    }, 'BATH EXHAUST FAN (50 CFM)', 'Ducted to ext., 50 CFM int. / 20 cont.');

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#000000'; ctx.font = '700 10px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('2', cx, cy + 0.5); ctx.textAlign = 'left';
    }, 'KITCHEN EXHAUST HOOD (100 CFM)', 'Ducted to ext. w/ backdraft damper');

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, 7.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12); ctx.stroke();
    }, 'RECESSED CEILING LIGHT', 'Warm 2800K LED downlight');

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 1.2;
      for (let b = 0; b < 5; b++) {
        const a = (b * Math.PI * 2) / 5;
        ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 7, 2.6, a, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.stroke();
    }, 'CEILING FAN W/ LIGHT', 'Bedroom #1 & Bedroom #2');

    drawLegRow((sx, sy, sw, sh) => {
      const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
      ctx.fillStyle = '#000000'; ctx.font = '700 17px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('S', cx, cy + 1); ctx.textAlign = 'left';
    }, 'WALL LIGHT SWITCH (48" AFF)', 'Synced to live 3D switch position');

    drawLegRow((sx, sy, sw, sh) => {
      ctx.strokeStyle = '#333333'; ctx.lineWidth = 1.1; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(sx + 6, sy + sh * 0.75);
      ctx.quadraticCurveTo(sx + sw * 0.5, sy - 2, sx + sw - 6, sy + sh * 0.75); ctx.stroke();
      ctx.setLineDash([]);
    }, 'SWITCH-TO-FIXTURE LEG', 'Control wiring to ceiling fixture');

    // GENERAL ENERGY CODE REFERENCE (IECC)
    ly += 10;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(LEG_COL_X, ly); ctx.lineTo(TB_COL_X, ly); ctx.stroke();
    ly += 20;
    ctx.fillStyle = '#000000';
    ctx.font = '800 12.5px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('ENERGY CODE REFERENCE (IECC)', lLeft, ly);
    ly += 22;
    ctx.font = '600 11px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#222222';
    const energyRows = [
      'NOTE: ALL BATH, KITCHEN & SINK OUTLETS SHALL BE GFCI.',
      'NOTE: ALL ITEMS EXISTING TO REMAIN UNLESS NOTED.',
      'VERTICAL FENESTRATION U-FACTOR (MAX) ........... 0.27',
      'GLAZED FENESTRATION SHGC (MAX) ................... 0.40',
      'ROOF / CEILING INSULATION (MIN) ................... R-49',
      'FLOOR INSULATION (MIN) ................................. R-30',
      'WOOD FRAME WALL INSULATION (MIN) .............. R-30',
      'BASEMENT EXTERIOR WALL (MIN) .................... R-19',
      'SLAB R-VALUE & DEPTH (4\' PERIM.) ................. R-10'
    ];
    energyRows.forEach((row) => {
      ctx.fillText(row, lLeft, ly);
      ly += 21;
    });

    // ----- OUTER RIGHT COLUMN: TITLE BLOCK MATCHING ORIGINAL PDF -----
    const tLeft = TB_COL_X + 18;
    const tRight = BP_W - FRAME_IN - 18;
    const tMid = TB_COL_X + TB_COL_W * 0.5;
    let ty = DRAW_TOP;

    // Logo / Firm Header
    ctx.fillStyle = '#000000';
    ctx.fillRect(TB_COL_X + 16, ty + 18, TB_COL_W - 32, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('3D HOME PLAN', tMid, ty + 48);
    ctx.font = '700 12px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('ARCHITECTURAL CAD · LIVE 3D PLAN', tMid, ty + 74);

    ty += 116;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(TB_COL_X, ty); ctx.lineTo(BP_W - FRAME_IN, ty); ctx.stroke();

    // Revisions Table (like original PDF)
    ty += 18;
    ctx.fillStyle = '#000000';
    ctx.font = '800 12px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('REVISIONS', tLeft, ty);
    ctx.fillText('DATE', TB_COL_X + 210, ty);
    ctx.fillText('BY', TB_COL_X + 320, ty);
    ty += 12;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(TB_COL_X, ty); ctx.lineTo(BP_W - FRAME_IN, ty); ctx.stroke();
    const revBot = ty + 260;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(TB_COL_X + 200, ty - 28); ctx.lineTo(TB_COL_X + 200, revBot);
    ctx.moveTo(TB_COL_X + 310, ty - 28); ctx.lineTo(TB_COL_X + 310, revBot);
    ctx.stroke();
    const todayStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
    ctx.fillStyle = '#222222';
    ctx.font = '600 11.5px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('1. LIVE 3D MODEL SYNC', tLeft, ty + 24);
    ctx.fillText(todayStr, TB_COL_X + 208, ty + 24);
    ctx.fillText('3D', TB_COL_X + 322, ty + 24);
    ty = revBot;

    const phasesLabel = [showExisting ? 'EXISTING' : null, showProposed ? 'PROPOSED' : null].filter(Boolean).join(' + ') || 'NONE';

    const drawTbBox = (height, label, lines, bigIdx = 0) => {
      ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(TB_COL_X, ty); ctx.lineTo(BP_W - FRAME_IN, ty); ctx.stroke();
      ctx.fillStyle = '#444444';
      ctx.font = '700 11px "Helvetica Neue", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, tLeft, ty + 18);
      let ly2 = ty + 48;
      lines.forEach((txt, idx) => {
        ctx.fillStyle = '#000000';
        ctx.font = idx === bigIdx ? '800 18px "Helvetica Neue", Arial, sans-serif' : '700 14px "Helvetica Neue", Arial, sans-serif';
        ctx.fillText(txt, tLeft, ly2);
        ly2 += 24;
      });
      ty += height;
    };

    drawTbBox(130, 'DRAWING TITLE:', ['EXIST. & PROPOSED', `${flName.toUpperCase()} PLAN`], 0);
    drawTbBox(150, 'PROJECT:', ['RESIDENTIAL FLOOR PLAN', 'INTERACTIVE 3D MODEL', 'LIVE CAD EXPORT'], 0);
    drawTbBox(150, 'LIVE MODEL SUMMARY:', [
      `FLOOR: ${flTitle.toUpperCase()}`,
      `PHASES: ${phasesLabel}`,
      `LIGHTS: ${activeLightCount} · ITEMS: ${visibleItemCount}`
    ], -1);

    // Seal & Notes Box
    const bottomGridH = 220;
    const sealBot = DRAW_BOT - bottomGridH;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(TB_COL_X, ty); ctx.lineTo(BP_W - FRAME_IN, ty); ctx.stroke();
    ctx.fillStyle = '#444444';
    ctx.font = '700 11px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('ARCHITECTURAL NOTES / SEAL:', tLeft, ty + 20);
    ctx.fillStyle = '#333333';
    ctx.font = '500 11px "Helvetica Neue", Arial, sans-serif';
    const legalLines = [
      'GENERATED DIRECTLY FROM LIVE 3D',
      'ARCHITECTURAL MODEL. ALL WALLS,',
      'WINDOWS, SLIDING & HINGED DOORS,',
      'FIXTURES, FURNITURE & LIGHT',
      'SWITCHES REFLECT CURRENT LAYOUT.',
      'VERIFY ALL DIMENSIONS ON SITE.'
    ];
    let nY = ty + 52;
    legalLines.forEach((ln) => { ctx.fillText(ln, tLeft, nY); nY += 20; });

    // Bottom Date / Project No / Scale / Big DWG NO Grid
    ty = sealBot;
    const splitX = TB_COL_X + TB_COL_W * 0.52;
    ctx.strokeStyle = '#000000'; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(TB_COL_X, ty); ctx.lineTo(BP_W - FRAME_IN, ty);
    ctx.moveTo(splitX, ty); ctx.lineTo(splitX, DRAW_BOT);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(TB_COL_X, ty + 73); ctx.lineTo(splitX, ty + 73);
    ctx.moveTo(TB_COL_X, ty + 146); ctx.lineTo(splitX, ty + 146);
    ctx.stroke();

    const drawMetaCell = (y0, lbl, val) => {
      ctx.fillStyle = '#444444'; ctx.font = '700 10.5px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(lbl, tLeft, y0 + 18);
      ctx.fillStyle = '#000000'; ctx.font = '800 16px "Helvetica Neue", Arial, sans-serif';
      ctx.fillText(val, tLeft, y0 + 48);
    };
    drawMetaCell(ty, 'DATE:', todayStr);
    drawMetaCell(ty + 73, 'PROJECT NO.:', '3D-01');
    drawMetaCell(ty + 146, 'SCALE:', `1/4" = 1'-0"`);

    const sheetNo = activeFl === 0 ? 'A-101' : (activeFl < 0 ? `A-100B${Math.abs(activeFl)}` : `A-10${activeFl + 1}`);
    ctx.fillStyle = '#444444';
    ctx.font = '700 12px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DWG. NO.:', (splitX + BP_W - FRAME_IN) * 0.5, ty + 28);
    ctx.fillStyle = '#000000';
    ctx.font = '900 54px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(sheetNo, (splitX + BP_W - FRAME_IN) * 0.5, ty + 122);
    ctx.restore();

    // 18. Double Architectural Outer Sheet Frame
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 5;
    ctx.strokeRect(FRAME_OUT, FRAME_OUT, BP_W - FRAME_OUT * 2, BP_H - FRAME_OUT * 2);
    ctx.lineWidth = 2.0;
    ctx.strokeRect(FRAME_IN, FRAME_IN, BP_W - FRAME_IN * 2, BP_H - FRAME_IN * 2);

    return { canvas, flTitle, sheetNo };
  }

  // ==================== Live Preview Card & Click-to-Zoom Lightbox ====================
  const bpCardEl = document.getElementById('blueprint-preview-card');
  const bpCanvasEl = document.getElementById('blueprint-preview-canvas');
  const bpTitleEl = document.getElementById('blueprint-preview-title');
  const bpShowBtn = document.getElementById('btn-bp-preview-show');
  const bpMinBtn = document.getElementById('btn-bp-preview-hide');
  const bpDlBtn = document.getElementById('btn-bp-preview-dl');
  const bpZoomModal = document.getElementById('bp-zoom-modal');
  const bpZoomImg = document.getElementById('bp-zoom-img');
  const bpZoomTitle = document.getElementById('bp-zoom-title');
  const bpZoomClose = document.getElementById('btn-bp-zoom-close');
  const bpZoomDl = document.getElementById('btn-bp-zoom-dl');
  let bpMinimized = false;
  let bpRefreshTimer = null;

  function syncBlueprintPreviewVisibility() {
    if (!bpCardEl || !bpShowBtn) return;
    const inspectorOpen = document.getElementById('furn-inspector') && document.getElementById('furn-inspector').classList.contains('open');
    const hideAll = (typeof mode !== 'undefined' && (mode === 'walk' || mode === 'cost')) || inspectorOpen;
    bpCardEl.classList.toggle('hidden', hideAll || bpMinimized);
    bpShowBtn.classList.toggle('visible', !hideAll && bpMinimized);
  }

  function updateBlueprintPreview() {
    if (!bpCanvasEl || !bpCardEl) return;
    syncBlueprintPreviewVisibility();
    if (bpCardEl.classList.contains('hidden')) return;
    try {
      const { canvas, flTitle, sheetNo } = renderBlueprintCanvas();
      const ctx = bpCanvasEl.getContext('2d');
      ctx.clearRect(0, 0, bpCanvasEl.width, bpCanvasEl.height);
      ctx.drawImage(canvas, 0, 0, bpCanvasEl.width, bpCanvasEl.height);
      if (bpTitleEl) bpTitleEl.textContent = `Blueprint · ${sheetNo} · ${flTitle}`;
    } catch (_) {}
  }

  function openBlueprintZoom() {
    if (!bpZoomModal || !bpZoomImg) { exportBlueprintPNG(); return; }
    try {
      const { canvas, flTitle, sheetNo } = renderBlueprintCanvas();
      bpZoomImg.src = canvas.toDataURL('image/png');
      if (bpZoomTitle) bpZoomTitle.textContent = `Architectural CAD Blueprint · ${sheetNo} · ${flTitle}`;
      bpZoomModal.classList.add('open');
      bpZoomModal.setAttribute('aria-hidden', 'false');
    } catch (_) {}
  }

  function closeBlueprintZoom() {
    if (!bpZoomModal) return;
    bpZoomModal.classList.remove('open');
    bpZoomModal.setAttribute('aria-hidden', 'true');
  }

  function scheduleBlueprintPreviewUpdate() {
    clearTimeout(bpRefreshTimer);
    bpRefreshTimer = setTimeout(updateBlueprintPreview, 120);
  }

  function exportBlueprintPNG() {
    try {
      const { canvas, flTitle } = renderBlueprintCanvas();
      const slug = flTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const filename = `Home_3D_Blueprint_${slug}.png`;
      if (canvas.toBlob) {
        canvas.toBlob((blob) => {
          if (!blob) return;
          if (typeof triggerBlobDownload === 'function') {
            triggerBlobDownload(blob, filename);
          } else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url; a.download = filename;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }
        }, 'image/png');
      } else {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
      }
      if (typeof showToast === 'function') showToast(`Exported Black & White CAD Blueprint (${flTitle})`);
    } catch (err) {
      console.error('Blueprint export error:', err);
      if (typeof showToast === 'function') showToast('Blueprint export failed');
    }
  }

  const btn = document.getElementById('btn-export-blueprint');
  if (btn) btn.addEventListener('click', exportBlueprintPNG);
  if (bpDlBtn) bpDlBtn.addEventListener('click', exportBlueprintPNG);
  if (bpZoomDl) bpZoomDl.addEventListener('click', exportBlueprintPNG);
  if (bpZoomClose) bpZoomClose.addEventListener('click', closeBlueprintZoom);
  if (bpZoomModal) {
    bpZoomModal.addEventListener('click', (e) => {
      if (e.target === bpZoomModal) closeBlueprintZoom();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && bpZoomModal && bpZoomModal.classList.contains('open')) {
      closeBlueprintZoom();
    }
  });
  if (bpMinBtn) {
    bpMinBtn.addEventListener('click', () => {
      bpMinimized = true;
      syncBlueprintPreviewVisibility();
    });
  }
  if (bpShowBtn) {
    bpShowBtn.addEventListener('click', () => {
      bpMinimized = false;
      updateBlueprintPreview();
    });
  }
  if (bpCanvasEl) bpCanvasEl.addEventListener('click', openBlueprintZoom);

  ['tag-existing', 'tag-proposed', 'tag-furniture'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', scheduleBlueprintPreviewUpdate);
  });
  window.addEventListener('pointerup', scheduleBlueprintPreviewUpdate);
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#mode-bar, #mf-bar, #furn-inspector, #catalog-modal')) {
      scheduleBlueprintPreviewUpdate();
    }
  });

  window.exportBlueprintPNG = exportBlueprintPNG;
  window.updateBlueprintPreview = updateBlueprintPreview;
  window.refreshBlueprintPreview = updateBlueprintPreview;
  window.syncBlueprintPreviewVisibility = syncBlueprintPreviewVisibility;

  setTimeout(updateBlueprintPreview, 450);
})();
