#!/usr/bin/env node

// Suppress blessed terminal capability errors BEFORE anything loads.
// blessed writes terminfo dumps directly to process.stderr.write(), not console.error.
const origStderrWrite = process.stderr.write.bind(process.stderr);
process.stderr.write = (chunk: any, ...args: any[]): any => {
  const s = typeof chunk === 'string' ? chunk : '';
  if (s.includes('Setulc') || s.includes('stack = []') || s.includes('[58') || s.includes('58::2') || s.includes('\x1b[58')) {
    return true;
  }
  return origStderrWrite(chunk, ...args);
};

// Prevent uncaught exceptions from crashing overlay before save
process.on('uncaughtException', (err) => {
  if (err.message && (err.message.includes('Setulc') || err.message.includes('write after end') || err.message.includes('Not a valid screen'))) {
    return;
  }
  origStderrWrite(`Uncaught: ${err.message}\n`);
});

import { runOverlay } from '../overlay/overlay';
import { Scenario } from '../types';

async function main() {
  let scenario: Scenario;

  if (process.env.SYSIM_SCENARIO_PATH) {
    const fs = require('fs');
    const raw = fs.readFileSync(process.env.SYSIM_SCENARIO_PATH, 'utf-8');
    scenario = JSON.parse(raw) as Scenario;
  } else if (!process.stdin.isTTY) {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
    await new Promise<void>((resolve) => { process.stdin.on('end', resolve); });
    const scenarioJson = Buffer.concat(chunks).toString();
    scenario = JSON.parse(scenarioJson) as Scenario;
  } else {
    origStderrWrite('No scenario provided. Pipe JSON on stdin or set SYSIM_SCENARIO_PATH.\n');
    process.exit(1);
  }

  const ttyPath = process.env.SYSIM_TTY || undefined;
  const progress = await runOverlay(scenario, ttyPath);
  process.exit(0);
}

main().catch((err) => {
  origStderrWrite(`Overlay error: ${err.message}\n`);
  process.exit(1);
});
