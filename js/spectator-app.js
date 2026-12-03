import * as THREE from 'three';
import { Arena } from './arena.js';
import { WeaponSystem } from './weapons.js';
import { SpectatorClient, normalizeRoomCode } from './spectator-net.js';

const CAMERA_POS_LERP = 0.32;
const CAMERA_ROT_SLERP = 0.20; // Ruhige TV-Glättung für schnelle VR-Kopfbewegungen
const CTRL_POS_LERP = 0.35;
const CTRL_ROT_SLERP = 0.30;

/**
 * 2D Fullscreen First-Person Perspective (FPV) Spectator App (`?spectator=1`).
 * Connects via PeerJS WebRTC DataChannel to the VR Host and renders the exact same
 * Three.js SUPERHOT arena, weapons, laser pointer, enemies, projectiles, shatter shards,
 * and synchronized HUD banners in crisp 2D fullscreen (`fov = 75°`).
 */
export class SpectatorApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');

    // Hide host menu/crosshair, show spectator UI
    document.getElementById('overlay')?.classList.add('hidden');
    document.getElementById('crosshair')?.classList.add('hidden');

    this.elSpecOverlay = document.getElementById('spectator-overlay');
    this.elCodeInput = document.getElementById('spec-code-input');
    this.btnConnect = document.getElementById('btn-spec-connect');
    this.btnFullscreenOverlay = document.getElementById('btn-spec-fullscreen-overlay');
    this.elSpecStatus = document.getElementById('spec-status');

    // Shared 2D HUD elements (1:1 identical SUPERHOT look on TV!)
    this.elHud = document.getElementById('hud');
    this.elHitFlash = document.getElementById('hit-flash');
    this.elWave = document.getElementById('hud-wave');
    this.elEnemies = document.getElementById('hud-enemies');
    this.elTimeBar = document.getElementById('hud-time-bar');
    this.elTimeVal = document.getElementById('hud-time-val');
    this.elScore = document.getElementById('hud-score');
    this.elWeaponState = document.getElementById('hud-weapon-state');
    this.elBleBadge = document.getElementById('hud-ble-badge');
    this.elBanner = document.getElementById('center-banner');
    this.elBannerTitle = document.getElementById('banner-title');
    this.elBannerSub = document.getElementById('banner-sub');
    this.weaponSlots = Array.from(document.querySelectorAll('.weapon-slot'));

    // Replace host buttons in HUD bar with Spectator TV buttons
    document.getElementById('btn-hud-ble')?.classList.add('hidden');
    document.getElementById('btn-hud-vr')?.classList.add('hidden');
    document.getElementById('btn-hud-menu')?.classList.add('hidden');
    this.btnHudFs = document.getElementById('btn-hud-spec-fs');
    this.btnHudDisc = document.getElementById('btn-hud-spec-disconnect');
    this.btnHudFs?.classList.remove('hidden');
    this.btnHudDisc?.classList.remove('hidden');

    this.elSpecOverlay?.classList.remove('hidden');

    // Three.js 2D Fullscreen Renderer (NO WebXR split-screen!)
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3f5f8);
    this.scene.fog = new THREE.Fog(0xf3f5f8, 18, 42);
    this._setupLighting();

    // Standard 2D FPV Camera (FOV 75°)
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 85);
    this.camera.position.set(0, 1.65, 8.2);
    this.scene.add(this.camera);

    // Arena (dynamically switches Wave 1 / 2 / 3 / 4+ layouts in sync with Host!)
    this.arena = new Arena(this.scene);
    this.loadedWave = 1;

    // Controller Hand + 3D Weapon Models + Laser Pointer (in world space)
    this.controllerGroup = new THREE.Group();
    this.controllerGroup.position.set(0.24, 1.32, 7.85);
    this.scene.add(this.controllerGroup);

    const silentSound = {
      playWeaponSwitch() {},
      playPistol() {},
      playShotgun() {},
      playKatanaSlash() {},
      playBulletSlice() {},
      playCrystalThrow() {},
      playCrystalReturn() {},
    };
    this.weapons = new WeaponSystem(this.scene, this.controllerGroup, this.arena, silentSound);
    this.weapons.vrHudPanel.visible = false;

    // Mirrored enemy visuals, projectile pools, and shatter shards
    this._initVisualAssets();
    this.enemyMap = new Map(); // id -> visual entry
    this.enemyBulletPool = [];
    this.playerBulletPool = [];
    this.shards = [];

    // Network & Interpolation State
    this.client = new SpectatorClient();
    this.latestSnapshot = null;
    this.lastSnapTimeMs = 0;
    this.hasInitializedPose = false;
    this.rxPackets = 0;
    this.rxRateHz = 0;
    this._rxWindowStart = performance.now();
    this._rxWindowCount = 0;

    this._targetCamPos = new THREE.Vector3(0, 1.65, 8.2);
    this._targetCamQuat = new THREE.Quaternion();
    this._targetCtrlPos = new THREE.Vector3(0.24, 1.32, 7.85);
    this._targetCtrlQuat = new THREE.Quaternion();

    this._tmpOrigin = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpEnd = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._lastFrameMs = performance.now();

    this._bindEvents();
    this._checkUrlCode();

    this.renderer.setAnimationLoop((ts) => this._loop(ts));
  }

  _setupLighting() {
    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd1dc, 1.05);
    hemi.position.set(0, 12, 0);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 0.95);
    dir.position.set(8, 16, 10);
    dir.castShadow = true;
    dir.shadow.mapSize.set(512, 512);
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 42;
    const d = 16;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0005;
    this.scene.add(dir);

    const fill = new THREE.DirectionalLight(0xeef3ff, 0.35);
    fill.position.set(-10, 8, -10);
    this.scene.add(fill);
  }

  _initVisualAssets() {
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
    this.shardGeos = [
      new THREE.TetrahedronGeometry(0.14, 0),
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.TetrahedronGeometry(0.095, 0),
    ];

    this.enemyBulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xff1e32 });
    this.enemyBulletTrailMat = new THREE.MeshBasicMaterial({
      color: 0x990b18,
      transparent: true,
      opacity: 0.58,
    });
    this.playerBulletCoreMat = new THREE.MeshBasicMaterial({ color: 0x111317 });
    this.playerBulletTrailMat = new THREE.MeshBasicMaterial({
      color: 0xe81428,
      transparent: true,
      opacity: 0.72,
    });
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.elCodeInput?.addEventListener('input', () => {
      this.elCodeInput.value = normalizeRoomCode(this.elCodeInput.value);
    });

    this.elCodeInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this._connectWithInput();
      }
    });

    this.btnConnect?.addEventListener('click', () => this._connectWithInput());
    this.btnFullscreenOverlay?.addEventListener('click', () => this._toggleFullscreen());
    this.btnHudFs?.addEventListener('click', () => this._toggleFullscreen());
    this.btnHudDisc?.addEventListener('click', () => {
      this.client.disconnect();
      this.hasInitializedPose = false;
      this.elHud.classList.add('hidden');
      this.elSpecOverlay.classList.remove('hidden');
      this._setStatus('disconnected', 'Getrennt – Raumcode eingeben zum erneuten Verbinden.');
    });

    this.client.onStatusChange = (status, text) => {
      this._setStatus(status, text);
      if (status === 'connected') {
        this.hasInitializedPose = false;
        this.elSpecOverlay.classList.add('hidden');
        this.elHud.classList.remove('hidden');
      } else if (status === 'disconnected' || status === 'error') {
        this.elHud.classList.add('hidden');
        this.elSpecOverlay.classList.remove('hidden');
      }
    };

    this.client.onSnapshot = (snap) => {
      this._onSnapshot(snap);
    };
  }

  _checkUrlCode() {
    const params = new URLSearchParams(window.location.search);
    const code = normalizeRoomCode(params.get('code') || '');
    if (code && this.elCodeInput) {
      this.elCodeInput.value = code;
      if (code.length === 4) {
        this._connectWithInput();
      }
    }
  }

  _connectWithInput() {
    const code = normalizeRoomCode(this.elCodeInput?.value || '');
    if (this.elCodeInput) this.elCodeInput.value = code;
    this.client.connect(code);
  }

  _toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  _setStatus(status, text) {
    if (!this.elSpecStatus) return;
    this.elSpecStatus.textContent = text;
    this.elSpecStatus.classList.remove('connected', 'reconnecting', 'error');
    if (status === 'connected') this.elSpecStatus.classList.add('connected');
    else if (status === 'connecting') this.elSpecStatus.classList.add('reconnecting');
    else if (status === 'error') this.elSpecStatus.classList.add('error');
  }

  _onSnapshot(snap) {
    const now = performance.now();
    this.rxPackets++;
    this._rxWindowCount++;
    if (now - this._rxWindowStart >= 1000) {
      this.rxRateHz = Math.round((this._rxWindowCount * 1000) / (now - this._rxWindowStart));
      this._rxWindowStart = now;
      this._rxWindowCount = 0;
    }

    const prevWave = this.latestSnapshot ? this.latestSnapshot.w : snap.w;
    this.latestSnapshot = snap;
    this.lastSnapTimeMs = now;

    // 1. Switch multi-level arena whenever wave changes
    if (typeof snap.w === 'number' && snap.w !== this.loadedWave) {
      this.loadedWave = snap.w;
      this.arena.loadWaveLayout(snap.w);
      this._clearEnemies();
      this._clearShards();
    }

    // 2. Update target FPV camera & controller poses
    if (Array.isArray(snap.p) && snap.p.length === 3) {
      this._targetCamPos.set(snap.p[0], snap.p[1], snap.p[2]);
    }
    if (Array.isArray(snap.q) && snap.q.length === 4) {
      this._targetCamQuat.set(snap.q[0], snap.q[1], snap.q[2], snap.q[3]).normalize();
    }
    if (Array.isArray(snap.c) && snap.c.length === 3) {
      this._targetCtrlPos.set(snap.c[0], snap.c[1], snap.c[2]);
    }
    if (Array.isArray(snap.cq) && snap.cq.length === 4) {
      this._targetCtrlQuat.set(snap.cq[0], snap.cq[1], snap.cq[2], snap.cq[3]).normalize();
    }

    // Snap immediately on first frame or large teleport (e.g. wave restart)
    if (!this.hasInitializedPose || this.camera.position.distanceTo(this._targetCamPos) > 3.2) {
      this.camera.position.copy(this._targetCamPos);
      this.camera.quaternion.copy(this._targetCamQuat);
      this.controllerGroup.position.copy(this._targetCtrlPos);
      this.controllerGroup.quaternion.copy(this._targetCtrlQuat);
      this.hasInitializedPose = true;
    }

    // 3. Mirror active weapon model & throwing crystal
    if (typeof snap.wp === 'number' && snap.wp !== this.weapons.activeIndex) {
      this.weapons.selectWeapon(snap.wp, true);
    }

    const heldCrystal = this.weapons.models[3]?.userData.heldCrystal;
    if (Array.isArray(snap.cr) && snap.cr.length >= 3) {
      this.weapons.crystal.mesh.visible = true;
      this.weapons.crystal.mesh.position.set(snap.cr[0], snap.cr[1], snap.cr[2]);
      if (heldCrystal) heldCrystal.visible = false;
    } else {
      this.weapons.crystal.mesh.visible = false;
      this.weapons.crystal.trailLine.visible = false;
      if (heldCrystal) heldCrystal.visible = true;
    }

    // 4. Mirror articulated enemies & trigger local shatter bursts when an enemy disappears mid-wave!
    const incomingIds = new Set();
    const sameWavePlaying = prevWave === snap.w && snap.st !== 'hit_restart';

    if (Array.isArray(snap.e)) {
      for (const item of snap.e) {
        const [id, x, y, z, yaw, walkPhase, armPitch, teleAlpha, archChar] = item;
        incomingIds.add(id);

        let entry = this.enemyMap.get(id);
        if (!entry) {
          entry = this._createMirroredEnemy(x, y, z, archChar);
          this.enemyMap.set(id, entry);
        }
        entry.targetPos.set(x, y, z);
        entry.targetYaw = yaw;
        entry.walkPhase = walkPhase;
        entry.armPitch = armPitch;
        entry.teleAlpha = teleAlpha;
      }
    }

    for (const [id, entry] of this.enemyMap.entries()) {
      if (!incomingIds.has(id)) {
        if (sameWavePlaying) {
          this._spawnShatterBurst(entry.root.position);
        }
        this.scene.remove(entry.root);
        this.enemyMap.delete(id);
      }
    }

    // 5. Mirror HUD elements 1:1 (WELLE, ZEITFLUSS, GEGNER, Waffenleiste, Banner, Hit-Flash)
    this._syncHudFromSnapshot(snap);
  }

  _syncHudFromSnapshot(snap) {
    const wave = snap.w ?? 1;
    const ts = typeof snap.ts === 'number' ? snap.ts : 0.02;
    const enemyCount = Array.isArray(snap.e) ? snap.e.length : 0;
    const score = snap.sc ?? 0;
    const wp = snap.wp ?? 0;

    this.elWave.textContent = String(wave);
    this.elEnemies.textContent = String(enemyCount);
    this.elTimeBar.style.width = `${Math.round(ts * 100)}%`;
    this.elTimeVal.textContent = `${ts.toFixed(2)}x`;
    this.elScore.textContent = `TREFFER: ${score}`;
    this.elWeaponState.textContent = snap.ws || 'BEREIT';

    this.weaponSlots.forEach((slot, idx) => {
      slot.classList.toggle('active', idx === wp);
    });

    this.elBleBadge.textContent = `LIVE FPV · RAUM ${this.client.roomCode} (${this.rxRateHz} Hz)`;
    this.elBleBadge.classList.add('connected');

    // Hit flash
    this.elHitFlash.style.opacity = String(snap.hf || 0);

    // Center Banner ("GETROFFEN", "SUPERHOT", "WELLE X", "KALIBRIERT")
    if (Array.isArray(snap.bn) && snap.bn[0]) {
      this.elBannerTitle.textContent = snap.bn[0];
      this.elBannerSub.textContent = snap.bn[1] || '';
      this.elBanner.classList.remove('hidden');
    } else {
      this.elBanner.classList.add('hidden');
    }
  }

  _createMirroredEnemy(x, y, z, archChar) {
    const root = new THREE.Group();
    root.position.set(x, y, z);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.24), this.enemyAccentMat);
    pelvis.position.set(0, 0.9, 0);
    pelvis.castShadow = true;
    root.add(pelvis);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.56, 6), this.enemyBodyMat);
    torso.position.set(0, 1.24, 0);
    torso.scale.set(1.1, 1, 0.78);
    torso.castShadow = true;
    root.add(torso);

    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.175, 0), this.enemyBodyMat);
    head.position.set(0, 1.68, 0);
    head.scale.set(0.92, 1.12, 0.98);
    head.castShadow = true;
    root.add(head);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.12, 0.84, 0);
    const lu = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 5), this.enemyBodyMat);
    lu.position.y = -0.22;
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.42, 5), this.enemyAccentMat);
    ll.position.y = -0.63;
    leftLegPivot.add(lu, ll);
    root.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.12, 0.84, 0);
    const ru = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 5), this.enemyBodyMat);
    ru.position.y = -0.22;
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.42, 5), this.enemyAccentMat);
    rl.position.y = -0.63;
    rightLegPivot.add(ru, rl);
    root.add(rightLegPivot);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.3, 1.44, 0);
    const la = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.58, 5), this.enemyBodyMat);
    la.position.y = -0.26;
    leftArmPivot.add(la);
    root.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.3, 1.44, 0);
    const ra = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.56, 5), this.enemyBodyMat);
    ra.rotation.x = Math.PI / 2;
    ra.position.set(0, -0.02, 0.25);
    rightArmPivot.add(ra);

    const gunLen = archChar === 's' ? 0.42 : archChar === 'b' ? 0.36 : 0.24;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, gunLen), this.enemyGunMat);
    gun.position.set(0, 0.01, 0.56 + gunLen * 0.25);
    rightArmPivot.add(gun);

    const telegraph = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
    );
    telegraph.position.set(0, 0.01, 0.62 + gunLen * 0.55);
    rightArmPivot.add(telegraph);

    root.add(rightArmPivot);
    this.scene.add(root);

    return {
      root,
      torso,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      telegraph,
      targetPos: new THREE.Vector3(x, y, z),
      targetYaw: 0,
      walkPhase: 0,
      armPitch: 0,
      teleAlpha: 0,
    };
  }

  _spawnShatterBurst(basePos) {
    const count = 20;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.shardGeos[i % this.shardGeos.length], this.shardMat);
      const h = basePos.y + 0.22 + (i / count) * 1.55;
      const sx = (Math.random() - 0.5) * 0.48;
      const sz = (Math.random() - 0.5) * 0.48;
      mesh.position.set(basePos.x + sx, h, basePos.z + sz);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      mesh.scale.setScalar(0.75 + Math.random() * 0.85);
      this.scene.add(mesh);

      const vel = new THREE.Vector3(sx, Math.random() * 0.8 + 0.2, sz)
        .normalize()
        .multiplyScalar(2.6 + Math.random() * 3.8);

      this.shards.push({
        mesh,
        vel,
        angVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 3.2 + Math.random() * 1.0,
      });
    }
  }

  _ensureBulletMesh(pool, index, isEnemy) {
    while (pool.length <= index) {
      const group = new THREE.Group();
      if (isEnemy) {
        group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), this.enemyBulletCoreMat));
        const trailGeo = new THREE.CylinderGeometry(0.036, 0.01, 1.25, 6);
        trailGeo.rotateX(Math.PI / 2);
        trailGeo.translate(0, 0, -0.625);
        group.add(new THREE.Mesh(trailGeo, this.enemyBulletTrailMat));
      } else {
        group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), this.playerBulletCoreMat));
        const trailGeo = new THREE.CylinderGeometry(0.02, 0.006, 0.7, 5);
        trailGeo.rotateX(Math.PI / 2);
        trailGeo.translate(0, 0, -0.35);
        group.add(new THREE.Mesh(trailGeo, this.playerBulletTrailMat));
      }
      group.visible = false;
      this.scene.add(group);
      pool.push(group);
    }
    return pool[index];
  }

  _clearEnemies() {
    for (const entry of this.enemyMap.values()) {
      this.scene.remove(entry.root);
    }
    this.enemyMap.clear();
  }

  _clearShards() {
    for (const s of this.shards) {
      this.scene.remove(s.mesh);
    }
    this.shards.length = 0;
  }

  _updateLaserVisual(showLaser) {
    this.weapons.laserBeam.visible = showLaser;
    if (!showLaser) {
      this.weapons.laserDot.visible = false;
      return;
    }

    this.weapons.laserBeam.getWorldPosition(this._tmpOrigin);
    this.controllerGroup.getWorldQuaternion(this._tmpQuat);
    this._tmpDir.set(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();

    const maxLen = this.weapons.activeIndex === 1 ? 11.5 : 28;
    this._tmpEnd.copy(this._tmpOrigin).addScaledVector(this._tmpDir, maxLen);

    const wallHit = this.arena.intersectSegment(this._tmpOrigin, this._tmpEnd);
    let bestDist = wallHit ? wallHit.t * maxLen : maxLen;
    let hitPoint = wallHit ? wallHit.point : null;

    // Also test against mirrored enemies for glowing target dot
    for (const entry of this.enemyMap.values()) {
      const pos = entry.root.position;
      const ox = this._tmpOrigin.x - pos.x;
      const oz = this._tmpOrigin.z - pos.z;
      const a = this._tmpDir.x * this._tmpDir.x + this._tmpDir.z * this._tmpDir.z;
      if (a < 1e-6) continue;
      const b = 2 * (ox * this._tmpDir.x + oz * this._tmpDir.z);
      const c = ox * ox + oz * oz - 0.34 * 0.34;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      let t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t < 0) t = (-b + Math.sqrt(disc)) / (2 * a);
      if (t > 0 && t < bestDist) {
        const hitY = this._tmpOrigin.y + this._tmpDir.y * t;
        if (hitY >= pos.y + 0.05 && hitY <= pos.y + 1.85) {
          bestDist = t;
          hitPoint = this._tmpOrigin.clone().addScaledVector(this._tmpDir, t);
        }
      }
    }

    this.weapons.laserBeam.scale.set(1, 1, Math.max(0.05, bestDist));
    if (hitPoint) {
      this.weapons.laserDot.visible = true;
      this.weapons.laserDot.position.copy(hitPoint);
    } else {
      this.weapons.laserDot.visible = false;
    }
  }

  _loop(nowMs) {
    const realDt = Math.min(0.05, Math.max(0.001, (nowMs - this._lastFrameMs) / 1000));
    this._lastFrameMs = nowMs;

    const snap = this.latestSnapshot;

    if (snap && this.hasInitializedPose) {
      // 1. Smooth FPV Camera (lerp position, gentle slerp 0.20 on head rotation for smooth TV viewing!)
      this.camera.position.lerp(this._targetCamPos, CAMERA_POS_LERP);
      this.camera.quaternion.slerp(this._targetCamQuat, CAMERA_ROT_SLERP);

      // 2. Smooth 3D Controller Hand + Weapon Pose
      this.controllerGroup.position.lerp(this._targetCtrlPos, CTRL_POS_LERP);
      this.controllerGroup.quaternion.slerp(this._targetCtrlQuat, CTRL_ROT_SLERP);
      this.controllerGroup.updateMatrixWorld(true);

      // Weapon recoil & Katana slash animation mirror
      const rc = typeof snap.rc === 'number' ? snap.rc : 0;
      this.weapons.weaponMount.position.set(0, 0, rc);
      this.weapons.weaponMount.rotation.set(rc * 2.4, 0, 0);

      const katana = this.weapons.models[2];
      const slashArc = katana?.userData.slashArc;
      const sl = typeof snap.sl === 'number' ? snap.sl : 0;
      if (sl > 0 && katana) {
        const p = 1 - sl;
        katana.rotation.set(-0.35 + Math.sin(p * Math.PI) * 0.45, (p - 0.5) * 2.1, -0.75);
        if (slashArc) {
          slashArc.material.opacity = Math.sin(p * Math.PI) * 0.65;
        }
      } else if (katana) {
        katana.rotation.set(0.12, 0, -0.12);
        if (slashArc) slashArc.material.opacity = 0;
      }

      // Idle spin for held or flying crystal
      const heldCrystal = this.weapons.models[3]?.userData.heldCrystal;
      if (heldCrystal && heldCrystal.visible) {
        heldCrystal.rotation.y += realDt * 2.2;
      }
      if (this.weapons.crystal.mesh.visible) {
        this.weapons.crystal.mesh.rotation.y += realDt * 12;
        this.weapons.crystal.mesh.rotation.x += realDt * 6;
      }

      // Update live 3D laser pointer ray
      this._updateLaserVisual(Boolean(snap.ls));

      // 3. Smoothly interpolate mirrored enemies
      const enemyLerp = Math.min(1, realDt * 18);
      for (const entry of this.enemyMap.values()) {
        entry.root.position.lerp(entry.targetPos, enemyLerp);
        let diff = entry.targetYaw - entry.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        entry.root.rotation.y += diff * enemyLerp;

        const swing = Math.sin(entry.walkPhase) * 0.55;
        entry.leftLegPivot.rotation.x = swing;
        entry.rightLegPivot.rotation.x = -swing;
        entry.leftArmPivot.rotation.x = -swing * 0.65;
        entry.rightArmPivot.rotation.x = entry.armPitch;
        entry.telegraph.material.opacity = entry.teleAlpha;
      }

      // 4. Render enemy & player projectiles (with smooth micro-extrapolation at current timeScale)
      const extrapDt = Math.min(0.06, Math.max(0, (nowMs - this.lastSnapTimeMs) / 1000)) * (snap.ts ?? 0.02);

      const epList = Array.isArray(snap.ep) ? snap.ep : [];
      for (let i = 0; i < epList.length; i++) {
        const [x, y, z, vx, vy, vz] = epList[i];
        const m = this._ensureBulletMesh(this.enemyBulletPool, i, true);
        m.visible = true;
        m.position.set(x + vx * extrapDt, y + vy * extrapDt, z + vz * extrapDt);
        m.lookAt(m.position.x + vx, m.position.y + vy, m.position.z + vz);
      }
      for (let i = epList.length; i < this.enemyBulletPool.length; i++) {
        this.enemyBulletPool[i].visible = false;
      }

      const ppList = Array.isArray(snap.pp) ? snap.pp : [];
      for (let i = 0; i < ppList.length; i++) {
        const [x, y, z, vx, vy, vz] = ppList[i];
        const m = this._ensureBulletMesh(this.playerBulletPool, i, false);
        m.visible = true;
        m.position.set(x + vx * extrapDt, y + vy * extrapDt, z + vz * extrapDt);
        m.lookAt(m.position.x + vx, m.position.y + vy, m.position.z + vz);
      }
      for (let i = ppList.length; i < this.playerBulletPool.length; i++) {
        this.playerBulletPool[i].visible = false;
      }

      // 5. Animate local shatter shards in sync with Host's timeScale!
      const gameDt = realDt * Math.max(0.02, snap.ts ?? 0.02);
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

        const floorY = this.arena.getGroundHeightAt(s.mesh.position.x, s.mesh.position.z, s.mesh.position.y);
        if (s.mesh.position.y < floorY + 0.08) {
          s.mesh.position.y = floorY + 0.08;
          s.vel.y = Math.abs(s.vel.y) * 0.38;
          s.vel.x *= 0.74;
          s.vel.z *= 0.74;
        }
        if (s.life < 0.8) {
          s.mesh.scale.multiplyScalar(Math.max(0.01, 1 - gameDt * 1.4));
        }
      }
    } else {
      // Gentle showcase pan behind Spectator connect screen before connecting
      const t = nowMs * 0.00022;
      this.camera.position.set(Math.sin(t) * 6.5, 2.4, 8.8);
      this.camera.lookAt(0, 1.3, -2.0);
      this.controllerGroup.visible = false;
    }

    if (snap && this.hasInitializedPose) {
      this.controllerGroup.visible = true;
    }

    this.renderer.render(this.scene, this.camera);
  }
}
