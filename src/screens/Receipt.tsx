import { useCallback, useState } from 'react';
import { updateWallet, type Registration, type RegistrationStatus } from '../api';
import { hapticNotify } from '../telegram';
import { displayTonAddress, shortenWallet } from '../tonDisplay';
import { looksLikeTonInput } from '../tonInput';
import { formatUtc } from '../time';

type Props = {
  registration: Registration;
  onWalletUpdated?: (registration: Registration) => void;
  showWalletUpdate?: boolean;
};

function statusLabel(status: RegistrationStatus): string {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  return 'Pending';
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function Receipt({ registration, onWalletUpdated, showWalletUpdate = true }: Props) {
  const [tonInput, setTonInput] = useState(registration.tonInput || registration.tonAddress || '');
  const [saving, setSaving] = useState(false);
  const [walletError, setWalletError] = useState('');
  const [walletSaved, setWalletSaved] = useState('');
  const [copied, setCopied] = useState(false);

  const status = registration.status ?? 'pending';
  const username = registration.username || registration.tgUsername;
  const resolved = registration.tonAddressFriendly || displayTonAddress(registration.tonAddress);
  const entered = registration.tonInput;
  const showEntered = Boolean(entered && entered !== registration.tonAddress && entered !== resolved);

  const canSave =
    looksLikeTonInput(tonInput) &&
    tonInput.trim() !== (registration.tonInput || '').trim() &&
    !saving;

  const handleCopy = useCallback(async () => {
    if (!resolved) return;
    const ok = await copyText(resolved);
    if (ok) {
      hapticNotify('success');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      hapticNotify('error');
    }
  }, [resolved]);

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

  return (
    <div className="receipt">
      <div className="receipt-head">
        <h2>Your registration</h2>
        <span className={`status-pill ${status}`}>{statusLabel(status)}</span>
      </div>
      <dl className="receipt-rows">
        <div className="receipt-row">
          <dt>Name</dt>
          <dd>{registration.fullName}</dd>
        </div>
        <div className="receipt-row">
          <dt>Username</dt>
          <dd>{username ? `@${username.replace(/^@/, '')}` : 'Not set'}</dd>
        </div>
        <div className="receipt-row">
          <dt>Telegram ID</dt>
          <dd>{registration.telegramId}</dd>
        </div>
        <div className="receipt-row stacked">
          <dt>Gram wallet</dt>
          <dd>
            {resolved ? (
              <div className="wallet-line">
                <code title={resolved}>{shortenWallet(resolved)}</code>
                <button type="button" className="copy-btn" onClick={() => void handleCopy()}>
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : (
              'Not set'
            )}
          </dd>
        </div>
        {showEntered && (
          <div className="receipt-row stacked">
            <dt>Entered as</dt>
            <dd>{entered}</dd>
          </div>
        )}
        <div className="receipt-row">
          <dt>Submitted</dt>
          <dd>{formatUtc(registration.acceptedAt)}</dd>
        </div>
        {registration.decidedAt && status !== 'pending' && (
          <div className="receipt-row">
            <dt>Decided</dt>
            <dd>{formatUtc(registration.decidedAt)}</dd>
          </div>
        )}
      </dl>

      {showWalletUpdate && (
        <>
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
              placeholder="TON address or DNS"
            />
            <p className="muted">TON address or DNS</p>
          </div>
          <button type="button" className="local-btn" disabled={!canSave} onClick={() => void handleSaveWallet()}>
            {saving ? 'Saving…' : 'Update wallet'}
          </button>
        </>
      )}
    </div>
  );
}
