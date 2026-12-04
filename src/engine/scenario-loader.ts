import { Scenario, ScenarioStep, ScenarioChoice } from '../types';
import fs from 'fs';
import path from 'path';

const SCENARIOS_DIR = path.join(__dirname, '..', 'scenarios');

export function loadScenario(id: string, dir?: string): Scenario {
  const filePath = path.join(dir ?? SCENARIOS_DIR, `${id}.json`);
  const raw = fs.readFileSync(filePath, 'utf-8');
  const scenario = JSON.parse(raw) as Scenario;
  validateScenario(scenario);
  return scenario;
}

export function listScenarios(dir?: string): string[] {
  const scenariosDir = dir ?? SCENARIOS_DIR;
  if (!fs.existsSync(scenariosDir)) return [];
  return fs.readdirSync(scenariosDir)
    .filter(f => f.endsWith('.json'))
    .map(f => f.replace('.json', ''));
}

function validateScenario(scenario: Scenario) {
  if (!scenario.id) throw new Error(`Scenario missing id`);
  if (!scenario.steps.length) throw new Error(`Scenario ${scenario.id} has no steps`);
  for (const step of scenario.steps) {
    if (!step.id) throw new Error(`Step missing id in scenario ${scenario.id}`);
    if (!step.choices.length) throw new Error(`Step ${step.id} has no choices`);
    for (const choice of step.choices) {
      if (choice.score < 0 || choice.score > 10) {
        throw new Error(`Choice ${choice.id} has invalid score ${choice.score} (0-10)`);
      }
    }
  }
}
