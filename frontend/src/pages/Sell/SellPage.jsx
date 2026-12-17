
import { useEffect, useState } from "react";
import {
  Check,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import { getProducts } from "../../services/ProductServices";
import { getCustomers } from "../../services/CustomerServices";
import { getStockBatches } from "../../services/StockServices";
import {
  createSale,
  getNextBillNumber,
} from "../../services/SalesServices";

const money = (amount) => `Rs. ${Number(amount || 0).toLocaleString("en-PK")}`;

export default function SellPage({
  user = "Ali",
  shopId,
  onNavigate = () => {},
  onLogout = () => {},
  onSaleComplete = () => {},
  language,
  setLanguage,
}) {
  const isUr = language === "ur";
  const t = (urdu, english) => (isUr ? urdu : english);

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [cart, setCart] = useState([]);

  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");

  const [modal, setModal] = useState(null);
  const [payment, setPayment] = useState("Cash");
  const [amount, setAmount] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [saving, setSaving] = useState(false);
  const [nextBillNumber, setNextBillNumber] = useState("");
  const [loadingBatches, setLoadingBatches] = useState([]);

  // Load products and customers
  useEffect(() => {
    if (!shopId) {
      setProducts([]);
      setCustomers([]);
      return;
    }

    let isMounted = true;

    const loadData = async () => {
      try {
        const [productsData, customersData] = await Promise.all([
          getProducts(shopId),
          getCustomers(shopId),
        ]);

        if (!isMounted) return;

        const productList = Array.isArray(productsData)
          ? productsData
          : productsData.results || productsData.products || [];

        const customerList = Array.isArray(customersData)
          ? customersData
          : customersData.results || customersData.customers || [];

        setProducts(
          productList.map((product) => ({
            ...product,
            id: product.id,
            name: product.name_en || product.name || "",
            ur: product.name_ur || product.ur || "",
            category: product.category || "",
            price: Number(product.sale_price ?? product.price ?? 0),
            shop: Number(product.shop_stock ?? product.shop ?? 0),
            emoji: product.emoji || "🧴",
          })),
        );

        setCustomers(
          customerList.map((customer) => ({
            ...customer,
            id: customer.id,
            name: customer.name,
            balance: Number(customer.balance || 0),
          })),
        );
      } catch (error) {
        console.error("Failed to load Sell Page data:", error);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [shopId]);

  // Load next bill number
  useEffect(() => {
    if (!shopId) {
      setNextBillNumber("");
      return;
    }

    let isMounted = true;

    const loadNextBillNumber = async () => {
      try {
        const data = await getNextBillNumber(shopId);

        if (isMounted) {
          setNextBillNumber(data.bill_number || "");
        }
      } catch (error) {
        console.error("Failed to load next bill number:", error);
      }
    };

    loadNextBillNumber();

    return () => {
      isMounted = false;
    };
  }, [shopId]);

  const categories = [
    "All",
    ...Object.entries(
      products.reduce((counts, product) => {
        const name = product.category?.trim();

        if (name) {
          counts[name] = (counts[name] || 0) + 1;
        }

        return counts;
      }, {}),
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name),
  ];

  const total = cart.reduce(
    (sum, item) => sum + item.qty * item.price,
    0,
  );

  const filteredProducts = products.filter(
    (product) =>
      (category === "All" || product.category === category) &&
      `${product.name} ${product.ur}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );

  // Normalize batches returned by the backend
  const normalizeBatches = (data, productPrice = 0) => {
    const batchList = Array.isArray(data)
      ? data
      : data.results || data.batches || [];

    return batchList
      .map((batch) => {
        const qtyRemaining = Number(
          batch.qtyRemaining ??
          batch.qty_remaining ??
          batch.qty ??
          0
        );

        const batchSalePrice = Number(
          batch.salePrice ?? batch.sale_price ?? 0
        );

        return {
          id: batch.id,
          batchNo:
            batch.batchNo?.trim() ||
            batch.batch_no?.trim() ||
            "General Stock",
          qtyRemaining,
          costPrice: Number(
            batch.costPrice ?? batch.cost_price ?? 0
          ),
          salePrice:
            batchSalePrice > 0 ? batchSalePrice : productPrice,
          createdAt: batch.createdAt ?? batch.created_at ?? null,
        };
      })
      .filter((batch) => batch.qtyRemaining > 0)
      .sort((a, b) => {
        if (!a.createdAt || !b.createdAt) return 0;

        return new Date(a.createdAt) - new Date(b.createdAt);
      });
  };

  // Add product using its oldest available batch automatically
  const addCart = async (product) => {
    if (product.shop <= 0) return;

    const existing = cart.find((item) => item.id === product.id);

    if (existing) {
      if (existing.qty >= existing.batchQty) {
        alert(
          t(
            "منتخب بیچ میں مزید اسٹاک موجود نہیں ہے۔",
            "No more stock is available in the selected batch.",
          ),
        );
        return;
      }

      setCart((oldCart) =>
        oldCart.map((item) =>
          item.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item,
        ),
      );

      return;
    }

    if (loadingBatches.includes(product.id)) return;

    try {
      setLoadingBatches((old) => [...old, product.id]);

      const batchesData = await getStockBatches(
        shopId,
        product.id,
        "shop",
      );

      const batches = normalizeBatches(batchesData, product.price);

      if (!batches.length) {
        alert(
          t(
            "اس پروڈکٹ کا کوئی دستیاب بیچ موجود نہیں ہے۔",
            "No available batches found for this product.",
          ),
        );
        return;
      }

      const selectedBatch = batches[0];

      setCart((oldCart) => {
        if (oldCart.some((item) => item.id === product.id)) {
          return oldCart;
        }

        return [
          ...oldCart,
          {
            ...product,
            qty: 1,
            batches,
            batchId: selectedBatch.id,
            batchNo: selectedBatch.batchNo,
            batchQty: selectedBatch.qtyRemaining,
            price: selectedBatch.salePrice,
            costPrice: selectedBatch.costPrice,
          },
        ];
      });
    } catch (error) {
      console.error("Failed to load product batches:", error);
      alert(error.message || "Failed to load product batches.");
    } finally {
      setLoadingBatches((old) =>
        old.filter((id) => id !== product.id),
      );
    }
  };

  // Manually change selected batch and its prices
  const changeBatch = (productId, batchId) => {
    const item = cart.find((cartItem) => cartItem.id === productId);

    if (!item) return;

    const selectedBatch = item.batches.find(
      (batch) => String(batch.id) === String(batchId),
    );

    if (!selectedBatch) return;

    if (item.qty > selectedBatch.qtyRemaining) {
      alert(
        t(
          `اس بیچ میں صرف ${selectedBatch.qtyRemaining} مقدار دستیاب ہے۔`,
          `Only ${selectedBatch.qtyRemaining} quantity is available in this batch.`,
        ),
      );
      return;
    }

    setCart((oldCart) =>
      oldCart.map((cartItem) =>
        cartItem.id === productId
          ? {
              ...cartItem,
              batchId: selectedBatch.id,
              batchNo: selectedBatch.batchNo,
              batchQty: selectedBatch.qtyRemaining,
              price: selectedBatch.salePrice,
              costPrice: selectedBatch.costPrice,
            }
          : cartItem,
      ),
    );
  };

  const qtyChange = (id, delta) => {
    setCart((oldCart) =>
      oldCart
        .map((item) => {
          if (item.id !== id) return item;

          return {
            ...item,
            qty: Math.max(
              0,
              Math.min(item.qty + delta, item.batchQty),
            ),
          };
        })
        .filter((item) => item.qty > 0),
    );
  };

  const clearCart = () => {
    setCart([]);
  };

  const openCheckout = () => {
    setPayment("Cash");
    setAmount(String(total));
    setSelectedCustomer(null);
    setModal("checkout");
  };

  // Change payment method
  const changePaymentMethod = (method) => {
    setPayment(method);

    if (method === "Udhaar") {
      setAmount("0");
    } else if (Number(amount) === 0) {
      setAmount(String(total));
    }
  };

  // Save sale
  const saveSale = async () => {
    if (!cart.length || saving || !shopId) return;

    const received = payment === "Udhaar"
      ? 0
      : Number(amount === "" ? 0 : amount);

    if (
      !Number.isFinite(received) ||
      received < 0 ||
      received > total
    ) {
      alert(
        t(
          "وصول شدہ رقم صفر اور کل بل کے درمیان ہونی چاہیے۔",
          "Received amount must be between zero and the bill total.",
        ),
      );
      return;
    }

    if ((payment === "Udhaar" || received < total) && !selectedCustomer) {
      alert("Please select a customer.");
      return;
    }

    const paid = received;

    const saleData = {
      shop_id: shopId,
      customer_id: selectedCustomer?.id || null,
      payment_method: payment.toLowerCase(),
      paid,
      discount: 0,
      items: cart.map((item) => ({
        id: item.id,
        qty: item.qty,
        batch_id: item.batchId,
      })),
    };

    try {
      setSaving(true);

      const response = await createSale(saleData);

      const savedBillNumber =
        response.bill_number ||
        `${response.bill_year}-${response.bill_month}-${response.bill_no}`;

      const sale = {
        id: response.id ?? response.bill_no,
        billNumber: savedBillNumber,
        date: response.created_at
          ? response.created_at.slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        customer: response.customer_name || selectedCustomer?.name || "Walk-in",
        customerId: response.customer ?? selectedCustomer?.id ?? null,
        items: cart.map(({ id, name, qty, price }) => ({
          id,
          name,
          qty,
          price,
        })),
        total: Number(response.total ?? total),
        paid: Number(response.paid ?? paid),
        remaining: Number(
          response.balance_due ??
          (Number(response.total ?? total) - Number(response.paid ?? paid))
        ),
        payment: response.payment_method || payment,
      };

      // Refresh products, customers and next bill number
      try {
        const [productsData, customersData, nextBillData] =
          await Promise.all([
            getProducts(shopId),
            getCustomers(shopId),
            getNextBillNumber(shopId),
          ]);

        const productList = Array.isArray(productsData)
          ? productsData
          : productsData.results || productsData.products || [];

        const customerList = Array.isArray(customersData)
          ? customersData
          : customersData.results || customersData.customers || [];

        setProducts(
          productList.map((product) => ({
            ...product,
            id: product.id,
            name: product.name_en || product.name || "",
            ur: product.name_ur || product.ur || "",
            category: product.category || "",
            price: Number(product.sale_price ?? product.price ?? 0),
            shop: Number(product.shop_stock ?? product.shop ?? 0),
            emoji: product.emoji || "🧴",
          })),
        );

        setCustomers(
          customerList.map((customer) => ({
            ...customer,
            id: customer.id,
            name: customer.name,
            balance: Number(customer.balance || 0),
          })),
        );

        setNextBillNumber(nextBillData.bill_number || "");
      } catch (refreshError) {
        console.error(
          "Sale saved, but refreshing data failed:",
          refreshError,
        );
      }

      onSaleComplete(sale);

      setCart([]);
      setModal({ type: "success", sale });
    } catch (error) {
      console.error("Failed to save sale:", error);
      alert(error.message || "Failed to save sale. Please try again.");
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
            <h1 className="page-title">{t("فروخت", "Sell")}</h1>

            <div className="muted">
              {t(
                "پروڈکٹ پر ٹیپ کریں، بل میں شامل ہو جائے گا",
                "Tap a product to add it to the bill",
              )}
            </div>
          </div>
        </div>

        <div className="sell-layout">
          <section>
            <div className="toolbar">
              {categories.map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`chip ${category === item ? "active" : ""}`}
                  onClick={() => setCategory(item)}
                >
                  {item === "All" ? t("تمام", "All") : item}
                </button>
              ))}

              <div style={{ flex: "1 1 170px" }}>
                <input
                  className="input"
                  placeholder={t("پروڈکٹ تلاش کریں", "Find product")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="product-grid">
              {filteredProducts.map((product) => {
                const cartItem = cart.find(
                  (item) => item.id === product.id,
                );

                const isLoading = loadingBatches.includes(product.id);

                return (
                  <button
                    type="button"
                    key={product.id}
                    className="product-card"
                    disabled={product.shop <= 0 || isLoading}
                    onClick={() => addCart(product)}
                  >
                    <span className="product-emoji">{product.emoji}</span>

                    <div className="product-name">{product.name}</div>

                    <div className="muted" style={{ fontSize: 14 }}>
                      {product.ur}
                    </div>

                    <div className="product-price money">
                      {money(product.price)}
                    </div>

                    <div className="muted" style={{ fontSize: 13 }}>
                      {t("دکان میں", "Shop")}: {product.shop}
                    </div>

                    {isLoading && (
                      <div className="muted" style={{ fontSize: 12 }}>
                        {t("بیچ لوڈ ہو رہا ہے...", "Loading batches...")}
                      </div>
                    )}

                    {cartItem && (
                      <span className="count">{cartItem.qty}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="panel cart-panel">
            <div className="page-head" style={{ marginBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: 24 }}>
                {t("بل", "Bill")} #{nextBillNumber || "..."}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={clearCart}
                disabled={!cart.length}
              >
                <Trash2 size={16} />
                {t("صاف", "Clear")}
              </button>
            </div>

            {cart.length ? (
              cart.map((item) => (
                <div className="cart-line" key={item.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <b>{item.name}</b>

                    <div className="muted money">
                      {money(item.price)} × {item.qty}
                    </div>

                    <div className="field" style={{ marginTop: 8 }}>
                      <label>
                        {t("بیچ منتخب کریں", "Select Batch")}
                      </label>

                      <select
                        className="input"
                        value={item.batchId}
                        onChange={(e) =>
                          changeBatch(item.id, e.target.value)
                        }
                      >
                        {item.batches.map((batch) => (
                          <option key={batch.id} value={batch.id}>
                            {batch.batchNo} | {t("اسٹاک", "Stock")}:{" "}
                            {batch.qtyRemaining} | {money(batch.salePrice)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="muted" style={{ fontSize: 12 }}>
                      {t("خرید قیمت", "Cost Price")}:{" "}
                      {money(item.costPrice)}
                    </div>
                  </div>

                  <div style={{ textAlign: "end" }}>
                    <b className="money">
                      {money(item.price * item.qty)}
                    </b>

                    <div
                      className="stepper"
                      style={{
                        justifyContent: "end",
                        marginTop: 6,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => qtyChange(item.id, -1)}
                        className="flex text-center justify-center items-center"
                      >
                        <Minus size={16} />
                      </button>

                      <b className="latin">{item.qty}</b>

                      <button
                        type="button"
                        onClick={() => qtyChange(item.id, 1)}
                        className="flex text-center justify-center items-center"
                        disabled={item.qty >= item.batchQty}
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    <div className="muted" style={{ fontSize: 12 }}>
                      {t("بیچ میں", "Batch")}: {item.batchQty}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty">
                <ShoppingCart size={38} />

                <div>
                  {t("بل میں ابھی کوئی چیز نہیں", "Your bill is empty")}
                </div>
              </div>
            )}

            <div className="total-row">
              <b>{t("کل رقم", "TOTAL")}</b>

              <strong className="money total-amount">
                {money(total)}
              </strong>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{
                width: "100%",
                height: 68,
                fontSize: 23,
              }}
              disabled={!cart.length}
              onClick={openCheckout}
            >
              <Wallet size={24} />
              {t("ادائیگی کریں", "PAY NOW")}
            </button>
          </section>
        </div>
      </main>

      <Footer language={language} />

      {/* Checkout Modal */}
      {modal === "checkout" && (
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
                {t("ادائیگی", "Payment")}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModal(null)}
              >
                <X />
              </button>
            </div>

            <div
              className="panel"
              style={{
                textAlign: "center",
                marginBottom: 15,
              }}
            >
              <div className="muted">
                {t("کل ادا کریں", "Total to pay")}
              </div>

              <div className="money total-amount">
                {money(total)}
              </div>
            </div>

            <div className="toolbar">
              {["Cash", "Bank", "Udhaar"].map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`chip ${payment === item ? "active" : ""}`}
                  onClick={() => changePaymentMethod(item)}
                >
                  {item === "Cash"
                    ? t("نقد", "Cash")
                    : item === "Bank"
                      ? t("بینک", "Bank")
                      : t("ادھار", "Udhaar")}
                </button>
              ))}
            </div>

            {/* Customer selection is always available */}
            <div className="field">
              <label>
                {t("گاہک منتخب کریں", "Choose customer")}
                {payment !== "Udhaar" && Number(amount || 0) >= total
                  ? ` (${t("اختیاری", "Optional")})`
                  : ""}
              </label>

              <select
                className="input"
                value={selectedCustomer?.id || ""}
                onChange={(e) =>
                  setSelectedCustomer(
                    customers.find(
                      (customer) =>
                        String(customer.id) === e.target.value,
                    ) || null,
                  )
                }
              >
                <option value="">
                  {t("گاہک منتخب کریں", "Select customer")}
                </option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name} — {money(customer.balance)}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>
                {t("وصول شدہ رقم", "Amount received")}
              </label>

              <input
                className="input money"
                type="number"
                min="0"
                max={total}
                value={amount}
                disabled={payment === "Udhaar"}
                onChange={(e) => setAmount(e.target.value)}
              />

              {payment === "Udhaar" && (
                <p className="muted">
                  {t(
                    "ادھار منتخب ہونے پر وصول شدہ رقم صفر ہوگی۔",
                    "Received amount is zero for a full Udhaar sale.",
                  )}
                </p>
              )}
            </div>

            {payment !== "Udhaar" && (
              <div className="toolbar">
                {[100, 500, 1000, 5000].map((value) => (
                  <button
                    type="button"
                    className="chip"
                    key={value}
                    onClick={() =>
                      setAmount(String(Math.min(value, total)))
                    }
                  >
                    {Math.min(value, total).toLocaleString("en-PK")}
                  </button>
                ))}

                <button
                  type="button"
                  className="chip"
                  onClick={() => setAmount(String(total))}
                >
                  {t("مکمل", "Exact")}
                </button>
              </div>
            )}

            {Number(amount || 0) < total && (
              <p className="badge badge-low">
                {t(
                  `باقی رقم ${money(total - Number(amount || 0))} ادھار میں شامل ہوگی`,
                  `Remaining ${money(total - Number(amount || 0))} will be added to Udhaar`,
                )}
              </p>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: "100%" }}
              onClick={saveSale}
              disabled={saving}
            >
              <Check />
              {saving
                ? t("محفوظ ہو رہا ہے...", "Saving...")
                : t("بل محفوظ کریں", "Save Bill")}
            </button>
          </div>
        </div>
      )}

      {/* Sale Completed Modal */}
      {modal?.type === "success" && (
        <div className="overlay">
          <div className="modal">
            <div className="success-screen">
              <div className="success-icon">
                <Check size={48} />
              </div>

              <h2>{t("بل محفوظ ہو گیا!", "Bill saved!")}</h2>

              <div className="money total-amount">
                {money(modal.sale.total)}
              </div>

              <p>Bill #{modal.sale.billNumber}</p>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => window.print()}
              >
                {t("پرنٹ کریں", "Print")}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginInlineStart: 8 }}
                onClick={() => setModal(null)}
              >
                {t("نئی فروخت", "New Sale")}
              </button>
            </div>

            <div className="receipt">
              <h2>Al Harmain Khushbo Mahal</h2>
              <hr />
              <p>Bill #{modal.sale.billNumber}</p>
              <p>{modal.sale.date}</p>
              <hr />

              {modal.sale.items.map((item) => (
                <p key={item.id}>
                  {item.name} × {item.qty} —{" "}
                  {money(item.qty * item.price)}
                </p>
              ))}

              <hr />

              <h3 style={{ textAlign: "end" }}>
                TOTAL: {money(modal.sale.total)}
              </h3>

              <p style={{ textAlign: "end" }}>
                PAID: {money(modal.sale.paid)}
              </p>

              <p style={{ textAlign: "end" }}>
                REMAINING: {money(modal.sale.remaining)}
              </p>

              <hr />

              <p>{modal.sale.payment}</p>
              <p>Thank you, visit again</p>
              <p>شکریہ، دوبارہ تشریف لائیں</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
