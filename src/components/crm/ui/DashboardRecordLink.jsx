'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

function LinkedRecord({ parameter, children }) {
    const search = useSearchParams();
    const router = useRouter();
    const id = search.get(parameter);
    if (id === null) return null;

    function close() {
        const url = new URL(window.location.href);
        url.searchParams.delete(parameter);
        router.replace(url.pathname + url.search + url.hash, { scroll: false });
    }

    if (!/^[a-f\d]{24}$/i.test(id)) {
        return (
            <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-crm-border bg-crm-surface p-3 text-sm">
                El enlace al registro es inválido.
                <button type="button" onClick={close} className="font-semibold text-crm-fg">Cerrar</button>
            </div>
        );
    }

    return children(id, close);
}

export default function DashboardRecordLink(props) {
    return <Suspense fallback={null}><LinkedRecord {...props} /></Suspense>;
}
