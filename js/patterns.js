// Parametric & Image-to-Halftone Punch Pattern Engine
// Produces exact 1:1 mm cutout geometry shared by BOTH the Three.js 3D viewer and DXF/SVG exporters.

import { MATERIALS, sheetWeightKg } from './units.js';

export const PRESETS = [
  { id: 'forest_elephant', label: 'Forest & Elephant', desc: 'Majestic elephant under layered trees' },
  { id: 'forest_deer', label: 'Forest & Deer', desc: 'Continuous trees & stag (matches reference)' },
  { id: 'tropical_palms', label: 'Tropical Palms', desc: 'Breezy palm silhouettes across all 3 gates' },
  { id: 'mountain_ridge', label: 'Mountain Ridge', desc: 'Layered minimalist hills & sun disc' },
  { id: 'organic_waves', label: 'Flowing Waves', desc: 'Rhythmic sine-wave halftone ripples' },
  { id: 'geometric_jali', label: 'Modern Jali', desc: 'Interlocking diamond / star lattice' },
  { id: 'sunburst', label: 'Sunburst Halo', desc: 'Radial gradient centered on Gate 2' },
  { id: 'privacy_gradient', label: 'Privacy Gradient', desc: 'Solid base fading open toward the top' },
  { id: 'honeycomb_flow', label: 'Organic Flow', desc: 'Perlin-like cellular wave clusters' },
];

