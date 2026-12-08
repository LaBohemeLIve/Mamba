# Mamba

Aplicación multiusuario desplegada en GitHub Pages y conectada a Supabase.

## Desarrollo local

1. Instala las dependencias: `npm install`.
2. Copia `.env.example` como `.env.local` y completa los valores públicos del proyecto.
3. Ejecuta `npm run dev`.
4. Abre `http://localhost:5173/Mamba/`.

El menú lateral muestra Home y los módulos autorizados para el rol. En el
menú de usuario se encuentran la configuración del perfil, el
tema y el cierre de sesión. El emblema también se usa para la carga y los
iconos de la aplicación. Los formularios de creación y edición se abren en
ventanas modales.

Administración es exclusivo de Admin. Permite configurar nombre o razón social,
slogan e imagen cuadrada de al menos 512 × 512 píxeles (PNG, JPG, WebP o GIF de
hasta 2 MB). Se convierte a PNG de 512 × 512 (en GIF se usa el primer cuadro),
se guarda en Google Drive y se hace pública para
mostrarla antes del inicio de sesión; se utiliza como logo, favicon e icono de
la aplicación. El nombre y el slogan también son públicos. Los campos vacíos
conservan la identidad predeterminada de Mamba. Al reemplazar o quitar una
imagen se intenta eliminar la anterior de Drive. La identidad de las apps ya
instaladas puede tardar en actualizarse según el navegador y el dispositivo.
En el pie se muestra «Sistema Mamba - Desarrollado por Yoe».

Usuarios es exclusivo de Admin. Permite buscar por nombre o correo, filtrar
por rol y estado, ordenar y paginar; crear y editar cuentas, bloquearlas,
desbloquearlas o eliminarlas definitivamente. La cuenta propia no se puede
bloquear ni eliminar, ni se puede quitar el último administrador activo.
Las cuentas nuevas deben cambiar su contraseña inicial antes de acceder.
Después deben iniciar sesión nuevamente; los tokens anteriores ya no permiten
acceder. Los bloqueos también se aplican a las sesiones existentes en el
servidor y requieren iniciar sesión otra vez tras desbloquear la cuenta.

En Home, los administradores disponen de un calendario de consulta con vistas
mensual, semanal y diaria. Muestra los eventos y sus slots con horarios,
incluidos los disponibles; los eventos que cruzan medianoche se agrupan en su
fecha de inicio y los horarios del día siguiente se indican con (+1).

Artistas es privado de Admin y permite gestionar proyectos, sus contactos,
géneros, ranking de convocatoria y último caché en pesos argentinos. Los tipos y
géneros provienen de tablas de referencia; su edición se incorporará después.
La lista admite búsqueda por proyecto, contacto, teléfono, email o ubicación;
filtros combinables por tipo, género y ranking; y páginas de 10, 25 o 50 artistas.
El logo opcional se guarda en Google Drive y se muestra en la lista. Se puede
reemplazar o quitar al editar; los archivos admitidos son PNG, JPG, WebP y GIF
de hasta 2 MB.

Reservas es un módulo exclusivo de Admin: calendario mensual, semanal y diario
de las salas de ensayo. Cada reserva es de un artista existente o ingresado a
mano, ocupa un único bloque aunque dure varias horas y no puede superponerse con
otra reserva activa de la misma sala (restricción de exclusión en la base). Se
pueden editar, mover de día u hora, duplicar, cancelar y repetir semanalmente
durante N semanas. Las reservas que terminan después de medianoche se muestran
en su día de inicio.

Facturación es un módulo exclusivo de Admin con tres pestañas. Artículos y
Servicios administra lo que se venderá (los artículos piden stock inicial y su
stock se modifica por separado; los servicios no tienen stock). Medios de Pago
separa Efectivo, que no se puede eliminar, de los pagos virtuales, que se crean,
editan y eliminan; todos se pueden activar y desactivar. Registro muestra todas
las acciones del módulo con el usuario que las realizó; se genera con triggers
de base de datos y no puede escribirse desde el cliente.

