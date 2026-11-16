import { useCallback, useState } from 'react';
import { updateWallet, type Registration, type RegistrationStatus } from '../api';
import { hapticImpact, hapticNotify, useBackButton, useMainButton } from '../telegram';
import { looksLikeTonInput } from '../tonInput';

const LOGO = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

type Props = {
  registration: Registration;
  onClose?: () => void;
  onWalletUpdated?: (registration: Registration) => void;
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

export function Status({ registration, onClose, onWalletUpdated }: Props) {
  const [tonInput, setTonInput] = useState(registration.tonInput || registration.tonAddress || '');
  const [saving, setSaving] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [walletSaved, setWalletSaved] = useState('');

  const handleClose = useCallback(() => {
    hapticImpact('light');
    onClose?.();
    window.Telegram?.WebApp.close();
  }, [onClose]);

  const canSave =
    looksLikeTonInput(tonInput) &&
    tonInput.trim() !== (registration.tonInput || '').trim() &&
    !saving;

  const handleSaveWallet = useCallback(async () => {
    if (!looksLikeTonInput(tonInput) || saving) {
      hapticNotify('error');
      return;
    }
    setSaving(true);
    setWalletError('');
    setWalletSaved('');
    try {
      const result = await updateWallet(tonInput);
      if (!result.ok || !result.registration) {
        hapticNotify('error');
        setWalletError(result.message || 'Could not update your Gram wallet.');
        return;
      }
      hapticNotify('success');
      setTonInput(result.registration.tonInput || result.registration.tonAddress);
      setWalletSaved(result.unchanged ? 'This wallet is already saved.' : 'Gram wallet updated.');
      onWalletUpdated?.(result.registration);
    } catch {
      hapticNotify('error');
      setWalletError('Could not reach the SpinMi Earn server. Please try again in a moment.');
    } finally {
      setSaving(false);
    }
  }, [tonInput, saving, onWalletUpdated]);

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
  const resolved = registration.tonAddress;
  const entered = registration.tonInput;

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span className="active" />
      </div>
      <div className="brand">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={64} height={64} />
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
            <span>Gram wallet</span>
            <strong>{resolved || 'Not set'}</strong>
          </li>
          {entered && entered !== resolved && (
            <li>
              <span>Entered as</span>
              <strong>{entered}</strong>
            </li>
          )}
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
        {walletError && (
          <div className="error" role="alert">
            {walletError}
          </div>
        )}
        {walletSaved && (
          <div className="banner ok" role="status">
            {walletSaved}
          </div>
        )}
        <div className="field wallet-update">
          <label htmlFor="tonUpdate">Update Gram (TON) wallet</label>
          <input
            id="tonUpdate"
            autoComplete="off"
            spellCheck={false}
            value={tonInput}
            onChange={(e) => {
              setTonInput(e.target.value);
              setWalletSaved('');
              setWalletError('');
            }}
            placeholder="EQ… or name.ton"
          />
          <p className="muted">A TON address or a name like name.ton.</p>
        </div>
        <button type="button" className="local-btn" disabled={!canSave} onClick={() => void handleSaveWallet()}>
          {saving ? 'Saving…' : 'Update wallet'}
        </button>
      </div>
    </section>
  );
}
