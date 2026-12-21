import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  REPLAY_VAULT_DB_NAME,
  MAX_VAULT_REPLAYS,
  saveReplayToVault,
  loadReplaysFromVault,
  deleteReplayFromVault,
  clearReplayVault,
  getReplayStorageSummary,
} from "../replayStorage";
import type { ReplaySession } from "../replayTypes";

function makeReplay(
  id: string,
  overrides: Partial<ReplaySession> = {}
): ReplaySession {
  return {
    id,
    source: "recorded",
    exercise: "squats",
    videoUrl: `blob:https://formfitness.local/${id}`,
    fileName: `${id}.webm`,
    durationSec: 12.4,
    videoWidth: 1280,
    videoHeight: 720,
    mirrored: true,
    createdAt: "2026-12-21T10:00:00.000Z",
    totalReps: 5,
    goodReps: 4,
    accuracy: 80,
    samples: [
      {
        timeSec: 0,
        reps: 0,
        goodReps: 0,
        grade: "READY",
        feedback: "Drop hips to parallel.",
        keypoints: [[0.5, 0.5, 0.9]],
        primaryAngle: 170,
      },
      {
        timeSec: 3.1,
        reps: 1,
        goodReps: 1,
        grade: "GOOD",
        feedback: "Solid depth.",
        keypoints: [[0.5, 0.6, 0.95]],
        primaryAngle: 92,
      },
    ],
    repEvents: [
      {
        repNumber: 1,
        timeSec: 3.1,
        good: true,
        feedback: "Solid depth.",
        primaryAngle: 92,
      },
    ],
    topCues: ["Solid depth."],
    ...overrides,
  };
}

/**
 * Lightweight mock IndexedDB implementation to exercise the IDB code path
 * directly in jsdom without external dependencies.
 */
