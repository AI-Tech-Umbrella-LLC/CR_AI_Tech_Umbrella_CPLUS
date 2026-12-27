package com.compoundascend.cartera.avisos;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** Un aviso que pasó el filtro y espera para salir. */
public final class PagoEnCola {

    final String id;
    final String app;
    final String titulo;
    final String subtitulo;
    final String texto;
    final long cuando;
    /** Pasada esta hora ya no se manda. */
    final long vence;

    PagoEnCola(String id, String app, String titulo, String subtitulo, String texto, long cuando, long vence) {
        this.id = id;
        this.app = AvisoCrudo.cortar(app, 120);
        this.titulo = AvisoCrudo.cortar(titulo, 160);
        this.subtitulo = AvisoCrudo.cortar(subtitulo, 160);
        this.texto = AvisoCrudo.cortar(texto, 500);
        this.cuando = cuando;
        this.vence = vence;
    }

    /** El cuerpo de `POST /api/ingest/wallet`: app, titulo, subtitulo, texto y fecha. */
    String cuerpoJson() {
        SimpleDateFormat iso = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.ROOT);
        iso.setTimeZone(TimeZone.getTimeZone("UTC"));
        return "{\"app\":" + entreComillas(app) +
            ",\"titulo\":" + entreComillas(titulo) +
            ",\"subtitulo\":" + entreComillas(subtitulo) +
            ",\"texto\":" + entreComillas(texto) +
            ",\"fecha\":" + entreComillas(iso.format(new Date(cuando))) + "}";
    }

    /** JSON escrito a mano: `org.json` es de Android y no existe en las pruebas de la JVM. */
    private static String entreComillas(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || c == 0x2028 || c == 0x2029 || Character.isSurrogate(c)) {
                b.append(String.format(Locale.ROOT, "\\u%04x", (int) c));
            } else b.append(c);
        }
        return b.append('"').toString();
    }
}
