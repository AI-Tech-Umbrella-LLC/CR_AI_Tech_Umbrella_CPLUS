# Métricas de producto — cómo leer activación, retención y avisos

Qué días usa la app cada persona, si vuelve, qué la activa y qué hace con los avisos del ritmo, y
la consulta que contesta cada pregunta.

Esto dice **cómo obtener el número**, no qué hacer con él. Los umbrales y la interpretación viven
fuera del repo.

## Dónde vive cada cosa

| Fuente                   | Qué guarda                                                                                                                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `product_events`         | `dia_activo` (se abrió la app ese día), `aviso_mostrado`, `aviso_respondido`, `push_enviado`, `push_abierto`, `apertura_pedida`, `cierre_terminado`, `capsula_vista` y `capsula_respondida` |
| `transactions`           | cada movimiento, con su `origin` y su `source`                                                                                   |
| `budget_items`           | el presupuesto; `source_kind = 'manual'` es el que la persona armó a mano                                                        |
| `notification_log`       | los avisos por correo (`channel = 'email'`), los intentos de push (`channel = 'push'`) y los silencios in-app                    |
| `user_settings.timezone` | la zona de cada persona, para llevar `created_at` a su día                                                                       |

`product_events` **no guarda contenido**: ni montos, ni descripciones, ni comercios, ni nombres de
sobres o metas. Solo el nombre del evento, el día en la zona de la persona (`local_day`) y un `props`
con identificadores del catálogo (`superficie`, `aviso`, `respuesta`, `capsula`). Cada evento entra a lo sumo una
vez por persona y día (por aviso, en los de avisos).

`push_enviado` es el único que **no** es actividad de la persona: lo escribe el cron cuando el proveedor
aceptó el aviso para al menos un teléfono. Por eso no cuenta como día activo ni como señal de vida.

`push_abierto` sí lo es: la persona tocó ese aviso en su teléfono. Cuenta como día activo y como señal
de vida, también si no tiene plan (`dia_activo`, en cambio, no se registra sin plan).

`apertura_pedida`: una cuenta sin plan tocó «Avisame cuando abra» con las suscripciones cerradas. No es
una métrica: es una **promesa de un correo, una sola vez, el día que se abran**. La lista para ese día:

```sql
select distinct u.email
from public.product_events e join auth.users u on u.id = e.user_id
where e.name = 'apertura_pedida';
```

Abrir las suscripciones es declarar `NEXT_PUBLIC_ALTAS_ABIERTAS=1` y volver a desplegar (ver
`altasAbiertas` en `src/lib/flags.ts`), además de reabrir las cuentas nuevas en Supabase. Hay que
hacerlo antes de enviar la app a revisión de Apple.

`cierre_terminado`: la persona llegó al último paso del ritual de cierre de mes. No guarda nada del
contenido. Entra una vez por día, no por mes: contá personas distintas por mes. El mes sale de
`local_day`: del día 28 en adelante es ese mes; del 1 al 5, el anterior. Solo existe con
`NEXT_PUBLIC_RITUAL_CIERRE=1`.

`capsula_vista` y `capsula_respondida`: el chip «¿Por qué…?» quedó a la vista, y la persona lo abrió
(`abrir`) o lo descartó (`descartar`). `props.capsula` es el nombre de la cápsula en
`src/lib/capsulas/catalogo.ts`; nunca lleva la cifra que muestra. `capsula_vista` entra una sola vez
por persona y día, sea cual sea la cápsula. La app también las lee, para no repetir la que ya se abrió
o se descartó. `capsula_respondida` entra una vez por cápsula y día: abrirla y descartarla el mismo día
deja solo la primera. Solo existen con `NEXT_PUBLIC_CAPSULAS=1`.

En `aviso_respondido`, `respuesta` es `cta` (botón principal), `descartar` (botón secundario) o
`cerrar` (la X). En `registro_diario`, `descartar` es **«Hoy no gasté»**: no es un rechazo del aviso.
Con `NEXT_PUBLIC_CONSTANCIA` encendida, esa respuesta además suma el día en la constancia de Hoy
(`src/lib/constancia/`), que la persona lee con su propia sesión.

Las consultas van con el **service-role** (SQL Editor de Supabase). Un usuario autenticado solo ve
sus propias filas.

