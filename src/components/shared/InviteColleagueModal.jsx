import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, CheckCircle, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";

export default function InviteColleagueModal({ open, onOpenChange }) {
  const [copied, setCopied] = useState(false);
  const [appUrl, setAppUrl] = useState('');
  const [qrCodeUrl, setQrCodeUrl] = useState('');

  useEffect(() => {
    const generateInviteUrl = async () => {
      try {
        const user = await base44.auth.me();
        // Add inviter ID as query param
        const currentUrl = `${window.location.origin}?invitedBy=${user.id}`;
        setAppUrl(currentUrl);
        
        // Generate QR code URL using API
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(currentUrl)}`;
        setQrCodeUrl(qrUrl);
      } catch (error) {
        console.error('Error generating invite URL:', error);
        // Fallback to regular URL
        const currentUrl = window.location.origin;
        setAppUrl(currentUrl);
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(currentUrl)}`;
        setQrCodeUrl(qrUrl);
      }
    };
    
    generateInviteUrl();
  }, []);

  useEffect(() => {
    // Log audit event when modal opens
    if (open) {
      const logInviteOpened = async () => {
        try {
          const user = await base44.auth.me();
          await base44.entities.LoginAttempt.create({
            username: user.email || user.username,
            user_id: user.id,
            success: true,
            failure_reason: 'invite_link_opened',
            ip_address: 'client-side',
            user_agent: navigator.userAgent
          }).catch(err => console.error('Failed to log invite opened:', err));
        } catch (error) {
          console.error('Error logging invite opened:', error);
        }
      };
      logInviteOpened();
    }
  }, [open]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      toast.success('Link copied to clipboard!');
      
      // Reset copied state after 2 seconds
      setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
      toast.error('Failed to copy link');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <UserPlus className="w-6 h-6 text-blue-600" />
            Invite a mate
          </DialogTitle>
          <DialogDescription className="text-base mt-2">
            Share this link with a mate so they can join the Data Insights Portal. They'll be able to create a standard User account.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 mt-4">
          {/* URL Input with Copy Button */}
          <div className="flex items-center gap-2">
            <Input
              value={appUrl}
              readOnly
              className="flex-1 text-sm bg-gray-50 border-gray-300"
              onClick={(e) => e.target.select()}
            />
            <Button
              type="button"
              size="sm"
              onClick={handleCopyLink}
              className={`flex-shrink-0 min-w-[100px] ${
                copied 
                  ? 'bg-green-600 hover:bg-green-700' 
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {copied ? (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-2" />
                  Copy Link
                </>
              )}
            </Button>
          </div>

          {/* QR Code */}
          <div className="flex flex-col items-center py-4 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-sm font-medium text-gray-700 mb-3">
              Or scan this QR code:
            </p>
            {qrCodeUrl && (
              <img
                src={qrCodeUrl}
                alt="QR Code for app URL"
                className="w-48 h-48 border-4 border-white shadow-md rounded-lg"
              />
            )}
          </div>

          {/* Info Message */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-800">
              💡 New users will need to sign up with their email address and ABN details. After registration, they'll have Trial User access to Check and Add addresses.
            </p>
          </div>

          {/* Bonus Credits Info */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <p className="text-sm font-medium text-green-800">
              🎁 Earn bonus credits when they complete their first check!
            </p>
            <p className="text-xs text-green-700 mt-1">
              +5 credits (Trial) or +10 credits (Paid plan)
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}