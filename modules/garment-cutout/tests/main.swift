// Runs the real backup code on a Mac: the system makes the zip, ZipReader unpacks it.
// swiftc ios/DirectoryArchive.swift ios/ZipReader.swift tests/main.swift -o /tmp/zip-test && /tmp/zip-test
import Foundation

let files = FileManager.default
let root = files.temporaryDirectory.appendingPathComponent("zip-test-\(UUID().uuidString)")
defer { try? files.removeItem(at: root) }

func fail(_ message: String) -> Never {
  print("FAILED: \(message)")
  exit(1)
}

func contents(of folder: URL) throws -> [String: Data] {
  var result: [String: Data] = [:]
  for path in try files.subpathsOfDirectory(atPath: folder.path) {
    let url = folder.appendingPathComponent(path)
    if try url.resourceValues(forKeys: [.isDirectoryKey]).isDirectory != true {
      result[path.precomposedStringWithCanonicalMapping] = try Data(contentsOf: url)
    }
  }
  return result
}

func randomData(_ count: Int) -> Data {
  var generator = SystemRandomNumberGenerator()
  return Data((0..<count).map { _ in UInt8.random(in: 0...255, using: &generator) })
}

do {
  let source = root.appendingPathComponent("oevfits-backup-2026-12-17")
  var expected: [String: Data] = [
    "manifest.json": Data(String(repeating: "{\"name\":\"żółta bluza\"}\n", count: 20_000).utf8),
    "empty.txt": Data(),
    "garments/zażółć/note.txt": Data("gęślą jaźń".utf8),
  ]
  for index in 0..<60 {
    // Photos hardly compress, a manifest does: both paths of the reader must work.
    expected["garments/\(index)/p/cutout.webp"] = randomData(index == 0 ? 3_000_000 : 90_000 + index)
    expected["garments/\(index)/p/thumbnail.png"] = Data(repeating: UInt8(index), count: 40_000)
  }
  for (path, data) in expected {
    let url = source.appendingPathComponent(path)
    try files.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: url)
  }

  let zip = root.appendingPathComponent("backup.zip")
  let bytes = try DirectoryArchive.zip(source, to: zip)
  let target = root.appendingPathComponent("out")
  try files.createDirectory(at: target, withIntermediateDirectories: true)
  try ZipReader.unzip(zip, to: target)

  let top = try files.contentsOfDirectory(atPath: target.path).sorted()
  print("Zip of \(bytes) bytes, top level: \(top)")
  guard top == [source.lastPathComponent] else { fail("unexpected top level") }
  let actual = try contents(of: target.appendingPathComponent(source.lastPathComponent))
  let wanted = Dictionary(uniqueKeysWithValues: expected.map { ($0.key.precomposedStringWithCanonicalMapping, $0.value) })
  guard Set(actual.keys) == Set(wanted.keys) else {
    fail("files differ: \(Set(actual.keys).symmetricDifference(wanted.keys).sorted().prefix(5))")
  }
  for (path, data) in wanted where actual[path] != data { fail("'\(path)' changed") }

  // A damaged backup must be refused, never restored in part as if it were fine.
  var damaged = try Data(contentsOf: zip)
  damaged[damaged.count / 2] ^= 0xFF
  let cut = damaged.prefix(damaged.count / 2)
  for (name, data) in [("flipped bit", damaged), ("cut off", Data(cut)), ("not a zip", Data("hello".utf8))] {
    let broken = root.appendingPathComponent("broken.zip")
    try data.write(to: broken)
    let folder = root.appendingPathComponent(UUID().uuidString)
    try files.createDirectory(at: folder, withIntermediateDirectories: true)
    do {
      try ZipReader.unzip(broken, to: folder)
      fail("accepted a zip with: \(name)")
    } catch {
      print("Refused (\(name)): \(error.localizedDescription)")
    }
  }
  print("OK: \(wanted.count) files came back unchanged")
} catch {
  fail("\(error)")
}
