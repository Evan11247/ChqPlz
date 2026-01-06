
import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { LayoutDashboard, Shield, LogOut, AlertTriangle, Info, ArrowLeft, User, StickyNote, MessageSquare, Gift } from "lucide-react";
import { base44 } from "@/api/base44Client";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  SidebarProvider,
  SidebarTrigger,
  useSidebar } from
"@/components/ui/sidebar";
import { toast } from "sonner";
import SessionTimeout from "@/components/shared/SessionTimeout";
import BusinessDetailsModal from "@/components/shared/BusinessDetailsModal";
import BusinessConfirmModal from "@/components/shared/BusinessConfirmModal";
import CustomerFeedbackModal from "@/components/shared/CustomerFeedbackModal";
import InviteForCreditsModal from "@/components/shared/InviteForCreditsModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNewFeedbackCount } from "@/components/hooks/useNewFeedbackCount";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import InviteMateButton from "@/components/shared/InviteMateButton";

// Feature flag - set to 'true' to enable full ABN verification
const ENABLE_ABN_VERIFICATION = true;

// Detect preview environment (Base44 preview URLs contain '-preview' in hostname)
const IS_PREVIEW_ENV = window.location.hostname.includes('-preview') ||
window.location.hostname.includes('localhost') ||
import.meta.env.VITE_APP_ENV === 'preview';

// Inline helper functions
const isAdmin = (user) => user?.role === 'admin' || user?.role === 'superAdmin' || user?.role === 'owner';
const isSuperAdmin = (user) => user?.role === 'superAdmin';
const needsBusinessDetails = (user) => {
  if (!user) return false;
  if (isAdmin(user)) return false;

  // If ABN verification is disabled, only check for business confirmation
  if (!ENABLE_ABN_VERIFICATION) {
    return !user.isBusinessConfirmed;
  }

  // Full ABN verification enabled
  return !(user.business_name && user.abn && user.business_address && user.abn_status);
};

const allNavigationItems = [
{
  title: "Dashboard",
  url: createPageUrl("Dashboard"),
  icon: LayoutDashboard,
  requiresAdmin: false
},
{
  title: "Admin Panel",
  url: createPageUrl("Admin"),
  icon: Shield,
  requiresAdmin: true
},
{
  title: "Admin Notes",
  url: createPageUrl("AdminNotes"),
  icon: StickyNote,
  requiresAdmin: true,
  requiresSuperAdmin: true
}];


