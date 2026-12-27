package com.compoundascend.cartera.avisos;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Puente entre la pantalla de /m y la lectura de avisos de pago. La llave entra por `encender` y no
 * vuelve a salir: ningún método la devuelve, ni devuelve el texto de un aviso.
 */
@CapacitorPlugin(name = "AvisosDePago")
public class AvisosPlugin extends Plugin {

    @PluginMethod
    public void estado(PluginCall call) {
        call.resolve(estadoActual());
    }

    /** La persona aceptó la explicación. Sin esto no se abre la pantalla del sistema ni se enciende. */
    @PluginMethod
    public void aceptar(PluginCall call) {
        if (nucleo().aceptar(call.getString("cuenta"))) call.resolve(estadoActual());
        else call.reject("no-guardo");
    }

    @PluginMethod
    public void abrirAcceso(PluginCall call) {
        // Con el acceso ya dado se abre siempre: es también el camino para quitarlo.
        if (!nucleo().resumen().aceptado && !Avisos.tieneAcceso(getContext())) {
            call.reject("sin-aceptar");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent directo = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
            directo.putExtra(
                Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                Avisos.servicio(getContext()).flattenToString()
            );
            if (abrir(directo)) {
                call.resolve();
                return;
            }
        }
        if (abrir(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) || abrir(new Intent(Settings.ACTION_SETTINGS))) {
            call.resolve();
        } else {
            call.reject("sin-ajustes");
        }
    }

    /** Las apps del teléfono que se pueden abrir, para elegir. Se quedan en la pantalla. */
    @PluginMethod
    public void apps(PluginCall call) {
        if (!nucleo().resumen().aceptado) {
            call.reject("sin-aceptar");
            return;
        }
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        Intent lanzables = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        List<ResolveInfo> encontradas = pm.queryIntentActivities(lanzables, 0);
        Set<String> sms = Avisos.appsDeSms(ctx);
        Set<String> vistas = new HashSet<>();
        vistas.add(ctx.getPackageName());
        JSArray apps = new JSArray();
        for (ResolveInfo r : encontradas) {
            String id = r.activityInfo.packageName;
            if (!vistas.add(id) || (sms.contains(id) && !Avisos.admiteMensajes())) continue;
            JSObject app = new JSObject();
            app.put("id", id);
            app.put("nombre", r.loadLabel(pm).toString());
            app.put("mensajes", sms.contains(id));
            apps.put(app);
        }
        JSObject out = new JSObject();
        out.put("apps", apps);
        call.resolve(out);
    }

    @PluginMethod
    public void guardarApps(PluginCall call) {
        JSArray pedidas = call.getArray("apps");
        if (pedidas == null) {
            call.reject("sin-apps");
            return;
        }
        try {
            List<String> apps = pedidas.toList();
            if (!Avisos.admiteMensajes()) apps.removeAll(Avisos.appsDeSms(getContext()));
            if (nucleo().guardarApps(apps)) call.resolve(estadoActual());
            else call.reject("no-guardo");
        } catch (JSONException | ClassCastException e) {
            call.reject("sin-apps");
        }
    }

    @PluginMethod
    public void encender(PluginCall call) {
        boolean ok = nucleo().encender(
            call.getString("llave"),
            call.getString("llaveId"),
            System.currentTimeMillis()
        );
        if (ok) call.resolve(estadoActual());
        else call.reject("no-guardo");
    }

    /** Apagar, cerrar sesión o cambiar de cuenta: borra la llave, la cola, las apps y la aceptación. */
    @PluginMethod
    public void apagar(PluginCall call) {
        nucleo().apagar();
        Avisos.cancelarEnvio(getContext());
        call.resolve(estadoActual());
    }

    /** Al abrir la app: si lo encendió otra cuenta, o la bandera se apagó, lo mismo que `apagar`. */
    @PluginMethod
    public void cuidar(PluginCall call) {
        String cuenta = call.getString("cuenta");
        // Sin los dos datos no se decide nada: borrar por un llamado incompleto sería peor.
        if (cuenta != null && call.getBoolean("vigente") != null) {
            if (nucleo().cuidar(cuenta, call.getBoolean("vigente"))) Avisos.cancelarEnvio(getContext());
        }
        call.resolve(estadoActual());
    }

    private NucleoAvisos nucleo() {
        return Avisos.nucleo(getContext());
    }

    private boolean abrir(Intent intent) {
        try {
            getActivity().startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    private JSObject estadoActual() {
        Context ctx = getContext();
        NucleoAvisos.Resumen r = nucleo().resumen();
        JSObject o = new JSObject();
        o.put("disponible", Avisos.telefonoCompatible(ctx));
        o.put("acceso", Avisos.tieneAcceso(ctx));
        o.put("aceptado", r.aceptado);
        o.put("encendido", r.encendido);
        o.put("llaveId", r.llaveId);
        o.put("cuenta", r.cuenta);
        o.put("apps", new JSArray(r.apps));
        o.put("encendidoDesde", r.encendidoDesde);
        o.put("ultimoEnvio", r.ultimoEnvio);
        o.put("ultimoResultado", r.ultimoResultado);
        o.put("ultimaPerdida", r.ultimaPerdida);
        o.put("pendientes", r.pendientes);
        o.put("admiteMensajes", Avisos.admiteMensajes());
        return o;
    }
}
