import ARKit
import CoreImage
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
    private let help = UIButton(configuration: .gray())
    private let loupe = LoupeView()
    private let pole = SCNNode()
    private var preview: SCNNode?
    private var samples: [simd_float3]?
    private var ticks = 0
    private var misses = 0
    /// Niveau du sol, gardé dès qu'un plan est confirmé.
    private var floorLevel: Float?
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

        let aim = CrossView()
        // Ligne verticale posée sur le point visé : elle doit se confondre avec l'arête du mur.
        let stick = SCNCylinder(radius: 0.004, height: 2.4)
        stick.firstMaterial?.diffuse.contents = UIColor.systemYellow
        stick.firstMaterial?.lightingModel = .constant
        pole.geometry = stick
        pole.isHidden = true
        scene.scene.rootNode.addChildNode(pole)
        info.numberOfLines = 0
        info.textAlignment = .center
        info.textColor = .white
        info.font = .preferredFont(forTextStyle: .headline)
        info.backgroundColor = UIColor.black.withAlphaComponent(0.65)
        cancel.configuration?.title = "Annuler"
        undo.configuration?.title = "Retirer"
        add.configuration?.title = "Ajouter l'angle"
        done.configuration?.title = "Fermer"
        help.configuration?.title = "Aide"
        help.addTarget(self, action: #selector(showHelp), for: .touchUpInside)
        cancel.addTarget(self, action: #selector(close), for: .touchUpInside)
        undo.addTarget(self, action: #selector(removeLast), for: .touchUpInside)
        add.addTarget(self, action: #selector(addPoint), for: .touchUpInside)
        done.addTarget(self, action: #selector(finish), for: .touchUpInside)

        let bar = UIStackView(arrangedSubviews: [undo, add, done])
        bar.spacing = 8
        bar.distribution = .fillProportionally
        for item in [aim, info, cancel, help, loupe, bar] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            aim.centerXAnchor.constraint(equalTo: scene.centerXAnchor),
            aim.centerYAnchor.constraint(equalTo: scene.centerYAnchor),
            aim.widthAnchor.constraint(equalToConstant: 60), aim.heightAnchor.constraint(equalToConstant: 60),
            help.topAnchor.constraint(equalTo: safe.topAnchor, constant: 8),
            help.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            loupe.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -16),
            loupe.bottomAnchor.constraint(equalTo: bar.topAnchor, constant: -14),
            loupe.widthAnchor.constraint(equalToConstant: 136), loupe.heightAnchor.constraint(equalToConstant: 136),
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
        timer = Timer.scheduledTimer(withTimeInterval: 0.06, repeats: true) { [weak self] _ in self?.tick() }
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

    /// Point visé sur un sol de niveau connu.
    private func point(atLevel level: Float) -> simd_float3? {
        guard let ray, ray.direction.y < -0.05 else { return nil }
        let k: Float = (level - ray.origin.y) / ray.direction.y
        return k > 0 && k < 15 ? ray.origin + ray.direction * k : nil
    }

    /// Premier plan horizontal visé. Un plan proche du téléphone est une table, pas le sol.
    private func floorHit(_ target: ARRaycastQuery.Target) -> simd_float3? {
        guard let ray else { return nil }
        let query = ARRaycastQuery(origin: ray.origin, direction: ray.direction,
                                   allowing: target, alignment: .horizontal)
        guard let hit = scene.session.raycast(query).first else { return nil }
        let point = simd_make_float3(hit.worldTransform.columns.3)
        return point.y < ray.origin.y - 0.6 ? point : nil
    }

    /// Le premier angle fixe le niveau du sol ; les suivants sont pris sur ce même niveau.
    private func floorPoint() -> simd_float3? {
        if let level = corners.first?.y { return point(atLevel: level) }
        if let hit = floorHit(.existingPlaneGeometry) {
            // On suit les petites corrections du plan, mais un plan plus haut est un meuble.
            if let level = floorLevel, hit.y > level + 0.15 { return point(atLevel: level) }
            floorLevel = hit.y
        }
        if let level = floorLevel { return point(atLevel: level) }
        return floorHit(.estimatedPlane)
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

    /// Problème de suivi à signaler, sinon nil.
    private var trouble: String? {
        guard let state = scene.session.currentFrame?.camera.trackingState else { return "Démarrage de la caméra." }
        switch state {
        case .normal: return nil
        case .limited(.excessiveMotion): return "Bouge plus lentement."
        case .limited(.insufficientFeatures): return "Pas assez de détails. Éclaire la pièce ou vise une zone moins unie."
        default: return "Filme le sol en bougeant doucement."
        }
    }

    private func tick() {
        loupe.show(scene.session.currentFrame, orientation: view.window?.windowScene?.interfaceOrientation ?? .portrait)
        if samples != nil { collect() } else { refresh() }
        let point = closed ? nil : floorPoint()
        pole.isHidden = point == nil
        preview?.removeFromParentNode()
        preview = nil
        guard let point else { return }
        pole.simdPosition = point + simd_float3(0, 1.2, 0)
        if let last = corners.last, simd_distance(last, point) > 0.05 {
            let node = line(last, point)
            node.opacity = 0.55
            scene.scene.rootNode.addChildNode(node)
            preview = node
        }
    }

    /// Relève la visée et garde la position médiane dès que l'iPhone est resté stable une seconde.
    /// Les pertes brèves sont ignorées ; on abandonne après trois secondes environ.
    private func collect() {
        guard var list = samples else { return }
        ticks += 1
        var value: simd_float3?
        if trouble == nil {
            if closed { value = aimedHeight().map { simd_float3(0, $0, 0) } } else { value = floorPoint() }
        }
        guard let value else {
            misses += 1
            if misses > 16 { stopSampling(trouble ?? missing) }
            return
        }
        misses = 0
        list.append(value)
        if list.count > 16 { list.removeFirst() }
        samples = list
        if list.count == 16 {
            let middle = simd_float3(median(list.map(\.x)), median(list.map(\.y)), median(list.map(\.z)))
            let spread = median(list.map { simd_distance($0, middle) })
            if spread < tolerance(for: middle) {
                stopSampling(nil)
                if closed { export(middle.y) } else { place(middle) }
                return
            }
        }
        if ticks > 50 { stopSampling("L'iPhone bouge trop. Approche-toi, cale tes coudes et recommence.") }
    }

    /// Tremblement accepté : 2 cm de près, jusqu'à 4 cm de loin.
    private func tolerance(for middle: simd_float3) -> Float {
        guard let ray, let target = closed ? corners.last : middle else { return 0.02 }
        let distance: Float = simd_distance(ray.origin, target)
        return min(0.04, max(0.02, 0.012 * distance))
    }

    /// Consigne quand la visée ne donne aucun point.
    private var missing: String {
        closed ? "Hauteur introuvable. Vise le haut du mur, juste au-dessus du dernier angle."
            : "Sol introuvable. Tiens l'iPhone plus haut, incline-le vers le sol et filme quelques secondes."
    }

    private func median(_ values: [Float]) -> Float { values.sorted()[values.count / 2] }

    private var notice: (text: String, until: Date)?

    private func stopSampling(_ text: String?) {
        samples = nil
        if let text { warn(text) }
        refresh()
    }

    private func warn(_ text: String) {
        notice = (text, Date().addingTimeInterval(3))
        UINotificationFeedbackGenerator().notificationOccurred(.warning)
    }

    /// Angle formé avec le mur précédent.
    private func corner(to point: simd_float3) -> String {
        guard corners.count >= 2 else { return "" }
        let b = corners[corners.count - 1]
        let u = simd_normalize(corners[corners.count - 2] - b)
        let v = point - b
        guard simd_length(v) > 0.2 else { return "" }
        let cosine = max(-1, min(1, simd_dot(u, simd_normalize(v))))
        return String(format: ", angle : %.0f°", acos(cosine) * 180 / .pi)
    }

    @objc private func showHelp() {
        let text = """
        1. Approche-toi à 1 ou 2 mètres de l'angle.
        2. Mets la croix là où les deux murs touchent le sol. Sers-toi de la loupe.
        3. La ligne jaune verticale doit suivre l'arête du mur.
        4. Touche Ajouter l'angle et reste immobile une seconde.
        5. Suis les murs dans l'ordre. N'ajoute pas le premier angle une deuxième fois : touche Fermer.

        Avec une plinthe, vise son pied, toujours de la même façon. Si un meuble cache l'angle, aligne la ligne jaune sur l'arête visible au-dessus du meuble.
        """
        let alert = UIAlertController(title: "Bien viser", message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Compris", style: .default))
        present(alert, animated: true)
    }

    private func refresh() {
        // Le bouton reste actif : s'il se grisait à chaque perte du sol, l'appui serait annulé.
        add.isEnabled = true
        undo.isEnabled = !corners.isEmpty
        done.isEnabled = corners.count >= 3
        if let notice, notice.until > Date() { info.text = notice.text; return }
        if let trouble {
            info.text = trouble
            return
        }
        if closed {
            let height = aimedHeight()
            info.text = "Vise le plafond, juste au-dessus du dernier angle."
                + (height.map { "\nHauteur : " + metres($0) } ?? "")
            return
        }
        let point = floorPoint()
        if let last = corners.last {
            info.text = "Vise l'angle suivant, au ras du sol, en suivant les murs."
                + (point.map { "\nMur : " + metres(simd_distance($0, last)) + corner(to: $0) } ?? "")
        } else {
            info.text = point == nil ? "Filme le sol en bougeant doucement." : "Vise un angle de la pièce, au ras du sol."
        }
        if let point, let ray, simd_distance(point, ray.origin) > 4 {
            info.text = (info.text ?? "") + "\nApproche-toi pour être précis."
        }
    }

    // MARK: Actions

    @objc private func close() { dismiss(animated: true) }

    @objc private func addPoint() {
        guard samples == nil else { return }
        notice = nil
        samples = []
        ticks = 0
        misses = 0
        add.isEnabled = false
        info.text = "Ne bouge plus."
    }

    private func place(_ point: simd_float3) {
        if let last = corners.last, simd_distance(last, point) < 0.1 {
            warn("Trop près de l'angle précédent : il faut au moins 10 cm.")
            return refresh()
        }
        var added = [ball(point)]
        if let last = corners.last { added.append(line(last, point)) }
        added.forEach(scene.scene.rootNode.addChildNode)
        nodes.append(added)
        corners.append(point)
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        refresh()
    }

    @objc private func removeLast() {
        samples = nil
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
        samples = nil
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

/// Croix de visée fine, avec un centre dégagé.
final class CrossView: UIView {
    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .clear
        isUserInteractionEnabled = false
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

    override func draw(_ rect: CGRect) {
        let path = UIBezierPath()
        let x = rect.midX, y = rect.midY, gap: CGFloat = 5
        path.move(to: CGPoint(x: rect.minX, y: y)); path.addLine(to: CGPoint(x: x - gap, y: y))
        path.move(to: CGPoint(x: x + gap, y: y)); path.addLine(to: CGPoint(x: rect.maxX, y: y))
        path.move(to: CGPoint(x: x, y: rect.minY)); path.addLine(to: CGPoint(x: x, y: y - gap))
        path.move(to: CGPoint(x: x, y: y + gap)); path.addLine(to: CGPoint(x: x, y: rect.maxY))
        UIColor.black.withAlphaComponent(0.6).setStroke()
        path.lineWidth = 4
        path.stroke()
        UIColor.systemYellow.setStroke()
        path.lineWidth = 1.5
        path.stroke()
        UIColor.systemRed.setFill()
        UIBezierPath(ovalIn: CGRect(x: x - 1.5, y: y - 1.5, width: 3, height: 3)).fill()
    }
}

/// Loupe : agrandit l'image de la caméra autour de l'axe de visée.
final class LoupeView: UIView {
    private let picture = UIImageView()
    private let cross = CrossView()
    private let context = CIContext()

    override init(frame: CGRect) {
        super.init(frame: frame)
        clipsToBounds = true
        backgroundColor = .black
        layer.cornerRadius = 68
        layer.borderWidth = 2
        layer.borderColor = UIColor.white.cgColor
        isUserInteractionEnabled = false
        picture.contentMode = .scaleAspectFill
        addSubview(picture)
        addSubview(cross)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

    override func layoutSubviews() {
        super.layoutSubviews()
        picture.frame = bounds
        cross.frame = bounds
    }

    func show(_ frame: ARFrame?, orientation: UIInterfaceOrientation) {
        guard let frame else { return }
        let image = CIImage(cvPixelBuffer: frame.capturedImage)
        let axis = frame.camera.intrinsics.columns.2
        let side: CGFloat = image.extent.height * 0.09
        // L'origine de Core Image est en bas à gauche, celle de la caméra en haut à gauche.
        let area = CGRect(x: CGFloat(axis.x) - side / 2, y: image.extent.height - CGFloat(axis.y) - side / 2,
                          width: side, height: side)
        guard let crop = context.createCGImage(image, from: area) else { return }
        let turn: UIImage.Orientation
        switch orientation {
        case .landscapeRight: turn = .up
        case .landscapeLeft: turn = .down
        case .portraitUpsideDown: turn = .left
        default: turn = .right
        }
        picture.image = UIImage(cgImage: crop, scale: 1, orientation: turn)
    }
}
