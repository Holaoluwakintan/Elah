'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
function readLockToken(file){const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NONBLOCK||0));try{const st=fs.fstatSync(fd);if(!st.isFile()||st.size>65536)throw new Error('lock not regular/bounded');const buf=Buffer.alloc(st.size);let off=0;while(off<st.size){const n=fs.readSync(fd,buf,off,st.size-off,off);if(!n)break;off+=n;}return JSON.parse(buf.subarray(0,off).toString('utf8'));}finally{fs.closeSync(fd);}}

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
 *
 * Stale takeover race: renaming the stale lock aside and creating ours
 * is not a compare-and-swap — a rival may have completed its own
 * takeover between our staleness check and our rename, so the file we
 * move aside might be the rival's fresh lock. We therefore verify the
 * moved-aside file is exactly the stale lock we observed (same inode,
 * token and still-stale mtime); if it is not, we restore it with an
 * exclusive link and fail closed. A third process can still create a
 * lock in the brief window where the path is missing, so `held` also
 * re-verifies ownership against the file (cached briefly) and the
 * heartbeat drops ownership the moment the token no longer matches:
 * overlap, if it ever happens, is detected and fails online closed
 * instead of silently diverging for the heartbeat interval.
 */
const STALE_MS = 20_000;
const HEARTBEAT_MS = 5_000;
const VERIFY_CACHE_MS = 250;

class InstanceLock {
  constructor(dataDir) {
    this.dir = dataDir;
    this.file = path.join(dataDir, 'instance.lock');
    this.token = crypto.randomBytes(16).toString('hex');
    this._held = false;
    this.timer = null;
    this._verifiedAt = 0;
  }

  // Ownership as last verified against the lock file. Reading the file
  // on every access would tax health/API paths, so verification is
  // cached for VERIFY_CACHE_MS; losing the token flips held to false.
  get held() {
    if (!this._held) return false;
    const t = Date.now();
    if (t - this._verifiedAt < VERIFY_CACHE_MS) return true;
    this._verifiedAt = t;
    if (!this._owns()) { this._held = false; return false; }
    return true;
  }
  set held(value) {
    this._held = !!value;
    if (value) this._verifiedAt = Date.now();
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

  _observe() {
    const st = fs.statSync(this.file);
    let token = null;
    try { token = readLockToken(this.file).token || null; } catch { /* partial/corrupt */ }
    // Re-stat after the read: if the file was replaced mid-observe the
    // inode/mtime pair no longer describes the token we read.
    const st2 = fs.statSync(this.file);
    if (st.ino !== st2.ino || st.mtimeMs !== st2.mtimeMs) return null;
    return { ino: st.ino, mtimeMs: st.mtimeMs, token };
  }

  // Attempt to take over the observed stale lock. Returns true only if
  // our lock is now in place; on any doubt the other lock is restored
  // (best effort) and we fail closed.
  _takeoverStale(observed) {
    const aside = `${this.file}.stale-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    try { fs.renameSync(this.file, aside); }
    catch { return false; } // rival moved/created first, or lock vanished
    let moved = null;
    try {
      const st = fs.statSync(aside);
      let token = null;
      try { token = readLockToken(aside).token || null; } catch { /* partial/corrupt */ }
      moved = { ino: st.ino, mtimeMs: st.mtimeMs, token };
    } catch { /* aside unreadable: treat as not ours to take */ }
    const isObservedStale = moved && moved.ino === observed.ino &&
      moved.token === observed.token && Date.now() - moved.mtimeMs >= STALE_MS;
    if (!isObservedStale) {
      // We moved a live/replacement lock (rival takeover won, or the
      // owner heartbeated after our check): put it back exclusively.
      // If a third process already created a lock in the gap, that
      // process holds it and the moved owner fails its next ownership
      // check — still exactly one process ends up believing it holds
      // the lock once checks run, and we never do.
      try { fs.linkSync(aside, this.file); } catch { /* path retaken */ }
      try { fs.unlinkSync(aside); } catch { /* best effort */ }
      return false;
    }
    try {
      this._tryCreate();
    } catch {
      // A rival created its lock in the rename/create gap: it holds.
      try { fs.unlinkSync(aside); } catch { /* best effort */ }
      this.held = false;
      return false;
    }
    try { fs.unlinkSync(aside); } catch { /* best effort */ }
    // Confirm the file still carries our token (a rival may have
    // renamed ours aside and created its own in the same gap).
    if (!this._owns()) { this.held = false; return false; }
    this._verifiedAt = Date.now();
    return true;
  }

  acquire() {
    try {
      fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      try { this._tryCreate(); }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const observed = this._observe();
        if (!observed || Date.now() - observed.mtimeMs < STALE_MS) return false; // live owner
        if (!this._takeoverStale(observed)) return false;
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
      const data = readLockToken(this.file);
      return data && data.token === this.token;
    } catch { return false; }
  }

  _heartbeat() {
    if (!this._held) return;
    if (!this._owns()) { this.held = false; return; } // lost/stolen: fail online closed
    try { const t = new Date(); fs.utimesSync(this.file, t, t); this._verifiedAt = Date.now(); }
    catch { this.held = false; }
  }

  release() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this._held && this._owns()) {
      try { fs.unlinkSync(this.file); } catch { /* already gone */ }
    }
    this.held = false;
  }
}

module.exports = { InstanceLock, STALE_MS, HEARTBEAT_MS };
