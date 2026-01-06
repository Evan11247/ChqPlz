import React from "react";
import { Button } from "@/components/ui/button";
import { TrendingUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function UnlimitedNudge() {
  const navigate = useNavigate();

  return (
    <div className="bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-500 rounded-xl p-6 shadow-sm">
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="flex-shrink-0">
          <div className="p-3 bg-green-100 rounded-full">
            <TrendingUp className="w-6 h-6 text-green-600" />
          </div>
        </div>
        
        <div className="flex-1 text-center sm:text-left">
          <p className="text-gray-900 font-medium text-lg">
            Most businesses switch to Unlimited so checks never stop mid-job.
          </p>
        </div>

        <Button
          onClick={() => navigate(createPageUrl('AccountSubscription') + '?plan=unlimited')}
          className="bg-green-600 hover:bg-green-700 text-white font-bold whitespace-nowrap px-6"
        >
          Upgrade to Unlimited
        </Button>
      </div>
    </div>
  );
}