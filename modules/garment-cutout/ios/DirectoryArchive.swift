import Foundation

/// Zips a folder without a third-party library: iOS does it when a folder is read "for uploading".
internal enum DirectoryArchive {
  /// Writes the zip to `destination`, which must not exist yet, and returns its size in bytes.
  static func zip(_ directory: URL, to destination: URL) throws -> Int {
    let values = try directory.resourceValues(forKeys: [.isDirectoryKey])
    guard values.isDirectory == true else {
      throw DirectoryArchiveError.notADirectory(directory)
    }

    var coordinationError: NSError?
    var copyError: Error?
    var copied = false
    NSFileCoordinator().coordinate(readingItemAt: directory, options: .forUploading, error: &coordinationError) { zip in
      // The system deletes its zip as soon as this block returns.
      do {
        try FileManager.default.copyItem(at: zip, to: destination)
        copied = true
      } catch {
        copyError = error
      }
    }

    if let coordinationError {
      throw coordinationError
    }
    if let copyError {
      throw copyError
    }
    guard copied else {
      throw DirectoryArchiveError.noArchive
    }
    return try destination.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
  }

  /// A plain name ending in .zip, or nil when `name` could point outside its folder.
  static func archiveName(from name: String) -> String? {
    guard let plain = plainName(from: name) else {
      return nil
    }
    return plain.lowercased().hasSuffix(".zip") ? plain : "\(plain).zip"
  }

  /// The trimmed name, or nil when it could point outside its folder.
  static func plainName(from name: String) -> String? {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, !trimmed.hasPrefix("."), !trimmed.contains("/") else {
      return nil
    }
    return trimmed
  }
}

internal enum DirectoryArchiveError: LocalizedError {
  case notADirectory(URL)
  case noArchive

  var errorDescription: String? {
    switch self {
    case .notADirectory(let url):
      return "'\(url.lastPathComponent)' is not a folder"
    case .noArchive:
      return "The system did not create a zip file"
    }
  }
}
