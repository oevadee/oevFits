import ExpoModulesCore
import Foundation

public class GarmentCutoutModule: Module {
  // One job at a time: Vision and full-size bitmaps in parallel would multiply peak memory.
  private let queue = DispatchQueue(label: "garment-cutout", qos: .userInitiated)
  private let processor = CutoutProcessor()

  public func definition() -> ModuleDefinition {
    Name("GarmentCutout")

    Function("isCutoutSupported") { () -> Bool in
      return Segmentation.isSupported
    }

    AsyncFunction("analyze") { (uri: String) throws -> AnalyzeResultRecord in
      #if !targetEnvironment(simulator)
      guard Segmentation.isSupported else {
        throw CutoutUnsupportedException()
      }
      #endif
      let cacheDirectory = self.appContext?.config.cacheDirectory
      return try autoreleasepool {
        try self.processor.analyze(uri: uri, cacheDirectory: cacheDirectory)
      }
    }
    .runOnQueue(queue)

    AsyncFunction("render") { (sessionId: String, options: RenderOptionsRecord) throws -> RenderResultRecord in
      let cacheDirectory = self.appContext?.config.cacheDirectory
      return try autoreleasepool {
        try self.processor.render(sessionId: sessionId, options: options, cacheDirectory: cacheDirectory)
      }
    }
    .runOnQueue(queue)

    AsyncFunction("instanceAt") { (sessionId: String, x: Double, y: Double) throws -> Int? in
      return try self.processor.instance(sessionId: sessionId, x: x, y: y)
    }
    .runOnQueue(queue)

    AsyncFunction("inspectAlpha") { (uri: String) throws -> AlphaReportRecord in
      return try autoreleasepool {
        try self.processor.inspectAlpha(uri: uri)
      }
    }
    .runOnQueue(queue)

    AsyncFunction("release") { (sessionId: String) -> Void in
      self.processor.release(sessionId: sessionId)
    }
    .runOnQueue(queue)
  }
}
