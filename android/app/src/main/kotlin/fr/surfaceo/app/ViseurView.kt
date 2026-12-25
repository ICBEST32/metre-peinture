package fr.surfaceo.app

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.View

/** Trait déjà projeté à l'écran, en pixels. */
class Trait(val x1: Float, val y1: Float, val x2: Float, val y2: Float, val leger: Boolean)

/** Croix, jauge ronde, murs déjà relevés et contour de la loupe, dessinés par-dessus la caméra. */
class ViseurView(context: Context) : View(context) {
    private val dp = resources.displayMetrics.density
    private val trait = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val plein = Paint(Paint.ANTI_ALIAS_FLAG)
    private var pulsation = 0L

    var traits: List<Trait> = emptyList()
    var points: List<FloatArray> = emptyList()
    var progres = 0f
    var pret = false
    var loupe: FloatArray? = null
    /** Premier angle à retrouver pour boucler, puis visée aimantée dessus. */
    var premier: FloatArray? = null
    var surPremier = false
    /** Contour du sol à l'écran, x et y à la suite. */
    var zone: FloatArray = FloatArray(0)
    var toutVert = false
    private val contour = Path()

    fun succes() { pulsation = System.currentTimeMillis(); invalidate() }

    override fun onDraw(c: Canvas) {
        val x = width / 2f
        val y = height / 2f
        val teinte = if (toutVert) VERT else JAUNE
        if (zone.size >= 6) {
            contour.rewind()
            contour.moveTo(zone[0], zone[1])
            for (i in 2 until zone.size step 2) contour.lineTo(zone[i], zone[i + 1])
            contour.close()
            plein.color = teinte
            plein.alpha = if (toutVert) 95 else 55
            c.drawPath(contour, plein)
        }
        for (t in traits) {
            trait.color = teinte
            trait.alpha = if (t.leger) 150 else 255
            trait.strokeWidth = 4 * dp
            c.drawLine(t.x1, t.y1, t.x2, t.y2, trait)
        }
        plein.color = teinte
        for (p in points) c.drawCircle(p[0], p[1], 7 * dp, plein)

        premier?.let {
            plein.color = VERT
            c.drawCircle(it[0], it[1], (if (surPremier) 13 else 10) * dp, plein)
            trait.color = VERT
            trait.alpha = 150
            trait.strokeWidth = 3 * dp
            c.drawCircle(it[0], it[1], (if (surPremier) 24 else 18) * dp, trait)
        }

        val age = (System.currentTimeMillis() - pulsation) / 450f
        val vif = age < 1 && android.animation.ValueAnimator.areAnimatorsEnabled()
        val r = 46 * dp * (if (vif) 1 + 0.2f * (1 - Math.abs(age * 2 - 1)) else 1f)
        trait.color = if (surPremier) VERT else Color.WHITE
        trait.alpha = if (pret) 230 else 80
        trait.strokeWidth = 4 * dp
        c.drawCircle(x, y, r, trait)
        if (progres > 0 || age < 1) {
            trait.color = if (age < 1) VERT else ORANGE
            trait.strokeWidth = 9 * dp
            c.drawArc(x - r, y - r, x + r, y + r, -90f, 360 * (if (age < 1) 1f else progres), false, trait)
        }
        croix(c, x, y, 30 * dp)
        loupe?.let {
            trait.color = Color.WHITE
            trait.strokeWidth = 2 * dp
            c.drawCircle(it[0], it[1], it[2], trait)
            croix(c, it[0], it[1], it[2] - 4 * dp)
        }
        if (vif) postInvalidateOnAnimation()
    }

    private fun croix(c: Canvas, x: Float, y: Float, l: Float) {
        val v = 5 * dp
        for ((couleur, e) in listOf(0x99000000.toInt() to 4f, JAUNE to 1.5f)) {
            trait.color = couleur
            trait.strokeWidth = e * dp
            c.drawLine(x - l, y, x - v, y, trait)
            c.drawLine(x + v, y, x + l, y, trait)
            c.drawLine(x, y - l, x, y - v, trait)
            c.drawLine(x, y + v, x, y + l, trait)
        }
        plein.color = Color.RED
        c.drawCircle(x, y, 1.5f * dp, plein)
    }

    companion object {
        private const val JAUNE = 0xFFF5C518.toInt()
        private const val ORANGE = 0xFFD2621F.toInt()
        private const val VERT = 0xFF34C759.toInt()
    }
}
