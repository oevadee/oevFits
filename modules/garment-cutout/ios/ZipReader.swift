import Compression
import Foundation

/// Unpacks a zip file. iOS can create one without a third-party library, but not read it.
///
/// The file is untrusted. Everything is checked before the first byte is written, sizes come from the
/// central directory (so data descriptors need no parsing), and links are never created.
internal final class ZipReader {
  private struct Entry {
    let path: String
    let isDirectory: Bool
    let isDeflated: Bool
    let crc: UInt32
    let compressedSize: UInt64
    let size: UInt64
    let headerOffset: UInt64
  }

  private struct Directory {
    let offset: UInt64
    let size: UInt64
    let entryCount: UInt64
  }

  private static let maxEntries: UInt64 = 50_000
  private static let maxDirectorySize: UInt64 = 64 << 20
  private static let maxEntrySize: UInt64 = 512 << 20
  private static let maxTotalSize: UInt64 = 8 << 30
  private static let chunkSize = 256 << 10

  private let handle: FileHandle
  private let fileSize: UInt64

  /// Unpacks into `destination`, which must be an empty folder. Deleting it after an error is up to the caller.
  static func unzip(_ archive: URL, to destination: URL) throws {
    let reader = try ZipReader(archive)
    defer { try? reader.handle.close() }
    let directory = try reader.findDirectory()
    let entries = try reader.readEntries(directory)
    for entry in entries {
      try reader.extract(entry, to: destination, dataEnd: directory.offset)
    }
  }

  private init(_ archive: URL) throws {
    handle = try FileHandle(forReadingFrom: archive)
    fileSize = try handle.seekToEnd()
  }

  // MARK: - Directory

  private func findDirectory() throws -> Directory {
    let recordSize = 22
    guard fileSize >= UInt64(recordSize) else {
      throw ZipReaderError.notAZip
    }
    // The record is last, followed only by a comment of at most 65535 bytes.
    let tailSize = min(fileSize, UInt64(recordSize + 0xFFFF))
    let tailOffset = fileSize - tailSize
    let tail = try read(Int(tailSize), at: tailOffset)

    var position = tail.count - recordSize
    while position >= 0 {
      if tail.uint32(position) == 0x0605_4B50, position + recordSize + Int(tail.uint16(position + 20)) == tail.count {
        break
      }
      position -= 1
    }
    guard position >= 0 else {
      throw ZipReaderError.notAZip
    }

    let recordOffset = tailOffset + UInt64(position)
    var directory = Directory(
      offset: UInt64(tail.uint32(position + 16)),
      size: UInt64(tail.uint32(position + 12)),
      entryCount: UInt64(tail.uint16(position + 10))
    )
    var isSplit = tail.uint16(position + 4) != 0 || tail.uint16(position + 6) != 0
    if let large = try readZip64Directory(before: recordOffset) {
      directory = large
      isSplit = false
    }

    guard !isSplit else {
      throw ZipReaderError.unsupported("it is split into several files")
    }
    guard directory.entryCount <= Self.maxEntries, directory.size <= Self.maxDirectorySize else {
      throw ZipReaderError.tooLarge
    }
    guard Self.fits(directory.offset, directory.size, in: recordOffset) else {
      throw ZipReaderError.damaged("its list of files is out of place")
    }
    return directory
  }

  /// The 64-bit record is found through a locator, right before the ordinary record.
  private func readZip64Directory(before recordOffset: UInt64) throws -> Directory? {
    guard recordOffset >= 20 else {
      return nil
    }
    let locator = try read(20, at: recordOffset - 20)
    guard locator.uint32(0) == 0x0706_4B50 else {
      return nil
    }
    let offset = locator.uint64(8)
    guard Self.fits(offset, 56, in: recordOffset - 20) else {
      throw ZipReaderError.damaged("its 64-bit record is out of place")
    }
    let record = try read(56, at: offset)
    guard record.uint32(0) == 0x0606_4B50 else {
      throw ZipReaderError.damaged("its 64-bit record is missing")
    }
    guard record.uint32(16) == 0, record.uint32(20) == 0 else {
      throw ZipReaderError.unsupported("it is split into several files")
    }
    return Directory(offset: record.uint64(48), size: record.uint64(40), entryCount: record.uint64(32))
  }

