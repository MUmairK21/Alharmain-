
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Search,
  X,
  Check,
  Package,
  Warehouse,
  Store,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import {
  transferStock,
  getStockOverview,
} from "../../services/StockServices";

export default function StockTransfer({
  products = [],
  setProducts,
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

  const [transferDirection, setTransferDirection] = useState("toShop");
  const [search, setSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [stockLoadError, setStockLoadError] = useState("");

  // Load actual stock data from Django when the page opens.
  useEffect(() => {
    let isMounted = true;

    const loadStock = async () => {
      if (!resolvedShopId) {
        if (isMounted) {
          setStockLoadError(
            t(
              "دکان کی معلومات دستیاب نہیں ہیں۔",
              "Shop information is not available."
            )
          );
          setIsLoading(false);
        }
        return;
      }

      if (!setProducts) {
        if (isMounted) {
          setStockLoadError(
            t(
              "اسٹاک ڈیٹا دستیاب نہیں ہے۔",
              "Product stock data is not connected."
            )
          );
          setIsLoading(false);
        }
        return;
      }

      try {
        setIsLoading(true);
        setStockLoadError("");

        const data = await getStockOverview(resolvedShopId);

        const stockProducts = Array.isArray(data)
          ? data
          : Array.isArray(data?.products)
            ? data.products
            : Array.isArray(data?.results)
              ? data.results
              : [];

        if (isMounted) {
          setProducts(stockProducts);
        }
      } catch (err) {
        console.error("Failed to load stock overview:", err);

        if (isMounted) {
          setStockLoadError(
            err.message ||
            t(
              "اسٹاک ڈیٹا لوڈ نہیں ہو سکا۔",
              "Unable to load stock data."
            )
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadStock();

    return () => {
      isMounted = false;
    };
  }, [resolvedShopId, setProducts, language]);

  const sourceKey = transferDirection === "toShop" ? "warehouse" : "shop";

  const sourceName = transferDirection === "toShop"
    ? t("گودام", "Warehouse")
    : t("دکان", "Shop");

  const destinationName = transferDirection === "toShop"
    ? t("دکان", "Shop")
    : t("گودام", "Warehouse");

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const available = Number(product[sourceKey] || 0);

      const matchesSearch =
        `${product.name || ""} ${product.ur || ""} ${product.category || ""}`
          .toLowerCase()
          .includes(search.toLowerCase());

      return available > 0 && matchesSearch;
    });
  }, [products, search, sourceKey]);

  const selectedProducts = products.filter(
    (product) =>
      Object.prototype.hasOwnProperty.call(selectedItems, product.id)
  );

  const totalItems = selectedProducts.reduce(
    (sum, product) => sum + Number(selectedItems[product.id] || 0),
    0
  );

  const addProduct = (product) => {
    const available = Number(product[sourceKey] || 0);

    if (available <= 0) return;

    setError("");
    setSuccess("");

    setSelectedItems((current) => ({
      ...current,
      [product.id]: current[product.id] || 1,
    }));
  };

  const clearTransfer = () => {
    setSelectedItems({});
    setError("");
    setSuccess("");
  };

  const changeDirection = (direction) => {
    setTransferDirection(direction);
    setSelectedItems({});
    setSearch("");
    setError("");
    setSuccess("");
  };

  const confirmTransfer = async () => {
    if (!selectedProducts.length) {
      setError(
        t(
          "منتقلی کے لیے پروڈکٹ منتخب کریں۔",
          "Select at least one product to transfer."
        )
      );
      return;
    }

    if (!resolvedShopId) {
      setError(
        t(
          "دکان کی معلومات دستیاب نہیں ہیں۔",
          "Shop information is not available."
        )
      );
      return;
    }

    if (!setProducts) {
      setError(
        t(
          "اسٹاک ڈیٹا دستیاب نہیں ہے۔",
          "Product stock data is not connected."
        )
      );
      return;
    }

    const invalidItem = selectedProducts.find((product) => {
      const quantity = Number(selectedItems[product.id]);
      const available = Number(product[sourceKey] || 0);

      return (
        !Number.isInteger(quantity) ||
        quantity <= 0 ||
        quantity > available
      );
    });

    if (invalidItem) {
      setError(
        t(
          "منتقلی کے لیے مطلوبہ اسٹاک دستیاب نہیں۔",
          "The requested transfer quantity is not available."
        )
      );
      return;
    }

    const items = selectedProducts.map((product) => ({
      product_id: product.id,
      quantity: Number(selectedItems[product.id]),
    }));

    try {
      setIsTransferring(true);
      setError("");
      setSuccess("");

      const result = await transferStock(
        resolvedShopId,
        transferDirection,
        items
      );

      if (Array.isArray(result.products)) {
        setProducts((currentProducts) =>
          currentProducts.map((product) => {
            const updatedProduct = result.products.find(
              (item) => item.id === product.id
            );

            return updatedProduct || product;
          })
        );
      }

      // Refresh complete stock data from Django.
      try {
        const data = await getStockOverview(resolvedShopId);

        const stockProducts = Array.isArray(data)
          ? data
          : Array.isArray(data?.products)
            ? data.products
            : Array.isArray(data?.results)
              ? data.results
              : [];

        setProducts(stockProducts);
      } catch (refreshError) {
        console.error(
          "Stock transfer succeeded, but stock refresh failed:",
          refreshError
        );
      }

      setSelectedItems({});

      setSuccess(
        t(
          "اسٹاک کامیابی سے منتقل ہو گیا۔",
          "Stock transferred successfully."
        )
      );
    } catch (err) {
      console.error("Stock transfer failed:", err);

      setError(
        err.message ||
        t(
          "اسٹاک منتقل نہیں ہو سکا۔",
          "Unable to transfer stock."
        )
      );
    } finally {
      setIsTransferring(false);
    }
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
              {t("اسٹاک منتقلی", "Stock Transfer")}
            </h1>

            <div className="muted">
              {t(
                "دکان اور گودام کے درمیان اسٹاک منتقل کریں۔",
                "Move products between your shop and warehouse."
              )}
            </div>
          </div>
        </div>

        <div className="panel">
          <h2 style={{ marginTop: 0 }}>
            {t("منتقلی کی سمت منتخب کریں", "Choose Transfer Direction")}
          </h2>

          <div className="toolbar">
            <button
              type="button"
              className={`chip ${transferDirection === "toShop" ? "active" : ""}`}
              onClick={() => changeDirection("toShop")}
            >
              <Warehouse size={19} />
              {t("گودام", "Warehouse")}
              <ArrowLeftRight size={18} />
              <Store size={19} />
              {t("دکان", "Shop")}
            </button>

            <button
              type="button"
              className={`chip ${transferDirection === "toWarehouse" ? "active" : ""}`}
              onClick={() => changeDirection("toWarehouse")}
            >
              <Store size={19} />
              {t("دکان", "Shop")}
              <ArrowLeftRight size={18} />
              <Warehouse size={19} />
              {t("گودام", "Warehouse")}
            </button>
          </div>

          <div className="stats" style={{ marginTop: 18 }}>
            <div className="stat">
              <div className="stat-icon">
                {transferDirection === "toShop" ? (
                  <Warehouse size={24} />
                ) : (
                  <Store size={24} />
                )}
              </div>

              <div>
                <div className="stat-label">
                  {t("اسٹاک یہاں سے نکلے گا", "Transfer From")}
                </div>
                <div className="stat-value">{sourceName}</div>
              </div>
            </div>

            <div className="stat">
              <div className="stat-icon">
                {transferDirection === "toShop" ? (
                  <Store size={24} />
                ) : (
                  <Warehouse size={24} />
                )}
              </div>

              <div>
                <div className="stat-label">
                  {t("اسٹاک یہاں جائے گا", "Transfer To")}
                </div>
                <div className="stat-value">{destinationName}</div>
              </div>
            </div>

          </div>
        </div>

        <div
          className="sell-layout"
          style={{ marginTop: 20, alignItems: "start" }}
        >
          <section className="panel">
            <h2 style={{ marginTop: 0 }}>
              {t("مصنوعات منتخب کریں", "Select Products")}
            </h2>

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
                    "پروڈکٹ تلاش کریں...",
                    "Search products..."
                  )}
                />
              </div>
            </div>

            <div className="product-grid">
              {isLoading ? (
                <div className="empty">
                  <Package size={36} />
                  <p>
                    {t(
                      "اسٹاک لوڈ ہو رہا ہے...",
                      "Loading stock..."
                    )}
                  </p>
                </div>
              ) : stockLoadError ? (
                <div className="empty">
                  <Package size={36} />
                  <p>{stockLoadError}</p>
                </div>
              ) : (
                filteredProducts.map((product) => {
                  const available = Number(product[sourceKey] || 0);
                  const quantity = Number(selectedItems[product.id] || 0);

                  return (
                    <button
                      type="button"
                      key={product.id}
                      className="product-card"
                      onClick={() => addProduct(product)}
                      style={{
                        borderColor: quantity
                          ? "var(--color-brand-600)"
                          : undefined,
                        background: quantity
                          ? "var(--color-brand-50)"
                          : undefined,
                      }}
                    >
                      <span className="product-emoji">
                        {product.emoji || "📦"}
                      </span>

                      <div className="product-name">
                        {product.name}
                      </div>

                      {product.ur && (
                        <div className="muted" style={{ fontSize: 15 }}>
                          {product.ur}
                        </div>
                      )}

                      <div className="muted" style={{ marginTop: 8 }}>
                        {sourceName}:{" "}
                        <b className="latin">{available}</b>
                      </div>

                      {quantity > 0 && (
                        <span className="count">{quantity}</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {!isLoading &&
              !stockLoadError &&
              filteredProducts.length === 0 && (
                <div className="empty">
                  <Package size={36} />
                  <p>
                    {t(
                      "اس جگہ کوئی اسٹاک دستیاب نہیں۔",
                      "No available stock found at this location."
                    )}
                  </p>
                </div>
              )}
          </section>

          <section className="panel cart-panel">
            <div className="page-head" style={{ marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 24 }}>
                {t("منتقلی کی فہرست", "Transfer List")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={clearTransfer}
                disabled={!selectedProducts.length || isTransferring}
              >
                <X size={17} />
                {t("صاف کریں", "Clear")}
              </button>
            </div>

            {selectedProducts.length ? (
              selectedProducts.map((product) => {
                const available = Number(product[sourceKey] || 0);

                return (
                  <div className="cart-line" key={product.id}>
                    <div>
                      <b>
                        {product.emoji} {product.name}
                      </b>

                      <div className="muted">
                        {t("دستیاب", "Available")}:{" "}
                        <span className="latin">{available}</span>
                      </div>
                    </div>

                    <div>
                      <input
                        type="number"
                        className="input latin"
                        min="1"
                        max={available}
                        step="1"
                        value={selectedItems[product.id] ?? ""}
                        disabled={isTransferring}
                        onChange={(e) => {
                          setError("");
                          setSuccess("");

                          setSelectedItems((current) => ({
                            ...current,
                            [product.id]: e.target.value,
                          }));
                        }}
                        style={{
                          width: 90,
                          minHeight: 40,
                          padding: "8px 10px",
                          textAlign: "center",
                        }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">
                <ArrowLeftRight size={38} />
                <p>
                  {t(
                    "منتقلی کے لیے مصنوعات منتخب کریں۔",
                    "Select products to add them to the transfer list."
                  )}
                </p>
              </div>
            )}

            <div className="total-row">
              <b>{t("کل منتقل ہونے والی مقدار", "Total Quantity")}</b>
              <strong className="latin">{totalItems}</strong>
            </div>

            {error && (
              <div className="badge badge-danger" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}

            {success && (
              <div className="badge badge-ok" style={{ marginBottom: 12 }}>
                <Check size={16} />
                {success}
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", minHeight: 68, fontSize: 21 }}
              disabled={
                !selectedProducts.length ||
                isTransferring ||
                isLoading ||
                !!stockLoadError
              }
              onClick={confirmTransfer}
            >
              <Check size={21} />
              {isTransferring
                ? t("منتقلی جاری ہے...", "Transferring...")
                : t("اسٹاک منتقل کریں", "Confirm Transfer")}
            </button>
          </section>
        </div>
      </main>

      <Footer language={language} />
    </div>
  );
}
