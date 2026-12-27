"use client";

import dynamic from "next/dynamic";

/**
 * Las piezas de la pantalla «Administrar movimientos», cada una en su propio trozo de JS. En el
 * shell v2 esa pantalla se abre pocas veces, pero comparte ruta con Flujo · Transacciones: sin esto
 * la lista de todos los días cargaba al arrancar la bandeja, las reglas, las cuentas, las plantillas
 * y la importación. Se siguen pintando en el servidor, así que al abrirla aparecen igual que antes.
 */
export const RevisionInbox = dynamic(() => import("./revision-inbox").then((m) => m.RevisionInbox));
export const RulesManager = dynamic(() => import("./rules-manager").then((m) => m.RulesManager));
export const AccountsManager = dynamic(() =>
  import("./accounts-manager").then((m) => m.AccountsManager),
);
export const TemplatesManager = dynamic(() =>
  import("./templates-manager").then((m) => m.TemplatesManager),
);
export const CsvImport = dynamic(() => import("./csv-import").then((m) => m.CsvImport));
export const MobileTxnList = dynamic(() =>
  import("./mobile-txn-list").then((m) => m.MobileTxnList),
);
