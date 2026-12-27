package com.compoundascend.cartera.avisos;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.Context;

import com.compoundascend.cartera.BuildConfig;

/** Manda la cola cuando hay red. Si no se pudo, el sistema lo vuelve a intentar más tarde. */
public class AvisosJob extends JobService {

    @Override
    public boolean onStartJob(JobParameters params) {
        Context ctx = getApplicationContext();
        // Si la persona le quitó el acceso, lo que esperaba no sale. Si lo vuelve a dar, AvisosListener
        // lo programa de nuevo.
        if (!Avisos.tieneAcceso(ctx)) {
            Avisos.nucleo(ctx).limpiar(System.currentTimeMillis());
            return false;
        }
        new Thread(() -> {
            NucleoAvisos.Corrida fin = Avisos.nucleo(ctx).enviarPendientes(
                new EnvioHttp(BuildConfig.AVISOS_URL),
                System::currentTimeMillis
            );
            jobFinished(params, fin == NucleoAvisos.Corrida.REINTENTAR);
        }, "avisos-envio").start();
        return true;
    }

    /** Se cortó la red a mitad de camino: que lo reprograme. Lo no confirmado sigue en la cola. */
    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
