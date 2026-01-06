import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Building2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import QRCode from 'qrcode';

export default function InviteBusinessModal({ open, onOpenChange }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [inviteUrl, setInviteUrl] = useState('');

  useEffect(() => {
    if (open) {
      const generateInviteLink = async () => {
        try {
          const user = await base44.auth.me();
          const appBaseUrl = 'https://app.chqplz.com.au';
          const url = `${appBaseUrl}/invite?referrer=${user.id}`;
          
          setInviteUrl(url);
          
          const qrData = await QRCode.toDataURL(url, {
            width: 256,
            margin: 2,
            color: {
              dark: '#1F4E79',
              light: '#FFFFFF'
            }
          });
          setQrDataUrl(qrData);
        } catch (err) {
          console.error('QR generation error:', err);
        }
      };

      generateInviteLink();
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-0 overflow-hidden">
        <div className="px-6 pt-6 pb-4 border-b">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Building2 className="w-6 h-6 text-blue-600" />
              Invite a mate
            </DialogTitle>
            <DialogDescription className="text-base mt-2">
              Share this QR code with another Australian business to join ChqPlz.
            </DialogDescription>
          </DialogHeader>
        </div>
        
        <div className="px-6 py-4 overflow-y-auto" style={{ maxHeight: "70vh" }}>
          <div className="space-y-4">
            {/* Instruction */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-center">
              <p className="text-sm font-medium text-blue-900">
                Please scan the QR code below or take a photo/screenshot and send it to a mate.
              </p>
            </div>

            {/* QR Code */}
            {qrDataUrl && (
              <div className="flex flex-col items-center gap-3 p-4 bg-white border-2 border-gray-200 rounded-lg">
                <img 
                  src={qrDataUrl} 
                  alt="ChqPlz Invite QR Code" 
                  className="w-64 h-64"
                />
                <p className="text-xs text-gray-500 text-center">
                  Scan or share this QR code
                </p>
              </div>
            )}
          </div>
        </div>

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