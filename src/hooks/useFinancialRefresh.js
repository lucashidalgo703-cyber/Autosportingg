import { useEffect, useState } from 'react';

const signal = 'autosporting:financial-revision';

// Notify other CRM tabs without putting financial information into storage.
export function announceFinancialChange() {
    try { localStorage.setItem(signal, String(Date.now())); } catch { /* periodic refresh remains available */ }
}

export function useFinancialRefresh(enabled = true) {
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!enabled) return;
        const refresh = () => { if (!document.hidden) setRevision(n => n + 1); };
        const changed = event => { if (event.key === signal) refresh(); };
        const timer = window.setInterval(refresh, 60000);
        window.addEventListener('storage', changed);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('storage', changed);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [enabled]);
    return revision;
}
