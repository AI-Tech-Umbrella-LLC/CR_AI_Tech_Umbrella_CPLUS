package com.compoundascend.cartera.avisos;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import com.compoundascend.cartera.avisos.NucleoAvisos.Corrida;
import com.compoundascend.cartera.avisos.NucleoAvisos.Recibo;
import com.compoundascend.cartera.avisos.NucleoAvisos.Respuesta;

import org.junit.Before;
import org.junit.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Datos sintéticos: la llave, la cuenta y los comercios son de mentira. */
public class NucleoAvisosTest {

    private static final String BANCO = "com.ejemplo.banco";
    private static final String LLAVE = "cpw_LLAVE-DE-PRUEBA-no-es-real_000000";
    private static final String TEXTO = "Compra aprobada por ₡3 500 en SODA EJEMPLO";
    private static final long T0 = 1_800_000_000_000L;
    private static final long MINUTO = 60_000L;

    private static final class AlmacenDePrueba implements NucleoAvisos.Almacen {

        byte[] datos;
        boolean falla;

        @Override
        public byte[] leer() {
            return datos;
        }

        @Override
        public boolean guardar(byte[] d) {
            if (falla) return false;
            datos = d;
            return true;
        }

        @Override
        public void borrar() {
            datos = null;
        }

        String comoTexto() {
            return datos == null ? "" : new String(datos, StandardCharsets.UTF_8);
        }
    }

    private AlmacenDePrueba almacen;
    private NucleoAvisos nucleo;
    private List<PagoEnCola> mandados;

    @Before
    public void preparar() {
        almacen = new AlmacenDePrueba();
        nucleo = new NucleoAvisos(almacen);
        mandados = new ArrayList<>();
        nucleo.aceptar("cuenta-a");
        nucleo.guardarApps(Collections.singletonList(BANCO));
        assertTrue(nucleo.encender(LLAVE, "id-llave", T0));
    }

    private static AvisoCrudo aviso(String texto, long cuando) {
        return new AvisoCrudo("Banco Ejemplo", "", texto, cuando, "lugar-1", false, false);
    }

    private Recibo llega(String texto, long cuando, long ahora) {
        return nucleo.recibir(BANCO, "Banco Ejemplo", () -> aviso(texto, cuando), ahora);
    }

    private Corrida mandar(Respuesta r, long ahora) {
        return nucleo.enviarPendientes((llave, pago) -> {
            assertEquals(LLAVE, llave);
            mandados.add(pago);
            return r;
        }, () -> ahora);
    }

    private static Respuesta ok(String estado) {
        return new Respuesta(200, estado);
    }

    @Test
    public void unPagoSaleUnaVez() {
        assertEquals(Recibo.EN_COLA, llega(TEXTO, T0, T0));
        assertEquals(1, nucleo.resumen().pendientes);
        assertEquals(Corrida.TERMINADA, mandar(ok("por-revisar"), T0 + 5));
        assertEquals(Corrida.TERMINADA, mandar(ok("por-revisar"), T0 + 6));
        assertEquals(1, mandados.size());
        assertEquals(TEXTO, mandados.get(0).texto);
        assertEquals("Banco Ejemplo", mandados.get(0).app);
        assertEquals(0, nucleo.resumen().pendientes);
        assertEquals(T0 + 5, nucleo.resumen().ultimoEnvio);
        assertEquals(NucleoAvisos.RESULTADO_RECIBIDO, nucleo.resumen().ultimoResultado);
    }

    @Test
    public void deUnaAppNoElegidaNoSeLeeNada() {
        Recibo r = nucleo.recibir("com.ejemplo.otra", "Otra", () -> {
            fail("no se debía leer el contenido");
            return null;
        }, T0);
        assertEquals(Recibo.IGNORADO, r);
    }

    @Test
    public void loDescartadoNoSeGuarda() {
        byte[] antes = almacen.datos.clone();
        assertEquals(Recibo.DESCARTADO, llega("Tu código es 000000 para la compra por ₡3 500", T0, T0));
        assertEquals(Recibo.DESCARTADO, llega("Promoción: hasta ₡10 000 de descuento", T0, T0));
        assertArrayEquals(antes, almacen.datos);
        assertEquals(0, nucleo.resumen().pendientes);
    }

