import * as THREE from 'three';

let nextEnemyId = 1;

/**
 * Manages faceted low-poly red enemies (articulated head, torso, arms, legs),
 * tactical cover-to-cover AI, red enemy projectiles with trailing streaks,
 * and time-scaled crystalline shatter debris.
 */
export class EnemyManager {
  constructor(scene, arena, sound) {
    this.scene = scene;
    this.arena = arena;
    this.sound = sound;

    this.enemies = [];
    this.projectiles = [];
    this.shards = [];

    this.onEnemyShattered = null;

    // Shared faceted crystal materials
    this.enemyBodyMat = new THREE.MeshStandardMaterial({
      color: 0xe6162a,
      emissive: 0x3b040a,
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.12,
      flatShading: true,
    });

    this.enemyAccentMat = new THREE.MeshStandardMaterial({
      color: 0xb80e20,
      emissive: 0x260206,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.15,
      flatShading: true,
    });

    this.enemyGunMat = new THREE.MeshStandardMaterial({
      color: 0x15181f,
      roughness: 0.4,
      metalness: 0.5,
      flatShading: true,
    });

    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0xf0182d,
      emissive: 0x5c0812,
      emissiveIntensity: 0.5,
      roughness: 0.18,
      metalness: 0.2,
      flatShading: true,
    });

    this.bulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xff1e32 });
    this.bulletTrailMat = new THREE.MeshBasicMaterial({
      color: 0x990b18,
      transparent: true,
      opacity: 0.58,
    });

    this.shardGeos = [
      new THREE.TetrahedronGeometry(0.14, 0),
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.TetrahedronGeometry(0.095, 0),
    ];

    this._tmpVec = new THREE.Vector3();
    this._tmpVec2 = new THREE.Vector3();
  }

  spawnWave(waveNumber, playerPos) {
    this.clearEnemiesAndProjectiles();

    // Progressive enemy count: Wave 1 = 3, Wave 2 = 5, Wave 3 = 7, Wave 4 = 9, ...
    const count = Math.min(12, 1 + waveNumber * 2);

    // Sort spawn points by horizontal XZ distance from player so enemies spawn with safe clearance
    const candidates = this.arena.spawnPoints
      .map((pt) => ({
        pt,
        dist: Math.hypot(pt.x - playerPos.x, pt.z - playerPos.z),
      }))
      .filter((c) => c.dist >= 9.5)
      .sort((a, b) => b.dist - a.dist);

    const safeList = candidates.length > 0
      ? candidates
      : this.arena.spawnPoints
          .map((pt) => ({ pt, dist: Math.hypot(pt.x - playerPos.x, pt.z - playerPos.z) }))
          .sort((a, b) => b.dist - a.dist);

    // Interleave elevated (gallery/bridge) and ground spawns so multi-level arenas populate both levels!
    const elevated = safeList.filter((c) => c.pt.y > 0.5);
    const ground = safeList.filter((c) => c.pt.y <= 0.5);
    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    };
    shuffle(elevated);
    shuffle(ground);

    const pool = [];
    const maxLen = Math.max(elevated.length, ground.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < elevated.length) pool.push(elevated[i]);
      if (i < ground.length) pool.push(ground[i]);
    }

    for (let i = 0; i < count; i++) {
      const base = pool[i % pool.length].pt;
      const spawnPos = base.clone();
      if (i >= pool.length) {
        spawnPos.x += (Math.random() - 0.5) * 2.0;
        spawnPos.z += (Math.random() - 0.5) * 2.0;
        this.arena.resolveCircleCollision(spawnPos, 0.5, 1.75);
        spawnPos.y = this.arena.getGroundHeightAt(spawnPos.x, spawnPos.z, spawnPos.y);
      }

      // Mix enemy weapon archetypes in later waves
      let archetype = 'pistol';
      if (waveNumber >= 2 && i % 3 === 1) archetype = 'shotgun';
      else if (waveNumber >= 3 && i % 4 === 2) archetype = 'burst';

      this._createEnemy(spawnPos, archetype, waveNumber);
    }
  }

  _createEnemy(spawnPos, archetype, waveNumber) {
    const root = new THREE.Group();
    root.position.set(spawnPos.x, spawnPos.y, spawnPos.z);

    // Articulated faceted low-poly humanoid: Head, Torso, Arms, Legs
    // Pelvis
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.24), this.enemyAccentMat);
    pelvis.position.set(0, 0.9, 0);
    pelvis.castShadow = true;
    root.add(pelvis);

    // Faceted tapered Torso
    const torsoGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.56, 6);
    const torso = new THREE.Mesh(torsoGeo, this.enemyBodyMat);
    torso.position.set(0, 1.24, 0);
    torso.scale.set(1.1, 1, 0.78);
    torso.castShadow = true;
    root.add(torso);

    // Faceted Low-Poly Head
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.175, 0), this.enemyBodyMat);
    head.position.set(0, 1.68, 0);
    head.scale.set(0.92, 1.12, 0.98);
    head.castShadow = true;
    root.add(head);

    // Left Leg pivot
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.12, 0.84, 0);
    const leftUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 5), this.enemyBodyMat);
    leftUpper.position.y = -0.22;
    leftUpper.castShadow = true;
    const leftLower = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.42, 5), this.enemyAccentMat);
    leftLower.position.y = -0.63;
    leftLower.castShadow = true;
    leftLegPivot.add(leftUpper, leftLower);
    root.add(leftLegPivot);

    // Right Leg pivot
    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.12, 0.84, 0);
    const rightUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 5), this.enemyBodyMat);
    rightUpper.position.y = -0.22;
    rightUpper.castShadow = true;
    const rightLower = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.42, 5), this.enemyAccentMat);
    rightLower.position.y = -0.63;
    rightLower.castShadow = true;
    rightLegPivot.add(rightUpper, rightLower);
    root.add(rightLegPivot);

    // Left Arm pivot
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.3, 1.44, 0);
    const leftArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.58, 5), this.enemyBodyMat);
    leftArmMesh.position.y = -0.26;
    leftArmMesh.castShadow = true;
    leftArmPivot.add(leftArmMesh);
    root.add(leftArmPivot);

    // Right Arm pivot (aiming arm with weapon & telegraph muzzle glow)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.3, 1.44, 0);
    const rightArmMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.56, 5), this.enemyBodyMat);
    rightArmMesh.rotation.x = Math.PI / 2;
    rightArmMesh.position.set(0, -0.02, 0.25);
    rightArmMesh.castShadow = true;
    rightArmPivot.add(rightArmMesh);

    const gunLen = archetype === 'shotgun' ? 0.42 : archetype === 'burst' ? 0.36 : 0.24;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, gunLen), this.enemyGunMat);
    gun.position.set(0, 0.01, 0.56 + gunLen * 0.25);
    rightArmPivot.add(gun);

    const telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
    });
    const telegraph = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), telegraphMat);
    telegraph.position.set(0, 0.01, 0.62 + gunLen * 0.55);
    rightArmPivot.add(telegraph);

    root.add(rightArmPivot);
    this.scene.add(root);

    const enemy = {
      id: nextEnemyId++,
      root,
      head,
      torso,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      telegraph,
      archetype,
      pos: root.position,
      vel: new THREE.Vector3(),
      walkPhase: Math.random() * Math.PI * 2,
      speed: (archetype === 'shotgun' ? 2.55 : 2.25) + Math.min(0.8, waveNumber * 0.08),
      targetNode: null,
      retargetTimer: 0.4 + Math.random() * 1.2,
      fireCooldown: 1.0 + Math.random() * 1.1,
      telegraphTimer: 0,
      burstRemaining: 0,
      burstGapTimer: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      alive: true,
    };

    this.enemies.push(enemy);
    return enemy;
  }

  clearEnemiesAndProjectiles() {
    for (const e of this.enemies) {
      this.scene.remove(e.root);
    }
    this.enemies.length = 0;

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;
  }

  clearAll() {
    this.clearEnemiesAndProjectiles();
    for (const s of this.shards) {
      this.scene.remove(s.mesh);
    }
    this.shards.length = 0;
  }

  get aliveCount() {
    return this.enemies.length;
  }

  /**
   * Shatters an enemy into faceted red crystalline low-poly shards.
   */
  shatterEnemy(enemy, impactVel, isHeadshot = false) {
    if (!enemy || !enemy.alive) return;
    enemy.alive = false;
    this.scene.remove(enemy.root);

    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) this.enemies.splice(idx, 1);

    this.sound.playShatter();

    // Spawn 24 shards distributed across head, torso, arms, and legs
    const shardCount = isHeadshot ? 28 : 22;
    const basePos = enemy.pos;

    for (let i = 0; i < shardCount; i++) {
      const geo = this.shardGeos[i % this.shardGeos.length];
      const mesh = new THREE.Mesh(geo, this.shardMat);

      // Distribute vertically relative to enemy's current elevation (ground, stairs, or gallery)
      const h = basePos.y + 0.22 + (i / shardCount) * 1.55;
      const spreadX = (Math.random() - 0.5) * 0.48;
      const spreadZ = (Math.random() - 0.5) * 0.48;

      mesh.position.set(basePos.x + spreadX, h, basePos.z + spreadZ);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const s = 0.7 + Math.random() * 0.95;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);

      const radial = new THREE.Vector3(spreadX, Math.random() * 0.7 + 0.15, spreadZ).normalize();
      const vel = radial.multiplyScalar(2.2 + Math.random() * 3.8);
      if (impactVel) {
        vel.addScaledVector(impactVel, 0.35 + Math.random() * 0.35);
      }

      this.shards.push({
        mesh,
        vel,
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 3.6 + Math.random() * 1.4,
      });
    }

    if (this.onEnemyShattered) {
      this.onEnemyShattered(enemy, isHeadshot);
    }
  }

  _spawnBulletSliceShards(pos, bulletVel) {
    for (let side = -1; side <= 1; side += 2) {
      const mesh = new THREE.Mesh(this.shardGeos[2], this.shardMat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(0.8);
      this.scene.add(mesh);

      const perp = new THREE.Vector3(-bulletVel.z, 0.4, bulletVel.x).normalize();
      const vel = perp.multiplyScalar(side * 4.2).add(new THREE.Vector3(0, 2.2, 0));

      this.shards.push({
        mesh,
        vel,
        angVel: new THREE.Vector3(16 * side, 12, 18),
        life: 1.4,
      });
    }
  }

  /**
   * Raycast for laser pointer visualization.
   */
  raycastEnemies(origin, dir, maxDist) {
    let best = null;
    let bestDist = maxDist;

    for (const e of this.enemies) {
      // Check head sphere + torso capsule approximation
      const hitDist = this._rayHitEnemyCylinder(origin, dir, e, 0.34);
      if (hitDist !== null && hitDist < bestDist) {
        bestDist = hitDist;
        best = {
          enemy: e,
          dist: hitDist,
          point: origin.clone().addScaledVector(dir, hitDist),
        };
      }
    }
    return best;
  }

  /**
   * Aim assist lookup for Throwing Crystal along a ray.
   */
  findEnemyNearRay(origin, dir, maxDist, toleranceRadius = 0.85) {
    let best = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      const center = new THREE.Vector3(e.pos.x, e.pos.y + 1.25, e.pos.z);
      const toCenter = center.clone().sub(origin);
      const proj = toCenter.dot(dir);
      if (proj <= 0.4 || proj > maxDist) continue;

      const closest = origin.clone().addScaledVector(dir, proj);
      const perpDist = closest.distanceTo(center);
      if (perpDist <= toleranceRadius && perpDist < bestScore) {
        bestScore = perpDist;
        best = { enemy: e, point: center };
      }
    }
    return best;
  }

  /**
   * Segment collision against enemy head & body for projectiles and crystal.
   */
  segmentHitEnemy(p0, p1, radiusPad = 0.1) {
    const seg = this._tmpVec.copy(p1).sub(p0);
    const segLen = seg.length();
    if (segLen < 1e-6) return null;
    const dir = seg.clone().divideScalar(segLen);

    let bestHit = null;
    let bestT = 1.0001;

    for (const e of this.enemies) {
      // 1. Head sphere check relative to enemy elevation (y = pos.y + 1.68, r = 0.22 + pad)
      const headCenter = new THREE.Vector3(e.pos.x, e.pos.y + 1.68, e.pos.z);
      const headT = this._segmentSphereT(p0, dir, segLen, headCenter, 0.22 + radiusPad);
      if (headT !== null && headT < bestT) {
        bestT = headT;
        bestHit = {
          enemy: e,
          t: headT,
          point: p0.clone().addScaledVector(seg, headT),
          isHeadshot: true,
        };
      }

      // 2. Torso + legs vertical cylinder check (y: 0.05..1.52, r = 0.30 + pad)
      const bodyDist = this._rayHitEnemyCylinder(p0, dir, e, 0.30 + radiusPad);
      if (bodyDist !== null && bodyDist <= segLen) {
        const t = bodyDist / segLen;
        if (t < bestT) {
          bestT = t;
          bestHit = {
            enemy: e,
            t,
            point: p0.clone().addScaledVector(seg, t),
            isHeadshot: false,
          };
        }
      }
    }

    return bestHit;
  }

  /**
   * Katana melee arc hit check against enemies.
   */
  checkKatanaEnemies(origin, forwardDir, reach, excludeIds) {
    const hits = [];
    for (const e of this.enemies) {
      if (excludeIds.has(e.id)) continue;
      const chest = new THREE.Vector3(e.pos.x, e.pos.y + 1.25, e.pos.z);
      const toEnemy = chest.sub(origin);
      const dist = toEnemy.length();
      if (dist > reach) continue;

      toEnemy.divideScalar(Math.max(0.001, dist));
      const dot = toEnemy.dot(forwardDir);
      if (dot > 0.32 || dist < 1.15) {
        hits.push(e);
      }
    }
    return hits;
  }

  /**
   * Katana slash slices incoming enemy projectiles in melee cone.
   */
  sliceEnemyProjectiles(origin, forwardDir, reach) {
    let count = 0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const toProj = this._tmpVec.copy(p.pos).sub(origin);
      const dist = toProj.length();
      if (dist > reach) continue;

      const dot = dist > 0.01 ? toProj.dot(forwardDir) / dist : 1;
      if (dot > 0.25 || dist < 1.0) {
        this._spawnBulletSliceShards(p.pos, p.vel);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        count++;
      }
    }
    return count;
  }

  /**
   * Passive blade deflection when holding Katana blade directly in a bullet's path.
   */
  sliceEnemyProjectilesAtPoint(bladePos, radius) {
    let count = 0;
    const rSq = radius * radius;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (p.pos.distanceToSquared(bladePos) <= rSq) {
        this._spawnBulletSliceShards(p.pos, p.vel);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        count++;
      }
    }
    return count;
  }

  _segmentSphereT(p0, dir, segLen, center, radius) {
    const oc = this._tmpVec2.copy(p0).sub(center);
    const b = oc.dot(dir);
    const c = oc.lengthSq() - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const dist = -b - Math.sqrt(disc);
    if (dist >= 0 && dist <= segLen) return dist / segLen;
    if (c <= 0) return 0; // started inside sphere
    return null;
  }

  _rayHitEnemyCylinder(origin, dir, enemy, radius) {
    // 2D XZ ray vs circle around enemy.pos
    const ox = origin.x - enemy.pos.x;
    const oz = origin.z - enemy.pos.z;
    const a = dir.x * dir.x + dir.z * dir.z;
    if (a < 1e-6) return null;

    const b = 2 * (ox * dir.x + oz * dir.z);
    const c = ox * ox + oz * oz - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;

    const sqrtDisc = Math.sqrt(disc);
    let t = (-b - sqrtDisc) / (2 * a);
    if (t < 0) t = (-b + sqrtDisc) / (2 * a);
    if (t < 0) return null;

    const hitY = origin.y + dir.y * t;
    if (hitY >= enemy.pos.y + 0.05 && hitY <= enemy.pos.y + 1.85) {
      return t;
    }
    return null;
  }

  _pickCoverNode(enemy, playerPos) {
    let bestNode = null;
    let bestScore = -Infinity;

    for (const node of this.arena.coverNodes) {
      // Keep enemies on cover nodes accessible on their current elevation level
      if (Math.abs(node.y - enemy.pos.y) > 1.2) continue;

      const distPlayer = Math.hypot(node.x - playerPos.x, node.z - playerPos.z);
      if (distPlayer < 4.5 || distPlayer > 18.5) continue;

      // Avoid crowding other enemies
      let crowded = false;
      for (const other of this.enemies) {
        if (other === enemy) continue;
        if (other.pos.distanceToSquared(node) < 3.6) {
          crowded = true;
          break;
        }
        if (other.targetNode && other.targetNode.distanceToSquared(node) < 2.2) {
          crowded = true;
          break;
        }
      }
      if (crowded) continue;

      // Prefer sweet-spot tactical combat range (~7–12m) + slight random variety
      const distScore = -Math.abs(distPlayer - 9.2);
      const moveCost = -node.distanceTo(enemy.pos) * 0.28;
      const score = distScore + moveCost + Math.random() * 2.2;
      if (score > bestScore) {
        bestScore = score;
        bestNode = node;
      }
    }

    return bestNode;
  }

  _fireEnemyWeapon(enemy, playerHeadPos) {
    const muzzlePos = new THREE.Vector3();
    enemy.telegraph.getWorldPosition(muzzlePos);

    const aimDir = playerHeadPos.clone().sub(muzzlePos).normalize();
    this.sound.playEnemyShot();

    if (enemy.archetype === 'shotgun') {
      const right = new THREE.Vector3().crossVectors(aimDir, new THREE.Vector3(0, 1, 0)).normalize();
      for (const spread of [-0.09, 0, 0.09]) {
        const d = aimDir.clone().addScaledVector(right, spread).normalize();
        this._spawnEnemyBullet(muzzlePos, d, 9.2);
      }
    } else {
      // Slight human aim jitter
      aimDir.x += (Math.random() - 0.5) * 0.04;
      aimDir.y += (Math.random() - 0.5) * 0.03;
      aimDir.z += (Math.random() - 0.5) * 0.04;
      aimDir.normalize();
      this._spawnEnemyBullet(muzzlePos, aimDir, 10.2);
    }
  }

  _spawnEnemyBullet(origin, dir, speed) {
    const group = new THREE.Group();

    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.bulletCoreMat);
    group.add(core);

    // Long vivid SUPERHOT-style crimson trajectory trail behind the bullet (-Z when +Z faces dir)
    const trailLen = 1.25;
    const trailGeo = new THREE.CylinderGeometry(0.036, 0.01, trailLen, 6);
    trailGeo.rotateX(Math.PI / 2);
    trailGeo.translate(0, 0, -trailLen * 0.5);
    const trail = new THREE.Mesh(trailGeo, this.bulletTrailMat);
    group.add(trail);

    group.position.copy(origin);
    group.lookAt(origin.clone().add(dir));
    this.scene.add(group);

    this.projectiles.push({
      mesh: group,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(speed),
      life: 6.5,
      fromEnemy: true,
      traveled: 0,
    });
  }

  /**
   * Updates all enemies, enemy projectiles, and shatter shards using `gameDt` (= realDt * timeScale).
   * `playerHeadPos` must be the player's true world-space camera position.
   * Returns `true` if the player was hit!
   */
  update(gameDt, playerHeadPos, isInvulnerable = false, playerFeetY = 0) {
    if (gameDt <= 0) return false;

    const playerFeet = new THREE.Vector3(playerHeadPos.x, playerFeetY, playerHeadPos.z);

    // 1. Update Enemies (tactical movement, animation, firing)
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const toPlayerXZ = new THREE.Vector3(playerFeet.x - e.pos.x, 0, playerFeet.z - e.pos.z);
      const distPlayer = toPlayerXZ.length();

      // Always face toward the player smoothly
      if (distPlayer > 0.05) {
        const desiredYaw = Math.atan2(toPlayerXZ.x, toPlayerXZ.z);
        let diff = desiredYaw - e.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.root.rotation.y += diff * Math.min(1, gameDt * 7.5);
      }

      // Check 3D line of sight from enemy's true elevation eye height to player head (respects crouching & galleries!)
      const enemyEye = new THREE.Vector3(e.pos.x, e.pos.y + 1.52, e.pos.z);
      const hasLOS = this.arena.hasLineOfSight(enemyEye, playerHeadPos);

      // Re-evaluate tactical cover node periodically on enemy's accessible elevation
      e.retargetTimer -= gameDt;
      const distNodeXZ = e.targetNode
        ? Math.hypot(e.pos.x - e.targetNode.x, e.pos.z - e.targetNode.z)
        : Infinity;
      if (!e.targetNode || e.retargetTimer <= 0 || distNodeXZ < 0.75) {
        e.targetNode = this._pickCoverNode(e, playerFeet);
        e.retargetTimer = 2.6 + Math.random() * 2.4;
        e.strafeDir = Math.random() < 0.5 ? -1 : 1;
      }

      // Compute desired movement direction
      const moveDir = new THREE.Vector3();
      if (e.telegraphTimer > 0) {
        // Hold steady while telegraphing shot
        moveDir.set(0, 0, 0);
      } else if (e.targetNode && distNodeXZ > 0.85) {
        moveDir.copy(e.targetNode).sub(e.pos);
        moveDir.y = 0;
        moveDir.normalize();
      } else if (!hasLOS && distPlayer > 2.5) {
        // Peek sideways / advance slightly to gain line of sight around cover
        const fwd = toPlayerXZ.clone().normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        moveDir.copy(right).multiplyScalar(e.strafeDir * 0.85).addScaledVector(fwd, 0.45).normalize();
      } else if (distPlayer < 4.0) {
        // Back off slightly if too close
        moveDir.copy(toPlayerXZ).normalize().multiplyScalar(-0.7);
      }

      // Enemy-enemy soft separation (same elevation band)
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        if (Math.abs(e.pos.y - this.enemies[j].pos.y) > 1.2) continue;
        const sep = this._tmpVec.copy(e.pos).sub(this.enemies[j].pos);
        sep.y = 0;
        const dSq = sep.lengthSq();
        if (dSq < 1.9 && dSq > 1e-4) {
          moveDir.addScaledVector(sep.normalize(), (1.4 - Math.sqrt(dSq)) * 1.4);
        }
      }

      const moveLen = moveDir.length();
      if (moveLen > 0.05) {
        moveDir.divideScalar(moveLen);
        const prevX = e.pos.x;
        const prevZ = e.pos.z;
        const nextX = prevX + moveDir.x * e.speed * gameDt;
        const nextZ = prevZ + moveDir.z * e.speed * gameDt;

        // Prevent elevated enemies from stepping blindly off unguarded high drops
        const nextGroundY = this.arena.getGroundHeightAt(nextX, nextZ, e.pos.y);
        if (e.pos.y - nextGroundY <= 0.85) {
          e.pos.x = nextX;
          e.pos.z = nextZ;
          this.arena.resolveCircleCollision(e.pos, 0.44, 1.75);
          e.pos.y = this.arena.getGroundHeightAt(e.pos.x, e.pos.z, e.pos.y);
        } else {
          // Turn toward a fresh cover node on current level
          e.retargetTimer = 0;
        }

        // Walking leg/arm stride animation
        e.walkPhase += gameDt * e.speed * 3.4;
        const swing = Math.sin(e.walkPhase) * 0.55;
        e.leftLegPivot.rotation.x = swing;
        e.rightLegPivot.rotation.x = -swing;
        e.leftArmPivot.rotation.x = -swing * 0.65;
        e.torso.position.y = 1.24 + Math.abs(Math.sin(e.walkPhase)) * 0.035;
      } else {
        e.leftLegPivot.rotation.x *= Math.max(0, 1 - gameDt * 8);
        e.rightLegPivot.rotation.x *= Math.max(0, 1 - gameDt * 8);
        e.leftArmPivot.rotation.x *= Math.max(0, 1 - gameDt * 8);
      }

      // Aiming arm pitch toward player height across elevations (gallery -> floor or floor -> gallery)
      const dy = playerHeadPos.y - (e.pos.y + 1.44);
      const pitch = Math.atan2(-dy, Math.max(0.5, distPlayer));
      e.rightArmPivot.rotation.x = THREE.MathUtils.clamp(pitch, -0.85, 0.85);

      // Telegraph & Firing state machine
      if (e.burstRemaining > 0) {
        e.burstGapTimer -= gameDt;
        if (e.burstGapTimer <= 0) {
          this._fireEnemyWeapon(e, playerHeadPos);
          e.burstRemaining--;
          e.burstGapTimer = 0.2;
        }
      } else if (e.telegraphTimer > 0) {
        e.telegraphTimer -= gameDt;
        const flash = 0.5 + 0.5 * Math.sin(e.telegraphTimer * 40);
        e.telegraph.material.opacity = 0.9;
        e.telegraph.scale.setScalar(0.8 + flash * 0.65);

        if (e.telegraphTimer <= 0) {
          e.telegraph.material.opacity = 0;
          if (hasLOS) {
            this._fireEnemyWeapon(e, playerHeadPos);
            if (e.archetype === 'burst') {
              e.burstRemaining = 1;
              e.burstGapTimer = 0.22;
            }
          }
          e.fireCooldown = e.archetype === 'shotgun' ? 2.4 : 1.7 + Math.random() * 0.9;
        }
      } else {
        e.telegraph.material.opacity = 0;
        e.fireCooldown -= gameDt;
        if (e.fireCooldown <= 0 && hasLOS && distPlayer < 22) {
          e.telegraphTimer = 0.44; // Clear visual warning before shot
        }
      }
    }

    // 2. Update Enemy Projectiles & check hit on player
    let playerHit = false;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= gameDt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const step = p.vel.clone().multiplyScalar(gameDt);
      const stepLen = step.length();
      const nextPos = p.pos.clone().add(step);
      p.traveled += stepLen;

      // Check collision against arena walls & cover
      const wallHit = this.arena.intersectSegment(p.pos, nextPos);
      if (wallHit) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      // Hit check only for real enemy projectiles that traveled >= 0.9m, outside spawn grace period
      if (!isInvulnerable && p.fromEnemy && p.traveled >= 0.9) {
        const hitPlayer = this._segmentHitsPlayer(p.pos, nextPos, playerHeadPos, playerFeetY);
        if (hitPlayer) {
          playerHit = true;
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      p.pos.copy(nextPos);
      p.mesh.position.copy(p.pos);
    }

    // 3. Update Shatter Debris Shards (all time-scaled!)
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= gameDt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.shards.splice(i, 1);
        continue;
      }

      s.vel.y -= 11.5 * gameDt;
      s.mesh.position.addScaledVector(s.vel, gameDt);
      s.mesh.rotation.x += s.angVel.x * gameDt;
      s.mesh.rotation.y += s.angVel.y * gameDt;
      s.mesh.rotation.z += s.angVel.z * gameDt;

      // Multi-level floor / gallery deck bounce
      const shardFloorY = this.arena.getGroundHeightAt(
        s.mesh.position.x,
        s.mesh.position.z,
        s.mesh.position.y
      );
      if (s.mesh.position.y < shardFloorY + 0.08) {
        s.mesh.position.y = shardFloorY + 0.08;
        s.vel.y = Math.abs(s.vel.y) * 0.38;
        s.vel.x *= 0.74;
        s.vel.z *= 0.74;
        s.angVel.multiplyScalar(0.75);
      }

      // Shrink gracefully near end of life
      if (s.life < 0.8) {
        s.mesh.scale.multiplyScalar(Math.max(0.01, 1 - gameDt * 1.4));
      }
    }

    return playerHit;
  }

  _segmentHitsPlayer(p0, p1, playerHeadPos, playerFeetY = 0) {
    // Player body column adapts to BOTH floor elevation (stairs/gallery) AND crouch height!
    // When crouched (eye = floor + 0.85m), top hitbox is floor + 0.97m -> safely behind 1.08–1.12m cover!
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const lenSqXZ = dx * dx + dz * dz;

    let t = 0;
    if (lenSqXZ > 1e-8) {
      t = ((playerHeadPos.x - p0.x) * dx + (playerHeadPos.z - p0.z) * dz) / lenSqXZ;
      t = Math.max(0, Math.min(1, t));
    }

    const cx = p0.x + dx * t;
    const cy = p0.y + (p1.y - p0.y) * t;
    const cz = p0.z + dz * t;

    const distXZ = Math.hypot(cx - playerHeadPos.x, cz - playerHeadPos.z);
    const minHitY = playerFeetY + 0.16;
    const maxHitY = playerHeadPos.y + 0.12;
    return distXZ < 0.34 && cy > minHitY && cy < maxHitY;
  }
}
