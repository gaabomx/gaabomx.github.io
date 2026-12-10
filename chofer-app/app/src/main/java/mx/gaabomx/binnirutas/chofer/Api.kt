package mx.gaabomx.binnirutas.chofer

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Llama al RPC bb_bus_ping de Supabase (el mismo que usa binnibus/index.html). */
object Api {
    private const val URL_PING = "https://gwissessaumhyyoinhjz.supabase.co/rest/v1/rpc/bb_bus_ping"
    // Llave pública (publishable) de binnibus/index.html: solo permite llamar los RPC públicos.
    private const val KEY = "sb_publishable_WllAMZGS7m9_jx-SGCyr_Q_H5riVU2x"

    /** Regresa el código HTTP (2xx = bien) o -1 si no hubo conexión. Bloquea: llamar fuera del hilo principal. */
    fun ping(
        sesion: String, ruta: String, destino: String,
        lat: Double, lon: Double, velKmh: Int?, activo: Boolean,
    ): Int {
        val body = JSONObject()
            .put("p_sesion", sesion)
            .put("p_ruta", ruta)
            .put("p_destino", destino)
            .put("p_lat", lat)
            .put("p_lon", lon)
            .put("p_vel", velKmh ?: JSONObject.NULL)
            .put("p_activo", activo)
            .toString().toByteArray(Charsets.UTF_8)
        var c: HttpURLConnection? = null
        return try {
            c = (URL(URL_PING).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 10_000
                readTimeout = 10_000
                doOutput = true
                setRequestProperty("apikey", KEY)
                setRequestProperty("Authorization", "Bearer $KEY")
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Prefer", "return=minimal")
                setFixedLengthStreamingMode(body.size)
            }
            c.outputStream.use { it.write(body) }
            val code = c.responseCode
            (if (code in 200..299) c.inputStream else c.errorStream)?.use { it.readBytes() }
            code
        } catch (e: Exception) {
            -1
        } finally {
            c?.disconnect()
        }
    }
}
