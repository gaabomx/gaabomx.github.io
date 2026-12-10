package mx.gaabomx.binnirutas.chofer

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Servicio en primer plano del turno: notificación fija + FusedLocationProvider,
 * y manda cada posición a bb_bus_ping.
 *
 *  - En movimiento: GPS cada 10 s (setMaxUpdateDelayMillis 20 s).
 *  - Parado más de 60 s: modo balanceado cada 45 s, para que el camión
 *    no se salga de la ventana de 90 s de bb_buses_vivos.
 *  - Latido cada 30 s: si lleva más de 50 s sin enviar, reenvía la última posición.
 *  - Se apaga solo a la hora elegida (Prefs.fin).
 */
class TurnoService : Service() {

    companion object {
        private const val ACCION_INICIAR = "mx.gaabomx.binnirutas.chofer.INICIAR"
        private const val ACCION_TERMINAR = "mx.gaabomx.binnirutas.chofer.TERMINAR"
        private const val CANAL = "turno"
        private const val CANAL_AVISOS = "avisos"
        private const val NOTIF_ID = 1
        private const val NOTIF_FIN_ID = 2

        private const val MOV_INTERVALO = 10_000L
        private const val MOV_MAX_RETRASO = 20_000L
        private const val PARADO_INTERVALO = 45_000L
        private const val PARADO_DESPUES_DE = 60_000L
        private const val LATIDO = 30_000L
        private const val REENVIAR_SI_PASAN = 50_000L
        private const val RADIO_PARADO_M = 30f     // se considera "parado" si no sale de este radio
        private const val VEL_MOVIMIENTO = 2.5f    // m/s (~9 km/h)

        @Volatile var corriendo = false
            private set

        fun iniciar(ctx: Context) {
            ContextCompat.startForegroundService(
                ctx, Intent(ctx, TurnoService::class.java).setAction(ACCION_INICIAR)
            )
        }

        /** Termina el turno. Si el servicio ya no estaba vivo, manda el p_activo:false directo. */
        fun terminar(ctx: Context) {
            if (corriendo) {
                ctx.startService(Intent(ctx, TurnoService::class.java).setAction(ACCION_TERMINAR))
            } else {
                val p = Prefs(ctx)
                val (ses, ruta, dest) = Triple(p.sesion, p.ruta, p.destino)
                p.activo = false
                p.estado = "Turno terminado"
                Thread { Api.ping(ses, ruta, dest, 17.0, -96.7, null, false) }.start()
            }
        }
    }

    private enum class Modo { MOVIMIENTO, PARADO }

    private lateinit var prefs: Prefs
    private lateinit var fused: FusedLocationProviderClient
    private val handler = Handler(Looper.getMainLooper())
    private val red: ExecutorService = Executors.newSingleThreadExecutor()
    private val enviando = AtomicBoolean(false)
    private var wakeLock: PowerManager.WakeLock? = null

    private var modo: Modo? = null
    private var ancla: Location? = null
    private var quietoDesde = 0L
    private var ultima: Location? = null
    private var ultimoEnvio = 0L
    private var terminando = false
    private var ruta = ""
    private var destino = ""
    private val horaFmt = SimpleDateFormat("HH:mm:ss", Locale.US)

    private val callback = object : LocationCallback() {
        override fun onLocationResult(r: LocationResult) {
            r.lastLocation?.let { procesar(it) }
        }
    }

