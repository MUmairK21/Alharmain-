
import { useEffect, useMemo, useState } from "react";
import {
  Home,
  Languages,
  Plus,
  Search,
  Users,
  UserRound,
  X,
  Wallet,
  Receipt,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  getCustomers,
  addCustomer,
  getCustomerLedger,
} from "../../services/CustomerServices";

import {
  getSales,
  getSaleDetails,
} from "../../services/SalesServices";

const PAGE_SIZE = 10;

function CustomersPage({
  customers = [],
  setCustomers,
  shopId,
  onNavigate,
  user = "Ali",
  language,
  setLanguage,
}) {
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [limit, setLimit] = useState("10000");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [customerLedger, setCustomerLedger] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerError, setLedgerError] = useState("");

  const [selectedEntry, setSelectedEntry] = useState(null);
  const [selectedSale, setSelectedSale] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  // Pagination states
  const [customerPage, setCustomerPage] = useState(1);
  const [ledgerPage, setLedgerPage] = useState(1);

  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);

  const money = (amount) =>
    `Rs. ${Number(amount || 0).toLocaleString("en-PK", {
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return value;

    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  };

  // Reusable pagination controls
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

  const getBillNumber = (entry) => {
    const reference = String(entry?.reference || "").trim();

    const referenceMatch = reference.match(
      /(?:sale\s+)?bill\s*#?\s*(.+)$/i
    );

    if (referenceMatch?.[1]) {
      return referenceMatch[1].trim();
    }

    return (
      entry?.bill_number ||
      entry?.invoice_number ||
      entry?.invoice_no ||
      entry?.bill_no ||
      entry?.sale?.bill_number ||
      entry?.sale?.invoice_number ||
      entry?.sale?.invoice_no ||
      entry?.sale?.bill_no ||
      "—"
    );
  };

  const getEntryType = (entry) => {
    const type = String(
      entry?.type || entry?.entry_type || ""
    ).toLowerCase();

    if (type.includes("payment")) {
      return t("وصولی", "Payment");
    }

    if (type.includes("sale")) {
      return t("سیل", "Sale");
    }

    return entry?.type || entry?.entry_type || t("ریکارڈ", "Record");
  };

  const getRawEntryType = (entry) =>
    String(entry?.type || entry?.entry_type || "").toLowerCase();

  const isPayment = (entry) =>
    getRawEntryType(entry).includes("payment");

  const isSale = (entry) =>
    getRawEntryType(entry).includes("sale");

  const getSalesArray = (data) => {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.sales)) return data.sales;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.data?.results)) return data.data.results;
    return [];
  };

  const getInvoice = (sale) =>
    sale?.bill_number ||
    sale?.invoice_number ||
    sale?.invoice_no ||
    sale?.bill_no ||
    sale?.bill?.bill_number ||
    (sale?.id ? `#${sale.id}` : "—");

  const getSalePaid = (sale) =>
    Number(
      sale?.paid_amount ??
        sale?.paid ??
        sale?.amount_paid ??
        0
    );

  const getSaleItems = (sale) =>
    Array.isArray(sale?.items)
      ? sale.items
      : Array.isArray(sale?.sale_items)
        ? sale.sale_items
        : [];

  const normalizeInvoice = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/^sale\s+bill\s*/i, "")
      .replace(/^#/, "")
      .replace(/\s+/g, "");

  const closeModal = () => {
    setModal(null);
    setSelectedEntry(null);
    setSelectedSale(null);
    setDetailError("");
    setDetailLoading(false);
    setName("");
    setPhone("");
    setLimit("10000");
    setLedgerPage(1);
  };

  const closeTransactionDetails = () => {
    setSelectedEntry(null);
    setSelectedSale(null);
    setDetailError("");
    setDetailLoading(false);
  };

  // Load and automatically refresh customers
  useEffect(() => {
    if (!shopId) {
      setLoading(false);
      return;
    }

    let isMounted = true;

    const loadCustomers = async () => {
      try {
        const data = await getCustomers(shopId);

        if (isMounted) {
          const updatedCustomers = Array.isArray(data)
            ? data
            : data.results || data.customers || [];

          setCustomers(updatedCustomers);

          // Update the currently selected customer's information
          setModal((previous) => {
            if (
              previous?.type !== "details" ||
              !previous.customer?.id
            ) {
              return previous;
            }

            const updatedCustomer = updatedCustomers.find(
              (customer) =>
                customer.id === previous.customer.id
            );

            if (!updatedCustomer) return previous;

            return {
              ...previous,
              customer: updatedCustomer,
            };
          });
        }
      } catch (error) {
        if (isMounted) {
          console.error("Failed to load customers:", error);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    setLoading(true);
    loadCustomers();

    const handleFocus = () => {
      loadCustomers();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadCustomers();
      }
    };

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadCustomers();
      }
    }, 15000);

    window.addEventListener("focus", handleFocus);
    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      isMounted = false;
      clearInterval(interval);

      window.removeEventListener("focus", handleFocus);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [shopId, setCustomers]);

  // Load and automatically refresh customer ledger
  useEffect(() => {
    if (modal?.type !== "details" || !modal.customer?.id) {
      setCustomerLedger([]);
      setLedgerError("");
      return;
    }

    if (!shopId) {
      setLedgerError(
        t("دکان کی معلومات دستیاب نہیں", "Shop information is missing.")
      );
      return;
    }

    let isMounted = true;

    const loadLedger = async (showLoading = false) => {
      try {
        if (showLoading) {
          setLedgerLoading(true);
        }

        setLedgerError("");

        const data = await getCustomerLedger(
          shopId,
          modal.customer.id
        );

        if (isMounted) {
          setCustomerLedger(
            Array.isArray(data)
              ? data
              : data.results || data.ledger || []
          );
        }
      } catch (error) {
        if (isMounted) {
          setLedgerError(
            error.message || "Unable to load customer history."
          );
        }
      } finally {
        if (isMounted && showLoading) {
          setLedgerLoading(false);
        }
      }
    };

    setLedgerPage(1);

    // Initial loading
    loadLedger(true);

    // Refresh when the browser window becomes active
    const handleFocus = () => {
      loadLedger(false);
    };

    // Refresh when returning to the browser tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadLedger(false);
      }
    };

    // Automatic refresh every 15 seconds
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadLedger(false);
      }
    }, 15000);

    window.addEventListener("focus", handleFocus);
    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      isMounted = false;
      clearInterval(interval);

      window.removeEventListener("focus", handleFocus);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [modal?.type, modal?.customer?.id, shopId, language]);

  // Filter customers
  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim();

    return customers.filter((customer) =>
      `${customer.name} ${customer.phone || ""}`
        .toLowerCase()
        .includes(query)
    );
  }, [customers, search]);

  // Main customer pagination
  const totalCustomerPages = Math.ceil(
    filteredCustomers.length / PAGE_SIZE
  );

  const paginatedCustomers = filteredCustomers.slice(
    (customerPage - 1) * PAGE_SIZE,
    customerPage * PAGE_SIZE
  );

  // Ledger pagination
  const totalLedgerPages = Math.ceil(
    customerLedger.length / PAGE_SIZE
  );

  const paginatedLedger = customerLedger.slice(
    (ledgerPage - 1) * PAGE_SIZE,
    ledgerPage * PAGE_SIZE
  );

  // Keep page numbers valid when records change
  useEffect(() => {
    if (customerPage > Math.max(1, totalCustomerPages)) {
      setCustomerPage(Math.max(1, totalCustomerPages));
    }
  }, [customerPage, totalCustomerPages]);

  useEffect(() => {
    if (ledgerPage > Math.max(1, totalLedgerPages)) {
      setLedgerPage(Math.max(1, totalLedgerPages));
    }
  }, [ledgerPage, totalLedgerPages]);

  const totalUdhaar = customers.reduce(
    (total, customer) =>
      total + Number(customer.balance || 0),
    0
  );

  // Add customer
  const handleAddCustomer = async (e) => {
    e.preventDefault();

    if (!name.trim()) return;

    if (!shopId) {
      alert("Shop information is not available.");
      return;
    }

    try {
      setSaving(true);

      const newCustomer = await addCustomer(
        shopId,
        name.trim(),
        phone.trim(),
        Number(limit) || 0
      );

      setCustomers((previous) => [...previous, newCustomer]);

      setCustomerPage(1);
      closeModal();
    } catch (error) {
      alert(error.message || "Failed to save customer.");
    } finally {
      setSaving(false);
    }
  };

  // Open transaction details
  const openTransactionDetails = async (entry) => {
    setSelectedEntry(entry);
    setSelectedSale(null);
    setDetailError("");

    if (!isSale(entry)) return;

    try {
      setDetailLoading(true);

      let saleId =
        entry?.sale_id ||
        entry?.sale?.id ||
        entry?.related_sale_id;

      if (!saleId) {
        const salesResponse = await getSales(shopId);
        const sales = getSalesArray(salesResponse);

        const billNumber = getBillNumber(entry);
        const normalizedBill = normalizeInvoice(billNumber);

        if (!normalizedBill || normalizedBill === "—") {
          throw new Error(
            "Bill number is missing from this customer transaction."
          );
        }

        const matchedSale = sales.find((sale) => {
          const invoice = normalizeInvoice(getInvoice(sale));
          return invoice === normalizedBill;
        });

        saleId = matchedSale?.id;
      }

      if (!saleId) {
        throw new Error(
          `Could not find the sale record for bill ${getBillNumber(entry)}.`
        );
      }

      const response = await getSaleDetails(saleId, shopId);

      const sale =
        response?.sale ||
        response?.data?.sale ||
        response?.data ||
        response;

      if (!sale || typeof sale !== "object" || Array.isArray(sale)) {
        throw new Error("Invalid sale details response.");
      }

      setSelectedSale(sale);
    } catch (error) {
      setDetailError(
        error.message || "Could not load sale details."
      );
    } finally {
      setDetailLoading(false);
    }
  };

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

        .compact-modal-table td.latin {
          white-space: nowrap;
          font-size: 10px !important;
        }

        .compact-modal-table td.money {
          white-space: nowrap;
          font-size: 10px !important;
        }

        .sale-info-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 18px;
        }

        .sale-info-item {
          min-width: 0;
          padding: 12px;
          background: #f8fafc;
          border: 1px solid #e5e7eb;
          border-radius: 8px;
        }

        .sale-info-item label {
          display: block;
          margin-bottom: 6px;
          color: #64748b;
          font-size: 12px;
        }

        .sale-info-item strong {
          display: block;
          overflow-wrap: anywhere;
          font-size: 13px;
        }

        @media (max-width: 520px) {
          .sale-info-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">ع</div>
          <span>Al Harmain Khushbo Mahal</span>
        </div>

        <div className="top-actions">
          <button
            className="top-btn"
            onClick={() => setLanguage(isUr ? "en" : "ur")}
            type="button"
          >
            <Languages size={17} style={{ verticalAlign: "middle" }} />
            {isUr ? "اردو | English" : "English | اردو"}
          </button>

          <button
            className="top-btn"
            onClick={() => onNavigate?.("home")}
            type="button"
          >
            <Home size={17} style={{ verticalAlign: "middle" }} />
            {t("ہوم", "Home")}
          </button>

          <button className="top-btn" type="button">
            <UserRound size={17} style={{ verticalAlign: "middle" }} />
            {user}
          </button>
        </div>
      </header>

      <main className="page">
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {t("گاہکوں کا انتظام", "Customers")}
            </h1>

            <p className="muted">
              {t(
                "گاہکوں کی معلومات اور ادھار کا ریکارڈ",
                "Manage customer information and outstanding balances"
              )}
            </p>
          </div>

          <button
            className="btn btn-primary"
            onClick={() => setModal({ type: "add" })}
            type="button"
          >
            <Plus size={20} />
            {t("نیا گاہک", "Add Customer")}
          </button>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-icon">
              <Users size={25} />
            </div>

            <div>
              <div className="stat-label">
                {t("کل گاہک", "Total Customers")}
              </div>

              <div className="stat-value">
                {customers.length}
              </div>
            </div>
          </div>

          <div className="stat">
            <div
              className="stat-icon"
              style={{ background: "#fdecec", color: "#c62828" }}
            >
              <Wallet size={25} />
            </div>

            <div>
              <div className="stat-label">
                {t("کل وصول طلب ادھار", "Total Outstanding Udhaar")}
              </div>

              <div
                className="stat-value money"
                style={{ color: "#c62828" }}
              >
                {money(totalUdhaar)}
              </div>
            </div>
          </div>
        </div>

        <div className="toolbar">
          <div style={{ position: "relative", flex: "1 1 250px" }}>
            <Search
              size={19}
              style={{
                position: "absolute",
                top: 18,
                insetInlineStart: 13,
                color: "#888",
              }}
            />

            <input
              className="input"
              style={{ paddingInlineStart: 42 }}
              placeholder={t(
                "نام یا فون نمبر سے تلاش کریں",
                "Search by name or phone number"
              )}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCustomerPage(1);
              }}
            />
          </div>

          <span className="muted">
            {filteredCustomers.length} {t("گاہک", "customers")}
          </span>
        </div>

        {/* Main Customers Table */}
        <div className="panel table-wrap">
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
                <th>{t("نام", "Name")}</th>
                <th>{t("فون", "Phone")}</th>
                <th>{t("ادھار", "Udhaar")}</th>
                <th>{t("حد", "Credit Limit")}</th>
                <th>{t("عمل", "Action")}</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5">
                    <div className="empty">
                      {t("لوڈ ہو رہا ہے...", "Loading customers...")}
                    </div>
                  </td>
                </tr>
              ) : paginatedCustomers.length > 0 ? (
                paginatedCustomers.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <b>{customer.name}</b>
                    </td>

                    <td className="latin" dir="ltr">
                      {customer.phone || "—"}
                    </td>

                    <td>
                      <b
                        className="money"
                        style={{
                          color: customer.balance
                            ? "#c62828"
                            : "#0f6b45",
                        }}
                        dir="ltr"
                      >
                        {money(customer.balance)}
                      </b>
                    </td>

                    <td className="money" dir="ltr">
                      {money(customer.limit)}
                    </td>

                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setLedgerPage(1);
                          setModal({ type: "details", customer });
                        }}
                        type="button"
                      >
                        <Eye size={16} />
                        {t("تفصیل", "View")}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5">
                    <div className="empty">
                      <Users size={38} style={{ marginBottom: 8 }} />
                      <div>
                        {t("کوئی گاہک موجود نہیں", "No customers found")}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {!loading &&
            filteredCustomers.length > 0 &&
            renderPagination(
              customerPage,
              totalCustomerPages,
              setCustomerPage,
              filteredCustomers.length
            )}
        </div>
      </main>

      {/* Customer Add / Details Modal */}
      {modal && (
        <div className="overlay" onClick={closeModal}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {modal.type === "add"
                  ? t("نیا گاہک شامل کریں", "Add New Customer")
                  : t("گاہک کی تفصیل اور کھاتہ", "Customer Details & History")}
              </h2>

              <button
                className="btn btn-secondary btn-sm"
                onClick={closeModal}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            {modal.type === "add" ? (
              <form onSubmit={handleAddCustomer}>
                <div className="field">
                  <label>{t("گاہک کا نام", "Customer Name")}</label>

                  <input
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("نام درج کریں", "Enter customer name")}
                    required
                    autoFocus
                  />
                </div>

                <div className="field">
                  <label>{t("فون نمبر", "Phone Number")}</label>

                  <input
                    className="input latin"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="03XX-XXXXXXX"
                  />
                </div>

                <div className="field">
                  <label>{t("ادھار کی حد", "Credit Limit")}</label>

                  <input
                    className="input money"
                    type="number"
                    min="0"
                    dir="ltr"
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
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
                    type="submit"
                    disabled={saving}
                  >
                    <Plus size={19} />
                    {saving
                      ? t("محفوظ ہو رہا ہے...", "Saving...")
                      : t("گاہک محفوظ کریں", "Save Customer")}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div
                  className="panel flex justify-between"
                  style={{ marginBottom: 16 }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 15,
                    }}
                  >
                    <div className="stat-icon">
                      <UserRound size={27} />
                    </div>

                    <div>
                      <h3 style={{ margin: 0 }}>
                        {modal.customer.name}
                      </h3>

                      <span className="muted">
                        {t("گاہک", "Customer")}
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      marginBottom: 15,
                    }}
                  >
                    <div className="p-3 bg-[#fdecec] rounded-2xl">
                      <Wallet
                        size={27}
                        style={{
                          verticalAlign: "middle",
                          color: "#c62828",
                        }}
                      />
                    </div>

                    <div>
                      <h3 style={{ margin: 0 }}>
                        {t("باقی ادھار", "Outstanding Loan")}
                      </h3>

                      <h3
                        style={{
                          color: modal.customer.balance
                            ? "#c62828"
                            : "#0f6b45",
                        }}
                        dir="ltr"
                      >
                        {money(modal.customer.balance)}
                      </h3>
                    </div>
                  </div>
                </div>

                {/* Customer Transaction History */}
                <div style={{ marginTop: 20 }}>
                  <div className="page-head" style={{ marginBottom: 12 }}>
                    <div>
                      <h3 style={{ margin: 0 }}>
                        {t("گاہک کا مکمل کھاتہ", "Customer Transaction History")}
                      </h3>

                      <p className="muted" style={{ margin: "5px 0 0" }}>
                        {t(
                          "تمام سیلز اور وصولیوں کا ریکارڈ",
                          "All sales and received payments"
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
                          <th>{t("بل نمبر", "Bill No.")}</th>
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
                                  "Loading customer history..."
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
                            <tr key={`${entry.type}-${entry.id}`}>
                              <td className="latin" dir="ltr">
                                {formatDate(
                                  entry.date || entry.created_at
                                )}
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
                                <b>{getBillNumber(entry)}</b>
                              </td>

                              <td>
                                {entry.description || "—"}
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
                                {money(entry.amount)}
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
                                    "اس گاہک کا کوئی سابقہ ریکارڈ نہیں",
                                    "No sales or payment records found"
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>

                    {/* Ledger Pagination */}
                    {!ledgerLoading &&
                      !ledgerError &&
                      customerLedger.length > 0 &&
                      renderPagination(
                        ledgerPage,
                        totalLedgerPages,
                        setLedgerPage,
                        customerLedger.length,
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

                  {Number(modal.customer.balance) > 0 && (
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        const customerId = modal.customer.id;
                        closeModal();
                        onNavigate?.("collect-udhaar", customerId);
                      }}
                      type="button"
                    >
                      <Wallet size={19} />
                      {t("ادھار وصول کریں", "Collect Udhaar")}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Transaction Details Modal */}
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
                {isPayment(selectedEntry)
                  ? t("وصولی کی تفصیل", "Payment Details")
                  : isSale(selectedEntry)
                    ? t("سیل کی تفصیل", "Sale Details")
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
                {t(
                  "تفصیلات لوڈ ہو رہی ہیں...",
                  "Loading transaction details..."
                )}
              </div>
            ) : detailError ? (
              <div
                className="empty"
                style={{ padding: 25, color: "#c62828" }}
              >
                {detailError}
              </div>
            ) : selectedSale ? (
              <div className="panel">
                <div className="sale-info-grid">
                  <div className="sale-info-item">
                    <label>{t("گاہک کا نام", "Customer Name")}</label>
                    <strong>
                      {selectedSale.customer_name ||
                        selectedSale.customer?.name ||
                        selectedSale.customer?.full_name ||
                        modal?.customer?.name ||
                        "—"}
                    </strong>
                  </div>

                  <div className="sale-info-item">
                    <label>{t("بل نمبر", "Bill No.")}</label>
                    <strong className="latin" dir="ltr">
                      {getInvoice(selectedSale)}
                    </strong>
                  </div>

                  <div className="sale-info-item">
                    <label>{t("تاریخ", "Date")}</label>
                    <strong className="latin" dir="ltr">
                      {formatDate(
                        selectedSale.created_at ||
                          selectedSale.date ||
                          selectedSale.sale_date
                      )}
                    </strong>
                  </div>
                </div>

                <div style={{ marginTop: 18 }}>
                  <h3>{t("فروخت کی اشیاء", "Sold Items")}</h3>

                  <div className="table-wrap">
                    <table
                      className="compact-modal-table"
                      style={{
                        width: "100%",
                        minWidth: "520px",
                        textAlign: "center",
                      }}
                    >
                      <thead>
                        <tr>
                          <th>{t("پروڈکٹ", "Product")}</th>
                          <th>{t("تعداد", "Quantity")}</th>
                          <th>{t("قیمت", "Price")}</th>
                          <th>{t("کل", "Total")}</th>
                          <th>{t("وصول شدہ رقم", "Paid Amount")}</th>
                        </tr>
                      </thead>

                      <tbody>
                        {getSaleItems(selectedSale).length > 0 ? (
                          getSaleItems(selectedSale).map((item, index) => {
                            const quantity = Number(
                              item.quantity ?? item.qty ?? 0
                            );

                            const price = Number(
                              item.unit_price ??
                                item.price ??
                                item.sale_price ??
                                0
                            );

                            const itemPaidAmount =
                              item.paid_amount ??
                              item.amount_paid ??
                              (index === 0 ? getSalePaid(selectedSale) : null);

                            return (
                              <tr key={item.id || index}>
                                <td>
                                  {item.product_name ||
                                    item.product?.name ||
                                    item.name ||
                                    "—"}
                                </td>

                                <td>{quantity}</td>

                                <td className="money" dir="ltr">
                                  {money(price)}
                                </td>

                                <td className="money" dir="ltr">
                                  {money(
                                    item.total ??
                                      item.total_price ??
                                      quantity * price
                                  )}
                                </td>

                                <td className="money" dir="ltr">
                                  {itemPaidAmount !== null
                                    ? money(itemPaidAmount)
                                    : "—"}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="5">
                              {t(
                                "فروخت کی اشیاء دستیاب نہیں",
                                "No sale items found"
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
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
                    {formatDate(
                      selectedEntry.date || selectedEntry.created_at
                    )}
                  </div>
                </div>

                <div className="field">
                  <label>{t("تفصیل", "Description")}</label>

                  <div>
                    {selectedEntry.description || "—"}
                  </div>
                </div>

                <div className="field">
                  <label>{t("رقم", "Amount")}</label>

                  <div
                    className="money total-amount"
                    dir="ltr"
                    style={{
                      color: isPayment(selectedEntry)
                        ? "#0f6b45"
                        : "#c62828",
                    }}
                  >
                    {money(selectedEntry.amount)}
                  </div>
                </div>

                {(selectedEntry.payment_method ||
                  selectedEntry.method) && (
                  <div className="field">
                    <label>
                      {t("ادائیگی کا طریقہ", "Payment Method")}
                    </label>

                    <div>
                      {selectedEntry.payment_method ||
                        selectedEntry.method}
                    </div>
                  </div>
                )}

                {(selectedEntry.reference ||
                  selectedEntry.reference_number) && (
                  <div className="field">
                    <label>
                      {t("حوالہ نمبر", "Reference Number")}
                    </label>

                    <div className="latin" dir="ltr">
                      {selectedEntry.reference ||
                        selectedEntry.reference_number}
                    </div>
                  </div>
                )}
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

export default CustomersPage;
