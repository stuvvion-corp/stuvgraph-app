import { useEffect } from 'react';
import '@/backend/controllers';
import { RouterProvider } from 'react-router-dom';
import { ConfirmProvider } from '@/components/confirm/confirm-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import { useFlashToast } from '@/hooks/use-flash-toast';
import { startIdleWatch } from '@/platform/idle';
import { router } from '@/platform/router';
import { startSession } from '@/platform/session';

initializeTheme();

export function App() {
    useFlashToast();
    useEffect(() => { startSession(); return startIdleWatch(); }, []);
    return (
        <ConfirmProvider>
            <TooltipProvider delayDuration={0}>
                <RouterProvider router={router} future={{ v7_startTransition: true }} />
                <Toaster />
            </TooltipProvider>
        </ConfirmProvider>
    );
}
