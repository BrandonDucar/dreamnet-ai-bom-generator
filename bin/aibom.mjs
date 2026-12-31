#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { generateAIBom } from '../src/generate_aibom.mjs';

function parseArgs(args) {
  const opts = { dir: process.cwd(), out: 'AI_BOM.json' };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dir' && args[i + 1]) {
      opts.dir = args[i + 1];
      i++;
    } else if (args[i] === '--out' && args[i + 1]) {
      opts.out = args[i + 1];
      i++;
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));

try {
  console.log(`Scanning target directory: ${opts.dir}...`);
  const bom = generateAIBom(opts.dir);
  const outPath = path.resolve(opts.out);
  fs.writeFileSync(outPath, JSON.stringify(bom, null, 2), 'utf8');
  console.log(`AI-BOM successfully generated at: ${outPath}`);
  console.log(`Canonical SHA-256: ${bom.receipt.canonical_hash}`);
} catch (err) {
  console.error(`Error generating AI-BOM:`, err.message);
  process.exit(1);
}
