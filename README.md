# Veritas Salud (web)

Web del recomendador Veritas Salud: la persona completa el formulario y en unos segundos ve los planes de prepaga recomendados en la misma página. Reemplaza a la app de AppSheet.

* **En vivo:** https://veritas-salud.vercel.app
* **Modelo y Actor de Apify:** [TinchoARS/VeritasSalud](https://github.com/TinchoARS/VeritasSalud) ([`tinchoars/obrasocialapp`](https://apify.com/tinchoars/obrasocialapp))

## Cómo funciona

1. El navegador manda las respuestas a `POST /api/consulta` (función de Vercel).
2. La función valida las respuestas con el mismo esquema que usa el formulario (`public/schema.js`) y las manda a un webhook (`lib/make.js`). Primero prueba el de n8n con un GET de 3 s: si el flujo contesta, la consulta va a n8n; si no (servidor apagado o arrancando), va al webhook de Make. Si n8n falla rápido (menos de 10 s), también reintenta con Make.
3. n8n o el escenario de Make `Veritas Salud - Web → Apify → respuesta` corren el Actor `tinchoars/obrasocialapp` en Apify y devuelven la predicción en la respuesta del webhook. Tarda unos 5 a 8 segundos.
4. El Tier es el `segmento` que devuelve el Actor (1 a 3, según la probabilidad de ganar $1.000.000 o más: hasta 50 %, hasta 75 % o más de 75 %). La función lo cruza con el catálogo de planes (`lib/recommendations.js`) y devuelve los planes de ese nivel de precio para la ciudad y la edad.

### Dónde se guardan las consultas

Si la persona deja su correo y marca el permiso, la propia web (`lib/db.js`) guarda la consulta en Supabase. Sin correo no se guarda nada, y el correo nunca llega al Actor.

- **Proyecto:** `veritas-salud` (id `adqpdxavvoqipqmysuam`), plan gratis, región Washington (`us-east-1`, la misma de las funciones de Vercel). Se creó desde Vercel (**Storage → Create Database → Supabase**) y está conectado a este proyecto en Production y Preview, así que Vercel carga solo las variables `SUPABASE_*` y `POSTGRES_*`.
- **Tabla `consultas`:** `id_consulta`, `fecha`, `tier` (nivel de precio recomendado, de 1 a 3, que sale de la probabilidad de ingreso alto: 1 si es ≤ 0,5, 2 hasta 0,75 y 3 por encima), `ingreso_estimado` (la clase que predijo el modelo para el ingreso total individual mensual: «Menos de $1.000.000» o «$1.000.000 o más»), `ciudad`, `region`, `edad`, `cobertura`, `planes_disponibles`, `periodo_catalogo` y `duracion_seg` (segundos hasta tener el resultado).
- **Tabla `contactos`** (se une por `id_consulta`): `email`, `consentimiento_fecha`, `version_politica` (`privacyVersion` en `lib/db.js`, que hay que cambiar si cambia la política), `correo_enviado`, `error_envio` y `enlace_abierto_fecha` (la primera vez que se abre el enlace del correo; el token lleva el id de la consulta).
- Las fechas van en hora de Argentina y sin fracciones de segundo (`timestamp` sin zona, armado por `argentinaTime()` en `lib/db.js`).
- Las dos tablas tienen RLS y ningún permiso para `anon` ni `authenticated`: solo escribe la clave secreta del servidor. Si Supabase falla, la consulta sigue y el error queda en los logs de Vercel («Base de datos: …»).
- **Para ver los datos:** [panel de Supabase](https://supabase.com/dashboard/project/adqpdxavvoqipqmysuam) → **Table Editor** o **SQL Editor**, o desde Vercel en **Storage → veritas-salud → Open in Supabase**. Cada consulta con su correo:

  ```sql
  select * from consultas join contactos using (id_consulta) order by fecha desc;
  ```

  Desde los resultados del SQL Editor, **Export → Download CSV** baja la tabla.
- **Para borrar a alguien que lo pide:** `delete from consultas where id_consulta in (select id_consulta from contactos where lower(email) = lower('correo@ejemplo.com'));` (se lleva también su fila de `contactos`).
- El script que crea las tablas quedó guardado en el SQL Editor del proyecto. `supabase-fulvous-horizon` es la base de otro proyecto (brochure-zorba) y no se usa acá.
- El plan gratis tiene 500 MB, de sobra para este volumen. Supabase pausa los proyectos gratis después de una semana sin actividad; se reactivan desde el panel, y mientras tanto la web responde igual pero los guardados fallan con un error en los logs.

El correo se usa solo para mandar las respuestas de la consulta, sin publicidad. Eso dicen la casilla de permiso, las preguntas frecuentes y la [política de privacidad](public/privacidad.html) (`/privacidad`); si cambia el uso del correo o lo que se guarda, hay que actualizar los tres textos. La planilla `Trama Salud - Consultas web`, donde se guardaba antes, ya no recibe filas.

### Lista de planes, filtro y comparación

Arriba de la lista va el perfil ("Gran Rosario · 27 años · 89 planes disponibles") y debajo "Contratación directa · agosto de 2026", con el período del catálogo. La lista muestra 5 planes según "Ordenar por" (precio más bajo, calidad-precio o mayor cantidad de extras). Al pie, junto a "Valores de referencia…", el botón "Ver los N planes" abre la lista completa en el mismo orden y "Ver solo 5" la vuelve a cerrar.

Al lado del orden está el interruptor "Solo sin copagos informados (N)". Deja solo los planes cuyas tarifas para ese perfil no tienen `permite_copago` en el catálogo; el filtro se aplica antes del orden y del corte de 5, y el botón del pie cuenta los planes filtrados. No aparece si el perfil no tiene planes sin copago o si ninguno lo tiene. Las tarjetas dicen "Puede incluir copagos" o "Sin copagos informados": el catálogo solo informa si un plan permite copago, así que no se afirma que no lo tenga.

Cada tarjeta tiene la casilla "Comparar", hasta 3 planes. Al marcar uno aparece una barra que acompaña el desplazamiento; con 2 o más, "Comparar" abre debajo de la lista una tabla con una columna por plan: cuota de referencia, copagos, cantidad de extras y una fila por cada extra de los planes elegidos (los que comparten más planes primero), con ✓ si el catálogo lo informa y — si no. En el celular, la tabla se desplaza de costado con la primera columna fija; si algún plan queda fuera de la pantalla, arriba aparece "Deslizá la tabla hacia el costado para ver todos los planes" y el borde derecho se desvanece hasta llegar al final. Con 2 o 3 planes elegidos, la barra muestra "Comparar N planes" y "Quitar selección" en una sola línea, así el botón queda a mano mientras se recorre la lista. Comparar no cambia la dirección: formulario, resultado y comparación están en la misma página. La selección se mantiene al cambiar el orden, el filtro o abrir la lista completa. Todo pasa en el navegador (`planList` y `comparisonTable` en `public/app.js`) y funciona igual cuando la persona entra por el enlace del correo.

### Extras, correo y enlace

Si el resultado es Tier 3, arriba de la lista aparece "¿Qué extras te importan?": casillas con los extras del catálogo para ese tier (`extraGroups`, de los más comunes a los menos) y un máximo de 3 elegidos. Los extras se agrupan por el nombre base (`extraGroup` en `public/schema.js`: "Ortodoncia (hasta 18 años)" cuenta como Ortodoncia) y no cuentan las variantes con un límite de edad que la persona ya pasó (`extraAppliesAt`). Con extras elegidos, se muestran los 5 planes (o todos, con "Ver los N planes") que tienen más de los elegidos (a igual cantidad, en el orden elegido), cada uno con los extras que coinciden. Si ningún plan tiene alguno de los elegidos, la página lo avisa y muestra la lista de siempre. Todo pasa en el navegador: la selección no se guarda ni se manda.

La función de la consulta también manda las respuestas por correo (`lib/email.js`), así que funciona igual si la consulta la resolvió n8n o Make. Después de calcular los planes, si hay correo con permiso y está cargada `RESEND_API_KEY`, envía con la API de Resend los 10 planes más económicos (texto y HTML), con `Idempotency-Key` igual al id de la consulta. Espera hasta 6 s; si Resend falla o tarda, la persona igual ve su resultado y la API responde `emailSent: false`. La página dice "Te mandamos estas respuestas a tu correo" solo si salió. Sin la clave no se intenta enviar nada.

El correo trae el botón "Ver todos tus planes": un enlace `/?resultado=<token>` con el tier, el aglomerado, la edad y una huella del correo cifrados con AES-256-GCM (`lib/result-link.js`, clave derivada de `RESULT_LINK_SECRET`). El token va en la consulta (`?`) y no después de `#`, porque el rastreo de clics del correo o algunos clientes de correo pierden lo que va después de `#` y el enlace llegaba vacío. Por eso el token puede quedar en los registros de Vercel, pero solo no sirve: está cifrado y para abrirlo hay que escribir el correo. La página sigue aceptando `#resultado=<token>` para los correos ya enviados. Al abrirlo, la página pide el correo al que llegó y lo manda con el token a `POST /api/resultado`, que lo descifra, comprueba el correo y el vencimiento (30 días) y devuelve los planes calculados con las tarifas vigentes, que la página muestra con la misma lista, filtro y comparación. No se guarda nada.

El favicon es `public/assets/favicon.svg` (la V y la cruz del logo, en blanco sobre azul), con `public/favicon.ico` (16, 32 y 48 px) y `public/apple-touch-icon.png` (180 px) para los navegadores que no usan SVG. `vercel.json` tiene `cleanUrls`, así que `/privacidad` sirve `privacidad.html`.

Los logos de las prepagas están en `public/assets/prepagas/` (PNG sin fondo de 80 px de alto, y Prevención Salud en SVG; el de Premedic se cambió el 11/12/2026 por uno de 2048 px que venía en blanco sobre verde azulado: se invirtió a verde azulado sobre transparente); `public/providers.js` asocia cada `provider` del catálogo a su logo. Se usan en la esquina de cada tarjeta de plan y en la animación de la portada (`#hero-logos`, armada por `heroLogos()` en `public/app.js`): recuadros del mismo tamaño que pasan despacio de derecha a izquierda, en orden aleatorio y sin repetir un logo que ya está en pantalla. En pantallas de 1100 px o más va a la derecha del título, con 3 filas de recuadros de 170 × 76; en tablets va debajo del botón, a todo el ancho (hasta 560 px), con 2 filas de 120 × 54, y en celulares (640 px o menos) con una sola fila de 108 × 48, para que el formulario aparezca antes (`heroLayouts` en `public/app.js`). Si cambia el ancho de la ventana, el carrusel se rearma. Si el sistema pide reducir movimiento, los recuadros quedan quietos. Si se suma una prepaga al catálogo, agregá su logo y su fila en `providers.js`.

## Textos de la página

- **Público:** la pregunta frecuente "¿Para quién es?" y la descripción para buscadores dicen "jóvenes de 18 a 35 años ya incorporados al mercado laboral" (el modelo se entrenó con personas ocupadas). En la portada el rango aparece una sola vez, en la etiqueta de arriba del título ("PARA JÓVENES DE 18 A 35 AÑOS"), y el texto dice "Si ya trabajás, completá tu perfil y encontrá planes de salud para tu edad y ciudad."
- **Botón principal:** "Encontrar mis planes", igual en el encabezado, la portada, las guías y la política de privacidad.
- **Pestaña del navegador:** la portada dice solo "Veritas Salud". La política de privacidad y las notas del blog llevan su propio título seguido de "· Veritas Salud".
- **Recorrido del formulario:** debajo de "Tu trabajo" aparece "Sobre tu ocupación principal" (`.step-label small`, oculto en celulares, donde los pasos van en una fila). Cuando aparece el resultado, la columna "Tu recorrido" se oculta (`.form-layout.finished`) y los planes usan todo el ancho; con "Nueva consulta" vuelve.
- **Resultado:** la sección de cómo funciona se titula "De tu perfil a tus planes."; la pregunta frecuente es "¿Dónde veo mi propuesta?"; mientras se calcula, la página muestra "Armando tu selección de planes"; y si falla, "No pudimos analizar tu perfil en este momento." (`api/consulta.js`).
- **Encabezado:** 90 px de alto en pantallas grandes; en celulares baja a unos 58 px, con el logo de 112 px de ancho.

## Campos del formulario

Los siete campos son obligatorios en el Actor. Las opciones se probaron contra sus validaciones.

| Campo web | Clave que recibe el Actor | Tipo y valores |
| --- | --- | --- |
| Sexo | sexo | Masculino o Femenino |
| ¿Tenés obra social o prepaga? | cobertura_salud | Sí o No. Al Actor le llega «Obra social» o «Sin cobertura»: el modelo agrupa obra social y prepaga como «con cobertura» |
| Nivel educativo | nivel_educativo | 7 niveles, desde sin estudios hasta universitario completo |
| Empleo registrado | formalidad_empleo | Sí o No |
| Horas de trabajo | horas_semana | Número de 1 a 168, admite decimales |
| Edad | edad | Entero de 18 a 35: el producto apunta a un público joven y el modelo se entrenó con esas edades |
| Ciudad o zona urbana | aglomerado | Código de uno de los 32 aglomerados EPH. El Actor devuelve el nombre y la región |

Además, en el último paso hay un bloque opcional con correo y casilla de permiso. Si se completa el correo, el botón para enviar queda deshabilitado hasta que se marque el permiso.

## Configuración en Vercel

| Variable | Uso |
| --- | --- |
| N8N_WEBHOOK_URL | URL pública del webhook de n8n. Es un secreto: quien la tenga puede correr el Actor |
| MAKE_WEBHOOK_URL | URL del webhook del escenario de Make, el respaldo cuando n8n no responde. También es un secreto |
| RESEND_API_KEY | Clave de la API de Resend para mandar las respuestas por correo. Es un secreto. Sin ella no se manda ningún correo |
| RESULT_LINK_SECRET | Clave para cifrar el enlace "Ver todos tus planes" del correo (32 caracteres o más). Es un secreto. Sin ella el correo sale sin enlace. Si se cambia, los enlaces ya enviados dejan de abrir |
| EMAIL_FROM | Opcional. Remitente; por defecto `Veritas Salud <contacto@martinfradejas.work>`. El dominio tiene que estar verificado en Resend |
| EMAIL_REPLY_TO | Opcional. Dirección para las respuestas; por defecto `contacto@martinfradejas.work` |

- Con al menos una de las dos variables cargada, `GET /api/consulta` responde `{"mode":"live"}`.
- Sin ninguna y fuera de producción (por ejemplo en local), la web entra en modo demo: muestra un resultado de ejemplo con Tier 2, marcado como tal. Así se puede trabajar el diseño sin gastar créditos de Make ni de Apify.
- En producción sin ninguna de las dos, la API responde 503 y la página avisa que el servicio no está disponible.

`vercel.json` le da a la función hasta 60 segundos; la consulta tarda unos 5 a 8, más hasta 6 del correo.

Para activar el correo:

1. Crear la cuenta de Resend y agregar el dominio `martinfradejas.work` (Domains → Add Domain). Resend da los registros DNS (DKIM en `resend._domainkey` y MX y SPF en `send`); se cargan en Cloudflare, a mano o con el botón de configuración automática. No tocan el SPF ni los MX de la raíz, que siguen con Cloudflare Email Routing.
2. Cuando el dominio figure como verificado, crear una clave con permiso "Sending access" para ese dominio.
3. Cargarla en Vercel: `vercel env add RESEND_API_KEY production` (pega la clave sin mostrarla) y volver a desplegar con `vercel deploy --prod`.
4. Probar con una consulta que deje un correo propio.

## Errores

| Situación | Respuesta de la API | Qué ve la persona |
| --- | --- | --- |
| Falta un campo, una opción no existe o el correo está mal escrito | 422 con el mensaje | Vuelve al formulario con el mensaje |
| Correo sin permiso | 422 | Vuelve al formulario con el mensaje |
| El Actor marca la respuesta como inválida | 422 con `status: "invalid"` y los campos | "Revisá tus respuestas" con la lista de campos |
| n8n, Make o Apify fallan, o tardan más de 55 s | 502 | "Volvé a intentar", con botón para reintentar |

## Catálogo de planes

La web usa el catálogo `base.csv` (período 202608, 119 planes de 10 prepagas), con 32 columnas de aglomerados EPH, `rango_precio` y `puntos`. Para actualizar la copia que incluye Vercel, ejecutá `node scripts/import-plans.mjs <ruta-al-csv>` y volvé a desplegar. El importador toma el período más reciente del archivo y conserva todas las franjas de edad.

`rango_precio` lo define quien arma el catálogo, por tarifa: 1 si vale menos de $200.000 y 2 si vale $200.000 o más. Un plan puede tener tarifas en los dos rangos: cada perfil ve solo las de su rango. `puntos` es la cantidad de extras del plan. El Tier 1 ve los planes de rango 1 (de entrada); los Tiers 2 y 3 ven los de rango 2 (intermedios), y el 3 además puede elegir los extras que le importan. La web cruza ese rango con el aglomerado que devuelve el Actor y con la edad del formulario. Si hay más de una tarifa del mismo plan para ese perfil, muestra el rango. Los importes son referencias históricas del período que se indica en pantalla. [Cuadros tarifarios de la Superintendencia de Servicios de Salud](https://www.argentina.gob.ar/node/470521)

## Blog

La portada tiene una sección Blog (`#blog`) con dos guías destacadas (PMO y derivación de aportes) y el enlace "Ver todas las guías", que lleva a `/blog` (`public/blog/index.html`), donde están las cuatro. El enlace "Blog" del encabezado de las guías y el "← Todas las guías" de cada nota llevan ahí. Cada guía es una página estática en `public/blog/<slug>.html` (se abre como `/blog/<slug>`) con el mismo encabezado, pie y estilos que el resto del sitio, una invitación a hacer la consulta y los enlaces a las otras guías. Las imágenes están en `public/assets/blog/` en WebP, en dos anchos (720 y 1200 px) que el navegador elige con `srcset`.

El texto sale del PDF editorial "Véritas Salud — Contenido Editorial del Blog". El PDF y las imágenes originales quedan en `contenido/`, que no se sube al repositorio ni a Vercel. Para sumar una guía, copiá una página de `public/blog/`, cambiá el contenido, el título y la descripción, y agregá su tarjeta en `public/blog/index.html` (y en `public/index.html` solo si va entre las destacadas) y su enlace en "Seguí leyendo" de las otras guías.

## Desarrollo local

```bash
npm install
vercel dev
```

Sin `N8N_WEBHOOK_URL` ni `MAKE_WEBHOOK_URL` la web arranca en modo demo. Para probar contra n8n o Make, cargá la URL en `.env.local`, que no se sube al repositorio.
