'use client';

import { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { canAccessDirectionCouncil } from '../../../utils/adminPermissions';
import CrmPageHeader from '../../../components/crm/ui/CrmPageHeader';

const endpoint = '/api/admin/autosporting-ai/direction-council';
const card = 'rounded-xl border border-crm-border bg-crm-surface p-4 md:p-5';
const maxLength = 1800;

function Findings({ title, items, empty }) {
    return <div>
        <h3 className="mb-2 font-semibold">{title}</h3>
        {items.length ? <ul className="list-disc space-y-1 pl-5 text-sm">
            {items.map((item, index) => <li key={index}>{item}</li>)}
        </ul> : <p className="text-sm text-crm-fg-muted">{empty}</p>}
    </div>;
}

export default function DirectionCouncilPage() {
    const { user, token, loading } = useAuth();
    const [decision, setDecision] = useState('');
    const [deliberation, setDeliberation] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        if (!token || !decision.trim() || busy) return;
        setBusy(true);
        setError('');
        setDeliberation(null);
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                cache: 'no-store',
                headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: JSON.stringify({ decision: decision.trim() })
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) {
                if (response.status === 401) window.dispatchEvent(new Event('autosporting-auth-expired'));
                throw new Error(result.message || 'No se pudo completar la deliberación.');
            }
            setDeliberation(result);
        } catch (error) {
            setError(error.message);
        } finally {
            setBusy(false);
        }
    }

    if (loading) return <p role="status">Cargando…</p>;
    if (!canAccessDirectionCouncil(user)) return <p role="alert">Acceso reservado a Dirección.</p>;

    return <div className="space-y-5 pb-8">
        <CrmPageHeader title="Consejo de Dirección IA" subtitle="Dirección Estratégica" />
        <form onSubmit={submit} className={card + ' space-y-3'}>
            <label htmlFor="council-decision" className="block text-sm font-semibold">Decisión a evaluar</label>
            <textarea id="council-decision" value={decision} onChange={event => setDecision(event.target.value)}
                maxLength={maxLength} rows={6} required disabled={busy} aria-describedby="council-context"
                className="block w-full rounded-lg border border-crm-border bg-crm-bg p-3 text-sm"
                placeholder="Describí la decisión, las alternativas y los datos disponibles." />
            <p id="council-context" className="text-xs text-crm-fg-muted">
                El Consejo analiza el contexto que cargues. Al iniciar, se envía el texto a OpenAI para las cuatro evaluaciones y la síntesis.
            </p>
            <button disabled={busy || !token || !decision.trim()} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                Iniciar deliberación
            </button>
            {busy && <p role="status" className="text-sm text-crm-fg-muted">Analizando la decisión y preparando la síntesis…</p>}
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        </form>
        {deliberation && <>
            <section aria-label="Síntesis del Consejo" className={card + ' space-y-4'}>
                <h2 className="text-lg font-semibold">Síntesis del Consejo</h2>
                <div className="rounded-lg border border-purple-500/30 p-3">
                    <h3 className="mb-1 font-semibold">Recomendación final</h3>
                    <p className="whitespace-pre-wrap text-sm">{deliberation.synthesis.recommendation}</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    <Findings title="Acuerdos" items={deliberation.synthesis.agreements} empty="No se identificaron acuerdos." />
                    <Findings title="Diferencias" items={deliberation.synthesis.differences} empty="No se identificaron diferencias." />
                </div>
                <Findings title="Condiciones y datos a verificar" items={deliberation.synthesis.conditions} empty="Sin condiciones adicionales." />
            </section>
            <section aria-label="Evaluaciones independientes" className="grid gap-4 md:grid-cols-2">
                {deliberation.reports.map(report => <article key={report.id} className={card + ' space-y-2 text-sm'}>
                    <h3 className="text-base font-semibold">{report.name}</h3>
                    <p className="whitespace-pre-wrap">{report.analysis}</p>
                    {report.duration && <p><strong>Comparación de plazos</strong> · {report.duration}</p>}
                    <p><strong>Postura</strong> · {report.recommendation}</p>
                    <p className="text-crm-fg-muted"><strong>Datos faltantes</strong> · {report.missing}</p>
                </article>)}
            </section>
        </>}
    </div>;
}
