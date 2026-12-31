# DreamNet AI BOM Generator

value_class: STANDALONE_MICRO_SHOVEL
micro_shovel_fit: YES
deserves_own_repo: YES
pricing: null

*Timestamp:* **19:05Z** 4-field Commercial Tag

## Overview
\`dreamnet-ai-bom-generator\` is a zero-dependency Node.js (\`>=20\`, ESM, Apache-2.0) tool that scans target codebases for AI assets, model references, MCP configurations, prompt templates, skill files, CI workflows, and governance flags. It emits a canonical, deterministic \`AI_BOM.json\` incorporating:
1. CycloneDX-inspired ML-BOM component inventory.
2. EU AI Act Article 12 (Record-keeping / Logging) readiness index.
3. NIST AI RMF (Govern, Map, Measure, Manage) control checklist.
4. Cryptographic SHA-256 canonical receipt.

## Installation & Usage
\`\`\`bash
npm install -g .
node bin/aibom.mjs --dir <path-to-target> --out AI_BOM.json
\`\`\`

## Testing
\`\`\`bash
npm test
\`\`\`

## Disclaimer
*Software inventory aid, not legal advice or certification.*
