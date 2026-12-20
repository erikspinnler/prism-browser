package ch.prism.browser

import java.util.Locale

/** Sprache der App: in den Einstellungen wählbar (System / Englisch / Deutsch), Standard wie das Handy */
val german: Boolean get() = when (if (settingsReady()) settings.language else "system") {
    "de" -> true
    "en" -> false
    else -> Locale.getDefault().language == "de"
}

fun t(en: String, de: String) = if (german) de else en
