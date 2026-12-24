"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { getGalleryImageProps } from '../lib/cloudinaryUtils.js';
import { getVehicleInquiryMessage, getVehicleInquiryTitle, getVehicleWhatsappUrl } from '../lib/vehicleInquiry.js';

export function useVehicleInquiry(car) {
    const vehicleId = String(car?._id || car?.id || '');
    const photoUrl = car?.coverImage || car?.images?.[0] || '';
    const [photo, setPhoto] = useState(null);
    const [busy, setBusy] = useState(false);
    const [fallbackOpen, setFallbackOpen] = useState(false);
    const [reason, setReason] = useState('');
    const inFlight = useRef(false);
    const lastActivation = useRef(0);
    const lastChatActivation = useRef(0);
    const lastDownload = useRef(0);
    const vehicleTitle = getVehicleInquiryTitle(car);

    useEffect(() => {
        setFallbackOpen(false);
        setReason('');
        if (!vehicleId || !photoUrl) {
            setPhoto({ vehicleId, status: 'missing', file: null });
            return;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        let current = true;
        setPhoto({ vehicleId, status: 'loading', file: null });

        const preparePhoto = async () => {
            try {
                let source = getGalleryImageProps(photoUrl).src;
                const parsed = new URL(source, window.location.origin);
                // Deliver a JPEG of the same first photo for WhatsApp compatibility.
                if (parsed.hostname === 'res.cloudinary.com' && parsed.protocol === 'https:'
                    && parsed.pathname.includes('/image/upload/') && !parsed.pathname.includes('/s--') && !parsed.search) {
                    source = source.replace('/image/upload/', '/image/upload/f_jpg,q_85,w_1600,c_limit/');
                }
                const response = await fetch(source, { signal: controller.signal, mode: 'cors' });
                if (!response.ok) throw new Error('Photo unavailable');
                const blob = await response.blob();
                if (!blob.size || !/^image\/(jpeg|png|webp)$/.test(blob.type)) throw new Error('Unsupported photo');
                const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob.type];
                const name = (vehicleTitle || 'Vehiculo-AutoSporting').replace(/[<>:"/\\|?*\u0000-\u001F]/g, '').replace(/\s+/g, '-');
                const file = new File([blob], `${name}.${extension}`, { type: blob.type });
                if (current) setPhoto({ vehicleId, status: 'ready', file });
            } catch {
                if (current) setPhoto({ vehicleId, status: 'error', file: null });
            } finally {
                clearTimeout(timeout);
            }
        };
        preparePhoto();
        return () => { current = false; clearTimeout(timeout); controller.abort(); };
    }, [vehicleId, photoUrl, vehicleTitle]);

    const photoFile = photo?.vehicleId === vehicleId ? photo.file : null;
    const loadingPhoto = Boolean(photoUrl) && (!photo || photo.vehicleId !== vehicleId || photo.status === 'loading');

    const shareInquiry = useCallback(async () => {
        if (!car || loadingPhoto || inFlight.current || Date.now() - lastActivation.current < 2000) return;
        lastActivation.current = Date.now();
        let supported = false;
        try {
            supported = Boolean(photoFile && navigator.share && navigator.canShare?.({ files: [photoFile] }));
        } catch { /* Unsupported file sharing uses the visible manual flow. */ }

        if (!supported) {
            setReason(photoFile ? '' : photoUrl
                ? 'No pudimos preparar la foto. Podés abrirla, guardarla y adjuntarla en WhatsApp.'
                : 'Este vehículo todavía no tiene una foto disponible.');
            setFallbackOpen(true);
            return;
        }

        inFlight.current = true;
        setBusy(true);
        try {
            // Invoke directly from the click: awaiting a fetch here loses mobile activation.
            // No title/url fields or wa.me follow-up: share one file and one caption once.
            await navigator.share({ files: [photoFile], text: getVehicleInquiryMessage(car) });
        } catch (error) {
            if (error.name !== 'AbortError') {
                setReason('No se pudo abrir el panel para compartir.');
                setFallbackOpen(true);
            }
        } finally {
            lastActivation.current = Date.now();
            inFlight.current = false;
            setBusy(false);
        }
    }, [car, loadingPhoto, photoFile, photoUrl]);

    const openChat = useCallback(() => {
        if (!car || Date.now() - lastChatActivation.current < 2000) return;
        lastChatActivation.current = Date.now();
        window.open(getVehicleWhatsappUrl(car), '_blank', 'noopener,noreferrer');
    }, [car]);

    const downloadPhoto = useCallback(() => {
        if (!photoFile || Date.now() - lastDownload.current < 2000) return;
        lastDownload.current = Date.now();
        const url = URL.createObjectURL(photoFile);
        const link = document.createElement('a');
        link.href = url;
        link.download = photoFile.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, [photoFile]);

    return {
        shareInquiry, loadingPhoto, busy, fallbackOpen, closeFallback: () => setFallbackOpen(false),
        reason, photoFile, photoUrl, vehicleTitle, openChat, downloadPhoto
    };
}
