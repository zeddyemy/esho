import { useEffect, useRef, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { ArrowRight, Check } from 'lucide-react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSubmitInquiry } from '@/hooks/api/inquiries'
import { emptyInquiry, inquirySchema, MIN_FILL_TIME_MS } from '@/lib/schemas/inquiry'
import { cn } from '@/lib/utils'
import type { AnyFieldApi } from '@tanstack/react-form'

const fieldClass =
  'border-ink/40 bg-paper-2/50 px-3.5 text-base shadow-none transition-colors hover:border-ink/60 focus-visible:border-ring focus-visible:ring-ring/20 aria-invalid:border-destructive md:text-[0.9375rem]'

interface InquiryFormProps {
  projectTypes: Array<string>
  budgets: Array<string>
  defaultType?: string
  responseNote: string
  email: string
}

export function InquiryForm({ projectTypes, budgets, defaultType, responseNote, email }: InquiryFormProps) {
  const formRef = useRef<HTMLFormElement>(null)
  const confirmationRef = useRef<HTMLDivElement>(null)
  const openedAt = useRef(Date.now())
  const [submittedName, setSubmittedName] = useState<string | null>(null)
  const mutation = useSubmitInquiry()

  useEffect(() => {
    if (submittedName) {
      confirmationRef.current?.focus({ preventScroll: true })
      confirmationRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [submittedName])

  const form = useForm({
    defaultValues: {
      ...emptyInquiry,
      projectType: defaultType && projectTypes.includes(defaultType) ? defaultType : '',
    },
    // Validate on the first submit, then live while the visitor fixes fields.
    // (A form-level onBlur validator left stale errors that blocked resubmits.)
    validationLogic: revalidateLogic({ mode: 'submit', modeAfterSubmission: 'change' }),
    validators: { onDynamic: inquirySchema },
    onSubmitInvalid: () => {
      // Wait for the fields to render their validation state before moving focus.
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
        first?.focus({ preventScroll: true })
        first?.scrollIntoView({ block: 'center' })
      })
    },
    onSubmit: async ({ value }) => {
      // Autofill can beat the server's minimum fill time, which silently discards fast submissions.
      const remaining = MIN_FILL_TIME_MS - (Date.now() - openedAt.current)
      if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining))

      // Errors are shown via mutation.isError; don't leave the rejection unhandled.
      const ok = await mutation
        .mutateAsync({ ...value, elapsedMs: Date.now() - openedAt.current })
        .then(
          () => true,
          () => false,
        )
      if (ok) setSubmittedName(value.name.trim().split(/\s+/)[0])
    },
  })

  if (submittedName) {
    return (
      <div
        ref={confirmationRef}
        tabIndex={-1}
        className="scroll-mt-24 border border-line bg-paper-2 p-6 outline-none sm:p-8"
        role="status"
      >
        <span className="flex size-10 items-center justify-center rounded-full bg-cobalt text-cobalt-ink">
          <Check className="size-5" />
        </span>
        <h2 className="section-title mt-5 font-display wrap-anywhere">Thank you, {submittedName}.</h2>
        <p className="mt-3 max-w-md text-mute">Your message has arrived. {responseNote}</p>
        <Button
          variant="outline"
          className="mt-6"
          onClick={() => {
            form.reset()
            openedAt.current = Date.now()
            setSubmittedName(null)
            requestAnimationFrame(() => formRef.current?.querySelector('input')?.focus())
          }}
        >
          Send another message
        </Button>
      </div>
    )
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
      className="relative grid items-start gap-5 sm:grid-cols-2"
    >
      <form.Field name="name">
        {(field) => (
          <FormField field={field} label="Your name">
            <TextInput field={field} autoComplete="name" placeholder="Full name" required />
          </FormField>
        )}
      </form.Field>

      <form.Field name="email">
        {(field) => (
          <FormField field={field} label="Email">
            <TextInput field={field} type="email" autoComplete="email" placeholder="you@example.com" required />
          </FormField>
        )}
      </form.Field>

      <form.Field name="company">
        {(field) => (
          <FormField field={field} label="Company" hint="Optional">
            <TextInput field={field} autoComplete="organization" placeholder="Company name" />
          </FormField>
        )}
      </form.Field>

      <form.Field name="timeline">
        {(field) => (
          <FormField field={field} label="Timeline" hint="Optional">
            <TextInput field={field} placeholder="e.g. Within 3 months" />
          </FormField>
        )}
      </form.Field>

      {projectTypes.length > 0 ? (
        <form.Field name="projectType">
          {(field) => (
            <FormField field={field} label="Project type" hint="Optional" className={!budgets.length ? 'sm:col-span-2' : undefined}>
              <ChoiceInput field={field} options={projectTypes} placeholder="Select a project type" />
            </FormField>
          )}
        </form.Field>
      ) : null}

      {budgets.length > 0 ? (
        <form.Field name="budget">
          {(field) => (
            <FormField field={field} label="Budget" hint="Optional" className={!projectTypes.length ? 'sm:col-span-2' : undefined}>
              <ChoiceInput field={field} options={budgets} placeholder="Select a range" />
            </FormField>
          )}
        </form.Field>
      ) : null}

      <form.Field name="message">
        {(field) => (
          <FormField field={field} label="About the project" hint="At least 20 characters" className="sm:col-span-2">
            <Textarea
              id={field.name}
              name={field.name}
              required
              rows={4}
              maxLength={4000}
              aria-describedby={field.name + '-hint'}
              placeholder="What are you building, who is it for, and where are you stuck?"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              {...validationProps(field)}
              className={cn(fieldClass, 'min-h-32 resize-y py-3 leading-relaxed')}
            />
          </FormField>
        )}
      </form.Field>

      {/* Honeypot: hidden from people and assistive tech, tempting to bots. */}
      <form.Field name="website">
        {(field) => (
          <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label htmlFor="website">Website</label>
            <input
              id="website"
              tabIndex={-1}
              autoComplete="off"
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
            />
          </div>
        )}
      </form.Field>

      <div className="flex flex-col items-stretch gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:gap-5">
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" disabled={isSubmitting} className="h-11">
              {isSubmitting ? 'Sending' : 'Send message'}
              <ArrowRight data-icon="inline-end" />
            </Button>
          )}
        </form.Subscribe>
        {responseNote ? <p className="text-sm text-mute max-sm:text-center">{responseNote}</p> : null}
      </div>

      {mutation.isError ? (
        <Alert variant="destructive" className="sm:col-span-2">
          <AlertDescription>
            <p>
              {mutation.error.message || 'That did not send.'} You can also email{' '}
              <a href={`mailto:${email}`} className="link-static wrap-anywhere">{email}</a>.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}
    </form>
  )
}

