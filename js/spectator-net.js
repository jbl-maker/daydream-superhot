/**
 * Lightweight PeerJS WebRTC networking for SUPERHOT VR Spectator Mode.
 * Zero custom backend required (uses PeerJS public signaling server via CDN).
 */

const ROOM_PREFIX = 'superhot-vr-dd-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}

/**
 * Host broadcaster (runs on Pixel 9 Pro / Desktop host).
 * Broadcasts compact ~28 Hz snapshots over fast unreliable WebRTC DataChannels
 * ONLY when at least one Spectator is connected.
 */
export class SpectatorHost {
  constructor() {
    this.roomCode = generateRoomCode();
    this.peer = null;
    this.connections = new Set();
    this.ready = false;
    this.lastSendMs = 0;
    this.sendIntervalMs = 35; // ~28.5 Hz

    this.onStatusChange = null;
  }

  start() {
    if (typeof window === 'undefined' || typeof window.Peer === 'undefined') {
      this._notify('unavailable', 'PeerJS CDN nicht geladen');
      return;
    }

    this._initPeer(0);
  }

  _initPeer(retryCount) {
    this._cleanupPeer();
    const peerId = `${ROOM_PREFIX}${this.roomCode}`;
    this._notify('connecting', `Raum ${this.roomCode} wird geöffnet…`);

    try {
      const peer = new window.Peer(peerId, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        this.ready = true;
        this._notify('ready', `Bereit (${this.connections.size} Zuschauer)`);
      });

      peer.on('connection', (conn) => {
        this._handleIncomingConnection(conn);
      });

      peer.on('disconnected', () => {
        // Reconnect signaling cleanly if temporary network hiccup
        if (this.peer && !this.peer.destroyed) {
          setTimeout(() => {
            try {
              this.peer?.reconnect();
            } catch (_) {}
          }, 1500);
        }
      });

      peer.on('error', (err) => {
        if (err && err.type === 'unavailable-id' && retryCount < 3) {
          // Rare room code collision -> generate a fresh 4-char code
          this.roomCode = generateRoomCode();
          this._initPeer(retryCount + 1);
          return;
        }
        this._notify('error', err?.type || 'Signaling-Fehler');
      });
    } catch (err) {
      this._notify('error', err?.message || 'WebRTC-Init fehlgeschlagen');
    }
  }

  _handleIncomingConnection(conn) {
    const onOpen = () => {
      this.connections.add(conn);
      this._notify('ready', `${this.connections.size} Zuschauer verbunden`);
    };

    const onClose = () => {
      this.connections.delete(conn);
      this._notify('ready', `Bereit (${this.connections.size} Zuschauer)`);
    };

    conn.on('open', onOpen);
    conn.on('close', onClose);
    conn.on('error', onClose);
    if (conn.open) onOpen();
  }

  hasSpectators() {
    return this.connections.size > 0;
  }

  /**
   * Sends a state snapshot if the 25–30 Hz interval has elapsed and spectators exist.
   * Skips sends on congested DataChannels (`bufferedAmount > 32 KB`) to avoid VR stutter.
   */
  maybeBroadcast(nowMs, buildPayloadFn) {
    if (this.connections.size === 0) return;
    if (nowMs - this.lastSendMs < this.sendIntervalMs) return;
    this.lastSendMs = nowMs;

    const payload = buildPayloadFn();
    for (const conn of this.connections) {
      if (!conn.open) continue;
      const dc = conn.dataChannel;
      if (dc && dc.bufferedAmount > 32768) {
        // Drop frame rather than queuing stale latency on slow Wi-Fi
        continue;
      }
      try {
        conn.send(payload);
      } catch (_) {}
    }
  }

  _cleanupPeer() {
    this.ready = false;
    for (const conn of this.connections) {
      try {
        conn.close();
      } catch (_) {}
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {}
      this.peer = null;
    }
  }

  _notify(status, text) {
    if (this.onStatusChange) {
      this.onStatusChange(status, text, this.roomCode, this.connections.size);
    }
  }
}

/**
 * Spectator receiver (runs on TV / Laptop at `?spectator=1`).
 * Connects via fast unordered/unreliable WebRTC DataChannel (`reliable: false`).
 */
export class SpectatorClient {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.connected = false;
    this.roomCode = '';

    this.onStatusChange = null;
    this.onSnapshot = null;
  }

  connect(rawCode) {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      this._notify('error', 'Bitte genau 4 Zeichen eingeben.');
      return;
    }
    if (typeof window === 'undefined' || typeof window.Peer === 'undefined') {
      this._notify('error', 'PeerJS konnte nicht geladen werden (Internetverbindung prüfen).');
      return;
    }

    this.disconnect();
    this.roomCode = code;
    this._notify('connecting', `Verbinde mit Raum ${code}…`);

    const peer = new window.Peer(undefined, { debug: 0 });
    this.peer = peer;

    let openTimeout = setTimeout(() => {
      if (!this.connected) {
        this._notify('error', `Raum ${code} antwortet nicht. Code prüfen & VR-Host offen lassen.`);
      }
    }, 10000);

    const clearTimer = () => {
      if (openTimeout) {
        clearTimeout(openTimeout);
        openTimeout = null;
      }
    };

    peer.on('open', () => {
      const targetId = `${ROOM_PREFIX}${code}`;
      const conn = peer.connect(targetId, {
        reliable: false, // Unordered, maxRetransmits=0 -> minimal latency, no head-of-line stalls
        serialization: 'json',
      });
      this.conn = conn;

      conn.on('open', () => {
        clearTimer();
        this.connected = true;
        this._notify('connected', `Verbunden mit Raum ${code}`);
      });

      conn.on('data', (data) => {
        if (data && typeof data === 'object' && this.onSnapshot) {
          this.onSnapshot(data);
        }
      });

      conn.on('close', () => {
        clearTimer();
        const wasConn = this.connected;
        this.connected = false;
        this._notify('disconnected', wasConn ? 'Verbindung zum VR-Host beendet.' : 'Verbindung geschlossen.');
      });

      conn.on('error', (err) => {
        clearTimer();
        this.connected = false;
        this._notify('error', `WebRTC-Fehler: ${err?.message || err?.type || 'Unbekannt'}`);
      });
    });

    peer.on('error', (err) => {
      clearTimer();
      this.connected = false;
      const msg =
        err && err.type === 'peer-unavailable'
          ? `Raum ${code} nicht gefunden. Ist das VR-Spiel gestartet?`
          : `Verbindungsfehler (${err?.type || err?.message || 'WebRTC'})`;
      this._notify('error', msg);
    });
  }

  disconnect() {
    this.connected = false;
    if (this.conn) {
      try {
        this.conn.close();
      } catch (_) {}
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch (_) {}
      this.peer = null;
    }
  }

  _notify(status, text) {
    if (this.onStatusChange) {
      this.onStatusChange(status, text);
    }
  }
}
