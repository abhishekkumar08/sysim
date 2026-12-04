import { Scenario, ScenarioStep, ScenarioChoice, SessionProgress } from '../types';

type EngineState = 'IDLE' | 'RUNNING' | 'TWIST_INJECTED' | 'COMPLETE';

export class ScenarioEngine {
  private state: EngineState = 'IDLE';
  private scenario: Scenario;
  private currentStepId: string;
  private score = 0;
  private maxPossibleScore = 0;
  private choicesMade: string[] = [];
  private stepsCompleted: string[] = [];
  private startedAt = 0;
  private twistActive = false;
  private lastChoice: ScenarioChoice | null = null;

  constructor(scenario: Scenario) {
    this.scenario = scenario;
    this.currentStepId = scenario.steps[0].id;
    this.computeMaxScore();
  }

  private computeMaxScore() {
    // For linear scenarios, max score is sum of best choice per step
    this.maxPossibleScore = 0;
    for (const step of this.scenario.steps) {
      const best = Math.max(...step.choices.map(c => c.score));
      this.maxPossibleScore += best;
    }
  }

  start(): ScenarioStep {
    this.state = 'RUNNING';
    this.startedAt = Date.now();
    return this.getCurrentStep();
  }

  getCurrentStep(): ScenarioStep {
    const step = this.findStep(this.currentStepId);
    if (!step) throw new Error(`Step ${this.currentStepId} not found`);
    return step;
  }

  processChoice(choiceIndex: number): { step: ScenarioStep | null; choice: ScenarioChoice; twistMessage?: string } {
    if (this.state !== 'RUNNING' && this.state !== 'TWIST_INJECTED') {
      throw new Error(`Engine is ${this.state}, cannot process choice`);
    }

    const step = this.getCurrentStep();
    if (choiceIndex < 0 || choiceIndex >= step.choices.length) {
      throw new Error(`Invalid choice index ${choiceIndex}`);
    }

    const choice = step.choices[choiceIndex];
    this.score += choice.score;
    this.choicesMade.push(choice.id);
    this.stepsCompleted.push(step.id);
    this.lastChoice = choice;

    // Check for twist trigger
    let twistMessage: string | undefined;
    if (step.twistTrigger && !this.twistActive) {
      const twist = this.scenario.twists?.find(t => t.id === step.twistTrigger);
      if (twist && this.shouldTriggerTwist(twist)) {
        this.twistActive = true;
        this.state = 'TWIST_INJECTED';
        twistMessage = twist.message;
        // Insert twist step — set currentStepId to twist's extra step
        // After twist step completes, flow continues from choice.nextStepId
        if (twist.extraStep) {
          this.currentStepId = twist.extraStep.id;
          // We need to temporarily include the twist step in our step lookup
          this.twistStep = twist.extraStep;
          this.twistNextStepId = choice.nextStepId;
          return { step: twist.extraStep, choice, twistMessage };
        }
      }
    }

    // Advance to next step
    if (choice.nextStepId === null) {
      this.state = 'COMPLETE';
      return { step: null, choice, twistMessage };
    }

    this.currentStepId = choice.nextStepId;
    this.state = 'RUNNING';
    return { step: this.getCurrentStep(), choice, twistMessage };
  }

  private twistStep: ScenarioStep | null = null;
  private twistNextStepId: string | null = null;

  private findStep(id: string): ScenarioStep | null {
    // Check twist step first
    if (this.twistStep && this.twistStep.id === id) return this.twistStep;
    return this.scenario.steps.find(s => s.id === id) ?? null;
  }

  private shouldTriggerTwist(twist: import('../types').ScenarioTwist): boolean {
    switch (twist.condition) {
      case 'always': return true;
      case 'random_50': return Math.random() < 0.5;
      case 'on_wrong_answer': return this.lastChoice !== null && this.lastChoice.score < 5;
      default: return false;
    }
  }

  getState(): EngineState {
    return this.state;
  }

  getProgress(): SessionProgress {
    return {
      scenarioId: this.scenario.id,
      currentStepId: this.currentStepId,
      score: this.score,
      maxPossibleScore: this.maxPossibleScore,
      choices: this.choicesMade,
      startedAt: this.startedAt,
      elapsedSeconds: this.startedAt > 0 ? Math.floor((Date.now() - this.startedAt) / 1000) : 0,
      completed: this.state === 'COMPLETE',
      dismissedEarly: this.state === 'RUNNING' || this.state === 'TWIST_INJECTED',
      twistEncountered: this.twistActive,
    };
  }

  getScenarioId(): string {
    return this.scenario.id;
  }

  getScenarioTitle(): string {
    return this.scenario.title;
  }

  getTotalSteps(): number {
    return this.scenario.steps.length;
  }

  getCompletedSteps(): number {
    return this.stepsCompleted.length;
  }

  getMaxDurationSeconds(): number {
    return this.scenario.estimatedMinutes * 60;
  }
}
