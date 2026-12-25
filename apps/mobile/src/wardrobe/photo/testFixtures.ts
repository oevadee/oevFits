import type { AnalyzeResult, RenderResult } from 'garment-cutout';

export function analysis(ids: number[], sessionId = 's1'): AnalyzeResult {
  return {
    sessionId,
    imageUri: `file:///${sessionId}.jpg`,
    width: 300,
    height: 400,
    durationMs: 120,
    instances: ids.map((id) => ({
      id,
      bounds: { x: 0, y: 0, width: 0.5, height: 0.5 },
      coverage: 0.2,
      maskUri: `file:///mask-${id}.png`,
    })),
  };
}

export const rendered: RenderResult = {
  cutout: { uri: 'file:///cutout.png', width: 900, height: 1200, bytes: 2000 },
  thumbnail: { uri: 'file:///thumb.png', width: 300, height: 400, bytes: 400 },
  durationMs: 80,
};

/** What `relight` makes of `rendered`. */
export const relit: RenderResult = {
  cutout: { uri: 'file:///lit.png', width: 900, height: 1200, bytes: 2000 },
  thumbnail: { uri: 'file:///lit-thumb.png', width: 300, height: 400, bytes: 400 },
  durationMs: 90,
};