    @Test
    public void laMismaNotificacionPublicadaDeNuevoNoSeRepite() {
        assertEquals(Recibo.EN_COLA, llega(TEXTO, T0, T0));
        // Misma hora de la app, aunque Android la publique horas después o la app se haya reiniciado.
        assertEquals(Recibo.REPETIDO, llega(TEXTO, T0, T0 + 200 * MINUTO));
        nucleo = new NucleoAvisos(almacen);
        assertEquals(Recibo.REPETIDO, llega(TEXTO, T0, T0 + 300 * MINUTO));
        // Con otra hora, pero enseguida: también es la misma. Los espacios y tildes no la cambian.
        assertEquals(Recibo.REPETIDO, llega("Compra  aprobada por ₡3 500 en SODA EJEMPLO ", T0 + MINUTO, T0 + MINUTO));
    }

    @Test
    public void dosComprasIgualesEnMomentosDistintosSonDos() {
        assertEquals(Recibo.EN_COLA, llega(TEXTO, T0, T0));
        assertEquals(Recibo.EN_COLA, llega(TEXTO, T0 + 10 * MINUTO, T0 + 10 * MINUTO));
        assertEquals(Recibo.EN_COLA, llega(TEXTO.replace("SODA", "CAFE"), T0, T0 + 1000));
        // Y también enseguida, si Android las muestra como dos notificaciones distintas.
        AvisoCrudo otra = new AvisoCrudo("Banco Ejemplo", "", TEXTO, T0 + 10 * MINUTO + 5000, "lugar-9", false, false);
        assertEquals(Recibo.EN_COLA, nucleo.recibir(BANCO, "Banco", () -> otra, T0 + 10 * MINUTO + 5000));
    }

    @Test
    public void elResumenDelGrupoSeIgnora() {
        assertEquals(Recibo.EN_COLA, llega(TEXTO, T0, T0));
        AvisoCrudo resumen = new AvisoCrudo("2 avisos", "", TEXTO, T0 + 10 * MINUTO, "lugar-2", false, true);
        assertEquals(Recibo.IGNORADO, nucleo.recibir(BANCO, "Banco", () -> resumen, T0 + 10 * MINUTO));
        assertEquals(1, nucleo.resumen().pendientes);
    }

    @Test
    public void sinRedEsperaYDespuesSale() {
        llega(TEXTO, T0, T0);
        Corrida sinRed = nucleo.enviarPendientes((l, p) -> {
            throw new IOException("sin red");
        }, () -> T0);
        assertEquals(Corrida.REINTENTAR, sinRed);
        assertEquals(1, nucleo.resumen().pendientes);
        // Aunque Android haya cerrado la app en el medio.
        nucleo = new NucleoAvisos(almacen);
        assertEquals(Corrida.TERMINADA, mandar(ok("registrado"), T0 + 60 * MINUTO));
        assertEquals(1, mandados.size());
    }

    @Test
    public void elServidorCaidoSeReintentaYLoQueNoEntiendeNo() {
        llega(TEXTO, T0, T0);
        for (int codigo : new int[] { 429, 500, 503, 302, 403 }) {
            assertEquals(Corrida.REINTENTAR, mandar(new Respuesta(codigo, ""), T0));
        }
        // Un 200 que no es de la ruta (un portal de Wi-Fi, por ejemplo) no cuenta como recibido.
        assertEquals(Corrida.REINTENTAR, mandar(ok(""), T0));
        assertEquals(1, nucleo.resumen().pendientes);
        assertEquals(Corrida.TERMINADA, mandar(new Respuesta(400, ""), T0));
        assertEquals(0, nucleo.resumen().pendientes);
        assertEquals(NucleoAvisos.RESULTADO_NO_LEIDO, nucleo.resumen().ultimoResultado);
        assertEquals(0, nucleo.resumen().ultimoEnvio);
        // Llegó, pero el servidor lo descartó: tampoco cuenta como un pago recibido.
        llega(TEXTO, T0 + 10 * MINUTO, T0 + 10 * MINUTO);
        assertEquals(Corrida.TERMINADA, mandar(ok("descartado"), T0 + 10 * MINUTO));
        assertEquals(NucleoAvisos.RESULTADO_NO_LEIDO, nucleo.resumen().ultimoResultado);
        assertEquals(0, nucleo.resumen().ultimoEnvio);
    }

