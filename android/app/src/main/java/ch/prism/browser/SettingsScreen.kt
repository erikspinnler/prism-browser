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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt

/** Was die Einstellungen von der Activity brauchen (Android-Dialoge, GeckoView) */
interface SettingsHost {
    fun isDefault(): Boolean
    fun makeDefault()
    fun importBookmarks()
    fun clearNow()
    fun clearHistory()
    fun applyRuntime()
    fun versionName(): String
    fun pickWallpaper()
    fun removeWallpaper()
    /** Eigene Schrift (TTF/OTF) auswählen und übernehmen */
    fun pickFont()
    /** Filterlisten von uBlock in einem Tab öffnen (Cookie-Banner ausblenden); false = uBlock fehlt oder ist aus */
    fun openUBlockLists(done: (Boolean) -> Unit)
    fun exportBackup()
    fun importBackup()
    /** uBlock Origin: Zustand abfragen (installiert, aktiv), installieren, ein/aus, entfernen */
    fun adblockState(done: (installed: Boolean, enabled: Boolean) -> Unit)
    fun adblockInstall(done: () -> Unit)
    fun adblockSetEnabled(on: Boolean, done: () -> Unit)
    fun adblockRemove(done: () -> Unit)
}

/** Ein Bereich der Einstellungen: id, Gruppe, Name, was drin ist (wie SECTIONS in ui/settings/settings.js) */
private class Section(val id: String, val group: String, val title: String, val lead: String, val icon: Icon)

private fun sections() = listOf(
    Section("themes", t("Appearance", "Aussehen"), "Themes", t("Presets and your own themes", "Vorlagen und eigene Themes"), Icon.Star),
    Section("look", t("Appearance", "Aussehen"), t("Colors & Glass", "Farben & Glas"), t("Accent color, glass, corners, glow", "Akzentfarbe, Glas, Ecken, Leuchten"), Icon.Desktop),
    Section("fonts", t("Appearance", "Aussehen"), t("Fonts", "Schriften"), t("Five built-in fonts, upload your own, where they're used", "Fünf eingebaute Schriften, eigene hochladen, wo sie gelten"), Icon.Star),
    Section("tabs", t("Appearance", "Aussehen"), t("Tabs & Toolbars", "Tabs & Leisten"), t("Address bar top or bottom, tab overview", "Adressleiste oben oder unten, Tab-Übersicht"), Icon.Plus),
    Section("arrange", t("New tab", "Neuer Tab"), t("Arrangement", "Anordnung"), t("Drag clock, greeting, search, shortcuts and bookmarks into place", "Uhr, Gruss, Suche, Kacheln und Lesezeichen an ihren Platz ziehen"), Icon.Down),
    Section("background", t("New tab", "Neuer Tab"), t("Background", "Hintergrund"), t("Your own picture, dim, blur", "Eigenes Bild, abdunkeln, Unschärfe"), Icon.Home),
    Section("clock", t("New tab", "Neuer Tab"), t("Clock & Greeting", "Uhr & Begrüssung"), t("Format, seconds, size, date, greeting", "Format, Sekunden, Grösse, Datum, Begrüssung"), Icon.History),
    Section("searchbar", t("New tab", "Neuer Tab"), t("Search Field", "Suchfeld"), t("Show, style, placeholder", "Anzeigen, Stil, Platzhalter"), Icon.Search),
    Section("shortcuts", t("New tab", "Neuer Tab"), t("Shortcuts", "Kacheln"), t("Grid or list, shape, size, names, your tiles", "Raster oder Liste, Form, Grösse, Namen, deine Kacheln"), Icon.Folder),
    Section("bookmarks", t("New tab", "Neuer Tab"), t("Bookmarks", "Lesezeichen"), t("Folders, import, on the start page", "Ordner, Import, auf der Startseite"), Icon.Bookmarks),
    Section("general", t("General", "Allgemein"), t("General", "Allgemein"), t("Default browser, startup, backup", "Standardbrowser, Start, Sicherung"), Icon.Home),
    Section("features", t("General", "Allgemein"), t("Features", "Funktionen"), t("Private tabs, find on page, desktop site", "Private Tabs, auf der Seite suchen, Desktop-Ansicht"), Icon.Plus),
    Section("search", t("General", "Allgemein"), t("Search", "Suche"), t("Search engine, own search, suggestions", "Suchmaschine, eigene Suche, Vorschläge"), Icon.Search),
    Section("privacy", t("Privacy & Security", "Datenschutz & Sicherheit"), t("Privacy", "Datenschutz"), t("Mode, keep on exit, protection", "Modus, beim Beenden behalten, Schutz"), Icon.Private),
    Section("sites", t("Privacy & Security", "Datenschutz & Sicherheit"), t("Websites", "Websites"), t("Location, camera, microphone, autoplay", "Standort, Kamera, Mikrofon, Autoplay"), Icon.Desktop),
    Section("extensions", t("Privacy & Security", "Datenschutz & Sicherheit"), t("Extensions", "Erweiterungen"), t("uBlock Origin ad blocker", "Werbeblocker uBlock Origin"), Icon.Settings),
    Section("performance", t("System", "System"), t("Performance", "Leistung"), t("Sleeping tabs, media in the background", "Schlafende Tabs, Medien im Hintergrund"), Icon.Reload),
    Section("browsing", t("System", "System"), t("Browsing", "Bedienung"), t("Text size, zoom, dark websites", "Textgrösse, Zoom, dunkle Websites"), Icon.Forward),
    Section("downloads", t("System", "System"), t("Downloads & Files", "Downloads & Dateien"), t("Ask before downloading", "Vor dem Herunterladen fragen"), Icon.Down),
    Section("language", t("System", "System"), t("Language & Translation", "Sprache & Übersetzung"), t("Language of Prism and of websites", "Sprache von Prism und von Websites"), Icon.Share),
    Section("network", t("System", "System"), t("Network", "Netzwerk"), t("DNS over HTTPS", "DNS über HTTPS"), Icon.Share),
    Section("updates", t("System", "System"), t("About Prism", "Über Prism"), t("Version, engine, licence", "Version, Engine, Lizenz"), Icon.Settings),
)

@Composable
fun SettingsScreen(host: SettingsHost, onClose: () -> Unit) {
    var page by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }
    BackHandler { if (page != null) page = null else onClose() }
    val theme = currentTheme()
    val all = sections()
    val current = all.firstOrNull { it.id == page }
    Column(Modifier.fillMaxSize().background(theme.base).systemBarsPadding().imePadding()) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(48.dp).clip(CircleShape).clickable { if (page != null) page = null else onClose() }, contentAlignment = Alignment.Center) {
                PrismIcon(Icon.Back, C.text, size = 22.dp)
            }
            Text(current?.title ?: t("Settings", "Einstellungen"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium)
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (page) {
                null -> {
                    val q = query.trim()
                    val shown = if (q.isEmpty()) all else all.filter { it.title.contains(q, true) || it.lead.contains(q, true) || it.group.contains(q, true) }
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp)) {
                        item { SearchBox(query) { query = it } }
                        var lastGroup = ""
                        for (sec in shown) {
                            if (q.isEmpty() && sec.group != lastGroup) {
                                val g = sec.group
                                item(key = "g-$g") { GroupTitle(g) }
                                lastGroup = g
                            }
                            item(key = sec.id) { NavRow(sec) { page = sec.id } }
                        }
                        if (shown.isEmpty()) item { Text(t("Nothing found", "Nichts gefunden"), color = C.muted, modifier = Modifier.padding(16.dp)) }
                    }
                }
                "themes" -> ThemesPage()
                "look" -> LookPage()
                "fonts" -> FontsPage(host)
                "tabs" -> TabsPage()
                "arrange" -> ArrangePage { page = it }
                "background" -> BackgroundPage(host)
                "clock" -> ClockPage()
                "searchbar" -> SearchFieldPage { page = it }
                "shortcuts" -> ShortcutsPage()
                "bookmarks" -> BookmarksPage(host)
                "general" -> GeneralPage(host) { page = it }
                "features" -> FeaturesPage()
                "search" -> SearchPage()
                "privacy" -> PrivacyPage(host) { page = it }
                "sites" -> SitesPage(host)
                "extensions" -> AdblockPage(host)
                "performance" -> PerformancePage()
                "browsing" -> BrowsingPage(host)
                "downloads" -> DownloadsPage()
                "language" -> LanguagePage(host)
                "network" -> NetworkPage(host)
                else -> AboutPage(host)
            }
        }
    }
}