> La zona vive en `user_settings.timezone`, no en `profiles`. Si es null, las consultas asumen
> `America/Costa_Rica`. (La app, sin cookie ni perfil, cae a UTC: los dos criterios difieren solo en
> cuentas que nunca abrieron la app con sesión.)

---

## Antes de leer cualquier número: contá USUARIOS, no eventos

Un evento por día por persona ya evita que una recarga infle la cuenta, pero con tráfico propio de
pruebas los conteos siguen engañando: diez días tuyos se ven igual que diez personas un día cada una.
Las consultas traen `usuarios` (personas distintas) — **ese es el número que importa**.

Para excluir cuentas internas, todas las consultas empiezan con el mismo CTE, **vacío por defecto**:

```sql
with internos(user_id) as (
  select null::uuid where false
  -- union all select '<uuid>'::uuid
)
```

El repo es público: los uuids se pegan en el SQL Editor, nunca en este archivo.

### Límite conocido

`dia_activo` se registra en dos momentos:

- **Al abrir:** cuando se renderiza un layout autenticado (web o `/m`).
- **Al volver:** cuando la pestaña o la app regresa después de estar oculta **al menos 60 segundos**
  sin recargar. El aviso del ritmo vuelve a consultar el estado y esa consulta registra el día, con
  la superficie desde la que volvió. Cuenta aunque la persona tenga apagados los avisos in-app.

La regla es una sola para abrir y para volver: hace falta sesión, y no cuenta si el plan efectivo
es `ninguno` (si el plan no se puede leer, cuenta). Quien no tiene plan y abre `/m/sin-plan` o
`/m/perfil` no suma un día activo. Sigue siendo uno por persona y día, así que volver varias veces
el mismo día no infla nada.

La única diferencia es abrir la web cuando el plan no se puede leer: ahí **no** cuenta. El layout
web reusa la lectura de plan que ya hace para el menú, que ante un fallo cae a `ninguno`, en vez de
sumar otra consulta a cada carga. Si la persona vuelve a la app más tarde ese día, el día se
registra igual: al volver, un plan ilegible sí cuenta.

**Lo que sigue sin contar:** una pestaña que queda **visible** de un día al otro sin que nadie la
toque. Ahí no hay ni carga ni regreso que registrar. Si en ese día registra un movimiento, el día
cuenta igual por `transactions`.

---

## Base: días activos por persona

Un día es activo si hay un evento de producto ese día (cualquiera menos `push_enviado`), o un movimiento
creado ese día que no sea automático (`origin <> 'recurring'`), con `created_at` llevado a la zona de la
persona. Las consultas de abajo repiten estos tres CTE (`internos`, `personas`, `dias_activos`).

```sql
with internos(user_id) as (select null::uuid where false),
personas as (
  select u.id as user_id,
         coalesce(s.timezone, 'America/Costa_Rica') as tz,
         (u.created_at at time zone coalesce(s.timezone, 'America/Costa_Rica'))::date as dia_alta,
         u.created_at
  from auth.users u
  left join public.user_settings s on s.user_id = u.id
  where u.id not in (select user_id from internos)
),
dias_activos as (
  select e.user_id, e.local_day as dia
  from public.product_events e join personas p on p.user_id = e.user_id
  where e.name <> 'push_enviado'
  union
  select t.user_id, (t.created_at at time zone p.tz)::date
  from public.transactions t join personas p on p.user_id = t.user_id
  where coalesce(t.origin, 'manual') <> 'recurring'
)
select user_id, count(*) as dias_activos, min(dia) as primero, max(dia) as ultimo
from dias_activos
where dia > current_date - 30
group by user_id
order by dias_activos desc;
```

## 1 · Cohortes semanales: D1, D7, D30 y S1–S4

Cohorte = semana de alta (`auth.users.created_at`, en la zona de la persona). `dN` = activo
exactamente N días después del alta. `sK` = activo algún día de la semana K después del alta
(S1 = días 1–7, S2 = 8–14, S3 = 15–21, S4 = 22–28). Cada columna trae sus `elegibles`: quienes ya
vivieron ese día; una cohorte reciente todavía no puede tener D30.

