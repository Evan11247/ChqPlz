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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Building2, CheckCircle, AlertCircle, Info } from "lucide-react";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import AddressAutocomplete from "./AddressAutocomplete";

// ABN verification is always enabled in production

// Inline helper function
const isAdmin = (user) => user?.role === 'admin';

// Inline ABN validation utilities
function validateAbnChecksum(raw) {
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length !== 11) return false;
  
  const weights = [10, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19];
  const abnArray = digits.split('').map(n => parseInt(n, 10));
  
  abnArray[0] = abnArray[0] - 1;
  
  const sum = abnArray.reduce((total, digit, index) => {
    return total + (digit * weights[index]);
  }, 0);
  
  return sum % 89 === 0;
}

function normalizeAbn(abn) {
  return String(abn).replace(/\D/g, '');
}

export default function BusinessDetailsModal({ open, onComplete, user }) {
  const [businessName, setBusinessName] = useState('');
  const [abn, setAbn] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [addressData, setAddressData] = useState(null);
  const [abnStatus, setAbnStatus] = useState(null);
  const [abnEntityName, setAbnEntityName] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [abnError, setAbnError] = useState('');
  const [hasVerified, setHasVerified] = useState(false);
  


  // ADMINS EXEMPT - should never see this modal, but handle gracefully
  const userIsAdmin = isAdmin(user);

  useEffect(() => {
    if (user) {
      setBusinessName(user.business_name || '');
      setAbn(user.abn || '');
      setBusinessAddress(user.business_address || '');
      setAbnStatus(user.abn_status || null);
      setAbnEntityName(user.abn_entity_name || '');
    }
  }, [user]);

  const verifyAbn = async (abnValue) => {
    const normalized = normalizeAbn(abnValue);
    
    if (normalized.length !== 11) {
      setAbnError('ABN must be 11 digits');
      setAbnStatus(null);
      return;
    }

    if (!validateAbnChecksum(normalized)) {
      setAbnError('Enter a valid 11-digit ABN.');
      setAbnStatus(null);
      return;
    }

    setAbnError('');
    setIsVerifying(true);
    setHasVerified(true);

    try {
      // Call real ABN verification backend function
      const response = await base44.functions.invoke('verifyAbn', {
        abn: normalized
      });

      // ONLY log ABN check for non-admin users
      if (!userIsAdmin) {
        await base44.entities.LoginAttempt.create({
          username: user?.email || 'unknown',
          user_id: user?.id,
          success: true,
          failure_reason: 'abn_check',
          ip_address: `abn_last4:${normalized.slice(-4)}`,
          user_agent: response.data?.success ? 'ABR:verified' : 'ABR:not_found'
        }).catch(err => console.error('Failed to log ABN check:', err));
      }

      if (response.data.success) {
        // ABN verified successfully
        setAbnStatus('active');
        setBusinessName(response.data.business_name);
        setBusinessAddress(response.data.business_address);
        setAbnEntityName(response.data.business_name);

        if (response.data.cached) {
          toast.success('✓ ABN verified (cached)');
        } else {
          toast.success('✓ ABN verified with ABR');
        }
      } else {
        // Handle different error types
        if (response.data.error === 'ABN_NOT_FOUND' && response.status === 404) {
          // True not found - ABN does not exist in ABR
          setAbnStatus('not_found');
          setAbnEntityName('');
          setAbnError(response.data.message || "We couldn't verify this ABN. Please check the number and try again.");
          toast.error(response.data.message || "We couldn't verify this ABN. Please check the number and try again.");
        } else if (response.data.error === 'ABN_NOT_ACTIVE') {
          // ABN exists but is inactive/cancelled
          setAbnStatus('cancelled');
          setAbnEntityName('');
          setAbnError(response.data.message || 'This ABN is cancelled or inactive.');
          toast.error(response.data.message || 'This ABN is cancelled or inactive.');
        } else if (response.status === 503 || response.data.allow_pending || response.data.abn_status === 'pending') {
          // Temporary outage or verification unavailable
          setAbnStatus('pending');
          setAbnEntityName('');
          setAbnError(response.data.message || "We can't verify your ABN right now due to a temporary verification outage. Please try again shortly.");
          toast.warning(response.data.message || "We can't verify your ABN right now. Please try again shortly.", { duration: 6000 });
        } else {
          // Generic error - treat as pending
          setAbnStatus('pending');
          setAbnEntityName('');
          setAbnError(response.data.message || 'ABN verification failed. Please try again.');
          toast.warning(response.data.message || 'ABN verification failed. Please try again.', { duration: 6000 });
        }
      }
    } catch (error) {
      console.error('ABN verification error:', error);
      setAbnStatus('not_found');
      setAbnEntityName('');
      setAbnError('ABN verification failed. Please try again.');
      toast.error('ABN verification failed. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleAbnBlur = () => {
    if (abn.trim()) {
      verifyAbn(abn);
    }
  };

  const handleAbnChange = (value) => {
    setAbn(value);
    setAbnError('');
    setAbnStatus(null);
    setHasVerified(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // ADMINS: Optional fields, relaxed validation
    if (userIsAdmin) {
      setIsSaving(true);
      try {
        await base44.auth.updateMe({
          business_name: businessName.trim() || undefined,
          abn: abn.trim() ? normalizeAbn(abn) : undefined,
          business_address: businessAddress.trim() || undefined,
          abn_status: abnStatus || undefined,
          abn_entity_name: abnEntityName || undefined,
          abn_checked_at: abn.trim() ? new Date().toISOString() : undefined
        });

        toast.success('✓ Business details saved');
        onComplete();
      } catch (error) {
        console.error('Error saving business details:', error);
        toast.error('Failed to save business details');
      } finally {
        setIsSaving(false);
      }
      return;
    }

    // REGULAR USERS: Required fields, strict validation
    if (!businessName.trim() || businessName.trim().length < 3) {
      toast.error('Business name must be at least 3 characters');
      return;
    }

    if (!businessAddress.trim() || businessAddress.trim().length < 3) {
      toast.error('Business address must be at least 3 characters');
      return;
    }

    const normalized = normalizeAbn(abn);
    if (!validateAbnChecksum(normalized)) {
      toast.error('Please enter a valid ABN');
      return;
    }

    // If not verified yet, verify now
    if (!hasVerified) {
      await verifyAbn(abn);
      return;
    }

    // Block submission if ABN not found or cancelled (allow pending)
    if (abnStatus === 'not_found' || abnStatus === 'cancelled') {
      toast.error('Please provide a valid, active ABN to continue.');
      return;
    }

    // Allow pending verification state to proceed with limited access
    if (abnStatus === 'pending') {
      console.log('Proceeding with pending ABN verification state');
    }

    setIsSaving(true);
    try {
      await base44.auth.updateMe({
        business_name: businessName.trim(),
        abn: normalized,
        business_address: businessAddress.trim(),
        abn_status: abnStatus || 'active',
        abn_entity_name: abnEntityName || undefined,
        abn_last_verified_at: new Date().toISOString(),
        isBusinessConfirmed: true,
        businessConfirmedAt: new Date().toISOString()
      });

      // DEBUG: Validate persistence
      const updatedUser = await base44.auth.me();
      console.log('🔍 [DEBUG] Business details persisted:', {
        abn: updatedUser.abn,
        abn_status: updatedUser.abn_status,
        business_name: updatedUser.business_name,
        business_address: updatedUser.business_address,
        abn_last_verified_at: updatedUser.abn_last_verified_at
      });

      // Log successful B2B signup completion (non-admin only)
      await base44.entities.LoginAttempt.create({
        username: user?.email || 'unknown',
        user_id: user?.id,
        success: true,
        failure_reason: 'signup_b2b_abn_verified',
        ip_address: `abn_status:${abnStatus || 'active'}`,
        user_agent: navigator.userAgent
      }).catch(err => console.error('Failed to log B2B signup:', err));

      toast.success('✓ Business details saved');
      onComplete();
    } catch (error) {
      console.error('Error saving business details:', error);
      toast.error('Failed to save business details');
    } finally {
      setIsSaving(false);
    }
  };

  // ADMINS: No validation required
  // REGULAR USERS: Full validation - must have active OR pending verified ABN
  const isFormValid = userIsAdmin 
    ? true 
    : (
      businessName.trim().length >= 3 &&
      businessAddress.trim().length >= 3 &&
      normalizeAbn(abn).length === 11 &&
      validateAbnChecksum(abn) &&
      hasVerified &&
      (abnStatus === 'active' || abnStatus === 'pending')
    );

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Building2 className="w-6 h-6 text-blue-600" />
            {userIsAdmin ? 'Business Details (Optional)' : 'Business Details Required'}
          </DialogTitle>
          <DialogDescription className="text-base mt-2">
            {userIsAdmin 
              ? 'As an admin, business details are optional. You can skip this step or provide details for your profile.'
              : 'ChqPlz is for Australian businesses. Please provide your business details to continue.'
            }
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4 mt-4">

          {/* ABN Field - FIRST */}
          <div>
            <label className="block text-sm font-semibold text-gray-900 mb-2">
              Australian Business Number (ABN) {!userIsAdmin && <span className="text-red-600">*</span>}
              {userIsAdmin && <span className="text-gray-500 text-xs ml-2">(Optional for admins)</span>}
            </label>
            <div className="relative">
              <Input
                value={abn}
                onChange={(e) => handleAbnChange(e.target.value)}
                onBlur={handleAbnBlur}
                placeholder="12 345 678 901"
                disabled={isSaving || isVerifying}
                className={`border-2 ${abnError ? 'border-red-500' : 'border-blue-300'} focus:border-blue-500 font-medium`}
                maxLength={14}
                required={!userIsAdmin}
              />
              {isVerifying && (
                <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 animate-spin text-blue-600" />
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {userIsAdmin 
                ? 'Optional for admins. We validate ABNs to keep the platform B2B.'
                : 'Enter your 11-digit ABN. We will verify it with the Australian Business Register.'
              }
            </p>

            {abnError && (
              <Alert className="mt-2 border-red-300 bg-red-50">
                <AlertCircle className="h-4 w-4 text-red-600" />
                <AlertDescription className="text-red-800 text-sm">
                  {abnError}
                </AlertDescription>
              </Alert>
            )}

            {abnStatus === 'active' && (
              <div className="mt-2 flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-100 text-green-800 border border-green-300 rounded-lg text-sm font-semibold">
                  <CheckCircle className="w-4 h-4" />
                  ABN verified ✓
                </span>
                {abnEntityName && (
                  <span className="text-sm text-gray-600">
                    {abnEntityName}
                  </span>
                )}
              </div>
            )}

            {abnStatus === 'not_found' && (
              <Alert className="mt-2 border-red-300 bg-red-50">
                <AlertCircle className="h-4 w-4 text-red-600" />
                <AlertDescription className="text-red-800 text-sm">
                  ABN not found in Australian Business Register. Please check the number and try again.
                </AlertDescription>
              </Alert>
            )}

            {abnStatus === 'cancelled' && (
              <Alert className="mt-2 border-red-300 bg-red-50">
                <AlertCircle className="h-4 w-4 text-red-600" />
                <AlertDescription className="text-red-800 text-sm">
                  This ABN is cancelled or inactive. Please provide an active ABN.
                </AlertDescription>
              </Alert>
            )}

            {abnStatus === 'pending' && (
              <Alert className="mt-2 border-yellow-300 bg-yellow-50">
                <Info className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-yellow-800 text-sm">
                  ABN verification is temporarily unavailable. You can proceed with limited access until verification completes.
                </AlertDescription>
              </Alert>
            )}
          </div>

          {/* Business Name - LOCKED until ABN verified (unless admin) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Business Name {!userIsAdmin && <span className="text-red-600">*</span>}
              {userIsAdmin && <span className="text-gray-500 text-xs ml-2">(Optional for admins)</span>}
            </label>
            <Input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g., ABC Construction Pty Ltd"
              disabled={isSaving || (!userIsAdmin && abnStatus !== 'active')}
              className="border-blue-200 focus:border-blue-500"
              required={!userIsAdmin}
            />
            {!userIsAdmin && abnStatus !== 'active' && (
              <p className="text-xs text-gray-500 mt-1 italic">
                Verify ABN to auto-fill this field.
              </p>
            )}
          </div>

          {/* Business Address - LOCKED until ABN verified (unless admin) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Business Address {!userIsAdmin && <span className="text-red-600">*</span>}
              {userIsAdmin && <span className="text-gray-500 text-xs ml-2">(Optional for admins)</span>}
            </label>
            <AddressAutocomplete
              value={businessAddress}
              onChange={setBusinessAddress}
              onAddressSelect={setAddressData}
              disabled={isSaving || (!userIsAdmin && abnStatus !== 'active')}
              placeholder="Start typing your business address..."
              borderColor="border-blue-200"
              focusBorderColor="focus:border-blue-500"
            />
            {!userIsAdmin && abnStatus !== 'active' && (
              <p className="text-xs text-gray-500 mt-1 italic">
                Verify ABN to auto-fill this field.
              </p>
            )}
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <p className="text-sm text-blue-800 leading-relaxed">
              We use your ABN to verify your business details. Your information is handled securely and kept confidential.
            </p>
          </div>

          <div className="flex gap-3 pt-2">
            {userIsAdmin && (
              <Button
                type="button"
                variant="outline"
                onClick={onComplete}
                disabled={isSaving}
                className="flex-1 min-h-[44px]"
              >
                Skip for Now
              </Button>
            )}
            <Button
              type="submit"
              disabled={!isFormValid || isSaving}
              className="flex-1 metallic-blue text-white min-h-[44px]"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Continue'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}