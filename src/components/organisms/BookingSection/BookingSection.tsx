'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'

import { Button, Container, Heading, Icon, Label, Section } from '@/components/atoms'
import { FormField, SectionHeader } from '@/components/molecules'
import type { AvailabilityDay } from '@/lib/booking/availability'
import { formatDay, formatSlot } from '@/lib/booking/dates'
import { validateBooking, type BookingField } from '@/lib/booking/validation'
import { cn } from '@/lib/cn'
import { telHref } from '@/lib/links'

export type BookingSectionProps = {
  eyebrow?: string | null
  heading?: string | null
  intro?: string | null
  services: { id: string; title: string }[]
  phone?: string | null
  email?: string | null
  privacyHref?: string | null
  /** Base URL of the appointment endpoints */
  endpoint?: string
}

type Load =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; enabled: boolean; days: AvailabilityDay[] }

type Submit =
  { state: 'idle' | 'sending' } | { state: 'error'; message: string } | { state: 'done' }

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const monthOf = (day: string) => day.slice(0, 7)

function shiftMonth(month: string, delta: number): string {
  const date = new Date(`${month}-01T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + delta)
  return date.toISOString().slice(0, 7)
}

/** Calendar cells of a month, Monday first; null pads the first week */
export function monthGrid(month: string): (string | null)[] {
  const first = new Date(`${month}-01T00:00:00Z`)
  const offset = (first.getUTCDay() + 6) % 7
  const cells: (string | null)[] = Array.from({ length: offset }, () => null)
  for (
    const date = first;
    date.toISOString().startsWith(month);
    date.setUTCDate(date.getUTCDate() + 1)
  ) {
    cells.push(date.toISOString().slice(0, 10))
  }
  return cells
}

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  )

export function BookingSection({
  eyebrow,
  heading,
  intro,
  services,
  phone,
  email,
  privacyHref = '/datenschutz',
  endpoint = '/api/appointments',
}: BookingSectionProps) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [month, setMonth] = useState<string | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [errors, setErrors] = useState<Partial<Record<BookingField, string>>>({})
  const [submit, setSubmit] = useState<Submit>({ state: 'idle' })
  const [booked, setBooked] = useState<{ date: string; time: string } | null>(null)
  const servicesId = useId()
  const cardRef = useRef<HTMLDivElement>(null)

  const fetchAvailability = useCallback(async () => {
    try {
      const response = await fetch(`${endpoint}/availability`, { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as { enabled: boolean; days: AvailabilityDay[] }
      setLoad({ state: 'ready', enabled: data.enabled, days: data.days })
      return data.days
    } catch {
      setLoad({ state: 'error' })
      return null
    }
  }, [endpoint])

  useEffect(() => {
    let active = true
    // State is only set after the request resolves, not synchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchAvailability().then((days) => {
      const first = days?.find((d) => d.slots.some((s) => s.available))
      if (active && first) setMonth((current) => current ?? monthOf(first.date))
    })
    return () => {
      active = false
    }
  }, [fetchAvailability])

  const days = useMemo(
    () => new Map((load.state === 'ready' ? load.days : []).map((d) => [d.date, d])),
    [load],
  )
  const freeDays = [...days.values()].filter((d) => d.slots.some((s) => s.available))
  const firstMonth = freeDays[0] ? monthOf(freeDays[0].date) : null
  const lastMonth = freeDays.at(-1) ? monthOf(freeDays.at(-1)!.date) : null
  const selectedDay = day ? days.get(day) : undefined

  function pickDay(next: string) {
    setDay(next)
    const slots = days.get(next)?.slots.filter((s) => s.available) ?? []
    setTime(slots.length === 1 ? slots[0].time : null)
    setErrors((e) => ({ ...e, date: undefined }))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const payload = {
      date: day ?? '',
      time: time ?? '',
      name: form.get('name'),
      email: form.get('email'),
      phone: form.get('phone'),
      breed: form.get('breed'),
      services: form.getAll('services'),
      message: form.get('message'),
      website: form.get('website'),
    }
    const { errors: nextErrors } = validateBooking(payload)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) {
      setSubmit({ state: 'idle' })
      return
    }

    setSubmit({ state: 'sending' })
    try {
      const response = await fetch(`${endpoint}/book`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = (await response.json().catch(() => ({}))) as {
        message?: string
        errors?: Partial<Record<BookingField, string>>
      }
      if (response.ok) {
        setBooked({ date: payload.date, time: payload.time })
        setSubmit({ state: 'done' })
        // The confirmation is much shorter than the form: keep it in view
        requestAnimationFrame(() => cardRef.current?.scrollIntoView?.({ block: 'start' }))
        return
      }
      if (response.status === 409) {
        // Someone else was faster: refresh the calendar
        setTime(null)
        await fetchAvailability()
      }
      if (result.errors) setErrors(result.errors)
      setSubmit({
        state: 'error',
        message: result.message ?? 'Leider ist etwas schiefgelaufen. Bitte versuche es nochmals.',
      })
    } catch {
      setSubmit({
        state: 'error',
        message: 'Leider ist etwas schiefgelaufen. Bitte versuche es nochmals oder ruf uns an.',
      })
    }
  }

  const contactFallback = (
    <p className="text-secondary-600">
      {phone ? (
        <>
          Ruf uns gern an:{' '}
          <a
            href={telHref(phone)}
            className="font-semibold text-primary-700 underline-offset-4 hover:underline"
          >
            {phone}
          </a>
        </>
      ) : email ? (
        <>
          Schreib uns gern:{' '}
          <a
            href={`mailto:${email}`}
            className="font-semibold text-primary-700 underline-offset-4 hover:underline"
          >
            {email}
          </a>
        </>
      ) : null}
    </p>
  )

  let body
  if (submit.state === 'done' && booked) {
    body = (
      <div role="status" className="flex flex-col items-center gap-4 py-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary-100 text-primary-700">
          <Icon name="check" className="size-7" />
        </span>
        <Heading level={3} size={4}>
          Vielen Dank für deine Anfrage!
        </Heading>
        <p className="max-w-lg text-secondary-600">
          Wir haben deinen Wunschtermin am{' '}
          <strong className="text-foreground">{formatSlot(booked.date, booked.time)}</strong> für
          dich reserviert. Verbindlich gebucht ist er, sobald wir ihn dir per E-Mail bestätigen.
        </p>
      </div>
    )
  } else if (load.state === 'loading') {
    body = (
      <p role="status" className="py-16 text-center text-secondary-500">
        Freie Termine werden geladen …
      </p>
    )
  } else if (load.state === 'error') {
    body = (
      <div className="flex flex-col items-center gap-4 py-12 text-center">
        <p>Die freien Termine konnten nicht geladen werden.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => fetchAvailability()}>
          Nochmals versuchen
        </Button>
        {contactFallback}
      </div>
    )
  } else if (!load.enabled || !freeDays.length) {
    body = (
      <div className="flex flex-col items-center gap-3 py-12 text-center">
        <p className="text-lg">
          {load.enabled
            ? 'Aktuell sind leider keine Termine online frei.'
            : 'Die Onlinebuchung ist gerade nicht verfügbar.'}
        </p>
        {contactFallback}
      </div>
    )
  } else {
    const shownMonth = month ?? firstMonth!
    body = (
      <form
        noValidate
        onSubmit={onSubmit}
        className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
      >
        <fieldset className="flex flex-col gap-6">
          <legend className="sr-only">Termin wählen</legend>
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <Heading level={3} size={5}>
                1. Termin wählen
              </Heading>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(shownMonth, -1))}
                  disabled={!firstMonth || shownMonth <= firstMonth}
                  aria-label="Vorheriger Monat"
                  className="rounded-full p-2 text-secondary-700 transition hover:bg-secondary-50 disabled:opacity-30"
                >
                  <Icon name="chevron-left" className="size-5" />
                </button>
                <span className="min-w-32 text-center font-semibold capitalize" aria-live="polite">
                  {monthLabel(shownMonth)}
                </span>
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(shownMonth, 1))}
                  disabled={!lastMonth || shownMonth >= lastMonth}
                  aria-label="Nächster Monat"
                  className="rounded-full p-2 text-secondary-700 transition hover:bg-secondary-50 disabled:opacity-30"
                >
                  <Icon name="chevron-right" className="size-5" />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-sm">
              {WEEKDAYS.map((w) => (
                <span key={w} className="pb-1 text-xs font-semibold text-secondary-500" aria-hidden>
                  {w}
                </span>
              ))}
              {monthGrid(shownMonth).map((cell, index) => {
                if (!cell) return <span key={`pad-${index}`} />
                const entry = days.get(cell)
                const free = entry?.slots.some((s) => s.available)
                const selected = cell === day
                return (
                  <button
                    key={cell}
                    type="button"
                    disabled={!free}
                    onClick={() => pickDay(cell)}
                    aria-pressed={selected}
                    aria-label={`${formatDay(cell)}${free ? '' : ', nicht verfügbar'}`}
                    className={cn(
                      'mx-auto flex size-10 items-center justify-center rounded-full text-sm transition sm:size-11',
                      free
                        ? 'bg-primary-100 font-semibold text-secondary-800 hover:bg-primary-200'
                        : 'cursor-default text-secondary-300',
                      selected && 'bg-secondary-700 text-white hover:bg-secondary-700',
                    )}
                  >
                    {Number(cell.slice(8))}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">
              {day ? formatDay(day) : 'Wähle zuerst einen Tag aus.'}
            </p>
            {selectedDay ? (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Uhrzeit">
                {selectedDay.slots.map((slot) => (
                  <button
                    key={slot.time}
                    type="button"
                    disabled={!slot.available}
                    aria-pressed={slot.time === time}
                    onClick={() => {
                      setTime(slot.time)
                      setErrors((e) => ({ ...e, date: undefined }))
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-full border-2 px-5 py-2 text-sm font-semibold transition',
                      slot.time === time
                        ? 'border-secondary-700 bg-secondary-700 text-white'
                        : slot.available
                          ? 'border-primary-400 text-secondary-800 hover:bg-primary-50'
                          : 'cursor-not-allowed border-secondary-100 text-secondary-300 line-through',
                    )}
                  >
                    <Icon name="clock" className="size-4" />
                    {slot.time} Uhr
                    {slot.available ? null : <span className="sr-only">(vergeben)</span>}
                  </button>
                ))}
              </div>
            ) : null}
            {errors.date ? <p className="text-sm text-red-700">{errors.date}</p> : null}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-6">
          <legend className="sr-only">Deine Angaben</legend>
          <Heading level={3} size={5}>
            2. Deine Angaben
          </Heading>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField name="name" label="Name" required width={50} error={errors.name} />
            <FormField
              name="breed"
              label="Rasse deines Hundes"
              required
              width={50}
              error={errors.breed}
            />
            <FormField
              name="email"
              label="E-Mail"
              type="email"
              required
              width={50}
              error={errors.email}
            />
            <FormField
              name="phone"
              label="Telefon"
              type="tel"
              required
              width={50}
              error={errors.phone}
            />
            <div
              className="flex flex-col gap-2 sm:col-span-2"
              role="group"
              aria-labelledby={servicesId}
            >
              <Label id={servicesId} required>
                Leistungen
              </Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {services.map((service) => (
                  <label
                    key={service.id}
                    className="flex cursor-pointer items-center gap-3 rounded-theme-sm border border-secondary-100 bg-white px-4 py-3 text-sm transition has-checked:border-primary-500 has-checked:bg-primary-50"
                  >
                    <input
                      type="checkbox"
                      name="services"
                      value={service.id}
                      className="size-4 accent-primary-600"
                    />
                    {service.title}
                  </label>
                ))}
              </div>
              {errors.services ? <p className="text-sm text-red-700">{errors.services}</p> : null}
            </div>
            <FormField
              name="message"
              label="Nachricht (optional)"
              type="textarea"
              placeholder="z.B. Alter, Fellzustand oder Besonderheiten deines Hundes"
              error={errors.message}
            />
            {/* Honeypot for bots, hidden from people and screen readers */}
            <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
              <label>
                Website
                <input type="text" name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-theme bg-primary-50 p-5">
            <p className="flex items-center gap-2 font-semibold">
              <Icon name="calendar" className="size-5 text-primary-700" />
              {day && time ? formatSlot(day, time) : 'Noch kein Termin gewählt'}
            </p>
            <p className="text-sm text-secondary-600">
              Deine Anfrage reserviert den Termin. Verbindlich ist er nach unserer Bestätigung per
              E-Mail. Deine Angaben verwenden wir nur für den Termin
              {privacyHref ? (
                <>
                  {' '}
                  (siehe{' '}
                  <a href={privacyHref} className="text-primary-700 underline underline-offset-4">
                    Datenschutzerklärung
                  </a>
                  )
                </>
              ) : null}
              .
            </p>
            {submit.state === 'error' ? (
              <p role="alert" className="text-red-700">
                {submit.message}
              </p>
            ) : null}
            <div>
              <Button type="submit" size="lg" disabled={submit.state === 'sending'}>
                <Icon name="send" className="size-5" />
                {submit.state === 'sending' ? 'Wird gesendet …' : 'Termin anfragen'}
              </Button>
            </div>
          </div>
        </fieldset>
      </form>
    )
  }

  return (
    <Section tone="tint" id="termin" className="scroll-mt-24">
      <Container className="flex flex-col gap-10">
        <SectionHeader eyebrow={eyebrow} heading={heading} intro={intro} />
        <div
          ref={cardRef}
          className="relative scroll-mt-28 rounded-theme bg-white p-6 shadow-lg ring-1 shadow-secondary-900/5 ring-secondary-100 md:p-10"
        >
          {body}
        </div>
      </Container>
    </Section>
  )
}
