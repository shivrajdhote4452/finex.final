import React, { useCallback, useEffect, useState } from 'react';
import { apiClient, JournalStrategyType, TradeJournalEntry } from '../../api/client';

type JournalOrderItem = Awaited<ReturnType<typeof apiClient.paperTrading.getOrders>>['orders'][number];
import {
  buildJournalPayload,
  entryToFormState,
  formatPlainTextNote,
  JOURNAL_STRATEGIES,
  JournalFormState,
} from '../../domain/tradeJournal';
import { CardSkeleton } from '../common/Skeleton';

export const TradeJournalSection: React.FC = () => {
  const [orders, setOrders] = useState<JournalOrderItem[]>([]);
  const [entriesByOrder, setEntriesByOrder] = useState<Record<string, TradeJournalEntry>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [formState, setFormState] = useState<JournalFormState>(entryToFormState(null));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ordersData, journalData] = await Promise.all([
        apiClient.paperTrading.getOrders(),
        apiClient.journal.listEntries(100, 0),
      ]);
      setOrders(ordersData.orders);
      const map: Record<string, TradeJournalEntry> = {};
      for (const item of journalData.items) {
        map[item.order_id] = item;
      }
      setEntriesByOrder(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load trade journal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const startEdit = (orderId: string) => {
    setEditingOrderId(orderId);
    setFormState(entryToFormState(entriesByOrder[orderId]));
    setFormError(null);
    setConfirmDeleteOrderId(null);
  };

  const handleSave = async (orderId: string) => {
    const { payload, error: validationError } = buildJournalPayload(formState);
    if (!payload || validationError) {
      setFormError(validationError || 'Invalid journal entry.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const saved = await apiClient.journal.upsertByOrder(orderId, payload);
      setEntriesByOrder((prev) => ({ ...prev, [orderId]: saved }));
      setEditingOrderId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save journal entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (orderId: string) => {
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.journal.deleteByOrder(orderId);
      setEntriesByOrder((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
      setConfirmDeleteOrderId(null);
      if (editingOrderId === orderId) {
        setEditingOrderId(null);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete journal entry.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section aria-label="Trade Journal loading" style={{ marginTop: '24px' }}>
        <CardSkeleton />
      </section>
    );
  }

  if (error) {
    return (
      <section
        aria-label="Trade Journal error"
        className="card"
        style={{ padding: '20px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: 'var(--text-main)' }}>Trade Journal</h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--color-loss)' }}>{error}</p>
          </div>
          <button type="button" onClick={() => void loadData()} className="btn btn-secondary">
            Retry
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Trade Journal"
      className="card"
      style={{ padding: '24px', marginTop: '24px', border: '1px solid var(--border-subtle)' }}
    >
      <div style={{ marginBottom: '16px' }}>
        <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-main)' }}>
          Trade Journal
        </h3>
        <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--text-muted)' }}>
          Record your personal learning notes and reflections per paper order. Stored as plain text for your own review.
        </p>
      </div>

      {orders.length === 0 ? (
        <div style={{ padding: '16px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-subtle)', fontSize: '13px', color: 'var(--text-muted)' }}>
          No paper orders yet. Place a simulated order to start recording journal notes.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {orders.slice(0, 20).map((order) => {
            const entry = entriesByOrder[order.id];
            const isEditing = editingOrderId === order.id;

            return (
              <div
                key={order.id}
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '13px', color: 'var(--text-main)', fontWeight: 600 }}>
                    {order.symbol} • {order.side} {order.quantity} • {order.status}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {order.created_at ? new Date(order.created_at).toLocaleString('en-IN') : ''}
                  </div>
                </div>

                {!isEditing && (
                  <div style={{ marginTop: '10px' }}>
                    {entry ? (
                      <div style={{ fontSize: '13px', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {entry.strategy_type && (
                          <div>
                            <strong>Strategy:</strong> {entry.strategy_type}
                            {entry.confidence_level != null ? ` • Confidence: ${entry.confidence_level}/5` : ''}
                          </div>
                        )}
                        {entry.thesis && (
                          <div>
                            <strong>Thesis:</strong> {formatPlainTextNote(entry.thesis)}
                          </div>
                        )}
                        {entry.pre_trade_notes && (
                          <div>
                            <strong>Pre-trade notes:</strong> {formatPlainTextNote(entry.pre_trade_notes)}
                          </div>
                        )}
                        {entry.reflection && (
                          <div>
                            <strong>Reflection:</strong> {formatPlainTextNote(entry.reflection)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No journal entry yet.</div>
                    )}

                    <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                      <button type="button" onClick={() => startEdit(order.id)} className="btn btn-secondary">
                        {entry ? 'Edit Note' : 'Add Note'}
                      </button>
                      {entry && confirmDeleteOrderId !== order.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOrderId(order.id)}
                          className="btn btn-secondary"
                        >
                          Delete
                        </button>
                      )}
                      {entry && confirmDeleteOrderId === order.id && (
                        <>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDelete(order.id)}
                            className="btn btn-secondary"
                            style={{ color: 'var(--color-loss)' }}
                          >
                            {saving ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setConfirmDeleteOrderId(null)}
                            className="btn btn-secondary"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {isEditing && (
                  <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {formError && (
                      <div role="alert" style={{ fontSize: '12px', color: 'var(--color-loss)' }}>
                        {formError}
                      </div>
                    )}
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Thesis (max 1000 chars)
                      <input
                        type="text"
                        maxLength={1000}
                        value={formState.thesis}
                        onChange={(e) => setFormState((s) => ({ ...s, thesis: e.target.value }))}
                        style={{ width: '100%', marginTop: '4px', padding: '8px' }}
                      />
                    </label>
                    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', flex: 1, minWidth: '140px' }}>
                        Strategy
                        <select
                          value={formState.strategyType}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, strategyType: e.target.value as JournalStrategyType | '' }))
                          }
                          style={{ width: '100%', marginTop: '4px', padding: '8px' }}
                        >
                          <option value="">Select strategy</option>
                          {JOURNAL_STRATEGIES.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label style={{ fontSize: '12px', color: 'var(--text-muted)', flex: 1, minWidth: '140px' }}>
                        Confidence (1–5)
                        <select
                          value={formState.confidenceLevel}
                          onChange={(e) => setFormState((s) => ({ ...s, confidenceLevel: e.target.value }))}
                          style={{ width: '100%', marginTop: '4px', padding: '8px' }}
                        >
                          <option value="">Select confidence</option>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={String(n)}>
                              {n} / 5
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Pre-trade Notes (max 2000 chars)
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={formState.preTradeNotes}
                        onChange={(e) => setFormState((s) => ({ ...s, preTradeNotes: e.target.value }))}
                        style={{ width: '100%', marginTop: '4px', padding: '8px' }}
                      />
                    </label>
                    <label style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Reflection (max 2000 chars)
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={formState.reflection}
                        onChange={(e) => setFormState((s) => ({ ...s, reflection: e.target.value }))}
                        style={{ width: '100%', marginTop: '4px', padding: '8px' }}
                      />
                    </label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleSave(order.id)}
                        className="btn-emerald"
                        style={{ padding: '8px 16px', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
                      >
                        {saving ? 'Saving...' : 'Save Note'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setEditingOrderId(null)}
                        className="btn btn-secondary"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
