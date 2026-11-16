import { useEffect } from 'react';
import type { TelegramWebApp, TelegramUser } from './types';

export const BRAND_MINT = '#A1D0CB';
export const BRAND_TEAL = '#4A9A92';
export const BRAND_INK = '#10302D';
export const BRAND_WHITE = '#FFFFFF';

export function getWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

export function bootTelegram(): void {
  const webApp = getWebApp();
  if (!webApp) return;
  try {
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor(BRAND_MINT);
    webApp.setBackgroundColor(BRAND_MINT);
    if (typeof webApp.setBottomBarColor === 'function') {
      webApp.setBottomBarColor(BRAND_MINT);
    }
    hideNativeBottomControls(webApp);
  } catch {
    // Older clients may not support color setters.
  }
}

/** Hide Telegram's native MainButton/SecondaryButton dock.
 *  On iOS the dock draws a pale rounded plate above MainButton; we use in-page buttons instead. */
export function hideNativeBottomControls(webApp = getWebApp()): void {
  if (!webApp) return;
  const hide = (button: { hide?: () => void; setParams?: (params: { is_visible?: boolean }) => void } | undefined) => {
    if (!button) return;
    try {
      button.hide?.();
    } catch {
      /* ignore */
    }
    try {
      button.setParams?.({ is_visible: false });
    } catch {
      /* ignore */
    }
  };
  hide(webApp.MainButton);
  hide(webApp.SecondaryButton);
  const bottom = (webApp as TelegramWebApp & { BottomButton?: TelegramWebApp['MainButton'] }).BottomButton;
  hide(bottom);
  try {
    if (typeof webApp.setBottomBarColor === 'function') webApp.setBottomBarColor(BRAND_MINT);
  } catch {
    /* ignore */
  }
}

export function useNativeBottomButtonsHidden(): void {
  useEffect(() => {
    hideNativeBottomControls();
  }, []);
}

export function getTelegramUser(): TelegramUser | null {
  return getWebApp()?.initDataUnsafe?.user ?? null;
}

export function getInitData(): string {
  return getWebApp()?.initData ?? '';
}

export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'light'): void {
  try {
    getWebApp()?.HapticFeedback.impactOccurred(style);
  } catch {
    /* ignore */
  }
}

export function hapticNotify(type: 'error' | 'success' | 'warning'): void {
  try {
    getWebApp()?.HapticFeedback.notificationOccurred(type);
  } catch {
    /* ignore */
  }
}

export function useMainButton(_options: {
  text: string;
  visible: boolean;
  enabled: boolean;
  onClick: () => void;
}): void {
  // Native MainButton is never shown. A pale iOS dock appears above it.
  useEffect(() => {
    hideNativeBottomControls();
  }, []);
}

export function useBackButton(options: { visible: boolean; onClick: () => void }): void {
  const { visible, onClick } = options;
  useEffect(() => {
    const button = getWebApp()?.BackButton;
    if (!button) return;
    if (visible) button.show();
    else button.hide();
    const handler = () => onClick();
    button.onClick(handler);
    return () => {
      button.offClick(handler);
      button.hide();
    };
  }, [visible, onClick]);
}

export function openTelegramLink(url: string): void {
  const webApp = getWebApp();
  try {
    if (webApp && typeof webApp.openTelegramLink === 'function') {
      webApp.openTelegramLink(url);
      return;
    }
  } catch {
    /* fall through */
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openLink(url: string): void {
  const webApp = getWebApp();
  try {
    if (webApp && typeof webApp.openLink === 'function') {
      webApp.openLink(url);
      return;
    }
  } catch {
    /* fall through */
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
