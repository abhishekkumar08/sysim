#!/usr/bin/env node

import { Command } from 'commander';
import { Daemon } from '../daemon/daemon';
import { setupHooks, removeHooks } from '../hooks/setup';
import { createDatabase } from '../persistence/database';
import { StatsRepository } from '../persistence/stats-repository';
import { ProgressRepository } from '../persistence/progress-repository';
import { loadScenario, listScenarios } from '../engine/scenario-loader';
import { ScenarioEngine } from '../engine/scenario-engine';
import { runOverlay } from '../overlay/overlay';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import os from 'os';

const PID_FILE = '/tmp/sysim/daemon.pid';
const { version } = require('../../package.json') as { version: string };

const program = new Command();
program
  .name('sysim')
  .description('System design micro-simulator — learn during idle time')
  .version(version);

program
  .command('start')
  .description('Start the sysim daemon')
  .action(async () => {
    if (fs.existsSync(PID_FILE)) {
      const pid = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim(), 10);
      try {
        process.kill(pid, 0); // Check if process exists
        console.log(chalk.yellow(`Daemon already running (PID ${pid})`));
        return;
      } catch {
        fs.unlinkSync(PID_FILE);
      }
    }

    const daemon = new Daemon();

    // Write PID file
    fs.mkdirSync('/tmp/sysim', { recursive: true });
    fs.writeFileSync(PID_FILE, process.pid.toString());

    // Handle shutdown
    const cleanup = () => {
      daemon.stop();
      try { fs.unlinkSync(PID_FILE); } catch {}
      process.exit(0);
    };

    process.on('SIGTERM', cleanup);
    process.on('SIGINT', cleanup);

    console.log(chalk.green('sysim daemon started. Waiting for idle moments...'));
    console.log(chalk.gray('  Daily budget: 15 min | Per scenario: 5 min | Cooldown: 1 min'));
    console.log(chalk.gray('  Run `sysim status` to check state'));

    await daemon.start();
  });

program
  .command('stop')
  .description('Stop the sysim daemon')
  .action(() => {
    if (!fs.existsSync(PID_FILE)) {
      console.log(chalk.yellow('Daemon not running'));
      return;
    }

    const pid = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim(), 10);
    try {
      process.kill(pid, 'SIGTERM');
      console.log(chalk.green(`Daemon stopped (PID ${pid})`));
      fs.unlinkSync(PID_FILE);
    } catch {
      console.log(chalk.yellow(`Process ${pid} not found. Cleaning up.`));
      fs.unlinkSync(PID_FILE);
    }
  });

program
  .command('status')
  .description('Show daemon status and daily budget')
  .action(() => {
    const db = createDatabase();
    const statsRepo = new StatsRepository(db);
    const today = new Date().toISOString().split('T')[0];
    const budget = statsRepo.getDailyBudget(today);

    const running = fs.existsSync(PID_FILE);
    const pid = running ? fs.readFileSync(PID_FILE, 'utf-8').trim() : 'not running';

    console.log(chalk.bold('sysim status'));
    console.log(`  Daemon: ${running ? chalk.green(`running (PID ${pid})`) : chalk.red('stopped')}`);
    console.log(`  Daily budget: ${formatTime(budget.usedSeconds)} / 15:00 used`);
    console.log(`  Remaining: ${formatTime(Math.max(0, 900 - budget.usedSeconds))}`);
    console.log(`  Scenarios today: ${budget.scenariosCompleted}`);

    const scenarios = listScenarios();
    console.log(`  Available scenarios: ${scenarios.join(', ')}`);

    db.close();
  });

program
  .command('setup')
  .description('Install Claude Code hooks for auto-trigger')
  .action(() => {
    const result = setupHooks();
    if (result.success) {
      console.log(chalk.green(result.message));
    } else {
      console.log(chalk.red(result.message));
    }
  });

program
  .command('teardown')
  .description('Remove sysim hooks from Claude Code settings')
  .action(() => {
    const result = removeHooks();
    if (result.success) {
      console.log(chalk.green(result.message));
    } else {
      console.log(chalk.red(result.message));
    }
  });

