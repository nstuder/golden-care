import type {
  CollectionAfterChangeHook,
  CollectionBeforeChangeHook,
  CollectionConfig,
} from 'payload'
import { ValidationError } from 'payload'

import { authenticated } from '@/access'
import {
  availability,
  isBookableSlot,
  slotKey,
  toBookingConfig,
  bookingWindow,
} from '@/lib/booking/availability'
import { berlinDay, formatDay, isIsoDay } from '@/lib/booking/dates'
import {
  appointmentCancelled,
  appointmentConfirmed,
  appointmentRejected,
  requestReceived,
  salonNotification,
  type AppointmentMail,
  type Mail,
} from '@/lib/booking/emails'
import { clientIp, createRateLimiter } from '@/lib/booking/rateLimit'
import { validateBooking } from '@/lib/booking/validation'
import { serverURL } from '@/lib/env'
import { isValidTime } from '@/lib/hours'
import { formatAddress, toSiteInfo } from '@/lib/site'

export const appointmentStatuses = [
  { label: 'Angefragt', value: 'requested' },
  { label: 'Bestätigt', value: 'confirmed' },
  { label: 'Abgelehnt', value: 'rejected' },
  { label: 'Storniert', value: 'cancelled' },
] as const

export type AppointmentStatus = (typeof appointmentStatuses)[number]['value']

/** Requested and confirmed appointments occupy their slot */
export const isActiveStatus = (status: unknown) => status === 'requested' || status === 'confirmed'

type AppointmentData = {
  id?: string
  status?: AppointmentStatus | null
  date?: string | null
  time?: string | null
  name?: string | null
  email?: string | null
  phone?: string | null
  breed?: string | null
  services?: (string | { id: string; title?: string | null })[] | null
  message?: string | null
  notifyCustomer?: boolean | null
}

const computeSlot: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const merged = { ...(originalDoc as AppointmentData | undefined), ...data } as AppointmentData
  const day = isIsoDay(merged.date) ? merged.date : merged.date ? berlinDay(merged.date) : null
  const time = merged.time?.trim()
  if (!day || !isValidTime(time)) return data

  const slot = slotKey(day, time)
  const status = merged.status ?? 'requested'
  const id = originalDoc?.id as string | undefined

  if (isActiveStatus(status)) {
    const clash = await req.payload.find({
      collection: 'appointments',
      where: {
        and: [{ slotLock: { equals: slot } }, ...(id ? [{ id: { not_equals: id } }] : [])],
      },
      limit: 1,
      depth: 0,
      pagination: false,
      req,
    })
    if (clash.docs.length) {
      throw new ValidationError({
        collection: 'appointments',
        errors: [{ path: 'time', message: 'Zu dieser Zeit ist bereits ein Termin eingetragen.' }],
      })
    }
  }

  return {
    ...data,
    // Midday UTC keeps the same calendar day in Berlin
    date: `${day}T12:00:00.000Z`,
    time,
    day,
    slot,
    // Unique index: only one active appointment per slot
    slotLock: isActiveStatus(status) ? slot : `${slot}#${id ?? crypto.randomUUID()}`,
    title: [`${formatDay(day, { short: true })}, ${time}`, merged.name].filter(Boolean).join(' – '),
  }
}

async function salonInfo(req: Parameters<CollectionAfterChangeHook>[0]['req']) {
  const [settings, booking] = await Promise.all([
    req.payload.findGlobal({ slug: 'settings', depth: 0, req }),
    req.payload.findGlobal({ slug: 'booking', depth: 0, req }),
  ])
  const site = toSiteInfo(settings)
  return {
    salon: { name: site.name, phone: site.phone, email: site.email, address: formatAddress(site) },
    notify: booking?.notifyEmail || site.email || process.env.CONTACT_EMAIL || null,
  }
}

async function toMailData(
  doc: AppointmentData,
  req: Parameters<CollectionAfterChangeHook>[0]['req'],
): Promise<AppointmentMail> {
  const ids = (doc.services ?? []).map((s) => (typeof s === 'string' ? s : s.id))
  const services = ids.length
    ? (
        await req.payload.find({
          collection: 'services',
          where: { id: { in: ids } },
          depth: 0,
          pagination: false,
          req,
        })
      ).docs
    : []
  return {
    date: berlinDay(doc.date ?? ''),
    time: doc.time ?? '',
    name: doc.name ?? '',
    email: doc.email ?? '',
    phone: doc.phone ?? '',
    breed: doc.breed ?? '',
    services: ids.map((id) => services.find((s) => s.id === id)?.title).filter(Boolean) as string[],
    message: doc.message,
  }
}

