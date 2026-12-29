import { isValidTime } from '@/lib/hours'

import { isIsoDay } from './dates'

export type BookingRequest = {
  date: string
  time: string
  name: string
  email: string
  phone: string
  breed: string
  services: string[]
  message: string
}

export type BookingField = keyof BookingRequest

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^\+?[\d\s()/.-]{6,25}$/

const limits: Partial<Record<BookingField, number>> = {
  name: 100,
  email: 200,
  phone: 30,
  breed: 100,
  message: 2000,
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/** Shared by the booking form and the server endpoint */
export function validateBooking(input: unknown): {
  data: BookingRequest
  errors: Partial<Record<BookingField, string>>
} {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const data: BookingRequest = {
    date: text(raw.date),
    time: text(raw.time),
    name: text(raw.name),
    email: text(raw.email).toLowerCase(),
    phone: text(raw.phone),
    breed: text(raw.breed),
    services: Array.isArray(raw.services)
      ? [...new Set(raw.services.filter((s): s is string => typeof s === 'string' && !!s))]
      : [],
    message: text(raw.message),
  }

  const errors: Partial<Record<BookingField, string>> = {}
  if (!isIsoDay(data.date) || !isValidTime(data.time)) errors.date = 'Bitte einen Termin wählen.'
  if (!data.name) errors.name = 'Bitte deinen Namen angeben.'
  if (!data.email) errors.email = 'Bitte deine E-Mail-Adresse angeben.'
  else if (!EMAIL.test(data.email)) errors.email = 'Bitte eine gültige E-Mail-Adresse eingeben.'
  if (!data.phone) errors.phone = 'Bitte deine Telefonnummer angeben.'
  else if (!PHONE.test(data.phone)) errors.phone = 'Bitte eine gültige Telefonnummer eingeben.'
  if (!data.breed) errors.breed = 'Bitte die Rasse deines Hundes angeben.'
  if (!data.services.length) errors.services = 'Bitte mindestens eine Leistung wählen.'

  for (const [field, max] of Object.entries(limits) as [BookingField, number][]) {
    if (!errors[field] && String(data[field]).length > max) {
      errors[field] = `Bitte höchstens ${max} Zeichen.`
    }
  }
  return { data, errors }
}