```sql
with internos(user_id) as (select null::uuid where false),
personas as ( /* igual que en la base */ ),
dias_activos as ( /* igual que en la base */ ),
marcas as (
  select p.user_id, p.dia_alta,
    bool_or(a.dia = p.dia_alta + 1)                          as d1,
    bool_or(a.dia = p.dia_alta + 7)                          as d7,
    bool_or(a.dia = p.dia_alta + 30)                         as d30,
    bool_or(a.dia between p.dia_alta + 1  and p.dia_alta + 7)  as s1,
    bool_or(a.dia between p.dia_alta + 8  and p.dia_alta + 14) as s2,
    bool_or(a.dia between p.dia_alta + 15 and p.dia_alta + 21) as s3,
    bool_or(a.dia between p.dia_alta + 22 and p.dia_alta + 28) as s4
  from personas p left join dias_activos a on a.user_id = p.user_id
  group by p.user_id, p.dia_alta
)
select date_trunc('week', dia_alta)::date as cohorte,
  count(*)                                                    as usuarios,
  count(*) filter (where d1)  as d1,  count(*) filter (where dia_alta + 1  <= current_date) as d1_elegibles,
  count(*) filter (where d7)  as d7,  count(*) filter (where dia_alta + 7  <= current_date) as d7_elegibles,
  count(*) filter (where d30) as d30, count(*) filter (where dia_alta + 30 <= current_date) as d30_elegibles,
  count(*) filter (where s1)  as s1,  count(*) filter (where dia_alta + 7  <= current_date) as s1_elegibles,
  count(*) filter (where s2)  as s2,  count(*) filter (where dia_alta + 14 <= current_date) as s2_elegibles,
  count(*) filter (where s3)  as s3,  count(*) filter (where dia_alta + 21 <= current_date) as s3_elegibles,
  count(*) filter (where s4)  as s4,  count(*) filter (where dia_alta + 28 <= current_date) as s4_elegibles
from marcas
group by 1
order by 1 desc;
```

## 2 · Activación, con parámetros, cruzada con S4

Una persona está **activada** si en las primeras `h` horas desde el alta registró al menos `n`
movimientos no automáticos y, si `con_presupuesto`, al menos una línea de `budget_items` con
`source_kind = 'manual'`. Punto de partida: 3 movimientos y presupuesto en 48 h. Se cambian los tres
valores de `params` y se compara qué definición separa mejor a quienes siguen en S4.

```sql
with params as (select 3 as n, 48 as h, true as con_presupuesto),
internos(user_id) as (select null::uuid where false),
personas as ( /* igual que en la base */ ),
dias_activos as ( /* igual que en la base */ ),
activacion as (
  select p.user_id, p.dia_alta,
    (select count(*) from public.transactions t
      where t.user_id = p.user_id
        and coalesce(t.origin, 'manual') <> 'recurring'
        and t.created_at <= p.created_at + make_interval(hours => (select h from params))
    ) >= (select n from params)
    and (not (select con_presupuesto from params) or exists (
      select 1 from public.budget_items b
      where b.user_id = p.user_id and b.source_kind = 'manual'
        and b.created_at <= p.created_at + make_interval(hours => (select h from params))
    )) as activada
  from personas p
  where p.dia_alta + 28 <= current_date            -- solo quienes ya pueden tener S4
),
s4 as (
  select a.user_id, a.activada,
    exists (select 1 from dias_activos d
            where d.user_id = a.user_id
              and d.dia between a.dia_alta + 22 and a.dia_alta + 28) as en_s4
  from activacion a
)
select activada,
  count(*)                                  as usuarios,
  count(*) filter (where en_s4)             as en_s4,
  round(100.0 * count(*) filter (where en_s4) / nullif(count(*), 0), 1) as pct_s4
from s4
group by activada
order by activada desc;
```

## 3 · Registro: días con registro por semana, y de dónde viene

Días distintos con al menos un movimiento no automático, por persona y semana:

```sql
with internos(user_id) as (select null::uuid where false),
personas as ( /* igual que en la base */ ),
dias as (
  select t.user_id, (t.created_at at time zone p.tz)::date as dia
  from public.transactions t join personas p on p.user_id = t.user_id
  where coalesce(t.origin, 'manual') <> 'recurring'
  group by 1, 2
)
select date_trunc('week', dia)::date as semana,
  count(distinct user_id)                                      as usuarios,
  count(*)                                                     as dias_con_registro,
  round(count(*)::numeric / nullif(count(distinct user_id), 0), 2) as dias_por_usuario
from dias
group by 1
order by 1 desc;
```

