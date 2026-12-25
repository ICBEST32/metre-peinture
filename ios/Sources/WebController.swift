import ARKit
import AVFoundation
import RoomPlan
import UIKit
import WebKit

/// Affiche l'application web embarquée et lui donne le scan, le partage et une sauvegarde sur fichier.
final class WebController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private let store = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("projets.json")

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "app")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.isScrollEnabled = false
        web.isOpaque = false // le fond vert de la vue reste visible pendant le chargement
        web.backgroundColor = .clear
        view.backgroundColor = .brand
        view.addSubview(web)
        load()
    }

    private func load() {
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        if let data = try? Data(contentsOf: store),
           (try? JSONSerialization.jsonObject(with: data)) != nil,
           let json = String(data: data, encoding: .utf8) {
            scripts.addUserScript(WKUserScript(source: "window.__saved = \(json);",
                                               injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web") else {
            return assertionFailure("Web/index.html manque dans l'application")
        }
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    // iOS peut arrêter la page pour libérer de la mémoire, par exemple pendant un scan.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "save":
            guard let text = body["data"] as? String else { return }
            do { try Data(text.utf8).write(to: store, options: .atomic) }
            catch { tell("Enregistrement impossible : \(error.localizedDescription)") }
        case "share":
            guard let name = body["name"] as? String, let text = body["data"] as? String,
                  let data = Data(base64Encoded: text) else { return }
            share(name: name, data: data)
        case "haptic":
            if body["style"] as? String == "success" {
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            } else {
                UISelectionFeedbackGenerator().selectionChanged()
            }
        case "scan":
            startScan()
        default:
            break
        }
    }

    private func tell(_ text: String) { call("onNative", text) }

    private func call(_ function: String, _ text: String) {
        web.callAsyncJavaScript("window[f](t)", arguments: ["f": function, "t": text],
                                in: nil, in: .page, completionHandler: nil)
    }

    private func share(name: String, data: Data) {
        let url = FileManager.default.temporaryDirectory
            .appendingPathComponent((name as NSString).lastPathComponent)
        do { try data.write(to: url, options: .atomic) }
        catch { return tell("Fichier impossible à créer : \(error.localizedDescription)") }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = view
        sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY,
                                                                 width: 1, height: 1)
        present(sheet, animated: true)
    }

    private func startScan() {
        guard ARWorldTrackingConfiguration.isSupported else {
            return tell("Cet appareil ne permet pas de mesurer une pièce.")
        }
        AVCaptureDevice.requestAccess(for: .video) { granted in
            DispatchQueue.main.async {
                guard granted else {
                    return self.tell("Autorise la caméra dans Réglages, puis Surfaceo.")
                }
                guard self.presentedViewController == nil else { return }
                let finish: (String) -> Void = { [weak self] json in self?.call("onScan", json) }
                let fail: (String) -> Void = { [weak self] text in self?.tell(text) }
                let screen: UIViewController
                if RoomCaptureSession.isSupported {
                    let scan = ScanController() // LiDAR : iPhone Pro
                    scan.onFinish = finish
                    scan.onError = fail
                    screen = scan
                } else {
                    let measure = MeasureController() // caméra seule
                    measure.onFinish = finish
                    measure.onError = fail
                    screen = measure
                }
                screen.modalPresentationStyle = .fullScreen
                self.present(screen, animated: true)
            }
        }
    }
}
