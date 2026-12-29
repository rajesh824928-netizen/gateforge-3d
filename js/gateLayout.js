// Exact 3-Gate (9-Panel) architectural layout & panel clearance calculator
// Coordinates in millimeters (mm), origin X=0 at left edge of Gate 1 opening, Y=0 at driveway ground level.

export function computeGateLayout(state) {
  const g1W = Number(state.g1Width);
  const g1H = Number(state.g1Height);
  const g2W = Number(state.g2Width);
  const g2H = Number(state.g2Height);
  const g3W = state.g3MatchG2 ? g2W : Number(state.g3Width);
  const g3H = state.g3MatchG2 ? g2H : Number(state.g3Height);

  const pier1W = Number(state.pier1Width);
  const pier2W = Number(state.pier2Width);
  const leftWallW = Number(state.leftWallWidth);

  const frameGap = Number(state.frameGap);      // side clearance at pier jambs
  const hingeGap = Number(state.hingeGap);      // gap between bi-fold leaves (L1-L2, R1-R2)
  const centerGap = Number(state.centerGap);    // center meeting gap (L2-R1)
  const bottomGap = Number(state.bottomGap);    // clearance under panel
  const topGap = Number(state.topGap);          // clearance below lintel

  // Align Gate 1 top flush with Gate 2 & Gate 3 by default (step rise = g2H - g1H when autoAlignTop)
  const g1StepOffset = state.g1AutoAlignTop ? Math.max(0, g2H - g1H) : Number(state.g1StepOffset);

  const g1X0 = 0;
  const g2X0 = g1X0 + g1W + pier1W;
  const g3X0 = g2X0 + g2W + pier2W;

  const totalSpanW = g3X0 + g3W;
  const maxOpeningTop = Math.max(g1StepOffset + g1H, g2H, g3H);

  // Build Gate 1 (Pedestrian) according to configured split mode
  const g1PanelH = Math.max(200, g1H - bottomGap - topGap);
  const g1Mode = state.g1Config || 'asym_opposing';
  const g1Panels = [];

  if (g1Mode === 'single') {
    const g1PanelW = Math.max(150, g1W - 2 * frameGap);
    g1Panels.push({
      id: 'G1-P1',
      gateId: 'G1',
      gateName: 'Gate 1 (Pedestrian)',
      role: 'Single Swing (4\'6")',
      indexInGate: 0,
      width: g1PanelW,
      height: g1PanelH,
      worldX: g1X0 + frameGap,
      worldY: g1StepOffset + bottomGap,
      localXInGate: frameGap,
      localYInGate: bottomGap,
      side: 'single',
      hingeSide: 'left',
      hasHandle: true,
    });
  } else {
    const netW = Math.max(300, g1W - 2 * frameGap - (g1Mode.includes('bifold') ? hingeGap : centerGap));
    const gapBetween = g1Mode.includes('bifold') ? hingeGap : centerGap;
    const isAsym = g1Mode.startsWith('asym');
    const ratio = isAsym ? (Number(state.g1LeftRatio) || 2 / 3) : 0.5;
    const p1W = Math.max(150, Math.round(netW * ratio));
    const p2W = Math.max(150, netW - p1W);

    const p2Hinge = g1Mode.includes('bifold_left') ? 'left' : 'right';
    const role1 = isAsym
      ? (g1Mode === 'asym_bifold_left' ? 'Bi-Fold Outer (3\'0")' : 'Active Door (3\'0")')
      : (g1Mode === 'equal_bifold_left' ? 'Bi-Fold Outer (2\'3")' : 'Left Swing (2\'3")');
    const role2 = isAsym
      ? (g1Mode === 'asym_bifold_left' ? 'Bi-Fold Inner (1\'6")' : 'Inactive Leaf (1\'6")')
      : (g1Mode === 'equal_bifold_left' ? 'Bi-Fold Inner (2\'3")' : 'Right Swing (2\'3")');

    g1Panels.push(
      {
        id: g1Mode.includes('bifold') ? 'G1-L1' : 'G1-P1',
        gateId: 'G1',
        gateName: 'Gate 1 (Pedestrian)',
        role: role1,
        indexInGate: 0,
        width: p1W,
        height: g1PanelH,
        worldX: g1X0 + frameGap,
        worldY: g1StepOffset + bottomGap,
        localXInGate: frameGap,
        localYInGate: bottomGap,
        side: 'left',
        hingeSide: 'left',
        hasHandle: true,
      },
      {
        id: g1Mode.includes('bifold') ? 'G1-L2' : 'G1-P2',
        gateId: 'G1',
        gateName: 'Gate 1 (Pedestrian)',
        role: role2,
        indexInGate: 1,
        width: p2W,
        height: g1PanelH,
        worldX: g1X0 + frameGap + p1W + gapBetween,
        worldY: g1StepOffset + bottomGap,
        localXInGate: frameGap + p1W + gapBetween,
        localYInGate: bottomGap,
        side: p2Hinge,
        hingeSide: p2Hinge,
        hasHandle: g1Mode === 'equal_double_swing',
      }
    );
  }

  // Helper for 4-panel bi-fold gate (2-fold left + 2-fold right)
  function buildBifold4(gateId, gateName, x0, width, height) {
    const netW = width - 2 * frameGap - 2 * hingeGap - centerGap;
    const panelW = Math.max(150, netW / 4);
    const panelH = Math.max(200, height - bottomGap - topGap);

    const xs = [
      x0 + frameGap,
      x0 + frameGap + panelW + hingeGap,
      x0 + frameGap + panelW * 2 + hingeGap + centerGap,
      x0 + frameGap + panelW * 3 + hingeGap * 2 + centerGap,
    ];

    const roles = ['Left Outer (L1)', 'Left Inner (L2)', 'Right Inner (R1)', 'Right Outer (R2)'];
    const shortIds = ['L1', 'L2', 'R1', 'R2'];
    const sides = ['left', 'left', 'right', 'right'];

    return shortIds.map((sid, idx) => ({
      id: `${gateId}-${sid}`,
      gateId,
      gateName,
      role: roles[idx],
      indexInGate: idx,
      width: panelW,
      height: panelH,
      worldX: xs[idx],
      worldY: bottomGap,
      localXInGate: xs[idx] - x0,
      localYInGate: bottomGap,
      side: sides[idx],
      hingeSide: idx < 2 ? 'left' : 'right',
      hasHandle: idx === 1 || idx === 2,
    }));
  }

  const g2Panels = buildBifold4('G2', 'Gate 2 (Main Bi-Fold)', g2X0, g2W, g2H);
  const g3Panels = buildBifold4('G3', 'Gate 3 (Second Bi-Fold)', g3X0, g3W, g3H);

  const gates = [
    {
      id: 'G1',
      name: 'Gate 1 — Pedestrian',
      shortName: 'Gate 1',
      type: 'swing',
      x0: g1X0,
      y0: g1StepOffset,
      width: g1W,
      height: g1H,
      panels: g1Panels,
    },
    {
      id: 'G2',
      name: 'Gate 2 — Main Bi-Fold (4 Panels)',
      shortName: 'Gate 2',
      type: 'bifold4',
      x0: g2X0,
      y0: 0,
      width: g2W,
      height: g2H,
      panels: g2Panels,
    },
    {
      id: 'G3',
      name: 'Gate 3 — Second Bi-Fold (4 Panels)',
      shortName: 'Gate 3',
      type: 'bifold4',
      x0: g3X0,
      y0: 0,
      width: g3W,
      height: g3H,
      panels: g3Panels,
    },
  ];

  const allPanels = [...g1Panels, ...g2Panels, ...g3Panels];

  return {
    gates,
    allPanels,
    totalSpanW,
    maxOpeningTop,
    leftWallW,
    pier1W,
    pier2W,
    g1StepOffset,
    g1X0,
    g2X0,
    g3X0,
    frameGap,
    hingeGap,
    centerGap,
    bottomGap,
    topGap,
    facadeCenterX: totalSpanW / 2,
  };
}
