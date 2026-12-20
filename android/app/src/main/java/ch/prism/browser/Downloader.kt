package ch.prism.browser

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.MediaStore
import android.widget.Toast
import androidx.annotation.RequiresApi
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONArray
import org.json.JSONObject
import org.mozilla.geckoview.GeckoSession
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

/**
 * Prisms eigener Download (ab Android 10).
 *
 * Früher hat Prism die Adresse an Androids DownloadManager weitergegeben: Der lud alles ein zweites Mal,
 * über eine einzige, oft gedrosselte Verbindung (117 MB: Chrome 10 s, Prism nach 10 s erst 5 %).
 * Jetzt lädt Prism selbst:
 *  - Grosse Dateien (ab 8 MB), deren Server Teilstücke liefert, mit 4 Verbindungen gleichzeitig wie Chrome.
 *  - Sonst über die Verbindung, die GeckoView schon geöffnet hat (mit Cookies, also auch nach einem Login).
 * Die Datei entsteht direkt im Ordner „Download“ (MediaStore), ein Foreground-Service hält den Download
 * am Leben, wenn die App im Hintergrund ist, und zeigt den Fortschritt in der Benachrichtigung.
 */
object Downloader {
    const val RUNNING = 0
    const val DONE = 1
    const val FAILED = 2

    class Item(val id: Long, name: String, val mime: String, uri: String, total: Long, status: Int, val time: Long) {
        var name by mutableStateOf(name)
        var uri by mutableStateOf(uri)
        var total by mutableLongStateOf(total)
        var done by mutableLongStateOf(0L)
        var speed by mutableLongStateOf(0L) // Bytes pro Sekunde
        var status by mutableStateOf(status)
        // Vom Download-Thread geschrieben, vom Haupt-Thread in die Anzeige übernommen
        internal val loaded = AtomicLong(0)
        internal val cancelled = AtomicBoolean(false)
        internal var lastLoaded = 0L
    }

    val items = mutableStateListOf<Item>()
    private lateinit var app: Context
    private val main = Handler(Looper.getMainLooper())
    private val pool = Executors.newCachedThreadPool()
    private val file get() = File(app.filesDir, "downloads.json")

    private const val PARTS = 4
    private const val PARALLEL_MIN = 8L * 1024 * 1024
    private const val BUFFER = 256 * 1024
    private const val CHANNEL = "downloads"

    val supported get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q

