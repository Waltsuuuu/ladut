import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
execFileSync(npm, ['run', 'build'], { cwd: root, stdio: 'inherit' });

// Every package gets a new directory; never copy runtime storage or secrets.
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = new URL(`../output/hostinger-${stamp}/`, import.meta.url);
const publicRoot = new URL('public_html/', output);
const privateRoot = new URL('antin-ladut-backend/', output);
await mkdir(publicRoot, { recursive: true });
await mkdir(new URL('storage/', privateRoot), { recursive: true });
await mkdir(new URL('api/', publicRoot), { recursive: true });
await cp(new URL('../dist/', import.meta.url), publicRoot, { recursive: true });
await cp(
  new URL('../server/bootstrap.php', import.meta.url),
  new URL('bootstrap.php', privateRoot),
);
await cp(
  new URL('../server/src/', import.meta.url),
  new URL('src/', privateRoot),
  { recursive: true },
);
for (const item of [
  'bin',
  'migrations',
  'vendor',
  'config.example.php',
  'composer.json',
  'composer.lock',
]) {
  await cp(
    new URL(`../server/${item}`, import.meta.url),
    new URL(item, privateRoot),
    { recursive: true },
  );
}
// Always use the current frontend catalogue for backend preference validation.
await cp(
  new URL('../src/features/trails/data/catalogue.json', import.meta.url),
  new URL('catalogue.json', privateRoot),
);
await writeFile(new URL('storage/.gitkeep', privateRoot), '');
await writeFile(new URL('.htaccess', privateRoot), 'Require all denied\n');
await writeFile(
  new URL('.htaccess', publicRoot),
  'DirectoryIndex index.html\n<IfModule mod_headers.c>\n<FilesMatch "^(sw\\.js|manifest\\.webmanifest)$">\nHeader set Cache-Control "no-cache"\n</FilesMatch>\n</IfModule>\n',
);

const original =
  "$serverDirectory = getenv('ANTIN_LADUT_SERVER_DIR') ?: dirname(__DIR__, 2);";
for (const file of [
  'trails.php',
  'trail-details.php',
  'device.php',
  'push.php',
  'push-test.php',
  'auth.php',
]) {
  const entry = await readFile(
    new URL(`../server/public/api/${file}`, import.meta.url),
    'utf8',
  );
  if (!entry.includes(original))
    throw new Error(`Public entry ${file} changed; review its deployment path`);
  await writeFile(
    new URL(`api/${file}`, publicRoot),
    entry.replace(
      original,
      "$serverDirectory = dirname(__DIR__, 2) . '/antin-ladut-backend';",
    ),
  );
}

const archive = new URL('ladut-hostinger.zip', output);
execFileSync(
  'zip',
  ['-q', '-r', fileURLToPath(archive), 'public_html', 'antin-ladut-backend'],
  { cwd: fileURLToPath(output) },
);
console.log(
  `Upload at the directory containing public_html. Extract into a temporary release folder, move antin-ladut-backend to the site root, then move the contents of the extracted public_html into the live public_html:\n${fileURLToPath(archive)}`,
);
