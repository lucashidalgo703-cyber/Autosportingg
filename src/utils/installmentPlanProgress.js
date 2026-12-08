export function isInstallmentFullyPaid(inst) {
    if (!inst) return false;
    const paid = Number(inst.paidAmount || 0);
    const amount = Number(inst.amount || 0);
    return (amount > 0 && paid >= amount) || inst.status === 'pagada' || inst.status === 'pagada_manual';
}

export function getInstallmentPlanKey(inst) {
    if (!inst) return '';
    const saleId = inst.saleId?._id || inst.saleId;
    if (saleId) return `sale:${String(saleId)}`;
    if (inst.monthlyPlanId) return `plan:${String(inst.monthlyPlanId)}`;
    const clientId = inst.clientId?._id || inst.clientId;
    const vehicleId = inst.vehicleId?._id || inst.vehicleId;
    if (clientId && vehicleId) return `cv:${String(clientId)}:${String(vehicleId)}`;
    return `single:${String(inst._id || '')}`;
}

export function resolveInstallmentClient(inst) {
    const raw = (inst?.clientId && typeof inst.clientId === 'object' ? inst.clientId : null)
        || (inst?.saleId?.clientId && typeof inst.saleId.clientId === 'object' ? inst.saleId.clientId : null);
    if (raw && (raw.fullName || raw.firstName || raw.lastName || raw._id)) {
        const composed = [raw.firstName, raw.lastName].filter(Boolean).join(' ').trim();
        return {
            _id: raw._id || undefined,
            fullName: raw.fullName || composed || inst?.customerName || 'Sin cliente',
            firstName: raw.firstName || '',
            lastName: raw.lastName || '',
            phone: raw.phone || inst?.customerPhone || '',
            dni: raw.dni || raw.dniCuit || '',
            dniCuit: raw.dniCuit || raw.dni || '',
            email: raw.email || ''
        };
    }
    return {
        fullName: inst?.customerName || 'Sin cliente',
        firstName: '',
        lastName: '',
        phone: inst?.customerPhone || '',
        dni: '',
        email: ''
    };
}

export function resolveInstallmentVehicle(inst) {
    const raw = (inst?.vehicleId && typeof inst.vehicleId === 'object' ? inst.vehicleId : null)
        || (inst?.saleId?.vehicleId && typeof inst.saleId.vehicleId === 'object' ? inst.saleId.vehicleId : null);
    if (raw && (raw.brand || raw.name || raw.plateOrVin || raw._id)) {
        const base = [raw.brand, raw.name].filter(Boolean).join(' ').trim() || 'Vehículo';
        const label = [base, raw.year].filter(Boolean).join(' ').trim();
        return {
            _id: raw._id || undefined,
            brand: raw.brand || '',
            name: raw.name || '',
            year: raw.year || '',
            plateOrVin: raw.plateOrVin || '',
            color: raw.color || '',
            label
        };
    }
    return {
        brand: '',
        name: 'Sin vehículo',
        year: '',
        plateOrVin: '',
        color: '',
        label: 'Sin vehículo'
    };
}

export function buildInstallmentPlanProgressMap(activeInstallments = []) {
    const groups = new Map();
    for (const inst of activeInstallments) {
        if (!inst || inst.status === 'anulada') continue;
        const key = getInstallmentPlanKey(inst);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(inst);
    }

    const progressByKey = new Map();
    for (const [key, list] of groups.entries()) {
        const sorted = [...list].sort((a, b) => (Number(a.installmentNumber || 0) - Number(b.installmentNumber || 0)));
        const maxNum = sorted.reduce((acc, item) => Math.max(acc, Number(item.installmentNumber || 0)), 0);
        const declaredTotal = sorted.reduce((acc, item) => Math.max(
            acc,
            Number(item.monthlyPlanSize || 0),
            Number(item.totalInstallments || 0),
            Number(item.saleId?.financingDetails?.installmentsCount || 0),
            Number(item.saleId?.installmentsCount || 0)
        ), 0);
        const totalInstallments = Math.max(sorted.length, maxNum, declaredTotal, 1);

        let paidCount = 0;
        let firstUnpaidNumber = null;
        let lastPaidNumber = 0;
        for (const item of sorted) {
            const num = Number(item.installmentNumber || 1);
            if (isInstallmentFullyPaid(item)) {
                paidCount += 1;
                if (num > lastPaidNumber) lastPaidNumber = num;
            } else if (firstUnpaidNumber === null) {
                firstUnpaidNumber = num;
            }
        }

        const pendingCount = Math.max(0, totalInstallments - paidCount);
        const allPaid = firstUnpaidNumber === null && paidCount >= totalInstallments && paidCount > 0;
        const currentInstallmentNumber = allPaid
            ? Math.max(lastPaidNumber, totalInstallments)
            : (firstUnpaidNumber ?? Math.min(paidCount + 1, totalInstallments));

        progressByKey.set(key, {
            totalInstallments,
            paidCount,
            pendingCount,
            currentInstallmentNumber,
            lastPaidNumber,
            allPaid
        });
    }
    return progressByKey;
}

export function getInstallmentPlanProgress(inst, progressMap) {
    const num = Number(inst?.installmentNumber || 1);
    const key = getInstallmentPlanKey(inst);
    const stats = progressMap?.get(key);
    if (stats) {
        return {
            installmentNumber: num,
            ...stats
        };
    }
    const fallbackTotal = Math.max(
        num,
        Number(inst?.monthlyPlanSize || 0),
        Number(inst?.totalInstallments || 0),
        Number(inst?.saleId?.financingDetails?.installmentsCount || 0),
        Number(inst?.saleId?.installmentsCount || 0),
        1
    );
    const paid = isInstallmentFullyPaid(inst);
    return {
        installmentNumber: num,
        totalInstallments: fallbackTotal,
        paidCount: paid ? 1 : 0,
        pendingCount: Math.max(0, fallbackTotal - (paid ? 1 : 0)),
        currentInstallmentNumber: num,
        lastPaidNumber: paid ? num : 0,
        allPaid: paid && fallbackTotal <= 1
    };
}