    fun init(context: Context) {
        app = context.applicationContext
        load()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = app.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, t("Downloads", "Downloads"), NotificationManager.IMPORTANCE_LOW))
        }
    }

    val active get() = items.any { it.status == RUNNING }

    /* ---------- Starten ---------- */

    /** Lädt [url] nach „Download/[name]“. [body] = schon offene Verbindung von GeckoView (oder null) */
    @RequiresApi(Build.VERSION_CODES.Q)
    fun start(url: String, name: String, mime: String?, length: Long, acceptsRanges: Boolean, body: InputStream?) {
        val type = mime?.substringBefore(';')?.trim()?.ifBlank { null } ?: "application/octet-stream"
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, type)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val target = try { app.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) } catch (e: Exception) { null }
        if (target == null) {
            body?.close()
            Toast.makeText(app, t("Download failed", "Download fehlgeschlagen"), Toast.LENGTH_SHORT).show()
            return
        }
        // Android hängt bei gleichem Namen „(1)“ an: den echten Namen übernehmen
        val realName = try {
            app.contentResolver.query(target, arrayOf(MediaStore.Downloads.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        } catch (e: Exception) { null } ?: name
        val item = Item(System.currentTimeMillis(), realName, type, target.toString(), length.coerceAtLeast(0), RUNNING, System.currentTimeMillis())
        items.add(0, item)
        save()
        DownloadService.ensure(app)
        Toast.makeText(app, t("Downloading $realName", "Lade $realName herunter"), Toast.LENGTH_SHORT).show()
        pool.execute { run(item, url, length, acceptsRanges, body, target) }
    }

    private fun run(item: Item, url: String, length: Long, acceptsRanges: Boolean, body: InputStream?, target: Uri) {
        var ok = false
        try {
            app.contentResolver.openFileDescriptor(target, "rw")!!.use { pfd ->
                FileOutputStream(pfd.fileDescriptor).channel.use { ch ->
                    val parallel = length >= PARALLEL_MIN && acceptsRanges && rangesWork(url, length)
                    if (parallel) {
                        body?.close() // die Gecko-Verbindung wird nicht gebraucht
                        parallelDownload(item, url, length, ch)
                    } else {
                        streamDownload(item, body ?: open(url, null).inputStream, ch)
                    }
                }
            }
            ok = !item.cancelled.get()
        } catch (e: Exception) {
            ok = false
        } finally {
            try { body?.close() } catch (e: Exception) { }
        }
        main.post { finish(item, ok, target) }
    }

    /** Liefert der Server Teilstücke auch ohne Cookies (z. B. GitHub, CDNs)? */
    private fun rangesWork(url: String, length: Long): Boolean = try {
        val c = open(url, "bytes=0-0")
        val okRange = c.responseCode == 206 && (c.getHeaderField("Content-Range")?.substringAfter('/')?.trim()?.toLongOrNull() == length)
        c.disconnect()
        okRange
    } catch (e: Exception) { false }

    private fun open(url: String, range: String?): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.instanceFollowRedirects = true
        c.connectTimeout = 15_000
        c.readTimeout = 30_000
        c.setRequestProperty("User-Agent", GeckoSession.getDefaultUserAgent())
        c.setRequestProperty("Accept-Encoding", "identity")
        if (range != null) c.setRequestProperty("Range", range)
        return c
    }

    private fun streamDownload(item: Item, input: InputStream, ch: FileChannel) {
        val buf = ByteArray(BUFFER)
        var pos = 0L
        input.use {
            while (!item.cancelled.get()) {
                val n = it.read(buf)
                if (n < 0) break
                if (n == 0) continue
                val bb = ByteBuffer.wrap(buf, 0, n)
                while (bb.hasRemaining()) pos += ch.write(bb, pos)
                item.loaded.addAndGet(n.toLong())
            }
        }
    }

    private fun parallelDownload(item: Item, url: String, length: Long, ch: FileChannel) {
        val size = (length + PARTS - 1) / PARTS
        val errors = AtomicLong(0)
        val jobs = (0 until PARTS).map { i ->
            val from = i * size
            val to = minOf(length, from + size) - 1
            pool.submit(Runnable {
                var pos = from
                var tries = 0
                while (pos <= to && !item.cancelled.get()) {
                    try {
                        val c = open(url, "bytes=$pos-$to")
                        if (c.responseCode != 206) { c.disconnect(); error("no range") }
                        c.inputStream.use { input ->
                            val buf = ByteArray(BUFFER)
                            while (pos <= to && !item.cancelled.get()) {
                                val n = input.read(buf)
                                if (n < 0) break
                                val take = minOf(n.toLong(), to - pos + 1).toInt()
                                val bb = ByteBuffer.wrap(buf, 0, take)
                                while (bb.hasRemaining()) pos += ch.write(bb, pos)
                                item.loaded.addAndGet(take.toLong())
                            }
                        }
                        c.disconnect()
                        if (pos <= to) error("short") // Verbindung zu früh zu: dort weitermachen
                    } catch (e: Exception) {
                        if (item.cancelled.get()) break
                        if (++tries > 2) { errors.incrementAndGet(); break }
                        Thread.sleep(500L * tries)
                    }
                }
            })
        }
        jobs.forEach { it.get() }
        if (errors.get() > 0) error("part failed")
    }

    private fun finish(item: Item, ok: Boolean, target: Uri) {
        item.done = item.loaded.get()
        if (ok) {
            try {
                app.contentResolver.update(target, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
            } catch (e: Exception) { }
            item.status = DONE
            if (item.total <= 0) item.total = item.done
            DownloadService.notifyDone(app, item)
            Toast.makeText(app, t("Downloaded ${item.name}", "${item.name} heruntergeladen"), Toast.LENGTH_SHORT).show()
        } else {
            try { app.contentResolver.delete(target, null, null) } catch (e: Exception) { }
            if (item.cancelled.get()) items.remove(item) else {
                item.status = FAILED
                Toast.makeText(app, t("Download failed: ${item.name}", "Download fehlgeschlagen: ${item.name}"), Toast.LENGTH_SHORT).show()
            }
        }
        save()
    }

    /** Vom Service alle 0.5 s: Fortschritt und Tempo in die Anzeige übernehmen */
    internal fun tick(seconds: Double) {
        for (it in items) if (it.status == RUNNING) {
            val now = it.loaded.get()
            it.speed = ((now - it.lastLoaded) / seconds).toLong()
            it.lastLoaded = now
            it.done = now
        }
    }

    /* ---------- Abbrechen, Löschen, Öffnen ---------- */

    fun cancel(item: Item) { item.cancelled.set(true) }

    fun delete(item: Item) {
        if (item.status == RUNNING) { cancel(item); return }
        if (item.status == DONE) try { app.contentResolver.delete(Uri.parse(item.uri), null, null) } catch (e: Exception) { }
        items.remove(item)
        save()
    }

    fun openIntent(item: Item): Intent = Intent(Intent.ACTION_VIEW)
        .setDataAndType(Uri.parse(item.uri), item.mime)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)

    /* ---------- Liste speichern ---------- */

    private fun save() {
        val arr = JSONArray()
        items.filter { it.status != RUNNING }.take(200).forEach {
            arr.put(JSONObject().put("id", it.id).put("name", it.name).put("mime", it.mime).put("uri", it.uri)
                .put("total", it.total).put("status", it.status).put("time", it.time))
        }
        try { file.writeText(arr.toString()) } catch (e: Exception) { }
    }

    private fun load() {
        val arr = try { JSONArray(file.readText()) } catch (e: Exception) { return }
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val it = Item(o.getLong("id"), o.getString("name"), o.optString("mime", "*/*"), o.getString("uri"),
                o.optLong("total"), o.optInt("status", FAILED), o.optLong("time"))
            it.done = it.total
            items.add(it)
        }
    }
}

