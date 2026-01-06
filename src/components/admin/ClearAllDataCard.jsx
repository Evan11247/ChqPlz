import React, { useState, useEffect } from 'react';
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, Trash2, Loader2, Download, AlertCircle, Info } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

// Configuration
const CLEAR_LOGS = true; // Set to false to preserve CheckLog
const ENABLE_HARD_WIPE = false; // Set to true to enable sandbox hard wipe

// Authorized users for Clear All action (by full_name)
const AUTHORIZED_CLEAR_USERS = ['Evan Scott', 'Darrin Nicholson'];

export default function ClearAllDataCard({ onClearComplete }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [mainModalOpen, setMainModalOpen] = useState(false);
  const [step1Open, setStep1Open] = useState(false);
  const [step2Open, setStep2Open] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [isClearing, setIsClearing] = useState(false);
  const [exportProgress, setExportProgress] = useState('');
  const [environmentAllowed, setEnvironmentAllowed] = useState(false);
  const [includeCheckLog, setIncludeCheckLog] = useState(CLEAR_LOGS);

  useEffect(() => {
    const checkEnvironment = async () => {
      try {
        const currentUser = await base44.auth.me();
        setUser(currentUser);

        // Environment guard: Only allow in preview/sandbox OR private apps
        // In production, this would check actual environment variables
        // For now, we'll allow it for all admins during beta (can be restricted later)
        const isAllowed = currentUser.role === 'admin';
        setEnvironmentAllowed(isAllowed);
      } catch (error) {
        console.error('Error checking environment:', error);
        setEnvironmentAllowed(false);
      }
    };
    checkEnvironment();
  }, []);

  const handleStep1Confirm = () => {
    setStep1Open(false);
    setStep2Open(true);
    setConfirmText('');
  };

  const exportToCSV = (data, filename) => {
    if (!data || data.length === 0) {
      console.log(`No data to export for ${filename}`);
      return null;
    }

    // Get all unique keys from all objects
    const allKeys = [...new Set(data.flatMap(obj => Object.keys(obj)))];
    
    // Create CSV header
    const header = allKeys.join(',');
    
    // Create CSV rows
    const rows = data.map(obj => {
      return allKeys.map(key => {
        const value = obj[key];
        if (value === null || value === undefined) return '';
        
        // Handle objects and arrays
        if (typeof value === 'object') {
          return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
        }
        
        // Handle strings with commas or quotes
        const stringValue = String(value);
        if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        
        return stringValue;
      }).join(',');
    });
    
    // Combine header and rows
    const csv = [header, ...rows].join('\n');
    
    // Create blob and download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    return filename;
  };

  const handleStep2Confirm = async () => {
    if (confirmText.trim().toUpperCase() !== 'CLEAR ALL') {
      toast.error('Please type "CLEAR ALL" exactly to confirm');
      return;
    }

    setIsClearing(true);
    const timestamp = new Date().toISOString();
    const exportedFiles = [];

    try {
      // Step 1: Export data before wiping
      setExportProgress('Exporting AddressLookup data...');
      const addressLookups = await base44.entities.AddressLookup.list('-created_date', 10000);
      const addressFile = exportToCSV(
        addressLookups,
        `address_lookups_backup_${timestamp.replace(/[:.]/g, '-')}.csv`
      );
      if (addressFile) exportedFiles.push(addressFile);
      
      setExportProgress('Exporting PrivateNote data...');
      let privateNotes = [];
      try {
        privateNotes = await base44.entities.PrivateNote?.list('-created_date', 10000) || [];
        const notesFile = exportToCSV(
          privateNotes,
          `private_notes_backup_${timestamp.replace(/[:.]/g, '-')}.csv`
        );
        if (notesFile) exportedFiles.push(notesFile);
      } catch (error) {
        console.log('PrivateNote entity not found or inaccessible, skipping');
      }
      
      if (includeCheckLog) {
        setExportProgress('Exporting CheckLog data...');
        const checkLogs = await base44.entities.CheckLog.list('-created_date', 10000);
        const logsFile = exportToCSV(
          checkLogs,
          `check_logs_backup_${timestamp.replace(/[:.]/g, '-')}.csv`
        );
        if (logsFile) exportedFiles.push(logsFile);

        setExportProgress('Exporting ApiAccessLog data...');
        const apiLogs = await base44.entities.ApiAccessLog.list('-created_date', 10000);
        const apiLogsFile = exportToCSV(
          apiLogs,
          `api_access_logs_backup_${timestamp.replace(/[:.]/g, '-')}.csv`
        );
        if (apiLogsFile) exportedFiles.push(apiLogsFile);
      }

      toast.success(`✅ Exported ${exportedFiles.length} backup file(s)`);
      
      // Step 2: Perform backend wipe
      setExportProgress('Performing secure backend wipe...');
      
      // Call backend function to handle the heavy lifting and permission bypass
      const response = await base44.functions.invoke('adminClearAllData', { 
        includeCheckLog,
        exportedFiles 
      });

      if (response.data && response.data.success) {
        const counts = response.data.counts;
        const msg = `✅ Cleared: ${counts.addressLookup} addresses, ${counts.privateNote} notes, ${counts.checkLog} check logs, ${counts.apiAccessLog} API logs. Reset ${counts.apiClient} subscribers.`;
        toast.success(msg);
      } else {
        throw new Error(response.data?.error || 'Unknown backend error');
      }

      queryClient.invalidateQueries();
      setStep2Open(false);
      setConfirmText('');
      
      // Refresh parent component
      if (onClearComplete) {
        onClearComplete();
      }
      
    } catch (error) {
      console.error('Error clearing data:', error);
      toast.error(`❌ Failed to clear data: ${error.message}`);
    } finally {
      setIsClearing(false);
      setExportProgress('');
    }
  };

  // Check if user is authorized (must be admin AND in the authorized list)
  const isAuthorizedUser = user && AUTHORIZED_CLEAR_USERS.includes(user.full_name);

  // Don't show if not admin or environment not allowed
  if (!user || user.role !== 'admin' || !environmentAllowed) {
    return null;
  }

  const handleButtonClick = () => {
    if (!isAuthorizedUser) {
      toast.error('Not Authorized — Only Evan Scott and Darrin Nicholson can perform this action.');
      return;
    }
    setMainModalOpen(true);
  };

  return (
    <>
      {/* Single button at bottom of admin panel */}
      <div className="flex justify-center pt-6 border-t border-gray-200 mt-6">
        <Button
          variant="outline"
          onClick={handleButtonClick}
          className="border-red-300 text-red-700 hover:bg-red-50 hover:border-red-400"
        >
          <Trash2 className="w-4 h-4 mr-2" />
          Clear All Records (Beta)
        </Button>
      </div>

      {/* Main modal with all content */}
      <AlertDialog open={mainModalOpen} onOpenChange={setMainModalOpen}>
        <AlertDialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-6 h-6" />
              Clear All Records (Beta)
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 pt-2">
                <Alert className="border-red-300 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-900 text-sm">
                    <strong>⚠️ Warning:</strong> This will remove all address lookups, notes, and {CLEAR_LOGS ? 'system logs' : 'optionally system logs'} from the system. This is intended for beta testing resets only.
                  </AlertDescription>
                </Alert>

                <div className="space-y-2">
                  <p className="text-sm text-gray-700">
                    <strong>What will be cleared:</strong>
                  </p>
                  <ul className="text-sm text-gray-600 list-disc list-inside space-y-1">
                    <li>All AddressLookup records (soft-deleted)</li>
                    <li>All PrivateNote records (soft-deleted)</li>
                    {CLEAR_LOGS && <li>All CheckLog & ApiAccessLog records (hard-deleted)</li>}
                    <li>Reset all API Subscriber counters to 0</li>
                    <li className="font-semibold text-gray-800">LoginAttempt (security logs) will be preserved ✓</li>
                  </ul>
                </div>

                <div className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                  <Checkbox
                    id="include-check-log-modal"
                    checked={includeCheckLog}
                    onCheckedChange={setIncludeCheckLog}
                    className="min-w-[20px] min-h-[20px]"
                  />
                  <label
                    htmlFor="include-check-log-modal"
                    className="text-sm font-medium text-gray-900 cursor-pointer leading-relaxed"
                  >
                    Also clear System Logs (CheckLog & ApiAccessLog)
                  </label>
                </div>

                <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-300 rounded-lg">
                  <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-amber-900">
                    Before clearing, all data will be automatically exported as CSV files for your records.
                  </p>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4">
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setMainModalOpen(false);
                setStep1Open(true);
              }}
              className="bg-red-600 hover:bg-red-700"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Clear All Records
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Step 1: Initial confirmation */}
      <AlertDialog open={step1Open} onOpenChange={setStep1Open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-6 h-6" />
              Clear All Records?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <p className="text-base">
                  This will remove <strong>ALL</strong> address flags, notes, and {includeCheckLog ? 'system logs' : 'optionally system logs'} from the system.
                </p>
                <Alert className="border-amber-300 bg-amber-50">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-900 text-sm">
                    This action is intended for <strong>beta testing resets only</strong>. All data will be exported before deletion.
                  </AlertDescription>
                </Alert>
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm font-semibold text-red-900">What will happen:</p>
                  <ul className="text-sm text-red-800 mt-2 space-y-1 list-disc list-inside">
                    <li>Export all data as CSV backups</li>
                    <li>Soft-delete all AddressLookup records</li>
                    <li>Soft-delete all PrivateNote records</li>
                    {includeCheckLog && <li>Hard-delete all CheckLog & ApiAccessLog records</li>}
                    <li>Dashboard will show 0 active flags</li>
                    <li>All checks will return "No Match"</li>
                  </ul>
                </div>
                <p className="text-sm text-gray-600">
                  Are you sure you want to continue?
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleStep1Confirm}
              className="bg-red-600 hover:bg-red-700"
            >
              Yes, Continue
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Step 2: Type confirmation */}
      <AlertDialog open={step2Open} onOpenChange={setStep2Open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-6 h-6" />
              Final Confirmation Required
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4">
                <p className="text-base font-semibold">
                  Type <code className="bg-gray-100 px-2 py-1 rounded text-red-600 font-mono">CLEAR ALL</code> to confirm:
                </p>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="Type CLEAR ALL"
                  disabled={isClearing}
                  className="border-2 border-red-300 focus:border-red-500 text-base font-mono"
                />
                {exportProgress && (
                  <Alert className="border-blue-300 bg-blue-50">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                    <AlertDescription className="text-blue-900 text-sm">
                      {exportProgress}
                    </AlertDescription>
                  </Alert>
                )}
                <Alert className="border-red-300 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-900 text-sm">
                    <strong>⚠️ Last warning:</strong> This cannot be undone. Data will be exported but all active records will be cleared.
                  </AlertDescription>
                </Alert>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearing}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleStep2Confirm}
              disabled={confirmText.trim().toUpperCase() !== 'CLEAR ALL' || isClearing}
              className="bg-red-600 hover:bg-red-700"
            >
              {isClearing ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Clearing...
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4 mr-2" />
                  Clear All Records
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}