// Loads a model with RealityKit, which is what Quick Look draws with, and says
// what it found in it.
import AppKit
import Foundation
import RealityKit

let file = URL(fileURLWithPath: CommandLine.arguments[1])
func count(_ e: Entity, _ n: inout Int, _ m: inout Int) {
  n += 1
  if e.components[ModelComponent.self] != nil { m += 1 }
  for c in e.children { count(c, &n, &m) }
}
MainActor.assumeIsolated {
  do {
    let t = Date()
    let e = try Entity.load(contentsOf: file)
    var n = 0, m = 0
    count(e, &n, &m)
    print("RK loaded in \(Int(Date().timeIntervalSince(t) * 1000)) ms: \(n) entities, \(m) with a shape, animations \(e.availableAnimations.count)")
    for a in e.availableAnimations { print("RK animation \(a.name ?? "-") \(a.definition.duration) s, \(type(of: a.definition))") }
    let b = e.visualBounds(relativeTo: nil)
    print("RK size \(b.extents) middle \(b.center)")
    e.generateCollisionShapes(recursive: true)
    print("RK shapes made")
  } catch { print("RK FAILED \(error)") }
}
