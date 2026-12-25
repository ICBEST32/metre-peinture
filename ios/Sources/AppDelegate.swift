import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = WebController()
        window.tintColor = .brand
        window.makeKeyAndVisible()
        self.window = window
        return true
    }
}

extension UIColor {
    /// Indigo de l'application, identique à l'écran de lancement.
    static let brand = UIColor(red: 74 / 255, green: 60 / 255, blue: 240 / 255, alpha: 1)
}
