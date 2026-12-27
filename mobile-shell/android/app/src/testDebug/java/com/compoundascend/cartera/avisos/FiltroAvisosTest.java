package com.compoundascend.cartera.avisos;

import static com.compoundascend.cartera.avisos.FiltroAvisos.Veredicto.CLAVE_O_CODIGO;
import static com.compoundascend.cartera.avisos.FiltroAvisos.Veredicto.NO_PARECE_PAGO;
import static com.compoundascend.cartera.avisos.FiltroAvisos.Veredicto.PAGO;
import static com.compoundascend.cartera.avisos.FiltroAvisos.Veredicto.SIN_MONTO;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Todos los textos son inventados: comercios, montos y bancos de mentira. */
public class FiltroAvisosTest {

    private static FiltroAvisos.Veredicto banco(String titulo, String texto) {
        return FiltroAvisos.evaluar(new AvisoCrudo(titulo, "", texto, 0, "k", false, false), false);
    }

    private static FiltroAvisos.Veredicto mensaje(String texto) {
        return FiltroAvisos.evaluar(new AvisoCrudo("Contacto", "", texto, 0, "k", true, false), false);
    }

    private static FiltroAvisos.Veredicto billetera(String titulo, String texto) {
        return FiltroAvisos.evaluar(new AvisoCrudo(titulo, "", texto, 0, "k", false, false), true);
    }

    private static void todos(FiltroAvisos.Veredicto esperado, String... textos) {
        for (String t : textos) assertEquals(t, esperado, banco("Banco Ejemplo", t));
    }

    @Test
    public void pagosDeUnBanco() {
        todos(
            PAGO,
            "Compra aprobada por ₡3 500,00 en SODA EJEMPLO",
            "Compra por CRC 12,300.00 en TIENDA EJEMPLO con tu tarjeta terminada en 0000",
            "Pagaste $12.34 en CAFE EJEMPLO",
            "Se realizó una compra de US$ 45.00 en LIBRERIA EJEMPLO",
            "Le notifica la siguiente transacción: Comercio: SODA EJEMPLO, Monto: CRC 3,500.00",
            "Consumo por 20 000 colones en FERRETERIA EJEMPLO",
            "Tu tarjeta de débito: ₡1.500 en PULPERIA EJEMPLO",
            "You paid €9.99 at EXAMPLE STORE"
        );
    }

    @Test
    public void billeteraSinVerbo() {
        assertEquals(PAGO, billetera("CAFE EJEMPLO", "CRC\u00a02,500.00 con Visa •••• 0000"));
        assertEquals(PAGO, billetera("CAFE EJEMPLO", "₡2\u202f500"));
        // La misma forma en una app cualquiera no dice que sea un pago.
        assertEquals(NO_PARECE_PAGO, banco("CAFE EJEMPLO", "₡2 500 la bolsa"));
    }

    @Test
    public void clavesYCodigosNuncaPasanAunqueTraiganMonto() {
        todos(
            CLAVE_O_CODIGO,
            "Tu código es 000000",
            "Tu codigo para autorizar la compra por ₡3 500 en SODA EJEMPLO es 000000",
            "CLAVE DINAMICA 000000. Compra aprobada por $10.00",
            "Token: 000000, monto CRC 5,000.00",
            "OTP 000000 para tu pago de US$20",
            "Cambiaste tu contraseña. Pagaste ₡1 000",
            "Verificación de tu compra por ₡9 000",
            "Verificá tu compra por ₡9 000",
            "Your verification code for the $20.00 purchase",
            "Compra por ₡3 500. CODIGO123456",
            "Compra por ₡3 500. Có\u200bdigo 000000",
            "Compra por ₡3 500. ｃｏｄｉｇｏ 000000",
            "Compra por ₡3 500. Contrase\u006e\u0303a temporal"
        );
        assertEquals(CLAVE_O_CODIGO, banco("Código de seguridad", "Compra aprobada por ₡3 500"));
        assertEquals(
            CLAVE_O_CODIGO,
            FiltroAvisos.evaluar(new AvisoCrudo("Banco", "Token digital", "Pagaste ₡3 500", 0, "k", false, false), false)
        );
        assertEquals(CLAVE_O_CODIGO, billetera("CAFE EJEMPLO", "₡2 500. PIN 0000"));
        assertEquals(CLAVE_O_CODIGO, mensaje("Compra aprobada por ₡3 500, clave 0000"));
    }

