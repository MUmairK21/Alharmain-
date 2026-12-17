
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Truck,
  Phone,
  Wallet,
  X,
  Save,
  Eye,
  Receipt,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import {
  getSuppliers,
  addSupplier,
  getSupplierLedger,
  getSupplierPayments,
} from "../../services/SuppliersService";

import { getPurchases } from "../../services/PurchasesService";

const PAGE_SIZE = 10;

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;

export default function Suppliers({
  suppliers = [],
  setSuppliers = () => {},
  shopId,
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language = "ur",
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Supplier history states
  const [supplierLedger, setSupplierLedger] = useState([]);
  const [supplierPayments, setSupplierPayments] = useState([]);
  const [supplierPurchases, setSupplierPurchases] = useState([]);

  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState("");

  // Transaction detail states
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  // Pagination
  const [supplierPage, setSupplierPage] = useState(1);
  const [ledgerPage, setLedgerPage] = useState(1);

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  };

  const getArray = (data, key) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.[key])) return data[key];
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.data?.results)) return data.data.results;
    return [];
  };

  // Reusable pagination
  const renderPagination = (
    currentPage,
    totalPages,
    setPage,
    totalRecords,
    compact = false
  ) => {
    if (totalRecords === 0) return null;

    const startIndex = (currentPage - 1) * PAGE_SIZE;
    const endIndex = Math.min(startIndex + PAGE_SIZE, totalRecords);
    const pages = Math.max(totalPages, 1);

    return (
      <div
        className="pagination"
        style={
          compact
            ? {
                fontSize: 11,
                padding: "10px 4px",
              }
            : undefined
        }
      >
        <span
          className="muted"
          style={compact ? { fontSize: 11 } : undefined}
        >
          {t("دکھایا جا رہا ہے", "Showing")}{" "}
          {startIndex + 1}–{endIndex}{" "}
          {t("از", "of")} {totalRecords}
        </span>

        <div className="pagination-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={currentPage <= 1}
            onClick={() =>
              setPage((page) => Math.max(1, page - 1))
            }
            style={compact ? { fontSize: 11 } : undefined}
          >
            <ChevronLeft size={compact ? 14 : 16} />
            {t("پچھلا", "Previous")}
          </button>

          <span
            className="chip"
            style={compact ? { fontSize: 11 } : undefined}
          >
            {currentPage} / {pages}
          </span>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={currentPage >= pages}
            onClick={() =>
              setPage((page) => Math.min(pages, page + 1))
            }
            style={compact ? { fontSize: 11 } : undefined}
          >
            {t("اگلا", "Next")}
            <ChevronRight size={compact ? 14 : 16} />
          </button>
        </div>
      </div>
    );
  };

  const getRawEntryType = (entry) =>
    String(entry?.entry_type || entry?.type || "").toLowerCase();

  const isPurchase = (entry) =>
    getRawEntryType(entry).includes("purchase");

  const isPayment = (entry) =>
    getRawEntryType(entry).includes("payment");

  const getEntryType = (entry) => {
    if (isPurchase(entry)) {
      return t("خریداری", "Purchase");
    }

    if (isPayment(entry)) {
      return t("ادائیگی", "Payment");
    }

    if (getRawEntryType(entry).includes("opening")) {
      return t("ابتدائی بیلنس", "Opening Balance");
    }

    return entry?.entry_type || entry?.type || t("ریکارڈ", "Record");
  };

  const getPurchaseId = (entry) =>
    entry?.purchase?.id ||
    entry?.purchase_id ||
    (typeof entry?.purchase === "number" ? entry.purchase : null) ||
    null;

  const getPaymentId = (entry) =>
    entry?.payment?.id ||
    entry?.payment_id ||
    (typeof entry?.payment === "number" ? entry.payment : null) ||
    null;

  const getPurchaseReference = (entry) => {
    if (entry?.reference) return entry.reference;

    const id = getPurchaseId(entry);
    return id ? `Purchase #${id}` : "—";
  };

  const getEntryDate = (entry) => {
    if (isPurchase(entry)) {
      const purchase = supplierPurchases.find(
        (item) => Number(item.id) === Number(getPurchaseId(entry))
      );

      return purchase?.date || entry?.created_at;
    }

    if (isPayment(entry)) {
      const payment = supplierPayments.find(
        (item) => Number(item.id) === Number(getPaymentId(entry))
      );

      return payment?.date || entry?.created_at;
    }

    return entry?.date || entry?.created_at;
  };

  const closeTransactionDetails = () => {
    setSelectedEntry(null);
    setSelectedPurchase(null);
    setSelectedPayment(null);
    setDetailLoading(false);
    setDetailError("");
  };

  const closeModal = () => {
    setShowForm(false);
    setSelected(null);
    setSupplierLedger([]);
    setSupplierPayments([]);
    setSupplierPurchases([]);
    setLedgerError("");
    setLedgerPage(1);
    closeTransactionDetails();

    setName("");
    setPhone("");
    setAddress("");
  };

  // Load suppliers
  const loadSuppliers = async () => {
    if (!shopId) {
      setError("Shop ID is missing.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await getSuppliers(shopId);

      setSuppliers(getArray(data, "suppliers"));
    } catch (err) {
      setError(err.message || "Failed to load suppliers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!shopId) {
        setLoading(false);
        setError("Shop ID is missing.");
        return;
      }

      try {
        setLoading(true);
        setError("");

        const data = await getSuppliers(shopId);

        if (mounted) {
          setSuppliers(getArray(data, "suppliers"));
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "Failed to load suppliers.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();

    return () => {
      mounted = false;
    };
  }, [shopId, setSuppliers]);

  // Load supplier transaction history
  useEffect(() => {
    if (!selected?.id || !shopId) {
      setSupplierLedger([]);
      setSupplierPayments([]);
      setSupplierPurchases([]);
      setLedgerError("");
      return;
    }

    let mounted = true;

    const loadHistory = async () => {
      try {
        setLedgerLoading(true);
        setLedgerError("");
        setLedgerPage(1);

        const [ledgerResponse, paymentsResponse, purchasesResponse] =
          await Promise.all([
            getSupplierLedger(shopId, selected.id),
            getSupplierPayments(shopId),
            getPurchases(shopId),
          ]);

        if (!mounted) return;

        // Supplier ledger endpoint returns { supplier, ledger: [] }
        const ledger = Array.isArray(ledgerResponse)
          ? ledgerResponse
          : ledgerResponse?.ledger || [];

        const payments = getArray(paymentsResponse, "payments").filter(
          (payment) =>
            Number(payment.supplier_id) === Number(selected.id)
        );

        const purchases = getArray(
          purchasesResponse,
          "purchases"
        ).filter(
          (purchase) =>
            Number(purchase.supplier_id) === Number(selected.id)
        );

        setSupplierLedger(ledger);
        setSupplierPayments(payments);
        setSupplierPurchases(purchases);
      } catch (err) {
        if (mounted) {
          setLedgerError(
            err.message || "Unable to load supplier history."
          );
        }
      } finally {
        if (mounted) setLedgerLoading(false);
      }
    };

    loadHistory();

    return () => {
      mounted = false;
    };
  }, [selected?.id, shopId]);

  // Filter suppliers
  const filtered = useMemo(
    () =>
      suppliers.filter((supplier) =>
        `${supplier.name || ""} ${supplier.phone || ""}`
          .toLowerCase()
          .includes(search.toLowerCase().trim())
      ),
    [suppliers, search]
  );

  // Statistics
  const totalPayable = suppliers.reduce(
    (sum, supplier) => sum + Number(supplier.balance || 0),
    0
  );

  // Supplier pagination
  const totalSupplierPages = Math.ceil(
    filtered.length / PAGE_SIZE
  );

  const paginatedSuppliers = filtered.slice(
    (supplierPage - 1) * PAGE_SIZE,
    supplierPage * PAGE_SIZE
  );

  // Ledger pagination
  const totalLedgerPages = Math.ceil(
    supplierLedger.length / PAGE_SIZE
  );

  const paginatedLedger = supplierLedger.slice(
    (ledgerPage - 1) * PAGE_SIZE,
    ledgerPage * PAGE_SIZE
  );

  useEffect(() => {
    if (supplierPage > Math.max(1, totalSupplierPages)) {
      setSupplierPage(Math.max(1, totalSupplierPages));
    }
  }, [supplierPage, totalSupplierPages]);

  useEffect(() => {
    if (ledgerPage > Math.max(1, totalLedgerPages)) {
      setLedgerPage(Math.max(1, totalLedgerPages));
    }
  }, [ledgerPage, totalLedgerPages]);

  // Add supplier
  const saveSupplier = async () => {
    if (!name.trim() || !shopId || saving) return;

    try {
      setSaving(true);
      setError("");

      await addSupplier(
        shopId,
        name.trim(),
        phone.trim(),
        address.trim()
      );

      setName("");
      setPhone("");
      setAddress("");
      setShowForm(false);

      await loadSuppliers();
    } catch (err) {
      setError(err.message || "Failed to add supplier.");
    } finally {
      setSaving(false);
    }
  };

  // Open purchase/payment detail
  const openTransactionDetails = async (entry) => {
    setSelectedEntry(entry);
    setSelectedPurchase(null);
    setSelectedPayment(null);
    setDetailError("");

    try {
      setDetailLoading(true);

      if (isPurchase(entry)) {
        const purchaseId = getPurchaseId(entry);

        if (!purchaseId) {
          throw new Error(
            "Purchase ID is missing from this transaction."
          );
        }

        const purchase = supplierPurchases.find(
          (item) => Number(item.id) === Number(purchaseId)
        );

        if (!purchase) {
          throw new Error(
            `Purchase #${purchaseId} could not be found.`
          );
        }

        setSelectedPurchase(purchase);
      } else if (isPayment(entry)) {
        const paymentId = getPaymentId(entry);

        const payment = supplierPayments.find(
          (item) => Number(item.id) === Number(paymentId)
        );

        if (!payment) {
          throw new Error(
            "Payment details could not be found."
          );
        }

        setSelectedPayment(payment);
      }
    } catch (err) {
      setDetailError(
        err.message || "Could not load transaction details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const getPurchaseItems = (purchase) =>
    Array.isArray(purchase?.items) ? purchase.items : [];

  const getPurchaseTotal = (purchase) =>
    Number(
      purchase?.total_amount ??
        getPurchaseItems(purchase).reduce(
          (sum, item) => sum + Number(item.line_total || 0),
          0
        )
    );

  return (
    <div
      className="app-shell"
      dir={isUr ? "rtl" : "ltr"}
      lang={isUr ? "ur" : "en"}
    >
      <style>{`
        .compact-modal-table th,
        .compact-modal-table td {
          font-size: 11px !important;
          padding: 6px 4px !important;
          line-height: 1.3;
        }

        .compact-modal-table th {
          white-space: nowrap;
        }

        .compact-modal-table td {
          overflow-wrap: anywhere;
        }

        .compact-modal-table td.latin,
        .compact-modal-table td.money {
          white-space: nowrap;
          font-size: 10px !important;
        }

        .supplier-info-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 18px;
        }

        .supplier-info-item {
          min-width: 0;
          padding: 12px;
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
        }

        .supplier-info-item label {
          display: block;
          margin-bottom: 6px;
          color: #64748b;
          font-size: 12px;
        }

        .supplier-info-item strong {
          display: block;
          overflow-wrap: anywhere;
          font-size: 13px;
        }

        @media (max-width: 520px) {
          .supplier-info-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <Topbar
        user={user}
        language={language}
        onLanguageChange={setLanguage}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="page">
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {t("سپلائرز", "Suppliers")}
            </h1>

            <p className="muted">
              {t(
                "اپنے تمام سپلائرز اور ان کے بقایا جات دیکھیں",
                "Manage suppliers and the amounts payable to them"
              )}
            </p>
          </div>

          <button
            className="btn btn-primary"
            onClick={() => {
              setError("");
              setShowForm(true);
            }}
            type="button"
          >
            <Plus />
            {t("نیا سپلائر", "Add Supplier")}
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
                {t("کل سپلائرز", "Total Suppliers")}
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
                {t("کل بقایا", "Total Payable")}
              </div>

              <div className="stat-value money">
                {money(totalPayable)}
              </div>
            </div>
          </div>

        </div>

        <section className="panel">
          <div className="toolbar">
            <div className="field" style={{ flex: 1, minWidth: 220 }}>
              <label>
                {t("سپلائر تلاش کریں", "Search suppliers")}
              </label>

              <div style={{ position: "relative" }}>
                <Search
                  size={19}
                  style={{
                    position: "absolute",
                    insetInlineStart: 12,
                    top: 17,
                  }}
                />

                <input
                  className="input"
                  style={{ paddingInlineStart: 42 }}
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSupplierPage(1);
                  }}
                  placeholder={t(
                    "نام یا فون نمبر",
                    "Name or phone number"
                  )}
                />
              </div>
            </div>

            <span className="badge badge-info">
              {filtered.length} {t("سپلائرز", "suppliers")}
            </span>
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
                  <th>{t("نام", "Supplier")}</th>
                  <th>{t("فون", "Phone")}</th>
                  <th>{t("پتہ", "Address")}</th>
                  <th>{t("بقایا", "Balance")}</th>
                  <th>{t("تفصیل", "Details")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5">
                      <div className="empty">
                        {t("لوڈ ہو رہا ہے...", "Loading suppliers...")}
                      </div>
                    </td>
                  </tr>
                ) : paginatedSuppliers.length > 0 ? (
                  paginatedSuppliers.map((supplier) => (
                    <tr key={supplier.id}>
                      <td>
                        <b>{supplier.name}</b>
                      </td>

                      <td className="latin" dir="ltr">
                        {supplier.phone || "—"}
                      </td>

                      <td>
                        {supplier.address || "—"}
                      </td>

                      <td className="money" dir="ltr">
                        {money(supplier.balance)}
                      </td>

                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setLedgerPage(1);
                            setSelected(supplier);
                          }}
                          type="button"
                        >
                          <Eye size={16} />
                          {t("دیکھیں", "View")}
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5">
                      <div className="empty">
                        <Truck size={36} />
                        <p>
                          {t(
                            "کوئی سپلائر نہیں ملا",
                            "No suppliers found"
                          )}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {!loading &&
              filtered.length > 0 &&
              renderPagination(
                supplierPage,
                totalSupplierPages,
                setSupplierPage,
                filtered.length
              )}
          </div>
        </section>
      </main>

      <Footer />

      {/* Add Supplier / Supplier Details Modal */}
      {(showForm || selected) && (
        <div className="overlay" onClick={closeModal}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {showForm
                  ? t("نیا سپلائر شامل کریں", "Add Supplier")
                  : t(
                      "سپلائر کی تفصیل اور کھاتہ",
                      "Supplier Details & History"
                    )}
              </h2>

              <button
                className="btn btn-secondary btn-sm"
                onClick={closeModal}
                type="button"
              >
                <X />
              </button>
            </div>

            {showForm ? (
              <>
                <div className="field">
                  <label>{t("نام", "Name")} *</label>

                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("نام درج کریں", "Enter supplier name")}
                    autoFocus
                  />
                </div>

                <div className="field">
                  <label>{t("فون نمبر", "Phone Number")}</label>

                  <input
                    className="input latin"
                    dir="ltr"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>{t("پتہ", "Address")}</label>

                  <input
                    className="input"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>

                <div className="toolbar">
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={closeModal}
                  >
                    {t("منسوخ کریں", "Cancel")}
                  </button>

                  <button
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    disabled={!name.trim() || saving || !shopId}
                    onClick={saveSupplier}
                    type="button"
                  >
                    <Save />
                    {saving
                      ? t("محفوظ ہو رہا ہے...", "Saving...")
                      : t("محفوظ کریں", "Save Supplier")}
                  </button>
                </div>
              </>
            ) : (
              selected && (
                <>
                  <div className="panel" style={{ marginBottom: 16 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        marginBottom: 15,
                      }}
                    >
                      <div className="stat-icon">
                        <Truck size={27} />
                      </div>

                      <div>
                        <h3 style={{ margin: 0 }}>
                          {selected.name}
                        </h3>

                        <span className="muted">
                          {t("سپلائر", "Supplier")}
                        </span>
                      </div>
                    </div>

                    <div className="supplier-info-grid">
                      <div className="supplier-info-item">
                        <label>{t("فون نمبر", "Phone Number")}</label>
                        <strong className="latin" dir="ltr">
                          {selected.phone || "—"}
                        </strong>
                      </div>

                      <div className="supplier-info-item">
                        <label>{t("پتہ", "Address")}</label>
                        <strong>
                          {selected.address || "—"}
                        </strong>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                      }}
                    >
                      <div
                        className="stat-icon"
                        style={{
                          background: "#fdecec",
                          color: "#c62828",
                        }}
                      >
                        <Wallet size={27} />
                      </div>

                      <div>
                        <div className="stat-label">
                          {t("سپلائر کا بقایا", "Outstanding Payable")}
                        </div>

                        <div
                          className="stat-value money"
                          style={{
                            color: Number(selected.balance) > 0
                              ? "#c62828"
                              : "#0f6b45",
                          }}
                          dir="ltr"
                        >
                          {money(selected.balance)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Supplier Transaction History */}
                  <div style={{ marginTop: 20 }}>
                    <div className="page-head" style={{ marginBottom: 12 }}>
                      <div>
                        <h3 style={{ margin: 0 }}>
                          {t(
                            "سپلائر کا مکمل کھاتہ",
                            "Supplier Transaction History"
                          )}
                        </h3>

                        <p className="muted" style={{ margin: "5px 0 0" }}>
                          {t(
                            "تمام خریداریوں اور ادائیگیوں کا ریکارڈ",
                            "All purchases and payments"
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="panel table-wrap">
                      <table
                        className="compact-modal-table"
                        dir={isUr ? "rtl" : "ltr"}
                        style={{
                          width: "100%",
                          minWidth: "650px",
                          textAlign: "center",
                          tableLayout: "auto",
                        }}
                      >
                        <thead>
                          <tr>
                            <th>{t("تاریخ", "Date")}</th>
                            <th>{t("قسم", "Type")}</th>
                            <th>{t("حوالہ نمبر", "Reference")}</th>
                            <th>{t("تفصیل", "Description")}</th>
                            <th>{t("رقم", "Amount")}</th>
                            <th>{t("عمل", "Action")}</th>
                          </tr>
                        </thead>

                        <tbody>
                          {ledgerLoading ? (
                            <tr>
                              <td colSpan="6">
                                <div className="empty">
                                  {t(
                                    "ریکارڈ لوڈ ہو رہا ہے...",
                                    "Loading supplier history..."
                                  )}
                                </div>
                              </td>
                            </tr>
                          ) : ledgerError ? (
                            <tr>
                              <td colSpan="6">
                                <div
                                  className="empty"
                                  style={{ color: "#c62828" }}
                                >
                                  {ledgerError}
                                </div>
                              </td>
                            </tr>
                          ) : paginatedLedger.length > 0 ? (
                            paginatedLedger.map((entry) => (
                              <tr key={`${entry.entry_type}-${entry.id}`}>
                                <td className="latin" dir="ltr">
                                  {formatDate(getEntryDate(entry))}
                                </td>

                                <td>
                                  <span
                                    style={{
                                      color: isPayment(entry)
                                        ? "#0f6b45"
                                        : "#c62828",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {getEntryType(entry)}
                                  </span>
                                </td>

                                <td className="latin" dir="ltr">
                                  <b>
                                    {isPurchase(entry)
                                      ? getPurchaseReference(entry)
                                      : entry.reference || "—"}
                                  </b>
                                </td>

                                <td>
                                  {entry.notes || entry.description || "—"}
                                </td>

                                <td
                                  className="money"
                                  dir="ltr"
                                  style={{
                                    color: isPayment(entry)
                                      ? "#0f6b45"
                                      : "#c62828",
                                    fontWeight: 600,
                                  }}
                                >
                                  {isPayment(entry) ? "− " : "+ "}
                                  {money(Math.abs(Number(entry.amount || 0)))}
                                </td>

                                <td>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    type="button"
                                    onClick={() =>
                                      openTransactionDetails(entry)
                                    }
                                  >
                                    <Eye size={15} />
                                    {t("دیکھیں", "View")}
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan="6">
                                <div className="empty">
                                  <Receipt
                                    size={35}
                                    style={{ marginBottom: 8 }}
                                  />

                                  <div>
                                    {t(
                                      "اس سپلائر کا کوئی سابقہ ریکارڈ نہیں",
                                      "No purchase or payment records found"
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>

                      {!ledgerLoading &&
                        !ledgerError &&
                        supplierLedger.length > 0 &&
                        renderPagination(
                          ledgerPage,
                          totalLedgerPages,
                          setLedgerPage,
                          supplierLedger.length,
                          true
                        )}
                    </div>
                  </div>

                  <div className="toolbar" style={{ marginTop: 16 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={closeModal}
                      type="button"
                    >
                      {t("بند کریں", "Close")}
                    </button>

                    {Number(selected.balance) > 0 && (
                      <button
                        className="btn btn-primary"
                        onClick={() => {
                          setSelected(null);
                          onNavigate("supplierpay");
                        }}
                        type="button"
                      >
                        <Wallet size={19} />
                        {t("ادائیگی درج کریں", "Record Payment")}
                      </button>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* Individual Purchase / Payment Details */}
      {selectedEntry && (
        <div
          className="overlay"
          style={{ zIndex: 1000 }}
          onClick={closeTransactionDetails}
        >
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {isPurchase(selectedEntry)
                  ? t("خریداری کی تفصیل", "Purchase Details")
                  : isPayment(selectedEntry)
                    ? t("ادائیگی کی تفصیل", "Payment Details")
                    : t("ٹرانزیکشن کی تفصیل", "Transaction Details")}
              </h2>

              <button
                className="btn btn-secondary btn-sm"
                onClick={closeTransactionDetails}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            {detailLoading ? (
              <div className="empty" style={{ padding: 30 }}>
                {t("تفصیلات لوڈ ہو رہی ہیں...", "Loading details...")}
              </div>
            ) : detailError ? (
              <div
                className="empty"
                style={{ padding: 25, color: "#c62828" }}
              >
                {detailError}
              </div>
            ) : selectedPurchase ? (
              <div className="panel">
                <div className="supplier-info-grid">
                  <div className="supplier-info-item">
                    <label>{t("سپلائر", "Supplier")}</label>
                    <strong>
                      {selectedPurchase.supplier_name || selected.name}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("خریداری نمبر", "Purchase Number")}</label>
                    <strong className="latin" dir="ltr">
                      #{selectedPurchase.id}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("تاریخ", "Date")}</label>
                    <strong className="latin" dir="ltr">
                      {formatDate(selectedPurchase.date)}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("کل رقم", "Total Amount")}</label>
                    <strong className="money" dir="ltr">
                      {money(getPurchaseTotal(selectedPurchase))}
                    </strong>
                  </div>
                </div>

                <div style={{ marginTop: 18 }}>
                  <h3>{t("خریداری کی اشیاء", "Purchased Items")}</h3>

                  <div className="table-wrap">
                    <table
                      className="compact-modal-table"
                      dir={isUr ? "rtl" : "ltr"}
                      style={{
                        width: "100%",
                        minWidth: "650px",
                        textAlign: "center",
                      }}
                    >
                      <thead>
                        <tr>
                          <th>{t("پروڈکٹ", "Product")}</th>
                          <th>{t("تعداد", "Quantity")}</th>
                          <th>{t("فی یونٹ قیمت", "Unit Cost")}</th>
                          <th>{t("کل رقم", "Line Total")}</th>
                          <th>{t("اسٹاک", "Received To")}</th>
                          <th>{t("بیچ نمبر", "Batch No.")}</th>
                          <th>{t("ایکسپائری", "Expiry Date")}</th>
                        </tr>
                      </thead>

                      <tbody>
                        {getPurchaseItems(selectedPurchase).length > 0 ? (
                          getPurchaseItems(selectedPurchase).map(
                            (item, index) => (
                              <tr key={item.id || index}>
                                <td>
                                  {item.product_name ||
                                    item.product?.name ||
                                    "—"}
                                </td>

                                <td className="latin" dir="ltr">
                                  {Number(item.quantity || 0)}
                                </td>

                                <td className="money" dir="ltr">
                                  {money(item.unit_cost)}
                                </td>

                                <td className="money" dir="ltr">
                                  {money(item.line_total)}
                                </td>

                                <td>
                                  {item.received_to === "warehouse"
                                    ? t("گودام", "Warehouse")
                                    : item.received_to === "shop"
                                      ? t("دکان", "Shop")
                                      : item.received_to || "—"}
                                </td>

                                <td className="latin" dir="ltr">
                                  {item.batch_no || "—"}
                                </td>

                                <td className="latin" dir="ltr">
                                  {formatDate(item.expiry_date)}
                                </td>
                              </tr>
                            )
                          )
                        ) : (
                          <tr>
                            <td colSpan="7">
                              {t(
                                "خریداری کی اشیاء دستیاب نہیں",
                                "No purchase items found"
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      marginTop: 15,
                      gap: 10,
                      alignItems: "center",
                    }}
                  >
                    <strong>
                      {t("کل خریداری:", "Purchase Total:")}
                    </strong>

                    <strong
                      className="money"
                      dir="ltr"
                      style={{ color: "#c62828" }}
                    >
                      {money(getPurchaseTotal(selectedPurchase))}
                    </strong>
                  </div>
                </div>
              </div>
            ) : selectedPayment ? (
              <div className="panel">
                <div className="supplier-info-grid">
                  <div className="supplier-info-item">
                    <label>{t("سپلائر", "Supplier")}</label>
                    <strong>
                      {selectedPayment.supplier_name || selected.name}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("ادائیگی نمبر", "Payment Number")}</label>
                    <strong className="latin" dir="ltr">
                      #{selectedPayment.id}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("تاریخ", "Date")}</label>
                    <strong className="latin" dir="ltr">
                      {formatDate(selectedPayment.date)}
                    </strong>
                  </div>

                  <div className="supplier-info-item">
                    <label>{t("رقم", "Amount")}</label>
                    <strong
                      className="money"
                      dir="ltr"
                      style={{ color: "#0f6b45" }}
                    >
                      {money(selectedPayment.amount)}
                    </strong>
                  </div>
                </div>

                <div className="field">
                  <label>{t("ادائیگی کا طریقہ", "Payment Method")}</label>
                  <div>{selectedPayment.method || "—"}</div>
                </div>

                <div className="field">
                  <label>{t("نوٹ", "Note")}</label>
                  <div>{selectedPayment.note || "—"}</div>
                </div>
              </div>
            ) : (
              <div className="panel">
                <div className="field">
                  <label>{t("قسم", "Transaction Type")}</label>
                  <b>{getEntryType(selectedEntry)}</b>
                </div>

                <div className="field">
                  <label>{t("تاریخ", "Date")}</label>
                  <div className="latin" dir="ltr">
                    {formatDate(getEntryDate(selectedEntry))}
                  </div>
                </div>

                <div className="field">
                  <label>{t("تفصیل", "Description")}</label>
                  <div>
                    {selectedEntry.notes || selectedEntry.reference || "—"}
                  </div>
                </div>

                <div className="field">
                  <label>{t("رقم", "Amount")}</label>
                  <div className="money total-amount" dir="ltr">
                    {money(Math.abs(Number(selectedEntry.amount || 0)))}
                  </div>
                </div>
              </div>
            )}

            <div className="toolbar" style={{ marginTop: 16 }}>
              <button
                className="btn btn-secondary"
                onClick={closeTransactionDetails}
                type="button"
              >
                {t("واپس جائیں", "Back to History")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
