package com.compoundascend.cartera.avisos;

import android.app.ActivityManager;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;

import androidx.core.app.NotificationManagerCompat;

import com.compoundascend.cartera.BuildConfig;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Lo que comparten el servicio que escucha, el envío y el plugin: un solo núcleo por proceso. */
final class Avisos {

    private static final int TRABAJO_ENVIO = 7107;
    private static final long PRIMER_REINTENTO_MS = 30_000;

    private static NucleoAvisos nucleo;

    private Avisos() {}

    static synchronized NucleoAvisos nucleo(Context ctx) {
        if (nucleo == null) nucleo = new NucleoAvisos(new AlmacenCifrado(ctx));
        return nucleo;
    }

    /** Android no deja leer notificaciones en teléfonos con poca memoria y Android 10 o anterior. */
    static boolean telefonoCompatible(Context ctx) {
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.Q) return true;
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        return am == null || !am.isLowRamDevice();
    }

    static ComponentName servicio(Context ctx) {
        return new ComponentName(ctx, AvisosListener.class);
    }

    static boolean tieneAcceso(Context ctx) {
        return NotificationManagerCompat.getEnabledListenerPackages(ctx).contains(ctx.getPackageName());
    }

    /**
     * Programa el envío para cuando haya red. JobScheduler es del sistema: no depende de los
     * servicios de Google. Si falla, el sistema espera cada vez más entre un intento y otro.
     */
    static void programarEnvio(Context ctx) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null) return;
        js.schedule(
            new JobInfo.Builder(TRABAJO_ENVIO, new ComponentName(ctx, AvisosJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(PRIMER_REINTENTO_MS, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build()
        );
    }

    static void cancelarEnvio(Context ctx) {
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(TRABAJO_ENVIO);
    }

    static String nombreDeLaApp(Context ctx, String paquete) {
        PackageManager pm = ctx.getPackageManager();
        try {
            ApplicationInfo info = pm.getApplicationInfo(paquete, 0);
            return pm.getApplicationLabel(info).toString();
        } catch (PackageManager.NameNotFoundException e) {
            return paquete;
        }
    }

    /**
     * Las apps que pueden ser la de mensajes de texto. En el build de Google Play no se ofrecen: su
     * política no permite sacar datos de los SMS por otro camino (ver README, «Pagos por notificación»).
     */
    static Set<String> appsDeSms(Context ctx) {
        Set<String> out = new HashSet<>();
        List<ResolveInfo> receptores = ctx
            .getPackageManager()
            .queryBroadcastReceivers(new Intent("android.provider.Telephony.SMS_DELIVER"), 0);
        for (ResolveInfo r : receptores) out.add(r.activityInfo.packageName);
        return out;
    }

    static boolean admiteMensajes() {
        return BuildConfig.AVISOS_MENSAJES;
    }
}
