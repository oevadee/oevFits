import { NativeModule, requireOptionalNativeModule } from 'expo';

import type { AlphaReport, AnalyzeResult, RenderOptions, RenderResult } from './GarmentCutout.types';

declare class GarmentCutoutModule extends NativeModule<{}> {
  isCutoutSupported(): boolean;
  analyze(uri: string): Promise<AnalyzeResult>;
  render(sessionId: string, options: Required<RenderOptions>): Promise<RenderResult>;
  instanceAt(sessionId: string, x: number, y: number): Promise<number | null | undefined>;
  inspectAlpha(uri: string): Promise<AlphaReport>;
  release(sessionId: string): Promise<void>;
}

// Optional, so that importing the module does not crash Jest or an older dev client.
export default requireOptionalNativeModule<GarmentCutoutModule>('GarmentCutout');
