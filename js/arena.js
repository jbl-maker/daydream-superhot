import * as THREE from 'three';

/**
 * Multi-level sterile architectural arenas inspired by SUPERHOT.
 * Supports switching layouts per wave:
 *   Wave 1 (layout 0): Offener Büro-Showroom (Empfangstresen, Säulen, halbhohe Trennwände)
 *   Wave 2 (layout 1): Zweigeschossiges Foyer (breite Freitreppe, umlaufende Galerie & Brüstungen)
 *   Wave 3 (layout 2): Versetztes Atrium / Museumshalle (Podeste, Brückensteg, Pfeilerreihen)
 *   Wave 4+: Rotating variations with varied spawn patterns.
 */
export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.layoutGroup = new THREE.Group();
    this.root.add(this.layoutGroup);

    this.halfW = 14;
    this.halfD = 14;
    this.height = 8.4;

    this.currentLayoutIndex = -1;
    this.layoutName = 'BÜRO-SHOWROOM';
    this.playerStart = new THREE.Vector3(0, 0, 8.2);

    /** @type {Array<{minX:number, maxX:number, minY:number, maxY:number, minZ:number, maxZ:number, isHalfCover:boolean, mesh:THREE.ObjectD}>} */
    this.obstacles = [];

    /** @type {Array<{type:'flat'|'ramp', minX:number, maxX:number, minZ:number, maxZ:number, y?:number, y0?:number, y1?:number, axis?:'x'|'z'}>} */
    this.walkableSurfaces = [];

    /** @type {THREE.Vector3[]} */
    this.coverNodes = [];

    /** @type {THREE.Vector3[]} */
    this.spawnPoints = [];

    this._initMaterials();
    this._buildShell();
    this.loadWaveLayout(1);
  }

  _createFloorTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e3e6eb';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#d3d7df';
    ctx.lineWidth = 2;
    const step = size / 4;
    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    ctx.strokeStyle = '#bfc5d0';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(7, 7);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _initMaterials() {
    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0xf6f7f9,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.65,
      metalness: 0.15,
    });
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this._createFloorTexture(),
      roughness: 0.85,
      metalness: 0.04,
    });
    this.deckMat = new THREE.MeshStandardMaterial({
      color: 0xe8ebf0,
      roughness: 0.82,
      metalness: 0.04,
    });
    this.ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xfafbfc,
      roughness: 0.95,
      metalness: 0.0,
    });
    this.beamMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9ef,
      roughness: 0.8,
    });
    this.pillarMat = new THREE.MeshStandardMaterial({
      color: 0x14171d,
      roughness: 0.42,
      metalness: 0.18,
    });
    this.barrierMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f27,
      roughness: 0.48,
      metalness: 0.14,
    });
    this.capMat = new THREE.MeshStandardMaterial({
      color: 0x2f3644,
      roughness: 0.35,
      metalness: 0.25,
    });
    this.stepMat = new THREE.MeshStandardMaterial({
      color: 0xd6dbe3,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.edgeMat = new THREE.LineBasicMaterial({
      color: 0x383f4d,
      transparent: true,
      opacity: 0.42,
    });
  }

  _buildShell() {
    // Ground floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfW * 2, this.halfD * 2),
      this.floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);

    // High bright skylight ceiling
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfW * 2, this.halfD * 2),
      this.ceilingMat
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = this.height;
    this.root.add(ceiling);

    // Architectural ceiling beams
    for (let z = -10; z <= 10; z += 5) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(this.halfW * 2, 0.36, 0.45),
        this.beamMat
      );
      beam.position.set(0, this.height - 0.18, z);
      this.root.add(beam);
    }

    // Four white perimeter walls + dark baseboards
    const wallSpecs = [
      { w: this.halfW * 2, d: 0.4, x: 0, z: -this.halfD - 0.2 },
      { w: this.halfW * 2, d: 0.4, x: 0, z: this.halfD + 0.2 },
      { w: 0.4, d: this.halfD * 2, x: -this.halfW - 0.2, z: 0 },
      { w: 0.4, d: this.halfD * 2, x: this.halfW + 0.2, z: 0 },
    ];

    for (const ws of wallSpecs) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(ws.w, this.height, ws.d),
        this.wallMat
      );
      wall.position.set(ws.x, this.height / 2, ws.z);
      wall.receiveShadow = true;
      this.root.add(wall);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(
          ws.w === 0.4 ? 0.46 : ws.w,
          0.16,
          ws.d === 0.4 ? 0.46 : ws.d
        ),
        this.trimMat
      );
      trim.position.set(ws.x, 0.08, ws.z);
      this.root.add(trim);
    }

    // Perimeter pilasters for spatial depth cues
    const pilasterGeo = new THREE.BoxGeometry(0.45, this.height, 0.28);
    for (let i = -10; i <= 10; i += 5) {
      const north = new THREE.Mesh(pilasterGeo, this.beamMat);
      north.position.set(i, this.height / 2, -this.halfD + 0.12);
      this.root.add(north);

      const south = new THREE.Mesh(pilasterGeo, this.beamMat);
      south.position.set(i, this.height / 2, this.halfD - 0.12);
      this.root.add(south);

      const west = new THREE.Mesh(pilasterGeo, this.beamMat);
      west.rotation.y = Math.PI / 2;
      west.position.set(-this.halfW + 0.12, this.height / 2, i);
      this.root.add(west);

      const east = new THREE.Mesh(pilasterGeo, this.beamMat);
      east.rotation.y = Math.PI / 2;
      east.position.set(this.halfW - 0.12, this.height / 2, i);
      this.root.add(east);
    }
  }

  _clearLayout() {
    while (this.layoutGroup.children.length > 0) {
      const child = this.layoutGroup.children[0];
      this.layoutGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    this.obstacles.length = 0;
    this.walkableSurfaces.length = 0;
    this.coverNodes.length = 0;
    this.spawnPoints.length = 0;
  }

  /**
   * Loads the architectural arena layout for the given wave number.
   * Waves 1-3 each load a unique signature arena; Wave 4+ rotates layouts with varied spawns.
   */
  loadWaveLayout(waveNumber) {
    const layoutIndex = (Math.max(1, waveNumber) - 1) % 3;
    const variation = Math.floor((Math.max(1, waveNumber) - 1) / 3);

    this._clearLayout();
    this.currentLayoutIndex = layoutIndex;

    if (layoutIndex === 0) {
      this._buildOfficeShowroom(variation);
    } else if (layoutIndex === 1) {
      this._buildTwoStoryFoyer(variation);
    } else {
      this._buildMuseumAtrium(variation);
    }
  }

  _addBox(x, minY, z, w, h, d, material, options = {}) {
    const {
      isHalfCover = false,
      addCap = false,
      addEdges = true,
      collidable = true,
    } = options;

    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, minY + h / 2, z);
    mesh.castShadow = h > 0.35;
    mesh.receiveShadow = true;
    this.layoutGroup.add(mesh);

    if (addCap) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04),
        this.capMat
      );
      cap.position.set(x, minY + h + 0.02, z);
      cap.receiveShadow = true;
      this.layoutGroup.add(cap);
    }

    if (addEdges) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), this.edgeMat);
      edges.position.copy(mesh.position);
      this.layoutGroup.add(edges);
    }

    if (collidable) {
      this.obstacles.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY,
        maxY: minY + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        isHalfCover,
        mesh,
      });
    }
    return mesh;
  }

  /**
   * Adds an elevated flat deck/gallery/bridge slab (walkable on top, solid for bullets/LOS,
   * passable underneath if raised high enough).
   */
  _addPlatform(minX, maxX, minZ, maxZ, topY, thickness = 0.28) {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    this._addBox(cx, topY - thickness, cz, w, thickness, d, this.deckMat, {
      isHalfCover: false,
      addCap: false,
      addEdges: true,
      collidable: true,
    });

    // Subtle dark architectural soffit edge trim
    this.walkableSurfaces.push({
      type: 'flat',
      minX,
      maxX,
      minZ,
      maxZ,
      y: topY,
    });
  }

  /**
   * Adds a smooth walkable ramp with crisp low-poly architectural steps visually.
   * `axis`: 'z' (climbs from minZ->maxZ or maxZ->minZ) or 'x'.
   * `yAtMin` is height at minX/minZ, `yAtMax` is height at maxX/maxZ.
   */
  _addStairRamp(minX, maxX, minZ, maxZ, yAtMin, yAtMax, axis = 'z', stepCount = 12) {
    const w = maxX - minX;
    const d = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;

    // Visual architectural low-poly steps (non-colliding individually so movement is silky smooth)
    for (let i = 0; i < stepCount; i++) {
      const t0 = i / stepCount;
      const t1 = (i + 1) / stepCount;
      const tMid = (t0 + t1) / 2;
      const stepTop = THREE.MathUtils.lerp(yAtMin, yAtMax, tMid);
      const stepThickness = Math.max(0.22, stepTop - Math.min(yAtMin, yAtMax) + 0.16);

      if (axis === 'z') {
        const sz = THREE.MathUtils.lerp(minZ, maxZ, tMid);
        const sd = d / stepCount + 0.02;
        const h = Math.min(stepTop, stepThickness);
        const geo = new THREE.BoxGeometry(w, h, sd);
        const mesh = new THREE.Mesh(geo, i % 2 === 0 ? this.stepMat : this.deckMat);
        mesh.position.set(cx, stepTop - h / 2, sz);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.layoutGroup.add(mesh);
      } else {
        const sx = THREE.MathUtils.lerp(minX, maxX, tMid);
        const sw = w / stepCount + 0.02;
        const h = Math.min(stepTop, stepThickness);
        const geo = new THREE.BoxGeometry(sw, h, d);
        const mesh = new THREE.Mesh(geo, i % 2 === 0 ? this.stepMat : this.deckMat);
        mesh.position.set(sx, stepTop - h / 2, cz);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.layoutGroup.add(mesh);
      }
    }

    // Sleek black architectural side stringers (guides player cleanly along full stair rise)
    const maxY = Math.max(yAtMin, yAtMax);
    const minY = Math.min(yAtMin, yAtMax);
    const stringerH = maxY - minY + 0.65;
    if (axis === 'z') {
      this._addBox(minX - 0.14, minY, cz, 0.24, stringerH, d, this.pillarMat, {
        isHalfCover: true,
        addEdges: true,
        collidable: true,
      });
      this._addBox(maxX + 0.14, minY, cz, 0.24, stringerH, d, this.pillarMat, {
        isHalfCover: true,
        addEdges: true,
        collidable: true,
      });
    } else {
      this._addBox(cx, minY, minZ - 0.14, w, stringerH, 0.24, this.pillarMat, {
        isHalfCover: true,
        addEdges: true,
        collidable: true,
      });
      this._addBox(cx, minY, maxZ + 0.14, w, stringerH, 0.24, this.pillarMat, {
        isHalfCover: true,
        addEdges: true,
        collidable: true,
      });
    }

    // Walkable ramp surface
    this.walkableSurfaces.push({
      type: 'ramp',
      minX,
      maxX,
      minZ,
      maxZ,
      y0: yAtMin,
      y1: yAtMax,
      axis,
    });
  }

  // =========================================================================
  // ARENA 0 (Welle 1): Offener Büro-Showroom
  // Empfangstresen, Säulen und halbhohe Trennwände
  // =========================================================================
  _buildOfficeShowroom(variation) {
    this.layoutName = 'BÜRO-SHOWROOM';
    const flip = variation % 2 === 1 ? -1 : 1;
    this.playerStart.set(0, 0, 8.2);

    // 4 tall architectural black showroom columns
    const pillars = [
      [-6.5, -5.0],
      [6.5, -5.0],
      [-6.5, 3.8],
      [6.5, 3.8],
    ];
    for (const [px, pz] of pillars) {
      this._addBox(px, 0, pz, 1.5, this.height, 1.5, this.pillarMat);
    }

    // Signature Reception Counter ("Empfangstresen") near center-south (crouchable cover!)
    this._addBox(0, 0, 5.2, 4.4, 1.12, 0.85, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(-2.2 * flip, 0, 4.4, 0.75, 1.12, 1.6, this.barrierMat, { isHalfCover: true, addCap: true });
    // Sleek monolith backdrop wall behind upper showroom
    this._addBox(0, 0, -9.2, 4.6, 3.4, 0.7, this.pillarMat);

    // Half-height office partition walls ("halbhohe Trennwände")
    const partitions = [
      { x: -3.6, z: -0.8, w: 3.0, d: 0.55, h: 1.12 },
      { x: 3.6, z: -0.8, w: 3.0, d: 0.55, h: 1.12 },
      { x: -10.0, z: -2.2, w: 0.55, d: 3.6, h: 1.12 },
      { x: 10.0, z: -2.2, w: 0.55, d: 3.6, h: 1.12 },
      { x: -9.8, z: 5.0, w: 2.6, d: 0.55, h: 1.12 },
      { x: 9.8, z: 5.0, w: 2.6, d: 0.55, h: 1.12 },
      { x: 0, z: -4.8, w: 3.4, d: 0.55, h: 1.12 },
    ];
    for (const b of partitions) {
      this._addBox(b.x * flip, 0, b.z, b.w, b.h, b.d, this.barrierMat, { isHalfCover: true, addCap: true });
    }

    // Tactical ground cover nodes
    const nodes = [
      [-8.5, 0, -5.0], [-4.4, 0, -5.0], [4.4, 0, -5.0], [8.5, 0, -5.0],
      [-3.6, 0, -2.1], [3.6, 0, -2.1], [-3.6, 0, 0.5], [3.6, 0, 0.5],
      [0, 0, -6.2], [-3.4, 0, -9.2], [3.4, 0, -9.2],
      [-8.5, 0, 3.8], [8.5, 0, 3.8], [-11.5, 0, -2.2], [11.5, 0, -2.2],
      [-10.5, 0, -9.5], [10.5, 0, -9.5],
    ];
    this.coverNodes = nodes.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));

    const spawns = [
      [-11.2, 0, -11.2], [0, 0, -11.8], [11.2, 0, -11.2],
      [-11.6, 0, -5.2], [11.6, 0, -5.2],
      [-6.0, 0, -11.4], [6.0, 0, -11.4],
      [-11.6, 0, 1.5], [11.6, 0, 1.5],
    ];
    this.spawnPoints = spawns.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));
  }

  // =========================================================================
  // ARENA 1 (Welle 2): Zweigeschossiges Foyer mit Freitreppe & Galerie
  // =========================================================================
  _buildTwoStoryFoyer(variation) {
    this.layoutName = 'FOYER & GALERIE';
    const flip = variation % 2 === 1 ? -1 : 1;
    const galleryY = 3.0;
    this.playerStart.set(0, 0, 9.6);

    // Upper Gallery Deck (U-shaped surrounding north, west, and east at y = 3.0)
    // North upper gallery: z in [-14, -4.5], x in [-14, 14]
    this._addPlatform(-14, 14, -14, -4.5, galleryY, 0.30);
    // West upper side wing: x in [-14, -8.2], z in [-4.5, 7.2]
    this._addPlatform(-14, -8.2, -4.5, 7.2, galleryY, 0.30);
    // East upper side wing: x in [8.2, 14], z in [-4.5, 7.2]
    this._addPlatform(8.2, 14, -4.5, 7.2, galleryY, 0.30);

    // Wide Central Grand Staircase ("breite Freitreppe") climbing from z = 3.0 (y = 0) up to z = -4.5 (y = 3.0)
    this._addStairRamp(-2.3, 2.3, -4.5, 3.0, galleryY, 0, 'z', 14);

    // Upper Gallery Railings / Balustrades ("Brüstungen", 1.08m tall above galleryY -> crouchable cover!)
    // North gallery front railing (left & right of staircase opening x = -2.3..2.3)
    this._addBox(-5.3, galleryY, -4.65, 5.8, 1.08, 0.32, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(5.3, galleryY, -4.65, 5.8, 1.08, 0.32, this.barrierMat, { isHalfCover: true, addCap: true });
    // West gallery inner edge & south end railing
    this._addBox(-8.35, galleryY, 1.35, 0.32, 1.08, 11.7, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(-11.1, galleryY, 7.05, 5.6, 1.08, 0.32, this.barrierMat, { isHalfCover: true, addCap: true });
    // East gallery inner edge & south end railing
    this._addBox(8.35, galleryY, 1.35, 0.32, 1.08, 11.7, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(11.1, galleryY, 7.05, 5.6, 1.08, 0.32, this.barrierMat, { isHalfCover: true, addCap: true });

    // Support pillars beneath gallery edges (ground -> ceiling architectural columns)
    const supportCols = [
      [-8.6, -4.8], [8.6, -4.8],
      [-8.6, 6.4], [8.6, 6.4],
      [-4.2, -9.5], [4.2, -9.5],
    ];
    for (const [cx, cz] of supportCols) {
      this._addBox(cx, 0, cz, 1.15, galleryY - 0.30, 1.15, this.pillarMat);
    }
    // Upper gallery cover pillars (waist/full pillars up on the balcony)
    this._addBox(-6.0, galleryY, -9.5, 1.3, this.height - galleryY, 1.3, this.pillarMat);
    this._addBox(6.0, galleryY, -9.5, 1.3, this.height - galleryY, 1.3, this.pillarMat);

    // Ground floor foyer cover barriers (crouchable cover for player & downstairs enemies)
    this._addBox(0, 0, 6.6, 3.6, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(-5.2, 0, 3.2, 2.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(5.2, 0, 3.2, 2.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(-5.2, 0, -1.6, 2.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(5.2, 0, -1.6, 2.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });

    // Cover nodes on BOTH ground floor (y = 0) and upper gallery (y = 3.0)
    const nodes = [
      // Ground level
      [-5.2, 0, 1.6], [5.2, 0, 1.6],
      [-5.2, 0, -2.8], [5.2, 0, -2.8],
      [-11.0, 0, -1.5], [11.0, 0, -1.5],
      [-10.8, 0, 4.0], [10.8, 0, 4.0],
      [-4.2, 0, -7.2], [4.2, 0, -7.2],
      // Upper gallery level (peeking over railings!)
      [-5.2, galleryY, -6.0], [5.2, galleryY, -6.0],
      [0, galleryY, -7.5],
      [-10.2, galleryY, -2.0], [10.2, galleryY, -2.0],
      [-10.2, galleryY, 3.5], [10.2, galleryY, 3.5],
      [-10.2, galleryY, -9.5], [10.2, galleryY, -9.5],
    ];
    this.coverNodes = nodes.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));

    // Mixed spawns: both upstairs on the gallery AND downstairs in the foyer!
    const spawns = [
      // Upper gallery snipers / flankers
      [-5.4, galleryY, -6.2],
      [5.4, galleryY, -6.2],
      [-10.4, galleryY, -1.0],
      [10.4, galleryY, -1.0],
      [0, galleryY, -10.8],
      // Ground floor foyer enemies
      [-5.6, 0, -2.4],
      [5.6, 0, -2.4],
      [-10.8, 0, -8.5],
      [10.8, 0, -8.5],
      [-10.8, 0, 1.8],
      [10.8, 0, 1.8],
    ];
    this.spawnPoints = spawns.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));
  }

  // =========================================================================
  // ARENA 2 (Welle 3): Versetztes Atrium / Museumshalle
  // Podeste, erhöhter Brückensteg (begehbar drüber & drunter) und Pfeilerreihen
  // =========================================================================
  _buildMuseumAtrium(variation) {
    this.layoutName = 'MUSEUMSHALLE';
    const flip = variation % 2 === 1 ? -1 : 1;
    const podiumY = 2.4;
    this.playerStart.set(0, 0, 9.6);

    // West & East raised museum podiums ("Podeste") at y = 2.4m
    this._addPlatform(-13.5, -5.8, -5.2, 3.2, podiumY, 0.28);
    this._addPlatform(5.8, 13.5, -5.2, 3.2, podiumY, 0.28);

    // Central Elevated Bridge ("Brückensteg") connecting West & East podiums at y = 2.4m
    // 2.4m clearance allows walking smoothly BOTH across the bridge AND underneath it!
    this._addPlatform(-5.8, 5.8, -2.2, 1.4, podiumY, 0.28);

    // Wide architectural ramps accessing both podiums from south & north
    // West podium south & north stairs
    this._addStairRamp(-11.4, -7.8, 3.2, 8.6, podiumY, 0, 'z', 10);
    this._addStairRamp(-11.4, -7.8, -10.6, -5.2, 0, podiumY, 'z', 10);
    // East podium south & north stairs
    this._addStairRamp(7.8, 11.4, 3.2, 8.6, podiumY, 0, 'z', 10);
    this._addStairRamp(7.8, 11.4, -10.6, -5.2, 0, podiumY, 'z', 10);

    // Bridge side railings / low museum balustrades (waist-high crouchable cover on bridge!)
    this._addBox(0, podiumY, 1.25, 11.4, 1.05, 0.28, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(0, podiumY, -2.05, 11.4, 1.05, 0.28, this.barrierMat, { isHalfCover: true, addCap: true });

    // Podium inner edge railings (north/south of bridge opening)
    this._addBox(-5.95, podiumY, 2.3, 0.28, 1.05, 1.8, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(-5.95, podiumY, -3.7, 0.28, 1.05, 3.0, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(5.95, podiumY, 2.3, 0.28, 1.05, 1.8, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(5.95, podiumY, -3.7, 0.28, 1.05, 3.0, this.barrierMat, { isHalfCover: true, addCap: true });

    // Sculptural exhibition plinth cover on top of podiums
    this._addBox(-9.6, podiumY, -1.0, 1.8, 1.12, 1.2, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(9.6, podiumY, -1.0, 1.8, 1.12, 1.2, this.barrierMat, { isHalfCover: true, addCap: true });

    // Colonnade Pillar Rows ("Pfeilerreihen") framing the central atrium axis
    const colonnade = [
      [-4.6, -7.8], [4.6, -7.8],
      [-4.6, 5.2], [4.6, 5.2],
      [-5.6, -2.0], [5.6, -2.0],
      [-5.6, 1.2], [5.6, 1.2],
    ];
    for (const [px, pz] of colonnade) {
      const colH = Math.abs(pz) < 3.0 ? podiumY - 0.28 : this.height;
      this._addBox(px, 0, pz, 1.1, colH, 1.1, this.pillarMat);
    }

    // Ground-level sculptural display barriers
    this._addBox(0, 0, 6.2, 3.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(0, 0, -6.5, 3.4, 1.12, 0.65, this.barrierMat, { isHalfCover: true, addCap: true });
    this._addBox(0, 0, -11.0, 4.4, 2.6, 0.7, this.pillarMat);

    // Cover nodes on both ground atrium and raised podiums / bridge
    const nodes = [
      // Ground atrium
      [-2.8, 0, 3.6], [2.8, 0, 3.6],
      [-2.8, 0, -4.6], [2.8, 0, -4.6],
      [0, 0, -8.2],
      [-6.5, 0, -9.2], [6.5, 0, -9.2],
      [-2.4, 0, -0.4], [2.4, 0, -0.4],
      // Elevated bridge & podiums
      [-2.4, podiumY, -0.4], [2.4, podiumY, -0.4], [0, podiumY, -0.4],
      [-7.6, podiumY, 1.0], [7.6, podiumY, 1.0],
      [-7.6, podiumY, -3.2], [7.6, podiumY, -3.2],
      [-11.8, podiumY, -1.0], [11.8, podiumY, -1.0],
    ];
    this.coverNodes = nodes.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));

    const spawns = [
      // Bridge & upper podiums
      [0, podiumY, -0.4],
      [-8.2, podiumY, -3.0],
      [8.2, podiumY, -3.0],
      [-11.6, podiumY, -0.6],
      [11.6, podiumY, -0.6],
      // Ground north hall & flanks
      [-3.5, 0, -10.8],
      [3.5, 0, -10.8],
      [0, 0, -8.8],
      [-6.8, 0, -11.5],
      [6.8, 0, -11.5],
    ];
    this.spawnPoints = spawns.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z));
  }

  /**
   * Computes the walkable floor/ramp/gallery elevation at world (x, z) for an entity currently at `currentY`.
   * Allows smooth traversal up/down ramps & stairs while walking underneath elevated decks cleanly.
   */
  getGroundHeightAt(x, z, currentY = 0) {
    const maxStepUp = 0.78;
    const pad = 0.14;
    let bestY = 0;

    for (let i = 0; i < this.walkableSurfaces.length; i++) {
      const s = this.walkableSurfaces[i];
      if (x < s.minX - pad || x > s.maxX + pad || z < s.minZ - pad || z > s.maxZ + pad) {
        continue;
      }

      let surfY = 0;
      if (s.type === 'flat') {
        surfY = s.y;
      } else if (s.type === 'ramp') {
        if (s.axis === 'z') {
          const t = THREE.MathUtils.clamp((z - s.minZ) / Math.max(0.001, s.maxZ - s.minZ), 0, 1);
          surfY = THREE.MathUtils.lerp(s.y0, s.y1, t);
        } else {
          const t = THREE.MathUtils.clamp((x - s.minX) / Math.max(0.001, s.maxX - s.minX), 0, 1);
          surfY = THREE.MathUtils.lerp(s.y0, s.y1, t);
        }
      }

      if (surfY <= currentY + maxStepUp && surfY > bestY) {
        bestY = surfY;
      }
    }

    return bestY;
  }

  /**
   * Resolves horizontal circle collision against arena walls & height-overlapping obstacle AABBs.
   * Mutates `pos.x` and `pos.z` in place.
   */
  resolveCircleCollision(pos, radius = 0.42, entityHeight = 1.65) {
    const limitX = this.halfW - radius;
    const limitZ = this.halfD - radius;
    pos.x = Math.max(-limitX, Math.min(limitX, pos.x));
    pos.z = Math.max(-limitZ, Math.min(limitZ, pos.z));

    const bodyMinY = pos.y + 0.28;
    const bodyMaxY = pos.y + entityHeight;

    for (let i = 0; i < this.obstacles.length; i++) {
      const box = this.obstacles[i];

      // Skip obstacles strictly above head or strictly below step clearance (e.g. gallery deck under/over player)
      if (box.maxY <= bodyMinY || box.minY >= bodyMaxY) {
        continue;
      }

      const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));

      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penTop = Math.abs(pos.z - box.minZ);
          const penBottom = Math.abs(box.maxZ - pos.z);
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) pos.x = box.minX - radius;
          else if (minPen === penRight) pos.x = box.maxX + radius;
          else if (minPen === penTop) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }

    pos.x = Math.max(-limitX, Math.min(limitX, pos.x));
    pos.z = Math.max(-limitZ, Math.min(limitZ, pos.z));
  }

  /**
   * 3D segment intersection against arena bounds & all 3D cover/floor/railing obstacles.
   * Returns `{ t, point, normal, isObstacle }` or null if clear.
   */
  intersectSegment(p0, p1) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;

    let bestT = 1.0001;
    let bestNormal = null;
    let hitObstacle = false;

    const checkPlane = (axisPos, axisDelta, planeVal, nx, ny, nz) => {
      if (Math.abs(axisDelta) < 1e-7) return;
      const t = (planeVal - axisPos) / axisDelta;
      if (t >= 0 && t < bestT) {
        bestT = t;
        bestNormal = { x: nx, y: ny, z: nz };
        hitObstacle = false;
      }
    };

    checkPlane(p0.y, dy, 0, 0, 1, 0);
    checkPlane(p0.y, dy, this.height, 0, -1, 0);
    checkPlane(p0.x, dx, -this.halfW, 1, 0, 0);
    checkPlane(p0.x, dx, this.halfW, -1, 0, 0);
    checkPlane(p0.z, dz, -this.halfD, 0, 0, 1);
    checkPlane(p0.z, dz, this.halfD, 0, 0, -1);

    for (let i = 0; i < this.obstacles.length; i++) {
      const b = this.obstacles[i];
      let tmin = 0;
      let tmax = bestT;
      let hitNx = 0;
      let hitNy = 0;
      let hitNz = 0;

      // X slab
      if (Math.abs(dx) < 1e-8) {
        if (p0.x < b.minX || p0.x > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - p0.x) * inv;
        let t2 = (b.maxX - p0.x) * inv;
        let nx = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          nx = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitNx = nx;
          hitNy = 0;
          hitNz = 0;
        }
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      // Y slab
      if (Math.abs(dy) < 1e-8) {
        if (p0.y < b.minY || p0.y > b.maxY) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (b.minY - p0.y) * inv;
        let t2 = (b.maxY - p0.y) * inv;
        let ny = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          ny = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitNx = 0;
          hitNy = ny;
          hitNz = 0;
        }
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      // Z slab
      if (Math.abs(dz) < 1e-8) {
        if (p0.z < b.minZ || p0.z > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - p0.z) * inv;
        let t2 = (b.maxZ - p0.z) * inv;
        let nz = -1;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
          nz = 1;
        }
        if (t1 > tmin) {
          tmin = t1;
          hitNx = 0;
          hitNy = 0;
          hitNz = nz;
        }
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin >= 0 && tmin < bestT) {
        bestT = tmin;
        bestNormal = { x: hitNx, y: hitNy, z: hitNz };
        hitObstacle = true;
      }
    }

    if (bestT <= 1.0 && bestNormal) {
      return {
        t: bestT,
        point: new THREE.Vector3(p0.x + dx * bestT, p0.y + dy * bestT, p0.z + dz * bestT),
        normal: new THREE.Vector3(bestNormal.x, bestNormal.y, bestNormal.z),
        isObstacle: hitObstacle,
      };
    }
    return null;
  }

  hasLineOfSight(from, to) {
    return this.intersectSegment(from, to) === null;
  }
}
