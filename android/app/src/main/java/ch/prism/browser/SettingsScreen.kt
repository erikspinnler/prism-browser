package ch.prism.browser

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Was die Einstellungen von der Activity brauchen (Android-Dialoge, GeckoView) */
interface SettingsHost {
    fun isDefault(): Boolean
    fun makeDefault()
    fun importBookmarks()
    fun clearNow()
    fun applyRuntime()
    fun versionName(): String
    /** uBlock Origin: Zustand abfragen (installiert, aktiv), installieren, ein/aus, entfernen */
    fun adblockState(done: (installed: Boolean, enabled: Boolean) -> Unit)
    fun adblockInstall(done: () -> Unit)
    fun adblockSetEnabled(on: Boolean, done: () -> Unit)
    fun adblockRemove(done: () -> Unit)
}

private val PAGES = listOf("appearance", "home", "bookmarks", "search", "privacy", "adblock", "language", "about")

private fun pageTitle(id: String) = when (id) {
    "appearance" -> t("Appearance", "Aussehen")
    "home" -> t("Start page", "Startseite")
    "bookmarks" -> t("Bookmarks", "Lesezeichen")
    "search" -> t("Search", "Suche")
    "privacy" -> t("Privacy", "Datenschutz")
    "adblock" -> t("Ad blocker", "Werbeblocker")
    "language" -> t("Language", "Sprache")
    else -> t("Default browser & about", "Standardbrowser & Info")
}

private fun pageHint(id: String) = when (id) {
    "appearance" -> t("Theme and accent color", "Theme und Akzentfarbe")
    "home" -> t("Clock, greeting, search, shortcuts, order", "Uhr, Begrüssung, Suche, Kacheln, Reihenfolge")
    "bookmarks" -> t("Folders, import, show on the start page", "Ordner, Import, auf der Startseite zeigen")
    "search" -> t("Search engine", "Suchmaschine")
    "privacy" -> t("Null, Normal or Ultra, tracking protection", "Null, Normal oder Ultra, Tracking-Schutz")
    "adblock" -> "uBlock Origin"
    "language" -> t("System, English or German", "System, Englisch oder Deutsch")
    else -> t("Version, default browser", "Version, Standardbrowser")
}

@Composable
fun SettingsScreen(host: SettingsHost, onClose: () -> Unit) {
    var page by remember { mutableStateOf<String?>(null) }
    BackHandler { if (page != null) page = null else onClose() }
    val theme = currentTheme()
    Column(Modifier.fillMaxSize().background(theme.base).systemBarsPadding()) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = { if (page != null) page = null else onClose() }) { Text("←", color = C.text, fontSize = 20.sp) }
            Text(page?.let(::pageTitle) ?: t("Settings", "Einstellungen"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium)
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (page) {
                null -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp)) {
                    items(PAGES) { id -> NavRow(pageTitle(id), pageHint(id)) { page = id } }
                }
                "appearance" -> AppearancePage()
                "home" -> HomePage()
                "bookmarks" -> BookmarksPage(host)
                "search" -> SearchPage()
                "privacy" -> PrivacyPage(host)
                "adblock" -> AdblockPage(host)
                "language" -> LanguagePage(host)
                else -> AboutPage(host)
            }
        }
    }
}

/* ---------- Bausteine ---------- */

@Composable
private fun NavRow(title: String, hint: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 2.dp).clip(RoundedCornerShape(14.dp)).clickable(onClick = onClick)
            .background(C.surface).padding(horizontal = 16.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, color = C.text, fontSize = 16.sp)
            Text(hint, color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Text("›", color = C.muted, fontSize = 22.sp)
    }
}

@Composable
private fun PageColumn(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp), content = content)
}

@Composable
private fun GroupTitle(text: String) {
    Text(text, color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(start = 4.dp, top = 16.dp, bottom = 6.dp))
}

@Composable
private fun Panel(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(C.surface), content = content)
}

