import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, CreditCard, Loader2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { clearBillingCache } from "@/components/utils/billingCache";

export default function ConfirmUpgrade() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  
  const selectedPlan = searchParams.get('plan') || 'standard';
  
  // Fetch current subscription
  const { data: subscriptionData } = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getSubscriptions');
      return res.data;
    }
  });

  const currentPlan = subscriptionData?.currentSubscription?.plan || 'trial';

  const planDetails = {
    standard: {
      name: "Basic",
      price: 9.95,
      description: "40 address checks per month",
      features: ["40 address checks per month", "Perfect for occasional use", "Unlimited address reporting"]
    },
    unlimited: {
      name: "Unlimited",
      price: 49.95,
      description: "Unlimited address checks",
      features: ["Unlimited address checks", "No counting or limits", "Peace of mind"]
    },
    trial: {
      name: "Trial",
      price: 0,
      description: "Free trial"
    }
  };

  const current = planDetails[currentPlan] || planDetails.trial;
  const next = planDetails[selectedPlan] || planDetails.standard;

  const handleContinueToStripe = async () => {
    console.log("✅ Continue to Stripe clicked for plan:", selectedPlan);
    setLoading(true);
    
    try {
      const { data } = await base44.functions.invoke('createCheckoutSession', { 
        plan: selectedPlan
      });
      
      console.log("✅ Checkout session response:", data);
      
      // Handle subscription update (no checkout needed)
      if (data.updated || data.alreadySubscribed) {
        console.log("✅ Subscription updated directly:", data);
        
        if (data.updated) {
          toast.success(`Upgraded to ${data.plan === 'unlimited' ? 'Unlimited' : 'Standard'} plan!`);
        } else {
          toast.info(data.message || "Already on this plan");
        }
        
        clearBillingCache();
        navigate(createPageUrl('AccountSubscription'));
        return;
      }
      
      // Handle checkout redirect
      if (data.checkoutUrl) {
        console.log("✅ Redirecting to Stripe checkout:", data.checkoutUrl);
        clearBillingCache();
        window.location.href = data.checkoutUrl;
      } else {
        console.error("❌ No checkout URL returned");
        toast.error(data.error || "Failed to create checkout session");
        setLoading(false);
      }
    } catch (error) {
      console.error("❌ Checkout error:", error);
      toast.error("Failed to create checkout session");
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-gray-50 p-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          onClick={() => navigate(createPageUrl('AccountSubscription'))}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Subscription
        </button>

        <div className="flex items-center gap-3 mb-2">
          <div className="p-3 bg-white rounded-xl shadow-sm border border-gray-100">
            <TrendingUp className="w-6 h-6 text-blue-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Confirm Upgrade</h1>
        </div>

        <Card className="border-none shadow-md">
          <CardHeader className="bg-gradient-to-r from-blue-600 to-blue-800 text-white p-6">
            <CardTitle className="text-xl">Plan Change Summary</CardTitle>
          </CardHeader>
          <CardContent className="p-6 space-y-6">
            {/* Current Plan */}
            {currentPlan !== 'trial' && (
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-xs text-gray-500 uppercase tracking-wide font-medium mb-1">
                  Current Plan
                </p>
                <p className="font-bold text-gray-900">{current.name}</p>
                <p className="text-sm text-gray-600">${current.price.toFixed(2)} / month</p>
              </div>
            )}

            {/* Arrow */}
            {currentPlan !== 'trial' && (
              <div className="flex justify-center">
                <div className="text-2xl text-gray-400">↓</div>
              </div>
            )}

            {/* New Plan */}
            <div className="bg-gradient-to-br from-green-50 to-blue-50 rounded-lg p-5 border-2 border-green-500 shadow-sm">
              <p className="text-xs text-green-700 uppercase tracking-wide font-bold mb-2">
                New Plan
              </p>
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
                  <span className="text-2xl font-bold text-gray-900">
                    ${next.price.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1">Billed monthly • Cancel anytime</p>
              </div>
            </div>

            {/* Payment Notice */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <div className="flex items-start gap-2">
                <CreditCard className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-blue-900 text-sm">Secure Payment</p>
                  <p className="text-xs text-blue-800 mt-1">
                    You'll be taken to Stripe to confirm your payment details. Your card will be charged immediately.
                  </p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => navigate(createPageUrl('AccountSubscription'))}
                disabled={loading}
                className="flex-1"
              >
                Back
              </Button>
              <Button
                onClick={handleContinueToStripe}
                disabled={loading}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4 mr-2" />
                    Continue to Stripe
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}