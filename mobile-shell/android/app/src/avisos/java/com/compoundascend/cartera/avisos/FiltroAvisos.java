package com.compoundascend.cartera.avisos;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Decide, dentro del teléfono, si el texto de una notificación parece un pago. Función pura: no
 * guarda nada, no escribe en Logcat y no conoce Android, para poder probarla en la JVM.
 *
 * El orden importa: primero se descarta lo que hable de claves o códigos, tenga o no un monto.
 */
public final class FiltroAvisos {

    public enum Veredicto {
        PAGO,
        CLAVE_O_CODIGO,
        SIN_MONTO,
        NO_PARECE_PAGO
    }

    private FiltroAvisos() {}

    /** Bordes de palabra sin contar dígitos: «codigo123» y «123codigo» también cuentan. */
    private static Pattern palabras(String alternativas) {
        return Pattern.compile("(?<![a-z])(?:" + alternativas + ")(?![a-z])");
    }

    /** Las palabras pedidas y las formas de decir lo mismo sin nombrarlas («usá 000000 para confirmar»). */
    private static final Pattern CLAVE = Pattern.compile(
        "(?<![a-z])(?:" +
        "(?:contra)?claves?(?![a-z])|clave ?dinamica|codigos?|cod(?![a-z])|codes?(?![a-z])|passcodes?|tokens?(?![a-z])|otp|2fa" +
        "|pin(?![a-z])|nip(?![a-z])|cvv|cvc|contrasenas?|passwords?|dinamic[ao](?![a-z])|un solo uso|one[ -]time" +
        "|verifica(?![a-z])|verifica(?:cion|r|do|da|lo|la|mos|n)|verifique|verification|verify" +
        "|autentica|authentica|confirmacion|confirmation" +
        "|para (?:autorizar|confirmar|aprobar|validar|completar)|to (?:authorize|confirm|approve|complete)" +
        "|no (?:lo |la |se )?(?:compart|revel)|(?:do not|don.?t|never) share" +
        ")"
    );

    private static final String MONEDA_ESCRITA = "crc|usd|eur|mxn|colones|colon|dolares|dolar|euros?";
    /** Un solo separador de miles por vez: así «₡25 000 000000» no se traga un código. */
    private static final String NUMERO =
        "(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d{1,3}(?: \\d{3})+(?:[.,]\\d{1,2})?" +
        "|\\d{1,12}(?:[.,]\\d{1,2})?)(?!\\d)";

    /** Un número pegado a su moneda, antes o después: «₡3 500», «CRC 3,500.00», «12.50 USD». */
    private static final Pattern MONTO = Pattern.compile(
        "(?:[₡¢$€]|(?<![a-z])(?:" + MONEDA_ESCRITA + ")) ?[:.]? ?" + NUMERO +
        "|" + NUMERO + " ?(?:[₡¢$€]|(?:" + MONEDA_ESCRITA + ")(?![a-z]))"
    );

    /** Números que no son un código: fechas, horas, el final de una tarjeta y un teléfono de ayuda. */
    private static final Pattern NUMERO_CONOCIDO = Pattern.compile(
        "\\d{1,4}[/.-]\\d{1,2}[/.-]\\d{2,4}|\\d{1,2}:\\d{2}(?::\\d{2})?|[*•·x.]{2,} ?\\d{4}(?!\\d)" +
        "|(?:terminad[ao]|finaliza(?:da)?|tarjeta|card|ending)(?: (?:en|in))? ?\\d{4}(?!\\d)" +
        "|(?:llam|tel|whatsapp|comuni|consult)[a-z]*[^.]{0,25}?\\d{4}[ -]?\\d{4}(?!\\d)"
    );
    private static final Pattern NUMERO_SUELTO = Pattern.compile("(?<!\\d)\\d(?:[ -]?\\d){3,9}(?!\\d)");

    /** El pie habitual («Si no reconoce esta compra…») no dice nada de esta compra. */
    private static final Pattern PIE = Pattern.compile("(?<![a-z])(?:si (?:usted |vos )?no|en caso de no) [^.]*");

    /**
     * Dinero que no salió: un rechazo, una anulación, una devolución, algo que entró, algo que todavía
     * está pendiente o un retiro de efectivo, que CARTERA+ no anota como gasto.
     */
    private static final Pattern NO_ES_GASTO = Pattern.compile(
        "(?<![a-z])(?:rechaz|deneg|declin|fallid|failed|insuficient|anulad|cancelad|revers|devol|devuelt|reembols|reintegr|refund" +
        "|retir|cajero|recibi|received|acredit|deposit|pendiente|solicitud|a tu favor" +
        "|te (?:envi|transfiri|pago|hizo|llego)" +
        "|no (?:fue |se |ha sido |ha |esta )?(?:autoriz|aprob|realiz|proces|complet|efectu|pud|puede)|not (?:approved|authorized|completed))"
    );