function createMockIndexedDb() {
  const stores = new Map<string, Map<string, unknown>>();
  const openedDatabases: string[] = [];

  const schedule = (fn: () => void) => {
    queueMicrotask(fn);
  };

  const makeRequest = <T,>(executor: () => T): IDBRequest<T> => {
    const req = {
      result: undefined as unknown as T,
      error: null as DOMException | null,
      onsuccess: null as ((ev: Event) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    schedule(() => {
      try {
        req.result = executor();
        req.onsuccess?.(new Event("success"));
      } catch (err) {
        req.error = err as DOMException;
        req.onerror?.(new Event("error"));
      }
    });
    return req as unknown as IDBRequest<T>;
  };

  const mockIndexedDb = {
    open(name: string) {
      openedDatabases.push(name);
      const openReq = {
        result: null as unknown as IDBDatabase,
        error: null,
        onupgradeneeded: null as ((ev: IDBVersionChangeEvent) => void) | null,
        onsuccess: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onblocked: null as ((ev: Event) => void) | null,
      };

      const db = {
        objectStoreNames: {
          contains: (storeName: string) => stores.has(storeName),
        },
        createObjectStore: (storeName: string) => {
          if (!stores.has(storeName)) {
            stores.set(storeName, new Map());
          }
          return {} as IDBObjectStore;
        },
        transaction: (storeName: string) => {
          const storeMap = stores.get(storeName) ?? new Map<string, unknown>();
          stores.set(storeName, storeMap);
          let pendingOps = 0;
          let completeScheduled = false;

          const tx = {
            error: null,
            oncomplete: null as ((ev: Event) => void) | null,
            onerror: null as ((ev: Event) => void) | null,
            onabort: null as ((ev: Event) => void) | null,
            objectStore: () => {
              const maybeComplete = () => {
                if (pendingOps === 0 && !completeScheduled) {
                  completeScheduled = true;
                  setTimeout(() => {
                    if (pendingOps === 0) {
                      tx.oncomplete?.(new Event("complete"));
                    } else {
                      completeScheduled = false;
                    }
                  }, 0);
                }
              };

              const runOp = <T,>(executor: () => T): IDBRequest<T> => {
                pendingOps += 1;
                const req = makeRequest(() => executor());
                const wrapped = req;
                schedule(() => {
                  pendingOps -= 1;
                  maybeComplete();
                });
                return wrapped;
              };

              return {
                put: (value: { id: string }) =>
                  runOp(() => {
                    storeMap.set(value.id, value);
                    return value.id;
                  }),
                getAll: () => runOp(() => Array.from(storeMap.values())),
                delete: (key: string) =>
                  runOp(() => {
                    storeMap.delete(key);
                    return undefined;
                  }),
                clear: () =>
                  runOp(() => {
                    storeMap.clear();
                    return undefined;
                  }),
              };
            },
          };
          return tx as unknown as IDBTransaction;
        },
        close: vi.fn(),
      } as unknown as IDBDatabase;

      schedule(() => {
        openReq.result = db;
        openReq.onupgradeneeded?.({} as IDBVersionChangeEvent);
        openReq.onsuccess?.(new Event("success"));
      });

      return openReq as unknown as IDBOpenDBRequest;
    },
  };

  return { mockIndexedDb, openedDatabases };
}

describe("replayStorage (in-memory fallback when indexedDB is unavailable)", () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  let urlCounter = 0;

  beforeEach(async () => {
    urlCounter = 0;
    URL.createObjectURL = vi.fn(() => {
      urlCounter += 1;
      return `blob:rehydrated-${urlCounter}`;
    });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const text = `video-payload-${String(input)}`;
      const blob = new Blob([text], { type: "video/webm" });
      return {
        ok: true,
        blob: async () => blob,
      } as unknown as Response;
    });
    await clearReplayVault();
  });

  afterEach(async () => {
    await clearReplayVault();
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    vi.restoreAllMocks();
  });

  it("saves replays, rehydrates fresh object URLs, and loads newest-first", async () => {
    const older = makeReplay("rep-old", {
      exercise: "pushups",
      createdAt: "2026-12-20T09:00:00.000Z",
      accuracy: 72,
    });
    const newer = makeReplay("rep-new", {
      exercise: "squats",
      createdAt: "2026-12-21T14:30:00.000Z",
      accuracy: 92,
    });

    await saveReplayToVault(older);
    await saveReplayToVault(newer);

    const loaded = await loadReplaysFromVault();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].id).toBe("rep-new");
    expect(loaded[1].id).toBe("rep-old");

    expect(loaded[0].exercise).toBe("squats");
    expect(loaded[0].accuracy).toBe(92);
    expect(loaded[0].videoUrl).toBe("blob:rehydrated-1");
    expect(loaded[1].videoUrl).toBe("blob:rehydrated-2");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2);
  });

  it("evicts oldest entries beyond the 10-replay storage cap", async () => {
    expect(MAX_VAULT_REPLAYS).toBe(10);

    for (let i = 1; i <= 12; i++) {
      const day = String(i).padStart(2, "0");
      await saveReplayToVault(
        makeReplay(`replay-${i}`, {
          createdAt: `2026-12-${day}T12:00:00.000Z`,
          accuracy: 50 + i * 3,
        })
      );
    }

    const loaded = await loadReplaysFromVault();
    expect(loaded).toHaveLength(10);

    const ids = loaded.map((r) => r.id);
    expect(ids[0]).toBe("replay-12");
    expect(ids[9]).toBe("replay-3");
    expect(ids).not.toContain("replay-1");
    expect(ids).not.toContain("replay-2");
  });

  it("deletes a specific replay by id without affecting remaining entries", async () => {
    await saveReplayToVault(
      makeReplay("r1", { createdAt: "2026-12-19T10:00:00.000Z" })
    );
    await saveReplayToVault(
      makeReplay("r2", { createdAt: "2026-12-20T10:00:00.000Z" })
    );
    await saveReplayToVault(
      makeReplay("r3", { createdAt: "2026-12-21T10:00:00.000Z" })
    );

    await deleteReplayFromVault("r2");

    const loaded = await loadReplaysFromVault();
    expect(loaded.map((r) => r.id)).toEqual(["r3", "r1"]);
  });

  it("clears all replays from the vault", async () => {
    await saveReplayToVault(makeReplay("a"));
    await saveReplayToVault(makeReplay("b"));
    expect((await loadReplaysFromVault()).length).toBe(2);

    await clearReplayVault();
    expect(await loadReplaysFromVault()).toEqual([]);
    expect(await getReplayStorageSummary()).toEqual({
      count: 0,
      totalBytes: 0,
    });
  });

  it("reports accurate count and totalBytes in getReplayStorageSummary", async () => {
    const blobA = new Blob([new Uint8Array(256)], { type: "video/webm" });
    const blobB = new Blob([new Uint8Array(512)], { type: "video/webm" });

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const target = String(input);
      const blob = target.includes("clip-a") ? blobA : blobB;
      return {
        ok: true,
        blob: async () => blob,
      } as unknown as Response;
    });

    await saveReplayToVault(makeReplay("clip-a"));
    await saveReplayToVault(makeReplay("clip-b"));

    const summary = await getReplayStorageSummary();
    expect(summary).toEqual({
      count: 2,
      totalBytes: 768,
    });
  });

  it("gracefully saves metadata when videoUrl fetch fails", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("blob url expired");
    });

    await saveReplayToVault(makeReplay("offline-clip", { totalReps: 8 }));

    const loaded = await loadReplaysFromVault();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe("offline-clip");
    expect(loaded[0].totalReps).toBe(8);
  });
});

