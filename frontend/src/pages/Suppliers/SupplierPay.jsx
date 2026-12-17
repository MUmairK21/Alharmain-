
import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Search,
  Check,
  Coins,
  Truck,
  X,
  Plus,
} from "lucide-react";
import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import {
  getSuppliers,
  paySupplier,
  getSupplierPayments,
} from "../../services/SuppliersService";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK")}`;

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

export default function SupplierPay({
  suppliers = [],
  setSuppliers = () => {},
  payments = [],
  setPayments = () => {},
  shopId,
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language = "ur",
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);

  const [selectedId, setSelectedId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selected = suppliers.find(
    (supplier) => String(supplier.id) === selectedId
  );

  const supplierPayments = useMemo(
    () => payments.filter((payment) => payment.type === "Supplier"),
    [payments]
  );

  const filtered = suppliers.filter((supplier) =>
    (supplier.name || "")
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const suppliersPerPage = 10;
  const totalPages = Math.ceil(filtered.length / suppliersPerPage);
  const startIndex = (currentPage - 1) * suppliersPerPage;

  const paginatedSuppliers = filtered.slice(
    startIndex,
    startIndex + suppliersPerPage
  );

  const totalOutstanding = suppliers.reduce(
    (sum, supplier) =>
      sum + Number(supplier.balance || 0),
    0
  );

  // Load suppliers and supplier payments
  const loadData = async () => {
    if (!shopId) {
      setError("Shop ID is missing.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const [supplierData, paymentData] = await Promise.all([
        getSuppliers(shopId),
        getSupplierPayments(shopId),
      ]);

      setSuppliers(
        Array.isArray(supplierData)
          ? supplierData
          : supplierData.results || []
      );

      setPayments(
        Array.isArray(paymentData)
          ? paymentData
          : paymentData.results || []
      );
    } catch (err) {
      setError(err.message || "Failed to load supplier data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shopId]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const closeModal = () => {
    setShowPaymentModal(false);
    setAmount("");
    setNote("");
    setError("");
  };

  // Save payment through backend
  const savePayment = async () => {
    const value = Number(amount);

    if (!selected || !Number.isFinite(value) || value <= 0) {
      return;
    }

    if (value > Number(selected.balance || 0) || saving) {
      return;
    }

    try {
      setSaving(true);
      setError("");

      await paySupplier(
        shopId,
        selected.id,
        value,
        method,
        note.trim(),
        today()
      );

      closeModal();

      // Reload updated balances and payment history
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to record payment.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="app-shell" dir={isUr ? "rtl" : "ltr"}>
      <Topbar
        user={user}
        onNavigate={onNavigate}
        onLogout={onLogout}
        language={language}
        onLanguageChange={setLanguage}
      />

      <main className="page">
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {t("سپلائر ادائیگی", "Supplier Payments")}
            </h1>
            <p className="muted">
              {t(
                "سپلائر کا بقایا ادا کریں اور ادائیگی کا ریکارڈ رکھیں",
                "Pay suppliers and keep a payment record"
              )}
            </p>
          </div>

          <button
            className="btn btn-primary"
            onClick={() => {
              setError("");
              setShowPaymentModal(true);
            }}
          >
            <Plus size={18} />
            {t("ادائیگی درج کریں", "Record Payment")}
          </button>
        </div>

        {error && (
          <div className="empty" style={{ color: "#dc2626" }}>
            {error}
          </div>
        )}

        <div className="stats">
          <div className="stat">
            <div className="stat-icon">
              <Truck />
            </div>
            <div>
              <div className="stat-label">
                {t("سپلائرز", "Suppliers")}
              </div>
              <div className="stat-value">
                {suppliers.length}
              </div>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon">
              <Wallet />
            </div>
            <div>
              <div className="stat-label">
                {t("کل بقایا", "Total Outstanding")}
              </div>
              <div className="stat-value money">
                {money(totalOutstanding)}
              </div>
            </div>
          </div>

        </div>

        <section className="panel">
          <h2>
            {t("سپلائر تلاش کریں", "Find a Supplier")}
          </h2>

          <div className="field">
            <label>{t("نام", "Name")}</label>

            <div style={{ position: "relative" }}>
              <Search
                size={18}
                style={{
                  position: "absolute",
                  insetInlineStart: 12,
                  top: 17,
                }}
              />

              <input
                className="input"
                style={{ paddingInlineStart: 40 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  "سپلائر کا نام",
                  "Supplier name"
                )}
              />
            </div>
          </div>

          <div className="table-wrap">
            <table
              dir={isUr ? "rtl" : "ltr"}
              style={{
                width: "100%",
                direction: isUr ? "rtl" : "ltr",
                textAlign: "center",
              }}
            >
              <thead>
                <tr>
                  <th>{t("سپلائر", "Supplier")}</th>
                  <th>{t("بقایا رقم", "Outstanding Balance")}</th>
                  
                </tr>
              </thead>

              <tbody>
                {paginatedSuppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td>
                      <b>{supplier.name}</b>
                    </td>

                    <td className="money">
                      {money(supplier.balance)}
                    </td>
               
                  </tr>
                ))}
              </tbody>
            </table>

            {loading && (
              <div className="empty">
                {t("لوڈ ہو رہا ہے...", "Loading suppliers...")}
              </div>
            )}

            {!loading && !filtered.length && (
              <div className="empty">
                <Truck size={34} />
                <p>
                  {t("کوئی سپلائر نہیں ملا", "No suppliers found")}
                </p>
              </div>
            )}
          </div>

          {!loading && filtered.length > 0 && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 12,
                marginTop: 18,
              }}
            >
              <span className="muted">
                {t("دکھائے جا رہے ہیں", "Showing")}{" "}
                {startIndex + 1}–{Math.min(startIndex + suppliersPerPage, filtered.length)}{" "}
                {t("از", "of")} {filtered.length}
              </span>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                >
                  {t("پچھلا", "Previous")}
                </button>

                <span className="chip">
                  {currentPage} / {totalPages}
                </span>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.min(totalPages, page + 1)
                    )
                  }
                >
                  {t("اگلا", "Next")}
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="panel" style={{ marginTop: 20 }}>
          <h2>
            {t("حالیہ ادائیگیاں", "Recent Payments")}
          </h2>

          <div className="table-wrap">
            <table
              dir={isUr ? "rtl" : "ltr"}
              style={{
                width: "100%",
                direction: isUr ? "rtl" : "ltr",
                textAlign: "center",
              }}
            >
              <thead>
                <tr>
                  <th>{t("تاریخ", "Date")}</th>
                  <th>{t("سپلائر", "Supplier")}</th>
                  <th>{t("طریقہ", "Method")}</th>
                  <th>{t("نوٹ", "Note")}</th>
                  <th>{t("رقم", "Amount")}</th>
                </tr>
              </thead>

              <tbody>
                {supplierPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="latin">
                      {payment.date}
                    </td>

                    <td>{payment.person}</td>

                    <td>{payment.method || "Cash"}</td>

                    <td>{payment.note || "—"}</td>

                    <td className="money">
                      {money(payment.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!loading && !supplierPayments.length && (
              <div className="empty">
                <Wallet size={34} />
                <p>
                  {t(
                    "ابھی کوئی ادائیگی درج نہیں",
                    "No supplier payments recorded yet"
                  )}
                </p>
              </div>
            )}
          </div>
        </section>
      </main>

      {showPaymentModal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">
                {t(
                  "سپلائر ادائیگی درج کریں",
                  "Record Supplier Payment"
                )}
              </h2>

              <button
                className="btn btn-secondary btn-sm"
                onClick={closeModal}
              >
                <X size={20} />
              </button>
            </div>

            <div className="field">
              <label>
                {t("سپلائر منتخب کریں", "Select Supplier")}
              </label>

              <select
                className="input"
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  setAmount("");
                }}
              >
                <option value="">
                  {t("سپلائر منتخب کریں", "Choose a supplier")}
                </option>

                {suppliers.map((supplier) => (
                  <option
                    key={supplier.id}
                    value={supplier.id}
                  >
                    {supplier.name} — {money(supplier.balance)}
                  </option>
                ))}
              </select>
            </div>

            {selected && (
              <div className="panel" style={{ marginBottom: 14 }}>
                <b>{selected.name}</b>

                <div className="stat-label">
                  {t("موجودہ بقایا", "Current outstanding")}
                </div>

                <div className="stat-value money">
                  {money(selected.balance)}
                </div>
              </div>
            )}

            <div className="field">
              <label>
                {t("ادائیگی کی رقم", "Payment Amount")}
              </label>

              <input
                className="input money"
                type="number"
                min="0.01"
                max={selected?.balance || undefined}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </div>

            <div className="toolbar">
              {[500, 1000, 5000].map((value) => (
                <button
                  key={value}
                  className="chip"
                  onClick={() =>
                    setAmount(
                      String(
                        Math.min(
                          value,
                          Number(selected?.balance || value)
                        )
                      )
                    )
                  }
                  disabled={!selected}
                >
                  {value.toLocaleString("en-PK")}
                </button>
              ))}

              <button
                className="chip"
                disabled={!selected}
                onClick={() =>
                  setAmount(String(selected?.balance || 0))
                }
              >
                {t("مکمل", "Full")}
              </button>
            </div>

            <div className="field">
              <label>
                {t("ادائیگی کا طریقہ", "Payment Method")}
              </label>

              <select
                className="input"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                <option>Cash</option>
                <option>Bank</option>
                <option>Other</option>
              </select>
            </div>

            <div className="field">
              <label>{t("نوٹ", "Note")}</label>

              <input
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("اختیاری", "Optional")}
              />
            </div>

            {selected &&
              Number(amount) > Number(selected.balance || 0) && (
                <p className="badge badge-danger">
                  {t(
                    "رقم بقایا سے زیادہ نہیں ہو سکتی",
                    "Payment cannot exceed the outstanding balance"
                  )}
                </p>
              )}

            {error && (
              <p style={{ color: "#dc2626", marginBottom: 12 }}>
                {error}
              </p>
            )}

            <button
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={
                !selected ||
                !shopId ||
                !Number.isFinite(Number(amount)) ||
                Number(amount) <= 0 ||
                Number(amount) > Number(selected.balance || 0) ||
                saving
              }
              onClick={savePayment}
            >
              <Check />
              {saving
                ? t("محفوظ ہو رہا ہے...", "Saving...")
                : t("ادائیگی محفوظ کریں", "Save Payment")}
            </button>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
