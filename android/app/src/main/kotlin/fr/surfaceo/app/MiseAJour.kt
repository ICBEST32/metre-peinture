package fr.surfaceo.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/** Compare la version installée à la dernière publiée sur GitHub. Android refuse tout APK signé avec une autre clé. */
class MiseAJour(private val activite: Activity, private val dit: (String) -> Unit) {
    private val base = "https://github.com/ICBEST32/metre-peinture/releases/latest/download"
    @Volatile private var enCours = false

    fun cherche(trouve: (String) -> Unit) {
        if (BuildConfig.VERSION_NAME.endsWith("-essai")) return
        thread {
            try {
                val v = JSONObject(ouvre("$base/version.json").inputStream.bufferedReader().use { it.readText() })
                if (v.getInt("code") > BuildConfig.VERSION_CODE) activite.runOnUiThread { trouve(v.getString("nom")) }
            } catch (_: Exception) {
                // Sans réseau, on réessaiera à la prochaine ouverture.
            }
        }
    }

    fun installe() {
        if (enCours) return
        if (!activite.packageManager.canRequestPackageInstalls()) {
            dit("Autorise Surfaceo à installer sa mise à jour, puis touche à nouveau le bouton.")
            activite.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activite.packageName}")))
            return
        }
        enCours = true
        dit("Téléchargement de la mise à jour…")
        thread {
            try {
                val dossier = File(activite.cacheDir, "partage").apply { mkdirs() }
                val apk = File(dossier, "Surfaceo.apk")
                val lien = ouvre("$base/Surfaceo.apk")
                lien.inputStream.use { e -> apk.outputStream().use { e.copyTo(it) } }
                val attendu = lien.contentLengthLong
                check(attendu <= 0 || apk.length() == attendu) { "fichier incomplet" }
                val uri = FileProvider.getUriForFile(activite, "${activite.packageName}.fichiers", apk)
                activite.runOnUiThread {
                    activite.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                }
            } catch (_: Exception) {
                activite.runOnUiThread { dit("Mise à jour impossible. Vérifie ta connexion et réessaie.") }
            } finally {
                enCours = false
            }
        }
    }

    private fun ouvre(adresse: String) = (URL(adresse).openConnection() as HttpURLConnection).apply {
        connectTimeout = 10_000
        readTimeout = 20_000
        useCaches = false
        if (responseCode != 200) throw java.io.IOException("réponse $responseCode")
    }
}
