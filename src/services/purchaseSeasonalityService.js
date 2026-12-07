// src/services/purchaseSeasonalityService.js
// Servicio de solo lectura para Estacionalidad en Evaluación de Compra (Intelligence 2.0 - Entrega 4).
// Reutiliza los modelos canónicos Car, Sale, CrmSettings, las reglas de ventas concretadas
// (CONCRETIZED_SALE_STATUSES) y el motor puro purchaseSeasonality.js.
// No escribe en BD, no realiza llamadas de red bloqueantes y mantiene las estimaciones fuera de Caja y Rentabilidad.

import CrmSettings from '../models/CrmSettings.js';
import { CONCRETIZED_SALE_STATUSES } from './tradeInChainService.js';
import { stockCurrency, stockStatus } from '../utils/inventoryStock.js';
import { normalizeCurrency } from '../utils/saleCommercial.js';
import { localDate } from './purchaseDecision.js';
import {
    evaluatePurchaseSeasonality,
    normalizeCondition,
    normalizeIsoDate,
    normalizeSegment
} from '../utils/purchaseSeasonality.js';

const EXCLUDED_CAR_STATUSES = new Set(['cancelado', 'anulado', 'eliminado']);
const vehicleLabel = (car) => [car?.brand, car?.name || car?.model, car?.year].filter(Boolean).join(' ') || 'Vehículo';

function parseDolarPublishedDate(config) {
    if (!config) return null;
    if (config.publishedAt && typeof config.publishedAt === 'string') {
        // Ámbito format: "09/10/2026 - 18:55" or ISO
        const dmy = config.publishedAt.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
        const iso = normalizeIsoDate(config.publishedAt);
        if (iso) return iso;
    }
    return normalizeIsoDate(config.lastFetchedAt);
}

async function loadStoredExternalIndicators(extraIndicators = []) {
    const indicators = [];
    try {
        const settings = await CrmSettings.collection.findOne(
            {},
            { projection: { dolarBlueConfig: 1, marketIndicatorSeries: 1 } }
        );

        const dolar = settings?.dolarBlueConfig;
        if (dolar && Number(dolar.rate) > 0) {
            const publishedAt = parseDolarPublishedDate(dolar);
            indicators.push({
                key: 'dolar_blue',
                label: 'Dólar Blue (venta)',
                value: Number(dolar.rate),
                unit: 'ARS / USD',
                referencePeriod: publishedAt ? publishedAt.slice(0, 7) : null,
                publishedAt,
                source: dolar.source || 'Ámbito Financiero',
                geographicScope: 'Nacional',
                vehicleSegmentScope: 'macro',
                summary: `Cotización registrada: ARS ${Number(dolar.rate).toLocaleString('es-AR')} por USD.`
            });
        }

        if (Array.isArray(settings?.marketIndicatorSeries)) {
            for (const item of settings.marketIndicatorSeries) {
                if (item && typeof item === 'object') {
                    indicators.push(item);
                }
            }
        }
    } catch {
        // Non-blocking: if CrmSettings is unavailable, missing series will be explicitly reported.
    }

    if (Array.isArray(extraIndicators)) {
        for (const item of extraIndicators) {
            if (item && typeof item === 'object') indicators.push(item);
        }
    }

    return indicators;
}

/**
 * Loads CRM cars & concretized sales as of evaluationDate (strictly read-only)
 * and evaluates seasonality for the target purchase cohort.
 */