describe("replayStorage (IndexedDB persistence path)", () => {
  const originalIndexedDb = globalThis.indexedDB;
  const originalFetch = globalThis.fetch;
  const originalCreateObjectURL = URL.createObjectURL;

  beforeEach(() => {
    let idx = 0;
    URL.createObjectURL = vi.fn(() => `blob:idb-rehydrated-${++idx}`);
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      blob: async () => new Blob([new Uint8Array(128)], { type: "video/webm" }),
    })) as unknown as typeof fetch;
  });

  afterEach(() => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      writable: true,
      value: originalIndexedDb,
    });
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    vi.restoreAllMocks();
  });

  it("uses form_fitness_replays_v1 IndexedDB store for save, load, eviction, delete, summary, and clear", async () => {
    const { mockIndexedDb, openedDatabases } = createMockIndexedDb();
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      writable: true,
      value: mockIndexedDb,
    });

    await saveReplayToVault(
      makeReplay("idb-1", { createdAt: "2026-12-20T08:00:00.000Z" })
    );
    await saveReplayToVault(
      makeReplay("idb-2", { createdAt: "2026-12-21T08:00:00.000Z" })
    );

    expect(openedDatabases).toContain(REPLAY_VAULT_DB_NAME);
    expect(REPLAY_VAULT_DB_NAME).toBe("form_fitness_replays_v1");

    const loaded = await loadReplaysFromVault();
    expect(loaded.map((r) => r.id)).toEqual(["idb-2", "idb-1"]);
    expect(loaded[0].videoUrl).toBe("blob:idb-rehydrated-1");

    const summary = await getReplayStorageSummary();
    expect(summary).toEqual({ count: 2, totalBytes: 256 });

    await deleteReplayFromVault("idb-1");
    expect((await loadReplaysFromVault()).map((r) => r.id)).toEqual(["idb-2"]);

    await clearReplayVault();
    expect(await loadReplaysFromVault()).toEqual([]);

    // Verify max-10 eviction through the IndexedDB transaction path
    for (let i = 1; i <= 11; i++) {
      const day = String(i).padStart(2, "0");
      await saveReplayToVault(
        makeReplay(`idb-cap-${i}`, {
          createdAt: `2026-12-${day}T09:00:00.000Z`,
        })
      );
    }
    const capped = await loadReplaysFromVault();
    expect(capped).toHaveLength(10);
    expect(capped[0].id).toBe("idb-cap-11");
    expect(capped.map((r) => r.id)).not.toContain("idb-cap-1");
  });
});
