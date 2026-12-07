"use client";

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Plus, Search, Filter, Clock, CheckCircle2, User, FileText, AlertCircle } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import PermissionGuard from '../../../components/crm/layout/PermissionGuard';
import { PERMISSIONS, hasPermission } from '../../../utils/adminPermissions';
import toast from 'react-hot-toast';
import { ARGENTINA_TIMEZONE } from '../../../utils/financePresentation';

const statusLabels = { abierto: 'Abierto', en_curso: 'En curso', cerrado: 'Cerrado' };
const argentinaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: ARGENTINA_TIMEZONE });
const deadlineDate = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', dateStyle: 'short' });

function isOverdue(complaint, today) {
    return complaint.status !== 'cerrado' && Boolean(complaint.sla) && complaint.sla.slice(0, 10) < today;
}

function ResolutionDeadline({ complaint, today }) {
    if (!complaint.sla) return <span>Sin fecha límite</span>;

    const date = complaint.sla.slice(0, 10);
    let status = '';
    if (complaint.status !== 'cerrado') {
        if (date === today) status = 'Vence hoy';
        if (isOverdue(complaint, today)) status = 'Vencido';
    }
    return (
        <span className={status ? 'font-bold text-orange-600' : undefined}>
            Fecha límite <time dateTime={date}>{deadlineDate.format(new Date(date))}</time>
            {status && <> · {status}</>}
        </span>
    );
}

const fieldClass = 'w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red';

function saleLabel(sale) {
    const client = sale.clientId;
    const car = sale.vehicleId;
    return [
        sale.operationNumber,
        client?.fullName || [client?.firstName, client?.lastName].filter(Boolean).join(' '),
        [car?.brand, car?.name || car?.model, car?.plateOrVin].filter(Boolean).join(' '),
        sale.saleDate && new Date(sale.saleDate).toLocaleDateString('es-AR')
    ].filter(Boolean).join(' · ') || sale._id;
}

function SalePicker({ token, sale, onChange }) {
    const [query, setQuery] = useState('');
    const [sales, setSales] = useState([]);
    const [status, setStatus] = useState('Cargando ventas…');

    useEffect(() => {
        const controller = new AbortController();
        const timeout = setTimeout(async () => {
            try {
                const response = await fetch(`/api/admin/reclamos/ventas?q=${encodeURIComponent(query)}`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                });
                if (!response.ok) throw new Error('No se pudieron cargar las ventas.');
                const results = await response.json();
                if (controller.signal.aborted) return;
                setSales(results);
                setStatus(results.length ? '' : 'No se encontraron ventas.');
            } catch (error) {
                if (!controller.signal.aborted) setStatus(error.message);
            }
        }, 250);
        return () => {
            clearTimeout(timeout);
            controller.abort();
        };
    }, [query, token]);

    return (
        <div className="col-span-2 space-y-2">
            <label className="block text-xs font-bold">
                Buscar venta
                <input type="search" className={fieldClass} placeholder="Cliente, patente o vehículo"
                    value={query} onChange={event => {
                        setQuery(event.target.value);
                        setSales([]);
                        setStatus('Cargando ventas…');
                    }} />
            </label>
            <label className="block text-xs font-bold">
                Venta vinculada
                <select className={fieldClass} value={sale?._id || ''} onChange={event =>
                    onChange(sales.find(option => option._id === event.target.value) || null)
                }>
                    <option value="">Sin venta vinculada</option>
                    {sale && !sales.some(option => option._id === sale._id) && (
                        <option value={sale._id}>{saleLabel(sale)}</option>
                    )}
                    {sales.map(option => <option key={option._id} value={option._id}>{saleLabel(option)}</option>)}
                </select>
            </label>
            {status && <p role="status" className="text-xs text-crm-fg-muted">{status}</p>}
        </div>
    );
}

