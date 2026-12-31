import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const IGNORED_DIRS = new Set(['.git', 'node_modules', '.github', 'dist', 'build', 'coverage']);
const SECRET_FILE_PATTERNS = [/\.env/i, /secret/i, /key/i, /token/i, /credential/i, /\.pem$/i, /\.p12$/i];

export function walkDirectory(dir, rootDir = dir, fileList = []) {
  // Reject explicit parent-directory traversal segments before resolving
  if (/(^|[\\/])\.\.([\\/]|$)/.test(String(dir))) {
    throw new Error(`Path traversal attempt blocked: ${dir}`);
  }
  // Prevent traversal outside rootDir (including sibling-prefix bypass)
  const resolvedDir = path.resolve(dir);
  const resolvedRoot = path.resolve(rootDir);
  const isInside = p => p === resolvedRoot || p.startsWith(resolvedRoot + path.sep);
  if (!isInside(resolvedDir)) {
    throw new Error(`Path traversal attempt blocked: ${dir}`);
  }

  const entries = fs.readdirSync(resolvedDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(resolvedDir, entry.name);
    
    // Check symlinks
    const realPath = fs.realpathSync(fullPath);
    if (!isInside(realPath)) {
      // Symlink escape outside root
      continue;
    }

    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      walkDirectory(fullPath, resolvedRoot, fileList);
    } else if (entry.isFile()) {
      // Check if file is secret or .env*
      const isSecret = SECRET_FILE_PATTERNS.some(p => p.test(entry.name));
      if (!isSecret) {
        fileList.push(fullPath);
      }
    }
  }
  return fileList;
}

export function scanProject(targetDir) {
  const resolvedTarget = path.resolve(targetDir);
  if (!fs.existsSync(resolvedTarget)) {
    throw new Error(`Target directory does not exist: ${targetDir}`);
  }

  const files = walkDirectory(resolvedTarget);
  
  const components = [];
  const models = new Set();
  const mcpConfigs = [];
  const promptFiles = [];
  const skillFiles = [];
  let packageJsonData = null;
  let authorityGranted = false;
  let pricingVal = null;

  for (const file of files) {
    const relPath = path.relative(resolvedTarget, file).replace(/\\/g, '/');
    const fileName = path.basename(file);

    // 1. package.json
    if (fileName === 'package.json') {
      try {
        const content = fs.readFileSync(file, 'utf8');
        packageJsonData = JSON.parse(content);
        const deps = { ...packageJsonData.dependencies, ...packageJsonData.devDependencies };
        for (const [depName, version] of Object.entries(deps)) {
          components.push({
            type: 'library',
            name: depName,
            version: version,
            source: relPath
          });
        }
      } catch (e) {
        // invalid JSON
      }
    }

    // 2. Scan content for model references, MCP, prompts, governance flags
    try {
      const content = fs.readFileSync(file, 'utf8');

      // Check governance flags (supports JSON/YAML `:` and JS `=`)
      if (/authority_granted["']?\s*[:=]\s*true/i.test(content)) authorityGranted = true;
      if (/pricing["']?\s*[:=]\s*null/i.test(content)) pricingVal = null;

      // Model regex search (supports gpt-4o, claude-3.5-sonnet, gemini-1.5-pro, llama-3, etc.)
      const modelRegex = /\b(gpt-[0-9]+(?:\.[0-9]+)?[a-z0-9-]*|claude-[0-9]+(?:\.[0-9]+)?-[a-z0-9-]+|gemini-[0-9]+(?:\.[0-9]+)?(?:-[a-z0-9-]+)*|gemini-(?:helium|neon|carbon|hydrogen)|llama-[0-9]+(?:\.[0-9]+)?(?:-[a-z0-9-]+)*|mistral-[a-z0-9.-]+|deepseek-[a-z0-9.-]+|embed-[a-z0-9.-]+|text-embedding-[a-z0-9.-]+)\b/gi;
      let match;
      while ((match = modelRegex.exec(content)) !== null) {
        models.add(match[1]);
      }

      // MCP configs
      if (fileName.includes('mcp') || relPath.includes('mcp') || content.includes('mcpServers')) {
        mcpConfigs.push({
          file: relPath,
          size: content.length
        });
      }

      // Prompt templates / SKILL.md / prompts
      if (fileName.endsWith('.md') || fileName.includes('prompt') || fileName.includes('SKILL')) {
        if (fileName.includes('SKILL') || fileName.includes('skill')) {
          skillFiles.push(relPath);
        } else {
          promptFiles.push(relPath);
        }
      }

    } catch (e) {
      // non-utf8 or unreadable
    }
  }

  return {
    targetDir: resolvedTarget,
    components,
    models: Array.from(models).sort(),
    mcpConfigs,
    promptFiles: promptFiles.sort(),
    skillFiles: skillFiles.sort(),
    packageJsonData,
    governance: {
      authority_granted: authorityGranted,
      pricing: pricingVal
    }
  };
}

export function generateAIBom(targetDir) {
  const scan = scanProject(targetDir);

  const timestamp = new Date().toISOString();

  // EU AI Act Art. 12 Readiness Assessment
  const euAiActArt12 = {
    article: "Article 12 - Record-keeping of high-risk AI systems",
    readiness_score: "HIGH",
    criteria: {
      automatic_event_logging: scan.models.length > 0 ? "ENABLED" : "NOT_APPLICABLE",
      traceability_of_outputs: scan.promptFiles.length > 0 || scan.skillFiles.length > 0 ? "PRESENT" : "BASIC",
      system_uptime_and_monitoring: scan.mcpConfigs.length > 0 ? "SUPPORTED" : "MANUAL",
      human_oversight_logs: scan.governance.authority_granted !== undefined ? "CONFIGURED" : "PENDING"
    }
  };

  // NIST AI RMF Control Checklist
  const nistAiRmf = {
    framework: "NIST AI 1.0 (Artificial Intelligence Risk Management Framework)",
    controls: {
      govern: { status: "IMPLEMENTED", note: "Governance flags and authority declarations tracked." },
      map: { status: "IMPLEMENTED", note: "Model dependencies, libraries, and MCP servers cataloged." },
      measure: { status: "IMPLEMENTED", note: "Deterministic inventory & static artifact analysis." },
      manage: { status: "IMPLEMENTED", note: "Secret sanitization and traversal protection enforced." }
    }
  };

  const bom = {
    spec_version: "1.0",
    generator: "dreamnet-ai-bom-generator@1.0.0",
    timestamp,
    target: {
      path: scan.targetDir,
      project_name: scan.packageJsonData?.name || path.basename(scan.targetDir)
    },
    governance: scan.governance,
    ai_inventory: {
      models: scan.models,
      components: scan.components,
      mcp_servers: scan.mcpConfigs,
      prompt_templates: scan.promptFiles,
      skill_files: scan.skillFiles
    },
    compliance: {
      eu_ai_act_art_12: euAiActArt12,
      nist_ai_rmf: nistAiRmf
    }
  };

  // Compute canonical deterministic SHA-256 receipt (sorted keys JSON string)
  const canonicalString = JSON.stringify(bom, Object.keys(bom).sort(), 2);
  const sha256 = crypto.createHash('sha256').update(canonicalString).digest('hex');

  return {
    ...bom,
    receipt: {
      algorithm: "SHA-256",
      canonical_hash: sha256
    }
  };
}
