
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search, Package } from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import { getLowStock } from "../../services/StockServices";

export default function LowStock({
  products = [],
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

  const [search, setSearch] = useState("");
  const [lowStockProducts, setLowStockProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  // Fetch low-stock products from Django.
  useEffect(() => {
    let isMounted = true;

    const loadLowStock = async () => {
      if (!resolvedShopId) {
        setError(
          t(
            "دکان کی معلومات دستیاب نہیں ہیں۔",
            "Shop information is not available."
          )
        );
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const data = await getLowStock(resolvedShopId);

        const stockProducts = Array.isArray(data)
          ? data
          : data.products || [];

        if (isMounted) {
          setLowStockProducts(stockProducts);
        }
      } catch (err) {
        if (isMounted) {
          setError(
            err.message ||
              t(
                "کم اسٹاک کی معلومات حاصل نہیں ہو سکیں۔",
                "Unable to load low-stock products."
              )
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadLowStock();

    return () => {
      isMounted = false;
    };
  }, [resolvedShopId]);

  const filteredProducts = useMemo(() => {
    return lowStockProducts.filter((product) => {
      const matchesSearch =
        `${product.name || ""} ${product.ur || ""} ${product.category || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());

      return matchesSearch;
    });
  }, [lowStockProducts, search]);

  const outOfStockCount = lowStockProducts.filter(
    (product) => Number(product.shop || 0) === 0
  ).length;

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
              {t("کم اسٹاک", "Low Stock")}
            </h1>

            <div className="muted">
              {t(
                "وہ مصنوعات جن کا دکان میں اسٹاک کم یا ختم ہو چکا ہے۔",
                "Products whose main shop stock is low or out of stock."
              )}
            </div>
          </div>
        </div>

        <div className="stats">
          <div className="stat">
            <div className="stat-icon">
              <AlertTriangle size={24} />
            </div>

            <div>
              <div className="stat-label">
                {t("کم اسٹاک مصنوعات", "Low Stock Products")}
              </div>

              <div className="stat-value latin">
                {loading ? "..." : lowStockProducts.length}
              </div>
            </div>
          </div>

          <div className="stat">
            <div
              className="stat-icon"
              style={{
                background: "#fdecec",
                color: "#c62828",
              }}
            >
              <Package size={24} />
            </div>

            <div>
              <div className="stat-label">
                {t("اسٹاک ختم", "Out of Stock")}
              </div>

              <div className="stat-value latin">
                {loading ? "..." : outOfStockCount}
              </div>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="toolbar">
            <div
              style={{
                flex: "1 1 220px",
                position: "relative",
              }}
            >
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
                type="search"
                dir={direction}
                style={{
                  paddingInlineStart: 42,
                  textAlign: "start",
                }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(
                  "پروڈکٹ تلاش کریں...",
                  "Search products..."
                )}
              />
            </div>
          </div>

          <div className="table-wrap">
            <table
              dir={direction}
              style={{
                direction,
                textAlign: "start",
              }}
            >
              <thead>
                <tr>
                  <th>{t("پروڈکٹ", "Product")}</th>
                  <th>{t("دکان میں", "In Shop")}</th>
                  <th>{t("کم از کم", "Minimum")}</th>
                  <th>{t("حالت", "Status")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="4">
                      <div className="empty">
                        <Package size={36} />
                        <p>
                          {t(
                            "معلومات لوڈ ہو رہی ہیں...",
                            "Loading products..."
                          )}
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan="4">
                      <div className="empty">
                        <AlertTriangle size={36} />
                        <p>{error}</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredProducts.map((product) => {
                      const shop = Number(product.shop || 0);
                      const minimum = Number(product.min || 0);

                      return (
                        <tr key={product.id}>
                          <td>
                            <b>
                              {product.emoji} {product.name}
                            </b>

                            {product.ur && (
                              <div className="muted">
                                {product.ur}
                              </div>
                            )}
                          </td>

                          <td className="latin">{shop}</td>

                          <td className="latin">{minimum}</td>

                          <td>
                            <span
                              className={`badge ${
                                shop === 0
                                  ? "badge-danger"
                                  : "badge-low"
                              }`}
                            >
                              <AlertTriangle size={15} />

                              {shop === 0
                                ? t("اسٹاک ختم", "Out of Stock")
                                : t("کم اسٹاک", "Low Stock")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredProducts.length === 0 && (
                      <tr>
                        <td colSpan="4">
                          <div className="empty">
                            <Package size={36} />

                            <p>
                              {search
                                ? t(
                                    "کوئی مطابقت رکھنے والی پروڈکٹ نہیں ملی۔",
                                    "No matching products found."
                                  )
                                : t(
                                    "تمام مصنوعات کا اسٹاک مناسب ہے۔",
                                    "All products have sufficient stock."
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
    </div>
  );
}