program
  .command('stats')
  .description('Show learning stats')
  .action(() => {
    const db = createDatabase();
    const progressRepo = new ProgressRepository(db);
    const statsRepo = new StatsRepository(db);

    const allResults = progressRepo.getAllResults();
    const weekly = statsRepo.getWeeklyStats();

    console.log(chalk.bold('\nsysim stats\n'));

    if (allResults.length === 0) {
      console.log(chalk.gray('No scenarios completed yet. Run `sysim play` to start!'));
      db.close();
      return;
    }

    const totalScore = allResults.reduce((sum, r) => sum + r.score, 0);
    const totalMax = allResults.reduce((sum, r) => sum + r.maxScore, 0);
    const avgPct = totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0;
    const completed = allResults.filter(r => r.completed).length;
    const totalTime = allResults.reduce((sum, r) => sum + r.durationSeconds, 0);

    console.log(`  Total scenarios: ${allResults.length} (${completed} completed)`);
    console.log(`  Average score: ${avgPct}%`);
    console.log(`  Total time: ${formatTime(totalTime)}`);

    // Recent results
    console.log(chalk.bold('\n  Recent:'));
    for (const r of allResults.slice(0, 5)) {
      const pct = r.maxScore > 0 ? Math.round((r.score / r.maxScore) * 100) : 0;
      const status = r.completed
        ? (pct >= 70 ? chalk.green(`${pct}%`) : pct >= 40 ? chalk.yellow(`${pct}%`) : chalk.red(`${pct}%`))
        : chalk.gray('incomplete');
      console.log(`    ${r.scenarioId}: ${status} (${formatTime(r.durationSeconds)})`);
    }

    // Weak concepts
    const weak = progressRepo.getOverdueConcepts();
    if (weak.length > 0) {
      console.log(chalk.bold('\n  Concepts to review:'));
      for (const c of weak.slice(0, 5)) {
        console.log(`    ${c.concept} — quality: ${c.lastQuality}/5, next review: ${c.nextReviewDate ?? 'today'}`);
      }
    }

    db.close();
  });

program
  .command('play')
  .description('Play a scenario manually (bypass idle detection)')
  .option('-s, --scenario <id>', 'Specific scenario ID')
  .action(async (opts: { scenario?: string }) => {
    const scenarios = listScenarios();
    if (scenarios.length === 0) {
      console.log(chalk.red('No scenarios found'));
      return;
    }

    let scenarioId = opts.scenario;
    if (!scenarioId) {
      scenarioId = scenarios[Math.floor(Math.random() * scenarios.length)];
    }

    if (!scenarios.includes(scenarioId)) {
      console.log(chalk.red(`Scenario "${scenarioId}" not found. Available: ${scenarios.join(', ')}`));
      return;
    }

    const scenario = loadScenario(scenarioId);
    console.log(chalk.cyan(`Starting: ${scenario.title} (${scenario.difficulty})`));
    console.log(chalk.gray('Press 1-4 to choose, ESC to quit\n'));

    const progress = await runOverlay(scenario);

    // Save to DB
    const db = createDatabase();
    const progressRepo = new ProgressRepository(db);
    const statsRepo = new StatsRepository(db);
    const today = new Date().toISOString().split('T')[0];

    progressRepo.insertResult({
      scenarioId: progress.scenarioId,
      score: progress.score,
      maxScore: progress.maxPossibleScore,
      choices: progress.choices,
      durationSeconds: progress.elapsedSeconds,
      completed: progress.completed,
      dismissedEarly: progress.dismissedEarly,
      twistEncountered: progress.twistEncountered,
      startedAt: progress.startedAt,
      completedAt: progress.completed ? Date.now() : 0,
    });

    statsRepo.recordScenarioComplete(today, progress.elapsedSeconds);

    db.close();
  });

program
  .command('list')
  .description('List available scenarios')
  .action(() => {
    const scenarios = listScenarios();
    console.log(chalk.bold('Available scenarios:'));
    for (const id of scenarios) {
      try {
        const s = loadScenario(id);
        console.log(`  ${chalk.cyan(id)} — ${s.title} (${s.difficulty}, ~${s.estimatedMinutes}min)`);
      } catch {
        console.log(`  ${chalk.red(id)} — (error loading)`);
      }
    }
  });

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

program.parse();
