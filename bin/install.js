#!/usr/bin/env node
'use strict';

/**
 * TemplateMaster2000 installer.
 *
 * Copies the bundled Claude Code agent(s) into a `.claude/agents/` directory so
 * they become available in the user's Claude Code sessions.
 *
 *   npx templatemaster2000 install            # into ./.claude/agents (project)
 *   npx templatemaster2000 install --global   # into ~/.claude/agents (all projects)
 *   npx templatemaster2000 install --force     # overwrite existing files
 *   npx templatemaster2000 list                # show bundled agents
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

// Source of truth: the agents shipped inside this package.
const SOURCE_DIR = path.join(__dirname, '..', '.claude', 'agents');

function bundledAgents() {
  if (!fs.existsSync(SOURCE_DIR)) return [];
  return fs.readdirSync(SOURCE_DIR).filter((f) => f.endsWith('.md'));
}

function targetDir(global) {
  const base = global ? os.homedir() : process.cwd();
  return path.join(base, '.claude', 'agents');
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

  console.log('');
  console.log(
    'Installed ' + installed + ' agent(s)' +
      (skipped ? ', skipped ' + skipped : '') +
      ' into ' + dest
  );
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
