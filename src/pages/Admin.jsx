import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { Shield, HelpCircle, ArrowLeft } from "lucide-react";

import LookupsTable from "../components/admin/LookupsTable";
import AdminStats from "../components/admin/AdminStats";
import AdminSummary from "../components/admin/AdminSummary";
import ClearAllDataCard from "../components/admin/ClearAllDataCard";
import SubscribersManager from "../components/admin/SubscribersManager";
import ApiAccessLogs from "../components/admin/ApiAccessLogs";
import AdminNotesTab from "../components/admin/AdminNotesTab";
import PlansBillingOverview from "../components/admin/PlansBillingOverview";
import FeedbackManager from "../components/admin/FeedbackManager";
import ActiveUsersModal from "../components/admin/ActiveUsersModal";
import Last24HoursModal from "../components/admin/Last24HoursModal";
import AuditLegendModal from "../components/admin/AuditLegendModal";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useNewFeedbackCount } from "@/components/hooks/useNewFeedbackCount";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

// Relaxed admin check so you don't get locked out
const isAdmin = (user) => {
  if (!user || !user.role) return false;
  const role = String(user.role).toLowerCase();
  return (
    role === "admin" ||
    role === "owner" ||
    role === "creator" ||
    role === "superuser" ||
    role.includes("admin")
  );
};

