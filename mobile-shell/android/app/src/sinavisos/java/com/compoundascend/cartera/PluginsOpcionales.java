package com.compoundascend.cartera;

import com.getcapacitor.Plugin;

import java.util.Collections;
import java.util.List;

/**
 * Los plugins que un binario puede llevar o no. Esta versión es la del release de siempre: ninguno. La
 * web mira si el plugin está, así que en este binario los pagos por notificación no se ven.
 */
final class PluginsOpcionales {

    static final List<Class<? extends Plugin>> TODOS = Collections.emptyList();

    private PluginsOpcionales() {}
}
