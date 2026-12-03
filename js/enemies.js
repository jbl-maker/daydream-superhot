import * as THREE from 'three';
import { createSpecialWeaponModel, ENEMY_WEAPON_DEFS } from './weapons.js';

let nextEnemyId = 1;

/**
 * Builds a sleek, sculpted, athletic faceted low-poly humanoid in the signature
 * crystalline crimson SUPERHOT aesthetic, carrying the exact 3D model of `weaponType`.
 * Shared by both EnemyManager and SpectatorApp.
 */
export function createAthleticEnemyRig(weaponType, bodyMat, accentMat) {
  const root = new THREE.Group();

  // Sculpted angular Pelvis / Hips (V-taper base)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.17, 6), accentMat);
  pelvis.position.set(0, 0.92, 0);
  pelvis.scale.set(1.22, 1.0, 0.82);
  pelvis.castShadow = true;
  root.add(pelvis);

  // Slim sculpted Abdomen / Waist
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.14, 0.22, 6), accentMat);
  waist.position.set(0, 1.09, 0);
  waist.scale.set(1.06, 1.0, 0.76);
  waist.castShadow = true;
  root.add(waist);

  // Broad athletic V-tapered Chest / Ribcage (Torso)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.165, 0.34, 6), bodyMat);
  torso.position.set(0, 1.35, 0);
  torso.scale.set(1.16, 1.0, 0.76);
  torso.castShadow = true;
  root.add(torso);

  // Subtle faceted collarbone / upper trapezius ridge
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.08, 6), accentMat);
  collar.position.set(0, 1.54, 0);
  collar.scale.set(1.1, 1.0, 0.72);
  root.add(collar);

  // Slender faceted Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.10, 6), accentMat);
  neck.position.set(0, 1.61, 0.01);
  root.add(neck);

  // Sculpted anatomical faceted Head (cranium + tapered jaw)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.73, 0.02);
  const cranium = new THREE.Mesh(new THREE.IcosahedronGeometry(0.135, 0), bodyMat);
  cranium.scale.set(0.88, 1.05, 0.96);
  cranium.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.14, 5), accentMat);
  jaw.rotation.x = Math.PI;
  jaw.position.set(0, -0.095, 0.02);
  jaw.scale.set(0.88, 1.0, 0.85);
  headGroup.add(cranium, jaw);
  root.add(headGroup);

  // Helper to build an athletic sculpted leg (thigh + knee + calf + angled foot)
  const buildLeg = (sideX) => {
    const pivot = new THREE.Group();
    pivot.position.set(sideX, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.064, 0.42, 6), bodyMat);
    thigh.position.set(0, -0.21, 0);
    thigh.scale.set(0.95, 1, 1.06);
    thigh.castShadow = true;

    const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), accentMat);
    knee.position.set(0, -0.43, 0.015);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.044, 0.39, 6), accentMat);
    calf.position.set(0, -0.63, -0.01);
    calf.castShadow = true;

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.065, 0.21), bodyMat);
    foot.position.set(0, -0.83, 0.045);

    pivot.add(thigh, knee, calf, foot);
    return pivot;
  };

  const leftLegPivot = buildLeg(-0.115);
  const rightLegPivot = buildLeg(0.115);
  root.add(leftLegPivot, rightLegPivot);

  // Left Arm (athletic deltoid + tapered upper arm + elbow + forearm + hand)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.295, 1.46, 0);
  const lDeltoid = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), bodyMat);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.28, 6), bodyMat);
  lUpper.position.set(-0.01, -0.16, 0);
  lUpper.castShadow = true;
  const lElbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentMat);
  lElbow.position.set(-0.01, -0.30, 0);
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.27, 6), accentMat);
  lFore.position.set(-0.01, -0.44, 0.035);
  lFore.rotation.x = -0.24;
  lFore.castShadow = true;
  const lHand = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), bodyMat);
  lHand.position.set(-0.01, -0.58, 0.07);
  leftArmPivot.add(lDeltoid, lUpper, lElbow, lFore, lHand);
  root.add(leftArmPivot);

  // Right Arm (aiming arm forward along +Z carrying the actual 3D low-poly weapon!)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.295, 1.46, 0);
  const rDeltoid = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), bodyMat);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.27, 6), bodyMat);
  rUpper.rotation.x = Math.PI / 2;
  rUpper.position.set(0, -0.01, 0.14);
  rUpper.castShadow = true;
  const rElbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentMat);
  rElbow.position.set(0, -0.01, 0.28);
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.26, 6), accentMat);
  rFore.rotation.x = Math.PI / 2;
  rFore.position.set(0, -0.01, 0.42);
  rFore.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), bodyMat);
  rHand.position.set(0, -0.01, 0.55);
  rightArmPivot.add(rDeltoid, rUpper, rElbow, rFore, rHand);

  // Mount real sculpted 3D weapon pointing along enemy +Z (createSpecialWeaponModel points along -Z)
  const weaponMesh = createSpecialWeaponModel(weaponType || 'pistol');
  weaponMesh.rotation.y = Math.PI;
  weaponMesh.position.set(0, 0.02, 0.56);
  rightArmPivot.add(weaponMesh);

  // Telegraph glow placed right at the weapon's real muzzle!
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
  });
  const telegraph = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), telegraphMat);
  if (weaponMesh.userData.muzzle) {
    weaponMesh.userData.muzzle.add(telegraph);
  } else {
    telegraph.position.set(0, 0.02, 0.92);
    rightArmPivot.add(telegraph);
  }

  root.add(rightArmPivot);

  return {
    root,
    head: headGroup,
    torso,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    telegraph,
    weaponMesh,
  };
}

