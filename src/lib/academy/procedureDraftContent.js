import { procedureCatalog, procedureRoles } from './internalProcedures.js';
import { salesProcedureDrafts } from './procedureDraftSales.js';
import { registryProcedureDrafts } from './procedureDraftRegistry.js';
import { adminProcedureDrafts } from './procedureDraftAdmin.js';
import { publishingProcedureDrafts } from './procedureDraftContentPublishing.js';

// Reviewed operational drafts. Loading these texts never approves, publishes,
// assigns reading, changes permissions or executes the operations they describe.
const drafts = { sales: salesProcedureDrafts, registry: registryProcedureDrafts,
    admin: adminProcedureDrafts, content: publishingProcedureDrafts };

export function initialProcedureContent(group, index) {
    const draft = drafts[group]?.[index];
    if (!draft || !procedureCatalog[group]?.[index]) throw new Error('Procedimiento fuera del catálogo.');
    return structuredClone({ title: procedureCatalog[group][index], roles: [...procedureRoles[group]], ...draft });
}
