#!/usr/bin/env node
'use strict';

/**
 * TemplateMaster2000 installer.
 *
 * Copies the bundled Claude Code agent(s), slash commands, and template
 * reference library into a `.claude/` directory so they become available in the
 * user's Claude Code sessions. The agent reads its template library from
 * `.claude/templates/`, so shipping the agent alone is not enough — the
 * commands and templates must land alongside it.
 *
 *   npx templatemaster2000 install            # into ./.claude (project)
 *   npx templatemaster2000 install --global   # into ~/.claude (all projects)
 *   npx templatemaster2000 install --force     # overwrite existing files
 *   npx templatemaster2000 list                # show bundled agents
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

// Source of truth: everything shipped inside this package's `.claude/` dir.
const PKG_CLAUDE_DIR = path.join(__dirname, '..', '.claude');
const SOURCE_DIR = path.join(PKG_CLAUDE_DIR, 'agents');

// Subdirectories of `.claude/` that the installer copies wholesale (recursively)
// alongside the agents. The agent depends on `templates/` for its reference
// library and `commands/` for the slash commands that hand off to it.
const BUNDLE_SUBDIRS = ['commands', 'templates'];

function bundledAgents() {
  if (!fs.existsSync(SOURCE_DIR)) return [];
  return fs.readdirSync(SOURCE_DIR).filter((f) => f.endsWith('.md'));
}

function targetBase(global) {
  const base = global ? os.homedir() : process.cwd();
  return path.join(base, '.claude');
}

function targetDir(global) {
  return path.join(targetBase(global), 'agents');
}

// Recursively copy `src` into `dest`. Existing files are skipped unless `force`.
// Returns { copied, skipped } counts.
function copyTree(src, dest, force) {
  const stats = { copied: 0, skipped: 0 };
  if (!fs.existsSync(src)) return stats;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      const sub = copyTree(from, to, force);
      stats.copied += sub.copied;
      stats.skipped += sub.skipped;
    } else {
      if (fs.existsSync(to) && !force) {
        stats.skipped++;
        continue;
      }
      fs.copyFileSync(from, to);
      stats.copied++;
    }
  }
  return stats;
}

function cmdList() {
  const agents = bundledAgents();
  if (agents.length === 0) {
    console.log('No agents bundled in this package.');
    return;
  }
  console.log('Bundled agents:');
  for (const a of agents) console.log('  - ' + a.replace(/\.md$/, ''));
}

function cmdInstall(opts) {
  const agents = bundledAgents();
  if (agents.length === 0) {
    console.error('Nothing to install: no agent files found in ' + SOURCE_DIR);
    process.exit(1);
  }

  const dest = targetDir(opts.global);
  fs.mkdirSync(dest, { recursive: true });

  let installed = 0;
  let skipped = 0;
  for (const file of agents) {
    const from = path.join(SOURCE_DIR, file);
    const to = path.join(dest, file);
    if (fs.existsSync(to) && !opts.force) {
      console.log('  skip   ' + file + '  (already exists — use --force to overwrite)');
      skipped++;
      continue;
    }
    const existed = fs.existsSync(to);
    fs.copyFileSync(from, to);
    console.log('  ' + (existed ? 'update ' : 'ok     ') + file);
    installed++;
  }

  // Copy the supporting subdirs (commands, templates) alongside the agents.
  // Without these the agent has no reference library to build from.
  const base = targetBase(opts.global);
  for (const sub of BUNDLE_SUBDIRS) {
    const stats = copyTree(path.join(PKG_CLAUDE_DIR, sub), path.join(base, sub), opts.force);
    if (stats.copied === 0 && stats.skipped === 0) continue;
    console.log(
      '  ' + sub + ': copied ' + stats.copied +
        (stats.skipped ? ', skipped ' + stats.skipped + ' (use --force to overwrite)' : '') +
        ' file(s)'
    );
  }

  console.log('');
  console.log(
    'Installed ' + installed + ' agent(s)' +
      (skipped ? ', skipped ' + skipped : '') +
      ' into ' + dest
  );
  console.log('Bundled commands and templates copied into ' + base);
  console.log('Start (or restart) Claude Code to use them.');
}

function main() {
  const argv = process.argv.slice(2);
  const opts = {
    global: argv.includes('--global') || argv.includes('-g'),
    force: argv.includes('--force') || argv.includes('-f'),
  };
  const cmd = argv.find((a) => !a.startsWith('-')) || 'install';

  switch (cmd) {
    case 'install':
      return cmdInstall(opts);
    case 'list':
      return cmdList();
    default:
      console.log('Usage: templatemaster2000 <install|list> [--global] [--force]');
      process.exit(cmd === 'help' || cmd === '--help' ? 0 : 1);
  }
}

main();
