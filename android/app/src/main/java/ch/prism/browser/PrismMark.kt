package ch.prism.browser

import android.provider.Settings as SystemSettings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlin.math.*

/*
  Die Prisma-Figur von „Über Prism“ am PC (ui/shared/prism-figure.js auf dem Hairline-Kernel),
  hier nachgerechnet: ein Glasprisma auf einer Platte, ein Strahl von links fächert sich in fünf.
  Ziehen mit dem Finger dreht das Prisma, der Strahl unter dem Finger leuchtet.
  Gerechnet wird in derselben Fläche wie am PC (400 × 320).
*/
private object Geo {
    const val R = 36.0; const val CR = 4.0; const val B = 1.4; const val PZ = 4.0; const val H = 40.0
    const val ZR = PZ + H * 0.5
    const val IN = 120.0; const val OUT = 112.0; const val N = 5
    val SPREAD = rad(4.2); val REST = rad(22.0)
    val A = atan2(-0.42, 1.0)
    val T = doubleArrayOf(cos(A), sin(A)); val NRM = doubleArrayOf(-T[1], T[0])

    // Kamera wie Cam(45, 0.5, 1.5), mit fit(…, 200, 166)
    private val az = rad(45.0); private const val k = 0.5; private const val S = 1.5
    private val zf = sqrt(1 - k * k)
    private var ox = 0.0; private var oy = 0.0

