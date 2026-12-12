/* eslint-disable react-refresh/only-export-components --
   Route table: exports the `routes` config (shared by App.tsx and tests) next to the lazy page
   components it references. Editing this file just triggers a full reload instead of fast refresh. */
import { lazy, Suspense } from 'react'
import { Navigate, Outlet, type RouteObject } from 'react-router-dom'
import { GuestRoute } from '@/components/auth/GuestRoute'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { LoadingState } from '@/components/common/LoadingState'
import { AppLayout } from '@/components/layout/AppLayout'
import { PublicLayout } from '@/components/layout/PublicLayout'

// Every page is lazy-loaded (one chunk per route). Pages must `export default`.
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'))
const RegisterPage = lazy(() => import('@/pages/auth/RegisterPage'))
const ProfilePage = lazy(() => import('@/pages/auth/ProfilePage'))
const FormsListPage = lazy(() => import('@/pages/forms/FormsListPage'))
const NewFormPage = lazy(() => import('@/pages/forms/NewFormPage'))
const FormBuilderPage = lazy(() => import('@/pages/forms/FormBuilderPage'))
const SharePage = lazy(() => import('@/pages/share/SharePage'))
const ResponsesPage = lazy(() => import('@/pages/responses/ResponsesPage'))
const ResponseDetailPage = lazy(() => import('@/pages/responses/ResponseDetailPage'))
const PublicFormPage = lazy(() => import('@/pages/public/PublicFormPage'))
const ThanksPage = lazy(() => import('@/pages/public/ThanksPage'))
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'))
const SettingsPage = lazy(() => import('@/pages/settings/SettingsPage'))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))

/** Root layout: one Suspense boundary for every lazy page chunk. */
function RootSuspense() {
  return (
    <Suspense fallback={<LoadingState fullScreen />}>
      <Outlet />
    </Suspense>
  )
}

/**
 * All application routes (see PRPs/feedbackhub-contracts.md section 4), for a data router
 * (`createBrowserRouter` in App.tsx, `createMemoryRouter` in tests). A data router is
 * required for `useBlocker` (unsaved-changes guard in the form builder).
 */
export const routes: RouteObject[] = [
  {
    element: <RootSuspense />,
    children: [
      { path: '/', element: <Navigate to="/dashboard" replace /> },

      // Public respondent pages: bare, no auth, no app chrome
      { path: '/f/:publicId', element: <PublicFormPage /> },
      { path: '/f/:publicId/thanks', element: <ThanksPage /> },

      // Auth pages: centered public layout; signed-in users are redirected
      {
        element: <GuestRoute />,
        children: [
          {
            element: <PublicLayout />,
            children: [
              { path: '/login', element: <LoginPage /> },
              { path: '/register', element: <RegisterPage /> },
            ],
          },
        ],
      },

      // Authenticated app
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { path: '/dashboard', element: <DashboardPage /> },
              { path: '/forms', element: <FormsListPage /> },
              { path: '/forms/new', element: <NewFormPage /> },
              { path: '/forms/:id/edit', element: <FormBuilderPage /> },
              { path: '/forms/:id/share', element: <SharePage /> },
              { path: '/forms/:id/responses', element: <ResponsesPage /> },
              { path: '/responses/:id', element: <ResponseDetailPage /> },
              { path: '/settings', element: <SettingsPage /> },
              { path: '/profile', element: <ProfilePage /> },
            ],
          },
        ],
      },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
