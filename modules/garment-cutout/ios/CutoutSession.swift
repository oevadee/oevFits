import Foundation
import UIKit

/// `segmentation` is only touched on the module's serial queue, so the session can cross threads.
internal final class CutoutSession: @unchecked Sendable {
  let id: String
  let segmentation: Segmentation
  let instanceIds: Set<Int>

  init(id: String, segmentation: Segmentation, instanceIds: Set<Int>) {
    self.id = id
    self.segmentation = segmentation
    self.instanceIds = instanceIds
  }
}

/// Each session holds a decoded photo, so only the most recent few are kept.
internal final class CutoutSessionStore: @unchecked Sendable {
  private let capacity = 2
  private let lock = NSLock()
  /// Oldest first.
  private var sessions: [CutoutSession] = []
  private var memoryWarningObserver: NSObjectProtocol?

  init() {
    memoryWarningObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didReceiveMemoryWarningNotification,
      object: nil,
      queue: nil
    ) { [weak self] _ in
      // The newest session belongs to the photo on screen. Dropping it would break the next render.
      self?.keepNewest(1)
    }
  }

  deinit {
    if let memoryWarningObserver {
      NotificationCenter.default.removeObserver(memoryWarningObserver)
    }
  }

  func insert(_ session: CutoutSession) {
    lock.lock()
    defer { lock.unlock() }
    sessions.append(session)
    trim(to: capacity)
  }

  func session(_ id: String) throws -> CutoutSession {
    lock.lock()
    defer { lock.unlock() }
    guard let session = sessions.first(where: { $0.id == id }) else {
      throw CutoutSessionException(id)
    }
    return session
  }

  func remove(_ id: String) {
    lock.lock()
    defer { lock.unlock() }
    sessions.removeAll { $0.id == id }
  }

  private func keepNewest(_ count: Int) {
    lock.lock()
    defer { lock.unlock() }
    trim(to: count)
  }

  /// Call with the lock held.
  private func trim(to count: Int) {
    if sessions.count > count {
      sessions.removeFirst(sessions.count - count)
    }
  }
}
