
import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Undo2,
  X,
  Check,
  Plus,
  Minus,
  Receipt,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import { getReturns, createReturn } from "../../services/SalesServices";

const PAGE_SIZE = 10;

const money = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString("en-PK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const roundMoney = (amount) =>
  Math.round((Number(amount || 0) + Number.EPSILON) * 100) / 100;

function ReturnsPage({
  user = "Ali",
  shopId,
  onNavigate,
  language,
  setLanguage,
}) {
  const isUr = language === "ur";
  const direction = isUr ? "rtl" : "ltr";

  const text = (ur, en) => (isUr ? ur : en);

  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("All");
  const [selectedSale, setSelectedSale] = useState(null);
  const [selectedItems, setSelectedItems] = useState({});
  const [refundType, setRefundType] = useState("Cash");
  const [restockTo, setRestockTo] = useState("shop");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const loadReturns = async () => {
    if (!shopId) {
      setSales([]);
      setLoading(false);
      setError(
        text(
          "دکان کی معلومات دستیاب نہیں ہیں",
          "Shop information is missing."
        )
      );
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await getReturns(shopId);

      const returnsData = Array.isArray(response)
        ? response
        : response.results || [];

      setSales(returnsData);
    } catch (err) {
      setError(
        err.message ||
          text("بل لوڈ نہیں ہو سکے", "Failed to load sales.")
      );
      setSales([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReturns();
  }, [shopId]);

  const today = new Date().toISOString().slice(0, 10);

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayDate = yesterday.toISOString().slice(0, 10);

  const filteredSales = useMemo(() => {
    return sales.filter((sale) => {
      const billNumber = String(sale.billNumber || sale.id);
      const customer = (sale.customer || "").toLowerCase();
      const saleDate = String(sale.date || "").slice(0, 10);

      const matchesSearch =
        billNumber.includes(search) ||
        String(sale.id).includes(search) ||
        customer.includes(search.toLowerCase());

      const matchesDate =
        dateFilter === "All" ||
        (dateFilter === "Today" && saleDate === today) ||
        (dateFilter === "Yesterday" && saleDate === yesterdayDate);

      return matchesSearch && matchesDate;
    });
  }, [sales, search, dateFilter, today, yesterdayDate]);

  const totalPages = Math.ceil(filteredSales.length / PAGE_SIZE);

  const paginatedSales = filteredSales.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const startItem =
    filteredSales.length === 0
      ? 0
      : (currentPage - 1) * PAGE_SIZE + 1;

  const endItem = Math.min(
    currentPage * PAGE_SIZE,
    filteredSales.length
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search, dateFilter]);

  const openReturn = (sale) => {
    setSelectedSale(sale);
    setSelectedItems({});
    setRefundType("Cash");
    setRestockTo("shop");
    setError("");
  };

  const closeReturn = () => {
    if (submitting) return;

    setSelectedSale(null);
    setSelectedItems({});
    setError("");
  };

  const getRemainingQty = (item) => {
    return Math.max(
      0,
      Number(item.qty || 0) - Number(item.returnedQty || 0)
    );
  };

  const changeQuantity = (item, delta) => {
    const remaining = getRemainingQty(item);

    setSelectedItems((current) => {
      const currentQty = current[item.id] || 0;
      const nextQty = Math.max(
        0,
        Math.min(remaining, currentQty + delta)
      );

      return {
        ...current,
        [item.id]: nextQty,
      };
    });
  };

  const returnTotal = selectedSale
    ? roundMoney(
        selectedSale.items.reduce((total, item) => {
          const qty = selectedItems[item.id] || 0;
          return total + qty * Number(item.price || 0);
        }, 0)
      )
    : 0;

  const remainingSaleValue = selectedSale
    ? Math.max(
        0,
        Number(selectedSale.total || 0) -
          Number(selectedSale.returned || 0)
      )
    : 0;

  const remainingPaid = selectedSale
    ? Math.max(
        0,
        Number(selectedSale.paid || 0) -
          Number(selectedSale.returnedPaid || 0)
      )
    : 0;

  const paidPercentage =
    remainingSaleValue > 0
      ? Math.min(remainingPaid / remainingSaleValue, 1)
      : 0;

  const returnPaid = Math.min(
    roundMoney(returnTotal * paidPercentage),
    remainingPaid
  );

  const returnUnpaid = roundMoney(
    returnTotal - returnPaid
  );

  const confirmReturn = async () => {
    if (!selectedSale || submitting) return;

    const itemsToReturn = selectedSale.items.filter(
      (item) => Number(selectedItems[item.id] || 0) > 0
    );

    if (!itemsToReturn.length) {
      setError(
        text(
          "واپسی کے لیے آئٹم منتخب کریں",
          "Select at least one item to return."
        )
      );
      return;
    }

    if (!shopId) {
      setError(
        text(
          "دکان کی معلومات دستیاب نہیں ہیں",
          "Shop information is missing."
        )
      );
      return;
    }

    const refundTypeMap = {
      Cash: "cash",
      Udhaar: "udhaar_adjust",
      Exchange: "exchange",
    };

    const returnData = {
      shop_id: shopId,
      sale_id: selectedSale.id,
      refund_type: refundTypeMap[refundType],
      restock_to: restockTo,
      items: itemsToReturn.map((item) => ({
        sale_item_id: item.id,
        qty: selectedItems[item.id],
      })),
    };

    try {
      setSubmitting(true);
      setError("");

      await createReturn(returnData);

      await loadReturns();

      setSelectedSale(null);
      setSelectedItems({});
      setRefundType("Cash");
      setRestockTo("shop");
    } catch (err) {
      setError(
        err.message ||
          text(
            "واپسی درج نہیں ہو سکی",
            "Failed to process return."
          )
      );
    } finally {
      setSubmitting(false);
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
              {text("بل واپسی", "Sales Returns")}
            </h1>

            <p className="muted">
              {text(
                "پرانے بل منتخب کریں اور واپس شدہ اشیاء درج کریں",
                "Select an old bill and process returned items"
              )}
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="toolbar">
            <div
              style={{
                flex: 1,
                minWidth: 220,
                position: "relative",
              }}
            >
              <Search
                size={20}
                style={{
                  position: "absolute",
                  insetInlineStart: 14,
                  top: 17,
                  color: "#888",
                }}
              />

              <input
                className="input"
                dir={direction}
                style={{
                  paddingInlineStart: 44,
                  paddingInlineEnd: 14,
                  textAlign: "start",
                }}
                placeholder={text(
                  "بل نمبر یا گاہک تلاش کریں",
                  "Search bill number or customer"
                )}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {["All", "Today", "Yesterday"].map((filter) => (
              <button
                key={filter}
                className={`chip ${dateFilter === filter ? "active" : ""}`}
                onClick={() => setDateFilter(filter)}
              >
                {filter === "All"
                  ? text("تمام", "All")
                  : filter === "Today"
                    ? text("آج", "Today")
                    : text("کل", "Yesterday")}
              </button>
            ))}
          </div>

          <p className="muted">
            {text(
              "بل منتخب کریں اور واپسی درج کریں",
              "Select a bill to process a return"
            )}
          </p>

          <div className="table-wrap">
            <table
              dir={isUr ? "rtl" : "ltr"}
              style={{
                width: "100%",
                borderCollapse: "collapse",
                tableLayout: "fixed",
                direction: isUr ? "rtl" : "ltr",
                textAlign: "center",
                minWidth: 950,
              }}
            >
              <colgroup>
                <col style={{ width: "10%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "16%" }} />
                <col style={{ width: "16%" }} />
              </colgroup>

              <thead>
                <tr>
                  <th>{text("بل نمبر", "Bill #")}</th>
                  <th>{text("تاریخ", "Date")}</th>
                  <th>{text("گاہک", "Customer")}</th>
                  <th>{text("کل رقم", "Total")}</th>
                  <th>{text("واپس شدہ", "Returned")}</th>
                  <th>{text("ادا شدہ / ریفنڈ", "Repaid / Refunded")}</th>
                  <th>{text("عمل", "Action")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7">
                      <div className="empty">
                        {text("بل لوڈ ہو رہے ہیں...", "Loading sales...")}
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {paginatedSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="latin" dir="ltr">
                          #{sale.billNumber || sale.id}
                        </td>

                        <td className="latin" dir="ltr">
                          {String(sale.date || "").slice(0, 10)}
                        </td>

                        <td dir={direction}>
                          {sale.customer || "Walk-in"}
                        </td>

                        <td className="money" dir="ltr">
                          {money(sale.total)}
                        </td>

                        <td className="money" dir="ltr">
                          {money(sale.returned || 0)}
                        </td>

                        <td className="money" dir="ltr">
                          {money(sale.returnedPaid || 0)}
                        </td>

                        <td>
                          <button
                            className="btn btn-danger btn-sm"
                            disabled={sale.items.every(
                              (item) => getRemainingQty(item) === 0
                            )}
                            onClick={() => openReturn(sale)}
                          >
                            <Undo2 size={17} />
                            {text("واپسی", "Return")}
                          </button>
                        </td>
                      </tr>
                    ))}

                    {filteredSales.length === 0 && (
                      <tr>
                        <td colSpan="7">
                          <div className="empty">
                            <Receipt size={34} />
                            <p>
                              {text("کوئی بل نہیں ملا", "No bills found")}
                            </p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {filteredSales.length > 0 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
                marginTop: 18,
              }}
            >
              <span className="muted">
                {text(
                  `${startItem} سے ${endItem} تک، کل ${filteredSales.length} بل`,
                  `Showing ${startItem}-${endItem} of ${filteredSales.length} bills`
                )}
              </span>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((page) => page - 1)}
                >
                  <ChevronLeft size={16} />
                  {text("پچھلا", "Previous")}
                </button>

                <span className="latin">
                  {currentPage} / {totalPages}
                </span>

                <button
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((page) => page + 1)}
                >
                  {text("اگلا", "Next")}
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}

          {error && !selectedSale && (
            <p style={{ color: "#c62828", marginTop: 12 }}>
              {error}
            </p>
          )}
        </div>

        {selectedSale && (
          <div
            className="overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeReturn();
            }}
          >
            <div className="modal" dir={direction}>
              <div className="modal-head">
                <div>
                  <h2 className="modal-title">
                    {text("بل واپسی", "Process Return")}
                  </h2>

                  <p className="muted">
                    {text("بل نمبر", "Bill number")} #
                    {selectedSale.billNumber || selectedSale.id}
                    {" · "}
                    {selectedSale.customer || "Walk-in"}
                  </p>
                </div>

                <button
                  className="btn btn-secondary btn-sm"
                  onClick={closeReturn}
                  disabled={submitting}
                >
                  <X size={20} />
                </button>
              </div>

              <h3>
                {text("واپس کرنے والی اشیاء", "Items to Return")}
              </h3>

              <div className="panel">
                {selectedSale.items.map((item) => {
                  const remaining = getRemainingQty(item);
                  const quantity = selectedItems[item.id] || 0;

                  return (
                    <div className="cart-line" key={item.id}>
                      <div>
                        <b>{item.name}</b>

                        <div className="muted">
                          <span dir="ltr">
                            {money(item.price)} × {remaining}
                          </span>{" "}
                          {text("باقی", "remaining")}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          direction: "ltr",
                        }}
                      >
                        <div className="stepper">
                          <button
                            className="btn btn-secondary btn-sm"
                            disabled={quantity <= 0 || submitting}
                            onClick={() => changeQuantity(item, -1)}
                          >
                            <Minus size={16} />
                          </button>

                          <b className="latin">{quantity}</b>

                          <button
                            className="btn btn-secondary btn-sm"
                            disabled={quantity >= remaining || submitting}
                            onClick={() => changeQuantity(item, 1)}
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="field" style={{ marginTop: 18 }}>
                <label>
                  {text("رقم واپس کرنے کا طریقہ", "Refund Method")}
                </label>

                <div className="toolbar">
                  {[
                    ["Cash", text("نقد رقم", "Cash")],
                    ["Udhaar", text("ادھار میں کمی", "Reduce Udhaar")],
                    ["Exchange", text("تبدیلی", "Exchange")],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      className={`chip ${refundType === value ? "active" : ""}`}
                      onClick={() => setRefundType(value)}
                      disabled={submitting}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <label>
                  {text(
                    "واپس شدہ مال کہاں رکھیں؟",
                    "Restock Returned Items"
                  )}
                </label>

                <div className="toolbar">
                  <button
                    className={`chip ${restockTo === "shop" ? "active" : ""}`}
                    onClick={() => setRestockTo("shop")}
                    disabled={submitting}
                  >
                    {text("دکان کے اسٹاک میں", "Back to Shop")}
                  </button>

                  <button
                    className={`chip ${restockTo === "damaged" ? "active" : ""}`}
                    onClick={() => setRestockTo("damaged")}
                    disabled={submitting}
                  >
                    {text("خراب مال", "Mark as Damaged")}
                  </button>
                </div>
              </div>

              <div className="panel" style={{ marginTop: 18 }}>
                <div className="total-row">
                  <b>{text("واپسی کی کل رقم", "Return Total")}</b>

                  <div className="total-amount money" dir="ltr">
                    {money(returnTotal)}
                  </div>
                </div>

                <div className="total-row">
                  <b>
                    {text(
                      "ادا شدہ رقم (ریفنڈ)",
                      "Paid Amount (Refund)"
                    )}
                  </b>

                  <div className="money" dir="ltr">
                    {money(returnPaid)}
                  </div>
                </div>

                <div className="total-row">
                  <b>
                    {text(
                      "غیر ادا شدہ رقم (ادھار میں کمی)",
                      "Unpaid Amount (Udhaar Reduction)"
                    )}
                  </b>

                  <div className="money" dir="ltr">
                    {money(returnUnpaid)}
                  </div>
                </div>
              </div>

              <p className="muted" style={{ marginTop: 10 }}>
                {text(
                  "ادا شدہ حصہ ریفنڈ ہوگا اور غیر ادا شدہ حصہ گاہک کے ادھار سے کم ہوگا۔",
                  "The paid portion is refunded, and the unpaid portion reduces the customer's Udhaar."
                )}
              </p>

              {error && (
                <p style={{ color: "#c62828", marginTop: 12 }}>
                  {error}
                </p>
              )}

              <div className="toolbar" style={{ marginTop: 20 }}>
                <button
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  onClick={closeReturn}
                  disabled={submitting}
                >
                  {text("منسوخ کریں", "Cancel")}
                </button>

                <button
                  className="btn btn-danger"
                  style={{ flex: 1 }}
                  onClick={confirmReturn}
                  disabled={submitting || returnTotal <= 0}
                >
                  <Check size={19} />
                  {submitting
                    ? text("محفوظ ہو رہا ہے...", "Processing...")
                    : text("واپسی کی تصدیق", "Confirm Return")}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer language={language} />
    </div>
  );
}

export default ReturnsPage;
