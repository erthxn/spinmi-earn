import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchMe, submitRegistration, type Registration } from './api';
import { isMockMode, mockParams } from './mockTelegram';
import { BrandLogo } from './BrandLogo';
import { Dashboard, type DashboardTab } from './screens/Dashboard';
import { Signup } from './screens/Signup';
import { Status } from './screens/Status';
import { Welcome } from './screens/Welcome';
import { WhatYoullDo } from './screens/WhatYoullDo';
import { bootTelegram, getTelegramUser, hapticNotify, useNativeBottomButtonsHidden } from './telegram';

type Screen = 'loading' | 'welcome' | 'signup' | 'whatyoulldo' | 'status' | 'dashboard';

type Form = {
  fullName: string;
  username: string;
  telegramId: string;
  tonInput: string;
};

export default function App() {
  const [screen, setScreen] = useState<Screen>('loading');
  const [form, setForm] = useState<Form>({ fullName: '', username: '', telegramId: '', tonInput: '' });
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [premiumBlocked, setPremiumBlocked] = useState(false);
  const [premiumMessage, setPremiumMessage] = useState('');
  const [outsideTelegram, setOutsideTelegram] = useState(false);
  useNativeBottomButtonsHidden();

  const initialScreen = useMemo<Screen | null>(() => {
    if (!isMockMode()) return null;
    const requested = mockParams().get('screen');
    if (
      requested === 'signup' ||
      requested === 'whatyoulldo' ||
      requested === 'status' ||
      requested === 'welcome' ||
      requested === 'dashboard'
    ) {
      return requested;
    }
    if (mockParams().get('tab')) return 'dashboard';
    return 'welcome';
  }, []);

  useEffect(() => {
    bootTelegram();
    const user = getTelegramUser();
    const hasInitData = Boolean(window.Telegram?.WebApp?.initData) || isMockMode();
    if (!hasInitData) {
      setOutsideTelegram(true);
      setScreen('welcome');
      return;
    }

    const prefills: Form = {
      fullName: [user?.first_name, user?.last_name].filter(Boolean).join(' '),
      username: user?.username ? `@${user.username}` : '',
      telegramId: user?.id ? String(user.id) : '',
      tonInput: '',
    };
    setForm(prefills);

    if (user && user.is_premium !== true) {
      setPremiumBlocked(true);
      setPremiumMessage(
        'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.',
      );
    }

    void (async () => {
      try {
        const me = await fetchMe();
        if (me.user && me.user.isPremium !== true) {
          setPremiumBlocked(true);
          setPremiumMessage(
            me.message ||
              'Telegram Premium is required to join SpinMi Earn. Upgrade this account to Telegram Premium, then open the app again.',
          );
        }
        if (me.registered && me.registration) {
          setRegistration(me.registration);
          const dest: Screen = me.registration.status === 'approved' ? 'dashboard' : 'status';
          if (isMockMode() && initialScreen && initialScreen !== 'status' && initialScreen !== 'dashboard' && mockParams().get('registered') !== '1') {
            setScreen(initialScreen);
          } else if (isMockMode() && initialScreen === 'status' && me.registration.status === 'approved' && mockParams().get('forceStatus') === '1') {
            setScreen('status');
          } else {
            setScreen(dest);
          }
          return;
        }
      } catch {
        if (!isMockMode()) {
          setError('Could not reach the SpinMi Earn server. Please try again in a moment.');
        }
      }
      setScreen(initialScreen || 'welcome');
    })();
  }, [initialScreen]);

  const goWelcome = useCallback(() => {
    setError('');
    setScreen('welcome');
  }, []);

  const goSignup = useCallback(() => {
    if (premiumBlocked) return;
    setError('');
    setScreen('signup');
  }, [premiumBlocked]);

  const goWhatYoullDo = useCallback(() => {
    setError('');
    setScreen('whatyoulldo');
  }, []);

  const onSubmit = useCallback(async () => {
    setSubmitting(true);
    setError('');
    try {
      const result = await submitRegistration({
        fullName: form.fullName,
        acknowledged,
        tonInput: form.tonInput,
      });
      if (!result.ok || !result.registration) {
        hapticNotify('error');
        setError(result.message || 'We could not complete your registration.');
        if (result.reason === 'NOT_PREMIUM') {
          setPremiumBlocked(true);
          setPremiumMessage(result.message || '');
          setScreen('welcome');
        } else if (result.reason === 'INVALID_NAME' || result.reason === 'INVALID_TON' || result.reason === 'TON_UNRESOLVED') {
          setScreen('signup');
        } else if (result.reason === 'ACK_REQUIRED') {
          setScreen('whatyoulldo');
        }
        return;
      }
      hapticNotify('success');
      setRegistration(result.registration);
      setScreen(result.registration.status === 'approved' ? 'dashboard' : 'status');
    } catch {
      hapticNotify('error');
      setError('Could not reach the SpinMi Earn server. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  }, [form, acknowledged]);

  return (
    <main className={screen === 'dashboard' ? 'app has-tabs' : 'app has-action-bar'}>
      {screen === 'loading' && (
        <section className="fallback">
          <BrandLogo />
          <p className="eyebrow">SpinMi Earn</p>
          <h1>Loading…</h1>
        </section>
      )}
      {screen === 'welcome' && (
        <Welcome
          onContinue={goSignup}
          premiumBlocked={premiumBlocked}
          premiumMessage={premiumMessage}
          outsideTelegram={outsideTelegram}
        />
      )}
      {screen === 'signup' && (
        <Signup
          form={form}
          onChange={setForm}
          error={error}
          submitting={submitting}
          onBack={goWelcome}
          onContinue={goWhatYoullDo}
        />
      )}
      {screen === 'whatyoulldo' && (
        <WhatYoullDo
          acknowledged={acknowledged}
          onAcknowledgedChange={setAcknowledged}
          error={error}
          submitting={submitting}
          onBack={goSignup}
          onAccept={() => void onSubmit()}
        />
      )}
      {screen === 'status' && registration && (
        <Status
          registration={registration}
          onWalletUpdated={setRegistration}
        />
      )}
      {screen === 'dashboard' && registration && (
        <Dashboard
          registration={registration}
          initialTab={(mockParams().get('tab') as DashboardTab | null) || 'tasks'}
          onWalletUpdated={setRegistration}
        />
      )}
    </main>
  );
}
