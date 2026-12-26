package expo.modules.gymwidget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * "Entrenamiento de hoy": the day's routine, sets done / planned, the next exercise and the streak.
 * Plain RemoteViews, drawn from the last snapshot the app stored. Everything is wrapped so that a
 * bad or missing snapshot just shows a neutral widget instead of an error.
 */
class GymWidgetProvider : AppWidgetProvider() {

  override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
    for (id in appWidgetIds) render(context, appWidgetManager, id)
  }

  companion object {
    const val PREFS = "gym_widget"
    const val KEY = "data"
    /** la última línea cuando no hay «Siguiente»: de qué app es */
    private const val MARCA = "Nemeus"

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, GymWidgetProvider::class.java))
      for (id in ids) render(context, manager, id)
    }

    private fun render(context: Context, manager: AppWidgetManager, widgetId: Int) {
      val views = RemoteViews(context.packageName, R.layout.gym_widget)
      try {
        fill(context, views)
      } catch (e: Exception) {
        views.setTextViewText(R.id.gym_widget_title, "Nemeus")
        views.setTextViewText(R.id.gym_widget_subtitle, "Abre la app para ver tu entrenamiento")
        views.setTextViewText(R.id.gym_widget_next, MARCA)
        views.setProgressBar(R.id.gym_widget_progress, 1, 0, false)
      }
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let { launch ->
        val pending = PendingIntent.getActivity(
          context,
          0,
          launch,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        views.setOnClickPendingIntent(R.id.gym_widget_root, pending)
      }
      manager.updateAppWidget(widgetId, views)
    }

    private fun fill(context: Context, views: RemoteViews) {
      val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
      if (raw == null) {
        views.setTextViewText(R.id.gym_widget_label, "HOY")
        views.setTextViewText(R.id.gym_widget_title, "Nemeus")
        views.setTextViewText(R.id.gym_widget_subtitle, "Abre la app una vez para empezar")
        views.setTextViewText(R.id.gym_widget_next, MARCA)
        views.setTextViewText(R.id.gym_widget_streak, "")
        views.setProgressBar(R.id.gym_widget_progress, 1, 0, false)
        return
      }
      val data = JSONObject(raw)
      // Estilo «Mercurio» (cristal y plata, como los widgets de Apolus y Glaux): ya no se tiñe con el acento.

      val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().time)
      val sameDay = data.optString("date") == today
      // JS getDay(): 0 = domingo … 6 = sábado.
      val weekday = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1

      var status = data.optString("status", "rest")
      var title = data.optString("title", "")
      var done = data.optInt("done", 0)
      var total = data.optInt("total", 0)
      var next: String? = if (data.isNull("next")) null else data.optString("next")
      if (!sameDay) {
        // The app hasn't been opened yet today: show what's planned for this weekday.
        val day = data.optJSONObject("plan")?.optJSONObject(weekday.toString())
        if (day != null) {
          status = "training"
          title = day.optString("title")
          total = day.optInt("total", 0)
        } else {
          status = "rest"
          title = ""
          total = 0
        }
        done = 0
        next = null
      }

      val streak = data.optInt("streak", 0)
      // The flame is the TextView's own vector drawable; the text is just the number.
      views.setTextViewText(R.id.gym_widget_streak, streak.toString())
      views.setViewVisibility(R.id.gym_widget_streak, if (streak > 0) View.VISIBLE else View.GONE)

      when (status) {
        "completed" -> {
          views.setTextViewText(R.id.gym_widget_label, "HOY · COMPLETADO")
          views.setTextViewText(R.id.gym_widget_title, title)
          views.setTextViewText(R.id.gym_widget_subtitle, "$done series hechas. ¡Buen trabajo!")
          views.setTextViewText(R.id.gym_widget_next, MARCA)
          views.setProgressBar(R.id.gym_widget_progress, 1, 1, false)
        }
        "rest" -> {
          views.setTextViewText(R.id.gym_widget_label, "HOY")
          views.setTextViewText(R.id.gym_widget_title, "Descanso")
          views.setTextViewText(R.id.gym_widget_subtitle, "Recupera, camina, duerme bien")
          views.setTextViewText(R.id.gym_widget_next, MARCA)
          views.setProgressBar(R.id.gym_widget_progress, 1, 0, false)
        }
        "excused" -> {
          views.setTextViewText(R.id.gym_widget_label, "HOY")
          views.setTextViewText(R.id.gym_widget_title, "Día libre")
          views.setTextViewText(R.id.gym_widget_subtitle, "No cuenta como día perdido")
          views.setTextViewText(R.id.gym_widget_next, MARCA)
          views.setProgressBar(R.id.gym_widget_progress, 1, 0, false)
        }
        else -> {
          views.setTextViewText(R.id.gym_widget_label, if (done > 0) "HOY · EN MARCHA" else "HOY TOCA")
          views.setTextViewText(R.id.gym_widget_title, title)
          views.setTextViewText(
            R.id.gym_widget_subtitle,
            if (total > 0) "$done de $total series" else "Toca para empezar"
          )
          views.setTextViewText(R.id.gym_widget_next, if (next != null) "Siguiente: $next" else MARCA)
          views.setProgressBar(R.id.gym_widget_progress, maxOf(total, 1), done.coerceAtMost(maxOf(total, 1)), false)
        }
      }
    }
  }
}
