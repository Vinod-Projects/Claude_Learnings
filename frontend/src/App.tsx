import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { routes } from '@/routes'

/** Data router (enables `useBlocker`); routes live in routes.tsx so tests can mount them in memory. */
const router = createBrowserRouter(routes)

export default function App() {
  return <RouterProvider router={router} />
}