/* ---------- Bausteine ---------- */

@Composable
private fun SearchBox(value: String, onChange: (String) -> Unit) {
    BasicTextField(
        value = value, onValueChange = onChange, singleLine = true,
        textStyle = TextStyle(color = C.text, fontFamily = Fonts.ui, fontSize = 15.sp), cursorBrush = SolidColor(C.accent),
        modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp).height(44.dp).background(C.surface, RoundedCornerShape(22.dp)).border(1.dp, C.hairline, RoundedCornerShape(22.dp)).padding(horizontal = 16.dp),
        decorationBox = { inner ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                PrismIcon(Icon.Search, C.muted, size = 18.dp)
                Spacer(Modifier.width(10.dp))
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isEmpty()) Text(t("Search settings", "Einstellungen durchsuchen"), color = C.muted, fontSize = 15.sp)
                    inner()
                }
            }
        },
    )
}

@Composable
private fun NavRow(sec: Section, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 2.dp).clip(RoundedCornerShape(14.dp)).clickable(onClick = onClick)
            .background(C.surface).padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(36.dp).background(C.hairline, RoundedCornerShape(10.dp)), contentAlignment = Alignment.Center) { PrismIcon(sec.icon, C.muted, size = 18.dp) }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(sec.title, color = C.text, fontSize = 16.sp)
            Text(sec.lead, color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        PrismIcon(Icon.Forward, C.muted, size = 16.dp)
    }
}

@Composable
private fun PageColumn(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 32.dp), content = content)
}

@Composable
private fun GroupTitle(text: String) {
    Text(text, color = C.muted, fontSize = 13.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(start = 4.dp, top = 20.dp, bottom = 8.dp))
}

@Composable
private fun Note(text: String) {
    Text(text, color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(start = 8.dp, end = 8.dp, top = 8.dp))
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
        Spacer(Modifier.width(12.dp))
        Switch(checked = checked, onCheckedChange = onChange,
            colors = SwitchDefaults.colors(checkedTrackColor = C.accent, checkedThumbColor = C.base, uncheckedTrackColor = C.hairline, uncheckedBorderColor = C.muted, uncheckedThumbColor = C.muted))
    }
}

/** Auswahl aus wenigen Werten nebeneinander (wie die Segmente am PC), mit Beschriftung darüber */
@Composable
private fun ChoiceRow(label: String?, options: List<Pair<String, String>>, selected: String, hint: String? = null, onSelect: (String) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = if (label != null) 10.dp else 0.dp)) {
        if (label != null) Text(label, color = C.text, fontSize = 15.sp, modifier = Modifier.padding(horizontal = 16.dp))
        if (hint != null) Text(hint, color = C.muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp))
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp).clip(RoundedCornerShape(10.dp)).background(C.hairline).padding(3.dp)) {
            for ((value, text) in options) {
                val on = value == selected
                Box(
                    Modifier.weight(1f).height(36.dp).clip(RoundedCornerShape(8.dp)).background(if (on) C.base else Color.Transparent).clickable { onSelect(value) },
                    contentAlignment = Alignment.Center,
                ) { Text(text, color = if (on) C.text else C.muted, fontSize = 13.sp, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis) }
            }
        }
    }
}

/** Schieberegler mit Wert rechts (wie die Regler am PC) */
@Composable
private fun SliderRow(label: String, value: Float, range: ClosedFloatingPointRange<Float>, steps: Int = 0, hint: String? = null, format: (Float) -> String, onChange: (Float) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(label, color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(format(value), color = C.muted, fontSize = 13.sp)
        }
        if (hint != null) Text(hint, color = C.muted, fontSize = 12.sp)
        Slider(value = value.coerceIn(range), onValueChange = onChange, valueRange = range, steps = steps,
            colors = SliderDefaults.colors(thumbColor = C.accent, activeTrackColor = C.accent, inactiveTrackColor = C.hairline, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent))
    }
}

@Composable
private fun RadioRow(label: String, selected: Boolean, hint: String? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 8.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        RadioButton(selected = selected, onClick = onClick, colors = RadioButtonDefaults.colors(selectedColor = C.accent, unselectedColor = C.muted))
        Column {
            Text(label, color = C.text, fontSize = 15.sp)
            if (hint != null) Text(hint, color = C.muted, fontSize = 12.sp)
        }
    }
}

@Composable
private fun ActionRow(label: String, color: Color = C.accent, onClick: () -> Unit) {
    Text(label, color = color, fontSize = 15.sp, modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 14.dp))
}

/** Wert mit Text rechts, Tippen öffnet einen Dialog */
@Composable
private fun ValueRow(label: String, value: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(12.dp))
        Text(value, color = C.muted, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.widthIn(max = 180.dp))
    }
}

/** Sprung zu einem anderen Bereich (wie die Sprung-Knöpfe am PC) */
@Composable
private fun JumpRow(label: String, hint: String, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(label, color = C.text, fontSize = 15.sp)
            Text(hint, color = C.muted, fontSize = 12.sp)
        }
        PrismIcon(Icon.Forward, C.muted, size = 16.dp)
    }
}

@Composable
private fun ResetButton(onClick: () -> Unit) {
    TextButton(onClick = onClick, modifier = Modifier.padding(top = 12.dp)) { Text(t("Reset this area", "Diesen Bereich zurücksetzen"), color = C.muted) }
}

@Composable
private fun Line() = HorizontalDivider(color = C.hairline)

private fun pct(v: Float) = "${(v * 100).roundToInt()} %"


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

/* ==================== Prism anpassen ==================== */

/* ---------- Themes ---------- */

@Composable
private fun ThemesPage() {
    var saveDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("Presets", "Vorlagen"))
        THEMES.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { th ->
                    val on = settings.theme == th.id
                    Column(
                        Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).border(if (on) 2.dp else 1.dp, if (on) th.accent else C.hairline, RoundedCornerShape(14.dp))
                            .clickable { settings.applyPreset(th.id) },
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
        Note(t("A preset resets accent color, glass and corners. Save your theme first if you want to keep it.",
            "Eine Vorlage setzt Akzentfarbe, Glas und Ecken zurück. Speichere dein Theme vorher, wenn du es behalten willst."))

        GroupTitle(t("My themes", "Meine Themes"))
        Panel {
            val mine = settings.myThemes
            if (mine.isEmpty()) Text(t("No themes of your own yet.", "Noch keine eigenen Themes."), color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
            mine.forEach { th ->
                Row(Modifier.fillMaxWidth().clickable { settings.applyTheme(th) }.padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(th.name, color = C.text, fontSize = 15.sp, modifier = Modifier.weight(1f))
                    Box(Modifier.size(40.dp).clip(CircleShape).clickable { settings.myThemes = settings.myThemes.filterNot { it.name == th.name } }, contentAlignment = Alignment.Center) {
                        PrismIcon(Icon.Close, C.muted, size = 16.dp)
                    }
                }
            }
            Line()
            ActionRow(t("Save current look as theme", "Aktuelles Aussehen als Theme speichern")) { saveDialog = true }
        }
        Note(t("Saves colors, glass, toolbar, start page layout, clock, search field and tiles.", "Speichert Farben, Glas, Leiste, Aufbau der Startseite, Uhr, Suchfeld und Kacheln."))
    }
    if (saveDialog) TextDialog(t("Save theme", "Theme speichern"), listOf(t("Name", "Name") to ""), onDismiss = { saveDialog = false }) { (name) ->
        if (name.isNotBlank()) settings.saveTheme(name.take(40))
        saveDialog = false
    }
}

/* ---------- Farben & Glas ---------- */

@Composable
private fun LookPage() = PageColumn {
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
    GroupTitle(t("Glass", "Glas"))
    Panel {
        SliderRow(t("Glass opacity", "Glas-Deckkraft"), settings.glassOpacity, 0f..0.3f, hint = t("Tiles, search field, tab cards", "Kacheln, Suchfeld, Tab-Karten"), format = ::pct) { settings.glassOpacity = it }
        SliderRow(t("Background glow", "Leuchten im Hintergrund"), settings.glow, 0f..1f, format = ::pct) { settings.glow = it }
        Spacer(Modifier.height(4.dp))
    }
    GroupTitle(t("Shape", "Form"))
    Panel {
        SliderRow(t("Corner radius", "Eckenrundung"), settings.radius.toFloat(), 0f..28f, steps = 27, format = { "${it.roundToInt()} dp" }) { settings.radius = it.roundToInt() }
        Spacer(Modifier.height(4.dp))
    }
    ResetButton { settings.reset("accent", "glass.opacity", "glow", "radius") }
}

