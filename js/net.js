// ====================================================================================================
// ELAH WARRIOR — Real-Time Multiplayer Network Client (RFC 6455 WebSockets)
// Phase 8: clients send sequenced intents only. Damage, HP, cooldowns,
// ranges, enemy simulation and victory/defeat are server-decided; this
// client never sends dmg/hp claims. Online is disabled by default
// (js/features.js) — ?online=1 is a local-dev opt-in, not a launch switch.
// ====================================================================================================

class NetworkClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.playerId = null;
    this.room = null;
    this.isMultiplayer = false;
    this.isHost = false;
    this.isPvP = false;
    this.isCoop = false;
    this.peers = new Map();
    this.listeners = new Map();
    this.lastStateSend = 0;
    this.stateSendRate = 1 / 25; // 25 updates/sec
    // Storage can throw (private mode, disabled cookies/storage): a
    // throw here would fail the whole module import, not just online.
    const read = (store, key) => { try { return store.getItem(key); } catch { return null; } };
    this.name = read(localStorage, 'elah_mp_name') || 'Warrior';
    this.onDisconnect = null;
    // Monotonic intent sequence, persisted for the tab session so a
    // reconnect/resume cannot replay already-applied actions. Bounded:
    // a corrupt '1e999' would otherwise pin seq at Infinity (JSON null).
    const storedSeq = Number(read(sessionStorage, 'elah_mp_seq') || 0);
    this.seq = Number.isFinite(storedSeq) && storedSeq > 0 ? Math.min(Math.floor(storedSeq), 1e9) : 0;
    const idSet = (key) => {
      try {
        const v = JSON.parse(read(localStorage, key) || '[]');
        return new Set(Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length <= 64).slice(-200) : []);
      } catch { return new Set(); }
    };
    this.blocked = idSet('elah_mp_blocked');
    this.muted = idSet('elah_mp_muted');
  }

  adoptSeq(lastSeq) {
    if (Number.isInteger(lastSeq) && lastSeq > this.seq) {
      this.seq = Math.min(lastSeq, 1e9);
      try { sessionStorage.setItem('elah_mp_seq', String(this.seq)); } catch { /* private mode */ }
    }
  }

  nextSeq() {
    this.seq += 1;
    try { sessionStorage.setItem('elah_mp_seq', String(this.seq)); } catch { /* private mode */ }
    return this.seq;
  }

  on(event, cb) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(cb);
  }

  off(event, cb) {
    if (!this.listeners.has(event)) return;
    this.listeners.set(event, this.listeners.get(event).filter(f => f !== cb));
  }

  emit(event, data) {
    const cbs = this.listeners.get(event);
    if (cbs) cbs.forEach(cb => { try { cb(data); } catch (e) { console.error('NET listener err:', e); } });
  }

  connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    // Share one in-flight attempt: resolving early while CONNECTING let
    // lobby actions (create/join) send into a not-yet-open socket and
    // vanish silently (Phase 10 two-client run).
    if (this._connectPromise) return this._connectPromise;
    this._connectPromise = (async () => {
      // Guest session first: the server requires the HttpOnly session
      // cookie on the WebSocket upgrade (Phase 7). No token in JS.
      const sessionRes = await fetch('/api/session', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-ELAH-Client': '1' },
        body: '{}',
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
      });
      if (!sessionRes.ok) throw new Error('Online session unavailable');
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${location.host}/ws`;
      await new Promise((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        this.ws = ws;
        // A socket that closes/errors before opening (or a black-holed
        // connection) must settle this promise: an unsettled attempt is
        // cached in _connectPromise and every later lobby action would
        // hang on it forever instead of retrying.
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return; settled = true;
          try { ws.close(); } catch { /* already gone */ }
          reject(new Error('Online connection timed out'));
        }, 10000);
        const fail = (err) => { if (!settled) { settled = true; clearTimeout(timer); reject(err); } };
        ws.onopen = () => {
          if (settled) return; settled = true; clearTimeout(timer);
          this.connected = true;
          this.emit('connected');
          resolve();
        };
        ws.onmessage = (evt) => {
          try {
            if (typeof evt.data !== 'string' || evt.data.length > 32768) return;
            const msg = JSON.parse(evt.data);
            if (!msg || typeof msg.type !== 'string') return;
            this.handleMessage(msg);
          } catch (e) {
            console.error('Failed to parse WS msg:', e);
          }
        };
        ws.onclose = () => {
          fail(new Error('Online connection closed'));
          if (this.ws !== ws) return; // stale socket: a newer attempt owns state
          const wasConnected = this.connected;
          this.connected = false;
          // Keep room/playerId: the server holds the slot for a grace
          // window and resume_room rebinds it with a snapshot.
          this.emit('disconnected');
          if (wasConnected && this.onDisconnect) { try { this.onDisconnect(); } catch { /* noop */ } }
        };
        ws.onerror = (err) => { fail(err instanceof Error ? err : new Error('Online connection failed')); };
      });
    })();
    // Clear on settle so a later reconnect starts a fresh attempt.
    this._connectPromise.then(
      () => { this._connectPromise = null; },
      () => { this._connectPromise = null; },
    );
    return this._connectPromise;
  }

  send(msg) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  applyRoom(room) {
    if (!room) return false;
    // Stale snapshots (older room revision) never regress lobby state.
    if (this.room && room.code === this.room.code && Number.isInteger(room.revision) &&
        Number.isInteger(this.room.revision) && room.revision < this.room.revision) return false;
    this.room = room;
    this.isHost = room.hostId === this.playerId;
    this.isPvP = room.mode === 'pvp';
    this.isCoop = room.mode === 'coop' || room.mode === 'coop-endless';
    this.isCoopEndless = room.mode === 'coop-endless';
    return true;
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'room_list': this.emit('room_list', msg.rooms); break;
      case 'room_joined':
        this.playerId = msg.playerId;
        this.adoptSeq(msg.lastSeq);
        this.isMultiplayer = true;
        this.applyRoom(msg.room);
        this.emit('room_joined', msg.room);
        break;
      case 'room_resumed':
        this.playerId = msg.playerId;
        this.adoptSeq(msg.lastSeq ?? msg.snapshot?.lastSeq);
        this.isMultiplayer = true;
        this.applyRoom(msg.room);
        this.emit('room_resumed', msg);
        break;
      case 'player_joined': if (this.applyRoom(msg.room)) this.emit('player_joined', msg); break;
      case 'player_left': if (this.applyRoom(msg.room)) this.emit('player_left', msg); break;
      case 'player_disconnected': if (this.applyRoom(msg.room)) this.emit('player_disconnected', msg); break;
      case 'player_reconnected': if (this.applyRoom(msg.room)) this.emit('player_reconnected', msg); break;
      case 'host_changed': if (this.applyRoom(msg.room)) this.emit('host_changed', msg); break;
      case 'lobby_updated': if (this.applyRoom(msg.room)) this.emit('lobby_updated', msg.room); break;
      case 'game_started': this.adoptSeq(msg.lastSeq ?? msg.snapshot?.lastSeq); if (this.applyRoom(msg.room)) this.emit('game_started', msg); break;
      case 'seq_resync': this.adoptSeq(msg.lastSeq); break;
      case 'error': this.emit('error', msg.message); break;
      case 'state': this.emit('peer_state', msg); break;
      case 'attack': this.emit('peer_attack', msg); break;
      case 'shoot_projectile': this.emit('peer_projectile', msg); break;
      case 'spirit': this.emit('peer_spirit', msg); break;
      case 'correction': this.emit('correction', msg); break;
      case 'player_damaged': this.emit('player_damaged', msg); break;
      case 'player_died': this.emit('player_died', msg); break;
      case 'player_respawned': this.emit('player_respawned', msg); break;
      case 'pvp_victory': this.emit('pvp_victory', msg); break;
      case 'chat':
        if (!this.blocked.has(msg.senderId) && !this.muted.has(msg.senderId)) this.emit('chat', msg);
        break;
      case 'boss_damaged': this.emit('boss_damaged', msg); break;
      case 'room_left':
        this.room = null;
        this.isMultiplayer = false;
        this.emit('room_left', msg);
        break;
      case 'coop_victory': this.emit('coop_victory', msg); break;
      case 'coop_defeat': this.emit('coop_defeat', msg); break;
      case 'server_wave_spawn': this.emit('server_wave_spawn', msg); break;
      case 'enemy_state': this.emit('enemy_state', msg); break;
      case 'enemy_died': this.emit('enemy_died', msg); break;
      case 'enemy_damaged': this.emit('enemy_damaged', msg); break;
      case 'wave_cleared': this.emit('wave_cleared', msg); break;
      case 'server_boss_spawn': this.emit('server_boss_spawn', msg); break;
      case 'report_received': this.emit('report_received', msg); break;
      case 'blessing_choices': this.emit('blessing_choices', msg); break;
      case 'blessing_chosen': this.emit('blessing_chosen', msg); break;
      case 'player_revived': this.emit('player_revived', msg); break;
    }
  }

  // Lobby actions wait for the socket: a click that lands while the
  // session/WebSocket is still connecting must not vanish silently.
  async _sendWhenConnected(msg) {
    try { await this.connect(); }
    catch { this.emit('error', 'Could not connect — check your connection and try again.'); return; }
    this.send(msg);
  }

  listRooms() { this._sendWhenConnected({ type: 'list_rooms' }); }

  createRoom(name, mode = 'coop', level = 1, hero = 'david', visibility = 'private') {
    this.name = name;
    try { localStorage.setItem('elah_mp_name', name); } catch { /* private mode */ }
    this._sendWhenConnected({ type: 'create_room', name, mode, level, hero, visibility });
  }

  joinRoom(code, name, hero = 'david') {
    this.name = name;
    try { localStorage.setItem('elah_mp_name', name); } catch { /* private mode */ }
    this._sendWhenConnected({ type: 'join_room', code, name, hero });
  }

  resumeRoom(code, name, hero = 'david') {
    this._sendWhenConnected({ type: 'resume_room', code, name, hero });
  }

  updateLobby(updates) { this._sendWhenConnected({ type: 'update_lobby', ...updates }); }
  startGame() { this._sendWhenConnected({ type: 'start_game' }); }

  leaveRoom() {
    this.send({ type: 'leave_room' });
    this.room = null;
    this.isMultiplayer = false;
    this.peers.clear();
  }

  _saveModerationLists() {
    try {
      localStorage.setItem('elah_mp_blocked', JSON.stringify([...this.blocked].slice(-200)));
      localStorage.setItem('elah_mp_muted', JSON.stringify([...this.muted].slice(-200)));
    } catch { /* noop */ }
  }
  blockPlayer(playerId) { this.blocked.add(playerId); this._saveModerationLists(); }
  unblockPlayer(playerId) { this.blocked.delete(playerId); this._saveModerationLists(); }
  mutePlayer(playerId) { this.muted.add(playerId); this._saveModerationLists(); }
  unmutePlayer(playerId) { this.muted.delete(playerId); this._saveModerationLists(); }

  reportPlayer(targetId, reason = 'griefing') {
    this.send({ type: 'report_player', targetId, reason });
  }

  // Real-time intents (sequenced; server decides outcomes)
  sendState(pos, yaw, anim) {
    const t = performance.now() / 1000;
    if (t - this.lastStateSend < this.stateSendRate) return;
    this.lastStateSend = t;
    this.send({
      type: 'state',
      seq: this.nextSeq(),
      pos: [+(pos.x.toFixed(2)), +(pos.y.toFixed(2)), +(pos.z.toFixed(2))],
      yaw: +(yaw.toFixed(3)),
      anim,
    });
  }

  sendAttack(atkType) {
    this.send({ type: 'attack', seq: this.nextSeq(), atkType });
  }

  sendProjectile(kind, dir) {
    this.send({
      type: 'shoot_projectile',
      seq: this.nextSeq(),
      kind,
      dir: [+(dir.x.toFixed(3)), +(dir.y.toFixed(3)), +(dir.z.toFixed(3))],
    });
  }

  sendSpirit() {
    this.send({ type: 'spirit', seq: this.nextSeq() });
  }

  sendHitPlayer(targetId, atkType = 'melee') {
    this.send({ type: 'hit_player', seq: this.nextSeq(), targetId, atkType });
  }

  sendHitEnemy(enemyId, atkType = 'melee') {
    this.send({ type: 'hit_enemy', seq: this.nextSeq(), enemyId, atkType });
  }

  sendHitBoss(atkType = 'melee') {
    this.send({ type: 'hit_boss', seq: this.nextSeq(), atkType });
  }

  chooseBlessing(blessingId) {
    this.send({ type: 'choose_blessing', seq: this.nextSeq(), blessingId });
  }

  revivePlayer(targetId) {
    this.send({ type: 'revive_player', seq: this.nextSeq(), targetId });
  }

  sendChat(text) {
    this.send({ type: 'chat', text: String(text).slice(0, 240) }); // server stamps the sender name
  }
}

export const NET = new NetworkClient();
