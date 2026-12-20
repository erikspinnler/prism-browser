package ch.prism.browser

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.mutableStateOf
import org.json.JSONArray
import org.json.JSONObject
import kotlin.properties.ReadWriteProperty
import kotlin.reflect.KProperty

/** Ein Shortcut auf der Startseite */
data class Shortcut(val name: String, val url: String)

/** Ein eigenes Theme (wie „Meine Themes“ am PC): Name + alle Aussehen-Werte als JSON */
data class MyTheme(val name: String, val values: JSONObject)

/** Suchmaschinen wie in den Einstellungen am PC (DuckDuckGo ist Standard) */
val ENGINES = listOf(
    Triple("ddg", "DuckDuckGo", "https://duckduckgo.com/?q="),
    Triple("startpage", "Startpage", "https://www.startpage.com/sp/search?query="),
    Triple("brave", "Brave Search", "https://search.brave.com/search?q="),
    Triple("ecosia", "Ecosia", "https://www.ecosia.org/search?q="),
    Triple("qwant", "Qwant", "https://www.qwant.com/?q="),
    Triple("google", "Google", "https://www.google.com/search?q="),
    Triple("bing", "Bing", "https://www.bing.com/search?q="),
)

/** DNS über HTTPS: Anbieter wie am PC unter Netzwerk */
val DOH_PROVIDERS = listOf(
    Triple("cloudflare", "Cloudflare", "https://mozilla.cloudflare-dns.com/dns-query"),
    Triple("quad9", "Quad9", "https://dns.quad9.net/dns-query"),
    Triple("mullvad", "Mullvad", "https://dns.mullvad.net/dns-query"),
    Triple("nextdns", "NextDNS", "https://firefox.dns.nextdns.io/"),
)

/** Elemente der Startseite, in der Reihenfolge, in der sie an derselben Stelle gestapelt werden */
val HOME_ELEMENTS = listOf("clock", "greeting", "search", "shortcuts", "bookmarks")

/** Die 9 Stellen der Startseite wie am PC (ui/shared/theme.js SLOTS): oben/Mitte/unten × links/Mitte/rechts */
val HOME_SLOTS = listOf("tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br")

/** Aufbauten wie am PC (theme.js LAYOUTS): Stelle je Element + wie die Kacheln aussehen */
val HOME_LAYOUTS: Map<String, Map<String, String>> = mapOf(
    "center" to mapOf("clock" to "mc", "greeting" to "mc", "search" to "mc", "shortcuts" to "mc", "bookmarks" to "mc", "style" to "grid"),
    "split" to mapOf("clock" to "bl", "greeting" to "bl", "search" to "tr", "shortcuts" to "mr", "bookmarks" to "mr", "style" to "list"),
    "top" to mapOf("clock" to "tl", "greeting" to "tl", "search" to "mc", "shortcuts" to "mc", "bookmarks" to "mc", "style" to "grid"),
    "dock" to mapOf("clock" to "mc", "greeting" to "mc", "search" to "mc", "shortcuts" to "bc", "bookmarks" to "bc", "style" to "dock"),
    "minimal" to mapOf("clock" to "tl", "greeting" to "tl", "search" to "mc", "shortcuts" to "mc", "bookmarks" to "mc", "style" to "grid"),
)

/** Werte, die zu einem Theme gehören (werden in „Meine Themes“ gespeichert) */
private val THEME_KEYS = listOf(
    "theme", "accent", "glass.opacity", "radius", "glow", "bar.position",
    "home.layout", "home.place.clock", "home.place.greeting", "home.place.search", "home.place.shortcuts", "home.place.bookmarks", "clock.format", "clock.seconds", "clock.size", "clock.weight", "home.date", "date.style",
    "search.style", "tiles.style", "tiles.shape", "tiles.size", "tiles.perRow", "tiles.labels", "tiles.glass", "bookmarks.labels",
    "wallpaper.dim", "wallpaper.blur",
    "fonts.ui", "fonts.clock", "fonts.greeting", "clock.glass", "greeting.glass", "clock.glassStyle", "clock.glassColor",
)

/** Eine eigene, hochgeladene Schrift (Datei in filesDir/fonts/<id>) */
data class FontAsset(val id: String, val name: String)