Reparto por `origin` (`manual`, `scanned`, `imported`, `recurring`, `ai_assisted`) y `source`
(`manual`, `chat`, `receipt`, `recurring`):

```sql
with internos(user_id) as (select null::uuid where false),
personas as ( /* igual que en la base */ )
select date_trunc('week', (t.created_at at time zone p.tz)::date)::date as semana,
  t.origin, t.source,
  count(*)                  as movimientos,
  count(distinct t.user_id) as usuarios
from public.transactions t join personas p on p.user_id = t.user_id
group by 1, 2, 3
order by 1 desc, movimientos desc;
```

## 4 · Avisos: mostrados y qué se hizo con ellos

Por tipo de aviso y semana. `sin_respuesta` = mostrados menos respondidos (lo ignoró o se fue sin
tocarlo). Las filas ya son únicas por persona, aviso y día, así que contar filas es contar
"persona-día".

```sql
with internos(user_id) as (select null::uuid where false),
ev as (
  select e.* from public.product_events e
  where e.user_id not in (select user_id from internos)
    and e.name in ('aviso_mostrado', 'aviso_respondido')
),
inapp as (
  select date_trunc('week', local_day)::date as semana, props->>'aviso' as aviso,
    count(*) filter (where name = 'aviso_mostrado')                                    as mostrados,
    count(distinct user_id) filter (where name = 'aviso_mostrado')                     as usuarios,
    count(*) filter (where name = 'aviso_respondido' and props->>'respuesta' = 'cta')       as cta,
    count(*) filter (where name = 'aviso_respondido' and props->>'respuesta' = 'descartar') as descartar,
    count(*) filter (where name = 'aviso_respondido' and props->>'respuesta' = 'cerrar')    as cerrar
  from ev group by 1, 2
),
correos as (
  select date_trunc('week', sent_on)::date as semana, kind as aviso,
    count(*) as correos, count(distinct user_id) as usuarios_correo
  from public.notification_log
  where channel = 'email' and user_id not in (select user_id from internos)
  group by 1, 2
)
select coalesce(i.semana, c.semana) as semana, coalesce(i.aviso, c.aviso) as aviso,
  i.mostrados, i.usuarios, i.cta, i.descartar, i.cerrar,
  i.mostrados - (i.cta + i.descartar + i.cerrar) as sin_respuesta,
  c.correos, c.usuarios_correo
from inapp i full join correos c on c.semana = i.semana and c.aviso = i.aviso
order by 1 desc, 2;
```

Notas de lectura:

- `aviso_mostrado` lo registra el servidor cuando entrega el estado del ritmo con un aviso elegible y
  los avisos in-app encendidos, con la misma prioridad que usa la pantalla para elegir cuál pintar.
- Un aviso mostrado a las 23:59 y respondido a las 00:01 cae en días distintos; en un conteo semanal
  casi nunca importa.
- `notification_log` con `channel = 'inApp'` **no** son avisos mostrados: son los silencios del día
  (lo que escribe responder al aviso). Para in-app se lee `product_events`.

### Avisos por canal y por día

Los crons del ritmo mandan push a quien tiene un teléfono registrado y correo al resto (la regla está en
`docs/push.md`). `reclamados` son las filas de `notification_log`, que se escriben **antes** de enviar.
Para el push, `entregados` sale de `push_enviado`: la diferencia son los que ningún teléfono recibió, y
que cayeron a correo si la persona lo tiene encendido. Del correo no se registra la entrega (`null`).

```sql
with internos(user_id) as (select null::uuid where false),
log as (
  select sent_on as dia, channel as canal, kind as aviso,
    count(*) as reclamados, count(distinct user_id) as usuarios
  from public.notification_log
  where channel in ('email', 'push') and user_id not in (select user_id from internos)
    and sent_on >= current_date - 30
  group by 1, 2, 3
),
push as (
  select local_day as dia, props->>'aviso' as aviso, count(*) as entregados
  from public.product_events
  where name = 'push_enviado' and user_id not in (select user_id from internos)
  group by 1, 2
)
select l.dia, l.canal, l.aviso, l.reclamados, l.usuarios,
  case when l.canal = 'push' then coalesce(p.entregados, 0) end as entregados
from log l left join push p on p.dia = l.dia and p.aviso = l.aviso
order by 1 desc, 2, 3;
```