function TextInput({
  field,
  ...props
}: { field: AnyFieldApi } & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'id'>) {
  return (
    <Input
      id={field.name}
      name={field.name}
      value={field.state.value as string}
      onBlur={field.handleBlur}
      onChange={(e) => field.handleChange(e.target.value)}
      {...validationProps(field)}
      className={cn(fieldClass, 'h-11')}
      {...props}
    />
  )
}

function ChoiceInput({ field, options, placeholder }: { field: AnyFieldApi; options: Array<string>; placeholder: string }) {
  return (
    <Select value={field.state.value as string} onValueChange={(v) => field.handleChange(v.trim())}>
      <SelectTrigger
        id={field.name}
        onBlur={field.handleBlur}
        {...validationProps(field)}
        className={cn(
          fieldClass,
          'w-full min-w-0 cursor-pointer data-[size=default]:h-11 data-[state=open]:border-ring [&_svg]:opacity-100',
        )}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="start" className="w-(--radix-select-trigger-width)">
        <SelectGroup>
          {/* Radix reserves the empty string for the placeholder. Saved options are trimmed and non-empty. */}
          {field.state.value ? (
            <SelectItem value=" " className="cursor-pointer py-2.5 text-mute">Clear selection</SelectItem>
          ) : null}
          {options.map((option) => (
            <SelectItem key={option} value={option} className="cursor-pointer py-2.5 wrap-anywhere">
              {option}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function fieldErrors(field: AnyFieldApi): Array<string> {
  return (field.state.meta.errors as Array<unknown>)
    .map((e) => (typeof e === 'string' ? e : (e as { message?: string } | undefined)?.message))
    .filter((m): m is string => Boolean(m))
}

function validationProps(field: AnyFieldApi) {
  const invalid = fieldErrors(field).length > 0
  return {
    'aria-invalid': invalid,
    'aria-errormessage': invalid ? field.name + '-error' : undefined,
  }
}

function FormField({
  field,
  label,
  hint,
  className,
  children,
}: {
  field: AnyFieldApi
  label: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  const errors = fieldErrors(field)
  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <Label htmlFor={field.name} className="text-sm">{label}</Label>
        {hint ? <span id={field.name + '-hint'} className="text-xs text-mute">{hint}</span> : null}
      </div>
      {children}
      {errors[0] ? (
        <p id={field.name + '-error'} className="text-sm text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : null}
    </div>
  )
}
