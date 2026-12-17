import { pendingLeave } from "../utils/fujiLeave.js";
import { reconcileWorkPeriod, WORK_MIGRATION_KEY } from "../utils/workPeriod.js";
import { useState, useEffect } from "react";
import { appendMissingEntries, dbGet, dbSet, migrateEntriesOnce } from "../db/db.js";

const KEY = "entries";

export function useEntries() {
  const [entries, setEntriesState] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function initialize() {
      if (!(await dbGet("fujiClosed20261211", false))) {
        await appendMissingEntries(pendingLeave);
        await dbSet("fujiClosed20261211", true);
      }
      return migrateEntriesOnce(WORK_MIGRATION_KEY, reconcileWorkPeriod);
    }
    initialize().catch(()=>dbGet(KEY, [])).then(setEntriesState).finally(()=>setLoading(false));
  }, []);

  function setEntries(next) {
    const val = typeof next === "function" ? next(entries) : next;
    setEntriesState(val);
    dbSet(KEY, val);
  }

  function addEntry(entry) {
    setEntries(prev => [...prev.filter(e => e.id !== entry.id), entry]);
  }

  function deleteEntry(id) {
    setEntries(prev => prev.filter(e => e.id !== id));
  }

  async function appendMissing(getMissing) {
    const { next, count } = await appendMissingEntries(getMissing);
    setEntriesState(next);
    return count;
  }

  return { entries, appendMissing, setEntries, addEntry, deleteEntry, loading };
}
