import React, { useState } from 'react';
import { aiApi } from '@/lib/api/queen.api';

export default function ConfirmAiActionButton({ token, onConfirmed, className }: { token: string; onConfirmed?: (res: any) => void; className?: string }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setLoading(true);
    setError(null);
    try {
      const res = await aiApi.confirmAction(token);
      if (onConfirmed) onConfirmed(res);
    } catch (e: any) {
      setError(e?.message || 'Confirmation failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={className}>
      <button
        onClick={handleConfirm}
        disabled={loading}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded bg-fuchsia-500 text-white text-xs hover:bg-fuchsia-600 disabled:opacity-60"
      >
        {loading ? 'Confirming...' : 'Confirm AI Action'}
      </button>
      {error && <div className="text-xs text-rose-400 mt-1">{error}</div>}
    </div>
  );
}
