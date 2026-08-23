# FairDeal RO — Project Guide for Claude

## Project Overview

**FairDeal RO** is a mobile-first Progressive Web App (PWA) for managing a Reverse Osmosis (RO) water purifier rental business in Dar es-Salaam, Tanzania.

- **Currency:** TSh (Tanzanian Shillings)
- **Phone prefix default:** +255 (Tanzania)
- **Map location:** Dar es-Salaam, Tanzania
- **Target device:** Mobile phones (Android/iOS), admin may use desktop
- **Production URL:** https://fairdeal-ro.vercel.app

---

## Deployment

**Vercel CLI only** — the GitHub repo is NOT connected to Vercel auto-deploy.
Tokens are stored in Claude's memory (not here). Ask Claude to deploy.

```bash
npx vercel deploy --prod --token <VERCEL_TOKEN>
```

**Supabase Edge Functions:**
```bash
SUPABASE_ACCESS_TOKEN=<SUPABASE_TOKEN> npx supabase functions deploy <function-name> --project-ref aurogeysidaagbiscylb
```

Always deploy Edge Functions first, then Vercel.

---

## Technical Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS v3 |
| Routing | React Router v6 |
| Data fetching | TanStack Query (React Query) v5 |
| Backend / DB | Supabase (PostgreSQL + Auth + Storage + Edge Functions) |
| Maps | React-Leaflet + Leaflet.js + OpenStreetMap (no API key) |
| PWA | vite-plugin-pwa + Workbox |
| Icons | Lucide React |
| Forms | React Hook Form + Zod validation |
| Excel export | xlsx (SheetJS) |

---

## Project Structure

```
src/
├── components/
│   ├── layout/
│   │   ├── AppShell.tsx
│   │   ├── BottomNav.tsx
│   │   ├── PageHeader.tsx
│   │   └── ProtectedRoute.tsx
│   ├── ui/
│   │   ├── Badge.tsx
│   │   ├── Button.tsx
│   │   ├── Card.tsx
│   │   ├── ConfirmDialog.tsx
│   │   ├── EmptyState.tsx
│   │   ├── LoadingSpinner.tsx
│   │   ├── Modal.tsx
│   │   ├── SearchInput.tsx
│   │   └── Tabs.tsx
│   ├── forms/
│   │   ├── DatePicker.tsx
│   │   ├── PhoneInput.tsx
│   │   ├── SelectField.tsx
│   │   └── TextareaField.tsx
│   └── shared/
│       ├── CustomerCard.tsx
│       ├── CustomerSearch.tsx
│       ├── DocUpload.tsx
│       ├── PaymentStatusButton.tsx
│       ├── SMSBlastButton.tsx
│       └── WhatsAppBlastButton.tsx
├── context/
│   ├── AuthContext.tsx
│   └── AlertContext.tsx
├── hooks/
│   ├── useAuth.ts
│   ├── useComplaints.ts
│   ├── useCustomers.ts
│   ├── useInstallations.ts      # useInstallations(customerId) + useAllInstallations()
│   ├── useInventory.ts
│   ├── useMachines.ts
│   ├── usePayments.ts
│   ├── useQuickNote.ts
│   ├── useSearch.ts
│   ├── useServiceRounds.ts
│   ├── useServices.ts
│   └── useTechnicians.ts
├── lib/
│   ├── cloudinary.ts
│   ├── constants.ts
│   ├── csv.ts
│   ├── dateUtils.ts
│   ├── formatters.ts            # includes nameToAuthEmail()
│   ├── supabase.ts
│   └── whatsapp.ts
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
│   ├── Machines.tsx
│   ├── Map.tsx
│   ├── More.tsx
│   ├── Search.tsx
│   ├── Technicians.tsx
│   └── Trash.tsx
├── styles/
│   └── index.css
└── types/
    └── index.ts
supabase/
└── functions/
    ├── create-technician/       # Creates auth user server-side (no browser session side-effect)
    ├── delete-technician/       # Hard deletes technician + profile + auth user
    └── reset-technician-password/
```

---

## Architecture Rules

### Strict Layer Separation (ENFORCE ALWAYS)
- `pages/` — routing-level components only, no business logic, no direct Supabase calls
- `hooks/` — all data fetching and mutations, no JSX
- `components/` — presentational only, no direct Supabase calls
- `lib/` — pure functions and client init, no React
- **Never** call Supabase directly inside a component or page — always go through a hook

### Admin Operations Requiring Service Role
Some operations cannot be done with the anon key from the browser — they require a Supabase Edge Function using the service role key:
- **Creating a technician** → `create-technician` Edge Function (uses `auth.admin.createUser()`)
- **Deleting a technician** → `delete-technician` Edge Function (uses `auth.admin.deleteUser()`)
- **Resetting a technician password** → `reset-technician-password` Edge Function

