import { useCallback, useEffect, useRef, useState } from 'react';
import termsMarkdown from '../../terms.md?raw';
import { Markdown } from '../markdown';
import { ActionBar } from '../ActionBar';
import { hapticImpact, hapticNotify, useBackButton, useNativeBottomButtonsHidden } from '../telegram';

type Props = {
  accepted: boolean;
  onAcceptedChange: (value: boolean) => void;
  error?: string;
  submitting?: boolean;
  onBack: () => void;
  onAccept: () => void;
};

export function Terms({ accepted, onAcceptedChange, error, submitting, onBack, onAccept }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolledToEnd, setScrolledToEnd] = useState(false);

  const checkScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 28;
    if (atBottom || el.scrollHeight <= el.clientHeight + 4) {
      setScrolledToEnd(true);
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(checkScroll);
    return () => cancelAnimationFrame(id);
  }, [checkScroll]);

  const canAccept = accepted && scrolledToEnd && !submitting;

  const handleAccept = useCallback(() => {
    if (!canAccept) {
      hapticNotify('warning');
      return;
    }
    hapticImpact('medium');
    onAccept();
  }, [canAccept, onAccept]);

  const handleBack = useCallback(() => {
    hapticImpact('light');
    onBack();
  }, [onBack]);

  useNativeBottomButtonsHidden();
  useBackButton({ visible: true, onClick: handleBack });

  return (
    <section>
      <div className="steps" aria-hidden="true">
        <span />
        <span />
        <span className="active" />
        <span />
      </div>
      <div className="brand">
        <p className="eyebrow">Step 3 of 3</p>
        <h1>Terms &amp; Conditions</h1>
        <p className="lede">Scroll to the end, tick the box, then tap Accept to register.</p>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div
        className="terms-scroll"
        ref={scroller}
        onScroll={checkScroll}
        tabIndex={0}
        aria-label="Terms and Conditions"
      >
        <Markdown source={termsMarkdown} />
      </div>
      {!scrolledToEnd && <p className="hint">Please scroll to the end of the terms to continue.</p>}
      <label className="check">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
        />
        <span>I have read and accept the Terms &amp; Conditions.</span>
      </label>
      <ActionBar
        primary={submitting ? 'Saving…' : 'Accept'}
        primaryEnabled={canAccept}
        onPrimary={handleAccept}
        secondary="Back"
        onSecondary={handleBack}
      />
    </section>
  );
}