    @Test
    public void unRechazoSueltoSeOlvidaAlVolverAAndar() {
        llega(TEXTO, T0, T0);
        mandar(new Respuesta(401, ""), T0);
        mandar(new Respuesta(401, ""), T0 + MINUTO);
        mandar(ok("registrado"), T0 + 2 * MINUTO);
        llega(TEXTO + " B", T0 + 90 * MINUTO, T0 + 90 * MINUTO);
        assertEquals(Corrida.REINTENTAR, mandar(new Respuesta(401, ""), T0 + 90 * MINUTO));
        assertTrue(nucleo.resumen().encendido);
    }

    @Test
    public void unAvisoQueElServidorNoPuedeNoFrenaALosDemas() {
        llega(TEXTO + " MALO", T0, T0);
        llega(TEXTO + " BUENO", T0, T0);
        Corrida fin = nucleo.enviarPendientes(
            (l, p) -> p.texto.endsWith("MALO") ? new Respuesta(500, "") : ok("registrado"),
            () -> T0
        );
        assertEquals(Corrida.REINTENTAR, fin);
        assertEquals(1, nucleo.resumen().pendientes);
        assertEquals(NucleoAvisos.RESULTADO_RECIBIDO, nucleo.resumen().ultimoResultado);
    }

    @Test
    public void loVencidoSeBorraAunqueNoSePuedaMandar() {
        llega(TEXTO, T0, T0);
        nucleo.limpiar(T0 + NucleoAvisos.VENCE_MS);
        assertEquals(0, nucleo.resumen().pendientes);
    }

    @Test
    public void loViejoVenceSinMandarse() {
        llega(TEXTO, T0, T0);
        assertEquals(Corrida.TERMINADA, mandar(ok("registrado"), T0 + NucleoAvisos.VENCE_MS));
        assertTrue(mandados.isEmpty());
        assertEquals(0, nucleo.resumen().pendientes);
        // Y se sabe que se perdió uno, para poder decirlo.
        assertEquals(T0 + NucleoAvisos.VENCE_MS, nucleo.resumen().ultimaPerdida);
    }

    @Test
    public void laColaTieneTope() {
        for (int i = 0; i < NucleoAvisos.MAX_COLA + 5; i++) llega(TEXTO + " " + i, T0 + i, T0 + i);
        assertEquals(NucleoAvisos.MAX_COLA, nucleo.resumen().pendientes);
    }

    @Test
    public void cerrarSesionBorraLaLlaveYLaCola() {
        llega(TEXTO, T0, T0);
        assertTrue(almacen.comoTexto().contains(LLAVE));
        nucleo.apagar();
        assertNull(almacen.datos);
        assertFalse(nucleo.resumen().encendido);
        assertFalse(nucleo.resumen().aceptado);
        assertEquals("", nucleo.resumen().cuenta);
        assertEquals(Recibo.IGNORADO, llega(TEXTO, T0 + 10 * MINUTO, T0 + 10 * MINUTO));
        assertEquals(Corrida.TERMINADA, mandar(ok("registrado"), T0));
        assertTrue(mandados.isEmpty());
    }

    @Test
    public void otraCuentaEnElTelefonoLoBorra() {
        assertFalse(nucleo.cuidar("cuenta-a", true));
        assertTrue(nucleo.resumen().encendido);
        assertTrue(nucleo.cuidar("cuenta-b", true));
        assertNull(almacen.datos);
        // También si la primera persona solo había aceptado la explicación.
        nucleo.aceptar("cuenta-a");
        assertTrue(nucleo.cuidar("cuenta-b", true));
        assertFalse(nucleo.resumen().aceptado);
        assertFalse(nucleo.cuidar("cuenta-b", true));
    }