@Composable
private fun SwitchRow(label: String, checked: Boolean, hint: String? = null, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable { onChange(!checked) }.padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, color = C.text, fontSize = 15.sp)
            if (hint != null) Text(hint, color = C.muted, fontSize = 12.sp)
        }
        Switch(checked = checked, onCheckedChange = onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = C.accent, checkedThumbColor = C.base, uncheckedTrackColor = C.hairline, uncheckedBorderColor = C.muted, uncheckedThumbColor = C.muted))
    }
}

/** Auswahl aus wenigen Werten nebeneinander (wie die Segmente am PC) */
@Composable
private fun Segments(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp).clip(RoundedCornerShape(10.dp)).background(C.hairline).padding(3.dp)) {
        for ((value, label) in options) {
            val on = value == selected
            Box(
                Modifier.weight(1f).height(36.dp).clip(RoundedCornerShape(8.dp)).background(if (on) C.base else Color.Transparent).clickable { onSelect(value) },
                contentAlignment = Alignment.Center,
            ) { Text(label, color = if (on) C.text else C.muted, fontSize = 14.sp, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal) }
        }
    }
}

@Composable
private fun RadioRow(label: String, selected: Boolean, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 8.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        RadioButton(selected = selected, onClick = onClick, colors = RadioButtonDefaults.colors(selectedColor = C.accent, unselectedColor = C.muted))
        Text(label, color = C.text, fontSize = 15.sp)
    }
}

@Composable
private fun ActionRow(label: String, color: Color = C.accent, onClick: () -> Unit) {
    Text(label, color = color, fontSize = 15.sp, modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 14.dp))
}

@Composable
private fun Line() = HorizontalDivider(color = C.hairline)

/** Kleines Textfeld-Dialogfenster (Name, Adresse …) */
@Composable
fun TextDialog(title: String, fields: List<Pair<String, String>>, onDismiss: () -> Unit, onConfirm: (List<String>) -> Unit) {
    val values = remember { fields.map { mutableStateOf(it.second) } }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = C.surface,
        title = { Text(title, color = C.text) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                fields.forEachIndexed { i, (label, _) ->
                    OutlinedTextField(value = values[i].value, onValueChange = { values[i].value = it }, label = { Text(label) }, singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(focusedTextColor = C.text, unfocusedTextColor = C.text, focusedBorderColor = C.accent, cursorColor = C.accent, focusedLabelColor = C.accent))
                }
            }
        },
        confirmButton = { TextButton(onClick = { onConfirm(values.map { it.value.trim() }) }) { Text(t("Save", "Speichern"), color = C.accent) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
    )
}

/* ---------- Aussehen ---------- */

@Composable
private fun AppearancePage() = PageColumn {
    GroupTitle("Theme")
    THEMES.chunked(2).forEach { row ->
        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { th ->
                val on = settings.theme == th.id
                Column(
                    Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).border(if (on) 2.dp else 1.dp, if (on) th.accent else C.hairline, RoundedCornerShape(14.dp))
                        .clickable { settings.theme = th.id },
                ) {
                    Box(Modifier.fillMaxWidth().height(84.dp).themeBackdrop(th), contentAlignment = Alignment.Center) {
                        Text("12:30", color = th.text, fontSize = 22.sp, fontWeight = FontWeight.Light)
                    }
                    Row(Modifier.background(th.surface).fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(10.dp).clip(CircleShape).background(th.accent))
                        Spacer(Modifier.width(8.dp))
                        Text(th.name, color = th.text, fontSize = 14.sp)
                    }
                }
            }
            if (row.size == 1) Spacer(Modifier.weight(1f))
        }
    }
    GroupTitle(t("Accent color", "Akzentfarbe"))
    Panel {
        Row(Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            ACCENTS.forEach { hex ->
                val col = parseHex(hex)!!
                val on = settings.accent.equals(hex, ignoreCase = true)
                Box(Modifier.size(28.dp).clip(CircleShape).background(col).border(if (on) 2.dp else 0.dp, C.text, CircleShape).clickable { settings.accent = hex })
            }
        }
        Line()
        ActionRow(t("Use the theme's color", "Farbe des Themes verwenden"), if (settings.accent.isBlank()) C.muted else C.accent) { settings.accent = "" }
    }
}

/* ---------- Startseite ---------- */

