import CoreGraphics
import CoreImage
import Foundation
import Vision

#if targetEnvironment(simulator)

/// Vision cannot segment on the simulator. This stands in with one centred rounded rectangle
/// so that the screens can be built there.
internal final class Segmentation {
  static let isSupported = false

  let labels: LabelMap
  private let image: CGImage

  init(image: CGImage) throws {
    let scale = min(1, 512 / Double(max(image.width, image.height)))
    self.image = image
    self.labels = Segmentation.roundedRectangle(
      width: max(1, Int(Double(image.width) * scale)),
      height: max(1, Int(Double(image.height) * scale))
    )
  }

  func maskedImage(of ids: Set<Int>, using context: CIContext) throws -> CGImage {
    let rect = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    let mask = try labels.maskImage(for: ids, width: image.width, height: image.height)
    let bitmap = try Bitmap.makeContext(width: image.width, height: image.height)
    bitmap.draw(image, in: rect)
    bitmap.setBlendMode(.destinationIn)
    bitmap.draw(mask, in: rect)
    return try Bitmap.makeImage(bitmap)
  }

  private static func roundedRectangle(width: Int, height: Int) -> LabelMap {
    let halfWidth = Double(width) * 0.35
    let halfHeight = Double(height) * 0.35
    let radius = min(halfWidth, halfHeight) * 0.3
    var labels = [UInt8](repeating: 0, count: width * height)

    for y in 0..<height {
      let dy = max(0, abs(Double(y) + 0.5 - Double(height) / 2) - (halfHeight - radius))
      for x in 0..<width {
        let dx = max(0, abs(Double(x) + 0.5 - Double(width) / 2) - (halfWidth - radius))
        if dx * dx + dy * dy <= radius * radius {
          labels[y * width + x] = 1
        }
      }
    }
    return LabelMap(width: width, height: height, labels: labels)
  }
}

#else

/// One Vision run. Keeps the handler because `generateMaskedImage` reads the photo back through it.
internal final class Segmentation {
  static var isSupported: Bool {
    return !VNGenerateForegroundInstanceMaskRequest.supportedRevisions.isEmpty
  }

  let labels: LabelMap
  private let handler: VNImageRequestHandler
  private let observation: VNInstanceMaskObservation?

  init(image: CGImage) throws {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: image, options: [:])
    try handler.perform([request])

    let observation = request.results?.first
    self.handler = handler
    self.observation = observation
    if let observation {
      self.labels = try LabelMap(pixelBuffer: observation.instanceMask)
    } else {
      self.labels = LabelMap.empty
    }
  }

  /// The photo with everything but `ids` made transparent, cropped to them.
  func maskedImage(of ids: Set<Int>, using context: CIContext) throws -> CGImage {
    guard let observation else {
      throw SegmentationError.nothingDetected
    }
    let buffer = try observation.generateMaskedImage(
      ofInstances: IndexSet(ids),
      from: handler,
      croppedToInstancesExtent: true
    )
    // The photo was converted to sRGB on load. Saying so keeps Core Image from guessing.
    let colorSpace = Bitmap.sRGB()
    let masked = CIImage(cvPixelBuffer: buffer, options: [.colorSpace: colorSpace])
    guard let image = context.createCGImage(masked, from: masked.extent, format: .RGBA8, colorSpace: colorSpace) else {
      throw BitmapError.image
    }
    return image
  }
}

internal enum SegmentationError: LocalizedError {
  case nothingDetected

  var errorDescription: String? {
    return "Nothing was detected in this photo"
  }
}

#endif
