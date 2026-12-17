
import React from "react";
import { UserRound, Check } from "lucide-react";

export default function UserCard({ user, selected, onClick }) {
  return (
    <button
      type="button"
      className={`login-user ${selected ? "selected" : ""}`}
      onClick={onClick}
    >
      <div className="user-avatar">
        <UserRound size={30} />
      </div>

      <span>{user.name}</span>

      {selected && (
        <span>
          <Check size={16} />
        </span>
      )}
    </button>
  );
}
