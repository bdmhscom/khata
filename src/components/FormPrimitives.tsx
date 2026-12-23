import React, { useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';

export const formInputCls =
  'w-full h-10 rounded-xl border border-white/12 bg-[#0b0e1c] px-3 text-sm text-white placeholder:text-slate-500 transition focus:border-teal-400/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20';

export const formSelectCls =
  'w-full h-10 rounded-xl border border-white/12 bg-[#0b0e1c] px-3 text-sm text-white transition focus:border-teal-400/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20';

export const formTextareaCls =
  'w-full rounded-xl border border-white/12 bg-[#0b0e1c] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 transition focus:border-teal-400/70 focus:outline-none focus:ring-2 focus:ring-teal-500/20 resize-y';

interface FormModalProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg';
  zIndexClass?: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
  footer: React.ReactNode;
}

const widthClasses = {
  xs: 'max-w-xs',
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

export const FormModal: React.FC<FormModalProps> = ({
  title,
  subtitle,
  icon,
  maxWidth = 'md',
  zIndexClass = 'z-50',
  onClose,
  onSubmit,
  children,
  footer,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={onSubmit}
        className={`flex max-h-[92vh] w-full ${widthClasses[maxWidth]} flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141729] shadow-2xl`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/8 px-5 py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/8 text-slate-200">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-white leading-snug">{title}</h3>
              {subtitle && (
                <p className="truncate text-xs text-slate-400 mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">{children}</div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-white/8 bg-[#101323] px-5 py-3.5 shrink-0">
          {footer}
        </div>
      </form>
    </div>
  );
};

interface FormFieldProps {
  label: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  hint,
  required,
  className = '',
  children,
}) => (
  <label className={`block space-y-1.5 ${className}`}>
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-xs font-medium text-slate-300">
        {label}
        {required && <span className="ml-0.5 text-rose-400">*</span>}
      </span>
      {hint && <span className="text-xs text-slate-500">{hint}</span>}
    </div>
    {children}
  </label>
);

interface FormSwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  accent?: 'teal' | 'emerald' | 'amber' | 'violet' | 'pink';
  onChange: (checked: boolean) => void;
}

const switchActiveBg = {
  teal: 'bg-teal-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  violet: 'bg-violet-500',
  pink: 'bg-pink-500',
};

export const FormSwitch: React.FC<FormSwitchProps> = ({
  label,
  description,
  checked,
  accent = 'teal',
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0b0e1c]/80 px-3.5 py-2.5 text-left transition hover:border-white/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
  >
    <div className="min-w-0">
      <p className="text-sm font-medium text-slate-100">{label}</p>
      {description && <p className="text-xs text-slate-400 mt-0.5">{description}</p>}
    </div>
    <span
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? switchActiveBg[accent] : 'bg-white/15'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
  </button>
);

interface FormActionsProps {
  onCancel: () => void;
  submitLabel: string;
  cancelLabel?: string;
  tone?: 'teal' | 'emerald' | 'amber' | 'violet' | 'indigo' | 'pink' | 'gradient';
  disabled?: boolean;
}

const submitToneCls = {
  teal: 'bg-teal-600 hover:bg-teal-500',
  emerald: 'bg-emerald-600 hover:bg-emerald-500',
  amber: 'bg-amber-600 hover:bg-amber-500',
  violet: 'bg-violet-600 hover:bg-violet-500',
  indigo: 'bg-indigo-600 hover:bg-indigo-500',
  pink: 'bg-pink-600 hover:bg-pink-500',
  gradient: 'bg-gradient-to-r from-teal-500 to-purple-600 hover:opacity-95',
};

export const FormActions: React.FC<FormActionsProps> = ({
  onCancel,
  submitLabel,
  cancelLabel = 'Cancel',
  tone = 'teal',
  disabled,
}) => (
  <>
    <button
      type="button"
      onClick={onCancel}
      className="h-9 rounded-xl border border-white/12 px-4 text-xs font-semibold text-slate-300 transition hover:bg-white/6 hover:text-white whitespace-nowrap"
    >
      {cancelLabel}
    </button>
    <button
      type="submit"
      disabled={disabled}
      className={`h-9 rounded-xl px-4 text-xs font-semibold text-white transition disabled:opacity-50 whitespace-nowrap ${submitToneCls[tone]}`}
    >
      {submitLabel}
    </button>
  </>
);

export const FormError: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2.5 text-xs text-rose-200"
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
      <span>{message}</span>
    </div>
  );
};

interface FormSegmentedOption<T extends string> {
  value: T;
  label: string;
  activeClass: string;
}

export function FormSegmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: FormSegmentedOption<T>[];
  onChange: (next: T) => void;
}) {
  return (
    <div
      className="grid gap-1 rounded-xl border border-white/10 bg-[#0b0e1c] p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={`h-9 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
            value === opt.value
              ? `${opt.activeClass} text-white shadow-sm`
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
