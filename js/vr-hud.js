import * as THREE from 'three';
import { WEAPONS } from './weapons.js';

/**
 * Full 3D WebXR Stereo HUD attached directly to `camera` at z = -1.6.
 * Renders 1:1 synchronized SUPERHOT-style CanvasTextures for:
 *  - Center large banners ("GETROFFEN", "SUPERHOT", "WELLE X", "ZENTRIERT")
 *  - Top edge status bar (WELLE, ZEITFLUSS, GEGNER)
 *  - Bottom edge status bar (4 weapon slots, weapon status/cooldown, score, BLE status)
 *  - Full-FOV red hit flash overlay
 *
 * Performance: Each canvas is ONLY redrawn (texture.needsUpdate = true) when
 * its specific text/visibility state actually changes.
 */
export class VRHud {
  constructor(camera) {
    this.camera = camera;

    // Root HUD Rig attached directly as child of `camera`
    this.group = new THREE.Group();
    this.group.position.set(0, 0, -1.6);
    this.group.visible = false;
    this.camera.add(this.group);

    // Dirty-state cache keys so canvases never redraw unnecessarily
    this._topKey = '';
    this._bottomKey = '';
    this._bannerKey = '';
    this._lastTopDrawMs = 0;

    this._buildHitFlash();
    this._buildTopBar();
    this._buildBottomBar();
    this._buildBanner();
  }

  _createCanvasPlane(canvasW, canvasH, planeW, planeH, posY, posZ, renderOrder) {
    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(planeW, planeH), material);
    mesh.position.set(0, posY, posZ);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    this.group.add(mesh);

