import * as THREE from 'three';

export const WEAPONS = [
  { id: 0, name: 'PISTOLE', cooldown: 0.24 },
  { id: 1, name: 'SCHROTFLINTE', cooldown: 0.88 },
  { id: 2, name: 'KATANA', cooldown: 0.32 },
  { id: 3, name: 'WURF-KRISTALL', cooldown: 0.25 },
];

/**
 * Escalating enemy & pick-up weapon roster (replaces Slot 4 when picked up by crouching!).
 * Wave 1: pistol, shotgun
 * Wave 2+: smg, burst_rifle
 * Wave 3+: heavy_shotgun
 * Wave 4+: railgun
 */
export const ENEMY_WEAPON_DEFS = {
  pistol: {
    type: 'pistol',
    name: 'TAKTIK-PISTOLE',
    shortName: 'T-PISTOLE',
    ammo: 10,
    cooldown: 0.20,
    mode: 'single',
    speed: 30,
    maxDist: 34,
  },
  shotgun: {
    type: 'shotgun',
    name: 'STREU-FLINTE',
    shortName: 'S-FLINTE',
    ammo: 6,
    cooldown: 0.78,
    mode: 'spread5',
    speed: 26,
    maxDist: 12.5,
  },
  smg: {
    type: 'smg',
    name: 'TAKTIK-MP',
    shortName: 'TAKTIK-MP',
    ammo: 12,
    cooldown: 0.12,
    mode: 'rapid',
    speed: 32,
    maxDist: 30,
  },
  burst_rifle: {
    type: 'burst_rifle',
    name: 'SALVEN-GEWEHR',
    shortName: 'SALVEN-G.',
    ammo: 9,
    cooldown: 0.44,
    mode: 'burst3',
    speed: 34,
    maxDist: 36,
  },
  heavy_shotgun: {
    type: 'heavy_shotgun',
    name: 'PLASMA-FLINTE',
    shortName: 'PLASMA-F.',
    ammo: 8,
    cooldown: 0.70,
    mode: 'spread7',
    speed: 28,
    maxDist: 15.5,
  },
  railgun: {
    type: 'railgun',
    name: 'RAIL-GEWEHR',
    shortName: 'RAILGUN',
    ammo: 6,
    cooldown: 0.58,
    mode: 'railgun',
    speed: 52,
    maxDist: 44,
  },
};

const _sharedWeaponMats = {
  black: new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.36,
    metalness: 0.48,
    flatShading: true,
  }),
  gunmetal: new THREE.MeshStandardMaterial({
    color: 0x2b313d,
    roughness: 0.3,
    metalness: 0.65,
    flatShading: true,
  }),
  redGlow: new THREE.MeshStandardMaterial({
    color: 0xff192c,
    emissive: 0xe81428,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    flatShading: true,
  }),
};

/**
 * Builds an articulated low-poly 3D weapon model pointing along -Z (with `userData.muzzle`).
 * Shared across Player Slot 4 pickups, Enemy hands, Floor drops, and TV Spectator view!
 */
export function createSpecialWeaponModel(type) {
  const { black, gunmetal, redGlow } = _sharedWeaponMats;
  const g = new THREE.Group();
  const muzzle = new THREE.Object3D();

  if (type === 'smg') {
    // Compact Tactical SMG with angled foregrip, extended magazine & crimson upper rail
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.072, 0.32), black);
    body.position.set(0, 0.024, -0.11);
    g.add(body);

    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.16, 6), gunmetal);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.set(0, 0.032, -0.34);
    g.add(shroud);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.054), gunmetal);
    grip.position.set(0, -0.052, 0.01);
    grip.rotation.x = 0.22;
    g.add(grip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.145, 0.042), black);
    mag.position.set(0, -0.068, -0.17);
    mag.rotation.x = -0.18;
    g.add(mag);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.014, 0.28), redGlow);
    rail.position.set(0, 0.064, -0.12);
    g.add(rail);

    muzzle.position.set(0, 0.032, -0.44);
  } else if (type === 'burst_rifle') {
    // Sleek polygonal Burst Assault Rifle with faceted optic & glowing energy chamber
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.082, 0.42), black);
    receiver.position.set(0, 0.022, -0.15);
    g.add(receiver);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.26, 6), gunmetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.034, -0.47);
    g.add(barrel);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.095, 0.17), gunmetal);
    stock.position.set(0, -0.012, 0.13);
    g.add(stock);

    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.042, 0.14), gunmetal);
    optic.position.set(0, 0.082, -0.11);
    g.add(optic);

    const opticLens = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.15), redGlow);
    opticLens.position.set(0, 0.082, -0.11);
    g.add(opticLens);

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.24), redGlow);
    core.position.set(0, 0.024, -0.22);
    g.add(core);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.13, 0.055), black);
    mag.position.set(0, -0.065, -0.20);
    mag.rotation.x = -0.16;
    g.add(mag);

    muzzle.position.set(0, 0.034, -0.62);
  } else if (type === 'heavy_shotgun') {
    // Heavy Twin-Barrel Plasma Shotgun with wide heatsink ribs
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.086, 0.38), black);
    body.position.set(0, 0.02, -0.12);
    g.add(body);

    const barrelL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.36), gunmetal);
    barrelL.position.set(-0.028, 0.048, -0.38);
    g.add(barrelL);

    const barrelR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.034, 0.36), gunmetal);
    barrelR.position.set(0.028, 0.048, -0.38);
    g.add(barrelR);

    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.026, 0.03), redGlow);
      rib.position.set(0, 0.02, -0.24 - i * 0.08);
      g.add(rib);
    }

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.095, 0.16), gunmetal);
    stock.position.set(0, -0.025, 0.12);
    stock.rotation.x = 0.16;
    g.add(stock);

    muzzle.position.set(0, 0.048, -0.58);
  } else if (type === 'railgun') {
    // Futuristic Twin-Rail Piercing Railgun with glowing magnetic core channel
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.094, 0.34), black);
    chassis.position.set(0, 0.02, -0.08);
    g.add(chassis);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.56), gunmetal);
    topRail.position.set(0, 0.062, -0.44);
    g.add(topRail);

    const botRail = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.022, 0.56), gunmetal);
    botRail.position.set(0, -0.004, -0.44);
    g.add(botRail);

    const energyCore = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.58), redGlow);
    energyCore.position.set(0, 0.029, -0.42);
    g.add(energyCore);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.09, 0.18), gunmetal);
    stock.position.set(0, -0.015, 0.15);
    g.add(stock);

    muzzle.position.set(0, 0.029, -0.74);
  } else if (type === 'shotgun') {
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.078, 0.34), black);
    sBody.position.set(0, 0.018, -0.1);
    g.add(sBody);
    const sBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.034, 0.34), gunmetal);
    sBarrel.position.set(0, 0.046, -0.34);
    g.add(sBarrel);
    const sPump = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.14), redGlow);
    sPump.position.set(0, 0.005, -0.28);
    g.add(sPump);
    muzzle.position.set(0, 0.044, -0.53);
  } else {
    // Tactical pistol
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.26), black);
    pSlide.position.set(0, 0.025, -0.08);
    g.add(pSlide);
    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.062), gunmetal);
    pGrip.position.set(0, -0.05, 0.015);
    pGrip.rotation.x = 0.24;
    g.add(pGrip);
    const pAccent = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.19), redGlow);
    pAccent.position.set(0, 0.042, -0.08);
    g.add(pAccent);
    muzzle.position.set(0, 0.028, -0.23);
  }

  g.add(muzzle);
  g.userData.muzzle = muzzle;
  return g;
}

