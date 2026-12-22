import { abortable } from "@wopjs/disposable";

import { ANY_EVENT, ERROR_EVENT } from "./constants";
import type {
  AllRemitterEventNames,
  AnyRemitterListener,
  ErrorRemitterListener,
  Fn,
  RemitterDatalessEventName,
  RemitterDisposer,
  RemitterEventNames,
  RemitterListener,
  RemitterListenerInternal,
} from "./interface";

export type EventReceiver<TConfig = any> = Omit<Remitter<TConfig>, "emit" | "remit" | "remitAny">;

const STARTING = /* @__PURE__ */ Symbol();

type RelayDisposerState =
  | 1
  | null
  | Promise<RemitterDisposer | undefined | void>
  | RemitterDisposer
  | typeof STARTING
  | undefined;

interface RelayListener<TConfig = any> {
  /** event name */
  readonly e: AllRemitterEventNames<TConfig>;
  /** disposer or lifecycle sentinel */
  d?: RelayDisposerState;
  /** start callback (cleared when removed/disposed) */
  s?: (remitter: Remitter<TConfig>) => RemitterDisposer;
}

interface EventMap {
  [key: PropertyKey]: Sub | undefined;
}

interface RemitterInternal {
  _u(sub: Sub): boolean;
  _ter(): void;
}

const Events = /* @__PURE__ */ (() => {
  function Events(this: EventMap) {}
  Events.prototype = Object.create(null);
  return Events as unknown as new () => EventMap;
})();

const isPromise = (value: unknown): value is Promise<any> => typeof (value as any)?.then === "function";

class Sub {
  /** prev node (on head, points to tail) */
  public p: Sub | undefined;
  /** next node */
  public n: Sub | undefined;
  /** abortable disposer for `once` listeners */
  public d: RemitterDisposer | undefined;

  public constructor(
    /** owning remitter (cleared when disposed) */
    public r: RemitterInternal | undefined,
    /** event name */
    public readonly e: PropertyKey,
    /** listener callback (cleared when disposed) */
    public f: Fn | undefined,
    /** monotonic registration version */
    public readonly v: number,
  ) {
    this.p = this;
    this.n = this.d = undefined;
  }

  public dispose(): void {
    const r = this.r;
    if (r && r._u(this)) {
      r._ter();
    }
  }
}

export class Remitter<TConfig = any> {
  /** @internal */
  private _l?: EventMap;
  /** @internal */
  private _c = 0;
  /** @internal */
  private _k = 0;
  /** @internal */
  private _v = 0;
  /** @internal */
  private _ec = 0;
  /** @internal */
  private _dead?: Sub;
  /** @internal */
  private _rl?: RelayListener<TConfig>[];

  /**
   * Remove all listeners from the eventName or all events.
   * @param eventName Optional eventName to clear.
   */
  public clear<TEventName extends RemitterEventNames<TConfig>>(eventName?: TEventName): void;
  /** @internal */
  public clear<TEventName extends AllRemitterEventNames<TConfig>>(eventName?: TEventName): void;
  public clear<TEventName extends AllRemitterEventNames<TConfig>>(eventName?: TEventName): void {
    const l = this._l;
    if (!l) {
      return;
    }
    if (eventName !== undefined) {
      const head = l[eventName];
      if (!head) {
        return;
      }
      this._del(eventName);
      this._drop(head);
    } else {
      this._l = undefined;
      this._k = 0;
      if (!this._c) {
        return;
      }
      this._c = 0;
      for (const k of Reflect.ownKeys(l)) {
        const head = l[k];
        if (head) {
          this._drop(head);
        }
      }
    }
    this._ter();
  }

  /**
   * Remove all listeners from `ANY_EVENT`.
   */
  public clearAny(): void {
    this.clear(ANY_EVENT);
  }

  /**
   * Remove all listeners from `ERROR_EVENT`.
   */
  public clearError(): void {
    this.clear(ERROR_EVENT);
  }

  public dispose(): void {
    const rl = this._rl;
    this._rl = undefined;
    this.clear();
    if (rl) {
      for (const r of rl) {
        r.s = undefined;
        this._er(r);
      }
    }
  }