    fun rad(d: Double) = d * PI / 180
    fun rot(p: DoubleArray, a: Double) = doubleArrayOf(p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a))
    fun add(p: DoubleArray, q: DoubleArray, s: Double = 1.0) = doubleArrayOf(p[0] + q[0] * s, p[1] + q[1] * s)
    fun dot(p: DoubleArray, q: DoubleArray) = p[0] * q[0] + p[1] * q[1]

    fun P(x: Double, y: Double, z: Double): Offset {
        val c = cos(az); val s = sin(az)
        val X = x * c - y * s; val Y = x * s + y * c
        return Offset((ox + S * X).toFloat(), (oy + S * (Y * k - z * zf)).toFloat())
    }
    fun unproj(sx: Double, sy: Double, z: Double): DoubleArray {
        val c = cos(az); val s = sin(az)
        val X = (sx - ox) / S; val Y = ((sy - oy) / S + z * zf) / k
        return doubleArrayOf(X * c + Y * s, -X * s + Y * c)
    }
    fun front(nu: Double, nv: Double) = nu * sin(az) + nv * cos(az) >= -1e-6

    class Q(val u: Double, val v: Double, val nu: Double, val nv: Double)

    fun rrect(u0: Double, v0: Double, u1: Double, v1: Double, r0: Double, n: Int = 4): List<Q> {
        val r = max(0.0, minOf(r0, (u1 - u0) / 2, (v1 - v0) / 2))
        val out = ArrayList<Q>()
        for ((cu, cv, a0) in listOf(Triple(u1 - r, v1 - r, 0.0), Triple(u0 + r, v1 - r, 90.0), Triple(u0 + r, v0 + r, 180.0), Triple(u1 - r, v0 + r, 270.0)))
            for (i in 0..n) { val a = rad(a0 + 90.0 * i / n); out.add(Q(cu + r * cos(a), cv + r * sin(a), cos(a), sin(a))) }
        return out
    }

    /** Abgerundetes Dreieck, um a gedreht, um b eingezogen (für den Falz) */
    fun tri(a: Double, b: Double): List<Q> {
        val out = ArrayList<Q>(); val r = CR - b; val Rb = R - b * 2
        for (av in listOf(30.0, 150.0, 270.0)) {
            val v = doubleArrayOf(cos(rad(av)) * Rb, sin(rad(av)) * Rb); val c = add(v, v, -(2 * r) / Rb)
            for (i in 0..5) {
                val th = rad(av - 60 + 120.0 * i / 5); val n = doubleArrayOf(cos(th), sin(th))
                val p = rot(add(c, n, r), a); val nn = rot(n, a)
                out.add(Q(p[0], p[1], nn[0], nn[1]))
            }
        }
        return out
    }

    fun hull(input: List<Offset>): List<Offset> {
        val pts = input.sortedWith(compareBy<Offset>({ it.x }, { it.y }))
        fun x(o: Offset, a: Offset, b: Offset) = (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
        val lo = ArrayList<Offset>(); val up = ArrayList<Offset>()
        for (p in pts) { while (lo.size > 1 && x(lo[lo.size - 2], lo[lo.size - 1], p) <= 0) lo.removeAt(lo.size - 1); lo.add(p) }
        for (p in pts.asReversed()) { while (up.size > 1 && x(up[up.size - 2], up[up.size - 1], p) <= 0) up.removeAt(up.size - 1); up.add(p) }
        lo.removeAt(lo.size - 1); up.removeAt(up.size - 1)
        return lo + up
    }

    /** Das sichtbare (vordere) Stück eines Rings, am Stück */
    fun run(ring: List<Q>): List<Q> {
        val n = ring.size
        val keep = { q: Q -> front(q.nu, q.nv) }
        var s = -1
        for (i in 0 until n) if (keep(ring[i]) && !keep(ring[(i + n - 1) % n])) { s = i; break }
        if (s < 0) return if (keep(ring[0])) ring else emptyList()
        val out = ArrayList<Q>()
        var i = 0
        while (i < n && keep(ring[(s + i) % n])) { out.add(ring[(s + i) % n]); i++ }
        return out
    }

    fun at(ring: List<Q>, z: Double) = ring.map { P(it.u, it.v, z) }

    fun meet(o: DoubleArray, d: DoubleArray, p: DoubleArray, q: DoubleArray): Double? {
        val e = doubleArrayOf(q[0] - p[0], q[1] - p[1]); val den = d[0] * e[1] - d[1] * e[0]
        if (abs(den) < 1e-9) return null
        val w = doubleArrayOf(p[0] - o[0], p[1] - o[1])
        val s = (w[0] * e[1] - w[1] * e[0]) / den; val u = (w[0] * d[1] - w[1] * d[0]) / den
        return if (u >= -0.05 && u <= 1.05) s else null
    }

    class Beam(val o: DoubleArray, val entry: DoubleArray, val exit: DoubleArray, val dirs: List<DoubleArray>)

    fun beam(phi: Double): Beam {
        val a = A + phi
        val V = { deg: Double -> rot(doubleArrayOf(cos(rad(deg)) * R, sin(rad(deg)) * R), a) }
        val o = add(add(doubleArrayOf(0.0, 0.0), NRM, -R * 0.12), T, -IN)
        val sIn = meet(o, T, V(150.0), V(270.0)) ?: (IN - R * 0.5)
        val entry = add(o, T, sIn)
        val dIn = rot(T, rad(10.0) + phi * 0.5); val sOut = meet(entry, dIn, V(270.0), V(390.0)) ?: R
        val exit = add(entry, dIn, sOut); val dev = rad(22.0) + phi * 0.7
        return Beam(o, entry, exit, (0 until N).map { rot(T, dev + (it - (N - 1) / 2.0) * SPREAD) })
    }

    val platePr = rrect(-46.0, -46.0, 46.0, 46.0, 12.0)
    val platePi = rrect(-44.0, -44.0, 44.0, 44.0, 10.0)
    lateinit var plateSil: List<Offset>
    lateinit var plateCrease: List<Offset>

    init {
        // fit: alle Stellungen und die Platte in die Mitte (200, 166) der Fläche 400 × 320
        val ext = ArrayList<DoubleArray>()
        for (ph in listOf(REST - rad(24.0), REST + rad(24.0), REST)) {
            val b = beam(ph)
            ext.add(doubleArrayOf(b.o[0], b.o[1], ZR))
            for (d in b.dirs) add(b.exit, d, OUT).let { ext.add(doubleArrayOf(it[0], it[1], ZR)) }
        }
        ext.addAll(listOf(doubleArrayOf(-46.0, -46.0, 0.0), doubleArrayOf(46.0, 46.0, 0.0), doubleArrayOf(46.0, -46.0, 0.0), doubleArrayOf(-46.0, 46.0, 0.0), doubleArrayOf(0.0, 0.0, PZ + H)))
        val ps = ext.map { P(it[0], it[1], it[2]) }
        ox = 200 - (ps.minOf { it.x } + ps.maxOf { it.x }) / 2.0
        oy = 166 - (ps.minOf { it.y } + ps.maxOf { it.y }) / 2.0
        plateSil = hull(at(platePr, PZ) + at(platePr, 0.0))
        plateCrease = at(run(platePi), PZ)
    }

    class Frame(val body: List<Offset>, val crease: List<Offset>, val ray: List<Offset>, val fan: List<List<Offset>>, val beam: Beam)

    fun frame(phi: Double): Frame {
        val ring = tri(A + phi, 0.0); val inner = tri(A + phi, B)
        val b = beam(phi)
        val p = { q: DoubleArray -> P(q[0], q[1], ZR) }
        return Frame(
            hull(at(ring, PZ + H) + at(ring, PZ)),
            at(run(inner), PZ + H),
            listOf(p(b.o), p(b.entry)),
            b.dirs.map { listOf(p(b.exit), p(add(b.exit, it, OUT))) },
            b,
        )
    }

    /** Welcher Strahl liegt unter dem Punkt (Fläche 400 × 320)? -1 = keiner */
    fun pick(phi: Double, sx: Double, sy: Double): Int {
        val q = unproj(sx, sy, ZR); val b = beam(phi)
        val rel = doubleArrayOf(q[0] - b.exit[0], q[1] - b.exit[1])
        if (dot(rel, T) <= 12) return -1
        val ang = atan2(rel[1], rel[0])
        var best = Double.MAX_VALUE; var pick = -1
        b.dirs.forEachIndexed { i, d ->
            val e = abs(atan2(sin(ang - atan2(d[1], d[0])), cos(ang - atan2(d[1], d[0]))))
            if (e < best) { best = e; pick = i }
        }
        return if (best > SPREAD * 1.6) -1 else pick
    }

    fun target(sx: Double, sy: Double, max: Double): Double {
        val q = unproj(sx, sy, ZR)
        return REST + (dot(q, NRM) / 70).coerceIn(-1.0, 1.0) * max
    }
}

