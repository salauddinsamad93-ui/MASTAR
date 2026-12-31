import { useEffect } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useBackLayer, useBackNav, useBodyScrollLock } from '../lib/backNavigation';
import { SELLER_TERMS_SECTIONS } from '../lib/policies';
import { Language } from '../types/mastar';

interface MastarTermsModalProps {
  open: boolean;
  lang: Language;
  onClose: () => void;
  onAccept?: () => void;
}

export function MastarTermsModal({
  open,
  lang,
  onClose,
  onAccept,
}: MastarTermsModalProps) {
  const { stepBack } = useBackNav();
  useBackLayer(open, onClose);
  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'bn'
          ? 'MASTAR WEB SELLER শর্তাবলী ও নীতিমালা'
          : 'MASTAR WEB SELLER Terms, Prohibited Items & Privacy Policy'
      }
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden dark:bg-slate-900 dark:border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0 dark:border-slate-700 dark:bg-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!stepBack()) onClose();
              }}
              aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go back'}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-indigo-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 leading-snug dark:text-slate-100">
                {lang === 'bn'
                  ? 'MASTAR WEB SELLER শর্তাবলী ও প্রাইভেসি পলিসি'
                  : 'MASTAR WEB SELLER Terms & Platform Policies'}
              </h2>
              <p className="text-[11px] text-slate-500 leading-snug mt-0.5 dark:text-slate-400">
                {lang === 'bn'
                  ? 'সেলার শর্তাবলী, নিষিদ্ধ পণ্য নীতি এবং ক্রেতার তথ্যের সুরক্ষা'
                  : 'Seller Terms & Conditions, Prohibited Items Policy & Privacy Policy'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close terms modal'}
            className="w-9 h-9 rounded-lg hover:bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5 text-xs text-amber-900 leading-relaxed dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              {lang === 'bn'
                ? 'MASTAR প্ল্যাটফর্মে অনলাইন দোকান পরিচালনা করতে সকল সেলারকে নিচের নীতিমালা ও আইনি দায়বদ্ধতা মেনে চলতে হবে।'
                : 'By creating or operating a store on MASTAR, you legally agree to uphold these merchant standards, prohibited-item bans, and customer data privacy protections.'}
            </span>
          </div>

          <div className="space-y-3">
            {SELLER_TERMS_SECTIONS.map((sec) => {
              const Icon = sec.icon;
              return (
                <div
                  key={sec.enTitle}
                  className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${sec.iconTint}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? sec.bnTitle : sec.enTitle}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pl-9 dark:text-slate-400">
                    {lang === 'bn' ? sec.bnBody : sec.enBody}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5 shrink-0 dark:border-slate-700 dark:bg-slate-950">
          {onAccept ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer dark:text-slate-300 dark:bg-slate-900 dark:border-slate-700 dark:hover:bg-slate-700"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
              <button
                type="button"
                onClick={onAccept}
                className="min-h-[40px] px-5 text-xs font-semibold text-cta-fg bg-cta-bg hover:bg-cta-hover rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'আমি সম্মত হচ্ছি' : 'I Agree & Accept'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-5 text-xs font-semibold text-cta-fg bg-cta-bg hover:bg-cta-hover rounded-lg cursor-pointer"
            >
              {lang === 'bn' ? 'বুঝেছি / বন্ধ করুন' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
