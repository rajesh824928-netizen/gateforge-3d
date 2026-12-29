# GateForge 3D — Parametric 3-Gate Metal Viewer & CNC Exporter

🌐 **Live Preview:** https://rajesh824928-netizen.github.io/gateforge-3d/

Interactive **Three.js 3D viewer and CNC CAD generator** pre-configured for a 3-gate continuous halftone facade:

- **Gate 1 (Pedestrian — `4'6" × 7'0"` / `1371.6 × 2133.6 mm`):** Configurable panel split (`3'0" + 1'6"` opposite hinges default, `2'3" + 2'3"` bi-fold left, `2'3" + 2'3"` double swing, `3'0" + 1'6"` bi-fold left, or single leaf), elevated on steps so all 3 gate tops align flush at `7'6"`.
- **Gate 2 (Main Driveway — `10'6" × 7'6"` / `3200.4 × 2286.0 mm`):** 2-fold on both sides (4 panels: `L1`, `L2`, `R1`, `R2`).
- **Gate 3 (Second Driveway — `10'6" × 7'6"` / `3200.4 × 2286.0 mm`):** Matches Gate 2 by default (4 panels: `L1`, `L2`, `R1`, `R2`).
- **Total Cut Sheets:** 10 steel panels (with Gate 1 split into 2) or 9 panels (single leaf).

## Features
- **Real-Thickness 3D Viewer:** Crisp perforated front/back sheets + instanced cylindrical inner hole rims at exact sheet thickness + real-time directional sunlight shadows through every hole.
- **Bi-Fold Animation:** Drag **Fold Gates (0–100%)** to watch Gate 1 open and Gates 2 & 3 concertina-fold smoothly on both sides.
- **Pattern & Idea Engine:**
  - **Forest & Elephant** (default) with cleanly separated elephant and hero trees + softer medium-hole distant background trees.
  - **Forest & Deer** + 7 more presets (*Tropical Palms, Mountain Ridge, Flowing Waves, Modern Jali, Sunburst Halo, Privacy Gradient, Organic Flow*).
  - Plain-English **Describe Your Gate Idea** bar.
  - **Drag & drop ANY custom image/sketch** (PNG, JPG, WebP, SVG) directly onto the 3D viewport.
- **3 Fixed Cutout Sizes (Turret-Punch CNC Ready):**
  - Quantizes perforations into **3 exact die diameters** (`12 mm` small sky, `24 mm` medium distant trees, `36 mm` large hero trees & elephant/deer) — or switch to **Smooth** gradient mode.
  - Live CNC Manufacturability Audit displays **exact hole counts per die size**, min metal web, pierce count, open area %, cut length (m), and raw vs. net weight (kg).
- **1:1 mm CAD Exports:**
  - Master AutoCAD R12 **`.dxf`** (Facade Layout OR Compact Nesting Row).
  - Individual per-panel **`.dxf`** files, origin `(0,0)` at bottom-left corner.
  - Layered output: `OUTER_CUT` (red), `INNER_CUTS` (blue, native `CIRCLE` arcs), `FRAME_REF` (green dashed), `HINGE_REF` (cyan), `INFO_TEXT` (white).
  - **`.svg`** (1:1 mm), **`.json`** (save/reload presets), and **`.png`** mockup screenshot.

## Local Run
Double-click `start_viewer.bat` (Windows, uses Python's built-in HTTP server at `http://localhost:8765`).

## Converting `.dxf` to Binary `.dwg` (if required)
Virtually all CNC shops accept `.dxf` directly. If your shop strictly requires binary `.dwg`, install the free [ODA File Converter](https://www.opendesign.com/guestfiles/oda_file_converter) and run:
```powershell
.\convert_to_dwg.ps1 -InputFolder "$env:USERPROFILE\Downloads" -OutputFolder ".\dwg_out"
```