function LayoutContent({ children, user, logoUrl }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { setOpenMobile, isMobile, toggleSidebar } = useSidebar();
  const [showBusinessModal, setShowBusinessModal] = React.useState(false);
  const [businessDetailsComplete, setBusinessDetailsComplete] = React.useState(false);
  const [contactModalOpen, setContactModalOpen] = React.useState(false);
  const [inviteModalOpen, setInviteModalOpen] = React.useState(false);
  const queryClient = useQueryClient();
  const { data: newFeedbackCount } = useNewFeedbackCount();

  // Fetch subscription for header
  const { data: subscriptionData } = useQuery({
    queryKey: ['subscription'],
    queryFn: async () => {
      const res = await base44.functions.invoke('getSubscriptions');
      return res.data;
    },
    enabled: !!user
  });

  const activeSubscription = subscriptionData?.currentSubscription;

  // Billing state for header
  const [billingState, setBillingState] = React.useState({ plan: 'trial', creditsRemaining: 40 });

  React.useEffect(() => {
    if (user) {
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
        plan = user.plan || 'trial';
        creditsRemaining = 40 - (user.check_credits_used || 0);
      }

      setBillingState({ plan, creditsRemaining });
    }
  }, [user, activeSubscription]);

  // Preview mode gating: non-admins in preview cannot access business details modal
  const isNonAdminInPreview = IS_PREVIEW_ENV && user && !isAdmin(user);

  // Refresh feedback count when modal closes
  const handleFeedbackModalChange = React.useCallback((open) => {
    setContactModalOpen(open);
    if (!open) {
      queryClient.invalidateQueries({ queryKey: ['newFeedbackCount'] });
    }
  }, [queryClient]);

  // Check authentication and redirect if needed
  React.useEffect(() => {
    const checkAuth = async () => {
      const publicPages = [createPageUrl('Login'), createPageUrl('SignUp')];
      const isPublicPage = publicPages.some((page) => location.pathname.includes(page));

      if (isPublicPage) return;

      try {
        const currentUser = await base44.auth.me();
        if (!currentUser) {
          base44.auth.redirectToLogin();
        }
      } catch (error) {
        base44.auth.redirectToLogin();
      }
    };

    checkAuth();
  }, [location.pathname, navigate]);

  // Check if business details are required (ADMINS EXEMPT)
  React.useEffect(() => {
    const publicPages = [createPageUrl('Login'), createPageUrl('SignUp')];
    const isPublicPage = publicPages.some((page) => location.pathname.includes(page));

    if (isPublicPage || !user) {
      setShowBusinessModal(false);
      return;
    }

    // ADMINS FULLY EXEMPT - no business details required
    if (isAdmin(user)) {
      setShowBusinessModal(false);
      setBusinessDetailsComplete(true);
      return;
    }

    // PREVIEW MODE GATING: Non-admins in preview cannot see business details modal
    if (IS_PREVIEW_ENV && !isAdmin(user)) {
      setShowBusinessModal(false);
      setBusinessDetailsComplete(true); // Treat as complete to bypass checks
      return;
    }

    // Regular users (production): check if business details are complete
    if (needsBusinessDetails(user)) {
      setShowBusinessModal(true);
      setBusinessDetailsComplete(false);
    } else {
      setShowBusinessModal(false);
      setBusinessDetailsComplete(true);
    }
  }, [user, location.pathname]);

  const handleBusinessDetailsComplete = () => {
    setShowBusinessModal(false);
    setBusinessDetailsComplete(true);
    window.location.reload(); // Refresh to get updated user data
  };

  // Filter navigation items based on user role
  const navigationItems = React.useMemo(() => {
    if (!user) {
      return allNavigationItems.filter((item) => !item.requiresAdmin);
    }

    return allNavigationItems.filter((item) => {
      // Hide items that require admin if user is not admin
      if (item.requiresAdmin && !isAdmin(user)) {
        return false;
      }
      // Hide items that require superAdmin
      if (item.requiresSuperAdmin && !isSuperAdmin(user)) {
        return false;
      }
      return true;
    });
  }, [user]);

  // Close sidebar on route change (mobile)
  React.useEffect(() => {
    if (isMobile) {
      setOpenMobile(false);
    }
  }, [location.pathname, isMobile, setOpenMobile]);

  const handleNavigation = (url) => {
    navigate(url);
    // Close mobile sidebar after navigation
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleKeyDown = (e, url) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleNavigation(url);
    }
  };

  const handleLogout = async () => {
    try {
      // Log the logout action
      const currentUser = await base44.auth.me().catch(() => null);
      if (currentUser) {
        await base44.entities.LoginAttempt.create({
          username: currentUser.email || currentUser.username,
          user_id: currentUser.id,
          success: false,
          failure_reason: 'USER_LOGOUT',
          ip_address: 'client-side',
          user_agent: navigator.userAgent
        }).catch((err) => console.error('Failed to log logout:', err));
      }

      await base44.auth.logout();
      navigate(createPageUrl('Dashboard')); // Base44 will redirect to login
      toast.success('Logged out successfully');
    } catch (error) {
      console.error("Logout failed:", error);
      toast.error('Failed to log out');
    }
  };

  // Don't show sidebar on login/signup pages
  const publicPages = [createPageUrl('Login'), createPageUrl('SignUp')];
  const isPublicPage = publicPages.some((page) => location.pathname.includes(page));

  if (isPublicPage) {
    return <div className="min-h-screen">{children}</div>;
  }

  // Preview mode placeholder for non-admin users
  if (isNonAdminInPreview) {
    return (
      //<div className="h-screen flex items-center justify-center bg-gray-100">
      <div className="flex-1 flex flex-col justify-start px-4 pt-16 pb-4 min-h-0">
        <div className="text-center p-8 rounded-2xl bg-white shadow-xl max-w-md mx-4">
          <Shield className="w-16 h-16 text-blue-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Admin-Only Preview</h2>
          <p className="text-gray-600 mb-4">
            Business Details configuration is only available to admins in preview mode.
          </p>
          <p className="text-sm text-gray-500">
            This feature will be available to all users in production.
          </p>
        </div>
      </div>);

  }

  // Show warning banner if ABN not found BUT ONLY FOR NON-ADMIN USERS
  const showAbnWarning = user &&
  !isAdmin(user) &&
  ENABLE_ABN_VERIFICATION &&
  user.abn_status === 'not_found' &&
  businessDetailsComplete;

  return (
    <div className="h-screen flex w-full bg-gray-50 overflow-hidden">
      {/* Session Timeout Monitor */}
      <SessionTimeout />
      
      {/* Business Details Modal - Show appropriate modal based on feature flag */}
      {showBusinessModal && !isAdmin(user) && (
      ENABLE_ABN_VERIFICATION ?
      <BusinessDetailsModal
        open={showBusinessModal}
        onComplete={handleBusinessDetailsComplete}
        user={user} /> :


      <BusinessConfirmModal
        open={showBusinessModal}
        onComplete={handleBusinessDetailsComplete}
        user={user} />)


      }
      
      <Sidebar className="border-r border-gray-200 bg-white" role="navigation" aria-label="Main navigation">
        <SidebarHeader className="border-b border-gray-200 px-4 py-3">
          <div className="flex items-center gap-3">
            <img
              src={logoUrl}
              alt="ChqPl" className="h-[80px] w-auto object-contain mix-blend-multiply drop-shadow-[0_6px_12px_rgba(0,0,0,0.15)] block" />


            <div className="flex flex-col">
              <span className="font-bold text-gray-900 text-sm leading-tight"></span>
              <span className="text-xs text-gray-500 leading-tight">Menu & account</span>
            </div>
          </div>
        </SidebarHeader>
        
        <SidebarContent className="p-3 flex flex-col gap-4">
          <button
            onClick={() => navigate(createPageUrl('Dashboard'))}
            className="w-full text-left text-sm px-3 py-2 rounded-lg hover:bg-gray-100 flex items-center gap-2 text-gray-700 transition-colors">

            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex flex-col gap-3 pt-2 border-t border-gray-100">
            <div>
              <p className="text-xs text-gray-500 font-medium mb-1">Signed in as</p>
              <p className="text-sm font-medium text-gray-900 truncate">{user?.email}</p>
            </div>
            
            <div className="flex flex-col gap-2">
              <button
                onClick={() => navigate('/AccountSubscription')}
                className="w-full text-sm px-3 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium transition-colors">

                Account & subscription
              </button>

              <button
                onClick={() => setContactModalOpen(true)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-700 font-medium transition-colors flex items-center justify-center gap-2 relative">

                <MessageSquare className="w-4 h-4" />
                Customer Feedback
                {newFeedbackCount > 0 && isAdmin(user) &&
                <Badge variant="destructive" className="ml-1 h-5 min-w-[20px] px-1.5 flex items-center justify-center rounded-full text-[10px] leading-none">
                    {newFeedbackCount}
                  </Badge>
                }
              </button>

              <button
                onClick={handleLogout}
                className="w-full text-sm px-3 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 font-medium flex items-center justify-center gap-2 transition-colors">

                <LogOut className="w-4 h-4" />
                Log out
              </button>
            </div>
          </div>
        </SidebarContent>
      </Sidebar>

      <main className="flex-1 flex flex-col h-full overflow-hidden">
        {/* Fixed Header */}
        {!location.pathname.includes('Admin') &&
        <header className="sticky top-0 z-40 safe-area-top">
          <div className="bg-[#D9EAFF] border-b border-[#BFEFEB]">
            <div className="mx-auto max-w-6xl px-4 sm:px-6">
              <div className="bg-[#D9EAFF] h-[120px] sm:h-[140px] flex items-center justify-between">
                
                {/* Logo (bigger + always visible) */}
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={logoUrl}
                    alt="ChqPlz"
                    className="w-auto h-20 sm:h-24 object-contain mix-blend-multiply block" />

                </div>

                {/* Status pill (clickable -> Account & Subscription) */}
                <button
                  onClick={() => navigate("/AccountSubscription")}
                  className="hidden sm:inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold bg-white/70 border border-[#8FE3DC] text-slate-700 hover:bg-white transition">

                  {activeSubscription ?
                  activeSubscription.plan === 'unlimited' ? 'Unlimited Plan' : 'Standard Plan' :

                  billingState.plan === 'expired' ? 'Subscription Expired' :
                  <>
                        Trial
                        {typeof billingState.creditsRemaining === 'number' &&
                    <> · {billingState.creditsRemaining} credits remaining</>
                    }
                      </>

                  }
                </button>

                {/* Right actions */}
                <div className="flex items-center gap-3">
                  {/* Mobile status (compact) */}
                  <button
  onClick={() => navigate("/AccountSubscription")}
  className="sm:hidden inline-flex items-center shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold bg-white/70 border border-[#BFEFEB] text-slate-700"
>
  {activeSubscription ? (
    activeSubscription.plan === "unlimited" ? "Unlimited" : "Standard"
  ) : billingState.plan === "expired" ? (
    "Expired"
  ) : (
    <>
  Trial
  {typeof billingState.creditsRemaining === "number" ? (
    <> · {billingState.creditsRemaining} credits remaining</>
  ) : null}
</>
  )}
</button>

                  {/* Profile / menu button */}
                  <button
                    onClick={toggleSidebar}
                    className="bg-white rounded-full p-2 shadow-md hover:shadow-lg transition-all duration-200 h-9 w-9 flex items-center justify-center border border-gray-200"
                    aria-label="Toggle account menu">
                    <User className="w-5 h-5 text-[#0F2B63]" />
                  </button>
                </div>

              </div>
            </div>
          </div>
        </header>
        }




          {/* ABN Warning Banner - ONLY FOR NON-ADMIN USERS */}
          {showAbnWarning &&
        <div className="bg-amber-50 border-b-2 border-amber-400 px-4 py-3">
              <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
                  <p className="text-sm text-amber-900">
                    <strong>Notice:</strong> We couldn't verify your ABN via ABR. Please update your ABN to continue using the app without limitations.
                  </p>
                </div>
                <Button
              variant="outline"
              size="sm"
              onClick={() => setShowBusinessModal(true)}
              className="border-amber-400 text-amber-700 hover:bg-amber-100 whitespace-nowrap">

                  Update ABN
                </Button>
              </div>
            </div>
        }

        <div className="flex-1 overflow-y-auto relative z-20">
          {children}
        </div>
      </main>
      
      <CustomerFeedbackModal
        open={contactModalOpen}
        onOpenChange={handleFeedbackModalChange}
        user={user} />

      <InviteForCreditsModal
        open={inviteModalOpen}
        onOpenChange={setInviteModalOpen} />

      </div>);

}

