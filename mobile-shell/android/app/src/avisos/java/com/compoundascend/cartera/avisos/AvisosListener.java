package com.compoundascend.cartera.avisos;

import android.app.Notification;
import android.content.Context;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Recibe las notificaciones del teléfono. Android avisa de todas; acá, primero se mira de qué app
 * es y, si la persona no la eligió, se suelta sin leer su texto (lo garantiza NucleoAvisos: el
 * contenido se pide después de comprobar la lista).
 *
 * No escribe nada en Logcat, ni siquiera los descartes.
 */
public class AvisosListener extends NotificationListenerService {

    private static final long UN_DIA_MS = 24L * 60 * 60 * 1000;

    /** Un hilo: respeta el orden y no demora al sistema, que llama desde el hilo principal. */
    private ExecutorService hilo;

    @Override
    public void onCreate() {
        super.onCreate();
        hilo = Executors.newSingleThreadExecutor();
    }

    @Override
    public void onDestroy() {
        hilo.shutdown();
        super.onDestroy();
    }

    /** Una notificación más vieja que esto no se recupera: su huella ya pudo haberse borrado. */
    private static final long RECUPERABLE_MS = 2 * UN_DIA_MS;

    /**
     * Al volver a conectarse (reinicio, o si el sistema había cerrado la app) se miran las que siguen en
     * la barra, por si alguna llegó en el medio, y sale lo que hubiera quedado esperando. Las que ya se
     * habían visto no se repiten: su huella las reconoce.
     */
    @Override
    public void onListenerConnected() {
        Context ctx = getApplicationContext();
        StatusBarNotification[] activas = getActiveNotifications();
        hilo.execute(() -> {
            long ahora = System.currentTimeMillis();
            if (activas != null) {
                for (StatusBarNotification sbn : activas) {
                    if (sbn != null && ahora - sbn.getPostTime() < RECUPERABLE_MS) procesar(ctx, sbn);
                }
            }
            if (Avisos.nucleo(ctx).resumen().pendientes > 0) Avisos.programarEnvio(ctx);
        });
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        Context ctx = getApplicationContext();
        hilo.execute(() -> procesar(ctx, sbn));
    }

    private static void procesar(Context ctx, StatusBarNotification sbn) {
        String paquete = sbn.getPackageName();
        NucleoAvisos nucleo = Avisos.nucleo(ctx);
        if (!nucleo.interesa(paquete)) return;
        // Lo que ya estaba en la barra antes de encenderlo no se lee.
        if (sbn.getPostTime() < nucleo.resumen().encendidoDesde) return;
        NucleoAvisos.Recibo recibo = nucleo.recibir(
            paquete,
            // El nombre cambia con el idioma («Billetera de Google»); el paquete no.
            AvisoCrudo.cortar(Avisos.nombreDeLaApp(ctx, paquete), 40) + " " + paquete,
            () -> leer(sbn),
            System.currentTimeMillis()
        );
        if (recibo == NucleoAvisos.Recibo.EN_COLA) Avisos.programarEnvio(ctx);
    }

    /** Título, subtítulo y texto. De una conversación, solo el último mensaje (EXTRA_TEXT). */
    private static AvisoCrudo leer(StatusBarNotification sbn) {
        Notification n = sbn.getNotification();
        if (n == null || n.extras == null) return null;
        Bundle x = n.extras;
        String plantilla = x.getString(Notification.EXTRA_TEMPLATE, "");
        boolean conversacion = Notification.CATEGORY_MESSAGE.equals(n.category) || plantilla.endsWith("MessagingStyle");
        CharSequence texto = x.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence largo = conversacion ? null : x.getCharSequence(Notification.EXTRA_BIG_TEXT);
        boolean horaCreible = n.when > 0 && Math.abs(sbn.getPostTime() - n.when) < UN_DIA_MS;
        return new AvisoCrudo(
            x.getCharSequence(Notification.EXTRA_TITLE),
            x.getCharSequence(Notification.EXTRA_SUB_TEXT),
            largo != null && largo.length() > 0 ? largo : texto,
            horaCreible ? n.when : sbn.getPostTime(),
            sbn.getKey(),
            conversacion,
            (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0
        );
    }
}
