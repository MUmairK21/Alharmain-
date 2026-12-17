
import React from "react";
import { Languages } from "lucide-react";

export default function LanguageSwitch({ language, onChange }) {
  const isUrdu = language === "ur";

  return (
    <button
      type="button"
      className="top-btn"
      onClick={() => onChange(isUrdu ? "en" : "ur")}
      aria-label={isUrdu ? "Switch to English" : "اردو میں تبدیل کریں"}
    >
      <Languages size={20} />
      <span>{isUrdu ? "English" : "اردو"}</span>
    </button>
  );
}
