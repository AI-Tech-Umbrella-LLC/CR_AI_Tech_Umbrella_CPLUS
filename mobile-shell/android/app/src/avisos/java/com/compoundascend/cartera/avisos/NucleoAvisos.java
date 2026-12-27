package com.compoundascend.cartera.avisos;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * La lógica de los avisos de pago: qué se acepta, qué se repite, qué se manda y cuándo se borra.
 * Sin Android: el almacén y el envío entran por interfaz, y así se prueba en la JVM.
 *
 * Nada de esta clase escribe en Logcat.
 */
public final class NucleoAvisos {

    /** Dónde se guarda el estado. `guardar` devuelve false si no se pudo cifrar o escribir. */
    public interface Almacen {
        byte[] leer();
        boolean guardar(byte[] datos);
        void borrar();
    }

    /** El contenido se pide recién cuando la app está en la lista. */
    public interface Lector {
        AvisoCrudo leer();
    }

    public interface Envio {
        /** Lanza IOException si no hubo respuesta. */
        Respuesta enviar(String llave, PagoEnCola pago) throws IOException;
    }

    public static final class Respuesta {

        final int codigo;
        /** `estado` del cuerpo, o vacío si no vino. */
        final String estado;

        public Respuesta(int codigo, String estado) {
            this.codigo = codigo;
            this.estado = estado == null ? "" : estado;
        }
    }

    public enum Recibo {
        IGNORADO,
        DESCARTADO,
        REPETIDO,
        EN_COLA
    }

    public enum Corrida {
        TERMINADA,
        REINTENTAR
    }

    /** Foto del estado para la pantalla. Nunca trae la llave ni el texto de un aviso. */
    public static final class Resumen {

        public final boolean aceptado;
        public final boolean encendido;
        public final String llaveId;
        public final String cuenta;
        public final Set<String> apps;
        public final long encendidoDesde;
        public final long ultimoEnvio;
        public final String ultimoResultado;
        public final long ultimaPerdida;
        public final int pendientes;

        Resumen(EstadoAvisos e) {
            aceptado = e.aceptado;
            encendido = e.encendido();
            llaveId = e.llaveId;
            cuenta = e.cuenta;
            apps = new LinkedHashSet<>(e.apps);
            encendidoDesde = e.encendidoDesde;
            ultimoEnvio = e.ultimoEnvio;
            ultimoResultado = e.ultimoResultado;
            ultimaPerdida = e.ultimaPerdida;
            pendientes = e.cola.size();
        }
    }

    static final long VENCE_MS = 3L * 24 * 60 * 60 * 1000;
    static final int MAX_COLA = 50;
    static final int MAX_HUELLAS = 200;
    static final int MAX_APPS = 30;
    /** El mismo texto en el mismo lugar de la barra, dentro de este plazo, es una republicación. */
    static final long REPETIDA_MS = 2L * 60 * 1000;

    /**
     * Un 401 suelto puede ser un tropiezo del servidor (no pudo buscar la llave). Recién se da por
     * revocada si se repite, y con tiempo en el medio.
     */
    static final int RECHAZOS_PARA_DESCONECTAR = 3;
    static final long RECHAZOS_EN_MS = 60L * 60 * 1000;
    /** Con tantas fallas seguidas se deja para después, en vez de probar toda la cola. */
    static final int FALLAS_POR_CORRIDA = 3;

    public static final String RESULTADO_LLAVE = "llave-revocada";
    public static final String RESULTADO_SIN_PLAN = "sin-plan";
    public static final String RESULTADO_APAGADO = "desactivado";
    public static final String RESULTADO_NO_LEIDO = "no-leido";
    public static final String RESULTADO_RECIBIDO = "recibido";

    /** Billeteras: su aviso trae comercio y monto, sin decir «compra» ni «pago». */
    private static final Set<String> BILLETERAS = new HashSet<>(
        Arrays.asList("com.google.android.apps.walletnfcrel", "com.samsung.android.spay", "com.huawei.wallet")
    );

    private final Almacen almacen;
    private final Object cerrojo = new Object();
    private final Object envioEnCurso = new Object();
    private EstadoAvisos estado;
    /** Sube al apagar: lo que estaba saliendo en ese momento ya no toca el estado nuevo. */
    private int generacion;

    public NucleoAvisos(Almacen almacen) {
        this.almacen = almacen;
        this.estado = EstadoAvisos.deBytes(almacen.leer());
    }

    public Resumen resumen() {
        synchronized (cerrojo) {
            return new Resumen(estado);
        }
    }

    /**
     * La persona tocó «Aceptar» en la explicación. Se guarda qué cuenta fue: si después entra otra
     * en este teléfono, la app lo ve y borra todo (la aceptación es de una persona).
     */
    public boolean aceptar(String cuenta) {
        synchronized (cerrojo) {
            if (cuenta == null || cuenta.isEmpty()) return false;
            estado.aceptado = true;
            estado.cuenta = cuenta;
            return persistir();
        }
    }