  private func readEntries(_ directory: Directory) throws -> [Entry] {
    let bytes = try read(Int(directory.size), at: directory.offset)
    var entries: [Entry] = []
    var position = 0
    var totalSize: UInt64 = 0

    for _ in 0..<Int(directory.entryCount) {
      guard position + 46 <= bytes.count, bytes.uint32(position) == 0x0201_4B50 else {
        throw ZipReaderError.damaged("its list of files is incomplete")
      }
      let nameEnd = position + 46 + Int(bytes.uint16(position + 28))
      let extraEnd = nameEnd + Int(bytes.uint16(position + 30))
      let next = extraEnd + Int(bytes.uint16(position + 32))
      guard next <= bytes.count else {
        throw ZipReaderError.damaged("its list of files is incomplete")
      }
      let entry = try Self.makeEntry(bytes, at: position, nameEnd: nameEnd, extraEnd: extraEnd)
      // Each size is limited, so this cannot overflow.
      totalSize += entry.size
      guard totalSize <= Self.maxTotalSize else {
        throw ZipReaderError.tooLarge
      }
      entries.append(entry)
      position = next
    }
    return entries
  }

  private static func makeEntry(_ bytes: [UInt8], at position: Int, nameEnd: Int, extraEnd: Int) throws -> Entry {
    guard let name = String(bytes: bytes[(position + 46)..<nameEnd], encoding: .utf8) else {
      throw ZipReaderError.damaged("a file name is not readable")
    }
    // Encrypted, strongly encrypted, or with hidden headers.
    guard bytes.uint16(position + 8) & 0x2041 == 0 else {
      throw ZipReaderError.unsupported("it is protected with a password")
    }
    let method = bytes.uint16(position + 10)
    guard method == 0 || method == 8 else {
      throw ZipReaderError.unsupported("it uses an unknown compression")
    }
    let isDirectory = name.hasSuffix("/")
    // The Unix file type: 0 when not recorded, otherwise only a regular file or a folder will do.
    let fileType = bytes.uint32(position + 38) >> 16 & 0xF000
    guard fileType == 0 || fileType == (isDirectory ? 0x4000 : 0x8000), isSafe(name, isDirectory: isDirectory) else {
      throw ZipReaderError.unsafeEntry(name)
    }

    var size = UInt64(bytes.uint32(position + 24))
    var compressedSize = UInt64(bytes.uint32(position + 20))
    var headerOffset = UInt64(bytes.uint32(position + 42))
    var extra = nameEnd
    while extra + 4 <= extraEnd {
      let start = extra + 4
      let end = start + Int(bytes.uint16(extra + 2))
      guard end <= extraEnd else {
        break
      }
      if bytes.uint16(extra) == 0x0001 {
        // Holds only the values that did not fit in 32 bits, in this order.
        var cursor = start
        func replaceIfNeeded(_ value: inout UInt64) throws {
          guard value == 0xFFFF_FFFF else {
            return
          }
          guard cursor + 8 <= end else {
            throw ZipReaderError.damaged("a 64-bit size is missing")
          }
          value = bytes.uint64(cursor)
          cursor += 8
        }
        try replaceIfNeeded(&size)
        try replaceIfNeeded(&compressedSize)
        try replaceIfNeeded(&headerOffset)
        break
      }
      extra = end
    }

    guard size <= maxEntrySize, compressedSize <= maxEntrySize else {
      throw ZipReaderError.tooLarge
    }
    return Entry(
      path: name,
      isDirectory: isDirectory,
      isDeflated: method == 8,
      crc: bytes.uint32(position + 16),
      compressedSize: compressedSize,
      size: size,
      headerOffset: headerOffset
    )
  }

  /// Only plain relative paths, so that nothing can land outside the destination.
  private static func isSafe(_ name: String, isDirectory: Bool) -> Bool {
    let path = isDirectory ? String(name.dropLast()) : name
    // Compares code points: "/" followed by a combining mark is one Character, but still a separator on disk.
    let scalars = path.unicodeScalars
    guard !scalars.contains(where: { $0.value < 0x20 || $0 == "\\" }) else {
      return false
    }
    return scalars.split(separator: "/", omittingEmptySubsequences: false).allSatisfy { part in
      let component = String(part)
      return !component.isEmpty && component != "." && component != ".."
    }
  }

