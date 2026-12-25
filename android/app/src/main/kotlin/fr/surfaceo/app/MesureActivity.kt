package fr.surfaceo.app

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.os.Bundle
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import com.google.ar.core.ArCoreApk
import com.google.ar.core.Config
import com.google.ar.core.Frame
import com.google.ar.core.Plane
import com.google.ar.core.Point
import com.google.ar.core.Session
import com.google.ar.core.TrackingFailureReason
import com.google.ar.core.TrackingState
import com.google.ar.core.exceptions.CameraNotAvailableException
import com.google.ar.core.exceptions.UnavailableDeviceNotCompatibleException
import com.google.ar.core.exceptions.UnavailableUserDeclinedInstallationException
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

/** Écran de relevé : la caméra, la visée et les boutons. Les calculs sont dans [Releve]. */
class MesureActivity : Activity(), GLSurfaceView.Renderer {
    private lateinit var gl: GLSurfaceView
    private lateinit var viseur: ViseurView
    private lateinit var info: TextView
    private lateinit var retirer: Button
    private lateinit var ajouter: Button
    private lateinit var fermer: Button
    private lateinit var releve: Releve
    private val rendu = Rendu()
    @Volatile private var session: Session? = null
    private var installationDemandee = false
    private var fini = false
    // Fil d'affichage de la caméra
    private var largeur = 0
    private var hauteur = 0
    private var sonde = 0
    private var dernierEnvoi = 0L
    @Volatile private var zoneLoupe: FloatArray? = null

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        releve = Releve(hauteurObjectif())
        gl = GLSurfaceView(this).apply {
            preserveEGLContextOnPause = true
            setEGLContextClientVersion(2)
            setEGLConfigChooser(8, 8, 8, 8, 16, 0)
            setRenderer(this@MesureActivity)
            renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
        viseur = ViseurView(this)
        info = TextView(this).apply {
            background = fond(0xF0FFFFFF.toInt(), 20)
            setTextColor(ENCRE)
            textSize = 17f
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(12), dp(16), dp(12))
        }
        val annuler = bouton("Annuler", false) { finish() }
        val aide = bouton("Aide", false) { montreAide() }
        retirer = bouton("Retirer", false) { gl.queueEvent { releve.retire() } }
        ajouter = bouton("Ajouter l’angle", true) { gl.queueEvent { releve.appui() } }
        fermer = bouton("Fermer", false) { gl.queueEvent { releve.termine() } }
        retirer.visibility = View.GONE
        fermer.visibility = View.GONE