/* ---------- Tabs & Leisten ---------- */

@Composable
private fun TabsPage() = PageColumn {
    GroupTitle(t("Address bar", "Adressleiste"))
    Panel {
        ChoiceRow(t("Position", "Position"), listOf("top" to t("Top", "Oben"), "bottom" to t("Bottom", "Unten")), settings.barPosition,
            hint = t("Bottom is easier to reach with one hand.", "Unten ist mit einer Hand leichter erreichbar.")) { settings.barPosition = it }
        Line()
        SwitchRow(t("Tab counter", "Tab-Zähler"), settings.showTabCount, t("Square with the number of open tabs", "Quadrat mit der Zahl der offenen Tabs")) { settings.showTabCount = it }
    }
    GroupTitle(t("Tab overview", "Tab-Übersicht"))
    Panel {
        ChoiceRow(null, listOf("list" to t("List", "Liste"), "grid" to t("Cards", "Karten")), settings.tabsStyle) { settings.tabsStyle = it }
    }
    ResetButton { settings.reset("bar.position", "bar.tabCount", "tabs.style") }
}

/* ---------- Neuer Tab: Anordnung ---------- */

private fun elementName(id: String) = when (id) {
    "clock" -> t("Clock & date", "Uhr & Datum")
    "greeting" -> t("Greeting", "Begrüssung")
    "search" -> t("Search field", "Suchfeld")
    "shortcuts" -> t("Shortcuts", "Kacheln")
    else -> t("Bookmarks", "Lesezeichen")
}

private fun elementShown(id: String) = when (id) {
    "clock" -> settings.showClock
    "greeting" -> settings.showGreeting
    "search" -> settings.showSearch
    "shortcuts" -> settings.showShortcuts
    else -> settings.showBookmarks
}

private fun elementPage(id: String) = when (id) {
    "clock", "greeting" -> "clock"
    "search" -> "searchbar"
    "shortcuts" -> "shortcuts"
    else -> "bookmarks"
}

private fun chipName(id: String) = when (id) {
    "clock" -> t("Clock", "Uhr")
    "greeting" -> t("Greeting", "Gruss")
    "search" -> t("Search", "Suche")
    "shortcuts" -> t("Shortcuts", "Kacheln")
    else -> t("Bookmarks", "Lesezeichen")
}

private fun slotName(slot: String) = when (slot) {
    "tl" -> t("Top left", "Oben links"); "tc" -> t("Top center", "Oben Mitte"); "tr" -> t("Top right", "Oben rechts")
    "ml" -> t("Middle left", "Mitte links"); "mc" -> t("Center", "Mitte"); "mr" -> t("Middle right", "Mitte rechts")
    "bl" -> t("Bottom left", "Unten links"); "bc" -> t("Bottom center", "Unten Mitte"); else -> t("Bottom right", "Unten rechts")
}

/**
 * Die Startseite als Hochformat-Rahmen mit 9 Stellen, wie „Ins Raster ziehen“ am PC (settings.js renderArrange).
 * Ziehen mit dem Finger verschiebt ein Element, Antippen öffnet die Liste der Stellen.
 */
@Composable
private fun ArrangeBoard() {
    val place = settings.placement()
    var frame by remember { mutableStateOf<LayoutCoordinates?>(null) }
    var over by remember { mutableStateOf<String?>(null) }
    var ghost by remember { mutableStateOf<Pair<String, Offset>?>(null) }
    val shape = RoundedCornerShape(20.dp)

    fun slotAt(p: Offset): String? {
        val f = frame ?: return null
        if (p.x < 0 || p.y < 0 || p.x > f.size.width || p.y > f.size.height) return null
        val col = (p.x / (f.size.width / 3f)).toInt().coerceIn(0, 2)
        val row = (p.y / (f.size.height / 3f)).toInt().coerceIn(0, 2)
        return HOME_SLOTS[row * 3 + col]
    }

    BoxWithConstraints(Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
        val w = if (maxWidth < 260.dp) maxWidth else 260.dp
        Box(Modifier.width(w).aspectRatio(9f / 16f).clip(shape).themeBackdrop(currentTheme()).border(1.dp, C.hairline, shape).onGloballyPositioned { frame = it }) {
            Column(Modifier.fillMaxSize().padding(4.dp)) {
                for (r in "tmb") Row(Modifier.weight(1f).fillMaxWidth()) {
                    for (c in "lcr") {
                        val slot = "$r$c"
                        val lit = over == slot
                        Box(
                            Modifier.weight(1f).fillMaxHeight().padding(2.dp).clip(RoundedCornerShape(12.dp))
                                .background(if (lit) C.accent.copy(alpha = 0.18f) else C.text.copy(alpha = 0.03f))
                                .border(1.dp, if (lit) C.accent else C.hairline, RoundedCornerShape(12.dp)),
                            contentAlignment = when (c) { 'l' -> Alignment.CenterStart; 'r' -> Alignment.CenterEnd; else -> Alignment.Center },
                        ) {
                            Column(
                                Modifier.padding(3.dp),
                                horizontalAlignment = when (c) { 'l' -> Alignment.Start; 'r' -> Alignment.End; else -> Alignment.CenterHorizontally },
                                verticalArrangement = Arrangement.spacedBy(3.dp),
                            ) {
                                HOME_ELEMENTS.filter { place[it] == slot }.forEach { id ->
                                    ArrangeChip(id, dragging = ghost?.first == id,
                                        onDrag = { start, d -> ghost = id to (start + d); over = slotAt(start + d + Offset(0f, 0f)) },
                                        onDrop = { start, d ->
                                            val target = slotAt(start + d)
                                            if (target != null && target != place[id]) settings.setPlace(id, target)
                                            ghost = null; over = null
                                        },
                                        frame = { frame })
                                }
                            }
                        }
                    }
                }
            }
            // Das gezogene Element schwebt über allen Stellen
            ghost?.let { (id, pos) ->
                val d = LocalDensity.current
                Text(chipName(id), color = C.base, fontSize = 11.sp, fontWeight = FontWeight.Medium, maxLines = 1,
                    modifier = Modifier.offset { IntOffset(pos.x.roundToInt() - with(d) { 28.dp.roundToPx() }, pos.y.roundToInt() - with(d) { 12.dp.roundToPx() }) }
                        .clip(RoundedCornerShape(8.dp)).background(C.accent).padding(horizontal = 8.dp, vertical = 5.dp))
            }
        }
    }
}

/** Ein Element im Rahmen: Mitte des Elements (im Rahmen) + Verschiebung gehen an die Tafel */
@Composable
private fun ArrangeChip(id: String, dragging: Boolean, onDrag: (Offset, Offset) -> Unit, onDrop: (Offset, Offset) -> Unit, frame: () -> LayoutCoordinates?) {
    var coords by remember { mutableStateOf<LayoutCoordinates?>(null) }
    var moved by remember { mutableStateOf(Offset.Zero) }
    var menu by remember { mutableStateOf(false) }
    val shown = elementShown(id)
    fun center(): Offset {
        val f = frame(); val c = coords
        if (f == null || c == null || !c.isAttached) return Offset.Zero
        return f.localPositionOf(c, Offset(c.size.width / 2f, c.size.height / 2f))
    }
    Box {
        Text(
            chipName(id), color = if (shown) C.text else C.muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.onGloballyPositioned { coords = it }
                .alpha(if (dragging) 0.25f else 1f)
                .clip(RoundedCornerShape(8.dp))
                .background(if (shown) C.surface else C.hairline)
                .border(1.dp, C.hairline, RoundedCornerShape(8.dp))
                .pointerInput(id) {
                    var start = Offset.Zero
                    detectDragGestures(
                        onDragStart = { start = center(); moved = Offset.Zero; onDrag(start, moved) },
                        onDragEnd = { onDrop(start, moved); moved = Offset.Zero },
                        onDragCancel = { onDrop(Offset(-1f, -1f), Offset.Zero); moved = Offset.Zero },
                    ) { change, amount -> change.consume(); moved += amount; onDrag(start, moved) }
                }
                .clickable { menu = true }
                .padding(horizontal = 7.dp, vertical = 5.dp),
        )
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = C.surface) {
            Text(chipName(id) + if (shown) "" else " · " + t("hidden", "ausgeblendet"), color = C.muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
            HOME_SLOTS.forEach { slot ->
                DropdownMenuItem(
                    text = { Text(slotName(slot), color = if (settings.placement()[id] == slot) C.accent else C.text) },
                    onClick = { settings.setPlace(id, slot); menu = false },
                )
            }
        }
    }
}

