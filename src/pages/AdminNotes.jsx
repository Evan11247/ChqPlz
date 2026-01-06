import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { base44 } from "@/api/base44Client";
import { StickyNote, Loader2 } from "lucide-react";
import { toast } from "sonner";
import AdminNotesManager from "@/components/admin/AdminNotesManager";

// Inline helper function
const isSuperAdmin = (user) => user?.role === 'superAdmin';

export default function AdminNotes() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const checkAccess = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);
        
        if (!isSuperAdmin(currentUser)) {
          toast.error('Access denied. Super Admin privileges required.');
          navigate(createPageUrl("Dashboard"));
        } else {
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Error checking access:', error);
        toast.error('Authentication error');
        navigate(createPageUrl("Dashboard"));
      }
    };
    checkAccess();
  }, [navigate]);

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    );
  }

  const logoUrl = "https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/69069b926c82699cc6595108/a47d1fad7_ChqPlz_Logo_with_TagLine.png";

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <div className="bg-white border-b border-gray-200 py-6 px-4 md:px-8 shadow-sm">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-4">
            <img 
              src={logoUrl} 
              alt="Data Insights Portal" 
              className="h-40 w-auto object-contain"
            />
            <div className="h-8 w-px bg-gray-200 hidden md:block"></div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <StickyNote className="w-6 h-6 text-blue-600" />
              Admin Notes
            </h1>
          </div>

        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 md:p-8">
        <div className="max-w-7xl mx-auto">
          <AdminNotesManager />
        </div>
      </div>
    </div>
  );
}