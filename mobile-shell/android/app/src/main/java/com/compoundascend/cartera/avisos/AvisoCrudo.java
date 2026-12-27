package com.compoundascend.cartera.avisos;

/** Lo que se lee de una notificación de una app elegida. Vive en memoria mientras se decide. */
public final class AvisoCrudo {

    /** Tope de lectura: un aviso de pago es corto, y así el filtro no recorre textos enormes. */
    static final int MAX_LEIDO = 2000;

    public final String titulo;
    public final String subtitulo;
    public final String texto;
    /** Cuándo pasó, según la app que avisó (ms). */
    public final long cuando;
    /** El lugar que ocupa en la barra: si se publica otra vez, es el mismo. */
    public final String clave;
    public final boolean esConversacion;
    /** El renglón que Android arma para juntar varias notificaciones: repite lo que ya llegó. */
    public final boolean esResumenDeGrupo;

    public AvisoCrudo(
        CharSequence titulo,
        CharSequence subtitulo,
        CharSequence texto,
        long cuando,
        String clave,
        boolean esConversacion,
        boolean esResumenDeGrupo
    ) {
        this.titulo = cortar(titulo, MAX_LEIDO);
        this.subtitulo = cortar(subtitulo, MAX_LEIDO);
        this.texto = cortar(texto, MAX_LEIDO);
        this.cuando = cuando;
        this.clave = clave == null ? "" : clave;
        this.esConversacion = esConversacion;
        this.esResumenDeGrupo = esResumenDeGrupo;
    }

    static String cortar(CharSequence s, int max) {
        if (s == null) return "";
        String t = s.toString().trim();
        return t.length() <= max ? t : t.substring(0, max);
    }
}
