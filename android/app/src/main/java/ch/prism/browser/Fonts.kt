package ch.prism.browser

import android.content.Context
import android.graphics.Typeface
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import java.io.File

/**
 * Schriften wie unter „Fonts“ am PC: fünf eingebaute (SIL OFL, res/font) und eigene, hochgeladene.
 * Ein Wert ist rounded | clean | tall | serif | mono | asset:<id>. Für Uhr und Gruss gibt es
 * zusätzlich inherit (= wie überall).
 */
object Fonts {
    /** Eingebaute Schriften: Schlüssel, Name, Datei, Bereich der Strichstärke (variable Schriften) */
    private class Builtin(val id: String, val en: String, val de: String, val res: Int, val min: Int, val max: Int)

    private val BUILTIN = listOf(
        Builtin("rounded", "Round (Nunito)", "Rund (Nunito)", R.font.rounded, 200, 1000),
        Builtin("clean", "Clean (Inter)", "Klar (Inter)", R.font.clean, 100, 900),
        Builtin("tall", "Tall (Oswald)", "Hoch (Oswald)", R.font.tall, 200, 700),
        Builtin("serif", "Serif (Lora)", "Serif (Lora)", R.font.serif, 400, 700),
        Builtin("mono", "Mono (JetBrains)", "Mono (JetBrains)", R.font.mono, 100, 800),
    )

    /** Die fünf Standard-Schriften als (Wert, Name) */
    fun builtins(): List<Pair<String, String>> = BUILTIN.map { it.id to t(it.en, it.de) }

    private lateinit var dir: File
    fun init(context: Context) { dir = File(context.filesDir, "fonts").apply { mkdirs() } }

    private val cache = HashMap<String, FontFamily>()

    /** Name einer Auswahl für die Anzeige */
    fun label(value: String): String = when {
        value == "inherit" -> t("Like everywhere", "Wie überall")
        value.startsWith("asset:") -> settings.fontAssets.firstOrNull { "asset:${it.id}" == value }?.name ?: t("Missing font", "Schrift fehlt")
        else -> BUILTIN.firstOrNull { it.id == value }?.let { t(it.en, it.de) } ?: value
    }

    /** FontFamily zu einem Wert. Fehlt eine eigene Schrift, gilt die runde. */
    @OptIn(ExperimentalTextApi::class)
    fun family(value: String): FontFamily = cache.getOrPut(value) {
        if (value.startsWith("asset:")) {
            val f = File(dir, value.removePrefix("asset:"))
            if (f.isFile) try { return@getOrPut FontFamily(Font(f)) } catch (e: Exception) { }
            return@getOrPut family("rounded")
        }
        val b = BUILTIN.firstOrNull { it.id == value } ?: BUILTIN[0]
        // Variable Schrift: für jede Strichstärke die passende Achse setzen (ab Android 8)
        FontFamily((100..900 step 100).map { w ->
            Font(b.res, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w.coerceIn(b.min, b.max))))
        })
    }

    /** Schrift für die ganze App */
    val ui: FontFamily get() = family(settings.fontUi)
    /** Schrift der Uhr bzw. des Grusses (inherit = wie überall) */
    val clock: FontFamily get() = settings.fontClock.let { if (it == "inherit") ui else family(it) }
    val greeting: FontFamily get() = settings.fontGreeting.let { if (it == "inherit") ui else family(it) }

    /** Material-Typografie, in der jeder Stil die gewählte Schrift nutzt */
    fun typography(): Typography {
        val f = ui
        val d = Typography()
        fun TextStyle.w() = copy(fontFamily = f)
        return Typography(
            d.displayLarge.w(), d.displayMedium.w(), d.displaySmall.w(),
            d.headlineLarge.w(), d.headlineMedium.w(), d.headlineSmall.w(),
            d.titleLarge.w(), d.titleMedium.w(), d.titleSmall.w(),
            d.bodyLarge.w(), d.bodyMedium.w(), d.bodySmall.w(),
            d.labelLarge.w(), d.labelMedium.w(), d.labelSmall.w(),
        )
    }

    /**
     * Eigene Schrift übernehmen: höchstens 10 MB, TTF oder OTF, wird mit Android geprüft.
     * Gibt den Namen zurück oder null, wenn die Datei keine brauchbare Schrift ist.
     */
    fun import(context: Context, uri: Uri): String? {
        val name = context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) c.getString(0) else null
        } ?: "Font"
        val ext = name.substringAfterLast('.', "").lowercase()
        if (ext !in setOf("ttf", "otf")) return null
        val id = "f${System.currentTimeMillis()}.$ext"
        val file = File(dir, id)
        try {
            context.contentResolver.openInputStream(uri)?.use { input ->
                file.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    var total = 0L
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        total += n
                        if (total > 10L * 1024 * 1024) error("too big")
                        out.write(buf, 0, n)
                    }
                }
            } ?: error("no input")
            Typeface.createFromFile(file) // wirft bei kaputten Dateien
        } catch (e: Exception) {
            file.delete()
            return null
        }
        val title = name.substringBeforeLast('.').replace('_', ' ').replace('-', ' ').trim().take(40).ifEmpty { "Font" }
        settings.fontAssets = settings.fontAssets + FontAsset(id, title)
        return title
    }

    /** Eigene Schrift löschen: Stellen, die sie nutzen, gehen auf die Standardwerte zurück */
    fun remove(id: String) {
        val v = "asset:$id"
        if (settings.fontUi == v) settings.fontUi = "rounded"
        if (settings.fontClock == v) settings.fontClock = "inherit"
        if (settings.fontGreeting == v) settings.fontGreeting = "inherit"
        settings.fontAssets = settings.fontAssets.filterNot { it.id == id }
        cache.remove(v)
        File(dir, id).delete()
    }

    fun rename(id: String, name: String) {
        settings.fontAssets = settings.fontAssets.map { if (it.id == id) it.copy(name = name.trim().take(40).ifEmpty { it.name }) else it }
    }
}