private fun elementName(id: String) = when (id) {
    "clock" -> t("Clock", "Uhr")
    "greeting" -> t("Greeting", "Begrüssung")
    "search" -> t("Search bar", "Suchleiste")
    "shortcuts" -> t("Shortcuts", "Kacheln")
    else -> t("Bookmarks", "Lesezeichen")
}

@Composable
private fun HomePage() {
    var edit by remember { mutableStateOf<Int?>(null) } // Index, -1 = neu
    var nameDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("Show", "Anzeigen"))
        Panel {
            SwitchRow(t("Clock", "Uhr"), settings.showClock) { settings.showClock = it }
            SwitchRow(t("Date", "Datum"), settings.showDate) { settings.showDate = it }
            SwitchRow(t("Greeting", "Begrüssung"), settings.showGreeting) { settings.showGreeting = it }
            Row(Modifier.fillMaxWidth().clickable { nameDialog = true }.padding(horizontal = 16.dp, vertical = 14.dp)) {
                Text(t("Your name", "Dein Name"), color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
                Text(settings.greetingName.ifBlank { t("None", "Keiner") }, color = C.muted, fontSize = 15.sp)
            }
            SwitchRow(t("Search bar", "Suchleiste"), settings.showSearch) { settings.showSearch = it }
            SwitchRow(t("Shortcuts", "Kacheln"), settings.showShortcuts) { settings.showShortcuts = it }
            SwitchRow(t("Bookmarks", "Lesezeichen"), settings.showBookmarks, t("Choose them under Bookmarks", "Unter „Lesezeichen“ auswählen")) { settings.showBookmarks = it }
        }

        GroupTitle(t("Arrangement", "Anordnung"))
        Panel {
            Segments(listOf("top" to t("Top", "Oben"), "center" to t("Center", "Mitte"), "bottom" to t("Bottom", "Unten")), settings.position) { settings.position = it }
            Line()
            val order = settings.order
            order.forEachIndexed { i, id ->
                Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("${i + 1}", color = C.muted, fontSize = 13.sp, modifier = Modifier.width(24.dp))
                    Text(elementName(id), color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
                    TextButton(enabled = i > 0, onClick = { settings.order = order.toMutableList().apply { add(i - 1, removeAt(i)) } }) { Text("↑", fontSize = 18.sp) }
                    TextButton(enabled = i < order.lastIndex, onClick = { settings.order = order.toMutableList().apply { add(i + 1, removeAt(i)) } }) { Text("↓", fontSize = 18.sp) }
                }
            }
        }

        GroupTitle(t("Shortcuts", "Kacheln"))
        Panel {
            settings.shortcuts.forEachIndexed { i, s ->
                Row(Modifier.fillMaxWidth().clickable { edit = i }.padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.name, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(s.url, color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    TextButton(onClick = { settings.shortcuts = settings.shortcuts.filterIndexed { j, _ -> j != i } }) { Text("✕", color = C.muted) }
                }
            }
            if (settings.shortcuts.isNotEmpty()) Line()
            ActionRow(t("Add shortcut", "Kachel hinzufügen")) { edit = -1 }
        }
    }

    edit?.let { i ->
        val cur = settings.shortcuts.getOrNull(i)
        TextDialog(
            if (cur == null) t("New shortcut", "Neue Kachel") else t("Edit shortcut", "Kachel bearbeiten"),
            listOf(t("Name", "Name") to (cur?.name ?: ""), t("Address", "Adresse") to (cur?.url ?: "https://")),
            onDismiss = { edit = null },
        ) { (name, url) ->
            val fixed = Browser.toUrl(url)
            if (fixed.startsWith("http")) {
                val item = Shortcut(name.ifBlank { android.net.Uri.parse(fixed).host ?: fixed }, fixed)
                settings.shortcuts = if (cur == null) settings.shortcuts + item else settings.shortcuts.mapIndexed { j, s -> if (j == i) item else s }
            }
            edit = null
        }
    }
    if (nameDialog) {
        TextDialog(t("Your name", "Dein Name"), listOf(t("Name for the greeting", "Name für die Begrüssung") to settings.greetingName), onDismiss = { nameDialog = false }) { (name) ->
            settings.greetingName = name.take(40)
            nameDialog = false
        }
    }
}

