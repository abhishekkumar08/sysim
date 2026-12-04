import { createDatabase, closeDatabase } from '../persistence/database';
import { ProgressRepository } from '../persistence/progress-repository';
import { StatsRepository } from '../persistence/stats-repository';
import { ConceptTracker } from '../spaced-repetition/concept-tracker';
import { IdleDetector } from './idle-detector';
import { SessionManager } from './session-manager';
import { OverlaySpawner } from './overlay-spawner';
import { loadScenario, listScenarios } from '../engine/scenario-loader';

const POLL_INTERVAL_MS = 2000;
const IDLE_CHECK_INTERVAL_MS = 5000;

export class Daemon {
  private idleDetector: IdleDetector;
  private sessionManager: SessionManager;
  private overlaySpawner: OverlaySpawner;
  private conceptTracker: ConceptTracker;
  private progressRepo: ProgressRepository;
  private running = false;
  private scenarioStartTime = 0;
  private currentScenarioId: string | null = null;

  constructor() {
    const db = createDatabase();
    this.progressRepo = new ProgressRepository(db);
    const statsRepo = new StatsRepository(db);
    this.idleDetector = new IdleDetector();
    this.sessionManager = new SessionManager(statsRepo);
    this.overlaySpawner = new OverlaySpawner();
    this.conceptTracker = new ConceptTracker(this.progressRepo);
  }

  async start() {
    this.running = true;
    console.log('[sysim] Daemon started. Monitoring idle state...');

    let tickCount = 0;
    while (this.running) {
      try {
        await this.tick();
        tickCount++;
        if (tickCount % 15 === 0) {
          // Heartbeat every ~30 seconds
          const idleState = this.idleDetector.getIdleState();
          console.log(`[sysim] Heartbeat #${tickCount}: idle=${idleState.isIdle} aiActive=${idleState.aiActive} sysIdle=${Math.round(idleState.systemIdleSeconds)}s`);
        }
      } catch (err) {
        console.error('[sysim] Tick error:', err);
      }
      await sleep(POLL_INTERVAL_MS);
    }
  }

  stop() {
    this.running = false;
    if (this.overlaySpawner.isRunning()) {
      this.overlaySpawner.killOverlay();
    }
    console.log('[sysim] Daemon stopped.');
  }

  private async tick() {
    const idleState = this.idleDetector.getIdleState();

    // Update TTY from hooks (SessionStart hook writes TTY to state file)
    const tty = this.idleDetector.getTty();
    if (tty) {
      this.overlaySpawner.setTty(tty);
    }

    // If overlay is running, check if work returned
    if (this.overlaySpawner.isRunning()) {
      // Work returned: system idle dropped below 5s
      if (!idleState.isIdle && idleState.systemIdleSeconds < 5) {
        console.log('[sysim] Work returned, dismissing overlay');
        this.overlaySpawner.killOverlay();
        this.handleScenarioEnd();
      }
      return;
    }

    // No overlay running — check if we should start one
    if (!idleState.isIdle) return;

    const canStart = this.sessionManager.canStartScenario();
    if (!canStart.allowed) {
      console.log(`[sysim] Idle detected but cannot start: ${canStart.reason}`);
      return;
    }

    // Pick a scenario
    const scenarioId = this.selectScenario();
    if (!scenarioId) return;

    try {
      const scenario = loadScenario(scenarioId);
      console.log(`[sysim] Starting scenario: ${scenario.title}`);

      this.currentScenarioId = scenarioId;
      this.scenarioStartTime = Date.now();
      this.sessionManager.recordScenarioStart();

      await this.overlaySpawner.spawnOverlay(scenario);
    } catch (err) {
      console.error(`[sysim] Failed to spawn overlay:`, err);
      this.currentScenarioId = null;
    }
  }

  private handleScenarioEnd() {
    const progress = this.overlaySpawner.readProgress();
    this.overlaySpawner.clearProgress();

    if (progress) {
      const usedSeconds = Math.floor((Date.now() - this.scenarioStartTime) / 1000);
      this.sessionManager.recordScenarioEnd(usedSeconds, progress.completed);

      // Process concept mastery via spaced repetition
      if (this.currentScenarioId) {
        try {
          const scenario = loadScenario(this.currentScenarioId);
          const choicesMade = progress.choices;
          const resolvedChoices = this.resolveChoices(scenario, choicesMade);
          this.conceptTracker.processScenarioResult(
            resolvedChoices,
            progress.score,
            progress.maxPossibleScore,
            progress.dismissedEarly
          );
        } catch {
          // Best effort
        }
      }

      console.log(`[sysim] Scenario ended: score=${progress.score}/${progress.maxPossibleScore}, duration=${usedSeconds}s, completed=${progress.completed}`);
    }

    this.currentScenarioId = null;
  }

  private selectScenario(): string | null {
    const scenarios = listScenarios();
    if (scenarios.length === 0) return null;

    // Try to recommend based on weak concepts
    const weakConcepts = this.conceptTracker.getWeakConcepts();
    if (weakConcepts.length > 0) {
      // Load all scenarios and find best match
      const loaded = scenarios.map(id => {
        try { return loadScenario(id); } catch { return null; }
      }).filter((s): s is import('../types').Scenario => s !== null);

      const recommended = this.conceptTracker.recommendScenario(loaded, weakConcepts);
      if (recommended) return recommended.id;
    }

    // Fallback: random scenario
    return scenarios[Math.floor(Math.random() * scenarios.length)];
  }

  private resolveChoices(
    scenario: import('../types').Scenario,
    choiceIds: string[]
  ): import('../types').ScenarioChoice[] {
    const allChoices = new Map<string, import('../types').ScenarioChoice>();
    for (const step of scenario.steps) {
      for (const choice of step.choices) {
        allChoices.set(choice.id, choice);
      }
    }
    return choiceIds
      .map(id => allChoices.get(id))
      .filter((c): c is import('../types').ScenarioChoice => c !== undefined);
  }

  getStatus() {
    return {
      running: this.running,
      overlayRunning: this.overlaySpawner.isRunning(),
      currentScenarioId: this.currentScenarioId,
      budget: this.sessionManager.getBudgetInfo(),
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
