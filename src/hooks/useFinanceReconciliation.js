import { useCallback, useState } from 'react';
import { parseResponseSafe } from '../utils/apiHelper';

const MAX_RAW_IMAGE_BYTES = 2.2 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 2000;

function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = (error) => reject(error);
    });
}

async function prepareScreenshotPayload(file) {
    const dataUrl = await readFileAsDataUrl(file);
    const mimeType = file.type || 'image/png';

    if (file.size <= MAX_RAW_IMAGE_BYTES || typeof window === 'undefined') {
        const [, base64 = ''] = dataUrl.split(',');
        return { fileName: file.name, mimeType, base64, previewUrl: dataUrl };
    }

    // Light high-clarity downscale only when a screenshot exceeds 2.2MB
    try {
        const img = await new Promise((resolve, reject) => {
            const element = new Image();
            element.onload = () => resolve(element);
            element.onerror = reject;
            element.src = dataUrl;
        });

        const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const compressedUrl = canvas.toDataURL('image/jpeg', 0.88);
        const [, base64 = ''] = compressedUrl.split(',');
        return { fileName: file.name, mimeType: 'image/jpeg', base64, previewUrl: compressedUrl };
    } catch {
        const [, base64 = ''] = dataUrl.split(',');
        return { fileName: file.name, mimeType, base64, previewUrl: dataUrl };
    }
}

export function useFinanceReconciliation() {
    const [loading, setLoading] = useState(false);

    const uploadReconciliation = useCallback(async ({ accountId, file, fileName }) => {
        setLoading(true);
        try {
            const dataUrl = await readFileAsDataUrl(file);
            const base64Csv = dataUrl.split(',')[1];

            const res = await fetch('/api/admin/finance/reconciliation/upload', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ accountId, base64Csv, fileName })
            });
            return await parseResponseSafe(res);
        } finally {
            setLoading(false);
        }
    }, []);

    const uploadScreenshots = useCallback(async ({ accountId, files, reconciliationId = null }) => {
        setLoading(true);
        try {
            const fileList = Array.from(files || []);
            const prepared = await Promise.all(fileList.map(prepareScreenshotPayload));
            const images = prepared.map(({ fileName, mimeType, base64 }) => ({ fileName, mimeType, base64 }));
            const previews = prepared.map(({ fileName, previewUrl }) => ({ fileName, previewUrl }));

            const res = await fetch('/api/admin/finance/reconciliation/upload-screenshots', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    accountId,
                    ...(reconciliationId ? { reconciliationId } : {}),
                    images
                })
            });
            const reconciliation = await parseResponseSafe(res);
            return { reconciliation, previews };
        } finally {
            setLoading(false);
        }
    }, []);

    const fetchReconciliation = useCallback(async (id) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/finance/reconciliation/${id}`, {
                headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
            });
            return await parseResponseSafe(res);
        } finally {
            setLoading(false);
        }
    }, []);

    const confirmReconciliation = useCallback(async (id, decisions) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/admin/finance/reconciliation/${id}/confirm`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ decisions })
            });
            return await parseResponseSafe(res);
        } finally {
            setLoading(false);
        }
    }, []);

    return {
        uploadReconciliation,
        uploadScreenshots,
        fetchReconciliation,
        confirmReconciliation,
        loading
    };
}
