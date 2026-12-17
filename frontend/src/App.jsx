import { useEffect, useState } from "react";
import { Routes, Route, Navigate, useNavigate } from "react-router-dom";

import LoginPage from "./pages/Login/LoginPage";
import RegistrationPage from "./pages/Login/RegistrationPage";
import { getRegistrationStatus } from "./services/AuthServices";

import Dashboard from "./pages/Dashboard/Dashboard";
import SellPage from "./pages/Sell/SellPage";
import Sales from "./pages/Sales/Sales";
import ReturnsPage from "./pages/Returns/Returns";
import CollectUdhaarPage from "./pages/CollectUdhaar/CollectUdhaarPage";
import CustomersPage from "./pages/Customers/Customers";
import ProductsPage from "./pages/Products/Products";

import Stock from "./pages/Stock/StockOverview";
import StockTransfer from "./pages/Stock/StockTransfer";
import Expiry from "./pages/Stock/Expiry";

import Suppliers from "./pages/Suppliers/Suppliers";
import SupplierPay from "./pages/Suppliers/SupplierPay";
import Purchases from "./pages/Purchases/Purchases";
import ReportsSettings from "./pages/ReportsSettings/ReportsSettings";

import { seedProducts } from "./data/seed";
import { seedSales } from "./data/seedSales";
import { getCustomers } from "./services/CustomerServices";

// Read the role claim from the JWT access token.
const getRoleFromToken = (token) => {
  try {
    if (!token) return "";

    const payload = token.split(".")[1];

    if (!payload) return "";

    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");

    const paddedBase64 = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "=",
    );

    const decoded = JSON.parse(atob(paddedBase64));

    return decoded.role || "";
  } catch (error) {
    console.error("Could not read role from access token:", error);
    return "";
  }
};

