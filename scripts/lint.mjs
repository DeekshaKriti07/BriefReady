import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'src');
const testsDir = path.join(root, 'tests');

const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs']);

function walk(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(fullPath));
    } else if (CODE_EXTENSIONS.has(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

const errors = [];

const srcRules = [
  { name: 'no-eval', pattern: /\beval\s*\(/g, message: 'eval() is forbidden in src/' },
  { name: 'no-new-function', pattern: /\bnew\s+Function\s*\(/g, message: 'new Function() is forbidden in src/' },
  { name: 'no-inner-html', pattern: /\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(/g, message: 'Direct HTML sink assignment is forbidden in src/' },
  { name: 'no-ts-ignore', pattern: /@ts-ignore\b|@ts-nocheck\b/g, message: '@ts-ignore/@ts-nocheck is forbidden in src/' },
  { name: 'no-console-log', pattern: /\bconsole\.log\s*\(/g, message: 'console.log() is forbidden in src/ (use console.warn/error if needed)' },
];

const sharedRules = [
  { name: 'no-debugger', pattern: /\bdebugger\b/g, message: 'debugger statement is forbidden' },
  { name: 'no-merge-conflict', pattern: /^(?:<{7}|={7}|>{7})(?:\s|$)/gm, message: 'Unresolved merge conflict marker found' },
];

function checkFile(filePath, rules) {
  const rel = path.relative(root, filePath).replace(/\\/g, '/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    let match;
    while ((match = rule.pattern.exec(content)) !== null) {
      const upToMatch = content.slice(0, match.index);
      const lineNumber = upToMatch.split(/\r?\n/).length;
      errors.push(`${rel}:${lineNumber} [${rule.name}] ${rule.message}`);
    }
  }

  lines.forEach((line, idx) => {
    if (/[ \t]+$/.test(line)) {
      errors.push(`${rel}:${idx + 1} [no-trailing-spaces] Trailing whitespace`);
    }
  });
}

for (const file of walk(srcDir)) {
  checkFile(file, [...srcRules, ...sharedRules]);
}

for (const file of walk(testsDir)) {
  checkFile(file, sharedRules);
}

if (errors.length > 0) {
  console.error(`Lint failed with ${errors.length} issue(s):\n` + errors.join('\n'));
  process.exit(1);
}

console.log('Static lint passed with 0 issues.');
