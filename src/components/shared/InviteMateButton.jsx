import React from "react";
import { Gift } from "lucide-react";

export default function InviteMateButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-gradient-to-r from-green-50 to-emerald-50 text-green-700 border border-green-200 hover:from-green-100 hover:to-emerald-100 transition-all duration-200 shadow-sm hover:shadow-md"
    >
      <Gift className="w-3.5 h-3.5" />
      Invite a mate
    </button>
  );
}