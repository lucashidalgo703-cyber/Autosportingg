// Draft operating instructions grounded in the existing CRM. No company policy,
// fiscal ruling, employee permission or approval is created by this content.
const financeAccess = 'La ejecución exige acceso efectivo a Finanzas y permisos de escritura para registrar; las cuentas requieren el acceso correspondiente a Caja. Tener solo Cuotas o Cobranzas no habilita las API financieras actuales.';
const staffHandoff = 'Gestoría / Contabilidad no opera Finanzas generales ni Caja. El lector Administrativo sin los permisos financieros reúne la referencia y deriva al responsable de Finanzas; no usa credenciales ajenas ni elige otro módulo para eludir el bloqueo.';
const invoiceAccess = 'Facturación / ARCA solo está habilitada al propietario y a Gestoría / Contabilidad. Administrativo y Administrador general no registran ni editan allí, aunque puedan leer este procedimiento; entregan el respaldo al responsable documental.';
const uncertainPayment = 'Si una confirmación pierde su respuesta, consultar el registro y los movimientos antes de actuar otra vez. Conservar la referencia del intento; no iniciar otro pago, recibo o gasto para probar si el primero quedó guardado.';

export const adminProcedureDrafts = [
    // admin-1 · Registro de comprobantes
    {
        objective: 'Registrar facturas de ventas o compras de vehículos ya emitidas o recibidas, vinculadas a la operación correcta y con su archivo verificable, sin confundir registro documental con emisión fiscal ni con cobro o pago.',
        responsible: 'Gestoría / Contabilidad · responsable del registro de comprobantes',
        requirements: [
            invoiceAccess,
            'Disponer del comprobante fuente y de la venta o unidad adquirida que corresponda. Si falta el origen, resolver su identificación antes de registrar; no crear una venta o unidad ficticia para completar el formulario.',
            'Para el primer uso, el propietario y el contador deben validar qué documentos se registran en cada vista y quién revisa los datos fiscales. Esta ficha no decide tipo de comprobante, alícuota ni oportunidad de emisión.'
        ],
        documents: [
            'Factura fuente y referencia de la venta o compra: unidad, dominio o identificador, contraparte e identificador de la operación.',
            'Datos del comprobante: tipo, punto de venta, número, fecha, total, moneda original y CUIT / DNI de la contraparte. CAE, vencimiento y observaciones se copian del respaldo cuando correspondan.',
            'PDF o imagen JPG, PNG o WebP legible, de hasta 3 MB. Conservar el original recibido; una captura de transferencia es evidencia de pago y no reemplaza una factura.'
        ],
        steps: [
            'Abrir Facturación / ARCA. Elegir Emitidas · Ventas o Recibidas · Compras y buscar por factura, vehículo, dominio o contraparte para comprobar que el documento no esté registrado.',
            'Elegir Registrar factura. En Emitidas seleccionar la venta; en Recibidas seleccionar la unidad comprada. Cotejar unidad y contraparte antes de guardar: la relación con la operación queda fijada al registrar.',
            'Completar los datos del comprobante según su fuente. Verificar el total y la moneda original; no convertir importes ni completar datos fiscales a partir de supuestos del CRM.',
            'Seleccionar el archivo correcto y guardar. Si todavía no se tiene un adjunto válido, conservar expresamente ese pendiente y adjuntar después desde el mismo registro; no presentar el comprobante como revisado.',
            'Si los datos quedaron registrados y falló la carga del archivo, usar Reintentar adjunto o Adjuntar factura en esa misma fila. No repetir Registrar factura para resolver un fallo de adjunto.',
            'Abrir Ver factura y cotejar archivo, número, contraparte, unidad, moneda y total con la fuente. Comprobar que el archivo sea legible y corresponda a esa fila.',
            'Registrar las observaciones pendientes en el registro documental y comunicar las diferencias al responsable técnico. Los cobros y pagos se comprueban por su circuito financiero, sin crear movimientos desde esta ficha.'
        ],
        checklist: [
            'Vista emitida o recibida y operación correctas; no existe otro registro del mismo documento.',
            'Contraparte, identificadores, fecha, moneda y total coinciden con el documento fuente.',
            'Adjunto legible y verificado, o pendiente de archivo identificado sin duplicar la factura.',
            'El registro documental no se utilizó como prueba de acreditación ni como emisión ante ARCA.'
        ],
        errors: [
            'Registrar una segunda factura porque la primera quedó sin adjunto.',
            'Elegir otra operación para salvar un faltante o cambiar la moneda para hacer coincidir totales.',
            'Confundir la fecha del comprobante con la fecha de carga del archivo.'
        ],
        exceptions: [
            'Si no aparece la venta o unidad correcta, detener el registro y derivar su identificación; no vincular temporalmente a otra.',
            'Si el archivo es ilegible o no es admitido, solicitar una copia válida. No alterar el contenido del comprobante para que pase la carga.',
            'Si hay un documento duplicado o una relación errónea ya guardada, revisar su corrección o anulación documental con motivo; no borrar evidencia ni dar por anulada la factura fiscal.'
        ],
        limits: [
            'Registrar o anular el registro del CRM no emite, presenta ni anula un comprobante en ARCA y no mueve saldos de cuentas.',
            'Los datos fiscales y su corrección requieren la validación del contador. El acceso al procedimiento no concede acceso a Facturación.'
        ],
        askOwner: [
            'Solicitar resolución antes de registrar cuando no se puede identificar la operación, hay un duplicado o se pide cambiar el vínculo de un documento ya registrado.',
            'Pedir al propietario que designe al ejecutor habilitado si quien recibió el comprobante no tiene acceso a Facturación; no ampliar permisos por iniciativa del operador.'
        ],
        referral: [
            'A Gestoría / Contabilidad: documento, operación y diferencia concreta. Al contador: duda fiscal con el comprobante original. A Finanzas: verificación separada del cobro o pago.'
        ]
    },
    // admin-2 · Control de pagos
    {
        objective: 'Verificar y registrar una salida de fondos por el circuito de su obligación, identificando beneficiario, saldo, moneda, cuenta y respaldo, sin duplicar pagos ni confundir una acción del CRM con una transferencia bancaria.',
        responsible: 'Responsable de Finanzas · operador autorizado de pagos',
        requirements: [
            financeAccess,
            staffHandoff,
            'Antes de ejecutar, contar con la autorización del importe, beneficiario y cuenta de origen, y con el respaldo que acredita el pago realizado o la instrucción válida de registrarlo. Si no existe una facultad aplicable, pedir la decisión al propietario; no inventar un umbral.',
            'Identificar si se trata de un egreso pendiente, gasto fijo, pago a propietario o compra de stock. Las compras, liquidaciones y pagos especiales conservan su módulo de origen; no se sustituyen por un egreso genérico.'
        ],
        documents: [
            'Obligación y su identificador, operación o unidad relacionada, beneficiario, saldo pendiente y moneda.',
            'Autorización y comprobante o referencia del pago externo, con fecha, importe y cuenta de origen. Registrar la referencia en Notas sin exponer credenciales bancarias.',
            'Movimientos anteriores y estado actual de la obligación, incluidos pagos parciales y anulaciones.'
        ],
        steps: [
            'Abrir el registro de origen y Finanzas → Movimientos. Buscar beneficiario, operación, concepto, fecha y moneda; revisar activos, pendientes y anulados para identificar si el desembolso ya fue registrado.',
            'Contrastar el saldo exigible con pagos anteriores y respaldo. Verificar que el importe a registrar corresponda a la obligación y a su moneda; si supera el saldo o requiere compensar otra operación, detenerse y pedir resolución documentada.',
            'Si existe un egreso pendiente del mismo pago, abrir ese movimiento y revisar concepto, vínculo, cuenta y moneda. Registrar su pago por la edición de ese registro; no crear otro egreso además del pendiente.',
            'Para un gasto fijo, ir a Finanzas → Gastos Fijos, elegir el período y usar Pagar. Resolver expresamente la opción Registrar egreso en caja / cuenta según el procedimiento de gastos fijos; no duplicar un pago ya existente en Movimientos.',
            'Para una deuda con el propietario de un vehículo, abrir Finanzas → Pagos Disp., localizar la operación y elegir Pagar. En Registrar Pago a Propietario revisar Monto, Moneda, Cuenta Origen y Notas; usar Confirmar Pago únicamente con la autorización y el respaldo de ese beneficiario.',
            'Para compra de stock, taller, empresa o liquidación con circuito específico, continuar desde su registro de origen con el operador autorizado. Si ese circuito o la autorización no están identificados, detener el registro y derivar; no usar Pagos Disp. para otro tipo de acreedor.',
            'Antes de confirmar, comprobar que la cuenta esté activa, sea la cuenta realmente utilizada y tenga la misma moneda. Verificar el medio y la fecha del pago; no elegir la primera cuenta del selector por defecto.',
            'Confirmar una sola vez y comprobar después el movimiento activo, el saldo pendiente de la obligación y el efecto en la cuenta. Conservar el identificador del movimiento y la referencia del respaldo.',
            uncertainPayment
        ],
        checklist: [
            'Beneficiario, obligación, cuenta e importe autorizados; moneda coherente en registro y respaldo.',
            'Existe un solo movimiento por el desembolso; un pendiente previo se resolvió sin crear un duplicado.',
            'Pago parcial o total y saldo restante verificados en el origen, no solo en el aviso de éxito.',
            'La transferencia o entrega real de dinero se comprobó fuera de la mera acción de guardar en el CRM.'
        ],
        errors: [
            'Usar Confirmar Pago como si enviara una transferencia bancaria: el CRM registra el movimiento contable.',
            'Pagar desde Gastos Fijos y volver a crear el mismo egreso en Movimientos.',
            'Usar Pago a Propietario para una compra de stock u otra deuda, o registrar en una moneda distinta sin resolución de Finanzas.'
        ],
        exceptions: [
            'Si no hay cuenta activa de la moneda correcta, no usar otra moneda ni otra cuenta como sustituto. El propietario o responsable autorizado debe resolver la cuenta y la instrucción de pago.',
            'Si el dinero ya salió pero no se puede confirmar su registro, conservar el comprobante y dejar la revisión pendiente. No ordenar otro pago ni crear una compensación.',
            'Si se requiere distribuir, transferir o ajustar cajas estratégicas, derivar a Tesorería con su rol y PIN vigentes. Una asignación de caja no sustituye el registro de la salida real.'
        ],
        limits: [
            'Este control no autoriza nuevos gastos, anticipos, beneficiarios ni cambios de moneda. No define importes máximos ni prioridades comerciales.',
            'El PIN protege los circuitos de Tesorería que lo exigen; no se comparte ni convierte todos los movimientos de Finanzas en operaciones autorizadas.',
            'Una reversión contable no devuelve por sí misma dinero a la cuenta bancaria.'
        ],
        askOwner: [
            'Pedir decisión antes de pagar si faltan facultades, autorización del beneficiario/cuenta/importe, o si hay una diferencia, exceso, compensación o duplicado posible.',
            'Solicitar revisión conjunta de Finanzas antes de anular o revertir un pago que sí ocurrió; separar el error de registro de una devolución real.'
        ],
        referral: [
            'Al responsable de Finanzas: identificador de obligación, moneda, importe, movimientos encontrados y comprobante. Al propietario: decisión pendiente y alternativa concreta, sin enviar claves ni PIN.'
        ]
    },
    // admin-3 · Registro de cobranzas
    {
        objective: 'Registrar o vincular un cobro efectivamente verificado a su venta, cuota, seña o gestoría, diferenciando comprobantes del portal, cobros manuales y distribución en Tesorería, con una única imputación y sin acreditar dinero por una captura.',
        responsible: 'Responsable de Finanzas · operador autorizado de cobranzas',
        requirements: [
            financeAccess,
            staffHandoff,
            'Identificar comprador, operación, unidad, destino del cobro, moneda y cuenta activa. La recepción de un archivo o aviso no acredita el dinero; la persona autorizada debe cotejar el ingreso real.',
            'Antes de usar un circuito manual sin movimiento de caja, obtener instrucción y evidencia de Finanzas sobre su tratamiento; no usarlo como alternativa a una cuenta faltante.'
        ],
        documents: [
            'Comprobante y referencia verificable del ingreso, importe, moneda, fecha y medio; para efectivo, constancia del dinero efectivamente recibido por el responsable autorizado.',
            'Venta, reserva o cuota y sus identificadores; movimientos de ingreso ya registrados y saldo pendiente del destino.',
            'Cuando el comprobante es del portal, archivo y destino mostrados en Comprobantes enviados por el cliente; no sustituirlos por datos de otra operación.'
        ],
        steps: [
            'Abrir la operación → Cobros y cuotas y verificar comprador, vehículo y destino. Revisar los ingresos ya registrados y el saldo pendiente antes de crear cualquier cobro.',
            'Si el cliente envió el comprobante por el portal, abrir Comprobantes enviados por el cliente. Cotejar el archivo con la acreditación real y revisar importe, moneda y destino: saldo/seña, cuota o gestoría.',
            'Si ese ingreso ya existe como movimiento compatible, elegir Vincular sin crear otro cobro y seleccionar el ingreso correcto. Verificar importe, moneda y vínculo; vincular no debe aumentar nuevamente la cuenta.',
            'Si no existe movimiento y la acreditación fue comprobada, elegir Confirmar acreditación y registrar cobro. Seleccionar Cuenta de ingreso activa de la moneda del comprobante y el medio real del pago; confirmar y verificar el resultado.',
            'Si el archivo o los datos no coinciden, usar Solicitar corrección al cliente y escribir la diferencia concreta. No confirmar un importe supuesto ni modificar el destino para hacer coincidir el comprobante.',
            'Para una cuota cobrada fuera del portal, abrir la cuota y Saldar Cuota. Revisar Saldo Pendiente, Cuenta de Caja (Destino), Monto a Cobrar, Método y Notas; elegir la cuenta realmente acreditada de la misma moneda y Registrar Cobro. Un cobro parcial no puede superar el saldo pendiente.',
            'La opción Cobro directo (sin movimiento de caja) y las marcas de cuota cobrada no acreditan una cuenta. Solo continuar con el tratamiento documental autorizado por Finanzas; si falta una cuenta o evidencia, detenerse y derivar.',
            'Para un ingreso de venta que no pertenece a una cuota ni tiene un comprobante pendiente de revisión, usar Cobro manual simple desde la venta. Comprobar el vínculo y los datos del movimiento antes de Registrar Movimiento; no sustituye un plan de cuotas ni una conciliación automática.',
            'Actualizar la operación y comprobar una única imputación, cuenta y saldo resultante. Un cobro de gestoría se controla en su destino; no se resta nuevamente del saldo del vehículo. Ante una conversión pendiente, no inventar una cotización para cerrar el saldo.',
            'Si la pantalla del portal conserva el intento y ofrece Reintentar la misma acción, utilizar ese intento. Ante otro resultado incierto, consultar el registro antes de repetir. La distribución de un ingreso ya registrado se deriva a Tesorería sin volver a darlo de alta.'
        ],
        checklist: [
            'Acreditación real verificada por el operador autorizado; comprador, vehículo, moneda y destino correctos.',
            'Movimiento nuevo o vinculación existente diferenciados; no hay doble ingreso por el mismo comprobante.',
            'Saldo de la cuota, seña, venta o gestoría actualizado en el destino correspondiente.',
            'Una marca sin movimiento o una distribución de Tesorería no se presentó como un nuevo cobro bancario.'
        ],
        errors: [
            'Confirmar una captura sin cotejar el ingreso o volver a cobrar al vincular un comprobante.',
            'Registrar una cuota como Cobro manual simple y además desde Saldar Cuota.',
            'Imputar un pago de gestoría al saldo del vehículo, o tratar una seña ya recibida como nueva deuda.'
        ],
        exceptions: [
            'Si no hay cuenta activa compatible, detener la confirmación; no utilizar otra moneda, una cuenta ajena ni la opción sin caja para forzar el registro.',
            'Si el comprobante excede el saldo, pertenece a otra operación o existe una posible duplicación, conservarlo pendiente y derivar con ambas referencias.',
            'Si el cobro ya fue anulado o cambió la versión durante la revisión, actualizar la operación y revisar el estado vigente antes de una nueva acción.'
        ],
        limits: [
            'Este procedimiento no aprueba financiación, descuentos, recargos ni diferencias de cambio, y no libera una entrega.',
            'Registrar cobro y distribuir exige el acceso protegido que corresponda a Tesorería. El cobro no se registra dos veces por usar luego ese circuito.'
        ],
        askOwner: [
            'Solicitar resolución sobre excedentes, devolución, cobros sin identificación o correcciones que afecten una operación ya cerrada.',
            'Pedir definición de ejecutor y evidencia exigible antes de habilitar cualquier tratamiento manual sin movimiento de caja.'
        ],
        referral: [
            'A Finanzas: operación, destino, importe, moneda, cuenta, comprobante y movimientos encontrados. A Gestoría: solo la revisión documental o diferencia de su trámite; no delegar la acreditación financiera a su perfil.'
        ]
    },
    // admin-4 · Control de cuotas
    {
        objective: 'Contrastar el plan de cuotas vigente con sus cobros, reprogramaciones y movimientos, detectando saldos y vencimientos pendientes sin confundir una marca manual con acreditación ni alterar condiciones comerciales.',
        responsible: 'Responsable de Finanzas · control de cuotas y cobranzas',
        requirements: [
            'La consulta de las API de Cuotas actuales requiere acceso financiero de lectura; registrar, editar o reprogramar requiere escritura financiera. El permiso Cuotas del perfil Administrativo, por sí solo, no garantiza ese acceso.',
            staffHandoff,
            'Disponer del plan guardado y de las condiciones pactadas. Antes de modificar una fecha, importe o plan, obtener la instrucción comercial autorizada y el ejecutor habilitado; este control no crea nuevas condiciones.'
        ],
        documents: [
            'Venta o cuota manual, cliente, unidad cuando corresponda, número de cuota, importe, moneda, fecha vigente y saldo pagado.',
            'Movimientos de cobro y sus referencias, comprobantes, historial de reprogramación y regularización cuando exista.',
            'Instrucción documentada para cualquier diferencia de condiciones; no usar una hoja o mensaje sin verificar como sustituto del plan guardado.'
        ],
        steps: [
            'Abrir Cuotas o Finanzas → Cuotas con el perfil autorizado, elegir el período y localizar la venta, cliente o cuota. Confirmar que no se está revisando una cuota de otra operación o una anulada.',
            'Abrir el detalle y el historial de la cuota. Cotejar número, importe, moneda y fecha vigente con el plan; si fue reprogramada, revisar la fecha nueva y el motivo sin reemplazar silenciosamente la fecha original.',
            'Contrastar el importe de esa cuota con su pagado y saldo pendiente. Revisar cada movimiento activo asociado y sus comprobantes; no descontar otra vez un cobro ya vinculado ni sumar importes de monedas diferentes.',
            'Separar el estado de la cuota de la evidencia de caja. Cobro directo sin cuenta, marca mensual de cobrada y regularización histórica no prueban por sí solos un nuevo ingreso bancario; revisar su origen e historial con Finanzas.',
            'Si falta registrar un ingreso efectivamente recibido, seguir Registro de cobranzas sobre la cuota correcta. Si solo existe un comprobante del portal pendiente, revisar o vincular allí en vez de crear otro cobro.',
            'Documentar la diferencia en el registro permitido y comunicar número de cuota, fecha, moneda, importe esperado, pagado y movimiento observado. Mantener pendiente la revisión sin inventar intereses, nuevas cuotas o una acreditación.',
            'Si procede una reprogramación o corrección del plan, derivar al ejecutor autorizado con la instrucción comercial. Después de su acción, volver a consultar cuota e historial y confirmar que el saldo y los cobros previos se conservaron.',
            'Registrar en Agenda el seguimiento acordado con la referencia de la cuota y responsable, sin publicar respaldos bancarios. Cerrar la tarea únicamente al verificar el resultado en el registro de origen.'
        ],
        checklist: [
            'Plan guardado, cuota, cliente, moneda y fecha vigente identificados.',
            'Saldo pendiente y cobros parciales contrastados con movimientos, sin doble imputación.',
            'Marcas sin caja y regularizaciones históricas diferenciadas de un ingreso nuevo.',
            'Diferencia o reprogramación con instrucción, ejecutor y revisión posterior identificados.'
        ],
        errors: [
            'Considerar toda marca de cobrada como un asiento en cuenta.',
            'Cambiar el plan para hacerlo coincidir con una diferencia no conciliada o volver a cobrar una cuota ya pagada.',
            'Tomar como vigente la fecha anterior de una cuota reprogramada o sumar su importe junto con una copia anulada.'
        ],
        exceptions: [
            'Si la consulta devuelve acceso denegado, derivar la referencia a Finanzas; no intentar registrar el cobro desde Caja como alternativa.',
            'Si los cobros no coinciden con el pagado, falta el movimiento o aparece un exceso, conservar la evidencia y pedir conciliación antes de modificar estados.',
            'La cancelación de un plan y la reversión de cobros son decisiones separadas; no borrar cuotas o movimientos para despejar una diferencia.'
        ],
        limits: [
            'Controlar cuotas no autoriza cambios de vencimiento, intereses, recargos, financiación ni cancelación del plan.',
            'Este control no ejecuta regularizaciones históricas de Tesorería ni concede su acceso por PIN.'
        ],
        askOwner: [
            'Solicitar decisión si el acuerdo comercial no está respaldado, se pide cambiar condiciones o se propone cancelar un plan con cobros registrados.',
            'Elevar diferencias que no puede explicar Finanzas con el plan y los movimientos; no aprobarlas por diferencia de totales.'
        ],
        referral: [
            'A Finanzas: cuota, plan, moneda, fecha vigente, saldo y movimientos. Al responsable comercial: la condición pactada que requiere resolución. A Agenda: solo la referencia y el seguimiento autorizado.'
        ]
    },
    // admin-5 · Registro de gastos
    {
        objective: 'Registrar un gasto general o vinculado mediante el circuito existente, verificando origen, cuenta, moneda y estado del pago, con un solo movimiento y sin confundir un gasto sin cuenta o una tarjeta diferida con dinero ya debitado.',
        responsible: 'Responsable de Finanzas · registro de gastos y costos vinculados',
        requirements: [
            financeAccess,
            staffHandoff,
            'Para un gasto de vehículo se exige además permiso de escritura de Stock; un pago de taller requiere también el permiso de pagos de taller. Si falta alguno, derivar al ejecutor correspondiente, no cambiarlo a gasto general para evitar la restricción.',
            'Contar con concepto, importe, moneda, fecha y respaldo. Antes de confirmar, tener autorizados el gasto y su destino; si no se definió la facultad del operador, solicitar la decisión del propietario.'
        ],
        documents: [
            'Comprobante o respaldo del gasto, proveedor o beneficiario y referencia del pago o de la obligación pendiente.',
            'Identificador de la unidad u operación si es un costo vinculado, y cuenta activa de origen si el débito ya ocurrió.',
            'Conservar el comprobante por el canal interno autorizado y anotar su referencia en Notas; no presumir que una pantalla sin carga de archivos almacena ese documento.'
        ],
        steps: [
            'Buscar primero en Finanzas → Movimientos o Resumen Gastos por concepto, fecha, importe, moneda y unidad. Revisar activos, pendientes y anulados; si existe, abrir ese registro antes de crear otro.',
            'Si corresponde a un gasto fijo o compromiso ya cargado, usar su registro de origen y el procedimiento específico. Para un gasto nuevo, abrir Dictar gasto desde Finanzas; se puede escribir el texto además de dictarlo.',
            'Describir el gasto real y elegir Preparar gasto. Revisar el resumen: concepto, categoría, tipo de gasto, importe, moneda, fecha y medio de pago; seleccionar la unidad correcta si es un costo de vehículo.',
            'Seleccionar la cuenta realmente utilizada y verificar que esté activa y sea de la misma moneda. Si no se conoce, usar Cargar sin asignar cuenta solo para conservar explícitamente ese pendiente; no presentarlo como débito de caja verificado.',
            'Si el medio es Tarjeta, elegir Ya pagada o Pendiente de pago según el respaldo. Para un consumo pendiente revisar su vencimiento: queda como compromiso y no como un débito ya realizado.',
            'Corregir los campos faltantes desde el resumen y guardar la corrección. Revisar la nueva versión antes de Confirmar gasto; no confirmar el texto interpretado sin cotejar sus datos.',
            'Confirmar gasto una sola vez. Verificar el resultado: movimiento registrado, cuenta pendiente, débito aplicado o pago pendiente. Conservar la referencia del movimiento y comprobar el costo asociado a la unidad cuando corresponda.',
            'Si la pantalla ofrece Recuperar resultado o Reintentar misma solicitud, usar ese mismo intento. No preparar otro gasto por una respuesta incierta; consultar el movimiento antes de repetir.',
            'Una cuenta pendiente o corrección de un gasto ya vinculado se resuelve editando el movimiento por el circuito autorizado. No agregar otro costo a Stock ni otro egreso a Caja para completar el mismo gasto.'
        ],
        checklist: [
            'Gasto y destino autorizados; concepto, fecha, importe, moneda y unidad comprobados.',
            'Cuenta real compatible o pendiente de asignación informado de manera explícita.',
            'Tarjeta ya pagada o diferida diferenciadas; no se afirmó un débito que el resultado no registra.',
            'Un solo movimiento, vínculo de costo verificado y referencia del comprobante conservada.'
        ],
        errors: [
            'Duplicar en Caja el egreso que la carga rápida ya registró y debitó.',
            'Confundir Cuenta de origen sin asignar con gasto pagado y conciliado, o registrar como pagada una tarjeta diferida.',
            'Crear de nuevo el gasto para corregir un campo, o seleccionar otra unidad o categoría para eludir un permiso.'
        ],
        exceptions: [
            'Si faltan importe, moneda, fecha o destino verificables, corregir el borrador con el respaldo antes de confirmar; no completar importes estimados.',
            'Si la cuenta o unidad cambia durante la revisión, actualizar el resumen y verificar otra vez su estado; no confirmar una referencia que dejó de ser válida.',
            'Si el gasto ya existe con un vínculo erróneo o requiere anulación, derivar su corrección con identificador y motivo. Una reversión contable no equivale a recuperar dinero del proveedor.'
        ],
        limits: [
            'Guardar un gasto no autoriza la contratación ni ejecuta un pago bancario. Un gasto pendiente no debe mostrarse como pagado por conveniencia de un reporte.',
            'No se modifican costos, cuentas o monedas para compensar inconsistencias de otra operación. La clasificación fiscal la valida el contador.'
        ],
        askOwner: [
            'Solicitar autorización antes de confirmar un gasto sin facultad aplicable, un destino incierto o una imputación discutida entre gasto general y costo de vehículo.',
            'Pedir decisión con Finanzas antes de regularizar un movimiento sin cuenta, cambiar un vínculo o anular un egreso que sí ocurrió.'
        ],
        referral: [
            'A Finanzas: borrador o movimiento, concepto, importe, moneda y estado de cuenta/pago. A Stock o Taller: unidad y costo respaldado, sin duplicar el movimiento ni compartir credenciales.'
        ]
    },
    // admin-6 · Control de gastos fijos
    {
        objective: 'Controlar cada obligación mensual en Gastos Fijos, distinguir su regla de la instancia del período y registrar pagos o correcciones por su origen, diferenciando una marca de pagado de un egreso de cuenta.',
        responsible: 'Responsable de Finanzas · control mensual de gastos fijos',
        requirements: [
            financeAccess,
            staffHandoff,
            'Obligación periódica y período respaldados. El propietario debe haber autorizado concepto, condiciones y tratamiento de cambios; este procedimiento no crea una obligación mensual a partir de un importe supuesto.',
            'Para registrar una salida de cuenta se necesita cuenta activa de la misma moneda y evidencia del pago. Si ya existe un egreso, identificarlo antes de usar Pagar.'
        ],
        documents: [
            'Respaldo de la obligación, regla de gasto fijo, mes correspondiente, importe, moneda y vencimiento.',
            'Comprobante del pago, fecha, medio y cuenta utilizada, o constancia del pendiente real.',
            'Referencia del movimiento anterior si existe y autorización para cualquier corrección del mes, cambio futuro o reversión.'
        ],
        steps: [
            'Abrir Finanzas → Gastos Fijos y seleccionar el mes. Buscar el concepto y comprobar que la fila pertenezca al período correcto; revisar pendientes, pagados y anulados antes de crear o modificar.',
            'Contrastar nombre, categoría, importe, moneda y vencimiento con el respaldo de ese mes. Si difieren, distinguir una modificación de la instancia mensual de un cambio de la regla para períodos futuros; elevar las condiciones nuevas antes de guardarlas.',
            'Consultar los movimientos y el comprobante para saber si el pago ya fue registrado. No usar Pagar si ya existe un egreso cuya relación con la instancia todavía no está aclarada; solicitar regularización del vínculo, no crear otro.',
            'Si el pago está respaldado y corresponde registrarlo en esta instancia, elegir Pagar y revisar Saldar Gasto Fijo. El importe mostrado debe corresponder al mes y moneda que se está saldando.',
            'Resolver expresamente Registrar egreso en caja / cuenta. Activarlo cuando se deba registrar la salida todavía no contabilizada, elegir Cuenta de Egreso activa de la misma moneda y el Método real; no confiar en el valor inicial de la casilla.',
            'Dejar la casilla desactivada solo si Finanzas autorizó y documentó el tratamiento sin movimiento. La marca de pagado por sí sola no debita una cuenta ni prueba conciliación; si no está resuelto el vínculo con un pago previo, detenerse.',
            'Confirmar y volver a consultar la fila y Movimientos. Verificar estado del período, importe, cuenta y un único egreso cuando se solicitó registrarlo; conservar su referencia y el respaldo.',
            'Si se necesita revertir un registro erróneo, revisar la acción Revertir y marcar como pendiente con Finanzas antes de ejecutarla: puede anular el movimiento asociado y restituir su saldo contable. No usarla solo porque se quiere volver a pagar.',
            'Distinguir anular el gasto del mes de desactivar la regla permanente. Ninguna de las dos acciones debe sustituir la gestión de una obligación real pendiente. Después de una corrección, comprobar el mes y los períodos futuros afectados.',
            uncertainPayment
        ],
        checklist: [
            'Regla, mes e instancia correctos; importe, moneda y vencimiento respaldados.',
            'Pago previo y vínculo verificados antes de confirmar; opción de egreso elegida conscientemente.',
            'Estado pagado con o sin movimiento diferenciado; cuenta y egreso único comprobados cuando corresponde.',
            'Cambios del mes, de la regla y reversiones distinguidos y autorizados.'
        ],
        errors: [
            'Pagar otro mes o cambiar la regla permanente para corregir una sola factura.',
            'Desmarcar el egreso para simular un vínculo con un movimiento existente que el formulario no está vinculando.',
            'Registrar el pago desde Gastos Fijos y repetirlo como egreso general; revertir en el CRM como si devolviera dinero del banco.'
        ],
        exceptions: [
            'Si el comprobante fue pagado por otra cuenta, moneda o período, no forzar el formulario: derivar la diferencia con las referencias exactas.',
            'Si ya hay un movimiento pero no un vínculo verificable con la instancia, mantener pendiente la conciliación y pedir resolución; no afirmar que quedó conciliado por marcarlo pagado.',
            'Si se solicita cancelar una obligación real, separar la decisión del proveedor/contrato de su registro en el CRM. No borrar una regla para ocultar una deuda.'
        ],
        limits: [
            'El control no crea presupuestos, autorizaciones de gasto ni obligaciones nuevas. El registro de pago no ordena una transferencia bancaria.',
            'Revertir un movimiento cambia registros y saldos contables; no recupera un pago externo. Las correcciones requieren el respaldo y facultades de Finanzas.'
        ],
        askOwner: [
            'Solicitar aprobación antes de cambiar condiciones permanentes, dar de alta o desactivar una regla, o alterar el tratamiento de un pago ya realizado.',
            'Pedir resolución con Finanzas cuando un pago existente no puede conciliarse por el circuito disponible o cuando se propone una marca sin egreso.'
        ],
        referral: [
            'A Finanzas: regla, período, importe, moneda, estado, comprobante y movimiento existente. Al propietario: cambio de condición o excepción que debe decidir antes de continuar.'
        ]
    },
    // admin-7 · Conciliación de documentación
    {
        objective: 'Cotejar los registros de Facturación con sus documentos y operaciones, identificar diferencias y conservar una corrección documental trazable, separando este control de la conciliación de cuentas y de la interpretación fiscal.',
        responsible: 'Gestoría / Contabilidad · control documental de comprobantes',
        requirements: [
            invoiceAccess,
            'Acceso al comprobante original y a la operación correcta. Si hace falta comparar con un movimiento financiero no visible al perfil, pedir esa verificación a Finanzas; no asumir acceso a Caja por tener Facturación.',
            'Antes de corregir datos fiscales o anular un registro, disponer de la validación del contador o de la instrucción documental autorizada según la diferencia.'
        ],
        documents: [
            'Factura fuente, registro del CRM, archivo adjunto y referencia de venta o compra.',
            'Datos a cotejar: contraparte, identificador fiscal/documental, tipo, punto de venta, número, fechas, total, moneda y unidad.',
            'Cuando intervenga un pago, referencia y resultado de la comprobación que aporta Finanzas, sin copiar claves, extractos completos ni información ajena a la operación.'
        ],
        steps: [
            'Abrir Facturación / ARCA y elegir Emitidas · Ventas o Recibidas · Compras. Localizar el registro y usar Ver factura para comparar el archivo con la fila y la operación.',
            'Cotejar contraparte, número, fecha, total, moneda original y unidad. Identificar exactamente qué falta o difiere; no compensar diferencias convirtiendo importes o editando el documento fuente.',
            'Si la diferencia es de datos del registro y está respaldada, usar Editar factura y completar las Observaciones con el motivo y la referencia de la validación recibida. Conservar por el canal autorizado el respaldo de esa decisión.',
            'Si falta el archivo, usar Adjuntar factura en la misma fila. Si es incorrecto, revisar la copia correcta antes de Reemplazar archivo y volver a abrirla después; no crear otra factura para corregir un adjunto.',
            'Si la operación relacionada es incorrecta o hay un duplicado, detener la edición que no puede resolver el vínculo y elevar la corrección. Si se autoriza Anular registro, escribir el motivo y comprobarlo en el filtro de anulados; no borrar evidencia.',
            'Para una diferencia entre documento y pago, enviar a Finanzas la referencia del comprobante y del movimiento a contrastar. Mantener separadas la revisión documental y la acreditación real hasta recibir su resultado.',
            'Reabrir el registro corregido y cotejar otra vez los campos y el adjunto. Registrar la resolución y los pendientes que siguen abiertos, sin declarar conciliada una cuenta por haber corregido una factura.'
        ],
        checklist: [
            'Documento original, registro y operación identificados de manera única.',
            'Diferencia concreta y respaldo de corrección conservados; archivo correcto verificado después del cambio.',
            'Anulación documental con motivo cuando proceda; registros duplicados o vínculos incorrectos derivados sin ocultarlos.',
            'Resultado de Finanzas separado del cotejo documental y de la validación fiscal.'
        ],
        errors: [
            'Editar el archivo fuente para hacer coincidir el CRM o borrar un registro que explica una diferencia.',
            'Tratar Anular registro como anulación fiscal o una factura corregida como pago acreditado.',
            'Comparar importes de otra operación o sumar monedas distintas para cerrar una conciliación.'
        ],
        exceptions: [
            'Si falta la fuente, conservar el registro como pendiente de verificación y solicitar el documento; no completar datos fiscales por deducción.',
            'Si el vínculo está fijado a una operación errónea, pedir resolución al responsable autorizado antes de crear un reemplazo.',
            'Si se discute el criterio fiscal, mantener intacta la evidencia y consultar al contador antes de editar, registrar o emitir un documento externo.'
        ],
        limits: [
            'Este procedimiento no concilia bancos, modifica cuentas, emite comprobantes fiscales ni autoriza diferencias de dinero.',
            'La decisión contable/fiscal y la corrección del registro son pasos distintos; las facultades reales del perfil siguen vigentes.'
        ],
        askOwner: [
            'Elevar duplicados, operación vinculada incorrecta, contradicción entre áreas o pedido de eliminar respaldo.',
            'Solicitar resolución con el contador si la corrección implica un criterio fiscal o un documento externo adicional.'
        ],
        referral: [
            'A Gestoría / Contabilidad: registro y documento con diferencia señalada. A Finanzas: movimiento a cotejar. Al contador: hechos, documento original y pregunta fiscal específica.'
        ]
    },
    // admin-8 · Seguimiento de obligaciones
    {
        objective: 'Mantener un seguimiento verificable de vencimientos y compromisos por su registro de origen, con responsable y próximo paso, sin presentar previsiones como pagos ni dar acceso financiero a quien solo coordina tareas.',
        responsible: 'Responsable de Finanzas · seguimiento de obligaciones',
        requirements: [
            'El responsable de Finanzas consulta las fuentes financieras con acceso de lectura. Administrativo sin ese acceso y Gestoría trabajan con la referencia/tarea que reciben y los módulos que sí tienen habilitados; no consultan ni completan saldos restringidos.',
            'Antes de iniciar el control periódico, el propietario o responsable de Finanzas debe indicar la frecuencia de revisión, horizonte y quién decide prioridades. Esta ficha no fija plazos ni autoriza pagos automáticamente.',
            'Cada obligación necesita fuente, moneda, fecha vigente y responsable. Un importe o vencimiento no comprobado se trata como dato pendiente de resolver, no como condición pactada.'
        ],
        documents: [
            'Listado de registros de origen: cuotas, gastos fijos por mes, egresos pendientes, compras u otras deudas; identificador, fecha, moneda y estado.',
            'Comprobantes y movimientos que respaldan pagos ya realizados; instrucción del responsable para prioridades o nuevas coordinaciones.',
            'Tarea de Agenda con referencia de la obligación y próximo contacto, sin adjuntar extractos ni difundir datos bancarios o de clientes fuera de su ámbito autorizado.'
        ],
        steps: [
            'Con el perfil financiero, revisar Finanzas → Gastos Fijos por período, Movimientos con estado Pendiente y Cuotas con la fecha vigente. Usar x Cobrar/Pagar como resumen y volver al origen para verificar cada concepto.',
            'Separar cobros previstos de pagos comprometidos y mantener ARS y USD por separado. Identificar registros duplicados por referencia y contrastar reprogramaciones, pagos parciales y anulaciones.',
            'Para cada obligación anotar su identificador, vencimiento vigente, saldo, moneda y responsable. Si no tiene fecha o respaldo, pedir la confirmación al dueño del registro; no inventar una fecha para ordenarla.',
            'Contrastar los elementos que figuran resueltos con sus movimientos o con la evidencia documental autorizada. Una simulación, reserva de fondos o tarea de calendario no acredita un pago.',
            'Acordar con el responsable de Finanzas el próximo paso y prioridad antes de ordenar desembolsos. Registrar en Agenda una tarea con la referencia, persona responsable y fecha de seguimiento acordada.',
            'Quien solo coordina desde Agenda comunica el pendiente y devuelve la referencia a Finanzas. No marca pagada una cuota, gasto o compra desde una tarea ni crea un egreso general para despejar la alerta.',
            'Cuando se comunica un pago o una reprogramación, el operador habilitado actualiza el origen por su circuito. Volver a consultar ese registro y solo entonces actualizar o cerrar el seguimiento en Agenda.',
            'Si se consulta Compra por Lote o Calendario Financiero de Atlas, lo hace el propietario con PIN; sus proyecciones no autorizan ni ejecutan pagos y no sustituyen los vencimientos verificados.'
        ],
        checklist: [
            'Obligación con origen único, moneda, saldo y fecha vigente o dato faltante explícito.',
            'Pagos y cobros separados; monedas sin mezclar y previsiones diferenciadas de hechos.',
            'Responsable y seguimiento acordado en Agenda, con acceso y datos adecuados al lector.',
            'Cierre de seguimiento respaldado por el registro de origen, no solo por una comunicación.'
        ],
        errors: [
            'Dar por pagado un concepto porque está agendado, presupuestado o reservado en una caja.',
            'Tomar el total del resumen como otra obligación además de sus registros, o duplicar un egreso pendiente con un gasto fijo del mismo origen.',
            'Copiar saldos restringidos o comprobantes privados a tareas visibles por personas que no deben consultarlos.'
        ],
        exceptions: [
            'Si no se puede obtener fecha, moneda o saldo verificables, elevar ese dato concreto antes de priorizar el pago.',
            'Ante un vencimiento sin resolución autorizada, comunicarlo al responsable y propietario conservando el estado real; no prometer una prórroga ni marcarlo resuelto.',
            'Si el perfil no ve la fuente financiera, Finanzas aporta la comprobación necesaria sin compartir credenciales ni conceder acceso por esta ficha.'
        ],
        limits: [
            'El seguimiento no autoriza pagos, descuentos, reprogramaciones ni compensaciones y no fija una política de prioridades.',
            'El acceso a Agenda o al procedimiento no habilita Finanzas, Tesorería ni su PIN.'
        ],
        askOwner: [
            'Resolver prioridades incompatibles, obligaciones sin respaldo o falta de una instrucción aplicable antes de comprometer una fecha de pago.',
            'Definir con Finanzas la frecuencia y responsables del control antes de su puesta en uso; registrar esa decisión en la revisión del procedimiento.'
        ],
        referral: [
            'A Finanzas: obligación, fecha, moneda, saldo y evidencia. Al área de origen: faltante concreto. A quien coordina Agenda: únicamente la referencia y el próximo paso autorizado.'
        ]
    },
    // admin-9 · Derivación de inconsistencias
    {
        objective: 'Documentar y escalar una diferencia reproducible entre operación, documento y movimiento, conservar la evidencia y verificar una corrección autorizada sin crear compensaciones ni modificar información fuera de las facultades del perfil.',
        responsible: 'Responsable de Finanzas y responsable del registro observado',
        requirements: [
            'El lector accede solo a sus módulos habilitados. Un Administrativo sin Finanzas o un integrante de Gestoría no ejecuta cambios financieros; el operador de Finanzas comprueba esa parte y devuelve su referencia.',
            'Identificar el registro correcto y conservar la fuente original. Si la diferencia impide verificar un pago, entrega o documento, mantener pendiente ese punto hasta una resolución respaldada.',
            'Antes de corregir, identificar el área ejecutora, autorización requerida y circuito del registro de origen. No inferir facultades por poder editar una observación.'
        ],
        documents: [
            'Identificadores de operación, unidad, factura, cuota o movimiento afectados; fecha, moneda, importe esperado e importe observado, cuando el perfil pueda consultarlos.',
            'Fuente de cada dato, comprobante y referencia del movimiento; señalar qué está verificado y qué falta, sin copiar credenciales ni datos de otra operación.',
            'Registro de la solicitud de revisión, responsable al que se deriva y respuesta o autorización recibida.'
        ],
        steps: [
            'Localizar el registro observado y confirmar que corresponde a la misma operación, unidad y contraparte que el respaldo. No comparar totales de monedas distintas ni datos de una versión anulada con una vigente.',
            'Describir la diferencia con formato verificable: registro y campo, valor observado, valor esperado, fuente y efecto pendiente. Si el perfil no ve el dato financiero, indicar que requiere comprobación de Finanzas.',
            'Conservar la evidencia en su origen y anotar la referencia en Notas u Observaciones del registro habilitado. Si se necesita seguimiento, crear una tarea de Agenda con referencia y responsable, sin publicar documentos privados ni datos bancarios completos.',
            'Derivar según el origen: factura o documento a Gestoría / Contabilidad; cuenta, pago o cuota a Finanzas; condición comercial al responsable comercial y propietario. Indicar la acción que permanece detenida y la pregunta concreta.',
            'Si parece una falla del sistema, usar Reportar problema con pasos reproducibles, pantalla y referencia, sin pegar claves, PIN o datos personales innecesarios. Ese reporte no corrige saldos ni sustituye la revisión de negocio.',
            'Recibir la resolución documentada y comprobar quién puede ejecutarla. Corregir únicamente desde el registro de origen autorizado: editar, vincular, anular o revertir según su circuito; no crear un movimiento compensatorio para igualar totales.',
            'Después de la acción, volver a consultar el registro, su historial y los vínculos afectados. Verificar con el área responsable el resultado, conservar las referencias anteriores y nuevas y actualizar el seguimiento.',
            'Si el resultado sigue incierto o la decisión no resuelve la diferencia, mantener abierta la revisión y elevar la contradicción; no cerrar la tarea por haber enviado el mensaje.'
        ],
        checklist: [
            'Diferencia reproducible con registro, campo, valor y fuente identificados.',
            'Evidencia original conservada; estado real y acción detenida explícitos.',
            'Área receptora, ejecutor y autorización de corrección registrados.',
            'Resultado revisado en el origen e historial; seguimiento cerrado solo si la diferencia se resolvió.'
        ],
        errors: [
            'Crear un ajuste o egreso sin respaldo para que un reporte coincida.',
            'Eliminar documentos o cambiar otra operación para ocultar la inconsistencia.',
            'Confundir la aprobación de una corrección con permiso técnico para ejecutarla o con prueba de que el dinero se devolvió.'
        ],
        exceptions: [
            'Si faltan documentos o acceso, registrar exactamente el impedimento y pedir la comprobación al área autorizada; no inventar datos para completar la derivación.',
            'Si la diferencia puede implicar un duplicado de pago, suspender una nueva registración hasta verificar el intento anterior y el movimiento real.',
            'Si la corrección requiere afectar una cuenta o registro que el perfil no puede modificar, derivar la ejecución; no solicitar credenciales compartidas.'
        ],
        limits: [
            'El procedimiento no autoriza compensaciones, devoluciones, anulaciones fiscales ni cambios de condiciones comerciales.',
            'La anotación o el reporte de un problema no altera ni certifica la conciliación de cuentas.'
        ],
        askOwner: [
            'Elevar contradicciones entre áreas, falta de un ejecutor autorizado, posible duplicado de dinero o una propuesta que altere una operación cerrada.',
            'Solicitar decisión antes de continuar si falta la regla de autorización aplicable; presentar hechos y alternativas, no una corrección ya ejecutada.'
        ],
        referral: [
            'Enviar al área competente la referencia restringida, descripción de la diferencia, fuentes y decisión solicitada. El destinatario debe poder consultar esos datos; no abrirlos a todo el equipo para obtener una respuesta.'
        ]
    },
    // admin-10 · Coordinación con el contador
    {
        objective: 'Preparar una consulta contable o fiscal con hechos y documentos comprobables, conservar la respuesta del contador y coordinar su aplicación por el operador autorizado, sin convertir una plantilla del CRM en asesoramiento ni emisión oficial.',
        responsible: 'Gestoría / Contabilidad · enlace con el contador',
        requirements: [
            invoiceAccess,
            'Contar con la pregunta concreta y acceso legítimo a los documentos necesarios. Si la duda exige datos de cuenta o movimientos no visibles, Finanzas aporta su comprobación por el canal autorizado.',
            'Antes de enviar documentación, el propietario debe haber identificado al contador y el canal privado autorizado. No remitir archivos a un contacto no verificado ni publicar consultas con datos de clientes.'
        ],
        documents: [
            'Comprobantes originales y referencias del CRM: operación, contraparte, unidad, fecha, moneda e importes relevantes.',
            'Descripción de la duda, datos comprobados, antecedentes de correcciones y punto que permanece pendiente; excluir información ajena al caso.',
            'Respuesta del contador con su referencia y alcance, y autorización operativa adicional del propietario cuando la acción la requiera.'
        ],
        steps: [
            'En Facturación / ARCA localizar el comprobante y abrir Ver factura. Verificar contraparte, operación, fecha, moneda e importe contra la fuente antes de formular la consulta.',
            'Redactar la pregunta separando hechos del CRM, documento fuente y criterio que falta validar. No completar tipos, tasas, plazos u obligaciones fiscales por analogía con otra operación.',
            'Solicitar a Finanzas la referencia y resultado de los movimientos necesarios para la consulta. No asumir que Gestoría puede abrir Caja ni pedir credenciales de otro perfil.',
            'Reunir solo los documentos pertinentes y remitirlos al contador identificado por el canal privado autorizado. Indicar qué registro o acción queda pendiente y qué respuesta se necesita.',
            'Conservar la respuesta y registrar su referencia en las Observaciones del comprobante o en el registro habilitado. Distinguir la validación técnica del contador de una autorización de gasto, devolución o cambio comercial.',
            'Si la respuesta requiere corregir un registro, coordinar el ejecutor habilitado y usar su circuito: por ejemplo Editar factura o Anular registro con motivo. Si exige emitir o rectificar un comprobante fiscal, hacerlo por el sistema fiscal y la persona autorizados, fuera de la mera registración del CRM.',
            'Después de la actuación, revisar documento, registro y referencias nuevas con el responsable del área. Mantener el respaldo anterior y documentar los pendientes que no resolvió la respuesta.'
        ],
        checklist: [
            'Consulta concreta con hechos, moneda, importes y operación comprobados.',
            'Contador y canal autorizados; se compartió únicamente documentación pertinente.',
            'Respuesta técnica y autorización operativa diferenciadas y conservadas.',
            'Aplicación por el operador habilitado y verificación posterior, sin presentar el CRM como emisor fiscal.'
        ],
        errors: [
            'Tomar una plantilla, respuesta automática o caso anterior como dictamen para esta operación.',
            'Enviar documentos o datos bancarios a un contacto no verificado o a una consulta abierta.',
            'Modificar el registro antes de recibir la respuesta necesaria o interpretar una recomendación técnica como autorización de pago.'
        ],
        exceptions: [
            'Si no se puede identificar al contador o canal autorizado, resolver el destinatario con el propietario antes de enviar documentos.',
            'Si la respuesta es incompleta, contradictoria o no corresponde a los hechos, devolver la pregunta con la diferencia señalada y mantener pendiente la acción afectada.',
            'Si falta el comprobante original o un dato financiero, obtenerlo del área responsable; no reemplazarlo por un importe estimado o una interpretación fiscal propia.'
        ],
        limits: [
            'La ficha no define reglas, tasas, plazos ni requisitos fiscales y no emite ni presenta documentos ante ARCA.',
            'La respuesta del contador no concede permisos del CRM ni sustituye las autorizaciones operativas del propietario.'
        ],
        askOwner: [
            'Definir contador, canal y alcance de documentación antes del primer envío o ante un cambio de destinatario.',
            'Resolver decisiones comerciales, de fondos o de responsabilidad que excedan la respuesta técnica; no ejecutarlas por inferencia.'
        ],
        referral: [
            'Al contador: pregunta, hechos y respaldo pertinentes. A Finanzas: verificación o acción de dinero. Al propietario: autorización operativa o contradicción no resuelta, manteniendo separados esos circuitos.'
        ]
    }
];
