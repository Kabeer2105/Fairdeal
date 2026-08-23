import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { AuthProvider } from '@/context/AuthContext'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import Login from '@/pages/Login'
import Home from '@/pages/Home'
import CustomerList from '@/pages/customers/CustomerList'
import CustomerAdd from '@/pages/customers/CustomerAdd'
import CustomerDetail from '@/pages/customers/CustomerDetail'
import More from '@/pages/More'
import { DataPrefetcher } from '@/components/DataPrefetcher'
import Trash from '@/pages/Trash'
import Locations from '@/pages/Locations'
import PaymentList from '@/pages/payments/PaymentList'
import PaymentAdd from '@/pages/payments/PaymentAdd'
import ServiceList from '@/pages/services/ServiceList'
import ServiceAdd from '@/pages/services/ServiceAdd'
import Technicians from '@/pages/Technicians'
import TechnicianDetail from '@/pages/TechnicianDetail'
import Admins from '@/pages/Admins'
import AccountSettings from '@/pages/AccountSettings'
import ComplaintList from '@/pages/complaints/ComplaintList'
import ComplaintAdd from '@/pages/complaints/ComplaintAdd'
import Inventory from '@/pages/Inventory'
import Map from '@/pages/Map'
import Search from '@/pages/Search'
import Export from '@/pages/Export'
import SalesList from '@/pages/sales/SalesList'
import SaleAdd from '@/pages/sales/SaleAdd'
import RoModels from '@/pages/RoModels'
import Settings from '@/pages/Settings'
import Machines from '@/pages/Machines'
import FilterSetup from '@/pages/FilterSetup'
import MessageTemplates from '@/pages/MessageTemplates'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,       // treat data as fresh for 5 min
      gcTime: 1000 * 60 * 60 * 24,    // keep in localStorage for 24 hours
      retry: 1,
      refetchOnWindowFocus: false,     // don't refetch every time user switches apps
    },
  },
})

const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: 'fairdeal-cache',
})

const App = () => (
  <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
    <AuthProvider>
      <DataPrefetcher />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<ProtectedRoute><Home /></ProtectedRoute>} />
          <Route path="/customers" element={<ProtectedRoute requiredRole="admin"><CustomerList /></ProtectedRoute>} />
          <Route path="/customers/add" element={<ProtectedRoute requiredRole="admin"><CustomerAdd /></ProtectedRoute>} />
          <Route path="/customers/:id" element={<ProtectedRoute requiredRole="admin"><CustomerDetail /></ProtectedRoute>} />
          <Route path="/more" element={<ProtectedRoute requiredRole="admin"><More /></ProtectedRoute>} />
          <Route path="/trash" element={<ProtectedRoute requiredRole="admin"><Trash /></ProtectedRoute>} />
          <Route path="/locations" element={<ProtectedRoute requiredRole="admin"><Locations /></ProtectedRoute>} />
          <Route path="/payments" element={<ProtectedRoute requiredRole="admin"><PaymentList /></ProtectedRoute>} />
          <Route path="/payments/add" element={<ProtectedRoute requiredRole="admin"><PaymentAdd /></ProtectedRoute>} />
          <Route path="/services" element={<ProtectedRoute><ServiceList /></ProtectedRoute>} />
          <Route path="/services/add" element={<ProtectedRoute requiredRole="admin"><ServiceAdd /></ProtectedRoute>} />
          <Route path="/technicians" element={<ProtectedRoute requiredRole="admin"><Technicians /></ProtectedRoute>} />
          <Route path="/technicians/:id" element={<ProtectedRoute requiredRole="admin"><TechnicianDetail /></ProtectedRoute>} />
          <Route path="/admins" element={<ProtectedRoute requiredRole="admin"><Admins /></ProtectedRoute>} />
          <Route path="/account" element={<ProtectedRoute><AccountSettings /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute requiredRole="admin"><Settings /></ProtectedRoute>} />
          <Route path="/machines" element={<ProtectedRoute requiredRole="admin"><Machines /></ProtectedRoute>} />
          <Route path="/complaints" element={<ProtectedRoute requiredRole="admin"><ComplaintList /></ProtectedRoute>} />
          <Route path="/complaints/add" element={<ProtectedRoute requiredRole="admin"><ComplaintAdd /></ProtectedRoute>} />
          <Route path="/inventory" element={<ProtectedRoute requiredRole="admin"><Inventory /></ProtectedRoute>} />
          <Route path="/map" element={<ProtectedRoute requiredRole="admin"><Map /></ProtectedRoute>} />
          <Route path="/search" element={<ProtectedRoute requiredRole="admin"><Search /></ProtectedRoute>} />
          <Route path="/export" element={<ProtectedRoute requiredRole="admin"><Export /></ProtectedRoute>} />
          <Route path="/sales" element={<ProtectedRoute requiredRole="admin"><SalesList /></ProtectedRoute>} />
          <Route path="/sales/add" element={<ProtectedRoute requiredRole="admin"><SaleAdd /></ProtectedRoute>} />
          <Route path="/ro-models" element={<ProtectedRoute requiredRole="admin"><RoModels /></ProtectedRoute>} />
          <Route path="/filter-setup" element={<ProtectedRoute requiredRole="admin"><FilterSetup /></ProtectedRoute>} />
          <Route path="/message-templates" element={<ProtectedRoute requiredRole="admin"><MessageTemplates /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </PersistQueryClientProvider>
)

export default App
