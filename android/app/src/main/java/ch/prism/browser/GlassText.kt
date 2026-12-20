package ch.prism.browser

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
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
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
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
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
 * Liquid-Glass-Schrift für Uhr und Gruss, in vier Ebenen wie am PC (ui/shared/glass-text.js):
 * Schatten, Hintergrund durch die Buchstaben, Milch/Glanz, helle Kante.
 * frost = Milchglas (weich durchscheinend, wie der iOS-Sperrbildschirm), sonst klar (scharf, leicht vergrössert).
 * Unter Android 12 fallen nur Weichzeichnen und weicher Schatten weg.
 */
@Composable
fun GlassText(text: String, style: TextStyle, frost: Boolean, modifier: Modifier = Modifier) {
    val backdrop = LocalHomeBackdrop.current
    val measurer = rememberTextMeasurer()
    val layout = remember(text, style, measurer) { measurer.measure(AnnotatedString(text), style, softWrap = false, maxLines = 1) }
    val density = LocalDensity.current
    val fs = with(density) { style.fontSize.toPx() }
    var pos by remember { mutableStateOf(Offset.Zero) }
    val blurOk = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
    val w = with(density) { layout.size.width.toDp() }
    val h = with(density) { layout.size.height.toDp() }
    val white = Color.White

    Box(modifier.size(w, h).onGloballyPositioned { pos = it.positionInWindow() }.semantics { contentDescription = text }) {
        // 1 Schatten
        if (blurOk) Canvas(
            Modifier.size(w, h).graphicsLayer { translationY = fs * 0.04f }
                .blur(with(density) { (fs * 0.07f).toDp() }, BlurredEdgeTreatment.Unbounded),
        ) { drawText(layout, color = Color.Black.copy(alpha = if (frost) 0.22f else 0.32f)) }

        // 2 Hintergrund durch die Buchstaben: weich (Milchglas) oder klar und leicht vergrössert
        Box(
            Modifier.size(w, h).graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen).drawWithContent {
                drawContent()
                drawText(layout, color = white, blendMode = BlendMode.DstIn)
            },
        ) {
            Canvas(Modifier.size(w, h).let { if (frost && blurOk) it.blur(with(density) { (fs * 0.09f).toDp() }, BlurredEdgeTreatment.Rectangle) else it }) {
                val b = backdrop
                if (b != null) scale(if (frost) 1f else 1.08f, pivot = center) {
                    translate(b.origin.x - pos.x, b.origin.y - pos.y) { paintHome(b) }
                } else drawRect(white.copy(alpha = 0.15f))
                drawRect(white.copy(alpha = if (frost) 0.10f else 0.16f))
            }
        }

        // 3 Milch und Glanz oben links
        Canvas(Modifier.size(w, h).graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)) {
            if (size.minDimension <= 0f) return@Canvas
            if (frost) drawText(layout, brush = Brush.verticalGradient(0f to white.copy(alpha = 0.46f), 0.5f to white.copy(alpha = 0.27f), 1f to white.copy(alpha = 0.14f)))
            else drawText(layout, brush = Brush.verticalGradient(0f to white.copy(alpha = 0.2f), 0.55f to Color.Transparent, 1f to Color.Black.copy(alpha = 0.2f)))
            drawRect(
                Brush.radialGradient(listOf(white.copy(alpha = if (frost) 0.26f else 0.34f), Color.Transparent), center = Offset(size.width * 0.22f, 0f), radius = size.maxDimension * 0.55f),
                blendMode = BlendMode.SrcAtop,
            )
        }

        // 4 Kante: hell oben links, schwächer in der Mitte, wieder heller unten rechts; nur nach innen
        Canvas(Modifier.size(w, h).graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)) {
            if (size.minDimension <= 0f) return@Canvas
            drawText(
                layout,
                brush = Brush.linearGradient(
                    0f to white.copy(alpha = 0.95f), 0.4f to white.copy(alpha = if (frost) 0.22f else 0.35f), 1f to white.copy(alpha = 0.6f),
                    start = Offset.Zero, end = Offset(size.width, size.height),
                ),
                drawStyle = Stroke(width = max(2f, fs * (if (frost) 0.04f else 0.05f))),
            )
            drawText(layout, color = white, blendMode = BlendMode.DstIn)
        }
    }
}
