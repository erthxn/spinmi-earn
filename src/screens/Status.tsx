import { useCallback } from 'react';
import type { Registration, RegistrationStatus } from '../api';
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

function heading(status: RegistrationStatus): { eyebrow: string; title: string; lede: string } {
  if (status === 'approved') {
    return {
      eyebrow: "You're in",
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
    lede: 'Your sign-up is pending approval. Rewards go live instantly once you are approved.',
  };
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

  const status = registration.status ?? 'pending';
  const copy = heading(status);
  const username = registration.username || registration.tgUsername;

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span className="active" />
      </div>
      <div className="brand">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={84} height={84} />
        <p className="eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}</h1>
        <p className="lede">{copy.lede}</p>
        <span className={`status-pill ${status}`}>
          {status === 'approved' ? 'Approved' : status === 'rejected' ? 'Rejected' : 'Pending'}
        </span>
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
            <strong>{username ? `@${username.replace(/^@/, '')}` : 'Not set'}</strong>
          </li>
          <li>
            <span>Telegram ID</span>
            <strong>{registration.telegramId}</strong>
          </li>
          <li>
            <span>Submitted</span>
            <strong>{formatDate(registration.acceptedAt)} WAT</strong>
          </li>
          {registration.decidedAt && status !== 'pending' && (
            <li>
              <span>Decided</span>
              <strong>{formatDate(registration.decidedAt)} WAT</strong>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
