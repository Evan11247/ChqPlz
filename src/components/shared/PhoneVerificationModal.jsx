import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { Loader2, Phone, Shield } from "lucide-react";

export default function PhoneVerificationModal({ open, onOpenChange, phone, onVerified }) {
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [codeSent, setCodeSent] = useState(false);

  const handleSendCode = async () => {
    if (!phone) {
      toast.error('Phone number required');
      return;
    }

    setSending(true);
    try {
      const { data } = await base44.functions.invoke('sendVerificationSMS', { phone });
      
      if (data.success) {
        setCodeSent(true);
        toast.success('Verification code sent! Check your email.');
      } else {
        toast.error(data.error || 'Failed to send code');
      }
    } catch (error) {
      console.error('Send SMS error:', error);
      toast.error(error.response?.data?.error || 'Failed to send verification code');
    } finally {
      setSending(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    
    if (!code || code.length !== 6) {
      toast.error('Please enter a 6-digit code');
      return;
    }

    setVerifying(true);
    try {
      const { data } = await base44.functions.invoke('verifyPhone', { phone, code });
      
      if (data.success) {
        toast.success('Phone verified successfully!');
        onVerified();
        onOpenChange(false);
      } else {
        toast.error(data.error || 'Verification failed');
      }
    } catch (error) {
      console.error('Verify error:', error);
      toast.error(error.response?.data?.error || 'Verification failed');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-600" />
            Phone Verification Required
          </DialogTitle>
          <DialogDescription>
            To activate your trial, we need to verify your phone number.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <Phone className="w-4 h-4 text-blue-600" />
              <p className="text-sm font-medium text-blue-900">
                Verifying: {phone}
              </p>
            </div>
            <p className="text-xs text-blue-800">
              This is a one-time verification to prevent trial abuse.
            </p>
          </div>

          {!codeSent ? (
            <Button
              onClick={handleSendCode}
              disabled={sending}
              className="w-full bg-blue-600 hover:bg-blue-700"
            >
              {sending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Sending...
                </>
              ) : (
                'Send Verification Code'
              )}
            </Button>
          ) : (
            <form onSubmit={handleVerify} className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Enter 6-digit code
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="text-center text-2xl tracking-widest"
                  autoFocus
                />
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSendCode}
                  disabled={sending}
                  className="flex-1"
                >
                  {sending ? 'Sending...' : 'Resend Code'}
                </Button>
                <Button
                  type="submit"
                  disabled={verifying || code.length !== 6}
                  className="flex-1 bg-green-600 hover:bg-green-700"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Verifying...
                    </>
                  ) : (
                    'Verify'
                  )}
                </Button>
              </div>
            </form>
          )}

          <p className="text-xs text-gray-500 text-center">
            Code sent to your email. Check spam folder if not received.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}