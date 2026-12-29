// Main Application Orchestrator for GateForge 3D — Parametric 3-Gate Metal Viewer & CNC Studio

import { ftInToMm, formatDim, formatFtIn, MATERIALS } from './js/units.js?v=5';
import { computeGateLayout } from './js/gateLayout.js?v=5';
import { PRESETS, generatePattern, parseIdeaPrompt } from './js/patterns.js?v=5';
import { GateViewer3D } from './js/viewer3d.js?v=5';
import { generatePanelDxf, generateMasterDxf, generateMasterSvg, triggerDownload } from './js/dxfExport.js?v=5';

const DEFAULT_STATE = {
  // Display unit mode
  unitMode: 'both',

  // Exact user gate specs:
  // Gate 1: 4'6" x 7'0" pedestrian gate (configurable split!)
  g1Width: ftInToMm(4, 6),      // 1371.6 mm
  g1Height: ftInToMm(7, 0),     // 2133.6 mm
  g1Config: 'asym_opposing',    // 'single' | 'asym_opposing' | 'asym_bifold_left' | 'equal_bifold_left' | 'equal_double_swing'
  g1LeftRatio: 2 / 3,           // 3'0" / 4'6" = 66.7%
  g1AutoAlignTop: true,
  g1StepOffset: ftInToMm(0, 6), // 152.4 mm

  // Gate 2: 10'6" x 7'6", 2-fold on both sides = 4 panels
  g2Width: ftInToMm(10, 6),     // 3200.4 mm
  g2Height: ftInToMm(7, 6),     // 2286.0 mm

  // Gate 3: same as Gate 2
  g3MatchG2: true,
  g3Width: ftInToMm(10, 6),
  g3Height: ftInToMm(7, 6),

  // Architectural spacing & clearances (mm)
  leftWallWidth: 1450,
  pier1Width: 300,
  pier2Width: 300,
  frameGap: 8,
  hingeGap: 4,
  centerGap: 6,
  bottomGap: 15,
  topGap: 10,

  // Sheet & frame
  thickness: 3.0,
  showFrame: true,
  frameTubeWidth: 35,
  frameTubeDepth: 35,

  // Material & visual appearance
  material: 'ms_terracotta',
  useCustomColor: false,
  customColor: '#a3482e',
  nameplateText: 'Driya\nAgam',
  showArchitecture: true,
  darkStudio: false,
  sunAzimuth: 28,
  sunElevation: 34,
  foldPct: 0,

  // Pattern settings (layered Forest & Elephant halftone!)
  sourceMode: 'preset',
  preset: 'forest_elephant',
  seed: 42,
  scenario: 0,
  mappingMode: 'continuous',
  invert: false,
  holeShape: 'circle',
  gridType: 'square',
  pitch: 46,
  sizeMode: '3sizes',   // '3sizes' (3 fixed CNC die sizes!) | 'smooth'
  holeSize1: 12,        // Small (background/sky)
  holeSize2: 24,        // Medium (distant background trees)
  holeSize3: 36,        // Large (hero trees & elephant/deer)
  minHoleDia: 11,
  maxHoleDia: 38,
  contrast: 1.0,
  gamma: 1.0,
  borderSide: 38,
  borderTopBottom: 38,

  // Custom image controls
  imgFit: 'cover',
  imgScale: 1.0,
  imgOffsetX: 0,
  imgOffsetY: 0,
};

const state = { ...DEFAULT_STATE };
let uploadedImage = null;
let currentLayout = null;
let currentPattern = null;
let rebuildTimer = null;
let foldAnimRaf = null;
let foldAnimDir = 1;

const $ = (id) => document.getElementById(id);

const viewer = new GateViewer3D($('viewer3d'));

function showToast(msg, bg = '#10b981', color = '#052e1e') {
  const el = $('toast');
  el.textContent = msg;
  el.style.background = bg;
  el.style.color = color;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.hidden = true; }, 2600);
}

function scheduleRebuild(immediate = false) {
  clearTimeout(rebuildTimer);
  if (immediate) {
    rebuildAll();
  } else {
    rebuildTimer = setTimeout(rebuildAll, 55);
  }
}