    public boolean guardarApps(Collection<String> apps) {
        synchronized (cerrojo) {
            if (!estado.aceptado) return false;
            Set<String> limpias = new LinkedHashSet<>();
            for (String app : apps) {
                if (app != null && !app.isEmpty() && app.length() <= 255 && limpias.size() < MAX_APPS) limpias.add(app);
            }
            estado.apps = limpias;
            return persistir();
        }
    }

    /** Guarda la llave y empieza. Sin la explicación aceptada, no enciende. */
    public boolean encender(String llave, String llaveId, long ahora) {
        synchronized (cerrojo) {
            if (!estado.aceptado || llave == null || !llave.matches("cpw_[A-Za-z0-9_-]{20,190}")) return false;
            estado.llave = llave;
            estado.llaveId = llaveId == null ? "" : llaveId;
            estado.encendidoDesde = ahora;
            estado.ultimoEnvio = 0;
            estado.ultimoResultado = "";
            estado.ultimaPerdida = 0;
            estado.rechazos = 0;
            generacion++;
            if (persistir()) return true;
            // Sin poder cifrarla no se guarda: queda apagado en vez de a medias.
            borrarTodo();
            return false;
        }
    }

    /** Apagar, cerrar sesión o cambiar de cuenta: se borran la llave, la cola y la lista. */
    public void apagar() {
        synchronized (cerrojo) {
            borrarTodo();
        }
    }

    /**
     * Al abrir la app con sesión: si lo aceptó otra cuenta, o la función ya no está vigente, se borra.
     *
     * @return true si borró.
     */
    public boolean cuidar(String cuenta, boolean vigente) {
        synchronized (cerrojo) {
            if (estado.cuenta.isEmpty() || (vigente && estado.cuenta.equals(cuenta))) return false;
            borrarTodo();
            return true;
        }
    }

    /** ¿Está encendido y la persona eligió esta app? Solo mira el nombre del paquete. */
    public boolean interesa(String paquete) {
        synchronized (cerrojo) {
            return estado.encendido() && estado.apps.contains(paquete);
        }
    }

    public Recibo recibir(String paquete, String nombreDeLaApp, Lector lector, long ahora) {
        synchronized (cerrojo) {
            // Antes de pedir el contenido: de una app que no está en la lista no se lee nada.
            if (!interesa(paquete)) return Recibo.IGNORADO;
            AvisoCrudo aviso = lector.leer();
            if (aviso == null || aviso.esResumenDeGrupo) return Recibo.IGNORADO;
            if (FiltroAvisos.evaluar(aviso, BILLETERAS.contains(paquete)) != FiltroAvisos.Veredicto.PAGO) {
                return Recibo.DESCARTADO;
            }
            String hash = sha256(
                paquete + "\n" + FiltroAvisos.normalizar(aviso.titulo) + "\n" + FiltroAvisos.normalizar(aviso.texto)
            );
            String lugar = sha256(aviso.clave);
            podar(ahora);
            for (EstadoAvisos.Huella h : estado.huellas) {
                if (!h.hash.equals(hash)) continue;
                boolean republicada = h.lugar.equals(lugar) && Math.abs(ahora - h.visto) < REPETIDA_MS;
                if (h.cuando == aviso.cuando || republicada) return Recibo.REPETIDO;
            }
            estado.huellas.add(new EstadoAvisos.Huella(hash, lugar, aviso.cuando, ahora));
            while (estado.huellas.size() > MAX_HUELLAS) estado.huellas.remove(0);
            estado.cola.add(
                new PagoEnCola(
                    UUID.randomUUID().toString(), nombreDeLaApp, aviso.titulo, aviso.subtitulo, aviso.texto,
                    aviso.cuando, ahora + VENCE_MS
                )
            );
            while (estado.cola.size() > MAX_COLA) {
                estado.cola.remove(0);
                estado.ultimaPerdida = ahora;
            }
            persistir();
            return Recibo.EN_COLA;
        }
    }

