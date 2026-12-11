package mx.gaabomx.binnirutas.chofer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Turno del chofer: manda la ubicación del camión a BinniRutas
 * (mismo RPC bb_bus_ping que usan los pasajeros) con ahorro de batería:
 *  - En movimiento: GPS cada 10 s, entregado en paquetes de ~20 s.
 *  - Parado más de 1 min: ubicación balanceada cada 45 s
 *    (suficiente para seguir visible en el mapa, que borra a los 90 s).
 */
class TurnoService : Service() {

    companion object {
        const val ACTION_START = "start"
        const val ACTION_STOP = "stop"
        const val ACTION_SENTIDO = "sentido"
        const val PREFS = "turno"
        private const val CANAL = "turno"
        private const val NOTIF_ID = 7
        private const val SUPABASE = "https://gwissessaumhyyoinhjz.supabase.co/rest/v1/rpc/bb_bus_ping"
        private const val KEY = "sb_publishable_WllAMZGS7m9_jx-SGCyr_Q_H5riVU2x"

        private const val MOV_INTERVALO = 10_000L
        private const val MOV_PAQUETE = 20_000L
        private const val PARADO_INTERVALO = 45_000L
        private const val PARADO_DESPUES = 60_000L

        fun sesion(ctx: Context): String {
            val p = ctx.getSharedPreferences(PREFS, MODE_PRIVATE)
            return p.getString("sesion", null) ?: UUID.randomUUID().toString().also {
                p.edit().putString("sesion", it).apply()
            }
        }
    }

    private lateinit var fused: FusedLocationProviderClient
    private val red = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var enMovimiento = true
    private var ultimoMovimiento = 0L
    private var ultimaPos: Location? = null
    private var escuchando = false

    private val prefs get() = getSharedPreferences(PREFS, MODE_PRIVATE)
    private val ruta get() = prefs.getString("ruta", "") ?: ""
    private val destino get() = prefs.getString("destino", "") ?: ""

