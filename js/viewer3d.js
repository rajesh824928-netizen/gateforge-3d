// Real-Time Three.js 3D Studio Viewer for the 3-Gate (9-Panel) Perforated Metal Assembly
// Renders crisp alpha-cut sheet faces + TRUE instanced metallic inner hole rims at exact sheetThickness
// + exact shadow casting through holes + concertina bi-fold animation + architectural piers & steps.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MATERIALS } from './units.js';

const MM_TO_M = 0.001; // 1 Three.js world unit = 1 meter

export class GateViewer3D {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dfe6ee');
    this.scene.fog = new THREE.Fog('#dfe6ee', 16, 48);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    this.perspCam = new THREE.PerspectiveCamera(36, w / h, 0.05, 120);
    this.perspCam.position.set(1.2, 2.0, 12.6);

    const frustum = 4.6;
    this.orthoCam = new THREE.OrthographicCamera(
      (-frustum * w) / h,
      (frustum * w) / h,
      frustum,
      -frustum,
      0.05,
      120
    );
    this.orthoCam.position.set(0, 1.15, 14);
    this.isOrtho = false;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.perspCam, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(-0.45, 1.15, 0);
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 30;
    this.controls.update();

    // Scene groups
    this.archGroup = new THREE.Group();
    this.gatesGroup = new THREE.Group();
    this.scene.add(this.archGroup);
    this.scene.add(this.gatesGroup);

    // References for live fold animation & lighting
    this.hingeRefs = null;
    this.currentLayout = null;
    this.foldPct = 0;

    this._setupLighting();
    this._buildProceduralTextures();
    this._animate = this._animate.bind(this);
    this._raf = requestAnimationFrame(this._animate);

