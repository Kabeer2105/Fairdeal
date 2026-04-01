# FairDeal RO — Project Guide for Claude

## Project Overview

**FairDeal RO** is a mobile-first Progressive Web App (PWA) for managing a Reverse Osmosis (RO) water purifier rental business in Dar es-Salaam, Tanzania.

- **Currency:** TSh (Tanzanian Shillings)
- **Phone prefix default:** +255 (Tanzania)
- **Map location:** Dar es-Salaam, Tanzania
- **Target device:** Mobile phones (Android/iOS), admin may use desktop

---

## Technical Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS v3 |
| Routing | React Router v6 |
| Data fetching | TanStack Query (React Query) v5 |
| Backend / DB | Supabase (PostgreSQL + Auth + Storage + Realtime) |
| Maps | React-Leaflet + Leaflet.js + OpenStreetMap (no API key) |
| PWA | vite-plugin-pwa + Workbox |
| Icons | Lucide React |
| Forms | React Hook Form + Zod validation |

---

## Project Structure

```
src/
├── assets/
├── components/
│   ├── layout/
│   │   ├── AppShell.tsx         # Layout wrapper (header + content + bottom nav)
│   │   ├── BottomNav.tsx        # 5-item fixed mobile bottom nav
│   │   ├── PageHeader.tsx       # Top bar with back button + title
│   │   └── ProtectedRoute.tsx   # Auth guard + role gate
│   ├── ui/                      # Shared presentational components
│   │   ├── Badge.tsx
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── ConfirmDialog.tsx
│   │   ├── EmptyState.tsx
│   │   ├── LoadingSpinner.tsx
│   │   ├── Modal.tsx
│   │   ├── SearchInput.tsx
│   │   └── Tabs.tsx
│   ├── forms/                   # Reusable form field components
│   │   ├── DatePicker.tsx
│   │   ├── PhoneInput.tsx       # Always prefixes +255
│   │   ├── SelectField.tsx
│   │   └── TextareaField.tsx
│   └── shared/                  # Domain-specific reusable components
│       ├── CustomerCard.tsx
│       ├── PaymentStatusButton.tsx
│       ├── SMSBlastButton.tsx
│       └── WhatsAppBlastButton.tsx
├── context/
│   ├── AuthContext.tsx           # Supabase session + role
│   └── AlertContext.tsx          # Toast / notification system
├── hooks/                        # Custom React hooks (all data fetching lives here)
│   ├── useAuth.ts
│   ├── useComplaints.ts
│   ├── useCustomers.ts
│   ├── useInventory.ts
│   ├── usePayments.ts
│   ├── useQuickNote.ts
│   ├── useSearch.ts
│   ├── useServices.ts
│   └── useTechnicians.ts
├── lib/                          # Pure utilities, no React
│   ├── constants.ts              # Enums, areas list, config
│   ├── csv.ts                    # CSV export (browser-native, no lib)
│   ├── dateUtils.ts              # next_service_date calc, month helpers
│   ├── formatters.ts             # TSh currency, phone display, dates
│   ├── supabase.ts               # Supabase client singleton
│   └── whatsapp.ts               # WhatsApp / SMS deep-link builders
├── pages/
│   ├── Login.tsx
│   ├── Home.tsx
│   ├── customers/
│   │   ├── CustomerList.tsx
│   │   ├── CustomerAdd.tsx
│   │   └── CustomerDetail.tsx
│   ├── payments/
│   │   ├── PaymentList.tsx
│   │   └── PaymentAdd.tsx
│   ├── services/
│   │   ├── ServiceList.tsx
│   │   └── ServiceAdd.tsx
│   ├── complaints/
│   │   ├── ComplaintList.tsx
│   │   └── ComplaintAdd.tsx
│   ├── Export.tsx
│   ├── Inventory.tsx
│   ├── Map.tsx
│   ├── More.tsx
│   ├── Search.tsx
│   ├── Technicians.tsx
│   └── Trash.tsx
├── styles/
│   └── index.css
└── types/
    └── index.ts                  # All TypeScript interfaces + enums
```

---

## Architecture Rules

### Strict Layer Separation (ENFORCE ALWAYS)
- `pages/` — routing-level components only, no business logic, no direct Supabase calls
- `hooks/` — all data fetching and mutations, no JSX
- `components/` — presentational only, no direct Supabase calls
- `lib/` — pure functions and client init, no React
- **Never** call Supabase directly inside a component or page — always go through a hook

### State Management
- **No Redux, no Zustand** — TanStack Query handles server state (caching, loading, refetch)
- Only global React state: `AuthContext` (session + role)
- Component-local state: `useState` / `useReducer` as needed

