import { BrowserRouter } from 'react-router'
import AuthGate from './auth/AuthGate'
import AppRoutes from './routes'

export default function App() {
  return (
    <div className="min-h-screen bg-grouped font-sans text-label">
      <AuthGate>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthGate>
    </div>
  )
}