    this._resizeObserver = new ResizeObserver(() => this.resize());
    this._resizeObserver.observe(container);
  }

  _setupLighting() {
    this.hemiLight = new THREE.HemisphereLight('#f4f8ff', '#8e857a', 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff4e3', 2.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 35;
    this.sunLight.shadow.camera.left = -7.5;
    this.sunLight.shadow.camera.right = 7.5;
    this.sunLight.shadow.camera.top = 5.5;
    this.sunLight.shadow.camera.bottom = -3.5;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.015;
    this.scene.add(this.sunLight);

    this.fillLight = new THREE.DirectionalLight('#b9d0ea', 0.65);
    this.fillLight.position.set(-6, 4, -8);
    this.scene.add(this.fillLight);

    this.updateSun(28, 34);
  }

  _buildProceduralTextures() {
    // Subtle plaster/concrete texture for piers & wall
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8c4be';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const v = 175 + Math.floor((Math.random() - 0.5) * 44);
      ctx.fillStyle = `rgba(${v},${v - 2},${v - 5},0.16)`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 5, 2 + Math.random() * 3);
    }
    this.concreteTex = new THREE.CanvasTexture(c);
    this.concreteTex.wrapS = THREE.RepeatWrapping;
    this.concreteTex.wrapT = THREE.RepeatWrapping;
    this.concreteTex.repeat.set(2, 2);
    this.concreteTex.colorSpace = THREE.SRGBColorSpace;

    // Concrete ribbed ramp driveway texture
    const rc = document.createElement('canvas');
    rc.width = 256;
    rc.height = 256;
    const rctx = rc.getContext('2d');
    rctx.fillStyle = '#8b8a87';
    rctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      rctx.fillStyle = x % 32 === 0 ? 'rgba(60,60,60,0.28)' : 'rgba(220,220,215,0.16)';
      rctx.fillRect(x, 0, 4, 256);
    }
    this.rampTex = new THREE.CanvasTexture(rc);
    this.rampTex.wrapS = THREE.RepeatWrapping;
    this.rampTex.wrapT = THREE.RepeatWrapping;
    this.rampTex.repeat.set(8, 3);
    this.rampTex.colorSpace = THREE.SRGBColorSpace;
  }

  updateSun(azimuthDeg, elevationDeg) {
    const az = THREE.MathUtils.degToRad(azimuthDeg);
    const el = THREE.MathUtils.degToRad(Math.max(6, Math.min(82, elevationDeg)));
    const dist = 14;
    this.sunLight.position.set(
      Math.sin(az) * Math.cos(el) * dist,
      Math.sin(el) * dist,
      Math.cos(az) * Math.cos(el) * dist
    );
  }

  setStudioBackdrop(dark) {
    const hex = dark ? '#12161d' : '#dfe6ee';
    this.scene.background = new THREE.Color(hex);
    this.scene.fog = new THREE.Fog(hex, 16, 48);
    this.hemiLight.intensity = dark ? 0.68 : 0.92;
  }

  setCameraView(view) {
    const cx = 0;
    const cy = this.currentLayout ? (this.currentLayout.maxOpeningTop * MM_TO_M) * 0.5 : 1.15;

    if (view === '2d') {
      this.isOrtho = true;
      this.orthoCam.position.set(-0.45, cy, 14);
      this.orthoCam.lookAt(-0.45, cy, 0);
      this.controls.object = this.orthoCam;
      this.controls.enableRotate = false;
      this.controls.target.set(-0.45, cy, 0);
      this.resize();
    } else {
      this.isOrtho = false;
      this.controls.object = this.perspCam;
      this.controls.enableRotate = true;
      if (view === 'hero') {
        this.perspCam.position.set(1.2, 2.0, 12.6);
        this.controls.target.set(-0.45, cy, 0);
        this.controls.update();
        return;
      } else if (view === 'front') {
        this.perspCam.position.set(-0.45, cy + 0.05, 13.0);
        this.controls.target.set(-0.45, cy, 0);
        this.controls.update();
        return;
      } else if (view === 'detail') {
        // Close-up angled view centered straight on Gate 2 Deer & bi-fold barrel hinges
        const deerX = this.currentLayout ? (0.325 * this.currentLayout.totalSpanW - this.currentLayout.facadeCenterX) * MM_TO_M : -1.45;
        this.perspCam.position.set(deerX - 0.95, 1.05, 2.35);
        this.controls.target.set(deerX + 0.15, 0.92, 0);
        this.controls.update();
        return;
      } else if (view === 'rear') {
        this.perspCam.position.set(2.2, 2.35, -7.8);
      }
      this.controls.target.set(cx, cy, 0);
    }
    this.controls.update();
  }

  _disposeGroup(group) {
    group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.alphaMap) m.alphaMap.dispose();
          if (m.map && m.map !== this.concreteTex && m.map !== this.rampTex) m.map.dispose();
          m.dispose();
        }
      }
    });
    group.clear();
  }

  /**
   * Builds a high-res alphaMap canvas for crisp anti-aliased holes matching DXF exactly.
   * White = solid metal, Black = punched hole.
   */
  _createPanelAlphaMap(panel, panelPattern) {
    const pw = panel.width;
    const ph = panel.height;
    const maxPx = 1536;
    const scale = maxPx / Math.max(pw, ph);
    const cw = Math.max(128, Math.round(pw * scale));
    const ch = Math.max(128, Math.round(ph * scale));

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#000000';

    const holes = panelPattern?.holes || [];
    for (const h of holes) {
      const x = h.x * scale;
      const y = (ph - h.y) * scale;
      const r = h.r * scale;
      const s = h.shape || 'circle';

      ctx.beginPath();
      if (s === 'square') {
        ctx.rect(x - r, y - r, r * 2, r * 2);
      } else if (s === 'diamond') {
        const d = r * 1.15;
        ctx.moveTo(x, y - d);
        ctx.lineTo(x + d, y);
        ctx.lineTo(x, y + d);
        ctx.lineTo(x - d, y);
        ctx.closePath();
      } else if (s === 'hex') {
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const vx = x + Math.cos(a) * r;
          const vy = y + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
      } else if (s === 'slot') {
        const hw = r * 0.62;
        const hh = r * 1.25;
        ctx.roundRect(x - hw, y - hh, hw * 2, hh * 2, hw);
      } else {
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  /**
   * Builds one real-thickness perforated sheet panel + optional welded frame + hinges.
   * Local origin of returned group is (0, 0, 0) at bottom-left corner of the panel sheet.
   */
  _buildPanelMesh(panel, panelPattern, state, matSpec, colorOverride) {
    const group = new THREE.Group();
    const w = panel.width * MM_TO_M;
    const h = panel.height * MM_TO_M;
    const t = Math.max(0.0015, Number(state.thickness) * MM_TO_M);
    // Slightly amplify visual thickness if super thin? Keep exact true scale, minimum 2mm visually crisp.
    const visualT = Math.max(0.002, t);

    const baseColor = colorOverride || matSpec.color;
    const alphaMap = this._createPanelAlphaMap(panel, panelPattern);

    const sheetMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: matSpec.metalness,
      roughness: matSpec.roughness,
      alphaMap,
      alphaTest: 0.36,
      side: THREE.FrontSide,
    });

    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      alphaMap,
      alphaTest: 0.36,
    });

    // Front face (+Z)
    const frontGeo = new THREE.PlaneGeometry(w, h);
    const frontMesh = new THREE.Mesh(frontGeo, sheetMat);
    frontMesh.position.set(w / 2, h / 2, visualT / 2);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    frontMesh.customDepthMaterial = depthMat;
    group.add(frontMesh);

    // Back face (-Z)
    const backMesh = new THREE.Mesh(frontGeo.clone(), sheetMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.set(w / 2, h / 2, -visualT / 2);
    backMesh.castShadow = false;
    backMesh.receiveShadow = true;
    group.add(backMesh);

    // Solid outer sheet edges (top, bottom, left, right)
    const edgeMat = new THREE.MeshStandardMaterial({
      color: matSpec.rimColor,
      metalness: Math.min(0.95, matSpec.metalness + 0.15),
      roughness: Math.max(0.25, matSpec.roughness - 0.08),
    });
    const lrGeo = new THREE.BoxGeometry(0.0025, h, visualT);
    const tbGeo = new THREE.BoxGeometry(w, 0.0025, visualT);
    const leftEdge = new THREE.Mesh(lrGeo, edgeMat); leftEdge.position.set(0.001, h / 2, 0);
    const rightEdge = new THREE.Mesh(lrGeo, edgeMat); rightEdge.position.set(w - 0.001, h / 2, 0);
    const botEdge = new THREE.Mesh(tbGeo, edgeMat); botEdge.position.set(w / 2, 0.001, 0);
    const topEdge = new THREE.Mesh(tbGeo, edgeMat); topEdge.position.set(w / 2, h - 0.001, 0);
    group.add(leftEdge, rightEdge, botEdge, topEdge);

    // INSTANCED inner cylindrical/polygonal hole rims -> REAL 3D sheet metal thickness!
    const holes = panelPattern?.holes || [];
    if (holes.length > 0 && state.holeShape !== 'slot') {
      const segs =
        state.holeShape === 'square' || state.holeShape === 'diamond' ? 4 :
        state.holeShape === 'hex' ? 6 : 12;

      const rimGeo = new THREE.CylinderGeometry(1, 1, 1, segs, 1, true);
      rimGeo.rotateX(Math.PI / 2); // align cylinder axis along Z (through sheet thickness)

      const rimMat = new THREE.MeshStandardMaterial({
        color: matSpec.rimColor,
        metalness: Math.min(0.95, matSpec.metalness + 0.12),
        roughness: Math.max(0.3, matSpec.roughness - 0.05),
        side: THREE.BackSide,
      });

      const inst = new THREE.InstancedMesh(rimGeo, rimMat, holes.length);
      const dummy = new THREE.Object3D();
      const rotZ =
        state.holeShape === 'square' ? Math.PI / 4 :
        state.holeShape === 'diamond' ? 0 :
        state.holeShape === 'hex' ? Math.PI / 6 : 0;

      for (let i = 0; i < holes.length; i++) {
        const hole = holes[i];
        const r = hole.r * MM_TO_M * (state.holeShape === 'square' ? Math.SQRT2 : state.holeShape === 'diamond' ? 1.15 : 1);
        dummy.position.set(hole.x * MM_TO_M, hole.y * MM_TO_M, 0);
        dummy.rotation.set(0, 0, rotZ);
        dummy.scale.set(r, r, visualT);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      group.add(inst);
    }

    // Optional outer tubular box-section frame (welded behind/around panel perimeter)
    if (state.showFrame) {
      const fw = Math.max(0.015, Number(state.frameTubeWidth) * MM_TO_M);
      const fd = Math.max(0.015, Number(state.frameTubeDepth) * MM_TO_M);
      const frameMat = new THREE.MeshStandardMaterial({
        color: colorOverride ? new THREE.Color(colorOverride).multiplyScalar(0.82) : matSpec.frameColor,
        metalness: matSpec.metalness + 0.05,
        roughness: matSpec.roughness,
      });
      const zOff = -visualT / 2 - fd / 2;

      const vGeo = new THREE.BoxGeometry(fw, h, fd);
      const hGeo = new THREE.BoxGeometry(w - fw * 2, fw, fd);
      const fL = new THREE.Mesh(vGeo, frameMat); fL.position.set(fw / 2, h / 2, zOff); fL.castShadow = true; fL.receiveShadow = true;
      const fR = new THREE.Mesh(vGeo, frameMat); fR.position.set(w - fw / 2, h / 2, zOff); fR.castShadow = true; fR.receiveShadow = true;
      const fB = new THREE.Mesh(hGeo, frameMat); fB.position.set(w / 2, fw / 2, zOff); fB.castShadow = true; fB.receiveShadow = true;
      const fT = new THREE.Mesh(hGeo, frameMat); fT.position.set(w / 2, h - fw / 2, zOff); fT.castShadow = true; fT.receiveShadow = true;
      group.add(fL, fR, fB, fT);
    }

    // Barrel hinges at 10%, 50%, 90% height (matches reference photos!)
    const hingeMat = new THREE.MeshStandardMaterial({
      color: colorOverride ? new THREE.Color(colorOverride).multiplyScalar(0.72) : matSpec.frameColor,
      metalness: 0.72,
      roughness: 0.35,
    });
    const barrelGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.072, 12);
    const hx = panel.hingeSide === 'right' ? w + 0.002 : -0.002;
    for (const frac of [0.10, 0.50, 0.90]) {
      const b = new THREE.Mesh(barrelGeo, hingeMat);
      b.position.set(hx, h * frac, visualT * 0.65);
      b.castShadow = true;
      group.add(b);
    }

    // Pedestrian Gate 1 modern black lever handle & lock escutcheon
    if (panel.gateId === 'G1' && panel.hasHandle) {
      const handleMat = new THREE.MeshStandardMaterial({ color: '#181a1f', metalness: 0.65, roughness: 0.32 });
      const hxPos = panel.hingeSide === 'right' ? 0.065 : w - 0.065;
      const leverShift = panel.hingeSide === 'right' ? 0.05 : -0.05;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.012), handleMat);
      plate.position.set(hxPos, h * 0.47, visualT / 2 + 0.008);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.018, 0.018), handleMat);
      lever.position.set(hxPos + leverShift, h * 0.485, visualT / 2 + 0.042);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.04, 10), handleMat);
      stem.rotation.x = Math.PI / 2;
      stem.position.set(hxPos, h * 0.485, visualT / 2 + 0.024);
      group.add(plate, lever, stem);
    }

    // Bottom roller wheel on inner bi-fold meeting leaves (matches ref image!)
    if (panel.id.endsWith('-L2') || panel.id.endsWith('-R1')) {
      const wheelMat = new THREE.MeshStandardMaterial({ color: '#1c1f24', metalness: 0.6, roughness: 0.4 });
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 16), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(panel.id.endsWith('-L2') ? w - 0.05 : 0.05, -0.006, 0);
      group.add(wheel);
    }

    return group;
  }

  _buildArchitecture(layout, state) {
    this._disposeGroup(this.archGroup);
    if (!state.showArchitecture) {
      // Minimal dark/neutral studio floor so shadows still read beautifully
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(36, 36),
        new THREE.MeshStandardMaterial({ color: state.darkStudio ? '#1b2029' : '#cfd6de', roughness: 0.92 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.002;
      floor.receiveShadow = true;
      this.archGroup.add(floor);
      return;
    }

    const cx = layout.facadeCenterX * MM_TO_M;
    const toX = (mm) => mm * MM_TO_M - cx;
    const topY = layout.maxOpeningTop * MM_TO_M;
    const pierDepth = 0.34;
    const lintelH = 0.24;

    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#cbc6bf',
      map: this.concreteTex,
      roughness: 0.88,
      metalness: 0.02,
    });

    // Left main compound wall with nameplate
    const leftW = layout.leftWallW * MM_TO_M;
    const wallH = topY + lintelH;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(leftW, wallH, pierDepth), concreteMat);
    leftWall.position.set(toX(layout.g1X0) - leftW / 2, wallH / 2, -0.04);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    this.archGroup.add(leftWall);

    // Nameplate (editable text, default "Driya Agam" matching reference!)
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 256;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#382a23';
    sctx.fillRect(0, 0, 512, 256);
    // subtle weathered brushed texture
    for (let i = 0; i < 1200; i++) {
      sctx.fillStyle = `rgba(140,95,70,${Math.random() * 0.08})`;
      sctx.fillRect(Math.random() * 512, Math.random() * 256, 8 + Math.random() * 24, 2);
    }
    const lines = String(state.nameplateText || 'Driya\nAgam').split(/\n|\\n/);
    sctx.fillStyle = '#dfd8cc';
    sctx.font = '600 66px "Segoe UI", sans-serif';
    sctx.textBaseline = 'middle';
    if (lines.length === 1) {
      sctx.fillText(lines[0], 46, 128);
    } else {
      sctx.fillText(lines[0], 46, 88);
      sctx.fillText(lines[1], 112, 168);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(0.95, leftW * 0.72), 0.46, 0.035),
      [
        new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.7, metalness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.7, metalness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.7, metalness: 0.4 }),
        new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.7, metalness: 0.4 }),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65, metalness: 0.35 }),
        new THREE.MeshStandardMaterial({ color: '#2b201b', roughness: 0.7, metalness: 0.4 }),
      ]
    );
    signMesh.position.set(toX(layout.g1X0) - leftW * 0.5, topY * 0.62, pierDepth / 2 - 0.015);
    signMesh.castShadow = true;
    this.archGroup.add(signMesh);

    // Pier 1 (between G1 & G2)
    const p1W = layout.pier1W * MM_TO_M;
    const p1Mesh = new THREE.Mesh(new THREE.BoxGeometry(p1W, topY, pierDepth), concreteMat);
    p1Mesh.position.set(toX(layout.g1X0 + layout.gates[0].width + layout.pier1W / 2), topY / 2, -0.04);
    p1Mesh.castShadow = true;
    p1Mesh.receiveShadow = true;
    this.archGroup.add(p1Mesh);

    // Pier 2 (between G2 & G3)
    const p2W = layout.pier2W * MM_TO_M;
    const p2Mesh = new THREE.Mesh(new THREE.BoxGeometry(p2W, topY, pierDepth), concreteMat);
    p2Mesh.position.set(toX(layout.g2X0 + layout.gates[1].width + layout.pier2W / 2), topY / 2, -0.04);
    p2Mesh.castShadow = true;
    p2Mesh.receiveShadow = true;
    this.archGroup.add(p2Mesh);

    // Right end pier
    const rightW = 0.6;
    const rPier = new THREE.Mesh(new THREE.BoxGeometry(rightW, wallH, pierDepth), concreteMat);
    rPier.position.set(toX(layout.totalSpanW) + rightW / 2, wallH / 2, -0.04);
    rPier.castShadow = true;
    rPier.receiveShadow = true;
    this.archGroup.add(rPier);

    // Continuous top lintel beam across all 3 gates
    const lintelLen = layout.totalSpanW * MM_TO_M;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(lintelLen, lintelH, pierDepth), concreteMat);
    lintel.position.set(0, topY + lintelH / 2, -0.04);
    lintel.castShadow = true;
    lintel.receiveShadow = true;
    this.archGroup.add(lintel);

    // Dark recessed steel track channel under lintel
    const trackMat = new THREE.MeshStandardMaterial({ color: '#1b1e23', metalness: 0.7, roughness: 0.4 });
    const track = new THREE.Mesh(new THREE.BoxGeometry(lintelLen, 0.032, 0.075), trackMat);
    track.position.set(0, topY - 0.016, 0);
    this.archGroup.add(track);

    // Entrance steps rising up to Gate 1
    const g1StepH = layout.g1StepOffset * MM_TO_M;
    if (g1StepH > 0.02) {
      const g1W = layout.gates[0].width * MM_TO_M;
      const g1Cx = toX(layout.g1X0 + layout.gates[0].width / 2);
      const stepMat = new THREE.MeshStandardMaterial({ color: '#b7b3ac', roughness: 0.9 });
      const topStep = new THREE.Mesh(new THREE.BoxGeometry(g1W + 0.08, g1StepH, 0.56), stepMat);
      topStep.position.set(g1Cx, g1StepH / 2, 0.14);
      topStep.receiveShadow = true;
      topStep.castShadow = true;
      this.archGroup.add(topStep);

      const lowerStep = new THREE.Mesh(new THREE.BoxGeometry(g1W + 0.14, g1StepH * 0.5, 0.34), stepMat);
      lowerStep.position.set(g1Cx, g1StepH * 0.25, 0.56);
      lowerStep.receiveShadow = true;
      this.archGroup.add(lowerStep);
    }

    // Exterior ground / road
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 28),
      new THREE.MeshStandardMaterial({ color: '#a8a6a2', roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    this.archGroup.add(ground);

    // Sloped ribbed driveway ramp in front of Gate 2 & Gate 3
    const rampW = (layout.gates[1].width + layout.pier2W + layout.gates[2].width) * MM_TO_M + 0.1;
    const rampCx = toX(layout.g2X0 + (layout.gates[1].width + layout.pier2W + layout.gates[2].width) / 2);
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(rampW, 0.025, 1.9),
      new THREE.MeshStandardMaterial({ map: this.rampTex, roughness: 0.9 })
    );
    ramp.position.set(rampCx, -0.01, 1.0);
    ramp.rotation.x = 0.05;
    ramp.receiveShadow = true;
    this.archGroup.add(ramp);

    // Bright interior courtyard slab behind gates (makes crisp perforated shadows pop!)
    const court = new THREE.Mesh(
      new THREE.PlaneGeometry(lintelLen + 6, 8),
      new THREE.MeshStandardMaterial({ color: '#ebe6dc', roughness: 0.92 })
    );
    court.rotation.x = -Math.PI / 2;
    court.position.set(0, 0.002, -4.0);
    court.receiveShadow = true;
    this.archGroup.add(court);
  }

  /**
   * Rebuilds the complete 3-gate (9-panel) 3D scene from exact layout + pattern geometry.
   */
  updateScene(layout, patternResult, state) {
    this.currentLayout = layout;
    this._buildArchitecture(layout, state);
    this._disposeGroup(this.gatesGroup);

    const matSpec = MATERIALS[state.material] || MATERIALS.ms_terracotta;
    const colorOverride = state.useCustomColor ? state.customColor : null;
    const cx = layout.facadeCenterX * MM_TO_M;
    const toX = (mm) => mm * MM_TO_M - cx;

    const refs = { g1: null, g2: null, g3: null };

    // ─── GATE 1: Configurable Pedestrian Door (Single / 3'+1.5' / 2'3"+2'3" / Bi-Fold Left) ───
    const g1 = layout.gates[0];
    const g1Mode = state.g1Config || 'single';
    if (g1.panels.length === 1) {
      const p1 = g1.panels[0];
      const leftHinge = new THREE.Group();
      leftHinge.position.set(toX(p1.worldX), p1.worldY * MM_TO_M, 0);
      leftHinge.add(this._buildPanelMesh(p1, patternResult.byPanel[p1.id], state, matSpec, colorOverride));
      this.gatesGroup.add(leftHinge);
      refs.g1 = { mode: 'single', leftHinge };
    } else if (g1Mode.includes('bifold_left')) {
      const [L1, L2] = g1.panels;
      const hingeGapM = layout.hingeGap * MM_TO_M;
      const leftHinge = new THREE.Group();
      leftHinge.position.set(toX(L1.worldX), L1.worldY * MM_TO_M, 0);
      leftHinge.add(this._buildPanelMesh(L1, patternResult.byPanel[L1.id], state, matSpec, colorOverride));

      const leftFold = new THREE.Group();
      leftFold.position.set(L1.width * MM_TO_M + hingeGapM, 0, 0);
      leftFold.add(this._buildPanelMesh(L2, patternResult.byPanel[L2.id], state, matSpec, colorOverride));
      leftHinge.add(leftFold);

      this.gatesGroup.add(leftHinge);
      refs.g1 = { mode: 'bifold_left', leftHinge, leftFold };
    } else {
      // Opposing hinges (3'+1'6" Mother-Daughter OR 2'3"+2'3" Equal Double Swing)
      const [P1, P2] = g1.panels;
      const leftHinge = new THREE.Group();
      leftHinge.position.set(toX(P1.worldX), P1.worldY * MM_TO_M, 0);
      leftHinge.add(this._buildPanelMesh(P1, patternResult.byPanel[P1.id], state, matSpec, colorOverride));

      const p2W = P2.width * MM_TO_M;
      const rightHinge = new THREE.Group();
      rightHinge.position.set(toX(P2.worldX) + p2W, P2.worldY * MM_TO_M, 0);
      const p2Mesh = this._buildPanelMesh(P2, patternResult.byPanel[P2.id], state, matSpec, colorOverride);
      p2Mesh.position.x = -p2W;
      rightHinge.add(p2Mesh);

      this.gatesGroup.add(leftHinge, rightHinge);
      refs.g1 = { mode: 'opposing', leftHinge, rightHinge };
    }

    // Helper for 4-panel bi-fold gate with exact concertina kinematics
    const buildBifold = (gate) => {
      const [L1, L2, R1, R2] = gate.panels;
      const hingeGapM = layout.hingeGap * MM_TO_M;
      const l1W = L1.width * MM_TO_M;
      const r2W = R2.width * MM_TO_M;

      // Left pair: hinged at L1 left edge (at left pier jamb)
      const leftHinge = new THREE.Group();
      leftHinge.position.set(toX(L1.worldX), L1.worldY * MM_TO_M, 0);
      leftHinge.add(this._buildPanelMesh(L1, patternResult.byPanel[L1.id], state, matSpec, colorOverride));

      // L2 hinged at L1 right edge (nested inside leftHinge!)
      const leftFold = new THREE.Group();
      leftFold.position.set(l1W + hingeGapM, 0, 0);
      leftFold.add(this._buildPanelMesh(L2, patternResult.byPanel[L2.id], state, matSpec, colorOverride));
      leftHinge.add(leftFold);

      // Right pair: R2 hinged at its RIGHT edge (at right pier jamb)
      const rightHinge = new THREE.Group();
      rightHinge.position.set(toX(R2.worldX) + r2W, R2.worldY * MM_TO_M, 0);
      const r2Mesh = this._buildPanelMesh(R2, patternResult.byPanel[R2.id], state, matSpec, colorOverride);
      r2Mesh.position.x = -r2W;
      rightHinge.add(r2Mesh);

      // R1 hinged at R2 left edge (nested inside rightHinge!)
      const rightFold = new THREE.Group();
      rightFold.position.set(-r2W - hingeGapM, 0, 0);
      const r1Mesh = this._buildPanelMesh(R1, patternResult.byPanel[R1.id], state, matSpec, colorOverride);
      r1Mesh.position.x = -(R1.width * MM_TO_M);
      rightFold.add(r1Mesh);
      rightHinge.add(rightFold);

      this.gatesGroup.add(leftHinge, rightHinge);
      return { leftHinge, leftFold, rightHinge, rightFold };
    };

    refs.g2 = buildBifold(layout.gates[1]);
    refs.g3 = buildBifold(layout.gates[2]);

    this.hingeRefs = refs;
    this.setFold(this.foldPct);
  }

  /**
   * Smoothly animates Gate 1 swing + Gate 2 & Gate 3 concertina bi-folding (0% closed → 100% folded open)
   */
  setFold(pct) {
    this.foldPct = Math.max(0, Math.min(100, Number(pct) || 0));
    if (!this.hingeRefs) return;

    const t = this.foldPct / 100;
    // Gate 1 motion (single swing, left-side bi-fold, or opposing double swing)
    if (this.hingeRefs.g1) {
      const g1r = this.hingeRefs.g1;
      const g1Angle = THREE.MathUtils.degToRad(t * 82);
      if (g1r.mode === 'single') {
        g1r.leftHinge.rotation.y = g1Angle;
      } else if (g1r.mode === 'bifold_left') {
        g1r.leftHinge.rotation.y = g1Angle;
        g1r.leftFold.rotation.y = -2 * g1Angle;
      } else if (g1r.mode === 'opposing') {
        g1r.leftHinge.rotation.y = g1Angle;
        g1r.rightHinge.rotation.y = -g1Angle;
      }
    }

    // Bi-fold angle (0° closed flat -> 82° concertina folded against piers!)
    const theta = THREE.MathUtils.degToRad(t * 82);
    for (const pair of [this.hingeRefs.g2, this.hingeRefs.g3]) {
      if (!pair) continue;
      // Left pair folds inward (-Z) so leaves stay neatly inside property line
      pair.leftHinge.rotation.y = theta;
      pair.leftFold.rotation.y = -2 * theta;
      // Right pair mirrors cleanly
      pair.rightHinge.rotation.y = -theta;
      pair.rightFold.rotation.y = 2 * theta;
    }
  }

  capturePng() {
    const cam = this.isOrtho ? this.orthoCam : this.perspCam;
    this.renderer.render(this.scene, cam);
    return this.renderer.domElement.toDataURL('image/png');
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.perspCam.aspect = w / h;
    this.perspCam.updateProjectionMatrix();

    const spanW = this.currentLayout ? (this.currentLayout.totalSpanW * MM_TO_M) * 0.56 : 4.8;
    const frustumH = Math.max(2.2, spanW / (w / h));
    this.orthoCam.left = -frustumH * (w / h);
    this.orthoCam.right = frustumH * (w / h);
    this.orthoCam.top = frustumH;
    this.orthoCam.bottom = -frustumH;
    this.orthoCam.updateProjectionMatrix();
  }

  _animate() {
    this._raf = requestAnimationFrame(this._animate);
    this.controls.update();
    const cam = this.isOrtho ? this.orthoCam : this.perspCam;
    this.renderer.render(this.scene, cam);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    this._resizeObserver.disconnect();
    this._disposeGroup(this.archGroup);
    this._disposeGroup(this.gatesGroup);
    this.renderer.dispose();
  }
}
