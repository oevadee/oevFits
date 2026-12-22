import CoreGraphics
import CoreImage
import ExpoModulesCore
import Foundation
import UniformTypeIdentifiers

/// The work behind the module's functions. Call it on one serial queue only, except where noted.
internal final class CutoutProcessor: @unchecked Sendable {
  private static let maxImageSize = 2048
  private static let maxMaskSize = 1024.0
  private static let colorSampleSize = 128.0

  private let sessions = CutoutSessionStore()
  private lazy var ciContext = CIContext(options: [.cacheIntermediates: false])

  func analyze(uri: String, cacheDirectory: URL?) throws -> AnalyzeResultRecord {
    let start = Date()
    let id = UUID().uuidString
    let image: CGImage
    let directory: URL
    let imageURL: URL

    do {
      image = try ImageFiles.loadNormalized(ImageFiles.fileURL(from: uri), maxSize: Self.maxImageSize)
      directory = try Self.makeDirectory("sessions/\(id)", in: cacheDirectory)
      imageURL = directory.appendingPathComponent("image.jpg")
      try ImageFiles.write(image, as: .jpeg, to: imageURL, quality: 0.9)
    } catch {
      throw CutoutLoadException("Could not load the photo").causedBy(error)
    }

    let segmentation: Segmentation
    var instances: [InstanceRecord] = []
    do {
      segmentation = try Segmentation(image: image)
      for region in segmentation.labels.regions() {
        instances.append(try makeInstance(region, labels: segmentation.labels, image: image, directory: directory))
      }
    } catch {
      throw CutoutVisionException("Could not find the clothes in the photo").causedBy(error)
    }

    sessions.insert(CutoutSession(id: id, segmentation: segmentation, instanceIds: Set(instances.map { $0.id })))

    var result = AnalyzeResultRecord()
    result.sessionId = id
    result.imageUri = imageURL.absoluteString
    result.width = image.width
    result.height = image.height
    result.instances = instances
    result.durationMs = Self.milliseconds(since: start)
    return result
  }

  func render(sessionId: String, options: RenderOptionsRecord, cacheDirectory: URL?) throws -> RenderResultRecord {
    let start = Date()
    let session = try sessions.session(sessionId)
    let ids = Set(options.instanceIds)

    guard !ids.isEmpty else {
      throw CutoutRenderException("Select at least one object")
    }
    guard ids.isSubset(of: session.instanceIds) else {
      let unknown = ids.subtracting(session.instanceIds).sorted()
      throw CutoutRenderException("Unknown instance ids: \(unknown)")
    }
    guard options.maxSize >= 1, options.thumbnailSize >= 1, (0...1).contains(options.padding) else {
      throw CutoutRenderException("Sizes must be at least 1 and padding between 0 and 1")
    }

    do {
      let masked = try session.segmentation.maskedImage(of: ids, using: ciContext)
      guard let bounds = try Bitmap.visibleBounds(of: masked), let trimmed = masked.cropping(to: bounds) else {
        throw CutoutRenderException("The cutout is empty")
      }
      let directory = try Self.makeDirectory("renders/\(UUID().uuidString)", in: cacheDirectory)

      var result = RenderResultRecord()
      result.cutout = try writePNG(
        Bitmap.padded(trimmed, padding: options.padding, maxSize: options.maxSize),
        to: directory.appendingPathComponent("cutout.png")
      )
      result.thumbnail = try writePNG(
        Bitmap.padded(trimmed, padding: options.padding, maxSize: options.thumbnailSize),
        to: directory.appendingPathComponent("thumbnail.png")
      )
      result.durationMs = Self.milliseconds(since: start)
      return result
    } catch let error as CutoutRenderException {
      throw error
    } catch {
      throw CutoutRenderException("Could not create the cutout").causedBy(error)
    }
  }

