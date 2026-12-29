// Pure-JS AutoCAD R12 (AC1009) ASCII DXF & SVG 1:1 mm Exporter
// R12 DXF is rock-solid across AutoCAD, LibreCAD, QCAD, SolidWorks, Fusion 360, SheetCam,
// RDWorks, LightBurn, CypCut, TruTops, and turret-punch CAM software with zero handle/dictionary fragility.

import { formatFtIn, MATERIALS, sheetWeightKg } from './units.js';

function num(v) {
  return Number(v).toFixed(4);
}

function buildDxfHeader(minX, minY, maxX, maxY) {
  return [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$ACADVER',
    '1', 'AC1009',
    '9', '$EXTMIN',
    '10', num(minX),
    '20', num(minY),
    '30', '0.0',
    '9', '$EXTMAX',
    '10', num(maxX),
    '20', num(maxY),
    '30', '0.0',
    '9', '$INSBASE',
    '10', '0.0',
    '20', '0.0',
    '30', '0.0',
    '0', 'ENDSEC',
  ].join('\r\n');
}

function buildDxfTables() {
  const layers = [
    { name: '0', color: 7, ltype: 'CONTINUOUS' },
    { name: 'OUTER_CUT', color: 1, ltype: 'CONTINUOUS' },     // Red: outer sheet perimeter cut
    { name: 'INNER_CUTS', color: 5, ltype: 'CONTINUOUS' },    // Blue: punched hole cuts
    { name: 'FRAME_REF', color: 3, ltype: 'DASHED' },         // Green: tube frame weld reference
    { name: 'HINGE_REF', color: 4, ltype: 'CONTINUOUS' },     // Cyan: barrel hinge position marks
    { name: 'INFO_TEXT', color: 7, ltype: 'CONTINUOUS' },     // White: labels & specs (non-cut)
    { name: 'GATE_DIVIDER', color: 8, ltype: 'DASHED' },      // Grey: gate grouping boxes
  ];

  const lines = [
    '0', 'SECTION',
    '2', 'TABLES',
    // Linetypes
    '0', 'TABLE',
    '2', 'LTYPE',
    '70', '2',
    '0', 'LTYPE',
    '2', 'CONTINUOUS',
    '70', '0',
    '3', 'Solid line',
    '72', '65',
    '73', '0',
    '40', '0.0',
    '0', 'LTYPE',
    '2', 'DASHED',
    '70', '0',
    '3', 'Dashed __ __ __ __',
    '72', '65',
    '73', '2',
    '40', '24.0',
    '49', '16.0',
    '49', '-8.0',
    '0', 'ENDTAB',
    // Layers
    '0', 'TABLE',
    '2', 'LAYER',
    '70', String(layers.length),
  ];

  for (const ly of layers) {
    lines.push(
      '0', 'LAYER',
      '2', ly.name,
      '70', '0',
      '62', String(ly.color),
      '6', ly.ltype
    );
  }

  lines.push('0', 'ENDTAB', '0', 'ENDSEC');
  return lines.join('\r\n');
}

function dxfClosedPolyline(layer, pts) {
  const out = [
    '0', 'POLYLINE',
    '8', layer,
    '66', '1',
    '70', '1', // closed
    '10', '0.0',
    '20', '0.0',
    '30', '0.0',
  ];
  for (const [x, y] of pts) {
    out.push(
      '0', 'VERTEX',
      '8', layer,
      '10', num(x),
      '20', num(y),
      '30', '0.0'
    );
  }
  out.push('0', 'SEQEND', '8', layer);
  return out.join('\r\n');
}

function dxfCircle(layer, cx, cy, r) {
  return [
    '0', 'CIRCLE',
    '8', layer,
    '10', num(cx),
    '20', num(cy),
    '30', '0.0',
    '40', num(r),
  ].join('\r\n');
}

