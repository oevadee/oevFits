import Foundation

/// Makes a cutout look as if it was lit evenly: lifts shadows, evens out the light and tidies the
/// edge. It only multiplies the colours that are there, so a worn print stays worn. A step-by-step
/// port of src/wardrobe/photo/studioLight.ts, which the web app runs and where the steps and numbers
/// are explained. Keep the two in step: tests/studioLight.swift checks this one against the same results.
internal enum StudioLight {
  private static let workSize = 300.0
  private static let floor: Float = 0.03
  private static let near: Float = 2.5
  private static let wide: Float = 11
  private static let far: Float = 15
  private static let fabricColor: Float = 0.25
  private static let darkFabricColor: Float = 0.72
  private static let dark: Float = 0.18
  private static let fabricLight: Float = 0.34
  private static let target: Float = 0.65
  private static let plainLow: Float = 0.45
  private static let plainHigh: Float = 0.6
  private static let mostDarker: Float = -0.32
  private static let mostBrighter: Float = 1.18
  private static let white: Float = 0.9
  private static let mostExposure: Float = 1.15
  private static let shoulder: Float = 0.88
  private static let edgeBlur: Float = 1.6
  private static let edgeLow: Float = 0.5
  private static let edgeHigh: Float = 0.85

  /// Changes `pixels` (RGBA, not premultiplied, no row padding) in place. `strength` runs from 0 to 1
  /// and only scales the light.
  static func apply(to pixels: inout [UInt8], width: Int, height: Int, strength: Float) {
    guard width > 0, height > 0, pixels.count >= width * height * 4 else {
      return
    }
    let gain = lightGain(pixels, width: width, height: height)
    cleanEdge(&pixels, width: width, height: height)
    if let gain {
      light(&pixels, width: width, height: height, gain: gain, strength: strength)
    }
  }

  // MARK: - Steps

  private struct Gain {
    let width: Int
    let height: Int
    /// Log factor for each channel.
    var planes: [[Float]]
  }

  private struct Small {
    let width: Int
    let height: Int
    var color: [[Float]]
    var alpha: [Float]
  }

  private static func shrunk(_ pixels: [UInt8], width: Int, height: Int) -> Small {
    let scale = min(1, workSize / Double(max(width, height)))
    let w = max(1, Int((Double(width) * scale).rounded()))
    let h = max(1, Int((Double(height) * scale).rounded()))
    var sums = [Float](repeating: 0, count: w * h * 4)
    var count = [Float](repeating: 0, count: w * h)
    pixels.withUnsafeBufferPointer { source in
      for y in 0..<height {
        let row = min(h - 1, y * h / height) * w
        for x in 0..<width {
          let to = row + min(w - 1, x * w / width)
          let at = (y * width + x) * 4
          let a = Float(source[at + 3]) / 255
          count[to] += 1
          sums[to * 4 + 3] += a
          for c in 0..<3 {
            sums[to * 4 + c] += Float(source[at + c]) / 255 * a
          }
        }
      }
    }
    var small = Small(
      width: w,
      height: h,
      color: [[Float]](repeating: [Float](repeating: 0, count: w * h), count: 3),
      alpha: [Float](repeating: 0, count: w * h)
    )
    for i in 0..<(w * h) {
      let alpha = sums[i * 4 + 3]
      for c in 0..<3 {
        small.color[c][i] = alpha > 0 ? sums[i * 4 + c] / alpha : 0
      }
      small.alpha[i] = count[i] > 0 ? alpha / count[i] : 0
    }
    return small
  }

