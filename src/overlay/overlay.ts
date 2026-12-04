import blessed from 'blessed';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Scenario, SessionProgress } from '../types';
import { ScenarioEngine } from '../engine/scenario-engine';
import { createQuestionPanel } from './components/question-panel';
import { createTimerBar } from './components/timer-bar';
import { createScoreDisplay } from './components/score-display';

const PROGRESS_FILE = '/tmp/sysim/progress.json';
const { version } = require('../../package.json') as { version: string };

type OverlayPhase = 'question' | 'explanation' | 'complete';

export function runOverlay(scenario: Scenario, ttyPath?: string): Promise<SessionProgress> {
  return new Promise((resolve) => {
    const engine = new ScenarioEngine(scenario);
    let phase: OverlayPhase = 'question';
    let pendingChoice: import('../types').ScenarioChoice | null = null;

    const inputFd = ttyPath ? fs.openSync(ttyPath, 'r') : undefined;
    const outputFd = ttyPath ? fs.openSync(ttyPath, 'w') : undefined;

    const screenOpts: any = {
      terminal: 'xterm',
      smartCSR: true,
      fullUnicode: true,
      forceUnicode: true,
    };
    if (inputFd) screenOpts.input = fs.createReadStream('', { fd: inputFd } as any);
    if (outputFd) screenOpts.output = fs.createWriteStream('', { fd: outputFd } as any);
    if (process.env.SYSIM_DEBUG) screenOpts.dump = '/tmp/sysim/debug.log';
    const screen = blessed.screen(screenOpts);

    const overlay = blessed.box({
      parent: screen,
      top: 'center',
      left: 'center',
      width: '80%',
      height: '70%',
      border: { type: 'line' },
      style: {
        border: { fg: 'cyan' },
        bg: 'black',
      },
      label: ` sysim: ${scenario.title} `,
      scrollable: false,
    });

    const titleBar = blessed.box({
      parent: overlay,
      top: 0,
      left: 1,
      width: '50%',
      height: 1,
      tags: true,
      content: `{bold}{cyan-fg}${scenario.title}{/cyan-fg}{/bold}  {gray-fg}(${scenario.difficulty}){/gray-fg}`,
    });

    const questionPanel = createQuestionPanel(overlay);
    const timerBar = createTimerBar(overlay);
    const scoreDisplay = createScoreDisplay(overlay);
    blessed.box({
      parent: overlay,
      bottom: 1,
      right: 2,
      width: 'shrink',
      height: 1,
      tags: true,
      content: `{gray-fg}v${version}{/gray-fg}`,
    });

    const firstStep = engine.start();
    questionPanel.update(firstStep, 1, engine.getTotalSteps());
    scoreDisplay.update(0, engine.getProgress().maxPossibleScore || 1);
    timerBar.update(scenario.estimatedMinutes * 60, scenario.estimatedMinutes * 60);

    // Timer countdown
    const startTime = Date.now();
    const maxDuration = scenario.estimatedMinutes * 60;
    const timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = Math.max(0, maxDuration - elapsed);
      timerBar.update(remaining, maxDuration);
      if (remaining <= 0) {
        saveAndExit();
      }
    }, 1000);

    function saveAndExit() {
      clearInterval(timerInterval);
      const progress = engine.getProgress();
      progress.elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);

      // Atomic write to progress file
      try {
        fs.mkdirSync('/tmp/sysim', { recursive: true });
        const tmpFile = PROGRESS_FILE + '.tmp';
        fs.writeFileSync(tmpFile, JSON.stringify(progress));
        fs.renameSync(tmpFile, PROGRESS_FILE);
      } catch {
        // Best effort — if write fails, progress is lost but overlay still exits
      }

      screen.destroy();
      resolve(progress);
    }

    // Key handling
    screen.key(['escape', 'q', 'C-c'], () => {
      saveAndExit();
    });

    screen.on('keypress', (ch: string, key: { name: string; full: string }) => {
      // Debug log (only when SYSIM_DEBUG is set)
      if (process.env.SYSIM_DEBUG) {
        try {
          fs.appendFileSync('/tmp/sysim/keys.log', `ch=${JSON.stringify(ch)} name=${JSON.stringify(key.name)} full=${JSON.stringify(key.full)}\n`);
        } catch {}
      }

      if (phase === 'question') {
        const choiceNum = parseInt(ch || key.name, 10);
        if (choiceNum >= 1 && choiceNum <= engine.getCurrentStep().choices.length) {
          const result = engine.processChoice(choiceNum - 1);
          pendingChoice = result.choice;

          if (result.twistMessage) {
            // Show twist message briefly, then show twist step
            questionPanel.showExplanation({
              id: 'twist',
              label: 'TWIST',
              explanation: result.twistMessage,
              score: 0,
              tags: [],
              nextStepId: null,
            });
            phase = 'explanation';
            return;
          }

          questionPanel.showExplanation(result.choice);
          phase = 'explanation';
        } else if (!['escape', 'q', 'up', 'down', 'left', 'right', 'enter', 'return', 'space', 'tab'].includes(key.name)) {
          // Any non-scenario key = dismiss (user is typing work stuff)
          saveAndExit();
        }
      } else if (phase === 'explanation') {
        if (key.name === 'enter' || key.name === 'return' || key.name === 'space') {
          if (engine.getState() === 'COMPLETE') {
            showComplete();
            return;
          }

          const nextStep = engine.getCurrentStep();
          questionPanel.update(nextStep, engine.getCompletedSteps() + 1, engine.getTotalSteps());
          scoreDisplay.update(engine.getProgress().score, engine.getProgress().maxPossibleScore);
          phase = 'question';
          pendingChoice = null;
        }
      } else if (phase === 'complete') {
        saveAndExit();
      }
    });

    function showComplete() {
      const progress = engine.getProgress();
      const pct = progress.maxPossibleScore > 0
        ? Math.round((progress.score / progress.maxPossibleScore) * 100)
        : 0;

      let content = '{bold}{cyan-fg}Scenario Complete!{/cyan-fg}{/bold}\n\n';
      content += `Score: ${progress.score}/${progress.maxPossibleScore} (${pct}%)\n`;

      if (pct >= 70) {
        content += '{green-fg}Solid understanding!{/green-fg}';
      } else if (pct >= 40) {
        content += '{yellow-fg}Good effort — review the explanations above.{/yellow-fg}';
      } else {
        content += '{red-fg}Keep practicing — these concepts will click!{/red-fg}';
      }

      content += '\n\n{gray-fg}Press any key to close. Back to work!{/gray-fg}';

      questionPanel.box.setContent(content);
      phase = 'complete';
      screen.render();
    }

    // SIGTERM handler (from daemon when work returns)
    process.on('SIGTERM', () => {
      saveAndExit();
    });

    screen.render();
  });
}

// When run as standalone process (spawned by daemon)
async function main() {
  // Read scenario from stdin
  const chunks: Buffer[] = [];
  process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));

  await new Promise<void>((resolve) => {
    process.stdin.on('end', resolve);
  });

  const scenarioJson = Buffer.concat(chunks).toString();
  const scenario = JSON.parse(scenarioJson) as Scenario;

  const ttyPath = process.env.SYSIM_TTY || undefined;
  const progress = await runOverlay(scenario, ttyPath);

  // Progress is already written to /tmp/sysim/progress.json by saveAndExit
  process.exit(0);
}

if (require.main === module) {
  main().catch(() => process.exit(1));
}
