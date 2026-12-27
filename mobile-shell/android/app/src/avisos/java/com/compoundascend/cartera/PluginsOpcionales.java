package com.compoundascend.cartera;

import com.compoundascend.cartera.avisos.AvisosPlugin;
import com.getcapacitor.Plugin;

import java.util.Collections;
import java.util.List;

/** Los plugins que un binario puede llevar o no. Esta versión va en debug y con -Pavisos=true. */
final class PluginsOpcionales {

    static final List<Class<? extends Plugin>> TODOS = Collections.singletonList(AvisosPlugin.class);

    private PluginsOpcionales() {}
}
