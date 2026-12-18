/**
 * Picks where the editor keeps its documents.
 *
 * With a Firebase project set (see CMS-SETUP.md) it is always Firebase. Without
 * one, the browser-only demo is offered on a developer's machine only; a built
 * editor with no project refuses to start, so a misconfigured deployment can
 * never look as if it were saving anything.
 */
import { Backend } from './types';
import { createDemoBackend } from './demo';
import { createFirebaseBackend } from './firebase';

let backend: Backend | null = null;

export function getBackend(): Backend | null {
  if (backend) return backend;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (projectId) {
    backend = createFirebaseBackend({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
      projectId,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
      appCheckSiteKey: process.env.NEXT_PUBLIC_FIREBASE_APPCHECK_KEY || undefined,
      samlProvider: process.env.NEXT_PUBLIC_CMS_SAML_PROVIDER || undefined,
      samlLabel: process.env.NEXT_PUBLIC_CMS_SAML_LABEL || undefined,
    });
  } else if (process.env.NODE_ENV !== 'production') {
    backend = createDemoBackend();
  }
  return backend;
}
