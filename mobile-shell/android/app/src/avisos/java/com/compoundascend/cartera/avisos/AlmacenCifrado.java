package com.compoundascend.cartera.avisos;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * El estado de los avisos, cifrado con AES-GCM. La clave la crea y la guarda Android Keystore: no
 * sale del teléfono ni entra en un respaldo, así que copiar el archivo a otro equipo no sirve. El
 * archivo además queda fuera de los respaldos (allowBackup=false y las dos reglas de res/xml).
 *
 * Los fallos no se escriben en Logcat: se devuelven, y la función queda apagada.
 */
final class AlmacenCifrado implements NucleoAvisos.Almacen {

    private static final String ARCHIVO = "cartera_avisos";
    private static final String CAMPO = "estado";
    private static final String PROVEEDOR = "AndroidKeyStore";
    private static final String ALIAS = "cartera_avisos";
    private static final String CIFRADO = "AES/GCM/NoPadding";
    private static final int IV = 12;
    private static final int INTENTOS = 3;
    private static final long ESPERA_MS = 150;

    private final SharedPreferences prefs;

    AlmacenCifrado(Context ctx) {
        prefs = ctx.getApplicationContext().getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE);
    }

    @Override
    public byte[] leer() {
        String guardado = prefs.getString(CAMPO, null);
        if (guardado == null) return null;
        for (int intento = 0; intento < INTENTOS; intento++) {
            try {
                byte[] todo = Base64.decode(guardado, Base64.NO_WRAP);
                SecretKey clave = clave(false);
                if (clave == null) break;
                Cipher c = Cipher.getInstance(CIFRADO);
                c.init(Cipher.DECRYPT_MODE, clave, new GCMParameterSpec(128, todo, 0, IV));
                return c.doFinal(todo, IV, todo.length - IV);
            } catch (AEADBadTagException | KeyPermanentlyInvalidatedException | IllegalArgumentException perdido) {
                break;
            } catch (GeneralSecurityException | IOException | RuntimeException pasajero) {
                // Keystore puede fallar un momento, por ejemplo al arrancar el teléfono.
                if (intento == INTENTOS - 1) return null;
                SystemClock.sleep(ESPERA_MS);
            }
        }
        // Sin su clave no se puede recuperar: se empieza de cero.
        borrar();
        return null;
    }

    @Override
    public boolean guardar(byte[] datos) {
        try {
            Cipher c = Cipher.getInstance(CIFRADO);
            c.init(Cipher.ENCRYPT_MODE, clave(true));
            byte[] iv = c.getIV();
            byte[] cifrado = c.doFinal(datos);
            byte[] todo = new byte[iv.length + cifrado.length];
            System.arraycopy(iv, 0, todo, 0, iv.length);
            System.arraycopy(cifrado, 0, todo, iv.length, cifrado.length);
            // commit y no apply: si Android cierra la app, lo que se dijo guardado está guardado.
            return prefs.edit().putString(CAMPO, Base64.encodeToString(todo, Base64.NO_WRAP)).commit();
        } catch (GeneralSecurityException | IOException | RuntimeException e) {
            return false;
        }
    }

    @Override
    public void borrar() {
        prefs.edit().clear().commit();
        try {
            KeyStore almacen = KeyStore.getInstance(PROVEEDOR);
            almacen.load(null);
            almacen.deleteEntry(ALIAS);
        } catch (GeneralSecurityException | IOException | RuntimeException e) {
            // Sin el archivo cifrado, la clave sola no abre nada.
        }
    }

    /** null si no existe y no se pidió crearla. */
    private static SecretKey clave(boolean crear) throws GeneralSecurityException, IOException {
        KeyStore almacen = KeyStore.getInstance(PROVEEDOR);
        almacen.load(null);
        SecretKey existente = (SecretKey) almacen.getKey(ALIAS, null);
        if (existente != null) return existente;
        if (!crear) return null;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVEEDOR);
        g.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return g.generateKey();
    }
}
