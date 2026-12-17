// A one-month exception never changes the recurring base or the two-month floor.
export function monthlyBase(rule, period) {
    let current;
    for (const entry of rule.amountHistory || []) {
        if (entry.period <= period && (!current || entry.period > current.period)) current = entry;
    }
    return current?.amount ?? rule.amount;
}

export function setMonthlyBase(rule, period, amount) {
    if (period < rule.startPeriod) throw new Error('La vigencia es anterior al inicio del gasto.');
    const history = (rule.amountHistory || []).filter(entry => entry.period !== period);
    if (!history.length && period > rule.startPeriod) history.push({ period: rule.startPeriod, amount: rule.amount });
    history.push({ period, amount });
    rule.amountHistory = history.sort((a, b) => a.period.localeCompare(b.period));
    rule.amount = rule.amountHistory.at(-1).amount;
    for (const item of rule.instances) {
        if (item.period >= period && item.status === 'pendiente' && !item.isModified) {
            item.amount = monthlyBase(rule, item.period);
        }
    }
}

export function reserveForPeriod(rules, period, currency) {
    const cents = rules.reduce((total, rule) => rule.isActive && rule.currency === currency &&
        (!rule.startPeriod || rule.startPeriod <= period) ? total + Math.round(monthlyBase(rule, period) * 100) : total, 0);
    return cents * 2 / 100;
}
