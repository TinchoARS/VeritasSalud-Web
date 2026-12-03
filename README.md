# Veritas Salud (web)

Web del recomendador **Veritas Salud**: la persona completa el formulario y en unos segundos ve los planes de prepaga recomendados en la misma página. Reemplaza a la app de AppSheet.

* **En vivo:** https://veritas-salud.vercel.app
* **Modelo y Actor de Apify:** [TinchoARS/VeritasSalud](https://github.com/TinchoARS/VeritasSalud) ([`tinchoars/obrasocialapp`](https://apify.com/tinchoars/obrasocialapp))

## Cómo funciona

1. El navegador manda las respuestas a `POST /api/consulta` (función de Vercel).
2. La función valida las respuestas con el mismo esquema que usa el formulario (`public/schema.js`) y llama al webhook de Make.
3. El escenario de Make `Veritas Salud - Web → Apify → respuesta` corre el Actor `tinchoars/obrasocialapp` en Apify, lee la predicción y la devuelve en la respuesta del webhook. Tarda unos 4 segundos.
4. La función cruza el Tier con el catálogo de planes (`lib/recommendations.js`) y devuelve los planes para la ciudad y la edad.

Si la persona deja su correo y marca el permiso, Make guarda una fila en una planilla privada de Google Sheets (Drive de la cuenta de Make): fecha, id de la consulta, correo, Tier, ciudad, edad y cobertura actual. Sin correo no se guarda nada. El correo nunca llega al Actor.

## Campos del formulario

Los diez campos son obligatorios en el Actor. Las opciones se probaron contra sus validaciones.

| Campo web | Clave que recibe el Actor | Tipo y valores |
| --- | --- | --- |
| Cobertura actual | cobertura_salud | Obra social, Prepaga o Sin cobertura |
| Edad | edad | Entero de 1 a 120. El modelo se entrenó con personas de 18 a 30 años: con menos edad calcula el Tier como si tuviera 18 y con más, como si tuviera 30 |
| Nivel educativo | nivel_educativo | 7 niveles, desde sin estudios hasta universitario completo |
| Sexo | sexo | Masculino o Femenino |
| Empleo registrado | formalidad_empleo | Sí o No |
| Personas en el lugar de trabajo | tamano_establecimiento | Hasta 5, De 6 a 40, Más de 40 o "No sé" (se manda como código 1) |
| Horas de trabajo | horas_trabajo | Número de 1 a 168, admite decimales |
| Calificación ocupacional | calificacion_ocupacion | Profesional, Técnico, Operario o No calificada |
| Ciudad o zona urbana | aglomerado | Código de uno de los 32 aglomerados EPH. El Actor devuelve el nombre y la región |
| Alquiler de vivienda | inquilino | Sí o No |

Además, en el último paso hay un bloque opcional con correo y casilla de permiso. Si se completa el correo, el permiso es obligatorio.

## Configuración en Vercel

| Variable | Uso |
| --- | --- |
| MAKE_WEBHOOK_URL | URL del webhook del escenario de Make. Es un secreto: quien la tenga puede correr el Actor |

- Con la variable cargada, `GET /api/consulta` responde `{"mode":"live"}`.
- Sin la variable y fuera de producción (por ejemplo en local), la web entra en modo demo: muestra un resultado de ejemplo con Tier 2, marcado como tal. Sirve para trabajar el diseño sin gastar créditos de Make.
- En producción sin la variable, la API responde 503 y la página avisa que el servicio no está disponible.

`vercel.json` le da a la función hasta 60 segundos; el escenario responde en unos 4.

## Errores

| Situación | Respuesta de la API | Qué ve la persona |
| --- | --- | --- |
| Falta un campo, una opción no existe o el correo está mal escrito | 422 con el mensaje | Vuelve al formulario con el mensaje |
| Correo sin permiso | 422 | Vuelve al formulario con el mensaje |
| El Actor marca la respuesta como inválida | 422 con `status: "invalid"` y los campos | "Revisá tus respuestas" con la lista de campos |
| Make o Apify fallan, o tardan más de 55 s | 502 | "Volvé a intentar", con botón para reintentar |

## Catálogo de planes

La web usa la versión enriquecida de `base_limpia.csv`, con quintiles de precio y 32 columnas de aglomerados EPH. Para actualizar la copia que incluye Vercel, ejecutá `node scripts/import-plans.mjs <ruta-al-csv>` y volvé a desplegar. El importador toma el período más reciente del archivo y conserva las tarifas de contratación directa de todas las franjas de edad. Los planes que ya están en `lib/plans.json` mantienen su Tier; los nuevos lo toman de `quintil_precio`.

Con quintiles del 1 al 5, Tier 1 corresponde a los quintiles 1 y 2, Tier 2 al 3 y Tier 3 al 4 y al 5. Si el archivo trae solo 3 grupos de precio, cada grupo es su Tier. La web cruza esos grupos con el aglomerado que devuelve el Actor y con la edad del formulario. Si hay más de una tarifa del mismo plan para ese perfil, muestra el rango. Los importes son referencias históricas del período que se indica en pantalla. [Cuadros tarifarios de la Superintendencia de Servicios de Salud](https://www.argentina.gob.ar/node/470521)

## Desarrollo local

```bash
npm install
vercel dev
```

Sin `MAKE_WEBHOOK_URL` la web arranca en modo demo. Para probar contra Make, cargala en `.env.local` (no se sube al repositorio).
