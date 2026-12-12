package mx.gaabomx.binnirutas;

import android.graphics.Color;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Pantalla de borde a borde (Android 15+). Barras transparentes con iconos claros;
        // Capacitor deja la página fuera de las barras (adjustMarginsForEdgeToEdge).
        EdgeToEdge.enable(this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT));
        super.onCreate(savedInstanceState);

        // Si Android cierra el motor de la página (poca memoria, el mapa 3D pesa), por defecto
        // se cierra TODA la app. En vez de eso, se quita esa vista muerta (Capacitor la destruye al cerrar) y se vuelve a abrir;
        // la página detecta el cierre y abre la versión plana (2D), que es más ligera.
        if (bridge != null) {
            bridge.addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    try {
                        ViewGroup parent = (ViewGroup) view.getParent();
                        if (parent != null) parent.removeView(view);
                    } catch (Exception ignored) {}
                    runOnUiThread(MainActivity.this::recreate);
                    return true;
                }
            });
        }
    }
}