/**
 * Manages the 3D controller hand, visible laser pointer, diegetic VR HUD,
 * all 4 weapon models, player projectiles, Katana melee + bullet slicing,
 * and the 2-second boomerang Throwing Crystal.
 */
export class WeaponSystem {
  constructor(scene, controllerGroup, arena, sound) {
    this.scene = scene;
    this.controllerGroup = controllerGroup;
    this.arena = arena;
    this.sound = sound;

    this.activeIndex = 0;
    this.cooldownTimer = 0;
    this.recoilOffset = 0;
    this.recoilPitch = 0;

    // Katana slash animation state
    this.katanaSwingTime = 0;
    this.katanaSwingDuration = 0.26;
    this.katanaSwingDir = 1;
    this._katanaAutoCooldown = 0;
    this._katanaHitEnemyIds = new Set();

    // Throwing Crystal state (flies out & returns after 2.0 seconds)
    this.crystal = {
      state: 'ready', // 'ready' | 'flying' | 'embedded' | 'returning'
      mesh: null,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      targetPoint: new THREE.Vector3(),
      elapsedReal: 0,
      returnAfterSec: 2.0,
      trailPoints: [],
      trailLine: null,
    };

    // Player bullets & impact sparks
    this.projectiles = [];
    this.impacts = [];

    // Slot 4 dynamic picked-up enemy weapon (replaces WURF-KRISTALL until ammo runs out!)
    this.slot4Override = null; // { type, def, ammo, maxAmmo, mesh, burstRemaining, burstGapTimer }
    this.onSlot4Change = null;

    // Shared geometries/materials
    this._bulletGeo = new THREE.OctahedronGeometry(0.055, 0);
    this._pelletGeo = new THREE.TetrahedronGeometry(0.045, 0);
    this._bulletMat = new THREE.MeshBasicMaterial({ color: 0x111317 });
    this._bulletTrailMat = new THREE.MeshBasicMaterial({
      color: 0xe81428,
      transparent: true,
      opacity: 0.72,
    });
    this._muzzleLight = new THREE.PointLight(0xff2030, 0, 5);
    this._muzzleLightTimer = 0;

    // Root container for weapon animation offsets
    this.weaponMount = new THREE.Group();
    this.controllerGroup.add(this.weaponMount);
    this.weaponMount.add(this._muzzleLight);
    this._muzzleLight.position.set(0, 0.05, -0.35);

    this.models = [];
    this._buildModels();
    this._buildLaserPointer();
    this._buildWorldCrystal();
    this._buildDiegeticVRHud();
    this.selectWeapon(0, true);

    // Scratch objects
    this._tmpOrigin = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._tmpEnd = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._tmpNext = new THREE.Vector3();
  }

