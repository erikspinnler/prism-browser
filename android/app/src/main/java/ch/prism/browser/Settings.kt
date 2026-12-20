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

/** Suchmaschinen wie in den Einstellungen am PC (DuckDuckGo ist Standard) */
val ENGINES = listOf(
    Triple("ddg", "DuckDuckGo", "https://duckduckgo.com/?q="),
    Triple("startpage", "Startpage", "https://www.startpage.com/sp/search?query="),
    Triple("brave", "Brave Search", "https://search.brave.com/search?q="),
    Triple("ecosia", "Ecosia", "https://www.ecosia.org/search?q="),
    Triple("google", "Google", "https://www.google.com/search?q="),
    Triple("bing", "Bing", "https://www.bing.com/search?q="),
)

/** Elemente der Startseite (Reihenfolge frei wählbar, wie „Anordnung“ am PC) */
val HOME_ELEMENTS = listOf("clock", "greeting", "search", "shortcuts", "bookmarks")

/**
 * Alle Einstellungen der Handy-App. Jeder Wert ist ein Compose-State (die Oberfläche zeichnet sich bei
 * Änderungen selbst neu) und wird sofort in den SharedPreferences gespeichert. Kein Netz, kein Konto.
 */
class Settings(context: Context) {
    private val sp: SharedPreferences = context.getSharedPreferences("prism", Context.MODE_PRIVATE)

    private inner class Pref<T>(
        private val key: String,
        default: T,
        read: SharedPreferences.(String, T) -> T,
        private val write: SharedPreferences.Editor.(String, T) -> Unit,
    ) : ReadWriteProperty<Any?, T> {
        private val state = mutableStateOf(sp.read(key, default))
        override fun getValue(thisRef: Any?, property: KProperty<*>): T = state.value
        override fun setValue(thisRef: Any?, property: KProperty<*>, value: T) {
            state.value = value
            sp.edit().also { it.write(key, value) }.apply()
        }
    }

    private fun bool(key: String, default: Boolean) = Pref<Boolean>(key, default, { k, d -> getBoolean(k, d) }, { k, v -> putBoolean(k, v) })
    private fun str(key: String, default: String) = Pref<String>(key, default, { k, d -> getString(k, d) ?: d }, { k, v -> putString(k, v) })

    // Aussehen
    var theme by str("theme", "prism-dark")
    /** Eigene Akzentfarbe als #rrggbb, leer = die des Themes */
    var accent by str("accent", "")

    // Startseite
    var showClock by bool("home.clock", true)
    var showDate by bool("home.date", true)
    var showGreeting by bool("home.greeting", true)
    var greetingName by str("home.name", "")
    var showSearch by bool("home.search", true)
    var showShortcuts by bool("home.shortcuts", true)
    var showBookmarks by bool("home.bookmarks", true)
    /** top | center | bottom */
    var position by str("home.position", "center")
    private var orderRaw by str("home.order", HOME_ELEMENTS.joinToString(","))
    private var shortcutsRaw by str("home.shortcutList", DEFAULT_SHORTCUTS)
    private var homeBookmarksRaw by str("home.bookmarkIds", "")

    // Suche
    var engine by str("search.engine", "ddg")

    // Datenschutz: null | normal | ultra | custom (wie am PC: ui/shared/privacy.js)
    var privacyMode by str("privacy.mode", "normal")
    var strictTracking by bool("privacy.strict", true)
    var clearCookies by bool("privacy.clearCookies", false)
    var clearCache by bool("privacy.clearCache", true)

    // Sprache: system | en | de
    var language by str("language", "system")

    var order: List<String>
        get() = orderRaw.split(',').filter { it in HOME_ELEMENTS }.let { it + HOME_ELEMENTS.filterNot(it::contains) }
        set(value) { orderRaw = value.joinToString(",") }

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

    val searchUrl: String get() = (ENGINES.firstOrNull { it.first == engine } ?: ENGINES[0]).third

    /** Modus wählen: setzt die einzelnen Schalter wie am PC */
    fun applyPrivacyMode(mode: String) {
        when (mode) {
            "null" -> { strictTracking = false; clearCookies = false; clearCache = false }
            "normal" -> { strictTracking = true; clearCookies = false; clearCache = true }
            "ultra" -> { strictTracking = true; clearCookies = true; clearCache = true }
        }
        privacyMode = mode
    }

    /** Nach einer Änderung an einem einzelnen Schalter: passt er noch zu einem Modus? */
    fun detectPrivacyMode() {
        privacyMode = listOf("null", "normal", "ultra").firstOrNull { m ->
            when (m) {
                "null" -> !strictTracking && !clearCookies && !clearCache
                "normal" -> strictTracking && !clearCookies && clearCache
                else -> strictTracking && clearCookies && clearCache
            }
        } ?: "custom"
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