/** Werte, die nicht in die Sicherung gehören: Dateien bleiben auf dem Handy */
private val LOCAL_ONLY = setOf("wallpaper.file", "fonts.assets")

/**
 * Alle Einstellungen der Handy-App. Jeder Wert ist ein Compose-State (die Oberfläche zeichnet sich bei
 * Änderungen selbst neu) und wird sofort in den SharedPreferences gespeichert. Kein Netz, kein Konto.
 * Namen und Gruppen folgen den Einstellungen am PC (ui/settings/settings.js).
 */
class Settings(context: Context) {
    private val sp: SharedPreferences = context.getSharedPreferences("prism", Context.MODE_PRIVATE)
    private val all = mutableListOf<Pref<*>>()

    private inner class Pref<T>(
        val key: String,
        private val default: T,
        read: SharedPreferences.(String, T) -> T,
        private val write: SharedPreferences.Editor.(String, T) -> Unit,
    ) : ReadWriteProperty<Any?, T> {
        private val state = mutableStateOf(sp.read(key, default))
        init { all.add(this) }
        override fun getValue(thisRef: Any?, property: KProperty<*>): T = state.value
        override fun setValue(thisRef: Any?, property: KProperty<*>, value: T) { set(value) }
        fun get(): T = state.value
        fun set(value: T) {
            state.value = value
            sp.edit().also { it.write(key, value) }.apply()
        }
        fun reset() { set(default) }
        @Suppress("UNCHECKED_CAST")
        fun setAny(v: Any?) {
            when (default) {
                is Boolean -> (v as? Boolean)?.let { set(it as T) }
                is Int -> (v as? Number)?.let { set(it.toInt() as T) }
                is Float -> (v as? Number)?.let { set(it.toFloat() as T) }
                is String -> (v as? String)?.let { set(it as T) }
            }
        }
    }

    private fun bool(key: String, default: Boolean) = Pref<Boolean>(key, default, { k, d -> getBoolean(k, d) }, { k, v -> putBoolean(k, v) })
    private fun str(key: String, default: String) = Pref<String>(key, default, { k, d -> getString(k, d) ?: d }, { k, v -> putString(k, v) })
    private fun int(key: String, default: Int) = Pref<Int>(key, default, { k, d -> getInt(k, d) }, { k, v -> putInt(k, v) })
    private fun float(key: String, default: Float) = Pref<Float>(key, default, { k, d -> getFloat(k, d) }, { k, v -> putFloat(k, v) })

    /* ---------- Prism anpassen ---------- */

    // Themes, Farben & Glas
    var theme by str("theme", "prism-dark")
    /** Eigene Akzentfarbe als #rrggbb, leer = die des Themes */
    var accent by str("accent", "")
    /** Deckkraft der Glasflächen (Kacheln, Suchfeld, Knöpfe) 0 … 0.3 */
    var glassOpacity by float("glass.opacity", 0.08f)
    /** Rundung der Ecken in dp */
    var radius by int("radius", 16)
    /** Stärke der Lichtflecken im Hintergrund 0 … 1 */
    var glow by float("glow", 0.85f)
    private var myThemesRaw by str("themes.mine", "[]")

    // Tabs & Leisten
    var barPosition by str("bar.position", "top") // top | bottom
    var showTabCount by bool("bar.tabCount", true)
    var tabsStyle by str("tabs.style", "list") // list | grid

    // Neuer Tab: Anordnung
    /** Aufbau (center | split | top | dock | minimal), eigene Stellen gehen vor */
    var homeLayout by str("home.layout", "center")
    private val placePrefs = HOME_ELEMENTS.associateWith { str("home.place.$it", "") }

    // Neuer Tab: Hintergrund
    /** Pfad zum eigenen Bild in filesDir, leer = Farbverlauf des Themes */
    var wallpaper by str("wallpaper.file", "")
    var wallpaperDim by float("wallpaper.dim", 0.35f)
    var wallpaperBlur by int("wallpaper.blur", 0)

    // Schriften (wie „Fonts“ am PC): rounded | clean | tall | serif | mono | asset:<id>
    /** Schrift für die ganze App */
    var fontUi by str("fonts.ui", "rounded")
    /** Schrift der Uhr, inherit = wie überall */
    var fontClock by str("fonts.clock", "inherit")
    var fontGreeting by str("fonts.greeting", "inherit")
    private var fontAssetsRaw by str("fonts.assets", "[]")