function renderSourcePreview(layout, patternRes) {
  const canvas = $('sourcePreview');
  const ctx = canvas.getContext('2d');
  const src = patternRes.sourceCanvas;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);

  // Overlay dashed gate & pier boxes so user clearly sees continuous alignment!
  const sx = canvas.width / layout.totalSpanW;
  const sy = canvas.height / layout.maxOpeningTop;
  ctx.save();
  ctx.strokeStyle = '#ff7b47';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([4, 3]);
  for (const gate of layout.gates) {
    const x = gate.x0 * sx;
    const y = canvas.height - (gate.y0 + gate.height) * sy;
    const w = gate.width * sx;
    const h = gate.height * sy;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,123,71,0.92)';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(gate.shortName, x + 4, y + 11);
  }
  ctx.restore();
}

function updateLabels() {
  const u = state.unitMode;
  $('val-pitch').textContent = `${state.pitch} mm`;
  $('val-holeSize1').textContent = `${state.holeSize1} mm`;
  $('val-holeSize2').textContent = `${state.holeSize2} mm`;
  $('val-holeSize3').textContent = `${state.holeSize3} mm`;
  $('val-minHoleDia').textContent = `${state.minHoleDia} mm`;
  $('val-maxHoleDia').textContent = `${state.maxHoleDia} mm`;
  $('val-contrast').textContent = Number(state.contrast).toFixed(2);
  $('val-gamma').textContent = Number(state.gamma).toFixed(2);
  $('val-borderSide').textContent = `${state.borderSide} mm`;
  $('val-borderTopBottom').textContent = `${state.borderTopBottom} mm`;
  $('val-imgScale').textContent = `${Number(state.imgScale).toFixed(2)}×`;
  $('val-imgOffsetX').textContent = `${state.imgOffsetX}%`;
  $('val-imgOffsetY').textContent = `${state.imgOffsetY}%`;

  $('val-thickness').textContent = `${Number(state.thickness).toFixed(1)} mm`;
  $('val-g1Width').textContent = formatDim(state.g1Width, u);
  $('val-g1Height').textContent = formatDim(state.g1Height, u);
  $('val-g1StepOffset').textContent = formatDim(
    state.g1AutoAlignTop ? Math.max(0, state.g2Height - state.g1Height) : state.g1StepOffset,
    u
  );
  $('val-g2Width').textContent = formatDim(state.g2Width, u);
  $('val-g2Height').textContent = formatDim(state.g2Height, u);
  $('val-g3Width').textContent = formatDim(state.g3Width, u);
  $('val-g3Height').textContent = formatDim(state.g3Height, u);
  $('val-pier1Width').textContent = `${state.pier1Width} mm`;
  $('val-pier2Width').textContent = `${state.pier2Width} mm`;
  $('val-frameTubeWidth').textContent = `${state.frameTubeWidth} mm`;

  $('val-foldPct').textContent = `${state.foldPct}%`;
  $('val-foldPctSide').textContent = `${state.foldPct}%`;
  $('val-sunAzimuth').textContent = `${state.sunAzimuth}°`;
  $('val-sunElevation').textContent = `${state.sunElevation}°`;

  const g3w = state.g3MatchG2 ? state.g2Width : state.g3Width;
  const g3h = state.g3MatchG2 ? state.g2Height : state.g3Height;
  const g1Count = state.g1Config === 'single' ? 1 : 2;
  const g1Label = state.g1Config === 'single' ? '1p' : state.g1Config.includes('bifold') ? '2p Bi-Fold' : state.g1Config === 'asym_opposing' ? "3'+1'6\"" : "2p Swing";
  $('gateChips').innerHTML = `
    <span class="chip"><b>G1</b> ${formatFtIn(state.g1Width)}×${formatFtIn(state.g1Height)} · ${g1Label}</span>
    <span class="chip"><b>G2</b> ${formatFtIn(state.g2Width)}×${formatFtIn(state.g2Height)} · 4p Bi-Fold</span>
    <span class="chip"><b>G3</b> ${formatFtIn(g3w)}×${formatFtIn(g3h)} · 4p Bi-Fold</span>
  `;

  $('g1StepBlock').style.opacity = state.g1AutoAlignTop ? '0.45' : '1';
  $('g1StepOffset').disabled = state.g1AutoAlignTop;
  $('g3CustomSliders').hidden = state.g3MatchG2;
}

