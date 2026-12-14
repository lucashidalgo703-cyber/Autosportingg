import { parseResponseSafe } from '../utils/apiHelper';
import { useState, useCallback } from 'react';

const getAuthHeader = () => {
    const token = localStorage.getItem('token');
    return {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
};

const getBaseUrl = () => {
    if (typeof window !== 'undefined') {
        return window.location.origin;
    }
    return '';
};

export async function readCommissionReview(signal) {
    const res = await fetch(`${getBaseUrl()}/api/admin/sales?scope=commission-review`, {
        headers: getAuthHeader(), cache: 'no-store', signal
    });
    const data = res.ok ? await parseResponseSafe(res) : null;
    if (!data?.review?.rows || !Array.isArray(data.sales)) throw new Error('No se pudieron verificar las comisiones.');
    return data;
}

export function useAdminSales() {
    const [sales, setSales] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    const fetchSales = useCallback(async (filters = {}) => {
        setLoading(true);
        setError(null);
        try {
            if (filters.scope === 'commission-review') {
                const data = await readCommissionReview();
                setSales(data.sales);
                return data;
            }
            const queryParams = new URLSearchParams();
            if (filters?.vehicleId) queryParams.append('vehicleId', filters.vehicleId);
            if (filters?.clientId) queryParams.append('clientId', filters.clientId);
            if (filters?.leadId) queryParams.append('leadId', filters.leadId);
            if (filters?.status) queryParams.append('status', filters.status);

            const endpoint = filters?.scope === 'gestoria' ? '/api/admin/gestoria/sales' : '/api/admin/sales';
            const res = await fetch(`${getBaseUrl()}${endpoint}?${queryParams.toString()}`, {
                headers: getAuthHeader()
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error("Fetch sales error:", errData);
                throw new Error('No se pudieron cargar las ventas. Reintentá en unos segundos o verificá la conexión.');
            }

            const data = await parseResponseSafe(res);
            setSales(data);
            return data;
        } catch (err) {
            console.error("Sales hook catch:", err);
            setError(err.message === 'Failed to fetch' ? 'No se pudieron cargar las ventas. Reintentá en unos segundos o verificá la conexión.' : err.message);
            return [];
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchSaleById = useCallback(async (id) => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`${getBaseUrl()}/api/admin/sales/${id}`, {
                headers: getAuthHeader()
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                console.error("Fetch sale details error:", errData);
                throw new Error('No se pudo cargar la venta. Reintentá en unos segundos o verificá la conexión.');
            }

            return await parseResponseSafe(res);
        } catch (err) {
            setError(err.message);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    const updateSale = async (id, payload) => {
        try {
            const res = await fetch(`${getBaseUrl()}/api/admin/sales/${id}`, {
                method: 'PATCH',
                headers: getAuthHeader(),
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                const apiError = new Error(errData.message || 'Error al actualizar la venta');
                apiError.code = errData.code;
                throw apiError;
            }

            const updatedSale = await parseResponseSafe(res);
            let finalSale = updatedSale;
            setSales(prev => prev.map(s => {
                if (s._id !== id) return s;
                const merged = { ...s, ...updatedSale };
                // Keep populated objects if the update returned plain string IDs
                if (updatedSale.clientId && typeof updatedSale.clientId === 'string' && s.clientId && typeof s.clientId === 'object') {
                    merged.clientId = s.clientId;
                }
                if (updatedSale.vehicleId && typeof updatedSale.vehicleId === 'string' && s.vehicleId && typeof s.vehicleId === 'object') {
                    merged.vehicleId = s.vehicleId;
                }
                if (updatedSale.leadId && typeof updatedSale.leadId === 'string' && s.leadId && typeof s.leadId === 'object') {
                    merged.leadId = s.leadId;
                }
                if (updatedSale.reservationId && typeof updatedSale.reservationId === 'string' && s.reservationId && typeof s.reservationId === 'object') {
                    merged.reservationId = s.reservationId;
                }
                finalSale = merged;
                return merged;
            }));
            return finalSale;
        } catch (err) {
            throw err;
        }
    };

    const fetchSalespeople = useCallback(async () => {
        const res = await fetch(`${getBaseUrl()}/api/admin/users/active`, { headers: getAuthHeader() });
        const data = await parseResponseSafe(res);
        if (!res.ok) throw new Error(data.message || 'No se pudo cargar el equipo.');
        return data;
    }, []);

    const fetchVehicleOptions = useCallback(async ({ q = '', page = 1, limit = 20, signal } = {}) => {
        const params = new URLSearchParams({ q, page: String(page), limit: String(limit) });
        const res = await fetch(`${getBaseUrl()}/api/admin/sales/vehicle-options?${params}`, { headers: getAuthHeader(), signal });
        const data = await parseResponseSafe(res);
        if (!res.ok) throw new Error(data.message || 'No se pudo buscar el stock.');
        return data;
    }, []);

    const createSale = async (payload) => {
        try {
            const res = await fetch(`${getBaseUrl()}/api/admin/sales`, {
                method: 'POST',
                headers: getAuthHeader(),
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                const error = new Error(errData.message || 'Error al crear la venta');
                error.activeSaleId = errData.activeSaleId;
                  error.status = res.status;
                throw error;
            }

            return await parseResponseSafe(res);
        } catch (err) {
            throw err;
        }
    };

    const deleteSale = async (id) => {
        try {
            const res = await fetch(`${getBaseUrl()}/api/admin/sales/${id}`, {
                method: 'DELETE',
                headers: getAuthHeader()
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'Error al eliminar la venta');
            }

            return await parseResponseSafe(res);
        } catch (err) {
            throw err;
        }
    };

    const previewInstallmentPlanCancel = async (id) => {
        const res = await fetch(`${getBaseUrl()}/api/admin/sales/${id}/installment-plan/cancel-preview`, { headers: getAuthHeader() });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'No se pudo obtener la vista previa del plan.');
        return data;
    };

    const cancelInstallmentPlan = async (id, { reason, installmentIds }) => {
        const res = await fetch(`${getBaseUrl()}/api/admin/sales/${id}/installment-plan/cancel`, {
            method: 'POST',
            headers: getAuthHeader(),
            body: JSON.stringify({ reason, installmentIds, confirm: true })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || 'No se pudo cancelar el plan de cuotas.');
        return data;
    };

    return {
        sales,
        loading,
        error,
        fetchSales,
        fetchVehicleOptions,
        fetchSalespeople,
        fetchSaleById,
        updateSale,
        createSale,
        deleteSale,
        previewInstallmentPlanCancel,
        cancelInstallmentPlan
    };
}
