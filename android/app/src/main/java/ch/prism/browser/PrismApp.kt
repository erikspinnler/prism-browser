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
        bookmarks = Bookmarks(this)
    }

    companion object {
        @Volatile private var runtime: GeckoRuntime? = null

        fun runtime(context: Context): GeckoRuntime = runtime ?: synchronized(this) {
            runtime ?: GeckoRuntime.create(context.applicationContext, runtimeSettings()).also { runtime = it }
        }

        private fun blocking(strict: Boolean): ContentBlocking.Settings = ContentBlocking.Settings.Builder()
            .antiTracking(if (strict) ContentBlocking.AntiTracking.STRICT else ContentBlocking.AntiTracking.DEFAULT)
            .enhancedTrackingProtectionLevel(if (strict) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
            .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
            .safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)
            .queryParameterStrippingEnabled(true)
            .build()

        private fun runtimeSettings(): GeckoRuntimeSettings = GeckoRuntimeSettings.Builder()
            .contentBlocking(blocking(!settingsReady() || settings.strictTracking))
            .locales(locales())
            .allowInsecureConnections(GeckoRuntimeSettings.HTTPS_ONLY)
            .loginAutofillEnabled(false)
            .remoteDebuggingEnabled(false)
            .aboutConfigEnabled(false)
            .consoleOutput(false)
            .preferredColorScheme(GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM)
            .build()

        /** Sprache für Webseiten: folgt der Sprache von Prism */
        private fun locales(): Array<String> = if (german) arrayOf("de-CH", "de", "en-US", "en") else arrayOf("en-US", "en")

        /** Nach einer Änderung in den Einstellungen (Tracking-Schutz, Sprache), ohne Neustart */
        fun apply(context: Context) {
            val rt = runtime(context)
            val strict = settings.strictTracking
            rt.settings.contentBlocking
                .setAntiTracking(if (strict) ContentBlocking.AntiTracking.STRICT else ContentBlocking.AntiTracking.DEFAULT)
                .setEnhancedTrackingProtectionLevel(if (strict) ContentBlocking.EtpLevel.STRICT else ContentBlocking.EtpLevel.DEFAULT)
            rt.settings.setLocales(locales())
        }
    }
}
