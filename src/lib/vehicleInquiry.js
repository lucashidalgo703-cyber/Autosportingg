import { normalizeBrand } from './formatters.js';

export const AGENCY_WHATSAPP_NUMBER = '5492974045378';

const cleanText = value => String(value ?? '').replace(/\s+/g, ' ').trim();

export function getVehicleInquiryTitle(car) {
    const originalBrand = cleanText(car?.brand);
    const brand = normalizeBrand(originalBrand);
    let model = cleanText(car?.name);

    // Remove only a complete leading brand, never text inside a model name.
    for (const prefix of [brand, originalBrand].filter(Boolean)) {
        const lowerModel = model.toLowerCase();
        const lowerPrefix = prefix.toLowerCase();
        if (lowerModel === lowerPrefix || lowerModel.startsWith(lowerPrefix + ' ')) {
            model = model.slice(prefix.length).trim();
            break;
        }
    }

    const title = [brand, model].filter(Boolean).join(' ');
    const year = cleanText(car?.year);
    return !year || title === year || title.endsWith(' ' + year)
        ? title
        : [title, year].filter(Boolean).join(' ');
}

export function getVehicleInquiryMessage(car) {
    const vehicleUrl = `https://autosportingg.com/auto/${encodeURIComponent(car?._id || car?.id)}`;
    return `Hola AutoSporting, estoy interesado en el ${getVehicleInquiryTitle(car)}\n\n${vehicleUrl}`;
}

export function getVehicleWhatsappUrl(car) {
    return `https://wa.me/${AGENCY_WHATSAPP_NUMBER}?text=${encodeURIComponent(getVehicleInquiryMessage(car))}`;
}
