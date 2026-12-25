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
    /// Orange des actions et de la jauge.
    static let accent = UIColor(red: 210 / 255, green: 98 / 255, blue: 31 / 255, alpha: 1)
    /// Texte sur fond blanc.
    static let ink = UIColor(red: 20 / 255, green: 35 / 255, blue: 29 / 255, alpha: 1)
    /// Vert foncé de l'en-tête, identique à l'écran de lancement.
    static let brand = UIColor(red: 15 / 255, green: 46 / 255, blue: 35 / 255, alpha: 1)
}

/// Boutons posés sur l'image de la caméra.
extension UIButton.Configuration {
    static func main() -> UIButton.Configuration { onCamera(.white, .ink) }
    static func side() -> UIButton.Configuration { onCamera(UIColor.brand.withAlphaComponent(0.8), .white) }

    private static func onCamera(_ background: UIColor, _ text: UIColor) -> UIButton.Configuration {
        var style = UIButton.Configuration.filled()
        style.baseBackgroundColor = background
        style.baseForegroundColor = text
        style.cornerStyle = .capsule
        style.imagePadding = 8
        return style
    }
}
