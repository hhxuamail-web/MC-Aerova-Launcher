(function exposeTaskCoalescer(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AetherTaskCoalescer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createTaskCoalescerApi() {
  function createFrameCoalescer(callback, options = {}) {
    if (typeof callback !== 'function') throw new TypeError('Frame coalescer callback must be a function');
    const requestFrame = options.requestFrame || ((fn) => setTimeout(fn, 16));
    const cancelFrame = options.cancelFrame || ((handle) => clearTimeout(handle));
    let frameHandle = null;
    let eventCount = 0;
    const taskIds = new Set();

    function takePending() {
      const payload = { taskIds: [...taskIds], eventCount };
      taskIds.clear();
      eventCount = 0;
      frameHandle = null;
      return payload;
    }

    function flush() {
      if (!eventCount) {
        frameHandle = null;
        return;
      }
      callback(takePending());
    }

    function schedule(taskId = '*') {
      taskIds.add(String(taskId || '*'));
      eventCount += 1;
      if (frameHandle == null) frameHandle = requestFrame(flush);
    }

    function flushNow() {
      if (frameHandle != null) {
        cancelFrame(frameHandle);
        frameHandle = null;
      }
      flush();
    }

    function cancel() {
      if (frameHandle != null) cancelFrame(frameHandle);
      frameHandle = null;
      taskIds.clear();
      eventCount = 0;
    }

    return {
      schedule,
      flushNow,
      cancel,
      get pending() {
        return eventCount;
      }
    };
  }

  return { createFrameCoalescer };
});
