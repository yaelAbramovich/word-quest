"use strict";
// A small in-memory stand-in for Firestore, just enough for functions/src/db.js:
//   collection(c).doc(id).get() / .set(value, {merge}) / .delete(),  collection(c).where(field, op, value).get(),  runTransaction(fn),  FieldValue.increment(n)
// Like the real one, transactions are serialised (one finishes before the next one starts), so a test with many quick presses is a fair test.
// `data` is the whole database: a Map of "collection/id" -> object.
function makeFakeFirestore() {
  const data = new Map();
  const snap = (path) => ({ exists: data.has(path), data: () => (data.has(path) ? structuredClone(data.get(path)) : undefined) });
  const apply = (path, value, opts) => {
    const out = { ...((opts && opts.merge && data.get(path)) || {}) };
    for (const [k, x] of Object.entries(value)) out[k] = x && x.__increment !== undefined ? (typeof out[k] === "number" ? out[k] : 0) + x.__increment : x;
    data.set(path, out);
  };
  const ref = (c, id) => ({ path: c + "/" + id, get: async () => snap(c + "/" + id), set: async (v, o) => apply(c + "/" + id, v, o), delete: async () => { data.delete(c + "/" + id); } });
  // collection(c).where(field, op, value).where(...).get() -> { docs: [{ id, data(), ref }] }. Operators: >= <= < > ==. A record without the field is not returned (like the real one).
  const test = (a, op, b) => { if (op === ">=") return a >= b; if (op === "<=") return a <= b; if (op === "<") return a < b; if (op === ">") return a > b; if (op === "==") return a === b; throw new Error("fake Firestore: operator not supported: " + op); };
  const query = (c, conds) => ({
    where: (f, op, v) => query(c, [...conds, [f, op, v]]),
    get: async () => ({ docs: [...data].filter(([p]) => p.startsWith(c + "/")).filter(([, v]) => conds.every(([f, op, x]) => v[f] !== undefined && test(v[f], op, x))).map(([p, v]) => ({ id: p.slice(c.length + 1), data: () => structuredClone(v), ref: ref(c, p.slice(c.length + 1)) })) }),
  });
  let queue = Promise.resolve();
  const firestore = {
    collection: (c) => ({ doc: (id) => ref(c, id), where: (f, op, v) => query(c, [[f, op, v]]) }),
    runTransaction(fn) {
      const run = queue.then(async () => {
        const writes = [];
        const t = { get: async (r) => snap(r.path), set: (r, v, o) => writes.push([r.path, v, o]) };
        const out = await fn(t);
        for (const [p, v, o] of writes) apply(p, v, o);   // writes happen at the end, like the real one
        return out;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return { firestore, FieldValue: { increment: (n) => ({ __increment: n }) }, data };
}
module.exports = { makeFakeFirestore };
