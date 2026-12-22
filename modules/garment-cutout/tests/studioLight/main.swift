// Checks StudioLight against the results of the web version (src/wardrobe/photo/studioLight.test.ts draws the same shirt).
// swiftc -O ios/StudioLight.swift tests/studioLight/main.swift -o /tmp/light-test && /tmp/light-test tests/studioLight.golden.txt
import Foundation

let width = 330
let height = 400

func shirt() -> [UInt8] {
  var pixels = [UInt8](repeating: 0, count: width * height * 4)
  for y in 0..<height {
    for x in 0..<width {
      let at = (y * width + x) * 4
      let inPrint = x > 110 && x < 200 && y > 90 && y < 200
      let color = inPrint ? [214, 200, 180] : [96, 64, 136]
      let light = Int((Double(x > 190 && y > 270 ? 55 : 100) - Double(y) / 20).rounded(.down))
      let noise = (x * 7 + y * 13) % 5 - 2
      for c in 0..<3 {
        pixels[at + c] = UInt8(max(0, min(255, color[c] * light / 100 + noise)))
      }
      pixels[at + 3] = x > 30 && x < 300 && y > 20 && y < 380 ? 255 : 0
    }
  }
  return pixels
}

var pixels = shirt()
let start = Date()
StudioLight.apply(to: &pixels, width: width, height: height, strength: 1)
print("Took \(Int(Date().timeIntervalSince(start) * 1000)) ms")

let golden = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8).split(separator: "\n")
var worst = 0
for line in golden {
  let numbers = line.split(separator: " ").compactMap { Int($0) }
  let at = (numbers[1] * width + numbers[0]) * 4
  for c in 0..<4 {
    worst = max(worst, abs(Int(pixels[at + c]) - numbers[2 + c]))
  }
}
guard golden.count > 50, worst <= 2 else {
  print("FAILED: \(golden.count) pixels, off by up to \(worst)")
  exit(1)
}

// Images without a garment, or hardly any, must not crash.
var empty = [UInt8](repeating: 0, count: 40 * 40 * 4)
StudioLight.apply(to: &empty, width: 40, height: 40, strength: 1)
var tiny: [UInt8] = [255, 255, 255, 255]
StudioLight.apply(to: &tiny, width: 1, height: 1, strength: 1)
print("OK: \(golden.count) pixels match the web version, off by at most \(worst)")
