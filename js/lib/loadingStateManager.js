/* global document, CustomEvent */

export class LoadingStateManager {
  constructor() {
    this._count = 0; // tracks all async operations
    this._navCount = 0; // tracks navigation operations (optional separate counter)
  }

  _safeSetAppReady(flag) {
    try {
      if (typeof document !== 'undefined' && document.body) {
        document.body.setAttribute('data-app-ready', flag ? 'true' : 'false');
      }
    } catch (e) {
      // noop in non-DOM environments
    }
  }

  _emit(name, detail = {}) {
    try {
      if (typeof document !== 'undefined' && typeof CustomEvent === 'function' && document.dispatchEvent) {
        document.dispatchEvent(new CustomEvent(name, { detail }));
      }
    } catch (e) {
      // best-effort
    }
  }

  increment(reason) {
    const prev = this._count;
    this._count = Math.max(0, this._count + 1);
    if (prev === 0) {
      // first active operation
      this._safeSetAppReady(false);
      this._emit('loading-start', { count: this._count, reason: reason || null });
    } else {
      // emit progress update
      this._emit('loading-progress', { count: this._count, reason: reason || null });
    }
    return this._count;
  }

  decrement(reason) {
    const prev = this._count;
    this._count = Math.max(0, this._count - 1);
    if (prev > 0 && this._count === 0) {
      // all operations complete
      this._safeSetAppReady(true);
      this._emit('loading-end', { count: this._count, reason: reason || null });
    } else {
      this._emit('loading-progress', { count: this._count, reason: reason || null });
    }
    return this._count;
  }

  startNavigation(reason) {
    this._navCount = Math.max(0, this._navCount + 1);
    // Navigation should be considered loading as well
    this.increment(reason || 'navigation');
    this._emit('navigation-start', { navCount: this._navCount, totalLoading: this._count });
    return this._navCount;
  }

  endNavigation(reason) {
    this._navCount = Math.max(0, this._navCount - 1);
    this.decrement(reason || 'navigation');
    this._emit('navigation-end', { navCount: this._navCount, totalLoading: this._count });
    return this._navCount;
  }

  isLoading() {
    return this._count > 0;
  }

  /**
   * Convenience to wrap a promise so loading state is managed automatically.
   * If navigation === true, navigation start/end events are emitted.
   */
  track(promiseOrFn, { navigation = false, reason = null } = {}) {
    // If provided a function, call it to get the promise.
    let p;
    if (typeof promiseOrFn === 'function') p = promiseOrFn();
    else p = promiseOrFn;

    if (!p || typeof p.then !== 'function') {
      // Not a promise; return as-is
      return p;
    }

    if (navigation) this.startNavigation(reason);
    else this.increment(reason);

    return p.finally(() => {
      if (navigation) this.endNavigation(reason);
      else this.decrement(reason);
    });
  }

  /**
   * Backwards-compatible helper used by existing code: setBusy(true/false)
   * Calling setBusy(true) increments the counter; setBusy(false) decrements.
   * Avoids negative counters.
   */
  setBusy(isBusy, reason = null) {
    if (isBusy) return this.increment(reason || 'setBusy');
    return this.decrement(reason || 'setBusy');
  }

  // For debugging / tests
  get count() { return this._count; }
  get navCount() { return this._navCount; }
}

const manager = new LoadingStateManager();
export default manager;

// also export a legacy-compatible function name
export const setBusy = (isBusy, reason = null) => manager.setBusy(!!isBusy, reason);
