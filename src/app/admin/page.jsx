"use client";
import { useMemo, useState } from 'react';

import { showDashboardMetrics } from '../../utils/dashboardNavigation';
import { useAdminDashboard } from '../../hooks/useAdminDashboard';
import { calculateDashboardMetrics } from '../../components/crm/dashboard/dashboardMetrics';
import { BarChart3, ArrowUp, AlertCircle, Target, EyeOff, Eye } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../../utils/adminPermissions';

import GeneralDashboardSote from '../../components/crm/dashboard/GeneralDashboardSote';
import CockpitCeoSote from '../../components/crm/dashboard/CockpitCeoSote';
import DashboardPendingPanel from '../../components/crm/dashboard/DashboardPendingPanel';
import DeliveryAlertsPanel from '../../components/crm/dashboard/DeliveryAlertsPanel';
import PhysicalCashEstimatePanel from '../../components/crm/dashboard/PhysicalCashEstimatePanel';
import LoadingSkeleton from '../../components/crm/ui/LoadingSkeleton';

export default function AdminDashboardPage() {
    const { data, loading, error } = useAdminDashboard();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('cockpit');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [hideAmounts, setHideAmounts] = useState(false);

    const displayName = user?.name || user?.username || (user?.email ? user.email.split('@')[0] : 'Equipo');
    const dashboardDate = new Date()
        .toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
        .split(' ')
        .map((word) => word ? word.charAt(0).toUpperCase() + word.slice(1) : word)
        .join(' ');

    // Fetches removed since useAdminDashboard handles it

    const metrics = useMemo(() => {
        if (!data || !data.cars || data.cars.length === 0) return null;
        return calculateDashboardMetrics(data.cars, data.sales || [], selectedDate, data.transactions || [], data.installments || [], user, data.dolarBlue, data.dolarBlueHistory, data.cockpitTargetUSD);
    }, [data, selectedDate, user]);

    const handlePrevMonth = () => {
        const prev = new Date(selectedDate);
        prev.setMonth(prev.getMonth() - 1);
        setSelectedDate(prev);
    };

    const handleNextMonth = () => {
        const next = new Date(selectedDate);
        next.setMonth(next.getMonth() + 1);
        setSelectedDate(next);
    };

    return (
        <div className="mx-auto flex w-full max-w-7xl flex-col p-4 pb-12 md:p-6">
            {/* Page Header */}
            <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="m-0 mb-1 text-xl font-bold text-crm-fg sm:text-2xl">Hola, {displayName}</h1>
                    <p className="text-sm text-crm-fg-muted m-0">Bienvenido, {displayName} · {dashboardDate}</p>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={() => setHideAmounts(!hideAmounts)}
                        className={`appearance-none h-8 px-3 flex items-center gap-1.5 text-xs font-medium rounded-lg transition-colors border ${hideAmounts ? 'bg-crm-red/10 text-crm-red border-crm-red/20 hover:bg-crm-red/20' : 'bg-crm-surface text-crm-fg border-crm-border hover:bg-crm-surface-raised'}`}
                    >
                        {hideAmounts ? (
                            <><Eye size={14} /> Mostrar montos</>
                        ) : (
                            <><EyeOff size={14} /> Ocultar montos</>
                        )}
                    </button>
                </div>
            </div>

            <div id="dashboard-vistas" role="group" aria-label="Vistas del dashboard"
                className="mb-4 grid grid-cols-2 scroll-mt-[calc(4.5rem+var(--safe-top,0px))] border-b border-crm-border sm:flex">
                {[
                    { key: 'cockpit', label: 'Cockpit CEO', Icon: Target },
                    { key: 'general', label: 'Dashboard general', Icon: BarChart3 },
                ].map(({ key, label, Icon }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={activeTab === key}
                        aria-controls="dashboard-metricas"
                        onClick={() => {
                            setActiveTab(key);
                            showDashboardMetrics();
                        }}
                        className={`-mb-px flex min-h-11 min-w-0 appearance-none items-center justify-center gap-2 rounded-none border-0 border-b-2 bg-transparent px-1 py-2.5 text-sm font-semibold transition sm:px-5 ${activeTab === key ? 'border-crm-red text-crm-red' : 'border-transparent text-crm-fg-muted hover:text-crm-fg'}`}
                    >
                        <Icon size={14} className="hidden sm:block" aria-hidden="true" />
                        {label}
                    </button>
                ))}
            </div>

            <div className="mb-4 space-y-3">
                <DeliveryAlertsPanel />
                <DashboardPendingPanel user={user} hideAmounts={hideAmounts} stockCars={data?.cars} />
                <PhysicalCashEstimatePanel user={user} hideAmounts={hideAmounts} />
            </div>

            <section id="dashboard-metricas" tabIndex={-1} aria-labelledby="dashboard-vista-actual"
                className="min-w-0 scroll-mt-[calc(4.5rem+var(--safe-top,0px))] outline-none">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
                    <h2 id="dashboard-vista-actual" className="m-0 text-base font-bold text-crm-fg">
                        {activeTab === 'cockpit' ? 'Cockpit CEO' : 'Dashboard general'}
                    </h2>
                    <a href="#dashboard-vistas" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-crm-fg-muted hover:text-crm-fg">
                        <ArrowUp size={15} aria-hidden="true" /> Cambiar vista
                    </a>
                </div>
                {loading ? (
                    <div className="space-y-4">
                        <LoadingSkeleton className="h-[212px] w-full" />
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            <LoadingSkeleton className="h-48" />
                            <LoadingSkeleton className="h-48" />
                            <LoadingSkeleton className="h-48" />
                            <LoadingSkeleton className="h-48" />
                            <LoadingSkeleton className="h-48" />
                            <LoadingSkeleton className="h-48" />
                        </div>
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center h-64 border border-red-500/20 bg-red-500/10 rounded-xl">
                        <AlertCircle size={32} className="text-red-500 mb-4" />
                        <p className="text-red-400 font-medium">Error al cargar datos del dashboard</p>
                        <p className="text-red-400/70 text-sm">{error}</p>
                    </div>
                ) : metrics ? (
                    activeTab === 'cockpit' ? (
                            <CockpitCeoSote
                                metrics={metrics}
                                canSeeFinancials={hasPermission(user, PERMISSIONS.FINANZAS_READ) && !hideAmounts}
                                user={user}
                                selectedDate={selectedDate}
                                onPrevMonth={handlePrevMonth}
                                onNextMonth={handleNextMonth}
                                hideAmounts={hideAmounts}
                            />
                        ) : (
                            <GeneralDashboardSote
                                metrics={metrics}
                                sales={data?.sales || []}
                                canSeeFinancials={hasPermission(user, PERMISSIONS.FINANZAS_READ) && !hideAmounts}
                                user={user}
                                hideAmounts={hideAmounts}
                                selectedDate={selectedDate}
                            />
                        )
                ) : (
                    <div className="flex flex-col items-center justify-center h-64 border border-crm-border bg-crm-surface rounded-xl text-center">
                        <p className="text-white font-medium mb-2">No hay vehículos registrados</p>
                        <p className="text-crm-fg-muted text-sm">Carga vehículos en el inventario para ver las métricas.</p>
                    </div>
                )}
            </section>
        </div>
    );
}