Salas de ensayo es un módulo exclusivo de Admin con dos pestañas. Salas permite
crear, editar, eliminar, activar y desactivar salas (nombre, capacidad
recomendada, descripción opcional y marca de sala de grabación). Horarios
configura la apertura y el cierre de cada día de la semana, de forma global para
todas las salas; los días pueden quedar cerrados y, si el cierre es anterior a la
apertura, la sala cierra al día siguiente dentro de la misma jornada.
Promociones permite crear, editar y eliminar promociones con nombre, horas
mensuales e importe.

Contactos es una agenda exclusiva de Admin con categorías Artista y No artista.
Permite crear, editar, eliminar, buscar y filtrar contactos por categoría o
etiqueta, y consultar los datos originales importados. Los contactos de artista
se vinculan a proyectos existentes o crean uno nuevo. La coincidencia automática
ignora mayúsculas y espacios repetidos; si hay varios proyectos coincidentes,
el vínculo queda pendiente y se puede seleccionar manualmente. Desde la agenda
se puede abrir el perfil del proyecto vinculado. Eliminar un
contacto no elimina su proyecto.

Contactos se divide en tres pestañas: Contactos, Etiquetas (editor) y Archivados.
Archivar un contacto (desde su menú o en masa) lo oculta de las listas sin
borrarlo; desde Archivados se puede restaurar o eliminar.

Las etiquetas se muestran con colores (los asignados en el editor o uno
automático por nombre). «Etiquetar seleccionados» agrega o quita etiquetas a
los contactos marcados, y la pestaña Etiquetas permite crear, renombrar
(fusionando si el nombre ya existe), recolorear y eliminar etiquetas; eliminar
una etiqueta la quita de todos los contactos.

Los contactos importados conservan todos sus campos originales; los datos
desconocidos de los proyectos importados quedan sin completar.
La selección múltiple y «seleccionar todos» abarcan solo la página visible;
al cambiar de página o filtros se limpia la selección. La eliminación solicita
confirmación y no elimina los artistas vinculados. Las acciones individuales
están en el menú de tres puntos.

Los teléfonos nuevos o modificados deben contener entre 10 y 12 dígitos, o
entre 13 y 15 si ya incluyen 549; se permiten espacios, paréntesis, guiones y un
signo + inicial. Los datos importados sin modificar se conservan aunque tengan
otro formato. Para WhatsApp se quitan separadores y se antepone literalmente 549
si no está presente; los números que no cumplen el formato no tienen enlace.
Esto comprueba la estructura, no que el número exista o tenga WhatsApp.
Los teléfonos válidos se guardan en formato `+549` seguido de los dígitos, tanto
para contactos existentes como al crear o editar. Los valores inválidos y los
campos con varios números que incluyan alguno inválido se conservan intactos;
en los contactos modificados por la normalización inicial queda una copia de
los teléfonos anteriores en la base de datos.

Acuerdos es privado de Admin. Permite buscar, filtrar, crear, editar y eliminar
acuerdos para shows, con paginación. Si el sonido no está incluido, se indica
su costo en pesos argentinos; si está incluido, no se guarda un importe.

Los estilos de los componentes se definen con StyleX y se compilan mediante el
plugin de Vite; `src/styles.css` conserva los estilos globales y los temas.

El módulo Slots es exclusivo de Admin. La agenda usa la hora de
`America/Argentina/Buenos_Aires` y agrupa cada evento en su fecha de inicio,
incluso si termina al día siguiente. Los slots se definen manualmente dentro del
evento y no pueden superponerse; la asignación de shows se incorporará después.
La agenda presenta los días en filas; solo muestra la escala horaria cuando hay
shows ocupados. Un horario de fin inferior al inicio se interpreta como el día
siguiente. El menú del evento permite mover, duplicar, renombrar y administrar
sus slots. Duplicar conserva los horarios sin copiar shows; vaciar el evento
desvincula los shows y vaciar slots elimina los slots y sus asignaciones.
Cada slot permite asignar un artista, editar el show, vaciarlo o eliminarlo.
Al guardar se conserva una copia independiente de los términos del acuerdo;
también pueden definirse términos personalizados solo para ese show. Modificar
o eliminar un acuerdo del catálogo no altera los shows existentes.
Los slots de un evento se pueden arrastrar desde el control izquierdo o mover
con sus botones. Al reordenarlos conservan su duración y su show; se acomodan
consecutivamente desde el inicio del primer slot, eliminando los espacios entre ellos.
Tras una acción, la semana permanece visible mientras se actualizan sus datos;
si la actualización falla, se advierte que pueden estar desactualizados y se
ofrece reintentar.

