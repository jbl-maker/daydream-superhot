import * as THREE from 'three';
import { DaydreamController } from './daydream.js';
import { SoundEngine } from './audio.js';
import { Arena } from './arena.js';
import { WeaponSystem, WEAPONS } from './weapons.js';
import { EnemyManager } from './enemies.js';
import { VRHud } from './vr-hud.js';
import { SpectatorHost } from './spectator-net.js';
import { SpectatorApp } from './spectator-app.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

const UP = new THREE.Vector3(0, 1, 0);
const STAND_EYE_HEIGHT = 1.65;
const CROUCH_EYE_HEIGHT = 0.85;
const EYE_HEIGHT = STAND_EYE_HEIGHT;
const CROUCH_DOWN_DIR_Y = -0.7;   // Pitch < -45°
const CROUCH_STAND_DIR_Y = -0.4;  // Pitch > -25°
const CROUCH_DOUBLE_CLICK_MS = 350;
const SPAWN_GRACE_SECONDS = 1.5;
const MIN_TIME_SCALE = 0.02;
const MAX_TIME_SCALE = 1.0;
const CTRL_SLERP_ALPHA = 0.68;          // Direkter, reaktionsschneller Low-Pass-Filter
const CTRL_ANGULAR_DEADZONE = 0.13;     // rad/s feine Totzone gegen Ruherauschen
const CTRL_ANGULAR_FULL_RANGE = 2.8;    // rad/s oberhalb Deadzone bis timeScale = 1.0

class SuperhotVRGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');

    // UI Elements
    this.elOverlay = document.getElementById('overlay');
    this.elHud = document.getElementById('hud');
    this.elCrosshair = document.getElementById('crosshair');
    this.elHitFlash = document.getElementById('hit-flash');
    this.elDashFlash = document.getElementById('dash-flash');
    this.elWave = document.getElementById('hud-wave');
    this.elEnemies = document.getElementById('hud-enemies');
    this.elTimeBar = document.getElementById('hud-time-bar');
    this.elTimeVal = document.getElementById('hud-time-val');
    this.elScore = document.getElementById('hud-score');
    this.elWeaponState = document.getElementById('hud-weapon-state');
    this.elBleBadge = document.getElementById('hud-ble-badge');
    this.elHudBleDebug = document.getElementById('hud-ble-debug');
    this.elBleDebugMenu = document.getElementById('ble-debug-menu');
    this.elStatusXr = document.getElementById('status-xr');
    this.elStatusBle = document.getElementById('status-ble');
    this.elBanner = document.getElementById('center-banner');
    this.elBannerTitle = document.getElementById('banner-title');
    this.elBannerSub = document.getElementById('banner-sub');
    this.weaponSlots = Array.from(document.querySelectorAll('.weapon-slot'));

    this.btnDesktop = document.getElementById('btn-desktop');
    this.btnVr = document.getElementById('btn-vr');
    this.btnBle = document.getElementById('btn-ble');
    this.btnHudBle = document.getElementById('btn-hud-ble');
    this.btnHudVr = document.getElementById('btn-hud-vr');
    this.btnHudMenu = document.getElementById('btn-hud-menu');
    this.elHostRoomCode = document.getElementById('host-room-code');
    this.elHostRoomStatus = document.getElementById('host-room-status');
    this.btnCopySpecLink = document.getElementById('btn-copy-spec-link');

    // Three.js Renderer & Scene
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setFramebufferScaleFactor(0.8);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf3f5f8);
    this.scene.fog = new THREE.Fog(0xf3f5f8, 18, 42);

    this._setupLighting();

    // Player Rig Hierarchy
    this.playerRig = new THREE.Group();
    this.scene.add(this.playerRig);

    this.cameraHolder = new THREE.Group();
    this.cameraHolder.position.set(0, STAND_EYE_HEIGHT, 0);
    this.playerRig.add(this.cameraHolder);

    this.camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.05, 85);
    this.cameraHolder.add(this.camera);

    // 3D Stereo WebXR HUD attached directly to `camera` (at z = -1.6)
    this.vrHud = new VRHud(this.camera);

    // Unified HUD state synchronized 1:1 between 2D DOM HUD and 3D VR HUD
    this.hudState = {
      wave: 1,
      enemies: 3,
      timeScale: MIN_TIME_SCALE,
      score: 0,
      activeWeapon: 0,
      slot4Label: 'KRISTALL',
      weaponState: 'BEREIT',
      bleStatus: 'disconnected',
      bleBadgeText: 'DAYDREAM: GETRENNT',
      bleNoDataWarn: false,
      bannerVisible: false,
      bannerTitle: '',
      bannerSub: '',
      hitFlashOpacity: 0,
    };
    this._domCache = {};

    // Controller Hand Group (child of playerRig)
    this.controllerGroup = new THREE.Group();
    this.controllerGroup.position.set(0.24, EYE_HEIGHT - 0.34, -0.38);
    this.playerRig.add(this.controllerGroup);

    // Subsystems
    this.sound = new SoundEngine();
    this.arena = new Arena(this.scene);
    this.playerRig.position.copy(this.arena.playerStart);
    this.daydream = new DaydreamController();
    this.weapons = new WeaponSystem(this.scene, this.controllerGroup, this.arena, this.sound);
    this.weapons.onSlot4Change = () => this.updateHUD();
    this.enemies = new EnemyManager(this.scene, this.arena, this.sound);

    // Game State
    this.isPlaying = false;
    this.isVR = false;
    this.xrSession = null;
    this.xrUsesFloorSpace = false;

    this.wave = 1;
    this.score = 0;
    this.state = 'menu'; // 'menu' | 'playing' | 'wave_clear' | 'hit_restart'
    this.stateTimer = 0;
    this.bannerTimer = 0;
    this.spawnGraceTimer = SPAWN_GRACE_SECONDS;

    // SUPERHOT Time Mechanics
    this.timeScale = MIN_TIME_SCALE;
    this.actionTimeImpulse = 0;
    this._prevHeadWorldQuat = new THREE.Quaternion();
    this._prevCtrlWorldQuat = new THREE.Quaternion();
    this._smoothedCtrlQuat = new THREE.Quaternion();
    this._hasSmoothedCtrl = false;
    this._hasPrevQuats = false;

    // Locomotion, Crouch & Dash
    this.dashVelocity = new THREE.Vector3();
    this.dashCooldown = 0;
    this._lastValidCtrlForward = new THREE.Vector3(0, 0, -1);
    this.isCrouching = false;
    this.crouchTriggeredByVR = false;
    this.currentEyeHeight = STAND_EYE_HEIGHT;
    this._lastDownClickMs = 0;
    this._tmpCtrlFwd = new THREE.Vector3();

    // Desktop Fallback Input
    this.keys = new Set();
    this.desktopYaw = 0;
    this.desktopPitch = 0;
    this.pointerLocked = false;
    this._mouseMotionAccum = 0;

    // Frame timing
    this._lastFrameMs = performance.now();
    this._lastDebugUiMs = 0;

    // Scratch math objects
    this._tmpQuat = new THREE.Quaternion();
    this._tmpHeadPos = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._tmpRight = new THREE.Vector3();
    this._tmpMove = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();
    this._tmpAimDir = new THREE.Vector3();
    this._tmpMat4 = new THREE.Matrix4();
    this._tmpCtrlWorld = new THREE.Vector3();
    this._tmpXrPos = new THREE.Vector3();
    this._tmpXrMat4 = new THREE.Matrix4();
    this._tmpHeadQuat = new THREE.Quaternion();
    this._tmpCtrlQuat = new THREE.Quaternion();
    this._tmpSpecCtrlPos = new THREE.Vector3();
    this._tmpSpecCtrlQuat = new THREE.Quaternion();
    this._tmpSpecHeadQuat = new THREE.Quaternion();

    // WebRTC Spectator Host (zero overhead until a TV/Laptop spectator connects)
    this.spectatorHost = new SpectatorHost();
    this._initSpectatorHost();

    this._bindEvents();
    this._checkCapabilities();
    this._syncWeaponStrip();

    // Render live arena backdrop immediately
    this.enemies.spawnWave(1, this.playerRig.position);
    this.renderer.setAnimationLoop((ts) => this._loop(ts));
  }

  _initSpectatorHost() {
    if (this.elHostRoomCode) {
      this.elHostRoomCode.textContent = this.spectatorHost.roomCode;
    }

    this.spectatorHost.onStatusChange = (status, text, code) => {
      if (this.elHostRoomCode) this.elHostRoomCode.textContent = code;
      if (this.elHostRoomStatus) {
        this.elHostRoomStatus.textContent = text;
        this.elHostRoomStatus.classList.remove('ready', 'error');
        if (status === 'ready') this.elHostRoomStatus.classList.add('ready');
        else if (status === 'error' || status === 'unavailable') this.elHostRoomStatus.classList.add('error');
      }
    };

    this.btnCopySpecLink?.addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?spectator=1&code=${this.spectatorHost.roomCode}`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).catch(() => {});
      }
      const prev = this.btnCopySpecLink.textContent;
      this.btnCopySpecLink.textContent = 'LINK KOPIERT!';
      setTimeout(() => {
        if (this.btnCopySpecLink) this.btnCopySpecLink.textContent = prev;
      }, 1400);
    });

    this.spectatorHost.start();
  }

  /**
   * Builds a compact state snapshot (~28 Hz) for connected FPV WebRTC Spectators.
   */
  _buildSpectatorSnapshot(playerPos) {
    this._getHeadWorldQuaternion(this._tmpSpecHeadQuat);
    this.controllerGroup.getWorldPosition(this._tmpSpecCtrlPos);
    this.controllerGroup.getWorldQuaternion(this._tmpSpecCtrlQuat);

    const enemies = [];
    for (let i = 0; i < this.enemies.enemies.length; i++) {
      const e = this.enemies.enemies[i];
      enemies.push([
        e.id,
        r3(e.pos.x),
        r3(e.pos.y),
        r3(e.pos.z),
        r2(e.root.rotation.y),
        r2(e.walkPhase),
        r2(e.rightArmPivot.rotation.x),
        r2(e.telegraph.material.opacity),
        e.weaponType || 'pistol',
      ]);
    }

    const drops = [];
    for (let i = 0; i < this.enemies.droppedWeapons.length; i++) {
      const d = this.enemies.droppedWeapons[i];
      drops.push([d.id, r3(d.pos.x), r3(d.pos.y), r3(d.pos.z), d.type]);
    }

    const enemyProj = [];
    for (let i = 0; i < this.enemies.projectiles.length; i++) {
      const p = this.enemies.projectiles[i];
      enemyProj.push([r3(p.pos.x), r3(p.pos.y), r3(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)]);
    }

    const playerProj = [];
    for (let i = 0; i < this.weapons.projectiles.length; i++) {
      const p = this.weapons.projectiles[i];
      playerProj.push([r3(p.pos.x), r3(p.pos.y), r3(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vel.z)]);
    }

    const crMesh = this.weapons.crystal.mesh;
    const crystal = crMesh.visible ? [r3(crMesh.position.x), r3(crMesh.position.y), r3(crMesh.position.z)] : null;

    return {
      w: this.wave,
      ts: r2(this.timeScale),
      sc: this.score,
      st: this.state,
      p: [r3(playerPos.x), r3(playerPos.y), r3(playerPos.z)],
      q: [
        r3(this._tmpSpecHeadQuat.x),
        r3(this._tmpSpecHeadQuat.y),
        r3(this._tmpSpecHeadQuat.z),
        r3(this._tmpSpecHeadQuat.w),
      ],
      c: [r3(this._tmpSpecCtrlPos.x), r3(this._tmpSpecCtrlPos.y), r3(this._tmpSpecCtrlPos.z)],
      cq: [
        r3(this._tmpSpecCtrlQuat.x),
        r3(this._tmpSpecCtrlQuat.y),
        r3(this._tmpSpecCtrlQuat.z),
        r3(this._tmpSpecCtrlQuat.w),
      ],
      wp: this.weapons.activeIndex,
      s4: this.hudState.slot4Label,
      s4t: this.weapons.slot4Override ? this.weapons.slot4Override.type : null,
      ws: this.hudState.weaponState,
      ls: this.weapons.laserBeam.visible ? 1 : 0,
      sl:
        this.weapons.katanaSwingTime > 0
          ? r2(this.weapons.katanaSwingTime / this.weapons.katanaSwingDuration)
          : 0,
      rc: r3(this.weapons.recoilOffset),
      cr: crystal,
      hf: r2(this.hudState.hitFlashOpacity),
      bn: this.hudState.bannerVisible ? [this.hudState.bannerTitle, this.hudState.bannerSub] : null,
      e: enemies,
      dr: drops,
      ep: enemyProj,
      pp: playerProj,
    };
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

  async _checkCapabilities() {
    // WebXR check
    if (navigator.xr) {
      try {
        const supported = await navigator.xr.isSessionSupported('immersive-vr');
        if (supported) {
          this.elStatusXr.textContent = 'WebXR: Bereit (immersive-vr)';
          this.btnVr.disabled = false;
        } else {
          this.elStatusXr.textContent = 'WebXR: Kein VR-Headset erkannt (Desktop-Modus aktiv)';
          this.btnVr.disabled = true;
          this.btnHudVr.classList.add('hidden');
        }
      } catch (_) {
        this.elStatusXr.textContent = 'WebXR: Nicht verfügbar';
        this.btnVr.disabled = true;
      }
    } else {
      this.elStatusXr.textContent = 'WebXR: Browser ohne XR (Desktop-Modus bereit)';
      this.btnVr.disabled = true;
      this.btnHudVr.classList.add('hidden');
    }

    // Web Bluetooth check
    if (!DaydreamController.isSupported()) {
      this._updateBleStatusUI('error', 'Web Bluetooth nicht unterstützt');
      this.btnBle.disabled = true;
      this.btnHudBle.disabled = true;
    } else {
      this._updateBleStatusUI('disconnected', 'Getrennt');
    }
  }

  _bindEvents() {
    // Resize
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // UI Buttons
    this.btnDesktop.addEventListener('click', () => this.startDesktopMode());
    this.btnVr.addEventListener('click', () => this.startVRMode());
    this.btnHudVr.addEventListener('click', () => this.startVRMode());
    this.btnBle.addEventListener('click', () => this.connectDaydream());
    this.btnHudBle.addEventListener('click', () => this.connectDaydream());
    this.btnHudMenu.addEventListener('click', () => this.openMenu());

    // Daydream BLE Status & Reconnect Callbacks
    this.daydream.onStatusChange = (status, detail) => {
      this._updateBleStatusUI(status, detail);
    };

    this.daydream.onTrigger = () => {
      this.sound.unlock();
      if (!this.isPlaying && !this.isVR) {
        this.startDesktopMode();
        return;
      }
      if (this.state === 'playing') {
        // VR Crouch: Controller zeigt steil nach unten (Pitch < -45° / dir.y < -0.7) + Doppelklick <= 350 ms
        const dirY = this._getControllerForwardY();
        if (dirY < CROUCH_DOWN_DIR_Y) {
          const now = performance.now();
          if (now - this._lastDownClickMs <= CROUCH_DOUBLE_CLICK_MS) {
            this._lastDownClickMs = 0;
            this.isCrouching = !this.isCrouching;
            this.crouchTriggeredByVR = this.isCrouching;
          } else {
            this._lastDownClickMs = now;
          }
          // Ducken löst keinen Schuss und keine timeScale-Änderung aus!
          return;
        }
        this._lastDownClickMs = 0;
        this._fireActiveWeapon();
      }
    };

    this.daydream.onVolUp = () => {
      this.sound.unlock();
      this.weapons.nextWeapon();
      this._syncWeaponStrip();
    };

    this.daydream.onVolDown = () => {
      this.sound.unlock();
      this.weapons.prevWeapon();
      this._syncWeaponStrip();
    };

    this.daydream.onApp = () => {
      this.sound.unlock();
      this.recenterOrientation();
    };

    this.daydream.onSwipeDash = (dirSign) => {
      if (this.state === 'playing') {
        this._triggerLateralDash(dirSign);
      }
    };

    // Enemy shattered callback
    this.enemies.onEnemyShattered = (_enemy, isHeadshot) => {
      this.score += isHeadshot ? 150 : 100;
      this.updateHUD();
      if (!this.isVR) {
        this._pulseCrosshair();
      }
    };

    // Desktop Keyboard
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.isPlaying && !this.isVR) {
          this.openMenu();
        }
        return;
      }

      this.keys.add(e.code);

      if (!this.isPlaying) return;

      if (e.code === 'Digit1') this._selectWeapon(0);
      else if (e.code === 'Digit2') this._selectWeapon(1);
      else if (e.code === 'Digit3') this._selectWeapon(2);
      else if (e.code === 'Digit4') this._selectWeapon(3);
      else if (
        (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') &&
        !e.repeat
      ) {
        if (this.state === 'playing') {
          this.isCrouching = !this.isCrouching;
          this.crouchTriggeredByVR = false;
        }
      } else if (e.code === 'KeyR') {
        if (this.daydream.connected) {
          this.recenterOrientation();
        } else {
          this.restartCurrentWave(false);
        }
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space') {
        if (this.state === 'playing') {
          let dashDir = 0;
          if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dashDir = -1;
          else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dashDir = 1;
          else dashDir = Math.random() < 0.5 ? -1 : 1;
          this._triggerLateralDash(dashDir);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    // Desktop Pointer Lock + Mouse Look + Fire + Scroll Weapon Switch
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.isPlaying && !this.isVR) {
        this.elCrosshair.classList.toggle('hidden', !this.pointerLocked && !this.daydream.connected);
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.isPlaying || this.isVR) return;
      this.sound.unlock();
      if (!this.pointerLocked && !this.daydream.connected) {
        this._requestPointerLockSafe();
      }
      if (e.button === 0 && this.state === 'playing') {
        this._fireActiveWeapon();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPlaying || this.isVR || !this.pointerLocked) return;
      const sensitivity = 0.0022;
      this.desktopYaw -= e.movementX * sensitivity;
      this.desktopPitch -= e.movementY * sensitivity;
      this.desktopPitch = THREE.MathUtils.clamp(this.desktopPitch, -1.42, 1.42);
      this._mouseMotionAccum += Math.hypot(e.movementX, e.movementY);
    });

    window.addEventListener(
      'wheel',
      (e) => {
        if (!this.isPlaying) return;
        if (e.deltaY > 0) this.weapons.nextWeapon();
        else if (e.deltaY < 0) this.weapons.prevWeapon();
        this._syncWeaponStrip();
      },
      { passive: true }
    );
  }

  _updateBleStatusUI(status, detail = '') {
    this.elStatusBle.classList.remove('ble-connected', 'ble-reconnecting', 'ble-error');
    this.elBleBadge.classList.remove('connected', 'reconnecting', 'error');

    let badgeText = 'DAYDREAM: GETRENNT';

    if (status === 'connected') {
      const devLabel = detail ? ` (${detail})` : '';
      this.elStatusBle.textContent = `Daydream BLE: Verbunden${devLabel}`;
      this.elStatusBle.classList.add('ble-connected');
      badgeText = 'DAYDREAM: VERBUNDEN';
      this.elBleBadge.classList.add('connected');
      this.btnBle.textContent = 'DAYDREAM VERBUNDEN';
      this.btnHudBle.textContent = 'BLE AKTIV';
    } else if (status === 'connecting') {
      this.elStatusBle.textContent = `Daydream BLE: Verbinde… ${detail ? `(${detail})` : ''}`.trim();
      this.elStatusBle.classList.add('ble-reconnecting');
      badgeText = 'DAYDREAM: VERBINDE…';
      this.elBleBadge.classList.add('reconnecting');
      this.btnHudBle.textContent = 'VERBINDE…';
    } else if (status === 'reconnecting') {
      this.elStatusBle.textContent = `Daydream BLE: Getrennt · ${detail || 'Verbinde neu…'}`;
      this.elStatusBle.classList.add('ble-reconnecting');
      badgeText = `DAYDREAM: ${detail ? detail.toUpperCase() : 'RECONNECT…'}`;
      this.elBleBadge.classList.add('reconnecting');
      this.btnBle.textContent = 'RECONNECT LÄUFT…';
      this.btnHudBle.textContent = 'RECONNECT…';
    } else if (status === 'error') {
      this.elStatusBle.textContent = `Daydream BLE: Fehler – ${detail || 'Verbindung fehlgeschlagen'}`;
      this.elStatusBle.classList.add('ble-error');
      badgeText = 'DAYDREAM: FEHLER';
      this.elBleBadge.classList.add('error');
      this.btnBle.textContent = 'ERNEUT VERBINDEN (BLE)';
      this.btnHudBle.textContent = 'BLE RECONNECT';
    } else {
      this.elStatusBle.textContent = 'Daydream BLE: Getrennt';
      badgeText = 'DAYDREAM: GETRENNT';
      this.btnBle.textContent = 'DAYDREAM CONTROLLER (BLE)';
      this.btnHudBle.textContent = 'BLE VERBINDEN';
    }

    this.hudState.bleStatus = status;
    this.hudState.bleBadgeText = badgeText;
    this.updateHUD();
  }

  async connectDaydream() {
    this.sound.unlock();
    try {
      await this.daydream.connect();
    } catch (_) {
      // Status & Fehlermeldung werden direkt über onStatusChange angezeigt
    }
  }

  startDesktopMode() {
    this.sound.unlock();
    this.isPlaying = true;
    this.isVR = false;
    this.elOverlay.classList.add('hidden');
    this.elHud.classList.remove('hidden');
    this.elCrosshair.classList.remove('hidden');

    if (this.state === 'menu') {
      this.wave = 1;
      this.score = 0;
      this.restartCurrentWave(false);
    }
    this.updateHUD();

    this._requestPointerLockSafe();
  }

  _requestPointerLockSafe() {
    try {
      const res = this.canvas.requestPointerLock?.();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch (_) {}
  }

  async startVRMode() {
    this.sound.unlock();
    if (!navigator.xr) return;

    try {
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor'],
      });
      this.xrSession = session;
      this.isVR = true;
      this.isPlaying = true;
      this.elOverlay.classList.add('hidden');
      this.elHud.classList.add('hidden');
      this.elCrosshair.classList.add('hidden');

      // Prefer local-floor if supported; fall back to local (standard for 3DoF Daydream View)
      try {
        this.renderer.xr.setReferenceSpaceType('local-floor');
        await this.renderer.xr.setSession(session);
        this.xrUsesFloorSpace = true;
        this.cameraHolder.position.y = 0;
      } catch (_) {
        this.renderer.xr.setReferenceSpaceType('local');
        await this.renderer.xr.setSession(session);
        this.xrUsesFloorSpace = false;
        this.cameraHolder.position.y = EYE_HEIGHT;
      }

      // Reset desktop look offsets & position playerRig cleanly at current arena start
      this.playerRig.position.copy(this.arena.playerStart);
      this.cameraHolder.rotation.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
      this.playerRig.updateMatrixWorld(true);

      session.addEventListener('end', () => {
        this.xrSession = null;
        this.isVR = false;
        this.cameraHolder.position.y = EYE_HEIGHT;
        this.openMenu();
      });

      // Fallback WebXR select trigger (if Daydream BLE not paired or not streaming yet)
      session.addEventListener('selectstart', () => {
        if (this.state === 'playing' && (!this.daydream.connected || this.daydream.packetCount === 0)) {
          this._fireActiveWeapon();
        }
      });

      if (this.state === 'menu') {
        this.wave = 1;
        this.score = 0;
      }
      // Immer sauber am WebXR-Startpunkt mit Sicherheitsabstand & Spawn-Grace starten
      this.restartCurrentWave(false);
      this.recenterOrientation();
      // Falls Android Chrome beim VR-Wechsel die BLE-Verbindung kurz trennt, automatisch neu verbinden
      this.daydream.ensureConnected();
    } catch (err) {
      this.elStatusXr.textContent = `WebXR Fehler: ${err.message || err}`;
    }
  }

  openMenu() {
    this.isPlaying = false;
    this.keys.clear();
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.elOverlay.classList.remove('hidden');
    this.elCrosshair.classList.add('hidden');
  }

  /**
   * App-Button / R Recenter: calibrates ONLY the Daydream controller yaw offset
   * (`controllerYawOffset`) to match the player's current gaze direction.
   * Does NOT rotate `playerRig` or `camera`, leaving the current view untouched.
   */
  recenterOrientation() {
    let targetYaw = this.desktopYaw;

    if (this.isVR) {
      // Read current horizontal look yaw WITHOUT modifying cameraHolder or playerRig rotation
      this._getHeadWorldQuaternion(this._tmpHeadQuat);
      this._tmpCtrlFwd.set(0, 0, -1).applyQuaternion(this._tmpHeadQuat);
      this._tmpCtrlFwd.y = 0;
      if (this._tmpCtrlFwd.lengthSq() > 1e-4) {
        this._tmpCtrlFwd.normalize();
        targetYaw = Math.atan2(-this._tmpCtrlFwd.x, -this._tmpCtrlFwd.z);
      } else {
        targetYaw = 0;
      }
    }

    this.daydream.recenter(targetYaw);

    // Snap low-pass filter cleanly so recalibration does not trigger a false motion spike
    this._smoothedCtrlQuat.copy(this.daydream.quaternion);
    this._prevCtrlWorldQuat.copy(this.daydream.quaternion);
    this._hasSmoothedCtrl = true;
    this._hasPrevQuats = true;

    this._showBanner('KALIBRIERT', 'CONTROLLER-AUSRICHTUNG AKTUALISIERT', 0.9);
  }

  _selectWeapon(index) {
    this.weapons.selectWeapon(index);
    this._syncWeaponStrip();
  }

  _syncWeaponStrip() {
    this.hudState.activeWeapon = this.weapons.activeIndex;
    this.updateHUD();
  }

  _fireActiveWeapon() {
    const fired = this.weapons.fire(this.enemies);
    if (fired) {
      // Firing immediately spikes time flow to 1.0x
      this.actionTimeImpulse = 1.0;
    }
  }

  _pulseCrosshair() {
    this.elCrosshair.classList.add('hit');
    setTimeout(() => this.elCrosshair.classList.remove('hit'), 110);
  }

  _showBanner(title, subtitle, durationSec = 1.3) {
    this.hudState.bannerTitle = title;
    this.hudState.bannerSub = subtitle;
    this.hudState.bannerVisible = true;
    this.bannerTimer = durationSec;
    this.updateHUD();
  }

  _hideBanner() {
    if (!this.hudState.bannerVisible) return;
    this.hudState.bannerVisible = false;
    this.updateHUD();
  }

  /**
   * Central 1:1 HUD synchronization for BOTH the 2D Desktop HTML HUD and the 3D WebXR Stereo HUD.
   * Each DOM node and each 3D CanvasTexture only updates when its specific value has changed.
   */
  updateHUD() {
    const s = this.hudState;
    s.wave = this.wave;
    s.enemies = this.enemies.aliveCount;
    s.timeScale = this.timeScale;
    s.score = this.score;
    s.activeWeapon = this.weapons.activeIndex;
    s.slot4Label = this.weapons.getSlot4Label();
    s.weaponState = this.weapons.getWeaponStatusText();
    s.bleNoDataWarn = this.daydream.noDataWarning && this.daydream.packetCount === 0;

    // 1. 2D HTML DOM HUD (only update changed properties while not hidden in stereo VR)
    if (!this.isVR) {
      const c = this._domCache;

      if (c.wave !== s.wave) {
        c.wave = s.wave;
        this.elWave.textContent = String(s.wave);
      }
      if (c.enemies !== s.enemies) {
        c.enemies = s.enemies;
        this.elEnemies.textContent = String(s.enemies);
      }
      const tsStr = `${s.timeScale.toFixed(2)}x`;
      if (c.tsStr !== tsStr) {
        c.tsStr = tsStr;
        this.elTimeVal.textContent = tsStr;
        this.elTimeBar.style.width = `${Math.round(s.timeScale * 100)}%`;
      }
      if (c.score !== s.score) {
        c.score = s.score;
        this.elScore.textContent = `TREFFER: ${s.score}`;
      }
      if (c.weaponState !== s.weaponState) {
        c.weaponState = s.weaponState;
        this.elWeaponState.textContent = s.weaponState;
      }
      if (c.bleBadgeText !== s.bleBadgeText) {
        c.bleBadgeText = s.bleBadgeText;
        this.elBleBadge.textContent = s.bleBadgeText;
      }
      if (c.activeWeapon !== s.activeWeapon) {
        c.activeWeapon = s.activeWeapon;
        this.weaponSlots.forEach((slot, idx) => {
          slot.classList.toggle('active', idx === s.activeWeapon);
        });
      }
      if (c.slot4Label !== s.slot4Label) {
        c.slot4Label = s.slot4Label;
        const slot4Name = this.weaponSlots[3]?.querySelector('.slot-name');
        if (slot4Name) slot4Name.textContent = s.slot4Label;
      }
      if (
        c.bannerVisible !== s.bannerVisible ||
        c.bannerTitle !== s.bannerTitle ||
        c.bannerSub !== s.bannerSub
      ) {
        c.bannerVisible = s.bannerVisible;
        c.bannerTitle = s.bannerTitle;
        c.bannerSub = s.bannerSub;
        this.elBannerTitle.textContent = s.bannerTitle;
        this.elBannerSub.textContent = s.bannerSub;
        this.elBanner.classList.toggle('hidden', !s.bannerVisible);
      }
      if (c.hitFlashOpacity !== s.hitFlashOpacity) {
        c.hitFlashOpacity = s.hitFlashOpacity;
        this.elHitFlash.style.opacity = String(s.hitFlashOpacity);
      }
    }

    // 2. 3D Stereo WebXR Camera HUD (1:1 mirror of all Desktop HUD elements)
    this.vrHud.sync(s, this.isVR);
  }

  /**
   * Triggers a short, crisp lateral evade dash perpendicular to controller (or look) horizontal yaw.
   */
  _triggerLateralDash(dirSign) {
    if (this.dashCooldown > 0) return;
    this.dashCooldown = 0.65;

    this._computeLocomotionBasis(this._tmpFwd, this._tmpRight);
    this.dashVelocity.copy(this._tmpRight).multiplyScalar(dirSign * 14.5);
    this.actionTimeImpulse = Math.max(this.actionTimeImpulse, 0.95);
    this.sound.playDash();

    this.elDashFlash.style.opacity = '0.85';
    setTimeout(() => {
      this.elDashFlash.style.opacity = '0';
    }, 120);
  }

  restartCurrentWave(wasHit = false) {
    this.state = 'playing';
    this.spawnGraceTimer = SPAWN_GRACE_SECONDS;

    // Load the signature multi-level architectural arena for this wave
    this.arena.loadWaveLayout(this.wave);

    this.isCrouching = false;
    this.crouchTriggeredByVR = false;
    this.currentEyeHeight = STAND_EYE_HEIGHT;
    this._lastDownClickMs = 0;
    this._applyEyeHeight();

    this.playerRig.position.copy(this.arena.playerStart);
    this.dashVelocity.set(0, 0, 0);
    this.timeScale = MIN_TIME_SCALE;
    this.actionTimeImpulse = 0;
    this._hasPrevQuats = false;

    if (!this.isVR) {
      this.desktopYaw = 0;
      this.desktopPitch = 0;
      this.cameraHolder.rotation.set(0, 0, 0);
      this.camera.rotation.set(0, 0, 0);
    }
    this.playerRig.updateMatrixWorld(true);

    this.weapons.reset();
    const playerPos = this._getPlayerWorldPosition(this._tmpHeadPos);
    this.enemies.spawnWave(this.wave, playerPos);

    const enemyCount = this.enemies.aliveCount;
    this.hudState.hitFlashOpacity = 0;

    this._showBanner(
      `WELLE ${this.wave}`,
      `${this.arena.layoutName} · ${enemyCount} GEGNER`,
      1.5
    );
  }

  _getControllerForwardY() {
    const q = this._hasSmoothedCtrl ? this._smoothedCtrlQuat : this.daydream.quaternion;
    this._tmpCtrlFwd.set(0, 0, -1).applyQuaternion(q);
    return this._tmpCtrlFwd.y;
  }

  _applyEyeHeight() {
    if (this.isVR && this.xrUsesFloorSpace) {
      // In local-floor WebXR, headset supplies real floor height; apply crouch delta (-0.80m when crouched)
      this.cameraHolder.position.y = this.currentEyeHeight - STAND_EYE_HEIGHT;
    } else {
      // In Desktop or 3DoF local WebXR, drive eye height directly (1.65m -> 0.85m)
      this.cameraHolder.position.y = this.currentEyeHeight;
    }
  }

  /**
   * Smoothly interpolates player eye height between standing (1.65m) and crouched (0.85m).
   * In VR, raising the controller above -25° (dir.y > -0.4) automatically stands back up.
   * Never alters timeScale so the player can duck under incoming bullets in slow-motion.
   */
  _updateCrouch(realDt) {
    if (this.daydream.connected && this.isCrouching && this.crouchTriggeredByVR) {
      if (this._getControllerForwardY() > CROUCH_STAND_DIR_Y) {
        this.isCrouching = false;
        this.crouchTriggeredByVR = false;
      }
    }

    const targetEye = this.isCrouching ? CROUCH_EYE_HEIGHT : STAND_EYE_HEIGHT;
    this.currentEyeHeight = THREE.MathUtils.lerp(
      this.currentEyeHeight,
      targetEye,
      Math.min(1, realDt * 9.5)
    );
    this._applyEyeHeight();
  }

  _onPlayerHit() {
    if (this.state !== 'playing') return;
    this.state = 'hit_restart';
    this.stateTimer = 1.0;
    this.sound.playPlayerHit();

    this.hudState.hitFlashOpacity = 1;
    this._showBanner('GETROFFEN', `NEUSTART · WELLE ${this.wave}`, 1.0);
  }

  /**
   * Returns the true world-space position of the active camera (Desktop & WebXR).
   * Uses `this.camera.getWorldPosition(out)` so nested `playerRig`/`cameraHolder`
   * transforms are always included, and reads `xrCam.matrixWorld` directly without
   * triggering `cameraVR.updateWorldMatrix()` (which would zero out XR coordinates).
   */
  _getPlayerWorldPosition(out) {
    this.playerRig.updateMatrixWorld(true);
    this.camera.getWorldPosition(out);

    if (this.isVR) {
      const xrCam = this.renderer.xr.getCamera();
      this._tmpXrPos.setFromMatrixPosition(xrCam.matrixWorld);
      const dx = this._tmpXrPos.x - this.playerRig.position.x;
      const dz = this._tmpXrPos.z - this.playerRig.position.z;
      // Accept XR pose matrixWorld once WebXR has rendered at least one frame near the current rig
      if (this._tmpXrPos.lengthSq() > 0.0001 && dx * dx + dz * dz < 6.25) {
        out.copy(this._tmpXrPos);
      }
      if (out.y < this.playerRig.position.y + 0.35) {
        out.y = this.playerRig.position.y + this.currentEyeHeight;
      }
    }
    return out;
  }

  /**
   * Returns the true world-space orientation of the player's head (Desktop & WebXR).
   */
  _getHeadWorldQuaternion(out) {
    if (this.isVR) {
      const xrCam = this.renderer.xr.getCamera();
      this._tmpXrMat4.extractRotation(xrCam.matrixWorld);
      out.setFromRotationMatrix(this._tmpXrMat4);
      return out;
    }
    this.camera.getWorldQuaternion(out);
    return out;
  }

  /**
   * Computes the horizontal (XZ) movement forward & right vectors.
   * When Daydream Controller is connected: strictly uses controller's horizontal Yaw
   * (independent of VR head camera orientation so player can freely look around!).
   * Otherwise in Desktop mode: uses desktop look yaw.
   */
  _computeLocomotionBasis(forwardOut, rightOut) {
    if (this.daydream.connected) {
      this.controllerGroup.getWorldQuaternion(this._tmpQuat);
      forwardOut.set(0, 0, -1).applyQuaternion(this._tmpQuat);
      forwardOut.y = 0;
      if (forwardOut.lengthSq() > 0.0025) {
        forwardOut.normalize();
        this._lastValidCtrlForward.copy(forwardOut);
      } else {
        // Controller pointed nearly straight up/down: preserve stable horizontal heading
        forwardOut.copy(this._lastValidCtrlForward);
      }
    } else {
      this._getHeadWorldQuaternion(this._tmpQuat);
      forwardOut.set(0, 0, -1).applyQuaternion(this._tmpQuat);
      forwardOut.y = 0;
      if (forwardOut.lengthSq() > 1e-4) {
        forwardOut.normalize();
      } else {
        forwardOut.set(0, 0, -1);
      }
    }

    // Right vector in XZ plane: forward × UP
    rightOut.crossVectors(forwardOut, UP).normalize();
  }

  _updateControllerPose(realDt, playerWorldPos) {
    // Keep desktop camera look active even when Daydream BLE is connected
    if (!this.isVR) {
      this.cameraHolder.rotation.set(0, this.desktopYaw, 0);
      this.camera.rotation.set(this.desktopPitch, 0, 0);
      this.playerRig.updateMatrixWorld(true);
    }

    // Determine head height in playerRig local space from true world position (tracks crouch!)
    const headLocalY = this.isVR
      ? Math.max(0.55, playerWorldPos.y - this.playerRig.position.y)
      : this.currentEyeHeight;

    if (this.daydream.connected) {
      // Low-pass filter BLE controller orientation via slerp to suppress hand tremor & sensor noise
      if (!this._hasSmoothedCtrl) {
        this._smoothedCtrlQuat.copy(this.daydream.quaternion);
        this._hasSmoothedCtrl = true;
      } else {
        this._smoothedCtrlQuat.slerp(this.daydream.quaternion, CTRL_SLERP_ALPHA);
      }

      // Arm-model right-hand placement independent of head rotation!
      this.controllerGroup.quaternion.copy(this._smoothedCtrlQuat);

      // Slight ergonomic forearm extension along smoothed controller pointing direction
      const forearm = new THREE.Vector3(0, 0, -0.14).applyQuaternion(this._smoothedCtrlQuat);
      this.controllerGroup.position.set(
        0.24 + forearm.x,
        headLocalY - 0.34 + forearm.y,
        -0.30 + forearm.z
      );
    } else if (!this.isVR) {
      this._hasSmoothedCtrl = false;
      // Desktop fallback: attach weapon cleanly to right-hand side of camera & aim toward center reticle
      this.camera.getWorldDirection(this._tmpAimDir);
      this._tmpTarget.copy(playerWorldPos).addScaledVector(this._tmpAimDir, 24);
      const wallHit = this.arena.intersectSegment(playerWorldPos, this._tmpTarget);
      if (wallHit && wallHit.t * 24 > 1.2) {
        this._tmpTarget.copy(wallHit.point);
      }

      // Position hand in right-lower foreground of camera
      const handWorld = new THREE.Vector3(0.25, -0.22, -0.46);
      this.camera.localToWorld(handWorld);
      this.playerRig.worldToLocal(handWorld);
      this.controllerGroup.position.copy(handWorld);

      // Orient hand so its -Z muzzle & laser point accurately toward center target
      this.playerRig.updateMatrixWorld(true);
      this.controllerGroup.getWorldPosition(this._tmpCtrlWorld);
      this._tmpMat4.lookAt(this._tmpCtrlWorld, this._tmpTarget, UP);
      this.controllerGroup.quaternion.setFromRotationMatrix(this._tmpMat4);
    } else {
      // VR without Daydream BLE paired: head-tracked hand fallback (safe matrixWorld read)
      this._getHeadWorldQuaternion(this._tmpQuat);
      const offset = new THREE.Vector3(0.24, -0.26, -0.45).applyQuaternion(this._tmpQuat);
      const handWorld = playerWorldPos.clone().add(offset);
      this.playerRig.worldToLocal(handWorld);
      this.controllerGroup.position.copy(handWorld);
      this.controllerGroup.quaternion.copy(this._tmpQuat);
    }
  }

  _updateLocomotionAndTimeScale(realDt) {
    // 1. Gather movement inputs
    let inputForward = 0;
    let inputRight = 0;

    // Daydream Touchpad continuous analog locomotion (controller-relative!)
    if (this.daydream.connected && this.daydream.isTouching) {
      inputForward += this.daydream.padY;
      inputRight += this.daydream.padX;
    }

    // Desktop WASD continuous locomotion
    if (!this.isVR && this.isPlaying) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;
    }

    const inputMag = Math.hypot(inputForward, inputRight);
    if (inputMag > 1) {
      inputForward /= inputMag;
      inputRight /= inputMag;
    }
    const clampedInputMag = Math.min(1, inputMag);

    // 2. Apply continuous movement along controller-relative (or desktop) XZ basis
    const moveSpeed = 4.9;
    this._computeLocomotionBasis(this._tmpFwd, this._tmpRight);
    this._tmpMove
      .set(0, 0, 0)
      .addScaledVector(this._tmpFwd, inputForward * moveSpeed)
      .addScaledVector(this._tmpRight, inputRight * moveSpeed);

    // Add lateral dash velocity with fast exponential decay
    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - realDt);
    }
    const dashSpeed = this.dashVelocity.length();
    if (dashSpeed > 0.05) {
      this._tmpMove.add(this.dashVelocity);
      this.dashVelocity.multiplyScalar(Math.exp(-realDt * 12));
    } else {
      this.dashVelocity.set(0, 0, 0);
    }

    let actualHorizontalSpeed = 0;
    if (this.state === 'playing' && this._tmpMove.lengthSq() > 1e-5) {
      const prevX = this.playerRig.position.x;
      const prevZ = this.playerRig.position.z;
      this.playerRig.position.x += this._tmpMove.x * realDt;
      this.playerRig.position.z += this._tmpMove.z * realDt;
      this.arena.resolveCircleCollision(this.playerRig.position, 0.46, this.currentEyeHeight);

      actualHorizontalSpeed = Math.hypot(
        this.playerRig.position.x - prevX,
        this.playerRig.position.z - prevZ
      ) / Math.max(0.001, realDt);

      // Dynamically follow stairs, ramps, podiums, bridges, and upper galleries
      const targetGroundY = this.arena.getGroundHeightAt(
        this.playerRig.position.x,
        this.playerRig.position.z,
        this.playerRig.position.y
      );
      this.playerRig.position.y = THREE.MathUtils.lerp(
        this.playerRig.position.y,
        targetGroundY,
        Math.min(1, realDt * 18)
      );
    }

    // 3. SUPERHOT Time Mechanics (Head rotation & crouching do NOT advance time!)
    // Controller angular speed uses responsive slerp filter; Touchpad/WASD locomotion drives
    // timeScale 1:1 with player movement speed so enemies advance at your own pace!
    let ctrlRotSpeed = 0;
    if (this.daydream.connected && this._hasSmoothedCtrl) {
      if (this._hasPrevQuats && realDt > 0.0005) {
        ctrlRotSpeed = this._prevCtrlWorldQuat.angleTo(this._smoothedCtrlQuat) / realDt;
      }
      this._prevCtrlWorldQuat.copy(this._smoothedCtrlQuat);
      this._hasPrevQuats = true;
    } else {
      this._hasPrevQuats = false;
    }
    this._mouseMotionAccum = 0;

    // Decay shooting/attack time impulse
    if (this.actionTimeImpulse > 0) {
      this.actionTimeImpulse = Math.max(0, this.actionTimeImpulse - realDt * 3.2);
    }

    // Slightly snappier controller response + 1:1 touchpad/WASD movement speed -> enemy motion!
    let ctrlContrib = 0;
    if (this.daydream.connected && ctrlRotSpeed > CTRL_ANGULAR_DEADZONE) {
      const normalized = Math.min(1, (ctrlRotSpeed - CTRL_ANGULAR_DEADZONE) / CTRL_ANGULAR_FULL_RANGE);
      ctrlContrib = Math.pow(normalized, 1.05);
    }
    const speedRatio = Math.min(1, actualHorizontalSpeed / moveSpeed);
    const walkContrib = Math.max(clampedInputMag, speedRatio);
    const dashContrib = dashSpeed > 1.5 ? 1.0 : 0;

    const motionLevel = Math.max(
      ctrlContrib,
      walkContrib,
      dashContrib,
      this.actionTimeImpulse
    );

    const targetTimeScale = THREE.MathUtils.clamp(
      MIN_TIME_SCALE + motionLevel * (MAX_TIME_SCALE - MIN_TIME_SCALE),
      MIN_TIME_SCALE,
      MAX_TIME_SCALE
    );

    // Snappy rise when actively moving, clean fast settle back to 0.02 when stopping
    const lerpRate = targetTimeScale > this.timeScale ? 16.0 : 10.5;
    this.timeScale = THREE.MathUtils.lerp(this.timeScale, targetTimeScale, Math.min(1, realDt * lerpRate));
    if (targetTimeScale <= MIN_TIME_SCALE && this.timeScale - MIN_TIME_SCALE < 0.004) {
      this.timeScale = MIN_TIME_SCALE;
    }
    this.sound.setTimeScale(this.timeScale);

    return ctrlRotSpeed;
  }

  _updateBleDebugUI(nowMs) {
    if (nowMs - this._lastDebugUiMs < 100) return;
    this._lastDebugUiMs = nowMs;

    const show = this.daydream.connected || this.daydream.packetCount > 0;
    this.elBleDebugMenu.classList.toggle('hidden', !show);
    this.elHudBleDebug.classList.toggle('hidden', !show);
    if (!show) return;

    const summary = this.daydream.getDebugSummary();
    const isWarn = this.daydream.noDataWarning && this.daydream.packetCount === 0;

    this.elBleDebugMenu.textContent = summary;
    this.elBleDebugMenu.classList.toggle('warn', isWarn);

    this.elHudBleDebug.textContent = summary;
    this.elHudBleDebug.classList.toggle('warn', isWarn);
  }

  _loop(nowMs) {
    const realDt = Math.min(0.05, Math.max(0.001, (nowMs - this._lastFrameMs) / 1000));
    this._lastFrameMs = nowMs;

    // Drain BLE controller button/swipe events synchronously inside the frame loop
    this.daydream.flushEvents();

    // Live 2D DOM BLE debug telemetry (skip DOM layout work while stereo VR hides 2D HUD)
    if (!this.isVR) {
      this._updateBleDebugUI(nowMs);
    }

    // Banner fade timer
    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDt;
      if (this.bannerTimer <= 0) {
        this._hideBanner();
      }
    }

    // Smooth crouch interpolation (never affects timeScale!)
    this._updateCrouch(realDt);

    // True world-space position of the player camera (Desktop & WebXR)
    const playerPos = this._getPlayerWorldPosition(this._tmpHeadPos);

    // Update controller pose & world matrices
    this._updateControllerPose(realDt, playerPos);
    this.playerRig.updateMatrixWorld(true);

    if (this.state === 'menu') {
      // Gentle slow-mo showcase behind menu (invulnerable)
      this.enemies.update(realDt * 0.08, playerPos, true, this.playerRig.position.y);
      this.updateHUD();
      this.spectatorHost.maybeBroadcast(nowMs, () => this._buildSpectatorSnapshot(playerPos));
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'hit_restart') {
      this.stateTimer -= realDt;
      // Dramatic frozen slow-mo moment on hit (invulnerable)
      this.enemies.update(realDt * 0.04, playerPos, true, this.playerRig.position.y);
      if (this.stateTimer <= 0) {
        this.hudState.hitFlashOpacity = 0;
        this.restartCurrentWave(true);
      }
      this.updateHUD();
      this.spectatorHost.maybeBroadcast(nowMs, () => this._buildSpectatorSnapshot(playerPos));
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // Countdown 1.5s spawn grace period (real time)
    if (this.spawnGraceTimer > 0) {
      this.spawnGraceTimer = Math.max(0, this.spawnGraceTimer - realDt);
    }

    const ctrlAngSpeed = this._updateLocomotionAndTimeScale(realDt);
    const gameDt = realDt * this.timeScale;

    // Recompute player world position after locomotion so enemy AI & hit detection use exact post-move coords
    this._getPlayerWorldPosition(playerPos);

    // Update weapons, 3D laser pointer, katana slicing, throwing crystal
    const showLaser = this.isVR || this.daydream.connected || this.weapons.activeIndex !== 2;
    this.weapons.update(realDt, gameDt, this.enemies, ctrlAngSpeed, showLaser);

    if (this.state === 'playing') {
      // Crouch over a dropped enemy weapon to pick it up into Slot 4!
      const picked = this.enemies.tryPickupDroppedWeapon(this.playerRig.position, this.isCrouching);
      if (picked && this.weapons.equipSlot4Weapon(picked.type)) {
        this._showBanner(picked.name, 'IN SLOT 4 AUFGENOMMEN', 0.95);
      }

      const playerHit = this.enemies.update(
        gameDt,
        playerPos,
        this.spawnGraceTimer > 0,
        this.playerRig.position.y
      );
      if (playerHit) {
        this._onPlayerHit();
      } else if (this.enemies.aliveCount === 0) {
        this.state = 'wave_clear';
        this.stateTimer = 1.55;
        this.sound.playWaveClear();
        this._showBanner('SUPERHOT', `WELLE ${this.wave} GESCHAFFT!`, 1.5);
      }
    } else if (this.state === 'wave_clear') {
      // Keep shards drifting in slow-mo while transitioning to next wave (invulnerable)
      this.enemies.update(
        realDt * Math.max(this.timeScale, 0.25),
        playerPos,
        true,
        this.playerRig.position.y
      );
      this.stateTimer -= realDt;
      if (this.stateTimer <= 0) {
        this.wave++;
        this.restartCurrentWave(false);
      }
    }

    // Synchronize BOTH 2D Desktop HUD and 3D Stereo WebXR Camera HUD 1:1
    this.updateHUD();

    // Hide redundant small controller panel when full stereo VR HUD is active on camera
    const vrBleHint = this.daydream.connected
      ? `PKT:${this.daydream.packetCount} ${this.daydream.lastButtonName}`
      : '';
    this.weapons.updateVRHud(
      this.wave,
      this.enemies.aliveCount,
      this.timeScale,
      !this.isVR && this.daydream.connected,
      vrBleHint
    );

    // Stream compact ~28 Hz state snapshot to any connected WebRTC FPV Spectators
    this.spectatorHost.maybeBroadcast(nowMs, () => this._buildSpectatorSnapshot(playerPos));

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  if (params.get('spectator') === '1') {
    new SpectatorApp();
  } else {
    new SuperhotVRGame();
  }
});
