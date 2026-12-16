import type { LabItem, SurvivalReport } from '../types';
import { summarize } from './summary';

const percent = (part: number, whole: number) =>
  whole === 0 ? '0%' : `${Math.round((part / whole) * 100)}%`;
const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
const date = (ms: number) =>
  ms === 0 ? 'not recorded' : `${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

function webpLine(item: LabItem): string {
  if (item.webpBytes === null) return 'WebP not available';
  return `WebP ${kb(item.webpBytes)}, transparency ${item.webpKeptAlpha ? 'kept' : 'lost'}`;
}

function itemLines(item: LabItem, index: number): string[] {
  const note = item.note.trim().replace(/\s+/g, ' ');
  return [
    `${index + 1}. ${item.scenario}: ${item.verdict} (${date(item.createdAt)})`,
    `   ${item.width} x ${item.height} px, objects found: ${item.instanceCount}`,
    `   PNG ${kb(item.pngBytes)}, ${webpLine(item)}, stored as ${item.format}`,
    `   analyze ${Math.round(item.analyzeMs)} ms, render ${Math.round(item.renderMs)} ms`,
    ...(note ? [`   Note: ${note}`] : []),
  ];
}

/** Plain text, meant for the share sheet. */
export function buildReport(items: LabItem[], survival: SurvivalReport): string {
  const summary = summarize(items);
  const tested = summary.byScenario.filter((entry) => entry.total > 0);
  return [
    'oevFits cutout lab report',
    '',
    `Kept: ${summary.kept} of ${summary.total} (${percent(summary.kept, summary.total)})`,
    ...tested.map((entry) => `  ${entry.scenario}: ${entry.kept} of ${entry.total}`),
    `WebP kept transparency: ${summary.webpKeptAlpha} of ${summary.webpTested} tested`,
    '',
    'Data survival',
    `  First launch: ${date(survival.firstLaunchAt)}`,
    `  Launches: ${survival.launchCount}`,
    `  App folder moved: ${survival.containerMoves}`,
    `  Items: ${survival.items}`,
    `  Missing files: ${survival.missingFiles}`,
    '',
    'Items',
    ...(items.length === 0 ? ['  None yet'] : items.flatMap(itemLines)),
  ].join('\n');
}