export default function ReclamosPage() {
    const { user, token } = useAuth();
    const canWrite = hasPermission(user, PERMISSIONS.RECLAMOS_WRITE);

    const [reclamos, setReclamos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('todos');
    const [searchTerm, setSearchTerm] = useState('');
    const [filterPriority, setFilterPriority] = useState('all');

    // Modals
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [selectedReclamo, setSelectedReclamo] = useState(null);

    // Form states
    const [newReclamo, setNewReclamo] = useState({ title: '', description: '', status: 'abierto', priority: 'medium', client: '', phone: '', reference: '', type: 'Otro', sla: '', assignedTo: '' });
    const [statusUpdate, setStatusUpdate] = useState('');
    const [priorityUpdate, setPriorityUpdate] = useState('');
    const [typeUpdate, setTypeUpdate] = useState('');
    const [assignedToUpdate, setAssignedToUpdate] = useState('');
    const [slaUpdate, setSlaUpdate] = useState('');
    const [phoneUpdate, setPhoneUpdate] = useState('');
    const [referenceUpdate, setReferenceUpdate] = useState('');
    const [newSale, setNewSale] = useState(null);
    const [saleUpdate, setSaleUpdate] = useState(null);
    const [newNote, setNewNote] = useState('');

    const [users, setUsers] = useState([]);
    const [clients, setClients] = useState([]);

    const getUserDisplayName = (account, fallback = 'Sin asignar') => {
        if (!account) return fallback;
        const fullName = [account.firstName, account.lastName].filter(Boolean).join(' ').trim();
        return account.name || fullName || account.email || fallback;
    };

    const fetchReclamos = async () => {
        if (!token) return;
        try {
            const res = await fetch(`/api/admin/reclamos`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!res.ok) throw new Error('Error cargando reclamos');
            const data = await res.json();
            setReclamos(data);
        } catch (error) {
            toast.error(error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchReclamos();
        if (token) {
            fetch('/api/admin/users', { headers: { 'Authorization': `Bearer ${token}` } })
                .then(res => res.json())
                .then(data => setUsers(Array.isArray(data) ? data : []))
                .catch(err => console.error(err));
            
            fetch('/api/admin/clients', { headers: { 'Authorization': `Bearer ${token}` } })
                .then(res => res.json())
                .then(data => setClients(Array.isArray(data) ? data : []))
                .catch(err => console.error(err));
        }
    }, [token]);

    const handleCreate = async (e) => {
        e.preventDefault();
        try {
            const res = await fetch(`/api/admin/reclamos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ ...newReclamo, saleId: newSale?._id || null })
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.message || 'Error al crear reclamo');
            }
            toast.success('Reclamo registrado con éxito');
            setIsCreateOpen(false);
            setNewSale(null);
            setNewReclamo({ title: '', description: '', status: 'abierto', priority: 'medium', client: '', phone: '', reference: '', type: 'Otro', sla: '', assignedTo: '' });
            fetchReclamos();
        } catch (error) {
            toast.error(error.message);
        }
    };

    const updateBody = {};
    if (selectedReclamo) {
        if (statusUpdate !== selectedReclamo.status) updateBody.status = statusUpdate;
        if (priorityUpdate !== selectedReclamo.priority) updateBody.priority = priorityUpdate;
        if (typeUpdate !== (selectedReclamo.type || 'Otro')) updateBody.type = typeUpdate;
        if (assignedToUpdate !== (selectedReclamo.assignedTo?._id || '')) updateBody.assignedTo = assignedToUpdate;
        if (slaUpdate !== (selectedReclamo.sla?.slice(0, 10) || '')) updateBody.sla = slaUpdate || null;
        if (phoneUpdate !== (selectedReclamo.phone || '')) updateBody.phone = phoneUpdate;
        if (referenceUpdate !== (selectedReclamo.reference || '')) updateBody.reference = referenceUpdate;
        if (saleUpdate?._id !== selectedReclamo.saleId?._id) updateBody.saleId = saleUpdate?._id || null;
        if (newNote.trim()) updateBody.newNote = newNote.trim();
    }
    const hasChanges = Object.keys(updateBody).length > 0;

    const handleUpdate = async (e) => {
        e.preventDefault();
        if (!hasChanges) return;
        try {

            const res = await fetch(`/api/admin/reclamos/${selectedReclamo._id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(updateBody)
            });

            if (!res.ok) {
                const error = await res.json().catch(() => ({}));
                throw new Error(error.message || 'Error actualizando');
            }
            toast.success('Actualizado correctamente');
            
            const updatedReclamo = await res.json();
            setSelectedReclamo(updatedReclamo);
            setNewNote('');
            fetchReclamos();
        } catch (error) {
            toast.error(error.message);
        }
    };

    const openManageModal = (r) => {
        setSelectedReclamo(r);
        setStatusUpdate(r.status);
        setPriorityUpdate(r.priority);
        setTypeUpdate(r.type || 'Otro');
        setAssignedToUpdate(r.assignedTo?._id || '');
        setSlaUpdate(r.sla ? new Date(r.sla).toISOString().split('T')[0] : '');
        setPhoneUpdate(r.phone || '');
        setReferenceUpdate(r.reference || '');
        setSaleUpdate(r.saleId || null);
        setNewNote('');
    };

    // Filtros
    const filteredReclamos = reclamos.filter(r => {
        // Status filter
        if (filterStatus === 'abiertos' && r.status !== 'abierto') return false;
        if (filterStatus === 'en_curso' && r.status !== 'en_curso') return false;
        if (filterStatus === 'cerrados' && r.status !== 'cerrado') return false;
        
        // Priority filter
        if (filterPriority !== 'all' && r.priority !== filterPriority) return false;

        // Search filter
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            return r.title.toLowerCase().includes(term) || r.description.toLowerCase().includes(term);
        }
        return true;
    });

    const today = argentinaDate.format(new Date());
    const stats = {
        abiertos: reclamos.filter(r => r.status === 'abierto').length,
        enCurso: reclamos.filter(r => r.status === 'en_curso').length,
        urgentes: reclamos.filter(r => r.status !== 'cerrado' && r.priority === 'urgent').length,
        vencidos: reclamos.filter(r => isOverdue(r, today)).length
    };

    const getStatusBadge = (status) => {
        const styles = {
            abierto: 'bg-yellow-500/10 text-yellow-600',
            en_curso: 'bg-blue-500/10 text-blue-600',
            cerrado: 'bg-green-500/10 text-green-600'
        };
        return <span className={`px-2 py-1 rounded-md text-[10px] font-black uppercase ${styles[status]}`}>{statusLabels[status]}</span>;
    };

    const getPriorityBadge = (prio) => {
        const styles = {
            low: 'text-gray-400',
            medium: 'text-blue-500',
            high: 'text-orange-500',
            urgent: 'text-crm-red'
        };
        const labels = { low: 'Baja', medium: 'Media', high: 'Alta', urgent: 'Urgente' };
        return <span className={`text-xs font-bold ${styles[prio]}`}>Prioridad {labels[prio]}</span>;
    };

    return (
        <PermissionGuard permission={PERMISSIONS.RECLAMOS_READ}>
            <div className="flex h-[calc(100vh-64px)] w-full flex-col bg-crm-bg p-4 md:p-6 overflow-y-auto">
            <div className="max-w-6xl mx-auto w-full space-y-6">
                
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <h1 className="text-2xl font-black text-crm-fg flex items-center gap-2">
                            <AlertTriangle className="text-crm-red" /> Reclamos
                        </h1>
                        <p className="text-sm text-crm-fg-muted mt-1">Gestión y seguimiento de reclamos de clientes y operativos.</p>
                    </div>
                    {canWrite && (
                        <button 
                            onClick={() => setIsCreateOpen(true)}
                            className="flex items-center gap-2 bg-crm-red-gradient text-white px-4 py-2 rounded-xl text-sm font-black shadow-crm-shadow-red hover:opacity-90 transition-opacity"
                        >
                            <Plus size={18} /> Nuevo Reclamo
                        </button>
                    )}
                </div>

                {/* KPIs */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-crm-surface border border-crm-border rounded-2xl p-4 flex flex-col justify-between shadow-sm">
                        <div className="text-crm-fg-muted text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2"><FileText size={14}/> Abiertos</div>
                        <div className="text-2xl font-black text-crm-fg">{stats.abiertos}</div>
                    </div>
                    <div className="bg-crm-surface border border-crm-border rounded-2xl p-4 flex flex-col justify-between shadow-sm">
                        <div className="text-crm-fg-muted text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2"><Clock size={14}/> En Curso</div>
                        <div className="text-2xl font-black text-crm-fg">{stats.enCurso}</div>
                    </div>
                    <div className="bg-crm-surface border border-crm-border rounded-2xl p-4 flex flex-col justify-between shadow-sm">
                        <div className="text-crm-fg-muted text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2"><AlertTriangle size={14}/> Urgentes</div>
                        <div className="text-2xl font-black text-crm-red">{stats.urgentes}</div>
                    </div>
                    <div className="bg-crm-surface border border-crm-border rounded-2xl p-4 flex flex-col justify-between shadow-sm">
                        <div className="text-crm-fg-muted text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2"><AlertCircle size={14}/> Plazos vencidos</div>
                        <div className="text-2xl font-black text-orange-500">{stats.vencidos}</div>
                    </div>
                </div>

                {/* Filtros */}
                <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-crm-surface p-4 rounded-2xl border border-crm-border shadow-sm">
                    <div className="flex flex-wrap gap-2 w-full md:w-auto">
                        {['todos', 'abiertos', 'en_curso', 'cerrados'].map(f => (
                            <button key={f} onClick={() => setFilterStatus(f)} className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors ${filterStatus === f ? 'bg-crm-bg border border-crm-border text-crm-fg shadow-sm' : 'text-crm-fg-muted hover:text-crm-fg'}`}>
                                {f === 'todos' ? 'Todos' : f === 'abiertos' ? 'Abiertos' : f === 'en_curso' ? 'En Curso' : 'Cerrados'}
                            </button>
                        ))}
                    </div>
                    
                    <div className="flex items-center gap-3 w-full md:w-auto">
                        <select 
                            className="h-10 rounded-xl border border-crm-border bg-crm-bg px-3 text-sm text-crm-fg outline-none"
                            value={filterPriority} onChange={e => setFilterPriority(e.target.value)}
                        >
                            <option value="all">Todas las Prioridades</option>
                            <option value="low">Baja</option>
                            <option value="medium">Media</option>
                            <option value="high">Alta</option>
                            <option value="urgent">Urgente</option>
                        </select>
                        <div className="relative flex-1 md:w-64">
                            <input 
                                type="text" 
                                placeholder="Buscar reclamo..." 
                                className="w-full h-10 pl-9 pr-4 rounded-xl border border-crm-border bg-crm-bg text-sm text-crm-fg outline-none focus:border-crm-red transition-colors"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                            <Search size={16} className="absolute left-3 top-3 text-crm-fg-muted" />
                        </div>
                    </div>
                </div>

                {/* Listado */}
                {loading ? (
                    <div className="text-center p-12 text-crm-fg-muted">Cargando reclamos...</div>
                ) : filteredReclamos.length === 0 ? (
                    <div className="text-center p-12 bg-crm-surface border border-crm-border rounded-2xl shadow-sm flex flex-col items-center">
                        <CheckCircle2 size={48} className="text-crm-border mb-4" />
                        <p className="text-crm-fg font-bold text-lg mb-1">Todo en orden</p>
                        <p className="text-crm-fg-muted text-sm">No hay reclamos que coincidan con los filtros actuales.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredReclamos.map(r => (
                            <div key={r._id} className="bg-crm-surface border border-crm-border rounded-2xl p-5 shadow-sm flex flex-col cursor-pointer hover:border-crm-red/30 transition-colors" onClick={() => openManageModal(r)}>
                                <div className="flex justify-between items-start mb-3">
                                    {getStatusBadge(r.status)}
                                    {getPriorityBadge(r.priority)}
                                </div>
                                <h3 className="font-black text-crm-fg text-lg mb-2">{r.title}</h3>
                                <p className="text-sm text-crm-fg-muted line-clamp-2 mb-4 flex-1">{r.description}</p>
                                
                                <div className="flex flex-col gap-2 text-xs text-crm-fg-subtle pt-4 border-t border-crm-border">
                                    <ResolutionDeadline complaint={r} today={today} />
                                    <div className="flex items-center justify-between font-medium">
                                        <div className="flex items-center gap-1">
                                            <User size={12} /> {getUserDisplayName(r.assignedTo)}
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <Clock size={12} /> {new Date(r.lastActivityAt || r.createdAt).toLocaleDateString()}
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span><span className="font-bold">Cliente:</span> {r.client?.fullName || r.client?.firstName || 'S/D'}</span>
                                        <span className="bg-crm-bg border border-crm-border px-1.5 py-0.5 rounded text-[10px] uppercase font-bold">{r.type || 'Otro'}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Crear Modal */}
            {isCreateOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                    <div className="w-full max-w-lg max-h-[90vh] rounded-2xl bg-crm-surface shadow-2xl overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between border-b border-crm-border px-6 py-4">
                            <h3 className="text-lg font-black text-crm-fg">Nuevo Reclamo</h3>
                            <button onClick={() => setIsCreateOpen(false)} className="text-crm-fg-muted hover:text-crm-fg">✕</button>
                        </div>
                        <form onSubmit={handleCreate} className="p-6 space-y-4 overflow-y-auto">
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Título del Reclamo</label>
                                <input required className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                    value={newReclamo.title} onChange={e => setNewReclamo({...newReclamo, title: e.target.value})} placeholder="Ej: Problema con documentación..." />
                            </div>
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Descripción Detallada</label>
                                <textarea required rows={4} className="w-full rounded-xl border border-crm-border bg-crm-bg p-4 text-sm text-crm-fg outline-none focus:border-crm-red resize-none"
                                    value={newReclamo.description} onChange={e => setNewReclamo({...newReclamo, description: e.target.value})} placeholder="Describe el problema del cliente..."></textarea>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Cliente</label>
                                    <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.client} onChange={e => setNewReclamo({...newReclamo, client: e.target.value})}>
                                        <option value="">Ninguno</option>
                                        {clients.map(c => <option key={c._id} value={c._id}>{c.fullName || c.firstName + ' ' + c.lastName}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Teléfono</label>
                                    <input className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.phone} onChange={e => setNewReclamo({...newReclamo, phone: e.target.value})} placeholder="Teléfono de contacto..." />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Referencia</label>
                                    <input className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.reference} onChange={e => setNewReclamo({...newReclamo, reference: e.target.value})} placeholder="Patente, N° venta..." />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Tipo</label>
                                    <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.type} onChange={e => setNewReclamo({...newReclamo, type: e.target.value})}>
                                        <option value="Mecánico">Mecánico</option>
                                        <option value="Administrativo">Administrativo</option>
                                        <option value="Documentación">Documentación</option>
                                        <option value="Atención">Atención</option>
                                        <option value="Otro">Otro</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5" htmlFor="create-deadline">Fecha límite de resolución</label>
                                    <input id="create-deadline" type="date" className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.sla} onChange={e => setNewReclamo({...newReclamo, sla: e.target.value})} />
                                </div>
                                <div>
                                    <label htmlFor="create-status" className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Estado inicial</label>
                                    <select id="create-status" className={fieldClass}
                                        value={newReclamo.status} onChange={e => setNewReclamo({...newReclamo, status: e.target.value})}>
                                        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Prioridad de resolución</label>
                                    <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none"
                                        value={newReclamo.priority} onChange={e => setNewReclamo({...newReclamo, priority: e.target.value})}>
                                        <option value="low">Baja</option>
                                        <option value="medium">Media</option>
                                        <option value="high">Alta</option>
                                        <option value="urgent">Urgente</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-1.5">Asignado a</label>
                                    <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                        value={newReclamo.assignedTo} onChange={e => setNewReclamo({...newReclamo, assignedTo: e.target.value})}>
                                        <option value="">Sin asignar</option>
                                        {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
                                    </select>
                                </div>
                            </div>
                            <SalePicker token={token} sale={newSale} onChange={setNewSale} />
                            <div className="pt-4 flex justify-end gap-3">
                                <button type="button" onClick={() => setIsCreateOpen(false)} className="px-4 py-2 text-sm font-bold text-crm-fg-muted hover:text-crm-fg">Cancelar</button>
                                <button type="submit" className="rounded-xl bg-crm-red-gradient px-6 py-2 text-sm font-black text-white shadow-sm">Crear Reclamo</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Ver / Gestionar Modal */}
            {selectedReclamo && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                    <div className="w-full max-w-2xl rounded-2xl bg-crm-surface shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="flex items-center justify-between border-b border-crm-border px-6 py-4 bg-crm-bg/50">
                            <h3 className="text-lg font-black text-crm-fg flex items-center gap-3">
                                {getStatusBadge(selectedReclamo.status)} Seguimiento de Reclamo
                            </h3>
                            <button onClick={() => setSelectedReclamo(null)} className="text-crm-fg-muted hover:text-crm-fg">✕</button>
                        </div>
                        <div className="p-6 overflow-y-auto space-y-6">
                            <div>
                                <h2 className="text-xl font-black text-crm-fg mb-2">{selectedReclamo.title}</h2>
                                <p className="text-sm text-crm-fg-muted whitespace-pre-wrap">{selectedReclamo.description}</p>
                                <div className="mt-4 flex flex-wrap gap-4 text-xs font-bold text-crm-fg-subtle">
                                    <span>Creado por: {getUserDisplayName(selectedReclamo.createdBy, 'Sin dato')}</span>
                                    <span>•</span>
                                    <span>{new Date(selectedReclamo.createdAt).toLocaleString()}</span>
                                    {selectedReclamo.assignedTo && (
                                        <>
                                            <span>•</span>
                                            <span className="text-crm-red">Asignado a: {getUserDisplayName(selectedReclamo.assignedTo)}</span>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-3 text-xs text-crm-fg-muted">
                                {getPriorityBadge(selectedReclamo.priority)}
                                <ResolutionDeadline complaint={selectedReclamo} today={today} />
                            </div>

                            {selectedReclamo.saleId && (
                                <p className="text-sm text-crm-fg">
                                    <strong>Venta vinculada</strong>{' '}
                                    {hasPermission(user, PERMISSIONS.VENTAS_READ) ? (
                                        <a className="underline" href={`/admin/ventas/${selectedReclamo.saleId._id}`}>
                                            {saleLabel(selectedReclamo.saleId)}
                                        </a>
                                    ) : saleLabel(selectedReclamo.saleId)}
                                </p>
                            )}

                            {/* Timeline de Notas */}
                            {selectedReclamo.notes && selectedReclamo.notes.length > 0 && (
                                <div className="space-y-3 bg-crm-bg border border-crm-border rounded-xl p-4">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-crm-fg-muted mb-2">Historial y Notas</h4>
                                    <div className="space-y-2">
                                        {selectedReclamo.notes.map((note, i) => (
                                            <div key={i} className="bg-crm-surface border border-crm-border rounded-lg p-3">
                                                <p className="text-sm text-crm-fg mb-1 whitespace-pre-wrap">{note.text}</p>
                                                <div className="text-[10px] text-crm-fg-subtle font-bold">
                                                    {getUserDisplayName(note.author, 'Sistema')} - {new Date(note.createdAt).toLocaleString()}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Panel Admin / Edición */}
                            {canWrite && selectedReclamo.status !== 'cerrado' ? (
                                <form onSubmit={handleUpdate} className="border-t border-crm-border pt-4 space-y-4">
                                    <h4 className="text-xs font-bold uppercase tracking-wider text-crm-fg-muted">Actualizar reclamo</h4>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Estado</label>
                                            <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={statusUpdate} onChange={e => setStatusUpdate(e.target.value)}>
                                                {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Prioridad de resolución</label>
                                            <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={priorityUpdate} onChange={e => setPriorityUpdate(e.target.value)}>
                                                <option value="low">Baja</option>
                                                <option value="medium">Media</option>
                                                <option value="high">Alta</option>
                                                <option value="urgent">Urgente</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Tipo</label>
                                            <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={typeUpdate} onChange={e => setTypeUpdate(e.target.value)}>
                                                <option value="Mecánico">Mecánico</option>
                                                <option value="Administrativo">Administrativo</option>
                                                <option value="Documentación">Documentación</option>
                                                <option value="Atención">Atención</option>
                                                <option value="Otro">Otro</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1" htmlFor="update-deadline">Fecha límite de resolución</label>
                                            <input id="update-deadline" type="date" className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={slaUpdate} onChange={e => setSlaUpdate(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Asignar a</label>
                                            <select className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={assignedToUpdate} onChange={e => setAssignedToUpdate(e.target.value)}>
                                                <option value="">Nadie</option>
                                                {users.map(u => <option key={u._id} value={u._id}>{u.firstName} {u.lastName}</option>)}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Teléfono</label>
                                            <input type="text" className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={phoneUpdate} onChange={e => setPhoneUpdate(e.target.value)} />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold mb-1">Referencia</label>
                                            <input type="text" className="w-full h-11 rounded-xl border border-crm-border bg-crm-bg px-4 text-sm text-crm-fg outline-none focus:border-crm-red"
                                                value={referenceUpdate} onChange={e => setReferenceUpdate(e.target.value)} />
                                        </div>
                                    </div>
                                    <SalePicker key={selectedReclamo._id} token={token} sale={saleUpdate} onChange={setSaleUpdate} />
                                    <div>
                                        <label className="block text-xs font-bold mb-1">Añadir Nota / Actualización</label>
                                        <textarea className="w-full rounded-xl border border-crm-border bg-crm-bg p-4 text-sm text-crm-fg outline-none focus:border-crm-red resize-none"
                                            rows={2}
                                            value={newNote} onChange={e => setNewNote(e.target.value)} placeholder="Escribe un avance o nota interna..." />
                                    </div>
                                    <div className="flex justify-end pt-2">
                                        <button type="submit" disabled={!hasChanges} className="rounded-xl bg-crm-red-gradient px-6 py-2 text-sm font-black text-white shadow-sm disabled:opacity-50">
                                            Guardar Cambios
                                        </button>
                                    </div>
                                </form>
                            ) : null}
                        </div>
                    </div>
                </div>
            )}
            </div>
        </PermissionGuard>
    );
}