function updateHudAndAudit(layout, patternRes) {
  const s = patternRes.stats;
  const mat = MATERIALS[state.material] || MATERIALS.ms_terracotta;

  $('btnExportAllPanels').textContent = `Download All ${layout.allPanels.length} Individual Panel DXFs`;
  $('hudPanels').textContent = layout.allPanels.length;
  $('hudThick').textContent = `${state.thickness} mm`;
  $('hudHoles').textContent = s.totalHoles.toLocaleString();
  $('hudOpen').textContent = `${s.openAreaPct.toFixed(1)}%`;
  $('hudCutLen').textContent = `${(s.totalCutLengthMm / 1000).toFixed(1)} m`;
  $('hudWeight').textContent = `${s.totalNetWeightKg.toFixed(1)} kg`;

  const hasErr = s.warnings.some((w) => w.level === 'error');
  const hasWarn = s.warnings.some((w) => w.level === 'warn');
  const pill = $('hudStatus');
  if (hasErr) {
    pill.className = 'status-pill error';
    pill.textContent = 'Check Web Thickness';
  } else if (hasWarn) {
    pill.className = 'status-pill warn';
    pill.textContent = 'CNC Review';
  } else {
    pill.className = 'status-pill ok';
    pill.textContent = 'CNC Ready';
  }

  // CNC Audit Grid
  const sizeBreakdownHtml = s.isThreeSizes
    ? `<div class="audit-cell" style="grid-column:1 / -1"><span>3 Fixed Punch Die Counts</span><b style="font-size:11.5px">Ø${s.sizeDias[0]}: ${s.sizeCounts[0].toLocaleString()} &nbsp;|&nbsp; Ø${s.sizeDias[1]}: ${s.sizeCounts[1].toLocaleString()} &nbsp;|&nbsp; Ø${s.sizeDias[2]}: ${s.sizeCounts[2].toLocaleString()}</b></div>`
    : '';
  $('cncAuditStats').innerHTML = `
    ${sizeBreakdownHtml}
    <div class="audit-cell"><span>Material</span><b>${mat.shortName}</b></div>
    <div class="audit-cell"><span>Sheet Thickness</span><b>${state.thickness} mm</b></div>
    <div class="audit-cell"><span>Min Metal Web</span><b>${s.minWebMm.toFixed(1)} mm</b></div>
    <div class="audit-cell"><span>Hole Dia Range</span><b>${s.minHoleDiaUsed.toFixed(1)}–${s.maxHoleDiaUsed.toFixed(1)} mm</b></div>
    <div class="audit-cell"><span>Total Pierce Count</span><b>${s.totalHoles.toLocaleString()}</b></div>
    <div class="audit-cell"><span>Total Cut Length</span><b>${(s.totalCutLengthMm / 1000).toFixed(1)} m</b></div>
    <div class="audit-cell"><span>Raw Sheet Weight</span><b>${s.totalRawWeightKg.toFixed(1)} kg</b></div>
    <div class="audit-cell"><span>Net Punched Weight</span><b>${s.totalNetWeightKg.toFixed(1)} kg</b></div>
  `;

  if (s.warnings.length === 0) {
    $('cncWarnings').innerHTML = `<div class="warn-item ok">✓ All hole diameters and metal bridges pass safe laser/plasma CNC limits for ${state.thickness} mm sheet.</div>`;
  } else {
    $('cncWarnings').innerHTML = s.warnings
      .map((w) => `<div class="warn-item ${w.level}">${w.level === 'error' ? '✕' : '⚠'} ${w.msg}</div>`)
      .join('');
  }

  // 9-Panel Cut Sheet Table
  const tbody = $('panelTable').querySelector('tbody');
  tbody.innerHTML = '';
  for (const panel of layout.allPanels) {
    const pPat = patternRes.byPanel[panel.id];
    const tr = document.createElement('tr');
    const sizeText = state.unitMode === 'ftin'
      ? `${formatFtIn(panel.width)}×${formatFtIn(panel.height)}`
      : `${panel.width.toFixed(0)}×${panel.height.toFixed(0)} mm`;
    tr.innerHTML = `
      <td><b>${panel.id}</b></td>
      <td>${sizeText}</td>
      <td>${pPat.holes.length}</td>
      <td>${pPat.netWeightKg.toFixed(1)} kg</td>
      <td><button class="btn btn-xs" data-panel="${panel.id}">DXF</button></td>
    `;
    tr.querySelector('button').addEventListener('click', () => {
      const dxf = generatePanelDxf(panel, pPat, state);
      triggerDownload(`${panel.id}_${Math.round(panel.width)}x${Math.round(panel.height)}mm_T${state.thickness}.dxf`, dxf);
      showToast(`Exported ${panel.id}.dxf (1:1 mm)`);
    });
    tbody.appendChild(tr);
  }
}

