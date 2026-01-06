import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle, Zap, Shield } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

export default function UpgradeModal({ open, onOpenChange, currentPlan, usage }) {
  const [loading, setLoading] = React.useState(null);

  const handleUpgrade = async (plan) => {
    setLoading(plan);
    try {
        const { data } = await base44.functions.invoke('createCheckoutSession', { 
            plan 
        });
        if (data.url) {
            window.location.href = data.url;
        } else {
            toast.error('Failed to start checkout');
        }
    } catch (error) {
        toast.error('Failed to start checkout');
        console.error(error);
    } finally {
        setLoading(null);
    }
  };

  // Replace with actual Stripe Price IDs from Secrets
  // Since we can't access secrets in frontend, we might need to fetch them or pass plain strings and handle in backend
  // Actually, backend needs to know the Price IDs to map 'standard' to 'price_xxx'.
  // Let's pass 'standard' and 'unlimited' to backend and let backend map it. 
  // Wait, createCheckoutSession expects priceId? 
  // Let's update createCheckoutSession to accept planName and map it there if possible, OR
  // hardcode the IDs here if user provided them? 
  // User didn't provide IDs in prompt, but I set placeholders in secrets.
  // I'll make the backend handle the mapping using secrets.
  
  // NOTE: I'll update handleUpgrade to just pass planName, and update backend to map it.
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold text-center">Upgrade Your Plan</DialogTitle>
          <DialogDescription className="text-center text-base">
            You've used all your free checks for this month. Upgrade to continue checking addresses.
          </DialogDescription>
        </DialogHeader>

        <div className="grid md:grid-cols-2 gap-6 mt-6">
          {/* Starter Plan */}
          <div className="border rounded-xl p-6 hover:border-amber-500 transition-colors bg-white relative">
            <h3 className="text-xl font-bold text-gray-900">Starter Plan</h3>
            <div className="mt-2 flex items-baseline">
              <span className="text-3xl font-bold">$9.95</span>
              <span className="text-gray-500 ml-1">/month</span>
            </div>
            <p className="text-sm text-gray-500 mt-2">Perfect for independent tradies</p>
            
            <ul className="mt-6 space-y-3">
              <li className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                40 Address Checks / month
              </li>
              <li className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                Unlimited Address Reporting
              </li>
              <li className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                Resets on 1st of month
              </li>
            </ul>

            <Button 
                className="w-full mt-8 bg-amber-500 hover:bg-amber-600 text-white"
                onClick={() => handleUpgrade('starter')}
                disabled={loading}
            >
                {loading === 'starter' ? 'Processing...' : 'Select Starter'}
            </Button>
          </div>

          {/* Pro Plan */}
          <div className="border rounded-xl p-6 hover:border-green-600 transition-colors bg-gradient-to-br from-green-50 to-white relative">
             <div className="absolute top-0 right-0 bg-green-600 text-white text-xs font-bold px-3 py-1 rounded-bl-xl rounded-tr-xl">
              BEST VALUE
            </div>
            <h3 className="text-xl font-bold text-gray-900">Pro Plan</h3>
            <div className="mt-2 flex items-baseline">
              <span className="text-3xl font-bold">$49.95</span>
              <span className="text-gray-500 ml-1">/month</span>
            </div>
            <p className="text-sm text-gray-500 mt-2">For growing businesses</p>
            
            <ul className="mt-6 space-y-3">
              <li className="flex items-center gap-2 text-sm font-medium">
                <Zap className="w-4 h-4 text-green-600" />
                <strong>Unlimited</strong> Address Checks
              </li>
              <li className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                Unlimited Address Reporting
              </li>
              <li className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                No Monthly Limits
              </li>
            </ul>

            <Button 
                className="w-full mt-8 bg-green-600 hover:bg-green-700 text-white"
                onClick={() => handleUpgrade('unlimited')}
                disabled={loading}
            >
                {loading === 'unlimited' ? 'Processing...' : 'Select Unlimited'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}