## Base de datos

La migración inicial crea `profiles`, activa RLS y registra automáticamente a cada
usuario creado mediante Supabase Auth. Las variables para el cliente son públicas;
las credenciales de administración o la contraseña de PostgreSQL no deben usarse en
el frontend.

### Migraciones desde terminal

La sesión de Supabase del proyecto está aislada mediante
`./scripts/supabase.sh`. El token se lee desde `.supabase-access-token`, un archivo
local ignorado por Git; no se modifica `~/.supabase` ni la autenticación global de
otros proyectos.

Comandos principales:

- Verificar conexión: `npm run supabase -- projects list`
- Crear una migración: `npm run supabase -- migration new nombre`
- Revisar cambios pendientes: `npm run supabase -- db push --dry-run`
- Aplicar migraciones: `npm run supabase -- db push`
- Aplicar mediante URL aislada: `npm run supabase -- db push --db-url "$SUPABASE_DB_URL"`

El proyecto remoto ya está enlazado mediante `supabase/.temp` y usa el pooler
habilitado por Supabase. Si expira el token (actualmente el 10 de diciembre de
2026), genera uno nuevo limitado al proyecto Mamba y reemplaza únicamente
`.supabase-access-token`.

GitHub Actions ejecuta las migraciones antes de construir el frontend. El secreto
`SUPABASE_DB_URL` se configura en **Settings > Secrets and variables > Actions**
y contiene una conexión al pooler, no una clave de servicio. `SUPABASE_SECRET_KEY`
no se expone al navegador ni se incluye en el workflow.

### Servicio de usuarios

La Edge Function `users` usa las claves de Supabase disponibles en su entorno;
la contraseña inicial compartida se configura como secreto `INITIAL_USER_PASSWORD`
y nunca se incluye en el frontend ni en el repositorio. Antes de desplegar el
frontend, aplica las migraciones, configura el secreto y despliega la función:

```sh
npm run supabase -- db push
read -r -s -p 'Contraseña inicial: ' MAMBA_INITIAL_PASSWORD; printf '\n'
printf 'INITIAL_USER_PASSWORD=%s\n' "$MAMBA_INITIAL_PASSWORD" | npm run supabase -- secrets set --env-file /dev/stdin
unset MAMBA_INITIAL_PASSWORD
npm run supabase -- functions deploy users --use-api --no-verify-jwt
```

La contraseña compartida es predecible: otra persona podría acceder a una
cuenta nueva y cambiarla antes de su titular. Es preferible usar invitaciones
o contraseñas temporales únicas.

### Primer acceso de artistas

El login tiene un botón «Crear mi cuenta». Pide el teléfono, lo normaliza y lo busca en artistas y contactos mediante la Edge Function pública `artist-signup` (con límite de intentos por IP y teléfono). Si el artista existe, confirma datos y crea la contraseña; si solo existe un contacto, pide los datos para crear el artista. Se crea un usuario `artista` con el nombre del artista como usuario. El ingreso es con teléfono y contraseña (internamente `<teléfono normalizado>@artistas.mamba.app`). Una cuenta puede tener varios proyectos (`artists.owner_id`). Desde «Mis proyectos» el artista los crea, edita y archiva (`archived_at`; RPC `my_artists`, `save_my_artist`, `archive_my_artist`), sin acceso al ranking ni al teléfono. La función no la despliega el workflow: `npm run supabase -- functions deploy artist-signup`.

### Fechas disponibles

Los artistas ven los slots libres de eventos futuros (`available_slots`) y piden tocar con uno de sus proyectos activos (`request_slot`). Cada pedido queda `pending` en `slot_requests` (un pedido pendiente por slot y proyecto; pueden hacer todos los que quieran) y puede cancelarse (`cancel_slot_request`).