    @Test
    public void codigosSinLaPalabraCodigo() {
        todos(
            CLAVE_O_CODIGO,
            "Usá 000000 para confirmar tu compra por $20.00 en TIENDA EJEMPLO",
            "000000 es tu número de confirmación para la compra de $20.00",
            "Use 000000 to authorize your $20.00 purchase",
            "Cód. 000000 para tu compra por ₡3 500",
            "Autenticación: 000000. Compra por ₡3 500",
            "No compartas este número: 000000. Pago por ₡3 500",
            "Clavedinamica 000000. Compra por ₡3 500",
            "000000. Compra por ₡3 500 en TIENDA EJEMPLO",
            "Compra por ₡25 000 000000",
            "Tu tarjeta: 0000-00 por ₡3 500"
        );
    }

    @Test
    public void losNumerosDeUnPagoHechoNoSonCodigos() {
        todos(
            PAGO,
            "Compra aprobada por ₡3 500 en SODA EJEMPLO. Ref. 000123",
            "Compra por ₡3 500 el 04/09/2026 a las 10:15 con tarjeta 0000",
            "Compra aprobada por ₡3 500. Si no realizó esta compra, llame al 0000-0000"
        );
    }

    @Test
    public void palabrasParecidasAClaveNoDescartan() {
        todos(PAGO, "Compra aprobada por ₡3 500 en FLORISTERIA CLAVELES", "Compra aprobada por ₡3 500 en PINTURAS EJEMPLO");
    }

    @Test
    public void sinMontoConMonedaNoPasa() {
        todos(SIN_MONTO, "Compra aprobada en SODA EJEMPLO", "Compra aprobada por 3500", "Tenés 3 compras nuevas", "");
    }

    @Test
    public void promocionesYRecordatoriosNoPasan() {
        todos(
            NO_PARECE_PAGO,
            "¡Promoción! 20 % de descuento en compras mayores a ₡10 000",
            "Hacé una compra por $50 y ganá premios",
            "Aprovechá: hasta ₡50 000 en premios con tu tarjeta",
            "Tenés un crédito preaprobado por ₡1 000 000. Solicitalo ya",
            "Tu estado de cuenta está listo: pago mínimo ₡15 000",
            "Recordatorio: tu tarjeta vence mañana, ₡20 000"
        );
    }

    @Test
    public void loQueNoSalioONoEsGastoNoPasa() {
        todos(
            NO_PARECE_PAGO,
            "Compra rechazada por ₡3 500 en SODA EJEMPLO",
            "Tu compra por $10.00 fue denegada por fondos insuficientes",
            "Retiro por 20 000 colones en CAJERO EJEMPLO",
            "Recibiste ₡5 000 por SINPE",
            "SINPE Móvil recibido por ₡5 000",
            "PERSONA EJEMPLO te pagó ₡5 000 por SINPE",
            "Te llegó un SINPE de ₡5 000",
            "Reintegro de ₡5 000 en tu cuenta",
            "Compra no autorizada por ₡3 500",
            "Transacción no aprobada por ₡3 500",
            "Tu pago de ₡3 500 no se realizó",
            "Compra cancelada por ₡3 500",
            "Payment failed: $10.00",
            "Tenés un pago de ₡15 000 pendiente",
            "Reembolso de $10.00 de TIENDA EJEMPLO",
            "Compra anulada por ₡3 500"
        );
    }

    @Test
    public void enUnaConversacionSoloUnPagoYaHecho() {
        assertEquals(PAGO, mensaje("Compra aprobada por ₡3 500 en SODA EJEMPLO"));
        assertEquals(PAGO, mensaje("Compra en SODA EJEMPLO por CRC 3,500.00"));
        assertEquals(NO_PARECE_PAGO, mensaje("¿Ya pagaste los ₡5 000?"));
        assertEquals(NO_PARECE_PAGO, mensaje("Me debés ₡5 000 de la pizza"));
        assertEquals(NO_PARECE_PAGO, mensaje("¿Me hacés el pago de ₡5 000 mañana?"));
        assertEquals(NO_PARECE_PAGO, mensaje("Hacé el pago mañana, son ₡5 000"));
    }

    @Test(timeout = 2000)
    public void unTextoEnormeNoLoTraba() {
        StringBuilder b = new StringBuilder("compra en ");
        for (int i = 0; i < 20_000; i++) b.append("1 ,.");
        assertTrue(banco("Banco Ejemplo", b.toString()) != PAGO);
    }
}
