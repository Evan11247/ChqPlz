import React from 'react';
import { HelpCircle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export default function AuditLegendModal({ open, onOpenChange }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-blue-600" />
            Audit Legend
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-6 pt-2">
              {/* Traffic Light Results */}
              <div>
                <h4 className="font-semibold text-gray-800 mb-3 text-sm">Traffic Light Results</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center gap-3 p-2 bg-green-50 rounded-lg">
                    <span className="w-4 h-4 rounded-full bg-green-500 flex-shrink-0"></span>
                    <span className="text-sm"><strong>GREEN</strong> – No issues, clear payment history</span>
                  </div>
                  <div className="flex items-center gap-3 p-2 bg-yellow-50 rounded-lg">
                    <span className="w-4 h-4 rounded-full bg-yellow-400 flex-shrink-0"></span>
                    <span className="text-sm"><strong>YELLOW</strong> – Late payment settled or partial/previous risk</span>
                  </div>
                  <div className="flex items-center gap-3 p-2 bg-red-50 rounded-lg">
                    <span className="w-4 h-4 rounded-full bg-red-500 flex-shrink-0"></span>
                    <span className="text-sm"><strong>RED</strong> – Active unresolved issue or unpaid debt</span>
                  </div>
                  <div className="flex items-center gap-3 p-2 bg-gray-100 rounded-lg">
                    <span className="w-4 h-4 rounded-full bg-gray-400 flex-shrink-0"></span>
                    <span className="text-sm"><strong>N/A</strong> – No result (creation events, system updates)</span>
                  </div>
                </div>
              </div>

              {/* Action Types */}
              <div>
                <h4 className="font-semibold text-gray-800 mb-3 text-sm">Action Types</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Check run</strong> – User performed a verification
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Record created</strong> – Address was added
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Flag added</strong> – Unpaid issue logged (RED)
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Late payment marked</strong> – Settled late (YELLOW)
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Flag cleared</strong> – Payment on time (GREEN)
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Entry removed</strong> – Soft-deleted
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Admin update</strong> – Admin manually modified the record
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Auto-process</strong> – System-generated event
                  </div>
                </div>
              </div>

              {/* Column Meanings */}
              <div>
                <h4 className="font-semibold text-gray-800 mb-3 text-sm">Column Meanings</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>User</strong> – The user or API client who triggered the action
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Source</strong> – Web App, API, or System
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>IP Address</strong> – Origin IP (or multiple if proxied)
                  </div>
                  <div className="p-2 bg-gray-50 rounded-lg">
                    <strong>Result</strong> – Final status after the action
                  </div>
                </div>
              </div>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => onOpenChange(false)}>
            Close
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}