@Composable
private fun ArrangePage(open: (String) -> Unit) = PageColumn {
    GroupTitle(t("Drag into place", "Ins Raster ziehen"))
    Panel { ArrangeBoard() }
    Note(t("Drag with your finger, or tap an element to pick its place. Several elements in the same place are stacked: clock, greeting, search, shortcuts, bookmarks.",
        "Mit dem Finger ziehen oder ein Element antippen und die Stelle wählen. Mehrere Elemente an derselben Stelle werden gestapelt: Uhr, Begrüssung, Suche, Kacheln, Lesezeichen."))
    GroupTitle(t("Starting point", "Ausgangspunkt"))
    Panel {
        listOf("center" to t("Center", "Mitte"), "split" to t("Split", "Geteilt"), "top" to t("Top left", "Oben links"), "dock" to t("Dock", "Dock"), "minimal" to t("Minimal", "Minimal"))
            .forEach { (id, label) -> RadioRow(label, settings.homeLayout == id) { settings.applyLayout(id) } }
        Line()
        ChoiceRow(t("Shortcuts as", "Kacheln als"), listOf("grid" to t("Grid", "Raster"), "list" to t("List", "Liste"), "dock" to t("Dock", "Dock")), settings.tilesStyle) { settings.tilesStyle = it }
    }
    Note(t("A starting point puts everything back to a ready-made arrangement.", "Ein Ausgangspunkt setzt alles auf eine fertige Anordnung zurück."))
    GroupTitle(t("Show or hide", "Anzeigen oder ausblenden"))
    Panel {
        listOf("clock", "search", "shortcuts", "bookmarks").forEachIndexed { i, id ->
            if (i > 0) Line()
            JumpRow(elementName(id), if (elementShown(id)) t("Shown", "Angezeigt") else t("Hidden", "Ausgeblendet")) { open(elementPage(id)) }
        }
    }
    Note(t("Each element is switched on in its own area.", "Jedes Element wird in seinem eigenen Bereich eingeschaltet."))
    ResetButton { settings.applyLayout("center") }
}

/* ---------- Neuer Tab: Hintergrund ---------- */

@Composable
private fun BackgroundPage(host: SettingsHost) = PageColumn {
    GroupTitle(t("Wallpaper", "Hintergrundbild"))
    Panel {
        val has = settings.wallpaper.isNotBlank()
        ValueRow(t("Picture", "Bild"), if (has) t("Your picture", "Dein Bild") else t("Theme gradient", "Verlauf des Themes")) { host.pickWallpaper() }
        Line()
        ActionRow(t("Choose a picture", "Bild auswählen")) { host.pickWallpaper() }
        if (has) { Line(); ActionRow(t("Remove picture", "Bild entfernen"), C.muted) { host.removeWallpaper() } }
    }
    Note(t("The picture stays on this phone. Prism keeps a smaller copy.", "Das Bild bleibt auf diesem Handy. Prism speichert eine kleinere Kopie."))
    GroupTitle(t("Effect", "Effekt"))
    Panel {
        SliderRow(t("Dim", "Abdunkeln"), settings.wallpaperDim, 0f..0.9f, hint = t("Makes text easier to read", "Macht Text besser lesbar"), format = ::pct) { settings.wallpaperDim = it }
        SliderRow(t("Blur", "Unschärfe"), settings.wallpaperBlur.toFloat(), 0f..40f, steps = 39, hint = t("Android 12 and newer", "Ab Android 12"), format = { "${it.roundToInt()} dp" }) { settings.wallpaperBlur = it.roundToInt() }
        Spacer(Modifier.height(4.dp))
    }
    ResetButton { settings.reset("wallpaper.dim", "wallpaper.blur") }
}

/* ---------- Schriften (wie „Fonts“ am PC) ---------- */

/** Eine Schrift zur Auswahl, Name in der Schrift selbst geschrieben */
@Composable
private fun FontRow(value: String, selected: Boolean, sample: String? = null, menu: (@Composable () -> Unit)? = null, onClick: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = onClick).padding(start = 8.dp, end = 4.dp, top = 2.dp, bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        RadioButton(selected = selected, onClick = onClick, colors = RadioButtonDefaults.colors(selectedColor = C.accent, unselectedColor = C.muted))
        Column(Modifier.weight(1f)) {
            val family = if (value == "inherit") Fonts.ui else Fonts.family(value)
            Text(Fonts.label(value), color = C.text, fontSize = 16.sp, fontFamily = family, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sample != null) Text(sample, color = C.muted, fontSize = 13.sp, fontFamily = family, maxLines = 1)
        }
        menu?.invoke()
    }
}

/** Auswahl einer Schrift für Uhr oder Gruss: „Wie überall“, die fünf eingebauten, die eigenen */
@Composable
private fun FontDialog(title: String, selected: String, allowInherit: Boolean, sample: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val values = (if (allowInherit) listOf("inherit") else emptyList()) + Fonts.builtins().map { it.first } + settings.fontAssets.map { "asset:${it.id}" }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = C.surface,
        title = { Text(title, color = C.text) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                for (v in values) FontRow(v, v == selected, sample) { onPick(v) }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(t("Close", "Schliessen"), color = C.muted) } },
    )
}

