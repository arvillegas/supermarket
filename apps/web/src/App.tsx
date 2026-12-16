import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { I18nProvider } from './lib/i18n';
import { ThemeProvider } from './lib/theme';
import { AuthProvider, RoleGuard } from './lib/auth';
import { Layout } from './components/Layout';
import { DemoHub } from './pages/DemoHub';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { OAuthAccountPage } from './pages/OAuthAccountPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';
import { PosPage } from './pages/PosPage';
import { SelfCheckoutPage } from './pages/SelfCheckoutPage';
import { PriceCheckerPage } from './pages/PriceCheckerPage';
import { ManagerPage } from './pages/ManagerPage';
import { AdminErpPage } from './pages/AdminErpPage';
import { ShopPage } from './pages/ShopPage';
import { OpsPage } from './pages/OpsPage';
import { ReceiptPortalPage } from './pages/ReceiptPortalPage';
import { CustomerAccountPage } from './pages/CustomerAccountPage';
import { CustomerServicePage } from './pages/CustomerServicePage';

export function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <Layout>
              <Routes>
              <Route path="/" element={<DemoHub />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/oauth/:provider" element={<OAuthAccountPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route
                path="/pos"
                element={
                  <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'CASHIER']}>
                    <PosPage />
                  </RoleGuard>
                }
              />
              <Route path="/self-checkout" element={<SelfCheckoutPage />} />
              <Route path="/price-checker" element={<PriceCheckerPage />} />
              <Route
                path="/manager"
                element={
                  <RoleGuard allowedRoles={['ADMIN', 'MANAGER']}>
                    <ManagerPage />
                  </RoleGuard>
                }
              />
              <Route
                path="/customer-service"
                element={
                  <RoleGuard allowedRoles={['CUSTOMER_SERVICE', 'ADMIN', 'MANAGER']}>
                    <CustomerServicePage />
                  </RoleGuard>
                }
              />
              <Route
                path="/admin"
                element={
                  <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'WAREHOUSE', 'RECEIVER', 'AUDITOR']}>
                    <AdminErpPage />
                  </RoleGuard>
                }
              />
              <Route path="/shop" element={<ShopPage />} />
              <Route
                path="/account"
                element={
                  <RoleGuard
                    allowedRoles={[
                      'CUSTOMER',
                      'ADMIN',
                      'MANAGER',
                      'CASHIER',
                      'PICKER',
                      'DRIVER',
                      'WAREHOUSE',
                      'RECEIVER',
                      'AUDITOR',
                      'CUSTOMER_SERVICE',
                    ]}
                  >
                    <CustomerAccountPage />
                  </RoleGuard>
                }
              />
              <Route
                path="/ops"
                element={
                  <RoleGuard allowedRoles={['ADMIN', 'MANAGER', 'PICKER', 'DRIVER']}>
                    <OpsPage />
                  </RoleGuard>
                }
              />
              <Route path="/receipt/:receiptNumber" element={<ReceiptPortalPage />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  </ThemeProvider>
  );
}
