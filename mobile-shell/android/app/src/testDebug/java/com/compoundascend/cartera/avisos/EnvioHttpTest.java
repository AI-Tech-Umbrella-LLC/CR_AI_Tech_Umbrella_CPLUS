package com.compoundascend.cartera.avisos;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.fail;

import org.junit.After;
import org.junit.Before;
import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

/** Contra un servidor de verdad en la misma máquina: lo que sale por la red es lo que dice el contrato. */
public class EnvioHttpTest {

    private static final String LLAVE = "cpw_LLAVE-DE-PRUEBA-no-es-real_000000";

    private ServerSocket servidor;
    private final AtomicReference<String> cuerpo = new AtomicReference<>();
    private final AtomicReference<String> autorizacion = new AtomicReference<>();
    private volatile int codigo = 200;
    private volatile String respuesta = "{\"estado\":\"por-revisar\",\"mensaje\":\"Listo\"}";

    /** Un HTTP mínimo: el SDK de Android no trae `com.sun.net.httpserver`. */
    @Before
    public void levantar() throws IOException {
        servidor = new ServerSocket(0, 5, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(() -> {
            while (!servidor.isClosed()) {
                try (Socket s = servidor.accept()) {
                    atender(s);
                } catch (IOException cerrado) {
                    // Se bajó el servidor o el cliente cortó.
                }
            }
        });
        t.setDaemon(true);
        t.start();
    }

    private void atender(Socket s) throws IOException {
        InputStream in = s.getInputStream();
        ByteArrayOutputStream cabeza = new ByteArrayOutputStream();
        int c;
        while (!cabeza.toString("ISO-8859-1").endsWith("\r\n\r\n") && (c = in.read()) >= 0) cabeza.write(c);
        int largo = 0;
        String quien = null;
        String[] lineas = cabeza.toString("ISO-8859-1").split("\r\n");
        for (String linea : lineas) {
            if (linea.toLowerCase().startsWith("content-length:")) largo = Integer.parseInt(linea.substring(15).trim());
            if (linea.toLowerCase().startsWith("authorization:")) quien = linea.substring(14).trim();
        }
        byte[] b = new byte[largo];
        for (int n = 0; n < largo; ) n += in.read(b, n, largo - n);
        boolean otraRuta = !lineas[0].contains("/pagos");
        autorizacion.set(otraRuta ? "LA LLAVE SIGUIÓ LA REDIRECCIÓN" : quien);
        cuerpo.set(new String(b, StandardCharsets.UTF_8));
        byte[] r = respuesta.getBytes(StandardCharsets.UTF_8);
        String salida = "HTTP/1.1 " + codigo + " X\r\nContent-Length: " + r.length + "\r\nConnection: close\r\n" +
            (codigo == 302 && !otraRuta ? "Location: /otro\r\n" : "") + "\r\n";
        s.getOutputStream().write(salida.getBytes(StandardCharsets.ISO_8859_1));
        s.getOutputStream().write(r);
        s.getOutputStream().flush();
    }

    @After
    public void bajar() throws IOException {
        servidor.close();
    }

    private NucleoAvisos.Respuesta mandar() throws IOException {
        PagoEnCola p = new PagoEnCola(
            "1", "Banco Ejemplo", "Compra \"aprobada\"", "Línea\nnueva", "₡3 500 en CAFÉ \\ EJEMPLO ☕😀",
            1_800_000_000_000L, Long.MAX_VALUE
        );
        return new EnvioHttp("http://127.0.0.1:" + servidor.getLocalPort() + "/pagos").enviar(LLAVE, p);
    }

    @Test
    public void mandaElContrato() throws IOException {
        NucleoAvisos.Respuesta r = mandar();
        assertEquals(200, r.codigo);
        assertEquals("por-revisar", r.estado);
        assertEquals("Bearer " + LLAVE, autorizacion.get());
        assertEquals(
            "{\"app\":\"Banco Ejemplo\",\"titulo\":\"Compra \\\"aprobada\\\"\",\"subtitulo\":\"Línea\\u000anueva\"," +
            "\"texto\":\"₡3 500 en CAFÉ \\\\ EJEMPLO ☕\\ud83d\\ude00\",\"fecha\":\"2027-01-15T08:00:00.000Z\"}",
            cuerpo.get()
        );
    }

    @Test
    public void unaLlaveQueNoValeLlegaComo401() throws IOException {
        codigo = 401;
        assertEquals(401, mandar().codigo);
    }

    @Test
    public void noSigueRedirecciones() throws IOException {
        codigo = 302;
        assertEquals(302, mandar().codigo);
        assertEquals("Bearer " + LLAVE, autorizacion.get());
    }

    @Test
    public void unaPaginaCualquieraNoTraeEstado() throws IOException {
        respuesta = "<html>Conectate al Wi-Fi</html>";
        assertEquals("", mandar().estado);
    }

    @Test
    public void sinServidorEsSinRed() throws IOException {
        servidor.close();
        try {
            mandar();
            fail("tenía que fallar");
        } catch (IOException esperado) {
            assertNull(cuerpo.get());
        }
    }
}