private fun path(pts: List<Offset>, close: Boolean, s: Float, dx: Float, dy: Float) = Path().apply {
    pts.forEachIndexed { i, p -> if (i == 0) moveTo(dx + p.x * s, dy + p.y * s) else lineTo(dx + p.x * s, dy + p.y * s) }
    if (close) close()
}

/**
 * Die Prisma-Figur. interactive = mit dem Finger drehen (Über Prism), sonst still (Menü).
 * Farben aus dem Theme: Kanten = Text, Fächer = Akzent, Füllung = Grund.
 */
@Composable
fun PrismFigure(modifier: Modifier = Modifier, interactive: Boolean = true, stroke: Dp = 1.2.dp, crop: Boolean = false) {
    val context = LocalContext.current
    val still = remember {
        SystemSettings.Global.getFloat(context.contentResolver, SystemSettings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    val turn = remember { Animatable(Geo.REST.toFloat()) }
    var lit by remember { mutableIntStateOf(-1) }
    val scope = rememberCoroutineScope()
    val text = C.text; val accent = C.accent; val base = C.base
    val maxTurn = Geo.rad(14.0)
    // Ausschnitt: ganze Figur (400 × 320) oder eng um Prisma und Fächer (für kleine Grössen)
    val vx = if (crop) 90f else 0f; val vy = if (crop) 80f else 0f
    val vw = if (crop) 220f else 400f; val vh = if (crop) 150f else 320f

    Canvas(
        modifier
            .aspectRatio(vw / vh)
            .clipToBounds()
            .semantics { contentDescription = t("A glass prism that splits one ray of light into five", "Ein Glasprisma, das einen Lichtstrahl in fünf teilt") }
            .then(if (!interactive) Modifier else Modifier.pointerInput(Unit) {
                val s = size.width / vw
                fun toView(o: Offset) = Pair((o.x / s + vx).toDouble(), (o.y / s + vy).toDouble())
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    var pos = down.position
                    do {
                        val (x, y) = toView(pos)
                        val t = Geo.target(x, y, maxTurn).toFloat()
                        scope.launch { if (still) turn.snapTo(t) else turn.animateTo(t, spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessLow)) }
                        lit = Geo.pick(t.toDouble(), x, y)
                        val ev = awaitPointerEvent()
                        val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                        if (!ch.pressed) break
                        if (abs(ch.position.x - pos.x) > abs(ch.position.y - pos.y)) ch.consume()
                        pos = ch.position
                    } while (true)
                    lit = -1
                    scope.launch { if (still) turn.snapTo(Geo.REST.toFloat()) else turn.animateTo(Geo.REST.toFloat(), spring(dampingRatio = 0.8f, stiffness = Spring.StiffnessLow)) }
                }
            }),
    ) {
        val s = size.width / vw
        val dx = -vx * s; val dy = -vy * s
        val f = Geo.frame(turn.value.toDouble())
        val sw = stroke.toPx()
        val line = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val edge = text.copy(alpha = 0.58f); val mid = text.copy(alpha = 0.34f); val lo = text.copy(alpha = 0.16f)
        fun DrawScope.shape(pts: List<Offset>, col: Color, close: Boolean = false, fill: Boolean = false) {
            val p = path(pts, close, s, dx, dy)
            if (fill) drawPath(p, base, style = Fill)
            drawPath(p, col, style = line)
        }
        shape(Geo.plateSil, edge, close = true, fill = true)
        shape(Geo.plateCrease, lo)
        shape(f.ray, mid)
        shape(f.body, edge, close = true, fill = true)
        shape(f.crease, lo)
        val hi = if (lit >= 0) lit else 2
        f.fan.forEachIndexed { i, l -> shape(l, if (i == hi) accent else mid) }
    }
}