    var fontAssets: List<FontAsset>
        get() = try {
            val a = JSONArray(fontAssetsRaw)
            (0 until a.length()).map { a.getJSONObject(it).let { o -> FontAsset(o.getString("id"), o.optString("name", "Font")) } }
        } catch (e: Exception) { emptyList() }
        set(v) { fontAssetsRaw = JSONArray().apply { v.forEach { put(JSONObject().put("id", it.id).put("name", it.name)) } }.toString() }

    /** Liquid Glass für Uhr und Gruss, Stil frost (Milchglas) | clear (klar) */
    var clockGlass by bool("clock.glass", true)
    var greetingGlass by bool("greeting.glass", false)
    var glassStyle by str("clock.glassStyle", "frost")
    /** Farbe des Milchglases als #rrggbb, leer = weiss */
    var glassColor by str("clock.glassColor", "")

    // Neuer Tab: Uhr & Begrüssung
    var showClock by bool("home.clock", true)
    var clockFormat by str("clock.format", "system") // system | 24 | 12
    var clockSeconds by bool("clock.seconds", false)
    var clockSize by int("clock.size", 64)
    var clockWeight by str("clock.weight", "light") // thin | light | regular | medium
    var showDate by bool("home.date", true)
    var dateStyle by str("date.style", "long") // long | short
    var showGreeting by bool("home.greeting", true)
    var greetingName by str("home.name", "")
    /** Eigener Text statt „Guten Morgen“ usw., leer = je nach Tageszeit */
    var greetingText by str("greeting.text", "")

    // Neuer Tab: Suchfeld
    var showSearch by bool("home.search", true)
    var searchStyle by str("search.style", "glass") // glass | solid | line
    var searchPlaceholder by str("search.placeholder", "")

    // Neuer Tab: Kacheln
    var showShortcuts by bool("home.shortcuts", true)
    var tilesStyle by str("tiles.style", "grid") // grid | list | dock
    var tilesShape by str("tiles.shape", "rounded") // rounded | circle | square
    var tilesSize by str("tiles.size", "m") // s | m | l
    /** Kacheln pro Reihe, 0 = so viele wie Platz haben */
    var tilesPerRow by int("tiles.perRow", 0)
    var tilesLabels by bool("tiles.labels", true)
    var tilesGlass by bool("tiles.glass", true)
    private var shortcutsRaw by str("home.shortcutList", DEFAULT_SHORTCUTS)

    // Neuer Tab: Lesezeichen
    var showBookmarks by bool("home.bookmarks", true)
    var bookmarkLabels by bool("bookmarks.labels", true)
    private var homeBookmarksRaw by str("home.bookmarkIds", "")

    /* ---------- Einstellungen ---------- */

    // Allgemein
    var confirmCloseAll by bool("tabs.confirmCloseAll", true)

    // Funktionen
    var desktopDefault by bool("features.desktop", false)
    var privateTabs by bool("features.private", true)
    var findInPage by bool("features.find", true)

    // Suche
    var engine by str("search.engine", "ddg")
    var customEngineName by str("search.customName", "")
    /** Adresse mit %s für den Suchbegriff */
    var customEngineUrl by str("search.customUrl", "")
    /** Beim Tippen in der Adressleiste passende Lesezeichen und Verlauf zeigen (nur lokal, kein Netz) */
    var suggestLocal by bool("search.suggestLocal", true)

    // Datenschutz: null | normal | ultra | custom (wie am PC: ui/shared/privacy.js)
    var privacyMode by str("privacy.mode", "normal")
    /** Beim Beenden behalten (am PC: Datenschutz → Beim Beenden behalten) */
    var keepTabs by bool("keep.tabs", true)
    var keepHistory by bool("keep.history", true)
    var keepCookies by bool("keep.cookies", true)
    var keepCache by bool("keep.cache", true)
    var strictTracking by bool("privacy.strict", true)
    var httpsOnly by bool("privacy.https", true)
    var gpc by bool("privacy.gpc", true)
    var fingerprinting by bool("privacy.fingerprinting", true)
    var stripParams by bool("privacy.stripParams", true)
    /** Cookie-Hinweise ausblenden (eingebaute Mini-Erweiterung, assets/extensions/cookies) */
    var cookieBanners by bool("privacy.cookieBanners", true)

