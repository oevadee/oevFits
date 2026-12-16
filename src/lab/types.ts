/** Would you keep this cutout in your wardrobe? */
export type Verdict = 'keep' | 'fix' | 'reject';

export const SCENARIOS = [
  'plain', 'white-on-white', 'black', 'patterned', 'hanger', 'shoes', 'other',
] as const;
export type Scenario = (typeof SCENARIOS)[number];

/** One garment tested in the cutout lab. File paths are relative to the document directory. */
export type LabItem = {
  id: string;
  createdAt: number;
  scenario: Scenario;
  verdict: Verdict;
  note: string;
  /** 'webp' only when transparency survived the conversion, otherwise 'png'. */
  format: 'webp' | 'png';
  cutoutPath: string;
  thumbnailPath: string;
  originalPath: string;
  width: number;
  height: number;
  pngBytes: number;
  webpBytes: number | null;
  webpKeptAlpha: boolean | null;
  instanceCount: number;
  analyzeMs: number;
  renderMs: number;
};

/** What the capture flow hands to storage. URIs point at cache files; storage moves them. */
export type NewLabItem = Omit<
  LabItem,
  'id' | 'createdAt' | 'cutoutPath' | 'thumbnailPath' | 'originalPath'
> & { cutoutUri: string; thumbnailUri: string; originalUri: string };

export type LabSummary = {
  total: number;
  kept: number;
  /** kept / total, 0 when empty. */
  keepRate: number;
  byScenario: { scenario: Scenario; total: number; kept: number }[];
  webpTested: number;
  webpKeptAlpha: number;
};

/** Evidence that data survives a reinstall (phase 0 check). */
export type SurvivalReport = {
  firstLaunchAt: number;
  launchCount: number;
  /** How often the app's folder moved, which happens on reinstall. */
  containerMoves: number;
  items: number;
  missingFiles: number;
};
