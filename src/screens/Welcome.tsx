import { useCallback } from 'react';
import { hapticImpact, useBackButton, useMainButton } from '../telegram';

const LOGO = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

type Props = {
  onContinue: () => void;
  premiumBlocked: boolean;
  premiumMessage?: string;
  outsideTelegram: boolean;
};

export function Welcome({ onContinue, premiumBlocked, premiumMessage, outsideTelegram }: Props) {
  const handleContinue = useCallback(() => {
    if (premiumBlocked || outsideTelegram) return;
    hapticImpact('medium');
    onContinue();
  }, [onContinue, premiumBlocked, outsideTelegram]);

  useMainButton({
    text: 'Continue',
    visible: !premiumBlocked && !outsideTelegram,
    enabled: !premiumBlocked && !outsideTelegram,
    onClick: handleContinue,
  });
  useBackButton({ visible: false, onClick: () => undefined });

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span className="active" />
        <span />
        <span />
        <span />
      </div>
      <div className="brand">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={84} height={84} />
        <p className="eyebrow">Rewards program</p>
        <h1>SpinMi Earn</h1>
        <p className="lede">
          Sign up now so you&apos;re ready when rewards go live.
        </p>
      </div>

      {outsideTelegram && (
        <div className="error" role="alert">
          Please open this Mini App from @spinmiebot in Telegram.
        </div>
      )}

      {premiumBlocked && (
        <div className="error" role="alert">
          {premiumMessage ||
            'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.'}
        </div>
      )}

      <div className="card">
        <h2>What is SpinMi?</h2>
        <p>
          SpinMi is a studio for creating, animating, and rendering animated Telegram
          emoji and memecoin emoji. Learn more at{' '}
          <a href="https://spinmi.xyz" target="_blank" rel="noreferrer">
            spinmi.xyz
          </a>
          , or talk to the main bot at @spinmibot.
        </p>
      </div>

      <div className="card">
        <h2>What is SpinMi Earn?</h2>
        <p>
          This Mini App is the SpinMi Earn rewards program. Earn-task details and
          rewards are coming soon. For now you can sign up so you&apos;re ready when
          they go live.
        </p>
        <p style={{ marginTop: 10 }}>To join you will need:</p>
        <ul>
          <li>A Telegram Premium account</li>
          <li>To register from the same Telegram account whose ID you submit</li>
          <li>One account per person</li>
          <li>To read and accept the Terms &amp; Conditions</li>
        </ul>
      </div>
    </section>
  );
}
