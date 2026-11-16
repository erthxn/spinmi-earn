import type { TelegramWebApp, TelegramUser } from './types';

const listeners = {
  main: new Set<() => void>(),
  back: new Set<() => void>(),
};

export function isMockMode(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('mock') === '1';
}

export function mockParams(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

function button(kind: 'main' | 'back') {
  return {
    text: kind === 'main' ? '' : undefined,
    isVisible: false,
    isActive: true,
    show() {
      this.isVisible = true;
      syncChrome();
    },
    hide() {
      this.isVisible = false;
      syncChrome();
    },
    setText(text: string) {
      this.text = text;
      syncChrome();
    },
    onClick(fn: () => void) {
      listeners[kind].add(fn);
    },
    offClick(fn: () => void) {
      listeners[kind].delete(fn);
    },
    enable() {
      this.isActive = true;
      syncChrome();
    },
    disable() {
      this.isActive = false;
      syncChrome();
    },
    showProgress() {},
    hideProgress() {},
    setParams(params: { text?: string; is_active?: boolean; is_visible?: boolean }) {
      if (params.text !== undefined) this.text = params.text;
      if (params.is_active !== undefined) this.isActive = params.is_active;
      if (params.is_visible !== undefined) this.isVisible = params.is_visible;
      syncChrome();
    },
  };
}

function syncChrome() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return;
  document.documentElement.style.setProperty(
    '--mock-main-visible',
    webApp.MainButton.isVisible ? '1' : '0',
  );
  const bar = document.getElementById('mock-telegram-chrome');
  if (!bar) return;
  const back = bar.querySelector<HTMLButtonElement>('[data-back]');
  const main = bar.querySelector<HTMLButtonElement>('[data-main]');
  if (back) {
    back.hidden = !webApp.BackButton.isVisible;
  }
  if (main) {
    main.hidden = !webApp.MainButton.isVisible;
    main.textContent = webApp.MainButton.text || 'Continue';
    main.disabled = !webApp.MainButton.isActive;
  }
}

export function installMockTelegram(): void {
  if (window.Telegram?.WebApp?.initData && !isMockMode()) return;
  if (!isMockMode()) return;

  const params = mockParams();
  const premium = params.get('premium') !== '0';
  const userId = Number(params.get('uid') || '424242424');
  const user: TelegramUser = {
    id: userId,
    first_name: params.get('name') || 'Ada',
    last_name: 'Lovelace',
    username: params.get('username') || 'ada',
    language_code: 'en',
    is_premium: premium,
  };

  const MainButton = button('main') as unknown as TelegramWebApp['MainButton'];
  const BackButton = button('back') as unknown as TelegramWebApp['BackButton'];

  window.Telegram = {
    WebApp: {
      initData: 'mock',
      initDataUnsafe: { user, auth_date: Math.floor(Date.now() / 1000), hash: 'mock' },
      ready() {},
      expand() {},
      close() {},
      openTelegramLink(url: string) { window.open(url, '_blank'); },
      openLink(url: string) { window.open(url, '_blank'); },
      setHeaderColor() {},
      setBackgroundColor() {},
      setBottomBarColor() {},
      MainButton,
      SecondaryButton: button('main') as unknown as TelegramWebApp['SecondaryButton'],
      BackButton,
      HapticFeedback: {
        impactOccurred() {},
        notificationOccurred() {},
        selectionChanged() {},
      },
      themeParams: {},
      colorScheme: 'light',
      viewportHeight: 844,
      viewportStableHeight: 844,
      platform: 'ios',
      version: '8.0',
      isExpanded: true,
    },
  };

  if (document.body) document.body.classList.add('in-page-actions');
  else document.addEventListener('DOMContentLoaded', () => document.body.classList.add('in-page-actions'));
}
