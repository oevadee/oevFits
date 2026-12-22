import CoreGraphics
import Foundation

/// RGBA8, premultiplied, sRGB drawing helpers. Row 0 in memory is the top of the image.
internal enum Bitmap {
  static func sRGB() -> CGColorSpace {
    return CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
  }

  static func makeContext(width: Int, height: Int, opaque: Bool = false) throws -> CGContext {
    let alpha: CGImageAlphaInfo = opaque ? .noneSkipLast : .premultipliedLast
    guard width > 0, height > 0, let context = CGContext(
      data: nil,
      width: width,
      height: height,
      bitsPerComponent: 8,
      bytesPerRow: 0,
      space: sRGB(),
      bitmapInfo: alpha.rawValue
    ) else {
      throw BitmapError.context(width: width, height: height)
    }
    return context
  }

  static func makeImage(_ context: CGContext) throws -> CGImage {
    guard let image = context.makeImage() else {
      throw BitmapError.image
    }
    return image
  }

  /// Calls `body` with the alpha bytes' base pointer (stride 4) of every row, top to bottom.
  static func forEachAlphaRow(of image: CGImage, _ body: (_ y: Int, _ alpha: UnsafePointer<UInt8>) -> Void) throws {
    let context = try makeContext(width: image.width, height: image.height)
    context.setBlendMode(.copy)
    context.interpolationQuality = .none
    context.draw(image, in: CGRect(x: 0, y: 0, width: image.width, height: image.height))

    guard let data = context.data else {
      throw BitmapError.image
    }
    let bytesPerRow = context.bytesPerRow
    let base = UnsafePointer(data.assumingMemoryBound(to: UInt8.self))

    // `data` belongs to the context, which must outlive the loop.
    withExtendedLifetime(context) {
      for y in 0..<image.height {
        body(y, base + y * bytesPerRow + 3)
      }
    }
  }

  /// Premultiplied RGBA without row padding, at most `maxSize` px long.
  static func pixels(of image: CGImage, maxSize: Double) throws -> (bytes: [UInt8], width: Int, height: Int) {
    let scale = min(1, maxSize / Double(max(image.width, image.height)))
    let width = max(1, Int((Double(image.width) * scale).rounded()))
    let height = max(1, Int((Double(image.height) * scale).rounded()))
    let context = try makeContext(width: width, height: height)
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))

    guard let data = context.data else {
      throw BitmapError.image
    }
    let bytesPerRow = context.bytesPerRow
    let base = UnsafePointer(data.assumingMemoryBound(to: UInt8.self))
    var bytes: [UInt8] = []
    bytes.reserveCapacity(width * height * 4)

    withExtendedLifetime(context) {
      for y in 0..<height {
        bytes.append(contentsOf: UnsafeBufferPointer(start: base + y * bytesPerRow, count: width * 4))
      }
    }
    return (bytes: bytes, width: width, height: height)
  }

  /// The reverse of `pixels`: an image from premultiplied RGBA without row padding.
  static func image(from bytes: [UInt8], width: Int, height: Int) throws -> CGImage {
    let context = try makeContext(width: width, height: height)
    guard let data = context.data, bytes.count >= width * height * 4 else {
      throw BitmapError.image
    }
    let bytesPerRow = context.bytesPerRow
    bytes.withUnsafeBytes { source in
      for y in 0..<height {
        let row = UnsafeRawBufferPointer(rebasing: source[(y * width * 4)..<((y + 1) * width * 4)])
        UnsafeMutableRawBufferPointer(start: data + y * bytesPerRow, count: width * 4).copyMemory(from: row)
      }
    }
    return try makeImage(context)
  }

  /// Pixel bounds (top-left origin) of everything that is visibly opaque, or nil when nothing is.
  static func visibleBounds(of image: CGImage) throws -> CGRect? {
    // Vision's soft edges leave a nearly invisible haze that would defeat the trim.
    let threshold: UInt8 = 12
    let width = image.width
    var minX = Int.max
    var minY = Int.max
    var maxX = -1
    var maxY = -1

    try forEachAlphaRow(of: image) { y, alpha in
      for x in 0..<width where alpha[x * 4] >= threshold {
        if x < minX { minX = x }
        if x > maxX { maxX = x }
        if y < minY { minY = y }
        if y > maxY { maxY = y }
      }
    }
    guard maxX >= 0 else {
      return nil
    }
    return CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1)
  }

  /// Centres `image` in a transparent margin and scales the whole down to fit `maxSize`.
  static func padded(_ image: CGImage, padding: Double, maxSize: Double) throws -> CGImage {
    let width = Double(image.width)
    let height = Double(image.height)
    let margin = max(width, height) * padding
    let scale = min(1, maxSize / (max(width, height) + margin * 2))

    let outputWidth = max(1, Int(((width + margin * 2) * scale).rounded()))
    let outputHeight = max(1, Int(((height + margin * 2) * scale).rounded()))
    let drawnWidth = width * scale
    let drawnHeight = height * scale

    let context = try makeContext(width: outputWidth, height: outputHeight)
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(
      x: (Double(outputWidth) - drawnWidth) / 2,
      y: (Double(outputHeight) - drawnHeight) / 2,
      width: drawnWidth,
      height: drawnHeight
    ))
    return try makeImage(context)
  }
}

internal enum BitmapError: LocalizedError {
  case context(width: Int, height: Int)
  case image

  var errorDescription: String? {
    switch self {
    case .context(let width, let height):
      return "Could not allocate a \(width)x\(height) bitmap"
    case .image:
      return "Could not read the bitmap"
    }
  }
}
