"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../../context/AuthContext';
import { hasPermission, PERMISSIONS } from '../../../../utils/adminPermissions';
import { ArrowLeft } from 'lucide-react';
import { announceFinancialChange } from '../../../../hooks/useFinancialRefresh';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';

import { mapRealCarToCRM } from '../../../../components/crm/stock/vehicleAdapter';
import VehicleDetailHeader from '../../../../components/crm/stock/VehicleDetailHeader';
import VehicleFinancialSummary from '../../../../components/crm/stock/VehicleFinancialSummary';
import VehicleOpportunityCostPanel from '../../../../components/crm/stock/VehicleOpportunityCostPanel';
import VehicleInfoPanel from '../../../../components/crm/stock/VehicleInfoPanel';
import VehicleHistoryTimeline from '../../../../components/crm/stock/VehicleHistoryTimeline';
import VehicleDocumentsPanel from '../../../../components/crm/stock/VehicleDocumentsPanel';
import BuyerDocumentsPanel from '../../../../components/buyer-portal/BuyerDocumentsPanel';
import VehicleActionsPanel from '../../../../components/crm/stock/VehicleActionsPanel';
import VehicleImagesPanel from '../../../../components/crm/stock/VehicleImagesPanel';
import VehicleWebStatusPanel from '../../../../components/crm/stock/VehicleWebStatusPanel';
import VehicleEditModal from '../../../../components/crm/stock/VehicleEditModal';
import VehicleDeleteModal from '../../../../components/crm/stock/VehicleDeleteModal';
import ExpenseAddModal from '../../../../components/crm/stock/ExpenseAddModal';
import ReservationModal from '../../../../components/crm/reservations/ReservationModal';
import ReservationCancelModal from '../../../../components/crm/reservations/ReservationCancelModal';
import InputModal from '../../../../components/crm/ui/InputModal';
import { useAdminReservations } from '../../../../hooks/useAdminReservations';
import VehicleFlyerPdf from '../../../../components/crm/stock/VehicleFlyerPdf';
import TradeInChainPanel from '../../../../components/crm/stock/TradeInChainPanel';
import { getActiveOfflineSnapshot } from '../../../../services/offlineSyncService';
import { crmReturnLabel, crmReturnPath } from '../../../../utils/crmReturnNavigation';

