// Exact unit conversion helpers and metal material definitions

export const MM_PER_INCH = 25.4;
export const MM_PER_FOOT = 304.8;

export function ftInToMm(feet, inches = 0) {
  return (Number(feet) || 0) * MM_PER_FOOT + (Number(inches) || 0) * MM_PER_INCH;
}

export function mmToFtInParts(mm) {
  const totalInches = mm / MM_PER_INCH;
  let ft = Math.floor(totalInches / 12);
  let inches = totalInches - ft * 12;
  // Round to nearest 1/8 inch for clean architectural display
  inches = Math.round(inches * 8) / 8;
  if (inches >= 12) {
    ft += 1;
    inches -= 12;
  }
  return { ft, inches };
}

export function formatInches(inches) {
  const whole = Math.floor(inches);
  const frac = inches - whole;
  if (frac < 0.001) return `${whole}"`;
  const eighths = Math.round(frac * 8);
  const map = { 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 7: '7/8' };
  const fStr = map[eighths];
  if (!fStr) return `${whole}"`;
  return whole > 0 ? `${whole}-${fStr}"` : `${fStr}"`;
}

export function formatFtIn(mm) {
  const { ft, inches } = mmToFtInParts(mm);
  if (inches < 0.001) return `${ft}' 0"`;
  return `${ft}' ${formatInches(inches)}`;
}

export function formatMm(mm, decimals = 0) {
  return `${Number(mm).toFixed(decimals)} mm`;
}

export function formatDim(mm, unitMode = 'both') {
  if (unitMode === 'mm') return formatMm(mm, 0);
  if (unitMode === 'ftin') return formatFtIn(mm);
  if (unitMode === 'in') return `${(mm / MM_PER_INCH).toFixed(1)}"`;
  return `${formatFtIn(mm)} (${Math.round(mm)} mm)`;
}

// Metal materials: density in g/cm³ (kg per liter), PBR values tuned for WebGL studio lighting
export const MATERIALS = {
  ms_terracotta: {
    id: 'ms_terracotta',
    name: 'Powder-Coated Terracotta Rust',
    shortName: 'Terracotta MS',
    density: 7.85,
    color: '#a3482e',
    rimColor: '#692a1a',
    metalness: 0.28,
    roughness: 0.62,
    frameColor: '#7a3420',
  },
  corten: {
    id: 'corten',
    name: 'Corten Weathering Steel',
    shortName: 'Corten Steel',
    density: 7.85,
    color: '#8f4428',
    rimColor: '#522211',
    metalness: 0.36,
    roughness: 0.78,
    frameColor: '#5d2b18',
  },
  ms_light: {
    id: 'ms_light',
    name: 'Architectural Warm Grey',
    shortName: 'Light Grey MS',
    density: 7.85,
    color: '#c2c5c8',
    rimColor: '#8d9297',
    metalness: 0.32,
    roughness: 0.54,
    frameColor: '#989ca0',
  },
  ms_black: {
    id: 'ms_black',
    name: 'Matte Black Mild Steel',
    shortName: 'Matte Black MS',
    density: 7.85,
    color: '#22252a',
    rimColor: '#14161a',
    metalness: 0.48,
    roughness: 0.52,
    frameColor: '#181a1e',
  },
  ms_charcoal: {
    id: 'ms_charcoal',
    name: 'Anthracite Grey Steel',
    shortName: 'Anthracite MS',
    density: 7.85,
    color: '#3f454c',
    rimColor: '#272b30',
    metalness: 0.52,
    roughness: 0.48,
    frameColor: '#2c3136',
  },
  ss304: {
    id: 'ss304',
    name: 'Brushed Stainless 304',
    shortName: 'SS 304',
    density: 8.0,
    color: '#c9ced4',
    rimColor: '#9da4ad',
    metalness: 0.88,
    roughness: 0.30,
    frameColor: '#b5bbc2',
  },
  bronze: {
    id: 'bronze',
    name: 'Architectural Aged Bronze',
    shortName: 'Aged Bronze',
    density: 8.8,
    color: '#6e5034',
    rimColor: '#432e1c',
    metalness: 0.78,
    roughness: 0.36,
    frameColor: '#523b25',
  },
  aluminum: {
    id: 'aluminum',
    name: 'Aluminum 5052',
    shortName: 'Aluminum',
    density: 2.68,
    color: '#d4d8dc',
    rimColor: '#a6aeb6',
    metalness: 0.82,
    roughness: 0.34,
    frameColor: '#b8bec4',
  },
};

export function sheetWeightKg(areaMm2, thicknessMm, densityGCm3) {
  // 1 mm³ = 0.001 cm³; mass (kg) = volume (mm³) * density (g/cm³) / 1e6
  return (areaMm2 * thicknessMm * densityGCm3) / 1e6;
}
