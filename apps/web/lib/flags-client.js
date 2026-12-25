// Feature Flags client SDK — zero dependencies, works in browsers and Node 18+.
//
//   import { FlagsClient } from './flags-client.js';
//   const flags = new FlagsClient({ baseUrl, sdkKey, context: { key: user.id } });
//   await flags.init();
//   if (flags.isEnabled('new-checkout')) { ... }
//
// Flags are evaluated on the server for the given context. The client keeps the
// latest values in memory and listens on a server-sent-events stream so changes
// made in the dashboard arrive within a second. If the server is unreachable,
// your defaults are returned.
//
// To tag traces with the flags a request saw, pass `onEvaluation` and turn
// each event into OpenTelemetry attributes with `otelAttributes(ev)` (see
// examples/otel-node.mjs). The SDK itself has no OpenTelemetry dependency.

/** Reported as feature_flag.provider.name. */
export const PROVIDER_NAME = 'feature-flags-monitor';

const SEMCONV_REASON = {
  OFF: 'disabled',
  TARGET_MATCH: 'targeting_match',
  RULE_MATCH: 'targeting_match',
  FALLTHROUGH: 'default',
  ERROR: 'error',
};

/**
 * OpenTelemetry feature-flag semantic convention attributes for an evaluation
 * event (feature_flag.key, feature_flag.provider.name, feature_flag.result.variant,
 * feature_flag.result.reason, feature_flag.context.id, error.type). Empty values are left out.
 */
export function otelAttributes(ev) {
  const a = { 'feature_flag.key': ev.key, 'feature_flag.provider.name': PROVIDER_NAME };
  if (Number.isInteger(ev.variation)) a['feature_flag.result.variant'] = String(ev.variation);
  const reason = SEMCONV_REASON[ev.reason?.kind];
  if (reason) a['feature_flag.result.reason'] = reason;
  if (ev.reason?.kind === 'ERROR' && ev.reason.error) a['error.type'] = String(ev.reason.error).toLowerCase();
  if (typeof ev.contextKey === 'string' && ev.contextKey) a['feature_flag.context.id'] = ev.contextKey;
  return a;
}

export class FlagsClient {
  #opts;
  #flags = {};
  #loaded = false;
  #listeners = new Map();
  #abort = null;
  #pollTimer = null;
  #closed = false;

  /**
   * @param {object} options
   * @param {string} options.baseUrl     e.g. "http://localhost:4000"
   * @param {string} options.sdkKey      environment SDK key from the dashboard
   * @param {object} [options.context]   attributes used for targeting; `key` identifies the user
   * @param {boolean} [options.streaming=true]  subscribe to live updates
   * @param {number} [options.pollInterval=30000]  polling interval (ms) when streaming is off; 0 disables
   * @param {(ev: {key: string, value: any, variation: number|null, reason: {kind: string, error?: string},
   *   contextKey: string|undefined}) => void} [options.onEvaluation]  called synchronously after every
   *   variation()/isEnabled()/detail() call, e.g. to tag the active trace span (see otelAttributes)
   */
  constructor(options) {
    if (!options?.baseUrl || !options?.sdkKey) throw new Error('FlagsClient: baseUrl and sdkKey are required');
    this.#opts = { streaming: true, pollInterval: 30_000, ...options, baseUrl: options.baseUrl.replace(/\/+$/, '') };
    this.context = options.context || { key: 'anonymous' };
    this.ready = false;
  }

