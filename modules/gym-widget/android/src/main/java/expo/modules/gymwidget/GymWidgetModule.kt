package expo.modules.gymwidget

import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Small native helpers the app needs on Android:
 * - the home-screen widget (store the JSON snapshot, redraw, ask the launcher to place it);
 * - the same snapshot to Elysium, which draws the family's widgets (Elysium.kt), and the screen a
 *   tap on an Elysium widget asks for («elysium.pantalla»: entreno, inicio);
 * - "No molestar" while training (needs the user to grant Do Not Disturb access once).
 */
class GymWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GymWidget")

    Events(EVENTO_PANTALLA)

    Function("update") { json: String ->
      val context = appContext.reactContext
      if (context != null) {
        context.getSharedPreferences(GymWidgetProvider.PREFS, Context.MODE_PRIVATE)
          .edit()
          .putString(GymWidgetProvider.KEY, json)
          .apply()
        GymWidgetProvider.refreshAll(context)
        DatosElysium.enviar(context, json)
      }
      context != null
    }

    /**
     * The screen an Elysium widget asked for when it opened the app (null if none). Read once: it is
     * taken off the intent so a reload doesn't open it again.
     */
    Function("pantallaPedida") {
      tomarPantalla(appContext.currentActivity?.intent)
    }

    // Elysium opens the app with CLEAR_TOP | SINGLE_TOP: if it was already open, the extras come here.
    OnNewIntent { intent ->
      tomarPantalla(intent)?.let { sendEvent(EVENTO_PANTALLA, mapOf("pantalla" to it)) }
    }

    /** How many copies of the widget are on the home screen right now. */
    Function("placedCount") {
      val context = appContext.reactContext ?: return@Function 0
      val manager = AppWidgetManager.getInstance(context)
      manager.getAppWidgetIds(ComponentName(context, GymWidgetProvider::class.java)).size
    }

    /** Asks the launcher to add the widget (the user confirms in a system dialog). */
    Function("requestPin") {
      val context = appContext.reactContext ?: return@Function false
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return@Function false
      val manager = AppWidgetManager.getInstance(context)
      if (!manager.isRequestPinAppWidgetSupported) return@Function false
      manager.requestPinAppWidget(ComponentName(context, GymWidgetProvider::class.java), null, null)
    }

    Function("hasDndAccess") {
      val context = appContext.reactContext ?: return@Function false
      notificationManager(context).isNotificationPolicyAccessGranted
    }

    /** Opens the system screen where the user allows the app to change Do Not Disturb. */
    Function("openDndAccessSettings") {
      val context = appContext.reactContext ?: return@Function false
      val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    }

    /** True while Do Not Disturb is on in any mode. */
    Function("isDndOn") {
      val context = appContext.reactContext ?: return@Function false
      notificationManager(context).currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
    }

    /**
     * Turns Do Not Disturb on ("priority": the user's own exceptions and alarms, like the end of a
     * rest, still come through) or back off. Returns false without access.
     */
    Function("setDnd") { on: Boolean ->
      val context = appContext.reactContext ?: return@Function false
      val nm = notificationManager(context)
      if (!nm.isNotificationPolicyAccessGranted) return@Function false
      nm.setInterruptionFilter(
        if (on) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL
      )
      true
    }
  }

  private fun notificationManager(context: Context) =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun tomarPantalla(intent: Intent?): String? {
    val pantalla = intent?.getStringExtra(EXTRA_PANTALLA) ?: return null
    intent.removeExtra(EXTRA_PANTALLA)
    intent.removeExtra(EXTRA_ID)
    return pantalla
  }

  companion object {
    private const val EVENTO_PANTALLA = "onPantallaElysium"
    private const val EXTRA_PANTALLA = "elysium.pantalla"
    private const val EXTRA_ID = "elysium.id"
  }
}
