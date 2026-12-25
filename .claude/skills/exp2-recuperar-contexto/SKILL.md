---
name: exp2-recuperar-contexto
description: Recupera el contexto de CARTERA+ Experience 2.0 antes de cualquier cambio de interfaz o de producto. Usala al empezar una sesión, al retomar una etapa M0–M9 o antes de proponer o implementar algo en src/app, src/components o los estilos.
---

# Recuperar el contexto antes de implementar

Ninguna implementación empieza sin estos pasos. Es lectura, no cambia nada.

## 1. Dónde estamos

- `docs/experience-2.0/ESTADO.md`: etapa actual, gate abierto, lo que sigue y lo bloqueado.
- `docs/experience-2.0/CHANGELOG.md`: lo último hecho.
- `PRIORIDADES.md`: estado del producto y bitácora fuera del programa 2.0 (tiers, tiendas).

## 2. Qué ya se decidió

- `docs/cartera-plus-redesign/10-decisions.md`: las decisiones no se reabren. Las `E2-` son del programa.
- `docs/cartera-plus-redesign/mockups/README.md` y `cartera.css`: la especificación visual vigente.
- `docs/experience-2.0/05-analisis-de-brechas.md` y `06-backlog-priorizado.md`: qué se aprobó hacer y con qué clase.

## 3. Estado del código

```bash
git fetch origin
git status -sb
git log --oneline -8 origin/main
git worktree list | grep experience-2.0
git log --oneline origin/main..experience-2.0   # lo propio de la rama
git log --oneline experience-2.0..origin/main   # lo que entró a main desde la base
```

- Si `main` avanzó, se informa y se pide aprobación antes de rebasar.
- Otras sesiones también trabajan sobre `main` (tiers, hábitos, tiendas). No se pisa su trabajo.

## 4. Qué se va a tocar

- Buscar el componente, la hoja o el motor existente que ya resuelve parte del problema (`src/app/(mobile)/m/components/v2`, `m/lib`, `src/components`).
- Revisar si el archivo cae en una zona protegida (`.claude/rules/00-gobernanza-experience-2.md`).
- Clasificar la intervención (PRESERVE, REFINE, ELEVATE, REBUILD, EXTEND) y nombrar el cambio mínimo eficaz.
- Identificar el tipo de tarea en la tabla «Skills y revisores obligatorios» de la regla de gobernanza, y cargar esas skills `cartera-*` antes de diseñar.

## 5. Decirlo antes de hacer

Presentar a Memo, en español, una propuesta de sí o no con:

- contexto;
- clasificación;
- objetivo de la persona;
- cambio mínimo;
- archivos;
- skills usadas y revisores que van a dictaminar;
- riesgos;
- validación.

Solo con el sí se implementa.
