import { useCallback } from 'react';
import { hapticImpact, hapticNotify, useBackButton, useMainButton } from '../telegram';
import { looksLikeTonInput, TON_FIELD_HINT } from '../tonInput';

type Form = {
  fullName: string;
  username: string;
  telegramId: string;
  tonInput: string;
};

type Props = {
  form: Form;
  onChange: (form: Form) => void;
  error?: string;
  submitting?: boolean;
  onBack: () => void;
  onContinue: () => void;
};

export function Signup({ form, onChange, error, submitting, onBack, onContinue }: Props) {
  const canContinue = form.fullName.trim().length >= 2 && looksLikeTonInput(form.tonInput) && !submitting;

  const handleContinue = useCallback(() => {
    if (!canContinue) {
      hapticNotify('error');
      return;
    }
    hapticImpact('medium');
    onContinue();
  }, [canContinue, onContinue]);

  const handleBack = useCallback(() => {
    hapticImpact('light');
    onBack();
  }, [onBack]);

  useMainButton({
    text: 'Continue',
    visible: true,
    enabled: canContinue,
    onClick: handleContinue,
  });
  useBackButton({ visible: true, onClick: handleBack });

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span className="active" />
        <span />
      </div>
      <div className="brand">
        <p className="eyebrow">Step 2 of 3</p>
        <h1>Your details</h1>
      </div>
      <div className="card">
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="field">
          <label htmlFor="fullName">Full name</label>
          <input
            id="fullName"
            autoComplete="name"
            value={form.fullName}
            onChange={(e) => onChange({ ...form, fullName: e.target.value })}
            placeholder="Your full name"
          />
        </div>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            autoComplete="username"
            value={form.username}
            readOnly
            aria-readonly="true"
            placeholder="No username"
          />
        </div>
        <div className="field">
          <label htmlFor="telegramId">Telegram account ID</label>
          <input
            id="telegramId"
            inputMode="numeric"
            value={form.telegramId}
            readOnly
            aria-readonly="true"
            placeholder="Your numeric Telegram ID"
          />
        </div>
        <p className="muted">
          You can look it up with @userinfobot if you need to confirm it.
        </p>
        <div className="field">
          <label htmlFor="tonInput">Gram (TON) wallet</label>
          <input
            id="tonInput"
            autoComplete="off"
            spellCheck={false}
            value={form.tonInput}
            onChange={(e) => onChange({ ...form, tonInput: e.target.value })}
            placeholder="EQ… or name.ton"
          />
          <p className="muted">{TON_FIELD_HINT}</p>
        </div>
      </div>
    </section>
  );
}
