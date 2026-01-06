import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Shield } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function TrialBlockedCard() {
  const navigate = useNavigate();

  return (
    <Card className="border-2 border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-lg">
      <CardContent className="p-8">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="p-4 bg-blue-100 rounded-full">
            <Shield className="w-12 h-12 text-blue-600" />
          </div>
          
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-gray-900">
              Trial already used
            </h2>
            <p className="text-gray-700 text-lg max-w-md">
              This ABN has already used the free trial. Choose Basic or Unlimited to keep going — it takes under a minute.
            </p>
            <p className="text-gray-600 text-sm max-w-md pt-2">
              Most teams choose Unlimited to avoid stopping mid-job.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md pt-4">
            <Button
              onClick={() => navigate(createPageUrl('AccountSubscription') + '?plan=unlimited')}
              className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-6 text-lg"
            >
              Continue with Unlimited
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate(createPageUrl('AccountSubscription'))}
              className="flex-1 border-2 border-gray-300 py-6 text-lg font-semibold"
            >
              View plans
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}