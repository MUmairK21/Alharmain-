
import React from "react";
import { Delete } from "lucide-react";

const keys = [
  "1", "2", "3",
  "4", "5", "6",
  "7", "8", "9",
  "C", "0", "⌫",
];

export default function PinPad({ pin, onChange, maxLength = 6 }) {
  const handleKey = (key) => {
    if (key === "C") {
      onChange("");
      return;
    }

    if (key === "⌫") {
      onChange(pin.slice(0, -1));
      return;
    }

    if (pin.length < maxLength) {
      onChange(pin + key);
    }
  };

  return (
    <div className="login-pad" dir="ltr">
      <div className="pin-dots">
        {Array.from({ length: maxLength }).map((_, index) => (
          <span
            key={index}
            className={`pin-dot ${pin.length > index ? "filled" : ""}`}
          />
        ))}
      </div>

      <div className="numpad" dir="ltr">
        {keys.map((key) => (
          <button
            type="button"
            key={key}
            className="numkey"
            onClick={() => handleKey(key)}
          >
            {key === "⌫" ? <Delete size={24} /> : key}
          </button>
        ))}
      </div>
    </div>
  );
}
