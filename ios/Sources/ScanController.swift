import RoomPlan
import UIKit

/// Scan LiDAR d'une pièce avec RoomPlan d'Apple.
@objc(ScanController)
final class ScanController: UIViewController, RoomCaptureViewDelegate {
    var onFinish: ((String) -> Void)?
    var onError: ((String) -> Void)?

    private var capture: RoomCaptureView!
    private var result: CapturedRoom?
    private var scanning = false
    private let cancel = UIButton(configuration: .gray())
    private let action = UIButton(configuration: .filled())

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        capture = RoomCaptureView(frame: view.bounds)
        capture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        capture.delegate = self
        view.addSubview(capture)

        cancel.configuration?.title = "Annuler"
        action.configuration?.title = "Terminer le scan"
        cancel.addTarget(self, action: #selector(close), for: .touchUpInside)
        action.addTarget(self, action: #selector(next(_:)), for: .touchUpInside)
        for button in [cancel, action] {
            button.configuration?.buttonSize = .large
            button.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(button)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            cancel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            cancel.topAnchor.constraint(equalTo: safe.topAnchor, constant: 8),
            action.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            action.topAnchor.constraint(equalTo: safe.topAnchor, constant: 8)
        ])
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !scanning, result == nil else { return }
        scanning = true
        UIApplication.shared.isIdleTimerDisabled = true
        capture.captureSession.run(configuration: RoomCaptureSession.Configuration())
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        UIApplication.shared.isIdleTimerDisabled = false
        if scanning { scanning = false; capture.captureSession.stop() }
    }

    @objc private func close() { dismiss(animated: true) }

    @objc private func next(_ sender: UIButton) {
        if let room = result {
            do {
                let json = try Self.export(room)
                dismiss(animated: true) { self.onFinish?(json) }
            } catch { fail(error.localizedDescription) }
        } else if scanning {
            scanning = false
            action.isEnabled = false
            action.configuration?.title = "Traitement"
            capture.captureSession.stop()
        }
    }

    private func fail(_ text: String) {
        dismiss(animated: true) { self.onError?("Scan interrompu : \(text)") }
    }

    // MARK: RoomCaptureViewDelegate

    func captureView(shouldPresent roomDataForProcessing: CapturedRoomData, error: Error?) -> Bool {
        if let error { DispatchQueue.main.async { self.fail(error.localizedDescription) }; return false }
        return true
    }

    func captureView(didPresent processedResult: CapturedRoom, error: Error?) {
        DispatchQueue.main.async {
            if let error { return self.fail(error.localizedDescription) }
            self.scanning = false
            self.result = processedResult
            self.action.isEnabled = true
            self.action.configuration?.title = "Utiliser cette pièce"
        }
    }

    // MARK: Export

    /// Centre, direction horizontale et dimensions de chaque élément, en mètres.
    private static func item(_ t: simd_float4x4, _ size: simd_float3) -> [String: Double] {
        let length = max(hypot(t.columns.0.x, t.columns.0.z), 0.0001)
        return ["x": Double(t.columns.3.x), "y": Double(t.columns.3.y), "z": Double(t.columns.3.z),
                "dx": Double(t.columns.0.x / length), "dz": Double(t.columns.0.z / length),
                "w": Double(size.x), "h": Double(size.y), "d": Double(size.z)]
    }

    private static func export(_ room: CapturedRoom) throws -> String {
        let surfaces: ([CapturedRoom.Surface]) -> [[String: Double]] = { list in
            list.map { item($0.transform, $0.dimensions) }
        }
        let payload: [String: [[String: Double]]] = [
            "walls": surfaces(room.walls), "doors": surfaces(room.doors),
            "windows": surfaces(room.windows), "openings": surfaces(room.openings),
            "objects": room.objects.map { item($0.transform, $0.dimensions) }
        ]
        return String(decoding: try JSONSerialization.data(withJSONObject: payload), as: UTF8.self)
    }
}
