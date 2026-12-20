package ch.prism.browser

import android.app.SearchManager
import android.app.role.RoleManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.StorageController
import org.mozilla.geckoview.WebExtension
import org.mozilla.geckoview.WebExtensionController
import java.text.DateFormat
import java.util.Calendar
import java.util.Date

class MainActivity : ComponentActivity(), SettingsHost {
    private lateinit var browser: Browser

    private val roleRequest = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        Toast.makeText(this, if (isDefault()) t("Prism is now your default browser", "Prism ist jetzt dein Standardbrowser") else t("Not changed", "Nicht geändert"), Toast.LENGTH_SHORT).show()
    }

    /** HTML-Datei mit Lesezeichen wählen (Android-Dateiauswahl, kein Speicherzugriff nötig) */
    private val pickBookmarks = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        val n = try {
            contentResolver.openInputStream(uri)?.bufferedReader()?.use { bookmarks.importHtml(it.readText()) } ?: 0
        } catch (e: Exception) { -1 }
        Toast.makeText(this, if (n < 0) t("Couldn't read the file", "Datei konnte nicht gelesen werden") else t("$n bookmarks imported", "$n Lesezeichen importiert"), Toast.LENGTH_SHORT).show()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Neuer Start (nicht nur gedreht): was beim Schliessen gelöscht werden soll, jetzt löschen.
        // Android beendet Apps oft ohne onDestroy, darum zusätzlich hier.
        if (savedInstanceState == null) clearOnClose()
        browser = Browser(applicationContext)
        browser.activityContext = this
        if (!handle(intent)) browser.newTab()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val tab = browser.tab
                when {
                    browser.fullScreen -> tab?.session?.exitFullScreen()
                    tab != null && tab.canGoBack -> tab.session.goBack()
                    tab != null && !tab.isHome -> browser.goHome(tab)
                    else -> { isEnabled = false; onBackPressedDispatcher.onBackPressed(); isEnabled = true }
                }
            }
        })

        setContent { PrismScreen() }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onDestroy() {
        browser.activityContext = null
        if (isFinishing) clearOnClose()
        super.onDestroy()
    }

    private fun clearOnClose() {
        var flags = 0L
        if (settings.clearCookies) flags = flags or StorageController.ClearFlags.COOKIES or StorageController.ClearFlags.SITE_DATA
        if (settings.clearCache) flags = flags or StorageController.ClearFlags.NETWORK_CACHE or StorageController.ClearFlags.IMAGE_CACHE
        if (flags != 0L) PrismApp.runtime(this).storageController.clearData(flags)
    }

    /** Link aus einer anderen App, „Teilen“ oder Websuche: in einem neuen Tab öffnen */
    private fun handle(intent: Intent?): Boolean {
        val target = when (intent?.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            Intent.ACTION_WEB_SEARCH -> intent.getStringExtra(SearchManager.QUERY)
            else -> null
        }?.takeIf { it.isNotBlank() } ?: return false
        browser.newTab(target)
        return true
    }

    override fun isDefault(): Boolean = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        getSystemService(RoleManager::class.java).isRoleHeld(RoleManager.ROLE_BROWSER)
    } else {
        packageManager.resolveActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://example.com")), 0)
            ?.activityInfo?.packageName == packageName
    }

    /** Android fragt selbst: „Prism als Standard-Browser-App festlegen?“ */
    override fun makeDefault() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val rm = getSystemService(RoleManager::class.java)
            if (rm.isRoleAvailable(RoleManager.ROLE_BROWSER) && !rm.isRoleHeld(RoleManager.ROLE_BROWSER)) {
                roleRequest.launch(rm.createRequestRoleIntent(RoleManager.ROLE_BROWSER)); return
            }
        }
        startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
    }

    /* ---------- uBlock Origin (nur auf Knopfdruck von addons.mozilla.org) ---------- */

    private val extensions get() = PrismApp.runtime(this).webExtensionController

    private fun withUBlock(done: (WebExtension?) -> Unit) {
        extensions.list().accept({ list -> runOnUiThread { done(list?.firstOrNull { it.id == UBLOCK_ID }) } }, { runOnUiThread { done(null) } })
    }

    override fun adblockState(done: (Boolean, Boolean) -> Unit) = withUBlock { ext -> done(ext != null, ext?.metaData?.enabled == true) }

    override fun adblockInstall(done: () -> Unit) {
        val controller = extensions
        controller.promptDelegate = object : WebExtensionController.PromptDelegate {
            override fun onInstallPromptRequest(extension: WebExtension, permissions: Array<String>, origins: Array<String>, dataCollectionPermissions: Array<String>): GeckoResult<WebExtension.PermissionPromptResponse> =
                GeckoResult.fromValue(WebExtension.PermissionPromptResponse(true, false, false))
            override fun onUpdatePrompt(extension: WebExtension, newPermissions: Array<String>, newOrigins: Array<String>, newDataCollectionPermissions: Array<String>): GeckoResult<AllowOrDeny> =
                GeckoResult.fromValue(AllowOrDeny.ALLOW)
        }
        controller.install(UBLOCK).accept({ ext ->
            runOnUiThread { Toast.makeText(this, t("uBlock Origin is active", "uBlock Origin ist aktiv") + " (${ext?.metaData?.version})", Toast.LENGTH_SHORT).show(); done() }
        }, { e ->
            runOnUiThread { Toast.makeText(this, t("Install failed: ", "Installation fehlgeschlagen: ") + e?.message, Toast.LENGTH_LONG).show(); done() }
        })
    }

    override fun adblockSetEnabled(on: Boolean, done: () -> Unit) = withUBlock { ext ->
        if (ext == null) { done(); return@withUBlock }
        val r = if (on) extensions.enable(ext, WebExtensionController.EnableSource.USER) else extensions.disable(ext, WebExtensionController.EnableSource.USER)
        r.accept({ runOnUiThread { done() } }, { runOnUiThread { done() } })
    }

    override fun adblockRemove(done: () -> Unit) = withUBlock { ext ->
        if (ext == null) { done(); return@withUBlock }
        extensions.uninstall(ext).accept({ runOnUiThread { done() } }, { runOnUiThread { done() } })
    }

    override fun importBookmarks() = pickBookmarks.launch(arrayOf("text/html", "application/xhtml+xml", "text/plain", "*/*"))
    override fun clearNow() = clearData()
    override fun applyRuntime() = PrismApp.apply(this)

    private fun clearData() {
        browser.history.clear()
        PrismApp.runtime(this).storageController.clearData(StorageController.ClearFlags.ALL)
        Toast.makeText(this, t("History, cookies and cache deleted", "Verlauf, Cookies und Cache gelöscht"), Toast.LENGTH_SHORT).show()
    }

    @Composable
    private fun PrismScreen() {
        MaterialTheme(colorScheme = darkColorScheme(primary = C.accent, background = C.base, surface = C.surface, onSurface = C.text)) {
            var showTabs by remember { mutableStateOf(false) }
            var showMenu by remember { mutableStateOf(false) }
            var showHistory by remember { mutableStateOf(false) }
            var showBookmarks by remember { mutableStateOf(false) }
            var showSettings by remember { mutableStateOf(false) }
            var folder by remember { mutableStateOf<BNode?>(null) }
            val tab = browser.tab

            Column(Modifier.fillMaxSize().background(C.base).systemBarsPadding().imePadding()) {
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    if (tab == null || tab.isHome) Home(onSubmit = { input -> tab?.let { browser.load(it, input) } }, onFolder = { folder = it })
                    if (tab != null) {
                        AndroidView(
                            factory = { GeckoView(it) },
                            update = { v -> if (v.session !== tab.session) { v.releaseSession(); v.setSession(tab.session) } },
                            modifier = Modifier.fillMaxSize().let { if (tab.isHome) it.height(0.dp) else it },
                        )
                    }
                }
                if (!browser.fullScreen && tab != null) {
                    if (tab.progress in 1..99) LinearProgressIndicator(progress = { tab.progress / 100f }, modifier = Modifier.fillMaxWidth().height(2.dp), color = C.accent, trackColor = Color.Transparent)
                    Toolbar(tab, onTabs = { showTabs = true }, onMenu = { showMenu = true })
                }
            }
            if (showTabs) TabsSheet { showTabs = false }
            if (showHistory) HistorySheet { showHistory = false }
            if (showBookmarks) FolderSheet(bookmarks.root) { showBookmarks = false }
            folder?.let { f -> FolderSheet(f) { folder = null } }
            if (showMenu) MenuSheet(
                onHistory = { showMenu = false; showHistory = true },
                onBookmarks = { showMenu = false; showBookmarks = true },
                onSettings = { showMenu = false; showSettings = true },
            ) { showMenu = false }
            if (showSettings) SettingsScreen(this@MainActivity) { showSettings = false }
        }
    }

    @Composable
    private fun Home(onSubmit: (String) -> Unit, onFolder: (BNode) -> Unit) {
        val theme = currentTheme()
        var now by remember { mutableStateOf(Date()) }
        LaunchedEffect(Unit) { while (true) { now = Date(); delay(15_000) } }
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val greeting = when (hour) {
            in 5..11 -> t("Good morning", "Guten Morgen")
            in 12..17 -> t("Good afternoon", "Guten Tag")
            in 18..21 -> t("Good evening", "Guten Abend")
            else -> t("Good night", "Gute Nacht")
        }.let { g -> settings.greetingName.trim().let { if (it.isEmpty()) g else "$g, $it" } }
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val homeBookmarks = if (settings.showBookmarks) settings.homeBookmarks.mapNotNull { bookmarks.find(it) } else emptyList()

        BoxWithConstraints(Modifier.fillMaxSize().themeBackdrop(theme)) {
        val minHeight = maxHeight
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = minHeight).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = when (settings.position) {
                "top" -> Arrangement.Top
                "bottom" -> Arrangement.Bottom
                else -> Arrangement.Center
            },
        ) {
            if (settings.position == "top") Spacer(Modifier.height(32.dp))
            for (id in settings.order) {
                when (id) {
                    "clock" -> if (settings.showClock) {
                        Text(DateFormat.getTimeInstance(DateFormat.SHORT).format(now), color = C.text, fontSize = 64.sp, fontWeight = FontWeight.Light, letterSpacing = (-2).sp)
                        if (settings.showDate) Text(DateFormat.getDateInstance(DateFormat.FULL).format(now), color = C.muted, fontSize = 14.sp)
                        Spacer(Modifier.height(8.dp))
                    }
                    "greeting" -> if (settings.showGreeting) {
                        Text(greeting, color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium)
                        Spacer(Modifier.height(24.dp))
                    }
                    "search" -> if (settings.showSearch) {
                        SearchField(onSubmit)
                        Spacer(Modifier.height(24.dp))
                    }
                    "shortcuts" -> if (settings.showShortcuts && settings.shortcuts.isNotEmpty()) {
                        TileRow(settings.shortcuts.map { s -> Triple(s.name, false) { onSubmit(s.url) } })
                        Spacer(Modifier.height(16.dp))
                    }
                    "bookmarks" -> if (homeBookmarks.isNotEmpty()) {
                        TileRow(homeBookmarks.map { n -> Triple(n.title, n.isFolder) { if (n.isFolder) onFolder(n) else n.url?.let(onSubmit) ?: Unit } })
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
        }
        }
    }

    /** Kacheln: Name, ist Ordner, Klick */
    @OptIn(ExperimentalLayoutApi::class)
    @Composable
    private fun TileRow(tiles: List<Triple<String, Boolean, () -> Unit>>) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            tiles.forEach { (name, isFolder, onClick) ->
                Column(Modifier.width(72.dp).clip(RoundedCornerShape(14.dp)).clickable(onClick = onClick), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(52.dp).background(C.surface.copy(alpha = 0.7f), RoundedCornerShape(14.dp)).border(1.dp, C.hairline, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                        if (isFolder) FolderIcon(C.text) else Text(name.take(1).uppercase(), color = C.text, fontSize = 20.sp, fontWeight = FontWeight.Medium)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(name, color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }

    /** Ordner-Symbol als Linie (wie am PC) */
    @Composable
    private fun FolderIcon(color: Color) {
        Canvas(Modifier.size(24.dp)) {
            val w = size.width
            val h = size.height
            val path = Path().apply {
                moveTo(w * 0.12f, h * 0.30f)
                lineTo(w * 0.40f, h * 0.30f)
                lineTo(w * 0.48f, h * 0.38f)
                lineTo(w * 0.88f, h * 0.38f)
                lineTo(w * 0.88f, h * 0.78f)
                lineTo(w * 0.12f, h * 0.78f)
                close()
            }
            drawPath(path, color, style = Stroke(width = 1.5.dp.toPx(), join = StrokeJoin.Round))
        }
    }

    /** Ordner als Liste von unten (Startseite: Ordner-Kachel, Menü: alle Lesezeichen). Unterordner öffnen sich darin. */
    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun FolderSheet(start: BNode, onClose: () -> Unit) {
        val stack = remember { mutableStateListOf(start) }
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val node = stack.last()
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (stack.size > 1) TextButton(onClick = { stack.removeAt(stack.lastIndex) }) { Text("←", color = C.text, fontSize = 18.sp) }
                Text(if (node.id == "root") t("Bookmarks", "Lesezeichen") else node.title, color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
            }
            val kids = node.children.orEmpty()
            if (kids.isEmpty()) Text(t("This folder is empty", "Dieser Ordner ist leer"), color = C.muted, modifier = Modifier.padding(20.dp))
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(kids) { _, c ->
                    Row(
                        Modifier.fillMaxWidth().clickable {
                            if (c.isFolder) stack.add(c) else { browser.tab?.let { browser.load(it, c.url!!) }; onClose() }
                        }.padding(horizontal = 20.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.size(32.dp).background(C.hairline, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                            if (c.isFolder) FolderIcon(C.muted) else Text(c.title.take(1).uppercase(), color = C.muted, fontSize = 13.sp)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(c.title, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(if (c.isFolder) t("${c.children?.size ?: 0} items", "${c.children?.size ?: 0} Einträge") else display(c.url ?: ""),
                                color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }

    @Composable
    private fun SearchField(onSubmit: (String) -> Unit) {
        var text by remember { mutableStateOf("") }
        val focus = LocalFocusManager.current
        BasicTextField(
            value = text, onValueChange = { text = it }, singleLine = true,
            textStyle = TextStyle(color = C.text, fontSize = 16.sp), cursorBrush = SolidColor(C.accent),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { if (text.isNotBlank()) { onSubmit(text); text = ""; focus.clearFocus() } }),
            modifier = Modifier.fillMaxWidth().height(52.dp).background(C.surface, RoundedCornerShape(16.dp)).border(1.dp, C.hairline, RoundedCornerShape(16.dp)).padding(horizontal = 18.dp),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (text.isEmpty()) Text(t("Search or enter address", "Suchen oder Adresse eingeben"), color = C.muted, fontSize = 16.sp)
                    inner()
                }
            },
        )
    }

    @Composable
    private fun Toolbar(tab: Tab, onTabs: () -> Unit, onMenu: () -> Unit) {
        var editing by remember { mutableStateOf(false) }
        var text by remember(tab.url, editing) { mutableStateOf(if (editing) tab.url else display(tab.url)) }
        val focus = LocalFocusManager.current
        Row(Modifier.fillMaxWidth().background(C.base).padding(horizontal = 8.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(
                value = text, onValueChange = { text = it }, singleLine = true,
                textStyle = TextStyle(color = C.text, fontSize = 15.sp), cursorBrush = SolidColor(C.accent),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
                keyboardActions = KeyboardActions(onGo = { browser.load(tab, text); focus.clearFocus() }),
                modifier = Modifier.weight(1f).height(44.dp).background(C.surface, RoundedCornerShape(12.dp)).padding(horizontal = 14.dp).onFocusChanged { editing = it.isFocused },
                decorationBox = { inner ->
                    Box(contentAlignment = Alignment.CenterStart) {
                        if (text.isEmpty()) Text(t("Search or enter address", "Suchen oder Adresse eingeben"), color = C.muted, fontSize = 15.sp)
                        inner()
                    }
                },
            )
            Spacer(Modifier.width(8.dp))
            Box(Modifier.size(44.dp).clickable(onClick = onTabs), contentAlignment = Alignment.Center) {
                Box(Modifier.size(24.dp).border(1.5.dp, C.text, RoundedCornerShape(6.dp)), contentAlignment = Alignment.Center) {
                    Text("${browser.tabs.size}", color = C.text, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                }
            }
            Box(Modifier.size(44.dp).clickable(onClick = onMenu), contentAlignment = Alignment.Center) {
                Text("⋮", color = C.text, fontSize = 22.sp)
            }
        }
    }

    private fun display(url: String) = url.removePrefix("https://").removePrefix("www.").removeSuffix("/")

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun TabsSheet(onClose: () -> Unit) {
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t("Tabs", "Tabs"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                TextButton(onClick = { browser.newTab(); onClose() }) { Text(t("New tab", "Neuer Tab"), color = C.accent) }
            }
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(browser.tabs) { i, tb ->
                    Row(
                        Modifier.fillMaxWidth().clickable { browser.current = i; onClose() }
                            .background(if (i == browser.current) C.hairline else Color.Transparent).padding(horizontal = 20.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(tb.title.ifBlank { if (tb.isHome) t("Home", "Startseite") else tb.url }, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (!tb.isHome) Text(display(tb.url), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Text("✕", color = C.muted, modifier = Modifier.clickable { browser.close(i) }.padding(8.dp))
                    }
                }
            }
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun HistorySheet(onClose: () -> Unit) {
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface) {
            Text(t("History", "Verlauf"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
            if (browser.history.isEmpty()) Text(t("Nothing yet. History is only kept until Prism closes.", "Noch leer. Der Verlauf bleibt nur, bis Prism geschlossen wird."), color = C.muted, modifier = Modifier.padding(20.dp))
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(browser.history) { _, v ->
                    Column(Modifier.fillMaxWidth().clickable { browser.tab?.let { browser.load(it, v.url) }; onClose() }.padding(horizontal = 20.dp, vertical = 10.dp)) {
                        Text(v.title, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(display(v.url), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun MenuSheet(onHistory: () -> Unit, onBookmarks: () -> Unit, onSettings: () -> Unit, onClose: () -> Unit) {
        val tab = browser.tab
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val url = tab?.url?.takeIf { it.startsWith("http") }
        val marked = url != null && bookmarks.byUrl(url) != null
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface) {
            Column(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                    TextButton(enabled = tab?.canGoBack == true, onClick = { tab?.session?.goBack(); onClose() }) { Text("←", fontSize = 20.sp) }
                    TextButton(enabled = tab?.canGoForward == true, onClick = { tab?.session?.goForward(); onClose() }) { Text("→", fontSize = 20.sp) }
                    TextButton(onClick = { tab?.session?.reload(); onClose() }) { Text("↻", fontSize = 20.sp) }
                    TextButton(enabled = url != null, onClick = {
                        if (url != null) {
                            val now = bookmarks.toggle(url, tab?.title ?: "")
                            Toast.makeText(this@MainActivity, if (now) t("Bookmark added", "Lesezeichen gesetzt") else t("Bookmark removed", "Lesezeichen entfernt"), Toast.LENGTH_SHORT).show()
                        }
                        onClose()
                    }) { Text(if (marked) "★" else "☆", fontSize = 20.sp, color = if (marked) C.accent else C.text) }
                    TextButton(onClick = { tab?.let { browser.goHome(it) }; onClose() }) { Text(t("Home", "Start")) }
                }
                HorizontalDivider(color = C.hairline)
                MenuItem(t("Share", "Teilen")) {
                    tab?.url?.takeIf { it.isNotBlank() }?.let {
                        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, it), null))
                    }
                    onClose()
                }
                MenuItem(t("Bookmarks", "Lesezeichen"), onClick = onBookmarks)
                MenuItem(t("History", "Verlauf"), onClick = onHistory)
                MenuItem(t("Settings", "Einstellungen"), onClick = onSettings)
                Text("Prism ${versionName()} · GeckoView", color = C.muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp))
            }
        }
    }

    @Composable
    private fun MenuItem(label: String, onClick: () -> Unit) {
        Text(label, color = C.text, fontSize = 15.sp, modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 20.dp, vertical = 14.dp))
    }

    override fun versionName(): String = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

    companion object {
        const val UBLOCK = "https://addons.mozilla.org/firefox/downloads/latest/ublock-origin/latest.xpi"
        const val UBLOCK_ID = "uBlock0@raymondhill.net"
    }
}
