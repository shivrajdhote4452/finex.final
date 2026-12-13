import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildJournalPayload, entryToFormState, formatPlainTextNote } from '../src/domain/tradeJournal.ts';

describe('Trade Journal Domain Helpers', () => {
  it('rejects empty form state', () => {
    const res = buildJournalPayload(entryToFormState(null));
    assert.equal(res.payload, null);
    assert.ok(res.error);
  });

  it('rejects out-of-range confidence and oversized fields', () => {
    const badConf = buildJournalPayload({
      thesis: 'Test',
      strategyType: 'LEARNING',
      confidenceLevel: '6',
      preTradeNotes: '',
      reflection: '',
    });
    assert.equal(badConf.payload, null);
    assert.ok(badConf.error?.includes('1 and 5'));

    const longThesis = buildJournalPayload({
      thesis: 'a'.repeat(1001),
      strategyType: '',
      confidenceLevel: '',
      preTradeNotes: '',
      reflection: '',
    });
    assert.equal(longThesis.payload, null);
    assert.ok(longThesis.error?.includes('1000'));
  });

  it('builds valid payload and preserves HTML-looking notes as plain text', () => {
    const htmlNote = '<script>alert("xss")</script> <b>Hold</b>';
    const res = buildJournalPayload({
      thesis: htmlNote,
      strategyType: 'CHART_PRACTICE',
      confidenceLevel: '4',
      preTradeNotes: 'Entered on support',
      reflection: '',
    });
    assert.equal(res.error, null);
    assert.equal(res.payload?.thesis, htmlNote);
    assert.equal(res.payload?.strategy_type, 'CHART_PRACTICE');
    assert.equal(res.payload?.confidence_level, 4);
    assert.equal(formatPlainTextNote(htmlNote), htmlNote);
  });
});
