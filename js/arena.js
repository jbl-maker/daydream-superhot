import * as THREE from 'three';

/**
 * Sterile minimalist architectural arena inspired by SUPERHOT:
 * Bright white walls, light-gray gridded floor, black cover pillars,
 * and half-height black tactical barriers.
 */
export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.halfW = 14;
    this.halfD = 14;
    this.height = 7.5;

    /** @type {Array<{minX:number, maxX:number, minY:number, maxY:number, minZ:number, maxZ:number, isHalfCover:boolean, mesh:THREE.Object3D}>} */
    this.obstacles = [];

    /** @type {THREE.Vector3[]} */
    this.coverNodes = [];

    /** @type {THREE.Vector3[]} */
    this.spawnPoints = [];

    this._buildEnvironment();
    this._buildCoverLayout();
    this._buildTacticalNodes();
  }

  _createFloorTexture() {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#e3e6eb';
    ctx.fillRect(0, 0, size, size);

    // Subtle secondary architectural tile grid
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

    // Main tile border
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

  _buildEnvironment() {
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xf6f7f9,
      roughness: 0.88,
      metalness: 0.02,
    });

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x1b1e24,
      roughness: 0.65,
      metalness: 0.15,
    });

    const floorMat = new THREE.MeshStandardMaterial({
      map: this._createFloorTexture(),
      roughness: 0.85,
      metalness: 0.04,
    });

    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xfafbfc,
      roughness: 0.95,
      metalness: 0.0,
    });

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfW * 2, this.halfD * 2),
      floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Ceiling
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(this.halfW * 2, this.halfD * 2),
      ceilingMat
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = this.height;
    this.group.add(ceiling);

    // Ceiling architectural beams for spatial orientation
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9ef,
      roughness: 0.8,
    });
    for (let z = -10; z <= 10; z += 5) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(this.halfW * 2, 0.35, 0.45),
        beamMat
      );
      beam.position.set(0, this.height - 0.18, z);
      this.group.add(beam);
    }

    // Four perimeter white walls + dark baseboards
    const wallSpecs = [
      { w: this.halfW * 2, d: 0.4, x: 0, z: -this.halfD - 0.2 },
      { w: this.halfW * 2, d: 0.4, x: 0, z: this.halfD + 0.2 },
      { w: 0.4, d: this.halfD * 2, x: -this.halfW - 0.2, z: 0 },
      { w: 0.4, d: this.halfD * 2, x: this.halfW + 0.2, z: 0 },
    ];

    for (const ws of wallSpecs) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(ws.w, this.height, ws.d),
        wallMat
      );
      wall.position.set(ws.x, this.height / 2, ws.z);
      wall.receiveShadow = true;
      this.group.add(wall);

      // Baseboard accent strip
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(
          ws.w === 0.4 ? 0.46 : ws.w,
          0.16,
          ws.d === 0.4 ? 0.46 : ws.d
        ),
        trimMat
      );
      trim.position.set(ws.x, 0.08, ws.z);
      this.group.add(trim);
    }

    // Architectural wall pilasters for clean depth cues
    const pilasterGeo = new THREE.BoxGeometry(0.45, this.height, 0.3);
    for (let i = -10; i <= 10; i += 5) {
      const north = new THREE.Mesh(pilasterGeo, beamMat);
      north.position.set(i, this.height / 2, -this.halfD + 0.12);
      this.group.add(north);

      const south = new THREE.Mesh(pilasterGeo, beamMat);
      south.position.set(i, this.height / 2, this.halfD - 0.12);
      this.group.add(south);

      const west = new THREE.Mesh(pilasterGeo, beamMat);
      west.rotation.y = Math.PI / 2;
      west.position.set(-this.halfW + 0.12, this.height / 2, i);
      this.group.add(west);

      const east = new THREE.Mesh(pilasterGeo, beamMat);
      east.rotation.y = Math.PI / 2;
      east.position.set(this.halfW - 0.12, this.height / 2, i);
      this.group.add(east);
    }
  }

  _buildCoverLayout() {
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x14171d,
      roughness: 0.42,
      metalness: 0.18,
    });

    const barrierMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f27,
      roughness: 0.48,
      metalness: 0.14,
    });

    const capMat = new THREE.MeshStandardMaterial({
      color: 0x2c323e,
      roughness: 0.35,
      metalness: 0.25,
    });

    // Full-height black architectural cover pillars
    const pillars = [
      { x: -6.5, z: -5.5, w: 1.8, d: 1.8 },
      { x: 6.5, z: -5.5, w: 1.8, d: 1.8 },
      { x: -6.5, z: 3.5, w: 1.8, d: 1.8 },
      { x: 6.5, z: 3.5, w: 1.8, d: 1.8 },
      { x: 0, z: -9.0, w: 2.2, d: 1.6 },
    ];

    for (const p of pillars) {
      this._addObstacleBox(p.x, p.z, p.w, this.height, p.d, pillarMat, null, false);
    }

    // Half-height black barriers (waist-high cover, ~1.12m tall)
    const barriers = [
      { x: 0, z: 4.8, w: 3.6, d: 0.65, h: 1.12 },     // Front player cover
      { x: -3.2, z: -1.2, w: 2.8, d: 0.65, h: 1.12 }, // Mid-left cover
      { x: 3.2, z: -1.2, w: 2.8, d: 0.65, h: 1.12 },  // Mid-right cover
      { x: -10.2, z: -1.0, w: 0.7, d: 3.2, h: 1.12 }, // West flank barrier
      { x: 10.2, z: -1.0, w: 0.7, d: 3.2, h: 1.12 },  // East flank barrier
      { x: 0, z: -4.8, w: 3.4, d: 0.65, h: 1.12 },    // Upper center barrier
      { x: -4.2, z: 8.2, w: 2.4, d: 0.65, h: 1.12 },  // Rear-left cover
      { x: 4.2, z: 8.2, w: 2.4, d: 0.65, h: 1.12 },   // Rear-right cover
    ];

    for (const b of barriers) {
      this._addObstacleBox(b.x, b.z, b.w, b.h, b.d, barrierMat, capMat, true);
    }
  }

  _addObstacleBox(x, z, w, h, d, material, capMaterial, isHalfCover) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Subtle crisp top cap on half barriers for visual silhouette
    if (isHalfCover && capMaterial) {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04),
        capMaterial
      );
      cap.position.set(x, h + 0.02, z);
      cap.receiveShadow = true;
      this.group.add(cap);
    }

    // Crisp subtle wireframe edge accent on obsidian cover
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({
        color: 0x383f4d,
        transparent: true,
        opacity: 0.45,
      })
    );
    edges.position.copy(mesh.position);
    this.group.add(edges);

    this.obstacles.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: 0,
      maxY: h,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      isHalfCover,
      mesh,
    });
  }

  _buildTacticalNodes() {
    // Tactical cover & flanking waypoints around pillars/barriers
    const rawNodes = [
      [-8.5, -5.5], [-4.5, -5.5], [-6.5, -3.4], [-6.5, -7.8],
      [8.5, -5.5], [4.5, -5.5], [6.5, -3.4], [6.5, -7.8],
      [-8.5, 3.5], [-4.5, 3.5], [-6.5, 1.4], [-6.5, 5.8],
      [8.5, 3.5], [4.5, 3.5], [6.5, 1.4], [6.5, 5.8],
      [-3.2, -2.5], [3.2, -2.5], [-3.2, 0.2], [3.2, 0.2],
      [0, -6.2], [0, -3.2], [-2.2, -9.0], [2.2, -9.0],
      [-11.6, -1.0], [11.6, -1.0], [-8.8, -1.0], [8.8, -1.0],
      [-10.5, -9.5], [10.5, -9.5], [-10.5, 7.5], [10.5, 7.5],
    ];

    this.coverNodes = rawNodes.map(([x, z]) => new THREE.Vector3(x, 0, z));

    // Enemy wave spawn positions around north/east/west perimeter
    const rawSpawns = [
      [-11.5, -11.5],
      [0, -11.8],
      [11.5, -11.5],
      [-11.8, -5.5],
      [11.8, -5.5],
      [-11.8, 1.5],
      [11.8, 1.5],
      [-6.5, -11.5],
      [6.5, -11.5],
      [-11.5, 6.5],
      [11.5, 6.5],
    ];
    this.spawnPoints = rawSpawns.map(([x, z]) => new THREE.Vector3(x, 0, z));
  }

  /**
   * Resolves horizontal circle collision against arena walls & all cover AABBs.
   * Mutates `pos.x` and `pos.z` in place.
   */
  resolveCircleCollision(pos, radius = 0.42) {
    const limitX = this.halfW - radius;
    const limitZ = this.halfD - radius;
    pos.x = Math.max(-limitX, Math.min(limitX, pos.x));
    pos.z = Math.max(-limitZ, Math.min(limitZ, pos.z));

    for (let i = 0; i < this.obstacles.length; i++) {
      const box = this.obstacles[i];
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
          // Inside box: push out along shallowest axis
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

    // Re-clamp perimeter after obstacle push-out
    pos.x = Math.max(-limitX, Math.min(limitX, pos.x));
    pos.z = Math.max(-limitZ, Math.min(limitZ, pos.z));
  }

  /**
   * 3D segment intersection against arena bounds & cover obstacles.
   * Returns `{ t, point, normal, isObstacle }` or null if clear.
   */
  intersectSegment(p0, p1) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dz = p1.z - p0.z;

    let bestT = 1.0001;
    let bestNormal = null;
    let hitObstacle = false;

    // Arena floor/ceiling/walls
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

    // Obstacle AABBs (slab intersection)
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