  /// Evens out the light of a finished cutout. The input file stays as it is.
  func relight(uri: String, options: RelightOptionsRecord, cacheDirectory: URL?) throws -> RenderResultRecord {
    let start = Date()
    guard options.thumbnailSize >= 1, (0...1).contains(options.strength) else {
      throw CutoutRenderException("The thumbnail must be at least 1 px and strength between 0 and 1")
    }
    do {
      let image = try ImageFiles.loadFull(ImageFiles.fileURL(from: uri))
      let source = try Bitmap.pixels(of: image, maxSize: Double(max(image.width, image.height)))
      var bytes = source.bytes
      Self.unpremultiply(&bytes)
      StudioLight.apply(to: &bytes, width: source.width, height: source.height, strength: Float(options.strength))
      Self.premultiply(&bytes)
      let lit = try Bitmap.image(from: bytes, width: source.width, height: source.height)
      let directory = try Self.makeDirectory("renders/\(UUID().uuidString)", in: cacheDirectory)

      var result = RenderResultRecord()
      result.cutout = try writePNG(lit, to: directory.appendingPathComponent("cutout.png"))
      result.thumbnail = try writePNG(
        Bitmap.padded(lit, padding: 0, maxSize: options.thumbnailSize),
        to: directory.appendingPathComponent("thumbnail.png")
      )
      result.durationMs = Self.milliseconds(since: start)
      return result
    } catch {
      throw CutoutRenderException("Could not even out the light").causedBy(error)
    }
  }

  func instance(sessionId: String, x: Double, y: Double) throws -> Int? {
    return try sessions.session(sessionId).segmentation.labels.instance(atX: x, y: y)
  }

  func release(sessionId: String) {
    sessions.remove(sessionId)
  }

  func inspectAlpha(uri: String) throws -> AlphaReportRecord {
    do {
      let url = try ImageFiles.fileURL(from: uri)
      let image = try ImageFiles.loadFull(url)
      let width = image.width
      var transparent = 0
      var translucent = 0

      try Bitmap.forEachAlphaRow(of: image) { _, alpha in
        for x in 0..<width {
          let value = alpha[x * 4]
          if value == 0 {
            transparent += 1
          } else if value < 255 {
            translucent += 1
          }
        }
      }

      var report = AlphaReportRecord()
      report.width = width
      report.height = image.height
      report.bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
      report.hasTransparency = transparent + translucent > 0
      report.transparentShare = Double(transparent) / Double(width * image.height)
      return report
    } catch {
      throw CutoutLoadException("Could not inspect the image").causedBy(error)
    }
  }

  func extractColors(uri: String, maxColors: Int) throws -> [ColorRecord] {
    do {
      let image = try ImageFiles.loadFull(ImageFiles.fileURL(from: uri))
      let sample = try Bitmap.pixels(of: image, maxSize: Self.colorSampleSize)
      let swatches = ColorExtraction.swatches(
        pixels: sample.bytes,
        width: sample.width,
        height: sample.height,
        maxColors: maxColors
      )
      return swatches.map { swatch in
        var record = ColorRecord()
        record.hex = swatch.hex
        record.share = swatch.share
        return record
      }
    } catch {
      throw CutoutLoadException("Could not read the colours of the image").causedBy(error)
    }
  }

  /// Touches no session, so unlike the rest it may run on any queue, one call at a time.
  func zipDirectory(uri: String, fileName: String, cacheDirectory: URL?) throws -> ZipResultRecord {
    guard let name = DirectoryArchive.archiveName(from: fileName) else {
      throw CutoutZipException("'\(fileName)' is not a valid file name")
    }
    do {
      let source = try ImageFiles.fileURL(from: uri)
      // Archives can be large. Only the newest one is worth its space.
      let archives = try Self.makeDirectory("archives", in: cacheDirectory)
      try FileManager.default.removeItem(at: archives)
      let destination = try Self.makeDirectory("archives", in: cacheDirectory).appendingPathComponent(name)

      var result = ZipResultRecord()
      result.bytes = try DirectoryArchive.zip(source, to: destination)
      result.uri = destination.absoluteString
      return result
    } catch {
      throw CutoutZipException("Could not create the zip file").causedBy(error)
    }
  }

