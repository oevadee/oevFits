import ExpoModulesCore
import Foundation

public class GarmentCutoutModule: Module {
  // One job at a time: Vision and full-size bitmaps in parallel would multiply peak memory.
  private let queue = DispatchQueue(label: "garment-cutout", qos: .userInitiated)
  // Zipping waits on the disk for a long time and needs little memory, so it must not hold up cutouts.
  private let archiveQueue = DispatchQueue(label: "garment-cutout.archive", qos: .userInitiated)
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

    AsyncFunction("relight") { (uri: String, options: RelightOptionsRecord) throws -> RenderResultRecord in
      let cacheDirectory = self.appContext?.config.cacheDirectory
      return try autoreleasepool {
        try self.processor.relight(uri: uri, options: options, cacheDirectory: cacheDirectory)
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

    AsyncFunction("extractColors") { (uri: String, maxColors: Int) throws -> [ColorRecord] in
      return try autoreleasepool {
        try self.processor.extractColors(uri: uri, maxColors: maxColors)
      }
    }
    .runOnQueue(queue)

    AsyncFunction("zipDirectory") { (directoryUri: String, fileName: String) throws -> ZipResultRecord in
      let cacheDirectory = self.appContext?.config.cacheDirectory
      return try autoreleasepool {
        try self.processor.zipDirectory(uri: directoryUri, fileName: fileName, cacheDirectory: cacheDirectory)
      }
    }
    .runOnQueue(archiveQueue)

    AsyncFunction("unzip") { (uri: String, directoryName: String) throws -> UnzipResultRecord in
      let cacheDirectory = self.appContext?.config.cacheDirectory
      return try autoreleasepool {
        try self.processor.unzip(uri: uri, directoryName: directoryName, cacheDirectory: cacheDirectory)
      }
    }
    .runOnQueue(archiveQueue)

    AsyncFunction("release") { (sessionId: String) -> Void in
      self.processor.release(sessionId: sessionId)
    }
    .runOnQueue(queue)
  }
}
