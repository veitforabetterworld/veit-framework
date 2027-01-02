package de.veit.brouter

import android.content.Context
import android.net.Uri
import android.system.Os
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.withContext
import java.io.File
import java.util.concurrent.Executors

/** Android-Seite von `src/native.ts`. Ein eigener Thread, damit eine lange Strecke keine anderen Module aufhält. */
class BrouterModule : Module() {
  private val queue = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VeitBrouter")

    AsyncFunction("route") Coroutine { profile: String, lngLats: DoubleArray, segments: Map<String, String>, memoryMb: Int ->
      withContext(queue) {
        try {
          RouterCore.route(profileFile(profile), segmentDirectory(segments), lngLats, memoryMb)
        } catch (_: OutOfMemoryError) {
          "ERR memory limit"
        }
      }
    }

    OnDestroy { queue.close() }
  }

  /** Android leert dieses Verzeichnis bei jedem Update der App, die Kopien veralten also nicht. */
  private val directory: File
    get() = File(context.codeCacheDir, "brouter").apply { mkdirs() }

  /** Die Engine liest Profile nur als Datei und sucht `lookups.dat` daneben. */
  private fun profileFile(name: String): File {
    unpack("lookups.dat")
    return unpack("$name.brf")
  }

  private fun unpack(name: String): File {
    val file = File(directory, name)
    if (file.exists()) return file
    val part = File(directory, "$name.part")
    context.assets.open(name).use { source -> part.outputStream().use { source.copyTo(it) } }
    part.renameTo(file)
    return file
  }

  /** Die Engine erwartet `E5_N45.rd5`, geladen heißen die Dateien nach ihrem Stand: Verknüpfungen statt Kopien. */
  private fun segmentDirectory(segments: Map<String, String>): File {
    val links = File(directory, "segments").apply { mkdirs() }
    links.listFiles()?.forEach { it.delete() }
    for ((name, uri) in segments) Os.symlink(Uri.parse(uri).path, File(links, name).path)
    return links
  }
}
