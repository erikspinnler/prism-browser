package ch.prism.browser

import android.app.Application
import android.content.Context
import org.mozilla.geckoview.ContentBlocking
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings

/**
 * Prism für Android. Eine GeckoRuntime (Firefox-Engine) für die ganze App, mit Prisms Schutz:
 * strenger Tracking-Schutz, nur HTTPS, Cookies nur von der besuchten Seite (Dritt-Cookies isoliert),
 * keine Passwort-Speicherung, kein Fern-Debugging. GeckoView sendet keine Telemetrie.
 */
class PrismApp : Application() {
    companion object {
        @Volatile private var runtime: GeckoRuntime? = null

        fun runtime(context: Context): GeckoRuntime = runtime ?: synchronized(this) {
            runtime ?: GeckoRuntime.create(context.applicationContext, settings()).also { runtime = it }
        }

        private fun settings(): GeckoRuntimeSettings {
            val blocking = ContentBlocking.Settings.Builder()
                .antiTracking(ContentBlocking.AntiTracking.STRICT)
                .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_FIRST_PARTY_AND_ISOLATE_OTHERS)
                .safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)
                .queryParameterStrippingEnabled(true)
                .build()
            return GeckoRuntimeSettings.Builder()
                .contentBlocking(blocking)
                .allowInsecureConnections(GeckoRuntimeSettings.HTTPS_ONLY)
                .loginAutofillEnabled(false)
                .remoteDebuggingEnabled(false)
                .aboutConfigEnabled(false)
                .consoleOutput(false)
                .preferredColorScheme(GeckoRuntimeSettings.COLOR_SCHEME_SYSTEM)
                .build()
        }
    }
}