### Data Fetching Pattern
Every hook returns: `{ data, isLoading, error, ...mutationFns }`
Mutations call Supabase then `queryClient.invalidateQueries()` to force refetch.
Filters are passed as parameters to the hook and applied server-side (Supabase query), not client-side.

---

## User Roles

| Role | Access |
|---|---|
| **admin** | Full access — all pages, all data, reports, manage technicians |
| **technician** | Only their assigned services + history. No customer financials, no complaints (unless assigned), no inventory management |

Role is stored in the `profiles` table (`role` column). Enforced at two levels:
1. **PostgreSQL RLS** — technicians cannot read unauthorized data at the DB level
2. **Frontend** — `ProtectedRoute.tsx` blocks admin-only pages; bottom nav hides admin items

---

## Design System

### Colors
| Use | Value |
|---|---|
| Primary / CTA | Teal `#0d9488` (Tailwind `teal-600`) |
| Active nav | Teal |
| Success / Paid / Active | Teal pill |
| Paid months | Green highlight |
| Revenue amounts | Green text |
| Destructive / Delete | Red `#dc2626` (Tailwind `red-600`) |
| Background | `#f8fafc` (Tailwind `slate-50`) |
| Card background | White |
| Pending / Inactive badge | Grey pill |

### Typography
- Font: Inter (Google Fonts)
- Base size: 14px mobile, 16px desktop
- Bold headings for names/titles

### Layout
- **Mobile-first** — all layouts designed for 375px width first
- Fixed bottom nav bar (5 items: Home, Customers, Payments, Services, More)
- Cards with subtle shadows and rounded corners (`rounded-xl`)
- Consistent padding: `p-4` on cards, `px-4` on page containers

### Component Conventions
- Buttons: `rounded-full` for primary CTAs, `rounded-lg` for secondary
- Status badges: small pill with colored background + text (not outlined)
- Empty states: centered icon + descriptive message + optional action button
- Loading: skeleton cards (not spinners) for list pages

---

## Key Business Logic

### Payment Tracking
- One payment record per `(customer_id, month_year)` — UNIQUE constraint in DB
- Status toggled via **button** (Mark Paid / Mark Unpaid) — no manual amount entry on status change
- New month records auto-created (upsert) when admin opens the payments page for that month
- Month_year format: `'YYYY-MM'` (e.g., `'2026-03'`)

### Service Scheduling
- `next_service_date` on customers is set by a **PostgreSQL trigger** (not frontend)
- Trigger fires when `services.status` updated to `'Completed'`: sets `next_service_date = completed_date + INTERVAL '3 months'`
- Dashboard shows count of services due within 7 days

### WhatsApp Messaging
Deep-link format:
```
https://wa.me/{phone_without_plus}?text={encoded_message}
```
Payment reminder template:
```
Hello {customer_name}, your RO rental payment of TSh {amount} is due for this month. Please make payment between 1st and 5th. Thank you - FairDeal RO Service.
```
Thank you template:
```
Hello {customer_name}, thank you for your RO rental payment of TSh {amount} for {month}. We appreciate your continued support. - FairDeal RO Service.
```
"Bulk" sending = renders a list of individual WhatsApp buttons (one per customer) — true broadcast requires WhatsApp Business API (future phase).

### Soft Delete
Deleting a customer sets `deleted_at = now()`. Active queries filter `WHERE deleted_at IS NULL`. Trash Bin shows `WHERE deleted_at IS NOT NULL`. Restore sets `deleted_at = NULL`. Hard delete removes the row permanently.

### Inventory Alerts
When any filter item's `quantity < minimum_stock`, it appears in the notifications panel and as a banner on the dashboard.

---

## Data Models (TypeScript)

