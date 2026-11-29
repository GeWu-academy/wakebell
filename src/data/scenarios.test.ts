import { describe, expect, it } from 'vitest';
import { scenarios } from './scenarios';

describe('scenario data', () => {
  it('defines four uniquely indexed cases', () => {
    expect(scenarios).toHaveLength(4);
    expect(new Set(scenarios.map((scenario) => scenario.id)).size).toBe(4);
    expect(scenarios.map((scenario) => scenario.index)).toEqual([1, 2, 3, 4]);
  });

  it.each(scenarios)('$id has well-formed outcomes', (scenario) => {
    const outcomes = Object.values(scenario.outcomes);

    expect(outcomes.length).toBeGreaterThan(0);

    for (const outcome of outcomes) {
      expect(scenario.outcomes[outcome.key]).toBe(outcome);
      expect(outcome.points).toHaveLength(3);
    }
  });

  it.each(scenarios)('$id has unique script line ids', (scenario) => {
    const lineIds = scenario.script.map((line) => line.id);

    expect(new Set(lineIds).size).toBe(lineIds.length);
  });
});