export async function getPurchaseSeasonality({
    Car,
    Sale,
    query = {},
    externalIndicators = []
}) {
    const evaluationDate = query.evaluationDate
        ? normalizeIsoDate(query.evaluationDate)
        : localDate(new Date());
    if (!evaluationDate) {
        throw new RangeError('Fecha de evaluación inválida. Usá formato AAAA-MM-DD.');
    }

    const currency = normalizeCurrency(query.currency || 'ARS');
    const condition = normalizeCondition(query.condition || 'Usado');
    const brand = typeof query.brand === 'string' ? query.brand.trim().slice(0, 80) : '';
    const model = typeof query.model === 'string' ? query.model.trim().slice(0, 80) : '';

    let segment = query.segment || query.vehicleType || '';
    if (!segment && brand && model) {
        const escapedBrand = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const escapedModel = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const sample = await Car.findOne({
            brand: new RegExp('^' + escapedBrand + '$', 'i'),
            name: new RegExp(escapedModel, 'i')
        }).select('vehicleType').lean();
        if (sample?.vehicleType) segment = sample.vehicleType;
    }
    const normalizedSegment = normalizeSegment(segment || 'Auto');

    const manualRotationDays = query.manualRotationDays !== undefined && query.manualRotationDays !== null && String(query.manualRotationDays).trim() !== ''
        ? Number(query.manualRotationDays)
        : null;

    const [cars, concretizedSales, storedIndicators] = await Promise.all([
        Car.find({})
            .select('_id brand name year vehicleType condition currency purchaseCurrency price status sold soldAt createdAt tradeInOrigin consignedBy consignador agencyOwned')
            .lean(),
        Sale.find({
            status: { $in: CONCRETIZED_SALE_STATUSES },
            vehicleId: { $ne: null }
        })
            .select('_id vehicleId status saleDate salePrice saleCurrency paymentMethod tradeIns')
            .sort({ saleDate: 1 })
            .lean(),
        loadStoredExternalIndicators(externalIndicators)
    ]);

    // Map earliest concretized sale per vehicleId (in case of multiple rows)
    const saleByVehicleId = new Map();
    for (const sale of concretizedSales) {
        const vid = String(sale.vehicleId);
        if (!saleByVehicleId.has(vid)) {
            saleByVehicleId.set(vid, sale);
        }
    }

    const linkedCarIdsFromTradeIns = new Set();
    const closedSales = [];
    const openUnits = [];

    for (const car of cars) {
        const st = stockStatus(car);
        if (EXCLUDED_CAR_STATUSES.has(st)) continue;
        // Keep consignment third-party cars out of own purchase cohort
        if (car.consignedBy || car.consignador) continue;

        const carId = String(car._id);
        const carSale = saleByVehicleId.get(carId) || null;
        const intakeDate = normalizeIsoDate(car.createdAt || car.tradeInOrigin?.linkedAt);
        if (!intakeDate) continue;

        const carSegment = normalizeSegment(car.vehicleType || 'Auto');
        const carCondition = normalizeCondition(car.condition || 'Usado');
        const carCurrency = normalizeCurrency(
            carSale?.saleCurrency
            || stockCurrency(car.currency)
            || stockCurrency(car.purchaseCurrency)
            || 'ARS'
        );
        const isTradeInOrigin = Boolean(car.tradeInOrigin?.saleId);

        if (carSale && carSale.saleDate) {
            const saleDate = normalizeIsoDate(carSale.saleDate);
            if (Array.isArray(carSale.tradeIns)) {
                for (const ti of carSale.tradeIns) {
                    if (ti?.linkedStockCarId) linkedCarIdsFromTradeIns.add(String(ti.linkedStockCarId));
                }
            }
            closedSales.push({
                carId,
                saleId: String(carSale._id),
                label: vehicleLabel(car),
                segment: carSegment,
                condition: carCondition,
                currency: carCurrency,
                intakeDate,
                saleDate,
                salePrice: Number(carSale.salePrice) || null,
                paymentMethod: carSale.paymentMethod || 'contado',
                isTradeInOrigin,
                hasTradeIn: Array.isArray(carSale.tradeIns) && carSale.tradeIns.length > 0
            });
        } else if (car.sold && car.soldAt) {
            closedSales.push({
                carId,
                saleId: null,
                label: vehicleLabel(car),
                segment: carSegment,
                condition: carCondition,
                currency: carCurrency,
                intakeDate,
                saleDate: normalizeIsoDate(car.soldAt),
                salePrice: Number(car.price) || null,
                paymentMethod: 'contado',
                isTradeInOrigin,
                hasTradeIn: false
            });
        } else {
            openUnits.push({
                carId,
                label: vehicleLabel(car),
                segment: carSegment,
                condition: carCondition,
                currency: carCurrency,
                status: car.status || 'Disponible',
                intakeDate,
                isTradeInOrigin
            });
        }
    }

    // Edge case: if a concretized trade-in sale recorded an incoming vehicle that hasn't been linked to a Car doc yet,
    // count that pending incoming vehicle as an open unit according to its real state (received on saleDate, not yet resold).
    const existingCarIds = new Set(cars.map(c => String(c._id)));
    const carsByOriginSale = new Set(cars.filter(c => c.tradeInOrigin?.saleId).map(c => String(c.tradeInOrigin.saleId)));
    for (const sale of concretizedSales) {
        const saleDate = normalizeIsoDate(sale.saleDate);
        if (!saleDate || saleDate > evaluationDate) continue;
        if (!Array.isArray(sale.tradeIns) || sale.tradeIns.length === 0) continue;
        if (carsByOriginSale.has(String(sale._id))) continue;
        for (let idx = 0; idx < sale.tradeIns.length; idx++) {
            const ti = sale.tradeIns[idx];
            if (ti?.linkedStockCarId && existingCarIds.has(String(ti.linkedStockCarId))) continue;
            if (ti?.shouldEnterStock === false) continue;
            const tiIntake = normalizeIsoDate(ti?.receivedAt || sale.saleDate);
            if (!tiIntake || tiIntake > evaluationDate) continue;
            openUnits.push({
                carId: `tradein-${sale._id}-${idx}`,
                label: [ti?.brand, ti?.model, ti?.year].filter(Boolean).join(' ') || 'Permuta pendiente de ingreso',
                segment: normalizeSegment(ti?.vehicleType || normalizedSegment),
                condition: 'Usado',
                currency: normalizeCurrency(ti?.currency || sale.saleCurrency || currency),
                status: 'Permuta recibida (reventa pendiente)',
                intakeDate: tiIntake,
                isTradeInOrigin: true
            });
        }
    }

    return evaluatePurchaseSeasonality({
        evaluationDate,
        segment: normalizedSegment,
        currency,
        condition,
        brand,
        model,
        manualRotationDays,
        closedSales,
        openUnits,
        externalIndicators: storedIndicators
    });
}
