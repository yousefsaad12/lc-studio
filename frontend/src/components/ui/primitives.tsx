import * as React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { X } from 'lucide-react';
import { cn, DIFFICULTY_STYLES, OUTCOME_STYLES, STATUS_STYLES } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'cta' | 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'secondary', size = 'sm', ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5278E8]/60 disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98]',
          {
            // db-studio crisp white primary CTA (like "Download for Windows")
            'bg-[#F4F4F5] text-[#060709] hover:bg-white border border-[#F4F4F5] font-mono':
              variant === 'cta',
            'bg-[#5278E8] text-white hover:bg-[#6387EE] border border-[#5278E8]':
              variant === 'primary',
            'bg-[#0C0D10] text-[#E4E4E7] hover:bg-[#181A20] hover:text-white border border-[#262832]':
              variant === 'secondary',
            'bg-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#14161C] border border-transparent':
              variant === 'ghost',
            'bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30':
              variant === 'danger',
          },
          {
            'h-7 px-2.5 text-[11px]': size === 'xs',
            'h-8 px-3 text-[12px]': size === 'sm',
            'h-9 px-4 text-[13px]': size === 'md',
            'h-10 px-5 text-[13px]': size === 'lg',
          },
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-8 w-full rounded-lg border border-[#262832] bg-[#060709] px-3 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] transition-colors focus:border-[#5278E8] focus:outline-none',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const SelectInput = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'h-8 rounded-lg border border-[#262832] bg-[#060709] px-3 text-[12px] text-[#F4F4F5] transition-colors focus:border-[#5278E8] focus:outline-none',
      className
    )}
    {...props}
  />
));
SelectInput.displayName = 'SelectInput';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full rounded-xl border border-[#262832] bg-[#060709] p-3 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] transition-colors focus:border-[#5278E8] focus:outline-none',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#22242C] bg-[#0C0D10] transition-colors',
        className
      )}
    >
      {children}
    </div>
  );
}

// shadcn-style Radix Tabs
export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn(
      'inline-flex items-center gap-1 border-b border-[#22242C] px-3 pt-1',
      className
    )}
    {...props}
  />
));
TabsList.displayName = 'TabsList';

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'relative px-3 py-2 font-mono text-[12px] text-[#71717A] transition-colors hover:text-[#E4E4E7] data-[state=active]:text-[#F4F4F5] data-[state=active]:after:absolute data-[state=active]:after:bottom-[-1px] data-[state=active]:after:left-0 data-[state=active]:after:right-0 data-[state=active]:after:h-[2px] data-[state=active]:after:bg-[#F4F4F5]',
      className
    )}
    {...props}
  />
));
TabsTrigger.displayName = 'TabsTrigger';

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('focus-visible:outline-none', className)}
    {...props}
  />
));
TabsContent.displayName = 'TabsContent';

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_STYLES[status] ?? STATUS_STYLES.NOT_STARTED;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium',
        s.bg,
        s.border,
        s.text
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', s.dot)} />
      {s.label}
    </span>
  );
}

export function DifficultyText({ difficulty }: { difficulty: string }) {
  const d = DIFFICULTY_STYLES[difficulty] ?? { label: difficulty, text: 'text-zinc-400' };
  return <span className={cn('font-mono text-[13px] font-medium', d.text)}>{d.label}</span>;
}

export function OutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  if (!outcome) return <span className="font-mono text-[12px] text-[#71717A]">—</span>;
  const o = OUTCOME_STYLES[outcome] ?? { label: outcome, text: 'text-zinc-300', bg: 'bg-zinc-500/15' };
  return (
    <span
      className={cn(
        'inline-block rounded-full px-2.5 py-0.5 font-mono text-[12px] font-medium',
        o.bg,
        o.text
      )}
    >
      {o.label}
    </span>
  );
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  widthClass = 'max-w-lg',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  widthClass?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px]" />
        <Dialog.Content
          className={cn(
            'fixed left-1/2 top-1/2 z-50 w-[94vw] -translate-x-1/2 -translate-y-1/2 rounded-[8px] border border-[#262832] bg-[#0C0D10] text-[#F4F4F5] shadow-2xl focus:outline-none',
            widthClass
          )}
        >
          <div className="flex items-center justify-between border-b border-[#22242C] px-5 py-3.5">
            <div>
              <Dialog.Title className="text-[15px] font-semibold text-[#F4F4F5]">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-0.5 text-[12px] text-[#71717A]">
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close className="rounded-[6px] p-1.5 text-[#71717A] transition-colors hover:bg-[#181A20] hover:text-[#F4F4F5]">
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>
          <div className="max-h-[78vh] overflow-y-auto p-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[8px] border border-dashed border-[#262832] bg-[#0C0D10]/70 px-6 py-12 text-center">
      <p className="font-mono text-[13px] font-medium text-[#F4F4F5]">{title}</p>
      <p className="mt-1.5 max-w-md text-[13px] text-[#71717A]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