    private val latido = object : Runnable {
        override fun run() {
            if (terminando) return
            val ahora = System.currentTimeMillis()
            if (ahora >= prefs.fin) {
                terminar("Apagado automático a las ${Prefs.hhmm(prefs.apagado)}", true)
                return
            }
            val u = ultima
            if (u != null && ahora - ultimoEnvio > REENVIAR_SI_PASAN) enviar(u)
            handler.postDelayed(this, LATIDO)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        prefs = Prefs(this)
        fused = LocationServices.getFusedLocationProviderClient(this)
        crearCanales()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACCION_TERMINAR) {
            terminar("Turno terminado", false)
            return START_NOT_STICKY
        }

        // ACCION_INICIAR, o intent nulo cuando Android revive el servicio (START_STICKY).
        ruta = prefs.ruta
        destino = prefs.destino
        if (!prefs.activo || ruta.isBlank()) {
            pararServicio()
            return START_NOT_STICKY
        }
        if (!tienePermiso()) {
            prefs.activo = false
            prefs.estado = "Falta el permiso de ubicación"
            pararServicio()
            return START_NOT_STICKY
        }
        try {
            ServiceCompat.startForeground(
                this, NOTIF_ID, notificacion("Iniciando…"),
                if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
            )
        } catch (e: Exception) {
            // Android 12+ no deja iniciarlo desde segundo plano sin el permiso "todo el tiempo".
            prefs.estado = "Android no dejó iniciar el servicio: abre la app"
            pararServicio()
            return START_NOT_STICKY
        }
        corriendo = true
        if (System.currentTimeMillis() >= prefs.fin) {
            terminar("Apagado automático a las ${Prefs.hhmm(prefs.apagado)}", true)
            return START_NOT_STICKY
        }
        tomarWakeLock()
        if (modo != null) {
            // Ya estaba en turno: puede que solo cambió "Va hacia". Se avisa de inmediato.
            actualizarNotificacion("Va hacia $destino")
            ultima?.let { ultimoEnvio = 0L; enviar(it) }
        }
        if (modo == null) {
            prefs.estado = "Buscando GPS…"
            cambiarModo(Modo.MOVIMIENTO)
            pedirUltimaConocida()
            handler.removeCallbacks(latido)
            handler.postDelayed(latido, LATIDO)
        }
        return START_STICKY
    }