Quien recibió un push fallido y después el correo aparece en los dos canales el mismo día: no se suman
las filas para contar personas.

### Push abiertos sobre enviados

De los push que el proveedor aceptó, cuántos se tocaron, por aviso, en los últimos 30 días. Cada toque
se le atribuye al último envío anterior de ese mismo aviso a esa persona, aunque lo haya tocado al día
siguiente: por eso se compara `created_at` y no `local_day`.

```sql
with internos(user_id) as (select null::uuid where false),
ev as (
  select user_id, name, props->>'aviso' as aviso, created_at
  from public.product_events
  where name in ('push_enviado', 'push_abierto')
    and user_id not in (select user_id from internos)
),
enviados as (
  select user_id, aviso, created_at as desde,
    lead(created_at) over (partition by user_id, aviso order by created_at) as hasta
  from ev where name = 'push_enviado'
),
marcados as (
  select e.*, exists (
    select 1 from ev a
    where a.name = 'push_abierto' and a.user_id = e.user_id and a.aviso = e.aviso
      and a.created_at >= e.desde and (e.hasta is null or a.created_at < e.hasta)
  ) as abierto
  from enviados e
)
select aviso,
  count(*)                                       as enviados,
  count(*) filter (where abierto)                as abiertos,
  round(100.0 * count(*) filter (where abierto) / count(*), 1) as pct_abiertos,
  count(distinct user_id)                        as usuarios,
  count(distinct user_id) filter (where abierto) as usuarios_que_abrieron
from marcados
where desde >= now() - interval '30 days'
group by aviso
order by aviso;
```

- Es un piso. Solo cuenta tocar el aviso: quien lo vio y abrió la app por su cuenta no suma. Y como
  `push_abierto` entra una vez por aviso y día, si alguien toca el mismo día el aviso de ayer y el de
  hoy, el segundo toque no se registra.
- Los envíos de las últimas horas todavía pueden abrirse: no leas el día de hoy como definitivo.

### Freno por inactividad de los avisos del ritmo

Los tres avisos del ritmo (ventana de configuración, cierre de mes y recordatorio diario de las
19:00) no se le mandan, ni por correo ni por push, a quien no usa la app. La regla vive en `src/lib/rhythm/engine.ts`
(`senalDeVida` y `avisoFrenado`), y los crons de `src/lib/rhythm/cron-service.ts` la aplican.

- **Señal de vida:** el último día activo de la persona, en su zona. Es el más reciente entre su
  último `product_events.local_day` (sin contar `push_enviado`), el día de su último movimiento con `origin <> 'recurring'`
  (`created_at` llevado a su zona) y el día de alta de la cuenta.
- **Dos topes:** el recordatorio diario se manda si `hoy − señal de vida ≤ 3` días
  (`FRENO_DIARIO_DIAS`). La ventana y el cierre, si es `≤ 30` días (`FRENO_MENSUAL_DIAS`).
- **Vuelve solo:** en cuanto la persona abre la app, vuelve a ella o registra algo, la señal de
  vida es de hoy y los avisos vuelven a salir. No hay nada que reactivar a mano.
- **Si la señal de vida no se puede leer, no se envía.**
- Un aviso frenado no reclama el candado: no deja fila en `notification_log`. Cada corrida de
  `/api/rhythm/<job>` devuelve `frenados`, cuántos quedaron frenados (sin ids).
- `frenados` cuenta a cuántas personas frenó la regla en esa corrida, incluidas las que de todos modos
  no iban a recibir el aviso (sin correo o con los correos apagados) y las frenadas porque no se pudo
  leer la señal de vida. No es «correos que dejaron de salir».
- No cambia nada dentro de la app: el aviso in-app sigue con sus reglas de siempre.

Para comprobarlo, correos por día y por tipo (deberían bajar hasta acercarse a las personas con
señales de vida):

```sql
with internos(user_id) as (select null::uuid where false)
select sent_on as dia, kind as aviso,
  count(*) as correos, count(distinct user_id) as usuarios
from public.notification_log
where channel = 'email' and user_id not in (select user_id from internos)
  and sent_on >= current_date - 30
group by 1, 2
order by 1 desc, 2;
```
