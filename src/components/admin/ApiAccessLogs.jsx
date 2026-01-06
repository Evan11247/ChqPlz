import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Activity, Search, Filter } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Skeleton } from "@/components/ui/skeleton";

export default function ApiAccessLogs() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterResult, setFilterResult] = useState('all');

  const { data: logs, isLoading } = useQuery({
    queryKey: ['apiAccessLogs'],
    queryFn: () => base44.entities.ApiAccessLog.list('-timestamp', 500),
    initialData: [],
  });

  const { data: clients } = useQuery({
    queryKey: ['apiClients'],
    queryFn: () => base44.entities.ApiClient.list(),
    initialData: [],
  });

  // Create client lookup map
  const clientMap = clients.reduce((acc, client) => {
    acc[client.id] = client;
    return acc;
  }, {});

  // Filter logs
  const filteredLogs = logs.filter(log => {
    const matchesSearch = searchTerm === '' || 
      log.address?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.businessId?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      log.source?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesFilter = filterResult === 'all' || log.result === filterResult;
    
    return matchesSearch && matchesFilter;
  });

  const getResultColor = (result) => {
    switch (result) {
      case 'GREEN': return 'bg-green-100 text-green-800 border-green-200';
      case 'YELLOW': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'RED': return 'bg-red-100 text-red-800 border-red-200';
      case 'UNAUTHORIZED': return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'ERROR': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <Card className="border-none shadow-lg">
      <CardHeader className="border-b border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <CardTitle className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-green-600" />
            API Access Logs
          </CardTitle>
        </div>
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Search address, business ID, source..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <select
            value={filterResult}
            onChange={(e) => setFilterResult(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="all">All Results</option>
            <option value="GREEN">🟢 Green</option>
            <option value="YELLOW">🟡 Yellow</option>
            <option value="RED">🔴 Red</option>
            <option value="UNAUTHORIZED">⚠️ Unauthorized</option>
            <option value="ERROR">❌ Error</option>
          </select>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array(5).fill(0).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <Activity className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No API access logs</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Timestamp
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Client
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Source
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Address
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Result
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Response Time
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    IP
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {format(new Date(log.timestamp), "MMM d, HH:mm:ss")}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {log.clientId ? (
                        <div>
                          <p className="font-medium text-gray-900">
                            {clientMap[log.clientId]?.businessName || 'Unknown'}
                          </p>
                          <p className="text-xs text-gray-500">
                            {clientMap[log.clientId]?.email || log.clientId}
                          </p>
                        </div>
                      ) : (
                        <Badge className="bg-purple-100 text-purple-800 border-purple-200">
                          {log.source}
                        </Badge>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {log.source}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900 max-w-xs truncate">
                      {log.address}
                    </td>
                    <td className="px-6 py-4">
                      <Badge className={getResultColor(log.result)}>
                        {log.result === 'GREEN' && '🟢'}
                        {log.result === 'YELLOW' && '🟡'}
                        {log.result === 'RED' && '🔴'}
                        {log.result === 'UNAUTHORIZED' && '⚠️'}
                        {log.result === 'ERROR' && '❌'}
                        {' '}{log.result}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {log.responseTimeMs ? `${log.responseTimeMs}ms` : '-'}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {log.requesterIP}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}