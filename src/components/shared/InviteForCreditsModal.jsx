import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Gift, Copy, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import QRCode from 'qrcode';

export default function InviteForCreditsModal({ open, onOpenChange }) {
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      const generateInviteLink = async () => {
        try {
          const user = await base44.auth.me();
          const appBaseUrl = 'https://app.chqplz.com.au';
          const url = `${appBaseUrl}/invite?referrer=${user.id}`;
          
          setInviteUrl(url);
          
          // Generate QR code
          const qrDataUrl = await QRCode.toDataURL(url, {
            width: 256,
            margin: 2,
            color: {
              dark: '#1F4E79',
              light: '#FFFFFF'
            }
          });
          setQrCodeUrl(qrDataUrl);
        } catch (error) {
          console.error('Error generating invite link:', error);
          toast.error('Failed to generate invite link');
        }
      };

      generateInviteLink();
    }
  }, [open]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    toast.success('Invite link copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* key changes:
          - p-0 + overflow-hidden on DialogContent
          - scrollable body with max height
          - sticky footer so the Send button is always reachable
      */}
      <DialogContent className="sm:max-w-md p-0 overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Gift className="w-6 h-6 text-green-600" />
              Invite a mate
            </DialogTitle>
            <DialogDescription className="text-base mt-2">
              Share ChqPlz with another Australian business.
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Scrollable content */}
        <div className="px-6 py-4 overflow-y-auto" style={{ maxHeight: "70vh" }}>
          <div className="space-y-4">
            {/* Instruction Text */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-center">
              <p className="text-sm font-medium text-blue-900">
                Please use the QR code or take a photo and send it to a friend.
              </p>
            </div>

            {/* QR Code Display */}
            {qrCodeUrl && (
              <div className="flex flex-col items-center gap-3 p-4 bg-white border-2 border-gray-200 rounded-lg">
                <img 
                  src={qrCodeUrl} 
                  alt="Invite QR Code" 
                  className="w-64 h-64"
                />
                <p className="text-xs text-gray-500 text-center">
                  Scan or share this QR code with your mate
                </p>
              </div>
            )}

            {/* Invite Link */}
            {inviteUrl && (
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700">
                  Or copy and share this link:
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inviteUrl}
                    readOnly
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-gray-50 font-mono"
                  />
                  <Button
                    onClick={handleCopyLink}
                    variant="outline"
                    className="min-w-[100px]"
                  >
                    {copied ? (
                      <>
                        <CheckCircle className="w-4 h-4 mr-2 text-green-600" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 mr-2" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* How it works */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <p className="text-sm font-medium text-blue-900 mb-2">
                How it works:
              </p>
              <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
                <li>Share the QR code or link with your mate (SMS, WhatsApp, etc.)</li>
                <li>They'll sign up using your invite link</li>
                <li>They'll get access to ChqPlz to start checking addresses</li>
              </ol>
            </div>
          </div>
        </div>

        {/* Sticky footer with Close button */}
        <div className="px-6 py-4 border-t bg-white">
          <Button
            onClick={() => onOpenChange(false)}
            variant="outline"
            className="w-full"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}