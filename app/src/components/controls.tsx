/**
 * The only place native form elements may appear (enforced by scripts/lint-controls.mjs).
 * - input / textarea are REAL elements restyled with `appearance: none` (iOS keyboard, paste and autofill need them).
 * - file picker is a real hidden input behind a custom button.
 * - select, checkbox, radio, switch and date are replaced with Radix-based controls.
 */
import { Fragment, useId, useRef, useState, type ReactNode, type ChangeEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Switch from '@radix-ui/react-switch'
import * as Checkbox from '@radix-ui/react-checkbox'
import * as Radio from '@radix-ui/react-radio-group'
import { Check, ChevronsUpDown, X, Upload } from 'lucide-react'

type FieldShell = { label: string; hint?: string; error?: string; optional?: boolean }
const Shell = ({ id, label, hint, error, optional, children }: FieldShell & { id: string; children: ReactNode }) => (
  <div className="grid gap-1.5">
    <label htmlFor={id} className="font-semibold flex items-baseline justify-between gap-2"><span>{label}</span>{optional && <span className="label-caps">Optional</span>}</label>
    {children}
    {error ? <p id={`${id}-d`} className="text-error flex gap-1.5 items-start" role="alert"><X size={16} className="mt-1 shrink-0" aria-hidden />{error}</p> : hint ? <p id={`${id}-d`} className="text-muted text-sm">{hint}</p> : null}
  </div>
)

export function TextField({ label, hint, error, optional, value, onChange, placeholder, inputMode, maxLength, secret }: FieldShell & { value: string; onChange: (v: string) => void; placeholder?: string; inputMode?: 'text' | 'numeric' | 'url'; maxLength?: number; /** hides what is typed (a passphrase) and keeps the browser from saving it */ secret?: boolean }) {
  const id = useId()
  return (
    <Shell id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="field-wrap">
        <input id={id} className="field" type={secret ? 'password' : 'text'} autoComplete={secret ? 'off' : undefined} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={value} placeholder={placeholder} inputMode={inputMode} maxLength={maxLength} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-d` : undefined}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value)} />
        {value && <button type="button" className="field-clear" aria-label={`Clear ${label}`} onClick={() => onChange('')}><X size={16} aria-hidden /></button>}
      </div>
    </Shell>
  )
}

export function TextArea({ label, hint, error, optional, value, onChange, placeholder, rows = 4, mono }: FieldShell & { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number; mono?: boolean }) {
  const id = useId()
  return (
    <Shell id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea id={id} rows={rows} className={`field ${mono ? 'mono !text-[0.9375rem]' : ''}`} value={value} placeholder={placeholder} aria-invalid={!!error} aria-describedby={error || hint ? `${id}-d` : undefined}
        onChange={(e) => onChange(e.target.value)} />
    </Shell>
  )
}

/** Switch: ink track, tape thumb. Whole row is the hit target. */
export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4 min-h-14 py-1">
      <label htmlFor={id} className="min-w-0"><span className="block font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</label>
      <Switch.Root id={id} checked={checked} onCheckedChange={onChange} className="rw-switch"><Switch.Thumb className="rw-switch-thumb" /></Switch.Root>
    </div>
  )
}

export function Check_({ label, hint, checked, onChange, disabled }: { label: ReactNode; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <div className="flex items-start gap-3 min-h-12 py-2">
      <Checkbox.Root id={id} checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} className="rw-check mt-0.5"><Checkbox.Indicator><Check size={18} strokeWidth={3.5} aria-hidden /></Checkbox.Indicator></Checkbox.Root>
      <label htmlFor={id} className="min-w-0 pt-0.5"><span className="block">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</label>
    </div>
  )
}
export { Check_ as Checkbox }

export type Opt<T extends string> = { value: T; label: string; sub?: string; /** a heading shown above the first option of each group (Picker) */ group?: string; /** colours the sub line: ok = passed, bad = failed */ tone?: 'ok' | 'bad' }
/** Card radios (e.g. Short / Long form). */
export function RadioCards<T extends string>({ label, value, onChange, options, cols = 2 }: { label: string; value: T; onChange: (v: T) => void; options: Opt<T>[]; cols?: 1 | 2 }) {
  const lid = useId()
  return (
    <div className="grid gap-2"><span className="font-semibold" id={lid}>{label}</span>
      <Radio.Root value={value} onValueChange={(v) => onChange(v as T)} aria-labelledby={lid} className={`grid gap-3 ${cols === 2 ? 'grid-cols-2' : '[grid-template-columns:minmax(0,1fr)]'}`}>
        {options.map((o) => (
          <Radio.Item key={o.value} value={o.value} className="rw-card-radio"><span className="font-semibold block text-left pr-6 break-words">{o.label}</span>{o.sub && <span className={`text-sm block text-left ${cols === 2 ? 'mono text-muted whitespace-nowrap' : 'break-words mt-1'} ${o.tone === 'ok' ? 'rw-tone-ok' : o.tone === 'bad' ? 'rw-tone-bad' : cols === 2 ? '' : 'text-muted'}`}>{o.sub}</span>}
            <Radio.Indicator forceMount className="rw-card-dot" /></Radio.Item>))}
      </Radio.Root>
    </div>
  )
}

/** Segmented control: a track with a raised selected segment. */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: Opt<T>[] }) {
  return (
    <Radio.Root value={value} onValueChange={(v) => onChange(v as T)} aria-label={label} className="rw-seg" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}>
      {options.map((o) => <Radio.Item key={o.value} value={o.value} className="rw-seg-item">{o.label}</Radio.Item>)}
    </Radio.Root>
  )
}

/** Filter chips: one choice from a short list, with a count on each. A horizontally scrolling row on a phone. Radix radio group underneath. */
export function FilterChips<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string; count: number }[] }) {
  return (
    <Radio.Root value={value} onValueChange={(v) => onChange(v as T)} aria-label={label} orientation="horizontal" className="rw-filters">
      {options.map((o) => <Radio.Item key={o.value} value={o.value} className="rw-filter" aria-label={`${o.label}, ${o.count}`}>{o.label}<b aria-hidden>{o.count}</b></Radio.Item>)}
    </Radio.Root>
  )
}

/** Select replacement: a field-looking button that opens a bottom sheet (phone) or centred dialog (wide) of radio rows. */
export function Picker<T extends string>({ label, value, onChange, options, hint, empty = 'Choose', disabled }: { label: string; value: T | ''; onChange: (v: T) => void; options: Opt<T>[]; hint?: string; /** shown while nothing is chosen */ empty?: string; disabled?: boolean }) {
  const id = useId(); const [open, setOpen] = useState(false); const cur = options.find((o) => o.value === value)
  return (
    <div className="grid gap-1.5">
      <span id={`${id}-l`} className="font-semibold">{label}</span>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger id={id} disabled={disabled} aria-labelledby={`${id}-l ${id}`} className="field picker-trigger disabled:opacity-60"><span className="truncate">{cur?.label ?? empty}</span><ChevronsUpDown size={18} className="shrink-0 text-muted" aria-hidden /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="rw-overlay" />
          <Dialog.Content className="rw-sheet" aria-describedby={undefined}>
            <div className="mx-auto my-2 h-1.5 w-12 rounded-full bg-linestrong md:hidden" aria-hidden />
            <Dialog.Title className="text-xl mb-2">{label}</Dialog.Title>
            <Radio.Root value={value} onValueChange={(v) => { onChange(v as T); setOpen(false) }} aria-label={label} className="grid">
              {options.map((o, i) => (<Fragment key={o.value}>{o.group && o.group !== options[i - 1]?.group && <span className="label-caps mt-4 mb-1 block">{o.group}</span>}
                <Radio.Item value={o.value} className="rw-pick-row"><span className="min-w-0 text-left"><span className="block font-semibold">{o.label}</span>{o.sub && <span className="block text-sm text-muted">{o.sub}</span>}</span>
                  <Radio.Indicator className="shrink-0"><Check size={20} strokeWidth={3} aria-hidden /></Radio.Indicator></Radio.Item></Fragment>))}
            </Radio.Root>
            <Dialog.Close className="btn quiet w-full mt-3">Close</Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {hint && <p className="text-muted text-sm">{hint}</p>}
    </div>
  )
}

/** Bottom sheet for editors and details. */
export function Sheet({ open, onOpenChange, title, description, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="rw-overlay" />
        <Dialog.Content className="rw-sheet rw-sheet-tall" aria-describedby={description ? undefined : undefined}>
          <div className="mx-auto my-2 h-1.5 w-12 rounded-full bg-linestrong md:hidden" aria-hidden />
          <div className="flex items-start justify-between gap-3 mb-3"><Dialog.Title className="text-xl">{title}</Dialog.Title><Dialog.Close className="btn quiet !min-h-11 !w-11 !p-0" aria-label="Close"><X size={20} /></Dialog.Close></div>
          {description && <Dialog.Description className="text-muted mb-3">{description}</Dialog.Description>}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** File picker: real input kept hidden (so the OS picker works), custom button on top. */
export function FileButton({ label, accept, onFile, onFiles, className = 'btn quiet' }: { label: string; accept?: string; onFile?: (f: File) => void; /** several at once */ onFiles?: (f: File[]) => void; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  return (<>
    <input ref={ref} type="file" accept={accept} multiple={!!onFiles} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const L = [...(e.target.files ?? [])]; if (L.length) { if (onFiles) onFiles(L); else onFile?.(L[0]) } e.target.value = '' }} />
    <button type="button" className={className} onClick={() => ref.current?.click()}><Upload size={18} aria-hidden />{label}</button>
  </>)
}