En «Solicitudes de fechas», Admin ve una agenda semanal como la de Slots, con las solicitudes agrupadas por evento y slot; se ocultan los días sin solicitudes. Las pendientes se muestran en amarillo, las confirmadas en verde y un indicador muestra los mensajes no leídos de cada administrador. Al cargar la conversación en una pestaña activa se marcan como leídos los mensajes mostrados. Cada solicitud se abre en una página con dirección propia, compatible con recarga y navegación del navegador, donde se puede conversar y consultar el acuerdo; Admin puede enviar y ajustar un acuerdo personalizado o basado en el catálogo, confirmar o rechazar. Al confirmar, el acuerdo se copia al show y las demás solicitudes pendientes de ese slot se rechazan automáticamente. La conversación queda disponible para consulta, pero se cierra a nuevos mensajes al confirmar, rechazar o cancelar.

### Notificaciones push

Las nuevas solicitudes, los mensajes, los acuerdos y las decisiones generan
avisos persistentes para sus destinatarios y, si estos activaron el dispositivo,
notificaciones Web Push. El layout muestra cómo activarlas; los avisos se pueden
abrir desde el icono de notificaciones junto al menú de usuario. La activación depende del permiso del navegador, HTTPS y
un navegador compatible. En iPhone y iPad se debe agregar Mamba a la pantalla de
inicio y abrirla desde allí. Al cerrar sesión se desactiva la suscripción de ese
dispositivo; cada dispositivo debe activarse por separado.

La cola se procesa una vez por minuto mediante `pg_cron`, `pg_net` y la Edge
Function `push-dispatch`. Los envíos fallidos se reintentan hasta cinco veces;
los avisos permanecen en la bandeja aunque falle el push. Los errores se registran
en los logs de la función y en `push_deliveries.last_error`. El cuerpo del push
no contiene nombres ni mensajes privados.

Para configurar push **una sola vez** en el proyecto enlazado, antes de publicar:

```sh
npm run push:setup
npm run supabase -- functions deploy push-dispatch --use-api --no-verify-jwt
```

El primer comando genera las claves VAPID y el token del despachador, guarda los
secretos en Supabase y Vault, y configura la variable pública de GitHub Actions
`VITE_PUSH_VAPID_PUBLIC_KEY`. Usa las credenciales locales aisladas de Mamba y
se niega a regenerar las claves si la variable ya existe: rotarlas invalida las
suscripciones anteriores. Los secretos no se guardan en el repositorio. El
workflow aplica las migraciones, pero no despliega la Edge Function. En desarrollo
local se puede colocar la misma clave pública en `VITE_PUSH_VAPID_PUBLIC_KEY`;
sin ella se muestra que el servicio no está configurado.

## Despliegue

GitHub Actions despliega `main` mediante GitHub Pages. El repositorio necesita las
variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` configuradas en
**Settings > Secrets and variables > Actions > Variables**.

En Supabase Auth deben estar autorizados:

- `https://labohemelive.github.io/Mamba/`
- `http://localhost:5173/Mamba/`

## Subidas a Google Drive

Todas las subidas pasan por la Edge Function `drive` (`supabase/functions/drive`),
solo para Admin, que usa OAuth con la cuenta dueña de las carpetas. Los secretos
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y `GOOGLE_REFRESH_TOKEN` viven en
Supabase, nunca en el navegador. Para configurarlos:

```sh
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google:auth
npm run supabase -- functions deploy drive --use-api --no-verify-jwt
```

Carpeta de Venues: `1FsSMTL6vHFv2JmW1ahquMCi9YJy2zKbQ` (`DRIVE_VENUES_FOLDER_ID`
la sobrescribe). Carpeta de Artistas: `1EyuOvWf1wDjnGpuJZzJJjSMI15jTXW9c`
(`DRIVE_ARTISTS_FOLDER_ID` la sobrescribe). Carpeta de identidad de la app:
`1P-NrRM3hysqgNZcMxfjPIKZXJzm5oTRt` (`DRIVE_BRANDING_FOLDER_ID` la sobrescribe).
La cuenta de Google configurada debe tener permiso para subir y compartir
archivos en esa carpeta. Los archivos subidos quedan visibles
para cualquiera con el enlace. Al desplegar cambios de la función hay que ejecutar
el comando `functions deploy` anterior; el workflow de Pages no despliega funciones.