    /**
     * Manda lo que espera, de a uno y en orden. REINTENTAR = quedó algo: sin red, o el servidor no pudo.
     * Un aviso que el servidor no logra procesar no frena a los que vienen atrás.
     */
    public Corrida enviarPendientes(Envio envio, Reloj reloj) {
        synchronized (envioEnCurso) {
            Set<String> saltados = new HashSet<>();
            while (true) {
                PagoEnCola pago = null;
                String llave;
                int mia;
                synchronized (cerrojo) {
                    if (podar(reloj.ahora())) persistir();
                    if (!estado.encendido()) return Corrida.TERMINADA;
                    for (PagoEnCola p : estado.cola) {
                        if (!saltados.contains(p.id)) {
                            pago = p;
                            break;
                        }
                    }
                    if (pago == null) return saltados.isEmpty() ? Corrida.TERMINADA : Corrida.REINTENTAR;
                    llave = estado.llave;
                    mia = generacion;
                }
                Respuesta r;
                try {
                    r = envio.enviar(llave, pago);
                } catch (IOException sinRed) {
                    return Corrida.REINTENTAR;
                }
                synchronized (cerrojo) {
                    if (mia != generacion) continue;
                    if (r.codigo == 401) return rechazada(reloj.ahora());
                    if (r.codigo == 429) return Corrida.REINTENTAR;
                    boolean entendida = (r.codigo == 200 && !r.estado.isEmpty()) || r.codigo == 400 || r.codigo == 413 || r.codigo == 422;
                    if (!entendida) {
                        saltados.add(pago.id);
                        if (saltados.size() >= FALLAS_POR_CORRIDA) return Corrida.REINTENTAR;
                        continue;
                    }
                    estado.rechazos = 0;
                    String resultado = traducir(r);
                    // Si CARTERA+ no los va a anotar, no se siguen mandando. Va antes de quitar este de la
                    // cola: tampoco se anotó, y se tiene que saber.
                    if (resultado.equals(RESULTADO_SIN_PLAN) || resultado.equals(RESULTADO_APAGADO)) {
                        desconectar(resultado, reloj.ahora());
                        return Corrida.TERMINADA;
                    }
                    quitar(pago.id);
                    estado.ultimoResultado = resultado;
                    if (resultado.equals(RESULTADO_RECIBIDO)) estado.ultimoEnvio = reloj.ahora();
                    persistir();
                }
            }
        }
    }

    private Corrida rechazada(long ahora) {
        if (estado.rechazos == 0) estado.primerRechazo = ahora;
        estado.rechazos++;
        if (estado.rechazos >= RECHAZOS_PARA_DESCONECTAR && ahora - estado.primerRechazo >= RECHAZOS_EN_MS) {
            desconectar(RESULTADO_LLAVE, ahora);
            return Corrida.TERMINADA;
        }
        persistir();
        return Corrida.REINTENTAR;
    }

    /** Borra lo vencido, también cuando no se puede mandar (la persona le quitó el acceso). */
    public void limpiar(long ahora) {
        synchronized (cerrojo) {
            if (podar(ahora)) persistir();
        }
    }

    public interface Reloj {
        long ahora();
    }

    private static String traducir(Respuesta r) {
        if (r.codigo != 200) return RESULTADO_NO_LEIDO;
        switch (r.estado) {
            case "sin-plan":
                return RESULTADO_SIN_PLAN;
            case "desactivado":
                return RESULTADO_APAGADO;
            case "registrado":
            case "por-revisar":
            case "duplicado":
            case "monto-pendiente":
                return RESULTADO_RECIBIDO;
            default:
                // «descartado», «sin-monto», «invalido»: llegó, pero no se pudo leer como un pago.
                return RESULTADO_NO_LEIDO;
        }
    }

    /**
     * La llave ya no vale o la cuenta ya no lo admite: se borran la llave, la cola y las huellas.
     * Quedan las apps, para reconectar sin elegirlas otra vez, y el id, para revocar la llave vieja.
     */
    private void desconectar(String motivo, long ahora) {
        EstadoAvisos nuevo = new EstadoAvisos();
        nuevo.aceptado = estado.aceptado;
        nuevo.apps = estado.apps;
        nuevo.cuenta = estado.cuenta;
        nuevo.llaveId = estado.llaveId;
        nuevo.ultimoEnvio = estado.ultimoEnvio;
        nuevo.ultimoResultado = motivo;
        nuevo.ultimaPerdida = estado.cola.isEmpty() ? estado.ultimaPerdida : ahora;
        estado = nuevo;
        generacion++;
        persistir();
    }

    private void borrarTodo() {
        estado = new EstadoAvisos();
        generacion++;
        almacen.borrar();
    }

    private boolean persistir() {
        return almacen.guardar(estado.aBytes());
    }

    private void quitar(String id) {
        for (Iterator<PagoEnCola> it = estado.cola.iterator(); it.hasNext(); ) {
            if (it.next().id.equals(id)) it.remove();
        }
    }

    /** @return true si borró algo. */
    private boolean podar(long ahora) {
        boolean cambio = false;
        for (Iterator<PagoEnCola> it = estado.cola.iterator(); it.hasNext(); ) {
            if (it.next().vence <= ahora) {
                it.remove();
                estado.ultimaPerdida = ahora;
                cambio = true;
            }
        }
        for (Iterator<EstadoAvisos.Huella> it = estado.huellas.iterator(); it.hasNext(); ) {
            if (ahora - it.next().visto > VENCE_MS) {
                it.remove();
                cambio = true;
            }
        }
        return cambio;
    }

    private static String sha256(String s) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder(64);
            for (byte x : d) b.append(String.format(Locale.ROOT, "%02x", x));
            return b.toString();
        } catch (GeneralSecurityException imposible) {
            throw new IllegalStateException("SHA-256");
        }
    }
}
