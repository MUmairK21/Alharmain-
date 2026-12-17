
import { useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Plus,
  Search,
  Save,
  Package,
  Truck,
  X,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import {
  getPurchases,
  addPurchase,
} from "../../services/PurchasesService";

import { getSuppliers } from "../../services/SuppliersService";
import { getProducts } from "../../services/ProductServices";
import { getNextStockBatchNumber } from "../../services/StockServices";

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-PK")}`;

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .slice(0, 10);
};

// Handle different Django API response formats
const getArray = (data, key) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.results)) return data.data.results;

  return [];
};

// Convert Django purchase response into the existing frontend format
const formatPurchase = (purchase) => {
  const item = purchase.items?.[0] || {};

  return {
    id: purchase.id,
    date: purchase.date,
    supplier: purchase.supplier_name || "",
    supplierId: purchase.supplier_id,
    product: item.product_name || "",
    productId: item.product_id,
    description: item.product_name || "",
    quantity: item.quantity,
    unitCost: item.unit_cost,
    unitSalePrice: item.unit_sale_price,
    amount: purchase.total_amount,
    receivedTo: item.received_to,
    batchNo: item.batch_no || "",
    expiryDate: item.expiry_date || "",
    items: (purchase.items || []).map((purchaseItem) => ({
      product: purchaseItem.product_name || "",
      quantity: purchaseItem.quantity,
      unitCost: purchaseItem.unit_cost,
      unitSalePrice: purchaseItem.unit_sale_price,
      amount:
        Number(purchaseItem.quantity || 0) *
        Number(purchaseItem.unit_cost || 0),
      receivedTo: purchaseItem.received_to,
      batchNo: purchaseItem.batch_no || "",
      expiryDate: purchaseItem.expiry_date || "",
    })),
  };
};

