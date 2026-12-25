package fr.surfaceo.app

import java.util.Locale
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Point ou direction dans la pièce, en mètres. L'axe y monte. */
data class V(val x: Float, val y: Float, val z: Float) {
    operator fun plus(o: V) = V(x + o.x, y + o.y, z + o.z)
    operator fun minus(o: V) = V(x - o.x, y - o.y, z - o.z)
    operator fun times(k: Float) = V(x * k, y * k, z * k)
    fun dot(o: V) = x * o.x + y * o.y + z * o.z
    fun longueur() = sqrt(dot(this))
    fun unite(): V { val l = longueur(); return if (l > 0) this * (1 / l) else this }
}

/** Plan horizontal vu par ARCore : hauteur et surface. */
data class PlanVu(val y: Float, val aire: Float)

/** Ce que voit le téléphone à un instant donné. */
class Vue(
    val temps: Double,
    val suivi: Boolean,
    val probleme: String?,
    val oeil: V,
    val dir: V,
    val debout: Boolean = false,
    val plans: List<PlanVu> = emptyList(),
    val sondes: List<Float> = emptyList()
)

enum class Signal { TIC, SUCCES, ALERTE }

/**
 * Relevé d'une pièce angle par angle, comme sur iPhone : on vise chaque angle au sol, puis le plafond.
 * Aucun code Android ici, pour pouvoir tester les calculs.
 */
class Releve(private val hauteurObjectif: Float) {
    private enum class Origine { INCONNUE, SUPPOSEE, POSEE, PLAN }

    private class Tenue(val debut: Double) {
        val points = ArrayList<V>()
        var stable = 0.0
        var perdu = 0.0
    }

    private class Calage(val hauteur: Float, val debut: Double) {
        var immobile = 0.0
        var dernier: Float? = null
    }

    private val angles = ArrayList<V>()
    private val yeux = ArrayList<V>()
    private val hauteurs = ArrayList<Float>()
    private var niveau: Float? = null
    private var origine = Origine.INCONNUE
    private var tenue: Tenue? = null
    private var calage: Calage? = null
    private var avis: Pair<String, Double>? = null
    private var vue = Vue(0.0, false, null, V(0f, 0f, 0f), V(0f, 0f, -1f))
    private var recherche = -1.0
    /** Angle déjà placé sur lequel la visée est aimantée, ou -1. */
    private var colle = -1
    private var bouclee = false

    var ferme = false; private set
    var texte = "Démarrage de la caméra."; private set
    var progres = 0f; private set
    /** Point visé au sol, aimanté sur un angle déjà placé quand il est tout près. */
    var visee: V? = null; private set
    var signal: Signal? = null; private set
    /** Relevé terminé, au format attendu par la page. */
    var resultat: String? = null; private set

    val coins: List<V> get() = angles
    val solTrouve get() = niveau != null
    val occupe get() = tenue != null || calage != null
    /** Assez d'angles pour revenir au premier. */
    val peutBoucler get() = !ferme && angles.size >= 3
    val surPremier get() = peutBoucler && colle == 0
    /** La pièce est bouclée, ou sur le point de l'être : tout s'affiche en vert. */
    val toutVert get() = ferme || surPremier
    /** Contour du sol à remplir, avec le point visé tant que la pièce est ouverte. */
    val zone: List<V>
        get() {
            val p = visee
            val l = if (ferme || p == null || colle >= 0) angles.toList() else angles + p
            return if (l.size >= 3) l else emptyList()
        }
    /** Angle sous le plafond visé : là où se trouve l'utilisateur. */
    private val pied get() = if (bouclee) angles.firstOrNull() else angles.lastOrNull()
    val pret get() = if (ferme) hauteurVisee() != null else visee != null
    private val proposeCalage
        get() = niveau == null && !occupe && recherche >= 0 && vue.temps - recherche > 5
    val titre
        get() = when {
            occupe -> "Arrêter"
            ferme -> "Valider la hauteur"
            proposeCalage -> "Caler sur le sol"
            surPremier -> "Boucler la pièce"
            else -> "Ajouter l’angle"
        }

