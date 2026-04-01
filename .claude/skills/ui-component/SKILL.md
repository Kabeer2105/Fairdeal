# UI Component Generator

Generate a polished, mobile-first React component for FairDeal RO.

## Rules
- Use Tailwind CSS only (no inline styles)
- Mobile-first: designed for 375px, works up to 1024px
- Use Lucide React for icons
- TypeScript with explicit prop types
- Follow the FairDeal design system:
  - Primary color: teal-600 (#0d9488)
  - Destructive: red-600
  - Background: slate-50
  - Cards: white with rounded-xl and shadow-sm
  - Status badges: small colored pill (rounded-full px-2 py-0.5 text-xs font-medium)
  - Primary buttons: bg-teal-600 text-white rounded-full
- Named export (no default export)
- No business logic — pure presentational

## Usage
/ui-component [component description]

Example: `/ui-component CustomerCard showing name, phone, area, monthly rent, and status badge`

## Output
Provide the complete .tsx file content ready to paste into src/components/
