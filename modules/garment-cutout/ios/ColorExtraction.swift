import Foundation

/// Finds the main colours of a small RGBA image. The same pixels always give the same answer.
internal enum ColorExtraction {
  struct Swatch {
    let red: UInt8
    let green: UInt8
    let blue: UInt8
    let share: Double

    var hex: String {
      return String(format: "#%02X%02X%02X", Int(red), Int(green), Int(blue))
    }
  }

  /// A colour in OKLab, where distance is close to how different two colours look.
  struct Lab {
    var l: Double
    var a: Double
    var b: Double

    /// Folds and shadows change lightness far more than hue, so lightness counts for less.
    func distance(to other: Lab) -> Double {
      let dl = (l - other.l) * 0.4
      let da = a - other.a
      let db = b - other.b
      return (dl * dl + da * da + db * db).squareRoot()
    }
  }

  private struct Cluster {
    var center: Lab
    var count: Int
  }

  /// Vision's masks are soft at the edge, where the background shines through.
  private static let opaque: UInt8 = 250
  private static let seeds = 8
  private static let iterations = 16
  /// Clusters closer than this look like one colour in different light.
  private static let sameColor = 0.08
  private static let minShare = 0.08

  /// `pixels` is premultiplied RGBA, 4 bytes per pixel without row padding. Largest share first.
  static func swatches(pixels: [UInt8], width: Int, height: Int, maxColors: Int) -> [Swatch] {
    guard width > 0, height > 0, maxColors > 0, pixels.count >= width * height * 4 else {
      return []
    }
    var colors = opaqueColors(pixels: pixels, width: width, height: height, skippingEdges: true)
    if colors.isEmpty {
      // Nothing but edges, e.g. a thin strap.
      colors = opaqueColors(pixels: pixels, width: width, height: height, skippingEdges: false)
    }
    guard !colors.isEmpty else {
      return []
    }

    let total = Double(colors.count)
    let clusters = merged(clustered(colors))
      .filter { Double($0.count) / total >= minShare }
      .sorted(by: isLarger)
      .prefix(maxColors)
    let kept = Double(clusters.reduce(0) { $0 + $1.count })

    return clusters.map { cluster in
      let rgb = sRGB(from: cluster.center)
      return Swatch(red: rgb.red, green: rgb.green, blue: rgb.blue, share: Double(cluster.count) / kept)
    }
  }

  private static func opaqueColors(pixels: [UInt8], width: Int, height: Int, skippingEdges: Bool) -> [Lab] {
    let linear = (0..<256).map { linearized(Double($0) / 255) }
    var colors: [Lab] = []
    colors.reserveCapacity(width * height)

    for y in 0..<height {
      for x in 0..<width {
        let offset = (y * width + x) * 4
        if pixels[offset + 3] < opaque { continue }
        if skippingEdges {
          if x > 0 && pixels[offset - 1] < opaque { continue }
          if x < width - 1 && pixels[offset + 7] < opaque { continue }
          if y > 0 && pixels[offset + 3 - width * 4] < opaque { continue }
          if y < height - 1 && pixels[offset + 3 + width * 4] < opaque { continue }
        }
        colors.append(lab(
          red: linear[Int(pixels[offset])],
          green: linear[Int(pixels[offset + 1])],
          blue: linear[Int(pixels[offset + 2])]
        ))
      }
    }
    return colors
  }

