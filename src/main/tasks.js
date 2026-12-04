const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

class TaskManager {
  constructor(send, logPath = null) {
    this.send = send;
    this.logPath = logPath;
    this.tasks = new Map();
    this.lastEmit = new Map();
    this.lastLoggedStage = new Map();
    this.progressRanges = new Map();
    this.controls = new Map();
    this.prepareLog();
  }

  prepareLog() {
    if (!this.logPath) return;
    try {
      fs.mkdirSync(path.dirname(this.logPath), { recursive: true });
      if (fs.existsSync(this.logPath) && fs.statSync(this.logPath).size > 5 * 1024 * 1024) {
        fs.renameSync(this.logPath, this.logPath + '.1');
      }
    } catch {}
  }

  writeLog(task, event) {
    if (!this.logPath) return;
    try {
      const record = {
        time: new Date().toISOString(),
        event,
        taskId: task.id,
        kind: task.kind,
        title: task.title,
        stage: task.stage,
        detail: task.detail,
        progress: task.progress,
        bytes: task.bytes,
        totalBytes: task.totalBytes
      };
      fs.appendFileSync(this.logPath, JSON.stringify(record) + '\n', 'utf8');
    } catch {}
  }

  create(kind, title, meta = {}) {
    const task = {
      id: randomUUID(),
      kind,
      title,
      stage: '准备中',
      detail: '',
      progress: 0,
      status: 'running',
      bytes: 0,
      totalBytes: 0,
      speed: 0,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      currentFile: '',
      sourceUrl: '',
      currentSourceLabel: '',
      sourceLabel: '',
      processedFiles: 0,
      totalFiles: 0,
      revision: 0,
      ...meta
    };
    this.tasks.set(task.id, task);
    this.controls.set(task.id, {
      state: 'running',
      controller: new AbortController(),
      waiters: []
    });
    this.writeLog(task, 'start');
    this.emit(task, true);
    return task;
  }

  update(task, patch, force = false) {
    if (!task || task.status !== 'running') return;
    const range = this.progressRanges.get(task.id);
    const mappedPatch = range && patch?.progress !== undefined
      ? {
        ...patch,
        progress: range.min + Math.max(0, Math.min(100, Number(patch.progress) || 0)) / 100 * (range.max - range.min)
      }
      : patch;
    const changed = Object.entries(mappedPatch || {}).some(([key, value]) => task[key] !== value);
    if (!changed && !force) return;
    Object.assign(task, mappedPatch, { updatedAt: Date.now() });
    if (this.lastLoggedStage.get(task.id) !== task.stage) {
      this.lastLoggedStage.set(task.id, task.stage);
      this.writeLog(task, 'stage');
    }
    this.emit(task, force);
  }

  complete(task, detail = '已完成') {
    if (!task || ['success', 'error', 'cancelled', 'cancelling'].includes(task.status)) return;
    Object.assign(task, { status: 'success', progress: 100, detail, stage: '完成', speed: 0, updatedAt: Date.now() });
    this.writeLog(task, 'success');
    this.emit(task, true);
    this.progressRanges.delete(task.id);
    this.controls.delete(task.id);
    setTimeout(() => this.tasks.delete(task.id), 60000);
  }

  fail(task, error) {
    if (!task || ['success', 'error', 'cancelled', 'cancelling'].includes(task.status)) return;
    Object.assign(task, {
      status: 'error',
      detail: error.message || String(error),
      stage: '失败',
      speed: 0,
      updatedAt: Date.now()
    });
    this.writeLog(task, 'error');
    this.emit(task, true);
    this.progressRanges.delete(task.id);
    this.controls.delete(task.id);
    setTimeout(() => this.tasks.delete(task.id), 120000);
  }

  getControl(taskId) {
    const id = String(taskId || '');
    if (!this.controls.has(id)) {
      this.controls.set(id, {
        state: 'running',
        controller: new AbortController(),
        waiters: []
      });
    }
    return this.controls.get(id);
  }

  pause(taskId) {
    const task = this.tasks.get(String(taskId || ''));
    if (!task || task.status !== 'running') return this.get(taskId);
    const control = this.getControl(task.id);
    control.state = 'paused';
    control.controller.abort('pause');
    Object.assign(task, {
      status: 'paused',
      stage: '已暂停',
      detail: '网络连接已停止，断点文件已保留',
      speed: 0,
      updatedAt: Date.now()
    });
    this.writeLog(task, 'pause');
    this.emit(task, true);
    return this.snapshot(task);
  }

  resume(taskId) {
    const task = this.tasks.get(String(taskId || ''));
    if (!task || task.status !== 'paused') return this.get(taskId);
    const control = this.getControl(task.id);
    control.state = 'running';
    control.controller = new AbortController();
    const waiters = control.waiters.splice(0);
    for (const resolve of waiters) resolve();
    Object.assign(task, {
      status: 'running',
      stage: '继续下载',
      detail: '正在从断点继续',
      updatedAt: Date.now()
    });
    this.writeLog(task, 'resume');
    this.emit(task, true);
    return this.snapshot(task);
  }

  requestCancel(taskId) {
    const task = this.tasks.get(String(taskId || ''));
    if (!task || !['running', 'paused'].includes(task.status)) return this.get(taskId);
    const control = this.getControl(task.id);
    control.state = 'cancelled';
    control.controller.abort('cancel');
    const waiters = control.waiters.splice(0);
    for (const resolve of waiters) resolve();
    Object.assign(task, {
      status: 'cancelling',
      stage: '正在取消',
      detail: '正在停止网络连接',
      speed: 0,
      updatedAt: Date.now()
    });
    this.writeLog(task, 'cancel-request');
    this.emit(task, true);
    return this.snapshot(task);
  }

  cancel(task, detail = '下载已取消') {
    if (!task || ['success', 'error', 'cancelled'].includes(task.status)) return;
    Object.assign(task, {
      status: 'cancelled',
      stage: '已取消',
      detail,
      speed: 0,
      updatedAt: Date.now()
    });
    this.writeLog(task, 'cancelled');
    this.emit(task, true);
    this.progressRanges.delete(task.id);
    const control = this.controls.get(task.id);
    if (control) {
      control.state = 'cancelled';
      const waiters = control.waiters.splice(0);
      for (const resolve of waiters) resolve();
    }
    this.controls.delete(task.id);
    setTimeout(() => this.tasks.delete(task.id), 120000);
  }

  snapshot(task) {
    const result = {};
    for (const [key, value] of Object.entries(task || {})) {
      if (key.startsWith('_') || typeof value === 'function' || typeof value === 'undefined') continue;
      result[key] = value;
    }
    return result;
  }

  emit(task, force = false) {
    const now = Date.now();
    const previous = this.lastEmit.get(task.id) || 0;
    if (!force && now - previous < 180) return;
    task.revision = (Number(task.revision) || 0) + 1;
    this.lastEmit.set(task.id, now);
    this.send?.('task:update', this.snapshot(task));
  }

  get(taskId) {
    const task = this.tasks.get(String(taskId || ''));
    return task ? this.snapshot(task) : null;
  }

  setProgressRange(task, min, max) {
    if (!task) return;
    this.progressRanges.set(task.id, {
      min: Math.max(0, Math.min(100, Number(min) || 0)),
      max: Math.max(0, Math.min(100, Number(max) || 100))
    });
  }

  clearProgressRange(task) {
    if (task) this.progressRanges.delete(task.id);
  }

  list() {
    return [...this.tasks.values()]
      .map((task) => this.snapshot(task))
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  }
}

module.exports = { TaskManager };
