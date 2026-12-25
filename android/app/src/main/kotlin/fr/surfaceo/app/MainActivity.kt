package fr.surfaceo.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.AtomicFile
import android.util.Base64
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File

/** Affiche la même page que sur iPhone et lui donne la mesure, le partage, la sauvegarde et les mises à jour. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private val fichier by lazy { AtomicFile(File(filesDir, "projets.json")) }
    private val maj by lazy { MiseAJour(this) { appelle("onNative", it) } }
    private var choix: ValueCallback<Array<Uri>>? = null
    private val adresse = "https://appassets.androidplatform.net/assets/index.html"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        val sources = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.textZoom = 100
            setBackgroundColor(VERT)
            overScrollMode = View.OVER_SCROLL_NEVER
            addJavascriptInterface(Pont(), "AndroidApp")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = sources.shouldInterceptRequest(r.url)

                // Le pont ne doit servir qu'à la page embarquée.
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = r.url.toString() != adresse

                override fun onPageFinished(v: WebView, url: String) = maj.cherche { appelle("onMaj", it) }

                override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                    recreate() // Android a libéré la mémoire : on recharge depuis la sauvegarde
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(v: WebView, retour: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                    choix?.onReceiveValue(null)
                    choix = retour
                    return try {
                        @Suppress("DEPRECATION")
                        startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), FICHIER)
                        true
                    } catch (_: android.content.ActivityNotFoundException) {
                        choix = null
                        false
                    }
                }
            }
        }
        val bas = View(this).apply { setBackgroundColor(Color.WHITE) }
        setContentView(FrameLayout(this).apply {
            setBackgroundColor(VERT)
            addView(bas, FrameLayout.LayoutParams(-1, 0, Gravity.BOTTOM))
            addView(web, FrameLayout.LayoutParams(-1, -1))
            setOnApplyWindowInsetsListener { _, i ->
                val m = MesureActivity.marges(i, clavier = true)
                (web.layoutParams as FrameLayout.LayoutParams).setMargins(m[0], m[1], m[2], m[3])
                bas.layoutParams.height = m[3]
                web.requestLayout()
                bas.requestLayout()
                if (android.os.Build.VERSION.SDK_INT >= 30) WindowInsets.CONSUMED
                else @Suppress("DEPRECATION") i.consumeSystemWindowInsets()
            }
        })
        if (android.os.Build.VERSION.SDK_INT >= 35) { // fond blanc derrière les boutons du système
            val clair = android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(clair, clair)
        }
        web.loadUrl(adresse)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    private fun appelle(fonction: String, texte: String) = web.evaluateJavascript("window.$fonction&&window.$fonction(${JSONObject.quote(texte)})", null)

    /** Appelé par la page, sur un autre fil que l'affichage. */
    private inner class Pont {
        @JavascriptInterface
        fun saved(): String = try { fichier.readFully().toString(Charsets.UTF_8) } catch (_: java.io.IOException) { "" }

        @JavascriptInterface
        fun post(json: String) {
            val m = JSONObject(json)
            when (m.optString("type")) {
                "save" -> enregistre(m.getString("data"))
                "share" -> partage(m.getString("name"), Base64.decode(m.getString("data"), Base64.DEFAULT))
                "haptic" -> runOnUiThread {
                    web.performHapticFeedback(if (m.optString("style") == "success") HapticFeedbackConstants.LONG_PRESS else HapticFeedbackConstants.CLOCK_TICK)
                }
                "scan" -> runOnUiThread { mesure() }
                "update" -> runOnUiThread { maj.installe() }
            }
        }
    }

    @Synchronized private fun enregistre(texte: String) {
        try {
            val f = fichier.startWrite()
            try { f.write(texte.toByteArray()); fichier.finishWrite(f) } catch (e: java.io.IOException) { fichier.failWrite(f); throw e }
        } catch (e: java.io.IOException) {
            runOnUiThread { appelle("onNative", "Enregistrement impossible : ${e.localizedMessage}") }
        }
    }

    private fun partage(nom: String, donnees: ByteArray) {
        val f = File(File(cacheDir, "partage").apply { mkdirs() }, File(nom).name)
        try { f.writeBytes(donnees) } catch (e: java.io.IOException) {
            runOnUiThread { appelle("onNative", "Fichier impossible à créer : ${e.localizedMessage}") }
            return
        }
        val type = when (f.extension) {
            "pdf" -> "application/pdf"
            "csv" -> "text/csv"
            "txt" -> "text/plain"
            "jpg" -> "image/jpeg"
            "json" -> "application/json"
            else -> "application/octet-stream"
        }
        val uri = FileProvider.getUriForFile(this, "$packageName.fichiers", f)
        val envoi = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        envoi.clipData = android.content.ClipData.newRawUri(f.name, uri)
        runOnUiThread { startActivity(Intent.createChooser(envoi, f.name)) }
    }

    @Suppress("DEPRECATION")
    private fun mesure() {
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            startActivityForResult(Intent(this, MesureActivity::class.java), MESURE)
        } else requestPermissions(arrayOf(Manifest.permission.CAMERA), MESURE)
    }

    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, reponses: IntArray) {
        super.onRequestPermissionsResult(code, permissions, reponses)
        if (code != MESURE || reponses.isEmpty()) return
        if (reponses[0] == PackageManager.PERMISSION_GRANTED) mesure()
        else appelle("onNative", "Autorise la caméra dans les réglages Android de Surfaceo.")
    }

    @Deprecated("Remplacé par une bibliothèque dont l'application n'a pas besoin")
    override fun onActivityResult(code: Int, resultat: Int, donnees: Intent?) {
        when (code) {
            FICHIER -> { choix?.onReceiveValue(donnees?.data?.takeIf { resultat == RESULT_OK }?.let { arrayOf(it) }); choix = null }
            MESURE -> donnees?.getStringExtra(MesureActivity.RELEVE)?.let { appelle("onScan", it) }
                ?: donnees?.getStringExtra(MesureActivity.ERREUR)?.let { appelle("onNative", it) }
        }
    }

    /** Retour : la page ferme d'abord son panneau ou revient à l'accueil. */
    @Deprecated("Remplacé par une bibliothèque dont l'application n'a pas besoin")
    override fun onBackPressed() = web.evaluateJavascript("!!(window.onBack&&window.onBack())") { if (it != "true") finish() }

    private companion object {
        const val FICHIER = 1
        const val MESURE = 2
        const val VERT = 0xFF0F2E23.toInt()
    }
}
