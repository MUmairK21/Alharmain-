
import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ShoppingCart,
  Wallet,
  Banknote,
  TrendingUp,
  Eye,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import { getSales, getSaleDetails } from "../../services/SalesServices";
import { getDashboardSummary } from "../../services/DashboardServices";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK", {
    maximumFractionDigits: 2,
  })}`;

const getInvoice = (sale) =>
  sale?.bill_number ||
  sale?.invoice_number ||
  sale?.invoice_no ||
  sale?.bill_no ||
  sale?.bill?.bill_number ||
  (sale?.id ? `#${sale.id}` : "—");

const getCustomer = (sale) =>
  sale?.customer_name ||
  sale?.customer?.name ||
  sale?.customer?.full_name ||
  (typeof sale?.customer === "string" ? sale.customer : null) ||
  "Walk-in Customer";

const getSaleTotal = (sale) =>
  Number(
    sale?.total_amount ??
      sale?.total ??
      sale?.grand_total ??
      0
  );

const getSalePaid = (sale) =>
  Number(
    sale?.paid_amount ??
      sale?.paid ??
      sale?.amount_paid ??
      0
  );

const getSaleBalance = (sale) =>
  Number(
    sale?.balance_due ??
      sale?.remaining_balance ??
      sale?.balance ??
      Math.max(0, getSaleTotal(sale) - getSalePaid(sale))
  );

const getSaleDate = (sale) =>
  sale?.created_at ||
  sale?.date ||
  sale?.sale_date ||
  sale?.created ||
  null;

const getSaleItems = (sale) =>
  Array.isArray(sale?.items)
    ? sale.items
    : Array.isArray(sale?.sale_items)
      ? sale.sale_items
      : [];

const formatDate = (value, language) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString(
    language === "ur" ? "ur-PK" : "en-PK",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

const getSalesArray = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.sales)) return data.sales;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.results)) return data.data.results;
  return [];
};

const normalizeSaleResponse = (response) =>
  response?.sale ||
  response?.data?.sale ||
  response?.data ||
  response;

