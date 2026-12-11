package mx.gaabomx.binnirutas.chofer

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.format.DateUtils
import android.view.Gravity
import android.view.View
import android.widget.AdapterView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Spinner
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : Activity() {

    private val prefs get() = getSharedPreferences(TurnoService.PREFS, MODE_PRIVATE)
    private val ui = Handler(Looper.getMainLooper())

    private lateinit var spRuta: Spinner
    private lateinit var spDestino: Spinner
    private lateinit var spFin: Spinner
    private lateinit var btnTurno: Button
    private lateinit var btnSentido: Button
    private lateinit var btnBateria: Button
    private lateinit var estado: TextView

    private val horas = listOf(0, 18, 19, 20, 21, 22, 23, 24)
    private val refrescar = object : Runnable {
        override fun run() { pintar(); ui.postDelayed(this, 2_000) }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val d = resources.displayMetrics.density
        fun px(v: Int) = (v * d).toInt()

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(px(20), px(20), px(20), px(28))
        }
        fun etiqueta(t: String) = TextView(this).apply {
            text = t; textSize = 14f; setTextColor(Color.parseColor("#57534e"))
            setPadding(0, px(18), 0, px(6))
        }
        fun boton(t: String, fondo: String) = Button(this).apply {
            text = t; textSize = 18f; isAllCaps = false; setTextColor(Color.WHITE)
            typeface = Typeface.DEFAULT_BOLD
            background = GradientDrawable().apply { cornerRadius = px(14).toFloat(); setColor(Color.parseColor(fondo)) }
            layoutParams = LinearLayout.LayoutParams(-1, px(64)).apply { topMargin = px(14) }
        }

        col.addView(TextView(this).apply {
            text = "🚌 Binni Chofer"; textSize = 28f; typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#1c1917"))
        })
        col.addView(TextView(this).apply {
            text = "Comparte tu camión en vivo en BinniRutas mientras trabajas."
            textSize = 15f; setTextColor(Color.parseColor("#57534e"))
        })

        col.addView(etiqueta("Ruta"))
        spRuta = Spinner(this)
        spRuta.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            Rutas.lista.map { "${it.first} · ${it.second}" })
        col.addView(spRuta)

        col.addView(etiqueta("Letrero (hacia dónde vas)"))
        spDestino = Spinner(this)
        col.addView(spDestino)

        col.addView(etiqueta("Apagar solo a las"))
        spFin = Spinner(this)
        spFin.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item,
            horas.map { if (it == 0) "No apagar solo" else if (it == 24) "12:00 a. m. (medianoche)" else "${it - 12}:00 p. m." })
        col.addView(spFin)

        btnTurno = boton("Iniciar turno", "#0f766e")
        btnSentido = boton("↔ Cambiar sentido", "#44403c")
        btnBateria = boton("🔋 Quitar ahorro de batería", "#b45309")
        col.addView(btnTurno); col.addView(btnSentido); col.addView(btnBateria)

        estado = TextView(this).apply {
            textSize = 15f; setTextColor(Color.parseColor("#1c1917")); setPadding(0, px(20), 0, 0)
        }
        col.addView(estado)
        col.addView(TextView(this).apply {
            textSize = 13f; setTextColor(Color.parseColor("#78716c")); setPadding(0, px(18), 0, 0)
            text = "Tip: deja el celular conectado al cargador del camión. " +
                "Puedes apagar la pantalla; la app sigue enviando mientras veas la notificación."
        })

        val scroll = ScrollView(this).apply { addView(col); setBackgroundColor(Color.parseColor("#fafaf9")) }
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, ins ->
            val b = ins.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(b.left, b.top, b.right, b.bottom); ins
        }
        setContentView(scroll)

        // Restaurar selección
        val ruta = prefs.getString("ruta", null)
        val iRuta = Rutas.lista.indexOfFirst { it.first == ruta }.coerceAtLeast(0)
        spRuta.setSelection(iRuta)
        llenarDestinos(iRuta, prefs.getString("destino", null))
        spFin.setSelection(horas.indexOf(prefs.getInt("horaFin", 22)).coerceAtLeast(0))

        spRuta.onItemSelectedListener = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) {
                if (Rutas.lista[pos].first != prefs.getString("ruta", null)) llenarDestinos(pos, null)
                guardar()
            }
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }
        val guardarAlCambiar = object : AdapterView.OnItemSelectedListener {
            override fun onItemSelected(p: AdapterView<*>?, v: View?, pos: Int, id: Long) = guardar()
            override fun onNothingSelected(p: AdapterView<*>?) {}
        }
        spDestino.onItemSelectedListener = guardarAlCambiar
        spFin.onItemSelectedListener = guardarAlCambiar

        btnTurno.setOnClickListener {
            if (activo()) servicio(TurnoService.ACTION_STOP) else iniciar()
        }
        btnSentido.setOnClickListener {
            servicio(TurnoService.ACTION_SENTIDO)
            ui.postDelayed({ llenarDestinos(spRuta.selectedItemPosition, prefs.getString("destino", null)) }, 300)
        }
        btnBateria.setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")))
            } catch (_: Exception) {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
        }
    }

    private fun llenarDestinos(iRuta: Int, elegido: String?) {
        val s = Rutas.sentidos(Rutas.lista[iRuta].second)
        spDestino.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, s)
        spDestino.setSelection(s.indexOf(elegido).coerceAtLeast(0))
    }

    private fun guardar() {
        val r = Rutas.lista[spRuta.selectedItemPosition]
        prefs.edit()
            .putString("ruta", r.first)
            .putString("destino", spDestino.selectedItem?.toString() ?: "")
            .putInt("horaFin", horas[spFin.selectedItemPosition.coerceAtLeast(0)])
            .apply()
    }

    private fun activo() = prefs.getBoolean("activo", false)

    private fun servicio(accion: String) {
        val i = Intent(this, TurnoService::class.java).setAction(accion)
        if (accion == TurnoService.ACTION_STOP) startService(i)
        else ContextCompat.startForegroundService(this, i)
        ui.postDelayed({ pintar() }, 400)
    }

    private fun iniciar() {
        guardar()
        val faltan = mutableListOf<String>()
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            faltan += Manifest.permission.ACCESS_FINE_LOCATION
            faltan += Manifest.permission.ACCESS_COARSE_LOCATION
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            faltan += Manifest.permission.POST_NOTIFICATIONS
        }
        if (faltan.isEmpty()) servicio(TurnoService.ACTION_START)
        else requestPermissions(faltan.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(code: Int, perms: Array<out String>, res: IntArray) {
        super.onRequestPermissionsResult(code, perms, res)
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
            servicio(TurnoService.ACTION_START)
        } else {
            estado.text = "⚠️ Sin permiso de ubicación no se puede compartir el camión."
        }
    }

    private fun pintar() {
        val on = activo()
        btnTurno.text = if (on) "Terminar turno" else "Iniciar turno"
        (btnTurno.background as GradientDrawable).setColor(Color.parseColor(if (on) "#b91c1c" else "#0f766e"))
        btnSentido.visibility = if (on) View.VISIBLE else View.GONE
        spRuta.isEnabled = !on; spDestino.isEnabled = !on; spFin.isEnabled = !on

        val pm = getSystemService(PowerManager::class.java)
        btnBateria.visibility = if (pm.isIgnoringBatteryOptimizations(packageName)) View.GONE else View.VISIBLE

        estado.text = if (!on) {
            prefs.getString("error", null)?.let { "⚠️ $it" } ?: "Turno apagado."
        } else {
            val ult = prefs.getLong("ultimoEnvio", 0)
            val cuando = if (ult == 0L) "esperando GPS…"
                else "último envío " + DateUtils.getRelativeTimeSpanString(ult, System.currentTimeMillis(), DateUtils.SECOND_IN_MILLIS)
            val err = prefs.getString("error", null)?.let { "\n⚠️ $it" } ?: ""
            "🟢 En vivo: ${prefs.getString("ruta", "")} → ${prefs.getString("destino", "")}\n" +
                "${prefs.getString("modo", "Buscando GPS")} · $cuando$err"
        }
    }

    override fun onResume() { super.onResume(); ui.post(refrescar) }
    override fun onPause() { super.onPause(); ui.removeCallbacks(refrescar) }
}