function rebuildAll() {
  updateLabels();
  currentLayout = computeGateLayout(state);
  currentPattern = generatePattern(currentLayout, state, uploadedImage);
  renderSourcePreview(currentLayout, currentPattern);
  updateHudAndAudit(currentLayout, currentPattern);
  viewer.setStudioBackdrop(state.darkStudio);
  viewer.updateSun(state.sunAzimuth, state.sunElevation);
  viewer.updateScene(currentLayout, currentPattern, state);
}

function syncUiFromState() {
  const numIds = [
    'pitch', 'holeSize1', 'holeSize2', 'holeSize3', 'minHoleDia', 'maxHoleDia', 'contrast', 'gamma',
    'borderSide', 'borderTopBottom', 'imgScale', 'imgOffsetX', 'imgOffsetY',
    'thickness', 'g1Width', 'g1Height', 'g1StepOffset', 'g2Width', 'g2Height',
    'g3Width', 'g3Height', 'pier1Width', 'pier2Width', 'frameGap', 'hingeGap',
    'centerGap', 'bottomGap', 'frameTubeWidth', 'foldPct', 'sunAzimuth', 'sunElevation',
  ];
  for (const id of numIds) {
    if ($(id) && state[id] !== undefined) $(id).value = state[id];
  }
  $('foldPctSide').value = state.foldPct;
  $('g1Config').value = state.g1Config;
  $('holeShape').value = state.holeShape;
  $('gridType').value = state.gridType;
  $('imgFit').value = state.imgFit;
  $('chkContinuous').checked = state.mappingMode !== 'perGate';
  $('chkInvert').checked = state.invert;
  $('chkG1AlignTop').checked = state.g1AutoAlignTop;
  $('chkG3MatchG2').checked = state.g3MatchG2;
  $('chkShowFrame').checked = state.showFrame;
  $('chkCustomColor').checked = state.useCustomColor;
  $('customColor').value = state.customColor;
  $('chkArchContext').checked = state.showArchitecture;
  $('chkDarkStudio').checked = state.darkStudio;
  $('nameplateText').value = state.nameplateText.replace(/\n/g, ' ');

  $('srcPresetBtn').classList.toggle('active', state.sourceMode === 'preset');
  $('srcImageBtn').classList.toggle('active', state.sourceMode === 'image');
  $('presetPicker').hidden = state.sourceMode !== 'preset';
  $('imagePicker').hidden = state.sourceMode !== 'image';

  $('size3Btn').classList.toggle('active', state.sizeMode === '3sizes');
  $('sizeSmoothBtn').classList.toggle('active', state.sizeMode !== '3sizes');
  $('threeSizesPanel').hidden = state.sizeMode !== '3sizes';
  $('smoothSizesPanel').hidden = state.sizeMode === '3sizes';

  document.querySelectorAll('.preset-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.preset === state.preset);
  });
  document.querySelectorAll('.mat-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mat === state.material);
  });
  document.querySelectorAll('#thicknessPills button').forEach((b) => {
    b.classList.toggle('active', Math.abs(Number(b.dataset.t) - Number(state.thickness)) < 0.05);
  });
}

