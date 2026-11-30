# Atlas: planificación real y puesta en marcha

## Datos financieros

Compra por Lote y Calendario Financiero consultan `GET /api/admin/tesoreria-estrategica/atlas/snapshot`. El acceso requiere sesión de propietario y una autorización de PIN de Tesorería vigente. Las respuestas y los escenarios son privados y no deben almacenarse en una caché compartida.

El corte se calcula en la fecha de Argentina. Los importes del contrato de planificación se expresan en centavos enteros y se mantienen separados por moneda. Las referencias de Stock conservan el identificador de origen. Importar una referencia permite preparar una propuesta: no registra una nueva compra del vehículo.

El snapshot combina cuentas, conciliación, cajas protegidas, reserva, cuotas, egresos pendientes, gastos fijos, reglas recurrentes y compromisos de compra de Stock. Los pagos activos ya incluidos en las cuentas no vuelven a sumarse como cobros futuros. Las cuotas se proyectan por su saldo pendiente y participación propia verificable. Las obligaciones conservan un identificador estable para evitar duplicaciones.

Los saldos desconocidos y el piso de liquidez sin configurar quedan como desconocidos. La pantalla muestra las advertencias de origen; corresponde corregir el registro o conciliar en Tesorería antes de utilizar una capacidad de compra. La lectura del snapshot no inicializa cajas, configura reglas ni altera movimientos.

## Propuestas y escenarios

La propuesta admite unidades ingresadas manualmente y referencias verificables de Stock, condiciones por moneda, gastos, participación propia y planes de pagos. Las fechas y cobros de venta ingresados por el propietario son estimaciones: no equivalen a cobros confirmados ni garantizan recuperación de capital.

La capacidad y el piso conservadores se calculan sin anticipar cobros de ventas estimadas. La recuperación del capital se presenta en una proyección hipotética separada. Si se excluyen compromisos del calendario para comparar un caso parcial, ese resultado no confirma una capacidad de compra.

Los escenarios se guardan por propietario mediante `/atlas/scenarios`, separados por `purchase_lot` y `calendar`. Se conserva la propuesta, no una autorización de gasto ni una copia que reemplace los registros contables. Al abrir un escenario guardado se debe comprobar la fecha de corte, los datos actuales y los vencimientos antes de volver a evaluar. Guardar o calcular no registra compras, pagos ni transferencias.

## Publicaciones

1. Guardar los horarios reales en Configuración → General.
2. Asignar las unidades a vendedores activos, elegir canales y marcar las unidades listas para publicar. El responsable de Contenido es opcional; Dirección conserva la supervisión.
3. Revisar el panel **Puesta en marcha de publicaciones**. Informa horarios, activación de agenda, asignaciones y comparables insuficientes.
4. Probar el circuito con usuarios autorizados: auditoría, error documentado, corrección con evidencia y reverificación.
5. Para habilitar el cron del servidor, configurar `CRON_SECRET` y `AUTOSPORTING_ATLAS_PUBLICATION_SCHEDULE=1` en el entorno de despliegue. No guardar secretos en Git ni en variables públicas. La ruta `/api/internal/jobs/publication-quality` exige autorización Bearer y respeta la jornada laboral.

La programación diaria está en `vercel.json`. El panel indica que la configuración habilita el proceso; no certifica que el proveedor de hosting haya ejecutado la tarea. Dirección mantiene el botón **Sincronizar tareas**. Los comparables y la revisión de avisos externos requieren registro humano; este cambio no integra publicación automática con canales externos.

## Academy

Los 43 procedimientos iniciales contienen borradores operativos revisables. La carga es explícita y no publica versiones ni reemplaza contenido editado. Para instalaciones con plantillas antiguas vacías se ofrece completar únicamente esos borradores intactos.

El propietario debe revisar responsables, documentación, límites de autorización y excepciones de cada ficha con el equipo. Gestoría y Administración mantienen la validación técnica antes de aprobación. No se incorporan tasas, plazos legales ni políticas comerciales supuestas. Solo una versión publicada pasa a ser vigente para los roles autorizados.

El propietario también puede crear procedimientos adicionales, incorporar personal nuevo a la lectura de una versión vigente y consultar el texto de las dificultades reportadas. La incorporación conserva lecturas ya realizadas e incluye solo empleados activos elegibles. Las dificultades del resto del personal son visibles únicamente para el propietario.

## Verificación aislada

Las pruebas de integración y navegador usan MongoDB temporal y usuarios de prueba. No requieren credenciales ni una base de producción. El PIN de prueba se genera en cada ejecución. Las capturas se guardan fuera del código fuente.

La puesta en producción requiere fusionar y desplegar el cambio, configurar las variables del servidor si se desea el cron y ejecutar las acciones de contenido desde las cuentas autorizadas. Este documento no afirma que esos pasos se hayan realizado en el entorno real.