```typescript
// All defined in src/types/index.ts

type Area = 'Kariakoo' | 'Upanga' | 'Town' | 'Kisutu' | 'Ilala' |
            'Kinondoni' | 'Temeke' | 'Mikocheni' | 'Msasani' | 'Oysterbay'

type CustomerStatus = 'Active' | 'Inactive'
type PaymentMethod = 'Cash' | 'Mobile Money'
type PaymentStatus = 'Paid' | 'Unpaid'
type ServiceType = 'Filter Replacement' | 'Full RO Service' | 'Maintenance' | 'Repair' | 'Installation' | 'AMC Service'
type ServiceStatus = 'Pending' | 'Completed'
type ComplaintType = 'Low Water Pressure' | 'Leakage' | 'Machine Not Working' | 'Bad Taste' | 'Other'
type ComplaintStatus = 'Open' | 'Resolved'
type UserRole = 'admin' | 'technician'

interface Customer {
  id: string
  name: string
  phone: string
  area: Area
  address?: string
  nida_number?: string
  passport_number?: string
  nida_card_url?: string
  passport_copy_url?: string
  installation_date?: string
  ro_model?: string
  monthly_rent?: number
  status: CustomerStatus
  next_service_date?: string
  created_at: string
  deleted_at?: string
}

interface Payment {
  id: string
  customer_id: string
  amount: number
  payment_method: PaymentMethod
  payment_date: string
  month_year: string       // 'YYYY-MM'
  status: PaymentStatus
  recorded_by?: string
  created_at: string
}

interface Service {
  id: string
  customer_id: string
  technician_id?: string
  service_type: ServiceType
  tasks: string[]
  scheduled_date: string
  completed_date?: string
  status: ServiceStatus
  notes?: string
  created_by?: string
  created_at: string
}

interface Complaint {
  id: string
  customer_id: string
  technician_id?: string
  type: ComplaintType
  description?: string
  status: ComplaintStatus
  resolved_at?: string
  created_by?: string
  created_at: string
}

interface Technician {
  id: string
  profile_id: string
  name: string
  phone?: string
  email: string
  created_at: string
}

interface InventoryItem {
  id: string
  name: string
  quantity: number
  minimum_stock: number
  created_at: string
}

interface Profile {
  id: string
  full_name?: string
  role: UserRole
  phone?: string
  created_at: string
}
```

---

## Supabase Schema Summary

### Tables
- `profiles` — extends auth.users; has `role` column
- `technicians` — linked to profiles; name, phone, email
- `customers` — full customer info + soft delete
- `payments` — UNIQUE(customer_id, month_year)
- `services` — assigned to technicians; triggers next_service_date update
- `complaints` — support tickets
- `inventory` — filter stock with minimum alert threshold
- `quick_notes` — one note per user (UNIQUE on profile_id)

### Key DB Functions/Triggers
- `is_admin()` — returns true if current auth user has role='admin' in profiles
- `on_auth_user_created` — trigger that inserts a profiles row when new auth user created
- `update_next_service_date` — trigger on services table; fires on UPDATE when status='Completed'

### RLS Summary
- All tables: RLS enabled
- Admin: full read/write on all tables
- Technician: read own profile/technician row; read/update services where technician_id=self; read customers linked to their services; no access to payments, inventory, export

---

## Routes

| Route | Page | Role |
|---|---|---|
| `/login` | Login | Public |
| `/` | Home Dashboard | Both (different views) |
| `/customers` | Customer List | Admin |
| `/customers/add` | Add Customer | Admin |
| `/customers/:id` | Customer Detail | Admin |
| `/payments` | Payment List | Admin |
| `/payments/add` | Record Payment | Admin |
| `/services` | Service List | Both |
| `/services/add` | Schedule Service | Admin |
| `/more` | More Menu | Admin |
| `/technicians` | Technicians | Admin |
| `/complaints` | Complaints | Admin |
| `/complaints/add` | Add Complaint | Admin |
| `/inventory` | Filter Inventory | Admin |
| `/map` | Customer Map | Admin |
| `/search` | Global Search | Admin |
| `/trash` | Trash Bin | Admin |
| `/export` | Data Export | Admin |

---

## Environment Variables

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Never commit `.env.local` to git.

---

## Development Conventions

- Use `const` arrow functions for components: `const MyComponent = () => { ... }`
- Named exports only (no default exports except pages)
- File names: PascalCase for components, camelCase for hooks/utils
- No `any` types — use proper TypeScript interfaces
- Zod schemas for all form validation (co-located with the form file)
- All dates stored as ISO strings (`YYYY-MM-DD`) in the DB
- All monetary values stored as integers in TSh (no decimals needed)
- Phone numbers stored as full international format: `+255XXXXXXXXX`

---

## Build Phases

- **Phase 1** ✅ Plan complete — Scaffold, Auth, Login, AppShell, PWA
- **Phase 2** — Customer CRUD (list, add, detail, trash)
- **Phase 3** — Payments (monthly tracking, Mark Paid, WhatsApp/SMS blast)
- **Phase 4** — Services + Technician dashboard
- **Phase 5** — Complaints + Inventory
- **Phase 6** — Map, Search, Export, Reports
- **Phase 7** — Polish, offline handling, PWA install flow

---

## Future Integrations (Not In Scope Yet)

- **Tigo Pesa / M-Pesa webhook** — auto-mark payment as Paid when mobile money received
- **WhatsApp Business API** — true server-side broadcast messaging
- **Multi-language** — Swahili + English toggle
- **Receipt generation** — PDF/image receipt per payment
