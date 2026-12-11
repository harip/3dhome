// ==================== 2D Architectural Cyanotype Blueprint Exporter ====================
// Renders a high-resolution (3000 x 2100 px) scaled architectural blueprint PNG of the active floor
// (walls, door swing arcs, stairs, live edited furniture footprints, room labels, dimensions,
// North compass rose, graphical scale bar, and architectural title block).

(function initBlueprintExporter() {
  const BP_W = 3000;
  const BP_H = 2100;

  function formatFtIn(ft) {
    const abs = Math.abs(ft);
    let wholeFt = Math.floor(abs);
    let inches = Math.round((abs - wholeFt) * 12);
    if (inches === 12) { wholeFt += 1; inches = 0; }
    return `${wholeFt}'-${inches}"`;
  }

  function renderBlueprintCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = BP_W;
    canvas.height = BP_H;
    const ctx = canvas.getContext('2d');

    // Determine active floor & geometry sources
    const activeFl = (typeof mfState !== 'undefined' && mfState.viewMode === 'single') ? mfState.activeFloor : 0;
    const flRec = (typeof mfState !== 'undefined' && mfState.floors) ? mfState.floors.get(activeFl) : null;
    const isGroundArch = activeFl === 0 || (flRec && flRec.copiedGroundArch);
    const ox = (flRec && activeFl !== 0) ? (flRec.offsetX || 0) : 0;
    const oz = (flRec && activeFl !== 0) ? (flRec.offsetZ || 0) : 0;
    const flTitle = typeof getFloorTitle === 'function' ? `${getFloorTitle(activeFl)} (${activeFl})` : 'Ground Floor (0)';

    const showExisting = document.getElementById('tag-existing') ? document.getElementById('tag-existing').checked : true;
    const showProposed = document.getElementById('tag-proposed') ? document.getElementById('tag-proposed').checked : true;
    const showFurniture = document.getElementById('tag-furniture') ? document.getElementById('tag-furniture').checked : true;

    // 1. Classic Prussian-blue cyanotype background
    const bgGrad = ctx.createRadialGradient(BP_W * 0.5, BP_H * 0.45, 200, BP_W * 0.5, BP_H * 0.5, BP_W * 0.72);
    bgGrad.addColorStop(0, '#0e4b92');
    bgGrad.addColorStop(1, '#082f63');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, BP_W, BP_H);

    // 2. Compute world bounding box of active floor (in feet: X right, Z down)
    let minX = -2, maxX = 65, minZ = -40, maxZ = 2;
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        minX = Math.min(minX, rm.x + ox - rm.w * 0.5 - 2);
        maxX = Math.max(maxX, rm.x + ox + rm.w * 0.5 + 2);
        minZ = Math.min(minZ, rm.z + oz - rm.d * 0.5 - 2);
        maxZ = Math.max(maxZ, rm.z + oz + rm.d * 0.5 + 2);
      });
    }
    const worldW = Math.max(20, maxX - minX);
    const worldD = Math.max(20, maxZ - minZ);

    // Drawing viewport inside architectural border (leaving room for title block bottom-right)
    const padL = 175, padR = 175, padT = 175, padB = 270;
    const drawW = BP_W - padL - padR;
    const drawH = BP_H - padT - padB;
    const pxPerFt = Math.min(drawW / worldW, drawH / worldD);
    const originX = padL + (drawW - worldW * pxPerFt) * 0.5 - minX * pxPerFt;
    const originY = padT + (drawH - worldD * pxPerFt) * 0.5 - minZ * pxPerFt;

    const toX = (wx) => originX + wx * pxPerFt;
    const toY = (wz) => originY + wz * pxPerFt;

    // 3. Subtle 1-foot & 5-foot technical blueprint grid inside outer border
    ctx.save();
    ctx.beginPath();
    ctx.rect(56, 56, BP_W - 112, BP_H - 112);
    ctx.clip();
    const gStartX = Math.floor((56 - originX) / pxPerFt);
    const gEndX = Math.ceil((BP_W - 56 - originX) / pxPerFt);
    const gStartZ = Math.floor((56 - originY) / pxPerFt);
    const gEndZ = Math.ceil((BP_H - 56 - originY) / pxPerFt);

    for (let gx = gStartX; gx <= gEndX; gx++) {
      const px = toX(gx);
      ctx.strokeStyle = (gx % 5 === 0) ? 'rgba(186, 224, 255, 0.16)' : 'rgba(186, 224, 255, 0.06)';
      ctx.lineWidth = (gx % 5 === 0) ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(px, 56); ctx.lineTo(px, BP_H - 56); ctx.stroke();
    }
    for (let gz = gStartZ; gz <= gEndZ; gz++) {
      const py = toY(gz);
      ctx.strokeStyle = (gz % 5 === 0) ? 'rgba(186, 224, 255, 0.16)' : 'rgba(186, 224, 255, 0.06)';
      ctx.lineWidth = (gz % 5 === 0) ? 1.4 : 0.8;
      ctx.beginPath(); ctx.moveTo(56, py); ctx.lineTo(BP_W - 56, py); ctx.stroke();
    }
    ctx.restore();

    // 4. Floor footprint shading (subtle translucent tint so interior rooms stand out)
    const shellSlabs = (typeof HOUSE_SHELL_SLABS !== 'undefined') ? HOUSE_SHELL_SLABS : [
      [0.00, 38.17, -25.75,  0.00],
      [8.17, 63.17, -37.75, -25.75],
      [38.17, 63.17, -25.75, -4.75]
    ];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    shellSlabs.forEach(([x0, x1, z0, z1]) => {
      ctx.fillRect(toX(x0 + ox), toY(z0 + oz), (x1 - x0) * pxPerFt, (z1 - z0) * pxPerFt);
    });
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        ctx.fillRect(toX(rm.x + ox - rm.w * 0.5), toY(rm.z + oz - rm.d * 0.5), rm.w * pxPerFt, rm.d * pxPerFt);
      });
    }

    // 5. Furniture & Fixture outlines (live edited positions, rotations, and scales!)
    if (showFurniture && typeof furnitureMap !== 'undefined') {
      furnitureMap.forEach((grp) => {
        if (!grp.visible || grp.userData.userHidden) return;
        const onThisFloor = activeFl === 0
          ? !grp.userData.isFloorCustomItem
          : (grp.userData.isFloorCustomItem && grp.userData.floorNum === activeFl);
        if (!onThisFloor) return;

        const subBoxes = grp.userData.localSubBoxes;
        const gx = grp.position.x, gz = grp.position.z;
        const ry = grp.rotation.y || 0;
        const sx = grp.scale.x || 1, sz = grp.scale.z || 1;

        ctx.save();
        ctx.translate(toX(gx), toY(gz));
        ctx.rotate(-ry);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.fillStyle = 'rgba(186, 230, 253, 0.11)';
        ctx.lineWidth = 1.6;

        if (Array.isArray(subBoxes) && subBoxes.length > 0) {
          let fx0 = Infinity, fx1 = -Infinity, fz0 = Infinity, fz1 = -Infinity;
          for (let i = 0; i < subBoxes.length; i++) {
            const sb = subBoxes[i];
            if (sb.minX < fx0) fx0 = sb.minX;
            if (sb.maxX > fx1) fx1 = sb.maxX;
            if (sb.minZ < fz0) fz0 = sb.minZ;
            if (sb.maxZ > fz1) fz1 = sb.maxZ;
          }
          if (Number.isFinite(fx0)) {
            const rw = (fx1 - fx0) * sx * pxPerFt;
            const rd = (fz1 - fz0) * sz * pxPerFt;
            ctx.fillRect(fx0 * sx * pxPerFt, fz0 * sz * pxPerFt, rw, rd);
            ctx.strokeRect(fx0 * sx * pxPerFt, fz0 * sz * pxPerFt, rw, rd);
          }
        }
        ctx.restore();
      });
    }

    // 6. Architectural Walls (crisp solid white wall poché + diagonal hatch)
    const wallList = [];
    if (isGroundArch && typeof AVATAR_OBS !== 'undefined') {
      for (let i = 0; i < AVATAR_OBS.length; i++) {
        const b = AVATAR_OBS[i];
        const cx = (b[0] + b[1]) * 0.5, cz = (b[2] + b[3]) * 0.5;
        if (activeFl === 0 && typeof getPhaseForXZ === 'function') {
          const ph = getPhaseForXZ(cx, cz);
          if (ph === 'existing' && !showExisting) continue;
          if (ph === 'proposed' && !showProposed) continue;
        }
        // Only draw full-height architectural walls (top >= 6.5 ft)
        const topY = b.length >= 5 ? b[4] : 8.0;
        if (topY < 6.5) continue;
        wallList.push([b[0] + ox, b[1] + ox, b[2] + oz, b[3] + oz]);
      }
    } else if (typeof HOUSE_SHELL_WALLS !== 'undefined') {
      HOUSE_SHELL_WALLS.forEach(([x0, x1, z0, z1]) => {
        wallList.push([x0 + ox, x1 + ox, z0 + oz, z1 + oz]);
      });
    }
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        const rx = rm.x + ox, rz = rm.z + oz, hw = rm.w * 0.5, hd = rm.d * 0.5, t = 0.45;
        wallList.push(
          [rx - hw, rx + hw, rz - hd, rz - hd + t],
          [rx - hw, rx - hw + t, rz - hd, rz + hd],
          [rx + hw - t, rx + hw, rz - hd, rz + hd],
          [rx - hw, rx - 2.0, rz + hd - t, rz + hd],
          [rx + 2.0, rx + hw, rz + hd - t, rz + hd]
        );
      });
    }

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.0;
    wallList.forEach(([x0, x1, z0, z1]) => {
      const px = toX(x0), py = toY(z0);
      const pw = Math.max(4, (x1 - x0) * pxPerFt);
      const ph = Math.max(4, (z1 - z0) * pxPerFt);
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeRect(px, py, pw, ph);
    });

    // 7. Architectural Door Swing Arcs (Ground Floor / copied floors)
    if (isGroundArch && typeof doorObstacles !== 'undefined') {
      ctx.save();
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2.2;
      doorObstacles.forEach((d) => {
        if (!d.box) return;
        const [x0, x1, z0, z1] = d.box;
        const w = x1 - x0, dep = z1 - z0;
        const span = Math.max(w, dep);
        if (span < 1.5 || span > 7.5) return;
        const px0 = toX(x0 + ox), py0 = toY(z0 + oz);
        const r = span * pxPerFt;
        // Door leaf line + dashed quarter-circle architectural swing arc
        ctx.setLineDash([]);
        ctx.beginPath();
        if (w >= dep) {
          ctx.moveTo(px0, py0);
          ctx.lineTo(px0, py0 + r);
          ctx.stroke();
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(px0, py0, r, 0, Math.PI * 0.5);
          ctx.stroke();
        } else {
          ctx.moveTo(px0, py0);
          ctx.lineTo(px0 + r, py0);
          ctx.stroke();
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(px0, py0, r, 0, Math.PI * 0.5);
          ctx.stroke();
        }
      });
      ctx.restore();
    }

    // 8. Staircases connecting to/from this floor (architectural tread lines + UP/DN arrow)
    if (typeof mfState !== 'undefined' && Array.isArray(mfState.stairs)) {
      mfState.stairs.forEach((st) => {
        if (st.fromFloor !== activeFl && st.toFloor !== activeFl) return;
        ctx.save();
        ctx.translate(toX(st.x), toY(st.z));
        ctx.rotate(-(st.rotY || 0));
        const sw = 3.8 * pxPerFt;
        const sl = 10.5 * pxPerFt;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.fillRect(-sw * 0.5, -sl * 0.5, sw, sl);
        ctx.strokeRect(-sw * 0.5, -sl * 0.5, sw, sl);
        ctx.lineWidth = 1.4;
        for (let i = 1; i < 14; i++) {
          const ty = -sl * 0.5 + (i / 14) * sl;
          ctx.beginPath(); ctx.moveTo(-sw * 0.5, ty); ctx.lineTo(sw * 0.5, ty); ctx.stroke();
        }
        // Center direction arrow
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(0, -sl * 0.38);
        ctx.lineTo(0, sl * 0.38);
        ctx.lineTo(-10, sl * 0.28);
        ctx.moveTo(0, sl * 0.38);
        ctx.lineTo(10, sl * 0.28);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(st.fromFloor === activeFl ? 'UP' : 'DN', 0, -sl * 0.5 - 12);
        ctx.restore();
      });
    }

    // 9. Room Labels & Dimensions
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isGroundArch && typeof ROOM_LABELS !== 'undefined') {
      ROOM_LABELS.forEach((rm) => {
        const [rx, , rz] = rm.pos;
        const px = toX(rx + ox), py = toY(rz + oz);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px "Courier New", monospace';
        ctx.fillText(rm.name.toUpperCase(), px, py - 10);
        if (typeof getRoomFootprint === 'function') {
          const fp = getRoomFootprint(rm);
          if (fp) {
            const rw = fp.maxX - fp.minX;
            const rd = fp.maxZ - fp.minZ;
            ctx.fillStyle = '#bae6fd';
            ctx.font = '600 18px "Courier New", monospace';
            ctx.fillText(`${formatFtIn(rw)} × ${formatFtIn(rd)}`, px, py + 15);
          }
        }
      });
    }
    if (flRec && Array.isArray(flRec.rooms)) {
      flRec.rooms.forEach((rm) => {
        const px = toX(rm.x + ox), py = toY(rm.z + oz);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px "Courier New", monospace';
        ctx.fillText((rm.name || 'ROOM').toUpperCase(), px, py - 10);
        ctx.fillStyle = '#bae6fd';
        ctx.font = '600 18px "Courier New", monospace';
        ctx.fillText(`${formatFtIn(rm.w)} × ${formatFtIn(rm.d)}`, px, py + 15);
      });
    }

    // 10. Overall Exterior Architectural Dimension Chains (North, South, West, East)
    function drawDimLine(x1, y1, x2, y2, label) {
      ctx.save();
      ctx.strokeStyle = '#7dd3fc';
      ctx.fillStyle = '#e0f2fe';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      // Architectural 45-degree tick marks at both ends
      const tick = 10;
      ctx.beginPath();
      ctx.moveTo(x1 - tick, y1 + tick); ctx.lineTo(x1 + tick, y1 - tick);
      ctx.moveTo(x2 - tick, y2 + tick); ctx.lineTo(x2 + tick, y2 - tick);
      ctx.stroke();
      const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
      ctx.font = 'bold 22px "Courier New", monospace';
      const tw = ctx.measureText(label).width + 18;
      ctx.fillStyle = '#0b3c78';
      ctx.fillRect(mx - tw * 0.5, my - 15, tw, 30);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my);
      ctx.restore();
    }
    drawDimLine(toX(0 + ox), toY(-37.75 + oz) - 52, toX(63.17 + ox), toY(-37.75 + oz) - 52, formatFtIn(63.17));
    drawDimLine(toX(0 + ox), toY(0 + oz) + 52, toX(38.17 + ox), toY(0 + oz) + 52, formatFtIn(38.17));
    drawDimLine(toX(63.17 + ox) + 56, toY(-37.75 + oz), toX(63.17 + ox) + 56, toY(-4.75 + oz), formatFtIn(33.0));
    drawDimLine(toX(0 + ox) - 56, toY(-25.75 + oz), toX(0 + ox) - 56, toY(0 + oz), formatFtIn(25.75));

    // 11. Double Architectural Border Frame
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, BP_W - 84, BP_H - 84);
    ctx.lineWidth = 2.2;
    ctx.strokeRect(56, 56, BP_W - 112, BP_H - 112);

    // 12. North Compass Rose (top-right inside frame)
    const nx = BP_W - 165, ny = 175;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(nx, ny, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(nx, ny - 44);
    ctx.lineTo(nx - 14, ny + 18);
    ctx.lineTo(nx, ny + 4);
    ctx.lineTo(nx + 14, ny + 18);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', nx, ny - 64);
    ctx.restore();

    // 13. Graphical Scale Bar (bottom-left inside frame)
    const sbX = 110, sbY = BP_H - 135;
    const barFeet = 20;
    const barPx = barFeet * pxPerFt;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.strokeRect(sbX, sbY, barPx, 16);
    for (let seg = 0; seg < 4; seg++) {
      if (seg % 2 === 0) ctx.fillRect(sbX + seg * (barPx / 4), sbY, barPx / 4, 16);
    }
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.textAlign = 'center';
    [0, 5, 10, 15, 20].forEach((ftVal, idx) => {
      ctx.fillText(`${ftVal}'`, sbX + idx * (barPx / 4), sbY + 38);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText('GRAPHIC SCALE (FEET)', sbX, sbY - 16);
    ctx.restore();

    // 14. Architectural Title Block (bottom-right inside frame)
    const tbW = 920, tbH = 190;
    const tbX = BP_W - 56 - tbW, tbY = BP_H - 56 - tbH;
    ctx.save();
    ctx.fillStyle = '#072a57';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.fillRect(tbX, tbY, tbW, tbH);
    ctx.strokeRect(tbX, tbY, tbW, tbH);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(tbX, tbY + 74); ctx.lineTo(tbX + tbW, tbY + 74);
    ctx.moveTo(tbX, tbY + 132); ctx.lineTo(tbX + tbW, tbY + 132);
    ctx.moveTo(tbX + 490, tbY + 74); ctx.lineTo(tbX + 490, tbY + tbH);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px "Courier New", monospace';
    const propTitle = (window.MODEL_DATA && window.MODEL_DATA.title) ? window.MODEL_DATA.title : '24 PARKWAY RD — ARCHITECTURAL PLAN';
    ctx.fillText(propTitle.toUpperCase(), tbX + 24, tbY + 38);

    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.fillText(`SHEET: ${flTitle.toUpperCase()}`, tbX + 24, tbY + 104);
    const phases = [showExisting ? 'EXISTING' : null, showProposed ? 'PROPOSED' : null].filter(Boolean).join(' + ') || 'NONE';
    ctx.fillText(`PHASES: ${phases}`, tbX + 24, tbY + 162);

    const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    ctx.fillText(`DATE: ${dateStr.toUpperCase()}`, tbX + 514, tbY + 104);
    ctx.fillText(`SCALE: ${pxPerFt.toFixed(1)} PX/FT · A-101`, tbX + 514, tbY + 162);
    ctx.restore();

    return { canvas, flTitle };
  }

  // Bottom-Left Live Blueprint Preview Card
  const bpCardEl = document.getElementById('blueprint-preview-card');
  const bpCanvasEl = document.getElementById('blueprint-preview-canvas');
  const bpTitleEl = document.getElementById('blueprint-preview-title');
  const bpShowBtn = document.getElementById('btn-bp-preview-show');
  const bpHideBtn = document.getElementById('btn-bp-preview-hide');
  const bpDlBtn = document.getElementById('btn-bp-preview-dl');
  let bpUserCollapsed = false;

  function syncBlueprintPreviewVisibility() {
    if (!bpCardEl || !bpShowBtn) return;
    const inOtherMode = (typeof mode !== 'undefined' && (mode === 'walk' || mode === 'cost'));
    const inspOpen = document.getElementById('furn-inspector') && document.getElementById('furn-inspector').classList.contains('open');
    const shouldSuppress = inOtherMode || inspOpen;
    bpCardEl.classList.toggle('hidden', shouldSuppress || bpUserCollapsed);
    bpShowBtn.classList.toggle('visible', !shouldSuppress && bpUserCollapsed);
  }

  function refreshBlueprintPreview() {
    if (!bpCanvasEl) return;
    const { canvas, flTitle } = renderBlueprintCanvas();
    const pCtx = bpCanvasEl.getContext('2d');
    pCtx.clearRect(0, 0, bpCanvasEl.width, bpCanvasEl.height);
    pCtx.drawImage(canvas, 0, 0, bpCanvasEl.width, bpCanvasEl.height);
    if (bpTitleEl) bpTitleEl.textContent = `📐 Blueprint · ${flTitle}`;
    syncBlueprintPreviewVisibility();
  }

  function exportBlueprintPNG() {
    const { canvas, flTitle } = renderBlueprintCanvas();
    // Keep bottom-left preview synced with the exported sheet
    if (bpCanvasEl) {
      const pCtx = bpCanvasEl.getContext('2d');
      pCtx.clearRect(0, 0, bpCanvasEl.width, bpCanvasEl.height);
      pCtx.drawImage(canvas, 0, 0, bpCanvasEl.width, bpCanvasEl.height);
      if (bpTitleEl) bpTitleEl.textContent = `📐 Blueprint · ${flTitle}`;
    }
    const slug = flTitle.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '');
    const filename = `24_Parkway_Rd_${slug}_Blueprint.png`;
    canvas.toBlob((blob) => {
      if (!blob) return;
      if (typeof triggerBlobDownload === 'function') {
        triggerBlobDownload(blob, filename);
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }
      if (typeof showToast === 'function') showToast(`Exported ${filename}`);
    }, 'image/png');
  }

  if (bpHideBtn) bpHideBtn.onclick = () => { bpUserCollapsed = true; syncBlueprintPreviewVisibility(); };
  if (bpShowBtn) bpShowBtn.onclick = () => { bpUserCollapsed = false; refreshBlueprintPreview(); };
  if (bpDlBtn) bpDlBtn.onclick = exportBlueprintPNG;
  if (bpCanvasEl) bpCanvasEl.onclick = refreshBlueprintPreview;

  // Render initial preview after startup restore & keep synced on layer/floor/layout changes
  setTimeout(refreshBlueprintPreview, 250);
  ['tag-existing', 'tag-proposed', 'tag-furniture'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => setTimeout(refreshBlueprintPreview, 40));
  });
  setInterval(syncBlueprintPreviewVisibility, 350);

  window.exportBlueprintPNG = exportBlueprintPNG;
  window.refreshBlueprintPreview = refreshBlueprintPreview;
  const bpBtn = document.getElementById('btn-export-blueprint');
  if (bpBtn) bpBtn.onclick = exportBlueprintPNG;
})();
