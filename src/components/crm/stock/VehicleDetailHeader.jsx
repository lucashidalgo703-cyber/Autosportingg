"use client";
import Link from 'next/link';
import { ArrowLeft, Lock, Edit } from 'lucide-react';
import VehicleStatusBadge from './VehicleStatusBadge';
import VehicleRotationAlert from './VehicleRotationAlert';
import { crmReturnLabel, crmReturnPath } from '../../../utils/crmReturnNavigation';

export default function VehicleDetailHeader({ vehicle, onEdit, activeReservation, returnTo }) {
    const backHref = crmReturnPath(returnTo) || '/admin/stock';
    return (
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-crm-surface p-6 rounded-xl border border-crm-border">
            <div className="flex flex-col gap-2">
                <Link 
                    href={backHref}
                    className="flex items-center gap-2 text-sm text-crm-fg-muted hover:text-white transition-colors w-fit mb-2"
                >
                    <ArrowLeft size={16} />
                    {crmReturnLabel(backHref)}
                </Link>
                <h1 className="text-2xl md:text-3xl font-bold text-white m-0">
                    {vehicle.marca} {vehicle.modelo} <span className="font-light text-crm-fg-muted">| {vehicle.año}</span>
                </h1>
                <p className="text-sm text-crm-fg-muted m-0">{vehicle.version}</p>
            </div>
            
            <div className="flex flex-wrap items-center gap-3">
                {vehicle.visibleEnWeb ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        Público Web
                    </span>
                ) : (
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#A1A1AA]/10 text-crm-fg-muted border border-crm-border">
                        Oculto Web
                    </span>
                )}
                <VehicleStatusBadge status={vehicle.estado} />
                {activeReservation?._id && (
                    <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-crm-red/10 text-red-400 border border-red-500/20">
                        <Lock size={12} />
                        RESERVA ACTIVA
                    </span>
                )}
                <div className="h-6 w-px bg-crm-surface-raised hidden md:block"></div>
                <VehicleRotationAlert dias={vehicle.diasEnStock} />
                {onEdit && (
                    <button type="button" onClick={onEdit} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-crm-red px-4 py-2 text-sm font-semibold text-white hover:bg-crm-red-hover">
                        <Edit size={16} aria-hidden="true" />
                        Editar precios y dueño
                    </button>
                )}
            </div>
        </div>
    );
}
