package com.compoundascend.cartera.avisos;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Todo lo que esta función guarda en el teléfono, en un solo bloque que se cifra entero (ver
 * AlmacenCifrado). De lo descartado por el filtro no hay nada acá.
 */
final class EstadoAvisos {

    private static final int VERSION = 1;

    /** La huella de un aviso ya mandado, para no repetirlo. No guarda el texto. */
    static final class Huella {

        final String hash;
        /** El lugar en la barra, también como hash. */
        final String lugar;
        final long cuando;
        final long visto;

        Huella(String hash, String lugar, long cuando, long visto) {
            this.hash = hash;
            this.lugar = lugar;
            this.cuando = cuando;
            this.visto = visto;
        }
    }

    /** La persona aceptó la explicación destacada. */
    boolean aceptado;
    /** Vacía = apagado. */
    String llave = "";
    /** El id de la llave en el servidor, para poder revocar solo esta. No es secreto. */
    String llaveId = "";
    /** El id de la cuenta que aceptó: si entra otra, se borra todo. */
    String cuenta = "";
    Set<String> apps = new LinkedHashSet<>();
    long encendidoDesde;
    /** Último aviso que CARTERA+ recibió, y qué contestó el servidor la última vez. */
    long ultimoEnvio;
    String ultimoResultado = "";
    /** Cuándo se borró por última vez un aviso sin poder mandarlo (venció o no cupo); 0 = nunca. */
    long ultimaPerdida;
    /** Respuestas «llave inválida» seguidas, y cuándo fue la primera. */
    int rechazos;
    long primerRechazo;
    List<PagoEnCola> cola = new ArrayList<>();
    List<Huella> huellas = new ArrayList<>();

    boolean encendido() {
        return aceptado && !llave.isEmpty();
    }

    byte[] aBytes() {
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            DataOutputStream out = new DataOutputStream(bytes);
            out.writeInt(VERSION);
            out.writeBoolean(aceptado);
            out.writeUTF(llave);
            out.writeUTF(llaveId);
            out.writeUTF(cuenta);
            out.writeInt(apps.size());
            for (String app : apps) out.writeUTF(app);
            out.writeLong(encendidoDesde);
            out.writeLong(ultimoEnvio);
            out.writeUTF(ultimoResultado);
            out.writeLong(ultimaPerdida);
            out.writeInt(rechazos);
            out.writeLong(primerRechazo);
            out.writeInt(cola.size());
            for (PagoEnCola p : cola) {
                out.writeUTF(p.id);
                out.writeUTF(p.app);
                out.writeUTF(p.titulo);
                out.writeUTF(p.subtitulo);
                out.writeUTF(p.texto);
                out.writeLong(p.cuando);
                out.writeLong(p.vence);
            }
            out.writeInt(huellas.size());
            for (Huella h : huellas) {
                out.writeUTF(h.hash);
                out.writeUTF(h.lugar);
                out.writeLong(h.cuando);
                out.writeLong(h.visto);
            }
            return bytes.toByteArray();
        } catch (IOException imposible) {
            throw new IllegalStateException("escritura en memoria");
        }
    }

    /** Lo que no se entiende (otra versión, bytes rotos) cuenta como apagado. */
    static EstadoAvisos deBytes(byte[] datos) {
        EstadoAvisos e = new EstadoAvisos();
        if (datos == null) return e;
        try {
            DataInputStream in = new DataInputStream(new ByteArrayInputStream(datos));
            if (in.readInt() != VERSION) return new EstadoAvisos();
            e.aceptado = in.readBoolean();
            e.llave = in.readUTF();
            e.llaveId = in.readUTF();
            e.cuenta = in.readUTF();
            for (int i = in.readInt(); i > 0; i--) e.apps.add(in.readUTF());
            e.encendidoDesde = in.readLong();
            e.ultimoEnvio = in.readLong();
            e.ultimoResultado = in.readUTF();
            e.ultimaPerdida = in.readLong();
            e.rechazos = in.readInt();
            e.primerRechazo = in.readLong();
            for (int i = in.readInt(); i > 0; i--) {
                e.cola.add(
                    new PagoEnCola(
                        in.readUTF(), in.readUTF(), in.readUTF(), in.readUTF(), in.readUTF(),
                        in.readLong(), in.readLong()
                    )
                );
            }
            for (int i = in.readInt(); i > 0; i--) {
                e.huellas.add(new Huella(in.readUTF(), in.readUTF(), in.readLong(), in.readLong()));
            }
            return e;
        } catch (IOException roto) {
            return new EstadoAvisos();
        }
    }
}
