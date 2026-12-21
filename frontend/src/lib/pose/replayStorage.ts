import type { ReplaySession } from "./replayTypes";

export const REPLAY_VAULT_DB_NAME = "form_fitness_replays_v1";
const REPLAY_VAULT_DB_VERSION = 1;
const REPLAY_VAULT_STORE_NAME = "replays";
export const MAX_VAULT_REPLAYS = 10;

export interface ReplayStorageSummary {
  count: number;
  totalBytes: number;
}

interface StoredReplayRecord extends Omit<ReplaySession, "videoUrl"> {
  videoBlob: Blob;
  sizeBytes: number;
  savedAt: number;
  fallbackVideoUrl?: string;
}

const memoryVault = new Map<string, StoredReplayRecord>();
let saveSequence = 0;

function nextSavedAt(): number {
  saveSequence += 1;
  return Date.now() * 1000 + (saveSequence % 1000);
}

function getCreatedAtMs(createdAt: string): number {
  const parsed = Date.parse(createdAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortRecordsNewestFirst(
  records: StoredReplayRecord[]
): StoredReplayRecord[] {
  return [...records].sort((a, b) => {
    const timeDiff = getCreatedAtMs(b.createdAt) - getCreatedAtMs(a.createdAt);
    if (timeDiff !== 0) return timeDiff;
    return b.savedAt - a.savedAt;
  });
}

function createFreshVideoUrl(record: StoredReplayRecord): string {
  if (
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function" &&
    record.videoBlob
  ) {
    try {
      return URL.createObjectURL(record.videoBlob);
    } catch {
      // Fall through to stored URL if createObjectURL fails in a restricted runtime
    }
  }
  return record.fallbackVideoUrl ?? "";
}

function hydrateRecord(record: StoredReplayRecord): ReplaySession {
  return {
    id: record.id,
    source: record.source,
    exercise: record.exercise,
    videoUrl: createFreshVideoUrl(record),
    fileName: record.fileName,
    durationSec: record.durationSec,
    videoWidth: record.videoWidth,
    videoHeight: record.videoHeight,
    mirrored: record.mirrored,
    createdAt: record.createdAt,
    totalReps: record.totalReps,
    goodReps: record.goodReps,
    accuracy: record.accuracy,
    samples: record.samples.map((sample) => ({
      ...sample,
      keypoints: sample.keypoints.map((kp) => [...kp]),
    })),
    repEvents: record.repEvents.map((rep) => ({ ...rep })),
    topCues: [...record.topCues],
  };
}

function getRecordByteSize(record: StoredReplayRecord): number {
  if (Number.isFinite(record.sizeBytes) && record.sizeBytes >= 0) {
    return record.sizeBytes;
  }
  return record.videoBlob?.size ?? 0;
}

async function resolveVideoBlob(
  videoUrl: string,
  explicitBlob?: Blob
): Promise<Blob> {
  if (explicitBlob instanceof Blob) {
    return explicitBlob;
  }

  if (videoUrl && typeof globalThis.fetch === "function") {
    try {
      const response = await globalThis.fetch(videoUrl);
      if (response.ok) {
        return await response.blob();
      }
    } catch {
      // Gracefully fall back to an empty blob if the object URL cannot be fetched
    }
  }

  return new Blob([], { type: "video/webm" });
}

function toStoredRecord(
  session: ReplaySession,
  videoBlob: Blob
): StoredReplayRecord {
  const { videoUrl, ...metadata } = session;
  return {
    ...metadata,
    samples: session.samples.map((sample) => ({
      ...sample,
      keypoints: sample.keypoints.map((kp) => [...kp]),
    })),
    repEvents: session.repEvents.map((rep) => ({ ...rep })),
    topCues: [...session.topCues],
    videoBlob,
    sizeBytes: videoBlob.size,
    savedAt: nextSavedAt(),
    fallbackVideoUrl: videoUrl,
  };
}

function hasIndexedDb(): boolean {
  try {
    return (
      typeof indexedDB !== "undefined" &&
      indexedDB !== null &&
      typeof indexedDB.open === "function"
    );
  } catch {
    return false;
  }
}

function openVaultDatabase(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(
        REPLAY_VAULT_DB_NAME,
        REPLAY_VAULT_DB_VERSION
      );

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(REPLAY_VAULT_STORE_NAME)) {
          db.createObjectStore(REPLAY_VAULT_STORE_NAME, { keyPath: "id" });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function saveToMemoryVault(record: StoredReplayRecord): void {
  memoryVault.set(record.id, record);
  const sorted = sortRecordsNewestFirst(Array.from(memoryVault.values()));
  const toEvict = sorted.slice(MAX_VAULT_REPLAYS);
  for (const stale of toEvict) {
    memoryVault.delete(stale.id);
  }
}

/**
 * Persists a ReplaySession and its raw video Blob into IndexedDB
 * (`form_fitness_replays_v1`), keeping up to the 10 most recent replays.
 * Falls back cleanly to an in-memory store when IndexedDB is unavailable.
 */
export async function saveReplayToVault(
  session: ReplaySession,
  videoBlob?: Blob
): Promise<void> {
  const blob = await resolveVideoBlob(session.videoUrl, videoBlob);
  const record = toStoredRecord(session, blob);

  const db = await openVaultDatabase();
  if (!db) {
    saveToMemoryVault(record);
    return;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(REPLAY_VAULT_STORE_NAME, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("IndexedDB transaction failed"));
      tx.onabort = () =>
        reject(tx.error ?? new Error("IndexedDB transaction aborted"));

      const store = tx.objectStore(REPLAY_VAULT_STORE_NAME);
      store.put(record);

      const getAllReq = store.getAll() as IDBRequest<StoredReplayRecord[]>;
      getAllReq.onsuccess = () => {
        const sorted = sortRecordsNewestFirst(getAllReq.result ?? []);
        const toEvict = sorted.slice(MAX_VAULT_REPLAYS);
        for (const stale of toEvict) {
          store.delete(stale.id);
        }
      };
      getAllReq.onerror = () => {
        reject(getAllReq.error ?? new Error("IndexedDB getAll failed"));
      };
    });
  } catch {
    saveToMemoryVault(record);
  } finally {
    db.close();
  }
}

/**
 * Loads all persisted replays sorted newest-first, rehydrating each entry
 * with a fresh `URL.createObjectURL(blob)` video URL.
 */
export async function loadReplaysFromVault(): Promise<ReplaySession[]> {
  const db = await openVaultDatabase();
  if (!db) {
    return sortRecordsNewestFirst(Array.from(memoryVault.values())).map(
      hydrateRecord
    );
  }

  try {
    const tx = db.transaction(REPLAY_VAULT_STORE_NAME, "readonly");
    const store = tx.objectStore(REPLAY_VAULT_STORE_NAME);
    const records = await idbRequestToPromise(
      store.getAll() as IDBRequest<StoredReplayRecord[]>
    );
    return sortRecordsNewestFirst(records).map(hydrateRecord);
  } catch {
    return sortRecordsNewestFirst(Array.from(memoryVault.values())).map(
      hydrateRecord
    );
  } finally {
    db.close();
  }
}

/**
 * Removes a single replay session from the local vault by id.
 */
export async function deleteReplayFromVault(id: string): Promise<void> {
  if (!id) return;

  const db = await openVaultDatabase();
  if (!db) {
    memoryVault.delete(id);
    return;
  }

  try {
    const tx = db.transaction(REPLAY_VAULT_STORE_NAME, "readwrite");
    const store = tx.objectStore(REPLAY_VAULT_STORE_NAME);
    store.delete(id);
    await waitForTransaction(tx);
  } catch {
    memoryVault.delete(id);
  } finally {
    db.close();
  }
}

/**
 * Clears all saved replays from the local vault.
 */
export async function clearReplayVault(): Promise<void> {
  memoryVault.clear();

  const db = await openVaultDatabase();
  if (!db) return;

  try {
    const tx = db.transaction(REPLAY_VAULT_STORE_NAME, "readwrite");
    const store = tx.objectStore(REPLAY_VAULT_STORE_NAME);
    store.clear();
    await waitForTransaction(tx);
  } catch {
    // Already cleared in-memory fallback
  } finally {
    db.close();
  }
}

/**
 * Returns the number of stored replays and their total persisted video size in bytes.
 */
export async function getReplayStorageSummary(): Promise<ReplayStorageSummary> {
  const db = await openVaultDatabase();
  if (!db) {
    const records = Array.from(memoryVault.values());
    const totalBytes = records.reduce(
      (sum, record) => sum + getRecordByteSize(record),
      0
    );
    return { count: records.length, totalBytes };
  }

  try {
    const tx = db.transaction(REPLAY_VAULT_STORE_NAME, "readonly");
    const store = tx.objectStore(REPLAY_VAULT_STORE_NAME);
    const records = await idbRequestToPromise(
      store.getAll() as IDBRequest<StoredReplayRecord[]>
    );
    const totalBytes = records.reduce(
      (sum, record) => sum + getRecordByteSize(record),
      0
    );
    return { count: records.length, totalBytes };
  } catch {
    const records = Array.from(memoryVault.values());
    const totalBytes = records.reduce(
      (sum, record) => sum + getRecordByteSize(record),
      0
    );
    return { count: records.length, totalBytes };
  } finally {
    db.close();
  }
}
