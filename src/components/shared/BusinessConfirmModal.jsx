import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Building2 } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

export default function BusinessConfirmModal({ open, onComplete, user }) {
  const [confirmed, setConfirmed] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!confirmed) {
      toast.error('Please confirm you represent a business');
      return;
    }

    setIsSaving(true);
    try {
      await base44.auth.updateMe({
        isBusinessConfirmed: true,
        businessConfirmedAt: new Date().toISOString()
      });

      // Log business confirmation
      await base44.entities.LoginAttempt.create({
        username: user?.email || 'unknown',
        user_id: user?.id,
        success: true,
        failure_reason: 'business_confirmed_mvp',
        ip_address: 'client-side',
        user_agent: navigator.userAgent
      }).catch(err => console.error('Failed to log confirmation:', err));

      toast.success('✓ Business confirmation recorded');
      onComplete();
    } catch (error) {
      console.error('Error saving confirmation:', error);
      toast.error('Failed to save confirmation');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Building2 className="w-6 h-6 text-blue-600" />
            Business Confirmation Required
          </DialogTitle>
          <DialogDescription className="text-base mt-2">
            For MVP testing, please confirm you represent a business.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-6 mt-4">
          <div className="bg-blue-50 border-2 border-blue-200 rounded-lg p-4">
            <p className="text-sm text-blue-900 leading-relaxed mb-4">
              <strong>Note:</strong> This is a lightweight verification for testing. Full ABN validation will be enabled in production.
            </p>
            
            <div className="flex items-start gap-3">
              <Checkbox
                id="business-confirm"
                checked={confirmed}
                onCheckedChange={setConfirmed}
                disabled={isSaving}
                className="mt-1 min-w-[20px] min-h-[20px]"
              />
              <label
                htmlFor="business-confirm"
                className="text-sm font-semibold text-gray-900 cursor-pointer leading-relaxed"
              >
                ✅ I confirm I'm registering on behalf of an Australian business and will provide accurate information.
              </label>
            </div>
          </div>

          <Button
            type="submit"
            disabled={!confirmed || isSaving}
            className="w-full metallic-blue text-white min-h-[44px]"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              'Continue to Dashboard'
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}