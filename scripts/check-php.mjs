import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

execFileSync(
  'php',
  [
    '-r',
    'exit(PHP_VERSION_ID >= 80200 && extension_loaded("curl") && extension_loaded("mbstring") ? 0 : 1);',
  ],
  { stdio: 'inherit' },
);
function lint(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && !['vendor', 'storage'].includes(entry.name))
      lint(path);
    else if (entry.name.endsWith('.php'))
      execFileSync('php', ['-l', path], { stdio: 'inherit' });
  }
}
lint('server');