  /** Fetch flags and start listening for changes. Never throws: on failure defaults are served. */
  async init() {
    try {
      await this.refresh();
    } catch (err) {
      this.#emit('error', err);
    }
    if (this.#opts.streaming) this.#stream();
    else if (this.#opts.pollInterval > 0) {
      this.#pollTimer = setInterval(() => this.refresh().catch((e) => this.#emit('error', e)), this.#opts.pollInterval);
    }
    this.ready = true;
    this.#emit('ready', this.all());
    return this;
  }

  /** Re-evaluate all flags for the current context. */
  async refresh() {
    const res = await fetch(`${this.#opts.baseUrl}/sdk/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: this.#opts.sdkKey },
      body: JSON.stringify({ context: this.context }),
    });
    if (!res.ok) throw new Error(`FlagsClient: evaluate failed (${res.status})`);
    const data = await res.json();
    this.#apply(data.flags || {});
    return this.all();
  }

  /** Switch to a different user/context (e.g. after login) and re-fetch. */
  async identify(context) {
    this.context = context;
    return this.refresh();
  }

  /** Value of a flag, or `defaultValue` if unknown / unavailable. */
  variation(key, defaultValue) {
    const f = this.#flags[key];
    const served = f && f.value !== null && f.value !== undefined;
    const value = served ? f.value : defaultValue;
    this.#report(key, f, served, value);
    return value;
  }

  /** Shortcut for boolean flags. */
  isEnabled(key, defaultValue = false) {
    return this.variation(key, defaultValue) === true;
  }

  /** Value plus the reason it was chosen (OFF, TARGET_MATCH, RULE_MATCH, FALLTHROUGH). */
  detail(key) {
    const f = this.#flags[key] ?? null;
    this.#report(key, f, !!f, f?.value ?? null);
    return f;
  }

  /** All flag values as a plain object. */
  all() {
    return Object.fromEntries(Object.entries(this.#flags).map(([k, f]) => [k, f.value]));
  }

  /**
   * Events: "ready", "change" ({ key, value, previous }), "change:<flagKey>" (value, previous), "error".
   * Returns an unsubscribe function.
   */
  on(event, fn) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(fn);
    return () => this.#listeners.get(event)?.delete(fn);
  }

  close() {
    this.#closed = true;
    this.#abort?.abort();
    clearInterval(this.#pollTimer);
  }

  #report(key, f, served, value) {
    const fn = this.#opts.onEvaluation;
    if (!fn) return;
    let reason = f?.reason ?? { kind: 'ERROR', error: this.#loaded ? 'FLAG_NOT_FOUND' : 'PROVIDER_NOT_READY' };
    if (f && !served) reason = { kind: 'ERROR', error: 'TYPE_MISMATCH' };
    const contextKey = typeof this.context?.key === 'string' ? this.context.key : undefined;
    try {
      fn({ key, value, variation: served && reason.kind !== 'ERROR' ? (f.variation ?? null) : null, reason, contextKey });
    } catch (err) {
      console.error(err);
    }
  }

  #emit(event, ...args) {
    for (const fn of this.#listeners.get(event) || []) {
      try {
        fn(...args);
      } catch (err) {
        console.error(err);
      }
    }
  }

  #apply(next) {
    const prev = this.#flags;
    this.#flags = next;
    this.#loaded = true;
    const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
    for (const key of keys) {
      const before = prev[key]?.value;
      const after = next[key]?.value;
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        this.#emit('change', { key, value: after, previous: before });
        this.#emit(`change:${key}`, after, before);
      }
    }
  }

  // SSE over fetch (so we can send the key as a header, and it works in Node without EventSource).
  async #stream() {
    let backoff = 1000;
    let connectedBefore = false;
    while (!this.#closed) {
      this.#abort = new AbortController();
      try {
        const res = await fetch(`${this.#opts.baseUrl}/sdk/stream`, {
          headers: { Authorization: this.#opts.sdkKey, Accept: 'text/event-stream' },
          signal: this.#abort.signal,
        });
        if (res.status === 401) {
          this.#emit('error', new Error('FlagsClient: SDK key rejected — streaming stopped'));
          return;
        }
        if (!res.ok || !res.body) throw new Error(`FlagsClient: stream failed (${res.status})`);
        backoff = 1000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf('\n\n')) >= 0) {
            const event = /^event: ?(.*)$/m.exec(buf.slice(0, idx))?.[1];
            buf = buf.slice(idx + 2);
            // After a reconnect, re-fetch in case we missed updates while disconnected.
            if (event === 'update' || (event === 'ready' && connectedBefore)) {
              this.refresh().catch((e) => this.#emit('error', e));
            }
            if (event === 'ready') connectedBefore = true;
          }
        }
      } catch (err) {
        if (this.#closed) return;
        this.#emit('error', err);
      }
      if (this.#closed) return;
      await new Promise((r) => setTimeout(r, backoff));
      backoff = Math.min(backoff * 2, 30_000);
    }
  }
}
