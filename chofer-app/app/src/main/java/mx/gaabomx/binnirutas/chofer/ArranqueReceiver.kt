package mx.gaabomx.binnirutas.chofer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Si el celular se reinicia (o se actualiza la app) a media vuelta, el turno sigue solo. */
class ArranqueReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val p = Prefs(ctx)
        if (!p.activo) return
        if (System.currentTimeMillis() >= p.fin) {
            p.activo = false
            return
        }
        try {
            TurnoService.iniciar(ctx)
        } catch (e: Exception) {
            // Android no dejó arrancar desde aquí: se reanuda al abrir la app.
        }
    }
}
