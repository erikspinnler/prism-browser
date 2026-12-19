package ch.prism.browser

import java.util.Locale

/** Deutsch, wenn das Handy auf Deutsch steht, sonst Englisch (wie Prism auf dem PC) */
val german: Boolean get() = Locale.getDefault().language == "de"

fun t(en: String, de: String) = if (german) de else en