  /**
   * Emit an event to `eventName` listeners.
   */
  public emit<TEventName extends RemitterDatalessEventName<TConfig>>(eventName: TEventName): void;
  /**
   * Emit an event with payload to `eventName` listeners.
   */
  public emit<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName,
    eventData: TConfig[TEventName],
  ): void;
  /**
   * Emit an event with payload to `eventName` listeners.
   */
  public emit<TEventName extends RemitterEventNames<TConfig>>(event: TEventName, data?: TConfig[TEventName]): void {
    const l = this._l;
    if (l) {
      const head = l[event];
      if (head) {
        this._m(head, data);
      }
      if (event !== ANY_EVENT) {
        const anyHead = this._l?.[ANY_EVENT];
        if (anyHead) {
          this._m(anyHead, { data, event });
        }
      }
    }
  }

  /**
   * If the eventName has any listener.
   * @param eventName Optional eventName to check.
   * @returns `true` if the eventName has any listener, `false` otherwise. If no eventName is provided, returns `true` if the Remitter has any listener.
   */
  public has<TEventName extends RemitterEventNames<TConfig>>(eventName?: TEventName): boolean;
  /** @internal */
  public has<TEventName extends AllRemitterEventNames<TConfig>>(eventName?: TEventName): boolean;
  public has<TEventName extends AllRemitterEventNames<TConfig>>(eventName?: TEventName): boolean {
    return eventName !== undefined ? !!this._l?.[eventName] : this._c > 0;
  }

  /**
   * If the `ANY_EVENT` has any listener.
   * @returns `true` if the `ANY_EVENT` has any listener, `false` otherwise.
   */
  public hasAny(): boolean {
    return this.has(ANY_EVENT);
  }

  /**
   * If the `ERROR_EVENT` has any listener.
   * @returns `true` if the `ERROR_EVENT` has any listener, `false` otherwise.
   */
  public hasError(): boolean {
    return this.has(ERROR_EVENT);
  }

  /**
   * Remove a listener from the eventName.
   */
  public off<TEventName extends RemitterEventNames<TConfig>>(eventName: TEventName, listener: Fn): void;
  /** @internal */
  public off<TEventName extends AllRemitterEventNames<TConfig>>(eventName: TEventName, listener: Fn): void;
  public off<TEventName extends AllRemitterEventNames<TConfig>>(eventName: TEventName, listener: Fn): void {
    const head = this._l?.[eventName];
    if (!head) {
      return;
    }
    let emptied = false;
    for (let cur: Sub | undefined = head; cur; ) {
      const next: Sub | undefined = cur.n;
      if (cur.f === listener) {
        const d = cur.d;
        if (this._u(cur)) {
          emptied = true;
        }
        d?.();
      }
      cur = next;
    }
    if (emptied) {
      this._ter();
    }
  }

  /**
   * Remove a listener from `ANY_EVENT`.
   */
  public offAny(listener: AnyRemitterListener<TConfig>): void {
    this.off(ANY_EVENT, listener);
  }

  /**
   * Remove a listener from `ERROR_EVENT`.
   */
  public offError(listener: ErrorRemitterListener): void {
    this.off(ERROR_EVENT, listener);
  }

  /**
   * Add an `ANY_EVENT` listener to receive all events.
   * @internal
   */
  public on(eventName: ANY_EVENT, listener: AnyRemitterListener<TConfig>): RemitterDisposer;
  /**
   * Add an `ERROR_EVENT` listener to receive unhandled subscriber errors.
   * @internal
   */
  public on(eventName: ERROR_EVENT, listener: ErrorRemitterListener): RemitterDisposer;
  /**
   * Add a listener to the eventName.
   */
  public on<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName,
    listener: RemitterListener<TConfig, TEventName>,
  ): RemitterDisposer;
  /**
   * Add a listener to the eventName.
   * @internal
   */
  public on<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName | ANY_EVENT,
    listener: RemitterListenerInternal<TConfig, TEventName>,
  ): RemitterDisposer;
  /**
   * Add a listener to the eventName.
   */
  public on<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName | ANY_EVENT,
    listener: RemitterListenerInternal<TConfig, TEventName>,
  ): RemitterDisposer {
    let sub: Sub | undefined = new Sub(this as unknown as RemitterInternal, eventName, listener, ++this._v);
    this._add(sub);
    return () => {
      sub?.dispose();
      sub = undefined;
    };
  }

  /**
   * Add an `ANY_EVENT` listener to receive all events.
   */
  public onAny(listener: AnyRemitterListener<TConfig>): RemitterDisposer {
    return this.on(ANY_EVENT, listener);
  }

  /**
   * Add a one-time listener to `ANY_EVENT` to receive all events.
   * @internal
   */
  public once(eventName: ANY_EVENT, listener: AnyRemitterListener<TConfig>): RemitterDisposer;
  /**
   * Add a one-time listener to `ERROR_EVENT` to receive unhandled subscriber errors.
   * @internal
   */
  public once(eventName: ERROR_EVENT, listener: ErrorRemitterListener): RemitterDisposer;
  /**
   * Add a one-time listener to the eventName.
   */
  public once<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName,
    listener: RemitterListener<TConfig, TEventName>,
  ): RemitterDisposer;
  /**
   * Add a one-time listener to the eventName.
   */
  public once<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName | ANY_EVENT,
    listener: RemitterListenerInternal<TConfig, TEventName>,
  ): RemitterDisposer {
    const sub = new Sub(this as unknown as RemitterInternal, eventName, listener, ++this._v);
    const off = (sub.d = abortable(sub));
    this._add(sub);
    return off;
  }

  /**
   * Add a one-time listener to `ANY_EVENT` to receive all events.
   */
  public onceAny(listener: AnyRemitterListener<TConfig>): RemitterDisposer {
    return this.once(ANY_EVENT, listener);
  }

  /**
   * Add a one-time listener to `ERROR_EVENT` to receive unhandled subscriber errors.
   */
  public onceError(listener: ErrorRemitterListener): RemitterDisposer {
    return this.once(ERROR_EVENT, listener);
  }

  /**
   * Add an `ERROR_EVENT` listener to receive unhandled subscriber errors.
   */
  public onError(listener: ErrorRemitterListener): RemitterDisposer {
    return this.on(ERROR_EVENT, listener);
  }

  /**
   * Start a side effect when the eventName has a first listener.
   * Dispose the side effect when the eventName has no listeners.
   * Useful for tapping into other events.
   *
   * @param eventName
   * @param start A function that is called when listener count of `eventName` grows from 0 to 1.
   *              Returns a disposer when listener count of `eventName` drops from 1 to 0.
   */
  public remit<TEventName extends RemitterEventNames<TConfig>>(
    eventName: TEventName,
    start: (remitter: Remitter<TConfig>) => RemitterDisposer,
  ): RemitterDisposer;
  /** @internal */
  public remit<TEventName extends AllRemitterEventNames<TConfig>>(
    eventName: TEventName,
    start: (remitter: Remitter<TConfig>) => RemitterDisposer,
  ): RemitterDisposer;
  public remit<TEventName extends AllRemitterEventNames<TConfig>>(
    eventName: TEventName,
    start: (remitter: Remitter<TConfig>) => RemitterDisposer,
  ): RemitterDisposer {
    const relay: RelayListener<TConfig> = { e: eventName, s: start };
    this._rl = this._rl ? [...this._rl, relay] : [relay];
    if (this._a(eventName)) {
      this._sr(relay);
    }
    return () => {
      if (relay.s) {
        relay.s = undefined;
        if (this._rl) {
          const next = this._rl.filter((r) => r !== relay);
          this._rl = next.length ? next : undefined;
        }
        this._er(relay);
      }
    };
  }

  /**
   * Start a side effect when the first listener.
   * Dispose the side effect when the eventName has no listeners.
   * Useful for tapping into other events.
   *
   * @param start A function that is called when all listener count grows from 0 to 1.
   *              Returns a disposer when all listener count drops from 1 to 0.
   */
  public remitAny(start: (remitter: Remitter<TConfig>) => RemitterDisposer): RemitterDisposer {
    return this.remit(ANY_EVENT, start);
  }

  /** @internal */
  private _a(e: AllRemitterEventNames<TConfig>): boolean {
    return e === ANY_EVENT ? this._c > 0 : this.has(e) || this.has(ANY_EVENT);
  }

  /** @internal */
  private _del(e: PropertyKey): void {
    const l = this._l!;
    l[e] = undefined;
    if (this._k - --this._c >= 16 && this._k >= this._c * 2) {
      if (!this._c) {
        this._l = undefined;
        this._k = 0;
      } else {
        const next = new Events();
        for (const k of Reflect.ownKeys(l)) {
          if (l[k]) {
            next[k] = l[k];
          }
        }
        this._l = next;
        this._k = this._c;
      }
    }
  }

  /** @internal */
  private _kill(sub: Sub): void {
    sub.f = sub.r = sub.d = undefined;
    if (this._ec) {
      sub.p = this._dead;
      this._dead = sub;
    } else {
      sub.p = sub.n = undefined;
    }
  }

  /** @internal */
  private _u(sub: Sub): boolean {
    const l = this._l!;
    const e = sub.e;
    const head = l[e]!;
    let emptied = false;
    if (head === sub) {
      if (sub.n) {
        sub.n.p = sub.p;
        l[e] = sub.n;
      } else {
        this._del(e);
        emptied = true;
      }
    } else {
      const prev = sub.p!;
      prev.n = sub.n;
      (sub.n || head).p = prev;
    }
    this._kill(sub);
    return emptied;
  }

  /** @internal */
  private _ter(): void {
    if (this._rl) {
      for (const r of this._rl) {
        if (r.d && !this._a(r.e)) {
          this._er(r);
        }
      }
    }
  }

  /** @internal */
  private _add(sub: Sub): void {
    const e = sub.e;
    const l = (this._l ||= new Events());
    const head = l[e];
    if (head) {
      const tail = head.p!;
      tail.n = head.p = sub;
      sub.p = tail;
      return;
    }
    if (!(e in l)) {
      this._k++;
    }
    l[e] = sub;
    this._c++;
    if (this._rl) {
      for (const r of this._rl) {
        if (r.s && !r.d && this._a(r.e)) {
          this._sr(r);
        }
      }
    }
  }

  /** @internal */
  private _drop(head: Sub): void {
    for (let cur: Sub | undefined = head; cur; ) {
      const next: Sub | undefined = cur.n;
      const d = cur.d;
      this._kill(cur);
      d?.();
      cur = next;
    }
  }

  /** @internal */
  private _call(sub: Sub, data: any, isError?: boolean): void {
    const fn = sub.f;
    if (fn) {
      const d = sub.d;
      if (d) {
        const emptied = this._u(sub);
        d();
        if (emptied) {
          this._ter();
        }
      }
      this._tc(fn, data, isError);
    }
  }

  /** @internal */
  private _m(head: Sub, data: any, isError?: boolean): void {
    if (!head.n) {
      this._call(head, data, isError);
      return;
    }
    const maxV = head.p!.v;
    this._ec++;
    try {
      for (let cur: Sub | undefined = head; cur && cur.v <= maxV; cur = cur.n) {
        this._call(cur, data, isError);
      }
    } finally {
      if (!--this._ec && this._dead) {
        let cur: Sub | undefined = this._dead;
        this._dead = undefined;
        while (cur) {
          const next: Sub | undefined = cur.p;
          cur.p = cur.n = undefined;
          cur = next;
        }
      }
    }
  }

  /** @internal */
  private _h(e: unknown, isError?: boolean): void {
    const errHead = !isError && this._l?.[ERROR_EVENT];
    if (errHead) {
      this._m(errHead, e, true);
    } else {
      console.error(e);
    }
  }

  /** @internal */
  private _sr(relay: RelayListener<TConfig>): void {
    relay.d = STARTING;
    const res = this._tc(relay.s!, this);
    if (relay.d !== STARTING || !relay.s) {
      this._dr(res);
    } else {
      relay.d = res || 1;
    }
  }

  /** @internal */
  private _er(relay: RelayListener<TConfig>): void {
    const pDisposer = relay.d;
    if (pDisposer) {
      relay.d = null;
      this._dr(pDisposer);
    }
  }

  /** @internal */
  private _dr(pDisposer: RelayDisposerState | void): void {
    if (typeof pDisposer === "function") {
      this._tc(pDisposer);
    } else if (isPromise(pDisposer)) {
      pDisposer.then((d) => this._dr(d));
    }
  }

  /** @internal */
  private _tc<TReturn = void>(fn: () => TReturn): Promise<TReturn | undefined> | TReturn | undefined;
  /** @internal */
  private _tc<TReturn = void, TArg = any>(
    fn: (arg: TArg) => TReturn,
    arg: TArg,
    isError?: boolean,
  ): Promise<TReturn | undefined> | TReturn | undefined;
  /** @internal */
  private _tc<TReturn = void, TArg = any>(
    fn: (arg?: TArg) => Promise<TReturn> | TReturn,
    arg?: TArg,
    isError?: boolean,
  ): Promise<TReturn | undefined | void> | TReturn | undefined {
    try {
      const p = fn(arg);
      return isPromise(p) ? p.catch((e) => this._h(e, isError)) : p;
    } catch (e) {
      this._h(e, isError);
    }
  }
}
