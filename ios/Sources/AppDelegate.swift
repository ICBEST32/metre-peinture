import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = WebController()
        window.tintColor = .accent
        window.overrideUserInterfaceStyle = .light
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

extension UIColor {
    /// Indigo réservé aux actions et à la jauge.
    static let accent = UIColor(red: 74 / 255, green: 60 / 255, blue: 240 / 255, alpha: 1)
    /// Texte sur fond blanc.
    static let ink = UIColor(red: 23 / 255, green: 20 / 255, blue: 58 / 255, alpha: 1)
}

/// Boutons posés sur l'image de la caméra.
extension UIButton.Configuration {
    static func main() -> UIButton.Configuration { onCamera(.white, .ink) }
    static func side() -> UIButton.Configuration { onCamera(UIColor.black.withAlphaComponent(0.55), .white) }

    private static func onCamera(_ background: UIColor, _ text: UIColor) -> UIButton.Configuration {
        var style = UIButton.Configuration.filled()
        style.baseBackgroundColor = background
        style.baseForegroundColor = text
        style.cornerStyle = .capsule
        return style
    }
}