  _buildModels() {
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x14171d,
      roughness: 0.36,
      metalness: 0.45,
      flatShading: true,
    });
    const gunmetalMat = new THREE.MeshStandardMaterial({
      color: 0x2b313d,
      roughness: 0.3,
      metalness: 0.65,
      flatShading: true,
    });
    const redGlowMat = new THREE.MeshStandardMaterial({
      color: 0xff192c,
      emissive: 0xe81428,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      flatShading: true,
    });

    // 0: PISTOLE
    const pistol = new THREE.Group();
    const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.062, 0.26), blackMat);
    pSlide.position.set(0, 0.025, -0.08);
    pistol.add(pSlide);

    const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.13, 0.062), gunmetalMat);
    pGrip.position.set(0, -0.05, 0.015);
    pGrip.rotation.x = 0.24;
    pistol.add(pGrip);

    const pAccent = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.012, 0.19), redGlowMat);
    pAccent.position.set(0, 0.042, -0.08);
    pistol.add(pAccent);

    const pMuzzle = new THREE.Object3D();
    pMuzzle.position.set(0, 0.028, -0.23);
    pistol.add(pMuzzle);
    pistol.userData.muzzle = pMuzzle;

    // 1: SCHROTFLINTE
    const shotgun = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.078, 0.34), blackMat);
    sBody.position.set(0, 0.018, -0.1);
    shotgun.add(sBody);

    const sBarrelTop = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.032, 0.34), gunmetalMat);
    sBarrelTop.position.set(0, 0.046, -0.34);
    shotgun.add(sBarrelTop);

    const sBarrelBot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.028, 0.28), blackMat);
    sBarrelBot.position.set(0, 0.012, -0.31);
    shotgun.add(sBarrelBot);

    const sPump = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.14), redGlowMat);
    sPump.position.set(0, 0.005, -0.28);
    shotgun.add(sPump);
    shotgun.userData.pump = sPump;

    const sStock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.16), gunmetalMat);
    sStock.position.set(0, -0.03, 0.1);
    sStock.rotation.x = 0.18;
    shotgun.add(sStock);

    const sMuzzle = new THREE.Object3D();
    sMuzzle.position.set(0, 0.044, -0.53);
    shotgun.add(sMuzzle);
    shotgun.userData.muzzle = sMuzzle;

    // 2: KATANA (Rote Energieklinge)
    const katana = new THREE.Group();
    const kHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 0.24, 6), blackMat);
    kHilt.rotation.x = Math.PI / 2;
    kHilt.position.set(0, -0.01, 0.06);
    katana.add(kHilt);

    const kGuard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.018), gunmetalMat);
    kGuard.position.set(0, 0.005, -0.06);
    katana.add(kGuard);

    // Faceted glowing crimson energy blade
    const bladeShape = new THREE.BoxGeometry(0.016, 0.048, 0.96);
    const kBlade = new THREE.Mesh(bladeShape, redGlowMat);
    kBlade.position.set(0, 0.018, -0.55);
    katana.add(kBlade);

    // Tapered crystal tip
    const kTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.18, 4), redGlowMat);
    kTip.rotation.x = -Math.PI / 2;
    kTip.position.set(0, 0.018, -1.11);
    katana.add(kTip);

    // Slash arc visual effect
    const arcGeo = new THREE.RingGeometry(0.75, 1.35, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
    const arcMat = new THREE.MeshBasicMaterial({
      color: 0xff1e32,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const slashArc = new THREE.Mesh(arcGeo, arcMat);
    slashArc.rotation.x = -Math.PI / 2;
    slashArc.position.set(0, 0.02, -0.1);
    katana.add(slashArc);
    katana.userData.slashArc = slashArc;

    // Slight natural forward-upward katana stance
    katana.rotation.set(0.12, 0, -0.12);

    const kMuzzle = new THREE.Object3D();
    kMuzzle.position.set(0, 0.018, -0.8);
    katana.add(kMuzzle);
    katana.userData.muzzle = kMuzzle;

    // 3: WURF-KRISTALL
    const crystalHolder = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 12), blackMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, -0.01, -0.07);
    crystalHolder.add(ring);

    const emitterCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), redGlowMat);
    emitterCore.position.set(0, -0.01, -0.07);
    crystalHolder.add(emitterCore);

    const heldCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.078, 0),
      new THREE.MeshStandardMaterial({
        color: 0xff1629,
        emissive: 0xc90d20,
        emissiveIntensity: 0.7,
        roughness: 0.12,
        metalness: 0.25,
        flatShading: true,
      })
    );
    heldCrystal.scale.set(0.85, 1.35, 0.85);
    heldCrystal.position.set(0, 0.065, -0.14);
    crystalHolder.add(heldCrystal);
    crystalHolder.userData.heldCrystal = heldCrystal;

    const cMuzzle = new THREE.Object3D();
    cMuzzle.position.set(0, 0.065, -0.2);
    crystalHolder.add(cMuzzle);
    crystalHolder.userData.muzzle = cMuzzle;

    this.models = [pistol, shotgun, katana, crystalHolder];
    for (const m of this.models) {
      m.visible = false;
      this.weaponMount.add(m);
    }
  }

  _buildLaserPointer() {
    // Visible 3D Laser Pointer beam along controller -Z
    const beamGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 1, 6, 1, true);
    beamGeo.translate(0, 0.5, 0);
    beamGeo.rotateX(-Math.PI / 2); // now extends along -Z from 0 to -1

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff192c,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    this.laserBeam = new THREE.Mesh(beamGeo, beamMat);
    this.laserBeam.position.set(0, 0.025, -0.16);
    this.controllerGroup.add(this.laserBeam);

    // Laser hit dot in world space
    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff1a2c })
    );
    this.laserDot.visible = false;
    this.scene.add(this.laserDot);
  }

  _buildWorldCrystal() {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff1629,
      emissive: 0xe81428,
      emissiveIntensity: 1.0,
      roughness: 0.1,
      metalness: 0.3,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.set(0.82, 1.5, 0.82);
    mesh.visible = false;
    this.scene.add(mesh);
    this.crystal.mesh = mesh;

    // Dynamic tether / ribbon trail for thrown crystal
    const trailGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const trailMat = new THREE.LineBasicMaterial({
      color: 0xff2238,
      transparent: true,
      opacity: 0.7,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.visible = false;
    trailLine.frustumCulled = false;
    this.scene.add(trailLine);
    this.crystal.trailLine = trailLine;
  }

  _buildDiegeticVRHud() {
    // Crisp 3D canvas badge on rear of controller for WebXR stereo visibility
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    this._vrHudCanvas = canvas;
    this._vrHudCtx = canvas.getContext('2d');
    this._vrHudTex = new THREE.CanvasTexture(canvas);
    this._vrHudTex.colorSpace = THREE.SRGBColorSpace;

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.17, 0.064),
      new THREE.MeshBasicMaterial({
        map: this._vrHudTex,
        transparent: true,
        opacity: 0.92,
      })
    );
    panel.position.set(0, 0.115, 0.05);
    panel.rotation.x = -0.35;
    this.vrHudPanel = panel;
    this.controllerGroup.add(panel);
    this._lastVrHudText = '';
    this._lastVrHudUpdateMs = 0;
  }

  updateVRHud(wave, enemiesLeft, timeScale, showInVR, bleDebugText = '') {
    this.vrHudPanel.visible = showInVR;
    if (!showInVR) return;

    const wName = WEAPONS[this.activeIndex].name;
    const key = `${wave}|${enemiesLeft}|${wName}|${Math.round(timeScale * 10)}|${this.crystal.state}|${bleDebugText}`;
    if (key === this._lastVrHudText) return;

    // Throttle GPU canvas texture uploads to <= 4 Hz on mobile VR
    const now = performance.now();
    const importantKey = `${wave}|${enemiesLeft}|${wName}|${this.crystal.state}`;
    if (importantKey === this._lastVrImportantKey && now - this._lastVrHudUpdateMs < 250) {
      return;
    }
    this._lastVrImportantKey = importantKey;
    this._lastVrHudUpdateMs = now;
    this._lastVrHudText = key;

    const ctx = this._vrHudCtx;
    ctx.clearRect(0, 0, 256, 96);
    ctx.fillStyle = 'rgba(17, 19, 23, 0.88)';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#e81428';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(wName, 12, 26);

    ctx.fillStyle = '#ff384b';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`W${wave} · ${enemiesLeft} GEGNER`, 12, 46);

    if (bleDebugText) {
      ctx.fillStyle = '#d1d5db';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(bleDebugText.slice(0, 30), 12, 64);
    }

    // TimeScale bar
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(12, 74, 232, 10);
    ctx.fillStyle = '#e81428';
    ctx.fillRect(12, 74, Math.max(8, 232 * timeScale), 10);

    this._vrHudTex.needsUpdate = true;
  }

  selectWeapon(index, silent = false) {
    const count = WEAPONS.length;
    this.activeIndex = ((index % count) + count) % count;

    for (let i = 0; i < this.models.length; i++) {
      const showDefault = i === this.activeIndex && !(i === 3 && this.slot4Override);
      this.models[i].visible = showDefault;
    }
    if (this.slot4Override && this.slot4Override.mesh) {
      this.slot4Override.mesh.visible = this.activeIndex === 3;
    }

    // Laser pointer is always visible for aiming; slightly subtler for Katana
    this.laserBeam.material.opacity = this.activeIndex === 2 ? 0.28 : 0.7;

    if (!silent) {
      this.sound.playWeaponSwitch();
    }
  }

  /**
   * Equips a picked-up enemy weapon into Slot 4 (replacing Wurf-Kristall until ammo is spent).
   */
  equipSlot4Weapon(type) {
    const def = ENEMY_WEAPON_DEFS[type];
    if (!def) return false;

    this._clearSlot4Override(true);

    // Cancel any in-flight crystal cleanly while replaced
    this.crystal.state = 'ready';
    this.crystal.elapsedReal = 0;
    this.crystal.mesh.visible = false;
    this.crystal.trailLine.visible = false;
    const held = this.models[3]?.userData.heldCrystal;
    if (held) held.visible = true;

    const mesh = createSpecialWeaponModel(type);
    mesh.visible = false;
    this.weaponMount.add(mesh);

    this.slot4Override = {
      type,
      def,
      ammo: def.ammo,
      maxAmmo: def.ammo,
      mesh,
      burstRemaining: 0,
      burstGapTimer: 0,
    };

    this.cooldownTimer = 0.08;
    this.selectWeapon(3, true);
    this.sound.playWeaponPickup?.();
    if (this.onSlot4Change) this.onSlot4Change();
    return true;
  }

  _clearSlot4Override(silent = false) {
    if (!this.slot4Override) return;
    if (this.slot4Override.mesh) {
      this.weaponMount.remove(this.slot4Override.mesh);
    }
    this.slot4Override = null;

    if (this.activeIndex === 3) {
      this.models[3].visible = true;
    }
    if (!silent) {
      this.sound.playCrystalReturn?.();
      if (this.onSlot4Change) this.onSlot4Change();
    }
  }

  getSlot4Label() {
    if (this.slot4Override) {
      return `${this.slot4Override.def.shortName} (${this.slot4Override.ammo})`;
    }
    return 'KRISTALL';
  }

  getActiveWeaponName() {
    if (this.activeIndex === 3 && this.slot4Override) {
      return this.slot4Override.def.name;
    }
    return WEAPONS[this.activeIndex].name;
  }

  nextWeapon() {
    this.selectWeapon(this.activeIndex + 1);
  }

  prevWeapon() {
    this.selectWeapon(this.activeIndex - 1);
  }

  getWeaponStatusText() {
    if (this.activeIndex === 3) {
      if (this.slot4Override) {
        return `MUNITION: ${this.slot4Override.ammo}/${this.slot4Override.maxAmmo}`;
      }
      if (this.crystal.state === 'ready') return 'KRISTALL BEREIT';
      if (this.crystal.state === 'returning') return 'KEHRT ZURÜCK…';
      const rem = Math.max(0, this.crystal.returnAfterSec - this.crystal.elapsedReal);
      return `RÜCKKEHR IN ${rem.toFixed(1)}s`;
    }
    if (this.cooldownTimer > 0.04) {
      return 'LÄDT…';
    }
    return 'BEREIT';
  }

  getAimRay(originOut, dirOut) {
    const model =
      this.activeIndex === 3 && this.slot4Override
        ? this.slot4Override.mesh
        : this.models[this.activeIndex];
    const muzzle = model && model.userData.muzzle ? model.userData.muzzle : this.controllerGroup;
    muzzle.getWorldPosition(originOut);
    this.controllerGroup.getWorldQuaternion(this._tmpQuat);
    dirOut.set(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();
  }

  /**
   * Fires the currently selected weapon. Returns true if an action occurred (drives timeScale impulse).
   */
  fire(enemyManager) {
    if (this.cooldownTimer > 0) return false;

    const weapon = WEAPONS[this.activeIndex];

    if (this.activeIndex === 0) {
      // PISTOLE: Fast single shot
      this.cooldownTimer = weapon.cooldown;
      this.recoilOffset = 0.075;
      this.recoilPitch = 0.22;
      this._flashMuzzle();
      this.sound.playPistol();

      this.getAimRay(this._tmpOrigin, this._tmpDir);
      this._spawnPlayerBullet(this._tmpOrigin, this._tmpDir, 28, 32, false);
      return true;
    }

    if (this.activeIndex === 1) {
      // SCHROTFLINTE: 5er-Streuschuss, kurze Reichweite & Cooldown
      this.cooldownTimer = weapon.cooldown;
      this.recoilOffset = 0.14;
      this.recoilPitch = 0.36;
      this._flashMuzzle();
      this.sound.playShotgun();

      this.getAimRay(this._tmpOrigin, this._tmpDir);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this._tmpQuat);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this._tmpQuat);

      // 5-pellet deterministic + tiny organic spread pattern
      const spreadPattern = [
        [0, 0],
        [-0.085, 0.045],
        [0.085, 0.045],
        [-0.065, -0.055],
        [0.065, -0.055],
      ];

      for (const [sx, sy] of spreadPattern) {
        const dir = this._tmpDir
          .clone()
          .addScaledVector(right, sx + (Math.random() - 0.5) * 0.015)
          .addScaledVector(up, sy + (Math.random() - 0.5) * 0.015)
          .normalize();
        this._spawnPlayerBullet(this._tmpOrigin, dir, 25, 11.5, true);
      }
      return true;
    }

    if (this.activeIndex === 2) {
      // KATANA: Rote Energieklinge melee slash
      this.cooldownTimer = weapon.cooldown;
      this._startKatanaSwing();
      return true;
    }

    if (this.activeIndex === 3) {
      // Slot 4 with picked-up enemy special weapon (limited ammo -> reverts to Wurf-Kristall when empty!)
      if (this.slot4Override) {
        return this._fireSlot4Special();
      }

      // WURF-KRISTALL: Flies to aimed target & returns after 2s
      if (this.crystal.state !== 'ready') return false;
      this.cooldownTimer = weapon.cooldown;
      this.recoilOffset = 0.05;
      this.sound.playCrystalThrow();

      this.getAimRay(this._tmpOrigin, this._tmpDir);

      // Find aimed target point (enemy lock-on assist along ray, or obstacle hit)
      const maxRange = 22;
      this._tmpEnd.copy(this._tmpOrigin).addScaledVector(this._tmpDir, maxRange);
      const wallHit = this.arena.intersectSegment(this._tmpOrigin, this._tmpEnd);
      let targetPt = wallHit ? wallHit.point.clone() : this._tmpEnd.clone();

      const enemyAim = enemyManager.findEnemyNearRay(this._tmpOrigin, this._tmpDir, maxRange, 0.9);
      if (enemyAim) {
        const distEnemy = enemyAim.point.distanceTo(this._tmpOrigin);
        const distWall = targetPt.distanceTo(this._tmpOrigin);
        if (distEnemy <= distWall + 0.3) {
          targetPt = enemyAim.point.clone();
        }
      }

      const launchDir = targetPt.clone().sub(this._tmpOrigin).normalize();

      this.crystal.state = 'flying';
      this.crystal.pos.copy(this._tmpOrigin);
      this.crystal.vel.copy(launchDir).multiplyScalar(25);
      this.crystal.targetPoint.copy(targetPt);
      this.crystal.elapsedReal = 0;
      this.crystal.trailPoints = [this._tmpOrigin.clone()];
      this.crystal.mesh.position.copy(this._tmpOrigin);
      this.crystal.mesh.visible = true;
      this.crystal.trailLine.visible = true;

      // Hide held crystal while thrown
      const held = this.models[3].userData.heldCrystal;
      if (held) held.visible = false;
      return true;
    }

    return false;
  }

  _fireSlot4Special() {
    const ov = this.slot4Override;
    if (!ov || ov.ammo <= 0) return false;
    const def = ov.def;

    this.cooldownTimer = def.cooldown;
    this._flashMuzzle();
    this.getAimRay(this._tmpOrigin, this._tmpDir);

    if (def.mode === 'spread5' || def.mode === 'spread7') {
      this.recoilOffset = def.mode === 'spread7' ? 0.16 : 0.14;
      this.recoilPitch = 0.36;
      this.sound.playShotgun();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this._tmpQuat);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this._tmpQuat);
      const pattern =
        def.mode === 'spread7'
          ? [
              [0, 0],
              [-0.07, 0.04],
              [0.07, 0.04],
              [-0.07, -0.04],
              [0.07, -0.04],
              [-0.12, 0],
              [0.12, 0],
            ]
          : [
              [0, 0],
              [-0.085, 0.045],
              [0.085, 0.045],
              [-0.065, -0.055],
              [0.065, -0.055],
            ];
      for (const [sx, sy] of pattern) {
        const dir = this._tmpDir
          .clone()
          .addScaledVector(right, sx + (Math.random() - 0.5) * 0.012)
          .addScaledVector(up, sy + (Math.random() - 0.5) * 0.012)
          .normalize();
        this._spawnPlayerBullet(this._tmpOrigin, dir, def.speed, def.maxDist, true, false);
      }
      ov.ammo--;
    } else if (def.mode === 'burst3') {
      this.recoilOffset = 0.085;
      this.recoilPitch = 0.18;
      this.sound.playPistol();
      this._spawnPlayerBullet(this._tmpOrigin, this._tmpDir, def.speed, def.maxDist, false, false);
      ov.ammo--;
      const extra = Math.min(2, ov.ammo);
      ov.burstRemaining = extra;
      ov.burstGapTimer = 0.075;
    } else if (def.mode === 'railgun') {
      this.recoilOffset = 0.16;
      this.recoilPitch = 0.32;
      this.sound.playRailgun?.();
      this._spawnPlayerBullet(this._tmpOrigin, this._tmpDir, def.speed, def.maxDist, false, true);
      ov.ammo--;
    } else {
      // single or rapid SMG
      this.recoilOffset = def.mode === 'rapid' ? 0.055 : 0.075;
      this.recoilPitch = def.mode === 'rapid' ? 0.14 : 0.22;
      this.sound.playPistol();
      this._spawnPlayerBullet(this._tmpOrigin, this._tmpDir, def.speed, def.maxDist, false, false);
      ov.ammo--;
    }

    if (ov.ammo <= 0 && ov.burstRemaining <= 0) {
      this._clearSlot4Override(false);
    } else if (this.onSlot4Change) {
      this.onSlot4Change();
    }
    return true;
  }

  _startKatanaSwing() {
    this.katanaSwingTime = this.katanaSwingDuration;
    this.katanaSwingDir *= -1;
    this._katanaHitEnemyIds.clear();
    this.sound.playKatanaSlash();
  }

  _flashMuzzle() {
    this._muzzleLight.intensity = 4.0;
    this._muzzleLightTimer = 0.06;
  }

  _spawnPlayerBullet(origin, dir, speed, maxDist, isPellet, piercing = false) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(isPellet ? this._pelletGeo : this._bulletGeo, this._bulletMat);
    if (piercing) core.scale.set(1.2, 1.2, 2.2);
    group.add(core);

    // Sleek crimson velocity wake streak trailing behind the bullet (-Z when +Z faces dir)
    const streakLen = piercing ? 2.4 : isPellet ? 0.45 : 0.75;
    const streakGeo = new THREE.CylinderGeometry(piercing ? 0.032 : 0.02, 0.006, streakLen, 5);
    streakGeo.rotateX(Math.PI / 2);
    streakGeo.translate(0, 0, -streakLen * 0.5);
    const streak = new THREE.Mesh(streakGeo, this._bulletTrailMat);
    group.add(streak);

    group.position.copy(origin);
    group.lookAt(origin.clone().add(dir));
    this.scene.add(group);

    this.projectiles.push({
      mesh: group,
      pos: origin.clone(),
      vel: dir.clone().multiplyScalar(speed),
      traveled: 0,
      maxDist,
      isPellet,
      piercing,
      hitEnemyIds: piercing ? new Set() : null,
    });
  }

  _spawnImpactSpark(point, color = 0xe81428) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.06, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    mesh.position.copy(point);
    this.scene.add(mesh);
    this.impacts.push({ mesh, life: 0.18, maxLife: 0.18 });
  }

  reset() {
    // Clear player bullets
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
    }
    this.projectiles.length = 0;

    // Clear impacts
    for (const imp of this.impacts) {
      this.scene.remove(imp.mesh);
    }
    this.impacts.length = 0;

    // Reset Slot 4 picked-up weapon back to Wurf-Kristall on wave restart
    this._clearSlot4Override(true);

    // Reset throwing crystal to hand
    this.crystal.state = 'ready';
    this.crystal.elapsedReal = 0;
    this.crystal.mesh.visible = false;
    this.crystal.trailLine.visible = false;
    const held = this.models[3].userData.heldCrystal;
    if (held) held.visible = true;

    this.cooldownTimer = 0;
    this.katanaSwingTime = 0;
  }

  update(realDt, gameDt, enemyManager, controllerAngularSpeed, showLaser = true) {
    // Cooldowns progress gently even in slow-mo so responsiveness feels crisp
    const cooldownDt = Math.max(gameDt, realDt * 0.35);
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - cooldownDt);
    }

    // Active 3-round burst follow-up shots for Slot 4 Burst Rifle
    if (this.slot4Override && this.slot4Override.burstRemaining > 0) {
      this.slot4Override.burstGapTimer -= cooldownDt;
      if (this.slot4Override.burstGapTimer <= 0) {
        const ov = this.slot4Override;
        ov.burstRemaining--;
        ov.burstGapTimer = 0.075;
        if (ov.ammo > 0) {
          ov.ammo--;
          this.recoilOffset = 0.075;
          this._flashMuzzle();
          this.sound.playPistol();
          this.getAimRay(this._tmpOrigin, this._tmpDir);
          this._spawnPlayerBullet(this._tmpOrigin, this._tmpDir, ov.def.speed, ov.def.maxDist, false, false);
        }
        if (ov.ammo <= 0 && ov.burstRemaining <= 0) {
          this._clearSlot4Override(false);
        } else if (this.onSlot4Change) {
          this.onSlot4Change();
        }
      }
    }
    if (this._katanaAutoCooldown > 0) {
      this._katanaAutoCooldown = Math.max(0, this._katanaAutoCooldown - realDt);
    }

    // Physical VR swing triggers Katana slash automatically!
    if (
      this.activeIndex === 2 &&
      controllerAngularSpeed > 5.2 &&
      this._katanaAutoCooldown <= 0 &&
      this.katanaSwingTime <= 0
    ) {
      this._katanaAutoCooldown = 0.34;
      this._startKatanaSwing();
    }

    // Muzzle flash fade
    if (this._muzzleLightTimer > 0) {
      this._muzzleLightTimer -= realDt;
      if (this._muzzleLightTimer <= 0) this._muzzleLight.intensity = 0;
    }

    // Recoil recovery
    this.recoilOffset = THREE.MathUtils.lerp(this.recoilOffset, 0, Math.min(1, realDt * 14));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, realDt * 14));
    this.weaponMount.position.set(0, 0, this.recoilOffset);
    this.weaponMount.rotation.set(this.recoilPitch, 0, 0);

    // Idle spin for held crystal
    const heldCrystal = this.models[3].userData.heldCrystal;
    if (heldCrystal && heldCrystal.visible) {
      heldCrystal.rotation.y += realDt * 2.2;
      heldCrystal.position.y = 0.065 + Math.sin(performance.now() * 0.004) * 0.012;
    }

    // Shotgun cooldown pump feedback
    const pump = this.models[1].userData.pump;
    if (pump && this.activeIndex === 1) {
      const cdFrac = this.cooldownTimer / WEAPONS[1].cooldown;
      pump.position.z = -0.28 + Math.sin(cdFrac * Math.PI) * 0.08;
    }

    // Katana slash animation + melee & bullet slicing
    this._updateKatana(realDt, enemyManager);

    // Update visible 3D laser pointer
    this._updateLaserPointer(enemyManager, showLaser);

    // Update player projectiles (governed by gameDt = realDt * timeScale!)
    this._updateProjectiles(gameDt, enemyManager);

    // Update throwing crystal (flies on gameDt/blended dt, returns after 2.0s real time)
    this._updateCrystal(realDt, gameDt, enemyManager);

    // Impact sparks
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      const imp = this.impacts[i];
      imp.life -= realDt;
      if (imp.life <= 0) {
        this.scene.remove(imp.mesh);
        this.impacts.splice(i, 1);
      } else {
        const s = imp.life / imp.maxLife;
        imp.mesh.scale.setScalar(0.5 + (1 - s) * 1.4);
        imp.mesh.material.opacity = s;
      }
    }
  }

  _updateKatana(realDt, enemyManager) {
    const katana = this.models[2];
    const slashArc = katana.userData.slashArc;

    if (this.katanaSwingTime > 0) {
      this.katanaSwingTime = Math.max(0, this.katanaSwingTime - realDt);
      const p = 1 - this.katanaSwingTime / this.katanaSwingDuration; // 0..1

      // Crisp diagonal swing arc
      const swingYaw = (p - 0.5) * 2.2 * this.katanaSwingDir;
      const swingRoll = -0.75 * this.katanaSwingDir + (p - 0.5) * 0.8 * this.katanaSwingDir;
      const swingPitch = -0.35 + Math.sin(p * Math.PI) * 0.45;
      katana.rotation.set(swingPitch, swingYaw, swingRoll);
      katana.position.set(Math.sin(p * Math.PI) * -0.14 * this.katanaSwingDir, 0, -Math.sin(p * Math.PI) * 0.16);

      if (slashArc) {
        slashArc.material.opacity = Math.sin(p * Math.PI) * 0.65;
        slashArc.rotation.z = p * 0.9 * this.katanaSwingDir;
      }

      // Active melee hitbox window
      if (p > 0.1 && p < 0.88) {
        this.getAimRay(this._tmpOrigin, this._tmpDir);

        // 1. Slice enemies within melee reach (2.9m)
        const slicedEnemies = enemyManager.checkKatanaEnemies(
          this._tmpOrigin,
          this._tmpDir,
          2.9,
          this._katanaHitEnemyIds
        );
        for (const e of slicedEnemies) {
          this._katanaHitEnemyIds.add(e.id);
          const impactDir = this._tmpDir.clone().multiplyScalar(8);
          enemyManager.shatterEnemy(e, impactDir, true);
        }

        // 2. Slice incoming enemy projectiles!
        const slicedCount = enemyManager.sliceEnemyProjectiles(this._tmpOrigin, this._tmpDir, 2.75);
        if (slicedCount > 0) {
          this.sound.playBulletSlice();
        }
      }
    } else {
      // Return smoothly to ready stance
      katana.rotation.x = THREE.MathUtils.lerp(katana.rotation.x, 0.12, Math.min(1, realDt * 12));
      katana.rotation.y = THREE.MathUtils.lerp(katana.rotation.y, 0, Math.min(1, realDt * 12));
      katana.rotation.z = THREE.MathUtils.lerp(katana.rotation.z, -0.12, Math.min(1, realDt * 12));
      katana.position.lerp(new THREE.Vector3(0, 0, 0), Math.min(1, realDt * 12));
      if (slashArc) slashArc.material.opacity = 0;

      // Even without clicking, holding the energy blade directly in an enemy bullet's path blocks/slices it!
      if (this.activeIndex === 2) {
        const bladeTip = new THREE.Vector3(0, 0.018, -0.65);
        katana.localToWorld(bladeTip);
        const blocked = enemyManager.sliceEnemyProjectilesAtPoint(bladeTip, 0.58);
        if (blocked > 0) {
          this.sound.playBulletSlice();
        }
      }
    }
  }

  _updateLaserPointer(enemyManager, showLaser) {
    this.laserBeam.visible = showLaser;
    if (!showLaser) {
      this.laserDot.visible = false;
      return;
    }

    this.laserBeam.getWorldPosition(this._tmpOrigin);
    this.controllerGroup.getWorldQuaternion(this._tmpQuat);
    this._tmpDir.set(0, 0, -1).applyQuaternion(this._tmpQuat).normalize();

    const maxLen = this.activeIndex === 1 ? 11.5 : 28;
    this._tmpEnd.copy(this._tmpOrigin).addScaledVector(this._tmpDir, maxLen);

    const wallHit = this.arena.intersectSegment(this._tmpOrigin, this._tmpEnd);
    let bestDist = wallHit ? wallHit.t * maxLen : maxLen;
    let hitPoint = wallHit ? wallHit.point : null;

    const enemyHit = enemyManager.raycastEnemies(this._tmpOrigin, this._tmpDir, bestDist);
    if (enemyHit && enemyHit.dist < bestDist) {
      bestDist = enemyHit.dist;
      hitPoint = enemyHit.point;
    }

    this.laserBeam.scale.set(1, 1, Math.max(0.05, bestDist));
    if (hitPoint) {
      this.laserDot.visible = true;
      this.laserDot.position.copy(hitPoint);
      this.laserDot.scale.setScalar(enemyHit ? 1.35 : 0.85);
    } else {
      this.laserDot.visible = false;
    }
  }

  _updateProjectiles(gameDt, enemyManager) {
    if (gameDt <= 0) return;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const step = p.vel.clone().multiplyScalar(gameDt);
      this._tmpNext.copy(p.pos).add(step);

      // Check enemy hit first
      const enemyHit = enemyManager.segmentHitEnemy(p.pos, this._tmpNext, p.isPellet ? 0.14 : 0.12);
      const wallHit = this.arena.intersectSegment(p.pos, this._tmpNext);

      if (enemyHit && (!wallHit || enemyHit.t <= wallHit.t)) {
        const alreadyHit = p.piercing && p.hitEnemyIds.has(enemyHit.enemy.id);
        if (!alreadyHit) {
          if (p.piercing) p.hitEnemyIds.add(enemyHit.enemy.id);
          enemyManager.shatterEnemy(
            enemyHit.enemy,
            p.vel.clone().normalize().multiplyScalar(p.piercing ? 11.5 : 7.5),
            enemyHit.isHeadshot || p.piercing
          );
          this._spawnImpactSpark(enemyHit.point, 0xff1629);
        }
        if (!p.piercing) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      if (wallHit) {
        this._spawnImpactSpark(wallHit.point, 0x111317);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      p.pos.copy(this._tmpNext);
      p.mesh.position.copy(p.pos);
      p.traveled += step.length();

      if (p.traveled >= p.maxDist) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateCrystal(realDt, gameDt, enemyManager) {
    const c = this.crystal;
    if (c.state === 'ready') return;

    c.elapsedReal += realDt;
    // Spin fiercely
    c.mesh.rotation.y += realDt * 12;
    c.mesh.rotation.x += realDt * 6;

    // Flight moves with minimum responsiveness so the crystal feels magical in slow-mo too
    const moveDt = Math.max(gameDt, realDt * 0.28);

    if (c.state === 'flying') {
      const step = c.vel.clone().multiplyScalar(moveDt);
      this._tmpNext.copy(c.pos).add(step);

      // Pierces enemies along path!
      const hitEnemy = enemyManager.segmentHitEnemy(c.pos, this._tmpNext, 0.28);
      if (hitEnemy) {
        enemyManager.shatterEnemy(hitEnemy.enemy, c.vel.clone().normalize().multiplyScalar(9), true);
        this._spawnImpactSpark(hitEnemy.point, 0xff192c);
      }

      const wallHit = this.arena.intersectSegment(c.pos, this._tmpNext);
      if (wallHit) {
        c.pos.copy(wallHit.point).addScaledVector(wallHit.normal, 0.14);
        c.state = 'embedded';
        this._spawnImpactSpark(wallHit.point, 0xff192c);
      } else {
        c.pos.copy(this._tmpNext);
        if (c.pos.distanceToSquared(c.targetPoint) < 0.35) {
          c.state = 'embedded';
        }
      }

      if (c.elapsedReal >= c.returnAfterSec) {
        c.state = 'returning';
      }
    } else if (c.state === 'embedded') {
      // Hover pulsing until 2.0s return mark
      c.mesh.position.y = c.pos.y + Math.sin(c.elapsedReal * 14) * 0.04;
      if (c.elapsedReal >= c.returnAfterSec) {
        c.state = 'returning';
      }
    }

    if (c.state === 'returning') {
      const handPos = new THREE.Vector3();
      this.models[3].userData.muzzle.getWorldPosition(handPos);

      const toHand = handPos.clone().sub(c.pos);
      const dist = toHand.length();
      const returnSpeed = 28;
      const stepDist = returnSpeed * Math.max(realDt, 0.008);

      if (dist <= stepDist + 0.25) {
        // Caught back in hand!
        c.state = 'ready';
        c.mesh.visible = false;
        c.trailLine.visible = false;
        const held = this.models[3].userData.heldCrystal;
        if (held) held.visible = true;
        this.sound.playCrystalReturn();
        return;
      }

      const dir = toHand.divideScalar(dist);
      this._tmpNext.copy(c.pos).addScaledVector(dir, stepDist);

      // Can even slice enemies on its boomerang return path!
      const returnHit = enemyManager.segmentHitEnemy(c.pos, this._tmpNext, 0.26);
      if (returnHit) {
        enemyManager.shatterEnemy(returnHit.enemy, dir.clone().multiplyScalar(8), true);
      }

      c.pos.copy(this._tmpNext);
    }

    c.mesh.position.copy(c.pos);

    // Update glowing trail line
    c.trailPoints.push(c.pos.clone());
    if (c.trailPoints.length > 14) {
      c.trailPoints.shift();
    }
    if (c.trailPoints.length >= 2) {
      c.trailLine.geometry.setFromPoints(c.trailPoints);
    }
  }
}
