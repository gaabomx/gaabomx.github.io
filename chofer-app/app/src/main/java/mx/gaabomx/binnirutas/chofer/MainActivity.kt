package mx.gaabomx.binnirutas.chofer

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.app.TimePickerDialog
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.EditText
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : Activity() {

    private companion object {
        const val REQ_UBICACION = 1
        const val REQ_NOTIF = 2
        const val REQ_FONDO = 3
        const val REQ_BATERIA = 4
        const val OTRO = "Otro destino (escribir)…"
    }

    private lateinit var prefs: Prefs
    private lateinit var rutas: List<Ruta>
    private lateinit var spRuta: Spinner
    private lateinit var spDestino: Spinner
    private lateinit var etOtro: EditText
    private lateinit var btnHora: Button
    private lateinit var btnTurno: Button
    private lateinit var tvEstado: TextView
    private lateinit var tvAvisos: TextView

    private val handler = Handler(Looper.getMainLooper())
    private val refresco = object : Runnable {
        override fun run() {
            pintar()
            handler.postDelayed(this, 2_000)
        }
    }

    // Para no volver a preguntar lo mismo dentro del mismo "Iniciar".
    private var pidioNotif = false
    private var pidioFondo = false
    private var pidioBateria = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        val raiz = findViewById<View>(R.id.raiz)
        ViewCompat.setOnApplyWindowInsetsListener(raiz) { v, ins ->
            val b = ins.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        prefs = Prefs(this)
        rutas = Rutas.cargar(this)
        spRuta = findViewById(R.id.spRuta)
        spDestino = findViewById(R.id.spDestino)
        etOtro = findViewById(R.id.etOtro)
        btnHora = findViewById(R.id.btnHora)
        btnTurno = findViewById(R.id.btnTurno)
        tvEstado = findViewById(R.id.tvEstado)
        tvAvisos = findViewById(R.id.tvAvisos)

        spRuta.adapter = adaptador(rutas.map { it.etiqueta })
        val i = rutas.indexOfFirst { it.clave == prefs.ruta }
        if (i >= 0) spRuta.setSelection(i)
        spRuta.onItemSelectedListener = alElegir { llenarDestinos() }
        spDestino.onItemSelectedListener = alElegir {
            etOtro.visibility = if (spDestino.selectedItem == OTRO) View.VISIBLE else View.GONE
            cambiarDestinoEnTurno()
        }
        etOtro.setOnEditorActionListener { _, _, _ -> cambiarDestinoEnTurno(); false }
        llenarDestinos()

        btnHora.setOnClickListener {
            val m = prefs.apagado
            TimePickerDialog(this, { _, h, min ->
                prefs.apagado = h * 60 + min
                pintar()
            }, m / 60, m % 60, true).show()
        }
        btnTurno.setOnClickListener { if (prefs.activo) confirmarTerminar() else iniciar() }
        findViewById<Button>(R.id.btnBateria).setOnClickListener { pedirBateria(desdeBoton = true) }
        findViewById<Button>(R.id.btnInicioAuto).setOnClickListener { abrirInicioAutomatico() }
        findViewById<Button>(R.id.btnAjustes).setOnClickListener { abrirAjustesApp() }

        findViewById<TextView>(R.id.tvVersion).text =
            "Versión ${versionApp()} · celular ${prefs.sesion.take(8)}"
    }

    override fun onResume() {
        super.onResume()
        // Si el sistema mató el servicio pero el turno sigue vigente, lo reanudamos.
        if (prefs.activo && !TurnoService.corriendo) {
            if (System.currentTimeMillis() < prefs.fin && tiene(Manifest.permission.ACCESS_FINE_LOCATION)) {
                TurnoService.iniciar(this)
            } else {
                TurnoService.terminar(this)
            }
        }
        handler.post(refresco)
    }

    override fun onPause() {
        handler.removeCallbacks(refresco)
        super.onPause()
    }

    // ---------- selección de ruta y letrero ----------

    private fun adaptador(items: List<String>) =
        ArrayAdapter(this, R.layout.item_spinner, items).apply {
            setDropDownViewResource(R.layout.item_spinner_lista)
        }

    private fun alElegir(f: () -> Unit) = object : AdapterView.OnItemSelectedListener {
        override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) = f()
        override fun onNothingSelected(p: AdapterView<*>?) {}
    }

    private fun rutaElegida(): Ruta? = rutas.getOrNull(spRuta.selectedItemPosition)

    private fun llenarDestinos() {
        val r = rutaElegida()
        val items = (r?.destinos ?: emptyList()) + OTRO
        spDestino.adapter = adaptador(items)
        if (r != null && r.clave == prefs.ruta && prefs.destino.isNotBlank()) {
            val j = items.indexOf(prefs.destino)
            if (j >= 0) spDestino.setSelection(j) else {
                spDestino.setSelection(items.size - 1)
                etOtro.setText(prefs.destino)
            }
        }
        etOtro.visibility = if (spDestino.selectedItem == OTRO) View.VISIBLE else View.GONE
    }

    /** En turno se puede cambiar "Va hacia" al dar la vuelta, sin terminar el turno. */
    private fun cambiarDestinoEnTurno() {
        if (!prefs.activo) return
        val d = destinoElegido().take(60)
        if (d.isBlank() || d == prefs.destino) return
        prefs.destino = d
        TurnoService.iniciar(this) // avisa al servicio del cambio
        aviso("Ahora va hacia: $d")
        pintar()
    }

    private fun destinoElegido(): String {
        val s = spDestino.selectedItem as? String ?: return ""
        return if (s == OTRO) etOtro.text.toString().trim() else s
    }

    // ---------- iniciar / terminar ----------

    private fun iniciar() {
        val r = rutaElegida()
        val d = destinoElegido()
        if (r == null) { aviso("Elige la ruta"); return }
        if (d.isBlank()) { aviso("Escribe hacia dónde va"); return }
        prefs.ruta = r.clave
        prefs.destino = d.take(60)
        pidioNotif = false
        pidioFondo = false
        pidioBateria = false
        continuar()
    }

    /** Pide los permisos uno por uno; cuando ya no falta nada, arranca el servicio. */
    private fun continuar() {
        if (!tiene(Manifest.permission.ACCESS_FINE_LOCATION)) {
            requestPermissions(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
                REQ_UBICACION
            )
            return
        }
        if (Build.VERSION.SDK_INT >= 33 && !pidioNotif && !tiene(Manifest.permission.POST_NOTIFICATIONS)) {
            pidioNotif = true
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIF)
            return
        }
        if (Build.VERSION.SDK_INT >= 29 && !pidioFondo && !tiene(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) {
            pidioFondo = true
            AlertDialog.Builder(this)
                .setTitle("Ubicación todo el tiempo")
                .setMessage(
                    "Para que el camión se siga viendo con la pantalla apagada, " +
                        "en la siguiente pantalla elige «Permitir todo el tiempo»."
                )
                .setPositiveButton("Continuar") { _, _ ->
                    requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), REQ_FONDO)
                }
                .setNegativeButton("Ahora no") { _, _ -> continuar() }
                .setCancelable(false)
                .show()
            return
        }
        if (!pidioBateria && !sinRestriccionBateria()) {
            pidioBateria = true
            pedirBateria(desdeBoton = false)
            return
        }
        arrancar()
    }

    private fun arrancar() {
        prefs.fin = Prefs.proximoApagado(prefs.apagado)
        prefs.activo = true
        prefs.ultimoEnvio = 0L
        prefs.estado = "Iniciando…"
        TurnoService.iniciar(this)
        aviso("Turno iniciado: ${prefs.ruta} → ${prefs.destino}")
        pintar()
    }

    private fun confirmarTerminar() {
        AlertDialog.Builder(this)
            .setTitle("¿Terminar turno?")
            .setMessage("El camión dejará de verse en el mapa de BinniRutas.")
            .setPositiveButton("Terminar") { _, _ ->
                TurnoService.terminar(this)
                handler.postDelayed({ pintar() }, 300)
            }
            .setNegativeButton("Seguir", null)
            .show()
    }

    @Deprecated("Activity básica")
    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, res: IntArray) {
        super.onRequestPermissionsResult(code, perms, res)
        if (code == REQ_UBICACION && !tiene(Manifest.permission.ACCESS_FINE_LOCATION)) {
            AlertDialog.Builder(this)
                .setTitle("Falta el permiso de ubicación")
                .setMessage("Sin ubicación no se puede compartir el camión. Actívalo en Ajustes → Permisos → Ubicación.")
                .setPositiveButton("Abrir ajustes") { _, _ -> abrirAjustesApp() }
                .setNegativeButton("Cerrar", null)
                .show()
            return
        }
        if (code == REQ_FONDO && Build.VERSION.SDK_INT >= 29 && !tiene(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) {
            aviso("Sin «todo el tiempo» puede cortarse con la pantalla apagada")
        }
        continuar()
    }

    @Deprecated("Activity básica")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        super.onActivityResult(code, result, data)
        if (code == REQ_BATERIA && !prefs.activo && pidioBateria) continuar()
    }

    // ---------- batería e inicio automático ----------

    private fun sinRestriccionBateria(): Boolean {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        return pm.isIgnoringBatteryOptimizations(packageName)
    }

    @SuppressLint("BatteryLife")
    private fun pedirBateria(desdeBoton: Boolean) {
        if (sinRestriccionBateria()) {
            if (desdeBoton) {
                // Ya está fuera de la optimización de Android; en Xiaomi aún hay que revisar "Ahorro de batería".
                aviso("Batería: ya está sin restricciones de Android")
                abrirAjustesApp()
            } else continuar()
            return
        }
        val intentos = listOf(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")),
            Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
        )
        for (i in intentos) {
            try {
                startActivityForResult(i, REQ_BATERIA)
                return
            } catch (e: Exception) { }
        }
        if (!desdeBoton) continuar()
    }

    private fun abrirInicioAutomatico() {
        val candidatos = listOf(
            // Xiaomi / Redmi / POCO (MIUI y HyperOS)
            ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
            // Huawei / Honor
            ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            // Oppo / Realme
            ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
            // Vivo
            ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
        )
        for (c in candidatos) {
            try {
                startActivity(Intent().setComponent(c).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                aviso("Activa «BinniRutas Chofer»")
                return
            } catch (e: Exception) { }
        }
        // Motorola y los demás no tienen esa pantalla: basta con batería "Sin restricciones".
        aviso("En este celular: Ajustes de la app → Batería → Sin restricciones")
        abrirAjustesApp()
    }

    private fun abrirAjustesApp() {
        try {
            startActivity(
                Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            )
        } catch (e: Exception) {
            startActivity(Intent(Settings.ACTION_SETTINGS))
        }
    }

    // ---------- pantalla ----------

    private val hora = SimpleDateFormat("HH:mm", Locale.US)

    private fun pintar() {
        val activo = prefs.activo
        spRuta.isEnabled = !activo

        btnHora.isEnabled = !activo
        btnHora.text = "Apagado automático: ${Prefs.hhmm(prefs.apagado)}"
        btnTurno.text = if (activo) "Terminar turno" else "Iniciar turno"
        btnTurno.backgroundTintList = ColorStateList.valueOf(
            ContextCompat.getColor(this, if (activo) R.color.rojo else R.color.verde)
        )

        tvEstado.text = if (activo) {
            val u = prefs.ultimoEnvio
            val hace = if (u == 0L) "todavía no" else {
                val s = (System.currentTimeMillis() - u) / 1000
                if (s < 90) "hace $s s" else "hace ${s / 60} min"
            }
            buildString {
                append("🟢 EN TURNO\n")
                append("${prefs.ruta} → ${prefs.destino}\n")
                append("Se apaga a las ${hora.format(Date(prefs.fin))}\n\n")
                append("${prefs.estado}\n")
                append("Último envío: $hace${if (u != 0L && !prefs.ultimoOk) " (falló)" else ""}\n")
                if (prefs.modo.isNotBlank()) append("GPS: ${prefs.modo}")
            }
        } else {
            "⚪ Fuera de turno" + (prefs.estado.takeIf { it.isNotBlank() }?.let { "\n$it" } ?: "")
        }

        val av = mutableListOf<String>()
        if (!tiene(Manifest.permission.ACCESS_FINE_LOCATION)) av += "⚠️ Falta el permiso de ubicación"
        else if (Build.VERSION.SDK_INT >= 29 && !tiene(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
            av += "⚠️ Ubicación: falta «Permitir todo el tiempo»"
        if (!sinRestriccionBateria()) av += "⚠️ Batería con restricciones: toca «Batería sin restricciones»"
        val nm = getSystemService(NotificationManager::class.java)
        if (nm != null && !nm.areNotificationsEnabled()) av += "⚠️ Notificaciones apagadas"
        tvAvisos.text = av.joinToString("\n")
        tvAvisos.visibility = if (av.isEmpty()) View.GONE else View.VISIBLE
    }

    private fun tiene(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    private fun aviso(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()

    private fun versionApp(): String = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
    } catch (e: Exception) { "?" }
}
