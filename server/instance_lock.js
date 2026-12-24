'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

/*
 * Single-instance guard for the JSON stores + in-memory rooms.
 *
 * Multi-instance hosting is a delight decision (SQLite/Postgres etc.);
 * until then, a second process sharing one data directory must fail
 * online closed instead of diverging/clobbering leaderboard/moderation
 * state or splitting rooms. The lock is advisory and heartbeat-based:
 * the owner refreshes mtime; a lock untouched for STALE_MS (crashed
 * owner) may be taken over. This is a safety guard, not a distributed
 * lock — shared-filesystem clock skew can still defeat it, which is
 * one more reason public online stays hidden pending hosting decisions.
 */
const STALE_MS = 20_000;
const HEARTBEAT_MS = 5_000;

class InstanceLock {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'instance.lock');
    this.token = crypto.randomBytes(16).toString('hex');
    this.held = false;
    this.timer = null;
  }

  _tryCreate() {
    const fd = fs.openSync(this.file, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify({
        token: this.token, pid: process.pid, host: os.hostname(), startedAt: new Date().toISOString(),
      }));
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    this.held = true;
  }

  acquire() {
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      try { this._tryCreate(); }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const st = fs.statSync(this.file);
        if (Date.now() - st.mtimeMs < STALE_MS) return false; // live owner
        // Stale owner (crash without shutdown): move the old lock aside
        // atomically, then create ours. If another process wins the
        // create race, we fail closed.
        const aside = `${this.file}.stale-${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
        fs.renameSync(this.file, aside);
        try { this._tryCreate(); }
        finally { try { fs.unlinkSync(aside); } catch { /* best effort */ } }
      }
    } catch {
      this.held = false;
      return false;
    }
    this.timer = setInterval(() => this._heartbeat(), HEARTBEAT_MS);
    this.timer.unref();
    return true;
  }

  _owns() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      return data && data.token === this.token;
    } catch { return false; }
  }

  _heartbeat() {
    if (!this.held) return;
    if (!this._owns()) { this.held = false; return; } // lost/stolen: fail online closed
    try { const t = new Date(); fs.utimesSync(this.file, t, t); }
    catch { this.held = false; }
  }

  release() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.held && this._owns()) {
      try { fs.unlinkSync(this.file); } catch { /* already gone */ }
    }
    this.held = false;
  }
}

module.exports = { InstanceLock, STALE_MS, HEARTBEAT_MS };