  /// Runs on the same queue as `zipDirectory`. Leaves nothing behind when it fails.
  func unzip(uri: String, directoryName: String, cacheDirectory: URL?) throws -> UnzipResultRecord {
    guard let name = DirectoryArchive.plainName(from: directoryName) else {
      throw CutoutZipException("'\(directoryName)' is not a valid folder name")
    }
    do {
      let source = try ImageFiles.fileURL(from: uri)
      let destination = try Self.makeDirectory("unzipped/\(name)", in: cacheDirectory)
      do {
        // An earlier one may have been interrupted.
        try FileManager.default.removeItem(at: destination)
        try FileManager.default.createDirectory(at: destination, withIntermediateDirectories: true)
        try ZipReader.unzip(source, to: destination)
      } catch {
        try? FileManager.default.removeItem(at: destination)
        throw error
      }
      var result = UnzipResultRecord()
      result.uri = destination.absoluteString
      return result
    } catch let error as ZipReaderError {
      throw CutoutUnzipException(error.localizedDescription)
    } catch {
      throw CutoutZipException("Could not unpack the zip file").causedBy(error)
    }
  }

  private func makeInstance(
    _ region: LabelMap.Region,
    labels: LabelMap,
    image: CGImage,
    directory: URL
  ) throws -> InstanceRecord {
    let scale = min(1, Self.maxMaskSize / Double(max(image.width, image.height)))
    let mask = try labels.maskImage(
      for: [region.id],
      width: max(1, Int((Double(image.width) * scale).rounded())),
      height: max(1, Int((Double(image.height) * scale).rounded()))
    )
    let url = directory.appendingPathComponent("mask-\(region.id).png")
    try ImageFiles.write(mask, as: .png, to: url)

    var bounds = RectRecord()
    bounds.x = Double(region.bounds.minX)
    bounds.y = Double(region.bounds.minY)
    bounds.width = Double(region.bounds.width)
    bounds.height = Double(region.bounds.height)

    var instance = InstanceRecord()
    instance.id = region.id
    instance.bounds = bounds
    instance.coverage = region.coverage
    instance.maskUri = url.absoluteString
    return instance
  }

  private func writePNG(_ image: CGImage, to url: URL) throws -> RenderedImageRecord {
    var record = RenderedImageRecord()
    record.bytes = try ImageFiles.write(image, as: .png, to: url)
    record.uri = url.absoluteString
    record.width = image.width
    record.height = image.height
    return record
  }

  private static func unpremultiply(_ bytes: inout [UInt8]) {
    for at in stride(from: 0, to: bytes.count, by: 4) {
      let alpha = Int(bytes[at + 3])
      if alpha == 0 || alpha == 255 {
        continue
      }
      for c in 0..<3 {
        bytes[at + c] = UInt8(min(255, (Int(bytes[at + c]) * 255 + alpha / 2) / alpha))
      }
    }
  }

  private static func premultiply(_ bytes: inout [UInt8]) {
    for at in stride(from: 0, to: bytes.count, by: 4) {
      let alpha = Int(bytes[at + 3])
      if alpha == 255 {
        continue
      }
      for c in 0..<3 {
        bytes[at + c] = UInt8((Int(bytes[at + c]) * alpha + 127) / 255)
      }
    }
  }

  private static func makeDirectory(_ path: String, in cacheDirectory: URL?) throws -> URL {
    let root = cacheDirectory ?? FileManager.default.temporaryDirectory
    let directory = root.appendingPathComponent("GarmentCutout/\(path)", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    return directory
  }

  private static func milliseconds(since start: Date) -> Double {
    return (Date().timeIntervalSince(start) * 1000).rounded()
  }
}
