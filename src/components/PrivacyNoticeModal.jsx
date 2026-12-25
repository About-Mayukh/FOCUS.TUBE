import { ShieldCheck } from 'lucide-react';
import { handleLiquidPointerLeave, handleLiquidPointerMove } from '../utils/liquidGlass';

/**
 * First-run desktop privacy notice shown only in Electron before enabling anonymous
 * installation telemetry and genuine watching activity sessions.
 */
export function PrivacyNoticeModal({ isOpen, onAccept, onDecline }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[3px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-notice-heading"
        onPointerMove={handleLiquidPointerMove}
        onPointerLeave={handleLiquidPointerLeave}
        className="liquid-glass-modal w-full max-w-md rounded-[26px] p-6"
      >
        <div className="w-11 h-11 rounded-full bg-blue-400/18 border border-blue-200/35 text-blue-200 flex items-center justify-center mb-4">
          <ShieldCheck className="w-5 h-5" />
        </div>

        <h2 id="privacy-notice-heading" className="text-lg font-semibold text-white mb-2">
          Desktop Privacy &amp; Analytics
        </h2>

        <p className="text-sm text-zinc-200/85 mb-3 leading-relaxed">
          FOCUS.TUBE Desktop can record anonymous installation details (OS, app version, and
          active watching sessions) to improve reliability and power XP &amp; streaks when signed in.
        </p>

        <ul className="text-xs text-zinc-300/80 space-y-1.5 mb-6 list-disc pl-4">
          <li>No YouTube passwords, cookies, or private browsing history are collected.</li>
          <li>Your Bag (Saved Videos), queue, and theme stay strictly on your device.</li>
          <li>You can change this preference anytime in Settings.</li>
        </ul>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            className="liquid-glass-btn h-11 px-5 rounded-full text-zinc-200 text-sm font-medium cursor-pointer"
          >
            Skip Analytics
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="liquid-glass-blue h-11 px-5 rounded-full text-white text-sm font-medium cursor-pointer"
          >
            Enable &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
