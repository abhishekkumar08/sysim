import blessed from 'blessed';
import { ScenarioStep, ScenarioChoice } from '../../types';

export function createQuestionPanel(parent: blessed.Widgets.BoxElement): {
  box: blessed.Widgets.BoxElement;
  update: (step: ScenarioStep, stepNumber: number, totalSteps: number) => void;
  showExplanation: (choice: ScenarioChoice) => void;
} {
  const box = blessed.box({
    parent,
    top: 1,
    left: 1,
    width: '98%-2',
    height: '70%-2',
    tags: true,
    scrollable: true,
    alwaysScroll: true,
    keys: true,
    vi: true,
    padding: { left: 1, right: 1 },
  });

  function update(step: ScenarioStep, stepNumber: number, totalSteps: number) {
    let content = `{bold}{cyan-fg}Step ${stepNumber}/${totalSteps}{/cyan-fg}{/bold}\n\n`;
    content += `{white-fg}${step.prompt}{/white-fg}\n`;

    if (step.context) {
      content += `{gray-fg}${step.context}{/gray-fg}\n`;
    }

    content += '\n';

    for (let i = 0; i < step.choices.length; i++) {
      const choice = step.choices[i];
      content += `{green-fg}[${i + 1}]{/green-fg} ${choice.label}\n`;
    }

    content += '\n{gray-fg}Press 1-' + step.choices.length + ' to choose. ESC to dismiss.{/gray-fg}';

    box.setContent(content);
    box.setScrollPerc(0);
    parent.screen.render();
  }

  function showExplanation(choice: ScenarioChoice) {
    let content = '';

    if (choice.score >= 7) {
      content += `{green-fg}+${choice.score} — Great choice!{/green-fg}\n\n`;
    } else if (choice.score >= 4) {
      content += `{yellow-fg}+${choice.score} — Partial credit{/yellow-fg}\n\n`;
    } else {
      content += `{red-fg}+${choice.score} — Not ideal{/red-fg}\n\n`;
    }

    content += `{white-fg}${choice.explanation}{/white-fg}\n\n`;
    content += `{gray-fg}Press ENTER to continue...{/gray-fg}`;

    box.setContent(content);
    box.setScrollPerc(0);
    parent.screen.render();
  }

  return { box, update, showExplanation };
}
