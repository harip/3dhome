// ==================== Interactive Upright Piano: Authentic Für Elise (WoO 59) ====================
// Plays the full un-simplified 1888 Breitkopf & Härtel score (905 notes from window.FUR_ELISE_SCORE)
// with real dynamics (pp/p/cresc./mf/f/sf/dim.), staccato, accents, multi-finger chords, 2-bone Arm & Leg IK,
// 4-page CanvasTexture sheet music with live playhead, and draggable progress slider HUD.

(function initPianoModule() {
  const SCORE = window.FUR_ELISE_SCORE || {
    sixteenthSec: 0.195,
    length16: 74,
    pageRanges: [[0, 18], [18, 37], [37, 55], [55, 74]],
    dynamics: [[0, 'pp', 0.45]],
    sustainPedals: [],
    softPedals: [],
    notes: []
  };

  const SIXTEENTH_SEC = SCORE.sixteenthSec || 0.195;
  const FUR_ELISE_NOTES = SCORE.notes || [];
  const DYNAMICS = SCORE.dynamics || [];
  const PEDAL_SUSTAIN_RANGES = SCORE.sustainPedals || [];
  const PEDAL_SOFT_RANGES = SCORE.softPedals || [];
  const PAGE_RANGES = SCORE.pageRanges || [[0, 125.2], [125.2, 250.4], [250.4, 375.6], [375.6, 500.8], [500.8, 626]];
  const TOTAL_PAGES = PAGE_RANGES.length;
  const SONG_LEN_16 = SCORE.length16 || 626;
  const SONG_DURATION = SONG_LEN_16 * SIXTEENTH_SEC;

  // ==================== 4-Page Für Elise CanvasTexture Sheet Music ====================
  const DIATONIC_MAP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  const SHARP_SET = new Set([1, 3, 6, 8, 10]);

  function midiToDiatonic(midi) {
    const oct = Math.floor(midi / 12) - 1;
    const pc = ((midi % 12) + 12) % 12;
    return oct * 7 + DIATONIC_MAP[pc];
  }

  function renderSheetPageCanvas(pageIdx, playhead16) {
    const W = 512, H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#fbf7ec';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d6ccb8';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Page number in outer top corner
    ctx.fillStyle = '#475569';
    ctx.font = '600 18px Georgia, serif';
    ctx.textAlign = pageIdx % 2 === 0 ? 'left' : 'right';
    ctx.fillText(String(pageIdx + 1), pageIdx % 2 === 0 ? 28 : W - 28, 36);

    let topY = 66;
    if (pageIdx === 0) {
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = 'bold 46px Georgia, "Times New Roman", serif';
      ctx.fillText('Für Elise', W * 0.5, 66);
      ctx.font = 'italic 15px Georgia, serif';
      ctx.fillStyle = '#334155';
      ctx.fillText('Bagatelle No. 25 in A minor, WoO 59', W * 0.5, 90);
      ctx.font = '600 13.5px Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText('L. van Beethoven', W - 28, 112);
      ctx.textAlign = 'left';
      ctx.font = 'italic bold 15px Georgia, serif';
      ctx.fillText('Poco moto', 28, 116);
      topY = 138;
    } else {
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'center';
      ctx.font = 'italic 15px Georgia, serif';
      ctx.fillText('Für Elise — WoO 59', W * 0.5, 36);
    }

    const [pStart, pEnd] = PAGE_RANGES[pageIdx];
    const numSystems = pageIdx === 0 ? 4 : 5;
    const sysH = (H - topY - 22) / numSystems;
    const spanPerSys = (pEnd - pStart) / numSystems;
    const leftX = 46;
    const rightX = W - 22;
    const staffStep = 6.8;

    for (let s = 0; s < numSystems; s++) {
      const sStart = pStart + s * spanPerSys;
      const sEnd = sStart + spanPerSys;
      const trebleTop = topY + s * sysH + 12;
      const bassTop = trebleTop + 48;

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(leftX, trebleTop);
      ctx.lineTo(leftX, bassTop + 4 * staffStep);
      ctx.stroke();

      ctx.lineWidth = 1.0;
      ctx.strokeStyle = '#475569';
      for (let l = 0; l < 5; l++) {
        const ty = trebleTop + l * staffStep;
        ctx.beginPath(); ctx.moveTo(leftX, ty); ctx.lineTo(rightX, ty); ctx.stroke();
        const by = bassTop + l * staffStep;
        ctx.beginPath(); ctx.moveTo(leftX, by); ctx.lineTo(rightX, by); ctx.stroke();
      }

      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px Georgia, serif';
      ctx.fillText('𝄞', leftX + 12, trebleTop + 25);
      ctx.font = 'bold 20px Georgia, serif';
      ctx.fillText('𝄢', leftX + 12, bassTop + 21);

      const noteAreaLeft = leftX + (pageIdx === 0 && s === 0 ? 44 : 28);
      if (pageIdx === 0 && s === 0) {
        ctx.font = 'bold 14px Georgia, serif';
        ctx.fillText('3', leftX + 30, trebleTop + 12);
        ctx.fillText('8', leftX + 30, trebleTop + 25);
        ctx.fillText('3', leftX + 30, bassTop + 12);
        ctx.fillText('8', leftX + 30, bassTop + 25);
      }

      // Barlines every 6 sixteenths (3/8 measures)
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.0;
      for (let m = Math.ceil((sStart - 2) / 6) * 6 + 2; m < sEnd; m += 6) {
        if (m <= sStart + 0.1) continue;
        const bx = noteAreaLeft + ((m - sStart) / (sEnd - sStart)) * (rightX - noteAreaLeft - 8);
        ctx.beginPath();
        ctx.moveTo(bx, trebleTop);
        ctx.lineTo(bx, bassTop + 4 * staffStep);
        ctx.stroke();
      }

      // Live playhead highlight
      if (playhead16 !== null && playhead16 >= sStart && playhead16 < sEnd) {
        const px = noteAreaLeft + ((playhead16 - sStart) / (sEnd - sStart)) * (rightX - noteAreaLeft - 8);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.fillRect(px - 8, trebleTop - 8, 16, (bassTop + 4 * staffStep) - trebleTop + 18);
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px, trebleTop - 8);
        ctx.lineTo(px, bassTop + 4 * staffStep + 10);
        ctx.stroke();
      }

      // Draw dynamics (pp, p, cresc., mf, f, sf, dim.) between treble & bass staves
      for (let di = 0; di < DYNAMICS.length; di++) {
        const [dt, dlbl] = DYNAMICS[di];
        if (dt >= sStart && dt < sEnd) {
          const dx = noteAreaLeft + ((dt - sStart) / (sEnd - sStart)) * (rightX - noteAreaLeft - 8);
          ctx.font = 'italic bold 11px Georgia, serif';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#0f172a';
          ctx.fillText(dlbl, dx, trebleTop + 4 * staffStep + 14);
        }
      }

      // Draw authentic notes, stems, sharps, staccato dots, accents
      const trebleBottomDia = midiToDiatonic(64);
      const bassBottomDia = midiToDiatonic(43);
      for (let ni = 0; ni < FUR_ELISE_NOTES.length; ni++) {
        const ev = FUR_ELISE_NOTES[ni];
        if (ev.t < sStart || ev.t >= sEnd) continue;
        const nx = noteAreaLeft + ((ev.t - sStart + 0.25) / (sEnd - sStart)) * (rightX - noteAreaLeft - 8);
        const dia = midiToDiatonic(ev.m);
        const isRH = ev.h === 'R';
        let ny = isRH
          ? (trebleTop + 4 * staffStep - (dia - trebleBottomDia) * (staffStep * 0.5))
          : (bassTop + 4 * staffStep - (dia - bassBottomDia) * (staffStep * 0.5));
        ny = THREE.MathUtils.clamp(ny, trebleTop - 12, bassTop + 4 * staffStep + 12);

        const isActive = playhead16 !== null && playhead16 >= ev.t && playhead16 < ev.t + Math.max(0.4, ev.d);
        ctx.fillStyle = isActive ? '#0284c7' : '#0f172a';
        ctx.strokeStyle = isActive ? '#0284c7' : '#0f172a';

        if (SHARP_SET.has(ev.m % 12)) {
          ctx.font = 'bold 10px Georgia, serif';
          ctx.textAlign = 'right';
          ctx.fillText('♯', nx - 3.5, ny + 3);
        }
        ctx.beginPath();
        ctx.ellipse(nx, ny, 3.2, 2.3, -0.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.lineWidth = 1.0;
        ctx.beginPath();
        if (isRH) {
          ctx.moveTo(nx + 2.8, ny);
          ctx.lineTo(nx + 2.8, ny - 14);
        } else {
          ctx.moveTo(nx - 2.8, ny);
          ctx.lineTo(nx - 2.8, ny + 14);
        }
        ctx.stroke();

        // Staccato dot
        if (ev.s) {
          ctx.beginPath();
          ctx.arc(nx, isRH ? ny + 5.5 : ny - 5.5, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Accent mark (>)
        if (ev.a) {
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('>', nx, isRH ? ny - 16 : ny + 22);
        }
      }

      // Pedal marks
      for (let pi = 0; pi < PEDAL_SUSTAIN_RANGES.length; pi++) {
        const ps = PEDAL_SUSTAIN_RANGES[pi][0];
        if (ps >= sStart && ps < sEnd) {
          const px = noteAreaLeft + ((ps - sStart) / (sEnd - sStart)) * (rightX - noteAreaLeft - 8);
          ctx.font = 'italic bold 9.5px Georgia, serif';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#64748b';
          ctx.fillText('Ped.', px - 2, bassTop + 4 * staffStep + 14);
        }
      }
    }
    return canvas;
  }

  let sheetLeftTex = null;
  let sheetRightTex = null;
  let lastSheetSpread = -1;
  let lastSheetRenderStep = -1;

  function renderBackCoverCanvas() {
    const W = 512, H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f5efe0';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#d6ccb8';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.font = 'italic bold 32px Georgia, serif';
    ctx.fillText('Fine', W * 0.5, H * 0.46);
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('Für Elise — WoO 59', W * 0.5, H * 0.53);
    ctx.font = '14px Georgia, serif';
    ctx.fillText('Ludwig van Beethoven (1810)', W * 0.5, H * 0.58);
    return canvas;
  }

  function applySheetMusicToPiano(pianoItem, cur16) {
    if (!pianoItem || !pianoItem.userData || !pianoItem.userData.pianoRig || !pianoItem.userData.pianoRig.sheetMusic) return;
    const sm = pianoItem.userData.pianoRig.sheetMusic;
    let spread = 0; // 0 = Pg 1-2, 1 = Pg 3-4, 2 = Pg 5 (+ Fine back page)
    if (cur16 !== null) {
      if (TOTAL_PAGES >= 5 && cur16 >= PAGE_RANGES[4][0]) spread = 2;
      else if (cur16 >= PAGE_RANGES[2][0]) spread = 1;
    }
    const quantStep = cur16 === null ? -1 : Math.floor(cur16);
    if (spread === lastSheetSpread && quantStep === lastSheetRenderStep && sheetLeftTex && sheetRightTex) return;
    lastSheetSpread = spread;
    lastSheetRenderStep = quantStep;

    const leftIdx = spread * 2;
    const rightIdx = spread * 2 + 1;
    const cL = renderSheetPageCanvas(leftIdx, cur16);
    const cR = rightIdx < TOTAL_PAGES ? renderSheetPageCanvas(rightIdx, cur16) : renderBackCoverCanvas();
    if (sheetLeftTex) sheetLeftTex.dispose();
    if (sheetRightTex) sheetRightTex.dispose();
    sheetLeftTex = new THREE.CanvasTexture(cL);
    sheetRightTex = new THREE.CanvasTexture(cR);
    sheetLeftTex.needsUpdate = true;
    sheetRightTex.needsUpdate = true;
    sm.leftMat.map = sheetLeftTex;
    sm.leftMat.needsUpdate = true;
    sm.rightMat.map = sheetRightTex;
    sm.rightMat.needsUpdate = true;
  }

  setTimeout(() => {
    if (typeof furnitureMap !== 'undefined') {
      furnitureMap.forEach((grp) => {
        if (grp.userData && grp.userData.pianoRig && grp.userData.pianoRig.sheetMusic) {
          applySheetMusicToPiano(grp, null);
        }
      });
    }
  }, 80);

  // ==================== Warm Acoustic Piano Synth (Trichord Strings + Felt Hammer + Soundboard EQ + Room Reverb) ====================
  let audioCtx = null;
  let pianoBus = null;
  let hammerNoiseBuf = null;
  const activeVoices = [];

  function createRoomImpulse(ctx, seconds = 1.65) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Early living-room reflections + smooth warm tail
        const env = Math.pow(1 - t, 3.1) * (i < rate * 0.03 ? 0.55 : 1.0);
        const white = (Math.random() * 2 - 1);
        lp = lp * 0.72 + white * 0.28; // Warm low-passed room reflections
        d[i] = lp * env;
      }
    }
    return buf;
  }

  function createHammerNoiseBuffer(ctx) {
    const len = Math.floor(ctx.sampleRate * 0.035);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (ctx.sampleRate * 0.008));
      d[i] = (Math.random() * 2 - 1) * env;
    }
    return buf;
  }

  function ensurePianoAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();

      pianoBus = audioCtx.createGain();
      pianoBus.gain.value = 0.52;

      // Wooden upright soundboard warmth EQ
      const bodyEq = audioCtx.createBiquadFilter();
      bodyEq.type = 'peaking';
      bodyEq.frequency.value = 260;
      bodyEq.Q.value = 0.9;
      bodyEq.gain.value = 3.5;

      const mellowShelf = audioCtx.createBiquadFilter();
      mellowShelf.type = 'highshelf';
      mellowShelf.frequency.value = 3600;
      mellowShelf.gain.value = -5.0;

      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.008;
      comp.release.value = 0.18;

      const dryGain = audioCtx.createGain();
      dryGain.gain.value = 0.78;

      const wetGain = audioCtx.createGain();
      wetGain.gain.value = 0.26;
      const convolver = audioCtx.createConvolver();
      convolver.buffer = createRoomImpulse(audioCtx, 1.65);

      pianoBus.connect(bodyEq);
      bodyEq.connect(mellowShelf);
      mellowShelf.connect(comp);
      comp.connect(dryGain);
      dryGain.connect(audioCtx.destination);
      comp.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(audioCtx.destination);

      hammerNoiseBuf = createHammerNoiseBuffer(audioCtx);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSynthPianoNote(ev, isSoft, isSustained) {
    const ctx = ensurePianoAudio();
    if (!ctx || !pianoBus) return;
    const now = ctx.currentTime;
    const freq = 440 * Math.pow(2, (ev.m - 69) / 12);
    const baseDur = ev.d * SIXTEENTH_SEC;
    const isStac = Boolean(ev.s);
    const isAcc = Boolean(ev.a);
    // Natural pitch-dependent decay (bass rings longer, treble decays faster like a real piano)
    const registerScale = THREE.MathUtils.clamp(1.65 - (ev.m - 40) / 56, 0.55, 1.85);
    const holdSec = isStac
      ? Math.max(0.06, baseDur * 0.45)
      : (isSustained ? Math.max(baseDur, 1.15 * registerScale) : Math.max(baseDur, 0.20 * registerScale));

    // Subtle human micro-velocity variation (+/- 4%)
    const humanVar = 0.96 + Math.random() * 0.08;
    const dynVel = (typeof ev.v === 'number' ? ev.v : 0.55) * humanVar;
    const vel = THREE.MathUtils.clamp(dynVel * (isSoft ? 0.74 : 1.0) * (isAcc ? 1.16 : 1.0) * 0.36, 0.06, 0.46);
    const attackSec = isAcc ? 0.005 : 0.011;
    const releaseTail = isStac ? 0.11 : (0.48 * registerScale);

    // Master note envelope
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel, now + attackSec);
    env.gain.exponentialRampToValueAtTime(vel * (isStac ? 0.24 : 0.52), now + Math.min(0.22, holdSec));
    env.gain.exponentialRampToValueAtTime(0.0001, now + holdSec + releaseTail);

    // Dynamic brightness filter (brighter on hammer strike, warms smoothly as string rings)
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCut = Math.min(6200, freq * (2.2 + dynVel * 3.6) * (isSoft ? 0.72 : 1.0) * (isAcc ? 1.22 : 1.0));
    filter.frequency.setValueAtTime(peakCut, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.35), now + holdSec + releaseTail * 0.85);

    // Trichord detuned unison strings (warm sine + soft triangle, +/- 1.4 cents acoustic beating)
    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(freq, now);
    oscA.detune.setValueAtTime(-1.4, now);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(freq, now);
    oscB.detune.setValueAtTime(1.4, now);
    const gainB = ctx.createGain();
    gainB.gain.value = 0.42;

    // 2nd & 3rd acoustic partials with real piano string inharmonicity + faster overtone decay
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0009, now);
    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime((0.18 + dynVel * 0.20) * (isSoft ? 0.65 : 1.0), now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + Math.min(holdSec + releaseTail, 0.75 * registerScale));

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3.0025, now);
    const gain3 = ctx.createGain();
    gain3.gain.setValueAtTime((0.06 + dynVel * 0.11) * (isSoft ? 0.55 : 1.0), now);
    gain3.gain.exponentialRampToValueAtTime(0.0008, now + Math.min(holdSec + releaseTail, 0.36 * registerScale));

    oscA.connect(filter);
    oscB.connect(gainB); gainB.connect(filter);
    osc2.connect(gain2); gain2.connect(filter);
    osc3.connect(gain3); gain3.connect(filter);

    // Soft wooden felt-hammer strike transient
    if (hammerNoiseBuf) {
      const hSrc = ctx.createBufferSource();
      hSrc.buffer = hammerNoiseBuf;
      const hFilt = ctx.createBiquadFilter();
      hFilt.type = 'bandpass';
      hFilt.frequency.value = Math.min(2400, Math.max(600, freq * 2.2));
      hFilt.Q.value = 1.2;
      const hGain = ctx.createGain();
      hGain.gain.value = vel * (isSoft ? 0.12 : 0.22);
      hSrc.connect(hFilt);
      hFilt.connect(hGain);
      hGain.connect(pianoBus);
      hSrc.start(now);
    }

    filter.connect(env);
    env.connect(pianoBus);

    const stopAt = now + holdSec + releaseTail + 0.05;
    oscA.start(now); oscB.start(now); osc2.start(now); osc3.start(now);
    oscA.stop(stopAt); oscB.stop(stopAt); osc2.stop(stopAt); osc3.stop(stopAt);

    activeVoices.push({ oscs: [oscA, oscB, osc2, osc3], env, stopAt });
    if (activeVoices.length > 48) activeVoices.shift();
  }

  function silenceAllPianoVoices() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    while (activeVoices.length) {
      const v = activeVoices.pop();
      try {
        v.env.gain.cancelScheduledValues(now);
        v.env.gain.setTargetAtTime(0.0001, now, 0.025);
        v.oscs.forEach((o) => { try { o.stop(now + 0.10); } catch (_) {} });
      } catch (_) {}
    }
  }

  // ==================== Performance State & Progress Slider HUD ====================
  const pianoHudEl = document.getElementById('piano-player-hud');
  const pianoSliderEl = document.getElementById('piano-progress-slider');
  const pianoMetaEl = document.getElementById('piano-progress-meta');
  const pianoPlayPauseBtn = document.getElementById('btn-piano-playpause');
  let isScrubbingPiano = false;

  const pianoPerf = {
    seated: false,
    playing: false,
    pianoItem: null,
    songTime: 0,
    lastSongTime: -0.001,
    sustainAmt: 0,
    softAmt: 0,
    activeKeys: new Map(),
    handState: {
      L: { wristPos: new THREE.Vector3(-0.68, 3.05, -0.95), fingerPress: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, stretchAmt: 0, initialized: false },
      R: { wristPos: new THREE.Vector3( 0.68, 3.05, -0.95), fingerPress: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, stretchAmt: 0, initialized: false }
    }
  };

  function getDynamicLabelAt(t16) {
    let lbl = 'pp';
    for (let i = 0; i < DYNAMICS.length; i++) {
      if (t16 >= DYNAMICS[i][0]) lbl = DYNAMICS[i][1];
      else break;
    }
    return lbl;
  }

  function syncPianoHudUI() {
    if (!pianoHudEl) return;
    pianoHudEl.classList.toggle('visible', pianoPerf.seated && Boolean(pianoPerf.pianoItem));
    if (pianoPlayPauseBtn) {
      pianoPlayPauseBtn.textContent = pianoPerf.playing ? '⏸ Pause' : '▶ Play';
    }
    const frac = THREE.MathUtils.clamp(pianoPerf.songTime / SONG_DURATION, 0, 1);
    if (pianoSliderEl && !isScrubbingPiano) {
      pianoSliderEl.value = String(Math.round(frac * 1000));
    }
    if (pianoMetaEl) {
      const cur16 = pianoPerf.songTime / SIXTEENTH_SEC;
      let pgLabel = `Pg 1–2/${TOTAL_PAGES}`;
      if (TOTAL_PAGES >= 5 && cur16 >= PAGE_RANGES[4][0]) pgLabel = `Pg 5/${TOTAL_PAGES}`;
      else if (cur16 >= PAGE_RANGES[2][0]) pgLabel = `Pg 3–4/${TOTAL_PAGES}`;
      const dyn = getDynamicLabelAt(cur16);
      const pct = Math.round(frac * 100);
      pianoMetaEl.textContent = `${pgLabel} · ${dyn} · ${pct}%`;
    }
  }

  if (pianoPlayPauseBtn) {
    pianoPlayPauseBtn.onclick = () => {
      if (typeof togglePianoPerformance === 'function') togglePianoPerformance();
    };
  }
  if (pianoSliderEl) {
    pianoSliderEl.onpointerdown = () => { isScrubbingPiano = true; };
    pianoSliderEl.onpointerup = () => { isScrubbingPiano = false; };
    pianoSliderEl.oninput = (e) => {
      const frac = THREE.MathUtils.clamp(Number(e.target.value) / 1000, 0, 0.999);
      pianoPerf.songTime = frac * SONG_DURATION;
      pianoPerf.lastSongTime = pianoPerf.songTime;
      silenceAllPianoVoices();
      if (pianoPerf.pianoItem) {
        applySheetMusicToPiano(pianoPerf.pianoItem, pianoPerf.songTime / SIXTEENTH_SEC);
      }
      syncPianoHudUI();
    };
  }

  function inRanges(t16, ranges) {
    for (let i = 0; i < ranges.length; i++) {
      if (t16 >= ranges[i][0] && t16 <= ranges[i][1]) return true;
    }
    return false;
  }

  function resetPianoVisuals(pianoItem) {
    if (!pianoItem || !pianoItem.userData || !pianoItem.userData.pianoRig) return;
    const rig = pianoItem.userData.pianoRig;
    rig.keys.forEach((k) => {
      k.amount = 0;
      k.pivot.rotation[k.axis] = 0;
    });
    Object.values(rig.pedals).forEach((p) => {
      p.amount = 0;
      p.pivot.rotation[p.axis] = p.restAngle;
    });
  }

  window.startPianoPerformance = function startPianoPerformance(pianoItem) {
    if (!pianoItem || !pianoItem.userData || !pianoItem.userData.pianoRig) return;
    pianoPerf.pianoItem = pianoItem;
    pianoPerf.seated = true;
    pianoPerf.playing = true;
    pianoPerf.songTime = 0;
    pianoPerf.lastSongTime = -0.001;
    pianoPerf.handState.L.initialized = false;
    pianoPerf.handState.R.initialized = false;
    ensurePianoAudio();
    applySheetMusicToPiano(pianoItem, 0);
    syncPianoHudUI();
  };

  window.stopPianoPerformance = function stopPianoPerformance(keepSeated = false) {
    pianoPerf.playing = false;
    if (!keepSeated) pianoPerf.seated = false;
    pianoPerf.sustainAmt = 0;
    pianoPerf.softAmt = 0;
    pianoPerf.activeKeys.clear();
    silenceAllPianoVoices();
    resetPianoVisuals(pianoPerf.pianoItem);
    if (!keepSeated && pianoPerf.pianoItem) {
      applySheetMusicToPiano(pianoPerf.pianoItem, null);
    }
    syncPianoHudUI();
  };

  window.togglePianoPerformance = function togglePianoPerformance() {
    if (!pianoPerf.pianoItem) return;
    if (pianoPerf.playing) {
      stopPianoPerformance(true);
      if (typeof showToast === 'function') showToast('Paused Für Elise — press O to resume');
    } else {
      if (pianoPerf.songTime >= SONG_DURATION - 0.05) {
        pianoPerf.songTime = 0;
        pianoPerf.lastSongTime = -0.001;
      } else {
        pianoPerf.lastSongTime = pianoPerf.songTime;
      }
      pianoPerf.playing = true;
      ensurePianoAudio();
      syncPianoHudUI();
      if (typeof showToast === 'function') showToast('Resumed Für Elise — press O to pause');
    }
  };

  window.isPianoPerforming = function isPianoPerforming() {
    return pianoPerf.playing && Boolean(pianoPerf.pianoItem);
  };

  // ==================== Analytical 2-Bone Arm & Leg IK + Natural Hand Stretching ====================
  const _wPos = new THREE.Vector3();
  const _avLocal = new THREE.Vector3();
  const _shPos = new THREE.Vector3();
  const _toTgt = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _pole = new THREE.Vector3();
  const _bendDir = new THREE.Vector3();
  const _elbowPos = new THREE.Vector3();
  const _uDir = new THREE.Vector3();
  const _fDir = new THREE.Vector3();
  const _downAxis = new THREE.Vector3(0, -1, 0);
  const _qSh = new THREE.Quaternion();
  const _qShInv = new THREE.Quaternion();
  const _qEl = new THREE.Quaternion();
  const _qElInv = new THREE.Quaternion();
  const _qHandWorld = new THREE.Quaternion();
  const _mHand = new THREE.Matrix4();
  const _hX = new THREE.Vector3();
  const _hY = new THREE.Vector3();
  const _hZ = new THREE.Vector3();

  function solveArmIK(arm, wristTargetLocal, activeFingerMap, stretchAmt) {
    const L1 = 0.86;
    const L2 = 0.78;
    _shPos.copy(arm.shoulderPivot.position);
    _toTgt.subVectors(wristTargetLocal, _shPos);
    let d = _toTgt.length();
    const minD = 0.24;
    const maxD = L1 + L2 - 0.02;
    if (d < minD) d = minD;
    if (d > maxD) {
      _toTgt.multiplyScalar(maxD / d);
      d = maxD;
    }
    _dir.copy(_toTgt).divideScalar(d);

    // Natural pianist elbow pole: hangs downward beside the ribs/waist (never folds sharply behind the back!)
    _pole.set(arm.sideSign * 0.35, -0.96, 0.06).normalize();
    _bendDir.copy(_pole).addScaledVector(_dir, -_pole.dot(_dir));
    if (_bendDir.lengthSq() < 1e-5) _bendDir.set(0, -1, 0);
    _bendDir.normalize();

    const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _elbowPos.copy(_shPos)
      .addScaledVector(_dir, L1 * cosA)
      .addScaledVector(_bendDir, L1 * sinA);

    _uDir.subVectors(_elbowPos, _shPos).normalize();
    _fDir.subVectors(wristTargetLocal, _elbowPos).normalize();

    _qSh.setFromUnitVectors(_downAxis, _uDir);
    arm.shoulderPivot.quaternion.copy(_qSh);

    _qShInv.copy(_qSh).invert();
    const fLocal = _fDir.clone().applyQuaternion(_qShInv).normalize();
    _qEl.setFromUnitVectors(_downAxis, fLocal);
    arm.elbowPivot.quaternion.copy(_qEl);

    // Natural rounded hand + subtle anatomical stretch (<= 1.18x so hands never look boxy or distorted)
    arm.hand.rotation.set(0, 0, 0);
    const handStretchX = 1.0 + 0.18 * stretchAmt;
    arm.hand.scale.set(handStretchX, 1.0 + 0.04 * stretchAmt, 1.0);

    _hX.set(1, 0, 0);
    _hY.set(0, 0.24, 0.97).normalize();
    _hZ.crossVectors(_hX, _hY).normalize();
    _hY.crossVectors(_hZ, _hX).normalize();
    _mHand.makeBasis(_hX, _hY, _hZ);
    _qHandWorld.setFromRotationMatrix(_mHand);

    _qElInv.copy(_qSh).multiply(_qEl).invert();
    arm.wristPivot.quaternion.copy(_qElInv).multiply(_qHandWorld);

    // Flex each active finger (1..5) downward onto the key + natural stretch splay
    for (let f = 1; f <= 5; f++) {
      const fg = arm.fingers[f];
      if (!fg) continue;
      const amt = activeFingerMap[f] || 0;
      const baseCurve = f === 1 ? -0.10 : -0.22;
      const pressCurl = amt * (f === 1 ? -0.54 : -0.72);
      let stretchSplayZ = fg.restRz * 0.35;
      if (f === 1) stretchSplayZ += -arm.sideSign * 0.26 * stretchAmt;
      else if (f === 2) stretchSplayZ += -arm.sideSign * 0.10 * stretchAmt;
      else if (f === 4) stretchSplayZ += arm.sideSign * 0.10 * stretchAmt;
      else if (f === 5) stretchSplayZ += arm.sideSign * 0.24 * stretchAmt;
      fg.pivot.rotation.set(baseCurve + pressCurl, 0, stretchSplayZ);
    }
  }

  function solveLegPedalIK(hipPivot, kneePivot, anklePivot, pedalTargetLocal, pedalPressAmt, sideSign) {
    const L1 = 1.28;
    const L2 = 1.22;
    const ankleTgt = new THREE.Vector3(
      pedalTargetLocal.x,
      pedalTargetLocal.y + 0.16 - 0.05 * pedalPressAmt,
      pedalTargetLocal.z + 0.14
    );
    _shPos.copy(hipPivot.position);
    _toTgt.subVectors(ankleTgt, _shPos);
    let d = _toTgt.length();
    const minD = 0.40;
    const maxD = L1 + L2 - 0.02;
    if (d < minD) d = minD;
    if (d > maxD) {
      _toTgt.multiplyScalar(maxD / d);
      d = maxD;
    }
    _dir.copy(_toTgt).divideScalar(d);

    _pole.set(sideSign * 0.12, 0.35, -0.93).normalize();
    _bendDir.copy(_pole).addScaledVector(_dir, -_pole.dot(_dir));
    if (_bendDir.lengthSq() < 1e-5) _bendDir.set(0, 0, -1);
    _bendDir.normalize();

    const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _elbowPos.copy(_shPos)
      .addScaledVector(_dir, L1 * cosA)
      .addScaledVector(_bendDir, L1 * sinA);

    _uDir.subVectors(_elbowPos, _shPos).normalize();
    _fDir.subVectors(ankleTgt, _elbowPos).normalize();

    _qSh.setFromUnitVectors(_downAxis, _uDir);
    hipPivot.quaternion.copy(_qSh);

    _qShInv.copy(_qSh).invert();
    const fLocal = _fDir.clone().applyQuaternion(_qShInv).normalize();
    _qEl.setFromUnitVectors(_downAxis, fLocal);
    kneePivot.quaternion.copy(_qEl);

    if (anklePivot) {
      _qElInv.copy(_qSh).multiply(_qEl).invert();
      const footQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08 - 0.32 * pedalPressAmt, 0, 0));
      anklePivot.quaternion.copy(_qElInv).multiply(footQ);
    }
  }

  function getPianoPointAvatarLocal(pianoItem, localVec) {
    pianoItem.updateMatrixWorld(true);
    _wPos.copy(localVec).applyMatrix4(pianoItem.matrixWorld);
    avatarGroup.updateMatrixWorld(true);
    _avLocal.copy(_wPos);
    avatarGroup.worldToLocal(_avLocal);
    return _avLocal.clone();
  }

  function getKeyAvatarLocalPos(pianoItem, midi) {
    const rig = pianoItem.userData.pianoRig;
    const keyInfo = rig.keys.get(midi);
    if (!keyInfo) return null;
    return { pos: getPianoPointAvatarLocal(pianoItem, keyInfo.strikeLocal), isBlack: keyInfo.isBlack };
  }

  window.updatePianoPerformance = function updatePianoPerformance(dt) {
    const item = pianoPerf.pianoItem;
    if (!item || !item.userData || !item.userData.pianoRig) return;
    const rig = item.userData.pianoRig;

    if (!pianoPerf.playing) {
      const relax = 1 - Math.exp(-16 * dt);
      rig.keys.forEach((k) => {
        if (k.amount > 0.001) {
          k.amount += (0 - k.amount) * relax;
          k.pivot.rotation[k.axis] = k.pressAngle * k.amount;
        }
      });
      Object.values(rig.pedals).forEach((p) => {
        if (p.amount > 0.001) {
          p.amount += (0 - p.amount) * relax;
          p.pivot.rotation[p.axis] = p.restAngle + p.pressDelta * p.amount;
        }
      });
      return;
    }

    const prevT = pianoPerf.songTime;
    // Subtle natural musical rubato: gentle breathing on phrases & expressive ritardando at the final cadence
    const progressFrac = pianoPerf.songTime / SONG_DURATION;
    let tempoScale = 1.0 + Math.sin(pianoPerf.songTime * 0.55) * 0.03;
    if (progressFrac > 0.96) tempoScale *= (1.0 - (progressFrac - 0.96) * 4.5);
    pianoPerf.songTime = Math.min(SONG_DURATION, pianoPerf.songTime + dt * Math.max(0.75, tempoScale));
    const cur16 = pianoPerf.songTime / SIXTEENTH_SEC;
    const prev16 = prevT / SIXTEENTH_SEC;

    const sustainOn = inRanges(cur16, PEDAL_SUSTAIN_RANGES);
    const softOn = inRanges(cur16, PEDAL_SOFT_RANGES);

    for (let i = 0; i < FUR_ELISE_NOTES.length; i++) {
      const ev = FUR_ELISE_NOTES[i];
      const hit = (ev.t >= prev16 && ev.t < cur16) || (pianoPerf.lastSongTime < 0 && ev.t === 0);
      if (hit) {
        playSynthPianoNote(ev, softOn, sustainOn);
      }
    }
    pianoPerf.lastSongTime = pianoPerf.songTime;

    if (pianoPerf.songTime >= SONG_DURATION) {
      pianoPerf.playing = false;
      pianoPerf.activeKeys.clear();
      applySheetMusicToPiano(item, SONG_LEN_16 - 0.01);
      syncPianoHudUI();
      if (typeof showToast === 'function') showToast(`Finished Für Elise (all ${TOTAL_PAGES} pages)`);
      return;
    }

    // Determine currently held keys (staccato notes release crisply at 45% duration!)
    pianoPerf.activeKeys.clear();
    for (let i = 0; i < FUR_ELISE_NOTES.length; i++) {
      const ev = FUR_ELISE_NOTES[i];
      const visDur = ev.s ? Math.max(0.28, ev.d * 0.45) : ev.d;
      if (cur16 >= ev.t && cur16 < ev.t + visDur) {
        pianoPerf.activeKeys.set(ev.m, 1);
      }
    }

    const keyLerp = 1 - Math.exp(-34 * dt);
    rig.keys.forEach((k, midi) => {
      const target = pianoPerf.activeKeys.has(midi) ? 1.0 : 0.0;
      if (Math.abs(k.amount - target) > 0.001) {
        k.amount += (target - k.amount) * keyLerp;
        k.pivot.rotation[k.axis] = k.pressAngle * k.amount;
      }
    });

    const pedLerp = 1 - Math.exp(-14 * dt);
    pianoPerf.sustainAmt += ((sustainOn ? 1 : 0) - pianoPerf.sustainAmt) * pedLerp;
    pianoPerf.softAmt += ((softOn ? 1 : 0) - pianoPerf.softAmt) * pedLerp;
    if (rig.pedals.sustain) {
      rig.pedals.sustain.amount = pianoPerf.sustainAmt;
      rig.pedals.sustain.pivot.rotation[rig.pedals.sustain.axis] =
        rig.pedals.sustain.restAngle + rig.pedals.sustain.pressDelta * pianoPerf.sustainAmt;
    }
    if (rig.pedals.soft) {
      rig.pedals.soft.amount = pianoPerf.softAmt;
      rig.pedals.soft.pivot.rotation[rig.pedals.soft.axis] =
        rig.pedals.soft.restAngle + rig.pedals.soft.pressDelta * pianoPerf.softAmt;
    }

    applySheetMusicToPiano(item, cur16);
    syncPianoHudUI();
  };

  window.applyPianoAvatarPose = function applyPianoAvatarPose(rig, dt) {
    const item = pianoPerf.pianoItem;
    if (!item || !item.userData || !item.userData.pianoRig) return;

    const cur16 = pianoPerf.songTime / SIXTEENTH_SEC;
    const stepDt = Math.min(Math.max(dt || 0.016, 0.004), 0.06);

    ['L', 'R'].forEach((handKey) => {
      const arm = handKey === 'L' ? rig.leftArm : rig.rightArm;
      const hs = pianoPerf.handState[handKey];
      if (!arm) return;

      let latestOnset = -1;
      const activeGroup = [];
      let nextNote = null;
      let bestAhead = Infinity;
      const activeFingers = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

      if (pianoPerf.playing) {
        for (let i = 0; i < FUR_ELISE_NOTES.length; i++) {
          const ev = FUR_ELISE_NOTES[i];
          if (ev.h !== handKey) continue;
          const visDur = ev.s ? Math.max(0.28, ev.d * 0.45) : ev.d;
          if (cur16 >= ev.t && cur16 < ev.t + visDur) {
            if (ev.t > latestOnset + 0.02) {
              latestOnset = ev.t;
              activeGroup.length = 0;
              activeGroup.push(ev);
            } else if (Math.abs(ev.t - latestOnset) <= 0.02) {
              activeGroup.push(ev);
            }
          }
          const diff = ev.t - cur16;
          if (diff > 0 && diff < bestAhead) {
            bestAhead = diff;
            nextNote = ev;
          }
        }
        activeGroup.forEach((ev) => { activeFingers[ev.f] = 1; });
      }

      const anchorNote = activeGroup.length > 0 ? activeGroup[Math.floor(activeGroup.length / 2)] : nextNote;

      // Dynamic stretch for chords or wide upcoming leaps
      let targetStretch = 0;
      if (pianoPerf.playing) {
        if (activeGroup.length >= 2) {
          const chordSpan = Math.abs(activeGroup[activeGroup.length - 1].m - activeGroup[0].m);
          targetStretch = THREE.MathUtils.clamp((chordSpan - 3) / 9, 0.25, 1);
        } else if (anchorNote && nextNote && bestAhead < 3.0) {
          const span = Math.abs(nextNote.m - anchorNote.m);
          if (span >= 5) targetStretch = THREE.MathUtils.clamp((span - 4) / 8, 0, 1);
        }
      }
      hs.stretchAmt += (targetStretch - hs.stretchAmt) * (1 - Math.exp(-14 * stepDt));
      const curStretchX = 1.0 + 0.18 * hs.stretchAmt;

      const fallbackMidi = handKey === 'L' ? 52 : 72;
      const targetMidi = anchorNote ? anchorNote.m : fallbackMidi;
      const targetFinger = anchorNote ? anchorNote.f : 3;
      const fgSpec = arm.fingers[targetFinger] || arm.fingers[3];
      const keyData = getKeyAvatarLocalPos(item, targetMidi);

      if (keyData) {
        const isPressing = activeFingers[targetFinger] > 0;
        const isStacBounce = anchorNote && anchorNote.s && !isPressing;
        const fingerReachZ = targetFinger === 1 ? 0.24 : 0.34;
        const desiredWrist = new THREE.Vector3(
          keyData.pos.x - fgSpec.xOff * curStretchX,
          keyData.pos.y + (keyData.isBlack ? 0.16 : 0.13) + (isPressing ? -0.025 : (isStacBounce ? 0.08 : 0.04)),
          keyData.pos.z + fingerReachZ
        );
        if (!hs.initialized) {
          hs.wristPos.copy(desiredWrist);
          hs.initialized = true;
        } else {
          const hLerp = 1 - Math.exp(-38 * stepDt);
          hs.wristPos.lerp(desiredWrist, hLerp);
        }
      }

      const fLerp = 1 - Math.exp(-34 * stepDt);
      for (let f = 1; f <= 5; f++) {
        hs.fingerPress[f] += (activeFingers[f] - hs.fingerPress[f]) * fLerp;
      }
      solveArmIK(arm, hs.wristPos, hs.fingerPress, hs.stretchAmt);
    });

    const peds = item.userData.pianoRig.pedals;
    if (peds && peds.sustain && rig.rightLegPivot && rig.rightKneePivot) {
      const susLocal = getPianoPointAvatarLocal(item, peds.sustain.footLocal);
      solveLegPedalIK(rig.rightLegPivot, rig.rightKneePivot, rig.rightAnklePivot, susLocal, pianoPerf.sustainAmt, 1);
    }
    if (peds && peds.soft && rig.leftLegPivot && rig.leftKneePivot) {
      const softLocal = getPianoPointAvatarLocal(item, peds.soft.footLocal);
      solveLegPedalIK(rig.leftLegPivot, rig.leftKneePivot, rig.leftAnklePivot, softLocal, pianoPerf.softAmt, -1);
    }
  };
})();
