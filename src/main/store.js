const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');

const DEFAULT_SETTINGS = {
  playerName: 'Steve',
  downloadSource: 'auto',
  customMirror: '',
  gameDirectory: '',
  javaPath: '',
  maxMemory: 4096,
  minMemory: 1024,
  closeOnLaunch: false,
  optimizeMemoryBeforeLaunch: false,
  concurrency: 16,
  themeColor: 'lime',
  multiplayerServerAddress: ''
};

class JsonStore {
  constructor(filePath, defaults = {}) {
    this.filePath = filePath;
    this.defaults = defaults;
    this.data = this.read();
  }

  read() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return { ...this.defaults, ...parsed };
    } catch {
      return { ...this.defaults };
    }
  }

  get(key) {
    return key ? this.data[key] : { ...this.data };
  }

  set(patch) {
    this.data = { ...this.data, ...patch };
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
    return this.get();
  }
}

class PlayHistoryStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.sessions = this.read();
    this.closeInterruptedSessions();
  }

  read() {
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return Array.isArray(parsed?.sessions) ? parsed.sessions : [];
    } catch {
      return [];
    }
  }

  prune() {
    const cutoff = Date.now() - 366 * 24 * 60 * 60 * 1000;
    this.sessions = this.sessions
      .filter((session) => Date.parse(session.startedAt) >= cutoff)
      .slice(-500);
  }

  save() {
    this.prune();
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const temp = this.filePath + '.tmp';
    fs.writeFileSync(temp, JSON.stringify({ sessions: this.sessions }, null, 2), 'utf8');
    fs.renameSync(temp, this.filePath);
  }

  closeInterruptedSessions() {
    let changed = false;
    for (const session of this.sessions) {
      if (session.endedAt) continue;
      session.endedAt = session.startedAt;
      session.seconds = 0;
      session.interrupted = true;
      session.exitCode = null;
      changed = true;
    }
    if (changed) this.save();
  }

  begin({ instanceId, instanceName, mcVersion, loader, startedAt = new Date().toISOString() }) {
    const session = {
      id: randomUUID(),
      instanceId,
      instanceName,
      mcVersion,
      loader,
      startedAt,
      endedAt: null,
      seconds: 0,
      exitCode: null
    };
    this.sessions.push(session);
    this.save();
    return { ...session };
  }

  cancel(sessionId) {
    const before = this.sessions.length;
    this.sessions = this.sessions.filter((session) => session.id !== sessionId);
    if (this.sessions.length !== before) this.save();
  }

  finish(instanceId, exitCode = null, seconds = 0, endedAt = new Date().toISOString()) {
    let session = null;
    for (let index = this.sessions.length - 1; index >= 0; index -= 1) {
      if (this.sessions[index].instanceId === instanceId && !this.sessions[index].endedAt) {
        session = this.sessions[index];
        break;
      }
    }
    if (!session) return null;
    session.endedAt = endedAt;
    session.seconds = Math.max(0, Number(seconds) || 0);
    session.exitCode = exitCode;
    this.save();
    return { ...session };
  }

  list() {
    return this.sessions.map((session) => ({ ...session }));
  }
}

module.exports = { JsonStore, PlayHistoryStore, DEFAULT_SETTINGS };
