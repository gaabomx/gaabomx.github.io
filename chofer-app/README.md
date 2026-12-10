# BinniRutas Chofer (Android)

App nativa en Kotlin para que los choferes compartan la ubicación del camión
mientras están en turno. Paquete `mx.gaabomx.binnirutas.chofer`: separada de la
app de pasajeros (`binni-app/`), que **no** pide ubicación en segundo plano.

- Pantalla: ruta (de `binnibus/routes.js`), letrero/destino, hora de apagado
  automático (22:00 por defecto), Iniciar / Terminar turno.
- `TurnoService`: servicio en primer plano (tipo `location`) con notificación fija
  y `FusedLocationProviderClient`.
  - En movimiento: alta precisión cada 10 s, `setMaxUpdateDelayMillis(20 s)`.
  - Parado más de 60 s (no sale de un radio de 30 m): balanceado cada 45 s.
    Vuelve a movimiento al pasar de ~9 km/h o alejarse más de 60 m.
  - Latido cada 30 s: si van 50 s sin enviar, reenvía la última posición
    (bb_buses_vivos solo muestra lo visto en los últimos 90 s).
  - Se reanuda solo tras reiniciar el celular o actualizar la app.
- Envía a `rpc/bb_bus_ping` de Supabase con la llave publishable de
  `binnibus/index.html`: `{p_sesion, p_ruta, p_destino, p_lat, p_lon, p_vel (km/h), p_activo}`.
  `p_sesion` es un UUID fijo por celular. Al terminar manda `p_activo:false`.
  El servidor ignora los pings fuera del horario de `bb_horario_ok()`.

## Letreros

`app/src/main/assets/rutas.json` lo genera `scripts/rutas.mjs` (también en cada build):
usa los mismos nombres de destino que el mapa de pasajeros (OSM vía
`bb_rutas_todas`, luego `stops.js`, luego el recorrido de `routes.js`), para que el
camión quede pegado a su recorrido. Siempre hay opción «Otro (escribir)…».

## Compilar

GitHub Actions: `.github/workflows/chofer-apk.yml` (AGP 8.9.1, Gradle 8.11.1,
compileSdk 36, minSdk 24). En `main` publica el APK firmado en la rama
`chofer-build`:

    https://raw.githubusercontent.com/gaabomx/gaabomx.github.io/chofer-build/binnirutas-chofer.apk

La página de descarga para los choferes es `binnibus/chofer.html`.

### Llave de firma

Secretos del repositorio (Settings → Secrets and variables → Actions):

- `CHOFER_KEYSTORE_B64`: el `.keystore` en base64 (`base64 -w0 chofer.keystore`)
- `CHOFER_KEYSTORE_PASS`: su contraseña (alias `chofer`, misma contraseña para la llave)

Crear una (solo la primera vez):

    keytool -genkeypair -storetype PKCS12 -keystore chofer.keystore -alias chofer \
      -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=BinniRutas Chofer, C=MX"

Guarda una copia del keystore fuera del repo. Si se cambia la llave, Android no
deja actualizar encima: hay que desinstalar e instalar de nuevo en cada celular.
