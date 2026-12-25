import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Apple,
  Book,
  BookOpen,
  Brain,
  Briefcase,
  ShoppingCart,
  Code2,
  Droplets,
  Dumbbell,
  Footprints,
  Heart,
  Home,
  List,
  Moon,
  PenLine,
  Star,
  X,
} from 'lucide-react';
import { cn } from '../lib/utils';

const ICONS: Record<string, typeof List> = {
  list: List,
  briefcase: Briefcase,
  home: Home,
  book: Book,
  cart: ShoppingCart,
  heart: Heart,
  star: Star,
  code: Code2,
  droplets: Droplets,
  'book-open': BookOpen,
  dumbbell: Dumbbell,
  brain: Brain,
  moon: Moon,
  footprints: Footprints,
  apple: Apple,
  pen: PenLine,
};

export const EntityIcon = ({ name, size = 15 }: { name: string; size?: number }) => {
  const Icon = ICONS[name] ?? List;
  return <Icon size={size} strokeWidth={1.9} />;
};

export const Modal = ({
  open,
  onClose,
  children,
  className,
  width,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  width?: number;
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="modal-root">
      <div className="scrim" onClick={onClose} />
      <div
        className={cn('modal', className)}
        style={width ? { maxWidth: width } : undefined}
        role="dialog"
        aria-modal="true"
      >
        <button className="modal-x" onClick={onClose} aria-label="close">
          <X size={17} />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
};

export const Segmented = <T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) => (
  <div className="segmented" role="tablist">
    {options.map((o) => (
      <button
        key={o.value}
        role="tab"
        aria-selected={o.value === value}
        className={cn('seg', o.value === value && 'is-active')}
        onClick={() => onChange(o.value)}
        type="button"
      >
        {o.label}
      </button>
    ))}
  </div>
);

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field">
    <span className="field-label">{label}</span>
    {children}
  </label>
);

export const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Modal open={open} onClose={onClose} width={430}>
    <h2 className="modal-title">{title}</h2>
    <p className="modal-text">{message}</p>
    <div className="modal-actions">
      <button className="btn btn-ghost" onClick={onClose} type="button">
        {cancelLabel}
      </button>
      <button
        className={cn('btn', danger ? 'btn-danger' : 'btn-primary')}
        onClick={() => {
          onConfirm();
          onClose();
        }}
        type="button"
      >
        {confirmLabel}
      </button>
    </div>
  </Modal>
);
