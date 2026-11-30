# Revisión de los 43 procedimientos originales

Se reescribieron los 43 textos del catálogo: 15 de Ventas, 9 de Gestoría,
10 de Administración y Facturación, y 9 de Contenido y Publicaciones.
La división 10/33 de la auditoría inicial corresponde a los textos anteriores;
no representa aprobaciones ni deja 10 textos fuera de esta corrección.
Todos los originales tienen ahora una redacción revisada para conservar como borrador.

Los responsables indicados son **cargos funcionales**, no personas creadas ni
designaciones automáticas. La empresa debe identificar a las personas que los
cubren y comprobar sus accesos antes de ejecutar cada procedimiento.
Una ficha no concede permisos, autoriza descuentos, modifica precios, acredita
pagos ni publica avisos por sí sola.

Las condiciones de la empresa que no estaban confirmadas se expresan como
requisitos previos y consultas al propietario: responsables, autorizaciones,
canales, condiciones comerciales y respaldo necesario. No se establecen
presupuestos, facultades o políticas empresariales supuestas.

## Actualización desde el CRM

Esta función **no se ejecuta al desplegar ni automáticamente**. Esta guía no
afirma que los cambios hayan sido aplicados a una base de producción.

1. Ingresar como propietario y abrir **Academy → Procedimientos → Administrar**.
2. Revisar los originales disponibles y las fichas conservadas para revisión
   individual. La disponibilidad mostrada puede cambiar por otra edición.
3. Pulsar **Actualizar borradores originales** para actualizar solo los
   originales que todavía cumplen las condiciones de seguridad.
4. Revisar los conteos devueltos y abrir **Editar borrador** en cada ficha
   actualizada para comprobar el texto, responsable y requisitos.
5. Resolver con las áreas responsables las decisiones pendientes de la empresa.
   La actualización termina en **Borrador**, sin aprobar, publicar ni asignar lecturas.

Las acciones de carga son distintas:

- **Cargar plantillas como borradores** crea los originales que todavía no existen
  y conserva las fichas existentes.
- **Completar plantillas vacías** completa únicamente las plantillas vacías que
  cumplen su comprobación de integridad; no sustituye redacciones editadas.
- **Actualizar borradores originales** reemplaza los textos iniciales anteriores
  intactos por los corregidos; no crea las fichas que faltan.

## Qué se puede reemplazar

La actualización examina exclusivamente los 43 identificadores originales.
Para reemplazar una ficha exige su grupo correcto, una sola versión en estado
**Borrador**, revisión válida, contenido idéntico a la plantilla legacy completa
y ausencia de historial, validación técnica, aprobación, publicación o asignación.

Se conservan las redacciones editadas, los cuestionarios agregados, las fichas con
otras versiones o estados y las que tienen actividad previa. Los procedimientos
personalizados quedan fuera del conjunto y no se modifican ni se cuentan como originales.
Las fichas que ya tienen el texto corregido se reconocen sin volver a escribirlo.

Cada escritura compara la revisión y la versión completa que se leyeron
(compare-and-set). Si alguien edita o cambia el estado mientras se procesa una
ficha, esa actualización se omite y se informa para recargar y revisar.
La comprobación es por ficha: puede haber una actualización parcial del conjunto.
Repetir la acción permite continuar sin duplicar la corrección ni su historial.

| Conteo del resultado | Significado |
| --- | --- |
| Borradores actualizados | Originales reemplazados y conservados en Borrador. |
| Ya corregidos | Borradores con el texto corregido; no se volvieron a escribir. |
| Conservados para revisión individual | Originales ausentes, editados, protegidos por su estado/actividad o que cambiaron durante la operación. |

## Revisión posterior

Los 19 procedimientos de Gestoría y Administración y Facturación requieren
validación técnica del perfil **Gestoría / Contabilidad** antes de la aprobación
del propietario. Los otros 24 también deben ser revisados por su responsable y
por el propietario; la corrección no los aprueba.

Un borrador no llega a la bandeja de revisión técnica hasta que el propietario
complete el motivo y pulse **Enviar a revisión**. Aprobar y poner en vigencia
son transiciones posteriores y separadas. Mientras siga en Borrador, no aparece
como procedimiento vigente para el personal ni genera lecturas asignadas.

## Verificación local

Ejecutar desde la raíz del repositorio. Las pruebas de integración y navegador
utilizan su base temporal; no se deben sustituir sus datos por una conexión de producción.
Estos son los comandos de verificación, no una afirmación de que ya se ejecutaron:

```powershell
node tests/integration/internalProcedureDraftRefresh.integration.test.js
node tests/integration/internalProcedures.integration.test.js
node tests/browser/internalProcedures.browser.mjs
npm run build
```

La comprobación debe cubrir conservación de ediciones y estados protegidos,
reintentos, carreras entre ediciones/transiciones y actualización, y acceso
exclusivo del propietario a la acción y a sus conteos.
