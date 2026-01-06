import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Search, Loader2, CheckCircle, AlertTriangle, Info, Phone } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";
import AddressAutocomplete from "../shared/AddressAutocomplete";
import UpgradeModal from "../shared/UpgradeModal";
import { setBillingCache } from "../utils/billingCache";
import PhoneVerificationModal from "../shared/PhoneVerificationModal";
import UnlimitedNudge from "./UnlimitedNudge";
import { getOrCreateDeviceToken } from "../utils/deviceToken";

// Inline utilities
const normalizeAddress = (str) => String(str || "").trim().toLowerCase().replace(/\s+/g, " ");

const normalizePhone = (phone) => {
  if (!phone) return '';
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('61')) digits = '0' + digits.slice(2);
  if (!digits.startsWith('0') && digits.length === 9) digits = '0' + digits;
  return digits;
};

const sha256Hex = async (message) => {
  if (!message) return '';
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

const hashPhone = async (phone) => {
  const normalized = normalizePhone(phone);
  return await sha256Hex(normalized);
};

const computeCombinedHash = async (addressNorm, phoneHash) => {
  if (!addressNorm || !phoneHash) return '';
  const combined = `${addressNorm}::${phoneHash}`;
  return await sha256Hex(combined);
};

const toTitleCase = (str) => {
  if (!str) return str;
  return str
    .toLowerCase()
    .split(' ')
    .map(word => {
      const upperWords = ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT', 'AU', 'USA', 'UK'];
      if (upperWords.includes(word.toUpperCase())) {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
};

export default function AddressCheckForm({ onCheckComplete, onCreditsUpdate, initialCredits, initialPlan }) {
  const navigate = useNavigate();
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [addressData, setAddressData] = useState(null);
  const [isChecking, setIsChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [localCredits, setLocalCredits] = useState(initialCredits);
  const [localPlan, setLocalPlan] = useState(initialPlan);
  const [showPhoneVerification, setShowPhoneVerification] = useState(false);
  const [verificationPhone, setVerificationPhone] = useState('');
  const [validationError, setValidationError] = useState('');

  // Sync credits from parent
  React.useEffect(() => {
    if (initialCredits !== undefined) setLocalCredits(initialCredits);
    if (initialPlan !== undefined) setLocalPlan(initialPlan);
  }, [initialCredits, initialPlan]);

  const handleAddressSelect = (data) => {
    setAddressData(data);
    setResult(null);
    setValidationError('');
  };

  const handlePhoneChange = (value) => {
    setPhone(value);
    setResult(null);
  };

  const handleAddressChange = (value) => {
    setAddress(value);
    setResult(null);
    setValidationError('');
    setAddressData(null);
  };

  const isAustralianAddress = (addressString, addressComponents) => {
    // Check address components first (most reliable when available)
    if (addressComponents && Array.isArray(addressComponents)) {
      const country = addressComponents.find(c => c.types.includes('country'));
      if (country) {
        return country.short_name === 'AU' || country.long_name === 'Australia';
      }
    }

    // Fallback: check address string
    const addrLower = addressString.toLowerCase();
    
    // Check for Australia
    if (addrLower.includes('australia')) return true;

    // Check for Australian states/territories
    const ausStates = ['nsw', 'vic', 'qld', 'sa', 'wa', 'tas', 'nt', 'act',
                       'new south wales', 'victoria', 'queensland', 
                       'south australia', 'western australia', 'tasmania',
                       'northern territory', 'australian capital territory'];
    if (ausStates.some(state => addrLower.includes(state))) return true;

    // Check for Australian postcode pattern (4 digits, 0xxx to 9xxx)
    const postcodeMatch = addressString.match(/\b[0-9]{4}\b/);
    if (postcodeMatch) {
      const postcode = parseInt(postcodeMatch[0]);
      if ((postcode >= 200 && postcode <= 999) || (postcode >= 2000 && postcode <= 9999)) {
        return true;
      }
    }

    return false;
  };

  const handleUpgradeClick = () => {
    const raw = createPageUrl('AccountSubscription');
    const targetUrl = raw?.startsWith('/') ? raw : `/${raw}`;
    
    console.log('🔄 raw createPageUrl:', raw);
    console.log('✅ navigating to:', targetUrl);
    
    toast.info('Redirecting to upgrade...');
    navigate(targetUrl, { replace: true });
  };

  const handleSubmit = async (e) => {
    // CRITICAL: Prevent native form submission FIRST
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    console.log('🚀 === CHECK ADDRESS SUBMIT STARTED ===');
    console.log('📋 Form values:', { address: address.trim(), phone: phone.trim(), isChecking });
    console.log('🌍 Environment:', window.location.hostname);
    console.log('🔧 base44 SDK available:', typeof base44 !== 'undefined');
    
    if (!address.trim()) {
      toast.error('Please enter an address');
      return;
    }
    
    if (!phone.trim()) {
      toast.error('Please enter a phone number');
      return;
    }

    // Validate Australian address
    if (!isAustralianAddress(address, addressData?.address_components)) {
      setValidationError('ChqPlz currently supports Australian addresses only.');
      return;
    }

    // CREDIT GATE: Check if user has credits before allowing check
    if (localPlan !== 'unlimited' && localPlan !== 'expired' && typeof localCredits === 'number' && localCredits <= 0) {
      toast.error('Credits exhausted. Upgrade to continue.', { duration: 5000 });
      setShowUpgradeModal(true);
      return;
    }

    // Get user for phone and device token
    const currentUser = await base44.auth.me();
    setVerificationPhone(currentUser.phone || phone.trim());

    // Get or create device token
    const deviceToken = getOrCreateDeviceToken();

    setIsChecking(true);
    setResult(null);
    
    // Production-visible progress indicator
    toast.info('⏳ Checking address...', { duration: 10000 });

    try {
      console.log('🔐 Authenticating user...');
      let user;
      try {
        user = await base44.auth.me();
        console.log('✅ User authenticated:', user.email);
      } catch (authError) {
        console.error('❌ Authentication failed:', authError);
        toast.error('Session expired. Please sign in again.', { duration: 6000 });
        setIsChecking(false);
        return;
      }
      
      console.log('🚀 Calling performAddressCheck function...');
      console.log('📦 Payload:', { address: address.trim(), phone: phone.trim() });
      let response;
      try {
        response = await base44.functions.invoke('performAddressCheck', {
          address: address.trim(),
          phone: phone.trim()
        });
        console.log('📡 Raw function response:', JSON.stringify(response, null, 2));
      } catch (functionError) {
        console.error('❌ Function call failed:', functionError);
        console.error('❌ Function error details:', {
          message: functionError.message,
          status: functionError.status,
          response: functionError.response
        });
        
        // Show detailed error to user in production
        const errorMsg = functionError.response?.data?.error || functionError.message || 'Unknown error';
        toast.error(`API Error: ${errorMsg}`, { duration: 8000 });
        
        // Handle 403 specifically (authentication/authorization failure)
        if (functionError.response?.status === 403 || functionError.status === 403) {
          toast.error('Session expired. Please sign in again.', { duration: 6000 });
          setIsChecking(false);
          return;
        }
        
        // Re-throw for general error handling
        throw functionError;
      }
      
      console.log('📡 Function response received:', response);
      console.log('📊 Response status:', response.status);
      console.log('📊 Response data:', JSON.stringify(response.data, null, 2));

      // Handle phone verification requirement
      if (response.data?.requiresVerification) {
        console.log('📱 Phone verification required');
        setShowPhoneVerification(true);
        setIsChecking(false);
        return;
      }

      // Handle non-AU address error - keep user on page with clear message
      if (response.status === 403 && response.data?.error === 'AU_ADDRESS_REQUIRED') {
        const message = response.data?.message || 'ChqPlz currently supports Australian addresses only.';
        toast.error(message, { duration: 6000 });
        setIsChecking(false);
        return;
      }

      // Handle credit limit errors - show upgrade modal
      if (response.status === 402 || response.status === 403 || 
          response.data?.error === 'NO_CREDITS' || 
          response.data?.error === 'CREDIT_LIMIT_REACHED' || 
          response.data?.error === 'TRIAL_EXPIRED' ||
          response.data?.error === 'SUBSCRIPTION_REQUIRED' ||
          response.data?.error === 'SUBSCRIPTION_EXPIRED' ||
          response.data?.trialBlocked) {

        const message = response.data?.message || 'Credits exhausted. Upgrade to continue.';
        toast.error(message, { duration: 5000 });
        setShowUpgradeModal(true);
        setIsChecking(false);
        return;
      }

      // Handle response structure variations
      if (!response || !response.data) {
        console.error('❌ Invalid response structure:', response);
        toast.error('Invalid server response. Please try again.', { duration: 6000 });
        setIsChecking(false);
        return;
      }

      if (!response.data.success) {
        const errorMsg = response.data.error || 'Unknown error';
        console.error('❌ Server returned error:', errorMsg);
        toast.error(`Check failed: ${errorMsg}`, { duration: 6000 });
        throw new Error(errorMsg);
      }

      const data = response.data.data;
      console.log('✅ Server check complete:', data);
      
      if (!data) {
        console.error('❌ No data in response:', response.data);
        toast.error('No data returned from server. Please try again.', { duration: 6000 });
        setIsChecking(false);
        return;
      }

      console.log('🎨 Setting result state with:', {
        status: data.status,
        statusColor: data.status,
        detail: data.detail,
        address: data.address,
        reportCount: data.reportCount || 0
      });

      setResult({
        status: data.status,
        statusColor: data.status,
        detail: data.detail,
        address: data.address,
        reportCount: data.reportCount || 0,
        matchDetails: data.matchDetails || [],
        timestamp: data.timestamp
      });
      
      console.log('✅ Result state updated successfully');

      // Update credits immediately (optimistic UI)
      if (data.creditsRemaining !== null && data.currentPlan) {
        // Update local state first for instant UI
        setLocalCredits(data.creditsRemaining);
        setLocalPlan(data.currentPlan);

        if (onCreditsUpdate) {
          onCreditsUpdate({
            creditsRemaining: data.creditsRemaining,
            plan: data.currentPlan
          });
        }

        // Update cache for instant next load
        const user = await base44.auth.me();
        setBillingCache({
          plan: data.currentPlan,
          creditsRemaining: data.creditsRemaining,
          userId: user.id
        });
      }

      const resultEmoji = data.status === 'red' ? '🔴' : (data.status === 'amber' ? '🟠' : '🟢');
      toast.success(`${resultEmoji} Check complete`);

      // Dispatch credits changed event for Dashboard to listen
      console.log('📡 Dispatching credits:changed event');
      window.dispatchEvent(new Event('credits:changed'));

      onCheckComplete();
      
    } catch (error) {
      console.error('❌ === CHECK ADDRESS SUBMIT FAILED ===');
      console.error('Error name:', error?.name);
      console.error('Error message:', error?.message);
      console.error('Error stack:', error?.stack);
      console.error('Full error object:', error);
      
      // Production-safe error display
      let userMessage = 'Check failed: ';
      
      if (!error) {
        userMessage = 'Unknown error - no error object returned';
        console.error('🚨 CRITICAL: Error is null/undefined');
      } else if (error.response) {
        // Axios/HTTP error
        console.error('HTTP Response error:', {
          status: error.response.status,
          data: error.response.data,
          headers: error.response.headers
        });
        userMessage += `Server error (${error.response.status}): ${error.response.data?.error || error.response.data?.message || 'Unknown'}`;
      } else if (error.message?.includes('NetworkError') || error.message?.includes('fetch')) {
        userMessage += 'Network connection failed. Check your internet.';
      } else if (error.message?.includes('performAddressCheck')) {
        userMessage += 'Function not found. Please contact support.';
        console.error('🚨 Function routing error - performAddressCheck may not be deployed');
      } else if (error.message?.includes('unauthorized') || error.message?.includes('401') || error.message?.includes('403')) {
        userMessage += 'Session expired. Please refresh the page and sign in again.';
      } else {
        userMessage += error.message || 'Unknown error occurred';
      }
      
      toast.error(userMessage, { duration: 8000 });
      
    } finally {
      setIsChecking(false);
      console.log('✅ Check complete - isChecking reset to false');
    }
  };

  // Disable if checking, missing input, OR out of credits
  const hasCredits = localPlan === 'unlimited' || localPlan === 'expired' || typeof localCredits !== 'number' || localCredits > 0;
  const submitDisabled = isChecking || !address.trim() || !phone.trim() || !hasCredits;
  
  // Show unlimited nudge if credits are at or near zero
  const showUnlimitedNudge = localPlan === 'trial' && typeof localCredits === 'number' && localCredits <= 5;

  return (
    <>
      {showUnlimitedNudge && (
        <div className="mb-6">
          <UnlimitedNudge />
        </div>
      )}
      
    <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
      <CardHeader className="bg-gradient-to-r from-yellow-500 to-amber-600 text-white p-5 md:p-6" style={{ borderTopLeftRadius: '14px', borderTopRightRadius: '14px' }}>
        <CardTitle className="text-lg md:text-xl flex items-center gap-2 justify-center">
          <Search className="w-5 h-5 md:w-6 md:h-6" />
          Check Address
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 md:p-6">


        <form 
          onSubmit={handleSubmit}
          onKeyDown={(e) => {
            // Prevent Enter key from submitting if disabled
            if (e.key === 'Enter' && submitDisabled) {
              e.preventDefault();
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Address <span className="text-red-600">*</span>
            </label>
            
            <AddressAutocomplete
              value={address}
              onChange={handleAddressChange}
              onAddressSelect={handleAddressSelect}
              disabled={isChecking}
              placeholder="Start typing an address or use location button..."
              borderColor="border-amber-200"
              focusBorderColor="focus:border-amber-500"
            />
            {validationError && (
              <p className="text-sm text-red-600 mt-1">{validationError}</p>
            )}
            {!validationError && (
              <p className="text-xs text-gray-500 mt-1">
                Enter a street address, or use "Use my location" to get coordinates
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Phone Number <span className="text-red-600">*</span>
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                type="tel"
                placeholder="e.g., 0412 345 678 or 61412345678"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                disabled={isChecking}
                className="pl-10 border-2 border-amber-200 focus:border-amber-500 min-h-[44px] text-base"
                style={{ borderRadius: '12px' }}
              />
            </div>
            

          </div>

          {!hasCredits ? (
            <Button
              type="button"
              onClick={handleUpgradeClick}
              className="w-full py-5 text-base font-semibold bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white shadow-sm min-h-[48px]"
              style={{ borderRadius: '12px' }}
            >
              Upgrade to Continue
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={submitDisabled}
              className="w-full py-5 text-base font-semibold bg-gradient-to-r from-yellow-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed min-h-[48px]"
              style={{ borderRadius: '12px' }}
            >
              {isChecking ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Checking...
                </>
              ) : (
                <>
                  <Search className="w-5 h-5 mr-2" />
                  SUBMIT
                </>
              )}
            </Button>
          )}
        </form>

        <UpgradeModal 
            open={showUpgradeModal} 
            onOpenChange={setShowUpgradeModal} 
            currentPlan="starter" // fetch from user logic later if needed
        />

        {/* Result Display */}
        {console.log('🔍 Rendering result check:', { hasResult: !!result, result })}
        <AnimatePresence mode="wait">
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="mt-6"
              style={{ position: 'relative', zIndex: 1 }}
            >
              <Alert 
                className={`border-2 ${
                  result.statusColor === 'red'
                    ? 'bg-red-50 border-red-400' 
                    : result.statusColor === 'amber'
                    ? 'bg-amber-50 border-amber-400'
                    : 'bg-green-50 border-green-400'
                }`}
              >
                <div className="flex items-start gap-3">
                  {result.statusColor === 'red' ? (
                    <AlertTriangle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                  ) : result.statusColor === 'amber' ? (
                    <AlertTriangle className="w-6 h-6 text-amber-600 flex-shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className={`font-bold text-lg ${
                        result.statusColor === 'red'
                          ? 'text-red-900'
                          : result.statusColor === 'amber'
                          ? 'text-amber-900'
                          : 'text-green-900'
                      }`}>
                        {result.statusColor === 'red' 
                          ? '🔴 High Risk' 
                          : result.statusColor === 'amber'
                          ? '🟠 Proceed with Care'
                          : '🟢 All Clear'}
                      </h3>
                      {result.reportCount > 0 && (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Info className="w-4 h-4 text-gray-400 hover:text-gray-600 cursor-help" />
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs">
                              <p className="text-xs">
                                This address or phone number has been reported by one or more Australian businesses for non-payment or late payment.
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      )}
                    </div>
                    <AlertDescription className={`text-base leading-relaxed ${
                      result.statusColor === 'red'
                        ? 'text-red-800'
                        : result.statusColor === 'amber'
                        ? 'text-amber-800'
                        : 'text-green-800'
                    }`}>
                      <div className="space-y-2">
                        <p className="font-medium">{toTitleCase(result.address)}</p>
                        <p>{result.detail}</p>
                        {result.reportCount > 0 && (
                          <p className="text-sm mt-2 pt-2 border-t border-current/20">
                            <Info className="w-4 h-4 inline mr-1" />
                            {result.reportCount === 1 ? '1 report' : `${result.reportCount} reports`} from other businesses
                          </p>
                        )}
                      </div>
                    </AlertDescription>
                  </div>
                </div>
              </Alert>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
      </Card>

      <PhoneVerificationModal
      open={showPhoneVerification}
      onOpenChange={setShowPhoneVerification}
      phone={verificationPhone}
      onVerified={() => {
        toast.success('Phone verified! Try your check again.');
        setShowPhoneVerification(false);
      }}
      />
      </>
      );
      }