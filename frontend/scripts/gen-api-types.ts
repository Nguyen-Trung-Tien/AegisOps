import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const openApiPath = resolve(process.cwd(), '../backend/openapi.json');
const outputPath = resolve(process.cwd(), 'src/lib/api/schema.d.ts');

if (!existsSync(openApiPath)) {
  console.error(
    `Missing OpenAPI spec at ${openApiPath}. Run "pnpm openapi:export" in backend/ first.`,
  );
  process.exit(1);
}

execSync(`npx openapi-typescript "${openApiPath}" -o "${outputPath}"`, {
  stdio: 'inherit',
});

console.log(`Generated API types at ${outputPath}`);
