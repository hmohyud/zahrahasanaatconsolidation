/**
 * The pages of the website are drawn when it is built, and a visitor's browser only gets that drawing: what moves on
 * a page is public/site.js (and public/search.js), not React. So a component that waits for React would stand still
 * on the website, though it moved in the editor. This looks for any, for a way to move that public/site.js does not
 * know, and for a page that asks for the scripts of the framework all the same. Run: node cms/tests/moves.test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

let failures = 0;
const under = (dir) => fs.readdirSync(dir, { recursive: true }).map((f) => `${dir}/${String(f).replaceAll(path.sep, '/')}`).filter((f) => /[.]tsx?$/.test(f));
const look = (file, wrong, why) => {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, i) => {
    const found = wrong.exec(line.replace(/\/\/ .*|\/?\*\*? .*/, ''));
    if (found && ++failures) console.log(`  FAIL ${file}:${i + 1} has "${found[0].trim()}": ${why}`);
  });
};

// useId, useContext and useRouter only help to draw
for (const file of [...under('components'), ...under('lib')]) {
  look(file, /\buse(?!Id\b|Context\b|Router\b)[A-Z]\w*(?=\()|\son[A-Z]\w*=(?=\{)|\bextends (React\.)?(Pure)?Component\b/, 'it would stand still on the website. What moves belongs in public/site.js');
}
// what a component says in data-moves is explained in public/site.js
const script = fs.readFileSync('public/site.js', 'utf8');
const names = new Set(under('components').flatMap((f) => Array.from(fs.readFileSync(f, 'utf8').matchAll(/\bdata-moves="([^"]*)"/g), ([, name]) => name)));
for (const name of names) if (!script.includes(`\n    ${name}: function (`) && ++failures) console.log(`  FAIL public/site.js does not say how data-moves="${name}" moves`);
if (!names.size && ++failures) console.log('  FAIL no component says that it moves');

const LINE = 'export const config = { unstable_runtimeJS: false };';
for (const file of under('pages').filter((f) => !/\/(_app|_document|cms[a-z-]*)[.]tsx$/.test(f))) {
  if (!fs.readFileSync(file, 'utf8').includes(LINE) && ++failures) console.log(`  FAIL ${file} lacks the line "${LINE}": its visitors would load scripts they have no use for`);
}

console.log(failures ? `${failures} failed` : 'ok: what moves is plain script, and no page asks for more');
process.exit(failures ? 1 : 0);