@Composable
private fun FontsPage(host: SettingsHost) {
    var rename by remember { mutableStateOf<FontAsset?>(null) }
    var remove by remember { mutableStateOf<FontAsset?>(null) }
    var fontDialog by remember { mutableStateOf<String?>(null) }
    val sample = t("The quick brown fox · 12:30", "Zwölf Boxkämpfer jagen Viktor · 12:30")
    PageColumn {
        GroupTitle(t("Everywhere", "Überall"))
        Panel {
            for ((v, _) in Fonts.builtins()) FontRow(v, settings.fontUi == v, sample) { settings.fontUi = v }
            for (a in settings.fontAssets) {
                val v = "asset:${a.id}"
                FontRow(v, settings.fontUi == v, sample, onClick = { settings.fontUi = v }, menu = {
                    var menu by remember { mutableStateOf(false) }
                    Box {
                        Box(Modifier.size(40.dp).clip(CircleShape).clickable { menu = true }, contentAlignment = Alignment.Center) { PrismIcon(Icon.More, C.muted, size = 18.dp) }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = C.surface) {
                            DropdownMenuItem(text = { Text(t("Rename", "Umbenennen"), color = C.text) }, onClick = { menu = false; rename = a })
                            DropdownMenuItem(text = { Text(t("Delete", "Löschen"), color = C.text) }, onClick = { menu = false; remove = a })
                        }
                    }
                })
            }
        }
        Note(t("Menus, settings, the address bar and the start page use this font.", "Menüs, Einstellungen, Adressleiste und Startseite nutzen diese Schrift."))
        GroupTitle(t("Your fonts", "Eigene Schriften"))
        Panel { ActionRow(t("Upload a font", "Schrift hochladen")) { host.pickFont() } }
        Note(t("TTF or OTF, up to 10 MB. The file stays on this phone and isn't part of backups.",
            "TTF oder OTF, bis 10 MB. Die Datei bleibt auf diesem Handy und ist nicht Teil der Sicherung."))
        GroupTitle(t("Clock & greeting", "Uhr & Begrüssung"))
        Panel {
            ValueRow(t("Clock", "Uhr"), Fonts.label(settings.fontClock)) { fontDialog = "clock" }
            Line()
            ValueRow(t("Greeting", "Begrüssung"), Fonts.label(settings.fontGreeting)) { fontDialog = "greeting" }
        }
        ResetButton { settings.reset("fonts.ui", "fonts.clock", "fonts.greeting") }
    }
    when (fontDialog) {
        "clock" -> FontDialog(t("Clock font", "Schrift der Uhr"), settings.fontClock, allowInherit = true, sample = "12:30", onDismiss = { fontDialog = null }) { settings.fontClock = it; fontDialog = null }
        "greeting" -> FontDialog(t("Greeting font", "Schrift der Begrüssung"), settings.fontGreeting, allowInherit = true, sample = t("Hello", "Hallo"), onDismiss = { fontDialog = null }) { settings.fontGreeting = it; fontDialog = null }
    }
    rename?.let { a ->
        TextDialog(t("Rename font", "Schrift umbenennen"), listOf(t("Name", "Name") to a.name), onDismiss = { rename = null }) { (name) -> Fonts.rename(a.id, name); rename = null }
    }
    remove?.let { a ->
        AlertDialog(
            onDismissRequest = { remove = null },
            containerColor = C.surface,
            title = { Text(t("Delete “${a.name}”?", "„${a.name}“ löschen?"), color = C.text) },
            text = { Text(t("Places that use it go back to the standard font.", "Stellen, die sie nutzen, bekommen wieder die Standardschrift."), color = C.muted) },
            confirmButton = { TextButton(onClick = { Fonts.remove(a.id); remove = null }) { Text(t("Delete", "Löschen"), color = C.accent) } },
            dismissButton = { TextButton(onClick = { remove = null }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
        )
    }
}

/* ---------- Neuer Tab: Uhr & Begrüssung ---------- */

@Composable
private fun ClockPage() {
    var fontDialog by remember { mutableStateOf<String?>(null) }
    var nameDialog by remember { mutableStateOf(false) }
    var textDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("Clock", "Uhr"))
        Panel {
            SwitchRow(t("Show clock", "Uhr anzeigen"), settings.showClock) { settings.showClock = it }
            Line()
            ChoiceRow(t("Format", "Format"), listOf("system" to t("Like the phone", "Wie das Handy"), "24" to "24 h", "12" to "12 h"), settings.clockFormat) { settings.clockFormat = it }
            SwitchRow(t("Seconds", "Sekunden"), settings.clockSeconds) { settings.clockSeconds = it }
            Line()
            SwitchRow(t("Liquid Glass", "Liquid Glass"), settings.clockGlass, t("The background shows through the digits", "Der Hintergrund scheint durch die Ziffern")) { settings.clockGlass = it }
            if (settings.clockGlass || settings.greetingGlass) ChoiceRow(t("Glass style", "Glas-Stil"), listOf("frost" to t("Frosted", "Milchglas"), "clear" to t("Clear", "Klar")), settings.glassStyle,
                hint = t("Applies to clock and greeting", "Gilt für Uhr und Begrüssung")) { settings.glassStyle = it }
            if ((settings.clockGlass || settings.greetingGlass) && settings.glassStyle != "clear") {
                Text(t("Glass color", "Glasfarbe"), color = C.text, fontSize = 15.sp, modifier = Modifier.padding(start = 16.dp, top = 10.dp))
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    (listOf("") + ACCENTS).forEach { hex ->
                        val col = if (hex.isEmpty()) Color.White else parseHex(hex)!!
                        val on = settings.glassColor.equals(hex, ignoreCase = true)
                        Box(Modifier.size(26.dp).clip(CircleShape).background(col).border(if (on) 2.dp else 1.dp, if (on) C.accent else C.hairline, CircleShape).clickable { settings.glassColor = hex })
                    }
                }
            }
            Line()
            ValueRow(t("Font", "Schrift"), Fonts.label(settings.fontClock)) { fontDialog = "clock" }
            SliderRow(t("Size", "Grösse"), settings.clockSize.toFloat(), 32f..120f, steps = 21, format = { "${it.roundToInt()} sp" }) { settings.clockSize = it.roundToInt() }
            ChoiceRow(t("Weight", "Strichstärke"), listOf("thin" to t("Thin", "Dünn"), "light" to t("Light", "Leicht"), "regular" to t("Normal", "Normal"), "medium" to t("Medium", "Mittel")), settings.clockWeight) { settings.clockWeight = it }
        }
        GroupTitle(t("Date", "Datum"))
        Panel {
            SwitchRow(t("Show date", "Datum anzeigen"), settings.showDate) { settings.showDate = it }
            ChoiceRow(t("Style", "Stil"), listOf("long" to t("Long", "Lang"), "short" to t("Short", "Kurz")), settings.dateStyle) { settings.dateStyle = it }
        }
        GroupTitle(t("Greeting", "Begrüssung"))
        Panel {
            SwitchRow(t("Show greeting", "Begrüssung anzeigen"), settings.showGreeting) { settings.showGreeting = it }
            SwitchRow(t("Liquid Glass", "Liquid Glass"), settings.greetingGlass) { settings.greetingGlass = it }
            Line()
            ValueRow(t("Font", "Schrift"), Fonts.label(settings.fontGreeting)) { fontDialog = "greeting" }
            Line()
            ValueRow(t("Your name", "Dein Name"), settings.greetingName.ifBlank { t("None", "Keiner") }) { nameDialog = true }
            Line()
            ValueRow(t("Own text", "Eigener Text"), settings.greetingText.ifBlank { t("By time of day", "Je nach Tageszeit") }) { textDialog = true }
        }
        ResetButton { settings.reset("home.clock", "clock.format", "clock.seconds", "clock.size", "clock.weight", "home.date", "date.style", "home.greeting", "greeting.text",
            "clock.glass", "greeting.glass", "clock.glassStyle", "clock.glassColor", "fonts.clock", "fonts.greeting") }
    }
    when (fontDialog) {
        "clock" -> FontDialog(t("Clock font", "Schrift der Uhr"), settings.fontClock, allowInherit = true, sample = "12:30", onDismiss = { fontDialog = null }) { settings.fontClock = it; fontDialog = null }
        "greeting" -> FontDialog(t("Greeting font", "Schrift der Begrüssung"), settings.fontGreeting, allowInherit = true, sample = t("Hello", "Hallo"), onDismiss = { fontDialog = null }) { settings.fontGreeting = it; fontDialog = null }
    }
    if (nameDialog) TextDialog(t("Your name", "Dein Name"), listOf(t("Name for the greeting", "Name für die Begrüssung") to settings.greetingName), onDismiss = { nameDialog = false }) { (name) ->
        settings.greetingName = name.take(40); nameDialog = false
    }
    if (textDialog) TextDialog(t("Own greeting", "Eigene Begrüssung"), listOf(t("Empty = by time of day", "Leer = je nach Tageszeit") to settings.greetingText), onDismiss = { textDialog = false }) { (text) ->
        settings.greetingText = text.take(60); textDialog = false
    }
}

/* ---------- Neuer Tab: Suchfeld ---------- */

@Composable
private fun SearchFieldPage(open: (String) -> Unit) {
    var placeholderDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("Search field", "Suchfeld"))
        Panel {
            SwitchRow(t("Show search field", "Suchfeld anzeigen"), settings.showSearch) { settings.showSearch = it }
            Line()
            ChoiceRow(t("Style", "Stil"), listOf("glass" to t("Glass", "Glas"), "solid" to t("Solid", "Fläche"), "line" to t("Line", "Linie")), settings.searchStyle) { settings.searchStyle = it }
            Line()
            ValueRow(t("Placeholder", "Platzhalter"), settings.searchPlaceholder.ifBlank { t("Search with …", "Mit … suchen") }) { placeholderDialog = true }
            Line()
            JumpRow(t("Search engine", "Suchmaschine"), t("Settings → Search", "Einstellungen → Suche")) { open("search") }
        }
        ResetButton { settings.reset("home.search", "search.style", "search.placeholder") }
    }
    if (placeholderDialog) TextDialog(t("Placeholder", "Platzhalter"), listOf(t("Empty = name of the search engine", "Leer = Name der Suchmaschine") to settings.searchPlaceholder), onDismiss = { placeholderDialog = false }) { (text) ->
        settings.searchPlaceholder = text.take(60); placeholderDialog = false
    }
}

/* ---------- Neuer Tab: Kacheln ---------- */