        val haut = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(LinearLayout(context).apply {
                addView(annuler, LinearLayout.LayoutParams(-2, dp(48)))
                addView(View(context), LinearLayout.LayoutParams(0, 1, 1f))
                addView(aide, LinearLayout.LayoutParams(-2, dp(48)))
            })
            addView(info, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
        }
        val bas = LinearLayout(this).apply {
            addView(retirer, LinearLayout.LayoutParams(-2, dp(60)).apply { marginEnd = dp(8) })
            addView(ajouter, LinearLayout.LayoutParams(0, dp(60), 1f))
            addView(fermer, LinearLayout.LayoutParams(-2, dp(60)).apply { marginStart = dp(8) })
        }
        val commandes = FrameLayout(this).apply {
            addView(haut, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
            addView(bas, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM))
        }
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(gl); addView(viseur); addView(commandes)
        })
        commandes.setOnApplyWindowInsetsListener { v, i ->
            val b = marges(i)
            v.setPadding(b[0] + dp(16), b[1] + dp(8), b[2] + dp(16), b[3] + dp(12))
            val r = dp(64).toFloat()
            v.post { zoneLoupe = floatArrayOf(viseur.width - b[2] - dp(16) - r, viseur.height - b[3] - dp(86) - r, r) }
            i
        }
    }

    /** Distance entre l'objectif arrière et le bas du téléphone, estimée d'après la taille de l'écran. */
    private fun hauteurObjectif(): Float {
        val m = android.util.DisplayMetrics()
        @Suppress("DEPRECATION") windowManager.defaultDisplay.getRealMetrics(m)
        val ecran = maxOf(m.heightPixels, m.widthPixels) / m.ydpi * 0.0254f
        return if (ecran in 0.11f..0.18f) ecran - 0.02f else 0.13f
    }

    private fun fond(couleur: Int, rayon: Int) = GradientDrawable().apply { setColor(couleur); cornerRadius = dp(rayon).toFloat() }

    private fun bouton(texte: String, principal: Boolean, action: () -> Unit) = Button(this).apply {
        text = texte
        isAllCaps = false
        textSize = 16f
        stateListAnimator = null
        background = fond(if (principal) Color.WHITE else 0xD00F2E23.toInt(), 30)
        setTextColor(if (principal) ENCRE else Color.WHITE)
        setPadding(dp(18), 0, dp(18), 0)
        minWidth = 0
        minimumWidth = 0
        setOnClickListener { action() }
    }

    override fun onResume() {
        super.onResume()
        if (session == null) {
            try {
                if (ArCoreApk.getInstance().requestInstall(this, !installationDemandee) == ArCoreApk.InstallStatus.INSTALL_REQUESTED) {
                    installationDemandee = true
                    return
                }
                session = Session(this).also { s ->
                    s.configure(Config(s).apply {
                        planeFindingMode = Config.PlaneFindingMode.HORIZONTAL
                        lightEstimationMode = Config.LightEstimationMode.DISABLED
                        updateMode = Config.UpdateMode.LATEST_CAMERA_IMAGE
                        focusMode = Config.FocusMode.AUTO
                    })
                }
            } catch (e: UnavailableDeviceNotCompatibleException) {
                return echoue("Ce téléphone n’est pas compatible avec la mesure à la caméra. Saisis les cotes à la main.")
            } catch (e: UnavailableUserDeclinedInstallationException) {
                return echoue("La mesure a besoin des Services Google Play pour la RA. Tu peux aussi saisir les cotes à la main.")
            } catch (e: Exception) {
                return echoue("Mesure à la caméra impossible : ${e.localizedMessage ?: e.javaClass.simpleName}")
            }
        }
        try { session?.resume() } catch (e: CameraNotAvailableException) {
            session?.close()
            session = null
            return echoue("La caméra est utilisée par une autre application.")
        }
        gl.onResume()
    }

    override fun onPause() {
        super.onPause()
        gl.onPause()
        session?.pause()
    }

    override fun onDestroy() {
        session?.close()
        session = null
        super.onDestroy()
    }

    private fun echoue(texte: String) = rend(Intent().putExtra(ERREUR, texte), RESULT_CANCELED)

    private fun rend(donnees: Intent, code: Int) {
        if (fini) return
        fini = true
        setResult(code, donnees)
        finish()
    }

    // Affichage, sur le fil de la caméra

    override fun onSurfaceCreated(g: GL10?, c: EGLConfig?) {
        GLES20.glClearColor(0f, 0f, 0f, 1f)
        rendu.prepare()
    }

    override fun onSurfaceChanged(g: GL10?, l: Int, h: Int) {
        GLES20.glViewport(0, 0, l, h)
        largeur = l
        hauteur = h
    }

    override fun onDrawFrame(g: GL10?) {
        val s = session ?: return
        if (largeur == 0) return
        val frame = try {
            s.setCameraTextureName(rendu.texture)
            @Suppress("DEPRECATION") s.setDisplayGeometry(windowManager.defaultDisplay.rotation, largeur, hauteur)
            s.update()
        } catch (e: Exception) {
            return // caméra en pause : l'image suivante reprendra
        }
        val loupe = zoneLoupe?.takeIf { releve.solTrouve }
        rendu.dessine(frame, largeur, hauteur, loupe)
        if (frame.timestamp == 0L) return
        val projection = FloatArray(16)
        frame.camera.getProjectionMatrix(projection, 0, 0.05f, 50f)
        releve.avance(vue(s, frame, projection))
        envoie(frame, projection, loupe)
    }

    private fun vue(s: Session, frame: Frame, projection: FloatArray): Vue {
        val temps = frame.timestamp / 1e9
        val camera = frame.camera
        val pose = camera.displayOrientedPose
        val oeil = V(pose.tx(), pose.ty(), pose.tz())
        // Direction exacte du centre de l'écran, même si l'objectif n'est pas parfaitement centré.
        val d = pose.rotateVector(floatArrayOf(projection[8] / projection[0], projection[9] / projection[5], -1f))
        val dir = V(d[0], d[1], d[2]).unite()
        if (camera.trackingState != TrackingState.TRACKING) {
            val p = when (camera.trackingFailureReason) {
                TrackingFailureReason.EXCESSIVE_MOTION -> "Bouge plus lentement."
                TrackingFailureReason.INSUFFICIENT_LIGHT -> "Il fait trop sombre. Allume la lumière."
                TrackingFailureReason.INSUFFICIENT_FEATURES -> "Trop uni ici. Garde une plinthe, une porte ou un meuble dans l’image."
                TrackingFailureReason.CAMERA_UNAVAILABLE -> "La caméra est utilisée par une autre application."
                else -> "Filme la pièce en faisant un pas de côté."
            }
            return Vue(temps, false, p, oeil, dir)
        }
        val plans = s.getAllTrackables(Plane::class.java)
            .filter { it.trackingState == TrackingState.TRACKING && it.subsumedBy == null && it.type == Plane.Type.HORIZONTAL_UPWARD_FACING }
            .map { PlanVu(it.centerPose.ty(), it.extentX * it.extentZ) }
        return Vue(temps, true, null, oeil, dir, pose.yAxis[1] > 0.94f, plans, if (releve.solTrouve) emptyList() else sondes(frame))
    }

    /** Douze points de l'image, trois à la fois : une plinthe au bord suffit à trouver le sol. */
    private fun sondes(frame: Frame): List<Float> = List(3) {
        val x = largeur * (0.2f + 0.3f * (sonde % 3))
        val y = hauteur * (0.35f + 0.18f * (sonde / 3))
        sonde = (sonde + 1) % 12
        frame.hitTest(x, y).firstOrNull { h ->
            val t = h.trackable
            h.hitPose.yAxis[1] > 0.95f && (t is Plane || t is Point && t.orientationMode == Point.OrientationMode.ESTIMATED_SURFACE_NORMAL)
        }?.hitPose?.ty()
    }.filterNotNull()

    private fun envoie(frame: Frame, projection: FloatArray, loupe: FloatArray?) {
        val signal = releve.prendSignal()
        val resultat = releve.resultat
        val maintenant = System.currentTimeMillis()
        if (signal == null && resultat == null && maintenant - dernierEnvoi < 40) return
        dernierEnvoi = maintenant
        val vue = FloatArray(16)
        val vp = FloatArray(16)
        frame.camera.getViewMatrix(vue, 0)
        Matrix.multiplyMM(vp, 0, projection, 0, vue, 0)
        val coins = releve.coins.toList()
        val traits = ArrayList<Trait>()
        for (i in 1 until coins.size) trait(vp, coins[i - 1], coins[i], false)?.let(traits::add)
        if (releve.ferme) trait(vp, coins.last(), coins.first(), false)?.let(traits::add)
        releve.visee?.let { p ->
            trait(vp, p, p + V(0f, 2.4f, 0f), false)?.let(traits::add)
            coins.lastOrNull()?.let { d -> trait(vp, d, p, true)?.let(traits::add) }
        }
        val points = coins.mapNotNull { ecran(vp, it) }
        val premier = if (releve.peutBoucler) ecran(vp, coins.first()) else null
        val surPremier = releve.surPremier
        val solVu = contourVu(vp, releve.zone)
        val toutVert = releve.toutVert
        val texte = releve.texte
        val titre = releve.titre
        val progres = releve.progres
        val pret = releve.pret
        val ferme = releve.ferme
        runOnUiThread {
            if (fini || isDestroyed) return@runOnUiThread
            viseur.traits = traits
            viseur.points = points
            viseur.progres = progres
            viseur.pret = pret
            viseur.premier = premier
            viseur.surPremier = surPremier
            viseur.zone = solVu
            viseur.toutVert = toutVert
            viseur.loupe = loupe
            viseur.invalidate()
            if (info.text.toString() != texte) info.text = texte
            if (ajouter.text.toString() != titre) ajouter.text = titre
            fermer.text = if (ferme) "2,50 m" else "Fermer"
            retirer.visibility = if (coins.isEmpty()) View.GONE else View.VISIBLE
            fermer.visibility = if (coins.size < 3) View.GONE else View.VISIBLE
            when (signal) {
                Signal.SUCCES -> { viseur.succes(); gl.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS) }
                Signal.ALERTE, Signal.TIC -> gl.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                null -> Unit
            }
            if (resultat != null) rend(Intent().putExtra(RELEVE, resultat), RESULT_OK)
        }
    }

    private fun projette(vp: FloatArray, p: V) = FloatArray(4).also { Matrix.multiplyMV(it, 0, vp, 0, floatArrayOf(p.x, p.y, p.z, 1f), 0) }

    private fun pixels(c: FloatArray) = floatArrayOf((c[0] / c[3] + 1) / 2 * largeur, (1 - c[1] / c[3]) / 2 * hauteur)

    private fun ecran(vp: FloatArray, p: V) = projette(vp, p).takeIf { it[3] > 0.05f }?.let(::pixels)

    /** Projette le contour du sol, en coupant ce qui passe derrière le téléphone. */
    private fun contourVu(vp: FloatArray, contour: List<V>): FloatArray {
        val min = 0.05f
        val sommets = contour.map { projette(vp, it) }
        val r = ArrayList<Float>()
        fun garde(c: FloatArray) = pixels(c).forEach { r.add(it) }
        for (i in sommets.indices) {
            val a = sommets[i]
            val b = sommets[(i + 1) % sommets.size]
            if (a[3] >= min) garde(a)
            if ((a[3] >= min) != (b[3] >= min)) {
                val k = (min - a[3]) / (b[3] - a[3])
                garde(FloatArray(4) { a[it] + (b[it] - a[it]) * k })
            }
        }
        return r.toFloatArray()
    }

    /** Projette un segment en coupant la partie qui passe derrière le téléphone. */
    private fun trait(vp: FloatArray, a: V, b: V, leger: Boolean): Trait? {
        var p = projette(vp, a)
        var q = projette(vp, b)
        val min = 0.05f
        if (p[3] < min && q[3] < min) return null
        fun coupe(dehors: FloatArray, dedans: FloatArray): FloatArray {
            val k = (min - dehors[3]) / (dedans[3] - dehors[3])
            return FloatArray(4) { dehors[it] + (dedans[it] - dehors[it]) * k }
        }
        if (p[3] < min) p = coupe(p, q) else if (q[3] < min) q = coupe(q, p)
        val u = pixels(p)
        val v = pixels(q)
        return Trait(u[0], u[1], v[0], v[1], leger)
    }

    private fun montreAide() {
        AlertDialog.Builder(this).setTitle("Bien viser").setPositiveButton("Compris", null).setMessage(
            "1. Approche-toi à 1 ou 2 mètres de l’angle.\n" +
                "2. Mets la croix là où les deux murs touchent le sol. Sers-toi de la loupe.\n" +
                "3. La ligne jaune verticale doit suivre l’arête du mur.\n" +
                "4. Touche Ajouter l’angle et garde la croix en place jusqu’à ce que le cercle soit plein.\n" +
                "5. Suis les murs dans l’ordre, puis reviens au premier, en vert : la visée s’y accroche. Touche Boucler la pièce. Fermer fait la même chose sans y revenir.\n\n" +
                "Sol blanc ou très uni : garde une plinthe, une porte ou un meuble dans l’image. Si le sol reste introuvable, " +
                "touche Caler sur le sol et pose le téléphone debout par terre une seconde."
        ).show()
    }

    companion object {
        const val RELEVE = "releve"
        const val ERREUR = "erreur"
        private const val ENCRE = 0xFF14231D.toInt()

        /** Marges des barres du système : gauche, haut, droite, bas. */
        fun marges(i: WindowInsets, clavier: Boolean = false): IntArray {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                val t = WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or (if (clavier) WindowInsets.Type.ime() else 0)
                val b = i.getInsets(t)
                return intArrayOf(b.left, b.top, b.right, b.bottom)
            }
            @Suppress("DEPRECATION")
            return intArrayOf(i.systemWindowInsetLeft, i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom)
        }
    }
}
