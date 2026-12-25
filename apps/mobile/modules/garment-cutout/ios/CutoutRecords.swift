import CoreGraphics
import ExpoModulesCore

// Mirrors src/GarmentCutout.types.ts.

internal struct RenderOptionsRecord: Record {
  @Field var instanceIds: [Int] = []
  @Field var maxSize: Double = 1200
  @Field var thumbnailSize: Double = 400
  @Field var padding: Double = 0.05
}

internal struct RelightOptionsRecord: Record {
  @Field var strength: Double = 1
  @Field var thumbnailSize: Double = 400
}

internal struct RectRecord: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var width: Double = 0
  @Field var height: Double = 0
}

internal struct InstanceRecord: Record {
  @Field var id: Int = 0
  @Field var bounds: RectRecord = RectRecord()
  @Field var coverage: Double = 0
  @Field var maskUri: String = ""
}

internal struct AnalyzeResultRecord: Record {
  @Field var sessionId: String = ""
  @Field var imageUri: String = ""
  @Field var width: Int = 0
  @Field var height: Int = 0
  @Field var instances: [InstanceRecord] = []
  @Field var durationMs: Double = 0
}

internal struct RenderedImageRecord: Record {
  @Field var uri: String = ""
  @Field var width: Int = 0
  @Field var height: Int = 0
  @Field var bytes: Int = 0
}

internal struct RenderResultRecord: Record {
  @Field var cutout: RenderedImageRecord = RenderedImageRecord()
  @Field var thumbnail: RenderedImageRecord = RenderedImageRecord()
  @Field var durationMs: Double = 0
}

internal struct AlphaReportRecord: Record {
  @Field var width: Int = 0
  @Field var height: Int = 0
  @Field var bytes: Int = 0
  @Field var hasTransparency: Bool = false
  @Field var transparentShare: Double = 0
}

internal struct ColorRecord: Record {
  @Field var hex: String = ""
  @Field var share: Double = 0
}

internal struct UnzipResultRecord: Record {
  @Field var uri: String = ""
}

internal struct ZipResultRecord: Record {
  @Field var uri: String = ""
  @Field var bytes: Int = 0
}
