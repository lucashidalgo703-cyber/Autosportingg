import assert from 'node:assert/strict';
import { remainingAppliedDeposit, saleDepositSummary } from '../src/utils/collectionDestination.js';

const sale = { _id: 'sale-1', reservationId: 'reservation-1', saleCurrency: 'ARS',
    depositAppliedAmount: 12000, depositAppliedCurrency: 'USD', exchangeRate: 1300 };
const deposit = (amount, extra = {}) => ({ saleId: sale._id, reservationId: sale.reservationId,
    type: 'Ingreso', status: 'activo', currency: 'USD', paymentDestination: 'deposit', amount, ...extra });
const check = (transactions, expected) => assert.deepEqual(saleDepositSummary(sale, transactions), {
    appliedDeposit: 15600000, remainingAppliedDeposit: 15600000, foreignDepositCollections: 0,
    remainingOriginalAmount: 12000, missingExchangeRate: false, ...expected
});

check([], {});
check([deposit(12000)], { remainingAppliedDeposit: 0, foreignDepositCollections: 15600000, remainingOriginalAmount: 0 });
check([deposit(6000)], { remainingAppliedDeposit: 7800000, foreignDepositCollections: 7800000, remainingOriginalAmount: 6000 });
check([deposit(7800000, { currency: 'ARS' })], { remainingAppliedDeposit: 7800000, remainingOriginalAmount: 6000 });
check([deposit(3000), deposit(3900000, { currency: 'ARS' })], {
    remainingAppliedDeposit: 7800000, foreignDepositCollections: 3900000, remainingOriginalAmount: 6000
});
check([deposit(14000)], { remainingAppliedDeposit: 0, foreignDepositCollections: 18200000, remainingOriginalAmount: 0 });

// Only active deposit income consumes the implicit delivery. Procedure
// collections, unrelated payments and other operations do not consume it.
check([
    deposit(12000, { status: 'anulado' }),
    deposit(12000, { status: 'pendiente' }), deposit(12000, { paymentDestination: 'gestoria' }),
    deposit(12000, { paymentDestination: 'purchase' }), deposit(12000, { saleId: 'other-sale' }),
    deposit(12000, { reservationId: 'other-reservation' }), deposit(-12000)
], {});
check([deposit(12000), deposit(2000, { type: 'Egreso' })], {
    remainingAppliedDeposit: 0, foreignDepositCollections: 13000000, remainingOriginalAmount: 0
});
check([deposit(12000), deposit(2000, { type: 'Egreso', status: 'anulado' })], {
    remainingAppliedDeposit: 0, foreignDepositCollections: 15600000, remainingOriginalAmount: 0
});
check([deposit(2000, { type: 'Egreso', status: 'Completado' })], {
    foreignDepositCollections: -2600000
});
check([deposit(6000, { status: 'Completado', paymentDestination: undefined, source: 'reserva' })], {
    remainingAppliedDeposit: 7800000, foreignDepositCollections: 7800000, remainingOriginalAmount: 6000
});
check([deposit(6000, { paymentDestination: undefined, concept: 'Seña de operación' })], {
    remainingAppliedDeposit: 7800000, foreignDepositCollections: 7800000, remainingOriginalAmount: 6000
});

const transactions = [deposit(6000), deposit(1000, { paymentDestination: 'gestoria' })];
const before = JSON.stringify({ sale, transactions });
saleDepositSummary(sale, transactions);
assert.equal(JSON.stringify({ sale, transactions }), before, 'never mutates money movements or their currency');

assert.deepEqual(saleDepositSummary({ ...sale, exchangeRate: undefined }, [deposit(6000)]), {
    appliedDeposit: null, remainingAppliedDeposit: null, foreignDepositCollections: null,
    remainingOriginalAmount: 6000, missingExchangeRate: true
});
assert.deepEqual(saleDepositSummary({ ...sale, exchangeRate: undefined }, [deposit(7800000, { currency: 'ARS' })]), {
    appliedDeposit: null, remainingAppliedDeposit: null, foreignDepositCollections: 0,
    remainingOriginalAmount: null, missingExchangeRate: true
});
assert.deepEqual(saleDepositSummary({ ...sale, saleCurrency: 'USD', exchangeRate: undefined }, [deposit(6000)]), {
    appliedDeposit: 12000, remainingAppliedDeposit: 6000, foreignDepositCollections: 0,
    remainingOriginalAmount: 6000, missingExchangeRate: false
});
assert.deepEqual(saleDepositSummary({ ...sale, saleCurrency: 'USD', depositAppliedCurrency: 'ARS', depositAppliedAmount: 0, exchangeRate: undefined }, [deposit(100)]), {
    appliedDeposit: 0, remainingAppliedDeposit: 0, foreignDepositCollections: 0,
    remainingOriginalAmount: 0, missingExchangeRate: false
}, 'a zero implicit deposit does not require conversion of same-currency recorded collections');
assert.deepEqual(saleDepositSummary({ ...sale, saleCurrency: 'USD', depositAppliedCurrency: 'ARS', depositAppliedAmount: 15600000 }, [deposit(7800000, { currency: 'ARS' })]), {
    appliedDeposit: 12000, remainingAppliedDeposit: 6000, foreignDepositCollections: 6000,
    remainingOriginalAmount: 7800000, missingExchangeRate: false
});

// Extending the commercial summary does not change callers in treasury.
assert.equal(remainingAppliedDeposit(sale, [deposit(6000)]), 0);
assert.equal(remainingAppliedDeposit({ ...sale, saleCurrency: 'USD' }, [deposit(6000)]), 6000);
console.log('saleDepositSummary: OK');
