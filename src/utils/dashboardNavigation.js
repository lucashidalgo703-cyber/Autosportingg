// The operational panels stay above both views, even when the metrics are loading.
export function showDashboardMetrics() {
    const panel = document.getElementById('dashboard-metricas');
    if (!panel) return false;

    window.requestAnimationFrame(() => {
        if (!panel.isConnected) return;
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
    });
    return true;
}

// Let Next handle normal navigation, modified clicks and the desktop sidebar.
export function handleCurrentDashboardClick(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey || window.matchMedia('(min-width: 768px)').matches) return;
    if (showDashboardMetrics()) event.preventDefault();
}
