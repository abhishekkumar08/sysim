import blessed from 'blessed';

export function createScoreDisplay(parent: blessed.Widgets.BoxElement): {
  box: blessed.Widgets.BoxElement;
  update: (score: number, maxScore: number) => void;
} {
  const box = blessed.box({
    parent,
    top: 0,
    right: 2,
    width: 'shrink',
    height: 1,
    tags: true,
  });

  function update(score: number, maxScore: number) {
    const pct = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
    const color = pct >= 70 ? 'green' : pct >= 40 ? 'yellow' : 'red';
    box.setContent(`{${color}-fg}Score: ${score}/${maxScore} (${pct}%){/${color}-fg}`);
    parent.screen.render();
  }

  return { box, update };
}