    // Websites (Standard für alle Websites)
    var permLocation by str("perm.location", "block") // ask | block
    var permCamera by str("perm.camera", "ask")
    var permMicrophone by str("perm.microphone", "ask")
    var autoplay by str("perm.autoplay", "block-audible") // allow | block-audible | block-all
    var javascript by bool("sites.javascript", true)
    var webFonts by bool("sites.webFonts", true)

    // Leistung
    /** Tabs im Hintergrund nach so vielen Minuten schlafen legen, 0 = nie */
    var sleepAfter by int("perf.sleepAfter", 30)
    var suspendMedia by bool("perf.suspendMedia", true)

    // Bedienung
    var fontSize by int("browse.fontSize", 100) // Prozent
    var autoFontSize by bool("browse.autoFontSize", true)
    var forceZoom by bool("browse.forceZoom", false)
    var doubleTapZoom by bool("browse.doubleTapZoom", true)
    var inputAutoZoom by bool("browse.inputAutoZoom", true)
    var siteTheme by str("browse.siteTheme", "system") // system | dark | light

    // Downloads & Dateien
    var askDownload by bool("downloads.ask", false)

    // Sprache: system | en | de
    var language by str("language", "system")
    /** Sprache, die Websites bekommen: app (wie Prism) | en | de | fr | it */
    var webLanguage by str("language.web", "app")

    // Netzwerk
    var doh by str("network.doh", "off") // off | cloudflare | quad9 | mullvad | nextdns | custom
    var dohUrl by str("network.dohUrl", "")
    var dohStrict by bool("network.dohStrict", false)

    /* ---------- Listen ---------- */

    /** Endgültige Stelle je Element: eigene Stelle, sonst die des Aufbaus (wie theme.js placement) */
    fun placement(): Map<String, String> {
        val base = HOME_LAYOUTS[homeLayout] ?: HOME_LAYOUTS.getValue("center")
        return HOME_ELEMENTS.associateWith { id -> placePrefs.getValue(id).get().takeIf { it in HOME_SLOTS } ?: base.getValue(id) }
    }

    fun setPlace(id: String, slot: String) { placePrefs[id]?.set(slot) }

    /** Aufbau wählen: setzt alle Stellen und die Kachel-Darstellung zurück */
    fun applyLayout(layout: String) {
        homeLayout = layout
        placePrefs.values.forEach { it.set("") }
        tilesStyle = HOME_LAYOUTS[layout]?.get("style") ?: "grid"
    }

    var shortcuts: List<Shortcut>
        get() = try {
            val a = JSONArray(shortcutsRaw)
            (0 until a.length()).map { a.getJSONObject(it) }.map { Shortcut(it.optString("name"), it.optString("url")) }
        } catch (e: Exception) { emptyList() }
        set(value) {
            shortcutsRaw = JSONArray(value.map { JSONObject().put("name", it.name).put("url", it.url) }).toString()
        }

    /** Lesezeichen und Ordner, die auf der Startseite erscheinen (IDs aus Bookmarks), in dieser Reihenfolge */
    var homeBookmarks: List<String>
        get() = homeBookmarksRaw.split(',').filter { it.isNotBlank() }
        set(value) { homeBookmarksRaw = value.distinct().joinToString(",") }

    var myThemes: List<MyTheme>
        get() = try {
            val a = JSONArray(myThemesRaw)
            (0 until a.length()).map { a.getJSONObject(it) }.map { MyTheme(it.optString("name"), it.optJSONObject("values") ?: JSONObject()) }
        } catch (e: Exception) { emptyList() }
        set(value) { myThemesRaw = JSONArray(value.map { JSONObject().put("name", it.name).put("values", it.values) }).toString() }

    /** Such-Adresse mit %s für den Begriff */
    val searchUrl: String get() =
        if (engine == "custom" && customEngineUrl.contains("%s")) customEngineUrl
        else (ENGINES.firstOrNull { it.first == engine } ?: ENGINES[0]).third + "%s"

    val dohUri: String? get() = when (doh) {
        "off" -> null
        "custom" -> dohUrl.takeIf { it.startsWith("https://") }
        else -> DOH_PROVIDERS.firstOrNull { it.first == doh }?.third
    }

    /* ---------- Themes ---------- */

    private fun pref(key: String) = all.firstOrNull { it.key == key }

