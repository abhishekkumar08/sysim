import blessed from 'blessed';

export function createTimerBar(parent: blessed.Widgets.BoxElement): {
  box: blessed.Widgets.BoxElement;
  update: (remaining: number, total: number) => void;
} {
  const box = blessed.box({
    parent,
    bottom: 1,
    left: 1,
    width: '98%-2',
    height: 1,
    tags: true,
  });

  function update(remaining: number, total: number) {
    const pct = total > 0 ? Math.max(0, remaining / total) : 0;
    const barWidth = 30;
    const filled = Math.round(pct * barWidth);
    const empty = barWidth - filled;

    const barColor = pct > 0.5 ? 'green' : pct > 0.2 ? 'yellow' : 'red';

    const bar = '{' + barColor + '-fg}' + '█'.repeat(filled) + '{/' + barColor + '-fg}' + '░'.repeat(empty);
    const mins = Math.floor(remaining / 60);
    const secs = remaining % 60;
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

    box.setContent(`{gray-fg}Time{/gray-fg} ${bar} ${timeStr}`);
    parent.screen.render();
  }

  return { box, update };
}
