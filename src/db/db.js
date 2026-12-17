import { openDB } from "idb";

const DB_NAME = "salary-tracker-3";
const DB_VERSION = 1;

let dbPromise = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("kv")) {
          db.createObjectStore("kv");
        }
      },
    });
  }
  return dbPromise;
}

export async function dbGet(key, fallback) {
  try {
    const db = await getDB();
    const val = await db.get("kv", key);
    return val !== undefined ? val : fallback;
  } catch {
    return fallback;
  }
}

export async function dbSet(key, value) {
  try {
    const db = await getDB();
    await db.put("kv", value, key);
  } catch (err) {
    console.error(`dbSet failed for key "${key}":`, err);
  }
}

export async function appendMissingEntries(getMissing) {
  const db = await getDB();
  const tx = db.transaction("kv", "readwrite");
  const entries = (await tx.store.get("entries")) ?? [];
  const added = getMissing(entries);
  const next = [...entries, ...added];
  if (added.length) await tx.store.put(next, "entries");
  await tx.done;
  return { next, count: added.length };
}

// Apply a dated local migration and its recovery copy atomically. Never replay
// it after the user edits or deletes a historical record.
export async function migrateEntriesOnce(key, reconcile) {
  const db = await getDB();
  const tx = db.transaction("kv", "readwrite");
  const entries = (await tx.store.get("entries")) ?? [];
  const done = await tx.store.get(key);
  if (done) {
    await tx.done;
    return entries;
  }
  if (!Array.isArray(entries)) {
    tx.abort();
    throw new Error("Formato de lançamentos inesperado");
  }
  const {next, archived} = reconcile(entries);
  if (archived.length) {
    await tx.store.put(archived, key + "Archived");
  }
  await tx.store.put(next, "entries");
  await tx.store.put(true, key);
  await tx.done;
  return next;
}
