/**
 * Runs before every public build. Makes certain no part of the editor is in
 * the public website: removes the editor's pages and data if a crashed editor
 * run left them behind. (An editor build sets NEXT_PUBLIC_CMS_BUILD and is
 * left alone.)
 */
import fs from 'fs';
import path from 'path';

if (process.env.NEXT_PUBLIC_CMS_BUILD !== '1') {
  const root = process.cwd();
  for (const p of ['pages/cms.tsx', 'pages/cms-frame.tsx', 'pages/cms-preview.tsx', 'public/cms-data']) {
    const full = path.join(root, p);
    if (fs.existsSync(full)) {
      fs.rmSync(full, { recursive: true, force: true });
      console.log(`removed leftover editor file from the public build: ${p}`);
    }
  }
}