/* ---------- Lesezeichen ---------- */

@Composable
private fun BookmarksPage(host: SettingsHost) {
    @Suppress("UNUSED_VARIABLE") val v = bookmarks.version // neu zeichnen, wenn sich etwas ändert
    val open = remember { mutableStateListOf<String>() }
    var rename by remember { mutableStateOf<BNode?>(null) }
    var moving by remember { mutableStateOf<BNode?>(null) }
    var newFolder by remember { mutableStateOf(false) }
    val selected = settings.homeBookmarks

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 8.dp, 16.dp, 24.dp)) {
        item {
            Panel {
                SwitchRow(t("Show on the start page", "Auf der Startseite zeigen"), settings.showBookmarks,
                    t("Tick bookmarks or folders below. Folders open as a list.", "Unten Lesezeichen oder Ordner anhaken. Ordner öffnen sich als Liste.")) { settings.showBookmarks = it }
                Line()
                ActionRow(t("Import from an HTML file", "Aus einer HTML-Datei importieren")) { host.importBookmarks() }
                Line()
                ActionRow(t("New folder", "Neuer Ordner")) { newFolder = true }
            }
            if (selected.isNotEmpty()) {
                GroupTitle(t("On the start page, in this order", "Auf der Startseite, in dieser Reihenfolge"))
                Panel {
                    selected.forEachIndexed { i, id ->
                        val n = bookmarks.find(id) ?: return@forEachIndexed
                        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(if (n.isFolder) "▭" else "☆", color = C.muted, modifier = Modifier.width(24.dp))
                            Text(n.title, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            TextButton(enabled = i > 0, onClick = { settings.homeBookmarks = selected.toMutableList().apply { add(i - 1, removeAt(i)) } }) { Text("↑", fontSize = 18.sp) }
                            TextButton(enabled = i < selected.lastIndex, onClick = { settings.homeBookmarks = selected.toMutableList().apply { add(i + 1, removeAt(i)) } }) { Text("↓", fontSize = 18.sp) }
                        }
                    }
                }
            }
            GroupTitle(t("All bookmarks", "Alle Lesezeichen"))
        }
        val rows = mutableListOf<Pair<BNode, Int>>()
        fun walk(n: BNode, depth: Int) { for (c in n.children ?: return) { rows.add(c to depth); if (c.isFolder && c.id in open) walk(c, depth + 1) } }
        walk(bookmarks.root, 0)
        if (rows.isEmpty()) item {
            Text(t("No bookmarks yet. Tap ☆ in the menu on a page, or import an HTML file.", "Noch keine Lesezeichen. Tippe im Menü einer Seite auf ☆ oder importiere eine HTML-Datei."),
                color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(8.dp))
        }
        items(rows, key = { it.first.id }) { (n, depth) ->
            var menu by remember { mutableStateOf(false) }
            Row(
                Modifier.fillMaxWidth().height(48.dp).clickable(enabled = n.isFolder) { if (n.id in open) open.remove(n.id) else open.add(n.id) }
                    .padding(start = (depth * 20).dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(checked = n.id in selected, onCheckedChange = { on -> settings.homeBookmarks = if (on) selected + n.id else selected - n.id },
                    colors = CheckboxDefaults.colors(checkedColor = C.accent, uncheckedColor = C.muted, checkmarkColor = C.base))
                Text(if (n.isFolder) (if (n.id in open) "▾ " else "▸ ") else "", color = C.muted)
                Column(Modifier.weight(1f)) {
                    Text(n.title, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (n.url != null) Text(n.url.removePrefix("https://").removePrefix("www."), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    else Text(t("${n.children?.size ?: 0} items", "${n.children?.size ?: 0} Einträge"), color = C.muted, fontSize = 12.sp)
                }
                Box {
                    TextButton(onClick = { menu = true }) { Text("⋮", color = C.muted, fontSize = 18.sp) }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = C.surface) {
                        DropdownMenuItem(text = { Text(t("Rename", "Umbenennen"), color = C.text) }, onClick = { menu = false; rename = n })
                        DropdownMenuItem(text = { Text(t("Move to…", "Verschieben nach …"), color = C.text) }, onClick = { menu = false; moving = n })
                        DropdownMenuItem(text = { Text(t("Delete", "Löschen"), color = C.text) }, onClick = { menu = false; bookmarks.remove(n.id) })
                    }
                }
            }
        }
    }

    rename?.let { n ->
        TextDialog(t("Rename", "Umbenennen"), listOf(t("Name", "Name") to n.title), onDismiss = { rename = null }) { (name) ->
            if (name.isNotBlank()) bookmarks.rename(n.id, name)
            rename = null
        }
    }
    if (newFolder) {
        TextDialog(t("New folder", "Neuer Ordner"), listOf(t("Name", "Name") to ""), onDismiss = { newFolder = false }) { (name) ->
            if (name.isNotBlank()) bookmarks.newFolder(name)
            newFolder = false
        }
    }
    moving?.let { n ->
        AlertDialog(
            onDismissRequest = { moving = null },
            containerColor = C.surface,
            title = { Text(t("Move to", "Verschieben nach"), color = C.text) },
            text = {
                LazyColumn {
                    items(bookmarks.folders().filter { (f, _) -> f.id != n.id && bookmarks.find(f.id, n) == null }) { (f, depth) ->
                        Text(if (f.id == "root") t("Bookmarks (top level)", "Lesezeichen (oberste Ebene)") else f.title, color = C.text, fontSize = 15.sp,
                            modifier = Modifier.fillMaxWidth().clickable { bookmarks.move(n.id, f.id); moving = null }.padding(start = (depth * 16).dp, top = 12.dp, bottom = 12.dp))
                    }
                }
            },
            confirmButton = { TextButton(onClick = { moving = null }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
        )
    }
}

/* ---------- Suche ---------- */

@Composable
private fun SearchPage() = PageColumn {
    GroupTitle(t("Search engine", "Suchmaschine"))
    Panel { ENGINES.forEach { (id, name, _) -> RadioRow(name, settings.engine == id) { settings.engine = id } } }
    Text(t("Used for the search bar on the start page and the address bar.", "Für die Suchleiste auf der Startseite und die Adressleiste."),
        color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(8.dp))
}

/* ---------- Datenschutz ---------- */

@Composable
private fun PrivacyPage(host: SettingsHost) = PageColumn {
    GroupTitle(t("Mode", "Modus"))
    Panel {
        Segments(listOf("null" to "Null", "normal" to "Normal", "ultra" to "Ultra"), settings.privacyMode) {
            settings.applyPrivacyMode(it)
            host.applyRuntime()
        }
        Text(
            when (settings.privacyMode) {
                "null" -> t("Like Chrome: normal tracking protection, everything is kept.", "Wie Chrome: normaler Tracking-Schutz, alles bleibt erhalten.")
                "normal" -> t("Like Brave: strict tracking protection, logins stay, the cache is cleared on close.", "Wie Brave: strenger Tracking-Schutz, Logins bleiben, der Cache wird beim Schliessen gelöscht.")
                "ultra" -> t("Strict protection, cookies and cache are cleared on close. You'll have to log in again.", "Strenger Schutz, Cookies und Cache werden beim Schliessen gelöscht. Du musst dich neu anmelden.")
                else -> t("Your own selection.", "Eigene Auswahl.")
            },
            color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp),
        )
    }
    GroupTitle(t("Details", "Einzeln"))
    Panel {
        SwitchRow(t("Strict tracking protection", "Strenger Tracking-Schutz"), settings.strictTracking, t("Blocks trackers, fingerprinting and crypto miners", "Blockiert Tracker, Fingerprinting und Krypto-Miner")) {
            settings.strictTracking = it; settings.detectPrivacyMode(); host.applyRuntime()
        }
        SwitchRow(t("Clear cookies and site data on close", "Cookies und Website-Daten beim Schliessen löschen"), settings.clearCookies, t("Logs you out of websites", "Meldet dich bei Websites ab")) {
            settings.clearCookies = it; settings.detectPrivacyMode()
        }
        SwitchRow(t("Clear cache on close", "Cache beim Schliessen löschen"), settings.clearCache) { settings.clearCache = it; settings.detectPrivacyMode() }
    }
    Spacer(Modifier.height(12.dp))
    Panel { ActionRow(t("Clear history, cookies and cache now", "Verlauf, Cookies und Cache jetzt löschen")) { host.clearNow() } }
    Text(t("History is always only kept until Prism closes. Third-party cookies are isolated per site, and only HTTPS is used.",
        "Der Verlauf bleibt immer nur, bis Prism geschlossen wird. Cookies von Drittanbietern sind pro Website getrennt, und es wird nur HTTPS verwendet."),
        color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(8.dp))
}

/* ---------- Werbeblocker ---------- */

@Composable
private fun AdblockPage(host: SettingsHost) {
    var state by remember { mutableStateOf<Pair<Boolean, Boolean>?>(null) }
    var busy by remember { mutableStateOf(false) }
    val refresh = { host.adblockState { i, e -> state = i to e; busy = false } }
    LaunchedEffect(Unit) { refresh() }
    PageColumn {
        GroupTitle("uBlock Origin")
        Panel {
            val s = state
            when {
                s == null -> Text(t("Checking…", "Wird geprüft …"), color = C.muted, modifier = Modifier.padding(16.dp))
                !s.first -> {
                    Text(t("Not installed. Prism loads it from addons.mozilla.org when you tap below.", "Nicht installiert. Prism lädt es von addons.mozilla.org, wenn du unten tippst."),
                        color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
                    Line()
                    ActionRow(if (busy) t("Installing…", "Wird installiert …") else t("Install uBlock Origin", "uBlock Origin installieren")) {
                        if (!busy) { busy = true; host.adblockInstall { refresh() } }
                    }
                }
                else -> {
                    SwitchRow(t("Block ads and trackers", "Werbung und Tracker blockieren"), s.second) { on -> busy = true; host.adblockSetEnabled(on) { refresh() } }
                    Line()
                    ActionRow(t("Remove uBlock Origin", "uBlock Origin entfernen"), C.muted) { busy = true; host.adblockRemove { refresh() } }
                }
            }
        }
        Text(t("Tracking protection works without it too. uBlock Origin also removes ads.", "Der Tracking-Schutz wirkt auch ohne. uBlock Origin entfernt zusätzlich Werbung."),
            color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(8.dp))
    }
}

/* ---------- Sprache ---------- */

@Composable
private fun LanguagePage(host: SettingsHost) = PageColumn {
    GroupTitle(t("Language of Prism", "Sprache von Prism"))
    Panel {
        listOf("system" to t("Like the phone", "Wie das Handy"), "en" to "English", "de" to "Deutsch").forEach { (id, label) ->
            RadioRow(label, settings.language == id) { settings.language = id; host.applyRuntime() }
        }
    }
    Text(t("Websites are also asked for this language.", "Websites werden auch in dieser Sprache angefragt."), color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(8.dp))
}

/* ---------- Standardbrowser & Info ---------- */

@Composable
private fun AboutPage(host: SettingsHost) = PageColumn {
    GroupTitle(t("Default browser", "Standardbrowser"))
    Panel {
        if (host.isDefault()) Text(t("Prism is your default browser ✓", "Prism ist dein Standardbrowser ✓"), color = C.text, modifier = Modifier.padding(16.dp))
        else ActionRow(t("Make Prism the default browser", "Prism als Standardbrowser festlegen")) { host.makeDefault() }
    }
    GroupTitle(t("About", "Info"))
    Panel {
        Text("Prism ${host.versionName()}", color = C.text, fontSize = 15.sp, modifier = Modifier.padding(start = 16.dp, top = 14.dp, end = 16.dp))
        Text(t("Firefox engine (GeckoView). No telemetry, no account. Open source (MPL 2.0).", "Firefox-Engine (GeckoView). Keine Telemetrie, kein Konto. Open Source (MPL 2.0)."),
            color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(16.dp))
    }
}
