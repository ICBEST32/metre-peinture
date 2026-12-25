import ARKit
import SceneKit
import UIKit
import simd

/// Relevé d'une pièce à la caméra, pour les iPhone sans LiDAR : on vise chaque angle au sol, puis le plafond.
final class MeasureController: UIViewController, ARSCNViewDelegate {
    var onFinish: ((String) -> Void)?
    var onError: ((String) -> Void)?

    private let scene = ARSCNView()
    private let info = UILabel()
    private let undo = UIButton(configuration: .gray())
    private let add = UIButton(configuration: .filled())
    private let done = UIButton(configuration: .gray())
    private let cancel = UIButton(configuration: .gray())
    private var corners: [simd_float3] = []
    private var nodes: [[SCNNode]] = []
    private var closed = false
    private var timer: Timer?

    override func viewDidLoad() {
        super.viewDidLoad()
        scene.frame = view.bounds
        scene.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        scene.automaticallyUpdatesLighting = true
        scene.delegate = self
        view.addSubview(scene)

        let aim = UIImageView(image: UIImage(systemName: "plus.circle"))
        aim.tintColor = .systemYellow
        info.numberOfLines = 0
        info.textAlignment = .center
        info.textColor = .white
        info.font = .preferredFont(forTextStyle: .headline)
        info.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        cancel.configuration?.title = "Annuler"
        undo.configuration?.title = "Retirer"
        add.configuration?.title = "Ajouter l'angle"
        done.configuration?.title = "Fermer"
        cancel.addTarget(self, action: #selector(close), for: .touchUpInside)
        undo.addTarget(self, action: #selector(removeLast), for: .touchUpInside)
        add.addTarget(self, action: #selector(addPoint), for: .touchUpInside)
        done.addTarget(self, action: #selector(finish), for: .touchUpInside)

        let bar = UIStackView(arrangedSubviews: [undo, add, done])
        bar.spacing = 8
        bar.distribution = .fillProportionally
        for item in [aim, info, cancel, bar] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            aim.centerXAnchor.constraint(equalTo: scene.centerXAnchor),
            aim.centerYAnchor.constraint(equalTo: scene.centerYAnchor),
            aim.widthAnchor.constraint(equalToConstant: 38), aim.heightAnchor.constraint(equalToConstant: 38),
            cancel.topAnchor.constraint(equalTo: safe.topAnchor, constant: 8),
            cancel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            info.topAnchor.constraint(equalTo: cancel.bottomAnchor, constant: 10),
            info.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            info.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            bar.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 16),
            bar.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            bar.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -12),
            bar.heightAnchor.constraint(equalToConstant: 50)
        ])
        refresh()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard timer == nil else { return }
        UIApplication.shared.isIdleTimerDisabled = true
        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.horizontal]
        scene.session.run(config)
        timer = Timer.scheduledTimer(withTimeInterval: 0.15, repeats: true) { [weak self] _ in self?.refresh() }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        timer?.invalidate()
        UIApplication.shared.isIdleTimerDisabled = false
        scene.session.pause()
    }

    func session(_ session: ARSession, didFailWithError error: Error) {
        DispatchQueue.main.async { self.dismiss(animated: true) { self.onError?(error.localizedDescription) } }
    }

    // MARK: Visée

    /// Position de la caméra et direction du centre de l'écran.
    private var ray: (origin: simd_float3, direction: simd_float3)? {
        guard let t = scene.session.currentFrame?.camera.transform else { return nil }
        return (simd_make_float3(t.columns.3), -simd_normalize(simd_make_float3(t.columns.2)))
    }

    /// Le premier angle fixe le niveau du sol ; les suivants sont pris sur ce même niveau.
    private func floorPoint() -> simd_float3? {
        if let level = corners.first?.y {
            guard let ray, ray.direction.y < -0.05 else { return nil }
            let k = (level - ray.origin.y) / ray.direction.y
            return k > 0 && k < 15 ? ray.origin + ray.direction * k : nil
        }
        let centre = CGPoint(x: scene.bounds.midX, y: scene.bounds.midY)
        for target in [ARRaycastQuery.Target.existingPlaneGeometry, .estimatedPlane] {
            if let query = scene.raycastQuery(from: centre, allowing: target, alignment: .horizontal),
               let hit = scene.session.raycast(query).first {
                return simd_make_float3(hit.worldTransform.columns.3)
            }
        }
        return nil
    }

    /// Hauteur visée à l'aplomb du dernier angle.
    private func aimedHeight() -> Float? {
        guard let ray, let foot = corners.last else { return nil }
        let to = simd_float2(foot.x - ray.origin.x, foot.z - ray.origin.z)
        let flat = simd_float2(ray.direction.x, ray.direction.z)
        let along = simd_dot(flat, simd_normalize(to))
        guard along > 0.1 else { return nil }
        let distance: Float = simd_length(to) / along
        let top: Float = ray.origin.y + ray.direction.y * distance
        let height: Float = top - foot.y
        return height > 1.5 && height < 8 ? height : nil
    }

    private func metres(_ value: Float) -> String {
        String(format: "%.2f m", locale: Locale(identifier: "fr_FR"), value)
    }

    private func refresh() {
        if closed {
            let height = aimedHeight()
            info.text = "Vise le plafond, juste au-dessus du dernier angle."
                + (height.map { "\nHauteur : " + metres($0) } ?? "")
            add.isEnabled = height != nil
            return
        }
        let point = floorPoint()
        if let last = corners.last {
            info.text = "Vise l'angle suivant, au ras du sol, en suivant les murs."
                + (point.map { "\nMur : " + metres(simd_distance($0, last)) } ?? "")
        } else {
            info.text = point == nil ? "Filme le sol en bougeant doucement." : "Vise un angle de la pièce, au ras du sol."
        }
        add.isEnabled = point != nil
        undo.isEnabled = !corners.isEmpty
        done.isEnabled = corners.count >= 3
    }

    // MARK: Actions

    @objc private func close() { dismiss(animated: true) }

    @objc private func addPoint() {
        if closed {
            if let height = aimedHeight() { export(height) }
            return
        }
        guard let point = floorPoint() else { return }
        if let last = corners.last, simd_distance(last, point) < 0.1 { return }
        var added = [ball(point)]
        if let last = corners.last { added.append(line(last, point)) }
        added.forEach(scene.scene.rootNode.addChildNode)
        nodes.append(added)
        corners.append(point)
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        refresh()
    }

    @objc private func removeLast() {
        if closed {
            closed = false
            add.configuration?.title = "Ajouter l'angle"
            done.configuration?.title = "Fermer"
            nodes.removeLast().forEach { $0.removeFromParentNode() }
        } else if !corners.isEmpty {
            corners.removeLast()
            nodes.removeLast().forEach { $0.removeFromParentNode() }
        }
        refresh()
    }

    @objc private func finish() {
        if closed { return export(2.5) }
        guard corners.count >= 3, let first = corners.first, let last = corners.last else { return }
        closed = true
        let node = line(last, first)
        scene.scene.rootNode.addChildNode(node)
        nodes.append([node])
        add.configuration?.title = "Valider la hauteur"
        done.configuration?.title = "2,50 m"
        refresh()
    }

    private func ball(_ p: simd_float3) -> SCNNode {
        let node = SCNNode(geometry: SCNSphere(radius: 0.025))
        node.geometry?.firstMaterial?.diffuse.contents = UIColor.systemYellow
        node.simdPosition = p
        return node
    }

    private func line(_ a: simd_float3, _ b: simd_float3) -> SCNNode {
        let box = SCNBox(width: 0.012, height: 0.012, length: CGFloat(simd_distance(a, b)), chamferRadius: 0)
        box.firstMaterial?.diffuse.contents = UIColor.systemYellow
        let node = SCNNode(geometry: box)
        node.simdPosition = (a + b) / 2
        node.simdLook(at: b)
        return node
    }

    private func export(_ height: Float) {
        var walls: [[String: Double]] = []
        for i in corners.indices {
            let a: simd_float3 = corners[i]
            let b: simd_float3 = corners[(i + 1) % corners.count]
            let direction: simd_float3 = simd_normalize(b - a)
            let middle: simd_float3 = (a + b) * 0.5
            var wall: [String: Double] = [:]
            wall["x"] = Double(middle.x)
            wall["y"] = Double(a.y + height * 0.5)
            wall["z"] = Double(middle.z)
            wall["dx"] = Double(direction.x)
            wall["dz"] = Double(direction.z)
            wall["w"] = Double(simd_distance(a, b))
            wall["h"] = Double(height)
            wall["d"] = 0
            walls.append(wall)
        }
        guard let data = try? JSONSerialization.data(withJSONObject: ["walls": walls]) else { return }
        dismiss(animated: true) { self.onFinish?(String(decoding: data, as: UTF8.self)) }
    }
}
