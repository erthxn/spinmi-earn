import { useCallback } from 'react';
import { ActionBar } from '../ActionBar';
import { hapticImpact, hapticNotify, useBackButton, useNativeBottomButtonsHidden } from '../telegram';

type Props = {
  acknowledged: boolean;
  onAcknowledgedChange: (value: boolean) => void;
  error?: string;
  submitting?: boolean;
  onBack: () => void;
  onAccept: () => void;
};

export function WhatYoullDo({
  acknowledged,
  onAcknowledgedChange,
  error,
  submitting,
  onBack,
  onAccept,
}: Props) {
  const canSubmit = acknowledged && !submitting;

  const handleSubmit = useCallback(() => {
    if (!canSubmit) {
      hapticNotify('warning');
      return;
    }
    hapticImpact('medium');
    onAccept();
  }, [canSubmit, onAccept]);

  const handleBack = useCallback(() => {
    hapticImpact('light');
    onBack();
  }, [onBack]);

  useNativeBottomButtonsHidden();
  useBackButton({ visible: true, onClick: handleBack });

  return (
    <section className="screen-long">
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span className="active" />
      </div>
      <div className="brand">
        <p className="eyebrow">Step 3 of 3</p>
        <h1>What you&apos;ll do</h1>
      </div>

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      <div className="card">
        <h2>The earn task</h2>
        <p>
          Make a Spin emoji with{' '}
          <a href="https://t.me/spinmibot" target="_blank" rel="noreferrer">
            @spinmibot
          </a>{' '}
          for a meme coin Telegram community (20K+ USD market cap) whose buybot has no animated emoji yet.
        </p>
        <p>
          Share it with the group admin so they add it to their buybot. Then submit two links in the app: the{' '}
          <strong>buybot message link</strong> in the group that shows your Spin emoji (proof it was added), and
          your <strong>Spin emoji link</strong>.
        </p>
        <p>
          You earn <strong>1.99 USD</strong> per successful emoji that is not farmed.
        </p>
        <p className="callout">
          Pay is instant but manual: each payout is approved first, then paid.
        </p>
      </div>

      <div className="card">
        <h2>What SpinMi provides</h2>
        <p>
          You do not deposit anything, and you do not buy download coins. SpinMi
          provides everything you need:
        </p>
        <ul>
          <li>Download coins</li>
          <li>Access to @spinmibot</li>
          <li>The tasks</li>
          <li>Payouts once approved</li>
        </ul>
      </div>

      <div className="card">
        <h2>Please confirm</h2>
        <ul>
          <li>SpinMi is not responsible for anything that happens to your Telegram account.</li>
          <li>You must complete the tasks yourself.</li>
          <li>You must not break Telegram&apos;s rules (Terms of Service).</li>
        </ul>
        <label className="check" style={{ marginTop: 14 }}>
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(e) => onAcknowledgedChange(e.target.checked)}
          />
          <span>I understand and agree.</span>
        </label>
      </div>
      <ActionBar
        primary={submitting ? 'Saving…' : 'Sign up'}
        primaryEnabled={canSubmit}
        onPrimary={handleSubmit}
        secondary="Back"
        onSecondary={handleBack}
      />
    </section>
  );
}
