/**
 * Shared by the export and import tools: opens the database with an
 * administrator's Google credentials, and turns its special values (dates and
 * picture bytes) into plain JSON and back without losing anything.
 *
 * These tools are run by the project's owner on their own computer, signed in
 * with:  gcloud auth application-default login
 * They are never part of the editor or the website.
 */
import { Timestamp } from 'firebase-admin/firestore';

export const arg = (name, fallback = '') => {
  const args = process.argv.slice(2);
  return args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] || '' : fallback;
};
export const flag = (name) => process.argv.slice(2).includes(`--${name}`);

export async function openProject(projectId) {
  if (!/^[a-z0-9-]{4,40}$/.test(projectId)) throw new Error('Give the Firebase project id with --project <id>');
  const { initializeApp, applicationDefault } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { getAuth } = await import('firebase-admin/auth');
  const app = initializeApp({ credential: applicationDefault(), projectId }, `cms-${projectId}-${Date.now()}`);
  return { db: getFirestore(app), auth: getAuth(app) };
}

export function encode(value) {
  if (value instanceof Timestamp) return { __type: 'time', seconds: value.seconds, nanoseconds: value.nanoseconds };
  if (value instanceof Uint8Array) return { __type: 'bytes', base64: Buffer.from(value).toString('base64') };
  if (Array.isArray(value)) return value.map(encode);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
  return value;
}

export function decode(value) {
  if (Array.isArray(value)) return value.map(decode);
  if (value && typeof value === 'object') {
    if (value.__type === 'time') return new Timestamp(value.seconds, value.nanoseconds);
    if (value.__type === 'bytes') return Buffer.from(value.base64, 'base64');
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v)]));
  }
  return value;
}

/** Every document in the database, however deeply nested, as { path, data }. */
export async function* everyDocument(db) {
  async function* walk(collections) {
    for (const collection of collections) {
      // listDocuments also finds documents that only exist as parents of others
      for (const ref of await collection.listDocuments()) {
        const snap = await ref.get();
        if (snap.exists) yield { path: ref.path, data: snap.data() };
        yield* walk(await ref.listCollections());
      }
    }
  }
  yield* walk(await db.listCollections());
}
