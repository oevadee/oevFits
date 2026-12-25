import ExpoModulesCore

// The codes are part of the JS contract (`CutoutErrorCode`, `ZipErrorCode`), so they are spelled out
// instead of being derived from the class names.

internal final class CutoutUnsupportedException: Exception, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_UNSUPPORTED" }
  override var reason: String { "Background removal is not available on this device" }
}

internal final class CutoutLoadException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_LOAD" }
  override var reason: String { param }
}

internal final class CutoutVisionException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_VISION" }
  override var reason: String { param }
}

internal final class CutoutSessionException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_SESSION" }
  override var reason: String { "Session '\(param)' does not exist or was evicted. Analyze the photo again" }
}

internal final class CutoutRenderException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_RENDER" }
  override var reason: String { param }
}

internal final class CutoutZipException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_ZIP" }
  override var reason: String { param }
}

internal final class CutoutUnzipException: GenericException<String>, @unchecked Sendable {
  override var code: String { "ERR_CUTOUT_UNZIP" }
  override var reason: String { param }
}
