// A small fake of the parts of the Firebase Admin SDK that firestoreStore uses. It mirrors the SDK's real
// constraints so the adapter cannot pass by doing something the real SDK would reject:
//   - inside a transaction all reads must come before any write
//   - tx.getAll() needs at least one document
//   - tx.update() on a missing document fails
//   - a transaction that throws applies none of its writes
// It cannot prove the real service behaves the same: `npm run check:checkout` does that against your project.

const SERVER_TS = { __serverTimestamp: true };

export function createFakeAdmin(seed = {}) {
  const data = new Map(Object.entries(seed)); // path -> fields

  const resolve = (value) => (value === SERVER_TS ? new Date() : value);
  const snapshot = (path) => ({
    id: path.split("/").pop(), exists: data.has(path),
    data: () => (data.has(path) ? structuredClone(data.get(path)) : undefined),
    ref: docRef(path),
  });
  const childrenOf = (collectionPath) =>
    [...data.keys()].filter((p) => p.startsWith(collectionPath + "/") && !p.slice(collectionPath.length + 1).includes("/"));

  function docRef(path) {
    return {
      id: path.split("/").pop(), path, __doc: true,
      get: async () => snapshot(path),
      set: async (fields) => { data.set(path, Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, resolve(v)]))); },
      update: async (fields) => {
        if (!data.has(path)) throw new Error(`No document to update: ${path}`);
        data.set(path, { ...data.get(path), ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, resolve(v)])) });
      },
      delete: async () => { data.delete(path); },
      collection: (name) => collectionRef(`${path}/${name}`),
    };
  }
  function query(collectionPath, filters = [], order = null) {
    const run = () => {
      let paths = childrenOf(collectionPath).filter((p) => filters.every(([f, v]) => data.get(p)[f] === v));
      // Like real Firestore: a document without the ordered-by field is left out of the results.
      if (order) paths = paths.filter((p) => order in data.get(p)).sort((a, b) => String(data.get(a)[order]).localeCompare(String(data.get(b)[order])));
      return { docs: paths.map(snapshot), size: paths.length, empty: paths.length === 0 };
    };
    return {
      __query: true, get: async () => run(), run,
      where: (field, op, value) => { if (op !== "==") throw new Error("fake supports == only"); return query(collectionPath, [...filters, [field, value]], order); },
      orderBy: (field) => query(collectionPath, filters, field),
    };
  }
  let autoId = 1;
  function collectionRef(path) {
    return { ...query(path), doc: (id = `auto${autoId++}`) => docRef(`${path}/${id}`) };
  }

  const db = {
    collection: collectionRef,
    async runTransaction(fn) {
      const writes = [];
      let wrote = false;
      const tx = {
        async get(target) {
          if (wrote) throw new Error("Firestore transactions require all reads to be executed before all writes.");
          return target.__query ? target.run() : snapshot(target.path);
        },
        async getAll(...refs) {
          if (wrote) throw new Error("Firestore transactions require all reads to be executed before all writes.");
          if (refs.length === 0) throw new Error("Function Transaction.getAll() requires at least 1 argument.");
          return refs.map((r) => snapshot(r.path));
        },
        set(ref, fields) { wrote = true; writes.push(() => data.set(ref.path, Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, resolve(v)])))); },
        update(ref, fields) {
          wrote = true;
          if (!data.has(ref.path)) throw new Error(`No document to update: ${ref.path}`);
          writes.push(() => data.set(ref.path, { ...data.get(ref.path), ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, resolve(v)])) }));
        },
        delete(ref) { wrote = true; writes.push(() => data.delete(ref.path)); },
      };
      const result = await fn(tx);
      writes.forEach((w) => w()); // commit only if fn finished without throwing
      return result;
    },
  };
  const firestore = () => db;
  firestore.FieldValue = { serverTimestamp: () => SERVER_TS };
  return { firestore, _data: data };
}