    @Test
    public void conLaFuncionApagadaSeBorra() {
        assertTrue(nucleo.cuidar("cuenta-a", false));
        assertNull(almacen.datos);
    }

    @Test
    public void apagarMientrasSaleNoReviveNada() {
        llega(TEXTO, T0, T0);
        llega(TEXTO + " B", T0, T0);
        int[] veces = { 0 };
        nucleo.enviarPendientes((l, p) -> {
            veces[0]++;
            nucleo.apagar();
            return ok("registrado");
        }, () -> T0);
        assertEquals(1, veces[0]);
        assertFalse(nucleo.resumen().encendido);
        assertEquals("", nucleo.resumen().ultimoResultado);
        assertFalse(almacen.comoTexto().contains(LLAVE));
    }

    @Test
    public void unaLlaveRevocadaSeBorraYLoDice() {
        llega(TEXTO, T0, T0);
        Respuesta no = new Respuesta(401, "");
        // Uno suelto, o varios seguidos, pueden ser un tropiezo del servidor: no se borra nada.
        for (int i = 0; i < 5; i++) assertEquals(Corrida.REINTENTAR, mandar(no, T0 + i * MINUTO));
        assertTrue(nucleo.resumen().encendido);
        assertEquals(1, nucleo.resumen().pendientes);
        assertEquals(Corrida.TERMINADA, mandar(no, T0 + 61 * MINUTO));
        NucleoAvisos.Resumen r = nucleo.resumen();
        assertFalse(r.encendido);
        assertEquals(NucleoAvisos.RESULTADO_LLAVE, r.ultimoResultado);
        assertEquals(0, r.pendientes);
        assertEquals(T0 + 61 * MINUTO, r.ultimaPerdida);
        assertFalse(almacen.comoTexto().contains(LLAVE));
        // Las apps quedan, para volver a conectar sin elegirlas otra vez.
        assertTrue(r.apps.contains(BANCO));
    }

    @Test
    public void siLaCuentaNoLoAdmiteSeDejaDeMandar() {
        for (String motivo : new String[] { NucleoAvisos.RESULTADO_SIN_PLAN, NucleoAvisos.RESULTADO_APAGADO }) {
            preparar();
            llega(TEXTO, T0, T0);
            assertEquals(Corrida.TERMINADA, mandar(ok(motivo), T0));
            assertEquals(1, mandados.size());
            assertEquals(0, nucleo.resumen().pendientes);
            assertFalse(nucleo.resumen().encendido);
            assertEquals(motivo, nucleo.resumen().ultimoResultado);
            assertEquals(T0, nucleo.resumen().ultimaPerdida);
            // El id queda, para que al reconectar se revoque la llave vieja.
            assertEquals("id-llave", nucleo.resumen().llaveId);
            assertEquals(Recibo.IGNORADO, llega(TEXTO + " C", T0, T0));
        }
    }

    @Test
    public void sinAceptarLaExplicacionNoEnciende() {
        NucleoAvisos nuevo = new NucleoAvisos(new AlmacenDePrueba());
        assertFalse(nuevo.guardarApps(Arrays.asList(BANCO)));
        assertFalse(nuevo.encender(LLAVE, "id", T0));
        assertFalse(nuevo.aceptar(""));
        assertFalse(nuevo.resumen().encendido);
    }

    @Test
    public void siNoSePuedeCifrarNoQuedaAMedias() {
        AlmacenDePrueba roto = new AlmacenDePrueba();
        NucleoAvisos nuevo = new NucleoAvisos(roto);
        nuevo.aceptar("cuenta-a");
        roto.falla = true;
        assertFalse(nuevo.encender(LLAVE, "id", T0));
        assertFalse(nuevo.resumen().encendido);
    }

    @Test
    public void unEstadoRotoCuentaComoApagado() {
        almacen.datos = Arrays.copyOf(almacen.datos, almacen.datos.length - 3);
        assertFalse(new NucleoAvisos(almacen).resumen().encendido);
    }
}
