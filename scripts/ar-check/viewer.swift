// The smallest app that can open a model in Quick Look, the way Safari does,
// and tell when it closes. The model's name is its first argument.
import ARKit
import QuickLook
import UIKit

let begin = Date()
func say(_ s: String) { print(String(format: "APP %5.1fs %@", Date().timeIntervalSince(begin), s)); fflush(stdout) }

final class Preview: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  let url: URL
  init(_ url: URL) { self.url = url }
  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { 1 }
  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem { ARQuickLookPreviewItem(fileAt: url) }
  func previewControllerWillDismiss(_ controller: QLPreviewController) { say("CLOSING") }
  func previewControllerDidDismiss(_ controller: QLPreviewController) { say("CLOSED") }
}

final class App: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  var preview: Preview?
  func application(_ app: UIApplication, didFinishLaunchingWithOptions o: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    let w = UIWindow(frame: UIScreen.main.bounds)
    let root = UIViewController()
    root.view.backgroundColor = .systemPurple // (what shows when the viewer has gone)
    w.rootViewController = root
    w.makeKeyAndVisible()
    window = w
    let name = CommandLine.arguments.dropFirst().first ?? "globe-ar"
    guard let url = Bundle.main.url(forResource: name, withExtension: "usdz") else { say("no such model: \(name)"); return true }
    say("can preview: \(QLPreviewController.canPreview(url as NSURL))")
    preview = Preview(url)
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
      let q = QLPreviewController()
      q.dataSource = self.preview
      q.delegate = self.preview
      root.present(q, animated: false) { say("OPEN") }
    }
    Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { _ in say(root.presentedViewController == nil ? "nothing up" : "still up") }
    return true
  }
}

UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(App.self))
