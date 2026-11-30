// Drafts for owner review, in content-1..content-9 catalogue order.
// Verified against StockPublicationPanel, VehicleImagesPanel, VehicleWebStatusPanel,
// VehicleEditModal, CrmTaskModal, atlasPublicationQualityService and adminPermissions.
// These texts do not approve procedures, grant permissions or publish content.
export const publishingProcedureDrafts = [
    {
        objective: 'Recibir una unidad ya incorporada al Stock, comprobar su información y preparar los insumos de publicación sin confundir el alta con la autorización o ejecución de un aviso.',
        responsible: 'Responsable de Contenido, con validación del vendedor asignado y del propietario',
        requirements: [
            'Unidad existente en Stock; si proviene de una solicitud de alta, el propietario debe haberla aprobado antes de trabajar sobre ella como inventario.',
            'Propietario debe haber definido vendedor, responsable de contenido, canales permitidos y datos comerciales autorizados de la unidad.',
            'Acceso a los datos necesarios: Fotos y catálogo requiere stock.media.write o stock.publish, o facultades de edición de Stock del perfil. publication.content.correct solo habilita Control de publicaciones y correcciones asignadas.'
        ],
        documents: [
            'Referencia de la unidad, marca, modelo, año, dominio disponible, estado, precio publicado y moneda; separar información confirmada de faltantes.',
            'Fotografías de esa unidad y respaldo de características o condiciones comerciales. Medio interno para conservar la autorización definido por el propietario.'
        ],
        steps: [
            'Buscar la unidad por sus datos identificatorios en Stock. Con acceso habilitado, entrar a Fotos y catálogo, buscar el vehículo y abrir Fotos y publicación; no crear otra unidad para resolver un faltante.',
            'Comparar identidad, estado y precio con la información entregada por el vendedor o propietario. Si falta acceso a un dato, pedir su comprobación al responsable en lugar de deducirlo.',
            'Revisar imágenes disponibles y anotar faltantes de texto, equipamiento, fotos o autorización por canal. Identificar cada observación con la referencia de la unidad.',
            'El propietario configura vendedor, canales y responsable de correcciones desde Agenda → Control de publicaciones → Asignaciones → Guardar asignación. Contenido comunica los insumos; no se asigna facultades desde esta guía.',
            'Solicitar al propietario la confirmación de que el vehículo está listo para publicar antes de marcar esa condición en la asignación. Una ficha creada o una tarea generada no cambia por sí sola la visibilidad web.',
            'Entregar al responsable de publicación los insumos comprobados y los pendientes registrados. Ejecutar la publicación mediante su procedimiento específico cuando estén resueltos los requisitos.'
        ],
        checklist: [
            'Unidad correcta y alta efectivamente aprobada cuando correspondía.',
            'Estado, importe, moneda y características contrastados con una fuente autorizada.',
            'Vendedor, canales y responsable de cada trabajo identificados.',
            'Faltantes registrados; ninguna publicación se da por ejecutada por el solo ingreso a Stock.'
        ],
        errors: [
            'Tratar una solicitud pendiente como unidad disponible para publicar.',
            'Suponer precio, equipamiento o visibilidad por haber recibido fotos o una ficha.'
        ],
        exceptions: [
            'Si falta la unidad o hay identificadores contradictorios, detener la preparación y pedir a Ventas o al propietario que aclare el registro correcto.',
            'Si faltan permisos, datos o responsable de un canal, conservar el pendiente y pedir la asignación correspondiente; no usar credenciales de otra persona.'
        ],
        limits: [
            'Contenido no aprueba altas, no modifica estado operativo ni precio mediante publication.content.correct y no presume disponibilidad por una tarea.',
            'La recepción no autoriza campañas, descuentos, gastos ni publicación en canales que el propietario no haya habilitado.'
        ],
        askOwner: [
            'Antes de ejecutar, confirmar quién entrega la información comercial y quién puede publicar en cada canal.',
            'Consultar ante dudas sobre aprobación del alta, disponibilidad, precio, derechos de uso de imágenes o condición de listo para publicar.'
        ],
        referral: [
            'Derivar a Ventas las inconsistencias de identidad o características; al propietario, autorización de alta, precio y asignación.',
            'Entregar al responsable del canal una referencia de unidad y una lista de pendientes, sin incluir costos, márgenes ni datos personales innecesarios.'
        ]
    },
    {
        objective: 'Cargar, ordenar y encuadrar fotografías de la unidad correcta, guardar los cambios y comprobar su resultado sin alterar precio, estado operativo ni autorización de publicación.',
        responsible: 'Responsable de fotografías con permiso de edición de medios de Stock',
        requirements: [
            'Fotos de la unidad correcta y autorización para utilizarlas, sin datos personales innecesarios visibles.',
            'Permiso stock.media.write o stock.write, o facultades de propietario/administrador. publication.content.correct no concede edición de fotos; stock.publish por sí solo tampoco.',
            'Unidad accesible en Stock y responsable definido para revisar el material. Para unidades vendidas o fuera del stock activo, solicitar la intervención del editor de Stock con acceso histórico.'
        ],
        documents: [
            'Referencia de unidad y archivos fotográficos de origen identificables.',
            'Si resuelve una corrección asignada: observación original, canal afectado y enlace HTTPS de evidencia del resultado.'
        ],
        steps: [
            'Entrar a Stock → Fotos y catálogo, buscar la unidad y abrir Fotos y publicación. Comprobar marca, modelo, año y dominio antes de modificar imágenes.',
            'En Imágenes del vehículo, usar Agregar foto o el selector de archivos. Esperar que termine Preparando fotos; el sistema limita el conjunto a 20 imágenes.',
            'Comprobar que cada foto corresponda a la unidad, sea legible y no exponga datos innecesarios. Quitar material incorrecto y ordenar las imágenes; la primera se utiliza como portada.',
            'Pulsar Guardar Imágenes y esperar la confirmación. Si informa un error, volver a cargar la galería para comprobar qué quedó guardado antes de repetir la carga.',
            'Con las imágenes ya guardadas, abrir Ajustar encuadre, revisar la presentación y guardar desde ese diálogo. No ajustar sobre una selección todavía sin guardar.',
            'Volver a abrir la unidad y revisar portada, orden y encuadres. Si ya está publicada, comprobar también el resultado en el catálogo público.',
            'Si la acción responde a una tarea de corrección de Contenido, volver a Control de publicaciones, registrar Corrección realizada y Enlace de evidencia, y pulsar Enviar a verificar.'
        ],
        checklist: [
            'Fotografías pertenecientes a la unidad y sin exposición innecesaria de personas o documentos.',
            'Portada, orden y encuadres guardados y comprobados después de recargar.',
            'Sin cambios de precio, moneda o estado operativo para resolver un problema de imágenes.',
            'Corrección asignada enviada a verificar cuando correspondía; publicación y reauditoría conservan sus circuitos.'
        ],
        errors: [
            'Usar fotos de otra unidad o confundir una vista previa local con una imagen ya guardada.',
            'Repetir toda la carga sin revisar el resultado de un guardado incierto o intentar encuadrar imágenes pendientes de guardar.'
        ],
        exceptions: [
            'Si el preparador o la carga rechaza un archivo, conservar el mensaje y pedir otra copia; no reemplazarlo por material de otro vehículo.',
            'Si la unidad cambió de estado o el sistema pide actualizar la lista, recargar y verificar la situación antes de seguir.'
        ],
        limits: [
            'El permiso de fotos no autoriza precio, características comerciales, estado operativo ni publicación web.',
            'Guardar la galería no confirma que un canal externo haya actualizado sus imágenes; cada canal requiere acceso y verificación propios.'
        ],
        askOwner: [
            'Confirmar antes de ejecutar qué cobertura fotográfica y derechos de uso exige la empresa cuando no estén documentados.',
            'Consultar si el material contiene datos sensibles, no hay permiso suficiente o corresponde a una unidad histórica.'
        ],
        referral: [
            'Derivar al fotógrafo o vendedor la obtención del material faltante, con unidad y tomas requeridas.',
            'Derivar fallos de carga al responsable del sistema con el mensaje y la referencia de unidad; los permisos o excepciones corresponden al propietario.'
        ]
    },
    {
        objective: 'Contrastar el texto y las condiciones de cada aviso con los datos comerciales autorizados, registrar diferencias y derivarlas al editor correspondiente antes de difundir información no verificada.',
        responsible: 'Responsable de Contenido y vendedor asignado a la unidad',
        requirements: [
            'Unidad, texto propuesto, importe, moneda, disponibilidad y condiciones confirmadas por el responsable comercial.',
            'Acceso autorizado a la información que se coteja. Consultar Negociación requiere su permiso específico; publication.content.correct no abre Negociación ni la ficha completa de inventario.',
            'El propietario debe haber definido qué persona valida los datos y qué medio conserva su autorización. Si falta esa validación, el dato queda pendiente.'
        ],
        documents: [
            'Referencia de unidad, texto del aviso y enlaces de los canales que deban contrastarse.',
            'Fuente que respalda versión, año, kilometraje, equipamiento, importe, moneda y condiciones; anotar fecha y persona que confirmó cada diferencia comercial.'
        ],
        steps: [
            'Identificar la unidad y consultar su información pública de Stock por la vista permitida; si el perfil accede a Negociación, usar Stock → Negociación para consultar la información comercial habilitada.',
            'Comparar marca, modelo, versión, año, kilometraje, descripción, equipamiento, disponibilidad y contacto con las fuentes confirmadas. No completar lo desconocido a partir de una foto o de otro aviso.',
            'Comparar importe y moneda con el precio publicado vigente de Stock. Una oferta simulada, un piso de negociación o una recomendación de Atlas no son un nuevo precio público.',
            'Registrar la diferencia por unidad y canal, con el texto observado, su evidencia y la corrección propuesta. Pedir al propietario la decisión cuando cambien precio o condiciones.',
            'El editor con stock.write corrige los datos de la ficha que correspondan; el responsable autorizado del canal corrige su aviso. Contenido no sustituye esos permisos con su acceso a tareas.',
            'Comprobar el resultado y conservar las fuentes verificadas. Si existe una corrección de Contenido asignada, documentarla en Control de publicaciones y usar Enviar a verificar para devolverla al vendedor.'
        ],
        checklist: [
            'Unidad y canal identificados; texto y datos contrastados con una fuente autorizada.',
            'Precio y moneda corresponden a Stock vigente, sin trasladar descuentos de una simulación.',
            'Características no comprobadas permanecen pendientes y fueron derivadas.',
            'Cambios y evidencia registrados por quien tenía permiso; verificación posterior pendiente o realizada de forma explícita.'
        ],
        errors: [
            'Presentar equipamiento, historial, financiación o disponibilidad supuestos como confirmados.',
            'Usar el costo, margen o piso interno como contenido público o confundir una recomendación con una autorización comercial.'
        ],
        exceptions: [
            'Si las fuentes discrepan, conservar ambas referencias y suspender la difusión del dato discutido hasta que el responsable lo resuelva.',
            'Si no hay acceso al dato, pedir al vendedor o al propietario que lo valide sin solicitar credenciales ajenas ni costos restringidos.'
        ],
        limits: [
            'La verificación no autoriza descuentos ni modifica automáticamente datos, precio o avisos.',
            'Los permisos de fotos, catálogo o correcciones asignadas no conceden edición general de Stock.'
        ],
        askOwner: [
            'Consultar ante diferencias de precio, moneda, condiciones, financiación, disponibilidad o afirmaciones comerciales sin respaldo.',
            'Solicitar que designe una fuente y un validador cuando no esté resuelto quién confirma la información.'
        ],
        referral: [
            'Derivar dudas de características al vendedor y la corrección de la ficha al editor de Stock autorizado.',
            'Derivar autorización de condiciones al propietario y correcciones de cada aviso al responsable de ese canal, con evidencia y sin costos internos.'
        ]
    },
    {
        objective: 'Publicar una unidad autorizada en la web y en los canales habilitados mediante acciones verificables, separando la preparación del material, la ejecución de cada aviso y el registro de su resultado.',
        responsible: 'Responsable de publicación de cada canal, bajo autorización del propietario',
        requirements: [
            'Unidad incorporada a Stock, estado compatible con publicación y texto, fotos, precio y moneda validados antes de ejecutar.',
            'Propietario debe haber definido canales, cuenta autorizada y responsable de cada publicación. El acceso a un canal externo se gestiona por separado del CRM.',
            'Publicar u ocultar en la web requiere stock.publish o stock.write, o facultades de propietario/administrador. Fotos requiere stock.media.write o edición de Stock; publication.content.correct no concede ninguna de esas acciones.',
            'Si hay una tarea de Control de publicaciones, debe estar asignada y corresponder a la unidad; registrar esa tarea no sustituye la acción de publicación.'
        ],
        documents: [
            'Referencia de unidad, material validado y respaldo de la autorización comercial y de los canales.',
            'Listado por canal con URL del aviso, fecha de comprobación, estado observado y evidencia HTTPS del resultado.'
        ],
        steps: [
            'Comprobar la unidad y su disponibilidad con Ventas. Resolver faltantes de texto o datos mediante el editor con stock.write antes de difundirlos; Fotos y catálogo no es un editor general de la ficha.',
            'En Stock → Fotos y catálogo, buscar el vehículo y abrir Fotos y publicación. El editor de fotos guarda y comprueba Imágenes del vehículo mediante Guardar Imágenes.',
            'El publicador autorizado revisa Publicación Web y Estado Operativo. Para mostrar la unidad en la web, activar Mostrar en sitio web y pulsar Guardar Publicación.',
            'Abrir el catálogo público y comprobar que la unidad efectivamente aparezca con imágenes y datos correctos. Activar el interruptor no publica una unidad cuyo estado esté excluido del catálogo.',
            'Para cada canal externo autorizado, el responsable accede a su cuenta y publica manualmente el material validado. Conservar el enlace y comprobar el aviso público; Agenda no ejecuta esa publicación.',
            'Registrar por canal lo efectivamente realizado y lo pendiente en el soporte interno definido para la operación. Si responde a una corrección asignada, registrar Corrección realizada y Enlace de evidencia en Control y pulsar Enviar a verificar.',
            'El vendedor asignado o el propietario realiza la auditoría completa desde Abrir checklist y Registrar verificación. Si encuentra diferencias, las registra como error en lugar de dar el trabajo por verificado.'
        ],
        checklist: [
            'Unidad, disponibilidad, precio, moneda, texto e imágenes autorizados.',
            'Web comprobada desde el catálogo público, no solo desde el interruptor de Stock.',
            'Cada canal externo tiene responsable, enlace, estado y evidencia de su ejecución.',
            'Preparación, publicación, corrección y verificación están diferenciadas; los pendientes permanecen abiertos.'
        ],
        errors: [
            'Dar por publicada una unidad al guardar una tarea, una asignación o una galería.',
            'Marcar un canal externo como actualizado sin abrir su aviso o usar un estado operativo incorrecto para forzar la publicación.'
        ],
        exceptions: [
            'Si falta permiso, credencial, material o autorización de un canal, registrar ese canal como pendiente y derivarlo; no utilizar la cuenta de otro empleado.',
            'Si la web no muestra la unidad, contrastar estado operativo y Mostrar en sitio web. Una reserva o venta se resuelve con Ventas, no reactivando el estado desde Contenido.'
        ],
        limits: [
            'La acción limitada Guardar Publicación modifica visibilidad web; no autoriza cambiar precio, datos comerciales, reserva o venta.',
            'El CRM no publica automáticamente en Mercado Libre, Facebook ni otros canales externos y no aprueba gastos de campaña.'
        ],
        askOwner: [
            'Antes de ejecutar, confirmar canales permitidos, cuenta responsable, aprobación del material y decisión comercial cuando no estén documentados.',
            'Consultar ante un estado incompatible, precio discutido, publicación pagada, descuento o compromiso nuevo.'
        ],
        referral: [
            'Derivar datos o precio de Stock al editor autorizado y al propietario; publicación externa al titular autorizado del canal.',
            'Derivar el control final al vendedor asignado o al propietario con enlaces y pendientes por canal.'
        ]
    },
    {
        objective: 'Ejecutar y comprobar un cambio de precio decidido por el propietario, manteniendo separados la decisión, la edición efectiva de Stock, la actualización manual de canales y la revisión comercial de Atlas.',
        responsible: 'Propietario y editor autorizado de Stock; Contenido verifica los avisos',
        requirements: [
            'Decisión explícita del propietario que identifique unidad, nuevo importe, moneda, momento de aplicación y canales afectados, conservada en el medio autorizado por la empresa antes de editar.',
            'Editor con stock.write o facultades de propietario/administrador y acceso a la ficha completa. publication.content.correct, stock.media.write y stock.publish no habilitan cambiar precio.',
            'Responsable y acceso confirmado para actualizar cada canal externo. Si falta alguna autorización, el cambio correspondiente queda pendiente.',
            'Si se utiliza Rotación Estratégica · Precios, debe hacerlo el propietario: Autorizar el precio vigente documenta el precio ya guardado y no genera una orden de precio futuro.'
        ],
        documents: [
            'Referencia de unidad y decisión del propietario con importe y moneda anteriores y nuevos, fecha y canales.',
            'Evidencia del valor guardado en Stock y de cada aviso actualizado; enlaces HTTPS para las tareas de Control.'
        ],
        steps: [
            'Contrastar la decisión del propietario con la unidad y el precio actual de Stock. Si hay otra modificación o no coincide importe, moneda o vigencia, detener la ejecución y pedir confirmación.',
            'El editor habilitado abre la ficha de Stock → Acciones de Stock → Editar Vehiculo. En Editar Vehículo cambia únicamente Precio Publicado y Moneda según la decisión, y pulsa Guardar Cambios.',
            'Volver a cargar la ficha y comprobar el importe y la moneda guardados. Verificar también el aviso web si la unidad está publicada; no confundir Guardar Publicación con la edición de precio.',
            'El propietario puede abrir Control de publicaciones → Rotación Estratégica · Precios, seleccionar la unidad, completar Recomendación y Fundamento y usar Registrar revisión. Autorizar el precio vigente, si corresponde, registra el valor actual; ninguna recomendación modifica Stock.',
            'El responsable de cada canal externo actualiza el aviso manualmente con el importe y moneda decididos. Conservar URL, fecha y evidencia; un cambio de Stock no confirma la actualización externa.',
            'Pedir al propietario que sincronice las tareas de Control cuando corresponda. Ante una tarea de cambio de precio, el vendedor asignado abre el checklist y contrasta los valores observados con Stock.',
            'Si aparece una diferencia, registrarla como error con canal, evidencia y propuesta; si Contenido tiene una corrección asignada, registra su trabajo y usa Enviar a verificar. Solo la auditoría posterior sin errores verifica el aviso.'
        ],
        checklist: [
            'Decisión de precio trazable, vigente y correspondiente a la unidad.',
            'Importe y moneda nuevos guardados y comprobados en Stock por un editor habilitado.',
            'Web y canales externos revisados individualmente; los avisos pendientes están identificados.',
            'Recomendación o autorización de Atlas diferenciada del cambio efectivo y de la verificación final.'
        ],
        errors: [
            'Interpretar Evaluar reducción, una simulación o Autorizar el precio vigente como una orden automática de cambiar precio.',
            'Modificar el precio con un perfil de fotos/catálogo o cerrar una revisión porque Stock cambió, sin contrastar los avisos.'
        ],
        exceptions: [
            'Si la autorización es ambigua, venció su momento de aplicación o el precio cambió mientras se trabajaba, pedir nueva confirmación antes de sobrescribir.',
            'Si un canal no permite actualizarse o falta acceso, registrar el aviso pendiente y escalar al responsable; no informar que todos los canales coinciden.'
        ],
        limits: [
            'Contenido no decide descuentos, importe, moneda ni vigencia. El permiso de corrección asignada no concede stock.write.',
            'Registrar revisión en Atlas solo guarda la revisión del precio actual; no cambia Stock, no actualiza canales externos ni sustituye la decisión del propietario.'
        ],
        askOwner: [
            'Confirmar nuevo importe, moneda, vigencia, canales y quién puede ejecutar la edición cuando cualquiera de esos datos no esté documentado.',
            'Consultar si cambió la disponibilidad, existe una reserva, una condición comercial comprometida o un aviso que no pueda actualizarse.'
        ],
        referral: [
            'Derivar la decisión comercial al propietario y la edición efectiva al editor de Stock; entregar a Contenido solo los datos públicos necesarios.',
            'Derivar actualizaciones externas al responsable de cada cuenta y la auditoría final al vendedor asignado o al propietario.'
        ]
    },
    {
        objective: 'Resolver una corrección asignada de publicación con evidencia, devolverla al vendedor para una nueva auditoría y distinguir la subtarea corregida de la publicación finalmente verificada.',
        responsible: 'Responsable de Contenido asignado a la corrección; vendedor asignado realiza la reauditoría',
        requirements: [
            'Tarea de corrección pendiente y asignada al ejecutor en Agenda → Control de publicaciones, con unidad, observación, canal y propuesta identificados.',
            'publication.content.correct permite registrar esa corrección; no concede fotos, publicación web, precio, datos generales ni acceso a cuentas externas. Verificar el permiso adicional necesario para la acción real antes de ejecutarla.',
            'Para corregir fotos se requiere stock.media.write o edición de Stock; para visibilidad, stock.publish o edición de Stock; para precio o datos generales, editor con stock.write y autorización comercial cuando corresponda.',
            'Vendedor asignado activo y horarios laborales configurados por el propietario para el circuito de tareas. Confirmar responsables y canal de escalamiento antes de comenzar.'
        ],
        documents: [
            'Tarea original y errores observados, con referencia de unidad, canal y enlace o captura de la diferencia.',
            'Descripción del cambio realizado y enlace HTTPS de evidencia accesible para quien verifica, sin contraseñas ni datos personales innecesarios.'
        ],
        steps: [
            'Entrar a Agenda → Control de publicaciones, buscar la unidad y abrir la tarea Corregir publicación. Leer las observaciones y, cuando esté disponible, Historial y evidencias.',
            'Comparar el error con la unidad y el aviso actuales. Si hay un cambio de precio o decisión comercial involucrados, obtener primero la autorización del propietario y derivar la edición a quien tenga permiso.',
            'El ejecutor autorizado realiza el cambio en la pantalla de Stock o cuenta del canal correspondiente. Comprobar que quedó guardado y conservar evidencia; escribir una corrección en la tarea no modifica el aviso.',
            'En la tarea asignada completar Corrección realizada con el cambio concreto y Enlace de evidencia con una URL HTTPS. Pulsar Enviar a verificar.',
            'Comprobar que la subtarea quede Corregida y que la auditoría original pase a Volver a verificar para el vendedor asignado. Corregida no significa que el aviso completo esté Verificado.',
            'El vendedor asignado o el propietario abre la auditoría original → Abrir checklist, completa todos los controles y pulsa Registrar verificación. En canales activos debe registrar precio, moneda y kilometraje observados.',
            'Si persisten diferencias, el auditor las marca como error con canal, descripción, propuesta y evidencia. Conservar el nuevo pedido de corrección; solo una auditoría sin errores verifica la publicación.'
        ],
        checklist: [
            'Tarea y unidad correctas; ejecutor asignado y permiso real para el cambio.',
            'Cambio efectivamente realizado y evidencia HTTPS registrada antes de enviar.',
            'Subtarea corregida diferenciada de auditoría original pendiente de nueva verificación.',
            'Vendedor asignado o propietario completó la reauditoría; las diferencias de Stock se marcaron como error.'
        ],
        errors: [
            'Dar por corregido el aviso escribiendo una nota sin aplicar el cambio o aportar evidencia.',
            'Intentar completar la auditoría final con un perfil de Contenido que no sea el vendedor asignado ni el propietario, o cerrarla desde la tarea genérica de Agenda.'
        ],
        exceptions: [
            'Si no existe una tarea asignada, no hay permiso o la corrección excede contenido, pedir al propietario la derivación; no registrar como realizado lo que está bloqueado.',
            'Si el sistema informa que la tarea cambió, actualizar la vista y revisar el historial antes de repetir. Si faltan horarios, informar al propietario para configurar el circuito.'
        ],
        limits: [
            'Contenido registra su corrección asignada; la reauditoría formal está reservada al vendedor de la unidad o al propietario.',
            'No crear, editar ni completar estas tareas por la vía genérica de Agenda para evitar el checklist. El permiso técnico no autoriza nuevas condiciones comerciales.'
        ],
        askOwner: [
            'Consultar cuando la corrección involucra precio, estado operativo, disponibilidad, un dato no confirmado o facultades que el ejecutor no posee.',
            'Solicitar definición del vendedor, responsable de corrección, acceso al canal o configuración laboral si impiden continuar.'
        ],
        referral: [
            'Derivar correcciones técnicas al editor habilitado o responsable del canal, con error, unidad y evidencia.',
            'Devolver el trabajo realizado al vendedor mediante Enviar a verificar; escalar al propietario los bloqueos y las decisiones comerciales.'
        ]
    },
    {
        objective: 'Comprobar y ajustar la exposición comercial de una unidad reservada o vendida, respetando su estado operativo y gestionando por separado el catálogo público y cada canal externo.',
        responsible: 'Responsable de publicaciones por canal, coordinado con el vendedor de la operación',
        requirements: [
            'Reserva o venta confirmada por Ventas en la unidad y operación correctas. Una solicitud, comentario o captura sin validar no determina el estado operativo.',
            'Listado de avisos existentes y responsables con acceso autorizado por canal. El propietario debe definir si corresponde ocultar, retirar o identificar de otra forma el aviso externo antes de ejecutar.',
            'La visibilidad web requiere stock.publish o edición de Stock; publication.content.correct solo permite documentar una corrección asignada. Los registros vendidos fuera del stock activo requieren derivación al editor con acceso histórico cuando sea necesario.'
        ],
        documents: [
            'Referencia de unidad y operación, estado confirmado y persona de Ventas que lo verificó.',
            'URL, fecha y estado de cada aviso antes y después; evidencia HTTPS de retiro, ocultamiento o acción autorizada en cada canal.'
        ],
        steps: [
            'Confirmar con Ventas que la unidad está realmente Reservada o Vendida en la operación y en Stock. Si no coinciden, pedir la corrección al área operativa antes de actuar sobre la publicidad.',
            'Abrir el catálogo público y buscar la unidad. Los estados Reservado y Vendido, o sold marcado, la excluyen del catálogo aunque Mostrar en sitio web siga activado; comprobar la ausencia real.',
            'Para una unidad reservada todavía accesible, el publicador habilitado puede entrar a Stock → Fotos y catálogo → Fotos y publicación y revisar Publicación Web. Si se autorizó ocultarla manualmente, desactivar Mostrar en sitio web y pulsar Guardar Publicación.',
            'Si la unidad vendida ya no aparece en Fotos y catálogo o se informa que no pertenece al stock activo, no cambiarla a Disponible. Derivar cualquier mantenimiento histórico al editor de Stock con el acceso correspondiente.',
            'El responsable de cada canal externo abre el aviso y ejecuta manualmente la acción autorizada. Verificar el resultado público o el estado informado por el canal y conservar su evidencia; el cambio de Stock no retira esos avisos.',
            'Registrar el resultado por canal y los pendientes. En una corrección de Contenido asignada completar Corrección realizada y Enlace de evidencia, pulsar Enviar a verificar y esperar la reauditoría del vendedor o propietario.',
            'Si se cancela una reserva o cambia la venta, pedir primero a Ventas y al propietario que confirmen el estado y la nueva decisión de publicación. No reactivar avisos a partir de una suposición.'
        ],
        checklist: [
            'Reserva o venta confirmada en la unidad y operación correctas.',
            'Ausencia de la unidad comprobada en el catálogo público, sin alterar el estado operativo para conseguirla.',
            'Cada canal externo tiene acción autorizada, responsable, resultado y evidencia o bloqueo explícito.',
            'Corrección de publicidad y resolución de la reserva o venta permanecen separadas.'
        ],
        errors: [
            'Creer que el interruptor activado publica una unidad reservada o vendida, o que el cambio de estado elimina todos los avisos externos.',
            'Cambiar a Disponible, cancelar una reserva o modificar una venta para poder abrir o corregir su publicidad.'
        ],
        exceptions: [
            'Si un aviso externo sigue visible por falta de acceso o demora del canal, registrar ese pendiente con URL y escalarlo; no marcarlo como retirado.',
            'Si hay discrepancia entre operación, Stock y catálogo, conservar evidencia de las tres fuentes y pedir revisión sin borrar ni recrear la unidad.'
        ],
        limits: [
            'Contenido no cancela reservas, modifica ventas ni decide la disponibilidad. Guardar Publicación en la vista limitada solo cambia la visibilidad web.',
            'La exclusión del catálogo público no confirma el retiro de redes externas ni autoriza publicar nuevamente tras una cancelación.'
        ],
        askOwner: [
            'Confirmar la acción por canal para reservados y vendidos cuando la empresa todavía no la haya definido, y quién autoriza una eventual republicación.',
            'Consultar ante un canal sin responsable, estado contradictorio, solicitud de mantener un vendido visible o necesidad de acceso histórico.'
        ],
        referral: [
            'Derivar el estado de la operación a Ventas; mantenimiento histórico al editor de Stock autorizado.',
            'Derivar ejecución y bloqueos externos al responsable de cada cuenta, y decisión comercial o republicación al propietario.'
        ]
    },
    {
        objective: 'Coordinar con el vendedor la resolución de faltantes o diferencias de una publicación, dejando responsables, evidencia y próximos pasos sin compartir información económica restringida ni asumir permisos de asignación.',
        responsible: 'Responsable de Contenido y vendedor asignado; propietario configura las asignaciones de Control',
        requirements: [
            'Unidad, observación concreta y vendedor identificado. Confirmar con el propietario el medio interno de coordinación y quién debe responder antes de iniciar el seguimiento.',
            'Para consultar y registrar una corrección de Contenido se necesita publication.content.correct y una tarea asignada. Crear un evento de seguimiento en Agenda requiere el acceso de lectura y escritura de Agenda del perfil.',
            'Solo el propietario configura asignaciones y solicita revisiones extraordinarias de Control de publicaciones. Registrar el nombre de alguien en una nota o evento no realiza esa asignación.'
        ],
        documents: [
            'Referencia de unidad y tarea, canal, diferencia encontrada, evidencia disponible y pregunta concreta al vendedor.',
            'Respuesta recibida, fuente que la respalda, responsable de aplicarla y fecha de seguimiento acordada; no incluir costo, margen ni información de otras operaciones.'
        ],
        steps: [
            'En Agenda → Control de publicaciones, localizar la tarea asignada y revisar la unidad, observaciones e Historial y evidencias. Si el problema no tiene tarea, comunicarlo al propietario para que determine su circuito.',
            'Enviar al vendedor la referencia de la unidad y una solicitud concreta: dato por confirmar, material faltante o diferencia observada por canal. Utilizar el medio interno autorizado y compartir solo lo necesario.',
            'Si hace falta asignar unidad o responsable de correcciones, el propietario entra a Asignaciones, selecciona Vehículos, Vendedor y Correcciones de contenido y pulsa Guardar asignación. Contenido no modifica ese reparto por su permiso de corrección.',
            'Cuando se acuerde un seguimiento y el perfil tenga acceso a Agenda, usar Nuevo evento, completar Título, Tipo, fecha y Descripción / Notas con unidad, canal, responsable acordado y próximo paso, y pulsar Crear Evento.',
            'Contrastar la respuesta con su fuente antes de cambiar el aviso. Precio, moneda, disponibilidad o condiciones dudosas se elevan al propietario; datos de la ficha los modifica el editor autorizado.',
            'El responsable habilitado realiza el trabajo y documenta el resultado. Si existe una corrección asignada, Contenido registra el cambio y la evidencia y usa Enviar a verificar; el vendedor o propietario reaudita.',
            'Cerrar únicamente el seguimiento que se haya resuelto con evidencia. Si falta una respuesta o permiso, mantenerlo pendiente e informar el impedimento y próximo responsable.'
        ],
        checklist: [
            'Solicitud vinculada a una unidad, canal y tarea o seguimiento identificables.',
            'Vendedor y ejecutor definidos; asignación de Control realizada por el propietario cuando correspondía.',
            'Respuesta comprobada y próximo paso acordado, sin difundir costos ni márgenes.',
            'Coordinación, ejecución de la corrección y reauditoría registradas como acciones distintas.'
        ],
        errors: [
            'Confundir una mención en una nota con una tarea formalmente asignada o enviar una solicitud sin identificar unidad y canal.',
            'Cerrar el pendiente por haber recibido una respuesta, sin comprobar el dato ni la publicación resultante.'
        ],
        exceptions: [
            'Si el vendedor no está disponible o la unidad no tiene responsable, pedir al propietario que defina el reemplazo; no reasignar desde una cuenta ajena.',
            'Si no hay acceso a Agenda o a la tarea, pedir el registro al usuario autorizado y conservar el impedimento por el medio interno definido.'
        ],
        limits: [
            'publication.content.correct no permite asignar unidades, solicitar extraordinarias ni editar datos comerciales de Stock.',
            'Coordinar no aprueba precio, disponibilidad, presupuesto ni contratación; tampoco concede acceso a información de otros vendedores.'
        ],
        askOwner: [
            'Consultar antes de actuar si faltan responsable, circuito de coordinación, permiso o decisión sobre quién puede confirmar el dato.',
            'Elevar conflictos de información, falta de respuesta y cualquier cambio de condiciones comerciales.'
        ],
        referral: [
            'Derivar información o material de la unidad al vendedor; datos generales al editor de Stock y autorizaciones al propietario.',
            'Derivar el registro o asignación al usuario habilitado, y la reauditoría al vendedor asignado o propietario, con referencias y evidencia.'
        ]
    },
    {
        objective: 'Registrar un plan de publicaciones con unidades, canales, responsables y fechas verificables, separando los compromisos previstos de los avisos efectivamente publicados y de cualquier autorización de gasto.',
        responsible: 'Coordinador de Contenido, con autorización del propietario para campañas y gastos',
        requirements: [
            'Objetivo, unidades y canales definidos por el propietario o responsable comercial autorizado. Deben estar confirmados responsables y acceso de cada cuenta antes de ejecutar publicaciones.',
            'Acceso de lectura y escritura de Agenda para guardar el plan. publication.content.correct no concede ese acceso ni ejecuta campañas; si falta, el usuario habilitado debe realizar el registro.',
            'Antes de una acción pagada, debe existir decisión del propietario sobre alcance, importe, moneda y quién puede contratar. Esta guía no establece presupuestos ni criterios comerciales de la empresa.'
        ],
        documents: [
            'Objetivo y referencia de cada unidad, canal, responsable, material validado, fechas propuestas y dependencias pendientes.',
            'Respaldo de autorizaciones y, para cada ejecución, URL del aviso, fecha, estado observado y evidencia. Los gastos utilizan su circuito administrativo separado.'
        ],
        steps: [
            'Reunir el objetivo y las unidades confirmadas; comprobar disponibilidad, precio, moneda, texto y fotos antes de incluirlas como listas para ejecutar. Identificar expresamente los insumos pendientes.',
            'En Agenda → Nuevo evento, completar Título y Tipo y elegir fecha y hora acordadas. En Descripción / Notas registrar objetivo, unidades, canales, responsables y pendientes; pulsar Crear Evento.',
            'Volver a consultar el evento y comprobar fecha, descripción y responsables acordados. El nombre escrito en la descripción no asigna automáticamente una tarea de Control ni acredita que alguien haya recibido el trabajo.',
            'Si se necesitan tareas de auditoría o corrección, pedir al propietario que configure Asignaciones o solicite la verificación extraordinaria desde Control de publicaciones; no crear una tarea genérica como reemplazo del checklist.',
            'Cada responsable ejecuta su publicación mediante el procedimiento de Creación de publicaciones y el acceso autorizado del canal. Una fecha agendada no publica material, sincroniza redes ni genera pagos.',
            'Actualizar el seguimiento del evento con el resultado real por canal: publicado y comprobado, pendiente con motivo, o cancelado por decisión del responsable. Conservar enlaces, fechas y evidencia sin presentar lo previsto como realizado.',
            'Para revisar o cerrar el seguimiento, cotejar el plan con las publicaciones comprobadas y los pendientes. Tramitar cualquier gasto por su módulo y autorización propios; no registrar un pago para cerrar el evento.'
        ],
        checklist: [
            'Objetivo, unidades, canales, fechas y responsables concretos registrados en el evento.',
            'Material y condiciones autorizados antes de ejecutar; las dependencias permanecen identificadas.',
            'Publicación efectivamente comprobada separada de planificación, asignación y gasto.',
            'Resultados y pendientes por canal conservan sus enlaces y evidencia.'
        ],
        errors: [
            'Confundir Crear Evento con programar una publicación automática, asignar una auditoría o autorizar un gasto.',
            'Cerrar la campaña por haber creado el plan, o copiar presupuestos, descuentos o fechas de otras campañas sin confirmación.'
        ],
        exceptions: [
            'Si cambia disponibilidad, precio, material o fecha, volver a confirmar el alcance con el responsable antes de ejecutar y actualizar el seguimiento.',
            'Si falta acceso a un canal, permiso de Agenda o autorización de gasto, mantener esa acción pendiente y derivarla; no improvisar un canal o presupuesto.'
        ],
        limits: [
            'Agenda conserva planificación y seguimiento; no publica en cuentas externas ni crea automáticamente las asignaciones de Control de publicaciones.',
            'Este registro no concede descuentos, contratación, gasto ni facultades de pago. Cada módulo y cada canal mantienen sus permisos.'
        ],
        askOwner: [
            'Confirmar objetivos, canales, responsables, autorizaciones y criterio de cierre antes de ejecutar cuando la empresa no los haya definido para la campaña.',
            'Consultar ante publicidad pagada, cambios de condiciones comerciales, uso de datos personales o una reprogramación que modifique el alcance autorizado.'
        ],
        referral: [
            'Derivar decisiones de campaña o gasto al propietario y su registro financiero al área administrativa autorizada.',
            'Derivar ejecución al responsable de cada canal, permisos al propietario y auditorías al circuito de Control con su vendedor asignado.'
        ]
    }
];
