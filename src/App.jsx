import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext.jsx';
import RequireRole from './auth/RequireRole.jsx';
import Layout from './components/Layout.jsx';
import FrontPage from './pages/FrontPage.jsx';
import SignIn from './pages/SignIn.jsx';
import Placeholder from './pages/Placeholder.jsx';

export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            {/* Guests: no accouunt needed */}
            <Route index element={<FrontPage />} />
            <Route path="search" element={<Placeholder sc="SC-05" title="Search Found Items" />} />
            <Route path="claim/:itemId" element={<Placeholder sc="SC-06" title="Claim Request" />} />
            <Route path="status" element={<Placeholder sc="SC-07" title="Check Claim Status" />} />
            <Route path="signin" element={<SignIn />} />
            {/* Faculty */}
            <Route element={<RequireRole roles={['Faculty']} />}>
              <Route path="register" element={<Placeholder sc="SC-03" title="Register Found Item" />} />
              <Route path="my-items" element={<Placeholder sc="SC-04" title="My Items" />} />
            </Route>
            {/* Administrator */}
            <Route element={<RequireRole roles={['Administrator']} />}>
              <Route path="claims" element={<Placeholder sc="SC-08" title="Claim Review Queue" />} />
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
