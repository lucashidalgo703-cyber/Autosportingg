// Reviewable drafts, checked against Clients/Leads/Quotes, StockNegotiationPanel,
// ReservationModal, SaleTradeInPanel, SaleChecklistPanel, publication-quality and
// docs/roles-access.md, stock-negotiation.md and buyer-delivery-payments.md.
// These texts do not approve a commercial condition or publish a procedure.
export const salesProcedureDrafts = [
    {
        objective: 'Registrar una consulta comercial en la ficha del interesado o lead correspondiente, con datos confirmados y un próximo paso trazable, sin confundirla con el mercado de vehículos entre agencias.',
        responsible: 'Vendedor asignado al cliente o lead',
        requirements: [
            'Contacto e interés identificados; permiso para consultar y editar la ficha que se utilizará. Trabajar sólo con registros dentro del alcance de la cuenta.',
            'Antes de prometer condiciones, confirmar disponibilidad y fuente del precio; si no existe cliente formal, aplicar Registro de un cliente y conservar el estado pendiente de autorización.'
        ],
        documents: ['Referencia del cliente o lead, fecha y canal de consulta, unidad o necesidad, datos confirmados y próximo contacto acordado.'],
        steps: [
            'Buscar al interesado en Clientes por nombre o contacto antes de crear un registro; comprobar identidad y evitar duplicados.',
            'Si ya tiene ficha, abrir su edición y añadir en Notas internas la fecha, canal, unidad consultada, pregunta y respuesta confirmada. Conservar las notas anteriores y Guardar Cliente.',
            'Si la consulta ya está vinculada a un lead accesible, abrir ese detalle, usar su edición y Agregar nueva nota; Guardar Cambios. Historial de actividad sirve para consultar el registro, no para escribir directamente.',
            'Si falta la ficha formal, enviar el alta por el circuito permitido; no tratar la solicitud pendiente como cliente aprobado ni crear otra para evitar la espera.',
            'Acordar la acción siguiente. En un lead utilizar Tareas y seguimiento → + Agregar tarea; en otro caso crear una tarea propia en Agenda con fecha, referencia del interesado y objetivo.',
            'Volver a consultar la ficha y la tarea para comprobar que se guardaron. No registrar consultas de clientes en Oportunidades: ese módulo muestra vehículos ofrecidos o buscados por agencias.'
        ],
        checklist: ['Registro correcto, sin duplicados y dentro del alcance del usuario.', 'Consulta y datos pendientes guardados; próximo contacto con referencia y fecha acordada.'],
        errors: ['Usar Oportunidades como pipeline de clientes, sobrescribir notas anteriores o prometer disponibilidad sin comprobarla.'],
        exceptions: ['Si hay dos fichas posibles o no se tiene acceso, conservar la referencia de la consulta y pedir al responsable que resuelva el vínculo antes de editar.'],
        limits: ['Registrar una consulta no reserva el vehículo, aprueba una propuesta, concede crédito ni crea un movimiento de caja.', 'No incluir documentación personal en notas de tareas ni reasignar registros fuera del permiso propio.'],
        askOwner: ['Consultar vínculos dudosos y condiciones que excedan las facultades del vendedor.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar canales, responsables y evidencia de seguimiento; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar al responsable comercial la referencia del interesado, pregunta sin resolver y próximo paso; registrar la respuesta en la ficha autorizada.']
    },
    {
        objective: 'Registrar un cliente sin duplicar fichas y comprobar la autorización del alta cuando el perfil del vendedor la requiere.',
        responsible: 'Vendedor que solicita el alta del cliente',
        requirements: ['Datos aportados por el interesado y permiso para consultar Clientes y enviar la solicitud de alta.', 'Confirmar qué datos de contacto son actuales y distinguir información recibida de información todavía pendiente.'],
        documents: ['Nombre y contacto confirmado, información solicitada por el formulario y motivo de la relación comercial; referencia de la solicitud o ficha existente.'],
        steps: [
            'Entrar en Clientes y buscar coincidencias por nombre y contacto. Si la ficha ya existe, revisar sus datos y usar su edición permitida; no crear un duplicado.',
            'Para una persona nueva, abrir Solicitar alta de cliente o la acción de alta que habilite el perfil y completar los campos con los datos aportados.',
            'Anotar en Notas Internas el motivo, fecha y cualquier dato que aún deba verificarse; no inventar valores para completar campos.',
            'Si el formulario informa autorización pendiente, pulsar Enviar para autorización. Si el perfil permite el alta directa, usar Guardar Cliente y comprobar el registro creado.',
            'En Autorizaciones revisar la solicitud propia y su estado. Si se rechaza, leer el motivo y coordinar la corrección; mientras esté pendiente, no utilizarla como ficha formal aprobada.',
            'Después de la aprobación, localizar la ficha en Clientes, cotejar nombre y contacto y conservar la referencia para la cotización o venta.'
        ],
        checklist: ['Búsqueda de duplicados realizada; datos confirmados y pendientes diferenciados.', 'Solicitud enviada o ficha guardada comprobadas; aprobación verificada antes de utilizar el alta formal.'],
        errors: ['Crear otra ficha para esquivar una solicitud pendiente o asumir que enviar para autorización aprobó el alta.'],
        exceptions: ['Si la respuesta de red es incierta, revisar Clientes y Autorizaciones antes de repetir; si hay un rechazo, seguir su motivo y el circuito autorizado.'],
        limits: ['El vendedor no decide la aprobación reservada al propietario ni obtiene acceso a operaciones ajenas al registrar un cliente.'],
        askOwner: ['Solicitar revisión de duplicados, rechazos dudosos o vínculos erróneos.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar datos requeridos, responsables y circuito de autorización; mantenerla como borrador hasta esa revisión.'],
        referral: ['Informar al propietario la solicitud identificada y el punto a resolver; conservar la decisión y comprobar la ficha resultante.']
    },
    {
        objective: 'Registrar necesidades de uso, presupuesto declarado, plazo y posible permuta para seleccionar alternativas comprobables, sin presentar supuestos como financiación o condiciones aprobadas.',
        responsible: 'Vendedor asignado al interesado',
        requirements: ['Cliente o lead identificable y permiso de edición; consentimiento del interesado para el próximo contacto por el canal acordado.', 'Fuente autorizada de disponibilidad e información de las unidades; las condiciones aún no confirmadas deben permanecer pendientes.'],
        documents: ['Fecha del diagnóstico, uso previsto, prioridades, presupuesto y moneda declarados, forma de pago propuesta, plazo y datos preliminares de permuta.'],
        steps: [
            'Consultar al interesado sobre uso previsto, prioridades y restricciones; registrar lo que efectivamente responde sin completar respuestas por suposición.',
            'Distinguir presupuesto declarado y moneda, capacidad o forma de pago propuesta y cualquier condición sujeta a autorización o validación financiera.',
            'En Clientes → edición → Notas Internas guardar el diagnóstico conservando antecedentes; si existe lead accesible, usar Agregar nueva nota y Guardar Cambios en su edición.',
            'Si hay permuta, registrar sus datos como preliminares y derivar a Registro de una permuta para la evaluación técnica y comercial; no prometer una tasación definitiva.',
            'Comparar alternativas con unidades disponibles y datos verificados; si la información técnica no está accesible al vendedor, pedir la ficha al responsable autorizado.',
            'Anotar dudas pendientes y acordar una tarea de seguimiento en el lead o en Agenda. Consultar la ficha después de guardar para verificar el registro.',
            'No utilizar Oportunidades como ficha del interesado: sus publicaciones corresponden a vehículos de la red de agencias.'
        ],
        checklist: ['Necesidades, presupuesto y moneda declarados guardados; supuestos y autorizaciones identificados.', 'Alternativas y próximo paso referenciados sin prometer crédito, tasación o disponibilidad no confirmados.'],
        errors: ['Confundir presupuesto con crédito aprobado, inventar preferencias o gestionar al interesado como una publicación de Oportunidades.'],
        exceptions: ['Si el interesado no confirma un dato o cambia sus necesidades, registrar pendiente o la nueva respuesta con fecha, sin borrar el contexto anterior.'],
        limits: ['El diagnóstico no aprueba crédito, fija valor de permuta, reserva stock ni autoriza una excepción comercial.'],
        askOwner: ['Consultar incompatibilidades entre necesidad y oferta disponible o condiciones que requieran una excepción.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar responsables, canales y alcance de la información solicitada; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar la duda técnica, financiera o documental al área competente con la referencia del interesado y los datos confirmados, y registrar su respuesta.']
    },
    {
        objective: 'Presentar una unidad con disponibilidad y precio comprobados y una fuente técnica autorizada, sin atribuir al panel de Negociación fotografías o historial que no contiene.',
        responsible: 'Vendedor que presenta la unidad',
        requirements: ['Unidad identificada y disponibilidad actual comprobable; acceso a Stock → Negociación para precios si el perfil lo permite.', 'Disponer de ficha, fotografías y antecedentes facilitados por el responsable autorizado o visibles en una operación propia. Si faltan, obtenerlos antes de afirmar características.'],
        documents: ['Referencia de unidad y fecha de consulta; ficha o material autorizado de equipamiento, estado e historial y registro de preguntas pendientes.'],
        steps: [
            'Buscar marca, modelo o dominio en Stock → Negociación y cotejar la unidad y el precio Publicado. Revisar avisos de datos pendientes o disponibilidad contradictoria.',
            'Para fotos, equipamiento e historial, consultar la ficha o material autorizado entregado por el responsable. Negociación muestra información comercial y precios, no sustituye esa fuente técnica.',
            'En una operación propia puede consultarse la información de la unidad que expone el CRM; no intentar abrir inventario general si el perfil no lo habilita.',
            'Presentar sólo los datos respaldados, separando estado comprobado, información declarada y dudas pendientes. No usar imágenes de otra unidad como propias.',
            'Registrar preguntas y respuestas pendientes en Notas Internas del cliente, nota del lead o Notas Comerciales de la operación, según el vínculo y permiso; guardar y comprobar.',
            'Pedir al área correspondiente la información faltante y acordar seguimiento mediante tarea del lead o Agenda; confirmar la respuesta antes de comunicarla como un hecho.'
        ],
        checklist: ['Unidad, precio y disponibilidad cotejados.', 'Fuente técnica y fotografías verificadas; preguntas pendientes guardadas y derivadas.'],
        errors: ['Suponer que Negociación contiene la ficha técnica completa o afirmar accesorios, historial o estado sin respaldo.'],
        exceptions: ['Si la unidad desaparece de disponibles, presenta reserva o hay discrepancias entre material y ficha, suspender esa propuesta y pedir verificación al responsable.'],
        limits: ['El acceso a Negociación no concede edición ni consulta de inventario general; presentar una unidad no la reserva ni cambia su precio.'],
        askOwner: ['Consultar discrepancias relevantes o compromisos que excedan la información comprobada.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar las fuentes técnicas autorizadas y responsables; mantenerla como borrador hasta esa revisión.'],
        referral: ['Enviar al responsable técnico la unidad, dato que requiere verificación y referencia de la consulta, conservando la respuesta en la ficha autorizada.']
    },
    {
        objective: 'Preparar y guardar una cotización con precio, moneda, vencimiento y condiciones identificables, usando Probar oferta sólo para una oferta de contado y conservando las autorizaciones de las excepciones.',
        responsible: 'Vendedor asignado a la cotización',
        requirements: ['Cliente y unidad comprobados; permisos para Negociación y Cotizaciones o intervención del usuario habilitado.', 'Condiciones autorizadas y vigencia confirmada por el responsable comercial. No adoptar automáticamente el vencimiento o textos de ejemplo precargados por el formulario.'],
        documents: ['Referencia de cliente, unidad, precio y moneda; resultado de simulación de contado, condiciones de pago, vencimiento y decisión autorizante cuando corresponda.'],
        steps: [
            'Comprobar disponibilidad de la unidad y consultar sus precios en Stock → Negociación. Si falta el piso o aparece Datos pendientes/Revisar precio publicado, solicitar revisión antes de presentar una condición como autorizada.',
            'Si la propuesta es de contado, abrir Probar oferta, ingresar el importe en la moneda indicada y Calcular oferta. Revisar el resultado y sus datos pendientes.',
            'Probar oferta evalúa un importe de contado: no valida por sí mismo financiación, cuotas, permutas, fechas de cobro ni otras condiciones. Esos puntos requieren su evaluación y autorización específica.',
            'Si el importe o las condiciones requieren excepción, aplicar Solicitud de autorización comercial y obtener una resolución expresa antes de confirmarlos al cliente; la simulación no envía una solicitud.',
            'En Cotizaciones, abrir la acción de nueva cotización disponible y seleccionar cliente y unidad. Cargar el precio y moneda aprobados, Condiciones de pago y Vencimiento confirmados.',
            'En Notas de la cotización, identificar condiciones sujetas a validación y referencia de la autorización recibida; no incluir costos o márgenes internos en material que se entregará al cliente.',
            'Usar Guardar o Crear Cotización según el formulario; volver a abrir el registro y cotejar cliente, unidad, precio, moneda, condiciones y fecha de vigencia.',
            'Antes de imprimir o generar PDF, revisar todo el contenido que verá el cliente. Registrar el envío por el canal autorizado y agendar su seguimiento; guardar no demuestra que se haya enviado.',
            'Si cambian condiciones de una cotización ya presentada, usar Nueva revisión cuando corresponda y conservar la referencia de la anterior; comprobar la nueva versión antes de reenviarla.'
        ],
        checklist: ['Oferta de contado diferenciada de condiciones financieras o de permuta.', 'Cotización guardada y reabierta con precio, moneda, condiciones y vencimiento correctos.', 'Autorización identificada; material para el cliente sin datos internos y seguimiento registrado.'],
        errors: ['Tomar el piso o la simulación como aprobación de crédito o de una permuta, copiar condiciones de ejemplo o reemplazar una propuesta histórica sin identificar su revisión.'],
        exceptions: ['Si no hay permisos, datos suficientes o resolución autorizante, conservar el pedido como pendiente y derivar; no presentar una condición incompleta como aprobada.'],
        limits: ['Cotizar no reserva stock, modifica precios publicados, acredita pagos ni aprueba financiación.', 'No configurar mínimos de negociación ni asumir equivalencias ARS/USD sin el tipo de cambio autorizado de la operación.'],
        askOwner: ['Solicitar decisión ante importes fuera de pauta, piso pendiente, financiación, permutas o condiciones especiales.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben validar pauta, vigencia, responsables y evidencia de autorización; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar con cliente, unidad, cotización, importe, moneda y condición concreta a resolver; guardar la respuesta en el registro correspondiente antes de confirmar la propuesta.']
    },
    {
        objective: 'Dar seguimiento a una cotización real, registrar respuesta y próximo contacto y conservar las versiones presentadas al cliente.',
        responsible: 'Vendedor asignado al presupuesto',
        requirements: ['Cotización identificada, datos de contacto confirmados y acceso a su cliente o lead y a las tareas de seguimiento.', 'Conocer qué versión se envió y su vencimiento; no reutilizar una propuesta vencida sin verificar condiciones.'],
        documents: ['Número o referencia de cotización y versión, fecha/canal de presentación, respuesta confirmada y próxima acción acordada.'],
        steps: [
            'Buscar el presupuesto en Cotizaciones y abrir la versión presentada; cotejar cliente, unidad, condiciones de pago y vencimiento.',
            'Antes de reiterar la propuesta, verificar disponibilidad y vigencia de precio y condiciones con la fuente autorizada.',
            'Registrar la respuesta u objeción en Notas Internas del cliente o en Agregar nueva nota de la edición del lead; guardar sin borrar antecedentes.',
            'En el lead usar Tareas y seguimiento → + Agregar tarea, o crear una tarea propia en Agenda con la referencia del presupuesto, objetivo y fecha acordada.',
            'Al realizar el contacto, registrar su resultado y actualizar o completar la tarea correspondiente. Si cambian precio o condiciones, obtener autorización y generar la revisión de cotización que corresponda.',
            'Reabrir la ficha y comprobar la nota y el siguiente seguimiento. No utilizar Oportunidades como pipeline: sus avisos son vehículos de agencias.'
        ],
        checklist: ['Versión y vigencia comprobadas; respuesta y contacto registrados.', 'Tarea guardada y actualizada con el siguiente paso real; cotización anterior conservada.'],
        errors: ['Reenviar una cotización vencida sin revisión, cambiar condiciones sin autorización o registrar el seguimiento en Oportunidades.'],
        exceptions: ['Si el interesado no responde, registrar el intento y acordar el siguiente paso según la pauta del responsable; no inventar una respuesta o una aceptación.'],
        limits: ['Una tarea completada no implica venta ganada, reserva, pago ni aceptación de nuevas condiciones.'],
        askOwner: ['Consultar cambios de condiciones o excepciones a la pauta comercial.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar canales, responsables y pauta de seguimiento; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar la cotización y la objeción concreta al área o propietario que debe decidir; registrar la respuesta y su nueva versión si corresponde.']
    },
    {
        objective: 'Registrar un vehículo recibido en parte de pago con datos, valor, moneda y evaluación identificables, verificando el saldo de la operación sin confundir la permuta con dinero cobrado o alta automática en Stock.',
        responsible: 'Vendedor asignado a la operación con permuta',
        requirements: ['Operación propia identificada, permiso de escritura y sección Permutas editable; no editar una venta cancelada ni continuar si el CRM bloquea la operación.', 'Valor y moneda de toma autorizados; respuesta de revisión técnica/documental o condiciones pendientes expresamente registradas antes de confirmar la toma.'],
        documents: ['Datos del vehículo y titular declarados, resultado de revisión técnica y documental, valor autorizado y moneda, referencia de la decisión y tipo de cambio confirmado si corresponde.'],
        steps: [
            'Abrir la operación propia en Mis ventas y su sección Permutas. Comprobar comprador, vehículo vendido y las tomas existentes antes de agregar otra.',
            'Si sólo existe una propuesta preliminar de toma, registrarla en Notas Comerciales y solicitar evaluación; no ingresar un valor como definitivo para eludir la autorización pendiente.',
            'Con la toma autorizada, pulsar Agregar vehículo o editar la permuta existente. Completar marca, modelo, año, dominio, kilometraje y datos del titular con respaldo disponible.',
            'Cargar Valor Tomado y su Moneda. Registrar estado y observaciones mecánicas/documentales según la respuesta del área; separar lo declarado de lo verificado y no inventar datos de deuda o gravámenes.',
            'Si la moneda de la toma o seña difiere de la venta, utilizar el tipo de cambio confirmado para esa operación en el formulario. No asumir equivalencia ni convertir cambiando la moneda original del valor.',
            'Revisar la previsualización del total de permutas y saldo del comprador; pulsar Guardar vehículo y comprobar la toma persistida y el saldo resultante al recargar la operación.',
            'Conservar en Notas Comerciales la referencia de autorización y revisión y los pendientes técnicos. El legajo del vehículo recibido se consulta por su panel documental correspondiente.',
            'Ingresar a Stock es una acción separada y restringida. Si el vendedor no está habilitado, solicitar al responsable su tratamiento; no crear otra unidad ni un movimiento de caja para representar la toma.'
        ],
        checklist: ['Toma correcta y sin duplicados; valor, moneda y autorización identificados.', 'Estado técnico/documental y supuestos diferenciados; conversión validada si corresponde.', 'Guardado y saldo de venta comprobados; alta de Stock separada del registro de permuta.'],
        errors: ['Tomar una tasación preliminar como definitiva, registrar dos veces el mismo usado, contar su valor como efectivo o generar otra compra para representarlo.'],
        exceptions: ['Ante error de guardado o respuesta incierta, recargar y comprobar si la toma quedó antes de repetir. Si cambia el valor o la moneda, pedir la revisión autorizante antes de editar.', 'Si faltan datos técnicos o documentales relevantes, conservar la propuesta pendiente y derivar al responsable.'],
        limits: ['Registrar una permuta modifica la composición comercial y el saldo de la operación; no equivale a acreditar dinero.', 'El vendedor no recibe autorización general para dar altas de inventario ni resolver cuestiones técnicas o profesionales.'],
        askOwner: ['Solicitar valor de toma y condiciones excepcionales; consultar conflictos entre evaluación técnica, documentación y propuesta comercial.', 'Antes de aprobar esta ficha, el propietario y las áreas comercial y documental deben revisar responsables, evidencias de toma y tratamiento de pendientes; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar al responsable técnico o documental con venta, usado y punto a validar; registrar su respuesta y la autorización de valor antes de confirmar la toma.']
    },
    {
        objective: 'Solicitar una decisión comercial expresa y trazable para una condición que excede las facultades del vendedor, sin confundir una simulación con una solicitud o una aprobación.',
        responsible: 'Vendedor que propone la excepción comercial',
        requirements: ['Cliente y unidad identificados; propuesta, importe, moneda, condición excepcional y motivo disponibles.', 'Conocer quién puede decidir la excepción y el canal interno autorizado. Si no están definidos, pedirlos al propietario antes de prometer una respuesta favorable.'],
        documents: ['Cotización o venta vinculada, propuesta y condición pendientes, resultado de contado si aplica, decisión solicitada y respuesta expresa con responsable, fecha, alcance y referencia.'],
        steps: [
            'Identificar qué precio o condición excede la pauta propia. Si se probó una oferta en Negociación, conservar su resultado como información de contado; no tomarlo por solicitud enviada.',
            'Si existe una acción específica de autorización para esa operación, utilizarla según su alcance real. Las solicitudes de alta de cliente o vehículo no autorizan por sí mismas descuentos, financiación ni otras condiciones comerciales.',
            'Si no existe una acción específica para la excepción, dejar el pedido en Notas de la cotización o en Notas Comerciales de la venta, según el registro existente: cliente, unidad, importe, moneda, condición, motivo y estado pendiente. Guardar y verificar.',
            'Comunicar el pedido al propietario por el canal interno autorizado y crear seguimiento en Agenda con la referencia del registro y el próximo contacto acordado. No reasignar tareas a otra persona si el perfil no lo permite.',
            'Antes de confirmar al cliente, obtener una respuesta expresa del propietario que identifique qué se autoriza, con qué condiciones y para qué propuesta. Ausencia de respuesta o simulación favorable no son aprobación.',
            'Guardar la fecha, responsable, contenido y referencia de la resolución en la misma cotización o venta, sin exponer información interna en el documento a entregar al cliente.',
            'Aplicar únicamente la condición autorizada por el circuito correspondiente. Si cambian unidad, moneda, importe o condición relevante, solicitar nueva decisión y comprobar la versión antes de comunicarla.'
        ],
        checklist: ['Excepción y registro identificados; pedido guardado y comunicado.', 'Respuesta expresa con alcance y responsable conservada; propuesta final consistente con ella.'],
        errors: ['Tratar Probar oferta como envío de autorización, usar un alta aprobada para justificar un descuento o prometer aprobación por silencio.'],
        exceptions: ['Si el canal o autorizador no está definido, mantener pendiente y pedir definición al propietario.', 'Si dos respuestas se contradicen o la condición cambió, no escoger una por conveniencia: solicitar aclaración y conservar ambas referencias.'],
        limits: ['La nota o tarea conserva el pedido pero no crea un flujo automático de aprobación que el sistema no ofrezca.', 'No modificar mínimos, caja, datos o condiciones fuera de los permisos para ejecutar la resolución.'],
        askOwner: ['Solicitar la decisión sobre la excepción y la definición del autorizador o suplente cuando falte.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben validar facultades, canales y respaldo exigible de las decisiones; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar la cotización o venta, condición exacta y decisión solicitada; registrar respuesta y seguimiento en el mismo contexto.']
    },
    {
        objective: 'Registrar una reserva propia con precio, condiciones y vencimiento confirmados y verificar el estado del vehículo, distinguiendo la seña efectivamente recibida de una promesa y del movimiento financiero que la acredita.',
        responsible: 'Vendedor que toma la reserva',
        requirements: ['Cliente o lead y vehículo correctos, disponibilidad actual y permiso para reservar dentro de operaciones propias.', 'Precio, moneda, condiciones y vencimiento autorizados. Confirmar un vencimiento futuro válido: la fecha sugerida por el formulario no constituye política de la empresa.', 'Conocer si hubo seña efectivamente recibida y su respaldo. Si sólo se prometió, conservar Monto de Seña en cero y registrar la promesa como condición pendiente.'],
        documents: ['Referencias de cliente/lead y unidad; precio y moneda, condiciones, vencimiento, responsable y autorización.', 'Si se recibió seña: importe y moneda originales, medio, fecha y comprobante; referencia de la acreditación o del movimiento ya registrado que debe conciliar Finanzas.'],
        steps: [
            'Desde el detalle de un lead propio vinculado a la unidad, usar Tomar reserva para abrir Tomar Reserva y cotejar el contexto mostrado. Si no existe ese registro o la acción no está habilitada, solicitar al responsable el circuito permitido; no inventar una reserva desde otra pantalla.',
            'Revisar Precio Acordado y Moneda. Cargar condiciones y vendedor responsable; no adoptar importes ni textos de ejemplo sin verificar.',
            'Elegir Vencimiento de la Reserva conforme a la decisión autorizada y confirmar que sea futuro y admitido por el sistema. No inventar una duración fija de la reserva.',
            'Completar Monto de Seña, Moneda y Medio sólo por lo efectivamente recibido y respaldado. Si no se recibió dinero, mantener cero; escribir la condición o promesa pendiente en Condiciones o Notas.',
            'Pulsar Confirmar Reserva. Al finalizar, revisar la reserva activa y su vencimiento en Reservas o en el registro de origen, y comprobar que el vehículo quedó Reservado.',
            'Guardar una reserva no crea por sí mismo un movimiento de Caja. Para la seña recibida, entregar a Finanzas importe, moneda, fecha, operación y comprobante para conciliarla por el circuito autorizado.',
            'Si la seña ya tiene un ingreso registrado, pedir su vinculación; no generar otro cobro. Si falta registrar su ingreso, Finanzas debe acreditar únicamente la parte sin movimiento y verificar el saldo.',
            'Si la reserva se incorpora a una venta, revisar la seña aplicada y sus monedas en la operación. Adjuntar el comprobante mediante Cobros y cuotas cuando ese circuito esté disponible; solicitar al usuario habilitado lo que el vendedor no pueda realizar.',
            'Registrar en la ficha o Notas de la operación la reserva y la referencia de conciliación. Agendar el seguimiento del vencimiento y verificar el resultado antes de repetir una acción con respuesta incierta.'
        ],
        checklist: ['Contexto y disponibilidad correctos; precio, moneda, condiciones y vencimiento futuro comprobados.', 'Reserva activa guardada y vehículo Reservado; seguimiento acordado.', 'Seña recibida diferenciada de promesa y de movimiento financiero; acreditación o vínculo sin duplicar.'],
        errors: ['Ingresar como seña un importe sólo prometido, asumir que reservar acredita Caja o volver a cobrar para representar un ingreso ya registrado.', 'Tomar la fecha sugerida como duración obligatoria o ignorar una reserva previa de la misma unidad.'],
        exceptions: ['Si el sistema indica conflicto de disponibilidad, no cambiar el estado de Stock para forzar la reserva; pedir revisión al propietario.', 'Ante respuesta incierta, revisar reserva y vehículo antes de reintentar. Cancelar, vencer o convertir la reserva son acciones separadas y no autorizan devoluciones o anulaciones financieras supuestas.'],
        limits: ['El vendedor gestiona reservas propias; registrar la seña no confirma acreditación bancaria ni concede acceso a Caja.', 'El estado Reservado no equivale a venta confirmada o entrega autorizada; no alterar movimientos, cuentas o saldos para hacerlos coincidir con la reserva.'],
        askOwner: ['Consultar condiciones y vencimiento excepcionales, conflictos de unidad y decisiones de cancelación o devolución.', 'Antes de aprobar esta ficha, el propietario, Comercial y Finanzas deben validar responsables, criterios de reserva y evidencia de seña/conciliación; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar al propietario los conflictos de reserva y a Finanzas la referencia y evidencia de la seña; conservar la resolución y comprobar la imputación resultante.']
    },
    {
        objective: 'Seguir una negociación propia mediante su cotización, cliente o lead y operación existente, registrando avances y autorizaciones sin utilizar Oportunidades como pipeline comercial.',
        responsible: 'Vendedor asignado a la negociación',
        requirements: ['Registro del interesado y última propuesta identificados; acceso autorizado a la cotización o venta propia.', 'Condiciones vigentes y autorizaciones verificables; las modificaciones relevantes deben revisarse antes de comunicarlas.'],
        documents: ['Referencia de cotización y versión o venta, fecha/canal del contacto, avances, objeciones, decisiones y próximo paso acordado.'],
        steps: [
            'Abrir la última cotización en Cotizaciones o la operación propia en Mis ventas. Cotejar interesado, unidad y condiciones vigentes antes de contactar.',
            'Revisar antecedentes en Notas Internas del cliente, notas del lead o Notas Comerciales de la venta, según el registro que concentra la gestión.',
            'Registrar con fecha la respuesta real, objeción, dato pendiente y compromiso asumido dentro de las facultades propias; guardar sin borrar decisiones anteriores.',
            'Si se necesita cambiar precio, financiación, toma u otra condición, solicitar resolución conforme a Solicitud de autorización comercial y conservar su referencia antes de confirmarla.',
            'Actualizar la cotización mediante su revisión cuando corresponda; no presentar una versión vieja como si contuviera las condiciones nuevas.',
            'Crear o actualizar la tarea del lead o de Agenda con el próximo objetivo y fecha acordada; completar la tarea anterior sólo cuando la acción realmente se realizó.',
            'Volver a consultar el registro y la tarea para verificar persistencia. Oportunidades corresponde a avisos de vehículos entre agencias y no reemplaza estos registros del cliente.'
        ],
        checklist: ['Última propuesta y condiciones comprobadas; avance y pendientes guardados.', 'Autorizaciones y revisión vinculadas; próxima acción trazable.'],
        errors: ['Modificar una negociación ajena, usar una autorización antigua para condiciones nuevas o gestionar el avance del cliente desde Oportunidades.'],
        exceptions: ['Si cambió el responsable o no hay acceso a la operación, pedir resolución al propietario y no crear una venta duplicada para continuar.'],
        limits: ['Una nota o estado de seguimiento no confirma una venta, reserva, crédito, cobro o entrega.'],
        askOwner: ['Consultar cambios de condiciones, asignaciones y conflictos entre propuestas vigentes.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben revisar la pauta de negociación y el registro de decisiones; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar propuesta, objeción y decisión requerida con sus referencias; conservar la respuesta en la negociación y actualizar la tarea.']
    },
    {
        objective: 'Registrar que una negociación no continúa y su motivo confirmado, conservando cliente e historial y resolviendo por separado reservas, ventas o compromisos que sigan vigentes.',
        responsible: 'Vendedor asignado a la negociación no concretada',
        requirements: ['Interesado y propuesta identificados y acceso al registro autorizado.', 'Resultado confirmado o evidencia del intento sin respuesta claramente diferenciados; no atribuir al cliente motivos que no informó.'],
        documents: ['Cotización o lead relacionado, fecha, motivo declarado o resultado sin respuesta, reserva/venta existente y compromisos pendientes.'],
        steps: [
            'Revisar la cotización y la ficha del interesado para comprobar qué propuesta deja de continuar y si hay una reserva u operación vinculada.',
            'Registrar fecha, respuesta y motivo confirmado en Notas Internas del cliente o Agregar nueva nota de la edición del lead; distinguir no aceptó, aún no respondió y condición pendiente.',
            'Sólo después de resolver por su circuito las reservas o compromisos incompatibles y confirmar con el responsable que la negociación terminó, seleccionar Estado CRM Perdido en el lead y Guardar Cambios; comprobar el resultado y el estado de la unidad.',
            'Si sólo existe una cotización, conservar su documento e historial y anotar el resultado; no crear una venta para poder marcarla perdida.',
            'Revisar tareas abiertas en el lead o Agenda. Completar o cancelar únicamente el seguimiento que corresponda y conservar cualquier compromiso pendiente con responsable y fecha.',
            'Si existe reserva, venta, seña o documento publicado, solicitar su tratamiento por los circuitos respectivos. Dar por perdida la negociación no autoriza cancelar esos registros o devolver dinero automáticamente.',
            'Comprobar el resultado en la ficha y la unidad con el responsable si hubo cambio de estado. No borrar al cliente ni usar Oportunidades, que representa vehículos de agencias.'
        ],
        checklist: ['Propuesta y resultado identificados; motivo real guardado sin suposiciones.', 'Historial conservado y tareas ajustadas; reservas, señas y operaciones pendientes derivadas por separado.'],
        errors: ['Marcar perdido por falta de respuesta sin criterio confirmado, borrar la ficha o asumir que cerrar seguimiento devuelve la seña y libera todos los compromisos.'],
        exceptions: ['Si el interesado no comunicó una decisión, conservarlo como pendiente de seguimiento según la pauta del responsable; no inventar un rechazo.', 'Si el resultado contradice una reserva o venta activa, pedir revisión antes de alterar estados.'],
        limits: ['Esta ficha no permite anular ventas, cuotas, cobros o reservas fuera de sus circuitos ni modificar una operación ajena.'],
        askOwner: ['Consultar resultados dudosos y decisiones sobre reserva, cancelación o devolución.', 'Antes de aprobar esta ficha, el propietario y el responsable comercial deben validar el criterio para cerrar seguimiento y el tratamiento de compromisos pendientes; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar al propietario la propuesta y los compromisos que siguen activos; derivar a Finanzas cualquier decisión sobre dinero y registrar su resolución.']
    },
    {
        objective: 'Auditar todas las comprobaciones de una tarea de publicación asignada, registrar diferencias con evidencia y volver a verificar después de una corrección hasta reflejar el resultado real.',
        responsible: 'Vendedor asignado a la auditoría de publicaciones',
        requirements: ['Acceso a Agenda → Control de publicaciones y tarea asignada; unidad y canales de publicación identificados.', 'Precio y disponibilidad confirmados por la fuente autorizada y material técnico suficiente para comparar los avisos. La revisión no concede permiso para cambiar precios.'],
        documents: ['Tarea y unidad, checklist completo, estado observado de cada canal y sus enlaces; diferencias, propuesta de corrección y evidencia HTTPS sin datos personales innecesarios.'],
        steps: [
            'Abrir Agenda → Control de publicaciones → Auditorías y localizar la tarea propia. Comprobar unidad, motivo, canales, vencimiento e Historial y evidencias; no cerrarla como tarea genérica en Agenda.',
            'Revisar todos los controles de Identificación: marca/modelo, año, kilometraje, motorización, transmisión, tracción y color, contra la información verificada de la unidad.',
            'Completar Información comercial: precio autorizado, descripción, equipamiento, condiciones, disponibilidad y contacto. Revisar también todas las fotografías requeridas: principal, exteriores, laterales, interior, tablero, asientos, baúl o carga cuando aplique, calidad y vigencia.',
            'Para cada control seleccionar Correcto o Error detectado; usar No aplica sólo donde el formulario lo permita y exista motivo. No dejar controles sin verificar ni marcar correcto por falta de información.',
            'Abrir cada canal incluido y registrar si está Activo, Inactivo o No encontrado. En un aviso activo cargar precio, moneda y kilometraje observados; registrar el enlace del aviso externo cuando corresponda.',
            'Ante un error, completar canal afectado, Diferencia encontrada y Acción propuesta. Añadir un enlace HTTPS de aviso o captura/evidencia verificable según el control; no inventar una URL ni exponer archivos de clientes.',
            'Pulsar Registrar verificación y comprobar el estado e historial de la tarea. Una diferencia genera su circuito de corrección; no modificar por cuenta propia precio, disponibilidad comercial o canales fuera del permiso.',
            'El corrector habilitado registra Corrección realizada y Enlace de evidencia y usa Enviar a verificar. Cuando aparezca Volver a verificar, el vendedor asignado debe abrir otra vez el aviso real y repetir el checklist completo.',
            'Registrar la nueva verificación con el estado observado actual. Comprobar el cierre verificado o las nuevas diferencias; el mensaje de una corrección enviada no demuestra que la publicación haya quedado correcta.'
        ],
        checklist: ['Todos los controles y canales revisados; valores observados y evidencia completos.', 'Verificación guardada y diferencias remitidas por su circuito.', 'Corrección seguida de una nueva auditoría real; resultado final comprobado en historial.'],
        errors: ['Marcar toda la tarea correcta sin abrir los avisos, confundir precio sugerido con autorizado o cerrar desde Agenda sin auditoría.', 'Usar enlaces HTTP/no verificables o dar por corregido un canal sin reabrirlo después de la intervención.'],
        exceptions: ['Si falta la ficha de comparación, acceso al canal o información necesaria, registrar la diferencia y pedir respaldo al responsable; no sustituir verificación por una suposición.', 'Si la tarea cambió mientras se editaba, recargar y revisar el historial antes de reenviar.'],
        limits: ['El vendedor audita sus tareas; las correcciones se ejecutan por el usuario habilitado. El registro no publica automáticamente en redes externas ni autoriza precios nuevos.'],
        askOwner: ['Solicitar datos faltantes, revisión de precio o decisión sobre un canal inaccesible o unidad con estado contradictorio.', 'Antes de aprobar esta ficha, el propietario y el responsable de publicaciones deben validar fuentes, canales, responsables y tratamiento de evidencias; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar mediante la tarea la diferencia, canal, propuesta y evidencia; conservar el historial y comprobar la nueva auditoría antes de considerar resuelta la publicación.']
    },
    {
        objective: 'Coordinar una prueba de manejo con unidad, participante, horario y autorización confirmados previamente, dejando registro sin inventar condiciones de seguridad, cobertura o facultades del vendedor.',
        responsible: 'Vendedor coordinador de la prueba de manejo',
        requirements: ['Interesado y unidad identificados; disponibilidad comprobada y acceso al registro del cliente/lead y a Agenda.', 'Antes de ejecutar la prueba, el propietario o responsable designado debe definir y confirmar quién autoriza, condiciones de participación, control de habilitación y cobertura aplicable, recorrido, acompañamiento y responsable de custodia.', 'Si alguna condición o autorización necesaria no está confirmada, coordinar su resolución; no realizar ni prometer la prueba como aprobada.'],
        documents: ['Referencia de unidad e interesado, condiciones y autorización expresas, responsable de la prueba, horario acordado y registro del resultado o incidencia.'],
        steps: [
            'Confirmar el interés y revisar la disponibilidad real de la unidad; si tiene reserva o compromiso, consultar al responsable antes de coordinar.',
            'Obtener del autorizador la confirmación de las condiciones exigidas por la empresa para esa prueba concreta y registrar su referencia en la ficha del interesado o Notas Comerciales de la operación.',
            'Comunicar únicamente las condiciones confirmadas al interesado y acordar horario con el responsable de la unidad. No afirmar cobertura, requisitos o facultades que no fueron validados.',
            'Crear una tarea o evento propio en Agenda con unidad, referencia del interesado, horario y responsable de coordinación; guardar y comprobar que aparezca en la fecha acordada.',
            'Antes de comenzar, el responsable designado debe verificar que se cumplan las condiciones y la autorización registradas. Si cambió unidad, participante o condiciones relevantes, pedir una nueva confirmación.',
            'Al terminar o cancelar, registrar fecha, resultado, observaciones e incidencias en la ficha o Notas Comerciales; guardar y actualizar la tarea de Agenda.',
            'Derivar cualquier incidencia al responsable y propietario por el canal definido; acordar el próximo contacto comercial sin prometer soluciones fuera de pauta.'
        ],
        checklist: ['Unidad disponible y autorización/condiciones verificadas antes de realizar la prueba.', 'Participante, responsable, horario y registro de Agenda confirmados.', 'Resultado e incidencias registrados; seguimiento actualizado.'],
        errors: ['Suponer que agendar autoriza la prueba o inventar condiciones de habilitación, cobertura, recorrido o acompañamiento.'],
        exceptions: ['Sin autorización o condición necesaria confirmada, suspender la ejecución y solicitar definición al responsable.', 'Ante cambio de unidad, persona o circunstancias, conservar el registro y revisar la autorización antes de continuar.'],
        limits: ['Esta ficha no establece una política de cobertura ni sustituye la validación profesional o de la empresa; no habilita un uso del vehículo fuera de la autorización concreta.'],
        askOwner: ['Solicitar la definición del autorizador, condiciones aplicables y respuesta ante incidencias antes de ejecutar.', 'Antes de aprobar esta ficha, el propietario y los responsables de la unidad deben validar la política de pruebas y la evidencia requerida; mantenerla como borrador hasta esa revisión.'],
        referral: ['Elevar unidad, participante, horario propuesto y condición pendiente; conservar la resolución y registrar el resultado de la prueba.']
    },
    {
        objective: 'Preparar y coordinar la entrega de una operación propia con los checklists y confirmaciones de cada área, separando la preparación, publicación documental, autorización de entrega y entrega física efectivamente realizada.',
        responsible: 'Vendedor coordinador de la entrega',
        requirements: ['Venta propia y comprador confirmados; acceso autorizado a Documentación y entrega y permiso para guardar las acciones asignadas.', 'Antes de entregar, obtener las confirmaciones del responsable documental, Finanzas y del autorizador de entrega definido por el propietario. Sin una confirmación necesaria, mantener la entrega pendiente.', 'El responsable debe indicar qué elementos de los checklists corresponden a la operación, quién los comprueba y qué evidencia permite marcarlos cumplidos; no inventar condiciones ni aprobarlos por presión de fecha.'],
        documents: ['Venta, comprador y unidad; checklist documental y de entrega, observaciones, documentos preparados/publicados y referencias de validaciones de Gestoría y Finanzas.', 'Autorización expresa de entrega, condiciones pendientes si existen y registro de fecha real y resultado de la entrega efectuada.'],
        steps: [
            'Abrir la venta desde Mis ventas y su pestaña Documentación y entrega. Cotejar comprador, vehículo, condiciones y las notas actuales antes de coordinar una fecha.',
            'Revisar Checklist Documental con Gestoría: datos del comprador, boleto/formulario interno, informe y documentación revisados y demás puntos mostrados. Esos rótulos son controles internos, no una definición de requisitos legales; pedir validación del área para cada punto aplicable.',
            'En Checklist de Entrega comprobar preparación estética, revisión visual, llaves/manuales, accesorios/pertenencias, información al cliente y demás elementos aplicables. Marcar sólo lo realmente comprobado y pulsar Guardar en cada checklist; volver a consultar para verificar.',
            'No marcar fotos de entrega, obsequio u otros hechos todavía no ocurridos para completar el porcentaje. Registrar el elemento no aplicable o pendiente en Notas Comerciales y obtener decisión del responsable en vez de darlo por cumplido.',
            'Confirmar con Gestoría el estado documental y qué archivos del vehículo vendido están publicados en Documentación para el comprador. Carga En preparación, publicación al portal y originales recibidos son hechos distintos.',
            'Solicitar a Finanzas la confirmación del estado de cobros y obligaciones exigible para esa entrega, con referencia a la operación y movimientos. Una captura, comprobante aportado o seña anotada no sustituye esa confirmación.',
            'Obtener del autorizador designado una decisión expresa de entrega con su alcance. Registrar en Notas Comerciales la fecha, responsable, referencias de las confirmaciones y los pendientes; guardar y comprobar.',
            'Sólo después de cumplir las condiciones requeridas, acordar la coordinación con el comprador y guardar una tarea propia en Agenda; si cambia una condición relevante, volver a solicitar la confirmación correspondiente.',
            'Después de la entrega física, el usuario habilitado debe abrir Operación → Logística y Entrega y usar Entregar Vehículo cuando esté disponible, revisando y confirmando la acción. Recargar y comprobar el estado y Fecha Real; el CRM registra esa fecha al guardar la entrega, no al preparar los checklists.',
            'Si falta la acción, el vendedor carece de permiso o Fecha Real no coincide con el hecho ocurrido, derivar al usuario habilitado con la evidencia; Fecha Real es de consulta en este panel. Completar y guardar los elementos efectivamente realizados y actualizar Agenda y posventa conservando los pendientes.'
        ],
        checklist: ['Comprador y unidad correctos; checklists guardados con hechos reales y pendientes explícitos.', 'Confirmaciones documental, financiera y del autorizador identificadas antes de entregar.', 'Documentación pública al comprador comprobada; preparación y entrega física separadas.', 'Fecha real y resultado guardados después de la entrega por el usuario habilitado; seguimiento actualizado.'],
        errors: ['Liberar una entrega por una captura de pago, una seña anotada, un trámite finalizado o un porcentaje de checklist.', 'Marcar hechos futuros como realizados, confundir archivo cargado con publicado o registrar una fecha estimada como entrega real.'],
        exceptions: ['Si falta una confirmación, hay discrepancia de comprador/unidad o una condición cambió, mantener pendiente y pedir resolución; no forzar estados para cumplir una fecha.', 'Si hay una excepción autorizada, conservar quién decidió, condiciones y alcance; no presumir que habilita acciones financieras o documentales fuera del permiso.'],
        limits: ['La coordinación comercial no acredita fondos, aprueba cuestiones profesionales ni sustituye la autorización de entrega.', 'No declarar entregado sin hecho físico y evidencia confirmados ni modificar Caja, documentación u operaciones ajenas para completar la preparación.'],
        askOwner: ['Solicitar la designación del autorizador y resolver condiciones incompatibles entre Comercial, Gestoría, Finanzas y entrega antes de ejecutar.', 'Antes de aprobar esta ficha, el propietario y las áreas intervinientes deben validar criterios de entrega, responsables, evidencias y tratamiento de excepciones; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar a cada área su pendiente con la referencia de venta y acción requerida; elevar al propietario los conflictos y registrar resolución y comprobación del resultado.']
    },
    {
        objective: 'Registrar el resultado posventa de una operación entregada y conservar un seguimiento con fecha y responsable en Agenda, sin depender de campos de Postventa que no guardan esa asignación.',
        responsible: 'Vendedor asignado al seguimiento posventa',
        requirements: ['Operación entregada identificada y permiso para consultar o actualizar su posventa dentro del alcance propio.', 'Contacto y canal confirmados; pauta de seguimiento y responsable definidos por el área. No asumir plazos, coberturas ni compromisos de reparación no autorizados.'],
        documents: ['Referencia de operación y entrega, fecha/canal de contacto, consulta o incidencia, respuesta confirmada, evidencia pertinente y tarea de seguimiento guardada.'],
        steps: [
            'Abrir la operación entregada en Postventa o en su sección de posventa accesible desde la venta propia; cotejar cliente y unidad y revisar compromisos y notas previas.',
            'Contactar por el canal autorizado y registrar la respuesta real en Notas y Comentarios del Cliente o la nota de posventa correspondiente. Conservar antecedentes y comprobar el texto después de guardar.',
            'Actualizar el estado de posventa según el hecho respaldado: pendiente, contactado, conforme, incidencia o cerrado. Marcar elementos del checklist sólo cuando se realizaron; no aceptar una cobertura por seleccionar un estado.',
            'Para un próximo contacto o gestión, crear o editar una tarea en Agenda con título claro, referencia de venta, fecha/hora acordadas y descripción de la acción. Guardar y volver a abrir para comprobar persistencia.',
            'El vendedor debe conservar la asignación que su perfil permita; si se requiere otro responsable, solicitar al usuario habilitado que lo asigne y verificar la tarea resultante.',
            'No utilizar como único respaldo los selectores Responsable o Próximo contacto de Postventa: esa actualización no se conserva por el guardado actual de ventas. Mantener fecha y responsable verificables en la tarea de Agenda.',
            'Si hay una incidencia, registrar hechos y evidencia pertinente y derivar al responsable autorizado. No prometer reparación, garantía, compensación o plazo que no hayan sido confirmados.',
            'Después de la gestión, añadir el resultado en posventa y completar o actualizar la tarea de Agenda; conservar los compromisos aún pendientes y verificar los registros al recargar.'
        ],
        checklist: ['Operación entregada y contacto comprobados; nota y estado de posventa persistidos.', 'Fecha, responsable y acción guardados y reabiertos en Agenda.', 'Incidencia y resolución autorizadas referenciadas; compromisos pendientes conservados.'],
        errors: ['Confiar sólo en Responsable/Próximo contacto de Postventa, cerrar una incidencia sin respuesta o prometer una cobertura no autorizada.'],
        exceptions: ['Si no se puede contactar al comprador, registrar el intento y acordar el siguiente paso según la pauta del área, sin inventar conformidad.', 'Si el vendedor carece de permiso para la acción o la asignación, derivar y comprobar que el usuario habilitado la haya guardado.'],
        limits: ['El registro de posventa y sus tareas no autorizan gastos, garantías, devoluciones ni cambios financieros.', 'No borrar incidencias o compromisos para cerrar el seguimiento; los datos de la tarea deben respetar la confidencialidad de la operación.'],
        askOwner: ['Solicitar decisión sobre compensaciones, reparaciones, coberturas y conflictos entre la solicitud del comprador y la pauta de la empresa.', 'Antes de aprobar esta ficha, el propietario y el responsable de posventa deben validar pauta, responsables, canales y evidencias; mantenerla como borrador hasta esa revisión.'],
        referral: ['Derivar al responsable de posventa con venta, hecho observado, evidencia, compromiso pendiente y decisión requerida; registrar la resolución y su siguiente acción en Agenda.']
    }
];
