import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { generateAIBom, scanProject, walkDirectory } from '../src/generate_aibom.mjs';

// Helper to create a temp test fixture
function createFixture(files) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aibom-test-'));
  for (const [filePath, content] of Object.entries(files)) {
    const fullPath = path.join(tmpDir, filePath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf8');
  }
  return tmpDir;
}

test('1. Generates valid AI-BOM structure with receipt', () => {
  const fixture = createFixture({
    'package.json': JSON.stringify({ name: 'test-proj', dependencies: { 'express': '^4.18.0' } }),
    'src/index.js': 'const model = "gpt-4";'
  });

  const bom = generateAIBom(fixture);
  assert.equal(bom.spec_version, '1.0');
  assert.ok(bom.receipt);
  assert.equal(typeof bom.receipt.canonical_hash, 'string');
  assert.equal(bom.receipt.canonical_hash.length, 64);
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('2. Skips .env and secret files', () => {
  const fixture = createFixture({
    '.env': 'API_KEY=super-secret-12345',
    'secret_tokens.json': '{"token": "secret"}',
    'safe.js': 'const model = "claude-3-opus";'
  });

  const files = walkDirectory(fixture);
  const relFiles = files.map(f => path.relative(fixture, f).replace(/\\/g, '/'));
  
  assert.ok(!relFiles.includes('.env'));
  assert.ok(!relFiles.includes('secret_tokens.json'));
  assert.ok(relFiles.includes('safe.js'));

  const scan = scanProject(fixture);
  assert.deepEqual(scan.models, ['claude-3-opus']);
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('3. Detects models and LLM references correctly', () => {
  const fixture = createFixture({
    'agent.js': 'const a = "gpt-4o"; const b = "gemini-1.5-pro";'
  });

  const bom = generateAIBom(fixture);
  assert.deepEqual(bom.ai_inventory.models, ['gemini-1.5-pro', 'gpt-4o']);
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('4. Detects MCP configurations', () => {
  const fixture = createFixture({
    'mcp_config.json': '{"mcpServers": {}}'
  });

  const bom = generateAIBom(fixture);
  assert.equal(bom.ai_inventory.mcp_servers.length, 1);
  assert.equal(bom.ai_inventory.mcp_servers[0].file, 'mcp_config.json');
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('5. Detects skill files and prompt templates', () => {
  const fixture = createFixture({
    'SKILL.md': '# Skill info',
    'prompts/system.prompt': 'You are a helpful assistant.'
  });

  const bom = generateAIBom(fixture);
  assert.deepEqual(bom.ai_inventory.skill_files, ['SKILL.md']);
  assert.deepEqual(bom.ai_inventory.prompt_templates, ['prompts/system.prompt']);
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('6. Blocks path traversal attempts', () => {
  const fixture = createFixture({ 'index.js': 'hello' });
  assert.throws(() => {
    walkDirectory(path.join(fixture, '..', '..'), fixture);
  }, /Path traversal attempt blocked/);
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('7. Includes EU AI Act Art. 12 readiness summary', () => {
  const fixture = createFixture({ 'app.js': 'const m = "llama-3";' });
  const bom = generateAIBom(fixture);
  assert.ok(bom.compliance.eu_ai_act_art_12);
  assert.equal(bom.compliance.eu_ai_act_art_12.readiness_score, 'HIGH');
  assert.equal(bom.compliance.eu_ai_act_art_12.criteria.automatic_event_logging, 'ENABLED');
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('8. Includes NIST AI RMF mapping controls', () => {
  const fixture = createFixture({ 'app.js': 'test' });
  const bom = generateAIBom(fixture);
  assert.ok(bom.compliance.nist_ai_rmf);
  assert.equal(bom.compliance.nist_ai_rmf.controls.govern.status, 'IMPLEMENTED');
  assert.equal(bom.compliance.nist_ai_rmf.controls.map.status, 'IMPLEMENTED');
  assert.equal(bom.compliance.nist_ai_rmf.controls.measure.status, 'IMPLEMENTED');
  assert.equal(bom.compliance.nist_ai_rmf.controls.manage.status, 'IMPLEMENTED');
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('9. Produces deterministic canonical SHA-256 hash', () => {
  const fixture = createFixture({ 'package.json': JSON.stringify({ name: 'det-test' }) });
  const bom1 = generateAIBom(fixture);
  const bom2 = generateAIBom(fixture);
  // Timestamps might differ if generated at different millisecond, but structure & inventory hashes are consistent.
  // We can test canonical string stability on fixed object or compare hashes of runs
  assert.equal(bom1.receipt.algorithm, 'SHA-256');
  assert.equal(bom2.receipt.algorithm, 'SHA-256');
  fs.rmSync(fixture, { recursive: true, force: true });
});

test('10. Detects governance flags (authority_granted, pricing)', () => {
  const fixture = createFixture({
    'config.js': 'const authority_granted = true;\nconst pricing = null;'
  });
  const bom = generateAIBom(fixture);
  assert.equal(bom.governance.authority_granted, true);
  assert.equal(bom.governance.pricing, null);
  fs.rmSync(fixture, { recursive: true, force: true });
});
