import { useEffect, useState, useMemo } from "react";
import { sites } from "./sites";
import {
  keyFor,
  plan,
  record,
  samples,
  type Log,
  type Revision,
} from "./planning";
import type { Day } from "./model";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("snorkelcast-windows-v1", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("days");
    request.onsuccess = () => resolve(request.result);
    request.onerror = request.onblocked = () => reject();
  });
}
async function restore(today: string): Promise<Log> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("days", "readwrite");
    const store = tx.objectStore("days");
    store.delete(IDBKeyRange.upperBound(today, true));
    const log: Log = {};
    const cursor = store.openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      if (
        Array.isArray(c.value) &&
        c.value[0]?.pick &&
        Array.isArray(c.value[0]?.samples)
      )
        log[String(c.key)] = c.value;
      c.continue();
    };
    tx.oncomplete = () => resolve(log);
    tx.onabort = () => reject();
    db.close();
  });
}
async function persist(changes: [string, Revision[]][]) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("days", "readwrite");
    const store = tx.objectStore("days");
    for (const [key, entries] of changes) {
      const read = store.get(key);
      read.onsuccess = () => {
        const saved: Revision[] = read.result ?? [];
        if (!saved.length || saved[0].at < entries[0].at)
          store.put(entries, key);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject();
    db.close();
  });
}
export function usePlans(raw: Day[][], today: string, times: number[]) {
  const [log, setLog] = useState<Log | null>(null);
  const [memory, setMemory] = useState(false);
  useEffect(() => {
    let active = true;
    restore(today)
      .then((value) => {
        if (active) setLog(value);
      })
      .catch(() => {
        if (active) {
          setMemory(true);
          setLog((old) => old ?? {});
        }
      });
    return () => {
      active = false;
    };
  }, [today]);
  const plans = useMemo(
    () =>
      raw.map((days, i) =>
        days.map((day) => {
          const key = keyFor(sites[i].name, day.date);
          const history = log?.[key] ?? [];
          const values = samples(day, sites[i].tidal);
          const result = plan(values, history[0]?.pick.start);
          return { key, values, history, result };
        }),
      ),
    [raw, log],
  );
  // Let the initial forecast and buoy responses settle before committing a revision.
  useEffect(() => {
    if (!log) return;
    const timer = setTimeout(() => {
      const at = Date.now();
      const changes: [string, Revision[]][] = [];
      plans.forEach((days, i) => {
        if (!times[i] || at - times[i] >= 3600000) return;
        for (const { key, history, values } of days) {
          const updated = record(history, values, at);
          if (updated !== history) changes.push([key, updated]);
        }
      });
      if (!changes.length) return;
      setLog({ ...log, ...Object.fromEntries(changes) });
      if (!memory) persist(changes).catch(() => setMemory(true));
    }, 1500);
    return () => clearTimeout(timer);
  }, [plans, log, memory, times]);
  return { plans, memory };
}
