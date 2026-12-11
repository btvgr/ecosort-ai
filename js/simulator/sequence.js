export const stages = Object.freeze({
  idle: 'idle', scan: 'scan', classify: 'classify', open: 'open', ready: 'ready',
  drop: 'drop', close: 'close'
});

export function smooth(t) {
  return t * t * (3 - 2 * t);
}

const seconds = { scan: 820, open: 650, ready: 14000, drop: 1180, close: 650 };

export class Sequence {
  state = stages.idle;
  since = 0;
  result = null;
  deposited = false;
  #hooks;

  constructor(hooks) { this.#hooks = hooks; }

  get busy() { return this.state !== stages.idle; }

  #go(state, now) {
    this.state = state;
    this.since = now;
    this.#hooks.changed(state, this.result);
  }

  start(now) {
    if (this.busy) return;
    this.#go(stages.scan, now);
  }

  confirm(result, now) {
    if (this.state !== stages.classify) return;
    this.result = result;
    this.#go(stages.open, now);
  }

  deposit(now) {
    if (this.state !== stages.ready) return;
    this.#go(stages.drop, now);
  }

  close(now) {
    if (this.state !== stages.ready) return;
    this.#go(stages.close, now);
  }

  reset(now) {
    this.result = null;
    this.deposited = false;
    this.#go(stages.idle, now);
  }

  tick(now, reduced) {
    const { state, result } = this;
    if (!(state in seconds)) return;
    const elapsed = now - this.since;
    const duration = reduced && [stages.open, stages.close, stages.drop].includes(state) ? 1 : seconds[state];
    const progress = Math.min(1, elapsed / duration);
    if (state === stages.open || state === stages.close) {
      this.#hooks.lid(result.category, state === stages.open ? smooth(progress) : 1 - smooth(progress));
    }
    if (state === stages.drop) this.#hooks.fall(result.category, progress);
    if (progress < 1) return;
    if (state === stages.scan) {
      this.#go(stages.classify, now);
      this.#hooks.classify();
    } else if (state === stages.open) {
      this.#go(stages.ready, now);
    } else if (state === stages.drop) {
      this.deposited = true;
      this.#go(stages.close, now);
    } else if (state === stages.ready) {
      this.close(now);
    } else if (state === stages.close) {
      this.#hooks.complete(result, this.deposited);
      this.reset(now);
    }
  }
}
