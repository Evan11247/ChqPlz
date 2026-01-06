import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Shield, Info, CreditCard, Loader2, AlertCircle, ExternalLink, ArrowLeft, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { clearBillingCache } from "@/components/utils/billingCache";


// Helper for safe date formatting
const safeFormat = (timestamp, pattern) => {
  if (!timestamp) return '';
  try {
    const date = new Date(timestamp * 1000);
    if (isNaN(date.getTime())) return '';
    return format(date, pattern);
  } catch (e) {
    console.error('Date format error:', e);
    return '';
  }
};

export default function AccountSubscription() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(null);
  const [debugUrl, setDebugUrl] = useState(null);
  const [errorDetails, setErrorDetails] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [reinstating, setReinstating] = useState(false);
  const [cancellingDowngrade, setCancellingDowngrade] = useState(false);
  const [changingPlan, setChangingPlan] = useState(null);
  const [downgradeSuccessDetails, setDowngradeSuccessDetails] = useState(null);
  const [showSuccessReceipt, setShowSuccessReceipt] = useState(false);

  // Fetch current subscription
  const { data: subscriptionData, isLoading: isLoadingSubscription, refetch: refetchSubscription } = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => {
        const res = await base44.functions.invoke('getSubscriptions');
        return res.data;
    }
  });

  const activeSubscription = subscriptionData?.currentSubscription;

  // Fetch user for credits
  const { data: user, isLoading: isLoadingUser } = useQuery({
      queryKey: ['user'],
      queryFn: () => base44.auth.me(),
  });

  // Redirect if user is not logged in (except during checkout flow)
  useEffect(() => {
    if (!user && !isLoadingUser && !isLoadingSubscription && !searchParams.get('checkout')) {
      base44.auth.redirectToLogin();
    }
  }, [user, isLoadingUser, isLoadingSubscription, searchParams]);

  const creditsRemaining = user ? (
      (activeSubscription?.plan === 'unlimited' || user.plan === 'unlimited') 
      ? 'Unlimited'
      : user.plan === 'expired'
      ? 'Expired'
      : Math.max(0, (user.plan === 'standard' ? 40 : 40) - (user.check_credits_used || 0))
  ) : '...';

  // Check for checkout success and finalize
  useEffect(() => {
    const checkout = searchParams.get('checkout');
    const sessionId = searchParams.get('session_id');
    
    if (checkout === 'success' && sessionId) {
      console.log("✅ Checkout success detected, finalizing session:", sessionId);
      
      const finalizeCheckout = async () => {
        try {
          const { data } = await base44.functions.invoke('finalizeCheckoutSession', { sessionId });
          console.log("✅ Checkout finalized:", data);
          
          // Clear URL params
          window.history.replaceState({}, '', window.location.pathname);
          
          // Show success receipt
          setShowSuccessReceipt(true);
          
          // Refresh billing data
          await refetchSubscription();
          
          toast.success(`Upgraded to ${data.plan === 'unlimited' ? 'Unlimited' : 'Standard'} plan!`);
          
        } catch (error) {
          console.error("❌ Checkout finalization failed:", error);
          toast.error("Failed to complete upgrade. Please contact support.");
          
          // Clear params even on error to prevent retry loop
          window.history.replaceState({}, '', window.location.pathname);
        }
      };
      
      finalizeCheckout();
    } else if (checkout === 'cancel') {
      console.log("⚠️ Checkout cancelled by user");
      toast.info("Checkout cancelled");
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [searchParams, refetchSubscription, navigate]);

  const handleCancelSubscription = async () => {
    console.log("Cancelling subscription...", activeSubscription?.id);
    if (!activeSubscription?.id) return;
    if (!window.confirm("Are you sure you want to cancel your subscription? You will retain access until the end of the current billing period.")) return;
    
    setCancelling(true);
    try {
        await base44.functions.invoke('cancelSubscription', { subscriptionId: activeSubscription.id });
        toast.success("Subscription cancelled. access remains until period end.");
        await refetchSubscription();
    } catch (error) {
        console.error("Cancel error:", error);
        const msg = error.response?.data?.error || error.message || "Unknown error";
        toast.error(`Failed to cancel: ${msg}`);
    } finally {
        setCancelling(false);
    }
  };

  const handleReinstateSubscription = async () => {
    console.log("Reinstating subscription...", activeSubscription?.id);
    if (!activeSubscription?.id) return;
    setReinstating(true);
    try {
        await base44.functions.invoke('reinstateSubscription', { subscriptionId: activeSubscription.id });
        toast.success("Subscription reinstated successfully!");
        await refetchSubscription();
    } catch (error) {
        console.error("Reinstate error:", error);
        const msg = error.response?.data?.error || error.message || "Unknown error";
        toast.error(`Failed to reinstate: ${msg}`);
    } finally {
        setReinstating(false);
    }
  };

  const handleChangePlan = async (newPlan) => {
    console.log("🔄 handleChangePlan called with:", newPlan);
    console.log("📋 Current subscription plan:", activeSubscription?.plan);
    
    if (activeSubscription?.cancel_at_period_end) return;
    if (!activeSubscription?.id) return;

    const currentPlanName = activeSubscription.plan;
    const isUpgrade = (newPlan === 'unlimited' && currentPlanName !== 'unlimited');

    console.log("📊 Is upgrade?", isUpgrade);

    // For upgrades, navigate to confirmation page
    if (isUpgrade) {
      console.log("✅ Navigating to confirmation page for plan:", newPlan);
      navigate(createPageUrl('ConfirmUpgrade') + `?plan=${newPlan}`);
      return;
    }

    // For downgrades, use existing changeSubscription flow
    console.log(`Downgrading plan to ${newPlan} for sub ${activeSubscription.id}`);
    setChangingPlan(newPlan);
    try {
        const { data } = await base44.functions.invoke('changeSubscription', { 
            newPlan, 
            currentSubId: activeSubscription.id 
        });
        
        const effectiveDate = activeSubscription.current_period_end;
        setDowngradeSuccessDetails({
            date: effectiveDate
        });
        
        await refetchSubscription();
    } catch (error) {
        console.error("Change plan error:", error);
        toast.error("Failed to change plan: " + (error.response?.data?.error || error.message));
    } finally {
        setChangingPlan(null);
    }
  };



  const handleCancelDowngrade = async () => {
    if (!activeSubscription?.id) return;
    setCancellingDowngrade(true);
    try {
        await base44.functions.invoke('cancelDowngrade', { subscriptionId: activeSubscription.id });
        toast.success("Downgrade cancelled. You will remain on Unlimited.");
        await refetchSubscription();
        setDowngradeSuccessDetails(null); // Clear any previous success msg
    } catch (error) {
        console.error("Cancel downgrade error:", error);
        toast.error("Failed to cancel downgrade: " + (error.response?.data?.error || error.message));
    } finally {
        setCancellingDowngrade(false);
    }
  };

  const handleSubscribe = async (plan) => {
    console.log("🚀 handleSubscribe called with plan:", plan);
    
    // If user has active subscription, handle as Upgrade/Downgrade
    if (activeSubscription) {
        console.log("📋 User has active subscription, calling handleChangePlan");
        if (activeSubscription.cancel_at_period_end) {
            toast.error("Your subscription is cancelling. Please reactivate or wait until it ends.");
            return;
        }
        await handleChangePlan(plan);
        return;
    }

    // New subscription - navigate to confirmation page
    console.log("✅ Navigating to confirmation page for new subscription:", plan);
    navigate(createPageUrl('ConfirmUpgrade') + `?plan=${plan}`);
  };

  return (
    <div className="h-full overflow-y-auto bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          onClick={() => navigate('/Dashboard')}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        <div className="flex items-center gap-3 mb-2">
          <div className="p-3 bg-white rounded-xl shadow-sm border border-gray-100">
            <CreditCard className="w-6 h-6 text-blue-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Account & Subscription</h1>
        </div>

        {/* Success Receipt Banner */}
        {showSuccessReceipt && activeSubscription && (
          <Card className="border-green-200 bg-green-50 shadow-sm mb-6">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-green-900 mb-1">Payment Successful!</h3>
                  <p className="text-green-800 text-sm mb-2">
                    Your upgrade to <strong>{activeSubscription.plan === 'unlimited' ? 'Unlimited' : 'Basic'}</strong> is now active.
                  </p>
                  <div className="text-xs text-green-700 space-y-0.5">
                    <p>• Amount charged: ${(activeSubscription.amount / 100).toFixed(2)}</p>
                    <p>• Next billing date: {safeFormat(activeSubscription.current_period_end, 'MMMM do, yyyy')}</p>
                    <p>• Billing frequency: Monthly</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowSuccessReceipt(false)}
                    className="mt-3 text-green-700 hover:text-green-900"
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Expired Subscription Banner */}
        {!activeSubscription && user?.plan === 'expired' && (
          <Card className="border-red-200 bg-red-50 shadow-sm mb-6">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-red-900 mb-1">Subscription Expired</h3>
                  <p className="text-red-800 text-sm">
                    Your subscription has ended. To continue using ChqPlz, please select a plan below.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Active Subscription Section */}
        {activeSubscription && (
            <Card className="border-green-200 bg-green-50 shadow-sm mb-6">
                <CardContent className="p-6">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="space-y-4">
                            {/* Downgrade Confirmation Message */}
                            {downgradeSuccessDetails && (
                                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
                                    <h3 className="text-blue-900 font-bold text-lg">Downgrading to Standard</h3>
                                    <p className="text-blue-800 mt-1">Your plan will change at the end of your current billing period.</p>
                                    <p className="text-blue-800 mt-2 font-medium">Unlimited access remains active until {safeFormat(activeSubscription.current_period_end, 'MMMM do, yyyy')}.</p>
                                    <p className="text-blue-800 mt-1 text-sm">You will not be charged the Unlimited price again after this date.</p>
                                </div>
                            )}

                            {/* 1. Current Plan */}
                            <div>
                                <h3 className="text-sm font-medium text-green-900/70 uppercase tracking-wide">Current Plan</h3>
                                <div className="flex items-baseline gap-2 mt-1">
                                    <span className="text-xl font-bold text-green-900">
                                        {activeSubscription.plan === 'unlimited' ? 'Unlimited' : 'Basic'}
                                    </span>
                                    <span className="text-green-800">
                                        {activeSubscription.amount ? `$${(activeSubscription.amount / 100).toFixed(2)} / ${activeSubscription.interval}` : ''}
                                    </span>
                                </div>
                            </div>

                            {/* 2. Status */}
                            <div>
                                <h3 className="text-sm font-medium text-green-900/70 uppercase tracking-wide">Status</h3>
                                {activeSubscription.cancel_at_period_end ? (
                                    <div className="mt-1 p-3 bg-amber-50 rounded-lg border border-amber-100 text-amber-900">
                                        <p className="font-bold">Cancelling</p>
                                        <p className="text-sm mt-1">You won’t be charged again.</p>
                                        <p className="text-sm">Access remains until {safeFormat(activeSubscription.current_period_end, 'MMMM do, yyyy')}.</p>
                                    </div>
                                ) : activeSubscription.pendingUpdate ? (
                                    <div className="mt-1 p-3 bg-blue-50 rounded-lg border border-blue-100 text-blue-900">
                                        <p className="font-bold">Downgrading</p>
                                        <p className="text-sm mt-1">Change effective: {safeFormat(activeSubscription.pendingUpdate?.date, 'MMMM do, yyyy')}</p>
                                    </div>
                                ) : (
                                    <div className="mt-1">
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium bg-green-100 text-green-800">
                                            Active
                                        </span>
                                    </div>
                                )}
                            </div>

                            {/* 3. Credits */}
                            {activeSubscription.plan !== 'unlimited' && creditsRemaining !== 'Expired' && (
                                <div>
                                    <h3 className="text-sm font-medium text-green-900/70 uppercase tracking-wide">Credits</h3>
                                    <p className="mt-1 text-green-900 font-medium">{creditsRemaining} credits remaining</p>
                                </div>
                            )}

                            {/* 4. Billing */}
                            {!activeSubscription.cancel_at_period_end && !activeSubscription.pendingUpdate && (
                                <div>
                                    <h3 className="text-sm font-medium text-green-900/70 uppercase tracking-wide">Billing</h3>
                                    <p className="mt-1 text-green-900">
                                        Renews on {safeFormat(activeSubscription.current_period_end, 'MMMM do, yyyy')}
                                    </p>
                                </div>
                            )}
                        </div>

                        {!activeSubscription.cancel_at_period_end && !activeSubscription.pendingUpdate ? (
                            <Button 
                                variant="outline" 
                                className="border-green-600 text-green-700 hover:bg-green-100 hover:text-green-800"
                                onClick={handleCancelSubscription}
                                disabled={cancelling}
                            >
                                {cancelling ? <Loader2 className="w-4 h-4 animate-spin" /> : "Cancel Subscription"}
                            </Button>
                        ) : activeSubscription.cancel_at_period_end && (new Date(activeSubscription.current_period_end * 1000) > new Date()) ? (
                            <Button 
                                variant="outline" 
                                className="border-amber-600 text-amber-700 hover:bg-amber-100 hover:text-amber-800"
                                onClick={handleReinstateSubscription}
                                disabled={reinstating}
                            >
                                {reinstating ? <Loader2 className="w-4 h-4 animate-spin" /> : "Reinstate subscription"}
                            </Button>
                        ) : null}
                    </div>
                </CardContent>
            </Card>
        )}

        {/* Debug / Error Section */}
        {(debugUrl || errorDetails) && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-4">
                <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
                    <div className="flex-1">
                        <h3 className="font-semibold text-red-900">Connection Issue</h3>
                        {errorDetails && <p className="text-sm text-red-800 mt-1">Error: {errorDetails}</p>}
                        {debugUrl && (
                            <div className="mt-2">
                                <p className="text-sm text-red-800 mb-2">We generated a secure checkout link, but couldn't redirect you automatically:</p>
                                <a 
                                    href={debugUrl} 
                                    target="_blank" 
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                                >
                                    Click here to pay <ExternalLink className="w-4 h-4" />
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        )}

        <Card className="border-none shadow-md bg-white overflow-hidden">
          <CardHeader className="bg-gradient-to-r from-blue-600 to-blue-800 text-white p-6">
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl">Pricing Plans</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-6 space-y-8">
            <div className="space-y-6">
              {/* Unlimited Plan */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-xl border-2 border-green-500 bg-gradient-to-br from-green-50 to-emerald-50 shadow-md">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-2xl font-bold text-gray-900">Unlimited</h3>
                    <span className="px-2 py-0.5 bg-green-600 text-white text-xs font-bold rounded-full">RECOMMENDED</span>
                  </div>
                  <p className="text-green-700 font-semibold text-lg">For peace of mind.</p>
                  <p className="text-gray-700 text-base">Unlimited address checks. No counting. No surprises.</p>
                  <p className="text-2xl font-bold text-gray-900 mt-3">$49.95 per month.</p>
                </div>
                {activeSubscription?.pendingUpdate?.plan === 'standard' && activeSubscription?.plan === 'unlimited' ? (
                    <Button
                        variant="outline"
                        className="border-blue-600 text-blue-700 hover:bg-blue-50 font-medium whitespace-nowrap min-w-[140px]"
                        onClick={handleCancelDowngrade}
                        disabled={cancellingDowngrade}
                    >
                         {cancellingDowngrade ? <Loader2 className="w-4 h-4 animate-spin" /> : "Cancel Downgrade"}
                    </Button>
                ) : (
                    <Button 
                    className={`font-semibold whitespace-nowrap min-w-[140px] shadow-sm ${
                        activeSubscription?.plan === 'unlimited' 
                        ? 'bg-gray-100 text-gray-500 cursor-default hover:bg-gray-100' 
                        : 'bg-green-600 hover:bg-green-700 text-white'
                    }`}
                    onClick={() => {
                      console.log("🖱️ Unlimited plan button clicked");
                      handleSubscribe('unlimited');
                    }}
                    disabled={
                        !!loading || 
                        changingPlan === 'unlimited' || 
                        (activeSubscription?.plan === 'unlimited') || 
                        (activeSubscription?.cancel_at_period_end) ||
                        (activeSubscription?.pendingUpdate)
                    }
                    >
                    {loading === 'unlimited' || changingPlan === 'unlimited' ? (
                        <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                        </>
                    ) : (
                        activeSubscription?.plan === 'unlimited' ? 'Active' : 
                        activeSubscription ? 'Upgrade' : 'Select Unlimited'
                    )}
                    </Button>
                )}
              </div>

              {/* Basic Plan */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="space-y-1">
                  <h3 className="text-lg font-bold text-gray-900">Basic</h3>
                  <p className="text-gray-600 font-medium">For occasional use.</p>
                  <p className="text-gray-600 text-sm">40 address checks per month.</p>
                  <p className="text-lg font-semibold text-gray-900 mt-2">$9.95 per month.</p>
                </div>
                <Button 
                  variant={activeSubscription?.plan === 'standard' ? "ghost" : "outline"}
                  className={`whitespace-nowrap min-w-[140px] ${
                      activeSubscription?.plan === 'standard' 
                      ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-default hover:bg-gray-100' 
                      : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                  onClick={() => {
                    console.log("🖱️ Standard plan button clicked");
                    handleSubscribe('standard');
                  }}
                  disabled={
                      !!loading || 
                      changingPlan === 'standard' || 
                      (activeSubscription?.plan === 'standard') ||
                      (activeSubscription?.cancel_at_period_end) ||
                      (activeSubscription?.pendingUpdate) // Disable if any update pending
                  }
                >
                  {loading === 'starter' || changingPlan === 'standard' ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    activeSubscription?.plan === 'standard' ? 'Active' : 
                    activeSubscription?.pendingUpdate?.plan === 'standard' ? 'Scheduled' : 
                    activeSubscription ? 'Downgrade' : 'Select Basic'
                  )}
                </Button>
              </div>
            </div>

            <div className="text-center pt-2">
              <p className="text-sm font-medium text-gray-900">
                Good news: Unlimited address reporting is included on all plans.
              </p>
            </div>
            </CardContent>
            </Card>
            </div>
            </div>
            );
}