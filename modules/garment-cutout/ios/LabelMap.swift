import CoreGraphics
import CoreVideo
import Foundation

/// Tightly packed copy of Vision's instance mask: 0 is background, 1... are instance ids.
/// Its size differs from the photo's, so everything it reports is normalised to 0..1.
internal struct LabelMap: Sendable {
  struct Region {
    let id: Int
    /// 0..1, origin at the top left.
    let bounds: CGRect
    let coverage: Double
  }

  let width: Int
  let height: Int
  let labels: [UInt8]

  static let empty = LabelMap(width: 1, height: 1, labels: [0])

  func regions() -> [Region] {
    var count = [Int](repeating: 0, count: 256)
    var minX = [Int](repeating: Int.max, count: 256)
    var minY = [Int](repeating: Int.max, count: 256)
    var maxX = [Int](repeating: -1, count: 256)
    var maxY = [Int](repeating: -1, count: 256)

    labels.withUnsafeBufferPointer { pixels in
      for y in 0..<height {
        let row = y * width
        for x in 0..<width {
          let label = Int(pixels[row + x])
          if label == 0 { continue }
          count[label] += 1
          if x < minX[label] { minX[label] = x }
          if x > maxX[label] { maxX[label] = x }
          if y < minY[label] { minY[label] = y }
          if y > maxY[label] { maxY[label] = y }
        }
      }
    }

    let w = Double(width)
    let h = Double(height)
    var result: [Region] = []
    for id in 1..<256 where count[id] > 0 {
      let bounds = CGRect(
        x: Double(minX[id]) / w,
        y: Double(minY[id]) / h,
        width: Double(maxX[id] - minX[id] + 1) / w,
        height: Double(maxY[id] - minY[id] + 1) / h
      )
      result.append(Region(id: id, bounds: bounds, coverage: Double(count[id]) / (w * h)))
    }
    return result
  }

  /// The instance under a normalised point, or the closest one within a fingertip's reach.
  func instance(atX x: Double, y: Double) -> Int? {
    guard x.isFinite, y.isFinite, (0...1).contains(x), (0...1).contains(y) else {
      return nil
    }
    let centerX = min(width - 1, Int(x * Double(width)))
    let centerY = min(height - 1, Int(y * Double(height)))
    let radius = max(1, Int((Double(max(width, height)) * 0.02).rounded()))

    var best: Int?
    var bestDistance = radius * radius + 1

    for py in max(0, centerY - radius)...min(height - 1, centerY + radius) {
      for px in max(0, centerX - radius)...min(width - 1, centerX + radius) {
        let label = Int(labels[py * width + px])
        if label == 0 { continue }
        let dx = px - centerX
        let dy = py - centerY
        let distance = dx * dx + dy * dy
        if distance < bestDistance {
          bestDistance = distance
          best = label
        }
      }
    }
    return best
  }

  /// White where the label is in `ids`, transparent elsewhere, stretched to the given size.
  func maskImage(for ids: Set<Int>, width targetWidth: Int, height targetHeight: Int) throws -> CGImage {
    let source = try Bitmap.makeContext(width: width, height: height)
    guard let data = source.data else {
      throw BitmapError.image
    }
    let bytesPerRow = source.bytesPerRow
    let output = data.assumingMemoryBound(to: UInt8.self)

    labels.withUnsafeBufferPointer { pixels in
      for y in 0..<height {
        for x in 0..<width {
          let value: UInt8 = ids.contains(Int(pixels[y * width + x])) ? 255 : 0
          let offset = y * bytesPerRow + x * 4
          output[offset] = value
          output[offset + 1] = value
          output[offset + 2] = value
          output[offset + 3] = value
        }
      }
    }

    let small = try Bitmap.makeImage(source)
    let target = try Bitmap.makeContext(width: targetWidth, height: targetHeight)
    target.interpolationQuality = .medium
    target.draw(small, in: CGRect(x: 0, y: 0, width: targetWidth, height: targetHeight))
    return try Bitmap.makeImage(target)
  }
}

extension LabelMap {
  init(pixelBuffer: CVPixelBuffer) throws {
    let format = CVPixelBufferGetPixelFormatType(pixelBuffer)
    guard format == kCVPixelFormatType_OneComponent8 || format == kCVPixelFormatType_OneComponent32Float else {
      throw LabelMapError.pixelFormat(format)
    }
    guard CVPixelBufferLockBaseAddress(pixelBuffer, .readOnly) == kCVReturnSuccess else {
      throw LabelMapError.unreadable
    }
    defer {
      CVPixelBufferUnlockBaseAddress(pixelBuffer, .readOnly)
    }
    guard let base = CVPixelBufferGetBaseAddress(pixelBuffer) else {
      throw LabelMapError.unreadable
    }

    let width = CVPixelBufferGetWidth(pixelBuffer)
    let height = CVPixelBufferGetHeight(pixelBuffer)
    let bytesPerRow = CVPixelBufferGetBytesPerRow(pixelBuffer)
    guard width > 0, height > 0 else {
      throw LabelMapError.unreadable
    }

    var labels = [UInt8]()
    labels.reserveCapacity(width * height)

    for y in 0..<height {
      let row = base + y * bytesPerRow
      if format == kCVPixelFormatType_OneComponent8 {
        let pixels = row.assumingMemoryBound(to: UInt8.self)
        labels.append(contentsOf: UnsafeBufferPointer(start: pixels, count: width))
      } else {
        let pixels = row.assumingMemoryBound(to: Float32.self)
        for x in 0..<width {
          let value = pixels[x]
          labels.append(value.isFinite ? UInt8(min(255, max(0, value.rounded()))) : 0)
        }
      }
    }
    self.init(width: width, height: height, labels: labels)
  }
}

internal enum LabelMapError: LocalizedError {
  case pixelFormat(OSType)
  case unreadable

  var errorDescription: String? {
    switch self {
    case .pixelFormat(let format):
      return "Unexpected instance mask pixel format \(format)"
    case .unreadable:
      return "Could not read the instance mask"
    }
  }
}
