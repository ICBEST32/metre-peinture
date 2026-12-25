package fr.surfaceo.app

import android.opengl.GLES11Ext
import android.opengl.GLES20
import com.google.ar.core.Coordinates2d
import com.google.ar.core.Frame
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer

/** Dessine l'image de la caméra, puis la loupe ronde. */
class Rendu {
    var texture = 0; private set
    private var programme = 0
    private var ecran = floatBuffer(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val coins = floatBuffer(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
    private val uv = floatBuffer(FloatArray(8))

    fun prepare() {
        val t = IntArray(1)
        GLES20.glGenTextures(1, t, 0)
        texture = t[0]
        val cible = GLES11Ext.GL_TEXTURE_EXTERNAL_OES
        GLES20.glBindTexture(cible, texture)
        GLES20.glTexParameteri(cible, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(cible, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(cible, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(cible, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        programme = GLES20.glCreateProgram()
        GLES20.glAttachShader(programme, shader(GLES20.GL_VERTEX_SHADER, """
            attribute vec2 p; attribute vec2 uv; attribute vec2 c; varying vec2 vUv; varying vec2 vC;
            void main() { vUv = uv; vC = c; gl_Position = vec4(p, 0.0, 1.0); }
        """.trimIndent()))
        GLES20.glAttachShader(programme, shader(GLES20.GL_FRAGMENT_SHADER, """
            #extension GL_OES_EGL_image_external : require
            precision mediump float;
            varying vec2 vUv; varying vec2 vC; uniform samplerExternalOES image; uniform float rond;
            void main() { if (rond > 0.5 && dot(vC, vC) > 1.0) discard; gl_FragColor = texture2D(image, vUv); }
        """.trimIndent()))
        GLES20.glLinkProgram(programme)
        val ok = IntArray(1)
        GLES20.glGetProgramiv(programme, GLES20.GL_LINK_STATUS, ok, 0)
        check(ok[0] != 0) { GLES20.glGetProgramInfoLog(programme) }
    }

    /** loupe : centre x, centre y et rayon à l'écran, en pixels. */
    fun dessine(frame: Frame, largeur: Int, hauteur: Int, loupe: FloatArray?) {
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
        if (frame.timestamp == 0L) return
        ecran.position(0); uv.position(0)
        frame.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, ecran, Coordinates2d.TEXTURE_NORMALIZED, uv)
        carre(ecran, false)
        if (loupe == null) return
        val (x, y, r) = loupe
        val zoom = r / 5
        val cx = largeur / 2f
        val cy = hauteur / 2f
        val source = floatBuffer(floatArrayOf(cx - zoom, cy + zoom, cx + zoom, cy + zoom, cx - zoom, cy - zoom, cx + zoom, cy - zoom))
        uv.position(0)
        frame.transformCoordinates2d(Coordinates2d.VIEW, source, Coordinates2d.TEXTURE_NORMALIZED, uv)
        fun px(v: Float) = v / largeur * 2 - 1
        fun py(v: Float) = 1 - v / hauteur * 2
        carre(floatBuffer(floatArrayOf(px(x - r), py(y + r), px(x + r), py(y + r), px(x - r), py(y - r), px(x + r), py(y - r))), true)
    }

    private fun carre(position: FloatBuffer, rond: Boolean) {
        GLES20.glUseProgram(programme)
        GLES20.glDisable(GLES20.GL_DEPTH_TEST)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texture)
        GLES20.glUniform1i(GLES20.glGetUniformLocation(programme, "image"), 0)
        GLES20.glUniform1f(GLES20.glGetUniformLocation(programme, "rond"), if (rond) 1f else 0f)
        val noms = listOf("p" to position, "uv" to uv, "c" to coins).map { (n, b) -> GLES20.glGetAttribLocation(programme, n) to b }
        for ((a, b) in noms) {
            b.position(0)
            GLES20.glEnableVertexAttribArray(a)
            GLES20.glVertexAttribPointer(a, 2, GLES20.GL_FLOAT, false, 0, b)
        }
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
        for ((a, _) in noms) GLES20.glDisableVertexAttribArray(a)
    }

    private fun shader(type: Int, code: String): Int {
        val s = GLES20.glCreateShader(type)
        GLES20.glShaderSource(s, code)
        GLES20.glCompileShader(s)
        val ok = IntArray(1)
        GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
        check(ok[0] != 0) { GLES20.glGetShaderInfoLog(s) }
        return s
    }

    private fun floatBuffer(v: FloatArray): FloatBuffer =
        ByteBuffer.allocateDirect(v.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply { put(v); position(0) }
}