function Sales({
  shopId,
  accessToken,
  user,
  onNavigate,
  onLogout,
  language,
  setLanguage,
}) {
  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);
  const direction = isUr ? "rtl" : "ltr";

  const [sales, setSales] = useState([]);
  const [dashboardSummary, setDashboardSummary] = useState({
    todaySales: 0,
    monthlySales: 0,
    yearlySales: 0,
  });
  const [statsLoading, setStatsLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSale, setSelectedSale] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const salesPerPage = 10;

  const loadSales = async () => {
    if (!shopId) {
      setSales([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await getSales(shopId);
      const data = getSalesArray(response);

      const sortedSales = [...data].sort((a, b) => {
        const dateA = new Date(getSaleDate(a) || 0).getTime();
        const dateB = new Date(getSaleDate(b) || 0).getTime();

        if (dateB !== dateA) return dateB - dateA;

        return Number(b.id || 0) - Number(a.id || 0);
      });

      setSales(sortedSales);
    } catch (err) {
      setError(
        err.message ||
          t("فروخت کا ریکارڈ لوڈ نہیں ہو سکا۔", "Could not load sales.")
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSales();
  }, [shopId]);

  useEffect(() => {
    if (!accessToken) {
      setDashboardSummary({ todaySales: 0, monthlySales: 0, yearlySales: 0 });
      return;
    }

    let active = true;

    const loadDashboardSummary = async () => {
      try {
        setStatsLoading(true);
        const data = await getDashboardSummary(accessToken);

        if (active) {
          setDashboardSummary({
            todaySales: data.todaySales ?? 0,
            monthlySales: data.monthlySales ?? 0,
            yearlySales: data.yearlySales ?? 0,
          });
        }
      } catch (err) {
        console.error("Sales page statistics error:", err);
      } finally {
        if (active) setStatsLoading(false);
      }
    };

    loadDashboardSummary();

    return () => {
      active = false;
    };
  }, [accessToken]);

  const filteredSales = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return sales;

    return sales.filter((sale) => {
      const invoice = String(getInvoice(sale)).toLowerCase();
      const customer = String(getCustomer(sale)).toLowerCase();

      return invoice.includes(query) || customer.includes(query);
    });
  }, [sales, search]);

  const totalRevenue = sales.reduce(
    (sum, sale) => sum + getSaleTotal(sale),
    0
  );

  const totalReceived = sales.reduce(
    (sum, sale) => sum + getSalePaid(sale),
    0
  );

  const totalBalance = sales.reduce(
    (sum, sale) => sum + getSaleBalance(sale),
    0
  );

  const totalPages = Math.ceil(filteredSales.length / salesPerPage);
  const startIndex = (currentPage - 1) * salesPerPage;

  const paginatedSales = filteredSales.slice(
    startIndex,
    startIndex + salesPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  useEffect(() => {
    if (totalPages === 0) {
      setCurrentPage(1);
    } else if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [totalPages, currentPage]);

  const openSaleDetails = async (sale) => {
    try {
      setSelectedSale(sale);
      setDetailLoading(true);
      setDetailError("");

      const response = await getSaleDetails(sale.id, shopId);
      const details = normalizeSaleResponse(response);

      if (
        !details ||
        typeof details !== "object" ||
        Array.isArray(details)
      ) {
        throw new Error("Invalid sale details response.");
      }

      setSelectedSale(details);
    } catch (err) {
      setDetailError(
        err.message ||
          t(
            "فروخت کی تفصیلات لوڈ نہیں ہو سکیں۔",
            "Could not load sale details."
          )
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const closeSaleDetails = () => {
    setSelectedSale(null);
    setDetailLoading(false);
    setDetailError("");
  };

  const saleItems = getSaleItems(selectedSale);

  return (
    <div className="app-shell">
      <style>{`
        .sales-detail-table th,
        .sales-detail-table td {
          font-size: 11px !important;
          padding: 6px 4px !important;
          line-height: 1.3;
          text-align: center;
        }

        .sales-detail-table th {
          white-space: nowrap;
        }

        .sales-detail-table td {
          overflow-wrap: anywhere;
        }

        .sales-detail-table td.latin,
        .sales-detail-table td.money {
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

      <Topbar
        user={user}
        language={language}
        onLanguageChange={setLanguage}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="page" dir={direction}>
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {t("فروخت کا ریکارڈ", "Sales")}
            </h1>

            <p className="muted">
              {t(
                "اپنی تمام فروخت اور ادائیگیوں کا ریکارڈ دیکھیں",
                "View and manage your recorded sales"
              )}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadSales}
            disabled={loading}
          >
            <RefreshCw size={16} />
            {t("ریفریش", "Refresh")}
          </button>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-icon">
              <ShoppingCart size={20} />
            </div>
            <div>
              <div className="stat-label">
                {t("کل فروخت", "Total Sales")}
              </div>
              <div className="stat-value">
                {sales.length.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon">
              <TrendingUp size={20} />
            </div>
            <div>
              <div className="stat-label">
                {t("آج کی فروخت", "Today's Sales")}
              </div>
              <div className="stat-value money">
                {statsLoading ? "..." : money(dashboardSummary.todaySales)}
              </div>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon">
              <Banknote size={20} />
            </div>
            <div>
              <div className="stat-label">
                {t("اس ماہ کی فروخت", "This Month's Sales")}
              </div>
              <div className="stat-value money">
                {statsLoading ? "..." : money(dashboardSummary.monthlySales)}
              </div>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon">
              <Wallet size={20} />
            </div>
            <div>
              <div className="stat-label">
                {t("اس سال کی فروخت", "This Year's Sales")}
              </div>
              <div className="stat-value money">
                {statsLoading ? "..." : money(dashboardSummary.yearlySales)}
              </div>
            </div>
          </div>
        </div>

        <section className="panel">
          <div className="toolbar">
            <div className="field" style={{ flex: 1, maxWidth: 420 }}>
              <Search size={18} />

              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  "انوائس یا گاہک کا نام تلاش کریں",
                  "Search invoice or customer"
                )}
              />
            </div>

            <span className="muted">
              {filteredSales.length} {t("فروخت", "sales")}
            </span>
          </div>

          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}

          <div className="table-wrap">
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
                  <th>{t("انوائس نمبر", "Invoice")}</th>
                  <th>{t("گاہک", "Customer")}</th>
                  <th>{t("تاریخ", "Date")}</th>
                  <th>{t("کل رقم", "Total")}</th>
                  <th>{t("وصول شدہ", "Paid")}</th>
                  <th>{t("باقی", "Remaining")}</th>
                  <th>{t("کمائی", "Earn")}</th>
                  <th>{t("ایکشن", "Action")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="8">
                      {t("فروخت لوڈ ہو رہی ہے...", "Loading sales...")}
                    </td>
                  </tr>
                ) : paginatedSales.length === 0 ? (
                  <tr>
                    <td colSpan="8">
                      {t("کوئی فروخت موجود نہیں۔", "No sales found.")}
                    </td>
                  </tr>
                ) : (
                  paginatedSales.map((sale) => (
                    <tr key={sale.id}>
                      <td>
                        <strong>{getInvoice(sale)}</strong>
                      </td>

                      <td>{getCustomer(sale)}</td>

                      <td>
                        {formatDate(getSaleDate(sale), language)}
                      </td>

                      <td>{money(getSaleTotal(sale))}</td>

                      <td>{money(getSalePaid(sale))}</td>

                      <td>{money(getSaleBalance(sale))}</td>

                      <td>{money(sale.total_earnings ?? 0)}</td>

                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openSaleDetails(sale)}
                          title={t("تفصیلات دیکھیں", "View details")}
                        >
                          <Eye size={15} />
                          {t("دیکھیں", "View")}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {!loading && filteredSales.length > 0 && (
            <div className="pagination">
              <span className="muted">
                {t("دکھایا جا رہا ہے", "Showing")}{" "}
                {startIndex + 1}–
                {Math.min(
                  startIndex + salesPerPage,
                  filteredSales.length
                )}{" "}
                {t("از", "of")} {filteredSales.length}
              </span>

              <div className="pagination-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                >
                  <ChevronLeft size={16} />
                  {t("پچھلا", "Previous")}
                </button>

                <span className="chip">
                  {currentPage} / {Math.max(totalPages, 1)}
                </span>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.min(totalPages, page + 1)
                    )
                  }
                >
                  {t("اگلا", "Next")}
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />

      {selectedSale && (
        <div
          className="overlay"
          style={{ zIndex: 1000 }}
          onClick={closeSaleDetails}
        >
          <div
            className="modal"
            dir={direction}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {t("فروخت کی تفصیلات", "Sale Details")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={closeSaleDetails}
                aria-label={t("بند کریں", "Close")}
              >
                <X size={20} />
              </button>
            </div>

            {detailLoading ? (
              <div className="empty" style={{ padding: 30 }}>
                {t(
                  "تفصیلات لوڈ ہو رہی ہیں...",
                  "Loading details..."
                )}
              </div>
            ) : detailError ? (
              <div
                className="empty"
                style={{ padding: 25, color: "#c62828" }}
              >
                {detailError}
              </div>
            ) : (
              <div className="panel">
                <div className="sale-info-grid">
                  <div className="sale-info-item">
                    <label>
                      {t("گاہک کا نام", "Customer Name")}
                    </label>

                    <strong>{getCustomer(selectedSale)}</strong>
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
                      {formatDate(getSaleDate(selectedSale), language)}
                    </strong>
                  </div>
                </div>

                <div style={{ marginTop: 18 }}>
                  <h3>
                    {t("فروخت کی اشیاء", "Sold Items")}
                  </h3>

                  <div className="table-wrap">
                    <table
                      className="sales-detail-table"
                      dir={direction}
                      style={{
                        width: "100%",
                        minWidth: "600px",
                        textAlign: "center",
                        tableLayout: "auto",
                      }}
                    >
                      <thead>
                        <tr>
                          <th>{t("پروڈکٹ", "Product")}</th>
                          <th>{t("تعداد", "Quantity")}</th>
                          <th>{t("قیمت", "Price")}</th>
                          <th>{t("کمائی", "Earn")}</th>
                          <th>{t("کل", "Total")}</th>
                          <th>{t("وصول شدہ رقم", "Paid Amount")}</th>
                        </tr>
                      </thead>

                      <tbody>
                        {saleItems.length > 0 ? (
                          saleItems.map((item, index) => {
                            const quantity = Number(
                              item.quantity ?? item.qty ?? 0
                            );

                            const price = Number(
                              item.unit_price ??
                                item.price ??
                                item.sale_price ??
                                0
                            );

                            const earning = Number(item.earning ?? 0);

                            const itemPaidAmount =
                              item.paid_amount ??
                              item.amount_paid ??
                              (index === 0
                                ? getSalePaid(selectedSale)
                                : null);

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
                                  {money(earning)}
                                </td>

                                <td className="money" dir="ltr">
                                  {money(
                                    item.total ??
                                      item.total_price ??
                                      item.line_total ??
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
                            <td colSpan="6">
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
            )}

            <div className="toolbar" style={{ marginTop: 16 }}>
              <button
                className="btn btn-secondary"
                onClick={closeSaleDetails}
                type="button"
              >
                {t("بند کریں", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Sales;