function dxfText(layer, x, y, height, text) {
  return [
    '0', 'TEXT',
    '8', layer,
    '10', num(x),
    '20', num(y),
    '30', '0.0',
    '40', num(height),
    '1', String(text).replace(/[\r\n]+/g, ' '),
  ].join('\r\n');
}

function dxfRectPts(x, y, w, h) {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

function dxfHoleVertices(cx, cy, hole, offsetX = 0, offsetY = 0) {
  const x = cx + offsetX;
  const y = cy + offsetY;
  const r = hole.r;
  const shape = hole.shape || 'circle';

  if (shape === 'square') {
    return [
      [x - r, y - r],
      [x + r, y - r],
      [x + r, y + r],
      [x - r, y + r],
    ];
  }
  if (shape === 'diamond') {
    return [
      [x, y - r * 1.15],
      [x + r * 1.15, y],
      [x, y + r * 1.15],
      [x - r * 1.15, y],
    ];
  }
  if (shape === 'hex') {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    return pts;
  }
  if (shape === 'slot') {
    const halfH = r * 1.25;
    const halfW = r * 0.62;
    const segs = 6;
    const pts = [];
    // top semicircle
    for (let i = 0; i <= segs; i++) {
      const a = (Math.PI * i) / segs;
      pts.push([x + Math.cos(a) * halfW, y + (halfH - halfW) + Math.sin(a) * halfW]);
    }
    // bottom semicircle
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI + (Math.PI * i) / segs;
      pts.push([x + Math.cos(a) * halfW, y - (halfH - halfW) + Math.sin(a) * halfW]);
    }
    return pts;
  }
  return null;
}

function appendPanelEntities(entities, panel, panelPattern, ox, oy, state) {
  const w = panel.width;
  const h = panel.height;

  // Outer perimeter cut
  entities.push(dxfClosedPolyline('OUTER_CUT', dxfRectPts(ox, oy, w, h)));

  // Optional inner frame weld reference rectangle (tube width)
  const tubeW = Number(state.frameTubeWidth) || 0;
  if (state.showFrame && tubeW > 0) {
    entities.push(
      dxfClosedPolyline(
        'FRAME_REF',
        dxfRectPts(ox + tubeW, oy + tubeW, Math.max(10, w - 2 * tubeW), Math.max(10, h - 2 * tubeW))
      )
    );
  }

  // Barrel hinge reference marks at 10%, 50%, 90% height
  const hingeYs = [0.10, 0.50, 0.90].map((t) => oy + h * t);
  const hx = panel.hingeSide === 'right' ? ox + w : ox;
  for (const hy of hingeYs) {
    entities.push(dxfCircle('HINGE_REF', hx, hy, 8));
  }

  // Inner punch holes
  const holes = panelPattern?.holes || [];
  for (const hole of holes) {
    const cx = ox + hole.x;
    const cy = oy + hole.y;
    if ((hole.shape || 'circle') === 'circle') {
      entities.push(dxfCircle('INNER_CUTS', cx, cy, hole.r));
    } else {
      const verts = dxfHoleVertices(hole.x, hole.y, hole, ox, oy);
      if (verts) entities.push(dxfClosedPolyline('INNER_CUTS', verts));
    }
  }

  // Annotation text below panel (non-cut INFO_TEXT layer)
  const mat = MATERIALS[state.material] || MATERIALS.ms_terracotta;
  const netAreaMm2 = Math.max(0, w * h - (panelPattern?.openAreaMm2 || 0));
  const netKg = sheetWeightKg(netAreaMm2, state.thickness, mat.density);

  entities.push(dxfText('INFO_TEXT', ox, oy - 75, 42, `${panel.id}  |  ${w.toFixed(1)} x ${h.toFixed(1)} mm (${formatFtIn(w)} x ${formatFtIn(h)})`));
  entities.push(
    dxfText(
      'INFO_TEXT',
      ox,
      oy - 130,
      30,
      `${panel.role} | T=${state.thickness}mm ${mat.shortName} | Holes=${holes.length} | Open=${(panelPattern?.openAreaPct || 0).toFixed(1)}% | Wt~${netKg.toFixed(1)}kg`
    )
  );
}

