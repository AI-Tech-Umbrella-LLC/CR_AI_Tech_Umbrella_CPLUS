package com.compoundascend.cartera;

import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "MainActivity";

    /** Un intento de recuperación cada 10 s como máximo; si el renderer vuelve a morir antes, se deja caer. */
    private static final long MARGEN_RECUPERACION_MS = 10_000;

    /** Estático: sobrevive al recreate() y vive lo que viva el proceso. */
    private static long ultimaRecuperacion = 0;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Registra el puente propio del widget ANTES de super.onCreate (patrón Capacitor 7).
        registerPlugin(WidgetBridge.class);
        // Los que solo van en algunos binarios (README, «Pagos por notificación»).
        for (Class<? extends Plugin> plugin : PluginsOpcionales.TODOS) registerPlugin(plugin);
        super.onCreate(savedInstanceState);
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                return recuperarRenderer(webView, detail);
            }
        });
    }

    /**
     * Android mató el proceso que pinta el WebView (casi siempre por memoria). Capacitor
     * devuelve false por defecto y entonces Android cierra la app entera. Acá se devuelve
     * true y se recrea la Activity: el WebView muerto no se puede reutilizar, así que se
     * saca de la vista, se destruye y la Activity nueva arma uno limpio.
     *
     * Si vuelve a morir a menos de 10 s del último intento (por ejemplo, al arrancar), se
     * devuelve false y se deja caer: recrear en bucle es peor que cerrar.
     */
    private boolean recuperarRenderer(WebView webView, RenderProcessGoneDetail detail) {
        long ahora = SystemClock.elapsedRealtime();
        if (ultimaRecuperacion != 0 && ahora - ultimaRecuperacion < MARGEN_RECUPERACION_MS) {
            Log.e(TAG, "Renderer del WebView muerto otra vez en menos de 10 s; se deja caer (didCrash=" + detail.didCrash() + ")");
            return false;
        }
        ultimaRecuperacion = ahora;
        Log.w(TAG, "Renderer del WebView muerto (didCrash=" + detail.didCrash() + "); recreando la Activity");

        ViewGroup padre = (ViewGroup) webView.getParent();
        if (padre != null) padre.removeView(webView);
        webView.destroy();
        recreate();
        return true;
    }
}
