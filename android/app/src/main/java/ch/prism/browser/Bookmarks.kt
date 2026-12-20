package ch.prism.browser

import android.content.Context
import android.text.Html
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Lesezeichen (url != null) oder Ordner (children != null) */
class BNode(val id: String, var title: String, val url: String? = null, val children: MutableList<BNode>? = null) {
    val isFolder get() = children != null
}

/**
 * Lesezeichen der Handy-App: ein Baum mit Ordnern, gespeichert als JSON in filesDir (bleibt auf dem Gerät).
 * `version` ist ein Compose-State, der bei jeder Änderung hochzählt: Wer ihn liest, wird neu gezeichnet.
 */
class Bookmarks(context: Context) {
    private val file = File(context.filesDir, "bookmarks.json")
    val root = BNode("root", "", children = mutableListOf())
    var version by mutableIntStateOf(0)
        private set

    init { load() }

    private fun newId() = UUID.randomUUID().toString().substring(0, 12)

    fun find(id: String, node: BNode = root): BNode? {
        if (node.id == id) return node
        for (c in node.children ?: return null) find(id, c)?.let { return it }
        return null
    }

    fun parentOf(id: String, node: BNode = root): BNode? {
        for (c in node.children ?: return null) {
            if (c.id == id) return node
            parentOf(id, c)?.let { return it }
        }
        return null
    }

    private fun all(node: BNode = root): Sequence<BNode> = sequence {
        for (c in node.children ?: emptyList()) { yield(c); yieldAll(all(c)) }
    }

    fun byUrl(url: String): BNode? = all().firstOrNull { it.url == url }

    /** Für Vorschläge in der Adressleiste: Lesezeichen, deren Name oder Adresse den Text enthält */
    fun search(q: String, limit: Int = 4): List<BNode> =
        all().filter { it.url != null && (it.title.contains(q, true) || it.url.contains(q, true)) }.take(limit).toList()

    /** Für den Stern im Menü: setzt oder entfernt ein Lesezeichen. Gibt true zurück, wenn es jetzt eins ist. */
    fun toggle(url: String, title: String): Boolean {
        val existing = byUrl(url)
        if (existing != null) { remove(existing.id); return false }
        root.children!!.add(0, BNode(newId(), title.ifBlank { url }, url = url))
        changed()
        return true
    }

    fun newFolder(title: String, parentId: String = "root") {
        (find(parentId)?.children ?: root.children!!).add(BNode(newId(), title, children = mutableListOf()))
        changed()
    }

    fun rename(id: String, title: String) {
        find(id)?.title = title
        changed()
    }

    fun remove(id: String) {
        parentOf(id)?.children?.removeAll { it.id == id }
        // Was auf der Startseite ausgewählt war, fällt weg (auch alles im gelöschten Ordner)
        val alive = settings.homeBookmarks.filter { find(it) != null }
        if (alive.size != settings.homeBookmarks.size) settings.homeBookmarks = alive
        changed()
    }

    /** In einen anderen Ordner verschieben (nie in sich selbst oder einen eigenen Unterordner) */
    fun move(id: String, targetId: String) {
        val node = find(id) ?: return
        if (find(targetId, node) != null) return
        val target = find(targetId)?.children ?: return
        parentOf(id)?.children?.remove(node)
        target.add(node)
        changed()
    }

    /** Alle Ordner mit Einrückung, für „Verschieben nach …“ */
    fun folders(): List<Pair<BNode, Int>> {
        val out = mutableListOf(root to 0)
        fun walk(n: BNode, depth: Int) { for (c in n.children ?: return) if (c.isFolder) { out.add(c to depth); walk(c, depth + 1) } }
        walk(root, 1)
        return out
    }

    /**
     * HTML-Export aus jedem Browser (Netscape-Format: <DL>, <DT><H3>Ordner</H3>, <DT><A HREF>).
     * Alles kommt in einen neuen Ordner „Imported“. Gibt die Anzahl Lesezeichen zurück.
     */
    fun importHtml(html: String): Int {
        val target = BNode(newId(), t("Imported", "Importiert"), children = mutableListOf())
        val stack = ArrayDeque<BNode>()
        var pending: BNode? = null
        var count = 0
        val token = Regex("""<h3[^>]*>(.*?)</h3>|<a\s[^>]*?href\s*=\s*"([^"]*)"[^>]*>(.*?)</a>|<dl[^>]*>|</dl>""", setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL))
        for (m in token.findAll(html)) {
            val tag = m.value.take(4).lowercase()
            val current = stack.lastOrNull() ?: target
            when {
                tag.startsWith("<h3") -> {
                    val folder = BNode(newId(), decode(m.groupValues[1]), children = mutableListOf())
                    current.children!!.add(folder)
                    pending = folder
                }
                tag.startsWith("<a") -> {
                    val href = decode(m.groupValues[2])
                    if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(href)) {
                        current.children!!.add(BNode(newId(), decode(m.groupValues[3]).ifBlank { href }, url = href))
                        count++
                    }
                }
                tag.startsWith("<dl") -> { stack.addLast(pending ?: current); pending = null }
                tag.startsWith("</dl") -> if (stack.isNotEmpty()) stack.removeLast()
            }
        }
        if (count > 0) {
            // Firefox und Chrome legen eine Hülle wie „Bookmarks“ an: einen einzigen Ordner ohne Lesezeichen daneben auspacken
            val only = target.children!!.singleOrNull()
            if (only != null && only.isFolder) target.children!!.apply { val inner = only.children!!.toList(); clear(); addAll(inner) }
            root.children!!.add(target)
            changed()
        }
        return count
    }

    private fun decode(s: String) = Html.fromHtml(s, Html.FROM_HTML_MODE_LEGACY).toString().trim()

    private fun changed() {
        version++
        save()
    }

    private fun toJson(n: BNode): JSONObject = JSONObject().put("id", n.id).put("title", n.title).apply {
        if (n.url != null) put("url", n.url)
        if (n.children != null) put("children", JSONArray(n.children.map(::toJson)))
    }

    private fun fromJson(o: JSONObject): BNode {
        val kids = o.optJSONArray("children")
        return BNode(o.optString("id", newId()), o.optString("title"), url = o.optString("url").ifBlank { null },
            children = kids?.let { a -> (0 until a.length()).map { fromJson(a.getJSONObject(it)) }.toMutableList() })
    }

    private fun save() {
        try {
            val tmp = File(file.parentFile, "bookmarks.json.tmp")
            tmp.writeText(JSONArray(root.children!!.map(::toJson)).toString())
            tmp.renameTo(file)
        } catch (e: Exception) { /* Speicher voll o. Ä.: im Speicher bleibt alles */ }
    }

    /** Für die Sicherung: alle Lesezeichen als JSON */
    fun exportJson(): JSONArray = JSONArray(root.children!!.map(::toJson))

    /** Aus einer Sicherung: ersetzt alle Lesezeichen */
    fun importJson(a: JSONArray) {
        root.children!!.clear()
        root.children.addAll((0 until a.length()).map { fromJson(a.getJSONObject(it)) })
        changed()
    }

    private fun load() {
        try {
            if (!file.exists()) return
            val a = JSONArray(file.readText())
            root.children!!.addAll((0 until a.length()).map { fromJson(a.getJSONObject(it)) })
        } catch (e: Exception) { /* kaputte Datei: leer anfangen */ }
    }
}