    fun prendSignal(): Signal? = signal.also { signal = null }

    /** À appeler à chaque image de la caméra. */
    fun avance(v: Vue) {
        val pas = min(0.15, max(0.0, v.temps - vue.temps))
        if (recherche < 0) recherche = v.temps
        vue = v
        chercheSol()
        visee = if (ferme || !v.suivi) null else point()?.let(::aimante)
        if (tenue != null) mesure(pas) else if (calage != null) pose(pas) else consigne()
    }

    fun appui() {
        if (tenue != null) return arrete(null)
        if (calage != null) return arreteCalage(null)
        if (proposeCalage) {
            if (!vue.suivi) return alerte("Filme d’abord une porte ou un meuble, le temps que le téléphone se repère.")
            avis = null
            calage = Calage(vue.oeil.y, vue.temps)
            return
        }
        if (!ferme && colle > 0) return alerte(DEJA)
        avis = null
        tenue = Tenue(vue.temps)
        texte = "Ne bouge plus."
    }

    fun retire() {
        if (ferme) { ferme = false; bouclee = false }
        else if (angles.isNotEmpty()) { angles.removeAt(angles.lastIndex); yeux.removeAt(yeux.lastIndex) }
        arrete(null)
    }

    /** « Fermer », puis « 2,50 m » si on ne veut pas viser le plafond. */
    fun termine() {
        if (ferme) return exporte(2.5f)
        if (angles.size < 3) return
        ferme = true
        arrete(null)
    }

    /** Le premier angle est revisé : la pièce est fermée. */
    private fun boucle() {
        ferme = true
        bouclee = true
        visee = null
        signal = Signal.SUCCES
        consigne()
    }

    // Sol

    private fun chercheSol() {
        if (!vue.suivi || ferme || (tenue != null && niveau != null)) return
        val oeil = vue.oeil.y
        // Plus haut, c'est une table ; plus bas, un reflet dans un sol brillant.
        val bas = vue.plans.filter { it.y < oeil - 0.6f && it.y > oeil - 2.3f && it.aire > 0.04f }.minByOrNull { it.y }
        if (bas != null) {
            val sur = bas.aire > 0.8f
            val actuel = niveau
            when (origine) {
                Origine.INCONNUE -> fixe(bas.y, if (sur) Origine.PLAN else Origine.SUPPOSEE)
                Origine.SUPPOSEE -> if (sur || actuel == null || bas.y < actuel + 0.02f) fixe(bas.y, if (sur) Origine.PLAN else Origine.SUPPOSEE)
                Origine.POSEE -> if (sur && actuel != null && abs(bas.y - actuel) < 0.04f) fixe(bas.y, Origine.PLAN)
                Origine.PLAN -> if (sur && angles.isEmpty()) fixe(bas.y, Origine.PLAN)
            }
            return
        }
        if (calage != null || angles.isNotEmpty() || origine > Origine.SUPPOSEE) return
        hauteurs += vue.sondes.filter { it < oeil - 0.9f && it > oeil - 2.3f }
        while (hauteurs.size > 48) hauteurs.removeAt(0)
        val t = hauteurs.sorted()
        for (i in 0..t.size - 8) if (t[i + 7] - t[i] < 0.04f) return fixe(t[i + 4], Origine.SUPPOSEE)
    }

    /** Change le niveau du sol. Les angles déjà placés glissent le long de leur visée. */
    private fun fixe(y: Float, o: Origine) {
        val ancien = niveau
        niveau = y
        origine = o
        if (ancien == null) { signal = Signal.TIC; return }
        if (abs(y - ancien) < 0.004f) return
        for (i in angles.indices) {
            val e = yeux[i]
            val k = (y - e.y) / (angles[i].y - e.y)
            angles[i] = (e + (angles[i] - e) * k).copy(y = y)
        }
    }

    private fun point(): V? {
        val y = niveau ?: return null
        if (vue.dir.y > -0.05f) return null
        val k = (y - vue.oeil.y) / vue.dir.y
        return if (k > 0 && k < 15) vue.oeil + vue.dir * k else null
    }

