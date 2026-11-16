import { useCallback } from 'react';
import { ActionBar } from '../ActionBar';
import type { Registration } from '../api';
import { Receipt } from './Receipt';
import { hapticImpact, useBackButton, useNativeBottomButtonsHidden } from '../telegram';

const LOGO = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

type Props = {
  registration: Registration;
  onClose?: () => void;
  onWalletUpdated?: (registration: Registration) => void;
};

function heading(status: Registration['status']): { eyebrow: string; title: string; lede: string } {
  if (status === 'approved') {
    return {
      eyebrow: 'SpinMi Earn',
      title: "You're approved.",
      lede: 'Rewards are live.',
    };
  }
  if (status === 'rejected') {
    return {
      eyebrow: 'SpinMi Earn',
      title: 'Sign-up not approved.',
      lede: 'Your SpinMi Earn sign-up was not approved.',
    };
  }
  return {
    eyebrow: 'SpinMi Earn',
    title: 'Sign-up received.',
    lede: 'Your sign-up is pending approval.',
  };
}

export function Status({ registration, onClose, onWalletUpdated }: Props) {
  const handleClose = useCallback(() => {
    hapticImpact('light');
    onClose?.();
    window.Telegram?.WebApp.close();
  }, [onClose]);

  useNativeBottomButtonsHidden();
  useBackButton({ visible: false, onClick: () => undefined });

  const status = registration.status ?? 'pending';
  const copy = heading(status);

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span className="active" />
      </div>
      <div className="brand heading-block">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={84} height={84} />
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>
        <p className="lede">{copy.lede}</p>
      </div>
      <Receipt registration={registration} onWalletUpdated={onWalletUpdated} showWalletUpdate={false} />
      <ActionBar primary="Done" onPrimary={handleClose} />
    </section>
  );
}
