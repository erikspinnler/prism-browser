package ch.prism.browser

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Matrix
import android.os.Build
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.BlurredEdgeTreatment
import androidx.compose.ui.draw.blur
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Was hinter der Startseite liegt (Theme-Verlauf oder eigenes Bild), mit Position und Grösse im Fenster.
 * Die Glas-Schrift zeichnet genau dieses Bild durch ihre Buchstaben.
 */
class HomeBackdrop(val theme: PrismTheme, val wallpaper: ImageBitmap?, val dim: Float, val origin: Offset, val area: Size)

val LocalHomeBackdrop = compositionLocalOf<HomeBackdrop?> { null }

/** Hintergrund der Startseite zeichnen, wie in MainActivity.Home (Bild zugeschnitten wie ContentScale.Crop) */
fun DrawScope.paintHome(b: HomeBackdrop) {
    if (b.area.width <= 0f || b.area.height <= 0f) return // noch nicht ausgelegt
    paintBackdrop(b.theme, b.area)
    val img = b.wallpaper ?: return
    val s = max(b.area.width / img.width, b.area.height / img.height)
    val w = (img.width * s).roundToInt()
    val h = (img.height * s).roundToInt()
    drawImage(img, dstOffset = IntOffset(((b.area.width - w) / 2).roundToInt(), ((b.area.height - h) / 2).roundToInt()), dstSize = IntSize(w, h))
    drawRect(Color.Black.copy(alpha = b.dim.coerceIn(0f, 0.9f)), size = b.area)
}

/**
 * Der Hintergrund unter dem Text als Pinsel für die Buchstaben.
 * Milchglas: stark verkleinert und wieder vergrössert, das ergibt eine weiche Unschärfe auf jedem Android.
 * Klar: scharf und leicht vergrössert (Linse).
 * Bewusst ohne Masken-Ebenen (BlendMode), die auf manchen Handys als Kasten sichtbar wurden.
 */
private fun backdropBrush(b: HomeBackdrop, pos: Offset, w: Int, h: Int, frost: Boolean, density: Density): Brush? {
    if (w <= 0 || h <= 0 || b.area.width <= 0f) return null
    val k = if (frost) 10 else 1 // Verkleinerung für die Unschärfe
    val sw = max(1, w / k)
    val sh = max(1, h / k)
    val bmp = ImageBitmap(sw, sh)
    CanvasDrawScope().draw(density, LayoutDirection.Ltr, androidx.compose.ui.graphics.Canvas(bmp), Size(sw.toFloat(), sh.toFloat())) {
        val zoom = if (frost) 1f else 1.08f
        val cx = w / 2f
        val cy = h / 2f
        // Bildschirmkoordinaten → Textbox → verkleinert
        drawContext.transform.scale(1f / k, 1f / k, Offset.Zero)
        drawContext.transform.scale(zoom, zoom, Offset(cx, cy))
        translate(b.origin.x - pos.x, b.origin.y - pos.y) { paintHome(b) }
    }
    val shader = BitmapShader(bmp.asAndroidBitmap(), android.graphics.Shader.TileMode.CLAMP, android.graphics.Shader.TileMode.CLAMP)
    if (k > 1) {
        // Zweimal glätten: erst auf die halbe, dann auf die volle Grösse, mit Filter
        val smooth = Bitmap.createScaledBitmap(bmp.asAndroidBitmap(), max(1, sw / 2), max(1, sh / 2), true)
        val back = Bitmap.createScaledBitmap(smooth, sw, sh, true)
        val s2 = BitmapShader(back, android.graphics.Shader.TileMode.CLAMP, android.graphics.Shader.TileMode.CLAMP)
        s2.setLocalMatrix(Matrix().apply { setScale(w.toFloat() / sw, h.toFloat() / sh) })
        return ShaderBrush(s2)
    }
    return ShaderBrush(shader)
}

/**
 * Liquid-Glass-Schrift für Uhr und Gruss, wie am PC (ui/shared/glass-text.js):
 * Schatten, Hintergrund durch die Buchstaben, Milch in der Glasfarbe, helle Kante.
 * frost = Milchglas (weich durchscheinend, wie der iOS-Sperrbildschirm), sonst klar.
 */
@Composable
fun GlassText(text: String, style: TextStyle, frost: Boolean, tint: Color = Color.White, modifier: Modifier = Modifier) {
    val backdrop = LocalHomeBackdrop.current
    val measurer = rememberTextMeasurer()
    val layout = remember(text, style, measurer) { measurer.measure(AnnotatedString(text), style, softWrap = false, maxLines = 1) }
    val density = LocalDensity.current
    val fs = with(density) { style.fontSize.toPx() }
    var pos by remember { mutableStateOf(Offset.Zero) }
    val w = with(density) { layout.size.width.toDp() }
    val h = with(density) { layout.size.height.toDp() }
    val brush = remember(backdrop?.theme, backdrop?.wallpaper, backdrop?.dim, backdrop?.origin, backdrop?.area, pos, layout.size, frost) {
        backdrop?.let { backdropBrush(it, pos, layout.size.width, layout.size.height, frost, density) }
    }

    Box(modifier.size(w, h).onGloballyPositioned { pos = it.positionInWindow() }.semantics { contentDescription = text }) {
        // 1 Schatten (weich ab Android 12)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Canvas(
            Modifier.size(w, h).graphicsLayer { translationY = fs * 0.04f }
                .blur(with(density) { (fs * 0.06f).toDp() }, BlurredEdgeTreatment.Unbounded),
        ) { drawText(layout, color = Color.Black.copy(alpha = if (frost) 0.2f else 0.3f)) }

        Canvas(Modifier.size(w, h)) {
            // 2 Hintergrund durch die Buchstaben
            if (brush != null) drawText(layout, brush = brush) else drawText(layout, color = Color.White.copy(alpha = 0.12f))
            // 3 Milch in der Glasfarbe, oben heller, mit Glanz von oben links
            if (frost) {
                drawText(layout, brush = Brush.verticalGradient(0f to tint.copy(alpha = 0.42f), 0.5f to tint.copy(alpha = 0.24f), 1f to tint.copy(alpha = 0.12f)))
                drawText(layout, brush = Brush.linearGradient(0f to Color.White.copy(alpha = 0.22f), 0.45f to Color.Transparent, start = Offset.Zero, end = Offset(size.width, size.height)))
            } else {
                drawText(layout, brush = Brush.verticalGradient(0f to Color.White.copy(alpha = 0.22f), 0.55f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.18f)))
            }
            // 4 Kante: dünn, oben links hell, in der Mitte schwach, unten rechts wieder heller
            drawText(
                layout,
                brush = Brush.linearGradient(
                    0f to Color.White.copy(alpha = 0.85f), 0.45f to tint.copy(alpha = 0.18f), 1f to Color.White.copy(alpha = 0.5f),
                    start = Offset.Zero, end = Offset(size.width, size.height),
                ),
                drawStyle = Stroke(width = max(1.5f, fs * 0.022f)),
            )
        }
    }
}