    /** Le téléphone est debout par terre et immobile : le sol est juste sous lui. */
    private fun pose(pas: Double) {
        val c = calage ?: return
        if (niveau != null) return arreteCalage(null)
        val y = vue.oeil.y
        val enBas = y < c.hauteur - 0.5f
        val avant = c.dernier
        c.dernier = y
        c.immobile = if (vue.suivi && vue.debout && enBas && avant != null && abs(y - avant) < 0.004f) c.immobile + pas else 0.0
        progres = min(1.0, c.immobile / 0.8).toFloat()
        if (c.immobile >= 0.8) {
            calage = null
            progres = 0f
            fixe(y - hauteurObjectif, Origine.POSEE)
            signal = Signal.SUCCES
            avis = "Sol calé. Relève le téléphone et vise un angle." to vue.temps + 4
            return consigne()
        }
        if (vue.temps - c.debut > 30) return arreteCalage("Calage arrêté. Recommence en gardant le téléphone bien debout.")
        texte = when {
            enBas && !vue.debout -> "Redresse le téléphone : debout, bien vertical."
            enBas -> "Ne bouge plus."
            else -> "Pose le téléphone debout par terre, le bas contre le sol. Descends doucement."
        }
    }

    private fun arreteCalage(t: String?) {
        calage = null
        progres = 0f
        recherche = vue.temps
        if (t != null) alerte(t)
        consigne()
    }

    /** Attire la visée vers un angle déjà placé : largement vers le premier pour boucler, à peine vers les autres. */
    private fun aimante(p: V): V {
        val avant = colle
        colle = angles.indices.firstOrNull { i ->
            val portee = when {
                i == 0 && peutBoucler -> if (avant == 0) 0.3f else 0.2f
                i == angles.lastIndex -> 0f
                else -> 0.08f
            }
            (angles[i] - p).longueur() < portee
        } ?: -1
        if (surPremier && avant != 0 && signal == null) signal = Signal.TIC
        return if (colle >= 0) angles[colle] else p
    }

    // Mesure

    /** La jauge avance tant que la visée est stable, recule sinon, et attend si le suivi se perd. */
    private fun mesure(pas: Double) {
        val m = tenue ?: return
        val p = if (!vue.suivi) null else if (ferme) hauteurVisee()?.let { V(0f, it, 0f) } else visee
        var t = "Ne bouge plus."
        if (p != null) {
            m.perdu = 0.0
            if (m.points.isEmpty() || (p - milieu(m.points)).longueur() < tolerance(p)) {
                m.points += p
                m.stable += pas
            } else {
                t = "Garde la croix sur l’angle."
                m.stable = max(0.0, m.stable - pas * 1.5)
                m.points.removeAt(0)
                if (m.stable == 0.0) { m.points.clear(); m.points += p }
            }
        } else {
            m.perdu += pas
            t = vue.probleme ?: if (ferme) "Hauteur introuvable. Vise le haut du mur, juste au-dessus de l’angle."
                else "Sol introuvable. Filme une plinthe ou un pied de meuble en faisant un pas de côté."
            if (m.perdu > 4) return arrete(t)
        }
        if (m.stable >= 1 && m.points.size >= 8) {
            val r = milieu(m.points)
            arrete(null)
            return if (ferme) exporte(r.y) else if (surPremier) boucle() else place(r)
        }
        if (vue.temps - m.debut > 12) return arrete("Le téléphone bouge trop. Approche-toi, cale tes coudes et recommence.")
        progres = min(1.0, m.stable).toFloat()
        texte = t + "\nEncore " + String.format(Locale.FRANCE, "%.1f s", max(0.1, 1 - m.stable))
    }

    private fun milieu(l: List<V>): V {
        fun mediane(f: (V) -> Float) = l.map(f).sorted()[l.size / 2]
        return V(mediane { it.x }, mediane { it.y }, mediane { it.z })
    }

    /** Tremblement accepté d'environ 0,7° : il grandit avec la distance et une visée rasante. */
    private fun tolerance(p: V): Float {
        val d = (vue.oeil - (if (ferme) pied ?: p else p)).longueur()
        val pente = if (ferme) 0.6f else max(0.25f, -vue.dir.y)
        return min(0.1f, max(0.025f, 0.012f * d / pente))
    }

