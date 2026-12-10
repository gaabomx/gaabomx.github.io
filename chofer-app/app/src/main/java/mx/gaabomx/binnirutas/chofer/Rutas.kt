package mx.gaabomx.binnirutas.chofer

import android.content.Context
import org.json.JSONArray

/** Ruta y sus letreros. Sale de assets/rutas.json, que se genera de binnibus/routes.js. */
data class Ruta(val clave: String, val nombre: String, val destinos: List<String>) {
    val etiqueta get() = if (nombre.isBlank()) clave else "$clave · $nombre"
}

object Rutas {
    fun cargar(ctx: Context): List<Ruta> = try {
        val a = JSONArray(ctx.assets.open("rutas.json").bufferedReader(Charsets.UTF_8).use { it.readText() })
        (0 until a.length()).map { i ->
            val o = a.getJSONObject(i)
            val d = o.optJSONArray("d") ?: JSONArray()
            Ruta(o.getString("c"), o.optString("n"), (0 until d.length()).map { d.getString(it) })
        }
    } catch (e: Exception) {
        emptyList()
    }
}
