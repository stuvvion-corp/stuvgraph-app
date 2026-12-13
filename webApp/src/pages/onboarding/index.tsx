import { useState } from 'react';
import Frame from '@/components/onboarding/frame';
import BusinessStep from '@/components/onboarding/business-step';
import WorkspaceStep from '@/components/onboarding/workspace-step';
import type { Props } from '@/types';

export default function Onboarding({ team, businessTypes, projectTypes, templates }: Props) {
    const [step, setStep] = useState(0);
    const [maxStep, setMaxStep] = useState(0);
    const [name, setName] = useState(team.name ?? '');

    const go = (n: number) => {
        setStep(n);
        setMaxStep((m) => Math.max(m, n));
        document.getElementById('onboarding-main')?.scrollTo({ top: 0, behavior: 'smooth' });
    };

    return (
        <Frame step={step} maxStep={maxStep} onJump={(i) => i <= maxStep && go(i)}>
            {step === 0 && <WorkspaceStep name={name} setName={setName} onNext={() => go(1)} />}

            {step === 1 && (
                <BusinessStep
                    team={team}
                    name={name}
                    templates={templates}
                    businessTypes={businessTypes}
                    projectTypes={projectTypes}
                    onBack={() => go(0)}
                    onDone={() => {
                        /* el servidor completa el asistente y redirige al panel */
                    }}
                />
            )}
        </Frame>
    );
}
