import { hapticImpact } from './telegram';

type Props = {
  primary: string;
  primaryEnabled?: boolean;
  onPrimary: () => void;
  secondary?: string;
  onSecondary?: () => void;
};

export function ActionBar({ primary, primaryEnabled = true, onPrimary, secondary, onSecondary }: Props) {
  return (
    <div className="action-bar">
      {secondary && onSecondary ? (
        <button
          type="button"
          className="local-btn ghost"
          onClick={() => {
            hapticImpact('light');
            onSecondary();
          }}
        >
          {secondary}
        </button>
      ) : null}
      <button
        type="button"
        className="local-btn"
        disabled={!primaryEnabled}
        onClick={() => {
          if (!primaryEnabled) return;
          hapticImpact('medium');
          onPrimary();
        }}
      >
        {primary}
      </button>
    </div>
  );
}
