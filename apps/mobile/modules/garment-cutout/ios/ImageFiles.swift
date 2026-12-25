import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// Reading and writing image files with ImageIO.
internal enum ImageFiles {
  static func fileURL(from uri: String) throws -> URL {
    if let url = URL(string: uri), url.isFileURL {
      return url
    }
    if uri.hasPrefix("/") {
      return URL(fileURLWithPath: uri)
    }
    throw ImageFileError.notAFile(uri)
  }

  /// Decodes upright, opaque, in sRGB and at most `maxSize` px long, without ever holding the full-size bitmap.
  static func loadNormalized(_ url: URL, maxSize: Int) throws -> CGImage {
    let source = try makeSource(url)
    var longestSide = maxSize

    if let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = properties[kCGImagePropertyPixelWidth] as? Int,
      let height = properties[kCGImagePropertyPixelHeight] as? Int {
      longestSide = min(maxSize, max(width, height))
    }

    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceThumbnailMaxPixelSize: longestSide
    ]
    guard let decoded = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw ImageFileError.unreadable(url)
    }

    let rect = CGRect(x: 0, y: 0, width: decoded.width, height: decoded.height)
    let context = try Bitmap.makeContext(width: decoded.width, height: decoded.height, opaque: true)
    context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
    context.fill(rect)
    context.draw(decoded, in: rect)
    return try Bitmap.makeImage(context)
  }

  static func loadFull(_ url: URL) throws -> CGImage {
    let source = try makeSource(url)
    guard let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else {
      throw ImageFileError.unreadable(url)
    }
    return image
  }

  /// Returns the number of bytes written.
  @discardableResult
  static func write(_ image: CGImage, as type: UTType, to url: URL, quality: Double? = nil) throws -> Int {
    let data = NSMutableData()
    guard let destination = CGImageDestinationCreateWithData(data as CFMutableData, type.identifier as CFString, 1, nil) else {
      throw ImageFileError.encoding(url)
    }
    var properties: [CFString: Any] = [:]
    if let quality {
      properties[kCGImageDestinationLossyCompressionQuality] = quality
    }
    CGImageDestinationAddImage(destination, image, properties as CFDictionary)
    guard CGImageDestinationFinalize(destination) else {
      throw ImageFileError.encoding(url)
    }
    try data.write(to: url, options: .atomic)
    return data.length
  }

  private static func makeSource(_ url: URL) throws -> CGImageSource {
    let options: [CFString: Any] = [kCGImageSourceShouldCache: false]
    guard let source = CGImageSourceCreateWithURL(url as CFURL, options as CFDictionary) else {
      throw ImageFileError.unreadable(url)
    }
    return source
  }
}

internal enum ImageFileError: LocalizedError {
  case notAFile(String)
  case unreadable(URL)
  case encoding(URL)

  var errorDescription: String? {
    switch self {
    case .notAFile(let uri):
      return "'\(uri)' is not a local file"
    case .unreadable(let url):
      return "'\(url.lastPathComponent)' is missing or not a readable image"
    case .encoding(let url):
      return "Could not encode '\(url.lastPathComponent)'"
    }
  }
}
