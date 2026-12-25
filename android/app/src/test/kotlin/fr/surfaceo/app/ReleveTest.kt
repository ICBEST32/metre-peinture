package fr.surfaceo.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Rejoue un relevé avec un téléphone simulé, à 1,40 m du sol au milieu d'une pièce de 5 × 4 m. */
class ReleveTest {
    private val r = Releve(0.125f)
    private var t = 0.0
    private val oeil = V(2f, 0f, 1.5f)
    private val sol = -1.4f
    private val pieds = listOf(V(0f, sol, 0f), V(5f, sol, 0f), V(5f, sol, 4f), V(0f, sol, 4f))
    private val grandSol = listOf(PlanVu(sol, 3f))

    private fun regarde(cible: V, n: Int = 1, plans: List<PlanVu> = emptyList(), sondes: List<Float> = emptyList(),
                        o: V = oeil, debout: Boolean = false, suivi: Boolean = true, tremble: Float = 0f) = repeat(n) {
        t += 0.033
        val c = cible + V(if (it % 2 == 0) tremble else -tremble, 0f, 0f)
        r.avance(Vue(t, suivi, if (suivi) null else "Trop uni ici.", o, (c - o).unite(), debout, plans, sondes))
    }

    private fun ajoute(p: V, tremble: Float = 0f) { regarde(p); r.appui(); regarde(p, 45, tremble = tremble) }

    private fun nombres(cle: String) = Regex("\"$cle\":(-?[0-9.]+)").findAll(r.resultat!!).map { it.groupValues[1].toFloat() }.toList()

    @Test fun `releve complet`() {
        regarde(pieds[0], 3, grandSol)
        pieds.forEach { ajoute(it, 0.01f) }
        assertEquals(4, r.coins.size)
        r.termine()
        assertTrue(r.ferme)
        ajoute(V(0f, sol + 2.6f, 4f))
        assertEquals(listOf(5f, 4f, 5f, 4f), nombres("w").map { Math.round(it * 10) / 10f })
        nombres("h").forEach { assertEquals(2.6f, it, 0.03f) }
    }

    @Test fun `sol blanc trouve par les bords de l'image`() {
        regarde(pieds[0], 4, sondes = listOf(sol, sol + 0.01f, -0.95f))
        assertTrue(r.solTrouve)
        assertEquals(0f, r.visee!!.x, 0.05f)
    }

    @Test fun `sol introuvable puis telephone pose`() {
        regarde(pieds[0], 170)
        assertFalse(r.solTrouve)
        assertEquals("Caler sur le sol", r.titre)
        r.appui()
        regarde(V(2f, sol + 0.125f, 0f), 40, o = V(2f, sol + 0.125f, 1.5f), debout = true)
        assertTrue(r.solTrouve)
        ajoute(pieds[1])
        assertEquals(5f, r.coins[0].x, 0.03f)
        assertEquals(sol, r.coins[0].y, 0.001f)
    }

    @Test fun `une table n'est pas le sol`() {
        regarde(pieds[0], 3, listOf(PlanVu(-0.5f, 2f)))
        assertFalse(r.solTrouve)
        regarde(pieds[0], 3, listOf(PlanVu(-0.95f, 0.3f)))
        ajoute(pieds[0])
        regarde(pieds[1], 3, listOf(PlanVu(-0.95f, 0.3f), PlanVu(sol, 2f)))
        // Le vrai sol apparaît : l'angle déjà placé est corrigé.
        assertEquals(0f, r.coins[0].x, 0.03f)
        assertEquals(sol, r.coins[0].y, 0.001f)
    }

    @Test fun `grand mouvement et perte du suivi`() {
        regarde(pieds[0], 3, grandSol)
        r.appui()
        regarde(pieds[0], 60, tremble = 0.4f)
        assertEquals(0, r.coins.size)
        r.appui()
        r.appui()
        regarde(pieds[0], 15)
        regarde(pieds[0], 30, suivi = false)
        assertTrue(r.occupe)
        regarde(pieds[0], 25)
        assertEquals(1, r.coins.size)
        r.retire()
        assertEquals(0, r.coins.size)
    }

    @Test fun `retour au premier angle`() {
        regarde(pieds[0], 3, grandSol)
        pieds.take(3).forEach { ajoute(it) }
        // Un angle encore à placer n'est pas attiré par le premier.
        regarde(pieds[3])
        assertEquals(4, r.zone.size)
        assertFalse(r.toutVert)
        ajoute(pieds[3])
        assertEquals(4, r.coins.size)
        // À 15 cm du premier angle, la visée s'y accroche, puis tient jusqu'à 30 cm.
        regarde(pieds[0] + V(0.15f, 0f, 0f))
        assertTrue(r.surPremier)
        assertTrue(r.toutVert)
        assertEquals(4, r.zone.size)
        assertEquals("Boucler la pièce", r.titre)
        assertEquals(r.coins[0], r.visee)
        regarde(pieds[0] + V(0.26f, 0f, 0f))
        assertTrue(r.surPremier)
        regarde(pieds[0] + V(0.5f, 0f, 0f))
        assertFalse(r.surPremier)
        // Même avec un gros tremblement, la pièce se ferme sans angle en double.
        ajoute(pieds[0] + V(0.1f, 0f, 0f), 0.08f)
        assertTrue(r.ferme)
        assertEquals(4, r.coins.size)
        assertTrue(r.toutVert)
        assertEquals(r.coins, r.zone)
        // La hauteur se vise au-dessus du premier angle, là où l'on se trouve.
        ajoute(V(0f, sol + 2.6f, 0f))
        nombres("h").forEach { assertEquals(2.6f, it, 0.03f) }
    }

    @Test fun `angle intermediaire deja enregistre`() {
        regarde(pieds[0], 3, grandSol)
        pieds.forEach { ajoute(it) }
        ajoute(pieds[1])
        assertEquals(4, r.coins.size)
        assertFalse(r.ferme)
        assertFalse(r.occupe)
        r.termine()
        r.retire()
        assertFalse(r.ferme)
        assertEquals(4, r.coins.size)
    }

    @Test fun `angle en double refuse`() {
        regarde(pieds[0], 3, grandSol)
        ajoute(pieds[0]); ajoute(pieds[0])
        assertEquals(1, r.coins.size)
        assertTrue(r.texte.startsWith("Trop près"))
        r.termine()
        assertFalse(r.ferme)
        assertNull(r.resultat)
        assertNotNull(r.visee)
    }
}
