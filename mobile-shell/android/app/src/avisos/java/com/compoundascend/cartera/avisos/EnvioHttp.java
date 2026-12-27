package com.compoundascend.cartera.avisos;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * El único lugar que habla con el servidor. La dirección es fija (la pone el build), no se siguen
 * redirecciones —la llave no viaja a otro dominio— y no se escribe nada en Logcat.
 */
final class EnvioHttp implements NucleoAvisos.Envio {

    private static final int TOPE_MS = 15_000;
    private static final int MAX_RESPUESTA = 4096;
    private static final Pattern ESTADO = Pattern.compile("\"estado\"\\s*:\\s*\"([a-z-]{1,40})\"");

    private final String direccion;

    EnvioHttp(String direccion) {
        this.direccion = direccion;
    }

    @Override
    public NucleoAvisos.Respuesta enviar(String llave, PagoEnCola pago) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(direccion).openConnection();
        try {
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(TOPE_MS);
            c.setReadTimeout(TOPE_MS);
            c.setUseCaches(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Authorization", "Bearer " + llave);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            c.setRequestProperty("Accept", "application/json");
            byte[] cuerpo = pago.cuerpoJson().getBytes(StandardCharsets.UTF_8);
            try (OutputStream out = c.getOutputStream()) {
                out.write(cuerpo);
            }
            int codigo = c.getResponseCode();
            return new NucleoAvisos.Respuesta(codigo, codigo == 200 ? estadoDe(c.getInputStream()) : "");
        } finally {
            c.disconnect();
        }
    }

    private static String estadoDe(InputStream in) throws IOException {
        try (InputStream entrada = in) {
            byte[] b = new byte[MAX_RESPUESTA];
            int total = 0;
            int n;
            while (total < b.length && (n = entrada.read(b, total, b.length - total)) > 0) total += n;
            Matcher m = ESTADO.matcher(new String(b, 0, total, StandardCharsets.UTF_8));
            return m.find() ? m.group(1) : "";
        }
    }
}
