import { X, Sparkles, ArrowRight, ShieldAlert, CheckCircle2 } from 'lucide-react';

export default function FutureFeatureModal({ feature, onClose, onNavigateToEmailDemo }) {
  if (!feature) return null;

  const Icon = feature.icon || ShieldAlert;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-[#0d1527] p-6 shadow-2xl shadow-cyan-950/50 transition-all sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close dialog"
          onClick={onClose}
          className="absolute top-5 right-5 rounded-lg border border-slate-700/60 p-2 text-slate-400 hover:border-slate-500 hover:text-slate-100 transition-colors"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className={`p-3 rounded-xl ${feature.bg || 'bg-cyan-500/10'} ${feature.color || 'text-cyan-400'}`}>
            <Icon size={26} />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-400/10 text-cyan-300 border border-cyan-400/20">
              <Sparkles size={12} /> Security Analysis Channel
            </span>
            <h3 id="modal-title" className="text-xl font-bold text-white mt-1">
              {feature.title}
            </h3>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-300 mb-5">
          {feature.description}
        </p>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 mb-6 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
            Evaluation Capabilities
          </p>
          <ul className="text-xs space-y-1.5 text-slate-300">
            {feature.details?.map((detail, index) => (
              <li key={index} className="flex items-start gap-2">
                <CheckCircle2 size={14} className="text-cyan-400 shrink-0 mt-0.5" />
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 hover:border-slate-500 text-sm font-medium text-slate-300 transition-colors text-center"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onNavigateToEmailDemo) onNavigateToEmailDemo();
            }}
            className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm font-semibold transition-colors shadow-lg shadow-cyan-500/20"
          >
            Open Scanner <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
