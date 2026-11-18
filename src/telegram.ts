import { useEffect } from 'react';
import type { TelegramWebApp, TelegramUser } from './types';

export const BRAND_MINT = '#A1D0CB';
export const BRAND_TEAL = '#4A9A92';
export const BRAND_INK = '#10302D';
export const BRAND_WHITE = '#FFFFFF';

export function getWebApp(): TelegramWebApp | null {
  return window.Telegram?.WebApp ?? null;
}

/** Mirror Telegram's viewport + safe areas into CSS vars so fixed/sticky UI clears the iPhone home indicator. */
export function syncViewport(webApp = getWebApp()): void {
  const root = document.documentElement.style;
  const px = (n: unknown) => `${Math.max(0, Math.round(Number(n) || 0))}px`;
  const stable = webApp?.viewportStableHeight || webApp?.viewportHeight || 0;
  if (stable > 100) root.setProperty('--app-height', px(stable));
  else root.removeProperty('--app-height');
  const safe = webApp?.safeAreaInset;
  const content = webApp?.contentSafeAreaInset;
  root.setProperty('--js-safe-top', px((safe?.top ?? 0) + (content?.top ?? 0)));
  root.setProperty('--js-safe-bottom', px((safe?.bottom ?? 0) + (content?.bottom ?? 0)));
}

export function bootTelegram(): void {
  const webApp = getWebApp();
  syncViewport(webApp);
  if (!webApp) return;
  try {
    for (const event of ['viewportChanged', 'safeAreaChanged', 'contentSafeAreaChanged', 'fullscreenChanged']) {
      webApp.onEvent?.(event, (payload) => {
        if (event === 'viewportChanged' && payload && payload.isStateStable === false) return;
        syncViewport(webApp);
      });
    }
  } catch {
    /* older clients */
  }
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
