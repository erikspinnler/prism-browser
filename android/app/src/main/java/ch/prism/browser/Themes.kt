package ch.prism.browser

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope

/** Ein Lichtfleck im Hintergrund: Mitte (Anteil von Breite/Höhe), Radius (Anteil der grösseren Seite), Farbe */
data class Glow(val x: Float, val y: Float, val radius: Float, val color: Color)

/**
 * Die Themes von Prism am PC (ui/shared/theme.js: PRESETS und GRADIENTS), gleiche Farben und Verläufe.
 * Am Handy gibt es keine Wallpaper-Bilder und Schriften, nur Farben und Hintergrund.
 */
data class PrismTheme(
    val id: String,
    val name: String,
    val accent: Color,
    val base: Color,
    val surface: Color,
    val text: Color,
    val backdrop: Color,
    val glows: List<Glow>,
    /** Graphite: senkrechter Verlauf statt Lichtflecken */
    val linear: Pair<Color, Color>? = null,
)

private fun c(hex: Long) = Color(0xFF000000 or hex)

val THEMES = listOf(
    PrismTheme("prism-dark", "Prism Dark", c(0x8b9dff), c(0x101014), c(0x1b1b22), c(0xf2f2f7), c(0x0d0d13),
        listOf(Glow(0.5f, -0.18f, 0.75f, c(0x3d43a8)), Glow(0.9f, 1.1f, 0.6f, c(0x55286f)), Glow(0.06f, 1.0f, 0.5f, c(0x183b5a)))),
    PrismTheme("midnight", "Midnight", c(0x60a5fa), c(0x070a14), c(0x111827), c(0xe5e7eb), c(0x05060d),
        listOf(Glow(0.3f, 0.1f, 0.7f, c(0x1e3a8a)), Glow(0.9f, 0.8f, 0.6f, c(0x312e81)))),
    PrismTheme("sunset", "Sunset", c(0xff8a65), c(0x140b10), c(0x22141b), c(0xfdf2f4), c(0x120a14),
        listOf(Glow(0.1f, 0.9f, 0.55f, c(0xf97316)), Glow(0.7f, 0.2f, 0.6f, c(0xdb2777)), Glow(0.9f, 0.9f, 0.55f, c(0x7c3aed)))),
    PrismTheme("forest", "Forest", c(0x34d399), c(0x07100b), c(0x111c16), c(0xecfdf5), c(0x050b08),
        listOf(Glow(0.2f, 0.3f, 0.6f, c(0x166534)), Glow(0.8f, 0.7f, 0.6f, c(0x0f766e)))),
    PrismTheme("graphite", "Graphite", c(0xe4e4e7), c(0x0c0c0e), c(0x1c1c20), c(0xfafafa), c(0x0c0c0e),
        emptyList(), linear = c(0x18181b) to c(0x0c0c0e)),
)

/** Akzentfarben zur Auswahl (wie am PC unter Aussehen) */
val ACCENTS = listOf("#8b9dff", "#60a5fa", "#22d3ee", "#34d399", "#fbbf24", "#fb923c", "#fb7185", "#c084fc", "#e4e4e7")

fun parseHex(hex: String): Color? = Regex("^#([0-9a-fA-F]{6})$").find(hex.trim())?.let { c(it.groupValues[1].toLong(16)) }

/** Das aktuelle Theme (liest Compose-State, also neu gezeichnet bei jeder Änderung) */
fun currentTheme(): PrismTheme {
    val id = if (settingsReady()) settings.theme else "prism-dark"
    return THEMES.firstOrNull { it.id == id } ?: THEMES[0]
}

fun currentAccent(): Color = (if (settingsReady()) parseHex(settings.accent) else null) ?: currentTheme().accent

/** Hintergrund wie die Farbverläufe am PC */
fun Modifier.themeBackdrop(theme: PrismTheme): Modifier = drawBehind { paintBackdrop(theme) }

/** Zeichnet den Hintergrund eines Themes in die aktuelle Fläche (auch für die Glas-Schrift) */
fun DrawScope.paintBackdrop(theme: PrismTheme, area: Size = size) {
    // Vor dem ersten Layout ist die Fläche 0×0: ein Verlauf mit Radius 0 bringt Android zum Absturz
    if (area.width <= 0f || area.height <= 0f) return
    val lin = theme.linear
    if (lin != null) {
        drawRect(Brush.verticalGradient(0f to lin.first, 0.6f to lin.second, endY = area.height), size = area)
        return
    }
    drawRect(theme.backdrop, size = area)
    val r = area.maxDimension
    val glow = (if (settingsReady()) settings.glow else 0.85f).coerceIn(0f, 1f)
    for (g in theme.glows) {
        val center = Offset(area.width * g.x, area.height * g.y)
        drawRect(Brush.radialGradient(listOf(g.color.copy(alpha = glow), Color.Transparent), center = center, radius = r * g.radius), size = area)
    }
}

/** Farben der Oberfläche aus dem gewählten Theme (überall statt fester Werte) */
object C {
    val base: Color get() = currentTheme().base
    val surface: Color get() = currentTheme().surface
    val text: Color get() = currentTheme().text
    val muted: Color get() = text.copy(alpha = 0.6f)
    val hairline: Color get() = text.copy(alpha = 0.08f)
    val accent: Color get() = currentAccent()
    /** Glasfläche (Kacheln, Suchfeld) mit der Deckkraft aus Farben & Glas */
    val glass: Color get() = text.copy(alpha = if (settingsReady()) settings.glassOpacity.coerceIn(0f, 0.3f) else 0.08f)
    /** Rundung der Ecken aus Farben & Glas */
    val radius: Int get() = if (settingsReady()) settings.radius.coerceIn(0, 28) else 16
}
