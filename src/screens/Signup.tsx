import { useCallback } from 'react';
import { hapticImpact, hapticNotify, useBackButton, useMainButton } from '../telegram';

type Form = {
  fullName: string;
  username: string;
  telegramId: string;
};

type Props = {
  form: Form;
  onChange: (form: Form) => void;
  error?: string;
  onBack: () => void;
  onContinue: () => void;
};

export function Signup({ form, onChange, error, onBack, onContinue }: Props) {
  const canContinue =
    form.fullName.trim().length >= 2 &&
    form.username.trim().replace(/^@/, '').length >= 2 &&
    form.telegramId.trim().length >= 5;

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
        <span />
      </div>
      <div className="brand">
        <p className="eyebrow">Step 2 of 3</p>
        <h1>Your details</h1>
        <p className="lede">
          Use the Telegram account you are signed in with. The account ID must match this chat.
        </p>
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
            onChange={(e) => onChange({ ...form, username: e.target.value })}
            placeholder="@username"
          />
        </div>
        <div className="field">
          <label htmlFor="telegramId">Telegram account ID</label>
          <input
            id="telegramId"
            inputMode="numeric"
            value={form.telegramId}
            onChange={(e) => onChange({ ...form, telegramId: e.target.value })}
            placeholder="Your numeric Telegram ID"
          />
        </div>
        <p className="muted">
          This must be the ID of the account you have open right now. You can look it
          up with @userinfobot if you need to confirm it.
        </p>
      </div>
    </section>
  );
}
