import React from 'react';
import { format } from 'date-fns';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Clock, Loader2 } from "lucide-react";

const toTitleCase = (str) => {
  if (!str) return str;
  return str
    .toLowerCase()
    .split(' ')
    .map(word => {
      const upperWords = ['NSW', 'VIC', 'QLD', 'SA', 'WA', 'TAS', 'NT', 'ACT'];
      if (upperWords.includes(word.toUpperCase())) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
};

export default function Last24HoursModal({ open, onOpenChange, checks, loading }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-orange-600" />
            Activity in Last 24 Hours ({checks.length} events)
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-4">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-orange-600" />
                  <span className="ml-2 text-sm text-gray-500">Loading activity...</span>
                </div>
              ) : checks.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8">No activity in the last 24 hours</p>
              ) : (
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-gray-50">
                        <TableHead className="font-semibold w-[140px]">Timestamp</TableHead>
                        <TableHead className="font-semibold">Address</TableHead>
                        <TableHead className="font-semibold w-[80px]">Phone</TableHead>
                        <TableHead className="font-semibold w-[80px]">Result</TableHead>
                        <TableHead className="font-semibold">User</TableHead>
                        <TableHead className="font-semibold w-[120px]">IP Address</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {checks.map((check, index) => (
                        <TableRow key={index} className="hover:bg-gray-50">
                          <TableCell className="text-xs text-gray-600">
                            {check.timestamp ? format(new Date(check.timestamp), "MMM d, h:mm a") : 'N/A'}
                          </TableCell>
                          <TableCell className="text-sm">
                            <div className="truncate max-w-[200px]" title={check.address}>
                              {toTitleCase(check.address) || 'N/A'}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-gray-600">
                            {check.phone ? '✓' : '—'}
                          </TableCell>
                          <TableCell>
                            <Badge 
                              variant="secondary"
                              className={`text-xs ${
                                check.result === 'full' || check.result === 'RED'
                                  ? 'bg-red-100 text-red-800 border-red-300'
                                  : check.result === 'partial' || check.result === 'YELLOW'
                                  ? 'bg-yellow-100 text-yellow-800 border-yellow-300'
                                  : check.result === 'none' || check.result === 'GREEN'
                                  ? 'bg-green-100 text-green-800 border-green-300'
                                  : 'bg-gray-100 text-gray-800 border-gray-300'
                              }`}
                            >
                              {check.result === 'full' ? 'RED' : 
                               check.result === 'partial' ? 'YELLOW' : 
                               check.result === 'none' ? 'GREEN' : 
                               check.result?.toUpperCase() || 'N/A'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            <div className="truncate max-w-[150px]" title={check.user}>
                              {check.user || 'Unknown'}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-mono text-gray-500">
                            <div className="truncate max-w-[110px]" title={check.ipAddress}>
                              {check.ipAddress || 'N/A'}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => onOpenChange(false)}>Close</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}