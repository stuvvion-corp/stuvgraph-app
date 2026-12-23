import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import type { FlashToast } from '@/types/ui';

export function useFlashToast(): void {
    useEffect(() => {
        return router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const data = flash?.toast as FlashToast | undefined;

            if (!data) {
                return;
            }

            // Algunas pantallas avisan por su cuenta al terminar: en ese caso no se repite.
            const shown = toast.getHistory().length;
            setTimeout(() => {
                if (data.type === 'success' && toast.getHistory().length > shown) return;
                toast[data.type](data.message);
            });
        });
    }, []);
}