const sendMails: CollectionAfterChangeHook = async ({
  doc,
  previousDoc,
  operation,
  req,
  context,
}) => {
  const current = doc as AppointmentData
  const previous = previousDoc as AppointmentData | undefined
  const mails: { to: string; mail: Mail; replyTo?: string }[] = []

  try {
    if (operation === 'create' && context.publicBooking) {
      const [{ salon, notify }, data] = await Promise.all([
        salonInfo(req),
        toMailData(current, req),
      ])
      const adminUrl = `${serverURL}/admin/collections/appointments/${current.id}`
      if (notify)
        mails.push({ to: notify, mail: salonNotification(data, adminUrl), replyTo: data.email })
      mails.push({
        to: data.email,
        mail: requestReceived(data, salon),
        replyTo: salon.email ?? undefined,
      })
    } else if (
      operation === 'update' &&
      current.notifyCustomer !== false &&
      previous?.status !== current.status &&
      current.email
    ) {
      const [{ salon }, data] = await Promise.all([salonInfo(req), toMailData(current, req)])
      const replyTo = salon.email ?? undefined
      if (current.status === 'confirmed') {
        mails.push({ to: data.email, mail: appointmentConfirmed(data, salon), replyTo })
      } else if (
        current.status === 'cancelled' ||
        (current.status === 'rejected' && previous?.status === 'confirmed')
      ) {
        mails.push({ to: data.email, mail: appointmentCancelled(data, salon), replyTo })
      } else if (current.status === 'rejected') {
        mails.push({ to: data.email, mail: appointmentRejected(data, salon), replyTo })
      }
    }

    for (const { to, mail, replyTo } of mails) {
      await req.payload.sendEmail({ to, replyTo, ...mail })
    }
  } catch (error) {
    // A failing mail server must not undo the booking or the status change
    req.payload.logger.error({ err: error, msg: 'Termin-E-Mail konnte nicht gesendet werden' })
  }
  return doc
}

const allowBooking = createRateLimiter({ limit: 10, windowMs: 60 * 60 * 1000 })

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

async function loadAvailability(req: Parameters<CollectionAfterChangeHook>[0]['req']) {
  const config = toBookingConfig(await req.payload.findGlobal({ slug: 'booking', depth: 0, req }))
  const today = berlinDay()
  const { first, last } = bookingWindow(config, today)
  const active = await req.payload.find({
    collection: 'appointments',
    where: {
      and: [
        { day: { greater_than_equal: first } },
        { day: { less_than_equal: last } },
        { status: { in: ['requested', 'confirmed'] } },
      ],
    },
    select: { slot: true },
    depth: 0,
    pagination: false,
    req,
  })
  const taken = new Set(active.docs.map((d) => (d as { slot?: string }).slot ?? ''))
  return { config, today, taken }
}