  // MARK: - Files

  private func extract(_ entry: Entry, to destination: URL, dataEnd: UInt64) throws {
    let target = destination.appendingPathComponent(entry.path, isDirectory: entry.isDirectory)
    if entry.isDirectory {
      try FileManager.default.createDirectory(at: target, withIntermediateDirectories: true)
      return
    }

    guard Self.fits(entry.headerOffset, 30, in: dataEnd) else {
      throw ZipReaderError.damaged("'\(entry.path)' is out of place")
    }
    let header = try read(30, at: entry.headerOffset)
    guard header.uint32(0) == 0x0403_4B50 else {
      throw ZipReaderError.damaged("'\(entry.path)' is out of place")
    }
    // The name and extra field here may differ in length from those in the central directory.
    let dataOffset = entry.headerOffset + 30 + UInt64(header.uint16(26)) + UInt64(header.uint16(28))
    guard Self.fits(dataOffset, entry.compressedSize, in: dataEnd) else {
      throw ZipReaderError.damaged("'\(entry.path)' is incomplete")
    }

    try FileManager.default.createDirectory(
      at: target.deletingLastPathComponent(),
      withIntermediateDirectories: true
    )
    // Also catches names that differ only in case, which are one file on the phone.
    guard !FileManager.default.fileExists(atPath: target.path) else {
      throw ZipReaderError.damaged("'\(entry.path)' is in it twice")
    }
    let output = try ZipOutput(target, expectedSize: entry.size)
    defer { output.close() }
    try handle.seek(toOffset: dataOffset)
    if entry.isDeflated && entry.compressedSize > 0 {
      try inflate(entry, to: output)
    } else {
      try copy(entry, to: output)
    }
    guard output.size == entry.size, output.checksum == entry.crc else {
      throw ZipReaderError.damaged("'\(entry.path)' is damaged")
    }
  }

  private func copy(_ entry: Entry, to output: ZipOutput) throws {
    var remaining = entry.compressedSize
    while remaining > 0 {
      // FileHandle's buffers would otherwise pile up until the whole archive is done.
      try autoreleasepool {
        let data = try readChunk(upTo: remaining)
        remaining -= UInt64(data.count)
        try output.write(data)
      }
    }
  }

  private func inflate(_ entry: Entry, to output: ZipOutput) throws {
    let stream = UnsafeMutablePointer<compression_stream>.allocate(capacity: 1)
    let source = UnsafeMutablePointer<UInt8>.allocate(capacity: Self.chunkSize)
    let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: Self.chunkSize)
    defer {
      stream.deallocate()
      source.deallocate()
      buffer.deallocate()
    }
    // COMPRESSION_ZLIB is raw deflate without a zlib header, which is what a zip holds.
    guard compression_stream_init(stream, COMPRESSION_STREAM_DECODE, COMPRESSION_ZLIB) == COMPRESSION_STATUS_OK else {
      throw ZipReaderError.damaged("'\(entry.path)' could not be unpacked")
    }
    defer { compression_stream_destroy(stream) }

    var remaining = entry.compressedSize
    stream.pointee.src_ptr = UnsafePointer(source)
    stream.pointee.src_size = 0
    stream.pointee.dst_ptr = buffer
    stream.pointee.dst_size = Self.chunkSize

