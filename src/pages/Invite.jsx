import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import { Loader2, CheckCircle, XCircle, Gift } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function InvitePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [validating, setValidating] = useState(true);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const validateInvite = async () => {
      // Get token from URL query params
      const params = new URLSearchParams(location.search);
      const token = params.get('invite');

      if (!token) {
        setError('No invite token provided');
        setValidating(false);
        return;
      }

      try {
        // Check if user is already logged in
        const isAuthenticated = await base44.auth.isAuthenticated();
        
        if (isAuthenticated) {
          // User already logged in - validate and accept invite
          const response = await base44.functions.invoke('validateInviteToken', { token });
          
          if (response.data.valid) {
            // Store invite token for capture
            localStorage.setItem('invite_token', token);
            
            // Capture inviter relationship
            await base44.functions.invoke('captureInviterOnSignup', {});
            
            toast.success('Invite accepted! Welcome to ChqPlz.');
            navigate(createPageUrl('Dashboard'));
          } else {
            setError(response.data.error || 'Invalid or expired invite');
            setValid(false);
          }
        } else {
          // User not logged in - validate token and store for after signup
          const response = await base44.functions.invoke('validateInviteToken', { token });
          
          if (response.data.valid) {
            // Store token for after login/signup
            localStorage.setItem('invite_token', token);
            setValid(true);
          } else {
            setError(response.data.error || 'Invalid or expired invite');
            setValid(false);
          }
        }
      } catch (error) {
        console.error('Invite validation error:', error);
        setError('Failed to validate invite');
        setValid(false);
      } finally {
        setValidating(false);
      }
    };

    validateInvite();
  }, [location.search, navigate]);

  const handleSignup = () => {
    // Redirect to login page (which handles signup via Base44's auth system)
    navigate(createPageUrl('Dashboard'));
  };

  if (validating) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-gray-50">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="p-8 text-center">
            <Loader2 className="w-12 h-12 text-blue-600 mx-auto mb-4 animate-spin" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Validating invite...</h2>
            <p className="text-gray-600">Please wait a moment</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!valid || error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-red-50 to-gray-50">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="p-8 text-center">
            <XCircle className="w-12 h-12 text-red-600 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-900 mb-2">Invalid Invite</h2>
            <p className="text-gray-600 mb-6">{error || 'This invite link is invalid or has expired.'}</p>
            <Button onClick={() => navigate(createPageUrl('Dashboard'))} className="w-full">
              Go to Dashboard
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-gray-50">
      <Card className="max-w-md w-full mx-4">
        <CardContent className="p-8 text-center">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Gift className="w-8 h-8 text-blue-600" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">You're Invited to ChqPlz!</h2>
          <p className="text-gray-600 mb-6">
            Join Australia's trusted platform for address checks and get <strong>40 free credits</strong> to start.
          </p>

          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
            <div className="flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="text-left">
                <p className="text-sm font-medium text-green-900 mb-1">What you'll get:</p>
                <ul className="text-sm text-green-800 space-y-1">
                  <li>• 40 free address checks</li>
                  <li>• Access to community reports</li>
                  <li>• Protected business network</li>
                </ul>
              </div>
            </div>
          </div>

          <Button onClick={handleSignup} className="w-full metallic-blue text-white text-lg py-6">
            Accept Invitation & Sign Up
          </Button>

          <p className="text-xs text-gray-500 mt-4">
            By signing up, you agree to our Terms of Service
          </p>
        </CardContent>
      </Card>
    </div>
  );
}