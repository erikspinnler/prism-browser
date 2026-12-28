package ch.prism.browser

import android.app.AlertDialog
import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.webkit.URLUtil
import android.widget.EditText
import android.widget.Toast
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSession.PromptDelegate
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.WebResponse
import org.mozilla.geckoview.GeckoSession.PermissionDelegate
import org.mozilla.geckoview.GeckoSession.PermissionDelegate.ContentPermission
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** Ein Tab: eine GeckoSession plus das, was die Oberfläche anzeigt */
class Tab(session: GeckoSession, val isPrivate: Boolean = false) {
    /** Wechselt, wenn ein schlafender Tab wieder aufwacht */
    var session by mutableStateOf(session)
    var url by mutableStateOf("")
    var title by mutableStateOf("")
    var progress by mutableIntStateOf(100)
    var canGoBack by mutableStateOf(false)
    var canGoForward by mutableStateOf(false)
    var desktop by mutableStateOf(false)
    /** Schläft: Session geschlossen, Speicher frei; beim Öffnen wird die Adresse neu geladen */
    var asleep by mutableStateOf(false)
    var lastUsed = System.currentTimeMillis()
    val isHome get() = url.isEmpty() || url == "about:blank"
}

data class Visit(val url: String, val title: String, val time: Long)

/**
 * Tabs, Verlauf und die GeckoView-Delegates.
 * Verlauf und Tabs bleiben nur, wenn sie unter Datenschutz → Beim Beenden behalten an sind (sonst nur im Arbeitsspeicher).
 * Dialoge (alert, confirm, Auswahllisten, Berechtigungen) zeigt Prism als normale Android-Dialoge.
 */
class Browser(private val context: Context) {
    val tabs = mutableStateListOf<Tab>()
    private var currentIndex by mutableIntStateOf(0)
    val history = mutableStateListOf<Visit>()
    var fullScreen by mutableStateOf(false)
    /** Wird gesetzt, wenn ein Tab die Oberfläche braucht (Dialoge, Vollbild beenden) */
    var activityContext: Context? = null
    /** Android-Berechtigungen anfragen (Standort, Kamera, Mikrofon); kommt von der Activity */
    var requestAndroidPermissions: ((Array<String>, (Boolean) -> Unit) -> Unit)? = null

    private val historyFile = File(context.filesDir, "history.json")
    private val tabsFile = File(context.filesDir, "tabs.json")

    val tab: Tab? get() = tabs.getOrNull(currentIndex)

    var current: Int
        get() = currentIndex
        set(i) {
            tabs.getOrNull(currentIndex)?.let { if (!it.asleep) it.session.setActive(false); it.lastUsed = System.currentTimeMillis() }
            currentIndex = i.coerceIn(0, (tabs.size - 1).coerceAtLeast(0))
            tabs.getOrNull(currentIndex)?.let { wake(it); it.session.setActive(true); it.lastUsed = System.currentTimeMillis() }
            saveTabs()
        }

    init {
        if (settings.keepHistory) loadHistory() else historyFile.delete()
    }

