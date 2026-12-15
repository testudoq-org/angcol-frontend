#!/usr/bin/env node
// Pre-publication safety check (data-delivery roadmap P3-3 / W-019).
//
// Scans a file list for files that must never appear in a public repository:
//   - annual lectionary JSON under any data/ directory
//   - the sample lectionary fixture under any data/ directory
//   - environment files (.env, .env.* — except .env.example)
//   - sourcemap files (*.map)
//
// Secret scanning is intentionally NOT duplicated here: see the existing
// gitleaks workflow (.github/workflows/gitleaks.yml, W-009).
//
// Usage:
//   node scripts/check-publication-safety.mjs            # scan `git ls-files` in cwd
//   node scripts/check-publication-safety.mjs <dir>      # scan a directory tree
//
// Exit code 0 = clean, 1 = forbidden files found (listed on stdout).
// In the current PRIVATE repo the default scan fails by design (data/ files
// are tracked here); this is a pre-publication gate for the public repo
// prepared under P3-2, wired as a manual-dispatch workflow
// (.github/workflows/publication-safety.yml) so it cannot block deploys.

import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FORBIDDEN_PATTERNS = [
  {
    pattern: /(^|\/)data\/lectionary-year-[ABCabc]-\d{4}\.json$/,
    reason: 'annual lectionary data file',
  },
  {
    pattern: /(^|\/)data\/sample-lectionary\.json$/,
    reason: 'sample lectionary fixture under data/',
  },
  {
    pattern: /(^|\/)\.env$/,
    reason: 'environment file',
  },
  {
    pattern: /(^|\/)\.env\.[^/]+$/,
    reason: 'environment file (only .env.example is allowed)',
  },
  {
    pattern: /\.map$/,
    reason: 'sourcemap file',
  },
];

/**
 * Return the subset of `files` (repo-relative POSIX paths) that must never
 * be published, as `{ file, reason }` entries.
 */
export function findForbiddenFiles(files) {
  const forbidden = [];
  for (const raw of files) {
    const file = String(raw).replace(/\\/g, '/');
    const base = file.split('/').pop() || '';
    if (base === '.env.example') continue;
    for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
      if (pattern.test(file)) {
        forbidden.push({ file, reason });
        break;
      }
    }
  }
  return forbidden;
}

function listGitFiles(cwd) {
  const out = execFileSync('git', ['ls-files'], { cwd, encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean);
}

function listDirFiles(root) {
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      if (entry === '.git' || entry === 'node_modules') continue;
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full);
      } else {
        files.push(path.relative(root, full).replace(/\\/g, '/'));
      }
    }
  };
  walk(root);
  return files;
}

export function main(argv) {
  const target = argv[0];
  let files;
  let label;
  try {
    if (target) {
      files = listDirFiles(path.resolve(target));
      label = target;
    } else {
      files = listGitFiles(process.cwd());
      label = 'git ls-files';
    }
  } catch (err) {
    console.error(`publication-safety: failed to list files (${err && err.message})`);
    return 1;
  }

  const forbidden = findForbiddenFiles(files);
  if (forbidden.length > 0) {
    console.error(`publication-safety: FAIL — ${forbidden.length} forbidden file(s) in ${label}:`);
    for (const { file, reason } of forbidden) {
      console.error(`  ${file} (${reason})`);
    }
    return 1;
  }
  console.log(`publication-safety: OK — no forbidden files in ${label} (${files.length} files scanned)`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
