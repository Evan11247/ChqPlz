import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CreditCard, Loader2, TrendingUp } from "lucide-react";

export default function UpgradeConfirmationModal({ open, onOpenChange, onConfirm, loading, currentPlan, newPlan }) {
  const planDetails = {
    standard: {
      name: "Basic",
      price: 9.95,
      description: "40 address checks per month",
      features: ["40 address checks per month", "Perfect for occasional use", "Unlimited address reporting"],
      stripePlanId: "standard"
    },
    unlimited: {
      name: "Unlimited",
      price: 49.95,
      description: "Unlimited address checks",
      features: ["Unlimited address checks", "No counting or limits", "Peace of mind"],
      stripePlanId: "unlimited"
    }
  };

  const current = planDetails[currentPlan] || {};
  const next = planDetails[newPlan] || {};
  
  console.log("PLAN CLICKED:", newPlan);
  console.log("Modal planDetails for newPlan:", next);
  
  const isUpgrade = next.price > (current.price || 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            {isUpgrade ? 'Confirm Upgrade' : 'Confirm Plan Change'}
          </DialogTitle>
          <DialogDescription>
            Review your plan change before proceeding to payment.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Current Plan */}
          {currentPlan && (
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mb-1">Current Plan</p>
              <p className="font-bold text-gray-900">{current.name}</p>
              <p className="text-sm text-gray-600">${current.price?.toFixed(2)} / month</p>
            </div>
          )}

          {/* Arrow */}
          {currentPlan && (
            <div className="flex justify-center">
              <div className="text-2xl text-gray-400">↓</div>
            </div>
          )}

          {/* New Plan */}
          <div className="bg-gradient-to-br from-green-50 to-blue-50 rounded-lg p-5 border-2 border-green-500 shadow-sm">
            <p className="text-xs text-green-700 uppercase tracking-wide font-bold mb-2">New Plan</p>
            <h3 className="font-bold text-2xl text-gray-900 mb-1">{next.name}</h3>
            <p className="text-gray-600 text-sm mb-3">{next.description}</p>
            
            <div className="space-y-1 mb-4">
              {next.features?.map((feature, idx) => (
                <div key={idx} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-green-600 font-bold">✓</span>
                  <span>{feature}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-200">
              <div className="flex justify-between items-baseline">
                <span className="text-gray-700 font-medium">Monthly billing</span>
                <span className="text-2xl font-bold text-gray-900">${next.price?.toFixed(2)}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">Billed monthly • Cancel anytime</p>
            </div>
          </div>

          {/* Charged Today Notice */}
          {isUpgrade && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <CreditCard className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-blue-900 text-sm">Charged today</p>
                  <p className="text-xs text-blue-800 mt-1">
                    You'll be redirected to Stripe's secure checkout to complete your upgrade. 
                    Your new plan starts immediately after payment.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button 
            variant="outline" 
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button 
            onClick={() => {
              console.log("CONFIRM UPGRADE CLICKED - stripePlanId:", next.stripePlanId);
              onConfirm(next.stripePlanId);
            }}
            disabled={loading}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Redirecting...
              </>
            ) : (
              <>
                <CreditCard className="w-4 h-4 mr-2" />
                Continue to Payment
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}