  /// K-means. The seeds are chosen by distance instead of at random, which keeps it deterministic.
  private static func clustered(_ colors: [Lab]) -> [Cluster] {
    var centers = [mean(of: colors)]
    var nearest = colors.map { $0.distance(to: centers[0]) }

    while centers.count < seeds {
      var farthest = 0
      for index in nearest.indices where nearest[index] > nearest[farthest] {
        farthest = index
      }
      if nearest[farthest] < sameColor / 2 { break }
      let center = colors[farthest]
      centers.append(center)
      for index in colors.indices {
        nearest[index] = min(nearest[index], colors[index].distance(to: center))
      }
    }

    var clusters: [Cluster] = []
    for _ in 0..<iterations {
      var sums = [Lab](repeating: Lab(l: 0, a: 0, b: 0), count: centers.count)
      var counts = [Int](repeating: 0, count: centers.count)
      for color in colors {
        var best = 0
        var bestDistance = Double.infinity
        for index in centers.indices {
          let distance = color.distance(to: centers[index])
          if distance < bestDistance {
            bestDistance = distance
            best = index
          }
        }
        sums[best].l += color.l
        sums[best].a += color.a
        sums[best].b += color.b
        counts[best] += 1
      }

      clusters = []
      for index in centers.indices where counts[index] > 0 {
        let count = Double(counts[index])
        let center = Lab(l: sums[index].l / count, a: sums[index].a / count, b: sums[index].b / count)
        clusters.append(Cluster(center: center, count: counts[index]))
      }
      centers = clusters.map { $0.center }
    }
    return clusters
  }

  /// Joins the two closest clusters until all that are left look different.
  private static func merged(_ input: [Cluster]) -> [Cluster] {
    var clusters = input
    while clusters.count > 1 {
      var first = 0
      var second = 1
      var closest = Double.infinity
      for i in 0..<(clusters.count - 1) {
        for j in (i + 1)..<clusters.count {
          let distance = clusters[i].center.distance(to: clusters[j].center)
          if distance < closest {
            closest = distance
            first = i
            second = j
          }
        }
      }
      if closest >= sameColor { break }

      let one = clusters[first]
      let other = clusters.remove(at: second)
      let count = one.count + other.count
      let weight = Double(other.count) / Double(count)
      clusters[first] = Cluster(
        center: Lab(
          l: one.center.l + (other.center.l - one.center.l) * weight,
          a: one.center.a + (other.center.a - one.center.a) * weight,
          b: one.center.b + (other.center.b - one.center.b) * weight
        ),
        count: count
      )
    }
    return clusters
  }

  /// Equal counts fall back to the darker colour, so that the order never varies.
  private static func isLarger(_ one: Cluster, _ other: Cluster) -> Bool {
    if one.count != other.count {
      return one.count > other.count
    }
    return one.center.l < other.center.l
  }

  private static func mean(of colors: [Lab]) -> Lab {
    var sum = Lab(l: 0, a: 0, b: 0)
    for color in colors {
      sum.l += color.l
      sum.a += color.a
      sum.b += color.b
    }
    let count = Double(colors.count)
    return Lab(l: sum.l / count, a: sum.a / count, b: sum.b / count)
  }

  // Conversions from https://bottosson.github.io/posts/oklab/

  private static func lab(red: Double, green: Double, blue: Double) -> Lab {
    // Separate typed steps: one long expression of literals is slow for the compiler.
    let long: Double = 0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue
    let medium: Double = 0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue
    let short: Double = 0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue
    let l: Double = cbrt(long)
    let m: Double = cbrt(medium)
    let s: Double = cbrt(short)
    return Lab(
      l: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    )
  }

  private static func sRGB(from lab: Lab) -> (red: UInt8, green: UInt8, blue: UInt8) {
    let lRoot: Double = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b
    let mRoot: Double = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b
    let sRoot: Double = lab.l - 0.0894841775 * lab.a - 1.2914855480 * lab.b
    let l = lRoot * lRoot * lRoot
    let m = mRoot * mRoot * mRoot
    let s = sRoot * sRoot * sRoot
    let red: Double = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    let green: Double = 2.6097574011 * m - 1.2684380046 * l - 0.3413193965 * s
    let blue: Double = 1.7076147010 * s - 0.0041960863 * l - 0.7034186147 * m
    return (red: encoded(red), green: encoded(green), blue: encoded(blue))
  }

  private static func linearized(_ value: Double) -> Double {
    return value <= 0.04045 ? value / 12.92 : pow((value + 0.055) / 1.055, 2.4)
  }

  private static func encoded(_ linear: Double) -> UInt8 {
    let value = linear <= 0.0031308 ? linear * 12.92 : 1.055 * pow(linear, 1 / 2.4) - 0.055
    return UInt8((min(1, max(0, value)) * 255).rounded())
  }
}