function App() {
  const navigate = useNavigate();

  // Restore the logged-in user after refreshing the application.
  const [auth, setAuth] = useState(() => {
    try {
      const savedSession = localStorage.getItem("khushbo-mahal-session");
      return savedSession ? JSON.parse(savedSession) : null;
    } catch {
      return null;
    }
  });

  const user = auth?.user?.name || "";

  // Get role from user data, session, or JWT token.
  const role = auth?.user?.role || auth?.role || getRoleFromToken(auth?.access);

  const isOwner = String(role).trim().toLowerCase() === "owner";

  const shopId = auth?.shop?.id;

  const [language, setLanguage] = useState("ur");
  const [registrationStatus, setRegistrationStatus] = useState({
    loading: true,
    registered: false,
    error: "",
  });
  const [setupPage, setSetupPage] = useState("choice");
  const [restoreLoading, setRestoreLoading] = useState(false);

  const refreshRegistrationStatus = async () => {
    try {
      const result = await getRegistrationStatus();
      setRegistrationStatus({
        loading: false,
        registered: Boolean(result.registered),
        error: "",
      });
      return Boolean(result.registered);
    } catch (error) {
      setRegistrationStatus({
        loading: false,
        registered: false,
        error: error.message || "Could not check the shop registration status.",
      });
      return false;
    }
  };

  useEffect(() => {
    refreshRegistrationStatus();
  }, []);

  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState(seedProducts);
  const [suppliers, setSuppliers] = useState([]);

  const [payments, setPayments] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [sales, setSales] = useState(seedSales);
  const [settings, setSettings] = useState({});

  const isUr = language === "ur";

  // Load customers from the Django database.
  useEffect(() => {
    if (!shopId) {
      setCustomers([]);
      return;
    }

    const loadCustomers = async () => {
      try {
        const data = await getCustomers(shopId);

        setCustomers(
          Array.isArray(data) ? data : data.results || data.customers || [],
        );
      } catch (error) {
        console.error("Failed to load customers:", error);
        setCustomers([]);
      }
    };

    loadCustomers();
  }, [shopId]);

  // Set application language and direction.
  useEffect(() => {
    document.documentElement.lang = isUr ? "ur" : "en";
    document.documentElement.dir = isUr ? "rtl" : "ltr";
  }, [isUr]);

  // Called after successful login from LoginPage.
  const handleLogin = (data) => {
    if (!data?.access || !data?.refresh) {
      console.error("Login response is missing JWT tokens.");
      return;
    }

    const session = {
      access: data.access,
      refresh: data.refresh,
      user: data.user,
      shop: data.shop,
    };

    localStorage.setItem("khushbo-mahal-session", JSON.stringify(session));

    setAuth(session);
    navigate("/", { replace: true });
  };

  // Registration returns the same session fields as login.
  const handleRegistered = (data) => {
    handleLogin(data);
    setRegistrationStatus({ loading: false, registered: true, error: "" });
  };

  const handleRestoreBackup = async () => {
    if (!window.desktop?.restoreBackup) {
      setRegistrationStatus((current) => ({
        ...current,
        error: "Restore is available only in the installed desktop application.",
      }));
      return;
    }

    try {
      setRestoreLoading(true);
      await window.desktop.restoreBackup();
      const registered = await refreshRegistrationStatus();
      if (!registered) {
        throw new Error("The selected backup does not contain a registered shop.");
      }
      setSetupPage("choice");
    } catch (error) {
      setRegistrationStatus((current) => ({
        ...current,
        error: error.message || "Backup restoration failed.",
      }));
    } finally {
      setRestoreLoading(false);
    }
  };

  // Logout and remove the saved session.
  const handleLogout = () => {
    localStorage.removeItem("khushbo-mahal-session");
    setAuth(null);
    setCustomers([]);
    navigate("/", { replace: true });
  };

  // Prevent access to application pages without login.
  const requireLogin = (element) => {
    return auth ? element : <Navigate to="/" replace />;
  };

  const handleNavigate = (page) => {
    if (page === "sell") navigate("/sell");
    else if (page === "sales") navigate("/sales");
    else if (page === "returns") navigate("/returns");
    else if (page === "collect-udhaar" || page === "udhaar")
      navigate("/collect-udhaar");
    else if (page === "customers") navigate("/customers");
    else if (page === "products") navigate("/products");
    else if (page === "stock") navigate("/stock");
    else if (page === "transfer") navigate("/transfer");
    else if (page === "expiry") navigate("/expiry");
    else if (page === "suppliers") navigate("/suppliers");
    else if (page === "supplier-payments") navigate("/supplier-payments");
    else if (page === "purchases") navigate("/purchases");
    else if (page === "reports" || page === "settings") {
      if (isOwner) navigate("/reports-settings");
    } else if (page === "home") navigate("/");
  };

  return (
    <Routes>
      {/* Login / Dashboard */}
      <Route
        path="/"
        element={
          auth ? (
            <Dashboard
              user={user}
              role={role}
              isOwner={isOwner}
              shopName={auth?.shop?.name || ""}
              shopId={auth?.shop?.id}
              accessToken={auth?.access}
              onNavigate={handleNavigate}
              onLogout={handleLogout}
              language={language}
              setLanguage={setLanguage}
            />
          ) : registrationStatus.loading ? (
            <div className="flex min-h-screen items-center justify-center bg-[#faf7f0] text-lg font-semibold text-[#0b5538]">
              {language === "ur" ? "دکان کی معلومات چیک ہو رہی ہیں..." : "Checking shop setup..."}
            </div>
          ) : registrationStatus.registered ? (
            <LoginPage
              onLogin={handleLogin}
              language={language}
              setLanguage={setLanguage}
            />
          ) : setupPage === "register" ? (
            <RegistrationPage
              onRegistered={handleRegistered}
              onBack={() => setSetupPage("choice")}
              language={language}
              setLanguage={setLanguage}
            />
          ) : (
            <div className="flex min-h-screen items-center justify-center bg-[#faf7f0] px-4 py-10">
              <div className="w-full max-w-xl rounded-3xl border border-[#e8dfc9] bg-white p-8 text-center shadow-xl sm:p-10">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0b5538] text-3xl font-bold text-[#c9a227]">ع</div>
                <h1 className="mt-5 text-2xl font-bold text-[#0b5538]">الحرمین خوشبو محل</h1>
                <p className="mt-1 text-sm text-gray-500">Al Harmain Khushbo Mahal</p>
                <h2 className="mt-8 text-xl font-bold text-gray-800">
                  {language === "ur" ? "خوش آمدید" : "Welcome"}
                </h2>
                <p className="mt-2 text-sm text-gray-600">
                  {language === "ur" ? "شروع کرنے کے لیے نیا کاروبار رجسٹر کریں یا اپنا موجودہ بیک اپ بحال کریں۔" : "Register a new shop or restore an existing shop backup to get started."}
                </p>
                {registrationStatus.error && (
                  <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-left text-sm text-red-700">
                    {registrationStatus.error}
                    <button type="button" onClick={refreshRegistrationStatus} className="ml-2 font-bold underline">
                      {language === "ur" ? "دوبارہ کوشش کریں" : "Retry"}
                    </button>
                  </div>
                )}
                <div className="mt-7 grid gap-3">
                  <button type="button" onClick={() => setSetupPage("register")} className="w-full rounded-xl bg-[#0b5538] px-5 py-4 font-bold text-white transition hover:bg-[#0f6b45]">
                    {language === "ur" ? "نئی دکان رجسٹر کریں" : "Register New Shop"}
                  </button>
                  <button type="button" onClick={handleRestoreBackup} disabled={restoreLoading || !window.desktop?.restoreBackup} className="w-full rounded-xl border border-[#c9a227] bg-[#faf7f0] px-5 py-4 font-bold text-[#0b5538] transition hover:bg-[#f4eddb] disabled:cursor-not-allowed disabled:opacity-50">
                    {restoreLoading ? (language === "ur" ? "بیک اپ بحال ہو رہا ہے..." : "Restoring backup...") : (language === "ur" ? "موجودہ بیک اپ بحال کریں" : "Restore Existing Shop")}
                  </button>
                </div>
                <button type="button" onClick={() => setLanguage(language === "ur" ? "en" : "ur")} className="mt-6 text-sm font-semibold text-gray-500 hover:text-[#0b5538]">
                  {language === "ur" ? "English" : "اردو"}
                </button>
              </div>
            </div>
          )
        }
      />

      {/* Optional direct login URL */}
      <Route
        path="/login"
        element={
          auth ? (
            <Navigate to="/" replace />
          ) : registrationStatus.loading ? (
            <div className="flex min-h-screen items-center justify-center bg-[#faf7f0]">Loading...</div>
          ) : registrationStatus.registered ? (
            <LoginPage
              onLogin={handleLogin}
              language={language}
              setLanguage={setLanguage}
            />
          ) : (
            <Navigate to="/" replace />
          )
        }
      />

      {/* Sell */}
      <Route
        path="/sell"
        element={requireLogin(
          <SellPage
            user={user}
            role={role}
            shopId={shopId}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />
      {/* Sales */}
      <Route
        path="/sales"
        element={requireLogin(
          <Sales
            user={user}
            role={role}
            shopId={shopId}
            accessToken={auth?.access}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Returns */}
      <Route
        path="/returns"
        element={requireLogin(
          <ReturnsPage
            user={user}
            role={role}
            shopId={shopId}
            sales={sales}
            setSales={setSales}
            products={products}
            setProducts={setProducts}
            customers={customers}
            setCustomers={setCustomers}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Collect Udhaar */}
      <Route
        path="/collect-udhaar"
        element={requireLogin(
          <CollectUdhaarPage
            user={user}
            role={role}
            shopId={shopId}
            customers={customers}
            setCustomers={setCustomers}
            onNavigate={handleNavigate}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Customers */}
      <Route
        path="/customers"
        element={requireLogin(
          <CustomersPage
            user={user}
            role={role}
            shopId={shopId}
            customers={customers}
            setCustomers={setCustomers}
            onNavigate={handleNavigate}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Products */}
      <Route
        path="/products"
        element={requireLogin(
          <ProductsPage
            user={user}
            role={role}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Stock Overview */}
      <Route
        path="/stock"
        element={requireLogin(
          <Stock
            user={user}
            role={role}
            shopId={shopId}
            products={products}
            setProducts={setProducts}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Stock Transfer */}
      <Route
        path="/transfer"
        element={requireLogin(
          <StockTransfer
            products={products}
            setProducts={setProducts}
            shopId={shopId}
            user={user}
            role={role}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Expiry */}
      <Route
        path="/expiry"
        element={requireLogin(
          <Expiry
            user={user}
            role={role}
            shopId={shopId}
            products={products}
            setProducts={setProducts}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Suppliers */}
      <Route
        path="/suppliers"
        element={requireLogin(
          <Suppliers
            suppliers={suppliers}
            shopId={shopId}
            setSuppliers={setSuppliers}
            user={user}
            role={role}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Supplier Payments */}
      <Route
        path="/supplier-payments"
        element={requireLogin(
          <SupplierPay
            suppliers={suppliers}
            shopId={shopId}
            setSuppliers={setSuppliers}
            payments={payments}
            setPayments={setPayments}
            user={user}
            role={role}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Purchases */}
      <Route
        path="/purchases"
        element={requireLogin(
          <Purchases
            products={products}
            shopId={shopId}
            setProducts={setProducts}
            suppliers={suppliers}
            setSuppliers={setSuppliers}
            purchases={purchases}
            setPurchases={setPurchases}
            user={user}
            role={role}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            language={language}
            setLanguage={setLanguage}
          />,
        )}
      />

      {/* Reports and Settings - Owner only */}
      <Route
        path="/reports-settings"
        element={requireLogin(
          isOwner ? (
            <ReportsSettings
              sales={sales}
              customers={customers}
              suppliers={suppliers}
              payments={payments}
              purchases={purchases}
              products={products}
              setProducts={setProducts}
              setCustomers={setCustomers}
              setSuppliers={setSuppliers}
              setSales={setSales}
              setPayments={setPayments}
              setPurchases={setPurchases}
              settings={settings}
              setSettings={setSettings}
              user={user}
              role={role}
              onNavigate={handleNavigate}
              onLogout={handleLogout}
              language={language}
              setLanguage={setLanguage}
            />
          ) : (
            <Navigate to="/" replace />
          ),
        )}
      />

      {/* Unknown routes */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