/**
 * Generate AutoCAD R12 DXF for a single panel (origin 0,0 at panel bottom-left).
 */
export function generatePanelDxf(panel, panelPattern, state) {
  const entities = [];
  appendPanelEntities(entities, panel, panelPattern, 0, 0, state);

  entities.push(
    dxfText(
      'INFO_TEXT',
      0,
      panel.height + 60,
      34,
      `SCALE 1:1 MILLIMETERS (MM) | LAYERS: OUTER_CUT=RED, INNER_CUTS=BLUE, FRAME_REF=GREEN, HINGE_REF=CYAN, INFO_TEXT=WHITE`
    )
  );

  const header = buildDxfHeader(-50, -180, panel.width + 50, panel.height + 140);
  const tables = buildDxfTables();
  const entSec = ['0', 'SECTION', '2', 'ENTITIES', ...entities, '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
  return [header, tables, entSec].join('\r\n') + '\r\n';
}

/**
 * Generate Master AutoCAD R12 DXF containing all 9 panels arranged by Gate 1, Gate 2, Gate 3.
 * @param {'facade'|'flat'} mode - 'facade' keeps exact pier spacing; 'flat' compacts neatly for nesting.
 */
export function generateMasterDxf(layout, patternResult, state, mode = 'facade') {
  const entities = [];
  let maxX = 0;
  let maxY = 0;

  if (mode === 'facade') {
    for (const panel of layout.allPanels) {
      const pPat = patternResult.byPanel[panel.id];
      appendPanelEntities(entities, panel, pPat, panel.worldX, panel.worldY, state);
      maxX = Math.max(maxX, panel.worldX + panel.width);
      maxY = Math.max(maxY, panel.worldY + panel.height);
    }

    // Gate group reference boxes & headers
    for (const gate of layout.gates) {
      entities.push(dxfClosedPolyline('GATE_DIVIDER', dxfRectPts(gate.x0, gate.y0, gate.width, gate.height)));
      entities.push(
        dxfText(
          'INFO_TEXT',
          gate.x0,
          gate.y0 + gate.height + 90,
          55,
          `${gate.shortName.toUpperCase()}: ${formatFtIn(gate.width)} x ${formatFtIn(gate.height)} (${gate.width.toFixed(0)} x ${gate.height.toFixed(0)} mm) — ${gate.panels.length} PANEL${gate.panels.length > 1 ? 'S' : ''}`
        )
      );
      maxY = Math.max(maxY, gate.y0 + gate.height + 180);
    }
  } else {
    // Compact row layout with 120mm gap between sheets for CNC nesting
    let cursorX = 0;
    const sheetGap = 120;
    for (const panel of layout.allPanels) {
      const pPat = patternResult.byPanel[panel.id];
      appendPanelEntities(entities, panel, pPat, cursorX, 0, state);
      maxX = Math.max(maxX, cursorX + panel.width);
      maxY = Math.max(maxY, panel.height);
      cursorX += panel.width + sheetGap;
    }
    maxY += 160;
  }

  const mat = MATERIALS[state.material] || MATERIALS.ms_terracotta;
  const s = patternResult.stats;
  entities.push(
    dxfText(
      'INFO_TEXT',
      0,
      maxY + 80,
      70,
      `PARAMETRIC 3-GATE CNC MASTER DRAWING  |  UNITS: MILLIMETERS (1:1 SCALE)  |  THICKNESS: ${state.thickness} mm  |  ${mat.name.toUpperCase()}`
    )
  );
  const dieLine = s.isThreeSizes
    ? ` | 3 PUNCH DIES: D${s.sizeDias[0]}=${s.sizeCounts[0]}, D${s.sizeDias[1]}=${s.sizeCounts[1]}, D${s.sizeDias[2]}=${s.sizeCounts[2]}`
    : '';
  entities.push(
    dxfText(
      'INFO_TEXT',
      0,
      maxY + 10,
      44,
      `TOTAL PANELS: ${layout.allPanels.length} | TOTAL HOLES: ${s.totalHoles}${dieLine} | OPEN AREA: ${s.openAreaPct.toFixed(1)}% | CUT: ${(s.totalCutLengthMm / 1000).toFixed(1)} m | WT: ${s.totalNetWeightKg.toFixed(1)} kg | MIN WEB: ${s.minWebMm.toFixed(1)} mm`
    )
  );

  const header = buildDxfHeader(-100, -200, maxX + 100, maxY + 220);
  const tables = buildDxfTables();
  const entSec = ['0', 'SECTION', '2', 'ENTITIES', ...entities, '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
  return [header, tables, entSec].join('\r\n') + '\r\n';
}

/**
 * Generate 1:1 mm SVG (great for Laser/LightBurn/Illustrator/Inkscape preview).
 */
export function generateMasterSvg(layout, patternResult, state) {
  const pad = 200;
  const vw = layout.totalSpanW + pad * 2;
  const vh = layout.maxOpeningTop + pad * 2.4;

  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${vw.toFixed(1)}mm" height="${vh.toFixed(1)}mm" viewBox="${-pad} ${-pad} ${vw.toFixed(1)} ${vh.toFixed(1)}">`,
    `  <title>Parametric 3-Gate CNC Master Layout (1:1 mm)</title>`,
    `  <style>text{font-family:monospace;fill:#222}</style>`,
    `  <rect x="${-pad}" y="${-pad}" width="${vw.toFixed(1)}" height="${vh.toFixed(1)}" fill="#ffffff"/>`,
  ];

  const topY = layout.maxOpeningTop;

  for (const panel of layout.allPanels) {
    const pPat = patternResult.byPanel[panel.id];
    const ox = panel.worldX;
    const oy = topY - (panel.worldY + panel.height);
    parts.push(`  <g id="${panel.id}">`);
    parts.push(
      `    <rect x="${ox.toFixed(2)}" y="${oy.toFixed(2)}" width="${panel.width.toFixed(2)}" height="${panel.height.toFixed(2)}" fill="none" stroke="#dc2626" stroke-width="1.5"/>`
    );

    const holes = pPat?.holes || [];
    for (const h of holes) {
      const cx = ox + h.x;
      const cy = topY - (panel.worldY + h.y);
      if ((h.shape || 'circle') === 'circle') {
        parts.push(`    <circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${h.r.toFixed(2)}" fill="none" stroke="#1d4ed8" stroke-width="0.6"/>`);
      } else {
        const verts = dxfHoleVertices(h.x, h.y, h, 0, 0);
        if (verts) {
          const ptsStr = verts
            .map(([vx, vy]) => `${(ox + vx).toFixed(2)},${(topY - (panel.worldY + vy)).toFixed(2)}`)
            .join(' ');
          parts.push(`    <polygon points="${ptsStr}" fill="none" stroke="#1d4ed8" stroke-width="0.6"/>`);
        }
      }
    }
    parts.push(
      `    <text x="${ox.toFixed(1)}" y="${(oy + panel.height + 55).toFixed(1)}" font-size="38">${panel.id} (${panel.width.toFixed(0)}×${panel.height.toFixed(0)}mm)</text>`
    );
    parts.push(`  </g>`);
  }

  for (const gate of layout.gates) {
    const gy = topY - (gate.y0 + gate.height);
    parts.push(
      `  <text x="${gate.x0.toFixed(1)}" y="${(gy - 45).toFixed(1)}" font-size="52" font-weight="bold">${gate.shortName}: ${formatFtIn(gate.width)} × ${formatFtIn(gate.height)}</text>`
    );
  }

  parts.push(`</svg>`);
  return parts.join('\n');
}

export function triggerDownload(filename, content, mimeType = 'application/dxf') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
