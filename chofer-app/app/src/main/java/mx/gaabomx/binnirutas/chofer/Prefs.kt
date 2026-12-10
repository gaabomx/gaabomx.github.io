package mx.gaabomx.binnirutas.chofer

import android.content.Context
import java.util.Calendar
import java.util.UUID

/** Todo lo que la app recuerda entre aperturas (y entre reinicios del servicio). */
class Prefs(ctx: Context) {
    private val p = ctx.applicationContext.getSharedPreferences("chofer", Context.MODE_PRIVATE)

    /** Id fijo de este celular: es el p_sesion de bb_bus_ping. */
    val sesion: String
        get() {
            p.getString("sesion", null)?.let { return it }
            val s = UUID.randomUUID().toString()
            p.edit().putString("sesion", s).commit()
            return s
        }

    var ruta: String
        get() = p.getString("ruta", "") ?: ""
        set(v) { p.edit().putString("ruta", v).apply() }

    var destino: String
        get() = p.getString("destino", "") ?: ""
        set(v) { p.edit().putString("destino", v).apply() }

    /** Hora de apagado automático en minutos desde medianoche (22:00 por defecto). */
    var apagado: Int
        get() = p.getInt("apagado", 22 * 60)
        set(v) { p.edit().putInt("apagado", v).apply() }

    var activo: Boolean
        get() = p.getBoolean("activo", false)
        set(v) { p.edit().putBoolean("activo", v).commit() }

    /** Momento exacto (epoch ms) en que se apaga solo el turno actual. */
    var fin: Long
        get() = p.getLong("fin", 0L)
        set(v) { p.edit().putLong("fin", v).commit() }

    var ultimoEnvio: Long
        get() = p.getLong("ultimoEnvio", 0L)
        set(v) { p.edit().putLong("ultimoEnvio", v).apply() }

    var ultimoOk: Boolean
        get() = p.getBoolean("ultimoOk", false)
        set(v) { p.edit().putBoolean("ultimoOk", v).apply() }

    var estado: String
        get() = p.getString("estado", "") ?: ""
        set(v) { p.edit().putString("estado", v).apply() }

    var modo: String
        get() = p.getString("modo", "") ?: ""
        set(v) { p.edit().putString("modo", v).apply() }

    companion object {
        fun hhmm(min: Int) = "%02d:%02d".format(min / 60, min % 60)

        /** Siguiente vez que el reloj marque esa hora (hoy o mañana). */
        fun proximoApagado(min: Int, ahora: Long = System.currentTimeMillis()): Long {
            val c = Calendar.getInstance()
            c.timeInMillis = ahora
            c.set(Calendar.HOUR_OF_DAY, min / 60)
            c.set(Calendar.MINUTE, min % 60)
            c.set(Calendar.SECOND, 0)
            c.set(Calendar.MILLISECOND, 0)
            if (c.timeInMillis <= ahora) c.add(Calendar.DAY_OF_YEAR, 1)
            return c.timeInMillis
        }
    }
}
