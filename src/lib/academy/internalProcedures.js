export const procedureCatalog = {
    sales: ['Atención de una consulta', 'Registro de un cliente', 'Diagnóstico de necesidades', 'Presentación de un vehículo',
        'Preparación de una propuesta comercial', 'Seguimiento de presupuestos', 'Registro de una permuta', 'Solicitud de autorización comercial',
        'Registro de una reserva', 'Seguimiento de una negociación', 'Registro de una venta perdida', 'Auditoría de publicaciones',
        'Coordinación de una prueba de manejo', 'Preparación comercial de una entrega', 'Seguimiento posventa'],
    registry: ['Recepción de documentación', 'Apertura de expediente', 'Verificación de documentación pendiente', 'Seguimiento de trámites',
        'Registro de observaciones', 'Coordinación con el cliente', 'Preparación de documentación para entrega', 'Confirmación administrativa de cierre',
        'Derivación de situaciones excepcionales'],
    admin: ['Registro de comprobantes', 'Control de pagos', 'Registro de cobranzas', 'Control de cuotas', 'Registro de gastos',
        'Control de gastos fijos', 'Conciliación de documentación', 'Seguimiento de obligaciones', 'Derivación de inconsistencias',
        'Coordinación con el contador'],
    content: ['Recepción de una nueva unidad', 'Preparación de fotografías', 'Verificación de información comercial', 'Creación de publicaciones',
        'Actualización de precios autorizados', 'Corrección de publicaciones', 'Gestión de contenido de vehículos reservados o vendidos',
        'Coordinación con vendedores', 'Registro de campañas y publicaciones']
};
export const procedureRoles = { sales: ['ventas'], registry: ['gestoria_contabilidad'],
    admin: ['administrativo', 'gestoria_contabilidad'], content: ['contenido'] };
export const categories = { sales: 'Ventas', registry: 'Gestoría', admin: 'Administración y Facturación', content: 'Contenido y Publicaciones' };
export const procedureSections = {
    requirements: 'Requisitos previos', documents: 'Documentación necesaria', steps: 'Pasos', checklist: 'Checklist',
    errors: 'Errores frecuentes', exceptions: 'Situaciones excepcionales', limits: 'Límites de autorización',
    askOwner: 'Cuándo consultar al propietario', referral: 'Cuándo derivar'
};
export const contexts = { stock: ['sales-12', 'content-6'], clientes: ['sales-1', 'sales-2'],
    ventas: ['sales-9', 'sales-7'], gestoria: ['registry-2'], finanzas: ['admin-1', 'admin-5'], facturacion: ['admin-1'] };
// New procedures have no catalog ID. Keep them discoverable in the operational
// modules of their group, after checking the reader's role on the server.
export const contextGroups = { stock: ['sales', 'content'], clientes: ['sales'], ventas: ['sales'],
    gestoria: ['registry'], finanzas: ['admin'], facturacion: ['admin'] };
export const contentPermission = 'publication.content.correct';
export const procedureKey = (group, index) => group + '-' + (index + 1);

export function procedureRolesFor(user) {
    return [user?.role, ...(user?.permissions?.includes(contentPermission) ? ['contenido'] : [])].filter(Boolean);
}

const words = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().match(/[a-z0-9]+/g) || [];
const stop = new Set(['como', 'que', 'de', 'del', 'el', 'la', 'las', 'los', 'un', 'una', 'para', 'cuando', 'donde', 'tengo', 'hago', 'me']);
const related = { sena: ['reserva', 'reservas', 'comprobante'], registro: ['registro', 'registrar'], registrar: ['registro', 'registrar'],
    incorrecto: ['error', 'inconsistencia', 'correccion'], solicito: ['solicitar', 'solicitud'], falta: ['pendiente', 'faltante'] };

export function rankProcedures(rows, query) {
    const terms = [...new Set(words(query).filter(word => word.length > 2 && !stop.has(word)))];
    if (!terms.length) return query?.trim() ? [] : rows;
    return rows.map(row => {
        const title = new Set(words(row.content.title));
        const body = new Set(words([row.content.objective, ...Object.keys(procedureSections)
            .flatMap(key => row.content[key] || [])].join(' ')));
        const score = terms.reduce((count, term) => {
            const options = [term, ...(related[term] || [])];
            return count + (options.some(token => title.has(token)) ? 4 : options.some(token => body.has(token)) ? 1 : 0);
        }, 0);
        return { row, score };
    }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.row.content.title.localeCompare(b.row.content.title, 'es'))
        .map(({ row }) => row);
}
