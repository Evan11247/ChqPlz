import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Globe, MapPin } from "lucide-react";

export default function GeoBlockedModal({ open }) {
  return (
    <Dialog open={open} onOpenChange={() => {/* Cannot close */}}>
      <DialogContent className="sm:max-w-md" closeButton={false}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl text-red-600">
            <Globe className="w-6 h-6" />
            Access Restricted
          </DialogTitle>
          <DialogDescription className="text-base mt-4 space-y-3">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-center">
              <p className="text-sm font-medium text-red-900">
                ChqPlz is currently available to Australian businesses only.
              </p>
            </div>
            
            <div className="flex items-start gap-2 text-sm text-gray-700">
              <MapPin className="w-4 h-4 mt-0.5 text-gray-500 flex-shrink-0" />
              <p>
                You must be located in Australia to create an account or use this service.
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 mt-4">
              <p className="text-xs text-gray-600">
                If you believe this is an error, please contact support.
              </p>
            </div>
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}