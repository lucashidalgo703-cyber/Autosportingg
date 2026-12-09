// Shared by the API and account selectors: real expense funding sources.
export const EXPENSE_ACCOUNT_NAME_REGEX = /^\s*(?:autosport(?:ing)?(?:[\s.]*s[\s.]*r[\s.]*l\.?)?|efectivo)(?:[\s/_-]+(?:ars|usd))?\s*$/i;

export function isExpenseAccount(account, currency) {
    if (!account || account.isActive === false || (currency && account.currency !== currency)) return false;
    const name = String(account.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return EXPENSE_ACCOUNT_NAME_REGEX.test(name);
}

export function getExpenseAccounts(accounts = [], currency) {
    return accounts.filter(account => isExpenseAccount(account, currency));
}