Never use `supabase.auth.signUp()` to create technicians from the browser — it auto-logs-in the new user and kicks out the admin.

### State Management
- **No Redux, no Zustand** — TanStack Query handles server state
- Only global React state: `AuthContext` (session + role)
- Component-local state: `useState` / `useReducer`

---

## User Roles

| Role | Access |
|---|---|
| **admin** | Full access — all pages, all data, reports, manage technicians |
| **technician** | Only their assigned services + history. No customer financials, no inventory |

Role stored in `profiles.role`. Enforced via PostgreSQL RLS + `ProtectedRoute.tsx`.

Technician login: uses a synthetic email derived from their name via `nameToAuthEmail()` in `lib/formatters.ts`. Technicians never see this email — they log in with their name + password.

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

### Layout
- **Mobile-first** — all layouts designed for 375px width first
- Fixed bottom nav bar (5 items: Home, Customers, Payments, Services, More)
- Cards: `rounded-xl`, `border border-slate-100`, white background
- Consistent padding: `p-4` on cards, `px-4` on page containers
- Buttons: `rounded-full` for primary CTAs, `rounded-lg` for secondary

---

## Key Business Logic

### Machines & Installations
- **`machines` table** — physical fleet inventory. One row per physical RO unit. Statuses: `In Stock`, `Rented`, `Maintenance`, `Retired`. Serial format: `FGS XXXX` / `TZ XXXX` (uppercase, space, 4-digit zero-padded), or `<N>LTRS-XXX` for capacity-named machines e.g. `50LTRS-001`, `100LTRS-001` (uppercase, dash, 3-digit zero-padded).
- **`customer_installations` table** — links customers to machines (many-to-many). One customer can have multiple machines at different locations. Each row has its own `ro_serial_number`, `installation_date`, address etc.
- **`customers.ro_serial_number`** — legacy single-machine field, largely superseded by `customer_installations`. Do not rely on this for machine lookups — always use `customer_installations`.
- `useAllInstallations()` fetches all installations joined with customer name/id, used for the Machines page FGS → customer lookup and Export FGS sorting.

### Payment Tracking
- One payment record per `(customer_id, month_year)` — UNIQUE constraint
- Status toggled via button (Mark Paid / Mark Unpaid)
- New month records auto-created (upsert) when admin opens payments page
- `month_year` format: `'YYYY-MM'`
- Payments blocked from being recorded before a customer's `installation_date`

### Service Scheduling
- `next_service_date` set by PostgreSQL trigger when `services.status = 'Completed'`: `next_service_date = completed_date + 3 months`
- Services have a **quarterly round system** (`service_rounds` table) — auto-generates one service per active customer per quarter
- Services page has admin and technician views. Admin sees all services with month navigator and area filter. Technician sees only their assigned stops for today + week/month calendar.
- Services can be deleted (hard delete) via trash icon on each card — admin only.
- **Planned but not built**: geo-based service round generation where admin picks area + date + available technicians and stops are assigned by proximity to office.

### Technician Management
- Create via `create-technician` Edge Function — never via `supabase.auth.signUp()` in browser
- Delete via `delete-technician` Edge Function — removes technicians row + profiles row + auth user completely
- Password reset via `reset-technician-password` Edge Function

### Export
- **Outstanding payments** (Excel .xlsx) — unpaid records for selected month, sorted by FGS serial number
- **All Payments** (Excel .xlsx) — all records for selected month, sorted by FGS serial number
- FGS sort key: parse digits numerically; TZ serials sort after FGS serials
- Other exports (Customers, Services, Complaints) remain CSV
- Month picker on export page to select which month to export

### Soft Delete (Customers only)
Deleting a customer sets `deleted_at = now()`. Active queries filter `WHERE deleted_at IS NULL`. Trash Bin shows deleted customers. Restore sets `deleted_at = NULL`. Hard delete removes permanently. Services, payments, machines — all use hard delete.

### Inventory Alerts
When `quantity < minimum_stock` on any inventory item → appears in notifications panel and dashboard banner.

---

## Data Models (TypeScript)

