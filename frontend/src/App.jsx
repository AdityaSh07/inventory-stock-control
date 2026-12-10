// Which page shows for which address. Every page except /login sits inside AppLayout (menu and
// top bar) and RequireAuth (signed in). "crumb" is the page's name in the breadcrumbs and title.
import { lazy } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import RequireAuth from './auth/RequireAuth'
import AppLayout from './layout/AppLayout'
import LoginPage from './pages/auth/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import RouteErrorPage from './pages/RouteErrorPage'

// Each page's code is downloaded the first time the page is opened (lazy), so the sign-in page
// does not wait for, say, the chart library that only the dashboard uses. AppLayout shows a
// spinner meanwhile.
const DashboardPage = lazy(() => import('./pages/dashboard/DashboardPage'))
const ItemsPage = lazy(() => import('./pages/items/ItemsPage'))
const ItemPage = lazy(() => import('./pages/items/ItemPage'))
const AlertsPage = lazy(() => import('./pages/alerts/AlertsPage'))
const ImportExportPage = lazy(() => import('./pages/import-export/ImportExportPage'))
const CategoriesPage = lazy(() => import('./pages/manage/CategoriesPage'))
const LocationsPage = lazy(() => import('./pages/manage/LocationsPage'))
const StaffPage = lazy(() => import('./pages/manage/StaffPage'))

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteErrorPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <DashboardPage />, handle: { crumb: 'Dashboard' } },
      {
        path: 'items',
        handle: { crumb: 'Items' },
        children: [
          { index: true, element: <ItemsPage /> },
          { path: ':itemId', element: <ItemPage />, handle: { crumb: 'Item details' } },
        ],
      },
      { path: 'alerts', element: <AlertsPage />, handle: { crumb: 'Low-stock alerts' } },
      { path: 'import-export', element: <ImportExportPage />, handle: { crumb: 'Import / export' } },
      {
        path: 'manage',
        children: [
          {
            path: 'categories',
            element: (
              <RequireAuth managerOnly>
                <CategoriesPage />
              </RequireAuth>
            ),
            handle: { crumb: 'Categories' },
          },
          {
            path: 'locations',
            element: (
              <RequireAuth managerOnly>
                <LocationsPage />
              </RequireAuth>
            ),
            handle: { crumb: 'Locations' },
          },
          {
            path: 'staff',
            element: (
              <RequireAuth managerOnly>
                <StaffPage />
              </RequireAuth>
            ),
            handle: { crumb: 'Staff & access' },
          },
        ],
      },
      { path: '*', element: <NotFoundPage />, handle: { crumb: 'Not found' } },
    ],
  },
])

export default function App() {
  return <RouterProvider router={router} />
}
