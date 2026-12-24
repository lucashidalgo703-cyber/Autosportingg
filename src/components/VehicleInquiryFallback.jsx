"use client";

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Download, ImageOff, MessageCircle, X } from 'lucide-react';

export default function VehicleInquiryFallback({
    open,
    onClose,
    onDownloadPhoto,
    onOpenChat,
    photoAvailable,
    photoUrl,
    vehicleTitle,
    reason
}) {
    const dialogRef = useRef(null);
    const closeButtonRef = useRef(null);
    const onCloseRef = useRef(onClose);
    const titleId = useId();
    const descriptionId = useId();
    const reasonText = typeof reason === 'string'
        ? reason.trim()
        : (typeof reason?.message === 'string' ? reason.message.trim() : '');

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        if (!open) return;

        const previouslyFocused = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const focusableElements = () => Array.from(dialogRef.current?.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) || []).filter(element => !element.hasAttribute('disabled') && element.tabIndex >= 0 && element.getClientRects().length > 0);

        const focusFirst = () => {
            const first = focusableElements()[0] || dialogRef.current;
            first?.focus({ preventScroll: true });
        };

        const handleKeyDown = event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                onCloseRef.current?.();
                return;
            }
            if (event.key !== 'Tab') return;

            const elements = focusableElements();
            const first = elements[0];
            const last = elements[elements.length - 1];
            const active = document.activeElement;
            if (!first) {
                event.preventDefault();
                dialogRef.current?.focus({ preventScroll: true });
            } else if (event.shiftKey && (active === first || !elements.includes(active))) {
                event.preventDefault();
                last.focus({ preventScroll: true });
            } else if (!event.shiftKey && (active === last || !elements.includes(active))) {
                event.preventDefault();
                first.focus({ preventScroll: true });
            }
        };

        const handleFocus = event => {
            if (dialogRef.current && !dialogRef.current.contains(event.target)) focusFirst();
        };

        document.addEventListener('keydown', handleKeyDown, true);
        document.addEventListener('focusin', handleFocus, true);
        closeButtonRef.current?.focus({ preventScroll: true });

        return () => {
            document.removeEventListener('keydown', handleKeyDown, true);
            document.removeEventListener('focusin', handleFocus, true);
            document.body.style.overflow = previousOverflow;
            if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
                previouslyFocused.focus({ preventScroll: true });
            }
        };
    }, [open]);

    if (!open || typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm sm:p-6"
            onClick={event => {
                if (event.target === event.currentTarget) onClose?.();
            }}
        >
            <section
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-[#171717] p-5 text-white shadow-2xl sm:p-6"
            >
                <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                        <h2 id={titleId} className="m-0 text-xl font-bold leading-tight text-white">Enviar consulta con foto</h2>
                        {vehicleTitle && <p className="mb-0 mt-2 text-sm leading-relaxed text-white/70">{vehicleTitle}</p>}
                    </div>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={onClose}
                        aria-label="Cerrar consulta con foto"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                        <X size={22} aria-hidden="true" />
                    </button>
                </div>

                {photoUrl ? (
                    <img
                        src={photoUrl}
                        alt={`Foto principal de ${vehicleTitle || 'este vehículo'}`}
                        className="mb-4 max-h-64 w-full rounded-xl bg-black object-contain"
                    />
                ) : (
                    <div className="mb-4 flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-6 text-center text-sm text-white/60">
                        <ImageOff size={28} aria-hidden="true" />
                        <span>No hay una foto disponible para mostrar de este vehículo.</span>
                    </div>
                )}

                <p id={descriptionId} className="mb-4 text-sm leading-relaxed text-white/80">
                    {reasonText || (photoAvailable
                        ? 'Este equipo no permite compartir la foto directamente. Descargala y adjuntala en el chat de AutoSporting.'
                        : 'La foto de este vehículo no está disponible para descargar. Podés abrir el chat de AutoSporting para consultar.')}
                </p>
                {reasonText && photoAvailable && (
                    <p className="mb-4 text-sm leading-relaxed text-white/70">
                        Descargá la foto y adjuntala en el chat de AutoSporting.
                    </p>
                )}

                <div className="flex flex-col gap-3">
                    <button
                        type="button"
                        onClick={onDownloadPhoto}
                        disabled={!photoAvailable}
                        className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#E63027] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#ce2921] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#171717] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <Download size={19} aria-hidden="true" />
                        Descargar foto
                    </button>
                    {photoUrl && !photoAvailable && (
                        <a
                            href={photoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-12 items-center justify-center rounded-xl border border-[#E63027]/70 px-4 py-3 text-center text-sm font-bold text-white transition-colors hover:bg-[#E63027]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                            Abrir foto para guardarla
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={onOpenChat}
                        className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-[#1fbe5b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#171717]"
                    >
                        <MessageCircle size={19} aria-hidden="true" />
                        Abrir chat de AutoSporting
                    </button>
                </div>
            </section>
        </div>,
        document.body
    );
}
