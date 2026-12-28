package ch.prism.browser

import android.app.Application
import android.content.Context
import org.mozilla.geckoview.ContentBlocking
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings

/**
 * Prism für Android. Eine GeckoRuntime (Firefox-Engine) für die ganze App, mit Prisms Schutz:
 * Tracking-Schutz (Streng oder Normal, je nach Datenschutz-Modus), nur HTTPS, Cookies nur von der besuchten
 * Seite (Dritt-Cookies isoliert), keine Passwort-Speicherung, kein Fern-Debugging. GeckoView sendet keine Telemetrie.
 */
class PrismApp : Application() {
    override fun onCreate() {
        super.onCreate()
        settings = Settings(this)
        Fonts.init(this)
        bookmarks = Bookmarks(this)
        Downloader.init(this)
    }

    companion object {
        @Volatile private var runtime: GeckoRuntime? = null

        fun runtime(context: Context): GeckoRuntime = runtime ?: synchronized(this) {
            runtime ?: GeckoRuntime.create(context.applicationContext, runtimeSettings()).also { runtime = it }
        }

        private fun blocking(): ContentBlocking.Settings {
            val strict = !settingsReady() || settings.strictTracking
            return ContentBlocking.Settings.Builder()
                .antiTracking(if (strict) ContentBlocking.AntiTracking.STRICT else ContentBlocking.AntiTracking.DEFAULT)
                .enhancedTrackingProtectionLevel(if (strict) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
                .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
                .safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)
                .queryParameterStrippingEnabled(!settingsReady() || settings.stripParams)
                .build()
        }

        private fun runtimeSettings(): GeckoRuntimeSettings = GeckoRuntimeSettings.Builder()
            .contentBlocking(blocking())
            .locales(locales())
            .loginAutofillEnabled(false)
            .remoteDebuggingEnabled(false)
            .aboutConfigEnabled(false)
            .consoleOutput(false)
            .extensionsProcessEnabled(true)
            .build()
            .also { applyTo(it) }

        /** Sprache für Webseiten: folgt Prism oder ist eigens gewählt (Sprache & Übersetzung) */
        private fun locales(): Array<String> = when (if (settingsReady()) settings.webLanguage else "app") {
            "en" -> arrayOf("en-US", "en")
            "de" -> arrayOf("de-CH", "de", "en")
            "fr" -> arrayOf("fr-CH", "fr", "en")
            "it" -> arrayOf("it-CH", "it", "en")
            else -> if (german) arrayOf("de-CH", "de", "en-US", "en") else arrayOf("en-US", "en")
        }

        /** Alle Einstellungen, die die Engine betreffen, auf die laufende Runtime übertragen */
        private fun applyTo(rs: GeckoRuntimeSettings) {
            if (!settingsReady()) return
            val s = settings
            rs.setAllowInsecureConnections(if (s.httpsOnly) GeckoRuntimeSettings.HTTPS_ONLY else GeckoRuntimeSettings.ALLOW_ALL)
            rs.setGlobalPrivacyControl(s.gpc)
            rs.setFingerprintingProtection(s.fingerprinting)
            rs.setJavaScriptEnabled(s.javascript)
            rs.setWebFontsEnabled(s.webFonts)
            // Zuerst die Automatik: solange sie an ist, wirft setFontSizeFactor eine Exception (Absturz beim Umschalten)
            rs.setAutomaticFontSizeAdjustment(s.autoFontSize)
            if (!s.autoFontSize) rs.setFontSizeFactor(s.fontSize.coerceIn(50, 300) / 100f)
            rs.setForceUserScalableEnabled(s.forceZoom)
            rs.setDoubleTapZoomingEnabled(s.doubleTapZoom)
            rs.setInputAutoZoomEnabled(s.inputAutoZoom)
            rs.setPreferredColorScheme(when (s.siteTheme) {
                "dark" -> GeckoRuntimeSettings.COLOR_SCHEME_DARK
                "light" -> GeckoRuntimeSettings.COLOR_SCHEME_LIGHT
                else -> GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM
            })
            val doh = s.dohUri
            if (doh != null) {
                rs.setTrustedRecursiveResolverUri(doh)
                rs.setTrustedRecursiveResolverMode(if (s.dohStrict) GeckoRuntimeSettings.TRR_MODE_ONLY else GeckoRuntimeSettings.TRR_MODE_FIRST)
            } else {
                rs.setTrustedRecursiveResolverMode(GeckoRuntimeSettings.TRR_MODE_OFF)
            }
        }

        private const val COOKIES_ID = "cookies@prism.ch"
        private const val COOKIES_URL = "resource://android/assets/extensions/cookies/"

        /** Eingebaute Erweiterung, die Cookie-Banner ausblendet: einmal installieren, dann nach Einstellung an/aus */
        fun cookieBanners(context: Context) {
            val ctl = runtime(context).webExtensionController
            ctl.ensureBuiltIn(COOKIES_URL, COOKIES_ID).accept({ ext ->
                if (ext == null) return@accept
                val on = settings.cookieBanners
                if (ext.metaData.enabled != on) {
                    if (on) ctl.enable(ext, org.mozilla.geckoview.WebExtensionController.EnableSource.APP)
                    else ctl.disable(ext, org.mozilla.geckoview.WebExtensionController.EnableSource.APP)
                }
            }, { e -> android.util.Log.w("Prism", "cookie rules: $e") })
        }

        /** Nach einer Änderung in den Einstellungen: gilt sofort, ohne Neustart */
        fun apply(context: Context) {
            val rt = runtime(context)
            val s = settings
            val strict = s.strictTracking
            rt.settings.contentBlocking
                .setAntiTracking(if (strict) ContentBlocking.AntiTracking.STRICT else ContentBlocking.AntiTracking.DEFAULT)
                .setEnhancedTrackingProtectionLevel(if (strict) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
                .setQueryParameterStrippingEnabled(s.stripParams)
            rt.settings.setLocales(locales())
            applyTo(rt.settings)
            cookieBanners(context)
        }
    }
}