/** Hält laufende Downloads am Leben und zeigt den Fortschritt in der Benachrichtigung */
class DownloadService : Service() {
    private val main = Handler(Looper.getMainLooper())
    private var last = 0L

    private val ticker = object : Runnable {
        override fun run() {
            val now = System.currentTimeMillis()
            Downloader.tick(((now - last).coerceAtLeast(1)) / 1000.0)
            last = now
            if (!Downloader.active) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return }
            getSystemService(NotificationManager::class.java).notify(ID, progress())
            main.postDelayed(this, 500)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = progress()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        else startForeground(ID, n)
        main.removeCallbacks(ticker)
        last = System.currentTimeMillis()
        main.postDelayed(ticker, 500)
        return START_NOT_STICKY
    }

    override fun onDestroy() { main.removeCallbacks(ticker); super.onDestroy() }

    private fun progress(): Notification {
        val running = Downloader.items.filter { it.status == Downloader.RUNNING }
        val total = running.sumOf { it.total }
        val done = running.sumOf { it.loaded.get() }
        val title = when (running.size) {
            0 -> t("Downloads", "Downloads")
            1 -> running[0].name
            else -> t("${running.size} downloads", "${running.size} Downloads")
        }
        val speed = running.sumOf { it.speed }
        val text = buildString {
            if (total > 0) append("${(done * 100 / total)} % · ")
            append(String.format(java.util.Locale.getDefault(), "%.1f MB/s", speed / 1048576.0))
        }
        return builder(this).setContentTitle(title).setContentText(text).setOngoing(true).setOnlyAlertOnce(true)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setProgress(100, if (total > 0) (done * 100 / total).toInt() else 0, total <= 0)
            .setContentIntent(launch(this))
            .build()
    }

    companion object {
        private const val ID = 4100

        fun ensure(context: Context) {
            val i = Intent(context, DownloadService::class.java)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(i) else context.startService(i)
            } catch (e: Exception) { /* ohne Service läuft der Download trotzdem, solange die App offen ist */ }
        }

        @Suppress("DEPRECATION")
        private fun builder(c: Context) =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(c, "downloads") else Notification.Builder(c)

        private fun launch(c: Context) = PendingIntent.getActivity(c, 0,
            Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)

        /** „Fertig, tippen zum Öffnen“ */
        fun notifyDone(c: Context, item: Downloader.Item) {
            try {
                val open = PendingIntent.getActivity(c, item.id.toInt(), Downloader.openIntent(item), PendingIntent.FLAG_IMMUTABLE)
                val n = builder(c).setContentTitle(item.name).setContentText(t("Download complete · tap to open", "Download fertig · tippen zum Öffnen"))
                    .setSmallIcon(android.R.drawable.stat_sys_download_done).setAutoCancel(true).setContentIntent(open).build()
                c.getSystemService(NotificationManager::class.java).notify(item.id.toInt(), n)
            } catch (e: Exception) { }
        }
    }
}
