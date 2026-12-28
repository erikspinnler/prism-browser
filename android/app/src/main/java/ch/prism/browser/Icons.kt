package ch.prism.browser

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Linien-Icons wie am PC (ein Satz, eine Strichstärke), selbst gezeichnet statt Unicode-Pfeilen:
 * Zeichen wie ← und → sind je nach Schrift unterschiedlich gross.
 * Koordinaten in einem 24er-Raster, wie bei Lucide.
 */
enum class Icon { Back, Forward, Reload, Star, StarFilled, Home, Share, Bookmarks, History, Settings, More, Close, Plus, Folder, Private, Search, Desktop, Tabs, Up, Down }

@Composable
fun PrismIcon(icon: Icon, color: Color, size: Dp = 22.dp, modifier: Modifier = Modifier) {
    Canvas(modifier.size(size)) {
        val u = this.size.width / 24f
        val stroke = Stroke(width = 1.75.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun p(vararg pts: Float, close: Boolean = false) = Path().apply {
            moveTo(pts[0] * u, pts[1] * u)
            var i = 2
            while (i < pts.size) { lineTo(pts[i] * u, pts[i + 1] * u); i += 2 }
            if (close) close()
        }
        fun line(vararg pts: Float, close: Boolean = false) = drawPath(p(*pts, close = close), color, style = stroke)
        fun circle(x: Float, y: Float, r: Float, fill: Boolean = false) =
            drawCircle(color, r * u, Offset(x * u, y * u), style = if (fill) Fill else stroke)

        when (icon) {
            Icon.Back -> { line(19f, 12f, 5f, 12f); line(11f, 6f, 5f, 12f, 11f, 18f) }
            Icon.Forward -> { line(5f, 12f, 19f, 12f); line(13f, 6f, 19f, 12f, 13f, 18f) }
            Icon.Reload -> {
                drawArc(color, -60f, 300f, false, Offset(5f * u, 5f * u), Size(14f * u, 14f * u), style = stroke)
                line(15.5f, 3.5f, 15.5f, 6.9f, 19f, 6.9f)
            }
            Icon.Star, Icon.StarFilled -> {
                val star = p(12f, 3f, 14.8f, 8.7f, 21f, 9.6f, 16.5f, 14f, 17.6f, 20.2f, 12f, 17.3f, 6.4f, 20.2f, 7.5f, 14f, 3f, 9.6f, 9.2f, 8.7f, close = true)
                if (icon == Icon.StarFilled) drawPath(star, color, style = Fill)
                drawPath(star, color, style = stroke)
            }
            Icon.Home -> { line(3.5f, 11f, 12f, 4f, 20.5f, 11f); line(6f, 9.5f, 6f, 20f, 18f, 20f, 18f, 9.5f); line(10f, 20f, 10f, 14.5f, 14f, 14.5f, 14f, 20f) }
            Icon.Share -> { line(12f, 3.5f, 12f, 15f); line(7.5f, 8f, 12f, 3.5f, 16.5f, 8f); line(5f, 12.5f, 5f, 20f, 19f, 20f, 19f, 12.5f) }
            Icon.Bookmarks -> line(6.5f, 3.5f, 17.5f, 3.5f, 17.5f, 20.5f, 12f, 16.5f, 6.5f, 20.5f, close = true)
            Icon.History -> {
                circle(12f, 12f, 8.5f)
                line(12f, 7.5f, 12f, 12f, 15f, 14f)
            }
            Icon.Settings -> {
                // Zahnrad als Kreis mit acht kurzen Zacken
                circle(12f, 12f, 3f)
                circle(12f, 12f, 6.5f)
                for (k in 0 until 8) {
                    val a = Math.toRadians(k * 45.0)
                    val c = Math.cos(a).toFloat(); val s = Math.sin(a).toFloat()
                    line(12f + c * 6.5f, 12f + s * 6.5f, 12f + c * 9f, 12f + s * 9f)
                }
            }
            Icon.More -> { circle(12f, 5.5f, 1.4f, true); circle(12f, 12f, 1.4f, true); circle(12f, 18.5f, 1.4f, true) }
            Icon.Close -> { line(6f, 6f, 18f, 18f); line(18f, 6f, 6f, 18f) }
            Icon.Plus -> { line(12f, 5f, 12f, 19f); line(5f, 12f, 19f, 12f) }
            Icon.Folder -> line(3f, 7f, 9.5f, 7f, 11.5f, 9f, 21f, 9f, 21f, 19f, 3f, 19f, close = true)
            // Maske für private Tabs
            Icon.Private -> { line(3f, 10f, 21f, 10f); line(5f, 10f, 7f, 5f, 17f, 5f, 19f, 10f); circle(7.5f, 15.5f, 3f); circle(16.5f, 15.5f, 3f); line(10.5f, 15f, 13.5f, 15f) }
            Icon.Search -> { circle(10.5f, 10.5f, 6.5f); line(15.5f, 15.5f, 20f, 20f) }
            Icon.Desktop -> { line(3f, 4.5f, 21f, 4.5f, 21f, 16f, 3f, 16f, close = true); line(9f, 20f, 15f, 20f); line(12f, 16f, 12f, 20f) }
            Icon.Tabs -> { line(3.5f, 8f, 16f, 8f, 16f, 20.5f, 3.5f, 20.5f, close = true); line(8f, 8f, 8f, 3.5f, 20.5f, 3.5f, 20.5f, 16f, 16f, 16f) }
            Icon.Up -> line(6f, 15f, 12f, 9f, 18f, 15f)
            Icon.Down -> line(6f, 9f, 12f, 15f, 18f, 9f)
        }
    }
}
