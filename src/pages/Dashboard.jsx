import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Search, Flag, Shield, ArrowLeft, UserPlus, Loader2, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useNavigate, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import AddressCheckForm from "../components/dashboard/AddressCheckForm";
import ReportAddressForm from "../components/dashboard/ReportAddressForm";
import RecentLookups from "../components/dashboard/RecentLookups";

import { getBillingCache, setBillingCache } from "../components/utils/billingCache";
import TrialBlockedCard from "../components/dashboard/TrialBlockedCard";
import InviteForCreditsModal from "../components/shared/InviteForCreditsModal";

// Inline helper function
const isAdmin = (user) => user?.role === 'admin';

export default function Dashboard() {
  const [currentView, setCurrentView] = useState('menu');
  const [userIsAdmin, setUserIsAdmin] = useState(false);
  const [currentUserEmail, setCurrentUserEmail] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [billingState, setBillingState] = useState(() => getBillingCache() || { plan: 'trial', creditsRemaining: 40 });
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Fetch lookups
  const { data: lookups, isLoading, refetch } = useQuery({
    queryKey: ['addressLookups'],
    queryFn: async () => {
      const allRecords = await base44.entities.AddressLookup.list('-created_date', 1000);
      return allRecords.filter((record) => !record.deletedAt);
    },
    initialData: []
  });

  // Fetch subscription
  const { data: subscriptionData, isLoading: isLoadingSubscription } = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getSubscriptions');
      return res.data;
    }
  });

  const activeSubscription = subscriptionData?.currentSubscription;

  // Refresh billing and credits from server
  const refreshBillingAndCredits = React.useCallback(async (source = 'unknown') => {
    try {
      console.log(`🔄 Dashboard refreshBillingAndCredits() fired from: ${source}`);
      const user = await base44.auth.me();

      // Force fresh subscription fetch
      const { data: subData } = await base44.functions.invoke('getSubscriptions');
      const freshSubscription = subData?.currentSubscription;

      let plan = freshSubscription?.plan || user.plan || 'trial';
      let creditsRemaining;

      if (freshSubscription) {
        if (freshSubscription.plan === 'unlimited') {
          creditsRemaining = 'unlimited';
        } else {
          creditsRemaining = 40 - (user.check_credits_used || 0);
        }
      } else if (user.plan === 'expired') {
        plan = 'expired';
        creditsRemaining = 0;
      } else {
        // Default: trial or any non-subscription user
        plan = user.plan || 'trial';
        creditsRemaining = 40 - (user.check_credits_used || 0);
      }

      const newState = { plan, creditsRemaining, userId: user.id };
      setBillingState(newState);
      setBillingCache(newState);
      console.log(`✅ Billing refreshed from ${source}:`, newState);
    } catch (error) {
      console.error('Error refreshing billing:', error);
    }
  }, []);

  // Check user role and get credits (cache-first, then sync)
  useEffect(() => {
    const checkUserRole = async () => {
      try {
        const user = await base44.auth.me();
        setCurrentUser(user);
        setUserIsAdmin(isAdmin(user));
        setCurrentUserEmail(user?.email);

        // Sync billing state from server
        let plan = activeSubscription?.plan || user.plan || 'trial';
        let creditsRemaining;

        if (activeSubscription) {
          if (activeSubscription.plan === 'unlimited') {
            creditsRemaining = 'unlimited';
          } else {
            creditsRemaining = 40 - (user.check_credits_used || 0);
          }
        } else if (user.plan === 'expired') {
          plan = 'expired';
          creditsRemaining = 0;
        } else {
          // Default: trial or any non-subscription user
          plan = user.plan || 'trial';
          creditsRemaining = 40 - (user.check_credits_used || 0);
        }

        const newState = { plan, creditsRemaining, userId: user.id };
        setBillingState(newState);
        setBillingCache(newState);

      } catch (error) {
        console.error('Error checking user role:', error);
      }
    };

    checkUserRole();
  }, [activeSubscription]);

  // Listen for page focus/visibility to refresh credits (with delayed second poll)
  useEffect(() => {
    const handleFocus = () => {
      console.log('🔍 Window focused - refreshing credits');
      refreshBillingAndCredits('focus');
      // Delayed second poll to catch DB lag
      setTimeout(() => refreshBillingAndCredits('focus-delayed'), 400);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        console.log('👁️ Page visible - refreshing credits');
        refreshBillingAndCredits('visibility');
        // Delayed second poll to catch DB lag
        setTimeout(() => refreshBillingAndCredits('visibility-delayed'), 400);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshBillingAndCredits]);

  // Check for sessionStorage flag on mount
  useEffect(() => {
    const needsRefresh = sessionStorage.getItem('needsCreditsRefresh');
    if (needsRefresh) {
      console.log('🔄 Credits refresh flag detected - refreshing now');
      refreshBillingAndCredits('sessionStorage');
      sessionStorage.removeItem('needsCreditsRefresh');
    }
  }, [refreshBillingAndCredits]);

  // Monitor route changes - refresh when returning to dashboard
  useEffect(() => {
    if (location.pathname === '/' || location.pathname === '/Dashboard' || location.pathname.includes('Dashboard')) {
      console.log('📍 Route changed to Dashboard - refreshing credits');
      refreshBillingAndCredits('routeChange');
    }
  }, [location.pathname, refreshBillingAndCredits]);

  // Listen for credits:changed custom event
  useEffect(() => {
    const handleCreditsChanged = () => {
      console.log('💳 credits:changed event received - refreshing');
      refreshBillingAndCredits('credits:changed');
      // Delayed second poll to catch DB lag
      setTimeout(() => refreshBillingAndCredits('credits:changed-delayed'), 400);
    };

    window.addEventListener('credits:changed', handleCreditsChanged);

    return () => {
      window.removeEventListener('credits:changed', handleCreditsChanged);
    };
  }, [refreshBillingAndCredits]);

  const logoUrl = "https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/a47d1fad7_ChqPlz_Logo_with_TagLine.png";

  if (currentView === 'menu') {
    return (
      <div className="min-h-screen bg-[#EFF6FA]">
        <div className="min-h-screen bg-gradient-to-b from-[#F3F9FC] to-[#E9F3F8]">
        <style>{`
          @keyframes metallicShine {
            0% {
              transform: translateX(-150%) translateY(-150%) rotate(30deg);
              opacity: 0;
            }
            2.5% {
              opacity: 1;
            }
            47.5% {
              opacity: 1;
            }
            50% {
              transform: translateX(250%) translateY(250%) rotate(30deg);
              opacity: 0;
            }
            100% {
              transform: translateX(250%) translateY(250%) rotate(30deg);
              opacity: 0;
            }
          }
          
          .metallic-card {
            position: relative;
            overflow: hidden;
          }
          
          .metallic-card::after {
            content: '';
            position: absolute;
            top: -50%;
            left: -50%;
            width: 200%;
            height: 200%;
            background: linear-gradient(
              120deg,
              rgba(255, 255, 255, 0) 0%,
              rgba(255, 255, 255, 0) 35%,
              rgba(255, 255, 255, 0.3) 45%,
              rgba(255, 255, 255, 0.5) 50%,
              rgba(255, 255, 255, 0.3) 55%,
              rgba(255, 255, 255, 0) 65%,
              rgba(255, 255, 255, 0) 100%
            );
            animation: metallicShine 10s ease-in-out infinite;
            pointer-events: none;
            mix-blend-mode: overlay;
          }
          
          .metallic-card:nth-child(1)::after {
            animation-delay: 0s;
          }
          
          .metallic-card:nth-child(2)::after {
            animation-delay: 0.3s;
          }
          
          .metallic-card:nth-child(3)::after {
            animation-delay: 0.6s;
          }
          
          .metallic-card:nth-child(4)::after {
            animation-delay: 0.9s;
          }
          
          /* Optimize for mobile performance */
          @media (max-width: 768px) {
            .metallic-card::after {
              will-change: transform;
            }
          }
        `}</style>



        {/* Cards - Vertically balanced */}
        <div className="bg-[#EAF4FF] pt-20 pb-4 px-4 flex-1 flex flex-col justify-center min-h-0">
          <div className="max-w-[500px] mx-auto w-full">
                {/* Trial Blocked Card - Show if user plan is expired */}
                {billingState.plan === 'expired' &&
              <div className="mb-4">
                    <TrialBlockedCard />
                  </div>
              }

                <div className="flex gap-3">
            {/* Buttons Stack */}
            <div className="flex-1 flex flex-col gap-3">
              {/* Add Address Card (Red) */}
              <Card
                    className="flex-1 metallic-card border-none shadow-lg bg-white hover:shadow-xl transition-all duration-200 cursor-pointer group overflow-hidden"
                    onClick={() => setCurrentView('report')}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setCurrentView('report');
                      }
                    }}
                    role="button"
                    aria-label="Add Address"
                    style={{ borderRadius: '14px' }}>

                <CardContent className="p-0 h-full">
                  <div className="bg-gradient-to-br from-red-600 to-red-800 p-6 text-white h-full flex items-center">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200 flex-shrink-0">
                        <Flag className="w-7 h-7" />
                      </div>
                      <div className="flex flex-col items-start">
                        <h2 className="text-2xl font-bold leading-none">Report Address</h2>
                        <span className="text-sm text-red-100 font-medium mt-1">Help protect the next tradie</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Check Address Card (Yellow) */}
              <Card
                    className="flex-1 metallic-card border-none shadow-lg bg-white hover:shadow-xl transition-all duration-200 cursor-pointer group overflow-hidden"
                    onClick={() => setCurrentView('check')}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setCurrentView('check');
                      }
                    }}
                    role="button"
                    aria-label="Check Address"
                    style={{ borderRadius: '14px' }}>

                <CardContent className="p-0 h-full">
                  <div className="bg-gradient-to-br from-yellow-500 to-amber-600 p-6 text-white h-full flex items-center">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200 flex-shrink-0">
                        <Search className="w-7 h-7" />
                      </div>
                      <h2 className="text-2xl font-bold">Check Address</h2>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* My Records Card (Green) */}
              <Card
                    className="flex-1 metallic-card border-none shadow-lg bg-white hover:shadow-xl transition-all duration-200 cursor-pointer group overflow-hidden"
                    onClick={() => setCurrentView('records')}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setCurrentView('records');
                      }
                    }}
                    role="button"
                    aria-label="My Records"
                    style={{ borderRadius: '14px' }}>

                <CardContent className="p-0 h-full">
                  <div className="bg-gradient-to-br from-green-600 to-green-800 p-6 text-white h-full flex items-center">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200 flex-shrink-0">
                        <Shield className="w-7 h-7" />
                      </div>
                      <h2 className="text-2xl font-bold">My Records</h2>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

            {/* Share with a mate - Secondary action at bottom */}
            {!userIsAdmin &&
              <button
                onClick={() => setInviteModalOpen(true)}
                className="mt-4 w-full border-2 border-green-200 bg-white hover:bg-green-50 transition-colors rounded-xl py-3 flex items-center justify-center gap-2 text-green-700 font-semibold shadow-sm">

                <Gift className="w-4 h-4" />
                <span className="text-sm">Share with a mate</span>
              </button>
              }

            {/* Admin Panel Card - Only visible for admins */}
            {userIsAdmin &&
              <Card
                className="mt-4 metallic-card border-none shadow-lg bg-white hover:shadow-xl transition-all duration-200 cursor-pointer group overflow-hidden"
                onClick={() => navigate(createPageUrl('Admin'))}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(createPageUrl('Admin'));
                  }
                }}
                role="button"
                aria-label="Admin Panel - Manage records and flags"
                style={{ borderRadius: '14px' }}>

                <CardContent className="p-0">
                  <div className="bg-gradient-to-br from-orange-600 to-amber-700 p-6 text-white">
                    <div className="flex items-center gap-3">
                      <Shield className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200 flex-shrink-0" />
                      <div>
                        <h2 className="text-2xl font-bold">Admin Panel</h2>
                        <p className="text-orange-100 text-sm mt-1">Manage records and flags</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              }
          </div>
        </div>

        <InviteForCreditsModal
            open={inviteModalOpen}
            onOpenChange={setInviteModalOpen} />
        </div>
      </div>);

  }

  if (currentView === 'check') {
    return (
      <div className="min-h-screen bg-[#EFF6FA]">
          <div className="min-h-screen bg-gradient-to-b from-[#F3F9FC] to-[#E9F3F8]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
            <button
              onClick={() => {
                sessionStorage.setItem('needsCreditsRefresh', '1');
                setCurrentView('menu');
              }}
              className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors text-sm font-medium mb-6">

              <ArrowLeft className="w-4 h-4" />
              Back to Menu
            </button>
            

          </div>

          <div className="flex-1 overflow-auto">
            <div className="max-w-[900px] mx-auto px-4 pb-8">
              <AddressCheckForm
                onCheckComplete={refetch}
                onCreditsUpdate={(update) => {
                  setBillingState((prev) => ({ ...prev, ...update }));
                }}
                initialCredits={billingState.creditsRemaining}
                initialPlan={billingState.plan} />

            </div>
          </div>
        </div>
      </div>);

  }

  if (currentView === 'report') {
    return (
      <div className="min-h-screen bg-[#EFF6FA]">
          <div className="min-h-screen bg-gradient-to-b from-[#F3F9FC] to-[#E9F3F8]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
            <button
              onClick={() => {
                sessionStorage.setItem('needsCreditsRefresh', '1');
                setCurrentView('menu');
              }}
              className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors text-sm font-medium mb-6">

              <ArrowLeft className="w-4 h-4" />
              Back to Menu
            </button>
            

          </div>

          <div className="flex-1 overflow-auto">
            <div className="max-w-[900px] mx-auto px-4 pb-8">
              <ReportAddressForm onReportComplete={() => {
                sessionStorage.setItem('needsCreditsRefresh', '1');
                refetch();
                setCurrentView('menu');
              }} />
            </div>
          </div>
        </div>
      </div>);

  }

  if (currentView === 'records') {
    return (
      <div className="min-h-screen bg-[#EFF6FA]">
          <div className="min-h-screen bg-gradient-to-b from-[#F3F9FC] to-[#E9F3F8]">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
            <button
              onClick={() => {
                sessionStorage.setItem('needsCreditsRefresh', '1');
                setCurrentView('menu');
              }}
              className="flex items-center gap-2 text-gray-500 hover:text-gray-900 transition-colors text-sm font-medium mb-6">

              <ArrowLeft className="w-4 h-4" />
              Back to Menu
            </button>

            <div className="rounded-2xl bg-gradient-to-br from-green-600 to-green-800 text-white px-6 py-6 mb-6 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Shield className="w-7 h-7" />
                </div>
                <h1 className="text-2xl font-bold">My Records</h1>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <div className="max-w-[900px] mx-auto px-4 pb-8">
              <RecentLookups lookups={lookups} isLoading={isLoading} onDataChange={() => {
                sessionStorage.setItem('needsCreditsRefresh', '1');
                refetch();
              }} currentUserEmail={currentUserEmail} />
            </div>
          </div>
        </div>
      </div>);

  }

  return null;
}