export default function VehicleDetailPage() {
    const { user } = useAuth();
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const returnTo = crmReturnPath(searchParams.get('returnTo'));
    const [vehicle, setVehicle] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const editVehicle = hasPermission(user, PERMISSIONS.STOCK_WRITE) ? () => setIsEditOpen(true) : undefined;
    const [isExpenseOpen, setIsExpenseOpen] = useState(false);
    const [isReservationOpen, setIsReservationOpen] = useState(false);
    const [isCancelReservationOpen, setIsCancelReservationOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isNoteOpen, setIsNoteOpen] = useState(false);
    const [activeReservation, setActiveReservation] = useState(null);
    const { fetchReservations } = useAdminReservations();
    const [selectedVehicleForPrint, setSelectedVehicleForPrint] = useState(null);

    const handlePrint = (carToPrint) => {
        setSelectedVehicleForPrint(carToPrint);
        setTimeout(() => {
            window.print();
            setSelectedVehicleForPrint(null);
        }, 150);
    };

    const loadFromOfflineSnapshot = () => {
        const snap = getActiveOfflineSnapshot();
        const found = snap?.data?.vehicles?.find(v => String(v._id || v.id) === String(params?.id));
        if (found) {
            setVehicle(mapRealCarToCRM(found));
            setError(null);
            return true;
        }
        return false;
    };

    const fetchCar = async () => {
        if (!params?.id) return;
        try {
            setLoading(true);
            if (typeof window !== 'undefined' && navigator.onLine === false) {
                if (loadFromOfflineSnapshot()) return;
            }
            const API_URL = process.env.NEXT_PUBLIC_API_URL;
            const baseUrl = process.env.NODE_ENV === 'production' ? '' : (API_URL || 'http://localhost:3001');
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
            
            const response = await fetch(`${baseUrl}/api/admin/cars/${params.id}`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (!response.ok) {
                if (response.status === 404) {
                    setVehicle(null);
                } else if (loadFromOfflineSnapshot()) {
                    return;
                } else {
                    throw new Error('Error al obtener datos');
                }
            } else {
                const data = await response.json();
                const mappedCar = mapRealCarToCRM(data);
                setVehicle(mappedCar);
                
                // Fetch active reservations
                if (mappedCar?.id) {
                    const reservations = await fetchReservations({ vehicleId: mappedCar.id, status: 'activa' });
                    if (reservations && reservations.length > 0) {
                        setActiveReservation(reservations[0]);
                    } else {
                        setActiveReservation(null);
                    }
                }
            }
        } catch (err) {
            if (!loadFromOfflineSnapshot()) {
                setError(err.message);
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCar();
    }, [params?.id]);

    const handleSaveVehicle = async (payload) => {
        const API_URL = process.env.NEXT_PUBLIC_API_URL;
        const baseUrl = process.env.NODE_ENV === 'production' ? '' : (API_URL || 'http://localhost:3001');
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
        
        const response = await fetch(`${baseUrl}/api/admin/cars/${params.id}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.message || 'Error al actualizar');
        }

        announceFinancialChange();
        await fetchCar(); // Refrescar los datos localmente
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('vehicle-updated', { detail: { carId: params.id } }));
        }
    };

    const handleSaveExpense = async (expensePayload) => {
        // Obtenemos los expenses actuales y añadimos el nuevo
        const currentExpenses = vehicle.expensesList || [];
        const newExpenses = [...currentExpenses, expensePayload];
        
        await handleSaveVehicle({ expenses: newExpenses });
    };
    const handleAddNote = async (note) => {
        const cleanNote = (note || '').trim();
        if (!cleanNote) return;

        try {
            const API_URL = process.env.NEXT_PUBLIC_API_URL;
            const baseUrl = process.env.NODE_ENV === 'production' ? '' : (API_URL || 'http://localhost:3001');
            const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

            const response = await fetch(baseUrl + '/api/admin/cars/' + params.id + '/notes', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token
                },
                body: JSON.stringify({ note: cleanNote })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok) {
                throw new Error(data.message || 'Error al guardar observacion');
            }

            toast.success('Observacion guardada');
            await fetchCar();
        } catch (err) {
            toast.error(err.message || 'Error al guardar observacion');
        }
    };


    const detailId = vehicle?.id;
    useEffect(() => {
        if (!loading && detailId && window.location.hash === '#fotos-del-vehiculo') {
            document.getElementById('fotos-del-vehiculo')?.scrollIntoView({ block: 'start' });
        }
    }, [detailId, loading]);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-[50vh]">
                <div className="flex flex-col items-center gap-3">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-crm-red"></div>
                    <span className="text-crm-fg-muted text-sm">Cargando datos reales del vehículo...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center h-[50vh]">
                <div className="flex flex-col items-center gap-3 text-center">
                    <span className="text-crm-red font-bold">Error de conexión</span>
                    <span className="text-crm-fg-muted text-sm">{error}</span>
                </div>
            </div>
        );
    }

    if (!vehicle) {
        return (
            <div className="flex flex-col items-center justify-center h-[50vh] gap-4">
                <div className="text-center">
                    <h2 className="text-xl font-bold text-white mb-2">Vehículo no encontrado</h2>
                    <p className="text-crm-fg-muted text-sm">El vehículo con ID "{params.id}" no existe en la base de datos de demostración.</p>
                </div>
                <Link 
                    href={returnTo || '/admin/stock'}
                    className="flex items-center gap-2 px-4 py-2 bg-crm-red text-white rounded-lg hover:bg-crm-red-hover transition-colors font-medium text-sm"
                >
                    <ArrowLeft size={16} />
                    {crmReturnLabel(returnTo || '/admin/stock')}
                </Link>
            </div>
        );
    }

    return (
        <>
                <div className="flex flex-col gap-6 crm-no-print">
                    <VehicleDetailHeader vehicle={vehicle} activeReservation={activeReservation} returnTo={returnTo} onEdit={editVehicle} />
                    {user?.role === 'owner' && <Link href={'/admin/agenda/publicaciones?vehicleId=' + vehicle.id} className="self-start rounded-lg border border-crm-border bg-crm-surface px-3 py-2 text-sm font-semibold">Revisiones de publicación de esta unidad</Link>}
                    
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Columna Principal (2/3) */}
                        <div className="lg:col-span-2 flex flex-col gap-6">
                            <VehicleFinancialSummary vehicle={vehicle} onEdit={editVehicle} onPaymentSaved={fetchCar} />
                            <VehicleOpportunityCostPanel vehicle={vehicle} />
                            <TradeInChainPanel carId={vehicle.id} onUpdated={fetchCar} />
                            <div id="fotos-del-vehiculo" className="scroll-mt-24">
                                <VehicleImagesPanel vehicle={vehicle} onSaveComplete={fetchCar} />
                            </div>
                            <VehicleInfoPanel vehicle={vehicle} onEdit={editVehicle} />
                            <VehicleHistoryTimeline vehicle={vehicle} />
                        </div>
                        
                        {/* Columna Lateral (1/3) */}
                        <div className="flex flex-col gap-6">
                            <VehicleWebStatusPanel vehicle={vehicle} onSaveComplete={fetchCar} />
                            <VehicleActionsPanel 
                                vehicle={vehicle} 
                                onEdit={editVehicle}
                                onAddExpense={() => setIsExpenseOpen(true)}
                                onReserve={() => setIsReservationOpen(true)}
                                onCancelReserve={() => setIsCancelReservationOpen(true)}
                                onDelete={() => setIsDeleteOpen(true)}
                                onAddNote={() => setIsNoteOpen(true)}
                                onStartSale={() => router.push('/admin/ventas')}
                                onPrintFlyer={handlePrint}
                                activeReservation={activeReservation}
                            />
                            <VehicleDocumentsPanel vehicle={vehicle} onSaveComplete={fetchCar} />
                            <BuyerDocumentsPanel carId={vehicle.id}/>
                        </div>
                    </div>
                </div>

                {isEditOpen && editVehicle && (
                    <VehicleEditModal
                        isOpen={isEditOpen}
                        onClose={() => setIsEditOpen(false)}
                        onSave={handleSaveVehicle}
                        vehicleData={vehicle}
                    />
                )}
                
                <ExpenseAddModal 
                    isOpen={isExpenseOpen} 
                    onClose={() => setIsExpenseOpen(false)} 
                    onSave={handleSaveExpense} 
                    vehicleCurrency={vehicle.monedaCompra || 'USD'} 
                />

                <ReservationModal
                    isOpen={isReservationOpen}
                    onClose={() => setIsReservationOpen(false)}
                    onSuccess={() => {
                        setIsReservationOpen(false);
                        fetchCar();
                    }}
                    initialData={{
                        vehicleId: vehicle?.id,
                        vehicleName: `${vehicle?.marca} ${vehicle?.modelo} ${vehicle?.version || ''} ${vehicle?.year || ''}`.trim(),
                        agreedPrice: vehicle?.precio,
                        agreedCurrency: vehicle?.monedaCompra || 'USD'
                    }}
                />

                {activeReservation?._id && (
                    <ReservationCancelModal
                        isOpen={isCancelReservationOpen}
                        onClose={() => setIsCancelReservationOpen(false)}
                        onSuccess={() => {
                            setIsCancelReservationOpen(false);
                            fetchCar();
                        }}
                        reservation={activeReservation}
                    />
                )}

                <InputModal
                    isOpen={isNoteOpen}
                    onClose={() => setIsNoteOpen(false)}
                    title="Agregar observacion"
                    message="La nota se guardara como observacion interna del vehiculo."
                    label="Observacion"
                    placeholder="Escribi la observacion..."
                    confirmText="Guardar"
                    onConfirm={handleAddNote}
                />

                <VehicleDeleteModal
                    isOpen={isDeleteOpen}
                    onClose={() => setIsDeleteOpen(false)}
                    vehicle={vehicle}
                    onSuccess={() => {
                        setIsDeleteOpen(false);
                        router.push('/admin/stock');
                    }}
                />

                <VehicleFlyerPdf vehicle={selectedVehicleForPrint} />
        </>
    );
}