export default function Admin() {
  const navigate = useNavigate();

  const [isCheckingAuth, setIsCheckingAuth] = React.useState(true);
  const [tableFilter, setTableFilter] = React.useState("all");
  const [activeUsersOpen, setActiveUsersOpen] = React.useState(false);
  const [activeUsers, setActiveUsers] = React.useState([]);
  const [activeUsersLoading, setActiveUsersLoading] = React.useState(false);
  const [last24HoursOpen, setLast24HoursOpen] = React.useState(false);
  const [last24HoursData, setLast24HoursData] = React.useState([]);
  const [last24HoursLoading, setLast24HoursLoading] = React.useState(false);
  const [auditLegendOpen, setAuditLegendOpen] = React.useState(false);
  const [billingDebugLoading, setBillingDebugLoading] = React.useState(false);
  const { data: newFeedbackCount } = useNewFeedbackCount();

  const lookupsTableRef = useRef(null);

  // --- AUTH CHECK -----------------------------------------------------------
  useEffect(() => {
    const checkAdminAccess = async () => {
      try {
        const user = await base44.auth.me();

        // Log attempt (non-blocking)
        base44.entities.LoginAttempt.create({
          username: user.email || user.username,
          user_id: user.id,
          success: isAdmin(user),
          failure_reason: !isAdmin(user) ? "INSUFFICIENT_PERMISSIONS" : null,
          ip_address: "client-side",
          user_agent: navigator.userAgent,
        }).catch(() => {});

        if (!isAdmin(user)) {
          toast.error("Admin access required — insufficient permissions");
          navigate(createPageUrl("Dashboard"));
        } else {
          setIsCheckingAuth(false);
        }
      } catch (error) {
        toast.error("Authentication error — please log in");
        navigate(createPageUrl("Dashboard"));
      }
    };

    checkAdminAccess();
  }, [navigate]);

  // --- DATA FETCH -----------------------------------------------------------
  const { data: lookups = [], isLoading, refetch } = useQuery({
    queryKey: ["allAddressLookups"],
    queryFn: () => base44.entities.AddressLookup.list("-created_date", 1000),
    enabled: !isCheckingAuth,
  });

  const scrollToTable = () => {
    setTimeout(() => {
      if (lookupsTableRef.current) {
        lookupsTableRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 100);
  };

  // --- HANDLERS -------------------------------------------------------------
  const handleStatClick = async (action) => {
    if (action === "activeFlags") {
      setTableFilter("pending");
      scrollToTable();
      return;
    }

    if (action === "totalRecords") {
      setTableFilter("all");
      scrollToTable();
      return;
    }

    if (action === "activeUsers") {
      setActiveUsersOpen(true);
      setActiveUsersLoading(true);
      try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const [checkLogs, allUsers] = await Promise.all([
          base44.entities.CheckLog.list("-created_date", 5000),
          base44.entities.User.list(),
        ]);

        const userStats = {};

        checkLogs.forEach((log) => {
          const email = log.userEmail || log.created_by;
          if (!email) return;

          if (!userStats[email]) {
            userStats[email] = {
              email,
              totalChecks: 0,
              lastActive: null,
            };
          }

          userStats[email].totalChecks += 1;
          const logDate = new Date(log.created_date);
          if (
            !userStats[email].lastActive ||
            logDate > new Date(userStats[email].lastActive)
          ) {
            userStats[email].lastActive = log.created_date;
          }
        });

        const activeUsersList = Object.values(userStats)
          .filter(
            (u) =>
              u.lastActive && new Date(u.lastActive) > thirtyDaysAgo
          )
          .map((u) => {
            const userRecord = allUsers.find((usr) => usr.email === u.email);
            return {
              ...u,
              name: userRecord?.full_name || u.email.split("@")[0],
              role: userRecord?.role || "user",
            };
          })
          .sort((a, b) => b.totalChecks - a.totalChecks);

        setActiveUsers(activeUsersList);
      } catch (error) {
        toast.error("Failed to load active users");
      } finally {
        setActiveUsersLoading(false);
      }

      return;
    }

    if (action === "last24Hours") {
      setLast24HoursOpen(true);
      setLast24HoursLoading(true);

      try {
        const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const [checkLogs, apiLogs] = await Promise.all([
          base44.entities.CheckLog.list("-created_date", 1000),
          base44.entities.ApiAccessLog.list("-created_date", 500),
        ]);

        const recentChecks = [];

        checkLogs.forEach((log) => {
          const logDate = new Date(log.created_date);
          if (logDate > twentyFourHoursAgo) {
            recentChecks.push({
              timestamp: log.created_date,
              address: log.addressNorm,
              phone:
                log.phoneHash &&
                log.phoneHash !==
                  "5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9",
              result: log.result,
              user: log.userEmail || log.created_by,
              ipAddress: "N/A",
              source: "Web App",
            });
          }
        });

        apiLogs.forEach((log) => {
          const logDate = new Date(log.timestamp || log.created_date);
          if (logDate > twentyFourHoursAgo) {
            recentChecks.push({
              timestamp: log.timestamp || log.created_date,
              address: log.address,
              phone: log.phone && log.phone !== "N/A",
              result: log.result,
              user: log.source || "API",
              ipAddress: log.requesterIP || "N/A",
              source: log.source || "API",
            });
          }
        });

        recentChecks.sort(
          (a, b) => new Date(b.timestamp) - new Date(a.timestamp)
        );

        setLast24HoursData(recentChecks);
      } catch (error) {
        toast.error("Failed to load activity");
      } finally {
        setLast24HoursLoading(false);
      }

      return;
    }
  };

  const handleBillingDebug = async () => {
    setBillingDebugLoading(true);
    try {
        const { data } = await base44.functions.invoke('createCheckoutSession', { 
            plan: 'starter',
            dryRun: true 
        });
        
        console.log("Billing Debug Result:", data);
        
        if (data.success && data.dryRun) {
            toast.success("Billing Config OK", {
                description: `Env: ${data.diagnostics.environment}, Price: ${data.diagnostics.priceId?.substring(0,10)}...`
            });
            // Show detailed alert
            alert(JSON.stringify(data.diagnostics, null, 2));
        } else {
            toast.error("Billing Config Failed");
            alert(JSON.stringify(data, null, 2));
        }
    } catch (err) {
        console.error("Debug failed", err);
        toast.error("Debug call failed: " + err.message);
    } finally {
        setBillingDebugLoading(false);
    }
  };

  // --- RENDER GUARD ---------------------------------------------------------
  if (isCheckingAuth) return null;

  // --- RENDER ---------------------------------------------------------------
  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <div className="flex-1 overflow-auto">
        <div className="max-w-[1200px] mx-auto px-4 py-6 space-y-4">

          {/* Back to Menu row (same style as Check / Add Address) */}
          <button
            type="button"
            onClick={() => navigate(createPageUrl("Dashboard"))}
            className="inline-flex items-center text-sm text-slate-600 hover:text-slate-900 mb-1"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            Back to Menu
          </button>

          {/* Banner styled like your big pill banners */}
          <div className="rounded-2xl bg-gradient-to-r from-orange-600 to-amber-700 text-white px-5 py-4 md:px-8 md:py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="hidden sm:block bg-white/15 rounded-xl p-2">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-white/70 mb-0.5">
                  Admin Tools
                </p>
                <h1 className="text-xl md:text-2xl font-semibold">
                  Data Reviewer Panel
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setAuditLegendOpen(true)}
                className="bg-white/10 border-white/70 text-white hover:bg-white/20 hover:text-white"
              >
                <HelpCircle className="w-4 h-4 mr-2" />
                Audit Legend
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(createPageUrl("Documentation"))}
                className="bg-white/10 border-white/70 text-white hover:bg-white/20 hover:text-white"
              >
                <HelpCircle className="w-4 h-4 mr-2" />
                System Docs
              </Button>
            </div>
          </div>

          {/* Tabs + Content */}
          <Tabs defaultValue="records" className="w-full">
            <TabsList className="grid w-full grid-cols-3 lg:grid-cols-6 h-auto gap-2 mb-6 bg-white">
              <TabsTrigger value="records">Address Records</TabsTrigger>
              <TabsTrigger value="billing">Plans & Billing</TabsTrigger>
              <TabsTrigger value="subscribers">API Subscribers</TabsTrigger>
              <TabsTrigger value="logs">API Access Logs</TabsTrigger>
              <TabsTrigger value="notes">Admin Notes</TabsTrigger>
              <TabsTrigger value="feedback" className="gap-2">
                Feedback
                {newFeedbackCount > 0 && (
                  <Badge variant="destructive" className="h-5 min-w-[20px] px-1.5 flex items-center justify-center rounded-full text-[10px] leading-none">
                    {newFeedbackCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="records" className="space-y-6">
              <AdminSummary />
              <AdminStats lookups={lookups} onStatClick={handleStatClick} />
              <div ref={lookupsTableRef}>
                <LookupsTable
                  lookups={lookups}
                  isLoading={isLoading}
                  onDelete={refetch}
                  externalFilter={tableFilter}
                  onFilterChange={setTableFilter}
                />
              </div>
              <ClearAllDataCard onClearComplete={refetch} />
            </TabsContent>

            <TabsContent value="billing">
              <div className="mb-6 flex justify-end">
                <Button 
                    variant="outline" 
                    onClick={handleBillingDebug}
                    disabled={billingDebugLoading}
                    className="border-blue-200 text-blue-700 hover:bg-blue-50"
                >
                    {billingDebugLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Shield className="w-4 h-4 mr-2" />}
                    Test Billing Config (Dry Run)
                </Button>
              </div>
              <PlansBillingOverview />
            </TabsContent>

            <TabsContent value="subscribers">
              <SubscribersManager />
            </TabsContent>

            <TabsContent value="logs">
              <ApiAccessLogs />
            </TabsContent>

            <TabsContent value="notes">
              <AdminNotesTab />
            </TabsContent>

            <TabsContent value="feedback">
              <FeedbackManager />
            </TabsContent>
            </Tabs>
        </div>
      </div>

      {/* Modals */}
      <ActiveUsersModal
        open={activeUsersOpen}
        onOpenChange={setActiveUsersOpen}
        users={activeUsers}
        loading={activeUsersLoading}
      />

      <Last24HoursModal
        open={last24HoursOpen}
        onOpenChange={setLast24HoursOpen}
        checks={last24HoursData}
        loading={last24HoursLoading}
      />

      <AuditLegendModal
        open={auditLegendOpen}
        onOpenChange={setAuditLegendOpen}
      />
    </div>
  );
}