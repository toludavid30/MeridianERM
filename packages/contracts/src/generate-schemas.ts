import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EngineMessageSchemas } from './index.js';
import { z } from 'zod';

const packageRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outputDir = resolve(packageRoot, 'schemas');
await mkdir(outputDir, { recursive: true });

for (const [name, schema] of Object.entries(EngineMessageSchemas)) {
  const jsonSchema = z.toJSONSchema(schema, { target: 'draft-2020-12', unrepresentable: 'any' });
  await writeFile(resolve(outputDir, `${name}.schema.json`), `${JSON.stringify(jsonSchema, null, 2)}\n`);
}