export default function Layout({ children, currentPageName }) {
  const [user, setUser] = React.useState(null);

  // NOTE: We moved useLocation and other router hooks to LayoutContent to be safe,
  // but we still need a way to get the user at the top level for context.
  // base44.auth.me() is safe to call anywhere.

  React.useEffect(() => {
    // Using window.location.pathname as a fallback if useLocation causes issues at this level,
    // although Layout should be inside Router.
    const publicPages = ['/Login', '/SignUp'];
    const isPublicPage = publicPages.some((p) => window.location.pathname.includes(p));

    if (!isPublicPage) {
      base44.auth.me().then(setUser).catch(() => {
        setUser(null);
      });
    } else {
      setUser(null);
    }
  }, []);

  // Load Google Places API - SINGLE LOADING MECHANISM
  React.useEffect(() => {
    // Check if already loaded
    if (window.__mapsLoaded || document.getElementById('google-maps-script')) {
      console.log('📍 Google Maps already loaded');
      return;
    }

    const GOOGLE_MAPS_KEY = "AIzaSyAnPykqfZW_CxpCFxVd67gcrzT2kMFSd_Y";

    // Mark as loading
    window.__mapsLoaded = true;
    window.googlePlacesAPIStatus = 'loading';

    console.log('🔄 Loading Google Maps API...');

    // Create script element
    const script = document.createElement('script');
    script.id = 'google-maps-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${GOOGLE_MAPS_KEY}&libraries=places&v=weekly&callback=initGoogleMaps`;
    script.async = true;
    script.defer = true;

    // Define the callback BEFORE adding the script
    window.initGoogleMaps = () => {
      if (window.google?.maps?.places && window.google?.maps?.Geocoder) {
        window.googlePlacesAPIStatus = 'ready';
        console.log('✅ Google Maps API loaded and ready');
      } else {
        window.googlePlacesAPIStatus = 'error';
        console.error('❌ Google Maps loaded but missing components');
      }
    };

    // Handle script loading errors
    script.onerror = (error) => {
      window.googlePlacesAPIStatus = 'error';
      console.error('❌ Failed to load Google Maps script:', error);
      console.log('🔧 Check: API key validity, referer restrictions, enabled APIs (Maps JavaScript, Places, Geocoding)');

      if (!sessionStorage.getItem('mapsErrorShown')) {
        toast.error('Maps autocomplete unavailable. Manual entry still works.');
        sessionStorage.setItem('mapsErrorShown', 'true');
      }
    };

    // Append script to document
    document.head.appendChild(script);

    // Cleanup on unmount
    return () => {
      const existingScript = document.getElementById('google-maps-script');
      if (existingScript) {
        existingScript.remove();
      }
      if (window.initGoogleMaps) {
        delete window.initGoogleMaps;
      }
      window.__mapsLoaded = false;
    };
  }, []);

  // https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/71f428ad0_ChpPlz_TM_KBYG.png
  //https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/a47d1fad7_ChqPlz_Logo_with_TagLine.png
  //https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/0fce89ff3_ChpPlz_TM_KBYG.png ChqPlz_Logo_with_.png
  const logoUrl = "https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/71f428ad0_ChpPlz_TM_KBYG.png";return (
    <SidebarProvider>
      <style>{`
        :root {
          --primary-blue: #1F4E79;
          --primary-blue-dark: #263A55;
          --primary-orange: #E36414;
          --primary-orange-dark: #C75410;
          --success-color: #1B5E20;
          --warning-color: #FFB300;
          --error-color: #C62828;
          --text-light: #F2F5F8;
          --text-dark: #212121;
          --header-height: 64px;
        }
        
        /* Enhanced Metallic Blue - Realistic sheen with highlights and shadows */
        .metallic-blue {
          background: linear-gradient(145deg, #1F4E79 0%, #3566A9 40%, #1C3D63 100%);
          position: relative;
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.25),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4),
            0 6px 16px rgba(31, 78, 121, 0.5),
            0 2px 4px rgba(0, 0, 0, 0.3);
        }
        
        .metallic-blue::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 50%;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, transparent 100%);
          pointer-events: none;
          border-radius: inherit;
        }
        
        /* Enhanced Metallic Orange - Vibrant metallic finish */
        .metallic-orange {
          background: linear-gradient(145deg, #E36414 0%, #FF8C42 40%, #B84900 100%);
          position: relative;
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.3),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4),
            0 6px 16px rgba(227, 100, 20, 0.5),
            0 2px 4px rgba(0, 0, 0, 0.3);
        }
        
        .metallic-orange::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 50%;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, transparent 100%);
          pointer-events: none;
          border-radius: inherit;
        }
        
        .metallic-orange-light {
          background: rgba(227, 100, 20, 0.1);
        }
        
        .metallic-orange-dark {
          color: #C75410;
        }
        
        /* Enhanced Metallic Green - Deep metallic emerald */
        .metallic-green {
          background: linear-gradient(145deg, #1B5E20 0%, #2E7D32 40%, #0D3C13 100%);
          position: relative;
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.2),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4),
            0 6px 16px rgba(27, 94, 32, 0.5),
            0 2px 4px rgba(0, 0, 0, 0.3);
        }
        
        .metallic-green::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 50%;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, transparent 100%);
          pointer-events: none;
          border-radius: inherit;
        }
        
        /* Enhanced Metallic Amber - Warm golden metallic */
        .metallic-amber {
          background: linear-gradient(145deg, #FFB300 0%, #FFD54F 40%, #F57F17 100%);
          position: relative;
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.35),
            inset 0 -2px 4px rgba(0, 0, 0, 0.3),
            0 6px 16px rgba(255, 179, 0, 0.5),
            0 2px 4px rgba(0, 0, 0, 0.2);
        }
        
        .metallic-amber::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 50%;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.25) 0%, transparent 100%);
          pointer-events: none;
          border-radius: inherit;
        }
        
        /* Enhanced Metallic Red - Bold crimson metallic */
        .metallic-red {
          background: linear-gradient(145deg, #C62828 0%, #E53935 40%, #8E0000 100%);
          position: relative;
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.2),
            inset 0 -2px 4px rgba(0, 0, 0, 0.4),
            0 6px 16px rgba(198, 40, 40, 0.5),
            0 2px 4px rgba(0, 0, 0, 0.3);
        }
        
        .metallic-red::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 50%;
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.15) 0%, transparent 100%);
          pointer-events: none;
          border-radius: inherit;
        }
        
        /* Metallic background panel - brushed steel effect */
        .metallic-panel {
          background: linear-gradient(180deg, #121821 0%, #1C2733 100%);
          box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.5);
        }
        
        /* Enhanced text with subtle shadow for polish */
        .metallic-blue,
        .metallic-orange,
        .metallic-green,
        .metallic-amber,
        .metallic-red {
          color: #F2F5F8;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
        }
        
        /* Hover effects for metallic elements */
        .metallic-blue:hover {
          background: linear-gradient(145deg, #2456A0 0%, #4178C4 40%, #1F4879 100%);
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.3),
            inset 0 -2px 4px rgba(0, 0, 0, 0.35),
            0 8px 20px rgba(31, 78, 121, 0.6),
            0 3px 6px rgba(0, 0, 0, 0.25);
        }
        
        .metallic-orange:hover {
          background: linear-gradient(145deg, #FF7829 0%, #FFA85E 40%, #D05000 100%);
          box-shadow: 
            inset 0 2px 4px rgba(255, 255, 255, 0.35),
            inset 0 -2px 4px rgba(0, 0, 0, 0.35),
            0 8px 20px rgba(227, 100, 20, 0.6),
            0 3px 6px rgba(0, 0, 0, 0.25);
        }
        
        .page-transition {
          animation: fadeSlideIn 200ms ease-out;
        }
        
        @keyframes fadeSlideIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @supports (padding: env(safe-area-inset-top)) {
          .safe-area-top {
            padding-top: env(safe-area-inset-top, 0);
          }
          .safe-area-bottom {
            padding-bottom: env(safe-area-inset-bottom, 0);
          }
        }

        /* Google Places Autocomplete styling */
        .pac-container {
          background-color: #fff;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
          border: 2px solid #e5e7eb;
          margin-top: 4px;
          font-family: inherit;
          z-index: 10000;
        }
        
        .pac-item {
          padding: 12px 16px;
          cursor: pointer;
          border-top: 1px solid #f3f4f6;
          font-size: 14px;
        }
        
        .pac-item:first-child {
          border-top: none;
        }
        
        .pac-item:hover {
          background-color: #eff6ff;
        }
        
        .pac-item-query {
          color: #1f2937;
          font-weight: 500;
        }
        
        .pac-matched {
          font-weight: 700;
          color: #1F4E79;
        }
        
        .pac-icon {
          display: none;
        }
        /* Radix Dialog scroll fix */
[data-radix-dialog-content]{
  max-height: 90vh !important;
  overflow-y: auto !important;
  -webkit-overflow-scrolling: touch;
}
[data-radix-dialog-overlay]{
  overflow: auto;
}
      `}</style>
      <LayoutContent user={user} logoUrl={logoUrl}>
        {children}
      </LayoutContent>
    </SidebarProvider>);

}