```typescript
// All defined in src/types/index.ts

type Area = 'Kariakoo' | 'Upanga' | 'Town' | 'Kisutu' | 'Ilala' |
            'Kinondoni' | 'Temeke' | 'Mikocheni' | 'Msasani' | 'Oysterbay'

type MachineStatus = 'In Stock' | 'Rented' | 'Maintenance' | 'Retired'
type CustomerStatus = 'Active' | 'Inactive'
type PaymentMethod = 'Cash' | 'Mobile Money'
type PaymentStatus = 'Paid' | 'Unpaid'
type ServiceType = 'Filter Replacement' | 'Full RO Service' | 'Maintenance' | 'Repair' | 'Installation' | 'AMC Service'
type ServiceStatus = 'Pending' | 'Completed'
type ComplaintType = 'Low Water Pressure' | 'Leakage' | 'Machine Not Working' | 'Bad Taste' | 'Other'
type ComplaintStatus = 'Open' | 'Resolved'
type UserRole = 'admin' | 'technician'

interface Machine {
  id: string
  ro_serial_number: string   // canonical: "FGS 0001", "TZ 0086", "50LTRS-001", "100LTRS-001"
  status: MachineStatus
  notes?: string
  created_at: string
}

interface CustomerInstallation {
  id: string
  customer_id: string
  ro_serial_number: string
  ro_model_id?: string
  installation_date?: string
  address?: string
  floor?: string
  notes?: string
  created_at: string
  // joined
  customer?: { id: string; name: string; deleted_at?: string }
  ro_model?: { id: string; name: string }
}

interface Customer {
  id: string
  name: string
  phone: string
  area: Area
  address?: string
  latitude?: number
  longitude?: number
  nida_number?: string
  passport_number?: string
  nida_card_url?: string
  passport_copy_url?: string
  installation_date?: string
  ro_serial_number?: string  // legacy — prefer customer_installations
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
  month_year: string
  status: PaymentStatus
  recorded_by?: string
  created_at: string
  customer?: { id: string; name: string; phone: string; monthly_rent?: number; area: string; installation_date?: string; deleted_at?: string }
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
  stop_order?: number
  notes?: string
  created_by?: string
  created_at: string
  customer?: { id: string; name: string; area: string; phone: string; address?: string; deleted_at?: string }
  technician?: { id: string; name: string }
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
- `profiles` — extends auth.users; `role` column
- `technicians` — linked to profiles; name, phone, email
- `customers` — full customer info + soft delete + `latitude`/`longitude` columns (currently unpopulated)
- `customer_installations` — links customers to machines (many-to-many); has `ro_serial_number`, `installation_date`, `address`, `floor`
- `machines` — physical fleet inventory with `status`
- `ro_models` — RO machine model catalogue
- `payments` — UNIQUE(customer_id, month_year)
- `services` — assigned to technicians; `stop_order` for routing
- `service_rounds` — quarterly round tracking
- `complaints` — support tickets
- `inventory` — filter stock
- `quick_notes` — one note per user (UNIQUE on profile_id)

### Key DB Functions/Triggers
- `is_admin()` — returns true if current auth user has role='admin'
- `on_auth_user_created` — inserts profiles row when new auth user created
- `update_next_service_date` — trigger on services; fires on status='Completed'

### Edge Functions
- `create-technician` — creates auth user + profile + technicians row server-side
- `delete-technician` — hard deletes auth user + profile + technicians row
- `reset-technician-password` — updates auth password server-side

### RLS Summary
- Admin: full read/write on all tables
- Technician: own profile/technician row; services where technician_id=self; customers linked to their services; no payments/inventory/export

---

## Routes

| Route | Page | Role |
|---|---|---|
| `/login` | Login | Public |
| `/` | Home Dashboard | Both |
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
| `/machines` | Machine Fleet | Admin |
| `/map` | Customer Map | Admin |
| `/search` | Global Search | Admin |
| `/trash` | Trash Bin | Admin |
| `/export` | Data Export | Admin |

---

## Environment Variables

```env
VITE_SUPABASE_URL=https://aurogeysidaagbiscylb.supabase.co
VITE_SUPABASE_ANON_KEY=...
```

Service role key and AzamPay secret are in `.env.production.real` (not committed).

---

## Development Conventions

- `const` arrow functions for all components
- Named exports only (no default exports except pages)
- PascalCase for components, camelCase for hooks/utils
- No `any` types — proper TypeScript interfaces
- Zod schemas for form validation (co-located with the form)
- Dates: ISO strings `YYYY-MM-DD` in DB
- Money: integers in TSh (no decimals)
- Phones: full international format `+255XXXXXXXXX`
- Serial numbers: `FGS XXXX` / `TZ XXXX` (uppercase, space, 4-digit zero-padded) or `<N>LTRS-XXX` e.g. `50LTRS-001` / `100LTRS-001` (uppercase, dash, 3-digit zero-padded)

---

## Known Issues / Pending Work

- **Customer coordinates**: `latitude` and `longitude` columns exist on `customers` but are unpopulated for all 554 active customers. Needed before geo-based service routing can be built.
- **Service round redesign**: current auto-generation is time-based per quarter. Planned redesign: admin picks area + date + available technicians → system assigns stops sorted by proximity to office (red marker on map), clustering technicians geographically.
- **Service type differentiation**: no visual distinction yet between manually recorded services and quarterly auto-generated rounds.

---

## Future Integrations

- **Tigo Pesa / M-Pesa webhook** — auto-mark payment as Paid
- **WhatsApp Business API** — true server-side broadcast
- **Multi-language** — Swahili + English toggle
- **Receipt generation** — PDF/image receipt per payment
- **AzamPay** — Bill Pay integration already partially implemented
