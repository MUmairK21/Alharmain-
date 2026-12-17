
import { useEffect, useState } from "react";
import { ShoppingCart } from "lucide-react";

import Footer from "../../components/layout/Footer";
import Topbar from "../../components/layout/Topbar";

import {
  defaultSummary,
  getDashboardStats,
} from "../../data/dashboardStats";

import { getDashboardMenu } from "../../data/dashboardMenu";
import { getDashboardSummary } from "../../services/DashboardServices";

const formatRs = (amount) =>
  `Rs. ${Math.round(Number(amount || 0)).toLocaleString("en-PK")}`;

export default function Dashboard({
  user = "Ali",
  role = "",
  isOwner = false,
  shopName = "",
  shopId,
  accessToken,
  summary: initialSummary = defaultSummary,
  onNavigate = () => {},
  onLogout = () => {},
  language,
  setLanguage,
}) {
  const [summary, setSummary] = useState(initialSummary);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const isUr = language === "ur";

  const t = (urdu, english) => (isUr ? urdu : english);

  const userName =
    typeof user === "string" ? user : user?.name || "User";

  const ownerAccess =
    isOwner || String(role).trim().toLowerCase() === "owner";

  useEffect(() => {
    if (!ownerAccess || !accessToken) {
      setSummary(initialSummary || defaultSummary);
      setLoading(false);
      return;
    }

    let active = true;

    const loadDashboard = async () => {
      try {
        setLoading(true);
        setError("");

        const data = await getDashboardSummary(accessToken);

        if (active) {
          setSummary({
            ...defaultSummary,
            ...data,
          });
        }
      } catch (err) {
        if (active) {
          console.error("Dashboard statistics error:", err);
          setError(
            err.message || "Could not load dashboard statistics."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDashboard();

    return () => {
      active = false;
    };
  }, [ownerAccess, accessToken, shopId]);

  const handleLanguageChange = (newLanguage) => {
    if (
      (newLanguage === "ur" || newLanguage === "en") &&
      setLanguage
    ) {
      setLanguage(newLanguage);
    }
  };

  const stats = getDashboardStats(summary, language);
  const tiles = getDashboardMenu(t, summary, ownerAccess);

  return (
    <div className="app-shell" dir={isUr ? "rtl" : "ltr"}>
      <Topbar
        user={user}
        language={language}
        onLanguageChange={handleLanguageChange}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="page">
        <div className="page-head">
          <div>
            <h1 className="page-title">
              {t("ڈیش بورڈ", "Dashboard")}
            </h1>

            <p className="muted">
              {t("خوش آمدید", "Welcome back")}, {userName}
            </p>

            <p className="muted">
              {shopName ||
                t("دکان کا نام دستیاب نہیں", "Shop name unavailable")}
            </p>
          </div>
        </div>

        {ownerAccess && (
          <>
            {error && (
              <p
                className="muted"
                role="alert"
                style={{ color: "#dc2626", marginBottom: 12 }}
              >
                {error}
              </p>
            )}

            <section className="stats">
              {stats.map((item) => {
                const Icon = item.icon;

                return (
                  <div className="stat" key={item.id}>
                    <div className="stat-icon">
                      <Icon size={26} />
                    </div>

                    <div>
                      <div className="stat-label">{item.label}</div>

                      <div className="stat-value money">
                        {loading ? "..." : formatRs(item.value)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}

        <section style={{ marginBottom: 24 }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onNavigate("sell")}
            style={{
              width: "100%",
              minHeight: 100,
              fontSize: 30,
              borderRadius: 18,
              justifyContent: "center",
            }}
          >
            <ShoppingCart size={32} />
            {t("فروخت شروع کریں", "START SELLING")}
          </button>
        </section>

        <section>
          <div className="page-head">
            <h2 style={{ fontSize: 26, margin: 0 }}>
              {t("فوری رسائی", "Quick Access")}
            </h2>
          </div>

          <div className="tile-grid">
            {tiles.map((item) => {
              const Icon = item.icon;

              return (
                <button
                  type="button"
                  className="tile"
                  key={item.page}
                  onClick={() => onNavigate(item.page)}
                >
                  <div className="tile-icon">
                    <Icon size={30} />
                  </div>

                  <div style={{ flex: 1 }}>
                    <div className="tile-label">{item.label}</div>

                    <div className="tile-sub">{item.subtitle}</div>

                    {item.badge > 0 && (
                      <span
                        className="badge badge-low"
                        style={{ marginTop: 7 }}
                      >
                        {item.badge} {t("الرٹس", "alerts")}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      <Footer language={language} />
    </div>
  );
}