export default function Purchases({
  suppliers = [],
  setSuppliers = () => {},
  purchases = [],
  setPurchases = () => {},
  shopId,
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language,
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const t = (urdu, english) => (isUr ? urdu : english);

  const [products, setProducts] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [unitSalePrice, setUnitSalePrice] = useState("");
  const [receivedTo, setReceivedTo] = useState("shop");
  const [batchNo, setBatchNo] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Pagination and purchase details
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedPurchase, setSelectedPurchase] = useState(null);

  const purchasesPerPage = 10;

  const supplier = suppliers.find(
    (item) => String(item.id) === supplierId
  );

  const product = products.find(
    (item) => String(item.id) === productId
  );

  const total = Number(quantity || 0) * Number(unitCost || 0);

  const filteredPurchases = useMemo(
    () =>
      purchases.filter((purchase) =>
        `${purchase.supplier || ""} ${purchase.description || ""} ${purchase.batchNo || ""}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [purchases, search]
  );

  const totalPages = Math.ceil(
    filteredPurchases.length / purchasesPerPage
  );

  const startIndex = (currentPage - 1) * purchasesPerPage;

  const paginatedPurchases = filteredPurchases.slice(
    startIndex,
    startIndex + purchasesPerPage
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

  // Load suppliers from backend
  useEffect(() => {
    let mounted = true;

    const loadSuppliers = async () => {
      if (!shopId) {
        setSuppliers([]);
        return;
      }

      try {
        const data = await getSuppliers(shopId);

        if (mounted) {
          setSuppliers(getArray(data, "suppliers"));
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "Failed to load suppliers.");
        }
      }
    };

    loadSuppliers();

    return () => {
      mounted = false;
    };
  }, [shopId, setSuppliers]);

  // Load products from backend
  useEffect(() => {
    let mounted = true;

    const loadProducts = async () => {
      if (!shopId) {
        setProducts([]);
        return;
      }

      try {
        const data = await getProducts(shopId);

        if (mounted) {
          setProducts(getArray(data, "products"));
        }
      } catch (err) {
        if (mounted) {
          setError(err.message || "Failed to load products.");
        }
      }
    };

    loadProducts();

    return () => {
      mounted = false;
    };
  }, [shopId]);

  // Batch numbers are generated by the backend; this is a display-only preview.
  useEffect(() => {
    let mounted = true;
    const loadNextBatch = async () => {
      if (!shopId || !productId) {
        setBatchNo("");
        return;
      }
      try {
        const data = await getNextStockBatchNumber(shopId, productId);
        if (mounted) setBatchNo(data.batch_no || "");
      } catch (err) {
        if (mounted) setBatchNo("");
      }
    };
    loadNextBatch();
    return () => { mounted = false; };
  }, [shopId, productId]);

  // Load purchase history from backend
  const loadPurchases = async () => {
    if (!shopId) {
      setError("Shop ID is missing.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await getPurchases(shopId);
      const records = getArray(data, "purchases");

      setPurchases(records.map(formatPurchase));
    } catch (err) {
      setError(err.message || "Failed to load purchases.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPurchases();
  }, [shopId]);

  const closeForm = () => {
    setShowForm(false);
    setSupplierId("");
    setProductId("");
    setQuantity("1");
    setUnitCost("");
    setUnitSalePrice("");
    setReceivedTo("shop");
    setBatchNo("");
    setExpiryDate("");
    setError("");
  };

  // Save purchase through backend
  const savePurchase = async () => {
    const qty = Number(quantity);
    const cost = Number(unitCost);
    const salePrice = Number(unitSalePrice);

    if (
      !shopId ||
      !supplier ||
      !product ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      unitSalePrice === "" ||
      !Number.isFinite(salePrice) ||
      salePrice < 0 ||
      !Number.isInteger(qty * 10)
    ) {
      return;
    }

    try {
      setSaving(true);
      setError("");

      await addPurchase(
        shopId,
        supplier.id,
        product.id,
        today(),
        qty,
        cost,
        salePrice,
        receivedTo,
        batchNo.trim(),
        expiryDate || null
      );

      closeForm();

      // Refresh purchases and supplier balances from backend
      const [purchaseData, supplierData] = await Promise.all([
        getPurchases(shopId),
        getSuppliers(shopId),
      ]);

      const purchaseRecords = getArray(purchaseData, "purchases");
      const supplierRecords = getArray(supplierData, "suppliers");

      setPurchases(purchaseRecords.map(formatPurchase));
      setSuppliers(supplierRecords);
    } catch (err) {
      setError(err.message || "Failed to save purchase.");
    } finally {
      setSaving(false);
    }
  };

  const totalPurchases = purchases.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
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
              {t("خریداری", "Purchases")}
            </h1>
            <p className="muted">
              {t(
                "سپلائر سے مال وصول کریں اور خریداری کا ریکارڈ رکھیں",
                "Receive stock from suppliers and record purchase costs"
              )}
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError("");
              setShowForm(true);
            }}
          >
            <Plus size={18} />
            {t("نئی خریداری شامل کریں", "Add Purchase")}
          </button>
        </div>

        {error && (
          <div className="empty" style={{ color: "#dc2626" }}>
            {error}
          </div>
        )}


        {showForm && (
          <div
            className="overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeForm();
            }}
          >
            <div className="modal">
              <div className="modal-head">
                <h2 className="modal-title">
                  <Plus size={22} />
                  {t("نئی خریداری درج کریں", "Record a New Purchase")}
                </h2>

                <button
                  type="button"
                  className="btn"
                  onClick={closeForm}
                >
                  <X size={18} />
                </button>
              </div>

              <p className="muted">
                {t(
                  "سپلائر، پروڈکٹ، مقدار اور فی یونٹ لاگت منتخب کریں۔",
                  "Select the supplier, product, quantity, unit cost and selling price."
                )}
              </p>

              <div className="two-col">
                <div className="field">
                  <label>{t("سپلائر", "Supplier")} *</label>
                  <select
                    className="input"
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                  >
                    <option value="">
                      {t("سپلائر منتخب کریں", "Select supplier")}
                    </option>

                    {suppliers.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>{t("پروڈکٹ", "Product")} *</label>
                  <select
                    className="input"
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                  >
                    <option value="">
                      {t("پروڈکٹ منتخب کریں", "Select product")}
                    </option>

                    {products.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name || item.name_en}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>{t("مقدار", "Quantity")} *</label>
                  <input
                    className="input"
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>{t("فی یونٹ لاگت", "Unit Cost")} *</label>
                  <input
                    className="input money"
                    type="number"
                    min="0"
                    step="0.01"
                    value={unitCost}
                    onChange={(e) => setUnitCost(e.target.value)}
                    placeholder="0"
                  />
                </div>

                <div className="field">
                  <label>
                    {t("فی یونٹ فروخت قیمت", "Unit Selling Price")} *
                  </label>
                  <input
                    className="input money"
                    type="number"
                    min="0"
                    step="0.01"
                    value={unitSalePrice}
                    onChange={(e) => setUnitSalePrice(e.target.value)}
                    placeholder="0"
                  />
                </div>

                <div className="field">
                  <label>
                    {t("مال کہاں وصول کریں؟", "Receive Stock Into")}
                  </label>
                  <select
                    className="input"
                    value={receivedTo}
                    onChange={(e) => setReceivedTo(e.target.value)}
                  >
                    <option value="shop">
                      {t("دکان", "Shop")}
                    </option>
                    <option value="warehouse">
                      {t("گودام", "Warehouse")}
                    </option>
                  </select>
                </div>

                <div className="field">
                  <label>{t("بیچ نمبر", "Batch Number")}</label>
                  <input
                    className="input"
                    value={batchNo}
                    readOnly
                    placeholder={t("خودکار تیار ہوگا", "Generated automatically")}
                  />
                </div>

                <div className="field">
                  <label>{t("ایکسپائری تاریخ", "Expiry Date")}</label>
                  <input
                    className="input"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="total-row">
                <span>
                  {t("کل خریداری رقم", "Purchase Total")}
                </span>
                <strong className="money">
                  {money(total)}
                </strong>
              </div>

              <div className="two-col">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  disabled={
                    !shopId ||
                    !supplier ||
                    !product ||
                    !Number.isFinite(Number(quantity)) ||
                    Number(quantity) <= 0 ||
                    !Number.isInteger(Number(quantity) * 10) ||
                    unitCost === "" ||
                    !Number.isFinite(Number(unitCost)) ||
                    Number(unitCost) < 0 ||
                    unitSalePrice === "" ||
                    !Number.isFinite(Number(unitSalePrice)) ||
                    Number(unitSalePrice) < 0 ||
                    saving
                  }
                  onClick={savePurchase}
                >
                  <Save />
                  {saving
                    ? t("محفوظ ہو رہا ہے...", "Saving...")
                    : t("خریداری محفوظ کریں", "Save Purchase")}
                </button>

                <button
                  type="button"
                  className="btn"
                  style={{ width: "100%" }}
                  onClick={closeForm}
                  disabled={saving}
                >
                  <X />
                  {t("منسوخ کریں", "Cancel")}
                </button>
              </div>
            </div>
          </div>
        )}

        <section className="panel" style={{ marginTop: 20 }}>
          <div className="page-head">
            <h2>{t("حالیہ خریداری", "Recent Purchases")}</h2>

            <div className="field" style={{ minWidth: 220 }}>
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
                  placeholder={t("تلاش کریں", "Search records")}
                />
              </div>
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
                  <th>{t("تاریخ", "Date")}</th>
                  <th>{t("سپلائر", "Supplier")}</th>
                  <th>{t("پروڈکٹ", "Product")}</th>
                  <th>{t("مقدار", "Quantity")}</th>
                  <th>{t("وصولی", "Received To")}</th>
                  <th>{t("بیچ", "Batch")}</th>
                  <th>{t("رقم", "Amount")}</th>
                  <th>{t("تفصیلات", "View")}</th>
                </tr>
              </thead>

              <tbody>
                {paginatedPurchases.map((item) => (
                  <tr key={item.id}>
                    <td className="latin">{item.date}</td>
                    <td>{item.supplier}</td>
                    <td>{item.product || item.description}</td>
                    <td className="latin">
                      {item.quantity ?? "—"}
                    </td>
                    <td>
                      {item.receivedTo === "warehouse"
                        ? t("گودام", "Warehouse")
                        : t("دکان", "Shop")}
                    </td>
                    <td>{item.batchNo || "—"}</td>
                    <td className="money">
                      {money(item.amount)}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedPurchase(item)}
                      >
                        <Eye size={15} />
                        {t("دیکھیں", "View")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {loading && (
              <div className="empty">
                {t("لوڈ ہو رہا ہے...", "Loading purchases...")}
              </div>
            )}

            {!loading && !filteredPurchases.length && (
              <div className="empty">
                <ClipboardList size={34} />
                <p>
                  {t(
                    "ابھی کوئی خریداری موجود نہیں",
                    "No purchases recorded yet"
                  )}
                </p>
              </div>
            )}
          </div>

          {!loading && filteredPurchases.length > 0 && (
            <div className="pagination">
              <span className="muted">
                {t("دکھایا جا رہا ہے", "Showing")}{" "}
                {startIndex + 1}–
                {Math.min(
                  startIndex + purchasesPerPage,
                  filteredPurchases.length
                )}{" "}
                {t("از", "of")} {filteredPurchases.length}
              </span>

              <div className="pagination-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((page) => page - 1)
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
                    setCurrentPage((page) => page + 1)
                  }
                >
                  {t("اگلا", "Next")}
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </section>

        {selectedPurchase && (
          <div
            className="overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedPurchase(null);
              }
            }}
          >
            <div className="modal">
              <div className="modal-head">
                <h2 className="modal-title">
                  <ClipboardList size={22} />
                  {t("خریداری کی تفصیلات", "Purchase Details")}
                </h2>

                <button
                  type="button"
                  className="btn"
                  onClick={() => setSelectedPurchase(null)}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="two-col">
                <div className="field">
                  <label>{t("تاریخ", "Date")}</label>
                  <strong>{selectedPurchase.date || "—"}</strong>
                </div>

                <div className="field">
                  <label>{t("سپلائر", "Supplier")}</label>
                  <strong>{selectedPurchase.supplier || "—"}</strong>
                </div>
              </div>

              <h3 style={{ marginTop: 20 }}>
                {t("خریدی گئی مصنوعات", "Purchased Products")}
              </h3>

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
                      <th>{t("مقدار", "Quantity")}</th>
                      <th>{t("فی یونٹ لاگت", "Unit Cost")}</th>
                      <th>{t("فی یونٹ فروخت قیمت", "Unit Selling Price")}</th>
                      <th>{t("کل رقم", "Amount")}</th>
                    </tr>
                  </thead>

                  <tbody>
                    {(selectedPurchase.items || []).map((item, index) => (
                      <tr key={index}>
                        <td>{item.product || "—"}</td>
                        <td>{item.quantity ?? "—"}</td>
                        <td>{money(item.unitCost)}</td>
                        <td>{money(item.unitSalePrice)}</td>
                        <td>{money(item.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="two-col" style={{ marginTop: 16 }}>
                <div className="field">
                  <label>{t("وصولی", "Received To")}</label>
                  <strong>
                    {selectedPurchase.receivedTo === "warehouse"
                      ? t("گودام", "Warehouse")
                      : t("دکان", "Shop")}
                  </strong>
                </div>

                <div className="field">
                  <label>{t("بیچ نمبر", "Batch Number")}</label>
                  <strong>{selectedPurchase.batchNo || "—"}</strong>
                </div>

                <div className="field">
                  <label>{t("ایکسپائری تاریخ", "Expiry Date")}</label>
                  <strong>{selectedPurchase.expiryDate || "—"}</strong>
                </div>
              </div>

              <div className="total-row">
                <span>
                  {t("کل خریداری رقم", "Total Purchase Value")}
                </span>
                <strong className="money">
                  {money(selectedPurchase.amount)}
                </strong>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                style={{ width: "100%", marginTop: 16 }}
                onClick={() => setSelectedPurchase(null)}
              >
                {t("بند کریں", "Close")}
              </button>
            </div>
          </div>
        )}
      </main>

      <Footer language={language} />
    </div>
  );
}

function WalletIcon() {
  return (
    <span style={{ fontSize: 24, fontWeight: 700 }}>Rs</span>
  );
}
