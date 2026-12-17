
import React, { useEffect, useState } from "react";
import { LockKeyhole, ArrowRight, KeyRound, X, ShieldCheck } from "lucide-react";

import Button from "../../components/ui/Button";
import LanguageSwitch from "../../components/languageswitch/LanguageSwitch";
import PinPad from "../../components/pinpad/PinPad";
import UserCard from "../../components/login/UserCard";

import { getLoginUsers, loginUser, forgotPin } from "../../services/AuthServices";

export default function LoginPage({ onLogin }) {
  const [language, setLanguage] = useState("ur");
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [usersLoading, setUsersLoading] = useState(true);

  const [showForgotPin, setShowForgotPin] = useState(false);
  const [recoveryPhone, setRecoveryPhone] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [newRecoveryCode, setNewRecoveryCode] = useState("");

  const isUrdu = language === "ur";

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isUrdu ? "rtl" : "ltr";
  }, [language, isUrdu]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        setUsersLoading(true);
        const data = await getLoginUsers();
        setUsers(data);
      } catch (err) {
        setError(err.message || "Unable to load users.");
      } finally {
        setUsersLoading(false);
      }
    };

    fetchUsers();
  }, []);

  const handleLogin = async () => {
    setError("");

    if (!selectedUser) {
      setError(
        isUrdu ? "پہلے اپنا نام منتخب کریں" : "Please select your name first"
      );
      return;
    }

    if (pin.length < 4) {
      setError(
        isUrdu
          ? "کم از کم 4 ہندسوں کا پن درج کریں"
          : "Enter at least 4 PIN digits"
      );
      return;
    }

    try {
      setLoading(true);

      const data = await loginUser(selectedUser.id, pin);

      if (onLogin) {
        onLogin({
          ...data,
          userId: data.user.id,
        });
      }
    } catch (err) {
      setError(err.message || "Login failed. Please try again.");
      setPin("");
    } finally {
      setLoading(false);
    }
  };

  const handleUserSelect = (user) => {
    setSelectedUser(user);
    setPin("");
    setError("");
  };

  const closeRecoveryModal = () => {
    if (recoveryLoading) return;

    setShowForgotPin(false);
    setRecoveryPhone("");
    setRecoveryCode("");
    setNewPin("");
    setConfirmPin("");
    setRecoveryError("");
    setNewRecoveryCode("");
  };

  const handleForgotPin = async (event) => {
    event.preventDefault();
    setRecoveryError("");

    if (!recoveryPhone.trim() || !recoveryCode.trim()) {
      setRecoveryError(
        isUrdu
          ? "فون نمبر اور ریکوری کوڈ درج کریں"
          : "Enter your phone number and recovery code."
      );
      return;
    }

    if (!/^\d{4,6}$/.test(newPin)) {
      setRecoveryError(
        isUrdu
          ? "نیا پن 4 سے 6 ہندسوں پر مشتمل ہونا چاہیے"
          : "New PIN must contain 4 to 6 digits."
      );
      return;
    }

    if (newPin !== confirmPin) {
      setRecoveryError(
        isUrdu ? "دونوں پن کوڈ ایک جیسے نہیں ہیں" : "PINs do not match."
      );
      return;
    }

    try {
      setRecoveryLoading(true);

      const data = await forgotPin(
        recoveryPhone.trim(),
        recoveryCode.trim(),
        newPin
      );

      setNewRecoveryCode(data.recovery_code || "");
      setNewPin("");
      setConfirmPin("");
    } catch (err) {
      setRecoveryError(
        err.message || "Unable to reset PIN. Please try again."
      );
    } finally {
      setRecoveryLoading(false);
    }
  };

  const inputStyle = {
    width: "100%",
    minHeight: "56px",
    padding: "12px 15px",
    border: "1px solid var(--color-line)",
    borderRadius: "12px",
    background: "white",
    color: "var(--color-ink)",
    outlineColor: "var(--color-gold-500)",
    fontSize: "18px",
  };

  const labelStyle = {
    display: "block",
    fontWeight: 700,
    fontSize: "17px",
    marginBottom: "6px",
    color: "var(--color-ink)",
  };

  return (
    <main className="login-wrap" dir={isUrdu ? "rtl" : "ltr"}>
      <div
        className="top-actions"
        style={{
          position: "absolute",
          top: "20px",
          insetInlineEnd: "24px",
        }}
      >
        <LanguageSwitch
          language={language}
          onChange={(nextLanguage) => {
            setLanguage(nextLanguage);
            setError("");
            setRecoveryError("");
          }}
        />
      </div>

      <section className="login-card">
        <div className="brand-mark">ع</div>

        <h1
          style={{
            fontSize: "32px",
            fontWeight: 700,
            margin: "12px 0 0",
            color: "var(--color-brand-700)",
          }}
        >
          الحرمین خوشبو محل
        </h1>

        <p
          className="muted latin"
          style={{ fontSize: "18px", margin: "4px 0 18px" }}
        >
          Al Harmain Khushbo Mahal
        </p>

        <div
          style={{
            height: "1px",
            background: "var(--color-line)",
            margin: "18px 0",
          }}
        />

        <h2 style={{ fontSize: "26px", fontWeight: 700, margin: "0 0 4px" }}>
          {isUrdu ? "آپ کون ہیں؟" : "Who are you?"}
        </h2>

        <p className="muted" style={{ margin: 0, fontSize: "17px" }}>
          {isUrdu
            ? "جاری رکھنے کے لیے اپنا نام منتخب کریں"
            : "Select your name to continue"}
        </p>

        <div className="login-users">
          {usersLoading ? (
            <p className="muted">
              {isUrdu ? "صارفین لوڈ ہو رہے ہیں..." : "Loading users..."}
            </p>
          ) : users.length > 0 ? (
            users.map((user) => (
              <UserCard
                key={user.id}
                user={user}
                selected={selectedUser?.id === user.id}
                onClick={() => handleUserSelect(user)}
              />
            ))
          ) : (
            <p className="muted">
              {isUrdu
                ? "کوئی صارف رجسٹرڈ نہیں ہے"
                : "No registered users found"}
            </p>
          )}
        </div>

        <div style={{ marginTop: "20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              fontWeight: 700,
              marginBottom: "8px",
            }}
          >
            <LockKeyhole size={20} />
            <span>{isUrdu ? "اپنا پن کوڈ درج کریں" : "Enter your PIN"}</span>
          </div>

          <PinPad
            pin={pin}
            onChange={(value) => {
              setPin(value);
              setError("");
            }}
            maxLength={6}
          />
        </div>

        {error && (
          <p
            role="alert"
            style={{
              color: "var(--color-danger-600)",
              fontSize: "16px",
              fontWeight: 700,
              margin: "12px 0",
            }}
          >
            {error}
          </p>
        )}

        <Button
          variant="primary"
          className="login-submit mt-4"
          onClick={handleLogin}
          disabled={!selectedUser || pin.length < 4 || loading || usersLoading}
        >
          {loading
            ? isUrdu
              ? "لاگ ان ہو رہا ہے..."
              : "Logging in..."
            : isUrdu
              ? "داخل ہوں"
              : "Login"}
          <ArrowRight size={20} />
        </Button>

        <button
          type="button"
          onClick={() => {
            setShowForgotPin(true);
            setRecoveryError("");
          }}
          style={{
            marginTop: "16px",
            border: 0,
            background: "transparent",
            color: "var(--color-brand-600)",
            fontWeight: 700,
            fontSize: "17px",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
          }}
        >
          <KeyRound size={18} />
          {isUrdu ? "پن کوڈ بھول گئے؟" : "Forgot PIN?"}
        </button>
      </section>

      <p className="footer-note" style={{ color: "white" }}>
        {isUrdu ? "خوش آمدید" : "Welcome to Al Harmain Khushbo Mahal"}
      </p>

      {showForgotPin && (
        <div
          onClick={closeRecoveryModal}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "#00000080",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            overflowY: "auto",
          }}
        >
          <section
            onClick={(event) => event.stopPropagation()}
            dir={isUrdu ? "rtl" : "ltr"}
            style={{
              width: "100%",
              maxWidth: "480px",
              background: "var(--color-paper)",
              border: "1px solid var(--color-line)",
              borderRadius: "20px",
              padding: "26px",
              boxShadow: "0 15px 50px #00000030",
              position: "relative",
              margin: "auto",
            }}
          >
            <button
              type="button"
              onClick={closeRecoveryModal}
              disabled={recoveryLoading}
              aria-label="Close"
              style={{
                position: "absolute",
                top: "16px",
                insetInlineEnd: "16px",
                width: "42px",
                height: "42px",
                borderRadius: "10px",
                border: "1px solid var(--color-line)",
                background: "white",
                color: "var(--color-ink)",
                display: "grid",
                placeItems: "center",
              }}
            >
              <X size={21} />
            </button>

            <div
              style={{
                width: "62px",
                height: "62px",
                borderRadius: "18px",
                background: "var(--color-gold-100)",
                color: "var(--color-brand-700)",
                display: "grid",
                placeItems: "center",
                margin: "0 auto 14px",
              }}
            >
              {newRecoveryCode ? (
                <ShieldCheck size={32} />
              ) : (
                <KeyRound size={32} />
              )}
            </div>

            <h2
              style={{
                textAlign: "center",
                color: "var(--color-brand-700)",
                fontSize: "26px",
                fontWeight: 700,
                margin: "0 0 5px",
              }}
            >
              {newRecoveryCode
                ? isUrdu
                  ? "پن کوڈ تبدیل ہو گیا"
                  : "PIN Reset Successful"
                : isUrdu
                  ? "پن کوڈ بھول گئے؟"
                  : "Recover Your PIN"}
            </h2>

            <p
              className="muted"
              style={{
                textAlign: "center",
                fontSize: "16px",
                margin: "0 0 22px",
              }}
            >
              {newRecoveryCode
                ? isUrdu
                  ? "اپنا نیا ریکوری کوڈ محفوظ کر لیں"
                  : "Save your new recovery code safely."
                : isUrdu
                  ? "اپنا فون نمبر اور ریکوری کوڈ درج کریں"
                  : "Verify your account and create a new PIN."}
            </p>

            {newRecoveryCode ? (
              <div>
                <div
                  style={{
                    padding: "18px",
                    borderRadius: "14px",
                    background: "var(--color-brand-50)",
                    border: "1px solid var(--color-brand-600)",
                    textAlign: "center",
                    marginBottom: "18px",
                  }}
                >
                  <p
                    style={{
                      fontSize: "15px",
                      fontWeight: 700,
                      color: "var(--color-brand-700)",
                      margin: "0 0 8px",
                    }}
                  >
                    {isUrdu ? "آپ کا نیا ریکوری کوڈ" : "Your New Recovery Code"}
                  </p>
                  <p
                    className="latin"
                    style={{
                      fontSize: "23px",
                      fontWeight: 700,
                      letterSpacing: "2px",
                      color: "var(--color-brand-700)",
                      margin: 0,
                      overflowWrap: "anywhere",
                    }}
                  >
                    {newRecoveryCode}
                  </p>
                </div>

                <p
                  style={{
                    color: "var(--color-danger-600)",
                    fontSize: "15px",
                    fontWeight: 700,
                    textAlign: "center",
                    marginBottom: "18px",
                  }}
                >
                  {isUrdu
                    ? "اس کوڈ کو محفوظ رکھیں۔ پرانا ریکوری کوڈ اب کام نہیں کرے گا۔"
                    : "Keep this code safe. Your previous recovery code is no longer valid."}
                </p>

                <button
                  type="button"
                  onClick={closeRecoveryModal}
                  className="btn btn-primary"
                  style={{ width: "100%", minHeight: "60px" }}
                >
                  {isUrdu ? "مکمل" : "Done"}
                </button>
              </div>
            ) : (
              <form onSubmit={handleForgotPin}>
                <div className="field">
                  <label style={labelStyle}>
                    {isUrdu ? "رجسٹرڈ فون نمبر" : "Registered Phone Number"}
                  </label>
                  <input
                    style={inputStyle}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={recoveryPhone}
                    onChange={(event) => setRecoveryPhone(event.target.value)}
                    placeholder="03XXXXXXXXX"
                    required
                  />
                </div>

                <div className="field">
                  <label style={labelStyle}>
                    {isUrdu ? "ریکوری کوڈ" : "Recovery Code"}
                  </label>
                  <input
                    style={inputStyle}
                    type="text"
                    autoComplete="off"
                    value={recoveryCode}
                    onChange={(event) => setRecoveryCode(event.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX-XXXX-XXXX"
                    required
                  />
                </div>

                <div className="field">
                  <label style={labelStyle}>
                    {isUrdu ? "نیا پن کوڈ" : "New PIN"}
                  </label>
                  <input
                    style={inputStyle}
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,6}"
                    maxLength={6}
                    autoComplete="new-password"
                    value={newPin}
                    onChange={(event) =>
                      setNewPin(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder={isUrdu ? "4 سے 6 ہندسے" : "4 to 6 digits"}
                    required
                  />
                </div>

                <div className="field">
                  <label style={labelStyle}>
                    {isUrdu ? "نیا پن دوبارہ درج کریں" : "Confirm New PIN"}
                  </label>
                  <input
                    style={inputStyle}
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,6}"
                    maxLength={6}
                    autoComplete="new-password"
                    value={confirmPin}
                    onChange={(event) =>
                      setConfirmPin(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder={isUrdu ? "پن دوبارہ درج کریں" : "Enter PIN again"}
                    required
                  />
                </div>

                {recoveryError && (
                  <p
                    role="alert"
                    style={{
                      background: "var(--color-danger-50)",
                      color: "var(--color-danger-600)",
                      borderRadius: "10px",
                      padding: "10px 12px",
                      fontSize: "15px",
                      fontWeight: 700,
                      margin: "12px 0",
                    }}
                  >
                    {recoveryError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={recoveryLoading}
                  className="btn btn-primary"
                  style={{ width: "100%", minHeight: "60px", marginTop: "8px" }}
                >
                  {recoveryLoading
                    ? isUrdu
                      ? "تصدیق ہو رہی ہے..."
                      : "Verifying..."
                    : isUrdu
                      ? "نیا پن محفوظ کریں"
                      : "Reset PIN"}
                  <ArrowRight size={20} />
                </button>

                <button
                  type="button"
                  onClick={closeRecoveryModal}
                  disabled={recoveryLoading}
                  className="btn btn-secondary"
                  style={{ width: "100%", marginTop: "10px" }}
                >
                  {isUrdu ? "واپس جائیں" : "Cancel"}
                </button>
              </form>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
