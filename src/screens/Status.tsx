import { useCallback } from 'react';
import type { Registration } from '../api';
import { hapticImpact, useBackButton, useMainButton } from '../telegram';

const LOGO = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

type Props = {
  registration: Registration;
  onClose?: () => void;
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  }).format(date);
}

export function Status({ registration, onClose }: Props) {
  const handleClose = useCallback(() => {
    hapticImpact('light');
    onClose?.();
    window.Telegram?.WebApp.close();
  }, [onClose]);

  useMainButton({
    text: 'Done',
    visible: true,
    enabled: true,
    onClick: handleClose,
  });
  useBackButton({ visible: false, onClick: () => undefined });

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span />
        <span className="active" />
      </div>
      <div className="brand">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={84} height={84} />
        <p className="eyebrow">You&apos;re in</p>
        <h1>You&apos;re registered.</h1>
        <p className="lede">Your SpinMi Earn profile is saved.</p>
      </div>
      <div className="card">
        <h2>Your registration</h2>
        <ul className="status-list">
          <li>
            <span>Name</span>
            <strong>{registration.fullName}</strong>
          </li>
          <li>
            <span>Username</span>
            <strong>@{registration.username}</strong>
          </li>
          <li>
            <span>Telegram ID</span>
            <strong>{registration.telegramId}</strong>
          </li>
          <li>
            <span>Accepted</span>
            <strong>{formatDate(registration.acceptedAt)} WAT</strong>
          </li>
        </ul>
        <div className="coming-soon">
          <strong>Earning tasks coming soon</strong>
          <p className="muted">
            Reward types, amounts, and how to earn will be announced here and on official SpinMi
            channels.
          </p>
        </div>
      </div>
    </section>
  );
}
