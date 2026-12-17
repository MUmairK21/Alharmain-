
import { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Package,
  Pencil,
  X,
  Save,
  ChevronLeft,
  ChevronRight,
  Wallet,
  TrendingUp,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";

import {
  getProducts,
  createProduct,
  updateProduct,
} from "../../services/ProductServices";

const money = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString("en-PK")}`;

const PAGE_SIZE = 10;

export default function ProductsPage({
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language,
  setLanguage,
}) {
  const isUr = language === "ur";
  const t = (urdu, english) => (isUr ? urdu : english);

  const session = JSON.parse(
    localStorage.getItem("khushbo-mahal-session") || "null",
  );

  const shopId = session?.shop?.id;

  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [form, setForm] = useState({
    name: "",
    ur: "",
    category: "",
    shopStock: "",
    warehouseStock: "",
    price: "",
    cost: "",
  });

  // Calculate product statistics
  const totalProducts = products.length;

  const totalPurchaseValue = products.reduce((sum, product) => {
    const totalStock =
      Number(product.shop || 0) + Number(product.warehouse || 0);

    return sum + totalStock * Number(product.cost || 0);
  }, 0);

  const totalSellValue = products.reduce((sum, product) => {
    const totalStock =
      Number(product.shop || 0) + Number(product.warehouse || 0);

    return sum + totalStock * Number(product.price || 0);
  }, 0);

  // Fetch products from Django
  const fetchProducts = async () => {
    if (!shopId) {
      setError("Shop information not found. Please login again.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const data = await getProducts(shopId);

      setProducts(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [shopId]);

  const filteredProducts = products.filter((product) =>
    `${product.name} ${product.ur} ${product.category}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / PAGE_SIZE),
  );

  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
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
      filteredProducts.length,
    );

    return (
      <div className="pagination">
        <div className="muted">
          {t(
            `دکھایا جا رہا ہے ${start}–${end} از ${filteredProducts.length}`,
            `Showing ${start}–${end} of ${filteredProducts.length}`,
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

  const openAddModal = () => {
    setForm({
      name: "",
      ur: "",
      category: "",
      shopStock: "",
      warehouseStock: "",
      price: "",
      cost: "",
    });

    setModal({ type: "add" });
  };

  const openEditModal = (product) => {
    setForm({
      name: product.name || "",
      ur: product.ur || "",
      category: product.category || "",
      shopStock: String(product.shop ?? 0),
      warehouseStock: String(product.warehouse ?? 0),
      price: String(product.price ?? ""),
      cost: String(product.cost ?? ""),
    });

    setModal({ type: "edit", product });
  };

  const updateForm = (field, value) => {
    setForm((oldForm) => ({
      ...oldForm,
      [field]: value,
    }));
  };

  // Create or update product
  const saveProduct = async () => {
    if (
      !form.name.trim() ||
      form.price === "" ||
      Number(form.price) <= 0
    ) {
      return;
    }

    if (!shopId) {
      setError("Shop information not found. Please login again.");
      return;
    }

    const productData = {
      name: form.name.trim(),
      ur: form.ur.trim() || form.name.trim(),
      category: form.category.trim(),
      price: Number(form.price),
      cost: Number(form.cost || 0),
      shop: Number(form.shopStock || 0),
      warehouse: Number(form.warehouseStock || 0),
    };

    try {
      setSaving(true);
      setError("");

      if (modal.type === "edit") {
        await updateProduct(modal.product.id, productData);
      } else {
        await createProduct(productData, shopId);
      }

      await fetchProducts();

      setModal(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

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
            <h1 className="page-title">{t("پروڈکٹس", "Products")}</h1>

            <div className="muted">
              {t(
                "اپنی دکان کی تمام پروڈکٹس دیکھیں اور ان میں ترمیم کریں",
                "View and manage all your shop products",
              )}
            </div>
          </div>
        </div>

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
              placeholder={t("پروڈکٹ تلاش کریں", "Search products")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={openAddModal}
          >
            <Plus size={20} />
            {t("نئی پروڈکٹ", "Add Product")}
          </button>
        </div>

        {error && (
          <div className="badge badge-danger" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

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
                <th>{t("پروڈکٹ", "Product")}</th>
                <th>{t("قسم", "Category")}</th>
                <th>{t("فروخت قیمت", "Sale Price")}</th>
                <th>{t("خرید قیمت", "Cost Price")}</th>
                <th>{t("کل اسٹاک", "Total Stock")}</th>
                <th>{t("عمل", "Action")}</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6">
                    {t("لوڈ ہو رہا ہے...", "Loading products...")}
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <b>
                        {product.emoji || "🧴"} {product.name}
                      </b>

                      <div className="muted">{product.ur}</div>
                    </td>

                    <td>{product.category}</td>

                    <td className="money">{money(product.price)}</td>

                    <td className="money">{money(product.cost)}</td>

                    <td>
                      <b>
                        {Number(product.shop || 0) +
                          Number(product.warehouse || 0)}
                      </b>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEditModal(product)}
                      >
                        <Pencil size={16} />
                        {t("ترمیم", "Edit")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {!loading && filteredProducts.length === 0 && (
            <div className="empty">
              <Package size={38} />

              <div>
                {t("کوئی پروڈکٹ نہیں ملی", "No products found")}
              </div>
            </div>
          )}

          {!loading &&
            renderPagination(currentPage, totalPages, setCurrentPage)}
        </div>

        <div className="muted" style={{ marginTop: 14 }}>
          {t("کل مصنوعات", "Total Products")}: <b>{products.length}</b>
        </div>
      </main>

      <Footer language={language} />

      {/* Add Product Modal */}
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setModal(null);
            }
          }}
        >
          <div className="modal">
            <div className="modal-head">
              <h2 className="modal-title">
                {modal.type === "edit"
                  ? t("پروڈکٹ میں ترمیم", "Edit Product")
                  : t("نئی پروڈکٹ", "Add Product")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModal(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="field">
              <label>{t("پروڈکٹ کا نام", "Product Name")}</label>

              <input
                className="input"
                value={form.name}
                onChange={(e) => updateForm("name", e.target.value)}
                placeholder={t("پروڈکٹ کا نام درج کریں", "Enter product name")}
              />
            </div>

            <div className="field">
              <label>{t("اردو نام", "Urdu Name")}</label>

              <input
                className="input"
                value={form.ur}
                onChange={(e) => updateForm("ur", e.target.value)}
                placeholder={t("اردو نام درج کریں", "Enter Urdu name")}
              />
            </div>

            <div className="field">
              <label>{t("پروڈکٹ کی قسم", "Product Category")}</label>

              <input
                className="input"
                value={form.category}
                onChange={(e) => updateForm("category", e.target.value)}
                placeholder={t(
                  "پروڈکٹ کی قسم درج کریں",
                  "Enter product category",
                )}
              />
            </div>

            <div className="two-col">
              <div className="field">
                <label>{t("دکان کا اسٹاک", "Shop Stock")}</label>

                <input
                  className="input"
                  type="number"
                  min="0"
                  value={form.shopStock}
                  onChange={(e) => updateForm("shopStock", e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="field">
                <label>{t("گودام کا اسٹاک", "Warehouse Stock")}</label>

                <input
                  className="input"
                  type="number"
                  min="0"
                  value={form.warehouseStock}
                  onChange={(e) =>
                    updateForm("warehouseStock", e.target.value)
                  }
                  placeholder="0"
                />
              </div>
            </div>

            {modal.type === "add" &&
              (Number(form.shopStock || 0) > 0 || Number(form.warehouseStock || 0) > 0) && (
                <div className="field">
                  <label>{t("ابتدائی بیچ نمبر", "Opening Batch Number")}</label>
                  <input className="input" value="Batch-1" readOnly />
                  <small className="muted">
                    {t("یہ نمبر سسٹم خود بنائے گا۔", "This number is assigned automatically by the backend.")}
                  </small>
                </div>
              )}

            <div className="two-col">
              <div className="field">
                <label>{t("فروخت قیمت", "Sale Price")}</label>

                <input
                  className="input money"
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(e) => updateForm("price", e.target.value)}
                  placeholder="0"
                />
              </div>

              <div className="field">
                <label>{t("خرید قیمت", "Cost Price")}</label>

                <input
                  className="input money"
                  type="number"
                  min="0"
                  value={form.cost}
                  onChange={(e) => updateForm("cost", e.target.value)}
                  placeholder="0"
                />
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              disabled={
                saving ||
                !form.name.trim() ||
                form.price === "" ||
                Number(form.price) <= 0
              }
              onClick={saveProduct}
            >
              <Save size={19} />
              {saving
                ? t("محفوظ ہو رہا ہے...", "Saving...")
                : t("پروڈکٹ محفوظ کریں", "Save Product")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
