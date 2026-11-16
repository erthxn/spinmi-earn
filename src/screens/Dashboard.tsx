import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchPayouts,
  submitWork,
  type Payout,
  type PayoutTotals,
  type Registration,
} from '../api';
import { hapticImpact, hapticNotify, useBackButton, useNativeBottomButtonsHidden } from '../telegram';
import { formatUtc } from '../time';
import { PLACEHOLDER_TASKS, type EarnTask } from '../tasks';
import { Receipt } from './Receipt';

export type DashboardTab = 'tasks' | 'payouts' | 'profile';

type Props = {
  registration: Registration;
  initialTab?: DashboardTab;
  onWalletUpdated?: (registration: Registration) => void;
};

function isTab(value: string | null | undefined): value is DashboardTab {
  return value === 'tasks' || value === 'payouts' || value === 'profile';
}

export function Dashboard({ registration, initialTab = 'tasks', onWalletUpdated }: Props) {
  const [tab, setTab] = useState<DashboardTab>(isTab(initialTab) ? initialTab : 'tasks');
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [totals, setTotals] = useState<PayoutTotals>({ earned: '0.00', pending: '0.00', approved: '0.00', declined: '0.00', currency: 'USD' });
  const [loading, setLoading] = useState(true);

  useNativeBottomButtonsHidden();
  useBackButton({ visible: false, onClick: () => undefined });

  const loadPayouts = useCallback(async () => {
    try {
      const result = await fetchPayouts();
      if (result.ok) {
        setPayouts(result.payouts || []);
        if (result.totals) setTotals(result.totals);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayouts();
  }, [loadPayouts]);

  const switchTab = useCallback((next: DashboardTab) => {
    hapticImpact('light');
    setTab(next);
  }, []);

  return (
    <section className="dashboard">
      {tab === 'tasks' && (
        <TasksTab
          onSubmitted={async () => {
            await loadPayouts();
            setTab('payouts');
          }}
        />
      )}
      {tab === 'payouts' && <PayoutsTab payouts={payouts} totals={totals} loading={loading} />}
      {tab === 'profile' && (
        <ProfileTab registration={registration} onWalletUpdated={onWalletUpdated} />
      )}
      <nav className="tab-bar" aria-label="Member dashboard">
        <button type="button" className={tab === 'tasks' ? 'active' : ''} onClick={() => switchTab('tasks')}>
          Tasks
        </button>
        <button type="button" className={tab === 'payouts' ? 'active' : ''} onClick={() => switchTab('payouts')}>
          Payouts
        </button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => switchTab('profile')}>
          Profile
        </button>
      </nav>
    </section>
  );
}

function TasksTab({ onSubmitted }: { onSubmitted: () => Promise<void> }) {
  const tasks = PLACEHOLDER_TASKS;
  const [selectedId, setSelectedId] = useState<string | null>(tasks[0]?.id ?? null);
  const [proof, setProof] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selected = useMemo(() => tasks.find((task) => task.id === selectedId) ?? null, [tasks, selectedId]);
  const canSubmit = Boolean(selected && proof.trim() && !submitting);

  const handleSubmit = useCallback(async () => {
    if (!selected || !proof.trim()) {
      hapticNotify('warning');
      return;
    }
    setSubmitting(true);
    setError('');
    setSuccess('');
    try {
      const result = await submitWork({ taskId: selected.id, proof, note });
      if (!result.ok || !result.payout) {
        hapticNotify('error');
        setError(result.message || 'Could not submit this task.');
        return;
      }
      hapticNotify('success');
      setSuccess(`Submitted as ${result.payout.ref}. It is pending approval.`);
      setProof('');
      setNote('');
      await onSubmitted();
    } catch {
      hapticNotify('error');
      setError('Could not reach the SpinMi Earn server. Please try again in a moment.');
    } finally {
      setSubmitting(false);
    }
  }, [selected, proof, note, onSubmitted]);

  return (
    <div className="dash-panel">
      <div className="brand heading-block compact">
        <p className="eyebrow">SpinMi Earn</p>
        <h1>Tasks</h1>
        <p className="lede">Pick a task, submit your proof, and get a payout request ID.</p>
      </div>
      <p className="muted sample-note">Sample tasks and rates until the live list is set.</p>
      {tasks.map((task) => (
        <TaskCard
          key={task.id}
          task={task}
          selected={task.id === selectedId}
          onSelect={() => {
            setSelectedId(task.id);
            setError('');
            setSuccess('');
          }}
        />
      ))}
      {selected && (
        <div className="card submit-card">
          <h2>Submit proof</h2>
          <p className="muted">
            For <strong>{selected.title}</strong> ({selected.amount} {selected.currency}).
          </p>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {success && (
            <div className="banner ok" role="status">
              {success}
            </div>
          )}
          <div className="field">
            <label htmlFor="proof">Proof (link or text)</label>
            <textarea
              id="proof"
              rows={3}
              value={proof}
              onChange={(e) => setProof(e.target.value)}
              placeholder="Paste a link or describe the work"
            />
          </div>
          <div className="field">
            <label htmlFor="note">Note (optional)</label>
            <input
              id="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything the reviewer should know"
            />
          </div>
          <button type="button" className="local-btn" disabled={!canSubmit} onClick={() => void handleSubmit()}>
            {submitting ? 'Submitting…' : 'Submit work'}
          </button>
        </div>
      )}
    </div>
  );
}

function TaskCard({ task, selected, onSelect }: { task: EarnTask; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" className={`card task-card ${selected ? 'selected' : ''}`} onClick={onSelect}>
      <div className="task-card-top">
        <h2>{task.title}</h2>
        <span className="task-rate">
          {task.amount} {task.currency}
        </span>
      </div>
      <p>{task.description}</p>
    </button>
  );
}

function PayoutsTab({
  payouts,
  totals,
  loading,
}: {
  payouts: Payout[];
  totals: PayoutTotals;
  loading: boolean;
}) {
  return (
    <div className="dash-panel">
      <div className="brand heading-block compact">
        <p className="eyebrow">SpinMi Earn</p>
        <h1>Payouts</h1>
        <p className="lede">Your payout requests and running totals.</p>
      </div>
      <div className="totals">
        <div className="total-card">
          <span>Earned</span>
          <strong>
            {totals.earned} {totals.currency}
          </strong>
        </div>
        <div className="total-card">
          <span>Pending</span>
          <strong>
            {totals.pending} {totals.currency}
          </strong>
        </div>
      </div>
      {loading && <p className="muted">Loading…</p>}
      {!loading && payouts.length === 0 && <p className="muted">No payout requests yet.</p>}
      <ul className="payout-list">
        {payouts.map((payout) => (
          <li key={payout.ref} className="card payout-item">
            <div className="payout-item-top">
              <code>{payout.ref}</code>
              <span className={`status-pill ${payout.status}`}>
                {payout.status === 'paid' ? 'Paid' : payout.status === 'approved' ? 'Approved' : payout.status === 'declined' ? 'Declined' : 'Pending'}
              </span>
            </div>
            <p className="payout-amount">
              {payout.amount} {payout.currency}
              {payout.taskTitle ? ` · ${payout.taskTitle}` : ''}
            </p>
            <p className="muted">{formatUtc(payout.createdAt)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProfileTab({
  registration,
  onWalletUpdated,
}: {
  registration: Registration;
  onWalletUpdated?: (registration: Registration) => void;
}) {
  return (
    <div className="dash-panel">
      <div className="brand heading-block compact">
        <p className="eyebrow">SpinMi Earn</p>
        <h1>Profile</h1>
        <p className="lede">Your member details and Gram wallet.</p>
      </div>
      <Receipt registration={registration} onWalletUpdated={onWalletUpdated} />
    </div>
  );
}
