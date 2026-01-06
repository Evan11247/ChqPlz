import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Calendar, TrendingUp, MapPin, Loader2, History } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { format } from "date-fns";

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

export default function AdminSummary() {
  const [checksModalOpen, setChecksModalOpen] = useState(false);
  const [checksModalTitle, setChecksModalTitle] = useState('');
  const [checksModalData, setChecksModalData] = useState([]);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [addressHistory, setAddressHistory] = useState([]);
  const [addressHistoryLoading, setAddressHistoryLoading] = useState(false);

  // Fetch CheckLog entries (for weekly stats)
  const { data: checkLogs, isLoading: isLoadingChecks } = useQuery({
    queryKey: ['checkLogs'],
    queryFn: () => base44.entities.CheckLog.list('-created_date', 1000),
    initialData: [],
  });

  // Fetch AddressLookup entries (for top addresses)
  const { data: addressLookups, isLoading: isLoadingAddresses } = useQuery({
    queryKey: ['addressLookupsForSummary'],
    queryFn: () => base44.entities.AddressLookup.list('-created_date', 1000),
    initialData: [],
  });

  // Calculate weekly check stats (last 7 days)
  const weeklyStats = useMemo(() => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentChecks = checkLogs.filter(log => 
      log.queryType === 'check' && new Date(log.created_date) > sevenDaysAgo
    );

    return {
      total: recentChecks.length,
      full: recentChecks.filter(log => log.result === 'full').length,
      partial: recentChecks.filter(log => log.result === 'partial').length,
      none: recentChecks.filter(log => log.result === 'none').length
    };
  }, [checkLogs]);

  // Calculate top addresses (all-time)
  const topAddresses = useMemo(() => {
    const addressCounts = {};
    
    addressLookups.forEach(lookup => {
      const addr = lookup.addressNorm || lookup.address;
      if (addr) {
        addressCounts[addr] = (addressCounts[addr] || 0) + 1;
      }
    });

    return Object.entries(addressCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([address, count]) => ({ address, count }));
  }, [addressLookups]);

  const isLoading = isLoadingChecks || isLoadingAddresses;

  // Get weekly checks for the modal
  const weeklyChecks = useMemo(() => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return checkLogs.filter(log => 
      log.queryType === 'check' && new Date(log.created_date) > sevenDaysAgo
    );
  }, [checkLogs]);

  const handleWeeklyStatClick = (type) => {
    let filteredData = [];
    let title = '';

    switch (type) {
      case 'total':
        filteredData = weeklyChecks;
        title = 'Total Checks This Week';
        break;
      case 'full':
        filteredData = weeklyChecks.filter(log => log.result === 'full');
        title = 'Full Matches This Week';
        break;
      case 'partial':
        filteredData = weeklyChecks.filter(log => log.result === 'partial');
        title = 'Partial Matches This Week';
        break;
      case 'none':
        filteredData = weeklyChecks.filter(log => log.result === 'none');
        title = 'No Matches This Week';
        break;
    }

    setChecksModalTitle(title);
    setChecksModalData(filteredData.sort((a, b) => new Date(b.created_date) - new Date(a.created_date)));
    setChecksModalOpen(true);
  };

  const handleAddressClick = async (addressItem) => {
    setSelectedAddress(addressItem);
    setAddressModalOpen(true);
    setAddressHistoryLoading(true);
    setAddressHistory([]);

    try {
      // Find all lookups for this address
      const relatedLookups = addressLookups.filter(l => 
        (l.addressNorm || l.address) === addressItem.address
      );

      // Fetch CheckLogs for this address
      const allCheckLogs = await base44.entities.CheckLog.list('-created_date', 5000);
      const relatedCheckLogs = allCheckLogs.filter(log => log.addressNorm === addressItem.address);

      // Fetch ApiAccessLogs
      const apiLogs = await base44.entities.ApiAccessLog.list('-created_date', 500);
      const relatedApiLogs = apiLogs.filter(log => 
        log.address?.toLowerCase().includes(addressItem.address.substring(0, 20))
      );

      const historyItems = [];

      // Process CheckLogs
      relatedCheckLogs.forEach(log => {
        historyItems.push({
          timestamp: log.created_date,
          actionType: log.queryType === 'add' ? 'Flag added' : 'Check run',
          user: log.userEmail,
          source: 'Web App',
          ipAddress: 'N/A',
          result: log.result === 'full' ? 'RED' : log.result === 'partial' ? 'YELLOW' : log.result === 'none' ? 'GREEN' : 'N/A'
        });
      });

      // Process ApiAccessLogs
      relatedApiLogs.forEach(log => {
        historyItems.push({
          timestamp: log.timestamp || log.created_date,
          actionType: 'API Check',
          user: log.source || 'External API',
          source: log.source || 'API',
          ipAddress: log.requesterIP || 'N/A',
          result: log.result || 'N/A'
        });
      });

      // Process AddressLookup records
      relatedLookups.forEach(rec => {
        historyItems.push({
          timestamp: rec.created_date,
          actionType: 'Record created',
          user: rec.createdBy || rec.created_by,
          source: rec.source || 'Web App',
          ipAddress: 'N/A',
          result: rec.status?.toUpperCase() || (rec.result === 'FLAGGED' ? 'RED' : 'GREEN')
        });

        if (rec.deletedAt) {
          historyItems.push({
            timestamp: rec.deletedAt,
            actionType: 'Entry removed',
            user: rec.deletedBy,
            source: 'Web App',
            ipAddress: 'N/A',
            result: 'DELETED'
          });
        }

        // Process audit_log entries
        if (rec.audit_log) {
          try {
            const auditLog = JSON.parse(rec.audit_log);
            auditLog.forEach(entry => {
              let actionType = 'Status change';
              if (entry.action === 'MARK_REVIEW') actionType = 'Flag added';
              if (entry.action === 'CLEAR_REVIEW') actionType = 'Flag cleared';

              historyItems.push({
                timestamp: entry.timestamp || entry.attestedAt,
                actionType,
                user: entry.byEmail || entry.byUserId,
                source: entry.byRole === 'admin' ? 'Admin Panel' : 'Web App',
                ipAddress: 'N/A',
                result: entry.action === 'CLEAR_REVIEW' ? 'GREEN' : 'RED',
                note: entry.note
              });
            });
          } catch (e) {}
        }
      });

      // Sort and deduplicate
      historyItems.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
      const uniqueHistory = historyItems.filter((item, index, self) =>
        index === self.findIndex(t =>
          t.timestamp === item.timestamp && t.actionType === item.actionType && t.user === item.user
        )
      );

      setAddressHistory(uniqueHistory);
    } catch (error) {
      console.error('Error fetching address history:', error);
    } finally {
      setAddressHistoryLoading(false);
    }
  };

  const getResultBadge = (result) => {
    const resultUpper = result?.toUpperCase();
    if (resultUpper === 'RED' || resultUpper === 'FLAGGED' || resultUpper === 'FULL') {
      return <Badge className="bg-red-100 text-red-800 border-red-300 text-xs">{resultUpper}</Badge>;
    } else if (resultUpper === 'YELLOW' || resultUpper === 'PARTIAL') {
      return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300 text-xs">{resultUpper}</Badge>;
    } else if (resultUpper === 'GREEN' || resultUpper === 'NONE' || resultUpper === 'OK') {
      return <Badge className="bg-green-100 text-green-800 border-green-300 text-xs">{resultUpper}</Badge>;
    }
    return <Badge className="bg-gray-100 text-gray-800 border-gray-300 text-xs">{result || 'N/A'}</Badge>;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
      {/* This Week (Checks) */}
      <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
        <CardHeader className="border-b border-gray-200 p-4">
          <CardTitle className="text-base md:text-lg flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600" />
            This Week (Checks)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : (
            <div className="space-y-3">
              <div 
                className="flex items-center justify-between p-3 bg-blue-50 rounded-lg cursor-pointer hover:bg-blue-100 hover:shadow-md transition-all duration-200 active:scale-[0.98]"
                onClick={() => handleWeeklyStatClick('total')}
              >
                <span className="font-medium text-gray-700">Total Checks</span>
                <span className="text-2xl font-bold text-blue-600">{weeklyStats.total}</span>
              </div>
              <div 
                className="flex items-center justify-between p-3 bg-red-50 rounded-lg cursor-pointer hover:bg-red-100 hover:shadow-md transition-all duration-200 active:scale-[0.98]"
                onClick={() => handleWeeklyStatClick('full')}
              >
                <span className="font-medium text-gray-700">Full Matches</span>
                <span className="text-2xl font-bold text-red-600">{weeklyStats.full}</span>
              </div>
              <div 
                className="flex items-center justify-between p-3 bg-amber-50 rounded-lg cursor-pointer hover:bg-amber-100 hover:shadow-md transition-all duration-200 active:scale-[0.98]"
                onClick={() => handleWeeklyStatClick('partial')}
              >
                <span className="font-medium text-gray-700">Partial Matches</span>
                <span className="text-2xl font-bold text-amber-600">{weeklyStats.partial}</span>
              </div>
              <div 
                className="flex items-center justify-between p-3 bg-green-50 rounded-lg cursor-pointer hover:bg-green-100 hover:shadow-md transition-all duration-200 active:scale-[0.98]"
                onClick={() => handleWeeklyStatClick('none')}
              >
                <span className="font-medium text-gray-700">No Matches</span>
                <span className="text-2xl font-bold text-green-600">{weeklyStats.none}</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Top Addresses (All-time) */}
      <Card className="border-none shadow-lg bg-white" style={{ borderRadius: '14px' }}>
        <CardHeader className="border-b border-gray-200 p-4">
          <CardTitle className="text-base md:text-lg flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-purple-600" />
            Top Addresses (All-time)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {isLoading ? (
            <div className="space-y-2">
              {Array(5).fill(0).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : topAddresses.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <MapPin className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">No addresses recorded yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {topAddresses.map((item, index) => (
                <div 
                  key={index}
                  className="flex items-center justify-between p-3 bg-gray-50 hover:bg-purple-50 hover:shadow-md rounded-lg transition-all duration-200 cursor-pointer active:scale-[0.98]"
                  onClick={() => handleAddressClick(item)}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="flex-shrink-0 w-8 h-8 bg-purple-100 text-purple-700 rounded-full flex items-center justify-center font-bold text-sm">
                      {index + 1}
                    </div>
                    <span className="text-sm text-gray-700 truncate font-medium">
                      {toTitleCase(item.address)}
                    </span>
                  </div>
                  <span className="ml-3 px-3 py-1 bg-purple-100 text-purple-700 rounded-full text-sm font-semibold flex-shrink-0">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Weekly Checks Modal */}
      <AlertDialog open={checksModalOpen} onOpenChange={setChecksModalOpen}>
        <AlertDialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-blue-600" />
              {checksModalTitle}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4">
                <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <p className="text-sm text-gray-700">
                    Showing <strong>{checksModalData.length}</strong> checks from the last 7 days
                  </p>
                </div>

                {checksModalData.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">No checks found for this filter</p>
                ) : (
                  <div className="border rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-gray-50">
                          <TableHead className="text-xs font-semibold w-[140px]">Timestamp</TableHead>
                          <TableHead className="text-xs font-semibold">User</TableHead>
                          <TableHead className="text-xs font-semibold">Address</TableHead>
                          <TableHead className="text-xs font-semibold w-[80px]">Result</TableHead>
                          <TableHead className="text-xs font-semibold w-[90px]">Source</TableHead>
                          <TableHead className="text-xs font-semibold w-[100px]">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {checksModalData.map((check, idx) => (
                          <TableRow key={idx} className="hover:bg-gray-50">
                            <TableCell className="text-xs text-gray-600">
                              {format(new Date(check.created_date), "MMM d, yyyy h:mm a")}
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="truncate max-w-[150px]" title={check.userEmail}>
                                {check.userEmail || 'Unknown'}
                              </div>
                            </TableCell>
                            <TableCell className="text-xs">
                              <div className="truncate max-w-[200px]" title={check.addressNorm}>
                                {toTitleCase(check.addressNorm)}
                              </div>
                            </TableCell>
                            <TableCell>
                              {getResultBadge(check.result)}
                            </TableCell>
                            <TableCell className="text-xs text-gray-600">Web App</TableCell>
                            <TableCell className="text-xs">
                              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300 text-xs">
                                Check run
                              </Badge>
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
            <AlertDialogAction onClick={() => setChecksModalOpen(false)}>
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Address Details Modal */}
      <AlertDialog open={addressModalOpen} onOpenChange={setAddressModalOpen}>
        <AlertDialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5 text-purple-600" />
              Address Details
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4">
                <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                  <p className="font-semibold text-gray-900 text-base">{toTitleCase(selectedAddress?.address || '')}</p>
                  <p className="text-sm text-gray-600 mt-1">
                    Total entries: <strong>{selectedAddress?.count}</strong>
                  </p>
                </div>

                {addressHistoryLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
                    <span className="ml-2 text-sm text-gray-500">Loading history...</span>
                  </div>
                ) : addressHistory.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-8">No history found for this address</p>
                ) : (
                  <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-gray-700">Full History ({addressHistory.length} events)</h3>
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-gray-50">
                            <TableHead className="text-xs font-semibold w-[140px]">Timestamp</TableHead>
                            <TableHead className="text-xs font-semibold w-[120px]">Action</TableHead>
                            <TableHead className="text-xs font-semibold">User</TableHead>
                            <TableHead className="text-xs font-semibold w-[90px]">Source</TableHead>
                            <TableHead className="text-xs font-semibold w-[100px]">IP Address</TableHead>
                            <TableHead className="text-xs font-semibold w-[80px]">Result</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {addressHistory.map((item, idx) => (
                            <TableRow key={idx} className="hover:bg-gray-50">
                              <TableCell className="text-xs text-gray-600">
                                {item.timestamp ? format(new Date(item.timestamp), "MMM d, yyyy h:mm a") : 'N/A'}
                              </TableCell>
                              <TableCell>
                                <Badge 
                                  variant="outline" 
                                  className={`text-xs ${
                                    item.actionType?.includes('added') || item.actionType?.includes('created') 
                                      ? 'bg-amber-50 text-amber-700 border-amber-300'
                                      : item.actionType?.includes('removed') || item.actionType?.includes('cleared')
                                      ? 'bg-green-50 text-green-700 border-green-300'
                                      : item.actionType?.includes('Check') 
                                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                                      : 'bg-gray-50 text-gray-700 border-gray-300'
                                  }`}
                                >
                                  {item.actionType}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-xs">
                                <div className="truncate max-w-[150px]" title={item.user}>
                                  {item.user || 'Unknown'}
                                </div>
                              </TableCell>
                              <TableCell className="text-xs text-gray-600">{item.source}</TableCell>
                              <TableCell className="text-xs font-mono text-gray-500">
                                <div className="truncate max-w-[90px]" title={item.ipAddress}>
                                  {item.ipAddress}
                                </div>
                              </TableCell>
                              <TableCell>
                                {getResultBadge(item.result)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    {addressHistory.some(h => h.note) && (
                      <div className="mt-4 space-y-2">
                        <h4 className="text-xs font-semibold text-gray-600">Notes</h4>
                        {addressHistory.filter(h => h.note).map((item, idx) => (
                          <div key={idx} className="p-2 bg-gray-50 rounded border border-gray-200 text-xs">
                            <span className="font-medium">{item.actionType}:</span> {item.note}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setAddressModalOpen(false)}>
              Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}