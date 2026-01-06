import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Loader2, Building2, Phone, Info } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";
import AddressAutocomplete from "../shared/AddressAutocomplete";
import InviteBusinessModal from "../shared/InviteBusinessModal";

import { LEGAL_ACK } from "../utils/legalConstants";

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

export default function ReportAddressForm({ onReportComplete }) {
  const [address, setAddress] = useState('');
  const [addressData, setAddressData] = useState(null);
  const [phone, setPhone] = useState('');
  const [legalAckChecked, setLegalAckChecked] = useState(false);
  const [legalAckError, setLegalAckError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [showValidationHint, setShowValidationHint] = useState(false);
  const [validationError, setValidationError] = useState('');

  const handleAddressSelect = (data) => {
    setAddressData(data);
    setValidationError('');
  };

  const handleAddressChange = (value) => {
    setAddress(value);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!address.trim()) {
      setShowValidationHint(true);
      toast.error('Please enter an address');
      return;
    }
    
    if (!phone.trim()) {
      setShowValidationHint(true);
      toast.error('Please enter a phone number');
      return;
    }

    // Validate legal acknowledgment checkbox
    if (!legalAckChecked) {
      setShowValidationHint(true);
      setLegalAckError('Please confirm the information is true and supported by documentation.');
      toast.error('Please confirm the information is true and supported by documentation');
      return;
    }

    // Validate Australian address
    if (!isAustralianAddress(address, addressData?.address_components)) {
      setValidationError('ChqPlz currently supports Australian addresses only.');
      return;
    }

    setLegalAckError('');
    setShowValidationHint(false);
    
    await performSubmission();
  };

  const performSubmission = async () => {
    setIsSubmitting(true);

    try {
      const user = await base44.auth.me();

      // === VALIDATE AUSTRALIAN ADDRESS ===
      const isAustralianAddress = (addr) => {
        const addrLower = addr.toLowerCase();
        
        // Check for Australia
        if (addrLower.includes('australia')) return true;
        
        // Check for Australian states/territories
        const ausStates = ['nsw', 'vic', 'qld', 'sa', 'wa', 'tas', 'nt', 'act',
                           'new south wales', 'victoria', 'queensland', 
                           'south australia', 'western australia', 'tasmania',
                           'northern territory', 'australian capital territory'];
        if (ausStates.some(state => addrLower.includes(state))) return true;
        
        // Check for Australian postcode pattern (4 digits, 0xxx to 9xxx)
        const postcodeMatch = addr.match(/\b[0-9]{4}\b/);
        if (postcodeMatch) {
          const postcode = parseInt(postcodeMatch[0]);
          // Australian postcodes: 0200-0999, 2000-9999
          if ((postcode >= 200 && postcode <= 999) || (postcode >= 2000 && postcode <= 9999)) {
            return true;
          }
        }
        
        return false;
      };

      if (!isAustralianAddress(address)) {
        toast.error('ChqPlz currently supports Australian addresses only.', { duration: 6000 });
        setIsSubmitting(false);
        return;
      }
      
      // Normalize address and hash phone
      const addressNorm = normalizeAddress(address);
      const phoneHash = await hashPhone(phone);
      const combinedHash = await computeCombinedHash(addressNorm, phoneHash);
      
      console.log('📝 Adding address:', {
        original: address.slice(0, 50),
        normalized: addressNorm.slice(0, 50),
        phoneHash: phoneHash.slice(0, 16) + '...',
        combinedHash: combinedHash.slice(0, 16) + '...',
        debtLetterSent: true
      });
      
      // Check if record already exists (active only)
      const existingRecords = await base44.entities.AddressLookup.filter({ combinedHash });
      const activeRecords = existingRecords.filter(r => !r.deletedAt);
      
      let recordId;
      let recordCreator;
      
      if (activeRecords.length > 0) {
        // Record exists - use first active record
        recordId = activeRecords[0].id;
        recordCreator = activeRecords[0].createdBy || activeRecords[0].created_by || user.email;
        toast.success(`✅ Address already in system (${activeRecords.length} active flag${activeRecords.length > 1 ? 's' : ''})`);
        console.log('ℹ️ Record already exists:', recordId);
      } else {
        // Create new record with status RED
        const newRecord = await base44.entities.AddressLookup.create({
          address: address.trim(),
          addressNorm: addressNorm,
          phoneHash: phoneHash,
          combinedHash: combinedHash,
          createdBy: user.email,
          debtLetterSent: true,
          status: 'red'
        });

        recordId = newRecord.id;
        recordCreator = user.email;
        
        // Create audit entry for this flag
        try {
          await base44.entities.AdminAudit.create({
            action: 'FLAG_CREATED',
            actorEmail: user.email,
            actorId: user.id,
            details: `New flag created for ${address.trim()}`,
            combinedHash: combinedHash,
            status: 'unresolved',
            affectedTables: ['AddressLookup']
          });
        } catch (auditErr) {
          console.error('Failed to create audit entry:', auditErr);
        }
        
        toast.success('✅ Address flagged successfully');
        console.log('✅ New flag created with status: red');
      }

      
      // Log to CheckLog (non-blocking)
      base44.entities.CheckLog.create({
        queryType: 'add',
        addressNorm: addressNorm,
        phoneHash: phoneHash,
        result: 'n/a',
        userEmail: user.email
      }).catch(err => console.error('Failed to log:', err));
      
      // Reset form
      setAddress('');
      setAddressData(null);
      setPhone('');
      setLegalAckChecked(false);
      setLegalAckError('');
      setShowValidationHint(false);

      onReportComplete();

      } catch (error) {
      console.error('❌ Error adding address:', error);
      toast.error(`❌ Failed to add address: ${error.message || 'Unknown error'}`);
      } finally {
      setIsSubmitting(false);
      }
      };

  const submitDisabled = isSubmitting || !address.trim() || !phone.trim() || !legalAckChecked;

  return (
    <>
      <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
        <CardHeader className="text-white p-5 md:p-6 bg-gradient-to-r from-red-600 to-red-800" style={{ borderTopLeftRadius: '14px', borderTopRightRadius: '14px' }}>
          <CardTitle className="text-lg md:text-xl flex items-center gap-2 justify-center">
            <Plus className="w-5 h-5 md:w-6 md:h-6" />
            Add Address
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 md:p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Address <span className="text-red-600">*</span>
              </label>
              
              <AddressAutocomplete
                value={address}
                onChange={handleAddressChange}
                onAddressSelect={handleAddressSelect}
                disabled={isSubmitting}
                placeholder="Start typing an address..."
                borderColor="border-red-200"
                focusBorderColor="focus:border-red-400"
              />
              {validationError && (
                <p className="text-sm text-red-600 mt-1">{validationError}</p>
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
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={isSubmitting}
                  className="pl-10 border-2 border-red-200 focus:border-red-400 min-h-[44px] text-base"
                  style={{ borderRadius: '12px' }}
                />
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Australian mobile or landline. Stored securely as a hash.
              </p>
            </div>

            {/* Legal Acknowledgment Checkbox */}
              <div className="space-y-2">
              <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg border-2 border-gray-200">
                <Checkbox
                  id="legalAck"
                  checked={legalAckChecked}
                  onCheckedChange={(checked) => {
                    setLegalAckChecked(checked);
                    if (checked) {
                      setLegalAckError('');
                    }
                  }}
                  disabled={isSubmitting}
                  className="mt-0.5"
                />
                <label
                  htmlFor="legalAck"
                  className="text-sm font-medium text-gray-900 cursor-pointer leading-relaxed"
                >
                  {LEGAL_ACK.FORM_CHECKBOX_LABEL}
                </label>
              </div>

              {legalAckError && (
                <Alert className="border-red-300 bg-red-50">
                  <AlertTriangle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800 text-sm">
                    {legalAckError}
                  </AlertDescription>
                </Alert>
              )}
              </div>

              {showValidationHint && submitDisabled && (
              <Alert className="border-blue-300 bg-blue-50">
                <Info className="h-4 w-4 text-blue-600" />
                <AlertDescription className="text-blue-800 text-sm">
                  Please fill in the address, phone number and tick the acknowledgment before submitting.
                </AlertDescription>
              </Alert>
              )}

              <Button
              type="submit"
              disabled={submitDisabled}
              onClick={() => {
                if (submitDisabled) {
                  setShowValidationHint(true);
                }
              }}
              className="w-full py-5 text-base font-semibold bg-gradient-to-r from-red-600 to-red-800 hover:from-red-700 hover:to-red-900 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed min-h-[48px]"
              style={{ borderRadius: '12px' }}
              >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                'Submit'
              )}
              </Button>
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200">
            <Button
              type="button"
              variant="outline"
              onClick={() => setInviteModalOpen(true)}
              className="w-full border-2 border-blue-300 text-blue-700 hover:bg-blue-50 hover:border-blue-400 font-medium px-6 py-5 rounded-xl shadow-sm transition-all duration-200"
            >
              <Building2 className="w-4 h-4 mr-2" />
              Invite a mate
            </Button>
          </div>
        </CardContent>
      </Card>

      <InviteBusinessModal
        open={inviteModalOpen}
        onOpenChange={setInviteModalOpen}
      />


      </>
      );
      }