import { NativeModule, requireOptionalNativeModule } from 'expo';

import type {
  AlphaReport,
  AnalyzeResult,
  ExtractedColor,
  RenderOptions,
  RenderResult,
  UnzipResult,
  ZipResult,
} from './GarmentCutout.types';

declare class GarmentCutoutModule extends NativeModule<Record<never, never>> {
  isCutoutSupported(): boolean;
  analyze(uri: string): Promise<AnalyzeResult>;
  render(sessionId: string, options: Required<RenderOptions>): Promise<RenderResult>;
  relight(uri: string, options: { strength: number; thumbnailSize: number }): Promise<RenderResult>;
  instanceAt(sessionId: string, x: number, y: number): Promise<number | null | undefined>;
  inspectAlpha(uri: string): Promise<AlphaReport>;
  extractColors(uri: string, maxColors: number): Promise<ExtractedColor[]>;
  zipDirectory(directoryUri: string, fileName: string): Promise<ZipResult>;
  unzip(uri: string, directoryName: string): Promise<UnzipResult>;
  release(sessionId: string): Promise<void>;
}

// Optional, so that importing the module does not crash Jest or an older dev client.
export default requireOptionalNativeModule<GarmentCutoutModule>('GarmentCutout');
