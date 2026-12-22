import { disposableArray } from "@wopjs/disposable";
import { describe, expect, it, vi } from "vitest";

import { Remitter } from "../src/index";

const nextTick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("edge cases & invariants", () => {
  describe("independent subscriptions & disposer identity", () => {
    it("should allow duplicate registrations with isolated idempotent disposers", () => {
      const spy = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      const d1 = remitter.on("a", spy);
      const d2 = remitter.on("a", spy);

      remitter.emit("a", 1);
      expect(spy).toHaveBeenCalledTimes(2);

      spy.mockClear();
      d1();
      d1(); // idempotent: must not kill d2

      remitter.emit("a", 2);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).lastCalledWith(2);

      spy.mockClear();
      d2();
      expect(remitter.has("a")).toBe(false);
      remitter.emit("a", 3);
      expect(spy).toHaveBeenCalledTimes(0);
    });

    it("should cancel the exact duplicate registration mid-emit", () => {
      const calls: string[] = [];
      const remitter = new Remitter<{ a: number }>();

      const shared = () => calls.push("shared");
      let d2: () => void = () => void 0;
      remitter.on("a", shared);
      remitter.on("a", () => {
        calls.push("mid");
        d2(); // must cancel slot 2, not already-executed slot 0
      });
      d2 = remitter.on("a", shared);

      remitter.emit("a", 1);
      expect(calls).toEqual(["shared", "mid"]);

      // Also verify cancelling already-executed slot 0 leaves slot 2 intact
      const calls2: string[] = [];
      const remitter2 = new Remitter<{ a: number }>();
      const shared2 = () => calls2.push("shared");
      const d1 = remitter2.on("a", shared2);
      remitter2.on("a", () => {
        calls2.push("mid");
        d1();
      });
      remitter2.on("a", shared2);

      remitter2.emit("a", 1);
      expect(calls2).toEqual(["shared", "mid", "shared"]);
    });

    it("should prevent stale disposers from killing new subscriptions after clear or off", () => {
      const spy = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      const d1 = remitter.on("a", spy);
      remitter.clear("a");
      const d2 = remitter.on("a", spy);
      d1(); // stale disposer must be a no-op

      remitter.emit("a", 1);
      expect(spy).toHaveBeenCalledTimes(1);

      remitter.off("a", spy);
      const d3 = remitter.on("a", spy);
      d2(); // stale disposer after off must be a no-op

      spy.mockClear();
      remitter.emit("a", 2);
      expect(spy).toHaveBeenCalledTimes(1);
      d3();
      expect(remitter.has()).toBe(false);
    });

    it("should preserve FIFO order when unlinking head, middle, and tail", () => {
      const order: string[] = [];
      const remitter = new Remitter<{ a: void }>();

      const d1 = remitter.on("a", () => order.push("1"));
      const d2 = remitter.on("a", () => order.push("2"));
      const d3 = remitter.on("a", () => order.push("3"));
      const d4 = remitter.on("a", () => order.push("4"));
      const d5 = remitter.on("a", () => order.push("5"));

      d3(); // middle
      d5(); // tail
      d1(); // head
      const d6 = remitter.on("a", () => order.push("6")); // append after tail/head unlinks

      remitter.emit("a");
      expect(order).toEqual(["2", "4", "6"]);

      d2();
      d4();
      d6();
      expect(remitter.has("a")).toBe(false);
    });

    it("should remove all matching normal and once listeners via off", () => {
      const spy = vi.fn();
      const store = disposableArray();
      const remitter = new Remitter<{ a: number; b: number }>();

      remitter.on("a", spy);
      remitter.on("a", spy);
      store.push(remitter.once("a", spy));
      store.push(remitter.once("a", spy));
      store.push(remitter.once("b", spy));

      expect(store.size()).toBe(3);

      remitter.off("a", spy);

      expect(remitter.has("a")).toBe(false);
      expect(remitter.has("b")).toBe(true);
      expect(store.size()).toBe(1); // both "a" once disposers detached from store, "b" remains

      remitter.emit("a", 1);
      expect(spy).toHaveBeenCalledTimes(0);

      remitter.emit("b", 2);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).lastCalledWith(2);
      expect(store.size()).toBe(0);
    });
  });

  describe("re-entrancy & zero zombie calls during emit", () => {
    it("should skip listeners disposed by earlier listeners and not invoke newly added listeners", () => {
      const calls: string[] = [];
      const remitter = new Remitter<{ a: number }>();

      let dA: () => void = () => void 0;
      let dB: () => void = () => void 0;
      dA = remitter.on("a", (n) => {
        calls.push(`A:${n}`);
        dA(); // self-unlink
        dB(); // unlink next listener
        remitter.on("a", (m) => calls.push(`D:${m}`)); // added mid-emit
      });
      dB = remitter.on("a", (n) => calls.push(`B:${n}`));
      remitter.on("a", (n) => calls.push(`C:${n}`));

      remitter.emit("a", 1);
      expect(calls).toEqual(["A:1", "C:1"]);

      calls.length = 0;
      remitter.emit("a", 2);
      expect(calls).toEqual(["C:2", "D:2"]);
    });

    it("should immediately halt remaining listeners on clear(event), clear(), and dispose() mid-emit", () => {
      const spyB = vi.fn();
      const spyC = vi.fn();
      const spyAny = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      remitter.onAny(spyAny);
      remitter.on("a", () => {
        remitter.clear("a");
        remitter.on("a", spyC);
      });
      remitter.on("a", spyB);

      remitter.emit("a", 1);
      expect(spyB).toHaveBeenCalledTimes(0);
      expect(spyC).toHaveBeenCalledTimes(0);
      expect(spyAny).toHaveBeenCalledTimes(1);

      // clear() during emit also prevents ANY_EVENT from firing
      const spyAny2 = vi.fn();
      const spyB2 = vi.fn();
      const remitter2 = new Remitter<{ a: number }>();
      remitter2.onAny(spyAny2);
      remitter2.on("a", () => {
        remitter2.clear();
      });
      remitter2.on("a", spyB2);

      remitter2.emit("a", 1);
      expect(spyB2).toHaveBeenCalledTimes(0);
      expect(spyAny2).toHaveBeenCalledTimes(0);

      // dispose() during emit
      const spyB3 = vi.fn();
      const remitter3 = new Remitter<{ a: number }>();
      remitter3.on("a", () => remitter3.dispose());
      remitter3.on("a", spyB3);
      remitter3.emit("a", 1);
      expect(spyB3).toHaveBeenCalledTimes(0);
    });

    it("should handle nested recursive emit safely", () => {
      const calls: string[] = [];
      const remitter = new Remitter<{ a: number }>();

      let dB: () => void = () => void 0;
      remitter.on("a", (n) => {
        calls.push(`A:${n}`);
        if (n === 1) {
          dB();
          remitter.on("a", (m) => calls.push(`C:${m}`));
          remitter.emit("a", 2);
        }
      });
      dB = remitter.on("a", (n) => calls.push(`B:${n}`));

      remitter.emit("a", 1);
      expect(calls).toEqual(["A:1", "A:2", "C:2"]);
    });

    it("should release dead subscription links after nested emit completes", () => {
      const remitter = new Remitter<{ a: number }>();
      let d1: () => void = () => void 0;
      let d2: () => void = () => void 0;
      let nestedFired = false;

      d1 = remitter.on("a", (n) => {
        if (n === 1) {
          d1();
          d2();
          remitter.emit("a", 2);
        }
      });
      d2 = remitter.on("a", () => {
        nestedFired = true;
      });
      remitter.on("a", (n) => {
        if (n === 2) {
          remitter.clear("a");
        }
      });
      remitter.on("a", () => void 0);

      remitter.emit("a", 1);
      expect(nestedFired).toBe(false);
      expect(remitter.has("a")).toBe(false);
      expect((remitter as unknown as { _dead?: unknown })._dead).toBeUndefined();
    });
  });

  describe("once & abortable safety", () => {
    it("should not double-fire once if abortable hook triggers synchronous re-entrant emit", () => {
      const spy = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      const off = remitter.once("a", spy) as (() => void) & { abortable: (cb: () => void) => void };
      off.abortable(() => {
        remitter.emit("a", 999);
      });

      remitter.emit("a", 1);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).lastCalledWith(1);
    });

    it("should detach once disposers from DisposableStore on clear(event) and clear()", () => {
      const store = disposableArray();
      const remitter = new Remitter<{ a: number; b: number }>();

      store.push(remitter.once("a", vi.fn()));
      store.push(remitter.once("a", vi.fn()));
      store.push(remitter.once("a", vi.fn()));
      store.push(remitter.once("b", vi.fn()));
      expect(store.size()).toBe(4);

      remitter.clear("a");
      expect(store.size()).toBe(1);

      remitter.clear();
      expect(store.size()).toBe(0);
    });

    it("should skip once listener cancelled by an earlier listener during emit", () => {
      const spyOnce = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      let cancelOnce: () => void = () => void 0;
      remitter.on("a", () => cancelOnce());
      cancelOnce = remitter.once("a", spyOnce);

      remitter.emit("a", 1);
      expect(spyOnce).toHaveBeenCalledTimes(0);
      expect(remitter.has("a")).toBe(true);
    });

    it("should stop relay when multiple once listeners all fire and empty the event", () => {
      const stopRelay = vi.fn();
      const spy1 = vi.fn();
      const spy2 = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      remitter.remit("a", () => stopRelay);
      remitter.once("a", spy1);
      remitter.once("a", spy2);

      remitter.emit("a", 1);
      expect(spy1).toHaveBeenCalledTimes(1);
      expect(spy2).toHaveBeenCalledTimes(1);
      expect(remitter.has("a")).toBe(false);
      expect(stopRelay).toHaveBeenCalledTimes(1);
    });
  });

  describe("event map compaction, special keys & falsy names", () => {
    it("should compact dead event slots while preserving live string and Symbol keys", () => {
      const sym = Symbol("custom");
      const spyKeep = vi.fn();
      const spySym = vi.fn();
      const remitter = new Remitter<Record<PropertyKey, number>>();

      const dKeep = remitter.on("keep", spyKeep);
      const dSym = remitter.on(sym, spySym);

      // Churn 20 distinct dynamic keys to trigger compaction (_k - _c >= 16 && _k >= 2 * _c)
      for (let i = 0; i < 20; i++) {
        const d = remitter.on(`dyn_${i}`, () => void 0);
        d();
      }

      // Live keys must survive compaction intact
      expect(remitter.has("keep")).toBe(true);
      expect(remitter.has(sym)).toBe(true);
      remitter.emit("keep", 10);
      remitter.emit(sym, 20);
      expect(spyKeep).toHaveBeenCalledTimes(1);
      expect(spyKeep).lastCalledWith(10);
      expect(spySym).toHaveBeenCalledTimes(1);
      expect(spySym).lastCalledWith(20);

      // Trigger full drop compaction when _c drops to 0 at exactly _k === 16
      const fresh = new Remitter<Record<string, number>>();
      const batchDisposers: Array<() => void> = [];
      for (let i = 0; i < 16; i++) {
        batchDisposers.push(fresh.on(`b_${i}`, () => void 0));
      }
      for (const dispose of batchDisposers) {
        dispose();
      }
      expect(fresh.has()).toBe(false);

      // Also verify compaction triggered via clear(eventName)
      const fresh2 = new Remitter<Record<string, number>>();
      for (let i = 0; i < 16; i++) {
        fresh2.on(`c_${i}`, () => void 0);
      }
      for (let i = 0; i < 16; i++) {
        fresh2.clear(`c_${i}`);
      }
      expect(fresh2.has()).toBe(false);

      // Also verify full-drop compaction triggered mid-emit (_ec > 0 keeps _v monotonic)
      const fresh3 = new Remitter<Record<string, number>>();
      const spySecond = vi.fn();
      for (let i = 1; i < 16; i++) {
        fresh3.on(`m_${i}`, () => void 0);
      }
      let versionDuringEmit = 0;
      fresh3.on("m_0", () => {
        for (let i = 0; i < 16; i++) {
          fresh3.clear(`m_${i}`);
        }
        versionDuringEmit = (fresh3 as unknown as { _v: number })._v;
      });
      fresh3.on("m_0", spySecond);
      fresh3.emit("m_0", 1);
      expect(versionDuringEmit).toBeGreaterThanOrEqual(17);
      expect(spySecond).toHaveBeenCalledTimes(0);
      expect(fresh3.has()).toBe(false);

      dKeep();
      dSym();
      expect(remitter.has()).toBe(false);

      // Re-using after full drop works normally
      const spyAfter = vi.fn();
      remitter.on("keep", spyAfter);
      remitter.emit("keep", 30);
      expect(spyAfter).toHaveBeenCalledTimes(1);
      expect(spyAfter).lastCalledWith(30);
    });

    it("should handle empty string and 0 event names without wiping other events", () => {
      const spyEmpty = vi.fn();
      const spyZero = vi.fn();
      const spyKeep = vi.fn();
      const remitter = new Remitter<{ "": number; 0: number; keep: number }>();

      remitter.on("", spyEmpty);
      remitter.on(0, spyZero);
      remitter.on("keep", spyKeep);

      expect(remitter.has("")).toBe(true);
      expect(remitter.has(0)).toBe(true);

      remitter.clear("");
      expect(remitter.has("")).toBe(false);
      expect(remitter.has(0)).toBe(true);
      expect(remitter.has("keep")).toBe(true);

      remitter.clear(0);
      expect(remitter.has(0)).toBe(false);
      expect(remitter.has("keep")).toBe(true);

      remitter.emit("keep", 1);
      expect(spyKeep).toHaveBeenCalledTimes(1);
    });

    it("should handle prototype-named keys safely", () => {
      const spyProto = vi.fn();
      const spyCtor = vi.fn();
      const remitter = new Remitter<Record<string, number>>();

      remitter.on("__proto__", spyProto);
      remitter.on("constructor", spyCtor);

      expect(remitter.has("toString")).toBe(false);
      expect(remitter.has("__proto__")).toBe(true);
      expect(remitter.has("constructor")).toBe(true);

      remitter.emit("__proto__", 1);
      remitter.emit("constructor", 2);
      expect(spyProto).lastCalledWith(1);
      expect(spyCtor).lastCalledWith(2);

      remitter.clear("__proto__");
      expect(remitter.has("__proto__")).toBe(false);
      expect(remitter.has("constructor")).toBe(true);
    });

    it("should safely clear when event map is retained empty", () => {
      const remitter = new Remitter<{ a: number }>();
      const d = remitter.on("a", vi.fn());
      d();
      expect(remitter.has()).toBe(false);
      remitter.clear("a"); // absent key must not underflow _c
      remitter.clear(); // retained empty map
      expect(remitter.has()).toBe(false);
    });
  });

  describe("error handling", () => {
    it("should not recurse infinitely when an ERROR_EVENT listener throws or rejects", async () => {
      const consoleErrorMock = vi.spyOn(console, "error").mockImplementation(() => void 0);
      const err1 = new Error("primary");
      const err2 = new Error("sync-in-onError");
      const err3 = new Error("async-in-onError");
      const spyAfter = vi.fn();

      const remitter = new Remitter<{ a: number }>();
      remitter.onError(() => {
        throw err2;
      });
      remitter.onError(async () => {
        await Promise.resolve();
        throw err3;
      });
      remitter.on("a", () => {
        throw err1;
      });
      remitter.on("a", spyAfter);

      remitter.emit("a", 1);
      await nextTick();

      // Primary second listener still ran; both onError failures fell back to console.error
      expect(spyAfter).toHaveBeenCalledTimes(1);
      expect(consoleErrorMock).toHaveBeenCalledWith(err2);
      expect(consoleErrorMock).toHaveBeenCalledWith(err3);

      consoleErrorMock.mockRestore();
    });
  });

  describe("remit lifecycle & re-entrancy", () => {
    it("should immediately dispose relay if start synchronously emits to a once listener", () => {
      const relayDisposer = vi.fn();
      const onceSpy = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      remitter.remit("a", (r) => {
        r.emit("a", 42);
        return relayDisposer;
      });

      remitter.once("a", onceSpy);

      expect(onceSpy).toHaveBeenCalledTimes(1);
      expect(onceSpy).lastCalledWith(42);
      expect(remitter.has("a")).toBe(false);
      expect(relayDisposer).toHaveBeenCalledTimes(1);

      // Emitting again must not re-fire the once listener
      remitter.emit("a", 99);
      expect(onceSpy).toHaveBeenCalledTimes(1);
    });

    it("should not double-start remitAny when start synchronously adds another listener", () => {
      const startSpy = vi.fn();
      const stopSpy = vi.fn();
      const remitter = new Remitter<{ a: number; b: number }>();

      remitter.remitAny((r) => {
        startSpy();
        r.on("b", () => void 0);
        return stopSpy;
      });

      remitter.on("a", () => void 0);
      expect(startSpy).toHaveBeenCalledTimes(1);

      remitter.dispose();
      expect(stopSpy).toHaveBeenCalledTimes(1);
    });

    it("should stop all relays on dispose even if an earlier relay disposer re-subscribes", () => {
      const stop1 = vi.fn();
      const stop2 = vi.fn();
      const remitter = new Remitter<{ a: number; b: number }>();

      remitter.remit("a", () => () => {
        stop1();
        remitter.on("b", () => void 0);
      });
      remitter.remitAny(() => stop2);

      remitter.on("a", () => void 0);
      remitter.dispose();

      expect(stop1).toHaveBeenCalledTimes(1);
      expect(stop2).toHaveBeenCalledTimes(1);
    });

    it("should handle multiple relays disposal idempotently and safely during start", async () => {
      const consoleErrorMock = vi.spyOn(console, "error").mockImplementation(() => void 0);
      const stop1 = vi.fn();
      const stop2 = vi.fn();
      const start2 = vi.fn(() => stop2);
      const stop3 = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      let dispose2: () => void = () => void 0;
      const dispose1 = remitter.remit("a", () => {
        dispose2(); // remove relay 2 before it starts
        return stop1;
      });
      dispose2 = remitter.remit("a", start2);
      const dispose3 = remitter.remit("a", (async () => {
        await Promise.resolve();
        return stop3;
      }) as any);

      remitter.on("a", () => void 0);
      expect(start2).toHaveBeenCalledTimes(0);
      expect(stop2).toHaveBeenCalledTimes(0);

      dispose1();
      dispose1(); // idempotent
      expect(stop1).toHaveBeenCalledTimes(1);

      dispose3(); // stop async relay before it resolves
      await nextTick();
      expect(stop3).toHaveBeenCalledTimes(1);
      expect(consoleErrorMock).toHaveBeenCalledTimes(0);

      consoleErrorMock.mockRestore();
    });

    it("should ignore non-function/void relay return values safely on stop", () => {
      const remitter = new Remitter<{ a: number; b: number }>();

      // start returns undefined while synchronously emptying via once
      remitter.remit("a", ((r: Remitter<{ a: number; b: number }>) => {
        r.emit("a", 1);
      }) as any);
      const onceSpy = vi.fn();
      remitter.once("a", onceSpy);
      expect(onceSpy).toHaveBeenCalledTimes(1);
      expect(remitter.has("a")).toBe(false);

      // start returns a truthy non-function, non-thenable value
      remitter.remit("b", (() => ({ notADisposer: true })) as any);
      const d = remitter.on("b", vi.fn());
      expect(() => d()).not.toThrow();
    });

    it("should not start remitAny when an earlier relay synchronously empties the remitter", () => {
      const stopA = vi.fn();
      const startAny = vi.fn(() => stopAny);
      const stopAny = vi.fn();
      const onceSpy = vi.fn();
      const remitter = new Remitter<{ a: number }>();

      remitter.remit("a", (r) => {
        r.emit("a", 1);
        return stopA;
      });
      remitter.remitAny(startAny);

      remitter.once("a", onceSpy);

      expect(onceSpy).toHaveBeenCalledTimes(1);
      expect(stopA).toHaveBeenCalledTimes(1);
      expect(remitter.has()).toBe(false);
      expect(startAny).toHaveBeenCalledTimes(0);
      expect(stopAny).toHaveBeenCalledTimes(0);

      // A persistent listener still starts remitAny normally afterwards
      const d = remitter.on("a", vi.fn());
      expect(startAny).toHaveBeenCalledTimes(1);
      d();
      expect(stopAny).toHaveBeenCalledTimes(1);
    });

    it("should safely handle re-entrant remit disposal during remitter.dispose()", () => {
      const consoleErrorMock = vi.spyOn(console, "error").mockImplementation(() => void 0);
      const order: string[] = [];
      const remitter = new Remitter<{ a: number }>();

      let dispose2: () => void = () => void 0;
      remitter.remit("a", () => () => {
        order.push("stop1-before");
        dispose2();
        order.push("stop1-after");
      });
      dispose2 = remitter.remit("a", () => () => {
        order.push("stop2");
      });

      const dispose3 = remitter.remit("a", () => () => {
        order.push("stop3");
      });
      const dispose4 = remitter.remit("a", () => () => {
        order.push("stop4");
      });
      const off = remitter.once("a", vi.fn()) as (() => void) & { abortable: (cb: () => void) => void };
      off.abortable(() => {
        order.push("abort-once");
        dispose3();
      });

      remitter.dispose();

      expect(consoleErrorMock).toHaveBeenCalledTimes(0);
      expect(order).toEqual(["abort-once", "stop3", "stop1-before", "stop2", "stop1-after", "stop4"]);

      // Calling both previously-used and uncalled remit disposers after dispose() is an idempotent no-op
      dispose2();
      dispose3();
      dispose4();
      expect(order).toHaveLength(6);

      consoleErrorMock.mockRestore();
    });

    it("should dispose superseded relay disposer when start re-entrantly clears and re-subscribes", () => {
      const stop1 = vi.fn();
      const stop2 = vi.fn();
      const remitter = new Remitter<{ a: number }>();
      let runs = 0;

      remitter.remit("a", (r) => {
        runs++;
        if (runs === 1) {
          r.clear("a");
          r.on("a", vi.fn());
          return stop1;
        }
        return stop2;
      });

      remitter.on("a", vi.fn());

      expect(runs).toBe(2);
      expect(stop1).toHaveBeenCalledTimes(1);
      expect(stop2).toHaveBeenCalledTimes(0);

      remitter.clear("a");
      expect(stop2).toHaveBeenCalledTimes(1);
    });

    it("should allow relay restart when start throws and onError clears the event", () => {
      const stop2 = vi.fn();
      const remitter = new Remitter<{ a: number }>();
      const err = new Error("start-failed");
      let runs = 0;

      remitter.onError((e) => {
        if (e === err) {
          remitter.clear("a");
        }
      });

      remitter.remit("a", () => {
        runs++;
        if (runs === 1) {
          throw err;
        }
        return stop2;
      });

      remitter.on("a", vi.fn());
      expect(runs).toBe(1);
      expect(remitter.has("a")).toBe(false);

      const d = remitter.on("a", vi.fn());
      expect(runs).toBe(2);
      expect(stop2).toHaveBeenCalledTimes(0);

      d();
      expect(stop2).toHaveBeenCalledTimes(1);
    });

    it("should coordinate specific-event relays with onAny and falsy event names", () => {
      const stopA = vi.fn();
      const startA = vi.fn(() => stopA);
      const stopEmpty = vi.fn();
      const startEmpty = vi.fn(() => stopEmpty);
      const stopZero = vi.fn();
      const startZero = vi.fn(() => stopZero);
      const remitter = new Remitter<{ a: number; "": number; 0: number }>();

      remitter.remit("a", startA);
      remitter.remit("", startEmpty);
      remitter.remit(0, startZero);

      const dAny = remitter.onAny(vi.fn());
      expect(startA).toHaveBeenCalledTimes(1);
      expect(startEmpty).toHaveBeenCalledTimes(1);
      expect(startZero).toHaveBeenCalledTimes(1);

      const dA = remitter.on("a", vi.fn());
      dA();
      // Relay stays alive while onAny is active
      expect(stopA).toHaveBeenCalledTimes(0);

      dAny();
      expect(stopA).toHaveBeenCalledTimes(1);
      expect(stopEmpty).toHaveBeenCalledTimes(1);
      expect(stopZero).toHaveBeenCalledTimes(1);

      const dEmpty = remitter.on("", vi.fn());
      const dZero = remitter.on(0, vi.fn());
      expect(startEmpty).toHaveBeenCalledTimes(2);
      expect(startZero).toHaveBeenCalledTimes(2);
      dEmpty();
      dZero();
      expect(stopEmpty).toHaveBeenCalledTimes(2);
      expect(stopZero).toHaveBeenCalledTimes(2);
    });
  });
});
