
import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  AlertTriangle,
  Package,
  CheckCircle,
  Search,
  Trash2,
  X,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import {
  getExpiringStock,
  markStockDamaged,
} from "../../services/StockServices";

function getDateValue(date) {
  if (!date) return null;

  const value = new Date(`${date}T00:00:00`);
  return Number.isNaN(value.getTime()) ? null : value;
}

function formatDate(date) {
  const value = getDateValue(date);

  if (!value) return "-";

  return value.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getDaysRemaining(date) {
  const expiry = getDateValue(date);
  if (!expiry) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
}

// Convert Django serializer fields into the format used by this page.
function normalizeBatch(batch) {
  const product = batch.product || {};

  return {
    ...batch,
    id: batch.id,
    productId:
      batch.product_id ??
      product.id ??
      batch.productId,
    productName:
      batch.product_name ||
      batch.productName ||
      product.name_en ||
      product.name ||
      "",
    productUr:
      batch.product_ur ||
      batch.productUr ||
      product.name_ur ||
      product.ur ||
      "",
    batchNo:
      batch.batch_no ||
      batch.batch_number ||
      batch.batchNo ||
      batch.batchNumber ||
      "",
    expiryDate:
      batch.expiry_date ||
      batch.expiryDate ||
      null,
    qty:
      batch.qty_remaining ??
      batch.quantity_remaining ??
      batch.qty ??
      batch.quantity ??
      batch.shop ??
      0,
    location: batch.location || "warehouse",
    source: "api",
  };
}

export default function Expiry({
  shopId,
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language = "ur",
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const direction = isUr ? "rtl" : "ltr";
  const t = (ur, en) => (isUr ? ur : en);

  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [expiryItems, setExpiryItems] = useState([]);
  const [confirmBatch, setConfirmBatch] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(true);
  const [isDamaging, setIsDamaging] = useState(false);

  // Get shop ID from props or saved login session.
  const resolvedShopId = shopId ?? (() => {
    try {
      const session = JSON.parse(
        localStorage.getItem("khushbo-mahal-session")
      );

      const shop = session?.shop;

      if (shop && typeof shop === "object") {
        return shop.id ?? shop.shop_id ?? shop.pk ?? null;
      }

      return shop ?? null;
    } catch {
      return null;
    }
  })();

  // Load all expiry batches from Django.
  const loadExpiryItems = async () => {
    if (!resolvedShopId) {
      throw new Error(
        t(
          "دکان کی معلومات دستیاب نہیں ہیں۔",
          "Shop information is not available."
        )
      );
    }

    const data = await getExpiringStock(
      resolvedShopId,
      "all",
      ""
    );

    const batches = Array.isArray(data)
      ? data
      : data.batches || data.results || [];

    return batches
      .map(normalizeBatch)
      .filter((batch) => {
        const quantity = Number(batch.qty || 0);
        return quantity > 0 && batch.expiryDate;
      });
  };

  // Fetch expiry data when the page loads.
  useEffect(() => {
    let isMounted = true;

    const fetchExpiryItems = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await loadExpiryItems();

        if (isMounted) {
          setExpiryItems(data);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.message ||
              t(
                "ایکسپائری کی معلومات حاصل نہیں ہو سکیں۔",
                "Unable to load expiry information."
              )
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchExpiryItems();

    return () => {
      isMounted = false;
    };
  }, [resolvedShopId]);

  const filteredItems = useMemo(() => {
    return expiryItems.filter((batch) => {
      const days = getDaysRemaining(batch.expiryDate);

      const matchesSearch =
        `${batch.productName || ""} ${batch.productUr || ""} ${batch.batchNo || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesFilter =
        filter === "All" ||
        (filter === "Expired" && days < 0) ||
        (filter === "30 days" && days >= 0 && days <= 30) ||
        (filter === "60 days" && days >= 0 && days <= 60);

      return matchesSearch && matchesFilter;
    });
  }, [expiryItems, filter, search]);

  const expiredCount = expiryItems.filter(
    (batch) => getDaysRemaining(batch.expiryDate) < 0
  ).length;

  const soonCount = expiryItems.filter((batch) => {
    const days = getDaysRemaining(batch.expiryDate);
    return days >= 0 && days <= 60;
  }).length;

  const totalQuantity = expiryItems.reduce(
    (sum, batch) => sum + Number(batch.qty || 0),
    0
  );

  // Mark the selected batch as damaged through Django.
  const markDamaged = async () => {
    if (!confirmBatch || isDamaging) return;

    if (!resolvedShopId) {
      setError(
        t(
          "دکان کی معلومات دستیاب نہیں ہیں۔",
          "Shop information is not available."
        )
      );
      setConfirmBatch(null);
      return;
    }

    try {
      setIsDamaging(true);
      setError("");
      setSuccess("");

      await markStockDamaged(
        resolvedShopId,
        confirmBatch.id
      );

      // Immediately remove the damaged quantity from the local list.
      setExpiryItems((current) =>
        current.filter((batch) => batch.id !== confirmBatch.id)
      );

      setConfirmBatch(null);

      setSuccess(
        t(
          "خراب مال کے طور پر نشان زد ہو گیا۔",
          "Batch marked as damaged."
        )
      );

      // Refresh the latest batch data from Django.
      try {
        const updatedItems = await loadExpiryItems();
        setExpiryItems(updatedItems);
      } catch {
        // Keep the locally updated list if refreshing fails.
      }
    } catch (err) {
      setError(
        err.message ||
          t(
            "بیچ کو خراب نشان زد نہیں کیا جا سکا۔",
            "Unable to mark this batch as damaged."
          )
      );
    } finally {
      setIsDamaging(false);
    }
  };

  const getStatus = (date) => {
    const days = getDaysRemaining(date);

    if (days === null) {
      return {
        label: t("تاریخ دستیاب نہیں", "Invalid Date"),
        className: "badge-info",
        daysLabel: "-",
      };
    }

    if (days < 0) {
      return {
        label: t("ایکسپائر ہو چکا", "Expired"),
        className: "badge-danger",
        daysLabel: t(
          `${Math.abs(days)} دن پہلے`,
          `${Math.abs(days)} days ago`
        ),
      };
    }

    if (days <= 60) {
      return {
        label: t("جلد ختم ہوگا", "Expiring Soon"),
        className: "badge-low",
        daysLabel: t(`${days} دن باقی`, `${days} days left`),
      };
    }

    return {
      label: t("درست", "Good"),
      className: "badge-ok",
      daysLabel: t(`${days} دن باقی`, `${days} days left`),
    };
  };

  return (
    <div className="app-shell" dir={direction} lang={language}>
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
              {t("ایکسپائری کی تفصیل", "Expiry Management")}
            </h1>

            <div className="muted">
              {t(
                "ایکسپائر اور جلد ختم ہونے والی مصنوعات دیکھیں۔",
                "Monitor expired and soon-to-expire product batches."
              )}
            </div>
          </div>
        </div>

        <div className="stats">

          <div className="stat">
            <div className="stat-icon">
              <AlertTriangle size={24} color="var(--color-danger-600)" />
            </div>
            <div>
              <div className="stat-label">
                {t("ایکسپائر شدہ", "Expired")}
              </div>
              <div className="stat-value latin">
                {loading ? "..." : expiredCount}
              </div>
            </div>
          </div>

          <div className="stat">
            <div className="stat-icon">
              <CalendarClock size={24} color="var(--color-warn-600)" />
            </div>
            <div>
              <div className="stat-label">
                {t("60 دن کے اندر", "Within 60 Days")}
              </div>
              <div className="stat-value latin">
                {loading ? "..." : soonCount}
              </div>
            </div>
          </div>

        </div>

        <div className="panel">
          <div className="toolbar">
            <div style={{ flex: "1 1 220px", position: "relative" }}>
              <Search
                size={19}
                style={{
                  position: "absolute",
                  top: "50%",
                  insetInlineStart: 14,
                  transform: "translateY(-50%)",
                  color: "#6b7280",
                }}
              />

              <input
                className="input"
                dir={direction}
                style={{
                  paddingInlineStart: 42,
                  textAlign: "start",
                }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  "پروڈکٹ یا بیچ تلاش کریں...",
                  "Search product or batch..."
                )}
              />
            </div>

            {["Expired", "30 days", "60 days", "All"].map((item) => (
              <button
                type="button"
                key={item}
                className={`chip ${filter === item ? "active" : ""}`}
                onClick={() => setFilter(item)}
              >
                {item === "Expired"
                  ? t("ایکسپائر", "Expired")
                  : item === "30 days"
                    ? t("30 دن", "30 Days")
                    : item === "60 days"
                      ? t("60 دن", "60 Days")
                      : t("تمام", "All")}
              </button>
            ))}
          </div>

          {success && (
            <div className="badge badge-ok" style={{ marginBottom: 14 }}>
              <CheckCircle size={17} />
              {success}
            </div>
          )}

          {error && (
            <div className="badge badge-danger" style={{ marginBottom: 14 }}>
              {error}
            </div>
          )}

          <div className="table-wrap">
            <table dir={direction} style={{ direction, textAlign: "start" }}>
              <thead>
                <tr>
                  <th>{t("پروڈکٹ", "Product")}</th>
                  <th>{t("بیچ نمبر", "Batch No.")}</th>
                  <th>{t("ایکسپائری تاریخ", "Expiry Date")}</th>
                  <th>{t("مقدار", "Quantity")}</th>
                  <th>{t("باقی وقت", "Time Remaining")}</th>
                  <th>{t("حالت", "Status")}</th>
                  <th>{t("عمل", "Action")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7">
                      <div className="empty">
                        <CalendarClock size={36} />
                        <p>
                          {t(
                            "معلومات لوڈ ہو رہی ہیں...",
                            "Loading expiry information..."
                          )}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredItems.map((batch) => {
                      const status = getStatus(batch.expiryDate);
                      const quantity = Number(batch.qty || 0);

                      return (
                        <tr key={batch.id}>
                          <td>
                            <b>{batch.productName || "-"}</b>
                            {batch.productUr && (
                              <div className="muted">{batch.productUr}</div>
                            )}
                          </td>

                          <td className="latin">
                            {batch.batchNo || "-"}
                          </td>

                          <td className="latin">
                            {formatDate(batch.expiryDate)}
                          </td>

                          <td className="latin">{quantity}</td>

                          <td>{status.daysLabel}</td>

                          <td>
                            <span className={`badge ${status.className}`}>
                              {status.label}
                            </span>
                          </td>

                          <td>
                            {getDaysRemaining(batch.expiryDate) < 0 ? (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                disabled={isDamaging}
                                onClick={() => setConfirmBatch(batch)}
                              >
                                <Trash2 size={16} />
                                {t("خراب نشان کریں", "Mark Damaged")}
                              </button>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {filteredItems.length === 0 && (
                      <tr>
                        <td colSpan="7">
                          <div className="empty">
                            <CalendarClock size={36} />
                            <p>
                              {t(
                                "اس فلٹر میں کوئی بیچ نہیں ملا۔",
                                "No batches found for this filter."
                              )}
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
        </div>
      </main>

      <Footer language={language} />

      {confirmBatch && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isDamaging) {
              setConfirmBatch(null);
            }
          }}
        >
          <div className="modal" role="dialog" aria-modal="true" dir={direction}>
            <div className="modal-head">
              <h2 className="modal-title">
                {t("خراب مال کی تصدیق", "Confirm Damaged Stock")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={isDamaging}
                onClick={() => setConfirmBatch(null)}
              >
                <X size={18} />
              </button>
            </div>

            <p>
              {t(
                "کیا آپ اس بیچ کو خراب مال کے طور پر نشان زد کرنا چاہتے ہیں؟",
                "Are you sure you want to mark this batch as damaged?"
              )}
            </p>

            <div className="panel">
              <b>{confirmBatch.productName}</b>
              <div className="muted">
                {t("بیچ نمبر", "Batch")}:{" "}
                {confirmBatch.batchNo || "-"}
              </div>
              <div className="muted">
                {t("مقدار", "Quantity")}:{" "}
                {Number(confirmBatch.qty || 0)}
              </div>
            </div>

            <div className="toolbar" style={{ marginTop: 18 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                disabled={isDamaging}
                onClick={() => setConfirmBatch(null)}
              >
                {t("منسوخ", "Cancel")}
              </button>

              <button
                type="button"
                className="btn btn-danger"
                style={{ flex: 1 }}
                disabled={isDamaging}
                onClick={markDamaged}
              >
                <Trash2 size={17} />
                {isDamaging
                  ? t("محفوظ ہو رہا ہے...", "Saving...")
                  : t("تصدیق کریں", "Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
