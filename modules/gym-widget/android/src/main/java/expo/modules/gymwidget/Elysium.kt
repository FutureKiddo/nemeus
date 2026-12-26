package expo.modules.gymwidget

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import org.json.JSONObject

// Copiado tal cual del contrato de widgets de Elysium Móvil (su docs/widgets-contrato.md, apartado 1): Elysium dibuja los widgets de la familia y cada app solo le manda sus datos.
object Elysium {
    private const val PAQUETE = "com.nocheconfy.elysium"

    /** Le manda a Elysium lo último para sus widgets. Si Elysium no está, no pasa nada. */
    fun enviar(ctx: Context, datos: JSONObject, imagen: ByteArray? = null) {
        // Elysium mira quién manda por el creador de este PendingIntent (no se puede falsear).
        val quien = PendingIntent.getBroadcast(
            ctx, 0, Intent("com.nocheconfy.elysium.QUIEN").setPackage(ctx.packageName),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val i = Intent("com.nocheconfy.elysium.DATOS")
            .setPackage(PAQUETE)
            .addFlags(Intent.FLAG_INCLUDE_STOPPED_PACKAGES)
            .putExtra("version", 1)
            .putExtra("quien", quien)
            .putExtra("datos", datos.toString())   // como mucho 100 KB
        if (imagen != null) i.putExtra("imagen", imagen) // solo Apolus: JPEG, 320 px, como mucho 150 KB
        ctx.sendBroadcast(i)
    }
}

/**
 * Lo que Nemeus le manda a Elysium: el mismo JSON que guarda para su widget «Hoy toca»
 * (gym_widget / data). Solo la Nemeus nueva: el puente 1.7.2 (paquete viejo) no es de la familia
 * para Elysium y además deja de usarse tras la mudanza.
 */
internal object DatosElysium {
    fun enviar(ctx: Context, json: String) {
        if (ctx.packageName != PuenteProvider.PAQUETE_NUEVO) return
        try {
            Elysium.enviar(ctx, JSONObject(json))
        } catch (e: Exception) {
            // Un JSON raro o Android negándose: el widget propio sigue y Elysium lo pedirá otra vez.
        }
    }

    /** Vuelve a mandar lo último guardado (cuando Elysium lo pide). Sin nada guardado no manda nada. */
    fun enviarGuardado(ctx: Context) {
        val json = ctx.getSharedPreferences(GymWidgetProvider.PREFS, Context.MODE_PRIVATE)
            .getString(GymWidgetProvider.KEY, null) ?: return
        enviar(ctx, json)
    }
}
