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
import androidx.compose.foundation.horizontalScroll
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed as gridItemsIndexed
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import org.mozilla.geckoview.GeckoSession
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
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.unit.toSize
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.StorageController
import org.mozilla.geckoview.WebExtension
import org.mozilla.geckoview.WebExtensionController
import org.mozilla.geckoview.WebExtension.InstallException.ErrorCodes as InstallError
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

    /** Android-Berechtigungen für eine Website (Standort, Kamera, Mikrofon), nur wenn du im Dialog „Erlauben“ getippt hast */
    private var permissionDone: ((Boolean) -> Unit)? = null
    private val permissionRequest = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
        permissionDone?.invoke(result.isNotEmpty() && result.values.all { it }); permissionDone = null
    }

    /** Eigenes Hintergrundbild: wird in den App-Speicher kopiert (max. 2400 px), die Auswahl braucht keine Berechtigung */
    private val pickWallpaper = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        try {
            val bmp = contentResolver.openInputStream(uri)?.use { android.graphics.BitmapFactory.decodeStream(it) } ?: error("decode")
            val scale = minOf(1f, 2400f / maxOf(bmp.width, bmp.height))
            val small = if (scale < 1f) android.graphics.Bitmap.createScaledBitmap(bmp, (bmp.width * scale).toInt(), (bmp.height * scale).toInt(), true) else bmp
            val file = java.io.File(filesDir, "wallpaper-${System.currentTimeMillis()}.jpg")
            file.outputStream().use { small.compress(android.graphics.Bitmap.CompressFormat.JPEG, 88, it) }
            settings.wallpaper.takeIf { it.isNotBlank() }?.let { java.io.File(it).delete() }
            settings.wallpaper = file.absolutePath
            wallpaperCache = null
        } catch (e: Exception) {
            Toast.makeText(this, t("Couldn't open the picture", "Bild konnte nicht geöffnet werden"), Toast.LENGTH_SHORT).show()
        }
    }

    /** Sicherung: Einstellungen, eigene Themes und Lesezeichen als eine JSON-Datei */
    private val saveBackup = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri == null) return@registerForActivityResult
        try {
            val o = org.json.JSONObject().put("prism", 1).put("settings", settings.export()).put("bookmarks", bookmarks.exportJson())
            contentResolver.openOutputStream(uri)?.use { it.write(o.toString(2).toByteArray()) }
            Toast.makeText(this, t("Backup saved", "Sicherung gespeichert"), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, t("Couldn't save the backup", "Sicherung konnte nicht gespeichert werden"), Toast.LENGTH_SHORT).show()
        }
    }

    private val loadBackup = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        try {
            val o = org.json.JSONObject(contentResolver.openInputStream(uri)!!.bufferedReader().use { it.readText() })
            o.optJSONObject("settings")?.let { settings.importAll(it) }
            o.optJSONArray("bookmarks")?.let { bookmarks.importJson(it) }
            PrismApp.apply(this)
            Toast.makeText(this, t("Backup restored", "Sicherung wiederhergestellt"), Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            Toast.makeText(this, t("This isn't a Prism backup", "Das ist keine Prism-Sicherung"), Toast.LENGTH_SHORT).show()
        }
    }

    override fun pickWallpaper() = pickWallpaper.launch(arrayOf("image/*"))

    /** Eigene Schrift: wird geprüft und in den App-Speicher kopiert (Fonts.import) */
    private val pickFont = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        val name = Fonts.import(this, uri)
        Toast.makeText(this, if (name != null) t("Font added: $name", "Schrift hinzugefügt: $name")
            else t("This isn't a TTF or OTF font (max. 10 MB)", "Das ist keine TTF- oder OTF-Schrift (max. 10 MB)"), Toast.LENGTH_SHORT).show()
    }
    override fun pickFont() = pickFont.launch(arrayOf("font/ttf", "font/otf", "font/sfnt", "application/x-font-ttf", "application/x-font-otf", "application/vnd.ms-opentype", "application/octet-stream", "*/*"))
    override fun removeWallpaper() {
        settings.wallpaper.takeIf { it.isNotBlank() }?.let { java.io.File(it).delete() }
        settings.wallpaper = ""
        wallpaperCache = null
    }
    override fun exportBackup() = saveBackup.launch("prism-backup.json")
    override fun importBackup() = loadBackup.launch(arrayOf("application/json", "text/plain", "*/*"))
    override fun clearHistory() = browser.clearHistory()

    private var wallpaperCache: Pair<String, androidx.compose.ui.graphics.ImageBitmap>? = null
    private fun wallpaperBitmap(): androidx.compose.ui.graphics.ImageBitmap? {
        val path = settings.wallpaper
        if (path.isBlank()) return null
        wallpaperCache?.let { if (it.first == path) return it.second }
        val bmp = android.graphics.BitmapFactory.decodeFile(path)?.asImageBitmap() ?: return null
        wallpaperCache = path to bmp
        return bmp
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Neuer Start (nicht nur gedreht): was beim Schliessen gelöscht werden soll, jetzt löschen.
        // Android beendet Apps oft ohne onDestroy, darum zusätzlich hier.
        if (savedInstanceState == null) clearOnClose()
        browser = Browser(applicationContext)
        browser.activityContext = this
        browser.requestAndroidPermissions = { perms, done ->
            permissionDone = done
            permissionRequest.launch(perms)
        }
        val restored = savedInstanceState == null && browser.restoreTabs()
        if (!handle(intent) && !restored) browser.newTab()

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
        if (isFinishing) { clearOnClose(); browser.forgetOnClose() }
        super.onDestroy()
    }

    private fun clearOnClose() {
        var flags = 0L
        if (!settings.keepCookies) flags = flags or StorageController.ClearFlags.COOKIES or StorageController.ClearFlags.SITE_DATA
        if (!settings.keepCache) flags = flags or StorageController.ClearFlags.NETWORK_CACHE or StorageController.ClearFlags.IMAGE_CACHE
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

    /** Einstellungen offen? (Klassenweit, damit der uBlock-Knopf sie schliessen kann) */
    private var showSettings by mutableStateOf(false)

    override fun openUBlockLists(done: (Boolean) -> Unit) = withUBlock { ext ->
        val page = ext?.takeIf { it.metaData.enabled }?.metaData?.optionsPageUrl
        if (page == null) { done(false); return@withUBlock }
        browser.newTab(page.substringBeforeLast('/') + "/dashboard.html#3p-filters.html")
        showSettings = false
        done(true)
    }

    override fun adblockState(done: (Boolean, Boolean) -> Unit) = withUBlock { ext -> done(ext != null, ext?.metaData?.enabled == true) }

    /** Erlaubt die Installation ohne eigene Rückfrage: der Klick auf „Installieren“ ist die Zustimmung */
    private fun allowInstallPrompts() {
        extensions.promptDelegate = object : WebExtensionController.PromptDelegate {
            override fun onInstallPromptRequest(extension: WebExtension, permissions: Array<String>, origins: Array<String>, dataCollectionPermissions: Array<String>): GeckoResult<WebExtension.PermissionPromptResponse> =
                GeckoResult.fromValue(WebExtension.PermissionPromptResponse(true, true, false))
            override fun onUpdatePrompt(extension: WebExtension, newPermissions: Array<String>, newOrigins: Array<String>, newDataCollectionPermissions: Array<String>): GeckoResult<AllowOrDeny> =
                GeckoResult.fromValue(AllowOrDeny.ALLOW)
        }
    }

    override fun adblockInstall(done: () -> Unit) {
        allowInstallPrompts()
        // 1. Versuch: GeckoView lädt selbst von addons.mozilla.org
        extensions.install(UBLOCK, WebExtensionController.INSTALLATION_METHOD_MANAGER).accept({ ext -> installed(ext, done) }, { e ->
            // 2. Versuch: Prism lädt die Datei selbst und installiert sie aus dem App-Speicher
            Thread {
                val file = try { downloadUBlock() } catch (x: Exception) { null }
                runOnUiThread {
                    if (file == null) { failed(e, done); return@runOnUiThread }
                    extensions.install(android.net.Uri.fromFile(file).toString(), WebExtensionController.INSTALLATION_METHOD_FROM_FILE)
                        .accept({ ext -> file.delete(); installed(ext, done) }, { e2 -> file.delete(); failed(e2, done) })
                }
            }.start()
        })
    }

    private fun installed(ext: WebExtension?, done: () -> Unit) = runOnUiThread {
        Toast.makeText(this, t("uBlock Origin is active", "uBlock Origin ist aktiv") + (ext?.metaData?.version?.let { " ($it)" } ?: ""), Toast.LENGTH_SHORT).show()
        done()
    }

    private fun failed(e: Throwable?, done: () -> Unit) = runOnUiThread {
        Toast.makeText(this, t("Couldn't install uBlock Origin: ", "uBlock Origin konnte nicht installiert werden: ") + installError(e), Toast.LENGTH_LONG).show()
        done()
    }

    /** GeckoView meldet Fehler als Code, die Meldung selbst ist leer */
    private fun installError(e: Throwable?): String {
        val code = (e as? WebExtension.InstallException)?.code
        return when (code) {
            InstallError.ERROR_NETWORK_FAILURE -> t("no connection to addons.mozilla.org", "keine Verbindung zu addons.mozilla.org")
            InstallError.ERROR_CORRUPT_FILE, InstallError.ERROR_INCORRECT_HASH -> t("the download was damaged, try again", "der Download war beschädigt, bitte nochmals versuchen")
            InstallError.ERROR_SIGNEDSTATE_REQUIRED -> t("the file isn't signed by Mozilla", "die Datei ist nicht von Mozilla signiert")
            InstallError.ERROR_INCOMPATIBLE -> t("this version doesn't work with Prism yet", "diese Version passt noch nicht zu Prism")
            InstallError.ERROR_USER_CANCELED -> t("cancelled", "abgebrochen")
            InstallError.ERROR_BLOCKLISTED, InstallError.ERROR_SOFT_BLOCKED -> t("blocked by Mozilla", "von Mozilla gesperrt")
            null -> e?.message ?: t("unknown error", "unbekannter Fehler")
            else -> t("error $code", "Fehler $code")
        }
    }

    /** Lädt die aktuelle uBlock-Origin-Datei (nur auf Knopfdruck) in den Cache der App */
    private fun downloadUBlock(): java.io.File {
        var url = java.net.URL(UBLOCK)
        repeat(5) {
            val c = url.openConnection() as javax.net.ssl.HttpsURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15_000; c.readTimeout = 30_000
            val code = c.responseCode
            if (code in 300..399) {
                url = java.net.URL(url, c.getHeaderField("Location") ?: error("redirect"))
                if (url.protocol != "https") error("not https")
                c.disconnect(); return@repeat
            }
            if (code != 200) error("HTTP $code")
            val file = java.io.File(cacheDir, "ublock-origin.xpi")
            c.inputStream.use { input -> file.outputStream().use { input.copyTo(it) } }
            c.disconnect()
            return file
        }
        error("too many redirects")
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
        browser.clearHistory()
        PrismApp.runtime(this).storageController.clearData(StorageController.ClearFlags.ALL)
        Toast.makeText(this, t("History, cookies and cache deleted", "Verlauf, Cookies und Cache gelöscht"), Toast.LENGTH_SHORT).show()
    }

    @Composable
    private fun PrismScreen() {
        MaterialTheme(colorScheme = darkColorScheme(primary = C.accent, background = C.base, surface = C.surface, onSurface = C.text), typography = Fonts.typography()) {
            var showTabs by remember { mutableStateOf(false) }
            var showMenu by remember { mutableStateOf(false) }
            var showHistory by remember { mutableStateOf(false) }
            var showDownloads by remember { mutableStateOf(false) }
            var showBookmarks by remember { mutableStateOf(false) }
            var finding by remember { mutableStateOf(false) }
            var folder by remember { mutableStateOf<BNode?>(null) }
            val tab = browser.tab
            val bottom = settings.barPosition == "bottom"

            // Leistung: Tabs im Hintergrund nach der eingestellten Zeit schlafen legen
            LaunchedEffect(Unit) { while (true) { delay(60_000); browser.sleepIdle() } }

            Column(Modifier.fillMaxSize().background(C.base).systemBarsPadding().imePadding()) {
                val bar: @Composable () -> Unit = {
                    if (!browser.fullScreen && tab != null) {
                        if (finding && !tab.isHome) FindBar(tab) { finding = false }
                        else Toolbar(tab, bottom, onTabs = { showTabs = true }, onMenu = { showMenu = true })
                    }
                }
                val progress: @Composable () -> Unit = {
                    if (!browser.fullScreen && tab != null) Box(Modifier.fillMaxWidth().height(2.dp)) {
                        if (tab.progress in 1..99) LinearProgressIndicator(progress = { tab.progress / 100f }, modifier = Modifier.fillMaxSize(), color = C.accent, trackColor = Color.Transparent)
                    }
                }
                if (!bottom) { bar(); progress() }
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    if (tab != null) {
                        // Die Webansicht bleibt immer gleich gross, die Startseite liegt deckend darüber.
                        // (Früher 0 × 0 auf der Startseite: beim Vergrössern zeichnete GeckoView manchmal
                        // kein Bild mehr, bis die App kurz verlassen wurde → schwarzer Bildschirm.)
                        AndroidView(
                            factory = { GeckoView(it) },
                            update = { v ->
                                if (v.session !== tab.session) { v.releaseSession(); v.setSession(tab.session) }
                                if (!tab.isHome && tab.session.isOpen) { tab.session.setActive(true); tab.session.setFocused(true) }
                            },
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                    if (tab == null || tab.isHome) Home(onSubmit = { input -> tab?.let { browser.load(it, input) } }, onFolder = { folder = it })
                }
                if (bottom) { progress(); bar() }
            }
            if (showTabs) TabsSheet { showTabs = false }
            if (showHistory) HistorySheet { showHistory = false }
            if (showDownloads) DownloadsSheet { showDownloads = false }
            if (showBookmarks) FolderSheet(bookmarks.root) { showBookmarks = false }
            folder?.let { f -> FolderSheet(f) { folder = null } }
            if (showMenu) MenuSheet(
                onHistory = { showMenu = false; showHistory = true },
                onDownloads = { showMenu = false; showDownloads = true },
                onBookmarks = { showMenu = false; showBookmarks = true },
                onSettings = { showMenu = false; showSettings = true },
                onFind = { showMenu = false; finding = true },
            ) { showMenu = false }
            if (showSettings) SettingsScreen(this@MainActivity) { showSettings = false }
        }
    }

    /* ---------- Startseite (Neuer Tab) ---------- */

    @Composable
    private fun Home(onSubmit: (String) -> Unit, onFolder: (BNode) -> Unit) {
        val theme = currentTheme()
        var now by remember { mutableStateOf(Date()) }
        val seconds = settings.clockSeconds
        LaunchedEffect(seconds) { while (true) { now = Date(); delay(if (seconds) 1_000 else 15_000) } }
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val greeting = settings.greetingText.trim().ifEmpty {
            when (hour) {
                in 5..11 -> t("Good morning", "Guten Morgen")
                in 12..17 -> t("Good afternoon", "Guten Tag")
                in 18..21 -> t("Good evening", "Guten Abend")
                else -> t("Good night", "Gute Nacht")
            }
        }.let { g -> settings.greetingName.trim().let { if (it.isEmpty()) g else "$g, $it" } }
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val homeBookmarks = if (settings.showBookmarks) settings.homeBookmarks.mapNotNull { bookmarks.find(it) } else emptyList()
        val wallpaper = wallpaperBitmap()

        var homeOrigin by remember { mutableStateOf(androidx.compose.ui.geometry.Offset.Zero) }
        var homeSize by remember { mutableStateOf(androidx.compose.ui.geometry.Size.Zero) }
        val glass = HomeBackdrop(theme, wallpaper, settings.wallpaperDim, homeOrigin, homeSize)
        val glassTint = parseHex(settings.glassColor) ?: Color.White

        BoxWithConstraints(Modifier.fillMaxSize().themeBackdrop(theme).onGloballyPositioned {
            homeOrigin = it.positionInWindow(); homeSize = it.size.toSize()
        }) {
            val minHeight = maxHeight
            if (wallpaper != null) {
                androidx.compose.foundation.Image(wallpaper, null, contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                    modifier = Modifier.fillMaxSize().let { if (settings.wallpaperBlur > 0) it.blur(settings.wallpaperBlur.dp) else it })
                Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = settings.wallpaperDim.coerceIn(0f, 0.9f))))
            }
            // 9 Stellen wie am PC: drei Bänder (oben, Mitte, unten), darin links / Mitte / rechts.
            // Mehrere Elemente an derselben Stelle werden in fester Reihenfolge gestapelt.
            val place = settings.placement()
            @Composable
            fun Element(id: String) {
                when (id) {
                    "clock" -> if (settings.showClock) {
                        val style = TextStyle(color = C.text, fontFamily = Fonts.clock, fontSize = settings.clockSize.coerceIn(32, 120).sp,
                            fontWeight = clockWeight(), letterSpacing = (-settings.clockSize / 32f).sp)
                        if (settings.clockGlass) GlassText(clockText(now), style, frost = settings.glassStyle != "clear", tint = glassTint)
                        else Text(clockText(now), style = style, maxLines = 1)
                        if (settings.showDate) Text(
                            DateFormat.getDateInstance(if (settings.dateStyle == "short") DateFormat.MEDIUM else DateFormat.FULL).format(now),
                            color = C.muted, fontSize = 14.sp)
                        Spacer(Modifier.height(8.dp))
                    }
                    "greeting" -> if (settings.showGreeting) {
                        val style = TextStyle(color = C.text, fontFamily = Fonts.greeting, fontSize = 18.sp, fontWeight = FontWeight.Medium)
                        if (settings.greetingGlass) GlassText(greeting, style.copy(fontSize = 26.sp), frost = settings.glassStyle != "clear", tint = glassTint)
                        else Text(greeting, style = style)
                        Spacer(Modifier.height(20.dp))
                    }
                    "search" -> if (settings.showSearch) {
                        SearchField(onSubmit)
                        Spacer(Modifier.height(20.dp))
                    }
                    "shortcuts" -> if (settings.showShortcuts && settings.shortcuts.isNotEmpty()) {
                        Tiles(settings.shortcuts.map { s -> TileData(s.name, s.url, false) { onSubmit(s.url) } }, settings.tilesLabels)
                        Spacer(Modifier.height(16.dp))
                    }
                    "bookmarks" -> if (homeBookmarks.isNotEmpty()) {
                        Tiles(homeBookmarks.map { n -> TileData(n.title, n.url, n.isFolder) { if (n.isFolder) onFolder(n) else n.url?.let(onSubmit) ?: Unit } }, settings.bookmarkLabels)
                        Spacer(Modifier.height(16.dp))
                    }
                }
            }
            @Composable
            fun Band(row: Char) {
                for (col in listOf('l', 'c', 'r')) {
                    val here = HOME_ELEMENTS.filter { place[it] == "$row$col" }
                    if (here.isEmpty()) continue
                    Column(
                        Modifier.fillMaxWidth(),
                        horizontalAlignment = when (col) { 'l' -> Alignment.Start; 'r' -> Alignment.End; else -> Alignment.CenterHorizontally },
                    ) { here.forEach { Element(it) } }
                }
            }
            CompositionLocalProvider(LocalHomeBackdrop provides glass) {
                Column(
                    Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).heightIn(min = minHeight).padding(horizontal = 24.dp, vertical = 32.dp),
                ) {
                    Band('t')
                    Spacer(Modifier.weight(1f).heightIn(min = 12.dp))
                    Band('m')
                    Spacer(Modifier.weight(1f).heightIn(min = 12.dp))
                    Band('b')
                }
            }
        }
    }

    private fun clockText(now: Date): String {
        val h24 = when (settings.clockFormat) {
            "24" -> true
            "12" -> false
            else -> android.text.format.DateFormat.is24HourFormat(this)
        }
        val pattern = (if (h24) "HH:mm" else "h:mm") + (if (settings.clockSeconds) ":ss" else "")
        return java.text.SimpleDateFormat(pattern, java.util.Locale.getDefault()).format(now)
    }

    private fun clockWeight() = when (settings.clockWeight) {
        "thin" -> FontWeight.Thin
        "regular" -> FontWeight.Normal
        "medium" -> FontWeight.Medium
        else -> FontWeight.Light
    }

    private class TileData(val name: String, val url: String?, val isFolder: Boolean, val onClick: () -> Unit)

    private fun tileShape(size: Int) = when (settings.tilesShape) {
        "circle" -> RoundedCornerShape(50)
        "square" -> RoundedCornerShape(4.dp)
        else -> RoundedCornerShape((size * 0.27f).dp)
    }

    /** Kacheln und Lesezeichen: Raster oder Liste, Form, Grösse, Namen, Glas (wie am PC unter Kacheln) */
    @OptIn(ExperimentalLayoutApi::class)
    @Composable
    private fun Tiles(tiles: List<TileData>, labels: Boolean) {
        val size = when (settings.tilesSize) { "s" -> 44; "l" -> 64; else -> 52 }
        val shape = tileShape(size)
        val fill = if (settings.tilesGlass) C.glass else C.surface
        if (settings.tilesStyle == "dock") {
            // Dock: eine Reihe in einer Glasleiste, ohne Namen (Ordner zeigen ihn trotzdem nicht, das Symbol reicht)
            val dock = RoundedCornerShape((size / 2 + 10).dp)
            Row(
                Modifier.clip(dock).background(fill).border(1.dp, C.hairline, dock).horizontalScroll(rememberScrollState()).padding(10.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                tiles.forEach { tile ->
                    Box(Modifier.size(size.dp).clip(shape).background(C.text.copy(alpha = 0.06f)).clickable(onClick = tile.onClick), contentAlignment = Alignment.Center) {
                        if (tile.isFolder) PrismIcon(Icon.Folder, C.text, size = (size * 0.45f).dp)
                        else Text(tile.name.take(1).uppercase(), color = C.text, fontSize = (size * 0.38f).sp, fontWeight = FontWeight.Medium)
                    }
                }
            }
            return
        }
        if (settings.tilesStyle == "list") {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(C.radius.dp)).background(fill).border(1.dp, C.hairline, RoundedCornerShape(C.radius.dp))) {
                tiles.forEachIndexed { i, tile ->
                    if (i > 0) HorizontalDivider(color = C.hairline)
                    Row(Modifier.fillMaxWidth().clickable(onClick = tile.onClick).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(32.dp).background(C.hairline, tileShape(32)), contentAlignment = Alignment.Center) {
                            if (tile.isFolder) PrismIcon(Icon.Folder, C.muted, size = 18.dp) else Text(tile.name.take(1).uppercase(), color = C.text, fontSize = 13.sp)
                        }
                        Spacer(Modifier.width(12.dp))
                        Text(tile.name, color = C.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    }
                }
            }
            return
        }
        val perRow = settings.tilesPerRow
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            maxItemsInEachRow = if (perRow > 0) perRow else Int.MAX_VALUE,
            modifier = Modifier.fillMaxWidth(),
        ) {
            tiles.forEach { tile ->
                Column(Modifier.width((size + 20).dp).clip(RoundedCornerShape(14.dp)).clickable(onClick = tile.onClick), horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(size.dp).background(fill, shape).border(1.dp, C.hairline, shape), contentAlignment = Alignment.Center) {
                        if (tile.isFolder) PrismIcon(Icon.Folder, C.text, size = (size * 0.45f).dp)
                        else Text(tile.name.take(1).uppercase(), color = C.text, fontSize = (size * 0.38f).sp, fontWeight = FontWeight.Medium)
                    }
                    // Ordner zeigen ihren Namen immer
                    if (labels || tile.isFolder) {
                        Spacer(Modifier.height(6.dp))
                        Text(tile.name, color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }

    /** Ordner als Liste von unten (Startseite: Ordner-Kachel, Menü: alle Lesezeichen). Unterordner öffnen sich darin. */
    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun FolderSheet(start: BNode, onClose: () -> Unit) {
        val stack = remember { mutableStateListOf(start) }
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val node = stack.last()
        var renaming by remember { mutableStateOf<BNode?>(null) }
        var deleting by remember { mutableStateOf<BNode?>(null) }
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface, dragHandle = { SheetHandle() }) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (stack.size > 1) Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { stack.removeAt(stack.lastIndex) }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Back, C.text, size = 20.dp) }
                Text(if (node.id == "root") t("Bookmarks", "Lesezeichen") else node.title, color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp))
            }
            val kids = node.children.orEmpty().toList()
            if (kids.isEmpty()) Text(t("This folder is empty", "Dieser Ordner ist leer"), color = C.muted, modifier = Modifier.padding(20.dp))
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(kids, key = { _, c -> c.id }) { _, c ->
                    Row(
                        Modifier.fillMaxWidth().clickable {
                            if (c.isFolder) stack.add(c) else { browser.tab?.let { browser.load(it, c.url!!) }; onClose() }
                        }.padding(start = 20.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.size(32.dp).background(C.hairline, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
                            if (c.isFolder) PrismIcon(Icon.Folder, C.muted, size = 18.dp) else Text(c.title.take(1).uppercase(), color = C.muted, fontSize = 13.sp)
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(c.title, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(if (c.isFolder) t("${c.children?.size ?: 0} items", "${c.children?.size ?: 0} Einträge") else display(c.url ?: ""),
                                color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        // Bearbeiten direkt hier, nicht nur in den Einstellungen
                        var menu by remember { mutableStateOf(false) }
                        Box {
                            Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { menu = true }, contentAlignment = Alignment.Center) {
                                PrismIcon(Icon.More, C.muted, size = 20.dp)
                            }
                            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }, containerColor = C.surface) {
                                DropdownMenuItem(text = { Text(t("Rename", "Umbenennen"), color = C.text) }, onClick = { menu = false; renaming = c })
                                DropdownMenuItem(text = { Text(t("Delete", "Löschen"), color = C.text) }, onClick = {
                                    menu = false
                                    if (c.isFolder && !c.children.isNullOrEmpty()) deleting = c else bookmarks.remove(c.id)
                                })
                            }
                        }
                    }
                }
            }
        }
        renaming?.let { n ->
            TextDialog(t("Rename", "Umbenennen"), listOf(t("Name", "Name") to n.title), onDismiss = { renaming = null }) { (name) ->
                if (name.isNotBlank()) bookmarks.rename(n.id, name.take(120))
                renaming = null
            }
        }
        deleting?.let { n ->
            AlertDialog(
                onDismissRequest = { deleting = null }, containerColor = C.surface,
                title = { Text(t("Delete folder „${n.title}“ with ${n.children?.size ?: 0} items?", "Ordner „${n.title}“ mit ${n.children?.size ?: 0} Einträgen löschen?"), color = C.text) },
                confirmButton = { TextButton(onClick = { deleting = null; bookmarks.remove(n.id) }) { Text(t("Delete", "Löschen"), color = C.accent) } },
                dismissButton = { TextButton(onClick = { deleting = null }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
            )
        }
    }

    /** Suchfeld der Startseite: Glas, Fläche oder nur eine Linie (wie am PC unter Suchfeld) */
    @Composable
    private fun SearchField(onSubmit: (String) -> Unit) {
        var text by remember { mutableStateOf("") }
        val focus = LocalFocusManager.current
        val shape = RoundedCornerShape(C.radius.dp)
        val look = when (settings.searchStyle) {
            "solid" -> Modifier.background(C.surface, shape).border(1.dp, C.hairline, shape)
            "line" -> Modifier.drawBehind { drawLine(C.muted, Offset(0f, size.height - 1f), Offset(size.width, size.height - 1f), 1.dp.toPx()) }
            else -> Modifier.background(C.glass, shape).border(1.dp, C.hairline, shape)
        }
        BasicTextField(
            value = text, onValueChange = { text = it }, singleLine = true,
            textStyle = TextStyle(color = C.text, fontFamily = Fonts.ui, fontSize = 16.sp), cursorBrush = SolidColor(C.accent),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { if (text.isNotBlank()) { onSubmit(text); text = ""; focus.clearFocus() } }),
            modifier = Modifier.fillMaxWidth().height(52.dp).then(look).padding(horizontal = 18.dp),
            decorationBox = { inner ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    PrismIcon(Icon.Search, C.muted, size = 18.dp)
                    Spacer(Modifier.width(10.dp))
                    Box(contentAlignment = Alignment.CenterStart) {
                        if (text.isEmpty()) Text(settings.searchPlaceholder.ifBlank { t("Search with ${engineName()}", "Mit ${engineName()} suchen") }, color = C.muted, fontSize = 16.sp,
                            maxLines = 1, overflow = TextOverflow.Ellipsis)
                        inner()
                    }
                }
            },
        )
    }

    private fun engineName() = if (settings.engine == "custom") settings.customEngineName.ifBlank { t("own search", "eigene Suche") }
        else (ENGINES.firstOrNull { it.first == settings.engine } ?: ENGINES[0]).second

    /* ---------- Adressleiste ---------- */

    @Composable
    private fun Toolbar(tab: Tab, bottom: Boolean, onTabs: () -> Unit, onMenu: () -> Unit) {
        var editing by remember { mutableStateOf(false) }
        var text by remember(tab.url, editing) { mutableStateOf(if (editing) tab.url else display(tab.url)) }
        val focus = LocalFocusManager.current
        val q = text.trim()
        val suggestions = if (editing && settings.suggestLocal && q.length >= 2 && q != tab.url) {
            (bookmarks.search(q).map { it.title to it.url!! } +
                browser.history.asSequence().filter { it.title.contains(q, true) || it.url.contains(q, true) }.take(4).map { it.title to it.url })
                .distinctBy { it.second }.take(6)
        } else emptyList()
        val list: @Composable () -> Unit = {
            if (suggestions.isNotEmpty()) Column(Modifier.fillMaxWidth().background(C.base).padding(horizontal = 12.dp, vertical = 4.dp)) {
                suggestions.forEach { (title, url) ->
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { browser.load(tab, url); focus.clearFocus() }.padding(horizontal = 8.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        PrismIcon(if (bookmarks.byUrl(url) != null) Icon.Star else Icon.History, C.muted, size = 18.dp)
                        Spacer(Modifier.width(12.dp))
                        Column(Modifier.weight(1f)) {
                            Text(title, color = C.text, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(display(url), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
        Column {
            if (bottom) list()
            Row(Modifier.fillMaxWidth().background(C.base).padding(start = 12.dp, end = 4.dp, top = if (bottom) 6.dp else 8.dp, bottom = if (bottom) 8.dp else 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                BasicTextField(
                    value = text, onValueChange = { text = it }, singleLine = true,
                    textStyle = TextStyle(color = C.text, fontFamily = Fonts.ui, fontSize = 15.sp), cursorBrush = SolidColor(C.accent),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { browser.load(tab, text); focus.clearFocus() }),
                    modifier = Modifier.weight(1f).height(44.dp).background(C.surface, RoundedCornerShape(22.dp)).border(1.dp, C.hairline, RoundedCornerShape(22.dp))
                        .padding(horizontal = 16.dp).onFocusChanged { editing = it.isFocused },
                    decorationBox = { inner ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (tab.isPrivate) { PrismIcon(Icon.Private, C.accent, size = 18.dp); Spacer(Modifier.width(8.dp)) }
                            Box(contentAlignment = Alignment.CenterStart) {
                                if (text.isEmpty()) Text(t("Search or enter address", "Suchen oder Adresse eingeben"), color = C.muted, fontSize = 15.sp)
                                inner()
                            }
                        }
                    },
                )
                Spacer(Modifier.width(4.dp))
                if (settings.showTabCount) Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable(onClick = onTabs), contentAlignment = Alignment.Center) {
                    Box(Modifier.size(22.dp).border(1.75.dp, C.text, RoundedCornerShape(6.dp)), contentAlignment = Alignment.Center) {
                        Text("${browser.tabs.size}", color = C.text, fontSize = 11.sp, fontWeight = FontWeight.Medium)
                    }
                }
                Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable(onClick = onMenu), contentAlignment = Alignment.Center) {
                    PrismIcon(Icon.More, C.text)
                }
            }
            if (!bottom) list()
        }
    }

    /** Auf der Seite suchen (Funktionen): Treffer x von y, vor und zurück */
    @Composable
    private fun FindBar(tab: Tab, onClose: () -> Unit) {
        var text by remember { mutableStateOf("") }
        var result by remember { mutableStateOf("") }
        val finder = tab.session.finder
        fun run(query: String?, back: Boolean = false) {
            finder.find(query, if (back) GeckoSession.FINDER_FIND_BACKWARDS else 0).accept({ r ->
                runOnUiThread { result = if (r == null || !r.found) t("No matches", "Keine Treffer") else "${r.current}/${r.total}" }
            }, { })
        }
        Row(Modifier.fillMaxWidth().background(C.base).padding(start = 12.dp, end = 4.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            BasicTextField(
                value = text, onValueChange = { text = it; if (it.isNotEmpty()) run(it) else { finder.clear(); result = "" } }, singleLine = true,
                textStyle = TextStyle(color = C.text, fontFamily = Fonts.ui, fontSize = 15.sp), cursorBrush = SolidColor(C.accent),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { if (text.isNotEmpty()) run(null) }),
                modifier = Modifier.weight(1f).height(44.dp).background(C.surface, RoundedCornerShape(22.dp)).border(1.dp, C.hairline, RoundedCornerShape(22.dp)).padding(horizontal = 16.dp),
                decorationBox = { inner ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (text.isEmpty()) Text(t("Find on page", "Auf der Seite suchen"), color = C.muted, fontSize = 15.sp)
                            inner()
                        }
                        Text(result, color = C.muted, fontSize = 13.sp)
                    }
                },
            )
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable(enabled = text.isNotEmpty()) { run(null, back = true) }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Up, C.text, size = 20.dp) }
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable(enabled = text.isNotEmpty()) { run(null) }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Down, C.text, size = 20.dp) }
            Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { finder.clear(); onClose() }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Close, C.text, size = 20.dp) }
        }
    }

    private fun display(url: String) = url.removePrefix("https://").removePrefix("www.").removeSuffix("/")

    /* ---------- Tabs ---------- */

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun TabsSheet(onClose: () -> Unit) {
        var confirmAll by remember { mutableStateOf(false) }
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface, dragHandle = { SheetHandle() }) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t("Tabs", "Tabs") + " · ${browser.tabs.size}", color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                if (settings.privateTabs) Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { browser.newTab(isPrivate = true); onClose() }, contentAlignment = Alignment.Center) {
                    PrismIcon(Icon.Private, C.text, size = 20.dp)
                }
                Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { browser.newTab(); onClose() }, contentAlignment = Alignment.Center) {
                    PrismIcon(Icon.Plus, C.accent, size = 22.dp)
                }
            }
            val tabs = browser.tabs
            if (settings.tabsStyle == "grid") {
                LazyVerticalGrid(GridCells.Fixed(2), Modifier.fillMaxWidth().heightIn(max = 520.dp), contentPadding = PaddingValues(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    gridItemsIndexed(tabs) { i, tb ->
                        val on = i == browser.current
                        Column(Modifier.clip(RoundedCornerShape(C.radius.dp)).background(if (on) C.hairline else C.glass)
                            .border(if (on) 1.5.dp else 1.dp, if (on) C.accent else C.hairline, RoundedCornerShape(C.radius.dp))
                            .clickable { browser.current = i; onClose() }.padding(12.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (tb.isPrivate) { PrismIcon(Icon.Private, C.muted, size = 14.dp); Spacer(Modifier.width(6.dp)) }
                                Text(tabTitle(tb), color = C.text, fontSize = 14.sp, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                                Box(Modifier.size(28.dp).clip(RoundedCornerShape(14.dp)).clickable { browser.close(i) }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Close, C.muted, size = 14.dp) }
                            }
                            Spacer(Modifier.height(6.dp))
                            Text(if (tb.isHome) t("Start page", "Startseite") else display(tb.url), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            } else LazyColumn(Modifier.fillMaxWidth().padding(top = 4.dp)) {
                itemsIndexed(tabs) { i, tb ->
                    Row(
                        Modifier.fillMaxWidth().clickable { browser.current = i; onClose() }
                            .background(if (i == browser.current) C.hairline else Color.Transparent).padding(start = 20.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (tb.isPrivate) { PrismIcon(Icon.Private, C.muted, size = 16.dp); Spacer(Modifier.width(10.dp)) }
                        Column(Modifier.weight(1f)) {
                            Text(tabTitle(tb), color = if (tb.asleep) C.muted else C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            if (!tb.isHome) Text(display(tb.url) + if (tb.asleep) t(" · asleep", " · schläft") else "", color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Box(Modifier.size(40.dp).clip(RoundedCornerShape(20.dp)).clickable { browser.close(i) }, contentAlignment = Alignment.Center) { PrismIcon(Icon.Close, C.muted, size = 18.dp) }
                    }
                }
            }
            if (browser.tabs.size > 1) TextButton(onClick = { if (settings.confirmCloseAll) confirmAll = true else { browser.closeAll(); onClose() } },
                modifier = Modifier.padding(start = 12.dp, bottom = 16.dp)) { Text(t("Close all tabs", "Alle Tabs schliessen"), color = C.muted) }
            else Spacer(Modifier.height(16.dp))
        }
        if (confirmAll) AlertDialog(
            onDismissRequest = { confirmAll = false }, containerColor = C.surface,
            title = { Text(t("Close all ${browser.tabs.size} tabs?", "Alle ${browser.tabs.size} Tabs schliessen?"), color = C.text) },
            confirmButton = { TextButton(onClick = { confirmAll = false; browser.closeAll(); onClose() }) { Text(t("Close all", "Alle schliessen"), color = C.accent) } },
            dismissButton = { TextButton(onClick = { confirmAll = false }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
        )
    }

    private fun tabTitle(tb: Tab) = tb.title.ifBlank { if (tb.isHome) t("Start page", "Startseite") else display(tb.url) }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun HistorySheet(onClose: () -> Unit) {
        var confirmClear by remember { mutableStateOf(false) }
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface, dragHandle = { SheetHandle() }) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t("History", "Verlauf"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
                if (browser.history.isNotEmpty()) TextButton(onClick = { confirmClear = true }) { Text(t("Clear all", "Alles löschen"), color = C.accent) }
            }
            if (browser.history.isEmpty()) Text(
                if (settings.keepHistory) t("Nothing yet.", "Noch leer.")
                else t("Nothing yet. History is cleared when Prism closes.", "Noch leer. Der Verlauf wird gelöscht, wenn Prism geschlossen wird."),
                color = C.muted, modifier = Modifier.padding(20.dp))
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(browser.history.toList()) { _, v ->
                    Row(
                        Modifier.fillMaxWidth().clickable { browser.tab?.let { browser.load(it, v.url) }; onClose() }.padding(start = 20.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(v.title, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(display(v.url), color = C.muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { browser.removeHistory(v) }, contentAlignment = Alignment.Center) {
                            PrismIcon(Icon.Close, C.muted, size = 16.dp)
                        }
                    }
                }
            }
        }
        if (confirmClear) AlertDialog(
            onDismissRequest = { confirmClear = false }, containerColor = C.surface,
            title = { Text(t("Clear the whole history?", "Den ganzen Verlauf löschen?"), color = C.text) },
            text = { Text(t("${browser.history.size} pages. This can't be undone.", "${browser.history.size} Seiten. Das lässt sich nicht rückgängig machen."), color = C.muted) },
            confirmButton = { TextButton(onClick = { confirmClear = false; browser.clearHistory() }) { Text(t("Clear all", "Alles löschen"), color = C.accent) } },
            dismissButton = { TextButton(onClick = { confirmClear = false }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
        )
    }

    /* ---------- Downloads (⋮ → Downloads) ---------- */

    /** Ein Download, den Prism über den Android-DownloadManager gestartet hat */
    private class Dl(val id: Long, val name: String, val status: Int, val done: Long, val total: Long, val time: Long)

    private val downloadManager get() = getSystemService(DOWNLOAD_SERVICE) as android.app.DownloadManager

    /** Die eigenen Downloads, neueste zuerst (Android zeigt jeder App nur ihre eigenen) */
    private fun queryDownloads(): List<Dl> = try {
        downloadManager.query(android.app.DownloadManager.Query())?.use { c ->
            val out = mutableListOf<Dl>()
            fun col(n: String) = c.getColumnIndexOrThrow(n)
            val iId = col(android.app.DownloadManager.COLUMN_ID); val iTitle = col(android.app.DownloadManager.COLUMN_TITLE)
            val iStatus = col(android.app.DownloadManager.COLUMN_STATUS); val iDone = col(android.app.DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
            val iTotal = col(android.app.DownloadManager.COLUMN_TOTAL_SIZE_BYTES); val iTime = col(android.app.DownloadManager.COLUMN_LAST_MODIFIED_TIMESTAMP)
            while (c.moveToNext()) out += Dl(c.getLong(iId), c.getString(iTitle) ?: "", c.getInt(iStatus), c.getLong(iDone), c.getLong(iTotal), c.getLong(iTime))
            out.sortedByDescending { it.time }
        } ?: emptyList()
    } catch (e: Exception) { emptyList() }

    private fun sizeText(b: Long): String = when {
        b <= 0 -> ""
        b < 1024 * 1024 -> "${(b / 1024).coerceAtLeast(1)} KB"
        else -> String.format(java.util.Locale.getDefault(), "%.1f MB", b / 1048576.0)
    }

    /** Fertige Datei mit der passenden App öffnen (APKs mit dem Android-Installer) */
    private fun openDownload(d: Dl) {
        try {
            val uri = downloadManager.getUriForDownloadedFile(d.id) ?: error("missing")
            val type = downloadManager.getMimeTypeForDownloadedFile(d.id) ?: "*/*"
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            Toast.makeText(this, t("No app can open this file", "Keine App kann diese Datei öffnen"), Toast.LENGTH_SHORT).show()
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun DownloadsSheet(onClose: () -> Unit) {
        var list by remember { mutableStateOf(queryDownloads()) }
        var remove by remember { mutableStateOf<Dl?>(null) }
        // Laufende Downloads: jede Sekunde neu lesen, solange das Blatt offen ist
        LaunchedEffect(Unit) { while (true) { delay(1_000); list = queryDownloads() } }
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface, dragHandle = { SheetHandle() }) {
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(t("Downloads", "Downloads"), color = C.text, fontSize = 18.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
                TextButton(onClick = {
                    try { startActivity(Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { }
                }) { Text(t("Folder", "Ordner"), color = C.accent) }
            }
            if (list.isEmpty()) Text(t("Nothing downloaded yet. Files are saved in the „Download“ folder.", "Noch nichts heruntergeladen. Dateien landen im Ordner „Download“."),
                color = C.muted, modifier = Modifier.padding(20.dp))
            LazyColumn(Modifier.fillMaxWidth().padding(bottom = 24.dp)) {
                itemsIndexed(list, key = { _, d -> d.id }) { _, d ->
                    val ok = d.status == android.app.DownloadManager.STATUS_SUCCESSFUL
                    val state = when (d.status) {
                        android.app.DownloadManager.STATUS_SUCCESSFUL -> sizeText(d.total.coerceAtLeast(d.done))
                        android.app.DownloadManager.STATUS_FAILED -> t("Failed", "Fehlgeschlagen")
                        android.app.DownloadManager.STATUS_PAUSED -> t("Paused", "Pausiert")
                        else -> if (d.total > 0) "${(d.done * 100 / d.total)} % · ${sizeText(d.done)} / ${sizeText(d.total)}" else t("Waiting …", "Wartet …")
                    }
                    Row(
                        Modifier.fillMaxWidth().clickable(enabled = ok) { openDownload(d) }.padding(start = 20.dp, end = 4.dp, top = 4.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(d.name, color = C.text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(state, color = C.muted, fontSize = 12.sp, maxLines = 1)
                            if (!ok && d.status != android.app.DownloadManager.STATUS_FAILED && d.total > 0)
                                LinearProgressIndicator(progress = { d.done.toFloat() / d.total }, color = C.accent, trackColor = C.hairline,
                                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp, end = 12.dp))
                        }
                        Box(Modifier.size(44.dp).clip(RoundedCornerShape(22.dp)).clickable { remove = d }, contentAlignment = Alignment.Center) {
                            PrismIcon(Icon.Close, C.muted, size = 16.dp)
                        }
                    }
                }
            }
        }
        remove?.let { d ->
            AlertDialog(
                onDismissRequest = { remove = null }, containerColor = C.surface,
                title = { Text(t("Delete “${d.name}”?", "„${d.name}“ löschen?"), color = C.text) },
                text = { Text(t("The file is removed from the phone too.", "Die Datei wird auch vom Handy gelöscht."), color = C.muted) },
                confirmButton = { TextButton(onClick = { downloadManager.remove(d.id); remove = null; list = queryDownloads() }) { Text(t("Delete", "Löschen"), color = C.accent) } },
                dismissButton = { TextButton(onClick = { remove = null }) { Text(t("Cancel", "Abbrechen"), color = C.muted) } },
            )
        }
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Composable
    private fun MenuSheet(onHistory: () -> Unit, onDownloads: () -> Unit, onBookmarks: () -> Unit, onSettings: () -> Unit, onFind: () -> Unit, onClose: () -> Unit) {
        val tab = browser.tab
        @Suppress("UNUSED_VARIABLE") val v = bookmarks.version
        val url = tab?.url?.takeIf { it.startsWith("http") }
        val marked = url != null && bookmarks.byUrl(url) != null
        ModalBottomSheet(onDismissRequest = onClose, containerColor = C.surface, dragHandle = { SheetHandle() }) {
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(bottom = 16.dp)) {
                // Seite, um die es geht
                if (tab != null && !tab.isHome) {
                    Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp).padding(bottom = 16.dp)) {
                        Text(tab.title.ifBlank { display(tab.url) }, color = C.text, fontSize = 16.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(display(tab.url), color = C.muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                // Fünf gleich grosse Knöpfe in einer Reihe
                Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                    ActionButton(Icon.Back, t("Back", "Zurück"), enabled = tab?.canGoBack == true) { tab?.session?.goBack(); onClose() }
                    ActionButton(Icon.Forward, t("Forward", "Vor"), enabled = tab?.canGoForward == true) { tab?.session?.goForward(); onClose() }
                    ActionButton(Icon.Reload, t("Reload", "Neu laden"), enabled = tab != null && !tab.isHome) { tab?.session?.reload(); onClose() }
                    ActionButton(if (marked) Icon.StarFilled else Icon.Star, if (marked) t("Saved", "Gespeichert") else t("Bookmark", "Merken"),
                        enabled = url != null, tint = if (marked) C.accent else C.text) {
                        if (url != null) {
                            val now = bookmarks.toggle(url, tab?.title ?: "")
                            Toast.makeText(this@MainActivity, if (now) t("Bookmark added", "Lesezeichen gesetzt") else t("Bookmark removed", "Lesezeichen entfernt"), Toast.LENGTH_SHORT).show()
                        }
                        onClose()
                    }
                    ActionButton(Icon.Home, t("Home", "Start"), enabled = tab != null && !tab.isHome) { tab?.let { browser.goHome(it) }; onClose() }
                }
                Spacer(Modifier.height(12.dp))
                // Liste in einer Glas-Karte
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(C.text.copy(alpha = 0.04f)).border(1.dp, C.hairline, RoundedCornerShape(16.dp))) {
                    MenuItem(Icon.Plus, t("New tab", "Neuer Tab")) { browser.newTab(); onClose() }
                    if (settings.privateTabs) {
                        MenuDivider()
                        MenuItem(Icon.Private, t("New private tab", "Neuer privater Tab")) { browser.newTab(isPrivate = true); onClose() }
                    }
                }
                Spacer(Modifier.height(8.dp))
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(C.text.copy(alpha = 0.04f)).border(1.dp, C.hairline, RoundedCornerShape(16.dp))) {
                    if (settings.findInPage) {
                        MenuItem(Icon.Search, t("Find on page", "Auf der Seite suchen"), enabled = url != null, onClick = onFind)
                        MenuDivider()
                    }
                    MenuToggle(Icon.Desktop, t("Desktop site", "Desktop-Ansicht"), tab?.desktop == true, enabled = tab != null) { on ->
                        tab?.let { browser.setDesktop(it, on) }
                        onClose()
                    }
                    MenuDivider()
                    MenuItem(Icon.Share, t("Share", "Teilen"), enabled = url != null) {
                        url?.let { startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, it), null)) }
                        onClose()
                    }
                }
                Spacer(Modifier.height(8.dp))
                Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).clip(RoundedCornerShape(16.dp)).background(C.text.copy(alpha = 0.04f)).border(1.dp, C.hairline, RoundedCornerShape(16.dp))) {
                    MenuItem(Icon.Bookmarks, t("Bookmarks", "Lesezeichen"), onClick = onBookmarks)
                    MenuDivider()
                    MenuItem(Icon.History, t("History", "Verlauf"), onClick = onHistory)
                    MenuDivider()
                    MenuItem(Icon.Down, t("Downloads", "Downloads"), onClick = onDownloads)
                    MenuDivider()
                    MenuItem(Icon.Settings, t("Settings", "Einstellungen"), onClick = onSettings)
                }
                Row(Modifier.padding(horizontal = 20.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    PrismFigure(Modifier.width(40.dp), interactive = false, stroke = 0.9.dp, crop = true)
                    Spacer(Modifier.width(10.dp))
                    Text("Prism ${versionName()}", color = C.muted, fontSize = 12.sp)
                }
            }
        }
    }

    /** Griff oben am Blatt, schmal und ruhig */
    @Composable
    private fun SheetHandle() {
        Box(Modifier.padding(top = 10.dp, bottom = 14.dp).size(width = 36.dp, height = 4.dp).background(C.text.copy(alpha = 0.2f), RoundedCornerShape(2.dp)))
    }

    /** Runder Knopf mit Icon und kurzem Namen darunter; alle gleich gross */
    @Composable
    private fun ActionButton(icon: Icon, label: String, enabled: Boolean = true, tint: Color = C.text, onClick: () -> Unit) {
        val alpha = if (enabled) 1f else 0.35f
        Column(Modifier.width(64.dp).clip(RoundedCornerShape(16.dp)).clickable(enabled = enabled, onClick = onClick).padding(vertical = 6.dp),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(48.dp).background(C.text.copy(alpha = 0.06f * alpha), RoundedCornerShape(24.dp)).border(1.dp, C.hairline, RoundedCornerShape(24.dp)),
                contentAlignment = Alignment.Center) {
                PrismIcon(icon, tint.copy(alpha = alpha))
            }
            Spacer(Modifier.height(6.dp))
            Text(label, color = C.muted.copy(alpha = C.muted.alpha * alpha), fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }

    @Composable
    private fun MenuItem(icon: Icon, label: String, enabled: Boolean = true, onClick: () -> Unit) {
        val alpha = if (enabled) 1f else 0.35f
        Row(Modifier.fillMaxWidth().height(52.dp).clickable(enabled = enabled, onClick = onClick).padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
            PrismIcon(icon, C.muted.copy(alpha = C.muted.alpha * alpha), size = 20.dp)
            Spacer(Modifier.width(14.dp))
            Text(label, color = C.text.copy(alpha = alpha), fontSize = 15.sp, modifier = Modifier.weight(1f))
        }
    }

    @Composable
    private fun MenuToggle(icon: Icon, label: String, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
        val alpha = if (enabled) 1f else 0.35f
        Row(Modifier.fillMaxWidth().height(52.dp).clickable(enabled = enabled) { onChange(!checked) }.padding(start = 16.dp, end = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            PrismIcon(icon, C.muted.copy(alpha = C.muted.alpha * alpha), size = 20.dp)
            Spacer(Modifier.width(14.dp))
            Text(label, color = C.text.copy(alpha = alpha), fontSize = 15.sp, modifier = Modifier.weight(1f))
            Switch(checked = checked, onCheckedChange = { onChange(it) }, enabled = enabled,
                colors = SwitchDefaults.colors(checkedTrackColor = C.accent, checkedThumbColor = C.base, uncheckedTrackColor = C.hairline, uncheckedBorderColor = C.muted, uncheckedThumbColor = C.muted))
        }
    }

    @Composable
    private fun MenuDivider() = HorizontalDivider(color = C.hairline, modifier = Modifier.padding(start = 50.dp))

    override fun versionName(): String = try { packageManager.getPackageInfo(packageName, 0).versionName ?: "" } catch (e: Exception) { "" }

    companion object {
        const val UBLOCK = "https://addons.mozilla.org/firefox/downloads/latest/ublock-origin/latest.xpi"
        const val UBLOCK_ID = "uBlock0@raymondhill.net"
    }
}
