const cents = amount => amount * 100;
const vehicle = (id, name, purchase, sale, rotation) => ({
    id, name, currency: 'ARS', asked: cents(purchase), negotiated: cents(purchase), directCosts: 0,
    ownBasisPoints: 10000, rotation,
    sale: { conservative: cents(sale - 1000000), base: cents(sale), favorable: cents(sale + 1000000) }
});

export const atlasPlanningFixture = {
    source: 'fictitious',
    start: '2026-11-29',
    provider: 'Proveedor de ejemplo',
    location: 'Trelew',
    balances: { ARS: { usable: cents(80000000), floor: cents(25000000) }, USD: { usable: cents(12000), floor: cents(5000) } },
    vehicles: [
        vehicle('A', 'Unidad A', 18000000, 22000000, 30),
        vehicle('B', 'Unidad B', 22000000, 27000000, 75),
        vehicle('C', 'Unidad C', 15000000, 19000000, 45)
    ],
    sharedCosts: [
        { label: 'Transporte', amount: cents(1500000), method: 'equal' },
        { label: 'Preparación', amount: cents(900000), method: 'value' }
    ],
    events: [
        { id: 'cuota:nov:1', sourceId: 'cuota:1', label: 'Cuota de cliente', category: 'Cuotas',
            direction: 'in', currency: 'ARS', date: '2026-12-02', amount: cents(10000000), status: 'previsto',
            settled: [{ movementId: 'caja:ficticia:1', amount: cents(4000000), date: '2026-11-27' }] },
        { id: 'servicios:dec', sourceId: 'gasto:servicios', label: 'Servicios de diciembre', category: 'Gastos fijos',
            direction: 'out', currency: 'ARS', date: '2026-12-04', amount: cents(3000000), status: 'pendiente', committed: true },
        { id: 'proveedor:1', sourceId: 'compra:1', label: 'Pago a proveedor', category: 'Proveedores',
            direction: 'out', currency: 'ARS', date: '2026-12-11', amount: cents(8500000), status: 'confirmado', committed: true },
        { id: 'cuota:dec:2', sourceId: 'cuota:2', label: 'Cuota confirmada', category: 'Cuotas',
            direction: 'in', currency: 'ARS', date: '2026-12-21', amount: cents(6200000), status: 'confirmado' },
        { id: 'seguro:dec', sourceId: 'gasto:seguro', label: 'Seguro de traslado', category: 'Gastos fijos',
            direction: 'out', currency: 'USD', date: '2026-12-07', amount: cents(1200), status: 'confirmado' },
        { id: 'cuota:jan:1', sourceId: 'cuota:3', label: 'Cobro previsto en dólares', category: 'Cuotas',
            direction: 'in', currency: 'USD', date: '2027-01-10', amount: cents(3000), status: 'previsto' }
    ]
};
