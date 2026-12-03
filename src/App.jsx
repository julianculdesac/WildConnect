import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import RequireRole from './auth/RequireRole.jsx';
import Layout from './components/Layout.jsx';
import FrontPage from './pages/FrontPage.jsx';
import SignIn from './pages/SignIn.jsx';
import RegisterItem from './pages/RegisterItem.jsx';
import ClaimQueue from './pages/ClaimQueue.jsx';
import Placeholder from './pages/Placeholder.jsx';

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            {/* Guests: everything (browse, search, claim, check status) is on the Front Page */}
            <Route index element={<FrontPage />} />
            <Route path="signin" element={<SignIn />} />
            {/* Faculty and Administrator: only these roles may register items */}
            <Route element={<RequireRole roles={['Faculty', 'Administrator']} />}>
              <Route path="register" element={<RegisterItem />} />
            </Route>
            {/* Faculty only */}
            <Route element={<RequireRole roles={['Faculty']} />}>
              <Route path="my-items" element={<Placeholder sc="SC-04" title="My Items" />} />
            </Route>
            {/* Administrator only */}
            <Route element={<RequireRole roles={['Administrator']} />}>
              <Route path="claims" element={<ClaimQueue />} />
              <Route path="items" element={<Placeholder sc="SC-09" title="Item Management" />} />
              <Route path="faculty" element={<Placeholder sc="SC-11" title="Faculty Accounts" />} />
              <Route path="log" element={<Placeholder sc="SC-10" title="Audit Log" />} />
              <Route path="reports" element={<Placeholder sc="SC-12" title="Reports" />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
