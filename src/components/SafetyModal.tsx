import { useState } from 'react';
import { AlertTriangle, ShieldBan, X } from 'lucide-react';
import { api } from '../lib/api';

interface SafetyModalProps {
  targetUserId: string;
  targetName: string;
  context: 'discover' | 'random_chat' | 'private_message';
  initialMode?: 'report' | 'block';
  onClose: () => void;
  onCompleted: (action: 'blocked' | 'reported') => void;
}

const REPORT_REASONS = [
  { id: 'harassment', label: 'Harassment or abusive language' },
  { id: 'scam', label: 'Scam, phishing, or financial solicitation' },
  { id: 'inappropriate_content', label: 'Non-consensual or inappropriate content' },
  { id: 'underage_concern', label: 'Suspected underage user (18+ violation)' },
  { id: 'spam', label: 'Spam or impersonation' },
];

export function SafetyModal({
  targetUserId,
  targetName,
  context,
  initialMode = 'report',
  onClose,
  onCompleted,
}: SafetyModalProps) {
  const [mode, setMode] = useState<'report' | 'block'>(initialMode);
  const [reason, setReason] = useState(REPORT_REASONS[0].id);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleBlockOnly() {
    setSubmitting(true);
    setError(null);
    try {
      await api.blockUser(targetUserId);
      onCompleted('blocked');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to block user.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await api.reportUser({
        targetUserId,
        reason,
        details,
        context,
        alsoBlock,
      });
      onCompleted(alsoBlock ? 'blocked' : 'reported');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161414] border border-[#EAE6E1] dark:border-[#262322] shadow-2xl overflow-hidden animate-settle">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAE6E1] dark:border-[#262322]">
          <h2 id="safety-modal-title" className="text-lg font-semibold">
            Safety &amp; Moderation
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B6560] hover:text-[#161412] dark:text-[#9E9790] dark:hover:text-[#F5F2EE] transition-colors"
            aria-label="Close safety dialog"
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F1ED] dark:bg-[#211E1E]">
            <button
              type="button"
              onClick={() => setMode('report')}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'report'
                  ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                  : 'text-[#6B6560] dark:text-[#9E9790]'
              }`}
            >
              Report Member
            </button>
            <button
              type="button"
              onClick={() => setMode('block')}
              className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'block'
                  ? 'bg-white dark:bg-[#161414] text-[#161412] dark:text-[#F5F2EE] shadow-sm'
                  : 'text-[#6B6560] dark:text-[#9E9790]'
              }`}
            >
              Block Only
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-6 mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {mode === 'block' ? (
          <div className="p-6 space-y-5">
            <div className="flex items-start gap-3">
              <ShieldBan
                size={22}
                className="text-[#D9385A] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="font-medium">Block {targetName}?</p>
                <p className="text-sm text-[#6B6560] dark:text-[#9E9790] leading-relaxed">
                  They will no longer appear in your Discovery feed, cannot match with you in Random Chat, and any active private conversation will be removed.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium border border-[#EAE6E1] dark:border-[#262322] hover:bg-[#F4F1ED] dark:hover:bg-[#211E1E] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleBlockOnly}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#D9385A] hover:bg-[#BE2A4A] text-white transition-colors disabled:opacity-50"
              >
                {submitting ? 'Blocking...' : 'Confirm Block'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleReportSubmit} className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm text-[#6B6560] dark:text-[#9E9790]">
              <AlertTriangle size={16} className="text-[#D9385A] shrink-0" />
              <span>Reporting {targetName} to Trust &amp; Safety</span>
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium">Reason</label>
              <div className="space-y-1.5">
                {REPORT_REASONS.map((item) => (
                  <label
                    key={item.id}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                      reason === item.id
                        ? 'border-[#D9385A] bg-[#D9385A]/5 dark:bg-[#D9385A]/10'
                        : 'border-[#EAE6E1] dark:border-[#262322] hover:bg-[#FAF9F7] dark:hover:bg-[#1E1B1B]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="report-reason"
                      value={item.id}
                      checked={reason === item.id}
                      onChange={() => setReason(item.id)}
                      className="accent-[#D9385A]"
                    />
                    <span className="text-sm">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="report-details" className="block text-sm font-medium">
                Additional context (optional)
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what happened so our moderation team can review..."
                className="w-full rounded-xl border border-[#EAE6E1] dark:border-[#262322] bg-[#FAF9F7] dark:bg-[#0D0C0C] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D9385A]"
              />
            </div>

            <label className="flex items-center gap-3 cursor-pointer py-1">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 accent-[#D9385A] rounded"
              />
              <span className="text-sm text-[#6B6560] dark:text-[#9E9790]">
                Also block {targetName} immediately
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium border border-[#EAE6E1] dark:border-[#262322] hover:bg-[#F4F1ED] dark:hover:bg-[#211E1E] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold bg-[#D9385A] hover:bg-[#BE2A4A] text-white transition-colors disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