    private val callback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val loc = result.lastLocation ?: return
            procesar(loc)
        }
    }

    private val apagadoAutomatico = Runnable { terminar() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        fused = LocationServices.getFusedLocationProviderClient(this)
        crearCanal()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> { terminar(); return START_NOT_STICKY }
            ACTION_SENTIDO -> {
                val r = Rutas.lista.firstOrNull { it.first == ruta }
                if (r != null) {
                    val s = Rutas.sentidos(r.second)
                    val otro = s.firstOrNull { it != destino } ?: destino
                    prefs.edit().putString("destino", otro).apply()
                    ultimaPos?.let { enviar(it) }
                }
            }
            else -> {
                // ACTION_START, o Android reinició el servicio (intent nulo)
                if (intent == null && !prefs.getBoolean("activo", false)) {
                    stopSelf(); return START_NOT_STICKY
                }
                if (intent != null) {
                    prefs.edit().putBoolean("activo", true).putLong("inicio", System.currentTimeMillis())
                        .remove("error").remove("ultimoEnvio").apply()
                }
            }
        }
        iniciarPrimerPlano()
        if (!escuchando) {
            enMovimiento = true
            ultimoMovimiento = System.currentTimeMillis()
            pedirUbicacion()
        }
        programarApagado()
        return START_STICKY
    }

    private fun iniciarPrimerPlano() {
        val tipo = if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        ServiceCompat.startForeground(this, NOTIF_ID, notificacion(), tipo)
    }

    private fun pedirUbicacion() {
        val req = if (enMovimiento) {
            LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, MOV_INTERVALO)
                .setMinUpdateIntervalMillis(MOV_INTERVALO / 2)
                .setMaxUpdateDelayMillis(MOV_PAQUETE)
                .build()
        } else {
            LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, PARADO_INTERVALO)
                .setMinUpdateIntervalMillis(PARADO_INTERVALO / 2)
                .build()
        }
        try {
            fused.removeLocationUpdates(callback)
            fused.requestLocationUpdates(req, callback, Looper.getMainLooper())
            escuchando = true
            prefs.edit().putString("modo", if (enMovimiento) "En movimiento" else "Parado (ahorrando batería)").apply()
        } catch (e: SecurityException) {
            prefs.edit().putString("error", "Falta el permiso de ubicación").apply()
            terminar()
        }
    }

    private fun procesar(loc: Location) {
        val ahora = System.currentTimeMillis()
        val anterior = ultimaPos
        val seMueve = (loc.hasSpeed() && loc.speed >= 1.5f) ||
            (anterior != null && loc.distanceTo(anterior) > maxOf(40f, loc.accuracy, anterior.accuracy))
        if (seMueve || anterior == null) ultimoMovimiento = ahora
        ultimaPos = loc

        if (enMovimiento && ahora - ultimoMovimiento > PARADO_DESPUES) {
            enMovimiento = false; pedirUbicacion()
        } else if (!enMovimiento && seMueve) {
            enMovimiento = true; pedirUbicacion()
        }

        if (finDeTurnoPasado()) { terminar(); return }
        if (loc.accuracy <= 150f) enviar(loc)
    }

    private fun enviar(loc: Location, activo: Boolean = true, alTerminar: (() -> Unit)? = null) {
        val cuerpo = JSONObject().apply {
            put("p_sesion", sesion(this@TurnoService))
            put("p_ruta", ruta)
            put("p_destino", destino)
            put("p_lat", loc.latitude)
            put("p_lon", loc.longitude)
            put("p_vel", if (activo && loc.hasSpeed()) Math.round(loc.speed * 3.6f) else JSONObject.NULL)
            put("p_activo", activo)
            put("p_fuente", "chofer")
        }.toString()
        red.execute {
            var ok = false
            try {
                val c = URL(SUPABASE).openConnection() as HttpURLConnection
                c.requestMethod = "POST"
                c.connectTimeout = 10_000
                c.readTimeout = 10_000
                c.doOutput = true
                c.setRequestProperty("apikey", KEY)
                c.setRequestProperty("Authorization", "Bearer $KEY")
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(cuerpo.toByteArray()) }
                ok = c.responseCode in 200..299
                c.disconnect()
            } catch (_: Exception) { }
            if (activo) {
                prefs.edit().apply {
                    if (ok) putLong("ultimoEnvio", System.currentTimeMillis()).remove("error")
                    else putString("error", "Sin internet, reintentando…")
                }.apply()
            }
            if (alTerminar != null) main.post(alTerminar)
        }
    }

    private fun terminar() {
        main.removeCallbacks(apagadoAutomatico)
        prefs.edit().putBoolean("activo", false).remove("modo").apply()
        if (escuchando) { fused.removeLocationUpdates(callback); escuchando = false }
        val fin = {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
        val loc = ultimaPos ?: Location("x").apply { latitude = 17.0; longitude = -96.7 }
        enviar(loc, activo = false, alTerminar = fin)
    }

    /** Milisegundos de la hora de fin elegida (0 = sin apagado automático). */
    private fun horaFin(): Long? {
        val h = prefs.getInt("horaFin", 22)
        if (h <= 0) return null
        val inicio = prefs.getLong("inicio", System.currentTimeMillis())
        val c = Calendar.getInstance().apply {
            timeInMillis = inicio
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            add(Calendar.HOUR_OF_DAY, h)
        }
        if (c.timeInMillis <= inicio) c.add(Calendar.DAY_OF_YEAR, 1)
        return c.timeInMillis
    }

    private fun finDeTurnoPasado(): Boolean {
        val fin = horaFin() ?: return false
        return System.currentTimeMillis() >= fin
    }

    private fun programarApagado() {
        main.removeCallbacks(apagadoAutomatico)
        val fin = horaFin() ?: return
        main.postDelayed(apagadoAutomatico, maxOf(1_000L, fin - System.currentTimeMillis()))
    }

    private fun crearCanal() {
        if (Build.VERSION.SDK_INT >= 26) {
            val canal = NotificationChannel(CANAL, "Turno en curso", NotificationManager.IMPORTANCE_LOW)
            canal.setShowBadge(false)
            getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
        }
    }

    private fun notificacion(): Notification {
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val abrir = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), flags)
        val parar = PendingIntent.getService(
            this, 1, Intent(this, TurnoService::class.java).setAction(ACTION_STOP), flags
        )
        return NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("Compartiendo $ruta en vivo")
            .setContentText("Hacia $destino · BinniRutas")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abrir)
            .addAction(0, "Terminar turno", parar)
            .build()
    }

    override fun onDestroy() {
        main.removeCallbacks(apagadoAutomatico)
        if (escuchando) fused.removeLocationUpdates(callback)
        red.shutdown()
        super.onDestroy()
    }
}
