// Drafts for professional and owner review. Verified against operationalSalesService,
// GestoriaPage/useGestoria, BuyerDocumentsPanel, BuyerDeliveryDocumentsPanel,
// gestoriaStatusService and docs/buyer-delivery-payments.md. Importing does not publish.
export const registryProcedureDrafts = [
    {
        objective: 'Recibir documentación de una operación identificada, separar la copia digital del original físico y dejar evidencia de lo recibido sin confundir recepción con revisión técnica.',
        responsible: 'Responsable de Gestoría / Contabilidad',
        requirements: [
            'Acceso a Gestoría y Expedientes; identificar la venta, comprador y vehículo antes de consultar archivos.',
            'El responsable del área debe definir qué documentación corresponde a esta operación y el canal autorizado para recibirla; no inferir requisitos de otra operación.'
        ],
        documents: [
            'Referencia de la venta y del trámite; relación de archivos y originales efectivamente recibidos, con fecha y persona que los recibió.',
            'Distinguir el legajo del vehículo recibido en compra o permuta de los documentos del vehículo vendido que se entregan al comprador.'
        ],
        steps: [
            'En Gestoría, localizar el trámite por título o patente y comprobar su Expediente Vinculado. Si no hay trámite vinculado, resolver la apertura conforme a Apertura de expediente antes de registrar la recepción.',
            'Abrir Ir al Expediente y comprobar el comprador, vehículo y patente que muestra la cabecera. Si los vínculos no coinciden, detener la gestión y solicitar corrección al propietario.',
            'Para el legajo del vehículo recibido, abrir Ver documentación del cliente en Gestoría o Archivos del vehículo recibido en el expediente. Revisar unidad, requisitos y archivos vigentes; estas vistas son de consulta.',
            'Para cada requisito, contrastar Digital: Copia recibida/Pendiente, el estado de revisión de la imagen y Original: Recibido/Pendiente de recepción física. Una fotografía no demuestra recepción física del original.',
            'Comprobar legibilidad y correspondencia del archivo y registrar por separado los originales que se recibieron físicamente. No marcar documentación revisada sólo por haberla recibido.',
            'Volver a Gestoría, abrir Editar Trámite y anotar en Observaciones fecha, documento, unidad y recepción digital o física; conservar las notas anteriores y pulsar Guardar Trámite sin cambiar estados ajenos a esta recepción.',
            'Si se necesita cargar, corregir o registrar un original y el visor no muestra acciones, derivar al usuario autorizado del circuito documental. Verificar después que el registro y su estado coincidan con la recepción real.'
        ],
        checklist: [
            'Venta, comprador, vehículo vendido y vehículo recibido correctamente diferenciados.',
            'Recepción digital, revisión de imagen y recepción física comprobadas por separado.',
            'Observación guardada en el trámite; faltantes y acciones derivadas identificados.'
        ],
        errors: [
            'Tomar una copia digital como original recibido o como documento técnicamente aprobado.',
            'Buscar acciones de revisión en el visor de sólo consulta, mezclar legajos de dos vehículos o sobrescribir las observaciones anteriores.'
        ],
        exceptions: [
            'Si no existe archivo, es ilegible o el original aún no llegó, registrar el faltante concreto; conservar el estado real y coordinar una nueva recepción.',
            'Si no coincide la persona o unidad, no trasladar archivos a otra operación por suposición: solicitar validación del vínculo.'
        ],
        limits: [
            'El acceso de consulta desde Gestoría no habilita Marcar revisada, Pedir corrección de esta imagen ni Marcar original recibido físicamente; esas acciones dependen del circuito y permisos documentales.',
            'La recepción no publica archivos al comprador, acredita pagos ni autoriza una entrega.'
        ],
        askOwner: [
            'Solicitar al propietario la resolución de vínculos incorrectos o falta de acceso y la designación del usuario que registrará las acciones documentales restringidas.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben revisar el canal de recepción, la evidencia necesaria y las responsabilidades; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Derivar al responsable documental con la referencia del trámite y de la venta, el requisito, la diferencia observada y la acción solicitada; registrar la respuesta en Observaciones sin difundir los archivos por canales no autorizados.'
        ]
    },
    {
        objective: 'Abrir el expediente documental de una venta existente y vincularle un trámite de Gestoría cuando corresponda, sin crear una venta duplicada ni modificar desde el expediente sus vínculos comerciales.',
        responsible: 'Responsable de Gestoría / Contabilidad',
        requirements: [
            'Venta existente identificada y permiso de lectura de Gestoría; para guardar estados o un trámite se requiere su permiso de escritura.',
            'El responsable debe confirmar qué trámite corresponde, quién lo gestiona y qué fechas cuentan con respaldo antes de cargarlas.'
        ],
        documents: [
            'Referencia de venta, comprador, vehículo y patente; instrucción de apertura del trámite y respaldo de las fechas confirmadas.'
        ],
        steps: [
            'Entrar en Expedientes y buscar por comprador, vehículo o patente. Abrir la venta correcta; el expediente es una vista de esa venta, no un alta independiente.',
            'Comprobar la cabecera y los campos Estado del expediente, Documentación y Vencimiento del expediente. No intentar editar desde aquí comprador, vehículo o responsable comercial.',
            'En Gestoría, buscar por título o patente si ya existe el trámite del mismo tipo y operación; si existe, abrir Editar Trámite para completarlo.',
            'Sólo cuando el responsable haya indicado abrir un trámite nuevo y no exista otro equivalente, pulsar Nuevo Trámite y completar Título Corto, Tipo de Trámite y Vincular Expediente (Venta).',
            'Seleccionar la venta identificada; cotejar la patente y las personas relacionadas. Completar Gestor Asignado y Organismo Registral con datos confirmados; dejar sin fecha estimada lo que aún no tenga respaldo.',
            'Anotar en Observaciones el motivo de apertura, faltantes y próximo paso. Guardar Trámite y comprobar en la tarjeta el Expediente Vinculado mediante Ir al Expediente.',
            'Si corresponde actualizar el expediente, escoger sus estados reales y una fecha validada, pulsar Guardar expediente y verificar Expediente actualizado. Esto no cambia el estado del trámite ni publica documentación.'
        ],
        checklist: [
            'Venta existente y trámite correcto vinculados; sin duplicar una operación ni un trámite equivalente.',
            'Gestor, estado y fechas respaldados; faltantes registrados y guardado confirmado.',
            'Estado del expediente, estado del trámite y publicación documental tratados como acciones diferentes.'
        ],
        errors: [
            'Crear otra venta para abrir un expediente o suponer que Guardar expediente crea un trámite.',
            'Vincular por coincidencia de nombre sin cotejar venta y vehículo, o inventar una fecha de finalización.'
        ],
        exceptions: [
            'Si la venta no aparece, está cancelada o presenta vínculos incorrectos, no sustituirla por otra ni reactivarla; solicitar revisión al propietario.',
            'Ante un aviso de edición concurrente, recargar y revisar lo guardado antes de reintentar.'
        ],
        limits: [
            'La pantalla del expediente sólo modifica estado documental, estado del expediente y vencimiento; no da de alta una venta ni cambia sus partes.',
            'No cargar importes de costo o cobro supuestos al abrir un trámite; los aspectos económicos deben seguir su circuito autorizado.'
        ],
        askOwner: [
            'Consultar si falta la venta, hay duplicados o debe corregirse su comprador, unidad o asignación.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben validar los criterios de apertura, responsables y evidencia de cada estado; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Elevar el identificador de venta y trámite, la inconsistencia y la decisión requerida; una vez resuelta, dejar su referencia en Observaciones y comprobar el vínculo nuevamente.'
        ]
    },
    {
        objective: 'Identificar faltantes documentales contra el listado validado para la operación y registrar una solicitud verificable, sin declarar completo un expediente por la mera existencia de fotografías.',
        responsible: 'Responsable de control documental de Gestoría / Contabilidad',
        requirements: [
            'Venta y trámite vinculados; acceso a Expedientes y al legajo correspondiente.',
            'Listado de requisitos confirmado por el responsable del área para esta operación; las categorías del visor no sustituyen una validación profesional.'
        ],
        documents: [
            'Listado de requisitos validado, archivos vigentes del legajo y constancia de originales recibidos físicamente.',
            'Registro de solicitud con requisito, motivo, destinatario, fecha y próximo seguimiento.'
        ],
        steps: [
            'Abrir la venta desde Expedientes y comprobar la unidad y el comprador; identificar si se controla el vehículo recibido o los documentos a entregar al comprador.',
            'Para el vehículo recibido, consultar Archivos del vehículo recibido o Ver documentación del cliente. Comparar cada requisito con los archivos vigentes, sus estados de revisión y su indicador de recepción física.',
            'Enumerar por separado lo no recibido, ilegible, inconsistente, pendiente de revisión o pendiente de original. No reemplazar estas diferencias por una única nota que diga documentación incompleta.',
            'En Gestoría → Editar Trámite → Observaciones, registrar requisito, diferencia, quién debe aportarlo y acción siguiente; conservar el historial de notas y pulsar Guardar Trámite.',
            'Coordinar la solicitud mediante el contacto y canal confirmados conforme a Coordinación con el cliente. Si se necesita pedir corrección en el portal y el visor es de consulta, derivar esa acción al usuario autorizado.',
            'Cuando haya respuesta, comprobar el archivo vigente y el original por separado; añadir en Observaciones qué se recibió y qué continúa pendiente.',
            'Actualizar Documentación en el expediente sólo cuando la revisión del área respalde pendiente, parcial o completo y el usuario tenga permiso; pulsar Guardar expediente y verificar el resultado.'
        ],
        checklist: [
            'Cada faltante identificado por documento y tipo de impedimento.',
            'Solicitud y siguiente seguimiento registrados; respuesta cotejada con el archivo vigente.',
            'Estado documental respaldado por la revisión y no por el número de archivos cargados.'
        ],
        errors: [
            'Dar por revisado o por físicamente recibido un documento porque existe una imagen.',
            'Marcar completo sin contrastar requisitos, o solicitar documentación de otra operación.'
        ],
        exceptions: [
            'Si no existe un listado validado o surge una duda técnica, pedir definición al responsable antes de solicitar o declarar cumplido ese requisito.',
            'Si el visor no permite acciones o el usuario no tiene permiso para cambiar Documentación, conservar la evidencia y derivar sin buscar una vía alternativa.'
        ],
        limits: [
            'Esta ficha no fija requisitos registrales ni sus plazos y no autoriza a modificar archivos originales.',
            'Marcar Documentación completo no publica documentos al comprador ni equivale a transferencia finalizada o entrega autorizada.'
        ],
        askOwner: [
            'Consultar vínculos incorrectos, excepciones que afecten una entrega y falta de responsable o de un canal autorizado de solicitud.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben validar el listado de control, su responsable y el registro de evidencias; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Derivar al responsable técnico el requisito y la evidencia de la duda, dejando el trámite y la venta identificados y el próximo seguimiento en Observaciones.'
        ]
    },
    {
        objective: 'Actualizar el avance real de un trámite y su seguimiento sin confundirlo con el estado del expediente ni con la publicación de documentación, comprobando el aviso que puede recibir el comprador.',
        responsible: 'Gestor asignado al trámite',
        requirements: [
            'Trámite identificado, permiso de escritura de Gestoría y evidencia de la novedad que se pretende registrar.',
            'El responsable debe confirmar el estado aplicable y las fechas; el operador no infiere avance por antigüedad o por una promesa de terceros.'
        ],
        documents: [
            'Referencia y fecha de la actuación o comunicación respaldatoria; trámite, venta y destinatario vinculados.',
            'Observación del próximo paso y resultado del aviso al comprador, cuando corresponda.'
        ],
        steps: [
            'En Gestoría, buscar el trámite por título o patente y abrir Editar Trámite; cotejar Tipo de Trámite, Expediente Vinculado y comprador antes de modificarlo.',
            'Comparar la última actuación con Estado del Trámite. Elegir únicamente el estado respaldado entre Pendiente, Documentación, Presentado, Observado, Transferido, Finalizado o Cancelado.',
            'Registrar en Observaciones la fecha, novedad, referencia de respaldo y próximo paso. Completar Fecha Estimada de Finalización sólo si el responsable confirmó la estimación; no prometerla como resultado garantizado.',
            'Revisar antes de guardar: cambiar Estado del Trámite puede enviar un aviso al comprador registrado. Pulsar Guardar Trámite una vez y comprobar el estado conservado en la tarjeta.',
            'Revisar el resultado del aviso y, si es necesario, el Último aviso por correo en Editar Trámite. Diferenciar estado guardado de correo enviado, pendiente, fallido o de resultado incierto.',
            'Usar Reintentar sólo si la interfaz lo permite para un fallo conocido. Si el resultado es incierto, solicitar revisión; no volver a cambiar estados para provocar otro correo.',
            'Si el expediente documental también necesita un cambio, abrir Ir al Expediente, actualizar el campo correspondiente y Guardar expediente. Ese guardado no reemplaza el estado del trámite ni publica archivos.'
        ],
        checklist: [
            'Estado y estimación respaldados por una actuación identificable.',
            'Observaciones y próximo paso guardados; estado del trámite comprobado.',
            'Aviso al comprador revisado; cambios del expediente y publicaciones documentales tratados por separado.'
        ],
        errors: [
            'Usar Guardar expediente esperando cambiar el trámite o enviar el mismo aviso.',
            'Repetir cambios de estado para reenviar un correo, o tomar una estimación como fecha confirmada de entrega.'
        ],
        exceptions: [
            'Si no hay evidencia de la novedad, mantener el estado y registrar qué confirmación falta.',
            'Si el guardado o el envío devuelve un resultado incierto, consultar el trámite y el último aviso antes de cualquier reintento.'
        ],
        limits: [
            'El estado del trámite no cambia por sí solo cobros, documentación publicada o autorización de entrega.',
            'No inventar plazos de organismos ni dar una actuación por concluida sin validación del responsable.'
        ],
        askOwner: [
            'Elevar cambios controvertidos, cancelaciones no instruidas y problemas de destinatario o envío que afecten compromisos con el comprador.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben revisar evidencias, responsables y tratamiento de avisos; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Derivar al responsable del trámite la referencia de la actuación, estado actual, estado propuesto y problema del aviso; dejar constancia de la respuesta en Observaciones.'
        ]
    },
    {
        objective: 'Documentar una inconsistencia y solicitar su corrección por el circuito autorizado, conservando el archivo fuente y la trazabilidad de su versión.',
        responsible: 'Responsable de control documental de Gestoría / Contabilidad',
        requirements: [
            'Operación y documento identificados; evidencia concreta de la observación y acceso al legajo correspondiente.',
            'Confirmación del área sobre qué debe corregirse; si existe una duda técnica, obtener esa validación antes de comunicar una conclusión al cliente.'
        ],
        documents: [
            'Referencia de la venta, vehículo, documento y versión; descripción del problema, acción solicitada y respuesta recibida.'
        ],
        steps: [
            'Abrir el expediente correcto y el archivo vigente, diferenciándolo de las versiones anteriores. Comprobar legibilidad, titular o destinatario y correspondencia con la unidad.',
            'En Gestoría → Editar Trámite → Observaciones, registrar el documento, versión o fecha, diferencia concreta y acción requerida; no editar el contenido del archivo para subsanarlo.',
            'Si la observación corresponde al legajo recibido y el visor es de sólo consulta, guardar la nota y derivar al usuario autorizado del circuito documental; no buscar Marcar revisada ni Pedir corrección en ese visor.',
            'Cuando el circuito autorizado muestre Pedir corrección de esta imagen, el usuario habilitado debe indicar el motivo y Guardar pedido de corrección. Una nota interna no equivale a ese pedido en el portal.',
            'Si el problema afecta un documento preparado para el comprador, usar Documentación para el comprador y su acción de reemplazo o retirada según la decisión del responsable; revisar destinatario antes de publicar una copia corregida.',
            'Tras recibir la corrección, abrir la nueva versión vigente, cotejar el punto observado y obtener la validación necesaria. Sólo el usuario habilitado registra la revisión mediante la acción disponible.',
            'Añadir en Observaciones la respuesta, evidencia de la corrección y lo que sigue pendiente; Guardar Trámite. No cerrar la observación sólo por haber recibido otra imagen.'
        ],
        checklist: [
            'Documento y versión identificables; motivo y solicitud registrados.',
            'Archivo fuente conservado; usuario habilitado realizó la acción documental que corresponda.',
            'Nueva copia cotejada y validación registrada; copia incorrecta al comprador tratada por su circuito.'
        ],
        errors: [
            'Confundir una anotación interna con un pedido de corrección enviado al portal.',
            'Marcar revisada la versión reemplazada, alterar el original o mantener publicado al comprador un archivo que se sabe incorrecto.'
        ],
        exceptions: [
            'Si la imagen fue reemplazada durante la gestión, recargar y revisar la versión vigente antes de continuar.',
            'Si la inconsistencia afecta identidad, unidad o interpretación técnica, detener esa validación y derivar al responsable; no sustituir su decisión por una corrección supuesta.'
        ],
        limits: [
            'Las acciones de revisión y recepción física no están disponibles en los visores de consulta de Gestoría/Expedientes.',
            'Una corrección documental no modifica automáticamente el estado del trámite, el saldo ni la autorización de entrega.'
        ],
        askOwner: [
            'Consultar si ya se publicó una copia incorrecta, cambió el comprador o vehículo, o la corrección requiere acceso o decisión fuera del alcance del operador.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben revisar responsabilidades, canal de corrección y evidencias de cierre; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Enviar al usuario habilitado la referencia protegida de operación y documento, el motivo y la acción requerida; dejar su respuesta y el resultado de la verificación en Observaciones.'
        ]
    },
    {
        objective: 'Coordinar con el comprador una solicitud o respuesta documental por un canal confirmado y dejar registro, separando comunicaciones manuales de avisos automáticos de estado y publicación.',
        responsible: 'Gestor asignado al trámite',
        requirements: [
            'Comprador y venta comprobados; datos de contacto vigentes de su ficha y canal autorizado por el área para esa gestión.',
            'Solicitud concreta validada por el responsable documental; no solicitar datos ni documentos de otra operación.'
        ],
        documents: [
            'Referencia de trámite y venta; requisito solicitado, destinatario, fecha, medio, respuesta y próximo contacto acordado.',
            'Referencia a la observación o documento que motiva la comunicación; evitar copiar documentos personales en notas de coordinación.'
        ],
        steps: [
            'Abrir el trámite en Gestoría y comprobar su venta vinculada. Desde Ir al Expediente, cotejar comprador y unidad con el contacto de la ficha actual.',
            'Preparar el pedido indicando qué falta o qué corrección se validó, para qué operación y cómo debe aportarse por el canal autorizado. No prometer plazo ni resultado profesional no confirmado.',
            'Si se usa una comunicación manual, confirmar destinatario antes de enviarla. Para documentación destinada al comprador, usar el portal protegido y el procedimiento de Preparación de documentación para entrega.',
            'Registrar en Gestoría → Editar Trámite → Observaciones la fecha, medio, destinatario identificado, pedido, respuesta y próximo contacto acordado; conservar las notas previas y Guardar Trámite.',
            'Si también cambia Estado del Trámite, revisar el aviso que genera ese cambio. Una edición de Observaciones no equivale a un aviso automático; comprobar el resultado que muestra el CRM.',
            'Cuando el cliente aporte material, aplicar Recepción de documentación y Verificación de documentación pendiente; registrar qué llegó y qué continúa sin resolver.',
            'Para un seguimiento futuro, crear o actualizar una tarea propia en Agenda con referencia de la operación y fecha acordada, sin incluir archivos personales ni asignar a otra persona si el perfil no lo permite.'
        ],
        checklist: [
            'Destinatario y canal comprobados; pedido concreto y autorizado.',
            'Comunicación manual diferenciada del aviso automático; registro guardado en el trámite.',
            'Respuesta y siguiente coordinación documentadas; recepción revisada por su procedimiento.'
        ],
        errors: [
            'Suponer que guardar una observación envió un correo o que un aviso de estado adjunta toda la documentación.',
            'Compartir archivos por un canal no autorizado, usar el contacto de otra operación o prometer fechas no confirmadas.'
        ],
        exceptions: [
            'Si el contacto no está verificado o la ficha contiene datos contradictorios, no enviar documentos; solicitar su corrección por el circuito autorizado.',
            'Si no se conoce el resultado de un envío, revisar el registro antes de repetirlo y coordinar el seguimiento con el responsable.'
        ],
        limits: [
            'Esta ficha no habilita mensajes, reasignaciones ni modificaciones de datos para los que el usuario no tiene permiso.',
            'Una comunicación o comprobante recibido no autoriza una entrega, acredita fondos ni sustituye la revisión documental.'
        ],
        askOwner: [
            'Consultar cambios de destinatario, solicitudes excepcionales de información y compromisos de plazo o condiciones que excedan la gestión habitual.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben validar contactos, canales, responsables y registro de comunicaciones; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Derivar el problema de contacto o la solicitud excepcional al responsable con referencia de venta y trámite, sin enviar documentos de terceros; registrar la decisión y la siguiente acción en Observaciones.'
        ]
    },
    {
        objective: 'Preparar y publicar al comprador correcto la documentación del vehículo vendido, comprobando archivos, destinatario, estado publicado y resultado de los avisos, sin mezclar el legajo de una toma.',
        responsible: 'Responsable documental de entrega de Gestoría / Contabilidad',
        requirements: [
            'Venta, comprador y vehículo vendido confirmados; permiso para administrar Documentación para el comprador y revisión técnica del archivo antes de publicarlo.',
            'El responsable debe confirmar qué documentos corresponden entregar y si existe alguna observación que impida publicar una copia concreta.'
        ],
        documents: [
            'Archivo revisado del vehículo vendido: título, cédula frente/dorso, constancia de transferencia u otro tipo validado para la operación.',
            'Referencia del documento, versión, comprador, vehículo y patente; resultado de publicación y aviso. En Otros documentos se requiere una descripción identificable.'
        ],
        steps: [
            'En Gestoría, abrir el trámite Transferencia Egreso vinculado a la venta y pulsar Documentación para el comprador. También se accede desde el expediente en su panel homónimo.',
            'Revisar Destinatario de la documentación: comprador, vehículo vendido y patente. Si hay una diferencia, detener la publicación y solicitar corrección; no utilizar los archivos del vehículo recibido en permuta.',
            'Seleccionar Tipo de documento, completar la descripción cuando corresponda y elegir Galería o PDF o la cámara. Usar un archivo legible de un formato admitido y respetar el máximo de 3 MB validado por el sistema.',
            'Pulsar Guardar en preparación y comprobar que la copia aparece En preparación. Abrirla con las acciones de archivo para revisar contenido y unidad antes de publicarla; guardar no la hace visible al comprador.',
            'Pulsar Publicar en el portal del cliente. Revisar nuevamente comprador, vehículo y patente, marcar la confirmación de correspondencia y confirmar la publicación.',
            'Comprobar el estado publicado en el panel y revisar el resultado del aviso al comprador. Si el aviso falla, usar únicamente el reintento habilitado; si es incierto, solicitar revisión sin repetir la publicación para forzar otro envío.',
            'Si hay que sustituir una copia, usar Reemplazar archivo: la anterior deja de estar disponible y la nueva queda En preparación. Revisar y publicar de nuevo; no dar el reemplazo por entregado antes de esa publicación.',
            'Si debe dejar de verse una copia publicada, usar Retirar del portal y verificar el resultado y su aviso. Registrar en Gestoría → Editar Trámite → Observaciones qué documento y versión se publicaron, reemplazaron o retiraron; Guardar Trámite.'
        ],
        checklist: [
            'Archivo legible, tipo y descripción correctos; revisión técnica completada para esta copia.',
            'Comprador, vehículo vendido y patente comprobados antes de cada publicación.',
            'Estado publicado o retirado verificado; archivo y aviso tratados como resultados separados.',
            'Reemplazos revisados y republicados; referencia de la operación y versión registrada en el trámite.'
        ],
        errors: [
            'Creer que Guardar en preparación, Editar descripción o Reemplazar archivo publica una copia al comprador.',
            'Publicar documentos de una toma, ignorar un cambio de destinatario o repetir operaciones para reenviar un aviso.'
        ],
        exceptions: [
            'Si una carga devuelve un resultado incierto y aparece Reintentar la misma carga, revisar el listado y utilizar ese reintento sin iniciar otra carga equivalente.',
            'Si cambió comprador o vehículo, o el sistema informa destinatario incompatible, cargar la documentación para la operación actual después de resolver el vínculo; no reutilizar una confirmación anterior.',
            'Ante archivo ilegible o duda técnica, conservar la copia En preparación y pedir revisión; si la copia incorrecta ya era pública, elevar su retirada al responsable sin demorar el aviso interno.'
        ],
        limits: [
            'La publicación da acceso documental al comprador; no acredita cobros ni confirma entrega física, cierre comercial o transferencia por sí sola.',
            'No compartir enlaces temporales ni descargar archivos para redistribuirlos fuera del canal autorizado; el legajo recibido mantiene su circuito separado.'
        ],
        askOwner: [
            'Consultar cambios de comprador o vehículo, documentación ya publicada incorrectamente y decisiones excepcionales de entrega que excedan la validación documental.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben revisar documentos entregables, responsables y tratamiento de avisos y excepciones; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Derivar al responsable documental o propietario con venta, documento, versión, destinatario y resultado observado; registrar la decisión y verificar después el estado real del archivo.'
        ]
    },
    {
        objective: 'Dejar una confirmación administrativa respaldada del trabajo de Gestoría, diferenciando el cierre del trámite, el estado del expediente, la documentación publicada, los pagos y la entrega física.',
        responsible: 'Responsable de cierre de Gestoría / Contabilidad',
        requirements: [
            'Venta y trámite vinculados; respaldo de las actuaciones, revisión documental concluida o pendientes expresamente identificados.',
            'Antes de cerrar, el responsable del área debe determinar si la evidencia de esta operación permite el cierre administrativo y qué estado corresponde en cada registro. Sin esa decisión, mantenerlo pendiente.',
            'Contar con la información de Finanzas y del responsable de entrega cuando afecte la coordinación, sin sustituir sus validaciones ni requerir acceso a Caja para realizar este control.'
        ],
        documents: [
            'Referencia de actuaciones y decisión de cierre del área; estado de requisitos y originales, observaciones resueltas y pendientes.',
            'Relación de documentos publicados al comprador o pendientes de publicación; confirmaciones de otras áreas identificadas como tales.'
        ],
        steps: [
            'Abrir el trámite en Gestoría y entrar en Ir al Expediente. Cotejar venta, comprador, vehículo y la documentación que corresponde a cada legajo.',
            'Revisar faltantes, observaciones y originales físicos con el listado validado por el área. Si falta una validación o persiste una observación, documentarla y solicitar decisión antes de declarar el cierre.',
            'Comprobar en Documentación para el comprador qué copias están publicadas y cuáles siguen En preparación o retiradas. Una lista de archivos cargados no demuestra que el comprador pueda verlos.',
            'En Gestoría → Editar Trámite → Observaciones, dejar fecha, responsable de la decisión, referencias de respaldo, alcance de la confirmación y asuntos pendientes de otras áreas; conservar las notas previas.',
            'Sólo si la decisión del área respalda finalizar ese trámite, seleccionar el Estado del Trámite que corresponda y Guardar Trámite. Comprobar el estado y revisar el aviso al comprador que pueda generar.',
            'Volver al expediente y actualizar por separado Documentación y Estado del expediente únicamente según la evidencia validada; Guardar expediente y comprobar Expediente actualizado.',
            'No marcar el expediente entregado por haber finalizado Gestoría. La entrega física y su registro corresponden a su responsable y procedimiento, con sus confirmaciones previas.',
            'Comunicar el cierre de alcance documental y los pendientes a Comercial, Finanzas o entrega por el canal interno autorizado; conservar en Observaciones la referencia de esa coordinación.'
        ],
        checklist: [
            'Decisión de cierre y evidencia identificables; faltantes y observaciones contrastados.',
            'Trámite, expediente y documentos al comprador verificados en sus registros respectivos.',
            'Aviso al comprador revisado; estado entregado no inferido de un cierre administrativo.',
            'Pagos, autorización comercial y entrega física confirmados por sus responsables o explícitamente pendientes.'
        ],
        errors: [
            'Confundir Finalizado en un trámite con entrega física, cobro total o publicación completa de documentos.',
            'Cerrar para ocultar un faltante, marcar completo por el número de archivos o tratar una seña como deuda nueva o como prueba suficiente de acreditación.'
        ],
        exceptions: [
            'Si la decisión de cierre es condicionada, registrar exactamente su alcance y lo pendiente; no convertir una condición en cumplimiento confirmado.',
            'Si cambió la operación o aparece evidencia contradictoria, detener el cierre y solicitar revisión del área antes de modificar estados.',
            'Ante guardado o aviso incierto, consultar los registros y su último aviso antes de repetir una operación.'
        ],
        limits: [
            'Esta confirmación no liquida saldos, registra ingresos, devuelve importes ni autoriza por sí sola la entrega de un vehículo.',
            'El estado documental del expediente no sustituye una validación profesional ni modifica automáticamente el estado del trámite o los documentos publicados.'
        ],
        askOwner: [
            'Solicitar resolución si se propone cerrar con un pendiente relevante o si Comercial, Finanzas y Gestoría informan condiciones incompatibles para coordinar la entrega.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben validar el criterio interno de cierre, evidencias, responsables y separación de entrega y pagos; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Elevar al responsable de la decisión y al propietario la venta, trámite, evidencia y punto pendiente; registrar su respuesta y el alcance aprobado antes de continuar con el cierre administrativo.'
        ]
    },
    {
        objective: 'Registrar y derivar una excepción con información suficiente para obtener una decisión, conservar el estado real y retomar la gestión sólo cuando exista una respuesta verificable de la persona competente.',
        responsible: 'Responsable de Gestoría / Contabilidad',
        requirements: [
            'Venta o trámite y situación excepcional identificados, con acceso al registro correspondiente.',
            'El responsable del área debe definir la persona competente y su suplencia antes de elevar o resolver una cuestión técnica, documental o de entrega; si no están definidos, solicitarlo al propietario.'
        ],
        documents: [
            'Referencia de operación y trámite; descripción objetiva, evidencia disponible, impacto conocido y decisión solicitada.',
            'Registro de destinatario, fecha de derivación, próximo seguimiento y respuesta que permita continuar.'
        ],
        steps: [
            'Localizar el trámite en Gestoría y verificar su venta mediante Ir al Expediente. Identificar exactamente qué dato, documento, actuación o compromiso impide seguir con esa acción.',
            'Conservar el estado comprobado y suspender la validación del punto afectado; no declarar completo, finalizado o entregado lo que todavía no cuenta con respaldo.',
            'Abrir Editar Trámite y añadir en Observaciones fecha, hecho confirmado, referencia de la evidencia, acción suspendida y decisión requerida; no pegar archivos o datos personales innecesarios. Guardar Trámite.',
            'Derivar por el canal interno autorizado al responsable competente o al propietario cuando exceda la atribución del área. Incluir referencias de venta y trámite, no una nueva operación duplicada.',
            'Registrar en Observaciones a quién y cuándo se derivó y el siguiente seguimiento. Para recordar la gestión, crear o actualizar una tarea propia en Agenda con la referencia y fecha acordada.',
            'Cuando llegue una respuesta, identificar quién decidió, fecha, alcance, condiciones y respaldo; obtener validación profesional cuando la cuestión la requiera antes de retomar la acción.',
            'Añadir la respuesta en Observaciones y Guardar Trámite. Ejecutar sólo la acción resuelta mediante su procedimiento específico y comprobar el resultado; si cambia el estado del trámite, revisar también su aviso al comprador.',
            'Si no hay respuesta, el suplente no está definido o la evidencia nueva contradice la decisión, mantener pendiente el punto y elevar al propietario para definir el siguiente paso.'
        ],
        checklist: [
            'Excepción y acción suspendida descritas con evidencia y referencias de operación.',
            'Destinatario, fecha y siguiente seguimiento registrados; respuesta y facultad de quien decide verificadas.',
            'Condiciones de la respuesta cumplidas antes de continuar; resultado y aviso comprobados cuando corresponda.'
        ],
        errors: [
            'Escribir sólo consultar y dar el asunto por derivado sin destinatario ni seguimiento.',
            'Tomar falta de respuesta como autorización, modificar un original o inventar una solución técnica o legal.'
        ],
        exceptions: [
            'Si no existe aún un trámite o la venta vinculada es incorrecta, registrar la referencia disponible por el canal interno y resolver la apertura o vínculo con el responsable antes de guardar información en otra operación.',
            'Si una publicación incorrecta ya es visible al comprador, avisar al responsable documental para decidir y ejecutar su retirada por el circuito correspondiente; no esperar un seguimiento rutinario.'
        ],
        limits: [
            'Derivar no bloquea automáticamente el sistema ni concede nuevas facultades; el operador debe conservar el estado real y respetar los permisos existentes.',
            'Esta ficha no resuelve interpretaciones profesionales ni permite eludir validaciones de pagos, documentación o entrega.'
        ],
        askOwner: [
            'Solicitar definición de responsable o suplente, resolución de conflictos entre áreas y decisiones que excedan las atribuciones del rol.',
            'Antes de aprobar esta ficha, el propietario y Gestoría / Contabilidad deben validar destinatarios, canal de escalamiento y evidencia de resolución; mantenerla como borrador hasta esa revisión.'
        ],
        referral: [
            'Elevar al propietario la referencia de la excepción, la acción suspendida, gestiones realizadas y decisión pendiente; dejar en el trámite la respuesta y el próximo responsable de la acción.'
        ]
    }
];
