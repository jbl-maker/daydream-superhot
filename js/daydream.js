import * as THREE from 'three';

const DAYDREAM_SERVICE_UUID = '0000fe55-0000-1000-8000-00805f9b34fb';
const DAYDREAM_CHAR_UUID = '00000001-1000-1000-8000-00805f9b34fb';
const RECONNECT_DELAYS_MS = [350, 700, 1200, 1800, 2500, 3200];
const TOUCH_CENTER = 128;
const TOUCH_NEUTRAL_RADIUS = 16; // Neutralbereich um 128 (~12.5%)

const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, -1);

function signExtend13(val) {
  return (val << 19) >> 19;
}

/**
 * Web Bluetooth driver & 20-byte packet decoder for the Google Daydream Controller.
 */
export class DaydreamController {
  constructor() {
    this.device = null;
    this.server = null;
    this.characteristic = null;
    this.connected = false;
    this.status = 'disconnected'; // 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error'

    // Reconnect management (e.g. Android Chrome WebXR transition hiccups)
    this._intentionalDisconnect = false;
    this._reconnecting = false;
    this._reconnectAttempts = 0;
    this._reconnectTimer = null;

    // Decoded state
    this.rawQuaternion = new THREE.Quaternion();
    this.controllerYawOffset = 0;
    this.recenterQuaternion = new THREE.Quaternion();
    this.quaternion = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this.gyro = new THREE.Vector3();
    this.accel = new THREE.Vector3();
    this.angularSpeed = 0;

    // Raw touchpad [0..255], normalized [0..1], and centered analog [-1..1]
    this.isTouching = false;
    this.rawTouchX = 0;
    this.rawTouchY = 0;
    this.touchX = 0;
    this.touchY = 0;
    this.padX = 0; // -1 = links, +1 = rechts
    this.padY = 0; // +1 = oben/vorwärts, -1 = unten/rückwärts

    // Buttons & Debug telemetry
    this.buttons = {
      click: false,
      home: false,
      app: false,
      volDown: false,
      volUp: false,
    };
    this._prevButtons = { ...this.buttons };
    this.rawButtonsMask = 0;
    this.packetCount = 0;
    this.lastByteLength = 0;
    this.lastButtonName = '—';
    this.connectedAt = 0;
    this.noDataWarning = false;
    this._noDataWatchdog = null;

    // Swipe dash tracking
    this._touchHistory = [];
    this._lastSwipeTime = 0;
    this._needsInitialRecenter = true;

    // Pending edge-triggered input flags (consumed cleanly inside the main/WebXR frame loop)
    this.pendingEvents = {
      trigger: false,
      volUp: false,
      volDown: false,
      app: false,
      home: false,
      swipeDashDir: 0,
    };

    // Callbacks (optional; drained synchronously via flushEvents() inside the game loop)
    this.onConnectionChange = null;
    this.onStatusChange = null;
    this.onTrigger = null;
    this.onVolUp = null;
    this.onVolDown = null;
    this.onApp = null;
    this.onHome = null;
    this.onSwipeDash = null;

    // Scratch vectors/quaternions to avoid per-packet GC
    this._axis = new THREE.Vector3();
    this._tmpFwd = new THREE.Vector3();
    this._prevQuat = new THREE.Quaternion();
    this._lastPacketTime = 0;

    this._onCharacteristicValueChanged = this._onCharacteristicValueChanged.bind(this);
    this._onDisconnected = this._onDisconnected.bind(this);
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && Boolean(navigator.bluetooth);
  }

  _emitStatus(status, detail = '') {
    this.status = status;
    if (this.onStatusChange) {
      this.onStatusChange(status, detail);
    }
    if (this.onConnectionChange) {
      this.onConnectionChange(status === 'connected', detail);
    }
  }

