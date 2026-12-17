import { useEffect, useState } from "react";
import {
  Save,
  Download,
  Upload,
  Settings as SettingsIcon,
  Check,
  UserPlus,
  Users,
  X,
  Copy,
  Trash2,
} from "lucide-react";
import Topbar from "../../components/layout/Topbar";
import Footer from "../../components/layout/Footer";
import {
  getSettings,
  updateSettings,
  getStaff,
  createStaff,
  deleteStaff,
} from "../../services/SystemServices";

const emptyStaffForm = {
  name: "",
  phone_number: "",
  pin: "",
  confirm_pin: "",
};

export default function ReportsSettings({
  settings = {},
  setSettings = () => {},
  products = [],
  setProducts = () => {},
  customers = [],
  setCustomers = () => {},
  suppliers = [],
  setSuppliers = () => {},
  sales = [],
  setSales = () => {},
  payments = [],
  setPayments = () => {},
  purchases = [],
  setPurchases = () => {},
  user = "Ali",
  onNavigate = () => {},
  onLogout = () => {},
  language = "ur",
  setLanguage = () => {},
}) {
  const isUr = language === "ur";
  const t = (ur, en) => (isUr ? ur : en);

  const [message, setMessage] = useState("");
  const [staff, setStaff] = useState([]);
  const [showAddUser, setShowAddUser] = useState(false);

  const [staffForm, setStaffForm] = useState(emptyStaffForm);
  const [registrationStep, setRegistrationStep] = useState("details");
  const [recoveryCode, setRecoveryCode] = useState("");

  const [loadingStaff, setLoadingStaff] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [addingStaff, setAddingStaff] = useState(false);

  const [backupLoading, setBackupLoading] = useState(false);

  useEffect(() => {
    const loadSystemData = async () => {
      try {
        const data = await getSettings();

        setSettings((current) => ({
          ...current,
          shopName: data.shop_name || "",
          phone: data.shop_phone || "",
          ownerName: data.owner_name || "",
          ownerPhone: data.owner_phone || "",
          address: data.address || "",
          receiptFooter: data.receipt_footer || "",
          digits: data.digits || "western",
          expiryWarningDays: data.expiry_warning_days ?? 60,
          allowNegativeStock: data.allow_negative_stock ?? false,
          secondBackupFolder: data.second_backup_folder || "",
        }));
      } catch (error) {
        setMessage(error.message);
      }

      try {
        setLoadingStaff(true);
        const staffData = await getStaff();
        setStaff(Array.isArray(staffData) ? staffData : staffData.results || []);
      } catch (error) {
        setMessage(error.message);
      } finally {
        setLoadingStaff(false);
      }
    };

    loadSystemData();
  }, [setSettings]);

  const exportBackup = async () => {
    if (!window.desktop?.createBackup) {
      setMessage(t(
        "مکمل بیک اپ صرف ڈیسک ٹاپ ایپ میں دستیاب ہے۔",
        "Full database backup is available only in the desktop application.",
      ));
      return;
    }

    try {
      setBackupLoading(true);
      setMessage("");
      const result = await window.desktop.createBackup();
      if (result?.canceled) return;
      setMessage(t("مکمل بیک اپ کامیابی سے محفوظ ہو گیا۔", "Full database backup saved successfully."));
    } catch (error) {
      setMessage(error.message || t("بیک اپ نہیں بن سکا۔", "Could not create the backup."));
    } finally {
      setBackupLoading(false);
    }
  };

  const importBackup = async () => {
    if (!window.desktop?.restoreBackup) {
      setMessage(t(
        "بیک اپ بحال کرنے کے لیے ڈیسک ٹاپ ایپ استعمال کریں۔",
        "Backup restoration is available only in the desktop application.",
      ));
      return;
    }

    const confirmed = window.confirm(t(
      "موجودہ ڈیٹا تبدیل ہو جائے گا۔ کیا آپ جاری رکھنا چاہتے ہیں؟",
      "Restoring replaces the current database and media. Continue?",
    ));
    if (!confirmed) return;

    try {
      setBackupLoading(true);
      setMessage("");
      const result = await window.desktop.restoreBackup();
      if (result?.canceled) return;
      setMessage(t("بیک اپ بحال ہو گیا۔ دوبارہ لاگ اِن کریں۔", "Backup restored. Please log in again."));
      onLogout();
    } catch (error) {
      setMessage(error.message || t("بیک اپ بحال نہیں ہو سکا۔", "Could not restore the backup."));
    } finally {
      setBackupLoading(false);
    }
  };

  const saveSettings = async () => {
    try {
      setSavingSettings(true);
      setMessage("");

      const updatedData = {
        shop_name: settings.shopName || "",
        shop_phone: settings.phone || "",
        address: settings.address || "",
        receipt_footer: settings.receiptFooter || "",
        digits: settings.digits || "western",
      };

      const response = await updateSettings(updatedData);

      setSettings((current) => ({
        ...current,
        shopName: response.settings.shop_name,
        phone: response.settings.shop_phone,
        address: response.settings.address,
        receiptFooter: response.settings.receipt_footer,
        digits: response.settings.digits,
      }));

      setMessage(t("سیٹنگز محفوظ ہو گئیں", "Settings saved successfully"));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const resetStaffRegistration = () => {
    setStaffForm(emptyStaffForm);
    setRegistrationStep("details");
    setRecoveryCode("");
  };

  const openStaffModal = () => {
    resetStaffRegistration();
    setMessage("");
    setShowAddUser(true);
  };

  const closeStaffModal = () => {
    if (addingStaff) return;

    setShowAddUser(false);
    resetStaffRegistration();
  };

  const handleCreateStaff = async (event) => {
    event.preventDefault();

    const name = staffForm.name.trim();
    const phoneNumber = staffForm.phone_number.trim();

    if (!name || !phoneNumber) {
      setMessage(t("تمام معلومات درج کریں", "Please enter all details"));
      return;
    }

    if (!/^\d{4,6}$/.test(staffForm.pin)) {
      setMessage(
        t(
          "PIN چار سے چھ ہندسوں کا ہونا چاہیے",
          "PIN must contain 4 to 6 digits",
        ),
      );
      return;
    }

    if (staffForm.pin !== staffForm.confirm_pin) {
      setMessage(
        t("دونوں PIN ایک جیسے نہیں ہیں", "The PINs do not match"),
      );
      return;
    }

    try {
      setAddingStaff(true);
      setMessage("");

      const response = await createStaff({
        name,
        phone_number: phoneNumber,
        pin: staffForm.pin,
        confirm_pin: staffForm.confirm_pin,
      });

      if (!response.staff || !response.recovery_code) {
        throw new Error(
          "The server response is missing staff or recovery code information.",
        );
      }

      setStaff((current) =>
        [...current, response.staff].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );

      setRecoveryCode(response.recovery_code);
      setRegistrationStep("success");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setAddingStaff(false);
    }
  };

  const handleDeleteStaff = async (member) => {
    const confirmed = window.confirm(
      t(
        `کیا آپ واقعی ${member.name} کو حذف کرنا چاہتے ہیں؟`,
        `Are you sure you want to delete ${member.name}?`
      )
    );

    if (!confirmed) return;

    try {
      setMessage("");

      await deleteStaff(member.id);

      setStaff((current) =>
        current.filter((item) => item.id !== member.id)
      );

      setMessage(
        t("اسٹاف کامیابی سے حذف ہو گیا", "Staff member deleted successfully")
      );
    } catch (error) {
      setMessage(error.message);
    }
  };

  const copyRecoveryCode = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setMessage(t("ریکوری کوڈ کاپی ہو گیا", "Recovery code copied"));
    } catch {
      setMessage(
        t("کوڈ کاپی نہیں ہو سکا", "Unable to copy recovery code"),
      );
    }
  };

  return (
    <div className="app-shell" dir={isUr ? "rtl" : "ltr"}>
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
              {t("سیٹنگز", "Settings")}
            </h1>
            <p className="muted">
              {t(
                "اپنی دکان اور ایپ کی بنیادی سیٹنگز منظم کریں",
                "Manage your shop and application settings",
              )}
            </p>
          </div>
        </div>

        {/* 1. Staff Management */}
        <section className="panel">
          <div
            className="page-head"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <h2>
              <Users size={20} /> {t("اسٹاف مینجمنٹ", "Staff Management")}
            </h2>

            <button
              className="btn btn-primary"
              onClick={openStaffModal}
            >
              <UserPlus size={17} />
              {t("نیا صارف شامل کریں", "Add User")}
            </button>
          </div>

          {loadingStaff ? (
            <p className="muted">
              {t("صارفین لوڈ ہو رہے ہیں...", "Loading users...")}
            </p>
          ) : staff.length > 0 ? (
            <div className="table-wrap">
              <table
                dir={isUr ? "rtl" : "ltr"}
                style={{
                  width: "100%",
                  textAlign: "center",
                }}
              >
                <thead>
                  <tr>
                    <th>{t("نام", "Name")}</th>
                    <th>{t("فون نمبر", "Phone Number")}</th>
                    <th>{t("کردار", "Role")}</th>
                    <th>{t("ایکشن", "Action")}</th>
                  </tr>
                </thead>

                <tbody>
                  {staff.map((member) => (
                    <tr key={member.id}>
                      <td>{member.name}</td>
                      <td className="latin">{member.phone_number}</td>
                      <td>{t("اسٹاف", "Staff")}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => handleDeleteStaff(member)}
                          style={{
                            color: "#dc2626",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <Trash2 size={16} />
                          {t("حذف کریں", "Delete")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              <Users size={34} />
              <p>
                {t("ابھی کوئی اسٹاف شامل نہیں", "No staff members added yet")}
              </p>
            </div>
          )}
        </section>

        {/* 2. Backup & Restore */}
        <section className="panel" style={{ marginTop: 20 }}>
          <h2>{t("بیک اپ اور بحالی", "Backup & Restore")}</h2>

          <p className="muted">
            {t(
              "یہ بیک اپ مکمل ڈیٹابیس اور میڈیا فائلز محفوظ کرتا ہے۔",
              "This backup includes the complete database and uploaded media files.",
            )}
          </p>

          <button
            className="btn btn-primary"
            style={{ width: "100%", marginBottom: 12 }}
            onClick={exportBackup}
            disabled={backupLoading}
          >
            <Download />
            {backupLoading ? t("براہ کرم انتظار کریں...", "Please wait...") : t("مکمل بیک اپ بنائیں", "Create Full Backup")}
          </button>

          <button
            className="btn btn-secondary"
            style={{ width: "100%" }}
            onClick={importBackup}
            disabled={backupLoading}
          >
            <Upload />
            {t("مکمل بیک اپ بحال کریں", "Restore Full Backup")}
          </button>

          <p className="muted" style={{ marginTop: 18 }}>
            {t(
              "بحالی سے موجودہ ڈیٹابیس اور میڈیا تبدیل ہو جائیں گے۔ صرف قابل اعتماد Al-Harmain ZIP بیک اپ استعمال کریں۔",
              "Restoring replaces the current database and media. Use only a trusted Al-Harmain ZIP backup.",
            )}
          </p>
        </section>

        {/* 3. Shop Information */}
        <section className="panel" style={{ marginTop: 20 }}>
          <h2>
            <SettingsIcon /> {t("دکان کی معلومات", "Shop Information")}
          </h2>

          <div className="field">
            <label>{t("دکان کا نام", "Shop Name")}</label>
            <input
              className="input"
              value={settings.shopName || ""}
              onChange={(e) =>
                setSettings((current) => ({
                  ...current,
                  shopName: e.target.value,
                }))
              }
            />
          </div>

          <div className="field">
            <label>{t("فون نمبر", "Phone Number")}</label>
            <input
              className="input latin"
              value={settings.phone || ""}
              onChange={(e) =>
                setSettings((current) => ({
                  ...current,
                  phone: e.target.value,
                }))
              }
            />
          </div>

          <div className="field">
            <label>{t("پتہ", "Address")}</label>
            <input
              className="input"
              value={settings.address || ""}
              onChange={(e) =>
                setSettings((current) => ({
                  ...current,
                  address: e.target.value,
                }))
              }
            />
          </div>

          <div className="field">
            <label>
              {t("رسید کا اختتامی پیغام", "Receipt Footer")}
            </label>
            <input
              className="input"
              value={settings.receiptFooter || ""}
              onChange={(e) =>
                setSettings((current) => ({
                  ...current,
                  receiptFooter: e.target.value,
                }))
              }
            />
          </div>

          <div className="field">
            <label>{t("نمبرز", "Digits")}</label>
            <select
              className="input"
              value={settings.digits || "western"}
              onChange={(e) =>
                setSettings((current) => ({
                  ...current,
                  digits: e.target.value,
                }))
              }
            >
              <option value="western">Western (0 1 2 3)</option>
              <option value="urdu">Urdu (۰ ۱ ۲ ۳)</option>
            </select>
          </div>

          <button
            className="btn btn-primary"
            style={{ width: "100%" }}
            onClick={saveSettings}
            disabled={savingSettings}
          >
            <Save />
            {savingSettings
              ? t("محفوظ ہو رہا ہے...", "Saving...")
              : t("سیٹنگز محفوظ کریں", "Save Settings")}
          </button>
        </section>

        {message && !showAddUser && (
          <p className="badge badge-ok" style={{ marginTop: 16 }}>
            <Check size={16} />
            {message}
          </p>
        )}
      </main>

      {showAddUser && (
        <div
          onClick={(event) => {
            if (event.target === event.currentTarget) closeStaffModal();
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0,0,0,0.58)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            overflowY: "auto",
          }}
        >
          <section
            className="panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="staff-modal-title"
            dir={isUr ? "rtl" : "ltr"}
            style={{
              width: "100%",
              maxWidth: 480,
              maxHeight: "90vh",
              overflowY: "auto",
              margin: "auto",
              boxShadow: "0 20px 60px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 20,
              }}
            >
              <div>
                <h2 id="staff-modal-title" style={{ margin: 0 }}>
                  {registrationStep === "success"
                    ? t("اسٹاف شامل ہو گیا", "Staff Added Successfully")
                    : t("نیا اسٹاف شامل کریں", "Add New Staff")}
                </h2>
                <p className="muted" style={{ marginBottom: 0 }}>
                  {registrationStep === "success"
                    ? t("ریکوری کوڈ محفوظ کر لیں", "Save the recovery code")
                    : t("اسٹاف کی معلومات درج کریں", "Enter staff information")}
                </p>
              </div>

              {registrationStep !== "success" && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeStaffModal}
                  disabled={addingStaff}
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {registrationStep === "details" && (
              <form onSubmit={handleCreateStaff}>
                <div className="field">
                  <label>{t("اسٹاف کا نام", "Staff Name")}</label>
                  <input
                    className="input"
                    value={staffForm.name}
                    onChange={(e) =>
                      setStaffForm((current) => ({
                        ...current,
                        name: e.target.value,
                      }))
                    }
                    placeholder={t("مکمل نام درج کریں", "Enter full name")}
                    required
                    autoFocus
                  />
                </div>

                <div className="field">
                  <label>{t("فون نمبر", "Phone Number")}</label>
                  <input
                    className="input latin"
                    type="tel"
                    value={staffForm.phone_number}
                    onChange={(e) =>
                      setStaffForm((current) => ({
                        ...current,
                        phone_number: e.target.value,
                      }))
                    }
                    placeholder="03XXXXXXXXX"
                    required
                  />
                </div>

                <div className="field">
                  <label>{t("لاگ ان PIN", "Login PIN")}</label>
                  <input
                    className="input latin"
                    type="password"
                    inputMode="numeric"
                    minLength={4}
                    maxLength={6}
                    pattern="[0-9]{4,6}"
                    value={staffForm.pin}
                    onChange={(e) =>
                      setStaffForm((current) => ({
                        ...current,
                        pin: e.target.value.replace(/\D/g, "").slice(0, 6),
                      }))
                    }
                    placeholder={t("4 سے 6 ہندسے", "4 to 6 digits")}
                    required
                  />
                </div>

                <div className="field">
                  <label>{t("PIN دوبارہ درج کریں", "Confirm PIN")}</label>
                  <input
                    className="input latin"
                    type="password"
                    inputMode="numeric"
                    minLength={4}
                    maxLength={6}
                    pattern="[0-9]{4,6}"
                    value={staffForm.confirm_pin}
                    onChange={(e) =>
                      setStaffForm((current) => ({
                        ...current,
                        confirm_pin: e.target.value.replace(/\D/g, "").slice(0, 6),
                      }))
                    }
                    placeholder={t("PIN دوبارہ درج کریں", "Enter PIN again")}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  disabled={addingStaff}
                >
                  <UserPlus size={17} />
                  {addingStaff
                    ? t("اکاؤنٹ بنایا جا رہا ہے...", "Creating account...")
                    : t("اسٹاف بنائیں", "Create Staff")}
                </button>
              </form>
            )}

            {registrationStep === "success" && (
              <div>
                <div
                  style={{
                    textAlign: "center",
                    color: "#16834a",
                    marginBottom: 18,
                  }}
                >
                  <Check size={46} />
                  <h3 style={{ marginBottom: 6 }}>
                    {staffForm.name}
                  </h3>
                  <p className="muted">
                    {t(
                      "اسٹاف اکاؤنٹ کامیابی سے بنا دیا گیا ہے۔",
                      "The staff account has been created successfully.",
                    )}
                  </p>
                </div>

                <div
                  style={{
                    border: "1px solid #d9e5dc",
                    borderRadius: 12,
                    padding: 18,
                    textAlign: "center",
                    background: "var(--surface, #f5f7f5)",
                  }}
                >
                  <p style={{ fontWeight: 700 }}>
                    {t("ریکوری کوڈ", "Recovery Code")}
                  </p>

                  <div
                    className="latin"
                    style={{
                      fontSize: 19,
                      fontWeight: 800,
                      letterSpacing: 2,
                      wordBreak: "break-word",
                      margin: "12px 0",
                    }}
                  >
                    {recoveryCode}
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ width: "100%" }}
                    onClick={copyRecoveryCode}
                  >
                    <Copy size={16} />
                    {t("ریکوری کوڈ کاپی کریں", "Copy Recovery Code")}
                  </button>
                </div>

                <p className="muted" style={{ marginTop: 16 }}>
                  {t(
                    "یہ کوڈ صرف ایک بار دکھایا جائے گا۔ اسے محفوظ جگہ پر لکھ لیں۔ PIN بھولنے کی صورت میں اس کی ضرورت ہوگی۔",
                    "This code is shown only once. Store it somewhere safe. It will be needed if the staff member forgets their PIN.",
                  )}
                </p>

                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: "100%" }}
                  onClick={() => {
                    setShowAddUser(false);
                    resetStaffRegistration();
                    setMessage(
                      t(
                        "اسٹاف کامیابی سے شامل ہو گیا",
                        "Staff member added successfully",
                      ),
                    );
                  }}
                >
                  <Check size={17} />
                  {t("مکمل", "Done")}
                </button>
              </div>
            )}

            {message && showAddUser && registrationStep === "details" && (
              <p
                className="badge"
                style={{
                  marginTop: 14,
                  color: "#b42318",
                  whiteSpace: "normal",
                }}
              >
                {message}
              </p>
            )}
          </section>
        </div>
      )}

      <Footer />
    </div>
  );
}