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
    private let info = BubbleLabel()
    private let ring = RingView()
    private let undo = UIButton(configuration: .side())
    private let add = UIButton(configuration: .main())
    private let done = UIButton(configuration: .side())
    private let cancel = UIButton(configuration: .side())
    private let help = UIButton(configuration: .side())
    private let loupe = LoupeView()
    private let pole = SCNNode()
    private var preview: SCNNode?
    /// Mesure en cours : points gardés et temps passé stable.
    private struct Hold {
        var points: [simd_float3] = []
        var steady: TimeInterval = 0
        var lost: TimeInterval = 0
        var last = Date()
        let start = Date()
    }
    private var hold: Hold?
    private let holdTime: TimeInterval = 1
    /// Origine du niveau du sol, de la moins sûre à la plus sûre.
    private enum FloorSource { case unknown, guess, stand, plane }
    private var floorLevel: Float?
    private var floorSource = FloorSource.unknown
    /// Hauteurs relevées dans toute l'image tant qu'aucun plan n'est confirmé.
    private var guesses: [Float] = []
    private var probe = 0
    private var lastNormal = Date.distantPast
    private var searchStart = Date()
    /// Calage du sol en posant l'iPhone debout par terre.
    private struct Grounding {
        let height: Float
        let start = Date()
        var still: TimeInterval = 0
        var last: Float?
    }
    private var grounding: Grounding?
    /// Distance entre l'objectif et le bas d'un iPhone tenu debout.
    private let lensHeight: Float = 0.125
    /// Position de l'iPhone à chaque angle, pour corriger les angles si le sol se précise.
    private var eyes: [simd_float3] = []
    private var corners: [simd_float3] = []
    private var nodes: [[SCNNode]] = []
    private var closed = false
    /// Pièce fermée en revisant le premier angle.
    private var looped = false
    /// Point visé au sol, aimanté sur un angle déjà placé quand il est tout près.
    private var aimed: simd_float3?
    /// Angle sur lequel la visée est aimantée.
    private var snapped: Int?
    /// Sol de la pièce, rempli en transparence.
    private let area = SCNNode()
    private var canLoop: Bool { !closed && corners.count >= 3 }
    private var onFirst: Bool { canLoop && snapped == 0 }
    /// Angle sous le plafond visé : là où se trouve l'utilisateur.
    private var foot: simd_float3? { looped ? corners.first : corners.last }
    private let already = "Angle déjà enregistré. Continue vers le suivant."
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
        // Le contour est dessiné en centimètres dans un plan vertical, puis couché sur le sol.
        area.simdScale = simd_float3(repeating: 0.01)
        area.simdOrientation = simd_quatf(angle: .pi / 2, axis: simd_float3(1, 0, 0))
        scene.scene.rootNode.addChildNode(area)
        info.numberOfLines = 0
        info.textAlignment = .center
        info.font = .preferredFont(forTextStyle: .headline)
        cancel.configuration?.title = "Annuler"
        undo.configuration?.title = "Retirer"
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
        for item in [ring, aim, info, cancel, help, loupe, bar] as [UIView] {
            item.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(item)
        }
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            aim.centerXAnchor.constraint(equalTo: scene.centerXAnchor),
            aim.centerYAnchor.constraint(equalTo: scene.centerYAnchor),
            aim.widthAnchor.constraint(equalToConstant: 60), aim.heightAnchor.constraint(equalToConstant: 60),
            ring.centerXAnchor.constraint(equalTo: scene.centerXAnchor),
            ring.centerYAnchor.constraint(equalTo: scene.centerYAnchor),
            ring.widthAnchor.constraint(equalToConstant: 104), ring.heightAnchor.constraint(equalToConstant: 104),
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
            bar.heightAnchor.constraint(equalToConstant: 60),
            cancel.heightAnchor.constraint(greaterThanOrEqualToConstant: 48),
            help.heightAnchor.constraint(greaterThanOrEqualToConstant: 48)
        ])
        undo.isHidden = true
        done.isHidden = true
        loupe.alpha = 0
        refresh()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard timer == nil else { return }
        UIApplication.shared.isIdleTimerDisabled = true
        let config = ARWorldTrackingConfiguration()
        config.planeDetection = [.horizontal]
        scene.session.run(config)
        searchStart = Date()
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

    /// Point visé sur le sol. Le niveau vient de toute l'image, donc la zone visée peut être unie.
    private func floorPoint() -> simd_float3? { floorLevel.flatMap { point(atLevel: $0) } }

    /// Attire la visée vers un angle déjà placé : largement vers le premier pour boucler, à peine vers les autres.
    private func updateAim() {
        guard !closed, let raw = floorPoint() else {
            aimed = nil
            snapped = nil
            return
        }
        let before = snapped
        snapped = corners.indices.first { i in
            let reach: Float
            if i == 0 && canLoop { reach = before == 0 ? 0.3 : 0.2 } else { reach = i == corners.count - 1 ? 0 : 0.08 }
            return simd_distance(corners[i], raw) < reach
        }
        if onFirst && before != 0 { UISelectionFeedbackGenerator().selectionChanged() }
        aimed = snapped.map { corners[$0] } ?? raw
    }

    /// La pièce est bouclée, ou sur le point de l'être : tout s'affiche en vert.
    private var tint: UIColor { closed || onFirst ? .systemGreen : .systemYellow }

    /// Remplit le sol relevé, avec le point visé tant que la pièce est ouverte.
    private func showArea() {
        var outline: [simd_float3] = corners
        if !closed, snapped == nil, let aimed { outline.append(aimed) }
        guard outline.count >= 3, let first = outline.first else {
            area.geometry = nil
            return
        }
        let path = UIBezierPath()
        for (i, p) in outline.enumerated() {
            let spot = CGPoint(x: CGFloat(p.x - first.x) * 100, y: CGFloat(p.z - first.z) * 100)
            if i == 0 { path.move(to: spot) } else { path.addLine(to: spot) }
        }
        path.close()
        let shape = SCNShape(path: path, extrusionDepth: 0)
        let paint = SCNMaterial()
        paint.lightingModel = .constant
        paint.diffuse.contents = tint
        paint.transparency = closed || onFirst ? 0.38 : 0.22
        paint.isDoubleSided = true
        paint.writesToDepthBuffer = false
        shape.materials = [paint]
        area.geometry = shape
        area.simdPosition = first + simd_float3(0, 0.002, 0)
    }

    /// Le premier angle devient vert quand on peut y revenir, et grossit quand la visée s'y accroche.
    private func showFirst() {
        for node in nodes.joined() { node.geometry?.firstMaterial?.diffuse.contents = tint }
        pole.geometry?.firstMaterial?.diffuse.contents = tint
        guard let dot = nodes.first?.first else { return }
        let loop = corners.count >= 3
        if loop { dot.geometry?.firstMaterial?.diffuse.contents = UIColor.systemGreen }
        dot.simdScale = simd_float3(repeating: onFirst ? 2.2 : loop ? 1.6 : 1)
    }

    /// Cherche le niveau du sol dans toute l'image, pas seulement sous la croix.
    private func updateFloor() {
        guard let frame = scene.session.currentFrame else { return }
        var normal = false
        if case .normal = frame.camera.trackingState { normal = true; lastNormal = Date() }
        // Une mesure en cours garde son niveau.
        guard !closed, hold == nil || floorLevel == nil else { return }
        let eye: Float = frame.camera.transform.columns.3.y
        if let found = floorPlane(frame, eye: eye) {
            let gap: Float = abs(found.level - (floorLevel ?? found.level))
            switch floorSource {
            case .unknown: setFloor(found.level, found.sure ? .plane : .guess)
            case .guess:
                // Un petit plan plus haut que le sol supposé est sans doute un meuble.
                if found.sure || found.level < (floorLevel ?? .infinity) + 0.02 {
                    setFloor(found.level, found.sure ? .plane : .guess)
                }
            case .stand: if found.sure && gap < 0.04 { setFloor(found.level, .plane) }
            case .plane: if corners.isEmpty && found.sure { setFloor(found.level, .plane) }
            }
        } else if normal, grounding == nil, corners.isEmpty,
                  floorSource == .unknown || floorSource == .guess, let level = guessLevel(eye: eye) {
            setFloor(level, .guess)
        }
    }

    /// Sol parmi les plans détectés : celui qu'iOS reconnaît comme sol, sinon le plus bas.
    private func floorPlane(_ frame: ARFrame, eye: Float) -> (level: Float, sure: Bool)? {
        var floor: (level: Float, area: Float)?
        var lowest: (level: Float, area: Float)?
        for anchor in frame.anchors {
            guard let plane = anchor as? ARPlaneAnchor, plane.alignment == .horizontal else { continue }
            let middle: simd_float4 = plane.transform * simd_float4(plane.center.x, plane.center.y, plane.center.z, 1)
            let level: Float = middle.y
            let area: Float = plane.planeExtent.width * plane.planeExtent.height
            // Plus haut, c'est une table ; plus bas, un reflet dans un sol brillant.
            guard level < eye - 0.6, level > eye - 2.3, area > 0.04 else { continue }
            switch plane.classification {
            case .table, .seat, .ceiling, .wall, .window, .door: continue
            case .floor: if area > (floor?.area ?? 0) { floor = (level, area) }
            default: if level < (lowest?.level ?? .infinity) { lowest = (level, area) }
            }
        }
        if let floor { return (floor.level, true) }
        return lowest.map { ($0.level, $0.area > 0.8) }
    }

    /// Sonde douze points de l'image, trois à la fois, et garde le groupe de hauteurs concordantes le plus bas.
    private func guessLevel(eye: Float) -> Float? {
        for _ in 0..<3 {
            let column = CGFloat(probe % 3), row = CGFloat(probe / 3)
            probe = (probe + 1) % 12
            let spot = CGPoint(x: scene.bounds.width * (0.2 + 0.3 * column),
                               y: scene.bounds.height * (0.35 + 0.18 * row))
            guard let query = scene.raycastQuery(from: spot, allowing: .estimatedPlane, alignment: .horizontal),
                  let hit = scene.session.raycast(query).first else { continue }
            let level: Float = hit.worldTransform.columns.3.y
            if level < eye - 0.9 && level > eye - 2.3 { guesses.append(level) }
        }
        if guesses.count > 48 { guesses.removeFirst(guesses.count - 48) }
        let sorted = guesses.sorted()
        guard sorted.count >= 8 else { return nil }
        for i in 0...(sorted.count - 8) where sorted[i + 7] - sorted[i] < 0.04 {
            return median(Array(sorted[i..<(i + 8)]))
        }
        return nil
    }

    /// Change le niveau du sol. Les angles déjà placés glissent le long de leur visée.
    private func setFloor(_ level: Float, _ source: FloorSource) {
        let old = floorLevel
        floorLevel = level
        floorSource = source
        if old == nil { UISelectionFeedbackGenerator().selectionChanged() }
        guard let old, !corners.isEmpty, abs(level - old) > 0.004 else { return }
        for i in corners.indices {
            let eye: simd_float3 = eyes[i]
            let k: Float = (level - eye.y) / (corners[i].y - eye.y)
            var moved: simd_float3 = eye + (corners[i] - eye) * k
            moved.y = level
            corners[i] = moved
        }
        nodes.joined().forEach { $0.removeFromParentNode() }
        nodes = corners.indices.map { marks(at: $0) }
        nodes.joined().forEach(scene.scene.rootNode.addChildNode)
    }

    // MARK: Sol trop uni

    /// Proposé quand la recherche dure : le sol n'a aucun repère visible.
    private var offersGround: Bool {
        floorLevel == nil && hold == nil && grounding == nil && Date().timeIntervalSince(searchStart) > 5
    }

    private func startGrounding() {
        guard trouble == nil, let ray else {
            return warn("Filme d'abord une porte ou un meuble, le temps que l'iPhone se repère.")
        }
        notice = nil
        grounding = Grounding(height: ray.origin.y)
        refresh()
    }

    private func stopGrounding(_ text: String?) {
        grounding = nil
        ring.progress = 0
        searchStart = Date()
        if let text { warn(text) }
        refresh()
    }

    /// L'iPhone est debout par terre et immobile : le sol est juste sous lui.
    private func settle() {
        guard var now = grounding, let camera = scene.session.currentFrame?.camera else { return }
        if floorLevel != nil { return stopGrounding(nil) } // trouvé entre-temps à l'image
        let y: Float = camera.transform.columns.3.y
        // L'axe x de la caméra pointe vers le bas quand l'iPhone est tenu debout.
        let upright = camera.transform.columns.0.y < -0.94
        let low = y < now.height - 0.5
        let still = now.last.map { abs(y - $0) < 0.004 } ?? false
        now.last = y
        now.still = upright && low && still && tracked ? now.still + 0.06 : 0
        grounding = now
        ring.progress = CGFloat(min(1, now.still / 0.8))
        if now.still >= 0.8 {
            grounding = nil
            setFloor(y - lensHeight, .stand)
            ring.success()
            UINotificationFeedbackGenerator().notificationOccurred(.success)
            notice = ("Sol calé. Relève l'iPhone et vise un angle.", Date().addingTimeInterval(4))
            return refresh()
        }
        if Date().timeIntervalSince(now.start) > 30 {
            return stopGrounding("Calage arrêté. Recommence en gardant l'iPhone bien debout.")
        }
        info.text = low && !upright ? "Redresse l'iPhone : debout, bien vertical."
            : low ? "Ne bouge plus." : "Pose l'iPhone debout par terre, le bas contre le sol. Descends doucement."
    }

    /// Hauteur visée à l'aplomb du dernier angle.
    private func aimedHeight() -> Float? {
        guard let ray, let foot else { return nil }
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
        case .limited(.insufficientFeatures): return "Trop uni ici. Garde une plinthe, une porte ou un meuble dans l'image."
        default: return "Filme la pièce en faisant un pas de côté."
        }
    }

    /// Suivi exploitable. Une zone unie est acceptée trois secondes : l'iPhone tient alors avec ses capteurs.
    private var tracked: Bool {
        guard let state = scene.session.currentFrame?.camera.trackingState else { return false }
        switch state {
        case .normal: return true
        case .limited(.insufficientFeatures): return Date().timeIntervalSince(lastNormal) < 3
        default: return false
        }
    }

    /// Problème qui empêche vraiment de viser.
    private var blocker: String? { tracked ? nil : trouble }

    private func tick() {
        loupe.show(scene.session.currentFrame, orientation: view.window?.windowScene?.interfaceOrientation ?? .portrait)
        updateFloor()
        updateAim()
        showFirst()
        showArea()
        if hold != nil { collect() } else if grounding != nil { settle() } else { refresh() }
        let point = closed ? nil : aimed
        pole.isHidden = point == nil
        ring.onFirst = onFirst
        ring.ready = closed ? aimedHeight() != nil : point != nil
        preview?.removeFromParentNode()
        preview = nil
        guard let point else { return }
        pole.simdPosition = point + simd_float3(0, 1.2, 0)
        if let last = corners.last, simd_distance(last, point) > 0.05 {
            let node = line(last, point)
            node.opacity = 0.55
            node.geometry?.firstMaterial?.diffuse.contents = tint
            scene.scene.rootNode.addChildNode(node)
            preview = node
        }
    }

    /// La jauge avance tant que l'iPhone reste stable, recule s'il bouge et attend si la visée se perd.
    /// Quand elle est pleine, la position médiane est gardée.
    private func collect() {
        guard var now = hold else { return }
        let date = Date()
        let step: TimeInterval = min(0.15, date.timeIntervalSince(now.last))
        now.last = date
        var value: simd_float3?
        if tracked {
            if closed { value = aimedHeight().map { simd_float3(0, $0, 0) } } else { value = aimed }
        }
        var text = "Ne bouge plus."
        if let value {
            now.lost = 0
            if now.points.isEmpty || simd_distance(value, middle(now.points)) < tolerance(for: value) {
                now.points.append(value)
                now.steady += step
            } else {
                text = "Garde la croix sur l'angle."
                now.steady = max(0, now.steady - step * 1.5)
                now.points.removeFirst()
                if now.steady == 0 { now.points = [value] } // nouvelle visée : on repart d'ici
            }
        } else {
            now.lost += step
            text = blocker ?? missing
            if now.lost > 4 { return stopHold(text) }
        }
        hold = now
        if now.steady >= holdTime, now.points.count >= 8 {
            let result = middle(now.points)
            stopHold(nil)
            if closed { export(result.y) } else if onFirst { loop() } else { place(result) }
            return
        }
        if date.timeIntervalSince(now.start) > 12 {
            return stopHold("L'iPhone bouge trop. Approche-toi, cale tes coudes et recommence.")
        }
        ring.progress = CGFloat(min(1, now.steady / holdTime))
        let left = String(format: "%.1f s", locale: Locale(identifier: "fr_FR"), max(0.1, holdTime - now.steady))
        info.text = text + "\nEncore " + left
    }

    private func middle(_ list: [simd_float3]) -> simd_float3 {
        simd_float3(median(list.map(\.x)), median(list.map(\.y)), median(list.map(\.z)))
    }

    /// Écart accepté pour un tremblement d'environ 0,7° : il grandit avec la distance et une visée rasante.
    private func tolerance(for value: simd_float3) -> Float {
        guard let ray, let target = closed ? foot : value else { return 0.03 }
        let distance: Float = simd_distance(ray.origin, target)
        let slope: Float = closed ? 0.6 : max(0.25, -ray.direction.y)
        return min(0.1, max(0.025, 0.012 * distance / slope))
    }

    /// Consigne quand la visée ne donne aucun point.
    private var missing: String {
        closed ? "Hauteur introuvable. Vise le haut du mur, juste au-dessus de l'angle."
            : "Sol introuvable. Filme une plinthe ou un pied de meuble en faisant un pas de côté."
    }

    private func median(_ values: [Float]) -> Float { values.sorted()[values.count / 2] }

    private var notice: (text: String, until: Date)?

    private func stopHold(_ text: String?) {
        hold = nil
        ring.progress = 0
        updateTitle()
        if let text { warn(text) }
        refresh()
    }

    private var shownTitle = ""

    private func updateTitle() {
        let title = hold != nil || grounding != nil ? "Arrêter" : closed ? "Valider la hauteur"
            : offersGround ? "Caler sur le sol" : onFirst ? "Boucler la pièce" : "Ajouter l'angle"
        let end = closed ? "2,50 m" : "Fermer"
        if done.configuration?.title != end { done.configuration?.title = end }
        guard title != shownTitle else { return }
        shownTitle = title
        let symbol = title == "Arrêter" ? "stop.fill" : closed ? "checkmark" : offersGround ? "arrow.down.to.line" : onFirst ? "checkmark" : "plus"
        UIView.transition(with: add, duration: 0.18, options: [.transitionCrossDissolve, .allowUserInteraction]) {
            self.add.configuration?.title = title
            self.add.configuration?.image = UIImage(systemName: symbol)
        }
    }

    /// Les boutons n'apparaissent que lorsqu'ils servent ; « Ajouter l'angle » prend la place libre.
    private func showControls() {
        let noUndo = corners.isEmpty, noDone = corners.count < 3
        let glass: CGFloat = floorLevel == nil || grounding != nil ? 0 : 1
        guard undo.isHidden != noUndo || done.isHidden != noDone || loupe.alpha != glass else { return }
        UIView.animate(withDuration: UIAccessibility.isReduceMotionEnabled ? 0 : 0.35, delay: 0,
                       usingSpringWithDamping: 0.8, initialSpringVelocity: 0,
                       options: [.allowUserInteraction, .beginFromCurrentState]) {
            if self.undo.isHidden != noUndo { self.undo.isHidden = noUndo }
            if self.done.isHidden != noDone { self.done.isHidden = noDone }
            self.loupe.alpha = glass
            self.view.layoutIfNeeded()
        }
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
        4. Touche Ajouter l'angle et garde la croix en place jusqu'à ce que le cercle soit plein. Si tu bouges, il recule un peu puis repart.
        5. Suis les murs dans l'ordre, puis reviens au premier angle, en vert : la visée s'y accroche. Touche Boucler la pièce. Fermer fait la même chose sans y revenir.

        Sol blanc ou très uni : garde une plinthe, une porte ou un meuble dans l'image. Si le sol reste introuvable, touche Caler sur le sol et pose l'iPhone debout par terre une seconde.

        Avec une plinthe, vise son pied, toujours de la même façon. Si un meuble cache l'angle, aligne la ligne jaune sur l'arête visible au-dessus du meuble.
        """
        let alert = UIAlertController(title: "Bien viser", message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Compris", style: .default))
        present(alert, animated: true)
    }

    private func refresh() {
        updateTitle()
        showControls()
        if let notice, notice.until > Date() { info.text = notice.text; return }
        if grounding != nil { return }
        if let blocker {
            info.text = blocker
            return
        }
        if closed {
            let height = aimedHeight()
            info.text = (looped ? "Pièce bouclée. Vise le plafond, juste au-dessus de cet angle."
                : "Vise le plafond, juste au-dessus du dernier angle.")
                + (height.map { "\nHauteur : " + metres($0) } ?? "")
            return
        }
        let point = aimed
        if onFirst {
            info.text = "Premier angle retrouvé. Touche Boucler la pièce."
        } else if let snapped, snapped > 0 {
            info.text = already
        } else if let last = corners.last {
            info.text = (canLoop ? "Vise l'angle suivant, ou reviens au point vert pour boucler."
                : "Vise l'angle suivant, au ras du sol, en suivant les murs.")
                + (point.map { "\nMur : " + metres(simd_distance($0, last)) + corner(to: $0) } ?? "")
        } else {
            info.text = floorLevel != nil ? "Vise un angle de la pièce, au ras du sol."
                : offersGround ? "Le sol est trop uni. Touche Caler sur le sol, puis pose l'iPhone debout par terre."
                : "Recherche du sol. Filme une plinthe ou un pied de meuble en faisant un pas de côté."
        }
        if let point, let ray, simd_distance(point, ray.origin) > 4 {
            info.text = (info.text ?? "") + "\nApproche-toi pour être précis."
        }
    }

    // MARK: Actions

    @objc private func close() { dismiss(animated: true) }

    @objc private func addPoint() {
        if hold != nil { return stopHold(nil) }
        if grounding != nil { return stopGrounding(nil) }
        if offersGround { return startGrounding() }
        if !closed, let snapped, snapped > 0 {
            warn(already)
            return refresh()
        }
        notice = nil
        hold = Hold()
        updateTitle()
        info.text = "Ne bouge plus."
    }

    private func place(_ point: simd_float3) {
        if let last = corners.last, simd_distance(last, point) < 0.1 {
            warn("Trop près de l'angle précédent : il faut au moins 10 cm.")
            return refresh()
        }
        if corners.contains(where: { simd_distance($0, point) < 0.08 }) {
            warn(already)
            return refresh()
        }
        corners.append(point)
        eyes.append(ray?.origin ?? point + simd_float3(0, 1.4, 0))
        let added = marks(at: corners.count - 1)
        added.forEach(scene.scene.rootNode.addChildNode)
        nodes.append(added)
        ring.success()
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        refresh()
    }

    @objc private func removeLast() {
        if closed {
            closed = false
            looped = false
            nodes.removeLast().forEach { $0.removeFromParentNode() }
        } else if !corners.isEmpty {
            corners.removeLast()
            eyes.removeLast()
            nodes.removeLast().forEach { $0.removeFromParentNode() }
        }
        stopHold(nil)
    }

    /// Le premier angle est revisé : la pièce est fermée.
    private func loop() {
        finish()
        looped = true
        ring.success()
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        refresh()
    }

    @objc private func finish() {
        if closed { return export(2.5) }
        guard corners.count >= 3, let first = corners.first, let last = corners.last else { return }
        closed = true
        let node = line(last, first)
        scene.scene.rootNode.addChildNode(node)
        nodes.append([node])
        stopHold(nil)
    }

    /// Repère d'un angle et mur qui le relie au précédent.
    private func marks(at i: Int) -> [SCNNode] {
        i > 0 ? [ball(corners[i]), line(corners[i - 1], corners[i])] : [ball(corners[i])]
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

/// Consigne sur fond blanc, avec des marges.
final class BubbleLabel: UILabel {
    private let inset = UIEdgeInsets(top: 12, left: 16, bottom: 12, right: 16)

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor.white.withAlphaComponent(0.94)
        textColor = .ink
        layer.cornerRadius = 20
        clipsToBounds = true
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

    override func drawText(in rect: CGRect) { super.drawText(in: rect.inset(by: inset)) }

    override func textRect(forBounds bounds: CGRect, limitedToNumberOfLines numberOfLines: Int) -> CGRect {
        let rect = super.textRect(forBounds: bounds.inset(by: inset), limitedToNumberOfLines: numberOfLines)
        return CGRect(x: rect.minX - inset.left, y: rect.minY - inset.top,
                      width: rect.width + inset.left + inset.right, height: rect.height + inset.top + inset.bottom)
    }
}

/// Jauge ronde autour de la croix : elle se remplit pendant que l'iPhone reste stable.
final class RingView: UIView {
    private let track = CAShapeLayer()
    private let fill = CAShapeLayer()

    var progress: CGFloat = 0 {
        didSet {
            CATransaction.begin()
            CATransaction.setAnimationDuration(0.08)
            fill.strokeEnd = progress
            CATransaction.commit()
        }
    }

    /// Cercle blanc quand un angle peut être ajouté, discret sinon.
    var ready = false {
        didSet {
            guard ready != oldValue else { return }
            paintTrack()
        }
    }

    /// Cercle vert quand la visée est accrochée au premier angle.
    var onFirst = false {
        didSet { if onFirst != oldValue { paintTrack() } }
    }

    private func paintTrack() {
        track.strokeColor = (onFirst ? UIColor.systemGreen : UIColor.white.withAlphaComponent(ready ? 0.9 : 0.3)).cgColor
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        for item in [track, fill] {
            item.fillColor = UIColor.clear.cgColor
            item.lineCap = .round
            layer.addSublayer(item)
        }
        track.lineWidth = 4
        track.strokeColor = UIColor.white.withAlphaComponent(0.3).cgColor
        fill.lineWidth = 9
        fill.strokeColor = UIColor.accent.cgColor
        fill.strokeEnd = 0
        layer.shadowColor = UIColor.black.cgColor
        layer.shadowOpacity = 0.35
        layer.shadowRadius = 3
        layer.shadowOffset = .zero
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) non utilisé") }

    override func layoutSubviews() {
        super.layoutSubviews()
        let path = UIBezierPath(arcCenter: CGPoint(x: bounds.midX, y: bounds.midY), radius: bounds.width / 2 - 6,
                                startAngle: -.pi / 2, endAngle: .pi * 1.5, clockwise: true).cgPath
        track.path = path
        fill.path = path
    }

    /// Éclair vert quand l'angle est enregistré.
    func success() {
        fill.strokeColor = UIColor.systemGreen.cgColor
        progress = 1
        if !UIAccessibility.isReduceMotionEnabled {
            let pulse = CAKeyframeAnimation(keyPath: "transform.scale")
            pulse.values = [1, 1.2, 1]
            pulse.keyTimes = [0, 0.35, 1]
            pulse.duration = 0.45
            pulse.timingFunctions = [CAMediaTimingFunction(name: .easeOut), CAMediaTimingFunction(name: .easeInEaseOut)]
            layer.add(pulse, forKey: "pulse")
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
            self?.progress = 0
            self?.fill.strokeColor = UIColor.accent.cgColor
        }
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