// Deterministic seeded pseudo-random helper
function mulberry32(seed) {
  let a = (seed | 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise for organic foliage / cellular flow
function valueNoise2D(x, y, seed = 42) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const hash = (ix, iy) => {
    let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, seed = 42, octaves = 3) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / norm;
}

/**
 * Draw stippled leafy canopy cluster reminiscent of architectural perforated trees
 * @param {number} opacity - 1.0 for crisp foreground hero trees, 0.35-0.5 for distant background trees
 */
function drawFoliageCluster(ctx, cx, cy, rx, ry, rand, density = 42, opacity = 1.0) {
  ctx.save();
  // Soft inner canopy body
  ctx.fillStyle = `rgba(0,0,0,${(0.68 * opacity).toFixed(2)})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 0.78, ry * 0.68, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Layered organic leaf tufts
  for (let i = 0; i < density; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand());
    const lx = cx + Math.cos(angle) * rx * dist;
    const ly = cy + Math.sin(angle) * ry * dist;
    const lr = (0.11 + rand() * 0.16) * Math.min(rx, ry * 1.45);
    const shade = (rand() < 0.25 ? 0.42 : rand() < 0.7 ? 0.84 : 0.98) * opacity;
    ctx.fillStyle = `rgba(0,0,0,${shade.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lr * 1.35, lr * 0.78, (rand() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw an elegant branching tree trunk + limbs
 * @param {number} opacity - 1.0 for foreground hero trees, 0.30-0.48 for distant background trees
 */
function drawBranch(ctx, x1, y1, cx, cy, x2, y2, w1, w2, opacity = 1.0) {
  ctx.save();
  ctx.strokeStyle = `rgba(0,0,0,${opacity.toFixed(2)})`;
  ctx.lineCap = 'round';
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const pt = (t) => {
      const m = 1 - t;
      return [
        m * m * x1 + 2 * m * t * cx + t * t * x2,
        m * m * y1 + 2 * m * t * cy + t * t * y2,
      ];
    };
    const p0 = pt(t0);
    const p1 = pt(t1);
    ctx.lineWidth = w1 + (w2 - w1) * ((t0 + t1) * 0.5);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.lineTo(p1[0], p1[1]);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw graceful standing stag/deer silhouette facing right (matches reference Gate 2!)
 */
function drawDeer(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Torso (slightly angled upward toward chest)
  ctx.beginPath();
  ctx.moveTo(-48, -42);
  ctx.bezierCurveTo(-30, -56, 12, -58, 36, -50);
  ctx.bezierCurveTo(48, -44, 52, -26, 40, -18);
  ctx.bezierCurveTo(18, -14, -22, -16, -42, -22);
  ctx.bezierCurveTo(-54, -26, -56, -36, -48, -42);
  ctx.fill();

  // Neck arching gracefully up
  ctx.beginPath();
  ctx.moveTo(22, -46);
  ctx.quadraticCurveTo(38, -74, 48, -96);
  ctx.lineTo(60, -90);
  ctx.quadraticCurveTo(54, -64, 46, -36);
  ctx.closePath();
  ctx.fill();

  // Head & muzzle
  ctx.beginPath();
  ctx.ellipse(58, -98, 16, 8.5, 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(64, -101);
  ctx.lineTo(79, -92);
  ctx.lineTo(75, -87);
  ctx.lineTo(58, -92);
  ctx.closePath();
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.ellipse(47, -108, 4.5, 11, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(42, -104, 3.8, 9, -0.95, 0, Math.PI * 2);
  ctx.fill();

  // Branched antlers
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(52, -104);
  ctx.quadraticCurveTo(52, -124, 42, -142);
  ctx.moveTo(50, -118);
  ctx.lineTo(64, -128);
  ctx.moveTo(46, -128);
  ctx.lineTo(56, -142);
  ctx.moveTo(44, -132);
  ctx.lineTo(31, -138);
  // Rear antler slightly offset
  ctx.moveTo(48, -105);
  ctx.quadraticCurveTo(42, -122, 26, -134);
  ctx.moveTo(39, -121);
  ctx.lineTo(36, -136);
  ctx.stroke();

  // Slender tail
  ctx.beginPath();
  ctx.ellipse(-52, -38, 7, 3.5, 0.85, 0, Math.PI * 2);
  ctx.fill();

  // 4 slender legs (slightly poised)
  ctx.lineWidth = 6.5;
  // Back far leg
  ctx.beginPath(); ctx.moveTo(-36, -24); ctx.lineTo(-42, 4); ctx.lineTo(-46, 36); ctx.stroke();
  // Back near leg (slight stride)
  ctx.lineWidth = 7.5;
  ctx.beginPath(); ctx.moveTo(-26, -22); ctx.lineTo(-28, 6); ctx.lineTo(-22, 36); ctx.stroke();
  // Front far leg (stepping slightly forward)
  ctx.lineWidth = 6.2;
  ctx.beginPath(); ctx.moveTo(26, -24); ctx.lineTo(36, 4); ctx.lineTo(44, 36); ctx.stroke();
  // Front near leg
  ctx.lineWidth = 7.2;
  ctx.beginPath(); ctx.moveTo(34, -22); ctx.lineTo(32, 8); ctx.lineTo(30, 36); ctx.stroke();

  ctx.restore();
}

/**
 * Draw crisp, unmistakable elephant silhouette facing right — proportioned for discrete 3-size halftone grids.
 * Designed with generous negative space around the tail, under the belly, between all 4 legs, and around the curled trunk & tusk.
 */
function drawElephant(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Solid arched torso + sloped rump (kept crisp pure black -> Size 3 Large holes!)
  ctx.beginPath();
  ctx.moveTo(-76, -48);
  ctx.bezierCurveTo(-72, -88, -26, -106, 20, -98);   // clean arched back
  ctx.bezierCurveTo(44, -94, 58, -82, 64, -68);      // shoulder dip
  ctx.bezierCurveTo(64, -40, 48, -22, 26, -20);      // chest
  ctx.bezierCurveTo(-2, -16, -34, -18, -58, -24);    // clean straight belly line
  ctx.bezierCurveTo(-72, -28, -78, -36, -76, -48);   // rounded rump
  ctx.fill();

  // Tall domed head
  ctx.beginPath();
  ctx.moveTo(40, -94);
  ctx.bezierCurveTo(52, -120, 88, -118, 96, -86);    // proud forehead
  ctx.bezierCurveTo(98, -70, 92, -52, 78, -46);      // lower cheek
  ctx.bezierCurveTo(62, -42, 46, -50, 40, -68);
  ctx.closePath();
  ctx.fill();

  // Distinct broad ear fanning backward (clearly visible above shoulder)
  ctx.beginPath();
  ctx.moveTo(52, -104);
  ctx.bezierCurveTo(22, -112, 8, -90, 14, -60);
  ctx.bezierCurveTo(18, -44, 34, -38, 48, -50);
  ctx.closePath();
  ctx.fill();

  // Sweeping S-curved raised trunk extending CLEANLY out into open sky
  // Big open sky gap underneath trunk so silhouette reads instantly from 30ft away!
  const trunkPts = [
    [92, -78, 22],
    [104, -64, 19],
    [120, -56, 16],
    [138, -62, 14],
    [152, -78, 12],
    [152, -96, 10],
    [140, -106, 9],
  ];
  for (let i = 0; i < trunkPts.length - 1; i++) {
    const [x1, y1, w1] = trunkPts[i];
    const [x2, y2, w2] = trunkPts[i + 1];
    ctx.lineWidth = (w1 + w2) * 0.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Forward-pointing tusk curving neatly below trunk (distinct open gap between tusk and trunk!)
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(86, -52);
  ctx.quadraticCurveTo(112, -38, 134, -46);
  ctx.stroke();

  // 4 wide-spaced columnar legs with BIG clean vertical gaps between each pair
  // Rear far leg
  ctx.beginPath();
  ctx.moveTo(-72, -32);
  ctx.lineTo(-76, 36);
  ctx.lineTo(-56, 36);
  ctx.lineTo(-54, -26);
  ctx.closePath();
  ctx.fill();

  // Rear near leg
  ctx.beginPath();
  ctx.moveTo(-36, -24);
  ctx.lineTo(-34, 36);
  ctx.lineTo(-14, 36);
  ctx.lineTo(-16, -20);
  ctx.closePath();
  ctx.fill();

  // Front far leg
  ctx.beginPath();
  ctx.moveTo(18, -24);
  ctx.lineTo(14, 36);
  ctx.lineTo(34, 36);
  ctx.lineTo(36, -20);
  ctx.closePath();
  ctx.fill();

  // Front near leg (stepping forward cleanly)
  ctx.beginPath();
  ctx.moveTo(48, -32);
  ctx.lineTo(58, 36);
  ctx.lineTo(78, 36);
  ctx.lineTo(66, -26);
  ctx.closePath();
  ctx.fill();

  // Trailing tail with clear gap behind rear leg
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-76, -48);
  ctx.quadraticCurveTo(-96, -32, -98, -2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-98, 4, 7, 10, 0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Generates the source grayscale canvas for the selected built-in preset.
 * Darker pixels (value -> 0) mean LARGER punched holes (matches reference!).
 * Lighter pixels (value -> 255) mean SMALLER punched holes / solid metal.
 */
export function buildPresetCanvas(presetId, widthPx, heightPx, seed = 42, forcedScenario = null) {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);

  // Clean white background (small background perforations)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  if (presetId === 'forest_deer' || presetId === 'forest_elephant') {
    const isElephant = presetId === 'forest_elephant';
    const isDefaultSeed = seed === 42;

    // Helper: draw hero animal (supports mirroring via flipX = 1 or -1)
    const placeAnimal = (species, xFrac, yFrac, scaleVal, flipX = 1) => {
      ctx.save();
      ctx.translate(widthPx * xFrac, heightPx * yFrac);
      ctx.scale(flipX, 1);
      if (species === 'elephant') {
        drawElephant(ctx, 0, 0, scaleVal);
      } else {
        drawDeer(ctx, 0, 0, scaleVal);
      }
      ctx.restore();
    };

    // Helper: draw a sculptural hero tree anchored cleanly at anchorX
    const placeHeroTree = (anchorX, leanDir, scale = 1, canopyY = 0.17, opacity = 1.0) => {
      const topX = anchorX + leanDir * (0.025 + rand() * 0.032) * scale;
      const midX = anchorX + leanDir * (0.008 + rand() * 0.015) * scale;
      const trunkBotW = (opacity < 0.8 ? 15 : 28) * scale;
      const trunkTopW = (opacity < 0.8 ? 6 : 10) * scale;
      const splitY = (opacity < 0.8 ? 0.44 : 0.30) + rand() * 0.05;

      drawBranch(ctx, widthPx * anchorX, heightPx * 1.02, widthPx * midX, heightPx * 0.64, widthPx * topX, heightPx * splitY, trunkBotW, trunkTopW, opacity);

      if (opacity < 0.8) {
        // Softer slender distant background tree (Size 2 Medium holes!)
        drawFoliageCluster(ctx, widthPx * topX, heightPx * (splitY - 0.01), widthPx * (0.040 + rand() * 0.010) * scale, heightPx * (0.088 + rand() * 0.02), rand, 32, opacity);
      } else {
        // Full branching canopy strictly high up so animals underneath have clean sky headroom!
        const b1End = topX - 0.048 * scale - rand() * 0.025;
        const b2End = topX + 0.048 * scale + rand() * 0.025;
        const bY = canopyY + 0.075 + rand() * 0.03;
        drawBranch(ctx, widthPx * (anchorX + (topX - anchorX) * 0.55), heightPx * 0.50, widthPx * ((anchorX + b1End) * 0.5), heightPx * 0.35, widthPx * b1End, heightPx * bY, 13 * scale, 4.5, opacity);
        drawBranch(ctx, widthPx * (anchorX + (topX - anchorX) * 0.60), heightPx * 0.47, widthPx * ((anchorX + b2End) * 0.5), heightPx * 0.33, widthPx * b2End, heightPx * (bY + 0.01), 13 * scale, 4.5, opacity);

        drawFoliageCluster(ctx, widthPx * topX, heightPx * canopyY, widthPx * (0.082 + rand() * 0.022) * scale, heightPx * (0.082 + rand() * 0.014), rand, 85, opacity);
        drawFoliageCluster(ctx, widthPx * b1End, heightPx * (canopyY + 0.035), widthPx * (0.052 + rand() * 0.014) * scale, heightPx * (0.062 + rand() * 0.012), rand, 50, opacity);
        drawFoliageCluster(ctx, widthPx * b2End, heightPx * (canopyY + 0.04), widthPx * (0.050 + rand() * 0.014) * scale, heightPx * (0.060 + rand() * 0.012), rand, 46, opacity);
      }
    };

    // Exclusion zones so background trees NEVER touch hero trees or animals!
    const excluded = [];
    const isClear = (x, radius = 0.045) => excluded.every((z) => Math.abs(x - z.x) > z.r + radius);

    // Choose placement layout: cycle deterministically when forcedScenario is given, or pick from 4 scenarios
    const scenario = forcedScenario !== null && forcedScenario !== undefined
      ? (Math.abs(Math.floor(forcedScenario)) % 4)
      : (isDefaultSeed ? 0 : Math.floor(rand() * 4));
    const primarySpecies = isElephant ? 'elephant' : 'deer';
    const secondarySpecies = isElephant ? 'deer' : 'elephant';

    // ─── GATE 1 (x: 0.00 → 0.16): Always keep a sculptural tree anchored cleanly inside Gate 1 ───
    const g1TreeX = isDefaultSeed ? 0.056 : 0.040 + rand() * 0.050;
    const g1Lean = isDefaultSeed ? 1 : (g1TreeX < 0.065 ? 1 : -1);
    placeHeroTree(g1TreeX, g1Lean, 0.78, isDefaultSeed ? 0.22 : 0.18 + rand() * 0.05, 1.0);
    excluded.push({ x: g1TreeX, r: 0.048 });

    // ─── GATE 2 (0.20 → 0.58) & GATE 3 (0.62 → 1.00): Dynamic hero animal & tree placement! ───
    const heroScale = primarySpecies === 'elephant'
      ? (heightPx / (isDefaultSeed ? 305 : 290 + rand() * 30))
      : (heightPx / (isDefaultSeed ? 285 : 270 + rand() * 30));

    if (scenario === 0) {
      // Hero animal on Gate 2 Left facing RIGHT; hero tree on Gate 2 Right; Gate 3 hero tree centered
      const animalX = isDefaultSeed ? 0.305 : 0.295 + rand() * 0.025;
      placeAnimal(primarySpecies, animalX, primarySpecies === 'elephant' ? 0.81 : 0.84, heroScale, 1);
      excluded.push({ x: animalX + 0.015, r: 0.125 });

      const g2TreeX = isDefaultSeed ? 0.502 : 0.490 + rand() * 0.032;
      placeHeroTree(g2TreeX, -1, 1.0, 0.155 + rand() * 0.02, 1.0);
      excluded.push({ x: g2TreeX, r: 0.055 });

      const g3TreeX = isDefaultSeed ? 0.812 : 0.770 + rand() * 0.085;
      placeHeroTree(g3TreeX, rand() > 0.5 ? 1 : -1, 0.96, 0.175 + rand() * 0.02, 1.0);
      excluded.push({ x: g3TreeX, r: 0.055 });

      // Optional smaller companion animal in Gate 3 on shuffled seeds!
      if (!isDefaultSeed && rand() > 0.45) {
        const compX = g3TreeX > 0.81 ? 0.695 : 0.915;
        const compFlip = g3TreeX > 0.81 ? 1 : -1;
        placeAnimal(secondarySpecies, compX, 0.86, heightPx / 390, compFlip);
        excluded.push({ x: compX, r: 0.075 });
      }
    } else if (scenario === 1) {
      // Mirrored Gate 2: Hero tree on Gate 2 LEFT; Hero animal on Gate 2 RIGHT facing LEFT!
      const g2TreeX = 0.268 + rand() * 0.026;
      placeHeroTree(g2TreeX, 1, 1.0, 0.16 + rand() * 0.02, 1.0);
      excluded.push({ x: g2TreeX, r: 0.055 });

      const animalX = 0.468 + rand() * 0.022;
      placeAnimal(primarySpecies, animalX, primarySpecies === 'elephant' ? 0.81 : 0.84, heroScale, -1);
      excluded.push({ x: animalX - 0.015, r: 0.125 });

      const g3TreeX = 0.760 + rand() * 0.10;
      placeHeroTree(g3TreeX, rand() > 0.5 ? 1 : -1, 0.98, 0.17 + rand() * 0.025, 1.0);
      excluded.push({ x: g3TreeX, r: 0.055 });

      if (rand() > 0.5) {
        const compX = g3TreeX > 0.80 ? 0.695 : 0.910;
        placeAnimal(primarySpecies === 'elephant' ? 'elephant' : 'deer', compX, 0.86, heightPx / 420, g3TreeX > 0.80 ? 1 : -1);
        excluded.push({ x: compX, r: 0.075 });
      }
    } else if (scenario === 2) {
      // Hero animal in GATE 3 LEFT facing right; Gate 2 gets majestic wide twin-tree grove!
      const g2LeftX = 0.295 + rand() * 0.025;
      const g2RightX = 0.485 + rand() * 0.025;
      placeHeroTree(g2LeftX, 1, 0.94, 0.16 + rand() * 0.02, 1.0);
      placeHeroTree(g2RightX, -1, 0.98, 0.17 + rand() * 0.025, 1.0);
      excluded.push({ x: g2LeftX, r: 0.055 }, { x: g2RightX, r: 0.055 });

      const animalX = 0.725 + rand() * 0.022;
      placeAnimal(primarySpecies, animalX, primarySpecies === 'elephant' ? 0.81 : 0.84, heroScale, 1);
      excluded.push({ x: animalX + 0.015, r: 0.125 });

      const g3TreeX = 0.905 + rand() * 0.025;
      placeHeroTree(g3TreeX, -1, 0.96, 0.165 + rand() * 0.02, 1.0);
      excluded.push({ x: g3TreeX, r: 0.055 });

      // Optional companion deer/calf in Gate 2 wide clearing!
      if (rand() > 0.4) {
        const compX = 0.392;
        placeAnimal(secondarySpecies, compX, 0.85, heightPx / 365, rand() > 0.5 ? 1 : -1);
        excluded.push({ x: compX, r: 0.07 });
      }
    } else {
      // Hero animal in GATE 3 RIGHT facing LEFT; Hero tree on Gate 3 Left; Gate 2 balanced single grove + optional calf!
      const g2TreeX = 0.390 + (rand() - 0.5) * 0.08;
      placeHeroTree(g2TreeX, rand() > 0.5 ? 1 : -1, 1.05, 0.16 + rand() * 0.02, 1.0);
      excluded.push({ x: g2TreeX, r: 0.06 });

      if (rand() > 0.35) {
        const compX = g2TreeX > 0.39 ? 0.270 : 0.510;
        placeAnimal(secondarySpecies, compX, 0.85, heightPx / 350, g2TreeX > 0.39 ? 1 : -1);
        excluded.push({ x: compX, r: 0.08 });
      }

      const g3TreeX = 0.695 + rand() * 0.022;
      placeHeroTree(g3TreeX, 1, 0.95, 0.165 + rand() * 0.02, 1.0);
      excluded.push({ x: g3TreeX, r: 0.055 });

      const animalX = 0.880 + rand() * 0.020;
      placeAnimal(primarySpecies, animalX, primarySpecies === 'elephant' ? 0.81 : 0.84, heroScale, -1);
      excluded.push({ x: animalX - 0.015, r: 0.125 });
    }

    // ═══ LAYER 1: DISTANT SOFT BACKGROUND TREES (Size 2 Medium Holes) ═══
    // Automatically placed strictly in verified clear gaps outside all hero exclusion zones!
    const bgCandidates = isDefaultSeed
      ? [0.142, 0.560, 0.665, 0.948]
      : [0.135, 0.232, 0.340, 0.450, 0.558, 0.665, 0.770, 0.865, 0.948].sort(() => rand() - 0.5);

    ctx.save();
    let placedBg = 0;
    const maxBg = isDefaultSeed ? 4 : 3 + Math.floor(rand() * 2);
    for (const bx of bgCandidates) {
      if (placedBg >= maxBg) break;
      // Don't place background trees inside concrete piers (0.164-0.200 or 0.582-0.618)
      if ((bx > 0.155 && bx < 0.212) || (bx > 0.572 && bx < 0.630)) continue;
      if (!isClear(bx, 0.042)) continue;
      placeHeroTree(bx, rand() > 0.5 ? 1 : -1, 0.88 + rand() * 0.22, 0.44, 0.50);
      excluded.push({ x: bx, r: 0.045 });
      placedBg++;
    }
    ctx.restore();
  } else if (presetId === 'tropical_palms') {
    const count = 4 + Math.floor(rand() * 2);
    const palms = [];
    for (let i = 0; i < count; i++) {
      const bx = (i + 0.35 + rand() * 0.35) / count;
      if ((bx > 0.155 && bx < 0.21) || (bx > 0.575 && bx < 0.625)) continue;
      palms.push({
        bx,
        tx: bx + (rand() - 0.5) * 0.09,
        ty: 0.19 + rand() * 0.16,
        r: 0.11 + rand() * 0.05,
      });
    }
    for (const p of palms) {
      drawBranch(ctx, p.bx * widthPx, heightPx * 1.02, ((p.bx + p.tx) * 0.5 + (rand() - 0.5) * 0.04) * widthPx, heightPx * 0.62, p.tx * widthPx, p.ty * heightPx, 22, 8);
      for (let f = 0; f < 9; f++) {
        const a = (Math.PI * 2 * f) / 9 + (rand() - 0.5) * 0.25;
        const len = p.r * widthPx * (0.75 + rand() * 0.45);
        const fx = p.tx * widthPx + Math.cos(a) * len;
        const fy = p.ty * heightPx + Math.sin(a) * len * 0.55 + Math.abs(Math.cos(a)) * 42;
        drawBranch(ctx, p.tx * widthPx, p.ty * heightPx, (p.tx * widthPx + fx) * 0.5, (p.ty * heightPx + fy) * 0.5 - 24, fx, fy, 11, 2);
        // Frond leaflets
        for (let k = 0.2; k <= 0.95; k += 0.11) {
          const lx = p.tx * widthPx + (fx - p.tx * widthPx) * k;
          const ly = p.ty * heightPx + (fy - p.ty * heightPx) * k - Math.sin(k * Math.PI) * 12;
          ctx.fillStyle = '#000';
          ctx.beginPath();
          ctx.ellipse(lx, ly + 10, 4, 15 * (1 - k * 0.4), a * 0.25 + 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } else if (presetId === 'mountain_ridge') {
    // Rising sun disc centered on Gate 2
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.beginPath();
    ctx.arc(widthPx * 0.42, heightPx * 0.34, heightPx * 0.20, 0, Math.PI * 2);
    ctx.fill();

    const ridges = [
      { base: 0.56, amp: 0.22, freq: 2.3, shade: 'rgba(0,0,0,0.42)', phase: 0.5 },
      { base: 0.70, amp: 0.18, freq: 3.1, shade: 'rgba(0,0,0,0.72)', phase: 2.1 },
      { base: 0.84, amp: 0.11, freq: 4.5, shade: 'rgba(0,0,0,0.95)', phase: 4.2 },
    ];
    for (const r of ridges) {
      ctx.fillStyle = r.shade;
      ctx.beginPath();
      ctx.moveTo(0, heightPx);
      for (let x = 0; x <= widthPx; x += 6) {
        const u = x / widthPx;
        const y = heightPx * (r.base - Math.abs(Math.sin(u * Math.PI * r.freq + r.phase)) * r.amp - 0.05 * Math.sin(u * 19 + r.phase));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(widthPx, heightPx);
      ctx.closePath();
      ctx.fill();
    }
  } else if (presetId === 'organic_waves') {
    const imgData = ctx.createImageData(widthPx, heightPx);
    for (let y = 0; y < heightPx; y++) {
      const ny = y / heightPx;
      for (let x = 0; x < widthPx; x++) {
        const nx = x / widthPx;
        const w1 = Math.sin(nx * Math.PI * 6 + ny * 3.2 + Math.sin(ny * 6.0) * 1.1);
        const w2 = Math.cos(nx * Math.PI * 10 - ny * 4.8);
        const v = (0.5 + 0.34 * w1 + 0.16 * w2);
        const g = Math.max(0, Math.min(255, Math.round((1 - v) * 255)));
        const idx = (y * widthPx + x) * 4;
        imgData.data[idx] = g;
        imgData.data[idx + 1] = g;
        imgData.data[idx + 2] = g;
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else if (presetId === 'geometric_jali') {
    const imgData = ctx.createImageData(widthPx, heightPx);
    for (let y = 0; y < heightPx; y++) {
      const ny = y / heightPx;
      for (let x = 0; x < widthPx; x++) {
        const nx = x / widthPx;
        const u = nx * 16;
        const v = ny * 5;
        const diamond = Math.abs((u % 1) - 0.5) + Math.abs((v % 1) - 0.5);
        const ring = Math.abs(Math.sin(diamond * Math.PI * 2));
        const g = Math.max(0, Math.min(255, Math.round(ring * 245)));
        const idx = (y * widthPx + x) * 4;
        imgData.data[idx] = g;
        imgData.data[idx + 1] = g;
        imgData.data[idx + 2] = g;
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  } else if (presetId === 'sunburst') {
    const cx = widthPx * 0.42;
    const cy = heightPx * 0.48;
    const maxR = Math.hypot(widthPx * 0.6, heightPx * 0.7);
    const grad = ctx.createRadialGradient(cx, cy, maxR * 0.04, cx, cy, maxR);
    grad.addColorStop(0, '#000000');
    grad.addColorStop(0.28, '#282828');
    grad.addColorStop(0.62, '#a8a8a8');
    grad.addColorStop(1, '#f4f4f4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, widthPx, heightPx);
    // Subtle sun rays
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 10;
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * 2 * i) / 24;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
      ctx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
      ctx.stroke();
    }
  } else if (presetId === 'privacy_gradient') {
    const grad = ctx.createLinearGradient(0, 0, 0, heightPx);
    grad.addColorStop(0, '#080808');   // Open big holes at top
    grad.addColorStop(0.42, '#5a5a5a');
    grad.addColorStop(0.75, '#dadada');
    grad.addColorStop(1, '#ffffff');   // Private solid small holes at bottom
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, widthPx, heightPx);
  } else if (presetId === 'honeycomb_flow') {
    const imgData = ctx.createImageData(widthPx, heightPx);
    for (let y = 0; y < heightPx; y++) {
      for (let x = 0; x < widthPx; x++) {
        const n = fbm(x / 110, y / 110, seed, 4);
        const ridge = Math.pow(Math.max(0, Math.min(1, n * 1.4 - 0.15)), 1.3);
        const g = Math.max(0, Math.min(255, Math.round((1 - ridge) * 255)));
        const idx = (y * widthPx + x) * 4;
        imgData.data[idx] = g;
        imgData.data[idx + 1] = g;
        imgData.data[idx + 2] = g;
        imgData.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

/**
 * Draw user-uploaded image onto source canvas with cover/contain/stretch, zoom, pan, and contrast.
 */
function buildImageCanvas(img, widthPx, heightPx, state) {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return canvas;

  const scaleFactor = Number(state.imgScale) || 1;
  let drawW = widthPx;
  let drawH = heightPx;

  if (state.imgFit === 'cover') {
    const s = Math.max(widthPx / iw, heightPx / ih) * scaleFactor;
    drawW = iw * s;
    drawH = ih * s;
  } else if (state.imgFit === 'contain') {
    const s = Math.min(widthPx / iw, heightPx / ih) * scaleFactor;
    drawW = iw * s;
    drawH = ih * s;
  } else {
    drawW = widthPx * scaleFactor;
    drawH = heightPx * scaleFactor;
  }

  const dx = (widthPx - drawW) * 0.5 + (Number(state.imgOffsetX) / 100) * widthPx * 0.5;
  const dy = (heightPx - drawH) * 0.5 + (Number(state.imgOffsetY) / 100) * heightPx * 0.5;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  return canvas;
}

/**
 * Compute luminance array from canvas (0 = dark -> big hole, 1 = light -> small hole)
 */
function sampleLuminanceMap(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    lum[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
  }
  return { w, h, lum };
}

function sampleLumAt(map, u, v) {
  // u: 0..1 left→right, v: 0..1 bottom→top (flip Y for canvas image)
  const cu = Math.max(0, Math.min(0.9999, u));
  const cv = Math.max(0, Math.min(0.9999, 1 - v));
  const x = Math.floor(cu * map.w);
  const y = Math.floor(cv * map.h);
  return map.lum[y * map.w + x];
}

function holeArea(r, shape) {
  if (shape === 'square') return (2 * r) * (2 * r);
  if (shape === 'diamond') return 2 * (r * 1.15) * (r * 1.15);
  if (shape === 'hex') return 2.598076 * r * r;
  if (shape === 'slot') {
    const hw = r * 0.62;
    const hh = r * 1.25;
    return Math.PI * hw * hw + (2 * hw) * (2 * (hh - hw));
  }
  return Math.PI * r * r;
}

function holePerimeter(r, shape) {
  if (shape === 'square') return 8 * r;
  if (shape === 'diamond') return 4 * Math.SQRT2 * r * 1.15;
  if (shape === 'hex') return 6 * r;
  if (shape === 'slot') {
    const hw = r * 0.62;
    const hh = r * 1.25;
    return 2 * Math.PI * hw + 4 * (hh - hw);
  }
  return 2 * Math.PI * r;
}

/**
 * Main entry: generate exact per-panel hole list + source preview canvas + CNC audit stats.
 */
export function generatePattern(layout, state, uploadedImage = null) {
  const srcW = 1000;
  const aspect = Math.max(0.18, layout.maxOpeningTop / layout.totalSpanW);
  const srcH = Math.max(180, Math.round(srcW * aspect));

  const useUploaded = state.sourceMode === 'image' && uploadedImage;
  const sourceCanvas = useUploaded
    ? buildImageCanvas(uploadedImage, srcW, srcH, state)
    : buildPresetCanvas(state.preset, srcW, srcH, Number(state.seed) || 42, state.scenario);

  const lumMap = sampleLuminanceMap(sourceCanvas);

  const pitch = Math.max(14, Number(state.pitch));
  const minDia = Math.max(0, Number(state.minHoleDia));
  const maxDia = Math.max(minDia + 1, Number(state.maxHoleDia));
  const minR = minDia / 2;
  const maxR = maxDia / 2;

  const borderSide = Math.max(0, Number(state.borderSide));
  const borderTopBottom = Math.max(0, Number(state.borderTopBottom));
  const contrast = Number(state.contrast) || 1.25;
  const gamma = Number(state.gamma) || 1.0;
  const invert = Boolean(state.invert);
  const gridType = state.gridType || 'square';
  const shape = state.holeShape || 'circle';
  const continuous = state.mappingMode !== 'perGate';
  const thickness = Number(state.thickness) || 3;
  const mat = MATERIALS[state.material] || MATERIALS.ms_terracotta;

  const rowStep = gridType === 'staggered' ? pitch * 0.866025 : pitch;

  const byPanel = {};
  let totalHoles = 0;
  let totalSheetAreaMm2 = 0;
  let totalOpenAreaMm2 = 0;
  let totalCutLengthMm = 0;
  let minWebMm = Infinity;
  let minHoleDiaUsed = Infinity;
  let maxHoleDiaUsed = 0;
  let smallHoleCount = 0;
  const sizeCounts = [0, 0, 0];
  const isThreeSizes = (state.sizeMode || '3sizes') === '3sizes';
  const s1Dia = Math.max(0, Number(state.holeSize1 ?? 12));
  const s2Dia = Math.max(s1Dia + 1, Number(state.holeSize2 ?? 24));
  const s3Dia = Math.max(s2Dia + 1, Number(state.holeSize3 ?? 36));
  const tMed = 0.25;
  const tLarge = 0.68;

  for (const panel of layout.allPanels) {
    const pw = panel.width;
    const ph = panel.height;
    totalSheetAreaMm2 += pw * ph;

    // Usable inner punching box
    const xStart = borderSide;
    const xEnd = pw - borderSide;
    const yStart = borderTopBottom;
    const yEnd = ph - borderTopBottom;
    const innerW = xEnd - xStart;
    const innerH = yEnd - yStart;

    const holes = [];
    let openAreaMm2 = 0;
    let cutLenMm = 0;
    let panelMinWeb = Infinity;

    if (innerW > pitch && innerH > rowStep) {
      // Align grid globally in continuous mode so adjacent panels line up seamlessly!
      const nRows = Math.max(1, Math.floor(innerH / rowStep));
      const yPad = (innerH - (nRows - 1) * rowStep) * 0.5;
      const nColsBase = Math.max(1, Math.floor(innerW / pitch));
      const xPad = (innerW - (nColsBase - 1) * pitch) * 0.5;

      // Track previous row for fast nearest-neighbor web thickness check
      let prevRow = [];

      for (let rIdx = 0; rIdx < nRows; rIdx++) {
        const ly = yStart + yPad + rIdx * rowStep;
        const isOdd = rIdx % 2 === 1;
        const rowShift = (gridType === 'staggered' || gridType === 'brick') && isOdd ? pitch * 0.5 : 0;
        const curRow = [];

        const colCount = rowShift > 0 ? Math.max(1, nColsBase - 1) : nColsBase;
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const lx = xStart + xPad + rowShift + cIdx * pitch;
          if (lx < xStart + 1 || lx > xEnd - 1) continue;

          // Compute normalized UV in source canvas
          let u, v;
          if (continuous) {
            u = (panel.worldX + lx) / layout.totalSpanW;
            v = (panel.worldY + ly) / layout.maxOpeningTop;
          } else {
            u = lx / pw;
            v = ly / ph;
          }

          let lum = sampleLumAt(lumMap, u, v);
          if (invert) lum = 1 - lum;
          // Apply contrast around 0.5 & gamma curve
          lum = (lum - 0.5) * contrast + 0.5;
          lum = Math.max(0, Math.min(1, lum));
          // Darkness = larger hole size (matches dark hero trees/elephant = big punched circles!)
          let tone = Math.pow(1 - lum, gamma);

          let rad;
          if (isThreeSizes) {
            if (tone >= tLarge) {
              rad = s3Dia / 2;
            } else if (tone >= tMed) {
              rad = s2Dia / 2;
            } else {
              rad = s1Dia / 2;
            }
          } else {
            rad = minR + (maxR - minR) * tone;
          }
          // Skip tiny holes below practical cutoff (e.g. < 0.8 mm)
          if (rad < 0.4) continue;

          // Clamp max radius so adjacent holes never completely collide beyond pitch - 1mm
          const hardMaxR = Math.max(0.5, pitch * 0.49);
          if (rad > hardMaxR) rad = hardMaxR;

          // Respect sheet border margins strictly
          const distEdge = Math.min(lx - 0, pw - lx, ly - 0, ph - ly);
          if (rad > distEdge - 2) continue;

          if (isThreeSizes) {
            if (tone >= tLarge) sizeCounts[2]++;
            else if (tone >= tMed) sizeCounts[1]++;
            else sizeCounts[0]++;
          }

          const hole = { x: lx, y: ly, r: rad, shape };
          holes.push(hole);
          curRow.push(hole);

          const dia = rad * 2;
          if (dia < minHoleDiaUsed) minHoleDiaUsed = dia;
          if (dia > maxHoleDiaUsed) maxHoleDiaUsed = dia;
          if (dia < thickness) smallHoleCount++;

          const ha = holeArea(rad, shape);
          openAreaMm2 += ha;
          cutLenMm += holePerimeter(rad, shape);

          // Check web against left neighbor in same row
          if (curRow.length >= 2) {
            const left = curRow[curRow.length - 2];
            const web = Math.hypot(hole.x - left.x, hole.y - left.y) - (hole.r + left.r);
            if (web < panelMinWeb) panelMinWeb = web;
          }
          // Check web against nearest neighbors in previous row
          for (let p = prevRow.length - 1; p >= 0; p--) {
            const pr = prevRow[p];
            if (Math.abs(pr.x - hole.x) > pitch * 1.15) continue;
            const web = Math.hypot(hole.x - pr.x, hole.y - pr.y) - (hole.r + pr.r);
            if (web < panelMinWeb) panelMinWeb = web;
          }
        }
        prevRow = curRow;
      }

      // Outer perimeter cut length
      cutLenMm += 2 * (pw + ph);
    }

    const panelArea = pw * ph;
    const openPct = panelArea > 0 ? (openAreaMm2 / panelArea) * 100 : 0;
    const netArea = Math.max(0, panelArea - openAreaMm2);

    byPanel[panel.id] = {
      holes,
      openAreaMm2,
      openAreaPct: openPct,
      cutLengthMm: cutLenMm,
      rawWeightKg: sheetWeightKg(panelArea, thickness, mat.density),
      netWeightKg: sheetWeightKg(netArea, thickness, mat.density),
      minWebMm: Number.isFinite(panelMinWeb) ? panelMinWeb : pitch,
    };

    totalHoles += holes.length;
    totalOpenAreaMm2 += openAreaMm2;
    totalCutLengthMm += cutLenMm;
    if (panelMinWeb < minWebMm) minWebMm = panelMinWeb;
  }

  const openAreaPct = totalSheetAreaMm2 > 0 ? (totalOpenAreaMm2 / totalSheetAreaMm2) * 100 : 0;
  const totalRawWeightKg = sheetWeightKg(totalSheetAreaMm2, thickness, mat.density);
  const totalNetWeightKg = sheetWeightKg(Math.max(0, totalSheetAreaMm2 - totalOpenAreaMm2), thickness, mat.density);

  // CNC Manufacturability warnings
  const warnings = [];
  if (!Number.isFinite(minWebMm)) minWebMm = pitch;
  if (!Number.isFinite(minHoleDiaUsed)) minHoleDiaUsed = 0;

  if (minWebMm < thickness * 0.9) {
    warnings.push({
      level: 'error',
      msg: `Tight metal web (${minWebMm.toFixed(1)} mm) is below ${thickness} mm sheet thickness — risk of warping/melt-through during cutting.`,
    });
  } else if (minWebMm < thickness * 1.5) {
    warnings.push({
      level: 'warn',
      msg: `Narrow web (${minWebMm.toFixed(1)} mm). Good for fiber laser; plasma/turret punch prefers ≥ ${(thickness * 1.5).toFixed(1)} mm.`,
    });
  }

  if (smallHoleCount > 0) {
    warnings.push({
      level: 'warn',
      msg: `${smallHoleCount} hole${smallHoleCount > 1 ? 's are' : ' is'} smaller than sheet thickness (${thickness} mm). Increase Min Hole Dia for clean laser/punch cuts.`,
    });
  }

  if (openAreaPct > 55) {
    warnings.push({
      level: 'warn',
      msg: `High open area (${openAreaPct.toFixed(1)}%) — consider thicker sheet or perimeter stiffeners for rigidity.`,
    });
  }

  return {
    sourceCanvas,
    byPanel,
    stats: {
      totalHoles,
      totalOpenAreaMm2,
      openAreaPct,
      totalCutLengthMm,
      totalRawWeightKg,
      totalNetWeightKg,
      minWebMm,
      minHoleDiaUsed,
      maxHoleDiaUsed,
      smallHoleCount,
      isThreeSizes,
      sizeDias: [s1Dia, s2Dia, s3Dia],
      sizeCounts,
      warnings,
    },
  };
}

/**
 * Natural-language Idea Prompt -> parameter overrides
 * Lets users type phrases like "modern waves large holes privacy bottom hex"
 */
export function parseIdeaPrompt(text) {
  const q = (text || '').toLowerCase();
  const patch = {};

  // Pattern preset detection
  if (/elephant|tusker|gaja|jumbo/.test(q)) {
    patch.preset = 'forest_elephant';
    patch.sourceMode = 'preset';
  } else if (/deer|stag|forest|tree|banyan|nature|leaf|leaves|wood/.test(q)) {
    patch.preset = 'forest_deer';
    patch.sourceMode = 'preset';
  } else if (/palm|tropical|coconut|beach|island/.test(q)) {
    patch.preset = 'tropical_palms';
    patch.sourceMode = 'preset';
  } else if (/mountain|hill|ridge|landscape|peak/.test(q)) {
    patch.preset = 'mountain_ridge';
    patch.sourceMode = 'preset';
  } else if (/wave|ripple|ocean|water|sine|curve|fluid/.test(q)) {
    patch.preset = 'organic_waves';
    patch.sourceMode = 'preset';
  } else if (/jali|moroccan|star|lattice|geometric|mandala/.test(q)) {
    patch.preset = 'geometric_jali';
    patch.sourceMode = 'preset';
  } else if (/sun|burst|halo|radial|circle glow|ray/.test(q)) {
    patch.preset = 'sunburst';
    patch.sourceMode = 'preset';
  } else if (/privacy|fade|gradient|bottom solid|top open/.test(q)) {
    patch.preset = 'privacy_gradient';
    patch.sourceMode = 'preset';
  } else if (/organic|cell|noise|cloud|voronoi|flow/.test(q)) {
    patch.preset = 'honeycomb_flow';
    patch.sourceMode = 'preset';
  }

  // Hole shapes
  if (/hex|honeycomb/.test(q)) {
    patch.holeShape = 'hex';
    patch.gridType = 'staggered';
  } else if (/diamond|rhombus/.test(q)) {
    patch.holeShape = 'diamond';
  } else if (/slot|slit|vertical bar|louver|oval|pill/.test(q)) {
    patch.holeShape = 'slot';
  } else if (/square|pixel|box/.test(q)) {
    patch.holeShape = 'square';
  } else if (/circle|dot|round|polka/.test(q)) {
    patch.holeShape = 'circle';
  }

  // Grid arrangement
  if (/stagger|offset|triangular/.test(q)) patch.gridType = 'staggered';
  else if (/brick/.test(q)) patch.gridType = 'brick';
  else if (/grid|straight|matrix|aligned/.test(q)) patch.gridType = 'square';

  // Size / density hints
  if (/fine|dense|micro|tiny|small hole/.test(q)) {
    patch.pitch = 32;
    patch.minHoleDia = 6;
    patch.maxHoleDia = 24;
  } else if (/bold|large|big|chunky|wide/.test(q)) {
    patch.pitch = 56;
    patch.minHoleDia = 12;
    patch.maxHoleDia = 44;
  }

  // Finish hints
  if (/rust|corten|terracotta|red|copper/.test(q)) patch.material = 'ms_terracotta';
  else if (/black|matte|dark/.test(q)) patch.material = 'ms_black';
  else if (/grey|gray|silver|white|light/.test(q)) patch.material = 'ms_light';
  else if (/stainless|ss|chrome|steel/.test(q)) patch.material = 'ss304';
  else if (/bronze|brass|gold/.test(q)) patch.material = 'bronze';

  if (/invert|negative|reverse/.test(q)) patch.invert = true;
  if (/normal|positive/.test(q)) patch.invert = false;

  if (/high contrast|sharp|crisp/.test(q)) patch.contrast = 1.65;
  else if (/soft|subtle|gentle/.test(q)) patch.contrast = 1.0;

  return patch;
}