    /** Aktuelles Aussehen unter einem Namen speichern (gleicher Name = ersetzen) */
    fun saveTheme(name: String) {
        val values = JSONObject()
        for (k in THEME_KEYS) pref(k)?.get()?.let { values.put(k, it) }
        myThemes = myThemes.filterNot { it.name == name } + MyTheme(name, values)
    }

    fun applyTheme(t: MyTheme) {
        for (k in THEME_KEYS) if (t.values.has(k)) pref(k)?.setAny(t.values.opt(k))
    }

    /** Ein mitgeliefertes Theme wählen: Akzent, Glas und Rundung gehen auf seine Werte zurück */
    fun applyPreset(id: String) {
        theme = id
        accent = ""
        reset("glass.opacity", "radius", "glow")
    }

    /** Werte auf Standard zurücksetzen (wie „Zurücksetzen“ am PC) */
    fun reset(vararg keys: String) { for (k in keys) pref(k)?.reset() }

    /* ---------- Datenschutz-Modi ---------- */

    /** Modus wählen: setzt die einzelnen Schalter wie am PC (ui/shared/privacy.js) */
    fun applyPrivacyMode(mode: String) {
        val protect = mode != "null"
        val keep = mode != "ultra"
        strictTracking = protect; httpsOnly = protect; gpc = protect; fingerprinting = protect; stripParams = protect
        keepTabs = keep; keepHistory = keep; keepCookies = keep; keepCache = keep
        permLocation = if (protect) "block" else "ask"
        permCamera = if (mode == "ultra") "block" else "ask"
        permMicrophone = if (mode == "ultra") "block" else "ask"
        privacyMode = mode
    }

    /** Nach einer Änderung an einem einzelnen Schalter: passt er noch zu einem Modus? */
    fun detectPrivacyMode() {
        val protections = listOf(strictTracking, httpsOnly, gpc, fingerprinting, stripParams)
        val kept = listOf(keepTabs, keepHistory, keepCookies, keepCache)
        privacyMode = when {
            protections.none { it } && kept.all { it } && permLocation == "ask" && permCamera == "ask" && permMicrophone == "ask" -> "null"
            protections.all { it } && kept.all { it } && permLocation == "block" && permCamera == "ask" && permMicrophone == "ask" -> "normal"
            protections.all { it } && kept.none { it } && permLocation == "block" && permCamera == "block" && permMicrophone == "block" -> "ultra"
            else -> "custom"
        }
    }

    /* ---------- Sicherung ---------- */

    /** Alle Einstellungen als JSON (ohne das Hintergrundbild selbst) */
    fun export(): JSONObject = JSONObject().apply { for (p in all) if (p.key !in LOCAL_ONLY) put(p.key, p.get()) }

    fun importAll(o: JSONObject) {
        for (p in all) if (p.key !in LOCAL_ONLY && o.has(p.key)) p.setAny(o.opt(p.key))
    }

    init {
        // Testversion hatte nur Position oben/Mitte/unten: auf die 9 Stellen übertragen
        if (!sp.contains("home.layout") && sp.contains("home.position")) {
            when (sp.getString("home.position", "center")) {
                "top" -> HOME_ELEMENTS.forEach { setPlace(it, "tc") }
                "bottom" -> HOME_ELEMENTS.forEach { setPlace(it, "bc") }
            }
            homeLayout = "center"
        }
        // 0.9.4 hatte „beim Schliessen löschen“ statt „behalten“: alte Werte übernehmen
        if (!sp.contains("keep.cookies") && sp.contains("privacy.clearCookies")) {
            keepCookies = !sp.getBoolean("privacy.clearCookies", false)
            keepCache = !sp.getBoolean("privacy.clearCache", true)
        }
    }

    companion object {
        private val DEFAULT_SHORTCUTS = JSONArray(listOf(
            "YouTube" to "https://www.youtube.com",
            "GitHub" to "https://github.com",
            "Wikipedia" to "https://www.wikipedia.org",
            "DuckDuckGo" to "https://duckduckgo.com",
        ).map { JSONObject().put("name", it.first).put("url", it.second) }).toString()
    }
}

/** App-weit: wird in PrismApp.onCreate angelegt */
lateinit var settings: Settings
lateinit var bookmarks: Bookmarks

fun settingsReady() = ::settings.isInitialized
