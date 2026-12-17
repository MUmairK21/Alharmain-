
import { useState } from "react";
import {
  Store,
  UserRound,
  LockKeyhole,
  KeyRound,
  ArrowLeft,
  Languages,
} from "lucide-react";
import { registerShop } from "../../services/AuthServices";

export default function RegistrationPage({
  onRegistered,
  onBack,
  language = "ur",
  setLanguage,
}) {
  const isUrdu = language === "ur";

  const [form, setForm] = useState({
    registration_code: "",
    shop_name: "",
    shop_phone: "",
    owner_name: "",
    owner_phone: "",
    owner_pin: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showRecoveryCode, setShowRecoveryCode] = useState("");
  const [registrationData, setRegistrationData] = useState(null);
  const [registrationComplete, setRegistrationComplete] = useState(false);

  const text = {
    title: isUrdu ? "نیا کاروبار رجسٹر کریں" : "Register Your Shop",
    subtitle: isUrdu
      ? "الحرمین خوشبو محل میں خوش آمدید"
      : "Welcome to Al-Harmain Khushbo Mahal",
    shopDetails: isUrdu ? "دکان کی معلومات" : "Shop Information",
    ownerDetails: isUrdu ? "مالک کی معلومات" : "Owner Information",
    shopName: isUrdu ? "دکان کا نام" : "Shop Name",
    shopPhone: isUrdu ? "دکان کا فون نمبر" : "Shop Phone Number",
    ownerName: isUrdu ? "مالک کا نام" : "Owner Name",
    ownerPhone: isUrdu ? "مالک کا فون نمبر" : "Owner Phone Number",
    pin: isUrdu ? "4 سے 6 ہندسوں کا PIN" : "4 to 6 Digit PIN",
    code: isUrdu ? "رجسٹریشن سیکرٹ کوڈ" : "Registration Secret Code",
    register: isUrdu ? "دکان رجسٹر کریں" : "Register Shop",
    registering: isUrdu ? "رجسٹر ہو رہا ہے..." : "Registering...",
    back: isUrdu ? "واپس جائیں" : "Back to Login",
    recoveryTitle: isUrdu
      ? "ریکوری کوڈ محفوظ کریں"
      : "Save Your Recovery Code",
    recoveryText: isUrdu
      ? "یہ کوڈ محفوظ جگہ پر لکھ لیں۔ PIN بھول جانے کی صورت میں اس کی ضرورت ہوگی۔"
      : "Keep this code somewhere safe. You will need it if you forget your PIN.",
    recoveryMissing: isUrdu
      ? "ریکوری کوڈ موصول نہیں ہوا۔ براہ کرم آگے بڑھنے سے پہلے اپنے سافٹ ویئر فراہم کنندہ سے رابطہ کریں۔"
      : "No recovery code was received. Please contact your software provider before continuing.",
    continue: isUrdu ? "آگے بڑھیں" : "Continue",
  };

  const updateField = (name, value) => {
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const inputClass =
    "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#0f6b45] focus:ring-2 focus:ring-[#0f6b45]/10";

  const labelClass = "mb-2 block text-sm font-semibold text-gray-700";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!/^\d{4,6}$/.test(form.owner_pin)) {
      setError(
        isUrdu
          ? "PIN صرف 4 سے 6 ہندسوں پر مشتمل ہونا چاہیے۔"
          : "PIN must contain 4 to 6 digits."
      );
      return;
    }

    if (!form.registration_code.trim()) {
      setError(
        isUrdu
          ? "رجسٹریشن کوڈ درج کریں۔"
          : "Please enter the registration code."
      );
      return;
    }

    setLoading(true);

    try {
      const data = await registerShop(form);

      setRegistrationData(data);
      setShowRecoveryCode(data.recovery_code || "");
      setRegistrationComplete(true);
    } catch (err) {
      setError(
        err.message ||
          (isUrdu
            ? "سرور سے رابطہ نہیں ہو سکا۔"
            : "Could not connect to the server.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = () => {
    if (!registrationData) return;

    if (onRegistered) {
      onRegistered(registrationData);
    }
  };

  if (registrationComplete) {
    return (
      <div className="min-h-screen bg-[#faf7f0] px-4 py-10 flex items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl border border-[#e8dfc9] bg-white p-7 shadow-xl sm:p-9">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#0b5538] text-[#c9a227]">
            <KeyRound size={30} />
          </div>

          <h1 className="text-center text-2xl font-bold text-[#0b5538]">
            {text.recoveryTitle}
          </h1>

          <p className="mt-3 text-center text-sm leading-7 text-gray-600">
            {text.recoveryText}
          </p>

          {showRecoveryCode ? (
            <div className="mt-6 rounded-2xl border-2 border-dashed border-[#c9a227] bg-[#faf7f0] p-5 text-center">
              <p className="break-all text-xl font-bold tracking-wider text-[#0b5538]">
                {showRecoveryCode}
              </p>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700">
              {text.recoveryMissing}
            </div>
          )}

          <button
            type="button"
            onClick={handleContinue}
            disabled={!showRecoveryCode}
            className="mt-7 w-full rounded-xl bg-[#0b5538] px-5 py-3.5 font-bold text-white transition hover:bg-[#0f6b45] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {text.continue}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf7f0] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[#e8dfc9] bg-white shadow-xl">
        <div className="relative bg-[#0b5538] px-6 py-8 text-center sm:px-10">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#c9a227]/40 bg-white/10 text-[#c9a227]">
            <Store size={32} />
          </div>

          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            {text.title}
          </h1>

          <p className="mt-2 text-sm text-white/75">
            {text.subtitle}
          </p>

          <div className="absolute right-4 top-4 flex items-center gap-2">
            {setLanguage && (
              <button
                type="button"
                onClick={() => setLanguage(isUrdu ? "en" : "ur")}
                className="flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm text-white transition hover:bg-white/10"
              >
                <Languages size={16} />
                {isUrdu ? "English" : "اردو"}
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 sm:p-9">
          <section>
            <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 font-bold text-[#0b5538]">
              <Store size={19} className="text-[#c9a227]" />
              {text.shopDetails}
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>{text.shopName}</label>
                <input
                  className={inputClass}
                  value={form.shop_name}
                  onChange={(e) => updateField("shop_name", e.target.value)}
                  placeholder={text.shopName}
                  required
                  maxLength={150}
                />
              </div>

              <div>
                <label className={labelClass}>{text.shopPhone}</label>
                <input
                  className={inputClass}
                  value={form.shop_phone}
                  onChange={(e) => updateField("shop_phone", e.target.value)}
                  placeholder="03XXXXXXXXX"
                  required
                  maxLength={20}
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 font-bold text-[#0b5538]">
              <UserRound size={19} className="text-[#c9a227]" />
              {text.ownerDetails}
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass}>{text.ownerName}</label>
                <input
                  className={inputClass}
                  value={form.owner_name}
                  onChange={(e) => updateField("owner_name", e.target.value)}
                  placeholder={text.ownerName}
                  required
                  maxLength={100}
                />
              </div>

              <div>
                <label className={labelClass}>{text.ownerPhone}</label>
                <input
                  className={inputClass}
                  value={form.owner_phone}
                  onChange={(e) => updateField("owner_phone", e.target.value)}
                  placeholder="03XXXXXXXXX"
                  required
                  maxLength={20}
                />
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>{text.pin}</label>
                <div className="relative">
                  <LockKeyhole
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    className={`${inputClass} pl-11`}
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={form.owner_pin}
                    onChange={(e) =>
                      updateField(
                        "owner_pin",
                        e.target.value.replace(/\D/g, "").slice(0, 6)
                      )
                    }
                    placeholder="••••"
                    required
                    minLength={4}
                    maxLength={6}
                  />
                </div>
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-4 flex items-center gap-2 border-b border-gray-100 pb-3 font-bold text-[#0b5538]">
              <KeyRound size={19} className="text-[#c9a227]" />
              {text.code}
            </h2>

            <input
              className={inputClass}
              type="password"
              autoComplete="off"
              value={form.registration_code}
              onChange={(e) =>
                updateField("registration_code", e.target.value)
              }
              placeholder={text.code}
              required
            />
          </section>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0b5538] px-5 py-4 font-bold text-white shadow-lg shadow-[#0b5538]/15 transition hover:bg-[#0f6b45] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Store size={19} />
            {loading ? text.registering : text.register}
          </button>

          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-gray-500 transition hover:text-[#0b5538]"
            >
              <ArrowLeft size={17} />
              {text.back}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
