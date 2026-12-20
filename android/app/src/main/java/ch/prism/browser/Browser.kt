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

/** Ein Tab: eine GeckoSession plus das, was die Oberfläche anzeigt */
class Tab(val session: GeckoSession) {
    var url by mutableStateOf("")
    var title by mutableStateOf("")
    var progress by mutableIntStateOf(100)
    var canGoBack by mutableStateOf(false)
    var canGoForward by mutableStateOf(false)
    val isHome get() = url.isEmpty() || url == "about:blank"
}

data class Visit(val url: String, val title: String, val time: Long)

/**
 * Tabs, Verlauf (nur im Arbeitsspeicher: weg, wenn Prism beendet wird) und die GeckoView-Delegates.
 * Dialoge (alert, confirm, Auswahllisten) zeigt Prism als normale Android-Dialoge.
 */
class Browser(private val context: Context) {
    val tabs = mutableStateListOf<Tab>()
    var current by mutableIntStateOf(0)
    val history = mutableStateListOf<Visit>()
    var fullScreen by mutableStateOf(false)
    /** Wird gesetzt, wenn ein Tab die Oberfläche braucht (z. B. Vollbild beenden) */
    var activityContext: Context? = null

    val tab: Tab? get() = tabs.getOrNull(current)

    fun newTab(url: String? = null, select: Boolean = true): Tab {
        val session = GeckoSession(GeckoSessionSettings.Builder().usePrivateMode(false).build())
        val tab = Tab(session)
        attach(tab)
        session.open(PrismApp.runtime(context))
        tabs.add(tab)
        if (select) current = tabs.lastIndex
        if (url != null) load(tab, url)
        return tab
    }

    fun close(index: Int) {
        val tab = tabs.getOrNull(index) ?: return
        tab.session.close()
        tabs.removeAt(index)
        if (tabs.isEmpty()) newTab() else current = current.coerceAtMost(tabs.lastIndex)
    }

    fun load(tab: Tab, input: String) {
        tab.url = toUrl(input)
        tab.session.loadUri(tab.url)
    }

    fun goHome(tab: Tab) {
        tab.url = ""
        tab.title = ""
        tab.session.loadUri("about:blank")
    }

    private fun attach(tab: Tab) {
        val s = tab.session
        s.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, perms: List<GeckoSession.PermissionDelegate.ContentPermission>, hasUserGesture: Boolean) {
                tab.url = if (url == null || url == "about:blank") "" else url
            }
            override fun onCanGoBack(session: GeckoSession, canGoBack: Boolean) { tab.canGoBack = canGoBack }
            override fun onCanGoForward(session: GeckoSession, canGoForward: Boolean) { tab.canGoForward = canGoForward }
            // Links mit target=_blank: neuer Tab
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession> {
                val fresh = GeckoSession(GeckoSessionSettings.Builder().usePrivateMode(false).build())
                val t = Tab(fresh)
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
                if (success && !tab.isHome) {
                    history.removeAll { it.url == tab.url }
                    history.add(0, Visit(tab.url, tab.title.ifBlank { tab.url }, System.currentTimeMillis()))
                    if (history.size > 500) history.removeAt(history.lastIndex)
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
    }

    /** Downloads übernimmt Android (Benachrichtigung, Ordner „Downloads“) */
    private fun download(response: WebResponse) {
        try {
            val uri = Uri.parse(response.uri)
            val disposition = response.headers["Content-Disposition"] ?: response.headers["content-disposition"]
            val type = response.headers["Content-Type"] ?: response.headers["content-type"]
            val name = URLUtil.guessFileName(response.uri, disposition, type)
            val request = DownloadManager.Request(uri)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            if (type != null) request.setMimeType(type)
            (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
            Toast.makeText(context, t("Downloading $name", "Lade $name herunter"), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(context, t("Download failed", "Download fehlgeschlagen"), Toast.LENGTH_SHORT).show()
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
        /** Eingabe → Adresse: URL wie sie ist, sonst eine Suche mit der gewählten Suchmaschine */
        fun toUrl(input: String): String {
            val s = input.trim()
            if (s.isEmpty()) return "about:blank"
            if (Regex("^[a-zA-Z][a-zA-Z0-9+.-]*://").containsMatchIn(s) || s.startsWith("about:")) return s
            if (!s.contains(' ') && Regex("^[^/]+\\.[a-zA-Z]{2,}(/.*)?$").matches(s)) return "https://$s"
            return (if (settingsReady()) settings.searchUrl else ENGINES[0].third) + Uri.encode(s)
        }
    }
}