    private static final String CON_MONEDA = "(?:[₡¢$€]|" + MONEDA_ESCRITA + ")";
    private static final String GASTO = "(?:compra|transaccion|consumo|cargo|debito)";

    /** Dicho así, el banco cuenta un pago que ya pasó, aunque el aviso traiga también una oferta. */
    private static final Pattern PAGO_HECHO = Pattern.compile(
        "(?<![a-z])(?:" +
        "(?:compra|pago|transaccion|consumo|cargo|debito) (?:aprobad|realizad|autorizad|exitos|efectuad|procesad)[oa]" +
        "|(?:se|le) (?:realizo|hizo|efectuo) (?:una?|la|el|su|tu) (?:compra|pago|transaccion|consumo|cargo|debito)" +
        "|notifica (?:la|una|su|tu) (?:siguiente )?(?:transaccion|compra)" +
        ")(?![a-z])"
    );

    /** También es de un banco, pero una oferta lo puede decir igual: «una compra por ₡10 000». */
    private static final Pattern COMPRA_CON_MONTO = Pattern.compile(
        "(?<![a-z])" + GASTO + " (?:(?:por|de) " + CON_MONEDA + "|en .{1,60}? por " + CON_MONEDA + ")"
    );

    /** Algo que se ofrece o que está por vencer, no que se pagó. */
    private static final Pattern OFERTA_O_RECORDATORIO = palabras(
        "promocion(?:es)?|promo|ofertas?|descuentos?|sorteos?|cupon(?:es)?|aprovecha(?:r|lo|la)?|gana(?:r|te)?" +
        "|participa(?:r)?|preaprobad[oa]|pre-aprobad[oa]|solicita(?:r|lo|la)?|estado de cuenta|pago minimo" +
        "|fecha de pago|proximo (?:pago|cobro)|record(?:a|atorio)|vence|vencimiento|hasta"
    );

    /** Palabras de pago más flojas: alcanzan en la app de un banco, no en una conversación. */
    private static final Pattern HABLA_DE_PAGO = palabras(
        "compras?|compraste|pagos?|pagaste|gastaste|enviaste|transferiste|consumos?|transaccion(?:es)?|cargos?|debitos?|sinpe" +
        "|transferencias?|tarjetas?|visa|mastercard|amex|american express|purchase|payment|paid|spent|charged"
    );

    /**
     * @param esBilletera la app es una billetera (Google Wallet…): ahí el aviso trae comercio y
     *     monto, sin ningún verbo.
     */
    public static Veredicto evaluar(AvisoCrudo aviso, boolean esBilletera) {
        String t = normalizar(aviso.titulo + "\n" + aviso.subtitulo + "\n" + aviso.texto);
        if (CLAVE.matcher(t).find()) return Veredicto.CLAVE_O_CODIGO;
        String sinMontos = MONTO.matcher(t).replaceAll(" | ");
        if (sinMontos.equals(t)) return Veredicto.SIN_MONTO;
        boolean hecho = PAGO_HECHO.matcher(t).find();
        // Un número de 4 a 10 cifras que no se sabe qué es puede ser un código sin nombre. Solo se
        // deja pasar si el banco dice que el pago ya se hizo (ahí es la referencia).
        String resto = NUMERO_CONOCIDO.matcher(sinMontos).replaceAll(" | ");
        if (!hecho && NUMERO_SUELTO.matcher(resto).find()) return Veredicto.CLAVE_O_CODIGO;
        if (NO_ES_GASTO.matcher(PIE.matcher(t).replaceAll(" ")).find()) return Veredicto.NO_PARECE_PAGO;
        if (hecho) return Veredicto.PAGO;
        if (OFERTA_O_RECORDATORIO.matcher(t).find()) return Veredicto.NO_PARECE_PAGO;
        if (COMPRA_CON_MONTO.matcher(t).find()) return Veredicto.PAGO;
        // De una conversación solo sale lo que escribe un banco: «¿ya pagaste los ₡5 000?» no.
        if (aviso.esConversacion) return Veredicto.NO_PARECE_PAGO;
        return esBilletera || HABLA_DE_PAGO.matcher(t).find() ? Veredicto.PAGO : Veredicto.NO_PARECE_PAGO;
    }

    /** Minúsculas, sin tildes, sin caracteres invisibles y con un solo espacio entre palabras. */
    static String normalizar(String s) {
        String sinTildes = Normalizer.normalize(s, Normalizer.Form.NFKD).replaceAll("\\p{M}+", "");
        return sinTildes
            .replaceAll("\\p{Cf}+", "")
            .toLowerCase(Locale.ROOT)
            .replaceAll("\\s+", " ")
            .trim();
    }
}