    var status = COMPRESSION_STATUS_OK
    while status == COMPRESSION_STATUS_OK {
      try autoreleasepool {
        if stream.pointee.src_size == 0 && remaining > 0 {
          let data = try readChunk(upTo: remaining)
          data.copyBytes(to: source, count: data.count)
          remaining -= UInt64(data.count)
          stream.pointee.src_ptr = UnsafePointer(source)
          stream.pointee.src_size = data.count
        }
        let flags = remaining == 0 ? Int32(COMPRESSION_STREAM_FINALIZE.rawValue) : 0
        let unread = stream.pointee.src_size
        status = compression_stream_process(stream, flags)

        let produced = Self.chunkSize - stream.pointee.dst_size
        // An error, or input that ends too early, must not loop forever.
        let isStuck = status == COMPRESSION_STATUS_OK && produced == 0 && stream.pointee.src_size == unread
        guard status != COMPRESSION_STATUS_ERROR, !isStuck else {
          throw ZipReaderError.damaged("'\(entry.path)' could not be unpacked")
        }
        if produced > 0 {
          try output.write(Data(bytes: buffer, count: produced))
        }
        stream.pointee.dst_ptr = buffer
        stream.pointee.dst_size = Self.chunkSize
      }
    }
  }

  // MARK: - Reading

  /// Continues at the current position.
  private func readChunk(upTo limit: UInt64) throws -> Data {
    let count = Int(min(limit, UInt64(Self.chunkSize)))
    guard let data = try handle.read(upToCount: count), !data.isEmpty else {
      throw ZipReaderError.damaged("it ends too early")
    }
    return data
  }

  private func read(_ count: Int, at offset: UInt64) throws -> [UInt8] {
    guard count > 0 else {
      return []
    }
    try handle.seek(toOffset: offset)
    guard let data = try handle.read(upToCount: count), data.count == count else {
      throw ZipReaderError.damaged("it ends too early")
    }
    return [UInt8](data)
  }

  /// Safe for any values, also those that would overflow when added.
  private static func fits(_ offset: UInt64, _ length: UInt64, in limit: UInt64) -> Bool {
    return offset <= limit && length <= limit - offset
  }
}

/// Writes one file while adding up its size and CRC-32.
private final class ZipOutput {
  private static let table: [UInt32] = (0..<256).map { (index: Int) -> UInt32 in
    var value = UInt32(index)
    for _ in 0..<8 {
      value = value & 1 == 1 ? 0xEDB8_8320 ^ (value >> 1) : value >> 1
    }
    return value
  }

  private(set) var size: UInt64 = 0
  var checksum: UInt32 { ~crc }

  private var crc: UInt32 = 0xFFFF_FFFF
  private let expectedSize: UInt64
  private let handle: FileHandle

  init(_ url: URL, expectedSize: UInt64) throws {
    try Data().write(to: url)
    self.handle = try FileHandle(forWritingTo: url)
    self.expectedSize = expectedSize
  }

  func write(_ data: Data) throws {
    size += UInt64(data.count)
    // Stops a file that claims to be small and then fills the disk.
    guard size <= expectedSize else {
      throw ZipReaderError.damaged("a file is larger than announced")
    }
    var value = crc
    Self.table.withUnsafeBufferPointer { table in
      data.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
        for byte in bytes {
          value = table[Int((value ^ UInt32(byte)) & 0xFF)] ^ (value >> 8)
        }
      }
    }
    crc = value
    try handle.write(contentsOf: data)
  }

  func close() {
    try? handle.close()
  }
}

internal enum ZipReaderError: LocalizedError {
  case notAZip
  case damaged(String)
  case unsupported(String)
  case unsafeEntry(String)
  case tooLarge

  var errorDescription: String? {
    switch self {
    case .notAZip:
      return "This is not a zip file, or it is incomplete"
    case .damaged(let detail):
      return "The zip file is damaged: \(detail)"
    case .unsupported(let detail):
      return "The zip file cannot be read: \(detail)"
    case .unsafeEntry(let name):
      return "The zip file contains '\(name)', which is not a plain file"
    case .tooLarge:
      return "The zip file holds too much data"
    }
  }
}

// Little-endian numbers. The caller checks that the array is long enough.
private extension Array where Element == UInt8 {
  func uint16(_ index: Int) -> UInt16 {
    return UInt16(self[index]) | UInt16(self[index + 1]) << 8
  }

  func uint32(_ index: Int) -> UInt32 {
    return UInt32(uint16(index)) | UInt32(uint16(index + 2)) << 16
  }

  func uint64(_ index: Int) -> UInt64 {
    return UInt64(uint32(index)) | UInt64(uint32(index + 4)) << 32
  }
}
