package expo.modules.gymwidget

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.io.File

/**
 * La parte de la app de la mudanza de paquete (el otro lado es PuenteProvider.kt):
 * - info(): qué app es esta (la nueva o el puente viejo), su versión y si la vieja ya se ha mudado;
 * - viejo(): si la app vieja está instalada y lleva el puente;
 * - recibir(): copia la base y las fotos de la vieja a archivos temporales y las cuenta;
 * - confirmar() / descartar(): la parte JS compara lo recibido con el manifiesto (src/utils/puenteCore.ts)
 *   y solo entonces se ponen en su sitio. Todo esto pasa ANTES de que la app abra su base.
 */
class PuenteModule : Module() {
  private companion object {
    const val SALTADO = "saltado"
  }

  private val contexto: Context
    get() = appContext.reactContext ?: throw IllegalStateException("Sin contexto")

  private fun baseNueva(ctx: Context) = File(PuenteProvider.carpetaBases(ctx), PuenteProvider.BASE_NUEVA)
  private fun baseRecibida(ctx: Context) = File(PuenteProvider.carpetaBases(ctx), PuenteProvider.BASE_NUEVA + ".puente")
  private fun fotosRecibidas(ctx: Context) = File(ctx.filesDir, "progreso.puente")

  @Suppress("DEPRECATION")
  private fun paqueteViejo(ctx: Context): String? {
    val proveedor = ctx.packageManager.resolveContentProvider(PuenteProvider.AUTORIDAD_PUENTE_VIEJO, 0)
    if (proveedor != null) return proveedor.packageName
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("gymtrackerapp://nemeus"))
    return ctx.packageManager.queryIntentActivities(intent, PackageManager.MATCH_DEFAULT_ONLY)
      .firstOrNull { it.activityInfo?.packageName != ctx.packageName }
      ?.activityInfo?.packageName
  }

  private fun versionDe(ctx: Context, paquete: String): String? = try {
    ctx.packageManager.getPackageInfo(paquete, 0).versionName ?: ""
  } catch (e: PackageManager.NameNotFoundException) {
    null
  }

  /** Workouts guardados en una base (0 si no hay tabla o no se puede abrir). */
  private fun entrenosEn(base: File): Long = try {
    if (!base.isFile || base.length() == 0L) 0L
    else PuenteProvider.contarTablas(base).optLong("workouts", 0L)
  } catch (e: Exception) {
    0L
  }

  private fun copiar(ctx: Context, uri: Uri, destino: File) {
    destino.parentFile?.mkdirs()
    val entrada = ctx.contentResolver.openInputStream(uri) ?: throw IllegalStateException("La app vieja no ha mandado ${uri.lastPathSegment}")
    entrada.use { i -> destino.outputStream().use { o -> i.copyTo(o) } }
  }

  override fun definition() = ModuleDefinition {
    Name("NemeusPuente")

    Function("info") {
      val ctx = contexto
      val prefs = ctx.getSharedPreferences(PuenteProvider.PREFS, Context.MODE_PRIVATE)
      mapOf(
        "paquete" to ctx.packageName,
        "version" to (versionDe(ctx, ctx.packageName) ?: ""),
        "esPuente" to PuenteProvider.esPuente(ctx),
        "mudadoA" to prefs.getString(PuenteProvider.MUDADO_A, null),
        "mudadoEn" to prefs.getLong(PuenteProvider.MUDADO_EN, 0L).toDouble(),
        "hayBase" to (PuenteProvider.baseDe(ctx) != null),
        "saltado" to prefs.getBoolean(SALTADO, false)
      )
    }

    /**
     * Entrenos en la base nueva (nemeus.db). Abre la base: llamarlo solo antes de que la abra la app
     * (la puerta de la mudanza), nunca con la app ya en marcha.
     */
    Function("entrenos") { entrenosEn(baseNueva(contexto)).toDouble() }

    /** Si una app está instalada (la nueva, vista desde el puente). */
    Function("instalada") { paquete: String -> versionDe(contexto, paquete) != null }

    /** En el puente: la nueva ya no está (la desinstaló), así que esta vuelve a funcionar. */
    Function("deshacerMudado") {
      contexto.getSharedPreferences(PuenteProvider.PREFS, Context.MODE_PRIVATE).edit()
        .remove(PuenteProvider.MUDADO_A).remove(PuenteProvider.MUDADO_EN).apply()
      true
    }

    /** En la nueva: «Empezar de cero». No se vuelve a ofrecer traer los datos. */
    Function("marcarSaltado") {
      contexto.getSharedPreferences(PuenteProvider.PREFS, Context.MODE_PRIVATE).edit().putBoolean(SALTADO, true).apply()
      true
    }

    /** Encuentra la app anterior sin llevar su identificador dentro de Nemeus 2.0. */
    Function("viejo") {
      val ctx = contexto
      val proveedor = ctx.packageManager.resolveContentProvider(PuenteProvider.AUTORIDAD_PUENTE_VIEJO, 0)
      val paquete = proveedor?.packageName ?: paqueteViejo(ctx)
      val version = paquete?.let { versionDe(ctx, it) }
      mapOf("instalada" to (version != null), "version" to version, "puente" to (proveedor != null && proveedor.packageName == paquete))
    }

    /**
     * Pide a la vieja una copia y la trae a archivos temporales. Devuelve el manifiesto de la vieja y lo
     * que se ha recibido de verdad (filas de la copia, su quick_check y las fotos con su tamaño).
     */
    AsyncFunction("recibir") {
      val ctx = contexto
      if (entrenosEn(baseNueva(ctx)) > 0L) throw IllegalStateException("Nemeus ya tiene entrenos: no se traen encima.")
      val base = Uri.parse("content://" + PuenteProvider.AUTORIDAD_PUENTE_VIEJO)
      val respuesta = ctx.contentResolver.call(base, "preparar", null, null)
        ?: throw IllegalStateException("La app vieja no contesta. Ábrela una vez y vuelve a probar.")
      val manifiesto = JSONObject(respuesta.getString("manifiesto") ?: "{}")

      val recibida = baseRecibida(ctx)
      recibida.delete()
      copiar(ctx, base.buildUpon().appendPath("copia").build(), recibida)

      val carpeta = fotosRecibidas(ctx)
      carpeta.deleteRecursively()
      carpeta.mkdirs()
      val fotos = manifiesto.optJSONArray("fotos")
      if (fotos != null) {
        for (i in 0 until fotos.length()) {
          val nombre = fotos.getJSONObject(i).getString("nombre")
          if (!PuenteProvider.nombreSeguro(nombre)) continue
          copiar(ctx, base.buildUpon().appendPath("foto").appendPath(nombre).build(), File(carpeta, nombre))
        }
      }

      val recibido = JSONObject()
        .put("bytes", recibida.length())
        .put("comprobacion", PuenteProvider.comprobacionRapida(recibida))
        .put("tablas", PuenteProvider.contarTablas(recibida))
        .put("fotos", PuenteProvider.fotosDe(carpeta))
      mapOf("manifiesto" to manifiesto.toString(), "recibido" to recibido.toString())
    }

    /** Pone lo recibido en su sitio (base nemeus.db y fotos en progreso/). Solo tras comprobarlo en JS. */
    AsyncFunction("confirmar") {
      val ctx = contexto
      val recibida = baseRecibida(ctx)
      if (!recibida.isFile) throw IllegalStateException("No hay nada recibido.")
      val destino = baseNueva(ctx)
      if (entrenosEn(destino) > 0L) throw IllegalStateException("Nemeus ya tiene entrenos: no se traen encima.")
      for (f in listOf(destino, File(destino.path + "-wal"), File(destino.path + "-shm"), File(destino.path + "-journal"))) f.delete()
      if (!recibida.renameTo(destino)) {
        recibida.copyTo(destino, overwrite = true)
        recibida.delete()
      }
      val fotos = PuenteProvider.carpetaFotos(ctx).apply { mkdirs() }
      var nFotos = 0
      fotosRecibidas(ctx).listFiles()?.forEach { f ->
        val destinoFoto = File(fotos, f.name)
        if (destinoFoto.exists() && destinoFoto.length() == f.length()) {
          f.delete()
        } else if (!f.renameTo(destinoFoto)) {
          f.copyTo(destinoFoto, overwrite = true)
          f.delete()
        }
        nFotos++
      }
      fotosRecibidas(ctx).deleteRecursively()
      mapOf("fotos" to nFotos)
    }

    AsyncFunction("descartar") {
      val ctx = contexto
      baseRecibida(ctx).delete()
      fotosRecibidas(ctx).deleteRecursively()
      true
    }

    /** Avisa a la vieja de que ya está todo aquí (deja de sincronizar y enseña «Ya usas Nemeus»). */
    AsyncFunction("avisarMudado") {
      val ctx = contexto
      val base = Uri.parse("content://" + PuenteProvider.AUTORIDAD_PUENTE_VIEJO)
      ctx.contentResolver.call(base, "mudado", ctx.packageName, null)?.getBoolean("ok") ?: false
    }

    /** Abre la otra app (la nueva desde el puente viejo). */
    Function("abrirApp") { paquete: String ->
      val ctx = contexto
      val intent = ctx.packageManager.getLaunchIntentForPackage(paquete) ?: return@Function false
      ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    /** La ficha de una app en Ajustes del sistema (con su botón Desinstalar). No pide permisos. */
    Function("abrirFicha") { paquete: String ->
      val ctx = contexto
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$paquete"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(intent)
      true
    }

    /** Abre los ajustes de la app anterior si está instalada. */
    Function("abrirFichaVieja") {
      val ctx = contexto
      val paquete = paqueteViejo(ctx) ?: return@Function false
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$paquete"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(intent)
      true
    }

    /** La versión de Android del móvil (33+ = hay que pedir el permiso de avisos). */
    Function("versionAndroid") { Build.VERSION.SDK_INT }
  }
}
