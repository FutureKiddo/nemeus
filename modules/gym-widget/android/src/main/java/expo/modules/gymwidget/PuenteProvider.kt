package expo.modules.gymwidget

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.pm.PackageManager
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.os.Bundle
import android.os.ParcelFileDescriptor
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * El puente de la mudanza de paquete (el de antes → com.nocheconfy.nemeus).
 *
 * Lo llevan las dos apps (autoridad «<paquete>.puente»), pero solo contesta a una app firmada con la
 * MISMA clave: lo comprueba en cada llamada, así no depende del orden en que se instalaron.
 * - call("preparar"): hace una copia coherente de la base (VACUUM INTO) y devuelve un manifiesto
 *   (filas de cada tabla, fotos de progreso con su tamaño) para que la nueva compruebe lo recibido.
 * - openFile(".../copia") y openFile(".../foto/<nombre>"): solo lectura.
 * - call("mudado", <paquete nuevo>): la nueva ya tiene los datos. Esta app lo apunta y, al abrirse,
 *   enseña «Ya usas Nemeus» y deja de sincronizar (la sesión de Tu casa y la clave del PC viajan con
 *   la base: si las usaran las dos, Supabase rotaría el refresh token y podría cerrar la sesión).
 */
class PuenteProvider : ContentProvider() {
  companion object {
    const val META_PAQUETE_VIEJO = "com.nocheconfy.nemeus.paqueteViejo"
    const val AUTORIDAD_PUENTE_VIEJO = "com.nocheconfy.nemeus.puente-viejo"
    const val PAQUETE_NUEVO = "com.nocheconfy.nemeus"
    const val PREFS = "nemeus_puente"
    const val MUDADO_A = "mudadoA"
    const val MUDADO_EN = "mudadoEn"
    const val VERSION_PUENTE = 1

    /** Nombres de la base: la nueva usa nemeus.db; el paquete viejo, gymtracker.db (expo-sqlite: filesDir/SQLite). */
    const val BASE_NUEVA = "nemeus.db"
    const val BASE_VIEJA = "gymtracker.db"

    @Suppress("DEPRECATION")
    fun paqueteViejo(context: Context): String? = try {
      context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
        .metaData?.getString(META_PAQUETE_VIEJO)?.takeIf { it.isNotBlank() }
    } catch (_: Exception) {
      null
    }

    fun esPuente(context: Context) = paqueteViejo(context) == context.packageName

    fun carpetaBases(context: Context) = File(context.filesDir, "SQLite")

    fun carpetaFotos(context: Context) = File(context.filesDir, "progreso")

    /**
     * La base de ESTA app, decidida por su paquete (nunca «la primera que haya»): si el puente viejo
     * llegara a tener un nemeus.db vacío, no se mandaría ese en lugar de sus datos.
     */
    fun baseDe(context: Context): File? {
      val nombre = if (esPuente(context)) BASE_VIEJA else BASE_NUEVA
      return File(carpetaBases(context), nombre).takeIf { it.isFile && it.length() > 0 }
    }

    /** Un nombre de foto que no puede salirse de la carpeta. */
    fun nombreSeguro(nombre: String) = nombre.matches(Regex("^[A-Za-z0-9._-]{1,120}$")) && !nombre.startsWith(".")

    /** Filas de cada tabla de una base (abierta solo para leer). */
    fun contarTablas(base: File): JSONObject {
      val tablas = JSONObject()
      SQLiteDatabase.openDatabase(base.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS).use { db ->
        val nombres = mutableListOf<String>()
        db.rawQuery(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'android_metadata' ORDER BY name",
          null
        ).use { c -> while (c.moveToNext()) nombres.add(c.getString(0)) }
        for (n in nombres) {
          db.rawQuery("SELECT COUNT(*) FROM \"${n.replace("\"", "\"\"")}\"", null).use { c ->
            c.moveToFirst()
            tablas.put(n, c.getLong(0))
          }
        }
        tablas.put("__user_version", db.version.toLong())
      }
      return tablas
    }

    fun comprobacionRapida(base: File): String =
      SQLiteDatabase.openDatabase(base.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS).use { db ->
        db.rawQuery("PRAGMA quick_check", null).use { c -> if (c.moveToFirst()) c.getString(0) else "sin respuesta" }
      }

    fun fotosDe(carpeta: File): JSONArray {
      val lista = JSONArray()
      carpeta.listFiles()
        ?.filter { it.isFile && nombreSeguro(it.name) }
        ?.sortedBy { it.name }
        ?.forEach { lista.put(JSONObject().put("nombre", it.name).put("bytes", it.length())) }
      return lista
    }
  }

  override fun onCreate() = true

  private fun contexto(): Context = context ?: throw IllegalStateException("Sin contexto")

  /** Solo las apps con nuestra misma firma (Nemeus nueva o vieja). */
  private fun comprobarQuienPide(): String {
    val ctx = contexto()
    val quien = callingPackage ?: throw SecurityException("No se sabe quién pide")
    if (quien == ctx.packageName) return quien
    if (ctx.packageManager.checkSignatures(ctx.packageName, quien) != PackageManager.SIGNATURE_MATCH) {
      throw SecurityException("Solo una app con la misma firma")
    }
    return quien
  }

  private fun carpetaPuente(ctx: Context) = File(ctx.cacheDir, "puente").apply { mkdirs() }

  private fun copiaDe(ctx: Context) = File(carpetaPuente(ctx), "copia.db")

  /** Una copia coherente de la base aunque la app esté abierta: VACUUM INTO no toca la original. */
  private fun hacerCopia(ctx: Context): File {
    val base = baseDe(ctx) ?: throw IllegalStateException("Esta app no tiene datos todavía")
    val copia = copiaDe(ctx)
    for (f in listOf(copia, File(copia.path + "-journal"), File(copia.path + "-wal"), File(copia.path + "-shm"))) f.delete()
    try {
      SQLiteDatabase.openDatabase(base.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS).use {
        it.execSQL("VACUUM INTO ?", arrayOf(copia.path))
      }
    } catch (e: Exception) {
      // Algunas versiones de SQLite no dejan VACUUM INTO con la base abierta solo para leer: se abre
      // para escribir, manteniendo WAL (como la abre la app) y sin crear la tabla de idioma de Android.
      copia.delete()
      SQLiteDatabase.openDatabase(
        base.path,
        null,
        SQLiteDatabase.OPEN_READWRITE or SQLiteDatabase.NO_LOCALIZED_COLLATORS or SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING
      ).use { it.execSQL("VACUUM INTO ?", arrayOf(copia.path)) }
    }
    return copia
  }

  private fun versionDe(ctx: Context): String = try {
    ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: ""
  } catch (e: Exception) {
    ""
  }

  override fun call(method: String, arg: String?, extras: Bundle?): Bundle? {
    val quien = comprobarQuienPide()
    val ctx = contexto()
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    return when (method) {
      "estado" -> Bundle().apply {
        putInt("puente", VERSION_PUENTE)
        putString("paquete", ctx.packageName)
        putString("version", versionDe(ctx))
        putBoolean("tieneDatos", baseDe(ctx) != null)
        putString("mudadoA", prefs.getString(MUDADO_A, null))
      }
      "preparar" -> {
        val base = baseDe(ctx) ?: throw IllegalStateException("Esta app no tiene datos todavía")
        val copia = hacerCopia(ctx)
        val manifiesto = JSONObject()
          .put("puente", VERSION_PUENTE)
          .put("paquete", ctx.packageName)
          .put("version", versionDe(ctx))
          .put("creado", System.currentTimeMillis())
          .put("base", JSONObject().put("nombre", base.name).put("bytes", copia.length()).put("tablas", contarTablas(copia)))
          .put("fotos", fotosDe(carpetaFotos(ctx)))
        Bundle().apply { putString("manifiesto", manifiesto.toString()) }
      }
      "mudado" -> {
        prefs.edit().putString(MUDADO_A, arg ?: quien).putLong(MUDADO_EN, System.currentTimeMillis()).apply()
        copiaDe(ctx).delete()
        Bundle().apply { putBoolean("ok", true) }
      }
      else -> null
    }
  }

  override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor? {
    comprobarQuienPide()
    if (mode != "r") throw SecurityException("Solo lectura")
    val ctx = contexto()
    val partes = uri.pathSegments
    val archivo = when {
      partes.size == 1 && partes[0] == "copia" -> copiaDe(ctx)
      partes.size == 2 && partes[0] == "foto" && nombreSeguro(partes[1]) -> File(carpetaFotos(ctx), partes[1])
      else -> throw IllegalArgumentException("Ruta desconocida")
    }
    if (!archivo.isFile) throw java.io.FileNotFoundException(archivo.name)
    return ParcelFileDescriptor.open(archivo, ParcelFileDescriptor.MODE_READ_ONLY)
  }

  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null

  override fun getType(uri: Uri): String? = null

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0

  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0
}