@Composable
private fun ShortcutsPage() {
    var edit by remember { mutableStateOf<Int?>(null) } // Index, -1 = neu
    PageColumn {
        GroupTitle(t("Appearance", "Aussehen"))
        Panel {
            SwitchRow(t("Show shortcuts", "Kacheln anzeigen"), settings.showShortcuts) { settings.showShortcuts = it }
            Line()
            ChoiceRow(t("Layout", "Darstellung"), listOf("grid" to t("Grid", "Raster"), "list" to t("List", "Liste")), settings.tilesStyle) { settings.tilesStyle = it }
            ChoiceRow(t("Shape", "Form"), listOf("rounded" to t("Rounded", "Abgerundet"), "circle" to t("Circle", "Kreis"), "square" to t("Square", "Eckig")), settings.tilesShape) { settings.tilesShape = it }
            ChoiceRow(t("Size", "Grösse"), listOf("s" to "S", "m" to "M", "l" to "L"), settings.tilesSize) { settings.tilesSize = it }
            SliderRow(t("Per row", "Pro Reihe"), settings.tilesPerRow.toFloat(), 0f..6f, steps = 5,
                format = { if (it.roundToInt() == 0) t("Auto", "Auto") else "${it.roundToInt()}" }) { settings.tilesPerRow = it.roundToInt() }
            Line()
            SwitchRow(t("Show names", "Namen anzeigen"), settings.tilesLabels) { settings.tilesLabels = it }
            SwitchRow(t("Glass tile", "Glas-Kachel"), settings.tilesGlass, t("Off = solid surface", "Aus = feste Fläche")) { settings.tilesGlass = it }
        }
        Note(t("Bookmarks on the start page use the same shape and size.", "Lesezeichen auf der Startseite haben dieselbe Form und Grösse."))
        GroupTitle(t("Your shortcuts", "Deine Kacheln"))
        Panel {
            val list = settings.shortcuts
            list.forEachIndexed { i, s ->
                Row(Modifier.fillMaxWidth().clickable { edit = i }.padding(start = 16.dp, end = 4.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(s.name, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(s.url, color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Box(Modifier.size(40.dp).clip(CircleShape).clickable(enabled = i > 0) { settings.shortcuts = list.toMutableList().apply { add(i - 1, removeAt(i)) } }, contentAlignment = Alignment.Center) {
                        PrismIcon(Icon.Up, if (i > 0) C.muted else C.hairline, size = 18.dp)
                    }
                    Box(Modifier.size(40.dp).clip(CircleShape).clickable { settings.shortcuts = list.filterIndexed { j, _ -> j != i } }, contentAlignment = Alignment.Center) {
                        PrismIcon(Icon.Close, C.muted, size = 16.dp)
                    }
                }
            }
            if (list.isNotEmpty()) Line()
            ActionRow(t("Add shortcut", "Kachel hinzufügen")) { edit = -1 }
        }
        ResetButton { settings.reset("home.shortcuts", "tiles.style", "tiles.shape", "tiles.size", "tiles.perRow", "tiles.labels", "tiles.glass") }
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
                SwitchRow(t("Show names", "Namen anzeigen"), settings.bookmarkLabels, t("Folders always show their name.", "Ordner zeigen ihren Namen immer.")) { settings.bookmarkLabels = it }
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
                            PrismIcon(if (n.isFolder) Icon.Folder else Icon.Star, C.muted, size = 16.dp)
                            Spacer(Modifier.width(10.dp))
                            Text(n.title, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            Box(Modifier.size(44.dp).clip(CircleShape).clickable(enabled = i > 0) { settings.homeBookmarks = selected.toMutableList().apply { add(i - 1, removeAt(i)) } }, contentAlignment = Alignment.Center) {
                                PrismIcon(Icon.Up, if (i > 0) C.text else C.hairline, size = 20.dp)
                            }
                            Box(Modifier.size(44.dp).clip(CircleShape).clickable(enabled = i < selected.lastIndex) { settings.homeBookmarks = selected.toMutableList().apply { add(i + 1, removeAt(i)) } }, contentAlignment = Alignment.Center) {
                                PrismIcon(Icon.Down, if (i < selected.lastIndex) C.text else C.hairline, size = 20.dp)
                            }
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
            Text(t("No bookmarks yet. Tap „Bookmark“ in the menu on a page, or import an HTML file.", "Noch keine Lesezeichen. Tippe im Menü einer Seite auf „Merken“ oder importiere eine HTML-Datei."),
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
                if (n.isFolder) { PrismIcon(if (n.id in open) Icon.Down else Icon.Forward, C.muted, size = 14.dp); Spacer(Modifier.width(6.dp)) }
                Column(Modifier.weight(1f)) {
                    Text(n.title, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (n.url != null) Text(n.url.removePrefix("https://").removePrefix("www."), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    else Text(t("${n.children?.size ?: 0} items", "${n.children?.size ?: 0} Einträge"), color = C.muted, fontSize = 12.sp)
                }
                Box {
                    Box(Modifier.size(44.dp).clip(CircleShape).clickable { menu = true }, contentAlignment = Alignment.Center) { PrismIcon(Icon.More, C.muted, size = 20.dp) }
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

/* ==================== Einstellungen ==================== */

/* ---------- Allgemein ---------- */

@Composable
private fun GeneralPage(host: SettingsHost, open: (String) -> Unit) = PageColumn {
    GroupTitle(t("Default browser", "Standardbrowser"))
    Panel {
        if (host.isDefault()) Text(t("Prism is your default browser", "Prism ist dein Standardbrowser"), color = C.text, modifier = Modifier.padding(16.dp))
        else ActionRow(t("Make Prism the default browser", "Prism als Standardbrowser festlegen")) { host.makeDefault() }
    }
    GroupTitle(t("Startup", "Beim Start"))
    Panel {
        JumpRow(t("Reopen tabs from last time", "Tabs vom letzten Mal wieder öffnen"),
            (if (settings.keepTabs) t("On", "An") else t("Off", "Aus")) + " · " + t("Privacy → Keep on exit", "Datenschutz → Beim Beenden behalten")) { open("privacy") }
        Line()
        SwitchRow(t("Ask before closing all tabs", "Fragen, bevor alle Tabs geschlossen werden"), settings.confirmCloseAll) { settings.confirmCloseAll = it }
    }
    GroupTitle(t("Passwords", "Passwörter"))
    Panel {
        Text(t("Prism doesn't save passwords. Use a password manager app, it fills in logins in Prism too.",
            "Prism speichert keine Passwörter. Nimm eine Passwortmanager-App, sie füllt Anmeldungen auch in Prism aus."),
            color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
    }
    GroupTitle(t("Backup", "Sicherung"))
    Panel {
        ActionRow(t("Save settings and bookmarks to a file", "Einstellungen und Lesezeichen in eine Datei sichern")) { host.exportBackup() }
        Line()
        ActionRow(t("Restore from a file", "Aus einer Datei wiederherstellen")) { host.importBackup() }
    }
    Note(t("Includes your themes, tiles and bookmarks. Not included: the wallpaper, history and logins.",
        "Enthält deine Themes, Kacheln und Lesezeichen. Nicht enthalten: Hintergrundbild, Verlauf und Anmeldungen."))
}

/* ---------- Funktionen ---------- */

@Composable
private fun FeaturesPage() = PageColumn {
    GroupTitle(t("Private tabs", "Private Tabs"))
    Panel {
        SwitchRow(t("Offer private tabs", "Private Tabs anbieten"), settings.privateTabs,
            t("In the menu and the tab overview. Forget everything when closed.", "Im Menü und in der Tab-Übersicht. Vergessen alles beim Schliessen.")) { settings.privateTabs = it }
    }
    GroupTitle(t("On a page", "Auf einer Seite"))
    Panel {
        SwitchRow(t("Find on page", "Auf der Seite suchen"), settings.findInPage, t("In the menu", "Im Menü")) { settings.findInPage = it }
        Line()
        SwitchRow(t("Desktop site for new tabs", "Desktop-Ansicht für neue Tabs"), settings.desktopDefault,
            t("Single tabs: menu → Desktop site", "Einzelne Tabs: Menü → Desktop-Ansicht")) { settings.desktopDefault = it }
    }
    Note(t("Command palette, workspaces, containers, mouse gestures and keyboard shortcuts exist only on the computer.",
        "Befehlspalette, Arbeitsbereiche, Container, Mausgesten und Tastenkürzel gibt es nur am Computer."))
}

/* ---------- Suche ---------- */

@Composable
private fun SearchPage() {
    var customDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("Search engine", "Suchmaschine"))
        Panel {
            ENGINES.forEach { (id, name, _) -> RadioRow(name, settings.engine == id) { settings.engine = id } }
            if (settings.customEngineUrl.contains("%s")) RadioRow(settings.customEngineName.ifBlank { t("Own search", "Eigene Suche") }, settings.engine == "custom",
                hint = settings.customEngineUrl) { settings.engine = "custom" }
            Line()
            ActionRow(if (settings.customEngineUrl.isBlank()) t("Add own search engine", "Eigene Suchmaschine hinzufügen") else t("Edit own search engine", "Eigene Suchmaschine bearbeiten")) { customDialog = true }
        }
        Note(t("Used for the address bar and the search field on the start page.", "Für die Adressleiste und das Suchfeld auf der Startseite."))
        GroupTitle(t("Address bar", "Adressleiste"))
        Panel {
            SwitchRow(t("Suggest bookmarks and history", "Lesezeichen und Verlauf vorschlagen"), settings.suggestLocal,
                t("Only from this phone, nothing is sent", "Nur von diesem Handy, nichts wird gesendet")) { settings.suggestLocal = it }
        }
    }
    if (customDialog) TextDialog(t("Own search engine", "Eigene Suchmaschine"),
        listOf(t("Name", "Name") to settings.customEngineName, t("Address with %s for the search term", "Adresse mit %s für den Suchbegriff") to settings.customEngineUrl.ifBlank { "https://" }),
        onDismiss = { customDialog = false }) { (name, url) ->
        if (url.startsWith("https://") && url.contains("%s")) {
            settings.customEngineName = name.take(40); settings.customEngineUrl = url; settings.engine = "custom"
        } else if (url.isBlank() || url == "https://") {
            settings.customEngineName = ""; settings.customEngineUrl = ""; if (settings.engine == "custom") settings.engine = "ddg"
        }
        customDialog = false
    }
}

/* ---------- Datenschutz ---------- */

@Composable
private fun PrivacyPage(host: SettingsHost, open: (String) -> Unit) = PageColumn {
    val changed = { settings.detectPrivacyMode(); host.applyRuntime() }
    GroupTitle(t("Mode", "Modus"))
    Panel {
        ChoiceRow(null, listOf("null" to "Null", "normal" to "Normal", "ultra" to "Ultra"), settings.privacyMode) {
            settings.applyPrivacyMode(it)
            host.applyRuntime()
        }
        Text(
            when (settings.privacyMode) {
                "null" -> t("Like Chrome: Prism keeps everything. Standard tracking protection, nothing else blocked.", "Wie Chrome: Prism behält alles. Normaler Tracking-Schutz, sonst nichts blockiert.")
                "normal" -> t("Like Brave: Prism keeps everything. Strict tracking protection, HTTPS only, location blocked.", "Wie Brave: Prism behält alles. Strenger Tracking-Schutz, nur HTTPS, Standort blockiert.")
                "ultra" -> t("Nothing is kept: everything is cleared on exit. Every protection is on, camera and microphone are blocked too.", "Nichts bleibt: alles wird beim Beenden gelöscht. Jeder Schutz ist an, auch Kamera und Mikrofon sind blockiert.")
                else -> t("Custom: changed individually below.", "Eigene Auswahl: unten einzeln geändert.")
            },
            color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(start = 16.dp, end = 16.dp, bottom = 12.dp),
        )
    }
    Note(t("Each mode also sets the website permissions under Websites.", "Jeder Modus setzt auch die Berechtigungen unter Websites."))
    GroupTitle(t("Keep on exit", "Beim Beenden behalten"))
    Panel {
        SwitchRow(t("Open tabs", "Offene Tabs"), settings.keepTabs, t("Your tabs reopen at the next start", "Deine Tabs öffnen sich beim nächsten Start wieder")) { settings.keepTabs = it; changed() }
        SwitchRow(t("History", "Verlauf"), settings.keepHistory, t("Visited pages and address bar suggestions", "Besuchte Seiten und Vorschläge in der Adressleiste")) { settings.keepHistory = it; changed() }
        SwitchRow(t("Cookies and logins", "Cookies und Anmeldungen"), settings.keepCookies, t("Keeps you signed in on websites", "Hält dich bei Websites angemeldet")) { settings.keepCookies = it; changed() }
        SwitchRow(t("Cache", "Cache"), settings.keepCache, t("Sites load a little faster", "Seiten laden etwas schneller")) { settings.keepCache = it; changed() }
    }
    Note(t("On = kept. Off = cleared when Prism closes. Private tabs never keep anything.", "An = behalten. Aus = beim Schliessen von Prism gelöscht. Private Tabs behalten nie etwas."))
    GroupTitle(t("Protection", "Schutz"))
    Panel {
        ChoiceRow(t("Tracking protection", "Tracking-Schutz"), listOf("standard" to t("Standard", "Normal"), "strict" to t("Strict", "Streng")),
            if (settings.strictTracking) "strict" else "standard", hint = t("Strict also blocks trackers in embedded content.", "Streng blockiert auch Tracker in eingebetteten Inhalten.")) {
            settings.strictTracking = it == "strict"; changed()
        }
        Line()
        SwitchRow(t("HTTPS only", "Nur HTTPS"), settings.httpsOnly, t("Asks before opening unencrypted sites", "Fragt vor unverschlüsselten Seiten")) { settings.httpsOnly = it; changed() }
        SwitchRow(t("Tell websites not to sell my data (GPC)", "Websites sagen, meine Daten nicht zu verkaufen (GPC)"), settings.gpc) { settings.gpc = it; changed() }
        SwitchRow(t("Fingerprinting protection", "Schutz vor Fingerprinting"), settings.fingerprinting) { settings.fingerprinting = it; changed() }
        SwitchRow(t("Remove tracking from links", "Tracking aus Links entfernen"), settings.stripParams, t("For example utm_source and fbclid", "Zum Beispiel utm_source und fbclid")) { settings.stripParams = it; changed() }
    }
    GroupTitle(t("Cookie banners", "Cookie-Banner"))
    Panel {
        var missing by remember { mutableStateOf(false) }
        ActionRow(t("Hide cookie banners with uBlock", "Cookie-Banner mit uBlock ausblenden")) { host.openUBlockLists { ok -> missing = !ok } }
        if (missing) { Line(); JumpRow(t("uBlock Origin is off", "uBlock Origin ist aus"), t("Turn it on first", "Zuerst einschalten")) { open("extensions") } }
    }
    Note(t("Opens uBlock's filter lists. Under “Cookie notices” tick all lists and tap “Apply changes”. Banners are then hidden on most sites. On Android the engine can no longer reject them itself.",
        "Öffnet die Filterlisten von uBlock. Bei „Cookie notices“ alle Listen anhaken und „Apply changes“ tippen. Danach sind die Banner auf den meisten Seiten weg. Selbst ablehnen kann die Engine auf Android nicht mehr."))
    GroupTitle(t("Ad blocker", "Werbeblocker"))
    Panel { JumpRow("uBlock Origin", t("Privacy & Security → Extensions", "Datenschutz & Sicherheit → Erweiterungen")) { open("extensions") } }
    GroupTitle(t("Clear now", "Jetzt löschen"))
    Panel {
        ActionRow(t("Clear history", "Verlauf löschen")) { host.clearHistory() }
        Line()
        ActionRow(t("Clear history, cookies and cache", "Verlauf, Cookies und Cache löschen")) { host.clearNow() }
    }
    Note(t("Always on: third-party cookies are kept apart per site, no telemetry, no passwords saved.",
        "Immer an: Cookies von Drittanbietern sind pro Website getrennt, keine Telemetrie, keine gespeicherten Passwörter."))
}

/* ---------- Websites ---------- */

@Composable
private fun SitesPage(host: SettingsHost) = PageColumn {
    val changed = { settings.detectPrivacyMode(); host.applyRuntime() }
    val askBlock = listOf("ask" to t("Ask", "Fragen"), "block" to t("Block", "Blockieren"))
    GroupTitle(t("Default for all sites", "Standard für alle Websites"))
    Panel {
        ChoiceRow(t("Location", "Standort"), askBlock, settings.permLocation) { settings.permLocation = it; changed() }
        ChoiceRow(t("Camera", "Kamera"), askBlock, settings.permCamera) { settings.permCamera = it; changed() }
        ChoiceRow(t("Microphone", "Mikrofon"), askBlock, settings.permMicrophone) { settings.permMicrophone = it; changed() }
        Line()
        ChoiceRow(t("Autoplay", "Automatische Wiedergabe"), listOf("allow" to t("Allow", "Erlauben"), "block-audible" to t("No sound", "Ohne Ton"), "block-all" to t("Block", "Blockieren")),
            settings.autoplay, hint = t("Videos that start by themselves", "Videos, die von selbst starten")) { settings.autoplay = it }
        Line()
        Text(t("Notifications: always blocked", "Benachrichtigungen: immer blockiert"), color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
    }
    Note(t("„Ask“ shows a question when a site wants it, and Android asks once for Prism itself.",
        "„Fragen“ zeigt eine Frage, wenn eine Website es möchte, und Android fragt einmal für Prism selbst."))
    GroupTitle(t("Content", "Inhalte"))
    Panel {
        SwitchRow("JavaScript", settings.javascript, t("Off breaks most websites", "Aus macht die meisten Websites kaputt")) { settings.javascript = it; host.applyRuntime() }
        SwitchRow(t("Website fonts", "Schriften von Websites"), settings.webFonts, t("Off = system font, a little faster", "Aus = Systemschrift, etwas schneller")) { settings.webFonts = it; host.applyRuntime() }
    }
}

/* ---------- Erweiterungen (Werbeblocker) ---------- */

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
        Note(t("Tracking protection works without it too. uBlock Origin also removes ads. It updates itself.", "Der Tracking-Schutz wirkt auch ohne. uBlock Origin entfernt zusätzlich Werbung und aktualisiert sich selbst."))
    }
}

/* ---------- Leistung ---------- */

@Composable
private fun PerformancePage() = PageColumn {
    GroupTitle(t("Memory", "Speicher"))
    Panel {
        val options = listOf(0, 15, 30, 60, 120)
        val idx = options.indexOf(settings.sleepAfter).let { if (it < 0) 2 else it }
        SliderRow(t("Put inactive tabs to sleep", "Inaktive Tabs schlafen legen"), idx.toFloat(), 0f..4f, steps = 3,
            hint = t("Frees memory. A sleeping tab reloads when you open it.", "Gibt Speicher frei. Ein schlafender Tab lädt neu, wenn du ihn öffnest."),
            format = { when (val m = options[it.roundToInt()]) { 0 -> t("Never", "Nie"); 60 -> "1 h"; 120 -> "2 h"; else -> "$m min" } }) {
            settings.sleepAfter = options[it.roundToInt()]
        }
        Line()
        SwitchRow(t("Pause media in background tabs", "Medien in Hintergrund-Tabs pausieren"), settings.suspendMedia, t("For new tabs", "Für neue Tabs")) { settings.suspendMedia = it }
    }
    Note(t("Speed, Working and Gaming modes exist only on the computer.", "Die Modi Speed, Arbeiten und Gaming gibt es nur am Computer."))
    ResetButton { settings.reset("perf.sleepAfter", "perf.suspendMedia") }
}

/* ---------- Bedienung ---------- */

@Composable
private fun BrowsingPage(host: SettingsHost) = PageColumn {
    GroupTitle(t("Text and zoom", "Text und Zoom"))
    Panel {
        SliderRow(t("Text size", "Textgrösse"), settings.fontSize.toFloat(), 50f..200f, steps = 14, format = { "${it.roundToInt()} %" }) {
            settings.fontSize = (it / 10).roundToInt() * 10; host.applyRuntime()
        }
        SwitchRow(t("Adjust text size automatically", "Textgrösse automatisch anpassen"), settings.autoFontSize, t("Follows the phone's text size", "Folgt der Textgrösse des Handys")) { settings.autoFontSize = it; host.applyRuntime() }
        Line()
        SwitchRow(t("Always allow zoom", "Zoomen immer erlauben"), settings.forceZoom, t("Even on sites that block it", "Auch auf Seiten, die es sperren")) { settings.forceZoom = it; host.applyRuntime() }
        SwitchRow(t("Double-tap to zoom", "Doppeltippen zum Zoomen"), settings.doubleTapZoom) { settings.doubleTapZoom = it; host.applyRuntime() }
        SwitchRow(t("Zoom into input fields", "In Eingabefelder zoomen"), settings.inputAutoZoom) { settings.inputAutoZoom = it; host.applyRuntime() }
    }
    GroupTitle(t("Websites", "Websites"))
    Panel {
        ChoiceRow(t("Website appearance", "Aussehen von Websites"), listOf("system" to t("Like the phone", "Wie das Handy"), "dark" to t("Dark", "Dunkel"), "light" to t("Light", "Hell")),
            settings.siteTheme, hint = t("For sites that offer a dark mode", "Für Seiten mit dunklem Modus")) { settings.siteTheme = it; host.applyRuntime() }
    }
    ResetButton { settings.reset("browse.fontSize", "browse.autoFontSize", "browse.forceZoom", "browse.doubleTapZoom", "browse.inputAutoZoom", "browse.siteTheme"); host.applyRuntime() }
}

/* ---------- Downloads & Dateien ---------- */

@Composable
private fun DownloadsPage() = PageColumn {
    GroupTitle(t("Downloads", "Downloads"))
    Panel {
        SwitchRow(t("Ask before downloading", "Vor dem Herunterladen fragen"), settings.askDownload, t("Shows the file name first", "Zeigt zuerst den Dateinamen")) { settings.askDownload = it }
        Line()
        Text(t("Files are saved in the „Download“ folder. Android shows a notification when they're done.",
            "Dateien werden im Ordner „Download“ gespeichert. Android zeigt eine Benachrichtigung, wenn sie fertig sind."),
            color = C.muted, fontSize = 14.sp, modifier = Modifier.padding(16.dp))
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
    GroupTitle(t("Language for websites", "Sprache für Websites"))
    Panel {
        listOf("app" to t("Like Prism", "Wie Prism"), "en" to "English", "de" to "Deutsch", "fr" to "Français", "it" to "Italiano").forEach { (id, label) ->
            RadioRow(label, settings.webLanguage == id) { settings.webLanguage = id; host.applyRuntime() }
        }
    }
    Note(t("Websites that offer several languages show this one first. Translating pages exists only on the computer for now.",
        "Websites mit mehreren Sprachen zeigen zuerst diese. Seiten übersetzen gibt es vorerst nur am Computer."))
}

/* ---------- Netzwerk ---------- */

@Composable
private fun NetworkPage(host: SettingsHost) {
    var customDialog by remember { mutableStateOf(false) }
    PageColumn {
        GroupTitle(t("DNS over HTTPS", "DNS über HTTPS"))
        Panel {
            RadioRow(t("Off", "Aus"), settings.doh == "off", hint = t("Uses your network's DNS", "Nutzt den DNS deines Netzwerks")) { settings.doh = "off"; host.applyRuntime() }
            DOH_PROVIDERS.forEach { (id, name, _) -> RadioRow(name, settings.doh == id) { settings.doh = id; host.applyRuntime() } }
            RadioRow(t("Own address", "Eigene Adresse"), settings.doh == "custom", hint = settings.dohUrl.ifBlank { null }) { customDialog = true }
            Line()
            SwitchRow(t("Maximum protection", "Maximaler Schutz"), settings.dohStrict,
                t("Never fall back to the normal DNS. Some networks then won't work.", "Nie auf den normalen DNS zurückfallen. Manche Netzwerke gehen dann nicht.")) { settings.dohStrict = it; host.applyRuntime() }
        }
        Note(t("Hides which sites you look up from your network provider.", "Verbirgt vor deinem Netzanbieter, welche Seiten du aufrufst."))
        Note(t("Proxy settings come from Android (Wi-Fi settings).", "Proxy-Einstellungen kommen von Android (WLAN-Einstellungen)."))
    }
    if (customDialog) TextDialog(t("Own DNS server", "Eigener DNS-Server"), listOf(t("Address (https://…)", "Adresse (https://…)") to settings.dohUrl.ifBlank { "https://" }), onDismiss = { customDialog = false }) { (url) ->
        if (url.startsWith("https://") && url.length > 10) { settings.dohUrl = url; settings.doh = "custom"; host.applyRuntime() }
        customDialog = false
    }
}

/* ---------- Über Prism ---------- */

@Composable
private fun AboutPage(host: SettingsHost) = PageColumn {
    Panel {
        PrismFigure(Modifier.fillMaxWidth().padding(horizontal = 8.dp))
    }
    Note(t("A glass prism that splits one ray of light into five. Drag your finger over it to turn it.",
        "Ein Glasprisma, das einen Lichtstrahl in fünf teilt. Fahr mit dem Finger darüber, um es zu drehen."))
    GroupTitle(t("Version", "Version"))
    Panel {
        Text("Prism ${host.versionName()}", color = C.text, fontSize = 15.sp, modifier = Modifier.padding(start = 16.dp, top = 14.dp, end = 16.dp))
        Text(t("Firefox engine (GeckoView). No telemetry, no account. Open source (MPL 2.0).", "Firefox-Engine (GeckoView). Keine Telemetrie, kein Konto. Open Source (MPL 2.0)."),
            color = C.muted, fontSize = 13.sp, modifier = Modifier.padding(16.dp))
    }
    Note(t("New versions are on GitHub (erikspinnler/prism-browser) under Releases.", "Neue Versionen gibt es auf GitHub (erikspinnler/prism-browser) unter Releases."))
    Note(t("Built-in fonts: Nunito, Inter, Oswald, Lora and JetBrains Mono, under the SIL Open Font License 1.1.",
        "Eingebaute Schriften: Nunito, Inter, Oswald, Lora und JetBrains Mono, unter der SIL Open Font License 1.1."))
}
