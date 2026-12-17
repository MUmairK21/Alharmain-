
import { useEffect, useMemo, useState } from "react";
import {
  Boxes,
  Package,
  Pencil,
  X,
  Save,
  Search,
  ChevronLeft,
  ChevronRight,
  Layers,
  TrendingUp,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import {
  getStockOverview,
  adjustStock,
  getStockBatches,
  updateStockBatchPrices,
} from "../../services/StockServices";

const PAGE_SIZE = 10;

export default function Stock({
  products = [],
  setProducts,
  shopId,
  user = "Ali",
  role = "",
  onNavigate = () => {},
  onLogout = () => {},
  language = "ur",
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);

  const ownerAccess =
    String(role).trim().toLowerCase() === "owner";

  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [editingProduct, setEditingProduct] = useState(null);
  const [shopQty, setShopQty] = useState("0");
  const [warehouseQty, setWarehouseQty] = useState("0");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [batchProduct, setBatchProduct] = useState(null);
  const [batchList, setBatchList] = useState([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchError, setBatchError] = useState("");
  const [batchEdits, setBatchEdits] = useState({});

  // Load stock from Django API
  useEffect(() => {
    const fetchStock = async () => {
      if (!shopId) {
        setError("Shop ID is missing. Please log in again.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError("");

        const data = await getStockOverview(shopId);

        const stockProducts = Array.isArray(data)
          ? data
          : data.products || [];

        setProducts(stockProducts);
      } catch (err) {
        setError(err.message || "Unable to load stock.");
      } finally {
        setLoading(false);
      }
    };

    fetchStock();
  }, [shopId, setProducts]);

  const totalShop = products.reduce(
    (sum, p) => sum + Number(p.shop || 0),
    0
  );

  const totalWarehouse = products.reduce(
    (sum, p) => sum + Number(p.warehouse || 0),
    0
  );

  const totalStock = totalShop + totalWarehouse;

  // Batch-wise purchase value across all products.
  // Backend calculates each product's remaining batch quantity × cost price.
  const totalPurchaseAmount = products.reduce(
    (sum, p) => sum + Number(p.purchase_value || 0),
    0
  );

  // Batch-wise selling value across all products.
  // Backend calculates each product's remaining batch quantity × sale price.
  const totalSaleAmount = products.reduce(
    (sum, p) => sum + Number(p.sale_value || 0),
    0
  );

  const filteredProducts = useMemo(
    () =>
      products.filter((p) => {
        const matchesSearch =
          `${p.name || ""} ${p.ur || ""} ${p.category || ""}`
            .toLowerCase()
            .includes(search.toLowerCase());

        const shop = Number(p.shop || 0);

        const matchesFilter =
          filter === "All" ||
          (filter === "Low" && shop > 0 && shop < 100) ||
          (filter === "Out of stock" && shop === 0);

        return matchesSearch && matchesFilter;
      }),
    [products, search, filter]
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / PAGE_SIZE)
  );

  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(Math.max(1, totalPages));
    }
  }, [currentPage, totalPages]);

  const renderPagination = (currentPage, totalPages, setPage) => {
    if (filteredProducts.length === 0) return null;

    const start = (currentPage - 1) * PAGE_SIZE + 1;
    const end = Math.min(
      currentPage * PAGE_SIZE,
      filteredProducts.length
    );

    return (
      <div className="pagination">
        <div className="muted">
          {t(
            `دکھایا جا رہا ہے ${start}–${end} از ${filteredProducts.length}`,
            `Showing ${start}–${end} of ${filteredProducts.length}`
          )}
        </div>

        <div className="pagination-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={currentPage === 1}
            onClick={() => setPage((page) => Math.max(1, page - 1))}
          >
            {isUr ? (
              <ChevronRight size={14} />
            ) : (
              <ChevronLeft size={14} />
            )}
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
              setPage((page) => Math.min(totalPages, page + 1))
            }
          >
            {t("اگلا", "Next")}
            {isUr ? (
              <ChevronLeft size={14} />
            ) : (
              <ChevronRight size={14} />
            )}
          </button>
        </div>
      </div>
    );
  };

  const openEdit = (product) => {
    setEditingProduct(product);
    setShopQty(String(Number(product.shop || 0)));
    setWarehouseQty(String(Number(product.warehouse || 0)));
    setError("");
  };

  // Save stock through Django API
  const saveStock = async () => {
    const shop = Number(shopQty);
    const warehouse = Number(warehouseQty);

    if (
      shopQty.trim() === "" ||
      warehouseQty.trim() === "" ||
      !Number.isFinite(shop) ||
      !Number.isFinite(warehouse) ||
      !Number.isInteger(shop) ||
      !Number.isInteger(warehouse) ||
      shop < 0 ||
      warehouse < 0
    ) {
      setError(
        t(
          "درست اور صفر یا اس سے زیادہ مقدار درج کریں۔",
          "Enter valid whole quantities that are zero or greater."
        )
      );
      return;
    }

    if (!shopId) {
      setError("Shop ID is missing. Please log in again.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      await adjustStock(
        shopId,
        editingProduct.id,
        shop,
        warehouse
      );

      // Refresh stock from backend after successful adjustment
      const data = await getStockOverview(shopId);

      const stockProducts = Array.isArray(data)
        ? data
        : data.products || [];

      setProducts(stockProducts);

      setEditingProduct(null);
    } catch (err) {
      setError(err.message || "Unable to save stock.");
    } finally {
      setSaving(false);
    }
  };

  const openBatchPrices = async (product) => {
    setBatchProduct(product);
    setBatchList([]);
    setBatchEdits({});
    setBatchError("");

    try {
      setBatchLoading(true);

      const data = await getStockBatches(shopId, product.id, "all");
      const batches = Array.isArray(data) ? data : data.results || [];

      setBatchList(batches);

      setBatchEdits(
        Object.fromEntries(
          batches.map((batch) => [
            batch.id,
            {
              costPrice: String(
                batch.costPrice ?? batch.cost_price ?? 0
              ),
              salePrice: String(
                batch.salePrice ?? batch.sale_price ?? 0
              ),
            },
          ])
        )
      );
    } catch (err) {
      setBatchError(err.message || "Unable to load product batches.");
    } finally {
      setBatchLoading(false);
    }
  };

  const saveBatchPrices = async (batch) => {
    const values = batchEdits[batch.id] || {};
    const cost = Number(values.costPrice);
    const sale = Number(values.salePrice);

    if (
      !Number.isFinite(cost) ||
      cost < 0 ||
      !Number.isFinite(sale) ||
      sale < 0
    ) {
      setBatchError(
        t("درست قیمت درج کریں۔", "Enter valid non-negative prices.")
      );
      return;
    }

    try {
      setBatchSaving(true);
      setBatchError("");

      await updateStockBatchPrices(shopId, batch.id, cost, sale);

      const data = await getStockBatches(
        shopId,
        batchProduct.id,
        "all"
      );

      const batches = Array.isArray(data) ? data : data.results || [];

      setBatchList(batches);

      setBatchEdits(
        Object.fromEntries(
          batches.map((item) => [
            item.id,
            {
              costPrice: String(
                item.costPrice ?? item.cost_price ?? 0
              ),
              salePrice: String(
                item.salePrice ?? item.sale_price ?? 0
              ),
            },
          ])
        )
      );

      const overview = await getStockOverview(shopId);

      setProducts(
        Array.isArray(overview)
          ? overview
          : overview.products || []
      );
    } catch (err) {
      setBatchError(err.message || "Unable to update batch prices.");
    } finally {
      setBatchSaving(false);
    }
  };

  const stat = (label, value, Icon) => (
    <div className="stat" key={label}>
      <div className="stat-icon">
        <Icon size={24} />
      </div>

      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value latin">
          {typeof value === "number"
            ? value.toLocaleString("en-PK")
            : value}
        </div>
      </div>
    </div>
  );

  return (
    <div className="app-shell" dir={isUr ? "rtl" : "ltr"} lang={language}>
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
              {t("اسٹاک کی تفصیل", "Stock Overview")}
            </h1>

            <div className="muted">
              {t(
                "دکان اور گودام کے موجودہ اسٹاک کی مکمل تفصیل",
                "Overview of stock available in the shop and warehouse"
              )}
            </div>
          </div>
        </div>

        {ownerAccess && (
          <div className="stats">
            {stat(
              t("کل مصنوعات", "Total Products"),
              products.length,
              Package
            )}

            {stat(
              t("مجموعی اسٹاک", "Total Stock"),
              totalStock,
              Boxes
            )}

            {stat(
              t("کل خریداری مالیت", "Total Purchase Value"),
              `Rs. ${totalPurchaseAmount.toLocaleString("en-PK", {
                maximumFractionDigits: 2,
              })}`,
              Package
            )}

            {stat(
              t("کل فروخت مالیت", "Total Selling Value"),
              `Rs. ${totalSaleAmount.toLocaleString("en-PK", {
                maximumFractionDigits: 2,
              })}`,
              TrendingUp
            )}
          </div>
        )}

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
                style={{ paddingInlineStart: 42 }}
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder={t("پروڈکٹ تلاش کریں...", "Search products...")}
              />
            </div>

            {["All", "Low", "Out of stock"].map((item) => (
              <button
                type="button"
                key={item}
                className={`chip ${filter === item ? "active" : ""}`}
                onClick={() => {
                  setFilter(item);
                  setCurrentPage(1);
                }}
              >
                {item === "All"
                  ? t("تمام", "All")
                  : item === "Low"
                    ? t("کم اسٹاک", "Low Stock")
                    : t("ختم اسٹاک", "Out of Stock")}
              </button>
            ))}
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
                  <th>{t("پروڈکٹ", "Product")}</th>
                  <th>{t("دکان", "Main Shop")}</th>
                  <th>{t("گودام", "Warehouse / Godam")}</th>
                  <th>{t("کل اسٹاک", "Total Stock")}</th>
                  <th>{t("حالت", "Status")}</th>
                  <th>{t("عمل", "Action")}</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="muted">
                      {t("اسٹاک لوڈ ہو رہا ہے...", "Loading stock...")}
                    </td>
                  </tr>
                ) : (
                  <>
                    {paginatedProducts.map((product) => {
                      const shop = Number(product.shop || 0);
                      const warehouse = Number(product.warehouse || 0);

                      const statusClass =
                        shop === 0
                          ? "badge-danger"
                          : shop <= Number(product.min || 0)
                            ? "badge-low"
                            : "badge-ok";

                      const status =
                        shop === 0
                          ? t("ختم", "Out of Stock")
                          : shop <= Number(product.min || 0)
                            ? t("کم", "Low Stock")
                            : t("درست", "Available");

                      return (
                        <tr key={product.id}>
                          <td>
                            <b>
                              {product.emoji || "🧴"} {product.name}
                            </b>

                            {product.ur && (
                              <div className="muted">{product.ur}</div>
                            )}
                          </td>

                          <td className="latin">{shop}</td>
                          <td className="latin">{warehouse}</td>

                          <td className="latin">
                            <b>{shop + warehouse}</b>
                          </td>

                          <td>
                            <span className={`badge ${statusClass}`}>
                              {status}
                            </span>
                          </td>

                          <td>
                            <div
                              className="toolbar"
                              style={{
                                justifyContent: "center",
                                gap: 6,
                                margin: 0,
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openEdit(product)}
                              >
                                <Pencil size={16} />
                                {t("ترمیم", "Edit")}
                              </button>

                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => openBatchPrices(product)}
                              >
                                <Layers size={16} />
                                {t("بیچ قیمتیں", "Batch Prices")}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredProducts.length === 0 && (
                      <tr>
                        <td
                          colSpan="6"
                          className="muted"
                          style={{ textAlign: "center" }}
                        >
                          {t("کوئی پروڈکٹ نہیں ملی", "No products found")}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          {!loading &&
            renderPagination(currentPage, totalPages, setCurrentPage)}
        </div>

        <div className="muted" style={{ marginTop: 14 }}>
          {t("کل مصنوعات", "Total Products")}: <b>{products.length}</b>
        </div>
      </main>

      <Footer language={language} />

      {editingProduct && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setEditingProduct(null);
            }
          }}
        >
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-head">
              <h2 className="modal-title">
                {t("اسٹاک میں ترمیم", "Edit Stock")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => !saving && setEditingProduct(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="panel" style={{ marginBottom: 16 }}>
              <b>
                {editingProduct.emoji || "🧴"} {editingProduct.name}
              </b>

              {editingProduct.ur && (
                <div className="muted">{editingProduct.ur}</div>
              )}
            </div>

            <div className="field">
              <label>{t("دکان کا اسٹاک", "Main Shop Stock")}</label>

              <input
                className="input"
                type="number"
                min="0"
                step="1"
                value={shopQty}
                onChange={(e) => setShopQty(e.target.value)}
              />
            </div>

            <div className="field">
              <label>{t("گودام کا اسٹاک", "Warehouse / Godam")}</label>

              <input
                className="input"
                type="number"
                min="0"
                step="1"
                value={warehouseQty}
                onChange={(e) => setWarehouseQty(e.target.value)}
              />
            </div>

            <div className="panel" style={{ marginBottom: 14 }}>
              <div className="stat-label">
                {t("مجموعی اسٹاک", "Combined Stock")}
              </div>

              <div className="stat-value latin">
                {(
                  Math.max(0, Number(shopQty) || 0) +
                  Math.max(0, Number(warehouseQty) || 0)
                ).toLocaleString("en-PK")}
              </div>
            </div>

            {error && (
              <p style={{ color: "var(--color-danger-600)", marginTop: 0 }}>
                {error}
              </p>
            )}

            <div
              className="toolbar"
              style={{ justifyContent: "flex-end", marginBottom: 0 }}
            >
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => !saving && setEditingProduct(null)}
                disabled={saving}
              >
                {t("منسوخ", "Cancel")}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={saveStock}
                disabled={saving}
              >
                <Save size={18} />
                {saving
                  ? t("محفوظ ہو رہا ہے...", "Saving...")
                  : t("محفوظ کریں", "Save Stock")}
              </button>
            </div>
          </div>
        </div>
      )}

      {batchProduct && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !batchSaving) {
              setBatchProduct(null);
            }
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            style={{ maxWidth: 900 }}
          >
            <div className="modal-head">
              <h2 className="modal-title">
                {t("بیچ قیمتوں میں ترمیم", "Edit Batch Prices")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => !batchSaving && setBatchProduct(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="panel" style={{ marginBottom: 14 }}>
              <b>{batchProduct.name}</b>
            </div>

            {batchError && (
              <p style={{ color: "var(--color-danger-600)" }}>
                {batchError}
              </p>
            )}

            {batchLoading ? (
              <p className="muted">
                {t("بیچ لوڈ ہو رہے ہیں...", "Loading batches...")}
              </p>
            ) : batchList.length === 0 ? (
              <p className="muted">
                {t(
                  "اس پروڈکٹ کا کوئی دستیاب بیچ نہیں۔",
                  "No available batches for this product."
                )}
              </p>
            ) : (
              <div className="table-wrap">
                <table style={{ width: "100%", textAlign: "center" }}>
                  <thead>
                    <tr>
                      <th>{t("بیچ نمبر", "Batch")}</th>
                      <th>{t("مقام", "Location")}</th>
                      <th>{t("باقی مقدار", "Remaining Qty")}</th>
                      <th>{t("خریداری قیمت", "Cost Price")}</th>
                      <th>{t("فروخت قیمت", "Sale Price")}</th>
                      <th>{t("عمل", "Action")}</th>
                    </tr>
                  </thead>

                  <tbody>
                    {batchList.map((batch) => (
                      <tr key={batch.id}>
                        <td>
                          <b>{batch.batchNo || batch.batch_no}</b>
                        </td>

                        <td>
                          {batch.location === "warehouse"
                            ? t("گودام", "Warehouse")
                            : t("دکان", "Shop")}
                        </td>

                        <td>{batch.qty}</td>

                        <td>
                          <input
                            className="input money"
                            type="number"
                            min="0"
                            step="0.01"
                            value={
                              batchEdits[batch.id]?.costPrice ?? ""
                            }
                            onChange={(e) =>
                              setBatchEdits((old) => ({
                                ...old,
                                [batch.id]: {
                                  ...old[batch.id],
                                  costPrice: e.target.value,
                                },
                              }))
                            }
                          />
                        </td>

                        <td>
                          <input
                            className="input money"
                            type="number"
                            min="0"
                            step="0.01"
                            value={
                              batchEdits[batch.id]?.salePrice ?? ""
                            }
                            onChange={(e) =>
                              setBatchEdits((old) => ({
                                ...old,
                                [batch.id]: {
                                  ...old[batch.id],
                                  salePrice: e.target.value,
                                },
                              }))
                            }
                          />
                        </td>

                        <td>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={batchSaving}
                            onClick={() => saveBatchPrices(batch)}
                          >
                            <Save size={15} />
                            {t("محفوظ", "Save")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
