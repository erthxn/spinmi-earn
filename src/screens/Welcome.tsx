import { useCallback } from 'react';
import { ActionBar } from '../ActionBar';
import { hapticImpact, openLink, openTelegramLink, useBackButton, useNativeBottomButtonsHidden } from '../telegram';

const LOGO = 'https://spinmi.xyz/assets/SpinMiLogo-B_L_TX7M.png';

const COMMUNITY = 'https://t.me/spinmicommunity';
const NEWS = 'https://t.me/spinminews';
const PREMIUM = 'https://t.me/getpremium';
const X_PROFILE = 'https://x.com/spinmibot';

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

  useNativeBottomButtonsHidden();
  useBackButton({ visible: false, onClick: () => undefined });

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span className="active" />
        <span />
        <span />
      </div>
      <div className="brand heading-block">
        <img className="brand-logo" src={LOGO} alt="SpinMi logo" width={84} height={84} />
        <p className="eyebrow">Rewards program</p>
        <h1>SpinMi Earn</h1>
        <p className="lede">Earn rewards with SpinMi.</p>
      </div>

      {outsideTelegram && (
        <div className="error" role="alert">
          Please open this Mini App from @spinmiebot in Telegram.
        </div>
      )}

      {premiumBlocked && (
        <>
          <div className="error" role="alert">
            {premiumMessage ||
              'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.'}
          </div>
          <div className="card">
            <p>Stay tuned for more opportunities.</p>
            <div className="link-actions">
              <button type="button" className="link-btn" onClick={() => openTelegramLink(COMMUNITY)}>
                Join SpinMi Community
              </button>
              <button type="button" className="link-btn" onClick={() => openTelegramLink(NEWS)}>
                SpinMi News
              </button>
              <button type="button" className="link-btn" onClick={() => openTelegramLink(PREMIUM)}>
                Get Telegram Premium
              </button>
              <button type="button" className="link-btn" onClick={() => openLink(X_PROFILE)}>
                Follow on X
              </button>
            </div>
          </div>
        </>
      )}

      <div className="card">
        <h2>What is SpinMi?</h2>
        <p>
          SpinMi is a studio for creating, animating, and rendering animated Telegram
          emojis and meme coin emojis. Learn more at{' '}
          <a href="https://spinmi.xyz" target="_blank" rel="noreferrer">
            spinmi.xyz
          </a>
          .
        </p>
      </div>

      {!premiumBlocked && (
        <div className="card">
          <h2>What is SpinMi Earn?</h2>
          <p>
            This Mini App is the SpinMi Earn rewards program. Rewards are available now
            and go live instantly once your sign-up is approved.
          </p>
        </div>
      )}

      {!premiumBlocked && !outsideTelegram && (
        <ActionBar primary="Continue" onPrimary={handleContinue} />
      )}
    </section>
  );
}
