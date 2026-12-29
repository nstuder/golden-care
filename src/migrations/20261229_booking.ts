import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-mongodb'

import type { Page, RichTextBlock } from '@/payload-types'
import {
  bookingBlock,
  bookingTextUpdates,
  contactFormBlock,
  oldContactFormTexts,
} from '@/seed/booking'
import { bookingPrivacySection, PRIVACY_BOOKING_HEADING } from '@/seed/privacy'
import { richText } from '@/seed/richText'

const context = { disableRevalidate: true }

type Layout = NonNullable<Page['layout']>
type LexicalNode = { type?: string; tag?: string; children?: { text?: string }[] }

const headingText = (node: LexicalNode) =>
  node.type === 'heading' ? (node.children ?? []).map((c) => c.text ?? '').join('') : null

/** Replaces the old sample texts that still mention the contact form */
function updateTexts(layout: Layout): Layout {
  let json = JSON.stringify(layout)
  for (const [from, to] of bookingTextUpdates)
    json = json.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1))
  return JSON.parse(json) as Layout
}

/**
 * Online booking:
 * 1. contact page: booking calendar above the contact form (which stays for general questions)
 * 2. header button points to the booking section
 * 3. privacy policy gets a section about the booking (before "WhatsApp", or at the end)
 */
export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const { docs: pages } = await payload.find({
    collection: 'pages',
    depth: 0,
    pagination: false,
    req,
  })

  for (const page of pages) {
    const original = page.layout ?? []
    let layout = updateTexts(original)

    if (page.slug === 'kontakt' && !layout.some((b) => b.blockType === 'booking')) {
      const index = layout.findIndex((b) => b.blockType === 'formBlock')
      const block = { ...bookingBlock } as Layout[number]
      layout =
        index === -1
          ? [...layout, block]
          : [...layout.slice(0, index), block, ...layout.slice(index)]
      payload.logger.info('Migration: Terminbuchung auf der Kontaktseite eingefügt')
    }

    if (page.slug === 'kontakt') {
      // The contact form stays for general questions; retitle it if it still has the sample texts
      layout = layout.map((b) =>
        b.blockType === 'formBlock' &&
        b.heading === oldContactFormTexts.heading &&
        (!b.intro || b.intro === oldContactFormTexts.intro)
          ? {
              ...b,
              eyebrow: b.eyebrow || contactFormBlock.eyebrow,
              heading: contactFormBlock.heading,
              intro: contactFormBlock.intro,
            }
          : b,
      )
    }

    if (page.slug === 'datenschutz') {
      layout = layout.map((block) => {
        if (block.blockType !== 'richText') return block
        const children = ((block.content as { root?: { children?: LexicalNode[] } })?.root
          ?.children ?? []) as LexicalNode[]
        if (!children.length || children.some((n) => headingText(n) === PRIVACY_BOOKING_HEADING)) {
          return block
        }
        const section = richText(...bookingPrivacySection()).root.children as LexicalNode[]
        const at = children.findIndex((n) => headingText(n) === 'WhatsApp')
        const next =
          at === -1
            ? [...children, ...section]
            : [...children.slice(0, at), ...section, ...children.slice(at)]
        payload.logger.info('Migration: Datenschutzerklärung um Terminbuchung ergänzt')
        const content = block.content as unknown as { root: Record<string, unknown> }
        return {
          ...block,
          content: {
            ...content,
            root: { ...content.root, children: next },
          } as unknown as RichTextBlock['content'],
        }
      })
    }

    if (JSON.stringify(layout) !== JSON.stringify(original)) {
      await payload.update({
        collection: 'pages',
        id: page.id,
        data: { layout, _status: 'published' },
        req,
        context,
      })
    }
  }

  const navigation = await payload.findGlobal({ slug: 'navigation', depth: 0, req })
  if (navigation.cta?.url === '/kontakt#kontaktformular') {
    await payload.updateGlobal({
      slug: 'navigation',
      data: { cta: { ...navigation.cta, url: '/kontakt#termin' } },
      req,
      context,
    })
    payload.logger.info('Migration: Header-Button verlinkt auf die Terminbuchung')
  }
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Not reversible.
}
