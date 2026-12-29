import type { GlobalConfig } from 'payload'

import { authenticated } from '@/access'
import { defaultBookingConfig } from '@/lib/booking/availability'
import { germanStates } from '@/lib/booking/holidays'
import { isValidTime, weekdays } from '@/lib/hours'

const dayPicker = {
  date: { pickerAppearance: 'dayOnly' as const, displayFormat: 'dd.MM.yyyy' },
}

export const Booking: GlobalConfig = {
  slug: 'booking',
  label: 'Buchungseinstellungen',
  access: { read: authenticated, update: authenticated },
  admin: {
    group: 'Terminbuchung',
    description:
      'Wann Kunden online Termine anfragen können. Gesetzliche Feiertage werden automatisch gesperrt.',
  },
  fields: [
    {
      name: 'enabled',
      label: 'Onlinebuchung aktiv',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description:
          'Ausgeschaltet zeigt die Website statt des Kalenders einen Hinweis, telefonisch oder per E-Mail einen Termin zu vereinbaren.',
      },
    },
    {
      name: 'weekdays',
      label: 'Buchbare Wochentage',
      type: 'select',
      hasMany: true,
      required: true,
      defaultValue: defaultBookingConfig.weekdays,
      options: weekdays.map((d) => ({ label: d.label, value: d.value })),
    },
    {
      name: 'times',
      label: 'Uhrzeiten',
      type: 'text',
      hasMany: true,
      required: true,
      defaultValue: defaultBookingConfig.times,
      admin: {
        description:
          'Startzeiten im Format HH:MM, jeweils mit Enter bestätigen. Ein Termin pro Uhrzeit und Tag, gilt für alle buchbaren Wochentage.',
      },
      validate: (value: unknown) => {
        const times = Array.isArray(value) ? value : []
        if (!times.length) return 'Bitte mindestens eine Uhrzeit eintragen.'
        const invalid = times.find((t) => !isValidTime(t))
        return invalid === undefined
          ? true
          : `„${invalid}“ ist keine gültige Uhrzeit (HH:MM, z.B. 09:00).`
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'horizonWeeks',
          label: 'Buchbar bis (Wochen im Voraus)',
          type: 'number',
          min: 1,
          max: 52,
          required: true,
          defaultValue: defaultBookingConfig.horizonDays / 7,
          admin: { width: '50%' },
        },
        {
          name: 'leadDays',
          label: 'Frühestens (Tage im Voraus)',
          type: 'number',
          min: 0,
          max: 30,
          required: true,
          defaultValue: defaultBookingConfig.leadDays,
          admin: {
            width: '50%',
            description: '1 = ab morgen buchbar, 0 = auch am selben Tag',
          },
        },
      ],
    },
    {
      name: 'state',
      label: 'Bundesland (für Feiertage)',
      type: 'select',
      required: true,
      defaultValue: defaultBookingConfig.state,
      options: germanStates.map((s) => ({ ...s })),
    },
    {
      name: 'blocked',
      label: 'Sperrtage (Urlaub, Betriebsferien …)',
      labels: { singular: 'Sperrzeit', plural: 'Sperrzeiten' },
      type: 'array',
      admin: {
        description:
          'An diesen Tagen sind keine Onlinebuchungen möglich. Bei einem einzelnen Tag „Bis“ leer lassen.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'from',
              label: 'Von',
              type: 'date',
              required: true,
              admin: { width: '33%', ...dayPicker },
            },
            { name: 'to', label: 'Bis', type: 'date', admin: { width: '33%', ...dayPicker } },
            { name: 'reason', label: 'Grund (intern)', type: 'text', admin: { width: '34%' } },
          ],
        },
      ],
    },
    {
      name: 'notifyEmail',
      label: 'Benachrichtigungen an',
      type: 'email',
      admin: {
        description:
          'Hierhin gehen neue Terminanfragen. Leer lassen, um die E-Mail-Adresse aus den Einstellungen zu verwenden.',
      },
    },
  ],
}