function buildDynamicGrids() {
  // Pattern preset buttons
  const pg = $('presetGrid');
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.className = `preset-btn${p.id === state.preset ? ' active' : ''}`;
    btn.dataset.preset = p.id;
    btn.innerHTML = `<strong>${p.label}</strong><span>${p.desc}</span>`;
    btn.addEventListener('click', () => {
      state.sourceMode = 'preset';
      state.preset = p.id;
      syncUiFromState();
      scheduleRebuild(true);
    });
    pg.appendChild(btn);
  }

  // Material swatch buttons
  const mg = $('materialGrid');
  for (const mat of Object.values(MATERIALS)) {
    const btn = document.createElement('button');
    btn.className = `mat-btn${mat.id === state.material ? ' active' : ''}`;
    btn.dataset.mat = mat.id;
    btn.innerHTML = `<span class="mat-swatch" style="background:${mat.color}"></span><span>${mat.shortName}</span>`;
    btn.addEventListener('click', () => {
      state.material = mat.id;
      state.useCustomColor = false;
      $('chkCustomColor').checked = false;
      syncUiFromState();
      scheduleRebuild(true);
    });
    mg.appendChild(btn);
  }
}

function loadImageFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Please select a valid image (PNG, JPG, WebP, SVG)', '#ef4444', '#fff');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      uploadedImage = img;
      state.sourceMode = 'image';
      syncUiFromState();
      scheduleRebuild(true);
      showToast(`Loaded "${file.name}" across 3 gates`);
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function bindEvents() {
  // Sidebar tabs
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      $(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // Units toggle
  document.querySelectorAll('.unit-toggle button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.unit-toggle button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.unitMode = btn.dataset.unit;
      updateLabels();
      if (currentLayout && currentPattern) updateHudAndAudit(currentLayout, currentPattern);
    });
  });

  // Idea prompt
  const applyIdea = () => {
    const text = $('ideaInput').value.trim();
    if (!text) return;
    const patch = parseIdeaPrompt(text);
    Object.assign(state, patch);
    syncUiFromState();
    scheduleRebuild(true);
    showToast(`Applied idea: "${text}"`);
  };
  $('btnApplyIdea').addEventListener('click', applyIdea);
  $('ideaInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') applyIdea(); });

  // Source switch
  $('srcPresetBtn').addEventListener('click', () => {
    state.sourceMode = 'preset';
    syncUiFromState();
    scheduleRebuild(true);
  });
  $('srcImageBtn').addEventListener('click', () => {
    state.sourceMode = 'image';
    syncUiFromState();
    if (uploadedImage) scheduleRebuild(true);
  });
  $('size3Btn').addEventListener('click', () => {
    state.sizeMode = '3sizes';
    syncUiFromState();
    scheduleRebuild(true);
  });
  $('sizeSmoothBtn').addEventListener('click', () => {
    state.sizeMode = 'smooth';
    syncUiFromState();
    scheduleRebuild(true);
  });
  const scenarioNames = [
    'G2 Left → | Tree G2 Right',
    'G2 Right ← | Tree G2 Left',
    'G3 Left → | Twin Trees G2',
    'G3 Right ← | Grove G2',
  ];
  const doShuffle = () => {
    state.scenario = ((Number(state.scenario) || 0) + 1) % 4;
    state.seed = Math.floor(Math.random() * 9999) + 100; // never hits default seed 42
    scheduleRebuild(true);
    showToast(`Layout ${state.scenario + 1}/4: ${scenarioNames[state.scenario]} (#${state.seed})`);
  };
  $('btnShuffleSeed').addEventListener('click', doShuffle);
  $('btnDockShuffle').addEventListener('click', doShuffle);

  // Image upload & drag/drop
  $('btnBrowseImage').addEventListener('click', () => $('imageFileInput').click());
  $('imageDropzone').addEventListener('click', (e) => {
    if (e.target.id !== 'btnBrowseImage') $('imageFileInput').click();
  });
  $('imageFileInput').addEventListener('change', (e) => {
    if (e.target.files?.[0]) loadImageFile(e.target.files[0]);
  });

  const vp = $('viewer3d').parentElement;
  ['dragenter', 'dragover'].forEach((ev) => {
    vp.addEventListener(ev, (e) => {
      e.preventDefault();
      $('dropOverlay').hidden = false;
    });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    vp.addEventListener(ev, (e) => {
      e.preventDefault();
      $('dropOverlay').hidden = true;
    });
  });
  vp.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) loadImageFile(file);
  });

  // Numeric sliders triggering geometry rebuild
  const rebuildSliders = [
    'pitch', 'holeSize1', 'holeSize2', 'holeSize3', 'minHoleDia', 'maxHoleDia', 'contrast', 'gamma',
    'borderSide', 'borderTopBottom', 'imgScale', 'imgOffsetX', 'imgOffsetY',
    'thickness', 'g1Width', 'g1Height', 'g1StepOffset', 'g2Width', 'g2Height',
    'g3Width', 'g3Height', 'pier1Width', 'pier2Width', 'frameGap', 'hingeGap',
    'centerGap', 'bottomGap', 'frameTubeWidth',
  ];
  for (const id of rebuildSliders) {
    $(id).addEventListener('input', (e) => {
      state[id] = Number(e.target.value);
      if (id === 'thickness') {
        document.querySelectorAll('#thicknessPills button').forEach((b) => {
          b.classList.toggle('active', Math.abs(Number(b.dataset.t) - state.thickness) < 0.05);
        });
      }
      updateLabels();
      scheduleRebuild(false);
    });
  }

  // Quick thickness pills
  document.querySelectorAll('#thicknessPills button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.thickness = Number(btn.dataset.t);
      $('thickness').value = state.thickness;
      syncUiFromState();
      scheduleRebuild(true);
    });
  });

  // Selects & checkboxes
  $('g1Config').addEventListener('change', (e) => { state.g1Config = e.target.value; scheduleRebuild(true); });
  $('holeShape').addEventListener('change', (e) => { state.holeShape = e.target.value; scheduleRebuild(true); });
  $('gridType').addEventListener('change', (e) => { state.gridType = e.target.value; scheduleRebuild(true); });
  $('imgFit').addEventListener('change', (e) => { state.imgFit = e.target.value; scheduleRebuild(true); });
  $('chkContinuous').addEventListener('change', (e) => { state.mappingMode = e.target.checked ? 'continuous' : 'perGate'; scheduleRebuild(true); });
  $('chkInvert').addEventListener('change', (e) => { state.invert = e.target.checked; scheduleRebuild(true); });
  $('chkG1AlignTop').addEventListener('change', (e) => { state.g1AutoAlignTop = e.target.checked; scheduleRebuild(true); });
  $('chkG3MatchG2').addEventListener('change', (e) => { state.g3MatchG2 = e.target.checked; scheduleRebuild(true); });
  $('chkShowFrame').addEventListener('change', (e) => { state.showFrame = e.target.checked; scheduleRebuild(true); });
  $('chkArchContext').addEventListener('change', (e) => { state.showArchitecture = e.target.checked; scheduleRebuild(true); });
  $('chkDarkStudio').addEventListener('change', (e) => { state.darkStudio = e.target.checked; scheduleRebuild(true); });

  $('chkCustomColor').addEventListener('change', (e) => { state.useCustomColor = e.target.checked; scheduleRebuild(true); });
  $('customColor').addEventListener('input', (e) => {
    state.customColor = e.target.value;
    state.useCustomColor = true;
    $('chkCustomColor').checked = true;
    scheduleRebuild(false);
  });

  $('nameplateText').addEventListener('input', (e) => {
    const raw = e.target.value.trim();
    const parts = raw.split(/\s+/);
    state.nameplateText = parts.length === 2 ? `${parts[0]}\n${parts[1]}` : raw;
    scheduleRebuild(false);
  });

  // Live fold sliders (instant 60fps — NO geometry rebuild!)
  const applyFold = (val) => {
    state.foldPct = Number(val);
    $('foldPct').value = state.foldPct;
    $('foldPctSide').value = state.foldPct;
    $('val-foldPct').textContent = `${state.foldPct}%`;
    $('val-foldPctSide').textContent = `${state.foldPct}%`;
    viewer.setFold(state.foldPct);
  };
  $('foldPct').addEventListener('input', (e) => { stopFoldAnim(); applyFold(e.target.value); });
  $('foldPctSide').addEventListener('input', (e) => { stopFoldAnim(); applyFold(e.target.value); });

  function stopFoldAnim() {
    if (foldAnimRaf) cancelAnimationFrame(foldAnimRaf);
    foldAnimRaf = null;
    $('btnPlayFold').textContent = 'Animate Fold';
  }
  $('btnPlayFold').addEventListener('click', () => {
    if (foldAnimRaf) { stopFoldAnim(); return; }
    $('btnPlayFold').textContent = 'Stop';
    const step = () => {
      let next = state.foldPct + foldAnimDir * 0.65;
      if (next >= 100) { next = 100; foldAnimDir = -1; }
      if (next <= 0) { next = 0; foldAnimDir = 1; }
      applyFold(Math.round(next));
      foldAnimRaf = requestAnimationFrame(step);
    };
    foldAnimRaf = requestAnimationFrame(step);
  });
  $('btnResetFold').addEventListener('click', () => { stopFoldAnim(); applyFold(0); });

  // Sun sliders (instant 60fps!)
  $('sunAzimuth').addEventListener('input', (e) => {
    state.sunAzimuth = Number(e.target.value);
    $('val-sunAzimuth').textContent = `${state.sunAzimuth}°`;
    viewer.updateSun(state.sunAzimuth, state.sunElevation);
  });
  $('sunElevation').addEventListener('input', (e) => {
    state.sunElevation = Number(e.target.value);
    $('val-sunElevation').textContent = `${state.sunElevation}°`;
    viewer.updateSun(state.sunAzimuth, state.sunElevation);
  });

  // Ensure dock camera view buttons stay visually synced & reliably respond
  document.querySelectorAll('.dock-views button').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.dock-views button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      viewer.setCameraView(btn.dataset.view);
    });
  });

  // Export buttons
  const doMasterFacadeDxf = () => {
    const dxf = generateMasterDxf(currentLayout, currentPattern, state, 'facade');
    triggerDownload(`3-Gate_Master_Facade_T${state.thickness}mm.dxf`, dxf);
    showToast('Exported Master Facade DXF (1:1 mm)');
  };
  $('btnQuickDxf').addEventListener('click', doMasterFacadeDxf);
  $('btnExportMasterFacade').addEventListener('click', doMasterFacadeDxf);
  $('btnExportMasterFlat').addEventListener('click', () => {
    const dxf = generateMasterDxf(currentLayout, currentPattern, state, 'flat');
    triggerDownload(`3-Gate_Master_NestingRow_T${state.thickness}mm.dxf`, dxf);
    showToast('Exported Compact Nesting Row DXF (1:1 mm)');
  });
  $('btnExportAllPanels').addEventListener('click', () => {
    currentLayout.allPanels.forEach((panel, i) => {
      setTimeout(() => {
        const dxf = generatePanelDxf(panel, currentPattern.byPanel[panel.id], state);
        triggerDownload(`${panel.id}_${Math.round(panel.width)}x${Math.round(panel.height)}mm_T${state.thickness}.dxf`, dxf);
      }, i * 220);
    });
    showToast('Downloading all 9 individual panel DXFs...');
  });
  $('btnExportSvg').addEventListener('click', () => {
    const svg = generateMasterSvg(currentLayout, currentPattern, state);
    triggerDownload(`3-Gate_Master_T${state.thickness}mm.svg`, svg, 'image/svg+xml');
    showToast('Exported Master 1:1 mm SVG');
  });

  // Snapshot PNG
  $('btnSnapshot').addEventListener('click', () => {
    const dataUrl = viewer.capturePng();
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `GateForge_3Gate_Mockup.png`;
    a.click();
    showToast('Saved PNG mockup screenshot');
  });

  // Save / Load JSON design presets
  $('btnSaveJson').addEventListener('click', () => {
    triggerDownload('GateForge_3Gate_Design.json', JSON.stringify(state, null, 2), 'application/json');
    showToast('Saved design JSON');
  });
  $('btnLoadJson').addEventListener('click', () => $('jsonFileInput').click());
  $('jsonFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      try {
        const loaded = JSON.parse(txt);
        Object.assign(state, loaded);
        syncUiFromState();
        scheduleRebuild(true);
        showToast('Loaded design JSON');
      } catch {
        showToast('Invalid JSON file', '#ef4444', '#fff');
      }
    });
  });
}

// Initialize app
buildDynamicGrids();
syncUiFromState();
bindEvents();
rebuildAll();