  _clearReconnectTimer() {
    if (this._reconnectTimer !== null) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  _clearNoDataWatchdog() {
    if (this._noDataWatchdog !== null) {
      clearTimeout(this._noDataWatchdog);
      this._noDataWatchdog = null;
    }
  }

  _cleanupCharacteristic() {
    this._clearNoDataWatchdog();
    if (this.characteristic) {
      try {
        this.characteristic.removeEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
      } catch (_) {}
      this.characteristic = null;
    }
  }

  async connect() {
    if (!DaydreamController.isSupported()) {
      const msg = 'Web Bluetooth wird nicht unterstützt (nutze Android/Desktop Chrome über HTTPS oder localhost).';
      this._emitStatus('error', msg);
      throw new Error(msg);
    }

    this._clearReconnectTimer();
    this._reconnecting = false;
    this._reconnectAttempts = 0;
    this._intentionalDisconnect = false;
    this._emitStatus('connecting', 'Geräteauswahl geöffnet…');

    let device;
    try {
      device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [DAYDREAM_SERVICE_UUID],
      });
    } catch (err) {
      if (err && (err.name === 'NotFoundError' || err.name === 'AbortError')) {
        this._emitStatus('disconnected', 'Getrennt');
      } else {
        this._emitStatus('error', err?.message || 'Bluetooth-Scan fehlgeschlagen');
      }
      throw err;
    }

    // Detach listener from any previously paired device
    if (this.device && this.device !== device) {
      try {
        this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      } catch (_) {}
    }

    this.device = device;
    device.removeEventListener('gattserverdisconnected', this._onDisconnected);
    device.addEventListener('gattserverdisconnected', this._onDisconnected);

