import { useMemo, useState } from "react";
import {
  Search,
  Wallet,
  X,
  HandCoins,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import { collectCustomerPayment } from "../../services/CustomerServices";

const PAGE_SIZE = 10;

const money = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString("en-PK")}`;

function CollectUdhaarPage({
  user = "Ali",
  customers = [],
  setCustomers,
  shopId,
  onNavigate,
  language,
  setLanguage,
}) {
  const [search, setSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [customerPage, setCustomerPage] = useState(1);

  const isUr = language === "ur";
  const direction = isUr ? "rtl" : "ltr";

  const text = (ur, en) => (isUr ? ur : en);

  const filteredCustomers = useMemo(() => {
    const query = search.toLowerCase().trim();

    return customers.filter(
      (customer) =>
        Number(customer.balance) > 0 &&
        `${customer.name} ${customer.phone || ""}`
          .toLowerCase()
          .includes(query),
    );
  }, [customers, search]);

  const totalCustomerPages = Math.ceil(
    filteredCustomers.length / PAGE_SIZE
  );

  const paginatedCustomers = filteredCustomers.slice(
    (customerPage - 1) * PAGE_SIZE,
    customerPage * PAGE_SIZE
  );

  const totalUdhaar = customers.reduce(
    (total, customer) =>
      total + Math.max(0, Number(customer.balance || 0)),
    0,
  );

  const enteredAmount = Number(amount || 0);

  const remainingBalance = Math.max(
    0,
    Number(selectedCustomer?.balance || 0) - enteredAmount,
  );

  const closeModal = () => {
    if (saving) return;

    setSelectedCustomer(null);
    setAmount("");
    setError("");
  };

  const openModal = (customer) => {
    setSelectedCustomer(customer);
    setAmount("");
    setError("");
  };

  const savePayment = async (e) => {
    e.preventDefault();

    if (!selectedCustomer) return;

    if (!shopId) {
      setError(
        text("دکان کی معلومات دستیاب نہیں", "Shop information is missing."),
      );
      return;
    }

    if (!setCustomers) {
      setError(
        text("ڈیٹا دستیاب نہیں ہے", "Customer data is not connected."),
      );
      return;
    }

    if (!Number.isFinite(enteredAmount) || enteredAmount <= 0) {
      setError(text("درست رقم درج کریں", "Enter a valid amount."));
      return;
    }

    if (enteredAmount > Number(selectedCustomer.balance || 0)) {
      setError(
        text(
          "وصولی کی رقم بقایا ادھار سے زیادہ نہیں ہو سکتی",
          "Payment cannot exceed the outstanding balance.",
        ),
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      const data = await collectCustomerPayment(
        shopId,
        selectedCustomer.id,
        enteredAmount,
      );

      setCustomers((currentCustomers) =>
        currentCustomers.map((customer) => {
          if (customer.id !== selectedCustomer.id) {
            return customer;
          }

          if (data.customer) {
            return data.customer;
          }

          return {
            ...customer,
            balance: Math.max(
              0,
              Number(customer.balance || 0) - enteredAmount,
            ),
          };
        }),
      );

      setSelectedCustomer(null);
      setAmount("");
      setError("");
    } catch (err) {
      setError(
        err.message ||
          text("رقم محفوظ نہیں ہو سکی", "Unable to save payment."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div dir={direction} lang={language}>
      <Topbar
        user={user}
        language={language}
        onLanguageChange={setLanguage}
        onNavigate={onNavigate}
      />

      <main className="page">
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {text("ادھار وصولی", "Collect Udhaar")}
            </h1>

            <p className="muted">
              {text(
                "گاہکوں کا بقایا ادھار دیکھیں اور رقم وصول کریں",
                "View outstanding customer balances and receive payments",
              )}
            </p>
          </div>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-icon">
              <HandCoins size={25} />
            </div>

            <div>
              <div className="stat-label">
                {text("بقایا ادھار والے گاہک", "Customers with Udhaar")}
              </div>

              <div className="stat-value">
                {customers.filter(
                  (customer) => Number(customer.balance || 0) > 0,
                ).length}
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
                {text("کل بقایا ادھار", "Total Outstanding Udhaar")}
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
              dir={direction}
              style={{
                paddingInlineStart: 42,
                textAlign: "start",
              }}
              placeholder={text(
                "نام یا فون نمبر سے تلاش کریں",
                "Search by name or phone number",
              )}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCustomerPage(1);
              }}
            />
          </div>

          <span className="muted">
            {filteredCustomers.length} {text("گاہک", "customers")}
          </span>
        </div>

        <div className="panel table-wrap">
          <table
            dir={direction}
            style={{
              width: "100%",
              direction,
              textAlign: "center",
            }}
          >
            <thead>
              <tr>
                <th>{text("نام", "Name")}</th>
                <th>{text("فون", "Phone")}</th>
                <th>{text("ادھار", "Udhaar")}</th>
                <th>{text("حد", "Credit Limit")}</th>
                <th>{text("عمل", "Action")}</th>
              </tr>
            </thead>

            <tbody>
              {paginatedCustomers.length > 0 ? (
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
                        style={{ color: "#c62828" }}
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
                        className="btn btn-primary btn-sm"
                        onClick={() => openModal(customer)}
                        type="button"
                      >
                        <Wallet size={16} />
                        {text("ادھار وصول کریں", "Receive Loan")}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5">
                    <div className="empty">
                      <HandCoins size={38} style={{ marginBottom: 8 }} />

                      <div>
                        {text(
                          "کوئی بقایا ادھار والا گاہک موجود نہیں",
                          "No customers with outstanding balances found",
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {filteredCustomers.length > 0 && (
            <div className="pagination">
              <span className="muted">
                {text("دکھایا جا رہا ہے", "Showing")}{" "}
                {(customerPage - 1) * PAGE_SIZE + 1}–
                {Math.min(
                  customerPage * PAGE_SIZE,
                  filteredCustomers.length
                )}{" "}
                {text("از", "of")} {filteredCustomers.length}
              </span>

              <div className="pagination-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={customerPage <= 1}
                  onClick={() =>
                    setCustomerPage((page) => Math.max(1, page - 1))
                  }
                >
                  <ChevronLeft size={16} />
                  {text("پچھلا", "Previous")}
                </button>

                <span className="chip">
                  {customerPage} / {Math.max(totalCustomerPages, 1)}
                </span>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={customerPage >= totalCustomerPages}
                  onClick={() =>
                    setCustomerPage((page) =>
                      Math.min(totalCustomerPages, page + 1)
                    )
                  }
                >
                  {text("اگلا", "Next")}
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {selectedCustomer && (
        <div className="overlay" onClick={closeModal}>
          <div
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {text("ادھار وصول کریں", "Receive Loan")}
              </h2>

              <button
                className="btn btn-secondary btn-sm"
                onClick={closeModal}
                type="button"
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={savePayment}>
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
                    <HandCoins size={27} />
                  </div>

                  <div>
                    <h3 style={{ margin: 0 }}>
                      {selectedCustomer.name}
                    </h3>

                    <span className="muted">
                      {selectedCustomer.phone || text("گاہک", "Customer")}
                    </span>
                  </div>
                </div>

                <div className="field">
                  <label>
                    {text("موجودہ بقایا ادھار", "Outstanding Balance")}
                  </label>

                  <div
                    className="money total-amount"
                    style={{ color: "#c62828" }}
                    dir="ltr"
                  >
                    {money(selectedCustomer.balance)}
                  </div>
                </div>

                <div className="field">
                  <label>
                    {text("وصول شدہ رقم درج کریں", "Enter Amount Received")}
                  </label>

                  <input
                    className="input money"
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    style={{ fontSize: 25, textAlign: "center" }}
                    placeholder="0"
                    value={amount}
                    autoFocus
                    onChange={(e) => {
                      if (/^\d*\.?\d*$/.test(e.target.value)) {
                        setAmount(e.target.value);
                        setError("");
                      }
                    }}
                  />
                </div>

                <div className="toolbar">
                  {[100, 500, 1000, 5000].map((value) => (
                    <button
                      type="button"
                      className="chip"
                      key={value}
                      disabled={saving}
                      onClick={() => {
                        setAmount(String(value));
                        setError("");
                      }}
                    >
                      {value.toLocaleString("en-PK")}
                    </button>
                  ))}

                  <button
                    type="button"
                    className="chip"
                    disabled={saving}
                    onClick={() => {
                      setAmount(String(selectedCustomer.balance));
                      setError("");
                    }}
                  >
                    {text("مکمل رقم", "Full Balance")}
                  </button>
                </div>

                <div
                  className="total-row"
                  style={{
                    marginTop: 18,
                    borderTop: "1px solid #e5dfd0",
                  }}
                >
                  <b>
                    {text("وصولی کے بعد بقایا", "Balance After Payment")}
                  </b>

                  <strong
                    className="money"
                    style={{
                      fontSize: 23,
                      color: remainingBalance > 0 ? "#c62828" : "#0f6b45",
                    }}
                  >
                    {money(remainingBalance)}
                  </strong>
                </div>

                {error && (
                  <p style={{ color: "#c62828", marginTop: 10 }}>
                    {error}
                  </p>
                )}
              </div>

              <div className="toolbar">
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  {text("منسوخ کریں", "Cancel")}
                </button>

                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving}
                >
                  <Check size={19} />

                  {saving
                    ? text("محفوظ ہو رہا ہے...", "Saving...")
                    : text("رقم وصول کریں", "Receive Payment")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer language={language} />
    </div>
  );
}

export default CollectUdhaarPage;