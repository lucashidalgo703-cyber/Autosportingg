'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../../context/AuthContext';

export default function InfoAutoReleasePage() {
    const { user, token } = useAuth();
    const [manifest, setManifest] = useState('');
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function selectFile(event) {
        const file = event.target.files?.[0];
        setResult(null);
        setManifest('');
        setError('');
        if (!file) return;
        if (file.size > 128 * 1024) { setError('Seleccioná el archivo JSON del lote aprobado.'); return; }
        setBusy(true);
        try { setManifest(await file.text()); }
        catch { setError('No se pudo leer el archivo.'); }
        finally { setBusy(false); }
    }

    async function run(action) {
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/admin/infoauto/lote-diciembre', {
                method:'POST', cache:'no-store',
                headers:{'Content-Type':'application/json', Authorization:'Bearer '+token},
                body:JSON.stringify({manifest,action})
            });
            if (response.status === 401) throw Error('Tu sesión venció. Volvé a ingresar al CRM como titular.');
            const data = await response.json();
            if (!response.ok) throw Error(data.message || 'No se pudo comprobar el lote.');
            setResult(data);
        } catch (cause) {
            setResult(null);
            setError(cause.message);
        } finally { setBusy(false); }
    }

    const buttonStyle = 'rounded-lg border border-crm-border px-4 py-2 font-semibold disabled:opacity-50';
    return <main className="mx-auto max-w-3xl space-y-5 p-6 text-crm-fg">
        <Link href="/admin/stock" className="underline">Volver a Stock</Link>
        <h1 className="text-2xl font-bold">Cotizaciones InfoAuto · Diciembre de 2026</h1>
        {user?.role !== 'owner' ? <p>Ingresá con tu cuenta de titular para gestionar este lote.</p> : <>
            <p>Seleccioná el archivo aprobado de las 23 cotizaciones. El Clio queda pendiente de confirmar versión.</p>
            <label className="block">Archivo del lote
                <input className="mt-2 block w-full" type="file" accept=".json,application/json" onChange={selectFile} disabled={busy}/>
            </label>
            <div className="flex flex-wrap gap-3">
                <button type="button" className={buttonStyle} disabled={busy || !manifest} onClick={()=>run('check')}>Comprobar lote</button>
                {result?.pending > 0 && <button type="button" className={buttonStyle} disabled={busy} onClick={()=>run('apply')}>Registrar {result.pending} cotizaciones</button>}
            </div>
            {busy && <p role="status">Procesando el lote…</p>}
            {error && <p role="alert">{error}</p>}
            {result && <p role="status">Edición {result.edition} · {result.available} disponibles · {result.pending} por registrar · {result.saved} registradas en esta ejecución · {result.alreadyRegistered} ya registradas.</p>}
        </>}
    </main>;
}
