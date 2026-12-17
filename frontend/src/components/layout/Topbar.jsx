import { useState } from "react";
import {
  Languages,
  Home,
  UserRound,
  ChevronDown,
  LogOut,
  X,
} from "lucide-react";

function Topbar({
  user = "Ali",
  language = "ur",
  onLanguageChange = () => {},
  onNavigate = () => {},
  onLogout = () => {},
}) {
  const [showUserMenu, setShowUserMenu] = useState(false);

  const isUr = language === "ur";
  const userName = typeof user === "string" ? user : user?.name || "User";

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">ع</div>
          <span>Al Harmain Khushbo Mahal</span>
        </div>

        <div className="top-actions">
          <button
            type="button"
            className="top-btn"
            onClick={() => onLanguageChange(isUr ? "en" : "ur")}
          >
            <Languages size={17} />
            {isUr ? "اردو | English" : "English | اردو"}
          </button>

          <button
            type="button"
            className="top-btn"
            onClick={() => onNavigate("home")}
          >
            <Home size={17} />
            {isUr ? "ہوم" : "Home"}
          </button>

          <button
            type="button"
            className="top-btn"
            onClick={() => setShowUserMenu(true)}
          >
            <UserRound size={17} />
            {userName}
            <ChevronDown size={15} />
          </button>
        </div>
      </header>

      {showUserMenu && (
        <div className="overlay" onClick={() => setShowUserMenu(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h2 className="modal-title">
                {isUr ? "موجودہ صارف" : "Current user"}
              </h2>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowUserMenu(false)}
              >
                <X size={18} />
              </button>
            </div>

            <p>
              {isUr ? "موجودہ صارف" : "Current user"}: <b>{userName}</b>
            </p>

            <button
              type="button"
              className="btn btn-danger"
              style={{ width: "100%" }}
              onClick={() => {
                setShowUserMenu(false);
                onLogout();
              }}
            >
              <LogOut size={18} />
              {isUr ? "لاگ آؤٹ" : "Log out"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default Topbar;
