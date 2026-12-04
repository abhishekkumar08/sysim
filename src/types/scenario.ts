export interface Scenario {
  id: string;
  title: string;
  description: string;
  difficulty: 'easy' | 'medium' | 'hard';
  estimatedMinutes: number;
  concepts: string[];
  steps: ScenarioStep[];
  twists?: ScenarioTwist[];
}

export interface ScenarioStep {
  id: string;
  prompt: string;
  context?: string;
  choices: ScenarioChoice[];
  twistTrigger?: string;
}

export interface ScenarioChoice {
  id: string;
  label: string;
  explanation: string;
  score: number;
  tags: string[];
  nextStepId: string | null;
}

export interface ScenarioTwist {
  id: string;
  triggerStepId: string;
  condition: 'always' | 'random_50' | 'on_wrong_answer';
  message: string;
  extraStep: ScenarioStep;
}
