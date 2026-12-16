import { SCENARIOS, type LabItem, type LabSummary } from '../types';

/** `byScenario` lists every scenario in a fixed order, also the ones not tested yet. */
export function summarize(items: LabItem[]): LabSummary {
  const kept = items.filter((item) => item.verdict === 'keep').length;
  const tested = items.filter((item) => item.webpKeptAlpha !== null);
  return {
    total: items.length,
    kept,
    keepRate: items.length === 0 ? 0 : kept / items.length,
    byScenario: SCENARIOS.map((scenario) => {
      const matching = items.filter((item) => item.scenario === scenario);
      return {
        scenario,
        total: matching.length,
        kept: matching.filter((item) => item.verdict === 'keep').length,
      };
    }),
    webpTested: tested.length,
    webpKeptAlpha: tested.filter((item) => item.webpKeptAlpha).length,
  };
}