  /// How much brighter each spot must become, per channel. Nil when there is hardly any garment.
  private static func lightGain(_ pixels: [UInt8], width: Int, height: Int) -> Gain? {
    let small = shrunk(pixels, width: width, height: height)
    let w = small.width
    let h = small.height
    let size = w * h
    let inside = (0..<size).filter { small.alpha[$0] > 0.98 }
    guard inside.count >= 200 else {
      return nil
    }

    let logs = small.color.map { plane in plane.map { log($0 + floor) } }
    let light = (0..<size).map { (logs[0][$0] + logs[1][$0] + logs[2][$0]) / 3 }
    let tint = (0..<3).map { c in quantile(inside.map { logs[c][$0] - light[$0] }, 0.5) }
    let middle = quantile(inside.map { light[$0] }, 0.5)

    var fabricColored = [Float](repeating: 0, count: size)
    for i in inside {
      var off: Float = 0
      for c in 0..<3 {
        let difference = logs[c][i] - light[i] - tint[c]
        off += difference * difference
      }
      let limit = light[i] < middle - dark ? darkFabricColor : fabricColor
      if off < limit * limit {
        fabricColored[i] = 1
      }
    }

    func average(_ plane: [Float], _ weights: [Float], _ blurredWeights: [Float], _ sigma: Float) -> [Float] {
      let sums = blurred((0..<size).map { plane[$0] * weights[$0] }, width: w, height: h, sigma: sigma)
      return (0..<size).map { sums[$0] / (blurredWeights[$0] + 1e-6) }
    }

    var fabric = fabricColored
    for _ in 0..<3 {
      let around = average(light, fabric, blurred(fabric, width: w, height: h, sigma: wide), wide)
      fabric = (0..<size).map { fabricColored[$0] > 0 && abs(light[$0] - around[$0]) < fabricLight ? 1 : 0 }
    }
    // Pixels next to print are a mix of both.
    var weights = [Float](repeating: 0, count: size)
    if w > 2, h > 2 {
      for y in 1..<(h - 1) {
        for x in 1..<(w - 1) {
          let i = y * w + x
          if fabric[i] > 0, fabric[i - 1] > 0, fabric[i + 1] > 0, fabric[i - w] > 0, fabric[i + w] > 0 {
            weights[i] = 1
          }
        }
      }
    }
    let lit = inside.filter { weights[$0] > 0 }
    let trusted = clamp((Float(lit.count) / Float(inside.count) - plainLow) / (plainHigh - plainLow), 0, 1)

    let nearWeights = blurred(weights, width: w, height: h, sigma: near)
    let farWeights = blurred(weights, width: w, height: h, sigma: far)
    var planes = logs.map { plane -> [Float] in
      let close = average(plane, weights, nearWeights, near)
      let broad = average(plane, weights, farWeights, far)
      let goal = trusted > 0 ? quantile(lit.map { close[$0] }, target) : 0
      return (0..<size).map { i in
        let trust = clamp(nearWeights[i] / 0.35, 0, 1)
        return goal - (close[i] * trust + broad[i] * (1 - trust))
      }
    }
    for i in 0..<size {
      let all = (planes[0][i] + planes[1][i] + planes[2][i]) / 3
      // Colour casts are measured on the fabric. On print they would only shift its colours.
      let cast = clamp(nearWeights[i] / 0.35, 0, 1)
      for c in 0..<3 {
        planes[c][i] = trusted * clamp(all + (planes[c][i] - all) * cast, mostDarker, mostBrighter)
      }
    }

    let after = inside.map { i -> Float in
      let r = small.color[0][i] * exp(planes[0][i])
      let g = small.color[1][i] * exp(planes[1][i])
      let b = small.color[2][i] * exp(planes[2][i])
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    let exposure = log(clamp(white / max(quantile(after, 0.97), 0.01), 1, mostExposure))
    for c in 0..<3 {
      for i in 0..<size {
        planes[c][i] += exposure
      }
    }
    return Gain(width: w, height: h, planes: planes)
  }

  /// Pulls the edge in by about a pixel and smooths it, and colours it like the garment next to it.
  private static func cleanEdge(_ pixels: inout [UInt8], width: Int, height: Int) {
    let size = width * height
    let sigma = max(0.6, edgeBlur * Float(max(width, height)) / 1200)
    var alpha = [Float](repeating: 0, count: size)
    for i in 0..<size {
      alpha[i] = Float(pixels[i * 4 + 3]) / 255
    }
    let soft = blurred(alpha, width: width, height: height, sigma: sigma)
    // Only what lies well inside the garment is free of background.
    let pure = soft.map { $0 > 0.97 ? Float(1) : 0 }
    let pureAround = blurred(pure, width: width, height: height, sigma: sigma * 2)
    let around = (0..<3).map { c -> [Float] in
      var plane = [Float](repeating: 0, count: size)
      for i in 0..<size {
        plane[i] = pure[i] * Float(pixels[i * 4 + c])
      }
      return blurred(plane, width: width, height: height, sigma: sigma * 2)
    }
    for i in 0..<size {
      let t = clamp((soft[i] - edgeLow) / (edgeHigh - edgeLow), 0, 1)
      pixels[i * 4 + 3] = byte(min(alpha[i], t * t * (3 - 2 * t)) * 255)
      if pure[i] > 0 || pureAround[i] < 0.02 {
        continue
      }
      for c in 0..<3 {
        pixels[i * 4 + c] = byte(around[c][i] / pureAround[i])
      }
    }
  }

  private static func light(_ pixels: inout [UInt8], width: Int, height: Int, gain: Gain, strength: Float) {
    let w = gain.width
    let h = gain.height
    pixels.withUnsafeMutableBufferPointer { target in
      for c in 0..<3 {
        gain.planes[c].withUnsafeBufferPointer { plane in
          for y in 0..<height {
            let v = clamp((Float(y) + 0.5) * Float(h) / Float(height) - 0.5, 0, Float(h - 1))
            let y0 = Int(v)
            let y1 = min(h - 1, y0 + 1)
            let fy = v - Float(y0)
            for x in 0..<width {
              let at = (y * width + x) * 4
              if target[at + 3] == 0 {
                continue
              }
              let u = clamp((Float(x) + 0.5) * Float(w) / Float(width) - 0.5, 0, Float(w - 1))
              let x0 = Int(u)
              let x1 = min(w - 1, x0 + 1)
              let fx = u - Float(x0)
              let top = plane[y0 * w + x0] * (1 - fx) + plane[y0 * w + x1] * fx
              let bottom = plane[y1 * w + x0] * (1 - fx) + plane[y1 * w + x1] * fx
              var value = Float(target[at + c]) / 255 * exp((top * (1 - fy) + bottom * fy) * strength)
              if value > shoulder {
                value = shoulder + (1 - shoulder) * tanh((value - shoulder) / (1 - shoulder))
              }
              target[at + c] = byte(value * 255)
            }
          }
        }
      }
    }
  }

  // MARK: - Helpers

  /// Separable Gaussian blur; outside the image counts as 0, so blur a weight along with the values.
  private static func blurred(_ values: [Float], width: Int, height: Int, sigma: Float) -> [Float] {
    let radius = Int((sigma * 3).rounded(.up))
    var kernel = (0...radius).map { exp(-Float($0 * $0) / (2 * sigma * sigma)) }
    let sum = kernel[0] + 2 * kernel.dropFirst().reduce(0, +)
    kernel = kernel.map { $0 / sum }

    var across = [Float](repeating: 0, count: values.count)
    var out = across
    values.withUnsafeBufferPointer { source in
      kernel.withUnsafeBufferPointer { kernel in
        across.withUnsafeMutableBufferPointer { across in
          for y in 0..<height {
            let row = y * width
            for x in 0..<width {
              var total: Float = 0
              for k in max(-radius, -x)...min(radius, width - 1 - x) {
                total += source[row + x + k] * kernel[abs(k)]
              }
              across[row + x] = total
            }
          }
          out.withUnsafeMutableBufferPointer { out in
            for y in 0..<height {
              let to = y * width
              for k in max(-radius, -y)...min(radius, height - 1 - y) {
                let weight = kernel[abs(k)]
                let from = (y + k) * width
                for x in 0..<width {
                  out[to + x] += across[from + x] * weight
                }
              }
            }
          }
        }
      }
    }
    return out
  }

  /// The value below which `share` of the values lie.
  private static func quantile(_ values: [Float], _ share: Float) -> Float {
    let sorted = values.sorted()
    return sorted[min(sorted.count - 1, Int(Double(share) * Double(sorted.count)))]
  }

  private static func clamp(_ value: Float, _ low: Float, _ high: Float) -> Float {
    return min(high, max(low, value))
  }

  private static func byte(_ value: Float) -> UInt8 {
    return UInt8(max(0, min(255, value.rounded())))
  }
}
