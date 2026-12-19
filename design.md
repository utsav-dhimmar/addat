# Addat design system

Use this system for all six routes and their account, loading and recovery views.

## System

- Modern-minimal app screens with Addat’s indigo year ring and marigold hand.
- Instrument Sans for all text. Use tabular numbers for dates and quantities.
- Use 32px page titles on desktop, 28px on phones, 20px section headings, 16px body text and 14px labels.
- Keep labels in sentence case. Use weight and spacing to distinguish levels.
- Keep desktop navigation visible. Below 64rem, use the compact menu with Escape and focus return.
- Cap the shell at 1440px. Use a single list with dividers for repeated items.

## Tokens

`apps/web/src/tokens.css` defines the app palette and maps it to shadcn and Tailwind.
Use foreground for primary text, muted-foreground for support, card for raised surfaces and sidebar for navigation.
Use primary for actions and completion, neel for selection, and marigold for the current date and the Addat mark.
User-selected tag colors belong to the tag data.

## Controls

- Keep daily logging in place. Open longer creation and edit forms in a dialog.
- Anchor dialogs to the bottom on phones. Keep the title, close action and fields accessible with the keyboard open.
- Use 40px controls on desktop and 48px touch targets on phones.
- Use a solid primary action, outlined secondary actions and quiet row actions.
- Keep errors beside the affected input. Preserve drafts when a save fails.

## Motion

No entrance sequence. Use immediate focus indicators and honor reduced motion.

## Exports

Use Tailwind v4 utilities and the shared controls in `packages/ui`. App base rules live in `apps/web/src/base.css`.
