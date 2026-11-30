'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { categories, procedureRoles, procedureSections } from '../../../lib/academy/internalProcedures';

const endpoint = '/api/admin/academy/procedures';
const card = 'rounded-xl border border-crm-border bg-crm-surface p-4 space-y-3';
const input = 'min-w-0 w-full rounded-lg border border-crm-border bg-crm-bg p-2 text-sm text-crm-fg';
const button = 'rounded-lg border border-crm-border bg-crm-surface-raised px-3 py-2 text-sm font-semibold text-crm-fg hover:bg-crm-bg disabled:opacity-50 aria-pressed:border-sky-400/60';
const states = { draft: 'Borrador', pending: 'Pendiente de revisión', approved: 'Aprobado', current: 'Vigente', archived: 'Archivado' };
const roleNames = { ventas: 'Vendedores', gestoria_contabilidad: 'Gestoría y contabilidad', administrativo: 'Administración', contenido: 'Contenido' };
const date = value => value ? new Date(value).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : '—';
const lines = value => value.split('\n').map(line => line.trim()).filter(Boolean);

async function request(token, path, body) {
    const response = await fetch(endpoint + path, { cache: 'no-store', method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message || 'No se pudo completar la consulta.');
    return result;
}

function ProcedureBody({ content }) {
    return <div className="space-y-3 text-sm">
        <p>{content.objective}</p>
        <p className="text-crm-fg-muted">Responsable · {content.responsible}</p>
        {Object.entries(procedureSections).filter(([key]) => content[key]?.length).map(([key, label]) => {
            const List = key === 'steps' ? 'ol' : 'ul';
            return <div key={key}><h3 className="font-semibold">{label}</h3><List className={'mt-1 space-y-1 pl-5 ' + (key === 'steps' ? 'list-decimal' : 'list-disc')}>
                {content[key].map((item, i) => <li key={i}>{item}</li>)}
            </List></div>;
        })}
    </div>;
}

function EmployeeActions({ row, send, busy }) {
    const [answer, setAnswer] = useState('');
    const [difficulty, setDifficulty] = useState('');
    const reading = row.reading;
    const submit = (action, props = {}) => send('/' + row.id + '/reading', { version: row.number, action, ...props });
    const quiz = row.content.quiz;
    return <div className="space-y-2 border-t border-crm-border pt-3">
        {!reading?.readAt && <button type="button" className={button} disabled={busy} onClick={() => submit('read')}>Confirmar lectura</button>}
        {reading?.readAt && <>
            <p className="text-sm text-crm-fg-muted">Lectura registrada el {date(reading.readAt)}{reading.understoodAt ? ' · Comprensión confirmada' : ''}</p>
            {quiz && !reading.evaluatedAt && <form onSubmit={event => { event.preventDefault(); submit('evaluate', { answer: Number(answer) }); }} className="space-y-2">
                <label className="block text-sm">{quiz.question}<select required value={answer} onChange={event => setAnswer(event.target.value)} className={input}>
                    <option value="">Elegir respuesta</option>{quiz.options.map((item, index) => <option key={index} value={index}>{item}</option>)}
                </select></label>
                <button className={button} disabled={busy || answer === ''}>Responder evaluación</button>
            </form>}
            {quiz && reading.evaluatedAt && <p className="text-sm text-emerald-300">Evaluación aprobada</p>}
            {!reading.understoodAt && (!quiz || reading.evaluatedAt) &&
                <button type="button" disabled={busy} className={button} onClick={() => submit('understood')}>Confirmar comprensión</button>}
            <details>
                <summary className="cursor-pointer text-sm">Registrar una dificultad</summary>
                <form className="mt-2 space-y-2" onSubmit={event => { event.preventDefault(); submit('difficulty', { text: difficulty }); setDifficulty(''); }}>
                    <label className="block text-sm">¿Qué paso requiere aclaración?<textarea required maxLength={650} value={difficulty} onChange={event => setDifficulty(event.target.value)} className={input}
                        placeholder="Describí el paso sin datos de clientes." /></label>
                    <button className={button} disabled={busy || !difficulty.trim()}>Guardar dificultad</button>
                </form>
            </details>
        </>}
    </div>;
}

function Editor({ doc, version, send, busy, createRequest = null }) {
    const content = version.content;
    const [draft, setDraft] = useState(() => ({
        ...content, ...Object.fromEntries(Object.keys(procedureSections).map(key => [key, (content[key] || []).join('\n')]))
    }));
    const [note, setNote] = useState('');
    const [quizEnabled, setQuizEnabled] = useState(Boolean(content.quiz));
    const [question, setQuestion] = useState(content.quiz?.question || '');
    const [answers, setAnswers] = useState(content.quiz?.options?.join('\n') || '');
    const [correct, setCorrect] = useState((content.quiz?.correct ?? 0) + 1);
    const change = (key, value) => setDraft(previous => ({ ...previous, [key]: value }));
    return <form onSubmit={event => {
        event.preventDefault();
        const payload = { title: draft.title, responsible: draft.responsible, objective: draft.objective, roles: draft.roles,
            ...Object.fromEntries(Object.keys(procedureSections).map(key => [key, lines(draft[key])])) };
        if (quizEnabled) payload.quiz = { question, options: lines(answers), correct: Number(correct) - 1 };
        if (createRequest) send('', { ...createRequest, note, content: payload });
        else send('/' + doc.id + '/workflow', { action: 'edit', revision: doc.revision, note, content: payload });
    }} className="space-y-3">
        <div className="grid gap-2 lg:grid-cols-2">
            {Object.entries({ title: 'Nombre', responsible: 'Responsable', objective: 'Objetivo' }).map(([key, label]) => <label key={key} className="text-sm">
                {label}<input required value={draft[key] || ''} onChange={event => change(key, event.target.value)} className={input} />
            </label>)}
        </div>
        <fieldset className="space-x-3 text-sm"><legend>Roles autorizados</legend>
            {procedureRoles[doc.group].map(role => <label key={role}><input type="checkbox" checked={draft.roles.includes(role)}
                onChange={event => change('roles', event.target.checked ? [...draft.roles, role] : draft.roles.filter(value => value !== role))} /> {roleNames[role]}</label>)}
        </fieldset>
        <p className="text-xs text-crm-fg-muted">Escribí un elemento por línea. Indicá «No aplica» donde corresponda.</p>
        <div className="grid gap-2 lg:grid-cols-2">
            {Object.entries(procedureSections).map(([key, label]) => <label key={key} className="text-sm">
                {label}<textarea required rows={key === 'steps' ? 4 : 2} value={draft[key]} onChange={event => change(key, event.target.value)} className={input} />
            </label>)}
        </div>
        <label className="text-sm"><input type="checkbox" checked={quizEnabled} onChange={event => setQuizEnabled(event.target.checked)} /> Incluir evaluación breve</label>
        {quizEnabled && <div className="grid gap-2 md:grid-cols-3">
            <label className="text-sm">Pregunta<input required value={question} onChange={event => setQuestion(event.target.value)} className={input} /></label>
            <label className="text-sm">Opciones, una por línea<textarea required value={answers} onChange={event => setAnswers(event.target.value)} className={input} /></label>
            <label className="text-sm">Número de respuesta correcta<input required type="number" min="1" max="5" value={correct} onChange={event => setCorrect(event.target.value)} className={input} /></label>
        </div>}
        <label className="block text-sm">{createRequest ? 'Motivo del alta' : 'Motivo de edición'}<input required maxLength={800} value={note} onChange={event => setNote(event.target.value)} className={input} /></label>
        <button className={button} disabled={busy}>{createRequest ? 'Crear borrador' : 'Guardar borrador'}</button>
    </form>;
}

function CreateProcedure({ send, busy }) {
    const [group, setGroup] = useState('sales');
    const [requestId, setRequestId] = useState(() => crypto.randomUUID());
    const blank = { title: '', objective: '', responsible: '', roles: [...procedureRoles[group]],
        ...Object.fromEntries(Object.keys(procedureSections).map(key => [key, []])) };
    const create = async (path, payload) => {
        const result = await send(path, payload);
        if (result) setRequestId(crypto.randomUUID());
        return result;
    };
    return <details className={card}>
        <summary className="cursor-pointer font-semibold">Crear un procedimiento nuevo</summary>
        <p className="text-sm text-crm-fg-muted">Se guarda como borrador y sigue el mismo circuito de revisión y aprobación.</p>
        <label className="block text-sm">Categoría del nuevo procedimiento<select className={input} value={group} disabled={busy} onChange={event => {
            setGroup(event.target.value); setRequestId(crypto.randomUUID());
        }}>{Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <Editor key={group + ':' + requestId} doc={{ group }} version={{ content: blank }} send={create} busy={busy} createRequest={{ group, requestId }} />
    </details>;
}

function Workflow({ doc, owner, send, busy }) {
    const latest = doc.versions.at(-1);
    const current = doc.versions.find(version => version.state === 'current');
    const [note, setNote] = useState('');
    const [assign, setAssign] = useState(true);
    const actions = owner ? ({
        draft: [['submit', 'Enviar a revisión']],
        pending: [['approve', 'Aprobar'], ['return', 'Devolver a borrador']],
        approved: [['publish', 'Poner en vigencia'], ['return', 'Devolver a borrador']],
        current: [['revise', 'Crear nueva versión'], ['archive', 'Archivar versión vigente']],
        archived: [['revise', 'Crear nueva versión']]
    }[latest.state] || []) : latest.state === 'pending' ? [['validate', 'Validar contenido técnico']] : [];
    return <section className={card}>
        <h2 className="text-base font-semibold">{latest.content.title}</h2>
        <p className="text-sm text-crm-fg-muted">{categories[doc.group]} · Versión {latest.number} · {states[latest.state]}{latest.validatedAt && ' · Validación técnica registrada'}</p>
        {owner && latest.state === 'draft' ? <details><summary className="cursor-pointer text-sm">Editar borrador</summary>
            <div className="mt-2"><Editor doc={doc} version={latest} send={send} busy={busy} /></div>
        </details> : <details><summary className="cursor-pointer text-sm">Ver contenido</summary><div className="mt-2"><ProcedureBody content={latest.content} /></div></details>}
        <label className="block text-sm">Motivo de la transición<input value={note} onChange={event => setNote(event.target.value)} maxLength={800} className={input} /></label>
        {latest.state === 'approved' && <label className="block text-sm"><input type="checkbox" checked={assign} onChange={event => setAssign(event.target.checked)} /> Asignar lectura al personal activo de los roles seleccionados</label>}
        <div className="flex flex-wrap gap-2">{actions.map(([action, label]) => <button type="button" key={action} className={button} disabled={busy || !note.trim()}
            onClick={() => send('/' + doc.id + '/workflow', { action, revision: doc.revision, note, assign })}>{label}</button>)}
            {owner && current && <button type="button" className={button} disabled={busy || !note.trim()}
                onClick={() => send('/' + doc.id + '/workflow', { action: 'assign', revision: doc.revision, version: current.number, note })}>
                Asignar lectura a personal nuevo · V{current.number}
            </button>}
        </div>
        {owner && current && <p className="text-xs text-crm-fg-muted">Incorpora al personal activo autorizado que todavía no tiene asignada esta versión. Conserva las lecturas anteriores.</p>}
        {owner && <details>
            <summary className="cursor-pointer text-sm">Historial de versiones</summary>
            <ul className="mt-2 space-y-2 text-sm">{[...doc.versions].reverse().map(version => <li key={version.number}>
                <details open={version.number === latest.number}>
                    <summary className="cursor-pointer">Versión {version.number} · {states[version.state]} · {date(version.changedAt)}</summary>
                    {version.history?.map((entry, index) => <p key={index} className="text-crm-fg-muted">{date(entry.date)} · {entry.action} · {entry.note}</p>)}
                    {version.number !== latest.number && <ProcedureBody content={version.content} />}
                </details>
            </li>)}</ul>
        </details>}
    </section>;
}

export default function InternalProcedures({ context = '', initialQuery = '', practice = false }) {
    const { token, user } = useAuth();
    const [data, setData] = useState(null);
    const [view, setView] = useState('read');
    const [query, setQuery] = useState(initialQuery);
    const [searched, setSearched] = useState(initialQuery);
    const [category, setCategory] = useState('');
    const [managedId, setManagedId] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const managerial = user?.role === 'owner' || user?.role === 'gestoria_contabilidad';
    const load = useCallback(async () => {
        const params = new URLSearchParams({ view, context: view === 'read' ? context : '', q: searched });
        setData(await request(token, '?' + params));
    }, [token, view, context, searched]);
    useEffect(() => { if (token) load().catch(error => setError(error.message)); }, [token, load]);
    const send = async (path, payload) => {
        setBusy(true); setError(''); setMessage('');
        try {
            const result = await request(token, path, payload);
            await load();
            if (path === '' && result.id) setManagedId(result.id);
            setMessage(path === '/refresh-originals'
                ? `${result.refreshed} borradores actualizados; ${result.alreadyCorrected} ya corregidos; ${result.skipped.length} conservados para revisión individual. No se aprobaron ni publicaron procedimientos.`
                : result.passed === false ? 'La respuesta no coincide. Revisá el procedimiento y volvé a intentar.'
                : result.passed === true ? 'Evaluación aprobada.' : 'Registro guardado.');
            return result;
        } catch (error) { setError(error.message); }
        finally { setBusy(false); }
    };
    const managed = data?.managed || [];
    const doc = managed.find(item => item.id === managedId) || managed[0];
    const rows = data?.rows.filter(row => (!category || row.group === category) && (!practice || row.content.quiz)) || [];
    return <section className="space-y-4 text-crm-fg">
        <header>
            <h1 className="text-xl font-bold">Procedimientos Internos</h1>
            <p className="text-sm text-crm-fg-muted">{practice ? 'Lecciones vigentes con evaluación para tu rol.' : context ? 'Procedimientos vigentes relacionados con este módulo.' : 'Consultá los pasos vigentes para tu rol.'}</p>
        </header>
        {managerial && !context && <nav aria-label="Procedimientos" className="flex gap-2">
            <button type="button" className={button} aria-pressed={view === 'read'} onClick={() => setView('read')}>Consultar</button>
            <button type="button" className={button} aria-pressed={view === 'manage'} onClick={() => setView('manage')}>{user.role === 'owner' ? 'Administrar' : 'Revisión técnica'}</button>
        </nav>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
        {!data && !error && <p role="status">Cargando procedimientos…</p>}
        {view === 'read' && <>
            <form className={card + ' grid gap-2 md:grid-cols-[1fr_240px_auto]'} onSubmit={event => { event.preventDefault(); setSearched(query); }}>
                <label className="text-sm">Buscar por pregunta o palabra clave<input maxLength={180} value={query} onChange={event => setQuery(event.target.value)}
                    placeholder="¿Cómo registro una seña?" className={input} /></label>
                <label className="text-sm">Categoría<select value={category} onChange={event => setCategory(event.target.value)} className={input}>
                    <option value="">Todas</option>{Object.entries(categories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select></label>
                <button className={button + ' self-end'} disabled={busy}>Buscar</button>
            </form>
            {data && !rows.length && <p className={card + ' text-sm'}>No hay un procedimiento vigente disponible para esta consulta. Consultá al responsable del área.</p>}
            {rows.map(row => <details key={row.id + ':' + row.number} className={card}>
                <summary className="cursor-pointer font-semibold">{row.content.title} <span className="text-xs text-crm-fg-muted">· Versión {row.number}</span></summary>
                <p className="text-xs text-crm-fg-muted">{categories[row.group]} · Aprobado el {date(row.approvedAt)}{row.assignedAt && ' · Lectura asignada el ' + date(row.assignedAt)}</p>
                <ProcedureBody content={row.content} />
                <EmployeeActions row={row} send={send} busy={busy} />
            </details>)}
        </>}
        {view === 'manage' && managerial && <>
            {data?.owner && <>
                <p className="text-sm text-crm-fg-muted">Los 43 borradores operativos requieren revisión del responsable y del propietario antes de ponerse en vigencia. La carga conserva las fichas existentes.</p>
                <div className="flex flex-wrap gap-2">
                    <button type="button" className={button} disabled={busy} onClick={() => send('/seed', {})}>Cargar plantillas como borradores</button>
                    <button type="button" className={button} disabled={busy} onClick={() => send('/seed', { fillEmpty: true })}>Completar plantillas vacías</button>
                    <button type="button" className={button} disabled={busy || !data.draftRefresh?.eligible}
                        onClick={() => send('/refresh-originals', {})}>Actualizar borradores originales</button>
                </div>
                {data.draftRefresh && <div className="space-y-2 text-sm text-crm-fg-muted">
                    <p>{data.draftRefresh.eligible} originales disponibles para actualizar · {data.draftRefresh.corrected} borradores con textos corregidos.</p>
                    <p>La actualización conserva las fichas editadas y deja los textos corregidos en Borrador, para revisión. No modifica aprobaciones ni versiones vigentes.</p>
                    {!!data.draftRefresh.skipped.length && <details><summary className="cursor-pointer">Fichas que requieren revisión individual · {data.draftRefresh.skipped.length}</summary>
                        <ul className="mt-2 space-y-1">{data.draftRefresh.skipped.map(item => <li key={item.id}>{item.title} · {item.reason}</li>)}</ul>
                    </details>}
                </div>}
                <CreateProcedure send={send} busy={busy} />
            </>}
            {data?.summary && <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
                {Object.entries({ active: 'Vigentes', pendingApproval: 'Pendientes de revisión', unread: 'Lecturas pendientes', understood: 'Comprensiones confirmadas',
                    evaluated: 'Evaluaciones aprobadas', difficulties: 'Dificultades registradas' }).map(([key, label]) =>
                    <div key={key} className={card}><dt className="text-sm text-crm-fg-muted">{label}</dt><dd className="font-bold">{data.summary[key]}</dd></div>)}
            </dl>}
            {!!data?.progress?.length && <details className={card}><summary className="cursor-pointer">Seguimiento por procedimiento</summary>
                <ul className="space-y-1 text-sm">{data.progress.map(item => <li key={item.id}>{item.title} · V{item.version} · Vigente desde {date(item.versionPublishedAt)} · {item.unread} lecturas pendientes · {item.difficultyCount} dificultades</li>)}</ul>
            </details>}
            {!!data?.pendingEmployees?.length && <details className={card}><summary className="cursor-pointer">Personal con lecturas pendientes</summary>
                <ul className="space-y-2 text-sm">{data.pendingEmployees.map(employee => <li key={employee.id}>
                    <strong>{employee.name}</strong><ul className="pl-4 text-crm-fg-muted">{employee.procedures.map(item =>
                        <li key={item.title + item.version}>{item.title} · V{item.version} · Asignado el {date(item.assignedAt)}</li>)}</ul>
                </li>)}</ul>
            </details>}
            {!!data?.difficulties?.length && <details className={card}><summary className="cursor-pointer">Detalle de dificultades registradas</summary>
                <ul className="space-y-3 text-sm">{data.difficulties.map((item, index) => <li key={item.procedureId + ':' + item.version + ':' + item.employeeId + ':' + index}>
                    <p className="font-semibold">{item.title} · V{item.version}{!item.current && ' · Archivada'}</p>
                    <p className="text-crm-fg-muted">{item.employeeName} · {date(item.recordedAt)}</p>
                    <p className="whitespace-pre-wrap">{item.text}</p>
                </li>)}</ul>
            </details>}
            {!!managed.length && <label className="block text-sm">Elegí un procedimiento<select className={input} value={doc?.id || ''} onChange={event => setManagedId(event.target.value)}>
                {managed.map(item => <option key={item.id} value={item.id}>{categories[item.group]} · {item.versions.at(-1).content.title}</option>)}
            </select></label>}
            {doc && <Workflow key={doc.id + ':' + doc.revision} doc={doc} owner={data.owner} send={send} busy={busy} />}
            {data && !managed.length && <p className="text-sm text-crm-fg-muted">No hay procedimientos para esta vista.</p>}
        </>}
    </section>;
}
