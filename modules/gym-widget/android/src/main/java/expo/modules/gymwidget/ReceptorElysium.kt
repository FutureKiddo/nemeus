package expo.modules.gymwidget

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Elysium pide los datos («PEDIR»: al poner un widget, al encender el móvil y a las 00:05) o manda
 * una orden («ORDEN»). Solo se hace caso a Elysium: lo dice el creador del PendingIntent «quien»,
 * que Android pone y nadie puede falsear. Contrato de widgets, apartado 2.
 */
class ReceptorElysium : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    val quien: PendingIntent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra("quien", PendingIntent::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra("quien")
    }
    if (quien?.creatorPackage != ELYSIUM) return
    when (intent.action) {
      PEDIR -> DatosElysium.enviarGuardado(ctx)
      // Nemeus no tiene órdenes todavía; las desconocidas se ignoran.
      ORDEN -> Unit
    }
  }

  companion object {
    private const val ELYSIUM = "com.nocheconfy.elysium"
    private const val PEDIR = "com.nocheconfy.elysium.PEDIR"
    private const val ORDEN = "com.nocheconfy.elysium.ORDEN"
  }
}