    private fun arrete(t: String?) {
        tenue = null
        progres = 0f
        if (t != null) alerte(t)
        consigne()
    }

    private fun alerte(t: String) {
        avis = t to vue.temps + 3
        signal = Signal.ALERTE
        texte = t
    }

    private fun place(p: V) {
        if (angles.isNotEmpty() && (angles.last() - p).longueur() < 0.1f) {
            return alerte("Trop près de l’angle précédent : il faut au moins 10 cm.")
        }
        if (angles.any { (it - p).longueur() < 0.08f }) return alerte(DEJA)
        angles += p
        yeux += vue.oeil
        signal = Signal.SUCCES
        consigne()
    }

    /** Hauteur visée à l'aplomb du dernier angle. */
    private fun hauteurVisee(): Float? {
        val pied = pied ?: return null
        if (!vue.suivi) return null
        val vers = V(pied.x - vue.oeil.x, 0f, pied.z - vue.oeil.z)
        val le = V(vue.dir.x, 0f, vue.dir.z).dot(vers.unite())
        if (le <= 0.1f) return null
        val h = vue.oeil.y + vue.dir.y * vers.longueur() / le - pied.y
        return if (h > 1.5f && h < 8) h else null
    }

    private fun metres(v: Float) = String.format(Locale.FRANCE, "%.2f m", v)

    private fun consigne() {
        avis?.let { if (it.second > vue.temps) { texte = it.first; return } }
        if (!vue.suivi) { texte = vue.probleme ?: "Filme la pièce en faisant un pas de côté."; return }
        if (ferme) {
            texte = (if (bouclee) "Pièce bouclée. Vise le plafond, juste au-dessus de cet angle." else "Vise le plafond, juste au-dessus du dernier angle.") + (hauteurVisee()?.let { "\nHauteur : " + metres(it) } ?: "")
            return
        }
        val p = visee
        val d = angles.lastOrNull()
        texte = when {
            surPremier -> "Premier angle retrouvé. Touche Boucler la pièce."
            colle > 0 -> DEJA
            d != null -> (if (peutBoucler) "Vise l’angle suivant, ou reviens au point vert pour boucler." else "Vise l’angle suivant, au ras du sol, en suivant les murs.") + (p?.let { "\nMur : " + metres((it - d).longueur()) + degres(it) } ?: "")
            niveau != null -> "Vise un angle de la pièce, au ras du sol."
            proposeCalage -> "Le sol est trop uni. Touche Caler sur le sol, puis pose le téléphone debout par terre."
            else -> "Recherche du sol. Filme une plinthe ou un pied de meuble en faisant un pas de côté."
        }
        if (p != null && (p - vue.oeil).longueur() > 4) texte += "\nApproche-toi pour être précis."
    }

    private fun degres(p: V): String {
        if (angles.size < 2) return ""
        val b = angles.last()
        if ((p - b).longueur() < 0.2f) return ""
        val c = (angles[angles.size - 2] - b).unite().dot((p - b).unite()).coerceIn(-1f, 1f)
        return String.format(Locale.FRANCE, ", angle : %.0f°", Math.toDegrees(acos(c).toDouble()))
    }

    private fun exporte(h: Float) {
        resultat = angles.indices.joinToString(",", "{\"walls\":[", "]}") { i ->
            val a = angles[i]
            val b = angles[(i + 1) % angles.size]
            val d = (b - a).unite()
            val m = (a + b) * 0.5f
            String.format(
                Locale.US, "{\"x\":%.4f,\"y\":%.4f,\"z\":%.4f,\"dx\":%.5f,\"dz\":%.5f,\"w\":%.4f,\"h\":%.4f,\"d\":0}",
                m.x, a.y + h / 2, m.z, d.x, d.z, (b - a).longueur(), h
            )
        }
    }

    private companion object {
        const val DEJA = "Angle déjà enregistré. Continue vers le suivant."
    }
}