    private fun sessionSettings(isPrivate: Boolean, desktop: Boolean) = GeckoSessionSettings.Builder()
        .usePrivateMode(isPrivate)
        .userAgentMode(if (desktop) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
        .viewportMode(if (desktop) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
        .suspendMediaWhenInactive(settings.suspendMedia)
        .build()

    fun newTab(url: String? = null, select: Boolean = true, isPrivate: Boolean = false): Tab {
        val desktop = settings.desktopDefault
        val session = GeckoSession(sessionSettings(isPrivate, desktop))
        val tab = Tab(session, isPrivate).also { it.desktop = desktop }
        attach(tab)
        session.open(PrismApp.runtime(context))
        tabs.add(tab)
        if (select) current = tabs.lastIndex
        if (url != null) load(tab, url)
        saveTabs()
        return tab
    }

    fun close(index: Int) {
        val tab = tabs.getOrNull(index) ?: return
        if (!tab.asleep) tab.session.close()
        tabs.removeAt(index)
        if (tabs.isEmpty()) newTab() else current = currentIndex.coerceAtMost(tabs.lastIndex)
        saveTabs()
    }

    fun closeAll() {
        for (t in tabs) if (!t.asleep) t.session.close()
        tabs.clear()
        currentIndex = 0
        newTab()
    }

    fun load(tab: Tab, input: String) {
        tab.url = toUrl(input)
        wake(tab)
        tab.session.loadUri(tab.url)
    }

    fun goHome(tab: Tab) {
        tab.url = ""
        tab.title = ""
        tab.session.loadUri("about:blank")
        saveTabs()
    }

    /** Desktop-Ansicht für einen Tab ein/aus (Menü), lädt die Seite neu */
    fun setDesktop(tab: Tab, on: Boolean) {
        tab.desktop = on
        tab.session.settings.setUserAgentMode(if (on) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
        tab.session.settings.setViewportMode(if (on) GeckoSessionSettings.VIEWPORT_MODE_DESKTOP else GeckoSessionSettings.VIEWPORT_MODE_MOBILE)
        if (!tab.isHome) tab.session.reload()
    }

    /* ---------- Schlafende Tabs (Leistung) ---------- */

    /** Tabs im Hintergrund, die länger nicht benutzt wurden, schlafen legen. Läuft jede Minute. */
    fun sleepIdle() {
        val minutes = settings.sleepAfter
        if (minutes <= 0) return
        val limit = System.currentTimeMillis() - minutes * 60_000L
        tabs.forEachIndexed { i, t ->
            if (i != currentIndex && !t.asleep && !t.isHome && !t.isPrivate && t.lastUsed < limit) {
                t.session.close()
                t.asleep = true
            }
        }
    }

    private fun wake(tab: Tab) {
        if (!tab.asleep) return
        val fresh = GeckoSession(sessionSettings(tab.isPrivate, tab.desktop))
        tab.session = fresh
        attach(tab)
        fresh.open(PrismApp.runtime(context))
        tab.asleep = false
        if (!tab.isHome) fresh.loadUri(tab.url)
    }

    /* ---------- Tabs und Verlauf behalten ---------- */

    /** Beim Start: Tabs vom letzten Mal (schlafend, bis man sie öffnet) */
    fun restoreTabs(): Boolean {
        if (!settings.keepTabs || !tabsFile.exists()) return false
        return try {
            val o = JSONObject(tabsFile.readText())
            val a = o.getJSONArray("tabs")
            for (i in 0 until a.length()) {
                val e = a.getJSONObject(i)
                val t = Tab(GeckoSession(sessionSettings(false, e.optBoolean("desktop"))))
                t.url = e.optString("url"); t.title = e.optString("title"); t.desktop = e.optBoolean("desktop")
                t.asleep = true
                tabs.add(t)
            }
            if (tabs.isEmpty()) return false
            current = o.optInt("current", 0)
            true
        } catch (e: Exception) { false }
    }

    private fun saveTabs() {
        if (!settings.keepTabs) { tabsFile.delete(); return }
        try {
            val a = JSONArray()
            tabs.filter { !it.isPrivate && !it.isHome }.forEach { a.put(JSONObject().put("url", it.url).put("title", it.title).put("desktop", it.desktop)) }
            val cur = tabs.getOrNull(currentIndex)?.let { c -> tabs.filter { !it.isPrivate && !it.isHome }.indexOf(c) } ?: 0
            tabsFile.writeText(JSONObject().put("tabs", a).put("current", cur.coerceAtLeast(0)).toString())
        } catch (e: Exception) { }
    }

    private fun loadHistory() {
        try {
            val a = JSONArray(historyFile.readText())
            for (i in 0 until a.length()) a.getJSONObject(i).let { history.add(Visit(it.optString("url"), it.optString("title"), it.optLong("time"))) }
        } catch (e: Exception) { }
    }

    private fun saveHistory() {
        if (!settings.keepHistory) return
        try {
            historyFile.writeText(JSONArray(history.map { JSONObject().put("url", it.url).put("title", it.title).put("time", it.time) }).toString())
        } catch (e: Exception) { }
    }

    /** Einen Eintrag aus dem Verlauf entfernen (Verlauf im Menü, ✕) */
    fun removeHistory(visit: Visit) {
        history.remove(visit)
        if (history.isEmpty()) historyFile.delete() else saveHistory()
    }

    fun clearHistory() {
        history.clear()
        historyFile.delete()
    }

    /** Beim Schliessen: nicht Behaltenes löschen */
    fun forgetOnClose() {
        if (!settings.keepHistory) historyFile.delete()
        if (!settings.keepTabs) tabsFile.delete()
    }

    private fun attach(tab: Tab) {
        val s = tab.session
        s.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, perms: List<GeckoSession.PermissionDelegate.ContentPermission>, hasUserGesture: Boolean) {
                tab.url = if (url == null || url == "about:blank") "" else url
            }
            override fun onCanGoBack(session: GeckoSession, canGoBack: Boolean) { tab.canGoBack = canGoBack }
            override fun onCanGoForward(session: GeckoSession, canGoForward: Boolean) { tab.canGoForward = canGoForward }
            // Links mit target=_blank: neuer Tab (privat bleibt privat)
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession> {
                val fresh = GeckoSession(sessionSettings(tab.isPrivate, tab.desktop))
                val t = Tab(fresh, tab.isPrivate).also { it.desktop = tab.desktop }
                attach(t)
                t.url = uri
                tabs.add(t)
                current = tabs.lastIndex
                return GeckoResult.fromValue(fresh)
            }
        }
        s.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onProgressChange(session: GeckoSession, progress: Int) { tab.progress = progress }
            override fun onPageStop(session: GeckoSession, success: Boolean) {
                tab.progress = 100
                if (success && !tab.isHome && !tab.isPrivate) {
                    history.removeAll { it.url == tab.url }
                    history.add(0, Visit(tab.url, tab.title.ifBlank { tab.url }, System.currentTimeMillis()))
                    if (history.size > 500) history.removeAt(history.lastIndex)
                    saveHistory()
                    saveTabs()
                }
            }
        }
        s.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) { tab.title = title ?: "" }
            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) { this@Browser.fullScreen = fullScreen }
            override fun onCloseRequest(session: GeckoSession) { close(tabs.indexOf(tab)) }
            override fun onExternalResponse(session: GeckoSession, response: WebResponse) { download(response) }
        }
        s.promptDelegate = Prompts()
        s.permissionDelegate = Permissions()
    }

    /* ---------- Downloads ---------- */

    /** Downloads übernimmt Android (Benachrichtigung, Ordner „Downloads“); auf Wunsch mit Rückfrage */
    private fun download(response: WebResponse) {
        fun header(n: String) = response.headers.entries.firstOrNull { it.key.equals(n, ignoreCase = true) }?.value
        val disposition = header("Content-Disposition")
        val type = header("Content-Type")
        val name = URLUtil.guessFileName(response.uri, disposition, type)
        val length = header("Content-Length")?.trim()?.toLongOrNull() ?: -1L
        val ranges = header("Accept-Ranges")?.contains("bytes", ignoreCase = true) == true
        val go = {
            if (Downloader.supported) {
                askNotifications()
                Downloader.start(response.uri, name, type, length, ranges, response.body)
            } else {
                try { response.body?.close() } catch (e: Exception) { }
                enqueue(response.uri, name, type)
            }
        }
        val c = activityContext
        if (settings.askDownload && c != null) {
            var started = false
            AlertDialog.Builder(c).setTitle(t("Download file?", "Datei herunterladen?")).setMessage(name)
                .setPositiveButton(t("Download", "Herunterladen")) { _, _ -> started = true; go() }
                .setNegativeButton(android.R.string.cancel, null)
                .setOnDismissListener { if (!started) try { response.body?.close() } catch (e: Exception) { } }
                .show()
        } else go()
    }

    /** Fortschritt in der Benachrichtigung braucht ab Android 13 eine Erlaubnis (einmal fragen) */
    private fun askNotifications() {
        if (android.os.Build.VERSION.SDK_INT < 33) return
        val perm = android.Manifest.permission.POST_NOTIFICATIONS
        if (context.checkSelfPermission(perm) == android.content.pm.PackageManager.PERMISSION_GRANTED) return
        requestAndroidPermissions?.invoke(arrayOf(perm)) { }
    }

    /** Android 8–9: über den DownloadManager (Prisms eigener Download braucht Android 10) */
    private fun enqueue(url: String, name: String, type: String?) {
        try {
            val request = DownloadManager.Request(Uri.parse(url))
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
                .setTitle(name)
            if (type != null) request.setMimeType(type)
            (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            Toast.makeText(context, t("Downloading $name", "Lade $name herunter"), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(context, t("Download failed", "Download fehlgeschlagen"), Toast.LENGTH_SHORT).show()
        }
    }

    /* ---------- Website-Berechtigungen (Einstellungen → Websites) ---------- */

    private fun host(uri: String?) = uri?.let { Uri.parse(it).host } ?: ""

    /** Fragt mit einem Dialog; ohne Oberfläche = ablehnen */
    private fun ask(title: String, site: String, done: (Boolean) -> Unit) {
        val c = activityContext ?: return done(false)
        var answered = false
        AlertDialog.Builder(c).setTitle(title).setMessage(site)
            .setPositiveButton(t("Allow", "Erlauben")) { _, _ -> answered = true; done(true) }
            .setNegativeButton(t("Block", "Blockieren")) { _, _ -> answered = true; done(false) }
            .setOnDismissListener { if (!answered) done(false) }.show()
    }

    private inner class Permissions : PermissionDelegate {
        override fun onAndroidPermissionsRequest(session: GeckoSession, permissions: Array<String>?, callback: PermissionDelegate.Callback) {
            val req = requestAndroidPermissions
            if (permissions == null || req == null) { callback.reject(); return }
            // In Prism blockiert: Android gar nicht erst fragen lassen
            val blocked = (android.Manifest.permission.CAMERA in permissions && settings.permCamera != "ask") ||
                (android.Manifest.permission.RECORD_AUDIO in permissions && settings.permMicrophone != "ask")
            if (blocked) { callback.reject(); return }
            req(permissions) { ok -> if (ok) callback.grant() else callback.reject() }
        }

        override fun onContentPermissionRequest(session: GeckoSession, perm: ContentPermission): GeckoResult<Int> {
            val site = host(perm.uri)
            fun decide(setting: String, title: String): GeckoResult<Int> {
                if (setting != "ask") return GeckoResult.fromValue(ContentPermission.VALUE_DENY)
                val r = GeckoResult<Int>()
                ask(title, site) { ok -> r.complete(if (ok) ContentPermission.VALUE_ALLOW else ContentPermission.VALUE_DENY) }
                return r
            }
            return when (perm.permission) {
                PermissionDelegate.PERMISSION_GEOLOCATION -> decide(settings.permLocation, t("Share your location?", "Standort teilen?"))
                PermissionDelegate.PERMISSION_DESKTOP_NOTIFICATION -> GeckoResult.fromValue(ContentPermission.VALUE_DENY)
                PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE ->
                    GeckoResult.fromValue(if (settings.autoplay == "allow") ContentPermission.VALUE_ALLOW else ContentPermission.VALUE_DENY)
                PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE ->
                    GeckoResult.fromValue(if (settings.autoplay == "block-all") ContentPermission.VALUE_DENY else ContentPermission.VALUE_ALLOW)
                PermissionDelegate.PERMISSION_PERSISTENT_STORAGE -> GeckoResult.fromValue(ContentPermission.VALUE_ALLOW)
                PermissionDelegate.PERMISSION_MEDIA_KEY_SYSTEM_ACCESS -> decide("ask", t("Play protected video (DRM)?", "Geschützte Videos (DRM) abspielen?"))
                PermissionDelegate.PERMISSION_STORAGE_ACCESS -> decide("ask", t("Allow this site to use its login here?", "Dieser Website hier die Anmeldung erlauben?"))
                else -> GeckoResult.fromValue(ContentPermission.VALUE_DENY)
            }
        }

        override fun onMediaPermissionRequest(
            session: GeckoSession, uri: String,
            video: Array<PermissionDelegate.MediaSource>?, audio: Array<PermissionDelegate.MediaSource>?,
            callback: PermissionDelegate.MediaCallback,
        ) {
            // Hat Android Nein gesagt, fragt Prism nicht noch einmal
            fun allowed(p: String) = activityContext?.checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED
            val wantVideo = !video.isNullOrEmpty() && settings.permCamera == "ask" && allowed(android.Manifest.permission.CAMERA)
            val wantAudio = !audio.isNullOrEmpty() && settings.permMicrophone == "ask" && allowed(android.Manifest.permission.RECORD_AUDIO)
            if (!wantVideo && !wantAudio) { callback.reject(); return }
            val what = when {
                wantVideo && wantAudio -> t("Use camera and microphone?", "Kamera und Mikrofon verwenden?")
                wantVideo -> t("Use the camera?", "Kamera verwenden?")
                else -> t("Use the microphone?", "Mikrofon verwenden?")
            }
            ask(what, host(uri)) { ok ->
                if (ok) callback.grant(if (wantVideo) video!!.first().id else null, if (wantAudio) audio!!.first().id else null)
                else callback.reject()
            }
        }
    }

    /** alert(), confirm(), prompt() und Auswahllisten (<select>) */
    private inner class Prompts : PromptDelegate {
        private fun ctx() = activityContext

        override fun onAlertPrompt(session: GeckoSession, prompt: PromptDelegate.AlertPrompt): GeckoResult<PromptDelegate.PromptResponse> {
            val c = ctx() ?: return GeckoResult.fromValue(prompt.dismiss())
            val result = GeckoResult<PromptDelegate.PromptResponse>()
            AlertDialog.Builder(c).setTitle(prompt.title).setMessage(prompt.message)
                .setPositiveButton(android.R.string.ok, null)
                .setOnDismissListener { result.complete(prompt.dismiss()) }.show()
            return result
        }

        override fun onButtonPrompt(session: GeckoSession, prompt: PromptDelegate.ButtonPrompt): GeckoResult<PromptDelegate.PromptResponse> {
            val c = ctx() ?: return GeckoResult.fromValue(prompt.dismiss())
            val result = GeckoResult<PromptDelegate.PromptResponse>()
            AlertDialog.Builder(c).setTitle(prompt.title).setMessage(prompt.message)
                .setPositiveButton(android.R.string.ok) { _, _ -> result.complete(prompt.confirm(PromptDelegate.ButtonPrompt.Type.POSITIVE)) }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.complete(prompt.confirm(PromptDelegate.ButtonPrompt.Type.NEGATIVE)) }
                .setOnCancelListener { result.complete(prompt.dismiss()) }.show()
            return result
        }

        override fun onTextPrompt(session: GeckoSession, prompt: PromptDelegate.TextPrompt): GeckoResult<PromptDelegate.PromptResponse> {
            val c = ctx() ?: return GeckoResult.fromValue(prompt.dismiss())
            val result = GeckoResult<PromptDelegate.PromptResponse>()
            val input = EditText(c).apply { setText(prompt.defaultValue ?: "") }
            AlertDialog.Builder(c).setTitle(prompt.title).setMessage(prompt.message).setView(input)
                .setPositiveButton(android.R.string.ok) { _, _ -> result.complete(prompt.confirm(input.text.toString())) }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.complete(prompt.dismiss()) }
                .setOnCancelListener { result.complete(prompt.dismiss()) }.show()
            return result
        }

        override fun onChoicePrompt(session: GeckoSession, prompt: PromptDelegate.ChoicePrompt): GeckoResult<PromptDelegate.PromptResponse> {
            val c = ctx() ?: return GeckoResult.fromValue(prompt.dismiss())
            // Gruppen (<optgroup>) flach machen
            val flat = mutableListOf<PromptDelegate.ChoicePrompt.Choice>()
            fun walk(list: Array<PromptDelegate.ChoicePrompt.Choice>) {
                for (ch in list) if (ch.items != null) walk(ch.items!!) else if (!ch.separator) flat.add(ch)
            }
            walk(prompt.choices)
            val labels = flat.map { it.label }.toTypedArray()
            val result = GeckoResult<PromptDelegate.PromptResponse>()
            val dialog = AlertDialog.Builder(c).setTitle(prompt.title)
            if (prompt.type == PromptDelegate.ChoicePrompt.Type.MULTIPLE) {
                val checked = flat.map { it.selected }.toBooleanArray()
                dialog.setMultiChoiceItems(labels, checked) { _, i, on -> checked[i] = on }
                    .setPositiveButton(android.R.string.ok) { _, _ ->
                        result.complete(prompt.confirm(flat.filterIndexed { i, _ -> checked[i] }.toTypedArray()))
                    }
            } else {
                dialog.setItems(labels) { _, i -> result.complete(prompt.confirm(flat[i])) }
            }
            dialog.setOnCancelListener { result.complete(prompt.dismiss()) }.show()
            return result
        }
    }

    companion object {
        private val LOCAL = Regex("^(localhost|(\\d{1,3}\\.){3}\\d{1,3})(:\\d{1,5})?([/?#]\\S*)?$", RegexOption.IGNORE_CASE)

        /** Eingabe → Adresse: URL wie sie ist, sonst eine Suche mit der gewählten Suchmaschine */
        fun toUrl(input: String): String {
            val s = input.trim()
            if (s.isEmpty()) return "about:blank"
            if (Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(s) || s.startsWith("about:")) return s
            // Geräte im eigenen Netz (Router, NAS, localhost) nie an die Suchmaschine schicken; sie haben meist kein HTTPS
            if (LOCAL.matches(s)) return "http://$s"
            if (!s.contains(' ') && Regex("^[^/?#@]+\\.[a-zA-Z]{2,}(:\\d{1,5})?([/?#].*)?$").matches(s)) return "https://$s"
            return (if (settingsReady()) settings.searchUrl else ENGINES[0].third + "%s").replace("%s", Uri.encode(s))
        }
    }
}