/**
 * Manages sculpted athletic low-poly red enemies, escalating wave weapons,
 * weapon drops on shatter (pickable by crouching!), tactical cover AI,
 * red enemy projectiles, and time-scaled crystalline shatter debris.
 */
export class EnemyManager {
  constructor(scene, arena, sound) {
    this.scene = scene;
    this.arena = arena;
    this.sound = sound;

    this.enemies = [];
    this.projectiles = [];
    this.shards = [];
    this.droppedWeapons = []; // { id, type, mesh, ring, pos, vel, angVel, settled, bobPhase }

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

      // Escalating enemy weapons per wave:
      // Wave 1: normal weapons (pistol, shotgun)
      // Wave 2: introduces special weapons (smg, burst_rifle)
      // Wave 3: introduces heavy_shotgun
      // Wave 4+: introduces piercing railgun
      let weaponType = 'pistol';
      if (waveNumber === 1) {
        weaponType = i === 1 ? 'shotgun' : 'pistol';
      } else if (waveNumber === 2) {
        const w2Roster = ['smg', 'burst_rifle', 'shotgun', 'smg', 'burst_rifle'];
        weaponType = w2Roster[i % w2Roster.length];
      } else if (waveNumber === 3) {
        const w3Roster = ['heavy_shotgun', 'burst_rifle', 'smg', 'heavy_shotgun', 'burst_rifle'];
        weaponType = w3Roster[i % w3Roster.length];
      } else {
        const w4Roster = ['railgun', 'heavy_shotgun', 'burst_rifle', 'smg', 'railgun'];
        weaponType = w4Roster[i % w4Roster.length];
      }

      this._createEnemy(spawnPos, weaponType, waveNumber);
    }
  }

  _createEnemy(spawnPos, weaponType, waveNumber) {
    const rig = createAthleticEnemyRig(weaponType, this.enemyBodyMat, this.enemyAccentMat);
    rig.root.position.set(spawnPos.x, spawnPos.y, spawnPos.z);
    this.scene.add(rig.root);

    // Enemy movement speed matches player movement speed (~3.9 - 4.6 m/s at timeScale 1.0)
    const baseSpeed = weaponType === 'smg' || weaponType === 'shotgun' ? 4.35 : 3.95;

    const enemy = {
      id: nextEnemyId++,
      root: rig.root,
      head: rig.head,
      torso: rig.torso,
      leftLegPivot: rig.leftLegPivot,
      rightLegPivot: rig.rightLegPivot,
      leftArmPivot: rig.leftArmPivot,
      rightArmPivot: rig.rightArmPivot,
      telegraph: rig.telegraph,
      archetype: weaponType,
      weaponType,
      pos: rig.root.position,
      vel: new THREE.Vector3(),
      walkPhase: Math.random() * Math.PI * 2,
      speed: baseSpeed + Math.min(0.65, (waveNumber - 1) * 0.15),
      targetNode: null,
      retargetTimer: 0.4 + Math.random() * 1.1,
      fireCooldown: 1.2 + Math.random() * 1.0,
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

    for (const d of this.droppedWeapons) {
      this.scene.remove(d.group);
    }
    this.droppedWeapons.length = 0;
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

    // Drop the enemy's carried 3D weapon onto the floor/gallery so the player can crouch to pick it up!
    if (enemy.weaponType && ENEMY_WEAPON_DEFS[enemy.weaponType]) {
      this._spawnWeaponDrop(enemy.weaponType, enemy.pos, impactVel);
    }

    if (this.onEnemyShattered) {
      this.onEnemyShattered(enemy, isHeadshot);
    }
  }

  _spawnWeaponDrop(weaponType, enemyPos, impactVel) {
    // Keep at most 8 active floor drops for crisp mobile VR performance
    if (this.droppedWeapons.length >= 8) {
      const oldest = this.droppedWeapons.shift();
      this.scene.remove(oldest.group);
    }

    const group = new THREE.Group();
    const weaponMesh = createSpecialWeaponModel(weaponType);
    weaponMesh.scale.setScalar(1.25);
    group.add(weaponMesh);

    // Glowing floor pickup beacon ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe81428,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 18), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.22;
    group.add(ring);

    const startPos = new THREE.Vector3(enemyPos.x, enemyPos.y + 1.32, enemyPos.z);
    group.position.copy(startPos);
    this.scene.add(group);

    const vel = new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.2, (Math.random() - 0.5) * 1.4);
    if (impactVel) {
      vel.addScaledVector(impactVel, 0.16);
    }

    this.droppedWeapons.push({
      id: nextEnemyId++,
      type: weaponType,
      group,
      weaponMesh,
      ring,
      pos: group.position,
      vel,
      settled: false,
      bobPhase: Math.random() * Math.PI * 2,
      floorY: enemyPos.y,
    });
  }

  /**
   * Checks if the player is standing near a dropped weapon and picks it up when crouching!
   * Returns `{ type, name }` when picked up, or `null`.
   */
  tryPickupDroppedWeapon(playerFeetPos, isCrouching) {
    let closestIdx = -1;
    let closestDistSq = Infinity;

    for (let i = 0; i < this.droppedWeapons.length; i++) {
      const d = this.droppedWeapons[i];
      const dy = Math.abs(d.pos.y - (playerFeetPos.y + 0.25));
      if (dy > 1.35) {
        d.ring.material.color.setHex(0xe81428);
        continue;
      }

      const dx = d.pos.x - playerFeetPos.x;
      const dz = d.pos.z - playerFeetPos.z;
      const distSq = dx * dx + dz * dz;

      // Highlight ring white-red when standing close so player sees crouch-pickup cue
      const isNear = distSq <= 2.3 * 2.3;
      d.ring.material.color.setHex(isNear ? 0xffffff : 0xe81428);
      d.ring.material.opacity = isNear ? 0.95 : 0.65;

      if (isCrouching && distSq <= 1.65 * 1.65 && distSq < closestDistSq) {
        closestDistSq = distSq;
        closestIdx = i;
      }
    }

    if (closestIdx !== -1) {
      const picked = this.droppedWeapons.splice(closestIdx, 1)[0];
      this.scene.remove(picked.group);
      const def = ENEMY_WEAPON_DEFS[picked.type];
      return {
        type: picked.type,
        name: def ? def.name : picked.type,
      };
    }

    return null;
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
    if (enemy.weaponType === 'railgun') {
      this.sound.playRailgun?.();
    } else {
      this.sound.playEnemyShot();
    }

    if (enemy.weaponType === 'shotgun' || enemy.weaponType === 'heavy_shotgun') {
      const right = new THREE.Vector3().crossVectors(aimDir, new THREE.Vector3(0, 1, 0)).normalize();
      const spreads = enemy.weaponType === 'heavy_shotgun'
        ? [-0.14, -0.07, 0, 0.07, 0.14]
        : [-0.09, 0, 0.09];
      for (const spread of spreads) {
        const d = aimDir.clone().addScaledVector(right, spread).normalize();
        this._spawnEnemyBullet(muzzlePos, d, enemy.weaponType === 'heavy_shotgun' ? 10.2 : 9.4);
      }
    } else if (enemy.weaponType === 'railgun') {
      aimDir.x += (Math.random() - 0.5) * 0.02;
      aimDir.y += (Math.random() - 0.5) * 0.02;
      aimDir.z += (Math.random() - 0.5) * 0.02;
      aimDir.normalize();
      this._spawnEnemyBullet(muzzlePos, aimDir, 14.5);
    } else {
      // pistol, smg, burst_rifle
      const jitter = enemy.weaponType === 'smg' ? 0.065 : 0.038;
      aimDir.x += (Math.random() - 0.5) * jitter;
      aimDir.y += (Math.random() - 0.5) * jitter * 0.7;
      aimDir.z += (Math.random() - 0.5) * jitter;
      aimDir.normalize();
      this._spawnEnemyBullet(muzzlePos, aimDir, enemy.weaponType === 'burst_rifle' ? 11.4 : 10.4);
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
        e.torso.position.y = 1.35 + Math.abs(Math.sin(e.walkPhase)) * 0.035;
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
            if (e.weaponType === 'burst_rifle') {
              e.burstRemaining = 2;
              e.burstGapTimer = 0.16;
            } else if (e.weaponType === 'smg') {
              e.burstRemaining = 1;
              e.burstGapTimer = 0.13;
            }
          }
          e.fireCooldown =
            e.weaponType === 'shotgun' || e.weaponType === 'heavy_shotgun' || e.weaponType === 'railgun'
              ? 2.2
              : e.weaponType === 'smg'
                ? 1.35 + Math.random() * 0.6
                : 1.6 + Math.random() * 0.8;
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

    // 4. Update Dropped Enemy Weapons (tumble physics on gameDt, gentle hover spin when settled)
    for (let i = 0; i < this.droppedWeapons.length; i++) {
      const d = this.droppedWeapons[i];
      if (!d.settled) {
        d.vel.y -= 11.5 * gameDt;
        d.pos.addScaledVector(d.vel, gameDt);
        this.arena.resolveCircleCollision(d.pos, 0.32, 0.5);
        d.weaponMesh.rotation.y += gameDt * 6.0;
        d.weaponMesh.rotation.x += gameDt * 4.5;

        const floorY = this.arena.getGroundHeightAt(d.pos.x, d.pos.z, d.pos.y);
        if (d.pos.y <= floorY + 0.26) {
          d.pos.y = floorY + 0.26;
          d.floorY = floorY;
          if (Math.abs(d.vel.y) > 1.2) {
            d.vel.y = Math.abs(d.vel.y) * 0.32;
            d.vel.x *= 0.6;
            d.vel.z *= 0.6;
          } else {
            d.settled = true;
            d.vel.set(0, 0, 0);
            d.weaponMesh.rotation.set(0.18, d.weaponMesh.rotation.y, 0);
          }
        }
        d.ring.position.y = d.floorY - d.pos.y + 0.04;
      } else {
        // Hover & rotate gently even in slow-mo so drops are super readable!
        const hoverDt = Math.max(gameDt, 0.006);
        d.bobPhase += hoverDt * 3.0;
        d.weaponMesh.rotation.y += hoverDt * 1.8;
        d.weaponMesh.position.y = Math.sin(d.bobPhase) * 0.05;
        const pulse = 0.94 + Math.sin(d.bobPhase * 1.4) * 0.08;
        d.ring.scale.setScalar(pulse);
        d.ring.position.y = d.floorY - d.pos.y + 0.04;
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