export const Appointments: CollectionConfig = {
  slug: 'appointments',
  labels: { singular: 'Termin', plural: 'Termine' },
  // Customers book through the endpoints below; the REST API stays closed
  access: {
    create: authenticated,
    read: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  defaultSort: 'slot',
  admin: {
    group: 'Terminbuchung',
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'phone', 'breed', 'services', 'createdAt'],
    listSearchableFields: ['name', 'email', 'phone', 'breed'],
    description:
      'Neue Anfragen haben den Status „Angefragt“ und blockieren den Termin bereits. Bestätigen oder ablehnen: Status ändern und speichern, der Kunde bekommt dann eine E-Mail. Gelöschte oder abgelehnte Termine werden wieder frei.',
  },
  fields: [
    {
      name: 'status',
      label: 'Status',
      type: 'select',
      required: true,
      defaultValue: 'requested',
      options: appointmentStatuses.map((s) => ({ ...s })),
      index: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'notifyCustomer',
      label: 'Kunde per E-Mail benachrichtigen',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Bei einer Statusänderung (bestätigt, abgelehnt, storniert)',
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'date',
          label: 'Datum',
          type: 'date',
          required: true,
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'EEEE, dd.MM.yyyy' },
          },
        },
        {
          name: 'time',
          label: 'Uhrzeit',
          type: 'text',
          required: true,
          admin: { width: '50%', placeholder: '09:00' },
          validate: (value: unknown) =>
            isValidTime(value) ? true : 'Bitte im Format HH:MM eingeben, z.B. 09:00',
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'name', label: 'Name', type: 'text', required: true, admin: { width: '50%' } },
        { name: 'breed', label: 'Rasse', type: 'text', required: true, admin: { width: '50%' } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'email', label: 'E-Mail', type: 'email', required: true, admin: { width: '50%' } },
        { name: 'phone', label: 'Telefon', type: 'text', required: true, admin: { width: '50%' } },
      ],
    },
    {
      name: 'services',
      label: 'Leistungen',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
    },
    { name: 'message', label: 'Nachricht', type: 'textarea' },
    // Derived fields, kept in sync by the hook
    { name: 'title', label: 'Termin', type: 'text', admin: { hidden: true } },
    { name: 'day', type: 'text', index: true, admin: { hidden: true } },
    { name: 'slot', type: 'text', index: true, admin: { hidden: true } },
    { name: 'slotLock', type: 'text', unique: true, admin: { hidden: true } },
  ],
  hooks: {
    beforeChange: [computeSlot],
    afterChange: [sendMails],
  },
  endpoints: [
    {
      path: '/availability',
      method: 'get',
      handler: async (req) => {
        const { config, today, taken } = await loadAvailability(req)
        return json({ enabled: config.enabled, days: availability(config, taken, today) })
      },
    },
    {
      path: '/book',
      method: 'post',
      handler: async (req) => {
        let body: Record<string, unknown> = {}
        try {
          body = (await req.json?.()) ?? {}
        } catch {
          return json({ message: 'Ungültige Anfrage.' }, 400)
        }
        // Honeypot: bots fill every field; pretend success
        if (typeof body.website === 'string' && body.website.trim()) {
          return json({ ok: true }, 201)
        }
        if (!allowBooking(clientIp(req.headers))) {
          return json(
            { message: 'Zu viele Anfragen. Bitte versuche es später nochmals oder ruf uns an.' },
            429,
          )
        }

        const { data, errors } = validateBooking(body)
        if (Object.keys(errors).length) {
          return json({ message: 'Bitte prüfe deine Angaben.', errors }, 400)
        }

        const { config, today, taken } = await loadAvailability(req)
        if (!isBookableSlot(config, data.date, data.time, today)) {
          return json(
            { message: 'Dieser Termin kann nicht gebucht werden.', code: 'unavailable' },
            409,
          )
        }
        if (taken.has(slotKey(data.date, data.time))) {
          return json({ message: 'Dieser Termin ist leider schon vergeben.', code: 'taken' }, 409)
        }

        // Compare with the (short) list of services; malformed ids would make a query throw
        const { docs: allServices } = await req.payload.find({
          collection: 'services',
          depth: 0,
          pagination: false,
          select: { title: true },
          req,
        })
        const known = new Set(allServices.map((service) => service.id))
        if (!data.services.every((id) => known.has(id))) {
          return json(
            { message: 'Bitte prüfe deine Angaben.', errors: { services: 'Ungültige Leistung.' } },
            400,
          )
        }

        try {
          await req.payload.create({
            collection: 'appointments',
            data: { ...data, status: 'requested', notifyCustomer: true },
            context: { publicBooking: true },
            req,
          })
        } catch (error) {
          // Lost the race against another booking for the same slot
          if (
            error instanceof ValidationError ||
            (error instanceof Error && /duplicate key|E11000/.test(error.message))
          ) {
            return json({ message: 'Dieser Termin ist leider schon vergeben.', code: 'taken' }, 409)
          }
          req.payload.logger.error({ err: error, msg: 'Terminbuchung fehlgeschlagen' })
          return json({ message: 'Die Buchung ist fehlgeschlagen.' }, 500)
        }
        return json({ ok: true, date: data.date, time: data.time }, 201)
      },
    },
  ],
}