    return { canvas, ctx, texture, material, mesh };
  }

  _buildHitFlash() {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe81428,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0), mat);
    mesh.position.set(0, 0, 0.12);
    mesh.renderOrder = 995;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.group.add(mesh);
    this.hitFlash = { mesh, mat };
  }

  _buildTopBar() {
    // Upper edge of stereo FOV, unobtrusive yet crisp
    this.top = this._createCanvasPlane(1024, 156, 1.38, 0.21, 0.54, 0, 998);
  }

  _buildBottomBar() {
    // Lower edge of stereo FOV: weapons + cooldown/status + score + BLE status
    this.bottom = this._createCanvasPlane(1024, 172, 1.50, 0.252, -0.52, 0, 998);
  }

  _buildBanner() {
    // Large high-contrast center banner ("GETROFFEN", "SUPERHOT", "WELLE X")
    this.banner = this._createCanvasPlane(1024, 340, 1.56, 0.518, 0.04, 0.03, 1000);
    this.banner.mesh.visible = false;
  }

  /**
   * Synchronizes the 3D VR HUD 1:1 with the shared HUD state.
   */
  sync(state, visibleInVR) {
    this.group.visible = visibleInVR;
    if (!visibleInVR) return;

    // 1. Hit Flash Overlay
    const flashAlpha = Math.max(0, Math.min(0.55, (state.hitFlashOpacity || 0) * 0.45));
    this.hitFlash.mesh.visible = flashAlpha > 0.005;
    this.hitFlash.mat.opacity = flashAlpha;

    // 2. Center Banner ("GETROFFEN", "SUPERHOT", "WELLE X", ...)
    this._syncBanner(state);

    // 3. Top Status Bar (WELLE, ZEITFLUSS, GEGNER)
    this._syncTopBar(state);

    // 4. Bottom Status Bar (Waffen, Status/Cooldown, Score, BLE-Status)
    this._syncBottomBar(state);
  }

  _syncBanner(state) {
    const visible = Boolean(state.bannerVisible && state.bannerTitle);
    const title = state.bannerTitle || '';
    const sub = state.bannerSub || '';
    const key = `${visible}|${title}|${sub}`;

    if (key === this._bannerKey) return;
    this._bannerKey = key;

    this.banner.mesh.visible = visible;
    if (!visible) return;

    const { ctx, canvas, texture } = this.banner;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const isHit = title.includes('GETROFFEN');
    const isSuperhot = title.includes('SUPER');

    // High-contrast backdrop panel so text is effortlessly readable over bright walls & dark pillars
    ctx.fillStyle = isHit ? 'rgba(17, 19, 23, 0.90)' : 'rgba(255, 255, 255, 0.92)';
    ctx.fillRect(48, 26, W - 96, H - 52);

    ctx.lineWidth = 8;
    ctx.strokeStyle = isHit || isSuperhot ? '#e81428' : '#111317';
    ctx.strokeRect(48, 26, W - 96, H - 52);

    // Accent top bar
    ctx.fillStyle = '#e81428';
    ctx.fillRect(48, 26, W - 96, 14);

    // Large centered headline
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 112px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e81428';
    ctx.fillText(title, W / 2, sub ? 148 : H / 2 + 6);

    // Crisp subtitle pill
    if (sub) {
      ctx.font = '800 30px "Segoe UI", system-ui, sans-serif';
      const textWidth = Math.min(W - 180, ctx.measureText(sub).width + 56);
      const pillX = (W - textWidth) / 2;
      const pillY = 228;
      const pillH = 54;

      ctx.fillStyle = isHit ? '#e81428' : '#111317';
      ctx.fillRect(pillX, pillY, textWidth, pillH);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(sub, W / 2, pillY + pillH / 2 + 1, W - 200);
    }

    texture.needsUpdate = true;
  }

  _syncTopBar(state) {
    // Quantize timeScale slightly (5% increments) and throttle bar updates to avoid GPU texture spam
    const tsBucket = Math.round(state.timeScale * 20);
    const key = `${state.wave}|${state.enemies}|${tsBucket}`;
    if (key === this._topKey) return;

    const now = performance.now();
    const criticalKey = `${state.wave}|${state.enemies}`;
    if (criticalKey === this._topCriticalKey && now - this._lastTopDrawMs < 110) {
      return;
    }
    this._topCriticalKey = criticalKey;
    this._lastTopDrawMs = now;
    this._topKey = key;

    const { ctx, canvas, texture } = this.top;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const drawCard = (x, w) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
      ctx.fillRect(x, 12, w, H - 24);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(17, 19, 23, 0.28)';
      ctx.strokeRect(x, 12, w, H - 24);
    };

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Left Card: WELLE
    drawCard(16, 220);
    ctx.fillStyle = '#5a606d';
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('WELLE', 126, 44);
    ctx.fillStyle = '#111317';
    ctx.font = '900 62px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(state.wave), 126, 98);

    // Center Card: ZEITFLUSS
    drawCard(262, 500);
    ctx.fillStyle = '#5a606d';
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('ZEITFLUSS', 512, 42);

    // Progress bar
    const barX = 302;
    const barY = 68;
    const barW = 420;
    const barH = 20;
    ctx.fillStyle = 'rgba(17, 19, 23, 0.14)';
    ctx.fillRect(barX, barY, barW, barH);
    const fillW = Math.max(8, Math.round(barW * Math.min(1, Math.max(0.02, state.timeScale))));
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#111317');
    grad.addColorStop(1, '#e81428');
    ctx.fillStyle = grad;
    ctx.fillRect(barX, barY, fillW, barH);

    ctx.fillStyle = '#111317';
    ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${state.timeScale.toFixed(2)}x`, 512, 114);

    // Right Card: GEGNER
    drawCard(788, 220);
    ctx.fillStyle = '#5a606d';
    ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('GEGNER', 898, 44);
    ctx.fillStyle = '#e81428';
    ctx.font = '900 62px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(state.enemies), 898, 98);

    texture.needsUpdate = true;
  }

  _syncBottomBar(state) {
    const bleText = state.bleNoDataWarn
      ? 'DAYDREAM: 0 PAKETE (BONDING PRÜFEN)'
      : state.bleBadgeText || 'DAYDREAM: GETRENNT';

    const slot4Label = state.slot4Label || 'KRISTALL';
    const key = [
      state.activeWeapon,
      slot4Label,
      state.weaponState,
      state.score,
      state.bleStatus,
      bleText,
    ].join('|');

    if (key === this._bottomKey) return;
    this._bottomKey = key;

    const { ctx, canvas, texture } = this.bottom;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Row 1: 4 Weapon Slots (1:1 match with Desktop weapon strip, incl. dynamic Slot 4 pickup!)
    const labels = ['PISTOLE', 'SCHROTFLINTE', 'KATANA', slot4Label];
    const gap = 14;
    const totalW = W - 32;
    const slotW = (totalW - gap * 3) / 4;
    const slotH = 66;
    const row1Y = 12;

    ctx.textBaseline = 'middle';

    for (let i = 0; i < WEAPONS.length; i++) {
      const x = 16 + i * (slotW + gap);
      const isActive = i === state.activeWeapon;

      ctx.fillStyle = isActive ? '#111317' : 'rgba(255, 255, 255, 0.84)';
      ctx.fillRect(x, row1Y, slotW, slotH);

      ctx.lineWidth = isActive ? 4 : 2;
      ctx.strokeStyle = isActive ? '#e81428' : 'rgba(17, 19, 23, 0.22)';
      ctx.strokeRect(x, row1Y, slotW, slotH);

      // Slot number badge
      ctx.fillStyle = isActive ? '#e81428' : 'rgba(17, 19, 23, 0.14)';
      ctx.fillRect(x + 12, row1Y + 15, 36, 36);

      ctx.textAlign = 'center';
      ctx.fillStyle = isActive ? '#ffffff' : '#111317';
      ctx.font = '900 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(i + 1), x + 30, row1Y + 34);

      // Weapon name
      ctx.textAlign = 'left';
      ctx.fillStyle = isActive ? '#ffffff' : '#2c313c';
      ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(labels[i], x + 58, row1Y + 34, slotW - 68);
    }

    // Row 2: Weapon Status/Cooldown | Score | BLE Connection Status
    const row2Y = 94;
    const pillH = 60;

    const drawPill = (x, w, text, borderColor, textColor, bgColor = 'rgba(255,255,255,0.92)') => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(x, row2Y, w, pillH);
      ctx.lineWidth = 3;
      ctx.strokeStyle = borderColor;
      ctx.strokeRect(x, row2Y, w, pillH);

      ctx.textAlign = 'center';
      ctx.fillStyle = textColor;
      ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(text, x + w / 2, row2Y + pillH / 2 + 1, w - 24);
    };

    // Pill 1: Weapon Status / Cooldown
    const weaponReady = state.weaponState === 'BEREIT' || state.weaponState === 'KRISTALL BEREIT';
    drawPill(
      16,
      300,
      state.weaponState || 'BEREIT',
      weaponReady ? '#e81428' : '#d97706',
      weaponReady ? '#e81428' : '#b45309'
    );

    // Pill 2: Score
    drawPill(
      332,
      220,
      `TREFFER: ${state.score}`,
      'rgba(17, 19, 23, 0.28)',
      '#111317'
    );

    // Pill 3: BLE Connection Status (always clearly shown, highlighted if disconnected/error)
    let bleBorder = 'rgba(17, 19, 23, 0.35)';
    let bleColor = '#111317';
    let bleBg = 'rgba(255, 255, 255, 0.92)';

    if (state.bleNoDataWarn || state.bleStatus === 'reconnecting' || state.bleStatus === 'connecting') {
      bleBorder = '#d97706';
      bleColor = '#b45309';
      bleBg = 'rgba(255, 248, 235, 0.95)';
    } else if (state.bleStatus === 'connected') {
      bleBorder = '#16a34a';
      bleColor = '#15803d';
    } else if (state.bleStatus === 'error') {
      bleBorder = '#e81428';
      bleColor = '#e81428';
      bleBg = 'rgba(255, 240, 242, 0.95)';
    } else {
      // Disconnected warning in VR so user knows controller isn't paired
      bleBorder = '#e81428';
      bleColor = '#b91c1c';
      bleBg = 'rgba(255, 245, 245, 0.95)';
    }

    drawPill(568, 440, bleText, bleBorder, bleColor, bleBg);

    texture.needsUpdate = true;
  }
}