    try {
      await this._connectGatt(device, false);
    } catch (err) {
      this.connected = false;
      const hint =
        err && err.name === 'NotFoundError'
          ? 'Dienst 0xFE55 nicht gefunden – bitte Daydream Controller auswählen'
          : err?.message || 'GATT-Verbindung fehlgeschlagen';
      this._emitStatus('error', hint);
      throw new Error(hint);
    }
  }

  async _connectGatt(device, isReconnect = false) {
    this._cleanupCharacteristic();

    const server = await device.gatt.connect();
    this.server = server;

    const service = await server.getPrimaryService(DAYDREAM_SERVICE_UUID);
    const characteristic = await service.getCharacteristic(DAYDREAM_CHAR_UUID);
    this.characteristic = characteristic;

    // Bind listener BEFORE and AFTER startNotifications (using returned characteristic if distinct)
    characteristic.removeEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
    characteristic.addEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);

    const startedChar = await characteristic.startNotifications();
    if (startedChar && startedChar !== characteristic) {
      characteristic.removeEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
      this.characteristic = startedChar;
      startedChar.removeEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
      startedChar.addEventListener('characteristicvaluechanged', this._onCharacteristicValueChanged);
    }

    this.connected = true;
    this._reconnecting = false;
    this._reconnectAttempts = 0;
    this._clearReconnectTimer();
    if (!isReconnect) {
      this._needsInitialRecenter = true;
      this.packetCount = 0;
      this.lastButtonName = '—';
    }
    this.connectedAt = performance.now();
    this.noDataWarning = false;
    this._lastPacketTime = this.connectedAt;

    // Watchdog: if connected for 1.8s without a single packet (Android Chrome/Bonding quirk),
    // re-trigger startNotifications() once and surface a clear debug hint if still silent.
    const countAtConnect = this.packetCount;
    this._clearNoDataWatchdog();
    this._noDataWatchdog = setTimeout(async () => {
      this._noDataWatchdog = null;
      if (!this.connected || this.packetCount > countAtConnect || !this.characteristic) return;
      try {
        await this.characteristic.startNotifications();
      } catch (_) {}
      setTimeout(() => {
        if (this.connected && this.packetCount === countAtConnect) {
          this.noDataWarning = true;
        }
      }, 1200);
    }, 1800);

    this._emitStatus('connected', device.name || 'Daydream Controller');
  }

  /**
   * Safety hook (e.g. right after entering WebXR VR mode) to re-establish GATT
   * if Android Chrome dropped the connection during the session transition.
   */
  ensureConnected() {
    if (this.connected || this._reconnecting || this._intentionalDisconnect || !this.device) {
      return;
    }
    if (!this.device.gatt || !this.device.gatt.connected) {
      this._reconnectAttempts = 0;
      this._scheduleReconnect();
    }
  }

  disconnect() {
    this._intentionalDisconnect = true;
    this._reconnecting = false;
    this._clearReconnectTimer();
    this._cleanupCharacteristic();

    if (this.device && this.device.gatt && this.device.gatt.connected) {
      this.device.gatt.disconnect();
    }
    this._resetLiveInput();
    this.connected = false;
    this._emitStatus('disconnected', 'Getrennt');
  }

  _resetLiveInput() {
    this.isTouching = false;
    this.padX = 0;
    this.padY = 0;
    this.angularSpeed = 0;
    this._touchHistory.length = 0;
  }

  _onDisconnected() {
    this.connected = false;
    this._cleanupCharacteristic();
    this._resetLiveInput();

    if (this._intentionalDisconnect || !this.device) {
      this._emitStatus('disconnected', 'Getrennt');
      return;
    }

    // Unexpected disconnect (e.g. switching to WebXR VR on Android Chrome) -> auto-reconnect
    if (!this._reconnecting) {
      this._reconnectAttempts = 0;
      this._scheduleReconnect();
    }
  }

  _scheduleReconnect() {
    if (this._intentionalDisconnect || !this.device) {
      this._reconnecting = false;
      this._emitStatus('disconnected', 'Getrennt');
      return;
    }

    if (this._reconnectAttempts >= RECONNECT_DELAYS_MS.length) {
      this._reconnecting = false;
      this._emitStatus('error', 'Verbindung verloren (Reconnect fehlgeschlagen)');
      return;
    }

    this._reconnecting = true;
    const attemptIndex = this._reconnectAttempts;
    const delayMs = RECONNECT_DELAYS_MS[attemptIndex];
    this._reconnectAttempts++;

    this._emitStatus(
      'reconnecting',
      `Reconnect ${this._reconnectAttempts}/${RECONNECT_DELAYS_MS.length}…`
    );

    this._clearReconnectTimer();
    this._reconnectTimer = setTimeout(async () => {
      this._reconnectTimer = null;
      if (this._intentionalDisconnect || !this.device || this.connected) {
        return;
      }
      try {
        await this._connectGatt(this.device, true);
      } catch (_) {
        this._scheduleReconnect();
      }
    }, delayMs);
  }

  /**
   * Calibrates ONLY the controller's horizontal yaw offset (`controllerYawOffset`)
   * so its forward vector (laser & touchpad movement axis) aligns with `targetYawRad`.
   */
  recenter(targetYawRad = 0) {
    this._tmpFwd.copy(FORWARD).applyQuaternion(this.rawQuaternion);
    this._tmpFwd.y = 0;
    if (this._tmpFwd.lengthSq() < 1e-6) {
      return;
    }
    this._tmpFwd.normalize();
    const rawYaw = Math.atan2(-this._tmpFwd.x, -this._tmpFwd.z);
    this.controllerYawOffset = targetYawRad - rawYaw;
    this.recenterQuaternion.setFromAxisAngle(UP, this.controllerYawOffset);
    this.quaternion.copy(this.recenterQuaternion).multiply(this.rawQuaternion);
    this.euler.setFromQuaternion(this.quaternion, 'YXZ');
  }

  /**
   * Decodes the 20-byte Google Daydream BLE notification packet.
   */
  _onCharacteristicValueChanged(event) {
    const data = event.target.value;
    if (!data) return;

    this.packetCount++;
    this.lastByteLength = data.byteLength;
    this.noDataWarning = false;
    if (data.byteLength < 19) return;

    const now = performance.now();
    const dt = Math.max(0.001, (now - this._lastPacketTime) / 1000);
    this._lastPacketTime = now;

    // 1. Orientation (3x 13-bit signed axis-angle rotation vector)
    const b1 = data.getUint8(1);
    const b2 = data.getUint8(2);
    const b3 = data.getUint8(3);
    const b4 = data.getUint8(4);
    const b5 = data.getUint8(5);
    const b6 = data.getUint8(6);

    const xOri = signExtend13(((b1 & 0x03) << 11) | ((b2 & 0xff) << 3) | ((b3 & 0xe0) >> 5)) * ((2 * Math.PI) / 4095.0);
    const yOri = signExtend13(((b3 & 0x1f) << 8) | (b4 & 0xff)) * ((2 * Math.PI) / 4095.0);
    const zOri = signExtend13(((b5 & 0xff) << 5) | ((b6 & 0xf8) >> 3)) * ((2 * Math.PI) / 4095.0);

    this._prevQuat.copy(this.rawQuaternion);
    this._axis.set(xOri, yOri, zOri);
    const angle = this._axis.length();
    if (angle > 1e-5) {
      this._axis.divideScalar(angle);
      this.rawQuaternion.setFromAxisAngle(this._axis, angle);
    } else {
      this.rawQuaternion.identity();
    }

    if (this._needsInitialRecenter) {
      this._needsInitialRecenter = false;
      this.recenter(0);
    }

    this.quaternion.copy(this.recenterQuaternion).multiply(this.rawQuaternion);
    this.euler.setFromQuaternion(this.quaternion, 'YXZ');

    // 2. Accelerometer (3x 13-bit signed) & Gyroscope (3x 13-bit signed)
    const b7 = data.getUint8(7);
    const b8 = data.getUint8(8);
    const b9 = data.getUint8(9);
    const b10 = data.getUint8(10);
    const b11 = data.getUint8(11);
    const b12 = data.getUint8(12);
    const b13 = data.getUint8(13);
    const b14 = data.getUint8(14);
    const b15 = data.getUint8(15);
    const b16 = data.getUint8(16);

    const accScale = (8.0 * 9.8) / 4095.0;
    const xAcc = signExtend13(((b6 & 0x07) << 10) | ((b7 & 0xff) << 2) | ((b8 & 0xc0) >> 6)) * accScale;
    const yAcc = signExtend13(((b8 & 0x3f) << 7) | ((b9 & 0xfe) >> 1)) * accScale;
    const zAcc = signExtend13(((b9 & 0x01) << 12) | ((b10 & 0xff) << 4) | ((b11 & 0xf0) >> 4)) * accScale;
    this.accel.set(xAcc, yAcc, zAcc);

    const gyroScale = ((2048.0 / 180.0) * Math.PI) / 4095.0;
    const xGyro = signExtend13(((b11 & 0x0f) << 9) | ((b12 & 0xff) << 1) | ((b13 & 0x80) >> 7)) * gyroScale;
    const yGyro = signExtend13(((b13 & 0x7f) << 6) | ((b14 & 0xfc) >> 2)) * gyroScale;
    const zGyro = signExtend13(((b14 & 0x03) << 11) | ((b15 & 0xff) << 3) | ((b16 & 0xe0) >> 5)) * gyroScale;
    this.gyro.set(xGyro, yGyro, zGyro);

    // Combine gyro magnitude & quaternion delta for reliable angular velocity
    const qDelta = this._prevQuat.angleTo(this.rawQuaternion) / dt;
    this.angularSpeed = Math.max(this.gyro.length(), qDelta);

    // 3. Analog Touchpad X / Y (8-bit unsigned each, 0/0 = nicht berührt, ~128 = Mitte)
    const b17 = data.getUint8(17);
    const b18 = data.getUint8(18);

    const rawX = ((b16 & 0x1f) << 3) | ((b17 & 0xe0) >> 5);
    const rawY = ((b17 & 0x1f) << 3) | ((b18 & 0xe0) >> 5);

    this.rawTouchX = rawX;
    this.rawTouchY = rawY;
    this.isTouching = rawX !== 0 || rawY !== 0;

    if (this.isTouching) {
      this.touchX = rawX / 255.0;
      this.touchY = rawY / 255.0;

      // Offset relativ zur Mitte (128): oben (rawY < 128) = +vorwärts, rechts (rawX > 128) = +rechts
      const dxRaw = rawX - TOUCH_CENTER;
      const dyRaw = TOUCH_CENTER - rawY;
      const distRaw = Math.hypot(dxRaw, dyRaw);

      if (distRaw <= TOUCH_NEUTRAL_RADIUS) {
        this.padX = 0;
        this.padY = 0;
      } else {
        const scaled = Math.min(1, (distRaw - TOUCH_NEUTRAL_RADIUS) / (127 - TOUCH_NEUTRAL_RADIUS));
        this.padX = (dxRaw / distRaw) * scaled;
        this.padY = (dyRaw / distRaw) * scaled;
      }

      this._detectSwipeDash(now, dxRaw / 127.0, dyRaw / 127.0);
    } else {
      this.touchX = 0;
      this.touchY = 0;
      this.padX = 0;
      this.padY = 0;
      this._touchHistory.length = 0;
    }

    // 4. Button bits (Byte 18 low 5 bits: 0x01 Click, 0x02 Home, 0x04 App, 0x08 Vol-, 0x10 Vol+)
    this.rawButtonsMask = b18 & 0x1f;
    this.buttons.click = (b18 & 0x01) !== 0;
    this.buttons.home = (b18 & 0x02) !== 0;
    this.buttons.app = (b18 & 0x04) !== 0;
    this.buttons.volDown = (b18 & 0x08) !== 0;
    this.buttons.volUp = (b18 & 0x10) !== 0;

    // Edge-triggered button flags (pure state storage; no scene/DOM work in BLE callback)
    if (this.buttons.click && !this._prevButtons.click) {
      this.lastButtonName = 'CLICK';
      this.pendingEvents.trigger = true;
    }
    if (this.buttons.volUp && !this._prevButtons.volUp) {
      this.lastButtonName = 'VOL+';
      this.pendingEvents.volUp = true;
    }
    if (this.buttons.volDown && !this._prevButtons.volDown) {
      this.lastButtonName = 'VOL-';
      this.pendingEvents.volDown = true;
    }
    if (this.buttons.app && !this._prevButtons.app) {
      this.lastButtonName = 'APP';
      this.pendingEvents.app = true;
    }
    if (this.buttons.home && !this._prevButtons.home) {
      this.lastButtonName = 'HOME';
      this.pendingEvents.home = true;
    }

    this._prevButtons.click = this.buttons.click;
    this._prevButtons.home = this.buttons.home;
    this._prevButtons.app = this.buttons.app;
    this._prevButtons.volDown = this.buttons.volDown;
    this._prevButtons.volUp = this.buttons.volUp;
  }

  _detectSwipeDash(nowMs, rawPadX, rawPadY) {
    this._touchHistory.push({ t: nowMs, x: rawPadX, y: rawPadY });

    // Keep only last 170ms of samples
    while (this._touchHistory.length > 0 && nowMs - this._touchHistory[0].t > 170) {
      this._touchHistory.shift();
    }

    if (nowMs - this._lastSwipeTime < 650 || this._touchHistory.length < 3) {
      return;
    }

    const first = this._touchHistory[0];
    const dtSec = (nowMs - first.t) / 1000;
    if (dtSec < 0.035) return;

    const dx = rawPadX - first.x;
    const dy = rawPadY - first.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);
    const speedX = absDx / dtSec;

    // Very fast mostly-horizontal swipe triggers a crisp lateral evade dash
    if (absDx >= 0.72 && absDx > absDy * 1.45 && speedX >= 4.2) {
      this._lastSwipeTime = nowMs;
      this._touchHistory.length = 0;
      const dirSign = Math.sign(dx);
      this.lastButtonName = dirSign > 0 ? 'SWIPE→' : 'SWIPE←';
      this.pendingEvents.swipeDashDir = dirSign;
    }
  }

  /**
   * Drains queued edge-triggered button & swipe events once per animation/XR frame.
   */
  flushEvents() {
    const ev = this.pendingEvents;
    if (ev.trigger) {
      ev.trigger = false;
      if (this.onTrigger) this.onTrigger();
    }
    if (ev.volUp) {
      ev.volUp = false;
      if (this.onVolUp) this.onVolUp();
    }
    if (ev.volDown) {
      ev.volDown = false;
      if (this.onVolDown) this.onVolDown();
    }
    if (ev.app) {
      ev.app = false;
      if (this.onApp) this.onApp();
    }
    if (ev.home) {
      ev.home = false;
      if (this.onHome) this.onHome();
    }
    if (ev.swipeDashDir !== 0) {
      const dir = ev.swipeDashDir;
      ev.swipeDashDir = 0;
      if (this.onSwipeDash) this.onSwipeDash(dir);
    }
  }

  getDebugSummary() {
    if (this.noDataWarning && this.packetCount === 0) {
      return 'PKT: 0 – Keine Daten! Controller in Android-Bluetooth koppeln (Bonding) & Taste drücken';
    }
    const yawDeg = Math.round(THREE.MathUtils.radToDeg(this.euler.y));
    const padStr = this.isTouching ? `${this.rawTouchX},${this.rawTouchY}` : '—';
    return `PKT: ${this.packetCount} | PAD: ${padStr} | TASTE: ${this.lastButtonName} | YAW: ${yawDeg}°`;
  }
}