    private fun tienePermiso() = ContextCompat.checkSelfPermission(
        this, Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    private fun pedirUltimaConocida() {
        try {
            fused.lastLocation.addOnSuccessListener { l ->
                if (l != null && ultima == null && System.currentTimeMillis() - l.time < 120_000) procesar(l)
            }
        } catch (e: SecurityException) { }
    }

    @SuppressLint("MissingPermission")
    private fun cambiarModo(m: Modo) {
        if (modo == m) return
        modo = m
        val req = when (m) {
            Modo.MOVIMIENTO -> LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, MOV_INTERVALO)
                .setMinUpdateIntervalMillis(5_000L)
                .setMaxUpdateDelayMillis(MOV_MAX_RETRASO)
                .build()
            Modo.PARADO -> LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, PARADO_INTERVALO)
                .setMinUpdateIntervalMillis(30_000L)
                .build()
        }
        prefs.modo = if (m == Modo.MOVIMIENTO) "En movimiento (cada 10 s)" else "Parado (cada 45 s)"
        try {
            fused.removeLocationUpdates(callback)
            fused.requestLocationUpdates(req, callback, Looper.getMainLooper())
        } catch (e: SecurityException) {
            terminar("Se quitó el permiso de ubicación", true)
        }
    }

    private fun procesar(loc: Location) {
        if (terminando) return
        val ahora = System.currentTimeMillis()
        if (ahora >= prefs.fin) {
            terminar("Apagado automático a las ${Prefs.hhmm(prefs.apagado)}", true)
            return
        }
        ultima = loc
        val vel = if (loc.hasSpeed()) loc.speed else -1f
        val a = ancla
        when (modo) {
            Modo.PARADO -> {
                // En modo balanceado la precisión es peor: pedimos más distancia para "despertar".
                val umbral = max(60f, if (loc.hasAccuracy()) loc.accuracy else 60f)
                if (vel >= VEL_MOVIMIENTO || a == null || a.distanceTo(loc) > umbral) {
                    ancla = loc
                    quietoDesde = ahora
                    cambiarModo(Modo.MOVIMIENTO)
                }
            }
            else -> {
                if (a == null || vel >= VEL_MOVIMIENTO || a.distanceTo(loc) > RADIO_PARADO_M) {
                    ancla = loc
                    quietoDesde = ahora
                } else if (ahora - quietoDesde > PARADO_DESPUES_DE) {
                    cambiarModo(Modo.PARADO)
                }
            }
        }
        if (ahora - ultimoEnvio >= 4_000L) enviar(loc)
    }

    private fun enviar(loc: Location) {
        if (!enviando.compareAndSet(false, true)) return
        ultimoEnvio = System.currentTimeMillis()
        val ses = prefs.sesion
        val (r, d) = ruta to destino
        val vel = if (loc.hasSpeed() && loc.speed >= 0f) (loc.speed * 3.6f).roundToInt() else null
        try {
            red.execute {
                val code = Api.ping(ses, r, d, loc.latitude, loc.longitude, vel, true)
                enviando.set(false)
                val ok = code in 200..299
                handler.post {
                    if (terminando) return@post
                    prefs.ultimoEnvio = System.currentTimeMillis()
                    prefs.ultimoOk = ok
                    prefs.estado = when {
                        ok -> "Enviando ubicación"
                        code == -1 -> "Sin internet: reintentando"
                        else -> "Error del servidor ($code): reintentando"
                    }
                    actualizarNotificacion(
                        if (ok) "Último envío ${horaFmt.format(Date())}" else prefs.estado
                    )
                }
            }
        } catch (e: Exception) {
            enviando.set(false)
        }
    }

    /** Apaga GPS, avisa al servidor (p_activo:false) y cierra el servicio. */
    private fun terminar(motivo: String, avisar: Boolean) {
        if (terminando) return
        terminando = true
        handler.removeCallbacks(latido)
        try { fused.removeLocationUpdates(callback) } catch (e: Exception) { }
        val ses = prefs.sesion
        val (r, d) = (ruta.ifBlank { prefs.ruta }) to (destino.ifBlank { prefs.destino })
        val u = ultima
        prefs.activo = false
        prefs.estado = motivo
        prefs.modo = ""
        if (avisar) avisoFin(motivo)
        try {
            red.execute {
                Api.ping(ses, r, d, u?.latitude ?: 17.0, u?.longitude ?: -96.7, null, false)
                handler.post { pararServicio() }
            }
        } catch (e: Exception) {
            pararServicio()
        }
    }

    private fun pararServicio() {
        corriendo = false
        soltarWakeLock()
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        corriendo = false
        handler.removeCallbacks(latido)
        try { fused.removeLocationUpdates(callback) } catch (e: Exception) { }
        soltarWakeLock()
        red.shutdown()
        super.onDestroy()
    }

    // ---------- wakelock: que el latido y los envíos no se duerman con la pantalla apagada ----------

    private fun tomarWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "binnirutas:turno").apply {
            setReferenceCounted(false)
            val restante = prefs.fin - System.currentTimeMillis() + 10 * 60_000L
            acquire(restante.coerceIn(60_000L, 24 * 3600_000L))
        }
    }

    private fun soltarWakeLock() {
        try { wakeLock?.takeIf { it.isHeld }?.release() } catch (e: Exception) { }
        wakeLock = null
    }

    // ---------- notificaciones ----------

    private fun crearCanales() {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CANAL, "Turno en curso", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Aviso fijo mientras se comparte la ubicación del camión"
                setShowBadge(false)
            }
        )
        nm.createNotificationChannel(
            NotificationChannel(CANAL_AVISOS, "Avisos del turno", NotificationManager.IMPORTANCE_DEFAULT)
        )
    }

    private fun abrirApp(): PendingIntent = PendingIntent.getActivity(
        this, 0,
        Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun notificacion(texto: String): Notification {
        val stop = PendingIntent.getService(
            this, 1,
            Intent(this, TurnoService::class.java).setAction(ACCION_TERMINAR),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(R.drawable.ic_bus)
            .setContentTitle("$ruta → $destino")
            .setContentText("$texto · se apaga a las ${Prefs.hhmm(prefs.apagado)}")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(abrirApp())
            .addAction(0, "Terminar turno", stop)
            .build()
    }

    private fun actualizarNotificacion(texto: String) {
        try {
            getSystemService(NotificationManager::class.java)?.notify(NOTIF_ID, notificacion(texto))
        } catch (e: Exception) { }
    }

    private fun avisoFin(motivo: String) {
        try {
            val n = NotificationCompat.Builder(this, CANAL_AVISOS)
                .setSmallIcon(R.drawable.ic_bus)
                .setContentTitle("Turno terminado")
                .setContentText(motivo)
                .setAutoCancel(true)
                .setContentIntent(abrirApp())
                .build()
            getSystemService(NotificationManager::class.java)?.notify(NOTIF_FIN_ID, n)
        } catch (e: Exception) { }
    }
}
