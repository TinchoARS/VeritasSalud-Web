# Veritas Salud (web)

Web del recomendador **Veritas Salud**: la persona completa el formulario y en unos segundos ve los planes de prepaga recomendados en la misma página. Reemplaza a la app de AppSheet.

* **En vivo:** https://veritas-salud.vercel.app
* **Modelo y Actor de Apify:** [TinchoARS/VeritasSalud](https://github.com/TinchoARS/VeritasSalud) ([`tinchoars/obrasocialapp`](https://apify.com/tinchoars/obrasocialapp))

## Cómo funciona

1. El navegador manda las respuestas a `POST /api/consulta` (función de Vercel).
2. La función valida las respuestas con el mismo esquema que usa el formulario (`public/schema.js`) y las manda a un webhook (`lib/make.js`). Primero prueba el de n8n con un GET de 3 s: si el flujo contesta, la consulta va a n8n; si no (servidor apagado o arrancando), va al webhook de Make. Si n8n falla rápido (menos de 10 s), también reintenta con Make.
3. n8n o el escenario de Make `Veritas Salud - Web → Apify → respuesta` corren el Actor `tinchoars/obrasocialapp` en Apify y devuelven la predicción en la respuesta del webhook. Tarda unos 5 a 8 segundos.
4. El Tier es el `segmento` que devuelve el Actor (1 a 3, según la probabilidad de ganar $1.000.000 o más: hasta 50 %, hasta 75 % o más de 75 %). La función lo cruza con el catálogo de planes (`lib/recommendations.js`) y devuelve los planes de ese nivel de precio para la ciudad y la edad.

Si la persona deja su correo y marca el permiso, se guarda una fila en la planilla privada `Trama Salud - Consultas web` (Google Sheets): fecha, id de la consulta, correo, Tier, ciudad, edad y cobertura actual. La escribe n8n, o Make si la consulta fue por Make. Sin correo no se guarda nada. El correo nunca llega al Actor. El correo se usa solo para enviar las respuestas de la consulta (sin publicidad): así lo dicen la casilla de permiso, las preguntas frecuentes y la [política de privacidad](public/privacidad.html) (`/privacidad`). Si cambia el uso del correo o lo que se guarda, actualizá los tres textos.

n8n manda las respuestas por correo después de guardar la fila: pide los planes a `GET /api/planes?tier=<1-3>&aglomerado=<código>&edad=<18-35>` (la misma función `recommend` que usa la consulta, con caché de una hora en la CDN) y envía el correo con la API de Gmail de la cuenta de Google de la planilla. Si la consulta la resolvió Make (n8n apagado), la fila se guarda pero no se manda el correo.

El favicon es `public/assets/favicon.svg` (la V y la cruz del logo, en blanco sobre azul), con `public/favicon.ico` (16, 32 y 48 px) y `public/apple-touch-icon.png` (180 px) para los navegadores que no usan SVG. `vercel.json` tiene `cleanUrls`, así que `/privacidad` sirve `privacidad.html`.

## Campos del formulario

Los diez campos son obligatorios en el Actor. Las opciones se probaron contra sus validaciones.

| Campo web | Clave que recibe el Actor | Tipo y valores |
| --- | --- | --- |
| Sexo | sexo | Masculino o Femenino |
| Cobertura actual | cobertura_salud | Obra social, Prepaga o Sin cobertura |
| Nivel educativo | nivel_educativo | 7 niveles, desde sin estudios hasta universitario completo |
| Empleo registrado | formalidad_empleo | Sí o No |
| Horas de trabajo | horas_semana | Número de 1 a 168, admite decimales |
| Edad | edad | Entero de 18 a 35: el producto apunta a un público joven y el modelo se entrenó con esas edades |
| Trabajo por cuenta propia | cuenta_propia | Sí o No |
| Alquiler de vivienda | alquila | Sí o No |
| Vive en departamento | vive_depto | Sí o No |
| Ciudad o zona urbana | aglomerado | Código de uno de los 32 aglomerados EPH. El Actor devuelve el nombre y la región |

Además, en el último paso hay un bloque opcional con correo y casilla de permiso. Si se completa el correo, el permiso es obligatorio.

## Configuración en Vercel

| Variable | Uso |
| --- | --- |
| N8N_WEBHOOK_URL | URL pública del webhook de n8n. Es un secreto: quien la tenga puede correr el Actor |
| MAKE_WEBHOOK_URL | URL del webhook del escenario de Make, el respaldo cuando n8n no responde. También es un secreto |

- Con al menos una de las dos variables cargada, `GET /api/consulta` responde `{"mode":"live"}`.
- Sin ninguna y fuera de producción (por ejemplo en local), la web entra en modo demo: muestra un resultado de ejemplo con Tier 2, marcado como tal. Sirve para trabajar el diseño sin gastar créditos de Make.
- En producción sin ninguna de las dos, la API responde 503 y la página avisa que el servicio no está disponible.

`vercel.json` le da a la función hasta 60 segundos; la consulta tarda unos 5 a 8.

## Errores

| Situación | Respuesta de la API | Qué ve la persona |
| --- | --- | --- |
| Falta un campo, una opción no existe o el correo está mal escrito | 422 con el mensaje | Vuelve al formulario con el mensaje |
| Correo sin permiso | 422 | Vuelve al formulario con el mensaje |
| El Actor marca la respuesta como inválida | 422 con `status: "invalid"` y los campos | "Revisá tus respuestas" con la lista de campos |
| n8n, Make o Apify fallan, o tardan más de 55 s | 502 | "Volvé a intentar", con botón para reintentar |

## Catálogo de planes

La web usa la versión enriquecida de `base_limpia.csv`, con quintiles de precio y 32 columnas de aglomerados EPH. Para actualizar la copia que incluye Vercel, ejecutá `node scripts/import-plans.mjs <ruta-al-csv>` y volvé a desplegar. El importador toma el período más reciente del archivo y conserva las tarifas de contratación directa de todas las franjas de edad. Los planes que ya están en `lib/plans.json` mantienen su Tier; los nuevos lo toman de `quintil_precio`.

Con quintiles del 1 al 5, Tier 1 corresponde a los quintiles 1 y 2, Tier 2 al 3 y Tier 3 al 4 y al 5. Si el archivo trae solo 3 grupos de precio, cada grupo es su Tier. La web cruza esos grupos con el aglomerado que devuelve el Actor y con la edad del formulario. Si hay más de una tarifa del mismo plan para ese perfil, muestra el rango. Los importes son referencias históricas del período que se indica en pantalla. [Cuadros tarifarios de la Superintendencia de Servicios de Salud](https://www.argentina.gob.ar/node/470521)

## Desarrollo local

```bash
npm install
vercel dev
```

Sin `MAKE_WEBHOOK_URL` la web arranca en modo demo. Para probar contra Make, cargala en `.env.local` (no se sube al repositorio).
